// Cut-out (puppet) character rigs, defined as data and animated in code.
//
// Each rig is a list of parts: a shape, a joint (pivot) relative to its parent, and a draw
// order. Animations are keyframed joint rotations. Faces have eyes that blink and six mouth
// shapes that swap while a character's line is typing out (simple lip sync).
//
// The shapes here are placeholder art built from the art bible's signature details. When the
// AI-generated part images arrive, each part's `draw` is replaced by a sprite of that part;
// joints, draw order and animations stay the same.
import { Container, Graphics } from 'pixi.js';

const INK = '#05060c';

export interface PartDef {
  id: string;
  parent?: string;
  /** joint position relative to the parent's joint */
  at: [number, number];
  /** draws the part around its own joint */
  draw: (g: Graphics) => void;
  z: number;
}

export interface RigDef {
  id: string;
  parts: PartDef[];
  /** anim name -> part id -> [t (0..1), radians][] */
  anims: Record<string, { duration: number; tracks: Record<string, [number, number][]> }>;
  accent: string;
  /** distance from the rig origin (hips) down to the soles */
  feet: number;
  /** draws one mouth shape; null for rigs without a mouth part */
  mouth: ((g: Graphics, shape: Mouth) => void) | null;
  /** eye part ids that blink */
  eyes: string[];
}

export type Mouth = 'rest' | 'A' | 'E' | 'O' | 'M' | 'F';
const TALK_SHAPES: Mouth[] = ['A', 'E', 'O', 'M', 'F', 'A', 'O', 'rest'];

const box = (x: number, y: number, w: number, h: number, color: string, r = 0, stroke = 3) => (g: Graphics) => {
  (r ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h)).fill(color).stroke({ width: stroke, color: INK, alpha: 0.9 });
};

type HairStyle = 'undercut' | 'crop' | 'curls' | 'bun' | 'swept';
type Extra = 'deck' | 'longcoat' | 'headset' | 'clipboard' | 'rolled' | 'stripes' | 'helmet' | 'apron' | 'loudshirt' | 'chopsticks' | 'hood';

interface HumanOpts {
  coat: string;
  pants: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  accent: string;
  tall?: number;
  slim?: boolean;
  extras?: Extra[];
  jitter?: boolean;
}

function hairDraw(style: HairStyle, color: string) {
  return (g: Graphics) => {
    switch (style) {
      case 'undercut':
        // shaved sides, long swept top that falls toward the face
        g.roundRect(-24, -54, 44, 16, 7).fill(color).stroke({ width: 3, color: INK });
        g.poly([2, -52, 30, -46, 24, -36, 6, -42]).fill(color).stroke({ width: 3, color: INK });
        g.rect(-22, -40, 10, 14).fill({ color, alpha: 0.45 });
        break;
      case 'curls':
        for (const [x, y] of [[-18, -48], [-6, -54], [8, -54], [18, -48], [-22, -36], [-14, -40]]) g.circle(x, y, 9).fill(color).stroke({ width: 2.5, color: INK });
        break;
      case 'bun':
        g.circle(-14, -58, 9).fill(color).stroke({ width: 3, color: INK });
        g.roundRect(-24, -54, 46, 14, 7).fill(color).stroke({ width: 3, color: INK });
        break;
      case 'swept':
        g.poly([-24, -40, -20, -56, 10, -58, 26, -48, 18, -44, -10, -46]).fill(color).stroke({ width: 3, color: INK });
        break;
      default:
        g.roundRect(-24, -55, 46, 16, 8).fill(color).stroke({ width: 3, color: INK });
    }
  };
}

