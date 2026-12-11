// ============================================================================
// engine/fx/ParticleMorph.tsx — text A breaks into dots that fly on arcs and
// settle as text B. Before `start` it is crisp text A and after `start + dur`
// crisp text B; the dots exist only in between (they cross-fade with the
// text over 4 frames at each end). Prints only `from` and `to`.
//
// Points are sampled once from an offscreen canvas after the face's files
// have loaded (Face.ready): measuring earlier would fit a fallback font. The render holds (delayRender) until the first frame is drawn.
// Either string may be empty: dots then rise in from below the box, or fly
// up and out of it.
// ============================================================================
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, useCurrentFrame } from "remotion";
import { face as loadFace, type FaceKey } from "../fonts";
import { clamp, hash } from "../rng";
import { assignTargets, morphPoint } from "./particles";

export interface ParticleMorphProps {
  from: string;
  to: string;
  face: FaceKey;
  /** Font size in px; shrinks to fit the box width if the string is wider. */
  size: number;
  /** [colour of A, colour of B]; a dot switches colour halfway. */
  colors: [string, string];
  /** Frame the morph starts (in the caller's frame space) and its length. */
  start: number;
  dur: number;
  seed: number;
  /** Sampling step in px (dot pitch). Default: size / 40, at least 3. */
  density?: number;
  /** The canvas box. Text is centred in it. */
  width: number;
  height: number;
}

interface Sampled {
  pts: Float32Array;
  px: number;
}

const inOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export const ParticleMorph: React.FC<ParticleMorphProps> = ({ from, to, face: faceKey, size, colors, start, dur, seed, density, width, height }) => {
  const f = useCurrentFrame();
  const fc = loadFace(faceKey);
  const step = density ?? Math.max(3, Math.round(size / 40));
  const ref = useRef<HTMLCanvasElement>(null);
  const [pending] = useState(() => delayRender(`particle morph: ${from} -> ${to}`));
  const held = useRef(true);
  const [sets, setSets] = useState<{ A: Sampled; B: Sampled } | null>(null);

  const fontOf = (px: number) => `${fc.style} ${fc.weight} ${px}px "${fc.family}"`;

  useEffect(() => {
    let alive = true;
    const sample = (text: string): Sampled => {
      const cv = document.createElement("canvas");
      cv.width = width;
      cv.height = height;
      const g = cv.getContext("2d", { willReadFrequently: true })!;
      let px = size;
      g.font = fontOf(px);
      const w = g.measureText(text).width;
      if (w > width * 0.96) px = Math.floor((px * width * 0.96) / w);
      g.font = fontOf(px);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#000";
      if (text) g.fillText(text, width / 2, height / 2);
      const data = g.getImageData(0, 0, width, height).data;
      const out: number[] = [];
      for (let y = Math.floor(step / 2); y < height; y += step)
        for (let x = Math.floor(step / 2); x < width; x += step) if (data[(y * width + x) * 4 + 3] > 127) out.push(x, y);
      return { pts: new Float32Array(out), px };
    };
    fc.ready
      .then(() => Promise.all([document.fonts.load(fontOf(size), from || " "), document.fonts.load(fontOf(size), to || " ")]))
      .then(() => {
        if (alive) setSets({ A: sample(from), B: sample(to) });
      })
      .catch((e) => cancelRender(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, fc.family, fc.weight, fc.style, size, width, height, step]);

  const nA = sets ? sets.A.pts.length / 2 : 0;
  const nB = sets ? sets.B.pts.length / 2 : 0;
  const targets = useMemo(() => assignTargets(nA, nB, seed), [nA, nB, seed]);

  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !sets) return;
    ctx.clearRect(0, 0, width, height);
    const { A, B } = sets;
    const p = (f - start) / Math.max(1, dur);
    const textOut = 1 - clamp((f - start) / 4);
    const textIn = clamp((f - (start + dur - 4)) / 4);
    const dots = Math.min(clamp((f - start) / 3), clamp((start + dur - f) / 3));

    const crisp = (text: string, px: number, color: string, alpha: number) => {
      if (!text || alpha <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.font = fontOf(px);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(text, width / 2, height / 2);
    };
    crisp(from, A.px, colors[0], textOut);
    crisp(to, B.px, colors[1], textIn);

    if (dots > 0) {
      const n = targets.length;
      const r = step * 0.42;
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = dots;
        ctx.fillStyle = colors[pass];
        for (let i = 0; i < n; i++) {
          const k = inOut(clamp((p - hash(i, seed) * 0.35) / 0.65));
          if ((k < 0.5 ? 0 : 1) !== pass) continue;
          const ia = i % Math.max(1, nA);
          const a: [number, number] = nA ? [A.pts[ia * 2], A.pts[ia * 2 + 1]] : [hash(i, seed + 3) * width, height + 40];
          const t = targets[i];
          const b: [number, number] = t >= 0 ? [B.pts[t * 2], B.pts[t * 2 + 1]] : [a[0] + (hash(i, seed + 4) - 0.5) * width * 0.5, -60];
          const lift = (0.08 + 0.22 * hash(i, seed + 1)) * height;
          const [x, y] = morphPoint(a, b, k, lift);
          const sway = (hash(i, seed + 2) - 0.5) * lift * 0.8 * Math.sin(Math.PI * k);
          ctx.fillRect(x + sway - r, y - r, r * 2, r * 2);
        }
      }
    }
    ctx.globalAlpha = 1;
    if (held.current) {
      held.current = false;
      continueRender(pending);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, sets, targets, start, dur, seed, colors[0], colors[1], width, height, step]);

  return <canvas ref={ref} width={width} height={height} style={{ width, height, display: "block" }} />;
};
