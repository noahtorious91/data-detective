// Procedural prop art: recognisable placeholder drawings for every hotspot and decor item,
// in the art bible's flat graphic style (dark outlines, neon accents, muted bodies).
// Each draws inside its rectangle (x, y, w, h) in world pixels. A PNG in
// cases/<case>/art/props/<prop>.png replaces the drawing when it exists.
import { Container, Graphics, Text } from 'pixi.js';

const INK = '#05060c';
const METAL = '#2b3146';
const WOOD = '#4a3424';
const line = { width: 3, color: INK, alpha: 0.9 } as const;

// Prop names, placement rules and size ranges live in cases/_world/props.yaml (the catalog).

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

  switch (prop) {
    case 'desk': {
      // The desktop sits low enough that the monitor and lamp always fit inside the box.
      const top = y + Math.max(h * 0.42, 96);
      g.rect(x + 14, top + 18, 14, h - (top - y) - 18).fill(WOOD).stroke(line);
      g.rect(x + w - 90, top + 18, 76, h - (top - y) - 18).fill(WOOD).stroke(line);
      const drawers = Math.max(1, Math.min(3, Math.floor((y + h - top - 28) / 26)));
      for (let i = 0; i < drawers; i++) g.rect(x + w - 82, top + 28 + i * 26, 60, 18).stroke({ width: 2, color: INK, alpha: 0.6 });
      g.roundRect(x, top, w, 20, 4).fill('#5a4030').stroke(line);
      // monitor, lamp, takeout box, papers
      g.roundRect(x + 40, top - 92, 110, 74, 6).fill('#10182c').stroke(line);
      glow(g, x + 48, top - 84, 94, 58, accent, 2);
      g.rect(x + 48, top - 84, 94, 58).fill({ color: accent, alpha: 0.35 });
      g.rect(x + 86, top - 18, 18, 18).fill(METAL).stroke(line);
      if (w >= 300) {
        // room for a desk lamp and loose papers on a wide desk
        g.moveTo(x + w - 70, top).lineTo(x + w - 54, top - 70).lineTo(x + w - 30, top - 80).stroke({ width: 4, color: METAL });
        g.poly([x + w - 48, top - 86, x + w - 20, top - 76, x + w - 34, top - 64]).fill('#d8b35a').stroke(line);
        g.ellipse(x + w - 34, top - 2, 30, 7).fill({ color: '#ffd27a', alpha: 0.2 });
        g.rect(x + w - 130, top - 6, 40, 6).fill('#c9d2e6');
      }
      g.poly([x + 168, top, x + 180, top - 26, x + 206, top - 26, x + 216, top]).fill('#e8e2d0').stroke(line); // takeout box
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
        for (let s = 0; s < 3; s++) g.moveTo(bx - 10 + s * 10, y - 14).quadraticCurveTo(bx - 4 + s * 10, y - 26, bx - 10 + s * 10, y - 38).stroke({ width: 2, color: '#ffffff', alpha: 0.25 });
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

    case 'filing_cabinet': {
      g.roundRect(x, y, w, h, 4).fill('#3a4058').stroke(line);
      const n = 3;
      for (let i = 0; i < n; i++) {
        const dy = y + 8 + i * ((h - 16) / n);
        g.rect(x + 8, dy, w - 16, (h - 16) / n - 8).fill('#4a5270').stroke({ width: 2, color: INK, alpha: 0.6 });
        g.roundRect(x + w / 2 - 14, dy + 10, 28, 6, 3).fill('#8a90a8');
      }
      g.poly([x + w * 0.2, y, x + w * 0.5, y - 14, x + w * 0.8, y]).fill('#e8e2d0').stroke({ width: 2, color: INK, alpha: 0.6 }); // papers on top
      break;
    }
    case 'coat_rack': {
      const cx = x + w / 2;
      g.rect(cx - 4, y + 20, 8, h - 30).fill(WOOD).stroke({ width: 2, color: INK });
      g.ellipse(cx, y + h - 6, w / 2 - 4, 8).fill(WOOD).stroke({ width: 2, color: INK });
      g.moveTo(cx, y + 24).lineTo(cx - 22, y + 10).moveTo(cx, y + 24).lineTo(cx + 22, y + 10).stroke({ width: 4, color: WOOD, cap: 'round' });
      g.poly([cx - 6, y + 26, cx + 22, y + 28, cx + 30, y + h * 0.62, cx - 14, y + h * 0.6]).fill('#3a2a4a').stroke(line); // hanging coat
      g.ellipse(cx - 18, y + 12, 16, 7).fill('#1a1f33').stroke({ width: 2, color: INK }); // hat
      break;
    }
    case 'plant': {
      g.poly([x + w * 0.2, y + h * 0.62, x + w * 0.8, y + h * 0.62, x + w * 0.7, y + h, x + w * 0.3, y + h]).fill('#6a3a28').stroke(line);
      for (const [dx, dy, r] of [[0.5, 0.25, 0.28], [0.3, 0.4, 0.22], [0.7, 0.4, 0.22], [0.5, 0.48, 0.2]] as const) {
        g.ellipse(x + w * dx, y + h * dy, w * r, h * 0.16).fill('#2f6a4a').stroke({ width: 2, color: INK, alpha: 0.7 });
      }
      g.moveTo(x + w * 0.5, y + h * 0.62).lineTo(x + w * 0.5, y + h * 0.3).stroke({ width: 3, color: '#24503a' });
      break;
    }
    case 'radiator': {
      g.roundRect(x, y, w, h, 6).fill('#5a6280').stroke(line);
      for (let rx = x + 10; rx < x + w - 6; rx += 16) g.roundRect(rx, y + 6, 10, h - 16, 4).fill('#6e7696');
      g.rect(x + 6, y + h - 10, 8, 10).fill(INK);
      g.rect(x + w - 14, y + h - 10, 8, 10).fill(INK);
      break;
    }
    case 'water_cooler': {
      g.roundRect(x + w * 0.18, y, w * 0.64, h * 0.34, 10).fill({ color: '#8fd6ff', alpha: 0.75 }).stroke(line);
      g.roundRect(x, y + h * 0.34, w, h * 0.66, 6).fill('#d9dde8').stroke(line);
      g.rect(x + w * 0.3, y + h * 0.42, 10, 8).fill('#ff4f6c');
      g.rect(x + w * 0.55, y + h * 0.42, 10, 8).fill('#22a8ff');
      break;
    }
    case 'trash_can': {
      g.poly([x + 4, y + 8, x + w - 4, y + 8, x + w - 10, y + h, x + 10, y + h]).fill('#3a4058').stroke(line);
      g.roundRect(x, y, w, 10, 4).fill('#4a5270').stroke({ width: 2, color: INK });
      for (let i = 1; i < 4; i++) g.moveTo(x + (w / 4) * i, y + 14).lineTo(x + (w / 4) * i - 2, y + h - 6).stroke({ width: 2, color: INK, alpha: 0.4 });
      g.poly([x + w * 0.3, y, x + w * 0.45, y - 12, x + w * 0.6, y]).fill('#e8e2d0'); // crumpled paper
      break;
    }
    case 'vending_machine': {
      g.roundRect(x, y, w, h, 8).fill('#7a1f3a').stroke(line);
      glow(g, x + 12, y + 14, w * 0.62, h * 0.6, accent, 4);
      g.rect(x + 12, y + 14, w * 0.62, h * 0.6).fill('#0b1a2a');
      for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) g.roundRect(x + 20 + k * (w * 0.19), y + 24 + r * (h * 0.14), w * 0.13, h * 0.09, 3).fill(['#ffb347', '#22e4ff', '#ff2bd6', '#6dff9e'][(r + k) % 4]);
      g.rect(x + w * 0.72, y + 30, w * 0.18, h * 0.3).fill('#2a0f1a');
      g.rect(x + 12, y + h * 0.8, w * 0.62, h * 0.1).fill(INK);
      break;
    }
    case 'shelves': {
      g.rect(x, y, w, h).fill('#2a2f45').stroke(line);
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const sy = y + (h / rows) * (r + 1) - 8;
        g.rect(x + 4, sy, w - 8, 8).fill(METAL);
        let bx = x + 10;
        let k = 0;
        while (bx < x + w - 30) {
          const bw = 26 + ((r * 7 + k * 13) % 30);
          const bh = h / rows - 20 - ((k * 11) % 20);
          g.rect(bx, sy - bh, bw, bh).fill(['#8a6440', '#5a4a32', '#6a5440'][(r + k) % 3]).stroke({ width: 2, color: INK, alpha: 0.6 });
          bx += bw + 6;
          k++;
        }
      }
      break;
    }
    case 'parcels': {
      const boxes = [[0, 0.45, 0.42, 0.55], [0.44, 0.35, 0.36, 0.65], [0.08, 0, 0.3, 0.43], [0.82, 0.6, 0.18, 0.4]] as const;
      for (const [bx, by, bw, bh] of boxes) {
        g.rect(x + w * bx, y + h * by, w * bw, h * bh).fill('#8a6440').stroke(line);
        g.rect(x + w * bx + (w * bw) / 2 - 4, y + h * by, 8, h * bh).fill({ color: '#d8c09a', alpha: 0.7 }); // tape
      }
      g.rect(x + w * 0.48, y + h * 0.5, w * 0.2, h * 0.12).fill('#e8e2d0'); // label
      break;
    }
    case 'stove': {
      g.rect(x, y + h * 0.4, w, h * 0.6).fill('#3a4058').stroke(line);
      g.rect(x + 10, y + h * 0.55, w - 20, h * 0.3).fill('#2a2f45').stroke({ width: 2, color: INK });
      for (let i = 0; i < 2; i++) {
        const px = x + w * 0.28 + i * w * 0.44;
        g.roundRect(px - w * 0.18, y + h * 0.12, w * 0.36, h * 0.28, 6).fill('#8a90a8').stroke(line); // pot
        g.ellipse(px, y + h * 0.4, w * 0.16, 6).fill({ color: '#ff7a2b', alpha: 0.8 }); // flame
        for (let k = 0; k < 3; k++) g.moveTo(px - 12 + k * 12, y + h * 0.1).quadraticCurveTo(px - 4 + k * 12, y - 10, px - 12 + k * 12, y - 30).stroke({ width: 2, color: '#ffffff', alpha: 0.25 });
      }
      break;
    }
    case 'fridge': {
      g.roundRect(x, y, w, h, 8).fill('#c9d2e6').stroke(line);
      g.moveTo(x, y + h * 0.36).lineTo(x + w, y + h * 0.36).stroke({ width: 3, color: INK, alpha: 0.7 });
      g.rect(x + w - 16, y + 20, 6, h * 0.12).fill('#5a6280');
      g.rect(x + w - 16, y + h * 0.44, 6, h * 0.2).fill('#5a6280');
      for (const [mx, my, c] of [[0.2, 0.5, '#ff2bd6'], [0.42, 0.58, '#ffb347'], [0.25, 0.7, '#22e4ff']] as const) g.rect(x + w * mx, y + h * my, 18, 14).fill(c); // magnets and notes
      break;
    }
    case 'cones': {
      const n = Math.max(2, Math.round(w / 60));
      for (let i = 0; i < n; i++) {
        const cx = x + (w / n) * (i + 0.5);
        g.poly([cx - 22, y + h, cx + 22, y + h, cx + 6, y, cx - 6, y]).fill('#ff7a2b').stroke(line);
        g.rect(cx - 14, y + h * 0.45, 28, 8).fill('#f4f6ff');
      }
      break;
    }
    case 'rope_coil': {
      for (let i = 0; i < 4; i++) g.ellipse(x + w / 2, y + h - 10 - i * 7, w / 2 - i * 6, 10).fill('#8a6440').stroke({ width: 2, color: INK });
      break;
    }
    case 'pole': {
      g.rect(x + w / 2 - 6, y, 12, h).fill('#1c2134').stroke({ width: 2, color: INK });
      g.rect(x, y + h - 12, w, 12).fill('#1c2134');
      break;
    }
    case 'warehouse_wall': {
      // corrugated steel: each ridge has a lit face and a shadowed face
      g.rect(x, y, w, h).fill('#2a3a4c').stroke(line);
      for (let cx = x; cx < x + w; cx += 22) {
        g.rect(cx, y + 30, 8, h - 30).fill({ color: '#ffffff', alpha: 0.06 });
        g.rect(cx + 13, y + 30, 6, h - 30).fill({ color: '#000000', alpha: 0.3 });
      }
      // panel seams, rust running from the bolts, grime splashed up from the ground
      for (let py = y + 30 + (h - 30) / 3; py < y + h - 20; py += (h - 30) / 3) g.rect(x, py, w, 3).fill({ color: INK, alpha: 0.5 });
      for (let i = 0; i < 9; i++) {
        const rx = x + 30 + ((i * 137) % (w - 60));
        const rh = 60 + ((i * 53) % 140);
        g.rect(rx, y + 34, 5 + (i % 3) * 3, rh).fill({ color: '#8a4a2a', alpha: 0.22 });
      }
      g.rect(x, y + h - 70, w, 70).fill({ color: '#000000', alpha: 0.25 });
      g.rect(x - 14, y, w + 28, 30).fill('#34475c').stroke(line); // roof edge and gutter
      g.rect(x - 14, y + 26, w + 28, 6).fill({ color: '#000000', alpha: 0.4 });
      for (const dx of [6, w - 18]) g.rect(x + dx, y + 30, 12, h - 30).fill('#26364a').stroke({ width: 2, color: INK }); // downpipes
      for (let i = 0; i < 3; i++) g.rect(x + 40 + i * (w / 3), y + 60, 60, 26).fill({ color: '#ffd27a', alpha: 0.35 }).stroke({ width: 2, color: INK }); // high windows, lit inside
      break;
    }
    case 'poster': {
      g.rect(x, y, w, h).fill('#e8e2d0').stroke(line);
      g.rect(x + 8, y + 8, w - 16, h * 0.55).fill(accent);
      g.circle(x + w / 2, y + h * 0.32, Math.min(w, h) * 0.16).fill('#0a0d1a');
      for (let i = 0; i < 3; i++) g.rect(x + 12, y + h * 0.7 + i * 12, (w - 24) * (1 - i * 0.25), 5).fill('#3a4058');
      g.poly([x + w - 18, y + h, x + w, y + h - 18, x + w, y + h]).fill('#b8ae96'); // curled corner
      break;
    }
    case 'wall_clock': {
      const r = Math.min(w, h) / 2;
      g.circle(x + w / 2, y + h / 2, r).fill('#e8e2d0').stroke({ width: 4, color: INK });
      g.moveTo(x + w / 2, y + h / 2).lineTo(x + w / 2, y + h / 2 - r * 0.6).stroke({ width: 3, color: INK });
      g.moveTo(x + w / 2, y + h / 2).lineTo(x + w / 2 + r * 0.45, y + h / 2 + r * 0.2).stroke({ width: 3, color: INK });
      break;
    }
    case 'menu_board': {
      g.roundRect(x, y, w, h, 6).fill('#1a1410').stroke({ width: 4, color: WOOD });
      const items = ['TONKOTSU', 'SHOYU', 'DAN DAN', 'MISO', 'UDON'];
      items.slice(0, Math.max(2, Math.floor((h - 30) / 30))).forEach((it, i) => {
        text(it, x + w * 0.38, y + 26 + i * 30, 16, '#ffd27a');
        text('¥' + (900 + i * 150), x + w * 0.82, y + 26 + i * 30, 16, accent);
      });
      break;
    }
    case 'cubbies': {
      g.rect(x, y, w, h).fill('#3a2c22').stroke(line);
      const cols = Math.round(w / 60);
      const rows = Math.round(h / 60);
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < cols; k++) {
          const cx = x + 6 + k * ((w - 12) / cols);
          const cy = y + 6 + r * ((h - 12) / rows);
          g.rect(cx, cy, (w - 12) / cols - 6, (h - 12) / rows - 6).fill('#1a120c');
          if ((r * 3 + k) % 3) g.rect(cx + 6, cy + 10, (w - 12) / cols - 18, (h - 12) / rows - 18).fill(['#e8e2d0', '#cfe6ff', '#f3c6d6'][(r + k) % 3]);
        }
      break;
    }
    case 'route_map': {
      g.roundRect(x, y, w, h, 6).fill('#e9ecf5').stroke(line);
      const lines = [['#22e4ff', 0.3], ['#ff2bd6', 0.55], ['#ffb347', 0.78]] as const;
      for (const [c, ly] of lines) {
        g.moveTo(x + 20, y + h * ly).lineTo(x + w * 0.45, y + h * ly).lineTo(x + w * 0.6, y + h * (ly - 0.12)).lineTo(x + w - 20, y + h * (ly - 0.12)).stroke({ width: 6, color: c, cap: 'round' });
        for (let i = 0; i < 5; i++) g.circle(x + 20 + i * ((w - 40) / 4), y + h * (i < 3 ? ly : ly - 0.12), 6).fill('#ffffff').stroke({ width: 2, color: INK });
      }
      text('LINES', x + 40, y + 16, 14, '#1b2550');
      break;
    }
    case 'extinguisher': {
      g.roundRect(x + 4, y + 16, w - 8, h - 16, 8).fill('#d92b3a').stroke(line);
      g.rect(x + w / 2 - 5, y + 4, 10, 14).fill(INK);
      g.moveTo(x + w / 2, y + 8).quadraticCurveTo(x + w + 6, y + 10, x + w - 4, y + h * 0.6).stroke({ width: 3, color: INK });
      g.rect(x + 8, y + h * 0.5, w - 16, 10).fill('#f4f6ff');
      break;
    }
    case 'ac_unit': {
      g.roundRect(x, y, w, h, 6).fill('#8a90a8').stroke(line);
      g.circle(x + w * 0.62, y + h / 2, h * 0.36).fill('#3a4058').stroke({ width: 2, color: INK });
      for (let i = 0; i < 4; i++) g.rect(x + 10, y + 12 + i * ((h - 24) / 4), w * 0.3, 4).fill(INK);
      g.moveTo(x + w * 0.2, y + h).lineTo(x + w * 0.2, y + h + 14).stroke({ width: 2, color: '#9fdcff', alpha: 0.5 }); // drip
      break;
    }
    case 'lifebuoy': {
      const r = Math.min(w, h) / 2;
      g.circle(x + w / 2, y + h / 2, r).fill('#f4f6ff').stroke(line);
      for (let i = 0; i < 4; i++) {
        // Start each band at its own arc: an arc without a moveTo is joined from (0, 0).
        const a0 = (i * Math.PI) / 2;
        g.moveTo(x + w / 2 + Math.cos(a0) * r * 0.8, y + h / 2 + Math.sin(a0) * r * 0.8).arc(x + w / 2, y + h / 2, r * 0.8, a0, a0 + 0.6).stroke({ width: r * 0.35, color: '#e0303c' });
      }
      g.circle(x + w / 2, y + h / 2, r * 0.45).fill('#1c2a3a').stroke({ width: 2, color: INK });
      break;
    }
    case 'floodlight': {
      g.rect(x + w * 0.4, y + h * 0.5, w * 0.2, h * 0.5).fill(METAL);
      g.poly([x, y, x + w, y + h * 0.1, x + w * 0.85, y + h * 0.55, x + w * 0.1, y + h * 0.5]).fill('#2a2f45').stroke(line);
      g.poly([x + 8, y + 8, x + w - 10, y + h * 0.15, x + w * 0.8, y + h * 0.45, x + w * 0.15, y + h * 0.42]).fill('#fff2c6');
      break;
    }
    case 'ceiling_fan': {
      const cx = x + w / 2;
      g.rect(cx - 3, y, 6, h * 0.5).fill(INK);
      g.ellipse(cx, y + h * 0.6, 16, 10).fill(METAL).stroke({ width: 2, color: INK });
      g.ellipse(cx - w * 0.28, y + h * 0.62, w * 0.24, 6).fill(WOOD).stroke({ width: 2, color: INK });
      g.ellipse(cx + w * 0.28, y + h * 0.62, w * 0.24, 6).fill(WOOD).stroke({ width: 2, color: INK });
      break;
    }
    default:
      g.roundRect(x, y, w, h, 10).fill({ color: '#0a0e1f', alpha: 0.78 }).stroke({ width: 3, color: accent, alpha: 0.45 });
  }
  return c;
}

