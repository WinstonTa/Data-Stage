"use client";

import { useState } from "react";
import type { StepTable } from "@/core/formal/leanValue";

// Categorical slots 1–2 for a dark surface (validated: CVD ΔE 27.5).
const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05"];

const W = 560;
const H = 260;
const M = { top: 16, right: 92, bottom: 36, left: 52 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const raw = v / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  return Math.ceil(v / step) * step;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * Line chart of step counts by input size, from a table Lean printed with
 * `#eval`. Lines are named at their ends; hover shows exact values.
 */
export function StepChart({ table }: { table: StepTable }) {
  const [hover, setHover] = useState<number | null>(null);
  const xMin = table.x[0];
  const xMax = table.x[table.x.length - 1];
  const yMax = niceMax(Math.max(...table.series.flatMap((s) => s.values)));
  const px = (x: number) =>
    M.left + ((x - xMin) / (xMax - xMin || 1)) * (W - M.left - M.right);
  const py = (y: number) => H - M.bottom - (y / yMax) * (H - M.top - M.bottom);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const series = table.series.slice(0, COLORS.length);

  // Direct labels at line ends, nudged apart if they would collide.
  const ends = series
    .map((s, i) => ({ i, y: py(s.values[s.values.length - 1]) }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++)
    if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
  const endY = new Map(ends.map((e) => [e.i, e.y]));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    table.x.forEach((v, i) => {
      if (Math.abs(px(v) - x) < Math.abs(px(table.x[best]) - x)) best = i;
    });
    setHover(best);
  };

  return (
    <figure className="space-y-2">
      <figcaption className="text-sm text-slate-300">
        Steps by input size {table.xLabel}
        <span className="block text-xs text-slate-500">
          Counted by Lean with #eval on the same inputs
        </span>
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label={`Line chart: ${series.map((s) => `${s.name} ${s.values.map(fmt).join(", ")}`).join("; ")} at ${table.xLabel} = ${table.x.join(", ")}`}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={W - M.right}
                y1={py(t)}
                y2={py(t)}
                stroke={t === 0 ? "#475569" : "#1e293b"}
                strokeWidth={1}
              />
              <text
                x={M.left - 8}
                y={py(t) + 4}
                textAnchor="end"
                fontSize="11"
                className="fill-slate-500 tabular-nums"
              >
                {fmt(t)}
              </text>
            </g>
          ))}
          {table.x.map((x) => (
            <text
              key={x}
              x={px(x)}
              y={H - M.bottom + 18}
              textAnchor="middle"
              fontSize="11"
              className="fill-slate-500 tabular-nums"
            >
              {fmt(x)}
            </text>
          ))}
          <text
            x={W - M.right}
            y={H - 4}
            textAnchor="end"
            fontSize="11"
            className="fill-slate-500"
          >
            {table.xLabel}
          </text>
          {hover !== null ? (
            <line
              x1={px(table.x[hover])}
              x2={px(table.x[hover])}
              y1={M.top}
              y2={H - M.bottom}
              stroke="#64748b"
              strokeDasharray="3 3"
            />
          ) : null}
          {series.map((s, i) => (
            <g key={s.name}>
              <polyline
                fill="none"
                stroke={COLORS[i]}
                strokeWidth={2}
                strokeLinejoin="round"
                points={s.values
                  .map((v, j) => `${px(table.x[j])},${py(v)}`)
                  .join(" ")}
              />
              {s.values.map((v, j) => (
                <circle
                  key={j}
                  cx={px(table.x[j])}
                  cy={py(v)}
                  r={hover === j ? 5 : 4}
                  fill={COLORS[i]}
                  stroke="#0f172a"
                  strokeWidth={2}
                />
              ))}
              <text
                x={W - M.right + 8}
                y={endY.get(i)! + 4}
                fontSize="12"
                className="fill-slate-300 font-mono"
              >
                {s.name}
              </text>
            </g>
          ))}
          <rect
            x={M.left}
            y={M.top}
            width={W - M.left - M.right}
            height={H - M.top - M.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null ? (
          <div
            className="pointer-events-none absolute top-2 rounded-md border border-slate-700 bg-slate-950/95 px-2.5 py-1.5 text-xs shadow-lg"
            style={{
              left: `${(px(table.x[hover]) / W) * 100}%`,
              transform: `translateX(${hover > table.x.length / 2 ? "-110%" : "10%"})`,
            }}
          >
            <div className="mb-1 text-slate-400">
              {table.xLabel} = {fmt(table.x[hover])}
            </div>
            {series.map((s, i) => (
              <div
                key={s.name}
                className="flex items-center gap-2 text-slate-200"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ background: COLORS[i] }}
                />
                <span className="font-mono">{s.name}</span>
                <span className="ml-auto pl-3 tabular-nums">
                  {fmt(s.values[hover])}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <details className="text-xs text-slate-400">
        <summary className="cursor-pointer select-none">Table</summary>
        <table className="mt-2 w-full text-right tabular-nums">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 text-left font-normal">{table.xLabel}</th>
              {series.map((s) => (
                <th key={s.name} className="py-1 font-mono font-normal">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-slate-300">
            {table.x.map((x, j) => (
              <tr key={x} className="border-t border-slate-800">
                <td className="py-1 text-left">{fmt(x)}</td>
                {series.map((s) => (
                  <td key={s.name} className="py-1">
                    {fmt(s.values[j])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
