import { describe, expect, it } from "vitest";
import { computeFileStates, createFileStates } from "./elevation";
import {
  decodeGitLogBytes,
  isFixSubject,
  parseGitLog,
  snapshotFromGitLog,
  unquoteGitPath,
} from "./gitLog";
import { inspectFile } from "./inspect";
import { DAY_MS } from "./types";

const T0 = 1_700_000_000; // unix seconds
const day = (n: number) => T0 + n * 86_400;
const header = (hash: string, at: number, subject: string) =>
  `--${hash}\t${at}\t${subject}`;

/** Newest first, like `git log`. */
const SAMPLE = [
  header("c4c4c4c", day(30), "fix: crash in parser"),
  "",
  "M\tsrc/parser.ts",
  "D\tsrc/old.ts",
  header("b3b3b3b", day(20), "feat: add renderer"),
  "",
  "A\tsrc/render.ts",
  "M\tsrc/parser.ts",
  "M\tpnpm-lock.yaml",
  header("a2a2a2a", day(10), "Merge branch 'main'"),
  header("a1a1a1a", day(0), "initial commit"),
  "",
  "A\tsrc/parser.ts",
  "A\tsrc/old.ts",
  "A\tREADME.md",
].join("\n");

describe("parseGitLog", () => {
  it("reads headers and name-status lines", () => {
    const { commits, skippedLines } = parseGitLog(SAMPLE);
    expect(commits).toHaveLength(4);
    expect(skippedLines).toBe(0);
    expect(commits[0]).toMatchObject({
      hash: "c4c4c4c",
      at: day(30) * 1000,
      subject: "fix: crash in parser",
    });
    expect(commits[0].changes).toEqual([
      { status: "M", path: "src/parser.ts" },
      { status: "D", path: "src/old.ts" },
    ]);
    expect(commits[2].changes).toEqual([]); // merge: no diff
  });

  it("accepts headers without the -- prefix, CRLF and numstat lines", () => {
    const text = `abc1234\t${day(1)}\tfix(x): y\r\n\r\n3\t1\tsrc/a.ts\r\n-\t-\tlogo.png\r\n`;
    const { commits } = parseGitLog(text);
    expect(commits).toHaveLength(1);
    expect(commits[0].changes.map((c) => c.path)).toEqual([
      "src/a.ts",
      "logo.png",
    ]);
  });

  it("keeps rename sources and strips similarity scores", () => {
    const { commits } = parseGitLog(
      `${header("d5d5d5d", day(5), "move")}\nR087\tsrc/a.ts\tlib/a.ts\n`,
    );
    expect(commits[0].changes).toEqual([
      { status: "R", path: "lib/a.ts", from: "src/a.ts" },
    ]);
  });

  it("counts lines it cannot read", () => {
    const { commits, skippedLines } = parseGitLog(
      `warning: something\n${header("e6e6e6e", day(1), "x")}\nnonsense line\nM\ta.ts`,
    );
    expect(commits).toHaveLength(1);
    expect(skippedLines).toBe(2);
  });
});

describe("unquoteGitPath", () => {
  it("decodes git's C-style quoting", () => {
    expect(unquoteGitPath('"caf\\303\\251.ts"')).toBe("café.ts");
    expect(unquoteGitPath('"a \\"b\\".ts"')).toBe('a "b".ts');
    expect(unquoteGitPath("plain/path.ts")).toBe("plain/path.ts");
  });
});

describe("decodeGitLogBytes", () => {
  it("reads UTF-8 and the UTF-16 that Windows PowerShell writes", () => {
    const text = "M\tsrc/a.ts\n";
    const utf8 = new TextEncoder().encode("﻿" + text);
    expect(decodeGitLogBytes(utf8)).toBe(text);
    const u16 = new Uint8Array(2 + text.length * 2);
    u16.set([0xff, 0xfe]);
    for (let i = 0; i < text.length; i++) u16[2 + i * 2] = text.charCodeAt(i);
    expect(decodeGitLogBytes(u16)).toBe(text);
    expect(decodeGitLogBytes(u16.subarray(2))).toBe(text);
  });
});

describe("isFixSubject", () => {
  it("matches fix-like subjects only", () => {
    for (const s of [
      "fix(preview): close server",
      "Fixes #12",
      "hotfix for login",
      'Revert "feat: x"',
      "bug in parser",
    ])
      expect(isFixSubject(s), s).toBe(true);
    for (const s of [
      "feat: add prefix option",
      "debugging tools",
      "docs",
      "fix(deps): update all non-major dependencies",
      "chore: bump vite to 7.1",
    ])
      expect(isFixSubject(s), s).toBe(false);
  });
});

