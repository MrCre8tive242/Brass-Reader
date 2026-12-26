import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { HORN_GUIDE_IDS, hasHornGuide, hornCue, hornLine } from '@/lib/hornGuide';
import { HORN_PLACES } from '@/lib/hornArtData';
import { mergeCorrections, mergeStripReadings, parseNotation } from '@/lib/omrNotation';
import { callOmr, prepareFiles } from '@/lib/omrClient';
import { INSTRUMENT_IDS } from '@/lib/instruments';

it('follows the high voice, sustained notes, rests and backward seeks', () => {
  const at = hornLine([{ timeQ: 1, durQ: 3, midi: 68 }, { timeQ: 2, durQ: 1, midi: 72 }]);
  expect([0,1,2,3,4,2].map(at)).toEqual([null,68,72,68,null,72]);
  expect(hornCue('trumpet', 68)).toMatchObject({ name: 'B♭', valves:'1' });
  expect(hornCue('trumpet', 76)).toMatchObject({ name: 'F♯', valves:'2' });
  expect(hornCue('trumpet', 70).label).toBe('OPEN');
  expect(hornCue('trumpet', null).label).toBe('REST');
});

it('names the written note and its valves on mellophone, baritone and sousaphone', () => {
  // mellophone in F: written C5 sounds F4 (open), written A4 sounds D4 (1 + 2)
  expect(hornCue('mellophone', 65)).toMatchObject({ name: 'C', label: 'OPEN' });
  expect(hornCue('mellophone', 62)).toMatchObject({ name: 'A', label: '1 + 2' });
  // bass-clef baritone reads concert pitch: Bb3 open, C4 first valve, E3 second valve
  expect(hornCue('baritone', 58)).toMatchObject({ name: 'B♭', label: 'OPEN' });
  expect(hornCue('baritone', 60)).toMatchObject({ name: 'C', label: '1' });
  expect(hornCue('baritone', 52)).toMatchObject({ name: 'E', label: '2' });
  // sousaphone: Bb1 open, G2 1 + 2, E1 all three, and notes past the top are flagged
  expect(hornCue('sousaphone', 34)).toMatchObject({ name: 'B♭', label: 'OPEN' });
  expect(hornCue('sousaphone', 43)).toMatchObject({ name: 'G', label: '1 + 2' });
  expect(hornCue('sousaphone', 28)).toMatchObject({ name: 'E', label: '1 + 2 + 3' });
  expect(hornCue('sousaphone', 80).label).toBe('OUT OF RANGE');
});

it('offers the animated guide to brass and woodwinds', () => {
  expect(INSTRUMENT_IDS.filter(hasHornGuide)).toEqual([...HORN_GUIDE_IDS]);
  expect(hornCue('trombone',46).label).toBe('SLIDE 1');
  expect(hornCue('trombone',40).label).toBe('SLIDE 7');
  expect(hornCue('trombone',39).label).toBe('OUT OF RANGE');
  // every note in each instrument's comfortable range gets a fingering
  for (const id of HORN_GUIDE_IDS) {
    for (const m of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const label = hornCue(id, m + 48 + (id === 'sousaphone' ? -12 : id === 'baritone' ? -6 : 6)).label;
      expect(label, `${id} ${m}`).not.toBe('OUT OF RANGE');
    }
  }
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

it('maps concert pitches to written woodwind notes and the six primary keys', () => {
  for (const [id, d] of [['altoSax',53], ['tenorSax',48]] as const) {
    expect(hornCue(id, d)).toMatchObject({ name: 'D', keys: '123456', label: 'MAIN KEYS' });
    expect(hornCue(id, d + 12).keys).toBe('123456');
    expect(hornCue(id, d + 5).keys).toBe('123');
    expect(hornCue(id, d + 24).label).toBe('NOTE ONLY');
  }
  expect(hornCue('clarinet', 50).keys).toBe('123456');
  expect(hornCue('clarinet', 64).keys).toBe('1');
  expect(hornCue('clarinet', 65).keys).toBe('');
  expect(hornCue('clarinet', 69)).toMatchObject({ name: 'B', keys: '123456' });
  expect(hornCue('clarinet', null).label).toBe('REST');
});

it('reports missing octave notes, rhythm and pitch separately', () => {
  const a = xml('1: G3+G4:w\n2: C5:h D5:h\n3: D5:w');
  const b = xml('1: G4:w\n2: C5:q D5:h.\n3: E5:w');
  const { flags } = compareScans(a,b);
  expect(flags.map(f => f.bar)).toEqual(['1','2','3']);
  expect(flags[0].text).toContain('simultaneous');
  expect(flags[1].text).toContain('duration');
  expect(flags[2].text).toContain('pitch');
});

it('has a picture and the right places for every instrument', () => {
  for (const id of HORN_GUIDE_IDS) {
    const { marks, pressed, box } = HORN_PLACES[id];
    const wind = ['altoSax', 'tenorSax', 'clarinet'].includes(id);
    expect(existsSync(`public/horns/${id}.webp`), id).toBe(true);
    expect(marks.length, id).toBe(id === 'trombone' ? 7 : wind ? 6 : 3);
    for (let i = 0; i < marks.length; i++) {
      expect(marks[i][0], id).toBeGreaterThan(i ? marks[i - 1][0] : 0);
      expect(marks[i][0], id).toBeLessThan(1320);
    }
    if (wind) { expect(box, id).toBeUndefined(); continue; }
    expect(existsSync(`public/horns/${id}-${id === 'trombone' ? 'slide' : 'down'}.webp`), id).toBe(true);
    if (id === 'trombone') {
      // the slide still fits in the picture at seventh position
      expect(box![0] + box![2] + marks[6][0] - marks[0][0]).toBeLessThanOrEqual(1320);
      continue;
    }
    // each button goes down inside its own column of the second picture
    pressed!.forEach((p, i) => {
      expect(p[1], id).toBeGreaterThan(marks[i][1]);
      expect(marks[i][1], id).toBeGreaterThan(box![1]);
      expect(p[1], id).toBeLessThan(box![1] + box![3]);
      expect(Math.floor((marks[i][0] - box![0]) / (box![2] / 3)), id).toBe(i);
    });
  }
});
