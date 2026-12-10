import { describe, expect, it } from "vitest";
import { abbreviationAt, endsAbbreviation } from "./abbreviations";

describe("abbreviationAt", () => {
  it("finds the abbreviation ending at the cursor", () => {
    expect(abbreviationAt("theorem t : \\forall")).toEqual({
      start: 12,
      replacement: "∀",
    });
    expect(abbreviationAt("x \\le")).toEqual({ start: 2, replacement: "≤" });
    expect(abbreviationAt("\\N")).toEqual({ start: 0, replacement: "ℕ" });
    expect(abbreviationAt("h\\1")).toEqual({ start: 1, replacement: "₁" });
    expect(abbreviationAt("x\\-1")?.replacement).toBe("⁻¹");
  });

  it("ignores unknown names and text without a backslash", () => {
    expect(abbreviationAt("\\notanabbrev")).toBeNull();
    expect(abbreviationAt("forall")).toBeNull();
    expect(abbreviationAt("\\forall ")).toBeNull();
  });
});

describe("endsAbbreviation", () => {
  it("ends on spaces and brackets, not on letters or digits", () => {
    for (const c of [" ", "\n", "(", ")", ",", ":"])
      expect(endsAbbreviation(c)).toBe(true);
    for (const c of ["a", "1", "-", "<", "|"])
      expect(endsAbbreviation(c)).toBe(false);
  });
});
