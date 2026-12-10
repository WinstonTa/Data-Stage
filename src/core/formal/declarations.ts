/**
 * Light, deterministic scanning of Lean source text. This is not a Lean
 * parser: it splits a file into top-level items (module docs, declarations,
 * `#eval`-style commands) with their line ranges, follows `namespace … end`
 * to qualify names, and parses the answer to `#print axioms`.
 *
 * Assumes ordinary Lean layout: one command per line start (indentation is
 * allowed), which holds for the bundled examples and typical user code.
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

export type DeclKeyword =
  | "theorem"
  | "lemma"
  | "def"
  | "abbrev"
  | "instance"
  | "example"
  | "structure"
  | "inductive"
  | "class"
  | "axiom"
  | "opaque";

export interface DocItem {
  kind: "doc";
  /** Markdown heading level of the first line ("# T" → 1), or null. */
  level: number | null;
  title: string | null;
  body: string;
  startLine: number;
  endLine: number;
}

export interface DeclItem {
  kind: "declaration";
  keyword: DeclKeyword;
  /** As written ("" for `example` / anonymous instances). */
  name: string;
  /** Qualified by the enclosing namespaces. */
  fullName: string;
  /** Text of the `/-- … -/` doc comment just above, if any. */
  doc?: string;
  /** The declaration's own lines (doc comment excluded). */
  text: string;
  startLine: number;
  endLine: number;
}

export interface CommandItem {
  kind: "command";
  /** "#eval", "#check", "#print", … */
  command: string;
  text: string;
  startLine: number;
  endLine: number;
}

export type OutlineItem = DocItem | DeclItem | CommandItem;

const NAME = String.raw`[^\s:({\[⦃]*`;
const DECL_RE = new RegExp(
  String.raw`^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected|noncomputable|partial|unsafe|nonrec)\s+)*` +
    String.raw`(theorem|lemma|def|abbrev|instance|example|structure|inductive|class|axiom|opaque)\b\s*(${NAME})`,
);
const COMMAND_RE = /^(#[a-z_]+)\b/;
const NAMESPACE_RE = /^namespace\s+(\S+)/;
const SECTION_RE = /^(?:noncomputable\s+)?section(?:\s+\S+)?\s*$/;
const END_RE = /^end(?:\s+\S+)?\s*$/;
const OTHER_BOUNDARY_RE =
  /^(?:open|variable|set_option|universe|attribute|deriving instance|import)\b/;

/** End line (1-based) of a block comment opening on `lines[start]`. */
function blockCommentEnd(lines: string[], start: number): number {
  let depth = 0;
  for (let l = start; l < lines.length; l++) {
    const line = lines[l];
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "/" && line[i + 1] === "-") {
        depth += 1;
        i += 1;
      } else if (line[i] === "-" && line[i + 1] === "/") {
        depth -= 1;
        i += 1;
        if (depth === 0) return l + 1;
      }
    }
  }
  return lines.length;
}

