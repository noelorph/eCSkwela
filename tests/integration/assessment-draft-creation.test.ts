import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { z } from "zod";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { fixtureRow } from "../support/student-learning-fixtures";

const versionRow = z.object({ id: z.uuid(), course_id: z.uuid(), draft_revision: z.number().int() });
const assessmentRow = versionRow.extend({ assessment_id: z.uuid() });

test("FR-COURSE-01 and NFR-MAINT-03 retry assessment creation without duplicating or resurrecting a draft", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const { client } = owner;
    const other = await createAccount("other-professor", "professor");
    const draft = fixtureRow(await client.rpc("create_course_draft", { p_title: `${runId} retry` }), versionRow);
    const anotherDraft = fixtureRow(await client.rpc("create_course_draft", { p_title: `${runId} another` }), versionRow);
    const args = {
      p_course_version_id: draft.id,
      p_expected_revision: draft.draft_revision,
      p_request_key: randomUUID(),
    };

    const [first, repeat] = (await Promise.all([
      client.rpc("create_assessment_draft", args),
      client.rpc("create_assessment_draft", args),
    ])).map((response) => fixtureRow(response, assessmentRow));
    expect(repeat).toEqual(first);
    expect(await client.from("assessment_versions").select("id, assessment_id").eq("course_version_id", draft.id))
      .toMatchObject({ error: null, data: [{ id: first.id, assessment_id: first.assessment_id }] });
    expect(await client.from("assessments").select("id").eq("course_id", draft.course_id))
      .toMatchObject({ error: null, data: [{ id: first.assessment_id }] });

    expect((await other.client.rpc("create_assessment_draft", args)).error?.code).toBe("42501");
    expect(await client.rpc("create_assessment_draft", {
      ...args, p_course_version_id: anotherDraft.id, p_expected_revision: anotherDraft.draft_revision,
    })).toMatchObject({ status: 409, error: { code: "PT409" } });
    expect(await client.from("assessment_versions").select("id").eq("course_version_id", anotherDraft.id))
      .toMatchObject({ error: null, data: [] });

    const newer = fixtureRow(await client.rpc("save_course_draft", {
      p_version_id: draft.id, p_expected_revision: draft.draft_revision,
      p_changes: { summary: "A newer edit saved after the original response." },
    }), versionRow);
    expect(fixtureRow(await client.rpc("create_assessment_draft", args), assessmentRow)).toEqual(first);
    expect(await client.rpc("create_assessment_draft", {
      ...args, p_expected_revision: newer.draft_revision,
    })).toMatchObject({ status: 409, error: { code: "PT409" } });
    expect(await client.rpc("create_assessment_draft", {
      ...args, p_request_key: randomUUID(),
    })).toMatchObject({ status: 409, error: { code: "PT409" } });

    expect(await client.rpc("delete_assessment_draft", {
      p_version_id: first.id, p_expected_revision: first.draft_revision,
    })).toMatchObject({ error: null, data: first.id });
    expect(await client.rpc("create_assessment_draft", args)).toMatchObject({
      status: 409, error: { code: "PT409", message: "The assessment draft created by this request was deleted" },
    });
    expect(await client.from("assessment_versions").select("id").eq("course_version_id", draft.id))
      .toMatchObject({ error: null, data: [] });
    expect(await client.from("assessments").select("id").eq("course_id", draft.course_id))
      .toMatchObject({ error: null, data: [] });

    const next = fixtureRow(await client.rpc("create_assessment_draft", {
      ...args, p_expected_revision: newer.draft_revision, p_request_key: randomUUID(),
    }), assessmentRow);
    expect(next.id).not.toBe(first.id);
    expect(await client.from("assessment_versions").select("id").eq("course_version_id", draft.id))
      .toMatchObject({ error: null, data: [{ id: next.id }] });
  });
}, 180_000);
