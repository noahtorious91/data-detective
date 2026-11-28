# Data Detective — Build Prompt

## Role and goal

You are a senior full-stack engineer and game designer. Build **Data Detective**, a browser-based, point-and-click detective game that teaches analytics engineering, in the spirit of Codecademy and DataCamp. Players solve cases by querying, transforming and modeling data. The skills taught are SQL, light Python for ingest, dbt, and dimensional data modeling (star schema is a core pillar).

## Setting

A cyberpunk city with a noir tone: rain-slick streets, a hard-boiled detective voice, and a world where everything leaves a data trail.

- **Natural datasets:** badge swipes, transit taps, payments, sensor pings, camera metadata, corporate records and citizen registries.
- **Modeling fit:** events become fact tables; citizens, locations, devices and corporations become dimensions.
- **Streaming fit:** live sensor and transit feeds give a story reason for the future streaming tier.

## Game design

- The game is a series of independent **cases**, each with its own story, characters, evidence and dataset.
- Point-and-click scenes (office, crime scene, evidence board) unlock clues and data files.
- An embedded **terminal** and **SQL/Python editor** are where the investigation happens.
- Each case has objectives that are graded automatically, plus hints and a short debrief that explains the concept learned.

### Difficulty tiers

1. **Rookie (Case 1, The Last Stop):** SELECT, WHERE, ORDER BY, LIMIT, DISTINCT, COUNT and GROUP BY on CSVs.
2. **Detective (Case 2, Ghost on the Payroll):** inner, left and anti-joins, multi-table joins, a first CTE, the fan-out trap.
3. **Senior Detective (Case 3, Dead Time):** messy timestamps, NULL handling and window functions.
4. **Inspector (Case 4, Night Capture):** Python ingest, then dbt sources, staging models, ref and tests.
5. **Chief (Case 5, The Big Picture):** star schema design, surrogate keys, conformed dimensions and snapshots.
6. **Commissioner (Case 6, Live Wire):** streaming with incremental models, plus Data Vault, bridges, snapshot facts and One Big Table.

## Architecture

**Hybrid, low-cost, no paid database.**

- **Frontend:** static single-page app (TypeScript + React suggested), served from Cloud Run.
- **SQL in browser:** DuckDB-WASM. Case datasets ship as CSV or Parquet assets loaded per case.
- **Python in browser:** Pyodide with pandas, for ingest and exploration exercises.
- **Terminal:** xterm.js, with a small command set (ls, cat, head, sql, python, dbt run, dbt test, help, hint).
- **dbt execution:** a stateless Cloud Run service running dbt-core with the dbt-duckdb adapter. The client sends the project files and the case's seed data reference; the service builds in an ephemeral DuckDB file, runs models and tests, and returns compiled SQL, results, test outcomes and logs. Nothing is persisted server-side.
- Design for scale-to-zero and keep the dbt container small to limit cold starts; show a friendly loading state while it warms.

### Decision: mini-dbt in the browser

Instead of a server, the game runs its own dbt-style engine entirely in the browser on DuckDB-WASM. This replaces the Cloud Run dbt service, so Cloud Run only serves static files and there's no per-run cost or single-instance queue.

- **Familiar project layout:** models as SQL files, sources and tests in YAML, matching real dbt so skills transfer.
- **Jinja templating:** a JavaScript Jinja-compatible engine (such as Nunjucks) supporting ref, source, config, var, is\_incremental and simple macros.
- **DAG and lineage:** parse refs and sources into a dependency graph, run models in order, and feed the lineage view.
- **Materializations:** view, table and incremental (needed for Case 6); snapshots for slowly changing dimensions in Case 5.
- **Tests:** unique, not\_null, accepted\_values and relationships, compiled to SQL; custom singular tests as SQL files.
- **Commands:** `dbt run`, `dbt test`, `dbt build`, `dbt compile`, and `--select` for single models, all from the in-game terminal.
- **Honest scope:** a teaching subset, not full dbt. Unsupported features give a clear in-game message. An optional "export project" lets advanced players run the same project with real dbt-duckdb on their own machine.
- **Security bonus:** player code never touches a server, so the risks in the security section mostly disappear; keep that section only if a server-side runner is ever added back.

### Streaming readiness

- Model all ingest as an append-only event abstraction (source, event time, payload) even in batch, so a streaming source can later replace file loads.
- Keep case data loaders behind an interface that supports both batch files and replayed event streams.
- Favor patterns that carry over to incremental dbt models.

## Navigation and game flow

1. **Case select:** the start screen lists chapters or cases, grouped by difficulty tier, with locked and completed states.
2. **Case intro:** clicking a case plays an opening cutscene and dialogue that set up the story.
3. **Map view:** an overview map of the whole case location. Players click a place to travel there; new places unlock as clues are found.
4. **Scene view:** each place is a scene where the player character moves around and interacts with objects and characters. Interactions trigger dialogue, unlock evidence, or open the workbench.
5. **Leaving a scene** returns the player to the map. Story beats can trigger further cutscenes at any point.

## UI components

- **Scene view:** a side-on, point-and-click adventure view in the style of The Drifter and Escape from Monkey Island. Layered parallax backgrounds, a walkable floor area, click-to-walk movement, hotspots (filing cabinet, laptop, evidence locker), exits to other scenes or the map, and a verb or context menu for look, talk, use and pick up. Built with PixiJS (or Phaser) for sprite animation and scaling of the character by depth.
- **Dialogue and cutscene system:** scripted conversations with character portraits, choices, and timed cutscene sequences, defined in case data.
- **Map view:** clickable locations with lock, unlock and visited states.
- **Case file panel:** story summary, objectives checklist, and a pinboard of collected clues.
- **Workbench:** tabbed Monaco editor for SQL, Python and dbt files, a results grid, and a dbt project file tree.
- **Terminal:** xterm.js, docked at the bottom like an IDE.
- **Lineage view:** a graph of dbt model dependencies, used heavily in modeling cases.
- **Hint informant:** an in-story character who delivers hints.

## In-world tools

The coding environment lives inside the story: the detective carries a **cyberdeck** (a portable computer) that opens the terminal and workbench.

- **Using the cyberdeck** on a hotspot (a server, a filing cabinet, a dropped USB drive) loads that evidence as data into the player's environment.
- **Each case grants tools** that map to skills, for example a query scanner (SQL), a script kit (Python ingest), a model builder (dbt) and a schema board (star schema design).
- **Tool upgrades** unlock as players progress, so new capabilities arrive as story rewards.
- The player's own terminal environment, files and dbt project persist across scenes within a case and travel in the save file.

## Art direction and animation

All art is AI-generated, and animation is driven by code so AI coding agents can build and tweak it.

