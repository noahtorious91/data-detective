// A generated character figure brought to life with a mesh rig. The single full-body image
// (art/characters/<id>/scene.webp) is laid over grids of vertices that follow the bones near
// them, so the picture bends rather than being swapped for drawn parts:
//
//   body   everything above the hem: torso turning about the hips, head about the neck, arms
//          about the shoulders. Between the hips and the hem (a coat, the tops of the thighs)
//          the image bends smoothly with the legs, so a coat sways instead of tearing.
//   legs   below the hem the image is cut down the line between the feet into two meshes, one
//          per leg, so the legs part with the background showing between them (stretching a
//          strip of picture between two legs smears it). Each swings about the hip and bends
//          again at the knee. The front leg is drawn over the back one; the body over both.
//
// Joint positions come from art/characters/<id>/rig.yaml (pixels on the image), placed by hand
// with tools/art/rig.py. Walking strides with bent knees, swings the arms and bobs; idle
// breathes and shifts its weight; talking nods and gestures.
import { Container, Graphics, Mesh, MeshGeometry, type Texture } from 'pixi.js';
import type { FigureRig } from '../engine/types';
import type { RigDef } from './rig';
import { rigHeight, type Actor } from './cutout';

export type { FigureRig };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rot = (x: number, y: number, cx: number, cy: number, a: number): [number, number] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
};

/** Pose angles in radians. Positive turns clockwise on screen, so a hanging limb swings back. */
interface Pose {
  torso: number;
  head: number;
  thighBack: number;
  thighFront: number;
  shinBack: number; // relative to the thigh
  shinFront: number;
  arm: number;
  breath: number; // chest rise, in image pixels
  lift: number; // whole body, in image pixels (negative is up)
}
const REST: Pose = { torso: 0, head: 0, thighBack: 0, thighFront: 0, shinBack: 0, shinFront: 0, arm: 0, breath: 0, lift: 0 };

type Part = 'body' | 'back' | 'front';

interface Skin {
  part: Part;
  mesh: Mesh;
  rest: Float32Array;
  leg: Float32Array; // body only: 0 above the hips, 1 at the hem
  side: Float32Array; // body only: 0 back leg, 1 front leg
  shin: Float32Array;
  head: Float32Array;
  arm: Float32Array;
  armIndex: Uint8Array;
}

/**
 * A grid of vertices over part of the image: rows from y0 to y1, each row running between
 * left(y) and right(y), with texture coordinates to match, so at rest it shows the image exactly.
 */
function grid(texture: Texture, y0: number, y1: number, left: (y: number) => number, right: (y: number) => number, cols: number, rows: number): Mesh {
  const W = texture.width;
  const H = texture.height;
  const positions = new Float32Array((cols + 1) * (rows + 1) * 2);
  const uvs = new Float32Array(positions.length);
  const indices = new Uint32Array(cols * rows * 6);
  let p = 0;
  for (let r = 0; r <= rows; r++) {
    const y = lerp(y0, y1, r / rows);
    const a = left(y);
    const b = right(y);
    for (let c = 0; c <= cols; c++) {
      const x = lerp(a, b, c / cols);
      positions[p] = x;
      positions[p + 1] = y;
      uvs[p] = x / W;
      uvs[p + 1] = y / H;
      p += 2;
    }
  }
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      indices.set([a, b, a + 1, a + 1, b, b + 1], i);
      i += 6;
    }
  }
  return new Mesh({ geometry: new MeshGeometry({ positions, uvs, indices }), texture });
}

export class FigurePuppet implements Actor {
  root = new Container();
  anim = 'idle';
  def: { feet: number };
  private body = new Container();
  private skins: Skin[] = [];
  private pose: Pose = { ...REST };
  private time = Math.random() * 10;
  private phase = 0;
  private W: number;
  private H: number;
  private coat: boolean;

