"use client";

import dynamic from "next/dynamic";
import { AppNav } from "@/components/AppNav";
import { useRunnerProbe } from "./formalActions";

// CodeMirror and KaTeX measure the DOM: never run during static prerendering.
const MathProofStudio = dynamic(
  () => import("./MathProofStudio").then((m) => m.MathProofStudio),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-1 animate-pulse items-center justify-center text-sm text-slate-500">
        Opening the proof studio…
      </div>
    ),
  },
);

/** Client boundary for /formal-lab: header + Math Proof Studio. */
export function FormalLabWorkspace() {
  useRunnerProbe();
  return (
    <div className="dark flex h-dvh min-h-[600px] flex-col bg-slate-950 text-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-50">
              Data Stage
            </h1>
            <p className="text-sm text-slate-400">
              Formal Lab · Lean 4 proofs, typeset and checked
            </p>
          </div>
          <AppNav />
        </div>
        <p className="text-sm text-slate-400">Math Proof Studio</p>
      </header>
      <MathProofStudio />
    </div>
  );
}
