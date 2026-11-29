// Key art: a seeded neon skyline in the rain, drawn as SVG. Used behind the title on case
// select and across the top of the case-closed screen.
import { useMemo } from 'react';

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const NEON = ['#ff2bd6', '#22e4ff', '#ffb347'];

export function Skyline({ seed = 7, height = 260 }: { seed?: number; height?: number }) {
  const { far, near, windows, signs, rain } = useMemo(() => {
    const r = rng(seed * 9973 + 11);
    const far: string[] = [];
    const near: { x: number; w: number; h: number }[] = [];
    const windows: { x: number; y: number; c: string; o: number }[] = [];
    const signs: { x: number; y: number; w: number; c: string }[] = [];
    for (let x = -20; x < 1220; ) {
      const w = 40 + r() * 70;
      far.push(`M${x} 260V${120 + r() * 80}h${w}V260Z`);
      x += w + 4;
    }
    for (let x = -10; x < 1220; ) {
      const w = 60 + r() * 110;
      const h = 90 + r() * 140;
      near.push({ x, w, h });
      for (let wy = 260 - h + 14; wy < 250; wy += 16) {
        for (let wx = x + 8; wx < x + w - 10; wx += 14) if (r() < 0.2) windows.push({ x: wx, y: wy, c: NEON[Math.floor(r() * 3)], o: 0.4 + r() * 0.5 });
      }
      if (r() < 0.3) signs.push({ x: x + w * 0.2, y: 260 - h + 18, w: w * 0.6, c: NEON[Math.floor(r() * 3)] });
      x += w + r() * 10;
    }
    const rain = Array.from({ length: 70 }, () => ({ x: r() * 1200, y: r() * 260, l: 8 + r() * 14 }));
    return { far, near, windows, signs, rain };
  }, [seed]);

  return (
    <svg className="skyline" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" style={{ height }} aria-hidden>
      <defs>
        <linearGradient id="sky-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070f" stopOpacity="0" />
          <stop offset="1" stopColor="#05070f" stopOpacity="1" />
        </linearGradient>
      </defs>
      <path d={far.join('')} fill="#12183a" />
      {near.map((b, i) => (
        <rect key={i} x={b.x} y={260 - b.h} width={b.w} height={b.h} fill="#1b2353" />
      ))}
      {windows.map((w, i) => (
        <rect key={i} x={w.x} y={w.y} width={6} height={8} fill={w.c} opacity={w.o} />
      ))}
      {signs.map((s, i) => (
        <rect key={i} x={s.x} y={s.y} width={s.w} height={8} fill={s.c} opacity={0.9} />
      ))}
      <g stroke="#9fdcff" strokeOpacity="0.25" strokeWidth="1">
        {rain.map((d, i) => (
          <line key={i} x1={d.x} y1={d.y} x2={d.x - 3} y2={d.y + d.l} />
        ))}
      </g>
      <rect x="0" y="150" width="1200" height="110" fill="url(#sky-fade)" />
    </svg>
  );
}
