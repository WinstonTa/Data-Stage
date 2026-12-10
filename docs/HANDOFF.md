# Data Stage — Handoff Brief

_Last updated 2026-12-10. Read this before touching code; it replaces an hour of repo spelunking._

**New agent? Read in this order:** §0 (where things stand and how Winston works) → §2 (locked decisions) → §5 (repo map, find files here instead of exploring) → §7 (gotchas) → §10 (task checklist). §6 records what has been verified, and §8 lists candidate next tasks.

## 0. Current state & working with Winston

### Where things stand (2026-12-10)

- **Everything is on `main`.** PR #5 (merged 2026-12-09, merge commit `d6fffcd`) brought in City 3D, Code terrain v1, the git log importer and the Data Race → Data Stage rename. All four workspaces are live on `main`; `pnpm test` (200 tests, 20 files), `typecheck`, `lint` and `build` pass there.
- **No open PRs.** The docs branch `docs/code-terrain-summary` (adds `CODE_TERRAIN_SUMMARY.md` and this HANDOFF/README refresh) is pushed but not on `main`: its PR #6 was closed without merging, and Winston chose to leave it closed. Don't reopen it or open a replacement unless asked.
- **Closed without merging:** PR #4 (the first try at #5, closed at Winston's request and reopened as #5) and PR #6 (above).
- **Feature branches already merged into `main`** (safe to delete, but only if Winston asks): `feature/mvp`, `fix/data_input`, `feature/graphview`, `experiment/city_entity_3D`, `experiment/semantic_erosion`. Tags: `Release`, `Release_v1.1.0`.
- **GitHub repo:** `WinstonTa/Data-Stage` (renamed from `Data-Race`; GitHub redirects the old name). The local `origin` may still point at `git@github.com:WinstonTa/Data-Race.git`; `git remote set-url origin https://github.com/WinstonTa/Data-Stage.git` fixes it if Winston agrees.
- **Landing page (added 2026-12-10, branch `feature/landing-page`):** `/` is now a landing page and the bar race moved to `/race`. Adds site metadata (Open Graph image, icon, robots, sitemap) and `vercel.json` for deploy.
- **Formal Lab (added 2026-12-10, branch `feature/formal-lab`, PR open against `main`):** Math Proof Studio (`/formal-lab`) and Code Spec Playground (`/formal-lab/code`), under the nav's **More** menu. Built in five phases (runner and recordings → core model → math UI → code UI → nav and docs). Live checks need Docker and `pnpm lean:serve`; everything else works from the recordings.
- **Not done yet:** Vercel deploy (never confirmed), Firefox/Safari testing, and a real-world Discord export at scale. See §6 "Not verified" and §8.

### How Winston likes to work

- **Ask before changing scope.** Winston makes the product calls (e.g. "snapshots only for v1", names-only git log). Present the trade-off with numbers and a recommendation, then wait. Locked decisions are in §2.
- **Big features go phase by phase, with a review after each phase.** Code terrain was built in four phases: core model → terrain and shaders → HUD, playback and inspection → git log import. Stop after each phase, summarise, and let Winston look before continuing.
- **Branch per feature, cut from wherever Winston says,** named `feature/…`, `fix/…`, `experiment/…` or `docs/…`. PRs target `main` unless told otherwise.
- **Never commit or push unless asked.** When asked, write one plain commit message, without attribution lines. Winston merges PRs.
- **Measure, don't guess.** The names-only import was chosen after seeing timings (2.6 s vs ~10 min). Mark estimates as estimates.
- **Keep docs current as part of the task.** Update this file (repo map, verified section, gotchas, next steps) and the README in the same change as the feature.

### Agent environment notes (Windows, Claude desktop app)

