"use client";

import { useFormStatus } from "react-dom";
import { formClasses as form } from "@/src/components/ui/field";

export function RequestLinkButton() {
  const { pending } = useFormStatus();
  return <button data-phase-one-action="primary" className={form.submit} type="submit" disabled={pending}>
    {pending ? "Requesting a new link…" : "Request a new link"}
  </button>;
}
