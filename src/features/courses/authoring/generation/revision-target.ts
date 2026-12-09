import { z } from "zod";
import { revisionTarget } from "./revision-contract";
import type { RevisionTarget } from "./revision-contract";

export const revisionCandidate = z.object({
  target: revisionTarget,
  label: z.string(),
  position: z.int().positive(),
  type: z.enum(["multiple_choice", "true_false"]).nullable(),
});
type Candidate = z.infer<typeof revisionCandidate>;
type Label = Pick<Candidate, "target" | "label">;

export function sameRevisionTarget(a: RevisionTarget | null | undefined, b: RevisionTarget | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  if (a.kind === "lesson") return b.kind === "lesson" && a.lessonId === b.lessonId;
  return b.kind === "question" && a.questionId === b.questionId && a.assessmentId === b.assessmentId;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function namesInQuery(query: string, names: readonly string[]): string[] {
  return names.map(normalize).filter((name) => name.length >= 3 && ` ${query} `.includes(` ${name} `));
}

export function revisionLabelOverrides(message: string, labels: readonly Label[]): Label[] {
  const query = normalize(message);
  return labels.filter(({ label }) => namesInQuery(query, [label, ...(label.match(/\bfigure\s+\d+[a-z]?\b/gi) ?? [])]).length);
}

export function resolveRevisionTarget(
  message: string, candidates: readonly Candidate[], selected?: RevisionTarget | null, labels: readonly Label[] = [],
): RevisionTarget | null {
  const unmarked = message.replace(/(?:\b(?:no\.?|number(?:ed)?)\s*|#\s*)+(?=\d)/gi, "");
  const query = normalize(message).replace(/\b(lessons?|questions?|items?) (?:no|number|numbered) (\d+)\b/g, "$1 $2");
  const list = normalize(unmarked.replace(/[,;/&+–—-]+/g, " and "));
  if (/\b(?:lessons?|questions?|items?)\s+\d+\s+(?:(?:and|or|through|to|versus|vs|as well as)\s+)+(?:(?:lessons?|questions?|items?)\s+)?\d+\b/.test(list) ||
      /\b(all|both|each|every|several|multiple)\s+(the\s+)?(lessons|questions|items)\b|\blesson\b.*\band\b.*\bquestion\b|\bquestion\b.*\band\b.*\blesson\b/.test(query)) return null;
  const selectedCandidate = candidates.find(({ target }) => sameRevisionTarget(target, selected));
  const wantedKind = /\bquestion\b|\banswer\b/.test(query) && !/\blesson\b/.test(query) ? "question"
    : /\blesson\b/.test(query) && !/\bquestion\b/.test(query) ? "lesson" : null;
  const explicitType = /\bmultiple choice\b/.test(query) ? "multiple_choice"
    : /\btrue (or )?false\b/.test(query) ? "true_false" : null;
  const matches = candidates.flatMap((candidate) => {
    const { target, label, position, type } = candidate;
    if (wantedKind && target.kind !== wantedKind || explicitType && type !== explicitType) return [];
    const current = labels.find((entry) => sameRevisionTarget(entry.target, target))?.label;
    const names = [label, current, `${target.kind} ${position}`].filter((name): name is string => Boolean(name));
    for (const name of [label, current]) {
      if (!name) continue;
      names.push(...(name.match(/\bfigure\s+\d+[a-z]?\b/gi) ?? []));
    }
    const hits = namesInQuery(query, names);
    return hits.length ? [{ candidate, hits }] : [];
  });
  // A full title or prompt takes precedence over the same words inside that title.
  const independent = matches.filter(({ hits }, index) => hits.some((hit) => !matches.some(
    (other, otherIndex) => index !== otherIndex && other.hits.some((longer) => longer !== hit &&
      ` ${longer} `.includes(` ${hit} `)),
  )));
  if (independent.length === 1) return independent[0].candidate.target;
  if (independent.length > 1) {
    const selection = independent.find(({ candidate }) => candidate === selectedCandidate);
    const commonAlias = selection?.hits.some((hit) => independent.every((match) => match.hits.includes(hit)));
    return commonAlias && independent.every(({ hits }) => hits.every((hit) => selection?.hits.includes(hit)))
      ? selectedCandidate?.target ?? null : null;
  }
  if (/\b(lesson|question|figure) \d+\b/.test(query) ||
      /\b(lesson|question)\s+(named|titled|called)\b/.test(query) ||
      /\b(?:for|in|about)\s+["“]/i.test(message)) return null;
  return selectedCandidate && (!wantedKind || selectedCandidate.target.kind === wantedKind) &&
    (!explicitType || selectedCandidate.type === explicitType) ? selectedCandidate.target : null;
}
