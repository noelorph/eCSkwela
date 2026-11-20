"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getSignInDestination } from "@/src/lib/access/sign-in";
import { createClient } from "@/src/lib/supabase/server";

const credentials = z.object({ email: z.email(), password: z.string().min(1) });
const SIGN_IN_FAILED = "Sign-in failed. Check your email and password.";

export async function signIn(_previous: string, form: FormData): Promise<string> {
  const input = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!input.success) return "Enter a valid email and password.";

  let destination;
  try {
    const { client, commitCookies } = await createClient({ deferCookieWrites: true });
    const { data, error } = await client.auth.signInWithPassword(input.data);
    if (error || !data.session) return SIGN_IN_FAILED;

    destination = await getSignInDestination(client);
    if (!destination) {
      await client.auth.signOut({ scope: "local" });
      return SIGN_IN_FAILED;
    }
    commitCookies();
  } catch {
    return SIGN_IN_FAILED;
  }

  redirect(destination);
}
