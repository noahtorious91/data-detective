// Scene lighting: where the lights are, a light map that darkens everything away from them, and
// an additive glow pass for the lights themselves (lamp bloom, light cones, window shafts, neon).
//
// The light map is a render texture the size of the scene: an ambient colour with every light
// added on top, drawn over the world with a multiply blend. Walls, props and characters are all
// lit by it, so a character walking from one lamp to the next brightens and darkens. Scene art is
// drawn at full brightness ("albedo") and the map decides how lit it looks.
import { Container, FillGradient, Graphics, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import type { SceneDef } from '../engine/types';
import { PROP_CATALOG } from '../engine/content';

const VH = 1080;
export type Fixture = 'pendant' | 'tube' | 'cage';
export type LightKind = Fixture | 'window' | 'neon' | 'glow' | 'flood' | 'tunnel' | 'door';

export interface Light {
  kind: LightKind;
  x: number; // centre (for fixtures: the bottom of the shade)
  y: number;
  color: string;
  radius: number;
  strength: number;
  w?: number; // windows, signs and screens: their box
  h?: number;
  flicker?: boolean;
}

// ---------------------------------------------------------------- soft textures, made once

const cache = new Map<string, Texture>();
function canvasTexture(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): Texture {
  let t = cache.get(key);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    paint(cv.getContext('2d')!);
    t = Texture.from(cv);
    cache.set(key, t);
  }
  return t;
}