- Shells: PowerShell is primary; Git Bash is available. In Git Bash `pnpm` may not be on PATH. Run `export PATH="$PATH:$(npm prefix -g)"` first, or call tools directly from `./node_modules/.bin/` (`vitest run`, `tsc --noEmit`, `eslint`, `next build`, `prettier --write`).
- **A dev server may already be running on :3000** (Winston's own). Reuse it at `http://localhost:3000/<route>`, and don't kill it. `next build` works alongside it, but `out/` must not be served while building (§7 #7).
- **SSH to GitHub (port 22) times out from the agent sandbox.** Push and fetch over HTTPS using the `gh` login:
  ```bash
  git -c credential.helper= -c 'credential.helper=!gh auth git-credential' \
    push https://github.com/WinstonTa/Data-Stage.git <branch>
  ```
  Afterwards, point the branch at `origin` (`git config branch.<b>.remote origin` + `branch.<b>.merge refs/heads/<b>`, and `git update-ref refs/remotes/origin/<b> <sha>`) so `git status` tracks correctly. `gh pr create --repo WinstonTa/Data-Stage …` works as is.
- When editing files with scripts, normalise line endings before multi-line matches (`core.autocrlf` is `true`). In Python heredocs, use raw strings, or `\b` becomes a backspace character.
- The browser pane throttles or pauses rAF and its screenshots are small. Verify through `javascript_tool`. There are dev-only debugging hooks: `window.__cityDeck()` and `window.__erosion`.

## 1. What this is

**Data Stage** (renamed from Data Race on 2026-12-09) is a client-only web app: drop a wide-format CSV → confirm/fix the column mapping and edit cells in a table → preview an animated bar chart race at 60 fps on a 16:9 canvas → export a 1080p **MP4 (H.264 via WebCodecs)** or **PNG**. No backend, no server rendering; it ships as a Next.js static export (`out/`) and deploys to Vercel.

The MVP is **feature-complete and verified** (see §6). Remaining work is polish, deployment, and whatever new features Winston asks for.

A second, independent workspace lives at **`/graph`** (added 2026-10-03, branch `feature/graphview`): drop a Discord friends **edge-list CSV** → force-directed network with Louvain groups, betweenness "bridges", per-friend metrics, search, sortable table, PNG + metrics-CSV export. It shares only UI primitives, `parseGrid`, `idbStorage`, `downloadBlob` and the palette with the bar race.

A third, **experimental** workspace lives at **`/city`** (added 2026-10-04, branch `experiment/city_entity_3D`): a deck.gl 3D city where every OpenStreetMap building and road is a discrete, pickable entity with a string id (`way/123`) for downstream joins. 7 bundled downtown snapshots + live Overpass fetch for pasted Google Maps URLs / coordinates; inspection panel; Entities CSV export. Session-only state, no persistence.

A fourth, **experimental** workspace lives at **`/erosion`** ("Code terrain", added 2026-12-09, branch `experiment/semantic_erosion`, built from `experiment/city_entity_3D`): a repository rendered as 3D terrain with three.js / React Three Fiber. Commits lift files, exponential decay erodes them below a translucent relevance water table, bug-fix churn tears them into crags. Three bundled, generated sample repos, plus **real repos imported from a `git log` export** (file names only, from a history-only clone); timeline playback; click-to-inspect with a beacon and sparkline drawer. Session-only. A plain-language summary of the whole feature is in [`CODE_TERRAIN_SUMMARY.md`](../CODE_TERRAIN_SUMMARY.md).

All workspaces share one header nav (`AppNav`: Bar race · Friend graph · City 3D (Beta) · Code terrain (Beta) · **More** ▾ with the two Formal Lab studios). The first four are merged to `main`; the Formal Lab is on `feature/formal-lab`.

A fifth, **experimental** area is the **Formal Lab** (added 2026-12-10, branch `feature/formal-lab`), reached from the nav's **More** menu: two studios over **Lean 4** (core Lean only, no Mathlib). **Math Proof Studio** (`/formal-lab`) turns a Lean file into a typeset paper (definitions, theorem statements, tactic steps with their goals) and exports `.tex`. **Code Spec Playground** (`/formal-lab/code`) splits a file into a specification and an implementation, lists what Lean proved about them, and draws `#eval` output as a state-machine diagram or a step-count chart. The site stays a static export: bundled examples ship with **recorded** Lean output, and **Verify** talks to an optional local runner (`pnpm lean:serve`) that checks each file in a throwaway, sandboxed Docker container. Session-only.

## 2. Locked product decisions (do not re-litigate)

| Topic        | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSV input    | **Wide only**: one row per entity, one column per period. Long/tidy format is out of scope. Header row / name / category / period columns are auto-guessed and user-mappable (branch `fix/data_input`, 2026-09-15).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Time axis    | Uniform per period; headers are raw string labels (no date parsing).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Speed        | `secondsPerPeriod` (default 0.5 s). Total length = (periods − 1) × spp.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Motion       | Smooth: lerp **value and rank** between keyframes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Missing data | **Last-value retention.** Entity is absent until its first non-null value, then holds the last known value through gaps to the end.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Colors       | Palette per entity; a `Category` column makes entities share a color. All overridable in the table.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Chrome       | Title, subtitle, big period label, value labels, source/caption line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Top N        | Configurable (3–25), default 10. Horizontal bars only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Export       | PNG + MP4 at **1080p, 30 or 60 fps**. No 4K, no audio.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Browsers     | Chrome/Edge primary. WebCodecs-without-H.264 → WebM/VP9 fallback. No WebCodecs → notice. Preview + PNG work everywhere.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Naming       | App renamed **Data Race → Data Stage** (UI, metadata, package, docs). Kept on purpose so saved data survives: IDB names (`data-race`, `data-race-assets`, persist keys `data-race-project` / `data-race-graph`) and the project file's `app: "data-race"` id. Saves now download as `.datastage.json`; old `.datarace.json` files still open. The GitHub repo is now `WinstonTa/Data-Stage`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Persistence  | Single auto-saved project in IndexedDB + `.datastage.json` save/open. No multi-project gallery.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Video lib    | `mediabunny` (successor to `mp4-muxer`). Never `captureStream`/`MediaRecorder`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Table lib    | Plain `<table>` + click-to-edit cells, 50 rows/page, no virtualisation dep. TanStack Table was dropped (v9 API rewrite).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Grid model   | The raw CSV grid + `ColumnMapping` are the source of truth (persisted, in project file v2); `Dataset` is derived via `buildDataset`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| City 3D      | Separate `/city` route, experimental ("Beta" tab). Entities = OSM `building` ways/multipolygons + `highway` ways (15 road classes); id = `way/<n>` / `relation/<n>` **string**. Presets (Paris, Berlin, Moscow, Long Beach, LA, SF, Boston) are bundled ±600 m snapshots; anything else is a live ±500 m Overpass fetch. Basemap = OpenFreeMap dark (no key). Joins = Entities CSV export only (no metric import yet). Session-only zustand store, no IDB. deck.gl + MapLibre, not Three.js.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Code terrain | Separate `/erosion` route, experimental. 3 generated sample repos (~200 files, 12-month window + 90 days of earlier history) **+ git log import** (decided 2026-12-09): `git clone --filter=blob:none --no-checkout` then `git log --name-status --no-renames --format="%H%x09%at%x09%s"`. File names only, no line counts: a history-only clone lists changed files without downloading contents (~2.5 s clone + 0.1 s export for a year of vite), whereas `--numstat` there fetches blobs one commit at a time (~10 min). Each commit's uplift is shared 1/√(files touched); fix = subject matches fix/bug/hotfix/revert/regression but not a dependency bump. Deleted files vanish at their deletion. Lockfiles, changelogs, vendored/generated files skipped; cap 3,000 most-changed files. Live GitHub API ingestion still deferred (unauthenticated API = 60 req/h, commit lists carry no per-file data). three.js + R3F + drei, not deck.gl. Layout = nested squarified treemap by folder. Height normalised by the all-time peak (no rescaling while scrubbing); imports use the 98th percentile of files' own peaks instead (`peakQuantile`), because real repos are heavy-tailed. Past 200 files σ shrinks as n^−0.3 instead of n^−0.5 and peaks get a relief scale ≤ 1, so large repos form ridges, not needles; samples are unchanged. Session-only zustand store. Built phase by phase with review between phases. |
| Formal Lab   | Routes `/formal-lab` (Math Proof Studio) and `/formal-lab/code` (Code Spec Playground), both under the nav's **More** dropdown (2026-12-10). Spec workspaces A + C only; B (CSV auditor) and the cross-workspace hand-offs ("Send to Chart Visualizer", chart badge) are **deferred**. **Core Lean 4.36.0 only**, no Mathlib/Batteries. No API route and no hosted Lean: samples ship real recorded output (`public/formal/<id>.json`); live checks go to a **localhost** runner in Docker (no network, read-only fs, non-root, 2 GB / 2 CPU / pids caps, 20 s). The verified seal shows **only** for a check of the exact current text with 0 errors, 0 sorries and standard axioms only (`propext`, `Classical.choice`, `Quot.sound`); edited text reads "not verified". Session-only zustand store.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Friend graph | Separate `/graph` route. Input is a Discord **edge list** (`Friend_ID…Mutual_DisplayName`); wide-only applies to the bar race only. Sigma.js v3 + graphology. Ego (account owner) excluded from metrics; "Show me" adds a visual-only node. Min-degree slider is visibility-only (metrics on the full graph). Auto-saved to IDB key `data-race-graph`; exports = PNG of the view + metrics CSV. No video.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## 3. Tech stack

- **Next.js 16.3.5** (App Router, Turbopack, `output: 'export'`), React 19.2, TypeScript 5 strict; Node ≥ 20.9 (Next's floor; developed on Node 24)
- **Tailwind 4 + shadcn/ui** (radix-nova preset, `cn` from the `cn` package, icons from `lucide-react`)
- **zustand 5** (+ `persist` with an `idb-keyval` IndexedDB adapter)
- **papaparse**, **d3-scale / d3-array / d3-format** (no d3-interpolate — plain lerp)
- **mediabunny** (WebCodecs `VideoEncoder` + MP4/WebM muxing, handles backpressure)
- **react-dropzone**, **Vitest 5**, Prettier (+ tailwind plugin), ESLint (next config)
- Friend graph: **graphology** (+ `-communities-louvain`, `-metrics`, `-layout`, `-layout-forceatlas2`), **sigma 3**, `@sigma/node-border` (bridge rings), `@sigma/export-image` (PNG)
- City 3D: **deck.gl 9.4** (`@deck.gl/core`, `/layers`, `/react`, `/widgets` — the last is a required peer of `/react`), **maplibre-gl 5** (NOT 6, see §7 #23) via **react-map-gl 8** (`react-map-gl/maplibre`); **tsx** (dev) runs the snapshot script
- Code terrain: **three 0.187**, **@react-three/fiber 9**, **@react-three/drei 10** (+ `@types/three`)
- Formal Lab: **Lean 4.36.0** + leanprover-community **repl** in Docker (`lean/Dockerfile`), **CodeMirror 6** via `@uiw/react-codemirror` (custom Lean mode, lint gutter, `\`-abbreviations), **KaTeX** (`trust` limited to `\htmlClass`)
- **pnpm 12**, deploy target Vercel

## 4. Architecture in one picture

```
 Presentation ('use client')             Core (pure TS — NO react/next/DOM imports)
 ┌──────────────────────────┐            ┌──────────────────────────────────────┐
 │ Workspace                │ actions    │ parser/    CSV → Grid → mapping →    │
 │  ├ CsvDropzone           │──────────▶ │            Dataset + warnings        │
 │  ├ TableEditor/GridTable │            │ timeline/  buildKeyframes, frameAt   │
 │  ├ TableEditor           │            │ render/    renderFrame (Canvas2D,    │
 │  ├ SettingsPanel         │            │            1920×1080 logical space)  │
 │  └ HealthAlerts          │            │ export/    codec probe, PNG, video   │
 │ Player (Viewport+Scrub)  │◀── reads ──└──────────────┬───────────────────────┘
 │ ExportDialog             │                            │ used identically by
 └────────────┬─────────────┘                            ▼
              │ zustand stores          main-thread preview   ⇄   workers/export.worker.ts
              ▼                         (HTMLCanvas + rAF)        (OffscreenCanvas + WebCodecs)
   useProjectStore (source grid+mapping, dataset; persist→IDB) · usePlaybackStore (t, playing, speed) · useAssetStore (ImageBitmaps)
```

**The invariant that makes everything work:** `frameAt(ctx, t)` in `src/core/timeline/frameAt.ts` is the single source of truth for what is on screen. Preview calls it from `requestAnimationFrame` with wall-clock `t`; the exporter calls it with `t = frame / fps / secondsPerPeriod`. The renderer always draws into a fixed **1920×1080 logical space** and the caller sets the canvas transform. Same `t` → same pixels, preview and export are pixel-identical by construction.

**`src/core` must stay DOM/React-free** — the same modules run inside the export worker.

**Data flow for input (added 2026-09-15):** `parseGrid(text)` → `Grid` (raw cells, rectangular, nothing interpreted) → `suggestMapping(grid)` → `ColumnMapping {headerRow, nameCol, categoryCol?, periodCols}` → `buildDataset(grid, mapping, {prev})` → `Dataset`. The store keeps `source = {grid, mapping}` and rebuilds `dataset` on every mapping change or cell edit; `prev` matches entities by `sourceRow` so ids, colours, icons and Show toggles survive rebuilds. Everything downstream of `Dataset` (timeline, renderer, exporter, worker) is unchanged.

## 5. Repository map

```
Data-Stage/
├── AGENTS.md / CLAUDE.md        Agent instructions (this file is linked from there)
├── docs/HANDOFF.md              ← you are here
├── README.md                    User-facing docs (all workspaces, input formats, setup)
├── CODE_TERRAIN_SUMMARY.md      Plain-language write-up of the /erosion feature (PR #5)
├── next.config.ts               output:'export', images.unoptimized
├── vercel.json                  framework nextjs; security headers; cache headers for /fonts,
│                                /cities, /formal. Set NEXT_PUBLIC_SITE_URL once a custom domain exists.
├── vitest.config.mts            node env, alias @ → src, tests = src/**/*.test.ts
├── components.json              shadcn config (style radix-nova, neutral base)
├── .claude/launch.json          "dev" config for the in-app browser (pnpm dev on :3000)
├── public/fonts/                Inter variable woff2 (latin + latin-ext) + license.
│                                Served from /public so the WORKER can load the same
│                                files via FontFace. Family name: "Inter Chart".
├── public/cities/<id>.json      City 3D snapshots (CityData JSON, OSM © ODbL). Generated.
├── scripts/fetch-city-snapshots.ts  `pnpm city:snapshots [id…]` (tsx): Overpass →
│                                parseOverpass → public/cities. Backs off on 429/504.
├── lean/Dockerfile              `pnpm lean:image` → data-stage-lean:4.36.0 (Lean + repl, core only)
├── scripts/lean-serve.ts        `pnpm lean:serve`: runner on 127.0.0.1:8787 (LEAN_RUNNER_PORT);
│                                CORS for localhost + LEAN_RUNNER_ORIGINS. POST /check, GET /health
├── scripts/lean/runLean.ts      One sandboxed `docker run` per check: REPL + #print axioms per theorem
├── scripts/lean-record.ts       `pnpm lean:record [id…]` → public/formal/<id>.json. Refuses any
│                                example with an error, sorry or non-standard axiom
├── public/formal/<id>.json      Recorded LeanCheck per bundled example (6). Re-record after editing
│                                src/data/formalExamples.ts or changing the Lean version.
└── src/
    ├── app/
    │   ├── layout.tsx           Geist + Big Shoulders (display) font vars, <TooltipProvider>,
    │   │                        site metadata (metadataBase from src/lib/site.ts, title template
    │   │                        "%s · Data Stage", Open Graph / Twitter)
    │   ├── globals.css          Tailwind + shadcn tokens + landing tokens (house, footlight, paper,
    │   │                        haze) + @font-face "Inter Chart"
    │   ├── page.tsx             Landing page (server component, static). Hero = LiveRace.
    │   ├── race/page.tsx        Bar race workspace: <ErrorBoundary><Workspace/></ErrorBoundary>
    │   │                        (moved from `/` on 2026-12-10)
    │   ├── formal-lab/page.tsx  Math Proof Studio: <FormalLabWorkspace studio="math"/>
    │   ├── formal-lab/code/page.tsx  Code Spec Playground: <FormalLabWorkspace studio="code"/>
    │   ├── icon.svg / opengraph-image.tsx / robots.ts / sitemap.ts   Static metadata routes.
    │   │                        The OG image fetches Big Shoulders TTF from Google Fonts at build
    │   │                        time (falls back to the built-in font offline).
    │
    ├── core/                    ★ PURE. Unit-tested. Shared by preview + worker.
    │   ├── types.ts             Entity (+sourceRow), Dataset, Grid, ColumnMapping, HealthWarning,
    │   │                        ChartSettings (+DEFAULT_SETTINGS), Keyframe, BarState, FrameState
    │   ├── parser/
    │   │   ├── grid.ts          parseGrid(text) → Grid (BOM strip, blank lines dropped, ragged rows
    │   │   │                    padded); gridToCsv(grid); datasetToGrid(dataset) for legacy data
    │   │   ├── columnMapping.ts profileColumns (nonBlank/numeric/unique per column), guessHeaderRow
    │   │   │                    (most non-blank cells in first 25 rows), suggestMapping → {mapping,
    │   │   │                    confident}, isPeriodCandidate (≥80 % numeric), normalizeMapping
    │   │   ├── buildDataset.ts  Grid + mapping → Dataset. Carries id/color/imageId/included over
    │   │   │                    from `prev` by sourceRow. Warnings: rows-above-header, unused-columns,
    │   │   │                    mapping-uncertain (only when opts.uncertain) + sanitize's
    │   │   ├── chartReadyGrid.ts toChartReadyGrid(grid, mapping) → `Name,[Category],periods…` grid
    │   │   ├── parseWideCsv.ts  Thin one-shot wrapper: parseGrid → suggestMapping → buildDataset
    │   │   ├── parseNumber.ts   "$1,234", "45%", "(300)", "1.2e6" → number; isBlank() for n/a/-/""
    │   │   ├── sanitize.ts      Warnings: non-numeric, empty-row (sets included=false),
    │   │   │                    duplicate-name, no-period-columns, no-rows
    │   │   └── worldbank.fixture.ts  Trimmed World Bank "API_*" CSV (preamble, 4 text cols,
    │   │                        trailing empty col) used by the mapping tests
    │   ├── timeline/
    │   │   ├── buildKeyframes.ts  Per period: retained value + integer rank (all present
    │   │   │                      entities, not just top N) + maxValue
    │   │   ├── frameAt.ts         frameAt(), indexEntities(), totalDurationSeconds().
    │   │   │                      Absent side of a lerp → rank=topN, value=0 (slides in/out
    │   │   │                      from below). opacity = clamp(topN − rank, 0, 1).
    │   │   │                      periodLabel = periods[round(t)].
    │   │   └── lerp.ts            lerp, clamp
    │   ├── render/
    │   │   ├── renderFrame.ts   createRenderer(ctx) → { render(frame, settings, assets), invalidate() }
    │   │   │                    Draws bg, title/subtitle, ticks (scaleLinear, domain = xMax×1.05,
    │   │   │                    NO .nice() so the axis never jumps), bars, labels, values,
    │   │   │                    circular icons, period label, source line.
    │   │   ├── layout.ts        LOGICAL_WIDTH/HEIGHT (1920×1080), PADDING, FONTS, computeLayout(),
    │   │   │                    barFonts(). Name labels live in a right-aligned gutter left of bars.
    │   │   ├── drawBar.ts       Ctx2D type, roundedRectPath, drawCircularImage (object-fit: cover)
    │   │   ├── textCache.ts     TextMeasurer: memoized measureText + fit() ellipsis
    │   │   ├── fonts.ts         CHART_FONT_FAMILY, chartFont(weight,size), loadChartFonts(fontSet, origin)
    │   │   └── palette.ts       DEFAULT_PALETTE (20 colors), assignColors(entities)
    │   ├── random.ts            mulberry32(seed) PRNG (sample data + seeded Louvain)
    │   ├── city/                ★ City 3D, pure + tested. Internal imports are RELATIVE (the tsx
    │   │   │                    snapshot script imports these too). Coordinates are [lng, lat].
    │   │   ├── types.ts         BuildingEntity {polygons: Polygon[] (outer+holes each), height,
    │   │   │                    minHeight, heightSource, properties, tags}, RoadEntity {paths (runs),
    │   │   │                    width, lengthM, roadClass}, CityData, SelectedEntityView
    │   │   ├── geo.ts           haversineM, pathLengthM, bboxAround, bboxContains, roundCoord (6 dp),
    │   │   │                    zoomFromAltitudeM, ringCentroid, ringAreaM2, pointInRing
    │   │   ├── geoParsers.ts    parseLocationInput(text) → {ok, latitude, longitude, zoom?} |
    │   │   │                    {ok:false, reason}: @lat,lng,16z / 500m, !3d!4d, ?q=/ll=/query=,
    │   │   │                    path coords, plain pairs, N/S/E/W; short links rejected with a reason
    │   │   ├── osm.ts           buildOverpassQuery(bbox) (buildings whole, roads clipped via
    │   │   │                    geom(bbox)), parseOverpass(json, meta) → CityData, estimateHeight,
    │   │   │                    estimateRoadWidth, assembleRings (multipolygon members), cleanTags,
    │   │   │                    underground (layer<0) footprints skipped
    │   │   ├── selection.ts     toSelectedView(entity), indexEntities(cities), osmUrl(id)
    │   │   └── entitiesCsv.ts   entitiesToGrid(cities) → Grid (deduped by id)
    │   ├── erosion/             ★ Code terrain, pure + tested (no three). Internal imports relative.
    │   │   ├── types.ts         RepoFileNode {x,z ∈ [0,1], commitHistory sorted, churnScore, lifecycle?,
    │   │   │                    deletedAt?}, RepoSnapshot (+ peakQuantile?), SimulationParams (+DEFAULT: λ = ln2/30 per day, water 0.14),
    │   │   │                    GeologicalClass, FileStates, TerrainFrameData (grids row-major, sample
    │   │   │                    (c, r) at (c/(res−1), r/(res−1)); volatilityMap = [volatility, recency])
    │   │   ├── elevation.ts     rawElevationAt (Σ w·e^(−λΔt), λ per day), existsAt (has commits and
    │   │   │                    not yet deleted), peakRawElevation (exact, at commit times; optional
    │   │   │                    quantile of per-file peaks), displayHeight (sediment 0.05 + γ 0.6), recency, volatility,
    │   │   │                    computeChurnScore (fix share + burstiness), classify, GEOLOGICAL_LABELS
    │   │   ├── terrainBuilder.ts TerrainRasterizer (precomputed Gaussian footprints, p = 4 norm blend,
    │   │   │                    defaultSigma: 0.75/√n up to 200 files, slower after), reliefScale,
    │   │   │                    TerrainEngine (frame(T, λ) reuses buffers; lastFrame; relief;
    │   │   │                    peakFor(λ) cached, honours snapshot.peakQuantile), timeAt(snapshot, u)
    │   │   ├── layout.ts        layoutRepoTree(paths) → positions + DirectoryRegion[]; squarify;
    │   │   │                    clusterOf (parent cut to 2 levels); hashString (FNV-1a). A path that is
    │   │   │                    both a file and a folder (seen in real histories) gets a "" self-child
    │   │   ├── inspect.ts       inspectFile(file, T, λ, peak, water) (+ deleted flag via existsAt),
    │   │   │                    fileSeries (52 equal buckets across the window + heights)
    │   │   ├── pick.ts          sampleGrid (bilinear), marchHeightfield (step + bisect), nearestFile,
    │   │   │                    dominantFile (height × Gaussian falloff: the file that raised the ground)
    │   │   ├── gitLog.ts        parseGitLog (name-status / numstat / renames, git-quoted paths),
    │   │   │                    decodeGitLogBytes (UTF-8 / UTF-16 from PowerShell 5 `>`), isFixSubject,
    │   │   │                    snapshotFromGitLog (renames followed, deletedAt, excludes, maxFiles)
    │   │   └── space.ts         TERRAIN_SIZE 100, MAX_HEIGHT 22, SEA_FLOOR 0.03, heightToY, map↔world
    │   ├── formal/              ★ Formal Lab, pure + tested (no DOM, no CodeMirror)
    │   │   ├── types.ts         LeanCheck {source, response (repl JSON), theorems: TheoremReport[]
    │   │   │                    (signature, axioms)}, LeanMessage/Pos, FormalExample, FormalWorkspace
    │   │   ├── declarations.ts  outlineSource (doc comments / declarations / commands, comments
    │   │   │                    stripped), declaredTheorems, referencedDeclarations,
    │   │   │                    parseAxiomsMessage, STANDARD_AXIOMS, nonStandardAxioms
    │   │   ├── proofDocument.ts buildProofDocument(check) → blocks (heading / definition / theorem /
    │   │   │                    eval) + Verdict. TheoremStatus: verified | error | sorry | blocked
    │   │   │                    (uses a failed declaration) | axiom | unchecked. A theorem other
    │   │   │                    declarations use is labelled "Lemma".
    │   │   ├── proofSteps.ts    extractSteps: repl tactic infotrees → ProofStep (goals before/after,
    │   │   │                    rewrite chains, depth); SourceText (line/col ↔ offset)
    │   │   ├── goals.ts         parseGoal (hypotheses ⊢ target), parseSignature (binders)
    │   │   ├── leanLatex.ts     tokenizeLean + leanToLatex (operators, ∀/∃, casts, application,
    │   │   │                    changed-token highlight via changedTokens)
    │   │   ├── statement.ts     statementLatex ("Let … Suppose … Then …"), goalLatex
    │   │   ├── latexExport.ts   proofDocumentToLatex → standalone .tex (amsthm)
    │   │   ├── abbreviations.ts `\forall` → ∀ etc. (the set the editor expands)
    │   │   ├── leanValue.ts     parseLeanValue (#eval output: numbers, strings, lists/arrays,
    │   │   │                    tuples, structures, constructors); stepTable, transitionList, stateTrace
    │   │   └── codePlayground.ts splitSpecImpl / joinSpecImpl (split at `/-! ## Implementation`),
    │   │                        buildPlayground(doc), layoutStateMachine (BFS layers, back edges)
    │   ├── graph/               ★ Friend graph, pure + tested
    │   │   ├── types.ts         FriendNode/FriendEdge/GraphData (ids are STRINGS), NodeMetrics,
    │   │   │                    CommunityInfo, GraphSummary, GraphAnalysis, nodeLabel()
    │   │   ├── parseEdgeList.ts Grid → {data, warnings}: header match is case/separator-insensitive,
    │   │   │                    undirected dedup (A→B + B→A is normal; only exact repeated rows
    │   │   │                    warn), self-loops dropped, empty Mutual_ID keeps isolates
    │   │   ├── buildGraph.ts    toGraphology(data) → UndirectedGraph
    │   │   ├── metrics.ts       analyzeGraph(data,{seed}): degree, local clustering (hand-rolled),
    │   │   │                    normalized betweenness, seeded Louvain renumbered largest-first,
    │   │   │                    ≤2-member groups → grey "Other", isolates → community null,
    │   │   │                    bridge = top-10 % betweenness AND neighbours in ≥2 communities
    │   │   └── metricsCsv.ts    metricsToGrid(data, analysis) for the Metrics CSV export
    │   └── export/
    │       ├── codecSupport.ts  probeExportPlan(w,h) → {codec:'avc'|'vp9', container, ext, label} | null
    │       ├── exportVideo.ts   exportVideo(canvas, job, assets, onProgress, signal) → Blob.
    │       │                    Deterministic loop: render frame f → await source.add(f/fps, 1/fps).
    │       │                    videoFrameCount() = round(seconds×fps)+1. 12 Mbps @1080p.
    │       └── exportPng.ts     exportPng(frameCtx, settings, assets, t) → PNG Blob via OffscreenCanvas
    │
    ├── workers/
    │   ├── export.worker.ts     Message protocol {start|cancel} → {progress|done|error}.
    │   │                        Loads Inter via self.fonts, runs exportVideo on an OffscreenCanvas.
    │   └── graph.worker.ts      {analyze, data} → {done, analysis}|{error}; runs analyzeGraph
    │                            (betweenness is O(V·E), too slow for the main thread).
    │
    ├── stores/
    │   ├── useProjectStore.ts   source {grid, mapping}, dataset, settings, sourceName.
    │   │                        loadSource(grid) / setMapping / setCell (both rebuild via buildDataset
    │   │                        with prev) / loadProject / updateEntity / setIncludedMany / updateSettings /
    │   │                        clear. persist v2 (IDB, skipHydration:true — hydration is triggered by
    │   │                        useProjectBoot); `merge` synthesises `source` for v1 saves via datasetToGrid.
    │   ├── useGraphStore.ts     Friend graph: data, warnings, sourceName, positions, settings
    │   │                        {minDegree, repulsion, showEgo} persisted (IDB key data-race-graph,
    │   │                        skipHydration). Session-only: analysis, selectedId, focusNonce
    │   │                        (camera → node), layoutNonce (re-run layout), layoutRunning.
    │   ├── usePlaybackStore.ts  t (period units), playing, speed. NOT persisted.
    │   ├── useErosionStore.ts   Code terrain, session-only: snapshotId, imported[] (addImported registers
    │   │                        + switches), u (0–1), playing, speed (1/2/4),
    │   │                        params, selectedFileId, camera {preset, nonce}; togglePlay restarts at end
    │   ├── useCityStore.ts      City 3D, session-only: cities{id→CityData}, order, presetId, status,
    │   │                        selectedId, camera {center, zoom?, bearing?, pitch?, nonce}.
    │   ├── useFormalStore.ts    Formal Lab, session-only: per studio {exampleId, source, result
    │   │                        {check, origin recording|runner, at}, status, error}; runner status;
    │   │                        reveal {workspace, range, nonce} (select a range in the editor)
    │   └── useAssetStore.ts     bitmaps: Map<imageId, ImageBitmap> (renderer input) +
    │                            urls: Map<imageId, objectURL> (table thumbnails). Closes/revokes on replace.
    │
    ├── lib/
    │   ├── idbStorage.ts        zustand StateStorage over idb-keyval (db 'data-race', store 'project')
    │   ├── assets.ts            Image blobs in IDB (db 'data-race-assets'): addImage(file)→id,
    │   │                        removeImage, getImageBlob, putImageBlob, hydrateImages(keepIds)
    │   │                        (also deletes orphans). Bitmaps resized to ≤256px on decode.
    │   ├── projectFile.ts       saveProjectFile() / openProjectFile(file): {app:'data-race', version:2,
    │   │                        dataset, source, settings, sourceName, images:{id: dataURL}}. Opens v1
    │   │                        (no source) too. downloadCsv(grid, name). Re-keys images on open.
    │   ├── loadCsv.ts           loadCsvText(text, fileName): parseGrid → store.loadSource → rewind
    │   │                        playback. Used by the dropzone, "Load sample" and first-visit boot.
    │   ├── loadEdgeList.ts      loadEdgeListText(text, name): parseGrid → parseEdgeList → graph store
    │   ├── loadCity.ts          openPreset(preset) (fly + fetch /cities/<id>.json once),
    │   │                        openLocation(center, zoom?) (fly; Overpass fetch unless inside a loaded
    │   │                        bbox; 30 s timeout; newer requests abort older), fetchLiveArea
    │   ├── graphAnalysisClient.ts  analyzeInWorker(data) → {result, cancel} (spawns graph.worker)
    │   ├── exportClient.ts      startVideoExport(job, bitmaps, onProgress) → {result: Promise<Blob>, cancel}.
    │   │                        Spawns the worker (new Worker(new URL('../workers/export.worker.ts',
    │   │                        import.meta.url), {type:'module'})), clones bitmaps before transfer.
    │   ├── leanRunner.ts        LEAN_RUNNER_URL (NEXT_PUBLIC_LEAN_RUNNER_URL, default 127.0.0.1:8787),
    │   │                        runnerHealth, verifyOnRunner(source, signal), loadRecording(id)
    │   ├── download.ts          downloadBlob(blob, name), baseName(fileName)
    │   ├── site.ts              SITE_URL (NEXT_PUBLIC_SITE_URL → VERCEL_PROJECT_PRODUCTION_URL →
    │   │                        localhost), SITE_NAME, SITE_DESCRIPTION, ROUTES (sitemap)
    │   └── utils.ts             cn() re-export (shadcn)
    │
    ├── data/
    │   ├── sampleDataset.ts     Deterministic fictional "coffee chains" CSV (seeded PRNG):
    │   │                        buildSampleCsv(), SAMPLE_FILE_NAME, SAMPLE_SETTINGS
    │   ├── sampleFriendGraph.ts Deterministic fictional Discord export: 61 friends, 5 groups,
    │   │                        4 planted bridges, 4 isolates; buildSampleFriendCsv()
    │   ├── erosionSnapshots.ts  3 generated repos (default-monorepo, high-churn-microservices,
    │   │                        legacy-decay): seeded per-file lifecycles (evergreen, standard, volcanic,
    │   │                        eroding, emerging, dormant); getErosionSnapshot(id) memoized;
    │   │                        registerErosionSnapshot (imports, unique ids "import-N")
    │   ├── formalExamples.ts    FORMAL_EXAMPLES: math (infinite-primes, gauss-sum, de-morgan) and
    │   │                        code (sorted-dedup, document-workflow, ledger-reducer) Lean sources
    │   └── cityPresets.ts       CITY_PRESETS (7 cities: id, area, center, zoom, bearing, halfSizeM),
    │                            DEFAULT_CITY_ID ("san-francisco"), snapshotUrl(id)
    │
    └── components/
        ├── ErrorBoundary.tsx    Class boundary with "Try again" / "Reset project"
        ├── AppNav.tsx           next/link tabs: Bar race (/race), Friend graph, City 3D, Code terrain,
        │                        then a "More" dropdown (shadcn dropdown-menu) with the two Formal Lab
        │                        studios. The menu portals to <body>, so it copies `dark` from the nav.
        │                        Each workspace's "Data Stage" title links back to the landing page.
        ├── landing/             Landing page parts. LiveRace = the real frameAt + renderFrame playing
        │                        the sample on a loop (ssr:false via HeroStage; pauses off screen,
        │                        starts paused on the last period under prefers-reduced-motion).
        │                        StageArt = seeded build-time SVGs (CsvPreview, GraphArt, CityArt,
        │                        TerrainArt), no client JS.
        ├── ui/                  shadcn generated: button dialog input label slider select tabs alert
        │                        tooltip popover progress switch table badge separator scroll-area checkbox
        ├── workspace/
        │   ├── Workspace.tsx    Page shell. useProjectBoot() gate; header (ProjectMenu + ExportDialog),
        │   │                    CsvDropzone, HealthAlerts, grid [Player | SettingsPanel], TableEditor.
        │   │                    Player and ExportDialog are next/dynamic({ssr:false}).
        │   ├── useProjectBoot.ts  ★ bootProject() singleton: persist.rehydrate() → load sample if
        │   │                    empty → hydrateImages(). MUST stay a singleton (see §7 #1).
        │   ├── CsvDropzone.tsx  react-dropzone; loadCsvText, sets title from filename,
        │   │                    clears subtitle/source. "Load sample" button.
        │   ├── TableEditor.tsx  Column setup bar (header row / name / category selects, period count
        │   │                    + "Select numeric columns"/Clear), summary line, name filter with
        │   │                    Hide/Show-matching bulk toggles, 50-row pager, "Edited CSV" and
        │   │                    "Chart-ready CSV" downloads. Renders <GridTable/>. id="column-setup".
        │   ├── GridTable.tsx    The raw grid: header <th> per column with role badge / Period
        │   │                    checkbox / "n/m numeric" hint; rows above the header dimmed +
        │   │                    read-only; header row highlighted; data rows get Show/Color/Icon
        │   │                    controls. Click-to-edit cells (one <Input> mounted at a time; Enter/
        │   │                    blur commit, Esc cancels). Non-numeric period cells red-tinted. Only
        │   │                    the name column is sticky-left (see §7 #11).
        │   ├── IconCell.tsx     Icon upload/replace/remove for one entity (was inside TableEditor).
        │   ├── SettingsPanel.tsx  title/subtitle/source, topN, secondsPerPeriod, numberFormat
        │   │                    (d3-format spec), bg/text color, corner radius
        │   ├── HealthAlerts.tsx Compact: one alert per kind in a fixed order, per-item kinds collapsed
        │   │                    in <details>; "mapping-uncertain" / "no-period-columns" get an
        │   │                    "Open column setup" button that scrolls to #column-setup
        │   └── ProjectMenu.tsx  Open project (.json) / Save project buttons
        ├── player/
        │   ├── Player.tsx       Mounts usePlayback + useKeyboardShortcuts; <Viewport/><ScrubControls/>
        │   ├── Viewport.tsx     aspect-video container, DPR-scaled canvas, ResizeObserver.
        │   │                    Draws from a usePlaybackStore.subscribe() so React does NOT
        │   │                    re-render per frame. Invalidates text cache after document.fonts loads.
        │   ├── usePlayback.ts   rAF loop: t += dt / spp × speed; dt clamped to 0.1 s; pauses at end;
        │   │                    restarts from 0 if play pressed at end.
        │   ├── useFrameContext.ts  useMemo(buildKeyframes + indexEntities) keyed on dataset/topN
        │   ├── useKeyboardShortcuts.ts  Space, ←/→ (step period), Home/End. Ignored in inputs/dialogs.
        │   └── ScrubControls.tsx  Restart, play/pause, slider (step 0.01), period + elapsed readout, speed
        ├── graph/               Friend graph workspace (route src/app/graph/page.tsx)
        │   ├── GraphWorkspace.tsx  Client boundary: bootGraph gate, useGraphAnalysis, header (nav +
        │   │                    GraphExportButtons), EdgeListDropzone, GraphWarnings, SummaryStats,
        │   │                    grid [GraphCanvas | side panel], NodeTable. GraphCanvas is ssr:false.
        │   ├── useGraphBoot.ts  ★ bootGraph() singleton: rehydrate graph store → sample if empty
        │   ├── useGraphAnalysis.ts  Runs the worker when `data` changes; stale jobs can't write back
        │   ├── GraphCanvas.tsx  Owns the Sigma instance + FA2 worker supervisor. Builds a display
        │   │                    graph from data+analysis (seeded community-blob positions unless
        │   │                    persisted ones exist); reducers read useGraphStore.getState() for
        │   │                    min-degree/selection/hover; a store.subscribe() drives refresh,
        │   │                    ego, re-layout and camera focus without React re-renders. Drag pins
        │   │                    nodes (fixed) and stops a running layout. ResizeObserver → resize.
        │   ├── sigmaRegistry.ts Live Sigma instance for PNG export / zoom buttons
        │   └── GraphControls, FriendSearch, NodeDetails, TopLists, SummaryStats, NodeTable,
        │                        GraphExportButtons, GraphWarnings, EdgeListDropzone, graphHooks
        ├── city/                City 3D workspace (route src/app/city/page.tsx)
        │   ├── CityWorkspace.tsx  Client boundary (`dark` wrapper, h-dvh), header + Entities CSV,
        │   │                    boots the default preset once; CityViewer is ssr:false
        │   ├── CityViewer.tsx   DeckGL (controlled viewState, FlyToInterpolator on camera.nonce) +
        │   │                    react-map-gl <Map> child. PathLayer roads + extruded PolygonLayer
        │   │                    buildings built from flattened "parts" (entityId per part);
        │   │                    selection via getFillColor/getColor + updateTriggers[selectedId];
        │   │                    LightingEffect; Escape/empty click deselect. Dev-only
        │   │                    `window.__cityDeck()` returns the Deck instance for debugging.
        │   ├── CitySearchBar.tsx  Preset <Select> + URL/coords input, error/loading/retry line
        │   ├── CityInspectionPanel.tsx  Glass drawer: kind badge, copy-id, physical tiles,
        │   │                    properties, <details> All OSM tags, OSM link
        │   └── ViewportControls.tsx  Zoom ±, reset north/tilt, 2D/3D
        ├── erosion/             Code terrain workspace (route src/app/erosion/page.tsx)
        │   ├── ErosionWorkspace.tsx  Client boundary (`dark`, h-dvh); ErosionCanvas is ssr:false; HUD on top;
        │   │                    the whole viewport is a dropzone for git log files (overlay + error alert)
        │   ├── ErosionCanvas.tsx R3F <Canvas flat>: lights, terrain, water, beacon, picker, CameraRig
        │   │                    (OrbitControls + eased preset flights), dev-only `window.__erosion`
        │   ├── ErosionTerrain.tsx / WaterTable.tsx  Meshes; store changes via subscribe (no re-render)
        │   ├── resources.ts     TerrainResources / WaterResources: three objects mutated per frame live
        │   │                    here (React Compiler forbids mutating useMemo values in components)
        │   ├── shaders.ts       GLSL: texelFetch displacement + ridged-noise crags; dFdx/dFdy faceted
        │   │                    normals; silt/sand/granite/snow/basalt + amber veins; water ripples + grid
        │   ├── scene.ts         Colours, light, fog, CAMERA_PRESETS, terrainEngineFor(id) (shared cache),
        │   │                    exaggerationFor (user × relief: use it for every height → y)
        │   ├── TerrainPicker.tsx Click (≤5 px move) → ray → marchHeightfield → dominantFile; SelectionBeacon
        │   ├── GitLogImport.tsx "Import a repository…" dialog (repo → commands to copy, file drop);
        │   │                    importGitLogFile (also used by the drop-anywhere viewport)
        │   ├── ErosionHUD.tsx   Controls (snapshot Select grouped Imported / Samples, λ as log half-life,
        │   │                    water, exaggeration), legend, playback bar (play, scrubber, date, 1/2/4×,
        │   │                    camera presets); mounts <GitLogImportDialog/>
        │   ├── FileInspector.tsx Drawer: cluster badge, class, elevation, commits, churn, last commit,
        │   │                    sparkline (bucketLabel caption); "Deleted on … after N commits"
        │   ├── useErosionPlayback.ts  rAF loop (30 s per window at 1×), Space / ←→ / Esc
        │   └── format.ts        Dates (UTC), formatAgo (up to years), bucketLabel (Daily … N-month),
        │                        halfLifeDays, class colours
        ├── formal/              Formal Lab (routes src/app/formal-lab/**)
        │   ├── FormalLabWorkspace.tsx  Client boundary (`dark`, h-dvh): header + the studio for its
        │   │                    route; both studios are next/dynamic({ssr:false}); useRunnerProbe()
        │   ├── StudioChrome.tsx Shared toolbar (example picker, Verify / Ctrl+Enter, Cancel, Reset,
        │   │                    runner status) and VerdictBar; useCheckedDocument / useIsCurrent
        │   ├── formalActions.ts selectExample, verifyWorkspace (aborts the previous check),
        │   │                    cancelCheck, probeRunner, useExampleRecording (public/formal/<id>.json)
        │   ├── LeanProofEditor.tsx  CodeMirror; `part` = spec | impl shows one window of the file
        │   │                    (line numbers and diagnostics stay in whole-file lines)
        │   ├── leanEditorSetup.ts  Lean highlighting, abbreviation input (Prec.highest), lint source
        │   ├── MathProofStudio.tsx  Editor | AcademicProofViewer; LaTeX copy and .tex download
        │   ├── AcademicProofViewer.tsx  Paper view: statements, steps with goals, status chips
        │   ├── CodeSpecPlayground.tsx  Spec / implementation editors | results (spec check list,
        │   │                    state machine, step chart, #eval results; dimmed when stale)
        │   ├── StateMachineDiagram.tsx / StepChart.tsx  SVG; trace stepper / hover + table view
        │   └── TeX.tsx          KaTeX render (trust: \htmlClass only)
        └── export/
            └── ExportDialog.tsx Tabs: Video (probe plan → fps select → progress/cancel → download)
                                 and PNG snapshot (current t).
```

**Tests** (`pnpm test`, 269 passing in 26 files as of 2026-12-10; `core/formal/*.test.ts` run against the recorded Lean output in `public/formal` plus `failing.fixture.json` (a real failing check) and cover the outline, goals, Lean → LaTeX, the proof document and verdict, #eval values and the playground; `core/erosion/*.test.ts` + `data/erosionSnapshots.test.ts` cover decay maths, splatting, sigma/relief, layout, picking, inspection, git log parsing/import and the sample lifecycles; `core/city/{geoParsers,osm}.test.ts` cover URL formats, OSM parsing, rings, CSV): `core/parser/*.test.ts` (grid, columnMapping, buildDataset, chartReadyGrid, parseWideCsv, parseNumber), `core/timeline/timeline.test.ts`, `core/render/textCache.test.ts`, `core/graph/{parseEdgeList,metrics}.test.ts`. Pattern: pure functions with fixture data; parser tests inject `idFactory` for deterministic ids.

## 6. Verified so far (2026-09-13, Chrome via the in-app browser)

- Parser: BOM, CRLF, quoted commas, currency/percent/accounting, `n/a`, non-numeric flagged, empty rows excluded, duplicates warned, image column ignored with notice.
- Preview: renders sample on first load; play/scrub/speed/keyboard; bars slide & re-rank smoothly; entity edits (name/color/show) and settings update live.
- Persistence: title, entity edits, and uploaded icons survive multiple reloads. Orphaned image blobs get cleaned on boot.
- Export: 211-frame 1080p30 MP4 in ~2–5 s (4.5 MB), decodes as 1920×1080 / 7.03 s, mid-video frame matches preview (Inter font loaded in worker, icon composited). PNG 1920×1080. Cancel mid-render leaves no error/output. **Also verified against the production `out/` static build** served on a plain HTTP server — worker chunk resolves correctly.
- `pnpm test` / `typecheck` / `lint` / `format` / `build` all clean.

**2026-09-15, column mapping (Chrome via the in-app browser), using the real World Bank GDP export (`API_NY.GDP.MKTP.CD_DS2_en_csv_v2_*.csv`, 270 lines × 71 cols):** auto-mapping picks header row 3, `Country Name`, 66 period columns, leaves `Country Code`/`Indicator Name`/`Indicator Code` + the trailing empty column unused, reports 4 genuinely empty rows and zero non-numeric cells; chart renders 1960→2025. Verified: cell edit to `abc` → red cell + non-numeric warning, edit back clears it; unticking/reticking a period column and swapping the name column keep entity ids and a custom colour; filter "income" + Hide → 11 aggregates drop out of the chart; reload restores grid/mapping/colour/toggles from IDB (persist v2); Save → Open round-trips (575 KB), a v1 project file opens with a synthesised grid; "Edited CSV" = 268×71 with edits, "Chart-ready CSV" = `Name,1960…2025` × 265 rows; sample loads with `confident=true` and no alerts; 211-frame MP4 export still works.

**2026-10-03, friend graph (Chrome via the in-app browser, sample data):** analysis recovers all 5 planted groups (modularity 0.69) and flags the planted bridges; click/search/top-list/table selection opens the drawer and centres the camera with non-neighbours dimmed; click stage deselects; synthetic drag moves + pins a node without selecting it; min-degree 5 → 34 of 61 shown with the summary unchanged; repulsion change re-runs layout; Show me adds the You node + spokes; reload restores graph, positions, settings and colours without re-layout; PNG (1407×1223) and Metrics CSV (header + 61 rows, 18-digit ids intact) captured via a `URL.createObjectURL` hook; `/` ↔ `/graph` round trips leave one Sigma instance and no errors; the static `out/` build runs the analysis worker and the FA2 blob worker. **Not verified:** a real Discord export at scale (~1000 friends).

**2026-10-04, City 3D (Chrome via the in-app browser):** SF renders on load (898 buildings / 688 roads); hover + click select a building (panel shows tagged height, properties, OSM tags; fill turns blue) and a road (width/length/class); Escape and close deselect; all 7 presets load and fly; Google URL `@37.7749,-122.4194,16z` live-fetches Civic Center from Overpass in ~2 s (862 buildings); a pasted point inside a loaded area flies with zero Overpass calls; invalid text / short link show their reasons; Entities CSV = 12,894 rows = unique entities on screen across 8 areas; `/`↔`/graph`↔`/city` round trips leave 2 canvases; static `out/city.html` loads snapshot + basemap with no worker errors. Picking also verified via `__cityDeck().pickObject(s)` because the hidden pane pauses rAF. **Not verified:** Firefox/Safari, touch rotate, very dense live areas (Overpass timeouts).

**2026-12-09, Code terrain (Chrome via the in-app browser):** all 3 snapshots render (130 k tris, 3 draw calls); a frame (states + 256² grid) costs ~1.1 ms in node, ~3 ms per scrub step in dev; land pixels read slate-500/600 as specified; volatile peaks show crags + amber veins; legacy-decay's old continent sinks over the year while `app/next` rises. Clicking a peak selects that file (beacon + drawer); clicking water picks the submerged file below (intended); clicking sky deselects; an orbit drag never selects; Space/Esc work; scrubbing updates the drawer; switching snapshot clears selection. `next build` emits `/erosion`. **Not verified:** real-speed playback (pane throttles rAF), Firefox/Safari, touch.

**2026-12-09, git log import:** vite (vitejs/vite) exports from a history-only clone: last year (1,254 commits → 1,427 files, parse+build ~30 ms) and full history (9,944 commits / 6.6 years → 3,000 of 5,404 files, ~65 ms); ~1.3 ms per frame in node, ~3–4 ms per scrub step in dev. Dialog commands fill from `owner/repo` or a URL; dialog file input and drop-anywhere both import; a non-log file shows an error and keeps the current terrain; imports list above samples. Clicking a peak selects its owner (`create-vite/src/index.ts`, 100/100, 71 commits); a deleted file shows "Deleted on …" after its deletion and "Not created yet" before its first commit. Samples render as before. **Not verified:** UTF-16 export from a real Windows PowerShell 5.1 session (unit-tested only), repos with non-ASCII paths in practice.

**2026-12-10, Formal Lab (Chrome via the in-app browser):** all 6 recordings render with the seal while the runner is off. With `pnpm lean:serve`: a live check takes ~1 s (~10 s on the first check after Docker has been idle); breaking the Gauss rewrite gives "Not verified", gutter markers and the error pinned to the failing step; clicking a step selects its source; the `.tex` Blob is correct. Code playground: line numbers follow the whole file in the split editors; adding a `draft → approved` shortcut to the workflow spec fails both theorems on case `draft.approve`, and the two theorems built on them read "uses a failed proof". The More menu opens with dark tokens on `/formal-lab` and light ones on `/race`.

**Not verified:** WebM fallback and "unsupported" notice paths (only Chrome was available); real browser download UX (downloads were intercepted in the sandbox); Vercel deploy.

## 7. Gotchas & hard-won knowledge

1. **Boot must be a singleton.** React StrictMode double-mounts effects → two concurrent `persist.rehydrate()` calls; the first resolves before hydration finishes, sees an empty store, and overwrites the saved project with the sample. `bootProject()` in `useProjectBoot.ts` guards this with a module-level promise. Don't call `rehydrate()` anywhere else.
2. **zustand selectors must return stable references.** `s.dataset?.periods ?? []` triggers "getServerSnapshot should be cached" infinite-loop errors. Use module-level constants (`NO_PERIODS`, `NO_WARNINGS`).
3. **`ssr: false` dynamic imports only work inside client components** in Next 16. `Workspace.tsx` is the client boundary that dynamically imports `Player` and `ExportDialog`.
4. **Worker fonts:** the worker can't see CSS `@font-face`. `loadChartFonts(self.fonts, origin)` loads the same `/fonts/*.woff2` files. Keep `fonts.ts` unicode ranges in sync with `globals.css`.
5. **Transferring an ImageBitmap detaches it.** `exportClient.ts` clones via `createImageBitmap(bmp)` before `postMessage(..., [bitmaps])`; the worker closes its copies in `finally`.
6. **Axis uses `xMax × 1.05` without `.nice()`** on purpose — nicing snaps the domain and makes bars visibly jump between frames.
7. **`out/` locks on Windows** while something serves it (EBUSY on `next build`). Stop any static server before rebuilding.
8. **The in-app browser pane throttles rAF**, so preview speed looks slow there. The `dt ≤ 0.1 s` clamp in `usePlayback` is why; real browsers are fine. Use `resize_window` 1400×1000 for screenshots, or inspect via `javascript_tool`.
9. `next dev` re-adds the auto-generated block at the top of `AGENTS.md`. Leave it; project instructions go below it.
10. `mediabunny` typings live in `node_modules/mediabunny/dist/mediabunny.d.ts`; Next 16 docs in `node_modules/next/dist/docs/` (read before using unfamiliar Next APIs — the framework has changed from training data).
11. **Every `position: sticky` table cell is its own compositor layer.** Pinning row-number + controls + name (3 × 100 rows) made the grid table stall painting in Chrome. Only the name column is sticky now; keep it that way or virtualise.
12. **Period-column heuristic:** a column is auto-ticked only if ≥ 1 cell parses and ≥ 80 % of its non-blank cells parse. A column that is _all_ bad values (or all blank, like the World Bank trailing column) is left unticked with an "unused columns" note — the user can tick it by hand. `suggestMapping().confident` is false when the header isn't row 1, any non-blank column is unassigned, or > 5 % of period cells are unparsable; that drives the "Check the column setup" nudge, which `setMapping` clears and `setCell` preserves.
13. **`parseGrid` drops fully blank lines** (PapaParse `skipEmptyLines: "greedy"`), so the "Edited CSV" download of a file with blank lines has fewer rows than the original. Cells are otherwise verbatim.
14. **Entity ids are stable via `sourceRow`.** `buildDataset(..., { prev })` reuses the previous entity for the same grid row. A new row (e.g. typing a name into a previously blank name cell) gets a fresh id; blanking a row's name drops its entity and its colour/icon overrides with it.
15. **zustand `persist` re-serialises the whole grid on every `set`.** Fine for the 300 KB World Bank file; a multi-MB CSV would make each cell edit noticeably slow. Throttle persistence if that ever matters.
16. **Discord ids are strings end-to-end.** Snowflakes exceed 2^53; never `Number()` them or sort them numerically. `parseGrid` already keeps cells as text.
17. **`bootGraph()` is the graph store's only rehydrate path** (same StrictMode singleton reasoning as #1).
18. **Louvain is seeded** (`DEFAULT_ANALYSIS_SEED`) so groups and colours are stable across reloads; communities are renumbered largest-first, so "Group 1" is always the biggest.
19. **Sigma edge alpha is eaten by antialiasing.** ~1 px WebGL lines are mostly feather, so an rgba alpha of 0.2 renders near-invisible. Edges use `rgba(71,85,105,0.5)`. Verify edge colours by exporting a PNG and inspecting pixels, not with downscaled pane screenshots.
20. **Sigma only listens to `window.resize`.** `GraphCanvas` adds a ResizeObserver (skipping 0×0 sizes during route transitions, which throw) and sets `allowInvalidContainer`.
21. **The FA2 worker snapshots `fixed` at start** and overwrites positions while running, so dragging stops the layout first. Graph structure changes (ego toggle) respawn the FA2 worker automatically.
22. **Static export prefetch 404s locally.** Next 16 writes nested RSC segment files as folders (`out/graph/__next.graph/__PAGE__.txt`) but requests `/graph/__next.graph.__PAGE__.txt`; a plain `python -m http.server` 404s it (prefetch only, navigation still works). `/graph` is `out/graph.html` locally.

23. **maplibre-gl 6 breaks under Turbopack.** v6 is ESM-only and loads its worker from `new URL('./maplibre-gl-worker.mjs', import.meta.url)`, which 404s once bundled ("Worker failed to load"). v5 inlines the worker as a blob. Stay on `maplibre-gl@^5` until that's solved (or copy the worker into `public/` + `setWorkerUrl`). A running `next dev` keeps the old resolution after a dependency swap; touch the importing file or restart.
24. **Overpass etiquette.** The public instance rate-limits (429) and times out (504) under load; `pnpm city:snapshots` backs off and retries, and can be run per city (`pnpm city:snapshots boston`). Node's fetch needs a `User-Agent` or Overpass answers 406. Snapshots are 0.3–2.2 MB raw but ~160–240 KB gzipped (Berlin is big because its OSM data is richly tagged).
25. **OSM modelling quirks.** Some towers also have an underground footprint way (`layer=-1`) that would z-fight; `parseOverpass` skips `layer<0` / `location=underground`. `building=roof` without `min_height` renders as a 1 m slab at the top. `building:part` is ignored (outline height only). deck's extruded polygons take the base from the positions' z, so `min_height` works by giving rings z = minHeight and elevation = height − minHeight.
26. **Hidden in-app browser pane pauses rAF**, so deck never resizes its canvas (stays 300×150) and screenshots time out. Use `window.__cityDeck().pickObject(s)` / `deck.props.onClick(info)` / DOM reads to verify instead.
27. Radix `<SelectContent>` portals outside the `.dark` wrapper; it gets `className="dark"` itself so the dropdown uses dark tokens.

28. **Moving the project folder breaks `node_modules` on Windows.** pnpm links are absolute junctions; after `Data Race/Data-Race` → `Data Stage/Data-Stage`, the first `pnpm <script>` wiped the virtual store and stopped on an access error. `pnpm install --frozen-lockfile` from PowerShell restores it from the local store. In Git Bash, run tools from `node_modules/.bin` if pnpm misbehaves.
29. **Code terrain displacement is GPU-only.** The plane is flat on the CPU (`frustumCulled={false}`), so R3F's raycast can't pick peaks. `TerrainPicker` marches the camera ray against the engine's last heightmap instead (crag noise ignored, within ~2 world units).
30. **React Compiler lint vs three.js.** Assigning to anything returned by `useMemo` (uniforms, `needsUpdate`) fails `react-hooks/immutability`; wrap such objects in a class and call methods. `useMemo` deps on the mutable engine trip `preserve-manual-memoization`; key on primitives (snapshotId, λ) instead.
31. **Pane screenshots look washed out on dark 3D scenes.** Read actual pixels (canvas `toDataURL` → 2D canvas `getImageData`) before retuning colours. `preserveDrawingBuffer` is on for this.
32. **Don't use `--numstat` on a history-only clone.** It needs file contents, so git fetches blobs from the remote one commit at a time (vite: 20 commits took 9 s). The import format is `--name-status --no-renames` (rename detection also needs contents). Recommend no `--%` prefix in the format: in PowerShell `--%` is the stop-parsing token (the parser still accepts a leading `--`).
33. **Height scale has two parts.** World y = `heightToY(h, exaggerationFor(state))` = user exaggeration × engine relief. Anything new that places objects on the terrain must use `exaggerationFor`, or it floats above / sinks into imported repos.
34. **Console errors from earlier page loads linger in dev.** A hot reload that lands between two related edits can log e.g. `exaggerationFor is not defined` once. Reload the page and re-read the console before chasing it.
35. **Real repos break assumptions the samples don't.** vite's history has a path that is both a file and a folder (crashed the layout), a release bot that makes one `package.json` dwarf everything (hence the 98th-percentile peak), and `fix(deps)` bumps plus a CHANGELOG that would otherwise dominate (hence `isFixSubject` and the excludes). Test terrain changes on an imported repo, not only the samples.
36. **Formal Lab never trusts a check of different text.** A result carries its `source`; the seal, diagnostics and the playground's results apply only while the editor text equals it. Keep that check wherever a result is shown.
37. **A `sorryAx` in a theorem's axioms isn't always its own sorry.** When a declaration fails, Lean stands `sorryAx` in for it everywhere it's used; `buildProofDocument` reports those dependants as `blocked`, not `sorry`.
38. **CodeMirror lint refresh.** `forceLinting` only runs if a lint is already pending; a new Lean result is pushed with the `leanCheckArrived` effect plus `needsRefresh`. The `\`-abbreviation handler needs `Prec.highest`, or `closeBrackets` takes `(` first.
39. **The Lean runner is localhost-only on purpose.** It runs arbitrary Lean (`#eval` executes code), so it binds 127.0.0.1 and answers CORS only for local origins. Don't expose it or add a hosted route without a new decision.
40. **After editing an example, re-record it** (`pnpm lean:image` once, then `pnpm lean:record <id>`). Tests read the recordings, so a stale one fails them.

## 8. Suggested next steps (not yet requested — confirm with Winston first)

- Deploy `main` to Vercel (static export, no env vars needed) and smoke-test all four routes there.
- Housekeeping: point `origin` at `WinstonTa/Data-Stage`, delete the merged feature branches (§0), `git fetch --prune`.
- Test in Firefox/Safari for the WebM fallback + notice.
- Polish candidates: gridline fade when tick set changes; per-category legend; "step" motion toggle; 4K export (needs codec probe at 3840×2160 and bitrate scaling — already parametrised in `exportVideo.ts`); image-URL column support (fetch + CORS).
- Table editor follow-ups: "no header row" mode; add/delete rows; virtualised rows for very large files; throttled persistence (see §7 #15); a "hide aggregates" preset for World Bank files (their `Metadata_Country_*.csv` has a blank Region for aggregates).
- Friend graph follow-ups: test a real ~1000-friend export (betweenness + FA2 timing); community renaming; hide-isolates toggle; ego-network view (radius-1 subgraph of one friend); dark-mode canvas colours.
- City 3D follow-ups: metrics-CSV import joined on entity id → choropleth / height-by-metric; persist last area + camera; `building:part` + roof shapes; terrain; PNG export of the view; MVT tile streaming for city-scale areas; per-city attribution of height confidence (Paris is mostly level-derived, ~30 % estimated).
- Code terrain follow-ups: live GitHub API ingestion (token field; see the rate-limit note in §2), parse imports in a worker for 100 MB+ logs, persist imports in IndexedDB, folder filter for monorepos, co-change fault lines, directory label billboards (use `snapshot.directories`), optional smooth normals.
- Formal Lab follow-ups (deferred on purpose): Workspace B (CSV auditor), hand-offs to the chart workspaces, a hosted runner, Mathlib. Smaller: keep editor text across reloads, a goal view at the cursor, add the `/formal-lab` routes to `ROUTES` in `src/lib/site.ts` (sitemap).
- Playwright smoke test for the export path so regressions are caught outside a manual browser session.

## 9. Commands

```bash
pnpm dev          # http://localhost:3000 (or the in-app browser "dev" launch config)
pnpm test         # vitest run
pnpm typecheck    # tsc --noEmit  (needs a prior `next build`/`dev` for generated Next types)
pnpm lint
pnpm format
pnpm lean:image   # build the Lean Docker image (once; needs Docker)
pnpm lean:serve   # local Lean runner for Formal Lab "Verify" (127.0.0.1:8787)
pnpm lean:record  # re-record public/formal/<id>.json from the examples
pnpm build        # static export → out/
pnpm city:snapshots [id…]   # regenerate public/cities/*.json from Overpass
```

Routes: `/` landing page, `/race` bar race, `/graph` friend graph, `/city` City 3D, `/erosion` Code terrain.

To get a git log export for testing `/erosion` (seconds, even for big repos; see §2 and §7 #32):

```bash
git clone --filter=blob:none --no-checkout https://github.com/vitejs/vite.git
cd vite
git log --name-status --no-renames --format="%H%x09%at%x09%s" > vite-history.txt
```

## 10. Checklist for a new task

1. Read §0–§2 and the part of §5 you'll touch. Check §7 for gotchas in that area.
2. If the request touches a locked decision (§2) or is ambiguous about scope, ask first. For big features, propose phases and confirm.
3. Branch from `main` (or wherever Winston says) using the naming in §0. Don't commit to `main` directly.
4. Keep `src/core/**` pure, and add `*.test.ts` next to new pure logic.
5. Verify in the browser (`.claude/launch.json` → `dev`, or the already-running server on :3000). For canvas and WebGL output, read pixels or state through `javascript_tool` rather than trusting pane screenshots.
6. Run `pnpm test && pnpm typecheck && pnpm lint && pnpm build`, then `pnpm format` (Prettier, 80 cols).
7. Update this file: repo map (§5), a dated "Verified" entry (§6), new gotchas (§7), next steps (§8), and §0 if branch or PR state changed. Update the README if users would notice the change.
8. Report what was verified and what wasn't. Commit, push and open a PR only when asked (push over HTTPS, see §0).
