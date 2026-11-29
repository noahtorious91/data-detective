import { useEffect, useMemo, useRef, useState } from 'react';
import { CASES, SKILLS, WORLD } from '../engine/content';
import { Skyline } from './Skyline';
import { activeObjectives, grade } from '../engine/progress';
import { useGame } from '../engine/store';
import type { Hotspot, SceneDef } from '../engine/types';
import { SceneView, type SceneCallbacks } from '../scene/SceneView';
import { DeckPanel } from '../deck/DeckPanel';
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

/**
 * "Look around": every object, person and exit in the scene as a keyboard-reachable list,
 * so the game can be played without a mouse. Opens with the HUD button or L.
 */
function LookAround({ scene, onPick }: { scene: SceneDef; onPick: (h: Hotspot, at: { x: number; y: number }) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey) return;
      const s = useGame.getState();
      if (s.deckOpen || s.dialogue || s.cutscene) return;
      if (e.key.toLowerCase() === 'l') setOpen((o) => !o);
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (open) ref.current?.querySelector('button')?.focus();
  }, [open]);
  const kinds = { npc: 'Person', object: 'Object', exit: 'Exit' } as const;
  return (
    <>
      <button className="hud-icon look-btn" onMouseDown={(e) => e.preventDefault()} onClick={(e) => (e.stopPropagation(), setOpen(!open))} title="Look around (L)" aria-label="Look around" aria-expanded={open}>
        <Icon name="look" size={18} />
      </button>
      {open && (
        <div className="look-around" ref={ref} role="menu" aria-label={`Things in ${scene.name}`} onClick={(e) => e.stopPropagation()}>
          <div className="verb-title">{scene.name}</div>
          {scene.hotspots.map((h) => (
            <button
              key={h.id}
              role="menuitem"
              onClick={(e) => {
                setOpen(false);
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                if (h.kind === 'exit') useGame.getState().interact(h, 'use');
                else if (useGame.getState().selectedItem) useGame.getState().useSelectedItemOn(h);
                else onPick(h, { x: r.right + 90, y: r.bottom + 40 });
              }}
            >
              <Icon name={h.kind === 'npc' ? 'talk' : h.kind === 'exit' ? 'right' : 'look'} size={16} />
              <span>{h.name}</span>
              <small>{kinds[h.kind]}</small>
            </button>
          ))}
        </div>
      )}
    </>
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
          {scene ? <SceneView key={scene.id} scene={scene} startX={startX} callbacks={callbacks} art={c.artUrls} rigs={c.figureRigs} /> : <MapView />}
          {scene && <div className="scene-name">{scene.name}</div>}
          <DeckButton />
          <HudTools />
          {scene && <LookAround scene={scene} onPick={(h, at) => setMenu({ h, at })} />}
          {menu && <VerbMenu hotspot={menu.h} at={menu.at} onClose={() => setMenu(null)} />}
          <Captions />
          <DialogueDim />
          <DialogueBox />
          {travelName && <TravelOverlay to={travelling!} />}
        </div>
        <DeckPanel />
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
  const objectiveById = new Map(c.objectives.map((o) => [o.id, o]));
  const learned = [...new Set(c.objectives.filter((o) => p.done.includes(o.id)).flatMap((o) => o.teaches ?? []))];
  const skills = SKILLS.nodes.filter((n) => learned.includes(n.id));
  const next = c.meta.unlocks?.[0] ? CASES.find((x) => x.meta.id === c.meta.unlocks![0]) : undefined;
  return (
    <div className="complete">
      <header className="complete-hero">
        <Skyline seed={c.meta.number + 3} height={220} />
        <div className="complete-title">
          <p className="tier">Case {c.meta.number} · {c.meta.tier}</p>
          <h1>Case closed</h1>
          <h2>{c.meta.title}</h2>
        </div>
        <div className="grade-big" aria-label={`Grade ${grade(c, p)}`}>{grade(c, p)}</div>
      </header>

      <div className="complete-body">
        <section className="trail">
          <h3>The trail</h3>
          <ol>
            {p.clues.map((id) => {
              const clue = c.clues[id];
              const how = clue?.revealed_by ? objectiveById.get(clue.revealed_by) : undefined;
              return (
                <li key={id}>
                  <span className="trail-pin" />
                  <div>
                    <strong>{clue?.title}</strong>
                    <p>{clue?.text}</p>
                    {clue?.snippet && <code className="snippet">{clue.snippet}</code>}
                    {how && <p className="small muted">Found with: {how.title}{how.skill ? ` · ${how.skill}` : ''}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <aside className="complete-side">
          <section>
            <h3>Skills learned</h3>
            <div className="chips">
              {skills.map((s) => (
                <button key={s.id} className="chip chip-link" onClick={() => useGame.getState().openTutorial(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
            <button className="link small" onClick={() => useGame.getState().openTutorial('trees')}>
              <Icon name="skills" size={14} /> Open the skill trees
            </button>
          </section>
          <section>
            <h3>Case file</h3>
            <ul className="stats">
              <li><b>{p.done.length}</b> / {c.objectives.length} objectives</li>
              <li><b>{optional.filter((o) => p.done.includes(o.id)).length}</b> / {optional.length} side jobs</li>
              <li><b>{p.tipsUsed}</b> tips · <b>{p.solutionsUsed}</b> solutions used</li>
            </ul>
          </section>
          <section className="debrief">
            <h3>Debrief</h3>
            <p>
              You filtered with <code>WHERE</code>, matched patterns with <code>LIKE</code>, sorted with <code>ORDER BY</code>, cut to
              the answer with <code>LIMIT</code>, and summarised with <code>COUNT</code>, <code>GROUP BY</code> and <code>DISTINCT</code>.
              Every answer was a question asked of one table.
            </p>
          </section>
          {next && (
            <section className="next-case">
              <p className="tier">Next · Case {next.meta.number} · {next.meta.tier}</p>
              <h3>{next.meta.title}</h3>
              <p className="small">{next.meta.skills_summary}</p>
              <p className="small muted">The tables start talking to each other. {next.meta.status === 'planned' ? 'Coming soon.' : ''}</p>
            </section>
          )}
          <button className="btn primary" onClick={quit}>Back to case select</button>
        </aside>
      </div>
    </div>
  );
}
