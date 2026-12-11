// engine/fx/recap.ts — tile geometry for the recap grid (pure, no React).
// Stage px, 1080x1920. Every tile keeps the frame's 9:16, so a scene scaled
// into it is never cropped; scene 0's tile is centred on the frame.

export type RecapLayout = "bento" | "strip";

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

const W = 1080;
const H = 1920;
const M = 60;
const ASPECT = 9 / 16;

/** Order the tiles land in: every scene in order, scene 0 last. */
export const recapOrder = (n: number): number[] => [...Array.from({ length: Math.max(0, n - 1) }, (_, i) => i + 1), ...(n > 0 ? [0] : [])];

/** k equal 9:16 tiles, as large as fit, centred in a region. */
function pack(k: number, rx: number, ry: number, rw: number, rh: number, gap: number): Cell[] {
  if (k <= 0) return [];
  let best = { c: 1, w: 0 };
  for (let c = 1; c <= k; c++) {
    const r = Math.ceil(k / c);
    const w = Math.min((rw - (c - 1) * gap) / c, ((rh - (r - 1) * gap) / r) * ASPECT);
    if (w > best.w) best = { c, w };
  }
  const { c, w } = best;
  const h = w / ASPECT;
  const rows = Math.ceil(k / c);
  const y0 = ry + (rh - (rows * h + (rows - 1) * gap)) / 2;
  const out: Cell[] = [];
  for (let i = 0; i < k; i++) {
    const row = Math.floor(i / c);
    const inRow = Math.min(c, k - row * c);
    const x0 = rx + (rw - (inRow * w + (inRow - 1) * gap)) / 2;
    out.push({ x: x0 + (i % c) * (w + gap), y: y0 + row * (h + gap), w, h });
  }
  return out;
}

/** One cell per scene, indexed by scene. bento: scene 0 large in the centre,
 * the others packed in the bands above (first half) and below. strip: one
 * row through the centre, scene 0 in the middle, earlier scenes to its left. */
export function recapCells(n: number, layout: RecapLayout, gap: number): Cell[] {
  if (n <= 0) return [];
  const m = n - 1;
  if (layout === "strip") {
    const side = Math.ceil(m / 2);
    const w = Math.min(W * 0.4, (W - 2 * M - 2 * side * gap) / (2 * side + 1));
    const h = w / ASPECT;
    const y = (H - h) / 2;
    const cells: Cell[] = [{ x: (W - w) / 2, y, w, h }];
    for (let i = 1; i <= m; i++) {
      const left = i <= side;
      const step = left ? side - i + 1 : i - side;
      cells.push({ x: (W - w) / 2 + (left ? -1 : 1) * step * (w + gap), y, w, h });
    }
    return cells;
  }
  const w0 = W * 0.4;
  const h0 = w0 / ASPECT;
  const c0: Cell = { x: (W - w0) / 2, y: (H - h0) / 2, w: w0, h: h0 };
  const above = Math.ceil(m / 2);
  const band = c0.y - gap - M;
  return [c0, ...pack(above, M, M, W - 2 * M, band, gap), ...pack(m - above, M, c0.y + h0 + gap, W - 2 * M, band, gap)];
}
