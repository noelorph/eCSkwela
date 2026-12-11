import { describe, expect, it, vi } from "vitest";
import { executePaidRequest } from "./execute-paid-request.ts";
import type { DispatchDecision } from "./execute-paid-request.ts";

const request = JSON.stringify({
  model: "gpt-6-luna", reasoning: { effort: "low" }, input: "Evidence", max_output_tokens: 6000,
});
const job = {
  jobId: "e2a39828-03a1-4b8e-ab7d-7307f1ee4c17",
  claimToken: "6182eed1-1e78-4b92-bd7a-87efbc64d291",
  workflow: "recommendation",
  request,
  deadline: Date.now() + 60_000,
};

function dependencies() {
  return {
    pricing: {
      version: "simulation-1", model: "gpt-6-luna", inputUsdPerMillion: "0.10", outputUsdPerMillion: "0.50",
    },
    provider: {
      countInput: vi.fn(async () => 24000),
      generateOnce: vi.fn(async (): Promise<unknown> => ({
        status: "completed", usage: { input_tokens: 24000, output_tokens: 50 },
      })),
    },
    ledger: {
      reserve: vi.fn(async (): Promise<DispatchDecision> => "granted"),
      settle: vi.fn(async () => undefined),
      suspendForCredits: vi.fn(async () => undefined),
    },
  };
}

describe("NFR-PERF-04 paid request execution", () => {
  it.each((["already_reserved", "insufficient_funds", "dispatch_disabled"] as const))(
    "keeps generation idle when the ledger returns %s",
    async (reason) => {
      const deps = dependencies();
      deps.ledger.reserve.mockResolvedValue(reason);
      expect(await executePaidRequest(job, deps)).toMatchObject({ ok: false, reason, jobId: job.jobId });
      expect(deps.provider.generateOnce).not.toHaveBeenCalled();
    },
  );

  it("does not dispatch when the ledger reply is lost", async () => {
    const deps = dependencies();
    deps.ledger.reserve.mockRejectedValueOnce(new Error("lost reply")).mockResolvedValueOnce("already_reserved");
    expect(await executePaidRequest(job, deps)).toMatchObject({ ok: false, reason: "ledger_unavailable" });
    expect(await executePaidRequest(job, deps)).toMatchObject({ ok: false, reason: "already_reserved" });
    expect(deps.provider.generateOnce).not.toHaveBeenCalled();
  });

  it("settles known usage independently of incomplete generation", async () => {
    const deps = dependencies();
    deps.provider.generateOnce.mockResolvedValueOnce({
      status: "incomplete", usage: { input_tokens: 24000, output_tokens: 6000 },
    });
    expect(await executePaidRequest(job, deps)).toMatchObject({ ok: false, reason: "incomplete_response" });
    expect(deps.ledger.settle).toHaveBeenCalledWith(job.jobId, { inputTokens: 24000, outputTokens: 6000 });
  });

  it("passes billed cached input to settlement", async () => {
    const deps = dependencies();
    deps.provider.generateOnce.mockResolvedValueOnce({
      status: "completed",
      usage: { input_tokens: 24000, input_tokens_details: { cached_tokens: 12000 }, output_tokens: 50 },
    });
    expect(await executePaidRequest(job, {
      ...deps, pricing: { ...deps.pricing, cachedInputUsdPerMillion: "0.05" },
    })).toMatchObject({ ok: true });
    expect(deps.ledger.settle).toHaveBeenCalledWith(job.jobId, {
      inputTokens: 24000, cachedInputTokens: 12000, outputTokens: 50,
    });
  });

  it("retries settlement without generating again", async () => {
    const deps = dependencies();
    deps.ledger.settle.mockRejectedValueOnce(new Error("lost reply"));
    expect(await executePaidRequest(job, deps)).toMatchObject({ ok: true });
    expect(deps.provider.countInput).toHaveBeenCalledWith(request, expect.any(AbortSignal));
    expect(deps.provider.generateOnce).toHaveBeenCalledExactlyOnceWith(request, expect.any(AbortSignal));
    expect(deps.ledger.settle).toHaveBeenCalledTimes(2);
  });

  it("retains a reservation when a call times out", async () => {
    const deps = dependencies();
    deps.provider.generateOnce.mockRejectedValueOnce(new Error("simulated transport timeout"));
    expect(await executePaidRequest(job, deps)).toMatchObject({ ok: false, reason: "charge_unknown" });
    expect(deps.ledger.settle).not.toHaveBeenCalled();
  });

  it("suspends paid dispatch on a confirmed prepaid credit error", async () => {
    const deps = dependencies();
    deps.provider.generateOnce.mockRejectedValueOnce({ code: "insufficient_quota" });
    expect(await executePaidRequest(job, deps)).toMatchObject({ ok: false, reason: "provider_credits_exhausted" });
    expect(deps.ledger.suspendForCredits).toHaveBeenCalledWith(job.jobId);
  });

  it("records usage from a late response but refuses to return its result", async () => {
    const deps = dependencies();
    const controller = new AbortController();
    deps.provider.generateOnce.mockImplementationOnce(async () => {
      controller.abort();
      return { status: "completed", usage: { input_tokens: 24000, output_tokens: 50 } };
    });
    expect(await executePaidRequest({ ...job, signal: controller.signal }, deps))
      .toMatchObject({ ok: false, reason: "claim_expired" });
    expect(deps.ledger.settle).toHaveBeenCalledWith(job.jobId, { inputTokens: 24000, outputTokens: 50 });
  });
});

