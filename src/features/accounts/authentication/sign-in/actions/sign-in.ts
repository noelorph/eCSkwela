"use server";

import { redirect } from "next/navigation";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { getSignInDestination } from "../queries/get-sign-in-destination.server";
import { createClient } from "@/src/infrastructure/supabase/server";
import { signInCredentialsSchema } from "../schemas/sign-in-credentials.schema";

const SIGN_IN_FAILED = "Sign-in failed. Check your email and password.";
const SIGN_IN_UNAVAILABLE = "Sign-in is temporarily unavailable. Try again in a moment.";

export async function signIn(_previous: string, form: FormData): Promise<string> {
  const input = signInCredentialsSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!input.success) return "Enter a valid email and password.";

  let destination;
  try {
    const { client, commitCookies } = await createClient({ deferCookieWrites: true });
    const { data, error } = await client.auth.signInWithPassword(input.data);
    if (isAuthProviderUnavailable(error)) return SIGN_IN_UNAVAILABLE;
    if (error || !data.session) return SIGN_IN_FAILED;

    destination = await getSignInDestination(client);
    if (!destination || destination === "provider-unavailable") {
      await client.auth.signOut({ scope: "local" });
      return destination === "provider-unavailable" ? SIGN_IN_UNAVAILABLE : SIGN_IN_FAILED;
    }
    commitCookies();
  } catch (error) {
    return isAuthProviderUnavailable(error) ? SIGN_IN_UNAVAILABLE : SIGN_IN_FAILED;
  }

  redirect(destination);
}
