# Code Terrain: implementation summary

Summary of the work merged in
[PR #5](https://github.com/WinstonTa/Data-Stage/pull/5) (December 2026): a new
experimental workspace at **`/erosion`** that renders a code repository as 3D
terrain. The same PR also renamed the app from **Data Race** to **Data Stage**
and brought in the City 3D workspace (`/city`) it was built on.

The feature adds 32 files (about 4,750 lines), covered by 68 new unit tests.
After the merge, all 200 tests, typecheck, lint and the static build pass.
For architecture details and gotchas, see [`docs/HANDOFF.md`](docs/HANDOFF.md).

## What it shows

Files sit on a map laid out by folder, so top-level folders become islands and
related files merge into ridges. Time is a slider you can scrub or play.

| On screen                           | Meaning                                                |
| ----------------------------------- | ------------------------------------------------------ |
| Height                              | Recent commit activity; each commit pushes its file up |
| Sinking over time                   | Neglect: a commit's uplift decays exponentially        |
| Translucent water table             | Relevance threshold; files below it are stale          |
| Dark, jagged crags with amber veins | Bug-fix churn                                          |
| Smooth granite and snow             | Maintained, stable files                               |

Click any terrain to drop a beacon and open a drawer with the file's elevation,
geological class, commits, fixes, churn, last commit and a sparkline of
commits, fixes and elevation over the timeline.

## How it was built

The work went phase by phase, with a review after each.

1. **Core model** (`src/core/erosion/`, pure TypeScript, unit-tested)
   - Elevation: `E(T) = Σ w · e^(−λΔt)`, with λ per day and an exact all-time
     peak computed by recursion over commit times.
   - Display height: a small sediment floor plus `(E / peak)^0.6`.
   - Volatility from fix share and burstiness; recency `e^(−λΔt)`.
   - Five classes: evergreen peak, volatile crag, sandstone ridge, eroding
     slope, submerged relic.
   - Gaussian splatting onto a 256² heightmap, blended with a p-norm (p = 4)
     so a lone peak keeps its height.
   - Layout: a nested squarified treemap by folder, deterministic per path.
   - A frame (all file states plus the grid) costs about 1–1.5 ms.
2. **Terrain, water and shaders** (`src/components/erosion/`)
   - three.js via React Three Fiber, loaded with `ssr: false`.
   - Vertex shader displaces a 255-segment plane from the heightmap texture
     and adds ridged-noise crags that scale with volatility.
   - Fragment shader: faceted normals, material bands by height, amber fault
     veins, fog. Animated water plane with a coordinate grid.
   - Store changes apply through `subscribe`, so React doesn't re-render per
     frame.
3. **HUD, playback and inspection**
   - Controls: snapshot picker, erosion rate λ (log half-life, 7–365 days),
     water table, vertical exaggeration, legend.
   - Playback bar: play/pause, scrubber, date, 1×/2×/4×, camera presets.
     Keys: Space, ←/→, Esc.
   - Picking marches the camera ray against the CPU heightmap (the terrain is
     only displaced on the GPU), then selects the file that contributes most
     to the ground at that point.
4. **Real repositories from `git log`** (added after v1)
   - Import dialog with copyable commands, a file picker, and drop-anywhere
     on the terrain.
   - Uses a history-only clone and a file-names-only export, which takes
     seconds even for large repos (see below).

Three generated sample repos ship with the app: a maintained monorepo, a
high-churn microservices repo, and a legacy codebase that decays over the
year.

## Importing a real repository

```bash
git clone --filter=blob:none --no-checkout https://github.com/vitejs/vite.git
cd vite
git log --name-status --no-renames --format="%H%x09%at%x09%s" > vite-history.txt
```

Then drop `vite-history.txt` on the terrain.

**Why file names only:** a history-only clone has no file contents, and
listing which files each commit touched doesn't need them. Line counts
(`--numstat`) do, so git fetches contents one commit at a time. Measured on
vite:

| Approach                                 | Time for one year                          |
| ---------------------------------------- | ------------------------------------------ |
| History-only clone + file names (chosen) | ~2.6 s                                     |
| Shallow clone by date + line counts      | ~6 s                                       |
| History-only clone + line counts         | ~10 min (estimated from 20 commits in 9 s) |

The history-only clone also has the whole history: all 10,019 vite commits
exported in 0.4 s.

**How a log becomes terrain:**

- Each commit's uplift is shared among the files it touches (1/√n each), so a
  one-file fix counts fully and a 500-file reformat barely registers.
- A commit is a fix if its subject mentions fix, bug, hotfix, revert or
  regression, unless it's a dependency bump ("fix(deps): …").
- Renames are followed when present; deleted files vanish at their deletion.
- Lockfiles, changelogs, and vendored or generated files are skipped. The
  3,000 most-changed files are kept.
- Exports saved by Windows PowerShell 5.1 (UTF-16) and git-quoted paths are
  decoded.

**Tuning for real data** (samples are unchanged):

- Heights scale to the 98th-percentile file instead of the single busiest one.
  On vite, a release-bot `package.json` otherwise left only 13% of files above
  water; now about 41%.
- Past 200 files, footprints shrink more slowly and peaks get a relief scale
  below 1, so large repos form ridges instead of a field of spikes.

**Tested on vite:** one year (1,254 commits, 1,427 files) imports in about
30 ms; the full 6.6-year history (9,944 commits, 3,000 of 5,404 files) in
about 65 ms. Scrubbing costs about 3–4 ms per step.

## Rename: Data Race → Data Stage

UI headers, page titles, package name, README, HANDOFF and AGENTS were
renamed. Kept on purpose so existing data still loads: the IndexedDB names
and the project file's `app: "data-race"` id. New saves download as
`.datastage.json`; old `.datarace.json` files still open. The GitHub
repository is now `WinstonTa/Data-Stage`.

## Key decisions

- **Snapshots first, then git log import.** Live GitHub API ingestion is
  deferred: the unauthenticated API allows 60 requests an hour and its commit
  list has no per-file data.
- **Names-only export** over line counts, for speed and full history.
- **Heights never rescale while scrubbing**; each repo has one fixed scale.
- **three.js / React Three Fiber** rather than deck.gl, for custom shaders.

## Not verified

- Playback at real speed (the test browser pane throttles animation frames).
- Firefox, Safari and touch devices.
- A real UTF-16 export from Windows PowerShell 5.1 (covered by unit tests
  only), and repos with non-ASCII paths.

## Possible next steps

- Live GitHub API import with a personal token.
- Parse very large logs (100 MB+) in a Web Worker.
- Keep imported repos in IndexedDB across sessions.
- Folder filter for big monorepos, co-change fault lines, and folder labels
  on the map.

## Where the code lives

| Path                            | Contents                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/core/erosion/`             | Pure model: elevation, layout, splatting, picking, inspection, git log import (with tests) |
| `src/components/erosion/`       | Canvas, shaders, terrain and water, HUD, inspector, import dialog                          |
| `src/data/erosionSnapshots.ts`  | The three generated sample repos                                                           |
| `src/stores/useErosionStore.ts` | Session state: snapshot, time, playback, params, selection, imports                        |
| `src/app/erosion/page.tsx`      | The `/erosion` route                                                                       |
