import { describe, expect, it } from "vitest";
import {
  declaredTheorems,
  nonStandardAxioms,
  parseAxiomsMessage,
  stripLeanComments,
} from "./declarations";

describe("stripLeanComments", () => {
  it("removes line and nested block comments but keeps line count", () => {
    const src = 'a -- note\n/- outer /- inner -/\n still -/ b\n"--x" c';
    const out = stripLeanComments(src);
    expect(out.split("\n")).toHaveLength(4);
    expect(out).toContain("a ");
    expect(out).toContain(" b");
    expect(out).toContain('"--x" c');
    expect(out).not.toContain("note");
    expect(out).not.toContain("inner");
  });
});

describe("declaredTheorems", () => {
  it("qualifies names by namespace and ignores commented-out theorems", () => {
    const src = [
      "theorem top : True := trivial",
      "namespace A.B",
      "/-- doc -/",
      "theorem foo (n : Nat) : n = n := rfl",
      "-- theorem hidden : True := trivial",
      "section S",
      "@[simp] protected theorem bar : True := trivial",
      "end S",
      "theorem _root_.baz : True := trivial",
      "end A.B",
      "def notATheorem := 1",
      "  theorem indented : True := trivial",
    ].join("\n");
    expect(declaredTheorems(src)).toEqual([
      "top",
      "A.B.foo",
      "A.B.bar",
      "baz",
      "indented",
    ]);
  });

  it("stops at the name delimiter", () => {
    expect(declaredTheorems("theorem t{α : Type} : True := trivial")).toEqual([
      "t",
    ]);
    expect(declaredTheorems("theorem t: True := trivial")).toEqual(["t"]);
  });
});

describe("parseAxiomsMessage", () => {
  it("reads both answer forms", () => {
    expect(
      parseAxiomsMessage(
        "'X.y' depends on axioms: [propext, Classical.choice, Quot.sound]",
      ),
    ).toEqual(["propext", "Classical.choice", "Quot.sound"]);
    expect(parseAxiomsMessage("'z' does not depend on any axioms")).toEqual([]);
    expect(parseAxiomsMessage("unknown constant 'q'")).toBeNull();
  });

  it("flags sorryAx and custom axioms", () => {
    expect(
      nonStandardAxioms(["propext", "sorryAx", "Quot.sound", "myAxiom"]),
    ).toEqual(["sorryAx", "myAxiom"]);
  });
});