  constructor(texture: Texture, rig: RigDef, private fig: FigureRig) {
    this.def = { feet: rig.feet };
    const height = rigHeight(rig);
    const shadow = new Graphics().ellipse(0, rig.feet, height * 0.16, height * 0.025).fill({ color: '#000000', alpha: 0.35 });
    this.root.addChild(shadow);
    const W = (this.W = texture.width);
    const H = (this.H = texture.height);
    this.body.scale.set(height / H);
    this.body.pivot.set(W / 2, H);
    this.body.position.set(0, rig.feet);
    this.root.addChild(this.body);

    const biped = fig.kind === 'biped';
    const [hx, hy] = fig.hip ?? [W / 2, H * 0.52];
    const hem = fig.hem ?? hy + H * 0.08;
    const [fb, ff] = fig.feet ?? [W * 0.4, W * 0.6];
    // a long coat hides the thighs, so the legs swing mostly from the knee down
    this.coat = hem - hy > H * 0.15;
    const split = (y: number) => lerp(hx, (fb + ff) / 2, Math.max(0, (y - hy) / (H - hy)));
    if (biped) {
      this.skins.push(this.skin('back', grid(texture, hem - 4, H, () => 0, split, 6, 16)));
      this.skins.push(this.skin('front', grid(texture, hem - 4, H, split, () => W, 6, 16)));
    }
    this.skins.push(this.skin('body', grid(texture, 0, biped ? hem + 2 : H, () => 0, () => W, 14, 34)));
    for (const s of this.skins) {
      s.mesh.tint = 0xeef0f6;
      this.body.addChild(s.mesh);
    }
  }

