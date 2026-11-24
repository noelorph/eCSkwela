import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readAssessmentPolicy, readDiagnosticPolicy } from "@/src/lib/assessments/course-policy";
import { readPublishedDiagnostic } from "@/src/lib/assessments/diagnostic";
import { readQuestions } from "@/src/lib/assessments/questions";
import { readAllCourseData, readCourseAccess, readCourseData } from "@/src/lib/courses/data-access";
import type { Database, Tables } from "@/src/lib/supabase/database.types";

const versionFields = "id, title, summary, version_number, format";
const lessonFields = "id, position, title, body_markdown, required_for_completion, video_file_id, caption_file_id, transcript_markdown";
const badgeFields = "completion_id, course_id, course_version_id, title, completed_at";
const enrollmentFields = "id, course_id, course_version_id";
const resultFields = "id, attempt_number, submitted_at, correct_count, question_count, passed";
const attemptEnrollment = "enrollment:enrollments!assessment_attempts_enrollment_id_student_id_course_versio_fkey";
const currentVersion = `version:course_versions!courses_current_version_fkey(${versionFields})`;
const pinnedVersion = `version:course_versions!enrollments_course_version_id_course_id_fkey(${versionFields})`;
const completionRelation = "completion:course_completions!course_completions_enrollment_id_student_id_course_id_cour_fkey(id)";
const activityRelations = `confirmations:lesson_progress!lesson_progress_enrollment_id_course_version_id_fkey(lesson_id),
  attempts:assessment_attempts!assessment_attempts_enrollment_id_student_id_course_versio_fkey(id)`;

type StudentCourse = Pick<Tables<"courses">, "id"> &
  Pick<Tables<"course_versions">, "title" | "summary" | "version_number"> &
  { version_id: string; saved: boolean; enrolled: boolean };
type SavedStudentCourse = StudentCourse | { id: string; unavailable: true };
type StudentEnrollment = Omit<StudentCourse, "saved" | "enrolled"> & {
  availability: Tables<"courses">["availability"];
  completed: boolean;
  started: boolean;
};
type StudentPrerequisite = { course_id: string; title: string | null; completed: boolean };
type StudentCourseDetails = StudentCourse & {
  availability: Tables<"courses">["availability"];
  enrollment: Pick<Tables<"enrollments">, "id" | "course_id" | "course_version_id"> | null;
  prerequisite_count: number;
  prerequisites: StudentPrerequisite[];
  started: boolean;
};
const badgeSchema = z.object({
  completion_id: z.uuid(),
  course_id: z.uuid(),
  course_version_id: z.uuid(),
  title: z.string(),
  completed_at: z.iso.datetime({ offset: true }),
});
type Badge = z.infer<typeof badgeSchema>;
type AttemptResult = Pick<Tables<"assessment_attempts">,
  "id" | "attempt_number" | "submitted_at" | "correct_count" | "question_count" | "passed">;
type CourseAttemptResult = AttemptResult & { assessment_title: string | null };
type StudentCourseProgress = {
  course: Pick<StudentCourseDetails, "id" | "version_id" | "title" | "version_number" | "availability">;
  enrollment_id: string;
  lessons: Array<Pick<Tables<"lessons">, "id" | "title"> & { confirmed: boolean }>;
  assessments: Array<Pick<Tables<"assessment_versions">, "id" | "title"> & { passed: boolean }>;
  prerequisites: StudentPrerequisite[];
  badge: Badge | null;
  results: CourseAttemptResult[];
  canRecheckCompletion: boolean;
  started: boolean;
};

function attemptResult({ id, attempt_number, submitted_at, correct_count, question_count, passed }: AttemptResult): AttemptResult {
  return { id, attempt_number, submitted_at, correct_count, question_count, passed };
}

export async function listStudentCourses(): Promise<StudentCourse[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;

  const courses = await readAllCourseData((first, last) => client.from("courses")
    .select(`id, ${currentVersion}, bookmarks:course_bookmarks(course_id), enrollments!enrollments_course_id_fkey(id)`,
      { count: "exact" })
    .eq("availability", "published").eq("bookmarks.student_id", userId).eq("enrollments.student_id", userId)
    .order("updated_at", { ascending: false }).order("id").range(first, last));
  return courses.flatMap(({ id, version, bookmarks, enrollments }) => version ? [{
    id,
    version_id: version.id,
    title: version.title,
    summary: version.summary,
    version_number: version.version_number,
    saved: bookmarks.length > 0,
    enrolled: enrollments.length > 0,
  }] : []);
}

