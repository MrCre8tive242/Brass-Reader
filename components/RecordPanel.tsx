'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Player } from '@/lib/player';
import type { MicSession } from '@/lib/micSession';
import type { Mic } from '@/lib/pitchMic';
import { micErrorMessage } from '@/lib/pitch';
import { storageErrorMessage } from '@/lib/storage';
import { MAX_TAKES, deleteTake, listTakes, saveTake, takeExtension, type Take } from '@/lib/takes';
import { capturePcm, loadWorklet, type PcmRecorder } from '@/lib/pcmRecorder';
import { encodeWav } from '@/lib/grooveAnalysis';
import { cleanTake, levelHint } from '@/lib/takeAudio';
import { newId } from '@/lib/library';
import { AlertIcon, MicIcon } from './Icons';

type Mode = 'you' | 'both' | 'original';
/** How a take is recorded: "just me" (no music, a click to keep time) or with the music (headphones required). */
type RecWith = 'me' | 'music';
const REC_KEY = 'br-rec-with';
function savedRecWith(): RecWith { try { return localStorage.getItem(REC_KEY) === 'music' ? 'music' : 'me'; } catch { return 'me'; } }

interface Props {
  scoreId: string;
  title: string;
  getPlayer: () => Player | null;
  session: MicSession;
  playing: boolean;
  /** Set the tempo shown in the transport (a take is replayed at the tempo it was made at). */
  onTempo: (bpm: number) => void;
  /** True while recording is armed or a take is being replayed (the drums may be set to stay out of those). */
  onBusy?: (busy: boolean) => void;
}

