import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Button, ButtonLink } from "./button";

describe("NFR-UX-01 button", () => {
  test("renders a secondary button that does not submit a form by default", () => {
    const html = renderToStaticMarkup(<Button>Cancel</Button>);
    expect(html).toContain('type="button"');
    expect(html).toContain('data-variant="secondary"');
    expect(html).toContain(">Cancel</button>");
    expect(html).not.toContain("disabled");
  });

  test("keeps an explicit submit type and the requested variant", () => {
    const html = renderToStaticMarkup(<Button type="submit" variant="destructive">Reject application</Button>);
    expect(html).toContain('type="submit"');
    expect(html).toContain('data-variant="destructive"');
  });

  test("disables a pending button and shows a hidden spinner before its label", () => {
    const html = renderToStaticMarkup(<Button variant="primary" pending>Saving draft…</Button>);
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).toMatch(/<span class="action-spinner" aria-hidden="true"><\/span>Saving draft…/);
  });

  test("renders a link styled as a button without a disabled state", () => {
    const html = renderToStaticMarkup(<ButtonLink href="/student" variant="primary">Back to dashboard</ButtonLink>);
    expect(html).toMatch(/^<a [^>]*href="\/student"/);
    expect(html).toContain('data-variant="primary"');
    expect(html).not.toContain("type=");
  });
});
