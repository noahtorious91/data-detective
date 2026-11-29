// Corkboard of collected clues with red string between connected ones, plus the accusation:
// drag an answer onto each question (or click it) and make the case.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { activeObjectives } from '../engine/progress';
import { useGame } from '../engine/store';

type Line = { x1: number; y1: number; x2: number; y2: number };

export function EvidenceBoard() {
  const open = useGame((s) => s.boardOpen);
  const setBoard = useGame((s) => s.setBoard);
  const c = useGame((s) => s.caseBundle());
  const p = useGame((s) => s.save.current);
  const submit = useGame((s) => s.submitDeduction);
  const [answers, setAnswers] = useState<string[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const cork = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());

  const clueIds = p?.clues ?? [];

  // Measure pins and draw string between connected clues.
  useLayoutEffect(() => {
    if (!open || !c || !cork.current) return;
    const measure = () => {
      const box = cork.current!.getBoundingClientRect();
      const pinOf = (id: string) => {
        const el = cards.current.get(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top + 8 };
      };
      const next: Line[] = [];
      for (const id of clueIds) {
        for (const other of c.clues[id]?.connects ?? []) {
          const a = pinOf(id);
          const b = pinOf(other);
          if (a && b) next.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        }
      }
      setLines(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(cork.current);
    return () => ro.disconnect();
  }, [open, c, clueIds.join(',')]);

  useEffect(() => {
    if (!open) setAnswers([]);
  }, [open]);

  if (!open || !c || !p) return null;
  const deduction = activeObjectives(c, p).find((o) => o.check.type === 'deduction');
  const questions = deduction?.check.type === 'deduction' ? deduction.check.questions : [];
  const place = (qi: number, opt: string) => {
    const next = [...answers];
    next[qi] = opt;
    setAnswers(next);
  };

  return (
    <div className="modal-backdrop" onClick={() => setBoard(false)}>
      <div className="board" role="dialog" aria-modal="true" aria-label="Evidence board" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Evidence board</h2>
          <button className="btn small" onClick={() => setBoard(false)}>
            <Icon name="close" size={16} /> Close
          </button>
        </header>
        <div className="cork" ref={cork}>
          <svg className="strings" aria-hidden>
            {lines.map((l, i) => (
              <path key={i} d={`M${l.x1},${l.y1} Q${(l.x1 + l.x2) / 2},${Math.max(l.y1, l.y2) + 40} ${l.x2},${l.y2}`} />
            ))}
          </svg>
          {!clueIds.length && <p className="muted">Nothing pinned yet. Clues land here as you find them.</p>}
          {clueIds.map((id, i) => {
            const clue = c.clues[id];
            return (
              <article
                key={id}
                ref={(el) => {
                  if (el) cards.current.set(id, el);
                  else cards.current.delete(id);
                }}
                className="clue-card"
                style={{ transform: `rotate(${((i * 37) % 7) - 3}deg)` }}
              >
                <span className="neon-pin" />
                <h4>{clue?.title}</h4>
                <p>{clue?.text}</p>
                {clue?.snippet && <code className="snippet">{clue.snippet}</code>}
              </article>
            );
          })}
        </div>

        {deduction && (
          <form
            className="deduction"
            onSubmit={(e) => {
              e.preventDefault();
              submit(answers);
            }}
          >
            <h3>{deduction.title}</h3>
            <p className="muted small">Drag an answer onto each question, or click it.</p>
            {questions.map((q, qi) => (
              <fieldset key={qi}>
                <legend>{q.prompt}</legend>
                <div
                  className={`slot ${answers[qi] ? 'filled' : ''} ${dragOver === qi ? 'over' : ''}`}
                  onDragOver={(e) => (e.preventDefault(), setDragOver(qi))}
                  onDragLeave={() => setDragOver(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(null);
                    const v = e.dataTransfer.getData('text/plain');
                    if (q.options.includes(v)) place(qi, v);
                  }}
                >
                  {answers[qi] ?? 'Drop an answer here'}
                </div>
                <div className="chips" role="radiogroup" aria-label={q.prompt}>
                  {q.options.map((opt) => (
                    <button
                      type="button"
                      key={opt}
                      role="radio"
                      aria-checked={answers[qi] === opt}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', opt)}
                      className={`chip-answer ${answers[qi] === opt ? 'chosen' : ''}`}
                      onClick={() => place(qi, opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            <button className="btn primary" disabled={questions.some((_, i) => !answers[i])}>
              Make the accusation
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
