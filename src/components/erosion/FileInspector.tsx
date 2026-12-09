"use client";

import { FileCode2, X } from "lucide-react";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GEOLOGICAL_LABELS } from "@/core/erosion/elevation";
import {
  fileSeries,
  inspectFile,
  type FileSeries,
} from "@/core/erosion/inspect";
import { timeAt } from "@/core/erosion/terrainBuilder";
import type { RepoFileNode } from "@/core/erosion/types";
import { cn } from "@/lib/utils";
import { useErosionStore } from "@/stores/useErosionStore";
import { bucketLabel, CLASS_COLORS, formatAgo, formatDate } from "./format";
import { terrainEngineFor } from "./scene";

const GLASS =
  "pointer-events-auto rounded-xl border border-slate-800 bg-slate-950/75 shadow-lg backdrop-blur-md";
const SPARK_W = 272;
const SPARK_H = 76;

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Commit impulses per week (bars; fix share in amber) with the file's height
 * over time (line), the water table (dashed) and the scrubber (cursor).
 * Everything after the cursor is dimmed: it hasn't happened yet.
 */
function Sparkline({
  series,
  u,
  waterLevel,
}: {
  series: FileSeries;
  u: number;
  waterLevel: number;
}) {
  const { buckets, heights } = series;
  const maxW = Math.max(1e-9, ...buckets.map((b) => b.weight));
  const bw = SPARK_W / buckets.length;
  const y = (h: number) => SPARK_H - h * SPARK_H;
  const line = heights
    .map(
      (h, k) =>
        `${k ? "L" : "M"}${((k / (heights.length - 1)) * SPARK_W).toFixed(1)},${y(h).toFixed(1)}`,
    )
    .join("");
  const cursor = u * SPARK_W;

  return (
    <svg
      width={SPARK_W}
      height={SPARK_H}
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      className="overflow-visible"
      role="img"
      aria-label="Commit impulses and elevation over the timeline"
    >
      {buckets.map((b, i) => {
        const h = (b.weight / maxW) * SPARK_H * 0.55;
        const fh = (b.fixWeight / maxW) * SPARK_H * 0.55;
        const future = (i + 0.5) * bw > cursor;
        return (
          <g key={i} opacity={future ? 0.3 : 1}>
            <rect
              x={i * bw + 0.5}
              y={SPARK_H - h}
              width={Math.max(1, bw - 1)}
              height={h}
              fill="#475569"
            />
            {fh > 0 && (
              <rect
                x={i * bw + 0.5}
                y={SPARK_H - fh}
                width={Math.max(1, bw - 1)}
                height={fh}
                fill="#f59e0b"
              />
            )}
          </g>
        );
      })}
      <line
        x1={0}
        x2={SPARK_W}
        y1={y(waterLevel)}
        y2={y(waterLevel)}
        stroke="#0284c7"
        strokeDasharray="3 3"
      />
      <path d={line} fill="none" stroke="#e2e8f0" strokeWidth={1.5} />
      <line
        x1={cursor}
        x2={cursor}
        y1={0}
        y2={SPARK_H}
        stroke="#22d3ee"
        strokeWidth={1.5}
      />
    </svg>
  );
}

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/50 px-2.5 py-2">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="font-mono text-sm text-slate-100 tabular-nums">
        {value}
      </div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

