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

4. `--variants N` renders N takes per asset (`desk.png`, `desk~2.png`...). Promote the one you
   want by its file name (`npm run art:promote -- props/desk~2.png`); it's saved as `desk.webp`
   and the other takes are discarded.

A fixed `--seed` is offset per image, so a batch is reproducible without every layer repeating.

**Props** use their own recipe (`PROP_DESC` and `PROP_STYLE` in `tools/art/prompts.py`): a plain
description of the object first, then "isolated object on a pure white background, cut-out,
seen straight from the side, clean cel-shaded 2D illustration, bold dark outlines". Words like
"game asset" or "sprite" make SDXL draw a sheet of variations, and "painterly" brings in paper
texture that the cut-out can't remove. Use `--quality` for props: the 8-step fast mode
ignores "plain background" far more often. The backdrop is removed by a flood fill from the
edges that follows soft gradients and stops at the bold outlines. Text that matters in the
story (sign names, the HALCYON stencil, the menu, locker numbers) is drawn by the game over the
art (`propText` in `src/scene/props.ts`). Pipes, poles and windows stay procedural.

**Scale**: a person is about 1.8 m and 390 px tall standing at the back wall, so 1 m is about
215 px there, and every floor object's size range in `cases/_world/props.yaml` comes from its real
height (a desk 0.75 m = 160 px, a vending machine 1.8 m = 390 px, a bar stool 0.75 m = 160 px).
Generated art is drawn at its own shape inside its box (standing on the box's bottom edge, never
stretched), and the validator checks that each box matches its art's shape, so nothing ends up
smaller than its box says. `node tools/shots/scenes.mjs` captures every scene at full width with
the UI hidden, for checking scale and placement by eye.

**Sharper props**: `tools/art/refine.py` re-renders promoted props at twice their largest size:
the art goes back through SDXL as image-to-image at a low denoise (0.4) with its own prompt, so the
design stays and the detail sharpens. Open frames (stools, desks, bikes) have the backdrop trapped
between their legs cleared; objects with white parts (cones, fridges) must not
(`--clear-holes` with no names turns it off). Review and promote as usual.

**Characters in the scene**: `characters/<id>/scene.png` is one full-body side view, trimmed to
the figure. Once promoted, the game draws it in place of the drawn puppet, at the puppet's height.

**Rigging the figures** (`src/scene/figure.ts`): each figure gets `characters/<id>/rig.yaml`, the
joints in pixels on its image (neck, hips, knees, the hem where the legs come apart, both feet,
and a shoulder-to-hand band for each arm that should swing). The image is laid over grids of
vertices that follow those bones: the body bends at the hips, the head turns at the neck, arms
swing at the shoulder, and between the hips and the hem a coat bends smoothly with the legs.
Below the hem the image is cut into one mesh per leg, so the legs part cleanly (stretching the
strip between two legs smears it); each swings at the hip and bends at the knee. In a long coat
the stride comes from the knees, in trousers from the hips. Walking strides, swings the arms
and bobs; idle breathes and shifts weight; talking nods and gestures.

```bash
npm run art:rig                                   # first guess for figures without a rig
.venv/bin/python tools/art/rig.py --overlay out/  # draw the joints over each figure to check
.venv/bin/python tools/art/rig.py --clean-ground  # clear painted ground shadows under the feet
node tools/shots/figures.mjs shots/figures.png    # every figure through a walk cycle, idle, talk
```

The first guess comes from the silhouette and proportions; it's usually wrong about the feet
(shadows confuse it), so place the joints by hand on the overlay grid. `kind: rigid` (P-7, on
wheels) moves as one piece. Without a rig.yaml the figure moves as one piece too
(`src/scene/cutout.ts`); delete scene.webp to go back to the drawn puppet.

**Status:**

