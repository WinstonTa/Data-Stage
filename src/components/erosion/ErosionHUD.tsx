"use client";

import {
  Camera,
  Eye,
  Layers,
  Mountain,
  Pause,
  Play,
  ScanLine,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { timeAt } from "@/core/erosion/terrainBuilder";
import { EROSION_SNAPSHOTS, getErosionSnapshot } from "@/data/erosionSnapshots";
import { cn } from "@/lib/utils";
import {
  useErosionStore,
  type CameraPresetId,
  type PlaybackSpeed,
} from "@/stores/useErosionStore";
import { FileInspector } from "./FileInspector";
import { GitLogImportDialog } from "./GitLogImport";
import { formatDate, halfLifeDays } from "./format";
import { CAMERA_PRESETS } from "./scene";
import { useErosionPlayback } from "./useErosionPlayback";

export const GLASS =
  "pointer-events-auto rounded-xl border border-slate-800 bg-slate-950/70 shadow-lg backdrop-blur-md";

/** Half-life slider runs on a log scale from a week to a year. */
const HL_MIN = 7;
const HL_MAX = 365;
const toSlider = (halfLife: number) =>
  Math.log(halfLife / HL_MIN) / Math.log(HL_MAX / HL_MIN);
const fromSlider = (s: number) => HL_MIN * (HL_MAX / HL_MIN) ** s;

function ParamSlider({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5" title={hint}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-slate-300">{label}</span>
        <span className="font-mono text-slate-400 tabular-nums">{value}</span>
      </div>
      {children}
    </div>
  );
}

function ControlPanel() {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const params = useErosionStore((s) => s.params);
  const imported = useErosionStore((s) => s.imported);
  const { setSnapshot, setParams } = useErosionStore.getState();
  const snapshot = getErosionSnapshot(snapshotId);
  const isImported = imported.some((s) => s.id === snapshotId);
  const halfLife = halfLifeDays(params.decayPerDay);

  return (
    <section
      className={cn(GLASS, "flex w-72 flex-col gap-4 p-3")}
      aria-label="Simulation controls"
    >
      <div className="flex flex-col gap-1.5">
        <Select value={snapshotId} onValueChange={setSnapshot}>
          <SelectTrigger
            aria-label="Repository snapshot"
            className="w-full border-slate-800 bg-slate-900/60"
          >
            <Layers className="text-slate-400" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="dark">
            {imported.length ? (
              <SelectGroup>
                <SelectLabel>Imported</SelectLabel>
                {imported.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ) : null}
            <SelectGroup>
              {imported.length ? <SelectLabel>Samples</SelectLabel> : null}
              {EROSION_SNAPSHOTS.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <p className="text-xs leading-snug text-slate-400">
          {snapshot.description}{" "}
          <span className="text-slate-500">
            {snapshot.files.length.toLocaleString("en-US")} files ·{" "}
            {isImported ? "imported git log" : "bundled sample"}
          </span>
        </p>
        <GitLogImportDialog />
      </div>

      <ParamSlider
        label="Erosion decay rate λ"
        value={`${params.decayPerDay.toFixed(3)}/day · ½ ${Math.round(halfLife)} d`}
        hint="How fast untouched files sink. Shown as λ per day and the half-life of a commit's uplift."
      >
        <Slider
          aria-label="Erosion half-life"
          min={0}
          max={1}
          step={0.001}
          value={[toSlider(halfLife)]}
          onValueChange={([v]) =>
            setParams({ decayPerDay: Math.LN2 / fromSlider(v) })
          }
        />
      </ParamSlider>

      <ParamSlider
        label="Water table"
        value={params.waterLevel.toFixed(2)}
        hint="Relevance threshold: files whose height falls below it are submerged."
      >
        <Slider
          aria-label="Water table elevation"
          min={0}
          max={0.6}
          step={0.005}
          value={[params.waterLevel]}
          onValueChange={([v]) => setParams({ waterLevel: v })}
        />
      </ParamSlider>

      <ParamSlider
        label="Vertical exaggeration"
        value={`${params.verticalExaggeration.toFixed(2)}×`}
        hint="Scales peak height on screen. Doesn't change any score."
      >
        <Slider
          aria-label="Vertical exaggeration"
          min={0.4}
          max={3}
          step={0.05}
          value={[params.verticalExaggeration]}
          onValueChange={([v]) => setParams({ verticalExaggeration: v })}
        />
      </ParamSlider>
    </section>
  );
}

const SPEEDS: PlaybackSpeed[] = [1, 2, 4];
const PRESET_ICONS: Record<CameraPresetId, typeof Camera> = {
  overview: Mountain,
  top: ScanLine,
  low: Eye,
};

function PlaybackBar() {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const u = useErosionStore((s) => s.u);
  const playing = useErosionStore((s) => s.playing);
  const speed = useErosionStore((s) => s.speed);
  const { togglePlay, setTime, setPlaying, setSpeed, setCameraPreset } =
    useErosionStore.getState();
  const snapshot = getErosionSnapshot(snapshotId);

  return (
    <section
      className={cn(GLASS, "flex items-center gap-3 px-3 py-2")}
      aria-label="Timeline"
    >
      <Button
        size="icon"
        aria-label={playing ? "Pause" : "Play"}
        title="Space"
        onClick={togglePlay}
      >
        {playing ? <Pause /> : <Play />}
      </Button>

      <span className="hidden w-24 font-mono text-xs text-slate-500 tabular-nums sm:block">
        {formatDate(snapshot.startAt)}
      </span>
      <Slider
        aria-label="Timeline position"
        title="← / → step 1 %"
        className="min-w-24 flex-1"
        min={0}
        max={1}
        step={0.001}
        value={[u]}
        onValueChange={([v]) => {
          setPlaying(false);
          setTime(v);
        }}
      />
      <div className="w-36 text-right font-mono text-sm tabular-nums">
        <span className="font-semibold text-slate-100">
          {formatDate(timeAt(snapshot, u))}
        </span>
        <span className="text-slate-500"> · {Math.round(u * 100)}%</span>
      </div>

      <div
        className="flex rounded-md border border-slate-800 p-0.5"
        role="group"
        aria-label="Playback speed"
      >
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            onClick={() => setSpeed(s)}
            className={cn(
              "rounded px-2 py-0.5 font-mono text-xs transition-colors",
              speed === s
                ? "bg-slate-700 text-slate-50"
                : "text-slate-400 hover:text-slate-200",
            )}
          >
            {s}×
          </button>
        ))}
      </div>

      <div
        className="hidden gap-1 border-l border-slate-800 pl-3 md:flex"
        role="group"
        aria-label="Camera"
      >
        {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => {
          const Icon = PRESET_ICONS[id];
          return (
            <Button
              key={id}
              variant="ghost"
              size="icon"
              aria-label={CAMERA_PRESETS[id].label}
              title={CAMERA_PRESETS[id].label}
              onClick={() => setCameraPreset(id)}
            >
              <Icon />
            </Button>
          );
        })}
      </div>
    </section>
  );
}

