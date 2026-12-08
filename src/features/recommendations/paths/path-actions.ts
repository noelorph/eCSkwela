"use server";

import { revalidatePath } from "next/cache";
import { PATHS } from "@/src/config/paths";
import { savePersonalisationEntry } from "@/src/features/accounts/profile/mutations/save-personalisation-entry.server";
import { acceptPathRevision, createLearningPath, deleteLearningPath, submitPathTurn } from "./path-workspace.server";

export async function startPath(requestKey: string) {
  const result = await createLearningPath({ requestKey });
  if (result.status === "created") revalidatePath(PATHS.STUDENT.PATHS);
  return result;
}

export async function sendPathMessage(input: {
  pathId: string; requestKey: string; text: string; displayedRevisionId: string | null; courseId: string | null; retryJobId?: string;
}) {
  const result = await submitPathTurn(input);
  if (result.status === "queued" || result.status === "answered" || result.status === "diagnostic_required") {
    revalidatePath(PATHS.STUDENT.PATH(input.pathId));
  }
  return result;
}

export async function savePathRevision(input: {
  pathId: string; revisionId: string; expectedAcceptedRevisionId: string | null;
}) {
  const result = await acceptPathRevision(input);
  if (result.status === "accepted") {
    revalidatePath(PATHS.STUDENT.PATHS);
    revalidatePath(PATHS.STUDENT.PATH(input.pathId));
  }
  return result;
}

export async function removePath(pathId: string) {
  const result = await deleteLearningPath({ pathId });
  if (result.status === "deleted") revalidatePath(PATHS.STUDENT.PATHS);
  return result;
}

export async function savePathInterest(id: string, text: string) {
  const result = await savePersonalisationEntry({ id, text, kind: "interest", mode: "add", topic_id: "" });
  if (result.status === "saved") revalidatePath(PATHS.STUDENT.PROFILE);
  return result;
}
