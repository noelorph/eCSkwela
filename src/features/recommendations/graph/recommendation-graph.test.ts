import { describe, expect, it } from "vitest";
import {
  generateMockRecommendation,
  recommendationContextSchema,
  validateRecommendationGraph,
  type RecommendationContext,
  type RecommendationGraph,
} from "./recommendation-graph";

const ids = {
  specialisation: "0198030d-8000-7000-8000-000000000001",
  foundations: "0198030d-8000-7000-8000-000000000002",
  foundationsVersion: "0198030d-8000-7000-8000-000000000003",
  exploration: "0198030d-8000-7000-8000-000000000004",
  explorationVersion: "0198030d-8000-7000-8000-000000000005",
  external: "0198030d-8000-7000-8000-000000000006",
  externalVersion: "0198030d-8000-7000-8000-000000000007",
};

function context(correctCount: number, completed = false): RecommendationContext {
  return {
    specialisationId: ids.specialisation,
    courses: [
      {
        courseId: ids.foundations,
        courseVersionId: ids.foundationsVersion,
        title: "Python Foundations for Data Analysis",
        inSpecialisation: true,
        prerequisiteCourseIds: [],
      },
      {
        courseId: ids.exploration,
        courseVersionId: ids.explorationVersion,
        title: "Exploratory Data Analysis with Python",
        inSpecialisation: true,
        prerequisiteCourseIds: [ids.foundations],
      },
    ],
    evidence: [
      { ref: "e1", kind: "interest", text: "Analyse library borrowing patterns", relevant: true },
      { ref: "e2", kind: "claimed_skill", text: "Basic Python loops", relevant: true },
      { ref: "e3", kind: "diagnostic", topics: [
        { name: "Iterating over records", correctCount, questionCount: 3 },
      ] },
      ...(completed ? [{ ref: "e4", kind: "completion" as const, courseId: ids.foundations }] : []),
    ],
  };
}

function generated(input = context(0), refresher = false): RecommendationGraph {
  const result = generateMockRecommendation(input, { refresher });
  if (result.status !== "ready") throw new Error(result.message);
  return result.graph;
}

describe("FR-PATH-01 and FR-PATH-02 reviewed Data Science previews", () => {
  it("explains a known zero in record iteration and places Foundations first", () => {
    const input = context(0);
    const graph = generated(input);
    expect(graph.nodes.map((node) => node.course_id)).toEqual([ids.foundations, ids.exploration]);
    expect(graph.nodes[0]?.reason).toContain("0 of 3");
    expect(graph.explanation).toContain("Analyse library borrowing patterns");
    expect(graph.explanation).toMatch(/self-reported.*Basic Python loops/);
    expect(graph.evidence_refs).toEqual(["e1", "e2", "e3"]);
    expect(graph.edges).toEqual([{ from_course_id: ids.foundations, to_course_id: ids.exploration }]);
    expect(validateRecommendationGraph(graph, input).status).toBe("valid");
  });

  it("describes mean calculation as unknown even when iteration is strong", () => {
    const graph = generated(context(3));
    expect(graph.nodes[0]?.course_id).toBe(ids.foundations);
    expect(graph.nodes[0]?.reason).toContain("3 of 3");
    expect(graph.nodes[0]?.reason).toContain("calculating means is unknown");
  });

  it("uses verified completion and includes Foundations as optional practice only when requested", () => {
    const input = context(3, true);
    const graph = generated(input);
    expect(graph.nodes.map((node) => node.course_id)).toEqual([ids.exploration]);
    expect(graph.nodes[0]?.reason).toMatch(/verified.*completion/i);
    expect(graph.nodes[0]?.evidence_refs).toContain("e4");
    expect(validateRecommendationGraph(graph, input).status).toBe("valid");

    const refresher = generateMockRecommendation(input, { refresher: true });
    expect(refresher).toMatchObject({ status: "ready", optionalPracticeCourseIds: [ids.foundations] });
    expect(generated(input, true).nodes.map((node) => node.course_id)).toEqual([ids.foundations, ids.exploration]);
  });

  it("uses verified completion of unavailable Foundations without recommending it", () => {
    const input = context(3, true);
    input.courses = input.courses.filter((course) => course.courseId !== ids.foundations);
    input.evidence = input.evidence.map((entry) => entry.kind === "completion"
      ? { ...entry, courseTitle: "Python Foundations for Data Analysis" } : entry);

    const graph = generated(input, true);
    expect(graph.nodes.map((node) => node.course_id)).toEqual([ids.exploration]);
    expect(graph.catalogue_gaps[0]).toMatch(/refresher.*unavailable/i);
    expect(validateRecommendationGraph(graph, input).status).toBe("valid");
  });

  it("uses released course performance without changing the effect of verified completion", () => {
    const input = context(3, true);
    input.evidence.push({ ref: "e5", kind: "course_assessment", courseId: ids.foundations, passed: false });
    const graph = generated(input);
    expect(graph.nodes.map((node) => node.course_id)).toEqual([ids.exploration]);
    expect(graph.nodes[0]?.reason).toContain("recent assessment result suggests reviewing the foundations");
    expect(graph.nodes[0]?.evidence_refs).toEqual(["e4", "e5"]);
    input.evidence.pop();
    expect(generated(input).nodes[0]?.reason).not.toContain("recent assessment result");
  });

  it("prioritises the reviewed course pair the student already has evidence for", () => {
    const input = context(3, true);
    const [foundation, exploration] = input.courses;
    const otherFoundations = "0198030d-8000-7000-8000-000000000008";
    const otherExploration = "0198030d-8000-7000-8000-000000000009";
    input.courses.unshift(
      { ...foundation, courseId: otherFoundations },
      { ...exploration, courseId: otherExploration, prerequisiteCourseIds: [otherFoundations] },
    );
    expect(generated(input).nodes.map((node) => node.course_id)).toEqual([ids.exploration]);
  });

  it("uses a general rationale when topic feedback is withheld", () => {
    const input = context(0);
    input.evidence = [{ ref: "e3", kind: "diagnostic", topics: [] }];
    const graph = generated(input);
    expect(graph.nodes[0]?.reason).toMatch(/prerequisite/i);
    expect(graph.nodes[0]?.reason).not.toMatch(/0 of 3|iteration|unknown/i);
  });

  it("includes external unmet prerequisites and explains a missing prerequisite as a gap", () => {
    const input = context(0);
    const foundation = input.courses[0];
    if (!foundation) throw new Error("Foundation fixture is missing.");
    foundation.prerequisiteCourseIds = [ids.external];
    expect(generateMockRecommendation(input, { refresher: false })).toMatchObject({ status: "coverage_gap" });

    input.courses.push({
      courseId: ids.external, courseVersionId: ids.externalVersion,
      title: "Computing Basics", inSpecialisation: false, prerequisiteCourseIds: [],
    });
    const graph = generated(input);
    expect(graph.nodes.map((node) => node.course_id)).toEqual([ids.external, ids.foundations, ids.exploration]);
    expect(validateRecommendationGraph(graph, input).status).toBe("valid");
  });
});

