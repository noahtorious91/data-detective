import { useEffect, useState } from 'react';
import { readAutosave } from './engine/save';
import { useGame } from './engine/store';
import { CaseSelect } from './ui/CaseSelect';
import { CaseComplete, Game } from './ui/Game';
import { Toasts, typewriter } from './ui/Overlays';
import { SettingsPanel } from './ui/SettingsPanel';
import { SkillOverlays } from './ui/Skills';
import { unlockAudio } from './audio/sound';
import { allHold } from './engine/progress';

const inEditor = (t: EventTarget | null) => t instanceof Element && (t.closest('.monaco-editor') !== null || t.closest('.xterm') !== null);
const inMonaco = (t: EventTarget | null) => t instanceof Element && t.closest('.monaco-editor') !== null;
const inField = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;

/** Global keys: Esc closes the top panel; 1-9 pick dialogue choices; Space/Enter continue. */
function onKey(e: KeyboardEvent) {
  const s = useGame.getState();
  if (e.key === 'Escape' && !inMonaco(e.target)) {
    if (s.tutorial) return s.openTutorial(null);
    if (s.settingsOpen) return s.setSettingsOpen(false);
    if (s.boardOpen) return s.setBoard(false);
    if (s.selectedItem) return s.selectItem(null);
    if (s.deckOpen) return s.setDeck(false);
    return;
  }
  if (inEditor(e.target) || inField(e.target) || s.cutscene || !s.dialogue || s.tutorial) return;
  const c = s.caseBundle();
  const p = s.progress();
  if (!c || !p) return;
  const node = c.dialogues[s.dialogue.id].nodes[s.dialogue.node];
  const choices = (node.choices ?? []).filter((ch) => allHold(ch.when, p));
  if (!typewriter.done && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault();
    return typewriter.finish();
  }
  const n = Number(e.key);
  if (!typewriter.done) return;
  if (choices.length && n >= 1 && n <= choices.length) {
    e.preventDefault();
    s.chooseOption(n - 1);
  } else if (!choices.length && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault();
    s.advanceDialogue();
  }
}

export function App() {
  const screen = useGame((s) => s.screen);
  const hydrate = useGame((s) => s.hydrate);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    window.addEventListener('keydown', onKey);
    // Audio may only start after a user gesture.
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    readAutosave().then(async (s) => {
      if (s) await hydrate(s);
      setLoaded(true);
    });
  }, [hydrate]);

  if (!loaded) return <div className="boot">Booting deck…</div>;
  return (
    <>
      {screen === 'select' && <CaseSelect />}
      {screen === 'game' && <Game />}
      {screen === 'complete' && <CaseComplete />}
      <Toasts />
      <SkillOverlays />
      <SettingsPanel />
    </>
  );
}
