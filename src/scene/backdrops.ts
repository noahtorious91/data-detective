// Scene templates: procedural backdrops for the four kinds of place in Lumen Bay.
//   street      open sky, skyline parallax, wet pavement
//   interior    a room: back wall with windows cut through to the skyline, lamps, floorboards
//   station     tiled platform wall, columns, signage band, platform edge, tunnel glow
//   waterfront  sky, cranes, fog and water, a wooden pier
// Each returns parallax layers. A PNG at cases/<case>/art/backgrounds/<scene>/<layer>.png
// replaces that layer when it exists (layers: far, mid, back, fore).
import { Container, FillGradient, Graphics, Text } from 'pixi.js';
import { fixtureFor, sceneLights } from './lighting';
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

/** Blend two colours: t = 0 gives a, 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export function shade(hex: string, k: number): string {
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
  lamps: Container | null; // light fittings, hung in front of ceiling pipes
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
  let lamps: Container | null = null;

  if (template === 'interior') {
    mid = null; // the city only shows through the windows
    lamps = drawInterior(scene, back, r);
  } else if (template === 'station') {
    mid = null;
    far = null;
    drawStation(scene, back, r);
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
    const deck = new Graphics();
    drawBoards(deck, scene, mix(shade(pal.floor, 3.4), '#4a4440', 0.3), r);
    deck.rect(-400, floorTop, W + 800, 10).fill('#3a2c22');
    back.addChild(deck);
    fore = new Container();
    const fg = new Graphics();
    for (let x = 60; x < W * 1.25 + 400; x += 700 + r() * 300) {
      fg.roundRect(x, VH - 120, 70, 140, 14).fill('#06080f').stroke({ width: 3, color: INK });
      fg.rect(x - 10, VH - 120, 90, 18).fill('#06080f');
    }
    fore.addChild(fg);
  } else {
    // street: wet pavement with kerb and puddles
    g.rect(-400, floorTop, W + 800, VH - floorTop + 400).fill(vgrad([[0, shade(pal.floor, 1.8)], [1, shade(pal.floor, 2.8)]]));
    g.rect(-400, floorTop, W + 800, 10).fill(shade(pal.floor, 3.2));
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

  // Wet reflections on rain-soaked ground (indoors, the lighting pass reflects the lamps instead).
  if (template === 'interior' || template === 'station') return { far, mid, back, fore, lamps };
  const wet = new Graphics();
  for (let i = 0; i < 40; i++) {
    wet.rect(r() * W, scene.walkable.y_min + r() * (VH - scene.walkable.y_min), 60 + r() * 220, 3).fill({ color: neon[Math.floor(r() * neon.length)], alpha: 0.1 + r() * 0.12 });
  }
  wet.rect(-400, floorTop - 4, W + 800, 4).fill({ color: pal.accent, alpha: 0.45 });
  back.addChild(wet);
  return { far, mid, back, fore, lamps };
}

// ---------------------------------------------------------------- interiors

const vgrad = (stops: [number, string, number?][]) =>
  new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: stops.map(([offset, color, a]) => ({ offset, color: a === undefined ? color : withAlpha(color, a) })) });
const hgrad = (stops: [number, string, number?][]) =>
  new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, colorStops: stops.map(([offset, color, a]) => ({ offset, color: a === undefined ? color : withAlpha(color, a) })) });
function withAlpha(hex: string, a: number): string {
  return hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
}

const CEIL = 70;

/** The wall's surface pattern over x0..x1, y0..y1. */
function wallPattern(g: Graphics, kind: string, x0: number, x1: number, y0: number, y1: number, r: () => number) {
  if (kind === 'brick') {
    const bh = 30;
    for (let y = y0, row = 0; y < y1; y += bh, row++) {
      const off = row % 2 ? 42 : 0;
      for (let x = x0 - off; x < x1; x += 84) {
        const v = r();
        if (v < 0.35) g.rect(x + 2, y + 2, 80, bh - 4).fill({ color: v < 0.17 ? '#000000' : '#ffffff', alpha: 0.04 + v * 0.1 });
        g.rect(x, y, 3, bh).fill({ color: INK, alpha: 0.35 });
      }
      g.rect(x0, y, x1 - x0, 3).fill({ color: INK, alpha: 0.4 });
      g.rect(x0, y + 3, x1 - x0, 1).fill({ color: '#ffffff', alpha: 0.04 });
    }
  } else if (kind === 'block') {
    for (let y = y0, row = 0; y < y1; y += 64, row++) {
      const off = row % 2 ? 64 : 0;
      for (let x = x0 - off; x < x1; x += 128) {
        if (r() < 0.3) g.rect(x + 3, y + 3, 122, 58).fill({ color: '#ffffff', alpha: 0.03 });
        g.rect(x, y, 3, 64).fill({ color: INK, alpha: 0.22 });
      }
      g.rect(x0, y, x1 - x0, 3).fill({ color: INK, alpha: 0.25 });
    }
  } else if (kind === 'wood') {
    for (let x = x0, i = 0; x < x1; x += 58, i++) {
      g.rect(x, y0, 58, y1 - y0).fill({ color: i % 3 === 0 ? '#000000' : '#ffffff', alpha: i % 3 === 0 ? 0.08 : 0.025 });
      g.rect(x, y0, 3, y1 - y0).fill({ color: INK, alpha: 0.45 });
      g.rect(x + 3, y0, 1, y1 - y0).fill({ color: '#ffffff', alpha: 0.06 });
      for (let k = 0; k < 3; k++) {
        const gx = x + 10 + r() * 38;
        g.moveTo(gx, y0);
        for (let y = y0; y < y1; y += 40) g.lineTo(gx + Math.sin(y * 0.02 + k) * 3, y);
        g.stroke({ width: 1, color: INK, alpha: 0.1 });
      }
    }
  } else if (kind === 'tile') {
    for (let y = y0; y < y1; y += 44) {
      for (let x = x0; x < x1; x += 44) {
        g.rect(x, y, 44, 2).fill({ color: '#ffffff', alpha: 0.07 });
        g.rect(x, y, 2, 44).fill({ color: '#ffffff', alpha: 0.05 });
        g.rect(x, y + 42, 44, 2).fill({ color: INK, alpha: 0.3 });
        g.rect(x + 42, y, 2, 44).fill({ color: INK, alpha: 0.25 });
        if (r() < 0.06) g.rect(x + 2, y + 2, 40, 40).fill({ color: '#000000', alpha: 0.08 });
      }
    }
  } else {
    // plaster with a faded wallpaper: two-tone stripes and a small repeating diamond
    for (let x = x0; x < x1; x += 64) {
      g.rect(x, y0, 32, y1 - y0).fill({ color: '#ffffff', alpha: 0.03 });
      for (let y = y0 + 30; y < y1; y += 64) g.poly([x + 48, y - 6, x + 54, y, x + 48, y + 6, x + 42, y]).fill({ color: '#ffffff', alpha: 0.05 });
    }
    // water stains and scuffs
    for (let i = 0; i < 6; i++) {
      const sx = x0 + 300 + r() * (x1 - x0 - 600);
      g.rect(sx, y0, 30 + r() * 60, (y1 - y0) * (0.2 + r() * 0.3)).fill(vgrad([[0, '#000000', 0.12], [1, '#000000', 0]]));
    }
  }
}

