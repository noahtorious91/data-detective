import { CASES } from '../engine/content';
import { Icon } from './Icon';
import { Skyline } from './Skyline';
import { exportSave } from '../engine/save';
import { useGame } from '../engine/store';
import { SaveControls } from './CaseFile';

export function CaseSelect() {
  const save = useGame((s) => s.save);
  const startCase = useGame((s) => s.startCase);
  const tiers = [...new Set(CASES.map((c) => c.meta.tier))];

  return (
    <div className="case-select">
      <header className="title-block">
        <Skyline seed={3} height={300} />
        <p className="wip-banner"><span className="wip-stripe" aria-hidden /> Work in progress: Case 1 is being built. Cases 2–6 are planned.</p>
        <h1>
          DATA <span>DETECTIVE</span>
        </h1>
        <p className="tagline">Lumen Bay never sleeps. Everybody leaves a trail. Every trail is a table.</p>
      </header>
      <div className="case-grid">
        {tiers.map((tier) =>
          CASES.filter((c) => c.meta.tier === tier).map((c) => {
            const done = save.completedCases.includes(c.meta.id);
            const prereqsMet = (c.meta.prerequisites ?? []).every((id) => save.completedCases.includes(id));
            const playable = c.meta.status === 'playable' && prereqsMet;
            const inProgress = save.current?.caseId === c.meta.id && !save.current.completed;
            return (
              <article key={c.meta.id} className={`case-card ${playable ? '' : 'locked'} ${done ? 'done' : ''}`}>
                <div className="tier">
                  Case {c.meta.number} · {c.meta.tier}
                </div>
                <h3>{c.meta.title}</h3>
                <p className="small muted">{c.meta.skills_summary}</p>
                {done && <p className="grade">Closed · grade {save.grades[c.meta.id]}</p>}
                {playable ? (
                  <div className="row">
                    {inProgress && (
                      <button className="btn primary" onClick={() => startCase(c.meta.id)}>
                        Continue
                      </button>
                    )}
                    <button className={`btn ${inProgress ? '' : 'primary'}`} onClick={() => startCase(c.meta.id, true)}>
                      {inProgress ? 'Restart' : done ? 'Replay' : 'Open case'}
                    </button>
                  </div>
                ) : (
                  <p className="lock"><Icon name="lock" size={16} /> {c.meta.status === 'planned' ? 'Coming soon' : 'Close the previous case first'}</p>
                )}
              </article>
            );
          }),
        )}
      </div>
      <div className="select-footer">
        <SaveControls onExport={() => exportSave(save)} />
        <button className="btn small" onClick={() => useGame.getState().openTutorial('trees')}>
          <Icon name="skills" size={16} /> Skill trees
        </button>
        <button className="btn small" onClick={() => useGame.getState().setSettingsOpen(true)}>
          <Icon name="settings" size={16} /> Settings
        </button>
      </div>
    </div>
  );
}
