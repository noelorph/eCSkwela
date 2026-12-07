import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ChangePasswordForm } from "@/src/features/accounts/authentication/password/components/change-password-form";
import { ProfileForm } from "./profile-form";

vi.mock("../actions/save-profile", () => ({ saveProfile: vi.fn() }));
vi.mock("@/src/features/accounts/authentication/password/actions/change-password", () => ({ changePassword: vi.fn() }));

test("FR-ROLE-04 shows the saved name without mounting the name editor on entry", () => {
  const html = renderToStaticMarkup(<ProfileForm fullName="Fixture Student" email="student@example.com" role="student" />);

  expect(html).toContain(">Fixture Student</div>");
  expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*Edit name.*<\/button>/);
  expect(html).not.toContain("<input");
});

test("FR-AUTH-05 opens password management on demand without mounting credential fields on entry", () => {
  const html = renderToStaticMarkup(<ChangePasswordForm />);

  expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>.*Change password.*<\/button>/);
  expect(html).not.toContain('type="password"');
});
