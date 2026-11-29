"""Generate a case's art with a local ComfyUI server.

Reads cases/<case>/art/manifest.json (written by `npm run art`), sends each prompt to ComfyUI,
fits the image to the exact size the game expects, and saves it for review in
cases/<case>/art-review/ with a contact sheet (art-review/index.html). Promote what you like into
the game with `npm run art:promote`; anything in art/ is picked up automatically.

    npm run comfy                                   # start ComfyUI (another terminal)
    npm run art:generate -- --only office --limit 3
    npm run art:generate -- --only characters/juno/reference.png
    npm run art:generate -- --only characters/juno/parts --experimental
    npm run art:promote -- backgrounds/office       # move reviewed art into the game

Assets with a `reference` (character portraits and parts) are generated with that reference sheet
as an IP-Adapter style reference, so the character stays on model. Generate the sheet first.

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
import zlib
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
NEGATIVE = (
    "text, letters, words, watermark, logo, signature, frame, border, photo, photorealistic, 3d render, "
    "blurry, lowres, jpeg artifacts, deformed, extra limbs"
)


def snap(v: float) -> int:
    return max(512, int(round(v / 64)) * 64)


def sdxl_size(w: int, h: int, clamp: float = 2.5) -> tuple[int, int]:
    """About one megapixel at the target's aspect ratio (clamped to what SDXL handles well)."""
    aspect = max(1 / clamp, min(clamp, w / h))
    gh = (1024 * 1024 / aspect) ** 0.5
    return snap(gh * aspect), snap(gh)


def workflow(prompt: str, negative: str, width: int, height: int, seed: int, ckpt: str, fast: bool, steps: int, reference: str | None = None, ref_weight: float = 0.35, ref_end: float = 0.6) -> dict:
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
    if reference:
        # Style reference: the character's sheet steers the generation through IP-Adapter.
        base = wf["sample"]["inputs"]["model"]
        wf["ref_image"] = {"class_type": "LoadImage", "inputs": {"image": reference}}
        wf["ipa"] = {"class_type": "IPAdapterModelLoader", "inputs": {"ipadapter_file": "ip-adapter_sdxl_vit-h.safetensors"}}
        wf["clipv"] = {"class_type": "CLIPVisionLoader", "inputs": {"clip_name": "clip-vision_vit-h.safetensors"}}
        wf["styled"] = {
            "class_type": "IPAdapterAdvanced",
            "inputs": {
                "model": base, "ipadapter": ["ipa", 0], "image": ["ref_image", 0], "clip_vision": ["clipv", 0],
                "weight": ref_weight, "weight_type": "linear", "combine_embeds": "concat",
                "start_at": 0.0, "end_at": ref_end, "embeds_scaling": "V only",
            },
        }
        wf["sample"]["inputs"]["model"] = ["styled", 0]
    return wf


def upload(server: str, path: Path) -> str:
    """Upload a reference image to ComfyUI's input folder; returns the name LoadImage uses."""
    boundary = uuid.uuid4().hex
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{path.parent.name}-{path.name}\"\r\n"
        f"Content-Type: image/png\r\n\r\n"
    ).encode() + path.read_bytes() + f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(server + "/upload/image", data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())["name"]


def variants(review: Path, a: dict) -> list[Path]:
    """The review copies of an asset: name.png plus any name~2.png, name~3.png..."""
    base = review / a["path"].removeprefix("art/")
    return sorted(base.parent.glob(f"{base.stem}~*.png")) + ([base] if base.exists() else []) if base.parent.exists() else []


