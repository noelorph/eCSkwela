import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchPaidClaim } from "../paid-claim-lease.ts";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => vi.useRealTimers());

it("NFR-PERF-04 keeps a renewed claim alive past the original lease, bounded by the job deadline", async () => {
  const renew = vi.fn(async () => true);
  const lease = watchPaidClaim(30_000, 45_000, new AbortController().signal, renew);
  try {
    await vi.advanceTimersByTimeAsync(31_000);
    expect(renew).toHaveBeenCalled();
    expect(lease.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(14_000);
    expect(lease.signal.aborted).toBe(true);
  } finally {
    await lease.stop();
  }
});

it("NFR-PERF-04 aborts on the original lease when a renewal is still unconfirmed", async () => {
  let confirm: (confirmed: boolean) => void = () => {};
  const renewal = new Promise<boolean>((resolve) => { confirm = resolve; });
  const lease = watchPaidClaim(30_000, 60_000, new AbortController().signal, () => renewal);
  try {
    await vi.advanceTimersByTimeAsync(30_000);
    expect(lease.signal.aborted).toBe(true);
    confirm(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(lease.signal.aborted).toBe(true);
  } finally {
    confirm(true);
    await lease.stop();
  }
});

it("NFR-PERF-04 aborts immediately when the server refuses renewal", async () => {
  const lease = watchPaidClaim(30_000, 60_000, new AbortController().signal, async () => false);
  try {
    await vi.advanceTimersByTimeAsync(10_000);
    expect(lease.signal.aborted).toBe(true);
  } finally {
    await lease.stop();
  }
});
