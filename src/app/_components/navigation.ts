import type { IconName } from "@/src/components/ui/icon";

export type AppRole = "student" | "professor" | "admin";
export type NavLink = { section: string; href: string; label: string; icon: IconName };

// Sidebar links per role (design-system/ecskwela/MASTER.md, "Proposed role navigation").
export const NAVIGATION = {
  student: {
    label: "Student",
    home: "/student",
    links: [
      { section: "home", href: "/student", label: "Home", icon: "home" },
      { section: "courses", href: "/student/courses", label: "Courses", icon: "courses" },
      { section: "diagnostic", href: "/student/diagnostic", label: "Diagnostic", icon: "diagnostic" },
      { section: "saved", href: "/student/courses?view=saved", label: "Saved", icon: "saved" },
    ],
  },
  professor: {
    label: "Professor",
    home: "/professor",
    links: [
      { section: "home", href: "/professor", label: "Home", icon: "home" },
      { section: "new-course", href: "/professor/courses/new", label: "New course", icon: "plus" },
    ],
  },
  admin: {
    label: "Administrator",
    home: "/admin",
    links: [
      { section: "home", href: "/admin", label: "Overview", icon: "home" },
      { section: "applications", href: "/admin/applications", label: "Applications", icon: "inbox" },
    ],
  },
} satisfies Record<AppRole, { label: string; home: string; links: ReadonlyArray<NavLink> }>;
