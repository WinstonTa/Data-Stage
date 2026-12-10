/**
 * Browser side of Formal Lab's Lean checks: the local runner
 * (`pnpm lean:serve`) for live checks, and the recordings shipped in
 * public/formal for the bundled examples.
 */
import type { LeanCheck, LeanRunnerError } from "@/core/formal/types";

export const LEAN_RUNNER_URL =
  process.env.NEXT_PUBLIC_LEAN_RUNNER_URL ?? "http://127.0.0.1:8787";

export interface RunnerHealth {
  up: boolean;
  leanVersion?: string;
  /** Runner answers but the Docker image is missing. */
  imageMissing?: boolean;
}

export class RunnerCallError extends Error {
  constructor(
    readonly kind: string,
    message: string,
  ) {
    super(message);
  }
}

export async function runnerHealth(timeoutMs = 1500): Promise<RunnerHealth> {
  try {
    const res = await fetch(`${LEAN_RUNNER_URL}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return { up: false };
    const body = (await res.json()) as {
      ok: boolean;
      leanVersion?: string;
      imageReady?: boolean;
    };
    return {
      up: body.ok,
      leanVersion: body.leanVersion,
      imageMissing: body.imageReady === false,
    };
  } catch {
    return { up: false };
  }
}

export async function verifyOnRunner(
  source: string,
  signal?: AbortSignal,
): Promise<LeanCheck> {
  let res: Response;
  try {
    res = await fetch(`${LEAN_RUNNER_URL}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new RunnerCallError(
      "unavailable",
      "Can't reach the local Lean runner. Start it with pnpm lean:serve.",
    );
  }
  const body = (await res.json()) as LeanCheck | LeanRunnerError;
  if (!res.ok || "error" in body) {
    const e = body as LeanRunnerError;
    throw new RunnerCallError(e.kind ?? "internal", e.error ?? res.statusText);
  }
  return body;
}

const recordings = new Map<string, Promise<LeanCheck>>();

/** The real Lean output recorded for a bundled example (cached). */
export function loadRecording(id: string): Promise<LeanCheck> {
  let p = recordings.get(id);
  if (!p) {
    p = fetch(`/formal/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`No recording for ${id} (${r.status}).`);
      return r.json() as Promise<LeanCheck>;
    });
    p.catch(() => recordings.delete(id));
    recordings.set(id, p);
  }
  return p;
}
