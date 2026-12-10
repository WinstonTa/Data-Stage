"use client";

import { Code2, Sigma } from "lucide-react";
import dynamic from "next/dynamic";
import { AppNav } from "@/components/AppNav";
import type { FormalWorkspace } from "@/core/formal/types";
import { cn } from "@/lib/utils";
import { useFormalStore } from "@/stores/useFormalStore";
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

const TABS: { id: FormalWorkspace; label: string; icon: typeof Sigma }[] = [
  { id: "math", label: "Math Proof Studio", icon: Sigma },
  { id: "code", label: "Code Spec Playground", icon: Code2 },
];

/** Client boundary for /formal-lab: header, workspace tabs, active studio. */
export function FormalLabWorkspace() {
  useRunnerProbe();
  const tab = useFormalStore((s) => s.tab);
  const setTab = useFormalStore((s) => s.setTab);
  return (
    <div className="dark flex h-dvh min-h-[600px] flex-col bg-slate-950 text-slate-200 scheme-dark">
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
        <div
          role="tablist"
          aria-label="Formal Lab workspace"
          className="inline-flex rounded-lg bg-slate-900 p-1 text-sm"
        >
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors",
                tab === id
                  ? "bg-slate-700 text-slate-50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200",
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </header>
      {tab === "math" ? <MathProofStudio /> : <CodeSpecPlayground />}
    </div>
  );
}
