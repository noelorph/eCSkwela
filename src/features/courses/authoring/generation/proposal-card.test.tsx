import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { RevisionProposalCard } from "./proposal-card";
import type { RevisionProposal } from "./revision-contract";

const first = "00000000-0000-4000-8000-000000000001";
const second = "00000000-0000-4000-8000-000000000002";
const options = [{ id: first, text: "Only one requirement applies." }, { id: second, text: "Both requirements apply." }];
const proposal: RevisionProposal = {
  id: first,
  target: { kind: "question", assessmentId: first, questionId: second },
  status: "pending",
  before: { prompt: "Which is correct?", options, correct_option_id: first, explanation: "Previous feedback." },
  after: { prompt: "Which requirements apply?", options, correct_option_id: second, explanation: "Both conditions still apply." },
  changedFields: ["prompt", "options", "correct_option_id", "explanation"],
  dependsOn: ["prompt", "options", "correct_option_id", "explanation"],
  draftRevision: 3,
  assessmentRevision: 4,
  references: ["source-1"],
};

describe("FR-COURSE-05 proposal comparisons", () => {
  function render(status: RevisionProposal["status"], applied = false, refreshed = false) {
    return renderToStaticMarkup(<RevisionProposalCard proposal={{ ...proposal, status }} applied={applied}
      disabled={false} refreshed={refreshed} label="Figure 3" onDecide={vi.fn()} />);
  }

  test("compares every affected field and displays answer wording", () => {
    const html = render("pending", false, true);
    for (const text of ["Question prompt", "Answer choices", "Correct answer", "Explanation", "Current draft at preview",
      "Suggested", "Which is correct?", "Which requirements apply?", "Only one requirement applies.",
      "Both requirements apply.", "Previous feedback.", "Both conditions still apply.", "Review this refreshed comparison"]) {
      expect(html).toContain(text);
    }
    expect(html.split("Current draft at preview")).toHaveLength(5);
    expect(html).not.toContain(second);
    expect(html).toContain(">Apply</button>");
    expect(html).toContain(">Dismiss</button>");
  });

  test.each([
    ["pending", "Applied to draft · Unsaved"],
    ["superseded", "Replaced by a later suggestion"],
    ["dismissed", "Dismissed"],
    ["stale", "Stale · The saved draft changed"],
    ["saved", "Saved to draft"],
  ] as const)("shows %s history without decision controls", (status, text) => {
    const html = render(status, status === "pending");
    expect(html).toContain(text);
    expect(html).not.toContain(">Apply</button>");
    expect(html).not.toContain(">Dismiss</button>");
  });
});
