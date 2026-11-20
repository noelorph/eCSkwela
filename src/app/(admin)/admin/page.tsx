import { Suspense } from "react";
import { RoleHome } from "@/src/lib/access/role-home";

export const metadata = { title: "Administrator home" };

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Checking account access…</p>}>
      <RoleHome role="admin" />
    </Suspense>
  );
}
