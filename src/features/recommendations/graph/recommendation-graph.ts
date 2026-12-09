import { z } from "zod";

const text = z.string().trim().min(1);
const evidenceRef = z.string().regex(/^e[1-9]\d*$/);
const evidenceRefs = z.array(evidenceRef);
const courseId = z.uuid();
const graphSchema = z.strictObject({
  schema_version: z.literal(1),
  specialisation_id: z.uuid(),
  nodes: z.array(z.strictObject({
    course_id: courseId,
    course_version_id: z.uuid(),
    position: z.int().positive(),
    reason: text,
    evidence_refs: evidenceRefs,
  })).min(1),
  edges: z.array(z.strictObject({ from_course_id: courseId, to_course_id: courseId })),
  explanation: text,
  evidence_refs: evidenceRefs,
  catalogue_gaps: z.array(text),
});

export const recommendationOutput = z.strictObject({
  recommendation: graphSchema.nullable(),
  coverageGap: text.nullable(),
  optionalPracticeCourseIds: z.array(courseId),
});

const topic = z.strictObject({
  name: text, correctCount: z.int().nonnegative(), questionCount: z.int().positive(),
}).refine(({ correctCount, questionCount }) => correctCount <= questionCount);

export const recommendationContextSchema = z.strictObject({
  specialisationId: z.uuid(),
  courses: z.array(z.strictObject({
    courseId,
    courseVersionId: z.uuid(),
    title: text,
    inSpecialisation: z.boolean(),
    prerequisiteCourseIds: z.array(courseId),
  })),
  evidence: z.array(z.discriminatedUnion("kind", [
    z.strictObject({ ref: evidenceRef, kind: z.literal("interest"), text, relevant: z.boolean() }),
    z.strictObject({ ref: evidenceRef, kind: z.literal("claimed_skill"), text, relevant: z.boolean() }),
    z.strictObject({ ref: evidenceRef, kind: z.literal("diagnostic"), topics: z.array(topic) }),
    z.strictObject({ ref: evidenceRef, kind: z.literal("course_assessment"), courseId, passed: z.boolean().nullable() }),
    z.strictObject({ ref: evidenceRef, kind: z.literal("completion"), courseId, courseTitle: text.optional() }),
  ])),
}).refine(({ courses, evidence }) =>
  new Set(courses.map((course) => course.courseId)).size === courses.length
  && new Set(evidence.map((entry) => entry.ref)).size === evidence.length
  && evidence.filter((entry) => entry.kind === "diagnostic").length === 1,
);

export type RecommendationContext = z.infer<typeof recommendationContextSchema>;
export type RecommendationGraph = z.infer<typeof graphSchema>;
type Evidence = RecommendationContext["evidence"][number];
type Course = RecommendationContext["courses"][number];

function catalogueCourses(context: RecommendationContext): Map<string, Course> {
  return new Map(context.courses.map((course) => [course.courseId, course]));
}

function completedCourses(context: RecommendationContext): Set<string> {
  return new Set(context.evidence.filter((entry) => entry.kind === "completion").map((entry) => entry.courseId));
}

function isRelevantEvidence(entry: Evidence, courses: readonly Course[]): boolean {
  switch (entry.kind) {
    case "interest":
    case "claimed_skill":
      return entry.relevant && courses.some((course) => course.inSpecialisation);
    case "diagnostic":
      return courses.some((course) => course.inSpecialisation);
    case "course_assessment":
    case "completion":
      return courses.some((course) =>
        course.courseId === entry.courseId || course.prerequisiteCourseIds.includes(entry.courseId));
  }
}

type GraphValidation =
  | { status: "valid"; graph: RecommendationGraph }
  | { status: "invalid"; message: string };

