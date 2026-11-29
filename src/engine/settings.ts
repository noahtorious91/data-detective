// Player settings, remembered per browser. Kept apart from the save file on purpose:
// settings belong to the device, saves travel between devices.
import { create } from 'zustand';

export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';

export interface Settings {
  scanlines: boolean;
  textSpeed: TextSpeed;
  reducedMotion: boolean;
  volume: number; // 0..1
  muted: boolean;
}

const KEY = 'data-detective:settings';
const prefersReduced = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const DEFAULTS: Settings = { scanlines: true, textSpeed: 'normal', reducedMotion: prefersReduced(), volume: 0.5, muted: false };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export const useSettings = create<Settings & { set(patch: Partial<Settings>): void }>((set, get) => ({
  ...load(),
  set(patch) {
    set(patch);
    const { set: _omit, ...plain } = { ...get() };
    void _omit;
    try {
      localStorage.setItem(KEY, JSON.stringify(plain));
    } catch {
      // storage blocked: settings still apply for this session
    }
  },
}));

/** Characters revealed per second by the dialogue typewriter. */
export const CHARS_PER_SECOND: Record<TextSpeed, number> = { slow: 28, normal: 55, fast: 110, instant: Infinity };

// Mirror visual settings onto <html> so CSS can react without prop drilling.
function apply(s: Settings) {
  const root = document.documentElement;
  root.toggleAttribute('data-no-scanlines', !s.scanlines);
  root.toggleAttribute('data-reduced-motion', s.reducedMotion);
}
apply(useSettings.getState());
useSettings.subscribe(apply);
