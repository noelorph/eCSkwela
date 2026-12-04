import type { ReactNode } from "react";
import { AppShell } from "@/src/app/_components/app-shell";
import { SidebarIdentity } from "@/src/app/_components/sidebar-identity";

// The layout provides the student shell. Each page checks access.
export default function StudentLayout({ children }: { children: ReactNode }) {
  return <AppShell role="student" identity={<SidebarIdentity role="student" />}>{children}</AppShell>;
}
