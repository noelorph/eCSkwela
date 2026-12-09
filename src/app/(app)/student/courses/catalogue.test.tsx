import { renderToReadableStream } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { loadCatalogueView } from "@/src/features/courses/catalogue/actions/load-catalogue-view";
import Page from "./page";

vi.mock("next/navigation", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/navigation")>(),
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/src/features/courses/catalogue/actions/load-catalogue-view", () => ({
  loadCatalogueView: vi.fn(),
}));
vi.mock("@/src/features/learning/enrollment/actions/set-course-bookmark", () => ({
  setCourseBookmark: vi.fn(),
}));

test.each([
  [undefined, "Enrolled"],
  ["all", "All courses"],
  ["saved", "Saved"],
] as const)("FR-LEARN-01/02 the %s shell selects %s without fetching cards", async (view, selected) => {
  const stream = await renderToReadableStream(
    <Page params={Promise.resolve({})} searchParams={Promise.resolve({ view })} />,
  );
  await stream.allReady;
  const html = await new Response(stream).text();
  const tabs = html.match(/<nav aria-label="Course catalogue"[^>]*>(.*?)<\/nav>/)?.[1] ?? "";

  expect(Array.from(tabs.matchAll(/<a\b[^>]*>([^<]+)<\/a>/g), ([, label]) => label))
    .toEqual(["Enrolled", "All courses", "Saved"]);
  expect(tabs.match(/<a\b[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/)?.[1]).toBe(selected);
  expect(html).not.toContain("Loading courses");
  expect(loadCatalogueView).not.toHaveBeenCalled();
});
