import { Suspense } from "react";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { pageHeaderClass } from "@/src/components/ui/page-header";
import { Skeleton } from "@/src/components/ui/skeleton";
import { listStudentCourses } from "@/src/features/courses/catalogue/queries/list-student-courses.server";
import { listStudentSavedCourses } from "@/src/features/learning/enrollment/queries/list-student-saved-courses.server";
import { CatalogueView } from "@/src/features/courses/catalogue/components/catalogue-view";

export const metadata = { title: "Courses" };

export default function Page({ searchParams }: PageProps<"/student/courses">) {
  return (
    <Suspense fallback={<CatalogueSkeleton />}>
      <Catalogue searchParams={searchParams} />
    </Suspense>
  );
}

function CatalogueSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">Checking account access…</p>
      <div className={pageHeaderClass} aria-hidden="true">
        <div style={{ display: "grid", gap: "0.5rem", gridTemplateColumns: "minmax(0, 1fr)", minInlineSize: 0 }}><Skeleton width="14rem" height="2rem" /><Skeleton width="22rem" height="1rem" /></div>
      </div>
      <div aria-hidden="true"><Skeleton width="12rem" height="2.75rem" /></div>
      <div aria-hidden="true" style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fill, minmax(min(20rem, 100%), 1fr))" }}>
        {[1, 2, 3].map((key) => <Skeleton key={key} width="100%" height="12rem" />)}
      </div>
    </>
  );
}

async function Catalogue({ searchParams }: Pick<PageProps<"/student/courses">, "searchParams">) {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const saved = (await searchParams).view === "saved";
  const courses = await (saved ? listStudentSavedCourses() : listStudentCourses());
  return <CatalogueView saved={saved} courses={courses} />;
}
