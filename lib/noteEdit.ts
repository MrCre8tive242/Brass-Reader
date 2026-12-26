/**
 * Fixing a scanned bar by hand: move a note up or down, make it flat / natural / sharp, make it shorter or longer, or
 * tie it to the next note.
 * Works on the MusicXML of the whole score (written pitch), one note of one bar at a time.
 */
import { kid, kidNum, kidText, kids, parseXml, partsOf, serializeXml, type XEl } from './musicxml';

export type NoteOp = 'lowerOctave' | 'upperOctave' | 'up' | 'down' | 'flat' | 'natural' | 'sharp' | 'shorter' | 'longer' | 'tie';

export interface BarNote {
  index: number;
  rest: boolean;
  octave?: number;
  /** "Bb", "F#", "rest" */
  name: string;
  /** "quaver", "semiquaver"… (the names band players use) */
  length: string;
  /** Held over into the next note. */
  tied?: boolean;
}

const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const TYPES = ['whole', 'half', 'quarter', 'eighth', '16th', '32nd', '64th'];
const LENGTH_WORD: Record<string, string> = {
  whole: 'semibreve', half: 'minim', quarter: 'crotchet', eighth: 'quaver', '16th': 'semiquaver', '32nd': 'demisemiquaver', '64th': 'hemidemisemiquaver',
};
const SHARP_ORDER = 'FCGDAEB';

