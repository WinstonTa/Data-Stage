import { readFileSync } from "node:fs";
import { join } from "node:path";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { FORMAL_EXAMPLES } from "../../data/formalExamples";
import failing from "./failing.fixture.json";
import { proofDocumentToLatex } from "./latexExport";
import {
  buildProofDocument,
  type ProofDocument,
  type TheoremBlock,
} from "./proofDocument";
import { goalLatex, statementLatex } from "./statement";
import type { LeanCheck } from "./types";

/** Real Lean output recorded by `pnpm lean:record`. */
function recording(id: string): LeanCheck {
  return JSON.parse(
    readFileSync(join(process.cwd(), "public", "formal", `${id}.json`), "utf8"),
  ) as LeanCheck;
}

const theorems = (doc: ProofDocument) =>
  doc.blocks.filter((b): b is TheoremBlock => b.kind === "theorem");

/** Every math fragment the viewer would hand to KaTeX. */
function mathFragments(doc: ProofDocument): string[] {
  const out: string[] = [];
  for (const t of theorems(doc)) {
    if (t.signature) {
      const st = statementLatex(t.signature, doc.namespaces);
      out.push(st.conclusion, ...st.hypotheses.map((h) => h.latex));
      for (const v of st.variables) out.push(v.type, ...v.names);
    }
    for (const s of t.steps) {
      const goals = [
        ...s.goalsBefore,
        ...s.goalsAfter,
        ...(s.rewrites ?? []).flatMap((r) => r.goalsAfter),
      ];
      for (const g of goals) {
        const gl = goalLatex(g, doc.namespaces, s.goalsBefore[0]);
        out.push(gl.target, ...gl.hyps.flatMap((h) => [h.names, h.type]));
      }
    }
  }
  return out;
}

const renderStrict = (latex: string) =>
  katex.renderToString(latex, {
    throwOnError: true,
    strict: "ignore",
    trust: (ctx) => ctx.command === "\\htmlClass",
  });

describe("recorded samples", () => {
  it("has a recording for every bundled example, of the current source", () => {
    for (const ex of FORMAL_EXAMPLES) {
      expect(recording(ex.id).source).toBe(ex.source);
    }
  });

  it.each(FORMAL_EXAMPLES.map((e) => e.id))("%s verifies", (id) => {
    const doc = buildProofDocument(recording(id));
    expect(doc.verdict.verified).toBe(true);
    expect(doc.verdict.headline).toMatch(/^Verified by Lean 4\.36\.0/);
    expect(doc.looseMessages).toEqual([]);
    for (const t of theorems(doc)) {
      expect(t.status).toBe("verified");
      expect(t.signature).not.toBeNull();
      expect(t.steps.length + (t.termProof ? 1 : 0)).toBeGreaterThan(0);
    }
  });

  it.each(FORMAL_EXAMPLES.map((e) => e.id))(
    "%s typesets in KaTeX without errors",
    (id) => {
      const doc = buildProofDocument(recording(id));
      const fragments = mathFragments(doc);
      expect(fragments.length).toBeGreaterThan(0);
      for (const f of fragments) expect(() => renderStrict(f), f).not.toThrow();
    },
  );

  it("labels lemmas by use and numbers them with theorems", () => {
    const doc = buildProofDocument(recording("infinite-primes"));
    expect(
      theorems(doc).map((t) => `${t.label} ${t.number} ${t.name}`),
    ).toEqual([
      "Lemma 1 fact_pos",
      "Lemma 2 dvd_fact",
      "Lemma 3 exists_prime_dvd",
      "Theorem 4 infinitely_many_primes",
    ]);
    expect(doc.title).toBe("Euclid: there are infinitely many primes");
    expect(doc.verdict.axioms).toEqual([
      "Classical.choice",
      "Quot.sound",
      "propext",
    ]);
  });

  it("extracts the Gauss proof as induction with two cases and rw rules", () => {
    const doc = buildProofDocument(recording("gauss-sum"));
    const [gauss] = theorems(doc);
    expect(
      gauss.steps.map((s) => [
        s.depth,
        s.tactic,
        s.goalsBefore[0]?.caseName ?? null,
      ]),
    ).toEqual([
      [0, "induction n with", null],
      [1, "rfl", "zero"],
      [1, "rw [sumTo, Nat.mul_add, ih]", "succ"],
      [
        1,
        "rw [Nat.mul_comm n (n + 1), Nat.mul_comm 2 (n + 1), ← Nat.mul_add]",
        "succ",
      ],
    ]);
    expect(gauss.steps[2].rewrites?.map((r) => r.rule)).toEqual([
      "sumTo",
      "Nat.mul_add",
      "ih",
    ]);
    expect(gauss.steps[2].rewrites?.[2].goalsAfter[0].target).toBe(
      "n * (n + 1) + 2 * (n + 1) = (n + 1) * (n + 1 + 1)",
    );
    // The final rewrite closes the goal.
    expect(gauss.steps[3].goalsAfter).toEqual([]);
    expect(doc.verdict.headline).toContain("no axioms");
  });

  it("keeps macro tactics, termination proofs and inline side goals", () => {
    const doc = buildProofDocument(recording("infinite-primes"));
    const lemma = theorems(doc).find((t) => t.name === "exists_prime_dvd")!;
    const tactics = lemma.steps.map((s) => s.tactic);
    expect(tactics[0]).toBe("by_cases hp : IsPrime n");
    expect(tactics).toContain("decreasing_by");
    const inline = lemma.steps.filter((s) => s.inline);
    expect(inline.length).toBeGreaterThan(0);
    expect(inline.every((s) => s.tactic === "omega")).toBe(true);
    // A step whose only nested steps are inline still shows its own goal.
    const withSide = lemma.steps[inline[0].parent!];
    expect(withSide.inline).toBe(false);
    expect(withSide.hasChildren).toBe(false);
    expect(
      lemma.steps.find((s) => s.tactic.startsWith("exact ⟨n"))?.goalsBefore[0]
        .caseName,
    ).toBe("pos");
  });

  it("reads #eval output and section headings", () => {
    const doc = buildProofDocument(recording("ledger-reducer"));
    const evals = doc.blocks.filter((b) => b.kind === "eval");
    expect(evals.map((e) => e.kind === "eval" && e.output)).toEqual([
      "{ balance := 100, accepted := 5, rejected := 2 }",
      "-190",
    ]);
    expect(
      doc.blocks
        .filter((b) => b.kind === "heading")
        .map((b) => b.kind === "heading" && b.title),
    ).toEqual(["Specification", "Implementation", "Correctness", "Evaluation"]);
  });
});

