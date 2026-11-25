import { describe, expect, test } from "vitest";
import { progressPercent } from "./progress-bar";

describe("NFR-UX-01 progress bar", () => {
  test("bounds progress to 0–100 and treats an empty total as zero", () => {
    expect(progressPercent(3, 7)).toBeCloseTo(42.857, 2);
    expect(progressPercent(9, 7)).toBe(100);
    expect(progressPercent(-1, 7)).toBe(0);
    expect(progressPercent(0, 0)).toBe(0);
  });
});
