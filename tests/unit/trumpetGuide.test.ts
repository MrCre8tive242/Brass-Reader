import { expect, it } from 'vitest';
import { trumpetCue, trumpetLine } from '@/lib/trumpetGuide';
import { mergeCorrections, mergeStripReadings, parseNotation } from '@/lib/omrNotation';
import { callOmr, prepareFiles } from '@/lib/omrClient';

it('follows the high voice, sustained notes, rests and backward seeks', () => {
  const at = trumpetLine([{ timeQ: 1, durQ: 3, midi: 68 }, { timeQ: 2, durQ: 1, midi: 72 }]);
  expect([0,1,2,3,4,2].map(at)).toEqual([null,68,72,68,null,72]);
  expect(trumpetCue(68)).toMatchObject({ name: 'B♭', valves:'1' });
  expect(trumpetCue(76)).toMatchObject({ name: 'F♯', valves:'2' });
  expect(trumpetCue(70).label).toBe('OPEN');
  expect(trumpetCue(null).label).toBe('REST');
});

it('joins printed and local numbering and moves the warning with the correct note', () => {
  const s = parseNotation(mergeStripReadings(['1: C5:w\n2: D5:w','3: F5:w\n4: E5:w\n? 4: blurry'])!);
  expect(s.parts[0].bars.map(b => b.label)).toEqual(['1','2','3','4']);
  expect(s.notes[0].bar).toBe('4');
  expect(mergeStripReadings(['1: C5:w','1: F5:w\n3: G5:w'])).toBeNull();
});

it('keeps repeat and ending symbols when correcting rhythm', () => {
  const s = parseNotation('1: |: C5:q\n2: [1 D5:q :|');
  mergeCorrections(s,'1: C5:w\n2: D5:w');
  expect(s.parts[0].bars[0].repeatStart).toBe(true);
  expect(s.parts[0].bars[1]).toMatchObject({ repeatEnd:true, endingStart:[1] });
});

it('never silently drops a seventh page or returns empty success', async () => {
  const files = Array.from({length:7}, () => new File(['x'],'photo.png',{type:'image/png'}));
  await expect(prepareFiles(files)).rejects.toMatchObject({code:'too_large'});
  await expect(callOmr({images:[]},'auto', async () => new Response('{}'))).rejects.toMatchObject({code:'reader_failed'});
});

import { compareScans } from '@/lib/compareScans';
import { notationToMusicXml } from '@/lib/omrNotation';
const xml = (notes: string) => notationToMusicXml(parseNotation('time: 4/4\n' + notes)).xml;

it('flags equal-length pitch and rhythm differences even in complete 4/4 bars', () => {
  const first = xml('1: D5:w\n2: F5:q E5:q C5:h\n3: R');
  const other = xml('1: E5:w\n2: F5:e E5:q. C5:h\n3: R');
  expect(compareScans(first, other).flags.map(f => f.bar)).toEqual(['1','2']);
  expect(compareScans(first, first).flags).toHaveLength(0);
});

it('reports missing bars without blaming every shifted bar', () => {
  const diff = compareScans(xml('1: D5:w\n2: R\n3: G4:w'),xml('1: D5:w\n2: G4:w'));
  expect(diff.flags.map(f => f.bar)).toEqual(['2']);
  expect(diff.warnings[0]).toContain('3 vs 2');
});
