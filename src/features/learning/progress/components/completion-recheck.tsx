import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";
import { recheckCourseCompletion } from "../actions/recheck-course-completion";

export function CompletionRecheck({ courseId, enrollmentId, canRecheck }: {
  courseId: string;
  enrollmentId: string;
  canRecheck: boolean;
}) {
  if (!canRecheck) return null;
  return <CourseActionForm action={recheckCourseCompletion} fields={{ course_id: courseId, enrollment_id: enrollmentId }}
    label="Recheck completion" pendingMessage="Checking completion" variant="secondary" />;
}