function humanoid(id: string, o: HumanOpts): RigDef {
  const t = o.tall ?? 1;
  const leg = 110 * t;
  const w = o.slim ? 0.86 : 1;
  const ex = new Set(o.extras ?? []);
  const sleeve = o.coat;
  const forearm = ex.has('rolled') ? o.skin : sleeve;
  const parts: PartDef[] = [
    { id: 'hips', at: [0, 0], draw: box(-26 * w, -10, 52 * w, 24, o.pants, 6), z: 3 },
    { id: 'legBackU', parent: 'hips', at: [-6, 8], draw: box(-11, 0, 22, leg / 2, o.pants, 4), z: 1 },
    { id: 'legBackL', parent: 'legBackU', at: [0, leg / 2], draw: box(-10, 0, 20, leg / 2, o.pants, 4), z: 1 },
    { id: 'footBack', parent: 'legBackL', at: [0, leg / 2], draw: box(-9, -6, 31, 12, '#0c0f1a', 4), z: 1 },
    { id: 'legFrontU', parent: 'hips', at: [6, 8], draw: box(-11, 0, 22, leg / 2, o.pants, 4), z: 4 },
    { id: 'legFrontL', parent: 'legFrontU', at: [0, leg / 2], draw: box(-10, 0, 20, leg / 2, o.pants, 4), z: 4 },
    { id: 'footFront', parent: 'legFrontL', at: [0, leg / 2], draw: box(-9, -6, 31, 12, '#0c0f1a', 4), z: 4 },
    {
      id: 'torso',
      parent: 'hips',
      at: [0, -6],
      draw: (g) => {
        box(-30 * w, -112 * t, 60 * w, 118 * t, o.coat, 12)(g);
        // lapel and collar line
        g.moveTo(6, -110 * t).lineTo(-4, -60 * t).stroke({ width: 3, color: INK, alpha: 0.6 });
        if (ex.has('loudshirt')) {
          for (let i = 0; i < 14; i++) g.circle(-22 * w + (i % 4) * 14, -100 * t + Math.floor(i / 4) * 24, 4).fill('#ffd23f');
        }
      },
      z: 3,
    },
    { id: 'neck', parent: 'torso', at: [4, -110 * t], draw: box(-7, -6, 14, 10, o.skin, 3, 2), z: 4 },
    { id: 'armBackU', parent: 'torso', at: [-4, -100 * t], draw: box(-9, 0, 18, 52, sleeve, 6), z: 2 },
    { id: 'armBackL', parent: 'armBackU', at: [0, 50], draw: box(-8, 0, 16, 46, forearm, 6), z: 2 },
    { id: 'handBack', parent: 'armBackL', at: [0, 48], draw: (g) => void g.circle(0, 4, 8).fill(o.skin).stroke({ width: 2.5, color: INK }), z: 2 },
    {
      id: 'head',
      parent: 'torso',
      at: [4, -114 * t],
      draw: (g) => {
        g.roundRect(-22, -50, 46, 54, 20).fill(o.skin).stroke({ width: 3, color: INK });
        g.poly([22, -26, 30, -16, 22, -12]).fill(o.skin).stroke({ width: 2.5, color: INK }); // nose
        g.ellipse(-12, -22, 4, 6).fill({ color: '#000000', alpha: 0.18 }); // ear, a soft shadow so it never reads as an eye
      },
      z: 5,
    },
    { id: 'hair', parent: 'head', at: [0, 0], draw: hairDraw(o.hairStyle, o.hair), z: 6 },
    { id: 'eyeFar', parent: 'head', at: [6, -30], draw: (g) => void g.ellipse(0, 0, 3.2, 4.2).fill('#f4f6ff').circle(1, 0, 2).fill('#141626'), z: 6 },
    { id: 'eyeNear', parent: 'head', at: [16, -30], draw: (g) => void g.ellipse(0, 0, 4, 5).fill('#f4f6ff').circle(1.5, 0.3, 2.6).fill('#141626'), z: 6 },
    { id: 'brow', parent: 'head', at: [11, -38], draw: (g) => void g.moveTo(-8, 1).lineTo(10, -1).stroke({ width: 3.5, color: o.hair, cap: 'round' }), z: 7 },
    { id: 'mouth', parent: 'head', at: [15, -12], draw: () => {}, z: 7 },
    { id: 'armFrontU', parent: 'torso', at: [6, -100 * t], draw: box(-9, 0, 18, 52, sleeve, 6), z: 8 },
    { id: 'armFrontL', parent: 'armFrontU', at: [0, 50], draw: box(-8, 0, 16, 46, forearm, 6), z: 8 },
    { id: 'handFront', parent: 'armFrontL', at: [0, 48], draw: (g) => void g.circle(0, 4, 8).fill(o.skin).stroke({ width: 2.5, color: INK }), z: 8 },
    { id: 'trim', parent: 'torso', at: [0, -62 * t], draw: (g) => void g.rect(-30 * w, 0, 60 * w, 6).fill(o.accent), z: 4 },
  ];

  if (ex.has('longcoat')) {
    // A long rain-soaked trench coat: a tail that swings behind the legs.
    parts.push({
      id: 'coatTail',
      parent: 'hips',
      at: [0, 0],
      draw: (g) => void g.poly([-31, -6, 29, -6, 34, leg * 0.82, -38, leg * 0.86]).fill(o.coat).stroke({ width: 3, color: INK }),
      z: 2,
    });
    parts.push({
      id: 'coatSheen',
      parent: 'coatTail',
      at: [0, 0],
      draw: (g) => void g.moveTo(18, 6).lineTo(24, leg * 0.75).stroke({ width: 2, color: o.accent, alpha: 0.6 }),
      z: 2,
    });
  }
  if (ex.has('deck')) {
    // Cyberdeck strapped to the forearm, screen glowing.
    parts.push({
      id: 'deck',
      parent: 'armFrontL',
      at: [0, 16],
      draw: (g) => {
        g.roundRect(-13, -2, 26, 22, 4).fill('#0b1a2a').stroke({ width: 2.5, color: INK });
        g.rect(-9, 2, 18, 12).fill({ color: o.accent, alpha: 0.9 });
        g.rect(-9, 2, 18, 12).stroke({ width: 6, color: o.accent, alpha: 0.25 });
      },
      z: 9,
    });
  }
  if (ex.has('headset')) {
    parts.push({
      id: 'headset',
      parent: 'head',
      at: [0, 0],
      draw: (g) => {
        g.arc(-2, -26, 26, Math.PI * 1.05, Math.PI * 1.95).stroke({ width: 4, color: '#1d2235' });
        g.roundRect(-12, -32, 12, 18, 4).fill('#1d2235').stroke({ width: 2, color: INK });
        g.moveTo(-6, -16).quadraticCurveTo(4, -2, 18, -8).stroke({ width: 2.5, color: o.accent });
      },
      z: 7,
    });
  }
  if (ex.has('clipboard')) {
    parts.push({
      id: 'clipboard',
      parent: 'handFront',
      at: [4, 0],
      draw: (g) => {
        g.roundRect(-4, -26, 30, 40, 4).fill('#1a2133').stroke({ width: 2.5, color: INK });
        g.rect(0, -20, 22, 28).fill({ color: o.accent, alpha: 0.75 });
      },
      z: 9,
    });
  }
  if (ex.has('stripes')) {
    parts.push({
      id: 'stripes',
      parent: 'torso',
      at: [0, 0],
      draw: (g) => {
        g.rect(-30 * w, -96 * t, 60 * w, 5).fill('#e8f4ff');
        g.rect(-30 * w, -40 * t, 60 * w, 5).fill('#e8f4ff');
      },
      z: 4,
    });
  }
  if (ex.has('helmet')) {
    parts.push({
      id: 'helmet',
      parent: 'torso',
      at: [-30, -78 * t],
      draw: (g) => {
        g.arc(0, 0, 20, Math.PI * 0.5, Math.PI * 1.5).fill(o.accent).stroke({ width: 3, color: INK });
        g.rect(-4, -18, 6, 36).fill(o.accent);
        g.moveTo(-12, -6).lineTo(-12, 8).stroke({ width: 3, color: '#ffffff', alpha: 0.7 });
      },
      z: 2,
    });
  }
  if (ex.has('apron')) {
    parts.push({
      id: 'apron',
      parent: 'torso',
      at: [0, 0],
      draw: (g) => {
        g.roundRect(-22 * w, -84 * t, 44 * w, 100 * t, 6).fill('#e8e2d0').stroke({ width: 3, color: INK });
        g.moveTo(-22 * w, -60 * t).lineTo(-30 * w, -64 * t).stroke({ width: 3, color: '#e8e2d0' });
        g.circle(0, -30 * t, 7).fill({ color: o.accent, alpha: 0.6 }); // noodle-steam glow spot
      },
      z: 4,
    });
  }
  if (ex.has('chopsticks')) {
    parts.push({
      id: 'chopsticks',
      parent: 'head',
      at: [-6, -40],
      draw: (g) => {
        g.moveTo(-14, -14).lineTo(10, 10).stroke({ width: 3, color: '#d8b35a', cap: 'round' });
        g.moveTo(-10, -18).lineTo(13, 6).stroke({ width: 3, color: '#d8b35a', cap: 'round' });
      },
      z: 5,
    });
  }
  if (ex.has('hood')) {
    parts.push({ id: 'hood', parent: 'torso', at: [-10, -108 * t], draw: (g) => void g.roundRect(-26, -8, 34, 22, 10).fill(o.coat).stroke({ width: 3, color: INK }), z: 4 });
  }

  const idle = o.jitter
    ? { duration: 0.9, tracks: { torso: [[0, 0.02], [0.5, 0.06], [1, 0.02]], head: [[0, -0.06], [0.25, 0.05], [0.5, -0.04], [0.75, 0.06], [1, -0.06]], armFrontU: [[0, 0.1], [0.5, 0.25], [1, 0.1]], armBackU: [[0, -0.06], [0.5, -0.12], [1, -0.06]] } as Record<string, [number, number][]> }
    : {
        duration: 2.6,
        tracks: {
          torso: [[0, 0], [0.5, 0.025], [1, 0]],
          head: [[0, 0], [0.5, -0.04], [1, 0]],
          armFrontU: [[0, 0.06], [0.5, 0.1], [1, 0.06]],
          armBackU: [[0, -0.06], [0.5, -0.1], [1, -0.06]],
          coatTail: [[0, 0], [0.5, 0.03], [1, 0]],
        } as Record<string, [number, number][]>,
      };
  if (ex.has('clipboard')) idle.tracks.armFrontL = [[0, -1.3], [1, -1.3]];

  return {
    id,
    accent: o.accent,
    feet: leg + 6,
    eyes: ['eyeFar', 'eyeNear'],
    mouth: (g, shape) => {
      g.clear();
      const lip = '#4a1f2a';
      switch (shape) {
        case 'A':
          g.ellipse(0, 1, 4.5, 5).fill(lip).rect(-3, -3, 6, 2).fill('#f4f6ff');
          break;
        case 'E':
          g.roundRect(-6, -2, 12, 5, 2).fill(lip);
          break;
        case 'O':
          g.circle(0, 1, 3.8).fill(lip);
          break;
        case 'M':
          g.moveTo(-6, 0).lineTo(5, 0).stroke({ width: 4, color: lip, cap: 'round' });
          break;
        case 'F':
          g.roundRect(-5, -2, 10, 5, 2).fill(lip).rect(-4, -2, 8, 2).fill('#f4f6ff');
          break;
        default:
          g.moveTo(-6, 0).quadraticCurveTo(0, 2, 5, -1).stroke({ width: 2.5, color: lip, cap: 'round' });
      }
    },
    parts,
    anims: {
      idle,
      walk: {
        duration: 0.8,
        tracks: {
          legFrontU: [[0, 0.45], [0.5, -0.45], [1, 0.45]],
          legFrontL: [[0, 0.05], [0.25, 0.6], [0.5, 0.05], [1, 0.05]],
          legBackU: [[0, -0.45], [0.5, 0.45], [1, -0.45]],
          legBackL: [[0, 0.05], [0.5, 0.05], [0.75, 0.6], [1, 0.05]],
          armFrontU: [[0, -0.4], [0.5, 0.4], [1, -0.4]],
          armBackU: [[0, 0.4], [0.5, -0.4], [1, 0.4]],
          armFrontL: ex.has('clipboard') ? [[0, -1.2], [1, -1.2]] : [[0, -0.3], [0.5, -0.1], [1, -0.3]],
          torso: [[0, 0.06], [0.5, 0.06], [1, 0.06]],
          coatTail: [[0, 0.1], [0.5, -0.06], [1, 0.1]],
        },
      },
      talk: {
        duration: 1.4,
        tracks: {
          head: [[0, 0], [0.3, 0.06], [0.6, -0.03], [1, 0]],
          armFrontU: ex.has('clipboard') ? [[0, 0.1], [0.5, -0.2], [1, 0.1]] : [[0, -0.2], [0.4, -0.9], [0.7, -0.6], [1, -0.2]],
          armFrontL: ex.has('clipboard') ? [[0, -1.3], [1, -1.3]] : [[0, -0.2], [0.4, -0.9], [1, -0.2]],
          coatTail: [[0, 0], [0.5, 0.02], [1, 0]],
        },
      },
    },
  };
}

