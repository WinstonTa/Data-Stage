/**
 * Export a proof document as a standalone LaTeX file (amsthm). Statements use
 * the same translation as the on-screen viewer; each proof is the list of
 * tactic steps with the goal Lean reported after each one.
 *
 * Lean names and tactic text are Unicode, so the file targets LuaLaTeX or
 * XeLaTeX (noted in its header).
 */
import type { Goal } from "./goals";
import type { ProofDocument, TheoremBlock } from "./proofDocument";
import { goalLatex, type StatementLatex, statementLatex } from "./statement";

/** Escape plain text for LaTeX text mode. */
export function escapeLatexText(s: string): string {
  return s.replace(/[\\{}#$%&_^~]/g, (c) =>
    c === "\\"
      ? "\\textbackslash{}"
      : c === "^"
        ? "\\textasciicircum{}"
        : c === "~"
          ? "\\textasciitilde{}"
          : `\\${c}`,
  );
}

/** Doc-comment prose: escape, keep blank-line paragraphs, `code` → \texttt. */
function prose(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((para) =>
      escapeLatexText(para.replace(/\s+/g, " ").trim()).replace(
        /`([^`]+)`/g,
        "\\texttt{$1}",
      ),
    )
    .filter(Boolean)
    .join("\n\n");
}

const joinAnd = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** "Let $m, n \in \mathbb{N}$. Suppose $0 < m$. Then $…$." */
export function statementSentence(st: StatementLatex): string {
  const parts: string[] = [];
  const vars = st.variables.filter((v) => !v.isProp);
  const props = st.variables.filter((v) => v.isProp);
  const lets = [
    ...vars.map((v) => `$${v.names.join(",\\, ")} \\in ${v.type}$`),
    ...props.map(
      (v) =>
        `$${v.names.join(",\\, ")}$ ${v.names.length > 1 ? "be propositions" : "be a proposition"}`,
    ),
  ];
  if (lets.length) parts.push(`Let ${joinAnd(lets)}.`);
  if (st.hypotheses.length)
    parts.push(`Suppose ${joinAnd(st.hypotheses.map((h) => `$${h.latex}$`))}.`);
  parts.push(
    parts.length ? `Then \\[ ${st.conclusion} \\]` : `\\[ ${st.conclusion} \\]`,
  );
  return parts.join(" ");
}

function goalBlock(goal: Goal, ns: readonly string[]): string {
  const g = goalLatex(goal, ns);
  const hyps = g.hyps.map((h) => `${h.names} : ${h.type}`).join(",\\; ");
  const head = g.caseName ? `\\text{(${escapeLatexText(g.caseName)})}\\; ` : "";
  return `\\[ ${head}${hyps ? `${hyps} \\;\\vdash\\; ` : "\\vdash\\; "}${g.target} \\]`;
}

function theoremLatex(t: TheoremBlock, ns: readonly string[]): string {
  const env = t.label === "Lemma" ? "lemma" : "theorem";
  const lines: string[] = [];
  lines.push(`\\begin{${env}}[\\texttt{${escapeLatexText(t.name)}}]`);
  if (t.doc) lines.push(prose(t.doc));
  lines.push(
    t.signature
      ? statementSentence(statementLatex(t.signature, ns))
      : "\\emph{(Statement unavailable: Lean did not report a signature.)}",
  );
  lines.push(`\\end{${env}}`);

  lines.push("\\begin{proof}");
  if (t.status !== "verified") {
    lines.push(
      `\\textbf{Not verified} (${escapeLatexText(t.status)}). The steps below are what Lean reported.`,
    );
  }
  const steps = t.steps.filter((s) => !s.inline);
  if (!steps.length && t.termProof) {
    lines.push(
      `By the term \\texttt{${escapeLatexText(t.termProof.replace(/\s+/g, " "))}}.`,
    );
  } else if (steps.length) {
    lines.push("\\begin{enumerate}");
    for (const s of steps) {
      const indent = s.depth ? `\\hspace*{${s.depth * 1.2}em}` : "";
      const caseName = s.goalsBefore[0]?.caseName;
      const label = caseName
        ? ` \\emph{(case ${escapeLatexText(caseName)})}`
        : "";
      lines.push(
        `  \\item ${indent}\\texttt{${escapeLatexText(s.tactic)}}${label}`,
      );
      if (s.errors?.length) {
        lines.push(
          `    \\textbf{Lean error:} ${escapeLatexText(s.errors[0].data.split("\n")[0])}`,
        );
      } else if (!s.hasChildren) {
        lines.push(
          s.goalsAfter.length
            ? `    ${goalBlock(s.goalsAfter[0], ns)}${
                s.goalsAfter.length > 1
                  ? ` \\emph{(+${s.goalsAfter.length - 1} more goal${s.goalsAfter.length > 2 ? "s" : ""})}`
                  : ""
              }`
            : "    Goal closed.",
        );
      }
    }
    lines.push("\\end{enumerate}");
  }
  lines.push("\\end{proof}");
  return lines.join("\n");
}

function codeBlock(text: string): string {
  return `\\begin{verbatim}\n${text.replace(/\\end\{verbatim\}/g, "\\end {verbatim}")}\n\\end{verbatim}`;
}

export function proofDocumentToLatex(doc: ProofDocument): string {
  const ns = doc.namespaces;
  const body: string[] = [];
  if (doc.title) body.push(`\\section*{${escapeLatexText(doc.title)}}`);
  if (doc.intro) body.push(prose(doc.intro));

  for (const b of doc.blocks) {
    if (b.kind === "heading") {
      if (b.title) body.push(`\\subsection*{${escapeLatexText(b.title)}}`);
      if (b.body) body.push(prose(b.body));
    } else if (b.kind === "definition") {
      body.push(
        `\\begin{definition}[\\texttt{${escapeLatexText(b.name)}}]${
          b.doc ? ` ${prose(b.doc)}` : ""
        }\n${codeBlock(b.text)}\n\\end{definition}`,
      );
    } else if (b.kind === "theorem") {
      body.push(theoremLatex(b, ns));
    } else if (b.output) {
      body.push(
        `\\paragraph{Evaluation.}\n${codeBlock(`${b.text}\n-- ${b.output.replace(/\n/g, "\n-- ")}`)}`,
      );
    }
  }

  const v = doc.verdict;
  body.push(
    v.verified
      ? `\\paragraph{} ${escapeLatexText(v.headline)} $\\blacksquare$`
      : `\\paragraph{} \\textbf{${escapeLatexText(v.headline)}}`,
  );

  return [
    "% Generated by Data Stage · Formal Lab from Lean output.",
    "% Compile with LuaLaTeX or XeLaTeX (Lean names and tactics use Unicode).",
    "\\documentclass{article}",
    "\\usepackage{amsmath,amssymb,amsthm,mathtools}",
    "\\usepackage{fontspec}",
    "\\newtheorem{theorem}{Theorem}",
    "\\newtheorem{lemma}[theorem]{Lemma}",
    "\\theoremstyle{definition}",
    "\\newtheorem{definition}{Definition}",
    // KaTeX-only highlight macro, harmless here.
    "\\providecommand{\\htmlClass}[2]{#2}",
    "\\begin{document}",
    body.join("\n\n"),
    "\\end{document}",
    "",
  ].join("\n");
}
