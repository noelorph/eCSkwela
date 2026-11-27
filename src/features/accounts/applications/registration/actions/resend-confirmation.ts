"use server";

import { createIsolatedAuthClient } from "@/src/infrastructure/supabase/server";
import { registrationSchema } from "../schemas/registration.schema";
import {
  readConfirmationCooldown, startConfirmationCooldown, type ConfirmationCooldown,
} from "../server/confirmation-resend.server";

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