- **Cut-out (puppet) animation:** each character is generated as separate parts (head, torso, arms, legs, mouth shapes) on transparent backgrounds, then rigged and animated in code.
- **Rigs:** characters are defined as data, with a part hierarchy, pivot points and named animations (idle, walk, talk, point, pick up) built from keyframed rotations and offsets.
- **Consistency:** each character has a reference sheet and a fixed style prompt, so regenerated parts stay on model.
- **Lip sync:** simple mouth-shape swaps timed to dialogue lines.
- **Backgrounds:** AI-generated static scenes split into parallax layers, with hotspot and walkable-area data authored alongside.
- **Engine:** PixiJS or Phaser with a lightweight skeletal or tween system; open formats such as Spine-style JSON are a plus.

## Art bible

One fixed visual language for every AI-generated asset, so the game looks like one hand made it.

### Global style

- **Look:** painterly cyberpunk noir with flat, graphic shapes and clean outlines, suited to cut-out animation. Think graphic novel panels, not photorealism.
- **Palette:** deep navy and charcoal shadows; neon accents in magenta, cyan and amber; skin and clothing in muted, desaturated tones so neon pops.
- **Lighting:** always night or deep dusk; rim light from neon signs; wet surfaces with soft reflections.
- **Line:** medium-weight dark outlines on characters, thinner or none on backgrounds, so characters read clearly against scenes.
- **Camera:** side-on, eye level, with three to four parallax layers (far skyline, mid buildings, play floor, foreground props).
- **Resolution:** backgrounds at 1920 by 1080 with room to scroll; characters about 40% of screen height.

### Master style prompt

Every image prompt starts with the same block: "Side-on 2D game art, painterly cyberpunk noir, flat graphic shapes, clean dark outlines, night, neon magenta, cyan and amber accents on deep navy shadows, wet reflective surfaces, graphic novel style, no text."

### Character rules

- **Parts:** each character is generated as separate parts on transparent backgrounds: head, torso, upper and lower arms, hands, upper and lower legs, feet, plus six mouth shapes and three eye states (open, half, closed).
- **Pose:** a neutral side-on pose with limbs slightly apart, so joints rig cleanly.
- **Reference sheet:** a front, side and three-quarter turnaround per character, fixed before any parts are generated.
- **Signature details:** each character has two or three details that must appear every time.

### Main cast

| Character | Signature details | Colour accent |
| --- | --- | --- |
| Juno Kade | Long rain-soaked trench coat, cyberdeck strapped to forearm, short undercut hair | Cyan |
| Mags Okafor | Dispatcher headset, sleeves rolled up, clipboard tablet | Amber |
| Wren Sato | Courier jacket with reflective stripes, helmet slung on back, quick light build | Magenta |
| Tully | Apron over a loud shirt, chopsticks behind one ear, noodle-steam glow | Warm amber |
| Unit P-7 | Squat maintenance bot, one flickering screen face, tool arms | Cyan screen |
| Rosa Ibarra | Rumpled detective coat, badge on belt, tired eyes | Muted red |
| Ansel Pike | Ill-fitting corporate lanyard, oversized glasses, hunched posture | Pale green |
| Old Sol | Long grey beard, magnifying loupe, coat covered in tiny clocks | Brass |
| Mira Quell | Sharp tailored jacket, data-port earring, calm stance | Violet |
| Selene Hart | Immaculate white suit, silver hair, Halcyon pin | Cold white |
| DA Adeyemi | Crisp suit, reading glasses, files under arm | Navy |

### Locations

| Location | Mood and key elements |
| --- | --- |
| Juno's office | Cramped, blinds striping neon light, corkboard, cluttered desk |
| Courier depot | Busy, bikes on racks, dispatch screens, lockers in the back |
| Transit station | Wide, tiled, flickering turnstiles, kiosk, train glow |
| Tully's noodle bar | Warm and steamy, counter stools, hanging lanterns |
| Dockside warehouse | Fog, cranes, crates stamped Halcyon, half-open shutter |
| Halcyon Spire | Cold, glass and white marble, sterile light |
| Precinct 9 | Worn, fluorescent, cluttered desks, evidence wall |
| The Undercity | Dark, cables, server racks, clocks everywhere in Sol's booth |

### UI style

- Terminal and workbench styled as Juno's cyberdeck: dark glass panels, cyan text, subtle scanlines that can be turned off.
- Code and results use a clear, readable monospace font; no style effects on actual code, for accessibility.
- Evidence board in a corkboard and string look, with neon pins.

### Consistency checks

Before an asset is accepted, compare it to the reference sheet: signature details present, palette within range, outline weight matching, and no stray text in the image.

## Internal architecture

- **Case engine:** a state machine per case tracking current scene, cutscenes seen, unlocked clues and completed objectives.
- **Execution layer:** one interface with three backends (DuckDB-WASM, Pyodide, remote dbt service). The editor and terminal are backend-agnostic.
- **Web Workers:** DuckDB and Pyodide each run in a worker so heavy work never freezes the UI.
- **Grader:** hidden checks against results, as SQL assertions or dbt tests.
- **Save manager:** IndexedDB autosave plus file export and import.

## Save system

- Progress autosaves to the browser (IndexedDB).
- Players can **export a save file** (versioned JSON, including completed cases, unlocked clues and their dbt project files) and **import** it on any device.
- Include a schema version and migration path for save files. No accounts and no server storage.

## Case format

Each case is a self-contained folder: story script, scene definitions, datasets, starter dbt project if relevant, objectives, grading checks (SQL assertions or dbt tests), hints and debrief. New cases should be addable without code changes.

### Case folder layout

```
cases/case-01-the-last-stop/
  case.yaml            # metadata, tier, skills, unlocks, seed
  scenes/
    office.yaml        # one file per scene
    depot.yaml
  dialogue/
    mags.yaml          # one file per character
  items.yaml
  machines.yaml        # emulated computers and their files
  objectives.yaml
  clue_manifest.yaml
  hints.yaml
  cutscenes/
    intro.yaml
  data/                # generated at build time
  dbt_starter/         # optional starter project
  art/                 # backgrounds, character parts, rigs
```

### File responsibilities

| File | Defines | Key fields |
| --- | --- | --- |
| case.yaml | The case itself | id, title, tier, skills, seed, prerequisites, unlocks, starting scene |
| scenes/\*.yaml | A side-on scene | background layers, walkable area, hotspots, exits, NPC placement, machines present |
| dialogue/\*.yaml | Conversations | nodes with speaker and line, choices, conditions, effects |
| items.yaml | Physical items | id, name, description, icon, use-on targets, effects |
| machines.yaml | Emulated computers | host name, scene, required item or passcode, filesystem and files |
| objectives.yaml | Learning goals | id, skill, prompt, check type, expected result reference, rewards |
| clue\_manifest.yaml | Planted data facts | clue id, table, rows, revealing objective, expected answer |
| hints.yaml | Tiered help | per objective: nudge, concept, Tully's tip, solution |
| cutscenes/\*.yaml | Scripted sequences | shots, character animations, dialogue lines, camera moves, triggers |

