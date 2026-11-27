import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";

export default function Home() {
  redirect(PATHS.AUTH.SIGN_IN);
}