def write_review_sheet(review: Path, manifest: dict) -> Path:
    """A simple page showing everything waiting for review, grouped by kind."""
    rows = []
    for kind in ("background", "prop", "character"):
        items = [(a, f) for a in manifest["assets"] if a["kind"] == kind for f in variants(review, a)]
        if not items:
            continue
        rows.append(f"<h2>{kind}s ({len(items)})</h2><div class='grid'>")
        for a, f in items:
            rel = str(f.relative_to(review))
            rows.append(
                f"<figure><img src='{rel}?v={int(time.time())}' loading='lazy'><figcaption><b>{rel}</b> · {a['size']}"
                f"<br><code>npm run art:promote -- {rel}</code></figcaption></figure>"
            )
        rows.append("</div>")
    html = (
        "<!doctype html><meta charset='utf-8'><title>Art review</title><style>"
        "body{background:#0b1022;color:#d7e6ff;font:14px system-ui;margin:24px}h2{color:#22e4ff}"
        ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px}"
        "figure{margin:0;background:#121a36;border:1px solid #1f2b52;border-radius:10px;padding:10px}"
        "img{width:100%;height:240px;object-fit:contain;background:repeating-conic-gradient(#1a2140 0 25%,#232b4d 0 50%) 0 0/20px 20px;border-radius:6px}"
        "figcaption{margin-top:6px;font-size:12px;overflow-wrap:anywhere}code{color:#ffb347}</style>"
        "<h1>Art waiting for review</h1><p>Promote what you like with the command under each image.</p>" + "".join(rows)
    )
    out = review / "index.html"
    out.write_text(html)
    return out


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


