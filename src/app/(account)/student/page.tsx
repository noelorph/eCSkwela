import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AccessUnavailable } from "@/src/components/account/access-unavailable";
import { canRenderCoursePage } from "@/src/components/courses/course-page-access";
import { Icon } from "@/src/components/ui/icon";
import { AppShell, type ShellAccount } from "@/src/components/app-shell/app-shell";
import { PageTitle } from "@/src/components/ui/page-title";
import { requireCurrentAccess } from "@/src/lib/access/require-current-access";
import { readProfile } from "@/src/lib/accounts/profile";
import { readStudentDiagnostic } from "@/src/lib/assessments/diagnostic";
import { listStudentBadges, listStudentEnrollments, readStudentCourseProgress } from "@/src/lib/learning/student";
import { BadgesStrip } from "./badges-strip";
import { HomeMetrics } from "./home-metrics";
import { StudentHomeSkeleton } from "./home-skeleton";
import { PathPanel } from "./path-panel";
import { ResumePanel } from "./resume-panel";
import { initials } from "@/src/components/app-shell/initials";
import { selectFeaturedCourse } from "./student-home-model";
import styles from "./student-home.module.css";

export const metadata = { title: "Student home" };

export default function Page() {
  return (
    <Suspense fallback={<StudentHomeSkeleton />}>
      <StudentHome />
    </Suspense>
  );
}

// The name is optional on Home: if the profile cannot be read, the sidebar shows the email only.
async function readSidebarAccount(): Promise<ShellAccount> {
  const access = await requireCurrentAccess();
  if (!access) return { fullName: null, initials: null, email: null };
  const email = access.email ?? null;
  try {
    const profile = await readProfile(access);
    const fullName = profile?.fullName ?? null;
    return { fullName, initials: fullName ? initials(fullName) || null : null, email };
  } catch (error) {
    unstable_rethrow(error);
    return { fullName: null, initials: null, email };
  }
}

async function StudentHome() {
  if (!await canRenderCoursePage("student")) {
    return <AppShell role="student" account={null} current="home"><AccessUnavailable /></AppShell>;
  }
  const [enrolled, badges, diagnostic, account] = await Promise.all([
    listStudentEnrollments(), listStudentBadges(), readStudentDiagnostic(), readSidebarAccount(),
  ]);
  const featured = selectFeaturedCourse(enrolled);
  const progress = featured ? await readStudentCourseProgress(featured.id) : null;
  const others = enrolled.filter((course) => course !== featured);
  const hasDiagnosticResult = diagnostic.completed.length > 0;

  return (
    <AppShell role="student" account={account} current="home">
      <div className={styles.pageHeader}>
        <div>
          <PageTitle>Student home</PageTitle>
          <p>{hasDiagnosticResult
            ? "Pick up where you left off and track your progress."
            : "Pick up where you left off, or start your path with the diagnostic."}</p>
        </div>
        <Link href="/student/courses" data-phase-one-action={enrolled.length ? "secondary" : "primary"}>
          <Icon name="courses" size={16} />Browse courses
        </Link>
      </div>
      <p className="sr-only" role="status">Your application is approved.</p>
      <HomeMetrics enrolled={enrolled} badges={badges} diagnostic={diagnostic} />
      <div className={styles.panels}>
        <ResumePanel featured={featured} progress={progress} others={others} />
        <PathPanel diagnostic={diagnostic} />
      </div>
      <BadgesStrip badges={badges} />
    </AppShell>
  );
}
