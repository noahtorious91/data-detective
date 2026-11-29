// Dialogue portraits drawn as SVG busts from each character's art-bible signature details,
// so they match the in-scene rigs until final AI-generated portraits replace them.
import { CAST } from '../engine/content';
import { useGame } from '../engine/store';

interface Spec {
  skin: string;
  hair: string;
  style: 'undercut' | 'crop' | 'curls' | 'bun' | 'bald' | 'long' | 'silver';
  coat: string;
  extra?: 'headset' | 'helmet' | 'chopsticks' | 'glasses' | 'beard' | 'badge' | 'earring' | 'lanyard' | 'deck';
  bot?: boolean;
}

const SPECS: Record<string, Spec> = {
  juno: { skin: '#c9a48a', hair: '#0d0f1c', style: 'undercut', coat: '#2b3350', extra: 'deck' },
  mags: { skin: '#8d5a3b', hair: '#1a120c', style: 'curls', coat: '#4a3a2a', extra: 'headset' },
  wren: { skin: '#e0b896', hair: '#26141f', style: 'crop', coat: '#3a2240', extra: 'helmet' },
  tully: { skin: '#b07a55', hair: '#22160f', style: 'bun', coat: '#6b2a4a', extra: 'chopsticks' },
  p7: { skin: '#0b2530', hair: '#454c66', style: 'bald', coat: '#454c66', bot: true },
  dex: { skin: '#d8b08c', hair: '#5a3a1a', style: 'crop', coat: '#2f4a2a' },
  rosa: { skin: '#a8755a', hair: '#2b1b14', style: 'long', coat: '#4a2a2a', extra: 'badge' },
  ansel: { skin: '#e6c4a8', hair: '#4a3a2a', style: 'crop', coat: '#2f3a2f', extra: 'glasses' },
  sol: { skin: '#b89a80', hair: '#c9c9c9', style: 'bald', coat: '#4a3c22', extra: 'beard' },
  mira: { skin: '#9a6a50', hair: '#141018', style: 'crop', coat: '#2c2448', extra: 'earring' },
  selene: { skin: '#e8d2c0', hair: '#d8dbe6', style: 'silver', coat: '#e9ecf5' },
  adeyemi: { skin: '#6b4430', hair: '#141414', style: 'crop', coat: '#1d2a4d', extra: 'glasses' },
  narrator: { skin: '#9aa4c7', hair: '#1b2550', style: 'crop', coat: '#1b2550' },
};

function Hair({ s }: { s: Spec }) {
  switch (s.style) {
    case 'undercut':
      return <path d="M25 33c0-11 8-18 19-18 9 0 16 5 17 13l-6-2c-5 6-17 7-30 7Z" fill={s.hair} />;
    case 'curls':
      return (
        <g fill={s.hair}>
          {[[26, 30], [32, 22], [41, 18], [50, 20], [57, 27], [60, 36], [24, 39]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={7} />
          ))}
        </g>
      );
    case 'bun':
      return (
        <g fill={s.hair}>
          <circle cx={44} cy={12} r={7} />
          <path d="M25 33c1-12 9-18 19-18s18 6 18 18c-6-6-30-6-37 0Z" />
        </g>
      );
    case 'long':
      return <path d="M24 34c0-12 9-19 20-19s20 7 20 19v26h-8V36c-4-6-20-6-24 0v24h-8Z" fill={s.hair} />;
    case 'silver':
      return <path d="M25 36c0-13 9-20 19-20s19 7 19 20c-3-4-8-8-12-9-6 4-17 6-26 9Z" fill={s.hair} />;
    case 'bald':
      return null;
    default:
      return <path d="M26 31c1-10 8-16 18-16s17 6 18 16c-8-5-28-5-36 0Z" fill={s.hair} />;
  }
}