function InspectorBody({ file }: { file: RepoFileNode }) {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const u = useErosionStore((s) => s.u);
  const decay = useErosionStore((s) => s.params.decayPerDay);
  const waterLevel = useErosionStore((s) => s.params.waterLevel);
  const engine = terrainEngineFor(snapshotId);
  const snap = engine.snapshot;
  const T = timeAt(snap, u);
  const peak = engine.peakFor(decay);

  const info = inspectFile(file, T, decay, peak, waterLevel);
  // Keyed on primitives: the engine object is mutable (frame buffers).
  const series = useMemo(() => {
    const e = terrainEngineFor(snapshotId);
    const { startAt, endAt } = e.snapshot;
    return fileSeries(file, startAt, endAt, decay, e.peakFor(decay));
  }, [file, snapshotId, decay]);
  const firstAt = file.commitHistory[0]?.timestamp;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" className="font-mono">
          {file.directory}
        </Badge>
        {info.exists ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-1.5 py-0.5 text-xs text-slate-200">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: CLASS_COLORS[info.geoClass] }}
            />
            {GEOLOGICAL_LABELS[info.geoClass]}
          </span>
        ) : (
          <span className="rounded-md border border-dashed border-slate-700 px-1.5 py-0.5 text-xs text-slate-400">
            {info.deleted ? "Deleted" : "Not created yet"}
          </span>
        )}
      </div>

      {info.exists ? (
        <div className="grid grid-cols-2 gap-2">
          <Stat
            label="Elevation"
            value={`${Math.round(info.height * 100)} / 100`}
            sub={
              info.height < waterLevel
                ? `${Math.round((waterLevel - info.height) * 100)} under water`
                : `${Math.round((info.height - waterLevel) * 100)} above water`
            }
          />
          <Stat
            label="Commits to date"
            value={String(info.commitsToDate)}
            sub={`${info.fixesToDate} fixes · ${file.totalCommits} all-time`}
          />
          <Stat
            label="Churn (lifetime)"
            value={pct(file.churnScore)}
            sub={`volatility now ${pct(info.volatility)}`}
          />
          <Stat
            label="Last commit"
            value={info.lastCommitAt ? formatDate(info.lastCommitAt) : "—"}
            sub={
              info.lastCommitAt ? formatAgo(info.lastCommitAt, T) : undefined
            }
          />
        </div>
      ) : (
        <p className="text-sm text-slate-400">
          {info.deleted && file.deletedAt !== undefined
            ? `Deleted on ${formatDate(file.deletedAt)} after ${info.commitsToDate} commits. Scrub back to see it.`
            : `First commit on ${firstAt ? formatDate(firstAt) : "—"}. Scrub forward to watch it rise.`}
        </p>
      )}

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{bucketLabel(snap.endAt - snap.startAt)}</span>
          <span className="font-mono">{formatDate(T)}</span>
        </div>
        <Sparkline series={series} u={u} waterLevel={waterLevel} />
        <div className="flex justify-between font-mono text-[10px] text-slate-500">
          <span>{formatDate(snap.startAt)}</span>
          <span>{formatDate(snap.endAt)}</span>
        </div>
      </div>

      {file.lifecycle && (
        <p className="text-[11px] text-slate-500">
          Sample data · generated as a “{file.lifecycle}” file
        </p>
      )}
    </div>
  );
}

/** Right-hand drawer for the file picked on the terrain. */
export function FileInspector() {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const selectedId = useErosionStore((s) => s.selectedFileId);
  const file = useMemo(
    () =>
      selectedId
        ? terrainEngineFor(snapshotId).snapshot.files.find(
            (f) => f.id === selectedId,
          )
        : undefined,
    [snapshotId, selectedId],
  );
  if (!file) return null;

  return (
    <aside
      className={cn(GLASS, "flex max-h-full w-80 flex-col overflow-y-auto")}
      aria-label="File details"
    >
      <header className="flex items-start gap-2 border-b border-slate-800 p-3">
        <FileCode2 className="mt-0.5 size-4 shrink-0 text-cyan-400" />
        <div className="min-w-0 flex-1">
          <h2
            className="truncate font-semibold text-slate-50"
            title={file.name}
          >
            {file.name}
          </h2>
          <p
            className="truncate font-mono text-xs text-slate-400"
            title={file.id}
          >
            {file.id}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mt-1 -mr-1 size-7"
          aria-label="Close"
          title="Esc"
          onClick={() => useErosionStore.getState().select(null)}
        >
          <X />
        </Button>
      </header>
      <div className="p-3">
        <InspectorBody file={file} />
      </div>
    </aside>
  );
}
