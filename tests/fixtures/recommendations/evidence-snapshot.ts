// Synthetic evidence for the issue #19 handoff. References resolve within this snapshot.
const recordedAt = "2026-12-08T03:00:00+00:00";
const topicId = "00000000-0000-4000-8000-000000000001";
const courseId = "00000000-0000-4000-8000-000000000002";
const courseVersionId = "00000000-0000-4000-8000-000000000003";

export const evidenceSnapshotFixture = {
  version: 1,
  prepared_at: "2026-12-08T04:00:00+00:00",
  entries: [
    {
      kind: "interest", ref: "e1", recorded_at: recordedAt,
      source_id: "00000000-0000-4000-8000-000000000004",
      text: "Build tools for a local community", topic_id: null,
    },
    {
      kind: "claimed_skill", ref: "e2", recorded_at: recordedAt,
      source_id: "00000000-0000-4000-8000-000000000005",
      text: "I have used Git in group projects", topic_id: topicId,
    },
    {
      kind: "diagnostic", ref: "e3", recorded_at: recordedAt,
      source_id: "00000000-0000-4000-8000-000000000006",
      assessment_version_id: "00000000-0000-4000-8000-000000000007",
      correct_count: 0, question_count: 2,
      topic_results: [{ topic_id: "00000000-0000-4000-8000-000000000008", correct_count: 0, question_count: 2 }],
    },
    {
      kind: "course_assessment", ref: "e4", recorded_at: recordedAt,
      source_id: "00000000-0000-4000-8000-000000000009",
      assessment_id: "00000000-0000-4000-8000-000000000010",
      assessment_version_id: "00000000-0000-4000-8000-000000000011",
      course_id: courseId, course_version_id: courseVersionId,
      correct_count: 1, question_count: 3, passed: false, topic_results: [],
    },
    {
      kind: "completion", ref: "e5", recorded_at: "2026-12-01T03:00:00+00:00",
      source_id: "00000000-0000-4000-8000-000000000012",
      course_id: courseId, course_version_id: courseVersionId,
    },
  ],
} as const;