function bot(id: string, accent: string): RigDef {
  return {
    id,
    accent,
    feet: 36,
    eyes: ['eyeFar', 'eyeNear'],
    mouth: (g, shape) => {
      g.clear();
      if (shape === 'rest') g.moveTo(-10, -1).quadraticCurveTo(0, 5, 10, -1).stroke({ width: 3, color: accent, cap: 'round' });
      else if (shape === 'O' || shape === 'A') g.ellipse(0, 1, 6, shape === 'A' ? 5 : 3.5).stroke({ width: 3, color: accent });
      else g.moveTo(-10, 1).lineTo(10, 1).stroke({ width: 3, color: accent, cap: 'round' });
    },
    parts: [
      { id: 'hips', at: [0, 0], draw: box(-50, -10, 100, 30, '#30364a', 8), z: 2 },
      {
        id: 'torso',
        parent: 'hips',
        at: [0, -6],
        draw: (g) => {
          box(-56, -110, 112, 110, '#454c66', 14)(g);
          g.rect(-40, -40, 30, 6).fill({ color: '#ffb347', alpha: 0.8 }); // hazard stripe
          g.circle(30, -30, 6).fill('#1a1d29');
        },
        z: 3,
      },
      {
        id: 'head',
        parent: 'torso',
        at: [0, -100],
        draw: (g) => {
          g.roundRect(-44, -34, 88, 62, 10).fill('#141a2a').stroke({ width: 3, color: INK });
          g.roundRect(-38, -28, 76, 50, 6).fill('#0b2530');
          g.rect(-38, -28, 76, 50).stroke({ width: 8, color: accent, alpha: 0.12 }); // screen glow
        },
        z: 4,
      },
      { id: 'eyeFar', parent: 'head', at: [-14, -8], draw: (g) => void g.roundRect(-6, -7, 12, 14, 4).fill(accent), z: 5 },
      { id: 'eyeNear', parent: 'head', at: [14, -8], draw: (g) => void g.roundRect(-6, -7, 12, 14, 4).fill(accent), z: 5 },
      { id: 'mouth', parent: 'head', at: [0, 10], draw: () => {}, z: 5 },
      { id: 'antenna', parent: 'head', at: [20, -34], draw: (g) => void g.moveTo(0, 0).lineTo(6, -22).stroke({ width: 3, color: '#8a90a8' }).circle(6, -24, 4).fill('#ff4f6c'), z: 4 },
      { id: 'armFrontU', parent: 'torso', at: [50, -70], draw: (g) => void g.rect(-6, 0, 12, 60).fill('#8a90a8').stroke({ width: 2, color: INK }).moveTo(-6, 60).lineTo(-12, 72).moveTo(6, 60).lineTo(12, 72).stroke({ width: 4, color: '#8a90a8' }), z: 5 },
      { id: 'armBackU', parent: 'torso', at: [-50, -70], draw: box(-6, 0, 12, 60, '#8a90a8', 0, 2), z: 1 },
      { id: 'legFrontU', parent: 'hips', at: [30, 16], draw: box(-14, 0, 28, 20, '#1a1d29', 10), z: 3 },
      { id: 'legBackU', parent: 'hips', at: [-30, 16], draw: box(-14, 0, 28, 20, '#1a1d29', 10), z: 3 },
    ],
    anims: {
      idle: { duration: 0.7, tracks: { head: [[0, -0.04], [0.5, 0.04], [1, -0.04]], armFrontU: [[0, 0.2], [0.5, -0.3], [1, 0.2]] } },
      walk: { duration: 0.5, tracks: { torso: [[0, -0.05], [0.5, 0.05], [1, -0.05]] } },
      talk: { duration: 0.4, tracks: { head: [[0, -0.08], [0.5, 0.08], [1, -0.08]], armBackU: [[0, 0.5], [0.5, -0.5], [1, 0.5]] } },
    },
  };
}

