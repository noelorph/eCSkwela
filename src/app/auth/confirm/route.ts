import type { NextResponse } from "next/server";
import { PATHS } from "@/src/config/paths";
import { emailLinkHead, emailLinkPrompt, emailLinkRedirect, readEmailLinkSubmission } from "@/src/features/accounts/authentication/callbacks/email-link.server";
import { confirmEmail } from "@/src/features/accounts/applications/registration/mutations/confirm-email.server";

export function GET(request: Request): NextResponse {
  return emailLinkPrompt(request, "signup");
}

export async function POST(request: Request): Promise<NextResponse> {
  const submission = await readEmailLinkSubmission(request, "signup");
  if (!submission) return emailLinkRedirect(PATHS.AUTH.CONFIRM_EMAIL_INVALID);

  const confirmed = await confirmEmail(submission.token);
  return emailLinkRedirect(confirmed ? PATHS.AUTH.CONFIRM_EMAIL_VERIFIED : PATHS.AUTH.CONFIRM_EMAIL_INVALID);
}

export function HEAD(): Response {
  return emailLinkHead();
}