| Asset | Result |
| --- | --- |
| Far skyline layers | ✅ every interior and Dockside |
| Dialogue portraits | ✅ all 8 characters (Juno, Mags, Tully, Wren, Dex, P-7, the Regular, the Commuter) |
| In-scene figures | ✅ all 8 characters replace the drawn puppets (`scene.webp`); 7 are mesh-rigged and walk |
| Reference sheets | ✅ all 8 (P-7 needed a "product design sheet" prompt to stop it becoming a mech) |
| Props | ✅ 40 of 47, 34 re-rendered sharper with `refine.py`. Kept procedural: pipes, pole, window, counter, menu board, sign, warehouse wall |
| Interior back walls | ❌ drawn in one-point perspective and full of furniture; paint these in Krita |
| Dockside mid layer | ❌ opaque sky hides the far layer; needs a transparent sky |
| Rig parts | ❌ SDXL redraws the whole character, so the figures are mesh-rigged instead (`rig.yaml`) |

What worked, for the next case:

- Two or three takes per asset (`--variants`) and picking by eye. About half the first takes were usable.
- Portraits need a light reference (`--ref-weight 0.15 --ref-end 0.35`); at 0.3 the full-body
  sheet still produced full-body shots.
- Figures often face left; promote them with `--flip` (the game expects them facing right).
- Backdrop trapped inside an object (a desk's knee hole, between lantern wires) is cleared with
  `--clear-holes` on promote. Don't use it on white objects.
- Generated art is lit brighter than the night scenes; the light map shades it like everything else.
- Promoted props were saved at their first box's size with empty margins. Trim and refine them
  (`refine.py`) rather than drawing them bigger, or they blur.

## Walls, floors and light

Backdrops are still drawn in code (`src/scene/backdrops.ts`), but properly lit:

- **Materials.** A scene picks `wall: plaster | brick | block | wood | tile` and
  `floor: boards | tiles | concrete`. Plaster gets a faded wallpaper over panelled wainscot, tile a
  coloured lower band, wood vertical planks; every room gets a cornice, a baseboard, shadow under
  the ceiling and into the corners, and a contact shadow where wall meets floor. Floors are drawn
  in perspective (rows deepen towards you, seams fan out from a vanishing point).
- **Lights** (`src/scene/lighting.ts`). Ceiling lamps hang over the main furniture and fill the gaps
  (never behind a window or sign); windows, neon signs, screens, vending machines, lanterns,
  floodlights and doorways are lights too. Fittings follow the wall (`pendant`, `tube` for tile,
  `cage` for block) or `fixture:`; `lamp:`, `ambient:` and `window_light:` set colours, and
  `lights:` adds more.
- **Light map.** Everything is drawn at its lit colour; a render texture of ambient shadow plus
  every light is multiplied over the world, so walls, props and characters all darken away from the
  lamps (walk Juno between two lamps to see it). An additive pass draws the lights themselves: lamp
  bloom, soft cones, window shafts, flickering neon, reflections in the floor. A vignette darkens
  the screen edges.
- **Grounding.** Floor objects get a soft contact shadow, wall objects a drop shadow.
- **Exits** are doorways a door's height (2.1 m) with the door ajar and light from the next room;
  outdoors, a signpost.
- **Depth.** Characters scale with the floor's own perspective (the same vanishing point as the
  boards), so one at the back of the floor is about 80% the size of one at the front, and a little
  darker and bluer.
- **Ambient motion** (`src/scene/ambient.ts`), worked out from what's in the scene: rain beads and
  runs down every window, steam rises off a stove, a moth circles the lamp nearest the middle,
  dust drifts in the light, trains cross a station's arch every 30–50 s and throw their window light
  on the platform, and at the waterfront the water glints, fog drifts and a ship crosses far out.
  `drips: [x, ...]` adds water dripping from the pipes into a puddle. All of it stops with
  reduced motion.
- **Sound** (`src/audio/sound.ts`, synthesised, no files). Each scene gets a bed from its contents:
  rain outside, on the glass or far off; the hum of tubes or mains; a fridge's compressor; a stove
  sizzling; water against the pier; the underground's rumble. Footsteps sound like the floor
  (boards, tiles, concrete, wet pier, street) and keep time with the walk cycle. Drips and trains
  are panned to where they happen on screen.

Generated back walls are still on the wish list (see the status table); this keeps every room
consistent until they're painted.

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
