import { describe, it, expect } from 'vitest';
import { NoteListener, verdictOf, tuneTip, plainName } from '@/lib/tuner';
import { cleanTake, levelHint } from '@/lib/takeAudio';

/** Feed a listener readings every 20 ms: `fn(t)` gives the pitch (or null) at time t. */
function run(fn: (t: number) => number | null, seconds = 6) {
  const l = new NoteListener();
  for (let t = 0; t <= seconds; t += 0.02) if (l.push(t, fn(t)) === 'done') break;
  return l;
}

describe('tune a note', () => {
  it('waits for a note, listens about 3 seconds of it, then stops by itself', () => {
    const l = new NoteListener();
    for (let t = 0; t < 1; t += 0.02) expect(l.push(t, null)).toBe('waiting');
    let doneAt = -1;
    for (let t = 1; t < 8; t += 0.02) { if (l.push(t, 70) === 'done') { doneAt = t; break; } }
    expect(doneAt).toBeGreaterThan(4); // 1 s of silence + attack + 3 s held
    expect(doneAt).toBeLessThan(4.5);
    expect(l.result()).toEqual({ midi: 70, cents: 0, verdict: 'in' });
  });

  it('says flat or sharp, and how much', () => {
    expect(run(() => 70 - 0.18).result()).toMatchObject({ midi: 70, cents: -18, verdict: 'littleFlat' });
    expect(run(() => 70 + 0.4).result()).toMatchObject({ midi: 70, cents: 40, verdict: 'sharp' });
    expect(run(() => 69.62).result()).toMatchObject({ midi: 70, cents: -38, verdict: 'flat' });
  });

  it('ignores the attack and short slips to another note or octave', () => {
    const l = run((t) => (t < 0.1 ? 74 : Math.floor(t * 50) % 25 === 0 ? 82 : 70.05));
    expect(l.result()).toMatchObject({ midi: 70, cents: 5, verdict: 'in' });
  });

  it('a player who stops early still gets a verdict; a cough does not', () => {
    const early = run((t) => (t < 1.6 ? 70.3 : null));
    expect(early.state).toBe('done');
    expect(early.result()).toMatchObject({ verdict: 'sharp' });
    const cough = run((t) => (t < 0.15 ? 70 : null), 3);
    expect(cough.state).not.toBe('done');
    expect(cough.result()).toBeNull();
  });

  it('verdict bands, names and tips in plain words', () => {
    expect([0, 10, -10, 11, -25, 26, -40].map(verdictOf)).toEqual(['in', 'in', 'in', 'littleSharp', 'littleFlat', 'sharp', 'flat']);
    expect(plainName(70)).toBe('Bb');
    expect(plainName(72)).toBe('C');
    expect(tuneTip('flat', 'Bb Trumpet')).toMatch(/push the main tuning slide in/i);
    expect(tuneTip('littleSharp', 'Trombone')).toMatch(/pull the tuning slide out just a little/i);
    expect(tuneTip('in', 'Baritone')).toMatch(/nice/i);
  });
});

describe('cleaning a take', () => {
  const RATE = 48000;
  const tone = (amp: number, dc = 0) => Float32Array.from({ length: RATE }, (_, i) => dc + amp * Math.sin((2 * Math.PI * 466 * i) / RATE));
  it('brings a quiet take up to a clear level with one steady gain (nothing pumps)', () => {
    const y = tone(0.15);
    const l = cleanTake(y, RATE);
    expect(l.gain).toBeCloseTo(0.89 / 0.15, 0);
    const peak = (a: Float32Array, from: number, to: number) => { let m = 0; for (let i = from; i < to; i++) m = Math.max(m, Math.abs(a[i])); return m; };
    expect(peak(y, RATE / 2, RATE)).toBeGreaterThan(0.85);
    expect(Math.abs(peak(y, RATE / 4, RATE / 2) - peak(y, RATE / 2, RATE))).toBeLessThan(0.02);
    expect(levelHint(l)).toBeNull();
  });
  it('takes away a DC drift, and does not blow up a near-silent take', () => {
    const y = tone(0.2, 0.3);
    cleanTake(y, RATE);
    let mean = 0; for (let i = RATE / 2; i < RATE; i++) mean += y[i]; mean /= RATE / 2;
    expect(Math.abs(mean)).toBeLessThan(0.02);
    const hush = tone(0.005);
    const l = cleanTake(hush, RATE);
    expect(l.gain).toBe(6);
    expect(levelHint(l)).toMatch(/very quiet/);
  });
  it('warns when the microphone was overloaded', () => {
    const y = tone(1.4).map((v) => Math.max(-1, Math.min(1, v)));
    expect(levelHint(cleanTake(y, RATE))).toMatch(/too loud/);
  });
});
