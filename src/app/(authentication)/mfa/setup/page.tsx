import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";

export default function MfaSetupPage() {
  redirect(PATHS.AUTH.MFA);
}
