// Procedural audio, synthesised with Web Audio so the game ships no sound files. Starts on the
// first user gesture (browsers require one).
//
//   the bed      what a place sounds like: rain (outside, on the windows, or far off), the hum
//                of the lights or a fridge, a stove sizzling, water against a pier, the rumble of
//                the underground. Each scene asks for its own (setAmbience) and the beds cross-fade.
//   footsteps    a different sound for each floor: boards, tiles, concrete, a wet pier.
//   events       one-off sounds placed left to right in the stereo field by where they happen
//                on screen: a drip, a train crossing the station.
//   UI cues      clicks and chimes for the interface.
import { useSettings } from '../engine/settings';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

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
  if (wanted) startBed(wanted);
  return ctx;
}

function applyVolume() {
  if (!master || !ctx) return;
  const s = useSettings.getState();
  master.gain.setTargetAtTime(s.muted ? 0 : s.volume, ctx.currentTime, 0.05);
}
useSettings.subscribe(applyVolume);

// ---------------------------------------------------------------- noise, made once per context

const buffers = new Map<string, AudioBuffer>();
function noise(kind: 'brown' | 'white' | 'sizzle', seconds = 4): AudioBuffer {
  const key = `${kind}:${seconds}`;
  const have = buffers.get(key);
  if (have) return have;
  const c = ctx!;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'brown') {
      // softer than white noise, closer to rain on a window
      last = (last + 0.02 * w) / 1.02;
      data[i] = last * 3.2;
    } else if (kind === 'white') {
      data[i] = w;
    } else {
      // a hiss with sparse crackles: oil in a hot pan
      const pop = Math.random() < 0.0009 ? 1 : 0;
      last = pop ? 0.9 * Math.sign(w) : last * 0.86;
      data[i] = w * 0.25 + last * Math.random();
    }
  }
  buffers.set(key, buf);
  return buf;
}

function loop(kind: 'brown' | 'white' | 'sizzle', out: AudioNode): AudioBufferSourceNode {
  const src = ctx!.createBufferSource();
  src.buffer = noise(kind);
  src.loop = true;
  src.loopStart = Math.random() * 2;
  src.connect(out);
  src.start(0, Math.random() * 3);
  return src;
}

