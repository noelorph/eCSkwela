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
