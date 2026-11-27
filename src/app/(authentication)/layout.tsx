import type { ReactNode } from "react";
import { PublicFrame } from "@/src/app/_components/public-frame";

export default function AuthenticationLayout({ children }: { children: ReactNode }) {
  return <PublicFrame>{children}</PublicFrame>;
}
