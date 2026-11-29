// Scene templates: procedural backdrops for the four kinds of place in Lumen Bay.
//   street      open sky, skyline parallax, wet pavement
//   interior    a room: back wall with windows cut through to the skyline, lamps, floorboards
//   station     tiled platform wall, columns, signage band, platform edge, tunnel glow
//   waterfront  sky, cranes, fog and water, a wooden pier
// Each returns parallax layers. A PNG at cases/<case>/art/backgrounds/<scene>/<layer>.png
// replaces that layer when it exists (layers: far, mid, back, fore).
import { Container, Graphics, Text } from 'pixi.js';
import type { SceneDef } from '../engine/types';

export type Template = 'street' | 'interior' | 'station' | 'waterfront';
const INK = '#05060c';
const VH = 1080;

export function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
}

export function skyline(scene: SceneDef, color: string, heightFrac: number, width: number, seed: string, neon: string[], alpha = 1): Container {
  const r = rng(seed);
  const c = new Container();
  const g = new Graphics();
  let x = -200;
  const base = scene.walkable.y_min - 20;
  while (x < width + 200) {
    const w = 80 + r() * 180;
    const h = VH * heightFrac * (0.45 + r() * 0.55);
    const top = base - h;
    g.rect(x, top, w, h + 40).fill({ color, alpha });
    if (r() < 0.3) g.rect(x + w * 0.45, top - 40, 4, 40).fill({ color, alpha }); // antenna
    for (let wy = top + 20; wy < base - 20; wy += 34) {
      for (let wx = x + 12; wx < x + w - 16; wx += 26) {
        if (r() < 0.22) g.rect(wx, wy, 10, 14).fill({ color: neon[Math.floor(r() * neon.length)], alpha: (0.35 + r() * 0.4) * alpha });
      }
    }
    if (r() < 0.25) g.rect(x + w * 0.2, top + 30, w * 0.6, 18).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.8 * alpha });
    x += w + r() * 30;
  }
  c.addChild(g);
  return c;
}

export interface Backdrop {
  far: Container | null; // parallax 0.2
  mid: Container | null; // parallax 0.5
  back: Container; // moves with the world, behind characters
  fore: Container | null; // parallax 1.25, in front of everything
}

/** Window rectangles to cut through an interior wall, from window hotspots and decor. */
export function windowRects(scene: SceneDef): [number, number, number, number][] {
  const all = [...scene.hotspots, ...(scene.decor ?? [])];
  return all.filter((h) => h.prop === 'window').map((h) => [h.x, h.y, h.w, h.h]);
}

