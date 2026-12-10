"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { MachineLayout } from "@/core/formal/codePlayground";
import { cn } from "@/lib/utils";

const W = 112;
const H = 36;

/**
 * State-transition graph from the transitions Lean printed, with an optional
 * run through it (a trace) that can be stepped through.
 */
export function StateMachineDiagram({
  layout,
  trace,
}: {
  layout: MachineLayout;
  trace: string[] | null;
}) {
  const [step, setStep] = useState(trace ? trace.length - 1 : 0);
  const at = new Map(layout.nodes.map((n) => [n.id, n]));
  const visited = trace ? trace.slice(0, step + 1) : [];
  const current = trace ? trace[step] : null;
  const traversed = new Set<string>();
  for (let i = 1; i <= step && trace; i++)
    traversed.add(`${trace[i - 1]}→${trace[i]}`);

  return (
    <figure className="space-y-3">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="w-full"
        style={{ maxHeight: 320 }}
        role="img"
        aria-label={`State machine: ${layout.edges
          .map((e) => `${e.from} ${e.label} to ${e.to}`)
          .join("; ")}`}
      >
        <defs>
          {["idle", "hot"].map((k) => (
            <marker
              key={k}
              id={`fl-arrow-${k}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path
                d="M0,0 L10,5 L0,10 z"
                fill={k === "hot" ? "#22d3ee" : "#64748b"}
              />
            </marker>
          ))}
        </defs>
        {layout.edges.map((e) => {
          const a = at.get(e.from)!;
          const b = at.get(e.to)!;
          const hot = traversed.has(`${e.from}→${e.to}`);
          let d: string;
          let lx: number;
          let ly: number;
          if (e.back) {
            const y0 = Math.max(a.y, b.y) + H / 2;
            const dip = y0 + 48;
            d = `M${a.x},${a.y + H / 2} C${a.x},${dip} ${b.x},${dip} ${b.x},${b.y + H / 2 + 2}`;
            lx = (a.x + b.x) / 2;
            ly = dip - 8;
          } else {
            const x1 = a.x + W / 2;
            const x2 = b.x - W / 2 - 2;
            d = `M${x1},${a.y} L${x2},${b.y}`;
            // Keep labels off diagonal lines: above rising, below falling.
            const slope = Math.sign(b.y - a.y);
            lx = (x1 + x2) / 2 - (slope ? 16 : 0);
            ly = (a.y + b.y) / 2 + (slope > 0 ? 16 : -8);
          }
          return (
            <g key={`${e.from}-${e.to}`}>
              <path
                d={d}
                fill="none"
                stroke={hot ? "#22d3ee" : "#475569"}
                strokeWidth={hot ? 2 : 1.5}
                markerEnd={`url(#fl-arrow-${hot ? "hot" : "idle"})`}
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                className="fill-slate-400 font-mono"
                fontSize="11"
              >
                {e.label}
              </text>
            </g>
          );
        })}
        {layout.nodes.map((n) => {
          const isCurrent = n.id === current;
          const wasVisited = visited.includes(n.id);
          return (
            <g key={n.id}>
              <title>
                {n.id}
                {wasVisited ? " (visited by the trace)" : ""}
              </title>
              <rect
                x={n.x - W / 2}
                y={n.y - H / 2}
                width={W}
                height={H}
                rx={H / 2}
                fill={isCurrent ? "#0e7490" : "#1e293b"}
                stroke={wasVisited ? "#22d3ee" : "#475569"}
                strokeWidth={wasVisited ? 2 : 1}
              />
              <text
                x={n.x}
                y={n.y + 4}
                textAnchor="middle"
                fontSize="13"
                className={cn(
                  "font-medium",
                  isCurrent ? "fill-white" : "fill-slate-200",
                )}
              >
                {n.id}
              </text>
            </g>
          );
        })}
      </svg>
      {trace ? (
        <figcaption className="space-y-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Previous step"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ChevronLeft />
            </Button>
            <span className="tabular-nums">
              Trace step {step} of {trace.length - 1}
            </span>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Next step"
              disabled={step === trace.length - 1}
              onClick={() => setStep((s) => Math.min(trace.length - 1, s + 1))}
            >
              <ChevronRight />
            </Button>
          </div>
          <ol className="flex flex-wrap items-center gap-1">
            {trace.map((s, i) => (
              <li key={i} className="flex items-center gap-1">
                {i ? <span className="text-slate-600">→</span> : null}
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono",
                    i === step
                      ? "border-cyan-400 bg-cyan-900/60 text-cyan-100"
                      : i < step
                        ? "border-cyan-800 text-slate-300"
                        : "border-slate-700 text-slate-500",
                  )}
                >
                  {s}
                </button>
              </li>
            ))}
          </ol>
        </figcaption>
      ) : null}
    </figure>
  );
}
