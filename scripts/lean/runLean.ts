/**
 * Run one Lean check inside a throwaway Docker container.
 *
 * Shared by `pnpm lean:serve` (live checks from the browser) and
 * `pnpm lean:record` (the recordings shipped with the bundled samples).
 *
 * Sandbox: no network, read-only root filesystem with a small /tmp, non-root
 * user, all capabilities dropped, no privilege escalation, and CPU / memory /
 * process limits. The container is killed when the time limit passes, so a
 * looping `#eval` or a runaway `decide` can't hang the runner.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  declaredTheorems,
  parseAxiomsMessage,
} from "../../src/core/formal/declarations";
import type {
  LeanCheck,
  LeanRunnerError,
  ReplCommandResponse,
  TheoremReport,
} from "../../src/core/formal/types";

export const LEAN_VERSION = "4.36.0";
export const LEAN_IMAGE = `data-stage-lean:${LEAN_VERSION}`;

export interface RunOptions {
  /** Kill the container after this long. */
  timeoutMs?: number;
  /** Cap on REPL stdout, so a huge `#eval` can't exhaust memory. */
  maxOutputBytes?: number;
}

const DEFAULTS: Required<RunOptions> = {
  timeoutMs: 20_000,
  maxOutputBytes: 8 * 1024 * 1024,
};

export class RunnerFailure extends Error {
  constructor(
    readonly kind: LeanRunnerError["kind"],
    message: string,
  ) {
    super(message);
  }
}

/** True when Docker answers and the Lean image exists. */
export function imageAvailable(): boolean {
  const r = spawnSync("docker", ["image", "inspect", LEAN_IMAGE], {
    stdio: "ignore",
    timeout: 15_000,
  });
  return r.status === 0;
}

function dockerArgs(name: string): string[] {
  return [
    "run",
    "--rm",
    "-i",
    "--name",
    name,
    "--network",
    "none",
    "--read-only",
    "--tmpfs",
    "/tmp:rw,size=64m",
    "--memory",
    "2g",
    "--memory-swap",
    "2g",
    "--cpus",
    "2",
    "--pids-limit",
    "128",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    LEAN_IMAGE,
  ];
}

/**
 * The REPL reads JSON requests separated by blank lines and answers each with
 * a JSON object, also separated by blank lines. Request 0 is the user's
 * source (env 0 afterwards); then, per theorem, `#print axioms` and `#check`.
 */
function buildInput(source: string, theorems: string[]): string {
  const requests: object[] = [{ cmd: source, infotree: "original" }];
  for (const name of theorems)
    requests.push(
      { cmd: `#print axioms ${name}`, env: 0 },
      { cmd: `#check ${name}`, env: 0 },
    );
  return requests.map((r) => JSON.stringify(r)).join("\n\n") + "\n\n";
}

/** Split the REPL's stdout into its JSON replies. */
export function splitReplOutput(stdout: string): unknown[] {
  return stdout
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => JSON.parse(chunk) as unknown);
}

export async function runLean(
  source: string,
  options: RunOptions = {},
): Promise<LeanCheck> {
  const { timeoutMs, maxOutputBytes } = { ...DEFAULTS, ...options };
  const theorems = declaredTheorems(source);
  const name = `formal-lab-${randomUUID().slice(0, 8)}`;
  const started = performance.now();

  const stdout = await new Promise<string>((resolve, reject) => {
    const child = spawn("docker", dockerArgs(name), {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let stderr = "";
    let failure: RunnerFailure | null = null;

    const kill = (f: RunnerFailure) => {
      failure ??= f;
      spawn("docker", ["kill", name], { stdio: "ignore", windowsHide: true });
      child.kill();
    };
    const timer = setTimeout(
      () =>
        kill(
          new RunnerFailure(
            "timeout",
            `Lean took longer than ${Math.round(timeoutMs / 1000)} s and was stopped.`,
          ),
        ),
      timeoutMs,
    );

    child.stdout.on("data", (b: Buffer) => {
      size += b.length;
      if (size > maxOutputBytes) {
        kill(
          new RunnerFailure(
            "internal",
            "Lean produced too much output (over 8 MB) and was stopped.",
          ),
        );
        return;
      }
      chunks.push(b);
    });
    child.stderr.on("data", (b: Buffer) => {
      if (stderr.length < 4000) stderr += b.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(
        new RunnerFailure(
          "unavailable",
          `Could not start Docker: ${err.message}`,
        ),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (failure) return reject(failure);
      if (code === 137) {
        // SIGKILL from the kernel: the container hit its memory limit.
        return reject(
          new RunnerFailure(
            "internal",
            "Lean ran out of memory (2 GB limit) and was stopped.",
          ),
        );
      }
      if (code !== 0 && size === 0) {
        return reject(
          new RunnerFailure(
            "unavailable",
            stderr.trim() || `docker exited with code ${code}`,
          ),
        );
      }
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    child.stdin.on("error", () => {
      // The container can exit before we finish writing (e.g. killed). The
      // close handler reports the real reason.
    });
    child.stdin.end(buildInput(source, theorems), "utf8");
  });

  const replies = splitReplOutput(stdout);
  if (replies.length === 0)
    throw new RunnerFailure("internal", "The Lean REPL returned nothing.");
  const first = replies[0] as ReplCommandResponse & { message?: string };
  if (typeof first.message === "string" && first.env === undefined) {
    // The REPL rejected the request itself (not a Lean error in the source).
    throw new RunnerFailure("internal", `Lean REPL: ${first.message}`);
  }

  const textOf = (i: number) =>
    (replies[i] as ReplCommandResponse | undefined)?.messages
      ?.map((m) => m.data)
      .join("\n") ?? "";
  const reports: TheoremReport[] = theorems.map((theorem, i) => {
    const signature = textOf(2 * i + 2)
      .replace(/\s+/g, " ")
      .trim();
    return {
      name: theorem,
      axioms: parseAxiomsMessage(textOf(2 * i + 1)),
      // An unknown name answers with an error, not "name … : type".
      signature: signature.startsWith(theorem) ? signature : null,
    };
  });

  return {
    leanVersion: LEAN_VERSION,
    source,
    elapsedMs: Math.round(performance.now() - started),
    response: first,
    theorems: reports,
  };
}
