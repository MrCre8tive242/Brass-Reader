'use client';
import { useEffect, useRef, useState } from 'react';
import type { Player } from '@/lib/player';
import type { MicSession } from '@/lib/micSession';
import { MIN_CLARITY, micErrorMessage } from '@/lib/pitch';
import { NoteListener, VERDICT_TEXT, plainName, tuneTip, type TuneResult } from '@/lib/tuner';
import { AlertIcon, MicIcon } from './Icons';

interface Props {
  getPlayer: () => Player | null;
  session: MicSession;
  /** Semitones from written to sounding pitch (-2 on a Bb trumpet): the note is named as the player reads it. */
  writtenToConcert: number;
  /** "Bb Trumpet", "Trombone"…: the tip says which slide to move. */
  partName: string;
  /** Lowest note the part has (Hz), so a low brass note is heard properly. */
  lowestHz: number;
}

type Phase = 'idle' | 'waiting' | 'listening' | 'done';
const TICK_MS = 20;
const WAIT_S = 15; // no note at all for this long: give up and say so
const MAX_S = 12;

/** Tune one note: play and hold it, the app listens for about 3 seconds, stops, and says in tune / flat / sharp. */
export default function Tuner({ getPlayer, session, writtenToConcert, partName, lowestHz }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<TuneResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<((keep: boolean) => void) | null>(null);

  useEffect(() => () => stopRef.current?.(false), []);

  async function start() {
    const p = getPlayer();
    if (!p) return;
    setError(null); setMessage(null); setResult(null); setProgress(0);
    let m;
    try { m = await session.acquire(p.context); } catch (e) { setError(micErrorMessage(e)); return; }
    if (lowestHz > 0) m.setLowest(lowestHz);
    const listener = new NoteListener();
    const t0 = performance.now();
    setPhase('waiting');
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      clearInterval(id);
      session.release();
      stopRef.current = null;
      if (!keep) { setPhase('idle'); return; }
      const r = listener.result();
      if (r) { setResult(r); setPhase('done'); }
      else { setMessage('I didn’t hear a clear note. Play one long, steady note a little louder, or hold the phone closer.'); setPhase('idle'); }
    };
    stopRef.current = finish;
    const id = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const r = m.read(null);
      const state = listener.push(t, r && r.clarity >= MIN_CLARITY ? r.midi : null);
      setProgress(listener.progress);
      if (state === 'listening') setPhase('listening');
      if (state === 'done' || t > MAX_S || (state === 'waiting' && t > WAIT_S)) finish(true);
    }, TICK_MS);
  }

  const written = result ? plainName(result.midi - writtenToConcert) : '';
  const sounds = result && writtenToConcert !== 0 ? plainName(result.midi) : '';
  const pos = result ? 50 + Math.max(-50, Math.min(50, result.cents)) : 50;
  const tone = result ? (result.verdict === 'in' ? 'ok' : result.verdict.startsWith('little') ? 'warn' : 'bad') : '';

  return (
    <div className="tuner" data-testid="tuner">
      {error && <p className="error" role="alert"><AlertIcon size={18} /> {error}</p>}
      {(phase === 'idle' || phase === 'done') && (
        <button type="button" className="btn primary" onClick={start} data-testid="tune-start">
          <MicIcon size={20} /> {phase === 'done' ? 'Play again' : 'Play a note'}
        </button>
      )}
      {phase === 'waiting' && (
        <div className="tune-live" role="status" data-testid="tune-waiting">
          <p><strong>Play one note and hold it…</strong></p>
          <button type="button" className="btn sm ghost" onClick={() => stopRef.current?.(false)}>Cancel</button>
        </div>
      )}
      {phase === 'listening' && (
        <div className="tune-live" role="status" data-testid="tune-listening">
          <p><strong>Listening… keep holding</strong></p>
          <div className="meter"><div className="meter-bar" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        </div>
      )}
      {message && <p className="muted small" role="status" data-testid="tune-message">{message}</p>}
      {phase === 'done' && result && (
        <div className={`tune-result ${tone}`} data-testid="tune-result" role="status">
          <div className="tune-note" data-testid="tune-note">{written}{sounds && <small className="muted"> (sounds {sounds})</small>}</div>
          <div className="tune-verdict" data-testid="tune-verdict">{VERDICT_TEXT[result.verdict]}</div>
          <div className="tune-gauge" aria-hidden="true">
            <span className="tg-zone" />
            <span className="tg-dot" style={{ left: `${pos}%` }} />
          </div>
          <div className="tune-scale muted small" aria-hidden="true"><span>Flat</span><span>In tune</span><span>Sharp</span></div>
          <p className="tune-tip">{tuneTip(result.verdict, partName)}</p>
        </div>
      )}
    </div>
  );
}
