import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createAssessmentDraft } from "../create-assessment-draft";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const professorId = "dadbfbcc-16c8-47c1-8a91-1ca5c3bcc82d";
const versionId = "3d10fc69-40a8-4d85-8ca3-0deee53bd51f";
const requestKey = "0b1d74a7-8a2f-4dc6-9b2a-240a66e26bd5";
const draftId = "464e4d29-2c2a-46b3-bc2c-c165f0947afa";
const rpc = vi.fn();
const savedDraft = {
  assessment_id: "3f4426e5-5491-4b66-a4c2-83c6ee7dd1d4",
  course_id: "507a9e5a-d15d-4566-8850-f3b83a285d3a",
  course_version_id: versionId,
  created_at: "2026-11-24T00:00:00Z",
  draft_revision: 1,
  id: draftId,
  policy: null,
  published_at: null,
  published_by: null,
  purpose: "course",
  required_for_completion: null,
  reviewed_at: null,
  reviewed_by: null,
  reviewed_revision: null,
  title: null,
  updated_at: "2026-11-24T00:00:00Z",
  version_number: 1,
} satisfies Database["public"]["Functions"]["create_assessment_draft"]["Returns"];

function creationForm(): FormData {
  const form = new FormData();
  form.set("version_id", versionId);
  form.set("draft_revision", "4");
  form.set("request_key", requestKey);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  readCurrentAccess.mockResolvedValue({
    status: "granted",
    access: { client: { rpc }, userId: professorId, email: undefined, role: "professor" },
  });
});

afterEach(() => { vi.restoreAllMocks(); });

describe("FR-ASSESS-01 assessment draft creation", () => {
  test("NFR-MAINT-03 recovers the draft ID on retry after an unconfirmed response", async () => {
    const savedResponse = { data: savedDraft, error: null, count: null, status: 200, statusText: "OK" };
    rpc.mockResolvedValueOnce({ ...savedResponse, data: { ...savedDraft, id: "unverified" } });
    rpc.mockResolvedValueOnce(savedResponse);
    const form = creationForm();

    const first = await createAssessmentDraft({ status: "idle" }, form);

    expect(first).toMatchObject({
      status: "error", code: "UNAVAILABLE", message: expect.stringContaining("Try again to recover the draft."),
    });
    expect(revalidatePath).not.toHaveBeenCalled();

    const recovered = await createAssessmentDraft(first, form);

    expect(recovered).toMatchObject({ status: "success", assessment_id: draftId });
    const expectedRequest = ["create_assessment_draft", {
      p_course_version_id: versionId, p_expected_revision: 4, p_request_key: requestKey,
    }];
    expect(rpc.mock.calls).toEqual([expectedRequest, expectedRequest]);
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ["/professor"], ["/(app)/professor/courses/[versionId]", "page"],
    ]);
  });

  test.each([
    ["version_id", "unverified"],
    ["draft_revision", "0"],
    ["request_key", "unverified"],
  ])("rejects an invalid %s before creating a draft", async (field, value) => {
    const form = creationForm();
    form.set(field, value);

    const result = await createAssessmentDraft({ status: "idle" }, form);

    expect(result).toMatchObject({ status: "error", code: "INVALID_INPUT", field_errors: { [field]: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("asks the professor to reload before creating a draft against a stale revision", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "PT409", message: "The draft has changed", details: null, hint: null },
      count: null, status: 409, statusText: "Conflict",
    });

    const result = await createAssessmentDraft({ status: "idle" }, creationForm());

    expect(result).toMatchObject({
      status: "error", code: "STALE_REVISION", message: expect.stringContaining("Reload before adding another assessment."),
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("NFR-SEC-01 refuses a student's request before creating a draft", async () => {
    readCurrentAccess.mockResolvedValue({
      status: "granted",
      access: { client: { rpc }, userId: "138a8549-e81a-492e-b505-3f9434684b18", email: undefined, role: "student" },
    });

    const result = await createAssessmentDraft({ status: "idle" }, creationForm());

    expect(result).toMatchObject({ status: "error", code: "PERMISSION_DENIED" });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