function filter(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx!.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function gain(v: number): GainNode {
  const g = ctx!.createGain();
  g.gain.value = v;
  return g;
}

/** -1 is hard left, 1 hard right. */
function panner(pan: number): AudioNode {
  const p = ctx!.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(master!);
  return p;
}

// ---------------------------------------------------------------- the bed

export interface Ambience {
  /** outside: open rain; window: rain on the glass; far: rain heard through walls and floors */
  rain: 'outside' | 'window' | 'far';
  /** mains: a room's electrics; tube: fluorescent tubes; fridge: a compressor */
  hum?: ('mains' | 'tube' | 'fridge')[];
  sizzle?: boolean;
  water?: boolean;
  underground?: boolean;
}

let wanted: Ambience | null = { rain: 'window' }; // the title screen: rain on the glass
let bed: { out: GainNode; stop: (() => void)[] } | null = null;

/** Set the sound of the place the player is in; the old bed fades out as the new one fades in. */
export function setAmbience(a: Ambience) {
  if (wanted && JSON.stringify(wanted) === JSON.stringify(a)) return;
  wanted = a;
  if (ctx) startBed(a);
}

function startBed(a: Ambience) {
  const c = ctx!;
  const now = c.currentTime;
  if (bed) {
    const old = bed;
    old.out.gain.setTargetAtTime(0, now, 0.4);
    setTimeout(() => old.stop.forEach((f) => f()), 2500);
  }
  const out = gain(0);
  out.connect(master!);
  out.gain.setTargetAtTime(1, now, 0.6);
  const stop: (() => void)[] = [];
  const keep = (n: AudioScheduledSourceNode) => stop.push(() => n.stop());

  // rain
  const rain = a.rain === 'outside' ? [filter('bandpass', 900, 0.6), 0.22] : a.rain === 'window' ? [filter('lowpass', 1300), 0.13] : [filter('lowpass', 380), 0.07];
  const rf = rain[0] as BiquadFilterNode;
  rf.connect(gain(rain[1] as number)).connect(out);
  keep(loop('brown', rf));
  if (a.rain !== 'far') {
    // heavier drops on the glass, or on the ground nearby
    let alive = true;
    stop.push(() => (alive = false));
    const drop = () => {
      if (!alive || !ctx) return;
      tone(2200 + Math.random() * 1600, 0.02, a.rain === 'outside' ? 0.025 : 0.014, 'sine', 0, out);
      setTimeout(drop, 180 + Math.random() * 900);
    };
    setTimeout(drop, 500);
  }

  for (const h of a.hum ?? []) {
    // laptop speakers can't play mains hum's fundamental, so the hum lives in its harmonics
    const base = h === 'fridge' ? 60 : 100;
    const level = h === 'tube' ? 0.012 : h === 'fridge' ? 0.01 : 0.006;
    const hg = gain(level);
    hg.connect(out);
    for (const [k, type] of [[1, 'sine'], [2, 'sine'], [3, 'triangle']] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = base * k + (Math.random() - 0.5) * 0.6;
      o.connect(gain(1 / k)).connect(hg);
      o.start();
      keep(o);
    }
    if (h === 'tube') {
      // the buzz of the ballast
      const bz = filter('bandpass', 2400, 4);
      bz.connect(gain(0.006)).connect(out);
      keep(loop('white', bz));
    }
    if (h === 'fridge') {
      // the compressor cycles on and off
      const lfo = c.createOscillator();
      lfo.frequency.value = 1 / 23;
      const depth = gain(level * 0.9);
      lfo.connect(depth).connect(hg.gain);
      lfo.start();
      keep(lfo);
    }
  }

  if (a.sizzle) {
    const f = filter('highpass', 2600);
    f.connect(gain(0.05)).connect(out);
    keep(loop('sizzle', f));
  }

  if (a.water) {
    // water slapping against the piles, in slow swells
    const f = filter('lowpass', 420);
    const swell = gain(0.12);
    f.connect(swell).connect(out);
    keep(loop('brown', f));
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.21;
    const depth = gain(0.1);
    lfo.connect(depth).connect(swell.gain);
    lfo.start();
    keep(lfo);
  }

  if (a.underground) {
    // the low rumble of a city's tunnels
    const f = filter('lowpass', 110);
    f.connect(gain(0.16)).connect(out);
    keep(loop('brown', f));
  }
  bed = { out, stop };
}

// ---------------------------------------------------------------- footsteps and events

export type Surface = 'boards' | 'tiles' | 'concrete' | 'pier' | 'street';

/** A burst of filtered noise with a sharp attack, for knocks, steps and splashes. */
function burst(type: BiquadFilterType, freq: number, q: number, dur: number, vol: number, out: AudioNode, when = 0) {
  const c = ctx!;
  const t = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = noise('white', 1);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter(type, freq, q)).connect(g).connect(out);
  src.start(t, Math.random() * 0.7);
  src.stop(t + dur + 0.02);
}

