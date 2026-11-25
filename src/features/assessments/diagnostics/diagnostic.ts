import "server-only";

import { z } from "zod";
import { readAllCourseData, readCourseData } from "@/src/features/courses/course-reads";
import { readCourseAccess } from "@/src/features/accounts/access/course-access";

const diagnosticVersion = z.object({
  id: z.uuid(),
  question_count: z.number().int().positive(),
  topics: z.array(z.object({ topic_id: z.uuid(), name: z.string() })),
});
type DiagnosticResult = {
  id: string;
  attempt_number: number;
  submitted_at: string;
  correct_count: number;
  question_count: number;
};
type DiagnosticOverview = {
  version: z.infer<typeof diagnosticVersion> | null;
  inProgress: { id: string; attempt_number: number } | null;
  completed: DiagnosticResult[];
};

export async function readStudentDiagnostic(): Promise<DiagnosticOverview> {
  const access = await readCourseAccess("student");
  if (!access) return { version: null, inProgress: null, completed: [] };
  const { client, userId } = access;
  const [overview, attempts] = await Promise.all([
    client.rpc("student_diagnostic_overview").maybeSingle(),
    readAllCourseData((first, last) => client.from("assessment_attempts")
      .select("id, attempt_number, submitted_at, correct_count, question_count", { count: "exact" })
      .eq("student_id", userId).eq("purpose", "diagnostic")
      .order("submitted_at", { ascending: false, nullsFirst: true }).order("id").range(first, last)),
  ]);
  const completed = attempts.flatMap((attempt) => {
    const { id, attempt_number, submitted_at, correct_count, question_count } = attempt;
    return submitted_at && correct_count !== null && question_count !== null
      ? [{ id, attempt_number, submitted_at, correct_count, question_count }]
      : [];
  });
  const open = attempts.find((attempt) => !attempt.submitted_at);
  return {
    version: diagnosticVersion.nullable().parse(readCourseData(overview)),
    inProgress: open ? { id: open.id, attempt_number: open.attempt_number } : null,
    completed,
  };
}
