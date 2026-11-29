// Right-hand panel with three separate menus: Case, Objectives and Inventory.
// Tabs show a badge when something new lands there that the player hasn't looked at yet.
import { useEffect, useRef, useState } from 'react';
import { SkillTrees } from './Skills';
import type { ObjectiveDef } from '../engine/types';
import { Icon } from './Icon';
import { activeObjectives } from '../engine/progress';
import { exportSave, importSave } from '../engine/save';
import { useGame } from '../engine/store';
import type { CaseBundle } from '../engine/types';
import type { CaseProgress } from '../engine/progress';

type Tab = 'case' | 'objectives' | 'inventory' | 'skills';

const TABS: { id: Tab; label: string; icon: string; key: string }[] = [
  { id: 'case', label: 'Case', icon: 'case', key: 'c' },
  { id: 'objectives', label: 'Objectives', icon: 'objectives', key: 'o' },
  { id: 'inventory', label: 'Inventory', icon: 'inventory', key: 'i' },
  { id: 'skills', label: 'Skills', icon: 'skills', key: 'k' },
];

const isTyping = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable);

export function CaseFile({ collapsed, onToggle }: { collapsed: boolean; onToggle: (collapsed: boolean) => void }) {
  const c = useGame((s) => s.caseBundle())!;
  const p = useGame((s) => s.save.current)!;
  const setBoard = useGame((s) => s.setBoard);
  const hint = useGame((s) => s.hint);
  const openSettings = () => useGame.getState().setSettingsOpen(true);
  const [tab, setTab] = useState<Tab>('objectives');
  const open = (t: Tab) => {
    setTab(t);
    onToggle(false);
  };

  // "New" badges: ids seen while their tab was open.
  const active = activeObjectives(c, p).map((o) => o.id);
  const [seen, setSeen] = useState<{ objectives: string[]; inventory: string[] }>({ objectives: active, inventory: p.items });
  const unseen = {
    case: 0,
    skills: 0,
    objectives: active.filter((id) => !seen.objectives.includes(id)).length,
    inventory: p.items.filter((id) => !seen.inventory.includes(id)).length,
  };
  useEffect(() => {
    if (collapsed) return;
    if (tab === 'objectives' && unseen.objectives) setSeen((s) => ({ ...s, objectives: [...s.objectives, ...active] }));
    if (tab === 'inventory' && unseen.inventory) setSeen((s) => ({ ...s, inventory: [...s.inventory, ...p.items] }));
  });

  // Keyboard shortcuts: C / O / I open a menu, M collapses or expands the panel.
  // Ignored while typing in the terminal or editor.
  const state = useRef({ collapsed, tab });
  state.current = { collapsed, tab };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      // While the deck is open, letters belong to the deck, even if focus slipped.
      if (useGame.getState().deckOpen) return;
      const k = e.key.toLowerCase();
      if (k === 'm') return onToggle(!state.current.collapsed);
      const t = TABS.find((x) => x.key === k);
      if (!t) return;
      // Pressing the shortcut of the menu that's already open collapses the panel.
      if (!state.current.collapsed && state.current.tab === t.id) onToggle(true);
      else open(t.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (collapsed) {
    return (
      <aside className="casefile collapsed" aria-label="Case menu (collapsed)">
        <button className="rail-toggle" onClick={() => onToggle(false)} title="Expand menu (M)" aria-label="Expand menu">
          <Icon name="left" />
        </button>
        {TABS.map((t) => (
          <button key={t.id} className="rail-btn" onClick={() => open(t.id)} title={`${t.label} (${t.key.toUpperCase()})`} aria-label={t.label}>
            <span className="menu-icon"><Icon name={t.icon} size={22} /></span>
            {unseen[t.id] > 0 && <span className="badge">{unseen[t.id]}</span>}
          </button>
        ))}
        <button className="rail-btn" onClick={() => setBoard(true)} title="Evidence board" aria-label="Evidence board">
          <span className="menu-icon"><Icon name="evidence" size={22} /></span>
        </button>
        <button className="rail-btn" onClick={() => hint()} title="Hint" aria-label="Hint">
          <span className="menu-icon"><Icon name="hint" size={22} /></span>
        </button>
        <button className="rail-btn" onClick={openSettings} title="Settings" aria-label="Settings">
          <span className="menu-icon"><Icon name="settings" size={22} /></span>
        </button>
        <span className="rail-favours" title="Favours"><Icon name="star" size={14} />{p.favours}</span>
      </aside>
    );
  }

  return (
    <aside className="casefile">
      <nav className="menu-tabs" role="tablist">
        <button className="collapse-btn" onClick={() => onToggle(true)} title="Collapse menu (M)" aria-label="Collapse menu">
          <Icon name="right" size={18} />
        </button>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)} title={`${t.label} (${t.key.toUpperCase()})`}>
            <span className="menu-icon"><Icon name={t.icon} size={22} /></span>
            <span>{t.label}</span>
            {unseen[t.id] > 0 && <span className="badge">{unseen[t.id]}</span>}
          </button>
        ))}
      </nav>

      <div className="menu-body" role="tabpanel">
        {tab === 'case' && <CaseMenu c={c} p={p} />}
        {tab === 'objectives' && <ObjectivesMenu c={c} p={p} />}
        {tab === 'inventory' && <InventoryMenu c={c} p={p} />}
        {tab === 'skills' && <SkillTrees compact />}
      </div>

      <footer className="menu-footer">
        <button className="btn" onClick={() => setBoard(true)}><Icon name="evidence" size={18} /> Evidence ({p.clues.length})</button>
        <button className="btn" onClick={() => hint()}><Icon name="hint" size={18} /> Hint</button>
        <span className="favours" title="Earn favours from side jobs; spend them on Tully's tips"><Icon name="star" size={16} /> {p.favours}</span>
      </footer>
    </aside>
  );
}

