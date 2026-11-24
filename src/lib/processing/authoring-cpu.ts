import { createServer } from "node:net";
import { once } from "node:events";

export const AUTHORING_CPU_PORT = 52_504;

export async function tryReserveAuthoringCpu(): Promise<(() => Promise<void>) | null> {
  // Both the web process and the queue supervisor run on the same prototype host.
  const lane = createServer((socket) => socket.destroy());
  const listening = once(lane, "listening");
  lane.listen({ host: "127.0.0.1", port: AUTHORING_CPU_PORT, exclusive: true });
  try {
    await listening;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EADDRINUSE") return null;
    throw error;
  }
  return () => new Promise<void>((resolve, reject) => {
    lane.close((error) => error ? reject(error) : resolve());
  });
}