export function buildBackdrop(scene: SceneDef): Backdrop {
  const pal = scene.palette;
  const neon = ['#ff2bd6', '#22e4ff', '#ffb347', pal.accent];
  const W = scene.width;
  const floorTop = scene.walkable.y_min - 30;
  const template: Template = scene.template ?? 'street';
  const r = rng(scene.id + 'backdrop');
  const back = new Container();
  const g = new Graphics();
  back.addChild(g);
  let far: Container | null = skyline(scene, pal.far, 0.55, W * 0.4 + 1920, scene.id + 'far', neon);
  let mid: Container | null = skyline(scene, pal.mid, 0.42, W * 0.7 + 1920, scene.id + 'mid', neon);
  let fore: Container | null = null;

  if (template === 'interior') {
    mid = null; // the city only shows through the windows
    const wall = shade(pal.mid, 0.75);
    g.rect(-400, 0, W + 800, floorTop).fill(wall);
    for (const [x, y, w, h] of windowRects(scene)) g.rect(x, y, w, h).cut();
    // wallpaper stripes and a dado rail
    const deco = new Graphics();
    for (let x = -400; x < W + 400; x += 48) deco.rect(x, 70, 2, floorTop - 70).fill({ color: '#ffffff', alpha: 0.025 });
    deco.rect(-400, floorTop - 150, W + 800, 6).fill({ color: INK, alpha: 0.35 });
    deco.rect(-400, floorTop - 26, W + 800, 26).fill(shade(pal.mid, 0.45));
    // ceiling and hanging lamps with light pools
    deco.rect(-400, 0, W + 800, 70).fill(shade(pal.mid, 0.4));
    for (let x = 300; x < W; x += 700) {
      deco.moveTo(x, 70).lineTo(x, 130).stroke({ width: 3, color: INK });
      deco.poly([x - 34, 160, x + 34, 160, x + 18, 130, x - 18, 130]).fill('#1c2134').stroke({ width: 3, color: INK });
      deco.poly([x - 30, 160, x + 30, 160, x + 220, floorTop, x - 220, floorTop]).fill({ color: '#ffd27a', alpha: 0.045 });
      deco.ellipse(x, floorTop + 40, 220, 26).fill({ color: '#ffd27a', alpha: 0.06 });
    }
    // neon light striping in through the windows (blinds), across the floor
    for (const [x, , w] of windowRects(scene)) {
      for (let i = 0; i < 5; i++) deco.poly([x + i * (w / 5), floorTop + 10, x + i * (w / 5) + w / 10, floorTop + 10, x + i * (w / 5) + w / 10 + 120, VH, x + i * (w / 5) + 120, VH]).fill({ color: pal.accent, alpha: 0.05 });
    }
    back.addChild(deco);
    // floorboards
    g.rect(-400, floorTop, W + 800, VH - floorTop + 400).fill(pal.floor);
    for (let y = floorTop + 18; y < VH; y += 26) g.rect(-400, y, W + 800, 2).fill({ color: INK, alpha: 0.35 });
    for (let i = 0; i < 60; i++) g.rect(r() * W, floorTop + 18 + Math.floor(r() * 12) * 26, 3, 24).fill({ color: INK, alpha: 0.3 });
  } else if (template === 'station') {
    mid = null;
    far = null;
    const tile = shade(pal.mid, 0.95);
    g.rect(-400, 0, W + 800, floorTop).fill(tile);
    for (let x = -400; x < W + 400; x += 60) g.rect(x, 90, 2, floorTop - 90).fill({ color: INK, alpha: 0.25 });
    for (let y = 120; y < floorTop; y += 40) g.rect(-400, y, W + 800, 2).fill({ color: INK, alpha: 0.25 });
    g.rect(-400, 0, W + 800, 90).fill(shade(pal.mid, 0.4));
    for (let x = 100; x < W; x += 260) g.rect(x, 60, 160, 10).fill({ color: '#e9f7ff', alpha: 0.7 }); // light strips
    // tunnel mouth with an approaching-train glow
    const tx = W * 0.42;
    g.roundRect(tx, 300, 420, floorTop - 300, 200).fill('#04060c');
    g.ellipse(tx + 210, floorTop - 80, 160, 60).fill({ color: '#fff2c6', alpha: 0.12 });
    g.ellipse(tx + 210, floorTop - 80, 60, 24).fill({ color: '#fff2c6', alpha: 0.25 });
    // columns
    for (let x = 0; x < W; x += 520) {
      g.rect(x + 60, 90, 70, floorTop - 90).fill(shade(pal.mid, 0.6)).stroke({ width: 3, color: INK, alpha: 0.6 });
      g.rect(x + 66, 90, 8, floorTop - 90).fill({ color: '#ffffff', alpha: 0.07 });
    }
    // signage band
    g.rect(-400, 170, W + 800, 64).fill('#0a0d1a');
    g.rect(-400, 170, W + 800, 4).fill(pal.accent);
    for (let x = 200; x < W; x += 900) {
      const t = new Text({ text: 'CENTRAL  ·  LINE 3  ➜', style: { fontFamily: 'Space Grotesk, sans-serif', fontSize: 34, fill: pal.accent, fontWeight: '700', letterSpacing: 4 } });
      t.position.set(x, 182);
      back.addChild(t);
    }
    // platform floor and edge
    g.rect(-400, floorTop, W + 800, VH - floorTop + 400).fill(pal.floor);
    g.rect(-400, floorTop, W + 800, 14).fill('#d8b35a');
    for (let x = -400; x < W + 400; x += 40) g.rect(x, floorTop, 20, 14).fill({ color: INK, alpha: 0.5 });
    for (let x = -400; x < W + 400; x += 120) g.rect(x, floorTop + 14, 2, VH).fill({ color: INK, alpha: 0.2 });
  } else if (template === 'waterfront') {
    // sky gradient bands
    const sky = new Graphics();
    for (let i = 0; i < 8; i++) sky.rect(-400, i * 80, W + 800, 80).fill({ color: pal.accent, alpha: 0.012 * i });
    back.addChild(sky);
    far = skyline(scene, pal.far, 0.35, W * 0.4 + 1920, scene.id + 'far', neon, 0.55);
    // mid: cranes over the water
    mid = new Container();
    const cranes = new Graphics();
    for (let x = 150; x < W * 0.7 + 1920; x += 640 + r() * 200) {
      const h = 380 + r() * 120;
      const base = floorTop - 120;
      cranes.rect(x, base - h, 18, h).fill(pal.mid);
      cranes.rect(x - 140, base - h, 360, 14).fill(pal.mid);
      cranes.moveTo(x + 9, base - h).lineTo(x + 200, base - h + 14).stroke({ width: 3, color: pal.mid });
      cranes.moveTo(x + 160, base - h + 14).lineTo(x + 160, base - h + 160).stroke({ width: 2, color: pal.mid });
      cranes.rect(x + 146, base - h + 160, 28, 22).fill(pal.mid);
      cranes.circle(x + 9, base - h - 8, 5).fill('#ff4f6c');
    }
    mid.addChild(cranes);
    // water, reflections and fog
    const waterTop = floorTop - 120;
    g.rect(-400, waterTop, W + 800, 120).fill(shade(pal.floor, 1.4));
    for (let i = 0; i < 70; i++) g.rect(r() * W, waterTop + 8 + r() * 104, 30 + r() * 120, 2).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.15 + r() * 0.2 });
    for (let i = 0; i < 4; i++) g.rect(-400, waterTop - 60 + i * 50, W + 800, 40).fill({ color: '#b8c7e8', alpha: 0.035 });
    // pier deck and bollards
    g.rect(-400, floorTop, W + 800, VH - floorTop + 400).fill(pal.floor);
    for (let x = -400; x < W + 400; x += 90) g.rect(x, floorTop, 3, VH).fill({ color: INK, alpha: 0.35 });
    g.rect(-400, floorTop, W + 800, 10).fill('#3a2c22');
    fore = new Container();
    const fg = new Graphics();
    for (let x = 60; x < W * 1.25 + 400; x += 700 + r() * 300) {
      fg.roundRect(x, VH - 120, 70, 140, 14).fill('#06080f').stroke({ width: 3, color: INK });
      fg.rect(x - 10, VH - 120, 90, 18).fill('#06080f');
    }
    fore.addChild(fg);
  } else {
    // street: wet pavement with kerb and puddles
    g.rect(-400, floorTop, W + 800, VH - floorTop + 400).fill(pal.floor);
    g.rect(-400, floorTop, W + 800, 10).fill(shade(pal.floor, 1.6));
    for (let i = 0; i < 12; i++) g.ellipse(r() * W, floorTop + 60 + r() * 220, 90 + r() * 120, 10 + r() * 8).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.06 });
    fore = new Container();
    const fg = new Graphics();
    for (let x = 200; x < W * 1.25 + 400; x += 900 + r() * 300) {
      fg.rect(x, 140, 14, VH).fill('#06080f'); // lamp posts in the foreground
      fg.roundRect(x - 30, 120, 74, 26, 8).fill('#06080f');
      fg.ellipse(x + 7, 150, 40, 10).fill({ color: '#ffd27a', alpha: 0.25 });
    }
    fore.addChild(fg);
  }

  // Wet reflections on any floor.
  const wet = new Graphics();
  for (let i = 0; i < 40; i++) {
    wet.rect(r() * W, scene.walkable.y_min + r() * (VH - scene.walkable.y_min), 60 + r() * 220, 3).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.1 + r() * 0.12 });
  }
  wet.rect(-400, floorTop - 4, W + 800, 4).fill({ color: pal.accent, alpha: 0.45 });
  back.addChild(wet);
  return { far, mid, back, fore };
}