### Conditions and effects

Everything interactive uses one small shared vocabulary, so agents can wire logic without code.

- **Conditions:** has\_item, objective\_done, flag\_set, choice\_made, favours\_at\_least.
- **Effects:** give\_item, remove\_item, set\_flag, unlock\_location, unlock\_machine, add\_favour, play\_cutscene, start\_objective, add\_clue\_to\_board.

### Objective check types

- **result\_match:** the player's result set must equal the expected one, ignoring row order unless ORDER BY matters.
- **file\_exists:** a file appears in the deck, for downloads and ingest.
- **dbt\_build:** named models build and named tests pass or fail as expected.
- **python\_output:** a script produces a dataframe or file matching the expected shape and values.
- **deduction:** the player picks the right answers on the evidence board.

### Authoring workflow for AI agents

1. Write the story outline and skills list in case.yaml.
2. Write the clue manifest, then extend the world generator to plant those clues.
3. Build scenes, items, machines and dialogue around the clues.
4. Write objectives and hints that reference clue ids.
5. Run the validator: schema checks on every file, broken references, unreachable scenes, and solution queries against generated data.
6. Generate art from the art bible prompts.

## Emulated terminal and networking

The terminal emulates a filesystem and remote machines entirely in the browser.

- **Local deck:** a home directory with a `data/` folder where acquired files land, plus `notes/` for clues.
- **Moving around:** `ls`, `cd`, `cat`, `head`, `pwd`, `help`, `hint`.
- **Other computers:** `scan` lists nearby machines in the current scene; `connect <host>` opens a remote shell into that machine's own emulated filesystem; `exit` returns to the deck.
- **Acquiring data:** `download <file>` copies a remote file into the deck's `data/` folder.
- **Connect to database:** `sql` opens a DuckDB session where every CSV in `data/` is a queryable table; later cases add `db connect <name>` to emulated remote databases with credentials found in the story.

## The city and its map

The game takes place in one persistent city, Lumen Bay. Each case reuses and expands the same map, so places and characters build history across the game.

### Map behaviour

- **One city map** drawn as a rainy, neon overhead view, split into districts. Clicking a location travels there with a short transit cutscene.
- **Unlocking:** locations appear as clues reveal them. Locked districts show as dark silhouettes; new ones light up when a case points there.
- **Markers:** a pin on locations with an open objective, a dot on visited ones, and a badge where an optional favour is available.
- **Fast travel back** to any visited location within a case; locations from earlier cases can be revisited for side content.
- **The map is data:** districts and locations exist as a `locations` dimension in game data, and later cases ask the player to query or model it, so the map literally becomes a table they build.

### Districts and locations

| District | Location | First used | Role |
| --- | --- | --- | --- |
| Old Quarter | Juno's office | Case 1 | Hub: case select, evidence board, deck upgrades |
| Courier Row | Courier depot and lockers | Case 1 | Mags, Dex, dispatch-01 |
| Central | Transit station | Case 1 | Unit P-7, kiosk-04 |
| Market Steps | Tully's noodle bar | Case 1 | Hints, favours, side errands |
| Dockside | Halcyon warehouse | Case 1 | Finale, USB drive |
| Uptown | Halcyon Spire | Case 2 | Corporate offices, HR and payroll systems |
| Precinct 9 | Police records office | Case 2 | A reluctant cop ally, records database |
| The Undercity | Server farm | Later | Streaming-era cases with live sensor feeds |

### Inside a location

- Each location is one or more side-on scenes connected by exits, for example depot floor to lockers.
- Scenes hold hotspots, NPCs and machines the deck can scan. Machines are tied to the location, so `scan` only finds what's physically nearby.
- Returning later can show changes: new NPC lines, a sealed door now open, or a machine wiped clean.

## Case 1: The Last Stop

A rookie case taught almost entirely in SQL: SELECT, WHERE, ORDER BY, LIMIT, DISTINCT, COUNT and GROUP BY.

### Characters

- **Juno Kade (player):** a rookie data detective with a battered cyberdeck and more debt than cases.
- **Mags Okafor:** a courier dispatcher who hires Juno to find her missing courier.
- **Wren Sato:** the missing courier. Fast, careful, and suddenly gone.
- **Tully:** an information broker who runs a noodle bar and serves as the hint informant.
- **Unit P-7:** a chatty maintenance bot at the transit station who guards a passcode.

### Scene flow

1. **Juno's office (tutorial).** Cutscene: Mags walks in out of the rain and says Wren vanished two nights ago. Juno receives a photo of Wren's courier badge (item, shows courier ID C-1182). Terminal tutorial: `ls`, `cd`, `cat` on the deck's own files.
2. **Courier depot.** Talk to Mags, then use the deck on the dispatch terminal: `scan`, `connect dispatch-01`, `download deliveries.csv` and `couriers.csv`. Problems: SELECT and WHERE to find Wren's deliveries, ORDER BY to find her last one. Pick up **Wren's locker key** from her desk.
3. **Depot lockers.** Use the locker key to find a **transit card stub** (item) with a partial card number. SQL: query `couriers.csv` with LIKE to confirm Wren's full transit card ID.
4. **Transit station.** The ticket kiosk needs a maintenance passcode. Dialogue with Unit P-7: help it count today's broken turnstiles using `kiosk_status.csv` (COUNT and WHERE) and it shares the **passcode** (item). `connect kiosk-04`, `download transit_taps.csv`. Problems: filter taps by Wren's card, ORDER BY tap time, LIMIT 1 to find her last tap.
5. **Noodle bar.** Tully trades hints for favours. The last tap shows only a station code, so Tully hands over a **dead-drop chip** (item) that unlocks `stations.csv`. Problems: look up the station name, then GROUP BY to find the station Wren visited most in the past week, revealing a pattern.
6. **Warehouse at the last stop (finale).** Walk the scene, find a **dropped USB drive** (item), connect and download `drop_log.csv`. Final query: match the time of Wren's last tap to a delivery recipient. Cutscene: Wren is hiding after witnessing something she shouldn't have, setting up Case 2, which needs joins.

### Items and how they connect

| Item | Found in | Unlocks |
| --- | --- | --- |
| Badge photo | Office | Courier ID for the first queries |
| Locker key | Depot desk | The locker and the transit card stub |
| Transit card stub | Locker | Card ID used to filter transit taps |
| Passcode | Unit P-7 | Access to kiosk-04 |
| Dead-drop chip | Tully | The stations dataset |
| USB drive | Warehouse | The final drop log |

### Data acquired

