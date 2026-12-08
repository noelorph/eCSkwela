import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { readSharedDiagnosticSnapshot } from "../support/shared-diagnostic-fixture";
import { fixtureRow, publishDiagnosticFixture } from "../support/student-learning-fixtures";

test("FR-DIAG-02/03 applies the diagnostic start hold without blocking a pinned attempt", async () => {
  await withCourseAuthoringFixtures(async ({
    runId, owner, createAccount, createTopic, commissionDiagnostic, createDiagnosticDraft, setDiagnosticAvailability, publishIncompleteDiagnostic,
  }) => {
    const student = await createAccount("diagnostic-student", "student");
    const other = await createAccount("diagnostic-other", "student");
    const topicId = await createTopic();
    const assessmentId = await commissionDiagnostic();
    const version = await publishDiagnosticFixture(owner.client, `${runId}-Diagnostic fixture`, topicId, await createDiagnosticDraft());
    const start = (versionId: string) => student.client.rpc("start_assessment_attempt", { p_version_id: versionId });
    const overview = () => student.client.rpc("student_diagnostic_overview");
    const blocked = { data: null, error: { code: "55000" } };

    expect(await start(version.id)).toMatchObject(blocked);
    expect(await overview()).toMatchObject({ data: [], error: null });
    expect(await student.client.from("assessment_attempts").select("id").eq("purpose", "diagnostic"))
      .toMatchObject({ data: [], error: null });
    expect(await student.client.from("questions").select("id").eq("assessment_version_id", version.id))
      .toMatchObject({ data: [], error: null });
    expect(await owner.client.from("assessment_versions").select("id").eq("id", version.id).single())
      .toMatchObject({ data: { id: version.id }, error: null });
    expect((await owner.client.from("assessments").update({ diagnostic_start_enabled: true }).eq("id", assessmentId)).error?.code)
      .toBe("42501");
    expect((await owner.client.rpc("student_diagnostic_overview")).error?.code).toBe("42501");
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const anonymous = createClient<Database>(origin, publishableKey, { auth: { persistSession: false } });
    expect((await anonymous.rpc("student_diagnostic_overview")).error?.code).toBe("42501");

    await expect(setDiagnosticAvailability(randomUUID())).rejects.toThrow();
    expect(await start(version.id)).toMatchObject(blocked);
    await setDiagnosticAvailability(version.id);
    const topic = { topic_id: topicId, name: `${runId}-authoring-topic` };
    const available = await overview();
    expect(available.error).toBeNull();
    expect(available.data).toEqual([{ id: version.id, question_count: 3, topics: [topic] }]);
    const attempt = fixtureRow(await start(version.id), z.object({ id: z.uuid(), assessment_version_id: z.uuid() }));
    expect(attempt.assessment_version_id).toBe(version.id);
    expect((await student.client.rpc("assessment_author_keys", { p_version_id: version.id })).error?.code).toBe("42501");

    const latest = await publishDiagnosticFixture(owner.client, `${runId}-Revised diagnostic fixture`, topicId, await createDiagnosticDraft());
    expect(await overview()).toMatchObject({ data: [{ id: latest.id, question_count: 3, topics: [topic] }], error: null });
    expect(await other.client.rpc("start_assessment_attempt", { p_version_id: version.id }))
      .toMatchObject({ status: 409, data: null, error: { code: "PT409" } });
    expect(await start(latest.id)).toMatchObject({ data: attempt, error: null });

    await setDiagnosticAvailability(null);
    expect(await overview()).toMatchObject({ data: [], error: null });
    expect(await other.client.rpc("start_assessment_attempt", { p_version_id: latest.id })).toMatchObject(blocked);
    expect(await start(version.id)).toMatchObject({ data: attempt, error: null });
    expect(await student.client.rpc("diagnostic_topics", { p_version_id: version.id }))
      .toMatchObject({ data: [topic], error: null });
    expect((await other.client.rpc("diagnostic_topics", { p_version_id: version.id })).error?.code).toBe("42501");

    await setDiagnosticAvailability(latest.id);
    expect(await overview()).toMatchObject({ data: [{ id: latest.id }], error: null });
    await publishIncompleteDiagnostic();
    expect(await overview()).toMatchObject({ data: [], error: null });
    expect(await other.client.rpc("start_assessment_attempt", { p_version_id: latest.id })).toMatchObject(blocked);
    expect(await start(version.id)).toMatchObject({ data: attempt, error: null });
  });
}, 120_000);

test("FR-DIAG-02/03 restores retained diagnostic evidence after an interrupted fixture and a repeat run", async () => {
  const before = await readSharedDiagnosticSnapshot();
  const interrupted = new Error("Deliberate failure after diagnostic attempt start");
  async function startFixtureAttempt(fail: boolean): Promise<void> {
    await withCourseAuthoringFixtures(async ({
      runId, owner, createAccount, createTopic, commissionDiagnostic, createDiagnosticDraft, setDiagnosticAvailability,
    }) => {
      const student = await createAccount("interrupted-diagnostic-student", "student");
      await commissionDiagnostic();
      const version = await publishDiagnosticFixture(
        owner.client, `${runId}-Interrupted diagnostic`, await createTopic(), await createDiagnosticDraft(),
      );
      await setDiagnosticAvailability(version.id);
      const attempt = await student.client.rpc("start_assessment_attempt", { p_version_id: version.id });
      expect(attempt).toMatchObject({ error: null, data: { assessment_version_id: version.id } });
      if (fail) throw interrupted;
    });
  }

  await expect(startFixtureAttempt(true)).rejects.toBe(interrupted);
  expect(await readSharedDiagnosticSnapshot()).toEqual(before);
  await startFixtureAttempt(false);
  expect(await readSharedDiagnosticSnapshot()).toEqual(before);
}, 180_000);
