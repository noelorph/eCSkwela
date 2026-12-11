"use server";

import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { revokeCurrentSession } from "../mutations/revoke-current-session.server";

const unconfirmedSignOut = "We could not confirm sign-out. Try again.";

export async function signOut(): Promise<{ message: string }> {
  try {
    if (!await revokeCurrentSession()) return { message: unconfirmedSignOut };
  } catch {
    return { message: unconfirmedSignOut };
  }
  redirect(PATHS.AUTH.SIGN_IN);
}
