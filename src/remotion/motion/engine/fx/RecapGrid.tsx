// ============================================================================
// engine/fx/RecapGrid.tsx — the whole video as a grid of its own scenes. From
// frame `at` (the caller's frame space) the frame clears to `ground` and the
// scenes land one tile at a time over `dur`, scene 0 last into the centre,
// so the loop back to the opening reads as one move.
//
// Each tile is the real scene frozen at its last frame (Freeze), scaled into
// a 9:16 cell: it prints exactly what the scene printed, and a ranking's
// leader is already revealed there (the last frame is past withholdUntil).
// ============================================================================
import React from "react";
import { AbsoluteFill, Freeze, useCurrentFrame } from "remotion";
import { clamp } from "../rng";
import { EASE } from "../timeline";
import type { Beat } from "../types";
import { recapCells, recapOrder, type RecapLayout } from "./recap";

export interface RecapGridProps {
  beats: Beat[];
  starts: number[];
  renderScene: (i: number) => React.ReactNode;
  at: number;
  dur: number;
  layout: RecapLayout;
  gap: number;
  radius: number;
  ground: string;
}

/** The frame a scene is frozen at in its tile: its last. */
export const settledFrame = (b: Beat): number => Math.max(0, b.dur - 1);

export const RecapGrid: React.FC<RecapGridProps> = ({ beats, renderScene, at, dur, layout, gap, radius, ground }) => {
  const f = useCurrentFrame();
  if (f < at || beats.length === 0) return null;
  const n = beats.length;
  const cells = recapCells(n, layout, gap);
  const order = recapOrder(n);
  const step = dur / n;
  const land = Math.max(6, Math.min(14, step * 1.5));
  return (
    <AbsoluteFill style={{ background: ground }}>
      {order.map((i, p) => {
        const t = f - (at + p * step);
        if (t < 0) return null;
        const k = EASE.out(clamp(t / land));
        const c = cells[i];
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: c.x,
              top: c.y,
              width: c.w,
              height: c.h,
              borderRadius: radius,
              overflow: "hidden",
              background: ground,
              boxShadow: "0 0 0 2px rgba(128,128,128,0.35)",
              opacity: clamp(k / 0.4),
              transform: `translateY(${(1 - k) * 30}px) scale(${1.12 - 0.12 * k})`,
            }}
          >
            <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transform: `scale(${c.w / 1080})`, transformOrigin: "0 0" }}>
              <Freeze frame={settledFrame(beats[i])}>{renderScene(i)}</Freeze>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
