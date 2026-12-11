import { readdirSync } from "node:fs";
import { sep } from "node:path";
import { expect, test } from "vitest";
import { PATHS } from "../paths";

type PagePath = string | ((id: string) => string);

test("NFR-MAINT-02 the URL registry matches the App Router pages", () => {
  const id = "e21280dd-1234-4567-8abc-123456789abc";
  const appDirectory = new URL("../../app/", import.meta.url);
  const actualPages = readdirSync(appDirectory, { encoding: "utf8", recursive: true })
    .map((file) => file.split(sep))
    .filter((segments) => segments.at(-1) === "page.tsx")
    .map((segments) => `/${segments.slice(0, -1)
      .filter((segment) => !segment.startsWith("("))
      .map((segment) => segment.startsWith("[") ? id : segment)
      .join("/")}`);
  const registeredPages = Object.values(PATHS).flatMap((group) => typeof group === "string"
    ? [group]
    : Object.values<PagePath>(group).map((path) => typeof path === "function" ? path(id) : path));

  expect(registeredPages.sort()).toEqual(actualPages.sort());
});

test("NFR-MAINT-02 an attempt URL uses the canonical lowercase UUID", () => {
  expect(PATHS.STUDENT.ATTEMPT("e21280DD-1234-4567-8AbC-123456789ABC"))
    .toBe("/student/attempts/e21280dd-1234-4567-8abc-123456789abc");
});

test("NFR-MAINT-02 an attempt ID is encoded as one URL segment", () => {
  expect(PATHS.STUDENT.ATTEMPT("question/one?# 50%")).toBe("/student/attempts/question%2Fone%3F%23%2050%25");
});

test.each([
  ["student course", PATHS.STUDENT.COURSE, "/student/courses/Ref%2FOne%3F%23%2050%25"],
  ["student course learn", PATHS.STUDENT.COURSE_LEARN, "/student/courses/Ref%2FOne%3F%23%2050%25/learn"],
  ["student course progress", PATHS.STUDENT.COURSE_PROGRESS, "/student/courses/Ref%2FOne%3F%23%2050%25/progress"],
  ["professor course", PATHS.PROFESSOR.COURSE, "/professor/courses/Ref%2FOne%3F%23%2050%25"],
  ["professor progress", PATHS.PROFESSOR.PROGRESS, "/professor/progress/Ref%2FOne%3F%23%2050%25"],
  ["admin application", PATHS.ADMIN.APPLICATION, "/admin/applications/Ref%2FOne%3F%23%2050%25"],
] as const)("NFR-MAINT-02 %s preserves ID case and encodes it as one segment", (_name, build, path) => {
  expect(build("Ref/One?# 50%")).toBe(path);
});

test("FR-PATH-01 learning paths use the student workspace and an encoded path ID", () => {
  expect(PATHS.STUDENT.PATHS).toBe("/student/paths");
  expect(PATHS.STUDENT.PATH("a/b")).toBe("/student/paths/a%2Fb");
});
