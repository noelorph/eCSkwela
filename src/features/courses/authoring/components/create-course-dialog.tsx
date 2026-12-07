"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { PATHS } from "@/src/config/paths";
import { buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { Icon } from "@/src/components/ui/icon";
import { formClasses } from "@/src/components/ui/field";
import { CourseDetailsFields, type CourseDetailChoices } from "./course-details-fields";
import { workingCopyKey, writeWorkingCopy, type CourseDetails, type WorkingCopy } from "./course-working-copy";

const blankDetails: CourseDetails = { title: "", summary: "", topic_ids: [], specialisation_ids: [] };

export function CreateCourseDialog({ professorId, choices }: { professorId: string; choices: CourseDetailChoices }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [details, setDetails] = useState(blankDetails);
  const [format, setFormat] = useState<WorkingCopy["format"]>("text");
  const [error, setError] = useState<"title" | "storage">();
  const router = useRouter();

  function open() {
    setDetails(blankDetails);
    setFormat("text");
    setError(undefined);
    dialog.current?.showModal();
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = details.title.trim();
    if (!title) {
      setError("title");
      document.getElementById("course-working-title")?.focus();
      return;
    }
    const id = crypto.randomUUID();
    const created = writeWorkingCopy(workingCopyKey(professorId, id), {
      format,
      version_id: null,
      draft_revision: null,
      assessment_revisions: {},
      assessments: [],
      deleted_assessment_ids: [],
      course: { ...details, title, lessons: [], lesson_confirmation: "", prerequisite_course_ids: [] },
      files: {},
    });
    if (!created) {
      setError("storage");
      return;
    }
    dialog.current?.close();
    router.push(`${PATHS.PROFESSOR.COURSE_NEW}?draft=${id}`);
  }

  return (
    <>
      <button ref={trigger} type="button" className={buttonClass} data-variant="primary" aria-haspopup="dialog" onClick={open}>
        <Icon name="plus" size={16} />
        Create course
      </button>
      <Dialog ref={dialog} aria-labelledby="course-format-heading" onClose={() => trigger.current?.focus()}>
        <form onSubmit={create} className={formClasses.form}>
          <h2 id="course-format-heading">Create course draft</h2>
          {error === "storage" && <p role="alert">Allow browser session storage or free up space, then try again.</p>}
          <div className={formClasses.field}>
            <label htmlFor="new-course-format">Course format</label>
            <select id="new-course-format" value={format} className={formClasses.input} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "text" || value === "video") setFormat(value);
            }}>
              <option value="text">Text</option>
              <option value="video">Video</option>
            </select>
          </div>
          <CourseDetailsFields creating details={details} choices={choices} titleError={error === "title" ? "Enter a working title." : undefined}
            onChange={(change) => setDetails((current) => ({ ...current, ...change }))} />
          <DialogActions>
            <button type="submit" className={buttonClass} data-variant="primary">Create draft</button>
            <button type="button" className={buttonClass} data-variant="secondary"
              onClick={() => dialog.current?.close()}>Cancel</button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
