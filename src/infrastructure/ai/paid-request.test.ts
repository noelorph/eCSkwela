import { describe, expect, it } from "vitest";
import { preparePaidRequest } from "./paid-request.ts";

const pricing = {
  version: "simulation-1",
  model: "gpt-6-luna",
  inputUsdPerMillion: "0.10",
  outputUsdPerMillion: "0.50",
};

const request = JSON.stringify({
  model: "gpt-6-luna",
  reasoning: { effort: "low" },
  instructions: "Use the supplied evidence.",
  input: "Prepared input with evidence.",
  max_output_tokens: 6000,
});

describe("NFR-PERF-04 paid request preflight", () => {
  it("prices the complete measured input and maximum billed output exactly", () => {
    const prepared = preparePaidRequest({ workflow: "recommendation", request, inputTokens: 23999, pricing });
    expect(prepared).toMatchObject({
      ok: true,
      inputTokens: 23999,
      outputTokens: 6000,
      reservedUsd: "0.0053999",
      request,
    });
  });

  it("binds the reservation to the exact prepared request bytes", () => {
    const parameters = { workflow: "recommendation", inputTokens: 24000, pricing } as const;
    const first = preparePaidRequest({ ...parameters, request });
    const second = preparePaidRequest({ ...parameters, request: request + " " });
    expect(first).toMatchObject({ ok: true, reservedUsd: "0.0054" });
    expect(second).toMatchObject({ ok: true });
    if (first.ok && second.ok) expect(first.requestDigest).not.toBe(second.requestDigest);
  });

  it.each([
    ["recommendation input exceeds its cap", { inputTokens: 24001 }, "request_bounds"],
    ["the input count is invalid", { inputTokens: 1.5 }, "request_bounds"],
    ["chat has no explicit bounds", { workflow: "chat" }, "request_bounds"],
    ["pricing is missing", { pricing: undefined }, "pricing_unavailable"],
    ["pricing is for another model", { pricing: { ...pricing, model: "other" } }, "pricing_unavailable"],
    ["the service tier is unsupported", { request: request.replace('"model"', '"service_tier":"flex","model"') }, "invalid_request"],
  ])("refuses when %s", (_name, change, reason) => {
    expect(preparePaidRequest({ workflow: "recommendation", request, inputTokens: 24000, pricing, ...change }))
      .toEqual({ ok: false, reason });
  });

  it("applies explicitly provided chat bounds", () => {
    expect(preparePaidRequest({
      workflow: "chat", request, inputTokens: 200, pricing,
      chatBounds: { inputTokens: 200, outputTokens: 5999 },
    })).toEqual({ ok: false, reason: "request_bounds" });
  });

  it.each(["course_draft", "assessment_draft"])("accepts the drafting boundary for %s", (workflow) => {
    expect(preparePaidRequest({
      workflow, request: request.replace("6000", "12000"), inputTokens: 48000, pricing,
    })).toMatchObject({ ok: true, reservedUsd: "0.0108" });
  });
});
