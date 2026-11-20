"use client";

import { Feedback } from "@/src/components/ui/feedback";
import { useActionState, useState } from "react";
import { signIn } from "./actions";

export function SignInForm() {
  const [message, action, pending] = useActionState(signIn, "");
  const [email, setEmail] = useState("");

  return (
    <form action={action}>
      <Feedback kind="error" focus>{message}</Feedback>
      <label htmlFor="email">Email address</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      <button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
