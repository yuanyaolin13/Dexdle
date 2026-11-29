// Chiptune sounds in the style of the Gen 3–5 handhelds (GBA / DS): pulse-wave leads at 12.5 / 25 / 50%
// duty, a triangle bass, and a noise channel for clicks and drums, all synthesized from original melodies.
// The one exception is Pokémon cries, streamed from PokeAPI (like the sprites) and decoded on demand.

import type { BallId } from '../game/scoring.ts';
import { JACKPOT_DELAY, WOBBLE_GAP, WOBBLE_START, revealAt, wobbleCount } from './timing.ts';

const MUTE_KEY = 'statmon:muted';

let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  // Storage unavailable: default to sound on.
}

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Not persisted, still applies for this visit.
  }
}

let ctx: AudioContext | null = null;

/** Creates/resumes the audio context. Call it from a click or key handler so browsers allow sound. */
export function primeAudio(): AudioContext | null {
  if (muted || typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// ---- Channels ----

/** GBA-style pulse channels by duty cycle, plus the triangle (bass) and a plain sine. */
type Wave = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle' | 'sine';

const DUTY: Record<string, number> = { pulse12: 0.125, pulse25: 0.25, pulse50: 0.5 };
const waveCache = new Map<string, PeriodicWave>();

/** A pulse wave with the given duty cycle, built from its Fourier series. */
function pulseWave(c: AudioContext, wave: string): PeriodicWave {
  const key = wave;
  let w = waveCache.get(key);
  if (!w) {
    const duty = DUTY[wave];
    const harmonics = 40;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) {
      real[n] = Math.sin(2 * Math.PI * n * duty) / (n * Math.PI);
      imag[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (n * Math.PI);
    }
    w = c.createPeriodicWave(real, imag);
    waveCache.set(key, w);
  }
  return w;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface NoteOptions {
  wave?: Wave;
  gain?: number;
  /** Glide to this MIDI note over the note's duration. */
  slideTo?: number;
  /** Seconds at full volume before the release (0 = a short pluck). */
  hold?: number;
  /** Handheld-style vibrato on held notes, in cents. */
  vibrato?: number;
  /** Vibrato speed in Hz (fast values give the warbly capture-beam sound). */
  vibratoRate?: number;
}

interface Bus {
  note(midi: number, at: number, dur: number, options?: NoteOptions): void;
  /** Noise channel: `bright` ~ 0 (thud) … 1 (hi-hat click). */
  noise(at: number, dur: number, gain: number, bright: number): void;
  /** A Pokémon's cry, played once it has loaded (skipped if the bus was stopped first). */
  cry(pokemonId: number, at: number, gain: number): void;
  /** Fade out everything this bus scheduled, including notes that haven't started yet. */
  stop(): void;
}

// ---- Pokémon cries ----

const CRY_BASE = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest';
const cries = new Map<number, Promise<AudioBuffer | null>>();

function loadCry(c: AudioContext, id: number): Promise<AudioBuffer | null> {
  let cry = cries.get(id);
  if (!cry) {
    cry = fetch(`${CRY_BASE}/${id}.ogg`)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`cry ${id}: ${res.status}`))))
      .then((data) => c.decodeAudioData(data))
      .catch(() => null); // offline, or a browser that can't decode Ogg: just no cry
    cries.set(id, cry);
  }
  return cry;
}

/** Start fetching a cry early (e.g. on hover) so it plays without a delay. */
export function preloadCry(id: number) {
  if (muted || !ctx) return;
  void loadCry(ctx, id);
}

