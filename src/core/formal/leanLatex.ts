/**
 * Deterministic Lean-expression → LaTeX translation for KaTeX.
 *
 * Works on Lean's pretty-printed output (goals, hypotheses, signatures), token
 * by token, with a few structural rewrites: `a ^ b` → a^{b}, `(· ≤ ·)` for
 * the two-argument lambdas Lean prints as `fun x1 x2 => x1 ≤ x2`, upright
 * names for constants and italic for local variables. Best-effort by design:
 * anything unknown passes through escaped, so output always typesets.
 */

export type TokenKind =
  "ident" | "field" | "num" | "str" | "mvar" | "op" | "open" | "close";

export interface Token {
  kind: TokenKind;
  text: string;
  /** Whitespace before this token in the source expression. */
  spaceBefore: boolean;
}

const IDENT_PART = String.raw`[\p{L}_][\p{L}\p{N}_'!?₀-₉✝]*`;
const RULES: [TokenKind | "space", RegExp][] = [
  ["space", /^\s+/],
  ["str", /^"(?:[^"\\]|\\.)*"/],
  ["num", /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/],
  ["mvar", /^\?(?:_|[\p{L}_][\p{L}\p{N}_.']*)/u],
  ["ident", new RegExp(`^${IDENT_PART}(?:\\.${IDENT_PART})*`, "u")],
  ["field", new RegExp(`^\\.(?:${IDENT_PART}|\\d+)`, "u")],
  ["open", /^(?:#\[|[([{⟨⦃])/],
  ["close", /^[)\]}⟩⦄]/],
  [
    "op",
    /^(?:<;>|<\$>|>>=|<->|<\|>|:=|=>|->|\+\+|::|<=|>=|!=|==|&&|\|\||\^\^|⁻¹|[^\s\p{L}\p{N}_([{⟨⦃)\]}⟩⦄"])/u,
  ],
];

export function tokenizeLean(expr: string): Token[] {
  const tokens: Token[] = [];
  let rest = expr;
  let space = false;
  while (rest.length) {
    let matched = false;
    for (const [kind, re] of RULES) {
      const m = re.exec(rest);
      if (!m) continue;
      matched = true;
      rest = rest.slice(m[0].length);
      if (kind === "space") {
        space = true;
      } else {
        // `.foo` right after an atom is a field access; otherwise it is
        // Lean's leading-dot constructor shorthand, i.e. a name.
        const prev = tokens[tokens.length - 1];
        const k =
          kind === "field" && !(prev && !space && isAtomEnd(prev))
            ? "ident"
            : kind;
        tokens.push({ kind: k, text: m[0], spaceBefore: space });
        space = false;
      }
      break;
    }
    if (!matched) {
      tokens.push({ kind: "op", text: rest[0], spaceBefore: space });
      rest = rest.slice(1);
      space = false;
    }
  }
  return tokens;
}

function isAtomEnd(t: Token): boolean {
  return (
    t.kind === "ident" ||
    t.kind === "field" ||
    t.kind === "num" ||
    t.kind === "str" ||
    t.kind === "mvar" ||
    t.kind === "close"
  );
}

function isAtomStart(t: Token): boolean {
  return (
    t.kind === "ident" ||
    t.kind === "num" ||
    t.kind === "str" ||
    t.kind === "mvar" ||
    t.kind === "open"
  );
}

const OPS: Record<string, string> = {
  "→": "\\to",
  "->": "\\to",
  "↔": "\\leftrightarrow",
  "<->": "\\leftrightarrow",
  "∧": "\\land",
  "∨": "\\lor",
  "¬": "\\neg ",
  "≤": "\\le",
  "<=": "\\le",
  "≥": "\\ge",
  ">=": "\\ge",
  "≠": "\\ne",
  "!=": "\\ne",
  "∣": "\\mid",
  "∈": "\\in",
  "∉": "\\notin",
  "⊆": "\\subseteq",
  "⊂": "\\subset",
  "∪": "\\cup",
  "∩": "\\cap",
  "∅": "\\emptyset",
  "*": "\\cdot",
  "·": "\\cdot",
  "•": "\\bullet",
  "×": "\\times",
  "∘": "\\circ",
  "%": "\\bmod",
  "++": "\\mathbin{+\\!\\!+}",
  "::": "\\mathbin{::}",
  "=>": "\\mapsto",
  ":=": "\\coloneqq",
  "==": "\\mathbin{==}",
  "&&": "\\mathbin{\\&\\&}",
  "||": "\\mathbin{\\|}",
  "^^": "\\mathbin{\\veebar}",
  "≡": "\\equiv",
  "∑": "\\sum",
  "∏": "\\prod",
  "⊢": "\\vdash",
  "∀": "\\forall",
  "∃": "\\exists",
  "|": "\\mid",
  "<": "<",
  ">": ">",
  "=": "=",
  "+": "+",
  "-": "-",
  "/": "/",
  ":": "\\mathpunct{:}",
  ",": ",",
  "\\": "\\setminus",
  "&": "\\&",
  "#": "\\#",
  $: "\\$",
  "~": "\\sim",
  "^": "\\hat{}",
  "⁻¹": "^{-1}",
  "<;>": "\\mathbin{<\\!;\\!>}",
  "<$>": "\\mathbin{<\\!\\$\\!>}",
  ">>=": "\\mathbin{>\\!\\!>\\!=}",
  "<|>": "\\mathbin{<\\!|\\!>}",
};

const DROP = new Set(["↑", "@", "$"]);

const BRACKETS: Record<string, string> = {
  "(": "(",
  ")": ")",
  "[": "[",
  "]": "]",
  "#[": "\\#[",
  "{": "\\{",
  "}": "\\}",
  "⟨": "\\langle ",
  "⟩": "\\rangle ",
  "⦃": "\\{\\!\\{",
  "⦄": "\\}\\!\\}",
};

const TYPES: Record<string, string> = {
  Nat: "\\mathbb{N}",
  ℕ: "\\mathbb{N}",
  Int: "\\mathbb{Z}",
  ℤ: "\\mathbb{Z}",
  Rat: "\\mathbb{Q}",
  ℚ: "\\mathbb{Q}",
  Real: "\\mathbb{R}",
  ℝ: "\\mathbb{R}",
  Complex: "\\mathbb{C}",
  ℂ: "\\mathbb{C}",
  Prop: "\\mathrm{Prop}",
  Bool: "\\mathrm{Bool}",
  Type: "\\mathrm{Type}",
  Sort: "\\mathrm{Sort}",
  True: "\\mathrm{True}",
  False: "\\mathrm{False}",
};

const KEYWORDS = new Set([
  "if",
  "then",
  "else",
  "let",
  "have",
  "in",
  "match",
  "with",
  "do",
  "return",
  "show",
  "from",
  "at",
]);

const GREEK: Record<string, string> = {
  α: "\\alpha",
  β: "\\beta",
  γ: "\\gamma",
  δ: "\\delta",
  ε: "\\varepsilon",
  ζ: "\\zeta",
  η: "\\eta",
  θ: "\\theta",
  ι: "\\iota",
  κ: "\\kappa",
  μ: "\\mu",
  ν: "\\nu",
  ξ: "\\xi",
  π: "\\pi",
  ρ: "\\rho",
  σ: "\\sigma",
  τ: "\\tau",
  φ: "\\varphi",
  χ: "\\chi",
  ψ: "\\psi",
  ω: "\\omega",
  Γ: "\\Gamma",
  Δ: "\\Delta",
  Θ: "\\Theta",
  Λ: "\\Lambda",
  Π: "\\Pi",
  Σ: "\\Sigma",
  Φ: "\\Phi",
  Ψ: "\\Psi",
  Ω: "\\Omega",
};

const SUBSCRIPT_DIGITS = "₀₁₂₃₄₅₆₇₈₉";

function escapeText(s: string): string {
  return s.replace(/[\\{}#$%&_^~]/g, (c) =>
    c === "\\"
      ? "\\textbackslash{}"
      : c === "^"
        ? "\\textasciicircum{}"
        : c === "~"
          ? "\\textasciitilde{}"
          : `\\${c}`,
  );
}

/** Escape a name for use inside \operatorname{} / \mathit{}. */
function escapeName(s: string): string {
  return s
    .replace(/[\\{}#$%&^~]/g, (c) => `\\${c}`)
    .replace(/_/g, "\\_")
    .replace(/[^\x20-\x7e]/g, (c) => GREEK[c] ?? c);
}

/** A variable-like name: "x", "h'", "x1", "h₂", "α", "n✝". */
function splitVariable(
  name: string,
): { base: string; sub: string; primes: string; dagger: boolean } | null {
  const m = /^([\p{L}])(\d+|[₀-₉]+)?('*)(✝\d*)?$/u.exec(name);
  if (!m) return null;
  const sub = (m[2] ?? "").replace(/[₀-₉]/g, (d) =>
    String(SUBSCRIPT_DIGITS.indexOf(d)),
  );
  return { base: m[1], sub, primes: m[3] ?? "", dagger: !!m[4] };
}

export interface LatexOptions {
  /** Local names (hypotheses, bound variables): set in italic. */
  locals?: ReadonlySet<string>;
  /** Namespace prefixes to drop from names ("FormalLab"). */
  stripNamespaces?: readonly string[];
  /** Indices (into tokenizeLean output) of tokens to mark as changed. */
  highlight?: ReadonlySet<number>;
  /** How to mark a changed token. Default: \htmlClass{fl-changed}{…}. */
  mark?: (latex: string) => string;
}

const defaultMark = (latex: string) => `\\htmlClass{fl-changed}{${latex}}`;

function stripNs(name: string, namespaces: readonly string[]): string {
  for (const ns of namespaces) {
    if (name.startsWith(ns + ".")) return name.slice(ns.length + 1);
  }
  return name;
}

function identLatex(
  raw: string,
  opts: LatexOptions,
  locals: Set<string>,
): string {
  const name = stripNs(raw, opts.stripNamespaces ?? []);
  if (TYPES[name]) return TYPES[name];
  if (KEYWORDS.has(name)) return `\\;\\mathbf{${name}}\\;`;
  // `fun x => e` reads as x ↦ e; the arrow carries the meaning.
  if (name === "fun" || name === "λ") return "";

  const v = splitVariable(name);
  if (v) {
    const base = GREEK[v.base] ?? v.base;
    return (
      base +
      (v.sub ? `_{${v.sub}}` : "") +
      v.primes +
      (v.dagger ? "^{\\dagger}" : "")
    );
  }
  const parts = name.split(".");
  if (parts.length > 1 && locals.has(parts[0])) {
    // `txs.toList`: a local with a field access.
    return (
      identLatex(parts[0], opts, locals) +
      parts
        .slice(1)
        .map((p) => `.\\operatorname{${escapeName(p)}}`)
        .join("")
    );
  }
  const dagger = name.endsWith("✝") ? "^{\\dagger}" : "";
  const clean = name.replace(/✝\d*$/, "");
  return locals.has(name)
    ? `\\mathit{${escapeName(clean)}}${dagger}`
    : `\\operatorname{${escapeName(clean)}}${dagger}`;
}

function tokenLatex(t: Token, opts: LatexOptions, locals: Set<string>): string {
  switch (t.kind) {
    case "ident":
      return identLatex(t.text, opts, locals);
    case "field":
      return /^\.\d+$/.test(t.text)
        ? t.text
        : `.\\operatorname{${escapeName(t.text.slice(1))}}`;
    case "num":
      return t.text;
    case "str":
      return `\\text{${escapeText(t.text)}}`;
    case "mvar":
      return t.text === "?_"
        ? "?\\_"
        : `?\\mathit{${escapeName(t.text.slice(1))}}`;
    case "open":
    case "close":
      return BRACKETS[t.text] ?? escapeText(t.text);
    case "op":
      if (DROP.has(t.text)) return "";
      return OPS[t.text] ?? escapeName(t.text);
  }
}

/** Index of the bracket closing tokens[i] (an "open"), or tokens.length - 1. */
function matching(tokens: Token[], i: number): number {
  let depth = 0;
  for (let j = i; j < tokens.length; j++) {
    if (tokens[j].kind === "open") depth += 1;
    else if (tokens[j].kind === "close" && --depth === 0) return j;
  }
  return tokens.length - 1;
}

/** Names bound by ∀ / ∃ / fun binders, so they render as locals. */
function boundNames(tokens: Token[]): Set<string> {
  const names = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const binder =
      t.text === "∀" ||
      t.text === "∃" ||
      t.text === "∃!" ||
      t.text === "fun" ||
      t.text === "λ";
    if (!binder) continue;
    for (let j = i + 1; j < tokens.length; j++) {
      const u = tokens[j];
      if (u.text === "," || u.text === "=>" || u.text === ":") break;
      if (u.kind === "ident") names.add(u.text);
    }
  }
  return names;
}

/**
 * `fun x1 x2 => x1 R x2` (how Lean prints `(· R ·)`) → `· R ·`.
 * Returns the replacement tokens and how many input tokens they replace.
 */
function sectionLambda(
  tokens: Token[],
  i: number,
): { replace: Token[]; length: number } | null {
  const [f, a, b, arrow, a2, op, b2] = tokens.slice(i, i + 7);
  if (
    f?.text !== "fun" ||
    a?.kind !== "ident" ||
    b?.kind !== "ident" ||
    arrow?.text !== "=>" ||
    a2?.text !== a.text ||
    op?.kind !== "op" ||
    b2?.text !== b.text
  )
    return null;
  const after = tokens[i + 7];
  if (after && after.kind !== "close") return null;
  const dot = (spaceBefore: boolean): Token => ({
    kind: "op",
    text: "·",
    spaceBefore,
  });
  return {
    replace: [dot(f.spaceBefore), { ...op, spaceBefore: true }, dot(true)],
    length: 7,
  };
}

function render(
  tokens: Token[],
  indices: number[],
  opts: LatexOptions,
  locals: Set<string>,
): string {
  const mark = opts.mark ?? defaultMark;
  const out: string[] = [];
  let prev: Token | null = null;
  let prevLatex = "";
  let binderOpen = false;

  for (let i = 0; i < tokens.length; i++) {
    const lambda = sectionLambda(tokens, i);
    if (lambda) {
      const hl = indices
        .slice(i, i + lambda.length)
        .some((k) => opts.highlight?.has(k));
      const inner = render(
        lambda.replace,
        lambda.replace.map(() => -1),
        { ...opts, highlight: undefined },
        locals,
      );
      out.push(hl ? mark(inner) : inner);
      prev = tokens[i + lambda.length - 1];
      prevLatex = inner;
      i += lambda.length - 1;
      continue;
    }

    const t = tokens[i];
    if (t.text === "∀" || t.text === "∃" || t.text === "∃!") binderOpen = true;

    // `x ^ e`: brace the exponent (one atom or a bracketed group).
    if (t.text === "^" && i + 1 < tokens.length) {
      const startTok = tokens[i + 1];
      let end = i + 1;
      if (startTok.kind === "open") end = matching(tokens, i + 1);
      let from = i + 1;
      let to = end;
      if (startTok.text === "(" && tokens[end]?.text === ")") {
        from += 1;
        to -= 1;
      }
      const inner = render(
        tokens.slice(from, to + 1),
        indices.slice(from, to + 1),
        opts,
        locals,
      );
      out.push(`^{${inner}}`);
      prev = tokens[end];
      prevLatex = "}";
      i = end;
      continue;
    }

    let latex = tokenLatex(t, opts, locals);
    if (t.text === "," && binderOpen) {
      latex = ",\\ ";
      binderOpen = false;
    } else if (t.text === ",") {
      latex = ",\\,";
    }
    // Function application: thin space between juxtaposed atoms, except
    // after an upright name (\operatorname already spaces its argument),
    // unless the argument is highlighted: KaTeX drops that space before an
    // \htmlClass wrapper.
    if (
      prev &&
      prevLatex &&
      t.spaceBefore &&
      isAtomEnd(prev) &&
      isAtomStart(t) &&
      ((!prevLatex.startsWith("\\operatorname") &&
        !prevLatex.startsWith("\\mathbb")) ||
        opts.highlight?.has(indices[i]))
    ) {
      out.push("\\,");
    }
    if (latex && opts.highlight?.has(indices[i])) latex = mark(latex);
    out.push(latex);
    prev = t;
    prevLatex = latex;
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

/** Translate one Lean expression to LaTeX (math mode, no delimiters). */
export function leanToLatex(expr: string, opts: LatexOptions = {}): string {
  const tokens = tokenizeLean(expr);
  const locals = new Set([...(opts.locals ?? []), ...boundNames(tokens)]);
  return render(
    tokens,
    tokens.map((_, i) => i),
    opts,
    locals,
  );
}

/**
 * Indices of the tokens of `after` that are new relative to `before`
 * (longest common subsequence on token text). Used to highlight what a
 * tactic changed in the goal.
 */
export function changedTokens(before: string, after: string): Set<number> {
  const a = tokenizeLean(before).map((t) => t.text);
  const b = tokenizeLean(after).map((t) => t.text);
  const n = a.length;
  const m = b.length;
  // dp[i][j] = LCS length of a[i:], b[j:]
  const dp: Uint16Array[] = Array.from(
    { length: n + 1 },
    () => new Uint16Array(m + 1),
  );
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const kept = new Set<number>();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] === b[j]) {
      kept.add(j);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  const changed = new Set<number>();
  for (let j = 0; j < m; j++) if (!kept.has(j)) changed.add(j);
  return changed;
}