describe("failing check", () => {
  const doc = buildProofDocument(failing as LeanCheck);
  const byName = Object.fromEntries(theorems(doc).map((t) => [t.name, t]));

  it("never reports verified", () => {
    expect(doc.verdict.verified).toBe(false);
    expect(doc.verdict.headline).toBe(
      "Not verified · 1 error · 1 sorry · non-standard axioms: Demo.magic · 1 of 4 theorems verified",
    );
  });

  it("gives each theorem the right status", () => {
    expect(byName.double_eq.status).toBe("verified");
    expect(byName.broken.status).toBe("error");
    expect(byName.unfinished.status).toBe("sorry");
    expect(byName.cheat.status).toBe("axiom");
    expect(byName.cheat.termProof).toBe("magic");
    expect(byName.broken.doc).toBe("A wrong rewrite: Lean stops here.");
  });

  it("pins the error on the failing step", () => {
    const broken = byName.broken;
    expect(broken.failedStep).toBe(0);
    expect(broken.steps[0].tactic).toBe("rw [Nat.mul_comm]");
    expect(broken.steps[0].errors?.[0].data).toMatch(/rewrite. failed/);
  });

  it("exports a LaTeX file that says it is not verified", () => {
    const tex = proofDocumentToLatex(doc);
    expect(tex).toContain("\\textbf{Not verified · 1 error");
    expect(tex).toContain("\\textbf{Lean error:}");
    expect(tex).not.toContain("blacksquare");
  });
});

describe("a failure that spreads", () => {
  it("marks theorems that use a failed lemma as blocked, not sorry", () => {
    // The workflow recording, with the lemma broken the way Lean reports it:
    // an error inside it, and sorryAx in everything that uses it.
    const check = structuredClone(recording("document-workflow"));
    const line =
      check.source
        .split("\n")
        .findIndex((l) => l.startsWith("theorem approved_only_from_review")) +
      2;
    check.response.messages = [
      ...(check.response.messages ?? []),
      {
        severity: "error",
        pos: { line, column: 2 },
        endPos: { line, column: 30 },
        data: "unsolved goals",
      },
    ];
    for (const t of check.theorems)
      if (/review_before_approved|draft_never_bypasses_review/.test(t.name))
        t.axioms = ["propext", "sorryAx"];
    const doc = buildProofDocument(check);
    const status = Object.fromEntries(
      theorems(doc).map((t) => [t.name, t.status]),
    );
    expect(status).toEqual({
      fastStep_eq_step: "verified",
      approved_only_from_review: "error",
      review_before_approved: "blocked",
      draft_never_bypasses_review: "blocked",
    });
    expect(doc.verdict.verified).toBe(false);
  });
});

describe("LaTeX export", () => {
  it.each(FORMAL_EXAMPLES.map((e) => e.id))(
    "%s: balanced environments, valid math, verified seal",
    (id) => {
      const tex = proofDocumentToLatex(buildProofDocument(recording(id)));
      const begins = [...tex.matchAll(/\\begin\{(\w+)\}/g)].map((m) => m[1]);
      const ends = [...tex.matchAll(/\\end\{(\w+)\}/g)].map((m) => m[1]);
      expect(ends.sort()).toEqual(begins.sort());
      expect(tex).toMatch(/Verified by Lean 4\.36\.0.*\$\\blacksquare\$/);
      // Every display-math block parses in KaTeX (a proxy for LaTeX).
      const displays = [...tex.matchAll(/\\\[([\s\S]*?)\\\]/g)].map(
        (m) => m[1],
      );
      expect(displays.length).toBeGreaterThan(0);
      for (const d of displays) expect(() => renderStrict(d), d).not.toThrow();
      const inline = [...tex.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
      for (const d of inline) expect(() => renderStrict(d), d).not.toThrow();
    },
  );

  it("writes the Gauss theorem as a sentence", () => {
    const tex = proofDocumentToLatex(
      buildProofDocument(recording("gauss-sum")),
    );
    expect(tex).toContain(
      "Let $n \\in \\mathbb{N}$. Then \\[ 2 \\cdot \\operatorname{sumTo} n = n \\cdot ( n + 1 ) \\]",
    );
    expect(tex).toContain("\\begin{theorem}[\\texttt{gauss\\_sum}]");
  });
});
