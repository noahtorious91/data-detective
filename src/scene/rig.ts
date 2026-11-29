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

type HairStyle = 'undercut' | 'crop' | 'curls' | 'bun' | 'swept' | 'long';
type Extra = 'deck' | 'longcoat' | 'headset' | 'clipboard' | 'rolled' | 'stripes' | 'helmet' | 'apron' | 'loudshirt' | 'chopsticks' | 'hood';
type Build = 'slim' | 'average' | 'broad' | 'round';

interface HumanOpts {
  coat: string;
  pants: string;
  shoes?: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  accent: string;
  tall?: number;
  build?: Build;
  extras?: Extra[];
  jitter?: boolean;
}

/** Darken a hex colour (k < 1) for shadow sides. */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
}

/*
 * Heads are true side profiles facing +x: one visible eye, nose and lips on the front edge,
 * the ear at the back. (The old rig put a front-facing pair of eyes on a profile head, which
 * read as one eye drawn twice.) Coordinates are relative to the head joint at the top of the
 * neck; the head rises to about y = -60.
 */
function headPath(g: Graphics) {
  g.moveTo(-6, 2)
    .quadraticCurveTo(-21, -4, -22, -22) // back of the head
    .quadraticCurveTo(-25, -50, -6, -57) // crown
    .quadraticCurveTo(12, -62, 21, -49) // top to forehead
    .quadraticCurveTo(26, -42, 25, -35) // forehead to brow
    .lineTo(23, -31) // into the bridge of the nose
    .lineTo(31, -22) // nose tip
    .quadraticCurveTo(29, -19, 25, -19) // under the nose
    .lineTo(27, -15) // upper lip
    .lineTo(24.5, -12.5) // mouth line
    .lineTo(26, -9) // lower lip
    .quadraticCurveTo(26, 0, 16, 2) // chin to jaw
    .lineTo(8, 5) // under the jaw into the neck
    .closePath();
}

function hairDraw(style: HairStyle, color: string) {
  return (g: Graphics) => {
    const cap = () =>
      g
        .moveTo(-22, -22)
        .quadraticCurveTo(-28, -54, -6, -61)
        .quadraticCurveTo(15, -66, 25, -46)
        .lineTo(18, -48)
        .quadraticCurveTo(4, -51, -9, -45)
        .quadraticCurveTo(-15, -37, -13, -22)
        .closePath()
        .fill(color)
        .stroke({ width: 3, color: INK });
    switch (style) {
      case 'undercut':
        // shaved back and sides, a long top swept forward over the brow
        g.moveTo(-21, -22).quadraticCurveTo(-25, -40, -15, -46).lineTo(-9, -30).closePath().fill({ color, alpha: 0.35 });
        g.moveTo(-15, -46)
          .quadraticCurveTo(-18, -62, 2, -64)
          .quadraticCurveTo(24, -64, 32, -45)
          .lineTo(26, -40)
          .lineTo(22, -47)
          .quadraticCurveTo(6, -51, -10, -44)
          .closePath()
          .fill(color)
          .stroke({ width: 3, color: INK });
        break;
      case 'curls':
        for (const [x, y] of [[-21, -24], [-24, -36], [-20, -48], [-10, -57], [3, -61], [15, -57], [-14, -30]]) g.circle(x, y, 8.5).fill(color).stroke({ width: 2.5, color: INK });
        break;
      case 'bun':
        cap();
        g.circle(-19, -58, 9).fill(color).stroke({ width: 3, color: INK });
        break;
      case 'swept':
        cap();
        g.poly([-20, -50, -34, -56, -22, -40, -30, -40, -20, -30]).fill(color).stroke({ width: 2.5, color: INK });
        break;
      case 'long':
        g.moveTo(-14, -44).quadraticCurveTo(-30, -20, -24, 14).lineTo(-10, 12).quadraticCurveTo(-12, -10, -8, -30).closePath().fill(color).stroke({ width: 3, color: INK });
        cap();
        break;
      default:
        cap();
    }
  };
}

const BUILDS: Record<Build, { sh: number; waist: number; belly: number }> = {
  slim: { sh: 54, waist: 42, belly: 0 },
  average: { sh: 62, waist: 50, belly: 0 },
  broad: { sh: 72, waist: 58, belly: 0 },
  round: { sh: 66, waist: 60, belly: 14 },
};

