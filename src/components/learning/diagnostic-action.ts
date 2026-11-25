type DiagnosticState = {
  version: { id: string } | null;
  inProgress: { id: string } | null;
  completed: ReadonlyArray<unknown>;
};

export type DiagnosticNextAction =
  | { kind: "resume"; label: string; variant: "primary" | "secondary"; attemptId: string }
  | { kind: "start"; label: string; variant: "primary" | "secondary" };

// The single owner of the diagnostic next-action rule shown on Student home and /student/diagnostic.
export function diagnosticNextAction({ version, inProgress, completed }: DiagnosticState): DiagnosticNextAction | null {
  const hasResult = completed.length > 0;
  const variant = hasResult ? "secondary" : "primary";
  if (inProgress) {
    return { kind: "resume", label: hasResult ? "Resume retake" : "Resume diagnostic", variant, attemptId: inProgress.id };
  }
  if (!version) return null;
  return { kind: "start", label: hasResult ? "Retake" : "Start diagnostic", variant };
}
