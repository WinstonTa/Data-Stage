"use client";

import dynamic from "next/dynamic";
import { AppNav } from "@/components/AppNav";
import { getErosionSnapshot } from "@/data/erosionSnapshots";
import { useErosionStore } from "@/stores/useErosionStore";
import { ErosionHUD } from "./ErosionHUD";

// WebGL / window access must never run during static prerendering.
const ErosionCanvas = dynamic(
  () => import("./ErosionCanvas").then((m) => m.ErosionCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full animate-pulse items-center justify-center bg-slate-950 text-sm text-slate-500">
        Raising terrain…
      </div>
    ),
  },
);

/** Client boundary for /erosion: header + full-bleed 3D viewport. */
export function ErosionWorkspace() {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const snapshot = getErosionSnapshot(snapshotId);

  return (
    <div className="dark flex h-dvh min-h-[560px] flex-col bg-slate-950 text-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-50">
              Data Stage
            </h1>
            <p className="text-sm text-slate-400">
              Code terrain · commits lift files, neglect erodes them
            </p>
          </div>
          <AppNav />
        </div>
        <p className="text-sm text-slate-400">
          {snapshot.name} · {snapshot.files.length} files
        </p>
      </header>
      <div className="relative min-h-0 flex-1">
        <ErosionCanvas />
        <ErosionHUD />
      </div>
    </div>
  );
}