export function Portrait({ speaker, size = 56 }: { speaker: string; size?: number }) {
  const cast = CAST[speaker] ?? CAST.narrator;
  // A generated portrait (art/characters/<id>/portrait.png), once promoted, replaces the drawn bust.
  const art = useGame((st) => st.caseBundle()?.artUrls[`characters/${speaker}/portrait`]);
  if (art) {
    return (
      <div className="portrait" style={{ borderColor: cast.color, boxShadow: `0 0 18px ${cast.color}55`, width: size, height: size }}>
        <img src={art} alt={cast.name || 'Narrator'} width={size} height={size} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
    );
  }
  const s = SPECS[speaker] ?? SPECS.narrator;
  const accent = cast.color;
  const id = `pg-${speaker}`;
  return (
    <div className="portrait" style={{ borderColor: accent, boxShadow: `0 0 18px ${accent}55`, width: size, height: size }}>
      <svg viewBox="0 0 88 88" width="100%" height="100%" role="img" aria-label={cast.name || 'Narrator'}>
        <defs>
          <radialGradient id={id} cx="70%" cy="30%" r="80%">
            <stop offset="0" stopColor={accent} stopOpacity="0.35" />
            <stop offset="1" stopColor="#070b18" />
          </radialGradient>
        </defs>
        <rect width="88" height="88" fill={`url(#${id})`} />
        {s.bot ? (
          <g>
            <rect x="12" y="58" width="64" height="40" rx="10" fill={s.coat} stroke="#05060c" strokeWidth="2.5" />
            <rect x="18" y="20" width="52" height="38" rx="8" fill="#141a2a" stroke="#05060c" strokeWidth="2.5" />
            <rect x="23" y="25" width="42" height="28" rx="5" fill={s.skin} />
            <circle cx="35" cy="36" r="3.5" fill={accent} />
            <circle cx="53" cy="36" r="3.5" fill={accent} />
            <path d="M34 45q10 6 20 0" stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M44 20v-8" stroke="#8a90a8" strokeWidth="2.5" />
            <circle cx="44" cy="10" r="3" fill={accent} />
          </g>
        ) : (
          <g>
            {/* shoulders and collar */}
            <path d="M8 92c2-18 14-28 36-28s34 10 36 28Z" fill={s.coat} stroke="#05060c" strokeWidth="2.5" />
            <path d="M36 64l8 12 8-12" fill="none" stroke={accent} strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="38" y="52" width="12" height="14" fill={s.skin} />
            {/* head */}
            <ellipse cx="44" cy="38" rx="17" ry="20" fill={s.skin} stroke="#05060c" strokeWidth="2.5" />
            {/* rim light from the neon side */}
            <path d="M58 26q5 12-2 26" stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.8" />
            <Hair s={s} />
            {/* eyes, brows, mouth */}
            <ellipse cx="37" cy="38" rx="3.2" ry="2.2" fill="#f4f6ff" />
            <ellipse cx="51" cy="38" rx="3.2" ry="2.2" fill="#f4f6ff" />
            <circle cx="38" cy="38" r="1.6" fill="#141626" />
            <circle cx="52" cy="38" r="1.6" fill="#141626" />
            <path d="M33 33l7-1.5M48 31.5l7 1.5" stroke="#141626" strokeWidth="2" strokeLinecap="round" />
            <path d="M39 48q5 2.5 10 0" stroke="#4a1f2a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            {s.extra === 'headset' && (
              <g fill="none" stroke="#1d2235" strokeWidth="3">
                <path d="M26 36a18 20 0 0 1 36 0" />
                <rect x="23" y="34" width="6" height="11" rx="2" fill="#1d2235" />
                <path d="M26 45q4 9 12 7" stroke={accent} strokeWidth="2" />
              </g>
            )}
            {s.extra === 'helmet' && <path d="M66 70a12 10 0 1 1 18 6" fill={accent} stroke="#05060c" strokeWidth="2" opacity="0.9" />}
            {s.extra === 'chopsticks' && <path d="M58 22l12-12M61 24l12-11" stroke="#d8b35a" strokeWidth="2.5" strokeLinecap="round" />}
            {s.extra === 'glasses' && (
              <g fill="none" stroke="#e6eefc" strokeWidth="1.8">
                <rect x="31" y="34" width="11" height="8" rx="2" />
                <rect x="46" y="34" width="11" height="8" rx="2" />
                <path d="M42 38h4" />
              </g>
            )}
            {s.extra === 'beard' && <path d="M28 44q16 26 32 0q-4 22-16 24t-16-24Z" fill={s.hair} />}
            {s.extra === 'badge' && <rect x="56" y="74" width="10" height="8" rx="2" fill="#d8b35a" />}
            {s.extra === 'earring' && <circle cx="27" cy="46" r="2.5" fill={accent} />}
            {s.extra === 'deck' && <rect x="62" y="78" width="16" height="8" rx="2" fill="#0b1a2a" stroke={accent} strokeWidth="2" />}
          </g>
        )}
      </svg>
    </div>
  );
}
