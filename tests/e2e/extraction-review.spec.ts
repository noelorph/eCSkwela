import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { expect, test, type Page, type Request, type Route } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { ExtractionJobStatus, ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import { DOCUMENT_MEDIA_TYPES } from "@/src/infrastructure/files/document-format";
import type { Database, Json } from "@/src/infrastructure/supabase/database.types";
import { docxFixture, pdfFixture, pptxFixture } from "../fixtures/phase-03/documents/fixtures";
import { expectAccessiblePage } from "../support/accessibility";
import { createSavedCourse, openEditorCompanion } from "../support/course-authoring-ui";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, assertHostedTestReadiness, isRunOwnedFixture } from "../support/hosted-project";

const importReply = z.object({ job: ExtractionJobStatus, review: ExtractionReview.nullable() });
const execFileAsync = promisify(execFile);
const originalOutlineLabel = "Manual lesson";
const importedTitle = "Imported lesson";
const confirmedText = "A queue processes items in first-in, first-out order.";
const lessonText = "A queue processes items in first-in, first-out order. Try it with three values.";
const replacementText = "A stack processes items in last-in, first-out order.";
const STATUS_TIMEOUT = 15_000;
const TRANSFER_TIMEOUT = 35_000;

test.use({
  viewport: { width: 320, height: 760 },
  actionTimeout: STATUS_TIMEOUT, navigationTimeout: STATUS_TIMEOUT, trace: "off", screenshot: "off", video: "off",
});
test.setTimeout(240_000);

async function signIn(page: Page, email: string, password: string, role: "professor" | "student") {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeFocused();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).press("Enter");
  await expect(page).toHaveURL(new RegExp(`/${role}$`), { timeout: STATUS_TIMEOUT });
}

async function holdRequest(page: Page, url: string, matches: (request: Request) => boolean, check: (waitForRequest: () => Promise<void>) => Promise<void>) {
  const release = Promise.withResolvers<boolean>();
  let settled: Promise<void> | undefined;
  const handler = (route: Route) => {
    if (settled || !matches(route.request())) return route.fallback();
    settled = release.promise.then((proceed) => proceed ? route.continue() : route.abort());
    return settled;
  };
  await page.route(url, handler);
  let passed = false;
  try {
    await check(() => expect.poll(() => Boolean(settled), { timeout: STATUS_TIMEOUT }).toBe(true));
    passed = true;
  } finally {
    release.resolve(passed);
    try {
      await settled;
    } finally {
      await page.unroute(url, handler);
    }
  }
}

