import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ChecklistItem } from "../checklist";

describe("FR-LEARN-05 completion checklist item", () => {
  test("links a completed requirement and labels it Complete", () => {
    const html = renderToStaticMarkup(<ChecklistItem title="Arrays" href="/student/courses/c/learn?lesson=l" complete />);
    expect(html).toMatch(/<a [^>]*href="\/student\/courses\/c\/learn\?lesson=l"/);
    expect(html).toContain(">Arrays</a>");
    expect(html).toContain(">Complete<");
    expect(html).not.toContain("To do");
  });

  test("uses the supplied completion label and marks unmet requirements To do", () => {
    expect(renderToStaticMarkup(<ChecklistItem title="Quiz" complete completeLabel="Passed" />)).toContain(">Passed<");
    const pending = renderToStaticMarkup(<ChecklistItem title="Unavailable prerequisite course" complete={false} />);
    expect(pending).toContain(">To do<");
    expect(pending).not.toContain("<a ");
  });
});
