/**
 * Assemble one Lean check into a document: the file's own structure (module
 * docs, definitions, theorems, #eval output) with each theorem's signature,
 * proof steps, axioms and diagnostics, plus an overall verdict.
 *
 * The verdict is the only place that decides "verified", so the seal can
 * never show for code Lean didn't accept: any error, any sorry, or any axiom
 * beyond Lean's standard three fails it.
 */
import {
  type DeclItem,
  declaredNamespaces,
  nonStandardAxioms,
  outlineSource,
  referencedDeclarations,
} from "./declarations";
import { parseSignature, type Signature, topLevelIndex } from "./goals";
import {
  extractSteps,
  type ProofStep,
  rangeContains,
  SourceText,
} from "./proofSteps";
import type { LeanCheck, LeanMessage, ReplTacticNode } from "./types";

/**
 * "blocked": no error or sorry of its own, but it uses a declaration that
 * failed, so Lean stood `sorryAx` in for it.
 */
export type TheoremStatus =
  "verified" | "error" | "sorry" | "blocked" | "axiom" | "unchecked";

interface BlockBase {
  startLine: number;
  endLine: number;
  /** Messages Lean attached to these lines. */
  messages: LeanMessage[];
}

export interface HeadingBlock extends BlockBase {
  kind: "heading";
  level: number | null;
  title: string | null;
  body: string;
}

export interface DefinitionBlock extends BlockBase {
  kind: "definition";
  keyword: string;
  name: string;
  fullName: string;
  doc?: string;
  text: string;
  dependsOn: string[];
}

export interface TheoremBlock extends BlockBase {
  kind: "theorem";
  /** Lemma if another declaration in the file uses it. */
  label: "Theorem" | "Lemma";
  /** Shared counter across lemmas and theorems, from 1. */
  number: number;
  name: string;
  fullName: string;
  doc?: string;
  text: string;
  signature: Signature | null;
  steps: ProofStep[];
  /** For proofs written as a term (no tactics): the term after `:=`. */
  termProof: string | null;
  status: TheoremStatus;
  /** From `#print axioms`; null when Lean couldn't report them. */
  axioms: string[] | null;
  dependsOn: string[];
  /** Index of the first step an error points into, or null. */
  failedStep: number | null;
}

export interface EvalBlock extends BlockBase {
  kind: "eval";
  command: string;
  text: string;
  /** Lean's info output for the command, if any. */
  output: string | null;
}

export type DocumentBlock =
  HeadingBlock | DefinitionBlock | TheoremBlock | EvalBlock;

export interface Verdict {
  verified: boolean;
  theorems: number;
  verifiedTheorems: number;
  errors: number;
  sorries: number;
  /** Every axiom any theorem depends on. */
  axioms: string[];
  nonStandardAxioms: string[];
  /** One line for the seal or the failure banner. */
  headline: string;
}

export interface ProofDocument {
  title: string | null;
  intro: string;
  blocks: DocumentBlock[];
  /** Namespaces to strip from displayed names. */
  namespaces: string[];
  messages: LeanMessage[];
  /** Messages that fall outside every block (e.g. a parse error at the end). */
  looseMessages: LeanMessage[];
  verdict: Verdict;
  leanVersion: string;
  elapsedMs: number;
}

