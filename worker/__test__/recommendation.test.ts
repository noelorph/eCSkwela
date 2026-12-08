import { expect, it, vi } from "vitest";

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
