import { statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { PAGE_PATTERNS } from "../page-patterns";

const pagePatterns = Object.entries(PAGE_PATTERNS).flatMap(([role, pages]) =>
  Object.entries(pages).map(([page, pattern]) => ({ name: `${role}.${page}`, pattern })),
);

test.each(pagePatterns)("NFR-MAINT-02 PAGE_PATTERNS.$name targets an App Router page", ({ name, pattern }) => {
  const pageFile = join("src/app", pattern, "page.tsx");

  expect(
    statSync(pageFile, { throwIfNoEntry: false })?.isFile(),
    `PAGE_PATTERNS.${name} must point to an existing page file: ${pageFile}`,
  ).toBe(true);
});
