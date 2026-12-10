/**
 * LaTeX pieces for theorem statements and goals, shared by the on-screen
 * proof viewer and the LaTeX export so both say exactly the same thing.
 */
import { type Binder, type Goal, type Signature } from "./goals";
import { changedTokens, leanToLatex, tokenizeLean } from "./leanLatex";

export interface StatementLatex {
  /** "Let m, n ∈ ℕ": data binders, grouped as written. */
  variables: { names: string[]; type: string; isProp: boolean }[];
  /** "Suppose 0 < m": hypotheses (name kept for reference). */
  hypotheses: { name: string; latex: string }[];
  conclusion: string;
}

const RELATIONS = new Set([
  "=",
  "≠",
  "<",
  ">",
  "≤",
  "≥",
  "∣",
  "∈",
  "∉",
  "∧",
  "∨",
  "¬",
  "→",
  "↔",
  "∀",
  "∃",
  "⊆",
]);

/** A binder is a hypothesis if its type states something, or it's named h…. */
export function isHypothesis(b: Binder): boolean {
  if (b.kind === "instance") return false;
  if (b.names.length && b.names.every((n) => /^h/.test(n))) return true;
  return tokenizeLean(b.type).some((t) => RELATIONS.has(t.text));
}

/** Render a list of local names: "x_{1}, ih". */
export function namesLatex(names: string[], locals: ReadonlySet<string>) {
  return names.map((n) => leanToLatex(n, { locals })).join(",\\, ");
}

export function statementLatex(
  sig: Signature,
  stripNamespaces: readonly string[],
): StatementLatex {
  const locals = new Set(sig.binders.flatMap((b) => b.names));
  const opts = { locals, stripNamespaces };
  const out: StatementLatex = {
    variables: [],
    hypotheses: [],
    conclusion: leanToLatex(sig.conclusion, opts),
  };
  for (const b of sig.binders) {
    if (b.kind === "instance") continue;
    if (isHypothesis(b)) {
      for (const name of b.names.length ? b.names : [""])
        out.hypotheses.push({ name, latex: leanToLatex(b.type, opts) });
    } else {
      out.variables.push({
        names: b.names.map((n) => leanToLatex(n, opts)),
        type: leanToLatex(b.type, opts),
        isProp: b.type.trim() === "Prop",
      });
    }
  }
  return out;
}

export interface GoalLatex {
  caseName?: string;
  hyps: { names: string; type: string; isNew: boolean }[];
  target: string;
}

/**
 * A goal as LaTeX. With `previous`, hypotheses that are new or changed are
 * flagged and changed tokens of the target are marked (see LatexOptions).
 */
export function goalLatex(
  goal: Goal,
  stripNamespaces: readonly string[],
  previous?: Goal,
  mark?: (latex: string) => string,
): GoalLatex {
  const locals = new Set(goal.hyps.flatMap((h) => h.names));
  const prevTypes = new Map<string, string>();
  for (const h of previous?.hyps ?? [])
    for (const n of h.names) prevTypes.set(n, h.type);
  return {
    ...(goal.caseName ? { caseName: goal.caseName } : {}),
    hyps: goal.hyps.map((h) => ({
      names: namesLatex(h.names, locals),
      type: leanToLatex(h.type, { locals, stripNamespaces }),
      isNew: !!previous && h.names.some((n) => prevTypes.get(n) !== h.type),
    })),
    target: leanToLatex(goal.target, {
      locals,
      stripNamespaces,
      ...(previous && previous.target !== goal.target
        ? { highlight: changedTokens(previous.target, goal.target), mark }
        : {}),
    }),
  };
}
