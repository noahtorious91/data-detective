// Corkboard of collected clues, plus the deduction screen when a case is ready to close.
import { useState } from 'react';
import { Icon } from './Icon';
import { activeObjectives } from '../engine/progress';
import { useGame } from '../engine/store';

export function EvidenceBoard() {
  const open = useGame((s) => s.boardOpen);
  const setBoard = useGame((s) => s.setBoard);
  const c = useGame((s) => s.caseBundle());
  const p = useGame((s) => s.save.current);
  const submit = useGame((s) => s.submitDeduction);
  const [answers, setAnswers] = useState<string[]>([]);
  if (!open || !c || !p) return null;

  const deduction = activeObjectives(c, p).find((o) => o.check.type === 'deduction');
  const questions = deduction?.check.type === 'deduction' ? deduction.check.questions : [];

  return (
    <div className="modal-backdrop" onClick={() => setBoard(false)}>
      <div className="board" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Evidence board</h2>
          <button className="btn small" onClick={() => setBoard(false)}><Icon name="close" size={16} /> Close</button>
        </header>
        <div className="cork">
          {!p.clues.length && <p className="muted">Nothing pinned yet. Clues land here as you find them.</p>}
          {p.clues.map((id, i) => {
            const clue = c.clues[id];
            return (
              <article key={id} className="clue-card" style={{ transform: `rotate(${((i * 37) % 7) - 3}deg)` }}>
                <span className="neon-pin" />
                <h4>{clue?.title}</h4>
                <p>{clue?.text}</p>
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
            {questions.map((q, qi) => (
              <fieldset key={qi}>
                <legend>{q.prompt}</legend>
                {q.options.map((opt) => (
                  <label key={opt} className={answers[qi] === opt ? 'chosen' : ''}>
                    <input
                      type="radio"
                      name={`q${qi}`}
                      checked={answers[qi] === opt}
                      onChange={() => {
                        const next = [...answers];
                        next[qi] = opt;
                        setAnswers(next);
                      }}
                    />
                    {opt}
                  </label>
                ))}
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
