"use server";

import { revalidatePath } from "next/cache";
import { PATHS } from "@/src/config/paths";
import { acceptPathRevision, createLearningPath, deleteLearningPath, submitPathTurn } from "./path-workspace.server";

function revalidateWorkspace(pathId: string): void {
  revalidatePath(PATHS.STUDENT.PATH(pathId));
  revalidatePath(PATHS.STUDENT.RECOMMENDATION(pathId));
}

export async function startPath(requestKey: string) {
  const result = await createLearningPath({ requestKey });
  if (result.status === "created") revalidatePath(PATHS.STUDENT.RECOMMENDATIONS);
  return result;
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
    revalidateWorkspace(pathId);
  }
  return result;
}
