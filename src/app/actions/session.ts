"use server";

import { redirect } from "next/navigation";
import { revokeCurrentSession } from "@/src/lib/access/revoke-session";

export async function signOut(): Promise<string> {
  try {
    if (!await revokeCurrentSession()) return "We could not confirm sign-out. You are still signed in. Try again.";
  } catch {
    return "We could not confirm sign-out. You are still signed in. Try again.";
  }
  redirect("/sign-in");
}
