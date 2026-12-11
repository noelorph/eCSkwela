import { beforeEach, expect, test, vi } from "vitest";
import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readSavedCatalogueCards } from "@/src/features/learning/enrollment/queries/list-student-saved-courses.server";
import { readCatalogueCards } from "../queries/list-student-courses.server";
import { loadCatalogueView } from "./load-catalogue-view";

vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({
  readCurrentAccess: vi.fn(),
}));
vi.mock("@/src/features/learning/enrollment/queries/list-student-saved-courses.server", () => ({
  readSavedCatalogueCards: vi.fn(),
}));
vi.mock("../queries/list-student-courses.server", () => ({
  readCatalogueCards: vi.fn(),
}));

const getClaims = vi.fn();
const client = { auth: { getClaims } } as unknown as CurrentAccess["client"];
const card = {
  id: "course",
  version_id: "published-version",
  version_number: 1,
  title: "Data structures",
  summary: null,
  saved: true,
  enrolled: false,
};

beforeEach(() => {
  vi.resetAllMocks();
  getClaims.mockResolvedValue({ data: { claims: { sub: "student", session_id: "session" } }, error: null });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted", access: { client, userId: "student", role: "student", email: undefined },
  });
  vi.mocked(readSavedCatalogueCards).mockResolvedValue([card]);
  vi.mocked(readCatalogueCards).mockResolvedValue([card]);
});

test("FR-LEARN-02 loads only Saved on entry and uses the small projection on an unchanged revisit", async () => {
  const first = await loadCatalogueView({ view: "saved" });
  if (first.status !== "loaded") throw new Error("Expected first-visit course cards");
  expect(first.cards).toEqual([card]);
  expect(readSavedCatalogueCards).toHaveBeenNthCalledWith(1, client, "student", false);

  expect(await loadCatalogueView({ view: "saved", revision: first.revision })).toEqual({ status: "unchanged" });
  expect(readSavedCatalogueCards).toHaveBeenNthCalledWith(2, client, "student", true);
  expect(readSavedCatalogueCards).toHaveBeenCalledTimes(2);
  expect(readCatalogueCards).not.toHaveBeenCalled();
  expect(readCurrentAccess).toHaveBeenCalledTimes(2);
});

test("FR-LEARN-01 distinguishes enrolled and all courses", async () => {
  await loadCatalogueView({ view: "enrolled" });
  await loadCatalogueView({ view: "all" });
  expect(readCatalogueCards).toHaveBeenNthCalledWith(1, client, "student", true, false);
  expect(readCatalogueCards).toHaveBeenNthCalledWith(2, client, "student", false, false);
  expect(readSavedCatalogueCards).not.toHaveBeenCalled();
});

test("FR-LEARN-02 refreshes a stale card after unpublishing", async () => {
  const first = await loadCatalogueView({ view: "saved" });
  if (first.status !== "loaded") throw new Error("Expected first-visit course cards");
  vi.mocked(readSavedCatalogueCards).mockResolvedValue([{ id: card.id, unavailable: true }]);

  const next = await loadCatalogueView({ view: "saved", revision: first.revision });
  expect(next).toMatchObject({ status: "loaded", cards: [{ id: card.id, unavailable: true }] });
  expect(readSavedCatalogueCards).toHaveBeenLastCalledWith(client, "student", false);
});

test("NFR-SEC-01 rejects cache reuse when access is revoked or the session changes", async () => {
  const first = await loadCatalogueView({ view: "saved" });
  if (first.status !== "loaded") throw new Error("Expected first-visit course cards");

  vi.mocked(readCurrentAccess).mockResolvedValueOnce({ status: "denied" });
  expect(await loadCatalogueView({ view: "saved", revision: first.revision })).toMatchObject({ status: "redirect" });
  expect(readSavedCatalogueCards).toHaveBeenCalledTimes(1);

  getClaims.mockResolvedValue({ data: { claims: { sub: "student", session_id: "new-session" } }, error: null });
  const next = await loadCatalogueView({ view: "saved", revision: first.revision });
  expect(next).toMatchObject({ status: "loaded", cards: [card] });
  if (next.status !== "loaded") throw new Error("Expected fresh course cards");
  expect(next.scope).not.toBe(first.scope);
});
