import type { NextResponse } from "next/server";
import { PATHS } from "@/src/config/paths";
import { emailLinkHead, emailLinkPrompt, emailLinkRedirect, readEmailLinkSubmission } from "@/src/features/accounts/authentication/callbacks/email-link.server";
import { beginPasswordRecovery, recoveryCookie, recoveryCookiePath } from "@/src/features/accounts/authentication/password/recovery/password-recovery.server";

export function GET(request: Request): NextResponse {
  return emailLinkPrompt(request, "recovery");
}

export async function POST(request: Request): Promise<NextResponse> {
  const submission = await readEmailLinkSubmission(request, "recovery");
  if (!submission) return emailLinkRedirect(PATHS.AUTH.RESET_PASSWORD_INVALID);
  const recovery = await beginPasswordRecovery(submission.token);
  if (!recovery) return emailLinkRedirect(PATHS.AUTH.RESET_PASSWORD_INVALID);

  const response = emailLinkRedirect(PATHS.AUTH.RESET_PASSWORD);
  response.cookies.set(recoveryCookie, recovery.handle, {
    httpOnly: true,
    secure: submission.origin.startsWith("https://"),
    sameSite: "lax",
    maxAge: recovery.maxAge,
    path: recoveryCookiePath,
  });
  return response;
}

export function HEAD(): Response {
  return emailLinkHead();
}