export const RIGS: Record<string, RigDef> = {
  juno: humanoid('juno', { coat: '#2b3350', pants: '#1d2235', skin: '#c9a48a', hair: '#0d0f1c', hairStyle: 'undercut', accent: '#22e4ff', tall: 1.08, extras: ['longcoat', 'deck'] }),
  mags: humanoid('mags', { coat: '#5a4630', pants: '#2a2230', skin: '#8d5a3b', hair: '#1a120c', hairStyle: 'curls', accent: '#ffb347', extras: ['headset', 'rolled', 'clipboard'] }),
  wren: humanoid('wren', { coat: '#3a2240', pants: '#1d1a2a', skin: '#e0b896', hair: '#26141f', hairStyle: 'crop', accent: '#ff2bd6', tall: 0.98, slim: true, extras: ['stripes', 'helmet'] }),
  tully: humanoid('tully', { coat: '#9a2f5c', pants: '#2a1d22', skin: '#b07a55', hair: '#22160f', hairStyle: 'bun', accent: '#ffc76b', tall: 1.02, extras: ['apron', 'loudshirt', 'chopsticks'] }),
  dex: humanoid('dex', { coat: '#2f4a2a', pants: '#1d2235', skin: '#d8b08c', hair: '#5a3a1a', hairStyle: 'swept', accent: '#9fe870', tall: 0.95, slim: true, extras: ['stripes', 'hood'], jitter: true }),
  generic: humanoid('generic', { coat: '#2a2f3f', pants: '#1d2235', skin: '#a98872', hair: '#2a2a2a', hairStyle: 'crop', accent: '#6b7392' }),
  commuter: humanoid('commuter', { coat: '#3a3f55', pants: '#20232f', skin: '#c49a7a', hair: '#3a2a20', hairStyle: 'swept', accent: '#6b7392', extras: ['longcoat'] }),
  regular: humanoid('regular', { coat: '#43362a', pants: '#20232f', skin: '#8a6048', hair: '#141414', hairStyle: 'crop', accent: '#b98b5a', tall: 0.96, extras: ['hood'] }),
  p7: bot('p7', '#5ff2ff'),
};

