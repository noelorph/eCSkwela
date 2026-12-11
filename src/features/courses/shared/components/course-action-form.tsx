"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/src/components/ui/button";
import { Link } from "@/src/components/ui/navigation-link";
import { useActionToast, useToast } from "@/src/components/ui/toast";
import { PATHS } from "@/src/config/paths";
import text from "@/src/components/ui/text.module.css";
import { Feedback } from "@/src/components/ui/feedback";
import type { CourseActionState } from "../types/action-state";

type FormAction = (state: CourseActionState, data: FormData) => Promise<CourseActionState>;

export function CourseActionFeedback({ state, editableFields = false, announce = true }: {
  state: CourseActionState;
  editableFields?: boolean;
  announce?: boolean;
}) {
  const stale = state.status === "error" && state.code === "STALE_REVISION";
  const showInline = stale || (editableFields && state.status === "error" && Object.keys(state.field_errors ?? {}).length > 0);
  useActionToast(state, announce && !showInline && state.status !== "idle" ? state.message : undefined,
    state.status === "success" ? "success" : "error");

  if (state.status !== "error") return null;
  const reload = stale || state.recovery === "reload";
  return (
    <div className={showInline ? "phase-one-error-summary" : "grid gap-1"}>
      {showInline && <Feedback kind="error" focus>{state.message}</Feedback>}
      <CourseFailureReference reference={state.request_id} />
      {reload && <div>
        <Button onClick={() => window.location.reload()}>
          {stale || editableFields ? "Discard unsaved changes and reload" : "Reload to check"}
        </Button>
      </div>}
      {state.code === "AUTHENTICATION_REQUIRED" && <Link className={text.textLink} href={PATHS.AUTH.SIGN_IN}>Sign in to continue</Link>}
    </div>
  );
}

export function CourseFailureReference({ reference }: { reference: string }) {
  return <p className="mt-1 break-all text-sm">Reference {reference}</p>;
}

export function CourseActionForm({
  action, fields = {}, children, label, pendingMessage, labelContext, variant = "primary", disabled = false,
}: {
  action: FormAction;
  fields?: Record<string, string | number>;
  children?: ReactNode;
  label: string;
  pendingMessage: string;
  labelContext?: string;
  variant?: "primary" | "secondary";
  disabled?: boolean;
}) {
  const showToast = useToast();
  const [state, runAction, pending] = useActionState(async (previous: CourseActionState, form: FormData) => {
    const result = await action(previous, form);
    // A successful action can remove its own form when Next.js refreshes the saved records.
    if (result.status === "success") showToast(result.message, "success");
    else if (result.status === "error" && result.code !== "STALE_REVISION") showToast(result.message, "error");
    return result;
  }, { status: "idle" });

  return (
    <form action={runAction} className="grid items-start justify-items-start gap-3">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <Button type="submit" variant={variant} disabled={disabled} pending={pending} pendingMessage={pendingMessage}
        aria-label={labelContext ? `${label} (${labelContext})` : undefined}>
        {label}
      </Button>
      <CourseActionFeedback state={state} announce={false} />
    </form>
  );
}