test("FR-COURSE-04 confirms warned extraction and preserves the original source of an explicitly saved lesson", async ({
  page, browser, baseURL,
}) => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount }) => {
    const { origin } = assertHostedTestConfiguration();
    const fixtureKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!fixtureKey || !isRunOwnedFixture(runId, owner.email.split("@")[0])) {
      throw new Error("Extraction review requires the isolated test key and a run-owned professor.");
    }
    const service = createClient<Database>(origin, fixtureKey, { auth: { persistSession: false } });
    const ownerId = z.uuid().parse(owner.id);
    const project = new URL(origin).hostname.split(".")[0];
    const bucket = service.storage.from("private-course-files");
    const pdf = pdfFixture(["mixed", "empty"]);
    const filename = `${runId}-mixed.pdf`;
    const failures: unknown[] = [];

    function fixtureSql(sql: string, mode: "--read-only" | "--yes") {
      return execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase", [
        "db", "query", `--remote=${project}`, mode, "--output-format", "json", sql,
      ], { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
    }

    try {
      // This suite supplies deterministic worker output through the same claim and commit used in production.
      const { stdout } = await fixtureSql("select count(*)::integer as count from pgmq.q_authoring", "--read-only");
      const counts = z.tuple([z.object({ count: z.literal(0) })]);
      z.union([counts, z.object({ rows: counts })]).parse(JSON.parse(stdout));

      await signIn(page, owner.email, password, "professor");
      const courseTitle = `${runId} document review`;
      await createSavedCourse(page, courseTitle);
      await expect(page).toHaveURL(/\/professor\/courses\/[a-f0-9-]{36}$/);
      const editorPath = new URL(page.url()).pathname;
      const draftId = z.uuid().parse(editorPath.split("/").at(-1));
      const lessons = page.getByRole("tabpanel", { name: "Lessons", exact: true });
      const importTab = page.getByRole("tab", { name: "Upload and extract text", exact: true });
      const importPanel = page.getByRole("tabpanel", { name: "Upload and extract text", exact: true }).getByRole("region", { name: "Import document", exact: true });
      const importStatus = importPanel.getByRole("status").first();
      const importAlert = page.locator('[data-tone="error"]').getByRole("alert")
        .or(importPanel.getByRole("alert")).first();
      const extraction = importPanel.getByRole("region", { name: "Extraction review", exact: true });
      const correction = extraction.getByRole("textbox", { name: /Page 1 · OCR text/ });
      const confirm = extraction.getByRole("button", { name: "Confirm extraction", exact: true });
      const saveCorrections = extraction.getByRole("button", { name: "Save corrections", exact: true });
      const useOCR = extraction.getByRole("button", { name: /Use in lesson: Page 1 · OCR text/ });
      const useButtons = extraction.getByRole("button", { name: /Use in lesson/ });
      const lessonTitle = lessons.getByLabel("Lesson title", { exact: true });
      const markdown = lessons.getByRole("textbox", { name: "Lesson content", exact: true });
      const saveDraft = page.getByRole("button", { name: "Save draft", exact: true });
      const reviewTab = page.getByRole("tab", { name: "Review", exact: true });
      const lessonsTab = page.getByRole("tab", { name: "Lessons", exact: true });

      async function reloadEditor() {
        await page.reload();
        await expect(page.getByRole("heading", { name: courseTitle, exact: true })).toBeFocused({ timeout: STATUS_TIMEOUT });
      }

      async function readDraft() {
        const draft = await owner.client.from("course_versions").select("draft_revision,reviewed_revision").eq("id", draftId).single();
        expect(draft.error).toBeNull();
        return z.object({ draft_revision: z.number().int(), reviewed_revision: z.number().int().nullable() }).parse(draft.data);
      }

      async function readLessons() {
        const result = await owner.client.from("lessons").select("title,body_markdown")
          .eq("course_version_id", draftId).order("position");
        expect(result.error).toBeNull();
        return result.data ?? [];
      }

      const saved = page.getByRole("status").filter({ hasText: /^Draft saved\.$/ });
      async function startSave() {
        await expect(saved).toHaveCount(0, { timeout: STATUS_TIMEOUT });
        await expect(saveDraft).toBeEnabled();
        await saveDraft.press("Enter");
      }

      async function saveCourse() {
        await startSave();
        await expect(saved).toBeVisible({ timeout: STATUS_TIMEOUT });
      }

      async function importDocument(name: string, mimeType: string, buffer: Buffer, segments: Json,
        warnings: string[] = [], outcome: "succeeded" | "unreadable" = "succeeded") {
        await importTab.press("Enter");
        const fileId = await test.step("Upload the original through the extraction tab", async () => {
          const picker = importPanel.getByLabel("Document file", { exact: true });
          const start = importPanel.getByRole("button", { name: "Start import", exact: true });
          await expect(picker).toBeEnabled();
          await picker.setInputFiles({ name, mimeType, buffer });
          await expect(start).toBeEnabled();
          const [receipt] = await Promise.all([
            page.waitForResponse((candidate) => candidate.request().method() === "POST" &&
              new URL(candidate.url()).pathname === API_PATHS.FILES.UPLOAD_DOCUMENT(draftId), { timeout: TRANSFER_TIMEOUT }),
            start.press("Enter"),
          ]);
          expect(receipt.status(), "Browser upload HTTP status").toBe(201);
          const upload = z.object({ id: z.uuid(), original_filename: z.string(), byte_size: z.number() })
            .parse(await receipt.json());
          expect(upload).toMatchObject({ original_filename: name, byte_size: buffer.length });
          return upload.id;
        }, { timeout: TRANSFER_TIMEOUT + STATUS_TIMEOUT });
        const job = await test.step("Observe queue admission and the browser status poll", async () => {
          await expect(importStatus.getByText("Waiting for an extraction worker", { exact: true }).or(importAlert).first())
            .toBeVisible({ timeout: STATUS_TIMEOUT });
          await expect(importAlert, "Lessons surfaced an import error after uploading").toHaveCount(0);
          await expect(importStatus, "Queue admission did not leave the busy state").toHaveText("Waiting for an extraction worker");
          const status = await page.waitForResponse(async (candidate) => {
            const pathname = new URL(candidate.url()).pathname;
            if (!/^\/api\/authoring\/jobs\/[a-f0-9-]{36}$/.test(pathname) || !candidate.ok()) return false;
            const { job } = importReply.parse(await candidate.json());
            return job.source_file_id === fileId && pathname === API_PATHS.AUTHORING.JOB(job.id);
          }, { timeout: STATUS_TIMEOUT });
          expect(status.status(), "Browser job poll HTTP status").toBe(200);
          const { job } = importReply.parse(await status.json());
          expect(job).toMatchObject({ target_version_id: draftId, source_file_id: fileId, state: "queued" });
          return job;
        }, { timeout: STATUS_TIMEOUT * 3 });
        return test.step("Store the fixture result and wait for it in Lessons", async () => {
          const claim = await service.rpc("claim_extraction_job")
            .abortSignal(AbortSignal.timeout(STATUS_TIMEOUT)).maybeSingle().retry(false);
          expect(claim.error).toBeNull();
          const { execution_token } = z.object({
            id: z.literal(job.id), owner_id: z.literal(ownerId), execution_token: z.uuid(),
          }).parse(claim.data);
          expect(await service.rpc("transition_extraction_job", {
            p_job_id: job.id, p_execution_token: execution_token,
            p_outcome: outcome === "unreadable" ? "failed" : "succeeded",
            ...(outcome === "unreadable" ? { p_failure_code: "unreadable" } : {}),
            p_extractor_version: "browser-review-fixture", p_segments: segments, p_warnings: warnings,
          }).retry(false).abortSignal(AbortSignal.timeout(STATUS_TIMEOUT))).toMatchObject({ error: null, data: true });
          await expect(extraction).toBeVisible({ timeout: STATUS_TIMEOUT });
          await expect(importAlert, "Lessons surfaced an import error while opening the result").toHaveCount(0);
          const response = await page.request.get(API_PATHS.AUTHORING.JOB(job.id), { timeout: STATUS_TIMEOUT });
          expect(response.status()).toBe(200);
          const result = ExtractionReview.parse(importReply.parse(await response.json()).review);
          expect(result).toMatchObject({ job_id: job.id, source_file_id: fileId });
          return result;
        }, { timeout: STATUS_TIMEOUT * 4 });
      }

      async function downloadImportOriginal(fileId: string, filename: string, bytes: Buffer) {
        await test.step("Transfer the preserved original and verify the downloaded bytes", async () => {
          const button = importPanel.getByRole("button", { name: "Download original", exact: true });
          await expect(button).toBeEnabled();
          const transfer = page.waitForResponse((candidate) => candidate.request().method() === "GET" &&
            new URL(candidate.url()).pathname === API_PATHS.FILES.DOWNLOAD(fileId), { timeout: TRANSFER_TIMEOUT }).then((response) => {
            expect(response.status(), "Original download HTTP status").toBe(200);
            expect(response.headers()["x-original-byte-size"], "Size declared for the original").toBe(String(bytes.length));
          });
          const [download] = await Promise.all([
            page.waitForEvent("download", { timeout: TRANSFER_TIMEOUT }).catch(async (error: unknown) => {
              const hasAlert = await importAlert.isVisible();
              const isDownloading = await button.locator(".action-spinner").isVisible();
              throw new Error(`No browser download event. Import alert visible: ${hasAlert}. Transfer still busy: ${isDownloading}.`, { cause: error });
            }),
            transfer,
            button.press("Enter"),
          ]);
          expect(download.suggestedFilename()).toBe(filename);
          expect(await readFile(await download.path())).toEqual(bytes);
          await expect(importAlert).toHaveCount(0);
        }, { timeout: TRANSFER_TIMEOUT + STATUS_TIMEOUT });
      }

      await page.getByRole("button", { name: "Edit course details", exact: true }).click();
      await page.getByLabel("Course summary", { exact: true }).fill("Review basic data structures.");
      await page.getByRole("button", { name: "Apply changes", exact: true }).click();
      await page.getByRole("button", { name: "Save draft", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
      await page.getByRole("tab", { name: "Lessons", exact: true }).click();
      await lessons.getByRole("button", { name: "Write a lesson", exact: true }).click();
      await lessonTitle.fill(originalOutlineLabel);
      await markdown.fill("A manually authored lesson remains in place.");
      await saveCourse();
      await reviewTab.press("Enter");
      await page.getByLabel("Required or optional", { exact: true }).selectOption("true");
      await saveCourse();
      const confirmCourse = page.getByRole("button", { name: "Confirm course review", exact: true });
      await expect(confirmCourse).toBeEnabled();
      await confirmCourse.press("Enter");
      await expect(page.getByRole("status").filter({ hasText: /^Course review confirmed\.$/ }))
        .toBeVisible({ timeout: STATUS_TIMEOUT });
      await expect.poll(readDraft).toMatchObject({ reviewed_revision: expect.any(Number) });
      const beforeUse = await readDraft();
      const existingLessons = await readLessons();
      expect(existingLessons).toHaveLength(1);
      await lessonsTab.press("Enter");
      await expect(lessons).toBeVisible();

      await openEditorCompanion(lessons, "Lesson outline");
      await lessons.getByRole("button", { name: "Import materials", exact: true }).click();
      const review = await importDocument(filename, DOCUMENT_MEDIA_TYPES.pdf, pdf, [
        { position: 1, page_number: 1, text: "Native queue lesson", method: "native" },
        { position: 2, page_number: 1, text: "FIFO CHART", method: "ocr" },
        { position: 3, page_number: 2, text: "", method: "unreadable", warnings: ["unreadable_page"] },
      ], ["fixture_warning"]);
      await test.step("Reopen the warned result in the extraction tab", async () => {
        await reloadEditor();
        await importTab.press("Enter");
        const rows = extraction.getByRole("list", { name: "Extracted source text" }).locator(":scope > li");
        await expect(importTab).toHaveAttribute("aria-selected", "true");
        await expect(rows).toHaveCount(3, { timeout: STATUS_TIMEOUT });
        await expect(rows.nth(0).getByRole("textbox", { name: /Page 1 · Native text/ })).toHaveValue("Native queue lesson");
        await expect(rows.nth(1).getByRole("textbox", { name: /Page 1 · OCR text/ })).toHaveValue("FIFO CHART");
        await expect(rows.nth(2)).toContainText("Page 2 has no readable text.");
        await expect(rows.nth(2)).toContainText("Text could not be recovered from this page.");
        await expect(extraction.getByText("Check the extracted text against the original.", { exact: true })).toBeVisible();
        await expect(extraction.getByText("fixture_warning")).toHaveCount(0);
        await expect(useButtons).toHaveCount(0);
      });
      await downloadImportOriginal(review.source_file_id, filename, pdf);

      const ocr = z.uuid().parse(review.segments.find(({ method }) => method === "ocr")?.id);
      function concurrentCorrection(revision: number, text: string) {
        return owner.client.rpc("review_extraction", {
          p_run_id: review.id, p_expected_draft_revision: beforeUse.draft_revision,
          p_expected_review_revision: revision, p_corrected_text: { [ocr]: text },
        });
      }

      await test.step("Keep unsaved corrections on conflict and require a new confirmation after each saved change", async () => {
        await correction.fill("An unsaved correction from this tab.");
        expect((await concurrentCorrection(0, "A correction from another editor.")).error).toBeNull();
        await saveCorrections.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "The saved draft or extraction changed." })).toBeVisible();
        await expect(correction).toHaveValue("An unsaved correction from this tab.");
        await extraction.getByRole("button", { name: "Discard corrections", exact: true }).press("Enter");
        await expect(correction).toHaveValue("A correction from another editor.");
        expect((await concurrentCorrection(1, "The second saved correction.")).error).toBeNull();
        await confirm.press("Enter");
        await expect(page.getByRole("alert").filter({ hasText: "The saved draft or extraction changed." })).toBeVisible();
        await expect(useButtons).toHaveCount(0);
        await expect(correction).toHaveValue("The second saved correction.");
        await expect(confirm).toBeEnabled();
        await confirm.press("Enter");
        await expect(extraction.getByRole("status")).toHaveText("Confirmed revision 2.");
        await expect(useButtons).toHaveCount(2);
        await correction.fill(confirmedText);
        await expect(useButtons).toHaveCount(0);
        await saveCorrections.press("Enter");
        await expect(page.getByRole("status").filter({ hasText: /^Corrections saved\.$/ })).toBeVisible();
        await expect(useButtons).toHaveCount(0);
        await expect(confirm).toBeEnabled();
        await confirm.press("Enter");
        await expect(extraction.getByRole("status")).toHaveText("Confirmed revision 3.");
        await expect(useButtons).toHaveCount(2);
      });

      await test.step("Open a new lesson with keyboard focus and persist only on Save draft", async () => {
        await useOCR.press("Enter");
        await expect(lessonTitle).toBeFocused();
        await expect(lessonTitle).toHaveValue("");
        await expect(markdown).toHaveText(confirmedText);
        expect(await readLessons()).toEqual(existingLessons);
        expect(await readDraft()).toEqual(beforeUse);
        await lessonTitle.fill(importedTitle);
        await markdown.fill(lessonText);
        await importTab.press("Enter");
        const replacement = docxFixture([replacementText]);
        const picker = importPanel.getByLabel("Document file", { exact: true });
        const start = importPanel.getByRole("button", { name: "Start import", exact: true });
        await picker.setInputFiles({ name: `${runId}-replacement.docx`, mimeType: DOCUMENT_MEDIA_TYPES.docx, buffer: replacement });
        await expect(start).toBeEnabled();

        const editorURL = new URL(editorPath, page.url()).href;
        await holdRequest(page, editorURL, (request) => Boolean(request.headers()["next-action"]), async (waitForRequest) => {
          await startSave();
          await waitForRequest();
          await expect(saveDraft).toBeDisabled();
          await expect(start).toBeDisabled();
        });
        await expect(saved).toBeVisible({ timeout: STATUS_TIMEOUT });
        expect(await readLessons()).toEqual([...existingLessons, { title: importedTitle, body_markdown: `${lessonText}\n` }]);
        expect(await readDraft()).toMatchObject({ reviewed_revision: null });
      });

      const replacementReview = await test.step("Reopen the saved source after a later DOCX import", async () => {
        const replacement = docxFixture([replacementText]);
        const result = await importDocument(`${runId}-replacement.docx`, DOCUMENT_MEDIA_TYPES.docx, replacement, [
          { position: 1, text: replacementText, method: "native" },
        ]);
        await reloadEditor();
        await importTab.press("Enter");
        await expect(extraction.getByRole("textbox", { name: "Section 1", exact: true })).toHaveValue(replacementText);
        await expect(extraction.getByText("Native text", { exact: true })).toBeVisible();
        await expect(extraction.getByRole("textbox", { name: /Page 1/ })).toHaveCount(0);
        await downloadImportOriginal(result.source_file_id, `${runId}-replacement.docx`, replacement);
        await lessonsTab.press("Enter");

        await openEditorCompanion(lessons, "Lesson outline");
        await lessons.getByRole("button", { name: `2. ${importedTitle}`, exact: true }).press("Enter");
        await expect(markdown).toHaveText(lessonText);
        await lessons.getByText("View lesson source", { exact: true }).press("Enter");
        await expect(lessons.getByRole("heading", { name: filename, exact: true })).toBeVisible();
        await expect(lessons.getByText("Page 1 · OCR text · Confirmed revision 3", { exact: true })).toBeVisible();
        await expect(lessons.getByText(confirmedText, { exact: true })).toBeVisible();
        const oldOriginal = lessons.getByRole("link", { name: "Download original", exact: true });
        await expect(oldOriginal).toHaveAttribute("href", `/api/files/${review.source_file_id}`);
        const [oldDownload] = await Promise.all([
          page.waitForEvent("download", { timeout: TRANSFER_TIMEOUT }), oldOriginal.press("Enter"),
        ]);
        expect(await readFile(await oldDownload.path())).toEqual(pdf);
        await expectAccessiblePage(page);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        return result;
      });

      await test.step("Recover repeated saves after a source changes while a lesson is unsaved", async () => {
        const segment = z.uuid().parse(replacementReview.segments[0]?.id);
        const useSection = extraction.getByRole("button", { name: "Use in lesson: Section 1", exact: true });
        const updateSource = extraction.getByRole("button", { name: "Update lesson source: Section 1", exact: true });
        const removeSource = lessons.getByRole("button", { name: "Remove source", exact: true });
        const conflict = page.getByRole("alert").filter({ hasText: "The selected extraction has changed." });
        const revisedTitle = "Lesson with refreshed source";
        const detachedTitle = "Lesson with source removed";
        const authoredText = "Try the example with four items.";

        async function changeSource(revision: number, text: string) {
          const draft = await readDraft();
          const result = await owner.client.rpc("review_extraction", {
            p_run_id: replacementReview.id, p_expected_draft_revision: draft.draft_revision,
            p_expected_review_revision: revision, p_corrected_text: { [segment]: text },
          });
          expect(result.error).toBeNull();
        }

        async function expectSaveConflict(title: string) {
          await saveDraft.press("Enter");
          await expect(conflict).toBeFocused({ timeout: STATUS_TIMEOUT });
          await expect(importTab).toHaveAttribute("aria-selected", "true");
          await lessonsTab.press("Enter");
          await expect(lessonTitle).toHaveValue(title);
          await expect(markdown).toHaveText(authoredText);
          await importTab.press("Enter");
          await expect(page.getByRole("button", { name: "Discard unsaved changes and reload", exact: true })).toHaveCount(0);
        }

        await importTab.press("Enter");
        await expect(confirm).toBeEnabled();
        await confirm.press("Enter");
        await useSection.click();
        await expect(lessonTitle).toHaveValue("");
        await lessonTitle.fill(revisedTitle);
        await expect(markdown).toHaveCount(1);
        await markdown.fill(authoredText);
        const beforeConflict = await readDraft();
        await changeSource(0, "Try a new stack example.");
        await expectSaveConflict(revisedTitle);
        await expectSaveConflict(revisedTitle);
        expect(await readDraft()).toEqual(beforeConflict);
        await expect(extraction.getByRole("textbox", { name: "Section 1", exact: true })).toHaveValue("Try a new stack example.");
        await confirm.press("Enter");
        await updateSource.press("Enter");
        await expect(lessonTitle).toBeFocused();
        await expect(markdown).toHaveText(authoredText);
        await expect(conflict).toHaveCount(0);
        await saveCourse();

        await importTab.press("Enter");
        await useSection.click();
        await expect(lessonTitle).toHaveValue("");
        await lessonTitle.fill(detachedTitle);
        await expect(markdown).toHaveCount(1);
        await markdown.fill(authoredText);
        await changeSource(1, "Try another stack example.");
        await expectSaveConflict(detachedTitle);
        await lessonsTab.press("Enter");
        await removeSource.press("Enter");
        await expect(lessonTitle).toBeFocused();
        await expect(markdown).toHaveText(authoredText);
        await expect(conflict).toHaveCount(0);
        await saveCourse();
        await markdown.fill(`${authoredText} Compare the results.`);
        await saveCourse();
        await reloadEditor();
        await openEditorCompanion(lessons, "Lesson outline");
        await lessons.getByRole("button", { name: `4. ${detachedTitle}`, exact: true }).press("Enter");
        await expect(markdown).toHaveText(`${authoredText} Compare the results.`);
        await expect(lessons.getByText("View lesson source", { exact: true })).toHaveCount(0);
        const refs = await owner.client.rpc("owned_lesson_sources", { p_version_id: draftId });
        expect(refs).toMatchObject({ error: null, data: [
          { source_file_id: review.source_file_id, source_review_revision: 3 },
          { source_file_id: replacementReview.source_file_id, source_review_revision: 1, confirmed_text: "Try a new stack example." },
        ] });
      });

      await test.step("Inspect page three and save a source-linked figure explanation with the keyboard", async () => {
        const figurePdf = pdfFixture(["native", "empty", "and-or"]);
        const figureReview = await importDocument(`${runId}-figure.pdf`, DOCUMENT_MEDIA_TYPES.pdf, figurePdf, [
          { position: 1, page_number: 1, method: "native", text: "Higher learning eligibility" },
          { position: 2, page_number: 2, method: "unreadable", text: "", warnings: ["unreadable_page"] },
          { position: 3, page_number: 3, method: "unreadable", text: "", warnings: ["unreadable_page"] },
        ]);
        const explanation = "Either a partial or full scholarship satisfies the scholarship branch. The student must also make arrangements for higher learning and meet the other higher-learning requirements.";
        await extraction.getByRole("button", { name: "Add professor-supplied text: Page 3", exact: true }).press("Enter");
        const supplied = extraction.getByRole("textbox", { name: "Professor-supplied text", exact: true });
        await expect(supplied).toBeFocused();
        await supplied.fill(explanation);
        await extraction.getByLabel("Figure label (optional)").fill("Figure 3");
        const openPage = extraction.getByRole("button", { name: "Open page 3", exact: true });
        await openPage.press("Enter");
        const original = page.getByRole("dialog", { name: "Original PDF · Page 3" });
        await expect(original.getByRole("img", { name: "Page 3 of the original PDF" })).toBeVisible({ timeout: TRANSFER_TIMEOUT });
        await expect(original).toBeInViewport();
        await original.getByRole("button", { name: "Close original" }).press("Escape");
        await expect(openPage).toBeFocused();
        await lessonsTab.press("Enter");
        await importTab.press("Enter");
        await expect(supplied).toHaveValue(explanation);
        await saveCorrections.press("Enter");
        await expect(page.getByRole("status").filter({ hasText: /^Corrections saved\.$/ })).toBeVisible();
        await confirm.press("Enter");
        await expect(extraction.getByRole("status")).toHaveText("Confirmed revision 1.");
        await reloadEditor();
        await importTab.press("Enter");
        await expect(supplied).toHaveValue(explanation);
        await expect(extraction.getByText("Supplemented by the professor.")).toBeVisible();
        const result = await owner.client.rpc("review_extraction", { p_run_id: figureReview.id });
        expect(result).toMatchObject({ error: null, data: {
          confirmed_revision: 1,
          additions: [{ segment_id: figureReview.segments.find((segment) => segment.page_number === 3)?.id,
            text: explanation, figure_label: "Figure 3" }],
        } });
      });

      await test.step("Inspect entirely unreadable PDF pages and slides after reopening the extraction tab", async () => {
        const unreadableDocuments = [
          { format: "pdf", buffer: pdfFixture(["empty", "empty"]), location: "Page", locationField: "page_number", warning: "unreadable_page" },
          { format: "pptx", buffer: pptxFixture([3, 4]), location: "Slide", locationField: "slide_number", warning: "unreadable_slide" },
        ] as const;
        for (const { format, buffer, location, locationField, warning } of unreadableDocuments) {
          const unreadableFilename = `${runId}-unreadable.${format}`;
          const unreadable = await importDocument(unreadableFilename, DOCUMENT_MEDIA_TYPES[format], buffer, [1, 2].map((position) => ({
            position, [locationField]: position, text: "", method: "unreadable", warnings: [warning],
          })), [], "unreadable");
          await reloadEditor();
          await importTab.press("Enter");
          await expect(importPanel.getByRole("status")).toContainText("No readable text was found.");
          await expect(importPanel.getByRole("button", { name: "Choose another file", exact: true })).toBeEnabled();
          const rows = extraction.getByRole("list", { name: "Extracted source text" }).locator(":scope > li");
          await expect(rows).toHaveCount(2);
          for (const position of [1, 2]) {
            await expect(rows.nth(position - 1)).toContainText(`${location} ${position} · Unreadable`);
            await expect(rows.nth(position - 1)).toContainText(`Text could not be recovered from this ${location.toLowerCase()}.`);
          }
          await expect(extraction.getByRole("textbox")).toHaveCount(0);
          await expect(extraction.getByRole("button", { name: "Confirm extraction" })).toHaveCount(0);
          await downloadImportOriginal(unreadable.source_file_id, unreadableFilename, buffer);
        }
      });

      await test.step("Serialize draft saves with import upload and retry admission", async () => {
        const initialRevision = (await readDraft()).draft_revision;
        const picker = importPanel.getByLabel("Document file", { exact: true });
        const start = importPanel.getByRole("button", { name: "Start import", exact: true });
        const retry = importPanel.getByRole("button", { name: "Retry import", exact: true });
        const cancel = importPanel.getByRole("button", { name: "Cancel import", exact: true });
        const editorURL = new URL(editorPath, page.url()).href;
        const uploadURL = new URL(API_PATHS.FILES.UPLOAD_DOCUMENT(draftId), page.url()).href;
        await lessonsTab.press("Enter");
        await lessonTitle.fill("Edit while importing");
        await importTab.press("Enter");
        await picker.setInputFiles({ name: filename, mimeType: DOCUMENT_MEDIA_TYPES.pdf, buffer: pdf });
        await expect(saveDraft).toBeEnabled();
        await holdRequest(page, uploadURL, (request) => request.method() === "POST", async (waitForRequest) => {
          await start.press("Enter");
          await waitForRequest();
          await expect(saveDraft).toBeDisabled();
          await saveDraft.evaluate((button: HTMLButtonElement) => {
            const intent = document.createElement("input");
            intent.type = "hidden";
            intent.name = button.name;
            intent.value = button.value;
            button.form?.append(intent);
            button.form?.requestSubmit();
            intent.remove();
          });
        });
        await expect(importStatus).toHaveText("Waiting for an extraction worker", { timeout: STATUS_TIMEOUT });
        await expect(saveDraft).toBeEnabled();
        const readLatestJob = async () => {
          const response = await page.request.get(API_PATHS.AUTHORING.LATEST_JOB(draftId), { timeout: STATUS_TIMEOUT });
          expect(response.status()).toBe(200);
          return importReply.parse(await response.json()).job;
        };
        expect((await readDraft()).draft_revision).toBe(initialRevision);
        const first = await readLatestJob();
        expect(first).toMatchObject({ input_draft_revision: initialRevision, state: "queued" });
        await cancel.press("Enter");
        await expect(retry).toBeEnabled();

        await holdRequest(page, editorURL, (request) => Boolean(request.headers()["next-action"]), async (waitForRequest) => {
          await startSave();
          await waitForRequest();
          await expect(retry).toBeDisabled();
          await retry.press("Enter");
        });
        await expect(saved).toBeVisible({ timeout: STATUS_TIMEOUT });
        expect((await readDraft()).draft_revision).toBe(initialRevision + 1);
        expect((await readLatestJob()).id).toBe(first.id);
        await lessonsTab.press("Enter");
        await lessonTitle.fill("Edit while retrying");
        await importTab.press("Enter");
        await holdRequest(page, editorURL, (request) => Boolean(request.headers()["next-action"]), async (waitForRequest) => {
          await retry.press("Enter");
          await waitForRequest();
          await expect(saveDraft).toBeDisabled();
        });
        await expect(importStatus).toHaveText("Waiting for an extraction worker", { timeout: STATUS_TIMEOUT });
        await expect(saveDraft).toBeEnabled();
        expect(await readLatestJob()).toMatchObject({
          retry_of_job_id: first.id, input_draft_revision: initialRevision + 1, state: "queued",
        });
        await saveCourse();
        expect((await readDraft()).draft_revision).toBe(initialRevision + 2);
      });

      await test.step("Keep the extraction and its original out of unrelated accounts", async () => {
        for (const role of ["professor", "student"] as const) {
          const visitor = await createAccount(`unrelated-${role}`, role);
          expect(await visitor.client.rpc("owned_lesson_sources", { p_version_id: draftId }))
            .toMatchObject({ error: null, data: [] });
          const context = await browser.newContext({ baseURL });
          try {
            const otherPage = await context.newPage();
            await signIn(otherPage, visitor.email, password, role);
            await otherPage.goto(editorPath);
            await expect(otherPage.getByText("View lesson source", { exact: true })).toHaveCount(0);
            await expect(otherPage.getByRole("region", { name: "Extraction review", exact: true })).toHaveCount(0);
            const [job, original] = await Promise.all([
              otherPage.request.get(API_PATHS.AUTHORING.JOB(review.job_id)),
              otherPage.request.get(API_PATHS.FILES.DOWNLOAD(review.source_file_id)),
            ]);
            expect(job.status()).toBe(403);
            expect(original.status()).toBe(role === "professor" ? 404 : 403);
            expect(original.headers()["content-disposition"]).toBeUndefined();
            expect(await job.text()).not.toContain(confirmedText);
          } finally {
            await context.close();
          }
        }
      });
    } catch (error) {
      failures.push(error);
    } finally {
      try {
        await assertHostedTestReadiness();
        await fixtureSql(`
          do $cleanup$
          begin
            perform pg_advisory_xact_lock(5250301);
            if not exists (select 1 from auth.users where id = '${ownerId}'
              and split_part(email, '@', 1) = '${runId}-owner') then
              raise exception 'Expected the run-owned professor';
            end if;
            perform pgmq.delete('authoring', queue_message_id) from public.processing_jobs where owner_id = '${ownerId}';
            delete from public.lesson_source_refs ref using public.course_versions v, public.courses c
            where ref.course_version_id = v.id and v.course_id = c.id and c.professor_id = '${ownerId}';
            delete from public.source_segments s using public.extraction_runs r, public.processing_jobs j
            where s.extraction_run_id = r.id and r.job_id = j.id and j.owner_id = '${ownerId}';
            delete from public.extraction_runs r using public.processing_jobs j
            where r.job_id = j.id and j.owner_id = '${ownerId}';
            delete from public.processing_jobs where owner_id = '${ownerId}';
            delete from public.source_files where owner_id = '${ownerId}';
          end
          $cleanup$;`, "--yes");
        const objects = await bucket.list(ownerId);
        if (objects.error) throw new Error("Could not list the run-owned originals.");
        const keys = objects.data.map(({ name }) => `${ownerId}/${z.uuid().parse(name)}`);
        if (keys.length && (await bucket.remove(keys)).error) throw new Error("Could not remove the run-owned originals.");
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Extraction review or fixture cleanup failed.");
  });
});
