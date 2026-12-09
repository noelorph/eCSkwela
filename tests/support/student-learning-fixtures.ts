import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { courseAssessmentPolicy } from "@/src/features/assessments/schemas/assessment-policy.schema";
import type { Database } from "@/src/infrastructure/supabase/database.types";

type FixtureClient = SupabaseClient<Database>;
const draftSchema = z.object({ id: z.uuid(), draft_revision: z.number().int() });
const courseSchema = draftSchema.extend({ course_id: z.uuid(), title: z.string(), summary: z.string() });

type FixtureQuestion = {
  id: string;
  type: string;
  position: number;
  prompt: string;
  options: { id: string; position: number; text: string }[];
  topic_ids: string[];
  correct_option_id: string;
  explanation: string;
};

type FixtureAssessment = {
  content?: {
    summary: string;
    lessonIds: Record<string, string>;
    questionKeys: string[];
    lessons: { id: string; title: string; position: number; body_markdown: string; required_for_completion: boolean }[];
    questions: (FixtureQuestion & { lesson_ids: string[] })[];
  };
  specialisationId?: string;
  topicIds?: string[];
  policy?: z.infer<typeof courseAssessmentPolicy>;
  topicId?: string;
  questionCount?: number;
  required?: boolean;
};

export function fixtureRow<T>(result: { data: unknown; error: { code: string; message: string } | null }, schema: z.ZodType<T>): T {
  if (result.error) throw new Error(`Student learning fixture operation failed (${result.error.code}): ${result.error.message}`);
  return schema.parse(Array.isArray(result.data) ? result.data[0] : result.data);
}

function draftArgs(draft: z.infer<typeof draftSchema>) {
  return { p_version_id: draft.id, p_expected_revision: draft.draft_revision };
}

async function publishFixtureCourse(client: FixtureClient, course: z.infer<typeof courseSchema>, assessment: z.infer<typeof draftSchema>) {
  fixtureRow(await client.rpc("review_course_draft", draftArgs(course)), courseSchema);
  fixtureRow(await client.rpc("review_assessment_draft", draftArgs(assessment)), draftSchema);
  return fixtureRow(await client.rpc("publish_course", {
    ...draftArgs(course), p_expected_assessment_revisions: { [assessment.id]: assessment.draft_revision },
  }), courseSchema);
}

export async function publishStudentCourse(
  client: FixtureClient, title: string, prerequisiteIds: string[] = [], fixture: FixtureAssessment = {},
) {
  const lessons = fixture.content?.lessons ?? [
    { id: randomUUID(), title: "Learning foundations", position: 1, body_markdown: "Start with **fundamentals**.", required_for_completion: true },
    { id: randomUUID(), title: "Guided practice", position: 2, body_markdown: "Practise the first example.", required_for_completion: true },
    { id: randomUUID(), title: "Further reading", position: 3, body_markdown: "Explore other examples.", required_for_completion: false },
  ];
  const questions = fixture.content?.questions ?? Array.from({ length: fixture.questionCount ?? 1 }, (_, index) => ({
    id: randomUUID(),
    type: "true_false",
    position: index + 1,
    prompt: index === 0 ? "Can practice reinforce a concept?" : `Course fixture question ${index + 1}`,
    options: [
      { id: randomUUID(), position: 1, text: "True" },
      { id: randomUUID(), position: 2, text: "False" },
    ],
    lesson_ids: [lessons[0].id],
    topic_ids: fixture.topicId ? [fixture.topicId] : [],
  })).map((question) => ({
    ...question, correct_option_id: question.options[0].id, explanation: `Fixture explanation ${question.position}`,
  }));
  const draft = fixtureRow(await client.rpc("create_course_draft", { p_title: title }), draftSchema);
  const course = fixtureRow(await client.rpc("save_course_draft", {
    ...draftArgs(draft), p_changes: {
      summary: fixture.content?.summary ?? "Build confidence with short lessons and guided practice.",
      specialisation_ids: fixture.specialisationId ? [fixture.specialisationId] : [],
      topic_ids: fixture.topicIds ?? [],
      lessons, prerequisite_course_ids: prerequisiteIds,
      completion_policy: { version: 1, lesson_confirmation: "student" },
    },
  }), courseSchema);
  const assessmentDraft = fixtureRow(await client.rpc("create_assessment_draft", {
    p_course_version_id: course.id, p_expected_revision: course.draft_revision,
    p_request_key: randomUUID(),
  }), draftSchema);
  const assessment = fixtureRow(await client.rpc("save_assessment_draft", {
    ...draftArgs(assessmentDraft), p_changes: {
      title: fixture.content ? "Course assessment" : "Understanding the foundations", required_for_completion: fixture.required ?? false,
      policy: fixture.policy ?? { version: 1, passing_percentage: 100, attempt_limit: 2, feedback: "immediate" },
      questions,
    },
  }), draftSchema);
  const published = await publishFixtureCourse(client, course, assessment);
  return {
    ...published, lessons, questions, assessmentId: assessment.id,
    lessonIds: fixture.content?.lessonIds, questionKeys: fixture.content?.questionKeys,
    questionId: questions[0].id, correctOptionId: questions[0].correct_option_id,
  };
}

export async function publishDiagnosticFixture(
  client: FixtureClient, title: string, topicId: string, content?: FixtureQuestion[], feedback: "never" | "immediate" = "never",
) {
  const draft = fixtureRow(await client.rpc("create_diagnostic_draft"), draftSchema);
  const questions = content ?? Array.from({ length: 3 }, (_, index) => ({
    id: randomUUID(),
    type: "true_false",
    position: index + 1,
    prompt: `Diagnostic fixture question ${index + 1}`,
    options: [
      { id: randomUUID(), position: 1, text: "True" },
      { id: randomUUID(), position: 2, text: "False" },
    ],
    topic_ids: [topicId],
  })).map((question) => ({
    ...question, correct_option_id: question.options[0].id, explanation: `Diagnostic fixture explanation ${question.position}`,
  }));
  const saved = fixtureRow(await client.rpc("save_assessment_draft", {
    ...draftArgs(draft), p_changes: { title, questions, policy: { version: 1, feedback } },
  }), draftSchema);
  fixtureRow(await client.rpc("review_assessment_draft", draftArgs(saved)), draftSchema);
  const published = fixtureRow(await client.rpc("publish_diagnostic", draftArgs(saved)), draftSchema);
  return { ...published, questions };
}

export async function reviseStudentCourse(client: FixtureClient, published: z.infer<typeof courseSchema>, title: string) {
  const draft = fixtureRow(await client.rpc("revise_course", {
    p_course_id: published.course_id, p_expected_published_version_id: published.id,
  }), draftSchema);
  const course = fixtureRow(await client.rpc("save_course_draft", {
    ...draftArgs(draft), p_changes: { title },
  }), courseSchema);
  const assessment = fixtureRow(await client.from("assessment_versions").select("id, draft_revision")
    .eq("course_version_id", course.id).single(), draftSchema);
  const version = await publishFixtureCourse(client, course, assessment);
  const { data: lessons, error } = await client.from("lessons").select("id, title, required_for_completion")
    .eq("course_version_id", version.id).order("position");
  if (error) throw new Error("Could not read the revised learning fixture lessons.");
  return { ...version, lessons };
}