function createBus(c: AudioContext, volume = 0.5): Bus {
  const out = c.createGain();
  out.gain.value = volume;
  out.connect(c.destination);
  const start = c.currentTime + 0.02;
  let stopped = false;

  return {
    note(midi, at, dur, { wave = 'pulse25', gain = 0.12, slideTo, hold = 0, vibrato = 0, vibratoRate = 6 } = {}) {
      const t = start + at;
      const osc = c.createOscillator();
      if (wave === 'triangle' || wave === 'sine') osc.type = wave;
      else osc.setPeriodicWave(pulseWave(c, wave));
      osc.frequency.setValueAtTime(hz(midi), t);
      if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(slideTo), t + dur);

      if (vibrato > 0) {
        // Delayed vibrato, like the handheld sound drivers: it kicks in after the attack.
        const lfo = c.createOscillator();
        const depth = c.createGain();
        lfo.frequency.value = vibratoRate;
        depth.gain.setValueAtTime(0, t);
        // Slow vibrato fades in after the attack; fast "warble" vibrato starts right away.
        depth.gain.linearRampToValueAtTime(vibrato, t + (vibratoRate > 12 ? 0.01 : Math.min(0.25, dur / 2)));
        lfo.connect(depth).connect(osc.detune);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
      }

      // Stepped-feeling envelope: fast attack, hold, then release.
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.004);
      if (hold > 0) env.gain.setValueAtTime(gain, t + hold);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    },
    noise(at, dur, gain, bright) {
      const t = start + at;
      // Sample-and-hold noise at a reduced rate gives the gritty GBA noise-channel texture.
      const rate = 4000 + bright * 28000;
      const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
      const data = buffer.getChannelData(0);
      const step = Math.max(1, Math.round(c.sampleRate / rate));
      let v = 0;
      for (let i = 0; i < data.length; i++) {
        if (i % step === 0) v = Math.random() * 2 - 1;
        data[i] = v;
      }
      const src = c.createBufferSource();
      src.buffer = buffer;
      const env = c.createGain();
      env.gain.setValueAtTime(gain, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(env).connect(out);
      src.start(t);
      src.stop(t + dur);
    },
    cry(pokemonId, at, gain) {
      void loadCry(c, pokemonId).then((buffer) => {
        if (!buffer || stopped) return;
        const src = c.createBufferSource();
        src.buffer = buffer;
        const env = c.createGain();
        env.gain.value = gain;
        src.connect(env).connect(out);
        src.start(Math.max(c.currentTime, start + at));
      });
    },
    stop() {
      stopped = true;
      const t = c.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setTargetAtTime(0, t, 0.04);
      setTimeout(() => out.disconnect(), 400);
    },
  };
}

/** Play `notes` (MIDI, or null for a rest) one after another, each `step` seconds long. */
function sequence(b: Bus, notes: (number | null)[], at: number, step: number, options: NoteOptions = {}) {
  notes.forEach((n, i) => n !== null && b.note(n, at + i * step, step * 0.95, options));
}

// ---- Sound effects (MIDI notes: 60 = C4, 72 = C5, 84 = C6) ----

/** Throw: a rising whoosh, the ball popping open, and the warbly capture beam pulling the Pokémon in. */
const throwAndCapture = (b: Bus) => {
  for (let i = 0; i < 4; i++) b.noise(i * 0.035, 0.04, 0.05 + i * 0.025, 0.2 + i * 0.2);
  b.note(60, 0, 0.14, { wave: 'pulse12', gain: 0.04, slideTo: 79 });
  b.noise(0.14, 0.05, 0.2, 0.95);
  b.note(96, 0.14, 0.04, { wave: 'pulse12', gain: 0.08 });
  b.note(93, 0.17, 0.2, { wave: 'pulse25', gain: 0.08, slideTo: 64, vibrato: 90, vibratoRate: 34 });
};

/** The ball hitting the ground. */
const landTink = (b: Bus, at: number) => {
  b.note(98, at, 0.05, { wave: 'pulse12', gain: 0.06 });
  b.noise(at, 0.03, 0.1, 0.9);
};

/** One shake: a wooden "dok". */
const shakeDok = (b: Bus, at: number) => {
  b.note(57, at, 0.07, { wave: 'triangle', gain: 0.32, slideTo: 50 });
  b.noise(at, 0.045, 0.14, 0.3);
  b.note(81, at, 0.025, { wave: 'pulse12', gain: 0.05 });
};

/** The ball locking shut: a crisp "chk!" with a little metallic ring. */
const lockClick = (b: Bus, at: number) => {
  b.noise(at, 0.035, 0.24, 1);
  b.note(100, at + 0.01, 0.04, { wave: 'pulse50', gain: 0.06 });
  b.note(105, at + 0.05, 0.14, { wave: 'pulse12', gain: 0.05 });
};

