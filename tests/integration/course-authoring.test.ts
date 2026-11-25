import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Database, Json } from "@/src/infrastructure/supabase/database.types";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";

const revision = z.object({ id: z.uuid(), draft_revision: z.number().int() });
const courseVersion = revision.extend({ course_id: z.uuid() });
const rowId = z.object({ id: z.uuid() });
const enrollment = rowId.extend({ course_version_id: z.uuid() });
const policy = { version: 1, passing_percentage: 100, attempt_limit: 2, feedback: "immediate" };

function saved<T>(result: { data: unknown; error: unknown }, schema: z.ZodType<T>): T {
  expect(result.error).toBeNull();
  return schema.parse(Array.isArray(result.data) ? result.data[0] : result.data);
}

function revisionArgs(draft: z.infer<typeof revision>) {
  return { p_version_id: draft.id, p_expected_revision: draft.draft_revision };
}

test("FR-COURSE-06 and FR-ASSESS-01 require meaningful learning content for review and first publication", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createTopic, commissionDiagnostic, markPreviouslyReviewed }) => {
    const { client } = owner;
    const blank = "\t\n\u00a0\ufeff";
    const body = `${blank}## Practice\n\n${"Read this worked example. ".repeat(10)}${blank}`;
    const completionPolicy = { version: 1, lesson_confirmation: "student" };
    const makeLesson = () => ({
      id: randomUUID(), position: 1, title: `${blank}Practice`, body_markdown: body, required_for_completion: true,
    });
    const lesson = makeLesson();
    const material = {
      title: `${blank}${runId}`, summary: `Learn the basics.${blank}`, lessons: [lesson], completion_policy: completionPolicy,
    };
    async function createCourse() {
      return saved(await client.rpc("create_course_draft", { p_title: runId }), courseVersion);
    }
    async function editCourse(course: z.infer<typeof courseVersion>, changes: Json) {
      return saved(await client.rpc("save_course_draft", { ...revisionArgs(course), p_changes: changes }), courseVersion);
    }
    let course = await createCourse();
    for (const [field, changes] of [
      ["course title", { ...material, title: blank }],
      ["course summary", { ...material, summary: "\t\r\n" }],
      ["lesson title", { ...material, lessons: [{ ...lesson, title: "\u00a0" }] }],
      ["lesson body", { ...material, lessons: [{ ...lesson, body_markdown: blank }] }],
    ] satisfies [string, Json][]) {
      course = await editCourse(course, changes);
      expect.soft((await client.rpc("review_course_draft", revisionArgs(course))).error?.code, field).toBe("23514");
    }

    function makeQuestion() {
      const correct = { id: randomUUID(), position: 1, text: `${blank}A reproducible result` };
      const other = { id: randomUUID(), position: 2, text: `An unverified result${blank}` };
      return {
        id: randomUUID(), position: 1, type: "multiple_choice", prompt: `Which result is useful?${blank}`,
        options: [correct, other], correct_option_id: correct.id,
      };
    }
    async function createAssessment(course: z.infer<typeof courseVersion>) {
      return saved(await client.rpc("create_assessment_draft", {
        p_course_version_id: course.id, p_expected_revision: course.draft_revision, p_request_key: randomUUID(),
      }), revision);
    }
    async function editAssessment(assessment: z.infer<typeof revision>, changes: Json) {
      return saved(await client.rpc("save_assessment_draft", { ...revisionArgs(assessment), p_changes: changes }), revision);
    }
    function publish(course: z.infer<typeof courseVersion>, assessment: z.infer<typeof revision>) {
      return client.rpc("publish_course", {
        ...revisionArgs(course), p_expected_assessment_revisions: { [assessment.id]: assessment.draft_revision },
      });
    }
    const fields = { title: `${blank}Course check`, policy, required_for_completion: true };
    const courseAssessment = await editAssessment(await createAssessment(course), { ...fields, questions: [makeQuestion()] });
    saved(await client.rpc("review_assessment_draft", revisionArgs(courseAssessment)), revision);
    await markPreviouslyReviewed("course", course.id);
    expect.soft((await publish(course, courseAssessment)).error?.code, "previously reviewed blank lesson").toBe("23514");
    expect(await client.from("courses").select("current_published_version_id").eq("id", course.course_id).single())
      .toMatchObject({ error: null, data: { current_published_version_id: null } });

    const validLesson = makeLesson();
    const validCourse = await editCourse(await createCourse(), { ...material, lessons: [validLesson] });
    saved(await client.rpc("review_course_draft", revisionArgs(validCourse)), courseVersion);
    const question = makeQuestion();
    const [correct, other] = question.options;
    let assessment = await createAssessment(validCourse);
    for (const [field, changes] of [
      ["assessment title", { ...fields, title: "\ufeff", questions: [question] }],
      ["question prompt", { ...fields, questions: [{ ...question, prompt: "\n\t" }] }],
      ["option text", { ...fields, questions: [{ ...question, options: [correct, { ...other, text: blank }] }] }],
    ] satisfies [string, Json][]) {
      assessment = await editAssessment(assessment, changes);
      expect.soft((await client.rpc("review_assessment_draft", revisionArgs(assessment))).error?.code, field).toBe("23514");
    }

    await markPreviouslyReviewed("assessment", assessment.id);
    const legacyAssessmentPublish = await publish(validCourse, assessment);
    expect.soft(legacyAssessmentPublish.error?.code, "previously reviewed blank option").toBe("23514");
    expect(await client.from("assessment_versions").select("published_at").eq("id", assessment.id).single())
      .toMatchObject({ error: null, data: { published_at: null } });
    const freshLesson = makeLesson();
    const freshCourse = await editCourse(await createCourse(), { ...material, lessons: [freshLesson] });
    saved(await client.rpc("review_course_draft", revisionArgs(freshCourse)), courseVersion);
    const trueOption = { id: randomUUID(), position: 1, text: `${blank}TRUE` };
    const freshAssessment = await editAssessment(await createAssessment(freshCourse), {
      ...fields,
      questions: [makeQuestion(), {
        id: randomUUID(), position: 2, type: "true_false", prompt: "Can results be reproduced?",
        options: [trueOption, { id: randomUUID(), position: 2, text: `false${blank}` }],
        correct_option_id: trueOption.id, explanation: blank, topic_ids: [], lesson_ids: [],
      }],
    });
    const assessmentReview = await client.rpc("review_assessment_draft", revisionArgs(freshAssessment));
    expect.soft(assessmentReview.error, "true/false options padded with whitespace").toBeNull();
    if (!assessmentReview.error) {
      const publishedVersion = courseVersion.extend({ published_at: z.string() });
      const first = saved(await publish(freshCourse, freshAssessment), publishedVersion);
      expect(saved(await publish(freshCourse, freshAssessment), publishedVersion)).toEqual(first);
    }
    expect(await client.from("lessons").select("body_markdown").eq("id", freshLesson.id).single())
      .toMatchObject({ data: { body_markdown: body }, error: null });

    const topicId = await createTopic();
    await commissionDiagnostic();
    const newDiagnostic = saved(await client.rpc("create_diagnostic_draft"), revision);
    const diagnosticQuestion = { ...makeQuestion(), topic_ids: [topicId] };
    const diagnosticFields = {
      title: `${blank}Foundation check`, policy: { version: 1, feedback: "immediate" }, questions: [diagnosticQuestion],
    };
    const diagnostic = await editAssessment(newDiagnostic, {
      ...diagnosticFields, questions: [{ ...diagnosticQuestion, prompt: blank }],
    });
    const diagnosticReview = await client.rpc("review_assessment_draft", revisionArgs(diagnostic));
    expect.soft(diagnosticReview.error?.code, "blank diagnostic prompt").toBe("23514");
    await markPreviouslyReviewed("assessment", diagnostic.id);
    const diagnosticPublish = await client.rpc("publish_diagnostic", revisionArgs(diagnostic));
    expect.soft(diagnosticPublish.error?.code, "previously reviewed blank diagnostic prompt").toBe("23514");
    expect(await client.from("assessment_versions").select("published_at").eq("id", diagnostic.id).single())
      .toMatchObject({ error: null, data: { published_at: null } });
    if (diagnosticPublish.error) {
      const complete = await editAssessment(diagnostic, diagnosticFields);
      saved(await client.rpc("review_assessment_draft", revisionArgs(complete)), revision);
      const publishedVersion = revision.extend({ published_at: z.string() });
      const first = saved(await client.rpc("publish_diagnostic", revisionArgs(complete)), publishedVersion);
      expect(saved(await client.rpc("publish_diagnostic", revisionArgs(complete)), publishedVersion)).toEqual(first);
    }
  });
}, 180_000);

