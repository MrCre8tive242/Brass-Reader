/**
 * The "Ask" box: a sentence ("take it up an octave", "change the key to F sharp") becomes a short list of exact
 * actions. The AI only chooses the actions; the app's own music code carries them out, so notes are never
 * rewritten by guesswork. Pure logic here (no network): the schema, checking what came back, the key maths.
 */
import type { Interval } from './transpose';
import { INSTRUMENTS, type InstrumentId } from './instruments';

export type Scope = 'all' | 'mine';
export type AssistAction =
  | { type: 'key'; tonic: string; minor: boolean; scope: Scope }
  | { type: 'transpose'; semitones: number; scope: Scope }
  | { type: 'octave'; octaves: number; from: number | null; to: number | null; scope: Scope }
  | { type: 'reset_key' }
  | { type: 'tempo'; bpm: number }
  | { type: 'loop'; from: number; to: number }
  | { type: 'loop_off' }
  | { type: 'metronome'; on: boolean }
  | { type: 'instrument'; instrument: InstrumentId }
  | { type: 'view'; mode: 'full' | 'twobar' | 'scroll' };

export interface AssistReply { reply: string; actions: AssistAction[] }

/** What the assistant is told about the score right now (no notes: it never needs them). */
export interface AssistContext {
  title: string;
  /** The key the player reads, e.g. "Bb major". */
  writtenKey: string;
  /** The key the band sounds in (concert pitch), e.g. "Ab major". */
  concertKey: string;
  instrument: InstrumentId;
  bars: number;
  bpm: number;
  loop: { from: number; to: number } | null;
  metronome: boolean;
  view: 'full' | 'twobar' | 'scroll';
  parts: number;
}

const TYPES = ['key', 'transpose', 'octave', 'reset_key', 'tempo', 'loop', 'loop_off', 'metronome', 'instrument', 'view'] as const;
const nullable = (t: string) => ({ type: [t, 'null'] });

/** JSON schema of the reply (structured output): every field present, unused ones null. */
export const ASSIST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'actions'],
  properties: {
    reply: { type: 'string', description: 'One or two short, plain sentences to the player: what was done, or the answer to their question.' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'tonic', 'minor', 'semitones', 'octaves', 'from', 'to', 'scope', 'bpm', 'on', 'instrument', 'mode'],
        properties: {
          type: { type: 'string', enum: [...TYPES] },
          tonic: nullable('string'),
          minor: nullable('boolean'),
          semitones: nullable('integer'),
          octaves: nullable('integer'),
          from: nullable('integer'),
          to: nullable('integer'),
          scope: { ...nullable('string'), description: '"all" or "mine"' },
          bpm: nullable('number'),
          on: nullable('boolean'),
          instrument: { ...nullable('string'), description: Object.keys(INSTRUMENTS).join(', ') },
          mode: { ...nullable('string'), description: 'full, twobar or scroll' },
        },
      },
    },
  },
} as const;

export const ASSIST_SYSTEM = `You are the assistant inside Brass Reader, a practice app for brass players (many play Junkanoo music in the Bahamas).
The player types a short request about the score on screen. Turn it into actions from the schema, and write a short, friendly reply in plain words.

Actions (fill only the fields an action uses; every other field is null):
- key: change the key the PLAYER READS so that its home note becomes "tonic" (a note name such as "F#", "Gb", "Bb", "C"). Musicians say "F sharp" for F#, "B flat" for Bb. The music keeps its major or minor: set "minor" to match the score's key. Changing major to minor is not possible: say so.
- transpose: move by "semitones" (+ up, - down). "Up a whole step" = 2, "down a half step" = -1, "up a fifth" = 7.
- octave: move by whole "octaves" (+1 up, -1 down). "from"/"to" are bar numbers for part of the song, both null for all of it.
- reset_key: undo every key and octave change made here (back to the music as scanned).
- tempo: "bpm" between 30 and 300.
- loop: practise bars "from" to "to" over and over. loop_off: stop looping.
- metronome: "on" true or false.
- instrument: show and play the part for "instrument" (trumpet, mellophone, baritone, trombone, sousaphone, altoSax, tenorSax or clarinet).
- view: "mode" full (whole sheet), twobar (two bars at a time, big) or scroll (one long line).
"scope" for key, transpose and octave: "all" moves the whole band (every part), "mine" only the player's part. Default to "all" for key and transpose, and "mine" for octave, unless the player says otherwise ("just my part", "the whole band").

Rules:
- Use only bar numbers between 1 and the score's bar count.
- Questions ("what key is this in?", "how many bars?") get an answer in "reply" and no actions; answer from the score facts below.
- If the request is unclear or not something these actions can do, take no action and say in "reply" what you can do instead.
- Never invent notes or edit individual notes.`;

