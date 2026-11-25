"use client";

import { useEffect, useRef, useState } from "react";
import { recheckCourseCompletion } from "@/src/app/actions/course-learning";
import { CourseActionForm } from "@/src/components/courses/course-action-form";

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
            label="Recheck completion" pendingLabel="Checking completion…" variant="secondary" />
        </div>
      )}
      <p ref={status} role="status" tabIndex={-1} data-tone="success"
        className={showSuccess ? "phase-one-notice" : "sr-only"}>
        {showSuccess ? "Course completion verified. Your badge is below." : ""}
      </p>
    </>
  );
}
