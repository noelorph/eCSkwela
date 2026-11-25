import type { ReactNode } from "react";
import { AppShell } from "@/src/components/app-shell/app-shell";
import { SidebarIdentity } from "@/src/components/app-shell/sidebar-identity";

// Redesigned student routes. Pages here render content only; access checks stay in each page.
export default function RedesignedStudentLayout({ children }: { children: ReactNode }) {
  return <AppShell role="student" identity={<SidebarIdentity />}>{children}</AppShell>;
}
