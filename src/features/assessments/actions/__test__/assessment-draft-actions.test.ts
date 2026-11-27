import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { deleteAssessmentDraft } from "../delete-assessment-draft";
import { reviewAssessmentDraft } from "../review-assessment-draft";
import { saveAssessmentDraft } from "../save-assessment-draft";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const versionId = "464e4d29-2c2a-46b3-bc2c-c165f0947afa";
const courseVersionId = "3d10fc69-40a8-4d85-8ca3-0deee53bd51f";
const professorId = "dadbfbcc-16c8-47c1-8a91-1ca5c3bcc82d";
const coursePage = ["/(app)/professor/courses/[versionId]", "page"];
const idle = { status: "idle" } as const;
const fetchDatabase = vi.fn<typeof fetch>();
const reviewedDraft = {
  assessment_id: "3f4426e5-5491-4b66-a4c2-83c6ee7dd1d4",
  course_id: "507a9e5a-d15d-4566-8850-f3b83a285d3a",
  course_version_id: courseVersionId,
  created_at: "2026-11-24T00:00:00Z",
  draft_revision: 4,
  id: versionId,
  policy: { version: 1, passing_percentage: 50, attempt_limit: 2, feedback: "immediate" },
  published_at: null,
  published_by: null,
  purpose: "course",
  required_for_completion: true,
  reviewed_at: "2026-11-24T01:00:00Z",
  reviewed_by: professorId,
  reviewed_revision: 4,
  title: "Draft assessment",
  updated_at: "2026-11-24T01:00:00Z",
  version_number: 1,
} satisfies Database["public"]["Functions"]["review_assessment_draft"]["Returns"];

function versionForm(): FormData {
  const form = new FormData();
  form.set("version_id", versionId);
  form.set("course_version_id", courseVersionId);
  form.set("draft_revision", "4");
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  const client = createClient<Database>("https://database.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchDatabase },
  });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted",
    access: { client, userId: professorId, email: undefined, role: "professor" },
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => { vi.restoreAllMocks(); });

test("FR-ASSESS-04 sends the exact passing percentage to the save RPC", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([{ id: versionId }]));
  fetchDatabase.mockResolvedValueOnce(Response.json([{
    ...reviewedDraft, draft_revision: 5, reviewed_at: null, reviewed_by: null, reviewed_revision: null,
  }]));
  const form = versionForm();
  form.set("title", " Draft assessment ");
  form.set("passing_percentage", "50.00000000000000000001");
  form.set("attempt_limit", "2");
  form.set("feedback", "immediate");
  form.set("assessment_required", "true");

  expect(await saveAssessmentDraft(idle, form)).toMatchObject({ status: "success" });

  const [lookup, write] = fetchDatabase.mock.calls;
  const lookupUrl = new URL(String(lookup?.[0]));
  expect(lookupUrl.pathname).toBe("/rest/v1/assessment_versions");
  expect(Object.fromEntries(lookupUrl.searchParams)).toEqual({
    select: "id", id: `eq.${versionId}`, course_version_id: `eq.${courseVersionId}`, purpose: "eq.course",
  });
  expect(new URL(String(write?.[0])).pathname).toBe("/rest/v1/rpc/save_assessment_draft");
  expect(write?.[1]).toMatchObject({ method: "POST" });
  const body = String(write?.[1]?.body);
  expect(body).toMatch(/"passing_percentage":50\.00000000000000000001(?=[,}])/);
  expect(JSON.parse(body)).toMatchObject({
    p_version_id: versionId, p_expected_revision: 4,
    p_changes: { title: "Draft assessment", required_for_completion: true, policy: { attempt_limit: 2 } },
  });
  expect(vi.mocked(revalidatePath).mock.calls).toEqual([["/professor"], coursePage]);
});

test.each([
  ["review", reviewAssessmentDraft, [reviewedDraft], [coursePage]],
  ["delete", deleteAssessmentDraft, versionId, [["/professor"], coursePage]],
] as const)("FR-ASSESS-01 sends the current revision to the %s RPC", async (operation, action, response, paths) => {
  fetchDatabase.mockResolvedValueOnce(Response.json([{ id: versionId }]));
  fetchDatabase.mockResolvedValueOnce(Response.json(response));

  expect(await action(idle, versionForm())).toMatchObject({ status: "success" });

  const write = fetchDatabase.mock.calls[1];
  expect(new URL(String(write?.[0])).pathname).toBe(`/rest/v1/rpc/${operation}_assessment_draft`);
  expect(write?.[1]).toMatchObject({ method: "POST" });
  expect(JSON.parse(String(write?.[1]?.body))).toEqual({ p_version_id: versionId, p_expected_revision: 4 });
  expect(vi.mocked(revalidatePath).mock.calls).toEqual(paths);
});

test("NFR-SEC-01 refuses deletion when the assessment is outside the selected course version", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([]));

  expect(await deleteAssessmentDraft(idle, versionForm())).toMatchObject({ status: "error", code: "PERMISSION_DENIED" });
  expect(fetchDatabase).toHaveBeenCalledTimes(1);
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("NFR-MAINT-03 returns a reload instruction when a newer draft prevents review", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([{ id: versionId }]));
  fetchDatabase.mockResolvedValueOnce(Response.json({
    code: "PT409", message: "The draft has changed", details: null, hint: null,
  }, { status: 409 }));

  expect(await reviewAssessmentDraft(idle, versionForm())).toMatchObject({
    status: "error", code: "STALE_REVISION", message: expect.stringContaining("Reload the latest draft"),
  });
  expect(revalidatePath).not.toHaveBeenCalled();
});
