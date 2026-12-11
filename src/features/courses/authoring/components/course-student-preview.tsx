"use client";

import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/src/components/ui/button";
import { Feedback } from "@/src/components/ui/feedback";
import { StatusChip } from "@/src/components/ui/status-chip";
import { LessonHeading } from "@/src/features/learning/study/components/lesson-heading";
import study from "@/src/features/learning/study/components/lesson-study.module.css";
import { LessonMarkdown } from "../../shared/components/lesson-markdown";
import { CourseFailureReference } from "../../shared/components/course-action-form";
import { readCoursePreview } from "../actions/read-course-preview";

type PreviewResult = Awaited<ReturnType<typeof readCoursePreview>>;

export function CourseStudentPreview({ versionId, lessonId, onBack }: {
  versionId: string;
  lessonId?: string;
  onBack: () => void;
}) {
  const [result, setResult] = useState<PreviewResult>();
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState<number>();
  const request = useRef<{ versionId: string; result: Promise<PreviewResult> }>(undefined);
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    back.current?.focus();
    let active = true;
    if (request.current?.versionId !== versionId) request.current = { versionId, result: readCoursePreview(versionId) };
    void request.current.result.then((preview) => { if (active) setResult(preview); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [versionId]);

  const lessons = result?.status === "success" ? result.lessons : [];
  const index = position ?? Math.max(0, lessons.findIndex(({ id }) => id === lessonId));
  const lesson = lessons[index];

  return (
    <section className="grid min-w-0 gap-4 p-4 sm:p-6" aria-label="Student preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-sm text-muted-foreground">Private student preview</h1>
        <button ref={back} type="button" className={buttonClass} data-variant="secondary" onClick={onBack}>Back to editor</button>
      </div>
      {!result && !failed && <p role="status">Loading saved draft…</p>}
      {failed && <Feedback kind="error" focus>The saved draft could not be loaded. Return to the editor and try previewing again.</Feedback>}
      {result?.status === "error" && <div>
        <Feedback kind="error" focus>{result.message}</Feedback>
        <CourseFailureReference reference={result.request_id} />
      </div>}
      {result?.status === "success" && !lesson && <p>Save a lesson to preview this course.</p>}
      {lesson && <article aria-labelledby="lesson-heading" className={study.article}>
        <div className={study.articleHead}>
          <div className={study.articleMeta}>
            <span className="text-sm text-muted-foreground">Lesson {index + 1} of {lessons.length}</span>
            {lesson.required_for_completion && <StatusChip tone="progress">Required</StatusChip>}
          </div>
          <LessonHeading key={lesson.id} title={lesson.title || "Untitled lesson"} />
        </div>
        <LessonMarkdown source={lesson.body_markdown ?? ""} />
        <nav aria-label="Adjacent lessons" className={study.adjacent}>
          <button type="button" className={buttonClass} data-variant="secondary" disabled={index === 0}
            onClick={() => setPosition(index - 1)}>Previous</button>
          <button type="button" className={buttonClass} data-variant="secondary" disabled={index === lessons.length - 1}
            onClick={() => setPosition(index + 1)}>Next lesson</button>
        </nav>
      </article>}
    </section>
  );
}
