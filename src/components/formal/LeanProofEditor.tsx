"use client";

import { Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef } from "react";
import type { FormalWorkspace } from "@/core/formal/types";
import { useFormalStore } from "@/stores/useFormalStore";
import { verifyWorkspace } from "./formalActions";
import { leanCheckArrived, leanExtensions, offsetOf } from "./leanEditorSetup";

/**
 * Lean source editor. Diagnostics come from the last check and are shown
 * only while the text is exactly what Lean checked.
 */
export function LeanProofEditor({ workspace }: { workspace: FormalWorkspace }) {
  const source = useFormalStore((s) => s[workspace].source);
  const result = useFormalStore((s) => s[workspace].result);
  const reveal = useFormalStore((s) => s.reveal);
  const cm = useRef<ReactCodeMirrorRef>(null);
  const extensions = useMemo(
    () => [
      // Diagnostics only while the text is exactly what Lean checked.
      ...leanExtensions((text) => {
        const r = useFormalStore.getState()[workspace].result;
        return r?.check.source === text
          ? (r.check.response.messages ?? [])
          : [];
      }),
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
    [workspace],
  );

  // New check → refresh diagnostics.
  useEffect(() => {
    const view = cm.current?.view;
    view?.dispatch({ effects: leanCheckArrived.of(null) });
  }, [result]);

  // Clicking a proof step in the viewer selects its source.
  useEffect(() => {
    const view = cm.current?.view;
    if (!view || !reveal || reveal.workspace !== workspace) return;
    const doc = view.state.doc;
    const from = offsetOf(doc, reveal.range.start);
    const to = offsetOf(doc, reveal.range.end);
    view.dispatch({
      selection: { anchor: from, head: to },
      effects: EditorView.scrollIntoView(from, { y: "center" }),
    });
    view.focus();
  }, [reveal, workspace]);

  return (
    <CodeMirror
      ref={cm}
      value={source}
      onChange={(text) =>
        useFormalStore.getState().patch(workspace, { source: text })
      }
      extensions={extensions}
      theme="none"
      height="100%"
      className="h-full"
      aria-label="Lean source"
      basicSetup={{
        foldGutter: false,
        autocompletion: false,
        highlightActiveLine: true,
        highlightSelectionMatches: false,
        searchKeymap: true,
      }}
    />
  );
}
