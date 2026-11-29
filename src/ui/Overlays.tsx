import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { Portrait } from './Portrait';
import { CAST } from '../engine/content';
import { allHold } from '../engine/progress';
import { CHARS_PER_SECOND, useSettings } from '../engine/settings';
import { useGame } from '../engine/store';
import type { Hotspot, Verb } from '../engine/types';
import { play } from '../audio/sound';

export { Portrait };

/**
 * The line currently typing out. Read by the keyboard handler (Space finishes a line before
 * advancing) and by the scene, which only animates a speaker's mouth while their line types.
 */
export const typewriter = { done: true, speaker: null as string | null, finish: () => {} };

function useTypewriter(text: string, key: string, speaker: string | null) {
  const speed = useSettings((s) => s.textSpeed);
  const [shown, setShown] = useState(0);
  const finishRef = useRef(() => {});
  useEffect(() => {
    const cps = CHARS_PER_SECOND[speed];
    if (!Number.isFinite(cps) || useSettings.getState().reducedMotion) {
      setShown(text.length);
      return;
    }
    setShown(0);
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      setShown(n);
      if (n % 3 === 0 && text[n - 1] !== ' ') play('type');
      if (n >= text.length) clearInterval(timer);
    }, 1000 / cps);
    finishRef.current = () => {
      clearInterval(timer);
      setShown(text.length);
    };
    return () => clearInterval(timer);
  }, [text, key, speed]);
  const done = shown >= text.length;
  typewriter.done = done;
  typewriter.speaker = done ? null : speaker;
  typewriter.finish = () => finishRef.current();
  return { text: text.slice(0, shown), done, finish: () => finishRef.current() };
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
  const node = dlg && c ? c.dialogues[dlg.id].nodes[dlg.node] : null;
  const tw = useTypewriter(node?.line ?? '', dlg ? `${dlg.id}.${dlg.node}` : '', node?.speaker ?? null);
  useEffect(() => {
    if (!dlg) {
      typewriter.done = true;
      typewriter.speaker = null;
    }
  }, [dlg]);
  if (!dlg || !c || !p || !node) return null;
  const choices = (node.choices ?? []).filter((ch) => allHold(ch.when, p));
  const cast = CAST[node.speaker];
  return (
    <div
      className="dialogue"
      role="dialog"
      aria-live="polite"
      onClick={() => {
        if (!tw.done) return tw.finish();
        if (!choices.length) advance();
      }}
    >
      <Portrait speaker={node.speaker} size={84} />
      <div className="dialogue-body">
        <div className="nameplate" style={{ color: cast?.color, borderColor: cast?.color }}>{cast?.name}</div>
        <p aria-label={node.line}>
          {tw.text}
          {!tw.done && <span className="caret" aria-hidden />}
        </p>
        {tw.done &&
          (choices.length ? (
            <ol className="choices">
              {choices.map((ch, i) => (
                <li key={i}>
                  <button onClick={(e) => (e.stopPropagation(), play('click'), choose(i))}>
                    <kbd>{i + 1}</kbd> {ch.text}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <span className="continue muted">
              continue <kbd>Space</kbd>
            </span>
          ))}
      </div>
    </div>
  );
}

/** Cutscenes play over the live scene: letterbox bars, subtitles, characters acting below. */
export function Cutscene() {
  const cs = useGame((s) => s.cutscene);
  const c = useGame((s) => s.caseBundle());
  const advance = useGame((s) => s.advanceCutscene);
  const shot = cs && c ? c.cutscenes[cs.id].shots[cs.index] : null;
  const text = shot?.line ?? shot?.narration ?? '';
  const speaker = shot?.speaker && shot.speaker !== 'narrator' ? shot.speaker : null;
  const tw = useTypewriter(text, cs ? `${cs.id}.${cs.index}` : '', speaker);
  const next = () => {
    if (!text) return;
    if (!tw.done) return tw.finish();
    advance();
  };
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => {
    if (!cs) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        nextRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cs]);
  if (!cs || !c || !shot) return null;
  const skip = () => {
    const id = cs.id;
    for (let i = 0; i < 50 && useGame.getState().cutscene?.id === id; i++) useGame.getState().advanceCutscene();
  };
  return (
    <div className="cutscene" onClick={next}>
      <div className="letterbox top">
        <button className="skip" onClick={(e) => (e.stopPropagation(), skip())}>
          Skip <Icon name="right" size={14} />
        </button>
      </div>
      <div className="cutscene-window" />
      <div className="letterbox bottom">
        {text && (
          <div className="cutscene-shot" key={cs.index}>
            {speaker && <Portrait speaker={speaker} size={72} />}
            <div>
              {speaker && <div className="nameplate" style={{ color: CAST[speaker]?.color, borderColor: CAST[speaker]?.color }}>{CAST[speaker]?.name}</div>}
              <p className={speaker ? '' : 'narration'}>
                {tw.text}
                {!tw.done && <span className="caret" aria-hidden />}
              </p>
            </div>
          </div>
        )}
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
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    menuRef.current?.querySelector('button')?.focus();
  }, [hotspot]);
  const verbs = VERBS.filter((v) => v.verb === 'look' || hotspot[v.verb] || (v.verb === 'talk' && hotspot.kind === 'npc'));
  return (
    <div className="verb-menu" ref={menuRef} role="menu" aria-label={hotspot.name} style={{ left: at.x, top: at.y }} onClick={(e) => e.stopPropagation()}>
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
