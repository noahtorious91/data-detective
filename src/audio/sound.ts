// Procedural audio: a rain bed and short UI cues, synthesised with Web Audio so the game
// ships no sound files. Starts on the first user gesture (browsers require one).
import { useSettings } from '../engine/settings';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let rainGain: GainNode | null = null;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.connect(ctx.destination);
  applyVolume();
  startRain(ctx, master);
  return ctx;
}

function applyVolume() {
  if (!master || !ctx) return;
  const s = useSettings.getState();
  master.gain.setTargetAtTime(s.muted ? 0 : s.volume, ctx.currentTime, 0.05);
}
useSettings.subscribe(applyVolume);

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    // Brown-ish noise: softer than white noise, closer to rain on a window.
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.2;
  }
  return buf;
}

function startRain(c: AudioContext, out: AudioNode) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 4);
  src.loop = true;
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 900;
  band.Q.value = 0.6;
  rainGain = c.createGain();
  rainGain.gain.value = 0.22;
  src.connect(band).connect(rainGain).connect(out);
  src.start();
  // Occasional heavier drops on the glass.
  const drip = () => {
    if (!ctx) return;
    blip(2200 + Math.random() * 1600, 0.02, 0.025, 'sine');
    setTimeout(drip, 180 + Math.random() * 900);
  };
  setTimeout(drip, 500);
}

function blip(freq: number, dur: number, vol: number, type: OscillatorType = 'triangle', when = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export type Cue = 'click' | 'open' | 'close' | 'success' | 'item' | 'clue' | 'error' | 'type' | 'travel';

export function play(cue: Cue) {
  if (!ensure()) return;
  switch (cue) {
    case 'click':
      return blip(1400, 0.05, 0.08, 'square');
    case 'type':
      return blip(1800 + Math.random() * 300, 0.025, 0.025, 'square');
    case 'open':
      blip(520, 0.08, 0.1);
      return blip(780, 0.1, 0.1, 'triangle', 0.06);
    case 'close':
      blip(780, 0.08, 0.08);
      return blip(520, 0.1, 0.08, 'triangle', 0.06);
    case 'success':
      [660, 880, 1320].forEach((f, i) => blip(f, 0.18, 0.12, 'triangle', i * 0.07));
      return;
    case 'item':
      blip(990, 0.09, 0.1, 'sine');
      return blip(1480, 0.14, 0.1, 'sine', 0.07);
    case 'clue':
      blip(330, 0.2, 0.14, 'sawtooth');
      return blip(495, 0.25, 0.1, 'triangle', 0.05);
    case 'error':
      return blip(160, 0.22, 0.14, 'sawtooth');
    case 'travel':
      [392, 494, 587].forEach((f, i) => blip(f, 0.22, 0.08, 'sine', i * 0.12));
      return;
  }
}

/** Call from any user gesture; the first one unlocks audio. */
export function unlockAudio() {
  const c = ensure();
  if (c?.state === 'suspended') void c.resume();
}
