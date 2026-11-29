"""Move reviewed art from cases/<case>/art-review/ into the game's art/ folder.

    npm run art:promote -- backgrounds/office            # everything whose path contains this
    npm run art:promote -- characters/juno/portrait.png
    npm run art:promote -- props/desk~2.png              # a variant: saved as props/desk.webp
    npm run art:promote -- --flip characters/juno/scene~2.png  # mirror it (figures must face right)
    npm run art:promote -- --clear-holes props/desk.png    # clear backdrop trapped inside (a desk's knee hole)
    npm run art:promote -- --all
    npm run art:promote -- --reject props/desk           # delete from review instead
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("filters", nargs="*", help="promote files whose path contains any of these")
    ap.add_argument("--case", default="case-01-the-last-stop")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--flip", action="store_true", help="mirror left to right (scene figures must face right)")
    ap.add_argument("--clear-holes", action="store_true", help="make pale backdrop shut inside the object transparent (not for white objects)")
    ap.add_argument("--reject", action="store_true", help="delete the matching files from review instead")
    args = ap.parse_args()
    if not args.filters and not args.all:
        ap.error("name what to promote, or pass --all")
    review = ROOT / "cases" / args.case / "art-review"
    art = ROOT / "cases" / args.case / "art"
    files = [p for p in review.rglob("*.png") if args.all or any(f in str(p.relative_to(review)) for f in args.filters)]
    if not files:
        print("Nothing matched in art-review/.")
        return 1
    for p in files:
        rel = p.relative_to(review)
        if args.reject:
            p.unlink()
            print(f"rejected {rel}")
        else:
            # Ship as WebP: transparency kept, a fraction of the PNG's size.
            if not p.exists():
                continue  # a sibling variant of something promoted in this run
            # A variant (name~2.png) replaces the asset itself; its siblings are discarded.
            name = re.sub(r"~\d+$", "", p.stem)
            out = (art / rel).with_name(name + ".webp")
            out.parent.mkdir(parents=True, exist_ok=True)
            img = Image.open(p)
            if args.clear_holes:
                sys.path.insert(0, str(Path(__file__).parent))
                from generate import clean_figure  # noqa: E402
                img = clean_figure(img, light=195, chroma=24, band=1.0, min_px=40)
            if args.flip:
                img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if rel.parts[0] == "props" and img.mode == "RGBA":
                # the game fits a prop's own shape to its box, so empty margins would shrink it
                box = img.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
                if box:
                    img = img.crop(box)
            img.save(out, "WEBP", quality=88, method=6)
            (art / rel).with_name(name + ".png").unlink(missing_ok=True)
            for sib in [p.with_name(name + ".png"), *p.parent.glob(f"{name}~*.png")]:
                sib.unlink(missing_ok=True)
            print(f"promoted {rel} -> art/{out.relative_to(art)} ({out.stat().st_size // 1024} KB)")
    if not args.reject:
        sys.path.insert(0, str(Path(__file__).parent))
        from generate import write_review_sheet  # noqa: E402
        import json
        write_review_sheet(review, json.loads((art / "manifest.json").read_text()))
    subprocess.run([sys.executable, str(ROOT / "tools" / "art" / "prompts.py"), args.case], check=False, capture_output=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
