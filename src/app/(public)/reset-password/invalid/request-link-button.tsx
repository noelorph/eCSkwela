"use client";

import { useFormStatus } from "react-dom";

export function RequestLinkButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>
    {pending ? "Requesting a new link…" : "Request a new link"}
  </button>;
}
