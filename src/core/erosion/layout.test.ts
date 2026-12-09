import { describe, expect, it } from "vitest";
import { clusterOf, layoutRepoTree, squarify, type Rect } from "./layout";

const area = (r: Rect) => r.w * r.h;
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.z + a.h, b.z + b.h) - Math.max(a.z, b.z));

describe("squarify", () => {
  const rect = { x: 0.1, z: 0.2, w: 0.6, h: 0.4 };
  const weights = [6, 6, 4, 3, 2, 2, 1];

  it("gives each weight a proportional, non-overlapping cell inside the rect", () => {
    const out = squarify(weights, rect);
    const total = weights.reduce((a, b) => a + b, 0);
    out.forEach((r, i) => {
      expect(area(r)).toBeCloseTo((weights[i] / total) * area(rect), 9);
      expect(r.x).toBeGreaterThanOrEqual(rect.x - 1e-9);
      expect(r.z).toBeGreaterThanOrEqual(rect.z - 1e-9);
      expect(r.x + r.w).toBeLessThanOrEqual(rect.x + rect.w + 1e-9);
      expect(r.z + r.h).toBeLessThanOrEqual(rect.z + rect.h + 1e-9);
    });
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        expect(overlap(out[i], out[j])).toBeLessThan(1e-12);
      }
    }
  });

  it("keeps cells reasonably square", () => {
    const out = squarify(Array(16).fill(1), { x: 0, z: 0, w: 1, h: 1 });
    for (const r of out) {
      expect(Math.max(r.w / r.h, r.h / r.w)).toBeLessThan(3);
    }
  });

  it("gives zero weights empty cells", () => {
    const out = squarify([2, 0, 1], rect);
    expect(area(out[1])).toBe(0);
    expect(area(out[0]) + area(out[2])).toBeCloseTo(area(rect));
  });
});

describe("clusterOf", () => {
  it("cuts the parent path to two levels", () => {
    expect(clusterOf("src/core/engine/a.ts")).toBe("src/core");
    expect(clusterOf("scripts/build.sh")).toBe("scripts");
    expect(clusterOf("README.md")).toBe("(root)");
  });
});

describe("layoutRepoTree", () => {
  const paths = [
    ...Array.from({ length: 12 }, (_, i) => `src/core/f${i}.ts`),
    ...Array.from({ length: 8 }, (_, i) => `src/ui/c${i}.tsx`),
    ...Array.from({ length: 10 }, (_, i) => `legacy/v1/l${i}.js`),
    ...Array.from({ length: 4 }, (_, i) => `docs/d${i}.md`),
    "README.md",
  ];

  it("places a path that is both a file and a folder", () => {
    const { positions } = layoutRepoTree(["docs", "docs/intro.md", "a.ts"]);
    expect([...positions.keys()].sort()).toEqual([
      "a.ts",
      "docs",
      "docs/intro.md",
    ]);
  });

  it("is deterministic", () => {
    const a = layoutRepoTree(paths);
    const b = layoutRepoTree([...paths].reverse());
    for (const p of paths)
      expect(b.positions.get(p)).toEqual(a.positions.get(p));
  });

  it("places every file inside the margins", () => {
    const { positions } = layoutRepoTree(paths, { margin: 0.05 });
    expect(positions.size).toBe(paths.length);
    for (const { x, z } of positions.values()) {
      expect(x).toBeGreaterThan(0.05);
      expect(x).toBeLessThan(0.95);
      expect(z).toBeGreaterThan(0.05);
      expect(z).toBeLessThan(0.95);
    }
  });

  it("keeps each file inside its directories' regions", () => {
    const { positions, directories } = layoutRepoTree(paths);
    for (const [path, { x, z }] of positions) {
      for (const d of directories) {
        if (!path.startsWith(d.path + "/")) continue;
        expect(x).toBeGreaterThanOrEqual(d.x0);
        expect(x).toBeLessThanOrEqual(d.x1);
        expect(z).toBeGreaterThanOrEqual(d.z0);
        expect(z).toBeLessThanOrEqual(d.z1);
      }
    }
    const src = directories.find((d) => d.path === "src")!;
    expect(src.depth).toBe(1);
    expect(src.fileCount).toBe(20);
  });

  it("separates top-level folders with a gap", () => {
    const { directories } = layoutRepoTree(paths);
    const top = directories.filter((d) => d.depth === 1);
    const toRect = (d: (typeof top)[number]) => ({
      x: d.x0,
      z: d.z0,
      w: d.x1 - d.x0,
      h: d.z1 - d.z0,
    });
    for (let i = 0; i < top.length; i++) {
      for (let j = i + 1; j < top.length; j++) {
        expect(overlap(toRect(top[i]), toRect(top[j]))).toBe(0);
      }
    }
  });
});
