import { RoleHome } from "@/src/lib/access/role-home";

export const metadata = { title: "Professor home" };

export default function Page() {
  return <RoleHome role="professor" />;
}
