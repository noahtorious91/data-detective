"""Move reviewed art from cases/<case>/art-review/ into the game's art/ folder.

    npm run art:promote -- backgrounds/office            # everything whose path contains this
    npm run art:promote -- characters/juno/portrait.png
    npm run art:promote -- --all
    npm run art:promote -- --reject props/desk           # delete from review instead
"""

from __future__ import annotations

import argparse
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
            out = (art / rel).with_suffix(".webp")
            out.parent.mkdir(parents=True, exist_ok=True)
            Image.open(p).save(out, "WEBP", quality=88, method=6)
            (art / rel).unlink(missing_ok=True)
            p.unlink()
            print(f"promoted {rel} -> art/{out.relative_to(art)} ({out.stat().st_size // 1024} KB)")
    subprocess.run([sys.executable, str(ROOT / "tools" / "art" / "prompts.py"), args.case], check=False, capture_output=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
