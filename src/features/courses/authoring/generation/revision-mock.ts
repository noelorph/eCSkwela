import { draftQuestion } from "../../../assessments/schemas/draft-question.schema";
import { draftLesson } from "../schemas/draft-lesson.schema";
import { simulatedSourceLocation } from "./mock";
import { revisionLessonFields, revisionProposal, revisionQuestionFields } from "./revision-contract";
import type {
  RevisionField, RevisionFields, RevisionProposal, RevisionQuestionFields, RevisionSource, RevisionWorkingTarget,
} from "./revision-contract";

type MockReply =
  | { kind: "explanation" | "clarification" | "conflict"; text: string }
  | { kind: "proposal"; text: string; proposal: RevisionProposal };

const questionFields: RevisionField[] = ["prompt", "options", "correct_option_id", "explanation"];

export function readRevisionFields(working: RevisionWorkingTarget): RevisionFields {
  return working.target.kind === "lesson" ? revisionLessonFields.parse(working.fields)
    : revisionQuestionFields.parse(working.fields);
}

function shorter(text: string): string {
  const compressed = text.trim()
    .replace(/\bEither a partial or full scholarship satisfies the scholarship branch\. The student must also make arrangements for higher learning and meet the other higher-learning requirements\./i,
      "Either scholarship satisfies that branch. Higher-learning arrangements and the other requirements still apply.")
    .replace(/\bin order to\b/gi, "to")
    .replace(/\bthe fact that\s+/gi, "")
    .replace(/\s+/g, " ");
  if (compressed !== text.trim()) return compressed;
  if (/^Either scholarship satisfies that branch\. Higher-learning arrangements and the other requirements still apply\.$/i.test(compressed)) {
    return "Either scholarship qualifies. Both other higher-learning conditions still apply.";
  }
  return compressed;
}

type ConfirmedEvidence = { text: string; locations: Set<string>; statements: Set<string> };

