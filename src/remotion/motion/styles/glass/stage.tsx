// styles/glass/stage.tsx — the Glass stage: the drifting colour fields, the
// camera drift, the cuts (never hard) and the quiet top chrome.
//
// Depth: fields are the far layer and move on their own slow orbits; the
// stage publishes a camera offset (CamContext) that scenes apply by depth.
//
// Cuts: the stage builds its own track. Each scene stays mounted TAIL frames
// past its end; the outgoing scene eases back and fades while the incoming
// one arrives (depth push, blur dissolve, or the push with a lift). Scene 0
// has no incoming treatment — frame 0 is the cover.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { activeIndex } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { CamContext, U, arrive, clamp, fitOne, glassEdge, glassFill, travel, typeCss, useKit } from "./kit";
import type { CutKind, FieldLayout, GlassLook } from "./look";

/** Frames a scene stays mounted past its end (under 12: the blur dissolve
 * is a full-frame blur). */
export const TAIL = 11;

// Anchor of each field as a fraction of the frame, and its size factor.
const LAYOUTS: Record<FieldLayout, [number, number, number][]> = {
  crown: [[0.1, 0.08, 1.05], [0.94, 0.2, 0.95], [0.6, 0.62, 1.05], [0.06, 0.98, 0.95]],
  diagonal: [[0.02, 0.04, 1.05], [0.4, 0.36, 0.9], [0.74, 0.68, 0.95], [1.0, 1.0, 1.05]],
  horizon: [[0.0, 0.5, 1.0], [1.0, 0.44, 1.0], [0.5, 0.0, 0.95], [0.5, 1.02, 1.0]],
  corners: [[0.0, 0.0, 1.05], [1.0, 0.04, 0.95], [0.02, 1.0, 0.95], [1.0, 0.96, 1.05]],
  column: [[0.5, 0.0, 1.05], [0.14, 0.36, 0.9], [0.86, 0.66, 0.9], [0.5, 1.0, 1.05]],
};

const TAU = Math.PI * 2;

/** The colour fields: layered radial gradients over the base (no blur). They
 * orbit slowly, and travel a little across every cut. */
const Fields: React.FC<{ look: GlassLook; f: number; starts: number[]; cam: { x: number; y: number } }> = ({ look, f, starts, cam }) => {
  const pal = look.palette;
  const anchors = LAYOUTS[look.fieldLayout];
  const n = starts.length - 1;
  const offsetOf = (scene: number, k: number): [number, number] =>
    scene <= 0 ? [0, 0] : [(hash(look.kindSalt + 11 + k * 13, scene) - 0.5) * 2 * 240, (hash(look.kindSalt + 53 + k * 29, scene) - 0.5) * 2 * 320];
  const layers = anchors.map(([ax, ay, s], k) => {
    let ox = 0;
    let oy = 0;
    for (let j = 1; j < n; j++) {
      const t = travel(f, starts[j] - 8, starts[j] + U * 2 - 6);
      if (t <= 0) break;
      const a = offsetOf(j - 1, k);
      const b = offsetOf(j, k);
      ox += (b[0] - a[0]) * t;
      oy += (b[1] - a[1]) * t;
    }
    const ph = look.fieldPhase + k * 0.23;
    const x = ax * SAFE.W + ox + (70 + 20 * k) * Math.sin(TAU * (f / (380 + 70 * k) + ph)) - cam.x * 0.3;
    const y = ay * SAFE.H + oy + (100 + 15 * k) * Math.cos(TAU * (f / (460 + 55 * k) + ph)) - cam.y * 0.3;
    const rx = 880 * s;
    const ry = 1020 * s;
    const c = pal.fields[k % pal.fields.length];
    const a = pal.fieldAlpha;
    return `radial-gradient(ellipse ${rx.toFixed(0)}px ${ry.toFixed(0)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, ${rgba(c, a)} 0%, ${rgba(c, a * 0.9)} 16%, ${rgba(c, a * 0.62)} 40%, ${rgba(c, a * 0.28)} 66%, ${rgba(c, 0)} 100%)`;
  });
  return <AbsoluteFill style={{ backgroundColor: pal.base, backgroundImage: layers.join(", ") }} />;
};

const cutOf = (look: GlassLook, boundary: number): CutKind => look.cutPool[Math.min(look.cutPool.length - 1, Math.floor(hash(look.kindSalt + 101, boundary) * look.cutPool.length))];

