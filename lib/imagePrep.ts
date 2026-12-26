/**
 * Photo clean-up before reading. Pure functions on pixel arrays (no DOM), so they run in tests too.
 *
 * A phone photo of a music stand has uneven light, a grey or yellow page and soft ink. The reader does much
 * better on a flat, high-contrast page, so: greyscale, divide by the local paper brightness (removes shadows and
 * gradients), then stretch so paper is white and ink is dark. Anti-aliasing is kept (no hard threshold).
 */

export interface Gray { data: Uint8ClampedArray; w: number; h: number }

/** RGBA pixels (canvas ImageData layout) to luma. */
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Gray {
  const data = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) {
    data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  }
  return { data, w, h };
}

/** Value below which `p` (0..1) of the samples of a 256-bin histogram fall. */
function percentile(hist: Uint32Array, total: number, p: number): number {
  const want = total * p;
  let acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= want) return v; }
  return 255;
}

/**
 * Even out the lighting and stretch the contrast. Returns a new image; the paper ends up white (255) and
 * ink close to black wherever the photo had any usable contrast.
 */
export function flattenLighting(g: Gray): Gray {
  const { w, h, data } = g;
  const T = Math.max(16, Math.round(Math.min(w, h) / 24));
  const gw = Math.ceil(w / T), gh = Math.ceil(h / T);
  // paper brightness per tile: a high percentile ignores the ink
  const bg = new Float32Array(gw * gh);
  const hist = new Uint32Array(256);
  for (let ty = 0; ty < gh; ty++) {
    for (let tx = 0; tx < gw; tx++) {
      hist.fill(0);
      const x1 = Math.min(w, (tx + 1) * T), y1 = Math.min(h, (ty + 1) * T);
      let n = 0;
      for (let y = ty * T; y < y1; y++) for (let x = tx * T, i = y * w + x; x < x1; x++, i++) { hist[data[i]]++; n++; }
      bg[ty * gw + tx] = Math.max(48, percentile(hist, n, 0.85));
    }
  }
  // a tile that is mostly ink (a thick beam, a black table edge) must not be treated as dark paper:
  // lift every tile to the median of its neighbourhood if it is much darker
  const sm = new Float32Array(bg.length);
  const nb: number[] = [];
  for (let ty = 0; ty < gh; ty++) {
    for (let tx = 0; tx < gw; tx++) {
      nb.length = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx, y = ty + dy;
        if (x >= 0 && y >= 0 && x < gw && y < gh) nb.push(bg[y * gw + x]);
      }
      nb.sort((a, b) => a - b);
      sm[ty * gw + tx] = Math.max(bg[ty * gw + tx], nb[nb.length >> 1]);
    }
  }
  const out = new Uint8ClampedArray(w * h);
  const LO = 0.3, HI = 0.92; // of the local paper brightness: below LO is black, above HI is white
  const k = 255 / (HI - LO);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / T - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), wy = fy - y0;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / T - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), wx = fx - x0;
      const b = (sm[y0 * gw + x0] * (1 - wx) + sm[y0 * gw + x1] * wx) * (1 - wy) + (sm[y1 * gw + x0] * (1 - wx) + sm[y1 * gw + x1] * wx) * wy;
      out[i] = (data[i] / b - LO) * k; // clamped by the typed array
    }
  }
  return { data: out, w, h };
}

/** Write a grey image back into RGBA pixels (alpha untouched). */
export function grayToRgba(g: Gray, rgba: Uint8ClampedArray): void {
  for (let i = 0, j = 0; i < g.data.length; i++, j += 4) { const v = g.data[i]; rgba[j] = v; rgba[j + 1] = v; rgba[j + 2] = v; rgba[j + 3] = 255; }
}

/** Largest tilt that is corrected, in degrees. Anything beyond is a page that lies sideways or a picture of something else. */
export const MAX_TILT = 8;

/**
 * How far the staff lines are tilted, in degrees (positive = they drop towards the right). 0 when the page is
 * straight or when no direction clearly wins (no staff lines, a very curved page).
 *
 * Staff lines are the longest straight ink on the page: seen along their own direction, the ink piles up in few rows.
 * So the dark pixels are projected along every candidate angle, and the one with the sharpest rows is the tilt.
 */
