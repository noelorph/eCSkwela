import type { PathCourseView, PathRevisionView, PathWorkspace } from "./path-workspace.types";

export function displayedRevision({ accepted, latest }: Pick<PathWorkspace, "accepted" | "latest">, selectedPreviewId: string | null) {
  return latest?.id === selectedPreviewId ? latest : accepted ?? latest;
}

export function courseVersionChanged(recommendedVersion: string | undefined, currentVersion: string, isEnrolled: boolean) {
  return !isEnrolled && Boolean(recommendedVersion) && recommendedVersion !== currentVersion;
}

export function displayedSequence(revision: PathRevisionView): { required: PathRevisionView; optional: PathCourseView[] } {
  const optional = revision.dispatchMode === "live" ? revision.courses.filter((course) => course.optionalPractice) : [];
  if (!optional.length) return { required: revision, optional };
  const ids = new Set(optional.map(({ courseId }) => courseId));
  return {
    required: {
      ...revision,
      courses: revision.courses.filter(({ courseId }) => !ids.has(courseId)),
      edges: revision.edges.filter(({ fromCourseId, toCourseId }) => !ids.has(fromCourseId) && !ids.has(toCourseId)),
    },
    optional,
  };
}
