import { describe, expect, it, vi } from "vitest";
import { runAiSpendingCommand } from "../../scripts/ai-spending.ts";

const project = "mabcyssdrnklhzvizoof";
const env = {
  SUPABASE_URL: `https://${project}.supabase.co`,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_simulation",
  SUPABASE_SPENDING_OPERATOR_TOKEN: "simulated-operator-token",
};
const status = {
  phase: "test", dispatch_status: "enabled", available_usd: "1.5", prior_usd: "0.5", open_reservations: [],
};

describe("NFR-PERF-04 spending operator command", () => {
  it("refuses an isolated test project before invoking an operator RPC", async () => {
    const call = vi.fn(async () => status);
    await expect(runAiSpendingCommand(["status", "--project-ref", "hoshihrcjuklyyhacktd"], {
      ...env, SUPABASE_URL: "https://hoshihrcjuklyyhacktd.supabase.co",
    }, call)).rejects.toThrow();
    expect(call).not.toHaveBeenCalled();
  });

  it("submits the evidence reference and exact operator amount", async () => {
    const call = vi.fn(async () => status);
    await expect(runAiSpendingCommand([
      "reconcile", "--project-ref", project, "--evidence", "statement-2026-12", "--amount", "0.500000000001",
    ], env, call)).resolves.toEqual(status);
    expect(call).toHaveBeenCalledWith(expect.objectContaining({ origin: env.SUPABASE_URL }), {
      p_action: "reconcile", p_evidence: "statement-2026-12", p_amount: "0.500000000001",
    });
  });

  it("refuses demo cutover when the evidence reference is missing", async () => {
    const call = vi.fn(async () => status);
    await expect(runAiSpendingCommand(["demo", "--project-ref", project], env, call)).rejects.toThrow();
    expect(call).not.toHaveBeenCalled();
  });
});
