// Cut-out (puppet) character rigs, defined as data and animated in code.
// Each part is a shape with a pivot (joint) and a parent. Animations are keyframed rotations.
// Placeholder art draws flat shapes; final AI-generated part images will replace `draw` 1:1.
import { Container, Graphics } from 'pixi.js';

export interface PartDef {
  id: string;
  parent?: string;
  /** joint position relative to parent's joint */
  at: [number, number];
  /** rectangle relative to this part's own joint: x, y, w, h */
  rect: [number, number, number, number];
  color: string;
  radius?: number;
  z?: number;
}

export interface RigDef {
  id: string;
  parts: PartDef[];
  /** anim name -> part id -> [t (0..1), radians][] */
  anims: Record<string, { duration: number; tracks: Record<string, [number, number][]> }>;
  accent: string;
  /** distance from the rig origin (hips) down to the soles */
  feet: number;
}

function humanoid(id: string, coat: string, skin: string, accent: string, opts: { tall?: number; hair?: string } = {}): RigDef {
  const t = opts.tall ?? 1;
  const leg = 110 * t;
  return {
    id,
    accent,
    feet: leg + 6,
    parts: [
      { id: 'hips', at: [0, 0], rect: [-26, -10, 52, 24], color: coat, z: 3 },
      { id: 'legBackU', parent: 'hips', at: [-6, 8], rect: [-11, 0, 22, leg / 2], color: '#1d2235', z: 1 },
      { id: 'legBackL', parent: 'legBackU', at: [0, leg / 2], rect: [-10, 0, 20, leg / 2], color: '#1d2235', z: 1 },
      { id: 'footBack', parent: 'legBackL', at: [0, leg / 2], rect: [-8, -6, 30, 12], color: '#0c0f1a', z: 1 },
      { id: 'legFrontU', parent: 'hips', at: [6, 8], rect: [-11, 0, 22, leg / 2], color: '#262c44', z: 4 },
      { id: 'legFrontL', parent: 'legFrontU', at: [0, leg / 2], rect: [-10, 0, 20, leg / 2], color: '#262c44', z: 4 },
      { id: 'footFront', parent: 'legFrontL', at: [0, leg / 2], rect: [-8, -6, 30, 12], color: '#0c0f1a', z: 4 },
      { id: 'torso', parent: 'hips', at: [0, -6], rect: [-30, -110 * t, 60, 116 * t], color: coat, radius: 10, z: 3 },
      { id: 'armBackU', parent: 'torso', at: [-4, -100 * t], rect: [-9, 0, 18, 52], color: coat, z: 2 },
      { id: 'armBackL', parent: 'armBackU', at: [0, 50], rect: [-8, 0, 16, 48], color: coat, z: 2 },
      { id: 'head', parent: 'torso', at: [4, -112 * t], rect: [-22, -50, 46, 52], color: skin, radius: 18, z: 5 },
      { id: 'hair', parent: 'head', at: [0, -40], rect: [-24, -14, 44, 22], color: opts.hair ?? '#141626', radius: 8, z: 6 },
      { id: 'mouth', parent: 'head', at: [14, -14], rect: [-5, -2, 10, 4], color: '#4a1f2a', z: 6 },
      { id: 'armFrontU', parent: 'torso', at: [6, -100 * t], rect: [-9, 0, 18, 52], color: coat, z: 6 },
      { id: 'armFrontL', parent: 'armFrontU', at: [0, 50], rect: [-8, 0, 16, 48], color: coat, z: 6 },
      { id: 'trim', parent: 'torso', at: [0, -60 * t], rect: [-30, 0, 60, 6], color: accent, z: 4 },
    ],
    anims: {
      idle: {
        duration: 2.4,
        tracks: {
          torso: [[0, 0], [0.5, 0.025], [1, 0]],
          head: [[0, 0], [0.5, -0.04], [1, 0]],
          armFrontU: [[0, 0.06], [0.5, 0.1], [1, 0.06]],
          armBackU: [[0, -0.06], [0.5, -0.1], [1, -0.06]],
        },
      },
      walk: {
        duration: 0.8,
        tracks: {
          legFrontU: [[0, 0.45], [0.5, -0.45], [1, 0.45]],
          legFrontL: [[0, 0.05], [0.25, 0.6], [0.5, 0.05], [1, 0.05]],
          legBackU: [[0, -0.45], [0.5, 0.45], [1, -0.45]],
          legBackL: [[0, 0.05], [0.5, 0.05], [0.75, 0.6], [1, 0.05]],
          armFrontU: [[0, -0.4], [0.5, 0.4], [1, -0.4]],
          armBackU: [[0, 0.4], [0.5, -0.4], [1, 0.4]],
          armFrontL: [[0, -0.3], [0.5, -0.1], [1, -0.3]],
          torso: [[0, 0.06], [0.5, 0.06], [1, 0.06]],
        },
      },
      talk: {
        duration: 1.2,
        tracks: {
          head: [[0, 0], [0.3, 0.06], [0.6, -0.03], [1, 0]],
          armFrontU: [[0, -0.2], [0.4, -0.9], [0.7, -0.6], [1, -0.2]],
          armFrontL: [[0, -0.2], [0.4, -0.9], [1, -0.2]],
        },
      },
    },
  };
}

