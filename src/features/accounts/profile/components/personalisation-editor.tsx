"use client";

import { useActionState, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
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
import type { PersonalisationEntry, PersonalisationLists } from "../queries/read-personalisation.server";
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
  const { dialog: listDialog, isOpen: isListOpen, open: openList, close: closeListDialog } = useFormDialog();
  const form = useFormDialog();
  const listId = useId();
  const listOpener = useRef<HTMLButtonElement>(null);
  const formOpener = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [activeKind, setActiveKind] = useState<PersonalisationKind>("interest");
  const [showAddOptions, setShowAddOptions] = useState(false);
  const [editor, setEditor] = useState<{ kind: PersonalisationKind; draft: EntryDraft } | null>(null);
  const [message, setMessage] = useState("");
  const topicNames = new Map(topics.map(({ id, name }) => [id, name]));
  const groups = [
    { kind: "interest", entries: interests },
    { kind: "claimed_skill", entries: claimedSkills },
  ] as const;

  useLayoutEffect(() => {
    if (isListOpen) document.getElementById(`${listId}-${activeKind}`)?.focus();
  }, [isListOpen, listId, activeKind]);

  function openForm(trigger: HTMLButtonElement, kind: PersonalisationKind, draft: EntryDraft) {
    formOpener.current = trigger;
    setEditor({ kind, draft });
    setMessage("");
    form.open();
  }

  function closeList() {
    closeListDialog();
    listOpener.current?.focus();
  }

  function closeForm(focusTarget = formOpener.current) {
    form.close();
    focusTarget?.focus();
  }

  return (
    <div className={styles.personalisation}>
      {groups.map(({ kind, entries }) => (
        <div className={styles.personalisationList} key={kind}>
          <div className={styles.personalisationHeader}>
            <h3>{entryLabels[kind].heading}</h3>
            <Button aria-label={`Edit ${entryLabels[kind].heading.toLowerCase()}`} aria-haspopup="dialog"
              onClick={(event) => {
                listOpener.current = event.currentTarget;
                setActiveKind(kind);
                setShowAddOptions(false);
                setMessage("");
                openList();
              }}>Edit</Button>
          </div>
          <EntryRows kind={kind} entries={entries} topicNames={topicNames} />
        </div>
      ))}
      {!isListOpen && <Feedback kind="status">{message}</Feedback>}
      {isListOpen && (
        <Dialog ref={listDialog} aria-labelledby={`${listId}-title`}
          onCancel={(event) => { event.preventDefault(); closeList(); }}>
          <div className={styles.personalisation}>
            <div className={styles.personalisationHeader}>
              <h2 id={`${listId}-title`}>Edit interests &amp; skills</h2>
              <button ref={addButton} className={`${buttonClass} ${styles.personalisationIconAction}`}
                type="button" aria-label="Add interest or skill" aria-expanded={showAddOptions}
                aria-controls={`${listId}-add-options`} onClick={() => setShowAddOptions(!showAddOptions)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </div>
            <div id={`${listId}-add-options`} hidden={!showAddOptions}>
              <DialogActions>
                {groups.map(({ kind }) => (
                  <Button key={kind} aria-haspopup="dialog" onClick={(event) => openForm(event.currentTarget, kind, {
                    id: crypto.randomUUID(), text: "", topic_id: null, updated_at: null,
                  })}>Add {entryLabels[kind].name}</Button>
                ))}
              </DialogActions>
            </div>
            {groups.map(({ kind, entries }) => (
              <div className={styles.personalisationList} key={kind}>
                <h3 id={`${listId}-${kind}`} tabIndex={-1}>{entryLabels[kind].heading}</h3>
                <EntryRows kind={kind} entries={entries} topicNames={topicNames}
                  onEdit={(trigger, entry) => openForm(trigger, kind, entry)} />
              </div>
            ))}
            <Feedback kind="status">{message}</Feedback>
            <DialogActions><Button onClick={closeList}>Close</Button></DialogActions>
          </div>
        </Dialog>
      )}
      {form.isOpen && editor && <EntryForm
        kind={editor.kind} draft={editor.draft} dialog={form.dialog} close={() => closeForm()}
        onSaved={(removed) => {
          const returnToAdd = removed || editor.draft.updated_at === null;
          closeForm(returnToAdd ? addButton.current : formOpener.current);
          if (returnToAdd) setShowAddOptions(false);
          const { field } = entryLabels[editor.kind];
          setMessage(removed ? `${field} removed.` : `${field} saved.`);
        }} />}
    </div>
  );
}

function EntryRows({ kind, entries, topicNames, onEdit }: {
  kind: PersonalisationKind;
  entries: PersonalisationEntry[];
  topicNames: Map<string, string>;
  onEdit?: (trigger: HTMLButtonElement, entry: PersonalisationEntry) => void;
}) {
  const labels = entryLabels[kind];
  if (entries.length === 0) return <p className={styles.personalisationTopic}>{labels.empty}</p>;

  return (
    <ul className={styles.personalisationEntries}>
      {entries.map((entry) => (
        <li key={entry.id} className={styles.personalisationEntry}>
          <div>
            <p>{entry.text}</p>
            {entry.topic_id && <p className={styles.personalisationTopic}>{topicNames.get(entry.topic_id)}</p>}
          </div>
          {onEdit && (
            <Button className={styles.personalisationIconAction} aria-haspopup="dialog"
              aria-label={`Edit ${labels.name}: ${entry.text}`} onClick={(event) => onEdit(event.currentTarget, entry)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m15 5 4 4M4 20l5-1L20 8a2.8 2.8 0 0 0-4-4L5 15Z" />
              </svg>
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function EntryForm({ kind, draft, dialog, close, onSaved }: {
  kind: PersonalisationKind;
  draft: EntryDraft;
  dialog: ReturnType<typeof useFormDialog>["dialog"];
  close: () => void;
  onSaved: (removed: boolean) => void;
}) {
  const id = useId();
  const labels = entryLabels[kind];
  const editing = draft.updated_at !== null;
  const [text, setText] = useState(draft.text);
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
  const generalError = result.status === "sign-in-required"
    ? "Your session ended. Sign in again before making changes."
    : "message" in result && !textError ? result.message : undefined;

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
        <input type="hidden" name="topic_id" value={draft.topic_id ?? ""} />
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
