"use client";

import { useEffect, useState } from "react";
import { PENDING_DELAY_MS } from "./pending-delay";

export function useDelayedPending(pending: boolean) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setVisible(true), PENDING_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      setVisible(false);
    };
  }, [pending]);

  return pending && visible;
}

export function PendingStatus({ message }: { message?: string }) {
  const visible = useDelayedPending(Boolean(message));
  return <span className="sr-only" aria-live="polite" aria-atomic="true">{visible ? message : ""}</span>;
}
