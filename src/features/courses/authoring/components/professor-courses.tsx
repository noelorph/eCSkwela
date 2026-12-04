"use client";

import { Link } from "@/src/components/ui/navigation-link";
import { useRef, useState } from "react";
import { PATHS } from "@/src/config/paths";
import { deleteCourseDraft } from "../actions/delete-course-draft";
import type { listProfessorCourses } from "../queries/list-professor-courses.server";
import { DeleteDraftDialog } from "./delete-draft-dialog";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Icon } from "@/src/components/ui/icon";
import { Notice } from "@/src/components/ui/notice";
import { StatusChip } from "@/src/components/ui/status-chip";
import panel from "@/src/components/ui/panel.module.css";
import styles from "./professor-courses.module.css";
import { buttonClass } from "@/src/components/ui/button";

export function ProfessorCourses({ courses }: { courses: Awaited<ReturnType<typeof listProfessorCourses>> }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState("");

  return (
    <section aria-labelledby="course-workspace-heading" className={panel.panel}>
      <div className={panel.panelHeader}>
        <h2 ref={heading} id="course-workspace-heading" tabIndex={-1}><Icon name="courses" />Your courses</h2>
        <span className={styles.count}>{courses.length}</span>
      </div>
      <div className={panel.panelBody}>
      <div role="status" className={notice ? undefined : "sr-only"}>
        {notice && <Notice tone="success">{notice}</Notice>}
      </div>
      {courses.length === 0 ? (
        <EmptyState icon="courses"><p>You have no courses yet.</p><p className={styles.meta}>Create a course to write its first lesson.</p></EmptyState>
      ) : (
        <ul className={styles.list}>
          {courses.map(({ id, availability, draft, published, assessmentRevisions }) => {
            const version = draft ?? published;
            if (!version) return null;
            const title = version.title || "Untitled course";
            return (
              <li key={id} className={styles.row}>
                <div className={styles.summary}>
                  <h3>{title}</h3>
                  <p className={styles.meta}>
                    <StatusChip tone={published ? "success" : "neutral"}>
                      {published && draft ? "Published · Revision in progress" : published ? "Published" : "Draft"}
                    </StatusChip>
                  </p>
                </div>
                <div className={styles.actions}>
                  <Link href={PATHS.PROFESSOR.COURSE(version.id)} className={buttonClass} data-variant="secondary">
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
                    actionLabel="Delete draft" pendingMessage="Deleting draft" menuLabel={`Actions for ${title}`}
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
      </div>
    </section>
  );
}
