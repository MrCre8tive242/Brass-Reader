import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: async (k: string) => db.get(k), set: async (k: string, v: unknown) => { db.set(k, v); },
  update: async (k: string, fn: (v: unknown) => unknown) => { db.set(k, fn(db.get(k))); },
  del: async (k: string) => { db.delete(k); }, keys: async () => [...db.keys()], getMany: async (ks: string[]) => ks.map((k) => db.get(k)),
}));
import { backupText, readBackup, restoreBackup } from '@/lib/backup';
import { listScores, saveScore, type SavedScore } from '@/lib/library';
import { notationToMusicXml, parseNotation } from '@/lib/omrNotation';

const xml = notationToMusicXml(parseNotation('time: 4/4\nclef: treble\n1: C5:w')).xml;
const song = (id: string, over: Partial<SavedScore> = {}): SavedScore => ({ id, title: `Song ${id}`, sourceXml: xml, sourceInstrument: 'trumpet', createdAt: 5, ...over } as SavedScore);
beforeEach(() => db.clear());

describe('library backup', () => {
  it('brings every song back on a new device, with its settings', async () => {
    const one = song('a', { favorite: true, setlists: ['Boxing Day'] });
    expect(await restoreBackup(backupText([one, song('b')]))).toEqual({ added: 2, kept: 0, damaged: 0 });
    expect((await listScores()).find((s) => s.id === 'a')).toEqual(one);
  });
  it('never overwrites a song that is already here', async () => {
    await saveScore(song('a', { title: 'Newer' }));
    expect(await restoreBackup(backupText([song('a'), song('b')]))).toEqual({ added: 1, kept: 1, damaged: 0 });
    expect((await listScores()).find((s) => s.id === 'a')?.title).toBe('Newer');
  });
  it('leaves out songs that could not be opened', () => {
    const bad = [song('x', { sourceXml: '<nope' }), song('../y'), song('z', { sourceInstrument: 'kazoo' as never }), song('p', { parts: [{ id: '1' }] as never }), null];
    expect(readBackup(backupText([song('ok'), ...(bad as SavedScore[])]))).toMatchObject({ damaged: 5, scores: [{ id: 'ok' }] });
  });
  it('refuses other files', () => {
    for (const t of ['', 'hello', '[]', '{"kind":"other","scores":[]}']) expect(() => readBackup(t)).toThrow(/not a Brass Reader backup/);
  });
});