/** One footstep. `pan` places it left or right; `vol` is 0..1 (quieter for other characters). */
export function footstep(surface: Surface, pan = 0, vol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const out = panner(pan * 0.7);
  const v = vol * (0.85 + Math.random() * 0.3);
  const f = 0.9 + Math.random() * 0.2;
  switch (surface) {
    case 'boards':
      burst('lowpass', 650 * f, 0.9, 0.09, 0.32 * v, out);
      tone(105 * f, 0.07, 0.12 * v, 'sine', 0, out, 70 * f);
      return;
    case 'pier':
      burst('lowpass', 520 * f, 0.9, 0.1, 0.3 * v, out);
      tone(95 * f, 0.08, 0.12 * v, 'sine', 0, out, 65 * f);
      burst('highpass', 3200, 0.7, 0.14, 0.05 * v, out, 0.01); // a wet slap
      return;
    case 'tiles':
      burst('bandpass', 2600 * f, 1.4, 0.04, 0.34 * v, out); // heel
      burst('lowpass', 500 * f, 0.8, 0.07, 0.26 * v, out, 0.012);
      return;
    case 'concrete':
      burst('bandpass', 1300 * f, 0.8, 0.065, 0.36 * v, out);
      burst('highpass', 4000, 0.7, 0.035, 0.07 * v, out); // grit
      return;
    case 'street':
      burst('bandpass', 1100 * f, 0.8, 0.065, 0.3 * v, out);
      burst('highpass', 2800, 0.6, 0.16, 0.07 * v, out, 0.01); // splash
      return;
  }
}

/** A drop of water landing in a puddle. */
export function drip(pan = 0, vol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const out = panner(pan * 0.8);
  const f = 1500 + Math.random() * 700;
  tone(f, 0.08, 0.06 * vol, 'sine', 0, out, f * 0.55);
  burst('highpass', 5000, 0.7, 0.03, 0.02 * vol, out);
}

/**
 * A train crossing the station: it rumbles up over `approach` seconds, passes for `pass` seconds
 * with the clack of its wheels over the rail joints, then dies away. `from` and `to` are pans.
 */
export function train(approach: number, pass: number, from: number, to: number, vol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const c = ctx;
  const t = c.currentTime;
  const end = t + approach + pass + 3;
  const p = c.createStereoPanner();
  p.pan.setValueAtTime(from * 0.8, t);
  p.pan.linearRampToValueAtTime(from * 0.4, t + approach);
  p.pan.linearRampToValueAtTime(to * 0.6, t + approach + pass);
  p.pan.linearRampToValueAtTime(to * 0.8, end);
  p.connect(master!);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18 * vol, t + approach);
  g.gain.linearRampToValueAtTime(0.5 * vol, t + approach + 0.4);
  g.gain.setValueAtTime(0.5 * vol, t + approach + pass - 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  g.connect(p);
  const lp = filter('lowpass', 180, 0.9);
  lp.frequency.setValueAtTime(180, t);
  lp.frequency.linearRampToValueAtTime(700, t + approach + 0.3);
  lp.frequency.setValueAtTime(700, t + approach + pass - 0.3);
  lp.frequency.linearRampToValueAtTime(200, end);
  lp.connect(g);
  const src = c.createBufferSource();
  src.buffer = noise('brown');
  src.loop = true;
  src.connect(lp);
  src.start(t);
  src.stop(end + 0.1);
  // wheels over the rail joints: pairs of clacks, one pair per bogie
  for (let k = t + approach - 0.6; k < t + approach + pass + 0.8; k += 0.42 + Math.random() * 0.06) {
    const near = k > t + approach && k < t + approach + pass ? 1 : 0.4;
    burst('bandpass', 900, 1.2, 0.05, 0.16 * vol * near, p, k - t);
    burst('bandpass', 900, 1.2, 0.05, 0.13 * vol * near, p, k - t + 0.11);
  }
  // the squeal of steel as it takes the curve
  const sq = c.createOscillator();
  sq.frequency.value = 2900;
  const sg = c.createGain();
  sg.gain.setValueAtTime(0.0001, t + approach);
  sg.gain.exponentialRampToValueAtTime(0.012 * vol, t + approach + 0.5);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + approach + 1.6);
  sq.connect(sg).connect(p);
  sq.start(t + approach);
  sq.stop(t + approach + 1.7);
}

// ---------------------------------------------------------------- tones and UI cues

function tone(freq: number, dur: number, vol: number, type: OscillatorType = 'triangle', when = 0, out: AudioNode | null = master, glideTo?: number) {
  if (!ctx || !out) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
const blip = (freq: number, dur: number, vol: number, type: OscillatorType = 'triangle', when = 0) => tone(freq, dur, vol, type, when);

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
