/**
 * Light, deterministic scanning of Lean source text: which theorems it
 * declares (fully qualified, following `namespace … end`), and parsing the
 * answer to `#print axioms`. This is not a Lean parser; it only needs to name
 * the theorems so the runner can ask Lean which axioms each one uses.
 */

/** Strip `--` line comments and `/- … -/` block comments (nested), keep newlines. */
export function stripLeanComments(source: string): string {
  let out = "";
  let depth = 0;
  let i = 0;
  let inString = false;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (depth === 0 && inString) {
      out += c;
      if (c === "\\" && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (c === '"') inString = false;
      i += 1;
      continue;
    }
    if (c === "/" && next === "-") {
      depth += 1;
      i += 2;
      continue;
    }
    if (depth > 0) {
      if (c === "-" && next === "/") {
        depth -= 1;
        i += 2;
      } else {
        if (c === "\n") out += "\n";
        i += 1;
      }
      continue;
    }
    if (c === "-" && next === "-") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (c === '"') inString = true;
    out += c;
    i += 1;
  }
  return out;
}

const NAME = String.raw`[^\s:({\[⦃]+`;
const THEOREM_RE = new RegExp(
  String.raw`^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected|noncomputable|nonrec)\s+)*theorem\s+(${NAME})`,
);
const NAMESPACE_RE = /^namespace\s+(\S+)/;
const SECTION_RE = /^section(?:\s+(\S+))?\s*$/;
const END_RE = /^end(?:\s+(\S+))?\s*$/;

/**
 * Fully qualified names of the `theorem`s declared at the start of a line, in
 * source order. `namespace A.B` pushes two components; `end` pops whatever the
 * matching `namespace` or `section` pushed. `_root_.x` names are absolute.
 */
export function declaredTheorems(source: string): string[] {
  const stack: { kind: "namespace" | "section"; parts: number }[] = [];
  const prefix: string[] = [];
  const names: string[] = [];
  for (const raw of stripLeanComments(source).split("\n")) {
    const line = raw.trim();
    let m: RegExpExecArray | null;
    if ((m = NAMESPACE_RE.exec(line))) {
      const parts = m[1].split(".");
      prefix.push(...parts);
      stack.push({ kind: "namespace", parts: parts.length });
    } else if (SECTION_RE.test(line)) {
      stack.push({ kind: "section", parts: 0 });
    } else if (END_RE.test(line)) {
      const top = stack.pop();
      if (top) prefix.splice(prefix.length - top.parts, top.parts);
    } else if ((m = THEOREM_RE.exec(line))) {
      const name = m[1];
      names.push(
        name.startsWith("_root_.")
          ? name.slice("_root_.".length)
          : [...prefix, name].join("."),
      );
    }
  }
  return names;
}

/**
 * Parse Lean's reply to `#print axioms X`:
 *   'X' depends on axioms: [propext, Classical.choice, Quot.sound]
 *   'X' does not depend on any axioms
 * Returns null when the text is neither (e.g. an unknown constant error).
 */
export function parseAxiomsMessage(text: string): string[] | null {
  if (/does not depend on any axioms/.test(text)) return [];
  const m = /depends on axioms:\s*\[([^\]]*)\]/.exec(text);
  if (!m) return null;
  return m[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Lean's three standard axioms. Anything else (incl. `sorryAx`) is flagged. */
export const STANDARD_AXIOMS: readonly string[] = [
  "propext",
  "Classical.choice",
  "Quot.sound",
];

export function nonStandardAxioms(axioms: readonly string[]): string[] {
  return axioms.filter((a) => !STANDARD_AXIOMS.includes(a));
}
