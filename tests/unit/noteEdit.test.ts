import { describe, it, expect } from 'vitest';
import { barNotes, editNote } from '@/lib/noteEdit';
import { notationToMusicXml, parseNotation } from '@/lib/omrNotation';

// key of Bb (2 flats), 4/4: bar 1 = D5 quaver, F5 quaver, Bb4 crotchet, rest minim
const XML = notationToMusicXml(parseNotation('title: T\ntime: 4/4\nkey: 2b\nclef: treble\n1: D5:8 F5:8 Bb4:q r:h')).xml;

describe('fixing a scanned bar by hand', () => {
  it('lists the notes in words band players use', () => {
    expect(barNotes(XML, 0, 1).map((n) => `${n.name} ${n.length}`)).toEqual(['D quaver', 'F quaver', 'Bb crotchet', 'rest minim']);
  });
  it('moves a note up or down a line or space, taking the key signature', () => {
    const up = editNote(XML, 0, 1, 0, 'up'); // D -> E, and in Bb major that is Eb
    expect(barNotes(up, 0, 1)[0].name).toBe('Eb');
    const down = editNote(XML, 0, 1, 2, 'down'); // Bb4 -> A4
    expect(barNotes(down, 0, 1)[2].name).toBe('A');
    const wrap = editNote(editNote(XML, 0, 1, 2, 'up'), 0, 1, 2, 'up'); // Bb4 -> C5 -> D5
    expect(barNotes(wrap, 0, 1)[2].name).toBe('D');
    expect(wrap).toMatch(/<step>D<\/step>\s*<octave>5<\/octave>/);
  });
  it('makes a note flat, natural or sharp, with the sign shown only when it is needed', () => {
    const nat = editNote(XML, 0, 1, 2, 'natural'); // B natural in Bb major: needs a natural sign
    expect(barNotes(nat, 0, 1)[2].name).toBe('B');
    expect(nat).toContain('<accidental>natural</accidental>');
    const sharp = editNote(XML, 0, 1, 1, 'sharp');
    expect(barNotes(sharp, 0, 1)[1].name).toBe('F#');
    const flatAgain = editNote(nat, 0, 1, 2, 'flat'); // back to the key's Bb: no sign
    expect(barNotes(flatAgain, 0, 1)[2].name).toBe('Bb');
    expect(flatAgain).not.toContain('<accidental>');
  });
  it('turns a quaver into a semiquaver and back (the sound length follows)', () => {
    const short = editNote(XML, 0, 1, 0, 'shorter');
    expect(barNotes(short, 0, 1)[0].length).toBe('semiquaver');
    const dur = (x: string) => Number(/<note>[\s\S]*?<duration>(\d+)<\/duration>/.exec(x)![1]);
    expect(dur(short)).toBe(dur(XML) / 2);
    expect(barNotes(editNote(short, 0, 1, 0, 'longer'), 0, 1)[0].length).toBe('quaver');
  });
  it('leaves rests alone for pitch changes', () => {
    expect(editNote(XML, 0, 1, 3, 'up')).toBe(XML);
  });
});

import { buildTimeline } from '@/lib/timeline';
it('adds a simultaneous octave without advancing the beat or copying a tie', () => {
  const xml = notationToMusicXml(parseNotation('clef: bass\nkey: 3b\n1: A3:q G3:q F3:h')).xml;
  const both = editNote(xml,0,1,0,'lowerOctave');
  const tl = buildTimeline(both);
  expect(tl.totalQ).toBe(4);
  expect(tl.events.filter(e=>e.timeQ===0).map(e=>e.midi).sort()).toEqual([44,56]);
  expect(()=>editNote(both,0,1,0,'lowerOctave')).toThrow(/already/);
  expect(buildTimeline(editNote(xml,0,1,2,'upperOctave')).events.map(e=>e.midi)).toContain(65);
  const tied = notationToMusicXml(parseNotation('1: G4:h~ G4:h')).xml;
  expect(()=>editNote(tied,0,1,0,'lowerOctave')).toThrow(/tied/);
});
