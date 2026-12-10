/**
 * `pnpm lean:record [id…] [--check]`
 *
 * Checks every bundled Formal Lab example with real Lean (Docker image from
 * `pnpm lean:image`) and writes the result to public/formal/<id>.json. The app
 * shows these recordings when no local runner is up, so they must be real
 * Lean output, never hand-written.
 *
 * Fails (exit 1) if any example has an error, a sorry, or a theorem that uses
 * an axiom beyond Lean's standard three: a bundled sample must verify.
 * --check runs the examples without writing anything.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { nonStandardAxioms } from "../src/core/formal/declarations";
import { FORMAL_EXAMPLES } from "../src/data/formalExamples";
import { imageAvailable, LEAN_IMAGE, runLean } from "./lean/runLean";

const OUT_DIR = join(process.cwd(), "public", "formal");

async function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const ids = args.filter((a) => !a.startsWith("--"));
  const examples = ids.length
    ? FORMAL_EXAMPLES.filter((e) => ids.includes(e.id))
    : FORMAL_EXAMPLES;
  if (ids.length && examples.length !== ids.length) {
    const known = new Set(FORMAL_EXAMPLES.map((e) => e.id));
    throw new Error(
      `Unknown example id(s): ${ids.filter((i) => !known.has(i)).join(", ")}`,
    );
  }
  if (!imageAvailable()) {
    throw new Error(
      `Docker image ${LEAN_IMAGE} not found. Start Docker, then run pnpm lean:image.`,
    );
  }
  if (!checkOnly) mkdirSync(OUT_DIR, { recursive: true });

  let failed = 0;
  for (const example of examples) {
    const check = await runLean(example.source);
    const messages = check.response.messages ?? [];
    const errors = messages.filter((m) => m.severity === "error");
    const sorries = check.response.sorries ?? [];
    const badAxioms = check.theorems.filter(
      (t) => t.axioms === null || nonStandardAxioms(t.axioms).length > 0,
    );
    const ok = errors.length === 0 && sorries.length === 0 && !badAxioms.length;
    if (!ok) failed += 1;

    console.log(
      `${ok ? "ok  " : "FAIL"} ${example.id.padEnd(20)} ${String(check.elapsedMs).padStart(6)} ms  ` +
        `${check.theorems.length} theorems, ${messages.length} messages`,
    );
    for (const m of errors)
      console.log(`     error ${m.pos.line}:${m.pos.column} ${m.data}`);
    for (const s of sorries)
      console.log(`     sorry ${s.pos?.line}: ${s.goal}`);
    for (const t of badAxioms)
      console.log(`     axioms ${t.name}: ${t.axioms?.join(", ") ?? "?"}`);
    for (const m of messages.filter((m) => m.severity !== "error"))
      console.log(
        `     ${m.severity} ${m.pos.line}: ${m.data.replace(/\n/g, " ").slice(0, 160)}`,
      );

    if (!checkOnly && ok) {
      writeFileSync(
        join(OUT_DIR, `${example.id}.json`),
        JSON.stringify(check) + "\n",
        "utf8",
      );
    }
  }
  if (failed) {
    console.error(`${failed} example(s) failed; nothing written for them.`);
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
