"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { Button } from "@/src/components/ui/button";
import { useToast } from "@/src/components/ui/toast";
import { PATHS } from "@/src/config/paths";
import { startPath } from "./path-actions";

export function NewPathButton() {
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
        toast(result.message ?? "A new path could not be opened. Try again.", "error");
      } catch {
        toast("A new path could not be confirmed. Try again.", "error");
      }
    });
  }

  return <Button variant="primary" onClick={create} pending={pending} pendingMessage="Opening new path">New path</Button>;
}
