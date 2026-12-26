import { describe, expect, it } from 'vitest';
import { estimateTilt, findSurround, flattenLighting, hideSurround, inkProfile, planStrips, sharpness, type Gray } from '@/lib/imagePrep';

const W = 900, H = 1200, TABLE = 40, PAPER = 220, INK = 30;
/** A photo of a page of four systems on a dark table, turned by `deg`, with edges softened over `blur` pixels. */
function photo(deg = 0, blur = 0, table = true): Gray {
  const data = new Uint8ClampedArray(W * H);
  const a = (deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - W / 2, dy = y - H / 2;
    const px = dx * cos + dy * sin + W / 2, py = -dx * sin + dy * cos + H / 2; // the point on the page
    let v = PAPER;
    if (table && (px < 60 || px > W - 60 || py < 70 || py > H - 70)) v = TABLE;
    else if (px > 130 && px < W - 130) {
      const top = 190 + Math.floor((py - 190) / 150) * 150, line = Math.round((py - top) / 12);
      const off = Math.abs(py - top - line * 12);
      if (py > 184 && top <= 640 && line >= 0 && line < 5) v = PAPER - (PAPER - INK) * Math.max(0, Math.min(1, blur ? 0.9 - off / blur : off < 1.3 ? 1 : 0)) * (blur ? 0.6 : 1);
    }
    data[y * W + x] = v;
  }
  return { data, w: W, h: H };
}
const cuts = (g: Gray) => planStrips(inkProfile(g), { lines: inkProfile(g, 210) });

describe('a tilted page', () => {
  it.each([-6, -3.2, 2.5, 5])('measures a tilt of %s degrees', (deg) => {
    const raw = photo(deg);
    expect(Math.abs(estimateTilt(hideSurround(flattenLighting(raw), findSurround(raw))) - deg)).toBeLessThan(0.25);
  });
  it('leaves a straight page alone', () => {
    expect(estimateTilt(photo(0, 0, false))).toBe(0);
    expect(estimateTilt({ data: new Uint8ClampedArray(W * H).fill(255), w: W, h: H })).toBe(0);
  });
});

describe('the table around the page', () => {
  it('is found on a photo, and not on a clean scan', () => {
    expect(findSurround(photo())).not.toBeNull();
    expect(findSurround(photo(0, 0, false))).toBeNull();
  });
  it('is not confused with a shadow across the page', () => {
    const g = photo(0, 0, false);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.data[y * W + x] *= 1 - 0.3 * (x / W);
    expect(findSurround(g)).toBeNull();
  });
  it('no longer hides the gaps between the systems', () => {
    const raw = photo(), flat = flattenLighting(raw);
    const rows = cuts(hideSurround(flat, findSurround(raw)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toBeGreaterThan(190 + 150 + 48);
    expect(rows[0]).toBeLessThan(190 + 300);
  });
  it('returns the picture unchanged when there is no table', () => {
    const g = photo(0, 0, false);
    expect(hideSurround(g, null)).toBe(g);
  });
});

describe('sharpness', () => {
  it('tells a crisp page from a blurred one', () => {
    expect(sharpness(photo(0, 0, false))).toBeGreaterThan(0.5);
    expect(sharpness(photo(0, 6, false))).toBeLessThan(0.2);
  });
  it('does not judge an empty page', () => {
    expect(sharpness({ data: new Uint8ClampedArray(W * H).fill(255), w: W, h: H })).toBe(1);
  });
});