| File | Source machine | Key columns |
| --- | --- | --- |
| deliveries.csv | dispatch-01 | delivery\_id, courier\_id, pickup\_time, dropoff\_time, recipient |
| couriers.csv | dispatch-01 | courier\_id, name, transit\_card\_id, status |
| kiosk\_status.csv | Station kiosk | turnstile\_id, status, reported\_at |
| transit\_taps.csv | kiosk-04 | tap\_id, card\_id, station\_code, tap\_time, direction |
| stations.csv | Dead-drop chip | station\_code, name, district |
| orders.csv | Tully (side errand) | order\_id, dish, ordered\_at |
| drop\_log.csv | USB drive | drop\_id, recipient, drop\_time, location |

### Hint system

Hints are in-world and tiered, so help never breaks the story.

1. **Nudge (free):** Juno's inner monologue restates the goal. Triggered by `hint` or by idling about 90 seconds on an objective.
2. **Concept (free):** a short explanation of the SQL idea needed, with a tiny unrelated example.
3. **Tully's tip (costs a favour):** a partial query with blanks to fill in.
4. **Solution (costs two favours):** the full query, explained line by line. The objective still counts, but the case grade drops a notch.

Favours are earned by optional side objectives. Error messages are also rewritten in Juno's voice, for example a missing column becomes "No column called that here. Check the headers with `head`."

### Detailed walkthrough

#### Scene 1: Juno's office (tutorial)

- **Opening cutscene:** neon rain, Juno asleep at the desk. Mags bursts in. Wren has missed two shifts and her tracker went dark.
- **Dialogue choices:** "Why not the cops?" (Mags: "Cops don't look for couriers.") · "What's in it for me?" (sets fee; flavour only) · "Tell me about Wren." (reveals she never misses a run).
- **Hotspots:** desk (pick up cyberdeck), corkboard (look: past cases, flavour), window (look: sets the city), badge photo from Mags (item).
- **Terminal tutorial:** boot the deck. Objectives: `ls`, `cd notes`, `cat welcome.txt`, then `cat` the badge photo's note to record courier ID C-1182 into `notes/`.
- **Exit:** the door opens the map; only the courier depot is unlocked.

#### Scene 2: Courier depot

- **Characters:** Mags at the dispatch desk; Dex, a jittery courier on break (optional, side objective).
- **Dialogue:** Mags gives access to dispatch-01. Dex, if asked, says Wren had been taking "private runs". Choice: press Dex now, or come back later (later unlocks an extra clue after Scene 4).
- **Hotspots:** dispatch terminal (use deck), Wren's desk (pick up locker key), bulletin board (look: shift rota, flavour).
- **Terminal:** `scan` shows dispatch-01; `connect dispatch-01`; `ls`; `download deliveries.csv`; `download couriers.csv`; `exit`.
- **SQL objectives:**
  1. Preview the data: SELECT \* FROM deliveries LIMIT 10.
  2. Find Wren's deliveries: WHERE courier\_id = 'C-1182'.
  3. Find her last delivery: ORDER BY dropoff\_time DESC LIMIT 1. Reveals a dropoff with no recipient listed.
- **Side objective (favour):** help Dex find his own missed delivery with a WHERE query.

#### Scene 3: Depot lockers

- **Puzzle:** use locker key on locker 14. Inside: transit card stub reading "...7731" and a sticker from a noodle bar (foreshadows Tully).
- **SQL objective:** confirm her card: WHERE transit\_card\_id LIKE '%7731'. Two results come back. Juno remarks that one belongs to a retired courier, teaching players to check every result.
- **Follow-up:** add AND status = 'active' to narrow it to Wren. Card ID saved to notes.
- **Exit:** map unlocks the transit station.

#### Scene 4: Transit station

- **Characters:** Unit P-7, a maintenance bot mid-meltdown over broken turnstiles; a commuter NPC (flavour).
- **Dialogue:** P-7 refuses the passcode until its problem is solved. Choices: help it (main path), or bluff with a fake work order (fails with a funny line and returns you to helping).
- **Hotspots:** kiosk-04 (locked), maintenance panel (use deck: download kiosk\_status.csv), turnstiles (look: some flashing red).
- **SQL objectives:**
  1. Count broken turnstiles: SELECT COUNT(\*) WHERE status = 'broken'.
  2. P-7 asks which broke first: ORDER BY reported\_at LIMIT 1. P-7 rewards the passcode.
- **Terminal:** `connect kiosk-04` (prompts for passcode), `download transit_taps.csv`.
- **SQL objectives:** 3. Filter taps by Wren's card ID. 4. Find her last tap: ORDER BY tap\_time DESC LIMIT 1. Result shows only station code "ST-09". Juno: "A code, not a place. Someone in this city knows the map."
- **Exit:** map unlocks the noodle bar (the sticker from the locker pays off).

#### Scene 5: Tully's noodle bar

- **Characters:** Tully behind the counter; a regular who overhears and gossips (optional).
- **Dialogue:** Tully trades info for favours. Choices: spend a favour for the dead-drop chip now, or do Tully's errand: find which noodle dish sold most from `orders.csv` (GROUP BY, ORDER BY COUNT). Either path gets the chip; the errand teaches GROUP BY early.
- **Items:** dead-drop chip unlocks `stations.csv`.
- **SQL objectives:**
  1. Look up ST-09: WHERE station\_code = 'ST-09'. It's Dockside, a warehouse district.
  2. Spot the pattern: GROUP BY station\_code with COUNT on Wren's taps for the last week. Dockside appears five times, always late at night.
  3. List distinct districts she visited: SELECT DISTINCT.
- **Optional:** if Dex was pressed in Scene 2, Tully confirms the "private runs" were for a corp called Halcyon.

#### Scene 6: Dockside warehouse (finale)

- **Arrival cutscene:** fog, flickering signs, a shutter half open.
- **Hotspots:** loading bay (look), crates stamped Halcyon (look), a dropped USB drive behind a pallet (pick up), a security camera (look: disabled).
- **Terminal:** use deck on the USB: `connect usb-drive`, `download drop_log.csv`.
- **Final SQL objective:** find the drop whose drop\_time sits closest to Wren's last tap, using WHERE with a time range and ORDER BY. Recipient: "H. Vale, Halcyon".
- **Deduction screen:** the player picks the answer from the evidence board: who Wren met, where, and when. A wrong pick gives Juno a hint line and lets them try again.
- **Closing cutscene:** a message lands on the deck from Wren: "Stop looking. They'll see you." Case closed, grade shown, and Case 2 unlocks, which needs joins across these same tables.

### Grading

- Objectives are checked by comparing the player's result set against a hidden expected result, so any correct query passes.
- Case grade reflects hints used and optional objectives found, never query style.

## Case 2: Ghost on the Payroll

Juno follows the Halcyon thread and discovers H. Vale doesn't exist. Skills: inner, left and anti-joins, multi-table joins with aliases, a first CTE, and the join fan-out trap. Window functions and messy timestamps are saved for Case 3.

