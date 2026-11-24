import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { expect, test } from "vitest";
import { reserveAuthoringLane } from "../../../worker/authoring-lane";

test("NFR-PERF-03 a competing process cannot enter the local lane while its parser uses CPU", async () => {
  const entry = new URL("../../../worker/authoring-lane.ts", import.meta.url);
  const script = `
    import { Worker } from "node:worker_threads";
    import { reserveAuthoringLane } from ${JSON.stringify(entry.href)};
    const lane = await reserveAuthoringLane(0);
    const parse = new Worker(
      'const { parentPort } = require("node:worker_threads"); parentPort.postMessage("running"); while (true) {}',
      { eval: true, execArgv: [] },
    );
    parse.once("message", () => {
      setImmediate(() => console.log(lane.address().port));
    });
  `;
  const supervisor = spawn(process.execPath, ["--input-type=module", "--eval", script], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const output = createInterface({ input: supervisor.stdout });
  const closed = once(supervisor, "close");
  let stderr = "";
  supervisor.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
  let port: number;
  try {
    const [reportedPort] = await Promise.race([
      once(output, "line", { signal: AbortSignal.timeout(8_000) }),
      closed.then(([code]) => { throw new Error(`Authoring test child exited (${code}). ${stderr}`); }),
    ]);
    port = Number(reportedPort);
    expect(port).toBeGreaterThan(0);
    await expect(reserveAuthoringLane(port)).rejects.toMatchObject({ code: "EADDRINUSE" });
  } finally {
    output.close();
    supervisor.kill("SIGKILL");
    await closed;
  }
  const next = await reserveAuthoringLane(port);
  await new Promise<void>((resolve, reject) => next.close((error) => error ? reject(error) : resolve()));
}, 10_000);
