import "server-only";

import { readCourseAccess } from "@/src/features/accounts/access/queries/read-course-access.server";
import type { Tables } from "@/src/infrastructure/supabase/database.types";
import { readAllCourseData } from "../../shared/queries/course-reads.server";
import { COURSE_SUMMARY_FIELDS } from "./course-summary-fields";

type OwnedCourseSummary = Pick<Tables<"course_versions">,
  "id" | "course_id" | "title" | "summary" | "version_number" | "published_at" | "draft_revision">;

interface ProfessorCourse {
  id: string;
  availability: Tables<"courses">["availability"];
  draft: OwnedCourseSummary | null;
  published: OwnedCourseSummary | null;
  assessmentRevisions: Record<string, number>;
}

export async function listProfessorCourses(): Promise<ProfessorCourse[]> {
  const access = await readCourseAccess("professor");
  if (!access) return [];
  const { client } = access;
  const [courses, assessments] = await Promise.all([
    readAllCourseData((first, last) => client.from("courses")
      .select(`id, availability, published:course_versions!courses_current_version_fkey(${COURSE_SUMMARY_FIELDS}), drafts:course_versions!course_versions_course_id_fkey(${COURSE_SUMMARY_FIELDS})`,
        { count: "exact" })
      .eq("professor_id", access.userId)
      .is("drafts.published_at", null)
      .order("updated_at", { ascending: false }).order("id").range(first, last)),
    readAllCourseData((first, last) => client.from("assessment_versions")
      .select("id, course_version_id, draft_revision", { count: "exact" })
      .eq("purpose", "course").is("published_at", null).order("id").range(first, last)),
  ]);
  const assessmentsByCourse = Map.groupBy(assessments, ({ course_version_id }) => course_version_id);
  return courses.map(({ id, availability, published, drafts }) => {
    const draft = drafts[0] ?? null;
    const attachedAssessments = draft ? assessmentsByCourse.get(draft.id) ?? [] : [];
    return {
      id, availability, published, draft,
      assessmentRevisions: Object.fromEntries(attachedAssessments.map((assessment) =>
        [assessment.id, assessment.draft_revision])),
    };
  });
}
