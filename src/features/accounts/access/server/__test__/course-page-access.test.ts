import { expect, test, vi } from "vitest";
import { canRenderCoursePage } from "../course-page-access.server";

const { readCurrentAccess, redirect } = vi.hoisted(() => ({
  readCurrentAccess: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(path); }),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../queries/read-current-access.server", () => ({ readCurrentAccess }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/server", () => ({ connection: async () => {} }));

test.each(["student", "professor"] as const)("NFR-SEC-01 the %s course page guard keeps a provider failure on the current page", async (role) => {
  readCurrentAccess.mockResolvedValue({ status: "denied", reason: "provider-unavailable" });
  await expect(canRenderCoursePage(role)).resolves.toBe(false);
});

test("NFR-SEC-01 the course page guard still redirects a denied request", async () => {
  readCurrentAccess.mockResolvedValue({ status: "denied" });
  await expect(canRenderCoursePage("student")).rejects.toThrow("/restricted");
});