/** The facts about the score that go with each request (kept short; it changes every request, so it goes last). */
export function contextText(c: AssistContext): string {
  return [
    `Score: "${c.title}". The player reads it in ${c.writtenKey} (the band sounds in ${c.concertKey}).`,
    `Instrument: ${INSTRUMENTS[c.instrument].name}. Bars: ${c.bars}. Parts in the band: ${c.parts}.`,
    `Tempo: ${c.bpm} BPM. Metronome: ${c.metronome ? 'on' : 'off'}. View: ${c.view}. Loop: ${c.loop ? `bars ${c.loop.from}-${c.loop.to}` : 'off'}.`,
  ].join('\n');
}

const STEP = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PC = [0, 2, 4, 5, 7, 9, 11];

/** "F#", "F sharp", "gb", "B flat", "Bb" -> letter index and pitch class; null when it is not a note name. */
export function parseTonic(s: string): { letter: number; pc: number; alter: number } | null {
  const t = s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/♯/g, '#').replace(/♭/g, 'b');
  const m = /^([a-g])\s*(#|sharp|b|flat|natural)?$/.exec(t);
  if (!m) return null;
  const letter = STEP.indexOf(m[1].toUpperCase());
  const alter = m[2] === '#' || m[2] === 'sharp' ? 1 : m[2] === 'b' || m[2] === 'flat' ? -1 : 0;
  return { letter, pc: (((PC[letter] + alter) % 12) + 12) % 12, alter };
}

const MAJOR_TONIC_OF_FIFTHS: Record<number, string> = { [-7]: 'Cb', [-6]: 'Gb', [-5]: 'Db', [-4]: 'Ab', [-3]: 'Eb', [-2]: 'Bb', [-1]: 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };

/** The tonic of the key with `fifths` sharps (negative: flats); minor keys sit a minor third below. */
export function tonicOf(fifths: number, minor = false): string {
  const f = Math.max(-7, Math.min(7, Math.round(fifths)));
  return MAJOR_TONIC_OF_FIFTHS[minor ? Math.max(-7, Math.min(7, f + 3)) : f];
}
export const keyName = (fifths: number, minor = false) => `${tonicOf(fifths, minor)} ${minor ? 'minor' : 'major'}`;

/**
 * The interval that moves music in the key with `fifths` (major, or minor) to the key of `tonic`: the shortest way
 * (at most six semitones up or down), spelt so that F# and Gb stay different keys.
 */
export function keyInterval(fifths: number, fromMinor: boolean, tonic: string): Interval | null {
  const from = parseTonic(tonicOf(fifths, fromMinor));
  const to = parseTonic(tonic);
  if (!from || !to) return null;
  // a change between major and minor keeps the same tonic: only the tonic moves
  let chrom = (((to.pc - from.pc) % 12) + 12) % 12;
  if (chrom > 6) chrom -= 12;
  const dia0 = (((to.letter - from.letter) % 7) + 7) % 7;
  let dia = dia0;
  if (chrom < 0 || (chrom === 0 && dia0 > 3)) dia = dia0 - 7;
  if (chrom > 0 && dia < 0) dia += 7;
  if (chrom === 6 && dia > 3) { chrom = -6; dia -= 7; } // a tritone: go down if the letter says so
  return { dia, chrom };
}

/** Semitones -> interval, spelt the usual way (up 1 = minor second, up 6 = augmented fourth). */
export function semitoneInterval(n: number): Interval {
  const up = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
  const s = n < 0 ? -1 : 1, a = Math.abs(Math.round(n));
  return { dia: s * (Math.floor(a / 12) * 7 + up[a % 12]), chrom: s * a };
}

