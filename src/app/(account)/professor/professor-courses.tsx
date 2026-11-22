"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { deleteCourseDraft } from "@/src/app/actions/course-authoring";
import type { listProfessorCourses } from "@/src/lib/courses/authoring";
import { DeleteDraftDialog } from "./delete-draft-dialog";

export function ProfessorCourses({ courses }: { courses: Awaited<ReturnType<typeof listProfessorCourses>> }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState("");

  return (
    <section aria-labelledby="course-workspace-heading" className="grid gap-3">
      <h2 ref={heading} id="course-workspace-heading" tabIndex={-1} className="text-xl font-semibold">Your courses</h2>
      <div role="status" className={notice ? undefined : "sr-only"}>
        {notice && <p className="phase-one-notice" data-tone="success">{notice}</p>}
      </div>
      {courses.length === 0 ? (
        <div className="rounded-2xl border border-slate-300 bg-white p-5">You have no courses yet.</div>
      ) : (
        <ul className="divide-y divide-slate-300 rounded-2xl border border-slate-300 bg-white">
          {courses.map(({ id, availability, draft, published, assessmentRevisions }) => {
            const version = draft ?? published;
            if (!version) return null;
            const title = version.title || "Untitled course";
            return (
              <li key={id} className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
                <div className="grid min-w-0 gap-1">
                  <h3 className="font-semibold [overflow-wrap:anywhere]">{title}</h3>
                  <p className="text-sm text-slate-600">
                    {draft && published ? "Published · Revision in progress" : draft ? "Draft" : "Published"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/professor/courses/${version.id}`} data-phase-one-action="secondary">
                    {draft && published ? "Resume revision" : draft ? "Continue draft" : "View course"}
                  </Link>
                  {draft && <DeleteDraftDialog action={deleteCourseDraft}
                    fields={{ version_id: draft.id, draft_revision: draft.draft_revision,
                      assessment_revisions: JSON.stringify(assessmentRevisions) }}
                    heading={`Delete draft “${title}”?`} warning={published && availability !== "published"
                      ? "The published version and students’ learning records will be kept."
                      : published
                      ? "The published course will stay available and students will keep their progress."
                      : "This permanently removes the draft and its unpublished lessons and assessments."}
                    actionLabel="Delete draft" pendingLabel="Deleting draft…" menuLabel={`Actions for ${title}`}
                    onOpen={() => setNotice("")}
                    onDeleted={(message) => {
                      setNotice(message);
                      heading.current?.focus();
                    }} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
