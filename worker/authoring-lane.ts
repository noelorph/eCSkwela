import { once } from "node:events";
import { createServer } from "node:net";
import type { Server } from "node:net";

const AUTHORING_LANE_PORT = 52_503;

export async function reserveAuthoringLane(port = AUTHORING_LANE_PORT): Promise<Server> {
  // The local prototype runs on one host. Keep the reservation in the same
  // process as its parser thread so the kernel releases both on process exit.
  const lane = createServer((socket) => socket.destroy());
  const listening = once(lane, "listening");
  lane.listen({ host: "127.0.0.1", port, exclusive: true });
  await listening;
  return lane;
}