/** Inner text of a `/-! … -/` or `/-- … -/` comment, dedented. */
function commentBody(raw: string): string {
  const inner = raw
    .replace(/^\s*\/-[-!]?/, "")
    .replace(/-\/\s*$/, "")
    .split("\n");
  const indents = inner
    .filter((l, i) => i > 0 && l.trim())
    .map((l) => /^\s*/.exec(l)![0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return inner
    .map((l, i) => (i === 0 ? l.trim() : l.slice(cut)))
    .join("\n")
    .trim();
}

function docItem(raw: string, startLine: number, endLine: number): DocItem {
  const body = commentBody(raw);
  const m = /^(#{1,6})\s+(.*)$/m.exec(body.split("\n")[0] ?? "");
  if (!m)
    return { kind: "doc", level: null, title: null, body, startLine, endLine };
  return {
    kind: "doc",
    level: m[1].length,
    title: m[2].trim(),
    body: body.split("\n").slice(1).join("\n").trim(),
    startLine,
    endLine,
  };
}

/** Split Lean source into top-level items, in source order. */
export function outlineSource(source: string): OutlineItem[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const items: OutlineItem[] = [];
  const prefix: string[] = [];
  const scopes: number[] = []; // components pushed per namespace/section
  let open: { item: DeclItem | CommandItem; from: number } | null = null;
  let pendingDoc: string | undefined;

  const close = (before: number) => {
    if (!open) return;
    let end = before - 1;
    while (end > open.from && !lines[end - 1].trim()) end -= 1;
    open.item.endLine = end;
    open.item.text = lines.slice(open.from - 1, end).join("\n");
    items.push(open.item);
    open = null;
  };

  for (let l = 0; l < lines.length; l++) {
    const lineNo = l + 1;
    const trimmed = lines[l].trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("/-!") || trimmed.startsWith("/--")) {
      close(lineNo);
      const endLine = blockCommentEnd(lines, l);
      const raw = lines.slice(l, endLine).join("\n");
      if (trimmed.startsWith("/-!")) {
        items.push(docItem(raw, lineNo, endLine));
        pendingDoc = undefined;
      } else {
        pendingDoc = commentBody(raw);
      }
      l = endLine - 1;
      continue;
    }
    if (trimmed.startsWith("/-")) {
      // Plain block comment: skip it whole (it may sit inside a proof, so it
      // doesn't close the current item).
      l = blockCommentEnd(lines, l) - 1;
      continue;
    }

    let m: RegExpExecArray | null;
    if ((m = DECL_RE.exec(trimmed))) {
      close(lineNo);
      const keyword = m[1] as DeclKeyword;
      const name = m[2] ?? "";
      const fullName = name.startsWith("_root_.")
        ? name.slice(7)
        : [...prefix, name].filter(Boolean).join(".");
      open = {
        item: {
          kind: "declaration",
          keyword,
          name: name.startsWith("_root_.") ? name.slice(7) : name,
          fullName,
          ...(pendingDoc ? { doc: pendingDoc } : {}),
          text: "",
          startLine: lineNo,
          endLine: lineNo,
        },
        from: lineNo,
      };
      pendingDoc = undefined;
    } else if ((m = COMMAND_RE.exec(trimmed))) {
      close(lineNo);
      open = {
        item: {
          kind: "command",
          command: m[1],
          text: "",
          startLine: lineNo,
          endLine: lineNo,
        },
        from: lineNo,
      };
    } else if ((m = NAMESPACE_RE.exec(trimmed))) {
      close(lineNo);
      const parts = m[1].split(".");
      prefix.push(...parts);
      scopes.push(parts.length);
    } else if (SECTION_RE.test(trimmed)) {
      close(lineNo);
      scopes.push(0);
    } else if (END_RE.test(trimmed)) {
      close(lineNo);
      const n = scopes.pop() ?? 0;
      prefix.splice(prefix.length - n, n);
    } else if (OTHER_BOUNDARY_RE.test(trimmed) && lines[l] === trimmed) {
      close(lineNo);
    }
  }
  close(lines.length + 1);
  return items;
}

/** Namespaces opened anywhere in the file (for shortening displayed names). */
export function declaredNamespaces(source: string): string[] {
  const found = new Set<string>();
  for (const line of source.split("\n")) {
    const m = NAMESPACE_RE.exec(line.trim());
    if (m) found.add(m[1]);
  }
  return [...found].sort((a, b) => b.length - a.length);
}

/** Fully qualified names of the theorems declared, in source order. */
export function declaredTheorems(source: string): string[] {
  return outlineSource(source)
    .filter(
      (i): i is DeclItem =>
        i.kind === "declaration" &&
        (i.keyword === "theorem" || i.keyword === "lemma") &&
        i.name !== "",
    )
    .map((i) => i.fullName);
}

const IDENT_RE =
  /[\p{L}_][\p{L}\p{N}_'!?₀-₉]*(?:\.[\p{L}_][\p{L}\p{N}_'!?₀-₉]*)*/gu;

/**
 * Which of `candidates` (declarations) does `text` mention? Matches the
 * short name, the full name, or any dotted suffix of an identifier.
 */
export function referencedDeclarations(
  text: string,
  candidates: readonly DeclItem[],
): string[] {
  const idents = new Set<string>();
  for (const m of stripLeanComments(text).matchAll(IDENT_RE)) {
    const parts = m[0].split(".");
    for (let i = 0; i < parts.length; i++) idents.add(parts.slice(i).join("."));
  }
  return candidates
    .filter((c) => c.name && (idents.has(c.fullName) || idents.has(c.name)))
    .map((c) => c.fullName);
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
