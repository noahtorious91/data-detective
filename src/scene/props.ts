// Procedural prop art: recognisable placeholder drawings for every hotspot and decor item,
// in the art bible's flat graphic style (dark outlines, neon accents, muted bodies).
// Each draws inside its rectangle (x, y, w, h) in world pixels. A PNG in
// cases/<case>/art/props/<prop>.png replaces the drawing when it exists.
import { Container, Graphics, Text } from 'pixi.js';

const INK = '#05060c';
const METAL = '#2b3146';
const WOOD = '#4a3424';
const line = { width: 3, color: INK, alpha: 0.9 } as const;

export type PropName =
  | 'desk' | 'corkboard' | 'window' | 'terminal' | 'bulletin' | 'locker' | 'lockers' | 'panel' | 'kiosk'
  | 'turnstiles' | 'lanterns' | 'counter' | 'crates' | 'pallet' | 'camera' | 'shutter' | 'bikes' | 'screens'
  | 'bench' | 'stools' | 'pipes' | 'barrels' | 'sign';

export const PROP_NAMES: PropName[] = [
  'desk', 'corkboard', 'window', 'terminal', 'bulletin', 'locker', 'lockers', 'panel', 'kiosk', 'turnstiles',
  'lanterns', 'counter', 'crates', 'pallet', 'camera', 'shutter', 'bikes', 'screens', 'bench', 'stools', 'pipes', 'barrels', 'sign',
];

function glow(g: Graphics, x: number, y: number, w: number, h: number, color: string, r = 6) {
  g.roundRect(x - 6, y - 6, w + 12, h + 12, r + 6).fill({ color, alpha: 0.08 });
  g.roundRect(x - 2, y - 2, w + 4, h + 4, r + 2).fill({ color, alpha: 0.12 });
}

