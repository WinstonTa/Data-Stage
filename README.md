# Data-Stage

Interactive data visualizations: bar chart races, friend graphs, 3D cities and code terrain, plus a Formal Lab of Lean-checked proofs.

# 🏁 Data Stage

> A high-performance, client-side animated bar chart race generator that transforms raw time-series CSV data into fluid, 60 FPS interactive visualizations and video exports.

Data Stage allows anyone to upload temporal datasets, inspect and sanitize missing readings in an interactive table editor, dynamically customize entity assets (such as flags or brand icons), preview interpolated rankings at 60 FPS, and export publication-ready assets (PNG snapshots and MP4 videos) directly within the browser—with zero server costs or external rendering farms.

## ⚡ Key Features

- **Instant CSV Ingestion & Streaming:** Off-thread parsing powered by a dedicated Web Worker running `PapaParse` ensures the interface never hitches or drops frames during large uploads.
- **Intelligent Entity Lifecycle Management:**
  - **Last-Value Retention:** Missing intermediate time values seamlessly retain their prior known value until explicitly updated or pruned.
  - **Smooth Exit Pruning:** Entities that leave the top tier or cease emitting data fade out gracefully with animated height and opacity transitions rather than abruptly snapping out of view.
  - **Data Health Registry:** Entries containing zero valid metrics across the entire dataset timeline are safely filtered from the animation loop, accompanied by a non-intrusive alert table notifying the user.
- **Custom Entity Assets & Fallbacks:** Upload custom logos, flags, or category badges directly in the tabular editor. The canvas compositor automatically clips assets into clean circular badges at the leading edge of each bar, falling back to clear typography labels if no image is present.
- **Locked 16:9 Presentation Viewport:** Responsive, letterboxed 16:9 layout (`aspect-video`) with manual high-DPI canvas buffer scaling and an in-memory font-measurement cache to prevent text-measurement bottlenecks.
- **Fully Deterministic Client-Side Video Export:** Generates standalone H.264 MP4 videos directly in the browser using the native **WebCodecs API** (`VideoEncoder`) multiplexed through **`mp4-muxer`**, stepping through time discretely ($\Delta t = \frac{1}{60\text{ s}}$) to eliminate dropped frames.

## 🏗 Architecture Overview

The system is decoupled into an off-thread data processing layer, an interactive canvas loop, and a stepped video encoding worker:

```

┌─────────────────────────────────────────────────────────────────────────────┐
│                             WEB CLIENT INTERFACE                            │
├──────────────────────────────────────┬──────────────────────────────────────┤
│         1. Tabular Workspace         │         2. 16:9 Playback Canvas      │
│  - CSV Drag-and-Drop Parser          │  - Dynamic Scaling 2D Context Engine │
│  - Metadata Editor (Colors/Icons)    │  - Interactive Scrubber, Play/Pause  │
│  - Data Health & Exclusion Registry  │  - Aspect-Ratio Lock (Letterboxed)   │
└──────────────────┬───────────────────┴──────────────────┬───────────────────┘
│ Raw CSV Stream                       │ Frame Stepping Signal
▼                                      ▼
┌──────────────────────────────────────┐ ┌────────────────────────────────────┐
│       Ingestion & Math Worker        │ │     Deterministic Video Worker     │
│  - Worker-Threaded PapaParse Parser  │ │  - OffscreenCanvas Render Pipeline │
│  - Last-Value Retention Engine       │ │  - WebCodecs H.264 VideoEncoder    │
│  - Temporal Rank & Domain LERPs      │ │  - mp4-muxer ArrayBuffer Container │
└──────────────────────────────────────┘ └────────────────────────────────────┘

```

## 💻 Tech Stack

