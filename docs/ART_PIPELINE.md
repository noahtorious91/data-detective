# Art pipeline

> Status: work in progress. The game ships with procedural placeholder art drawn in code. This
> pipeline lets AI-generated art replace it piece by piece, with no code changes.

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
