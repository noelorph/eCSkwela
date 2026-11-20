"use client";

import { useActionState, useEffect, useState } from "react";
import { saveProfile } from "@/src/app/actions/profile";
import { Feedback } from "@/src/components/ui/feedback";
import { Field } from "@/src/components/ui/field";
import { UNSAVED_PROFILE_NAME } from "@/src/lib/accounts/profile-draft";
import type { ProfileSaveResult } from "@/src/lib/accounts/profile";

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
    <form action={action}>
      {state.status === "invalid" && <Feedback kind="error" focus fields={[{ id: "full-name", label: "Full name" }]}>
        Check your full name.
      </Feedback>}
      <Field id="full-name" label="Full name" name="full_name" autoComplete="name" value={name}
        onChange={(event) => {
          setDraft(event.target.value);
        }} readOnly={pending} error={state.status === "invalid" ? state.message : undefined} maxLength={200} required />
      {dirty && <p>You have unsaved name changes.</p>}
      <button type="submit" disabled={pending}>{pending ? "Saving changes…" : "Save changes"}</button>
      {dirty && (
        <button type="button" disabled={pending} onClick={() => {
          if (window.confirm("Discard unsaved name changes?")) setDraft(null);
        }}>Discard changes</button>
      )}
      {state.status === "saved" && <p role="status">Profile saved.</p>}
      {state.status === "denied" && <p role="alert">{state.message}</p>}
      {state.status === "failed" && <p role="alert">Your profile could not be saved. Try again. Reference {state.reference}</p>}
    </form>
  );
}
