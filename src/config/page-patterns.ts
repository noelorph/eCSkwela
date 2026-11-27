// Next.js revalidation patterns follow the App Router file tree, including route groups.
const STUDENT_COURSE_PATTERN = "/(app)/student/courses/[courseId]";

export const PAGE_PATTERNS = {
  PROFESSOR: {
    COURSE: "/(app)/professor/courses/[versionId]",
  },
  STUDENT: {
    ATTEMPT: "/(app)/student/attempts/[attemptId]",
    COURSE: STUDENT_COURSE_PATTERN,
    COURSE_LEARN: `${STUDENT_COURSE_PATTERN}/learn`,
    COURSE_PROGRESS: `${STUDENT_COURSE_PATTERN}/progress`,
  },
} as const;
