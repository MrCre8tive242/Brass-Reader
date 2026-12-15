import { fingeringFor } from './fingering';
import { INSTRUMENTS, type InstrumentId } from './instruments';
import { noteName } from './range';
import type { TimelineEvent } from './timeline';

type Note = Pick<TimelineEvent, 'timeQ' | 'durQ' | 'midi'>;

/** Instruments with an animated three-valve guide. Trombone (slide) gets its own guide later. */
export const HORN_GUIDE_IDS = ['trumpet', 'mellophone', 'baritone', 'sousaphone'] as const;
export type HornGuideId = typeof HORN_GUIDE_IDS[number];
export function hasHornGuide(id: InstrumentId): id is HornGuideId {
  return (HORN_GUIDE_IDS as readonly string[]).includes(id);
}
/** Short name for tabs, buttons and labels ("Trumpet", "Baritone"). */
export function hornWord(id: HornGuideId) {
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
  const valves = fingeringFor(id, midi)?.primary ?? '';
  return { name, valves, label: !valves ? 'OUT OF RANGE' : valves === '0' ? 'OPEN' : valves.replaceAll('-', ' + ') };
}

export interface HornArt { button: HTMLImageElement; horn?: HTMLImageElement }

async function load(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Trumpet uses the drawn picture; the other horns are drawn in code around the same valve buttons. */
export async function hornArt(id: HornGuideId): Promise<HornArt> {
  const [button, horn] = await Promise.all([load('/practice-button.png'), id === 'trumpet' ? load('/practice-horn.png') : undefined]);
  return { button, horn };
}

// ---- code-drawn horns, in the guide's 1750 x 580 space (valve centres at x 565, 657, 749; casings from y 249) ----

const DARK = '#6b3a12', GOLD = '#d99a2b', SHINE = '#f8d77a';
const VALVE_X = [565, 657, 749];
const CASE_TOP = 249, CASE_BOTTOM = 470;

function tube(ctx: CanvasRenderingContext2D, w: number, path: (c: CanvasRenderingContext2D) => void) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [color, width] of [[DARK, w + 6], [GOLD, w], [SHINE, w * 0.28]] as const) {
    ctx.beginPath(); path(ctx); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
}

/** A bell from a narrow point `a` (radius r0) flaring to its mouth at `b` (radius r1). */
function bell(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, r0: number, r1: number) {
  const len = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / len, dy = (by - ay) / len;
  const nx = -dy, ny = dx;
  const kx = bx - dx * len * 0.12, ky = by - dy * len * 0.12;
  const g = ctx.createLinearGradient(bx + nx * r1, by + ny * r1, bx - nx * r1, by - ny * r1);
  g.addColorStop(0, DARK); g.addColorStop(0.3, SHINE); g.addColorStop(0.55, GOLD); g.addColorStop(1, DARK);
  ctx.beginPath();
  ctx.moveTo(ax + nx * r0, ay + ny * r0);
  ctx.quadraticCurveTo(kx + nx * r0 * 1.4, ky + ny * r0 * 1.4, bx + nx * r1, by + ny * r1);
  ctx.lineTo(bx - nx * r1, by - ny * r1);
  ctx.quadraticCurveTo(kx - nx * r0 * 1.4, ky - ny * r0 * 1.4, ax - nx * r0, ay - ny * r0);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.stroke();
  // the mouth, seen a little from the side
  ctx.beginPath();
  ctx.ellipse(bx, by, r1 * 0.2, r1, Math.atan2(dy, dx), 0, Math.PI * 2);
  const inside = ctx.createRadialGradient(bx, by, 0, bx, by, r1);
  inside.addColorStop(0, '#3b1d06'); inside.addColorStop(0.75, '#8a4b14'); inside.addColorStop(1, SHINE);
  ctx.fillStyle = inside; ctx.fill();
  ctx.strokeStyle = SHINE; ctx.lineWidth = 8; ctx.stroke();
}

function mouthpiece(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, -22, 0, 22);
  g.addColorStop(0, '#e9eef5'); g.addColorStop(0.5, '#5b6b80'); g.addColorStop(1, '#dfe6ef');
  ctx.beginPath(); ctx.moveTo(-70, -24); ctx.lineTo(-58, -24); ctx.quadraticCurveTo(-30, -8, 10, -9);
  ctx.lineTo(10, 9); ctx.quadraticCurveTo(-30, 8, -58, 24); ctx.lineTo(-70, 24); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

