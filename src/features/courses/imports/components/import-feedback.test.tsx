import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { ImportRecovery } from "./import-feedback";

test("NFR-UX-01 keeps import conflict guidance available after the action alert", () => {
  const trouble = { code: "STALE_REVISION" as const, message: "Reload the draft and import review before trying again.", request_id: "request-123" };
  const html = renderToStaticMarkup(<ImportRecovery trouble={trouble} />);

  expect(html).toContain(trouble.message);
  expect(html).toContain("Reference request-123");
});

test("NFR-UX-01 keeps instructions to check unconfirmed import changes", () => {
  const trouble = { code: "UNAVAILABLE" as const, message: "The import operation could not be confirmed. Reload to check your saved work." };
  const html = renderToStaticMarkup(<ImportRecovery trouble={trouble} />);

  expect(html).toContain(trouble.message);
});
