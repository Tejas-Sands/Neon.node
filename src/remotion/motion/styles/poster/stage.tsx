// styles/poster/stage.tsx — the Poster style's stage: flat colour fields,
// a masthead, and the one transition family (full-frame colour-block wipes).
//
// The stage itself paints almost nothing. Every scene paints its own Field
// (ground + masthead in that scene's scheme), and the stage wipes the new
// scene's field over the old one: so the cut IS the colour change. A bar of
// the palette's remaining colour leads the wipe across the frame.
//
// Cover rule: scene 0 is never wiped in; frame 0 is the settled hook.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { activeIndex, prog } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { CapLine, LABEL_TRACK, RULE, Slab, W, X0, ease, emW, facesOf } from "./kit";
import { WIPE, captionScheme, liveScheme, schemeFor, type PosterLook, type Scheme } from "./look";

/** Scene start frames, so a scene can turn its local frame into progress. */
export const StageCtx = React.createContext<{ starts: number[] }>({ starts: [0, 1] });
/** The scheme the caption block is drawn in on this frame. */
export const LiveCtx = React.createContext<Scheme | null>(null);

const pad2 = (n: number) => String(n).padStart(2, "0");

// ---------------------------------------------------------------------------
// Masthead — channel name, scene n/N and a progress rule, above the host's
// chip band (y 205-265) and out of its centre. Chrome, not content.
// ---------------------------------------------------------------------------
const MAST_Y = 122;
const MAST_SIZE = 26;

const Masthead: React.FC<{ s: Scheme; look: PosterLook; beat: Beat; bare?: boolean }> = ({ s, look, beat, bare }) => {
  const f = useCurrentFrame();
  const { starts } = React.useContext(StageCtx);
  const { label } = facesOf(look);
  const total = Math.max(1, starts[starts.length - 1]);
  const done = Math.min(1, Math.max(0, ((starts[beat.index] ?? 0) + f) / total));
  const capH = label.m.cap * MAST_SIZE;
  const count = `${pad2(beat.index + 1)}/${pad2(beat.total)}`;
  const countW = Math.ceil(emW(count, label, LABEL_TRACK) * MAST_SIZE);
  const ruleY = Math.round(MAST_Y + capH + 18);
  return (
    <>
      {!bare && (
        <div style={{ position: "absolute", left: X0, top: MAST_Y }}>
          <CapLine text={CHANNEL_NAME} f={label} size={MAST_SIZE} color={s.ink} width={W / 2} tracking={LABEL_TRACK} />
        </div>
      )}
      <div style={{ position: "absolute", left: X0 + W - countW, top: MAST_Y }}>
        <CapLine text={count} f={label} size={MAST_SIZE} color={s.ink} width={countW} align="right" tracking={LABEL_TRACK} />
      </div>
      <div style={{ position: "absolute", left: X0, top: ruleY + (RULE - 2) / 2, width: W, height: 2, background: s.ink }} />
      <div style={{ position: "absolute", left: X0, top: ruleY, width: W, height: RULE }}>
        <Slab color={s.ink} p={done} from="left" />
      </div>
    </>
  );
};

/** One flat field: the ground, whatever the scene puts on it, the masthead.
 * A scene that inverts mid-way draws a second Field over the first. */
export const Field: React.FC<{ s: Scheme; look: PosterLook; beat: Beat; bare?: boolean; children?: React.ReactNode }> = ({ s, look, beat, bare, children }) => (
  <AbsoluteFill style={{ backgroundColor: s.ground, overflow: "hidden" }}>
    {children}
    <Masthead s={s} look={look} beat={beat} bare={bare} />
  </AbsoluteFill>
);

// ---------------------------------------------------------------------------
// Wipe — uncover a full-frame layer from an edge (or outward from a centre
// line), led by a bar of flat colour.
// ---------------------------------------------------------------------------
export type WipeDir = "left" | "right" | "top" | "bottom" | "bandH" | "bandV";

const BAR = 132;

const clipOf = (p: number, dir: WipeDir): string | undefined => {
  if (p >= 1) return undefined;
  const r = `${((1 - p) * 100).toFixed(3)}%`;
  const h = `${((1 - p) * 50).toFixed(3)}%`;
  switch (dir) {
    case "left":
      return `inset(0 ${r} 0 0)`;
    case "right":
      return `inset(0 0 0 ${r})`;
    case "top":
      return `inset(0 0 ${r} 0)`;
    case "bottom":
      return `inset(${r} 0 0 0)`;
    case "bandH":
      return `inset(${h} 0 ${h} 0)`;
    case "bandV":
      return `inset(0 ${h} 0 ${h})`;
  }
};

