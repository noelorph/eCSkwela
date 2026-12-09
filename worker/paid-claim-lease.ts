const RENEW_MS = 10_000;
const LEASE_MS = 30_000;

export function watchPaidClaim(
  initialExpiry: number,
  deadline: number,
  shutdown: AbortSignal,
  renew: () => Promise<boolean>,
): { signal: AbortSignal; stop: () => Promise<void> } {
  const heartbeat = new AbortController();
  const signal = AbortSignal.any([heartbeat.signal, shutdown]);
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let nextRenewal: ReturnType<typeof setTimeout> | undefined;
  let inFlight = Promise.resolve();

  function watchLease(expiry: number): void {
    clearTimeout(watchdog);
    const remaining = Math.min(expiry, deadline) - Date.now();
    if (remaining <= 0) heartbeat.abort();
    else watchdog = setTimeout(() => heartbeat.abort(), remaining);
  }

  function scheduleRenewal(): void {
    nextRenewal = setTimeout(() => {
      const requestedAt = Date.now();
      inFlight = Promise.resolve().then(renew).then((confirmed) => {
        if (signal.aborted) return;
        if (!confirmed) {
          heartbeat.abort();
          return;
        }
        // Use the request time so a slow reply cannot extend the server lease locally.
        watchLease(requestedAt + LEASE_MS);
        if (!signal.aborted) scheduleRenewal();
      }).catch(() => heartbeat.abort());
    }, RENEW_MS);
  }

  signal.addEventListener("abort", () => {
    clearTimeout(watchdog);
    clearTimeout(nextRenewal);
  }, { once: true });
  if (!signal.aborted) {
    watchLease(initialExpiry);
    if (!signal.aborted) scheduleRenewal();
  }

  return {
    signal,
    async stop() {
      heartbeat.abort();
      await inFlight;
    },
  };
}
