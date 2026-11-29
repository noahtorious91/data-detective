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
    "street": {"far": "distant night skyline silhouette, hazy, low contrast", "mid": "mid-distance buildings with lit windows and neon signs", "back": "the street front at eye level: shopfronts, doorways, wet pavement", "fore": "dark foreground silhouettes only (lamp posts, railings), transparent background"},
    "interior": {"far": "the distant city skyline at night, tall towers and neon signs only, hazy", "back": "the room's back wall and floor, with transparent cut-outs where windows are"},
    "station": {"back": "tiled station platform wall, columns, signage band, tunnel mouth with train glow, platform edge"},
    "waterfront": {"far": "distant skyline across the water, foggy", "mid": "harbour cranes and gantries in silhouette", "back": "wooden pier deck, water, fog banks", "fore": "dark foreground bollards and mooring ropes, transparent background"},
}
# Props are cut out and placed by the game, so they need a plain, isolated studio look.
PROP_STYLE = (
    "Flat 2D game asset, side view, painterly cyberpunk noir style, flat graphic shapes, clean dark outlines, "
    "muted desaturated colours with a neon accent, a single isolated object centred on a plain pure white "
    "background, nothing else in the frame, no floor, no shadow, no text."
)
PROP_NEGATIVE = "isometric, three-quarter view, perspective, top-down, room, interior, scene, scenery, background, wall, floor, multiple objects, clutter, people, text, letters, watermark, photo, 3d render"
LAYER_NEGATIVE = {
    "far": "interior, room, furniture, desk, chair, window frame, foreground objects, people, text, letters, watermark, photo",
    "mid": "interior, room, furniture, people, text, letters, watermark, photo",
    "back": "people, characters, text, letters, watermark, photo",
    "fore": "people, text, letters, watermark, photo",
}
CHAR_STYLE = (
    "Side-on 2D game character art, painterly cyberpunk noir, flat graphic shapes, clean medium-weight dark "
    "outlines, muted desaturated skin and clothing so neon accents pop, graphic novel style, no text."
)
CHAR_NEGATIVE = "several different characters, crowd, text, letters, watermark, signature, cropped, extra limbs, extra fingers, deformed, photo, 3d render"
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

    def add(kind: str, path: str, size: str, prompt: str, style: str = MASTER, **extra):
        on_disk = folder / "art" / path
        asset = {"kind": kind, "path": f"art/{path}", "size": size, "prompt": f"{style} {prompt}".strip(), "exists": on_disk.exists() or on_disk.with_suffix(".webp").exists()}
        if "x" in size:
            w, h = size.split("x")
            if w.isdigit() and h.isdigit():
                asset["width"], asset["height"] = int(w), int(h)
        asset.update(extra)
        assets.append(asset)

    for s in scenes:
        template = s.get("template", "street")
        width = s.get("width", 1920)
        for layer, what in LAYERS[template].items():
            # The game draws each layer from x = -200, 400 px wider than its parallax span.
            w = {"far": int(width * 0.4 + 1920), "mid": int(width * 0.7 + 1920), "back": width, "fore": int(width * 1.25 + 1920)}[layer] + 400
            extra = {}
            if layer == "back" and template == "interior":
                # window holes, in this image's pixels, so the skyline layer shows through
                wins = [h for h in s.get("hotspots", []) + s.get("decor", []) if h.get("prop") == "window"]
                extra["cutouts"] = [[h["x"] + 200, h["y"], h["w"], h["h"]] for h in wins]
            empty = " Empty room, no furniture, no people." if layer == "back" and template in ("interior", "station") else " No characters."
            # Distant layers describe only what's far away; the room's brief would pull furniture in.
            subject = f"Lumen Bay, {what}" if layer in ("far", "mid") else f"{s['name']}: {s.get('art_brief', '')}. Layer: {what}"
            add("background", f"backgrounds/{s['id']}/{layer}.png", f"{w}x1080",
                f"{subject}. Wide panorama for a scrolling scene.{empty}", negative=LAYER_NEGATIVE[layer], **extra)

    props: dict[str, dict] = {}
    for s in scenes:
        for h in s.get("hotspots", []) + s.get("decor", []):
            if h.get("prop"):
                p = props.setdefault(h["prop"], {"where": f"{h.get('name', h['prop'])} ({s['name']})", "boxes": []})
                p["boxes"].append((h["w"], h["h"]))
    for prop, info in sorted(props.items()):
        # one image per prop, sized like its average box (it is stretched to each box in the game)
        bw = round(sum(b[0] for b in info["boxes"]) / len(info["boxes"]))
        bh = round(sum(b[1] for b in info["boxes"]) / len(info["boxes"]))
        # Subject first: SDXL weighs the opening words most, and a lone object keeps it from drawing a room.
        add("prop", f"props/{prop}.png", f"{bw}x{bh}",
            f"A single {prop.replace('_', ' ')}, flat side elevation view, game prop sprite. {PROP_STYLE}",
            style="", negative=PROP_NEGATIVE, transparent=True)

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
        who = f"{c['name']}: {sig}, accent colour {c['color']}" + (f". {c['art_hint']}" if c.get("art_hint") else "")
        ref = f"characters/{cid}/reference.png"
        # 1. The reference sheet comes first; everything else is generated with it as a style
        #    reference (IP-Adapter) so the character stays on model.
        add("character", ref, "2048x1024",
            f"Character turnaround reference sheet of {who}. The same single character shown three times: front view, "
            f"side view facing right, three-quarter view. Full body, standing neutral pose, plain light grey background. {CHAR_STYLE}",
            style="", negative=CHAR_NEGATIVE)
        # 2. A dialogue portrait (shown in the game as soon as it's promoted).
        add("character", f"characters/{cid}/portrait.png", "512x512",
            f"Close-up head and shoulders portrait of one person, {who}. Side profile facing right, dramatic neon rim light, dark plain background. {CHAR_STYLE}",
            style="", negative=CHAR_NEGATIVE + ", full body, legs, turnaround, reference sheet, multiple views, several figures", reference=ref)
        # 3. Rig parts: experimental; SDXL struggles to draw a lone body part cleanly.
        for part in PARTS:
            add("character", f"characters/{cid}/parts/{part.split(' (')[0].replace(' ', '_')}.png", "512x512",
                f"A single {part.split(' (')[0]} of {who}, cut-out puppet part only, side view, nothing else, "
                f"isolated on a plain pure white background. {CHAR_STYLE}",
                style="", negative=PROP_NEGATIVE + ", full body, whole person, face", reference=ref, transparent=True, experimental=True)
        for m in MOUTHS:
            add("character", f"characters/{cid}/mouths/{m}.png", "128x128", f"Mouth shape '{m}' for {c['name']}, side-on, transparent background, for lip sync.", deferred=True)
        for e in EYES:
            add("character", f"characters/{cid}/eyes/{e}.png", "128x128", f"Eye state '{e}' for {c['name']}, side-on, transparent background.", deferred=True)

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
