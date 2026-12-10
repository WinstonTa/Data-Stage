/**
 * Formal Lab types. Pure data shared by the browser, the recorder script and
 * the local Lean runner (`pnpm lean:serve`). Nothing here talks to Lean; the
 * runner fills these in from the Lean REPL's JSON.
 */

/** 1-based line, 0-based column (the Lean REPL's convention). */
export interface LeanPos {
  line: number;
  column: number;
}

export type LeanSeverity = "trace" | "info" | "warning" | "error";

export interface LeanMessage {
  pos: LeanPos;
  endPos?: LeanPos | null;
  severity: LeanSeverity;
  data: string;
}

export interface LeanSorry {
  pos?: LeanPos;
  endPos?: LeanPos;
  goal: string;
  proofState?: number | null;
}

/** A syntax range inside the infotree (`stx.range`). */
export interface ReplRange {
  start: LeanPos;
  finish: LeanPos;
  synthetic?: boolean;
}

/**
 * One node of the REPL's `infotree: "original"` output: a tactic as written
 * in the source, with the pretty-printed goals before and after it.
 */
export interface ReplTacticNode {
  kind: string;
  node: {
    name?: string | null;
    stx: { pp: string; kind: string; range: ReplRange };
    goalsBefore: string[];
    goalsAfter: string[];
  } | null;
  children: ReplTacticNode[];
}

/** The REPL's reply to one `{"cmd": …}` request. */
export interface ReplCommandResponse {
  env?: number;
  messages?: LeanMessage[];
  sorries?: LeanSorry[];
  infotree?: ReplTacticNode[];
}

/** `#print axioms` for one theorem. `axioms` is null if Lean didn't answer. */
export interface TheoremAxioms {
  name: string;
  axioms: string[] | null;
}

/**
 * Everything one Lean check produced. The bundled samples ship as recordings
 * of this shape (`public/formal/<id>.json`); the runner returns the same.
 */
export interface LeanCheck {
  /** Lean toolchain that produced this, e.g. "4.36.0". */
  leanVersion: string;
  /** The exact source Lean checked. */
  source: string;
  /** Wall time of the whole check, container start included. */
  elapsedMs: number;
  response: ReplCommandResponse;
  axioms: TheoremAxioms[];
}

/** Runner-level failure (no Docker, timeout, bad request), not a Lean error. */
export interface LeanRunnerError {
  error: string;
  /** "timeout" | "unavailable" | "bad-request" | "busy" | "internal" */
  kind: string;
}

export type FormalWorkspace = "math" | "code";

/** A bundled Lean example: a theorem for the proof studio or a code template. */
export interface FormalExample {
  id: string;
  workspace: FormalWorkspace;
  title: string;
  summary: string;
  source: string;
}
