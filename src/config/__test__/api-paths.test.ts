import { readdirSync } from "node:fs";
import { sep } from "node:path";
import { expect, test } from "vitest";
import { API_PATHS } from "../api-paths";

test("NFR-MAINT-02 the API URL registry matches the App Router handlers", () => {
  const id = "e21280dd-1234-4567-8abc-123456789abc";
  const apiDirectory = new URL("../../app/api/", import.meta.url);
  const actualRoutes = readdirSync(apiDirectory, { encoding: "utf8", recursive: true })
    .map((file) => file.split(sep))
    .filter((segments) => segments.at(-1) === "route.ts")
    .map((segments) => `/api/${segments.slice(0, -1)
      .map((segment) => segment.startsWith("[") ? id : segment)
      .join("/")}`);
  const urls = [
    API_PATHS.AUTHORING.JOB(id),
    API_PATHS.AUTHORING.LATEST_JOB(id),
    API_PATHS.RECOMMENDATIONS.JOB(id, id),
    API_PATHS.FILES.DOWNLOAD(id),
    API_PATHS.FILES.MEDIA(id, id),
    API_PATHS.FILES.UPLOAD_DOCUMENT(id),
    API_PATHS.FILES.UPLOAD_MEDIA(id),
  ];

  expect(urls.map((url) => new URL(url, "http://localhost").pathname).sort()).toEqual(actualRoutes.sort());
});

test.each([
  ["job status", API_PATHS.AUTHORING.JOB, "/api/authoring/jobs/Ref%2FOne%3F%23%2050%25"],
  ["file download", API_PATHS.FILES.DOWNLOAD, "/api/files/Ref%2FOne%3F%23%2050%25"],
  ["document upload", API_PATHS.FILES.UPLOAD_DOCUMENT, "/api/files/uploads/Ref%2FOne%3F%23%2050%25"],
  ["media upload", API_PATHS.FILES.UPLOAD_MEDIA, "/api/files/uploads/Ref%2FOne%3F%23%2050%25/media"],
] as const)("NFR-MAINT-02 %s preserves ID case and encodes it as one segment", (_name, build, expected) => {
  expect(build("Ref/One?# 50%")).toBe(expected);
});

test("NFR-MAINT-02 latest job status encodes the draft ID as a query value", () => {
  expect(API_PATHS.AUTHORING.LATEST_JOB("Draft&new=1+ #"))
    .toBe("/api/authoring/jobs?draftId=Draft%26new%3D1%2B+%23");
});

test("NFR-MAINT-02 media delivery encodes the file ID and query values", () => {
  expect(API_PATHS.FILES.MEDIA("Ref/One?# 50%", "Lesson&x=1+ #", "Enrollment/One?"))
    .toBe("/api/files/Ref%2FOne%3F%23%2050%25/media?lessonId=Lesson%26x%3D1%2B+%23&enrollmentId=Enrollment%2FOne%3F");
});

test.each([undefined, ""])("NFR-MAINT-02 media delivery omits an absent enrollment (%s)", (enrollmentId) => {
  expect(API_PATHS.FILES.MEDIA("file", "lesson", enrollmentId)).toBe("/api/files/file/media?lessonId=lesson");
});

test("FR-PATH-03 recommendation status encodes both path and job IDs", () => {
  expect(API_PATHS.RECOMMENDATIONS.JOB("a/b", "job#1")).toBe("/api/recommendations/paths/a%2Fb/jobs/job%231");
});
