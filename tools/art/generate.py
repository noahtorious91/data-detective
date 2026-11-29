"""Generate a case's art with a local ComfyUI server and drop it into the game.

Reads cases/<case>/art/manifest.json (written by `npm run art`), sends each prompt to ComfyUI,
then fits the image to the exact size the game expects and saves it at its path. The game picks
up anything in art/ automatically (refresh the page).

    npm run comfy                      # start ComfyUI (another terminal)
    npm run art:generate -- --only office --limit 3
    npm run art:generate -- --only props/desk --force --seed 7

Props come out on a plain white backdrop, which is removed so they're transparent. Interior back
walls get their window holes cut so the skyline layer shows through.
"""

from __future__ import annotations

import argparse
import io
import json
import random
import sys
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
NEGATIVE = (
    "text, letters, words, watermark, logo, signature, frame, border, photo, photorealistic, 3d render, "
    "blurry, lowres, jpeg artifacts, deformed, extra limbs"
)


def snap(v: float) -> int:
    return max(512, int(round(v / 64)) * 64)


def sdxl_size(w: int, h: int) -> tuple[int, int]:
    """About one megapixel at the target's aspect ratio (clamped to what SDXL handles well)."""
    aspect = max(1 / 2.5, min(2.5, w / h))
    gh = (1024 * 1024 / aspect) ** 0.5
    return snap(gh * aspect), snap(gh)


def workflow(prompt: str, negative: str, width: int, height: int, seed: int, ckpt: str, fast: bool, steps: int) -> dict:
    wf = {
        "ckpt": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "pos": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["model", 1]}},
        "neg": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["model", 1]}},
        "latent": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "sample": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["model", 0], "positive": ["pos", 0], "negative": ["neg", 0], "latent_image": ["latent", 0],
                "seed": seed, "steps": 8 if fast else steps, "cfg": 5.0 if fast else 6.5,
                "sampler_name": "euler" if fast else "dpmpp_2m", "scheduler": "sgm_uniform" if fast else "karras", "denoise": 1.0,
            },
        },
        "decode": {"class_type": "VAEDecode", "inputs": {"samples": ["sample", 0], "vae": ["ckpt", 2]}},
        "save": {"class_type": "SaveImage", "inputs": {"images": ["decode", 0], "filename_prefix": "data-detective"}},
    }
    if fast:
        # Hyper-SD: about 4x faster at 8 steps, a little less detail. Use --quality for finals.
        wf["model"] = {"class_type": "LoraLoader", "inputs": {"model": ["ckpt", 0], "clip": ["ckpt", 1], "lora_name": "Hyper-SDXL-8steps-CFG-lora.safetensors", "strength_model": 1.0, "strength_clip": 1.0}}
    else:
        wf["model"] = {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}}
        wf["pos"]["inputs"]["clip"] = ["ckpt", 1]
        wf["neg"]["inputs"]["clip"] = ["ckpt", 1]
        wf["sample"]["inputs"]["model"] = ["ckpt", 0]
        del wf["model"]
    return wf


def call(server: str, path: str, data: dict | None = None):
    req = urllib.request.Request(server + path, data=json.dumps(data).encode() if data else None, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def run(server: str, wf: dict) -> Image.Image:
    pid = json.loads(call(server, "/prompt", {"prompt": wf, "client_id": str(uuid.uuid4())}))["prompt_id"]
    for _ in range(1800):
        time.sleep(1)
        hist = json.loads(call(server, f"/history/{pid}"))
        if pid in hist:
            entry = hist[pid]
            if entry.get("status", {}).get("status_str") == "error":
                raise RuntimeError(json.dumps(entry["status"].get("messages", []))[:500])
            for out in entry.get("outputs", {}).values():
                for img in out.get("images", []):
                    q = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img["subfolder"], "type": img["type"]})
                    return Image.open(io.BytesIO(call(server, f"/view?{q}"))).convert("RGBA")
    raise TimeoutError("ComfyUI took longer than 30 minutes")


def fit(img: Image.Image, w: int, h: int) -> Image.Image:
    """Scale to cover w x h, then centre-crop."""
    scale = max(w / img.width, h / img.height)
    img = img.resize((max(w, round(img.width * scale)), max(h, round(img.height * scale))), Image.LANCZOS)
    left = (img.width - w) // 2
    top = (img.height - h) // 2
    return img.crop((left, top, left + w, top + h))


