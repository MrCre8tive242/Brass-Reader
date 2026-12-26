import { describe, expect, it } from 'vitest';
import { withBeams } from '../../lib/beams';
import { compareScans, settleDoubts } from '../../lib/compareScans';
import { kid, kidText, kids, parseXml, partsOf } from '../../lib/musicxml';
import { notationToMusicXml, parseNotation } from '../../lib/omrNotation';

const xmlOf = (bars: string, time = '4/4') => notationToMusicXml(parseNotation(`clef: treble\nkey: 1b\ntime: ${time}\n${bars}`)).xml;
/** Notes per beam in every bar; "." is a note or rest without one. */
const beams = (bars: string, time?: string) => kids(partsOf(parseXml(withBeams(xmlOf(bars, time))))[0], 'measure').map((m) => {
  let n = 0;
  return kids(m, 'note').map((note) => {
    const b = kid(note, 'beam') && kidText(note, 'beam');
    if (!b) return n ? '!' : '.';
    n++;
    if (b !== 'end') return '';
    const size = n; n = 0;
    return String(size);
  }).join('');
}).join(' ');

describe('beams as printed music groups them', () => {
  it('bar 18 of Juicy Suzzi: 2, 3 and one beam over the last four quavers', () => {
    expect(beams('1: r:s C5:e C5:s~ C5:s C5:s C5:e C5:e C5:e C5:e A4:e')).toBe('.234');
  });
  it('four quavers join inside a half bar, never across the middle', () => {
    expect(beams('1: C5:e C5:e C5:e C5:e C5:e C5:e C5:e C5:e')).toBe('44');
    expect(beams('1: C5:q C5:e C5:e C5:e C5:e C5:q')).toBe('.22.');
    expect(beams('1: C5:e C5:e C5:s C5:s C5:e C5:h')).toBe('23.');
  });
  it('other time signatures, rests, triplets and a pickup', () => {
    expect(beams('1: C5:e C5:e C5:e C5:e C5:e C5:e', '6/8')).toBe('33');
    expect(beams('1: C5:e C5:e C5:e C5:e C5:e C5:e', '3/4')).toBe('222');
    expect(beams('1: r:e C5:e C5:e C5:e C5:h')).toBe('..2.');
    expect(beams('1: C5:e/3 C5:e/3 C5:e/3 C5:e/3 C5:e/3 C5:e/3 C5:h')).toBe('33.');
    expect(beams('0: C5:e C5:e C5:e\n1: C5:w')).toBe('.2 .');
  });
  it('a file with its own beams is left alone', () => {
    const own = withBeams(xmlOf('1: C5:e C5:e C5:q C5:h'));
    expect(withBeams(own)).toBe(own);
  });
});

describe('two scans that agree settle a doubt', () => {
  const a = xmlOf('1: C5:w\n2: D5:w'), b = xmlOf('1: C5:w\n2: E5:w');
  const first = { flags: [{ bar: '2', text: 'hard to see', doubt: true as const }, { bar: '1', text: 'unreadable' }], warnings: ['Bar 2: the reader was not sure (hard to see).', 'Bar 1 may be incomplete (part of it could not be read).'] };
  it('drops only the doubt, only when the bar is the same', () => {
    expect(settleDoubts(first, {}, compareScans(a, a))).toEqual({ flags: [first.flags[1]], warnings: [first.warnings[1]] });
    expect(settleDoubts(first, {}, compareScans(a, b))).toEqual(first);
    expect(settleDoubts(first, { flags: [first.flags[0]] }, compareScans(a, a))).toEqual(first);
    expect(settleDoubts(first, {}, compareScans(a, xmlOf('1: C5:w')))).toEqual(first);
  });
});
