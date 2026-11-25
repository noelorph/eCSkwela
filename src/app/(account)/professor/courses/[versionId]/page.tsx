import Link from "next/link";
import { notFound } from "next/navigation";
import { reviseCourse } from "@/src/features/courses/authoring/actions";
import { CourseActionForm } from "@/src/features/courses/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { readCourseDraft } from "@/src/features/courses/authoring/authoring";
import { actionFailure } from "@/src/features/courses/course-mutation";
import { readLatestCourseImport } from "@/src/features/courses/imports/course-import.server";
import { CourseEditor } from "@/src/features/courses/authoring/course-editor";

export const metadata = { title: "Course editor" };

export default async function Page({ params }: PageProps<"/professor/courses/[versionId]">) {
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const { versionId } = await params;
  const draft = await readCourseDraft(versionId);
  if (!draft) notFound();
  const initialImport = draft.course.published_at || draft.course.format !== "text" ? null
    : await readLatestCourseImport(draft.course.id).catch(() =>
      actionFailure("UNAVAILABLE", "The latest import could not be loaded. Reload Lessons to check your saved import."),
    );
  const isCurrentVersion = draft.publishedVersion?.id === draft.course.id;
  const availabilityMessage = draft.availability === "unpublished"
    ? "Study is paused. Student learning records are kept."
    : draft.availability === "published" && isCurrentVersion
      ? "This version is available in the student catalogue."
      : "Students already enrolled in this version keep their progress.";

  return (
    <>
      <Link className="phase-one-link justify-self-start" href="/professor">Your courses</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <PageTitle key={draft.course.published_at ? "published" : "draft"}>{draft.course.title || "Untitled course"}</PageTitle>
        </div>
        <p role="status" className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm font-semibold">
          <span>{draft.course.published_at ? "Published" : "Draft"}</span> · Version {draft.course.version_number}
        </p>
        {!draft.course.published_at && draft.publishedVersion && (
          <Link href={`/professor/courses/${draft.publishedVersion.id}`} className="phase-one-link">
            {draft.availability === "published" ? "Live version" : "Published version"} {draft.publishedVersion.version_number}
          </Link>
        )}
      </div>
      {draft.course.published_at ? (
        <section className="grid gap-3 rounded-2xl border border-slate-300 bg-white p-5" aria-labelledby="published-course-heading">
          <h2 id="published-course-heading" className="text-xl font-semibold">Published course</h2>
          {draft.course.summary && <p className="[overflow-wrap:anywhere]">{draft.course.summary}</p>}
          <p>{availabilityMessage}</p>
          <ol className="list-decimal space-y-1 pl-5">
            {draft.lessons.map((lesson) => <li key={lesson.id} className="[overflow-wrap:anywhere]">{lesson.title || "Untitled lesson"}</li>)}
          </ol>
          <div className="flex flex-wrap items-start gap-3">
            {isCurrentVersion ? (
              <CourseActionForm action={reviseCourse} fields={{ course_id: draft.course.course_id, published_version_id: draft.course.id }}
                label="Edit as new draft" pendingLabel="Opening draft revision…" />
            ) : draft.publishedVersion && (
              <Link href={`/professor/courses/${draft.publishedVersion.id}`} className="phase-one-link">
                {draft.availability === "published" ? "View live version" : "View published version"} {draft.publishedVersion.version_number}
              </Link>
            )}
            <Link href={`/professor/progress/${draft.course.course_id}`} data-phase-one-action="secondary">Course progress</Link>
          </div>
        </section>
      ) : <CourseEditor draft={draft} initialImport={initialImport} />}
    </>
  );
}
