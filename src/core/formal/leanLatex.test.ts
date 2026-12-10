import { describe, expect, it } from "vitest";
import { changedTokens, leanToLatex, tokenizeLean } from "./leanLatex";

const tex = (expr: string, locals: string[] = []) =>
  leanToLatex(expr, {
    locals: new Set(locals),
    stripNamespaces: ["FormalLab"],
  });

describe("tokenizeLean", () => {
  it("separates names, fields, numbers, operators and brackets", () => {
    expect(
      tokenizeLean("(f x).balance ≤ hp.1 ++ [a, ?_]").map(
        (t) => `${t.kind}:${t.text}`,
      ),
    ).toEqual([
      "open:(",
      "ident:f",
      "ident:x",
      "close:)",
      "field:.balance",
      "op:≤",
      "ident:hp",
      "field:.1",
      "op:++",
      "open:[",
      "ident:a",
      "op:,",
      "mvar:?_",
      "close:]",
    ]);
  });

  it("treats a leading dot after a space as a constructor name", () => {
    expect(tokenizeLean("s = .draft")[2]).toMatchObject({
      kind: "ident",
      text: ".draft",
    });
  });
});

describe("leanToLatex", () => {
  it("translates logic, relations and number types", () => {
    expect(tex("∀ (x : Nat), x ∈ l → ∃ k, x ≤ k ∧ ¬k ≠ 0", ["l"])).toBe(
      "\\forall ( x \\mathpunct{:} \\mathbb{N} ) ,\\ x \\in l \\to \\exists k ,\\ x \\le k \\land \\neg k \\ne 0",
    );
  });

  it("sets constants upright, locals italic, and strips the namespace", () => {
    expect(tex("FormalLab.fact n ∣ ih", ["n", "ih"])).toBe(
      "\\operatorname{fact} n \\mid \\mathit{ih}",
    );
    expect(tex("txs.toList", ["txs"])).toBe(
      "\\mathit{txs}.\\operatorname{toList}",
    );
    expect(tex("my_lemma")).toBe("\\operatorname{my\\_lemma}");
  });

  it("subscripts numbered variables and marks inaccessible names", () => {
    expect(tex("x₁ + x2 + h' + n✝")).toBe("x_{1} + x_{2} + h' + n^{\\dagger}");
    expect(tex("α → β")).toBe("\\alpha \\to \\beta");
  });

  it("braces exponents and drops their parentheses", () => {
    expect(tex("2 ^ (n + 1) % 5")).toBe("2 ^{n + 1} \\bmod 5");
    expect(tex("x ^ 2 * y")).toBe("x ^{2} \\cdot y");
  });

  it("recovers (· R ·) sections and renders other lambdas with ↦", () => {
    expect(tex("List.Pairwise (fun x1 x2 => x1 ≤ x2) l", ["l"])).toBe(
      "\\operatorname{List.Pairwise} ( \\cdot \\le \\cdot ) \\, l",
    );
    expect(tex("(fun x => x + 1) 2")).toBe("( x \\mapsto x + 1 ) \\, 2");
  });

  it("adds thin space for application between italic atoms only", () => {
    expect(tex("f a b", ["f", "a", "b"])).toBe("f \\, a \\, b");
    expect(tex("step s a", ["s", "a"])).toBe("\\operatorname{step} s \\, a");
  });

  it("escapes strings and anonymous constructors", () => {
    expect(tex('s = "a_b" ∧ ⟨a, b⟩ = p', ["s", "a", "b", "p"])).toBe(
      's = \\text{"a\\_b"} \\land \\langle a ,\\, b \\rangle = p',
    );
  });

  it("drops coercion arrows", () => {
    expect(tex("↑n = m", ["n", "m"])).toBe("n = m");
  });
});

describe("changedTokens + highlight", () => {
  it("marks only what a rewrite changed", () => {
    const before = "2 * sumTo (n + 1) = (n + 1) * (n + 1 + 1)";
    const after = "2 * (sumTo n + (n + 1)) = (n + 1) * (n + 1 + 1)";
    const changed = changedTokens(before, after);
    const out = leanToLatex(after, {
      locals: new Set(["n"]),
      highlight: changed,
      mark: (s) => `[${s}]`,
    });
    // The right-hand side is untouched.
    expect(out.endsWith("= ( n + 1 ) \\cdot ( n + 1 + 1 )")).toBe(true);
    expect(out).toContain("[");
    expect(changedTokens(after, after).size).toBe(0);
    // A highlighted argument keeps its space after an upright name.
    expect(
      leanToLatex("sumTo n", {
        highlight: new Set([1]),
        mark: (x) => `[${x}]`,
      }),
    ).toBe("\\operatorname{sumTo} \\, [n]");
  });
});
