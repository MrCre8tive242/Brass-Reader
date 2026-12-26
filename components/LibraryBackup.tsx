'use client';
import { useState } from 'react';
import { backupName, backupText, MAX_BACKUP_BYTES, restoreBackup } from '@/lib/backup';
import type { SavedScore } from '@/lib/library';
import { shareOrDownload } from '@/lib/shareFile';

const songs = (n: number) => `${n} ${n === 1 ? 'song' : 'songs'}`;

export default function LibraryBackup({ scores, onRestored }: { scores: SavedScore[]; onRestored: () => void }) {
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setNote(null);
    const how = await shareOrDownload(backupText(scores), 'application/json', backupName());
    if (how !== 'cancelled') setNote({ text: `Backup of ${songs(scores.length)} ${how === 'shared' ? 'sent' : 'saved'}. Keep the file somewhere safe.` });
  }

  async function restore(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    setNote(null); setBusy(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('That file is too large to be a Brass Reader backup.');
      const r = await restoreBackup(await file.text());
      setNote({
        text: [`${songs(r.added)} added.`, r.kept ? `${songs(r.kept)} already here, left as ${r.kept === 1 ? 'it is' : 'they are'}.` : '', r.damaged ? `${songs(r.damaged)} could not be read.` : ''].filter(Boolean).join(' '),
      });
    } catch (e) {
      setNote({ text: (e as Error).message || 'Could not restore that file.', bad: true });
    } finally {
      setBusy(false);
      onRestored();
    }
  }

  return (
    <details className="more backup" data-testid="library-backup">
      <summary>Back up your music</summary>
      <p className="muted small">Your songs are kept on this device only. Save a backup file, then restore it on a new phone. Your recordings are not in the file.</p>
      <div className="row">
        <button type="button" className="btn" disabled={busy || scores.length === 0} onClick={save}>Save a backup</button>
        <label className="btn">
          {busy ? 'Restoring…' : 'Restore a backup'}
          <input className="sr-only" type="file" accept="application/json,.json" disabled={busy} data-testid="backup-input"
            onChange={(e) => { void restore(e.target.files); e.target.value = ''; }} />
        </label>
      </div>
      {note && <p className={note.bad ? 'error' : 'okline'} role={note.bad ? 'alert' : 'status'}>{note.text}</p>}
    </details>
  );
}
