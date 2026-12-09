"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { Button, type ButtonVariant } from "@/src/components/ui/button";
import { useToast } from "@/src/components/ui/toast";
import { PATHS } from "@/src/config/paths";
import { startPath } from "./path-actions";

export function NewPathButton({ label, variant }: { label: string; variant?: ButtonVariant }) {
  const router = useRouter();
  const toast = useToast();
  const requestKey = useRef<string | null>(null);
  const [pending, startTransition] = useTransition();

  function create() {
    startTransition(async () => {
      try {
        const result = await startPath(requestKey.current ??= crypto.randomUUID());
        if (result.status === "created") {
          requestKey.current = null;
          router.push(PATHS.STUDENT.RECOMMENDATION(result.pathId));
          return;
        }
        if (result.status !== "unavailable") requestKey.current = null;
        toast(result.message ?? "The conversation could not be opened. Try again.", "error");
      } catch {
        toast("The conversation could not be opened. Try again.", "error");
      }
    });
  }

  return <Button variant={variant} onClick={create} pending={pending} pendingMessage="Opening conversation">{label}</Button>;
}