function bot(id: string): RigDef {
  return {
    id,
    accent: '#5ff2ff',
    feet: 36,
    parts: [
      { id: 'hips', at: [0, 0], rect: [-50, -10, 100, 30], color: '#30364a', radius: 8, z: 2 },
      { id: 'torso', parent: 'hips', at: [0, -6], rect: [-56, -110, 112, 110], color: '#454c66', radius: 14, z: 3 },
      { id: 'head', parent: 'torso', at: [0, -100], rect: [-40, -30, 80, 56], color: '#0b2530', radius: 8, z: 4 },
      { id: 'mouth', parent: 'head', at: [0, 4], rect: [-16, -3, 32, 6], color: '#5ff2ff', z: 5 },
      { id: 'armFrontU', parent: 'torso', at: [50, -70], rect: [-6, 0, 12, 60], color: '#8a90a8', z: 5 },
      { id: 'armBackU', parent: 'torso', at: [-50, -70], rect: [-6, 0, 12, 60], color: '#8a90a8', z: 1 },
      { id: 'legFrontU', parent: 'hips', at: [30, 16], rect: [-14, 0, 28, 20], color: '#1a1d29', radius: 10, z: 3 },
      { id: 'legBackU', parent: 'hips', at: [-30, 16], rect: [-14, 0, 28, 20], color: '#1a1d29', radius: 10, z: 3 },
    ],
    anims: {
      idle: { duration: 0.7, tracks: { head: [[0, -0.04], [0.5, 0.04], [1, -0.04]], armFrontU: [[0, 0.2], [0.5, -0.3], [1, 0.2]] } },
      walk: { duration: 0.5, tracks: { torso: [[0, -0.05], [0.5, 0.05], [1, -0.05]] } },
      talk: { duration: 0.4, tracks: { head: [[0, -0.08], [0.5, 0.08], [1, -0.08]], armBackU: [[0, 0.5], [0.5, -0.5], [1, 0.5]] } },
    },
  };
}

export const RIGS: Record<string, RigDef> = {
  juno: humanoid('juno', '#2b3350', '#c9a48a', '#22e4ff', { tall: 1.08, hair: '#0d0f1c' }),
  mags: humanoid('mags', '#4a3a2a', '#8d5a3b', '#ffb347', { hair: '#1a120c' }),
  dex: humanoid('dex', '#2f4a2a', '#d8b08c', '#9fe870', { tall: 0.95, hair: '#5a3a1a' }),
  tully: humanoid('tully', '#6b2a4a', '#b07a55', '#ffc76b', { tall: 1.02, hair: '#22160f' }),
  wren: humanoid('wren', '#3a2240', '#e0b896', '#ff2bd6', { tall: 0.98 }),
  generic: humanoid('generic', '#2a2f3f', '#a98872', '#6b7392', { hair: '#2a2a2a' }),
  p7: bot('p7'),
};

/** A live, animatable instance of a rig. */
export class Puppet {
  root = new Container();
  private nodes = new Map<string, Container>();
  private time = 0;
  anim = 'idle';

  constructor(public def: RigDef) {
    // Build every node, then parent them. Draw order is flattened by z onto one layer
    // so limbs behind the torso render behind it.
    const flat = new Container();
    flat.sortableChildren = true;
    this.root.addChild(flat);
    for (const p of def.parts) {
      const c = new Container();
      const g = new Graphics();
      const [x, y, w, h] = p.rect;
      (p.radius ? g.roundRect(x, y, w, h, p.radius) : g.rect(x, y, w, h)).fill(p.color).stroke({ width: 3, color: '#05060c', alpha: 0.85 });
      c.addChild(g);
      c.zIndex = p.z ?? 0;
      this.nodes.set(p.id, c);
    }
    // Parent transforms are applied manually in update() so the flat z-order is kept.
    for (const p of def.parts) flat.addChild(this.nodes.get(p.id)!);
    this.update(0);
  }

  update(dt: number) {
    this.time += dt;
    const a = this.def.anims[this.anim] ?? this.def.anims.idle;
    const phase = (this.time % a.duration) / a.duration;
    const rot = (id: string) => sample(a.tracks[id], phase);
    // Forward kinematics: walk the hierarchy and place each part in rig space.
    const world = new Map<string, { x: number; y: number; r: number }>();
    for (const p of this.def.parts) {
      const parent = p.parent ? world.get(p.parent) : { x: 0, y: 0, r: 0 };
      const pr = parent?.r ?? 0;
      const px = parent?.x ?? 0;
      const py = parent?.y ?? 0;
      const [ax, ay] = p.at;
      const x = px + ax * Math.cos(pr) - ay * Math.sin(pr);
      const y = py + ax * Math.sin(pr) + ay * Math.cos(pr);
      const r = pr + rot(p.id);
      world.set(p.id, { x, y, r });
      const node = this.nodes.get(p.id)!;
      node.position.set(x, y);
      node.rotation = r;
    }
    // Lip sync placeholder: mouth shape swaps while talking.
    const mouth = this.nodes.get('mouth');
    if (mouth) mouth.scale.y = this.anim === 'talk' ? 1 + 2.2 * Math.abs(Math.sin(this.time * 14)) : 1;
  }
}

function sample(track: [number, number][] | undefined, t: number): number {
  if (!track?.length) return 0;
  for (let i = 0; i < track.length - 1; i++) {
    const [t0, v0] = track[i];
    const [t1, v1] = track[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0 || 1);
      const e = k * k * (3 - 2 * k); // smoothstep
      return v0 + (v1 - v0) * e;
    }
  }
  return track[track.length - 1][1];
}
