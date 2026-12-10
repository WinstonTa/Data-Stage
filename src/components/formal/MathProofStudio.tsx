"use client";

import { Check, ClipboardCopy, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { proofDocumentToLatex } from "@/core/formal/latexExport";
import { buildProofDocument } from "@/core/formal/proofDocument";
import type { FormalWorkspace } from "@/core/formal/types";
import { getFormalExample } from "@/data/formalExamples";
import { useFormalStore } from "@/stores/useFormalStore";
import { AcademicProofViewer } from "./AcademicProofViewer";
import { useExampleRecording } from "./formalActions";
import { LeanProofEditor } from "./LeanProofEditor";
import { StudioToolbar, useVerifyShortcut, VerdictBar } from "./StudioChrome";

const WS: FormalWorkspace = "math";

function LatexButtons() {
  const result = useFormalStore((s) => s[WS].result);
  const source = useFormalStore((s) => s[WS].source);
  const exampleId = useFormalStore((s) => s[WS].exampleId);
  const [copied, setCopied] = useState<"idle" | "ok" | "failed">("idle");
  const current = result && result.check.source === source ? result : null;

  const latex = () => {
    if (!current) return null;
    try {
      return proofDocumentToLatex(buildProofDocument(current.check));
    } catch {
      return null;
    }
  };
  const copy = async () => {
    const tex = latex();
    if (!tex) return;
    try {
      await navigator.clipboard.writeText(tex);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied("idle"), 1500);
  };
  const download = () => {
    const tex = latex();
    if (!tex) return;
    const url = URL.createObjectURL(
      new Blob([tex], { type: "application/x-tex" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exampleId ?? "proof"}.tex`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const title = current ? undefined : "Check the current text with Lean first";
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => void copy()}
        disabled={!current}
        title={title}
      >
        {copied === "ok" ? <Check /> : <ClipboardCopy />}
        {copied === "ok"
          ? "Copied"
          : copied === "failed"
            ? "Copy failed"
            : "Copy LaTeX"}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={download}
        disabled={!current}
        title={title}
      >
        <Download />
        .tex
      </Button>
    </>
  );
}

/** Workspace A: Lean editor on the left, typeset proof on the right. */
export function MathProofStudio() {
  const exampleId = useFormalStore((s) => s[WS].exampleId);
  useExampleRecording(WS);
  useVerifyShortcut(WS);

  const example = exampleId ? getFormalExample(exampleId) : undefined;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <StudioToolbar workspace={WS} pickerLabel="Example theorem">
        <LatexButtons />
      </StudioToolbar>
      <VerdictBar workspace={WS} />
      <div className="grid min-h-0 flex-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
        <section
          aria-label="Lean editor"
          className="flex min-h-0 flex-col border-b border-slate-800 lg:border-r lg:border-b-0"
        >
          <p className="border-b border-slate-800/70 px-4 py-1.5 text-xs text-slate-500">
            {example?.summary ?? "Lean 4 source"} · type{" "}
            <code className="text-slate-400">\forall</code>,{" "}
            <code className="text-slate-400">\le</code>,{" "}
            <code className="text-slate-400">\N</code> for ∀ ≤ ℕ
          </p>
          <div className="min-h-0 flex-1">
            <LeanProofEditor workspace={WS} />
          </div>
        </section>
        <section
          aria-label="Typeset proof"
          className="min-h-0 overflow-y-auto bg-slate-900/40 p-4 sm:p-6"
        >
          <AcademicProofViewer workspace={WS} />
        </section>
      </div>
    </div>
  );
}
