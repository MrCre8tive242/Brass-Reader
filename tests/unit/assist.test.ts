import { describe, it, expect } from 'vitest';
import { checkReply, keyInterval, keyName, parseTonic, semitoneInterval, addKeyShift, isNoShift, ASSIST_SCHEMA } from '@/lib/assist';
import { transposeBy, intervalFifths } from '@/lib/transpose';
import { notationToMusicXml, parseNotation } from '@/lib/omrNotation';
import { summariseScore } from '@/lib/musicxml';

const BB = notationToMusicXml(parseNotation('title: T\ntime: 4/4\nkey: 2b\nclef: treble\n1: Bb4:q D5:q F5:h\n2: Bb4:w')).xml;
const firstPitches = (xml: string) => [...xml.matchAll(/<step>([A-G])<\/step>\s*(?:<alter>(-?\d)<\/alter>\s*)?<octave>(\d)<\/octave>/g)].slice(0, 3).map((m) => `${m[1]}${m[2] === '1' ? '#' : m[2] === '-1' ? 'b' : ''}${m[3]}`);

describe('assistant: key maths', () => {
  it('reads note names the way players say them', () => {
    expect(parseTonic('F sharp')?.pc).toBe(6);
    expect(parseTonic('Gb')?.pc).toBe(6);
    expect(parseTonic('B flat')?.pc).toBe(10);
    expect(parseTonic('f#')?.letter).toBe(3);
    expect(parseTonic('H')).toBeNull();
    expect(keyName(-2)).toBe('Bb major');
    expect(keyName(0, true)).toBe('A minor');
  });
  it('Bb major to F#: the shortest way, spelt as F# (6 sharps), not Gb', () => {
    const iv = keyInterval(-2, false, 'F#')!;
    expect(iv.chrom).toBe(-4);
    expect(-2 + intervalFifths(iv)).toBe(6);
    const out = transposeBy(BB, iv);
    expect(summariseScore(out).parts[0].fifths).toBe(6);
    expect(firstPitches(out)).toEqual(['F#4', 'A#4', 'C#5']);
  });
  it('Bb to Gb goes to 6 flats; C to F# up, C to Gb down', () => {
    const gb = keyInterval(-2, false, 'Gb')!;
    expect(-2 + intervalFifths(gb)).toBe(-6);
    expect(keyInterval(0, false, 'F#')!.chrom).toBe(6);
    expect(keyInterval(0, false, 'Gb')!.chrom).toBe(-6);
    expect(keyInterval(-2, false, 'Bb')).toEqual({ dia: 0, chrom: 0 });
  });
  it('octaves and semitones move every note and keep the key', () => {
    const up = transposeBy(BB, { dia: 7, chrom: 12 });
    expect(firstPitches(up)).toEqual(['Bb5', 'D6', 'F6']);
    expect(summariseScore(up).parts[0].fifths).toBe(-2);
    expect(semitoneInterval(2)).toEqual({ dia: 1, chrom: 2 });
    expect(semitoneInterval(-1)).toEqual({ dia: -1, chrom: -1 });
  });
  it('key changes add up per scope and can be reset', () => {
    const k = addKeyShift(addKeyShift(undefined, { dia: 7, chrom: 12 }, 'mine'), { dia: 1, chrom: 2 }, 'all');
    expect(k).toEqual({ all: { dia: 1, chrom: 2 }, mine: { dia: 7, chrom: 12 } });
    expect(isNoShift(undefined)).toBe(true);
    expect(isNoShift(k)).toBe(false);
  });
});

describe('assistant: checking the answer', () => {
  const a = (o: Record<string, unknown>) => ({ type: null, tonic: null, minor: null, semitones: null, octaves: null, from: null, to: null, scope: null, bpm: null, on: null, instrument: null, mode: null, ...o });
  it('keeps good actions and drops anything out of range, saying so', () => {
    const r = checkReply({ reply: 'Done.', actions: [
      a({ type: 'key', tonic: 'F#', scope: 'all' }),
      a({ type: 'loop', from: 3, to: 99 }),
      a({ type: 'octave', octaves: 1 }),
      a({ type: 'tempo', bpm: 1000 }),
      a({ type: 'view', mode: 'twobar' }),
      a({ type: 'delete_everything' }),
    ] }, 16);
    expect(r.actions).toEqual([
      { type: 'key', tonic: 'F#', minor: false, scope: 'all' },
      { type: 'octave', octaves: 1, from: null, to: null, scope: 'mine' },
      { type: 'view', mode: 'twobar' },
    ]);
    expect(r.reply).toMatch(/skipped/);
  });
  it('a question gets an answer and no action; rubbish gets a helpful line', () => {
    expect(checkReply({ reply: 'It is in Bb major.', actions: [] }, 8)).toEqual({ reply: 'It is in Bb major.', actions: [] });
    expect(checkReply(null, 8).reply).toMatch(/up an octave/);
  });
  it('the schema lists every field as required (structured output)', () => {
    const item = ASSIST_SCHEMA.properties.actions.items;
    expect([...item.required].sort()).toEqual(Object.keys(item.properties).sort());
  });
});