function drawFixture(g: Graphics, kind: string, x: number, y: number, color: string) {
  if (kind === 'tube') {
    if (y > CEIL + 30) for (const dx of [-90, 90]) g.moveTo(x + dx, CEIL).lineTo(x + dx, y - 12).stroke({ width: 2, color: INK });
    g.rect(x - 110, y - 14, 220, 14).fill('#1a1f30').stroke({ width: 2, color: INK });
    g.roundRect(x - 100, y - 2, 200, 8, 4).fill(color);
  } else if (kind === 'cage') {
    g.moveTo(x, CEIL).lineTo(x, y - 50).stroke({ width: 3, color: INK });
    g.poly([x - 46, y - 20, x + 46, y - 20, x + 22, y - 50, x - 22, y - 50]).fill('#2a3040').stroke({ width: 3, color: INK });
    g.ellipse(x, y - 8, 18, 14).fill(color);
    for (const dx of [-14, 0, 14]) g.moveTo(x + dx, y - 20).lineTo(x + dx * 0.6, y + 6).stroke({ width: 2, color: INK });
    g.moveTo(x - 20, y - 2).lineTo(x + 20, y - 2).stroke({ width: 2, color: INK });
  } else {
    g.moveTo(x, CEIL).lineTo(x, y - 34).stroke({ width: 3, color: INK });
    g.poly([x - 40, y, x + 40, y, x + 20, y - 34, x - 20, y - 34]).fill(hgrad([[0, '#141826'], [0.4, '#3a4258'], [1, '#141826']])).stroke({ width: 3, color: INK });
    g.ellipse(x, y, 34, 6).fill(color);
  }
}

