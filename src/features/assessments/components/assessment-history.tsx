import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { StatusChip } from "@/src/components/ui/status-chip";
import styles from "./assessment-history.module.css";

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
    <ul className={styles.list}>
      {attempts.map((attempt) => (
        <li key={attempt.id} className={styles.item}>
          <Link href={PATHS.STUDENT.ATTEMPT(attempt.id)} className={styles.link}>
            {attempt.assessment_title && `${attempt.assessment_title} · `}Attempt {attempt.attempt_number}
            <span className="sr-only">
              {attempt.submitted_at && <> from <AssessmentDate date={attempt.submitted_at} /></>}
            </span>
          </Link>
          <p className={styles.meta}>
            {attempt.submitted_at && <AssessmentDate date={attempt.submitted_at} />}
            <span>{attempt.correct_count} of {attempt.question_count} correct</span>
            {typeof attempt.passed === "boolean" && (
              <StatusChip tone={attempt.passed ? "success" : "warning"}>{attempt.passed ? "Passed" : "Did not pass"}</StatusChip>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
