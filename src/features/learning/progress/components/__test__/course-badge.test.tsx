import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CourseBadge } from "../course-badge";

describe("FR-LEARN-06 course badge card", () => {
  test("names the course, the badge kind and the machine-readable completion time", () => {
    const html = renderToStaticMarkup(
      <CourseBadge badge={{ title: "Data Structures", completed_at: "2026-11-20T04:00:00.000Z" }} />,
    );
    expect(html).toMatch(/^<article/);
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).toMatch(/<h3[^>]*>Data Structures<\/h3>/);
    expect(html).toContain("Course completion badge");
    expect(html).toContain('<time dateTime="2026-11-20T04:00:00.000Z">');
  });
});
