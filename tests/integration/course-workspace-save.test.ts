import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { z } from "zod";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { fixtureRow, publishStudentCourse } from "../support/student-learning-fixtures";

const receipt = z.object({
  version_id: z.uuid(),
  draft_revision: z.number().int(),
  assessment_revisions: z.record(z.uuid(), z.number().int()),
  assessment_ids: z.record(z.uuid(), z.uuid()),
});

test("FR-COURSE-01 commits the whole first save once and rolls it back when an assessment fails", async () => {
  await withCourseAuthoringFixtures(async ({ owner, runId, createTopic, createAccount }) => {
    const { client } = owner;
    const lessonId = randomUUID();
    const assessmentId = randomUUID();
    const questionId = randomUUID();
    const optionId = randomUUID();
    const topicId = await createTopic();
    const course = {
      title: `${runId} full workspace`,
      summary: "Saved from the lesson editor",
      topic_ids: [topicId],
      lessons: [{ id: lessonId, position: 1, title: "Lesson one", body_markdown: "Working notes" }],
    };
    const assessment = {
      id: assessmentId,
      changes: {
        title: "Assessment one",
        policy: { version: 1, passing_percentage: 77.5, attempt_limit: 2, feedback: "immediate" },
        questions: [{
          id: questionId, position: 1, type: "multiple_choice", prompt: "Choose an answer",
          options: [{ id: optionId, position: 1, text: "One" }], correct_option_id: optionId,
          explanation: "Feedback for the answer", lesson_ids: [lessonId], topic_ids: [topicId],
        }],
      },
    };
    const secondAssessmentId = randomUUID();
    const secondAssessment = {
      id: secondAssessmentId, changes: { title: "Assessment two", questions: [] },
    };
    const workspace = {
      version_id: null, draft_revision: null, format: "text", course,
      assessment_revisions: {}, assessments: [assessment, secondAssessment], deleted_assessment_ids: [],
    };
    const args = { p_request_key: randomUUID(), p_workspace: workspace };
    const badAssessment = {
      ...assessment,
      changes: { ...assessment.changes, questions: [
        { ...assessment.changes.questions[0], lesson_ids: [randomUUID()] },
      ] },
    };
    expect(await client.rpc("save_course_workspace", {
      ...args, p_workspace: { ...workspace, assessments: [secondAssessment, badAssessment] },
    })).toMatchObject({ error: { code: "23503" } });
    expect(await client.from("courses").select("id").eq("professor_id", owner.id))
      .toMatchObject({ error: null, data: [] });

    const [saved, replay] = (await Promise.all([
      client.rpc("save_course_workspace", args), client.rpc("save_course_workspace", args),
    ])).map((response) => fixtureRow(response, receipt));
    expect(replay).toEqual(saved);
    const savedAssessmentId = saved.assessment_ids[assessmentId];
    const savedSecondId = saved.assessment_ids[secondAssessmentId];
    expect(saved.assessment_revisions).toEqual({ [savedAssessmentId]: 2, [savedSecondId]: 2 });
    expect(await client.from("courses").select("id, availability").eq("professor_id", owner.id))
      .toMatchObject({ error: null, data: [{ availability: "draft" }] });
    expect(await client.from("course_versions").select("title,summary,published_at").eq("id", saved.version_id).single())
      .toMatchObject({ error: null, data: { title: course.title, summary: course.summary, published_at: null } });
    expect(await client.from("lessons").select("id,body_markdown").eq("course_version_id", saved.version_id))
      .toMatchObject({ error: null, data: [{ id: lessonId, body_markdown: "Working notes" }] });
    expect(await client.from("assessment_versions").select("id,title,policy").eq("course_version_id", saved.version_id))
      .toMatchObject({ error: null, data: expect.arrayContaining([
        { id: savedAssessmentId, title: "Assessment one", policy: assessment.changes.policy },
        { id: savedSecondId, title: "Assessment two", policy: null },
      ]) });
    expect(await client.rpc("assessment_author_keys", { p_version_id: savedAssessmentId }))
      .toMatchObject({ error: null, data: [{ question_id: questionId, correct_option_id: optionId, explanation: "Feedback for the answer" }] });

    expect(await client.rpc("save_course_workspace", {
      ...args, p_workspace: { ...workspace, course: { ...course, title: "Different payload" } },
    })).toMatchObject({ error: { code: "PT409" } });

    const other = await createAccount("unrelated-professor", "professor");
    expect(await other.client.rpc("save_course_workspace", {
      p_request_key: randomUUID(), p_workspace: {
        ...workspace, version_id: saved.version_id, draft_revision: saved.draft_revision,
        assessment_revisions: saved.assessment_revisions, assessments: [],
      },
    })).toMatchObject({ error: { code: "42501" } });
  });
}, 180_000);