export function estimateTilt(g: Gray, dark = 140): number {
  const { w, h, data } = g;
  // about 900 px across is enough to measure a tenth of a degree
  const step = Math.max(1, Math.round(w / 900));
  const xs: number[] = [], ys: number[] = [];
  const mx = Math.round(w * 0.04), my = Math.round(h * 0.03); // the page edge and the table are not music
  for (let y = my; y < h - my; y++) for (let x = mx; x < w - mx; x += step) if (data[y * w + x] < dark) { xs.push(x); ys.push(y); }
  const total = xs.length;
  if (total < 400) return 0;
  const every = Math.max(1, Math.floor(total / 60_000));
  const cx = w / 2;
  const reach = Math.ceil(Math.tan((MAX_TILT * Math.PI) / 180) * cx) + 2;
  const bins = Math.ceil((h + 2 * reach) / step) + 2;
  const hist = new Float64Array(bins);
  const score = (deg: number) => {
    const t = Math.tan((deg * Math.PI) / 180);
    hist.fill(0);
    for (let i = 0; i < total; i += every) hist[Math.round((ys[i] - (xs[i] - cx) * t + reach) / step)]++;
    let sum = 0;
    for (let i = 1; i < bins; i++) { const d = hist[i] - hist[i - 1]; sum += d * d; }
    return sum;
  };
  const straight = score(0);
  let best = 0, bestScore = straight;
  const search = (from: number, to: number, by: number) => {
    for (let a = from; a <= to + 1e-9; a += by) { const v = score(a); if (v > bestScore) { bestScore = v; best = a; } }
  };
  search(-MAX_TILT, MAX_TILT, 0.25);
  const near = best;
  search(near - 0.25, near + 0.25, 0.05);
  if (Math.abs(best) < 0.2 || Math.abs(best) > MAX_TILT - 0.2 || bestScore < straight * 1.15) return 0;
  return Math.round(best * 100) / 100;
}

/**
 * How crisp the ink is, 0 to 1, on a page whose lighting was evened out: how much of the step from paper to ink
 * happens between two neighbouring pixels, at the sharpest edges. A sharp photo is above 0.5; one that is out of
 * focus or moved spreads every edge over many pixels. Measured up and down, which is where staff lines have edges.
 */
export function sharpness(g: Gray): number {
  const { w, h, data } = g;
  const hist = new Uint32Array(256);
  let n = 0;
  for (let y = 1; y < h; y++) for (let x = 0, i = y * w; x < w; x += 2, i += 2) {
    const d = Math.abs(data[i] - data[i - w]);
    if (d > 8) { hist[d]++; n++; }
  }
  if (n < 200) return 1; // hardly any ink: nothing to judge
  return percentile(hist, n, 0.9) / 255;
}

/** Which cells of a photo show the table or stand around the paper (1) and not the paper itself (0). */
export interface Surround { cells: Uint8Array; T: number; gw: number; gh: number }

/**
 * Find the dark surroundings of the paper on the photo as taken (before the lighting is evened out, which brightens
 * a table too). Only used to look for the gaps between systems: the picture that is sent keeps every pixel. Null if
 * the paper fills the picture, or if paper and surroundings cannot be told apart clearly.
 */
export function findSurround(raw: Gray): Surround | null {
  const { w, h, data } = raw;
  const T = Math.max(8, Math.round(w / 60));
  const gw = Math.ceil(w / T), gh = Math.ceil(h / T);
  const bright = new Uint8Array(gw * gh); // paper brightness of the cell: a high percentile ignores the ink
  const hist = new Uint32Array(256);
  for (let ty = 0; ty < gh; ty++) for (let tx = 0; tx < gw; tx++) {
    hist.fill(0);
    const x1 = Math.min(w, (tx + 1) * T), y1 = Math.min(h, (ty + 1) * T);
    let n = 0;
    for (let y = ty * T; y < y1; y += 2) for (let x = tx * T; x < x1; x += 2) { hist[data[y * w + x]]++; n++; }
    bright[ty * gw + tx] = percentile(hist, n, 0.85);
  }
  // the split into two groups of cells that are most different from each other (Otsu)
  hist.fill(0);
  let sumAll = 0;
  for (const v of bright) { hist[v]++; sumAll += v; }
  let n0 = 0, sum0 = 0, cut = 0, bestVar = 0, lo = 0, hi = 0;
  for (let v = 0; v < 255; v++) {
    n0 += hist[v]; sum0 += v * hist[v];
    const n1 = bright.length - n0;
    if (!n0 || !n1) continue;
    const m0 = sum0 / n0, m1 = (sumAll - sum0) / n1;
    const between = n0 * n1 * (m1 - m0) ** 2;
    if (between > bestVar) { bestVar = between; cut = v; lo = m0; hi = m1; }
  }
  if (hi < lo * 1.5) return null; // one evenly lit page
  // follow the dark cells inwards from the edges of the photo: a shadow in the middle of the page is still paper
  const cells = new Uint8Array(gw * gh);
  const todo: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= gw || y >= gh) return;
    const i = y * gw + x;
    if (bright[i] <= cut && !cells[i]) { cells[i] = 1; todo.push(i); }
  };
  for (let x = 0; x < gw; x++) { visit(x, 0); visit(x, gh - 1); }
  for (let y = 0; y < gh; y++) { visit(0, y); visit(gw - 1, y); }
  let count = todo.length;
  while (todo.length) {
    const i = todo.pop()!, x = i % gw, y = (i - x) / gw, before = todo.length;
    visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
    count += todo.length - before;
  }
  return count && count < cells.length * 0.7 ? { cells, T, gw, gh } : null;
}

