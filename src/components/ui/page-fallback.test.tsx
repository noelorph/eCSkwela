import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { PageFallback } from "./page-fallback";

describe("NFR-UX-01 page fallback", () => {
  const html = renderToStaticMarkup(<PageFallback status="Loading course progress" />);

  test("announces one status line and no page heading", () => {
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain(">Loading course progress</p>");
    expect(html).not.toContain("<h1");
  });

  test("hides the skeleton shapes from assistive technology", () => {
    expect(html.match(/aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
