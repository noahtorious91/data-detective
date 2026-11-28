import { useEffect, useState } from 'react';
import { readAutosave } from './engine/save';
import { useGame } from './engine/store';
import { CaseSelect } from './ui/CaseSelect';
import { CaseComplete, Game } from './ui/Game';
import { Toasts } from './ui/Overlays';

export function App() {
  const screen = useGame((s) => s.screen);
  const hydrate = useGame((s) => s.hydrate);
  const [loaded, setLoaded] = useState(false);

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
    </>
  );
}
