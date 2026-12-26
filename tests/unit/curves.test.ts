import { describe, expect, it, vi } from 'vitest';
import { barNotes, editNote } from '@/lib/noteEdit';
import { runOmr } from '@/lib/omrCore';
import { notationToMusicXml, parseNotation, resolveCurves } from '@/lib/omrNotation';
import { replaceReviewedBar } from '@/lib/scanReview';
import { buildTimeline } from '@/lib/timeline';

const convert = (bars: string, key = '0') => notationToMusicXml(parseNotation(`title: T\nclef: treble\nkey: ${key}\ntime: 4/4\n${bars}`));
const count = (xml: string, re: RegExp) => (xml.match(re) ?? []).length;
const ties = (xml: string) => count(xml, /<tie type="start"/g);
const slurs = (xml: string) => count(xml, /<slur [^>]*type="start"/g);
/** What is actually heard: pitch and length in quarters. */
const heard = (xml: string) => buildTimeline(xml).events.map((e) => e.midi);

describe('ties and slurs', () => {
  it('keeps a slur as a slur: every note is still played', () => {
    const { xml, curves } = convert('1: (C5:q D5:q E5:q) F5:q');
    expect([ties(xml), slurs(xml)]).toEqual([0, 1]);
    expect(count(xml, /<slur [^>]*type="stop"/g)).toBe(1);
    expect(heard(xml)).toEqual([72, 74, 76, 77]);
    expect(curves).toEqual([]);
  });
  it('joins a tie into one long note, in a bar and over the barline', () => {
    const { xml } = convert('1: C5:h D5:q E5:q~\n2: E5:h C5:q~ C5:q');
    expect(ties(xml)).toBe(2);
    expect(heard(xml)).toEqual([72, 74, 76, 72]);
  });
  it('reads a "slur" over two neighbours on the same line as the tie it is', () => {
    const { xml } = convert('1: (C5:h C5:q) D5:q');
    expect([ties(xml), slurs(xml)]).toEqual([1, 0]);
    expect(heard(xml)).toEqual([72, 74]);
  });
  it('does not tie two equal notes with another note between them', () => {
    const { xml } = convert('1: (C5:q D5:q C5:q) r:q');
    expect([ties(xml), slurs(xml)]).toEqual([0, 1]);
    expect(heard(xml)).toEqual([72, 74, 72]);
  });
  it('turns a "tie" between two different notes into a slur and reports it', () => {
    const { xml, curves } = convert('1: C5:h~ D5:h');
    expect([ties(xml), slurs(xml)]).toEqual([0, 1]);
    expect(heard(xml)).toEqual([72, 74]);
    expect(curves).toHaveLength(1);
    expect(curves[0]).toMatchObject({ part: 0, label: '1' });
  });
  it('carries a slur over a barline and closes it', () => {
    const { xml, curves } = convert('1: C5:h (D5:q E5:q\n2: F5:q) G5:h.');
    expect(slurs(xml)).toBe(1);
    expect(count(xml, /<slur [^>]*type="stop"/g)).toBe(1);
    expect(curves).toEqual([]);
  });
  it('never leaves a slur open', () => {
    for (const bars of ['1: (C5:h D5:h', '1: C5:h) D5:h', '1: (C5:h) D5:h', '1: (C5:q (D5:q E5:q) F5:q)']) {
      const { xml } = convert(bars);
      expect(slurs(xml)).toBe(count(xml, /<slur [^>]*type="stop"/g));
      expect(heard(xml).length).toBeGreaterThan(1);
    }
  });
  it('leaves triplet brackets alone', () => {
    const score = parseNotation('clef: treble\nkey: 0\ntime: 4/4\n1: (C5:q D5:q) r:h');
    expect(resolveCurves(score.parts[0]).issues).toEqual([]);
  });
  it('asks the player to check a curve that joins two different notes', async () => {
    const reply = 'clef: treble\nkey: 0\ntime: 4/4\n1: C5:h~ D5:h\n2: C5:w\n3: D5:w';
    const r = await runOmr({ images: ['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/'] }, 'claude', {
      hasClaudeKey: true, hasAudiveris: false, callClaude: vi.fn(async () => reply), callAudiveris: vi.fn(),
    } as never);
    expect(JSON.stringify(r)).toMatch(/A curve joins/);
  });
});

describe('fixing a tie by hand', () => {
  const xml = convert('1: C5:h C5:q D5:q\n2: D5:h E5:h').xml;
  it('ties two equal notes, and takes the tie off again', () => {
    const tied = editNote(xml, 0, 1, 0, 'tie');
    expect(ties(tied)).toBe(1);
    expect(barNotes(tied, 0, 1)[0].tied).toBe(true);
    expect(heard(tied)).toEqual([72, 74, 74, 76]);
    expect(ties(editNote(tied, 0, 1, 0, 'tie'))).toBe(0);
  });
  it('ties over the barline', () => {
    expect(heard(editNote(xml, 0, 1, 2, 'tie'))).toEqual([72, 72, 74, 76]);
  });
  it('explains why two different notes cannot be tied', () => {
    expect(() => editNote(xml, 0, 1, 1, 'tie')).toThrow();
  });
  it('drops a tie when one of its notes is moved', () => {
    const tied = editNote(xml, 0, 1, 0, 'tie');
    const moved = editNote(tied, 0, 1, 1, 'up');
    expect(ties(moved)).toBe(0);
    expect(heard(moved)).toEqual([72, 74, 74, 74, 76]);
  });
});

describe('reading one bar again', () => {
  it('keeps a slur that crosses into the next bar', () => {
    const before = convert('1: C5:h (D5:q E5:q\n2: F5:q) G5:h.').xml;
    const after = replaceReviewedBar(before, 0, 1, convert('1: C5:h D5:q F5:q').xml);
    expect(slurs(after)).toBe(1);
    expect(count(after, /<slur [^>]*type="stop"/g)).toBe(1);
    expect(heard(after)).toEqual([72, 74, 77, 77, 79]);
  });
});
