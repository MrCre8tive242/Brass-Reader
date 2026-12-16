import { instrumentSvg, valveX, type Wind } from './instrumentArt';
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

export interface HornArt { button?: HTMLImageElement; horn: HTMLImageElement }

async function load(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export async function hornArt(id: HornGuideId): Promise<HornArt> {
  const src = id === 'trumpet' ? '/practice-horn.png' :
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(instrumentSvg(id));
  const [horn, button] = await Promise.all([load(src), isWind(id) || id === 'trombone' ? undefined : load('/practice-button.png')]);
  return { horn, button };
}

function paintKeys(ctx: CanvasRenderingContext2D, id: Wind, keys: string) {
  const xs = id === 'clarinet' ? [410,482,554,724,796,868] :
    id === 'altoSax' ? [421,484,547,693,757,821] : [480,536,592,727,788,846];
  const cy = id === 'clarinet' ? 289 : 390;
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
      ctx.beginPath(); ctx.arc(xs[i],cy,21,0,Math.PI*2); ctx.fill(); ctx.stroke();
    }
  }
  ctx.fillStyle='#dbe9ff';
  ctx.fillText('L',244,523); ctx.fillText('R',1067,523);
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
  if (id === 'trumpet') ctx.drawImage(art.horn,-40,15,1400,600);
  else ctx.drawImage(art.horn,0,0,1320,580);
  if (isWind(id)) {
    paintKeys(ctx,id,cue.keys ?? '');
  } else if (id === 'trombone') {
    const pos = Number(cue.slide) || 0;
    // Longer intervals between positions towards the end of the slide.
    const dx = 340 * (2 ** (Math.max(0,pos-1)/12)-1) / (Math.SQRT2-1);
    ctx.save();
    ctx.translate(dx,0);
    ctx.lineCap='round';
    for (const [w,color] of [[31,'#9c560d'],[25,'#ffdc75'],[16,'#904710'],[9,'#f1a933'],[4,'#fff8c6']] as const) {
      ctx.beginPath();
      ctx.moveTo(474,375); ctx.lineTo(795,375);
      ctx.bezierCurveTo(859,375,859,468,795,468);
      ctx.lineTo(474,468); ctx.moveTo(516,375); ctx.lineTo(516,468);
      ctx.lineWidth=w; ctx.strokeStyle=color; ctx.stroke();
      ctx.translate(0,-1.6);
    }
    ctx.restore();
    ctx.font='bold 31px sans-serif';
    for(let i=1;i<=7;i++) {
      const x=516+340*(2**((i-1)/12)-1)/(Math.SQRT2-1);
      ctx.fillStyle=i===pos?'#55ead4':'#304b61';
      ctx.beginPath(); ctx.arc(x,531,22,0,2*Math.PI);ctx.fill();
      ctx.fillStyle=i===pos?'#102333':'#fff';
      ctx.fillText(String(i),x,533);
    }
  } else if (art.button) {
    const top = { trumpet:249, mellophone:221, baritone:246, sousaphone:219 }[id];
    const size = { trumpet:1, mellophone:.76, baritone:.89, sousaphone:1.48 }[id];
    for (let i=0;i<3;i++) {
      const down = cue.valves.includes(String(i+1));
      const cx = valveX[id][i];
      const h = (down ? 37 : 72)*size;
      const r = id==='sousaphone'?48:38;
      const cy = id==='sousaphone' ? (down?85:55) : top-h-r-21;
      ctx.drawImage(art.button,1136,320,148,h*2/size,cx-37*size,top-h,74*size,h);
      const labelX=id==='mellophone'||id==='baritone'?valveX[id][1]+(i-1)*94:cx;
      ctx.fillStyle = down ? '#55ead4' : '#14283c';
      ctx.strokeStyle = down ? '#55ead4' : '#a4bcd6';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(labelX,cy,r,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = down ? '#081122' : 'white';
      ctx.font = 'bold '+Math.round(r*1.34)+'px sans-serif'; ctx.fillText(String(i+1),labelX,cy+3);
    }
  }
  ctx.fillStyle = '#34516c'; ctx.fillRect(1320,85,3,410);
  ctx.fillStyle = '#fffaf1'; ctx.font = 'bold 160px sans-serif';
  ctx.fillText(cue.name,1530,237,355);
  ctx.fillStyle = '#55ead4'; ctx.font = 'bold 71px sans-serif';
  ctx.fillText(cue.label,1530,410,365);
  ctx.restore();
}
