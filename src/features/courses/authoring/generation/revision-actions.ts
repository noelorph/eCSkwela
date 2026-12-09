"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { createPrivilegedClient } from "../../../../infrastructure/supabase/privileged";
import type { Json } from "../../../../infrastructure/supabase/database.types";
import type { CurrentAccess } from "../../../accounts/access/queries/read-current-access.server";
import { runImportOperation } from "../../imports/server/run-import-operation.server";
import { actionFailure } from "../../shared/mutations/course-mutation.server";
import { generationChat } from "./contract";
import {
  revisionBasis, revisionDecisionInput, revisionFields, revisionProposal, revisionResolutionInput,
  revisionSendInput, revisionTarget,
} from "./revision-contract";
import type { RevisionWorkingTarget } from "./revision-contract";
import { projectRevisionSource, revisionCitations } from "./revision-source";
import { resolveRevisionTarget, revisionCandidate, sameRevisionTarget } from "./revision-target";
import { readRevisionFields, refreshRevisionProposal, revisionDependenciesMatch, revisionProposalMatchesSource, simulateRevisionReply } from "./revision-mock";

const sourceInput = z.object({ draftId: z.uuid(), target: revisionTarget });
const contextResult = z.object({
  basis: revisionBasis.nullable(),
  fields: revisionFields.nullable(),
  citations: revisionCitations.nullable(),
  pending: revisionProposal.nullable(),
  targets: z.array(revisionCandidate),
  lastTarget: revisionTarget.nullable(),
});
const operationResult = z.object({
  outcome: z.enum(["send", "apply", "refreshed", "dismissed"]),
  chat: generationChat,
  proposal: revisionProposal.nullable(),
});

function revisionFailure(code?: string) {
  if (code === "42501") return actionFailure("PERMISSION_DENIED", "This draft is unavailable to this account.");
  if (code === "PT409" || code === "55000") {
    return actionFailure("STALE_REVISION", "The draft or proposal changed. Check the saved draft before continuing.");
  }
  if (code === "22023" || code === "23514") {
    return actionFailure("INVALID_INPUT", "Check the selected draft item and its editable fields.");
  }
  return actionFailure("UNAVAILABLE", "Draft chat could not confirm the operation. Try the same request again.");
}

async function openRevisionOperation(client: CurrentAccess["client"], userId: string, draftId: string) {
  // Claims come from the authenticated Supabase client, never from action input.
  const { data, error } = await client.auth.getClaims();
  const claims = z.object({
    sub: z.uuid(),
    session_id: z.uuid(),
    amr: z.array(z.object({ method: z.string(), timestamp: z.number() })),
  }).safeParse(data?.claims);
  if (error || !claims.success || claims.data.sub !== userId) return null;
  const privileged = createPrivilegedClient();
  return async (operation: Json) => privileged.rpc("course_revision_operation", {
    p_version: draftId, p_claims: claims.data, p_operation: operation,
  }).retry(false);
}

function keyedOperation<T extends { requestKey: string }>(input: T, kind: string) {
  return {
    requestKey: input.requestKey,
    fingerprint: createHash("sha256").update(JSON.stringify({ kind, input })).digest("hex"),
  };
}

function operationBasis(working: RevisionWorkingTarget) {
  return { draftRevision: working.draftRevision, assessmentRevision: working.assessmentRevision };
}

export async function readDraftRevisionSource(input: unknown) {
  return runImportOperation(input, sourceInput, async (client, { draftId, target }, userId) => {
    const operation = await openRevisionOperation(client, userId, draftId);
    if (!operation) return revisionFailure("42501");
    const { data, error } = await operation({ kind: "context", target });
    return error ? revisionFailure(error.code)
      : { status: "success" as const, source: projectRevisionSource(contextResult.parse(data).citations) };
  });
}

export async function resolveDraftRevisionTarget(input: unknown) {
  return runImportOperation(input, revisionResolutionInput, async (client, value, userId) => {
    const operation = await openRevisionOperation(client, userId, value.draftId);
    if (!operation) return revisionFailure("42501");
    const { data, error } = await operation({ kind: "context" });
    if (error) return revisionFailure(error.code);
    const { targets, lastTarget } = contextResult.parse(data);
    return {
      status: "success" as const,
      target: resolveRevisionTarget(value.message, targets, value.target ?? lastTarget, value.labels),
    };
  });
}