/** White in the middle fading to nothing at the edge, with a soft quadratic falloff. */
export function radialTexture(): Texture {
  return canvasTexture('radial', 256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      g.addColorStop(t, `rgba(255,255,255,${(1 - t) ** 2})`);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

/** A beam: narrow at the top, wide at the bottom, fading downwards, with soft sides. */
export function coneTexture(): Texture {
  return canvasTexture('cone', 256, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.filter = 'blur(10px)';
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(108, 0);
    c.lineTo(148, 0);
    c.lineTo(236, 512);
    c.lineTo(20, 512);
    c.closePath();
    c.fill();
  });
}

/** Dark at the screen edges, clear in the middle. */
export function vignetteTexture(): Texture {
  return canvasTexture('vignette', 512, 512, (c) => {
    const g = c.createRadialGradient(256, 236, 120, 256, 256, 380);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
  });
}

function blob(tex: Texture, x: number, y: number, w: number, h: number, color: string, alpha: number, add = true): Sprite {
  const s = new Sprite(tex);
  s.anchor.set(0.5);
  s.position.set(x, y);
  s.width = w;
  s.height = h;
  s.tint = color;
  s.alpha = alpha;
  if (add) s.blendMode = 'add';
  return s;
}

// ---------------------------------------------------------------- where the lights are

const placeOf = (prop?: string) => PROP_CATALOG[prop ?? '']?.place;
const GLOWING: Record<string, number> = { screens: 0.5, vending_machine: 0.45, terminal: 0.35, kiosk: 0.4, fridge: 0.15, panel: 0.2, lanterns: 0.6, route_map: 0.15 };

export function fixtureFor(scene: SceneDef): Fixture {
  if (scene.fixture) return scene.fixture;
  return scene.wall === 'tile' ? 'tube' : scene.wall === 'block' ? 'cage' : 'pendant';
}

/** Lamp positions for an interior: over the main pieces of furniture, then filling the gaps. */
function lampXs(scene: SceneDef): number[] {
  const W = scene.width;
  const things = [...scene.hotspots, ...(scene.decor ?? [])]
    .filter((h) => placeOf(h.prop) === 'floor' && h.w * h.h > 30000)
    .sort((a, b) => b.w * b.h - a.w * a.h);
  const xs: number[] = [];
  for (const t of things) {
    const cx = t.x + t.w / 2;
    if (xs.every((x) => Math.abs(x - cx) >= 520)) xs.push(cx);
  }
  xs.sort((a, b) => a - b);
  // never behind a window: move it to the nearer side of the window, or drop it
  // (or a sign: the lamp would hang behind it)
  const wins = [...scene.hotspots, ...(scene.decor ?? [])].filter((h) => h.prop === 'window' || (h.prop === 'sign' && h.y < 260));
  const clear = (x: number) => wins.every((w) => x < w.x - 60 || x > w.x + w.w + 60);
  for (let i = 0; i < xs.length; i++) {
    const w = wins.find((w) => !clear(xs[i]) && w);
    if (!w) continue;
    const left = w.x - 80;
    const right = w.x + w.w + 80;
    const nx = xs[i] - left < right - xs[i] ? left : right;
    xs[i] = clear(nx) && nx > 180 && nx < W - 180 && xs.every((x, j) => j === i || Math.abs(x - nx) > 300) ? nx : NaN;
  }
  const kept = xs.filter((x) => !Number.isNaN(x));
  xs.length = 0;
  xs.push(...kept);
  const out: number[] = [];
  let prev = -200;
  for (const x of [...xs, W + 200]) {
    const gap = x - prev;
    const n = Math.floor(gap / 760);
    for (let i = 1; i <= n; i++) {
      const fx = prev + (gap * i) / (n + 1);
      if (fx > 180 && fx < W - 180 && wins.every((w) => fx < w.x - 60 || fx > w.x + w.w + 60)) out.push(fx);
    }
    if (x < W) out.push(x);
    prev = x;
  }
  return out;
}

export function sceneLights(scene: SceneDef): Light[] {
  const tpl = scene.template ?? 'street';
  const W = scene.width;
  const floorTop = scene.walkable.y_min - 30;
  const accent = scene.palette.accent;
  const warm = scene.lamp ?? '#ffcf8a';
  const lights: Light[] = [];
  const all = [...scene.hotspots, ...(scene.decor ?? [])];

  if (tpl === 'interior') {
    const fixture = fixtureFor(scene);
    for (const x of lampXs(scene)) {
      lights.push({ kind: fixture, x, y: 160, color: fixture === 'tube' ? '#e4f2ff' : warm, radius: 560, strength: fixture === 'tube' ? 0.55 : 0.7 });
    }
  } else if (tpl === 'station') {
    for (let x = 180; x < W; x += 520) lights.push({ kind: 'tube', x, y: 66, color: '#e4f2ff', radius: 480, strength: 0.42 });
    lights.push({ kind: 'tunnel', x: W * 0.42 + 210, y: floorTop - 80, color: '#ffe7a8', radius: 360, strength: 0.4 });
  }

  for (const h of all) {
    const p = h.prop ?? '';
    const cx = h.x + h.w / 2;
    const cy = h.y + h.h / 2;
    if (p === 'window') lights.push({ kind: 'window', x: cx, y: cy, w: h.w, h: h.h, color: scene.window_light ?? '#8fb6ff', radius: Math.max(h.w, h.h) * 1.3, strength: 0.42 });
    else if (p === 'sign') lights.push({ kind: 'neon', x: cx, y: cy, w: h.w, h: h.h, color: accent, radius: h.w * 1.1, strength: 0.4, flicker: true });
    else if (p === 'floodlight') lights.push({ kind: 'flood', x: cx, y: h.y + h.h * 0.7, color: '#f4f0dc', radius: 620, strength: 0.5 });
    else if (GLOWING[p]) lights.push({ kind: 'glow', x: cx, y: cy, w: h.w, h: h.h, color: p === 'lanterns' ? '#ffae5c' : p === 'fridge' ? '#dff4ff' : accent, radius: Math.max(h.w, h.h) * 1.2, strength: GLOWING[p] });
  }
  // doorways spill a little light from the next room
  if (tpl !== 'street' && tpl !== 'waterfront') {
    for (const h of scene.hotspots.filter((h) => h.kind === 'exit')) {
      lights.push({ kind: 'door', x: h.x + h.w / 2, y: floorTop - 160, w: Math.max(h.w, 140), color: tpl === 'station' ? '#cfe6ff' : '#ffd9a0', radius: 260, strength: 0.32 });
    }
  }
  for (const l of scene.lights ?? []) {
    lights.push({ kind: l.kind ?? 'glow', x: l.x, y: l.y, color: l.color ?? warm, radius: l.radius ?? 400, strength: l.strength ?? 0.4, flicker: l.flicker });
  }
  return lights;
}

// ---------------------------------------------------------------- the light map and glow pass

export interface Lighting {
  map: Sprite; // multiply over the world
  glow: Container; // additive, over the map
  update(t: number): void;
  destroy(): void;
}

const AMBIENT: Record<string, string> = { interior: '#6b7398', station: '#7880a6', waterfront: '#8088b0', street: '#8088b0' };
const RES = 0.5; // the map is smooth, so half resolution is plenty

export function buildLighting(scene: SceneDef, renderer: Renderer, lights: Light[]): Lighting {
  const tpl = scene.template ?? 'street';
  const W = scene.width;
  const floorTop = scene.walkable.y_min - 30;
  const outdoors = tpl === 'street' || tpl === 'waterfront';
  const rad = radialTexture();
  const cone = coneTexture();

  // --- the light map
  const src = new Container();
  const ambient = new Graphics();
  const amb = scene.ambient ?? AMBIENT[tpl];
  if (outdoors) {
    // the sky is open, so only the ground and what stands on it are in shadow
    const top = Math.max(0, floorTop - 420);
    ambient.rect(-400, 0, W + 800, top).fill('#ffffff');
    ambient.rect(-400, top, W + 800, VH - top).fill(
      new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: [{ offset: 0, color: '#ffffff' }, { offset: (floorTop - top) / (VH - top), color: amb }, { offset: 1, color: amb }] }),
    );
  } else {
    ambient.rect(-400, 0, W + 800, VH).fill(amb);
    // the far ends of a room fall into shadow
    ambient.rect(-400, 0, 520, VH).fill({ color: '#000000', alpha: 0.08 });
    ambient.rect(W - 120, 0, 520, VH).fill({ color: '#000000', alpha: 0.08 });
  }
  src.addChild(ambient);
  // a soft fill along the walk lane, at body height, so faces stay readable between lamps
  const lane = (scene.walkable.y_min + scene.walkable.y_max) / 2 - 200;
  src.addChild(blob(radialTexture(), W / 2, lane, W * 1.6, 700, '#9aa6d0', outdoors ? 0.1 : 0.16));
  for (const l of lights) {
    const c = l.color;
    switch (l.kind) {
      case 'pendant':
      case 'cage':
        src.addChild(blob(rad, l.x, l.y + 60, l.radius * 1.3, l.radius * 1.1, c, l.strength));
        src.addChild(blob(cone, l.x, (l.y + floorTop + 40) / 2, l.radius * 0.95, floorTop + 40 - l.y, c, l.strength * 0.7));
        src.addChild(blob(rad, l.x, floorTop + 130, l.radius * 1.3, 380, c, l.strength * 0.9));
        break;
      case 'tube':
        src.addChild(blob(rad, l.x, l.y + 140, l.radius * 1.4, l.radius * 1.0, c, l.strength));
        src.addChild(blob(rad, l.x, floorTop + 130, l.radius * 1.4, 380, c, l.strength * 0.7));
        break;
      case 'window':
        src.addChild(blob(rad, l.x, l.y + (l.h ?? 0) * 0.3, l.radius * 1.4, l.radius * 1.2, c, l.strength));
        src.addChild(blob(rad, l.x + 80, floorTop + 80, (l.w ?? 300) * 1.8, 160, c, l.strength * 0.6));
        break;
      case 'flood':
        src.addChild(blob(rad, l.x, l.y + 40, 260, 220, c, l.strength));
        src.addChild(blob(cone, l.x, (l.y + floorTop + 60) / 2, l.radius, floorTop + 60 - l.y, c, l.strength));
        src.addChild(blob(rad, l.x, floorTop + 120, l.radius * 1.3, 340, c, l.strength * 0.9));
        break;
      case 'door':
        src.addChild(blob(rad, l.x, l.y, l.radius * 1.2, l.radius * 1.6, c, l.strength));
        src.addChild(blob(rad, l.x, floorTop + 70, (l.w ?? 160) * 2.2, 180, c, l.strength));
        break;
      default:
        src.addChild(blob(rad, l.x, l.y, l.radius * ((l.w ?? 200) > (l.h ?? 200) ? 1.3 : 1), l.radius, c, l.strength));
    }
  }
  // Windows show the city through them, so they're never shaded.
  const open = new Graphics();
  for (const h of [...scene.hotspots, ...(scene.decor ?? [])]) if (h.prop === 'window') open.rect(h.x, h.y, h.w, h.h).fill('#ffffff');
  src.addChild(open);
  src.position.set(400, 0);
  const holder = new Container();
  holder.addChild(src);
  holder.scale.set(RES);
  const rt = RenderTexture.create({ width: Math.ceil((W + 800) * RES), height: Math.ceil(VH * RES) });
  renderer.render({ container: holder, target: rt, clear: true });
  const map = new Sprite(rt);
  map.position.set(-400, 0);
  map.scale.set(1 / RES);
  map.blendMode = 'multiply';

  // --- the glow pass: what you see of the lights themselves
  const glow = new Container();
  const flickers: { s: Container; base: number; seed: number }[] = [];
  const add = (s: Sprite, flick = false) => {
    glow.addChild(s);
    if (flick) flickers.push({ s, base: s.alpha, seed: Math.random() * 100 });
    return s;
  };
  for (const l of lights) {
    const c = l.color;
    switch (l.kind) {
      case 'pendant':
      case 'cage':
        add(blob(rad, l.x, l.y, 150, 90, c, 0.55));
        add(blob(cone, l.x, (l.y + floorTop) / 2 + 10, l.radius * 0.8, floorTop - l.y + 20, c, 0.1));
        if (!outdoors) add(blob(rad, l.x, floorTop + 150, 90, 260, c, 0.07)); // its reflection in the floor
        break;
      case 'tube':
        add(blob(rad, l.x, l.y, 300, 60, c, 0.45));
        if (!outdoors) add(blob(rad, l.x, floorTop + 130, 70, 200, c, 0.05));
        break;
      case 'window': {
        // light falling in through the glass onto the floor, in soft slanted shafts
        const w = l.w ?? 300;
        const bottom = l.y + (l.h ?? 0) / 2;
        for (let i = 0; i < 3; i++) {
          const s = blob(cone, l.x - w * 0.25 + i * w * 0.25 + 90, (bottom + VH) / 2 - 20, w * 0.5, VH - bottom + 40, c, 0.05);
          s.skew.x = -0.35;
          add(s);
        }
        add(blob(rad, l.x, l.y, w * 1.5, (l.h ?? 200) * 1.4, c, 0.12));
        break;
      }
      case 'neon':
        add(blob(rad, l.x, l.y, (l.w ?? 200) * 1.6, (l.h ?? 60) * 3.2, c, 0.3), l.flicker);
        add(blob(rad, l.x, floorTop + 200, (l.w ?? 200) * 1.2, 120, c, 0.06), l.flicker);
        if (outdoors) add(blob(rad, l.x, floorTop + 170, (l.w ?? 200) * 0.7, 300, c, 0.14), l.flicker); // on the wet ground
        break;
      case 'flood':
        add(blob(rad, l.x, l.y, 90, 70, c, 0.6));
        add(blob(cone, l.x, (l.y + floorTop + 60) / 2, l.radius * 0.8, floorTop + 60 - l.y, c, 0.12));
        if (outdoors) add(blob(rad, l.x, floorTop + 170, 120, 320, c, 0.12));
        break;
      case 'tunnel':
        add(blob(rad, l.x, l.y, 360, 160, c, 0.18), true);
        break;
      case 'door': {
        const s = blob(cone, l.x, floorTop + 110, (l.w ?? 160) * 1.6, 220, c, 0.08);
        add(s);
        break;
      }
      default:
        add(blob(rad, l.x, l.y, (l.w ?? 160) * 1.4, (l.h ?? 160) * 1.4, c, 0.12), l.flicker);
    }
  }

  return {
    map,
    glow,
    update(t: number) {
      for (const f of flickers) {
        // a steady hum with the odd stutter
        const n = Math.sin(t * 13 + f.seed) * Math.sin(t * 7.3 + f.seed * 2);
        const drop = Math.sin(t * 0.7 + f.seed) > 0.985 ? 0.35 : 1;
        f.s.alpha = f.base * (0.88 + 0.12 * n) * drop;
      }
    },
    destroy() {
      rt.destroy(true);
    },
  };
}
