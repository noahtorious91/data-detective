"""Case validator.

Checks every playable case folder for:
  * schema: required files and keys
  * broken references: items, objectives, clues, scenes, machines, dialogue nodes, cutscenes
  * unknown condition / effect names (the shared vocabulary is closed)
  * reachability: every scene and location can be reached, every objective can start
  * data: solution queries run on the generated data, clue queries return the manifest's
    expected answers, and planted traps give a *different* answer

Usage:  python tools/validator/validate.py [case-id ...]
Exit code is non-zero if any check fails.
"""

from __future__ import annotations

import sys
from datetime import datetime
from pathlib import Path

import duckdb
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from layout import check_scene  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "cases"

CONDITIONS = {"has_item", "objective_done", "flag_set", "choice_made", "favours_at_least", "not"}
EFFECTS = {
    "give_item", "remove_item", "set_flag", "unlock_location", "unlock_machine", "add_favour",
    "play_cutscene", "start_objective", "add_clue_to_board",
    # extensions used by the engine
    "play_dialogue", "say", "add_note", "complete_case", "stage",
}
TEMPLATES = {"street", "interior", "station", "waterfront"}
CHECK_TYPES = {"command_run", "file_exists", "result_match", "deduction", "dbt_build", "python_output"}
REQUIRED = {
    "case.yaml": ["id", "title", "tier", "starting_scene", "locations"],
    "items.yaml": ["items"],
    "machines.yaml": ["machines"],
    "objectives.yaml": ["objectives"],
    "clue_manifest.yaml": ["clues"],
    "hints.yaml": ["hints"],
}


class Report:
    def __init__(self, case: str) -> None:
        self.case = case
        self.errors: list[str] = []
        self.passed = 0

    def ok(self) -> None:
        self.passed += 1

    def err(self, msg: str) -> None:
        self.errors.append(msg)

    def check(self, cond: bool, msg: str) -> None:
        self.ok() if cond else self.err(msg)


def load(path: Path):
    with path.open() as f:
        return yaml.safe_load(f) or {}


def walk(node, where: str, out: list):
    """Yield (kind, name, value, where) for every condition and effect in a tree."""
    if isinstance(node, dict):
        for key, val in node.items():
            if key in ("when", "when_blocked") and isinstance(val, list):
                for c in val:
                    if isinstance(c, dict) and "when" not in c:
                        collect_condition(c, where, out)
                    else:
                        walk(c, where, out)
            elif key in ("effects", "rewards", "on_end") and isinstance(val, list):
                for e in val:
                    if isinstance(e, dict):
                        for name, v in e.items():
                            out.append(("effect", name, v, where))
            else:
                walk(val, f"{where}.{key}", out)
    elif isinstance(node, list):
        for i, item in enumerate(node):
            walk(item, f"{where}[{i}]", out)


def collect_condition(c: dict, where: str, out: list):
    for name, v in c.items():
        out.append(("condition", name, v, where))
        if name == "not" and isinstance(v, dict):
            collect_condition(v, where, out)


