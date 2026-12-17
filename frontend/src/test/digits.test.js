import { describe, it, expect } from "vitest";
import { onlyDigits } from "@/lib/digits";

describe("onlyDigits", () => {
  it("removes spaces, plus and other non-digits (not just the letter D)", () => {
    expect(onlyDigits("+91 98765 43210")).toBe("919876543210");
    expect(onlyDigits("+91 98765 43210").slice(-10)).toBe("9876543210");
  });
  it("handles empty / nullish input", () => {
    expect(onlyDigits(null)).toBe("");
    expect(onlyDigits(undefined)).toBe("");
  });
});
