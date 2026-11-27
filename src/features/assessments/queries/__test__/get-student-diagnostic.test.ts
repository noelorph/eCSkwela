import { createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { ZodError } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { readStudentDiagnostic } from "../get-student-diagnostic.server";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const version = {
  id: "1442f365-b382-4f5e-a0c7-10e8c4eced7f",
  question_count: 3,
  topics: [{ topic_id: "f373d247-0236-4577-b7e8-ccd969eae5e1", name: "Algorithms" }],
};
const openAttempt = {
  id: "a45453d6-7931-4bb9-9dcb-08a734785fee", attempt_number: 3,
  submitted_at: null, correct_count: null, question_count: null,
};
const completedAttempt = {
  id: "e21280dd-1234-4567-8abc-123456789abc", attempt_number: 2,
  submitted_at: "2026-11-22T00:00:00Z", correct_count: 0, question_count: 3,
};
const incompleteResult = {
  id: "98a294c3-1168-43a5-b473-67171eac4151", attempt_number: 1,
  submitted_at: "2026-11-21T00:00:00Z", correct_count: null, question_count: 3,
};

function stubDiagnosticResponses(overviewRows: ReadonlyArray<unknown>) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname === "/rest/v1/rpc/student_diagnostic_overview") return Response.json(overviewRows);
    if (pathname === "/rest/v1/assessment_attempts") {
      return Response.json([openAttempt, completedAttempt, incompleteResult], {
        headers: { "Content-Range": "0-2/3" },
      });
    }
    throw new Error(`Unexpected diagnostic request: ${pathname}`);
  });
  const client = createClient<Database>("https://example.invalid", "test-key", {
    accessToken: async () => null,
    global: { fetch },
  });
  readCurrentAccess.mockResolvedValue({ status: "granted", access: { client, userId: studentId, role: "student" } });
  return fetch;
}

test("FR-DIAG-03 keeps an open retake and the student's scored result during a start hold", async () => {
  const fetch = stubDiagnosticResponses([]);

  await expect(readStudentDiagnostic()).resolves.toEqual({
    version: null,
    inProgress: { id: "a45453d6-7931-4bb9-9dcb-08a734785fee", attempt_number: 3 },
    completed: [completedAttempt],
  });

  const attemptsRequest = fetch.mock.calls.map(([input]) => new URL(String(input)))
    .find(({ pathname }) => pathname === "/rest/v1/assessment_attempts");
  expect(attemptsRequest?.searchParams.get("student_id")).toBe(`eq.${studentId}`);
  expect(attemptsRequest?.searchParams.get("purpose")).toBe("eq.diagnostic");
  expect(attemptsRequest?.searchParams.get("order")).toBe("submitted_at.desc.nullsfirst,id.asc");
});

test("FR-DIAG-02 exposes the published diagnostic overview", async () => {
  stubDiagnosticResponses([version]);

  await expect(readStudentDiagnostic()).resolves.toMatchObject({ version });
});

test("FR-DIAG-02 rejects a malformed topic in the published diagnostic overview", async () => {
  stubDiagnosticResponses([{ ...version, topics: [{ topic_id: "invalid", name: "Algorithms" }] }]);

  await expect(readStudentDiagnostic()).rejects.toBeInstanceOf(ZodError);
});
