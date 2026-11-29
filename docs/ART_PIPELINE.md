# Art pipeline

> Status: work in progress. The game ships with procedural placeholder art drawn in code. This
> pipeline lets AI-generated art replace it piece by piece, with no code changes.

## Local setup (Mac)

Everything runs on your own machine; nothing here costs money.

| Piece | Where | Notes |
| --- | --- | --- |
| Krita | `/Applications/krita.app` | `brew install --cask krita` |
| Krita AI Diffusion plugin | `~/Library/Application Support/krita/pykrita/` | from its GitHub releases; enable it in Krita's Python plugin settings |
| ComfyUI | `~/ComfyUI` (own Python 3.12 venv in `.venv`) | `git clone https://github.com/comfyanonymous/ComfyUI ~/ComfyUI` |
| SDXL base model | `~/ComfyUI/models/checkpoints/sd_xl_base_1.0.safetensors` | licence allows commercial use |
| Plugin extras | `~/ComfyUI/custom_nodes/`, `~/ComfyUI/models/` | the plugin's `scripts/download_models.py --sdxl --backend mps` |

**macOS 14 (Sonoma):** use PyTorch **2.14.1**. ComfyUI's docs suggest the nightly build, and the
newest stable release (2.15) also needs macOS 15's Metal: both crash on Sonoma ("language version
3.2 is incompatible with this OS", "arrayViewWithShape:strides: unrecognized selector").

```bash
npm run comfy                                   # start ComfyUI on 127.0.0.1:8188
npm run art:generate -- --only office --limit 3 # generate into cases/<case>/art/
npm run art:generate -- --only props/desk --force --seed 7
npm run art:generate -- --dry-run               # list what's missing
```

In Krita, open the AI Image Generation docker, choose **Custom server**, keep the default
`127.0.0.1:8188` and connect: Krita then paints with the same ComfyUI, which is the way to touch
up or paint over generated art.

`generate.py` renders each prompt at an SDXL-friendly size with the target's aspect ratio (props
square), fits it to the exact size the game expects, cuts props out of their plain backdrop,
removes leftover specks and cuts window holes into interior walls. `--quality` uses full 28-step
sampling instead of the fast 8-step Hyper-SD LoRA.

### The workflow

1. `npm run art:generate -- --only <filter>` renders into `cases/<case>/art-review/` (not in git)
   and updates `art-review/index.html`, a contact sheet to judge the batch.
2. `npm run art:promote -- <filter>` moves the keepers into `art/` as WebP (about a tenth of the
   PNG size); `--reject` deletes from review. Only promoted art reaches the game.
3. Characters: generate the **reference sheet** first; portraits (and experimental parts) then use
   it as an IP-Adapter style reference (`--ref-weight 0.35 --ref-end 0.6` by default; higher
   copies the whole sheet). Reference sheets are kept in `art/` but left out of the web build.

A fixed `--seed` is offset per image, so a batch is reproducible without every layer repeating.

**Status (first batch):**

| Asset | Result |
| --- | --- |
| Far skyline layers | ✅ in the game for every interior and Dockside |
| Dialogue portraits | ✅ Juno, Mags, Tully, Wren. Dex and P-7 came out full-body; retry |
| Reference sheets | ✅ Juno, Mags, Tully, Wren, Dex. P-7 keeps coming out as a humanoid mech |
| Interior back walls | ❌ drawn in one-point perspective and full of furniture; paint these in Krita |
| Dockside mid layer | ❌ opaque sky hides the far layer; needs a transparent sky |
| Props | ❌ recognisable but not side-on or consistent; procedural props stay for now |
| Rig parts | ❌ SDXL redraws the whole character; cut parts from a side view in Krita instead |

Earlier note: far skyline layers come out well. Props are recognisable but not yet consistent with
each other or truly side-on; a style LoRA or a Krita touch-up pass is the next step before they
beat the procedural props.

## How it works

1. `npm run art` reads the art bible (master style prompt, cast signature details in
   `cases/_world/cast.yaml`) and each scene's `template`, `art_brief`, props and decor, then writes
   `cases/<case>/art/PROMPTS.md` and `manifest.json`: every asset's prompt, size and save path.
2. Generate an image from a prompt and save it at its path.
3. The game picks it up automatically (`import.meta.glob` over `cases/*/art/`). When an image exists
   it replaces the procedural drawing; when it doesn't, the placeholder stays.

| Asset | Path | Wired in |
| --- | --- | --- |
| Background layer | `art/backgrounds/<scene>/<far|mid|back|fore>.png` | ✅ replaces that parallax layer |
| Prop | `art/props/<prop>.png` | ✅ replaces the prop, stretched to its hotspot or decor box |
| Character reference sheet | `art/characters/<id>/reference.png` | used for consistency checks |
| Character parts, mouths, eyes | `art/characters/<id>/parts|mouths|eyes/*.png` | ⏳ needs per-part pivot data (see below) |

## Scene templates

Every scene declares one of four templates, which decides its layers:

| Template | Layers | Used by |
| --- | --- | --- |
| `street` | far skyline, mid buildings, street, foreground lamp posts | (Case 2+) |
| `interior` | skyline seen through window cut-outs, room wall and floor | office, depot, lockers, noodle bar |
| `station` | tiled wall, columns, signage, tunnel, platform | transit station |
| `waterfront` | far skyline, cranes, water and pier, foreground bollards | Dockside warehouse |

An interior's `back` layer must leave **transparent holes where its windows are**, so the
skyline layer shows through.

## Characters

Rigs (`src/scene/rig.ts`) are data: parts with joints, draw order and keyframed rotations, plus
eye parts that blink and a mouth that swaps between six shapes. The placeholder draws each part
with shapes. To swap in generated parts:

1. Generate the reference sheet first and fix it before any parts.
2. Generate each part on a transparent background, side-on, limbs slightly apart.
3. Record each part's pivot (the joint, in image pixels) in `art/characters/<id>/rig.json`.
   Wiring rig.json into `Puppet` is the next step for this pipeline.

## Consistency checklist

Before accepting any asset, compare it to the reference sheet:

- signature details present (from `cast.yaml`)
- palette within range: deep navy and charcoal shadows, neon magenta, cyan and amber accents,
  muted desaturated skin and clothing
- outline weight matches: medium dark outlines on characters, thin or none on backgrounds
- no stray text in the image
