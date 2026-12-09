import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { build } from "vite";
import { API_PATHS } from "@/src/config/api-paths";
import { correctImportInput } from "@/src/infrastructure/processing/import-contract";
import type { CourseImport } from "@/src/infrastructure/processing/import-contract";
import type { CourseEditor } from "@/src/features/courses/authoring/components/course-editor";
import type { ComponentProps } from "react";

type Draft = ComponentProps<typeof CourseEditor>["draft"];

const draftId = "00000000-0000-4000-8000-000000000001";
const segmentId = "00000000-0000-4000-8000-000000000002";
const time = "2026-12-08T00:00:00Z";

const extraction = {
  job: {
    id: draftId, source_file_id: draftId, target_version_id: draftId, input_draft_revision: 1,
    extraction_run_id: draftId, state: "succeeded", failure_code: null, retry_of_job_id: null,
    accepted_at: time, finished_at: time,
  },
  review: {
    id: draftId, job_id: draftId, source_file_id: draftId, original_filename: "Teaching handout.pdf",
    media_type: "application/pdf", extractor_version: "fixture", outcome: "succeeded",
    started_at: time, finished_at: time, review_revision: 0, corrected_text: {}, additions: [],
    confirmed_revision: null, confirmed_at: null, confirmed_by: null, warnings: [],
    segments: [{ id: segmentId, position: 1, text: "Extracted text", page_number: 1,
      slide_number: null, method: "native", warnings: [] }],
  },
} satisfies CourseImport;

function draftAtRevision(revision: number, lessons: Draft["lessons"] = []): Draft {
  return {
    professorId: draftId,
    course: {
      id: draftId, course_id: draftId, title: `Draft revision ${revision}`, summary: null,
      version_number: 1, published_at: null, draft_revision: revision, reviewed_revision: null,
      completion_policy: null, format: "text",
    },
    publishedVersion: null, availability: "unpublished", lessons, lessonSources: {}, assessments: [],
    topicChoices: [], specialisationChoices: [], prerequisiteChoices: [], topicIds: [],
    specialisationIds: [], prerequisiteIds: [],
    publicationChecks: { courseReviewed: false, lessonRequirementsSet: false, assessmentReviewComplete: false },
  };
}