/**
 * The words a prop carries in the story, drawn over its generated art (image generators can't
 * be trusted with text): a sign's name, a locker's number, the HALCYON stencil, the menu.
 */
export function propText(prop: string, x: number, y: number, w: number, h: number, accent: string, label?: string): Container | null {
  const c = new Container();
  const text = (s: string, tx: number, ty: number, size: number, color: string) => {
    const t = new Text({ text: s, style: { fontFamily: 'JetBrains Mono, monospace', fontSize: size, fill: color, fontWeight: '700', stroke: { color: INK, width: 4 } } });
    t.anchor.set(0.5);
    t.position.set(tx, ty);
    c.addChild(t);
  };
  switch (prop) {
    case 'sign':
      if (label) text(label, x + w / 2, y + h / 2, Math.min(40, h * 0.5), accent);
      break;
    case 'locker':
      text(label ?? '14', x + w / 2, y + h * 0.3, 26, accent);
      break;
    case 'crates':
      text('HALCYON', x + w * 0.3, y + h * 0.75, 18, '#d9d2c0');
      text('HALCYON', x + w * 0.7, y + h * 0.75, 18, '#d9d2c0');
      text('HALCYON', x + w * 0.62, y + h * 0.42, 18, '#d9d2c0');
      break;
    case 'menu_board': {
      const items = ['TONKOTSU', 'SHOYU', 'DAN DAN', 'MISO', 'UDON'];
      items.slice(0, Math.max(2, Math.floor((h - 40) / 30))).forEach((it, i) => {
        text(it, x + w * 0.4, y + 32 + i * 30, 16, '#ffd27a');
        text('¥' + (900 + i * 150), x + w * 0.8, y + 32 + i * 30, 16, accent);
      });
      break;
    }
    default:
      return null;
  }
  return c;
}
