// Overhead map of Lumen Bay: districts, coast, transit lines and location markers.
// Locked districts are dark silhouettes; they light up when a case points there.
// Markers follow the spec: a pin where a lead is open, a dot once visited, a star where a
// side job (favour) is available.
import { WORLD } from '../engine/content';
import { activeObjectives } from '../engine/progress';
import { useGame } from '../engine/store';
import type { District } from '../engine/types';
import { Icon } from './Icon';

const HUES: Record<string, string> = {
  old_quarter: '#22e4ff', courier_row: '#ffb347', uptown: '#f5f7ff', precinct_9: '#d9534f',
  central: '#22e4ff', market_steps: '#ffc76b', dockside: '#ff2bd6', undercity: '#6b7392',
};

const poly = (pts: [number, number][]) => pts.map(([x, y]) => `${x},${y}`).join(' ');
const centroid = (pts: [number, number][]) => pts.reduce((a, [x, y]) => [a[0] + x / pts.length, a[1] + y / pts.length], [0, 0]);

export function MapView() {
  const c = useGame((s) => s.caseBundle())!;
  const p = useGame((s) => s.save.current)!;
  const travelTo = useGame((s) => s.travelTo);
  const caseLocs = new Map((c.meta.locations ?? []).map((l) => [l.id, l]));
  const locById = new Map(WORLD.locations.map((l) => [l.id, l]));
  const districts = WORLD.districts as District[];
  const lines = (WORLD as unknown as { lines?: { id: string; name: string; color: string; stops: string[] }[] }).lines ?? [];

  const isOpen = (id: string) => caseLocs.has(id) && p.unlockedLocations.includes(id);
  const litDistricts = new Set(WORLD.locations.filter((l) => isOpen(l.id)).map((l) => l.district));
  const active = activeObjectives(c, p);
  const leads = new Set(active.filter((o) => !o.optional && o.where).map((o) => o.where!));
  const favours = new Set(active.filter((o) => o.optional && o.where).map((o) => o.where!));

  return (
    <div className="map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="map-art" aria-hidden>
        <defs>
          <pattern id="streets" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M0 0H4M0 0V4" stroke="#22e4ff" strokeOpacity="0.07" strokeWidth="0.15" />
          </pattern>
        </defs>
        {/* sea */}
        <path d="M100 38 C92 52 93 66 86 80 C82 90 76 96 70 100 L100 100 Z" className="map-sea" />
        {districts.map((d) => {
          if (!d.shape) return null;
          const lit = litDistricts.has(d.id);
          const hue = HUES[d.id] ?? '#22e4ff';
          return (
            <g key={d.id} className={`district ${lit ? 'lit' : 'dark'} ${d.underground ? 'under' : ''}`}>
              <polygon points={poly(d.shape)} fill={lit ? hue : '#0a0f22'} fillOpacity={lit ? 0.1 : 0.85} stroke={lit ? hue : '#1b2550'} strokeOpacity={lit ? 0.7 : 1} vectorEffect="non-scaling-stroke" strokeWidth={lit ? 2 : 1} strokeDasharray={d.underground ? '6 5' : undefined} />
              <polygon points={poly(d.shape)} fill="url(#streets)" />
            </g>
          );
        })}
        {/* transit lines between known stops */}
        {lines.map((ln) => {
          const pts = ln.stops.map((s) => locById.get(s)).filter(Boolean) as { x: number; y: number; id: string }[];
          const opened = pts.filter((s) => isOpen(s.id)).length >= 2;
          return (
            <polyline key={ln.id} points={pts.map((s) => `${s.x},${s.y}`).join(' ')} fill="none" stroke={ln.color} strokeOpacity={opened ? 0.75 : 0.15} strokeWidth={opened ? 4 : 2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          );
        })}
      </svg>

      {districts.map((d) => {
        if (!d.shape) return null;
        const [x, y] = centroid(d.shape);
        return (
          <span key={d.id} className={`district-name ${litDistricts.has(d.id) ? 'lit' : ''}`} style={{ left: `${x}%`, top: `${y + (d.id === 'dockside' ? 10 : 7)}%` }}>
            {d.name}
          </span>
        );
      })}

      <h2 className="map-title">
        {WORLD.city} <span className="muted">· pick a destination</span>
      </h2>

      {WORLD.locations.map((loc) => {
        const inCase = caseLocs.has(loc.id);
        const unlocked = isOpen(loc.id);
        const visited = p.visitedLocations.includes(loc.id);
        const cls = !unlocked ? 'locked' : leads.has(loc.id) ? 'lead' : visited ? 'visited' : 'new';
        return (
          <button
            key={loc.id}
            className={`map-loc ${cls}`}
            style={{ left: `${loc.x}%`, top: `${loc.y}%` }}
            disabled={!unlocked}
            onClick={() => travelTo(loc.id)}
            title={unlocked ? loc.name : inCase ? 'Not found yet' : 'Later case'}
          >
            <span className="pin">{leads.has(loc.id) && unlocked ? <Icon name="pin" size={18} /> : null}</span>
            <span className="map-label">
              {unlocked ? loc.name : '???'}
              {unlocked && favours.has(loc.id) && (
                <em className="favour-badge" title="A side job here earns a favour">
                  <Icon name="star" size={12} /> side job
                </em>
              )}
              {cls === 'new' && <em>new</em>}
            </span>
          </button>
        );
      })}

      <div className="map-legend">
        <span><i className="lg lead" /> open lead</span>
        <span><i className="lg visited" /> visited</span>
        <span><i className="lg new" /> new</span>
        <span><Icon name="star" size={12} /> side job</span>
      </div>
    </div>
  );
}
