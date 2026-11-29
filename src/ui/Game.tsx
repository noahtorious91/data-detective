import { useEffect, useMemo, useRef, useState } from 'react';
import { WORLD } from '../engine/content';
import { activeObjectives, grade } from '../engine/progress';
import { useGame } from '../engine/store';
import type { Hotspot } from '../engine/types';
import { SceneView, type SceneCallbacks } from '../scene/SceneView';
import { DeckTerminal } from '../deck/Terminal';
import { Workbench } from '../deck/Workbench';
import { CaseFile } from './CaseFile';
import { EvidenceBoard } from './EvidenceBoard';
import { MapView } from './MapView';
import { Captions, Cutscene, DialogueBox, VerbMenu, typewriter } from './Overlays';
import { Icon } from './Icon';
import { useSettings } from '../engine/settings';

const IDLE_NUDGE_MS = 90_000;
const PANEL_KEY = 'data-detective:panel-collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(PANEL_KEY) === '1';
  } catch {
    return false;
  }
}

/** A short train ride along the city line between two locations. */
function TravelOverlay({ to }: { to: string }) {
  const from = useGame((s) => s.travelFrom);
  const loc = (id: string | null) => WORLD.locations.find((l) => l.id === id);
  const district = (id?: string) => WORLD.districts.find((d) => d.id === id)?.name ?? '';
  const a = loc(from);
  const b = loc(to);
  return (
    <div className="travel" role="status" aria-live="polite">
      <div className="travel-line">
        <div className="travel-stop">
          <span className="travel-dot" />
          <b>{a?.name ?? 'Street'}</b>
          <small>{district(a?.district)}</small>
        </div>
        <div className="travel-track">
          <span className="travel-train" />
        </div>
        <div className="travel-stop end">
          <span className="travel-dot" />
          <b>{b?.name}</b>
          <small>{district(b?.district)}</small>
        </div>
      </div>
      <p className="muted small">Next stop: {b?.name}</p>
    </div>
  );
}

/** Small HUD buttons beside the deck: sound on/off and settings. */
function HudTools() {
  const muted = useSettings((s) => s.muted);
  return (
    <div className="hud-tools">
      <button className="hud-icon" onMouseDown={(e) => e.preventDefault()} onClick={(e) => (e.stopPropagation(), useSettings.getState().set({ muted: !muted }))} title={muted ? 'Sound off' : 'Sound on'} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
        <Icon name={muted ? 'mute' : 'sound'} size={18} />
      </button>
      <button className="hud-icon" onMouseDown={(e) => e.preventDefault()} onClick={(e) => (e.stopPropagation(), useGame.getState().setSettingsOpen(true))} title="Settings" aria-label="Settings">
        <Icon name="settings" size={18} />
      </button>
    </div>
  );
}

/** While a conversation is open the scene is dimmed and can't be clicked. */
function DialogueDim() {
  const open = useGame((s) => s.dialogue !== null);
  const advance = useGame((s) => s.advanceDialogue);
  if (!open) return null;
  return <div className="modal-dim" onClick={advance} aria-hidden />;
}