function CaseMenu({ c, p }: { c: CaseBundle; p: CaseProgress }) {
  const save = useGame((s) => s.save);
  const setBoard = useGame((s) => s.setBoard);
  const quit = useGame((s) => s.quitToSelect);
  const main = c.objectives.filter((o) => !o.optional);
  const mainDone = main.filter((o) => p.done.includes(o.id)).length;
  const pct = Math.round((100 * mainDone) / Math.max(1, main.length));
  return (
    <div className="menu case-menu">
      <div className="tier">Case {c.meta.number} · {c.meta.tier}</div>
      <h2>{c.meta.title}</h2>
      <p className="small">{c.meta.summary}</p>

      <div className="progress" aria-label={`Case progress ${pct}%`}>
        <div className="progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <p className="small muted">{mainDone} of {main.length} leads followed · {p.clues.length} clue{p.clues.length === 1 ? '' : 's'} pinned</p>

      <h3>Skills on this case</h3>
      <div className="chips">
        {(c.meta.skills ?? []).map((s) => (
          <span key={s} className="chip">{s}</span>
        ))}
      </div>

      <h3>Evidence</h3>
      {p.clues.length ? (
        <ul className="clue-list">
          {p.clues.slice(-4).reverse().map((id) => (
            <li key={id}><Icon name="pin" size={15} /> {c.clues[id]?.title}</li>
          ))}
        </ul>
      ) : (
        <p className="small muted">No clues pinned yet.</p>
      )}
      <button className="btn small" onClick={() => setBoard(true)}>Open evidence board</button>

      <h3>Save and settings</h3>
      <SaveControls onExport={() => exportSave(save)} />
      <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => useGame.getState().setSettingsOpen(true)}>
        <Icon name="settings" size={16} /> Settings
      </button>
      <p className="small muted">Progress autosaves in this browser. Export a save file to move it to another one.</p>
      <button className="link small" onClick={quit}>← Back to case select</button>
    </div>
  );
}