/** The shiny sparkle: a cascading high chime with echoes. */
const shinySparkle = (b: Bus, at: number) => {
  const notes = [96, 100, 103, 108, 103, 108, 112];
  for (let echo = 0; echo < 3; echo++) {
    notes.forEach((n, i) => b.note(n, at + echo * 0.16 + i * 0.035, 0.08, { wave: 'pulse12', gain: 0.07 / (echo + 1) }));
  }
  b.noise(at, 0.5, 0.05, 1);
};

const REVEAL: Record<BallId, (b: Bus, at: number) => void> = {
  // The ball bursts open: a pop, then a deflated downward warble.
  miss: (b, at) => {
    b.noise(at, 0.12, 0.3, 0.7);
    b.note(84, at, 0.05, { wave: 'pulse12', gain: 0.08 });
    b.note(67, at + 0.06, 0.3, { wave: 'pulse50', gain: 0.1, slideTo: 55 });
    b.note(58, at + 0.32, 0.38, { wave: 'pulse50', gain: 0.09, slideTo: 46 });
    b.note(43, at + 0.06, 0.6, { wave: 'triangle', gain: 0.22, slideTo: 36 });
  },
  // A quick, bright "got it".
  poke: (b, at) => {
    sequence(b, [79, 83, 86], at, 0.06, { wave: 'pulse25', gain: 0.11 });
    b.note(91, at + 0.18, 0.3, { wave: 'pulse25', gain: 0.1, vibrato: 15 });
  },
  great: (b, at) => {
    sequence(b, [76, 79, 84, 88], at, 0.06, { wave: 'pulse25', gain: 0.11 });
    b.note(91, at + 0.24, 0.45, { wave: 'pulse25', gain: 0.1, hold: 0.2, vibrato: 18 });
    b.note(48, at + 0.24, 0.45, { wave: 'triangle', gain: 0.2, hold: 0.2 });
  },
  ultra: (b, at) => {
    sequence(b, [74, 77, 81, 86, 89], at, 0.055, { wave: 'pulse25', gain: 0.11 });
    b.note(93, at + 0.28, 0.6, { wave: 'pulse25', gain: 0.1, hold: 0.3, vibrato: 22 });
    b.note(86, at + 0.28, 0.6, { wave: 'pulse12', gain: 0.06, hold: 0.3 });
    b.note(50, at + 0.28, 0.6, { wave: 'triangle', gain: 0.22, hold: 0.3 });
    b.noise(at + 0.28, 0.08, 0.12, 1);
  },
  // A short victory fanfare: pickup, a held chord with vibrato, bass and a snare hit.
  master: (b, at) => {
    sequence(b, [72, 76, 79], at, 0.075, { wave: 'pulse25', gain: 0.11 });
    const hit = at + 0.24;
    b.note(84, hit, 0.18, { wave: 'pulse25', gain: 0.12 });
    b.note(84, hit + 0.18, 0.16, { wave: 'pulse25', gain: 0.12 });
    b.note(88, hit + 0.36, 0.9, { wave: 'pulse25', gain: 0.12, hold: 0.5, vibrato: 25 });
    b.note(79, hit + 0.36, 0.9, { wave: 'pulse12', gain: 0.07, hold: 0.5 });
    b.note(76, hit + 0.36, 0.9, { wave: 'pulse50', gain: 0.04, hold: 0.5 });
    sequence(b, [48, 55, 60], hit, 0.18, { wave: 'triangle', gain: 0.24 });
    b.note(48, hit + 0.54, 0.7, { wave: 'triangle', gain: 0.24, hold: 0.3 });
    b.noise(hit, 0.09, 0.16, 0.8);
    b.noise(hit + 0.36, 0.14, 0.18, 0.8);
  },
};

