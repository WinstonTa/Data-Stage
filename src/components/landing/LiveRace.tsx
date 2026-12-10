"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildSampleCsv, SAMPLE_SETTINGS } from "@/data/sampleDataset";
import { parseWideCsv } from "@/core/parser/parseWideCsv";
import { chartFont } from "@/core/render/fonts";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "@/core/render/layout";
import { createRenderer } from "@/core/render/renderFrame";
import { buildKeyframes } from "@/core/timeline/buildKeyframes";
import { frameAt, indexEntities } from "@/core/timeline/frameAt";
import { DEFAULT_SETTINGS, type ChartSettings } from "@/core/types";

const SETTINGS: ChartSettings = {
  ...DEFAULT_SETTINGS,
  ...SAMPLE_SETTINGS,
  subtitle:
    "Fictional sample data, played by the same renderer the export uses",
  secondsPerPeriod: 0.9,
};

/** Seconds to hold the last period before the race starts over. */
const HOLD_SECONDS = 2.5;

/**
 * The hero: the real `frameAt` + `renderFrame` pipeline playing the bundled
 * sample on a loop. Pauses when off screen; starts paused on the final
 * standings when the visitor prefers reduced motion.
 */
export function LiveRace() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Client-only component (loaded with ssr: false), so matchMedia is safe here.
  const [reduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [playing, setPlaying] = useState(!reduced);
  const playingRef = useRef(playing);

  const frameCtx = useMemo(() => {
    const dataset = parseWideCsv(buildSampleCsv());
    return {
      keyframes: buildKeyframes(dataset.entities, dataset.periods.length),
      periods: dataset.periods,
      entitiesById: indexEntities(dataset.entities),
      topN: SETTINGS.topN,
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !container || !ctx) return;

    const renderer = createRenderer(ctx);
    const lastT = Math.max(0, frameCtx.periods.length - 1);
    let t = reduced ? lastT : 0;
    let hold = 0;
    let visible = true;
    let raf = 0;
    let prev = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const bw = Math.round(container.clientWidth * dpr);
      const bh = Math.round(container.clientHeight * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      const scale = Math.min(bw / LOGICAL_WIDTH, bh / LOGICAL_HEIGHT);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, bw, bh);
      ctx.setTransform(
        scale,
        0,
        0,
        scale,
        (bw - LOGICAL_WIDTH * scale) / 2,
        (bh - LOGICAL_HEIGHT * scale) / 2,
      );
      renderer.render(frameAt(frameCtx, t), SETTINGS, new Map());
    };

    const tick = (now: number) => {
      const dt = prev ? Math.min(0.1, (now - prev) / 1000) : 0;
      prev = now;
      if (playingRef.current && visible) {
        if (t < lastT) {
          t = Math.min(lastT, t + dt / SETTINGS.secondsPerPeriod);
        } else if ((hold += dt) > HOLD_SECONDS) {
          t = 0;
          hold = 0;
        }
        draw();
      }
      raf = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(container);
    const ro = new ResizeObserver(draw);
    ro.observe(container);

    let cancelled = false;
    document.fonts
      .load(chartFont(600, 20), "Ag")
      .then(() => document.fonts.ready)
      .then(() => {
        if (cancelled) return;
        renderer.invalidate();
        draw();
      });

    draw();
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [frameCtx, reduced]);

  const toggle = () => {
    playingRef.current = !playingRef.current;
    setPlaying(playingRef.current);
  };

  return (
    <div
      ref={containerRef}
      className="group relative aspect-video w-full overflow-hidden rounded-[6px] bg-white"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Animated bar chart race of fictional coffee chains, 2010 to 2024"
        className="absolute inset-0 h-full w-full"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause the demo" : "Play the demo"}
        className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-zinc-900/75 text-white opacity-70 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC861]"
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
    </div>
  );
}