export function validateRecommendationGraph(input: unknown, context: RecommendationContext): GraphValidation {
  const parsed = graphSchema.safeParse(input);
  if (!parsed.success || parsed.data.specialisation_id !== context.specialisationId) {
    return { status: "invalid", message: "The recommendation did not match the learning path format." };
  }

  const graph = parsed.data;
  const catalogue = catalogueCourses(context);
  const completed = completedCourses(context);
  const nodes = new Map(graph.nodes.map((node) => [node.course_id, node]));
  const positions = new Set(graph.nodes.map((node) => node.position));
  const evidence = new Map(context.evidence.map((entry) => [entry.ref, entry]));
  const selected: Course[] = [];

  function hasValidRefs(refs: readonly string[], courses: readonly Course[]): boolean {
    return refs.every((ref) => {
      const entry = evidence.get(ref);
      return entry !== undefined && isRelevantEvidence(entry, courses);
    });
  }

  if (nodes.size !== graph.nodes.length || positions.size !== graph.nodes.length) {
    return { status: "invalid", message: "The proposed sequence repeats a course or position." };
  }
  for (const node of graph.nodes) {
    const course = catalogue.get(node.course_id);
    if (!course || course.courseVersionId !== node.course_version_id) {
      return { status: "invalid", message: "A recommended course version is unavailable." };
    }
    if (!hasValidRefs(node.evidence_refs, [course])) {
      return { status: "invalid", message: "A course explanation refers to unrelated evidence." };
    }
    selected.push(course);
  }

  const edges = new Set<string>();
  for (const edge of graph.edges) {
    const from = nodes.get(edge.from_course_id);
    const to = nodes.get(edge.to_course_id);
    const key = `${edge.from_course_id}:${edge.to_course_id}`;
    // Every edge advances the sequence, which also rules out cycles and self-links.
    if (!from || !to || from.position >= to.position || edges.has(key)
      || !catalogue.get(to.course_id)?.prerequisiteCourseIds.includes(from.course_id)) {
      return { status: "invalid", message: "A prerequisite link conflicts with the catalogue or course order." };
    }
    edges.add(key);
  }

  for (const course of selected) {
    if (course.prerequisiteCourseIds.some((id) => !completed.has(id) && !edges.has(`${id}:${course.courseId}`))) {
      return { status: "invalid", message: "A required prerequisite is missing from the course sequence." };
    }
  }

  const related = new Set(selected.filter((course) => course.inSpecialisation).map((course) => course.courseId));
  // Walk backwards from selected specialisation courses to their included prerequisite courses.
  for (const node of [...graph.nodes].sort((left, right) => right.position - left.position)) {
    if (!related.has(node.course_id)) continue;
    for (const prerequisite of catalogue.get(node.course_id)?.prerequisiteCourseIds ?? []) {
      if (edges.has(`${prerequisite}:${node.course_id}`)) related.add(prerequisite);
    }
  }
  if (related.size !== nodes.size || !hasValidRefs(graph.evidence_refs, selected)) {
    return { status: "invalid", message: "The path contains courses or evidence unrelated to this specialisation." };
  }

  return { status: "valid", graph };
}

const FOUNDATIONS = "Python Foundations for Data Analysis";
const EXPLORATION = "Exploratory Data Analysis with Python";

type MockRecommendation =
  | { status: "ready"; graph: RecommendationGraph; optionalPracticeCourseIds: string[] }
  | { status: "coverage_gap"; message: string };

