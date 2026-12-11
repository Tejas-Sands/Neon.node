// ============================================================================
// engine/fx/WindowReveal.tsx — the outgoing headline's letters become
// windows onto the next scene, then grow until the next scene fills the
// frame. A SceneTrack Wrap for the INCOMING scene; the caller passes the
// outgoing headline's layout (same face, size, lines and position it drew)
// and gives the track a tail of at least `dur` so the outgoing scene is
// still underneath.
//
// The clip grows about a thick point of ink near the headline's centre (the
// centre itself is often a gap between letters, and a growing gap never
// covers the frame), to the scale at which a circle inscribed in that stroke
// covers the farthest corner; after the last frame the clip is dropped.
// ============================================================================
import React, { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { face as loadFace, faceCss, type FaceKey } from "../fonts";
import type { SceneWrapProps } from "../SceneTrack";
import { clamp } from "../rng";
import { EASE } from "../timeline";
import { baselineOf, holes, pickInkCircle, type Circle } from "./counter";

export interface HeadlineLayout {
  lines: string[];
  face: FaceKey;
  size: number;
  /** Line box height, px. */
  lineHeight: number;
  /** Top of the first line box; x is the lines' left edge (align left) or centre. */
  box: { x: number; y: number };
  align?: "left" | "center";
  trackingEm?: number;
}

const SCALE = 0.5;
/** Blink clamps text at 10000px: scaled further, the clip text vanishes
 * (seen at ~13900px). The text stops growing here and the inscribed circle
 * (always inside the stroke, so unseen until then) carries the cover. */
const MAX_TEXT_PX = 8000;
const inkCache = new Map<string, Circle | null>();

/** A thick point of the headline's ink near its centre, in stage px. Holds
 * the render until the face has loaded. */
function useInkPoint(layout: HeadlineLayout | null): Circle | null {
  const [handle] = useState(() => delayRender("window reveal: find the ink"));
  const [pt, setPt] = useState<Circle | null>(null);
  const key = layout ? JSON.stringify(layout) : "";
  useEffect(() => {
    if (!layout || layout.lines.every((l) => !l.trim())) {
      setPt(null);
      continueRender(handle);
      return;
    }
    if (inkCache.has(key)) {
      setPt(inkCache.get(key)!);
      continueRender(handle);
      return;
    }
    let alive = true;
    const fc = loadFace(layout.face);
    const font = `${fc.style} ${fc.weight} ${layout.size * SCALE}px "${fc.family}"`;
    fc.ready
      .then(() => document.fonts.load(font, layout.lines.join(" ")))
      .then(() => {
        if (!alive) return;
        const w = Math.ceil(1080 * SCALE);
        const h = Math.ceil(1920 * SCALE);
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const g = cv.getContext("2d", { willReadFrequently: true })!;
        g.font = font;
        g.textAlign = layout.align === "center" ? "center" : "left";
        g.textBaseline = "alphabetic";
        g.letterSpacing = `${(layout.trackingEm ?? 0) * layout.size * SCALE}px`;
        layout.lines.forEach((line, i) => {
          const base = baselineOf(layout.box.y + i * layout.lineHeight, layout.lineHeight, layout.size, fc.m);
          g.fillText(line, layout.box.x * SCALE, base * SCALE);
        });
        const a = g.getImageData(0, 0, w, h).data;
        // Inverted: ink is the "background" whose enclosed regions we want.
        const inv = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) inv[i] = a[i * 4 + 3] > 127 ? 0 : 1;
        // Keep the frame edge as background so no glyph region counts as open.
        for (let x = 0; x < w; x++) inv[x] = inv[(h - 1) * w + x] = 1;
        for (let y = 0; y < h; y++) inv[y * w] = inv[y * w + w - 1] = 1;
        const blocks = layout.lines.length * layout.lineHeight;
        const widest = Math.max(...layout.lines.map((l) => g.measureText(l).width));
        const cx = layout.align === "center" ? layout.box.x * SCALE : layout.box.x * SCALE + widest / 2;
        const cy = (layout.box.y + blocks / 2) * SCALE;
        const c = pickInkCircle(holes(inv, w, h), cx, cy);
        const out = c ? { x: (c.x + 0.5) / SCALE, y: (c.y + 0.5) / SCALE, r: c.r / SCALE } : null;
        inkCache.set(key, out);
        setPt(out);
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return pt;
}

export const WindowRevealWrap: React.FC<SceneWrapProps & HeadlineLayout & { dur: number }> = ({ index, children, dur, ...layout }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const usable = index > 0 && layout.lines.some((l) => l.trim());
  const pt = useInkPoint(usable ? layout : null);
  if (!usable || !pt || f >= dur) return <>{children}</>;
  const fc = loadFace(layout.face);
  const far = Math.max(...[0, width].flatMap((x) => [0, height].map((y) => Math.hypot(x - pt.x, y - pt.y))));
  const core = Math.max(1, pt.r * 0.9);
  const S = far / core;
  const s = Math.exp(Math.log(S) * EASE.in(clamp(f / Math.max(1, dur - 1))));
  const sText = Math.min(s, MAX_TEXT_PX / layout.size);
  const grow = `translate(${pt.x} ${pt.y}) scale(${sText}) translate(${-pt.x} ${-pt.y})`;
  const uid = `fx-window-${index}`;
  const anchor = layout.align === "center" ? "middle" : "start";
  return (
    <>
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <defs>
          {/* clipPath takes shapes and text only (a <g> inside is ignored),
              so each line carries the transform itself. */}
          <clipPath id={uid}>
            <circle cx={pt.x} cy={pt.y} r={core * s} />
            {layout.lines.map((line, i) => (
              <text
                key={i}
                transform={grow}
                x={layout.box.x}
                y={baselineOf(layout.box.y + i * layout.lineHeight, layout.lineHeight, layout.size, fc.m)}
                textAnchor={anchor}
                fontSize={layout.size}
                style={{ ...faceCss(fc), letterSpacing: `${layout.trackingEm ?? 0}em`, whiteSpace: "pre" }}
              >
                {line}
              </text>
            ))}
          </clipPath>
        </defs>
      </svg>
      <div style={{ position: "absolute", inset: 0, clipPath: `url(#${uid})` }}>{children}</div>
    </>
  );
};
