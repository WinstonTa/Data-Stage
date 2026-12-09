import { computeChurnScore } from "./elevation";
import { clusterOf, layoutRepoTree } from "./layout";
import {
  DAY_MS,
  type CommitImpulse,
  type RepoFileNode,
  type RepoSnapshot,
} from "./types";

/**
 * Imports a repository's history from `git log` text. The intended export is
 * file names only, which works on a history-only clone without downloading
 * file contents:
 *
 *   git log --name-status --no-renames --format="%H%x09%at%x09%s"
 *
 * Also accepted: a "--" before the hash, `--numstat` lines (line counts are
 * ignored; each file counts once) and rename/copy lines (history follows the
 * file to its new path).
 */

export interface GitLogChange {
  /** A, M, D, T, R, C, … (rename/copy similarity digits stripped). */
  status: string;
  path: string;
  /** Old path for renames and copies. */
  from?: string;
}

export interface GitLogCommit {
  hash: string;
  /** Unix ms. */
  at: number;
  subject: string;
  changes: GitLogChange[];
}

export interface ParsedGitLog {
  commits: GitLogCommit[];
  /** Non-blank lines that were neither a commit header nor a file line. */
  skippedLines: number;
}

const HEADER = /^(?:--)?([0-9a-f]{7,64})\t(\d{9,11})\t(.*)$/;
const NAME_STATUS = /^([ACDMRTUXB])\d{0,3}\t([^\t]+)(?:\t([^\t]+))?$/;
const NUMSTAT = /^(?:\d+|-)\t(?:\d+|-)\t(.+)$/;

/**
 * Bytes → text. Handles UTF-8 (with or without BOM) and UTF-16, which is
 * what `>` writes in Windows PowerShell 5.1.
 */
export function decodeGitLogBytes(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  // UTF-16LE without a BOM: ASCII text has a zero every other byte.
  if (bytes.length >= 4 && bytes[1] === 0 && bytes[3] === 0 && bytes[0] !== 0)
    return new TextDecoder("utf-16le").decode(bytes);
  const text = new TextDecoder("utf-8").decode(bytes);
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

const ESCAPES: Record<string, number> = {
  a: 7,
  b: 8,
  t: 9,
  n: 10,
  v: 11,
  f: 12,
  r: 13,
  '"': 34,
  "\\": 92,
};

/**
 * Git quotes paths with unusual characters C-style, non-ASCII bytes as octal
 * (`"cafÃ©.ts"`) unless core.quotePath is off. Undo that.
 */
export function unquoteGitPath(path: string): string {
  if (path.length < 2 || path[0] !== '"' || path[path.length - 1] !== '"')
    return path;
  const bytes: number[] = [];
  const body = path.slice(1, -1);
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch !== "\\") {
      for (const b of new TextEncoder().encode(ch)) bytes.push(b);
      continue;
    }
    const next = body[i + 1] ?? "";
    if (/[0-7]/.test(next)) {
      const oct = /^[0-7]{1,3}/.exec(body.slice(i + 1))![0];
      bytes.push(parseInt(oct, 8));
      i += oct.length;
    } else {
      bytes.push(ESCAPES[next] ?? next.charCodeAt(0));
      i++;
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export function parseGitLog(text: string): ParsedGitLog {
  const commits: GitLogCommit[] = [];
  let current: GitLogCommit | null = null;
  let skippedLines = 0;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line) continue;
    const header = HEADER.exec(line);
    if (header) {
      current = {
        hash: header[1],
        at: Number(header[2]) * 1000,
        subject: header[3],
        changes: [],
      };
      commits.push(current);
      continue;
    }
    if (!current) {
      skippedLines++;
      continue;
    }
    const ns = NAME_STATUS.exec(line);
    if (ns) {
      const status = ns[1];
      if ((status === "R" || status === "C") && ns[3]) {
        current.changes.push({
          status,
          path: unquoteGitPath(ns[3]),
          from: unquoteGitPath(ns[2]),
        });
      } else {
        current.changes.push({ status, path: unquoteGitPath(ns[2]) });
      }
      continue;
    }
    const num = NUMSTAT.exec(line);
    if (num) {
      current.changes.push({ status: "M", path: unquoteGitPath(num[1]) });
      continue;
    }
    skippedLines++;
  }
  return { commits, skippedLines };
}

/** Lockfiles, vendored and generated files: busy but not interesting. */
export const DEFAULT_EXCLUDES: readonly RegExp[] = [
  /(^|\/)(node_modules|vendor|third_party|dist|coverage|\.next)\//,
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|go\.sum|poetry\.lock|composer\.lock|Gemfile\.lock|Pipfile\.lock|uv\.lock)$/,
  /\.(min\.js|min\.css|map|snap)$/,
  /(^|\/)(CHANGELOG|CHANGES|HISTORY)(\.md)?$/i,
];

/** Conventional "fix(scope):", "Fix bug", "hotfix", "Revert …", "regression". */
export const FIX_PATTERN =
  /\b(fix(e[sd])?|bugs?|bugfix|hotfix|revert(ed|s)?|regression)\b/i;
/** Dependency bumps ("fix(deps): update …") are not bug fixes. */
const DEPENDENCY_PATTERN =
  /\((deps|deps-dev)\)|\bdependenc(y|ies)\b|\bbump(s|ed)?\b/i;

export function isFixSubject(subject: string) {
  return FIX_PATTERN.test(subject) && !DEPENDENCY_PATTERN.test(subject);
}

export interface GitLogImportOptions {
  id: string;
  name: string;
  /** Keep at most this many files (the most often changed). */
  maxFiles?: number;
  excludes?: readonly RegExp[];
}

