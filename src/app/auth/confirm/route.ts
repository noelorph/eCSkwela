import type { NextResponse } from "next/server";
import { emailLinkHead, emailLinkPrompt, emailLinkRedirect, readEmailLinkSubmission } from "@/src/features/accounts/authentication/callbacks/email-link.server";
import { confirmEmail } from "@/src/features/accounts/applications/registration/mutations/confirm-email.server";

export function GET(request: Request): NextResponse {
  return emailLinkPrompt(request, "signup");
}

export async function POST(request: Request): Promise<NextResponse> {
  const submission = await readEmailLinkSubmission(request, "signup");
  if (!submission) return emailLinkRedirect("/confirm-email/invalid");

  const confirmed = await confirmEmail(submission.token);
  return emailLinkRedirect(confirmed ? "/confirm-email/verified" : "/confirm-email/invalid");
}

export function HEAD(): Response {
  return emailLinkHead();
}