/** Longest take (a long chart played through once). */
const MAX_TAKE_S = 8 * 60;

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export default function RecordPanel({ scoreId, title, getPlayer, session, playing, onTempo, onBusy }: Props) {
  const [armed, setArmed] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [takes, setTakes] = useState<Take[]>([]);
  const [mode, setMode] = useState<Mode>('both');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [recWith, setRecWith] = useState<RecWith>('me');
  const [phones, setPhones] = useState(false);
  useEffect(() => { setRecWith(savedRecWith()); }, []);
  const chooseRecWith = (v: RecWith) => { setRecWith(v); try { localStorage.setItem(REC_KEY, v); } catch { /* private mode */ } };
  const recWithRef = useRef(recWith);
  recWithRef.current = recWith;
  const [level, setLevel] = useState(0);
  const srcNode = useRef<AudioBufferSourceNode | null>(null);
  const decoded = useRef(new Map<string, AudioBuffer>());
  const mic = useRef<Mic | null>(null);
  const armedRef = useRef(false);
  armedRef.current = armed;
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);

  useEffect(() => { onBusy?.(armed || playingId !== null); }, [armed, playingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => { listTakes(scoreId).then(setTakes).catch(() => setTakes([])); }, [scoreId]);
  useEffect(refresh, [refresh]);

  async function arm() {
    if (armed) { session.release(); mic.current = null; setArmed(false); return; }
    const p = getPlayer();
    if (!p) return;
    stopTake();
    setError(null); setHint(null);
    try {
      mic.current = await session.acquire(p.context);
      await loadWorklet(p.context).catch(() => {}); // ready now, so the take starts with the music
      setArmed(true);
    } catch (e) { setError(micErrorMessage(e)); }
  }
  useEffect(() => () => { if (armedRef.current) session.release(); stopAudio(); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  // record while the music plays: starts with Play (count-in included), stops at Pause or the end.
  // Raw samples, not the browser's compressed recorder (on iPhones it dropped out and sounded muffled).
  useEffect(() => {
    const m = mic.current, p = getPlayer();
    if (!armed || !playing || !m || !p) return;
    const ctx = p.context;
    const t0 = ctx.currentTime;
    const inputLag = Math.max(0, m.latencyS - m.windowS / 2);
    const meta = { startMeasure: p.measure, bpm: p.currentBpm, countIn: p.countIn };
    // "just me": the microphone must hear only the player, so the music and drums go quiet and a click keeps time
    const justMe = recWithRef.current === 'me';
    const hadClick = p.metronome;
    if (justMe) { p.setBackingSilent(true); p.metronome = true; }
    let rec: PcmRecorder | null = null, startedAt = t0, cancelled = false;
    let meter: ReturnType<typeof setInterval> | undefined;
    capturePcm(ctx, m.stream, { maxS: MAX_TAKE_S }).then((r) => {
      if (cancelled) { r.cancel(); return; }
      rec = r; startedAt = ctx.currentTime;
      setRecording(true);
      meter = setInterval(() => setLevel(r.level()), 100);
    }).catch((e) => setError(micErrorMessage(e)));
    return () => {
      cancelled = true;
      if (justMe) { p.setBackingSilent(false); p.metronome = hadClick; }
      if (meter) clearInterval(meter);
      setRecording(false); setLevel(0);
      const r = rec;
      rec = null;
      if (!r) return;
      // the take starts `startedAt - t0` after the music and hears it `inputLag` late: replay skips (or waits) the difference
      const offsetS = inputLag - (startedAt - t0);
      void r.stop().then(({ samples, rate }) => {
        const durationS = samples.length / rate;
        if (durationS < 0.4) return;
        setHint(levelHint(cleanTake(samples, rate)));
        const blob = new Blob([encodeWav(samples, rate) as Uint8Array<ArrayBuffer>], { type: 'audio/wav' });
        return saveTake({ id: newId(), scoreId, createdAt: Date.now(), mime: 'audio/wav', blob, durationS, offsetS, ...meta }).then(setTakes);
      }).catch((e) => { setError(storageErrorMessage(e, 'the take')); refresh(); });
    };
  }, [armed, playing, getPlayer, scoreId]); // eslint-disable-line react-hooks/exhaustive-deps

  function stopAudio() {
    if (srcNode.current) { srcNode.current.onended = null; try { srcNode.current.stop(); } catch { /* not started */ } srcNode.current = null; }
    audio.current?.pause();
    audio.current = null;
    if (audioUrl.current) { URL.revokeObjectURL(audioUrl.current); audioUrl.current = null; }
  }
  function stopTake() {
    stopAudio();
    if (playingId) getPlayer()?.pause();
    setPlayingId(null);
  }
  // the music ending (or Pause in the transport) ends a take played with the backing
  useEffect(() => { if (!playing && playingId && mode !== 'you') { stopAudio(); setPlayingId(null); } }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  async function playTake(t: Take) {
    if (playingId === t.id) { stopTake(); return; }
    stopTake();
    const p = getPlayer();
    setError(null);
    if (mode !== 'you' && p) {
      onTempo(t.bpm);
      p.setBpm(t.bpm);
      p.seek(t.startMeasure);
      const wasCount = p.countIn;
      p.countIn = t.countIn;
      await p.play();
      p.countIn = wasCount;
    }
    if (mode !== 'original') {
      // played through the same audio engine as the music: in step with it, and no fight between two players
      // (on iPhones an <audio> element next to the music could duck in and out)
      const ctx = p?.context;
      let buf: AudioBuffer | null = decoded.current.get(t.id) ?? null;
      if (ctx && !buf) {
        try { buf = await ctx.decodeAudioData(await t.blob.arrayBuffer()); decoded.current.set(t.id, buf); } catch { buf = null; }
      }
      if (ctx && buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        const off = mode === 'both' ? t.offsetS : 0;
        const now = ctx.currentTime;
        if (off >= 0) src.start(now, Math.min(off, buf.duration)); else src.start(now - off);
        src.onended = () => { srcNode.current = null; setPlayingId(null); };
        srcNode.current = src;
      } else {
        const url = URL.createObjectURL(t.blob);
        audioUrl.current = url;
        const a = new Audio(url);
        audio.current = a;
        try { a.currentTime = mode === 'both' ? Math.max(0, t.offsetS) : 0; } catch { /* not seekable yet */ }
        a.onended = () => { setPlayingId(null); if (mode === 'you') stopAudio(); };
        try { await a.play(); } catch { setError('The recording could not be played.'); stopTake(); return; }
      }
    }
    setPlayingId(t.id);
  }

  function download(t: Take, n: number) {
    const url = URL.createObjectURL(t.blob);
    const a = document.createElement('a');
    const base = (title || 'score').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'score';
    a.href = url; a.download = `${base}-take-${n}.${takeExtension(t.mime)}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function remove(t: Take) {
    if (playingId === t.id) stopTake();
    await deleteTake(scoreId, t.id);
    refresh();
  }

  return (
    <div className="recpanel">
      <fieldset className="modes" disabled={armed}>
        <legend className="muted small">Record</legend>
        <label className="chk"><input type="radio" name="recwith" checked={recWith === 'me'} onChange={() => chooseRecWith('me')} /> Just me + metronome</label>
        <label className="chk"><input type="radio" name="recwith" checked={recWith === 'music'} onChange={() => chooseRecWith('music')} /> Me + the music</label>
      </fieldset>
      {recWith === 'me'
        ? <p className="muted small tip" data-testid="rec-justme">Like a voice recorder: the music stays silent while you record and you hear only the metronome to keep time. You can still play the take back with the music afterwards.</p>
        : (
          <div className="warn" data-testid="rec-phones">
            <p><strong>Headphones required.</strong> Without them the microphone hears the music from the speaker and records it over you.</p>
            <label className="chk"><input type="checkbox" checked={phones} onChange={(e) => setPhones(e.target.checked)} disabled={armed} /> I’m wearing headphones</label>
          </div>
        )}
      <p className="muted small">Takes stay on this device (the newest {MAX_TAKES} are kept).</p>
      {error && <p className="error" role="alert"><AlertIcon size={18} /> {error}</p>}
      <div className="prow">
        <button type="button" className={`btn sm${armed ? ' on' : ''}`} onClick={arm} aria-pressed={armed} disabled={!armed && recWith === 'music' && !phones}>
          <MicIcon size={20} /> {armed ? 'Recording is on' : 'Record my next play-through'}
        </button>
        {recording && <span className="recdot" data-testid="rec-indicator" role="status">Recording…</span>}
      </div>
      {recording && (
        <div className="meter" aria-label="Microphone level" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)} data-testid="rec-level">
          <div className="meter-bar" style={{ width: `${Math.round(level * 100)}%`, background: level > 0.92 ? 'var(--danger)' : undefined }} />
        </div>
      )}
      {hint && <p className="muted small" role="status" data-testid="take-hint">{hint}</p>}
      {armed && !recording && <p className="muted small">{recWith === 'me' ? 'Press Play. You will hear the count-in and the metronome; recording stops at Pause.' : 'Press Play. Recording starts with the music (and the count-in) and stops at Pause.'}</p>}
      <fieldset className="modes">
        <legend className="muted small">Play a take</legend>
        {([['you', 'You alone'], ['both', 'You + backing'], ['original', 'Original only']] as [Mode, string][]).map(([v, l]) => (
          <label key={v} className="chk"><input type="radio" name="takemode" checked={mode === v} onChange={() => setMode(v)} /> {l}</label>
        ))}
      </fieldset>
      {takes.length === 0 ? <p className="muted small" data-testid="no-takes">No takes yet.</p> : (
        <ul className="takes">
          {takes.map((t, i) => {
            const n = takes.length - i;
            return (
              <li key={t.id} data-testid="take-row" className="take">
                <span className="takeinfo"><strong>Take {n}</strong> <span className="muted small">{fmtTime(t.durationS)} · from bar {t.startMeasure} · {t.bpm} BPM</span></span>
                <span className="takebtns">
                  <button type="button" className="btn sm" onClick={() => playTake(t)} aria-label={`${playingId === t.id ? 'Stop' : 'Play'} take ${n}`} disabled={armed}>{playingId === t.id ? 'Stop' : 'Play'}</button>
                  <button type="button" className="btn sm ghost" onClick={() => download(t, n)} aria-label={`Download take ${n}`}>Save</button>
                  <button type="button" className="btn sm ghost" onClick={() => remove(t)} aria-label={`Delete take ${n}`}>Delete</button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
