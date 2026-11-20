import { expect, test, vi } from "vitest";
import { GET, HEAD } from "../../src/app/auth/confirm/route";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/src/lib/supabase/server", () => ({ createClient }));

test("FR-AUTH-01 sends only one overlapping exchange to Auth and commits only its session", async () => {
  const commitCookies = vi.fn();
  const authorized = { data: { session: {}, user: { email_confirmed_at: "2026-11-19" } }, error: null };
  const provider = Promise.withResolvers<typeof authorized>();
  const verifyOtp = vi.fn().mockReturnValueOnce(provider.promise)
    .mockResolvedValueOnce({ data: { session: null, user: null }, error: { code: "otp_expired" } });
  createClient.mockResolvedValue({ client: { auth: { verifyOtp } }, commitCookies });

  const request = new Request("https://example.test/auth/confirm?type=email&token_hash=fixture");
  expect(HEAD().status).toBe(405);
  expect(verifyOtp).not.toHaveBeenCalled();

  const first = GET(request);
  try {
    expect((await GET(request)).headers.get("location")).toBe("/confirm-email/invalid");
    expect(verifyOtp).toHaveBeenCalledTimes(1);
    expect(commitCookies).not.toHaveBeenCalled();
  } finally {
    provider.resolve(authorized);
    await first;
  }
  expect((await first).headers.get("location")).toBe("/confirm-email/verified");
  expect((await GET(request)).headers.get("location")).toBe("/confirm-email/invalid");
  expect(commitCookies).toHaveBeenCalledTimes(1);
});