function humanoid(id: string, o: HumanOpts): RigDef {
  const t = o.tall ?? 1;
  const leg = 110 * t;
  const torsoH = 112 * t;
  const b = BUILDS[o.build ?? 'average'];
  const ex = new Set(o.extras ?? []);
  const sleeve = o.coat;
  const forearm = ex.has('rolled') ? o.skin : sleeve;
  const shoes = o.shoes ?? '#0c0f1a';
  const sh = b.sh / 2;
  const wa = b.waist / 2;

  // A limb segment: rounded, slightly tapered, with a darker back edge for volume.
  const limb = (w: number, h: number, color: string, taper = 0.85) => (g: Graphics) => {
    const top = w / 2;
    const bot = (w * taper) / 2;
    g.moveTo(-top, 0).lineTo(top, 0).lineTo(bot, h).quadraticCurveTo(0, h + bot, -bot, h).closePath().fill(color).stroke({ width: 3, color: INK, alpha: 0.9 });
    g.moveTo(-top + 2, 2).lineTo(-top * 0.2, 2).lineTo(-bot * 0.2, h - 2).lineTo(-bot + 2, h - 2).closePath().fill({ color: '#000000', alpha: 0.18 });
  };
  const hand = (g: Graphics) => {
    g.roundRect(-7, -1, 14, 17, 7).fill(o.skin).stroke({ width: 2.5, color: INK });
    g.circle(7, 4, 4).fill(o.skin).stroke({ width: 2, color: INK });
  };
  const shoe = (g: Graphics) => {
    g.moveTo(-11, -6).lineTo(14, -6).quadraticCurveTo(26, -5, 26, 4).lineTo(-11, 6).closePath().fill(shoes).stroke({ width: 3, color: INK });
    g.rect(-11, 3, 37, 3).fill({ color: '#ffffff', alpha: 0.12 });
  };

  const parts: PartDef[] = [
    { id: 'hips', at: [0, 0], draw: (g) => void g.roundRect(-wa, -10, wa * 2, 24, 8).fill(o.pants).stroke({ width: 3, color: INK }), z: 3 },
    { id: 'legBackU', parent: 'hips', at: [-6, 8], draw: limb(22, leg / 2, shade(o.pants, 0.8)), z: 1 },
    { id: 'legBackL', parent: 'legBackU', at: [0, leg / 2], draw: limb(19, leg / 2, shade(o.pants, 0.8), 0.9), z: 1 },
    { id: 'footBack', parent: 'legBackL', at: [0, leg / 2], draw: shoe, z: 1 },
    { id: 'legFrontU', parent: 'hips', at: [6, 8], draw: limb(22, leg / 2, o.pants), z: 4 },
    { id: 'legFrontL', parent: 'legFrontU', at: [0, leg / 2], draw: limb(19, leg / 2, o.pants, 0.9), z: 4 },
    { id: 'footFront', parent: 'legFrontL', at: [0, leg / 2], draw: shoe, z: 4 },
    {
      id: 'torso',
      parent: 'hips',
      at: [0, -6],
      draw: (g) => {
        // Tapered from shoulders to waist; a round build pushes the belly forward.
        g.moveTo(-wa, 6)
          .lineTo(wa + 2, 6)
          .quadraticCurveTo(wa + b.belly + 4, -torsoH * 0.35, sh, -torsoH * 0.86)
          .quadraticCurveTo(sh, -torsoH, sh - 14, -torsoH - 2)
          .lineTo(-sh + 12, -torsoH - 2)
          .quadraticCurveTo(-sh, -torsoH, -sh, -torsoH * 0.86)
          .closePath()
          .fill(o.coat)
          .stroke({ width: 3, color: INK });
        // back-side shadow and a neon rim light down the front edge
        g.moveTo(-wa + 2, 4).lineTo(-6, 4).lineTo(-8, -torsoH + 2).lineTo(-sh + 10, -torsoH + 2).quadraticCurveTo(-sh + 3, -torsoH * 0.9, -sh + 3, -torsoH * 0.84).closePath().fill({ color: '#000000', alpha: 0.2 });
        g.moveTo(sh - 2, -torsoH * 0.84).quadraticCurveTo(wa + b.belly + 1, -torsoH * 0.35, wa, 2).stroke({ width: 2, color: o.accent, alpha: 0.55 });
        // collar
        g.moveTo(4, -torsoH - 1).lineTo(14, -torsoH + 18).lineTo(20, -torsoH - 1).stroke({ width: 3, color: INK, alpha: 0.7 });
        if (ex.has('loudshirt')) {
          for (let i = 0; i < 12; i++) g.circle(-wa + 10 + (i % 4) * 13, -torsoH + 22 + Math.floor(i / 4) * 24, 3.5).fill('#ffd23f');
        }
      },
      z: 3,
    },
    { id: 'neck', parent: 'torso', at: [6, -torsoH], draw: (g) => void g.roundRect(-8, -12, 16, 16, 4).fill(shade(o.skin, 0.85)).stroke({ width: 2.5, color: INK }), z: 4 },
    { id: 'armBackU', parent: 'torso', at: [-4, -torsoH + 12], draw: limb(19, 52, shade(sleeve, 0.8)), z: 2 },
    { id: 'armBackL', parent: 'armBackU', at: [0, 50], draw: limb(16, 44, shade(forearm, 0.85), 0.9), z: 2 },
    { id: 'handBack', parent: 'armBackL', at: [0, 44], draw: hand, z: 2 },
    {
      id: 'head',
      parent: 'torso',
      at: [8, -torsoH - 8],
      draw: (g) => {
        headPath(g);
        g.fill(o.skin).stroke({ width: 3, color: INK });
        // cheek shadow along the jaw, and the ear at the back of the head
        g.moveTo(-14, -4).quadraticCurveTo(4, 2, 16, 0).quadraticCurveTo(6, -6, -14, -10).closePath().fill({ color: '#000000', alpha: 0.12 });
      },
      z: 5,
    },
    { id: 'hair', parent: 'head', at: [0, 0], draw: hairDraw(o.hairStyle, o.hair), z: 6 },
    {
      id: 'ear',
      parent: 'head',
      at: [-7, -25],
      draw: (g) => {
        // An open "C" (outline on the back edge only), so it never reads as a second eye.
        g.moveTo(3, -7).quadraticCurveTo(-7, -9, -6, 1).quadraticCurveTo(-5, 9, 3, 7).closePath().fill(shade(o.skin, 0.92));
        g.moveTo(3, -7).quadraticCurveTo(-7, -9, -6, 1).quadraticCurveTo(-5, 9, 3, 7).stroke({ width: 2.5, color: INK, cap: 'round' });
        g.moveTo(1, -3).quadraticCurveTo(-3, 0, 0.5, 3.5).stroke({ width: 1.6, color: INK, alpha: 0.35, cap: 'round' });
      },
      z: 7,
    },
    {
      id: 'eye',
      parent: 'head',
      at: [15, -31],
      draw: (g) => {
        g.moveTo(-5, 0).quadraticCurveTo(0, -4.5, 5, -0.5).quadraticCurveTo(0, 3.5, -5, 0).closePath().fill('#f4f6ff');
        g.circle(1.6, -0.3, 2.6).fill('#141626');
        g.circle(2.4, -1.2, 0.9).fill('#ffffff');
        g.moveTo(-5.5, -0.3).quadraticCurveTo(0, -5.5, 5.5, -1).stroke({ width: 2, color: INK, cap: 'round' });
      },
      z: 7,
    },
    { id: 'brow', parent: 'head', at: [15, -39], draw: (g) => void g.moveTo(-6, 1).lineTo(7, -0.5).stroke({ width: 3.5, color: shade(o.hair, 1.1), cap: 'round' }), z: 8 },
    { id: 'mouth', parent: 'head', at: [25, -12.5], draw: () => {}, z: 7 },
    { id: 'armFrontU', parent: 'torso', at: [8, -torsoH + 12], draw: limb(19, 52, sleeve), z: 8 },
    { id: 'armFrontL', parent: 'armFrontU', at: [0, 50], draw: limb(16, 44, forearm, 0.9), z: 8 },
    { id: 'handFront', parent: 'armFrontL', at: [0, 44], draw: hand, z: 8 },
    { id: 'trim', parent: 'torso', at: [0, -torsoH * 0.55], draw: (g) => void g.rect(-wa - 4, 0, wa * 2 + 8 + b.belly * 0.6, 6).fill(o.accent), z: 4 },
  ];

  if (ex.has('longcoat')) {
    // A long rain-soaked trench coat: a tail that swings behind the legs.
    parts.push({
      id: 'coatTail',
      parent: 'hips',
      at: [0, 0],
      draw: (g) => {
        g.poly([-wa - 2, -6, wa + 2, -6, wa + 8, leg * 0.82, -wa - 10, leg * 0.86]).fill(shade(o.coat, 0.9)).stroke({ width: 3, color: INK });
        g.moveTo(wa - 2, 4).lineTo(wa + 4, leg * 0.78).stroke({ width: 2, color: o.accent, alpha: 0.5 });
      },
      z: 2,
    });
  }
  if (ex.has('deck')) {
    // Cyberdeck strapped to the forearm, screen glowing.
    parts.push({
      id: 'deck',
      parent: 'armFrontL',
      at: [0, 14],
      draw: (g) => {
        g.roundRect(-12, -2, 24, 20, 4).fill('#0b1a2a').stroke({ width: 2.5, color: INK });
        g.rect(-8, 2, 16, 11).fill({ color: o.accent, alpha: 0.9 });
        g.rect(-8, 2, 16, 11).stroke({ width: 6, color: o.accent, alpha: 0.25 });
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
        g.moveTo(-4 + Math.cos(Math.PI * 1.08) * 25, -30 + Math.sin(Math.PI * 1.08) * 25).arc(-4, -30, 25, Math.PI * 1.08, Math.PI * 1.92).stroke({ width: 4, color: '#1d2235' });
        g.roundRect(-13, -35, 13, 17, 5).fill('#1d2235').stroke({ width: 2, color: INK });
        g.moveTo(-6, -20).quadraticCurveTo(8, -6, 22, -10).stroke({ width: 2.5, color: o.accent });
        g.circle(22, -10, 2.5).fill(o.accent);
      },
      z: 9,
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
        g.rect(-wa - 2, -torsoH * 0.82, wa * 2 + 6, 5).fill('#e8f4ff');
        g.rect(-wa, -torsoH * 0.35, wa * 2 + 4, 5).fill('#e8f4ff');
      },
      z: 4,
    });
  }
  if (ex.has('helmet')) {
    parts.push({
      id: 'helmet',
      parent: 'torso',
      at: [-sh - 2, -torsoH * 0.7],
      draw: (g) => {
        g.arc(0, 0, 19, Math.PI * 0.5, Math.PI * 1.5).fill(o.accent).stroke({ width: 3, color: INK });
        g.rect(-3, -17, 5, 34).fill(o.accent);
        g.moveTo(-11, -6).lineTo(-11, 8).stroke({ width: 3, color: '#ffffff', alpha: 0.7 });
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
        g.moveTo(-wa + 6, 10).lineTo(wa + b.belly, 10).quadraticCurveTo(wa + b.belly + 6, -torsoH * 0.35, wa + 2, -torsoH * 0.72).lineTo(-wa + 10, -torsoH * 0.72).closePath().fill('#e8e2d0').stroke({ width: 3, color: INK });
        g.moveTo(-wa + 10, -torsoH * 0.72).lineTo(2, -torsoH).stroke({ width: 3, color: '#e8e2d0' });
        g.circle(wa * 0.4, -torsoH * 0.3, 7).fill({ color: o.accent, alpha: 0.5 }); // noodle-steam glow spot
      },
      z: 4,
    });
  }
  if (ex.has('chopsticks')) {
    parts.push({
      id: 'chopsticks',
      parent: 'head',
      at: [-6, -32],
      draw: (g) => {
        g.moveTo(-14, -16).lineTo(8, 8).stroke({ width: 3, color: '#d8b35a', cap: 'round' });
        g.moveTo(-10, -19).lineTo(11, 4).stroke({ width: 3, color: '#d8b35a', cap: 'round' });
      },
      z: 6,
    });
  }
  if (ex.has('hood')) {
    parts.push({ id: 'hood', parent: 'torso', at: [-8, -torsoH + 2], draw: (g) => void g.roundRect(-22, -10, 30, 22, 10).fill(shade(o.coat, 0.85)).stroke({ width: 3, color: INK }), z: 4 });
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
    eyes: ['eye'],
    mouth: (g, shape) => {
      // Profile mouth shapes at the front of the face.
      g.clear();
      const lip = '#4a1f2a';
      switch (shape) {
        case 'A':
          g.moveTo(-4, -1).lineTo(1.5, -1).lineTo(1, 4).quadraticCurveTo(-2, 5, -4, 2).closePath().fill(lip);
          break;
        case 'E':
          g.moveTo(-5, 0).lineTo(1.5, 0).stroke({ width: 3.5, color: lip, cap: 'round' });
          g.rect(-2, -1.5, 3, 1.5).fill('#f4f6ff');
          break;
        case 'O':
          g.ellipse(-0.5, 0.5, 2.4, 3).fill(lip);
          break;
        case 'M':
          g.moveTo(-4, 0).lineTo(1.5, 0).stroke({ width: 4, color: lip, cap: 'round' });
          break;
        case 'F':
          g.moveTo(-4, 0.5).lineTo(1.5, 0.5).stroke({ width: 3, color: lip, cap: 'round' });
          g.rect(-1.5, -2, 3, 2).fill('#f4f6ff');
          break;
        default:
          g.moveTo(-5, 0).quadraticCurveTo(-2, 1.5, 1.5, 0).stroke({ width: 2.4, color: lip, cap: 'round' });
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
  juno: humanoid('juno', { coat: '#2b3350', pants: '#1d2235', skin: '#c9a48a', hair: '#0d0f1c', hairStyle: 'undercut', accent: '#22e4ff', tall: 1.08, build: 'average', extras: ['longcoat', 'deck'] }),
  mags: humanoid('mags', { coat: '#5a4630', pants: '#2a2230', skin: '#8d5a3b', hair: '#1a120c', hairStyle: 'curls', accent: '#ffb347', build: 'broad', extras: ['headset', 'rolled', 'clipboard'] }),
  wren: humanoid('wren', { coat: '#3a2240', pants: '#1d1a2a', shoes: '#ff2bd6', skin: '#e0b896', hair: '#26141f', hairStyle: 'crop', accent: '#ff2bd6', tall: 0.98, build: 'slim', extras: ['stripes', 'helmet'] }),
  tully: humanoid('tully', { coat: '#9a2f5c', pants: '#2a1d22', skin: '#b07a55', hair: '#22160f', hairStyle: 'bun', accent: '#ffc76b', tall: 1.02, build: 'round', extras: ['apron', 'loudshirt', 'chopsticks'] }),
  dex: humanoid('dex', { coat: '#2f4a2a', pants: '#1d2235', shoes: '#9fe870', skin: '#d8b08c', hair: '#5a3a1a', hairStyle: 'swept', accent: '#9fe870', tall: 0.95, build: 'slim', extras: ['stripes', 'hood'], jitter: true }),
  rosa: humanoid('rosa', { coat: '#4a2a2a', pants: '#20232f', skin: '#a8755a', hair: '#2b1b14', hairStyle: 'long', accent: '#d9534f', build: 'average', extras: ['longcoat'] }),
  generic: humanoid('generic', { coat: '#2a2f3f', pants: '#1d2235', skin: '#a98872', hair: '#2a2a2a', hairStyle: 'crop', accent: '#6b7392' }),
  commuter: humanoid('commuter', { coat: '#3a3f55', pants: '#20232f', skin: '#c49a7a', hair: '#3a2a20', hairStyle: 'swept', accent: '#6b7392', extras: ['longcoat'] }),
  regular: humanoid('regular', { coat: '#43362a', pants: '#20232f', skin: '#8a6048', hair: '#141414', hairStyle: 'crop', accent: '#b98b5a', tall: 0.96, build: 'broad', extras: ['hood'] }),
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
