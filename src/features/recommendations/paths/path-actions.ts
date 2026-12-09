"use server";

import { revalidatePath } from "next/cache";
import { PATHS } from "@/src/config/paths";
import { startConversationInput } from "./path-workspace.schemas";
import { acceptPathRevision, createLearningPath, deleteLearningPath, submitPathTurn } from "./path-workspace.server";

function revalidateWorkspace(pathId: string): void {
  revalidatePath(PATHS.STUDENT.PATH(pathId));
  revalidatePath(PATHS.STUDENT.RECOMMENDATION(pathId));
}

type StartConversationResult = { status: "started"; pathId: string }
  | { status: "invalid" | "conflict" | "access_denied" | "not_found" | "unavailable"; message?: string };

export async function startPathConversation(input: unknown): Promise<StartConversationResult> {
  const parsed = startConversationInput.safeParse(input);
  if (!parsed.success) return { status: "invalid", message: "Enter a message of up to 2,000 characters." };
  const { createRequestKey, requestKey, text } = parsed.data;
  const created = await createLearningPath({ requestKey: createRequestKey });
  if (created.status !== "created") return created;
  const { pathId } = created;
  const turn = await sendPathMessage({ pathId, requestKey, text, displayedRevisionId: null, courseId: null });
  if (turn.status === "queued" || turn.status === "answered" || turn.status === "diagnostic_required") {
    return { status: "started", pathId };
  }
  return { status: turn.status, message: turn.message };
}

export async function sendPathMessage(input: {
  pathId: string; requestKey: string; text: string; displayedRevisionId: string | null; courseId: string | null; retryJobId?: string;
}) {
  const result = await submitPathTurn(input);
  if (result.status === "queued" || result.status === "answered" || result.status === "diagnostic_required") {
    revalidateWorkspace(input.pathId);
    revalidatePath(PATHS.STUDENT.RECOMMENDATIONS);
  }
  return result;
}

export async function savePathRevision(input: {
  pathId: string; revisionId: string; expectedAcceptedRevisionId: string | null;
}) {
  const result = await acceptPathRevision(input);
  if (result.status === "accepted") {
    revalidatePath(PATHS.STUDENT.PATHS);
    revalidatePath(PATHS.STUDENT.RECOMMENDATIONS);
    revalidateWorkspace(input.pathId);
  }
  return result;
}

export async function removePath(pathId: string) {
  const result = await deleteLearningPath({ pathId });
  if (result.status === "deleted") {
    revalidatePath(PATHS.STUDENT.PATHS);
    revalidatePath(PATHS.STUDENT.RECOMMENDATIONS);
  }
  return result;
}
