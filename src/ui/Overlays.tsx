import { useEffect } from 'react';
import { Icon } from './Icon';
import { CAST } from '../engine/content';
import { allHold } from '../engine/progress';
import { useGame } from '../engine/store';
import type { Hotspot, Verb } from '../engine/types';

export function Portrait({ speaker }: { speaker: string }) {
  const cast = CAST[speaker] ?? CAST.narrator;
  const initials = cast.name ? cast.name.split(' ').map((w) => w[0]).join('').slice(0, 2) : '…';
  return (
    <div className="portrait" style={{ borderColor: cast.color, color: cast.color, boxShadow: `0 0 18px ${cast.color}55` }}>
      {initials}
    </div>
  );
}

export function Captions() {
  const captions = useGame((s) => s.captions);
  const dismiss = useGame((s) => s.dismissCaption);
  const cap = captions[0];
  useEffect(() => {
    if (!cap) return;
    const t = setTimeout(dismiss, Math.max(3500, cap.text.length * 55));
    return () => clearTimeout(t);
  }, [cap, dismiss]);
  if (!cap) return null;
  const speaker = cap.speaker ?? 'juno';
  return (
    <div className="caption" onClick={dismiss} role="status">
      <Portrait speaker={speaker} />
      <div>
        <div className="caption-name" style={{ color: CAST[speaker]?.color }}>
          {CAST[speaker]?.name}
          {cap.label && <span className="caption-label">{cap.label}</span>}
        </div>
        <div className={cap.speaker ? '' : 'monologue'}>{cap.text}</div>
      </div>
      {captions.length > 1 && <span className="caption-more">+{captions.length - 1}</span>}
    </div>
  );
}

export function DialogueBox() {
  const dlg = useGame((s) => s.dialogue);
  const c = useGame((s) => s.caseBundle());
  const p = useGame((s) => s.save.current);
  const choose = useGame((s) => s.chooseOption);
  const advance = useGame((s) => s.advanceDialogue);
  if (!dlg || !c || !p) return null;
  const node = c.dialogues[dlg.id].nodes[dlg.node];
  const choices = (node.choices ?? []).filter((ch) => allHold(ch.when, p));
  const cast = CAST[node.speaker];
  return (
    <div className="dialogue" onClick={() => !choices.length && advance()}>
      <Portrait speaker={node.speaker} />
      <div className="dialogue-body">
        <div className="caption-name" style={{ color: cast?.color }}>{cast?.name}</div>
        <p>{node.line}</p>
        {choices.length ? (
          <ol className="choices">
            {choices.map((ch, i) => (
              <li key={i}>
                <button onClick={(e) => (e.stopPropagation(), choose(i))}>{ch.text}</button>
              </li>
            ))}
          </ol>
        ) : (
          <span className="muted">click to continue ▸</span>
        )}
      </div>
    </div>
  );
}

export function Cutscene() {
  const cs = useGame((s) => s.cutscene);
  const c = useGame((s) => s.caseBundle());
  const advance = useGame((s) => s.advanceCutscene);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => (e.key === ' ' || e.key === 'Enter') && cs && advance();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cs, advance]);
  if (!cs || !c) return null;
  const shot = c.cutscenes[cs.id].shots[cs.index];
  const speaker = shot.speaker && shot.speaker !== 'narrator' ? shot.speaker : null;
  return (
    <div className="cutscene" onClick={advance}>
      <div className="letterbox" />
      <div className="cutscene-shot" key={cs.index}>
        {speaker && <Portrait speaker={speaker} />}
        <div>
          {speaker && <div className="caption-name" style={{ color: CAST[speaker]?.color }}>{CAST[speaker]?.name}</div>}
          <p className={speaker ? '' : 'narration'}>{shot.line ?? shot.narration}</p>
        </div>
      </div>
      <div className="letterbox bottom">
        <span className="muted">click or press space ▸</span>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className="toast">{t.text}</div>
      ))}
    </div>
  );
}

const VERBS: { verb: Verb; label: string; icon: string }[] = [
  { verb: 'look', label: 'Look', icon: 'look' },
  { verb: 'talk', label: 'Talk', icon: 'talk' },
  { verb: 'use', label: 'Use', icon: 'use' },
  { verb: 'pickup', label: 'Pick up', icon: 'pickup' },
];

export function VerbMenu({ hotspot, at, onClose }: { hotspot: Hotspot; at: { x: number; y: number }; onClose: () => void }) {
  const interact = useGame((s) => s.interact);
  const verbs = VERBS.filter((v) => v.verb === 'look' || hotspot[v.verb] || (v.verb === 'talk' && hotspot.kind === 'npc'));
  return (
    <div className="verb-menu" style={{ left: at.x, top: at.y }} onClick={(e) => e.stopPropagation()}>
      <div className="verb-title">{hotspot.name}</div>
      {verbs.map((v) => (
        <button
          key={v.verb}
          onClick={() => {
            onClose();
            interact(hotspot, v.verb);
          }}
        >
          <Icon name={v.icon} size={18} /> {v.label}
        </button>
      ))}
    </div>
  );
}
