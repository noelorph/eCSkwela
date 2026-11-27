import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { navigateAssessment } from "../navigate-attempt";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

const attemptId = "e21280dd-1234-4567-8abc-123456789abc";
const studentId = "cdb59251-12cd-4c1b-8fdb-9c297a131c9b";
const questionId = "a45453d6-7931-4bb9-9dcb-08a734785fee";
const destinationQuestionId = "f373d247-0236-4577-b7e8-ccd969eae5e1";
const optionId = "2abc45f8-c872-4763-a614-d583d20bedb1";
const rpc = vi.fn();

function navigationForm(destination: string): FormData {
  const form = new FormData();
  form.set("attempt_id", attemptId);
  form.set("answer_revision", "4");
  form.set("destination", destination);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  readCurrentAccess.mockResolvedValue({
    status: "granted",
    access: { client: { rpc }, userId: studentId, email: undefined, role: "student" },
  });
  rpc.mockResolvedValue({ data: attemptId, error: null, count: null, status: 200, statusText: "OK" });
});

afterEach(() => { vi.restoreAllMocks(); });

describe("FR-ROLE-03 assessment navigation", () => {
  test("saves the selected answer at the current revision when moving to another question", async () => {
    const form = navigationForm(destinationQuestionId);
    form.set("question_id", questionId);
    form.set("selected_option_id", optionId);

    const result = await navigateAssessment({ status: "idle" }, form);

    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("navigate_assessment_attempt", {
      p_attempt_id: attemptId,
      p_expected_answer_revision: 4,
      p_destination_question_id: destinationQuestionId,
      p_question_id: questionId,
      p_selected_option_id: optionId,
    });
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/student/attempts/${attemptId}`);
  });

  test("opens review with blank optional answer IDs and refreshes the attempt used by the write", async () => {
    const reviewAttemptId = "2148c0d6-e600-4ea2-b30d-fe25455f39a7";
    const form = navigationForm("review");
    form.append("attempt_id", reviewAttemptId.toUpperCase());
    form.set("question_id", "");
    form.set("selected_option_id", "");
    rpc.mockResolvedValueOnce({ data: reviewAttemptId, error: null, count: null, status: 200, statusText: "OK" });

    const result = await navigateAssessment({ status: "idle" }, form);

    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("navigate_assessment_attempt", {
      p_attempt_id: reviewAttemptId.toUpperCase(),
      p_expected_answer_revision: 4,
      p_destination_question_id: undefined,
      p_question_id: undefined,
      p_selected_option_id: undefined,
    });
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(`/student/attempts/${reviewAttemptId}`);
  });

  test("rejects a selected option without its question ID", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const form = navigationForm(destinationQuestionId);
    form.set("selected_option_id", optionId);

    const result = await navigateAssessment({ status: "idle" }, form);

    expect(result).toMatchObject({ status: "error", code: "INVALID_INPUT" });
    expect(rpc).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
