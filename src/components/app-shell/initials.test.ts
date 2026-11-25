import { describe, expect, test } from "vitest";
import { initials } from "./initials";

describe("NFR-UX-01 account initials", () => {
  test("builds initials from the first and last name", () => {
    expect(initials("Juan Dela Cruz")).toBe("JC");
    expect(initials("  maria  ")).toBe("M");
    expect(initials("   ")).toBe("");
  });
});
