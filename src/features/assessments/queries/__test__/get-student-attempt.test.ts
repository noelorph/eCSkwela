import { expect, test, vi } from "vitest";
import { readStudentAttempt } from "../get-student-attempt.server";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

test("NFR-SEC-01 denies professors access to student attempts", async () => {
  const from = vi.fn();
  readCurrentAccess.mockResolvedValue({
    status: "granted",
    access: {
      client: { from },
      userId: "cdb59251-12cd-4c1b-8fdb-9c297a131c9b",
      email: undefined,
      role: "professor",
    },
  });

  await expect(readStudentAttempt("e21280dd-1234-4567-8abc-123456789abc")).resolves.toBeNull();
  expect(from).not.toHaveBeenCalled();
});
