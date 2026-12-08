import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { PersonalisationEditor } from "./personalisation-editor";

vi.mock("../actions/save-personalisation", () => ({ savePersonalisation: vi.fn() }));

test("FR-PROFILE-01 offers separate add actions when both profile lists are empty", () => {
  const html = renderToStaticMarkup(<PersonalisationEditor interests={[]} claimedSkills={[]} topics={[]} />);
  expect(html).toContain("No interests saved.");
  expect(html).toContain("No self-reported skills saved.");
  expect(html).toMatch(/<button[^>]*>Add interest<\/button>/);
  expect(html).toMatch(/<button[^>]*>Add self-reported skill<\/button>/);
});

test("FR-PROFILE-02 presents unmatched text and a linked skill as separate records", () => {
  const html = renderToStaticMarkup(<PersonalisationEditor
    interests={[{ id: "interest", text: "Designing tiny programming languages", topic_id: null, updated_at: "revision" }]}
    claimedSkills={[{ id: "claim", text: "Writing a basic parser", topic_id: "topic", updated_at: "revision" }]}
    topics={[{ id: "topic", name: "Language foundations" }]} />);
  expect(html).toContain("Designing tiny programming languages");
  expect(html).toContain("Writing a basic parser");
  expect(html).toContain("Language foundations");
  expect(html).toContain("Edit self-reported skill: Writing a basic parser");
});
