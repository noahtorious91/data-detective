// Ambient motion: the small things that keep a scene alive while nobody is doing anything.
//
//   rain on the glass   drops bead on each window, run down it and leave a trail
//   steam               rising off the pots on a stove
//   a moth              circling a cage lamp or a pendant
//   dust                motes drifting through the light under the lamps and windows
//   drips               water falling from the ceiling into a puddle (scene.drips: x positions)
//   trains              crossing the arch at the back of a station, throwing light on the platform
//   the waterfront      glints on the water, a drifting fog bank, a ship's lights far out
//
// Everything here works out where it goes from the scene (its template, windows, props and
// lights), so a new scene gets its ambience without extra data. Sounds that belong to a moment
// (a drip landing, a train) are played from here, panned to where they happen on screen.
import { Container, Graphics, Sprite } from 'pixi.js';
import type { SceneDef } from '../engine/types';
import { tunnelArch, windowRects } from './backdrops';
import { radialTexture, type Light } from './lighting';
import { drip as dripSound, train as trainSound, type Ambience, type Surface } from '../audio/sound';


/** What the camera sees, to place sounds left or right and fade the far ones. */
export interface View {
  cx: number; // world x at the centre of the screen
  half: number; // half the screen's width, in world units
}

export interface Ambient {
  /** every layer, each with its zIndex set, to add to the world */
  layers: Container[];
  update(dt: number, view: View): void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const panAt = (x: number, v: View) => Math.max(-1, Math.min(1, (x - v.cx) / v.half));
const heardAt = (x: number, v: View) => Math.max(0.25, 1 - Math.abs(x - v.cx) / (v.half * 2.2));

/** Where steam leaves each kind of prop, as fractions of its art: x, y, and how high it rises. */
const STEAM: Record<string, [number, number, number][]> = {
  stove: [
    [0.25, 0.47, 0.16],
    [0.75, 0.45, 0.16],
    [0.55, 0.02, 0.3], // the stock pot on the hood
  ],
};

export function buildAmbient(scene: SceneDef, lights: Light[]): Ambient {
  const tpl = scene.template ?? 'street';
  const floorTop = scene.walkable.y_min - 30;
  const layers: Container[] = [];
  const parts: ((dt: number, v: View) => void)[] = [];
  const things = [...scene.hotspots, ...(scene.decor ?? [])];
  const soft = radialTexture();
  const layer = (z: number, add = false) => {
    const c = new Container();
    c.zIndex = z;
    c.eventMode = 'none';
    if (add) c.blendMode = 'add';
    layers.push(c);
    return c;
  };

  // ------------------------------------------------------------ rain running down the windows
  if (tpl === 'interior') {
    const wins = windowRects(scene);
    if (wins.length) {
      const g = new Graphics();
      layer(-6.5).addChild(g); // on the glass, behind the frame and the blinds
      type Drop = { x: number; y: number; r: number; v: number; hold: number; trail: number; wx: number; wy: number; ww: number; wh: number };
      const drops: Drop[] = [];
      const reset = (d: Drop, anywhere: boolean) => {
        d.x = d.wx + rand(6, d.ww - 6);
        d.y = d.wy + (anywhere ? rand(0, d.wh * 0.9) : rand(0, d.wh * 0.4));
        d.r = rand(1.2, 3.2);
        d.v = 0;
        d.hold = rand(0.5, 6);
        d.trail = 0;
      };
      for (const [wx, wy, ww, wh] of wins) {
        for (let i = 0; i < Math.round(ww / 7); i++) {
          const d: Drop = { x: 0, y: 0, r: 0, v: 0, hold: 0, trail: 0, wx, wy, ww, wh };
          reset(d, true);
          drops.push(d);
        }
      }
      parts.push((dt) => {
        g.clear();
        for (const d of drops) {
          if (d.hold > 0) {
            // a bead, slowly gathering until it's heavy enough to run
            d.hold -= dt;
            d.r = Math.min(3.6, d.r + dt * 0.15);
          } else {
            d.v = Math.min(d.r * 70, d.v + dt * 260);
            d.y += d.v * dt;
            d.x += Math.sin(d.y * 0.07) * 0.25;
            d.trail = Math.min(70, d.trail + d.v * dt * 0.8);
            // it catches and stops now and then, leaving the rest of its water behind
            if (Math.random() < dt * 0.5) {
              d.hold = rand(0.3, 2);
              d.v = 0;
            }
            if (d.y > d.wy + d.wh - 4) reset(d, false);
          }
          d.trail = Math.max(0, d.trail - dt * 12);
          if (d.trail > 1) g.moveTo(d.x, d.y - d.trail).lineTo(d.x, d.y).stroke({ width: d.r * 0.7, color: '#cfe6ff', alpha: 0.18 });
          g.circle(d.x, d.y, d.r).fill({ color: '#dcefff', alpha: 0.32 });
          g.circle(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.35).fill({ color: '#ffffff', alpha: 0.45 });
        }
      });
    }
  }

  // ------------------------------------------------------------ steam
  for (const h of things) {
    const spots = STEAM[h.prop ?? ''];
    if (!spots) continue;
    const box = h.w / h.h > 1 ? { w: h.h, h: h.h } : { w: h.w, h: h.w }; // art is square, fitted in the box
    const ox = h.x + (h.w - box.w) / 2;
    const oy = h.y + h.h - box.h;
    const c = layer(h.y + h.h + 0.5); // just in front of the stove
    type Puff = { s: Sprite; age: number; life: number; vx: number; x0: number; y0: number; rise: number; spin: number };
    const puffs: Puff[] = [];
    for (const [fx, fy, rise] of spots) {
      for (let i = 0; i < 9; i++) {
        const s = new Sprite(soft);
        s.anchor.set(0.5);
        s.tint = 0xe8eef8;
        c.addChild(s);
        puffs.push({ s, age: rand(0, 3), life: rand(2.2, 3.4), vx: rand(-8, 8), x0: ox + fx * box.w, y0: oy + fy * box.h, rise: rise * box.h * 1.6, spin: rand(0, 6) });
      }
    }
    parts.push((dt) => {
      for (const p of puffs) {
        p.age += dt;
        if (p.age > p.life) {
          p.age = 0;
          p.vx = rand(-10, 10);
        }
        const k = p.age / p.life;
        const size = 20 + k * 90;
        p.s.position.set(p.x0 + p.vx * p.age + Math.sin(p.age * 1.6 + p.spin) * 8 * k, p.y0 - p.rise * Math.sqrt(k));
        p.s.width = size * 1.3;
        p.s.height = size;
        p.s.alpha = 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.15));
      }
    });
  }

  // ------------------------------------------------------------ a moth at the lamp
  const lamp = lights.filter((l) => l.kind === 'cage' || l.kind === 'pendant').sort((a, b) => Math.abs(a.x - scene.width / 2) - Math.abs(b.x - scene.width / 2))[0];
  if (lamp) {
    const g = new Graphics();
    layer(-4.4).addChild(g); // in front of the fitting
    let t = rand(0, 10);
    let bump = 0;
    parts.push((dt) => {
      t += dt;
      // a loose, restless loop under the bulb, with a dart at the glass now and then
      if (bump <= 0 && Math.random() < dt * 0.35) bump = 0.35;
      bump = Math.max(0, bump - dt);
      const pull = bump > 0 ? 0.35 : 1;
      const x = lamp.x + (Math.sin(t * 2.3) * 46 + Math.sin(t * 5.1) * 14) * pull;
      const y = lamp.y + 34 + (Math.sin(t * 3.1 + 1) * 22 + Math.cos(t * 7.7) * 8) * pull;
      const flap = Math.abs(Math.sin(t * 38));
      g.clear();
      g.ellipse(x, y, 4.5, 1 + flap * 3.5).fill({ color: '#3a3226', alpha: 0.9 });
      g.ellipse(x, y, 1.6, 2.2).fill({ color: '#1a1610', alpha: 0.95 });
    });
  }

  // ------------------------------------------------------------ dust in the light
  if (tpl === 'interior') {
    const beams = lights.filter((l) => l.kind === 'pendant' || l.kind === 'cage' || l.kind === 'tube' || l.kind === 'window');
    if (beams.length) {
      const c = layer(6150, true); // over the light map, so they shine
      type Mote = { s: Sprite; x: number; y: number; vx: number; vy: number; ph: number; beam: Light };
      const motes: Mote[] = [];
      for (let i = 0; i < 14 * beams.length; i++) {
        const beam = beams[i % beams.length];
        const s = new Sprite(soft);
        s.anchor.set(0.5);
        s.width = s.height = rand(3, 7);
        s.tint = 0xfff4dc;
        c.addChild(s);
        motes.push({ s, x: beam.x + rand(-1, 1) * beam.radius * 0.35, y: rand(beam.y + 40, floorTop), vx: rand(-6, 6), vy: rand(-4, 5), ph: rand(0, 6), beam });
      }
      parts.push((dt) => {
        for (const m of motes) {
          m.ph += dt;
          m.x += (m.vx + Math.sin(m.ph * 0.7) * 5) * dt;
          m.y += (m.vy + Math.cos(m.ph * 0.5) * 3) * dt;
          const b = m.beam;
          const spread = b.radius * 0.35 * (0.4 + (m.y - b.y) / (floorTop - b.y));
          if (m.y < b.y + 30 || m.y > floorTop || Math.abs(m.x - b.x) > spread * 1.3) {
            m.x = b.x + rand(-1, 1) * spread * 0.8;
            m.y = rand(b.y + 40, floorTop);
          }
          // brightest in the middle of the beam, twinkling as they turn
          const inBeam = 1 - Math.min(1, Math.abs(m.x - b.x) / spread);
          m.s.position.set(m.x, m.y);
          m.s.alpha = 0.5 * inBeam * (0.4 + 0.6 * Math.abs(Math.sin(m.ph * 2.2)));
        }
      });
    }
  }

  // ------------------------------------------------------------ drips from the ceiling
  for (const x of scene.drips ?? []) {
    const land = floorTop + 34;
    // from the underside of a pipe overhead, or else the ceiling
    const pipe = things.find((h) => h.prop === 'pipes' && x >= h.x && x <= h.x + h.w);
    const top = pipe ? pipe.y + pipe.h - 4 : 96;
    const puddle = new Graphics();
    puddle.ellipse(x, land, 58, 9).fill({ color: '#0a0f1a', alpha: 0.28 });
    puddle.ellipse(x - 8, land - 2, 34, 3).fill({ color: '#cfe6ff', alpha: 0.1 });
    const c = layer(land - 0.5);
    c.addChild(puddle);
    const g = new Graphics();
    c.addChild(g);
    let y = top;
    let v = 0;
    let wait = rand(0.5, 3);
    let ring = -1;
    parts.push((dt, view) => {
      g.clear();
      if (wait > 0) {
        wait -= dt;
        // the next drop swelling on the pipe
        g.ellipse(x, top + 3, 2.4, 2 + 2 * (1 - Math.min(1, wait / 2))).fill({ color: '#cfe6ff', alpha: 0.6 });
      } else {
        v += 2400 * dt;
        y += v * dt;
        g.ellipse(x, y, 2, 5).fill({ color: '#dcefff', alpha: 0.7 });
        if (y >= land) {
          dripSound(panAt(x, view), heardAt(x, view));
          y = top;
          v = 0;
          wait = rand(1.8, 4.5);
          ring = 0;
        }
      }
      if (ring >= 0) {
        ring += dt * 1.6;
        g.ellipse(x, land, 6 + ring * 44, 1.5 + ring * 7).stroke({ width: 1.5, color: '#cfe6ff', alpha: 0.5 * (1 - ring) });
        if (ring < 0.25) for (const s of [-1, 1]) g.circle(x + s * (4 + ring * 40), land - 6 - Math.sin(ring * 12) * 10, 1.6).fill({ color: '#dcefff', alpha: 0.7 });
        if (ring >= 1) ring = -1;
      }
    });
  }

  // ------------------------------------------------------------ trains crossing the station
  if (tpl === 'station') {
    const arch = tunnelArch(scene);
    const c = layer(-9.5); // over the dark of the arch, under everything on the platform
    const mask = new Graphics().roundRect(arch.x, arch.top, arch.w, arch.bottom - arch.top, arch.radius).fill('#ffffff');
    c.addChild(mask);
    c.mask = mask;
    const train = new Graphics();
    c.addChild(train);
    // one carriage, drawn once, run across the arch as a strip of copies
    const CAR = 620;
    const GAP = 26;
    const base = arch.bottom - 36;
    const draw = (g: Graphics, x0: number) => {
      g.roundRect(x0, base - 250, CAR, 236, 14).fill('#2b3242');
      g.rect(x0, base - 250, CAR, 10).fill('#3d4658');
      g.rect(x0, base - 60, CAR, 8).fill('#c94a52'); // the line's stripe
      for (let k = 0; k < 6; k++) {
        const wx = x0 + 28 + k * 98;
        if (k === 2) {
          g.rect(wx, base - 210, 70, 196).fill('#1a1f2b'); // doors
          g.rect(wx + 6, base - 196, 26, 80).fill('#ffe9b8');
          g.rect(wx + 38, base - 196, 26, 80).fill('#ffe9b8');
          continue;
        }
        g.roundRect(wx, base - 200, 72, 84, 8).fill('#ffe9b8');
        g.rect(wx, base - 200, 72, 16).fill({ color: '#ffffff', alpha: 0.35 });
        // someone standing in the window, now and then
        if ((k * 7 + Math.floor(x0)) % 3 === 0) g.roundRect(wx + 24, base - 182, 22, 66, 10).fill({ color: '#3a3040', alpha: 0.8 });
      }
      g.rect(x0, base - 14, CAR, 14).fill('#11141c'); // the bogies
    };
    const CARS = 5;
    for (let i = 0; i < CARS; i++) draw(train, i * (CAR + GAP));
    train.roundRect(CARS * (CAR + GAP) - GAP, base - 230, 60, 216, 30).fill('#2b3242'); // the cab's nose
    const LENGTH = CARS * (CAR + GAP) + 40;
    train.visible = false;

    // light it throws: the headlight coming, then its windows strobing across the platform
    const glow = layer(6150, true);
    const lamp = new Sprite(soft);
    lamp.anchor.set(0.5);
    lamp.tint = 0xfff0c8;
    lamp.position.set(arch.x + arch.w / 2, arch.bottom - 120);
    lamp.width = arch.w * 1.5;
    lamp.height = 420;
    const spill = new Sprite(soft);
    spill.anchor.set(0.5);
    spill.tint = 0xffe2a8;
    spill.position.set(arch.x + arch.w / 2, floorTop + 120);
    spill.width = arch.w * 3;
    spill.height = 260;
    glow.addChild(lamp, spill);
    lamp.alpha = spill.alpha = 0;

    const APPROACH = 3.5;
    const PASS = 3.2;
    let wait = 7; // the first comes soon after you arrive
    let t = -1;
    let dir = 1;
    parts.push((dt, view) => {
      if (t < 0) {
        wait -= dt;
        if (wait > 0) return;
        t = 0;
        dir = Math.random() < 0.5 ? 1 : -1;
        const x = arch.x + arch.w / 2;
        trainSound(APPROACH, PASS, panAt(x - dir * 600, view), panAt(x + dir * 600, view), heardAt(x, view));
      }
      t += dt;
      const speed = (LENGTH + arch.w) / PASS;
      if (t < APPROACH) {
        const k = t / APPROACH;
        lamp.alpha = 0.5 * k * k;
        spill.alpha = 0.18 * k * k;
        train.visible = false;
      } else if (t < APPROACH + PASS) {
        const run = (t - APPROACH) * speed;
        train.visible = true;
        // running right, the cab leads from the left; running left, it's the other way round
        train.scale.x = dir;
        train.x = dir > 0 ? arch.x - LENGTH + run : arch.x + arch.w + LENGTH - run;
        // light through the windows, dark across the gaps between carriages
        const along = ((run - LENGTH + arch.w / 2) % (CAR + GAP) + CAR + GAP) % (CAR + GAP);
        const lit = along < CAR - 20 ? 1 : 0.45;
        lamp.alpha = 0.32 * lit;
        spill.alpha = (0.14 + 0.06 * Math.sin(t * 40)) * lit;
      } else {
        const k = Math.min(1, (t - APPROACH - PASS) / 1.5);
        lamp.alpha = 0.32 * (1 - k);
        spill.alpha = 0.14 * (1 - k);
        train.visible = false;
        if (k >= 1) {
          t = -1;
          wait = rand(28, 48);
        }
      }
    });
  }

  // ------------------------------------------------------------ the waterfront
  if (tpl === 'waterfront') {
    const waterTop = floorTop - 120;
    const g = new Graphics();
    layer(-9.6).addChild(g);
    const glints = Array.from({ length: 46 }, () => ({ x: rand(-200, scene.width + 200), y: rand(waterTop + 6, floorTop - 4), len: rand(20, 80), ph: rand(0, 6), v: rand(4, 12), col: Math.random() < 0.5 ? '#ffd27a' : Math.random() < 0.5 ? '#22e4ff' : '#ff6fd0' }));
    // a ship's lights crossing slowly far out
    let ship = rand(-400, scene.width);
    const fog = layer(-9.4);
    const banks = Array.from({ length: 4 }, (_, i) => {
      const s = new Sprite(soft);
      s.anchor.set(0.5);
      s.tint = 0xb8c7e8;
      s.width = rand(1400, 2200);
      s.height = rand(140, 220);
      s.position.set(rand(0, scene.width), waterTop - 30 + i * 40);
      s.alpha = 0.17;
      fog.addChild(s);
      return { s, v: rand(6, 14) * (i % 2 ? 1 : -1) };
    });
    parts.push((dt) => {
      g.clear();
      for (const p of glints) {
        p.ph += dt * 1.4;
        p.x += p.v * dt;
        if (p.x > scene.width + 300) p.x = -300;
        const a = Math.max(0, Math.sin(p.ph)) * 0.35;
        if (a > 0.01) g.rect(p.x, p.y, p.len * (0.6 + 0.4 * Math.sin(p.ph * 0.5)), 2).fill({ color: p.col, alpha: a });
      }
      ship += dt * 9;
      if (ship > scene.width + 400) ship = -400;
      const blink = Math.sin(performance.now() / 600) > 0.6;
      g.rect(ship, waterTop - 6, 120, 5).fill({ color: '#0a0d18', alpha: 0.8 });
      g.circle(ship + 14, waterTop - 10, 2.5).fill({ color: '#ffe2a8', alpha: 0.9 });
      g.circle(ship + 100, waterTop - 12, 2.5).fill({ color: '#ffe2a8', alpha: 0.9 });
      if (blink) g.circle(ship + 60, waterTop - 24, 3).fill({ color: '#ff4f6c', alpha: 0.95 });
      for (const b of banks) {
        b.s.x += b.v * dt;
        if (b.s.x > scene.width + 1200) b.s.x = -1200;
        if (b.s.x < -1200) b.s.x = scene.width + 1200;
      }
    });
  }

  return {
    layers,
    update(dt, view) {
      for (const p of parts) p(dt, view);
    },
  };
}

/** The bed of sound for a scene (src/audio/sound.ts), worked out from what's in it. */
export function ambienceFor(scene: SceneDef): Ambience {
  const tpl = scene.template ?? 'street';
  const has = (prop: string) => [...scene.hotspots, ...(scene.decor ?? [])].some((h) => h.prop === prop);
  if (tpl === 'street') return { rain: 'outside' };
  if (tpl === 'waterfront') return { rain: 'outside', water: true };
  if (tpl === 'station') return { rain: 'far', underground: true, hum: ['tube'] };
  const hum: Ambience['hum'] = [scene.wall === 'tile' || scene.fixture === 'tube' ? 'tube' : 'mains'];
  if (has('fridge') || has('vending_machine')) hum.push('fridge');
  return { rain: windowRects(scene).length ? 'window' : 'far', hum, sizzle: has('stove') };
}

/** The sound a footstep makes in this scene. */
export function surfaceFor(scene: SceneDef): Surface {
  const tpl = scene.template ?? 'street';
  if (tpl === 'station') return 'tiles';
  if (tpl === 'waterfront') return 'pier';
  if (tpl === 'street') return 'street';
  return scene.floor ?? 'boards';
}