/** The page with its surroundings painted white. `tilt` = degrees the picture was turned back after `s` was measured. */
export function hideSurround(g: Gray, s: Surround | null, tilt = 0): Gray {
  if (!s) return g;
  const { w, h } = g;
  const { cells, T, gw, gh } = s;
  const out = new Uint8ClampedArray(g.data);
  const a = (tilt * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const RIM = 2; // the paper's edge casts a shadow and fades into the dark
  for (let ty = 0; ty < gh; ty++) for (let tx = 0; tx < gw; tx++) {
    // where this cell was in the photo as taken
    const dx = (tx + 0.5) * T - w / 2, dy = (ty + 0.5) * T - h / 2;
    const cx = Math.floor((dx * cos - dy * sin + w / 2) / T), cy = Math.floor((dx * sin + dy * cos + h / 2) / T);
    let hide = false;
    for (let y = cy - RIM; y <= cy + RIM && !hide; y++) for (let x = cx - RIM; x <= cx + RIM; x++) {
      if (x < 0 || y < 0 || x >= gw || y >= gh ? tilt !== 0 : cells[y * gw + x]) { hide = true; break; }
    }
    if (!hide) continue;
    const x0 = tx * T, x1 = Math.min(w, x0 + T), y1 = Math.min(h, (ty + 1) * T);
    for (let y = ty * T; y < y1; y++) out.fill(255, y * w + x0, y * w + x1);
  }
  return { data: out, w, h };
}

/**
 * Share of dark pixels in every row (0..1). Columns that are dark almost from top to bottom (the table or
 * background beside the page) are left out, so a photo that shows more than the page still has blank rows.
 */
export function inkProfile(g: Gray, dark = 128): Float32Array {
  const { w, h, data } = g;
  const col = new Uint32Array(w);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) if (data[i] < dark) col[x]++;
  const use = new Uint8Array(w);
  let span = 0;
  for (let x = 0; x < w; x++) if (col[x] < h * 0.9) { use[x] = 1; span++; }
  const out = new Float32Array(h);
  if (span === 0) return out.fill(1);
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0, i = y * w; x < w; x++, i++) if (use[x] && data[i] < dark) n++;
    out[y] = n / span;
  }
  return out;
}

/**
 * Row at which a page can be cut into a top and a bottom image without touching any music: the middle of
 * the widest band of blank rows near the centre of the page. "Blank" is strict (at most a speck per row), so a
 * line that joins the staves of one system (a score, a duet) blocks the cut and the system stays in one image.
 * Null if there is no clean gap (a tilted photo, a page with a single system): the page is then sent whole.
 */
export function findSplitRow(profile: Float32Array, opts: { blank?: number; minBand?: number } = {}): number | null {
  const h = profile.length;
  const blank = opts.blank ?? 0.0006;
  const minBand = opts.minBand ?? Math.max(6, Math.round(h * 0.012));
  const from = Math.round(h * 0.34), to = Math.round(h * 0.66);
  // there must be music on both sides, otherwise there is nothing to gain
  const inked = (a: number, b: number) => { let n = 0; for (let y = a; y < b; y++) if (profile[y] > 0.02) n++; return n; };
  if (inked(0, from) < h * 0.02 || inked(to, h) < h * 0.02) return null;
  let best: { mid: number; score: number } | null = null;
  let start = -1;
  for (let y = from; y <= to; y++) {
    const isBlank = y < to && profile[y] <= blank;
    if (isBlank && start < 0) start = y;
    if (!isBlank && start >= 0) {
      const len = y - start;
      if (len >= minBand) {
        const mid = start + (len >> 1);
        // prefer wide bands, then bands near the middle
        const score = len - Math.abs(mid - h / 2) * 0.15;
        if (!best || score > best.score) best = { mid, score };
      }
      start = -1;
    }
  }
  return best ? best.mid : null;
}