const SORRY_WARNING = /declaration uses [`']sorry[`']/;

function rootStartLine(n: ReplTacticNode): number | null {
  if (n.node) return n.node.stx.range.start.line;
  for (const c of n.children ?? []) {
    const l = rootStartLine(c);
    if (l !== null) return l;
  }
  return null;
}

type LineSpan = { startLine: number; endLine: number };
const lineIn = (line: number, b: LineSpan) =>
  line >= b.startLine && line <= b.endLine;
const inBlock = (m: LeanMessage, b: LineSpan) => lineIn(m.pos.line, b);

export function buildProofDocument(check: LeanCheck): ProofDocument {
  const { source, response } = check;
  const text = new SourceText(source);
  const outline = outlineSource(source);
  const namespaces = declaredNamespaces(source);
  const messages = response.messages ?? [];
  const sorries = response.sorries ?? [];
  const reports = new Map(check.theorems.map((t) => [t.name, t]));
  const decls = outline.filter((i): i is DeclItem => i.kind === "declaration");

  // Infotree roots belong to the declaration whose lines contain them.
  const rootsByDecl = new Map<DeclItem, ReplTacticNode[]>();
  for (const root of response.infotree ?? []) {
    const line = rootStartLine(root);
    const decl = decls.find(
      (d) => line !== null && line >= d.startLine && line <= d.endLine,
    );
    if (decl) rootsByDecl.set(decl, [...(rootsByDecl.get(decl) ?? []), root]);
  }

  let title: string | null = null;
  let intro = "";
  const blocks: DocumentBlock[] = [];
  let number = 0;

  /** Declarations that failed (error or sorry), by full name. */
  const broken = new Set<string>();
  for (const item of outline) {
    if (item.kind === "doc") {
      if (title === null && !blocks.length && item.level === 1) {
        title = item.title;
        intro = item.body;
        continue;
      }
      blocks.push({
        kind: "heading",
        level: item.level,
        title: item.title,
        body: item.body,
        startLine: item.startLine,
        endLine: item.endLine,
        messages: messages.filter((m) => inBlock(m, item)),
      });
      continue;
    }

    const own = messages.filter((m) => inBlock(m, item));
    if (item.kind === "command") {
      const output = own
        .filter((m) => m.severity === "info")
        .map((m) => m.data)
        .join("\n");
      blocks.push({
        kind: "eval",
        command: item.command,
        text: item.text,
        output: output || null,
        startLine: item.startLine,
        endLine: item.endLine,
        messages: own,
      });
      continue;
    }

    const others = decls.filter((d) => d !== item);
    const dependsOn = referencedDeclarations(item.text, others);
    const ownSorry =
      sorries.some((s) => s.pos && lineIn(s.pos.line, item)) ||
      own.some((m) => SORRY_WARNING.test(m.data));
    if (item.keyword !== "theorem" && item.keyword !== "lemma") {
      if (ownSorry || own.some((m) => m.severity === "error"))
        broken.add(item.fullName);
      blocks.push({
        kind: "definition",
        keyword: item.keyword,
        name: item.name,
        fullName: item.fullName,
        ...(item.doc ? { doc: item.doc } : {}),
        text: item.text,
        dependsOn,
        startLine: item.startLine,
        endLine: item.endLine,
        messages: own,
      });
      continue;
    }

    const report = reports.get(item.fullName);
    const steps = extractSteps(rootsByDecl.get(item) ?? [], text);
    const errors = own.filter((m) => m.severity === "error");
    const usesSorryAx = !!report?.axioms?.includes("sorryAx");
    const axioms = report?.axioms ?? null;
    const status: TheoremStatus = errors.length
      ? "error"
      : ownSorry
        ? "sorry"
        : usesSorryAx
          ? dependsOn.some((d) => broken.has(d))
            ? "blocked"
            : "sorry"
          : axioms === null
            ? "unchecked"
            : nonStandardAxioms(axioms).length
              ? "axiom"
              : "verified";
    if (status === "error" || status === "sorry" || status === "blocked")
      broken.add(item.fullName);

    // Attach each error to the innermost step containing it.
    let failedStep: number | null = null;
    for (const err of errors) {
      let best: ProofStep | null = null;
      for (const s of steps) {
        if (!rangeContains(s.range, err.pos)) continue;
        if (!best || s.depth >= best.depth) best = s;
      }
      if (best) {
        best.errors = [...(best.errors ?? []), err];
        if (failedStep === null || best.index < failedStep)
          failedStep = best.index;
      }
    }

    let termProof: string | null = null;
    if (!steps.length) {
      const at = topLevelIndex(item.text, ":=");
      if (at >= 0) termProof = item.text.slice(at + 2).trim();
    }

    number += 1;
    blocks.push({
      kind: "theorem",
      label: "Theorem",
      number,
      name: item.name,
      fullName: item.fullName,
      ...(item.doc ? { doc: item.doc } : {}),
      text: item.text,
      signature: report?.signature
        ? parseSignature(report.signature, item.fullName)
        : null,
      steps,
      termProof,
      status,
      axioms,
      dependsOn,
      failedStep,
      startLine: item.startLine,
      endLine: item.endLine,
      messages: own,
    });
  }

  // A theorem another declaration relies on reads as a lemma.
  const used = new Set(
    blocks.flatMap((b) =>
      b.kind === "theorem" || b.kind === "definition" ? b.dependsOn : [],
    ),
  );
  for (const b of blocks)
    if (b.kind === "theorem" && used.has(b.fullName)) b.label = "Lemma";

  const looseMessages = messages.filter(
    (m) => !blocks.some((b) => inBlock(m, b)),
  );
  const theorems = blocks.filter(
    (b): b is TheoremBlock => b.kind === "theorem",
  );
  const axioms = [...new Set(theorems.flatMap((t) => t.axioms ?? []))].sort();
  const errorCount = messages.filter((m) => m.severity === "error").length;
  const sorryCount = Math.max(
    sorries.length,
    messages.filter((m) => SORRY_WARNING.test(m.data)).length,
  );
  const verifiedTheorems = theorems.filter(
    (t) => t.status === "verified",
  ).length;
  const odd = nonStandardAxioms(axioms).filter((a) => a !== "sorryAx");
  const verified =
    errorCount === 0 &&
    sorryCount === 0 &&
    theorems.length > 0 &&
    verifiedTheorems === theorems.length;

  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  let headline: string;
  if (verified) {
    headline = `Verified by Lean ${check.leanVersion} · ${plural(theorems.length, "theorem")} · 0 sorries · ${
      axioms.length ? "standard axioms only" : "no axioms"
    }`;
  } else if (!theorems.length && errorCount === 0) {
    headline = "No theorems to verify";
  } else {
    const parts = [
      errorCount ? plural(errorCount, "error") : "",
      sorryCount
        ? `${sorryCount} ${sorryCount === 1 ? "sorry" : "sorries"}`
        : "",
      odd.length ? `non-standard axioms: ${odd.join(", ")}` : "",
      theorems.length
        ? `${verifiedTheorems} of ${theorems.length} theorems verified`
        : "",
    ].filter(Boolean);
    headline = `Not verified · ${parts.join(" · ")}`;
  }

  return {
    title,
    intro,
    blocks,
    namespaces,
    messages,
    looseMessages,
    verdict: {
      verified,
      theorems: theorems.length,
      verifiedTheorems,
      errors: errorCount,
      sorries: sorryCount,
      axioms,
      nonStandardAxioms: odd,
      headline,
    },
    leanVersion: check.leanVersion,
    elapsedMs: check.elapsedMs,
  };
}

/** Steps a reader sees by default: not the inline side proofs. */
export function visibleSteps(block: TheoremBlock): ProofStep[] {
  return block.steps.filter((s) => !s.inline);
}
