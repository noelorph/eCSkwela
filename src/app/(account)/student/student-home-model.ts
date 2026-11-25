// Presentation rules for Student home. These shape data that existing reads already return;
// they do not decide access, completion, or grading.

export type HomeCourseState = { completed: boolean; started: boolean; availability: string };
export type StatusTone = "success" | "warning" | "progress" | "neutral";

export function isStudyPaused(course: Pick<HomeCourseState, "availability">): boolean {
  return course.availability === "unpublished";
}

// Enrolments arrive newest first; feature the newest one the student can still study.
export function selectFeaturedCourse<T extends HomeCourseState>(enrolled: ReadonlyArray<T>): T | null {
  return enrolled.find((course) => !course.completed && !isStudyPaused(course)) ?? null;
}

export function courseStatus(course: HomeCourseState): { label: string; tone: StatusTone } {
  if (course.completed) return { label: "Course complete", tone: "success" };
  if (isStudyPaused(course)) return { label: "Study paused", tone: "warning" };
  if (course.started) return { label: "Course in progress", tone: "progress" };
  return { label: "Enrolled", tone: "neutral" };
}

export function homeMetricCounts(enrolled: ReadonlyArray<HomeCourseState>) {
  const unfinished = enrolled.filter((course) => !course.completed);
  return {
    inProgress: unfinished.length,
    paused: unfinished.filter(isStudyPaused).length,
    completed: enrolled.length - unfinished.length,
  };
}

type DiagnosticState = {
  version: { id: string } | null;
  inProgress: { id: string } | null;
  completed: ReadonlyArray<unknown>;
};

export type DiagnosticNextAction =
  | { kind: "resume"; label: string; variant: "primary" | "secondary"; attemptId: string }
  | { kind: "start"; label: string; variant: "primary" | "secondary" };

// Mirrors the next action on /student/diagnostic so both pages offer the same choice.
export function diagnosticNextAction({ version, inProgress, completed }: DiagnosticState): DiagnosticNextAction | null {
  const hasResult = completed.length > 0;
  const variant = hasResult ? "secondary" : "primary";
  if (inProgress) {
    return { kind: "resume", label: hasResult ? "Resume retake" : "Resume diagnostic", variant, attemptId: inProgress.id };
  }
  if (!version) return null;
  return { kind: "start", label: hasResult ? "Retake" : "Start diagnostic", variant };
}

export function progressPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (done / total) * 100));
}

export function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return `${words[0][0]}${last}`.toUpperCase();
}
