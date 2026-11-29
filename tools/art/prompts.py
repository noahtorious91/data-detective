"""Build the image-generation brief for a case's art, from the art bible and the case files.

For every asset the game can load it writes the exact prompt, the target size and the path
to save it to, and whether it exists yet:

    python tools/art/prompts.py case-01-the-last-stop

writes cases/<case>/art/PROMPTS.md (to read) and cases/<case>/art/manifest.json (for tools).
Drop a generated image at its path and the game uses it instead of the procedural drawing.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "cases"

# The art bible's master style block. Every prompt starts with it.
MASTER = (
    "Side-on 2D game art, painterly cyberpunk noir, flat graphic shapes, clean dark outlines, night, "
    "neon magenta, cyan and amber accents on deep navy shadows, wet reflective surfaces, graphic novel style, no text."
)
LAYERS = {
    "street": {"far": "distant skyline silhouette, hazy, low contrast", "mid": "mid-distance buildings with lit windows and neon signs", "back": "the street front at eye level: shopfronts, doorways, wet pavement", "fore": "dark foreground silhouettes only (lamp posts, railings), transparent background"},
    "interior": {"far": "the city skyline as seen through a window, hazy", "back": "the room's back wall and floor, with transparent cut-outs where windows are"},
    "station": {"back": "tiled station platform wall, columns, signage band, tunnel mouth with train glow, platform edge"},
    "waterfront": {"far": "distant skyline across the water, foggy", "mid": "harbour cranes and gantries in silhouette", "back": "wooden pier deck, water, fog banks", "fore": "dark foreground bollards and mooring ropes, transparent background"},
}
PARTS = ["head", "torso", "upper arm (x2)", "lower arm (x2)", "hand (x2)", "upper leg (x2)", "lower leg (x2)", "foot (x2)"]
MOUTHS = ["rest", "A", "E", "O", "M", "F"]
EYES = ["open", "half", "closed"]


def load(p: Path):
    return yaml.safe_load(p.read_text()) or {}


def main(case_id: str) -> None:
    folder = CASES / case_id
    case = load(folder / "case.yaml")
    cast = load(CASES / "_world" / "cast.yaml")["cast"]
    scenes = [load(p) for p in sorted((folder / "scenes").glob("*.yaml"))]
    art = folder / "art"
    assets: list[dict] = []

    def add(kind: str, path: str, size: str, prompt: str):
        assets.append({"kind": kind, "path": f"art/{path}", "size": size, "prompt": f"{MASTER} {prompt}", "exists": (folder / "art" / path).exists()})

    for s in scenes:
        template = s.get("template", "street")
        width = s.get("width", 1920)
        for layer, what in LAYERS[template].items():
            w = {"far": int(width * 0.4 + 1920), "mid": int(width * 0.7 + 1920), "back": width, "fore": int(width * 1.25 + 1920)}[layer]
            add("background", f"backgrounds/{s['id']}/{layer}.png", f"{w}x1080",
                f"{s['name']}: {s.get('art_brief', '')}. Layer: {what}. Wide panorama for a scrolling scene, no characters.")

    props: dict[str, str] = {}
    for s in scenes:
        for h in s.get("hotspots", []) + s.get("decor", []):
            if h.get("prop") and h["prop"] not in props:
                props[h["prop"]] = f"{h.get('name', h['prop'])} ({s['name']})"
    for prop, where in sorted(props.items()):
        add("prop", f"props/{prop}.png", "fit to its hotspot box", f"A single {prop.replace('_', ' ')} prop, as seen in {where}, isolated on a transparent background, side-on, lit by neon rim light.")

    speakers = set()
    for p in (folder / "dialogue").glob("*.yaml"):
        d = load(p)
        speakers |= {n.get("speaker") for n in d.get("nodes", {}).values()}
    for p in (folder / "cutscenes").glob("*.yaml"):
        for shot in load(p).get("shots", []):
            speakers.add(shot.get("speaker"))
            for verb in ("enter", "walk", "exit"):
                if verb in shot:
                    speakers.add(shot[verb]["actor"])
    for cid in sorted(x for x in speakers if x and x in cast and x != "narrator"):
        c = cast[cid]
        sig = ", ".join(c.get("signature", []))
        base = f"{c['name']}: {sig}. Accent colour {c['color']}."
        add("character", f"characters/{cid}/reference.png", "2048x1024", f"Character reference sheet for {base} Front, side and three-quarter turnaround, neutral pose, plain background.")
        for part in PARTS:
            add("character", f"characters/{cid}/parts/{part.split(' (')[0].replace(' ', '_')}.png", "512x512",
                f"Cut-out puppet part for {base} The {part} only, side-on, limbs slightly apart for rigging, transparent background, matching the reference sheet exactly.")
        for m in MOUTHS:
            add("character", f"characters/{cid}/mouths/{m}.png", "128x128", f"Mouth shape '{m}' for {c['name']}, side-on, transparent background, for lip sync.")
        for e in EYES:
            add("character", f"characters/{cid}/eyes/{e}.png", "128x128", f"Eye state '{e}' for {c['name']}, side-on, transparent background.")

    art.mkdir(parents=True, exist_ok=True)
    (art / "manifest.json").write_text(json.dumps({"case": case_id, "master_prompt": MASTER, "assets": assets}, indent=2) + "\n")

    done = sum(a["exists"] for a in assets)
    lines = [
        f"# Art brief: {case.get('title', case_id)}",
        "",
        "Generated by `tools/art/prompts.py` from the art bible and this case's files. Don't edit by hand.",
        f"{done} of {len(assets)} assets exist. Save each image at its path; the game uses it automatically.",
        "",
        "Before accepting an asset, check it against the character's reference sheet: signature details present,",
        "palette in range, outline weight matching, no stray text in the image.",
        "",
    ]
    for kind in ("background", "prop", "character"):
        rows = [a for a in assets if a["kind"] == kind]
        lines += [f"## {kind.title()}s ({sum(a['exists'] for a in rows)}/{len(rows)})", ""]
        for a in rows:
            lines += [f"- [{'x' if a['exists'] else ' '}] `{a['path']}` · {a['size']}", f"  > {a['prompt']}", ""]
    (art / "PROMPTS.md").write_text("\n".join(lines))
    print(f"{case_id}: {len(assets)} assets ({done} exist) -> {(art / 'PROMPTS.md').relative_to(ROOT)}")


if __name__ == "__main__":
    for cid in sys.argv[1:] or [p.name for p in CASES.glob("case-*") if (load(p / "case.yaml").get("status") == "playable")]:
        main(cid)
