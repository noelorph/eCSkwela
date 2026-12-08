import type { PathWorkspace } from "./path-workspace.types";

export function displayedRevision({ accepted, latest }: Pick<PathWorkspace, "accepted" | "latest">, selectedPreviewId: string | null) {
  return latest?.id === selectedPreviewId ? latest : accepted ?? latest;
}

export function courseVersionChanged(recommendedVersion: string | undefined, currentVersion: string, isEnrolled: boolean) {
  return !isEnrolled && Boolean(recommendedVersion) && recommendedVersion !== currentVersion;
}
