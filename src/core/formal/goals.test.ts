import { describe, expect, it } from "vitest";
import { parseGoal, parseSignature, topLevelIndex } from "./goals";

describe("parseGoal", () => {
  it("reads the case tag, grouped names and the target", () => {
    expect(
      parseGoal(
        "case succ\nn m : Nat\nih : 2 * sumTo n = n * (n + 1)\n⊢ 2 * sumTo (n + 1) = (n + 1) * (n + 2)",
      ),
    ).toEqual({
      caseName: "succ",
      hyps: [
        { names: ["n", "m"], type: "Nat" },
        { names: ["ih"], type: "2 * sumTo n = n * (n + 1)" },
      ],
      target: "2 * sumTo (n + 1) = (n + 1) * (n + 2)",
    });
  });

  it("joins wrapped continuation lines", () => {
    const g = parseGoal(
      "a b : List Nat\nh :\n  a ++ b =\n    b ++ a\n⊢ (a ++ b).length =\n    (b ++ a).length",
    );
    expect(g.hyps[1]).toEqual({ names: ["h"], type: "a ++ b = b ++ a" });
    expect(g.target).toBe("(a ++ b).length = (b ++ a).length");
    expect(g.caseName).toBeUndefined();
  });

  it("keeps let values and ignores colons inside brackets", () => {
    const g = parseGoal("x : Nat := 3\nf : (n : Nat) → Fin (n + 1)\n⊢ True");
    expect(g.hyps[0]).toEqual({ names: ["x"], type: "Nat", value: "3" });
    expect(g.hyps[1]).toEqual({
      names: ["f"],
      type: "(n : Nat) → Fin (n + 1)",
    });
  });
});

describe("parseSignature", () => {
  it("splits binders by kind and finds the conclusion", () => {
    expect(
      parseSignature(
        "FormalLab.dvd_fact {m n : Nat} (hm : 0 < m) [inst : Inhabited α] [Decidable p] ⦃k : Nat⦄ (f : (x : Nat) → Nat) : m ∣ FormalLab.fact n",
        "FormalLab.dvd_fact",
      ),
    ).toEqual({
      binders: [
        { names: ["m", "n"], type: "Nat", kind: "implicit" },
        { names: ["hm"], type: "0 < m", kind: "explicit" },
        { names: ["inst"], type: "Inhabited α", kind: "instance" },
        { names: [], type: "Decidable p", kind: "instance" },
        { names: ["k"], type: "Nat", kind: "strict" },
        { names: ["f"], type: "(x : Nat) → Nat", kind: "explicit" },
      ],
      conclusion: "m ∣ FormalLab.fact n",
    });
  });

  it("handles no binders and rejects other names", () => {
    expect(parseSignature("Demo.cheat : 1 = 2", "Demo.cheat")).toEqual({
      binders: [],
      conclusion: "1 = 2",
    });
    expect(parseSignature("unknown identifier 'x'", "x")).toBeNull();
  });
});

describe("topLevelIndex", () => {
  it("skips separators nested in brackets", () => {
    expect(topLevelIndex("(a : b) : c", " : ")).toBe(7);
    expect(topLevelIndex("⟨a, b⟩", ",")).toBe(-1);
  });
});