export async function listStudentSavedCourses(): Promise<SavedStudentCourse[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const bookmarks = await readAllCourseData((first, last) => client.from("course_bookmarks")
    .select(`course_id, course:courses!course_bookmarks_course_id_fkey(
      ${currentVersion}, enrollments!enrollments_course_id_fkey(id)
    )`, { count: "exact" })
    .eq("student_id", userId).eq("course.availability", "published").eq("course.enrollments.student_id", userId)
    .order("created_at", { ascending: false }).order("course_id").range(first, last));
  return bookmarks.map(({ course_id, course }) => {
    if (!course?.version) return { id: course_id, unavailable: true };
    return {
      id: course_id,
      version_id: course.version.id,
      title: course.version.title,
      summary: course.version.summary,
      version_number: course.version.version_number,
      saved: true,
      enrolled: course.enrollments.length > 0,
    };
  });
}

export async function listStudentEnrollments(): Promise<StudentEnrollment[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const enrollments = await readAllCourseData((first, last) => client.from("enrollments")
    .select(`course_id, course:courses!enrollments_course_id_fkey(availability),
      ${pinnedVersion}, ${completionRelation}, ${activityRelations}`,
      { count: "exact" })
    .eq("student_id", userId).limit(1, { referencedTable: "confirmations" }).limit(1, { referencedTable: "attempts" })
    .order("enrolled_at", { ascending: false }).order("id").range(first, last));
  return enrollments.flatMap(({ course_id, course, version, completion, confirmations, attempts }) => course && version ? [{
    id: course_id,
    version_id: version.id,
    title: version.title,
    summary: version.summary,
    version_number: version.version_number,
    availability: course.availability,
    completed: completion.length > 0,
    started: confirmations.length > 0 || attempts.length > 0,
  }] : []);
}

async function readPrerequisites(
  client: SupabaseClient<Database>, userId: string, versionId: string,
): Promise<StudentPrerequisite[]> {
  const prerequisites = await readAllCourseData((first, last) => client.from("course_prerequisites")
    .select(`prerequisite_course_id, course:courses!course_prerequisites_prerequisite_course_id_fkey(
      ${currentVersion}, enrollments!enrollments_course_id_fkey(${pinnedVersion}, ${completionRelation})
    )`, { count: "exact" })
    .eq("course_version_id", versionId).eq("course.enrollments.student_id", userId)
    .order("prerequisite_course_id").range(first, last));
  return prerequisites.map(({ prerequisite_course_id, course }) => {
    const enrollment = course?.enrollments[0];
    return {
      course_id: prerequisite_course_id,
      title: enrollment?.version?.title ?? course?.version?.title ?? null,
      completed: (enrollment?.completion.length ?? 0) > 0,
    };
  });
}

export async function readStudentCourse(courseId: string): Promise<StudentCourseDetails | null> {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  return readStudentCourseDetails(access.client, access.userId, courseId);
}

async function readStudentCourseDetails(
  client: SupabaseClient<Database>, userId: string, courseId: string,
): Promise<StudentCourseDetails | null> {
  const [courseResponse, bookmarkResponse, enrollmentResponse] = await Promise.all([
    client.from("courses").select("id, availability, current_published_version_id").eq("id", courseId).maybeSingle(),
    client.from("course_bookmarks").select("course_id").eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
    client.from("enrollments").select(`${enrollmentFields}, ${activityRelations}`).eq("course_id", courseId)
      .eq("student_id", userId).limit(1, { referencedTable: "confirmations" }).limit(1, { referencedTable: "attempts" }).maybeSingle(),
  ]);
  const record = readCourseData(courseResponse);
  if (!record) return null;
  const bookmark = readCourseData(bookmarkResponse);
  const enrollment = readCourseData(enrollmentResponse);

  const versionId = enrollment?.course_version_id ?? record.current_published_version_id;
  if (!versionId) return null;
  const [versionResponse, prerequisites] = await Promise.all([
    client.from("course_versions").select(versionFields).eq("id", versionId)
      .eq("course_id", courseId).not("published_at", "is", null).maybeSingle(),
    readPrerequisites(client, userId, versionId),
  ]);
  const version = readCourseData(versionResponse);
  if (!version) return null;
  return {
    id: record.id,
    version_id: version.id,
    title: version.title,
    summary: version.summary,
    version_number: version.version_number,
    availability: record.availability,
    prerequisite_count: prerequisites.length,
    prerequisites,
    saved: bookmark !== null,
    enrolled: enrollment !== null,
    enrollment: enrollment ? {
      id: enrollment.id, course_id: enrollment.course_id, course_version_id: enrollment.course_version_id,
    } : null,
    started: Boolean(enrollment && (enrollment.confirmations.length > 0 || enrollment.attempts.length > 0)),
  };
}

