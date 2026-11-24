"use client";

import { useActionState, useEffect, useState } from "react";
import { saveProfile } from "@/src/app/actions/profile";
import { Feedback } from "@/src/components/ui/feedback";
import { Field } from "@/src/components/ui/field";
import { UNSAVED_PROFILE_NAME } from "@/src/lib/accounts/profile-draft";
import type { ProfileSaveResult } from "@/src/lib/accounts/profile";
import styles from "./profile.module.css";

export function ProfileForm({ fullName }: { fullName: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [state, action, pending] = useActionState(
    async (previous: ProfileSaveResult, data: FormData) => {
      const result = await saveProfile(previous, data);
      if (result.status === "saved") setDraft(null);
      return result;
    },
    { status: "idle" },
  );
  const savedName = state.status === "saved" ? state.fullName : fullName;
  const name = draft ?? savedName;
  const dirty = name !== savedName;

  useEffect(() => {
    // Preserve only the fact that an edit was discarded across an expired-session redirect.
    if (dirty) window.sessionStorage.setItem(UNSAVED_PROFILE_NAME, "true");
    else window.sessionStorage.removeItem(UNSAVED_PROFILE_NAME);
    if (!dirty) return;

    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [dirty]);

  return (
    <form action={action} className="phase-one-form">
      {state.status === "invalid" && <div className="phase-one-error-summary">
        <Feedback kind="error" focus fields={[{ id: "full-name", label: "Full name" }]}>
          Check your full name.
        </Feedback>
      </div>}
      <Field id="full-name" label="Full name" name="full_name" autoComplete="name" value={name}
        onChange={(event) => {
          setDraft(event.target.value);
        }} readOnly={pending} error={state.status === "invalid" ? state.message : undefined} maxLength={200} required />
      {dirty && <p className={styles.unsaved}>You have unsaved name changes.</p>}
      <div className={styles.actions}>
        <button data-phase-one-action="primary" type="submit" disabled={pending}>
          {pending ? "Saving changes…" : "Save changes"}
        </button>
        {dirty && (
          <button data-phase-one-action="secondary" type="button" disabled={pending} onClick={() => {
            if (window.confirm("Discard unsaved name changes?")) setDraft(null);
          }}>Discard changes</button>
        )}
      </div>
      {state.status === "saved" && <p className="phase-one-notice" data-tone="success" role="status">Profile saved.</p>}
      {state.status === "denied" && <Feedback kind="error">{state.message}</Feedback>}
      {state.status === "unavailable" && <Feedback kind="error">
        Your profile update could not be confirmed. Try saving your changes again in a moment.
      </Feedback>}
      {state.status === "failed" && <Feedback kind="error">
        Your profile could not be saved. Try again. Reference {state.reference}
      </Feedback>}
    </form>
  );
}
