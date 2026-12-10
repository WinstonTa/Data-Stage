"use client";

import { FileUp } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useDropzone } from "react-dropzone";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { getErosionSnapshot } from "@/data/erosionSnapshots";
import { useErosionStore } from "@/stores/useErosionStore";
import { ErosionHUD } from "./ErosionHUD";
import { importGitLogFile } from "./GitLogImport";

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
  const [dropError, setDropError] = useState<string | null>(null);

  // Drop a git log export anywhere on the terrain to import it.
  const onDrop = async (accepted: File[]) => {
    if (accepted[0]) setDropError(await importGitLogFile(accepted[0]));
  };
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });

  return (
    <div className="dark flex h-dvh min-h-[560px] flex-col bg-slate-950 text-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-50">
              <Link href="/" className="hover:underline">
                Data Stage
              </Link>
            </h1>
            <p className="text-sm text-slate-400">
              Code terrain · commits lift files, neglect erodes them
            </p>
          </div>
          <AppNav />
        </div>
        <p className="text-sm text-slate-400">
          {snapshot.name} · {snapshot.files.length.toLocaleString("en-US")}{" "}
          files
        </p>
      </header>
      <div {...getRootProps({ className: "relative min-h-0 flex-1" })}>
        <input {...getInputProps()} aria-label="Git log file" />
        <ErosionCanvas />
        <ErosionHUD />
        {isDragActive ? (
          <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-xl border-2 border-dashed border-cyan-400/70 bg-slate-950/60 backdrop-blur-sm">
            <div className="flex items-center gap-3 text-slate-100">
              <FileUp className="size-6 text-cyan-300" />
              Drop a git log export to raise its terrain
            </div>
          </div>
        ) : null}
        {dropError ? (
          <div
            role="alert"
            className="absolute top-3 left-1/2 flex max-w-md -translate-x-1/2 items-start gap-3 rounded-lg border border-red-900 bg-slate-950/90 px-3 py-2 text-sm text-red-300"
          >
            <span>{dropError}</span>
            <button
              className="text-slate-400 hover:text-slate-200"
              onClick={() => setDropError(null)}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
