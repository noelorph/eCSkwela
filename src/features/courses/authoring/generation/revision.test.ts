import { describe, expect, test } from "vitest";
import { FIGURE_EXPLANATION } from "../../../../../tests/support/course-generation-fixtures";
import type { RevisionQuestionFields, RevisionSource, RevisionWorkingTarget } from "./revision-contract";
import { simulatedSourceLocation } from "./mock";
import { refreshRevisionProposal, revisionDependenciesMatch, revisionProposalMatchesSource, simulateRevisionReply } from "./revision-mock";
import { projectRevisionSource } from "./revision-source";
import { resolveRevisionTarget, revisionLabelOverrides } from "./revision-target";

const ids = Array.from({ length: 10 }, (_, index) => `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`);
const [lessonId, assessmentId, questionId, alternateId, segment, addition, runId, file, job, missing] = ids;
const figure = { kind: "question", assessmentId, questionId } as const;
const lesson = { kind: "lesson", lessonId } as const;
const alternate = { kind: "question", assessmentId, questionId: alternateId } as const;
const candidates = [
  { target: figure, label: "Which statement reflects Figure 3?", position: 1, type: "multiple_choice" },
  { target: lesson, label: "Figure 3", position: 1, type: null },
  { target: alternate, label: "True or false, according to Figure 3?", position: 2, type: "true_false" },
] as const;
const fixtureReview = {
  id: runId, job_id: job, source_file_id: file, original_filename: "Source.pdf", media_type: "application/pdf",
  extractor_version: "fixture", outcome: "succeeded", warnings: [], started_at: "2026-12-01T00:00:00Z",
  finished_at: "2026-12-01T00:00:01Z", review_revision: 3, confirmed_revision: 3, confirmed_by: job,
  confirmed_at: "2026-12-01T00:00:02Z", corrected_text: { [segment]: "Professor correction" },
  segments: [
    { id: missing, position: 4, page_number: 4, slide_number: null, method: "unreadable", text: "", warnings: [] },
    { id: segment, position: 3, page_number: 3, slide_number: null, method: "ocr", text: "Earlier extraction", warnings: [] },
  ],
  additions: [{ id: addition, segment_id: segment, figure_label: "Figure 3", text: FIGURE_EXPLANATION }],
};
const reference = `${segment}/${addition}`;
const source: RevisionSource = {
  filename: "Source.pdf", originalFileId: null, reviewRevision: 3,
  passages: [{ reference, position: 3, page_number: 3, slide_number: null, text: FIGURE_EXPLANATION,
    method: "professor", figure_label: "Figure 3", corrected: false }],
};
const questionFields: RevisionQuestionFields = {
  prompt: "Which statement reflects Figure 3?",
  options: [{ id: segment, text: FIGURE_EXPLANATION }, { id: addition, text: "Both scholarships are required." }],
  correct_option_id: segment,
  explanation: FIGURE_EXPLANATION,
};
const working: RevisionWorkingTarget = { target: figure, fields: questionFields, draftRevision: 4, assessmentRevision: 2 };

