import { RoleHome } from "@/src/lib/access/role-home";

export const metadata = { title: "Student home" };

export default function Page() {
  return <RoleHome role="student" />;
}
