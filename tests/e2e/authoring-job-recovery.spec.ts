import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { expect, test, type Page, type Request } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { ExtractionJobStatus, ExtractionReview, retryImportInput } from "@/src/infrastructure/processing/import-contract";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { expectAccessiblePage } from "../support/accessibility";
import { createSavedCourse, openEditorCompanion } from "../support/course-authoring-ui";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, isRunOwnedFixture } from "../support/hosted-project";

const exec = promisify(execFile);
const importStatus = z.object({ job: ExtractionJobStatus, review: ExtractionReview.nullable() });
const jobPathPattern = /^\/api\/authoring\/jobs\/[a-f0-9-]{36}$/;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.use({
  actionTimeout: 15_000,
  navigationTimeout: 20_000,
  viewport: { width: 320, height: 760 },
  reducedMotion: "reduce",
  trace: "off",
  screenshot: "off",
  video: "off",
});
test.setTimeout(300_000);

async function signIn(page: Page, email: string, password: string, role: "professor" | "student") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await button(page, "Sign in").press("Enter");
  await expect(page).toHaveURL(new RegExp(`/${role}$`));
}

function isAction(request: Request, editorPath: string): boolean {
  return request.method() === "POST" && new URL(request.url()).pathname === editorPath &&
    Boolean(request.headers()["next-action"]);
}

async function replayAction(page: Page, request: Request, input: unknown, code: string) {
  // Use the action ID observed from the owning editor for the same production action.
  const response = await page.request.post(request.url(), {
    headers: {
      "Accept": "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8",
      "Next-Action": z.string().min(1).parse(request.headers()["next-action"]),
      "Origin": new URL(request.url()).origin,
    },
    data: JSON.stringify([input]),
  });
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain(`"code":"${code}"`);
}

async function readImport(page: Page, id: string) {
  const response = await page.request.get(API_PATHS.AUTHORING.JOB(id));
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  return importStatus.parse(await response.json());
}

function startWorker(origin: string, secret: string) {
  const worker = spawn(process.execPath, ["worker/authoring.ts"], {
    env: {
      NODE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: origin, SUPABASE_SECRET_KEY: secret, ECSKWELA_AUTHORING_TEST: "1",
    },
    stdio: "ignore",
  });
  const closed = new Promise<number | null>((resolve) => {
    worker.once("error", () => resolve(null));
    worker.once("close", resolve);
  });
  return async () => {
    worker.kill("SIGTERM");
    const timer = setTimeout(() => worker.kill("SIGKILL"), 12_000);
    try {
      expect(await closed).toBe(0);
    } finally {
      clearTimeout(timer);
    }
  };
}

