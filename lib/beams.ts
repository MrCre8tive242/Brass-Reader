import { kid, kidNum, kidText, kids, parseXml, partsOf, serializeXml, type XEl } from './musicxml';

const EPS = 1e-4;
const SHORT = new Set(['eighth', '16th', '32nd', '64th']);

interface Timed { el: XEl; start: number; type: string; tuplet: boolean; short: boolean }

/** Lengths (in quarter notes) of the beam groups of a full bar, repeated if the bar is longer. */
function beatGroups(beats: number, beatType: number): number[] {
  if (beatType >= 8) {
    const unit = 4 / beatType;
    if (beats % 3 === 0) return [3 * unit]; // 3/8, 6/8, 9/8, 12/8
    if (beats === 5) return [3 * unit, 2 * unit];
    if (beats === 7) return [2 * unit, 2 * unit, 3 * unit];
  }
  return [1];
}

/** Index of the beam group that holds position `at`. */
function groupAt(groups: number[], at: number): number {
  let i = 0;
  for (let end = groups[0]; at > end - EPS; end += groups[i % groups.length]) i++;
  return i;
}

/** Notes of one voice in one bar, cut into the runs that share a beam. */
function beamRuns(notes: Timed[], beats: number, beatType: number): Timed[][] {
  const groups = beatGroups(beats, beatType);
  const runs: { beat: number; notes: Timed[] }[] = [];
  let open: { beat: number; notes: Timed[] } | null = null;
  for (const n of notes) {
    if (!n.short) { open = null; continue; }
    const beat = groupAt(groups, n.start);
    if (open && open.beat === beat) open.notes.push(n);
    else runs.push(open = { beat, notes: [n] });
  }
  if ((beats * 4) / beatType !== 4 || beatType > 4) return runs.map((r) => r.notes);
  // 4/4 and 2/2: a half bar of four plain quavers is one beam, as printed music does it
  const pair = (r?: { notes: Timed[] }) => r?.notes.length === 2 && r.notes.every((n) => n.type === 'eighth' && !n.tuplet && !kid(n.el, 'dot'));
  const out: Timed[][] = [];
  for (let i = 0; i < runs.length; i++) {
    const a = runs[i], b = runs[i + 1];
    if (a.beat % 2 === 0 && b?.beat === a.beat + 1 && pair(a) && pair(b)) { out.push([...a.notes, ...b.notes]); i++; }
    else out.push(a.notes);
  }
  return out;
}

/**
 * The score with its beams written in, for drawing. Readings carry no beams; a file that brings its own keeps them.
 * Only for the engraver: the saved score stays without beams, so an edited bar never holds stale ones.
 */
export function withBeams(xml: string): string {
  if (xml.includes('<beam')) return xml;
  const doc = parseXml(xml);
  for (const part of partsOf(doc)) {
    let divisions = 1, beats = 4, beatType = 4;
    for (const measure of kids(part, 'measure')) {
      const voices = new Map<string, Timed[]>();
      let at = 0, longest = 0;
      for (const el of kids(measure)) {
        if (el.nodeName === 'attributes') {
          divisions = kidNum(el, 'divisions') || divisions;
          const time = kid(el, 'time');
          if (time) { beats = kidNum(time, 'beats') || beats; beatType = kidNum(time, 'beat-type') || beatType; }
          continue;
        }
        const length = (kidNum(el, 'duration') ?? 0) / divisions;
        if (el.nodeName === 'backup') at -= length;
        else if (el.nodeName === 'forward') at += length;
        else if (el.nodeName === 'note' && !kid(el, 'chord') && !kid(el, 'grace')) {
          const voice = kidText(el, 'voice') ?? '1';
          const type = kidText(el, 'type') ?? '';
          const list = voices.get(voice) ?? [];
          list.push({ el, start: at, type, tuplet: !!kid(el, 'time-modification'), short: SHORT.has(type) && !kid(el, 'rest') });
          voices.set(voice, list);
          at += length;
        }
        longest = Math.max(longest, at);
      }
      // a pickup is the end of a bar: count its beats from there
      const offset = measure.getAttribute('implicit') === 'yes' ? Math.max(0, (beats * 4) / beatType - longest) : 0;
      for (const notes of voices.values()) {
        for (const n of notes) n.start += offset;
        for (const run of beamRuns(notes, beats, beatType)) {
          if (run.length < 2) continue;
          run.forEach((n, i) => {
            const beam = doc.createElement('beam');
            beam.setAttribute('number', '1');
            beam.textContent = i === 0 ? 'begin' : i === run.length - 1 ? 'end' : 'continue';
            n.el.insertBefore(beam, kid(n.el, 'notations') ?? kid(n.el, 'lyric'));
          });
        }
      }
    }
  }
  return serializeXml(doc);
}
