"use client";

import { useTransition } from "react";
import { Button } from "@/src/components/ui/button";
import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";

export const LEARNING_WORKSPACE_ERROR_TITLE = "Learning workspace unavailable";

/** Message, retry and way back for the student error boundaries. Each boundary supplies its own frame. */
export function LearningWorkspaceErrorBody({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <>
      <p role="alert">Your learning records could not be loaded. Try again in a moment.</p>
      <div className="flex flex-wrap gap-2">
        <Button unstyled pending={pending} pendingMessage="Loading your learning records"
          onClick={() => startTransition(retry)} data-phase-one-action="primary">Try again</Button>
        <Link href={PATHS.STUDENT.HOME} data-phase-one-action="secondary">Back to dashboard</Link>
      </div>
    </>
  );
}
