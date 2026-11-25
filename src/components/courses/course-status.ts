import type { StatusTone } from "@/src/components/ui/status-chip";

// Presentation rules for an enrolled course. They shape data that existing reads return;
// they do not decide access or completion.
export type CourseState = { completed: boolean; started: boolean; availability: string };

export function isStudyPaused(course: Pick<CourseState, "availability">): boolean {
  return course.availability === "unpublished";
}

export function courseStatus(course: CourseState): { label: string; tone: StatusTone } {
  if (course.completed) return { label: "Course complete", tone: "success" };
  if (isStudyPaused(course)) return { label: "Study paused", tone: "warning" };
  if (course.started) return { label: "Course in progress", tone: "progress" };
  return { label: "Enrolled", tone: "neutral" };
}
