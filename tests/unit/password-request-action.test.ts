import { beforeEach, expect, test, vi } from "vitest";
import { requestPasswordReset } from "../../src/app/actions/password";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/src/lib/supabase/server", () => ({ createClient }));
vi.mock("@/src/lib/accounts/change-password", () => ({ changeAccountPassword: vi.fn() }));
vi.mock("@/src/lib/accounts/password-recovery", () => ({}));

const request = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  createClient.mockResolvedValue({ auth: { resetPasswordForEmail: request } });
});

function resetForm(email: string): FormData {
  const form = new FormData();
  form.set("email", email);
  return form;
}

test("FR-AUTH-05 rejects an invalid reset address before calling the provider", async () => {
  await expect(requestPasswordReset({ message: "" }, resetForm("not-an-email"))).resolves.toEqual({ message: "Check the email address.", emailError: "Enter a valid email address." });
  expect(createClient).not.toHaveBeenCalled();
});

test("FR-AUTH-05 returns the same reset notice for known, unknown, rate-limited, and unavailable results", async () => {
  const known = "known@example.test";
  const unknown = "unknown@example.test";
  request.mockResolvedValueOnce({ error: null });
  request.mockResolvedValueOnce({ error: { code: "user_not_found" } });
  request.mockResolvedValueOnce({ error: { code: "over_email_send_rate_limit" } });
  request.mockRejectedValueOnce(new Error("Unavailable"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  try {
    const accepted = await requestPasswordReset({ message: "" }, resetForm(known));
    expect(accepted).toEqual({
      message: "Check your inbox and spam folder for a password reset link. If it does not arrive, try again later.",
    });
    await expect(requestPasswordReset({ message: "" }, resetForm(unknown))).resolves.toEqual(accepted);
    await expect(requestPasswordReset({ message: "" }, resetForm(known))).resolves.toEqual(accepted);
    await expect(requestPasswordReset({ message: "" }, resetForm(known))).resolves.toEqual(accepted);
    expect(request.mock.calls).toEqual([[known], [unknown], [known], [known]]);
  } finally {
    warn.mockRestore();
  }
});
