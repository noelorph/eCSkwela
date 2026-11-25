"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import {
  readConfirmationCooldown, startConfirmationCooldown, type ConfirmationCooldown,
} from "./confirmation-resend";
import { createClient, createIsolatedAuthClient } from "@/src/infrastructure/supabase/server";
import { registrationSchema } from "./registration-schema";
import { PASSWORD_LENGTH_MESSAGE } from "@/src/features/accounts/authentication/password-schema";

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

  await startConfirmationCooldown();
  redirect("/confirm-email");
}

type ResendResult = { message: string; emailError?: string; retry?: ConfirmationCooldown };
const resendNotice = "Check your inbox and spam folder for a confirmation email. If it does not arrive, try again when resend is available.";

export async function resendConfirmation(_previous: ResendResult, form: FormData): Promise<ResendResult> {
  const email = form.get("email");
  const { email: emailSchema } = registrationSchema.shape;
  const input = emailSchema.safeParse(email);
  if (!input.success) return { message: "Check the email address.", emailError: "Enter a valid email address." };

  const activeCooldown = await readConfirmationCooldown();
  if (activeCooldown) return { message: resendNotice, retry: activeCooldown };

  const retry = await startConfirmationCooldown();
  try {
    const client = createIsolatedAuthClient();
    await client.auth.resend({ type: "signup", email: input.data });
  } catch {
    // Delivery and provider errors share the same feedback for every address.
  }
  return { message: resendNotice, retry };
}
