"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Button, buttonClass } from "@/src/components/ui/button";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { Feedback } from "@/src/components/ui/feedback";
import { Field, formClasses } from "@/src/components/ui/field";
import { Link } from "@/src/components/ui/navigation-link";
import textStyles from "@/src/components/ui/text.module.css";
import { useFormDialog } from "@/src/components/ui/use-form-dialog";
import { PATHS } from "@/src/config/paths";
import { savePersonalisation } from "../actions/save-personalisation";
import type { PersonalisationSaveResult } from "../mutations/save-personalisation-entry.server";
import { PERSONALISATION_SECTION_ID } from "../personalisation-section-id";
import type { PersonalisationEntry, PersonalisationLists, PersonalisationTopic } from "../queries/read-personalisation.server";
import type { PersonalisationKind } from "../schemas/personalisation-entry.schema";
import styles from "./profile.module.css";

const entryLabels = {
  interest: { name: "interest", field: "Interest", heading: "Interests", empty: "No interests saved." },
  claimed_skill: {
    name: "self-reported skill", field: "Self-reported skill", heading: "Self-reported skills", empty: "No self-reported skills saved.",
  },
} satisfies Record<PersonalisationKind, { name: string; field: string; heading: string; empty: string }>;

type EntryDraft = Omit<PersonalisationEntry, "updated_at"> & { updated_at: string | null };

export function PersonalisationHeading() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.location.hash === `#${PERSONALISATION_SECTION_ID}`) heading.current?.focus();
  }, []);
  return <h2 id="interests-and-skills-heading" tabIndex={-1} ref={heading}>Interests &amp; skills</h2>;
}

export function PersonalisationEditor({ interests, claimedSkills, topics }: PersonalisationLists) {
  return (
    <div className={styles.personalisation}>
      <EntryList kind="interest" entries={interests} topics={topics} />
      <EntryList kind="claimed_skill" entries={claimedSkills} topics={topics} />
    </div>
  );
}

function EntryList({ kind, entries, topics }: {
  kind: PersonalisationKind;
  entries: PersonalisationEntry[];
  topics: PersonalisationTopic[];
}) {
  const form = useFormDialog();
  const addButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [message, setMessage] = useState("");
  const labels = entryLabels[kind];
  const topicNames = new Map(topics.map(({ id, name }) => [id, name]));

  function open(trigger: HTMLButtonElement, entry: EntryDraft) {
    opener.current = trigger;
    setDraft(entry);
    setMessage("");
    form.open();
  }

  function close(focusTarget = opener.current) {
    form.close();
    focusTarget?.focus();
  }

  return (
    <div className={styles.personalisationList}>
      <h3>{labels.heading}</h3>
      {entries.length > 0 ? (
        <ul className={styles.personalisationEntries}>
          {entries.map((entry) => (
            <li key={entry.id} className={styles.personalisationEntry}>
              <div>
                <p>{entry.text}</p>
                {entry.topic_id && <p className={styles.personalisationTopic}>{topicNames.get(entry.topic_id)}</p>}
              </div>
              <Button aria-haspopup="dialog" aria-label={`Edit ${labels.name}: ${entry.text}`}
                onClick={(event) => open(event.currentTarget, entry)}>Edit</Button>
            </li>
          ))}
        </ul>
      ) : <p className={styles.personalisationTopic}>{labels.empty}</p>}
      <button type="button" ref={addButton} aria-haspopup="dialog" className={`${buttonClass} ${styles.summaryAction}`}
        onClick={(event) => open(event.currentTarget, {
          id: crypto.randomUUID(), text: "", topic_id: null, updated_at: null,
        })}>Add {labels.name}</button>
      <Feedback kind="status">{message}</Feedback>
      {form.isOpen && draft && <EntryForm
        kind={kind} draft={draft} topics={topics} dialog={form.dialog} close={() => close()}
        onSaved={(removed) => {
          close(removed ? addButton.current : opener.current);
          setMessage(removed ? `${labels.field} removed.` : `${labels.field} saved.`);
        }} />}
    </div>
  );
}

function EntryForm({ kind, draft, topics, dialog, close, onSaved }: {
  kind: PersonalisationKind;
  draft: EntryDraft;
  topics: PersonalisationTopic[];
  dialog: ReturnType<typeof useFormDialog>["dialog"];
  close: () => void;
  onSaved: (removed: boolean) => void;
}) {
  const id = useId();
  const labels = entryLabels[kind];
  const editing = draft.updated_at !== null;
  const [text, setText] = useState(draft.text);
  const [topicId, setTopicId] = useState(draft.topic_id ?? "");
  const [result, action, pending] = useActionState(
    async (previous: PersonalisationSaveResult, form: FormData): Promise<PersonalisationSaveResult> => {
      let next: PersonalisationSaveResult;
      try {
        next = await savePersonalisation(previous, form);
      } catch {
        return { status: "unavailable", message: "Your change could not be confirmed. Try again." };
      }
      if (next.status === "saved") onSaved(form.get("remove") === "true");
      return next;
    }, { status: "idle" },
  );
  const textError = result.status === "invalid" && result.field === "text" ? result.message : undefined;
  const topicError = result.status === "invalid" && result.field === "topic_id" ? result.message : undefined;
  const generalError = result.status === "sign-in-required"
    ? "Your session ended. Sign in again before making changes."
    : "message" in result && !textError && !topicError ? result.message : undefined;

  return (
    <Dialog ref={dialog} aria-labelledby={`${id}-heading`}
      onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}>
      <form action={action} className={formClasses.form}>
        <h2 id={`${id}-heading`}>{editing ? "Edit" : "Add"} {labels.name}</h2>
        <Feedback kind="error" focus>{generalError}</Feedback>
        {result.status === "sign-in-required" && (
          <Link className={textStyles.textLink} href={`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`}>Sign in again</Link>
        )}
        <Field id={`${id}-text`} name="text" label={labels.field} value={text}
          onChange={(event) => setText(event.currentTarget.value)} readOnly={pending} error={textError} announceError required />
        <div className={formClasses.field}>
          <label htmlFor={`${id}-topic`}>Catalogue topic (optional)</label>
          <select id={`${id}-topic`} name="topic_id" className={formClasses.input} value={topicId}
            onChange={(event) => setTopicId(event.currentTarget.value)} disabled={pending}
            aria-invalid={topicError ? true : undefined} aria-describedby={topicError ? `${id}-topic-error` : undefined}>
            <option value="">No catalogue topic</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
          </select>
          {topicError && <p id={`${id}-topic-error`} className={formClasses.fieldError} role="alert">{topicError}</p>}
        </div>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={draft.id} />
        <input type="hidden" name="mode" value={editing ? "edit" : "add"} />
        <input type="hidden" name="updated_at" value={draft.updated_at ?? ""} />
        <DialogActions>
          <Button type="submit" variant="primary" pending={pending} pendingMessage="Saving changes">Save {labels.name}</Button>
          {editing && <Button type="submit" variant="destructive" name="remove" value="true"
            formNoValidate disabled={pending}>Remove {labels.name}</Button>}
          <Button onClick={close} disabled={pending}>Cancel</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
