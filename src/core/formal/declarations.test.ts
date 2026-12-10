import { describe, expect, it } from "vitest";
import {
  declaredNamespaces,
  declaredTheorems,
  type DeclItem,
  nonStandardAxioms,
  outlineSource,
  parseAxiomsMessage,
  referencedDeclarations,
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
      "/- theorem alsoHidden : True := trivial -/",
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

describe("outlineSource", () => {
  const src = [
    "/-!", // 1
    "# Title", // 2
    "", // 3
    "Intro text.", // 4
    "-/", // 5
    "namespace N", // 6
    "", // 7
    "/-- Doubles. -/", // 8
    "def double (n : Nat) : Nat :=", // 9
    "  n + n", // 10
    "", // 11
    "/-! ## Proofs -/", // 12
    "theorem t (n : Nat) : double n = 2 * n := by", // 13
    "  /- a comment", // 14
    "  theorem inside a comment -/", // 15
    "  unfold double", // 16
    "  omega", // 17
    "termination_by n", // 18 (continuation, not a new item)
    "", // 19
    "#eval double 3", // 20
    "end N", // 21
  ].join("\n");
  const items = outlineSource(src);

  it("splits docs, declarations and commands with line ranges", () => {
    expect(items.map((i) => [i.kind, i.startLine, i.endLine])).toEqual([
      ["doc", 1, 5],
      ["declaration", 9, 10],
      ["doc", 12, 12],
      ["declaration", 13, 18],
      ["command", 20, 20],
    ]);
  });

  it("parses doc headings and attaches doc comments", () => {
    expect(items[0]).toMatchObject({
      level: 1,
      title: "Title",
      body: "Intro text.",
    });
    expect(items[2]).toMatchObject({ level: 2, title: "Proofs", body: "" });
    expect(items[1]).toMatchObject({
      keyword: "def",
      name: "double",
      fullName: "N.double",
      doc: "Doubles.",
    });
    expect((items[3] as DeclItem).doc).toBeUndefined();
    expect(items[4]).toMatchObject({
      command: "#eval",
      text: "#eval double 3",
    });
  });

  it("finds namespaces and references between declarations", () => {
    expect(declaredNamespaces(src)).toEqual(["N"]);
    const decls = items.filter((i): i is DeclItem => i.kind === "declaration");
    expect(referencedDeclarations(decls[1].text, [decls[0]])).toEqual([
      "N.double",
    ]);
    // Only whole identifiers count, and comments are ignored.
    expect(
      referencedDeclarations("doubled -- double\nN.double.foo", [decls[0]]),
    ).toEqual([]);
    expect(referencedDeclarations("N.double 2", [decls[0]])).toEqual([
      "N.double",
    ]);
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
