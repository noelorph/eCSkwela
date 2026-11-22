import "server-only";

import { z } from "zod";
import { readAuthorQuestions } from "@/src/lib/assessments/questions";
import { readDraftAssessmentPolicy } from "@/src/lib/assessments/course-policy";
import type { Tables } from "@/src/lib/supabase/database.types";
import { readAllCourseData, readCourseAccess, readCourseData } from "./data-access";

const courseSummaryFields = "id, course_id, title, summary, version_number, published_at, draft_revision";
const lessonFields = "id, position, title, body_markdown, required_for_completion";
const completionPolicy = z.object({ version: z.literal(1), lesson_confirmation: z.literal("student") });

export type OwnedCourseSummary = Pick<Tables<"course_versions">,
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
      .select(`id, availability, published:course_versions!courses_current_version_fkey(${courseSummaryFields}), drafts:course_versions!course_versions_course_id_fkey(${courseSummaryFields})`,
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

export async function readCourseDraft(versionId: string) {
  const access = await readCourseAccess("professor");
  if (!access || !z.uuid().safeParse(versionId).success) return null;
  const { client } = access;

  const courseResponse = await client.from("course_versions")
    .select(`${courseSummaryFields}, reviewed_revision, completion_policy, format, owner_course:courses!course_versions_course_id_fkey(availability,published:course_versions!courses_current_version_fkey(id,version_number))`)
    .eq("id", versionId)
    .maybeSingle();
  const courseRow = readCourseData(courseResponse);
  if (!courseRow || courseRow.format !== "text") return null;
  const { owner_course: ownerCourse, ...version } = courseRow;
  const publishedVersion = ownerCourse.published;
  const parsedCompletionPolicy = completionPolicy.safeParse(version.completion_policy);
  const course = { ...version, completion_policy: parsedCompletionPolicy.data ?? null };

  const [
    lessons, assessmentRows, topics, specialisations, catalogue,
    courseTopics, courseSpecialisations, prerequisites,
  ] = await Promise.all([
    readAllCourseData((first, last) => client.from("lessons").select(lessonFields, { count: "exact" })
      .eq("course_version_id", versionId).order("position").range(first, last)),
    readAllCourseData((first, last) => client.from("assessment_versions")
      .select("id, title, draft_revision, reviewed_revision, required_for_completion, policy", { count: "exact" })
      .eq("course_version_id", versionId).order("created_at").order("id").range(first, last)),
    readAllCourseData((first, last) => client.from("topics").select("id, name", { count: "exact" })
      .order("name").order("id").range(first, last)),
    readAllCourseData((first, last) => client.from("specialisations").select("id, name", { count: "exact" })
      .order("name").order("id").range(first, last)),
    readAllCourseData((first, last) => client.rpc("published_course_catalogue", undefined, { count: "exact" })
      .order("course_id").range(first, last)),
    readAllCourseData((first, last) => client.from("course_version_topics").select("topic_id", { count: "exact" })
      .eq("course_version_id", versionId).order("topic_id").range(first, last)),
    course.published_at === null
      ? readAllCourseData((first, last) => client.from("draft_course_specialisations")
        .select("specialisation_id", { count: "exact" }).eq("course_version_id", versionId)
        .order("specialisation_id").range(first, last))
      : publishedVersion?.id === versionId
        ? readAllCourseData((first, last) => client.from("course_specialisations")
          .select("specialisation_id", { count: "exact" }).eq("course_id", course.course_id)
          .order("specialisation_id").range(first, last))
        : [],
    readAllCourseData((first, last) => client.from("course_prerequisites")
      .select("prerequisite_course_id", { count: "exact" }).eq("course_version_id", versionId)
      .order("prerequisite_course_id").range(first, last)),
  ]);
  const assessments = await Promise.all(assessmentRows.map(async (assessment) => ({
    ...assessment,
    policy: readDraftAssessmentPolicy(assessment.policy),
    questions: await readAuthorQuestions(client, assessment.id),
  })));

  return {
    course,
    publishedVersion,
    availability: ownerCourse.availability,
    lessons,
    assessments,
    topicChoices: topics,
    specialisationChoices: specialisations,
    prerequisiteChoices: catalogue
      .filter((choice) => choice.course_id !== course.course_id)
      .map(({ course_id: id, title }) => ({ id, title }))
      .sort((first, second) => first.title.localeCompare(second.title)),
    topicIds: courseTopics.map((mapping) => mapping.topic_id),
    specialisationIds: courseSpecialisations.map((mapping) => mapping.specialisation_id),
    prerequisiteIds: prerequisites.map((mapping) => mapping.prerequisite_course_id),
    publicationChecks: {
      courseReviewed: course.reviewed_revision === course.draft_revision,
      lessonRequirementsSet: course.completion_policy !== null && lessons.length > 0 &&
        lessons.every((lesson) => lesson.required_for_completion !== null),
      assessmentReviewComplete: assessments.length > 0 &&
        assessments.every((assessment) => assessment.reviewed_revision === assessment.draft_revision),
    },
  };
}
