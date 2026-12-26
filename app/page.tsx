'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getScore, updateScore, deleteScore, listScores, type SavedScore } from '@/lib/library';
import { lastPracticedId, practiceBar, PRACTICE_SAMPLE_ID } from '@/lib/practiceProgress';
import { INSTRUMENTS, isInstrumentId } from '@/lib/instruments';
import Uploader from '@/components/Uploader';
import LibraryBackup from '@/components/LibraryBackup';
import Appearance from '@/components/Appearance';
import { BrandMark, ChevronIcon, MusicIcon, LibraryIcon, PlayIcon, TrashIcon } from '@/components/Icons';

function when(ts: number): string {
  const d = new Date(ts);
  const days = Math.floor((Date.now() - ts) / 86_400_000);
  if (days < 1 && new Date().getDate() === d.getDate()) return 'today';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Home() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [list, setList] = useState('');
  const [lastSettings, setLastSettings] = useState({ target: '', bpm: '' });
  const [scores, setScores] = useState<SavedScore[] | null>(null);
  const [organizeError,setOrganizeError] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [addTo, setAddTo] = useState<string | undefined>(undefined);
  const [lastPlayed, setLastPlayed] = useState<string | null>(null);
  useEffect(() => { try { setAddTo(new URLSearchParams(window.location.search).get('addTo') ?? undefined); } catch { /* ignore */ } }, []);
  const refresh = () => listScores().then((s) => { setScores(s); setLastPlayed(lastPracticedId()); setFailed(false); }).catch(() => { setScores([]); setFailed(true); });
  useEffect(() => { refresh(); }, []);
  const resume = scores?.find((s) => s.id === lastPlayed);
  useEffect(() => {
    if (!lastPlayed) return;
    try {
      setLastSettings({target: localStorage.getItem('target:'+lastPlayed) || '', bpm: localStorage.getItem('bpm:'+lastPlayed) || ''});
    } catch { /* keep the score defaults */ }
  }, [lastPlayed]);
  const lists = [...new Set(scores?.flatMap(s => s.setlists ?? []) ?? [])].sort();
  const visible = scores?.filter(s =>
    (!filter || (filter === '*' ? s.favorite : s.setlists?.includes(filter))) &&
    [s.title, INSTRUMENTS[s.sourceInstrument]?.name, ...(s.setlists ?? [])].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  async function patch(s: SavedScore, changes: Partial<SavedScore>) {
    await updateScore(s.id, changes);
    const saved = await getScore(s.id).catch(() => undefined);
    if (!saved || Object.keys(changes).some(k => JSON.stringify(saved[k as keyof SavedScore]) !== JSON.stringify(changes[k as keyof SavedScore]))) {
      setOrganizeError(true); return;
    }
    setOrganizeError(false);
    setScores(old => old?.map(x => x.id === s.id ? saved : x) ?? null);
  }
  function toggleList(s: SavedScore, name: string) {
    const current = s.setlists ?? [];
    const next = current.includes(name) ? current.filter(n=>n!==name) : [...current,name];
    void patch(s, { setlists: next });
    setList('');
    if (filter === name && !next.includes(name)) setFilter('');
  }

  return (
    <main className="page home">
      <header className="library-header">
        <div className="brand-lockup"><BrandMark size={38} /><h1 className="brand">Brass Reader</h1></div>
        <a className="library-shortcut" href="#your-music"><LibraryIcon size={18} /> Your music</a>
      </header>

      {!addTo && !resume && (
        <section className="sample-cover" aria-labelledby="sample-title">
          <div className="cover-copy">
            <p className="cover-meta">Trumpet <span>·</span> 8 bars <span>·</span> 76 BPM</p>
            <h2 id="sample-title">Bay Street<br /><em>Warm-Up</em></h2>
            <p className="cover-description">Play along with fingerings and a Junkanoo drum groove.</p>
            <Link href={`/score/${PRACTICE_SAMPLE_ID}`} className="btn cover-play"><PlayIcon size={16} /> Try a sample</Link>
          </div>
        </section>
      )}

      {!addTo && resume && (
        <Link href={`/score/${resume.id}?resume=1`} className="continue-practice">
          <span className="resume-kicker">Continue practice</span>
          <strong>{resume.title}</strong>
          <span>{INSTRUMENTS[isInstrumentId(lastSettings.target) ? lastSettings.target : resume.sourceInstrument]?.name}
            {lastSettings.bpm && ' · ' + lastSettings.bpm + ' BPM'}</span>
          <span className="btn"><PlayIcon size={17} /> Resume at {practiceBar(resume.id)}</span>
        </Link>
      )}

      {resume && !addTo && <div className="library-links">
        <a href="#add-music">+ Add music</a>
        <Link href={`/score/${PRACTICE_SAMPLE_ID}`}>Try a sample</Link>
      </div>}
      <div className={scores?.length && !addTo ? 'home-grid has-music' : 'home-grid'}>
        <section className="home-card import-card" id="add-music" aria-labelledby="add-title">
          <h2 className="sec" id="add-title">Add music</h2>
          <p className="section-intro">Scan a sheet or import a file to practice on brass or woodwinds.</p>
          <Uploader addTo={addTo} />
        </section>

        <section className="home-card collection-card" id="your-music" aria-labelledby="collection-title">
          <h2 className="sec" id="collection-title">Your music</h2>
          <p className="section-intro">Scores saved on this device.</p>
          {scores === null && <p className="muted loading-line"><span className="spinner" aria-hidden /> Loading your music…</p>}
          {organizeError && <p className="error" role="alert">Could not save this change. Check device storage and try again.</p>}
          {failed && <p className="error" role="alert">This browser is not letting the app save music (private browsing can do that). You can still scan and play, but scores will not be kept.</p>}
          {scores?.length === 0 && !failed && (
            <div className="empty" data-testid="empty-library">
              <span className="empty-icon"><MusicIcon size={26} /></span>
              <strong>No scores yet.</strong>
              <p className="muted small">Your first score will appear here after you open it.</p>
            </div>
          )}
          {!!scores?.length && <>
            <input className="sel library-search" type="search" aria-label="Search music" placeholder="Search titles, instruments, setlists" value={query} onChange={e=>setQuery(e.target.value)}/>
            <div className="list-filters" aria-label="Filter music">
              {['','*',...lists].map(name => <button type="button" key={name} aria-pressed={filter===name} onClick={()=>setFilter(name)}>
                {name === '*' ? '★ Favorites' : name || 'All'}
              </button>)}
            </div>
            {!visible?.length && <p className="muted small">No matching scores. <button className="linkbtn" onClick={()=>{setFilter('');setQuery('');}}>Show all</button></p>}
          </>}
          <ul className="library">
            {visible?.map((s) => (
              <li key={s.id}>
                <Link href={`/score/${s.id}`} className="libitem">
                  <span className="score-icon"><MusicIcon size={20} /></span>
                  <span className="libtext">
                    <strong>{s.title}</strong>
                    <span className="muted small">{INSTRUMENTS[s.sourceInstrument]?.name ?? 'Score'} · {s.origin === 'musicxml' ? 'file' : 'scan'} · {when(s.createdAt)}</span>
                  </span>
                  <ChevronIcon size={20} className="chev" />
                </Link>
                <button type="button" className="iconbtn favorite" aria-label={`Favorite ${s.title}`} aria-pressed={!!s.favorite} onClick={()=>void patch(s,{favorite: !s.favorite})}>{s.favorite?'★':'☆'}</button>
                <button type="button" className="iconbtn manage" aria-label={`Organize ${s.title}`} aria-expanded={editing===s.id} onClick={()=>{setList('');setConfirm(null);setEditing(editing===s.id ? null : s.id);}}>•••</button>
                {editing===s.id && <div className="organize">
                  <strong>Setlists</strong>
                  <div className="list-filters">{lists.map(name=><button type="button" key={name} aria-pressed={s.setlists?.includes(name) ?? false} onClick={()=>toggleList(s,name)}>{name}</button>)}</div>
                  <form onSubmit={e=>{e.preventDefault();const name=list.trim();if(name && name!=='*' && !s.setlists?.includes(name)) toggleList(s,name);}}>
                    <input className="sel" placeholder="New setlist" aria-label="New setlist" maxLength={48} value={list} onChange={e=>setList(e.target.value)}/>
                    <button className="btn" disabled={!list.trim() || list.trim()==='*' || lists.includes(list.trim())}>Create &amp; add</button>
                  </form>
                {confirm === s.id ? (
                  <span className="confirm" role="group" aria-label={`Delete ${s.title}?`}>
                    <button type="button" className="btn danger" onClick={async () => { await deleteScore(s.id); setConfirm(null); setFilter(''); refresh(); }}>Delete</button>
                    <button type="button" className="btn ghost" onClick={() => setConfirm(null)}>Keep</button>
                  </span>
                ) : (
                  <button type="button" className="btn ghost" aria-label={`Delete ${s.title}`} onClick={() => setConfirm(s.id)}><TrashIcon size={18} /> Delete score</button>
                )}
                </div>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {scores && !addTo && <LibraryBackup scores={scores} onRestored={refresh} />}
      <Appearance control />
    </main>
  );
}
