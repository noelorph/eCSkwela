"use client";

import { useTransition } from "react";
import Link from "next/link";
import { PATHS } from "@/src/config/paths";

export const LEARNING_WORKSPACE_ERROR_TITLE = "Learning workspace unavailable";

/** Message, retry and way back for the student error boundaries. Each boundary supplies its own frame. */
export function LearningWorkspaceErrorBody({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <>
      <p role="alert">Your learning records could not be loaded. Try again in a moment.</p>
      {pending && <p role="status">Loading your learning records…</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => startTransition(retry)}
          data-phase-one-action="primary">Try again</button>
        <Link href={PATHS.STUDENT.HOME} data-phase-one-action="secondary">Back to dashboard</Link>
      </div>
    </>
  );
}
