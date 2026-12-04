"use client";

import { useActionState } from "react";
import { Button } from "@/src/components/ui/button";
import { signOut } from "../actions/sign-out";

export function SignOutForm() {
  const [message, action, pending] = useActionState(signOut, "");

  return (
    <form action={action}>
      <Button unstyled type="submit" pending={pending} pendingMessage={message ? "Retrying sign-out" : "Signing out"}>
        {message ? "Retry sign-out" : "Sign out"}
      </Button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
