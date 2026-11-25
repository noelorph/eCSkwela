import { Worker } from "node:worker_threads";

export async function runDocumentThread(
  entry: string | URL, workerData: object, transferList: ArrayBuffer[], signal: AbortSignal,
): Promise<unknown> {
  signal.throwIfAborted();
  const worker = new Worker(entry, {
    env: {},
    execArgv: [],
    workerData,
    transferList,
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  worker.stdout.resume();
  worker.stderr.resume();

  // Hold the caller's CPU reservation until the parser thread has actually stopped.
  let stopping: ReturnType<Worker["terminate"]> | undefined;
  const terminate = () => stopping ??= worker.terminate();
  const abort = () => { void terminate(); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    return await new Promise<unknown>((resolve, reject) => {
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => reject(new Error("Document execution stopped before reporting.")));
    });
  } finally {
    signal.removeEventListener("abort", abort);
    await terminate();
  }
}
