import { Link } from "@/src/components/ui/navigation-link";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { ButtonLink } from "@/src/components/ui/button";
import { Icon } from "@/src/components/ui/icon";
import { Notice } from "@/src/components/ui/notice";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { StatusChip } from "@/src/components/ui/status-chip";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";
import styles from "../../professor.module.css";
import { notFound } from "next/navigation";
import { reviseCourse } from "@/src/features/courses/authoring/actions/revise-course";
import { CourseActionForm } from "@/src/features/courses/shared/components/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { PageTitle } from "@/src/components/ui/page-title";
import { readCourseDraft } from "@/src/features/courses/authoring/queries/get-course-draft.server";
import { actionFailure } from "@/src/features/courses/shared/mutations/course-mutation.server";
import { readLatestCourseImport } from "@/src/features/courses/imports/queries/course-import-status.server";
import { readDraftGenerationChat, readDraftGenerationStatus } from "@/src/features/courses/authoring/generation/actions";
import { CourseEditor } from "@/src/features/courses/authoring/components/course-editor";
import text from "@/src/components/ui/text.module.css";

export const metadata = { title: "Course editor" };

export default function Page({ params }: PageProps<"/professor/courses/[versionId]">) {
  return (
    <Suspense fallback={<PageFallback status="Loading course editor" />}>
      <CoursePage params={params} />
    </Suspense>
  );
}

async function CoursePage({ params }: Pick<PageProps<"/professor/courses/[versionId]">, "params">) {
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const { versionId } = await params;
  const draft = await readCourseDraft(versionId);
  if (!draft) notFound();
  const supportsGeneration = !draft.course.published_at && draft.course.format === "text";
  const [initialImport, chat, status] = supportsGeneration ? await Promise.all([
    readLatestCourseImport(draft.course.id).catch(() =>
      actionFailure("UNAVAILABLE", "The latest import could not be loaded. Reload Lessons to check your saved import.")),
    readDraftGenerationChat(draft.course.id),
    readDraftGenerationStatus(draft.course.id),
  ]) : [null, null, null];
  const isCurrentVersion = draft.publishedVersion?.id === draft.course.id;
  const availabilityMessage = draft.availability === "unpublished"
    ? "Study is paused. Student learning records are kept."
    : draft.availability === "published" && isCurrentVersion
      ? "This version is available in the student catalogue."
      : "Students already enrolled in this version keep their progress.";

  const isPublished = Boolean(draft.course.published_at);
  return (
    <>
      {isPublished && <div className={styles.header}>
        <PageTitle key={isPublished ? "published" : "draft"}>{draft.course.title || "Untitled course"}</PageTitle>
        <div className={styles.meta}>
          <p role="status">
            <StatusChip tone={isPublished ? "success" : "neutral"}>
              {isPublished ? "Published" : "Draft"} · Version {draft.course.version_number}
            </StatusChip>
          </p>
        </div>
      </div>}
      {isPublished ? (
        <section className={panel.panel} aria-labelledby="published-course-heading">
          <div className={panel.panelHeader}>
            <h2 id="published-course-heading"><Icon name="courses" />Published course</h2>
            <span className={text.label}>{draft.lessons.length} lessons</span>
          </div>
          <div className={panel.panelBody}>
            {draft.course.summary && <p className={styles.summary}>{draft.course.summary}</p>}
            <Notice tone={draft.availability === "unpublished" ? "warning" : "neutral"}>{availabilityMessage}</Notice>
            <ol className={styles.lessons}>
              {draft.lessons.map((lesson, index) => (
                <li key={lesson.id}><span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{lesson.title || "Untitled lesson"}</li>
              ))}
            </ol>
            <div className={actions.actions}>
              {isCurrentVersion ? (
                <CourseActionForm action={reviseCourse} fields={{ course_id: draft.course.course_id, published_version_id: draft.course.id }}
                  label="Edit as new draft" pendingMessage="Opening draft revision" />
              ) : draft.publishedVersion && (
                <Link href={PATHS.PROFESSOR.COURSE(draft.publishedVersion.id)} className={text.textLink}>
                  {draft.availability === "published" ? "View live version" : "View published version"} {draft.publishedVersion.version_number}
                </Link>
              )}
              <ButtonLink href={PATHS.PROFESSOR.PROGRESS(draft.course.course_id)}>Course progress</ButtonLink>
            </div>
          </div>
        </section>
      ) : <CourseEditor key={`${draft.professorId}:${draft.course.id}`} draft={draft} initialImport={initialImport}
        initialGeneration={supportsGeneration ? {
          chat: chat?.status === "success" ? chat.chat : undefined,
          job: status?.status === "success" ? status.job : undefined,
        } : undefined} />}
    </>
  );
}
