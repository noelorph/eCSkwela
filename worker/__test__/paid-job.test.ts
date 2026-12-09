import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeClaimedPaidJob } from "../paid-job.ts";

const id = "10000000-0000-4000-8000-000000000001";
const claimedAt = Date.UTC(2026, 11, 8);
const claimExpiresAt = claimedAt + 30_000;
const claim = {
  id, execution_token: "10000000-0000-4000-8000-000000000002", kind: "recommendation",
  claim_expires_at: new Date(claimExpiresAt).toISOString(),
  deadline_at: new Date(claimedAt + 60_000).toISOString(),
};
const request = JSON.stringify({
  model: "gpt-6-luna", reasoning: { effort: "low" }, input: "Evidence", max_output_tokens: 6000,
});
const pricing = {
  version: "simulation-1", model: "gpt-6-luna", inputUsdPerMillion: "0.10", outputUsdPerMillion: "0.50",
};
const response = { status: "completed", usage: { input_tokens: 100, output_tokens: 20 } };

function simulatedProvider() {
  return {
    mode: "simulated" as const,
    countInput: vi.fn(async () => 100),
    generateOnce: vi.fn(async () => response),
  };
}

describe("NFR-PERF-04 paid worker bridge", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(claimedAt);
  });

  afterEach(() => vi.useRealTimers());

  it("binds dispatch and settlement to the canonical claim and simulated budget mode", async () => {
    const rpc = vi.fn(async () => ({ data: "granted", error: null }));
    const provider = simulatedProvider();
    expect(await executeClaimedPaidJob({ rpc }, claim, { request, pricing, provider }))
      .toEqual({ ok: true, response });
    expect(provider.generateOnce).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenNthCalledWith(1, "reserve_ai_dispatch", {
      p_job_id: id, p_claim_token: claim.execution_token, p_mode: "simulated",
      p_digest: expect.stringMatching(/^[a-f0-9]{64}$/), p_input: 100, p_output: 6000, p_pricing: pricing,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "settle_ai_dispatch", { p_job_id: id, p_input: 100, p_output: 20 });
  });

  it.each([undefined, "invalid"])("rejects an invalid or absent claim expiry (%s)", async (claim_expires_at) => {
    const rpc = vi.fn();
    const provider = simulatedProvider();
    await expect(executeClaimedPaidJob({ rpc }, { ...claim, claim_expires_at }, { request, pricing, provider }))
      .rejects.toThrow(/claim_expires_at/);
    expect(provider.countInput).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(["claim_expires_at", "deadline_at"] as const)("refuses work when %s has passed", async (field) => {
    const rpc = vi.fn();
    const provider = simulatedProvider();
    const expired = { ...claim, [field]: new Date(claimedAt - 1).toISOString() };
    expect(await executeClaimedPaidJob({ rpc }, expired, { request, pricing, provider }))
      .toEqual({ ok: false, jobId: id, reason: "claim_expired" });
    expect(provider.countInput).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses to reserve when the claim expires during input counting", async () => {
    const rpc = vi.fn();
    const provider = simulatedProvider();
    provider.countInput.mockImplementationOnce(async () => {
      vi.setSystemTime(claimExpiresAt);
      return 100;
    });
    expect(await executeClaimedPaidJob({ rpc }, claim, { request, pricing, provider }))
      .toEqual({ ok: false, jobId: id, reason: "claim_expired" });
    expect(rpc).not.toHaveBeenCalled();
    expect(provider.generateOnce).not.toHaveBeenCalled();
  });

  it("preserves the reservation without dispatching when a grant arrives at claim expiry", async () => {
    const rpc = vi.fn(async () => {
      vi.setSystemTime(claimExpiresAt);
      return { data: "granted", error: null };
    });
    const provider = simulatedProvider();
    expect(await executeClaimedPaidJob({ rpc }, claim, { request, pricing, provider }))
      .toEqual({ ok: false, jobId: id, reason: "claim_expired" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("reserve_ai_dispatch", expect.any(Object));
    expect(provider.generateOnce).not.toHaveBeenCalled();
  });

  it("settles known usage but rejects output when the claim expires after dispatch", async () => {
    const rpc = vi.fn(async () => ({ data: "granted", error: null }));
    const provider = simulatedProvider();
    provider.generateOnce.mockImplementationOnce(async () => {
      vi.setSystemTime(claimExpiresAt);
      return response;
    });
    expect(await executeClaimedPaidJob({ rpc }, claim, { request, pricing, provider }))
      .toEqual({ ok: false, jobId: id, reason: "claim_expired" });
    expect(provider.generateOnce).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenNthCalledWith(2, "settle_ai_dispatch", { p_job_id: id, p_input: 100, p_output: 20 });
  });

  it("refuses a live transport before the ledger or provider is contacted", async () => {
    const rpc = vi.fn();
    const provider = { mode: "live" as const, countInput: vi.fn(), generateOnce: vi.fn() };
    expect(await executeClaimedPaidJob({ rpc }, claim, { request, pricing, provider }))
      .toMatchObject({ ok: false, reason: "dispatch_disabled" });
    expect(rpc).not.toHaveBeenCalled();
    expect(provider.countInput).not.toHaveBeenCalled();
  });
});

describe("NFR-PERF-04 live worker bridge", () => {
  const liveClaim = { ...claim, dispatch_mode: "live" };
  const origin = "https://mabcyssdrnklhzvizoof.supabase.co";
  const pricingVersion = "luna-standard-global-2026-12-09";

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(claimedAt);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", origin);
    vi.stubEnv("ECSKWELA_LIVE_AI", "1");
    vi.stubEnv("ECSKWELA_LIVE_AI_PRICING_VERSION", pricingVersion);
    vi.stubEnv("ECSKWELA_AUTHORING_TEST", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("uses the verified price snapshot and settles the live reservation through the live RPC", async () => {
    const rpc = vi.fn(async () => ({ data: "granted", error: null }));
    const result = {
      ...response, model: "gpt-6-luna", service_tier: "default", id: "resp_example",
      providerRequestId: "req_example",
      usage: { ...response.usage, input_tokens_details: { cached_tokens: 10, cache_write_tokens: 30 } },
    };
    const provider = { ...simulatedProvider(), mode: "live" as const, generateOnce: vi.fn(async () => result) };

    const reserve = vi.fn(async () => ({ data: "granted", error: null }));
    expect(await executeClaimedPaidJob({ rpc }, liveClaim, { request, pricing, provider, reserve })).toMatchObject({ ok: true });
    expect(reserve).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      p_mode: "live", p_pricing: expect.objectContaining({ version: pricingVersion, cacheWriteUsdPerMillion: "0.125" }),
    }));
    expect(rpc).toHaveBeenCalledExactlyOnceWith("settle_live_ai_dispatch", {
      p_job_id: id, p_input: 100, p_output: 20, p_cached_input: 10, p_cache_write: 30,
      p_provider_request_id: "req_example", p_provider_response_id: "resp_example",
    });
    expect(provider.generateOnce).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["NEXT_PUBLIC_SUPABASE_URL", "https://hoshihrcjuklyyhacktd.supabase.co"],
    ["ECSKWELA_AUTHORING_TEST", "1"],
    ["ECSKWELA_LIVE_AI", undefined],
    ["ECSKWELA_LIVE_AI_PRICING_VERSION", "another-snapshot"],
  ] as const)("blocks live provider activity for %s=%s", async (name, value) => {
    vi.stubEnv(name, value);
    const rpc = vi.fn();
    const provider = { ...simulatedProvider(), mode: "live" as const };

    expect(await executeClaimedPaidJob({ rpc }, liveClaim, { request, pricing, provider }))
      .toMatchObject({ ok: false, reason: "dispatch_disabled" });
    expect(provider.countInput).not.toHaveBeenCalled();
    expect(provider.generateOnce).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a live claim without the workflow reservation before counting", async () => {
    const rpc = vi.fn();
    const provider = { ...simulatedProvider(), mode: "live" as const };
    expect(await executeClaimedPaidJob({ rpc }, liveClaim, { request, pricing, provider }))
      .toMatchObject({ ok: false, reason: "dispatch_disabled" });
    expect(provider.countInput).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(["claim_expired", "stale_draft", "access_lost", "dispatch_disabled", "already_reserved", "insufficient_funds"])(
    "makes no provider submission when the workflow gate returns %s", async (decision) => {
      const rpc = vi.fn();
      const reserve = vi.fn(async () => ({ data: decision, error: null }));
      const provider = { ...simulatedProvider(), mode: "live" as const };
      expect(await executeClaimedPaidJob({ rpc }, liveClaim, { request, pricing, provider, reserve }))
        .toMatchObject({ ok: false, reason: decision });
      expect(reserve).toHaveBeenCalledOnce();
      expect(provider.generateOnce).not.toHaveBeenCalled();
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("keeps chat outside the live transport", async () => {
    const rpc = vi.fn();
    const provider = { ...simulatedProvider(), mode: "live" as const };

    expect(await executeClaimedPaidJob({ rpc }, { ...liveClaim, kind: "chat" }, { request, pricing, provider }))
      .toMatchObject({ ok: false, reason: "dispatch_disabled" });
    expect(provider.countInput).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("FR-COURSE-05 mock drafting limits and guarded reservation", () => {
  const editingClaim = { ...claim, kind: "course_draft" };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(claimedAt);
  });
  afterEach(() => vi.useRealTimers());
  const draftingRequest = JSON.stringify({
    model: "gpt-6-luna", reasoning: { effort: "low" }, input: "Synthetic confirmed passages", max_output_tokens: 12_000,
  });

  it.each([48_000, 48_001])("checks the complete serialized request at %d simulated input tokens", async (inputTokens) => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const reserve = vi.fn(async () => ({ data: "granted", error: null }));
    const provider = simulatedProvider();
    provider.countInput.mockResolvedValue(inputTokens);
    const outcome = await executeClaimedPaidJob({ rpc }, editingClaim, { request: draftingRequest, pricing, provider, reserve });
    expect(provider.countInput).toHaveBeenCalledWith(draftingRequest, expect.any(AbortSignal));
    if (inputTokens === 48_000) {
      expect(outcome.ok).toBe(true);
      expect(reserve).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ p_input: inputTokens, p_output: 12_000 }));
    } else {
      expect(outcome).toMatchObject({ ok: false, reason: "request_bounds" });
      expect(reserve).not.toHaveBeenCalled();
      expect(provider.generateOnce).not.toHaveBeenCalled();
    }
  });

  it("treats a completed payload at the output limit as incomplete after settling usage", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const reserve = vi.fn(async () => ({ data: "granted", error: null }));
    const provider = simulatedProvider();
    provider.generateOnce.mockResolvedValue({ ...response, usage: { input_tokens: 100, output_tokens: 12_000 } });
    expect(await executeClaimedPaidJob({ rpc }, editingClaim, { request: draftingRequest, pricing, provider, reserve }))
      .toMatchObject({ ok: false, reason: "incomplete_response" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("settle_ai_dispatch", { p_job_id: id, p_input: 100, p_output: 12_000 });
  });

  it.each(["stale_draft", "access_lost", "already_reserved"])("skips dispatch when the guarded reservation returns %s", async (reason) => {
    const rpc = vi.fn();
    const reserve = vi.fn(async () => ({ data: reason, error: null }));
    const provider = simulatedProvider();
    expect(await executeClaimedPaidJob({ rpc }, editingClaim, { request: draftingRequest, pricing, provider, reserve }))
      .toMatchObject({ ok: false, reason });
    expect(provider.generateOnce).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});
