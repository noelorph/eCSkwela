import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LessonOutline } from "../lesson-outline";

const lessons = [
  { id: "a", title: "Arrays", confirmed: true },
  { id: "b", title: "Linked lists", confirmed: false },
  { id: "c", title: null, confirmed: false },
];

describe("FR-LEARN-01 lesson outline", () => {
  const html = renderToStaticMarkup(<LessonOutline lessons={lessons} currentId="b" path="/student/courses/x" />);

  test("is a navigation landmark that marks only the open lesson as current", () => {
    expect(html).toMatch(/^<nav [^>]*aria-label="Lesson outline"/);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<a aria-current="page" href="\/student\/courses\/x\/learn\?lesson=b">/);
  });

  test("hides the position markers so each link is named by its lesson title", () => {
    expect(html).toMatch(/<span[^>]*aria-hidden="true">02<\/span>Linked lists<\/a>/);
  });

  test("announces completed lessons and falls back to a generic title", () => {
    expect(html).toMatch(/Arrays<span class="sr-only"> Complete<\/span><\/a>/);
    expect(html).toContain("Untitled lesson</a>");
  });
});