/** The grand one: a two-bar fanfare with harmony, a walking bass, drums and a sparkle run at the end. */
function jackpotFanfare(b: Bus, at: number) {
  const s = 0.11; // one sixteenth-ish step
  // Lead (original melody)
  sequence(b, [79, null, 79, 81, 83, null, 86, null, 84, 83, 81, 83], at, s, { wave: 'pulse25', gain: 0.12 });
  b.note(88, at + 12 * s, 1.3, { wave: 'pulse25', gain: 0.12, hold: 0.8, vibrato: 28 });
  // Harmony a third/sixth below
  sequence(b, [76, null, 76, 77, 79, null, 83, null, 81, 79, 77, 79], at, s, { wave: 'pulse12', gain: 0.06 });
  b.note(84, at + 12 * s, 1.3, { wave: 'pulse12', gain: 0.06, hold: 0.8 });
  // Walking triangle bass
  sequence(b, [48, null, 55, null, 53, null, 55, null, 57, null, 55, null], at, s, { wave: 'triangle', gain: 0.25 });
  b.note(48, at + 12 * s, 1.3, { wave: 'triangle', gain: 0.25, hold: 0.7 });
  // Drums: kick-ish thuds and snare clicks
  for (let i = 0; i < 12; i += 2) b.noise(at + i * s, 0.06, i % 4 === 0 ? 0.2 : 0.12, i % 4 === 0 ? 0.15 : 0.85);
  b.noise(at + 12 * s, 0.25, 0.2, 0.7);
  // Sparkle run on top as the last chord rings
  sequence(b, [96, 100, 103, 108, 103, 108], at + 12 * s + 0.2, 0.06, { wave: 'pulse12', gain: 0.04 });
}

interface CatchSound {
  tier: BallId;
  /** Play the throw/capture effects and this Pokémon's cry (catches only, not the final result). */
  pokemonId?: number;
  jackpot: boolean;
  instant: boolean;
}

/**
 * Sound for one ball: (throw, capture beam and cry), landing, shakes, the lock click, then the tier's
 * reveal, and for a shiny find the sparkle, the cry again and the fanfare.
 * Returns a function that cuts it off, for when the player skips the animation.
 */
export function playCatch({ tier, pokemonId, jackpot, instant }: CatchSound): () => void {
  const c = primeAudio();
  if (!c) return () => {};
  const bus = createBus(c);
  const reveal = instant ? 0 : revealAt(tier);
  if (pokemonId !== undefined && !instant) {
    throwAndCapture(bus);
    bus.cry(pokemonId, 0.02, 0.5);
  }
  if (!instant) {
    landTink(bus, WOBBLE_START - 0.06);
    for (let i = 0; i < wobbleCount(tier); i++) shakeDok(bus, WOBBLE_START + i * WOBBLE_GAP + WOBBLE_GAP / 2);
    if (tier !== 'miss') lockClick(bus, reveal - 0.1);
  }
  REVEAL[tier](bus, reveal);
  if (jackpot) {
    const at = reveal + JACKPOT_DELAY;
    shinySparkle(bus, at);
    if (pokemonId !== undefined) bus.cry(pokemonId, at + 0.15, 0.6);
    jackpotFanfare(bus, at + 0.55);
  }
  return bus.stop;
}

/** Throw that doesn't count: the dull "bump" of walking into a wall. */
export function playBounce() {
  const c = primeAudio();
  if (!c) return;
  const bus = createBus(c);
  bus.note(40, 0, 0.12, { wave: 'pulse50', gain: 0.14, slideTo: 36 });
  bus.noise(0, 0.08, 0.18, 0.1);
  bus.note(40, 0.13, 0.1, { wave: 'pulse50', gain: 0.1, slideTo: 35 });
  setTimeout(bus.stop, 600);
}

/** Choosing a Pokémon: the A-button blip, then its cry, like opening its Pokédex entry. */
export function playSelect(pokemonId: number) {
  const c = primeAudio();
  if (!c) return;
  const bus = createBus(c);
  bus.note(88, 0, 0.04, { wave: 'pulse12', gain: 0.07 });
  bus.note(95, 0.04, 0.06, { wave: 'pulse12', gain: 0.06 });
  bus.cry(pokemonId, 0.08, 0.45);
  setTimeout(bus.stop, 3000);
}

/** Moving the menu cursor: a tiny tick. */
export function playCursor() {
  const c = primeAudio();
  if (!c) return;
  const bus = createBus(c);
  bus.note(91, 0, 0.025, { wave: 'pulse12', gain: 0.05 });
  setTimeout(bus.stop, 200);
}
