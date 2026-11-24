import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import { authenticatorCode } from "../support/authenticator-code";
import {
  assertHostedTestConfiguration,
  assertHostedTestReadiness,
  assignFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
} from "../support/hosted-project";

const draftSchema = z.object({
  id: z.uuid(),
  draft_revision: z.number().int(),
});

const singletonDraftSchema = z.union([
  draftSchema,
  z.tuple([draftSchema]).transform(([draft]) => draft),
]);

test("FR-ASSESS-01 and FR-LEARN-05 deny anonymous access to Phase 2 records and operations", async () => {
  await assertHostedTestReadiness();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient(origin, publishableKey, { auth: { persistSession: false } });

  for (const table of [
    "courses",
    "course_versions",
    "lessons",
    "assessment_versions",
    "questions",
    "attempt_answers",
    "attempt_topic_results",
    "enrollments",
    "course_completions",
    "completion_badges",
  ]) {
    const response = await client.from(table).select("*").limit(1);
    expect(response.error?.code, table).toBe("42501");
  }

  expect((await client.schema("private").from("answer_keys").select("question_id").limit(1)).error?.code)
    .toBe("PGRST106");
  expect(["42501", "PGRST202"]).toContain((await client.rpc("verify_course_completion", {
    p_enrollment_id: randomUUID(),
  })).error?.code);
});