test("NFR-PERF-03 recovers a professor's latest import while preserving saved work", async ({ page, browser, baseURL }) => {
  const { origin } = assertHostedTestConfiguration();
  const fixtureKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!fixtureKey || !workerKey?.startsWith("sb_secret_") || workerKey === fixtureKey) {
    throw new Error("Use separate credentials for isolated test fixtures and the authoring worker.");
  }
  const service = createClient<Database>(origin, fixtureKey, { auth: { persistSession: false } });
  const bucket = service.storage.from("private-course-files");
  const project = new URL(origin).hostname.split(".")[0];
  const cli = process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase";
  async function fixtureSql(statement: string): Promise<void> {
    await exec(cli, ["db", "query", `--remote=${project}`, "--yes", statement],
      { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
  }
  const pdf = await readFile("tests/fixtures/phase-03/readable-import.pdf");
  // Intake can verify the PDF header and cross-reference pointer. Extraction rejects the missing catalogue.
  const rejectedPdf = Buffer.from("%PDF-1.4\nxref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 1 >>\nstartxref\n9\n%%EOF\n");

  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount }) => {
    const ownerId = z.uuid().parse(owner.id);
    const ownerLabel = owner.email.split("@")[0];
    if (!isRunOwnedFixture(runId, ownerLabel) || ownerLabel !== `${runId}-owner`) {
      throw new Error("Expected the professor allocated to this test run.");
    }
    const ownerGuard = `
      perform pg_advisory_xact_lock(5250301);
      if not exists (select 1 from auth.users where id = '${ownerId}'
        and split_part(email, '@', 1) = '${ownerLabel}') then
        raise exception 'Expected the run-owned professor';
      end if;`;
    const failures: unknown[] = [];
    let stopWorker: ReturnType<typeof startWorker> | undefined;
    async function stopTestWorker() {
      const stop = stopWorker;
      stopWorker = undefined;
      await stop?.();
    }
    const foreign = await createAccount("other-professor", "professor");
    const student = await createAccount("restricted-student", "student");

    try {
      // Run against an isolated idle lane. The suite starts the only worker when it needs extraction.
      await fixtureSql(`do $fixture$ begin ${ownerGuard}
        if exists (select 1 from pgmq.q_authoring)
          or exists (select 1 from public.processing_jobs where state = 'running') then
          raise exception 'The recovery browser test needs an idle authoring queue';
        end if;
      end $fixture$;`);

      await signIn(page, owner.email, password, "professor");
      const name = `${runId}-Recovery course`;
      await createSavedCourse(page, name);
      await expect(page).toHaveURL(/\/professor\/courses\/[a-f0-9-]{36}$/);
      const editorPath = new URL(page.url()).pathname;
      const draftId = z.uuid().parse(editorPath.split("/").at(-1));
      const lessons = page.getByRole("tabpanel", { name: "Lessons", exact: true });
      const lessonsTab = page.getByRole("tab", { name: "Lessons", exact: true });
      const importTab = page.getByRole("tab", { name: "Upload and extract text", exact: true });
      const importPanel = page.getByRole("tabpanel", { name: "Upload and extract text", exact: true });
      const section = importPanel.getByRole("region", { name: "Import document", exact: true });
      const status = section.getByRole("status").first();
      const extraction = section.getByRole("region", { name: "Extraction review", exact: true });
      const picker = section.getByLabel("Document file", { exact: true });
      const start = button(page, "Start import");
      const cancel = button(page, "Cancel import");
      const retry = button(page, "Retry import");
      const download = button(page, "Download original");
      const lessonTitle = lessons.getByLabel("Lesson title", { exact: true });
      const initialLesson = `${runId}-Saved lesson`;
      const revisedLesson = `${runId}-Updated lesson`;
      const dirtyLesson = "Unsaved lesson edit";

      async function expectImportCleared() {
        await expect(status).toBeEmpty();
        await expect(picker).toHaveValue("");
        await expect(cancel).toHaveCount(0);
        await expect(retry).toHaveCount(0);
        await expect(download).toHaveCount(0);
      }

      async function saveDraft() {
        const save = page.getByRole("button", { name: "Save draft", exact: true });
        await expect(save).toBeEnabled();
        await save.press("Enter");
        await expect(page.getByRole("status").filter({ hasText: /^Draft saved\.$/ })).toBeVisible({ timeout: 20_000 });
        await expect(save).toBeDisabled();
      }

      const statusRequests: string[] = [];
      let uploads = 0;
      const uploadPath = API_PATHS.FILES.UPLOAD_DOCUMENT(draftId);
      page.on("request", (request) => {
        const url = new URL(request.url());
        const path = url.pathname + url.search;
        if (jobPathPattern.test(path) || path === API_PATHS.AUTHORING.LATEST_JOB(draftId)) statusRequests.push(path);
        if (url.pathname === uploadPath && request.method() === "POST") uploads++;
      });

      async function nextPoll(id?: string) {
        const response = await page.waitForResponse((result) => {
          const path = new URL(result.url()).pathname;
          return id ? path === API_PATHS.AUTHORING.JOB(id) : jobPathPattern.test(path);
        }, { timeout: 15_000 });
        expect(response.status()).toBe(200);
        return importStatus.parse(await response.json());
      }

      async function expectNoPolling() {
        const before = statusRequests.length;
        // Observe for longer than the two-second polling interval.
        await delay(2_300);
        expect(statusRequests).toHaveLength(before);
      }

      async function queueImport(label: string, bytes = pdf) {
        await expect(picker).toBeEnabled();
        await picker.setInputFiles({ name: `${runId}-${label}.pdf`, mimeType: "application/pdf", buffer: bytes });
        await expect(start).toBeEnabled();
        const [receipt] = await Promise.all([
          page.waitForResponse((response) => new URL(response.url()).pathname === uploadPath &&
            response.request().method() === "POST"),
          start.press("Enter"),
        ]);
        expect(receipt.status()).toBe(201);
        const { id: sourceFileId } = z.object({ id: z.uuid() }).parse(await receipt.json());
        await expect(status).toHaveText("Waiting for an extraction worker");
        const { job } = await nextPoll();
        expect(job).toMatchObject({ state: "queued", target_version_id: draftId, source_file_id: sourceFileId });
        return job;
      }

      await lessons.getByRole("button", { name: "Write a lesson", exact: true }).click();
      await lessonTitle.fill(initialLesson);
      await lessons.getByRole("textbox", { name: "Lesson content", exact: true }).fill("The saved lesson stays available after import failure.");
      await saveDraft();
      await openEditorCompanion(lessons, "Lesson outline");
      await lessons.getByRole("button", { name: "Import materials", exact: true }).click();

      let previous = await test.step("Retain an earlier successful extraction", async () => {
        const job = await queueImport("previous-result");
        stopWorker = startWorker(origin, workerKey);
        await expect(extraction.getByRole("textbox", { name: "Page 1" }))
          .toHaveValue(/A stack removes/, { timeout: 50_000 });
        await stopTestWorker();
        const result = await readImport(page, job.id);
        expect(result.job.state).toBe("succeeded");
        expect(result.review?.outcome).toBe("succeeded");
        return result;
      });

      await test.step("Reopen the mounted extraction tab after another editor starts an import", async () => {
        const correction = extraction.getByRole("textbox", { name: "Page 1" });
        const unsaved = "Keep this unsaved extraction correction.";
        const reviewTab = page.getByRole("tab", { name: "Review", exact: true });
        async function reopenImport() {
          await page.bringToFront();
          const [response] = await Promise.all([
            page.waitForResponse((candidate) => candidate.url() === new URL(API_PATHS.AUTHORING.LATEST_JOB(draftId), page.url()).href),
            importTab.press("Enter"),
          ]);
          expect(response.status()).toBe(200);
          expect(response.headers()["cache-control"]).toBe("private, no-store");
          return importStatus.parse(await response.json());
        }
        await correction.fill(unsaved);
        await reviewTab.press("Enter");
        await expect(importPanel).toBeHidden();

        const otherEditor = await page.context().newPage();
        try {
          await otherEditor.goto(editorPath);

          const earlierJobId = previous.job.id;
          const latestImportUrl = new URL(API_PATHS.AUTHORING.LATEST_JOB(draftId), otherEditor.url()).href;
          let latestImport: Promise<unknown> | undefined;
          otherEditor.on("response", (response) => {
            if (response.url() !== latestImportUrl) return;
            latestImport = response.json().then((body: unknown) => {
              const parsed = importStatus.safeParse(body);
              return {
                status: response.status(),
                matchesEarlierJob: parsed.success && parsed.data.job.id === earlierJobId,
                hasReview: parsed.success && Boolean(parsed.data.review),
              };
            }, () => ({ status: response.status(), hasReview: false }));
          });
          const otherTab = otherEditor.getByRole("tab", { name: "Upload and extract text", exact: true });
          await otherTab.press("Enter");
          const otherPanel = otherEditor.getByRole("tabpanel", { name: "Upload and extract text", exact: true });
          const otherImport = otherPanel.getByRole("region", { name: "Import document", exact: true });
          const otherReview = otherImport.getByRole("region", { name: "Extraction review", exact: true });
          const otherCorrection = otherReview.getByRole("textbox", { name: "Page 1" });
          try {
            await expect(otherTab).toHaveAttribute("aria-selected", "true");
            await expect(otherPanel).toBeVisible();
            await expect(otherCorrection).toBeEditable();
          } catch (error) {
            await test.info().attach("Second-tab import response", {
              body: JSON.stringify({
                tabSelected: await otherTab.getAttribute("aria-selected", { timeout: 1_000 }),
                panelVisible: await otherPanel.isVisible(),
                visibility: await otherEditor.evaluate(() => document.visibilityState),
                response: await latestImport ?? { observed: false },
              }),
              contentType: "application/json",
            });
            throw error;
          }
          await otherCorrection.fill("Corrections saved in the other editor.");
          await button(otherEditor, "Save corrections").press("Enter");
          await expect(otherEditor.getByRole("status").filter({ hasText: /^Corrections saved\.$/ })).toBeVisible();
          const original = await reopenImport();
          expect(original.job.id).toBe(previous.job.id);
          expect(original.review?.review_revision).toBe(1);
          previous = original;
          await expect(status).toContainText("The saved extraction changed.");
          await expect(correction).toHaveValue(unsaved);
          await expect(button(page, "Save corrections")).toBeDisabled();
          await expect(correction).toHaveValue(unsaved);
          await reviewTab.press("Enter");
          await expect(importPanel).toBeHidden();

          await otherEditor.bringToFront();
          await otherImport.getByLabel("Document file", { exact: true }).setInputFiles({
            name: `${runId}-other-editor.pdf`, mimeType: "application/pdf", buffer: pdf,
          });
          const [response] = await Promise.all([
            otherEditor.waitForResponse((candidate) => jobPathPattern.test(new URL(candidate.url()).pathname)),
            button(otherEditor, "Start import").press("Enter"),
          ]);
          expect(response.status()).toBe(200);
          const { job } = importStatus.parse(await response.json());
          expect(job).toMatchObject({ state: "queued", target_version_id: draftId });
          expect(job.id).not.toBe(previous.job.id);
          await expectNoPolling();
          expect((await reopenImport()).job.id).toBe(job.id);
          await expect(status).toContainText("Save or discard your corrections to show the latest import.");
          await expect(correction).toHaveValue(unsaved);
          await expect(start).toBeDisabled();
          await expectNoPolling();

          const [poll] = await Promise.all([
            nextPoll(job.id),
            button(page, "Discard corrections").press("Enter"),
          ]);
          expect(poll.job.id).toBe(job.id);
          await expect(status).toHaveText("Waiting for an extraction worker");
          await expect(status).toBeFocused();
          await expect(extraction).toHaveCount(0);
          await cancel.press("Enter");
          await expectImportCleared();
          await lessonsTab.press("Enter");
          await expect(lessonTitle).toHaveValue(initialLesson);
          expect((await reopenImport()).job.failure_code).toBe("cancelled");
          await expectImportCleared();
        } finally {
          await otherEditor.close();
        }
      });

      const cancellation = await test.step("Pause for a hidden extraction panel and offline browser, then cancel as the owner", async () => {
        const job = await queueImport("cancel");
        await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
        await page.getByRole("tab", { name: "Review", exact: true }).press("Enter");
        await expect(importPanel).toBeHidden();
        await expectNoPolling();
        await importTab.press("Enter");
        await expect(importPanel).toBeVisible();
        expect((await nextPoll(job.id)).job.id).toBe(job.id);
        await page.context().setOffline(true);
        try {
          await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
          await expectNoPolling();
        } finally {
          await page.context().setOffline(false);
        }
        await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
        expect((await nextPoll(job.id)).job.id).toBe(job.id);
        await lessonsTab.press("Enter");
        await lessonTitle.fill(dirtyLesson);
        await importTab.press("Enter");
        const [request] = await Promise.all([
          page.waitForRequest((candidate) => isAction(candidate, editorPath)),
          cancel.press("Enter"),
        ]);
        await expectImportCleared();
        await expect(status).toBeFocused();
        await expectNoPolling();
        const result = await readImport(page, job.id);
        expect(result.job).toMatchObject({ state: "failed", failure_code: "cancelled", finished_at: expect.any(String) });
        expect(await readImport(page, job.id)).toEqual(result);
        return request;
      });

      const expired = await test.step("Enforce the stored deadline during the owner's status read with the worker stopped", async () => {
        const job = await queueImport("deadline");
        const id = z.uuid().parse(job.id);
        await page.context().setOffline(true);
        try {
          await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
          await fixtureSql(`do $fixture$ begin ${ownerGuard}
            update public.processing_jobs
            set accepted_at = statement_timestamp() - interval '601 seconds',
                deadline_at = statement_timestamp() - interval '1 second'
            where id = '${id}' and owner_id = '${ownerId}' and state = 'queued';
            if not found then raise exception 'Expected a queued job in this fixture run'; end if;
          end $fixture$;`);
        } finally {
          await page.context().setOffline(false);
        }
        await expect(status).toContainText("Processing timed out.");
        await expect(retry).toBeEnabled();
        const timedOut = await readImport(page, id);
        expect(timedOut.job).toMatchObject({ state: "failed", failure_code: "timed_out", finished_at: expect.any(String) });

        await lessonsTab.press("Enter");
        await expect(lessonTitle).toHaveValue(dirtyLesson);
        await lessonTitle.fill(revisedLesson);
        await saveDraft();
        const draft = await owner.client.from("course_versions").select("draft_revision").eq("id", draftId).single();
        expect(draft.error).toBeNull();
        const revision = z.number().int().positive().parse(draft.data?.draft_revision);
        expect(revision).toBeGreaterThan(job.input_draft_revision);
        await lessonTitle.fill(dirtyLesson);
        await importTab.press("Enter");
        return { job: timedOut.job, revision };
      });

      const accepted = await test.step("Retry the retained original with one request key after losing the response", async () => {
        const requests: Request[] = [];
        const editorUrl = new URL(editorPath, page.url()).href;
        const uploadsBeforeRetry = uploads;
        await page.route(editorUrl, async (route) => {
          const request = route.request();
          if (!isAction(request, editorPath)) return route.continue();
          requests.push(request);
          if (requests.length === 1) {
            // Commit the unmodified action, then lose only the browser's response.
            const response = await route.fetch();
            expect(response.status()).toBe(200);
            await route.abort("failed");
            return;
          }
          await route.continue();
        });
        try {
          await retry.press("Enter");
          await expect(page.getByRole("alert").filter({ hasText: "Select Retry import again" })).toBeVisible();
          await expect(retry).toBeFocused();
          await retry.press("Enter");
          await expect(status).toHaveText("Waiting for an extraction worker");
          await expect(status).toBeFocused();
        } finally {
          await page.unroute(editorUrl);
        }
        expect(uploads).toBe(uploadsBeforeRetry);
        expect(requests).toHaveLength(2);
        expect(requests[1].postData()).toBe(requests[0].postData());
        const input = z.tuple([retryImportInput]).parse(JSON.parse(requests[0].postData() ?? ""))[0];
        expect(input).toMatchObject({
          jobId: expired.job.id, draftId, draftRevision: expired.revision, fileId: expired.job.source_file_id,
        });
        const fresh = (await nextPoll()).job;
        expect(fresh.id).not.toBe(expired.job.id);
        expect(fresh).toMatchObject({
          state: "queued", retry_of_job_id: expired.job.id, target_version_id: draftId,
          source_file_id: expired.job.source_file_id, input_draft_revision: expired.revision,
        });
        const linked = await service.from("processing_jobs").select("id,request_key")
          .eq("owner_id", ownerId).eq("retry_of_job_id", expired.job.id);
        expect(linked).toMatchObject({ error: null, data: [{ id: fresh.id, request_key: input.requestKey }] });
        return { input, request: requests[0], fresh };
      });

      await test.step("Reopen only the latest import and keep old results, the original and draft protected", async () => {
        const beforeReload = statusRequests.length;
        await page.reload();
        await expect(lessonTitle).toHaveValue(dirtyLesson);
        await importTab.press("Enter");
        await expect(status).toHaveText("Waiting for an extraction worker");
        await expect(extraction).toHaveCount(0);
        await nextPoll(accepted.fresh.id);
        expect(new Set(statusRequests.slice(beforeReload))).toEqual(new Set([
          API_PATHS.AUTHORING.LATEST_JOB(draftId), API_PATHS.AUTHORING.JOB(accepted.fresh.id),
        ]));
        expect(await readImport(page, previous.job.id)).toEqual(previous);
        expect((await readImport(page, expired.job.id)).job).toEqual(expired.job);
        const original = await page.request.get(API_PATHS.FILES.DOWNLOAD(expired.job.source_file_id));
        expect(original.status()).toBe(200);
        expect(await original.body()).toEqual(pdf);

        for (const [account, role] of [[foreign, "professor"], [student, "student"]] as const) {
          const context = await browser.newContext({ baseURL });
          try {
            const visitor = await context.newPage();
            await signIn(visitor, account.email, password, role);
            expect((await visitor.request.get(API_PATHS.AUTHORING.JOB(accepted.fresh.id))).status()).toBe(403);
            expect((await visitor.request.get(API_PATHS.AUTHORING.LATEST_JOB(draftId))).status()).toBe(403);
            expect((await visitor.request.get(API_PATHS.FILES.DOWNLOAD(expired.job.source_file_id))).status())
              .toBe(role === "professor" ? 404 : 403);
            await replayAction(visitor, cancellation, { jobId: accepted.fresh.id }, "PERMISSION_DENIED");
            await replayAction(visitor, accepted.request, { ...accepted.input, requestKey: randomUUID() }, "PERMISSION_DENIED");
            await visitor.goto(editorPath);
            await expect(visitor.getByRole("region", { name: "Import document" })).toHaveCount(0);
          } finally {
            await context.close();
          }
        }
        expect((await readImport(page, accepted.fresh.id)).job.state).toBe("queued");
        await replayAction(page, accepted.request, {
          ...accepted.input, fileId: previous.job.source_file_id, requestKey: randomUUID(),
        }, "PERMISSION_DENIED");
        await replayAction(page, accepted.request, {
          ...accepted.input, draftRevision: expired.job.input_draft_revision, requestKey: randomUUID(),
        }, "STALE_REVISION");
        await cancel.press("Enter");
        await expectImportCleared();
      });

      await test.step("Offer the named file chooser after a rejected document", async () => {
        await page.bringToFront();
        const job = await queueImport("rejected-document", rejectedPdf);
        stopWorker = startWorker(origin, workerKey);
        const replace = button(page, "Choose another file");
        await expect(replace).toBeVisible({ timeout: 50_000 });
        await expect(retry).toHaveCount(0);
        const rejected = await readImport(page, job.id);
        expect(rejected.job.state).toBe("failed");
        expect(["invalid_input", "unreadable"]).toContain(rejected.job.failure_code);
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), replace.press("Enter")]);
        await expect(picker).toBeFocused();
        await chooser.setFiles({ name: `${runId}-replacement.pdf`, mimeType: "application/pdf", buffer: pdf });
        await expect(start).toBeEnabled();
        await expect(status).toHaveAttribute("aria-atomic", "true");
        await expect.poll(() => page.evaluate(() =>
          document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        expect(await replace.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        await expectAccessiblePage(page);
        await expectNoPolling();
        await lessonsTab.press("Enter");
        await expect(lessonTitle).toHaveValue(dirtyLesson);
        expect(await readImport(page, previous.job.id)).toEqual(previous);
      });
    } catch (error) {
      failures.push(error);
    } finally {
      try {
        await stopTestWorker();
      } catch (error) {
        failures.push(error);
      }
      try {
        await fixtureSql(`do $fixture$ begin ${ownerGuard}
          perform pgmq.delete('authoring', q.msg_id)
          from pgmq.q_authoring q join public.processing_jobs j on j.queue_message_id = q.msg_id
          where j.owner_id = '${ownerId}' and q.message = jsonb_build_object('job_id', j.id);
          delete from public.source_segments s using public.extraction_runs r, public.processing_jobs j
          where s.extraction_run_id = r.id and r.job_id = j.id and j.owner_id = '${ownerId}';
          delete from public.extraction_runs r using public.processing_jobs j
          where r.job_id = j.id and j.owner_id = '${ownerId}';
          delete from public.processing_jobs where owner_id = '${ownerId}';
          delete from public.source_files where owner_id = '${ownerId}'
            and starts_with(original_filename, '${runId}-');
        end $fixture$;`);
        const objects = await bucket.list(ownerId);
        if (objects.error) throw new Error("Could not list the run-owned originals.");
        const keys = objects.data.map(({ name }) => `${ownerId}/${z.uuid().parse(name)}`);
        if (keys.length && (await bucket.remove(keys)).error) throw new Error("Could not remove the run-owned originals.");
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Browser recovery or fixture cleanup failed.");
  });
});
