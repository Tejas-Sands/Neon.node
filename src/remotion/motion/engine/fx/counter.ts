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
  let best: { line: number; index: number; lower: boolean; d: number } | null = null;
  lines.forEach((text, line) => {
    const chars = Array.from(text);
    // Lines sit about two character widths apart.
    const dy = (line + 0.5 - lines.length / 2) * 2;
    chars.forEach((ch, index) => {
      if (!COUNTER_GLYPHS.includes(ch)) return;
      const lower = isLower(ch);
      const d = Math.hypot(index + 0.5 - chars.length / 2, dy);
      if (!best || (best.lower && !lower) || (best.lower === lower && d < best.d)) best = { line, index, lower, d };
    });
  });
  if (!best) return null;
  const { line, index } = best;
  return { line, index };
}

/** The largest enclosed hole in an ink mask (1 = ink, w*h, row-major): a
 * region of background that does not reach the mask's edge. Returns the
 * centre of its largest inscribed circle (pixel-centre coordinates) and that
 * circle's radius, or null when there is no enclosed hole. */
export function enclosedHole(ink: Uint8Array, w: number, h: number): { x: number; y: number; r: number } | null {
  const label = new Int32Array(w * h).fill(-1);
  let best: { x: number; y: number; r: number } | null = null;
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
    if (!best || inner.r > best.r) best = inner;
  }
  return best;
}