### Characters

- **Juno Kade (player):** now with a little reputation and a lot more danger.
- **Wren Sato:** in hiding, contacts Juno through encrypted messages on the deck.
- **Detective Rosa Ibarra:** a tired Precinct 9 cop who knows couriers keep vanishing but can't prove it. Reluctant ally.
- **Ansel Pike:** a nervous Halcyon IT contractor who wants out and becomes Juno's inside man.
- **H. Vale:** the name on every suspicious drop. Never seen.
- **Tully and Unit P-7:** returning for hints, favours and cameos.

### Data acquired

| File or database | Source | Key columns |
| --- | --- | --- |
| missing\_reports | Precinct 9 records database | report\_id, courier\_id, reported\_at, status |
| employees.csv | Halcyon lobby kiosk | employee\_id, name, department\_id, hired\_at |
| departments.csv | Halcyon lobby kiosk | department\_id, name, floor |
| badges.csv | Ansel's server closet | badge\_id, employee\_id, issued\_at |
| badge\_swipes.csv | Ansel's server closet | swipe\_id, badge\_id, location\_id, swiped\_at |
| payroll.csv | Ansel's server closet | payment\_id, employee\_id, amount, paid\_at |
| locations.csv | Tully | location\_id, name, district |

Case 1 tables stay in the deck and are reused.

### Detailed walkthrough

#### Scene 1: Juno's office

- **Cutscene:** an encrypted message from Wren: "Vale isn't a person. Check the stations."
- **SQL objective (inner join warm-up):** join transit\_taps to stations to list every named stop Wren made. Teaches JOIN ... ON and table aliases.
- **Exit:** map unlocks Precinct 9.

#### Scene 2: Precinct 9

- **Dialogue:** Rosa brushes Juno off. Choices: show the Case 1 evidence (she opens up), or flatter her (she laughs, then opens up anyway, but with one fewer favour).
- **Terminal:** first real database: `db connect precinct` with credentials Rosa writes on a napkin (item).
- **SQL objectives:**
  1. Join missing\_reports to couriers to name every missing courier. Four names, not one.
  2. Join those couriers to deliveries and drop\_log. Every one made a drop to H. Vale.
- **Exit:** map unlocks Uptown and Halcyon Spire.

#### Scene 3: Halcyon Spire lobby

- **Puzzle:** a guard blocks the lifts. Pick up a contractor lanyard (item) from a cleaning cart to blend in.
- **Characters:** Ansel, sweating at a lobby kiosk. Choices: threaten him (he panics, costs a hint later) or reassure him (he becomes a willing ally).
- **Terminal:** `connect lobby-kiosk`, download employees.csv and departments.csv.
- **SQL objectives:**
  1. Inner join employees to departments to see who works where.
  2. Left join drop\_log recipients to employees. Vale's row comes back with NULLs: there is no such employee. Juno: "A name with no body."

#### Scene 4: Ansel's server closet

- **Puzzle:** Ansel's keycard (item) opens the closet. Download badges, badge\_swipes and payroll.
- **SQL objectives:**
  1. **Anti-join:** payroll rows with no matching employee (LEFT JOIN ... WHERE employee\_id IS NULL). One ghost employee ID is drawing a salary.
  2. **Fan-out trap:** total the ghost's pay by joining payroll to badges. The number looks huge. Juno spots that the ghost has three badges, so each payment was counted three times.
  3. Fix it: check with COUNT per employee, then de-duplicate before joining.
- **Hint flavour:** Ansel nervously mutters "Badges get reissued all the time..." as a free nudge.

#### Scene 5: Tully's noodle bar

- **Dialogue:** Tully trades a locations.csv for a readable report: "Nobody reads a query that long, kid."
- **SQL objective (first CTE):** use a WITH clause to build the ghost's de-duplicated badges first, then join badge\_swipes, badges and locations to trace where the ghost badge goes. The trail ends at the Undercity server farm, every night at the same hour.

#### Scene 6: Halcyon Spire rooftop (finale)

- **Cutscene:** Wren is waiting in the rain. She explains the couriers were carrying hardware into the Undercity for someone using the Vale identity.
- **Deduction screen:** pin the evidence: the ghost employee ID, the payroll scheme, and the Undercity destination.
- **Closing hook:** Ansel calls in a panic. The swipe logs don't line up: clocks in the Undercity run on a different time. That sets up Case 3, with window functions and messy timestamps.

## Case 3: Dead Time

Juno descends into the Undercity, where every clock lies. Skills: parsing and casting messy timestamps, time zones and clock drift, COALESCE and NULL handling, date truncation, and window functions (ROW\_NUMBER, LAG, LEAD, RANK, running totals with PARTITION BY).

### Characters

- **Juno Kade (player):** out of her depth, underground.
- **Ansel Pike:** now feeding Juno data remotely, increasingly paranoid.
- **Old Sol:** a hermit sysadmin who has kept the Undercity's clocks for thirty years and trusts nobody who hasn't fixed one.
- **Wren Sato:** searching for the other missing couriers alongside Juno.
- **Selene Hart:** Halcyon's COO, seen for the first time on a security feed.
- **Tully:** hints, favours and a side errand.

### Data acquired

| File | Source | Key columns | The mess |
| --- | --- | --- | --- |
| undercity\_swipes.csv | Ansel | swipe\_id, badge\_id, device\_id, swiped\_at | Three timestamp formats in one column |
| clock\_offsets.csv | Old Sol | device\_id, offset\_minutes, measured\_at | Each device drifts differently |
| power\_readings.csv | Server farm floor | rack\_id, reading\_at, kilowatts | Gaps and NULL readings |
| tracker\_pings.csv | Tracker relay | courier\_id, pinged\_at, location\_id | Duplicate pings |
| noodle\_orders\_by\_district.csv | Tully | district, dish, orders | Side errand only |

### Detailed walkthrough

#### Scene 1: Juno's office

- **Cutscene:** Ansel sends the Undercity swipe logs: "Nothing matches. It's like time is broken down there."
- **SQL objectives:**
  1. Spot the problem: SELECT DISTINCT a sample of swiped\_at values. Some look like 2026-11-03 23:14, some 03/11/26 11:14PM, some are epoch numbers.
  2. Parse them into one clean timestamp column using CASE with strptime and to\_timestamp.
- **Exit:** map unlocks the Undercity.

#### Scene 2: Undercity entrance

- **Characters:** Old Sol in a booth full of ticking clocks.
- **Puzzle:** Sol won't talk until Juno resets a stopped clock (hotspot puzzle: read the time off a passing train schedule poster).
- **Choices:** be honest about why you're here (Sol gives clock\_offsets freely) or claim to be a city inspector (Sol sees through it and charges a favour).
- **SQL objectives:**
  1. Join the parsed swipes to clock\_offsets and correct each timestamp by its device's drift.
  2. Compare the corrected times to the ghost badge swipes from Case 2. Now they line up perfectly.

