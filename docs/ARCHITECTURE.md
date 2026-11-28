# Architecture

> Status: work in progress. This describes what exists today and where each planned piece slots in.

Data Detective is a static single-page app. Everything per-player runs in the browser; the
server only serves files. There is no database, no accounts and no server-side storage.

```
┌──────────────────────────── browser ────────────────────────────┐
│  React UI ── case select · map · case file · evidence board     │
│     │                                                           │
│  PixiJS scene ── parallax layers · click-to-walk · hotspots     │
│     │            cut-out rigs animated in code (src/scene/rig)  │
│     │                                                           │
│  Case engine (zustand store) ── conditions · effects ·          │
│     │   objectives · hints · favours · grading · saves          │
│     │                                                           │
│  Cyberdeck ── xterm.js shell (emulated FS + machines)           │
│     │         Monaco SQL workbench + results grid               │
│     │                                                           │
│  Execution layer (ExecBackend)                                  │
│     ├── DuckDB-WASM in a Web Worker        ✅ built             │
│     ├── Pyodide + pandas in a Web Worker   ⏳ Case 4            │
│     └── mini-dbt on DuckDB-WASM            ⏳ Cases 4–6         │
│                                                                 │
│  IndexedDB autosave · JSON save export/import                   │
└─────────────────────────────────────────────────────────────────┘
          ▲ static files only (HTML, JS, WASM, CSV)
┌─────────┴──────────┐
│ Cloud Run (nginx)  │  scale to zero, max 1 instance
└────────────────────┘
```

## Repo layout

| Path | What lives there |
| --- | --- |
| `cases/_world/` | Lumen Bay city map (`locations.yaml`) and the cast (`cast.yaml`), shared by every case |
| `cases/case-NN-*/` | One self-contained case: story, scenes, dialogue, items, machines, objectives, clues, hints, cutscenes, data |
| `src/engine/` | Case loading, the conditions/effects interpreter, grader, progress and saves |
| `src/scene/` | PixiJS scene renderer and the data-driven cut-out character rigs |
| `src/deck/` | Terminal shell, emulated filesystem, SQL workbench |
| `src/exec/` | Execution backends (DuckDB-WASM today) |
| `src/ui/` | React screens and overlays |
| `tools/generator/` | Seeded Python world generator that writes each case's CSVs |
| `tools/validator/` | Validates case files, references, reachability and solution queries |
| `docs/BUILD_PROMPT.md` | The full design brief this project is built from |

## Key decisions

- **Cases are data.** `src/engine/content.ts` globs every `cases/**/*.yaml` at build time, so a new
  case folder appears in the game without code changes. See [CASE_FORMAT.md](CASE_FORMAT.md).
- **One shared vocabulary.** Every interactive thing uses the same conditions
  (`has_item`, `objective_done`, `flag_set`, `choice_made`, `favours_at_least`, `not`) and effects
  (`give_item`, `set_flag`, `unlock_location`, `start_objective`, `add_clue_to_board`, …).
- **Grading compares results, not query text.** The grader runs the objective's hidden solution on
  the same DuckDB instance and compares result sets, so any correct query passes.
- **Mini-dbt in the browser (planned).** Instead of a server-side dbt runner, a teaching subset of dbt
  (ref, source, tests, view/table/incremental, snapshots) will run on DuckDB-WASM. That keeps
  hosting static and removes the untrusted-code security surface entirely.
- **Streaming-ready ingest (planned).** Ingest will be modelled as append-only events
  (source, event time, payload) so the Case 6 Stream Tap can replace file loads.
- **Art is placeholder for now.** Scenes are drawn procedurally from each scene's palette and
  characters are flat-shape rigs. The rig format (parts, pivots, keyframed rotations) is built so
  AI-generated part images from the art bible can replace the shapes one-for-one.
