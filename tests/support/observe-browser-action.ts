import { setTimeout } from "node:timers/promises";
import type { Locator, Page, Request, Response } from "@playwright/test";
import { z } from "zod";

const uuid = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const code = /"code":"(INVALID_INPUT|STALE_REVISION|UNAVAILABLE|AUTHENTICATION_REQUIRED|PERMISSION_DENIED)"/;

export async function observeBrowserAction(
  page: Page,
  name: string,
  run: () => Promise<void>,
  inspect: (confirmed: boolean) => Promise<Record<string, unknown>>,
  options: { create?: boolean; credentialForm?: boolean; messages: readonly string[]; pending?: Locator },
): Promise<void> {
  const started = performance.now();
  const path = new URL(page.url()).pathname;
  const requests = new Set<Request>();
  const responses: Record<string, unknown>[] = [];
  const reads: Promise<void>[] = [];
  let requestKey: string | undefined;
  let expectedRevision: number | undefined;
  const onRequest = (request: Request) => {
    if (request.method() !== "POST" || new URL(request.url()).pathname !== path ||
        !request.headers()["next-action"]) return;
    requests.add(request);
    if (!options.create) return;
    const body = request.postData() ?? "";
    requestKey = body.match(new RegExp(`name="\\d*_?request_key"\\r?\\n\\r?\\n(${uuid})\\r?\\n`))?.[1];
    const revision = body.match(/name="\d*_?draft_revision"\r?\n\r?\n(\d+)\r?\n/)?.[1];
    expectedRevision = revision === undefined ? undefined : Number(revision);
  };
  const onResponse = (response: Response) => {
    if (!requests.has(response.request())) return;
    const http = response.status();
    const observation: Record<string, unknown> = { http, elapsedMs: Math.round(performance.now() - started) };
    responses.push(observation);
    if (options.credentialForm) return;
    reads.push(response.text().then((body) => {
      const reference = body.match(new RegExp(`"request_id":"(${uuid})"`))?.[1];
      const assessmentId = options.create
        ? body.match(new RegExp(`"assessment_id":"(${uuid})"`))?.[1]
        : undefined;
      Object.assign(observation, { code: body.match(code)?.[1], reference, assessmentId });
    }).catch(() => {}));
  };
  page.on("request", onRequest);
  page.on("response", onResponse);
  let confirmed = false;
  try {
    await run();
    confirmed = true;
  } finally {
    const elapsedMs = Math.round(performance.now() - started);
    page.off("request", onRequest);
    page.off("response", onResponse);
    const visible = await Promise.all(options.messages.map(async (message) =>
      await page.getByText(message, { exact: true }).first().isVisible().catch(() => false) ? message : null));
    const pending = await options.pending?.isVisible().catch(() => false);
    const persisted = await inspect(confirmed).catch(() => ({ read: "failed" }));
    // An action may still be in flight after a timed-out assertion.
    await Promise.race([Promise.all(reads), setTimeout(500, undefined, { ref: false })]);
    console.log("[browser-action]", JSON.stringify({
      name, confirmed, elapsedMs, dispatched: requests.size, returned: responses,
      requestKey: z.uuid().safeParse(requestKey).data, expectedRevision,
      visible: visible.filter(Boolean), pending, persisted,
    }));
  }
}

export const assessmentActionMessages = [
  "Assessment draft added.",
  "Assessment saved.",
  "Check the assessment, answer options and policy fields.",
  "The course or assessment draft has changed. Reload before adding another assessment.",
  "The request could not be confirmed. Reload to check your saved work.",
  "Assessment creation could not be confirmed. Try again to recover the draft.",
  "This account cannot perform that action.",
  "Sign in with an approved account to continue.",
];
