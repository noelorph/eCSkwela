"use server";

import { createClient } from "@/src/infrastructure/supabase/server";
import { passwordResetEmailSchema } from "../schemas/password-reset-email.schema";

const confirmation = "Check your inbox and spam folder for a password reset link. If it does not arrive, try again later.";

type ResetRequestResult = { message: string; emailError?: string };

export async function requestPasswordReset(_previous: ResetRequestResult, form: FormData): Promise<ResetRequestResult> {
  const email = passwordResetEmailSchema.safeParse(form.get("email"));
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
