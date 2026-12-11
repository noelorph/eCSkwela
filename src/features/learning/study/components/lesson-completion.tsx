"use client";

import { useEffect, useRef } from "react";
import { confirmLesson } from "../actions/confirm-lesson";
import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";

export function LessonCompletion({ courseId, enrollmentId, lessonId, confirmed }: {
  courseId: string;
  enrollmentId: string;
  lessonId: string;
  confirmed: boolean;
}) {
  const submitted = useRef(false);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (confirmed && submitted.current && document.activeElement === document.body) status.current?.focus();
  }, [confirmed]);

  return (
    <div onSubmit={() => { submitted.current = true; }}>
      {!confirmed && <CourseActionForm action={confirmLesson} label="Mark lesson complete" pendingMessage="Recording completion"
        fields={{ course_id: courseId, enrollment_id: enrollmentId, lesson_id: lessonId }} />}
      <p ref={status} role="status" aria-live="off" tabIndex={-1} data-tone="success"
        className={confirmed ? "phase-one-notice" : "sr-only"}>{confirmed ? "Lesson complete." : ""}</p>
    </div>
  );
}
