import { beforeEach, describe, expect, it, vi } from "vitest";

const { readCurrentAccess, rpc, getClaims } = vi.hoisted(() => ({
  readCurrentAccess: vi.fn(), rpc: vi.fn(), getClaims: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));
vi.mock("@/src/infrastructure/supabase/privileged", () => ({ createPrivilegedClient: () => ({ rpc }) }));

const studentId = "10000000-0000-4000-8000-000000000001";
const sessionId = "10000000-0000-4000-8000-000000000002";
const pathId = "10000000-0000-4000-8000-000000000003";

describe("FR-PATH-04 protected path workspace", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    readCurrentAccess.mockResolvedValue({
      status: "granted", access: { role: "student", userId: studentId, client: { auth: { getClaims } } },
    });
    getClaims.mockResolvedValue({ data: { claims: { sub: studentId, session_id: sessionId } } });
  });

  it("returns only the safe projection when a database response contains additional fields", async () => {
    const { readPathWorkspace } = await import("./path-workspace.server");
    const value = {
      id: pathId, title: "Data Science", accepted: null, latest: null, turns: [],
      diagnosticRequired: true,
      latestJob: { jobId: pathId, status: "failed", message: "The preview timed out.", requestText: "Data Science" },
    };
    rpc.mockResolvedValue({ data: { status: "ready", value: { ...value, snapshot: { source_id: studentId } } } });
    await expect(readPathWorkspace(pathId)).resolves.toEqual({ status: "ready", value });
  });

  it("denies access when verified session claims belong to a different account", async () => {
    const { readPathWorkspaceIndex } = await import("./path-workspace.server");
    getClaims.mockResolvedValue({ data: { claims: { sub: pathId, session_id: sessionId } } });
    await expect(readPathWorkspaceIndex()).resolves.toEqual({ status: "access_denied" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("lists conversations through the verified student's session", async () => {
    const { readPathConversations } = await import("./path-workspace.server");
    const value = [{ id: pathId, title: "Data Science", updatedAt: "2026-12-09T02:00:00Z" }];
    rpc.mockResolvedValue({ data: { status: "ready", value } });
    await expect(readPathConversations()).resolves.toEqual({ status: "ready", value });
    expect(rpc).toHaveBeenCalledWith("list_path_conversations", { p_student_id: studentId, p_session_id: sessionId });
  });

  it("rejects malformed mutation input before accessing storage", async () => {
    const { acceptPathRevision } = await import("./path-workspace.server");
    await expect(acceptPathRevision({ pathId, revisionId: "", expectedAcceptedRevisionId: null }))
      .resolves.toEqual({ status: "invalid" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails closed when storage returns an invalid status", async () => {
    const { readRecommendationJob } = await import("./path-workspace.server");
    rpc.mockResolvedValue({ data: { status: "queued", privateContext: {} } });
    await expect(readRecommendationJob(pathId, sessionId)).resolves.toEqual({ status: "unavailable" });
  });
});
