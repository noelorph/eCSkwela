"use client";

import { useFormStatus } from "react-dom";

export function RefreshStatusButton() {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending}>
      {pending ? "Refreshing status…" : "Refresh status"}
    </button>
  );
}
