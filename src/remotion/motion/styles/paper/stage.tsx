// styles/paper/stage.tsx — the Paper style's stage.
//
// Every scene is its own SHEET of paper: stock, mottle, a halftone field, a
// running head (channel name and folio) and the scene printed on it, with
// grain over the lot. Sheets sit on a desk. A cut is something done to a
// sheet by hand, on twos:
//   slide  the next sheet is laid over the current one
//   tear   the current sheet is ripped in two and pulled away
//   fold   the current sheet is folded shut toward its left edge
// The outgoing sheet stays mounted for TAIL frames (SceneTrack `tail`), so
// both sheets are on screen through the cut. Nothing plays at frame 0.
//
// Captions are rendered once, outside every sheet, so no cut moves them.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { rgba } from "../../engine/color";
import { faceCss } from "../../engine/fonts";
import { hash } from "../../engine/rng";
import { CHANNEL_NAME, SAFE } from "../../engine/safe";
import { SceneTrack, type SceneWrapProps } from "../../engine/SceneTrack";
import { EASE, prog } from "../../engine/timeline";
import type { Beat, StageProps } from "../../engine/types";
import { GRAIN_DARK, GRAIN_LIGHT, MOTTLE, ent, facesOf, halftoneUri, two, wob } from "./kit";
import { cutInto, type PaperLook } from "./look";

/** Frames a cut takes (seven steps on twos). */
export const TAIL = 14;

const W = SAFE.W;
const H = SAFE.H;

const LookCtx = React.createContext<PaperLook | null>(null);

// ---------------------------------------------------------------------------
// The sheet
// ---------------------------------------------------------------------------
const HalftoneField: React.FC<{ look: PaperLook }> = ({ look }) => {
  const pal = look.palette;
  switch (look.halftone) {
    case "foot": {
      const uri = halftoneUri(`foot-${pal.name}`, W, 470, 17, pal.accent, (_u, v) => 0.62 * Math.pow(v, 1.7));
      return <div style={{ position: "absolute", left: 0, top: H - 470, width: W, height: 470, backgroundImage: uri, opacity: 0.7 }} />;
    }
    case "edge": {
      const uri = halftoneUri(`edge-${pal.name}`, 150, H, 15, pal.accent, (u, v) => 0.55 * Math.pow(1 - u, 1.6) * (0.55 + 0.45 * Math.sin(v * Math.PI)));
      return <div style={{ position: "absolute", left: 0, top: 0, width: 150, height: H, backgroundImage: uri, opacity: 0.7 }} />;
    }
    case "corner": {
      const uri = halftoneUri(`corner-${pal.name}`, 600, 600, 17, pal.ink, (u, v) => 0.5 * Math.pow(Math.max(0, 1 - Math.hypot(1 - u, v) / 0.95), 1.5));
      return <div style={{ position: "absolute", right: 0, top: 0, width: 600, height: 600, backgroundImage: uri, opacity: 0.2 }} />;
    }
    default: {
      const uri = halftoneUri(`head-${pal.name}`, W, 300, 17, pal.ink, (_u, v) => 0.5 * Math.pow(1 - v, 1.8));
      return <div style={{ position: "absolute", left: 0, top: 0, width: W, height: 300, backgroundImage: uri, opacity: 0.2 }} />;
    }
  }
};

/** Printer's furniture: crop marks, an ink bar, and on inside pages the
 * running head. The folio is the scene index and total — the only numerals
 * the chrome prints. */
const Furniture: React.FC<{ look: PaperLook; beat: Beat }> = ({ look, beat }) => {
  const pal = look.palette;
  const { label } = facesOf(look);
  const front = beat.kind === "hook" || beat.kind === "logo";
  const mark = rgba(pal.ink, 0.55);
  const head: React.CSSProperties = {
    position: "absolute",
    top: 146,
    whiteSpace: "nowrap",
    fontSize: 24,
    lineHeight: "30px",
    letterSpacing: "0.16em",
    ...faceCss(label),
    color: pal.ink,
  };
  const crop = (x: number, y: number, sx: number, sy: number, key: string) => (
    <React.Fragment key={key}>
      <div style={{ position: "absolute", left: sx > 0 ? x : x - 30, top: y, width: 30, height: 2, background: mark }} />
      <div style={{ position: "absolute", left: x, top: sy > 0 ? y : y - 30, width: 2, height: 30, background: mark }} />
    </React.Fragment>
  );
  return (
    <>
      {crop(40, 44, 1, 1, "tl")}
      {crop(W - 40, 44, -1, 1, "tr")}
      {crop(40, H - 44, 1, -1, "bl")}
      {crop(W - 40, H - 44, -1, -1, "br")}
      {!front && <div style={{ ...head, left: SAFE.side }}>{CHANNEL_NAME}</div>}
      <div style={{ ...head, right: SAFE.side }}>
        {beat.index + 1}
        <span style={{ opacity: 0.55 }}> / </span>
        {beat.total}
      </div>
      <div style={{ position: "absolute", left: SAFE.side, right: SAFE.side, top: 190, height: 2, background: pal.ink }} />
      <div style={{ position: "absolute", left: SAFE.side, top: H - 96, display: "flex", gap: 6 }}>
        {[pal.ink, pal.accent, pal.marker].map((c, i) => (
          <div key={i} style={{ width: 26, height: 26, background: c, boxShadow: `inset 0 0 0 1.5px ${mark}` }} />
        ))}
      </div>
    </>
  );
};

