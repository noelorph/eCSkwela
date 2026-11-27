"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { z } from "zod";
import { PATHS } from "@/src/config/paths";
import { createCourseDraft } from "../actions/create-course-draft";
import { CourseFailureReference } from "@/src/features/courses/shared/components/course-action-form";
import { Feedback } from "@/src/components/ui/feedback";
import { buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions, dialogClasses } from "@/src/components/ui/dialog";
import { Icon } from "@/src/components/ui/icon";

type CourseCreationState = Awaited<ReturnType<typeof createCourseDraft>> | { status: "idle" };
const draftRequestKey = z.uuid();

function readOrSaveRequestKey(storageKey: string): string {
  const saved = draftRequestKey.safeParse(sessionStorage.getItem(storageKey));
  if (saved.success) return saved.data;
  const key = crypto.randomUUID();
  sessionStorage.setItem(storageKey, key);
  if (sessionStorage.getItem(storageKey) !== key) throw new Error("Could not save the course creation key.");
  return key;
}

function clearSavedRequestKey(storageKey: string): void {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // An empty value also retires the acknowledged key if removal is unavailable.
  }
  if (!sessionStorage.getItem(storageKey)) return;
  sessionStorage.setItem(storageKey, "");
  if (sessionStorage.getItem(storageKey)) throw new Error("Could not clear the course creation key.");
}

function unavailableCreation(message: string, reference: string = crypto.randomUUID()): CourseCreationState {
  return { status: "error", code: "UNAVAILABLE", message, request_id: reference };
}

export function CreateCourseDialog({ professorId }: { professorId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pendingKeys = useRef<Partial<Record<"text" | "video", string>>>({});
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();

  async function submitDraft(_previous: CourseCreationState, form: FormData): Promise<CourseCreationState> {
    const format = form.get("format");
    if (format !== "text" && format !== "video") {
      return { status: "error", code: "INVALID_INPUT", message: "Choose Text or Video.", request_id: crypto.randomUUID() };
    }

    const storageKey = `ecskwela:course-creation:${professorId}:${format}`;
    let requestKey = pendingKeys.current[format];
    if (!requestKey) {
      try {
        requestKey = readOrSaveRequestKey(storageKey);
      } catch {
        return unavailableCreation("Allow browser session storage or free up space, then choose a format again.");
      }
      pendingKeys.current[format] = requestKey;
    }
    form.set("request_key", requestKey);

    let result: Awaited<ReturnType<typeof createCourseDraft>>;
    try {
      result = await createCourseDraft(form);
    } catch {
      return unavailableCreation("Draft creation could not be confirmed. Choose the same format to recover the draft.", requestKey);
    }
    if (result.status === "success" || result.code === "STALE_REVISION") {
      try {
        clearSavedRequestKey(storageKey);
      } catch {
        const message = result.status === "success"
          ? "The draft was saved. Open it from Your courses or allow browser session storage and choose the same format."
          : "Allow browser session storage and choose the same format to clear the previous request.";
        return unavailableCreation(message, requestKey);
      }
      delete pendingKeys.current[format];
    }
    if (result.status === "success") {
      startNavigation(() => router.push(PATHS.PROFESSOR.COURSE(result.version_id)));
    }
    return result;
  }

  const [state, submit, submitting] = useActionState(submitDraft, { status: "idle" });
  const pending = submitting || navigating;

  useEffect(() => {
    const chooser = dialog.current;
    if (state.status !== "error" || !chooser || chooser.open) return;
    chooser.showModal();
    chooser.querySelector<HTMLElement>("[role='alert']")?.focus();
  }, [state]);

  return (
    <>
      <button ref={trigger} type="button" className={buttonClass} data-variant="primary"
        aria-haspopup="dialog" disabled={pending} onClick={() => dialog.current?.showModal()}>
        {pending ? <span className="action-spinner" aria-hidden="true" /> : <Icon name="plus" size={16} />}
        {pending ? "Opening editor…" : "Create course"}
      </button>
      {pending && <p role="status" className="sr-only">Opening editor…</p>}
      <Dialog ref={dialog} aria-labelledby="course-format-heading"
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClose={() => trigger.current?.focus()}>
        <form action={submit} onSubmit={() => dialog.current?.close()}>
          <h2 id="course-format-heading">Choose course format</h2>
          <p className={dialogClasses.context}>Text courses use written lessons and document imports. Video courses use private video lessons with captions.</p>
          {state.status === "error" && (
            <div className="phase-one-error-summary">
              <Feedback kind="error" focus>{state.message}</Feedback>
              <CourseFailureReference reference={state.request_id} />
            </div>
          )}
          <DialogActions>
            <button type="submit" name="format" value="text" disabled={pending} className={buttonClass} data-variant="primary">Text</button>
            <button type="submit" name="format" value="video" disabled={pending} className={buttonClass} data-variant="primary">Video</button>
            <button type="button" disabled={pending} className={buttonClass} data-variant="secondary"
              onClick={() => dialog.current?.close()}>Cancel</button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