describe("FR-PATH-02 and FR-PATH-03 graph validation", () => {
  it.each([
    ["unsupported version", { schema_version: 2 }],
    ["empty sequence", { nodes: [] }],
    ["unknown specialisation", { specialisation_id: ids.external }],
    ["unknown evidence", { evidence_refs: ["e99"] }],
    ["blank explanation", { explanation: "  " }],
  ])("rejects %s", (_condition, patch) => {
    expect(validateRecommendationGraph({ ...generated(), ...patch }, context(0)).status).toBe("invalid");
  });

  it("requires real course/version pairs and unique courses and positions", () => {
    const graph = generated();
    const [foundation, exploration] = graph.nodes;
    if (!foundation || !exploration) throw new Error("Expected two course nodes.");
    for (const node of [
      { ...exploration, course_version_id: ids.foundationsVersion },
      { ...exploration, course_id: ids.external },
      { ...exploration, course_id: ids.foundations },
      { ...exploration, position: foundation.position },
      { ...exploration, evidence_refs: ["e99"] },
    ]) {
      expect(validateRecommendationGraph({ ...graph, nodes: [foundation, node] }, context(0)).status).toBe("invalid");
    }
  });

  it("requires an earlier prerequisite with its edge and rejects duplicate, unexplained and reversed edges", () => {
    const graph = generated();
    const prerequisite = { from_course_id: ids.foundations, to_course_id: ids.exploration };
    const reverse = { from_course_id: ids.exploration, to_course_id: ids.foundations };
    const missing = { from_course_id: ids.external, to_course_id: ids.exploration };
    const self = { from_course_id: ids.exploration, to_course_id: ids.exploration };
    for (const edges of [[], [prerequisite, prerequisite], [prerequisite, reverse], [missing], [prerequisite, self]]) {
      expect(validateRecommendationGraph({ ...graph, edges }, context(0)).status).toBe("invalid");
    }
    const nodes = graph.nodes.map((node) => ({ ...node, position: 3 - node.position }));
    expect(validateRecommendationGraph({ ...graph, nodes }, context(0)).status).toBe("invalid");
  });

  it("rejects unrelated evidence and unrelated courses", () => {
    const input = context(0);
    input.evidence.push({ ref: "e4", kind: "completion", courseId: ids.external });
    input.courses.push({
      courseId: ids.external, courseVersionId: ids.externalVersion,
      title: "Computing Basics", inSpecialisation: false, prerequisiteCourseIds: [],
    });
    const graph = generated(input);
    expect(validateRecommendationGraph({ ...graph, evidence_refs: ["e4"] }, input).status).toBe("invalid");
    expect(validateRecommendationGraph({
      ...graph,
      nodes: [...graph.nodes, {
        course_id: ids.external, course_version_id: ids.externalVersion, position: 3,
        reason: "Study this course.", evidence_refs: [],
      }],
    }, input).status).toBe("invalid");
  });

  it("rejects duplicate prepared references and impossible topic counts", () => {
    const input = context(0);
    input.evidence.push({ ref: "e3", kind: "diagnostic", topics: [
      { name: "Iterating over records", correctCount: 4, questionCount: 3 },
    ] });
    expect(recommendationContextSchema.safeParse(input).success).toBe(false);
  });
});
