/**
 * Code Spec Playground model: the spec / implementation split of the editor
 * text, the sections of a checked document, its `#eval` results with the
 * visuals they support, and a layout for a state-transition diagram.
 */
import {
  type LeanValue,
  parseLeanValue,
  stateTrace,
  type StepTable,
  stepTable,
  type Transition,
  transitionList,
} from "./leanValue";
import type {
  DocumentBlock,
  EvalBlock,
  ProofDocument,
  TheoremBlock,
} from "./proofDocument";

/** The implementation pane starts at this module-doc heading. */
const IMPL_HEADING = /^\/-!\s*#+\s*Implementation\b/;

export interface SourceSplit {
  spec: string;
  impl: string;
  /** 1-based line of the source where `impl` starts. */
  implStartLine: number;
}

/** Split at the `/-! ## Implementation` heading; null if there is none. */
export function splitSpecImpl(source: string): SourceSplit | null {
  const lines = source.split("\n");
  const i = lines.findIndex((l) => IMPL_HEADING.test(l));
  if (i <= 0) return null;
  return {
    spec: lines.slice(0, i).join("\n"),
    impl: lines.slice(i).join("\n"),
    implStartLine: i + 1,
  };
}

export const joinSpecImpl = (spec: string, impl: string) => `${spec}\n${impl}`;

export interface PlaygroundSection {
  title: string | null;
  blocks: DocumentBlock[];
}

export interface PlaygroundEval {
  block: EvalBlock;
  value: LeanValue | null;
  steps: StepTable | null;
  transitions: Transition[] | null;
  trace: string[] | null;
}

export interface MachineNode {
  id: string;
  x: number;
  y: number;
  layer: number;
}

export interface MachineEdge {
  from: string;
  to: string;
  /** Actions that make this move, e.g. "submit". */
  label: string;
  /** Points back to an earlier (or the same) layer. */
  back: boolean;
}

export interface MachineLayout {
  nodes: MachineNode[];
  edges: MachineEdge[];
  width: number;
  height: number;
}

export interface Playground {
  sections: PlaygroundSection[];
  theorems: TheoremBlock[];
  evals: PlaygroundEval[];
  machine: MachineLayout | null;
  /** A run through the machine's states, if an #eval printed one. */
  trace: string[] | null;
}

const COL = 170;
const ROW = 84;
const PAD_X = 70;
const PAD_Y = 50;

/**
 * Layered layout: states by breadth-first distance from `start` (default:
 * the first transition's source), left to right. Parallel moves between the
 * same two states share one edge.
 */
export function layoutStateMachine(
  transitions: Transition[],
  start = transitions[0]?.from,
): MachineLayout {
  const order: string[] = [];
  const seen = (s: string) => {
    if (!order.includes(s)) order.push(s);
  };
  for (const t of transitions) {
    seen(t.from);
    seen(t.to);
  }
  const layer = new Map<string, number>();
  if (start !== undefined) {
    layer.set(start, 0);
    const queue = [start];
    while (queue.length) {
      const s = queue.shift()!;
      for (const t of transitions)
        if (t.from === s && !layer.has(t.to)) {
          layer.set(t.to, layer.get(s)! + 1);
          queue.push(t.to);
        }
    }
  }
  const deepest = Math.max(0, ...layer.values());
  for (const s of order) if (!layer.has(s)) layer.set(s, deepest + 1);

  const layers = new Map<number, string[]>();
  for (const s of order) {
    const l = layer.get(s)!;
    layers.set(l, [...(layers.get(l) ?? []), s]);
  }
  const tallest = Math.max(1, ...[...layers.values()].map((l) => l.length));
  const height = PAD_Y * 2 + (tallest - 1) * ROW;
  const nodes: MachineNode[] = [];
  for (const [l, states] of [...layers.entries()].sort((a, b) => a[0] - b[0]))
    states.forEach((id, i) =>
      nodes.push({
        id,
        layer: l,
        x: PAD_X + l * COL,
        y: height / 2 + (i - (states.length - 1) / 2) * ROW,
      }),
    );

  const edges: MachineEdge[] = [];
  for (const t of transitions) {
    const existing = edges.find((e) => e.from === t.from && e.to === t.to);
    if (existing) {
      if (!existing.label.split(" / ").includes(t.action))
        existing.label += ` / ${t.action}`;
      continue;
    }
    edges.push({
      from: t.from,
      to: t.to,
      label: t.action,
      back: layer.get(t.to)! <= layer.get(t.from)!,
    });
  }
  const maxLayer = Math.max(0, ...nodes.map((n) => n.layer));
  // Back edges arc below the nodes: leave room for them.
  const extra = edges.some((e) => e.back) ? 56 : 0;
  return {
    nodes,
    edges,
    width: PAD_X * 2 + maxLayer * COL,
    height: height + extra,
  };
}

export function buildPlayground(doc: ProofDocument): Playground {
  const sections: PlaygroundSection[] = [];
  let current: PlaygroundSection = { title: null, blocks: [] };
  for (const b of doc.blocks) {
    if (b.kind === "heading" && b.level !== 1) {
      if (current.title !== null || current.blocks.length)
        sections.push(current);
      current = { title: b.title, blocks: [] };
    } else current.blocks.push(b);
  }
  if (current.title !== null || current.blocks.length) sections.push(current);

  const evals: PlaygroundEval[] = doc.blocks
    .filter((b): b is EvalBlock => b.kind === "eval")
    .map((block) => {
      const value = block.output === null ? null : parseLeanValue(block.output);
      return {
        block,
        value,
        steps: value ? stepTable(value, block.text) : null,
        transitions: value ? transitionList(value) : null,
        trace: value ? stateTrace(value) : null,
      };
    });

  const transitions = evals.find((e) => e.transitions)?.transitions ?? null;
  const machine = transitions ? layoutStateMachine(transitions) : null;
  const states = new Set(machine?.nodes.map((n) => n.id));
  const trace =
    evals.find((e) => e.trace && e.trace.every((s) => states.has(s)))?.trace ??
    null;

  return {
    sections,
    theorems: doc.blocks.filter((b): b is TheoremBlock => b.kind === "theorem"),
    evals,
    machine,
    trace,
  };
}
