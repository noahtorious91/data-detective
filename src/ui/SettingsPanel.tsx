import { useGame } from '../engine/store';
import { useSettings, type TextSpeed } from '../engine/settings';
import { Icon } from './Icon';

const SPEEDS: TextSpeed[] = ['slow', 'normal', 'fast', 'instant'];

export function SettingsPanel() {
  const open = useGame((s) => s.settingsOpen);
  const close = () => useGame.getState().setSettingsOpen(false);
  const s = useSettings();
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={close}>
      <section className="settings" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2 id="settings-title"><Icon name="settings" size={22} /> Settings</h2>
          <button className="btn small" onClick={close} autoFocus><Icon name="close" size={16} /> Close</button>
        </header>

        <div className="setting">
          <div>
            <label htmlFor="set-volume">Volume</label>
            <p className="small muted">Rain and interface sounds, made live in your browser.</p>
          </div>
          <div className="row">
            <input id="set-volume" type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: Number(e.target.value), muted: false })} />
            <button className={`btn small ${s.muted ? 'on' : ''}`} onClick={() => s.set({ muted: !s.muted })} aria-pressed={s.muted}>
              <Icon name={s.muted ? 'mute' : 'sound'} size={16} /> {s.muted ? 'Muted' : 'Mute'}
            </button>
          </div>
        </div>

        <div className="setting">
          <div>
            <span id="set-speed-label">Text speed</span>
            <p className="small muted">How fast dialogue types out. Click a line to finish it early.</p>
          </div>
          <div className="segmented" role="radiogroup" aria-labelledby="set-speed-label">
            {SPEEDS.map((sp) => (
              <button key={sp} role="radio" aria-checked={s.textSpeed === sp} className={s.textSpeed === sp ? 'active' : ''} onClick={() => s.set({ textSpeed: sp })}>
                {sp[0].toUpperCase() + sp.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <Toggle id="set-scanlines" label="Scanlines on the deck" hint="The CRT texture over the terminal and workbench. Code text is never affected." value={s.scanlines} onChange={(v) => s.set({ scanlines: v })} />
        <Toggle id="set-motion" label="Reduce motion" hint="Stops the rain, pulses and slide animations." value={s.reducedMotion} onChange={(v) => s.set({ reducedMotion: v })} />

        <div className="setting keys">
          <span>Keyboard</span>
          <dl>
            <dt><kbd>`</kbd></dt><dd>Open or close the deck</dd>
            <dt><kbd>C</kbd> <kbd>O</kbd> <kbd>I</kbd> <kbd>K</kbd></dt><dd>Case, Objectives, Inventory, Skills</dd>
            <dt><kbd>M</kbd></dt><dd>Collapse or expand the menu</dd>
            <dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>Pick a dialogue choice</dd>
            <dt><kbd>Space</kbd></dt><dd>Continue dialogue and cutscenes</dd>
            <dt><kbd>Esc</kbd></dt><dd>Close the open panel</dd>
            <dt><kbd>L</kbd></dt><dd>Look around: list everything in the scene</dd>
            <dt><kbd>Tab</kbd> (hold)</dt><dd>Show everything you can click in a scene</dd>
            <dt><kbd>Tab</kbd> in the terminal</dt><dd>Complete commands and file names</dd>
          </dl>
        </div>
      </section>
    </div>
  );
}

function Toggle({ id, label, hint, value, onChange }: { id: string; label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="setting">
      <div>
        <label htmlFor={id}>{label}</label>
        <p className="small muted">{hint}</p>
      </div>
      <button id={id} role="switch" aria-checked={value} className={`switch ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
        <span />
      </button>
    </div>
  );
}
