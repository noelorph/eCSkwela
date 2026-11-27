"use server";

import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { verifyTotp } from "../mutations/verify-totp.server";
import { mfaCodeInput } from "../schemas/authenticator-code.schema";
import { createClient } from "@/src/infrastructure/supabase/server";

type Verification = { status: "idle" } | { status: "error" | "unavailable" | "denied"; message: string };

export async function verifyAuthenticator(_previous: Verification, form: FormData): Promise<Verification> {
  const input = mfaCodeInput.safeParse({ factorId: form.get("factor_id"), code: form.get("code") });
  if (!input.success) return { status: "error", message: "Enter the six-digit code from your authenticator." };

  const { client, commitCookies } = await createClient({ deferCookieWrites: true });
  const outcome = await verifyTotp(client, input.data);
  if (typeof outcome === "object") redirect(`${PATHS.AUTH.SIGN_IN}?session=${outcome.reason}`);
  if (outcome === "invalid-code") return { status: "error", message: "Verification failed. Check the code and try again." };
  if (outcome === "challenge-expired") {
    return { status: "error", message: "The challenge expired. Enter the current code from your authenticator and try again." };
  }
  if (outcome === "provider-unavailable") {
    return { status: "unavailable", message: "Verification is temporarily unavailable. Try again in a moment." };
  }
  if (outcome !== "verified") return { status: "denied", message: "Verification is unavailable. Reload or sign in again." };

  commitCookies();
  redirect(PATHS.ADMIN.HOME);
}
