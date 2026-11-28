import { useRef, useState } from 'react';
import { activeObjectives } from '../engine/progress';
import { exportSave, importSave } from '../engine/save';
import { useGame } from '../engine/store';

export function CaseFile() {
  const c = useGame((s) => s.caseBundle())!;
  const p = useGame((s) => s.save.current)!;
  const save = useGame((s) => s.save);
  const selected = useGame((s) => s.selectedItem);
  const selectItem = useGame((s) => s.selectItem);
  const hint = useGame((s) => s.hint);
  const setBoard = useGame((s) => s.setBoard);
  const setDeck = useGame((s) => s.setDeck);
  const deckOpen = useGame((s) => s.deckOpen);
  const quit = useGame((s) => s.quitToSelect);
  const [showDone, setShowDone] = useState(false);

  const active = activeObjectives(c, p);
  const done = c.objectives.filter((o) => p.done.includes(o.id));

  return (
    <aside className="casefile">
      <header>
        <div className="tier">Case {c.meta.number} · {c.meta.tier}</div>
        <h2>{c.meta.title}</h2>
        <p className="muted small">{c.meta.summary}</p>
      </header>

      <section>
        <h3>Objectives</h3>
        {!active.length && <p className="muted small">Nothing open. Explore, talk to people.</p>}
        <ul className="objectives">
          {active.map((o) => (
            <li key={o.id} className={o.optional ? 'optional' : ''}>
              <strong>{o.title}</strong>
              {o.optional && <span className="tag">side</span>}
              {o.skill && <span className="tag skill">{o.skill}</span>}
              <p>{o.prompt}</p>
            </li>
          ))}
        </ul>
        {done.length > 0 && (
          <button className="link" onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide' : 'Show'} {done.length} completed
          </button>
        )}
        {showDone && (
          <ul className="objectives done">
            {done.map((o) => (
              <li key={o.id}>✔ {o.title}</li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3>
          Inventory <span className="muted small">· click to use on something</span>
        </h3>
        <div className="inventory">
          {!p.items.length && <span className="muted small">Pockets: lint.</span>}
          {p.items.map((id) => {
            const item = c.items[id];
            return (
              <button
                key={id}
                className={`item ${selected === id ? 'selected' : ''}`}
                title={item?.description}
                onClick={() => selectItem(selected === id ? null : id)}
              >
                <span className="item-icon">{item?.icon}</span>
                <span>{item?.name}</span>
              </button>
            );
          })}
        </div>
        {selected && <p className="small using">Using {c.items[selected]?.name} on… (click a hotspot)</p>}
      </section>

      <section className="actions">
        <button className="btn" onClick={() => setDeck(!deckOpen)}>⌨ Deck</button>
        <button className="btn" onClick={() => setBoard(true)}>📌 Evidence ({p.clues.length})</button>
        <button className="btn" onClick={() => hint()}>💡 Hint</button>
        <span className="favours" title="Earn favours from side jobs; spend them on Tully's tips">★ {p.favours} favour{p.favours === 1 ? '' : 's'}</span>
      </section>

      <SaveControls onExport={() => exportSave(save)} />
      <button className="link small" onClick={quit}>← Case select</button>
    </aside>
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
      <button className="btn small" onClick={onExport}>⬇ Export save</button>
      <button className="btn small" onClick={() => input.current?.click()}>⬆ Import save</button>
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
