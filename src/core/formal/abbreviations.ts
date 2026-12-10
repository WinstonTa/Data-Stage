/**
 * Unicode input for Lean, in the style of the Lean VS Code extension: type
 * `\forall` and it becomes `∀` as soon as the next character (space, bracket,
 * comma…) or Tab ends the abbreviation.
 */

export const ABBREVIATIONS: Readonly<Record<string, string>> = {
  // Logic
  forall: "∀",
  all: "∀",
  exists: "∃",
  ex: "∃",
  to: "→",
  r: "→",
  imp: "→",
  l: "←",
  leftarrow: "←",
  leftrightarrow: "↔",
  iff: "↔",
  lr: "↔",
  and: "∧",
  wedge: "∧",
  or: "∨",
  vee: "∨",
  not: "¬",
  neg: "¬",
  top: "⊤",
  bot: "⊥",
  vdash: "⊢",
  "|-": "⊢",
  // Relations
  le: "≤",
  ge: "≥",
  ne: "≠",
  "=n": "≠",
  equiv: "≡",
  "==": "≡",
  approx: "≈",
  mid: "∣",
  dvd: "∣",
  in: "∈",
  notin: "∉",
  sub: "⊆",
  subseteq: "⊆",
  ssub: "⊂",
  subset: "⊂",
  cup: "∪",
  cap: "∩",
  empty: "∅",
  emptyset: "∅",
  // Number systems
  N: "ℕ",
  Nat: "ℕ",
  Z: "ℤ",
  Int: "ℤ",
  Q: "ℚ",
  R: "ℝ",
  C: "ℂ",
  // Operators
  times: "×",
  x: "×",
  cdot: "·",
  ".": "·",
  circ: "∘",
  comp: "∘",
  o: "∘",
  sum: "∑",
  prod: "∏",
  inf: "∞",
  infty: "∞",
  sqrt: "√",
  "-1": "⁻¹",
  inv: "⁻¹",
  // Brackets
  "<": "⟨",
  ">": "⟩",
  langle: "⟨",
  rangle: "⟩",
  "{{": "⦃",
  "}}": "⦄",
  // Greek
  a: "α",
  alpha: "α",
  b: "β",
  beta: "β",
  g: "γ",
  gamma: "γ",
  d: "δ",
  delta: "δ",
  e: "ε",
  epsilon: "ε",
  lam: "λ",
  lambda: "λ",
  fun: "λ",
  mu: "μ",
  pi: "π",
  sigma: "σ",
  tau: "τ",
  phi: "φ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Sigma: "Σ",
  Pi: "Π",
  Omega: "Ω",
  // Subscripts
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
};

/**
 * If the text just before the cursor ends with `\name` and `name` is a known
 * abbreviation, return where it starts (in `before`) and its replacement.
 */
export function abbreviationAt(
  before: string,
): { start: number; replacement: string } | null {
  const m = /\\([^\s\\]+)$/.exec(before);
  if (!m) return null;
  const replacement = ABBREVIATIONS[m[1]];
  return replacement === undefined
    ? null
    : { start: before.length - m[0].length, replacement };
}

/**
 * Characters that end an abbreviation when typed right after it. Letters,
 * digits and the symbols used inside abbreviations (`\-1`, `\|-`, `\<`) keep
 * it open so longer names can still be typed.
 */
export function endsAbbreviation(ch: string): boolean {
  return /^[\s()[\]{},:;]$/.test(ch);
}
