"use client";

import { useActionState } from "react";
import { Button } from "@/src/components/ui/button";
import { useActionToast } from "@/src/components/ui/toast";
import { clearCatalogueCache } from "@/src/features/courses/catalogue/catalogue-cache";
import { signOut } from "../actions/sign-out";

export function SignOutForm() {
  const [result, action, pending] = useActionState(signOut, { message: "" });
  const { message } = result;
  useActionToast(result, message, "error");

  return (
    <form action={action} onSubmit={clearCatalogueCache}>
      <Button unstyled type="submit" pending={pending} pendingMessage={message ? "Retrying sign-out" : "Signing out"}>
        {message ? "Retry sign-out" : "Sign out"}
      </Button>
    </form>
  );
}