def remove_backdrop(img: Image.Image, tolerance: int = 42, step: int = 9, drift: int = 110) -> Image.Image:
    """Make the plain backdrop transparent. Take its colour from the corners, then flood-fill
    from the edges: a pixel joins if it is close to that colour, or close to the neighbour the
    fill came from and not too far from the backdrop colour (so soft gradients and vignettes go
    too). The bold outlines around the object stop the fill."""
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    corners = [px[x, y] for x, y in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (0, h // 2), (w - 1, h // 2))]
    bg = tuple(sorted(c[i] for c in corners)[len(corners) // 2] for i in range(3))
    tol2, drift2 = tolerance * tolerance * 3, drift * drift * 3
    near = lambda c: (c[0] - bg[0]) ** 2 + (c[1] - bg[1]) ** 2 + (c[2] - bg[2]) ** 2
    seen = bytearray(w * h)
    stack = [(x, y, None) for x in range(w) for y in (0, h - 1)] + [(x, y, None) for y in range(h) for x in (0, w - 1)]
    while stack:
        x, y, came = stack.pop()
        i = y * w + x
        if seen[i]:
            continue
        r, g, b, _ = px[x, y]
        d = near((r, g, b))
        smooth = came is not None and max(abs(r - came[0]), abs(g - came[1]), abs(b - came[2])) <= step and d <= drift2
        if d > tol2 and not smooth:
            continue
        seen[i] = 1
        px[x, y] = (r, g, b, 0)
        c = (r, g, b)
        if x > 0:
            stack.append((x - 1, y, c))
        if x < w - 1:
            stack.append((x + 1, y, c))
        if y > 0:
            stack.append((x, y - 1, c))
        if y < h - 1:
            stack.append((x, y + 1, c))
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


def clean_figure(img, light=165, chroma=18, band=0.35, min_px=300):
    """Clear leftover backdrop the outlines shut in (between the legs, under the arms): pale,
    nearly colourless islands in the lower part of a cut-out figure."""
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    y0 = int(h * (1 - band))
    pale = lambda p: p[3] > 16 and min(p[:3]) >= light and max(p[:3]) - min(p[:3]) <= chroma
    seen = bytearray(w * h)
    for sy in range(y0, h):
        for sx in range(w):
            if seen[sy * w + sx] or not pale(px[sx, sy]):
                continue
            comp, stack = [], [(sx, sy)]
            seen[sy * w + sx] = 1
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and y0 <= ny < h and not seen[ny * w + nx] and pale(px[nx, ny]):
                        seen[ny * w + nx] = 1
                        stack.append((nx, ny))
            if len(comp) >= min_px:
                for x, y in comp:
                    r, g, b, _ = px[x, y]
                    px[x, y] = (r, g, b, 0)
    return img


def trim_to_height(img: Image.Image, height: int) -> Image.Image:
    """Crop a cut-out to its pixels and scale it to the given height."""
    img = img.crop(img.getchannel("A").point(lambda v: 255 if v > 16 else 0).getbbox() or (0, 0, *img.size))
    return img.resize((max(1, round(img.width * height / img.height)), height), Image.LANCZOS)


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
    ap.add_argument("--direct", action="store_true", help="save straight into art/ (skip the review folder)")
    ap.add_argument("--experimental", action="store_true", help="include experimental assets (character rig parts)")
    ap.add_argument("--ref-weight", type=float, help="how strongly a reference sheet steers the result (default 0.35, or the asset's own; too high copies the sheet)")
    ap.add_argument("--ref-end", type=float, help="stop applying the reference after this fraction of the steps (default 0.6, or the asset's own)")
    ap.add_argument("--variants", type=int, default=1, help="takes per asset, saved as name.png, name~2.png... (promote the one you like)")
    args = ap.parse_args()

    folder = ROOT / "cases" / args.case
    review = folder / "art-review"
    manifest = json.loads((folder / "art" / "manifest.json").read_text())
    dest = (lambda a: folder / a["path"]) if args.direct else (lambda a: review / a["path"].removeprefix("art/"))
    todo = [
        a for a in manifest["assets"]
        if "width" in a
        and not a.get("deferred")
        and (args.experimental or not a.get("experimental"))
        and (args.force or not ((folder / a["path"]).exists() or (folder / a["path"]).with_suffix(".webp").exists() or dest(a).exists()))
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

    uploaded: dict[str, str] = {}
    for n, a in enumerate(todo, 1):
        ref_name = None
        if a.get("reference"):
            rel = a["reference"]
            src = next((p for p in (folder / "art" / rel, (folder / "art" / rel).with_suffix(".webp"), review / rel) if p.exists()), None)
            if not src:
                print(f"[{n}/{len(todo)}] {a['path']}: skipped, generate its reference first ({rel})")
                continue
            if rel not in uploaded:
                uploaded[rel] = upload(args.server, src)
            ref_name = uploaded[rel]
        # Cut-outs render near their own shape, but never wider than 1.6:1: a wide canvas
        # invites a whole scene instead of one object.
        gw, gh = sdxl_size(a["width"], a["height"], 1.6) if a.get("transparent") else sdxl_size(a["width"], a["height"])
        for v in range(1, args.variants + 1):
            # A fixed --seed stays reproducible but still differs per image, so layers don't repeat.
            seed = (args.seed + zlib.crc32(a["path"].encode()) + 7919 * (v - 1)) % 2**31 if args.seed is not None else random.randint(0, 2**31)
            out = dest(a) if v == 1 else dest(a).with_name(f"{dest(a).stem}~{v}.png")
            print(f"[{n}/{len(todo)}] {out.name if v > 1 else a['path']}  ({gw}x{gh} -> {a['width']}x{a['height']}, seed {seed})", flush=True)
            t = time.time()
            img = run(args.server, workflow(a["prompt"], a.get("negative", NEGATIVE), gw, gh, seed, args.checkpoint, not args.quality, args.steps,
                                            ref_name, args.ref_weight if args.ref_weight is not None else a.get("ref_weight", 0.35), args.ref_end if args.ref_end is not None else a.get("ref_end", 0.6)))
            if a.get("trim"):
                # in-scene figures: cropped to the figure and scaled to the target height (the
                # game sizes them by height, so their width follows the pose)
                img = trim_to_height(clean_figure(drop_specks(remove_backdrop(img))), a["height"])
            elif a.get("transparent"):
                img = place_in_box(drop_specks(remove_backdrop(img)), a["width"], a["height"])
            else:
                img = fit(img, a["width"], a["height"])
            if a.get("cutouts"):
                img = cut_windows(img, a["cutouts"])
            out.parent.mkdir(parents=True, exist_ok=True)
            img.save(out)
            print(f"      saved {out.relative_to(ROOT)} in {time.time() - t:.0f}s", flush=True)
            if not args.direct:
                write_review_sheet(review, manifest)
    if not args.direct and review.exists():
        print(f"Review: open {write_review_sheet(review, manifest).relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
