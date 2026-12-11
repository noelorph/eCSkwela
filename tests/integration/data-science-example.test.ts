import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { listStudentCourses } from "@/src/features/courses/catalogue/queries/list-student-courses.server";
import { readStudentCourseDetails } from "@/src/features/courses/catalogue/queries/get-student-course.server";
import { prepareRecommendationEvidence } from "@/src/features/recommendations/evidence/prepare-recommendation-evidence.server";
import { createClient } from "@/src/infrastructure/supabase/server";
import { buildDataScienceExample, dataScienceAssessmentPolicy, dataScienceCases, dataScienceGoal, topicNames } from "../fixtures/recommendations/data-science/example";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow, publishStudentCourse, publishDiagnosticFixture } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({
  createClient: vi.fn(),
  hasAuthSessionCookie: async () => true,
}));

const id = z.object({ id: z.uuid() });
const approval = process.env.ECSKWELA_DATA_SCIENCE_APPROVED_SHA256;

test.skipIf(!approval)("FR-PATH-01 publishes the reviewed Data Science example and preserves verified evidence", async () => {
  const revision = createHash("sha256")
    .update(readFileSync(new URL("../fixtures/recommendations/data-science/example.ts", import.meta.url)))
    .digest("hex");
  expect(revision).toBe(approval);
  const appKey = process.env.ECSKWELA_TEST_APP_SUPABASE_SECRET_KEY;
  if (!appKey) throw new Error("The sample requires the guarded test app credential.");
  vi.stubEnv("SUPABASE_URL", assertHostedTestConfiguration().origin);
  vi.stubEnv("SUPABASE_SECRET_KEY", appKey);
  try {
    await withCourseAuthoringFixtures(async ({
      runId, owner, createAccount, createTopic, commissionDiagnostic, setDiagnosticAvailability,
    }) => {
      const students: Awaited<ReturnType<typeof createAccount>>[] = [];
      for (const sample of dataScienceCases) students.push(await createAccount(sample.key, "student"));
      const overview = () => students[0].client.rpc("student_diagnostic_overview");
      const prior = await overview();
      expect(prior.error).toBeNull();
      expect(prior.data).toEqual([]);
      // The database allows one shared diagnostic. Commission before creating courses to detect an occupied slot.
      const diagnosticId = await commissionDiagnostic();
      const topicIds = {
        rows: await createTopic(topicNames.rows),
        mean: await createTopic(topicNames.mean),
        groups: await createTopic(topicNames.groups),
      };
      const sample = buildDataScienceExample(topicIds);
      const specialisation = fixtureRow(await owner.client.from("specialisations")
        .select("id").eq("slug", "data-science").eq("name", dataScienceGoal).single(), id);
      const policy = { required: true, policy: dataScienceAssessmentPolicy, specialisationId: specialisation.id };
      const foundations = await publishStudentCourse(owner.client, sample.foundations.title, [], {
        ...policy, content: sample.foundations, topicIds: [topicIds.rows, topicIds.mean],
      });
      const exploration = await publishStudentCourse(owner.client, sample.exploration.title, [foundations.course_id], {
        ...policy, content: sample.exploration, topicIds: [topicIds.groups, topicIds.mean],
      });
      const diagnostic = await publishDiagnosticFixture(owner.client, `${runId}-${sample.diagnostic.title}`, topicIds.rows,
        sample.diagnostic.questions);

      const caseEvidence = [];
      try {
        await setDiagnosticAvailability(diagnostic.id);
        expect(await overview()).toMatchObject({
          error: null, data: [{ id: diagnostic.id, question_count: 3, topics: [{ topic_id: topicIds.rows }] }],
        });
        for (const [index, studentCase] of dataScienceCases.entries()) {
          const student = students[index];
          const client = student.client;
          vi.mocked(createClient).mockResolvedValue(client);
          const catalogue = await listStudentCourses();
          for (const [course, title] of [
            [foundations, "Python Foundations for Data Analysis"],
            [exploration, "Exploratory Data Analysis with Python"],
          ] as const) {
            expect(catalogue).toContainEqual(expect.objectContaining({ id: course.course_id, version_id: course.id, title }));
            expect(await client.from("course_specialisations").select("specialisation_id")
              .eq("course_id", course.course_id)).toMatchObject({ error: null, data: [{ specialisation_id: specialisation.id }] });
          }
          async function submit(versionId: string, questions: typeof diagnostic.questions, answers: readonly boolean[], enrollmentId?: string) {
            expect(answers).toHaveLength(questions.length);
            const attempt = fixtureRow(await client.rpc("start_assessment_attempt", {
              p_version_id: versionId, p_enrollment_id: enrollmentId,
            }), id.extend({ assessment_version_id: z.literal(versionId) }));
            for (const [position, question] of questions.entries()) {
              expect(await client.rpc("save_attempt_answer", {
                p_attempt_id: attempt.id, p_expected_answer_revision: position,
                p_question_id: question.id, p_selected_option_id: question.options[answers[position] ? 0 : 1].id,
              })).toMatchObject({ error: null, data: attempt.id });
            }
            return fixtureRow(await client.rpc("finalize_assessment_attempt", {
              p_attempt_id: attempt.id, p_expected_answer_revision: questions.length,
            }), id.extend({ correct_count: z.number(), question_count: z.number(), passed: z.boolean().nullable() }));
          }

          const diagnosticAttempt = await submit(diagnostic.id, diagnostic.questions, studentCase.diagnosticAnswers);
          let completionId: string | null = null;
          let foundationsAttemptId: string | null = null;
          if ("foundationsAnswers" in studentCase) {
            const enrollment = fixtureRow(await client.rpc("enroll_in_course", {
              p_course_id: foundations.course_id, p_expected_version_id: foundations.id,
            }), id);
            for (const lesson of foundations.lessons) {
              expect((await client.rpc("confirm_lesson", {
                p_enrollment_id: enrollment.id, p_lesson_id: lesson.id,
              })).error).toBeNull();
            }
            expect(await client.from("course_completions").select("id").eq("enrollment_id", enrollment.id))
              .toMatchObject({ error: null, data: [] });
            const assessment = await submit(foundations.assessmentId, foundations.questions, studentCase.foundationsAnswers, enrollment.id);
            expect(assessment).toMatchObject({ correct_count: 3, question_count: 4, passed: true });
            foundationsAttemptId = assessment.id;
            const completion = fixtureRow(await client.from("course_completions").select("id, course_version_id")
              .eq("enrollment_id", enrollment.id).single(), id.extend({ course_version_id: z.literal(foundations.id) }));
            completionId = completion.id;
          }

          expect(await readStudentCourseDetails(client, student.id, exploration.course_id)).toMatchObject({
            prerequisites: [{ course_id: foundations.course_id, completed: completionId !== null }],
          });
          const evidence = await prepareRecommendationEvidence();
          expect(evidence.status).toBe("ready");
          if (evidence.status !== "ready") throw new Error("Expected a prepared evidence snapshot.");
          const diagnosticEvidence = evidence.snapshot.entries.find(({ kind }) => kind === "diagnostic");
          expect(diagnosticEvidence).toMatchObject({
            source_id: diagnosticAttempt.id, assessment_version_id: diagnostic.id,
            topic_results: [{ topic_id: topicIds.rows, correct_count: studentCase.expectedRowScore, question_count: 3 }],
          });
          expect(evidence.snapshot.entries.filter(({ kind }) => kind === "completion")).toEqual(completionId ? [
            expect.objectContaining({ source_id: completionId, course_id: foundations.course_id, course_version_id: foundations.id }),
          ] : []);
          caseEvidence.push({
            ...studentCase, diagnosticAttemptId: diagnosticAttempt.id, diagnosticEvidence, foundationsAttemptId, completionId,
          });
        }
      } finally {
        await setDiagnosticAvailability(null);
        expect(await overview()).toMatchObject({ error: null, data: prior.data });
      }
      console.log(JSON.stringify({
        revision, goal: dataScienceGoal, topicIds, diagnosticId, diagnosticVersionId: diagnostic.id,
        diagnosticQuestions: sample.diagnostic.questionKeys.map((key, index) => [key, diagnostic.questions[index].id]),
        courses: [foundations, exploration].map((course, index) => ({
          key: index === 0 ? "foundations" : "exploration",
          courseId: course.course_id, versionId: course.id, assessmentVersionId: course.assessmentId,
          lessonIds: course.lessonIds,
          questions: course.questionKeys?.map((key, position) => [key, course.questions[position].id]),
        })),
        cases: caseEvidence, priorDiagnosticOverview: prior.data, diagnosticRestored: true,
      }, null, 2));
    }, { retainOnSuccess: true });
  } finally {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  }
}, 240_000);
