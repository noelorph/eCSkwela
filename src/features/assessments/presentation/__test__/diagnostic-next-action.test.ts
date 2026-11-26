import { describe, expect, test } from "vitest";
import { diagnosticNextAction } from "../diagnostic-next-action";

describe("FR-DIAG-01 and FR-DIAG-03 diagnostic action on Student home", () => {
  const version = { id: "version" };
  const result = { id: "result" };

  test("starts a first diagnostic as the primary action", () => {
    expect(diagnosticNextAction({ version, inProgress: null, completed: [] }))
      .toEqual({ kind: "start", label: "Start diagnostic", variant: "primary" });
  });

  test("offers a secondary retake after a completed result", () => {
    expect(diagnosticNextAction({ version, inProgress: null, completed: [result] }))
      .toEqual({ kind: "start", label: "Retake", variant: "secondary" });
  });

  test("resumes an unfinished attempt before offering a new one", () => {
    expect(diagnosticNextAction({ version, inProgress: { id: "open" }, completed: [] }))
      .toEqual({ kind: "resume", label: "Resume diagnostic", variant: "primary", attemptId: "open" });
    expect(diagnosticNextAction({ version: null, inProgress: { id: "open" }, completed: [result] }))
      .toEqual({ kind: "resume", label: "Resume retake", variant: "secondary", attemptId: "open" });
  });

  test("offers nothing when no diagnostic is published and none is open", () => {
    expect(diagnosticNextAction({ version: null, inProgress: null, completed: [result] })).toBeNull();
  });
});