/** Scene wrapper: moves a scene in over its first unit and out over its tail. */
const makeWrap = (look: GlassLook): React.FC<SceneWrapProps> => {
  const Wrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
    const f = useCurrentFrame();
    let opacity = 1;
    let scale = 1;
    let y = 0;
    let blur = 0;
    if (index > 0 && f < U + 1) {
      const kind = cutOf(look, index);
      const p = arrive(f, 0, U);
      if (kind === "push") {
        scale *= 1.05 - 0.05 * p;
        opacity *= arrive(f, 0, 9);
      } else if (kind === "lift") {
        y += 44 * (1 - p);
        opacity *= arrive(f, 0, 9);
      } else {
        scale *= 1.016 - 0.016 * p;
        opacity *= arrive(f, 1, 10);
      }
    }
    if (!last && f >= beat.dur) {
      const kind = cutOf(look, index + 1);
      const t = travel(f, beat.dur, beat.dur + TAIL);
      // Clears a little ahead of its travel, so two scenes' type is never
      // legible at once.
      opacity *= 1 - travel(f, beat.dur, beat.dur + TAIL - 3);
      if (kind === "push") scale *= 1 - 0.07 * t;
      else if (kind === "lift") {
        y -= 48 * t;
        scale *= 1 - 0.03 * t;
      } else {
        blur = 12 * t;
        scale *= 1 + 0.02 * t;
      }
    }
    const moved = Math.abs(scale - 1) > 0.0002 || Math.abs(y) > 0.01;
    return (
      <AbsoluteFill
        style={{
          opacity: opacity < 0.999 ? clamp(opacity) : undefined,
          transform: moved ? `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})` : undefined,
          filter: blur > 0.25 ? `blur(${Math.min(12, blur).toFixed(2)}px)` : undefined,
        }}
      >
        {children}
      </AbsoluteFill>
    );
  };
  return Wrap;
};

/** Top chrome: the channel mark on the left, progress on the right. Kept out
 * of the centre of the band, where the host draws its chips. */
const Chrome: React.FC<{ look: GlassLook; beats: Beat[]; starts: number[] }> = ({ look, beats, starts }) => {
  const k = useKit(look);
  const { pal, f } = k;
  const n = beats.length;
  const total = Math.max(1, starts[n]);
  const active = activeIndex(starts, f);
  const local = clamp((f - starts[active]) / Math.max(1, beats[active]?.dur ?? 1));
  const mark = fitOne(k, "caps", CHANNEL_NAME, 260, 21);
  const pill: React.CSSProperties = { borderRadius: 999, background: glassFill(pal, "neutral", pal.glass, 0.7), ...glassEdge(pal, 0, true) };
  const grad = `linear-gradient(90deg, ${pal.accent2}, ${pal.accent})`;
  const quiet = rgba(pal.ink, pal.dark ? 0.3 : 0.26);
  const pad2 = (v: number) => String(v).padStart(2, "0");
  const count = fitOne(k, "caps", `${pad2(active + 1)} / ${pad2(n)}`, 200, 21);
  return (
    <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 148, height: 46, display: "flex", alignItems: "center", justifyContent: "space-between", pointerEvents: "none" }}>
      <div style={{ ...pill, display: "flex", alignItems: "center", gap: 12, padding: "0 20px", height: 46 }}>
        <div style={{ width: 12, height: 12, borderRadius: 6, background: `linear-gradient(135deg, ${pal.accent}, ${pal.accent2})`, boxShadow: `0 0 12px ${rgba(pal.accent, 0.7)}` }} />
        <div style={{ ...typeCss(mark.spec, mark.size), color: pal.ink }}>{mark.text}</div>
      </div>
      {look.chrome === "dots" && n > 1 && n <= 12 && (
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          {beats.map((_, i) =>
            i === active ? (
              <div key={i} style={{ width: 44, height: 10, borderRadius: 5, background: quiet, overflow: "hidden" }}>
                <div style={{ width: `${(local * 100).toFixed(2)}%`, height: "100%", borderRadius: 5, background: grad }} />
              </div>
            ) : (
              <div key={i} style={{ width: 10, height: 10, borderRadius: 5, background: i < active ? rgba(pal.ink, pal.dark ? 0.8 : 0.7) : quiet }} />
            ),
          )}
        </div>
      )}
      {(look.chrome === "rail" || (look.chrome === "dots" && n > 12)) && (
        <div style={{ width: 210, height: 8, borderRadius: 4, background: quiet, overflow: "hidden" }}>
          <div style={{ width: `${((f / total) * 100).toFixed(2)}%`, height: "100%", borderRadius: 4, background: grad }} />
        </div>
      )}
      {look.chrome === "count" && (
        <div style={{ ...pill, display: "flex", alignItems: "center", padding: "0 20px", height: 46 }}>
          <div style={{ ...typeCss(count.spec, count.size), color: pal.ink, fontVariantNumeric: "tabular-nums" }}>{count.text}</div>
        </div>
      )}
    </div>
  );
};

export const Stage: React.FC<StageProps<GlassLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const pal = look.palette;
  const Wrap = React.useMemo(() => makeWrap(look), [look]);
  // Slow camera drift, a few pixels over many seconds.
  const amp = 10 * look.depth;
  const cam = {
    x: amp * Math.sin(TAU * (f / 430 + look.fieldPhase)),
    y: amp * 1.2 * Math.sin(TAU * (f / 570 + look.fieldPhase * 0.6 + 0.2)),
  };
  return (
    <AbsoluteFill style={{ backgroundColor: pal.base, overflow: "hidden" }}>
      <Fields look={look} f={f} starts={starts} cam={cam} />
      <CamContext.Provider value={cam}>
        <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={TAIL} Wrap={Wrap} />
      </CamContext.Provider>
      <Chrome look={look} beats={beats} starts={starts} />
      {captions}
    </AbsoluteFill>
  );
};
