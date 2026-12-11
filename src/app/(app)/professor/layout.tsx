import type { ReactNode } from "react";
import { AppShell } from "@/src/app/_components/app-shell";
import { SidebarIdentity } from "@/src/app/_components/sidebar-identity";

// Professor routes. Each page keeps its own professor access check and loading fallback.
export default function ProfessorLayout({ children }: { children: ReactNode }) {
  return <AppShell role="professor" identity={<SidebarIdentity role="professor" />}>{children}</AppShell>;
}
