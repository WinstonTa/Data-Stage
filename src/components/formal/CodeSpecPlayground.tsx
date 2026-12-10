"use client";

import { useMemo } from "react";
import {
  buildPlayground,
  type PlaygroundEval,
  splitSpecImpl,
} from "@/core/formal/codePlayground";
import type { LeanValue } from "@/core/formal/leanValue";
import type { ProofDocument, TheoremBlock } from "@/core/formal/proofDocument";
import type { FormalWorkspace } from "@/core/formal/types";
import { getFormalExample } from "@/data/formalExamples";
import { cn } from "@/lib/utils";
import { useFormalStore } from "@/stores/useFormalStore";
import { Prose, STATUS, Statement } from "./AcademicProofViewer";
import { useExampleRecording } from "./formalActions";
import { LeanProofEditor } from "./LeanProofEditor";
import { StateMachineDiagram } from "./StateMachineDiagram";
import { StepChart } from "./StepChart";
import {
  StudioToolbar,
  useCheckedDocument,
  useIsCurrent,
  useVerifyShortcut,
  VerdictBar,
} from "./StudioChrome";

const WS: FormalWorkspace = "code";

function Card({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-slate-800 bg-slate-900/70 p-4",
        className,
      )}
    >
      <h2 className="mb-3 text-xs font-semibold tracking-wide text-slate-400 uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

function TheoremRow({
  block,
  doc,
}: {
  block: TheoremBlock;
  doc: ProofDocument;
}) {
  const status = STATUS[block.status];
  return (
    <li className="space-y-1 border-t border-slate-800 pt-3 first:border-0 first:pt-0">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="font-mono text-sm text-cyan-200 hover:underline"
          onClick={() =>
            useFormalStore.getState().revealRange(WS, {
              start: { line: block.startLine, column: 0 },
              end: { line: block.startLine, column: 10_000 },
            })
          }
        >
          {block.name}
        </button>
        <span
          className={cn(
            "ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
            status.className,
          )}
        >
          <status.icon className="size-3" />
          {status.label}
        </span>
      </div>
      {block.doc ? <p className="text-xs text-slate-400">{block.doc}</p> : null}
      <div className="text-sm text-slate-200 [&_.italic]:not-italic">
        <Statement block={block} namespaces={doc.namespaces} />
      </div>
      {block.status === "error" ? (
        <pre className="max-h-32 overflow-auto rounded-md bg-rose-950/50 px-2 py-1.5 font-mono text-[11px] whitespace-pre-wrap text-rose-200">
          {block.messages.find((m) => m.severity === "error")?.data ??
            "Lean reported an error here."}
        </pre>
      ) : null}
    </li>
  );
}