/** The most strips one page is cut into. */
export const MAX_STRIPS = 4;

/**
 * Where to cut a page into strips of about two systems each. Returns the cut rows (ascending, each in the middle
 * of a blank gap between two systems); an empty list means "send the page whole" (one or two systems, or no
 * clean gap such as a tilted photo).
 *
 * All blank bands are found, not just one. A band only counts as a gap if it is clearly wider than the blank
 * stripes between the lines of one staff (twice the typical blank run), so a cut never goes through a staff. Ink
 * bands that are too small to be a staff (a title, a page number) are not systems of their own: they stay with
 * the neighbouring system, so a title is never cut off from the music or sent as a strip by itself.
 */
export function planStrips(profile: Float32Array, opts: { lines?: Float32Array; blank?: number; minBand?: number; perStrip?: number; maxStrips?: number } = {}): number[] {
  const h = profile.length;
  const blank = opts.blank ?? 0.0006;
  // blank runs strictly between ink (ignore the empty margin at the top and bottom of the page)
  const runs: { start: number; end: number }[] = [];
  let first = 0; while (first < h && profile[first] <= blank) first++;
  let last = h - 1; while (last > first && profile[last] <= blank) last--;
  if (first >= last) return [];
  let start = -1;
  for (let y = first; y <= last + 1; y++) {
    const isBlank = y <= last && profile[y] <= blank;
    if (isBlank && start < 0) start = y;
    if (!isBlank && start >= 0) { runs.push({ start, end: y }); start = -1; }
  }
  if (runs.length === 0) return [];
  // ink bands and the blank gaps between them; a gap that is wide compared with the ink beside it is not a gap
  // between systems but a space inside a staff (ink beside it is a staff line) or a gap next to a title or page
  // number (a band much smaller than the gap): those bands are joined to their neighbour, smallest gap first
  const minBand = opts.minBand ?? 6;
  const bands: { a: number; b: number }[] = [];
  const gaps: { start: number; end: number }[] = runs.filter((r) => r.end - r.start >= minBand);
  if (gaps.length === 0) return [];
  let at = first;
  for (const g of gaps) { bands.push({ a: at, b: g.start }); at = g.end; }
  bands.push({ a: at, b: last + 1 });
  for (;;) {
    let worst = -1;
    for (let i = 0; i < gaps.length; i++) {
      const len = gaps[i].end - gaps[i].start;
      const small = Math.min(bands[i].b - bands[i].a, bands[i + 1].b - bands[i + 1].a) < 0.4 * len;
      if (small && (worst < 0 || len < gaps[worst].end - gaps[worst].start)) worst = i;
    }
    if (worst < 0) break;
    bands.splice(worst, 2, { a: bands[worst].a, b: bands[worst + 1].b });
    gaps.splice(worst, 1);
  }
  // a band without a staff line (a row inked across most of the width) is text (title, composer, tempo mark):
  // it goes with the system below it (or above it, at the bottom of the page), never as a strip of its own.
  // `lines` is the same profile taken with a lighter idea of ink: in a photo a thin staff line is grey, not black
  const lines = opts.lines ?? profile;
  const hasStaff = (b: { a: number; b: number }) => { for (let y = b.a; y < b.b; y++) if (lines[y] >= 0.45) return true; return false; };
  if (bands.some(hasStaff)) {
    for (let i = 0; i < bands.length && bands.length > 1;) {
      if (hasStaff(bands[i])) { i++; continue; }
      const j = i < bands.length - 1 ? i : i - 1; // join with the next band (or the previous one if last)
      bands.splice(j, 2, { a: bands[j].a, b: bands[j + 1].b });
      gaps.splice(j, 1);
    }
  }
  const cuts = gaps;
  const systems = cuts.length + 1;
  if (systems <= 2) return [];
  const per = opts.perStrip ?? 2;
  const n = Math.min(opts.maxStrips ?? MAX_STRIPS, Math.ceil(systems / per));
  const base = Math.floor(systems / n), extra = systems % n;
  const rows: number[] = [];
  let used = 0;
  for (let k = 0; k < n - 1; k++) {
    used += base + (k < extra ? 1 : 0);
    const g = cuts[used - 1];
    rows.push(g.start + ((g.end - g.start) >> 1));
  }
  return rows;
}

/** Canvas size after rotating by a multiple of 90 degrees. */
export function rotatedSize(w: number, h: number, quarterTurns: number): { w: number; h: number } {
  return ((quarterTurns % 4) + 4) % 2 === 1 ? { w: h, h: w } : { w, h };
}
