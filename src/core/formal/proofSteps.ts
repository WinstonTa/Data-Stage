/**
 * Turn the Lean REPL's `infotree: "original"` output into a flat, ordered
 * list of proof steps: one per tactic the author wrote, with the goals before
 * and after it. Scaffolding nodes (`by`, tactic sequences, bullets, syntax
 * atoms) are dropped; nesting survives as `parent` / `depth`.
 */
import { type Goal, parseGoal } from "./goals";
import type { LeanMessage, LeanPos, ReplTacticNode } from "./types";

export interface SourceRange {
  start: LeanPos;
  end: LeanPos;
}

/** One rule of an `rw [a, b, c]`, with the goal after applying it. */
export interface RewriteStep {
  rule: string;
  range: SourceRange;
  goalsAfter: Goal[];
}

export interface ProofStep {
  /** Position in the theorem's step list (pre-order). */
  index: number;
  /** Enclosing step (e.g. the `induction` a case belongs to), or null. */
  parent: number | null;
  /** Nesting depth: enclosing steps plus `·` bullets. */
  depth: number;
  /** Last component of the syntax kind: "induction", "rwSeq", "exact", … */
  kind: string;
  /** What the author wrote; for a step with nested steps, only its header. */
  tactic: string;
  range: SourceRange;
  /** Inside a term, e.g. the `by omega` in `exact foo (by omega)`. */
  inline: boolean;
  /** Has nested block steps (cases, a `have … := by` block, …), not inline ones. */
  hasChildren: boolean;
  goalsBefore: Goal[];
  goalsAfter: Goal[];
  /** For `rw`: each rule with the goal after it. */
  rewrites?: RewriteStep[];
  /** Errors Lean reported inside this step (set by buildProofDocument). */
  errors?: LeanMessage[];
}

const SCAFFOLDING = new Set([
  "Lean.Parser.Term.byTactic",
  "by",
  "null",
  "Lean.Parser.Tactic.tacticSeq",
  "Lean.Parser.Tactic.tacticSeq1Indented",
  "Lean.Parser.Tactic.tacticSeqBracketed",
  "Lean.cdotTk",
]);
const BULLET = "Lean.cdot";
const BY_TERM = "Lean.Parser.Term.byTactic";
const REWRITE_KINDS = new Set([
  "Lean.Parser.Tactic.rwSeq",
  "Lean.Parser.Tactic.rewriteSeq",
]);

export function comparePos(a: LeanPos, b: LeanPos): number {
  return a.line - b.line || a.column - b.column;
}

export function rangeContains(r: SourceRange, p: LeanPos): boolean {
  return comparePos(r.start, p) <= 0 && comparePos(p, r.end) <= 0;
}

/** Source text addressed by Lean positions (1-based lines, codepoint columns). */
export class SourceText {
  private readonly lines: string[][];
  constructor(source: string) {
    this.lines = source
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => Array.from(l));
  }
  slice(start: LeanPos, end: LeanPos): string {
    const out: string[] = [];
    for (let l = start.line; l <= end.line; l++) {
      const chars = this.lines[l - 1] ?? [];
      const from = l === start.line ? start.column : 0;
      const to = l === end.line ? end.column : chars.length;
      out.push(chars.slice(from, to).join(""));
    }
    return out.join("\n");
  }
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Header of a step whose body is nested steps: drop the dangling `=>` / `by`. */
function headerText(raw: string): string {
  let s = squash(raw);
  for (;;) {
    const before = s;
    s = s
      .replace(/\|[^|]*=>\s*$/, "") // "induction n with | zero =>"
      .replace(/\s*=>\s*$/, "") // "case succ n ih =>"
      .replace(/(?<![\p{L}\p{N}_'])by\s*$/u, "") // "… := by", not "decreasing_by"
      .replace(/\s*:=\s*$/, "")
      .replace(/\s*[·.]\s*$/, "")
      .trim();
    if (s === before) return s;
  }
}

const kindName = (kind: string) =>
  kind.slice(kind.lastIndexOf(".") + 1).replace(/^«|»$/g, "");

/** Syntax atoms like `«]»` (punctuation), not macros like `«tacticBy_cases_:_»`. */
const isAtom = (kind: string) => /^«[^\p{L}]*»$/u.test(kind);

interface WalkCtx {
  parent: number | null;
  depth: number;
  inline: boolean;
  /** End of the enclosing step, to tell inline `by` blocks from trailing ones. */
  parentEnd: LeanPos | null;
}

/**
 * Extract the steps of every infotree root in `roots` (all the `by` blocks
 * that belong to one declaration), in source order.
 */
export function extractSteps(
  roots: readonly ReplTacticNode[],
  source: SourceText,
): ProofStep[] {
  const steps: ProofStep[] = [];
  /** Steps whose header must stop where their first block child starts. */
  const firstBlockChild = new Map<number, LeanPos>();

  const walk = (n: ReplTacticNode, ctx: WalkCtx) => {
    const info = n.node;
    if (!info || n.kind !== "TacticInfo" || info.stx.range.synthetic) {
      for (const c of n.children ?? []) walk(c, ctx);
      return;
    }
    const kind = info.stx.kind;
    const range = {
      start: info.stx.range.start,
      end: info.stx.range.finish,
    };

    if (kind === BY_TERM) {
      // A `by` that ends before its enclosing step does is inside a term.
      const inline =
        ctx.parentEnd !== null && comparePos(range.end, ctx.parentEnd) < 0;
      for (const c of n.children ?? [])
        walk(c, { ...ctx, inline: ctx.inline || inline });
      return;
    }
    if (kind === BULLET) {
      for (const c of n.children ?? [])
        walk(c, { ...ctx, depth: ctx.depth + 1 });
      return;
    }
    if (SCAFFOLDING.has(kind) || isAtom(kind)) {
      for (const c of n.children ?? []) walk(c, ctx);
      return;
    }

    const index = steps.length;
    const step: ProofStep = {
      index,
      parent: ctx.parent,
      depth: ctx.depth,
      kind: kindName(kind),
      tactic: "",
      range,
      inline: ctx.inline,
      hasChildren: false,
      goalsBefore: info.goalsBefore.map(parseGoal),
      goalsAfter: info.goalsAfter.map(parseGoal),
    };
    steps.push(step);
    if (ctx.parent !== null) {
      const parent = steps[ctx.parent];
      // Inline side proofs (`(by omega)`) don't make the parent a block.
      if (!step.inline) parent.hasChildren = true;
      if (!step.inline && !firstBlockChild.has(ctx.parent))
        firstBlockChild.set(ctx.parent, range.start);
    }

    if (REWRITE_KINDS.has(kind)) {
      step.rewrites = (n.children ?? [])
        .filter((c) => c.node?.stx.kind === "null")
        .map((c) => {
          const r = c.node!.stx.range;
          return {
            rule: squash(source.slice(r.start, r.finish)).replace(/,$/, ""),
            range: { start: r.start, end: r.finish },
            goalsAfter: c.node!.goalsAfter.map(parseGoal),
          };
        })
        .filter((r) => r.rule);
    }

    for (const c of n.children ?? [])
      walk(c, {
        parent: index,
        depth: ctx.depth + 1,
        inline: ctx.inline,
        parentEnd: range.end,
      });
  };

  for (const root of roots)
    walk(root, { parent: null, depth: 0, inline: false, parentEnd: null });

  for (const step of steps) {
    const cut = firstBlockChild.get(step.index);
    step.tactic = cut
      ? headerText(source.slice(step.range.start, cut))
      : squash(source.slice(step.range.start, step.range.end));
  }
  return steps;
}
