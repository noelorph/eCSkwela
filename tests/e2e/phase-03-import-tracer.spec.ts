import { observeBrowserAction } from "../support/observe-browser-action";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, assertHostedTestReadiness, isRunOwnedFixture } from "../support/hosted-project";

const execFileAsync = promisify(execFile);
const fixturePath = resolve("tests/fixtures/phase-03/readable-import.pdf");
const sourceText = "A stack removes the most recently added item first.";
const correctedText = "A stack follows last-in, first-out order.";

test.use({
  actionTimeout: 15_000,
  navigationTimeout: 15_000,
  viewport: { width: 320, height: 760 },
  reducedMotion: "reduce",
  trace: "off",
  screenshot: "off",
  video: "off",
});
test.setTimeout(240_000);

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await observeBrowserAction(page, "pdf-sign-in", async () => {
    await page.getByRole("button", { name: "Sign in", exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/professor$/);
  }, async (confirmed) => {
    const destination = () => {
      const path = new URL(page.url()).pathname;
      return ["/professor", "/sign-in", "/student", "/account/status"].includes(path) ? path : "other";
    };
    const atAssertion = destination();
    if (confirmed || atAssertion !== "/sign-in") return { atAssertion };
    const started = performance.now();
    const redirected = await page.waitForURL(/\/professor$/, { timeout: 5_000 }).then(() => true, () => false);
    return {
      atAssertion,
      afterObservation: destination(),
      lateRedirectMs: redirected ? Math.round(performance.now() - started) : undefined,
    };
  }, {
    credentialForm: true,
    pending: page.getByRole("button", { name: "Signing in…", exact: true }),
    messages: [
      "Sign-in failed. Check your email and password.",
      "Sign-in is temporarily unavailable. Try again in a moment.",
      "Enter a valid email and password.",
    ],
  });
}

async function authoringQueueCount(): Promise<number> {
  const { origin } = assertHostedTestConfiguration();
  const project = new URL(origin).hostname.split(".")[0];
  const { stdout } = await execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
    ["db", "query", `--remote=${project}`, "--read-only", "--output-format", "json",
      "select count(*)::integer as count from pgmq.q_authoring"],
    { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
  const rows = z.tuple([z.object({ count: z.number() })]);
  return z.union([rows, z.object({ rows }).transform((result) => result.rows)]).parse(JSON.parse(stdout))[0].count;
}

async function removeImportFixtures(runId: string, ownerId: string): Promise<void> {
  await assertHostedTestReadiness();
  const { origin } = assertHostedTestConfiguration();
  const owner = z.uuid().parse(ownerId);
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || !isRunOwnedFixture(runId, `${runId}-owner`)) {
    throw new Error("Import cleanup requires the isolated test key and the run-owned professor.");
  }
  const bucket = createClient(origin, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from("private-course-files");
  const project = new URL(origin).hostname.split(".")[0];

  // Use the worker's transaction lock while removing only this run owner's jobs and deliveries.
  await execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
    ["db", "query", `--remote=${project}`, "--yes", `
      do $fixture_cleanup$
      declare
        job_ids uuid[];
        run_ids uuid[];
      begin
        perform pg_advisory_xact_lock(5250301);
        if not exists (select 1 from auth.users where id = '${owner}'
          and split_part(email, '@', 1) = '${runId}-owner') then
          raise exception 'Unexpected import fixture owner';
        end if;
        select array(select id from public.processing_jobs where owner_id = '${owner}') into job_ids;
        select array(select id from public.extraction_runs where job_id = any(job_ids)) into run_ids;
        perform pgmq.delete('authoring', queue_message_id) from public.processing_jobs where id = any(job_ids);
        delete from public.source_segments where extraction_run_id = any(run_ids);
        delete from public.extraction_runs where id = any(run_ids);
        delete from public.processing_jobs where id = any(job_ids);
        delete from public.source_files where owner_id = '${owner}';
      end
      $fixture_cleanup$;
    `], { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });

  const objects = await bucket.list(owner);
  if (objects.error) throw new Error("Could not list the run owner's private fixtures.");
  const keys = objects.data.map(({ name }) => `${owner}/${z.uuid().parse(name)}`);
  if (keys.length && (await bucket.remove(keys)).error) throw new Error("Could not remove the run owner's private fixtures.");
}

