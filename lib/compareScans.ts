import { kid, kids, kidNum, kidText, parseXml, partsOf, pitchToMidi } from './musicxml';
import type { OmrFlag } from './omrClient';
import { warningBar } from './scanReview';
import { readFlow } from './timeline';

function signature(xml: string) {
  const parts = partsOf(parseXml(xml));
  const { labels, flow } = readFlow(parts);
  const lines = parts.map(part => {
    let divisions = 1, key = 0, time = '', clef = '';
    return kids(part, 'measure').map(m => {
      const a = kid(m, 'attributes');
      if (a) {
        divisions = kidNum(a, 'divisions') || divisions;
        const k = kid(a, 'key'), t = kid(a, 'time'), c = kid(a, 'clef');
        if (k) key = kidNum(k, 'fifths') ?? key;
        if (t) time = kidText(t,'beats') + '/' + kidText(t,'beat-type');
        if (c) clef = String(c.textContent).replace(/\s/g,'');
      }
      const notes = kids(m, 'note').map(n => {
        const pitch = kid(n, 'pitch');
        return [pitch ? pitchToMidi(pitch) : null, (kidNum(n,'duration') ?? 0) / divisions,
          !!kid(n,'chord'), !!kid(n,'grace'), kids(n,'tie').map(t => t.getAttribute('type')).sort()];
      });
      return JSON.stringify([key,time,clef,notes]);
    });
  });
  return { labels, lines, flow };
}

/**
 * Bars where two separate scans read exactly the same music: the first reader's own doubt about them is settled,
 * unless the second one doubts the same bar. Failed checks (beats, unreadable parts) always stay.
 */
export function settleDoubts<T extends { flags?: OmrFlag[]; warnings: string[] }>(first: T, second: { flags?: OmrFlag[] }, diff: { flags: OmrFlag[]; comparable: boolean }): T {
  if (!diff.comparable) return first;
  const open = new Set([...diff.flags, ...(second.flags ?? [])].map((f) => f.bar));
  const settled = (f: OmrFlag) => !!f.doubt && !!f.bar && !open.has(f.bar);
  const bars = new Set((first.flags ?? []).filter(settled).map((f) => f.bar));
  return {
    ...first,
    flags: first.flags?.filter((f) => !settled(f)),
    warnings: first.warnings.filter((w) => !(w.includes(': the reader was not sure') && bars.has(warningBar(w) ?? ''))),
  };
}

// Compare written bars before expanding repeats. A missing bar shifts every later
// position, so report the count and first divergence instead of blaming the tail.
export function compareScans(first: string, second: string) {
  const a = signature(first), b = signature(second);
  const warnings: string[] = [];
  const flags: { bar: string; text: string }[] = [];
  if (a.lines.length !== b.lines.length) {
    warnings.push('The scans found different numbers of parts. Check the instrument and scan one part at a time.');
    return { warnings, flags, comparable: false };
  }
  const mismatch = a.labels.length !== b.labels.length || a.labels.some((label,i) => label !== b.labels[i]) || a.lines.some((l,i) => l.length !== b.lines[i].length);
  if (mismatch) warnings.push(`The two scans disagree on bar numbering or counts (${a.lines.map(l => l.length).join('/')} vs ${b.lines.map(l => l.length).join('/')}). Check for missing or extra bars before saving.`);
  for (let i = 0; i < a.labels.length; i++) {
    const bar = a.labels[i];
    const different = a.lines.some((line, part) => line[i] !== b.lines[part][i]);
    const flow = JSON.stringify(a.flow[i]) !== JSON.stringify(b.flow[i]);
    if (!different && !flow && !(mismatch && i === a.labels.length - 1)) continue;
    let text = mismatch ? 'Check the bar boundary and the following music.'
      : different ? 'The two scans disagree on the notes, rhythm or signatures.' : 'The scans disagree on repeats or endings.';
    if (!mismatch && different) {
      const part = a.lines.findIndex((line,p) => line[i] !== b.lines[p][i]);
      const left = JSON.parse(a.lines[part][i])[3] as unknown[][];
      const right = JSON.parse(b.lines[part][i])[3] as unknown[][];
      const chordCount = (notes: unknown[][]) => notes.filter(n => n[2]).length;
      if (chordCount(left) !== chordCount(right)) text = 'Check simultaneous notes. One reading has more notes on a shared beat.';
      else if (left.length !== right.length) text = `The scans found ${left.length} vs ${right.length} notes and rests. Check for a missing note or rest.`;
      else {
        const j = left.findIndex((n,k) => JSON.stringify(n) !== JSON.stringify(right[k]));
        if (j >= 0) {
          const change = left[j][0] !== right[j][0] ? 'pitch or rest' : left[j][1] !== right[j][1] ? 'duration' : JSON.stringify(left[j][4]) !== JSON.stringify(right[j][4]) ? 'tie' : 'grouping';
          text = change === 'tie'
            ? `Check the curve at symbol ${j+1}. One scan read a tie, the other did not. Two neighbouring notes on the same line or space: a tie. Anything else: a slur.`
            : `Check the ${change} at symbol ${j+1}. The two readings differ.`;
        } else text = 'Check the key, time signature or clef.';
      }
    }
    if (flow && different) text += ' Check repeats and endings too.';
    flags.push({ bar, text });
    warnings.push((bar === 'Pickup' ? 'Pickup bar' : 'Bar ' + bar) + ': ' + text);
    if (mismatch) break;
  }
  return { flags, warnings, comparable: !mismatch };
}