export function drawProp(prop: string, x: number, y: number, w: number, h: number, accent: string, label?: string): Container {
  const c = new Container();
  const g = new Graphics();
  c.addChild(g);
  const text = (s: string, tx: number, ty: number, size: number, color: string) => {
    const t = new Text({ text: s, style: { fontFamily: 'JetBrains Mono, monospace', fontSize: size, fill: color, fontWeight: '700' } });
    t.anchor.set(0.5);
    t.position.set(tx, ty);
    c.addChild(t);
  };

  switch (prop as PropName) {
    case 'desk': {
      const top = y + h * 0.42;
      g.rect(x + 14, top + 18, 14, h - (top - y) - 18).fill(WOOD).stroke(line);
      g.rect(x + w - 90, top + 18, 76, h - (top - y) - 18).fill(WOOD).stroke(line);
      for (let i = 0; i < 3; i++) g.rect(x + w - 82, top + 28 + i * 26, 60, 18).stroke({ width: 2, color: INK, alpha: 0.6 });
      g.roundRect(x, top, w, 20, 4).fill('#5a4030').stroke(line);
      // monitor, lamp, takeout box, papers
      g.roundRect(x + 40, top - 92, 110, 74, 6).fill('#10182c').stroke(line);
      glow(g, x + 48, top - 84, 94, 58, accent, 2);
      g.rect(x + 48, top - 84, 94, 58).fill({ color: accent, alpha: 0.35 });
      g.rect(x + 86, top - 18, 18, 18).fill(METAL).stroke(line);
      g.moveTo(x + w - 70, top).lineTo(x + w - 54, top - 70).lineTo(x + w - 30, top - 80).stroke({ width: 4, color: METAL });
      g.poly([x + w - 44, top - 86, x + w - 14, top - 76, x + w - 30, top - 64]).fill('#d8b35a').stroke(line);
      g.ellipse(x + w - 30, top - 2, 46, 8).fill({ color: '#ffd27a', alpha: 0.2 });
      g.poly([x + 170, top, x + 186, top - 28, x + 214, top - 28, x + 226, top]).fill('#e8e2d0').stroke(line);
      g.rect(x + 238, top - 6, 40, 6).fill('#c9d2e6');
      break;
    }
    case 'corkboard': {
      g.roundRect(x, y, w, h, 6).fill(WOOD).stroke(line);
      g.rect(x + 12, y + 12, w - 24, h - 24).fill('#8a6440');
      const notes = [[0.12, 0.14, '#e8e2d0'], [0.45, 0.1, '#f3c6d6'], [0.7, 0.2, '#e8e2d0'], [0.2, 0.56, '#cfe6ff'], [0.55, 0.52, '#e8e2d0']] as const;
      for (const [nx, ny, col] of notes) {
        g.rect(x + w * nx, y + h * ny, w * 0.22, h * 0.3).fill(col).stroke({ width: 2, color: INK, alpha: 0.5 });
        g.circle(x + w * nx + w * 0.11, y + h * ny + 4, 4).fill('#ff2bd6');
      }
      g.moveTo(x + w * 0.23, y + h * 0.18).lineTo(x + w * 0.56, y + h * 0.14).lineTo(x + w * 0.31, y + h * 0.6).lineTo(x + w * 0.66, y + h * 0.56).stroke({ width: 2, color: '#e0303c' });
      break;
    }
    case 'window': {
      // The wall behind is cut away, so the skyline shows through; draw frame and blinds.
      g.rect(x, y, w, h).stroke({ width: 10, color: '#1a1f33' });
      g.moveTo(x + w / 2, y).lineTo(x + w / 2, y + h).stroke({ width: 6, color: '#1a1f33' });
      for (let i = 1; i < 14; i++) g.rect(x + 6, y + (h / 14) * i, w - 12, 4).fill({ color: '#0a0d1a', alpha: 0.75 });
      g.rect(x - 14, y + h, w + 28, 12).fill('#1a1f33').stroke(line);
      break;
    }
    case 'terminal':
    case 'screens': {
      const n = prop === 'screens' ? 3 : 1;
      const sw = (w - (n - 1) * 10) / n;
      for (let i = 0; i < n; i++) {
        const sx = x + i * (sw + 10);
        g.roundRect(sx, y, sw, h * 0.62, 6).fill('#10182c').stroke(line);
        glow(g, sx + 8, y + 8, sw - 16, h * 0.62 - 16, accent, 2);
        g.rect(sx + 8, y + 8, sw - 16, h * 0.62 - 16).fill({ color: accent, alpha: 0.28 });
        for (let r = 0; r < 5; r++) g.rect(sx + 16, y + 18 + r * 14, (sw - 32) * (0.4 + ((r * 37) % 5) / 8), 5).fill({ color: accent, alpha: 0.7 });
      }
      if (prop === 'terminal') {
        g.rect(x + w / 2 - 10, y + h * 0.62, 20, h * 0.2).fill(METAL).stroke(line);
        g.roundRect(x + w * 0.1, y + h * 0.82, w * 0.8, h * 0.18, 4).fill(METAL).stroke(line);
        for (let k = 0; k < 8; k++) g.rect(x + w * 0.14 + k * (w * 0.09), y + h * 0.86, w * 0.06, 6).fill('#5a6280');
      }
      break;
    }
    case 'bulletin': {
      g.roundRect(x, y, w, h, 4).fill('#2a2f45').stroke(line);
      const cols = ['#e8e2d0', '#ffb347', '#e8e2d0', '#cfe6ff', '#e8e2d0', '#f3c6d6'];
      cols.forEach((col, i) => g.rect(x + 14 + (i % 3) * (w / 3.2), y + 14 + Math.floor(i / 3) * (h / 2.2), w / 4, h / 2.8).fill(col).stroke({ width: 2, color: INK, alpha: 0.5 }));
      g.moveTo(x + 20, y + h * 0.3).lineTo(x + w * 0.6, y + h * 0.3).stroke({ width: 3, color: '#e0303c' });
      break;
    }
    case 'locker':
    case 'lockers': {
      const n = prop === 'locker' ? 1 : Math.max(2, Math.round(w / 90));
      const lw = w / n;
      for (let i = 0; i < n; i++) {
        const lx = x + i * lw;
        g.rect(lx, y, lw - 4, h).fill('#3a4058').stroke(line);
        for (let v = 0; v < 4; v++) g.rect(lx + lw * 0.2, y + 24 + v * 10, lw * 0.55, 4).fill(INK);
        g.rect(lx + lw * 0.72, y + h * 0.45, 8, 26).fill('#8a90a8');
        g.moveTo(lx + 4, y + h * 0.5).lineTo(lx + lw - 8, y + h * 0.5).stroke({ width: 2, color: INK, alpha: 0.4 });
      }
      if (prop === 'locker') text(label ?? '14', x + lw / 2, y + h * 0.3, 26, accent);
      break;
    }
    case 'panel': {
      g.roundRect(x, y, w, h, 6).fill('#2b3146').stroke(line);
      g.rect(x + 14, y + 14, w - 28, h * 0.35).fill('#0b1a2a');
      for (let i = 0; i < 6; i++) g.circle(x + 24 + (i % 3) * ((w - 48) / 2), y + h * 0.6 + Math.floor(i / 3) * 30, 6).fill(i === 1 || i === 4 ? '#ff4f6c' : '#6dff9e');
      g.rect(x + 14, y + 14, w - 28, h * 0.35).fill({ color: accent, alpha: 0.2 });
      break;
    }
    case 'kiosk': {
      g.roundRect(x + w * 0.1, y, w * 0.8, h, 12).fill('#2a3148').stroke(line);
      g.rect(x + w * 0.2, y + 30, w * 0.6, h * 0.3).fill('#0b1a2a');
      glow(g, x + w * 0.2, y + 30, w * 0.6, h * 0.3, accent, 2);
      g.rect(x + w * 0.2, y + 30, w * 0.6, h * 0.3).fill({ color: accent, alpha: 0.35 });
      g.rect(x + w * 0.35, y + h * 0.5, w * 0.3, 8).fill(INK);
      for (let i = 0; i < 9; i++) g.rect(x + w * 0.28 + (i % 3) * w * 0.16, y + h * 0.6 + Math.floor(i / 3) * 24, w * 0.12, 16).fill('#4a5270');
      text('04', x + w / 2, y + 16, 18, accent);
      break;
    }
    case 'turnstiles': {
      const n = 4;
      const tw = w / n;
      for (let i = 0; i < n; i++) {
        const tx = x + i * tw;
        g.roundRect(tx + 6, y + h * 0.3, tw * 0.5, h * 0.7, 6).fill('#3a4058').stroke(line);
        g.moveTo(tx + tw * 0.56, y + h * 0.55).lineTo(tx + tw * 0.95, y + h * 0.5).stroke({ width: 6, color: '#8a90a8', cap: 'round' });
        const broken = i % 2 === 1;
        g.circle(tx + tw * 0.31, y + h * 0.4, 7).fill(broken ? '#ff4f6c' : '#6dff9e');
        if (broken) g.circle(tx + tw * 0.31, y + h * 0.4, 14).fill({ color: '#ff4f6c', alpha: 0.2 });
      }
      break;
    }
    case 'lanterns': {
      g.moveTo(x, y + 10).quadraticCurveTo(x + w / 2, y + 50, x + w, y + 10).stroke({ width: 2, color: '#2a1a14' });
      for (let i = 0; i < 5; i++) {
        const lx = x + (w / 5) * i + w / 10;
        const ly = y + 30 + Math.sin((i / 4) * Math.PI) * 26;
        g.circle(lx, ly + 30, 46).fill({ color: '#ffb347', alpha: 0.08 });
        g.roundRect(lx - 22, ly, 44, 56, 18).fill(i % 2 ? '#e0303c' : '#ffb347').stroke(line);
        g.rect(lx - 22, ly + 14, 44, 3).fill({ color: INK, alpha: 0.4 });
        g.rect(lx - 22, ly + 36, 44, 3).fill({ color: INK, alpha: 0.4 });
      }
      break;
    }
    case 'counter': {
      g.rect(x, y + 20, w, h - 20).fill('#3a2418').stroke(line);
      g.roundRect(x - 10, y, w + 20, 24, 4).fill('#6a4430').stroke(line);
      for (let i = 0; i < 4; i++) {
        const bx = x + 60 + i * ((w - 120) / 3);
        g.ellipse(bx, y - 4, 28, 10).fill('#e8e2d0').stroke(line);
        for (let s = 0; s < 3; s++) g.moveTo(bx - 10 + s * 10, y - 16).quadraticCurveTo(bx - 4 + s * 10, y - 34, bx - 10 + s * 10, y - 52).stroke({ width: 2, color: '#ffffff', alpha: 0.25 });
      }
      g.rect(x, y + 50, w, 4).fill({ color: accent, alpha: 0.5 });
      break;
    }
    case 'stools': {
      for (let i = 0; i < Math.round(w / 110); i++) {
        const sx = x + 40 + i * 110;
        g.ellipse(sx, y, 26, 8).fill('#e0303c').stroke(line);
        g.rect(sx - 4, y + 6, 8, h - 10).fill(METAL);
        g.ellipse(sx, y + h - 2, 20, 5).fill(METAL);
      }
      break;
    }
    case 'crates': {
      const cw = w / 3;
      const rows = [[0, 1, 2], [0.5, 1.5]];
      rows.forEach((row, r) =>
        row.forEach((col) => {
          const cx = x + col * cw;
          const cy = y + h - (r + 1) * (h / 2);
          g.rect(cx, cy, cw - 6, h / 2 - 6).fill('#5a4a32').stroke(line);
          g.moveTo(cx, cy).lineTo(cx + cw - 6, cy + h / 2 - 6).stroke({ width: 3, color: INK, alpha: 0.5 });
          text('HALCYON', cx + cw / 2 - 3, cy + h / 4, 16, '#d9d2c0');
        }),
      );
      break;
    }
    case 'pallet': {
      g.rect(x, y + h - 26, w, 10).fill(WOOD).stroke(line);
      g.rect(x, y + h - 14, w, 10).fill(WOOD).stroke(line);
      for (let i = 0; i < 3; i++) g.rect(x + 10 + i * (w / 2.6), y + h - 30, 20, 30).fill('#3a2818');
      g.rect(x + w * 0.55, y + h - 40, 26, 12).fill('#c9d2e6').stroke({ width: 2, color: INK });
      g.circle(x + w * 0.55 + 13, y + h - 34, 16).fill({ color: accent, alpha: 0.25 });
      break;
    }
    case 'camera': {
      g.rect(x + w * 0.7, y, 10, h * 0.5).fill(METAL);
      g.poly([x, y + h * 0.3, x + w * 0.75, y + h * 0.2, x + w * 0.75, y + h * 0.7, x, y + h * 0.65]).fill('#c9d2e6').stroke(line);
      g.circle(x + 16, y + h * 0.48, 9).fill(INK);
      g.circle(x + 16, y + h * 0.48, 3).fill('#3a4058'); // dead lens: disabled
      break;
    }
    case 'shutter': {
      g.rect(x, y, w, h).fill('#0a0d16').stroke(line);
      g.rect(x + 8, y + 8, w - 16, h * 0.62).fill('#3a4058');
      for (let i = 0; i < 12; i++) g.rect(x + 8, y + 14 + i * (h * 0.62 / 12), w - 16, 3).fill({ color: INK, alpha: 0.5 });
      for (let i = 0; i < 3; i++) g.rect(x, y + h * 0.7 + i * 18, w, 14).fill({ color: '#b8c7e8', alpha: 0.06 }); // fog spilling out
      g.rect(x - 10, y - 14, w + 20, 14).fill('#2a2f45').stroke(line);
      break;
    }
    case 'bikes': {
      for (let i = 0; i < Math.round(w / 120); i++) {
        const bx = x + 60 + i * 120;
        g.circle(bx - 30, y + h - 30, 28).stroke({ width: 4, color: '#8a90a8' });
        g.circle(bx + 30, y + h - 30, 28).stroke({ width: 4, color: '#8a90a8' });
        g.moveTo(bx - 30, y + h - 30).lineTo(bx - 4, y + h - 70).lineTo(bx + 30, y + h - 30).lineTo(bx, y + h - 30).lineTo(bx - 4, y + h - 70).stroke({ width: 4, color: i % 2 ? accent : '#ff2bd6' });
        g.moveTo(bx + 22, y + h - 76).lineTo(bx + 30, y + h - 30).stroke({ width: 4, color: '#8a90a8' });
      }
      g.rect(x, y + h - 4, w, 6).fill(METAL);
      break;
    }
    case 'bench': {
      g.roundRect(x, y, w, 16, 4).fill('#3a4058').stroke(line);
      g.rect(x + 16, y + 16, 10, h - 16).fill(METAL);
      g.rect(x + w - 26, y + 16, 10, h - 16).fill(METAL);
      break;
    }
    case 'pipes': {
      for (let i = 0; i < 3; i++) g.rect(x, y + i * 26, w, 16).fill('#1c2134').stroke({ width: 2, color: INK });
      break;
    }
    case 'barrels': {
      for (let i = 0; i < Math.round(w / 70); i++) {
        g.roundRect(x + i * 70, y, 60, h, 10).fill(i % 2 ? '#3a5a8a' : '#8a3a3a').stroke(line);
        g.rect(x + i * 70, y + h * 0.3, 60, 5).fill(INK);
        g.rect(x + i * 70, y + h * 0.7, 60, 5).fill(INK);
      }
      break;
    }
    case 'sign': {
      glow(g, x, y, w, h, accent, 8);
      g.roundRect(x, y, w, h, 8).fill('#0a0d1a').stroke({ width: 3, color: accent });
      if (label) text(label, x + w / 2, y + h / 2, Math.min(40, h * 0.5), accent);
      break;
    }
    default:
      g.roundRect(x, y, w, h, 10).fill({ color: '#0a0e1f', alpha: 0.78 }).stroke({ width: 3, color: accent, alpha: 0.45 });
  }
  return c;
}
