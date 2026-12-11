import { afterEach, expect, it, vi } from "vitest";
import { mockLiveResponses } from "./mock-live-responses.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const foundationId = "10000000-0000-4000-8000-000000000001";
const explorationId = "10000000-0000-4000-8000-000000000002";
const claim = {
  id: "10000000-0000-4000-8000-000000000003",
  execution_token: "10000000-0000-4000-8000-000000000004",
  kind: "recommendation",
  claim_expires_at: new Date(Date.now() + 30_000).toISOString(),
  deadline_at: new Date(Date.now() + 60_000).toISOString(),
  refresher: true,
  context: {
    specialisationId: "10000000-0000-4000-8000-000000000005",
    courses: [
      { courseId: foundationId, courseVersionId: "10000000-0000-4000-8000-000000000006",
        title: "Python Foundations for Data Analysis", inSpecialisation: true, prerequisiteCourseIds: [] },
      { courseId: explorationId, courseVersionId: "10000000-0000-4000-8000-000000000007",
        title: "Exploratory Data Analysis with Python", inSpecialisation: true, prerequisiteCourseIds: [foundationId] },
    ],
    evidence: [
      { ref: "e1", kind: "diagnostic", topics: [] },
      { ref: "e2", kind: "completion", courseId: foundationId },
    ],
  },
};

it("FR-PATH-06 commits a labelled validated refresher after simulated spend settles", async () => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "granted" : true,
    error: null,
  }));
  await expect(processRecommendationClaim({ rpc }, claim, new AbortController().signal)).resolves.toBe(true);
  expect(rpc.mock.calls.map(([operation]) => operation)).toEqual([
    "reserve_recommendation_dispatch", "settle_ai_dispatch", "finish_recommendation_job",
  ]);
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", {
    p_job_id: claim.id, p_claim_token: claim.execution_token,
    p_outcome: {
      graph: expect.objectContaining({ explanation: expect.stringMatching(/^Mock AI: /), edges: [
        { from_course_id: foundationId, to_course_id: explorationId },
      ] }),
      optionalPracticeCourseIds: [foundationId],
    },
  });
});

it("FR-PATH-02 finishes with a coverage explanation when the reviewed sequence is unavailable", async () => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "granted" : true, error: null,
  }));
  await processRecommendationClaim({ rpc }, { ...claim, context: { ...claim.context, courses: [] } },
    new AbortController().signal);
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", {
    p_job_id: claim.id, p_claim_token: claim.execution_token,
    p_outcome: { failure: "invalid_input", message: expect.stringMatching(/^Mock AI: .*missing/) },
  });
});

it("FR-PATH-04 stores a failure when dispatch rejects a stale claim", async () => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "stale_draft" : true, error: null,
  }));
  await processRecommendationClaim({ rpc }, claim, new AbortController().signal);
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", expect.objectContaining({
    p_outcome: expect.objectContaining({ failure: "stale_draft" }),
  }));
});

it.each([false, true])("FR-PATH-03 validates live graph output before storing a preview (invalid=%s)", async (invalid) => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const graph = {
    schema_version: 1, specialisation_id: claim.context.specialisationId,
    nodes: [{
      course_id: explorationId,
      course_version_id: invalid ? foundationId : claim.context.courses[1].courseVersionId,
      position: 1, reason: "Verified Foundations completion satisfies the prerequisite.", evidence_refs: ["e2"],
    }],
    edges: [], explanation: "Start with Exploratory Data Analysis.", evidence_refs: ["e2"], catalogue_gaps: [],
  };
  const transport = mockLiveResponses({ recommendation: graph, coverageGap: null, optionalPracticeCourseIds: [] });
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "granted" : true, error: null,
  }));
  await expect(processRecommendationClaim({ rpc }, { ...claim, dispatch_mode: "live" }, new AbortController().signal))
    .resolves.toBe(true);
  expect(transport).toHaveBeenCalledTimes(2);
  expect(transport.mock.calls[1][1]?.body).toEqual(expect.stringContaining('"strict":true'));
  expect(rpc).toHaveBeenCalledWith("settle_live_ai_dispatch", expect.objectContaining({ p_job_id: claim.id }));
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", {
    p_job_id: claim.id, p_claim_token: claim.execution_token,
    p_outcome: invalid ? expect.objectContaining({ failure: "invalid_input" }) : { graph, optionalPracticeCourseIds: [] },
  });
});

