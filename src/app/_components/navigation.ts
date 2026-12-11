import { PATHS } from "@/src/config/paths";
import type { IconName } from "@/src/components/ui/icon";

export type AppRole = "student" | "professor" | "admin";
export type NavLink = { section: string; href: string; label: string; icon: IconName };

// Sidebar links per role (design-system/ecskwela/MASTER.md, "Proposed role navigation").
export const NAVIGATION = {
  student: {
    label: "Student",
    home: PATHS.STUDENT.HOME,
    links: [
      { section: "home", href: PATHS.STUDENT.HOME, label: "Home", icon: "home" },
      { section: "courses", href: PATHS.STUDENT.COURSES, label: "Courses", icon: "courses" },
      { section: "diagnostic", href: PATHS.STUDENT.DIAGNOSTIC, label: "Diagnostic", icon: "diagnostic" },
      { section: "recommendations", href: PATHS.STUDENT.RECOMMENDATIONS, label: "AI recommendations", icon: "path" },
      { section: "paths", href: PATHS.STUDENT.PATHS, label: "Learning paths", icon: "layers" },
      { section: "saved", href: `${PATHS.STUDENT.COURSES}?view=saved`, label: "Saved", icon: "saved" },
    ],
  },
  professor: {
    label: "Professor",
    home: PATHS.PROFESSOR.HOME,
    links: [
      { section: "home", href: PATHS.PROFESSOR.HOME, label: "Home", icon: "home" },
      { section: "new-course", href: PATHS.PROFESSOR.COURSE_NEW, label: "New course", icon: "plus" },
    ],
  },
  admin: {
    label: "Administrator",
    home: PATHS.ADMIN.HOME,
    links: [
      { section: "home", href: PATHS.ADMIN.HOME, label: "Overview", icon: "home" },
      { section: "applications", href: PATHS.ADMIN.APPLICATIONS, label: "Applications", icon: "inbox" },
    ],
  },
} satisfies Record<AppRole, { label: string; home: string; links: ReadonlyArray<NavLink> }>;