test("FR-COURSE-05 keeps pending source edits while refreshing a stale draft before explicit confirmation", async ({ page }) => {
  const fixture = resolve("tests/fixtures/extraction-review-recovery.tsx");
  const appSource = resolve("src");
  const bundle = await build({
    configFile: false, logLevel: "error",
    resolve: { tsconfigPaths: true, alias: { "next/navigation": fixture, "next/link": fixture } },
    plugins: [{
      name: "mock-server-actions",
      enforce: "pre",
      async load(id) {
        if (!id.startsWith(`${appSource}/`) || !id.endsWith(".ts")) return;
        const source = await readFile(id, "utf8");
        if (!source.startsWith('"use server"')) return;
        return Array.from(source.matchAll(/export async function (\w+)/g), ([, name]) =>
          `export async function ${name}() { throw new Error("Unexpected action: ${name}"); }`,
        ).join("\n");
      },
    }],
    build: {
      write: false, minify: false,
      lib: { entry: fixture, formats: ["es"] },
    },
  });
  const output = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!output || !("output" in output)) throw new Error("Expected a browser bundle");
  const script = output.output.find((entry) => entry.type === "chunk" && entry.isEntry);
  if (!script) throw new Error("Missing browser entry");

  let savedDraft = draftAtRevision(1);
  let savedExtraction: CourseImport = extraction;
  let refreshPaused = Promise.withResolvers<void>();
  let refreshUnavailable = false;
  const submissions: number[] = [];
  const origin = "http://localhost";
  await page.route(`${origin}/**`, async (route) => {
    const { pathname: path, search } = new URL(route.request().url());
    if (path === "/") return route.fulfill({
      contentType: "text/html",
      body: `<div id="root" data-fixture='${JSON.stringify({ draft: savedDraft, extraction })}'></div>
        <script>globalThis.process = { env: { NODE_ENV: "production" } };</script>
        <script type="module" src="/${script.fileName}"></script>`,
    });
    const chunk = output.output.find((entry) => entry.fileName === path.slice(1));
    if (chunk?.type === "chunk") return route.fulfill({ contentType: "text/javascript", body: chunk.code });
    if (path + search === API_PATHS.AUTHORING.LATEST_JOB(draftId)) return route.fulfill({ json: savedExtraction });
    if (path === "/fixture/draft") {
      await refreshPaused.promise;
      return refreshUnavailable ? route.fulfill({ status: 503 }) : route.fulfill({ json: savedDraft });
    }
    if (path === "/fixture/confirm") {
      const request = correctImportInput.parse(route.request().postDataJSON());
      submissions.push(request.draftRevision);
      if (refreshUnavailable) {
        return route.fulfill({ json: { status: "error", code: "UNAVAILABLE", message: "Response unavailable." } });
      }
      if (request.draftRevision !== savedDraft.course.draft_revision) {
        return route.fulfill({ json: { status: "error", code: "STALE_REVISION", message: "The saved draft changed." } });
      }
      expect(request.corrections).toEqual({ [segmentId]: "Corrected passage" });
      expect(request.additions).toEqual([expect.objectContaining({
        segment_id: segmentId, text: "Professor’s explanation", figure_label: "Figure 1",
      })]);
      const review = {
        ...extraction.review, review_revision: 1, confirmed_revision: 1,
        confirmed_at: time, confirmed_by: draftId, corrected_text: request.corrections,
        additions: request.additions ?? [],
      };
      savedExtraction = { ...extraction, review };
      return route.fulfill({ json: { status: "saved", review } });
    }
    return route.abort();
  });

  await page.goto(origin, { waitUntil: "load" });
  expect((await page.pageErrors()).map((error) => error.stack)).toEqual([]);
  await page.getByRole("tab", { name: "Upload and extract text" }).click();
  const corrected = page.getByRole("textbox", { name: "Page 1", exact: true });
  const supplied = page.getByLabel("Professor-supplied text", { exact: true });
  const figure = page.getByLabel("Figure label (optional)");
  const generate = page.getByRole("button", { name: "Generate draft", exact: true });
  const dialog = page.getByRole("dialog", { name: "Confirm source for generation" });
  const confirm = dialog.getByRole("button", { name: "Confirm and generate" });

  await corrected.fill("Corrected passage");
  await page.getByRole("button", { name: "Add professor-supplied text: Page 1" }).click();
  await supplied.fill("Professor’s explanation");
  await figure.fill("Figure 1");
  savedDraft = draftAtRevision(2);
  await generate.click();
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(generate).toBeDisabled();
  await expect(corrected).toHaveValue("Corrected passage");
  await expect(supplied).toHaveValue("Professor’s explanation");
  await expect(figure).toHaveValue("Figure 1");
  expect(submissions).toEqual([1]);

  refreshPaused.resolve();
  await expect(page.getByRole("heading", { name: "Draft revision 2" })).toBeVisible();
  await expect(generate).toBeEnabled();
  expect(submissions).toEqual([1]);
  await generate.click();
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(supplied).toHaveValue("Professor’s explanation");
  expect(submissions).toEqual([1, 2]);

  refreshPaused = Promise.withResolvers<void>();
  refreshUnavailable = true;
  savedDraft = draftAtRevision(3, [{
    id: segmentId, title: "Lesson saved in another tab", position: 1, body_markdown: "Lesson text",
    required_for_completion: null, video_file_id: null, caption_file_id: null, transcript_markdown: null,
  }]);
  await corrected.fill("Another pending correction");
  await generate.click();
  await confirm.click();
  await expect(dialog).toBeHidden();
  refreshPaused.resolve();
  const recheck = page.getByRole("button", { name: "Recheck saved draft" });
  await expect(recheck).toBeVisible();
  await expect(generate).toBeDisabled();
  refreshUnavailable = false;
  await recheck.click();
  await expect(page.getByText("Draft generation is available before a lesson or assessment is saved.")).toBeVisible();
  await expect(generate).toBeDisabled();
  await expect(corrected).toHaveValue("Another pending correction");
  await expect(supplied).toHaveValue("Professor’s explanation");
  expect(submissions).toEqual([1, 2, 2]);
});