const LEGEND: [string, string, string][] = [
  ["#e2e8f0", "Granite / snow", "maintained, stable"],
  ["#64748b", "Sandstone", "moderate activity"],
  ["#f59e0b", "Basalt + fault veins", "bug-fix churn"],
  ["#0284c7", "Below the water table", "stale, submerged"],
];

function Legend() {
  return (
    <section
      className={cn(GLASS, "hidden flex-col gap-1 p-2.5 text-xs lg:flex")}
      aria-label="Legend"
    >
      {LEGEND.map(([color, name, meaning]) => (
        <div key={name} className="flex items-center gap-2">
          <span
            className="size-2.5 rounded-sm"
            style={{ backgroundColor: color }}
          />
          <span className="text-slate-300">{name}</span>
          <span className="text-slate-500">· {meaning}</span>
        </div>
      ))}
      <p className="pt-1 text-slate-500">
        Click the terrain to inspect a file.
      </p>
    </section>
  );
}

/** Glass HUD floating over the 3D viewport. */
export function ErosionHUD() {
  useErosionPlayback();
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col gap-3 p-3">
      <div className="flex min-h-0 flex-1 items-start justify-between gap-3">
        <ControlPanel />
        <FileInspector />
      </div>
      <div className="flex flex-col items-start gap-3">
        <Legend />
        <div className="w-full">
          <PlaybackBar />
        </div>
      </div>
    </div>
  );
}
