import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";

export default function ResetCompletePage(): never {
  redirect(PATHS.AUTH.SIGN_IN);
}
