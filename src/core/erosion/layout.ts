import { mulberry32 } from "../random";
import type { DirectoryRegion } from "./types";

export interface Rect {
  x: number;
  z: number;
  w: number;
  h: number;
}

/** FNV-1a 32-bit: stable seed from a string. */
export function hashString(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Parent path cut to two levels: "src/core/a/b.ts" → "src/core". */
export function clusterOf(path: string) {
  const parts = path.split("/").slice(0, -1);
  return parts.length ? parts.slice(0, 2).join("/") : "(root)";
}

/**
 * Squarified treemap (Bruls, Huizing & van Wijk). Returns one rect per
 * weight, in input order. Weights should be sorted descending for the best
 * aspect ratios; zero weights get empty rects.
 */
export function squarify(weights: readonly number[], rect: Rect): Rect[] {
  const out: Rect[] = weights.map(() => ({ x: rect.x, z: rect.z, w: 0, h: 0 }));
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0 || rect.w <= 0 || rect.h <= 0) return out;

  const scale = (rect.w * rect.h) / total;
  const areas = weights.map((w) => Math.max(0, w) * scale);
  let free = { ...rect };
  let i = 0;

  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0);
    const max = Math.max(...row);
    const min = Math.min(...row);
    return Math.max(
      (side * side * max) / (s * s),
      (s * s) / (side * side * min),
    );
  };

  while (i < areas.length) {
    if (areas[i] <= 0) {
      i++;
      continue;
    }
    const side = Math.min(free.w, free.h);
    const row: number[] = [areas[i]];
    const members = [i];
    let j = i + 1;
    while (j < areas.length) {
      if (areas[j] <= 0) {
        j++;
        continue;
      }
      const next = [...row, areas[j]];
      if (worst(next, side) > worst(row, side)) break;
      row.push(areas[j]);
      members.push(j);
      j++;
    }

    // Lay the row along the short side of the free rect.
    const rowArea = row.reduce((a, b) => a + b, 0);
    if (free.w >= free.h) {
      const colW = rowArea / free.h;
      let z = free.z;
      members.forEach((m, k) => {
        const h = row[k] / colW;
        out[m] = { x: free.x, z, w: colW, h };
        z += h;
      });
      free = { x: free.x + colW, z: free.z, w: free.w - colW, h: free.h };
    } else {
      const rowH = rowArea / free.w;
      let x = free.x;
      members.forEach((m, k) => {
        const w = row[k] / rowH;
        out[m] = { x, z: free.z, w, h: rowH };
        x += w;
      });
      free = { x: free.x, z: free.z + rowH, w: free.w, h: free.h - rowH };
    }
    i = j;
  }
  return out;
}

interface TreeNode {
  name: string;
  path: string;
  children: Map<string, TreeNode>;
  /** Set on file leaves. */
  file?: boolean;
  weight: number;
}

export interface LayoutOptions {
  /** Empty border around the whole map. */
  margin?: number;
  /** Gap around directories by depth (index 0 = top-level folders). */
  gaps?: readonly number[];
  /** File jitter inside its cell, as a fraction of the cell size. */
  jitter?: number;
  seed?: number;
}

export interface RepoLayout {
  positions: Map<string, { x: number; z: number }>;
  directories: DirectoryRegion[];
}

const DEFAULT_GAPS = [0.04, 0.022, 0.01];

/**
 * Lays a file tree out on the [0, 1]² map: nested squarified treemaps by file
 * count, with a gap around every directory (widest between top-level folders,
 * so they read as separate islands). Each file sits near the centre of its
 * own cell with a small jitter seeded from its path. Same paths → same map.
 */
export function layoutRepoTree(
  paths: readonly string[],
  opts: LayoutOptions = {},
): RepoLayout {
  const margin = opts.margin ?? 0.06;
  const gaps = opts.gaps ?? DEFAULT_GAPS;
  const jitter = opts.jitter ?? 0.25;
  const seed = opts.seed ?? 0;

  const root: TreeNode = { name: "", path: "", children: new Map(), weight: 0 };
  for (const p of paths) {
    const parts = p.split("/").filter(Boolean);
    let node = root;
    parts.forEach((part, k) => {
      let child = node.children.get(part);
      if (!child) {
        const path = parts.slice(0, k + 1).join("/");
        child = { name: part, path, children: new Map(), weight: 0 };
        node.children.set(part, child);
      }
      if (k === parts.length - 1) child.file = true;
      node = child;
    });
  }
  // Over a long history a path can be both a file and a folder ("docs" the
  // file, later "docs/intro.md"). Give the file a cell inside its folder.
  const split = (n: TreeNode) => {
    if (n.file && n.children.size) {
      n.file = false;
      n.children.set("", {
        name: "",
        path: n.path,
        children: new Map(),
        weight: 0,
        file: true,
      });
    }
    n.children.forEach(split);
  };
  split(root);
  const weigh = (n: TreeNode): number =>
    (n.weight = n.file
      ? 1
      : [...n.children.values()].reduce((a, c) => a + weigh(c), 0));
  weigh(root);

  const positions = new Map<string, { x: number; z: number }>();
  const directories: DirectoryRegion[] = [];

  const place = (node: TreeNode, rect: Rect, depth: number) => {
    const kids = [...node.children.values()].sort(
      (a, b) => b.weight - a.weight || (a.name < b.name ? -1 : 1),
    );
    const rects = squarify(
      kids.map((k) => k.weight),
      rect,
    );
    kids.forEach((kid, k) => {
      const r = rects[k];
      if (kid.file) {
        const rand = mulberry32(hashString(kid.path) ^ seed);
        positions.set(kid.path, {
          x: r.x + r.w * (0.5 + (rand() - 0.5) * 2 * jitter),
          z: r.z + r.h * (0.5 + (rand() - 0.5) * 2 * jitter),
        });
        return;
      }
      const gap = gaps[Math.min(depth, gaps.length - 1)] ?? 0;
      const inset = Math.min(gap / 2, r.w / 4, r.h / 4);
      const inner: Rect = {
        x: r.x + inset,
        z: r.z + inset,
        w: r.w - 2 * inset,
        h: r.h - 2 * inset,
      };
      directories.push({
        path: kid.path,
        depth: depth + 1,
        x0: inner.x,
        z0: inner.z,
        x1: inner.x + inner.w,
        z1: inner.z + inner.h,
        fileCount: kid.weight,
      });
      place(kid, inner, depth + 1);
    });
  };
  place(
    root,
    { x: margin, z: margin, w: 1 - 2 * margin, h: 1 - 2 * margin },
    0,
  );

  return { positions, directories };
}
