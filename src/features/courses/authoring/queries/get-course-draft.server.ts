import "server-only";

import { z } from "zod";
import { readCourseAccess, type CourseClient } from "@/src/features/accounts/access/queries/read-course-access.server";
import { readAuthorQuestions } from "@/src/features/assessments/queries/get-assessment-questions.server";
import { readDraftAssessmentPolicy } from "@/src/features/assessments/schemas/assessment-policy.schema";
import { readAllCourseData, readCourseData } from "../../shared/queries/course-reads.server";
import { completionPolicySchema, ownedLessonSourcesSchema } from "../schemas/course-draft-response.schema";
import { COURSE_SUMMARY_FIELDS } from "./course-summary-fields";

const LESSON_FIELDS = "id, position, title, body_markdown, required_for_completion, video_file_id, caption_file_id, transcript_markdown";

async function readDraftChoices(client: CourseClient, currentCourseId?: string) {
  const [topicChoices, specialisationChoices, catalogue] = await Promise.all([
    readAllCourseData((first, last) => client.from("topics").select("id, name", { count: "exact" })
      .order("name").order("id").range(first, last)),
    readAllCourseData((first, last) => client.from("specialisations").select("id, name", { count: "exact" })
      .order("name").order("id").range(first, last)),
    readAllCourseData((first, last) => client.rpc("published_course_catalogue", undefined, { count: "exact" })
      .order("course_id").range(first, last)),
  ]);
  return {
    topicChoices,
    specialisationChoices,
    prerequisiteChoices: catalogue
      .filter((choice) => choice.course_id !== currentCourseId)
      .map(({ course_id: id, title }) => ({ id, title }))
      .sort((first, second) => first.title.localeCompare(second.title)),
  };
}

export async function readCourseDraftChoices() {
  const access = await readCourseAccess("professor");
  if (!access) return null;
  return { professorId: access.userId, ...await readDraftChoices(access.client) };
}

export async function readCourseDraft(versionId: string) {
  const access = await readCourseAccess("professor");
  if (!access || !z.uuid().safeParse(versionId).success) return null;
  const { client } = access;

  const courseResponse = await client.from("course_versions")
    .select(`${COURSE_SUMMARY_FIELDS}, reviewed_revision, completion_policy, format, owner_course:courses!course_versions_course_id_fkey(availability,published:course_versions!courses_current_version_fkey(id,version_number))`)
    .eq("id", versionId)
    .maybeSingle();
  const courseRow = readCourseData(courseResponse);
  if (!courseRow) return null;
  const { owner_course: ownerCourse, ...version } = courseRow;
  const publishedVersion = ownerCourse.published;
  const parsedCompletionPolicy = completionPolicySchema.safeParse(version.completion_policy);
  const course = { ...version, completion_policy: parsedCompletionPolicy.data ?? null };

  const [
    lessons, assessmentRows, choices,
    courseTopics, courseSpecialisations, prerequisites, sources,
  ] = await Promise.all([
    readAllCourseData((first, last) => client.from("lessons").select(LESSON_FIELDS, { count: "exact" })
      .eq("course_version_id", versionId).order("position").range(first, last)),
    readAllCourseData((first, last) => client.from("assessment_versions")
      .select("id, title, draft_revision, reviewed_revision, required_for_completion, policy, passing_percentage_text:policy->>passing_percentage", { count: "exact" })
      .eq("course_version_id", versionId).order("created_at").order("id").range(first, last)),
    readDraftChoices(client, course.course_id),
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
    course.format === "text" && course.published_at === null
      ? client.rpc("owned_lesson_sources", { p_version_id: versionId })
        .then((response) => ownedLessonSourcesSchema.parse(readCourseData(response)))
      : [],
  ]);
  const assessments = await Promise.all(assessmentRows.map(async ({ policy, passing_percentage_text, ...assessment }) => ({
    ...assessment,
    policy: readDraftAssessmentPolicy(policy, passing_percentage_text),
    questions: await readAuthorQuestions(client, assessment.id),
  })));

  return {
    professorId: access.userId,
    course,
    publishedVersion,
    availability: ownerCourse.availability,
    lessons,
    lessonSources: { ...Object.groupBy(sources, (source) => source.lesson_id) },
    assessments,
    ...choices,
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
