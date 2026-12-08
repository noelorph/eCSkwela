import { beforeEach, expect, test, vi } from "vitest";
import { savePersonalisationEntry } from "../save-personalisation-entry.server";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const id = "00000000-0000-4000-8000-000000000001";
const owner = "00000000-0000-4000-8000-000000000002";
const topic = "00000000-0000-4000-8000-000000000003";
const revision = "2026-12-08T04:07:06.123456+00:00";
const entry = { kind: "interest", mode: "add", id, text: "Programming language design", topic_id: "" };

beforeEach(() => readCurrentAccess.mockReset());

test("FR-PROFILE-01 rejects a whitespace-only entry", async () => {
  await expect(savePersonalisationEntry({ ...entry, text: "   " })).resolves.toMatchObject({
    status: "invalid", field: "text",
  });
  expect(readCurrentAccess).not.toHaveBeenCalled();
});

test("NFR-SEC-01 refuses a nonstudent before querying profile entries", async () => {
  const from = vi.fn();
  readCurrentAccess.mockResolvedValue({ status: "granted", access: { role: "professor", userId: owner, client: { from } } });
  await expect(savePersonalisationEntry(entry)).resolves.toMatchObject({ status: "denied" });
  expect(from).not.toHaveBeenCalled();
});

test("FR-PROFILE-01 saves an unmatched interest with its supplied retry ID", async () => {
  const single = vi.fn().mockResolvedValue({ data: { id, updated_at: revision }, error: null });
  const insert = vi.fn().mockReturnValue({ select: () => ({ single }) });
  const from = vi.fn().mockReturnValue({ insert });
  readCurrentAccess.mockResolvedValue({ status: "granted", access: { role: "student", userId: owner, client: { from } } });

  await expect(savePersonalisationEntry({ ...entry, text: "  Programming language design  " })).resolves.toEqual({ status: "saved" });
  expect(from).toHaveBeenCalledWith("student_interests");
  expect(insert).toHaveBeenCalledWith({ id, text: "Programming language design", topic_id: null });
});

test.each([
  ["Programming language design", "saved"],
  ["A concurrent edit", "conflict"],
])("FR-PROFILE-01 reconciles a repeated add against the owned row (%s)", async (storedText, expectedStatus) => {
  const single = vi.fn().mockResolvedValue({ data: null, error: { code: "23505" }, status: 409 });
  const query = {
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { text: storedText, topic_id: topic }, error: null }),
  };
  const from = vi.fn().mockReturnValue({
    insert: () => ({ select: () => ({ single }) }),
    select: () => query,
  });
  readCurrentAccess.mockResolvedValue({ status: "granted", access: { role: "student", userId: owner, client: { from } } });

  await expect(savePersonalisationEntry({ ...entry, kind: "claimed_skill", topic_id: topic }))
    .resolves.toMatchObject({ status: expectedStatus });
  expect(from).toHaveBeenCalledWith("student_claimed_skills");
  expect(query.eq.mock.calls).toEqual([["id", id], ["student_id", owner]]);
});

test.each(["edit", "remove"])("FR-PROFILE-01 reports a stale %s without overwriting current work", async (mode) => {
  const query = {
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
  const from = vi.fn().mockReturnValue({ update: () => query, delete: () => query });
  readCurrentAccess.mockResolvedValue({ status: "granted", access: { role: "student", userId: owner, client: { from } } });

  await expect(savePersonalisationEntry({ ...entry, mode, updated_at: revision })).resolves.toMatchObject({ status: "conflict" });
  expect(query.eq.mock.calls).toEqual([["id", id], ["student_id", owner], ["updated_at", revision]]);
});
