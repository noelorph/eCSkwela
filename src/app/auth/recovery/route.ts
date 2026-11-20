import { NextResponse } from "next/server";
import { beginPasswordRecovery, recoveryCookie, recoveryCookiePath } from "@/src/lib/accounts/password-recovery";
import { recoveryToken } from "@/src/lib/validation/password";

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const token = recoveryToken.safeParse(url.searchParams.get("token_hash"));
  const recovery = url.searchParams.get("type") === "recovery" && token.success
    ? await beginPasswordRecovery(token.data)
    : null;
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: recovery ? recoveryCookiePath : `${recoveryCookiePath}/invalid`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
  if (!recovery) return response;

  response.cookies.set(recoveryCookie, recovery.handle, {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    maxAge: recovery.maxAge,
    path: recoveryCookiePath,
  });
  return response;
}

// A HEAD probe must not redeem a recovery link.
export function HEAD(): Response {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}