it.each([
  [0, "Foundations addresses the observed iteration gap."],
  [3, "Mean calculation remains unassessed."],
] as const)("FR-PATH-04 preserves the prerequisite sequence for a released iteration score of %s", async (correctCount, reason) => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const context = {
    ...claim.context,
    evidence: [{ ref: "e1", kind: "diagnostic", topics: [{ name: "Iterating over records", correctCount, questionCount: 3 }] }],
  };
  const graph = {
    schema_version: 1, specialisation_id: context.specialisationId,
    nodes: context.courses.map((course, index) => ({
      course_id: course.courseId, course_version_id: course.courseVersionId,
      position: index + 1, reason: index === 0 ? reason : "Foundations is required first.", evidence_refs: ["e1"],
    })),
    edges: [{ from_course_id: foundationId, to_course_id: explorationId }],
    explanation: reason, evidence_refs: ["e1"], catalogue_gaps: [],
  };
  const transport = mockLiveResponses({ recommendation: graph, coverageGap: null, optionalPracticeCourseIds: [] });
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "granted" : true, error: null,
  }));
  await expect(processRecommendationClaim({ rpc }, {
    ...claim, context, dispatch_mode: "live", refresher: false,
  }, new AbortController().signal)).resolves.toBe(true);

  const body = JSON.parse(String(transport.mock.calls[1][1]?.body));
  expect(JSON.parse(body.input)).toEqual({ context, refresher: false });
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", {
    p_job_id: claim.id, p_claim_token: claim.execution_token, p_outcome: { graph, optionalPracticeCourseIds: [] },
  });
});

it("FR-PATH-04 keeps a late live response out of the saved path while settling its usage", async () => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const transport = mockLiveResponses({});
  const controller = new AbortController();
  transport.mockReset()
    .mockResolvedValueOnce(Response.json({ object: "response.input_tokens", input_tokens: 1000 }))
    .mockImplementationOnce(async () => {
      controller.abort();
      return Response.json({
        id: "resp_late", status: "completed", model: "gpt-6-luna", service_tier: "default",
        usage: { input_tokens: 1000, output_tokens: 250, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } },
      });
    });
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "granted" : true, error: null,
  }));
  await expect(processRecommendationClaim({ rpc }, { ...claim, dispatch_mode: "live" }, controller.signal)).resolves.toBe(false);
  expect(rpc.mock.calls.map(([operation]) => operation)).toEqual([
    "reserve_recommendation_dispatch", "settle_live_ai_dispatch",
  ]);
});

it("FR-PATH-04 counts but makes no paid submission when the catalogue became stale", async () => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const transport = mockLiveResponses({});
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "stale_draft" : true, error: null,
  }));
  await expect(processRecommendationClaim({ rpc }, { ...claim, dispatch_mode: "live" }, new AbortController().signal))
    .resolves.toBe(true);
  expect(transport).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", expect.objectContaining({
    p_outcome: expect.objectContaining({ failure: "stale_draft" }),
  }));
});

it("NFR-PERF-04 explains a live preview refusal without submitting to OpenAI", async () => {
  const { processRecommendationClaim } = await import("../recommendation.ts");
  const transport = mockLiveResponses({});
  const rpc = vi.fn(async (operation: string) => ({
    data: operation === "reserve_recommendation_dispatch" ? "dispatch_disabled" : true, error: null,
  }));
  await expect(processRecommendationClaim({ rpc }, { ...claim, dispatch_mode: "live" }, new AbortController().signal))
    .resolves.toBe(true);
  expect(transport).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenLastCalledWith("finish_recommendation_job", expect.objectContaining({
    p_outcome: {
      failure: "dispatch_disabled",
      message: "Live previews require an approved rehearsal case and an active spending budget.",
    },
  }));
});
