import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow } from "../support/student-learning-fixtures";

const versionRow = z.object({
  id: z.uuid(), course_id: z.uuid(), draft_revision: z.number().int(),
  title: z.string(), format: z.enum(["text", "video"]), version_number: z.number().int(),
});

test("FR-COURSE-01 and NFR-MAINT-03 reuse the original draft for concurrent repeats by the same professor", async () => {
  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const { client } = owner;
    const other = await createAccount("other-professor", "professor");
    const student = await createAccount("student", "student");
    const { origin, publishableKey } = assertHostedTestConfiguration();
    const anonymous = createClient<Database>(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const args = { p_title: `${runId} replay`, p_format: "text", p_request_key: randomUUID() };
    const [first, repeat] = (await Promise.all([
      client.rpc("create_course_draft", args),
      client.rpc("create_course_draft", args),
    ])).map((result) => fixtureRow(result, versionRow));

    expect(first).toMatchObject({ title: args.p_title, format: "text", version_number: 1 });
    expect(repeat.id).toBe(first.id);
    expect(await client.from("courses").select("id").eq("professor_id", owner.id))
      .toMatchObject({ error: null, data: [{ id: first.course_id }] });

    expect(await client.rpc("create_course_draft", { ...args, p_title: "Changed title" }))
      .toMatchObject({ status: 409, error: { code: "PT409" } });
    expect(await client.rpc("create_course_draft", { ...args, p_format: "video" }))
      .toMatchObject({ status: 409, error: { code: "PT409" } });
    expect(await anonymous.rpc("create_course_draft", args)).toMatchObject({ error: { code: "42501" } });
    expect(await student.client.rpc("create_course_draft", args)).toMatchObject({ error: { code: "42501" } });

    const otherDraft = fixtureRow(await other.client.rpc("create_course_draft", args), versionRow);
    expect(otherDraft.course_id).not.toBe(first.course_id);
    expect(await other.client.from("courses").select("id").eq("professor_id", other.id))
      .toMatchObject({ error: null, data: [{ id: otherDraft.course_id }] });

    const updated = fixtureRow(await client.rpc("save_course_draft", {
      p_version_id: first.id, p_expected_revision: first.draft_revision,
      p_changes: { title: `${runId} edited` },
    }), versionRow);
    expect(fixtureRow(await client.rpc("create_course_draft", args), versionRow)).toEqual(updated);
    expect(await client.rpc("delete_course_draft", {
      p_version_id: first.id, p_expected_revision: updated.draft_revision, p_expected_assessment_revisions: {},
    })).toMatchObject({ error: null });
    expect(await client.rpc("create_course_draft", args)).toMatchObject({ status: 409, error: { code: "PT409" } });
    expect(await client.from("courses").select("id").eq("professor_id", owner.id))
      .toMatchObject({ error: null, data: [] });

    const fresh = fixtureRow(await client.rpc("create_course_draft", { ...args, p_request_key: randomUUID() }), versionRow);
    expect(fresh.id).not.toBe(first.id);
    expect(await client.from("courses").select("id").eq("professor_id", owner.id))
      .toMatchObject({ error: null, data: [{ id: fresh.course_id }] });

    const legacyText = fixtureRow(await client.rpc("create_course_draft", { p_title: "" }), versionRow);
    const legacyVideo = fixtureRow(await client.rpc("create_course_draft", { p_title: "", p_format: "video" }), versionRow);
    expect(legacyText.format).toBe("text");
    expect(legacyVideo.format).toBe("video");

    const { data: { session } } = await client.auth.getSession();
    if (!session) throw new Error("Expected a professor session to revoke.");
    const revoked = createClient<Database>(origin, publishableKey, { accessToken: async () => session.access_token });
    expect((await client.auth.signOut({ scope: "local" })).error).toBeNull();
    expect(await revoked.rpc("create_course_draft", args)).toMatchObject({ error: { code: "42501" } });
  });
}, 180_000);
