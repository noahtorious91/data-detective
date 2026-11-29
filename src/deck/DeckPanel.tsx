// The cyberdeck panel docked under the scene: terminal and SQL workbench tabs, the current
// lead pinned in its title bar (so the question sits where you type), a drag handle to
// resize the split with the scene, and a one-time tour on first open.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { activeObjectives } from '../engine/progress';
import { useGame } from '../engine/store';
import { Icon } from '../ui/Icon';
import { DeckTerminal } from './Terminal';
// The workbench pulls in Monaco (large); load it only when the SQL tab first opens.
const Workbench = lazy(() => import('./Workbench').then((m) => ({ default: m.Workbench })));

const HEIGHT_KEY = 'data-detective:deck-height';
const TOUR_KEY = 'data-detective:deck-tour-seen';

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      // storage blocked: fine for this session
    }
  },
};

function CurrentLead() {
  const c = useGame((s) => s.caseBundle());
  const p = useGame((s) => s.save.current);
  const hint = useGame((s) => s.hint);
  if (!c || !p) return null;
  const active = activeObjectives(c, p);
  const o = active.find((x) => !x.optional) ?? active[0];
  if (!o) return <div className="deck-lead muted">No open lead. Explore the scene.</div>;
  return (
    <div className="deck-lead" title={o.prompt}>
      <Icon name="objectives" size={16} />
      <span className="deck-lead-title">{o.title}</span>
      <span className="deck-lead-prompt">{o.prompt}</span>
      <button className="deck-lead-hint" onClick={() => hint()} title="Hint (tiers 3 and 4 cost favours)">
        <Icon name="hint" size={15} />
      </button>
    </div>
  );
}

export function DeckPanel() {
  const deckOpen = useGame((s) => s.deckOpen);
  const deckTab = useGame((s) => s.deckTab);
  const setDeck = useGame((s) => s.setDeck);
  const [height, setHeight] = useState(() => Number(store.get(HEIGHT_KEY)) || 0);
  const [tour, setTour] = useState(false);
  const dragging = useRef(false);

  useEffect(() => {
    if (deckOpen && !store.get(TOUR_KEY)) setTour(true);
  }, [deckOpen]);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    dragging.current = true;
    const startY = e.clientY;
    const section = (e.currentTarget as HTMLElement).parentElement!;
    const startH = section.getBoundingClientRect().height;
    const move = (ev: PointerEvent) => {
      if (!dragging.current) return;
      const max = window.innerHeight * 0.78;
      setHeight(Math.round(Math.max(180, Math.min(max, startH + (startY - ev.clientY)))));
    };
    const up = () => {
      dragging.current = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setHeight((h) => {
        store.set(HEIGHT_KEY, String(h));
        return h;
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <section className={`deck ${deckOpen ? 'open' : ''}`} aria-hidden={!deckOpen} style={deckOpen && height ? { height } : undefined}>
      <div className="deck-resize" onPointerDown={startDrag} role="separator" aria-orientation="horizontal" aria-label="Resize the deck" title="Drag to resize" />
      <nav className="deck-tabs">
        <span className="deck-brand">CYBERDECK</span>
        <button className={deckTab === 'terminal' ? 'active' : ''} onClick={() => setDeck(true, 'terminal')}>
          Terminal
        </button>
        <button className={deckTab === 'sql' ? 'active' : ''} onClick={() => setDeck(true, 'sql')}>
          SQL workbench
        </button>
        <CurrentLead />
        <button className="close" onClick={() => setDeck(false)}>
          <Icon name="down" size={16} /> close
        </button>
      </nav>
      <div className="deck-body">
        <div className={`deck-pane ${deckTab === 'terminal' ? '' : 'hidden'}`}>
          <DeckTerminal visible={deckOpen && deckTab === 'terminal'} />
        </div>
        <div className={`deck-pane ${deckTab === 'sql' ? '' : 'hidden'}`}>{deckOpen && deckTab === 'sql' && (
            <Suspense fallback={<p className="muted wb-loading">Booting the query editor…</p>}>
              <Workbench visible />
            </Suspense>
          )}</div>
        {tour && deckOpen && (
          <div className="deck-tour" role="dialog" aria-label="Your cyberdeck">
            <h4>Your cyberdeck</h4>
            <ol>
              <li><b>Terminal</b>: move around and grab evidence. Start with <code>help</code>, then <code>scan</code> and <code>connect</code> near machines.</li>
              <li><b>SQL workbench</b>: every CSV you <code>download</code> becomes a table. Write queries, press <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>Enter</kbd>.</li>
              <li>Your current lead is pinned in the bar above. Any query that gets the right answer solves it.</li>
              <li>Press <kbd>Tab</kbd> in the terminal to complete commands and file names.</li>
            </ol>
            <button
              className="btn primary small"
              onClick={() => {
                store.set(TOUR_KEY, '1');
                setTour(false);
              }}
            >
              Got it
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