export interface GitLogImportStats {
  commits: number;
  files: number;
  deletedFiles: number;
  excludedFiles: number;
  /** Files beyond `maxFiles`, dropped as the least active. */
  droppedFiles: number;
}

export type GitLogImportResult =
  | { ok: true; snapshot: RepoSnapshot; stats: GitLogImportStats }
  | { ok: false; reason: string };

export const DEFAULT_MAX_FILES = 3000;
/**
 * Height reference for imports (see RepoSnapshot.peakQuantile). On vite's
 * last year, the busiest file peaks ~6× above the 98th percentile; scaling to
 * the maximum left 13 % of files above the default water table, this ~40 %.
 */
export const IMPORT_PEAK_QUANTILE = 0.98;

/**
 * Parsed log → snapshot. Each commit's uplift is shared among the files it
 * touches (1/√n each), so a one-file fix counts fully and a 500-file
 * reformat barely registers. A file whose newest change is a deletion gets
 * `deletedAt` and vanishes from the terrain at that moment. The window is
 * the export's full span.
 */
export function snapshotFromGitLog(
  parsed: ParsedGitLog,
  opts: GitLogImportOptions,
): GitLogImportResult {
  const excludes = opts.excludes ?? DEFAULT_EXCLUDES;
  const maxFiles = opts.maxFiles ?? DEFAULT_MAX_FILES;
  const commits = parsed.commits
    .filter((c) => c.changes.length)
    .sort((a, b) => b.at - a.at); // newest first: renames resolve forwards

  if (!commits.length) {
    return {
      ok: false,
      reason: parsed.commits.length
        ? "The log has commits but no file lines. Export it with --name-status."
        : 'No commits found. Export with: git log --name-status --no-renames --format="%H%x09%at%x09%s"',
    };
  }

  // Old path → newer path, from renames seen so far (walking back in time).
  const alias = new Map<string, string>();
  const resolve = (p: string) => {
    let q = p;
    for (let i = 0; i < 50 && alias.has(q); i++) q = alias.get(q)!;
    return q;
  };
  const impulses = new Map<string, CommitImpulse[]>();
  const deletedAt = new Map<string, number>();
  const seen = new Set<string>();
  const excluded = new Set<string>();
  const isExcluded = (p: string) => excludes.some((re) => re.test(p));

  for (const c of commits) {
    const touched: string[] = [];
    for (const ch of c.changes) {
      if (ch.status === "R" && ch.from) {
        const cur = resolve(ch.path);
        alias.set(ch.from, cur);
        if (!isExcluded(cur)) touched.push(cur);
        seen.add(cur);
        continue;
      }
      const path = resolve(ch.path);
      if (isExcluded(path)) {
        excluded.add(path);
        continue;
      }
      if (ch.status === "D") {
        if (!seen.has(path)) deletedAt.set(path, c.at);
        seen.add(path);
        continue;
      }
      seen.add(path);
      touched.push(path);
    }
    if (!touched.length) continue;
    const weight = 1 / Math.sqrt(touched.length);
    const isFix = isFixSubject(c.subject);
    for (const p of new Set(touched)) {
      let list = impulses.get(p);
      if (!list) impulses.set(p, (list = []));
      list.push(
        isFix
          ? { timestamp: c.at, weight, isFix }
          : { timestamp: c.at, weight },
      );
    }
  }

  let paths = [...impulses.keys()];
  if (!paths.length) {
    return {
      ok: false,
      reason:
        "Every changed file was excluded (lockfiles, vendored or generated files).",
    };
  }
  let droppedFiles = 0;
  if (paths.length > maxFiles) {
    paths.sort(
      (a, b) =>
        impulses.get(b)!.length - impulses.get(a)!.length || (a < b ? -1 : 1),
    );
    droppedFiles = paths.length - maxFiles;
    paths = paths.slice(0, maxFiles);
  }

  const layout = layoutRepoTree(paths);
  let deletedFiles = 0;
  const files: RepoFileNode[] = paths.map((path) => {
    const history = impulses.get(path)!.reverse(); // chronological
    const pos = layout.positions.get(path)!;
    const del = deletedAt.get(path);
    if (del !== undefined) deletedFiles++;
    const node: RepoFileNode = {
      id: path,
      name: path.slice(path.lastIndexOf("/") + 1),
      directory: clusterOf(path),
      x: pos.x,
      z: pos.z,
      totalCommits: history.length,
      churnScore: computeChurnScore(history),
      lastUpdatedAt: history[history.length - 1].timestamp,
      commitHistory: history,
    };
    if (del !== undefined) node.deletedAt = del;
    return node;
  });

  const endAt = commits[0].at;
  const startAt = Math.min(commits[commits.length - 1].at, endAt - DAY_MS);
  const days = Math.max(1, Math.round((endAt - startAt) / DAY_MS));
  return {
    ok: true,
    snapshot: {
      id: opts.id,
      name: opts.name,
      description:
        `${commits.length.toLocaleString("en-US")} commits over ${days.toLocaleString("en-US")} days.` +
        (droppedFiles
          ? ` Showing the ${maxFiles.toLocaleString("en-US")} most active of ${(maxFiles + droppedFiles).toLocaleString("en-US")} files.`
          : ""),
      startAt,
      endAt,
      files,
      directories: layout.directories,
      peakQuantile: IMPORT_PEAK_QUANTILE,
    },
    stats: {
      commits: commits.length,
      files: files.length,
      deletedFiles,
      excludedFiles: excluded.size,
      droppedFiles,
    },
  };
}
