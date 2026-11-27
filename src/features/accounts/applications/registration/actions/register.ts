"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { createClient } from "@/src/infrastructure/supabase/server";
import { PASSWORD_LENGTH_MESSAGE } from "@/src/features/accounts/authentication/password/schemas/password.schema";
import { registrationSchema } from "../schemas/registration.schema";
import { startConfirmationCooldown } from "../server/confirmation-resend.server";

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
  redirect(PATHS.AUTH.CONFIRM_EMAIL);
}
