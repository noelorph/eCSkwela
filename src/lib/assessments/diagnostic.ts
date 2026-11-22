import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readAllCourseData, readCourseAccess, readCourseData } from "@/src/lib/courses/data-access";
import type { Database, Tables } from "@/src/lib/supabase/database.types";
import { readDiagnosticPolicy } from "./course-policy";

const diagnosticVersion = "version:assessment_versions!assessment_attempts_assessment_version_id_purpose_fkey(assessment_id)";
type PublishedDiagnostic = Pick<Tables<"assessment_versions">, "id" | "assessment_id">;
type DiagnosticTopic = { topic_id: string; name: string };
type DiagnosticResult = {
  id: string;
  attempt_number: number;
  submitted_at: string;
  correct_count: number;
  question_count: number;
};
type DiagnosticOverview = {
  version: { id: string; question_count: number; topics: DiagnosticTopic[] } | null;
  inProgress: { id: string; attempt_number: number } | null;
  completed: DiagnosticResult[];
};

export async function readPublishedDiagnostic(client: SupabaseClient<Database>): Promise<PublishedDiagnostic | null> {
  const reference = z.uuid().safeParse(process.env.ECSKWELA_DIAGNOSTIC_ASSESSMENT_ID);
  if (!reference.success) return null;

  const response = await client.from("assessment_versions")
    .select("id, assessment_id, policy, draft_revision, reviewed_revision")
    .eq("assessment_id", reference.data).eq("purpose", "diagnostic").not("published_at", "is", null)
    .order("version_number", { ascending: false }).limit(1).maybeSingle();
  const current = readCourseData(response);
  if (!current || current.reviewed_revision !== current.draft_revision || !readDiagnosticPolicy(current.policy)) return null;
  return { id: current.id, assessment_id: current.assessment_id };
}

export async function canUseAssessmentDraft(client: SupabaseClient<Database>, attemptId: string): Promise<boolean> {
  const response = await client.from("assessment_attempts")
    .select(`purpose, submitted_at, ${diagnosticVersion}`)
    .eq("id", attemptId).maybeSingle();
  const attempt = readCourseData(response);
  if (!attempt) return false;
  if (attempt.submitted_at || attempt.purpose === "course") return true;
  const current = await readPublishedDiagnostic(client);
  return Boolean(current && current.assessment_id === attempt.version?.assessment_id);
}

export async function readStudentDiagnostic(): Promise<DiagnosticOverview> {
  const access = await readCourseAccess("student");
  if (!access) return { version: null, inProgress: null, completed: [] };
  const { client, userId } = access;
  const [published, attempts] = await Promise.all([
    readPublishedDiagnostic(client),
    readAllCourseData((first, last) => client.from("assessment_attempts")
      .select(`id, attempt_number, submitted_at, correct_count, question_count, ${diagnosticVersion}`, { count: "exact" })
      .eq("student_id", userId).eq("purpose", "diagnostic")
      .order("submitted_at", { ascending: false, nullsFirst: true }).order("id").range(first, last)),
  ]);
  const completed = attempts.flatMap((attempt) => {
    const { id, attempt_number, submitted_at, correct_count, question_count } = attempt;
    return submitted_at && correct_count !== null && question_count !== null
      ? [{ id, attempt_number, submitted_at, correct_count, question_count }]
      : [];
  });
  if (!published) return { version: null, inProgress: null, completed };

  const [questionCount, topics] = await Promise.all([
    client.from("questions").select("id", { count: "exact", head: true }).eq("assessment_version_id", published.id),
    readAllCourseData((first, last) => client.rpc("diagnostic_topics", { p_version_id: published.id }, { count: "exact" })
      .order("name").order("topic_id").range(first, last)),
  ]);
  readCourseData(questionCount);
  const count = questionCount.count ?? 0;
  if (!count || !topics.length) return { version: null, inProgress: null, completed };
  const open = attempts.find((attempt) => !attempt.submitted_at && attempt.version?.assessment_id === published.assessment_id);
  return {
    version: { id: published.id, question_count: count, topics },
    inProgress: open ? { id: open.id, attempt_number: open.attempt_number } : null,
    completed,
  };
}
