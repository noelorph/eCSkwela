"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recoveryCookie, recoveryCookiePath, replaceRecoveredPassword } from "@/src/lib/accounts/password-recovery";
import { createClient } from "@/src/lib/supabase/server";
import { changeAccountPassword, type ChangePasswordResult } from "@/src/lib/accounts/change-password";
import { PASSWORD_LENGTH_MESSAGE } from "@/src/lib/validation/password";

const resetEmail = z.string().trim().pipe(z.email().max(254));
const confirmation = "Check your inbox and spam folder for a password reset link. If it does not arrive, try again later.";

type ResetRequestResult = { message: string; emailError?: string };

export async function requestPasswordReset(_previous: ResetRequestResult, form: FormData): Promise<ResetRequestResult> {
  const email = resetEmail.safeParse(form.get("email"));
  if (!email.success) return { message: "Check the email address.", emailError: "Enter a valid email address." };

  try {
    const client = await createClient();
    const { error } = await client.auth.resetPasswordForEmail(email.data);
    if (error) console.warn("Password reset request did not complete", { code: error.code });
  } catch {
    console.warn("Password reset request failed before the provider returned a response");
  }
  return { message: confirmation };
}

type ResetPasswordResult = { message: string; invalidPassword?: true };

export async function resetPassword(
  formId: string, _previous: ResetPasswordResult, form: FormData,
): Promise<ResetPasswordResult> {
  const cookieStore = await cookies();
  const handle = cookieStore.get(recoveryCookie)?.value;
  if (!handle) redirect("/reset-password/invalid");

  const outcome = await replaceRecoveredPassword(handle, formId, {
    password: form.get("password"),
    confirmation: form.get("confirmation"),
  });
  if (outcome === "invalid-password") {
    return { message: `Enter matching passwords. ${PASSWORD_LENGTH_MESSAGE}`, invalidPassword: true };
  }
  if (outcome === "retry") return { message: "We could not check your reset link. Try again." };
  if (outcome === "invalid-link") redirect("/reset-password/invalid");

  cookieStore.set(recoveryCookie, "", { maxAge: 0, path: recoveryCookiePath });
  if (outcome === "failed") redirect("/reset-password/invalid");
  redirect("/sign-in?password=changed");
}

export async function changePassword(_previous: ChangePasswordResult, form: FormData): Promise<ChangePasswordResult> {
  const result = await changeAccountPassword({
    currentPassword: form.get("current_password"),
    password: form.get("password"),
    confirmation: form.get("confirmation"),
  });
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  return result;
}
