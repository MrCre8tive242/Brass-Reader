/**
 * "Tune a note": the player holds one note for a few seconds, the app listens, then stops and says whether it was
 * in tune, flat or sharp, and what to do. Pure logic (no microphone), so it can be tested.
 */

export type Verdict = 'in' | 'littleFlat' | 'littleSharp' | 'flat' | 'sharp';

export interface TuneResult {
  /** The nearest note, sounding pitch (MIDI number). */
  midi: number;
  /** How far the note was from it: negative = flat. */
  cents: number;
  verdict: Verdict;
}

/** In tune within ±10 cents; a little off up to ±25; beyond that, flat or sharp. */
export const IN_TUNE_CENTS = 10;
export const LITTLE_CENTS = 25;

export function verdictOf(cents: number): Verdict {
  const a = Math.abs(cents);
  if (a <= IN_TUNE_CENTS) return 'in';
  if (a <= LITTLE_CENTS) return cents < 0 ? 'littleFlat' : 'littleSharp';
  return cents < 0 ? 'flat' : 'sharp';
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  in: 'In tune',
  littleFlat: 'A little flat',
  littleSharp: 'A little sharp',
  flat: 'Flat',
  sharp: 'Sharp',
};

/** What to do about it, for this instrument. */
export function tuneTip(v: Verdict, instrument: string): string {
  const slide = /trombone/i.test(instrument);
  if (v === 'in') return 'Nice. Keep the slide where it is.';
  const flat = v === 'flat' || v === 'littleFlat';
  const bit = v === 'flat' || v === 'sharp' ? '' : ' just a little';
  if (slide) return flat ? `Too low. Bring the tuning slide in${bit}, then play again.` : `Too high. Pull the tuning slide out${bit}, then play again.`;
  return flat ? `Too low. Push the main tuning slide in${bit}, then play again.` : `Too high. Pull the main tuning slide out${bit}, then play again.`;
}

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Note name without the octave number ("Bb"). */
export const plainName = (midi: number) => NAMES[((Math.round(midi) % 12) + 12) % 12];

export interface ListenOpts {
  /** Seconds of steady note to listen to. */
  holdS?: number;
  /** The start of each note is skipped: the pitch settles after the attack. */
  attackS?: number;
  /** A gap of silence this long after enough sound ends the listen early (the player stopped). */
  gapS?: number;
  /** Least sound (seconds) for a result when the player stops early. */
  minS?: number;
}

export type ListenState = 'waiting' | 'listening' | 'done';

/** Collects readings over time while one note is held, then gives a verdict. */
export class NoteListener {
  private readonly o: Required<ListenOpts>;
  private soundStart: number | null = null;
  private lastSound = -Infinity;
  private heard = 0;
  private lastT: number | null = null;
  private values: number[] = [];
  state: ListenState = 'waiting';

  constructor(opts: ListenOpts = {}) {
    this.o = { holdS: 3, attackS: 0.2, gapS: 0.6, minS: 1, ...opts };
  }

  /** 0..1: how much of the note has been heard. */
  get progress() { return Math.min(1, this.heard / this.o.holdS); }

  /** A reading at time `t` (seconds): the pitch as a MIDI number, or null for silence / no clear pitch. */
  push(t: number, midi: number | null): ListenState {
    if (this.state === 'done') return this.state;
    const dt = this.lastT === null ? 0 : Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    if (midi === null || !Number.isFinite(midi)) {
      if (this.soundStart !== null && t - this.lastSound > this.o.gapS) {
        this.soundStart = null;
        if (this.heard >= this.o.minS) this.state = 'done';
      }
      return this.state;
    }
    if (this.soundStart === null) this.soundStart = t;
    this.lastSound = t;
    this.state = 'listening';
    if (t - this.soundStart >= this.o.attackS) {
      this.values.push(midi);
      this.heard += dt;
      if (this.heard >= this.o.holdS) this.state = 'done';
    }
    return this.state;
  }

  /** The verdict, from the middle of what was heard (slips to another note or octave are left out). */
  result(): TuneResult | null {
    if (this.values.length < 3) return null;
    const med = median(this.values);
    const near = this.values.filter((v) => Math.abs(v - med) <= 0.5);
    const m = median(near.length >= 3 ? near : this.values);
    const midi = Math.round(m);
    const cents = Math.round((m - midi) * 100);
    return { midi, cents, verdict: verdictOf(cents) };
  }
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}
