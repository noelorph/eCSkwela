import type { ReactNode } from "react";
import { PublicFrame } from "@/src/app/_components/public-frame";

// Account pages for people without a working role area (pending, rejected or restricted accounts):
// the sign-in frame, without a role sidebar.
export default function StandaloneAccountLayout({ children }: { children: ReactNode }) {
  return <PublicFrame>{children}</PublicFrame>;
}