test("allows unrelated changes when an unchanged prerequisite is no longer available", async () => {
  await withCourseAuthoringFixtures(async ({ owner, runId, setCourseAvailability }) => {
    const { client } = owner;
    const prerequisite = await publishStudentCourse(client, `${runId} prerequisite`);
    const course = { title: `${runId} draft`, prerequisite_course_ids: [prerequisite.course_id] };
    const workspace = {
      version_id: null, draft_revision: null, format: "video", course,
      assessment_revisions: {}, assessments: [], deleted_assessment_ids: [],
    };
    const first = fixtureRow(await client.rpc("save_course_workspace", {
      p_request_key: randomUUID(), p_workspace: workspace,
    }), receipt);
    await setCourseAvailability(prerequisite.course_id, "archived");
    expect(await client.rpc("save_course_workspace", {
      p_request_key: randomUUID(), p_workspace: {
        ...workspace, version_id: first.version_id, draft_revision: first.draft_revision,
        course: { title: course.title, summary: "A new summary" },
      },
    })).toMatchObject({
      error: null, data: { version_id: first.version_id, draft_revision: first.draft_revision + 1 },
    });
    expect(await client.from("course_prerequisites").select("prerequisite_course_id").eq("course_version_id", first.version_id))
      .toMatchObject({ error: null, data: [{ prerequisite_course_id: prerequisite.course_id }] });
    expect(await client.from("course_versions").select("summary,format,published_at").eq("id", first.version_id).single())
      .toMatchObject({ error: null, data: { summary: "A new summary", format: "video", published_at: null } });
  });
}, 180_000);

test("NFR-MAINT-03 detects competing assessment-only saves and can remove a referenced lesson atomically", async () => {
  await withCourseAuthoringFixtures(async ({ owner, runId }) => {
    const { client } = owner;
    const oldLessonId = randomUUID();
    const newLessonId = randomUUID();
    const assessmentId = randomUUID();
    const questionId = randomUUID();
    const course = { title: `${runId} conflict`, lessons: [{ id: oldLessonId, position: 1, title: "Old" }] };
    const assessment = {
      id: assessmentId, changes: { title: "Original", questions: [{
        id: questionId, position: 1, type: null, prompt: "Original prompt",
        options: [], lesson_ids: [oldLessonId], topic_ids: [],
      }] },
    };
    const first = fixtureRow(await client.rpc("save_course_workspace", {
      p_request_key: randomUUID(), p_workspace: {
        version_id: null, draft_revision: null, format: "text", course,
        assessment_revisions: {}, assessments: [assessment], deleted_assessment_ids: [],
      },
    }), receipt);
    const savedId = first.assessment_ids[assessmentId];
    const baseline = {
      version_id: first.version_id, draft_revision: first.draft_revision, format: "text",
      course: null, assessment_revisions: first.assessment_revisions, deleted_assessment_ids: [],
    };
    const commands = ["Tab one", "Tab two"].map((title) => ({
      p_request_key: randomUUID(), p_workspace: {
        ...baseline, assessments: [{ id: savedId, changes: { title } }],
      },
    }));
    const results = await Promise.all(commands.map((command) => client.rpc("save_course_workspace", command)));
    expect(results.filter(({ error }) => error?.code === "PT409")).toHaveLength(1);
    const winningIndex = results.findIndex(({ error }) => error === null);
    expect(winningIndex).toBeGreaterThanOrEqual(0);
    const winningResponse = fixtureRow(results[winningIndex], receipt);
    expect(winningResponse.draft_revision).toBe(first.draft_revision);

    const next = {
      p_request_key: randomUUID(), p_workspace: {
        ...baseline, assessment_revisions: winningResponse.assessment_revisions,
        course: { ...course, lessons: [{ id: newLessonId, position: 1, title: "New" }] },
        assessments: [{
          id: savedId, changes: { questions: [
            { ...assessment.changes.questions[0], lesson_ids: [newLessonId] },
          ] },
        }],
      },
    };
    const updated = fixtureRow(await client.rpc("save_course_workspace", next), receipt);
    expect(updated.assessment_revisions[savedId]).toBe(winningResponse.assessment_revisions[savedId] + 1);
    expect(await client.from("lessons").select("id").eq("course_version_id", first.version_id))
      .toMatchObject({ error: null, data: [{ id: newLessonId }] });
    expect(await client.from("question_lesson_refs").select("lesson_id").eq("question_id", questionId))
      .toMatchObject({ error: null, data: [{ lesson_id: newLessonId }] });
    expect(await client.from("assessment_versions").select("title").eq("id", savedId).single())
      .toMatchObject({ error: null, data: { title: commands[winningIndex].p_workspace.assessments[0].changes.title } });
    expect(fixtureRow(await client.rpc("save_course_workspace", commands[winningIndex]), receipt)).toEqual(winningResponse);
  });
}, 180_000);
