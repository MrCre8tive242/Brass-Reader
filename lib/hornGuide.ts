import { HORN_PLACES } from './hornArtData';
import { fingeringFor } from './fingering';
import { INSTRUMENTS, isWoodwind, type InstrumentId } from './instruments';
import { noteName } from './range';
import type { TimelineEvent } from './timeline';

type Note = Pick<TimelineEvent, 'timeQ' | 'durQ' | 'midi'>;

/** Instrument artwork available both during playback and in video export. */
export const HORN_GUIDE_IDS = ['trumpet', 'mellophone', 'baritone', 'trombone', 'sousaphone', 'altoSax', 'tenorSax', 'clarinet'] as const;
export type HornGuideId = typeof HORN_GUIDE_IDS[number];
export function hasHornGuide(id: InstrumentId): id is HornGuideId {
  return (HORN_GUIDE_IDS as readonly string[]).includes(id);
}
type Wind = 'altoSax' | 'tenorSax' | 'clarinet';
/** Short name for tabs, buttons and labels ("Trumpet", "Baritone"). */
export function hornWord(id: HornGuideId) {
  if (id === 'altoSax') return 'Alto sax';
  if (id === 'tenorSax') return 'Tenor sax';
  return id[0].toUpperCase() + id.slice(1);
}

// Build the upper voice once. A sustained lower note can return when a higher one ends.
export function hornLine(notes: Note[]) {
  const edges = new Map<number, { on: number[]; off: number[] }>();
  function edge(q: number) {
    if (!edges.has(q)) edges.set(q, { on: [], off: [] });
    return edges.get(q)!;
  }
  for (const n of notes) {
    if (!(n.durQ > 0)) continue;
    edge(n.timeQ).on.push(n.midi);
    edge(n.timeQ + n.durQ).off.push(n.midi);
  }
  const held = new Map<number, number>();
  const times = [...edges.keys()].sort((a, b) => a - b);
  const pitches = times.map(q => {
    const { on, off } = edges.get(q)!;
    for (const m of off) {
      const left = (held.get(m) ?? 1) - 1;
      if (left) held.set(m, left); else held.delete(m);
    }
    for (const m of on) held.set(m, (held.get(m) ?? 0) + 1);
    return held.size ? Math.max(...held.keys()) : null;
  });
  return (q: number) => {
    let lo = 0, hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (times[mid] <= q + 1e-8) lo = mid + 1; else hi = mid;
    }
    return pitches[lo - 1] ?? null;
  };
}

/** The note as the player reads it (written pitch) and the valves for it. */
export function hornCue(id: HornGuideId, midi: number | null) {
  if (midi === null) return { name: 'Rest', valves: '', label: 'REST' };
  const name = noteName(midi - INSTRUMENTS[id].writtenToConcert).replace(/-?\d+$/, '').replace('#','♯').replace('b','♭');
  if (isWind(id)) {
    const written = midi - INSTRUMENTS[id].writtenToConcert;
    const keys = mainKeys(id, written);
    return { name, valves: '', label: keys === undefined ? 'NOTE ONLY' : 'MAIN KEYS', keys };
  }
  if (id === 'trombone') {
    const slide = fingeringFor(id, midi)?.primary;
    return { name, valves: '', slide, label: slide ? 'SLIDE ' + slide : 'OUT OF RANGE' };
  }
  const valves = fingeringFor(id, midi)?.primary ?? '';
  return { name, valves, label: !valves ? 'OUT OF RANGE' : valves === '0' ? 'OPEN' : valves.replaceAll('-', ' + ') };
}


export function isWind(id: HornGuideId): id is Wind {
  return isWoodwind(id);
}

// Left-hand index to ring finger = 1–3, right hand = 4–6. Only the six
// primary touches are illustrated, never a substitute for a full key chart.
export function mainKeys(id: Wind, written: number): string | undefined {
  if (id === 'clarinet') {
    // Boehm clarinet overblows at the twelfth.
    const low = written >= 71 ? written - 19 : written;
    if (low >= 52 && low <= 56) return '123456';
    if (low >= 57 && low <= 70) return ['12345','1235','1234','123','123','12','12','1','','1','','','',''][low-57];
    return undefined;
  }
  if (written >= 58 && written <= 61) return '123456';
  if (written < 62 || written > 85) return undefined;
  return ['123456','123456','12345','1234','1235','123','123','12','1','1','2',''][(written-62)%12];
}

/** The instrument, and the part that moves: its finger buttons pressed down, or the trombone's slide. */
export interface HornArt { horn: HTMLImageElement; moving?: HTMLImageElement; sheet?: HTMLCanvasElement; held?: string }

