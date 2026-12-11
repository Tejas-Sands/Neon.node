// engine/fx/iconPath.ts — icons from engine/icons.ts as equal-length point
// lists, so any icon can morph into any other point by point (no React).
import { getLength, getPointAtLength, getSubpaths, normalizePath } from "@remotion/paths";
import { ICONS } from "../icons";

interface Sampled {
  pts: [number, number][];
  /** Index of each subpath's first point, ascending, starting at 0. */
  starts: number[];
}

const cache = new Map<string, Sampled>();

/** Every subpath of the icon with its length (zero-length ones dropped). */
function subpathsOf(name: string): { d: string; len: number }[] {
  const strings = ICONS[name];
  if (!strings) throw new Error(`no icon "${name}" in engine/icons.ts`);
  return strings
    .flatMap((s) => getSubpaths(normalizePath(s)))
    .map((d) => ({ d, len: getLength(d) }))
    .filter((p) => p.len > 1e-6);
}

function sample(name: string, n: number): Sampled {
  const key = `${name}|${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const subs = subpathsOf(name);
  const total = subs.reduce((a, s) => a + s.len, 0);
  // Points per subpath by length, at least 2 (both ends), summing to n.
  const counts = subs.map((s) => Math.max(2, Math.round((s.len / total) * n)));
  let diff = n - counts.reduce((a, c) => a + c, 0);
  while (diff !== 0) {
    let i = 0;
    for (let j = 1; j < counts.length; j++) if (counts[j] > counts[i]) i = j;
    if (diff < 0 && counts[i] <= 2) break;
    counts[i] += Math.sign(diff);
    diff -= Math.sign(diff);
  }
  const pts: [number, number][] = [];
  const starts: number[] = [];
  subs.forEach((s, i) => {
    starts.push(pts.length);
    const c = counts[i];
    for (let j = 0; j < c; j++) {
      const p = getPointAtLength(s.d, (j / (c - 1)) * s.len);
      pts.push([p.x, p.y]);
    }
  });
  const out = { pts, starts };
  cache.set(key, out);
  return out;
}

/** n points along the icon's subpaths (24x24 box), spread by length. */
export const resampleIcon = (name: string, n = 160): [number, number][] => sample(name, n).pts;

/** Indices in resampleIcon(name, n) where a new subpath starts: the segment
 * from point i-1 to point i is a jump, not part of the drawing. */
export const iconStarts = (name: string, n = 160): number[] => sample(name, n).starts;

/** Point-by-point blend of two equal-length point lists. */
export const lerpPolyline = (a: readonly (readonly number[])[], b: readonly (readonly number[])[], k: number): [number, number][] =>
  a.map((p, i) => [p[0] + (b[i][0] - p[0]) * k, p[1] + (b[i][1] - p[1]) * k]);