function ValueView({ value }: { value: LeanValue }) {
  if (value.kind === "struct")
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
        {value.fields.map((f) => (
          <div key={f.name} className="contents">
            <dt className="text-slate-500">{f.name}</dt>
            <dd className="text-emerald-200 tabular-nums">
              {f.value.kind === "num" ? (
                f.value.text
              ) : (
                <ValueView value={f.value} />
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  return <span className="text-emerald-200">{render(value)}</span>;
}

function render(v: LeanValue): string {
  switch (v.kind) {
    case "num":
      return v.text;
    case "str":
      return JSON.stringify(v.value);
    case "ctor":
      return [v.short, ...v.args.map((a) => render(a))].join(" ");
    case "list":
      return `${v.array ? "#" : ""}[${v.items.map(render).join(", ")}]`;
    case "tuple":
      return `(${v.items.map(render).join(", ")})`;
    case "struct":
      return `{ ${v.fields.map((f) => `${f.name} := ${render(f.value)}`).join(", ")} }`;
  }
}

function EvalRow({ e }: { e: PlaygroundEval }) {
  return (
    <li className="overflow-hidden rounded-lg border border-slate-800 font-mono text-xs">
      <pre className="overflow-x-auto bg-slate-950/60 px-3 py-1.5 whitespace-pre-wrap text-slate-400">
        {e.block.text}
      </pre>
      <div className="overflow-x-auto px-3 py-2">
        {e.trace ? (
          <span className="text-emerald-200">{e.trace.join(" → ")}</span>
        ) : e.value ? (
          <ValueView value={e.value} />
        ) : (
          <pre className="whitespace-pre-wrap text-slate-300">
            {e.block.output ?? "(no output)"}
          </pre>
        )}
      </div>
    </li>
  );
}

function Results() {
  const doc = useCheckedDocument(WS);
  const current = useIsCurrent(WS);
  const status = useFormalStore((s) => s[WS].status);
  const playground = useMemo(() => (doc ? buildPlayground(doc) : null), [doc]);

  if (!doc || !playground)
    return (
      <p className="p-8 text-center text-sm text-slate-500">
        {status === "loading"
          ? "Loading the recorded Lean run…"
          : "Not checked yet. Press Verify (Ctrl+Enter) to check this file with Lean."}
      </p>
    );

  const defsIn = (title: RegExp) =>
    playground.sections
      .filter((s) => s.title && title.test(s.title))
      .flatMap((s) => s.blocks)
      .filter((b) => b.kind === "definition")
      .map((b) => (b.kind === "definition" ? b.name : ""));
  const spec = defsIn(/^Specification/i);
  const impl = defsIn(/^Implementation/i);
  const steps = playground.evals.find((e) => e.steps)?.steps ?? null;

  return (
    <div
      className={cn(
        "mx-auto max-w-3xl space-y-4 transition-opacity",
        !current && "opacity-55",
      )}
    >
      {doc.title ? (
        <header>
          <h2 className="text-lg font-semibold text-slate-50">{doc.title}</h2>
          {doc.intro ? (
            <div className="mt-1 space-y-2 text-sm text-slate-400">
              <Prose text={doc.intro} />
            </div>
          ) : null}
        </header>
      ) : null}
      {spec.length || impl.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["Specification", spec],
            ["Implementation", impl],
          ].map(([label, names]) => (
            <div
              key={label as string}
              className="rounded-lg border border-slate-800 px-3 py-2"
            >
              <div className="text-[11px] tracking-wide text-slate-500 uppercase">
                {label}
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-xs text-slate-200">
                {(names as string[]).map((n) => (
                  <span key={n} className="rounded bg-slate-800 px-1.5 py-0.5">
                    {n}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <Card title="Spec check · what Lean proved">
        <ul className="space-y-3">
          {playground.theorems.map((t) => (
            <TheoremRow key={t.fullName} block={t} doc={doc} />
          ))}
        </ul>
      </Card>
      {playground.machine ? (
        <Card title="State machine · from #eval">
          <StateMachineDiagram
            key={playground.trace?.join() ?? ""}
            layout={playground.machine}
            trace={playground.trace}
          />
        </Card>
      ) : null}
      {steps ? (
        <Card title="Step counts · from #eval">
          <StepChart table={steps} />
        </Card>
      ) : null}
      {playground.evals.length ? (
        <Card title="#eval results">
          <ul className="space-y-2">
            {playground.evals.map((e) => (
              <EvalRow key={e.block.startLine} e={e} />
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function EditorPane({
  title,
  hint,
  part,
  className,
}: {
  title: string;
  hint: string;
  part?: "spec" | "impl";
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn("flex min-h-0 flex-col", className)}
    >
      <p className="flex items-baseline gap-2 border-b border-slate-800/70 px-4 py-1.5 text-xs">
        <span className="font-semibold tracking-wide text-slate-300 uppercase">
          {title}
        </span>
        <span className="truncate text-slate-500">{hint}</span>
      </p>
      <div className="min-h-0 flex-1">
        <LeanProofEditor workspace={WS} part={part} label={title} />
      </div>
    </section>
  );
}

/** Workspace C: spec and implementation editors, Lean's verdict and evals. */
export function CodeSpecPlayground() {
  const exampleId = useFormalStore((s) => s[WS].exampleId);
  const hasSplit = useFormalStore((s) => splitSpecImpl(s[WS].source) !== null);
  useExampleRecording(WS);
  useVerifyShortcut(WS);
  const example = exampleId ? getFormalExample(exampleId) : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <StudioToolbar workspace={WS} pickerLabel="Code template" />
      <VerdictBar workspace={WS} />
      <div className="grid min-h-0 flex-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
        <div className="flex min-h-0 flex-col border-b border-slate-800 lg:border-r lg:border-b-0">
          {hasSplit ? (
            <>
              <EditorPane
                title="Specification"
                hint="the obviously-correct reference"
                part="spec"
                className="flex-[2] border-b border-slate-800"
              />
              <EditorPane
                title="Implementation & proofs"
                hint="the fast version, and Lean's proof they agree"
                part="impl"
                className="flex-[3]"
              />
            </>
          ) : (
            <EditorPane
              title="Lean source"
              hint={
                example?.summary ??
                "add a /-! ## Implementation -/ heading to split the editor"
              }
              className="flex-1"
            />
          )}
        </div>
        <div className="min-h-0 overflow-y-auto bg-slate-950 p-4 sm:p-6">
          <Results />
        </div>
      </div>
    </div>
  );
}
