import { createHash } from "node:crypto";
import type { NextResponse } from "next/server";
import { emailLinkHead, emailLinkPrompt, emailLinkRedirect, readEmailLinkSubmission } from "@/src/features/accounts/authentication/email-link";
import { createIsolatedAuthClient } from "@/src/infrastructure/supabase/server";

const MAX_CONFIRMATIONS_IN_FLIGHT = 256;
const confirming = new Set<string>();

export function GET(request: Request): NextResponse {
  return emailLinkPrompt(request, "signup");
}

export async function POST(request: Request): Promise<NextResponse> {
  const submission = await readEmailLinkSubmission(request, "signup");
  if (!submission) return emailLinkRedirect("/confirm-email/invalid");

  // shortcut: only guards this process, use a shared guard before running multiple instances.
  const fingerprint = createHash("sha256").update(submission.token).digest("hex");
  if (confirming.has(fingerprint) || confirming.size >= MAX_CONFIRMATIONS_IN_FLIGHT) {
    return emailLinkRedirect("/confirm-email/invalid");
  }

  confirming.add(fingerprint);
  try {
    const client = createIsolatedAuthClient();
    const { data, error } = await client.auth.verifyOtp({ type: "signup", token_hash: submission.token });
    if (data.session) {
      const revocation = await client.auth.signOut({ scope: "local" }).catch(() => ({ error: true }));
      if (revocation.error) console.warn("Could not confirm revocation of the email confirmation session");
    }
    return emailLinkRedirect(!error && data.user?.email_confirmed_at
      ? "/confirm-email/verified"
      : "/confirm-email/invalid");
  } catch {
    console.warn("Email confirmation did not complete");
    return emailLinkRedirect("/confirm-email/invalid");
  } finally {
    confirming.delete(fingerprint);
  }
}

export function HEAD(): Response {
  return emailLinkHead();
}
