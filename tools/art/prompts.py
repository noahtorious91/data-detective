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
    "Isolated object on a pure white background, cut-out, centred, the whole object visible, seen straight from the side. "
    "Clean cel-shaded 2D illustration, bold dark outlines, flat colours, muted desaturated palette with a small neon accent, cyberpunk noir."
)
# What each prop is, in words SDXL reads correctly (a bare name like "panel" or "screens" is ambiguous).
PROP_DESC = {
    "ac_unit": "wall-mounted air conditioner outdoor unit, a metal box with a round fan grille",
    "barrels": "a row of three upright steel oil drums",
    "bench": "a long low wooden park bench with metal legs",
    "bikes": "two courier bicycles parked side by side, seen exactly from the side",
    "bulletin": "a wall notice board with pinned paper notices",
    "camera": "a wall-mounted security CCTV camera on a bracket, seen from the side",
    "ceiling_fan": "a ceiling fan with two wooden blades hanging on a short rod",
    "coat_rack": "a tall wooden coat stand with a coat hanging on it",
    "cones": "two orange traffic cones standing side by side, each with a white reflective band",
    "corkboard": "a cork pinboard covered in photos, notes and red string",
    "counter": "a long wooden bar counter with a plain wooden front panel and a dark countertop, nothing on it, seen exactly from the front",
    "crates": "three wooden shipping crates stacked two on the bottom and one on top, seen exactly from the front",
    "cubbies": "a wall-mounted wooden pigeonhole mail rack with letters and parcels in the slots",
    "desk": "a plain wooden writing desk with a row of drawers, nothing on top, seen exactly from the front",
    "extinguisher": "a red fire extinguisher",
    "filing_cabinet": "a tall grey metal filing cabinet with four drawers",
    "floodlight": "a wall-mounted floodlight lamp on a bracket, seen from the side",
    "fridge": "a tall white refrigerator with magnets on the door",
    "kiosk": "a free-standing ticket machine kiosk with a glowing screen and keypad",
    "lanterns": "a string of five round paper lanterns, red and orange, hanging from a wire",
    "lifebuoy": "a round red and white lifebuoy ring",
    "locker": "a single tall grey metal locker with vents and a handle",
    "lockers": "a row of four tall grey metal lockers",
    "menu_board": "a blank black chalkboard menu in a wooden frame, empty, no writing",
    "pallet": "a wooden shipping pallet with a few boxes on it",
    "panel": "a wall-mounted electrical control panel with a small screen and coloured buttons",
    "parcels": "a pile of brown cardboard delivery parcels",
    "plant": "a potted plant with broad leaves in a ceramic pot",
    "poster": "a torn cyberpunk gig poster with bold shapes and no words",
    "radiator": "an old cast-iron radiator",
    "rope_coil": "a coil of thick mooring rope lying flat",
    "route_map": "a framed transit route map with coloured lines and station dots, no words",
    "screens": "a row of three wall-mounted monitors showing glowing data",
    "shutter": "a closed corrugated metal roller shutter door",
    "sign": "a blank empty rectangular sign board with a glowing neon edge, no letters",
    "stools": "a row of three tall red bar stools",
    "stove": "a commercial kitchen stove with two big steaming stock pots on top",
    "terminal": "a free-standing computer terminal on a stand, chunky retro monitor and keyboard",
    "trash_can": "a metal street trash can with a lid",
    "turnstiles": "a row of metro ticket turnstile gates",
    "vending_machine": "a glowing drinks vending machine full of cans",
    "wall_clock": "a round analogue wall clock",
    "warehouse_wall": "a plain blank corrugated metal warehouse wall with a flat roofline, no doors, no windows, no signs",
    "water_cooler": "an office water cooler with a blue bottle on top",
}
# Kept procedural: thin geometry that spans the scene, a frame the skyline art shows through (window),
# too wide and flat (counter: SDXL draws a whole bar every time), mostly text (menu_board, sign), or a
# building front other props hang on, which SDXL draws in perspective (warehouse_wall).
PROP_PROCEDURAL = {"pipes", "pole", "window", "counter", "menu_board", "sign", "warehouse_wall"}
PROP_NEGATIVE = (
    "sprite sheet, collection, set, variations, grid, multiple objects, duplicates, paper texture, watercolor, splatter, ink blots, "
    "background scenery, gradient background, grey background, vignette, scene, room, interior, wall, floor, shadow, "
    "isometric, three-quarter view, perspective, top-down, people, text, letters, watermark, photo, 3d render"
)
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
            f"{PROP_DESC.get(prop, 'a ' + prop.replace('_', ' ')).capitalize()}. {PROP_STYLE}",
            style="", negative=PROP_NEGATIVE, transparent=True, **({"deferred": True} if prop in PROP_PROCEDURAL else {}))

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
    # Background NPCs (the regular, the commuter) are characters too, though they never speak.
    for s in scenes:
        speakers |= {h["id"] for h in s.get("hotspots", []) if h.get("kind") == "npc"}
    for cid in sorted(x for x in speakers if x and x in cast and x != "narrator"):
        c = cast[cid]
        bot = "robot" in c.get("art_hint", "") or "bot" in " ".join(c.get("signature", []))
        sig = ", ".join(c.get("signature", []))
        who = f"{c['name']}: {sig}, accent colour {c['color']}" + (f". {c['art_hint']}" if c.get("art_hint") else "")
        ref = f"characters/{cid}/reference.png"
        # 1. The reference sheet comes first; everything else is generated with it as a style
        #    reference (IP-Adapter) so the character stays on model.
        if bot:
            # "Character turnaround" makes SDXL draw a humanoid mech; describe it as a machine.
            add("character", ref, "2048x1024",
                f"{c['art_hint']}. Product design sheet of this one small machine shown three times: front view, side view facing right, "
                f"three-quarter view, standing on its wheels, plain light grey background. Accent colour {c['color']}. {CHAR_STYLE}",
                style="", negative=CHAR_NEGATIVE + ", humanoid, android, mech, legs, arms with hands, person, human face, armor suit")
            add("character", f"characters/{cid}/portrait.png", "512x512",
                f"Close-up of the screen face of {c['art_hint'].lower()}, the screen fills the frame, neon rim light, dark plain background. {CHAR_STYLE}",
                style="", negative=CHAR_NEGATIVE + ", humanoid, android, mech, person, human face, full body, wheels", reference=ref, ref_weight=0.15, ref_end=0.35)
        else:
            add("character", ref, "2048x1024",
                f"Character turnaround reference sheet of {who}. The same single character shown three times: front view, "
                f"side view facing right, three-quarter view. Full body, standing neutral pose, plain light grey background. {CHAR_STYLE}",
                style="", negative=CHAR_NEGATIVE)
            # 2. A dialogue portrait (shown in the game as soon as it's promoted). The full-body sheet
            #    pulls towards full-body shots, so the reference stays light (0.3 still gave full bodies).
            add("character", f"characters/{cid}/portrait.png", "512x512",
                f"Bust portrait, head and shoulders only, the face fills the frame: {who}. Side profile facing right, dramatic neon rim light, dark plain background. {CHAR_STYLE}",
                style="", negative=CHAR_NEGATIVE + ", full body, legs, feet, standing, turnaround, reference sheet, multiple views, several figures", reference=ref, ref_weight=0.15, ref_end=0.35)
        # 3. The in-scene figure: one full-body side view, cut out. The game uses it in place of
        #    the drawn rig once promoted (it breathes, bobs and talks, but has no moving limbs).
        add("character", f"characters/{cid}/scene.png", "600x600" if bot else "400x1000",
            (f"{c['art_hint']}, side view facing right, on its wheels" if bot else f"Full body side view of one person standing, facing right, arms relaxed: {who}")
            + f". Single figure isolated on a pure white background, the whole figure visible from head to feet, no floor, no shadow. "
            "Clean cel-shaded 2D illustration, bold dark outlines, flat colours, muted desaturated palette so the neon accent pops, cyberpunk noir.",
            style="", negative=CHAR_NEGATIVE + ", turnaround, reference sheet, multiple views, front view, background, floor, scenery", reference=ref, transparent=True, trim=True)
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