#### Scene 3: Server farm floor

- **Hotspots:** humming racks, a flickering power panel (use deck: download power\_readings.csv), a locked door with a red light (look).
- **SQL objectives:**
  1. Handle missing readings with COALESCE and filter out NULLs.
  2. **LAG:** compare each reading to the previous one per rack to find sudden power spikes.
  3. **Running total:** SUM OVER PARTITION BY rack\_id ORDER BY reading\_at. One rack, R-13, draws far more than the rest, always at the hour the ghost badge appears.

#### Scene 4: Courier tracker relay

- **Characters:** Wren arrives with a stolen relay key (item).
- **SQL objectives:**
  1. **ROW\_NUMBER:** de-duplicate tracker pings, keeping one per courier per timestamp.
  2. **LEAD:** find the gap after each courier's final ping, when their tracker went dark.
  3. **RANK:** order the missing couriers by when they were last seen. The most recent one may still be nearby.
  4. **date\_trunc:** group the blackouts by hour. Every one sits inside R-13's power spikes.

#### Scene 5: Tully's noodle bar (optional)

- **Side errand:** Tully wants the top dish in each district. RANK with PARTITION BY district, in a low-stakes setting. Earns a favour.

#### Scene 6: Behind rack R-13 (finale)

- **Puzzle:** the locked door opens with the relay key plus the corrected ghost-badge time as a code.
- **Discovery:** the missing couriers, alive, forced to hand-carry hardware into a hidden room where Halcyon is tapping every data feed in Lumen Bay.
- **Deduction screen:** link the ghost badge, R-13's power spikes and the tracker blackouts to the same hour.
- **Closing hook:** a security feed shows Selene Hart giving orders. Old Sol warns the raw feeds get wiped every night. Juno must capture them before they vanish, setting up Case 4 and Python ingest, then dbt modeling.

## Case 4: Night Capture

Juno has until the 3 a.m. wipe to capture Halcyon's raw feeds, then make sense of them. Skills: Python ingest with pandas (JSON, pagination, nested records, bad-record handling, idempotent append-only loads), then a first dbt project: sources, staging models, ref, and tests.

### Characters

- **Juno Kade (player):** gets a deck upgrade, the Script Kit (Python).
- **Mira Quell:** a former Halcyon data engineer turned whistleblower. Teaches dbt and becomes Juno's mentor.
- **Ansel Pike:** keeps the relay tap open but can't hold it forever.
- **Old Sol:** keeps time for the countdown.
- **Wren Sato:** guards the rescued couriers in a safehouse.
- **Selene Hart:** antagonist, now aware someone is inside her system.

### Data acquired

| Feed | Source | Format | The challenge |
| --- | --- | --- | --- |
| Transit feed | Relay tap API | Paginated JSON | Loop through pages until none are left |
| Camera metadata | Camera vault | JSON lines, nested | Flatten nested fields |
| Power grid | Server farm | CSV chunks | Combine many files |
| Harvest manifest | Halcyon API | JSON with auth token | Token found in the story; some records corrupted |

All captured data lands in the deck's `raw/` folder as append-only files with an ingested\_at stamp, matching the streaming-ready event pattern.

### Detailed walkthrough

#### Scene 1: Wren's safehouse

- **Cutscene:** Mira arrives uninvited with a deck upgrade: the Script Kit. A countdown to 3 a.m. starts in the HUD (soft timer: missing it costs grade, not progress).
- **Python objectives:** load a sample JSON file with pandas, inspect columns with head and dtypes, save it as a CSV in `raw/`.

#### Scene 2: Undercity relay tap

- **Characters:** Ansel on the deck's comms, keeping the tap open.
- **Terminal:** `connect relay-tap`; the emulated API answers `fetch transit?page=1`.
- **Python objectives:**
  1. Write a loop that requests pages until the API returns an empty page.
  2. Add an ingested\_at column and write each page to `raw/transit/` as its own file.
- **Choice:** grab everything fast, or add a polite delay between requests. The fast route trips a rate limit and Ansel has to scramble, costing time.

#### Scene 3: Camera vault

- **Puzzle:** dodge a patrolling drone (point-and-click timing) to reach the vault terminal.
- **Python objectives:**
  1. Read JSON lines and flatten nested fields with json\_normalize.
  2. Some lines are broken. Wrap parsing in try and except, and write failures to a `quarantine/` file instead of crashing.

#### Scene 4: The wipe approaches

- **Cutscene:** a partial wipe hits early; Juno's deck reconnects mid-load.
- **Python objectives:**
  1. Rerun the loader without duplicating data. Track a high-water mark (the last page or timestamp loaded) in a small manifest file.
  2. Pull the harvest manifest with the auth token from Ansel (item), combining all power grid CSV chunks in the same run.
- **Outcome:** everything captured before 3 a.m. Old Sol: "Ten seconds to spare. Sloppy."

#### Scene 5: Mira's workshop (dbt)

- **Dialogue:** Mira: "Raw data is a pile of evidence. A model is an argument."
- **dbt objectives:**
  1. Declare the `raw/` files as sources in a sources file.
  2. Build staging models (stg\_transit, stg\_cameras, stg\_power, stg\_manifest) that rename columns, cast types and reuse the Case 3 timestamp fixes.
  3. Use ref to build one model on top of another, and open the lineage view to see the graph.
  4. Add tests: unique and not\_null on keys, accepted\_values on status fields.
- **Twist:** `dbt test` fails on the harvest manifest. Status values like "scrubbed" shouldn't exist. Halcyon has been tampering with its own records.

#### Scene 6: Precinct 9 (finale)

- **Characters:** Rosa reviews the evidence.
- **Deduction screen:** show the failing tests and quarantined records as proof of tampering.
- **Closing hook:** Rosa: "The DA won't read a thousand tables. Give me one picture of who did what, where and when." That sets up Case 5, building a star schema.

## Case 5: The Big Picture

Juno turns four cases of evidence into one star schema the DA can read. Skills: starting from business questions, choosing grain, fact and dimension tables, surrogate keys, conformed dimensions, relationship tests, slowly changing dimensions with dbt snapshots, and marts built for answering questions.

### Characters

- **Juno Kade (player):** gets the Schema Board, a deck upgrade for designing models visually.
- **Mira Quell:** coaches modelling decisions and argues the other side on purpose.
- **Detective Rosa Ibarra:** builds the case with Juno.
- **DA Marcus Adeyemi:** sharp, impatient, and only cares about clear answers.
- **Selene Hart:** fights back by rewriting Halcyon's history.
- **Ansel, Wren, Tully:** supporting roles and favours.

### The Schema Board

