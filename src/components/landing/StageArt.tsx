import { parseGrid } from "@/core/parser/grid";
import { mulberry32 } from "@/core/random";
import { buildSampleCsv } from "@/data/sampleDataset";

/*
 * Build-time illustrations for the landing page. Every shape is generated
 * from a fixed seed so the static HTML is identical between builds, and none
 * of it ships JavaScript to the browser.
 */

const frame = "block h-auto w-full";

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** First rows of the bundled sample, shown as the "you bring" side of the bar race. */
export function CsvPreview() {
  const rows = parseGrid(buildSampleCsv());
  const header = rows[0];
  const last = header.length - 1;
  const cols = [0, 1, 2, 3, 4, last];
  const body = rows.slice(1, 8);

  return (
    <div className="overflow-hidden rounded-[6px] border border-white/10 bg-[#fbfaff] text-[13px] text-zinc-800 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)]">
      <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
        <span className="size-2 rounded-full bg-emerald-500" />
        sample-coffee-chains.csv
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse tabular-nums">
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className="border-b border-zinc-200 px-3 py-1.5 text-left font-semibold whitespace-nowrap text-zinc-900"
                >
                  {i === cols.length - 1 ? `… ${header[c]}` : header[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r} className="odd:bg-white even:bg-zinc-50/70">
                {cols.map((c, i) => (
                  <td
                    key={c}
                    className={
                      i < 2
                        ? "px-3 py-1 whitespace-nowrap"
                        : "px-3 py-1 text-right whitespace-nowrap text-zinc-600"
                    }
                  >
                    {row[c] || <span className="text-zinc-300">–</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const GROUP_COLORS = ["#6366f1", "#f59e0b", "#10b981", "#ec4899", "#06b6d4"];

/** Five friend groups with a few bridges between them. */
export function GraphArt() {
  const rand = mulberry32(61);
  const centers = [
    [140, 112],
    [330, 92],
    [392, 238],
    [228, 268],
    [88, 236],
  ];
  const nodes = centers.flatMap(([cx, cy], g) =>
    Array.from({ length: 11 }, () => ({
      x: cx + gaussian(rand) * 30,
      y: cy + gaussian(rand) * 26,
      g,
    })),
  );

  const edges: [number, number][] = [];
  nodes.forEach((a, i) => {
    const near = nodes
      .map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y), g: b.g }))
      .filter((n) => n.j !== i && n.g === a.g)
      .sort((p, q) => p.d - q.d)
      .slice(0, 3);
    for (const n of near) if (n.j > i || rand() < 0.3) edges.push([i, n.j]);
  });

  // Bridges: one friend in each pair of neighbouring groups who knows both sides.
  const bridges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 0],
  ].map(([g1, g2]) => {
    const i = g1 * 11 + Math.floor(rand() * 11);
    for (let k = 0; k < 3; k++)
      edges.push([i, g2 * 11 + Math.floor(rand() * 11)]);
    return i;
  });

  return (
    <svg
      viewBox="0 0 480 360"
      className={frame}
      role="img"
      aria-label="Network of five colored friend groups joined by a few bridge friends"
    >
      {edges.map(([a, b], k) => (
        <line
          key={k}
          x1={nodes[a].x}
          y1={nodes[a].y}
          x2={nodes[b].x}
          y2={nodes[b].y}
          stroke="#a7a0cc"
          strokeOpacity={nodes[a].g === nodes[b].g ? 0.3 : 0.55}
          strokeWidth={1}
        />
      ))}
      {nodes.map((n, i) => {
        const bridge = bridges.includes(i);
        return (
          <g key={i}>
            {bridge ? (
              <circle
                cx={n.x}
                cy={n.y}
                r={9}
                fill="none"
                stroke="#ffc861"
                strokeWidth={2}
              />
            ) : null}
            <circle
              cx={n.x}
              cy={n.y}
              r={bridge ? 5.5 : 3 + rand() * 3}
              fill={GROUP_COLORS[n.g]}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** An isometric downtown block grid with one selected building. */
export function CityArt() {
  const rand = mulberry32(7);
  const N = 7;
  const u = 30;
  const cx = 240;
  const top = 112;
  const iso = (x: number, y: number, z: number) =>
    `${(cx + (x - y) * u * 0.866).toFixed(1)},${(top + (x + y) * u * 0.5 - z * u).toFixed(1)}`;
  const poly = (pts: [number, number, number][]) =>
    pts.map(([x, y, z]) => iso(x, y, z)).join(" ");

  const blocks: { x: number; y: number; h: number; w: number }[] = [];
  for (let s = 0; s < 2 * N - 1; s++) {
    for (let x = 0; x < N; x++) {
      const y = s - x;
      if (y < 0 || y >= N) continue;
      const centre = 1 - Math.hypot(x - 3, y - 3) / 4.6;
      const h = 0.25 + Math.max(0, centre) * 2.4 * (0.45 + rand() * 0.75);
      blocks.push({ x: x + 0.18, y: y + 0.18, w: 0.64, h });
    }
  }
  const selected = blocks.findIndex(
    (b) => Math.floor(b.x) === 3 && Math.floor(b.y) === 4,
  );

  return (
    <svg
      viewBox="0 0 480 360"
      className={frame}
      role="img"
      aria-label="Isometric city blocks with one building highlighted"
    >
      <polygon
        points={poly([
          [0, 0, 0],
          [N, 0, 0],
          [N, N, 0],
          [0, N, 0],
        ])}
        fill="#2a2452"
      />
      {Array.from({ length: N + 1 }, (_, i) => (
        <g key={i} stroke="#3b3470" strokeWidth={1}>
          <polyline
            points={poly([
              [i, 0, 0],
              [i, N, 0],
            ])}
            fill="none"
          />
          <polyline
            points={poly([
              [0, i, 0],
              [N, i, 0],
            ])}
            fill="none"
          />
        </g>
      ))}
      {blocks.map((b, i) => {
        const on = i === selected;
        const { x, y, w, h } = b;
        return (
          <g key={i}>
            <polygon
              points={poly([
                [x, y + w, 0],
                [x + w, y + w, 0],
                [x + w, y + w, h],
                [x, y + w, h],
              ])}
              fill={on ? "#e3a63a" : "#4d568f"}
            />
            <polygon
              points={poly([
                [x + w, y, 0],
                [x + w, y + w, 0],
                [x + w, y + w, h],
                [x + w, y, h],
              ])}
              fill={on ? "#b9801f" : "#363d6e"}
            />
            <polygon
              points={poly([
                [x, y, h],
                [x + w, y, h],
                [x + w, y + w, h],
                [x, y + w, h],
              ])}
              fill={on ? "#ffd98a" : "#8e9bd6"}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Ridgelines of a code landscape; the busiest peaks glow amber. */
export function TerrainArt() {
  const rand = mulberry32(2026);
  const peaks = Array.from({ length: 9 }, () => ({
    x: 50 + rand() * 380,
    row: 3 + rand() * 20,
    a: 18 + rand() * 62,
    sx: 14 + rand() * 34,
    sr: 1.5 + rand() * 3,
  }));
  const ROWS = 26;
  const STEP = 6;
  const height = (x: number, row: number) =>
    peaks.reduce(
      (sum, p) =>
        sum +
        p.a *
          Math.exp(
            -((x - p.x) ** 2) / (2 * p.sx ** 2) -
              (row - p.row) ** 2 / (2 * p.sr ** 2),
          ),
      0,
    );

  const lines = Array.from({ length: ROWS }, (_, row) => {
    const base = 74 + row * 10.5;
    const pts = Array.from({ length: Math.floor(480 / STEP) + 1 }, (_, k) => {
      const x = k * STEP;
      const h = height(x, row) * (1 + (rand() - 0.5) * 0.12);
      return { x, y: base - h, h };
    });
    const d = pts
      .map((p, k) => `${k ? "L" : "M"}${p.x},${p.y.toFixed(1)}`)
      .join("");
    // Contiguous runs above the crag threshold become amber veins.
    const veins: string[] = [];
    let run: string[] = [];
    for (const p of pts) {
      if (p.h > 46) run.push(`${p.x},${p.y.toFixed(1)}`);
      else if (run.length) {
        if (run.length > 1) veins.push(`M${run.join("L")}`);
        run = [];
      }
    }
    if (run.length > 1) veins.push(`M${run.join("L")}`);
    return { d, fill: `${d}L480,360L0,360Z`, veins };
  });

  return (
    <svg
      viewBox="0 0 480 360"
      className={frame}
      role="img"
      aria-label="Ridgeline landscape where a few tall peaks are highlighted in amber"
    >
      {lines.map((l, i) => (
        <g key={i}>
          <path d={l.fill} fill="#211c40" />
          <path d={l.d} fill="none" stroke="#7d88b8" strokeWidth={1.1} />
          {l.veins.map((v, k) => (
            <path
              key={k}
              d={v}
              fill="none"
              stroke="#ffc861"
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