const Sheet: React.FC<{ look: PaperLook; beat: Beat; children: React.ReactNode }> = ({ look, beat, children }) => {
  const pal = look.palette;
  return (
    <AbsoluteFill style={{ backgroundColor: pal.paper, overflow: "hidden" }}>
      <AbsoluteFill style={{ backgroundImage: MOTTLE, backgroundSize: "900px 900px", opacity: 0.16 }} />
      <HalftoneField look={look} />
      <Furniture look={look} beat={beat} />
      {children}
      <AbsoluteFill style={{ backgroundImage: GRAIN_DARK, backgroundSize: "320px 320px", opacity: 0.26, pointerEvents: "none" }} />
      <AbsoluteFill style={{ backgroundImage: GRAIN_LIGHT, backgroundSize: "280px 280px", opacity: 0.22, pointerEvents: "none" }} />
      <AbsoluteFill style={{ boxShadow: `inset 0 0 150px ${rgba(pal.ink, 0.13)}`, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Cuts. `out` counts frames past the outgoing scene's end; its steps are
// taken from the boundary so both sheets move on the same twos.
// ---------------------------------------------------------------------------
const outProg = (out: number) => prog(two(out), 0, TAIL, EASE.inOut);

/** The sheet ripped across and pulled apart. */
const TearAway: React.FC<{ out: number; salt: number; look: PaperLook; children: React.ReactNode }> = ({ out, salt, look, children }) => {
  const p = outProg(out);
  const geo = React.useMemo(() => {
    const n = 28;
    const yl = 0.36 + hash(salt, 1) * 0.22;
    const yr = yl + (hash(salt, 2) - 0.5) * 0.26;
    const line: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const jag = (hash(salt, 10 + i) - 0.5) * 0.02 + (hash(salt, 60 + Math.floor(i / 5)) - 0.5) * 0.018;
      line.push([t, yl + (yr - yl) * t + (i === 0 || i === n ? 0 : jag)]);
    }
    const pc = (q: [number, number]) => `${(q[0] * 100).toFixed(2)}% ${(q[1] * 100).toFixed(2)}%`;
    const top = `polygon(0% 0%,100% 0%,${[...line].reverse().map(pc).join(",")})`;
    const bottom = `polygon(${line.map(pc).join(",")},100% 100%,0% 100%)`;
    const edge = line.map((q) => `${(q[0] * W).toFixed(1)},${(q[1] * H).toFixed(1)}`).join(" ");
    return { top, bottom, edge };
  }, [salt]);
  const wobble = wob(out, salt, 0.8 * look.jitter) * (p > 0 && p < 1 ? 1 : 0);
  const pieces = [
    { clip: geo.bottom, tf: `translate(${(p * 50).toFixed(1)}px, ${(p * 1330).toFixed(1)}px) rotate(${(p * 5 + wobble).toFixed(2)}deg)`, origin: "100% 100%" },
    { clip: geo.top, tf: `translate(${(-p * 70).toFixed(1)}px, ${(-p * 1180).toFixed(1)}px) rotate(${(-p * 7 - wobble).toFixed(2)}deg)`, origin: "0% 0%" },
  ];
  return (
    <AbsoluteFill style={{ zIndex: 30 }}>
      {pieces.map((pc, i) => (
        <AbsoluteFill key={i} style={{ transform: pc.tf, transformOrigin: pc.origin }}>
          {p > 0 && <AbsoluteFill style={{ clipPath: pc.clip, background: "rgba(0,0,0,0.28)", transform: `translate(0px, ${(6 + p * 22).toFixed(0)}px)` }} />}
          <AbsoluteFill style={{ clipPath: pc.clip }}>
            {children}
            <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
              <polyline points={geo.edge} fill="none" stroke={look.palette.card} strokeWidth={p > 0 ? 12 : 0} strokeLinejoin="round" />
            </svg>
          </AbsoluteFill>
        </AbsoluteFill>
      ))}
    </AbsoluteFill>
  );
};

/** The sheet folded shut toward its left edge: two halves, one valley crease. */
const FoldAway: React.FC<{ out: number; children: React.ReactNode }> = ({ out, children }) => {
  const p = outProg(out);
  const th = p * 90;
  const cos = Math.cos((th * Math.PI) / 180);
  const sin = Math.sin((th * Math.PI) / 180);
  const half: React.CSSProperties = { position: "absolute", top: 0, width: W / 2, height: H, overflow: "hidden" };
  const full: React.CSSProperties = { position: "absolute", top: 0, width: W, height: H };
  return (
    <AbsoluteFill style={{ zIndex: 30, perspective: 2600 }}>
      {/* Shadow the closing sheet throws on the one beneath. */}
      <div style={{ position: "absolute", left: 0, top: 0, width: W * cos + 70, height: H, background: `linear-gradient(90deg, rgba(0,0,0,${(0.3 * (1 - p)).toFixed(3)}) 80%, rgba(0,0,0,0) 100%)`, opacity: p > 0 ? 1 : 0 }} />
      <div style={{ ...half, left: 0, transformOrigin: "0% 50%", transform: `rotateY(${th.toFixed(2)}deg)` }}>
        <div style={{ ...full, left: 0 }}>{children}</div>
        <div style={{ position: "absolute", inset: 0, background: `linear-gradient(90deg, rgba(0,0,0,${(0.08 * sin).toFixed(3)}) 0%, rgba(0,0,0,${(0.5 * sin).toFixed(3)}) 100%)` }} />
      </div>
      <div style={{ ...half, left: W / 2, transformOrigin: "100% 50%", transform: `translateX(${(-W * (1 - cos)).toFixed(1)}px) rotateY(${(-th).toFixed(2)}deg)` }}>
        <div style={{ ...full, left: -W / 2 }}>{children}</div>
        <div style={{ position: "absolute", inset: 0, background: `linear-gradient(90deg, rgba(0,0,0,${(0.42 * sin).toFixed(3)}) 0%, rgba(255,255,255,${(0.1 * sin).toFixed(3)}) 100%)` }} />
      </div>
    </AbsoluteFill>
  );
};

const PageWrap: React.FC<SceneWrapProps> = ({ index, beat, last, children }) => {
  const look = React.useContext(LookCtx);
  const f = useCurrentFrame();
  if (!look) return <>{children}</>;
  const kIn = index > 0 ? cutInto(look, index) : null;
  const kOut = last ? null : cutInto(look, index + 1);
  const out = f - beat.dur;
  const sheet = (
    <Sheet look={look} beat={beat}>
      {children}
    </Sheet>
  );
  const salt = look.kindSalt + index * 97;

  if (out >= 0 && kOut === "tear") {
    return (
      <TearAway out={out} salt={salt} look={look}>
        {sheet}
      </TearAway>
    );
  }
  if (out >= 0 && kOut === "fold") return <FoldAway out={out}>{sheet}</FoldAway>;

  let transform: string | undefined;
  let shade = 0;
  let shadow: string | undefined;
  let z = 10;
  if (out >= 0 && kOut === "slide") {
    // Held under the sheet being laid over it: nudged aside and shaded.
    const p = outProg(out);
    transform = look.slideFrom === "right" ? `translate(${(-p * 90).toFixed(1)}px, 0px)` : `translate(0px, ${(-p * 120).toFixed(1)}px)`;
    shade = p * 0.24;
  } else if (kIn === "slide" && f < TAIL + 2) {
    const p = ent(f, 0, TAIL);
    const dx = look.slideFrom === "right" ? (1 - p) * (W + 40) : 0;
    const dy = look.slideFrom === "bottom" ? (1 - p) * (H + 40) : 0;
    const rot = (1 - p) * ((hash(salt, 3) - 0.5) * 2.2 + wob(f, salt, 0.5 * look.jitter));
    transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
    shadow = `0 0 70px rgba(0,0,0,${(0.42 * (1 - p)).toFixed(3)})`;
    z = 20;
  }
  return (
    <AbsoluteFill style={{ zIndex: z, transform, boxShadow: shadow }}>
      {sheet}
      {shade > 0 && <AbsoluteFill style={{ background: look.palette.ink, opacity: shade }} />}
    </AbsoluteFill>
  );
};

export const Stage: React.FC<StageProps<PaperLook>> = ({ look, beats, starts, renderScene, captions }) => (
  <AbsoluteFill style={{ backgroundColor: look.palette.desk, overflow: "hidden" }}>
    <LookCtx.Provider value={look}>
      <SceneTrack beats={beats} starts={starts} renderScene={renderScene} tail={TAIL} Wrap={PageWrap} />
    </LookCtx.Provider>
    {captions}
  </AbsoluteFill>
);
