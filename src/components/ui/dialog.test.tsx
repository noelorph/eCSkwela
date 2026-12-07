import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Dialog, DialogActions } from "./dialog";

describe("NFR-UX-01 dialog", () => {
  test("renders a closed native dialog that keeps its accessible name and description", () => {
    const html = renderToStaticMarkup(
      <Dialog aria-labelledby="d-heading" aria-describedby="d-help"><h2 id="d-heading">Delete draft?</h2></Dialog>,
    );
    expect(html).toMatch(/^<dialog /);
    expect(html).toContain('aria-labelledby="d-heading"');
    expect(html).toContain('aria-describedby="d-help"');
    expect(html).not.toContain(" open");
  });

  test("groups the dialog buttons in one row", () => {
    const html = renderToStaticMarkup(<DialogActions><button type="button">Cancel</button></DialogActions>);
    expect(html).toMatch(/^<div class="[^"]+"><button type="button">Cancel<\/button><\/div>$/);
  });
});

test("NFR-UX-01 a native dialog has live regions inside its modal boundary", () => {
  const html = renderToStaticMarkup(
    <Dialog aria-label="Delete draft"><button type="submit">Delete draft</button></Dialog>,
  );
  expect(html).toMatch(/<dialog[^>]*>.*role="alert".*<\/dialog>/);
  expect(html).toMatch(/<dialog[^>]*>.*role="status".*<\/dialog>/);
});