function casings(ctx: CanvasRenderingContext2D) {
  for (const cx of VALVE_X) {
    const g = ctx.createLinearGradient(cx - 32, 0, cx + 32, 0);
    g.addColorStop(0, DARK); g.addColorStop(0.35, SHINE); g.addColorStop(0.6, GOLD); g.addColorStop(1, DARK);
    ctx.fillStyle = g; ctx.fillRect(cx - 32, CASE_TOP, 64, CASE_BOTTOM - CASE_TOP);
    const s = ctx.createLinearGradient(cx - 32, 0, cx + 32, 0);
    s.addColorStop(0, '#6b7a90'); s.addColorStop(0.4, '#eef3f9'); s.addColorStop(1, '#4b5563');
    ctx.fillStyle = s; ctx.fillRect(cx - 32, CASE_TOP + 20, 64, 70);
    ctx.fillStyle = DARK;
    for (const y of [CASE_TOP, CASE_TOP + 16, CASE_BOTTOM - 20, CASE_BOTTOM - 6]) ctx.fillRect(cx - 36, y, 72, 6);
  }
}

function drawMellophone(ctx: CanvasRenderingContext2D) {
  // the round wrap behind the valves, then the leadpipe and the forward bell
  tube(ctx, 30, c => { c.arc(300, 360, 150, 0, Math.PI * 2); });
  tube(ctx, 30, c => { c.moveTo(VALVE_X[0], 430); c.lineTo(300, 430); c.moveTo(VALVE_X[2], 430); c.lineTo(300, 510); });
  tube(ctx, 26, c => { c.moveTo(120, 300); c.lineTo(VALVE_X[0], 300); });
  tube(ctx, 34, c => { c.moveTo(VALVE_X[2], 330); c.lineTo(900, 330); });
  bell(ctx, 880, 330, 1270, 330, 20, 205);
  mouthpiece(ctx, 120, 300, 0);
}

function drawBaritone(ctx: CanvasRenderingContext2D) {
  // an oval of tubing on the left, the bell rising on the right
  tube(ctx, 34, c => { c.ellipse(330, 400, 210, 110, 0, 0, Math.PI * 2); });
  tube(ctx, 34, c => { c.moveTo(VALVE_X[0], 450); c.lineTo(400, 480); c.moveTo(VALVE_X[2], 450); c.lineTo(1080, 470); });
  tube(ctx, 28, c => { c.moveTo(150, 200); c.quadraticCurveTo(420, 230, VALVE_X[0] - 20, 300); });
  bell(ctx, 1080, 490, 1080, 70, 26, 175);
  mouthpiece(ctx, 150, 200, 0.12);
}

function drawSousaphone(ctx: CanvasRenderingContext2D) {
  // the big loop that goes round the player, then the huge forward bell
  tube(ctx, 46, c => { c.arc(430, 385, 175, 0, Math.PI * 2); });
  tube(ctx, 40, c => { c.moveTo(VALVE_X[2], 360); c.quadraticCurveTo(860, 360, 900, 300); });
  tube(ctx, 26, c => { c.moveTo(110, 200); c.quadraticCurveTo(400, 215, VALVE_X[0] - 20, 300); });
  bell(ctx, 890, 310, 1150, 290, 28, 255);
  mouthpiece(ctx, 110, 200, 0.05);
}

const BODIES: Record<Exclude<HornGuideId, 'trumpet'>, (ctx: CanvasRenderingContext2D) => void> = {
  mellophone: drawMellophone, baritone: drawBaritone, sousaphone: drawSousaphone,
};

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
  if (art.horn) ctx.drawImage(art.horn,-40,15,1400,600);
  else if (id !== 'trumpet') { ctx.save(); BODIES[id](ctx); casings(ctx); ctx.restore(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i=0;i<3;i++) {
    const down = cue.valves.includes(String(i+1));
    const cx = VALVE_X[i], dy = down ? 36 : 0;
    ctx.drawImage(art.button,1136,320,148,(72-dy)*2,cx-37,175+dy,74,72-dy);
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
