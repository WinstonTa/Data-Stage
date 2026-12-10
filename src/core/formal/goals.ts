/**
 * Parse Lean's pretty-printed goals and `#check` signatures into structured
 * pieces. Lean wraps long expressions onto indented continuation lines; those
 * are joined back into one line, since the layout is done later by KaTeX.
 */

export interface Hypothesis {
  /** Several names share one type: "a b : Nat". */
  names: string[];
  type: string;
  /** `x : T := v` (a let-bound local). */
  value?: string;
}

export interface Goal {
  /** From the "case succ" line, if Lean tagged the goal. */
  caseName?: string;
  hyps: Hypothesis[];
  target: string;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Index of `sep` at bracket depth 0 (round, square, curly, angle), or -1. */
export function topLevelIndex(text: string, sep: string, from = 0): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if ("([{⟨⦃".includes(c)) depth += 1;
    else if (")]}⟩⦄".includes(c)) depth -= 1;
    else if (depth === 0 && text.startsWith(sep, i)) return i;
  }
  return -1;
}

/**
 * "case succ\nn : Nat\nih : P n\n⊢ P (n + 1)" →
 * { caseName: "succ", hyps: [{names:["n"],type:"Nat"}, …], target: "P (n + 1)" }
 */
export function parseGoal(text: string): Goal {
  // Join continuation lines (indented) onto the line they continue.
  const logical: string[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s/.test(line) && logical.length) {
      logical[logical.length - 1] += " " + line.trim();
    } else if (line.trim()) {
      logical.push(line);
    }
  }

  const goal: Goal = { hyps: [], target: "" };
  for (const line of logical) {
    if (line.startsWith("case ") && !goal.hyps.length && !goal.target) {
      goal.caseName = line.slice(5).trim();
    } else if (line.startsWith("⊢")) {
      goal.target = squash(line.slice(1));
    } else {
      const colon = topLevelIndex(line, " : ");
      if (colon < 0) {
        // Not a hypothesis line (shouldn't happen); keep it visible.
        goal.hyps.push({ names: [], type: squash(line) });
        continue;
      }
      const names = squash(line.slice(0, colon)).split(" ");
      let type = line.slice(colon + 3);
      let value: string | undefined;
      const assign = topLevelIndex(type, " := ");
      if (assign >= 0) {
        value = squash(type.slice(assign + 4));
        type = type.slice(0, assign);
      }
      goal.hyps.push({
        names,
        type: squash(type),
        ...(value ? { value } : {}),
      });
    }
  }
  return goal;
}

export type BinderKind = "explicit" | "implicit" | "strict" | "instance";

export interface Binder {
  names: string[];
  type: string;
  kind: BinderKind;
}

export interface Signature {
  binders: Binder[];
  conclusion: string;
}

const CLOSERS: Record<string, [string, BinderKind]> = {
  "(": [")", "explicit"],
  "{": ["}", "implicit"],
  "⦃": ["⦄", "strict"],
  "[": ["]", "instance"],
};

/**
 * Parse `#check` output: "Ns.name (n : Nat) {m : Nat} [inst : C] : type".
 * Returns null if it doesn't start with `name`.
 */
export function parseSignature(text: string, name: string): Signature | null {
  const s = squash(text);
  if (!s.startsWith(name)) return null;
  let i = name.length;
  const binders: Binder[] = [];
  for (;;) {
    while (s[i] === " ") i += 1;
    const open = s[i];
    const closer = CLOSERS[open];
    if (!closer) break;
    // Find the matching closer at depth 0.
    let depth = 0;
    let j = i;
    for (; j < s.length; j++) {
      if ("([{⟨⦃".includes(s[j])) depth += 1;
      else if (")]}⟩⦄".includes(s[j])) {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const inner = s.slice(i + 1, j);
    const colon = topLevelIndex(inner, " : ");
    if (colon < 0) {
      // Anonymous instance binder "[Decidable p]".
      binders.push({ names: [], type: inner.trim(), kind: closer[1] });
    } else {
      binders.push({
        names: inner.slice(0, colon).trim().split(" "),
        type: inner.slice(colon + 3).trim(),
        kind: closer[1],
      });
    }
    i = j + 1;
  }
  const rest = s.slice(i).trim();
  if (!rest.startsWith(":")) return null;
  return { binders, conclusion: rest.slice(1).trim() };
}
