import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { setCourseBookmark } from "@/src/features/learning/enrollment/actions/set-course-bookmark";
import { CourseCard, CourseCardList } from "./course-card";
import { CourseActionForm } from "../../shared/components/course-action-form";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Icon } from "@/src/components/ui/icon";
import { PageHeader } from "@/src/components/ui/page-header";
import panel from "@/src/components/ui/panel.module.css";
import { Tabs } from "@/src/components/ui/tabs";
import text from "@/src/components/ui/text.module.css";
import type { listStudentCourses } from "../queries/list-student-courses.server";
import type { listStudentSavedCourses } from "@/src/features/learning/enrollment/queries/list-student-saved-courses.server";

export type CatalogueCourse =
  | Awaited<ReturnType<typeof listStudentCourses>>[number]
  | Awaited<ReturnType<typeof listStudentSavedCourses>>[number];

// Presentation only; the route reads access and courses.
export function CatalogueView({ saved, courses }: { saved: boolean; courses: ReadonlyArray<CatalogueCourse> }) {
  return (
    <>
      <Link href={PATHS.STUDENT.HOME} className={text.textLink} style={{ justifySelf: "start", minBlockSize: "auto" }}>
        <Icon name="arrow-left" size={16} />Student home
      </Link>
      <PageHeader key={saved ? courses.length : "catalogue"} title={saved ? "Saved courses" : "Browse courses"}
        description={saved
          ? "Courses you bookmarked. Saving a course does not enrol you."
          : "Supplementary courses you can enrol in and study at any time."} />
      <Tabs label="Course catalogue" tabs={[
        { href: PATHS.STUDENT.COURSES, label: "All courses", current: !saved },
        { href: `${PATHS.STUDENT.COURSES}?view=saved`, label: "Saved", current: saved },
      ]} />
      {saved && <p role="status" className="sr-only">{courses.length} {courses.length === 1 ? "saved course" : "saved courses"}</p>}
      {courses.length ? (
        <CourseCardList>
          {courses.map((course) => "unavailable" in course ? (
            <CourseCard key={course.id} title="Unavailable course"
              summary="This course is no longer published. You can remove the bookmark."
              action={
                <CourseActionForm action={setCourseBookmark} fields={{ course_id: course.id, saved: "false" }}
                  label="Remove unavailable bookmark" pendingMessage="Removing bookmark" variant="secondary" />
              } />
          ) : (
            <CourseCard key={course.id} title={course.title ?? ""} href={PATHS.STUDENT.COURSE(course.id)}
              version={course.version_number} summary={course.summary} enrolled={course.enrolled}
              action={
                <CourseActionForm action={setCourseBookmark}
                  fields={{ course_id: course.id, saved: String(!course.saved) }}
                  label={course.saved ? "Remove from saved courses" : "Save course"}
                  labelContext={course.title ?? undefined}
                  pendingMessage={course.saved ? "Removing bookmark" : "Saving course"} variant="secondary" />
              } />
          ))}
        </CourseCardList>
      ) : (
        <section aria-label="No courses" className={panel.panel}>
          <div className={panel.panelBody}>
            <EmptyState icon={saved ? "saved" : "courses"}>
              <p>{saved ? "You have no saved courses." : "There are no published courses available yet."}</p>
            </EmptyState>
          </div>
        </section>
      )}
    </>
  );
}
