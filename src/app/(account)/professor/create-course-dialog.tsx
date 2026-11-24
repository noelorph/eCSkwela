"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCourseDraft } from "@/src/app/actions/course-authoring";
import { CourseActionFeedback } from "@/src/components/courses/course-action-form";

export function CreateCourseDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [state, submit, pending] = useActionState(createCourseDraft, { status: "idle" });

  useEffect(() => {
    const chooser = dialog.current;
    if (state.status !== "error" || !chooser || chooser.open) return;
    chooser.showModal();
    chooser.querySelector<HTMLElement>("[role='alert']")?.focus();
  }, [state]);

  return (
    <>
      <button ref={trigger} type="button" data-phase-one-action="primary"
        aria-haspopup="dialog" disabled={pending} onClick={() => dialog.current?.showModal()}>
        {pending ? "Opening editor…" : "Create course"}
      </button>
      {pending && <p role="status" className="sr-only">Opening editor…</p>}
      <dialog ref={dialog} aria-labelledby="course-format-heading"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-300 bg-white p-5 backdrop:bg-slate-900/45"
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClose={() => trigger.current?.focus()}>
        <form action={submit} onSubmit={() => dialog.current?.close()} className="grid gap-4">
          <h2 id="course-format-heading" className="text-xl font-semibold">Choose course format</h2>
          <CourseActionFeedback state={state} />
          <div className="flex flex-wrap gap-3">
            <button type="submit" name="format" value="text" disabled={pending} data-phase-one-action="primary">Text</button>
            <button type="submit" name="format" value="video" disabled={pending} data-phase-one-action="primary">Video</button>
            <button type="button" disabled={pending} data-phase-one-action="secondary"
              onClick={() => dialog.current?.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
