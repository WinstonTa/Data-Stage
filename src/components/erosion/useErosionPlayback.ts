"use client";

import { useEffect } from "react";
import { useErosionStore } from "@/stores/useErosionStore";

/** Wall-clock seconds for the whole window at 1×. */
export const WINDOW_SECONDS = 30;

/**
 * Advances the timeline while playing (rAF, dt clamped like the bar race so
 * a hidden tab doesn't jump) and binds Space / ← → / Escape.
 */
export function useErosionPlayback() {
  const playing = useErosionStore((s) => s.playing);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { u, speed, setTime, setPlaying } = useErosionStore.getState();
      const next = u + (dt / WINDOW_SECONDS) * speed;
      if (next >= 1) {
        setTime(1);
        setPlaying(false);
        return;
      }
      setTime(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el?.closest("input, textarea, select, [contenteditable], [role=dialog]")
      )
        return;
      const s = useErosionStore.getState();
      if (e.code === "Space" && !el?.closest("button, [role=slider]")) {
        e.preventDefault();
        s.togglePlay();
      } else if (e.key === "Escape") {
        s.select(null);
      } else if (
        (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        !el?.closest("[role=slider]")
      ) {
        s.setPlaying(false);
        s.setTime(s.u + (e.key === "ArrowLeft" ? -0.01 : 0.01));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