describe("NFR-PERF-04 live response accounting", () => {
  const livePricing = {
    version: "standard-luna-test", model: "gpt-6-luna", inputUsdPerMillion: "0.10", outputUsdPerMillion: "0.50",
    cachedInputUsdPerMillion: "0.01", cacheWriteUsdPerMillion: "0.125",
  };
  const response = {
    status: "completed", model: "gpt-6-luna", service_tier: "default",
    id: "resp_example", providerRequestId: "req_example",
    usage: {
      input_tokens: 1000, output_tokens: 200,
      input_tokens_details: { cached_tokens: 100, cache_write_tokens: 300 },
      output_tokens_details: { reasoning_tokens: 50 },
    },
  };

  it("settles refusal usage with provider identifiers and no usable output", async () => {
    const deps = dependencies();
    deps.provider.generateOnce.mockResolvedValueOnce({
      ...response, output: [
        { type: "reasoning", content: null },
        { type: "message", content: [{ type: "refusal", refusal: "Cannot proceed." }] },
      ],
    });
    expect(await executePaidRequest(job, { ...deps, pricing: livePricing }))
      .toMatchObject({ ok: false, reason: "incomplete_response" });
    expect(deps.ledger.settle).toHaveBeenCalledExactlyOnceWith(job.jobId, {
      inputTokens: 1000, outputTokens: 200, cachedInputTokens: 100, cacheWriteTokens: 300,
      reasoningTokens: 50, providerRequestId: "req_example", providerResponseId: "resp_example",
    });
  });

  it.each([
    { ...response, model: "another-model" },
    { ...response, service_tier: "priority" },
    { ...response, usage: { ...response.usage, input_tokens_details: { cached_tokens: 100 } } },
    { ...response, usage: { ...response.usage, input_tokens_details: { cached_tokens: 100, cache_write_tokens: "300" } } },
    { ...response, usage: { ...response.usage, input_tokens_details: { cached_tokens: 800, cache_write_tokens: 300 } } },
  ])("retains reservations when the billing basis cannot be determined (%j)", async (result) => {
    const deps = dependencies();
    deps.provider.generateOnce.mockResolvedValueOnce(result);

    expect(await executePaidRequest(job, { ...deps, pricing: livePricing }))
      .toMatchObject({ ok: false, reason: "charge_unknown" });
    expect(deps.ledger.settle).not.toHaveBeenCalled();
  });

  it("settles an over-cap output before refusing it", async () => {
    const deps = dependencies();
    deps.provider.generateOnce.mockResolvedValueOnce({
      ...response, usage: { ...response.usage, output_tokens: 6001 },
    });

    expect(await executePaidRequest(job, { ...deps, pricing: livePricing }))
      .toMatchObject({ ok: false, reason: "incomplete_response" });
    expect(deps.ledger.settle).toHaveBeenCalledExactlyOnceWith(job.jobId, expect.objectContaining({ outputTokens: 6001 }));
  });
});