function drawInterior(scene: SceneDef, back: Container, r: () => number): Container {
  const pal = scene.palette;
  const W = scene.width;
  const floorTop = scene.walkable.y_min - 30;
  const kind = scene.wall ?? 'plaster';
  // Walls are drawn at their lit colour; the light map (lighting.ts) shades them.
  const wallCol = mix(shade(pal.mid, kind === 'wood' ? 1.4 : 1.7), '#7a7f92', 0.3);
  const x0 = -400;
  const x1 = W + 400;
  const wainTop = kind === 'brick' || kind === 'block' ? floorTop - 26 : Math.round(floorTop - (floorTop - CEIL) * 0.3);

  // --- the wall, with the windows cut out of it
  const wall = new Container();
  const base = new Graphics();
  base.rect(x0, CEIL, x1 - x0, floorTop - CEIL).fill(vgrad([[0, shade(wallCol, 0.55)], [0.22, wallCol], [1, shade(wallCol, 0.9)]]));
  wall.addChild(base);
  const pat = new Graphics();
  wallPattern(pat, kind, x0, x1, CEIL, wainTop, r);
  wall.addChild(pat);
  const lower = new Graphics();
  if (wainTop < floorTop - 30) {
    // wainscot: tiles under paint, or panelling under paper
    if (kind === 'tile') {
      lower.rect(x0, wainTop, x1 - x0, floorTop - wainTop).fill(shade(pal.accent, 0.35));
      wallPattern(lower, 'tile', x0, x1, wainTop, floorTop, r);
    } else {
      lower.rect(x0, wainTop, x1 - x0, floorTop - wainTop).fill(shade(wallCol, kind === 'wood' ? 0.7 : 0.62));
      for (let x = x0 + 20; x < x1; x += 160) {
        lower.rect(x, wainTop + 26, 130, floorTop - wainTop - 62).stroke({ width: 2, color: INK, alpha: 0.35 });
        lower.rect(x + 2, wainTop + 28, 126, 2).fill({ color: '#ffffff', alpha: 0.06 });
      }
    }
    // chair rail
    lower.rect(x0, wainTop - 8, x1 - x0, 12).fill(shade(wallCol, 0.5));
    lower.rect(x0, wainTop - 8, x1 - x0, 2).fill({ color: '#ffffff', alpha: 0.14 });
    lower.rect(x0, wainTop + 4, x1 - x0, 6).fill({ color: INK, alpha: 0.25 });
  }
  // shadow under the ceiling and down into the corners at either end
  lower.rect(x0, CEIL, x1 - x0, 70).fill(vgrad([[0, INK, 0.55], [1, INK, 0]]));
  lower.rect(-400, CEIL, 520, floorTop - CEIL).fill(hgrad([[0, INK, 0.5], [1, INK, 0]]));
  lower.rect(W - 120, CEIL, 520, floorTop - CEIL).fill(hgrad([[0, INK, 0], [1, INK, 0.5]]));
  // baseboard and the dark seam where wall meets floor
  lower.rect(x0, floorTop - 26, x1 - x0, 26).fill(shade(wallCol, 0.38));
  lower.rect(x0, floorTop - 26, x1 - x0, 2).fill({ color: '#ffffff', alpha: 0.12 });
  lower.rect(x0, floorTop - 60, x1 - x0, 34).fill(vgrad([[0, INK, 0], [1, INK, 0.25]]));
  wall.addChild(lower);
  const holes = new Graphics();
  const wins = windowRects(scene);
  for (const [x, y, w, h] of wins) holes.rect(x, y, w, h).fill('#ffffff');
  if (wins.length) {
    back.addChild(holes);
    wall.setMask({ mask: holes, inverse: true });
  }
  back.addChild(wall);

  // --- the ceiling, a cornice, and the light fittings where the lights are
  const top = new Graphics();
  top.rect(x0, 0, x1 - x0, CEIL).fill(vgrad([[0, shade(pal.mid, 0.25)], [1, shade(pal.mid, 0.55)]]));
  top.rect(x0, CEIL - 10, x1 - x0, 10).fill(shade(wallCol, 0.65));
  top.rect(x0, CEIL - 10, x1 - x0, 2).fill({ color: '#ffffff', alpha: 0.12 });
  for (let x = 0; x < W; x += 480) top.rect(x, 0, 26, CEIL - 10).fill({ color: INK, alpha: 0.3 }); // joists
  back.addChild(top);
  const lamps = new Graphics();
  for (const l of sceneLights(scene)) if (l.kind === fixtureFor(scene)) drawFixture(lamps, l.kind, l.x, l.y, l.color);

  // --- window frames: reveal, sill, and rain running down the glass
  const frames = new Graphics();
  for (const [x, y, w, h] of wins) {
    frames.rect(x - 16, y - 16, w + 32, 16).fill(shade(wallCol, 0.45));
    frames.rect(x - 16, y, 16, h).fill(shade(wallCol, 0.4));
    frames.rect(x + w, y, 16, h).fill(shade(wallCol, 0.5));
    frames.rect(x, y, w, 18).fill(vgrad([[0, INK, 0.5], [1, INK, 0]])); // the reveal's shadow on the glass
    for (let i = 0; i < Math.round(w / 9); i++) {
      const rx = x + 8 + r() * (w - 16);
      const ry = y + r() * h * 0.8;
      frames.rect(rx, ry, 2, 10 + r() * 50).fill({ color: '#cfe6ff', alpha: 0.12 + r() * 0.12 });
      if (r() < 0.4) frames.circle(rx + 1, ry, 2.5).fill({ color: '#e8f4ff', alpha: 0.25 });
    }
  }
  back.addChild(frames);

  // --- the floor
  const fl = new Graphics();
  const floorCol = mix(shade(pal.floor, 2.8), '#5a5560', 0.2);
  fl.rect(x0, floorTop, x1 - x0, VH - floorTop + 400).fill(vgrad([[0, shade(floorCol, 0.7)], [0.25, floorCol], [1, shade(floorCol, 1.15)]]));
  const style = scene.floor ?? 'boards';
  const vx = W / 2;
  const vy = floorTop - 700; // vanishing point, high above: the floor is seen from slightly above
  const fan = (x: number, y: number) => vx + (x - vx) * ((y - vy) / (floorTop - vy));
  if (style === 'boards') {
    drawBoards(fl, scene, null, r);
  } else if (style === 'tiles' || style === 'concrete') {
    const step = style === 'tiles' ? 70 : 220;
    let y = floorTop;
    for (let row = 0; y < VH + 20; row++) {
      const hgt = (style === 'tiles' ? 16 : 30) + row * (style === 'tiles' ? 6 : 12);
      fl.rect(x0, y, x1 - x0, 2).fill({ color: INK, alpha: style === 'tiles' ? 0.35 : 0.2 });
      y += hgt;
    }
    for (let x = x0; x < x1; x += step) fl.moveTo(fan(x, floorTop), floorTop).lineTo(fan(x, VH + 40), VH + 40).stroke({ width: 2, color: INK, alpha: style === 'tiles' ? 0.3 : 0.18 });
    if (style === 'concrete') for (let i = 0; i < 30; i++) fl.ellipse(r() * W, floorTop + 30 + r() * (VH - floorTop), 60 + r() * 140, 6 + r() * 14).fill({ color: r() < 0.5 ? '#000000' : '#ffffff', alpha: 0.035 });
  }
  // contact shadow along the foot of the wall
  fl.rect(x0, floorTop, x1 - x0, 46).fill(vgrad([[0, INK, 0.55], [1, INK, 0]]));
  back.addChild(fl);
  return lamps;
}

