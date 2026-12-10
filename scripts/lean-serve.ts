/**
 * `pnpm lean:serve` — the local Lean runner for Formal Lab.
 *
 * Data Stage is a static site, so it has no server of its own to run Lean.
 * This small HTTP server listens on 127.0.0.1 only and checks Lean source in
 * a sandboxed, throwaway Docker container per request (see lean/runLean.ts).
 *
 *   GET  /health  → { ok, leanVersion, image, imageReady }
 *   POST /verify  { source } → LeanCheck | LeanRunnerError
 *
 * One check runs at a time; up to MAX_QUEUE more wait. Browser origins are
 * limited to localhost unless LEAN_RUNNER_ORIGINS adds more (comma-separated).
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { LeanRunnerError } from "../src/core/formal/types";
import {
  imageAvailable,
  LEAN_IMAGE,
  LEAN_VERSION,
  runLean,
  RunnerFailure,
} from "./lean/runLean";

const PORT = Number(process.env.LEAN_RUNNER_PORT ?? 8787);
const HOST = "127.0.0.1";
const MAX_BODY_BYTES = 256 * 1024;
const MAX_QUEUE = 4;
const EXTRA_ORIGINS = (process.env.LEAN_RUNNER_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function allowedOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  if (EXTRA_ORIGINS.includes(origin)) return origin;
  try {
    const url = new URL(origin);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return local && url.protocol === "http:" ? origin : null;
  } catch {
    return null;
  }
}

function send(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  body: unknown,
) {
  const origin = allowedOrigin(req.headers.origin);
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Allow-Private-Network"] = "true";
  }
  res.writeHead(status, headers);
  res.end(body === null ? undefined : JSON.stringify(body));
}

function fail(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  kind: LeanRunnerError["kind"],
  error: string,
) {
  send(req, res, status, { kind, error } satisfies LeanRunnerError);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (b: Buffer) => {
      size += b.length;
      if (size > MAX_BODY_BYTES) {
        reject(new RunnerFailure("bad-request", "Source is over 256 KB."));
        req.destroy();
        return;
      }
      chunks.push(b);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

// Serialise checks: one Lean container at a time keeps timings predictable.
let chain: Promise<unknown> = Promise.resolve();
let waiting = 0;
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  waiting += 1;
  const run = chain.then(job, job);
  chain = run
    .catch(() => undefined)
    .finally(() => {
      waiting -= 1;
    });
  return run;
}

let imageReady = imageAvailable();

const server = createServer(async (req, res) => {
  // Requests from a page whose origin isn't allowed are refused outright;
  // requests with no Origin (curl, scripts on this machine) are fine.
  if (req.headers.origin && !allowedOrigin(req.headers.origin)) {
    return fail(req, res, 403, "bad-request", "Origin not allowed.");
  }
  const path = (req.url ?? "/").split("?")[0];

  if (req.method === "OPTIONS") return send(req, res, 204, null);

  if (req.method === "GET" && path === "/health") {
    if (!imageReady) imageReady = imageAvailable();
    return send(req, res, 200, {
      ok: imageReady,
      leanVersion: LEAN_VERSION,
      image: LEAN_IMAGE,
      imageReady,
    });
  }

  if (req.method === "POST" && path === "/verify") {
    if (waiting > MAX_QUEUE) {
      return fail(req, res, 503, "busy", "The runner is busy. Try again.");
    }
    try {
      const body = JSON.parse(await readBody(req)) as { source?: unknown };
      if (typeof body.source !== "string") {
        return fail(
          req,
          res,
          400,
          "bad-request",
          "Expected { source: string }.",
        );
      }
      const source = body.source;
      const check = await enqueue(() => runLean(source));
      const status = check.response.messages?.some(
        (m) => m.severity === "error",
      )
        ? "errors"
        : "clean";
      console.log(
        `${new Date().toISOString()} verify ${source.length} chars → ${status} in ${check.elapsedMs} ms`,
      );
      return send(req, res, 200, check);
    } catch (err) {
      if (err instanceof RunnerFailure) {
        const code =
          err.kind === "bad-request" ? 400 : err.kind === "timeout" ? 504 : 503;
        console.log(
          `${new Date().toISOString()} verify failed: ${err.message}`,
        );
        return fail(req, res, code, err.kind, err.message);
      }
      if (err instanceof SyntaxError) {
        return fail(req, res, 400, "bad-request", "Body is not valid JSON.");
      }
      console.error(err);
      return fail(req, res, 500, "internal", "Unexpected runner error.");
    }
  }

  fail(req, res, 404, "bad-request", "Not found.");
});

server.listen(PORT, HOST, () => {
  console.log(`Formal Lab Lean runner on http://${HOST}:${PORT}`);
  console.log(
    imageReady
      ? `Using ${LEAN_IMAGE} (no network, read-only, CPU/memory/time limits).`
      : `Image ${LEAN_IMAGE} not found: start Docker and run pnpm lean:image.`,
  );
});