test("FR-COURSE-03/04 and NFR-PERF-03 restore, review and confirm a private readable PDF in Lessons", async ({
  page, browser, baseURL,
}) => {
  const { origin } = assertHostedTestConfiguration();
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!workerKey?.startsWith("sb_secret_") || workerKey === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Use the isolated authoring worker secret and separate fixture credentials.");
  }

  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount }) => {
    const foreign = await createAccount("other-professor", "professor");
    const bytes = await readFile(fixturePath);
    const filename = `${runId}-Leçon.pdf`;
    const failures: unknown[] = [];
    let worker: ChildProcess | undefined;
    let workerExited: Promise<unknown> | undefined;

    try {
      // The worker claims from a shared lane. This tracer needs an idle isolated queue.
      expect(await authoringQueueCount()).toBe(0);
      await signIn(page, owner.email, password);
      await page.getByRole("button", { name: "Create course", exact: true }).press("Enter");
      await page.getByRole("dialog", { name: "Choose course format" })
        .getByRole("button", { name: "Text", exact: true }).click();
      await expect(page).toHaveURL(/\/professor\/courses\/[a-f0-9-]{36}$/);
      const editorPath = new URL(page.url()).pathname;
      const draftId = z.uuid().parse(editorPath.split("/").at(-1));
      const uploadPath = `/api/files/uploads/${draftId}`;
      let uploads = 0;
      page.on("request", (request) => {
        if (request.method() === "POST" && new URL(request.url()).pathname === uploadPath) uploads++;
      });

      const lessons = page.getByRole("tabpanel", { name: "Lessons", exact: true });
      const section = lessons.getByRole("region", { name: "Import document", exact: true });
      const picker = section.getByLabel("Document file", { exact: true });
      const start = section.getByRole("button", { name: "Start import", exact: true });
      const title = page.getByLabel("Course title", { exact: true });
      const lessonTitle = page.getByLabel("Lesson title", { exact: true });
      const savedTitle = `${runId} PDF import fixture`;
      await title.fill(savedTitle);
      await lessons.getByRole("button", { name: "Save draft", exact: true }).press("Enter");
      await expect(page.getByRole("heading", { name: savedTitle, exact: true })).toBeVisible();
      const draft = await owner.client.from("course_versions").select("draft_revision").eq("id", draftId).single();
      if (draft.error) throw new Error("Could not read the owner fixture's saved draft.");
      await lessonTitle.fill("Unsaved lesson while importing");

      const accepted = await test.step("Upload once and observe acceptance and a real status response", async () => {
        await expectAccessiblePage(page);
        await picker.setInputFiles({ name: filename, mimeType: "application/pdf", buffer: bytes });
        const [receipt] = await Promise.all([
          page.waitForResponse((response) => new URL(response.url()).pathname === uploadPath &&
            response.request().method() === "POST"),
          start.press("Enter"),
        ]);
        expect(receipt.status()).toBe(201);
        const firstPoll = page.waitForResponse((response) =>
          /^\/api\/authoring\/jobs\/[a-f0-9-]+$/.test(new URL(response.url()).pathname)).catch(() => null);
        const uploadBody: unknown = await receipt.json();
        const uploaded = z.object({ id: z.uuid() }).parse(uploadBody);
        expect(uploadBody).toMatchObject({
          kind: "document", original_filename: filename, media_type: "application/pdf", byte_size: bytes.byteLength,
        });
        await expect(section.getByRole("status").filter({ hasText: /^Queued$/ })).toBeVisible();
        const status = await firstPoll;
        if (!status) throw new Error("Lessons did not poll the accepted import.");
        expect(status.status()).toBe(200);
        expect(status.headers()["cache-control"]).toContain("no-store");
        const { job } = z.object({ job: ExtractionJobStatus }).parse(await status.json());
        expect(job).toMatchObject({
          state: "queued",
          source_file_id: uploaded.id, target_version_id: draftId, input_draft_revision: draft.data.draft_revision,
        });
        await expect(start).toBeFocused();
        await expect(lessonTitle).toHaveValue("Unsaved lesson while importing");
        return job;
      });

      const jobPath = `/api/authoring/jobs/${accepted.id}`;
      const originalPath = `/api/files/${accepted.source_file_id}`;
      const extraction = section.getByRole("region", { name: "Extraction review", exact: true });
      const pageOne = extraction.getByRole("textbox", { name: "Page 1", exact: true });
      const original = section.getByRole("button", { name: "Download original", exact: true });

      await test.step("Reopen Lessons and compare the original attachment", async () => {
        await page.reload();
        const restoredPoll = page.waitForResponse((response) => new URL(response.url()).pathname === jobPath)
          .catch(() => null);
        await expect(lessons).toBeVisible();
        await expect(title).toHaveValue(savedTitle);
        await expect(section.getByRole("status").filter({ hasText: /^Queued$/ })).toBeVisible();
        expect((await restoredPoll)?.status()).toBe(200);
        const statusUrl = new URL(jobPath, page.url()).href;
        await page.route(statusUrl, (route) => route.fulfill({
          status: 401,
          json: { status: "error", code: "AUTHENTICATION_REQUIRED", message: "Sign in again.", request_id: "tracer-status" },
        }));
        await expect(section.getByText("Import status unavailable", { exact: true })).toBeVisible();
        await expect(section.getByText("Last seen as queued.", { exact: true })).toBeVisible();
        await expect(section.getByRole("alert")).toContainText("Sign in again");
        await expect(section.getByText("Reference tracer-status", { exact: true })).toBeVisible();
        await page.unroute(statusUrl);
        await section.getByRole("button", { name: "Recheck status", exact: true }).press("Enter");
        await expect(section.getByRole("status").filter({ hasText: /^Queued$/ })).toBeVisible();
        expect(await authoringQueueCount()).toBe(1);

        worker = spawn(process.execPath, ["worker/authoring.ts"], {
          env: { NODE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: origin,
            SUPABASE_SECRET_KEY: workerKey, ECSKWELA_AUTHORING_TEST: "1" },
          stdio: "ignore",
        });
        workerExited = once(worker, "close").catch(() => undefined);
        await expect(pageOne).toBeVisible({ timeout: 90_000 });
        expect(await pageOne.inputValue()).toContain(sourceText);
        await expect(extraction.getByRole("list", { name: "Extracted source text" }).getByRole("listitem")).toHaveCount(1);
        const [download, transfer] = await Promise.all([
          page.waitForEvent("download"),
          page.waitForResponse((response) => new URL(response.url()).pathname === originalPath),
          original.press("Enter"),
        ]);
        expect(transfer.status()).toBe(200);
        expect(download.suggestedFilename()).toBe(filename);
        const path = await download.path();
        if (!path) throw new Error("The private original was not downloaded.");
        expect(await readFile(path)).toEqual(bytes);
        expect(uploads).toBe(1);
      });

      await test.step("Save a correction, then explicitly confirm the saved revision", async () => {
        const save = extraction.getByRole("button", { name: "Save corrections", exact: true });
        const discard = extraction.getByRole("button", { name: "Discard corrections", exact: true });
        const confirm = extraction.getByRole("button", { name: "Confirm extraction", exact: true });
        await expect.poll(() => page.evaluate(
          () => innerWidth === 320 && document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        )).toBe(true);
        for (const control of [picker, start, original, pageOne, save, discard, confirm]) {
          expect(await control.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        }
        await expectAccessiblePage(page);
        await expectControlAtDoubleZoom(page, confirm);

        await lessonTitle.fill("Unsaved lesson while reviewing");
        const rawText = await pageOne.inputValue();
        await picker.setInputFiles({ name: filename, mimeType: "application/pdf", buffer: bytes });
        await pageOne.fill(correctedText);
        await expect(start).toHaveAttribute("aria-disabled", "true");
        await start.press("Enter");
        await expect(pageOne).toHaveValue(correctedText);

        const originalUrl = new URL(originalPath, page.url()).href;
        await page.route(originalUrl, (route) => route.fulfill({
          status: 503,
          json: { status: "error", code: "UNAVAILABLE", message: "The original is unavailable.", request_id: "tracer-download" },
        }));
        await original.press("Enter");
        await expect(section.getByRole("alert")).toHaveText("The original is unavailable.");
        await expect(section.getByText("Reference tracer-download", { exact: true })).toBeVisible();
        await expect(original).toBeFocused();
        await expect(page).toHaveURL(new URL(editorPath, page.url()).href);
        await expect(lessonTitle).toHaveValue("Unsaved lesson while reviewing");
        await expect(pageOne).toHaveValue(correctedText);
        await page.unroute(originalUrl);

        await page.route(originalUrl, (route) => route.fulfill({
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "X-Original-Byte-Size": String(bytes.length),
            "Content-Disposition": `attachment; filename="original.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`,
          },
          body: bytes.subarray(0, 15),
        }));
        await original.press("Enter");
        await expect(section.getByRole("alert")).toHaveText("The original document could not be downloaded. Try again.");
        await expect(original).toBeFocused();
        await expect(pageOne).toHaveValue(correctedText);
        await page.unroute(originalUrl);
        expect(uploads).toBe(1);

        await discard.press("Enter");
        await expect(pageOne).toHaveValue(rawText);
        await expect(start).toHaveAttribute("aria-disabled", "false");
        await pageOne.fill(correctedText);
        await expect(start).toHaveAttribute("aria-disabled", "true");
        await expect(confirm).toHaveAttribute("aria-disabled", "true");
        await save.press("Enter");
        await expect(extraction.getByRole("status")).toHaveText("Corrections saved.");
        await expect(save).toBeFocused();
        await expect(start).toHaveAttribute("aria-disabled", "false");
        const before = await page.request.get(jobPath);
        expect(before.status()).toBe(200);
        const saved = z.object({ job: ExtractionJobStatus, review: ExtractionReview }).parse(await before.json());
        expect(saved.review).toMatchObject({ review_revision: 1, confirmed_revision: null, confirmed_by: null, confirmed_at: null });

        await expect(confirm).toHaveAttribute("aria-disabled", "false");
        await confirm.press("Enter");
        await expect(extraction.getByRole("status")).toHaveText("Confirmed revision 1.");
        await expect(confirm).toBeFocused();
        await expect(lessonTitle).toHaveValue("Unsaved lesson while reviewing");
        await page.reload();
        await expect(pageOne).toHaveValue(correctedText);
        await expect(extraction.getByRole("status")).toHaveText("Confirmed revision 1.");

        const response = await page.request.get(jobPath);
        expect(response.status()).toBe(200);
        const { job, review } = z.object({ job: ExtractionJobStatus, review: ExtractionReview }).parse(await response.json());
        expect(job).toMatchObject({ id: accepted.id, state: "succeeded", extraction_run_id: saved.review.id });
        expect(review).toMatchObject({
          id: saved.review.id, job_id: accepted.id, source_file_id: accepted.source_file_id,
          review_revision: 1, confirmed_revision: 1, confirmed_by: owner.id,
        });
        expect(review.confirmed_at).toEqual(expect.any(String));
        expect(review.segments).toHaveLength(1);
        const [segment] = review.segments;
        expect(segment).toMatchObject({ position: 1, page_number: 1, method: "native", text: expect.stringContaining(sourceText) });
        expect(review.corrected_text).toEqual({ [segment.id]: correctedText });
        expect(await owner.client.from("course_versions").select("draft_revision").eq("id", draftId).single())
          .toMatchObject({ error: null, data: { draft_revision: draft.data.draft_revision } });
      });

      await test.step("A different approved professor cannot retrieve the draft, result or original", async () => {
        const foreignContext = await browser.newContext({ baseURL });
        try {
          const foreignPage = await foreignContext.newPage();
          await signIn(foreignPage, foreign.email, password);
          await foreignPage.goto(editorPath);
          await expect(foreignPage.getByRole("region", { name: "Import document", exact: true })).toHaveCount(0);
          const [status, download] = await Promise.all([
            foreignPage.request.get(jobPath),
            foreignPage.request.get(originalPath),
          ]);
          expect(status.status()).toBe(403);
          expect(download.status()).toBe(404);
          for (const response of [status, download]) {
            expect(await response.json()).toEqual({
              status: "error", code: "PERMISSION_DENIED", message: expect.any(String), request_id: expect.any(String),
            });
            expect(response.headers()["content-disposition"]).toBeUndefined();
          }
        } finally {
          await foreignContext.close();
        }
      });
    } catch (error) {
      failures.push(error);
    } finally {
      if (worker && workerExited) {
        worker.kill("SIGTERM");
        const exited = await Promise.race([workerExited.then(() => true), delay(10_000, false, { ref: false })]);
        if (!exited) {
          worker.kill("SIGKILL");
          await workerExited;
        }
      }
      try {
        await removeImportFixtures(runId, owner.id);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "PDF tracer and fixture cleanup failed.");
  });
});
