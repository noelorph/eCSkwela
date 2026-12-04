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

  test("disables the action immediately and preserves its label while feedback is scheduled", () => {
    const html = renderToStaticMarkup(<Button variant="primary" pending pendingMessage="Saving draft">Save draft</Button>);
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-busy="true"/);
    expect(html).toContain("Save draft</button>");
    expect(html).toMatch(/<[^>]+aria-live="polite"[^>]*><\/[^>]+>/);
  });

  test("renders a link styled as a button without a disabled state", () => {
    const html = renderToStaticMarkup(<ButtonLink href="/student" variant="primary">Back to dashboard</ButtonLink>);
    expect(html).toMatch(/^<a [^>]*href="\/student"/);
    expect(html).toContain('data-variant="primary"');
    expect(html).not.toContain("type=");
  });
});
