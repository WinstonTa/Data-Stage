# 🏁 Data Stage

> Interactive data visualizations in the browser: animated bar chart races,
> friend graphs, 3D cities, code terrain and Lean-checked proofs. No server,
> no uploads.

Data Stage is a client-only web app with six workspaces, switched from the
tabs at the top of each page (the Formal Lab studios are under **More**):

| Workspace                       | Route              | What it does                                                                         |
| :------------------------------ | :----------------- | :----------------------------------------------------------------------------------- |
| **Bar race**                    | `/race`            | Wide CSV → editable table → 60 fps animated bar chart race → 1080p MP4 or PNG export |
| **Friend graph**                | `/graph`           | Discord friend edge list → force-directed network with groups, bridges and metrics   |
| **City 3D** (beta)              | `/city`            | Every OpenStreetMap building and road as a clickable 3D entity with a stable id      |
| **Code terrain** (beta)         | `/erosion`         | A git repository as living 3D terrain: activity lifts files, neglect erodes them     |
| **Math Proof Studio** (beta)    | `/formal-lab`      | Lean 4 proofs, checked by Lean and typeset as a paper; LaTeX export                  |
| **Code Spec Playground** (beta) | `/formal-lab/code` | An implementation proved equal to its spec; `#eval` drawn as diagrams and charts     |