export async function listStudentBadges(): Promise<Badge[]> {
  const access = await readCourseAccess("student");
  if (!access) return [];
  const { client, userId } = access;
  const badges = await readAllCourseData((first, last) => client.from("completion_badges").select(badgeFields, { count: "exact" })
    .eq("student_id", userId).order("completed_at", { ascending: false }).order("completion_id").range(first, last));
  return badgeSchema.array().parse(badges);
}

async function readStudentCourseBadge(client: SupabaseClient<Database>, userId: string, courseId: string): Promise<Badge | null> {
  const response = await client.from("completion_badges").select(badgeFields)
    .eq("course_id", courseId).eq("student_id", userId).maybeSingle();
  return badgeSchema.nullable().parse(readCourseData(response));
}

function remainingAttempts(limit: number | "unlimited" | undefined, attemptsStarted: number): number | null {
  return typeof limit === "number" ? Math.max(0, limit - attemptsStarted) : null;
}

async function readSubmittedCourseAttempts(client: SupabaseClient<Database>, userId: string, courseId: string) {
  return readAllCourseData((first, last) => client.from("assessment_attempts")
    .select(`${resultFields}, assessment_version_id, ${attemptEnrollment}!inner(course_id),
      assessment:assessment_versions!assessment_attempts_assessment_version_id_purpose_fkey(title)`, { count: "exact" })
    .eq("student_id", userId).eq("purpose", "course").eq("enrollment.course_id", courseId)
    .not("submitted_at", "is", null).order("submitted_at", { ascending: false }).order("id").range(first, last));
}

function courseAttemptResult(attempt: AttemptResult & { assessment: { title: string | null } | null }): CourseAttemptResult {
  return { ...attemptResult(attempt), assessment_title: attempt.assessment?.title ?? null };
}

export async function listStudentCourseAttemptResults(courseId: string): Promise<CourseAttemptResult[]> {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return [];
  const attempts = await readSubmittedCourseAttempts(access.client, access.userId, courseId);
  return attempts.map(courseAttemptResult);
}

export async function readStudentCourseProgress(courseId: string): Promise<StudentCourseProgress | null> {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  const { client, userId } = access;
  const details = await readStudentCourseDetails(client, userId, courseId);
  if (!details?.enrollment) return null;
  const { id, version_id, title, version_number, availability, enrollment, prerequisites, started } = details;
  const [badge, attempts] = await Promise.all([
    readStudentCourseBadge(client, userId, courseId),
    readSubmittedCourseAttempts(client, userId, courseId),
  ]);
  const base = {
    course: { id, version_id, title, version_number, availability },
    enrollment_id: enrollment.id,
    prerequisites,
    badge,
    results: attempts.map(courseAttemptResult),
    started,
  };
  if (availability !== "published" && availability !== "archived") {
    return { ...base, lessons: [], assessments: [], canRecheckCompletion: false };
  }

  const [requiredLessons, confirmations, requiredAssessments] = await Promise.all([
    readAllCourseData((first, last) => client.from("lessons").select("id, title", { count: "exact" })
      .eq("course_version_id", version_id).eq("required_for_completion", true).order("position").range(first, last)),
    readAllCourseData((first, last) => client.from("lesson_progress").select("lesson_id", { count: "exact" })
      .eq("enrollment_id", enrollment.id).order("lesson_id").range(first, last)),
    readAllCourseData((first, last) => client.from("assessment_versions").select("id, title", { count: "exact" })
      .eq("course_version_id", version_id).eq("required_for_completion", true).not("published_at", "is", null)
      .order("created_at").order("id").range(first, last)),
  ]);
  const confirmed = new Set(confirmations.map(({ lesson_id }) => lesson_id));
  const passed = new Set(attempts.filter((attempt) => attempt.passed === true).map(({ assessment_version_id }) => assessment_version_id));
  const lessons = requiredLessons.map((lesson) => ({ ...lesson, confirmed: confirmed.has(lesson.id) }));
  const assessments = requiredAssessments.map((assessment) => ({ ...assessment, passed: passed.has(assessment.id) }));
  return {
    ...base,
    lessons,
    assessments,
    canRecheckCompletion: !badge && lessons.every((lesson) => lesson.confirmed) &&
      assessments.every((assessment) => assessment.passed) && prerequisites.every((prerequisite) => prerequisite.completed),
  };
}

