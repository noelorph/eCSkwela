import { beforeEach, expect, test, vi } from "vitest";
import { evidenceSnapshotFixture } from "@/tests/fixtures/recommendations/evidence-snapshot";
import { prepareRecommendationEvidence } from "./prepare-recommendation-evidence.server";

const { readCurrentAccess, createPrivilegedClient, getClaims, rpc } = vi.hoisted(() => ({
  readCurrentAccess: vi.fn(),
  createPrivilegedClient: vi.fn(),
  getClaims: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));
vi.mock("@/src/infrastructure/supabase/privileged", () => ({ createPrivilegedClient }));

const studentId = "00000000-0000-4000-8000-000000000013";
const sessionId = "00000000-0000-4000-8000-000000000014";
const ready = { status: "ready", snapshot: evidenceSnapshotFixture };

beforeEach(() => {
  vi.resetAllMocks();
  readCurrentAccess.mockResolvedValue({
    status: "granted", access: { role: "student", userId: studentId, client: { auth: { getClaims } } },
  });
  getClaims.mockResolvedValue({ data: { claims: { sub: studentId, session_id: sessionId } }, error: null });
  createPrivilegedClient.mockReturnValue({ rpc });
  rpc.mockResolvedValue({ data: ready, error: null });
});

test("FR-PROFILE-02 preserves zero, missing topic results, and completions after a failure", async () => {
  await expect(prepareRecommendationEvidence()).resolves.toEqual(ready);
  expect(rpc).toHaveBeenCalledWith("read_recommendation_evidence", {
    p_student_id: studentId,
    p_session_id: sessionId,
  });
});

test.each([
  { status: "denied" },
  { status: "granted", access: { role: "professor" } },
])("NFR-SEC-01 refuses unapproved access or a different role before the privileged read", async (access) => {
  readCurrentAccess.mockResolvedValue(access);
  await expect(prepareRecommendationEvidence()).resolves.toEqual({ status: "access_denied" });
  expect(createPrivilegedClient).not.toHaveBeenCalled();
});

test("NFR-SEC-01 requires the verified session subject to match the current student", async () => {
  getClaims.mockResolvedValue({ data: { claims: { sub: sessionId, session_id: sessionId } }, error: null });
  await expect(prepareRecommendationEvidence()).resolves.toEqual({ status: "sign-in-required", reason: "expired" });
  expect(createPrivilegedClient).not.toHaveBeenCalled();
});

test.each(["diagnostic_required", "access_denied", "session_expired"])(
  "FR-DIAG-01 and NFR-SEC-01 map the database outcome %s",
  async (status) => {
    rpc.mockResolvedValue({ data: { status }, error: null });
    await expect(prepareRecommendationEvidence()).resolves.toEqual(
      status === "session_expired" ? { status: "sign-in-required", reason: "unavailable" } : { status },
    );
  },
);

test.each([
  { ...evidenceSnapshotFixture, version: 2 },
  { ...evidenceSnapshotFixture, entries: evidenceSnapshotFixture.entries.slice(0, 2) },
  { ...evidenceSnapshotFixture, entries: [...evidenceSnapshotFixture.entries].reverse() },
  { ...evidenceSnapshotFixture, entries: [...evidenceSnapshotFixture.entries].reverse().map((entry, index) =>
    ({ ...entry, ref: `e${index + 1}` })) },
  { ...evidenceSnapshotFixture, entries: evidenceSnapshotFixture.entries.map((entry) => ({ ...entry, answer_key: "protected" })) },
  { ...evidenceSnapshotFixture, entries: evidenceSnapshotFixture.entries.map((entry) =>
    entry.kind === "diagnostic" ? { ...entry, correct_count: 3 } : entry) },
])("FR-PROFILE-02 and NFR-SEC-04 reject a malformed or overbroad snapshot (%#)", async (snapshot) => {
  rpc.mockResolvedValue({ data: { status: "ready", snapshot }, error: null });
  await expect(prepareRecommendationEvidence()).resolves.toEqual({ status: "unavailable" });
});

test("FR-PROFILE-02 keeps the stored wording in the value handed to #19", async () => {
  const snapshot = {
    ...evidenceSnapshotFixture,
    entries: evidenceSnapshotFixture.entries.map((entry) =>
      entry.kind === "interest" ? { ...entry, text: "\u00a0Keep my wording" } : entry),
  };
  rpc.mockResolvedValue({ data: { status: "ready", snapshot }, error: null });
  await expect(prepareRecommendationEvidence()).resolves.toEqual({ status: "ready", snapshot });
});

test("NFR-MAINT-03 returns a recoverable outcome when the evidence read fails", async () => {
  rpc.mockRejectedValue(new Error("internal connection detail"));
  await expect(prepareRecommendationEvidence()).resolves.toEqual({ status: "unavailable" });
});
