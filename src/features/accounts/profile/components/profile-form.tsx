"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { Feedback } from "@/src/components/ui/feedback";
import { Field, formClasses } from "@/src/components/ui/field";
import { Link } from "@/src/components/ui/navigation-link";
import panel from "@/src/components/ui/panel.module.css";
import text from "@/src/components/ui/text.module.css";
import { ActionToast, useToast } from "@/src/components/ui/toast";
import { useFormDialog } from "@/src/components/ui/use-form-dialog";
import { PATHS } from "@/src/config/paths";
import { saveProfile } from "../actions/save-profile";
import type { ProfileSaveResult } from "../mutations/save-profile-name.server";
import { AccountFacts } from "./account-facts";
import { UNSAVED_PROFILE_NAME } from "./profile-draft";
import styles from "./profile.module.css";

type ProfileFormProps = { fullName: string; email: string; role: string };

export function ProfileForm({ fullName, email, role }: ProfileFormProps) {
  const { trigger, dialog, isOpen, open, close } = useFormDialog();
  const showToast = useToast();
  const [summary, setSummary] = useState({ serverName: fullName, savedName: fullName });
  if (summary.serverName !== fullName) setSummary({ serverName: fullName, savedName: fullName });

  return (
    <div className={panel.panelBody}>
      <AccountFacts fullName={summary.savedName} email={email} role={role} nameAction={
        <button ref={trigger} type="button" className={`${buttonClass} ${styles.summaryAction}`}
          aria-haspopup="dialog" onClick={open}>Edit name</button>
      } />
      {isOpen && <NameEditor fullName={summary.savedName} modalRef={dialog} close={close} onSaved={(savedName) => {
        setSummary({ serverName: fullName, savedName });
        close();
        showToast("Profile saved.", "success");
      }} />}
    </div>
  );
}

function NameEditor({ fullName, modalRef, close, onSaved }: {
  fullName: string;
  modalRef: ReturnType<typeof useFormDialog>["dialog"];
  close: () => void;
  onSaved: (name: string) => void;
}) {
  const [name, setName] = useState(fullName);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const [state, action, pending] = useActionState(
    async (previous: ProfileSaveResult, data: FormData) => {
      const result = await saveProfile(previous, data);
      if (result.status === "saved") {
        window.sessionStorage.removeItem(UNSAVED_PROFILE_NAME);
        onSaved(result.fullName);
      }
      return result;
    },
    { status: "idle" },
  );
  const dirty = name !== fullName;
  const message =
    state.status === "denied" ? state.message :
      state.status === "unavailable" ? "Your profile update could not be confirmed. Try saving your changes again in a moment." :
        state.status === "failed" ? "Your profile could not be saved. Try again." : undefined;

  useEffect(() => {
    if (!dirty) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [dirty]);

  useLayoutEffect(() => {
    if (confirmDiscard) keepEditing.current?.focus();
    else modalRef.current?.querySelector("input")?.focus();
  }, [confirmDiscard, modalRef]);

  function cancel() {
    if (pending) return;
    if (dirty) setConfirmDiscard(!confirmDiscard);
    else close();
  }

  return (
    <Dialog ref={modalRef} aria-labelledby={confirmDiscard ? "discard-name-heading" : "name-editor-heading"}
      aria-describedby={confirmDiscard ? "discard-name-description" : undefined}
      onCancel={(event) => { event.preventDefault(); cancel(); }}>
      {confirmDiscard ? (
        <>
          <h2 id="discard-name-heading">Discard name changes?</h2>
          <p id="discard-name-description">Your unsaved name changes will be lost.</p>
          <DialogActions>
            <button ref={keepEditing} type="button" className={buttonClass} onClick={() => setConfirmDiscard(false)}>Keep editing</button>
            <Button variant="destructive" onClick={() => {
              window.sessionStorage.removeItem(UNSAVED_PROFILE_NAME);
              close();
            }}>Discard changes</Button>
          </DialogActions>
        </>
      ) : null}
      <div hidden={confirmDiscard}>
        <form action={action} className={formClasses.form} onSubmit={(event) => {
          if (pending || !dirty) event.preventDefault();
        }}>
          <h2 id="name-editor-heading">Edit name</h2>
          {state.status === "invalid" && <div className="phase-one-error-summary">
            <Feedback kind="error" focus fields={[{ id: "full-name", label: "Full name" }]}>
              Check your full name.
            </Feedback>
          </div>}
          {message && <ActionToast result={state} message={message} tone="error" />}
          <Field id="full-name" label="Full name" name="full_name" autoComplete="name" value={name}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setName(value);
              // Only the presence of a discarded edit follows an expired session to sign-in.
              if (value !== fullName) window.sessionStorage.setItem(UNSAVED_PROFILE_NAME, "true");
              else window.sessionStorage.removeItem(UNSAVED_PROFILE_NAME);
            }} readOnly={pending} error={state.status === "invalid" ? state.message : undefined} required />
          {dirty && <p className={styles.unsaved}>You have unsaved name changes.</p>}
          {state.status === "denied" && <Link className={text.textLink} href={PATHS.AUTH.SIGN_IN}>Sign in to edit your profile</Link>}
          {state.status === "failed" && <p className="break-all text-sm">Reference {state.reference}</p>}
          <DialogActions>
            <Button variant="primary" type="submit" disabled={!dirty} pending={pending} pendingMessage="Saving changes">Save name</Button>
            <Button disabled={pending} onClick={cancel}>Cancel</Button>
          </DialogActions>
        </form>
      </div>
    </Dialog>
  );
}
