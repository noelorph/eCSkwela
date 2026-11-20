"use server";

import { redirect } from "next/navigation";
import { mfaCodeInput, verifyTotp } from "@/src/lib/access/mfa";
import { createClient } from "@/src/lib/supabase/server";

type Verification = { status: "idle" } | { status: "error"; message: string };

export async function verifyAuthenticator(_previous: Verification, form: FormData): Promise<Verification> {
  const input = mfaCodeInput.safeParse({ factorId: form.get("factor_id"), code: form.get("code") });
  if (!input.success) return { status: "error", message: "Enter the six-digit code from your authenticator." };

  const { client, commitCookies } = await createClient({ deferCookieWrites: true });
  const outcome = await verifyTotp(client, input.data);
  if (outcome === "invalid-code") return { status: "error", message: "Verification failed. Check the code and try again." };
  if (outcome !== "verified") return { status: "error", message: "Verification is unavailable. Reload or sign in again." };

  commitCookies();
  redirect("/admin");
}
