"use client";

import { Check, Copy, FileUp, GitBranch } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  decodeGitLogBytes,
  parseGitLog,
  snapshotFromGitLog,
} from "@/core/erosion/gitLog";
import { cn } from "@/lib/utils";
import { useErosionStore } from "@/stores/useErosionStore";

const MAX_BYTES = 100 * 1024 * 1024;
let importCount = 0;

/** "vite-history.txt" → "vite". */
export function repoNameFromFile(fileName: string) {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_. ]*(git[-_ ]?)?(history|log)$/i, "")
    .trim();
  return base || "Imported repo";
}

/** Read, parse and open a git log export. Resolves to an error message. */
export async function importGitLogFile(file: File): Promise<string | null> {
  if (file.size > MAX_BYTES) return "That file is larger than 100 MB.";
  let text: string;
  try {
    text = decodeGitLogBytes(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return "Could not read that file.";
  }
  const name = repoNameFromFile(file.name);
  const result = snapshotFromGitLog(parseGitLog(text), {
    id: `import-${++importCount}`,
    name,
  });
  if (!result.ok) return result.reason;
  useErosionStore.getState().addImported(result.snapshot);
  return null;
}

/** "vitejs/vite", a GitHub URL or any clone URL → clone URL + folder. */
function cloneTarget(input: string) {
  const s = input.trim().replace(/\/+$/, "");
  if (!s) return { url: "https://github.com/OWNER/REPO.git", dir: "REPO" };
  const short = /^([\w.-]+)\/([\w.-]+?)(\.git)?$/.exec(s);
  const url = short
    ? `https://github.com/${short[1]}/${short[2]}.git`
    : /\.git$/.test(s) || !/^https?:\/\/github\.com\//.test(s)
      ? s
      : `${s}.git`;
  const dir = (url.split(/[/:]/).pop() ?? "repo").replace(/\.git$/, "");
  return { url, dir: dir || "repo" };
}

function CopyBlock({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-md border border-slate-800 bg-slate-900/80 p-3 pr-11 font-mono text-xs leading-relaxed text-slate-200">
        {text}
      </pre>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label="Copy commands"
        className="absolute top-2 right-2 text-slate-400"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-medium text-slate-300">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
        {children}
      </div>
    </div>
  );
}

/** "Import git log" button + dialog: how to export, then drop the file. */
export function GitLogImportDialog() {
  const [open, setOpen] = useState(false);
  const [repo, setRepo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { url, dir } = cloneTarget(repo);
  const commands = [
    `git clone --filter=blob:none --no-checkout ${url}`,
    `cd ${dir}`,
    `git log --name-status --no-renames --format="%H%x09%at%x09%s" > ${dir}-history.txt`,
  ].join("\n");

  const onDrop = useCallback(async (accepted: File[]) => {
    const file = accepted[0];
    if (!file) return;
    setBusy(true);
    const err = await importGitLogFile(file);
    setBusy(false);
    setError(err);
    if (!err) setOpen(false);
  }, []);

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    open: pick,
  } = useDropzone({ onDrop, multiple: false, noClick: true });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="w-full border-slate-800 bg-slate-900/60"
        >
          <GitBranch />
          Import a repository…
        </Button>
      </DialogTrigger>
      <DialogContent className="dark border-slate-800 bg-slate-950 text-slate-200 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import a repository</DialogTitle>
          <DialogDescription className="text-slate-400">
            Export the repo&apos;s history with git, then drop the file here.
            Only file names and commit dates are needed, so a history-only clone
            is enough: it skips file contents and takes seconds, even for large
            repos. Everything stays in your browser.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Step n={1}>
            <label htmlFor="erosion-repo" className="text-slate-300">
              Repository{" "}
              <span className="text-slate-500">
                (optional, fills in the commands)
              </span>
            </label>
            <Input
              id="erosion-repo"
              placeholder="vitejs/vite or a clone URL"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              className="border-slate-800 bg-slate-900/60"
            />
          </Step>
          <Step n={2}>
            <span className="text-slate-300">
              Run in a terminal (PowerShell, bash or zsh). Already have a clone?
              Run only the last line inside it.
            </span>
            <CopyBlock text={commands} />
            <span className="text-xs text-slate-500">
              Add <code>--since=&quot;2 years ago&quot;</code> to the last line
              for a shorter window. Up to 3,000 of the most active files are
              shown; lockfiles, changelogs and vendored files are skipped.
            </span>
          </Step>
          <Step n={3}>
            <div
              {...getRootProps()}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-4 transition-colors",
                isDragActive
                  ? "border-cyan-400 bg-cyan-400/5"
                  : "border-slate-700",
              )}
            >
              <input {...getInputProps()} aria-label="Git log file" />
              <div className="flex items-center gap-3">
                <FileUp className="size-5 shrink-0 text-slate-400" />
                <span className="text-slate-300">
                  Drop <code>{dir}-history.txt</code> here
                </span>
              </div>
              <Button size="sm" onClick={pick} disabled={busy}>
                {busy ? "Reading…" : "Choose file"}
              </Button>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            ) : null}
          </Step>
        </div>
      </DialogContent>
    </Dialog>
  );
}
