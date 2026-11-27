import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/src/infrastructure/supabase/database.types";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";
import type { DraftQuestionInput } from "../schemas/assessment-draft.schema";

type Option = Pick<Tables<"question_options">, "id" | "position" | "text">;
type CourseQuestion = Pick<Tables<"questions">, "id" | "position" | "prompt" | "type"> & { options: Option[] };
type AuthorQuestion = DraftQuestionInput & { position: number; options: Option[] };

export async function readQuestions(client: SupabaseClient<Database>, versionId: string): Promise<CourseQuestion[]> {
  const [questions, options] = await Promise.all([
    readAllCourseData((first, last) => client.from("questions").select("id, position, prompt, type", { count: "exact" })
      .eq("assessment_version_id", versionId).order("position").range(first, last)),
    readAllCourseData((first, last) => client.from("question_options")
      .select("id, question_id, position, text, question:questions!inner(assessment_version_id)", { count: "exact" })
      .eq("question.assessment_version_id", versionId).order("question_id").order("position").range(first, last)),
  ]);
  const optionsByQuestion = Map.groupBy(options, ({ question_id }) => question_id);
  return questions.map((question) => ({
    ...question,
    options: (optionsByQuestion.get(question.id) ?? []).map(({ id, position, text }) => ({ id, position, text })),
  }));
}

export async function readAuthorQuestions(
  client: SupabaseClient<Database>, versionId: string,
): Promise<AuthorQuestion[]> {
  const [questions, topics, lessons, keys] = await Promise.all([
    readQuestions(client, versionId),
    readAllCourseData((first, last) => client.from("question_topics")
      .select("question_id, topic_id, question:questions!inner(assessment_version_id)", { count: "exact" })
      .eq("question.assessment_version_id", versionId).order("question_id").order("topic_id").range(first, last)),
    readAllCourseData((first, last) => client.from("question_lesson_refs")
      .select("question_id, lesson_id", { count: "exact" })
      .eq("assessment_version_id", versionId).order("question_id").order("lesson_id").range(first, last)),
    readAllCourseData((first, last) => client.rpc("assessment_author_keys", { p_version_id: versionId }, { count: "exact" })
      .order("question_id").range(first, last)),
  ]);
  const keysByQuestion = new Map(keys.map((key) => [key.question_id, key]));
  const topicsByQuestion = Map.groupBy(topics, ({ question_id }) => question_id);
  const lessonsByQuestion = Map.groupBy(lessons, ({ question_id }) => question_id);
  return questions.map((question) => ({
    ...question,
    type: question.type === "multiple_choice" || question.type === "true_false" ? question.type : null,
    topic_ids: (topicsByQuestion.get(question.id) ?? []).map((topic) => topic.topic_id),
    lesson_ids: (lessonsByQuestion.get(question.id) ?? []).map((lesson) => lesson.lesson_id),
    correct_option_id: keysByQuestion.get(question.id)?.correct_option_id ?? null,
    explanation: keysByQuestion.get(question.id)?.explanation ?? null,
  }));
}