export function generateMockRecommendation(
  context: RecommendationContext,
  { refresher }: { refresher: boolean },
): MockRecommendation {
  // shortcut: the mock recognises the reviewed Data Science pair by title, replace when provider grounding is enabled.
  const catalogue = catalogueCourses(context);
  const completed = completedCourses(context);
  const foundationIds = new Set(context.courses
    .filter((course) => course.inSpecialisation && course.title === FOUNDATIONS)
    .map((course) => course.courseId));
  for (const entry of context.evidence) {
    if (entry.kind === "completion" && entry.courseTitle === FOUNDATIONS) foundationIds.add(entry.courseId);
  }
  const pairs = context.courses
    .filter((course) => course.inSpecialisation && course.title === EXPLORATION)
    .flatMap((course) => course.prerequisiteCourseIds
      .filter((id) => foundationIds.has(id))
      .map((foundationId) => ({ exploration: course, foundationId })));
  const pair = pairs.find(({ foundationId }) => completed.has(foundationId)) ?? pairs[0];
  if (!pair) {
    return { status: "coverage_gap", message: "The published catalogue is missing the reviewed Data Science course sequence." };
  }
  const { exploration, foundationId } = pair;
  const foundation = catalogue.get(foundationId);
  const optional = refresher && foundation && completed.has(foundationId);
  const ordered = new Map<string, Course>();
  const visiting = new Set<string>();

  function include(course: Course): boolean {
    if (ordered.has(course.courseId)) return true;
    if (visiting.has(course.courseId)) return false;
    visiting.add(course.courseId);
    for (const id of course.prerequisiteCourseIds) {
      if (completed.has(id)) continue;
      const prerequisite = catalogue.get(id);
      if (!prerequisite || !include(prerequisite)) return false;
    }
    visiting.delete(course.courseId);
    ordered.set(course.courseId, course);
    return true;
  }

  if ((optional && !include(foundation)) || !include(exploration)) {
    return { status: "coverage_gap", message: "The catalogue cannot supply a valid sequence for the required prerequisites." };
  }

  const diagnostic = context.evidence.find((entry) => entry.kind === "diagnostic");
  const iteration = diagnostic?.topics.find(({ name }) => name === "Iterating over records");
  const mean = diagnostic?.topics.find(({ name }) => name === "Calculating arithmetic means");
  const completion = context.evidence.find((entry) => entry.kind === "completion" && entry.courseId === foundationId);
  const foundationAssessment = context.evidence.find((entry) =>
    entry.kind === "course_assessment" && entry.courseId === foundationId && entry.passed !== null);
  const explorationAssessment = context.evidence.find((entry) =>
    entry.kind === "course_assessment" && entry.courseId === exploration.courseId && entry.passed === false);
  const profile = context.evidence.filter((entry) => entry.kind === "interest" || entry.kind === "claimed_skill");
  const interest = profile.find((entry) => entry.kind === "interest" && entry.relevant);
  const skill = profile.find((entry) => entry.kind === "claimed_skill" && entry.relevant);
  const completionReason = "Your verified Foundations completion satisfies the catalogue prerequisite.";
  const iterationReason = iteration
    ? `You answered ${iteration.correctCount} of ${iteration.questionCount} record iteration questions correctly. `
    : "";
  const meanReason = iteration && !mean && iteration.correctCount === iteration.questionCount
    ? "Your readiness for calculating means is unknown because the diagnostic did not assess it. "
    : "";
  const foundationsReason = optional
    ? `${completionReason} Foundations is included as optional refresher practice.`
    : `${iterationReason}${meanReason}Foundations practises reading records and calculating means. It is the catalogue prerequisite for Exploratory Data Analysis.`;
  const explorationReason = completion
    ? `${completionReason} Exploratory Data Analysis builds on it by practising group summaries.`
    : "Exploratory Data Analysis follows Foundations and builds on its Python record practice with group summaries.";
  const foundationSupport = foundationAssessment?.kind === "course_assessment" && foundationAssessment.passed === false
    ? " Your recent assessment result suggests reviewing the foundations."
    : "";
  const explorationSupport = explorationAssessment ? " Your recent assessment result suggests more practice with group summaries." : "";
  const nodes = [...ordered.values()].map((course, index) => {
    const isFoundation = course.courseId === foundationId;
    const isExploration = course.courseId === exploration.courseId;
    let reason = "This course satisfies an unmet catalogue prerequisite for a later course.";
    const cited: (Evidence | undefined)[] = [];
    if (isFoundation) {
      reason = foundationsReason + foundationSupport;
      cited.push(optional ? completion : diagnostic, foundationSupport ? foundationAssessment : undefined);
    } else if (isExploration) {
      const addsFoundationSupport = !ordered.has(foundationId) && foundationSupport;
      reason = explorationReason + (addsFoundationSupport || "") + explorationSupport;
      cited.push(completion, addsFoundationSupport ? foundationAssessment : undefined, explorationAssessment);
    }
    return {
      course_id: course.courseId, course_version_id: course.courseVersionId, position: index + 1,
      reason, evidence_refs: cited.flatMap((entry) => entry ? [entry.ref] : []),
    };
  });
  const positions = new Map(nodes.map((node) => [node.course_id, node.position]));
  const edges = nodes.flatMap((node) =>
    (catalogue.get(node.course_id)?.prerequisiteCourseIds ?? [])
      .filter((id) => (positions.get(id) ?? Infinity) < node.position)
      .map((id) => ({ from_course_id: id, to_course_id: node.course_id })),
  );

  const rationale = nodes.map(({ reason }) => reason).join(" ");
  function excerpt(value: string): string {
    return value.length > 160 ? `${value.slice(0, 160).trimEnd()}…` : value;
  }

  const interestRationale = interest ? `The path supports your saved interest “${excerpt(interest.text)}”. ` : "";
  const profileRationale = skill ? `You self-reported “${excerpt(skill.text)}”. ` : "";
  const profileRefs = [interest?.ref, skill?.ref].filter((ref) => ref !== undefined);

  return {
    status: "ready",
    graph: {
      schema_version: 1,
      specialisation_id: context.specialisationId,
      nodes, edges,
      explanation: interestRationale + profileRationale + rationale,
      evidence_refs: [...new Set([...profileRefs, ...nodes.flatMap((node) => node.evidence_refs)])],
      catalogue_gaps: refresher && !foundation && completion
        ? ["Foundations refresher practice is unavailable in the current catalogue."] : [],
    },
    optionalPracticeCourseIds: optional ? [foundationId] : [],
  };
}
