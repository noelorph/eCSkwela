import { Suspense } from "react";
import { redirect } from "next/navigation";
import { z } from "zod";
import { PATHS } from "@/src/config/paths";
import { PageFallback } from "@/src/components/ui/page-fallback";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { readCourseDraftChoices } from "@/src/features/courses/authoring/queries/get-course-draft.server";
import { NewCourseEditor } from "@/src/features/courses/authoring/components/course-editor";

export const metadata = { title: "New course draft" };

export default function Page({ searchParams }: PageProps<"/professor/courses/new">) {
  return (
    <Suspense fallback={<PageFallback status="Loading course editor" />}>
      <NewCoursePage searchParams={searchParams} />
    </Suspense>
  );
}

async function NewCoursePage({ searchParams }: Pick<PageProps<"/professor/courses/new">, "searchParams">) {
  const localId = z.uuid().safeParse((await searchParams).draft);
  if (!localId.success) redirect(PATHS.PROFESSOR.HOME);
  if (!await canRenderCoursePage("professor")) return <AccessUnavailable />;
  const choices = await readCourseDraftChoices();
  if (!choices) return <AccessUnavailable />;
  return <NewCourseEditor key={`${choices.professorId}:${localId.data}`} localId={localId.data} choices={choices} />;
}