async function load(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// Pictures of our own 3D models: see art/render.py and art/export.py.
export async function hornArt(id: HornGuideId): Promise<HornArt> {
  const part = isWind(id) ? '' : id === 'trombone' ? 'slide' : 'down';
  const [horn, moving] = await Promise.all([load(`/horns/${id}.webp`), part ? load(`/horns/${id}-${part}.webp`) : undefined]);
  return { horn, moving };
}

function paintKeys(ctx: CanvasRenderingContext2D, id: Wind, keys: string) {
  const { marks } = HORN_PLACES[id];
  ctx.font = 'bold 40px sans-serif';
  for (let i=0; i<6; i++) {
    const held = keys.includes(String(i+1));
    const x = 332 + i*111 + (i>=3 ? 93 : 0);
    ctx.fillStyle=held?'#55ead4':'#182e44';
    ctx.strokeStyle=held?'#55ead4':'#99b4cb';
    ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(x,520,37,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle=held?'#0b1c2a':'#eef7ff';
    ctx.fillText(String(i%3+1),x,523);
    if (held) {
      ctx.fillStyle='#55ead4'; ctx.strokeStyle='#102337';
      ctx.beginPath(); ctx.arc(marks[i][0],marks[i][1],20,0,Math.PI*2); ctx.fill(); ctx.stroke();
    }
  }
  ctx.fillStyle='#dbe9ff';
  ctx.fillText('L',244,523); ctx.fillText('R',1067,523);
}

// Swap in the pressed button for each valve that is down. Done at the pictures' own size, on whole pixels, so no seam
// shows when the result is scaled; redone only when the fingering changes.
function withValves(art: HornArt, id: HornGuideId, valves: string): CanvasImageSource {
  const { box } = HORN_PLACES[id];
  if (!art.moving || !box) return art.horn;
  if (art.sheet && art.held === valves) return art.sheet;
  const sheet = art.sheet ??= document.createElement('canvas');
  const { naturalWidth: w, naturalHeight: h } = art.horn;
  if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; }
  const ctx = sheet.getContext('2d');
  if (!ctx) return art.horn;
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(art.horn,0,0);
  const k = w/1320, column = art.moving.naturalWidth/3, high = art.moving.naturalHeight;
  for (let i=0; i<3; i++) {
    if (!valves.includes(String(i+1))) continue;
    const x = Math.round(box[0]*k)+i*column, y = Math.round(box[1]*k);
    ctx.clearRect(x,y,column,high);
    ctx.drawImage(art.moving,i*column,0,column,high,x,y,column,high);
  }
  art.held = valves;
  return sheet;
}

// Identical geometry in the interactive view and the exported practice video.
export function paintHorn(ctx: CanvasRenderingContext2D, id: HornGuideId, art: HornArt, midi: number | null,
  x: number, y: number, width: number, height: number) {
  const cue = hornCue(id, midi);
  ctx.save();
  ctx.translate(x, y);
  const bg = ctx.createRadialGradient(width*.4,height*.5,0,width*.4,height*.5,width*.56);
  bg.addColorStop(0,'#183953'); bg.addColorStop(1,'#081122');
  ctx.fillStyle = bg; ctx.fillRect(0,0,width,height);
  const scale = Math.min(width/1750,height/580);
  ctx.translate((width-1750*scale)/2,(height-580*scale)/2);
  ctx.scale(scale,scale);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const { marks, pressed, box } = HORN_PLACES[id];
  if (isWind(id)) {
    ctx.drawImage(art.horn,0,0,1320,580);
    paintKeys(ctx,id,cue.keys ?? '');
  } else if (id === 'trombone' && art.moving && box) {
    ctx.drawImage(art.horn,0,0,1320,580);
    const pos = Number(cue.slide) || 1;
    const [sx,sy,sw,sh] = box;
    ctx.drawImage(art.moving,sx+marks[pos-1][0]-marks[0][0],sy+marks[pos-1][1]-marks[0][1],sw,sh);
    ctx.font='bold 31px sans-serif';
    marks.forEach(([mx],i) => {
      const on = cue.slide === String(i+1);
      ctx.fillStyle=on?'#55ead4':'#304b61';
      ctx.beginPath(); ctx.arc(mx,531,22,0,2*Math.PI);ctx.fill();
      ctx.fillStyle=on?'#102333':'#fff';
      ctx.fillText(String(i+1),mx,533);
    });
  } else if (pressed) {
    ctx.drawImage(withValves(art,id,cue.valves),0,0,1320,580);
    const down = [1,2,3].map(n => cue.valves.includes(String(n)));
    const r = id==='sousaphone' ? 41 : 36;
    // Numbers sit above their buttons, spread out where the valves are close together.
    const spread = Math.max(r*2+10,marks[1][0]-marks[0][0]);
    ctx.font = 'bold '+Math.round(r*1.34)+'px sans-serif';
    ctx.lineWidth = 4;
    down.forEach((d,i) => {
      const lx = marks[1][0]+(i-1)*spread;
      const ly = marks[1][1]-r-16+(d ? Math.min(18,pressed[i][1]-marks[i][1]) : 0);
      ctx.fillStyle = d ? '#55ead4' : '#14283c';
      ctx.strokeStyle = d ? '#55ead4' : '#a4bcd6';
      ctx.beginPath(); ctx.arc(lx,ly,r,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = d ? '#081122' : 'white';
      ctx.fillText(String(i+1),lx,ly+3);
    });
  }
  ctx.fillStyle = '#34516c'; ctx.fillRect(1320,85,3,410);
  ctx.fillStyle = '#fffaf1'; ctx.font = 'bold 160px sans-serif';
  ctx.fillText(cue.name,1530,237,355);
  ctx.fillStyle = '#55ead4'; ctx.font = 'bold 71px sans-serif';
  ctx.fillText(cue.label,1530,410,365);
  ctx.restore();
}
