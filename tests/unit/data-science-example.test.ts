import { expect, test } from "vitest";
import { buildDataScienceExample, dataScienceAssessmentPolicy, dataScienceCases } from "../fixtures/recommendations/data-science/example";

test("FR-PATH-01 maps stable lesson and topic keys into publishable assessments", () => {
  const sample = buildDataScienceExample({ rows: "loop-topic", mean: "mean-topic", groups: "group-topic" });
  expect(sample.foundations.questions).toHaveLength(4);
  expect(sample.exploration.questions).toHaveLength(4);
  expect(sample.diagnostic.questions).toHaveLength(3);
  for (const question of sample.diagnostic.questions) {
    expect(question.topic_ids).toEqual(["loop-topic"]);
  }
  for (const course of [sample.foundations, sample.exploration]) {
    const lessonIds = course.lessons.map(({ id }) => id);
    expect(course.lessons.every(({ required_for_completion }) => required_for_completion)).toBe(true);
    for (const question of course.questions) {
      expect(lessonIds).toContain(question.lesson_ids[0]);
      expect(question.options.map(({ id }) => id)).toContain(question.correct_option_id);
    }
  }
  expect(sample.foundations.questions[2].topic_ids).toEqual(["mean-topic"]);
});

test("FR-PATH-01 fixture answers yield the three review cases and the 75% completion boundary", () => {
  const sample = buildDataScienceExample({ rows: "loop-topic", mean: "mean-topic", groups: "group-topic" });
  const scores = dataScienceCases.map((student) => sample.diagnostic.questions.filter((question, index) =>
    question.correct_option_id === question.options[student.diagnosticAnswers[index] ? 0 : 1].id,
  ).length);
  expect(scores).toEqual([0, 3, 3]);

  const [, , completed] = dataScienceCases;
  const correct = sample.foundations.questions.filter((question, index) =>
    question.correct_option_id === question.options[completed.foundationsAnswers[index] ? 0 : 1].id,
  ).length;
  expect(correct).toBe(3);
  expect(dataScienceAssessmentPolicy).toEqual({
    version: 1, passing_percentage: 75, attempt_limit: 2, feedback: "immediate",
  });
  expect(dataScienceCases.map(({ sequence }) => sequence)).toEqual([
    ["foundations", "exploration"],
    ["foundations", "exploration"],
    ["exploration"],
  ]);
});
