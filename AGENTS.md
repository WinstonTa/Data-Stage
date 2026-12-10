<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Data Stage — project rules

Read `docs/HANDOFF.md` first: it has the current branch/PR state and how the
owner likes to work (§0), the architecture, a full repo map, locked product
decisions, known gotchas, and a checklist for new tasks (§10). Don't
re-explore the tree to find things.

The app has four workspaces: bar race (`/`), friend graph (`/graph`), City 3D
(`/city`, deck.gl) and Code terrain (`/erosion`, three.js / React Three
Fiber). Each has its own pure core under `src/core/<area>/`.

## Non-negotiables

- `src/core/**` is pure TypeScript: no `react`, `next`, `document`, or `window`
  imports. It runs unchanged inside `src/workers/export.worker.ts`.
- `frameAt(t)` (`src/core/timeline/frameAt.ts`) is the only way to compute
  what's on screen. Preview and export both call it; never fork the logic.
- The renderer draws into a fixed 1920×1080 logical space; callers set the
  canvas transform. Don't make layout depend on the container size.
- Video export is deterministic frame stepping through `mediabunny`. Never use
  `canvas.captureStream()` or `MediaRecorder`.
- Persistence boot goes through `bootProject()` in
  `src/components/workspace/useProjectBoot.ts` only. Don't call
  `useProjectStore.persist.rehydrate()` elsewhere (StrictMode double-run bug).
  The friend graph's equivalent is `bootGraph()` in
  `src/components/graph/useGraphBoot.ts` for `useGraphStore`.
- zustand selectors must return stable references — no `?? []` / `?? {}` inline.
- Discord ids in `src/core/graph/**` are strings (snowflakes exceed 2^53).
- Code terrain: every terrain height → world y goes through
  `exaggerationFor(state)` (`src/components/erosion/scene.ts`), and three.js
  objects mutated per frame live in classes (`resources.ts`), not in `useMemo`
  values (React Compiler lint).
- Locked scope (wide CSV only, last-value retention, 1080p 30/60 only, single
  project, Chrome/Edge primary, Code terrain imports from a names-only
  `git log --name-status` export) is listed in `docs/HANDOFF.md` §2. Ask
  before changing any of it.

## Conventions

- pnpm. Scripts: `pnpm dev | build | test | typecheck | lint | format`.
- Before claiming done: `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
- Prettier (80 cols, tailwind plugin) is the formatter; run `pnpm format`.
- Unit tests live next to the code as `*.test.ts` under `src/core/` (Vitest,
  node environment). Add tests for any new pure logic.
- shadcn components are generated into `src/components/ui/`; add more with
  `pnpm dlx shadcn@latest add <name>`. Import `cn` from `@/lib/utils`.
- Client components need `"use client"`; anything touching Canvas, workers or
  WebCodecs must be loaded via `next/dynamic(..., { ssr: false })` from a
  client component (see `Workspace.tsx`).
- Next 16 differs from older versions — check `node_modules/next/dist/docs/`
  before using an unfamiliar API.
- Don't commit or push unless asked. No attribution lines in commit messages.
  Branches are `feature/…`, `fix/…`, `experiment/…` or `docs/…`; PRs target
  `main`.
- Big features go phase by phase with a review after each phase. Update
  `docs/HANDOFF.md` (and the README when users would notice) in the same
  change.
