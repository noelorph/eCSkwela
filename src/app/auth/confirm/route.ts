import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/src/lib/supabase/server";

const MAX_CONFIRMATIONS_IN_FLIGHT = 256;
const confirming = new Set<string>();

function confirmationRedirect(outcome: "invalid" | "verified"): NextResponse {
  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: `/confirm-email/${outcome}`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function GET(request: Request): Promise<NextResponse> {
  const params = new URL(request.url).searchParams;
  const tokenHash = params.get("token_hash");
  if (!tokenHash || tokenHash.length > 512 || params.get("type") !== "email") {
    return confirmationRedirect("invalid");
  }

  // Reserve the link before contacting Auth, which can accept concurrent exchanges.
  const fingerprint = createHash("sha256").update(tokenHash).digest("hex");
  if (confirming.has(fingerprint) || confirming.size >= MAX_CONFIRMATIONS_IN_FLIGHT) {
    return confirmationRedirect("invalid");
  }

  confirming.add(fingerprint);
  try {
    const { client, commitCookies } = await createClient({ deferCookieWrites: true });
    const { data, error } = await client.auth.verifyOtp({ type: "email", token_hash: tokenHash });
    if (error || !data.session || !data.user?.email_confirmed_at) return confirmationRedirect("invalid");
    commitCookies();
    return confirmationRedirect("verified");
  } catch {
    console.warn("Email confirmation did not complete");
    return confirmationRedirect("invalid");
  } finally {
    confirming.delete(fingerprint);
  }
}

export function HEAD(): Response {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}
