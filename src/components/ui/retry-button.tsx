"use client";

import { Button } from "@/src/components/ui/button";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <Button unstyled pending={pending} pendingMessage="Trying again"
    onClick={() => startTransition(() => router.refresh())}>Try again</Button>;
}