/** A live, animatable instance of a rig. */
export class Puppet {
  root = new Container();
  private nodes = new Map<string, Container>();
  private mouthG: Graphics | null = null;
  private mouthShape: Mouth | null = null;
  private time = 0;
  private mouthTimer = 0;
  private blinkIn = 2 + Math.random() * 3;
  private blinkLeft = 0;
  anim = 'idle';

  constructor(public def: RigDef) {
    // Every part sits on one flat, z-sorted layer; the hierarchy is applied in update()
    // (forward kinematics), so a back arm can render behind the torso it hangs from.
    const flat = new Container();
    flat.sortableChildren = true;
    this.root.addChild(flat);
    for (const p of def.parts) {
      const c = new Container();
      const g = new Graphics();
      p.draw(g);
      c.addChild(g);
      c.zIndex = p.z;
      if (p.id === 'mouth' && def.mouth) {
        this.mouthG = new Graphics();
        c.addChild(this.mouthG);
      }
      this.nodes.set(p.id, c);
      flat.addChild(c);
    }
    this.setMouth('rest');
    this.update(0);
  }

  private setMouth(shape: Mouth) {
    if (!this.mouthG || !this.def.mouth || shape === this.mouthShape) return;
    this.mouthShape = shape;
    this.def.mouth(this.mouthG, shape);
  }

