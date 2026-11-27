import { beforeEach, expect, test, vi } from "vitest";
import { saveProfileName } from "../save-profile-name.server";

const { readCurrentAccess } = vi.hoisted(() => ({ readCurrentAccess: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess }));

beforeEach(() => {
  readCurrentAccess.mockReset();
});

test.each(["", "   ", "x".repeat(201), { full_name: "Fixture" }])(
  "FR-ROLE-04 rejects invalid profile names before database access (%#)",
  async (value) => {
    await expect(saveProfileName(value)).resolves.toMatchObject({ status: "invalid" });
    expect(readCurrentAccess).not.toHaveBeenCalled();
  },
);

test("FR-ROLE-04 returns a generic denial when current access is missing", async () => {
  readCurrentAccess.mockResolvedValue({ status: "denied" });

  await expect(saveProfileName("Fixture")).resolves.toEqual({
    status: "denied",
    message: "Sign in with an approved account to edit your profile.",
  });
});

test("FR-ROLE-04 writes only the owner's full name and returns only the saved name", async () => {
  const single = vi.fn().mockResolvedValue({
    data: { full_name: "Updated Fixture", email: "private@example.test" },
    error: null,
  });
  const select = vi.fn().mockReturnValue({ single });
  const eq = vi.fn().mockReturnValue({ select });
  const update = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ update });
  readCurrentAccess.mockResolvedValue({ status: "granted", access: { userId: "owner-fixture", client: { from } } });

  await expect(saveProfileName("  Updated Fixture  ")).resolves.toEqual({
    status: "saved",
    fullName: "Updated Fixture",
  });
  expect(from).toHaveBeenCalledWith("profiles");
  expect(update).toHaveBeenCalledWith({ full_name: "Updated Fixture" });
  expect(eq).toHaveBeenCalledWith("id", "owner-fixture");
  expect(select).toHaveBeenCalledWith("full_name");
});

test("FR-ROLE-04 returns a reference on an unexpected failure without revealing the backend error", async () => {
  readCurrentAccess.mockRejectedValue(new Error("Private backend detail"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const result = await saveProfileName("Fixture");
    expect(result).toEqual({ status: "failed", reference: expect.any(String) });
    if (result.status === "failed") {
      expect(log).toHaveBeenCalledWith("Profile save failed", { reference: result.reference });
    }
  } finally {
    log.mockRestore();
  }
});