def validate_case(folder: Path) -> Report:
    r = Report(folder.name)
    case = load(folder / "case.yaml")
    if case.get("status") != "playable":
        return r  # planned cases only need case.yaml

    docs: dict[str, dict] = {}
    for fname, keys in REQUIRED.items():
        p = folder / fname
        if not p.exists():
            r.err(f"missing {fname}")
            continue
        docs[fname] = load(p)
        for k in keys:
            r.check(k in docs[fname], f"{fname}: missing key '{k}'")

    scenes = {p.stem: load(p) for p in sorted((folder / "scenes").glob("*.yaml"))}
    dialogues = {p.stem: load(p) for p in sorted((folder / "dialogue").glob("*.yaml"))}
    cutscenes = {p.stem: load(p) for p in sorted((folder / "cutscenes").glob("*.yaml"))}
    world = load(CASES / "_world" / "locations.yaml")
    catalog = load(CASES / "_world" / "props.yaml")["props"]
    cast = load(CASES / "_world" / "cast.yaml").get("cast", {})

    items = {i["id"] for i in docs["items.yaml"]["items"]}
    machines = {m["host"]: m for m in docs["machines.yaml"]["machines"]}
    objectives = {o["id"]: o for o in docs["objectives.yaml"]["objectives"]}
    clues = {c["id"]: c for c in docs["clue_manifest.yaml"]["clues"]}
    world_locs = {l["id"] for l in world["locations"]}
    case_locs = {l["id"]: l for l in case["locations"]}

    # the shape (width / height) of each prop's generated art, so boxes can match it
    art_shapes: dict[str, float] = {}
    for f in sorted((folder / "art" / "props").glob("*.webp")):
        from PIL import Image  # noqa: PLC0415

        with Image.open(f) as im:
            art_shapes[f.stem] = im.width / im.height

    # --- schema-ish checks
    for sid, s in scenes.items():
        r.check(s.get("id") == sid, f"scene file {sid}.yaml has id {s.get('id')}")
        for k in ("name", "width", "walkable", "spawn", "hotspots"):
            r.check(k in s, f"scene {sid}: missing '{k}'")
        for h in s.get("hotspots", []):
            for k in ("id", "name", "kind", "x", "y", "w", "h"):
                r.check(k in h, f"scene {sid} hotspot {h.get('id')}: missing '{k}'")
            if h.get("kind") == "exit":
                t = h.get("target")
                r.check(t == "map" or t in scenes, f"scene {sid}: exit {h['id']} -> unknown scene '{t}'")
            for item in (h.get("use_item") or {}):
                r.check(item in items, f"scene {sid}: use_item references unknown item '{item}'")
        for m in s.get("machines", []):
            r.check(m in machines, f"scene {sid}: unknown machine '{m}'")
        r.check(s.get("template", "street") in TEMPLATES, f"scene {sid}: unknown template '{s.get('template')}'")
        check_scene(s, catalog, r, art_shapes)
        for d in s.get("decor", []):
            for k in ("prop", "x", "y", "w", "h"):
                r.check(k in d, f"scene {sid} decor: missing '{k}'")
    for host, m in machines.items():
        r.check(m.get("scene") == "*" or m.get("scene") in scenes, f"machine {host}: unknown scene '{m.get('scene')}'")
        for f in m.get("files", []):
            if "data" in f:
                r.check((folder / "data" / f["data"]).exists(), f"machine {host}: missing data file data/{f['data']}")
    for lid, l in case_locs.items():
        r.check(lid in world_locs, f"case.yaml: location '{lid}' not on the city map")
        r.check(l.get("scene") in scenes, f"case.yaml: location '{lid}' opens unknown scene '{l.get('scene')}'")
    r.check(case.get("starting_scene") in scenes, f"case.yaml: unknown starting_scene")
    for key in ("intro_cutscene", "outro_cutscene"):
        if case.get(key):
            r.check(case[key] in cutscenes, f"case.yaml: unknown {key} '{case[key]}'")
    for oid, o in objectives.items():
        if "where" in o:
            r.check(o["where"] in case_locs, f"objective {oid}: where '{o['where']}' is not a location in this case")
        ct = (o.get("check") or {}).get("type")
        r.check(ct in CHECK_TYPES, f"objective {oid}: unknown check type '{ct}'")
        if ct == "command_run":
            r.check("command" in o["check"] or "pattern" in o["check"], f"objective {oid}: command_run needs a command or a pattern")
        if ct == "result_match":
            r.check("solution" in o["check"], f"objective {oid}: result_match needs a solution")
        if ct == "deduction":
            for q in o["check"].get("questions", []):
                r.check(q.get("answer") in q.get("options", []), f"objective {oid}: answer not among options")
    for cid, c in clues.items():
        for other in c.get("connects", []):
            r.check(other in clues, f"clue {cid}: connects to unknown clue '{other}'")
    for oid in docs["hints.yaml"]["hints"]:
        r.check(oid in objectives, f"hints.yaml: unknown objective '{oid}'")

    # --- dialogue graph
    for did, d in dialogues.items():
        nodes = d.get("nodes", {})
        r.check(d.get("speaker") in cast, f"dialogue {did}: unknown speaker")
        for e in d.get("entries", []):
            r.check(e.get("node") in nodes, f"dialogue {did}: entry -> unknown node '{e.get('node')}'")
        for nid, n in nodes.items():
            r.check(n.get("speaker") in cast, f"dialogue {did}.{nid}: unknown speaker '{n.get('speaker')}'")
            nexts = [n.get("next")] + [c.get("next") for c in n.get("choices", [])]
            for nx in filter(None, nexts):
                r.check(nx in nodes, f"dialogue {did}.{nid}: next -> unknown node '{nx}'")
    def check_stage(d: dict, where: str):
        for verb in ("enter", "walk", "exit", "face"):
            if verb in d:
                r.check(d[verb].get("actor") in cast, f"{where}: {verb} names unknown actor '{d[verb].get('actor')}'")
    for cid, c in cutscenes.items():
        for i, shot in enumerate(c.get("shots", [])):
            if "speaker" in shot:
                r.check(shot["speaker"] in cast, f"cutscene {cid}: unknown speaker '{shot['speaker']}'")
            check_stage(shot, f"cutscene {cid} shot {i}")
            r.check(any(k in shot for k in ("line", "narration", "enter", "walk", "exit", "face", "camera", "wait")), f"cutscene {cid} shot {i}: does nothing")

    # --- conditions and effects
    refs: list = []
    for name, tree in [("case", case), ("objectives", docs["objectives.yaml"])] + \
            [(f"scene:{k}", v) for k, v in scenes.items()] + \
            [(f"dialogue:{k}", v) for k, v in dialogues.items()] + \
            [(f"cutscene:{k}", v) for k, v in cutscenes.items()] + \
            [("machines", docs["machines.yaml"])]:
        walk(tree, name, refs)

    started, unlocked = set(), {l for l, v in case_locs.items() if v.get("unlocked")}
    for kind, name, val, where in refs:
        vocab = CONDITIONS if kind == "condition" else EFFECTS
        if name not in vocab:
            r.err(f"{where}: unknown {kind} '{name}'")
            continue
        r.ok()
        if name in ("give_item", "remove_item", "has_item"):
            r.check(val in items, f"{where}: unknown item '{val}'")
        elif name in ("start_objective", "objective_done"):
            r.check(val in objectives, f"{where}: unknown objective '{val}'")
            if name == "start_objective":
                started.add(val)
        elif name == "add_clue_to_board":
            r.check(val in clues, f"{where}: unknown clue '{val}'")
        elif name == "play_cutscene":
            r.check(val in cutscenes, f"{where}: unknown cutscene '{val}'")
        elif name == "play_dialogue":
            did = val["id"] if isinstance(val, dict) else val
            r.check(did in dialogues, f"{where}: unknown dialogue '{did}'")
            if isinstance(val, dict) and did in dialogues:
                r.check(val.get("node") in dialogues[did].get("nodes", {}), f"{where}: unknown node '{val.get('node')}'")
        elif name == "unlock_location":
            r.check(val in case_locs, f"{where}: location '{val}' not used by this case")
            unlocked.add(val)
        elif name == "stage" and isinstance(val, dict):
            for verb in ("enter", "walk", "exit", "face"):
                if verb in val:
                    r.check(val[verb].get("actor") in cast, f"{where}: stage {verb} names unknown actor")
        elif name == "unlock_machine":
            r.check(val in machines, f"{where}: unknown machine '{val}'")

    # --- reachability
    for lid in case_locs:
        r.check(lid in unlocked, f"location '{lid}' is never unlocked")
    reach, frontier = set(), [case_locs[l]["scene"] for l in unlocked if l in case_locs]
    while frontier:
        s = frontier.pop()
        if s in reach or s not in scenes:
            continue
        reach.add(s)
        frontier += [h["target"] for h in scenes[s].get("hotspots", []) if h.get("kind") == "exit" and h.get("target") != "map"]
    for sid in scenes:
        r.check(sid in reach, f"scene '{sid}' is unreachable")
    for oid in objectives:
        r.check(oid in started, f"objective '{oid}' is never started")

    # --- data checks
    data_dir = folder / "data"
    con = duckdb.connect()
    for csv in sorted(data_dir.glob("*.csv")):
        con.execute(f"CREATE TABLE {csv.stem} AS SELECT * FROM read_csv_auto('{csv.as_posix()}')")
    for oid, o in objectives.items():
        chk = o.get("check") or {}
        if chk.get("type") != "result_match":
            continue
        try:
            cur = con.execute(chk["solution"])
            rows = cur.fetchall()
            cols = [d[0].lower() for d in cur.description]
            r.check(len(rows) > 0, f"objective {oid}: solution returns no rows")
            for k in chk.get("key_columns", []):
                r.check(k.lower() in cols, f"objective {oid}: key column '{k}' isn't in the solution's result")
            if "row_count" in chk:
                r.check(len(rows) == chk["row_count"], f"objective {oid}: solution returns {len(rows)} rows, expected {chk['row_count']}")
        except duckdb.Error as e:
            r.err(f"objective {oid}: solution fails: {e}")
    for cid, c in clues.items():
        if "query" not in c:
            continue
        try:
            got = normalise(con.execute(c["query"]).fetchall())
            want = normalise(c["expected"])
            r.check(got == want, f"clue {cid}: expected {want}, got {got}")
            for trap in c.get("traps", []):
                trapped = normalise(con.execute(trap["query"]).fetchall())
                r.check(trapped != want, f"clue {cid}: trap '{trap['name']}' gives the right answer, so it doesn't trap")
        except duckdb.Error as e:
            r.err(f"clue {cid}: query fails: {e}")
    return r