export async function readStudentStudy(courseId: string) {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(courseId).success) return null;
  const { client, userId } = access;
  const [courseResponse, enrollmentResponse] = await Promise.all([
    client.from("courses").select("id, availability").eq("id", courseId)
      .in("availability", ["published", "archived"]).maybeSingle(),
    client.from("enrollments").select(enrollmentFields)
      .eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
  ]);
  const course = readCourseData(courseResponse);
  const enrollment = readCourseData(enrollmentResponse);
  if (!course || !enrollment) return null;

  const versionId = enrollment.course_version_id;
  const [versionResponse, lessons, progress, assessments, attempts, badge, prerequisites] =
    await Promise.all([
      client.from("course_versions").select(versionFields).eq("id", versionId)
        .eq("course_id", courseId).not("published_at", "is", null).maybeSingle(),
      readAllCourseData((first, last) => client.from("lessons").select(lessonFields, { count: "exact" })
        .eq("course_version_id", versionId).order("position").range(first, last)),
      readAllCourseData((first, last) => client.from("lesson_progress").select("lesson_id", { count: "exact" })
        .eq("enrollment_id", enrollment.id).order("lesson_id").range(first, last)),
      readAllCourseData((first, last) => client.from("assessment_versions")
        .select("id, title, required_for_completion, policy, questions(count)", { count: "exact" })
        .eq("course_version_id", versionId).not("published_at", "is", null)
        .order("created_at").order("id").range(first, last)),
      readAllCourseData((first, last) => client.from("assessment_attempts")
        .select(`${resultFields}, assessment_version_id`, { count: "exact" })
        .eq("enrollment_id", enrollment.id).eq("student_id", userId)
        .order("attempt_number", { ascending: false }).order("id").range(first, last)),
      readStudentCourseBadge(client, userId, courseId),
      readPrerequisites(client, userId, versionId),
    ]);
  const version = readCourseData(versionResponse);
  if (!version) return null;
  const confirmed = new Set(progress.map((row) => row.lesson_id));
  const resumeLesson = lessons.find((lesson) => lesson.required_for_completion && !confirmed.has(lesson.id)) ?? lessons[0];
  const attemptsByAssessment = Map.groupBy(attempts, ({ assessment_version_id }) => assessment_version_id);

  return {
    course: {
      id: course.id, version_id: version.id, title: version.title,
      version_number: version.version_number, format: version.format,
    },
    prerequisite_count: prerequisites.length,
    prerequisites,
    enrollment,
    resume_lesson_id: resumeLesson?.id ?? null,
    lessons: lessons.map((lesson) => ({ ...lesson, confirmed: confirmed.has(lesson.id) })),
    assessments: assessments.map((assessment) => {
      const assessmentAttempts = attemptsByAssessment.get(assessment.id) ?? [];
      const latest = assessmentAttempts[0];
      const policy = readAssessmentPolicy(assessment.policy);
      return {
        id: assessment.id,
        title: assessment.title,
        required_for_completion: assessment.required_for_completion,
        question_count: assessment.questions[0]?.count ?? 0,
        policy,
        remaining_attempts: remainingAttempts(policy?.attempt_limit, latest?.attempt_number ?? 0),
        attempt_id: latest?.id ?? null,
        in_progress: latest?.submitted_at === null,
        passed: assessmentAttempts.some((attempt) => attempt.passed === true),
        results: assessmentAttempts.filter(({ submitted_at }) => submitted_at).map(attemptResult),
      };
    }),
    badge,
  };
}

