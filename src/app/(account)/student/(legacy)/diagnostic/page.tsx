import Link from "next/link";
import { startDiagnostic } from "@/src/features/assessments/diagnostics/actions";
import { CourseActionForm } from "@/src/features/courses/course-action-form";
import { AccessUnavailable } from "@/src/features/accounts/access/access-unavailable";
import { canRenderCoursePage } from "@/src/features/accounts/access/course-page-access";
import { PageTitle } from "@/src/components/ui/page-title";
import { readStudentDiagnostic } from "@/src/features/assessments/diagnostics/diagnostic";
import { AssessmentDate, AssessmentHistory } from "@/src/features/assessments/attempts/assessment-history";

export const metadata = { title: "Diagnostic" };

export default async function Page() {
  if (!await canRenderCoursePage("student")) return <AccessUnavailable />;
  const { version, inProgress, completed } = await readStudentDiagnostic();
  const [latest, ...earlier] = completed;
  const variant = latest ? "secondary" : "primary";

  const nextAction = inProgress ? (
    <Link href={`/student/attempts/${inProgress.id}`} className="justify-self-start" data-phase-one-action={variant}>
      {latest ? "Resume retake" : "Resume diagnostic"}
    </Link>
  ) : version && (
    <CourseActionForm action={startDiagnostic} fields={{ version_id: version.id }} variant={variant}
      label={latest ? "Retake" : "Start diagnostic"} pendingLabel="Starting diagnostic…" />
  );

  return (
    <>
      <PageTitle>Diagnostic</PageTitle>
      <div className="grid min-w-0 max-w-[45rem] gap-4">
        {latest && (
          <section aria-labelledby="latest-result-heading" className="grid gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
            <h2 id="latest-result-heading" className="text-xl font-semibold">Latest result</h2>
            <div>
              <p className="text-2xl font-semibold">{latest.correct_count} of {latest.question_count} correct</p>
              <p className="text-sm text-slate-600">
                Attempt {latest.attempt_number}{latest.submitted_at && <> · <AssessmentDate date={latest.submitted_at} /></>}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Link href={`/student/attempts/${latest.id}`} data-phase-one-action="primary">View latest result</Link>
              {nextAction}
            </div>
          </section>
        )}
        {!version ? (
          <section aria-labelledby="diagnostic-unavailable-heading" className="grid gap-3 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
            <h2 id="diagnostic-unavailable-heading" className="text-xl font-semibold">Unavailable</h2>
            <p>New diagnostic attempts are currently unavailable. You can still browse courses, enroll, and study at any time.</p>
            {!latest && nextAction}
          </section>
        ) : (
          <section aria-labelledby="diagnostic-content-heading" className="grid gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
            <div className="grid gap-2">
              <h2 id="diagnostic-content-heading" className="text-xl font-semibold">Computer science foundations</h2>
              <p>Your results help eCSkwela recommend a learning path based on the foundations you know and the topics you can work on next.</p>
              <p>You can browse courses, enroll, and study at any time.</p>
            </div>
            <dl>
              <dt className="text-sm font-semibold">Questions</dt>
              <dd>{version.question_count}</dd>
            </dl>
            <div>
              <h3 className="font-semibold">Topics covered</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {version.topics.map((topic) => <li key={topic.topic_id}>{topic.name}</li>)}
              </ul>
            </div>
            {!latest && nextAction}
          </section>
        )}
        {earlier.length > 0 && (
          <section aria-labelledby="earlier-attempts-heading" className="grid gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
            <h2 id="earlier-attempts-heading" className="text-xl font-semibold">Earlier attempts</h2>
            <AssessmentHistory attempts={earlier} />
          </section>
        )}
        <Link href="/student" className="justify-self-start" data-phase-one-action={version ? "secondary" : "primary"}>
          Back to dashboard
        </Link>
      </div>
    </>
  );
}
