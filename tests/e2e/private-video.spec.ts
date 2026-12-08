import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { STALE_ANSWERS_MESSAGE } from "@/src/features/assessments/actions/attempt-messages";
import { expectAccessiblePage, expectControlAtDoubleZoom } from "../support/accessibility";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestReadiness, assertHostedTestConfiguration, isRunOwnedFixture } from "../support/hosted-project";
import { observeBrowserAction } from "../support/observe-browser-action";
import { removeFixtureCourses } from "../support/phase-02-course-cleanup";
import { publishDiagnosticFixture, publishStudentCourse } from "../support/student-learning-fixtures";

test.use({ actionTimeout: 20_000, trace: "off", screenshot: "off", video: "off" });

const editorPath = /\/professor\/courses\/[0-9a-f-]{36}$/;
const attemptPath = /\/student\/attempts\/[0-9a-f-]{36}$/;
// Original four-second colour cards and 440/880 Hz synthetic tones, encoded as H.264/AAC with FFmpeg 9.0.2-tessus.
const mediaFixture = "tests/fixtures/phase-03/media";
const assessmentTitle = "Recognising a signal";
const question = "How many tones does the clip present?";
const correct = "Two tones";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

async function signIn(page: Page, email: string, password: string, role: "professor" | "student") {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  const destination = new RegExp(`/${role}$`);
  await observeBrowserAction(page, `private-video-${role}-sign-in`, async () => {
    await button(page, "Sign in").click();
    await expect(page).toHaveURL(destination);
  }, async (confirmed) => {
    if (confirmed) return { redirected: true };
    const started = performance.now();
    const redirected = await page.waitForURL(destination, { timeout: 5_000 }).then(() => true, () => false);
    return { redirected, lateRedirectMs: redirected ? Math.round(performance.now() - started) : undefined };
  }, {
    credentialForm: true,
    pending: button(page, "Signing in…"),
    messages: [
      "Sign-in failed. Check your email and password.",
      "Sign-in is temporarily unavailable. Try again in a moment.",
      "Enter a valid email and password.",
    ],
  });
}

async function saveDraft(page: Page) {
  const save = button(page, "Save draft");
  await expect(save).toBeEnabled();
  await save.click();
  await expect(save).toBeDisabled();
  await expect(page.getByRole("status").filter({ hasText: /^Draft saved\.$/ })).toBeVisible({ timeout: 25_000 });
}

async function saveAssessment(page: Page) {
  await button(page, "Save assessment").click();
  await expect(page.getByRole("status").filter({ hasText: /^Assessment saved\.$/ }))
    .toBeVisible({ timeout: 25_000 });
}

async function uploadSelection(input: Locator, runId: string, name: string, mimeType: string) {
  await input.setInputFiles({ name: `${runId}-${name}`, mimeType, buffer: await readFile(`${mediaFixture}/${name}`) });
}

async function assertPlayback(page: Page, player: Locator, revision: 1 | 2) {
  const videoSrc = z.string().startsWith("/api/files/").parse(await player.getAttribute("src"));
  const captionSrc = z.string().startsWith("/api/files/").parse(await player.locator("track").getAttribute("src"));
  const clips = revision === 1 ? ["[Low tone]", "[High tone]"] : ["[High tone]", "[Low tone]"];
  for (const [url, extension, mimeType] of [[videoSrc, "mp4", "video/mp4"], [captionSrc, "vtt", "text/vtt"]]) {
    const media = await page.request.get(url);
    expect(media.status()).toBe(200);
    expect(media.headers()["content-type"]).toContain(mimeType);
    expect(await media.body()).toEqual(await readFile(`${mediaFixture}/signal-${revision}.${extension}`));
  }

  await player.evaluate(async (element: HTMLVideoElement) => {
    element.textTracks[0].mode = "showing";
    element.muted = true;
    await element.play();
  });
  await expect.poll(() => player.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.1);
  expect(await player.evaluate((element: HTMLVideoElement) => element.videoWidth)).toBeGreaterThan(0);
  await expect.poll(() => player.evaluate((element: HTMLVideoElement) =>
    Array.from(element.textTracks[0].cues ?? [], (cue) => ({
      start: cue.startTime, end: cue.endTime, text: cue instanceof VTTCue ? cue.text : null,
    })),
  )).toEqual([
    { start: 0, end: 2, text: clips[0] },
    { start: 2, end: 4, text: clips[1] },
  ]);
  await player.evaluate((element: HTMLVideoElement) => {
    element.pause();
    element.currentTime = 3;
  });
  await expect.poll(() => player.evaluate((element: HTMLVideoElement) => ({
    seeking: element.seeking,
    currentTime: element.currentTime,
    cue: Array.from(element.textTracks[0].activeCues ?? [], (cue) => cue instanceof VTTCue ? cue.text : null),
  }))).toEqual({ seeking: false, currentTime: 3, cue: [clips[1]] });
  return { videoSrc, captionSrc };
}

