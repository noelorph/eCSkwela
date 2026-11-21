import { RoleHome } from "@/src/lib/access/role-home";

export const metadata = { title: "Administrator home" };

export default function Page() {
  return <RoleHome role="admin" />;
}