def validate_skills(case_folders: list[Path]) -> Report:
    """Skill trees: structure, objective links, coverage, and runnable tutorial SQL."""
    r = Report("skill trees")
    doc = load(CASES / "_world" / "skills.yaml")
    trees = {t["id"] for t in doc.get("trees", [])}
    nodes = {n["id"]: n for n in doc.get("nodes", [])}
    r.check(len(nodes) == len(doc.get("nodes", [])), "skills.yaml: duplicate node ids")
    for nid, n in nodes.items():
        r.check(n.get("tree") in trees, f"skill {nid}: unknown tree '{n.get('tree')}'")
        r.check(nid.split(".")[0] == n.get("tree"), f"skill {nid}: id prefix should match tree '{n.get('tree')}'")
        for req in n.get("requires", []):
            r.check(req in nodes, f"skill {nid}: requires unknown node '{req}'")
        tut = n.get("tutorial") or {}
        r.check(bool(tut.get("intro")), f"skill {nid}: tutorial needs an intro")
        r.check(len(tut.get("examples", [])) > 0, f"skill {nid}: tutorial needs at least one example")

    for folder in case_folders:
        case = load(folder / "case.yaml")
        if case.get("status") != "playable":
            continue
        objectives = load(folder / "objectives.yaml").get("objectives", [])
        taught = set()
        for o in objectives:
            for t in o.get("teaches", []):
                r.check(t in nodes, f"{folder.name} objective {o['id']}: teaches unknown skill '{t}'")
                taught.add(t)
        for nid, n in nodes.items():
            if n.get("case") == case.get("number"):
                r.check(nid in taught, f"skill {nid}: chapter {n['case']} never teaches it (no objective lists it)")
        # Tutorial SQL marked run: true must work on this chapter's data.
        con = duckdb.connect()
        for csv in sorted((folder / "data").glob("*.csv")):
            con.execute(f"CREATE TABLE {csv.stem} AS SELECT * FROM read_csv_auto('{csv.as_posix()}')")
        for nid, n in nodes.items():
            if n.get("case") != case.get("number"):
                continue
            for ex in n["tutorial"].get("examples", []):
                if ex.get("run"):
                    try:
                        rows = con.execute(ex["code"]).fetchall()
                        r.check(len(rows) > 0, f"skill {nid}: example '{ex['title']}' returns no rows")
                    except duckdb.Error as e:
                        r.err(f"skill {nid}: example '{ex['title']}' fails: {e}")
    return r


def normalise(rows) -> list[list[str]]:
    def cell(v):
        if v is None:
            return None
        if isinstance(v, datetime):
            return v.strftime("%Y-%m-%d %H:%M:%S")
        return str(v)
    return [[cell(v) for v in row] for row in rows]


def main() -> int:
    wanted = set(sys.argv[1:])
    folders = [p for p in sorted(CASES.glob("case-*")) if not wanted or p.name in wanted]
    failed = 0
    for folder in folders:
        r = validate_case(folder)
        if load(folder / "case.yaml").get("status") != "playable":
            print(f"[SKIP] {r.case}: planned")
            continue
        status = "PASS" if not r.errors else "FAIL"
        print(f"[{status}] {r.case}: {r.passed} checks passed, {len(r.errors)} failed")
        for e in r.errors:
            print(f"    - {e}")
        failed += bool(r.errors)
    r = validate_skills(folders)
    print(f"[{'PASS' if not r.errors else 'FAIL'}] {r.case}: {r.passed} checks passed, {len(r.errors)} failed")
    for e in r.errors:
        print(f"    - {e}")
    failed += bool(r.errors)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
