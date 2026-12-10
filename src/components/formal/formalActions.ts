"use client";

/**
 * Formal Lab actions: pick an example, check the editor text with the local
 * Lean runner, and fall back to the recorded run for unedited examples.
 *
 * A check only ever vouches for the exact text Lean saw (`check.source`).
 * Once the editor text differs, the result is shown as stale and unverified.
 */
import { useEffect } from "react";
import type { FormalWorkspace } from "@/core/formal/types";
import { getFormalExample } from "@/data/formalExamples";
import {
  loadRecording,
  RunnerCallError,
  runnerHealth,
  verifyOnRunner,
} from "@/lib/leanRunner";
import { useFormalStore } from "@/stores/useFormalStore";

const inflight: Partial<Record<FormalWorkspace, AbortController>> = {};

export function selectExample(ws: FormalWorkspace, id: string) {
  const ex = getFormalExample(id);
  if (!ex) return;
  inflight[ws]?.abort();
  useFormalStore.getState().patch(ws, {
    exampleId: id,
    source: ex.source,
    result: null,
    status: "idle",
    startedAt: null,
    error: null,
  });
}

export function cancelCheck(ws: FormalWorkspace) {
  inflight[ws]?.abort();
  useFormalStore
    .getState()
    .patch(ws, { status: "idle", startedAt: null, error: null });
}

export async function probeRunner() {
  const { runner, setRunner } = useFormalStore.getState();
  setRunner({ ...runner, status: "probing" });
  const h = await runnerHealth();
  setRunner(
    h.up
      ? {
          status: "up",
          leanVersion: h.leanVersion,
          imageMissing: h.imageMissing,
        }
      : { status: "down" },
  );
}

/** Check the workspace's current text with Lean (Ctrl+Enter). */
export async function verifyWorkspace(ws: FormalWorkspace) {
  const { patch, setRunner, runner } = useFormalStore.getState();
  const { source, status } = useFormalStore.getState()[ws];
  if (status === "checking" || !source.trim()) return;
  inflight[ws]?.abort();
  const ctrl = new AbortController();
  inflight[ws] = ctrl;
  patch(ws, { status: "checking", startedAt: Date.now(), error: null });
  try {
    const check = await verifyOnRunner(source, ctrl.signal);
    if (ctrl.signal.aborted) return;
    patch(ws, {
      result: { check, origin: "runner", at: Date.now() },
      status: "idle",
      startedAt: null,
    });
    if (runner.status !== "up")
      setRunner({ status: "up", leanVersion: check.leanVersion });
  } catch (err) {
    if (ctrl.signal.aborted) return;
    const kind = err instanceof RunnerCallError ? err.kind : "internal";
    patch(ws, {
      status: "idle",
      startedAt: null,
      error: {
        kind,
        message: err instanceof Error ? err.message : String(err),
      },
    });
    if (kind === "unavailable") setRunner({ status: "down" });
  } finally {
    if (inflight[ws] === ctrl) delete inflight[ws];
  }
}

/** Probe the runner on mount and whenever the tab regains focus. */
export function useRunnerProbe() {
  useEffect(() => {
    void probeRunner();
    const onFocus = () => void probeRunner();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
}

/**
 * Show the recorded Lean run for the selected example until the user checks
 * something themselves. Reruns after "Reset" clears the result.
 */
export function useExampleRecording(ws: FormalWorkspace) {
  // Not keyed on status: the effect sets status itself.
  const wanted = useFormalStore((s) =>
    s[ws].result === null && !s[ws].error ? s[ws].exampleId : null,
  );
  useEffect(() => {
    const ex = wanted ? getFormalExample(wanted) : undefined;
    if (!wanted || !ex) return;
    const { patch } = useFormalStore.getState();
    let cancelled = false;
    patch(ws, { status: "loading" });
    loadRecording(wanted)
      .then((check) => {
        if (cancelled || useFormalStore.getState()[ws].status !== "loading")
          return;
        if (check.source !== ex.source)
          throw new Error(
            "The recording is out of date for this example. Run pnpm lean:record.",
          );
        patch(ws, {
          result: { check, origin: "recording", at: Date.now() },
          status: "idle",
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        patch(ws, {
          status: "idle",
          error: {
            kind: "recording",
            message: err instanceof Error ? err.message : String(err),
          },
        });
      });
    return () => {
      cancelled = true;
      if (useFormalStore.getState()[ws].status === "loading")
        patch(ws, { status: "idle" });
    };
  }, [ws, wanted]);
}