const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/**
 * Check what the AI sent back against the score: anything malformed or out of range is dropped (never guessed),
 * and the reply says so. Returns at most 6 actions.
 */
export function checkReply(raw: unknown, bars: number): AssistReply {
  const r = raw as { reply?: unknown; actions?: unknown } | null;
  const reply = typeof r?.reply === 'string' ? r.reply.slice(0, 600) : '';
  const out: AssistAction[] = [];
  let dropped = 0;
  for (const a of Array.isArray(r?.actions) ? (r!.actions as Record<string, unknown>[]).slice(0, 6) : []) {
    const scope: Scope = a?.scope === 'mine' ? 'mine' : 'all';
    switch (a?.type) {
      case 'key':
        if (typeof a.tonic === 'string' && parseTonic(a.tonic)) out.push({ type: 'key', tonic: a.tonic, minor: a.minor === true, scope });
        else dropped++;
        break;
      case 'transpose': { const n = int(a.semitones, -24, 24); if (n) out.push({ type: 'transpose', semitones: n, scope }); else dropped++; break; }
      case 'octave': {
        const n = int(a.octaves, -3, 3);
        const from = a.from === null || a.from === undefined ? null : int(a.from, 1, bars);
        const to = a.to === null || a.to === undefined ? null : int(a.to, 1, bars);
        if (n && from !== undefined && to !== undefined && (from === null) === (to === null) && (from === null || from <= to!)) {
          out.push({ type: 'octave', octaves: n, from, to, scope: a.scope === 'all' ? 'all' : 'mine' });
        } else dropped++;
        break;
      }
      case 'reset_key': out.push({ type: 'reset_key' }); break;
      case 'tempo': { const b = typeof a.bpm === 'number' && a.bpm >= 30 && a.bpm <= 300 ? Math.round(a.bpm) : null; if (b) out.push({ type: 'tempo', bpm: b }); else dropped++; break; }
      case 'loop': { const f = int(a.from, 1, bars), t = int(a.to, 1, bars); if (f && t && f <= t) out.push({ type: 'loop', from: f, to: t }); else dropped++; break; }
      case 'loop_off': out.push({ type: 'loop_off' }); break;
      case 'metronome': if (typeof a.on === 'boolean') out.push({ type: 'metronome', on: a.on }); else dropped++; break;
      case 'instrument': if (typeof a.instrument === 'string' && a.instrument in INSTRUMENTS) out.push({ type: 'instrument', instrument: a.instrument as InstrumentId }); else dropped++; break;
      case 'view': if (a.mode === 'full' || a.mode === 'twobar' || a.mode === 'scroll') out.push({ type: 'view', mode: a.mode }); else dropped++; break;
      default: dropped++;
    }
  }
  const note = dropped ? ` (${dropped === 1 ? 'One part' : 'Some parts'} of that could not be done safely and ${dropped === 1 ? 'was' : 'were'} skipped.)` : '';
  return { reply: (reply || (out.length ? 'Done.' : 'I could not do that. Try "up an octave", "change the key to F", or "loop bars 1 to 4".')) + note, actions: out };
}

/** The key change of a song: an interval for every part, and one more for my part alone. */
export interface KeyShift { all: Interval; mine: Interval }
export const NO_SHIFT: KeyShift = { all: { dia: 0, chrom: 0 }, mine: { dia: 0, chrom: 0 } };
export const addIv = (a: Interval, b: Interval): Interval => ({ dia: a.dia + b.dia, chrom: a.chrom + b.chrom });
export function addKeyShift(k: KeyShift | undefined, iv: Interval, scope: Scope): KeyShift {
  const base = k ?? NO_SHIFT;
  return scope === 'all' ? { all: addIv(base.all, iv), mine: base.mine } : { all: base.all, mine: addIv(base.mine, iv) };
}
export const isNoShift = (k: KeyShift | undefined) => !k || (!k.all.dia && !k.all.chrom && !k.mine.dia && !k.mine.chrom);
