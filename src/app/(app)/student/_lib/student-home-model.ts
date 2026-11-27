import { isStudyPaused, type CourseState } from "@/src/features/learning/progress/presentation/course-status";

// Student home only. Shared course and diagnostic presentation rules live in features/learning/progress and features/assessments/presentation.

// Enrolments arrive newest first; feature the newest one the student can still study.
export function selectFeaturedCourse<T extends CourseState>(enrolled: ReadonlyArray<T>): T | null {
  return enrolled.find((course) => !course.completed && !isStudyPaused(course)) ?? null;
}

export function homeMetricCounts(enrolled: ReadonlyArray<CourseState>) {
  const unfinished = enrolled.filter((course) => !course.completed);
  return {
    inProgress: unfinished.length,
    paused: unfinished.filter(isStudyPaused).length,
    completed: enrolled.length - unfinished.length,
  };
}
