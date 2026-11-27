import type { ReactNode } from "react";
import { PublicFrame } from "@/src/app/_components/public-frame";

export default function AccountAccessLayout({ children }: { children: ReactNode }) {
  return <PublicFrame>{children}</PublicFrame>;
}
