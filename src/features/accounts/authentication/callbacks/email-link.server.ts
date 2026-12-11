import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppOrigin } from "@/src/config/env.server";
import { PATHS } from "@/src/config/paths";
import { themeScript, themeToggleStyles } from "@/src/components/ui/theme";
import { emailLinkStyles } from "./email-link-styles";

const tokenHashSchema = z.string().regex(/^(pkce_)?[0-9a-f]{56}$/i);
const LOOPBACK = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const MAX_FORM_BYTES = 256;
const privacyHeaders = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const promptStyles = emailLinkStyles + themeToggleStyles;
const scriptHash = createHash("sha256").update(themeScript).digest("base64");
const styleHash = createHash("sha256").update(promptStyles).digest("base64");

type Flow = "signup" | "recovery";

function readToken(params: URLSearchParams, flow: Flow): string | null {
  const tokens = params.getAll("token_hash");
  const types = params.getAll("type");
  if (tokens.length !== 1 || types.length !== 1) return null;
  if (types[0] !== flow && !(flow === "signup" && types[0] === "email")) return null;
  const token = tokenHashSchema.safeParse(tokens[0]);
  return token.success && token.data === token.data.trim() ? token.data : null;
}

export function emailLinkPrompt(request: Request, flow: Flow): NextResponse {
  const token = readToken(new URL(request.url).searchParams, flow);
  const confirmation = flow === "signup";
  if (!token) return emailLinkRedirect(confirmation ? PATHS.AUTH.CONFIRM_EMAIL_INVALID : PATHS.AUTH.RESET_PASSWORD_INVALID);

  const button = confirmation ? "Confirm email" : "Continue to reset password";
  const title = confirmation ? "Confirm your email" : "Reset your password";
  const description = confirmation
    ? "Confirm this email address for your eCSkwela application."
    : "Continue to choose a new password for your eCSkwela account.";
  const action = confirmation ? "/auth/confirm" : "/auth/recovery";
  return new NextResponse(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | eCSkwela</title>
  <script>${themeScript}</script>
  <style>${promptStyles}</style>
</head>
<body>
  <header><span aria-hidden="true">&lt;/&gt;</span>eCSkwela
    <button type="button" data-theme-toggle><span data-theme-label="light">Theme: Light</span><span data-theme-label="dark">Theme: Dark</span></button>
  </header>
  <main>
    <div class="panel">
      <h1>${title}</h1>
      <p>${description}</p>
      <form method="post" action="${action}">
        <input type="hidden" name="type" value="${flow}">
        <input type="hidden" name="token_hash" value="${token}">
        <button type="submit">${button}</button>
      </form>
    </div>
  </main>
</body>
</html>`, {
    headers: {
      ...privacyHeaders,
      // A native form POST needs its Origin header, while the Referer must omit the query.
      "Referrer-Policy": "strict-origin",
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; script-src 'sha256-${scriptHash}'; style-src 'sha256-${styleHash}'`,
    },
  });
}

function expectedOrigin(request: Request): string | null {
  const configuredOrigin = getAppOrigin();
  if (configuredOrigin !== undefined) {
    const url = URL.parse(configuredOrigin);
    if (!url || url.origin !== configuredOrigin) return null;
    if (url.protocol === "https:" || (url.protocol === "http:" && LOOPBACK.test(url.host))) return url.origin;
    return null;
  }

  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  if (!LOOPBACK.test(url.host) || !LOOPBACK.test(host)) return null;
  return URL.parse(`${url.protocol}//${host}`)?.origin ?? null;
}

export async function readEmailLinkSubmission(request: Request, flow: Flow): Promise<{
  token: string;
  origin: string;
} | null> {
  const origin = expectedOrigin(request);
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (!origin || request.headers.get("origin") !== origin ||
    contentType !== "application/x-www-form-urlencoded" || !request.body) return null;

  const reader = request.body.getReader();
  const body = new Uint8Array(MAX_FORM_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > body.length) {
        await reader.cancel();
        return null;
      }
      body.set(value, length);
      length += value.length;
    }
    const params = new URLSearchParams(new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, length)));
    const token = readToken(params, flow);
    return token ? { token, origin } : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function emailLinkRedirect(location: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { ...privacyHeaders, Location: location } });
}

export function emailLinkHead(): Response {
  return new Response(null, { status: 405, headers: { ...privacyHeaders, Allow: "GET, POST" } });
}
