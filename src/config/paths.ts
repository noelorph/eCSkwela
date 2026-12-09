const RESET_PASSWORD = "/reset-password";
const CONFIRM_EMAIL = "/confirm-email";
const MFA = "/mfa";
const STUDENT_HOME = "/student";
const STUDENT_COURSES = `${STUDENT_HOME}/courses` as const;
const STUDENT_PATHS = `${STUDENT_HOME}/paths` as const;
const STUDENT_RECOMMENDATIONS = `${STUDENT_HOME}/recommendations` as const;
const PROFESSOR_HOME = "/professor";
const PROFESSOR_COURSES = `${PROFESSOR_HOME}/courses` as const;
const ADMIN_HOME = "/admin";
const ADMIN_APPLICATIONS = `${ADMIN_HOME}/applications` as const;
const PROFILE_SETTINGS = "/settings/profile";

function studentCoursePath(courseId: string): string {
  return `${STUDENT_COURSES}/${encodeURIComponent(courseId)}`;
}

export const PATHS = {
  HOME: "/",
  AUTH: {
    SIGN_IN: "/sign-in",
    REGISTER: "/register",
    FORGOT_PASSWORD: "/forgot-password",
    RESET_PASSWORD,
    RESET_PASSWORD_COMPLETE: `${RESET_PASSWORD}/complete`,
    RESET_PASSWORD_INVALID: `${RESET_PASSWORD}/invalid`,
    CONFIRM_EMAIL,
    CONFIRM_EMAIL_INVALID: `${CONFIRM_EMAIL}/invalid`,
    CONFIRM_EMAIL_VERIFIED: `${CONFIRM_EMAIL}/verified`,
    MFA,
    MFA_CHALLENGE: `${MFA}/challenge`,
    MFA_SETUP: `${MFA}/setup`,
    MFA_LOST: `${MFA}/lost`,
  },
  ACCOUNT: {
    APPLICATION_STATUS: "/application-status",
    RESTRICTED: "/restricted",
  },
  SETTINGS: {
    PROFILE: PROFILE_SETTINGS,
  },
  STUDENT: {
    HOME: STUDENT_HOME,
    PROFILE: `${STUDENT_HOME}${PROFILE_SETTINGS}`,
    COURSES: STUDENT_COURSES,
    PATHS: STUDENT_PATHS,
    PATH: (pathId: string): string => `${STUDENT_PATHS}/${encodeURIComponent(pathId)}`,
    RECOMMENDATIONS: STUDENT_RECOMMENDATIONS,
    RECOMMENDATION: (pathId: string): string => `${STUDENT_RECOMMENDATIONS}/${encodeURIComponent(pathId)}`,
    COURSE: studentCoursePath,
    COURSE_LEARN: (courseId: string): string => `${studentCoursePath(courseId)}/learn`,
    COURSE_PROGRESS: (courseId: string): string => `${studentCoursePath(courseId)}/progress`,
    ATTEMPT: (attemptId: string): string => `${STUDENT_HOME}/attempts/${encodeURIComponent(attemptId.toLowerCase())}`,
    DIAGNOSTIC: `${STUDENT_HOME}/diagnostic`,
  },
  PROFESSOR: {
    HOME: PROFESSOR_HOME,
    PROFILE: `${PROFESSOR_HOME}${PROFILE_SETTINGS}`,
    COURSE: (versionId: string): string => `${PROFESSOR_COURSES}/${encodeURIComponent(versionId)}`,
    COURSE_NEW: `${PROFESSOR_COURSES}/new`,
    PROGRESS: (courseId: string): string => `${PROFESSOR_HOME}/progress/${encodeURIComponent(courseId)}`,
  },
  ADMIN: {
    HOME: ADMIN_HOME,
    PROFILE: `${ADMIN_HOME}${PROFILE_SETTINGS}`,
    APPLICATIONS: ADMIN_APPLICATIONS,
    APPLICATION: (applicationId: string): string => `${ADMIN_APPLICATIONS}/${encodeURIComponent(applicationId)}`,
  },
} as const;

export const ROLE_HOME = {
  student: PATHS.STUDENT.HOME,
  professor: PATHS.PROFESSOR.HOME,
  admin: PATHS.ADMIN.HOME,
} as const;

export const ROLE_PROFILE = {
  student: PATHS.STUDENT.PROFILE,
  professor: PATHS.PROFESSOR.PROFILE,
  admin: PATHS.ADMIN.PROFILE,
} as const;
