import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";

export default function Page() {
  redirect(PATHS.PROFESSOR.HOME);
}
