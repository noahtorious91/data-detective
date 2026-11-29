"""Re-render promoted prop art at a higher resolution, keeping its design.

Promoted props were saved at the size of the box they were first drawn in, often with empty
margins, so drawn at their real size they'd be blurry. This upscales each one onto white, runs
it back through SDXL as image-to-image at a low denoise (the same prompt, so the object stays the
same but gains crisp detail), cuts the backdrop out again and saves it for review at twice the
tallest size the prop catalog allows.

    npm run comfy                                     # another terminal
    .venv/bin/python tools/art/refine.py              # every prop in art/props
    .venv/bin/python tools/art/refine.py desk stools --denoise 0.35
    npm run art:promote -- props/desk.png             # then review and promote as usual
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

import yaml
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from generate import call, clean_figure, drop_specks, remove_backdrop, run, sdxl_size, upload, write_review_sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
# Open frames that trap backdrop between legs, rungs or wires.
HOLEY = ("stools", "desk", "lanterns", "bench", "bikes", "coat_rack", "pallet", "ceiling_fan", "radiator", "turnstiles", "terminal", "barrels", "cones", "rope_coil")


def refine_workflow(image: str, prompt: str, negative: str, seed: int, ckpt: str, denoise: float, steps: int) -> dict:
    return {
        "ckpt": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "pos": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["ckpt", 1]}},
        "neg": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["ckpt", 1]}},
        "load": {"class_type": "LoadImage", "inputs": {"image": image}},
        "encode": {"class_type": "VAEEncode", "inputs": {"pixels": ["load", 0], "vae": ["ckpt", 2]}},
        "sample": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["ckpt", 0], "positive": ["pos", 0], "negative": ["neg", 0], "latent_image": ["encode", 0],
                "seed": seed, "steps": steps, "cfg": 6.0, "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": denoise,
            },
        },
        "decode": {"class_type": "VAEDecode", "inputs": {"samples": ["sample", 0], "vae": ["ckpt", 2]}},
        "save": {"class_type": "SaveImage", "inputs": {"images": ["decode", 0], "filename_prefix": "data-detective-refine"}},
    }


def on_white(img: Image.Image, w: int, h: int, margin: float = 0.08) -> Image.Image:
    """The cut-out scaled to fit w x h (with a margin), centred on white."""
    img = img.convert("RGBA")
    s = min(w * (1 - 2 * margin) / img.width, h * (1 - 2 * margin) / img.height)
    big = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    out = Image.new("RGBA", (w, h), (255, 255, 255, 255))
    out.alpha_composite(big, ((w - big.width) // 2, (h - big.height) // 2))
    return out.convert("RGB")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("props", nargs="*", help="prop names (default: every promoted prop)")
    ap.add_argument("--case", default="case-01-the-last-stop")
    ap.add_argument("--server", default="http://127.0.0.1:8188")
    ap.add_argument("--checkpoint", default="sd_xl_base_1.0.safetensors")
    ap.add_argument("--denoise", type=float, default=0.4)
    ap.add_argument("--steps", type=int, default=28)
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--clear-holes", nargs="*", default=list(HOLEY), metavar="PROP",
                    help="props whose enclosed pale backdrop is cleared (not for white objects)")
    args = ap.parse_args()

    folder = ROOT / "cases" / args.case
    art, review = folder / "art", folder / "art-review"
    manifest = json.loads((art / "manifest.json").read_text())
    by_name = {Path(a["path"]).stem: a for a in manifest["assets"] if a["kind"] == "prop"}
    catalog = yaml.safe_load((ROOT / "cases" / "_world" / "props.yaml").read_text())["props"]
    names = args.props or sorted(p.stem for p in (art / "props").glob("*.webp"))
    try:
        call(args.server, "/system_stats")
    except OSError:
        print(f"Can't reach ComfyUI at {args.server}. Start it with `npm run comfy`.")
        return 1
    with tempfile.TemporaryDirectory() as tmp:
        for i, name in enumerate(names):
            src = art / "props" / f"{name}.webp"
            a = by_name.get(name)
            if not src.exists() or not a:
                print(f"skipped {name}: no promoted art or no prompt")
                continue
            img = Image.open(src)
            gw, gh = sdxl_size(img.width, img.height, clamp=2.5)
            staged = Path(tmp) / f"{name}.png"
            on_white(img, gw, gh).save(staged)
            out = run(args.server, refine_workflow(upload(args.server, staged), a["prompt"], a["negative"], args.seed + i, args.checkpoint, args.denoise, args.steps))
            out = drop_specks(remove_backdrop(out))
            if name in args.clear_holes:
                out = clean_figure(out, light=195, chroma=24, band=1.0, min_px=40)
            box = out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
            if box:
                out = out.crop(box)
            height = 2 * catalog.get(name, {}).get("h", [0, out.height])[1]
            if out.height > height:
                out = out.resize((max(1, round(out.width * height / out.height)), height), Image.LANCZOS)
            dest = review / "props" / f"{name}.png"
            dest.parent.mkdir(parents=True, exist_ok=True)
            out.save(dest)
            print(f"saved props/{name}.png {out.width}x{out.height}", flush=True)
    write_review_sheet(review, manifest)
    return 0


if __name__ == "__main__":
    sys.exit(main())
