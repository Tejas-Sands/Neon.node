// ============================================================================
// ExplainerVideo — the "motion-explainer" format pack's composition.
// ----------------------------------------------------------------------------
// Rendered by Main.tsx when theme.formatPack === "motion-explainer"; every
// other pack never reaches this file. Same props contract as Main (scenes
// with post-TTS durations, word-timed subtitles, one voiceover track), but a
// different film: no stock media — instrument-panel HUD, slammed display
// type, number tickers, drawn icons, cards, checklists and a particle hero,
// cut on hard glitch/flash/punch/bar transitions.
//
// Template + randomness: the scene planner (scenes.tsx) maps each script
// scene to a beat kind from its own data; deriveExplainerLook(seed) picks
// palette, fonts, glitch flavor, background, hero object, HUD, entrance
// style, cut pool and caption style, so every video differs while all of
// them read as one show.
//
// Cover rule (AI_CONTEXT §4.19): frame 0 is the reel cover — scene 0 enters
// with a negative offset so the hook is already landed at frame 0, and no
// cut treatment ever plays on the first boundary.
// ============================================================================
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "./captions";
import { getDisplayFont, getMonoFont } from "./fonts";
import { DotMatrix, Flash, FxDefs, Grain, GridFloor, Scanlines, Starfield, TopoRings, Vignette } from "./fx";
import { Hud, hitEnv } from "./kit";
import { CHANNEL_NAME, deriveExplainerLook, hash, type CutKind } from "./look";
import { ExplainerScene, planBeats, type SceneData } from "./scenes";

export const MOTION_EXPLAINER_PACK = "motion-explainer";

type Word = { text: string; start: number; end: number };

const HOOK_ENTER = -9;

const Background: React.FC<{ look: ReturnType<typeof deriveExplainerLook>; warp: number; seed: number }> = ({ look, warp, seed }) => {
  const pal = look.palette;
  const bg = look.bg;
  return (
    <>
      <AbsoluteFill style={{ background: `radial-gradient(90% 60% at 50% 42%, ${pal.panel} 0%, ${pal.bg} 70%)` }} />
      {(bg === "starfield" || bg === "star-grid") && <Starfield color={pal.hud} warp={warp} seed={seed} />}
      {(bg === "grid" || bg === "star-grid") && <GridFloor color={pal.hud} opacity={bg === "grid" ? 0.32 : 0.22} />}
      {bg === "grid" && <Starfield color={pal.hud} warp={warp * 0.6} seed={seed} count={120} />}
      {bg === "dots" && <DotMatrix color={pal.hud} seed={seed} />}
      {bg === "topo" && <TopoRings color={pal.hud} seed={seed} />}
    </>
  );
};

/** Whole-frame glitch (RGB split + slices) for glitch cuts. */
const FrameGlitch: React.FC<{ amt: number; children: React.ReactNode; look: ReturnType<typeof deriveExplainerLook> }> = ({ amt, children, look }) => {
  const f = useCurrentFrame();
  // The base layer is always the same element at the same tree position, so
  // scenes never remount when the glitch layers come and go.
  const a = Math.min(1.2, amt);
  const on = a >= 0.02;
  const off = 6 + 24 * a;
  const tick = Math.floor(f / 2);
  const slices = on
    ? Array.from({ length: look.glitch === "slice" ? 8 : 5 }, (_, i) => {
        const top = hash(tick * 31 + i * 7, look.kindSalt) * 100;
        const h = 2 + hash(tick * 17 + i, 3) * 12;
        return { top, h, dx: (hash(tick + i * 5, 11) - 0.5) * 200 * a };
      })
    : [];
  return (
    <AbsoluteFill>
      {on && (
        <AbsoluteFill style={{ transform: `translateX(${-off}px)`, mixBlendMode: "screen", filter: "url(#exToRed)", opacity: 0.85 }}>{children}</AbsoluteFill>
      )}
      {on && (
        <AbsoluteFill style={{ transform: `translateX(${off}px)`, mixBlendMode: "screen", filter: "url(#exToCyan)", opacity: 0.85 }}>{children}</AbsoluteFill>
      )}
      <AbsoluteFill style={{ mixBlendMode: on ? "normal" : undefined }}>{children}</AbsoluteFill>
      {slices.map((s, i) => (
        <AbsoluteFill key={i} style={{ clipPath: `inset(${s.top}% 0 ${Math.max(0, 100 - s.top - s.h)}% 0)`, transform: `translateX(${s.dx}px)` }}>
          {children}
        </AbsoluteFill>
      ))}
    </AbsoluteFill>
  );
};

