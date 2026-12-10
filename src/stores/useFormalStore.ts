"use client";

/**
 * Formal Lab, session-only (like City 3D and Code terrain): per workspace the
 * editor text, the selected example and the last Lean check; plus the local
 * runner's status and a request to reveal a source range in the editor.
 */
import { create } from "zustand";
import type { SourceRange } from "@/core/formal/proofSteps";
import type { FormalWorkspace, LeanCheck } from "@/core/formal/types";
import { FORMAL_EXAMPLES } from "@/data/formalExamples";

export type CheckOrigin = "recording" | "runner";

export interface CheckResult {
  check: LeanCheck;
  origin: CheckOrigin;
  /** Date.now() when it arrived. */
  at: number;
}

export interface WorkspaceState {
  exampleId: string | null;
  source: string;
  result: CheckResult | null;
  /** "checking": a runner call is in flight. */
  status: "idle" | "loading" | "checking";
  startedAt: number | null;
  error: { kind: string; message: string } | null;
}

export type RunnerStatus = "unknown" | "probing" | "up" | "down";

export interface FormalStore {
  tab: FormalWorkspace;
  math: WorkspaceState;
  code: WorkspaceState;
  runner: {
    status: RunnerStatus;
    leanVersion?: string;
    imageMissing?: boolean;
  };
  /** Ask the editor to select a range; nonce makes repeats fire. */
  reveal: {
    workspace: FormalWorkspace;
    range: SourceRange;
    nonce: number;
  } | null;
  setTab: (tab: FormalWorkspace) => void;
  patch: (ws: FormalWorkspace, patch: Partial<WorkspaceState>) => void;
  setRunner: (runner: FormalStore["runner"]) => void;
  revealRange: (ws: FormalWorkspace, range: SourceRange) => void;
}

function initial(ws: FormalWorkspace): WorkspaceState {
  const first = FORMAL_EXAMPLES.find((e) => e.workspace === ws);
  return {
    exampleId: first?.id ?? null,
    source: first?.source ?? "",
    result: null,
    status: "idle",
    startedAt: null,
    error: null,
  };
}

export const useFormalStore = create<FormalStore>((set) => ({
  tab: "math",
  math: initial("math"),
  code: initial("code"),
  runner: { status: "unknown" },
  reveal: null,
  setTab: (tab) => set({ tab }),
  patch: (ws, patch) => set((s) => ({ [ws]: { ...s[ws], ...patch } })),
  setRunner: (runner) => set({ runner }),
  revealRange: (workspace, range) =>
    set((s) => ({
      reveal: { workspace, range, nonce: (s.reveal?.nonce ?? 0) + 1 },
    })),
}));