// ---------------------------------------------------------------- stations

function drawStation(scene: SceneDef, back: Container, r: () => number) {
  const pal = scene.palette;
  const W = scene.width;
  const floorTop = scene.walkable.y_min - 30;
  const x0 = -400;
  const x1 = W + 400;
  const g = new Graphics();
  const tile = mix(shade(pal.mid, 1.7), '#7a8496', 0.25);
  g.rect(x0, 90, x1 - x0, floorTop - 90).fill(vgrad([[0, shade(tile, 0.6)], [0.3, tile], [1, shade(tile, 0.85)]]));
  wallPattern(g, 'tile', x0, x1, 90, floorTop, r);
  // a coloured band of tiles at shoulder height, the line's colour
  g.rect(x0, floorTop - 250, x1 - x0, 44).fill({ color: pal.accent, alpha: 0.35 });
  g.rect(x0, floorTop - 250, x1 - x0, 2).fill({ color: '#ffffff', alpha: 0.15 });
  g.rect(x0, 0, x1 - x0, 90).fill(vgrad([[0, shade(pal.mid, 0.25)], [1, shade(pal.mid, 0.5)]]));
  g.rect(x0, 90, x1 - x0, 50).fill(vgrad([[0, INK, 0.5], [1, INK, 0]]));
  for (let x = 180; x < W; x += 520) drawFixture(g, 'tube', x, CEIL - 2, '#e4f2ff');

  // tunnel mouth: a brick-ringed arch, deep and dark, with rails and the glow of a train coming
  const tx = W * 0.42;
  const tw = 420;
  const tTop = 300;
  g.roundRect(tx - 18, tTop - 18, tw + 36, floorTop - tTop + 18, 228).fill(shade(tile, 0.45)).stroke({ width: 3, color: INK });
  for (let a = 0; a <= 14; a++) {
    const ang = Math.PI + (a / 14) * Math.PI;
    const cx = tx + tw / 2 + Math.cos(ang) * (tw / 2 + 9);
    const cy = tTop + tw / 2 + Math.sin(ang) * (tw / 2 + 9);
    g.circle(cx, cy, 3).fill({ color: INK, alpha: 0.5 });
  }
  g.roundRect(tx, tTop, tw, floorTop - tTop, 210).fill(vgrad([[0, '#0b0f1c'], [0.6, '#04060c'], [1, '#07090f']]));
  g.ellipse(tx + tw / 2, floorTop - 70, 120, 60).fill({ color: '#000000', alpha: 0.6 });
  g.ellipse(tx + tw / 2, floorTop - 80, 46, 20).fill({ color: '#fff2c6', alpha: 0.35 });
  for (const dx of [-60, 60]) g.moveTo(tx + tw / 2 + dx * 0.4, floorTop - 70).lineTo(tx + tw / 2 + dx * 2.6, floorTop).stroke({ width: 3, color: '#9aa6c0', alpha: 0.35 });

  // columns, never in front of the tunnel
  for (let x = 0; x < W; x += 520) {
    const cx = x + 60;
    if (cx + 70 > tx - 30 && cx < tx + tw + 30) continue;
    g.rect(cx, 90, 70, floorTop - 90).fill(hgrad([[0, shade(pal.mid, 0.55)], [0.35, shade(pal.mid, 1.3)], [1, shade(pal.mid, 0.45)]])).stroke({ width: 3, color: INK, alpha: 0.6 });
    g.rect(cx - 6, floorTop - 40, 82, 40).fill(shade(pal.mid, 0.5)).stroke({ width: 2, color: INK, alpha: 0.6 });
  }
  // signage band
  g.rect(x0, 170, x1 - x0, 64).fill('#0a0d1a');
  g.rect(x0, 170, x1 - x0, 4).fill(pal.accent);
  g.rect(x0, 230, x1 - x0, 4).fill({ color: pal.accent, alpha: 0.5 });
  back.addChild(g);
  for (let x = 200; x < W; x += 900) {
    const t = new Text({ text: 'CENTRAL  ·  LINE 3  ➜', style: { fontFamily: 'Space Grotesk, sans-serif', fontSize: 34, fill: pal.accent, fontWeight: '700', letterSpacing: 4 } });
    t.position.set(x, 182);
    back.addChild(t);
  }
  // platform: tiled floor, the yellow tactile edge, a contact shadow along the wall
  const fl = new Graphics();
  const floorCol = mix(shade(pal.floor, 2.6), '#5a6070', 0.25);
  fl.rect(x0, floorTop, x1 - x0, VH - floorTop + 400).fill(vgrad([[0, shade(floorCol, 0.7)], [0.3, floorCol], [1, shade(floorCol, 1.1)]]));
  const vx = W / 2;
  const vy = floorTop - 700;
  let y = floorTop + 14;
  for (let row = 0; y < VH + 20; row++) {
    fl.rect(x0, y, x1 - x0, 2).fill({ color: INK, alpha: 0.3 });
    y += 18 + row * 7;
  }
  for (let x = x0; x < x1; x += 120) fl.moveTo(vx + (x - vx) * ((floorTop + 14 - vy) / (floorTop - vy)), floorTop + 14).lineTo(vx + (x - vx) * ((VH + 40 - vy) / (floorTop - vy)), VH + 40).stroke({ width: 2, color: INK, alpha: 0.2 });
  fl.rect(x0, floorTop, x1 - x0, 14).fill('#d8b35a');
  for (let x = x0; x < x1; x += 40) fl.rect(x, floorTop, 20, 14).fill({ color: INK, alpha: 0.45 });
  fl.rect(x0, floorTop + 14, x1 - x0, 40).fill(vgrad([[0, INK, 0.45], [1, INK, 0]]));
  back.addChild(fl);
}