  private skin(part: Part, mesh: Mesh): Skin {
    const fig = this.fig;
    const { W, H } = this;
    const rest = Float32Array.from(mesh.geometry.getBuffer('aPosition').data as Float32Array);
    const n = rest.length / 2;
    const [hx, hy] = fig.hip ?? [W / 2, H * 0.52];
    const [, ny] = fig.neck ?? [W / 2, H * 0.16];
    const knee = fig.knee ?? H * 0.76;
    const hem = fig.hem ?? hy + H * 0.08;
    const [fb, ff] = fig.feet ?? [W * 0.4, W * 0.6];
    const s: Skin = { part, mesh, rest, leg: new Float32Array(n), side: new Float32Array(n), shin: new Float32Array(n), head: new Float32Array(n), arm: new Float32Array(n), armIndex: new Uint8Array(n) };
    for (let i = 0; i < n; i++) {
      const x = rest[i * 2];
      const y = rest[i * 2 + 1];
      s.shin[i] = smooth(knee - H * 0.05, knee + H * 0.03, y);
      if (part !== 'body') continue;
      s.leg[i] = smooth(hy - H * 0.03, hem, y);
      // between the hips and the hem the legs blend into each other, meeting the cut at the hem
      const split = lerp(hx, (fb + ff) / 2, Math.max(0, (y - hy) / (H - hy)));
      const gap = Math.max(1.5, W * 0.06 * (1 - smooth(hy, hem, y)));
      s.side[i] = smooth(split - gap, split + gap, x);
      s.head[i] = 1 - smooth(ny - H * 0.03, ny + H * 0.03, y);
      let best = 0;
      (fig.arms ?? []).forEach((a, j) => {
        const [sx, sy] = a.shoulder;
        const [ex, ey] = a.hand;
        const dx = ex - sx;
        const dy = ey - sy;
        const t = Math.max(0, Math.min(1, ((x - sx) * dx + (y - sy) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(x - (sx + dx * t), y - (sy + dy * t));
        // inside the band, fading in from the shoulder so the joint stays attached
        const w = (1 - smooth(a.width * 0.5, a.width * 0.5 + 24, d)) * smooth(0, 0.3, t);
        if (w > best) {
          best = w;
          s.armIndex[i] = j;
        }
      });
      s.arm[i] = best;
    }
    return s;
  }

  private target(t: number): Pose {
    if (this.anim === 'walk') {
      const p = this.phase;
      const s = Math.sin(p);
      const c = Math.cos(p);
      // in a long coat the stride comes from the knees; in trousers from the hips
      const thigh = this.coat ? 0.07 : 0.24;
      const swing = this.coat ? 0.3 : 0.06;
      return {
        torso: 0.045 + Math.sin(2 * p) * 0.012, // lean into the walk
        head: -Math.sin(2 * p) * 0.015,
        thighFront: -thigh * s, // forward is anticlockwise for a hanging limb
        thighBack: thigh * s,
        shinFront: -swing * s + 0.42 * Math.max(0, c), // the knee bends as the leg swings through
        shinBack: swing * s + 0.42 * Math.max(0, -c),
        arm: 0.3 * s, // arms swing against the legs
        breath: 0,
        lift: -8 * Math.abs(c), // highest as the legs pass
      };
    }
    if (this.anim === 'talk') {
      return {
        ...REST,
        torso: 0.015 + Math.sin(t * 2.3) * 0.012,
        head: Math.sin(t * 5.2) * 0.045 + Math.sin(t * 1.7) * 0.02,
        arm: -0.16 - Math.max(0, Math.sin(t * 1.6)) * 0.2, // a small gesture
        breath: Math.sin(t * 2.4) * 2,
      };
    }
    return {
      ...REST,
      torso: Math.sin(t * 0.9) * 0.012,
      head: Math.sin(t * 0.6) * 0.025,
      arm: Math.sin(t * 1.1) * 0.03,
      breath: Math.sin(t * 2.1) * 3,
      thighFront: Math.sin(t * 0.45) * 0.012, // weight shifting from foot to foot
      thighBack: -Math.sin(t * 0.45) * 0.012,
    };
  }

  update(dt: number) {
    this.time += dt;
    if (this.anim === 'walk') this.phase += dt * 8.5;
    const want = this.target(this.time);
    const k = Math.min(1, dt * 12);
    for (const key of Object.keys(want) as (keyof Pose)[]) this.pose[key] = lerp(this.pose[key], want[key], k);
    if (this.fig.kind === 'biped') for (const s of this.skins) this.deform(s);
    this.body.position.y = this.def.feet + this.pose.lift * this.body.scale.y;
  }

  private deform(s: Skin) {
    const P = this.pose;
    const fig = this.fig;
    const H = this.H;
    const [hx, hy] = fig.hip!;
    const [nx, ny] = fig.neck!;
    const knee = fig.knee ?? H * 0.76;
    const [fb, ff] = fig.feet!;
    const buf = s.mesh.geometry.getBuffer('aPosition');
    const out = buf.data as Float32Array;
    const [nx2, ny2] = rot(nx, ny, hx, hy, P.torso);
    const shoulders = (fig.arms ?? []).map((a) => rot(a.shoulder[0], a.shoulder[1], hx, hy, P.torso));
    // each knee, carried round by its thigh
    const kneeAt = (footX: number, thigh: number) => rot(hx + (footX - hx) * ((knee - hy) / (H - hy)), knee, hx, hy, thigh);
    const kb = kneeAt(fb, P.thighBack);
    const kf = kneeAt(ff, P.thighFront);
    for (let i = 0; i < out.length / 2; i++) {
      const x = s.rest[i * 2];
      let y = s.rest[i * 2 + 1];
      let px: number;
      let py: number;
      if (s.part === 'body') {
        if (y < hy) y -= Math.min(1, (hy - y) / (hy * 0.7)) * P.breath; // the chest rises
        [px, py] = rot(x, y, hx, hy, P.torso);
        const hw = s.head[i];
        if (hw > 0) {
          const [x2, y2] = rot(px, py, nx2, ny2, P.head);
          px = lerp(px, x2, hw);
          py = lerp(py, y2, hw);
        }
        const aw = s.arm[i];
        if (aw > 0) {
          const [sx, sy] = shoulders[s.armIndex[i]];
          const [x2, y2] = rot(px, py, sx, sy, P.arm);
          px = lerp(px, x2, aw);
          py = lerp(py, y2, aw);
        }
        const lw = s.leg[i];
        if (lw > 0) {
          const [bx, by] = rot(x, y, hx, hy, P.thighBack);
          const [fx, fy] = rot(x, y, hx, hy, P.thighFront);
          const side = s.side[i];
          px = lerp(px, lerp(bx, fx, side), lw);
          py = lerp(py, lerp(by, fy, side), lw);
        }
      } else {
        const front = s.part === 'front';
        [px, py] = rot(x, y, hx, hy, front ? P.thighFront : P.thighBack);
        const sw = s.shin[i];
        if (sw > 0) {
          const [kx, ky] = front ? kf : kb;
          const [x2, y2] = rot(px, py, kx, ky, front ? P.shinFront : P.shinBack);
          px = lerp(px, x2, sw);
          py = lerp(py, y2, sw);
        }
      }
      out[i * 2] = px;
      out[i * 2 + 1] = py;
    }
    buf.update();
  }
}