async function removeVideoFixtures(runId: string, owner: { id: string; email: string }) {
  if (!isRunOwnedFixture(runId, owner.email.split("@")[0])) throw new Error("Expected a run-owned video fixture owner.");
  const id = z.uuid().parse(owner.id);
  await assertHostedTestReadiness();
  const { origin } = assertHostedTestConfiguration();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("Video fixture cleanup requires the isolated service-role key.");
  const service = createClient<Database>(origin, serviceKey, { auth: { persistSession: false } });
  const authOwner = await service.auth.admin.getUserById(id);
  if (authOwner.error || authOwner.data.user.email !== owner.email) throw new Error("Could not verify the video fixture owner.");
  const files = await service.from("source_files").select("object_key")
    .eq("owner_id", id).in("kind", ["video", "caption"]).like("original_filename", `${runId}-%`);
  if (files.error) throw new Error("Could not read the run-owned video object keys.");
  const keySchema = z.templateLiteral(["media/", z.uuidv4()]);
  const keys = files.data.map(({ object_key }) => keySchema.parse(object_key));
  await removeFixtureCourses(runId, id);
  const project = new URL(origin).hostname.split(".")[0];
  await promisify(execFile)(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase", [
    "db", "query", `--remote=${project}`, "--yes",
    `delete from public.source_files where owner_id = '${id}'
      and starts_with(original_filename, '${runId}-') and kind in ('video', 'caption')
      and exists (select 1 from auth.users where id = '${id}' and starts_with(email, '${runId}-'));`,
  ], { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
  const bucket = service.storage.from("private-course-files");
  if (keys.length && (await bucket.remove(keys)).error) throw new Error("Could not remove the run-owned video objects.");
}

test("FR-COURSE-02 publishes reviewed private media, studies pinned revisions and retains ordered text", async ({ page, browser, baseURL }) => {
  test.setTimeout(360_000);
  await withCourseAuthoringFixtures(async ({
    runId, password, owner, createAccount, createTopic, commissionDiagnostic, createDiagnosticDraft, setDiagnosticAvailability,
  }) => {
    const olderStudent = await createAccount("video-original-student", "student");
    const newerStudent = await createAccount("video-revision-student", "student");
    const prerequisite = await publishStudentCourse(owner.client, `${runId}-Text prerequisite`);
    await commissionDiagnostic();
    const diagnostic = await publishDiagnosticFixture(owner.client, `${runId}-Diagnostic`, await createTopic(), await createDiagnosticDraft());
    await setDiagnosticAvailability(diagnostic.id);
    const olderContext = await browser.newContext({ baseURL });
    const newerContext = await browser.newContext({ baseURL });
    const older = await olderContext.newPage();
    const newer = await newerContext.newPage();
    const title = `${runId}-Signal recognition`;
    const lesson = "Listen for a change in pitch";
    const transcript = "**A blue card** fills the screen with a low tone.\n\nAt 0:02, a yellow card replaces it with a high tone." +
      "\n\n<div>Raw transcript markup sample</div>\n\n[Contact label](mailto:contact@example.invalid)";
    const revisedTranscript = "A green card fills the screen with a high tone.\n\nAt 0:02, a purple card replaces it with a low tone.";
    const description = (page: Page) => page.getByRole("region", { name: "Descriptive transcript" });
    const mp4 = page.getByLabel("MP4 video", { exact: true });
    const captions = page.getByLabel("WebVTT captions", { exact: true });
    const transcriptInput = page.getByRole("textbox", { name: "Descriptive transcript", exact: true });
    const preview = page.getByLabel(`Preview ${lesson}`, { exact: true });
    const player = (page: Page) => page.getByLabel(`${lesson} video`, { exact: true });
    const failures: unknown[] = [];
    try {
      await signIn(page, owner.email, password, "professor");
      await test.step("Choose the course format and use actionable video and policy checks", async () => {
        const create = button(page, "Create course");
        await expect(create).toHaveCount(1);
        await create.press("Enter");
        const format = page.getByRole("dialog", { name: "Choose course format" });
        await expect(format).toBeVisible();
        await expect(format.getByRole("button", { name: "Text", exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(create).toBeFocused();
        await create.press("Enter");
        await format.getByRole("button", { name: "Video", exact: true }).click();
        await expect(page).toHaveURL(editorPath);

        await page.getByLabel("Course title", { exact: true }).fill(title);
        await page.getByLabel("Course summary", { exact: true }).fill("Observe a colour change and listen for a change in pitch.");
        await page.getByLabel("Lesson title", { exact: true }).fill(lesson);
        await expect(page.getByLabel("Lesson Markdown", { exact: true })).toHaveCount(0);
        await expect(page.getByRole("region", { name: "Import document", exact: true })).toHaveCount(0);
        await saveDraft(page);

        await tab(page, "Review").click();
        await expect(button(page, "Publish")).toBeDisabled();
        await expect(button(page, "Confirm course review")).toBeDisabled();
        for (const [label, input] of [
          ["Add MP4 video", mp4], ["Add WebVTT captions", captions], ["Write descriptive transcript", transcriptInput],
        ] as const) {
          await button(page, label).click();
          await expect(input).toBeFocused();
          await tab(page, "Review").click();
        }
        await page.getByLabel("Required or optional", { exact: true }).selectOption("true");
        await page.getByRole("checkbox", { name: prerequisite.title, exact: true }).check();
        await saveDraft(page);
        await button(page, "Set assessment policies and confirm assessment review").click();
        await expect(button(page, "Add assessment")).toBeFocused();
      });

      await test.step("Keep a failed selection and preview only associated video and caption files", async () => {
        await tab(page, "Lessons").click();
        await page.setViewportSize({ width: 320, height: 900 });
        await expectAccessiblePage(page);
        expect(await mp4.evaluate((input) => input.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        await expectControlAtDoubleZoom(page, transcriptInput);
        await mp4.setInputFiles({
          name: `${runId}-invalid.mp4`, mimeType: "video/mp4", buffer: Buffer.from("Synthetic invalid MP4 fixture."),
        });
        await uploadSelection(captions, runId, "signal-1.vtt", "text/vtt");
        await transcriptInput.fill(transcript);
        await button(page, "Save draft").click();
        await expect(mp4).toHaveAttribute("aria-invalid", "true");
        await expect(mp4).toBeFocused();
        await expect(transcriptInput).toHaveValue(transcript);
        await expect(preview).toHaveCount(0);
        await uploadSelection(mp4, runId, "signal-1.mp4", "video/mp4");
        await expect(page.getByRole("status").filter({ hasText: /Selected\. Save draft to upload and attach/ })).toHaveCount(2);
        await tab(page, "Review").click();
        await expect(page.getByRole("dialog", { name: "Unsaved changes" })).toBeVisible();
        await button(page, "Stay here").click();
        await expect(tab(page, "Review")).toBeFocused();
        await expect(preview).toHaveCount(0);
        await saveDraft(page);
        await expect(preview).toBeVisible();
        await expect(page.getByRole("status").filter({ hasText: /^Saved to this lesson\.$/ })).toHaveCount(2);
        await page.reload();
        await expect(transcriptInput).toHaveValue(transcript);
        await expect(preview).toBeVisible();
        await assertPlayback(page, preview, 1);
        await page.setViewportSize({ width: 1024, height: 900 });
      });

      await test.step("Publish the reviewed video with an explicitly configured manual assessment", async () => {
        await tab(page, "Assessments").click();
        await button(page, "Add assessment").click();
        await page.getByLabel("Assessment title", { exact: true }).fill(assessmentTitle);
        await page.getByLabel("Question prompt", { exact: true }).fill(question);
        await page.getByLabel("Option 1", { exact: true }).fill(correct);
        await page.getByLabel("Option 2", { exact: true }).fill("One tone");
        await page.getByLabel("Correct option", { exact: true }).selectOption("one");
        await page.getByLabel("Explanation", { exact: true }).fill("The pitch changes two seconds into the clip.");
        await page.getByRole("checkbox", { name: lesson, exact: true }).check();
        await saveAssessment(page);
        await expect(button(page, "Confirm assessment review")).toBeDisabled();
        await tab(page, "Review").click();
        await expect(button(page, "Publish")).toBeDisabled();
        await button(page, "Set assessment policies").click();
        await expect(page.locator("#assessment-policies")).toBeFocused();

        await page.getByLabel("Passing percentage", { exact: true }).fill("100");
        await page.getByLabel("Attempt limit", { exact: true }).fill("1");
        await page.getByLabel("Feedback timing", { exact: true }).selectOption("immediate");
        await page.getByLabel("Required or optional", { exact: true }).selectOption("true");
        await saveAssessment(page);
        await expect(button(page, "Confirm assessment review")).toBeEnabled();
        await button(page, "Confirm assessment review").click();
        await expect(page.getByText("Assessment review confirmed.", { exact: true })).toBeVisible();
        await publishReviewedDraft(page);
      });

      const versionId = z.uuid().parse(new URL(page.url()).pathname.split("/").at(-1));
      const published = await owner.client.from("course_versions").select("course_id").eq("id", versionId).single();
      if (published.error) throw published.error;
      const { course_id: courseId } = published.data;
      const coursePath = `/student/courses/${courseId}`;

      await test.step("Study with a diagnostic in progress and an outstanding prerequisite", async () => {
        await signIn(older, olderStudent.email, password, "student");
        await link(older, "Diagnostic").click();
        await button(older, "Start diagnostic").click();
        await expect(older).toHaveURL(attemptPath);
        await expect(heading(older, "Question 1 of 3")).toBeVisible();

        await older.goto("/student/courses");
        await link(older, title).click();
        const prerequisites = older.getByRole("region", { name: "Prerequisites" });
        await expect(prerequisites.getByText("To do", { exact: true })).toBeVisible();
        await button(older, "Enroll").click();
        await expect(older).toHaveURL(`${coursePath}/learn`);
        await expect(heading(older, lesson)).toBeVisible();
        await expect(description(older).locator("strong")).toHaveText("A blue card");
        await expect(description(older).getByText("Raw transcript markup sample", { exact: true })).toHaveCount(0);
        await expect(description(older).getByText("Contact label", { exact: true })).toBeVisible();
        await expect(description(older).getByRole("link", { name: "Contact label", exact: true })).toHaveCount(0);
        await older.setViewportSize({ width: 320, height: 900 });
        await expectAccessiblePage(older);
        expect(await older.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        await expectControlAtDoubleZoom(older, button(older, "Mark lesson complete"));
        const media = await assertPlayback(older, player(older), 1);

        await test.step("Recover separately from caption and MP4 outages", async () => {
          const video = player(older);
          for (const [src, message, action] of [
            [media.captionSrc, "Captions could not load.", "Retry captions"],
            [media.videoSrc, "This video could not load.", "Retry media"],
          ] as const) {
            const url = new URL(src, older.url()).href;
            const rejectMedia = (route: Route) => route.fulfill({ status: 503 });
            const alert = older.getByRole("alert").filter({ hasText: message });
            const retry = button(older, action);
            await older.route(url, rejectMedia);
            try {
              await older.reload();
              await video.locator("track").evaluate((track: HTMLTrackElement) => { track.track.mode = "showing"; });
              await expect(alert).toBeVisible();
              await expect(description(older)).toBeVisible();
              if (action === "Retry captions") {
                await video.evaluate(async (element: HTMLVideoElement) => {
                  element.muted = true;
                  await element.play();
                  element.pause();
                  element.currentTime = 1;
                });
                await expect.poll(() => video.evaluate((element: HTMLVideoElement) => !element.seeking)).toBe(true);
              }
            } finally {
              await older.unroute(url, rejectMedia);
            }

            await retry.press("Enter");
            await expect(video).toBeFocused();
            await expect(alert).toHaveCount(0);
            if (action === "Retry captions") {
              expect(await video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBe(1);
            }
            await assertPlayback(older, video, 1);
          }
        });

        await button(older, "Mark lesson complete").click();
        await expect(older.getByText("Lesson complete.", { exact: true })).toBeVisible();
        await older.reload();
        await expect(older.getByText("Lesson complete.", { exact: true })).toBeVisible();
        await button(older, "Start assessment").click();
        await expect(older).toHaveURL(attemptPath);
        await expect(older.getByText(question, { exact: true })).toBeVisible();
        const attemptId = z.uuid().parse(new URL(older.url()).pathname.split("/").at(-1));
        await older.getByRole("radio", { name: correct, exact: true }).check();
        await button(older, "Review answers").click();
        const passed = older.getByText("Passed", { exact: true });
        await observeBrowserAction(older, "private-video-submit-assessment", async () => {
          await button(older, "Submit answers").click();
          await expect(passed).toBeVisible();
        }, async (confirmed) => {
          const started = performance.now();
          const showedPassed = confirmed || await passed.waitFor({ timeout: 5_000 }).then(() => true, () => false);
          const latePassedMs = !confirmed && showedPassed ? Math.round(performance.now() - started) : undefined;
          const [stored, answers] = await Promise.all([
            olderStudent.client.from("assessment_attempts")
              .select("passed, correct_count, question_count, submitted_at").eq("id", attemptId)
              .abortSignal(AbortSignal.timeout(5_000)).maybeSingle(),
            olderStudent.client.from("attempt_answers").select("attempt_id", { count: "exact", head: true })
              .eq("attempt_id", attemptId).abortSignal(AbortSignal.timeout(5_000)),
          ]);
          return {
            context: "diagnostic-in-progress", onAttempt: attemptPath.test(new URL(older.url()).pathname),
            reviewVisible: await heading(older, "Review answers").isVisible(), showedPassed, latePassedMs,
            attemptRead: stored.error ? "failed" : stored.data ? "present" : "missing",
            submitted: stored.data ? stored.data.submitted_at !== null : undefined,
            passed: stored.data?.passed, correctCount: stored.data?.correct_count, questionCount: stored.data?.question_count,
            answerRead: answers.error ? "failed" : "read", answerCount: answers.count,
          };
        }, {
          pending: older.getByRole("status").filter({ hasText: /^Submitting answers…$/ }),
          messages: [
            "Assessment submitted.",
            "Answer every question before submitting the assessment.",
            STALE_ANSWERS_MESSAGE,
            "Sign in with an approved account to continue.",
            "This account cannot perform that action.",
            "You do not have access to this record.",
            "The request could not be confirmed. Reload to check your saved work.",
          ],
        });
        const attempt = await olderStudent.client.from("assessment_attempts")
          .select("enrollment_id, course_version_id, passed").eq("id", attemptId).single();
        expect(attempt).toMatchObject({ error: null, data: {
          enrollment_id: expect.any(String), course_version_id: versionId, passed: true,
        } });
        const enrollmentId = z.uuid().parse(attempt.data?.enrollment_id);
        expect(await olderStudent.client.from("lesson_progress").select("confirmed_at").eq("enrollment_id", enrollmentId).single())
          .toMatchObject({ error: null, data: { confirmed_at: expect.any(String) } });
      });

      await test.step("Publish new media while an older enrollment keeps its version and accessibility material", async () => {
        await button(page, "Edit as new draft").click();
        await expect(page).not.toHaveURL(new RegExp(`/${versionId}$`));
        await expect(page).toHaveURL(editorPath);
        const revisionId = z.uuid().parse(new URL(page.url()).pathname.split("/").at(-1));
        await expect(transcriptInput).toHaveValue(transcript);
        const oldPreviewSrc = await preview.getAttribute("src");
        expect(oldPreviewSrc).toContain("/api/files/");
        await uploadSelection(mp4, runId, "signal-2.mp4", "video/mp4");
        await captions.setInputFiles({
          name: `${runId}-invalid.vtt`, mimeType: "text/vtt", buffer: Buffer.from("Synthetic invalid WebVTT fixture."),
        });
        await transcriptInput.fill(revisedTranscript);
        await button(page, "Save draft").click();
        await expect(captions).toHaveAttribute("aria-invalid", "true");
        await expect(captions).toBeFocused();
        await expect(page.getByRole("status").filter({ hasText: /signal-2\.mp4 · Uploaded\. Save draft to attach/ })).toBeVisible();
        await expect(preview).toHaveAttribute("src", z.string().parse(oldPreviewSrc));
        await uploadSelection(captions, runId, "signal-2.vtt", "text/vtt");
        await saveDraft(page);
        await expect(preview).not.toHaveAttribute("src", z.string().parse(oldPreviewSrc));
        await tab(page, "Assessments").click();
        await button(page, "Confirm assessment review").click();
        await expect(page.getByText("Assessment review confirmed.", { exact: true })).toBeVisible();
        await publishReviewedDraft(page);

        await signIn(newer, newerStudent.email, password, "student");
        await completeDiagnostic(newer);
        await newer.goto(coursePath);
        await button(newer, "Enroll").click();
        await expect(newer).toHaveURL(`${coursePath}/learn`);
        await expect(description(newer).getByText(/A green card fills the screen/)).toBeVisible();
        const secondMedia = await assertPlayback(newer, player(newer), 2);

        await older.goto(`${coursePath}/learn`);
        await expect(description(older).getByText("A blue card", { exact: true })).toBeVisible();
        await expect(older.getByText("Lesson complete.", { exact: true })).toBeVisible();
        const firstMedia = await assertPlayback(older, player(older), 1);
        expect(firstMedia.videoSrc).not.toBe(secondMedia.videoSrc);
        expect(firstMedia.captionSrc).not.toBe(secondMedia.captionSrc);
        expect((await older.request.get(secondMedia.videoSrc)).status()).toBe(404);
        expect((await newer.request.get(firstMedia.captionSrc)).status()).toBe(404);
        for (const [student, version] of [[olderStudent, versionId], [newerStudent, revisionId]] as const) {
          expect(await student.client.from("enrollments").select("course_version_id").eq("course_id", courseId).single())
            .toMatchObject({ error: null, data: { course_version_id: version } });
        }
      });

      await test.step("Navigate the published text prerequisite in its original order", async () => {
        await older.goto(`/student/courses/${prerequisite.course_id}`);
        await button(older, "Enroll").click();
        await expect(heading(older, "Learning foundations")).toBeVisible();
        await expect(older.getByText("fundamentals", { exact: true })).toBeVisible();
        await expect(older.locator("video")).toHaveCount(0);
        await link(older, "Next").click();
        await expect(heading(older, "Guided practice")).toBeFocused();
        await expect(older.getByText("Practise the first example.", { exact: true })).toBeVisible();
        await link(older, "Next").click();
        await expect(heading(older, "Further reading")).toBeFocused();
        await link(older, "Previous").click();
        await expect(heading(older, "Guided practice")).toBeFocused();
      });
    } catch (error) {
      failures.push(error);
    } finally {
      const closed = await Promise.allSettled([olderContext.close(), newerContext.close()]);
      for (const result of closed) if (result.status === "rejected") failures.push(result.reason);
      try {
        await removeVideoFixtures(runId, owner);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, "Private video tracer or fixture cleanup failed.");
  });
});

async function publishReviewedDraft(page: Page) {
  await tab(page, "Review").click();
  await expect(button(page, "Publish")).toBeDisabled();
  await button(page, "Confirm course review").click();
  await expect(button(page, "Publish")).toBeEnabled();
  await button(page, "Publish").click();
  await expect(heading(page, "Published course")).toBeVisible();
}

async function completeDiagnostic(page: Page) {
  await link(page, "Diagnostic").click();
  await button(page, "Start diagnostic").click();
  await expect(page).toHaveURL(attemptPath);
  for (let position = 1; position <= 3; position++) {
    await expect(heading(page, `Question ${position} of 3`)).toBeVisible();
    await page.getByRole("radio", { name: "True", exact: true }).check();
    await button(page, position < 3 ? "Next" : "Review answers").click();
  }
  await button(page, "Submit answers").click();
  await expect(heading(page, "Diagnostic result")).toBeVisible();
}