/** Floating HUD button: the deck lives on Juno's forearm, not in a menu. */
function DeckButton() {
  const deckOpen = useGame((s) => s.deckOpen);
  const hasDeck = useGame((s) => s.save.current?.flags.includes('has_deck') ?? false);
  const setDeck = useGame((s) => s.setDeck);
  return (
    <button
      className={`hud-deck ${deckOpen ? 'on' : ''} ${hasDeck ? '' : 'missing'}`}
      // Don't take focus from the terminal; it focuses itself when the deck opens.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        setDeck(!deckOpen);
      }}
      title={hasDeck ? 'Cyberdeck (` key)' : 'Your deck is on the desk in your office'}
    >
      <Icon name="deck" size={20} />
      <span>{hasDeck ? (deckOpen ? 'Close deck' : 'Deck') : 'Deck: on the desk'}</span>
      {hasDeck && <kbd>`</kbd>}
    </button>
  );
}

export function Game() {
  const c = useGame((s) => s.caseBundle())!;
  const sceneId = useGame((s) => s.save.current?.sceneId ?? null);
  const startX = useGame((s) => s.save.current?.playerX ?? null);
  const deckOpen = useGame((s) => s.deckOpen);
  const deckTab = useGame((s) => s.deckTab);
  const setDeck = useGame((s) => s.setDeck);
  const travelling = useGame((s) => s.travelling);
  const [menu, setMenu] = useState<{ h: Hotspot; at: { x: number; y: number } } | null>(null);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggleCollapsed = (v: boolean) => {
    setCollapsed(v);
    try {
      localStorage.setItem(PANEL_KEY, v ? '1' : '0');
    } catch {
      // Storage blocked (private window); the panel still works for this session.
    }
  };
  const scene = sceneId ? c.scenes[sceneId] : null;

  const callbacks = useRef<SceneCallbacks>(null as unknown as SceneCallbacks);
  callbacks.current = useMemo<SceneCallbacks>(
    () => ({
      onHotspot: (h, at) => {
        const s = useGame.getState();
        if (!s.dialogue && !s.cutscene) setMenu({ h, at });
      },
      onExit: (h) => useGame.getState().interact(h, 'use'),
      onBackground: () => setMenu(null),
      onMoved: (x) => useGame.getState().setPlayerX(x),
      hasSelectedItem: () => useGame.getState().selectedItem !== null,
      onUseItem: (h) => useGame.getState().useSelectedItemOn(h),
      talkingSpeaker: () => typewriter.speaker,
    }),
    [],
  );

  useEffect(() => setMenu(null), [sceneId]);

  // Idle nudge: after ~90s without activity on an open objective, Juno thinks out loud.
  useEffect(() => {
    const t = setInterval(() => {
      const s = useGame.getState();
      const p = s.progress();
      const cb = s.caseBundle();
      if (!p || !cb || s.dialogue || s.cutscene || s.captions.length) return;
      if (Date.now() - s.lastActivity < IDLE_NUDGE_MS) return;
      const o = activeObjectives(cb, p).find((x) => !x.optional);
      if (o) s.say(cb.hints[o.id]?.nudge ?? o.prompt, undefined, 'Nudge');
      s.touch();
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // Keyboard: backtick toggles the deck.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '`' && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        setDeck(!useGame.getState().deckOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setDeck]);

  const travelName = travelling ? WORLD.locations.find((l) => l.id === travelling)?.name : null;

  return (
    <div className={`game ${deckOpen ? 'deck-open' : ''} ${collapsed ? 'panel-collapsed' : ''}`} onClick={() => useGame.getState().touch()}>
      <main className="stage">
        <div className="viewport">
          {scene ? <SceneView key={scene.id} scene={scene} startX={startX} callbacks={callbacks} art={c.artUrls} /> : <MapView />}
          {scene && <div className="scene-name">{scene.name}</div>}
          <DeckButton />
          <HudTools />
          {menu && <VerbMenu hotspot={menu.h} at={menu.at} onClose={() => setMenu(null)} />}
          <Captions />
          <DialogueDim />
          <DialogueBox />
          {travelName && <TravelOverlay to={travelling!} />}
        </div>
        <section className={`deck ${deckOpen ? 'open' : ''}`} aria-hidden={!deckOpen}>
          <nav className="deck-tabs">
            <span className="deck-brand">CYBERDECK</span>
            <button className={deckTab === 'terminal' ? 'active' : ''} onClick={() => setDeck(true, 'terminal')}>
              Terminal
            </button>
            <button className={deckTab === 'sql' ? 'active' : ''} onClick={() => setDeck(true, 'sql')}>
              SQL workbench
            </button>
            <button className="close" onClick={() => setDeck(false)}>
              <Icon name="down" size={16} /> close
            </button>
          </nav>
          <div className="deck-body">
            <div className={`deck-pane ${deckTab === 'terminal' ? '' : 'hidden'}`}>
              <DeckTerminal visible={deckOpen && deckTab === 'terminal'} />
            </div>
            <div className={`deck-pane ${deckTab === 'sql' ? '' : 'hidden'}`}>
              {deckOpen && deckTab === 'sql' && <Workbench visible />}
            </div>
          </div>
        </section>
      </main>
      <CaseFile collapsed={collapsed} onToggle={toggleCollapsed} />
      <EvidenceBoard />
      <Cutscene />
    </div>
  );
}

export function CaseComplete() {
  const c = useGame((s) => s.caseBundle());
  const p = useGame((s) => s.save.current);
  const quit = useGame((s) => s.quitToSelect);
  if (!c || !p) return null;
  const optional = c.objectives.filter((o) => o.optional);
  return (
    <div className="complete">
      <h1>Case closed</h1>
      <h2>{c.meta.title}</h2>
      <div className="grade-big">{grade(c, p)}</div>
      <ul>
        <li>Objectives: {p.done.length} / {c.objectives.length}</li>
        <li>Side jobs: {optional.filter((o) => p.done.includes(o.id)).length} / {optional.length}</li>
        <li>Tully's tips used: {p.tipsUsed} · Solutions used: {p.solutionsUsed}</li>
      </ul>
      <section className="debrief">
        <h3>Debrief</h3>
        <p>
          You filtered rows with <code>WHERE</code>, matched patterns with <code>LIKE</code>, sorted with <code>ORDER BY</code>, cut to the
          answer with <code>LIMIT</code>, and summarised with <code>COUNT</code>, <code>GROUP BY</code> and <code>DISTINCT</code>. Every
          answer was a question asked of a table. Next case, the tables start talking to each other: joins.
        </p>
      </section>
      <button className="btn primary" onClick={quit}>Back to case select</button>
    </div>
  );
}
