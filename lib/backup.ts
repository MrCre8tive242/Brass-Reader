import { isInstrumentId } from './instruments';
import { listScores, saveScore, type SavedScore } from './library';
import { parseXml } from './musicxml';

/**
 * The whole song library in one file. The library lives on this device only: a backup is what survives a lost phone,
 * cleared browsing data, or moving to the home-screen app (which keeps its own storage on an iPhone).
 * Recordings are not included: they are large, and each one can be shared from its score.
 */
export const BACKUP_KIND = 'brass-reader-library';
export const MAX_BACKUP_BYTES = 60 * 1024 * 1024;

export function backupText(scores: SavedScore[], now = new Date()): string {
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, savedAt: now.toISOString(), scores });
}

export const backupName = (now = new Date()) => `brass-reader-backup-${now.toISOString().slice(0, 10)}.json`;

const xmlOk = (x: unknown): x is string => {
  if (typeof x !== 'string') return false;
  try { parseXml(x); return true; } catch { return false; }
};
const isPart = (p: unknown) => {
  const x = p as { id?: unknown; name?: unknown; instrument?: unknown; xml?: unknown } | null;
  return !!x && typeof x.id === 'string' && typeof x.name === 'string' && isInstrumentId(x.instrument as string) && xmlOk(x.xml);
};

/** A score from a file, or null if it could not be opened later (a damaged or foreign file must not break the library). */
function readScore(raw: unknown): SavedScore | null {
  const s = raw as SavedScore | null;
  if (!s || typeof s !== 'object') return null;
  if (typeof s.id !== 'string' || !/^[\w-]{1,64}$/.test(s.id) || typeof s.title !== 'string') return null;
  if (!isInstrumentId(s.sourceInstrument) || !xmlOk(s.sourceXml)) return null;
  if (s.parts !== undefined && !(Array.isArray(s.parts) && s.parts.length > 0 && s.parts.every(isPart))) return null;
  const out: SavedScore = { ...s, createdAt: Number.isFinite(s.createdAt) ? s.createdAt : Date.now() };
  if (!Array.isArray(s.setlists) || !s.setlists.every((x) => typeof x === 'string')) delete out.setlists;
  if (!Array.isArray(s.flags) || !s.flags.every((f) => typeof f?.bar === 'string' && typeof f?.text === 'string')) delete out.flags;
  return out;
}

export function readBackup(text: string): { scores: SavedScore[]; damaged: number } {
  let j: { kind?: string; scores?: unknown } | null = null;
  try { j = JSON.parse(text); } catch { /* said below */ }
  if (!j || j.kind !== BACKUP_KIND || !Array.isArray(j.scores)) throw new Error('That is not a Brass Reader backup file.');
  const scores = j.scores.map(readScore).filter((s): s is SavedScore => !!s);
  return { scores, damaged: j.scores.length - scores.length };
}

/** Add the songs of a backup to this device. A song that is already here is left as it is. */
export async function restoreBackup(text: string): Promise<{ added: number; kept: number; damaged: number }> {
  const { scores, damaged } = readBackup(text);
  const have = new Set((await listScores()).map((s) => s.id));
  let added = 0, kept = 0;
  for (const s of scores) {
    if (have.has(s.id)) { kept++; continue; }
    await saveScore(s);
    have.add(s.id);
    added++;
  }
  return { added, kept, damaged };
}
