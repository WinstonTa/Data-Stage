"use client";

import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  FileWarning,
  ShieldAlert,
  Unlink,
} from "lucide-react";
import { Fragment, type ReactNode, useMemo, useState } from "react";
import type { Goal } from "@/core/formal/goals";
import {
  buildProofDocument,
  type DefinitionBlock,
  type EvalBlock,
  type ProofDocument,
  type TheoremBlock,
  type TheoremStatus,
  visibleSteps,
} from "@/core/formal/proofDocument";
import type { ProofStep } from "@/core/formal/proofSteps";
import { goalLatex, statementLatex } from "@/core/formal/statement";
import type { FormalWorkspace } from "@/core/formal/types";
import { cn } from "@/lib/utils";
import { useFormalStore } from "@/stores/useFormalStore";
import { TeX } from "./TeX";

/** Paragraphs from a doc comment; `code` spans become <code>. */
export function Prose({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return (
    <>
      {paras.map((p, i) => (
        <p key={i} className={cn("leading-relaxed", className)}>
          {p.split(/(`[^`]+`)/).map((part, j) =>
            part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
              <code
                key={j}
                className="rounded bg-stone-200/70 px-1 font-mono text-[0.85em]"
              >
                {part.slice(1, -1)}
              </code>
            ) : (
              <Fragment key={j}>{part}</Fragment>
            ),
          )}
        </p>
      ))}
    </>
  );
}

const join = (items: ReactNode[]) =>
  items.map((item, i) => (
    <Fragment key={i}>
      {i === 0 ? null : i === items.length - 1 ? " and " : ", "}
      {item}
    </Fragment>
  ));

export function Statement({
  block,
  namespaces,
}: {
  block: TheoremBlock;
  namespaces: string[];
}) {
  if (!block.signature)
    return (
      <p className="text-stone-500 italic">
        Statement unavailable: Lean did not report a signature.
      </p>
    );
  const st = statementLatex(block.signature, namespaces);
  const lets = [
    ...st.variables
      .filter((v) => !v.isProp)
      .map((v) => (
        <TeX
          key={v.names.join()}
          math={`${v.names.join(",\\, ")} \\in ${v.type}`}
        />
      )),
    ...st.variables
      .filter((v) => v.isProp)
      .map((v) => (
        <Fragment key={v.names.join()}>
          <TeX math={v.names.join(",\\, ")} />{" "}
          {v.names.length > 1 ? "be propositions" : "be a proposition"}
        </Fragment>
      )),
  ];
  const hyps = st.hypotheses.map((h, i) => <TeX key={i} math={h.latex} />);
  return (
    <div className="italic">
      {lets.length ? <>Let {join(lets)}. </> : null}
      {hyps.length ? <>Suppose {join(hyps)}. </> : null}
      {lets.length || hyps.length ? "Then" : null}
      <TeX display math={st.conclusion} className="not-italic" />
    </div>
  );
}

export const STATUS: Record<
  TheoremStatus,
  { label: string; className: string; icon: typeof CircleCheck }
> = {
  verified: {
    label: "verified",
    className: "bg-emerald-100 text-emerald-800",
    icon: CircleCheck,
  },
  error: {
    label: "error",
    className: "bg-rose-100 text-rose-800",
    icon: CircleAlert,
  },
  sorry: {
    label: "sorry",
    className: "bg-amber-100 text-amber-900",
    icon: FileWarning,
  },
  blocked: {
    label: "uses a failed proof",
    className: "bg-stone-200 text-stone-700",
    icon: Unlink,
  },
  axiom: {
    label: "non-standard axiom",
    className: "bg-rose-100 text-rose-800",
    icon: ShieldAlert,
  },
  unchecked: {
    label: "axioms unchecked",
    className: "bg-stone-200 text-stone-700",
    icon: CircleDashed,
  },
};

function GoalView({
  goal,
  previous,
  namespaces,
  full,
}: {
  goal: Goal;
  previous?: Goal;
  namespaces: string[];
  full: boolean;
}) {
  const g = goalLatex(goal, namespaces, previous);
  return (
    <div className="font-sans text-[0.95rem]">
      {full && g.hyps.length ? (
        <ul className="mb-1 flex flex-wrap gap-x-5 gap-y-0.5 text-stone-600">
          {g.hyps.map((h, i) => (
            <li
              key={i}
              className={cn(
                h.isNew && "rounded bg-sky-100 px-1 text-stone-900",
              )}
            >
              <TeX math={`${h.names} : ${h.type}`} />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-baseline gap-2">
        <span className="text-stone-400">⊢</span>
        <TeX math={g.target} />
      </div>
    </div>
  );
}

function StepRow({
  step,
  number,
  showCase,
  selected,
  onSelect,
  namespaces,
}: {
  step: ProofStep;
  number: number;
  showCase: boolean;
  selected: boolean;
  onSelect: () => void;
  namespaces: string[];
}) {
  const before = step.goalsBefore[0];
  const after = step.goalsAfter[0];
  return (
    <li style={{ paddingLeft: `${step.depth * 1.4}rem` }}>
      {showCase && before?.caseName ? (
        <div className="mt-2 mb-0.5 font-sans text-xs font-semibold tracking-wide text-stone-500 uppercase">
          Case {before.caseName}
        </div>
      ) : null}
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={selected}
        className={cn(
          "group block w-full rounded-md px-2 py-1 text-left transition-colors",
          selected ? "bg-amber-50 ring-1 ring-amber-200" : "hover:bg-stone-100",
          step.errors?.length && "bg-rose-50 ring-1 ring-rose-200",
        )}
      >
        <div className="flex items-baseline gap-2">
          <span className="w-5 shrink-0 text-right font-sans text-xs text-stone-400 tabular-nums">
            {number}
          </span>
          <code className="font-mono text-[0.82rem] break-words text-indigo-900">
            {step.tactic}
          </code>
        </div>
        <div className="pl-7">
          {step.errors?.length ? (
            <pre className="mt-1 font-mono text-xs whitespace-pre-wrap text-rose-800">
              {step.errors[0].data}
            </pre>
          ) : step.hasChildren ? null : after ? (
            <GoalView
              goal={after}
              previous={before}
              namespaces={namespaces}
              full={selected}
            />
          ) : (
            <span className="font-sans text-xs text-emerald-700">
              goal closed
            </span>
          )}
          {step.goalsAfter.length > 1 && !step.hasChildren ? (
            <span className="font-sans text-xs text-stone-500">
              +{step.goalsAfter.length - 1} more goal
              {step.goalsAfter.length > 2 ? "s" : ""}
            </span>
          ) : null}
          {selected && step.rewrites && step.rewrites.length > 1 ? (
            <ol className="mt-2 space-y-1 border-l-2 border-amber-200 pl-3">
              {step.rewrites.map((r, i) => (
                <li key={i}>
                  <code className="font-mono text-xs text-stone-500">
                    rw {r.rule}
                  </code>
                  {r.goalsAfter[0] ? (
                    <GoalView
                      goal={r.goalsAfter[0]}
                      previous={
                        i === 0 ? before : step.rewrites![i - 1].goalsAfter[0]
                      }
                      namespaces={namespaces}
                      full={false}
                    />
                  ) : (
                    <span className="block font-sans text-xs text-emerald-700">
                      goal closed
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </button>
    </li>
  );
}

function TheoremView({
  block,
  doc,
  workspace,
}: {
  block: TheoremBlock;
  doc: ProofDocument;
  workspace: FormalWorkspace;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const status = STATUS[block.status];
  const steps = visibleSteps(block);
  const select = (step: ProofStep) => {
    setSelected((cur) => (cur === step.index ? null : step.index));
    useFormalStore.getState().revealRange(workspace, step.range);
  };
  return (
    <article className="space-y-2">
      <header className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-bold">
          {block.label} {block.number}
        </span>
        <span className="text-stone-600">({block.name}).</span>
        <span
          className={cn(
            "ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-sans text-[11px] font-medium",
            status.className,
          )}
        >
          <status.icon className="size-3" />
          {status.label}
        </span>
      </header>
      {block.doc ? <Prose text={block.doc} className="text-stone-700" /> : null}
      <Statement block={block} namespaces={doc.namespaces} />
      <div>
        <span className="italic">Proof.</span>{" "}
        {steps.length === 0 ? (
          block.termProof ? (
            <>
              By the term{" "}
              <code className="font-mono text-[0.85em] text-indigo-900">
                {block.termProof.replace(/\s+/g, " ")}
              </code>
              .
            </>
          ) : (
            <span className="text-stone-500">(no proof steps reported)</span>
          )
        ) : null}
        {steps.length ? (
          <ol className="mt-1 space-y-0.5">
            {steps.map((s, i) => {
              const prevCase = steps[i - 1]?.goalsBefore[0]?.caseName;
              return (
                <StepRow
                  key={s.index}
                  step={s}
                  number={i + 1}
                  showCase={
                    !!s.goalsBefore[0]?.caseName &&
                    s.goalsBefore[0].caseName !== prevCase
                  }
                  selected={selected === s.index}
                  onSelect={() => select(s)}
                  namespaces={doc.namespaces}
                />
              );
            })}
          </ol>
        ) : null}
        <div className="text-right">
          {block.status === "verified" ? (
            <span aria-label="end of proof">∎</span>
          ) : (
            <span className="font-sans text-xs text-rose-700">
              proof incomplete
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

function DefinitionView({ block }: { block: DefinitionBlock }) {
  return (
    <article className="space-y-1.5">
      <p>
        <span className="font-bold">Definition</span>{" "}
        <span className="text-stone-600">({block.name}).</span>
      </p>
      {block.doc ? <Prose text={block.doc} /> : null}
      <pre className="overflow-x-auto rounded-md bg-stone-100 px-3 py-2 font-mono text-[0.78rem] leading-relaxed text-stone-800">
        {block.text}
      </pre>
    </article>
  );
}

function EvalView({ block }: { block: EvalBlock }) {
  return (
    <div className="overflow-x-auto rounded-md border border-stone-200 font-mono text-[0.78rem]">
      <div className="bg-stone-100 px-3 py-1.5 text-stone-700">
        {block.text}
      </div>
      <pre className="px-3 py-1.5 text-emerald-800">
        {block.output ?? "(no output)"}
      </pre>
    </div>
  );
}

/** The typeset document for the last Lean check of a workspace. */
export function AcademicProofViewer({
  workspace,
}: {
  workspace: FormalWorkspace;
}) {
  const result = useFormalStore((s) => s[workspace].result);
  const source = useFormalStore((s) => s[workspace].source);
  const status = useFormalStore((s) => s[workspace].status);

  const doc = useMemo(() => {
    if (!result) return null;
    try {
      return buildProofDocument(result.check);
    } catch (err) {
      console.error("Formal Lab: could not build the proof document", err);
      return null;
    }
  }, [result]);

  if (!result || !doc)
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-slate-500">
        {status === "loading"
          ? "Loading the recorded Lean run…"
          : result
            ? "Lean's output could not be typeset."
            : "Not checked yet. Press Verify (Ctrl+Enter) to check this file with Lean."}
      </div>
    );

  const stale = result.check.source !== source;
  return (
    <div
      className={cn(
        "mx-auto max-w-3xl space-y-6 rounded-sm bg-[#fbfaf6] px-8 py-8 font-serif text-[1.02rem] text-stone-900 shadow-xl shadow-black/40 transition-opacity sm:px-12",
        "[&_.fl-changed]:rounded-sm [&_.fl-changed]:bg-amber-200/80 [&_.fl-changed]:shadow-[0_0_0_2px_rgba(253,230,138,0.8)]",
        stale && "opacity-55",
      )}
    >
      {doc.title ? (
        <h2 className="text-center text-2xl leading-snug font-semibold">
          {doc.title}
        </h2>
      ) : null}
      {doc.intro ? (
        <div className="space-y-2 text-stone-700">
          <Prose text={doc.intro} />
        </div>
      ) : null}
      {doc.blocks.map((b) => {
        const key = `${b.kind}-${b.startLine}`;
        if (b.kind === "heading")
          return (
            <section key={key} className="space-y-1.5 pt-2">
              {b.title ? (
                <h3 className="text-lg font-semibold">{b.title}</h3>
              ) : null}
              {b.body ? (
                <Prose text={b.body} className="text-stone-700" />
              ) : null}
            </section>
          );
        if (b.kind === "definition")
          return <DefinitionView key={key} block={b} />;
        if (b.kind === "eval") return <EvalView key={key} block={b} />;
        return (
          <TheoremView key={key} block={b} doc={doc} workspace={workspace} />
        );
      })}
      {doc.looseMessages.length ? (
        <section className="space-y-1 font-sans text-sm">
          <h3 className="font-semibold text-stone-700">Other Lean messages</h3>
          {doc.looseMessages.map((m, i) => (
            <pre
              key={i}
              className={cn(
                "rounded px-2 py-1 font-mono text-xs whitespace-pre-wrap",
                m.severity === "error"
                  ? "bg-rose-50 text-rose-800"
                  : "bg-stone-100 text-stone-700",
              )}
            >
              line {m.pos.line}: {m.data}
            </pre>
          ))}
        </section>
      ) : null}
    </div>
  );
}