// ---------------------------------------------------------------- exits

/**
 * How an exit looks. Indoors it's a doorway in the back wall, standing on the floor and a door's
 * height (2.1 m) whatever its click box, with a door left ajar and light from the next room.
 * Outdoors it's a signpost at the edge of the scene. A chevron plaque points the way.
 */
export function drawExit(scene: SceneDef, h: { x: number; y: number; w: number; h: number }): Graphics {
  const pal = scene.palette;
  const W = scene.width;
  const tpl = scene.template ?? 'street';
  const floorTop = scene.walkable.y_min - 30;
  const g = new Graphics();
  const left = h.x + h.w / 2 < W / 2;
  const d = left ? -1 : 1;
  let px: number;
  let py: number;
  if (tpl === 'interior' || tpl === 'station') {
    const w = Math.max(h.w, 140);
    const x = left ? h.x : h.x + h.w - w;
    const top = floorTop - 450;
    const frame = tpl === 'station' ? shade(pal.mid, 0.7) : mix(shade(pal.mid, 1.1), '#3a3026', 0.5);
    g.rect(x - 16, top - 16, w + 32, floorTop - top + 16).fill(frame).stroke({ width: 3, color: INK });
    g.rect(x - 16, top - 16, w + 32, 3).fill({ color: '#ffffff', alpha: 0.15 });
    // the next room: dark at the top, lit towards its floor
    const lit = tpl === 'station' ? '#3a4a66' : '#4a3a2e';
    g.rect(x, top, w, floorTop - top).fill(vgrad([[0, '#07080e'], [0.55, '#0d1018'], [1, lit]]));
    g.poly([x, floorTop, x + w, floorTop, x + w * 0.8, floorTop - 70, x + w * 0.2, floorTop - 70]).fill({ color: lit, alpha: 0.8 });
    // the door, swung open against the far side
    const hinge = left ? x + w : x;
    const leaf = w * 0.32;
    const edge = left ? hinge - leaf : hinge + leaf; // the door's free edge, swung into the room beyond
    g.poly([hinge, top, edge, top + 30, edge, floorTop - 20, hinge, floorTop]).fill(shade(frame, 0.8)).stroke({ width: 3, color: INK });
    g.circle(left ? edge + 12 : edge - 12, (top + floorTop) / 2, 4).fill('#c9b27a');
    px = x + w / 2;
    py = top + 50;
  } else {
    // a signpost at the edge of the scene
    const x = h.x + h.w / 2;
    g.rect(x - 5, floorTop - 340, 10, 340).fill('#1a2030').stroke({ width: 2, color: INK });
    g.ellipse(x, floorTop, 26, 6).fill({ color: '#000000', alpha: 0.4 });
    px = x;
    py = floorTop - 340;
  }
  g.roundRect(px - 30, py - 22, 60, 44, 8).fill({ color: '#05070f', alpha: 0.92 }).stroke({ width: 2, color: pal.accent, alpha: 0.9 });
  g.moveTo(px - 8 * d, py - 12).lineTo(px + 8 * d, py).lineTo(px - 8 * d, py + 12).stroke({ width: 5, color: pal.accent, cap: 'round', join: 'round' });
  return g;
}

