import "server-only";
import { cookies, headers } from "next/headers";
import { isLoopbackHttp } from "@/src/infrastructure/supabase/session-cookies";

const cookieName = "ecskwela-confirmation-resend";
const cooldownSeconds = 60;

export type ConfirmationCooldown = { seconds: number; until: number };

export async function readConfirmationCooldown(): Promise<ConfirmationCooldown | undefined> {
  const until = Number((await cookies()).get(cookieName)?.value);
  const seconds = Math.ceil((until - Date.now()) / 1000);
  if (Number.isSafeInteger(until) && seconds > 0 && seconds <= cooldownSeconds) {
    return { seconds, until };
  }
}

export async function startConfirmationCooldown(): Promise<ConfirmationCooldown> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const until = Date.now() + cooldownSeconds * 1000;
  cookieStore.set(cookieName, String(until), {
    httpOnly: true,
    sameSite: "lax",
    secure: !isLoopbackHttp(requestHeaders),
    path: "/confirm-email",
    maxAge: cooldownSeconds,
  });
  return { seconds: cooldownSeconds, until };
}
