import { Link } from "@/src/components/ui/navigation-link";
import { Suspense } from "react";
import { PATHS } from "@/src/config/paths";
import { AccessUnavailable } from "@/src/features/accounts/access/components/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/server/course-page-access.server";
import { Icon } from "@/src/components/ui/icon";
import { PageHeader } from "@/src/components/ui/page-header";
import { readStudentDiagnostic } from "@/src/features/assessments/queries/get-student-diagnostic.server";
import { listStudentBadges } from "@/src/features/learning/progress/queries/list-student-badges.server";
import { listStudentEnrollments } from "@/src/features/learning/enrollment/queries/list-student-enrollments.server";
import { readStudentCourseProgress } from "@/src/features/learning/progress/queries/get-student-course-progress.server";
import { BadgesStrip } from "./_components/badges-strip";
import { HomeMetrics } from "./_components/home-metrics";
import { StudentHomeSkeleton } from "./_components/home-skeleton";
import { PathPanel } from "./_components/path-panel";
import { ResumePanel } from "./_components/resume-panel";
import styles from "./_components/student-home.module.css";
import { selectFeaturedCourse } from "./_lib/student-home-model";

export const metadata = { title: "Student home" };

export default function Page() {
  return (
    <Suspense fallback={<StudentHomeSkeleton />}>
      <StudentHome />
    </Suspense>
  );
}

async function StudentHome() {
  if (!await canRenderCoursePage("student")) {
    return <AccessUnavailable />;
  }
  const [enrolled, badges, diagnostic] = await Promise.all([
    listStudentEnrollments(), listStudentBadges(), readStudentDiagnostic(),
  ]);
  const featured = selectFeaturedCourse(enrolled);
  const progress = featured ? await readStudentCourseProgress(featured.id) : null;
  const others = enrolled.filter((course) => course !== featured);
  const hasDiagnosticResult = diagnostic.completed.length > 0;

  return (
    <>
      <PageHeader title="Student home"
        description={hasDiagnosticResult
          ? "Pick up where you left off and track your progress."
          : "Pick up where you left off, or start your path with the diagnostic."}
        actions={
          <Link href={`${PATHS.STUDENT.COURSES}?view=all`} data-phase-one-action={enrolled.length ? "secondary" : "primary"}>
            <Icon name="courses" size={16} />Browse courses
          </Link>
        } />
      <p className="sr-only" role="status">Your application is approved.</p>
      <HomeMetrics enrolled={enrolled} badges={badges} diagnostic={diagnostic} />
      <div className={styles.panels}>
        <ResumePanel featured={featured} progress={progress} others={others} />
        <PathPanel diagnostic={diagnostic} />
      </div>
      <BadgesStrip badges={badges} />
    </>
  );
}