/** Floorboards running along the scene, each row deeper as it comes towards us, with staggered ends. */
function drawBoards(fl: Graphics, scene: SceneDef, fill: string | null, r: () => number) {
  const W = scene.width;
  const floorTop = scene.walkable.y_min - 30;
  const x0 = -400;
  const x1 = W + 400;
  if (fill) fl.rect(x0, floorTop, x1 - x0, VH - floorTop + 400).fill(vgrad([[0, shade(fill, 0.7)], [0.25, fill], [1, shade(fill, 1.15)]]));
  const vx = W / 2;
  const vy = floorTop - 700;
  const fan = (x: number, y: number) => vx + (x - vx) * ((y - vy) / (floorTop - vy));
  let y = floorTop;
  for (let row = 0; y < VH + 20; row++) {
    const hgt = 14 + row * 4.5;
    fl.rect(x0, y, x1 - x0, 2).fill({ color: INK, alpha: 0.45 });
    fl.rect(x0, y + 2, x1 - x0, 1).fill({ color: '#ffffff', alpha: 0.05 });
    const len = 260 + r() * 120;
    for (let x = x0 + r() * len; x < x1; x += len) {
      const xt = fan(x, y);
      const xb = fan(x, y + hgt);
      fl.moveTo(xt, y).lineTo(xb, y + hgt).stroke({ width: 2, color: INK, alpha: 0.35 });
      if (r() < 0.3) fl.rect(xt, y + 3, len * (0.5 + r() * 0.5), hgt - 3).fill({ color: r() < 0.5 ? '#000000' : '#ffffff', alpha: 0.04 });
    }
    y += hgt;
  }
}
