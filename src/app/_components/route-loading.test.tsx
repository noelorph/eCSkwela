import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import ApplicationStatusPage from "@/src/app/(account-access)/application-status/page";
import ConfirmEmailPage from "@/src/app/(authentication)/confirm-email/page";
import MfaPage from "@/src/app/(authentication)/mfa/page";
import ResetPage from "@/src/app/(authentication)/reset-password/page";
import AdminHomePage from "@/src/app/admin/page";
import ProfilePage from "@/src/app/settings/profile/page";
import { StudentHomeSkeleton } from "@/src/app/(app)/student/_components/home-skeleton";
import { ApplicationsLoading } from "@/src/features/accounts/applications/review/components/application-queue";
import { ApplicationLoading } from "@/src/features/accounts/applications/review/components/application-record";
import panel from "@/src/components/ui/panel.module.css";

// Suspend request-time work so the real route fallbacks can render without a session.
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: () => new Promise<never>(() => {}),
}));
vi.mock("server-only", () => ({}));

describe("NFR-UX-01 route loading feedback", () => {
  test.each([
    ["administrator overview", AdminHomePage, "Checking account access"],
    ["application status", ApplicationStatusPage, "Checking your application"],
    ["confirmation resend", ConfirmEmailPage, "Checking resend availability"],
    ["password reset", ResetPage, "Checking reset link"],
    ["administrator verification", MfaPage, "Checking administrator access"],
  ] as const)("shows a decorative spinner during the %s check", (_name, Page, message) => {
    const html = renderToStaticMarkup(<Page />);
    expect(html).toMatch(/class="action-spinner[^"]*" aria-hidden="true"/);
    expect(html).toMatch(new RegExp(`<p[^>]*class="sr-only"[^>]*>${message}</p>`));
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });

  test("shows the heading and two placeholder panels while the profile role resolves", () => {
    const html = renderToStaticMarkup(<ProfilePage />);
    expect(html).toMatch(/<h1[^>]*>Profile settings<\/h1>/);
    expect(html.split(`class="${panel.panel}"`)).toHaveLength(3);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain(">Loading profile</p>");
  });

  test("announces the student dashboard load for the duration of its skeleton", () => {
    const html = renderToStaticMarkup(<StudentHomeSkeleton />);
    expect(html).toContain(">Loading student home</p>");
  });

  test.each([
    ["queue", ApplicationsLoading, "Loading applications"],
    ["record", ApplicationLoading, "Loading application"],
  ] as const)("keeps the application %s announcement off the visible skeleton", (_kind, Fallback, message) => {
    const html = renderToStaticMarkup(<Fallback />);
    expect(html).toMatch(new RegExp(`<p[^>]*class="sr-only"[^>]*>${message}</p>`));
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });
});
