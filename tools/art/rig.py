"""Joint positions for a character's in-scene figure (art/characters/<id>/scene.webp), saved as
art/characters/<id>/rig.yaml for the mesh rig in src/scene/figure.ts.

A first guess comes from the silhouette: the feet are the two clumps of pixels along the bottom,
the hips, knees and neck sit at a person's usual proportions. Check the guess on the overlay it
draws and correct the numbers in rig.yaml by hand (they are pixels on scene.webp).

    .venv/bin/python tools/art/rig.py                 # guess every figure that has no rig yet
    .venv/bin/python tools/art/rig.py juno --force    # guess again
    .venv/bin/python tools/art/rig.py --overlay out/  # draw every rig over its figure
    .venv/bin/python tools/art/rig.py --clean-ground  # clear painted ground shadows (needs a rig)

The image generator often paints a ground shadow or a stray line under the feet. Once the legs
move, those would travel with them, so --clean-ground clears the strip along the bottom except
around each foot, and thin streaks (a line on the ground) even there.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import yaml
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]


def guess(img: Image.Image) -> dict:
    w, h = img.size
    a = img.getchannel("A").load()
    # feet: opaque runs along a row just above the bottom
    y = int(h * 0.97)
    runs, start = [], None
    for x in range(w):
        on = a[x, y] > 64
        if on and start is None:
            start = x
        if not on and start is not None:
            runs.append((start, x))
            start = None
    if start is not None:
        runs.append((start, w))
    runs = sorted((r for r in runs if r[1] - r[0] > w * 0.03), key=lambda r: r[1] - r[0], reverse=True)[:2]
    feet = sorted((r[0] + r[1]) // 2 for r in runs) or [w // 2]
    if len(feet) == 1:
        feet = [feet[0] - int(w * 0.06), feet[0] + int(w * 0.06)]
    # the body's centre line at hip height
    hy = int(h * 0.52)
    xs = [x for x in range(w) if a[x, hy] > 64]
    hx = (min(xs) + max(xs)) // 2 if xs else w // 2
    ny = int(h * 0.17)
    xs = [x for x in range(w) if a[x, ny] > 64]
    nx = (min(xs) + max(xs)) // 2 if xs else hx
    return {
        "kind": "biped",
        "neck": [nx, ny],
        "hip": [hx, hy],
        "knee": int(h * 0.75),
        "feet": feet,
        "arms": [
            {"shoulder": [nx + int(w * 0.04), int(h * 0.22)], "hand": [nx + int(w * 0.07), int(h * 0.5)], "width": int(w * 0.14)},
        ],
    }


def clean_ground(img: Image.Image, rig: dict, band: float = 0.08) -> Image.Image:
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    top = int(h * (1 - band))
    keep = [(f - w * 0.16, f + w * 0.18) for f in rig["feet"]]  # boots point forward (+x)
    for x in range(w):
        near_foot = any(a <= x <= b for a, b in keep)
        y = top
        while y < h:
            if px[x, y][3] <= 24:
                y += 1
                continue
            start = y
            while y < h and px[x, y][3] > 24:
                y += 1
            # a run that starts above the strip belongs to a boot; one inside it may be ground
            thin = start > top and y - start <= 10
            if not near_foot or thin:
                for yy in range(max(start, top), y):
                    r, g, b, _ = px[x, yy]
                    px[x, yy] = (r, g, b, 0)
    return img


def overlay(img: Image.Image, rig: dict) -> Image.Image:
    out = Image.new("RGBA", img.size, (205, 208, 218, 255))
    out.alpha_composite(img)
    d = ImageDraw.Draw(out)
    dot = lambda p, c: d.ellipse([p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9], fill=c, outline="black", width=2)
    if rig.get("kind") != "biped":
        return out
    hip, neck = rig["hip"], rig["neck"]
    d.line([tuple(hip), tuple(neck)], fill="yellow", width=4)
    for i, fx in enumerate(rig["feet"]):
        knee = (hip[0] + (fx - hip[0]) * 0.55, rig["knee"])
        col = "cyan" if i else "magenta"
        d.line([tuple(hip), knee, (fx, img.height - 4)], fill=col, width=4)
        dot(knee, col)
    for arm in rig.get("arms", []):
        d.line([tuple(arm["shoulder"]), tuple(arm["hand"])], fill="lime", width=arm["width"] // 6)
        dot(arm["shoulder"], "lime")
    dot(hip, "yellow")
    dot(neck, "orange")
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--case", default="case-01-the-last-stop")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--overlay", metavar="DIR", help="draw each rig over its figure into DIR")
    ap.add_argument("--clean-ground", action="store_true", help="clear painted ground shadows from the figures")
    args = ap.parse_args()
    chars = ROOT / "cases" / args.case / "art" / "characters"
    for fig in sorted(chars.glob("*/scene.webp")):
        cid = fig.parent.name
        if args.ids and cid not in args.ids:
            continue
        img = Image.open(fig).convert("RGBA")
        path = fig.with_name("rig.yaml")
        if args.clean_ground:
            rig = yaml.safe_load(path.read_text()) if path.exists() else None
            if rig and rig.get("kind") == "biped":
                clean_ground(img, rig).save(fig, "WEBP", quality=88, method=6)
                print(f"cleaned {cid}")
            continue
        if args.overlay:
            rig = yaml.safe_load(path.read_text()) if path.exists() else guess(img)
            Path(args.overlay).mkdir(parents=True, exist_ok=True)
            overlay(img, rig).save(Path(args.overlay) / f"{cid}.png")
            continue
        if path.exists() and not args.force:
            continue
        rig = guess(img)
        path.write_text(f"# Joints on scene.webp in pixels ({img.width}x{img.height}), for src/scene/figure.ts. Made by tools/art/rig.py.\n" + yaml.safe_dump(rig, default_flow_style=None, sort_keys=False))
        print(f"guessed {cid}: {rig}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