describe("snapshotFromGitLog", () => {
  const result = snapshotFromGitLog(parseGitLog(SAMPLE), {
    id: "t",
    name: "test",
  });
  if (!result.ok) throw new Error(result.reason);
  const { snapshot, stats } = result;
  const file = (id: string) => snapshot.files.find((f) => f.id === id)!;

  it("builds files from history, skipping lockfiles", () => {
    expect(snapshot.files.map((f) => f.id).sort()).toEqual([
      "README.md",
      "src/old.ts",
      "src/parser.ts",
      "src/render.ts",
    ]);
    expect(stats).toMatchObject({
      commits: 3,
      files: 4,
      deletedFiles: 1,
      excludedFiles: 1,
    });
  });

  it("spans the export and keeps histories chronological", () => {
    expect(snapshot.startAt).toBe(day(0) * 1000);
    expect(snapshot.endAt).toBe(day(30) * 1000);
    const parser = file("src/parser.ts");
    expect(parser.commitHistory.map((c) => c.timestamp)).toEqual([
      day(0) * 1000,
      day(20) * 1000,
      day(30) * 1000,
    ]);
    expect(parser.totalCommits).toBe(3);
    expect(parser.lastUpdatedAt).toBe(day(30) * 1000);
    expect(parser.commitHistory[2].isFix).toBe(true);
    expect(parser.directory).toBe("src");
  });

  it("shares a commit's uplift among the files it touches", () => {
    // Initial commit: 3 files; the fix: 1 file (the deletion carries none).
    expect(file("README.md").commitHistory[0].weight).toBeCloseTo(
      1 / Math.sqrt(3),
    );
    expect(file("src/parser.ts").commitHistory[2].weight).toBe(1);
  });

  it("removes deleted files from the terrain at their deletion", () => {
    const old = file("src/old.ts");
    expect(old.deletedAt).toBe(day(30) * 1000);
    const idx = snapshot.files.indexOf(old);
    const states = createFileStates(snapshot.files.length);
    computeFileStates(snapshot.files, day(29) * 1000, 0.05, 1, states);
    expect(states.heights[idx]).toBeGreaterThan(0);
    computeFileStates(snapshot.files, day(30) * 1000, 0.05, 1, states);
    expect(states.heights[idx]).toBe(0);
    const seen = inspectFile(old, day(31) * 1000, 0.05, 1, 0.1);
    expect(seen).toMatchObject({ exists: false, deleted: true, height: 0 });
  });

  it("follows renames back to the file's current path", () => {
    const text = [
      header("f2f2f2f", day(10), "edit"),
      "M\tlib/a.ts",
      header("f1f1f1f", day(5), "move"),
      "R100\tsrc/a.ts\tlib/a.ts",
      header("f0f0f0f", day(0), "add"),
      "A\tsrc/a.ts",
    ].join("\n");
    const r = snapshotFromGitLog(parseGitLog(text), { id: "r", name: "r" });
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.files.map((f) => f.id)).toEqual(["lib/a.ts"]);
    expect(r.snapshot.files[0].totalCommits).toBe(3);
  });

  it("keeps the most active files when over the cap", () => {
    const r = snapshotFromGitLog(parseGitLog(SAMPLE), {
      id: "c",
      name: "c",
      maxFiles: 1,
    });
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.files.map((f) => f.id)).toEqual(["src/parser.ts"]);
    expect(r.stats.droppedFiles).toBe(3);
  });

  it("explains empty or unusable logs", () => {
    const none = snapshotFromGitLog(parseGitLog("hello"), {
      id: "x",
      name: "x",
    });
    expect(none.ok).toBe(false);
    const noFiles = snapshotFromGitLog(
      parseGitLog(header("a1b2c3d", day(1), "x")),
      { id: "x", name: "x" },
    );
    expect(!noFiles.ok && noFiles.reason).toMatch(/--name-status/);
  });

  it("gives a window of at least a day", () => {
    const r = snapshotFromGitLog(
      parseGitLog(`${header("a1b2c3d", day(1), "x")}\nA\ta.ts`),
      { id: "x", name: "x" },
    );
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.endAt - r.snapshot.startAt).toBe(DAY_MS);
  });
});
