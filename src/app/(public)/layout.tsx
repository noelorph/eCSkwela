import type { ReactNode } from "react";
import { PublicFrame } from "@/src/components/app-shell/public-frame";

// Pages used before an account is signed in: one centred panel, no sidebar.
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicFrame>{children}</PublicFrame>;
}
