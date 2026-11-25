import type { ReactNode } from "react";
import { AppShell } from "@/src/components/app-shell/app-shell";
import { SidebarIdentity } from "@/src/components/app-shell/sidebar-identity";

// Administrator routes. Each page keeps its own administrator access check.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AppShell role="admin" identity={<SidebarIdentity />}>{children}</AppShell>;
}
