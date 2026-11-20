"use client";

import { useActionState } from "react";
import { signOut } from "@/src/app/actions/session";

export function SignOutForm() {
  const [message, action, pending] = useActionState(signOut, "");

  return (
    <form action={action}>
      <button type="submit" disabled={pending}>
        {message
          ? (pending ? "Retrying sign-out…" : "Retry sign-out")
          : (pending ? "Signing out…" : "Sign out")}
      </button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