A visual tool in the deck where players drag tables onto a board, mark them as fact or dimension, set the grain in plain words, and draw keys between them. The board generates a dbt model skeleton, and the player fills in the SQL.

### Detailed walkthrough

#### Scene 1: Precinct 9 war room

- **Cutscene:** the DA pins five questions to the wall: who moved where, when, who got paid, who delivered what, and who changed records.
- **Modelling objective:** choose the grain for movement data. Options: one row per swipe or tap, or one row per person per hour. Mira argues for the summary; the right answer is the finest grain, because the DA needs exact times. Choosing wrong lets the player see the questions it can't answer, then try again.

#### Scene 2: Mira's workshop (dimensions)

- **dbt objectives:**
  1. **dim\_person:** a conformed dimension combining couriers and Halcyon employees, with the ghost identity flagged.
  2. **dim\_location:** built from stations and locations; the Lumen Bay map itself becomes this table.
  3. **dim\_device** and **dim\_date:** badge readers, kiosks and racks; a date and hour spine.
  4. Generate surrogate keys and test them for uniqueness.

#### Scene 3: Mira's workshop (facts)

- **dbt objectives:**
  1. **fct\_movements:** transit taps and badge swipes unified at one grain, using the drift-corrected times from Case 3.
  2. **fct\_payments** and **fct\_deliveries:** keyed to the shared dimensions.
  3. Relationship tests: every fact row must point to a real dimension row. One fails: a payment pointing to nobody, the ghost again.
- **Lineage view:** the full graph from raw files to marts, a satisfying moment where four cases come together.

#### Scene 4: Halcyon Spire records room

