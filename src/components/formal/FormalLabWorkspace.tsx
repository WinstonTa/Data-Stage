"use client";

import dynamic from "next/dynamic";
import { AppNav } from "@/components/AppNav";
import type { FormalWorkspace } from "@/core/formal/types";
import { useRunnerProbe } from "./formalActions";

const loading = () => (
  <div className="flex flex-1 animate-pulse items-center justify-center text-sm text-slate-500">
    Opening the studio…
  </div>
);

// CodeMirror and KaTeX measure the DOM: never run during static prerendering.
const MathProofStudio = dynamic(
  () => import("./MathProofStudio").then((m) => m.MathProofStudio),
  { ssr: false, loading },
);
const CodeSpecPlayground = dynamic(
  () => import("./CodeSpecPlayground").then((m) => m.CodeSpecPlayground),
  { ssr: false, loading },
);

const STUDIO_TITLE: Record<FormalWorkspace, string> = {
  math: "Math Proof Studio · Lean 4 proofs, typeset and checked",
  code: "Code Spec Playground · implementations proved against their spec",
};

/**
 * Client boundary for /formal-lab (math) and /formal-lab/code. The studios
 * share one session store, so switching keeps each one's text and result.
 */
export function FormalLabWorkspace({ studio }: { studio: FormalWorkspace }) {
  useRunnerProbe();
  return (
    <div className="dark flex h-dvh min-h-[600px] flex-col bg-slate-950 text-slate-200 scheme-dark">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-slate-800 px-6 py-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Data Stage
          </h1>
          <p className="text-sm text-slate-400">
            Formal Lab · {STUDIO_TITLE[studio]}
          </p>
        </div>
        <AppNav />
      </header>
      {studio === "math" ? <MathProofStudio /> : <CodeSpecPlayground />}
    </div>
  );
}