test("FR-ROLE-02, FR-COURSE-06 and FR-ASSESS-01/03/04 protect reviews, immutable learning records and concurrent prerequisite edges", async () => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount, createTopic }) => {
    const other = await createAccount("other", "professor");
    const originalStudent = await createAccount("original", "student");
    const newStudent = await createAccount("new", "student");
    const topicId = await createTopic();
    const { client } = owner;

    async function editCourse(course: z.infer<typeof courseVersion>, changes: Json) {
      return saved(await client.rpc("save_course_draft", { ...revisionArgs(course), p_changes: changes }), courseVersion);
    }

    async function editAssessment(assessment: z.infer<typeof revision>, changes: Json) {
      return saved(await client.rpc("save_assessment_draft", { ...revisionArgs(assessment), p_changes: changes }), revision);
    }

    async function publish(course: z.infer<typeof courseVersion>, assessment: z.infer<typeof revision>) {
      return client.rpc("publish_course", {
        ...revisionArgs(course),
        p_expected_assessment_revisions: { [assessment.id]: assessment.draft_revision },
      });
    }

    function lesson(title: string, position: number) {
      return { id: randomUUID(), position, title, body_markdown: `Study ${title}.`, required_for_completion: position === 1 };
    }

    function question(type: "multiple_choice" | "true_false", position: number, lessonId: string) {
      const correct = { id: randomUUID(), position: 1, text: type === "true_false" ? "True" : "A valid test" };
      return {
        id: randomUUID(), type, position, prompt: `Question ${position}`,
        options: [correct, { id: randomUUID(), position: 2, text: type === "true_false" ? "False" : "An invalid test" }],
        correct_option_id: correct.id, explanation: "Reviewed answer.", topic_ids: [topicId], lesson_ids: [lessonId],
      };
    }

    async function reviewedDraft(label: string) {
      let course = saved(await client.rpc("create_course_draft", { p_title: `${runId}-${label}` }), courseVersion);
      const lessons = [lesson("Foundations", 1), lesson("Practice", 2)];
      course = await editCourse(course, { summary: "A summary.", lessons, topic_ids: [topicId] });
      const questions = [question("multiple_choice", 1, lessons[0].id), question("true_false", 2, lessons[1].id)];
      let assessment = saved(await client.rpc("create_assessment_draft", {
        p_course_version_id: course.id, p_expected_revision: course.draft_revision,
        p_request_key: randomUUID(),
      }), revision);
      assessment = await editAssessment(assessment, {
        title: "Course knowledge", questions, policy, required_for_completion: true,
      });
      saved(await client.rpc("review_course_draft", revisionArgs(course)), courseVersion);
      saved(await client.rpc("review_assessment_draft", revisionArgs(assessment)), revision);
      return { course, assessment, lessons, questions };
    }

    const first = await reviewedDraft("primary");
    const reviewBeforePolicy = await publish(first.course, first.assessment);
    expect(reviewBeforePolicy.error).toMatchObject({ code: "23514", message: expect.stringContaining("completion policy") });

    for (const forbidden of [
      () => other.client.rpc("delete_course_draft", {
        ...revisionArgs(first.course), p_expected_assessment_revisions: { [first.assessment.id]: first.assessment.draft_revision },
      }),
      () => other.client.rpc("save_assessment_draft", { ...revisionArgs(first.assessment), p_changes: { title: "Foreign" } }),
      () => other.client.rpc("assessment_author_keys", { p_version_id: first.assessment.id }),
      () => originalStudent.client.rpc("assessment_author_keys", { p_version_id: first.assessment.id }),
    ]) {
      expect((await forbidden()).error?.code).toBe("42501");
    }
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const departing = createClient<Database>(origin, publishableKey, { auth: { persistSession: false } });
    const departingSession = await departing.auth.signInWithPassword({ email: owner.email, password });
    if (departingSession.error) throw new Error("Could not prepare the revoked fixture session.");
    const token = departingSession.data.session.access_token;
    const revoked = createClient<Database>(origin, publishableKey, { accessToken: async () => token });
    expect((await departing.auth.signOut({ scope: "local" })).error).toBeNull();
    expect((await revoked.rpc("review_course_draft", revisionArgs(first.course))).error?.code).toBe("42501");

    const linkedRemoval = await client.rpc("save_course_draft", {
      ...revisionArgs(first.course), p_changes: { lessons: [first.lessons[1]] },
    });
    expect(linkedRemoval.error).toMatchObject({ code: "23503", message: expect.stringContaining("lesson references") });
    const reorderedLessons = [
      { ...first.lessons[1], position: 1, required_for_completion: true },
      { ...first.lessons[0], position: 2 },
    ];
    const withCompletionPolicy = await editCourse(first.course, {
      lessons: reorderedLessons,
      completion_policy: { version: 1, lesson_confirmation: "student" },
    });
    expect(await client.from("assessment_versions").select("draft_revision, reviewed_revision")
      .eq("id", first.assessment.id).single()).toMatchObject({ error: null, data: {
      draft_revision: first.assessment.draft_revision, reviewed_revision: first.assessment.draft_revision,
    } });
    expect((await publish(withCompletionPolicy, first.assessment)).error?.message).toContain("course review");
    const originalCourse = await editCourse(withCompletionPolicy, {
      lessons: [reorderedLessons[0], { ...reorderedLessons[1], body_markdown: "Updated Foundations lesson." }],
    });
    expect(await client.from("lessons").select("id, position").eq("course_version_id", originalCourse.id).order("position"))
      .toMatchObject({ error: null, data: [{ id: first.lessons[1].id, position: 1 }, { id: first.lessons[0].id, position: 2 }] });
    const afterLessonEdit = await client.from("assessment_versions").select("id, draft_revision, reviewed_revision")
      .eq("id", first.assessment.id).single();
    expect(afterLessonEdit).toMatchObject({ error: null, data: { reviewed_revision: null } });
    expect((await client.rpc("review_course_draft", revisionArgs(first.course))).error?.code).toBe("PT409");
    expect((await publish(originalCourse, first.assessment)).error?.code).toBe("PT409");
    const linkedAssessment = revision.parse(afterLessonEdit.data);
    expect((await publish(originalCourse, linkedAssessment)).error?.message).toContain("course review");
    saved(await client.rpc("review_course_draft", revisionArgs(originalCourse)), courseVersion);
    expect((await publish(originalCourse, linkedAssessment)).error?.message).toContain("every assessment");

    saved(await client.rpc("review_assessment_draft", revisionArgs(linkedAssessment)), revision);
    const editedQuestions = await editAssessment(linkedAssessment, {
      questions: [first.questions[0], { ...first.questions[1], explanation: "Updated explanation." }],
    });
    expect(await client.rpc("delete_course_draft", {
      ...revisionArgs(originalCourse), p_expected_assessment_revisions: { [linkedAssessment.id]: linkedAssessment.draft_revision },
    })).toMatchObject({ status: 409, error: { code: "PT409", message: "The assessment drafts have changed" } });
    expect(await client.rpc("assessment_author_keys", { p_version_id: editedQuestions.id })).toMatchObject({
      error: null, data: expect.arrayContaining([
        expect.objectContaining({ question_id: first.questions[1].id, explanation: "Updated explanation." }),
      ]),
    });
    expect((await publish(originalCourse, editedQuestions)).error?.message).toContain("every assessment");
    saved(await client.rpc("review_assessment_draft", revisionArgs(editedQuestions)), revision);
    const incomplete = await editAssessment(editedQuestions, { policy: { version: 1, feedback: "immediate" } });
    expect((await client.rpc("review_assessment_draft", revisionArgs(incomplete))).error?.code).toBe("23514");
    const originalAssessment = await editAssessment(incomplete, { policy });
    saved(await client.rpc("review_assessment_draft", revisionArgs(originalAssessment)), revision);
    const unused = saved(await client.rpc("create_assessment_draft", {
      p_course_version_id: originalCourse.id, p_expected_revision: originalCourse.draft_revision,
      p_request_key: randomUUID(),
    }), revision);
    expect((await publish(originalCourse, originalAssessment)).error?.code).toBe("PT409");
    expect(await client.rpc("delete_assessment_draft", revisionArgs(unused))).toMatchObject({
      error: null, data: unused.id,
    });
    saved(await publish(originalCourse, originalAssessment), courseVersion);

    const pinned = saved(await originalStudent.client.rpc("enroll_in_course", {
      p_course_id: originalCourse.course_id,
      p_expected_version_id: originalCourse.id,
    }), enrollment);
    const attempt = saved(await originalStudent.client.rpc("start_assessment_attempt", {
      p_version_id: originalAssessment.id, p_enrollment_id: pinned.id,
    }), rowId.extend({ answer_revision: z.literal(0) }));
    for (const [index, question] of first.questions.entries()) {
      expect((await originalStudent.client.rpc("save_attempt_answer", {
        p_attempt_id: attempt.id, p_expected_answer_revision: index,
        p_question_id: question.id, p_selected_option_id: question.correct_option_id,
      })).error).toBeNull();
    }
    const resultFields = "id,course_version_id,assessment_version_id,correct_count,question_count,passed,submitted_at";
    expect((await originalStudent.client.rpc("finalize_assessment_attempt", {
      p_attempt_id: attempt.id, p_expected_answer_revision: first.questions.length,
    })).error).toBeNull();
    const originalResult = await originalStudent.client.from("assessment_attempts").select(resultFields).eq("id", attempt.id).single();
    expect(originalResult).toMatchObject({ error: null, data: {
      course_version_id: originalCourse.id, assessment_version_id: originalAssessment.id, correct_count: 2, question_count: 2,
      passed: true, submitted_at: expect.any(String),
    } });
    expect(await originalStudent.client.from("attempt_topic_results").select("topic_id,correct_count,question_count")
      .eq("attempt_id", attempt.id).single()).toMatchObject({
      error: null, data: { topic_id: topicId, correct_count: 2, question_count: 2 },
    });

    const second = await reviewedDraft("secondary");
    const secondPublished = await editCourse(second.course, { completion_policy: { version: 1, lesson_confirmation: "student" } });
    saved(await client.rpc("review_course_draft", revisionArgs(secondPublished)), courseVersion);
    saved(await publish(secondPublished, second.assessment), courseVersion);

    async function revise(published: z.infer<typeof courseVersion>) {
      return saved(await client.rpc("revise_course", {
        p_course_id: published.course_id, p_expected_published_version_id: published.id,
      }), courseVersion);
    }

    let primaryRevision = await revise(originalCourse);
    let secondaryRevision = await revise(secondPublished);
    const copiedPrimary = await client.from("assessment_versions").select("id,draft_revision")
      .eq("course_version_id", primaryRevision.id).single();
    const copiedSecondary = await client.from("assessment_versions").select("id,draft_revision")
      .eq("course_version_id", secondaryRevision.id).single();
    const primaryAssessment = saved(copiedPrimary, revision);
    const secondaryAssessment = saved(copiedSecondary, revision);
    expect(primaryAssessment.id).not.toBe(originalAssessment.id);
    const copiedKeys = await client.rpc("assessment_author_keys", { p_version_id: primaryAssessment.id });
    expect(copiedKeys).toMatchObject({ error: null, data: expect.arrayContaining([
      expect.objectContaining({ explanation: "Updated explanation." }),
    ]) });

    for (const invalidIds of [
      [primaryRevision.course_id],
      [randomUUID()],
      [secondaryRevision.course_id, secondaryRevision.course_id],
    ]) {
      expect((await client.rpc("save_course_draft", {
        ...revisionArgs(primaryRevision), p_changes: { prerequisite_course_ids: invalidIds },
      })).error).not.toBeNull();
    }
    saved(await client.rpc("review_course_draft", revisionArgs(primaryRevision)), courseVersion);
    primaryRevision = await editCourse(primaryRevision, { prerequisite_course_ids: [secondaryRevision.course_id] });
    secondaryRevision = await editCourse(secondaryRevision, { prerequisite_course_ids: [primaryRevision.course_id] });
    expect((await publish(primaryRevision, primaryAssessment)).error?.message).toContain("course review");
    saved(await client.rpc("review_course_draft", revisionArgs(primaryRevision)), courseVersion);
    saved(await client.rpc("review_course_draft", revisionArgs(secondaryRevision)), courseVersion);
    saved(await client.rpc("review_assessment_draft", revisionArgs(primaryAssessment)), revision);
    saved(await client.rpc("review_assessment_draft", revisionArgs(secondaryAssessment)), revision);

    const contenders = [
      { revision: primaryRevision, assessment: primaryAssessment, original: originalCourse },
      { revision: secondaryRevision, assessment: secondaryAssessment, original: secondPublished },
    ];
    const race = await Promise.all(contenders.map(({ revision, assessment }) => publish(revision, assessment)));
    const winner = contenders.find((_, index) => race[index].error === null);
    const loser = contenders.find((_, index) => race[index].error?.message.includes("contain a cycle"));
    expect(winner).toBeDefined();
    expect(loser).toBeDefined();
    if (!winner || !loser) throw new Error("Expected one course publication and one cyclic refusal.");
    expect(await client.from("courses").select("current_published_version_id").eq("id", loser.original.course_id).single())
      .toMatchObject({ error: null, data: { current_published_version_id: loser.original.id } });
    expect((await client.rpc("revise_course", {
      p_course_id: winner.original.course_id, p_expected_published_version_id: winner.original.id,
    })).error?.code).toBe("PT409");

    if (winner.original.id !== originalCourse.id) {
      primaryRevision = await editCourse(primaryRevision, { prerequisite_course_ids: [] });
      saved(await client.rpc("review_course_draft", revisionArgs(primaryRevision)), courseVersion);
      saved(await publish(primaryRevision, primaryAssessment), courseVersion);
    }
    const oldEnrollment = saved(await originalStudent.client.rpc("enroll_in_course", {
      p_course_id: originalCourse.course_id, p_expected_version_id: primaryRevision.id,
    }), enrollment);
    expect(oldEnrollment).toEqual(pinned);
    const newEnrollment = saved(await newStudent.client.rpc("enroll_in_course", {
      p_course_id: originalCourse.course_id, p_expected_version_id: primaryRevision.id,
    }), enrollment);
    expect(newEnrollment.course_version_id).toBe(primaryRevision.id);
    expect(await originalStudent.client.from("assessment_attempts").select(resultFields).eq("id", attempt.id).single())
      .toMatchObject({ error: null, data: originalResult.data });
  });
}, 180_000);
