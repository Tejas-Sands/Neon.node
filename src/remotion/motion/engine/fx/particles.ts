// engine/fx/particles.ts — pure maths for the particle morph (no React).
import { makeRng } from "../rng";

/** Which target point each particle flies to. There are max(nFrom, nTo)
 * particles; every target point gets at least one particle, and the order is
 * a seeded shuffle so neighbouring dots don't travel as one block. With no
 * target points (morphing into nothing) every entry is -1. */
export function assignTargets(nFrom: number, nTo: number, seed: number): Int32Array {
  const n = Math.max(nFrom, nTo, 0);
  const out = new Int32Array(n);
  if (nTo <= 0) return out.fill(-1);
  for (let i = 0; i < n; i++) out[i] = i % nTo;
  const r = makeRng((seed >>> 0) || 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

/** A particle's position at progress k in [0, 1] on its way from a to b:
 * a straight line lifted by an arc of height `lift` (upward on screen),
 * exactly a at 0 and exactly b at 1. */
export function morphPoint(a: readonly [number, number], b: readonly [number, number], k: number, lift: number): [number, number] {
  const arc = k <= 0 || k >= 1 ? 0 : lift * Math.sin(Math.PI * k);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - arc];
}
