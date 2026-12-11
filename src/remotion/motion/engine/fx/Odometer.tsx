// engine/fx/Odometer.tsx — ported from styles/paper/kit.tsx (Paper keeps its
// own copy). Each digit is a wheel that rolls up to its figure and locks,
// left wheel first. Non-digits are printed as they are; the settled string
// is exactly `text`.
import React from "react";
import { useCurrentFrame } from "remotion";
import { face as loadFace, faceCss, type FaceKey } from "../fonts";
import { EASE, prog, stepped } from "../timeline";

const isDigit = (c: string) => c >= "0" && c <= "9";
const WHEEL_MASK = "linear-gradient(to bottom, transparent 2%, #000 20%, #000 82%, transparent 98%)";
const mod10 = (n: number) => ((n % 10) + 10) % 10;

export interface OdometerProps {
  text: string;
  face: FaceKey;
  size: number;
  color: string;
  /** First wheel starts turning. */
  at: number;
  /** Last wheel locks. */
  settle: number;
  /** Line height, em. */
  lh: number;
  /** Most frames between two wheels locking (Paper: 4). */
  stag?: number;
  /** Shortest turn of one wheel, frames (Paper: 15). */
  unit?: number;
  /** Frames per drawn position: 2 turns on twos (Paper). */
  step?: number;
}

export const Odometer: React.FC<OdometerProps> = ({ text, face, size, color, at, settle, lh, stag = 4, unit = 15, step = 2 }) => {
  const f = useCurrentFrame();
  const fc = loadFace(face);
  const H = Math.round(size * lh);
  const W = fc.m.dig * size;
  const chars = Array.from(text);
  const nd = chars.filter(isDigit).length;
  const gap = nd > 1 ? Math.min(stag, Math.max(0, (settle - at - unit) / (nd - 1))) : 0;
  let k = -1;
  // Group consecutive non-digits so they keep their natural spacing.
  const cells: React.ReactNode[] = [];
  let run = "";
  const flush = (key: string) => {
    if (!run) return;
    cells.push(
      <span key={key} style={{ display: "inline-block", height: H, verticalAlign: "top", whiteSpace: "pre" }}>
        {run}
      </span>,
    );
    run = "";
  };
  chars.forEach((c, i) => {
    if (!isDigit(c)) {
      run += c;
      return;
    }
    flush(`t${i}`);
    k++;
    const end = settle - (nd - 1 - k) * gap;
    const p = prog(stepped(f, step), at, Math.max(at + 2, end), EASE.inOut);
    const pos = Number(c) - (1 - p) * (10 + (k % 3) * 4);
    const base = Math.floor(pos);
    const frac = pos - base;
    cells.push(
      <span
        key={`d${i}`}
        style={{
          display: "inline-block",
          position: "relative",
          width: W,
          height: H,
          overflow: "hidden",
          verticalAlign: "top",
          // A turning wheel curves away at the top and bottom of its window.
          WebkitMaskImage: p < 1 ? WHEEL_MASK : undefined,
          maskImage: p < 1 ? WHEEL_MASK : undefined,
        }}
      >
        <span style={{ position: "absolute", left: 0, right: 0, top: 0, textAlign: "center", transform: `translateY(${(-frac * H).toFixed(1)}px)` }}>{mod10(base)}</span>
        {frac > 0.001 && (
          <span style={{ position: "absolute", left: 0, right: 0, top: 0, textAlign: "center", transform: `translateY(${((1 - frac) * H).toFixed(1)}px)` }}>{mod10(base + 1)}</span>
        )}
      </span>,
    );
  });
  flush("tail");
  return <div style={{ whiteSpace: "nowrap", height: H, lineHeight: `${H}px`, fontSize: size, ...faceCss(fc), color }}>{cells}</div>;
};
