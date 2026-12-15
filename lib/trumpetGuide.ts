import { fingeringFor } from './fingering';
import { INSTRUMENTS } from './instruments';
import { noteName } from './range';
import type { TimelineEvent } from './timeline';

type Note = Pick<TimelineEvent, 'timeQ' | 'durQ' | 'midi'>;

// Build the upper voice once. A sustained lower note can return when a higher one ends.
export function trumpetLine(notes: Note[]) {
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

export function trumpetCue(midi: number | null) {
  if (midi === null) return { name: 'Rest', valves: '', label: 'REST' };
  const name = noteName(midi - INSTRUMENTS.trumpet.writtenToConcert).replace(/-?\d+$/, '').replace('#','♯').replace('b','♭');
  const valves = fingeringFor('trumpet', midi)?.primary ?? '';
  return { name, valves, label: !valves ? 'OUT OF RANGE' : valves === '0' ? 'OPEN' : valves.replaceAll('-', ' + ') };
}

export async function trumpetArt() {
  return Promise.all(['horn','button'].map(async id => {
    const image = new Image();
    image.src = '/practice-' + id + '.png';
    await image.decode();
    return image;
  }));
}

// Identical geometry in the interactive view and the exported practice video.
export function paintTrumpet(ctx: CanvasRenderingContext2D, images: HTMLImageElement[], midi: number | null,
  x: number, y: number, width: number, height: number) {
  const cue = trumpetCue(midi);
  ctx.save();
  ctx.translate(x, y);
  const bg = ctx.createRadialGradient(width*.4,height*.5,0,width*.4,height*.5,width*.56);
  bg.addColorStop(0,'#183953'); bg.addColorStop(1,'#081122');
  ctx.fillStyle = bg; ctx.fillRect(0,0,width,height);
  const scale = Math.min(width/1750,height/580);
  ctx.translate((width-1750*scale)/2,(height-580*scale)/2);
  ctx.scale(scale,scale);
  ctx.drawImage(images[0],-40,15,1400,600);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i=0;i<3;i++) {
    const down = cue.valves.includes(String(i+1));
    const cx = 565 + 92*i, dy = down ? 36 : 0;
    ctx.drawImage(images[1],1136,320,148,(72-dy)*2,cx-37,175+dy,74,72-dy);
    ctx.fillStyle = down ? '#55ead4' : '#14283c';
    ctx.strokeStyle = down ? '#55ead4' : '#a4bcd6';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx,109+dy,38,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = down ? '#081122' : 'white';
    ctx.font = 'bold 51px sans-serif'; ctx.fillText(String(i+1),cx,112+dy);
  }
  ctx.fillStyle = '#34516c'; ctx.fillRect(1320,85,3,410);
  ctx.fillStyle = '#fffaf1'; ctx.font = 'bold 160px sans-serif';
  ctx.fillText(cue.name,1530,237,355);
  ctx.fillStyle = '#55ead4'; ctx.font = 'bold 71px sans-serif';
  ctx.fillText(cue.label,1530,410,365);
  ctx.restore();
}
