"use server";

import { z } from "zod";
import { actionFailure } from "../../shared/mutations/course-mutation.server";
import { runImportOperation } from "../../imports/server/run-import-operation.server";
import { generationChat, generationInput, generationReceipt, generationStatus } from "./contract";

const draftId = z.uuid();
const chatInput = z.object({
  draftId,
  requestKey: z.uuid(),
  revision: z.int().nonnegative(),
  message: z.string().trim().min(1).max(2000).refine((message) => !message.includes("\0")),
});

function failure(code?: string) {
  switch (code) {
    case "42501":
      return actionFailure("PERMISSION_DENIED", "Generation is unavailable to this account.");
    case "PT409":
    case "40001":
    case "55000":
      return actionFailure("STALE_REVISION", "The draft, source, or question choice changed. Check the latest saved version and try again.");
    case "22023":
    case "23514":
      return actionFailure("INVALID_INPUT", "Review the source and select question types in mock chat. Generation requires an empty text draft.");
    default:
      return actionFailure("UNAVAILABLE", "This operation could not be confirmed. Check the saved generation status before trying again.");
  }
}

export async function readDraftGenerationChat(input: unknown) {
  return runImportOperation(input, draftId, async (client, id) => {
    const { data, error } = await client.rpc("course_generation_chat", { p_version_id: id });
    return error ? failure(error.code) : { status: "success" as const, chat: generationChat.parse(data) };
  });
}

export async function sendDraftGenerationChat(input: unknown) {
  return runImportOperation(input, chatInput, async (client, value) => {
    const { data, error } = await client.rpc("course_generation_chat", {
      p_version_id: value.draftId, p_request_key: value.requestKey, p_revision: value.revision, p_message: value.message,
    }).retry(false);
    return error ? failure(error.code) : { status: "success" as const, chat: generationChat.parse(data) };
  });
}

export async function readDraftGenerationStatus(input: unknown) {
  return runImportOperation(input, draftId, async (client, id) => {
    const { data, error } = await client.rpc("course_generation_status", { p_version_id: id });
    return error ? failure(error.code) : { status: "success" as const, job: generationStatus.nullable().parse(data) };
  });
}

export async function admitDraftGeneration(input: unknown) {
  return runImportOperation(input, generationInput, async (client, value) => {
    const { data, error } = await client.rpc("admit_course_generation", {
      p_version_id: value.draftId, p_draft_revision: value.draftRevision,
      p_run_id: value.runId, p_review_revision: value.reviewRevision,
      p_corrections: value.corrections, p_additions: value.additions ?? null,
      p_preference_revision: value.preferenceRevision, p_request_key: value.requestKey,
    }).retry(false);
    return error ? failure(error.code) : { status: "success" as const, ...generationReceipt.parse(data) };
  });
}
