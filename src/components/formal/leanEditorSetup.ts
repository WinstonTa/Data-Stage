/**
 * CodeMirror 6 setup for Lean 4: a lightweight stream highlighter, Unicode
 * abbreviation input (`\forall` → ∀), Lean diagnostics, and a dark theme in
 * the Formal Lab palette. No Lean parsing happens here; Lean checks the code.
 */
import {
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
  type StreamParser,
} from "@codemirror/language";
import { type Diagnostic, linter, lintGutter } from "@codemirror/lint";
import {
  type Extension,
  Prec,
  StateEffect,
  type Text,
} from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { abbreviationAt, endsAbbreviation } from "@/core/formal/abbreviations";
import type { LeanMessage, LeanPos } from "@/core/formal/types";

const KEYWORDS = new Set(
  `theorem lemma def abbrev example instance structure inductive class axiom
   opaque where with match fun by do let have show from if then else in at
   namespace section end open variable universe deriving termination_by
   decreasing_by partial private protected noncomputable mutual return for
   calc suffices obtain rcases intro intros exact apply refine rw rewrite simp
   simp_all omega decide induction cases case next constructor rfl unfold
   split exists use left right contradiction exfalso trivial assumption
   fun_induction generalizing specialize subst revert clear norm_num`.split(
    /\s+/,
  ),
);
const SORRY = new Set(["sorry", "admit"]);

interface LeanState {
  commentDepth: number;
}

