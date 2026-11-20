"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/src/lib/supabase/server";
import { registrationSchema } from "@/src/lib/validation/registration";
import { PASSWORD_LENGTH_MESSAGE } from "@/src/lib/validation/password";

type RegisterResult = {
  message: string;
  fields?: Partial<Record<keyof z.infer<typeof registrationSchema>, string>>;
};
const registrationFailure = { message: "Registration could not be completed. Try again." };

export async function register(_previous: RegisterResult, form: FormData): Promise<RegisterResult> {
  const input = registrationSchema.safeParse({
    fullName: form.get("full_name"),
    email: form.get("email"),
    password: form.get("password"),
    requestedRole: form.get("requested_role"),
  });
  if (!input.success) {
    const { fieldErrors } = z.flattenError(input.error);
    return {
      message: "Check your name, email, password, and requested role.",
      fields: {
        fullName: fieldErrors.fullName?.[0],
        email: fieldErrors.email && "Enter a valid email address.",
        password: fieldErrors.password && PASSWORD_LENGTH_MESSAGE,
        requestedRole: fieldErrors.requestedRole && "Select Student or Professor.",
      },
    };
  }

  try {
    const client = await createClient();
    const { error } = await client.auth.signUp({
      email: input.data.email,
      password: input.data.password,
      options: {
        data: { full_name: input.data.fullName, requested_role: input.data.requestedRole },
      },
    });
    if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
      return registrationFailure;
    }
  } catch {
    return registrationFailure;
  }

  redirect("/confirm-email");
}

type ResendResult = { message: string; emailError?: string; failed?: true; retry?: { seconds: number; until: number } };

export async function resendConfirmation(_previous: ResendResult, form: FormData): Promise<ResendResult> {
  const email = form.get("email");
  const { email: emailSchema } = registrationSchema.shape;
  const input = emailSchema.safeParse(email);
  if (!input.success) return { message: "Check the email address.", emailError: "Enter a valid email address." };

  const failure: ResendResult = { message: "The resend request could not be completed. Try again.", failed: true };
  try {
    const client = await createClient();
    const { error } = await client.auth.resend({ type: "signup", email: input.data });
    if (error?.code === "over_email_send_rate_limit" || error?.status === 429) {
      const seconds = Number(error.message.match(/\bafter (\d+) seconds?\b/i)?.[1]);
      const until = Date.now() + seconds * 1000;
      if (seconds > 0 && Number.isSafeInteger(until)) {
        return { message: "The email provider has limited resend requests.", retry: { seconds, until } };
      }
      return { message: "The email provider has limited resend requests. Try again later." };
    }
    if (error && error.code !== "user_not_found") return failure;
  } catch {
    return failure;
  }
  return { message: "If a confirmation is pending, check your email." };
}
