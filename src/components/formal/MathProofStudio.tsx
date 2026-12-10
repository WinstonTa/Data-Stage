"use client";

import {
  BadgeCheck,
  Check,
  ClipboardCopy,
  Download,
  Loader2,
  Play,
  RotateCcw,
  ShieldX,
  Square,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { proofDocumentToLatex } from "@/core/formal/latexExport";
import { buildProofDocument } from "@/core/formal/proofDocument";
import type { FormalWorkspace } from "@/core/formal/types";
import { FORMAL_EXAMPLES, getFormalExample } from "@/data/formalExamples";
import { cn } from "@/lib/utils";
import { useFormalStore } from "@/stores/useFormalStore";
import { AcademicProofViewer } from "./AcademicProofViewer";
import {
  cancelCheck,
  probeRunner,
  selectExample,
  useExampleRecording,
  verifyWorkspace,
} from "./formalActions";
import { LeanProofEditor } from "./LeanProofEditor";

const WS: FormalWorkspace = "math";
const EXAMPLES = FORMAL_EXAMPLES.filter((e) => e.workspace === WS);

function RunnerStatus() {
  const runner = useFormalStore((s) => s.runner);
  const [dot, label, hint] =
    runner.status === "up"
      ? runner.imageMissing
        ? [
            "bg-amber-400",
            "Runner up, image missing",
            "Build the Lean image once: pnpm lean:image",
          ]
        : [
            "bg-emerald-400",
            `Lean ${runner.leanVersion ?? ""} runner`,
            "Checks run locally in a sandboxed Docker container.",
          ]
      : runner.status === "down"
        ? [
            "bg-slate-500",
            "Runner offline",
            "Start it with pnpm lean:serve (needs Docker). Bundled examples show their recorded Lean run.",
          ]
        : ["animate-pulse bg-slate-400", "Looking for runner…", ""];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => void probeRunner()}
          className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
        >
          <span className={cn("size-2 rounded-full", dot)} />
          {label}
        </button>
      </TooltipTrigger>
      {hint ? (
        <TooltipContent className="max-w-64">
          {hint} Click to check again.
        </TooltipContent>
      ) : null}
    </Tooltip>
  );
}

function CheckingLabel({ startedAt }: { startedAt: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      250,
    );
    return () => clearInterval(id);
  }, [startedAt]);
  return (
    <span className="text-xs text-slate-400">
      {seconds < 3
        ? "Checking with Lean…"
        : `Starting Lean… ${seconds} s (the first check after Docker idles can take ~10 s)`}
    </span>
  );
}

function VerdictBar() {
  const ws = useFormalStore((s) => s[WS]);
  const doc = useMemo(() => {
    try {
      return ws.result ? buildProofDocument(ws.result.check) : null;
    } catch {
      return null;
    }
  }, [ws.result]);

  if (ws.error) {
    const offline = ws.error.kind === "unavailable";
    return (
      <div
        role="alert"
        className="flex items-start gap-2 border-b border-rose-900/60 bg-rose-950/40 px-4 py-2 text-sm text-rose-200"
      >
        <ShieldX className="mt-0.5 size-4 shrink-0" />
        <span>
          {offline
            ? "Can't reach the local Lean runner. Start it with "
            : `${ws.error.message} `}
          {offline ? (
            <code className="rounded bg-rose-900/50 px-1">pnpm lean:serve</code>
          ) : null}
          {offline && doc && ws.result?.check.source === ws.source
            ? ". Showing the recorded run."
            : offline
              ? ". Nothing here is verified until it runs."
              : null}
        </span>
      </div>
    );
  }
  if (!ws.result || !doc) return null;
  const stale = ws.result.check.source !== ws.source;
  if (stale)
    return (
      <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-900/70 px-4 py-2 text-sm text-slate-300">
        <span className="size-2 rounded-full bg-slate-500" />
        Not verified: edited since the last check. Press{" "}
        <kbd className="rounded border border-slate-700 px-1 text-xs">
          Ctrl+Enter
        </kbd>{" "}
        to check with Lean.
      </div>
    );
  const { verdict } = doc;
  const origin =
    ws.result.origin === "recording"
      ? "recorded Lean run"
      : `live check · ${(ws.result.check.elapsedMs / 1000).toFixed(1)} s`;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm",
        verdict.verified
          ? "border-emerald-900/60 bg-emerald-950/40 text-emerald-200"
          : "border-rose-900/60 bg-rose-950/40 text-rose-200",
      )}
    >
      {verdict.verified ? (
        <BadgeCheck className="size-5 text-emerald-300" />
      ) : (
        <ShieldX className="size-5 text-rose-300" />
      )}
      <span className="font-medium">{verdict.headline}</span>
      <span className="text-xs opacity-70">{origin}</span>
    </div>
  );
}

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
  const status = useFormalStore((s) => s[WS].status);
  const startedAt = useFormalStore((s) => s[WS].startedAt);
  const edited = useFormalStore((s) => {
    const ex = s[WS].exampleId ? getFormalExample(s[WS].exampleId) : null;
    return !!ex && ex.source !== s[WS].source;
  });
  useExampleRecording(WS);

  // Ctrl+Enter anywhere on the page (the editor handles it when focused).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "Enter" &&
        (e.ctrlKey || e.metaKey) &&
        !e.defaultPrevented
      ) {
        e.preventDefault();
        void verifyWorkspace(WS);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const example = exampleId ? getFormalExample(exampleId) : undefined;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-4 py-2">
        <Select
          value={exampleId ?? undefined}
          onValueChange={(id) => selectExample(WS, id)}
        >
          <SelectTrigger
            aria-label="Example theorem"
            className="w-64 border-slate-800 bg-slate-900/60"
          >
            <SelectValue placeholder="Choose an example" />
          </SelectTrigger>
          <SelectContent className="dark">
            {EXAMPLES.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {status === "checking" ? (
          <Button size="sm" variant="secondary" onClick={() => cancelCheck(WS)}>
            <Loader2 className="animate-spin" />
            <Square className="size-3" />
            Cancel
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => void verifyWorkspace(WS)}
            className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"
          >
            <Play />
            Verify
            <kbd className="ml-1 rounded bg-slate-950/20 px-1 text-[10px]">
              Ctrl+Enter
            </kbd>
          </Button>
        )}
        {edited && exampleId ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => selectExample(WS, exampleId)}
          >
            <RotateCcw />
            Reset
          </Button>
        ) : null}
        {status === "checking" && startedAt ? (
          <CheckingLabel startedAt={startedAt} />
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          <LatexButtons />
          <RunnerStatus />
        </div>
      </div>
      <VerdictBar />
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