test("FR-ROLE-02, FR-COURSE-06, and FR-ASSESS-01 protect draft ownership, current access and reviewed revisions", async () => {
  await assertHostedTestReadiness();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const createOrdinaryClient = () => createClient(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const runId = createFixtureRunId();
  const password = randomUUID();
  const fixtureIds: string[] = [];

  async function fixture(label: string, role?: "professor" | "student") {
    const email = `${runId}-${label}@example.com`;
    const id = await createFixtureUser(runId, email, password, role ? {
      full_name: `Phase 2 fixture ${label}`, requested_role: role,
    } : undefined);
    fixtureIds.push(id);
    const client = createOrdinaryClient();
    const login = await client.auth.signInWithPassword({ email, password });
    if (login.error) throw new Error("Could not sign in the Phase 2 fixture");
    return { client, email, id };
  }

  const cleanupDrafts: {
    client: ReturnType<typeof createOrdinaryClient>;
    versionId: string;
    ownerId: string;
  }[] = [];

  try {
    const { client: administrator, id: administratorId } = await fixture("reviewer");
    const factor = await administrator.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the Phase 2 fixture authenticator");
    const verification = await administrator.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    });
    if (verification.error) throw new Error("Could not verify the Phase 2 fixture authenticator");
    await assignFixtureAdministrator(runId, administratorId, administrator, factor.data.id);

    const professor = await fixture("professor", "professor");
    const otherProfessor = await fixture("other-professor", "professor");
    const student = await fixture("student", "student");
    expect((await professor.client.rpc("create_course_draft", { p_title: runId })).error?.code).toBe("42501");

    for (const applicant of [professor, otherProfessor, student]) {
      const application = await applicant.client.from("account_applications").select("id").single();
      expect(application.error).toBeNull();
      expect(await administrator.rpc("review_application_decision", {
        application_id: application.data?.id,
        decision: "approved",
        decision_reason: runId,
      })).toMatchObject({ data: { applied: true }, error: null });
    }

    expect(await professor.client.rpc("current_access_role")).toMatchObject({ data: "professor", error: null });
    expect(await student.client.rpc("current_access_role")).toMatchObject({ data: "student", error: null });
    expect((await student.client.rpc("create_course_draft", { p_title: runId })).error?.code).toBe("42501");
    const missingId = randomUUID();
    for (const operation of [
      student.client.rpc("enroll_in_course", { p_course_id: missingId }),
      student.client.rpc("start_assessment_attempt", { p_version_id: missingId }),
      student.client.rpc("finalize_assessment_attempt", { p_attempt_id: missingId, p_expected_answer_revision: 0 }),
      student.client.rpc("verify_course_completion", { p_enrollment_id: missingId }),
    ]) {
      expect((await operation).error?.code).toBe("42501");
    }

    const created = await professor.client.rpc("create_course_draft", { p_title: runId });
    expect(created.error).toBeNull();
    const draft = singletonDraftSchema.parse(created.data);
    cleanupDrafts.push({ client: professor.client, versionId: draft.id, ownerId: professor.id });
    for (const client of [otherProfessor.client, student.client]) {
      expect(await client.from("course_versions").select("id").eq("id", draft.id))
        .toMatchObject({ data: [], error: null });
      expect((await client.rpc("save_course_draft", {
        p_version_id: draft.id, p_expected_revision: draft.draft_revision, p_changes: { title: "Foreign edit" },
      })).error?.code).toBe("42501");
    }

    expect((await professor.client.from("course_versions").update({ title: "Direct edit" }).eq("id", draft.id))
      .error?.code).toBe("42501");

    const lessonId = randomUUID();
    const responses = await Promise.all(["first", "second"].map((summary) =>
      professor.client.rpc("save_course_draft", {
        p_version_id: draft.id,
        p_expected_revision: draft.draft_revision,
        p_changes: {
          summary,
          completion_policy: { version: 1, lesson_confirmation: "student" },
          lessons: [{ id: lessonId, position: 1, title: "Fixture lesson", body_markdown: "Study.",
            required_for_completion: true }],
        },
      }).abortSignal(AbortSignal.timeout(15_000)),
    ));
    const savedResponse = responses.find(({ error }) => error === null);
    const conflicts = responses.filter(({ status, error }) => status === 409 && error?.code === "PT409");
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].error?.message).toBe("The draft revision has changed");
    const savedDraft = singletonDraftSchema.parse(savedResponse?.data);
    const courseRevisionArgs = { p_version_id: draft.id, p_expected_revision: savedDraft.draft_revision };

    expect((await professor.client.rpc("review_course_draft", courseRevisionArgs)).error).toBeNull();
    expect((await professor.client.rpc("publish_course", {
      ...courseRevisionArgs, p_expected_assessment_revisions: {},
    })).error?.code).toBe("23514");

    const createdAssessment = await professor.client.rpc("create_assessment_draft", {
      p_course_version_id: draft.id, p_expected_revision: savedDraft.draft_revision,
      p_request_key: randomUUID(),
    });
    expect(createdAssessment.error).toBeNull();
    const assessment = singletonDraftSchema.parse(createdAssessment.data);
    const questionId = randomUUID();
    const optionId = randomUUID();
    const savedAssessment = await professor.client.rpc("save_assessment_draft", {
      p_version_id: assessment.id,
      p_expected_revision: assessment.draft_revision,
      p_changes: {
        questions: [{
          id: questionId, position: 1, type: "true_false", prompt: "Is this a labelled fixture?",
          options: [{ id: optionId, position: 1, text: "True" }],
          explanation: "A saved explanation survives while the answer is incomplete.",
          lesson_ids: [lessonId],
        }],
      },
    });
    expect(savedAssessment.error).toBeNull();
    const keyArgs = { p_version_id: assessment.id };
    expect(await professor.client.rpc("assessment_author_keys", keyArgs)).toMatchObject({
      data: [{ question_id: questionId, correct_option_id: null,
        explanation: "A saved explanation survives while the answer is incomplete." }],
      error: null,
    });
    expect((await professor.client.schema("private").from("answer_keys").select("question_id")
      .eq("question_id", questionId)).error?.code).toBe("PGRST106");
    for (const client of [otherProfessor.client, student.client]) {
      expect((await client.rpc("assessment_author_keys", keyArgs)).error?.code).toBe("42501");
    }

    const departingClient = createOrdinaryClient();
    const signIn = await departingClient.auth.signInWithPassword({ email: professor.email, password });
    if (signIn.error) throw new Error("Could not prepare the revoked fixture session");
    const token = signIn.data.session.access_token;
    const revoked = createClient(origin, publishableKey, { accessToken: async () => token });
    expect((await departingClient.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await revoked.from("course_versions").select("id").eq("id", draft.id))
      .toMatchObject({ data: [], error: null });
    expect((await revoked.rpc("assessment_author_keys", keyArgs)).error?.code).toBe("42501");
  } finally {
    const retainedOwners = new Set<string>();
    const cleanupErrors: string[] = [];
    for (const { client, versionId, ownerId } of cleanupDrafts) {
      const [current, assessments] = await Promise.all([
        client.from("course_versions").select("draft_revision").eq("id", versionId).single(),
        client.from("assessment_versions").select("id, draft_revision").eq("course_version_id", versionId),
      ]);
      const removed = current.error ? current : assessments.error ? assessments : await client.rpc("delete_course_draft", {
        p_version_id: versionId, p_expected_revision: current.data.draft_revision,
        p_expected_assessment_revisions: Object.fromEntries(assessments.data.map(({ id, draft_revision }) =>
          [id, draft_revision])),
      });
      if (removed.error) {
        retainedOwners.add(ownerId);
        cleanupErrors.push(`draft ${versionId} and owner ${ownerId}`);
      }
    }
    const removableIds = fixtureIds.filter((id) => !retainedOwners.has(id));
    const cleanup = await Promise.allSettled(removableIds.map((id) => deleteFixtureUser(runId, id)));
    cleanup.forEach((result, index) => {
      if (result.status === "rejected") cleanupErrors.push(`identity ${removableIds[index]}`);
    });
    if (cleanupErrors.length > 0) {
      throw new Error(`Phase 2 cleanup requires recovery for ${runId} (${cleanupErrors.join(", ")})`);
    }
  }
}, 120_000);
