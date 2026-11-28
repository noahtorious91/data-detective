# Data Detective

> 🚧 **Work in progress.** This is an early build. Case 1 is playable end to end with placeholder art;
> Cases 2–6, final art, Python, the in-browser dbt engine and streaming are still to come.
> Expect rough edges, breaking changes and missing pieces.

**A cyberpunk-noir point-and-click detective game that teaches analytics engineering.**
Solve cases in the rain-slick city of Lumen Bay by querying, transforming and modelling data:
SQL first, then Python ingest, dbt, and dimensional modelling (star schemas are a core pillar).
Think Codecademy or DataCamp, but every lesson is a clue and every trail is a table.

![Courier depot scene](docs/screenshots/depot.png)

## How it plays

- **Point-and-click scenes.** Walk around side-on scenes, look at things, talk to people, pick up items
  and use them on hotspots.
- **Case, Objectives and Inventory menus.** Separate tabs in a collapsible side panel (shortcuts `C`, `O`, `I`;
  `M` collapses it to an icon rail), with a badge when something new lands in one.
- **A cyberdeck on your forearm.** A real terminal (`ls`, `cd`, `cat`, `scan`, `connect`, `download`, `sql`)
  and a SQL workbench. Every CSV you download is a table you can query.
- **Graded by results, not syntax.** Any correct query passes. Your answer is compared with a hidden
  expected result set.
- **In-world hints.** A nudge, a concept, then Tully's tip and the full solution, which cost favours
  you earn from side jobs.
- **Nothing leaves your browser.** SQL runs in DuckDB-WASM in a Web Worker. Progress autosaves to
  IndexedDB, and you can export the save file and import it anywhere.

## Status

| Piece | Status |
| --- | --- |
| Case 1, *The Last Stop* (SELECT, WHERE, ORDER BY, LIMIT, LIKE, DISTINCT, COUNT, GROUP BY) | ✅ Playable end to end, placeholder art |
| Point-and-click engine: scenes, click-to-walk, hotspots, verbs, items | ✅ |
| Dialogue with choices, cutscenes, city map, evidence board, deduction | ✅ |
| Cyberdeck terminal with emulated filesystem and remote machines | ✅ |
| SQL workbench (Monaco + DuckDB-WASM in a Web Worker) | ✅ |
| Objectives, grader, tiered hints, favours, case grade | ✅ |
| IndexedDB autosave, save export/import with schema versioning | ✅ |
| Case YAML format, seeded data generator, validator | ✅ |
| Cut-out character rigs animated in code | ✅ placeholder shapes |
| AI-generated art from the art bible, lip sync polish, ambient audio | ⏳ |
| Case 2 *Ghost on the Payroll* (joins, CTEs, fan-out) | ⏳ planned |
| Case 3 *Dead Time* (messy timestamps, NULLs, window functions) | ⏳ planned |
| Case 4 *Night Capture* (Pyodide ingest, first dbt project) | ⏳ planned |
| Case 5 *The Big Picture* (star schema, surrogate keys, snapshots) | ⏳ planned |
| Case 6 *Live Wire* (streaming, incremental models, Data Vault, OBT) | ⏳ planned |
| In-browser mini-dbt engine, lineage view, Schema Board, Stream Tap | ⏳ planned |

## Run it locally

Requires Node 20+ (Python 3.10+ only if you want to regenerate data or run the validator).

```bash
npm install
npm run dev          # http://localhost:5173
```

Open **Case 1**, click the desk to pick up your deck, then press the **Deck** button at the top right of the
game screen (or `` ` ``).

### Content tools

```bash
python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt
npm run generate     # rebuild case CSVs from the fixed seed (deterministic)
npm run validate     # schemas, references, reachability, solution queries, traps
npm test             # engine unit tests
npm run build        # typecheck + production build into dist/
```

## Deploy

The build is static, so it runs on any static host. The included `Dockerfile` serves it with nginx on
Cloud Run, sized to stay within the free tier:

```bash
gcloud run deploy data-detective --source . --region us-central1 \
  --allow-unauthenticated --min-instances 0 --max-instances 1 --memory 256Mi --cpu 1
```

## Project layout

```
cases/            the game's content: one folder per case, plus the shared city map and cast
src/engine/       case loading, conditions/effects, objectives, grader, saves
src/scene/        PixiJS side-on scenes and cut-out character rigs
src/deck/         cyberdeck terminal, emulated filesystem, SQL workbench
src/exec/         execution backends (DuckDB-WASM now; Pyodide and mini-dbt later)
src/ui/           React screens and overlays
tools/            seeded data generator and case validator (Python)
docs/             build prompt, architecture and case format
```

- [docs/BUILD_PROMPT.md](docs/BUILD_PROMPT.md): the full design brief (story, all six cases, art bible, architecture)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the pieces fit together
- [docs/CASE_FORMAT.md](docs/CASE_FORMAT.md): how to write a new case

![Tully's noodle bar](docs/screenshots/noodle-bar.png)

## Contributing

It's early, but issues and ideas are welcome. New cases are mostly YAML plus a generator function:
see [docs/CASE_FORMAT.md](docs/CASE_FORMAT.md).
