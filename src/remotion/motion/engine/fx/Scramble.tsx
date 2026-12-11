// engine/fx/Scramble.tsx — ported from Instrument's Ticker (styles/instrument/
// kit.tsx; Instrument keeps its own copy). Slot-machine number: the digits
// scramble, then lock left to right; the settled string is the script's.
// Scrambling happens inside ONE string rendered as one nowrap span.
import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { face as loadFace, faceCss, type FaceKey } from "../fonts";
import { clamp, hash } from "../rng";
import { textWidth } from "../text";
import { EASE, hitEnv, prog } from "../timeline";
import type { NumberParts } from "../types";

export interface ScrambleProps {
  parts: NumberParts;
  at: number;
  /** The first digit locks here; each next one `lockStep` frames later. */
  settle: number;
  face: FaceKey;
  ink: string;
  accent: string;
  size?: number;
  maxW?: number;
  /** Frames between digit locks (Instrument: 3). */
  lockStep?: number;
  /** A scrambling digit changes every `rate` frames (Instrument: 2). */
  rate?: number;
  /** Scale-in length, frames (Instrument: 9). */
  enter?: number;
  /** CSS letter-spacing of the number, em. */
  trackingEm?: number;
}

export const Scramble: React.FC<ScrambleProps> = ({ parts, at, settle, face, ink, accent, size = 300, maxW = 880, lockStep = 3, rate = 2, enter = 9, trackingEm = 0 }) => {
  const f = useCurrentFrame();
  const fc = loadFace(face);
  let di = 0;
  const shown = parts.number.replace(/\d/g, (ch) => {
    const lockAt = settle + di * lockStep;
    di++;
    if (f >= lockAt) return ch;
    return String(Math.floor(hash(Math.floor(f / rate), di * 13) * 10));
  });
  // Fit by measured widths: number at 1, prefix at 0.55, suffix at 0.45 of the size.
  const em =
    textWidth(parts.number, fc.m, 1, trackingEm, true) +
    (parts.prefix ? textWidth(parts.prefix, fc.m, 0.55, trackingEm) + 0.05 : 0) +
    (parts.suffix ? textWidth(parts.suffix, fc.m, 0.45, trackingEm) + 0.04 : 0);
  const fitSize = Math.min(size, Math.floor(maxW / Math.max(0.01, em)));
  const p = prog(f, at, at + enter, EASE.back);
  const locked = f >= settle + di * lockStep;
  const flash = locked ? hitEnv(f, [settle + di * lockStep], 0.2) : 0;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        justifyContent: "center",
        whiteSpace: "nowrap",
        ...faceCss(fc),
        letterSpacing: trackingEm ? `${trackingEm}em` : undefined,
        lineHeight: 1,
        transform: `scale(${interpolate(p, [0, 1], [1.6, 1]) * (1 + flash * 0.05)})`,
        opacity: clamp(p * 3),
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {parts.prefix && <span style={{ fontSize: fitSize * 0.55, color: ink, marginRight: fitSize * 0.05 }}>{parts.prefix}</span>}
      <span style={{ fontSize: fitSize, color: locked ? accent : ink, textShadow: `0 0 ${40 + flash * 60}px ${accent}66` }}>{shown}</span>
      {parts.suffix && <span style={{ fontSize: fitSize * 0.45, color: ink, marginLeft: fitSize * 0.04 }}>{parts.suffix}</span>}
    </div>
  );
};
