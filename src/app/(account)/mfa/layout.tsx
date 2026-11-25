import type { ReactNode } from "react";
import { PublicFrame } from "@/src/components/app-shell/public-frame";

// Administrator verification happens before administrator access is granted, so it uses the
// sign-in frame rather than the administrator sidebar.
export default function MfaLayout({ children }: { children: ReactNode }) {
  return <PublicFrame>{children}</PublicFrame>;
}
