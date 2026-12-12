// engine/fx/counter.ts — pure helpers for the zoom-through cut (no DOM): which
// glyph to dive through, and where its counter (the enclosed hole) is in a
// pixel mask. The canvas side is findCounter in ZoomThrough.tsx.

/** Glyphs whose usual drawing has an enclosed counter. */
export const COUNTER_GLYPHS = "0OoDPQRABabdegopq4689";

const isLower = (ch: string) => ch !== ch.toUpperCase();

/** The counter glyph nearest the visual centre of a block of centred lines.
 * Uppercase (and digits) win over lowercase: their counters are bigger.
 * Null when no line has a counter glyph. */
export function pickCounterGlyph(lines: string[]): { line: number; index: number } | null {
  return rankCounterGlyphs(lines)[0] ?? null;
}

/** Every counter glyph of the headline, best first by pickCounterGlyph's
 * rule (uppercase and digits first, then nearest the block's centre; ties
 * in reading order). A face may draw a counter glyph open — Tilt Neon
 * breaks its tubes — so the dive tries them in this order. */
export function rankCounterGlyphs(lines: string[]): { line: number; index: number }[] {
  const all: { line: number; index: number; lower: boolean; d: number }[] = [];
  lines.forEach((text, line) => {
    const chars = Array.from(text);
    // Lines sit about two character widths apart.
    const dy = (line + 0.5 - lines.length / 2) * 2;
    chars.forEach((ch, index) => {
      if (!COUNTER_GLYPHS.includes(ch)) return;
      all.push({ line, index, lower: isLower(ch), d: Math.hypot(index + 0.5 - chars.length / 2, dy) });
    });
  });
  // Array.prototype.sort is stable: ties keep reading order.
  all.sort((a, b) => Number(a.lower) - Number(b.lower) || a.d - b.d);
  return all.map(({ line, index }) => ({ line, index }));
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** Every enclosed hole in an ink mask (1 = ink, w*h, row-major): each region
 * of background that does not reach the mask's edge, as the centre of its
 * largest inscribed circle (pixel-centre coordinates) and that circle's
 * radius. Largest first. Invert the mask to get the same for ink shapes. */
export function holes(ink: Uint8Array, w: number, h: number): Circle[] {
  const label = new Int32Array(w * h).fill(-1);
  const out: Circle[] = [];
  let next = 0;
  for (let seed = 0; seed < w * h; seed++) {
    if (ink[seed] || label[seed] >= 0) continue;
    // Flood one background region (4-connected).
    const id = next++;
    const region: number[] = [];
    let open = false;
    const stack = [seed];
    label[seed] = id;
    while (stack.length) {
      const p = stack.pop()!;
      region.push(p);
      const x = p % w;
      const y = (p - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) open = true;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) {
        if (q >= 0 && !ink[q] && label[q] < 0) {
          label[q] = id;
          stack.push(q);
        }
      }
    }
    if (open) continue;
    // Ink pixels bordering the hole; the inscribed radius at a hole pixel is
    // its distance to the nearest of them.
    // (An enclosed region never touches the mask edge, so p±1 and p±w stay
    // inside the mask.)
    const ex: number[] = [];
    const ey: number[] = [];
    for (const p of region) {
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (!ink[q]) continue;
        ex.push(q % w);
        ey.push(Math.floor(q / w));
      }
    }
    let inner = { x: 0, y: 0, r: -1 };
    for (const p of region) {
      const x = p % w;
      const y = (p - x) / w;
      let d2 = Infinity;
      for (let i = 0; i < ex.length; i++) d2 = Math.min(d2, (ex[i] - x) ** 2 + (ey[i] - y) ** 2);
      if (d2 > inner.r * inner.r) inner = { x, y, r: Math.sqrt(d2) };
    }
    out.push(inner);
  }
  return out.sort((p, q) => q.r - p.r);
}

/** The largest enclosed hole (see holes), or null when there is none. */
export const enclosedHole = (ink: Uint8Array, w: number, h: number): Circle | null => holes(ink, w, h)[0] ?? null;

/** Of a set of inscribed circles, the one nearest (cx, cy) among those at
 * least 60% as thick as the thickest. */
export function pickInkCircle(circles: Circle[], cx: number, cy: number): Circle | null {
  const rmax = circles.reduce((m, c) => Math.max(m, c.r), 0);
  let best: Circle | null = null;
  for (const c of circles) {
    if (c.r < rmax * 0.6) continue;
    if (!best || Math.hypot(c.x - cx, c.y - cy) < Math.hypot(best.x - cx, best.y - cy)) best = c;
  }
  return best;
}

/** Where CSS puts the baseline in a line box: the content area (ascent +
 * descent) is centred in the line height. Metrics in em. */
export const baselineOf = (top: number, lineHeight: number, size: number, m: { asc: number; desc: number }): number =>
  top + (lineHeight - (m.asc + m.desc) * size) / 2 + m.asc * size;
