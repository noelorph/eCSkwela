"use client";

import { useEffect, useRef, useState } from "react";
import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";
import { recheckCourseCompletion } from "../actions/recheck-course-completion";

export function CompletionRecheck({ courseId, enrollmentId, canRecheck, completed }: {
  courseId: string;
  enrollmentId: string;
  canRecheck: boolean;
  completed: boolean;
}) {
  const [submitted, setSubmitted] = useState(false);
  const status = useRef<HTMLParagraphElement>(null);
  const showSuccess = submitted && completed;

  useEffect(() => {
    if (showSuccess) status.current?.focus();
  }, [showSuccess]);

  return (
    <>
      {canRecheck && (
        <div onSubmit={() => setSubmitted(true)}>
          <CourseActionForm action={recheckCourseCompletion} fields={{ course_id: courseId, enrollment_id: enrollmentId }}
            label="Recheck completion" pendingMessage="Checking completion" variant="secondary" />
        </div>
      )}
      <p ref={status} role="status" tabIndex={-1} data-tone="success"
        className={showSuccess ? "phase-one-notice" : "sr-only"}>
        {showSuccess ? "Course completion verified. Your badge is below." : ""}
      </p>
    </>
  );
}
