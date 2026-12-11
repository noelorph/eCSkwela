"use client";

import type { z } from "zod";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/src/components/ui/button";
import { formClasses } from "@/src/components/ui/field";
import { readDraftGenerationChat, sendDraftGenerationChat } from "./actions";
import { generationPreference, questionTypeLabels } from "./contract";
import type { GenerationChat } from "./contract";
import { decideDraftRevisionProposal, resolveDraftRevisionTarget, sendDraftRevisionChat } from "./revision-actions";
import type { RevisionProposal, RevisionTarget, RevisionWorkingTarget, revisionDecisionInput, revisionSendInput } from "./revision-contract";
import { revisionLabelOverrides, sameRevisionTarget } from "./revision-target";
import { RevisionProposalCard } from "./proposal-card";

type RevisionChat = {
  target?: RevisionTarget;
  labels: { target: RevisionTarget; label: string; isOverride: boolean }[];
  appliedIds: readonly string[];
  disabled: boolean;
  getWorking: (target: RevisionTarget) => RevisionWorkingTarget | undefined;
  onClearTarget: () => void;
  onApply: (proposal: RevisionProposal) => boolean;
  onBeginDecision: () => boolean;
  onEndDecision: () => void;
};

export function DraftGenerationChat({ draftId, chat, onChange, panelRef, revision }: {
  draftId: string;
  chat: GenerationChat | undefined;
  onChange: (chat: GenerationChat) => void;
  panelRef: RefObject<HTMLElement | null>;
  revision?: RevisionChat;
}) {
  const id = useId();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshedId, setRefreshedId] = useState<string>();
  const actionPending = useRef(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const preference = generationPreference(chat?.types ?? []);
  const request = useRef<{ message: string; revision: number; requestKey: string }>(null);
  const revisionRequest = useRef<z.input<typeof revisionSendInput>>(null);
  const decisionRequest = useRef<z.input<typeof revisionDecisionInput>>(null);
  const latestRevision = useRef(revision);
  // The editor can change while target resolution is in flight.
  useLayoutEffect(() => { latestRevision.current = revision; }, [revision]);

  function label(target?: RevisionTarget | null) {
    return revision?.labels.find((item) => sameRevisionTarget(item.target, target))?.label ||
      (target?.kind === "lesson" ? "Lesson" : "Question");
  }

  async function reload() {
    try {
      const result = await readDraftGenerationChat(draftId);
      if (result.status === "success") onChange(result.chat);
      else setError(result.message);
    } catch {
      setError("Chat could not be loaded. Try again.");
    }
  }

  async function sendRevision(content: string, chatRevision: number, context: RevisionChat) {
    const { target } = context;
    const labels = revisionLabelOverrides(content, context.labels.filter(({ isOverride }) => isOverride))
      .map(({ target, label }) => ({ target, label }));
    const existing = revisionRequest.current;
    if (existing?.message === content && sameRevisionTarget(existing.target, target)) {
      return sendDraftRevisionChat(existing);
    }
    revisionRequest.current = null;
    const input = { draftId, message: content, target, labels };
    const resolved = await resolveDraftRevisionTarget(input);
    if (resolved.status !== "success") return resolved;
    const working = resolved.target ? latestRevision.current?.getWorking(resolved.target) : undefined;
    const next = { ...input, revision: chatRevision, requestKey: crypto.randomUUID(), working };
    revisionRequest.current = next;
    return sendDraftRevisionChat(next);
  }

  async function send() {
    const content = message.trim();
    if (!chat || actionPending.current || !content) return;
    if (!revision && (request.current?.message !== content || request.current.revision !== chat.revision)) {
      request.current = { message: content, revision: chat.revision, requestKey: crypto.randomUUID() };
    }
    actionPending.current = true;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = revision
        ? await sendRevision(content, chat.revision, revision)
        : await sendDraftGenerationChat({ draftId, ...request.current });
      if (result.status === "success") {
        onChange(result.chat);
        request.current = null;
        revisionRequest.current = null;
        setMessage("");
      } else {
        setError(result.message);
        if (result.code !== "UNAVAILABLE") revisionRequest.current = null;
        if (result.code === "STALE_REVISION") await reload();
      }
    } catch {
      setError("Chat could not confirm your message. Send it again to check.");
    } finally {
      actionPending.current = false;
      setPending(false);
    }
  }

  async function decide(proposal: RevisionProposal, decision: "apply" | "dismiss", opener: HTMLElement) {
    if (!revision || actionPending.current || !revision.onBeginDecision()) return;
    const working = decision === "apply" ? revision.getWorking(proposal.target) : undefined;
    if (decision === "apply" && !working) {
      revision.onEndDecision();
      setError("This item is unavailable in the working copy.");
      return;
    }
    const input = { draftId, proposalId: proposal.id, decision, working };
    const previous = decisionRequest.current;
    const { requestKey, ...previousInput } = previous ?? {};
    const next = { ...input, requestKey: requestKey && JSON.stringify(previousInput) === JSON.stringify(input)
      ? requestKey : crypto.randomUUID() };
    decisionRequest.current = next;
    actionPending.current = true;
    setPending(true);
    setError("");
    setNotice("");
    let resultMovesFocus = false;
    let comparisonToFocus: string | undefined;
    try {
      const result = await decideDraftRevisionProposal(next);
      if (result.status !== "success") {
        if (result.code !== "UNAVAILABLE") decisionRequest.current = null;
        setError(result.message);
        if (result.code === "STALE_REVISION") await reload();
        return;
      }
      decisionRequest.current = null;
      onChange(result.chat);
      if (result.outcome === "apply") {
        resultMovesFocus = revision.onApply(result.proposal);
        if (!resultMovesFocus) setError("The editor changed. Review the current comparison and select Apply again.");
      } else if (result.outcome === "refreshed") {
        if (result.proposal.status === "pending") {
          setRefreshedId(result.proposal.id);
          comparisonToFocus = result.proposal.id;
          setNotice("Editor content changed. Review the refreshed comparison before applying.");
        } else {
          setRefreshedId(undefined);
          setNotice("The edit could not be refreshed for the current draft. Ask chat for a new suggestion.");
        }
      } else {
        setNotice("Suggestion dismissed.");
      }
    } catch {
      setError("Chat could not confirm this decision. Try it again to check.");
    } finally {
      actionPending.current = false;
      revision.onEndDecision();
      setPending(false);
      if (!resultMovesFocus) requestAnimationFrame(() => {
        const comparison = comparisonToFocus && document.getElementById(`revision-proposal-${comparisonToFocus}`);
        if (comparison) comparison.focus();
        else if (opener.isConnected && !opener.matches(":disabled")) opener.focus();
        else composer.current?.focus();
      });
    }
  }

  return (
    <aside ref={panelRef} id="course-generation-chat" aria-labelledby={`${id}-heading`} data-generation-chat
      className="min-w-0 rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
      <h2 id={`${id}-heading`} tabIndex={-1} className="font-semibold">Draft chat (mock)</h2>
      <div className="mt-3 grid gap-3">
        {!revision && <p role="status">{preference.state === "ready"
          ? `Question types: ${preference.types.map((type) => questionTypeLabels[type]).join(", ")}`
          : "Ask for Multiple choice, True/false, or both."}</p>}
        {Boolean(chat?.turns.length) && <div aria-label="Draft conversation" role="log" tabIndex={0}
          className={revision ? undefined : "max-h-64 overflow-auto"}>
          <ol role="list" className="grid gap-3">
            {chat?.turns.map((turn) => {
              const reply = turn.revisionReply;
              const proposal = reply?.proposal;
              return (
                <li key={turn.id} className="grid gap-1 break-words">
                  <p><strong>You</strong> {turn.message}</p>
                  <p><strong>Mock assistant</strong> {turn.reply.replace(/^Mock assistant · /, "")}</p>
                  {proposal && revision && <RevisionProposalCard proposal={proposal}
                    label={label(proposal.target)} refreshed={refreshedId === proposal.id}
                    applied={revision.appliedIds.includes(proposal.id)} disabled={pending || revision.disabled}
                    onDecide={(decision, opener) => void decide(proposal, decision, opener)} />}
                </li>
              );
            })}
          </ol>
        </div>}
        {revision?.target && <div className="flex flex-wrap items-center gap-2">
          <p>Selected for chat · {label(revision.target)}</p>
          <Button type="button" disabled={pending} onClick={() => {
            revision.onClearTarget();
            composer.current?.focus();
          }}>Clear selection</Button>
        </div>}
        <form className={formClasses.form} onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <div className={formClasses.field}>
            <label htmlFor={id}>Message draft chat</label>
            <textarea ref={composer} id={id} maxLength={2000} rows={2}
              value={message} disabled={pending || !chat} onChange={(event) => setMessage(event.target.value)} />
          </div>
          <div><Button type="submit" disabled={pending || !chat || !message.trim()}>{pending ? "Working…" : "Send"}</Button></div>
        </form>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {(!chat || revision) && <Button type="button" disabled={pending} onClick={() => { setError(""); void reload(); }}>Reload draft chat</Button>}
      </div>
    </aside>
  );
}