Everything runs in your browser. Files you drop in never leave the machine
(the only network calls are City 3D's map tiles and live OpenStreetMap
fetches, plus the Formal Lab's optional Lean runner on your own machine).

## ⚡ Bar Race Features

- **Messy CSVs welcome:** the table editor shows the file as uploaded,
  guesses the header row, name column and period columns, and lets you fix
  the mapping or edit any cell.
- **Last-value retention:** an entity appears at its first value and holds
  its last known value through gaps. Bars slide and re-rank smoothly, and
  fade in and out at the edge of the top N.
- **Data health alerts:** non-numeric cells, empty rows, duplicate names and
  unused columns are flagged, with a shortcut to the column setup.
- **Custom look:** title, subtitle, source line, number format, colours per
  entity or category, corner radius, top N (3–25) and seconds per period.
  Upload an icon per entity; it's drawn as a circular badge on the bar.
- **Deterministic video export:** 1080p MP4 (H.264) at 30 or 60 fps,
  rendered frame by frame in a Web Worker with WebCodecs and muxed by
  `mediabunny`. Falls back to WebM (VP9) where H.264 encoding isn't
  available. PNG snapshots of any moment.
- **Auto-save:** the project (data, mapping, settings, icons) is kept in
  IndexedDB, and can be saved and reopened as a `.datastage.json` file.

## 🏗 Architecture Overview

```
 UI (React, 'use client')                  Core (pure TypeScript, no DOM)
┌──────────────────────────┐   actions    ┌────────────────────────────────┐
│ Table editor, settings,  │────────────▶ │ parser/   CSV → grid → dataset │
│ health alerts            │              │ timeline/ keyframes, frameAt(t)│
│ Player (canvas + scrub)  │◀── reads ─── │ render/   Canvas 2D, 1920×1080 │
│ Export dialog            │              │ export/   PNG + video stepping │
└────────────┬─────────────┘              └───────────────┬────────────────┘
             │ zustand stores (IndexedDB persist)         │ same code runs in
             ▼                                            ▼
   main-thread preview (rAF)              export.worker.ts (OffscreenCanvas
                                          + WebCodecs + mediabunny)
```

`frameAt(t)` is the single source of truth for what's on screen: the preview
calls it every animation frame, the exporter calls it once per video frame,
so the video matches the preview pixel for pixel. The friend graph's heavy
metrics also run in a worker; City 3D uses deck.gl and Code terrain uses
three.js, each with its own pure, unit-tested core under `src/core/`.

## 💻 Tech Stack

| Layer           | Technology                                                    |
| :-------------- | :------------------------------------------------------------ |
| Framework       | Next.js 16 (App Router, static export), React 19, TypeScript  |
| UI              | Tailwind CSS 4, shadcn/ui (Radix), lucide-react               |
| State           | zustand 5, persisted to IndexedDB via idb-keyval              |
| Data            | PapaParse, d3-scale / d3-array / d3-format                    |
| Bar race render | Canvas 2D (Inter font, cached text metrics, high-DPI scaling) |
| Video           | WebCodecs `VideoEncoder` + mediabunny (MP4 / WebM)            |
| Friend graph    | graphology (Louvain, betweenness, ForceAtlas2), Sigma.js 3    |
| City 3D         | deck.gl 9, MapLibre GL 5 via react-map-gl, OpenStreetMap data |
| Code terrain    | three.js, React Three Fiber, drei, custom GLSL shaders        |
| Tooling         | pnpm, Vitest, ESLint, Prettier                                |

## 📁 Repository Structure

```text
src/
├── app/                 Routes: / (bar race), /graph, /city, /erosion
├── core/                Pure TypeScript, unit-tested, shared with workers
│   ├── parser/          CSV grid, column mapping, dataset building, health checks
│   ├── timeline/        Keyframes and frameAt(t)
│   ├── render/          Canvas 2D bar race renderer
│   ├── export/          Codec probe, PNG and video export
│   ├── graph/           Edge-list parsing and network metrics
│   ├── city/            OSM parsing, geo helpers, location-URL parsing
│   └── erosion/         Terrain model, layout, picking, git log import
├── components/          React UI per workspace (+ shadcn/ui in ui/)
├── stores/              zustand stores
├── workers/             Video export and graph analysis workers
├── lib/                 IndexedDB storage, project files, loaders, downloads
└── data/                Sample datasets, city presets, sample repos
docs/HANDOFF.md          Architecture, decisions and gotchas for contributors
```

## 📄 CSV Format Specification

Data Stage reads **wide-format** CSVs: one row per entity, one column per period.

```csv
Name,Category,2000,2001,2002
Alpha,Tech,120,128,140
Beta,Finance,95,102,99
```

- **Name:** The label on each bar.
- **Category (optional):** Entities in the same category share a colour.
- **Period columns:** Any header (`2000`, `Q1 2024`, `Week 3` …). Cells may use
  `$1,234`, `45%`, `(300)` or `1.2e6`; blanks and `n/a` are treated as missing,
  and an entity holds its last known value through gaps.

Messy real-world exports work too. The table editor shows the file exactly as
uploaded and guesses the **header row**, **name column** and **period
columns** — for example a World Bank download with a preamble, `Country Code`
/ `Indicator Name` columns and a trailing empty column is mapped
automatically. If the guess is wrong, pick the header row and name column in
the table, tick or untick a column's **Period** box, click any cell to edit it,
filter rows by name to hide aggregates in bulk, and download either the edited
file or a clean **chart-ready CSV** (`Name, [Category], periods…`).

## 🕸 Friend Graph (`/graph`)

A second workspace turns a Discord friend list into an interactive network:
force-directed layout (ForceAtlas2, WebGL via Sigma.js), Louvain friend groups
as colours, node size by number of mutuals, ringed "bridge" friends (high
betweenness, linking different groups), click-to-highlight, search, a sortable
table of every friend, and **PNG** / **Metrics CSV** exports. Everything is
computed in the browser.

It reads an **edge-list** CSV:

```csv
Friend_ID,Friend_Username,Friend_DisplayName,Mutual_ID,Mutual_Username,Mutual_DisplayName
123456789012345678,ann,Ann,234567890123456789,bob,Bob
234567890123456789,bob,Bob,123456789012345678,ann,Ann
345678901234567890,cy,Cy,,,
```

- Each non-empty `Mutual_ID` is an undirected connection; listing a pair from
  both sides is expected and merged.
- Rows with an empty `Mutual_ID` keep friends who have no mutuals.
- Only `Friend_ID` and `Mutual_ID` are required; headers are matched
  case-insensitively. Ids are kept as text, so 18-digit Discord ids stay exact.
- You (the account owner) aren't in the file; the **Show me** toggle draws a
  "You" node for context without affecting any metric.

## 🏙 City 3D (`/city`, experimental)

A third workspace renders a city's buildings and roads as discrete, clickable
3D entities (deck.gl over a dark MapLibre basemap). Hover highlights an entity;
click opens a panel with its id, height/width/length, curated properties and
raw OpenStreetMap tags.

- **Presets:** Paris, Berlin, Moscow, Long Beach, Los Angeles, San Francisco and
  Boston ship as bundled downtown snapshots (`public/cities/*.json`, ~1.2 km
  square each). Regenerate them with `pnpm city:snapshots [id…]`.
- **Anywhere else:** paste a Google Maps URL (`…/@lat,lng,16z`, place links,
  `?q=`) or `lat, lng`. Areas not already loaded are fetched live (~1 km square)
  from the public Overpass API. Short links (`maps.app.goo.gl`) can't be
  resolved in the browser. Paste the full URL instead.
- **Join keys:** every entity id is its OSM element (`way/123`,
  `relation/456`), kept as text. **Entities CSV** exports one row per building
  and road for joining other datasets.
- Heights come from OSM `height`, else `building:levels × 3.2 m`, else a
  per-type estimate; the panel says which.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors (ODbL); basemap tiles by [OpenFreeMap](https://openfreemap.org).

## ⛰ Code Terrain (`/erosion`, experimental)

A fourth workspace renders a repository as living 3D terrain (three.js via
React Three Fiber). Files sit on a map laid out by folder, so top-level
folders become islands and related files merge into ridges.

- **Uplift:** each commit pushes its file up; the push decays exponentially
  (adjustable erosion rate λ / half-life), so untouched files sink.
- **Roughness:** bug-fix bursts tear files into dark, jagged crags with glowing
  amber fault veins; stable, maintained files weather into smooth granite.
- **Water table:** a translucent plane marks the relevance threshold. Files
  that erode below it are submerged but stay clickable.
- **Playback:** scrub or play the 12-month timeline at 1×/2×/4×. Click the
  terrain to drop a beacon and open a drawer with the file's elevation,
  classification, commits, churn and a commit/elevation sparkline.
- **Data:** three bundled sample repositories (generated, deterministic), or
  any real repo you export with git. **Import a repository…** shows the
  commands; a history-only clone is enough (seconds even for large repos):

  ```bash
  git clone --filter=blob:none --no-checkout https://github.com/vitejs/vite.git
  cd vite
  git log --name-status --no-renames --format="%H%x09%at%x09%s" > vite-history.txt
  ```

  Drop `vite-history.txt` on the terrain. Fixes are read from commit subjects;
  lockfiles, changelogs and vendored files are skipped; up to 3,000 of the
  most-changed files are shown.

## ∑ Formal Lab (`/formal-lab`, experimental)

Two studios for [Lean 4](https://lean-lang.org) proofs, under **More** in the
navigation bar. Lean checks every claim: nothing is marked verified unless Lean
accepted the exact text on screen with no errors, no `sorry` and only the
standard axioms.

- **Math Proof Studio** (`/formal-lab`): write a proof on the left and read it
  typeset as a paper on the right: definitions, theorem statements, and each
  tactic step with the goal before and after. Click a step to jump to its
  source. Copy the LaTeX or download a `.tex` file. Type `\forall`, `\le`,
  `\N` and so on for ∀, ≤, ℕ.
- **Code Spec Playground** (`/formal-lab/code`): a simple specification and a
  fast implementation side by side, with the theorems that prove they agree.
  `#eval` output is drawn as a state-machine diagram you can step through, or
  as a step-count chart.

Six examples ship with recorded Lean output, so both pages work with no setup.
To check your own edits, run the local Lean runner (needs
[Docker](https://www.docker.com)). Each check runs in a fresh container with
no network access:

```bash
pnpm lean:image   # once: build the Lean 4.36.0 image
pnpm lean:serve   # runner on http://127.0.0.1:8787; press Verify or Ctrl+Enter
```

Core Lean only (no Mathlib). Set `NEXT_PUBLIC_LEAN_RUNNER_URL` to use a runner
on another port.

## 🚀 Getting Started

### Prerequisites

- **Node.js** 20.9 or later
- **pnpm** (the repo pins pnpm 12 via `packageManager`; `corepack enable`
  picks it up)
- **Browser:** Chrome or Edge recommended. Video export needs WebCodecs;
  other browsers still get the preview and PNG export.

### Run it

```bash
git clone https://github.com/WinstonTa/Data-Stage.git
cd Data-Stage
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) for the landing page; the
workspaces live at `/race` (bar chart race), `/graph`, `/city`, `/erosion`,
`/formal-lab` and `/formal-lab/code`.
Each workspace loads with sample data, so there's something to look at right
away.

### Scripts

| Command                     | What it does                                  |
| :-------------------------- | :-------------------------------------------- |
| `pnpm dev`                  | Development server on port 3000               |
| `pnpm build`                | Static export to `out/` (deployable anywhere) |
| `pnpm test`                 | Unit tests (Vitest)                           |
| `pnpm typecheck`            | TypeScript check                              |
| `pnpm lint` / `pnpm format` | ESLint / Prettier                             |
| `pnpm city:snapshots [id…]` | Regenerate the bundled City 3D snapshots      |
| `pnpm lean:image`           | Build the Formal Lab's Lean Docker image      |
| `pnpm lean:serve`           | Local Lean runner for Formal Lab "Verify"     |
| `pnpm lean:record [id…]`    | Re-record the bundled Lean examples           |

---

## 🎥 How In-Browser Video Export Works

Screen recording drops frames whenever the computer stutters. Data Stage
renders the video deterministically instead:

1. The export runs in a Web Worker on an `OffscreenCanvas`, separate from the
   preview.
2. For each frame `f`, it computes the exact chart state at time
   `f / fps` seconds and draws it with the same renderer as the preview.
3. Each frame goes to the browser's hardware `VideoEncoder` (H.264, or VP9 as
   a fallback) at 12 Mbps.
4. `mediabunny` muxes the encoded frames into an MP4 (or WebM) file, ready to
   download.

A 7-second 1080p30 race exports in a few seconds. Cancelling stops cleanly
with no partial file.

---

## 🛡 Design Notes

- **Text metric caching:** text widths are memoised so `measureText` isn't
  called every frame.
- **Fractional ranks:** ranks are interpolated as floats, so bars slide past
  each other instead of swapping.
- **Stable axis:** the axis domain follows the largest value without
  rounding to "nice" numbers, so bars never jump when the tick set changes.
- **Pure core:** all parsing, interpolation and layout logic is plain
  TypeScript with no DOM access, which is what lets the worker reuse it.

## 🤝 Contributing

Start with [`docs/HANDOFF.md`](docs/HANDOFF.md): architecture, locked product
decisions, a full repo map and known gotchas. Code Terrain has its own
write-up in [`CODE_TERRAIN_SUMMARY.md`](CODE_TERRAIN_SUMMARY.md). Before
opening a PR, run `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.

## 📄 License

No license has been chosen yet, so all rights are reserved by the author.