describe("FR-COURSE-05 revision context", () => {
  test("projects exact historical citations, source order, a correction, a figure addition and unavailable references", () => {
    const citations = { runId, reviewRevision: 3, originalFileId: file,
      references: [missing, reference, segment], review: fixtureReview };
    const result = projectRevisionSource(citations);
    expect(result).toMatchObject({
      filename: "Source.pdf", originalFileId: file, reviewRevision: 3,
      passages: [
        { reference: segment, text: "Professor correction", corrected: true, page_number: 3, method: "ocr" },
        { reference, text: FIGURE_EXPLANATION, figure_label: "Figure 3", method: "professor", page_number: 3 },
        { reference: missing, text: null, method: "unavailable", page_number: 4 },
      ],
    });
    expect(projectRevisionSource({ ...citations, reviewRevision: 4 }).passages.map(({ text }) => text))
      .toEqual([null, null, null]);
  });

  test("uses full current titles and prompts, selected focus, and asks about ambiguous or multiple targets", () => {
    expect(resolveRevisionTarget("Why is the Figure 3 question correct?", candidates)).toBeNull();
    expect(resolveRevisionTarget("Why is the Figure 3 question correct?", candidates, figure)).toEqual(figure);
    expect(resolveRevisionTarget("Shorten the explanation for question 2", candidates, figure)).toEqual(alternate);
    expect(resolveRevisionTarget("Revise the Eligibility decision lesson", candidates, figure,
      [{ target: lesson, label: "Eligibility decision" }])).toEqual(lesson);
    expect(resolveRevisionTarget("Revise both questions", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten question 1 and 2", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten questions 1–2", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten question #1 and #2", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten question 1 & 2", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten the explanation for question #1 or #2", candidates, alternate)).toBeNull();
    expect(resolveRevisionTarget("Shorten the explanations for questions #1/#2", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten questions #1 or question no. 2", candidates, figure)).toBeNull();
    expect(resolveRevisionTarget("Shorten questions #1, or question no. 2", candidates, alternate)).toBeNull();
    expect(resolveRevisionTarget("Shorten question no. 2", candidates, figure)).toEqual(alternate);
    expect(resolveRevisionTarget("Revise question 999", candidates, figure)).toBeNull();
  });

  test("refreshes a choice revision while preserving the professor's edits to a separate choice", () => {
    const reply = simulateRevisionReply('Replace option "Both scholarships are required." with "No requirements apply."', working, source, null);
    if (reply.kind !== "proposal") throw new Error(reply.text);
    const options = [{ ...questionFields.options[0],
      text: "Either scholarship satisfies that branch. Higher-learning arrangements and the other requirements still apply." }, questionFields.options[1]];
    expect(refreshRevisionProposal({ ...working, fields: { ...questionFields, options } }, reply.proposal, source)).toMatchObject({
      changedFields: ["options"], after: { options: [options[0], { id: addition, text: "No requirements apply." }] },
    });
  });

  test("sends only matching local title overrides even if many labels are available", () => {
    const localLabel = { target: lesson, label: "Local eligibility title" };
    const otherLabels = Array.from({ length: 252 }, (_, index) => ({ target: figure, label: `Topic ${index}` }));
    expect(revisionLabelOverrides("Revise the Local eligibility title lesson", [...otherLabels, localLabel])).toEqual([localLabel]);
    expect(revisionLabelOverrides("Shorten the explanation", [...otherLabels, localLabel])).toEqual([]);
  });

  test("binds a prompt preview to its answer and rejects an invented citation location", () => {
    const valid = simulateRevisionReply('Change the prompt to "Which statement matches the confirmed source at page 3, Figure 3?"',
      working, source, null);
    if (valid.kind !== "proposal") throw new Error(valid.text);
    const wrongAnswer = { ...questionFields, correct_option_id: addition };
    expect(revisionDependenciesMatch(valid.proposal, wrongAnswer)).toBe(false);
    expect(revisionProposalMatchesSource(valid.proposal, wrongAnswer, source)).toBe(false);
    expect(simulateRevisionReply('Change the prompt to "Which statement matches the confirmed source at page 99, Figure 3?"',
      working, source, null).kind).toBe("conflict");
  });

  test("keeps a question's answer and explanation bound to the passage named in the prompt", () => {
    const extended = { ...source, passages: [...source.passages, {
      reference: missing, position: 4, page_number: 4, slide_number: null, text: "Document submission opens on Monday.",
      method: "native" as const, corrected: false,
    }] };
    expect(simulateRevisionReply("Shorten the explanation", working, extended, null).kind).toBe("proposal");
    expect(simulateRevisionReply('Change the prompt to "Which statement matches the confirmed source at page 4?"',
      working, extended, null).kind).toBe("conflict");
    const trueFalse = { ...questionFields, prompt: `True or false, according to page 3? ${FIGURE_EXPLANATION}`,
      options: [{ id: segment, text: "True" }, { id: addition, text: "False" }] };
    expect(simulateRevisionReply("Shorten the explanation", { ...working, fields: trueFalse }, extended, null).kind).toBe("proposal");
    expect(simulateRevisionReply(`Change the prompt to "True or false, according to page 4? ${FIGURE_EXPLANATION}"`,
      { ...working, fields: trueFalse }, extended, null).kind).toBe("conflict");
  });

  test("uses physical locations and keeps the identity of the supporting passage", () => {
    const third = { ...source.passages[0], figure_label: "Page 4" };
    const fourth = { ...third, reference: missing, page_number: 4, position: 4, figure_label: undefined };
    const distinctText = "Document submission opens on Monday.";
    const misplaced = { ...source, passages: [third, { ...fourth, text: distinctText }] };
    const repeated = { ...source, passages: [third, fourth] };
    const samePage = { ...source, passages: [third, { ...fourth, page_number: 3, text: distinctText }] };
    const multipleChoice = { ...questionFields, prompt: "Which statement reflects the source at page 3?" };
    const trueFalse = { ...questionFields, prompt: `True or false, according to page 3? ${FIGURE_EXPLANATION}`,
      options: [{ id: segment, text: "True" }, { id: addition, text: "False" }] };

    for (const fields of [multipleChoice, trueFalse]) {
      const current = { ...working, fields };
      const incorrectPage = fields.prompt.replace("page 3", "page 4");
      expect(simulateRevisionReply(`Change the prompt to "${incorrectPage}"`, current, misplaced, null).kind).toBe("conflict");
      expect(simulateRevisionReply("Shorten the explanation", current, repeated, null).kind).toBe("proposal");
      expect(simulateRevisionReply(`Change the explanation to "${distinctText}"`, current, samePage, null).kind).toBe("conflict");
    }
  });

  test("recognizes generated prompts when the cited heading is a question, including a corrected true answer", () => {
    const text = "How does a queue work?\nRead the first entry in order to preserve order.";
    const headedSource = { ...source, passages: [{ ...source.passages[0], text, method: "native" as const, figure_label: undefined }] };
    const location = simulatedSourceLocation(text, 3);
    const multipleChoice = { ...questionFields, prompt: `Which statement reflects the source at ${location}?`,
      options: [{ id: segment, text }, { id: addition, text: "The source gives no information about this material." }], explanation: text };
    expect(simulateRevisionReply("Shorten the explanation", { ...working, fields: multipleChoice }, headedSource, null).kind)
      .toBe("proposal");
    const trueFalse = { ...multipleChoice, prompt: `True or false, according to ${location}? ${text}`,
      options: [{ id: segment, text: "True" }, { id: addition, text: "False" }] };
    expect(simulateRevisionReply("Shorten the explanation", { ...working, fields: trueFalse }, headedSource, null).kind)
      .toBe("proposal");
    expect(simulateRevisionReply('Change the correct answer to "True"',
      { ...working, fields: { ...trueFalse, correct_option_id: addition } }, headedSource, null)).toMatchObject({
      kind: "proposal", proposal: { after: { correct_option_id: segment } },
    });
  });

  test("recognizes a generated numbered DOCX heading at its recorded section", () => {
    const text = "Section 2: Queues\nRead the first entry in order to preserve order.";
    const docx = { ...source, passages: [{ ...source.passages[0], text, method: "native" as const,
      figure_label: undefined, page_number: null, position: 2 }] };
    const heading = simulatedSourceLocation(text, null);
    const multipleChoice = { ...questionFields, prompt: `Which statement reflects the source at ${heading}?`,
      options: [{ id: segment, text }, { id: addition, text: "The source gives no information about this material." }], explanation: text };
    const trueFalse = { ...multipleChoice, prompt: `True or false, according to ${heading}? ${text}`,
      options: [{ id: segment, text: "True" }, { id: addition, text: "False" }] };
    for (const fields of [multipleChoice, trueFalse]) {
      expect(simulateRevisionReply("Shorten the explanation", { ...working, fields }, docx, null).kind).toBe("proposal");
    }
  });

  test("explains Figure 3, flags a conflict, and refines without dropping either required condition", () => {
    expect(simulateRevisionReply("Why is the answer correct?", working, source, null)).toMatchObject({
      kind: "explanation", text: expect.stringContaining(FIGURE_EXPLANATION),
    });
    expect(simulateRevisionReply("Change it to require both scholarships", working, source, null)).toMatchObject({
      kind: "conflict", text: expect.stringContaining("Either scholarship"),
    });
    const first = simulateRevisionReply("Shorten the explanation", working, source, null);
    expect(first.kind).toBe("proposal");
    if (first.kind !== "proposal") throw new Error(first.text);
    expect(first.proposal).toMatchObject({
      changedFields: ["explanation"], references: [reference],
      before: questionFields,
      after: { ...questionFields, explanation: "Either scholarship satisfies that branch. Higher-learning arrangements and the other requirements still apply." },
    });
    const next = simulateRevisionReply("Make it even shorter", working, source, first.proposal);
    expect(next).toMatchObject({ kind: "proposal", proposal: {
      after: { explanation: "Either scholarship qualifies. Both other higher-learning conditions still apply." },
    } });
    const later = { ...questionFields, explanation: "This was edited while the preview was visible." };
    expect(revisionDependenciesMatch(first.proposal, later)).toBe(false);
    expect(refreshRevisionProposal({ ...working, fields: later }, first.proposal, source)).toMatchObject({
      before: later, changedFields: ["explanation"], after: first.proposal.after,
    });
    expect(simulateRevisionReply('Change the correct answer to "Both scholarships are required."', working, source, null).kind)
      .toBe("conflict");
    expect(refreshRevisionProposal({ ...working, fields: { ...questionFields, correct_option_id: addition } }, first.proposal, source))
      .toBeNull();
    expect(simulateRevisionReply('Replace option "Both scholarships are required." with "Either scholarship qualifies. Both other higher-learning conditions still apply."',
      working, source, null).kind).toBe("conflict");
    expect(simulateRevisionReply('Replace option "Both scholarships are required." with "Students still have to satisfy higher-learning requirements."',
      working, source, null).kind).toBe("conflict");
  });
});