export const ExplainerVideo: React.FC<{
  scenes: SceneData[];
  subtitles?: Word[];
  voiceoverSrc: string;
  musicSrc?: string;
  seed: number;
  beatFrames?: number;
  /** Chips (series / follow) rendered by Main — the single follow-ask lives there. */
  overlay?: React.ReactNode;
}> = ({ scenes, subtitles, voiceoverSrc, musicSrc, seed, beatFrames, overlay }) => {
  const f = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const look = React.useMemo(() => deriveExplainerLook(seed >>> 0), [seed]);
  const display = React.useMemo(() => getDisplayFont(look.display), [look.display]);
  const mono = React.useMemo(() => getMonoFont(look.mono), [look.mono]);
  const beats = React.useMemo(() => planBeats(scenes, look), [scenes, look]);
  const pal = look.palette;

  const starts = React.useMemo(() => {
    const s = [0];
    for (const sc of scenes) s.push(s[s.length - 1] + sc.durationInFrames);
    return s;
  }, [scenes]);
  const total = starts[scenes.length];
  const active = Math.max(0, starts.findIndex((_, i) => i < scenes.length && f < starts[i + 1]));
  const boundaries = starts.slice(1, -1);
  const cutOf = (i: number): CutKind => look.cutPool[Math.floor(hash(look.kindSalt + 101, i) * look.cutPool.length)];

  // Global envelopes from the cut list.
  const flashHits = boundaries.filter((_, i) => cutOf(i + 1) === "flash");
  const sinceCut = Math.min(...boundaries.map((b) => (f >= b ? f - b : Infinity)), Infinity);
  const toCut = Math.min(...boundaries.map((b) => (f < b ? b - f : Infinity)), Infinity);
  const cutIdx = boundaries.findIndex((b) => f >= b && f - b < 12) + 1; // 1-based scene index just entered
  const nextIdx = boundaries.findIndex((b) => f < b && b - f <= 4) + 1;
  const kindIn = cutIdx > 0 ? cutOf(cutIdx) : null;
  const kindOut = nextIdx > 0 ? cutOf(nextIdx) : null;

  const glitchAmt =
    (kindIn === "glitch" ? Math.exp(-sinceCut * 0.35) * 0.9 : 0) + (kindOut === "glitch" ? (1 - toCut / 5) * 0.6 : 0);
  const punchScale =
    (kindIn === "punch" ? interpolate(sinceCut, [0, 8], [1.12, 1], { extrapolateRight: "clamp" }) : 1) *
    (kindOut === "punch" ? interpolate(toCut, [0, 4], [1.06, 1], { extrapolateRight: "clamp" }) : 1);
  const hookWarp = active === 0 ? 0.25 + 0.75 * Math.exp(-f * 0.05) : 0;
  const warp = Math.max(0.12, hookWarp, Number.isFinite(sinceCut) ? Math.exp(-sinceCut * 0.12) * 0.6 : 0);
  const pulse = beatFrames ? Math.exp(-((f % beatFrames) / beatFrames) * 6) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: pal.bg, overflow: "hidden" }}>
      <FxDefs />
      {voiceoverSrc && <Audio src={voiceoverSrc} volume={1} />}
      {musicSrc && <Audio src={musicSrc} volume={0.18} loop />}

      {/* Audio lives OUTSIDE the glitch layers (which duplicate their
          children) so no sound ever doubles during a glitch cut. */}
      {scenes.map((scene, i) => (
        <Sequence key={`sfx${i}`} from={starts[i]} durationInFrames={scene.durationInFrames} layout="none">
          {/* Sound design: impact under the hook, riser into the first
              cut, a whoosh under every later cut, a tick when tickers
              lock, a pop when a stamp lands. */}
          {i === 0 ? (
            <>
              <Audio src={staticFile("sfx/impact.wav")} volume={0.5} />
              <Sequence from={Math.max(0, scene.durationInFrames - 18)} layout="none">
                <Audio src={staticFile("sfx/riser.wav")} volume={0.35} />
              </Sequence>
            </>
          ) : (
            <Audio src={staticFile("sfx/whoosh.wav")} volume={0.22} />
          )}
          {beats[i].kind === "ticker" && (
            <Sequence from={Math.min(Math.round(scene.durationInFrames * 0.35), 42) + 6} layout="none">
              <Audio src={staticFile("sfx/tick.wav")} volume={0.3} />
            </Sequence>
          )}
          {beats[i].kind === "stamp" && (
            <Sequence from={12} layout="none">
              <Audio src={staticFile("sfx/pop.wav")} volume={0.35} />
            </Sequence>
          )}
          {beats[i].kind === "logo" && (
            <Sequence from={16} layout="none">
              <Audio src={staticFile("sfx/sting.wav")} volume={0.4} />
            </Sequence>
          )}
        </Sequence>
      ))}

      <Background look={look} warp={warp} seed={seed} />

      <FrameGlitch amt={glitchAmt} look={look}>
        <AbsoluteFill style={{ transform: `scale(${punchScale})` }}>
          {scenes.map((scene, i) => (
            <Sequence key={i} from={starts[i]} durationInFrames={scene.durationInFrames} layout="none">
              <AbsoluteFill>
                <ExplainerScene
                  scene={scene}
                  beat={beats[i]}
                  index={i}
                  total={scenes.length}
                  look={look}
                  display={display}
                  mono={mono}
                  dur={scene.durationInFrames}
                  beatFrames={beatFrames}
                  enterAt={i === 0 ? HOOK_ENTER : 0}
                />
              </AbsoluteFill>
            </Sequence>
          ))}
        </AbsoluteFill>
      </FrameGlitch>

      {/* Bars cut: three accent bars sweep across the boundary. */}
      {boundaries.map((b, k) =>
        cutOf(k + 1) === "bars" && f >= b - 6 && f < b + 8 ? (
          <AbsoluteFill key={`bars${k}`} style={{ pointerEvents: "none" }}>
            {[0, 1, 2].map((j) => {
              const t = (f - (b - 6) - j * 1.5) / 12;
              return (
                <div key={j} style={{ position: "absolute", top: `${18 + j * 26}%`, height: `${9 - j * 2}%`, left: 0, width: "100%",
                  background: j === 1 ? pal.ink : pal.accent, opacity: 0.9,
                  transform: `translateX(${interpolate(t, [0, 1], [-110, 110], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}%)` }} />
              );
            })}
          </AbsoluteFill>
        ) : null,
      )}

      <Flash hits={flashHits} color={pal.ink} />

      <Hud label={beats[active]?.label ?? ""} channel={CHANNEL_NAME} style={look.hud} pal={pal} mono={mono} fps={fps} pulse={pulse} />

      {/* Thin progress rail along the bottom edge — reads as an instrument. */}
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 5, width: `${(f / Math.max(1, total)) * 100}%`, background: pal.accent, opacity: 0.85 }} />

      {subtitles && subtitles.length > 0 && <Captions subtitles={subtitles} pal={pal} style={look.caption} mono={mono} display={display} />}

      <Scanlines opacity={0.05 * look.texture} />
      <Grain opacity={0.08 * look.texture} />
      <Vignette strength={0.7} />

      {/* Hook beat-pulse frame tint (subtle, never a flash). */}
      {active === 0 && height > 0 && (
        <AbsoluteFill style={{ pointerEvents: "none", boxShadow: `inset 0 0 ${120 + hitEnv(f, [0], 0.08) * 120}px ${pal.alert}33` }} />
      )}

      {overlay}
    </AbsoluteFill>
  );
};
