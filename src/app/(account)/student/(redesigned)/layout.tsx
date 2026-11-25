import type { ReactNode } from "react";
import { AppShell } from "@/src/app/_components/app-shell";
import { SidebarIdentity } from "@/src/app/_components/sidebar-identity";

// Redesigned student routes. Pages here render content only; access checks stay in each page.
export default function RedesignedStudentLayout({ children }: { children: ReactNode }) {
  return <AppShell role="student" identity={<SidebarIdentity />}>{children}</AppShell>;
}