  update(dt: number) {
    this.time += dt;
    const a = this.def.anims[this.anim] ?? this.def.anims.idle;
    const phase = (this.time % a.duration) / a.duration;
    const world = new Map<string, { x: number; y: number; r: number }>();
    for (const p of this.def.parts) {
      const parent = p.parent ? world.get(p.parent) : undefined;
      const pr = parent?.r ?? 0;
      const [ax, ay] = p.at;
      const x = (parent?.x ?? 0) + ax * Math.cos(pr) - ay * Math.sin(pr);
      const y = (parent?.y ?? 0) + ax * Math.sin(pr) + ay * Math.cos(pr);
      const r = pr + sample(a.tracks[p.id], phase);
      world.set(p.id, { x, y, r });
      const node = this.nodes.get(p.id)!;
      node.position.set(x, y);
      node.rotation = r;
    }

    // Lip sync: swap mouth shapes while talking.
    if (this.anim === 'talk') {
      this.mouthTimer -= dt;
      if (this.mouthTimer <= 0) {
        this.mouthTimer = 0.07 + Math.random() * 0.06;
        this.setMouth(TALK_SHAPES[Math.floor(Math.random() * TALK_SHAPES.length)]);
      }
    } else this.setMouth('rest');

    // Blink every few seconds (open -> half -> closed -> half -> open).
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkLeft = 0.16;
      this.blinkIn = 2.2 + Math.random() * 3.5;
    }
    let lid = 1;
    if (this.blinkLeft > 0) {
      this.blinkLeft -= dt;
      const k = Math.max(0, this.blinkLeft) / 0.16;
      lid = k > 0.66 || k < 0.33 ? 0.45 : 0.08;
    }
    for (const id of this.def.eyes) this.nodes.get(id)?.scale.set(1, lid);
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
