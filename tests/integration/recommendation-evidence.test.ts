import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { prepareRecommendationEvidence } from "@/src/features/recommendations/evidence/prepare-recommendation-evidence.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createClient as createServerClient } from "@/src/infrastructure/supabase/server";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, createFixtureUser, deleteFixtureUser } from "../support/hosted-project";
import { fixtureRow, publishDiagnosticFixture, publishStudentCourse, reviseStudentCourse } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({
  createClient: vi.fn(),
  hasAuthSessionCookie: async () => true,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const idSchema = z.object({ id: z.uuid() });

test("FR-PROFILE-01 and FR-PROFILE-02 isolate both lists and reject a concurrent stale edit", async () => {
  await withCourseAuthoringFixtures(async ({ runId, password, createAccount, createTopic }) => {
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const restrictedEmail = `${runId}-restricted@example.com`;
    const restrictedId = await createFixtureUser(runId, restrictedEmail, password, {
      full_name: "Restricted personalisation fixture",
      requested_role: "student",
    });
    const restricted = createClient<Database>(origin, publishableKey, options);
    try {
      expect((await restricted.auth.signInWithPassword({ email: restrictedEmail, password })).error).toBeNull();
      vi.mocked(createServerClient).mockResolvedValue(restricted);
      expect(await prepareRecommendationEvidence()).toEqual({ status: "access_denied" });
      const owner = await createAccount("profile-student", "student");
      const other = await createAccount("profile-other", "student");
      const topicId = await createTopic();

      for (const [table, topic] of [["student_interests", null], ["student_claimed_skills", topicId]] as const) {
        const id = randomUUID();
        const entry = { id, text: "Find patterns in complex problems", topic_id: topic };
        const created = fixtureRow(await owner.client.from(table).insert(entry).select("id, text, topic_id, updated_at").single(),
          z.object({ id: z.uuid(), text: z.string(), topic_id: z.uuid().nullable(), updated_at: z.string() }));
        expect(created).toMatchObject(entry);
        expect(await owner.client.from(table).insert(entry)).toMatchObject({ error: { code: "23505" } });
        expect(await owner.client.from(table).insert({ text: "\t\n\u00a0" })).toMatchObject({ error: { code: "23514" } });
        expect(await owner.client.from(table).insert({ text: "Missing topic", topic_id: randomUUID() }))
          .toMatchObject({ error: { code: "23503" } });
        expect(await owner.client.from(table).update({ student_id: other.id }).eq("id", id))
          .toMatchObject({ error: { code: "42501" } });
        expect(await owner.client.from(table).update({ updated_at: created.updated_at }).eq("id", id))
          .toMatchObject({ error: { code: "42501" } });

        for (const client of [other.client, restricted]) {
          expect(await client.from(table).select("id").eq("id", id)).toMatchObject({ data: [], error: null });
          expect(await client.from(table).update({ text: "Outside edit" }).eq("id", id).select("id"))
            .toMatchObject({ data: [], error: null });
          expect(await client.from(table).delete().eq("id", id).select("id")).toMatchObject({ data: [], error: null });
          expect(await client.from(table).insert({ student_id: owner.id, text: "Outside insert" }))
            .toMatchObject({ error: { code: "42501" } });
        }
        expect(await restricted.from(table).insert({ text: "Restricted insert" })).toMatchObject({ error: { code: "42501" } });

        const edits = await Promise.all(["First edit", "Second edit"].map((edit) =>
          owner.client.from(table).update({ text: edit }).eq("id", id).eq("updated_at", created.updated_at)
            .select("text, updated_at")));
        expect(edits.map(({ data, error }) => ({ count: data?.length, error }))).toEqual(
          expect.arrayContaining([{ count: 0, error: null }, { count: 1, error: null }]),
        );
        const saved = edits.flatMap(({ data }) => data ?? [])[0];
        expect(await owner.client.from(table).delete().eq("id", id).eq("updated_at", created.updated_at).select("id"))
          .toMatchObject({ data: [], error: null });
        expect(await owner.client.from(table).delete().eq("id", id).eq("updated_at", saved.updated_at).select("id"))
          .toMatchObject({ data: [{ id }], error: null });
        expect(await owner.client.from(table).select("id")).toMatchObject({ data: [], error: null });
      }
    } finally {
      await deleteFixtureUser(runId, restrictedId);
    }
  });
}, 150_000);

test("FR-DIAG-01 captures zero, keeps the last graded diagnostic during a retake and rechecks the session", async () => {
  await withCourseAuthoringFixtures(async ({
    runId, owner, createAccount, createTopic, commissionDiagnostic, setDiagnosticAvailability, setCourseAvailability,
  }) => {
    const student = await createAccount("evidence-student", "student");
    const other = await createAccount("evidence-other", "student");
    const { origin } = assertHostedTestConfiguration();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const appKey = process.env.ECSKWELA_TEST_APP_SUPABASE_SECRET_KEY;
    if (!serviceRoleKey || !appKey) throw new Error("The evidence test requires guarded fixture and app credentials.");
    vi.stubEnv("SUPABASE_URL", origin);
    vi.stubEnv("SUPABASE_SECRET_KEY", appKey);
    vi.mocked(createServerClient).mockResolvedValue(student.client);
    const backend = createClient<Database>(origin, serviceRoleKey, options);
    const identity = async (client: typeof student.client, studentId: string) => {
      const session = await client.auth.getClaims();
      if (session.error) throw session.error;
      return { p_student_id: studentId, p_session_id: z.uuid().parse(session.data?.claims.session_id) };
    };
    const studentIdentity = await identity(student.client, student.id);
    const read = () => backend.rpc("read_recommendation_evidence", studentIdentity);
    expect(await read()).toMatchObject({ data: { status: "diagnostic_required" }, error: null });
    expect(await prepareRecommendationEvidence()).toEqual({ status: "diagnostic_required" });
    expect((await student.client.rpc("read_recommendation_evidence", studentIdentity)).error?.code).toMatch(/^(42501|PGRST202)$/);
    expect(await backend.rpc("read_recommendation_evidence", {
      ...studentIdentity, p_student_id: other.id,
    })).toMatchObject({ data: { status: "session_expired" }, error: null });
    expect(await backend.rpc("read_recommendation_evidence", await identity(owner.client, owner.id)))
      .toMatchObject({ data: { status: "access_denied" }, error: null });

    const topicId = await createTopic();
    await commissionDiagnostic();
    const version = await publishDiagnosticFixture(owner.client, `${runId}-Evidence diagnostic`, topicId);
    await setDiagnosticAvailability(version.id);
    const start = async () => fixtureRow(await student.client.rpc("start_assessment_attempt", {
      p_version_id: version.id,
    }), idSchema);
    async function grade(attemptId: string, option: number) {
      for (const [index, question] of version.questions.entries()) {
        expect(await student.client.rpc("save_attempt_answer", {
          p_attempt_id: attemptId, p_expected_answer_revision: index,
          p_question_id: question.id, p_selected_option_id: question.options[option].id,
        })).toMatchObject({ data: attemptId, error: null });
      }
      expect((await student.client.rpc("finalize_assessment_attempt", {
        p_attempt_id: attemptId, p_expected_answer_revision: version.questions.length,
      })).error).toBeNull();
    }

    const entryId = randomUUID();
    expect((await student.client.from("student_interests").insert({ id: entryId, text: "Original interest" })).error).toBeNull();
    const first = await start();
    await grade(first.id, 1);
    const firstSnapshot = await read();
    const originalEntries = [
      { kind: "interest", ref: "e1", source_id: entryId, text: "Original interest", topic_id: null },
      { kind: "diagnostic", ref: "e2", source_id: first.id, assessment_version_id: version.id, correct_count: 0, question_count: 3,
        topic_results: [{ topic_id: topicId, correct_count: 0, question_count: 3 }] },
    ];
    expect(firstSnapshot).toMatchObject({ data: { status: "ready", snapshot: { entries: originalEntries } }, error: null });
    expect(await prepareRecommendationEvidence()).toMatchObject({ status: "ready", snapshot: { entries: originalEntries } });
    const retake = await start();
    expect(await read()).toMatchObject({ data: { status: "ready", snapshot: { entries: originalEntries } }, error: null });
    expect((await student.client.from("student_interests").update({ text: "Edited interest" }).eq("id", entryId)).error).toBeNull();
    await grade(retake.id, 0);
    expect(await read()).toMatchObject({ data: { status: "ready", snapshot: { entries: [
      { ...originalEntries[0], text: "Edited interest" },
      { ...originalEntries[1], source_id: retake.id, correct_count: 3,
        topic_results: [{ topic_id: topicId, correct_count: 3, question_count: 3 }] },
    ] } }, error: null });
    expect(firstSnapshot).toMatchObject({ data: { status: "ready", snapshot: { entries: originalEntries } } });

    const archived = await publishStudentCourse(owner.client, `${runId}-Evidence archived`, [], {
      required: true, topicId, policy: { version: 1, passing_percentage: 100, feedback: "never", attempt_limit: 3 },
    });
    const unpublished = await publishStudentCourse(owner.client, `${runId}-Evidence unpublished`);
    async function enroll(course: typeof archived) {
      return fixtureRow(await student.client.rpc("enroll_in_course", {
        p_course_id: course.course_id, p_expected_version_id: course.id,
      }), idSchema).id;
    }
    async function startCourseAttempt(course: typeof archived, enrollmentId: string) {
      return fixtureRow(await student.client.rpc("start_assessment_attempt", {
        p_version_id: course.assessmentId, p_enrollment_id: enrollmentId,
      }), idSchema).id;
    }
    async function gradeCourseAttempt(course: typeof archived, attemptId: string, option: number) {
      expect((await student.client.rpc("save_attempt_answer", {
        p_attempt_id: attemptId, p_expected_answer_revision: 0,
        p_question_id: course.questionId, p_selected_option_id: course.questions[0].options[option].id,
      })).error).toBeNull();
      expect((await student.client.rpc("finalize_assessment_attempt", {
        p_attempt_id: attemptId, p_expected_answer_revision: 1,
      })).error).toBeNull();
    }
    const archivedEnrollment = await enroll(archived);
    const passedId = await startCourseAttempt(archived, archivedEnrollment);
    await gradeCourseAttempt(archived, passedId, 0);
    for (const lesson of archived.lessons.filter(({ required_for_completion }) => required_for_completion)) {
      expect((await student.client.rpc("confirm_lesson", {
        p_enrollment_id: archivedEnrollment, p_lesson_id: lesson.id,
      })).error).toBeNull();
    }
    const completion = fixtureRow(await student.client.from("course_completions").select("id")
      .eq("enrollment_id", archivedEnrollment).single(), idSchema);
    const failedId = await startCourseAttempt(archived, archivedEnrollment);
    await gradeCourseAttempt(archived, failedId, 1);
    await startCourseAttempt(archived, archivedEnrollment);
    expect(await student.client.from("attempt_topic_results").select("topic_id").eq("attempt_id", failedId))
      .toMatchObject({ data: [], error: null });

    const unpublishedEnrollment = await enroll(unpublished);
    const unpublishedAttempt = await startCourseAttempt(unpublished, unpublishedEnrollment);
    await gradeCourseAttempt(unpublished, unpublishedAttempt, 0);
    await reviseStudentCourse(owner.client, archived, `${runId}-Evidence archived revised`);
    await setCourseAvailability(archived.course_id, "archived");
    await setCourseAvailability(unpublished.course_id, "unpublished");

    const history = await prepareRecommendationEvidence();
    expect(history.status).toBe("ready");
    if (history.status !== "ready") throw new Error("Expected the historical evidence snapshot.");
    expect(history.snapshot.entries.filter(({ kind }) => kind === "course_assessment")).toEqual(expect.arrayContaining([
      expect.objectContaining({
        source_id: failedId, course_id: archived.course_id, course_version_id: archived.id,
        assessment_version_id: archived.assessmentId, correct_count: 0, passed: false,
        topic_results: [{ topic_id: topicId, correct_count: 0, question_count: 1 }],
      }),
      expect.objectContaining({
        source_id: unpublishedAttempt, course_id: unpublished.course_id, course_version_id: unpublished.id,
        assessment_version_id: unpublished.assessmentId, correct_count: 1, passed: true, topic_results: [],
      }),
    ]));
    expect(history.snapshot.entries.filter(({ kind }) => kind === "course_assessment")).toHaveLength(2);
    expect(history.snapshot.entries.filter(({ kind }) => kind === "completion")).toEqual([
      expect.objectContaining({ source_id: completion.id, course_id: archived.course_id, course_version_id: archived.id }),
    ]);

    vi.mocked(createServerClient).mockResolvedValue(other.client);
    expect(await prepareRecommendationEvidence()).toEqual({ status: "diagnostic_required" });
    expect((await student.client.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await read()).toMatchObject({ data: { status: "session_expired" }, error: null });
  });
}, 240_000);