- **Cutscene:** Selene's team quietly moves the ghost employee into a different department to bury the trail.
- **dbt objectives:** add a dbt snapshot on employees to keep history (slowly changing dimension type 2), with valid\_from and valid\_to columns. Query the department as it was on the night of each drop, which proves the change was made after the fact.
- **Choice:** confront the records clerk (he locks the terminal, costs time) or let Ansel distract him (smooth, but Ansel's cover weakens, which matters in Case 6).

#### Scene 5: Tully's noodle bar (optional)

- **Side errand:** Tully wants to know if his model would work for the noodle bar. The player sketches a tiny star (orders fact, dish and district dimensions) on the Schema Board. Earns a favour and reinforces the pattern.

#### Scene 6: The hearing (finale)

- **Deduction:** answer each of the DA's five questions with a short query against the marts. Each answer adds an exhibit to the courtroom wall.
- **Outcome:** a warrant for Selene Hart.
- **Closing hook:** Selene disappears, and the harvest switches from nightly batch files to live data streams across the city. Batch can't keep up, which sets up Case 6 and streaming.

## Case 6: Live Wire

Selene has gone live, and Juno chases her through real-time data. Skills: event and activity modelling, Data Vault (hubs, links, satellites), bridge tables and recursive CTEs for many-to-many hierarchies, incremental dbt models, windowed aggregates, late-arriving data and watermarks, periodic and accumulating snapshot facts, factless facts, and One Big Table versus star schema trade-offs.

### Characters

- **Juno Kade (player):** gets the Stream Tap, a deck upgrade that replays live event feeds in the browser.
- **Mira Quell:** explains why different problems need different models.
- **Ansel Pike:** his cover is blown (worse if Case 5's choice weakened it); now on the run with Juno.
- **Rosa Ibarra and DA Adeyemi:** need live updates to make the arrest.
- **Selene Hart:** hiding behind a web of shell companies.
- **Tully, Old Sol, Wren:** each helps with one leg of the chase.

### Streaming in the browser

The Stream Tap is an emulated event generator in a Web Worker. It emits timestamped events into the append-only `raw/` pattern, including deliberately late and out-of-order events. dbt incremental models process new events on each run, so players feel streaming without real infrastructure.

### Detailed walkthrough

#### Scene 1: Juno's office (event modelling)

- **Cutscene:** the deck lights up with live feeds from all over Lumen Bay.
- **Modelling objectives:** design an activity table (one row per event: who, what action, when, where, extra details). Compare it to the Case 5 star and discuss when each fits.

#### Scene 2: Halcyon's shell network (Data Vault)

- **Story:** Selene's money moves through dozens of shell companies whose records disagree on names and IDs.
- **dbt objectives:**
  1. Build hubs for companies and people using business keys.
  2. Build links for ownership and payments between them.
  3. Build satellites that keep every version of each record with its source and load time.
- **Mira's point:** Data Vault keeps every source's story intact and auditable, useful when sources contradict each other.

#### Scene 3: Old Sol's archive (hierarchies)

- **dbt objectives:**
  1. Model company ownership as a bridge table, since one company can have many owners and vice versa.
  2. Write a recursive CTE to climb the ownership chain. Every path ends at a single holding company: Selene's.

#### Scene 4: Central transit network (live data)

- **dbt objectives:**
  1. Convert fct\_movements into an incremental model that only processes new events.
  2. Count movements in five-minute windows per station.
  3. Handle late events with a lookback window so they land in the right bucket.
  4. Build a periodic snapshot fact: station crowding every five minutes.
  5. Build an accumulating snapshot fact for Selene's courier runs, with one row per run updated as it moves from pickup to transit to drop.
- **Choice:** chase speed (small lookback, faster but misses late events) or accuracy (longer lookback, slower). The wrong balance sends Juno to the wrong station once.

#### Scene 5: Tully's noodle bar

- **Modelling objectives:**
  1. **Factless fact:** a table of who attended Selene's secret meeting, with no measures, just the fact that it happened.
  2. **One Big Table:** Rosa's dispatch screen needs one wide, pre-joined table. Build it from the star and discuss the trade-off: fast and simple to read, but harder to maintain.

#### Scene 6: The chase (finale)

- **Gameplay:** a timed sequence where each incremental dbt run updates the live map. Juno routes Rosa's units from station to station as events arrive.
- **Deduction:** combine the ownership chain, the accumulating snapshot and the live windows to predict Selene's last stop.
- **Ending:** Selene is arrested at Dockside, where Case 1 began. The couriers are freed. Epilogue: Mira offers Juno a role building Lumen Bay's first honest data platform, a natural hook for future case packs.

## Synthetic data spec

Every dataset is generated by code from a fixed seed, so each case is reproducible, gradeable and easy for AI agents to extend.

### Generator design

- **One shared world model:** a Python generator builds the whole of Lumen Bay once (people, couriers, employees, companies, locations, devices), then each case's datasets are drawn from it. Characters and IDs stay consistent across all six cases.
- **Seeded and deterministic:** the same seed always produces the same files. The seed is stored in the case folder.
- **Background noise plus planted clues:** most rows are realistic filler; clue rows are injected from a per-case clue manifest, for example Wren's last tap at ST-09 at 23:47.
- **Build time, not runtime:** datasets are generated when the game is built and shipped as static CSV, JSON or Parquet assets.

### Planted traps per case

| Case | Planted clue or trap |
| --- | --- |
| 1 | Two transit cards ending 7731, one belonging to a retired courier |
| 2 | A drop recipient with no employee row; a payroll ID with no employee; a ghost with three badges causing fan-out |
| 3 | Three timestamp formats in one column; per-device clock drift; NULL power readings; duplicate tracker pings |
| 4 | Paginated API with an empty final page; broken JSON lines; a rate limit; corrupted status values like "scrubbed" |
| 5 | A department change made after the drops, caught by snapshots; a payment pointing to no person |
| 6 | Late and out-of-order events; conflicting company keys across sources; a multi-level ownership chain |

### Clue manifest

Each case has a manifest listing every planted fact, which table holds it, the objective that reveals it, and the expected answer. The grader and the hint system both read from it, so story, data and grading never drift apart.

### Scale

- Rookie cases: hundreds to a few thousand rows, small enough to eyeball.
- Later cases: tens to hundreds of thousands of rows, so window functions and incremental models feel worthwhile, while staying light enough for DuckDB-WASM in the browser.

### Validation

- A test suite runs the expected solution queries against generated data and confirms each clue appears exactly as the manifest says.
- It also checks that obvious wrong approaches give wrong answers, so traps actually trap.

## Security for the dbt service

The dbt service runs player-written SQL and Jinja on your infrastructure, so treat every request as untrusted code.

### Threats

- **DuckDB file and network access:** functions like read\_csv, COPY TO, ATTACH and httpfs could read or write the container's filesystem or reach the internet.
- **Extension installs:** INSTALL and LOAD could pull in arbitrary code.
- **Jinja abuse:** env\_var, run\_query, custom macros and hooks could leak secrets or run unintended SQL.
- **Python models and packages:** dbt-duckdb Python models and `dbt deps` run code and fetch from the network.
- **Resource abuse:** infinite loops, huge cross joins and spam requests, which also drive up cost.

### Controls

1. **Project allowlist:** accept only model SQL files and schema YAML from the client. Reject Python models, packages files, custom macros, hooks, run-operation, and any use of env\_var. The project config is fixed server-side, never sent by the client.
2. **Lock DuckDB down:** the service loads the case's data from bundled assets first, then sets enable\_external\_access to false, disables extension auto-install and auto-load, and locks the configuration so player SQL can't undo it.
3. **Resource limits:** DuckDB memory\_limit and thread caps, a per-request timeout of about 30 seconds, a request size limit, and concurrency of one request per instance.
4. **Ephemeral workspace:** each request gets a fresh temp directory and DuckDB file, deleted when the request ends.
5. **No secrets, no permissions:** no environment secrets in the container, and a dedicated service account with no IAM roles.
6. **No outbound network:** block egress, for example by routing all traffic through a VPC with a deny-all firewall rule.
7. **Cost guardrails:** max instances fixed at 1 and min instances at 0, on the smallest CPU and memory size that runs dbt reliably (start at the minimum and step up only if runs fail). With one instance and concurrency of one, extra requests queue or get a friendly "the lab is busy" retry in the game. Add app-level rate limiting per client, and set a billing budget alert.
8. **Safe output:** return results, compiled SQL and test outcomes, with logs scrubbed of server paths and stack traces.
9. **Abuse tests:** a test suite of malicious projects (file reads, network calls, env var leaks, runaway queries) that must all fail safely before each deploy.

## Deliverables

1. Architecture overview and repo structure.
2. Working frontend shell: case select, map, one side-on scene, dialogue, the terminal and the workbench.
3. DuckDB-WASM and Pyodide integration in Web Workers.
4. The emulated filesystem and networking commands.
5. Save export and import.
6. **Phase 1:** Case 1 fully playable end to end.
7. **Phase 2:** Cases 2 and 3 (SQL only, no dbt service needed).
8. **Phase 3:** the in-browser mini-dbt engine, plus Cases 4 and 5.
9. **Phase 4:** the Stream Tap and Case 6.
10. Deployment instructions for Cloud Run, staying within the free tier where possible.

## MVP scope

The MVP is Case 1, The Last Stop, fully playable in the browser, plus the engine pieces every later case reuses. No Python, no mini-dbt and no streaming yet.

### In scope

- **Navigation:** case select (Case 1 playable, Cases 2 to 6 shown locked), map of Lumen Bay with Case 1's five locations, travel between them.
- **Scenes:** side-on scenes with click-to-walk, hotspots, exits, and the look, talk, use and pick up interactions.
- **Characters:** Juno, Mags, Dex, Wren (cutscene only), Tully and Unit P-7, with cut-out rigs for idle, walk and talk.
- **Dialogue and cutscenes:** branching dialogue with choices, and the intro and finale cutscenes.
- **Items and inventory:** the six Case 1 items and the use-on mechanic.
- **Cyberdeck terminal:** emulated filesystem, ls, cd, cat, head, scan, connect, download, exit, help, hint, and sql.
- **SQL workbench:** Monaco editor, results grid, DuckDB-WASM in a Web Worker.
- **Grading:** result\_match and file\_exists checks; the deduction screen for the finale.
- **Hints and favours:** all four hint tiers and favours from side objectives.
- **Saves:** IndexedDB autosave plus save file export and import.
- **Content pipeline:** the case YAML format, validator, and the seeded data generator for Case 1.
- **Hosting:** static build served from one Cloud Run service on the smallest size, max one instance.

### Out of scope for MVP

- Cases 2 to 6, Python and Pyodide, the mini-dbt engine, the lineage view, the Schema Board, the Stream Tap.
- Voice acting, music beyond a simple ambient loop, and mobile layouts.
- Accounts, leaderboards and any server-side storage.

### Done means

- A new player can finish Case 1 in about 45 to 60 minutes without leaving the browser.
- Every objective is solvable with any correct query, and every hint tier works.
- A save exported mid-case loads on another browser and resumes in the same place.
- The validator passes on Case 1's files and the generated data.
- Hosting costs nothing at low traffic.

### Build order

1. Point-and-click shell with placeholder art: a side-on scene with click-to-walk and hotspots, with the cyberdeck terminal (emulated filesystem and DuckDB-WASM) embedded in the UI from day one.
2. Case YAML format, validator and data generator.
3. Case select, the map and travel between all five Case 1 scenes.
4. Dialogue, cutscenes, items and the map.
5. Grading, hints, favours and the deduction screen.
6. Saves and export.
7. Final AI art from the art bible, rigs and animation.
8. Playtest, polish, deploy.

## Constraints

- No paid managed database. Minimize hosting cost.
- Mostly stateless; everything per-player lives client-side.
- Clean, documented code and a clear way to author new cases.
