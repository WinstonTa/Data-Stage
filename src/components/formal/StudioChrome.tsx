"use client";

/** Toolbar, runner status and verdict bar shared by both Formal Lab studios. */
import {
  BadgeCheck,
  Loader2,
  Play,
  RotateCcw,
  ShieldX,
  Square,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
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
import {
  buildProofDocument,
  type ProofDocument,
} from "@/core/formal/proofDocument";
import type { FormalWorkspace } from "@/core/formal/types";
import { FORMAL_EXAMPLES, getFormalExample } from "@/data/formalExamples";
import { cn } from "@/lib/utils";
import { useFormalStore } from "@/stores/useFormalStore";
import {
  cancelCheck,
  probeRunner,
  selectExample,
  verifyWorkspace,
} from "./formalActions";

/** The document for the workspace's last check (null if none or unreadable). */
export function useCheckedDocument(
  workspace: FormalWorkspace,
): ProofDocument | null {
  const result = useFormalStore((s) => s[workspace].result);
  return useMemo(() => {
    if (!result) return null;
    try {
      return buildProofDocument(result.check);
    } catch (err) {
      console.error("Formal Lab: could not build the proof document", err);
      return null;
    }
  }, [result]);
}

/** True while the editor text is exactly what Lean last checked. */
export function useIsCurrent(workspace: FormalWorkspace): boolean {
  return useFormalStore(
    (s) =>
      !!s[workspace].result &&
      s[workspace].result!.check.source === s[workspace].source,
  );
}

/** Ctrl+Enter anywhere on the page (the editor handles it when focused). */
export function useVerifyShortcut(workspace: FormalWorkspace) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "Enter" &&
        (e.ctrlKey || e.metaKey) &&
        !e.defaultPrevented
      ) {
        e.preventDefault();
        void verifyWorkspace(workspace);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [workspace]);
}

export function RunnerStatus() {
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

/** Example picker, Verify/Cancel, Reset; `children` go on the right. */
export function StudioToolbar({
  workspace,
  pickerLabel,
  children,
}: {
  workspace: FormalWorkspace;
  pickerLabel: string;
  children?: ReactNode;
}) {
  const exampleId = useFormalStore((s) => s[workspace].exampleId);
  const status = useFormalStore((s) => s[workspace].status);
  const startedAt = useFormalStore((s) => s[workspace].startedAt);
  const edited = useFormalStore((s) => {
    const id = s[workspace].exampleId;
    const ex = id ? getFormalExample(id) : null;
    return !!ex && ex.source !== s[workspace].source;
  });
  const examples = FORMAL_EXAMPLES.filter((e) => e.workspace === workspace);

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-4 py-2">
      <Select
        value={exampleId ?? undefined}
        onValueChange={(id) => selectExample(workspace, id)}
      >
        <SelectTrigger
          aria-label={pickerLabel}
          className="w-64 border-slate-800 bg-slate-900/60"
        >
          <SelectValue placeholder="Choose an example" />
        </SelectTrigger>
        <SelectContent className="dark">
          {examples.map((e) => (
            <SelectItem key={e.id} value={e.id}>
              {e.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {status === "checking" ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => cancelCheck(workspace)}
        >
          <Loader2 className="animate-spin" />
          <Square className="size-3" />
          Cancel
        </Button>
      ) : (
        <Button
          size="sm"
          onClick={() => void verifyWorkspace(workspace)}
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
          onClick={() => selectExample(workspace, exampleId)}
        >
          <RotateCcw />
          Reset
        </Button>
      ) : null}
      {status === "checking" && startedAt ? (
        <CheckingLabel startedAt={startedAt} />
      ) : null}
      <div className="ml-auto flex items-center gap-1">
        {children}
        <RunnerStatus />
      </div>
    </div>
  );
}

export function VerdictBar({ workspace }: { workspace: FormalWorkspace }) {
  const ws = useFormalStore((s) => s[workspace]);
  const doc = useCheckedDocument(workspace);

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
  if (ws.result.check.source !== ws.source)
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