function keyAlter(fifths: number, step: string): number {
  if (fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return [...SHARP_ORDER].reverse().join('').slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

/** The notes of a bar (grace notes left out), in order. */
function notesOf(measure: XEl): XEl[] {
  return kids(measure, 'note').filter((n) => !kid(n, 'grace'));
}

function measureAt(xml: string, part: number, measure: number) {
  const doc = parseXml(xml);
  const p = partsOf(doc)[part];
  const ms = p ? kids(p, 'measure') : [];
  const m = ms[measure - 1];
  if (!m) throw new Error('That bar is not in the score.');
  // the key signature in force: the last one at or before this bar
  let fifths = 0;
  for (let i = 0; i < measure; i++) for (const a of kids(ms[i], 'attributes')) { const k = kid(a, 'key'); const f = k ? kidNum(k, 'fifths') : null; if (f !== null) fifths = f; }
  return { doc, m, fifths, part: p };
}

const ACC_SIGN: Record<string, string> = { '-2': 'bb', '-1': 'b', '0': '', '1': '#', '2': 'x' };

export function barNotes(xml: string, part: number, measure: number): BarNote[] {
  const { m } = measureAt(xml, part, measure);
  return notesOf(m).map((n, index) => {
    const type = kidText(n, 'type') ?? '';
    const dots = kids(n, 'dot').length;
    const length = (dots ? 'dotted ' : '') + (LENGTH_WORD[type] ?? 'note');
    const pitch = kid(n, 'pitch');
    if (!pitch) return { index, rest: true, name: 'rest', length };
    const step = kidText(pitch, 'step') ?? '?';
    const alter = Math.round(kidNum(pitch, 'alter') ?? 0);
    return { index, rest: false, octave: kidNum(pitch,'octave') ?? undefined, name: step + (ACC_SIGN[String(alter)] ?? ''), length, tied: hasTie(n, 'start') };
  });
}

const pitchKey = (n: XEl) => {
  const p = kid(n, 'pitch');
  return p ? `${kidText(p, 'step')}${Math.round(kidNum(p, 'alter') ?? 0)}:${kidText(p, 'octave')}` : '';
};
const hasTie = (n: XEl, type: 'start' | 'stop') => kids(n, 'tie').some((t) => t.getAttribute('type') === type);

/** Add or take away one end of a tie (the sound, <tie>, and the drawn curve, <tied>). */
function setTie(note: XEl, type: 'start' | 'stop', on: boolean) {
  const doc = note.ownerDocument;
  for (const t of kids(note, 'tie')) if (t.getAttribute('type') === type) note.removeChild(t);
  let nots = kid(note, 'notations');
  if (nots) for (const t of kids(nots, 'tied')) if (t.getAttribute('type') === type) nots.removeChild(t);
  if (on) {
    const tie = doc.createElement('tie');
    tie.setAttribute('type', type);
    const after = kids(note, 'tie').pop() ?? kid(note, 'duration');
    note.insertBefore(tie, after ? after.nextSibling : null);
    if (!nots) {
      nots = doc.createElement('notations');
      note.insertBefore(nots, kid(note, 'lyric')); // notations come last, before any words
    }
    const tied = doc.createElement('tied');
    tied.setAttribute('type', type);
    nots.insertBefore(tied, nots.firstChild);
  } else if (nots && !kids(nots).length) note.removeChild(nots);
}

/** The chord (or single note, or rest) right after / before the chord that holds note `index`, over the barline too. */
function neighbours(part: XEl, m: XEl, index: number): { next: XEl[]; prev: XEl[] } {
  const ms = kids(part, 'measure');
  const at = ms.indexOf(m);
  const list = notesOf(m);
  const chord = chordOf(list, index);
  const first = list.indexOf(chord[0]), last = list.indexOf(chord[chord.length - 1]);
  const after = last + 1 < list.length ? { l: list, i: last + 1 } : ms[at + 1] ? { l: notesOf(ms[at + 1]), i: 0 } : null;
  const before = first > 0 ? { l: list, i: first - 1 } : ms[at - 1] ? { l: notesOf(ms[at - 1]), i: notesOf(ms[at - 1]).length - 1 } : null;
  const get = (x: { l: XEl[]; i: number } | null) => (x && x.l[x.i] ? chordOf(x.l, x.i) : []);
  return { next: get(after), prev: get(before) };
}

/** After a note changed pitch: a tie to a note that is no longer the same one is taken away (at both ends). */
function dropBrokenTies(note: XEl, was: string, around: { next: XEl[]; prev: XEl[] }) {
  if (pitchKey(note) === was) return;
  if (hasTie(note, 'start')) { setTie(note, 'start', false); for (const n of around.next) if (pitchKey(n) === was) setTie(n, 'stop', false); }
  if (hasTie(note, 'stop')) { setTie(note, 'stop', false); for (const n of around.prev) if (pitchKey(n) === was) setTie(n, 'start', false); }
}

/** Put `<accidental>` in its place (after type and dots) with `value`, or take it away (null). */
function setAccidental(note: XEl, value: string | null) {
  const old = kid(note, 'accidental');
  if (old) note.removeChild(old);
  if (!value) return;
  const el = note.ownerDocument.createElement('accidental');
  el.appendChild(note.ownerDocument.createTextNode(value));
  const after = [...kids(note, 'dot')].pop() ?? kid(note, 'type');
  const ref = after ? after.nextSibling : null;
  if (ref) note.insertBefore(el, ref); else note.appendChild(el);
}

function setText(parent: XEl, name: string, value: string, before?: XEl | null) {
  let el = kid(parent, name);
  if (!el) {
    el = parent.ownerDocument.createElement(name);
    if (before) parent.insertBefore(el, before); else parent.appendChild(el);
  }
  while (el.firstChild) el.removeChild(el.firstChild);
  el.appendChild(parent.ownerDocument.createTextNode(value));
}

/** The notes sounding together with `note` (a chord), including it. */
function chordOf(list: XEl[], i: number): XEl[] {
  let a = i;
  while (a > 0 && kid(list[a], 'chord')) a--;
  let b = i;
  while (b + 1 < list.length && kid(list[b + 1], 'chord')) b++;
  return list.slice(a, b + 1);
}

/** Apply one change to note `index` of bar `measure` (1-based) of part `part`. Returns the new score. */
export function editNote(xml: string, part: number, measure: number, index: number, op: NoteOp): string {
  const { doc, m, fifths, part: partEl } = measureAt(xml, part, measure);
  const list = notesOf(m);
  const note = list[index];
  if (!note) throw new Error('That note is not in the bar.');
  const pitch = kid(note, 'pitch');
  const was = pitchKey(note);
  const around = neighbours(partEl, m, index);
  if (op === 'tie') {
    if (!pitch) return xml;
    const on = !hasTie(note, 'start');
    const other = around.next.find((n) => pitchKey(n) === was);
    if (on && !other) {
      throw new Error(around.next.some((n) => kid(n, 'pitch'))
        ? 'The next note is a different pitch, so this curve is a slur, not a tie. If the next note is wrong, fix it first.'
        : 'There is no note right after this one to tie it to.');
    }
    setTie(note, 'start', on);
    if (other) setTie(other, 'stop', on);
  } else if (op === 'lowerOctave' || op === 'upperOctave') {
    if (!pitch) return xml;
    const chord = chordOf(list, index);
    const octave = (kidNum(pitch, 'octave') ?? 4) + (op === 'lowerOctave' ? -1 : 1);
    if (octave < 0 || octave > 9) throw new Error('That octave is outside the supported range.');
    if (chord.some(n => {
      const p = kid(n, 'pitch');
      return p && kidText(p,'step') === kidText(pitch,'step') && kidNum(p,'octave') === octave;
    })) throw new Error('That octave is already in this chord.');
    if (kid(note,'tie') || note.getElementsByTagName('tied').length) {
      throw new Error('Check the tied notes together before adding another octave.');
    }
    const extra = note.cloneNode(true) as XEl;
    extra.removeAttribute('id');
    for (const el of kids(extra)) {
      if (!['pitch','duration','voice','type','dot','accidental','time-modification','staff'].includes(el.nodeName)) extra.removeChild(el);
    }
    const extraPitch = kid(extra, 'pitch')!;
    setText(extraPitch, 'octave', String(octave));
    extra.insertBefore(doc.createElement('chord'),extraPitch);
    m.insertBefore(extra,chord[chord.length-1].nextSibling);
  } else if (op === 'up' || op === 'down') {
    if (!pitch) return xml;
    let s = STEPS.indexOf(kidText(pitch, 'step') ?? 'C');
    let oct = kidNum(pitch, 'octave') ?? 4;
    s += op === 'up' ? 1 : -1;
    if (s > 6) { s = 0; oct++; }
    if (s < 0) { s = 6; oct--; }
    const step = STEPS[s];
    setText(pitch, 'step', step, pitch.firstChild as XEl | null);
    setText(pitch, 'octave', String(oct));
    // the new line or space takes the key signature's sharp or flat
    const alter = keyAlter(fifths, step);
    const al = kid(pitch, 'alter');
    if (alter) setText(pitch, 'alter', String(alter), kid(pitch, 'octave')); else if (al) pitch.removeChild(al);
    setAccidental(note, null);
    dropBrokenTies(note, was, around);
  } else if (op === 'flat' || op === 'natural' || op === 'sharp') {
    if (!pitch) return xml;
    const alter = op === 'flat' ? -1 : op === 'sharp' ? 1 : 0;
    const al = kid(pitch, 'alter');
    if (alter) setText(pitch, 'alter', String(alter), kid(pitch, 'octave')); else if (al) pitch.removeChild(al);
    const step = kidText(pitch, 'step') ?? 'C';
    // show the sign only when the key signature would not already give it
    setAccidental(note, alter === keyAlter(fifths, step) ? null : op);
    dropBrokenTies(note, was, around);
  } else {
    const type = kidText(note, 'type');
    const t = type ? TYPES.indexOf(type) : -1;
    const nt = t + (op === 'shorter' ? 1 : -1);
    if (t < 0 || nt < 0 || nt >= TYPES.length) return xml;
    for (const n of chordOf(list, index)) {
      setText(n, 'type', TYPES[nt]);
      const d = kidNum(n, 'duration');
      if (d !== null) setText(n, 'duration', String(op === 'shorter' ? Math.max(1, Math.round(d / 2)) : d * 2));
    }
  }
  return serializeXml(doc);
}
