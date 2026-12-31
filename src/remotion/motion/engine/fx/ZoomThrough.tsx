// ============================================================================
// engine/fx/ZoomThrough.tsx — the zoom-through cut: over the last `dur`
// frames of a scene the camera dives into the counter (enclosed hole) of one
// glyph of the headline, until the hole's colour fills the frame; the next
// scene then cuts in. Use ZoomThroughWrap as (or inside) a SceneTrack Wrap.
//
//   const target = useCounterTarget({ lines, face, size, x: 540, top, lineHeight, align: "center" });
//   <ZoomThroughWrap {...wrapProps} target={target} dur={12} />
//
// No counter glyph, or none whose counter the face really closes
// (an open 4, a stencil face, Tilt Neon's broken tubes): target is null and the wrap renders the scene
// unchanged, so the style's own cut shows.
// ============================================================================
import React, { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { face as loadFace, type FaceKey } from "../fonts";
import type { SceneWrapProps } from "../SceneTrack";
import { clamp } from "../rng";
import { EASE } from "../timeline";
import { baselineOf, enclosedHole, rankCounterGlyphs } from "./counter";

export interface CounterTarget {
  x: number;
  y: number;
  /** Radius of the largest circle inside the counter, px. */
  r: number;
}

const found = new Map<string, CounterTarget | null>();

/** The counter of one glyph drawn at `size` px: centre relative to the pen
 * position (x from the glyph's left edge, y from the baseline, up negative)
 * and inscribed radius. Null when the glyph has no enclosed counter. The
 * face must already be loaded (await face(key).ready). */
export function findCounter(ch: string, face: FaceKey, size: number): CounterTarget | null {
  const key = `${ch}|${face}|${size}`;
  if (found.has(key)) return found.get(key)!;
  const fc = loadFace(face);
  const out = counterIn(ch, `${fc.style} ${fc.weight} ${size}px "${fc.family}"`, size, fc.m.asc * size, fc.m.desc * size);
  found.set(key, out);
  return out;
}

/** findCounter for any loaded CSS font; `asc` and `desc` in px. */
export function counterIn(ch: string, font: string, size: number, asc: number, desc: number): CounterTarget | null {
  const pad = Math.ceil(size * 0.25);
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = font;
  const w = Math.ceil(probe.measureText(ch).width) + 2 * pad;
  const h = Math.ceil(asc + desc) + 2 * pad;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  g.font = font;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#000";
  g.fillText(ch, pad, pad + asc);
  const alpha = g.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) ink[i] = alpha[i * 4 + 3] > 127 ? 1 : 0;
  const hole = enclosedHole(ink, w, h);
  // Too small to dive through cleanly (a hairline face): no counter.
  return hole && hole.r >= size * 0.03 ? { x: hole.x + 0.5 - pad, y: hole.y + 0.5 - pad - asc, r: hole.r } : null;
}

export interface CounterSpec {
  /** The headline as drawn, one string per line (single-line runs). */
  lines: string[];
  face: FaceKey;
  /** Font size, px. */
  size: number;
  /** Left edge of the lines (align "left") or their centre (align "center"), stage px. */
  x: number;
  /** Top of the first line box, stage px. */
  top: number;
  /** Line box height, px (the CSS line-height). */
  lineHeight: number;
  align: "left" | "center";
  /** CSS letter-spacing, em. */
  trackingEm?: number;
}

/** Where in the stage to dive for a headline laid out as `spec` describes.
 * Holds the render until the face is loaded. Null with no counter glyph, or
 * when `spec` is null. */
export function useCounterTarget(spec: CounterSpec | null): CounterTarget | null {
  const [handle] = useState(() => delayRender("zoom-through: find the counter"));
  const [target, setTarget] = useState<CounterTarget | null>(null);
  const key = spec ? JSON.stringify(spec) : "";
  useEffect(() => {
    if (!spec) {
      setTarget(null);
      continueRender(handle);
      return;
    }
    let alive = true;
    const fc = loadFace(spec.face);
    fc.ready
      .then(() => document.fonts.load(`${fc.style} ${fc.weight} ${spec.size}px "${fc.family}"`, spec.lines.join(" ") || " "))
      .then(() => {
        if (!alive) return;
        // The best glyph whose counter the face really closes (a face may
        // draw one open: Tilt Neon breaks its tubes).
        let out: CounterTarget | null = null;
        const g = document.createElement("canvas").getContext("2d")!;
        g.font = `${fc.style} ${fc.weight} ${spec.size}px "${fc.family}"`;
        const track = (spec.trackingEm ?? 0) * spec.size;
        for (const pick of rankCounterGlyphs(spec.lines)) {
          const text = spec.lines[pick.line];
          const chars = Array.from(text);
          const c = findCounter(chars[pick.index], spec.face, spec.size);
          if (!c) continue;
          const lineW = g.measureText(text).width + chars.length * track;
          const prefixW = g.measureText(chars.slice(0, pick.index).join("")).width + pick.index * track;
          const left = (spec.align === "center" ? spec.x - lineW / 2 : spec.x) + prefixW;
          const lineTop = spec.top + pick.line * spec.lineHeight;
          const baseline = baselineOf(lineTop, spec.lineHeight, spec.size, fc.m);
          out = { x: left + c.x, y: baseline + c.y, r: c.r };
          break;
        }
        setTarget(out);
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return target;
}

/** Scene wrap: over the scene's last `dur` frames, scale about the counter
 * from 1 to 1080 * 1.4 / r (ease-in, even in log scale) while carrying it to
 * the frame centre, so its colour covers the frame on the last frame. Renders
 * the scene unchanged with no target, and on the last scene (nothing to cut
 * to). */
export const ZoomThroughWrap: React.FC<SceneWrapProps & { target: CounterTarget | null; dur: number }> = ({ beat, last, target, dur, children }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const start = beat.dur - dur;
  if (!target || last || f < start) return <>{children}</>;
  const k = EASE.in(clamp((f - start + 1) / Math.max(1, dur)));
  const s = Math.exp(Math.log((1080 * 1.4) / Math.max(1, target.r)) * k);
  const dx = (width / 2 - target.x) * k;
  const dy = (height / 2 - target.y) * k;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        transformOrigin: `${target.x}px ${target.y}px`,
        transform: `translate(${dx}px, ${dy}px) scale(${s})`,
      }}
    >
      {children}
    </div>
  );
};
