// motion/engine/color.ts — pure colour math (no DOM), used by styles and by
// scripts/check-motion.ts for the contrast floor.
export type Rgba = [number, number, number, number];

export function parseColor(c: string): Rgba {
  const s = c.trim();
  if (s.startsWith("#")) {
    const h = s.slice(1);
    const full = h.length <= 4 ? h.split("").map((x) => x + x).join("") : h;
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), full.length >= 8 ? n(6) / 255 : 1];
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  throw new Error(`parseColor: unsupported colour "${c}"`);
}

const hex2 = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
export const toHex = (c: Rgba) => `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}`;

/** `fg` painted over an opaque `bg`. */
export function over(fg: string, bg: string): string {
  const f = parseColor(fg);
  const b = parseColor(bg);
  const a = f[3];
  return toHex([f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]);
}

const lin = (v: number) => {
  const x = v / 255;
  return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
};
export const luminance = (c: string) => {
  const [r, g, b] = parseColor(c);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/** WCAG contrast ratio; a translucent `fg` is composited over `bg` first. */
export function contrastRatio(fg: string, bg: string): number {
  const a = luminance(over(fg, bg));
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** `hex` at `alpha` as an rgba() string. */
export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseColor(hex);
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 1000})`;
}

/** Linear sRGB-space blend of two opaque colours, t=0 -> a, t=1 -> b. */
export function mix(a: string, b: string, t: number): string {
  const x = parseColor(a);
  const y = parseColor(b);
  const k = Math.min(1, Math.max(0, t));
  return toHex([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k, 1]);
}