| Layer                | Technology                          | Purpose                                                                      |
| :------------------- | :---------------------------------- | :--------------------------------------------------------------------------- |
| **Framework**        | Next.js (React + TypeScript)        | Application shell, state orchestration, and layout                           |
| **Styling & UI**     | Tailwind CSS + Radix UI (shadcn/ui) | Tabular workspace, controls, modals, and responsive layout                   |
| **State Management** | Zustand (`useChartStore`)           | Reactive store for parsed data, metadata, and playback state                 |
| **Data Ingestion**   | PapaParse (Web Worker)              | Off-thread CSV streaming and validation                                      |
| **Interpolation**    | D3-Interpolate & D3-Scale           | Fractional linear interpolation (`lerp`), rankings, and dynamic scale bounds |
| **Rendering Engine** | HTML5 Canvas 2D API                 | Hardware-accelerated drawing with font-metric caching and high-DPI scaling   |
| **Video Encoding**   | WebCodecs API (`VideoEncoder`)      | In-browser, hardware-accelerated H.264 (AVC) encoding                        |
| **Video Packaging**  | `mp4-muxer`                         | Containerization of encoded H.264 frames into a downloadable `.mp4` file     |

## 📁 Repository Structure

```text
src/
├── core/
│   ├── parser/
│   │   ├── csvWorker.ts          # Off-thread PapaParse stream parser & schema validator
│   │   └── dataSanitizer.ts      # Data health checks & zero-data registry auditing
│   ├── interpolation/
│   │   ├── timelineEngine.ts     # Temporal tick generation & continuous lerp math
│   │   └── rankCalculator.ts     # Dynamic rank transitions & vertical offset smoothing
│   └── export/
│       ├── frameEncoder.ts       # Discrete step loop & WebCodecs handling
│       └── mp4MuxerService.ts    # AVC container muxing & Blob packaging
├── components/
│   ├── workspace/
│   │   ├── TableEditor.tsx       # Tabular editor with image asset uploader
│   │   └── HealthAlerts.tsx      # Diagnostic warnings for empty/unpopulated entities
│   ├── player/
│   │   ├── ViewportContainer.tsx # 16:9 Canvas container with letterbox auto-fit
│   │   └── ScrubControls.tsx     # Scrub bar, play/pause, and playback speed modifiers
│   └── export/
│       └── ExportModal.tsx       # PNG snapshot and MP4 export dialogues
├── stores/
│   └── useChartStore.ts          # Global state (timeline, entities, metadata, active tick)
└── types/
    └── chart.ts                  # Pure TypeScript data contracts and schema definitions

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

- **Node.js**: v18.x or later
- **Browser**: Chrome, Edge, Safari 16.4+, or Firefox (WebCodecs support required for in-browser MP4 export)

### Installation

```bash
# Clone the repository
git clone [https://github.com/your-username/data-stage.git](https://github.com/your-username/data-stage.git)
cd data-stage

# Install dependencies
npm install

# Start development server
npm run dev

```

Open [http://localhost:3000](http://localhost:3000) for the landing page; the
workspaces live at `/race` (bar chart race), `/graph`, `/city`, `/erosion`
and `/formal-lab` (plus `/formal-lab/code`).

---

## 🎥 Export Architecture: How In-Browser MP4 Works

Unlike traditional screen-recording methods that drop frames when the computer stutters, Data Stage uses a **headless deterministic stepping loop**:

1. Playback is paused and decoupled from the system clock.
2. The engine steps forward by exact frame increments ($\Delta t = \frac{1}{60\text{ s}}$).
3. The exact interpolated visual state is rendered onto an internal `OffscreenCanvas`.
4. A `VideoFrame` is created and passed directly to the browser's native `VideoEncoder`.
5. Each `VideoFrame` is explicitly closed (`frame.close()`) to avoid GPU memory leaks.
6. The resulting H.264 chunks are streamed to `mp4-muxer`, which produces a clean `.mp4` binary blob ready for download.

---

## 🛡 Performance Best Practices

- **Font Metric Caching:** Text widths are stored in an in-memory hash map to prevent frequent and expensive `ctx.measureText()` layout calculations.
- **Sub-Pixel Smoothing:** Interpolated ranks are modeled as floating-point numbers so bars slide past each other seamlessly during vertical rank swaps.
- **Decoupled Business Logic:** All interpolation math and ranking algorithms are written as pure TypeScript functions, completely independent of the DOM or Canvas APIs. This ensures effortless future migration to desktop wrappers (Tauri/Electron) or serverless Node worker pools.

## 📄 License

No specific license for now. See `LICENSE` for details.
