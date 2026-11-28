// Overhead city map. Locations unlock as clues reveal them; locked ones are dark silhouettes.
import { WORLD } from '../engine/content';
import { useGame } from '../engine/store';

export function MapView() {
  const c = useGame((s) => s.caseBundle())!;
  const p = useGame((s) => s.save.current)!;
  const travelTo = useGame((s) => s.travelTo);
  const caseLocs = new Map((c.meta.locations ?? []).map((l) => [l.id, l]));

  return (
    <div className="map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="map-streets" aria-hidden>
        {Array.from({ length: 18 }, (_, i) => (
          <line key={`h${i}`} x1="0" x2="100" y1={i * 6 + 2} y2={i * 6 + 4 + (i % 3)} />
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <line key={`v${i}`} y1="0" y2="100" x1={i * 7 + 1} x2={i * 7 + 3 - (i % 2) * 4} />
        ))}
        <path d="M0,92 C30,84 60,96 100,86 L100,100 L0,100 Z" className="map-water" />
      </svg>
      <h2 className="map-title">
        {WORLD.city} <span className="muted">— pick a destination</span>
      </h2>
      {WORLD.locations.map((loc) => {
        const inCase = caseLocs.has(loc.id);
        const unlocked = p.unlockedLocations.includes(loc.id);
        const visited = p.visitedLocations.includes(loc.id);
        const district = WORLD.districts.find((d) => d.id === loc.district)?.name;
        const cls = !inCase || !unlocked ? 'locked' : visited ? 'visited' : 'new';
        return (
          <button
            key={loc.id}
            className={`map-loc ${cls}`}
            style={{ left: `${loc.x}%`, top: `${loc.y}%` }}
            disabled={!inCase || !unlocked}
            onClick={() => travelTo(loc.id)}
            title={unlocked ? loc.name : 'Unknown'}
          >
            <span className="pin" />
            <span className="map-label">
              {unlocked && inCase ? loc.name : '???'}
              <small>{district}</small>
              {cls === 'new' && <em>new</em>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
