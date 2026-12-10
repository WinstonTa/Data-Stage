/**
 * Parse what `#eval` prints (Lean's `Repr` output) into a value tree, and
 * recognise the shapes the Code Spec Playground can draw: step-count tables,
 * state transitions and state traces.
 */

export type LeanValue =
  | { kind: "num"; value: number; text: string }
  | { kind: "str"; value: string }
  | { kind: "list"; array: boolean; items: LeanValue[] }
  | { kind: "tuple"; items: LeanValue[] }
  | { kind: "struct"; fields: { name: string; value: LeanValue }[] }
  /** A constant or constructor application: `FormalLab.DocState.draft`, `some 3`. */
  | { kind: "ctor"; name: string; short: string; args: LeanValue[] };

type Tok =
  | { t: "num"; text: string }
  | { t: "str"; value: string }
  | { t: "ident"; text: string }
  | { t: "punct"; text: string };

const PUNCT = ["#[", ":=", "[", "]", "(", ")", "{", "}", ","];

function tokenize(text: string): Tok[] | null {
  const out: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ws = /^\s+/.exec(rest);
    if (ws) {
      i += ws[0].length;
      continue;
    }
    const p = PUNCT.find((x) => rest.startsWith(x));
    if (p) {
      out.push({ t: "punct", text: p });
      i += p.length;
      continue;
    }
    const num = /^-?\d+(?:\.\d+)?(?:e-?\d+)?/.exec(rest);
    if (num) {
      out.push({ t: "num", text: num[0] });
      i += num[0].length;
      continue;
    }
    if (rest[0] === '"') {
      const str = /^"((?:[^"\\]|\\.)*)"/.exec(rest);
      if (!str) return null;
      let value: string;
      try {
        value = JSON.parse(str[0]) as string;
      } catch {
        value = str[1];
      }
      out.push({ t: "str", value });
      i += str[0].length;
      continue;
    }
    const id = /^[\p{L}_][\p{L}\p{N}_.'!?]*/u.exec(rest);
    if (id) {
      out.push({ t: "ident", text: id[0].replace(/\.$/, "") });
      i += id[0].length;
      continue;
    }
    return null;
  }
  return out;
}

const shortName = (name: string) => name.slice(name.lastIndexOf(".") + 1);

/** Parse `#eval` output. Null if it isn't a plain value (e.g. an error). */
export function parseLeanValue(text: string): LeanValue | null {
  const toks = tokenize(text.trim());
  if (!toks || !toks.length) return null;
  let pos = 0;
  const peek = () => toks[pos];
  const isPunct = (s: string) => {
    const k = peek();
    return k?.t === "punct" && k.text === s;
  };
  const expect = (s: string) => {
    if (!isPunct(s)) throw new Error(`expected ${s}`);
    pos += 1;
  };
  const startsAtom = () => {
    const k = peek();
    return (
      !!k &&
      (k.t !== "punct" ||
        k.text === "[" ||
        k.text === "#[" ||
        k.text === "(" ||
        k.text === "{")
    );
  };

  const seq = (close: string): LeanValue[] => {
    const items: LeanValue[] = [];
    if (isPunct(close)) {
      pos += 1;
      return items;
    }
    for (;;) {
      items.push(value());
      if (isPunct(",")) pos += 1;
      else break;
    }
    expect(close);
    return items;
  };

  const atom = (): LeanValue => {
    const k = toks[pos++];
    if (!k) throw new Error("end of input");
    if (k.t === "num")
      return { kind: "num", value: Number(k.text), text: k.text };
    if (k.t === "str") return { kind: "str", value: k.value };
    if (k.t === "ident")
      return { kind: "ctor", name: k.text, short: shortName(k.text), args: [] };
    if (k.text === "[") return { kind: "list", array: false, items: seq("]") };
    if (k.text === "#[") return { kind: "list", array: true, items: seq("]") };
    if (k.text === "(") {
      const items = seq(")");
      return items.length === 1 ? items[0] : { kind: "tuple", items };
    }
    if (k.text === "{") {
      const fields: { name: string; value: LeanValue }[] = [];
      if (!isPunct("}")) {
        for (;;) {
          const name = toks[pos++];
          if (name?.t !== "ident") throw new Error("field name");
          expect(":=");
          fields.push({ name: name.text, value: value() });
          if (isPunct(",")) pos += 1;
          else break;
        }
      }
      expect("}");
      return { kind: "struct", fields };
    }
    throw new Error(`unexpected ${k.text}`);
  };

  const value = (): LeanValue => {
    const head = atom();
    if (head.kind !== "ctor") return head;
    while (startsAtom()) head.args.push(atom());
    return head;
  };

  try {
    const v = value();
    return pos === toks.length ? v : null;
  } catch {
    return null;
  }
}