const leanParser: StreamParser<LeanState> = {
  name: "lean4",
  startState: () => ({ commentDepth: 0 }),
  token(stream, state) {
    if (state.commentDepth > 0) {
      while (!stream.eol()) {
        if (stream.match("/-")) state.commentDepth += 1;
        else if (stream.match("-/")) {
          state.commentDepth -= 1;
          if (state.commentDepth === 0) break;
        } else stream.next();
      }
      return "comment";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("--")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match(/^\/-[-!]?/)) {
      state.commentDepth = 1;
      return "comment";
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return "string";
    if (stream.match(/^\d+(?:\.\d+)?/)) return "number";
    if (stream.match(/^#[a-z_]+/)) return "meta";
    if (stream.match(/^@\[[^\]]*\]/)) return "meta";
    const word = stream.match(/^[\p{L}_][\p{L}\p{N}_'!?₀-₉.]*/u);
    if (word && typeof word !== "boolean") {
      const w = word[0];
      if (SORRY.has(w)) return "invalid";
      if (KEYWORDS.has(w)) return "keyword";
      if (/^[A-Z]/.test(w)) return "typeName";
      return "variableName";
    }
    if (stream.match(/^[∀∃λ→↔∧∨¬≤≥≠∣∈∉⊢⟨⟩×∘·:=<>+\-*/%^|&]+/u))
      return "operator";
    stream.next();
    return null;
  },
};

const highlight = HighlightStyle.define([
  { tag: t.comment, color: "#64748b", fontStyle: "italic" },
  { tag: t.keyword, color: "#c4b5fd" },
  { tag: t.string, color: "#86efac" },
  { tag: t.number, color: "#fcd34d" },
  { tag: t.meta, color: "#67e8f9" },
  { tag: t.typeName, color: "#7dd3fc" },
  { tag: t.variableName, color: "#e2e8f0" },
  { tag: t.operator, color: "#f0abfc" },
  {
    tag: t.invalid,
    color: "#fecaca",
    backgroundColor: "rgba(248,113,113,0.18)",
  },
]);

const theme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#020617",
      color: "#e2e8f0",
      height: "100%",
      fontSize: "13.5px",
    },
    ".cm-scroller": {
      fontFamily:
        "'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, monospace",
      lineHeight: "1.6",
    },
    ".cm-content": { caretColor: "#67e8f9" },
    ".cm-gutters": {
      backgroundColor: "#020617",
      color: "#475569",
      border: "none",
      borderRight: "1px solid #1e293b",
    },
    ".cm-activeLine": { backgroundColor: "rgba(30,41,59,0.45)" },
    ".cm-activeLineGutter": { backgroundColor: "rgba(30,41,59,0.6)" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection":
      { backgroundColor: "rgba(56,189,248,0.25) !important" },
    ".cm-cursor": { borderLeftColor: "#67e8f9" },
    ".cm-tooltip": {
      backgroundColor: "#0f172a",
      border: "1px solid #334155",
      color: "#e2e8f0",
    },
    ".cm-diagnostic": { whiteSpace: "pre-wrap", fontFamily: "inherit" },
    ".cm-lean-step": { backgroundColor: "rgba(250,204,21,0.16)" },
  },
  { dark: true },
);

/** Expand `\name` when a terminating character is typed after it. */
const abbreviationInput = EditorView.inputHandler.of((view, from, to, text) => {
  if (text.length !== 1 || !endsAbbreviation(text) || from !== to) return false;
  const line = view.state.doc.lineAt(from);
  const hit = abbreviationAt(line.text.slice(0, from - line.from));
  if (!hit) return false;
  view.dispatch({
    changes: {
      from: line.from + hit.start,
      to: from,
      insert: hit.replacement + text,
    },
    selection: {
      anchor: line.from + hit.start + hit.replacement.length + text.length,
    },
    userEvent: "input.type",
  });
  return true;
});

/** Tab expands a pending abbreviation; otherwise falls through (to indent). */
const abbreviationTab = Prec.high(
  keymap.of([
    {
      key: "Tab",
      run(view) {
        const { from, to } = view.state.selection.main;
        if (from !== to) return false;
        const line = view.state.doc.lineAt(from);
        const hit = abbreviationAt(line.text.slice(0, from - line.from));
        if (!hit) return false;
        view.dispatch({
          changes: {
            from: line.from + hit.start,
            to: from,
            insert: hit.replacement,
          },
          selection: { anchor: line.from + hit.start + hit.replacement.length },
        });
        return true;
      },
    },
  ]),
);

/** Dispatch when a new Lean check arrives, so diagnostics are recomputed. */
export const leanCheckArrived = StateEffect.define<null>();

/** Lean position (1-based line, code-point column) → document offset. */
export function offsetOf(doc: Text, pos: LeanPos): number {
  const line = doc.line(Math.min(Math.max(pos.line, 1), doc.lines));
  const chars = Array.from(line.text);
  const units = chars.slice(0, pos.column).join("").length;
  return line.from + Math.min(units, line.length);
}

const SEVERITY: Record<LeanMessage["severity"], Diagnostic["severity"]> = {
  error: "error",
  warning: "warning",
  info: "info",
  trace: "hint",
};

/** Lean messages → CodeMirror diagnostics for `doc`. */
export function toDiagnostics(
  doc: Text,
  messages: LeanMessage[],
): Diagnostic[] {
  return messages.map((m) => {
    const from = offsetOf(doc, m.pos);
    const end = m.endPos ? offsetOf(doc, m.endPos) : from;
    return {
      from,
      to: Math.max(end, from),
      severity: SEVERITY[m.severity],
      message: m.data,
      source: "Lean 4",
    };
  });
}

/**
 * Editor extensions. `getMessages` returns the Lean messages for the text
 * currently in the editor (or none when the text has changed since the
 * check), so diagnostics never point at stale positions.
 */
export function leanExtensions(
  getMessages: (text: string) => LeanMessage[],
): Extension[] {
  return [
    StreamLanguage.define(leanParser),
    syntaxHighlighting(highlight),
    theme,
    // Before closeBrackets, so `\le(` expands too.
    Prec.highest(abbreviationInput),
    abbreviationTab,
    lintGutter(),
    linter(
      (view) =>
        toDiagnostics(view.state.doc, getMessages(view.state.doc.toString())),
      {
        delay: 150,
        needsRefresh: (update) =>
          update.transactions.some((tr) =>
            tr.effects.some((e) => e.is(leanCheckArrived)),
          ),
      },
    ),
    EditorView.lineWrapping,
  ];
}
