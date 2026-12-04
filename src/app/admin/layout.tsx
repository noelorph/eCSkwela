import type { ReactNode } from "react";
import { AppShell } from "@/src/app/_components/app-shell";
import { SidebarIdentity } from "@/src/app/_components/sidebar-identity";

// Administrator routes. Each page keeps its own administrator access check.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AppShell role="admin" identity={<SidebarIdentity role="admin" />}>{children}</AppShell>;
}