export async function sendDraftRevisionChat(input: z.input<typeof revisionSendInput>) {
  return runImportOperation(input, revisionSendInput, async (client, value, userId) => {
    const operation = await openRevisionOperation(client, userId, value.draftId);
    if (!operation) return revisionFailure("42501");
    const key = keyedOperation(value, "send");
    const replay = await operation({ kind: "replay", ...key });
    if (replay.error) return revisionFailure(replay.error.code);
    if (replay.data) return { status: "success" as const, chat: operationResult.parse(replay.data).chat };

    const candidates = await operation({ kind: "context" });
    if (candidates.error) return revisionFailure(candidates.error.code);
    const { targets, lastTarget } = contextResult.parse(candidates.data);
    const target = resolveRevisionTarget(value.message, targets, value.target ?? lastTarget, value.labels);
    let working: RevisionWorkingTarget | null = null;
    let context: z.infer<typeof contextResult> | null = null;
    if (target) {
      const selected = await operation({ kind: "context", target });
      if (selected.error) return revisionFailure(selected.error.code);
      context = contextResult.parse(selected.data);
      if (!context.basis || !context.fields) return revisionFailure("PT409");
      if (value.working && !sameRevisionTarget(target, value.working.target)) return revisionFailure("PT409");
      working = value.working ?? { target, fields: context.fields, ...context.basis };
      if (working.draftRevision !== context.basis.draftRevision ||
          working.assessmentRevision !== context.basis.assessmentRevision) return revisionFailure("PT409");
      if (!(target.kind === "lesson" ? "title" in working.fields : "prompt" in working.fields)) return revisionFailure("22023");
    }
    const source = context && projectRevisionSource(context.citations);
    const reply = simulateRevisionReply(value.message, working, source, context?.pending ?? null);
    const excerpt = reply.text.length <= 8_000 ? reply.text : `${reply.text.slice(0, 8_000)}… See View source for the complete passage.`;
    const { data, error } = await operation({
      kind: "send", ...key, revision: value.revision, target,
      basis: context?.basis ?? null, message: value.message, reply: `Mock assistant · ${excerpt}`,
      replyKind: reply.kind, proposal: reply.kind === "proposal" ? reply.proposal : null,
    });
    return error ? revisionFailure(error.code)
      : { status: "success" as const, chat: operationResult.parse(data).chat };
  });
}

export async function decideDraftRevisionProposal(input: z.input<typeof revisionDecisionInput>) {
  return runImportOperation(input, revisionDecisionInput, async (client, value, userId) => {
    const operation = await openRevisionOperation(client, userId, value.draftId);
    if (!operation) return revisionFailure("42501");
    const key = keyedOperation(value, value.decision);
    const replay = await operation({ kind: "replay", ...key });
    if (replay.error) return revisionFailure(replay.error.code);
    let result: unknown = replay.data;
    if (!result) {
      const identity = { ...key, proposalId: value.proposalId };
      if (value.decision === "dismiss") {
        const response = await operation({ kind: "dismiss", ...identity });
        if (response.error) return revisionFailure(response.error.code);
        result = response.data;
      } else {
        const working = value.working;
        if (!working) return revisionFailure("22023");
        if (!(working.target.kind === "lesson" ? "title" in working.fields : "prompt" in working.fields)) {
          return revisionFailure("22023");
        }
        const current = await operation({ kind: "context", target: working.target });
        if (current.error) return revisionFailure(current.error.code);
        const { pending, citations } = contextResult.parse(current.data);
        if (!pending || pending.id !== value.proposalId || pending.status !== "pending") return revisionFailure("PT409");
        const fields = readRevisionFields(working);
        const matches = revisionDependenciesMatch(pending, fields);
        const source = projectRevisionSource(citations);
        if (matches && !revisionProposalMatchesSource(pending, fields, source)) {
          return actionFailure("INVALID_INPUT", "The suggested wording conflicts with the current question or source. Ask chat for a new suggestion.");
        }
        const refreshed = matches ? null : refreshRevisionProposal(working, pending, source);
        const response = await operation({
          kind: matches ? "apply" : "refresh", ...identity, target: working.target,
          working: fields, basis: operationBasis(working), proposal: refreshed,
          reply: refreshed ? "Mock assistant · The working copy changed. Review the updated comparison."
            : "Mock assistant · The updated working copy needs a new revision request.",
          replyKind: refreshed ? "proposal" : "clarification",
        });
        if (response.error) return revisionFailure(response.error.code);
        result = response.data;
      }
    }
    const { outcome, proposal, chat } = operationResult.parse(result);
    if (outcome === "send" || !proposal) return revisionFailure();
    return { status: "success" as const, outcome, proposal, chat };
  });
}
