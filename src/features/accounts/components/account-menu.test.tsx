import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { AccountMenu } from "./account-menu";

vi.mock("../authentication/sessions/actions/sign-out", () => ({ signOut: vi.fn() }));

test("NFR-UX-01 the sidebar profile menu places the theme between settings and sign-out", () => {
  const html = renderToStaticMarkup(<AccountMenu />);
  expect(html).toMatch(/class="account-menu-actions"[^>]*>.*Profile settings.*data-theme-toggle.*Sign out/);
});