def remove_backdrop(img: Image.Image, tolerance: int = 42) -> Image.Image:
    """Make the plain backdrop transparent: take its colour from the corners, then flood-fill
    from the edges through every pixel close to that colour (white, grey or tinted alike)."""
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    corners = [px[x, y] for x, y in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (0, h // 2), (w - 1, h // 2))]
    bg = tuple(sorted(c[i] for c in corners)[len(corners) // 2] for i in range(3))
    tol2 = tolerance * tolerance * 3
    seen = bytearray(w * h)
    stack = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    while stack:
        x, y = stack.pop()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        r, g, b, _ = px[x, y]
        if (r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2 > tol2:
            continue
        px[x, y] = (r, g, b, 0)
        if x > 0:
            stack.append((x - 1, y))
        if x < w - 1:
            stack.append((x + 1, y))
        if y > 0:
            stack.append((x, y - 1))
        if y < h - 1:
            stack.append((x, y + 1))
    return img


def drop_specks(img: Image.Image, keep: float = 0.02) -> Image.Image:
    """Remove small islands of opaque pixels (leftover noise), keeping any piece at least
    `keep` of the size of the largest one (so separate legs or handles survive)."""
    w, h = img.size
    alpha = img.getchannel("A").load()
    label = [0] * (w * h)
    sizes = [0]
    for y0 in range(h):
        for x0 in range(w):
            if alpha[x0, y0] <= 16 or label[y0 * w + x0]:
                continue
            n = len(sizes)
            sizes.append(0)
            stack = [(x0, y0)]
            label[y0 * w + x0] = n
            while stack:
                x, y = stack.pop()
                sizes[n] += 1
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and alpha[nx, ny] > 16 and not label[ny * w + nx]:
                        label[ny * w + nx] = n
                        stack.append((nx, ny))
    if len(sizes) <= 2:
        return img
    floor = max(sizes) * keep
    px = img.load()
    for i, n in enumerate(label):
        if n and sizes[n] < floor:
            x, y = i % w, i // w
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, 0)
    return img


def place_in_box(img: Image.Image, w: int, h: int) -> Image.Image:
    """Trim a cut-out prop to its pixels, then fit it inside w x h, standing on the bottom edge."""
    box = img.getchannel("A").point(lambda a: 255 if a > 16 else 0).getbbox()
    if box:
        img = img.crop(box)
    scale = min(w / img.width, h / img.height)
    img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(img, ((w - img.width) // 2, h - img.height), img)
    return out


def cut_windows(img: Image.Image, cutouts: list[list[int]]) -> Image.Image:
    mask = Image.new("L", img.size, 255)
    d = ImageDraw.Draw(mask)
    for x, y, w, h in cutouts:
        d.rectangle([x, y, x + w, y + h], fill=0)
    img.putalpha(Image.composite(img.getchannel("A"), mask, mask))
    return img


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--case", default="case-01-the-last-stop")
    ap.add_argument("--only", action="append", default=[], help="only assets whose path contains this (repeatable)")
    ap.add_argument("--kind", choices=["background", "prop", "character"], help="only this kind of asset")
    ap.add_argument("--limit", type=int, default=0, help="stop after this many images")
    ap.add_argument("--force", action="store_true", help="regenerate assets that already exist")
    ap.add_argument("--seed", type=int, help="fixed seed (default: random per image)")
    ap.add_argument("--quality", action="store_true", help="full 28-step sampling instead of the fast 8-step LoRA")
    ap.add_argument("--steps", type=int, default=28)
    ap.add_argument("--checkpoint", default="sd_xl_base_1.0.safetensors")
    ap.add_argument("--server", default="http://127.0.0.1:8188")
    ap.add_argument("--dry-run", action="store_true", help="list what would be generated")
    args = ap.parse_args()

    folder = ROOT / "cases" / args.case
    manifest = json.loads((folder / "art" / "manifest.json").read_text())
    todo = [
        a for a in manifest["assets"]
        if "width" in a
        and (args.force or not (folder / a["path"]).exists())
        and (not args.kind or a["kind"] == args.kind)
        and (not args.only or any(o in a["path"] for o in args.only))
    ]
    if args.limit:
        todo = todo[: args.limit]
    if not todo:
        print("Nothing to generate (use --force to redo existing art).")
        return 0
    if args.dry_run:
        for a in todo:
            print(f"{a['path']}  {a['width']}x{a['height']}")
        return 0
    try:
        call(args.server, "/system_stats")
    except Exception:
        print(f"Can't reach ComfyUI at {args.server}. Start it with `npm run comfy`.")
        return 1

    for n, a in enumerate(todo, 1):
        # Props render square and are trimmed and fitted afterwards; a wide canvas invites a whole scene.
        gw, gh = (1024, 1024) if a.get("transparent") else sdxl_size(a["width"], a["height"])
        seed = args.seed if args.seed is not None else random.randint(0, 2**31)
        print(f"[{n}/{len(todo)}] {a['path']}  ({gw}x{gh} -> {a['width']}x{a['height']}, seed {seed})", flush=True)
        t = time.time()
        img = run(args.server, workflow(a["prompt"], a.get("negative", NEGATIVE), gw, gh, seed, args.checkpoint, not args.quality, args.steps))
        if a.get("transparent"):
            img = place_in_box(drop_specks(remove_backdrop(img)), a["width"], a["height"])
        else:
            img = fit(img, a["width"], a["height"])
        if a.get("cutouts"):
            img = cut_windows(img, a["cutouts"])
        out = folder / a["path"]
        out.parent.mkdir(parents=True, exist_ok=True)
        img.save(out)
        print(f"      saved {out.relative_to(ROOT)} in {time.time() - t:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
