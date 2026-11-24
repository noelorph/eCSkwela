"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canUseAssessmentDraft, readPublishedDiagnostic } from "@/src/lib/assessments/diagnostic";
import type { CourseActionState } from "@/src/lib/courses/action-state";
import { actionFailure, explicitBoolean, readSavedId, runCourseMutation } from "@/src/lib/courses/data-access";

const refreshCourse = "This course has changed. Reload the current version and try again.";
const refreshAnswers = "The saved answers have changed. Reload the attempt and review them before continuing.";
const courseForm = z.object({ course_id: z.uuid() });
const enrollmentForm = courseForm.extend({ enrollment_id: z.uuid() });
const attemptForm = z.object({
  attempt_id: z.uuid(),
  answer_revision: z.string().regex(/^(?:0|[1-9][0-9]*)$/).transform(Number).pipe(z.number().int().max(2_147_483_647)),
});
const optionalFormId = z.union([z.uuid(), z.literal("").transform(() => undefined)]).optional();
const navigationForm = attemptForm.extend({
  destination: z.union([z.literal("review"), z.uuid()]),
  question_id: optionalFormId,
  selected_option_id: optionalFormId,
}).refine(({ question_id, selected_option_id }) => !selected_option_id || Boolean(question_id));
const unavailableAttempt = { data: null, error: { code: "42501" } };

export async function setCourseBookmark(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", courseForm.extend({ saved: explicitBoolean }), form,
    "Check the course bookmark and try again.", refreshCourse,
    (client, input) => client.rpc("set_course_bookmark", { p_course_id: input.course_id, p_saved: input.saved }));
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/student/courses");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  return { status: "success", message: result.data ? "Course saved." : "Course removed from saved courses." };
}

export async function enrollInCourse(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", courseForm.extend({ version_id: z.uuid() }), form,
    "Select an available course version to enroll.", refreshCourse,
    (client, input) => client.rpc("enroll_in_course", {
      p_course_id: input.course_id,
      p_expected_version_id: input.version_id,
    }));
  if (result.status === "error") return result;
  const enrolledCourse = z.object({ course_id: z.uuid() });
  const envelope = z.union([enrolledCourse, z.tuple([enrolledCourse]).transform(([row]) => row)]);
  const enrollment = envelope.safeParse(result.data);
  if (!enrollment.success) {
    return actionFailure("UNAVAILABLE", "Enrollment could not be confirmed. Reload to check your course.");
  }
  revalidatePath("/student");
  revalidatePath("/student/courses");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  redirect(`/student/courses/${enrollment.data.course_id}/learn`);
}

export async function confirmLesson(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", enrollmentForm.extend({ lesson_id: z.uuid() }), form,
    "Select a lesson in this enrollment.", refreshCourse,
    (client, input) => client.rpc("confirm_lesson", { p_enrollment_id: input.enrollment_id, p_lesson_id: input.lesson_id }));
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  revalidatePath("/(account)/student/courses/[courseId]/progress", "page");
  return { status: "success", message: "Lesson marked complete." };
}

export async function recheckCourseCompletion(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", enrollmentForm, form,
    "Select an enrollment to check completion.", refreshCourse,
    (client, input) => client.rpc("verify_course_completion", { p_enrollment_id: input.enrollment_id }));
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  revalidatePath("/(account)/student/courses/[courseId]/progress", "page");
  if (!readSavedId(result.data)) {
    return actionFailure("UNAVAILABLE", "Completion could not be verified. Check your course requirements.");
  }
  return { status: "success", message: "Course completion verified." };
}

export async function startAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", enrollmentForm.extend({ version_id: z.uuid() }), form,
    "The assessment could not be started. Check the remaining attempts on your course.", refreshCourse,
    (client, input) => client.rpc("start_assessment_attempt", { p_enrollment_id: input.enrollment_id, p_version_id: input.version_id }));
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Assessment start could not be confirmed. Reload your course to resume.");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  redirect(`/student/attempts/${id}`);
}

export async function startDiagnostic(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", z.object({}), form,
    "The diagnostic is currently unavailable.", "The diagnostic has changed. Reload its overview to try again.",
    async (client) => {
      const version = await readPublishedDiagnostic(client);
      if (!version) return { data: null, error: { code: "55000" } };
      return client.rpc("start_assessment_attempt", { p_version_id: version.id });
    });
  if (result.status === "error") return result;
  const id = readSavedId(result.data);
  if (!id) return actionFailure("UNAVAILABLE", "Diagnostic start could not be confirmed. Reload its overview to resume.");
  revalidatePath("/student/diagnostic");
  redirect(`/student/attempts/${id}`);
}

export async function navigateAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", navigationForm, form,
    "Progress could not be saved. If the attempt was submitted, reload its result.", refreshAnswers,
    async (client, input) => {
      if (!await canUseAssessmentDraft(client, input.attempt_id)) return unavailableAttempt;
      return client.rpc("navigate_assessment_attempt", {
        p_attempt_id: input.attempt_id,
        p_expected_answer_revision: input.answer_revision,
        p_destination_question_id: input.destination === "review" ? undefined : input.destination,
        p_question_id: input.question_id,
        p_selected_option_id: input.selected_option_id,
      });
    });
  if (result.status === "error") return result;
  revalidatePath("/(account)/student/attempts/[attemptId]", "page");
  return { status: "success", message: "Progress saved." };
}

export async function submitAssessment(_previous: CourseActionState, form: FormData): Promise<CourseActionState> {
  const result = await runCourseMutation("student", attemptForm, form,
    "Answer every question before submitting the assessment.", refreshAnswers,
    async (client, input) => {
      if (!await canUseAssessmentDraft(client, input.attempt_id)) return unavailableAttempt;
      return client.rpc("finalize_assessment_attempt", {
        p_attempt_id: input.attempt_id, p_expected_answer_revision: input.answer_revision,
      });
    });
  if (result.status === "error") return result;
  revalidatePath("/student");
  revalidatePath("/student/diagnostic");
  revalidatePath("/(account)/student/attempts/[attemptId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]", "page");
  revalidatePath("/(account)/student/courses/[courseId]/learn", "page");
  revalidatePath("/(account)/student/courses/[courseId]/progress", "page");
  return { status: "success", message: "Assessment submitted." };
}
