import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { LessonOutline } from "../lesson-editor";

test("FR-COURSE-07 keeps lessons referenced by assessment questions from being removed", () => {
  const lessonId = "00000000-0000-4000-8000-000000000001";
  const html = renderToStaticMarkup(
    <LessonOutline
      lessons={[
        { id: lessonId, title: "Binary search", body_markdown: "Split the search space.", required_for_completion: true },
        { id: "00000000-0000-4000-8000-000000000002", title: "Linear search", body_markdown: null, required_for_completion: false },
      ]}
      selectedId={lessonId}
      blockers={[{
        lessonId,
        assessmentId: "00000000-0000-4000-8000-000000000003",
        questionId: "00000000-0000-4000-8000-000000000004",
        label: "What is the cost of binary search?",
      }]}
      onSelect={() => {}}
      onAdd={() => {}}
      onMove={() => {}}
      onRemove={() => {}}
      onOpenQuestion={() => {}}
    />,
  );

  const removeReferencedLesson = html.match(/<button[^>]*aria-label="Remove lesson: Binary search"[^>]*>/)?.[0];
  const removeUnreferencedLesson = html.match(/<button[^>]*aria-label="Remove lesson: Linear search"[^>]*>/)?.[0];
  expect(removeReferencedLesson).toContain('disabled=""');
  expect(removeUnreferencedLesson).toBeDefined();
  expect(removeUnreferencedLesson).not.toContain('disabled=""');
  expect(html).toMatch(/<button[^>]*>What is the cost of binary search\?<\/button>/);
});