const barsOf = (p: number, dir: WipeDir): React.CSSProperties[] => {
  const { W: fw, H: fh } = SAFE;
  switch (dir) {
    case "left":
      return [{ left: p * fw, top: 0, width: BAR, height: fh }];
    case "right":
      return [{ left: (1 - p) * fw - BAR, top: 0, width: BAR, height: fh }];
    case "top":
      return [{ left: 0, top: p * fh, width: fw, height: BAR }];
    case "bottom":
      return [{ left: 0, top: (1 - p) * fh - BAR, width: fw, height: BAR }];
    case "bandH":
      return [
        { left: 0, top: (fh / 2) * (1 - p) - BAR, width: fw, height: BAR },
        { left: 0, top: (fh / 2) * (1 + p), width: fw, height: BAR },
      ];
    case "bandV":
      return [
        { left: (fw / 2) * (1 - p) - BAR, top: 0, width: BAR, height: fh },
        { left: (fw / 2) * (1 + p), top: 0, width: BAR, height: fh },
      ];
  }
};

export const Wipe: React.FC<{ p: number; dir: WipeDir; bar?: string; children: React.ReactNode }> = ({ p, dir, bar, children }) => (
  <>
    {bar && p > 0 && p < 1 && barsOf(p, dir).map((st, i) => <div key={i} style={{ position: "absolute", background: bar, ...st }} />)}
    <AbsoluteFill style={{ clipPath: clipOf(p, dir), visibility: p <= 0 ? "hidden" : undefined }}>{children}</AbsoluteFill>
  </>
);

/** Progress of a full-frame wipe that starts at scene-local frame `at`. It
 * is evaluated one frame ahead, so the frame of the cut already shows the
 * new field a third of the way across. */
export const wipeP = (f: number, at: number) => prog(f, at - 1, at - 1 + WIPE, ease);

/** Direction of wipe number `k` in this video's family. */
export const wipeDir = (look: PosterLook, k: number): WipeDir => {
  const odd = k % 2 === 1;
  switch (look.wipe) {
    case "side":
      return odd ? "left" : "right";
    case "drop":
      return odd ? "top" : "bottom";
    case "turn":
      return (["left", "top", "right", "bottom"] as const)[((k % 4) + 4) % 4];
    case "band":
      return odd ? "bandH" : "bandV";
  }
};

/** The palette colour that is neither field of a wipe, to lead it; when the
 * palette has only those two, "" (a two-colour wipe needs no bar). When the
 * field does not change, the incoming ink leads so the cut is still seen. */
export const barColor = (look: PosterLook, from: Scheme, to: Scheme): string =>
  from.ground === to.ground ? to.ink : (look.colors.find((c) => c !== from.ground && c !== to.ground) ?? "");

// ---------------------------------------------------------------------------

export const Stage: React.FC<StageProps<PosterLook>> = ({ look, beats, starts, renderScene, captions }) => {
  const f = useCurrentFrame();
  const n = beats.length;
  const active = n ? Math.min(n - 1, activeIndex(starts, f)) : 0;
  const live = n ? captionScheme(look, beats[active], f - starts[active]) : schemeFor(look, 0);

  // The cut: scene i's field is wiped over scene i-1, which holds beneath it
  // for the length of the wipe (SceneTrack tail). Scene 0 is never wiped.
  const Wrap = React.useMemo(() => {
    const SceneWipe: React.FC<SceneWrapProps> = ({ index, beat, children }) => {
      const lf = useCurrentFrame();
      const p = index === 0 ? 1 : wipeP(lf, 0);
      const bar = index === 0 ? "" : barColor(look, schemeFor(look, index - 1), liveScheme(look, beat, 0));
      return (
        <Wipe p={p} dir={wipeDir(look, index)} bar={bar}>
          {children}
        </Wipe>
      );
    };
    return SceneWipe;
  }, [look]);
  const ctx = React.useMemo(() => ({ starts }), [starts]);

  return (
    <AbsoluteFill style={{ backgroundColor: schemeFor(look, 0).ground, overflow: "hidden" }}>
      <StageCtx.Provider value={ctx}>
        <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={WIPE + 2} Wrap={Wrap} />
      </StageCtx.Provider>
      <LiveCtx.Provider value={live}>{captions}</LiveCtx.Provider>
    </AbsoluteFill>
  );
};
