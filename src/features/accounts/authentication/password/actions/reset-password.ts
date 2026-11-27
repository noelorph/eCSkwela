"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { recoveryCookie, recoveryCookiePath, replaceRecoveredPassword } from "../recovery/password-recovery.server";
import { PASSWORD_LENGTH_MESSAGE } from "../schemas/password.schema";

type ResetPasswordResult = { message: string; invalidPassword?: true };

export async function resetPassword(
  formId: string, _previous: ResetPasswordResult, form: FormData,
): Promise<ResetPasswordResult> {
  const cookieStore = await cookies();
  const handle = cookieStore.get(recoveryCookie)?.value;
  if (!handle) redirect(PATHS.AUTH.RESET_PASSWORD_INVALID);

  const outcome = await replaceRecoveredPassword(handle, formId, {
    password: form.get("password"),
    confirmation: form.get("confirmation"),
  });
  if (outcome === "invalid-password") {
    return { message: `Enter matching passwords. ${PASSWORD_LENGTH_MESSAGE}`, invalidPassword: true };
  }
  if (outcome === "retry") return { message: "We could not check your reset link. Try again." };
  if (outcome === "invalid-link") redirect(PATHS.AUTH.RESET_PASSWORD_INVALID);

  cookieStore.set(recoveryCookie, "", { maxAge: 0, path: recoveryCookiePath });
  if (outcome === "failed") redirect(PATHS.AUTH.RESET_PASSWORD_INVALID);
  redirect(`${PATHS.AUTH.SIGN_IN}?password=changed`);
}
