'use client';
import { useState } from 'react';
import { PASSCODE_HEADER } from '@/lib/omrGuard';
import { getPasscode } from '@/lib/omrClient';
import type { AssistAction, AssistContext, AssistReply } from '@/lib/assist';
import { AlertIcon } from './Icons';

interface Props {
  context: AssistContext | null;
  /** Carry out the actions; returns false when nothing could be done. */
  onActions: (actions: AssistAction[]) => boolean;
  canUndo: boolean;
  onUndo: () => void;
}

const EXAMPLES = ['Take it up an octave', 'Change the key to F sharp', 'Loop bars 1 to 4 at 80', 'What key is this in?'];

/** "Ask": type what you want ("change the key to F sharp") and the app does it. */
export default function AssistBox({ context, onActions, canUndo, onUndo }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(q: string) {
    const t = q.trim();
    if (!t || !context || busy) return;
    setBusy(true); setError(null); setReply(null);
    try {
      const pass = getPasscode();
      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(pass ? { [PASSCODE_HEADER]: pass } : {}) },
        body: JSON.stringify({ text: t, context }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<AssistReply> & { error?: string };
      if (!res.ok) { setError(json.error || 'The assistant could not answer. Try again.'); return; }
      if (json.actions?.length) onActions(json.actions);
      setReply(json.reply || 'Done.');
      setText('');
    } catch {
      setError('The assistant could not be reached. Check the connection and try again.');
    } finally { setBusy(false); }
  }

  return (
    <div className="assist" data-testid="assist" data-written-key={context?.writtenKey ?? ""} data-bpm={context?.bpm ?? ""}>
      <form className="assist-row" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <input className="txt" type="text" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} disabled={!context}
          placeholder="Ask: “up an octave”, “change the key to F#”…" aria-label="Ask the assistant" />
        <button type="submit" className="btn primary sm" disabled={busy || !text.trim() || !context}>{busy ? 'Working…' : 'Ask'}</button>
      </form>
      {!reply && !error && !busy && (
        <div className="assist-examples" aria-label="Examples">
          {EXAMPLES.map((e) => <button key={e} type="button" className="btn sm ghost" onClick={() => void ask(e)} disabled={!context}>{e}</button>)}
        </div>
      )}
      {error && <p className="error" role="alert"><AlertIcon size={18} /> {error}</p>}
      {reply && (
        <p className="assist-reply" role="status" data-testid="assist-reply">
          {reply}{' '}
          {canUndo && <button type="button" className="btn sm ghost" onClick={() => { onUndo(); setReply('Undone.'); }} data-testid="assist-undo">Undo</button>}
        </p>
      )}
    </div>
  );
}