function confirmedEvidence(source: RevisionSource): ConfirmedEvidence[] {
  const physicalLocator = /^(page|slide|section)\s+(?:(?:no\.?|number)\s*|#\s*)?(\d+)\b/i;
  return source.passages.flatMap(({ text, page_number, slide_number, position, figure_label }) => {
    if (!text) return [];
    const physical = page_number !== null ? `page ${page_number}` : slide_number !== null ? `slide ${slide_number}`
      : position !== null ? `section ${position}` : null;
    const generated = simulatedSourceLocation(text, page_number, figure_label);
    const locations = [physical, generated, figure_label].flatMap((name) => {
      if (!name) return [];
      const normalized = normalizeWords(name);
      const locator = physicalLocator.exec(normalized);
      return !locator || `${locator[1]} ${Number(locator[2])}` === physical ? [normalized] : [];
    });
    return [{ text, locations: new Set(locations),
      statements: new Set([text, shorter(text), shorter(shorter(text))].map(normalizeStatement)) }];
  });
}

function normalizeWords(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeStatement(text: string): string {
  return normalizeWords(text).replace(/[.!?]+$/, "");
}

function contradictedChoice(choice: string, confirmed: ReadonlySet<string>): boolean {
  if (/^(?:the confirmed source|the source) (?:gives|provides) no (?:information|details) about (?:this material|the subject)$/.test(choice)) {
    return true;
  }
  const hasScholarshipRule = [...confirmed].some((statement) => statement.includes("either a partial or full scholarship"));
  return hasScholarshipRule && /^(?:both scholarships are required|only a (?:partial|full) scholarship qualifies|no requirements apply)$/.test(choice);
}

function groundedQuestionEvidence(question: RevisionQuestionFields, confirmed: readonly ConfirmedEvidence[]): ConfirmedEvidence[] {
  const prompt = normalizeStatement(question.prompt ?? "");
  const answer = question.options.find(({ id }) => id === question.correct_option_id);
  if (!answer) return [];
  const choices = question.options.map(({ text }) => normalizeStatement(text));
  if (choices.length < 2 || new Set(choices).size !== choices.length) return [];
  if (choices.length === 2 && choices.includes("true") && choices.includes("false")) {
    if (normalizeStatement(answer.text) !== "true") return [];
    return confirmed.filter(({ locations, statements }) => {
      const prefixes = ["true or false? ", ...Array.from(locations, (location) => `true or false, according to ${location}? `)];
      return prefixes.some((prefix) => prompt.startsWith(prefix) && statements.has(prompt.slice(prefix.length)));
    });
  }
  const location = /^which (?:statement|option|answer) (?:best )?(?:reflects|matches|describes|summari[sz]es) (.+)$/.exec(prompt)?.[1];
  if (!location) return [];
  const anchor = location.replace(/^the (?:confirmed )?source at /, "");
  const cited = location === "the source" || location === "the confirmed source" ? confirmed
    : confirmed.filter(({ locations }) => [...locations].some((key) => normalizeStatement(key) === anchor));
  return cited.filter(({ statements }) => statements.has(normalizeStatement(answer.text)) && question.options.every(({ id, text }) => {
    if (id === answer.id) return true;
    const choice = normalizeStatement(text);
    return !statements.has(choice) && contradictedChoice(choice, statements);
  }));
}

export function revisionProposalMatchesSource(proposal: RevisionProposal, working: RevisionFields, source: RevisionSource): boolean {
  if ("title" in working) return "title" in proposal.after;
  const fields = revisionQuestionFields.safeParse({ ...working,
    ...Object.fromEntries(proposal.changedFields.map((field) => [field, value(proposal.after, field)])),
  });
  if (!fields.success) return false;
  const explanation = fields.data.explanation;
  return explanation !== null && groundedQuestionEvidence(fields.data, confirmedEvidence(source)).some(({ statements }) =>
    statements.has(normalizeStatement(explanation)));
}

function value(fields: RevisionFields, field: RevisionField): unknown {
  if ("title" in fields) return field === "title" || field === "body_markdown" ? fields[field] : undefined;
  return field === "title" || field === "body_markdown" ? undefined : fields[field];
}

export function revisionDependenciesMatch(proposal: RevisionProposal, working: RevisionFields): boolean {
  return proposal.dependsOn.every((field) => JSON.stringify(value(proposal.before, field)) === JSON.stringify(value(working, field)));
}

function makeProposal(
  working: RevisionWorkingTarget, edits: Partial<RevisionFields>,
  dependsOn: RevisionField[], references: string[],
): RevisionProposal | null {
  const before = readRevisionFields(working);
  const target = working.target;
  if (target.kind === "question") dependsOn = questionFields;
  const merged = { ...before, ...edits };
  let after: RevisionFields;
  if (target.kind === "lesson") {
    const accepted = revisionLessonFields.safeParse(merged);
    if (!accepted.success) return null;
    const lesson = draftLesson.parse({ ...accepted.data, id: target.lessonId, required_for_completion: null });
    after = revisionLessonFields.parse({ title: lesson.title, body_markdown: lesson.body_markdown });
  } else {
    const accepted = revisionQuestionFields.safeParse(merged);
    if (!accepted.success) return null;
    const question = draftQuestion.safeParse({ ...accepted.data, id: target.questionId, type: null, topic_ids: [], lesson_ids: [] });
    if (!question.success) return null;
    after = accepted.data;
  }
  const changedFields = dependsOn.filter((field) => JSON.stringify(value(before, field)) !== JSON.stringify(value(after, field)));
  if (!changedFields.length) return null;
  return revisionProposal.parse({
    id: crypto.randomUUID(), before, after, target, changedFields, dependsOn, references,
    draftRevision: working.draftRevision, assessmentRevision: working.assessmentRevision, status: "pending",
  });
}

export function refreshRevisionProposal(
  working: RevisionWorkingTarget, proposal: RevisionProposal, source: RevisionSource,
): RevisionProposal | null {
  const edits = Object.fromEntries(proposal.changedFields.map((field) => [field, value(proposal.after, field)]));
  const { before, after } = proposal;
  if (proposal.changedFields.includes("options") && "options" in before && "options" in after && "options" in working.fields) {
    const texts = new Map(before.options.map(({ id, text }) => [id, text]));
    const edited = new Map(after.options.filter(({ id, text }) => texts.get(id) !== text)
      .map(({ id, text }) => [id, text]));
    const options = working.fields.options;
    if ([...edited.keys()].some((id) => !options.some((choice) => choice.id === id))) return null;
    const merged = options.map((option) => ({ ...option, text: edited.get(option.id) ?? option.text }));
    if (new Set(merged.map(({ text }) => text.trim().toLowerCase())).size !== merged.length) return null;
    edits.options = merged;
  }
  const refreshed = makeProposal(working, edits, proposal.dependsOn, proposal.references);
  return refreshed && revisionProposalMatchesSource(refreshed, readRevisionFields(working), source) ? refreshed : null;
}

export function simulateRevisionReply(
  message: string, working: RevisionWorkingTarget | null, source: RevisionSource | null,
  pending: RevisionProposal | null,
): MockReply {
  if (!working) return { kind: "clarification", text: "Which generated lesson or question should we work on? Choose one item or enter its title or prompt." };
  const passages = source?.passages.filter(({ text }) => text !== null) ?? [];
  const evidence = passages.map(({ text }) => text).join("\n");
  if (!source || !evidence) return { kind: "clarification", text: "The confirmed source passages for this item are unavailable." };
  const fields = readRevisionFields(working);
  const question = "prompt" in fields ? fields : null;
  const confirmed = confirmedEvidence(source);
  const questionEvidence = question ? groundedQuestionEvidence(question, confirmed) : [];
  const relevantText = (matches: readonly ConfirmedEvidence[]) => {
    const explanation = question?.explanation;
    return (explanation ? matches.find(({ statements }) => statements.has(normalizeStatement(explanation))) : undefined)?.text ??
      matches[0]?.text ?? evidence;
  };
  const normalized = message.toLowerCase();
  const edit = /\b(shorten|condense|simplify|rewrite|revise|rephrase|replace|change|edit|rename|make|set|update|trim)\b/.test(normalized);
  const requestedWording = normalized.replace(/["“][^"”]+["”]\s+with\s+/g, "");
  const scholarshipConflict = /\b(both scholarships|only (?:a )?(partial|full) scholarship|either scholarship (?:alone|is enough)|other requirements (?:are|should be) optional)\b/.test(requestedWording)
    && /either a partial or full scholarship/i.test(evidence);
  const structural = /\b(delete|remove|add|move|reorder|associate|link)\s+(?:the\s+|a\s+)?(lesson|question|assessment|topic|prerequisite)\b/.test(normalized);
  if (structural) return { kind: "clarification", text: "Use the existing editor for changes to the course structure or assessment policy." };
  if (scholarshipConflict) return { kind: "conflict", text: `The request changes the rule in the confirmed source. Suggested wording: ${shorter(evidence)}` };
  if (!edit || /^(?:can you explain|why\b|how\b)/.test(normalized)) {
    return {
      kind: questionEvidence.length || !question ? "explanation" : "conflict",
      text: `${question ? questionEvidence.length ? "The current answer is supported by the confirmed source. "
        : "I could not verify the current answer against the confirmed source. " : ""}${relevantText(questionEvidence)}`,
    };
  }

  const quoted = message.match(/(?:\bto\s+|\bas\s+)?["“]([^"”]+)["”]\s*[.!]?\s*$/)?.[1]?.trim();
  const previous = pending?.status === "pending" ? pending : null;
  const defaultField = previous?.changedFields[0] ?? (question ? "explanation" : "body_markdown");
  let field = defaultField;
  if (question) {
    if (/\b(prompt|question wording)\b/.test(normalized)) field = "prompt";
    else if (/\b(correct answer|answer key)\b/.test(normalized)) field = "correct_option_id";
    else if (/\b(choice|option)\b/.test(normalized)) field = "options";
    else if (/\bexplanation\b/.test(normalized)) field = "explanation";
  } else if (/\b(title|rename)\b/.test(normalized)) {
    field = "title";
  }

  const baseFields = previous?.after ?? fields;
  const previousValue = value(baseFields, field);
  let edits: Partial<RevisionFields>;
  let dependencies: RevisionField[] = [field];
  if (question && field === "correct_option_id") {
    const answer = quoted && question.options.find(({ text }) => text.trim().toLowerCase() === quoted.toLowerCase());
    if (!answer) return { kind: "clarification", text: "Quote the text of one current answer choice." };
    const answerEvidence = groundedQuestionEvidence({ ...question, correct_option_id: answer.id }, confirmed);
    edits = { correct_option_id: answer.id, explanation: shorter(relevantText(answerEvidence)) };
    dependencies = ["prompt", "options", "correct_option_id", "explanation"];
  } else if (question && field === "options") {
    const choiceText = message.match(/["“]([^"”]+)["”]\s+with\s+["“]([^"”]+)["”]/);
    const choice = choiceText && question.options.find(({ text }) => text.trim() === choiceText[1].trim());
    if (!choiceText || !choice) return { kind: "clarification", text: 'Say which choice to change, for example Replace "old choice" with "new choice".' };
    if (/^(true|false)$/i.test(choice.text) && question.options.length === 2) {
      return { kind: "clarification", text: "Use the question editor to change the question type." };
    }
    const replacement = choiceText[2].trim();
    if (choice.id === question.correct_option_id && !confirmed.some(({ statements }) => statements.has(normalizeStatement(replacement)))) {
      return { kind: "conflict", text: `The confirmed source does not support that answer choice. ${evidence}` };
    }
    const options = question.options.map((option) => option.id === choice.id ? { ...option, text: replacement } : option);
    if (new Set(options.map(({ text }) => text.trim().toLowerCase())).size !== options.length) {
      return { kind: "clarification", text: "Each answer choice needs distinct wording." };
    }
    edits = { options };
    dependencies = ["prompt", "options", "correct_option_id", "explanation"];
  } else {
    const baseText = typeof previousValue === "string" ? previousValue : "";
    const safeText = field === "explanation" ? relevantText(questionEvidence) : field === "body_markdown" ? evidence : baseText;
    const proposed = quoted ?? (field === "explanation" || field === "body_markdown"
      ? shorter(previous?.changedFields.includes(field) && baseText ? baseText : safeText)
      : shorter(baseText));
    if (quoted && (field === "explanation" || field === "body_markdown") &&
        !evidence.toLowerCase().includes(quoted.toLowerCase())) {
      return { kind: "conflict", text: `I could not verify that wording against the confirmed source. Suggested wording: ${shorter(evidence)}` };
    }
    edits = { [field]: proposed };
    if (question && field === "explanation") dependencies = ["prompt", "options", "correct_option_id", "explanation"];
  }
  const proposal = makeProposal(working, edits, dependencies, passages.map(({ reference }) => reference));
  if (proposal && !revisionProposalMatchesSource(proposal, fields, source)) {
    return { kind: "conflict", text: `I could not verify a single answer and its explanation against the confirmed source. ${evidence}` };
  }
  return proposal ? { kind: "proposal", text: "Review the proposed changes against the current draft.", proposal }
    : { kind: "clarification", text: "I could not produce a different valid revision. Name the field and describe the wording you want." };
}