/** Split `a, f (b, c), d` at top-level commas. */
export function splitTopLevel(text: string, sep = ","): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("([{⟨".includes(c)) depth += 1;
    else if (")]}⟩".includes(c)) depth -= 1;
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim());
}

export interface StepTable {
  xLabel: string;
  x: number[];
  series: { name: string; values: number[] }[];
}

/**
 * A list of number tuples whose first column grows: `[(10, 15, 9), …]`, as
 * printed by `sizes.map fun n => (n, specSteps …, fastSteps …)`. Column names
 * come from that tuple in the command when it can be read.
 */
export function stepTable(v: LeanValue, command = ""): StepTable | null {
  if (v.kind !== "list" || v.items.length < 2) return null;
  const rows: number[][] = [];
  for (const item of v.items) {
    if (item.kind !== "tuple" || item.items.some((c) => c.kind !== "num"))
      return null;
    rows.push(item.items.map((c) => (c.kind === "num" ? c.value : NaN)));
  }
  const width = rows[0].length;
  if (width < 2 || rows.some((r) => r.length !== width)) return null;
  for (let i = 1; i < rows.length; i++)
    if (!(rows[i][0] > rows[i - 1][0])) return null;

  let names = Array.from({ length: width }, (_, i) =>
    i === 0 ? "n" : `column ${i + 1}`,
  );
  const arrow = command.lastIndexOf("=>");
  const tuple = arrow >= 0 ? command.slice(arrow + 2).trim() : "";
  if (tuple.startsWith("(") && tuple.endsWith(")")) {
    const parts = splitTopLevel(tuple.slice(1, -1));
    if (parts.length === width)
      names = parts.map(
        (p, i) => /^[\p{L}_][\p{L}\p{N}_.']*/u.exec(p)?.[0] ?? names[i],
      );
  }
  return {
    xLabel: names[0],
    x: rows.map((r) => r[0]),
    series: names
      .slice(1)
      .map((name, j) => ({ name, values: rows.map((r) => r[j + 1]) })),
  };
}

const bareCtor = (v: LeanValue): v is Extract<LeanValue, { kind: "ctor" }> =>
  v.kind === "ctor" && v.args.length === 0;

const typeOf = (name: string) => name.slice(0, name.lastIndexOf("."));

export interface Transition {
  from: string;
  action: string;
  to: string;
}

/** `[(State.a, Action.x, State.b), …]`: a list of (from, action, to). */
export function transitionList(v: LeanValue): Transition[] | null {
  if (v.kind !== "list" || !v.items.length) return null;
  const out: Transition[] = [];
  for (const item of v.items) {
    if (item.kind !== "tuple" || item.items.length !== 3) return null;
    const [from, action, to] = item.items;
    if (!bareCtor(from) || !bareCtor(action) || !bareCtor(to)) return null;
    if (typeOf(from.name) !== typeOf(to.name)) return null;
    out.push({ from: from.short, action: action.short, to: to.short });
  }
  return out;
}

/** `[State.a, State.b, …]`: a run through states of one type. */
export function stateTrace(v: LeanValue): string[] | null {
  if (v.kind !== "list" || v.items.length < 2) return null;
  if (!v.items.every(bareCtor)) return null;
  const names = v.items.map((i) => (i.kind === "ctor" ? i.name : ""));
  const type = typeOf(names[0]);
  if (!type || names.some((n) => typeOf(n) !== type)) return null;
  return names.map(shortName);
}
