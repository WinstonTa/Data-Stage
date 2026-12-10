"use client";

import { Prec } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef } from "react";
import { joinSpecImpl, splitSpecImpl } from "@/core/formal/codePlayground";
import type {
  FormalWorkspace,
  LeanMessage,
  LeanPos,
} from "@/core/formal/types";
import { useFormalStore } from "@/stores/useFormalStore";
import { verifyWorkspace } from "./formalActions";
import { leanCheckArrived, leanExtensions, offsetOf } from "./leanEditorSetup";

export type EditorPart = "spec" | "impl";

/** A part's text and how many source lines come before it. */
function partWindow(source: string, part: EditorPart | undefined) {
  const split = part ? splitSpecImpl(source) : null;
  if (!part || !split) return { text: source, offset: 0 };
  return part === "spec"
    ? { text: split.spec, offset: 0 }
    : { text: split.impl, offset: split.implStartLine - 1 };
}

const shift = (p: LeanPos, by: number): LeanPos => ({
  ...p,
  line: p.line - by,
});

/**
 * Lean source editor. Diagnostics come from the last check and are shown
 * only while the text is exactly what Lean checked. With `part`, it edits
 * only the specification or implementation half of the file (split at the
 * `/-! ## Implementation` heading); the store keeps the whole file.
 */
export function LeanProofEditor({
  workspace,
  part,
  label = "Lean source",
}: {
  workspace: FormalWorkspace;
  part?: EditorPart;
  label?: string;
}) {
  const source = useFormalStore((s) => s[workspace].source);
  const result = useFormalStore((s) => s[workspace].result);
  const reveal = useFormalStore((s) => s.reveal);
  const cm = useRef<ReactCodeMirrorRef>(null);
  const { text: value, offset } = useMemo(
    () => partWindow(source, part),
    [source, part],
  );

  const extensions = useMemo(
    () => [
      // Diagnostics only while the whole file is exactly what Lean checked.
      ...leanExtensions((): LeanMessage[] => {
        const ws = useFormalStore.getState()[workspace];
        if (!ws.result || ws.result.check.source !== ws.source) return [];
        const { text, offset } = partWindow(ws.source, part);
        const last = offset + text.split("\n").length;
        return (ws.result.check.response.messages ?? [])
          .filter((m) => m.pos.line > offset && m.pos.line <= last)
          .map((m) => ({
            ...m,
            pos: shift(m.pos, offset),
            ...(m.endPos ? { endPos: shift(m.endPos, offset) } : {}),
          }));
      }),
      // Number lines as in the whole file, so they match Lean's messages.
      lineNumbers({ formatNumber: (n) => String(n + offset) }),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              void verifyWorkspace(workspace);
              return true;
            },
          },
        ]),
      ),
    ],
    [workspace, part, offset],
  );

  // New check → refresh diagnostics.
  useEffect(() => {
    cm.current?.view?.dispatch({ effects: leanCheckArrived.of(null) });
  }, [result]);

  // Clicking a proof step selects its source (if it is in this part).
  useEffect(() => {
    const view = cm.current?.view;
    if (!view || !reveal || reveal.workspace !== workspace) return;
    const { text, offset } = partWindow(
      useFormalStore.getState()[workspace].source,
      part,
    );
    const { start, end } = reveal.range;
    if (start.line <= offset || start.line > offset + text.split("\n").length)
      return;
    const doc = view.state.doc;
    const from = offsetOf(doc, shift(start, offset));
    const to = offsetOf(doc, shift(end, offset));
    view.dispatch({
      selection: { anchor: from, head: to },
      effects: EditorView.scrollIntoView(from, { y: "center" }),
    });
    view.focus();
  }, [reveal, workspace, part]);

  const onChange = (text: string) => {
    const { patch } = useFormalStore.getState();
    const full = useFormalStore.getState()[workspace].source;
    const split = part ? splitSpecImpl(full) : null;
    const next =
      !part || !split
        ? text
        : part === "spec"
          ? joinSpecImpl(text, split.impl)
          : joinSpecImpl(split.spec, text);
    patch(workspace, { source: next });
  };

  return (
    <CodeMirror
      ref={cm}
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme="none"
      height="100%"
      className="h-full"
      aria-label={label}
      basicSetup={{
        lineNumbers: false,
        foldGutter: false,
        autocompletion: false,
        highlightActiveLine: true,
        highlightSelectionMatches: false,
        searchKeymap: true,
      }}
    />
  );
}
