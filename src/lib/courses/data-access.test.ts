import { expect, test, vi } from "vitest";
import { readAllCourseData } from "./data-access";

vi.mock("server-only", () => ({}));
vi.mock("@/src/lib/access/require-current-access", () => ({ readCurrentAccess: vi.fn() }));

test("FR-COURSE-06 and FR-ASSESS-01 authoring reads all records when the API caps each page", async () => {
  const saved = Array.from({ length: 1_005 }, (_, index) => ({ id: index }));
  const readPage = vi.fn(async (first: number, last: number) => ({
    data: saved.slice(first, Math.min(last + 1, first + 400)),
    count: saved.length,
    error: null,
  }));

  await expect(readAllCourseData(readPage)).resolves.toEqual(saved);
  expect(readPage.mock.calls.map(([first]) => first)).toEqual([0, 400, 800]);
});

test("FR-COURSE-06 fails to load a draft when the API cannot return its full snapshot", async () => {
  const readPage = vi.fn()
    .mockResolvedValueOnce({ data: [{ id: 1 }], count: 2, error: null })
    .mockResolvedValueOnce({ data: [], count: 2, error: null });

  await expect(readAllCourseData(readPage)).rejects.toThrow("The complete course information could not be loaded.");
});
