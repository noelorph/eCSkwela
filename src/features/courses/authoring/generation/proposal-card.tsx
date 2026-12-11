import { useId } from "react";
import { Button } from "@/src/components/ui/button";
import type { RevisionField, RevisionFields, RevisionProposal } from "./revision-contract";
import { RevisionValue, type DisplayValue } from "./revision-values";
import styles from "./workspace.module.css";

const fieldLabels: Record<RevisionField, string> = {
  title: "Lesson title",
  body_markdown: "Lesson content",
  prompt: "Question prompt",
  options: "Answer choices",
  correct_option_id: "Correct answer",
  explanation: "Explanation",
};

export const proposalStatus = {
  pending: "Ready to review",
  superseded: "Replaced by a later suggestion",
  dismissed: "Dismissed",
  stale: "Stale · The saved draft changed",
  saved: "Saved to draft",
  applied: "Applied to draft · Unsaved",
} as const;

function displayField(fields: RevisionFields, key: RevisionField): DisplayValue {
  if ("title" in fields) {
    if (key === "title" || key === "body_markdown") return fields[key];
    return null;
  }
  switch (key) {
    case "prompt":
    case "explanation":
      return fields[key];
    case "options":
      return fields.options.map(({ text }) => text);
    case "correct_option_id":
      return fields.options.find(({ id }) => id === fields.correct_option_id)?.text ?? null;
    default:
      return null;
  }
}

export function revisionDisplayFields(fields: RevisionFields) {
  const keys: RevisionField[] = "title" in fields
    ? ["title", "body_markdown"] : ["prompt", "options", "correct_option_id", "explanation"];
  return keys.map((key) => ({ label: fieldLabels[key], value: displayField(fields, key) }));
}

export function RevisionProposalCard({ proposal, applied, disabled, label, refreshed, onDecide }: {
  proposal: RevisionProposal;
  applied: boolean;
  disabled: boolean;
  label: string;
  refreshed: boolean;
  onDecide: (decision: "apply" | "dismiss", opener: HTMLElement) => void;
}) {
  const id = useId();
  const status = applied && proposal.status === "pending" ? "applied" : proposal.status;
  return (
    <section id={`revision-proposal-${proposal.id}`} tabIndex={-1} aria-labelledby={id} className={styles.proposalCard}>
      <h3 id={id} className="font-semibold">Suggested revision · {label}</h3>
      <p>{proposalStatus[status]}</p>
      {applied && status !== "applied" && status !== "saved" && <p>{proposalStatus.applied}</p>}
      {refreshed && <p>Editor content changed. Review this refreshed comparison, then select Apply again.</p>}
      <dl className="grid gap-3">
        {proposal.changedFields.map((key) => (
          <div key={key}>
            <dt className="font-semibold">{fieldLabels[key]}</dt>
            <dd className="grid gap-2">
              <div><p className="text-muted-foreground">Current draft at preview</p>
                <RevisionValue value={displayField(proposal.before, key)} /></div>
              <div><p className="text-muted-foreground">Suggested</p>
                <RevisionValue value={displayField(proposal.after, key)} /></div>
            </dd>
          </div>
        ))}
      </dl>
      {status === "pending" && <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={disabled} variant="primary" onClick={(event) => onDecide("apply", event.currentTarget)}>Apply</Button>
        <Button type="button" disabled={disabled} onClick={(event) => onDecide("dismiss", event.currentTarget)}>Dismiss</Button>
      </div>}
    </section>
  );
}