export async function readStudentAttempt(attemptId: string) {
  const access = await readCourseAccess("student");
  if (!access || !z.uuid().safeParse(attemptId).success) return null;
  const { client, userId } = access;

  const attemptResponse = await client.from("assessment_attempts")
    .select(`${resultFields}, purpose, assessment_version_id, resume_position, enrollment_id, answer_revision`)
    .eq("id", attemptId).eq("student_id", userId).maybeSingle();
  const attempt = readCourseData(attemptResponse);
  if (!attempt || (attempt.purpose !== "course" && attempt.purpose !== "diagnostic")) return null;

  const [assessmentResponse, enrollmentResponse] = await Promise.all([
    client.from("assessment_versions").select("id, assessment_id, title, policy")
      .eq("id", attempt.assessment_version_id).maybeSingle(),
    attempt.enrollment_id ? client.from("enrollments")
      .select("course_id, course:courses!enrollments_course_id_fkey(availability)")
      .eq("id", attempt.enrollment_id).eq("student_id", userId).maybeSingle() : null,
  ]);
  const assessment = readCourseData(assessmentResponse);
  const enrollment = enrollmentResponse && readCourseData(enrollmentResponse);
  if (!assessment || (attempt.purpose === "course" && !enrollment?.course)) return null;
  const diagnostic = attempt.purpose === "diagnostic";
  const coursePolicy = diagnostic ? null : readAssessmentPolicy(assessment.policy);
  const policy = diagnostic ? readDiagnosticPolicy(assessment.policy) : coursePolicy;
  const canStudyCourse = enrollment?.course?.availability === "published" || enrollment?.course?.availability === "archived";
  const latestResponse = canStudyCourse && coursePolicy ? await client.from("assessment_attempts")
    .select("attempt_number")
    .eq("assessment_version_id", attempt.assessment_version_id).eq("student_id", userId)
    .order("attempt_number", { ascending: false }).limit(1).maybeSingle() : null;
  const latest = latestResponse && readCourseData(latestResponse);
  const remaining = remainingAttempts(coursePolicy?.attempt_limit, latest?.attempt_number ?? attempt.attempt_number);
  const base = {
    attempt: attemptResult(attempt),
    answer_revision: attempt.answer_revision,
    assessment: { id: assessment.id, title: assessment.title, policy },
    purpose: attempt.purpose,
    course_id: enrollment?.course_id ?? null,
    remaining_attempts: diagnostic || (canStudyCourse && coursePolicy) ? remaining : "unavailable" as const,
    can_retry: Boolean(canStudyCourse && coursePolicy && attempt.passed === false && remaining !== 0),
  };

  if (attempt.submitted_at) {
    const [allowedFeedback, topicRows] = await Promise.all([
      // The protected RPC yields rows in the order of the pinned assessment questions.
      readAllCourseData((first, last) => client.rpc("assessment_feedback", { p_attempt_id: attemptId }, { count: "exact" })
        .range(first, last)),
      diagnostic ? readAllCourseData((first, last) => client.from("attempt_topic_results")
        .select("topic_id, correct_count, question_count, topic:topics(name)", { count: "exact" })
        .eq("attempt_id", attemptId).order("topic_id").range(first, last)) : [],
    ]);
    const feedback = allowedFeedback.map(({
      question_id, prompt, correct_option_text, selected_option_text, explanation,
    }) => ({ question_id, prompt, correct_option_text, selected_option_text, explanation }));
    const topics = topicRows.flatMap(({ topic, ...result }) => topic ? [{ name: topic.name, ...result }] : [])
      .sort((left, right) => left.name.localeCompare(right.name));
    return { ...base, questions: [], feedback, topics, position: null, can_continue: false };
  }

  const canContinue = diagnostic
    ? (await readPublishedDiagnostic(client))?.assessment_id === assessment.assessment_id
    : canStudyCourse;
  if (!canContinue) {
    return { ...base, questions: [], feedback: [], topics: [], position: null, can_continue: false };
  }

  const [questions, savedAnswers] = await Promise.all([
    readQuestions(client, assessment.id),
    readAllCourseData((first, last) => client.from("attempt_answers")
      .select("question_id, selected_option_id", { count: "exact" })
      .eq("attempt_id", attemptId).order("question_id").range(first, last)),
  ]);
  const answers = new Map(savedAnswers.map((answer) => [answer.question_id, answer.selected_option_id]));
  const position = attempt.resume_position === 0
    ? "review"
    : questions.find((question) => question.position === attempt.resume_position)?.id ?? null;
  return {
    ...base,
    questions: questions.map((question) => ({
      ...question, selected_option_id: answers.get(question.id) ?? null,
    })),
    feedback: [],
    topics: [],
    position,
    can_continue: questions.length > 0,
  };
}