function ObjectivesMenu({ c, p }: { c: CaseBundle; p: CaseProgress }) {
  const hint = useGame((s) => s.hint);
  const [showDone, setShowDone] = useState(false);
  const active = activeObjectives(c, p);
  const mainActive = active.filter((o) => !o.optional);
  const side = active.filter((o) => o.optional);
  const done = c.objectives.filter((o) => p.done.includes(o.id));
  const current = mainActive[0] ?? side[0];
  const tier = current ? p.hintTiers[current.id] ?? 0 : 0;
  const nextHint = ['Nudge (free)', 'Concept (free)', "Tully's tip (1 favour)", 'Solution (2 favours)'][Math.min(tier, 3)];

  return (
    <div className="menu">
      <h3>Current leads</h3>
      {!mainActive.length && <p className="small muted">Nothing open. Explore, talk to people, check the map.</p>}
      <ul className="objectives">
        {mainActive.map((o) => (
          <li key={o.id}>
            <strong>{o.title}</strong>
            {o.skill && <SkillTag o={o} />}
            <p>{o.prompt}</p>
          </li>
        ))}
      </ul>

      {side.length > 0 && (
        <>
          <h3>Side jobs <span className="muted small">· earn favours</span></h3>
          <ul className="objectives">
            {side.map((o) => (
              <li key={o.id} className="optional">
                <strong>{o.title}</strong>
                {o.skill && <SkillTag o={o} />}
                <p>{o.prompt}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      {current && c.hints[current.id] && (
        <div className="hint-box">
          <p className="small">Stuck on <strong>{current.title}</strong>? Next hint: {tier > 3 ? 'all used' : nextHint}</p>
          <button className="btn small" onClick={() => hint()} disabled={tier > 3}><Icon name="hint" size={16} /> Get hint</button>
        </div>
      )}

      {done.length > 0 && (
        <>
          <button className="link small" onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide' : 'Show'} {done.length} completed
          </button>
          {showDone && (
            <ul className="objectives done">
              {done.map((o) => (
                <li key={o.id}><Icon name="check" size={14} /> {o.title}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** An objective's skill label; click it to open that skill's tutorial. */
function SkillTag({ o }: { o: ObjectiveDef }) {
  const first = o.teaches?.[0];
  if (!first) return <span className="tag skill">{o.skill}</span>;
  return (
    <button className="tag skill tag-link" onClick={() => useGame.getState().openTutorial(first)} title="Open the tutorial">
      {o.skill} <Icon name="book" size={11} />
    </button>
  );
}

function InventoryMenu({ c, p }: { c: CaseBundle; p: CaseProgress }) {
  const selected = useGame((s) => s.selectedItem);
  const selectItem = useGame((s) => s.selectItem);
  const say = useGame((s) => s.say);
  const [inspect, setInspect] = useState<string | null>(p.items[p.items.length - 1] ?? null);
  const shown = inspect && p.items.includes(inspect) ? c.items[inspect] : null;

  return (
    <div className="menu">
      <h3>Pockets</h3>
      {!p.items.length && <p className="small muted">Pockets: lint. Pick things up in scenes to fill them.</p>}
      <div className="item-grid">
        {p.items.map((id) => {
          const item = c.items[id];
          return (
            <button key={id} className={`item-slot ${inspect === id ? 'inspecting' : ''} ${selected === id ? 'selected' : ''}`} onClick={() => setInspect(id)} title={item?.name}>
              <span className="item-icon"><Icon name={item?.icon ?? 'case'} size={30} /></span>
              <span className="item-name">{item?.name}</span>
            </button>
          );
        })}
      </div>

      {shown && (
        <div className="item-detail">
          <div className="item-detail-head">
            <span className="item-icon big"><Icon name={shown.icon} size={34} /></span>
            <strong>{shown.name}</strong>
          </div>
          <p className="small">{shown.description}</p>
          <div className="row">
            <button className="btn small primary" onClick={() => selectItem(selected === shown.id ? null : shown.id)}>
              {selected === shown.id ? 'Put it away' : <><Icon name="use" size={16} /> Use on…</>}
            </button>
            <button className="btn small" onClick={() => say(shown.description)}><Icon name="look" size={16} /> Look</button>
          </div>
        </div>
      )}
      {selected && <p className="small using">Holding {c.items[selected]?.name}. Click something in the scene to use it there.</p>}
    </div>
  );
}

export function SaveControls({ onExport }: { onExport: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const hydrate = useGame((s) => s.hydrate);
  const startCase = useGame((s) => s.startCase);
  const toast = useGame((s) => s.toast);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="save-controls">
      <button className="btn small" onClick={onExport}><Icon name="export" size={16} /> Export save</button>
      <button className="btn small" onClick={() => input.current?.click()}><Icon name="import" size={16} /> Import save</button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const s = await importSave(f);
            await hydrate(s);
            if (s.current) await startCase(s.current.caseId);
            toast('Save loaded');
            setErr(null);
          } catch (ex) {
            setErr(ex instanceof Error ? ex.message : String(ex));
          }
          e.target.value = '';
        }}
      />
      {err && <p className="error small">{err}</p>}
    </section>
  );
}
