import Link from "next/link";

type CompletedAttempt = {
  id: string;
  attempt_number: number;
  correct_count: number | null;
  question_count: number | null;
  submitted_at: string | null;
  passed?: boolean | null;
  assessment_title?: string | null;
};

const resultDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

export function AssessmentDate({ date }: { date: string }) {
  return <time dateTime={date}>{resultDate.format(new Date(date))}</time>;
}

export function AssessmentHistory({ attempts }: { attempts: ReadonlyArray<CompletedAttempt> }) {
  return (
    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-300 px-4">
      {attempts.map((attempt) => (
        <li key={attempt.id} className="grid gap-1 py-2">
          <Link href={`/student/attempts/${attempt.id}`} className="phase-one-link justify-self-start">
            {attempt.assessment_title && `${attempt.assessment_title} · `}Attempt {attempt.attempt_number}
            <span className="sr-only">
              {attempt.submitted_at && <> from <AssessmentDate date={attempt.submitted_at} /></>}
            </span>
          </Link>
          <p className="flex flex-wrap gap-x-2 text-sm text-slate-600">
            {attempt.submitted_at && <AssessmentDate date={attempt.submitted_at} />}
            <span>{attempt.correct_count} of {attempt.question_count} correct</span>
            {typeof attempt.passed === "boolean" && (
              <span className={attempt.passed ? "text-green-800" : "text-amber-900"}>
                {attempt.passed ? "Passed" : "Did not pass"}
              </span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
