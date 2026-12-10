import React from "react";
import {
  AbsoluteFill,
  Series,
  Sequence,
  Loop,
  useCurrentFrame,
  interpolate,
  Audio,
  OffthreadVideo,
  spring,
  useVideoConfig,
  staticFile,
  Easing,
} from "remotion";
import { z } from "zod";
import { getProject } from "@theatre/core";
import { CompositionProps } from "../../../types/constants";
import { AnimatedText, getFontFamily, FONT_METRICS, type FontFamilyName } from "./AnimatedText";
import { HudOverlay } from "./HudOverlay";
import { SceneTransition } from "./SceneTransition";
import { SceneImpactFrame } from "./SceneImpactFrame";
import { LowerThird } from "./LowerThird";
import { ShapeAccents } from "./ShapeAccents";
import {
  deriveLook,
  derivePalette,
  deriveFinish,
  gradeFilter,
  clampAccentLuminance,
  makeRng,
  withAlpha,
  inkOn,
  shade,
  FINISH_TOKENS,
  type LookConfig,
  type Palette,
  type Finish,
} from "./looks";
import { derivePackSkin } from "./packs";
import { BRAND, BRAND_MONO } from "./brand";
import { springCfg } from "./motion";
import { fitStackScale, stackHeightAt, textWidthFor } from "./fitStack";
import {
  busynessFor,
  deriveContrastBudget,
  haloShadow,
  readableGlow,
  videoZones,
} from "./contrast";
import { deriveCutPlan, WHOOSH_CUTS, transitionOverlapFrames } from "./transitions";
import { deriveEnergy, type SceneEnergy } from "./energy";
import { framesPerBeat } from "./beat";
import { MotionVideo, STYLES, resolveStyleId } from "../motion";
import { deriveStoryMotion, sharedSubject, sharedMetric, storyCutStyle, storyMusicVolume, type StoryBeat } from "./storyMotion";
import { StoryScene } from "./StoryScene";
import { BreakingNews } from "./BreakingNews";
import { deriveMicroDetails, type MicroDetailConfig } from "./microDetails";
import { derivePolish } from "./polish";
import { PolishStack, CutCover } from "./PolishLayers";
import { derivePrism, prismSceneStrength, type PrismConfig } from "./prism";
import { PrismMedia, GiantWord, PrismFrame } from "./PrismLayers";
import {
  BarChart,
  DonutChart,
  LineChart,
  StarRating,
  GlassCard,
  ParticleBurst,
  AnimatedCursor,
  ClickRipple,
  LoadingSpinner,
  TypingField,
  AnimatedCheck,
  DrawnUnderline,
  type CursorWaypoint,
} from "./VideoFX";
import theatreState from "./theatre-state.json";

const MUSIC_MAP: Record<string, string> = {
  "ambient-tech": "ambient-tech.mp3",
  // main.py downloads the selected track to public/<track-name>.mp3 right
  // before the render, so each filename here MUST equal the track name.
  // (*.mp3 is gitignored — nothing else guarantees these files exist in CI;
  // calm-piano.mp3 in particular only exists after scenery-pipeline runs.)
  "lofi-chill": "lofi-chill.mp3",
  "cosmic-synth": "cosmic-synth.mp3",
  "none": "",
};

const theatreProject = getProject("ProductDemo", { state: theatreState });
const theatreSheet = theatreProject.sheet("Scene");
const cameraObj = theatreSheet.object("Camera", {
  scale: 1.0,
  panX: 0.0,
  panY: 0.0,
  rotation: 0.0,
});

interface ThemeProps {
  primaryColor: string;
  secondaryColor: string;
  overlayType: "grid-hud" | "particles" | "clean" | "vhs-glitch" | "fantasy-sparks" | "aurora";
  fontFamilyName: FontFamilyName;
  musicTrack?: "ambient-tech" | "lofi-chill" | "cosmic-synth" | "none";
  cameraMotion?: "ken-burns" | "pan-horizontal" | "zoom-slow" | "static" | "dynamic-zoom-rotate" | "pan-tilt" | "pulse-zoom" | "glitch-shift" | "orbit-drift" | "vertigo";
  subtitlePosition?: "top" | "center" | "bottom";
  overlayOpacity?: number;
  transitionStyle?: "crossfade" | "slide-left" | "zoom-through" | "glitch-cut" | "wipe-down" | "iris-open" | "blur-dissolve" | "scale-rotate" | "push-up" | "spin-blur" | "none";
  gradientOverlay?: "none" | "top-to-bottom" | "radial-center" | "diagonal";
  /** Per-video randomness seed (from backend session_id) driving all per-scene variety */
  seed?: number;
  /** Format-pack name (backend-set; absent on every legacy render). Pack
   *  skins key off this — e.g. list scenes render as a lettered quiz
   *  OptionGrid under "quiz-reveal". */
  formatPack?: string;
}

const defaultTheme: ThemeProps = {
  primaryColor: "#00f0ff",
  secondaryColor: "#ff007f",
  overlayType: "grid-hud",
  fontFamilyName: "Share Tech Mono",
  musicTrack: "none",
  cameraMotion: "dynamic-zoom-rotate",
  subtitlePosition: "bottom",
  overlayOpacity: 1,
  transitionStyle: "crossfade",
  gradientOverlay: "none",
};

// Per-video pool of two COMPATIBLE text animations. One video mixing eight
// unrelated text behaviors has no motion identity; the seed picks a pool and
// scenes alternate within it (an explicit per-scene textAnimation still wins).
// Typewriter / glitch-decode / wave are deliberately NOT whole-video pools —
// as a video-wide identity they read gimmicky; a scene can still request
// them via its explicit textAnimation, which always wins over the pool.
const TEXT_ANIM_POOLS: string[][] = [
  ["fade-up", "word-by-word"],
  ["slide-in", "fade-up"],
  ["blur-in", "scale-pop"],
  ["blur-in", "rise-mask"],
  ["fade-up", "blur-in"],
  ["word-by-word", "blur-in"],
  // Render-side-only modes (not in the props enum — see AnimatedText.tsx):
  // kinetic-typography reveals give whole videos a distinct motion identity.
  ["rise-mask", "fade-up"],
  ["flip-in", "rise-mask"],
  // clip-wipe = highlighter-sweep word reveal; tracking-in = cinematic
  // letter-spacing settle. Both render-side only, like rise-mask/flip-in.
  ["clip-wipe", "fade-up"],
  ["tracking-in", "blur-in"],
  ["clip-wipe", "rise-mask"],
  // line-stagger = editorial line-by-line reveal (brief Q14b, 2026-08).
  // Appending pools remaps which pool existing seeds land on ((seed>>>5)%len)
  // — sanctioned precedent: the list already grew 6 → 9 → 11 → 13.
  ["line-stagger", "fade-up"],
  ["line-stagger", "rise-mask"],
  // 2026-08-09 kinetic refresh: elastic-rise = liquid overshoot surge;
  // pop-cascade = playful scale cascade (the cheerful register's visual
  // twin). Render-side only, like every mode above this line.
  ["elastic-rise", "fade-up"],
  ["pop-cascade", "blur-in"],
];

// 00..FF hex alpha from a 0..1 value (theme colors are 6-digit hex).
const alphaHex = (t: number) =>
  Math.round(Math.max(0, Math.min(1, t)) * 255)
    .toString(16)
    .padStart(2, "0");

// ============================================================================
// HookPunch — a pattern-interrupt flash fired on the FIRST scene only.
// A quick color-burst + expanding shock-ring in the opening ~20 frames to
// "stop the scroll" on social feeds. Purely a visual attention grabber.
// ============================================================================
const HookPunch: React.FC<{ primaryColor: string; secondaryColor: string; seed?: number }> = ({
  primaryColor,
  secondaryColor,
  seed = 0,
}) => {
  const frame = useCurrentFrame();
  // Runs a touch longer than the flash so the outward particle burst can play
  // out; the flash/ring interpolations clamp to 0 well before this cutoff.
  if (frame > 42) return null;

  // The peak sits at frame 3, not frame 0: frame 0 is the reel COVER, and an
  // 0.85 full-frame accent wash is not a cover — it is a colour card with the
  // hook faintly behind it. The punch still fires within 100ms of play start,
  // so the pattern interrupt is intact; only the still frame is protected.
  // The residual 0.10 at frame 0 leaves a faint brand bloom, which is wanted.
  const flash = interpolate(frame, [0, 3, 6, 16], [0.1, 0.85, 0.45, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ringScale = interpolate(frame, [0, 20], [0.15, 2.4], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const ringOpacity = interpolate(frame, [0, 3, 20], [0, 0.55, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 60, overflow: "hidden" }}>
      {/* Outward particle burst — seeded so it differs per video */}
      <ParticleBurst
        originX={50}
        originY={45}
        count={22}
        startFrame={0}
        durationInFrames={40}
        seed={(seed >>> 0) + 101}
        colors={[primaryColor, secondaryColor, "#ffffff"]}
        maxRadius={55}
      />
      {flash > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(circle at 50% 45%, ${primaryColor}, ${secondaryColor}55, transparent 65%)`,
            opacity: flash,
            mixBlendMode: "screen",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          top: "45%",
          left: "50%",
          width: "60vh",
          height: "60vh",
          borderRadius: "50%",
          border: `3px solid ${primaryColor}`,
          boxShadow: `0 0 40px ${primaryColor}80`,
          transform: `translate(-50%, -50%) scale(${ringScale})`,
          opacity: ringOpacity,
        }}
      />
    </div>
  );
};

// ============================================================================
// Scene player component adapted to style parameters
// ============================================================================
const DynamicScene: React.FC<{
  imageUrl: string;
  videoUrl?: string;
  // Backend-set b-roll clips (Part A contract): [0] mirrors videoUrl and covers
  // the whole post-TTS scene; [1] (when present) covers any cut point >= 50%
  // of the scene. durationSec = SOURCE clip length for <Loop> freeze protection.
  brollClips?: { src: string; durationSec?: number }[];
  text: string;
  title?: string;
  subtitle?: string;
  secondaryText?: string;
  type?: string;
  durationInFrames: number;
  theme: ThemeProps;
  look: LookConfig;
  palette: Palette;
  finish: Finish;
  prism: PrismConfig;
  textAnimation?: string;
  // Per-scene energy schedule (energy.ts) — camera intensity, spring scale,
  // beat timing, still-scene gates.
  energy: SceneEnergy;
  // The video's two seeded micro-details (microDetails.ts).
  micro: MicroDetailConfig;
  // Scene context for impact frame
  sceneIndex: number;
  totalScenes: number;
  // Whether the cut plan dresses this scene's entering/exiting boundary —
  // the prism treatment flares briefly on those edges so its peaks land on cuts.
  flareIn?: boolean;
  flareOut?: boolean;
  // Text-reacts-to-cut (Q14f): the entering boundary is a punch-in connector,
  // so the text plane takes a smaller sympathetic punch (depth via parallax).
  enterPunch?: boolean;
  // Scene-type-specific fields
  leftLabel?: string;
  rightLabel?: string;
  listItems?: string[];
  countFrom?: number;
  countTo?: number;
  countSuffix?: string;
  ctaText?: string;
  // Data-driven scene fields (charts / ratings)
  chartData?: { label: string; value: number }[];
  ratingValue?: number;
  ratingMax?: number;
  // Source attribution (backend-set, scene 0 only) — "via theverge.com".
  sourceDomain?: string;
  newsAlert?: boolean;
  storyBeat?: StoryBeat;
  storySubject?: string;
  incomingMetric?: string;
  outgoingMetric?: string;
}> = ({
  imageUrl,
  videoUrl,
  brollClips,
  text,
  title,
  subtitle,
  secondaryText,
  type,
  durationInFrames,
  theme: themeProp,
  look,
  palette,
  finish,
  prism,
  textAnimation,
  energy,
  micro,
  sceneIndex,
  totalScenes,
  flareIn,
  flareOut,
  enterPunch,
  leftLabel,
  rightLabel,
  listItems,
  countFrom,
  countTo,
  countSuffix,
  ctaText,
  chartData,
  ratingValue,
  ratingMax,
  sourceDomain,
  newsAlert,
  storyBeat,
  storySubject,
  incomingMetric,
  outgoingMetric,
}) => {
  const frame = useCurrentFrame();
  const { fps, width: frameW, height: frameH } = useVideoConfig();
  // Per-scene accent plan (Q31d): under "cycle"/"mono" the WHOLE scene wears
  // the scene's accent — every internal consumer reads this override, while
  // the palette (plates / ink / scrims — the whole contrast system) stays
  // derived from the ORIGINAL pack colors, untouched.
  const theme = React.useMemo(() => {
    const plan = look.accentPlan ?? "fixed";
    if (plan === "fixed") return themeProp;
    if (plan === "cycle") {
      return sceneIndex % 2 === 0
        ? themeProp
        : {
            ...themeProp,
            primaryColor: themeProp.secondaryColor,
            secondaryColor: themeProp.primaryColor,
          };
    }
    // mono: one rotating accent owns the scene (media desaturates below).
    const pool = [themeProp.primaryColor, themeProp.secondaryColor, palette.primarySoft];
    const accent = pool[sceneIndex % pool.length];
    return { ...themeProp, primaryColor: accent, secondaryColor: accent };
  }, [themeProp, look.accentPlan, sceneIndex, palette.primarySoft]);
  // Per-video seed folded into every pseudo-random choice so no two videos
  // share the same camera / text-animation sequence (render-safe, deterministic).
  const seed = (theme.seed ?? 0) >>> 0;
  // Camera motion is drawn from the look's personality-flavored pool so a
  // "calm" video drifts slowly while a "snappy" one cuts with energy — but the
  // exact pick still varies per scene (seed + sceneIndex) so scenes differ.
  const motionOptions = look.cameraPool.length ? look.cameraPool : ["ken-burns", "zoom-slow"];
  const hash = ((seed + (text?.length || 0) + (title?.length || 0) + sceneIndex * 17) >>> 0) % motionOptions.length;
  const motionType = motionOptions[hash];

  // Text animation: alternate within the video's seeded 2-mode pool
  const textAnimPool = TEXT_ANIM_POOLS[(seed >>> 5) % TEXT_ANIM_POOLS.length];
  const animMode = (textAnimation ?? textAnimPool[sceneIndex % textAnimPool.length]) as any;

  // Motion-personality stiffness multiplier (calm 0.8 .. snappy 1.3) — applied
  // to every scene spring so a calm video actually settles more softly. The
  // energy schedule scales it per scene (hook stays at exactly look.springMul
  // so frame-2 hook readability is bit-comparable to the pre-energy renderer).
  const sMul = look.springMul * energy.springScale;

  // --- Look-driven TEXT SYSTEM (layout / type scale / title dressing) -------
  // fontScale multiplies every AnimatedText size (word-fit cap still applies
  // inside AnimatedText, so scaled-up videos never split words); fs() is for
  // raw text divs that don't go through AnimatedText.
  const fscale = look.fontScale ?? 1;
  const fs = (px: number) => Math.round(px * fscale);
  const textLayout = look.textLayout ?? "center-stack";
  const isLeftLayout = textLayout === "left-rail";
  const titleTreatment = look.titleTreatment ?? "solid";
  const textAlignMode: "center" | "left" = isLeftLayout ? "left" : "center";
  // Shared column style for the hero/split/cta text stacks. left-rail keeps a
  // wide right margin so the block reads as an editorial column.
  const stackStyle: React.CSSProperties = isLeftLayout
    ? { alignItems: "flex-start", textAlign: "left", padding: "0 14% 0 7%" }
    : { alignItems: "center", textAlign: "center", padding: "0 8%" };
  // Vertical anchor (top %) per layout for the hero stack; split/cta derive
  // their own from these so blocks never collide with subtitles (bottom 24%).
  const hasNewsAlert = sceneIndex === 0 && newsAlert === true && frameH / frameW >= 1.5
    && theme.formatPack !== "quiz-reveal" && theme.formatPack !== "data-rankings";
  const heroAnchor = textLayout === "banner-low" ? 52 : textLayout === "top-ticker" ? 10 : look.heroAnchor;
  const heroTop = hasNewsAlert ? Math.max(24, heroAnchor) : heroAnchor;

  // The caption band is pinned at bottom:24% (zIndex 40) and always paints over
  // the text stack, so the stack has to end above it. 70% leaves ~2% of air
  // below the last line and the top of the caption plate.
  //
  // Without this the column simply grew downward: four populated blocks, or a
  // title long enough to wrap to three lines, pushed the final block underneath
  // the caption and it was silently covered.
  const heroTitleSize = sceneIndex === 0 ? 88 : theme.overlayType === "vhs-glitch" ? 54 : 62;
  const heroBodySize = sceneIndex === 0 ? 48 : theme.overlayType === "vhs-glitch" ? 36 : 40;
  const heroStackInput = {
    slots: [
      ...(title ? [{ text: title, basePx: heroTitleSize }] : []),
      // AnimatedText's own default when no fontSize is passed.
      ...(text ? [{ text, basePx: heroBodySize }] : []),
      ...(subtitle ? [{ text: subtitle, basePx: theme.overlayType === "vhs-glitch" ? 26 : 30 }] : []),
    ],
    fontScale: fscale,
    availablePx: ((HERO_BOTTOM_LIMIT_PCT - heroTop) / 100) * frameH,
    // Matches the stack's own horizontal padding (0 8%, or 0 14% 0 7% left-rail).
    widthPx: textWidthFor(frameW * (isLeftLayout ? 0.79 : 0.84)),
    lineHeight: FONT_METRICS[theme.fontFamilyName].lineHeight,
    gapPx: 16,
    fixedPx: 3, // the accent rule
    slotPaddingPx: 24, // AnimatedText baseStyle padding: 12px top + 12px bottom
  };

  // RAISE THE STACK BEFORE SHRINKING IT. A tall stack at a low anchor
  // ("banner-low" sits at 52%) cannot fit above the caption at any honest type
  // size — solving it by scale alone drove the hero title from 57px to 32px,
  // which trades a covered line for an unreadable one. Comprehension first:
  // move the block up, keep the type.
  const heroNeedPct = (100 * stackHeightAt(heroStackInput, 1)) / frameH;
  const heroTopFit = Math.min(
    heroTop,
    Math.max(hasNewsAlert ? 24 : HERO_TOP_MIN_PCT, HERO_BOTTOM_LIMIT_PCT - heroNeedPct),
  );
  // Scale is the LAST resort, and only for a stack so tall it overflows even
  // from the highest anchor.
  const heroFit = fitStackScale({
    ...heroStackInput,
    availablePx: ((HERO_BOTTOM_LIMIT_PCT - heroTopFit) / 100) * frameH,
  });

  // Dynamic Camera Motion (Programmatic base)
  let baseScale = 1.0;
  let basePanX = 0;
  let basePanY = 0;
  let baseRotation = 0;

  // Full-scene drifts are LINEAR on purpose: the cut interrupts the move, so
  // constant velocity reads as documentary camera drift. An eased drift
  // visibly decelerates INTO each cut — the image "parks" before the edit,
  // which is the actual template-Ken-Burns tell.
  if (motionType === "pan-horizontal") {
    baseScale = 1.12;
    basePanX = interpolate(frame, [0, durationInFrames], [-20, 20], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  } else if (motionType === "zoom-slow") {
    baseScale = interpolate(frame, [0, durationInFrames], [1.0, 1.18], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  } else if (motionType === "ken-burns") {
    baseScale = interpolate(frame, [0, durationInFrames], [1.0, 1.15], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    basePanX = interpolate(frame, [0, durationInFrames], [-15, 15], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    basePanY = interpolate(frame, [0, durationInFrames], [-8, 8], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  } else if (motionType === "dynamic-zoom-rotate") {
    baseScale = interpolate(frame, [0, durationInFrames], [1.0, 1.25], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    baseRotation = interpolate(frame, [0, durationInFrames], [0, 3], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    basePanX = interpolate(frame, [0, durationInFrames], [0, 10], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  } else if (motionType === "pan-tilt") {
    baseScale = 1.15;
    basePanX = interpolate(frame, [0, durationInFrames], [-25, 25], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    basePanY = interpolate(frame, [0, durationInFrames], [-15, 15], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    baseRotation = interpolate(frame, [0, durationInFrames], [-2, 2], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  } else if (motionType === "pulse-zoom") {
    // Breathing amplitude ramps in over 15 frames — starting a pulse at full
    // velocity on frame 0 reads as a stutter, not tension.
    const amp = interpolate(frame, [0, 15], [0, 0.02], { extrapolateRight: "clamp" });
    const pulse = Math.sin(frame / 10) * amp;
    baseScale = interpolate(frame, [0, durationInFrames], [1.05, 1.2], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) + pulse;
  } else if (motionType === "orbit-drift") {
    // Gentle orbital drift — circular pan + slow zoom + subtle rotation
    baseScale = interpolate(frame, [0, durationInFrames], [1.12, 1.22], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const orbit = frame * 0.02;
    basePanX = Math.cos(orbit) * 18;
    basePanY = Math.sin(orbit) * 12;
    baseRotation = Math.sin(frame * 0.01) * 2;
  } else if (motionType === "vertigo") {
    // Dolly-zoom "vertigo" push — accelerating zoom for a dramatic reveal.
    // Both axes accelerate together (in-quad) so the push feels like one move.
    baseScale = interpolate(frame, [0, durationInFrames], [1.02, 1.35], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.in(Easing.quad),
    });
    basePanY = interpolate(frame, [0, durationInFrames], [6, -6], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) });
  } else if (motionType === "glitch-shift") {
    baseScale = 1.1;
    // Hold each displacement burst 3 frames (a single-frame jump reads as an
    // encoding artifact), with a seeded offset per burst.
    const burst = Math.floor(frame / 12);
    const inBurst = frame % 12 < 3;
    const rng = makeRng(seed + burst * 97);
    basePanX = inBurst ? rng() * 24 - 12 : 0;
    basePanY = inBurst ? rng() * 16 - 8 : 0;
  }

  // Energy schedule: scale the camera move by this scene's energy. 0 on the
  // still final scene = a locked-off frame (the strongest close a kinetic
  // feed can make); the hook runs at 0.8 so the type lands on a calmer plate.
  {
    const camK = energy.camera;
    baseScale = 1 + (baseScale - 1) * camK;
    basePanX *= camK;
    basePanY *= camK;
    baseRotation *= camK;
  }

  // Text-reacts-to-cut (Q14f): on a punch-in connector the background punches
  // ~8%; the text plane takes 3.5% over the same first 7 frames from a seeded
  // off-center origin — two planes moving different amounts reads as depth
  // (Q2d) and the type "settles as the scene lands". Scene 0 is exempt (hook
  // readability is frame-critical).
  const punchT =
    enterPunch && sceneIndex > 0 && frame < 7
      ? Easing.out(Easing.cubic)(Math.min(1, frame / 7))
      : 1;
  const textPunch =
    punchT < 1
      ? {
          scale: 1 + 0.035 * (1 - punchT),
          origin: `${42 + ((seed + sceneIndex * 31) % 17)}% ${38 + ((seed >>> 3) + sceneIndex * 13) % 21}%`,
        }
      : null;
  const textPunchTransform = textPunch ? ` scale(${textPunch.scale.toFixed(4)})` : "";

  // Theatre.js override — scrub the sequence synchronously during render so
  // every frame stays a pure function of `frame` (state + effects lag under
  // Remotion's parallel frame rendering), and respect the composition fps.
  theatreSheet.sequence.position = frame / fps;
  const theatreValues = cameraObj.value;

  const scale = theatreValues.scale !== 1.0 ? theatreValues.scale : baseScale;
  const panX = theatreValues.panX !== 0.0 ? theatreValues.panX : basePanX;
  const panY = theatreValues.panY !== 0.0 ? theatreValues.panY : basePanY;
  const rotation = theatreValues.rotation !== 0.0 ? theatreValues.rotation : baseRotation;

  // ---- Shared background + vignette layer (look-driven treatment) ----
  // How much brighter this video's photo may be, solved from the text-zone
  // contrast budget (contrast.ts). Every grade crushes the photo to 0.60-0.76
  // EVERYWHERE to protect text that covers a fraction of the frame; now that
  // plates and halos are solved per surface, that tax is paid locally instead.
  //
  // prismStrength is pinned to the video's WORST case rather than this scene's
  // value on purpose: prismSceneStrength returns 1 on poster scenes and 0.7 on
  // body scenes, so solving per scene would make the photo's brightness step
  // visibly at every cut.
  const contrastBudget = React.useMemo(
    () =>
      deriveContrastBudget(
        {
          look,
          palette,
          lift: 0,
          prismStrength: prism.enabled ? 1 : 0,
          prismBloom: prism.bloom,
          busyness: busynessFor(look, theme.overlayType, prism.blendCopies),
        },
        videoZones({
          palette,
          plateHex: (FINISH_TOKENS[finish] ?? FINISH_TOKENS.neon).panelBgBase(palette),
          heroAnchorPct: look.heroAnchor,
          primaryColor: theme.primaryColor,
          secondaryColor: theme.secondaryColor,
        }),
      ),
    [look, palette, prism, theme.overlayType, theme.primaryColor, theme.secondaryColor, finish],
  );
  const baseImgFilter = gradeFilter(look, 0, contrastBudget.brightnessLift);
  // Q31d "mono": media desaturates toward monochrome so the one rotating
  // accent owns the frame. Q33:b: subtle per-scene hue drift (−6°..+6°
  // linear, MEDIA ONLY — brightness untouched so the contrast budget holds;
  // the steps hide inside cuts).
  const monoFilter = look.accentPlan === "mono" ? " saturate(0.25)" : "";
  const driftFilter =
    look.gradeDrift && totalScenes > 1
      ? ` hue-rotate(${(-6 + (12 * sceneIndex) / (totalScenes - 1)).toFixed(1)}deg)`
      : "";
  const imgFilter = `${baseImgFilter}${monoFilter}${driftFilter}`;
  const vignettePx = Math.round(90 + look.vignette * 90); // ~90..180px inner shadow
  const washAngle = look.bgAngle + Math.sin(frame * 0.01) * 20;

  // Stock video hook clip: relative paths come from the backend's public/ dir
  const resolveMedia = (u: string) =>
    u.startsWith("http://") || u.startsWith("https://") || u.startsWith("data:")
      ? u
      : staticFile(u);
  const videoSrc = videoUrl ? resolveMedia(videoUrl) : undefined;

  // Normalized clip list: brollClips (Part A) when present, else the legacy
  // single videoUrl. durFrames = source length, for <Loop> freeze protection
  // (OffthreadVideo has no loop prop — a short clip would hold its last frame).
  const clips = React.useMemo(
    () =>
      brollClips?.length
        ? brollClips.map((c) => ({
            src: resolveMedia(c.src),
            durFrames: c.durationSec ? Math.floor(c.durationSec * fps) : undefined,
          }))
        : videoSrc
          ? [{ src: videoSrc, durFrames: undefined as number | undefined }]
          : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brollClips, videoSrc, fps],
  );

  // Design tokens for this video's finish (radii / panel fills / glow policy).
  const ft = FINISH_TOKENS[finish] ?? FINISH_TOKENS.neon;

  // Prism family strength for this scene: full on poster scenes (hero/outro/
  // cta), the milder bodyMode elsewhere, 0 when the seed didn't draw it.
  const prismBase = prismSceneStrength(prism, type);

  // Media framing (Q23): how the photo/b-roll sits in the frame. Poster never
  // on scene 0 — the hook needs motion for the 3-second hold (a render-side
  // gate, the deriveLook draw is already consumed either way).
  const framing =
    (look.mediaFraming ?? "full") === "poster" && sceneIndex === 0
      ? "full"
      : (look.mediaFraming ?? "full");

  const MediaBlock = (
    <>
      {/* Dynamic Background visual — when this scene carries the prism
          treatment the media block (and ONLY the media block) is rendered
          through PrismMedia; every layer around it (base gradient, washes,
          vignette, bottom scrim) is shared by both paths, so text contrast is
          identical and prism-disabled seeds render the exact original DOM. */}
      {prismBase > 0 ? (
        <PrismMedia
          imageUrl={imageUrl}
          videoSrc={videoSrc}
          cameraTransform={`scale(${scale}) translate(${panX}px, ${panY}px) rotate(${rotation}deg)`}
          imgFilter={imgFilter}
          mediaOpacity={look.background === "gradient-wash" ? 0.38 : 1}
          prism={prism}
          baseStrength={prismBase}
          flareIn={flareIn}
          flareOut={flareOut}
          durationInFrames={durationInFrames}
          palette={palette}
          neon={finish === "neon"}
        />
      ) : (
        <>
          <img
            src={imageUrl}
            style={{
              width: "115%",
              height: "115%",
              objectFit: "cover",
              transform: `scale(${scale}) translate(${panX}px, ${panY}px) rotate(${rotation}deg)`,
              filter: imgFilter,
              opacity: look.background === "gradient-wash" ? 0.38 : 1,
            }}
            alt="scenic landscape"
          />

          {/* Stock motion clip(s) over the still. The footage carries its own
              motion, so only a gentle fixed zoom is applied — layering the full
              camera move on real video reads as double-motion.

              Two clips + an energy-approved scene = a MID-SCENE CUT at
              energy.midCutFrame (>= 50% of the scene, which Part A's clip-B
              duration contract covers): butted Sequences, so only ONE
              OffthreadVideo is ever mounted per frame (the ≤2-copies-per-scene
              guardrail holds with margin). Clips shorter than their window are
              wrapped in <Loop> instead of freeze-framing on their last frame. */}
          {clips.length > 0 && (() => {
            const clipStyle = (extraTransform = "", extraFilter = ""): React.CSSProperties => ({
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: extraTransform || "scale(1.06)",
              filter: extraFilter ? `${imgFilter} ${extraFilter}` : imgFilter,
              opacity: look.background === "gradient-wash" ? 0.38 : 1,
            });
            const loopWrapped = (
              clip: { src: string; durFrames?: number },
              windowFrames: number,
              style: React.CSSProperties,
              key: string,
            ) =>
              clip.durFrames && clip.durFrames < windowFrames ? (
                <Loop key={key} durationInFrames={Math.max(1, clip.durFrames)} layout="none">
                  <OffthreadVideo muted src={clip.src} style={style} />
                </Loop>
              ) : (
                <OffthreadVideo key={key} muted src={clip.src} style={style} />
              );

            const midCut = Math.min(energy.midCutFrame, Math.max(1, durationInFrames - 12));
            if (clips.length >= 2 && energy.allowMidCut && midCut > 8) {
              // Clip B enters with the connector vocabulary: a 7-frame punch
              // settle (seeded off-center origin) + a 1-frame brightness lift;
              // high-energy scenes take a 2-frame transform-only whip instead.
              const bLocal = frame - midCut;
              const bT = Easing.out(Easing.cubic)(Math.min(1, Math.max(0, bLocal) / 7));
              const whip = energy.level >= 0.8;
              const whipDir = (seed + sceneIndex * 7) % 2 === 0 ? 1 : -1;
              const bTransform = whip
                ? `translateX(${(bLocal < 2 ? (1 - bLocal / 2) * 4 * whipDir : 0).toFixed(2)}%) scale(1.06)`
                : `scale(${(1.06 * (1 + 0.05 * (1 - bT))).toFixed(4)})`;
              const bFilter = bLocal >= 0 && bLocal < 1 ? "brightness(1.08)" : "";
              const bStyle: React.CSSProperties = {
                ...clipStyle(bTransform, bFilter),
                transformOrigin: whip
                  ? undefined
                  : `${40 + ((seed + sceneIndex * 11) % 21)}% ${36 + ((seed >>> 4) + sceneIndex * 5) % 25}%`,
              };
              return (
                <>
                  <Sequence from={0} durationInFrames={midCut} layout="none">
                    {loopWrapped(clips[0], midCut, clipStyle(), "clip-a")}
                  </Sequence>
                  <Sequence from={midCut} layout="none">
                    {loopWrapped(clips[1], durationInFrames - midCut, bStyle, "clip-b")}
                  </Sequence>
                </>
              );
            }
            return loopWrapped(clips[0], durationInFrames, clipStyle(), "clip-single");
          })()}
        </>
      )}
    </>
  );

  const BackgroundLayer = (
    <>
      {/* Brand-tinted base field UNDER the photo: when the image is dim, dark
          or absent the frame is still a designed gradient, not dead black. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(140% 90% at 50% 8%, ${palette.bgStops[0]} 0%, ${palette.ink} 55%, #05060a 100%)`,
        }}
      />
      {/* Media framing (Q23): full = classic full-bleed (unwrapped, the
          original DOM); card = media inset in a rounded finish panel over the
          palette field; split = media top 55% + accent hairline + solid ink
          field below (captions land on near-solid ground — contrast strictly
          improves); poster = no media, the palette field carries the frame. */}
      {framing === "poster" ? null : framing === "card" ? (
        <div
          style={{
            position: "absolute",
            top: "6%",
            left: "5%",
            right: "5%",
            height: "52%",
            borderRadius: ft.radiusPanel,
            overflow: "hidden",
            border: ft.panelBorder(palette),
            boxShadow: ft.panelShadow,
          }}
        >
          {MediaBlock}
        </div>
      ) : framing === "split" ? (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: "55%",
              overflow: "hidden",
            }}
          >
            {MediaBlock}
          </div>
          <div
            style={{
              position: "absolute",
              top: "55%",
              left: 0,
              right: 0,
              bottom: 0,
              background: palette.ink,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "55%",
              left: 0,
              right: 0,
              height: 2,
              transform: "translateY(-1px)",
              background: clampAccentLuminance(theme.primaryColor),
            }}
          />
        </>
      ) : (
        MediaBlock
      )}

      {/* --- Treatment: DUOTONE color wash (blends photo into brand colors) ---
          Blending against SHADED colors keeps chroma on pastel packs — pure
          near-white secondaries used to gray the whole frame out. */}
      {look.background === "duotone" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(${look.bgAngle}deg, ${shade(theme.primaryColor, 0.25)} 0%, ${shade(theme.secondaryColor, 0.35)} 100%)`,
            mixBlendMode: "color",
            opacity: 0.62,
            pointerEvents: "none",
          }}
        />
      )}

      {/* --- Treatment: GRADIENT WASH (designed abstract bg over faded photo) ---
          4-stop diagonal ramp with a clear quiet middle + a soft counter-angled
          radial for depth — the flat 2-color 50/50 wash read as muddy tint. */}
      {look.background === "gradient-wash" && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(${washAngle}deg, ${palette.bgStops[0]} 0%, transparent 38%, transparent 62%, ${palette.bgStops[2]} 100%)`,
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(90% 60% at 20% 15%, ${withAlpha(palette.primarySoft, 0.1)} 0%, transparent 60%)`,
              pointerEvents: "none",
            }}
          />
        </>
      )}

      {/* --- Treatment: SPOTLIGHT (heavy edge fall-off, bright centre) ---
          Eased multi-stop falloff in brand ink — the 3-stop version banded. */}
      {look.background === "spotlight" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(ellipse 55% 45% at 50% 42%, transparent 0%, ${withAlpha(palette.ink, 0.2)} 55%, ${withAlpha(palette.ink, 0.55)} 72%, ${withAlpha(palette.ink, 0.8)} 86%, ${withAlpha(palette.ink, 0.94)} 100%)`,
            pointerEvents: "none",
          }}
        />
      )}

      {/* --- Treatment: CINEMA BARS — bars REMOVED 2026-12-01 (user request).
          The two static 9% black bars cut 18% off every b-roll scene, hook
          included, and on a 9:16 reel read as a clip that failed to fill the
          frame (posted reel gh-4bb95f). The look value stays in looks.ts —
          it is still drawn (seed stability), still forces mediaFraming
          "full" and still keeps the polish Letterbox / prism frame off — it
          simply renders as a full-bleed background now. Do not redraw bars
          here. --- */}

      {/* Cinematic Vignette Overlay — depth scaled by look */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          boxShadow: theme.overlayType === "clean"
            ? `inset 0 0 ${vignettePx * 0.7}px rgba(0,0,0,0.65)`
            : `inset 0 0 ${vignettePx}px rgba(0,0,0,0.9)`,
          pointerEvents: "none",
        }}
      />
      {/* Bottom scrim for lower-third/caption readability. Eased 5-stop ramp
          in brand-tinted ink: the old 3-stop black gradient drew a visible
          horizontal band edge at its 70% stop. Peak darkness at the caption
          band (bottom 24%) is >= the old value — readability guardrail. */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "45%",
          background: `linear-gradient(to bottom, transparent 0%, ${withAlpha(palette.ink, 0.12)} 30%, ${withAlpha(palette.ink, 0.42)} 55%, ${withAlpha(palette.ink, 0.74)} 78%, ${withAlpha(palette.ink, 0.88)} 100%)`,
          pointerEvents: "none",
        }}
      />
    </>
  );

  // ---- Shared layers that every scene gets ----
  const SharedLayers = (
    <>
      <SceneImpactFrame
        primaryColor={theme.primaryColor}
        secondaryColor={theme.secondaryColor}
        durationInFrames={durationInFrames}
        sceneIndex={sceneIndex}
        totalScenes={totalScenes}
        seed={seed}
        showProgressBar={look.showProgressBar}
        showSceneCounter={look.showSceneCounter}
        comet={micro.has("progress-comet")}
      />
      {/* The still final scene freezes its decoration — rings/floating shapes
          orbiting a "dead still" close would give the game away. Captions keep
          running (they're content, not energy). */}
      <ShapeAccents
        primaryColor={theme.primaryColor}
        secondaryColor={theme.secondaryColor}
        durationInFrames={durationInFrames}
        intensity={energy.still ? "subtle" : look.accentDensity === "high" && (type === "hero" || type === "cta") ? "high" : look.accentDensity}
        sceneIndex={sceneIndex}
        videoSeed={seed}
        showRings={look.showRings && !energy.still}
        showBrackets={look.showCornerBrackets}
        showFloating={look.showFloatingShapes && !energy.still}
      />
      {/* Scroll-stopping hook punch on the opening scene only */}
      {sceneIndex === 0 && (
        <HookPunch primaryColor={theme.primaryColor} secondaryColor={theme.secondaryColor} seed={seed} />
      )}
      {hasNewsAlert && <BreakingNews durationInFrames={durationInFrames} energy={energy} />}
      {/* Source-attribution chip (Q30:b — scene 1 only). Enters at frame 40,
          AFTER the hook lands (frame-2 readability untouched), exits well
          before the first cut. Brand chrome face + ink plate (TEXT_ZONES:
          alpha-plate) — a news account that cites its source reads as a
          publication, not a bot. */}
      {(sceneIndex === 0 || type === "split") && sourceDomain && (() => {
        const chipIn = interpolate(frame, [40, 52], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.out(Easing.cubic),
        });
        const chipOutStart = Math.min(150, durationInFrames - 20);
        const chipOut = interpolate(frame, [chipOutStart, chipOutStart + 12], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        if (chipIn <= 0 || chipOut <= 0) return null;
        return (
          <div
            style={{
              position: "absolute",
              top: 170,
              left: 60,
              zIndex: 30,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 16px",
              borderRadius: ft.radiusChip,
              background: withAlpha(palette.ink, 0.7),
              border: `1px solid ${withAlpha(palette.edge, 0.5)}`,
              fontFamily: BRAND.family,
              fontWeight: BRAND.chromeWeight,
              fontSize: 18,
              letterSpacing: "0.08em",
              color: "rgba(255,255,255,0.85)",
              whiteSpace: "nowrap",
              opacity: chipIn * chipOut,
              transform: `translateY(${(1 - chipIn) * -10}px)`,
              pointerEvents: "none",
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                background: clampAccentLuminance(theme.primaryColor),
                flexShrink: 0,
              }}
            />
            via {sourceDomain}
          </div>
        );
      })()}
    </>
  );

  // ========================================================================
  // SCENE TYPE RENDERERS (redesigned)
  // ========================================================================

  // Story-directed body layouts share one art direction and one dominant
  // action. Keep the legacy hook/ending and all format-pack reveal contracts.
  if (storyBeat && storyBeat.kind !== "legacy") {
    return (
      <AbsoluteFill>
        <StoryScene
          scene={{text, title, subtitle, secondaryText, leftLabel, rightLabel, imageUrl, durationInFrames, sourceDomain}}
          beat={storyBeat} energy={energy} palette={palette}
          accent={themeProp.primaryColor} subject={storySubject}
          incomingMetric={incomingMetric} outgoingMetric={outgoingMetric}
        />
        <SceneImpactFrame primaryColor={themeProp.primaryColor} secondaryColor={themeProp.secondaryColor}
          durationInFrames={durationInFrames} sceneIndex={sceneIndex} totalScenes={totalScenes}
          seed={seed} showProgressBar={look.showProgressBar} showSceneCounter={false} />
      </AbsoluteFill>
    );
  }

  // --- HERO scene (full-bleed cinematic opener) ---
  if (type === "hero") {
    // Title entrance: scale-up spring. On the OPENING scene the text must be
    // on screen from frame one (Meta's hook guidance — viewers decide in the
    // first second), so the hook title gets zero delay and a snappier spring.
    const entranceDelay = sceneIndex === 0 ? 0 : 8;
    const titleEntrance = spring({
      fps,
      frame: Math.max(0, frame - entranceDelay),
      config: sceneIndex === 0
        ? { damping: 14, stiffness: Math.round(180 * sMul), mass: 0.5 }
        : { damping: 12, stiffness: Math.round(100 * sMul), mass: 0.8 },
      durationInFrames: sceneIndex === 0 ? 12 : 20,
    });
    // Scene 0's hook is FULLY LANDED at frame 0 — full size, full opacity, at
    // its resting position — because that frame is the reel cover. The old
    // 0.85/0.6/+30px floors made the cover a dim, undersized, misplaced title
    // in exchange for an entrance nobody sees: scene 0 already renders
    // animationMode="none", so these three values were the only thing holding
    // the hook back, and the visible entrance comes from the punch, the camera
    // and the accent line. titleDrift below still keeps it alive in motion.
    const titleScale = interpolate(titleEntrance, [0, 1], [sceneIndex === 0 ? 1 : 0.7, 1]);
    const titleOpacity = interpolate(titleEntrance, [0, 1], [sceneIndex === 0 ? 1 : 0, 1]);
    const titleY = interpolate(titleEntrance, [0, 1], [sceneIndex === 0 ? 0 : 30, 0]);
    // Post-entrance "living" drift: pro titles never sit dead-still — a slow
    // +1.5% scale over the scene keeps the type alive without fighting the
    // camera. Calm looks stay truly still (motion mood matches).
    const titleDrift =
      look.motion === "calm" || energy.still
        ? 1
        : 1 + (frame / Math.max(1, durationInFrames)) * 0.015;

    // Accent line under title
    const lineWidth = spring({
      fps,
      frame: Math.max(0, frame - 16),
      config: { damping: 20, stiffness: Math.round(130 * sMul) },
      durationInFrames: 18,
    });
    const lineW = interpolate(lineWidth, [0, 1], [0, 100]);

    // Top-down cascade: title -> line -> body -> subtitle. Body text used to
    // animate from frame 0, appearing BEFORE the title above it.
    const bodyEntrance = spring({
      fps,
      frame: Math.max(0, frame - (sceneIndex === 0 ? 6 : 20)),
      config: { damping: 16, stiffness: Math.round(110 * sMul) },
      durationInFrames: 16,
    });
    const bodyY = interpolate(bodyEntrance, [0, 1], [16, 0]);

    // Subtitle fade-up with delay
    const subEntrance = spring({
      fps,
      frame: Math.max(0, frame - (sceneIndex === 0 ? 12 : 26)),
      config: { damping: 18, stiffness: Math.round(90 * sMul) },
      durationInFrames: 18,
    });
    const subOpacity = interpolate(subEntrance, [0, 1], [0, 1]);
    const subY = interpolate(subEntrance, [0, 1], [20, 0]);

    // Text counter-parallax: the type plane drifts subtly AGAINST the camera
    // pan, separating foreground from background. Calm looks stay planar.
    const parallax =
      look.motion === "calm" || energy.still
        ? ""
        : ` translate(${(-basePanX * 0.15).toFixed(2)}px, ${(-basePanY * 0.15).toFixed(2)}px)`;

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        {/* Prism giant masked word — footage shows through the letterforms;
            sits under the contact shadow + title stack so the hook stays legible. */}
        {prismBase > 0 && prism.giantWord && title && (
          <GiantWord
            title={title}
            imageUrl={imageUrl}
            fontFamilyName={theme.fontFamilyName}
            palette={palette}
            durationInFrames={durationInFrames}
          />
        )}
        {/* Soft contact shadow behind the text stack — pre-blurred radial
            gradient (no filter:blur), buys separation on the lighter grades. */}
        <div
          style={{
            position: "absolute",
            top: `${heroTopFit - 6}%`,
            left: "5%",
            right: "5%",
            height: "42%",
            background: `radial-gradient(ellipse 60% 45% at 50% 45%, ${withAlpha(palette.ink, 0.5)} 0%, transparent 70%)`,
            zIndex: 19,
            pointerEvents: "none",
          }}
        />
        <div style={{ position: "absolute", top: `${heroTopFit}%`, left: 0, right: 0, display: "flex", flexDirection: "column", gap: "16px", zIndex: 20, textTransform: look.titleCase === "upper" ? "uppercase" : "none", transform: `${parallax}${textPunchTransform}` || undefined, transformOrigin: textPunch?.origin, ...stackStyle }}>
          {title && (
            <div style={{ transform: `translateY(${titleY}px) scale(${titleScale * titleDrift})`, opacity: titleOpacity }}>
              <AnimatedText
                text={title}
                glowColor={theme.secondaryColor}
                fontFamilyName={theme.fontFamilyName}
                overlayType={theme.overlayType}
                // Hook title renders statically — typewriter/decode animations
                // hide the text during the exact frames that decide the scroll
                animationMode={sceneIndex === 0 ? "none" : animMode}
                fontSize={heroTitleSize}
                fontScale={fscale * heroFit}
                textCase={look.titleCase}
                align={textAlignMode}
                treatment={sceneIndex === 0 ? "solid" : titleTreatment}
                springMul={sMul}
                finish={finish}
                landingPop={micro.has("landing-pop")}
                emphasisSweep={micro.has("emphasis-sweep")}
                sweepFrame={energy.kineticStart}
                statHitFrame={energy.kineticStart}
              />
            </div>
          )}
          {/* Accent line. Micro-detail "hairline-draw" swaps it for a 1.5px
              editorial hairline that draws itself in with a dot riding (and
              overshooting) its leading edge — the arrival IS the detail. */}
          {micro.has("hairline-draw") ? (
            <div
              style={{
                position: "relative",
                width: `${lineW}%`,
                maxWidth: "220px",
                height: "1.5px",
                background: `linear-gradient(90deg, ${theme.primaryColor}, ${theme.secondaryColor})`,
                borderRadius: "1px",
                ...(isLeftLayout ? { alignSelf: "flex-start", marginLeft: "24px" } : {}),
              }}
            >
              <div
                style={{
                  position: "absolute",
                  right: `${-Math.max(0, (lineWidth - 0.85) * 40)}px`,
                  top: "50%",
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: theme.secondaryColor,
                  boxShadow: `0 0 8px ${theme.secondaryColor}`,
                  transform: "translate(50%, -50%)",
                }}
              />
            </div>
          ) : (
            <div
              style={{
                width: `${lineW}%`,
                maxWidth: "200px",
                height: "3px",
                background: `linear-gradient(90deg, transparent, ${theme.primaryColor}, ${theme.secondaryColor}, transparent)`,
                boxShadow: `0 0 12px ${theme.primaryColor}60`,
                borderRadius: "2px",
                ...(isLeftLayout ? { alignSelf: "flex-start", marginLeft: "24px" } : {}),
              }}
            />
          )}
          {text && (
            <div style={{ opacity: sceneIndex === 0 ? 1 : bodyEntrance, transform: `translateY(${sceneIndex === 0 ? 0 : bodyY}px)` }}>
              <AnimatedText text={text} glowColor={theme.primaryColor} fontFamilyName={theme.fontFamilyName} overlayType={theme.overlayType} animationMode={sceneIndex === 0 ? "none" : animMode} fontSize={heroBodySize} fontScale={fscale * heroFit} textCase={look.titleCase} align={textAlignMode} springMul={sMul} finish={finish} landingPop={micro.has("landing-pop")} emphasisSweep={micro.has("emphasis-sweep")} sweepFrame={energy.kineticStart} statHitFrame={energy.kineticStart} />
            </div>
          )}
          {subtitle && (
            <div style={{ opacity: subOpacity, transform: `translateY(${subY}px)` }}>
              <AnimatedText
                text={subtitle}
                glowColor={theme.primaryColor}
                fontFamilyName={theme.fontFamilyName}
                overlayType={theme.overlayType}
                animationMode={animMode}
                fontSize={theme.overlayType === "vhs-glitch" ? 26 : 30}
                fontScale={fscale * heroFit}
                textCase={look.titleCase}
                align={textAlignMode}
                springMul={sMul}
                finish={finish}
              />
            </div>
          )}
        </div>
      </AbsoluteFill>
    );
  }

  // --- TESTIMONIAL scene (quote with left accent bar) ---
  if (type === "testimonial") {
    const quoteEntrance = spring({
      fps,
      frame: Math.max(0, frame - 10),
      config: { damping: 14, stiffness: Math.round(100 * sMul) },
      durationInFrames: 22,
    });
    const quoteX = interpolate(quoteEntrance, [0, 1], [-40, 0]);
    const quoteOpacity = interpolate(quoteEntrance, [0, 1], [0, 1]);

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        {/* Use lower-third for the attribution */}
        {subtitle && (
          <LowerThird
            title={subtitle}
            accentColor={theme.primaryColor}
            secondaryColor={theme.secondaryColor}
            durationInFrames={durationInFrames}
            variant="minimal"
            fontFamily={getFontFamily(theme.fontFamilyName)}
            titleWeight={FONT_METRICS[theme.fontFamilyName].displayWeight}
            palette={palette}
            finish={finish}
          />
        )}
        {/* bottom 32%: the caption band tops out near 30%, and 28% used to
            clip the quote's last line under the caption box */}
        <div style={{ position: "absolute", bottom: "32%", left: "8%", right: "8%", zIndex: 20, opacity: quoteOpacity, transform: `translateX(${quoteX}px)` }}>
          {title && <div style={{ fontSize: `${fs(28)}px`, color: clampAccentLuminance(theme.secondaryColor), fontWeight: FONT_METRICS[theme.fontFamilyName].bodyWeight, fontFamily: getFontFamily(theme.fontFamilyName), marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.1em", textShadow: haloShadow(fs(28), 1.2) }}>{title}</div>}
          {text && (
            <div style={{
              fontSize: "32px",
              fontStyle: "italic",
              borderLeft: `4px solid ${theme.primaryColor}`,
              paddingLeft: "24px",
              color: "#fff",
              lineHeight: 1.4,
              textShadow: readableGlow("", 32, 1.4),
              boxShadow: `inset 4px 0 12px ${theme.primaryColor}20`,
            }}>
              "{text}"
            </div>
          )}
        </div>
      </AbsoluteFill>
    );
  }

  // --- METRIC scene (giant number with glow ring) ---
  if (type === "metric") {
    // Count the hero stat up (eased, lands with weight) — the one element that
    // deserves motion in this scene used to render completely static.
    const numberText = text || "0";
    const numMatch = numberText.match(/^([\d][\d,.]*)(.*)$/);
    const numericValue = numMatch ? parseFloat(numMatch[1].replace(/,/g, "")) : null;
    const numericSuffix = numMatch ? numMatch[2] : "";
    const hasDecimals = numMatch ? /\.\d/.test(numMatch[1]) : false;
    const countProgress = interpolate(frame, [8, 48], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });

    // Glow ring animation (steady glow — oscillating shadows read as shimmer)
    const ringRotation = frame * 1.2;
    const ringPulse = Math.sin(frame * 0.06) * 0.1 + 1;
    const ringGlow = 16;

    // Stat-hit (Q27a): the count LANDS at frame 48 — mark the landing with a
    // physical hit (scale pop that settles at +3%, a ring flash, a small
    // accent burst) instead of an unmarked stop. Transform/opacity only.
    const hitT = frame - 48;
    const hitPulse =
      hitT < 0 ? 1
      : hitT <= 3 ? 1 + 0.09 * (hitT / 3)
      : hitT <= 10 ? 1.09 - 0.06 * ((hitT - 3) / 7)
      : 1.03;
    const ringFlash = hitT >= 0 && hitT <= 6 ? 1 - hitT / 6 : 0;

    // Label follows the number instead of popping in unanimated at frame 0
    const labelIn = spring({
      fps,
      frame: Math.max(0, frame - 18),
      config: { damping: 18, stiffness: Math.round(100 * sMul) },
      durationInFrames: 16,
    });

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", zIndex: 20 }}>
          {title && (
            <AnimatedText
              text={title}
              glowColor={theme.secondaryColor}
              fontFamilyName={theme.fontFamilyName}
              overlayType={theme.overlayType}
              animationMode={animMode}
              fontSize={theme.overlayType === "vhs-glitch" ? 38 : 42}
              fontScale={fscale}
              textCase={look.titleCase}
              treatment={titleTreatment}
              springMul={sMul}
              finish={finish}
            />
          )}
          {/* Glow ring around number */}
          <div style={{ position: "relative", margin: "20px 0" }}>
            <div
              style={{
                position: "absolute",
                top: "-40px",
                left: "-40px",
                right: "-40px",
                bottom: "-40px",
                borderRadius: "50%",
                border: `2px solid ${theme.primaryColor}25`,
                transform: `rotate(${ringRotation}deg) scale(${ringPulse})`,
              }}
            >
              <div style={{
                position: "absolute", top: 0, left: 0, width: "100%", height: "100%",
                borderRadius: "50%", border: `3px solid transparent`, borderTopColor: `${theme.primaryColor}60`,
                boxShadow: `0 0 ${ringGlow}px ${theme.primaryColor}30`,
              }} />
            </div>
            {/* Ring flash on the count landing */}
            {ringFlash > 0.01 && (
              <div
                style={{
                  position: "absolute",
                  top: "-40px",
                  left: "-40px",
                  right: "-40px",
                  bottom: "-40px",
                  borderRadius: "50%",
                  border: `2px solid ${theme.primaryColor}`,
                  boxShadow: `0 0 24px ${withAlpha(theme.primaryColor, 0.5)}`,
                  opacity: 0.7 * ringFlash,
                  pointerEvents: "none",
                }}
              />
            )}
            {/* Accent burst behind the landed number (seeded, 10 particles) */}
            {numericValue !== null && hitT >= 0 && hitT <= 26 && (
              <div style={{ position: "absolute", inset: "-60px", pointerEvents: "none" }}>
                <ParticleBurst
                  originX={50}
                  originY={50}
                  count={10}
                  startFrame={48}
                  durationInFrames={26}
                  seed={(seed >>> 0) + 307}
                  colors={[theme.primaryColor, theme.secondaryColor]}
                  maxRadius={22}
                />
              </div>
            )}
            {numericValue !== null ? (
              <div
                style={{
                  fontSize: `${fs(theme.overlayType === "vhs-glitch" ? 72 : 80)}px`,
                  // Real loaded weight only — 900 was synthesized for every
                  // family except Orbitron and rendered fuzzy.
                  fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
                  fontFamily: getFontFamily(theme.fontFamilyName),
                  color: clampAccentLuminance(theme.primaryColor),
                  textShadow: readableGlow(ft.textGlow(theme.primaryColor), fs(80), 1.35),
                  fontVariantNumeric: "tabular-nums",
                  textAlign: "center",
                  whiteSpace: "nowrap",
                  transform: `scale(${hitPulse.toFixed(3)})`,
                }}
              >
                {hasDecimals
                  ? (numericValue * countProgress).toFixed(1)
                  : Math.round(numericValue * countProgress).toLocaleString("en-US")}
                {numericSuffix}
              </div>
            ) : (
              <AnimatedText
                text={numberText}
                glowColor={theme.primaryColor}
                fontFamilyName={theme.fontFamilyName}
                overlayType={theme.overlayType}
                animationMode={animMode}
                fontSize={theme.overlayType === "vhs-glitch" ? 72 : 80}
                fontScale={fscale}
              />
            )}
          </div>
          {secondaryText && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", opacity: labelIn, transform: `translateY(${interpolate(labelIn, [0, 1], [16, 0])}px)` }}>
              <div style={{ fontSize: `${fs(28)}px`, color: clampAccentLuminance(theme.secondaryColor), fontWeight: FONT_METRICS[theme.fontFamilyName].bodyWeight, fontFamily: getFontFamily(theme.fontFamilyName), textTransform: "uppercase", letterSpacing: "0.1em", textShadow: readableGlow(ft.textGlow(theme.secondaryColor), fs(28), 1.2) }}>
                {secondaryText}
              </div>
              {/* The label's underline draws in as the label lands */}
              <DrawnUnderline
                width={180}
                color1={theme.primaryColor}
                color2={theme.secondaryColor}
                startFrame={22}
                thickness={3}
              />
            </div>
          )}
        </div>
        {/* Stat-hit tick: a short click as the count lands. Calm looks stay
            silent; low-energy scenes skip it (the pop.wav at scene start
            already carries the type's arrival). */}
        {look.motion !== "calm" && energy.level > 0.5 && (
          <Sequence from={44} layout="none">
            <Audio src={staticFile("sfx/tick.wav")} volume={0.3} />
          </Sequence>
        )}
      </AbsoluteFill>
    );
  }

  // --- COUNTDOWN scene ---
  if (type === "countdown") {
    const from = countFrom ?? 100;
    const to = countTo ?? 0;
    const suffix = countSuffix ?? "";
    // Fast start, weighty landing — a constant-speed tick has no drama.
    const currentValue = Math.round(
      interpolate(frame, [0, durationInFrames * 0.8], [from, to], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.cubic),
      })
    );
    // One-shot settle pop on landing, then rest — not an endless wobble.
    const landedAt = Math.round(durationInFrames * 0.8);
    const landedSpring = spring({
      fps,
      frame: Math.max(0, frame - landedAt),
      config: { damping: 12, stiffness: 200, mass: 0.6 },
      durationInFrames: 14,
    });
    const pulseScale = frame > landedAt ? 1 + interpolate(landedSpring, [0, 1], [0.1, 0]) : 1;

    const ringProgress = interpolate(frame, [0, durationInFrames * 0.8], [0, 100], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });

    // Ring geometry: one 280px instrument centering both the dial and the
    // number. (The old markup put a 110px number in an 80px-wide box next to a
    // separately-offset 200px ring — number and ring never actually aligned.)
    const RING = 280;
    const RING_R = 126;
    const RING_C = 2 * Math.PI * RING_R;

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: "18px", zIndex: 20 }}>
          {title && (
            <AnimatedText text={title} glowColor={theme.secondaryColor} fontFamilyName={theme.fontFamilyName} overlayType={theme.overlayType} animationMode={animMode} fontSize={theme.overlayType === "vhs-glitch" ? 38 : 42} fontScale={fscale} textCase={look.titleCase} treatment={titleTreatment} springMul={sMul} finish={finish} />
          )}
          <div style={{ position: "relative", width: RING, height: RING, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width={RING} height={RING} style={{ position: "absolute", inset: 0 }}>
              {/* Instrument tick marks — static, subtle */}
              <g>
                {Array.from({ length: 60 }, (_, i) => {
                  const a = (i / 60) * Math.PI * 2;
                  const x1 = RING / 2 + Math.cos(a) * (RING_R + 6);
                  const y1 = RING / 2 + Math.sin(a) * (RING_R + 6);
                  const x2 = RING / 2 + Math.cos(a) * (RING_R + 11);
                  const y2 = RING / 2 + Math.sin(a) * (RING_R + 11);
                  return (
                    <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.12)" strokeWidth={i % 5 === 0 ? 2 : 1} />
                  );
                })}
              </g>
              <circle cx={RING / 2} cy={RING / 2} r={RING_R} fill="none" stroke={palette.edge} strokeWidth="3" />
              <circle
                cx={RING / 2}
                cy={RING / 2}
                r={RING_R}
                fill="none"
                stroke={theme.primaryColor}
                strokeWidth="4"
                strokeDasharray={`${(ringProgress / 100) * RING_C} ${RING_C}`}
                strokeLinecap="round"
                transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                style={{ filter: `drop-shadow(0 0 6px ${withAlpha(theme.primaryColor, 0.38)})` }}
              />
            </svg>
            <div
              style={{
                fontSize: `${fs(88)}px`,
                fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
                fontFamily: getFontFamily(theme.fontFamilyName),
                fontVariantNumeric: "tabular-nums",
                color: clampAccentLuminance(theme.primaryColor),
                textShadow: readableGlow(ft.textGlow(theme.primaryColor), fs(80), 1.35),
                transform: `scale(${pulseScale})`,
                textAlign: "center",
                whiteSpace: "nowrap",
                maxWidth: `${RING - 40}px`,
                overflow: "hidden",
              }}
            >
              {currentValue}{suffix}
            </div>
          </div>
          {text && (
            <AnimatedText text={text} glowColor={theme.primaryColor} fontFamilyName={theme.fontFamilyName} overlayType={theme.overlayType} animationMode={animMode} fontSize={28} fontScale={fscale} textCase={look.titleCase} springMul={sMul} finish={finish} />
          )}
        </div>
        {/* Stat-hit tick on the countdown landing (matches the metric scene) */}
        {look.motion !== "calm" && energy.level > 0.5 && (
          <Sequence from={Math.max(1, Math.round(landedAt))} layout="none">
            <Audio src={staticFile("sfx/tick.wav")} volume={0.3} />
          </Sequence>
        )}
      </AbsoluteFill>
    );
  }

  // --- COMPARISON scene ---
  if (type === "comparison") {
    // The story is always "AFTER wins" — the design says so: the before panel
    // sits back (dimmer, 0.97 scale, hairline border), the after panel lands
    // 8 frames later with a pop spring, accent border and shadow.
    const slideInLeft = spring({ fps, frame, config: { damping: 17, stiffness: Math.round(130 * sMul), mass: 0.7 }, durationInFrames: 18 });
    const slideInRight = spring({ fps, frame: Math.max(0, frame - 8), config: springCfg("pop", sMul), durationInFrames: 18 });
    const leftX = interpolate(slideInLeft, [0, 1], [-60, 0]);
    const rightX = interpolate(slideInRight, [0, 1], [60, 0]);
    const cmpMetrics = FONT_METRICS[theme.fontFamilyName];
    const cmpLabelStyle: React.CSSProperties = {
      fontSize: `${fs(24)}px`,
      fontWeight: cmpMetrics.bodyWeight,
      marginBottom: "16px",
      textTransform: "uppercase",
      fontFamily: getFontFamily(theme.fontFamilyName),
      letterSpacing: `${Math.max(0.06, cmpMetrics.trackTitleEm + 0.05)}em`,
    };

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        <div style={{ position: "absolute", top: "15%", left: 0, right: 0, bottom: "15%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "24px", zIndex: 20 }}>
          {title && (
            <AnimatedText text={title} glowColor={theme.secondaryColor} fontFamilyName={theme.fontFamilyName} overlayType={theme.overlayType} animationMode={animMode} fontScale={fscale} textCase={look.titleCase} treatment={titleTreatment} springMul={sMul} finish={finish} />
          )}
          <div style={{ display: "flex", width: "88%", gap: "20px", justifyContent: "center", alignItems: "stretch" }}>
            {/* BEFORE — recedes */}
            <div
              style={{
                flex: 1,
                background: ft.panelBg(palette),
                backdropFilter: "blur(12px)",
                borderRadius: `${ft.radiusPanel}px`,
                border: ft.panelBorder(palette),
                padding: "28px 20px",
                textAlign: "center",
                opacity: slideInLeft * 0.9,
                transform: `translateX(${leftX}px) scale(0.97)`,
                boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
              }}
            >
              <div style={{ ...cmpLabelStyle, color: "rgba(255,255,255,0.55)" }}>
                {leftLabel ?? "BEFORE"}
              </div>
              <div style={{ fontSize: `${fs(30)}px`, color: "rgba(255,255,255,0.85)", fontWeight: cmpMetrics.bodyWeight, lineHeight: 1.3, fontFamily: getFontFamily(theme.fontFamilyName) }}>
                {text}
              </div>
            </div>
            {/* Divider — quiet gradient rule + rotated chip, not a shouting VS */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "10px" }}>
              <div style={{ width: "2px", flex: 1, background: `linear-gradient(to bottom, transparent, ${withAlpha(theme.secondaryColor, 0.5)}, transparent)` }} />
              <div
                style={{
                  width: "14px",
                  height: "14px",
                  transform: "rotate(45deg)",
                  background: theme.secondaryColor,
                  borderRadius: "2px",
                  boxShadow: `0 0 12px ${withAlpha(theme.secondaryColor, 0.5)}`,
                }}
              />
              <div style={{ width: "2px", flex: 1, background: `linear-gradient(to bottom, transparent, ${withAlpha(theme.secondaryColor, 0.5)}, transparent)` }} />
            </div>
            {/* AFTER — wins */}
            <div
              style={{
                flex: 1,
                background: ft.panelBg(palette),
                backdropFilter: "blur(12px)",
                borderRadius: `${ft.radiusPanel}px`,
                border: `2px solid ${withAlpha(theme.secondaryColor, 0.55)}`,
                padding: "28px 20px",
                textAlign: "center",
                opacity: slideInRight,
                transform: `translateX(${rightX}px)`,
                boxShadow: `${ft.panelShadow}, inset 0 2px 0 ${withAlpha(palette.primarySoft, 0.25)}`,
              }}
            >
              <div style={{ ...cmpLabelStyle, color: theme.secondaryColor }}>
                {rightLabel ?? "AFTER"}
              </div>
              <div style={{ fontSize: `${fs(30)}px`, color: "#fff", fontWeight: cmpMetrics.displayWeight, lineHeight: 1.3, fontFamily: getFontFamily(theme.fontFamilyName) }}>
                {secondaryText ?? subtitle ?? ""}
              </div>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // --- LIST scene (staggered reveal with animated bullets) ---
  if (type === "list") {
    const items = listItems ?? (text ? text.split("|").map((s) => s.trim()) : ["Item 1", "Item 2", "Item 3"]);
    // Quiz-pack OptionGrid skin: lettered A/B/C/D badges, bigger option
    // type, centered block, seeded badge/entrance variety (packs.ts). The
    // grid stays NEUTRAL — correctIndex is never highlighted here; the
    // reveal scene carries the answer. Absent formatPack uses the editorial
    // board below; quiz rows keep their existing contract.
    const isQuizGrid = theme.formatPack === "quiz-reveal";
    const packSkin = isQuizGrid ? derivePackSkin((theme.seed ?? 0) >>> 0) : null;
    // 6-12 frames between rows is the professional band for list reveals —
    // duration-proportional stagger ballooned to 1.5s gaps on long scenes.
    const framesPerItem = Math.floor(durationInFrames * 0.55 / items.length);
    const itemStagger = Math.min(12, Math.max(6, framesPerItem));

    if (!isQuizGrid) {
      return (
        <AbsoluteFill>
          {BackgroundLayer}
          {SharedLayers}
          <div style={{ position: "absolute", top: "14%", left: "7%", right: "7%", bottom: "12%", zIndex: 20,
            display: "flex", flexDirection: "column", gap: "20px", padding: "28px 26px 26px",
            background: `linear-gradient(145deg, ${palette.ink}f2, ${ft.panelBg(palette)})`,
            border: `1px solid ${palette.edge}`, borderTop: `5px solid ${theme.secondaryColor}`,
            borderRadius: `${Math.max(18, ft.radiusPanel)}px`, boxShadow: `0 18px 60px rgba(0,0,0,0.42)` }}>
            {title && <div style={{ color: theme.secondaryColor, fontFamily: getFontFamily(theme.fontFamilyName),
              fontSize: `${fs(24)}px`, fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
              letterSpacing: "0.12em", textTransform: "uppercase" }}>{title}</div>}
            <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
              {items.map((item, i) => {
                const itemStart = 10 + i * itemStagger;
                const itemProgress = spring({ fps, frame: Math.max(0, frame - itemStart),
                  config: { damping: 16, stiffness: Math.round(110 * sMul) }, durationInFrames: 16 });
                const color = i % 2 === 0 ? theme.primaryColor : theme.secondaryColor;
                return <div key={i} style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", gap: "20px",
                  opacity: itemProgress, transform: `translateY(${interpolate(itemProgress, [0, 1], [20, 0])}px)`,
                  padding: "18px 22px", background: i % 2 === 0 ? "rgba(255,255,255,0.075)" : "rgba(255,255,255,0.045)",
                  border: `1px solid ${color}55`, borderLeft: `8px solid ${color}`, borderRadius: "14px" }}>
                  <div style={{ width: "58px", height: "58px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
                    borderRadius: "14px", background: `${color}22`, border: `2px solid ${color}`, color,
                    fontFamily: getFontFamily(theme.fontFamilyName), fontSize: `${fs(27)}px`, fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight }}>
                    {i + 1}
                  </div>
                  <div style={{ color: "#f7f9fc", fontFamily: getFontFamily(theme.fontFamilyName),
                    fontSize: `${fs(34)}px`, fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight, lineHeight: 1.18 }}>
                    {item}
                  </div>
                </div>;
              })}
            </div>
          </div>
        </AbsoluteFill>
      );
    }

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        {/* Title as lower-third */}
        {title && (
          <LowerThird
            title={title}
            accentColor={theme.secondaryColor}
            secondaryColor={theme.primaryColor}
            durationInFrames={durationInFrames}
            variant="accent-bar"
            fontFamily={getFontFamily(theme.fontFamilyName)}
            titleWeight={FONT_METRICS[theme.fontFamilyName].displayWeight}
            palette={palette}
            finish={finish}
          />
        )}
        <div style={{ position: "absolute", top: isQuizGrid ? "26%" : "18%", left: "8%", right: "8%", zIndex: 20, display: "flex", flexDirection: "column", gap: isQuizGrid ? "16px" : "10px", transform: packSkin ? `scale(${packSkin.quizRowScale})` : undefined }}>
          {!title && <div style={{ height: "10px" }} />}
          {items.map((item, i) => {
            const itemStart = 12 + i * itemStagger;
            const localFrame = Math.max(0, frame - itemStart);
            const itemProgress = spring({ fps, frame: localFrame, config: { damping: 16, stiffness: Math.round(110 * sMul) }, durationInFrames: 16 });
            const enterSign = packSkin && packSkin.quizEnterFrom === "alternate" && i % 2 === 1 ? 1 : -1;
            const itemX = interpolate(itemProgress, [0, 1], [enterSign * 50, 0]);
            const itemScale = interpolate(itemProgress, [0, 1], [0.9, 1]);
            const color = i % 2 === 0 ? theme.primaryColor : theme.secondaryColor;

            // Animated check mark
            const checkProgress = spring({ fps, frame: Math.max(0, localFrame - 8), config: { damping: 12, stiffness: 130 }, durationInFrames: 12 });
            const checkScale = interpolate(checkProgress, [0, 1], [0, 1]);

            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  opacity: itemProgress,
                  transform: `translateX(${itemX}px) scale(${itemScale})`,
                  padding: "14px 20px",
                  background: ft.panelBg(palette),
                  backdropFilter: "blur(10px)",
                  borderRadius: `${ft.radiusPanel}px`,
                  borderLeft: `${ft.accentBarWidth}px solid ${color}`,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.04), 0 4px 16px rgba(0,0,0,0.3)`,
                }}
              >
                <div
                  style={{
                    width: isQuizGrid ? "52px" : "44px",
                    height: isQuizGrid ? "52px" : "44px",
                    borderRadius: packSkin && packSkin.quizBadge === "square" ? "12px" : "50%",
                    background: `linear-gradient(135deg, ${color}30, ${color}60)`,
                    border: `2px solid ${color}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: isQuizGrid ? "26px" : "24px",
                    fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
                    fontFamily: getFontFamily(theme.fontFamilyName),
                    color: "#fff",
                    flexShrink: 0,
                    transform: `scale(${checkScale})`,
                    boxShadow: `0 0 10px ${color}30`,
                  }}
                >
                  {isQuizGrid ? String.fromCharCode(65 + i) : i + 1}
                </div>
                <div style={{ fontSize: `${fs(isQuizGrid ? 34 : 30)}px`, color: "#fff", fontWeight: FONT_METRICS[theme.fontFamilyName].bodyWeight, fontFamily: getFontFamily(theme.fontFamilyName), lineHeight: 1.3 }}>
                  {item}
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  // --- CTA (Call-to-Action) scene (animated gradient border button) ---
  if (type === "cta") {
    // Button entrance: one clean settle from 0.85 — a 0.5-scale pop-in with
    // heavy overshoot plus stacked perpetual pulses read as "make it pop".
    const buttonEntrance = spring({
      fps,
      frame: Math.max(0, frame - 20),
      config: { damping: 13, stiffness: Math.round(170 * sMul), mass: 0.6 },
      durationInFrames: 16,
    });
    const buttonScale = interpolate(buttonEntrance, [0, 1], [0.85, 1]);
    const buttonOpacity = interpolate(buttonEntrance, [0, 1], [0, 1]);
    // Ambience is gated until the entrance has settled, and kept subtle
    const settledFrame = Math.max(0, frame - 45);
    const buttonPulse = frame > 45 ? 1 + Math.sin(settledFrame * 0.08) * 0.015 : 1;
    // Specular sweep: a soft white band crosses the pill once every ~75 frames
    // (replaces the perpetually spinning conic border — a dated trope).
    const sweepT = frame > 50 ? ((frame - 50) % 75) / 18 : -1;
    const sweepX = sweepT >= 0 && sweepT <= 1 ? interpolate(sweepT, [0, 1], [-30, 130]) : -100;
    const buttonGlow = 20;
    const ctaMetrics = FONT_METRICS[theme.fontFamilyName];

    // Arrow: one eased nudge per cycle instead of endless wiggling
    const arrowX =
      frame > 45
        ? interpolate(settledFrame % 45, [0, 8, 16, 45], [0, 7, 0, 0], {
            easing: Easing.inOut(Easing.quad),
          })
        : 0;

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        <div style={{ position: "absolute", top: "30%", left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: "28px", zIndex: 20, padding: "0 8%" }}>
          {title && (
            <AnimatedText
              text={title}
              glowColor={theme.secondaryColor}
              fontFamilyName={theme.fontFamilyName}
              overlayType={theme.overlayType}
              animationMode={animMode}
              fontSize={theme.overlayType === "vhs-glitch" ? 46 : 50}
              fontScale={fscale}
              textCase={look.titleCase}
              treatment={titleTreatment}
              springMul={sMul}
              finish={finish}
            />
          )}
          {text && (
            <AnimatedText text={text} glowColor={theme.primaryColor} fontFamilyName={theme.fontFamilyName} overlayType={theme.overlayType} animationMode={animMode} fontSize={30} fontScale={fscale} textCase={look.titleCase} springMul={sMul} finish={finish} />
          )}
          {/* CTA Button — static gradient border + periodic specular sweep */}
          <div
            style={{
              transform: `scale(${buttonScale * buttonPulse})`,
              opacity: buttonOpacity,
              position: "relative",
              padding: "3px",
              borderRadius: `${ft.radiusPill}px`,
              background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`,
              boxShadow: `0 0 ${buttonGlow}px ${withAlpha(theme.primaryColor, 0.3)}, ${ft.panelShadow}`,
            }}
          >
            <div
              style={{
                position: "relative",
                overflow: "hidden",
                padding: "20px 56px",
                background: finish === "print" ? theme.primaryColor : "rgba(4,6,10,0.82)",
                borderRadius: `${ft.radiusPill === 999 ? 999 : Math.max(2, ft.radiusPill - 2)}px`,
                fontSize: `${fs(32)}px`,
                fontWeight: ctaMetrics.displayWeight,
                fontFamily: getFontFamily(theme.fontFamilyName),
                color: finish === "print" ? inkOn(theme.primaryColor) : "#ffffff",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                textAlign: "center",
                display: "flex",
                alignItems: "center",
                gap: "12px",
                justifyContent: "center",
              }}
            >
              {ctaText ?? subtitle ?? "GET STARTED"}
              <span style={{ transform: `translateX(${arrowX}px)`, display: "inline-block", fontSize: `${fs(28)}px` }}>→</span>
              {/* Specular sweep band */}
              {sweepX > -60 && (
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: `${sweepX}%`,
                    width: "30%",
                    background: "linear-gradient(105deg, transparent, rgba(255,255,255,0.22), transparent)",
                    pointerEvents: "none",
                  }}
                />
              )}
            </div>
          </div>
          {subtitle && !ctaText && (
            <div style={{ fontSize: "28px", color: "rgba(255,255,255,0.6)", textAlign: "center", textShadow: haloShadow(28) }}>
              {subtitle}
            </div>
          )}
        </div>
      </AbsoluteFill>
    );
  }

  if (type === "outro") {
    // Spring animations for logo entrance
    const logoEntrance = spring({
      fps,
      frame: Math.max(0, frame - 10),
      config: { damping: 12, stiffness: Math.round(90 * sMul), mass: 0.8 },
      durationInFrames: 25,
    });
    const logoScale = interpolate(logoEntrance, [0, 1], [0.7, 1]);
    const logoOpacity = interpolate(logoEntrance, [0, 1], [0, 1]);

    // Handle name fade-in
    const handleEntrance = spring({
      fps,
      frame: Math.max(0, frame - 25),
      config: { damping: 15, stiffness: Math.round(80 * sMul) },
      durationInFrames: 20,
    });
    const handleOpacity = interpolate(handleEntrance, [0, 1], [0, 1]);
    const handleY = interpolate(handleEntrance, [0, 1], [20, 0]);

    // Steady glow — oscillating multi-layer shadows fight video compression
    const glowIntensity = 20;

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        {/* Prism giant masked word behind the outro logo/CTA stack */}
        {prismBase > 0 && prism.giantWord && (
          <GiantWord
            title={title || "FOLLOW"}
            imageUrl={imageUrl}
            fontFamilyName={theme.fontFamilyName}
            palette={palette}
            durationInFrames={durationInFrames}
          />
        )}
        {/* Celebratory particle burst radiating from behind the logo */}
        <ParticleBurst
          originX={50}
          originY={45}
          count={14}
          startFrame={10}
          durationInFrames={48}
          seed={(seed >>> 0) + 202}
          colors={[theme.primaryColor, theme.secondaryColor, "#ffffff"]}
          maxRadius={48}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 20,
            padding: "0 8%",
          }}
        >
          {/* One finish-aware brand card: kicker + logo + name + handle read
              as a single designed unit instead of loose floating elements. */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "30px",
              padding: "52px 60px",
              background: ft.panelBg(palette),
              border: ft.panelBorder(palette),
              borderRadius: ft.radiusPanel,
              boxShadow: ft.panelShadow,
              transform: `scale(${logoScale})`,
              opacity: logoOpacity,
            }}
          >
            {/* Kicker — brand chrome face; "follow" matches the spoken VO
                ("Follow Neon Node…"); "subscribe" is the wrong verb on IG */}
            <div
              style={{
                fontFamily: BRAND.family,
                fontWeight: BRAND.strongWeight,
                fontSize: "24px",
                letterSpacing: "0.2em",
                textTransform: "uppercase",
                color: clampAccentLuminance(theme.secondaryColor),
                textShadow: readableGlow(`0 0 10px ${theme.secondaryColor}40`, 24),
              }}
            >
              FOLLOW FOR MORE
            </div>

            {/* Neon Node Logo */}
            <div
              style={{
                position: "relative",
                width: "200px",
                height: "200px",
                borderRadius: "24px",
                padding: "4px",
                background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`,
                boxShadow: `0 0 ${glowIntensity}px ${theme.primaryColor}60, 0 0 ${glowIntensity * 1.5}px ${theme.secondaryColor}40`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={imageUrl || staticFile("tech_logo.png")}
                style={{
                  width: "100%",
                  height: "100%",
                  borderRadius: "20px",
                  objectFit: "contain",
                  backgroundColor: "rgba(0,0,0,0.8)",
                  padding: "16px",
                }}
                alt="Neon Node Logo"
              />
            </div>

            {/* Brand Name & Handle */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "16px",
                opacity: handleOpacity,
                transform: `translateY(${handleY}px)`,
              }}
            >
              <AnimatedText
                text={title || "NEON NODE"}
                glowColor={theme.primaryColor}
                fontFamilyName={theme.fontFamilyName}
                overlayType={theme.overlayType}
                animationMode={animMode}
                fontSize={54}
                finish={finish}
              />
              <div
                style={{
                  fontSize: "24px",
                  color: "rgba(255,255,255,0.85)",
                  fontFamily: BRAND.family,
                  fontWeight: BRAND.chromeWeight,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  padding: "9px 22px",
                  borderRadius: 999,
                  background: withAlpha(palette.ink, 0.7),
                  border: `1px solid ${withAlpha(palette.edge, 0.5)}`,
                }}
              >
                {/* The props carry the real handle in `text` (from
                    INSTAGRAM_TECH_USERNAME) — hardcoding it here once shipped
                    a stale "@neon.node" */}
                {text || "@neon.node"}
              </div>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // ========================================================================
  // DATA-DRIVEN SCENES (article: animated charts, ratings, UI demos).
  // Each renders only when its data is present; otherwise it falls through to
  // the SPLIT default below, so a chart scene with no data never breaks.
  // ========================================================================

  // Shared shell for chart / rating scenes: a heading with a draw-on underline,
  // the visual centered in a glass panel, and an optional caption underneath.
  const DataSceneShell = (opts: {
    heading?: string;
    caption?: string;
    children: React.ReactNode;
    panelPadding?: string;
  }) => (
    <AbsoluteFill>
      {BackgroundLayer}
      {SharedLayers}
      <div
        style={{
          position: "absolute",
          top: "14%",
          left: "7%",
          right: "7%",
          bottom: "26%",
          zIndex: 20,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "24px",
        }}
      >
        {opts.heading && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
            <AnimatedText
              text={opts.heading}
              glowColor={theme.secondaryColor}
              fontFamilyName={theme.fontFamilyName}
              overlayType={theme.overlayType}
              animationMode={sceneIndex === 0 ? "none" : animMode}
              fontSize={theme.overlayType === "vhs-glitch" ? 38 : 42}
              fontScale={fscale}
              textCase={look.titleCase}
              treatment={titleTreatment}
              springMul={sMul}
              finish={finish}
            />
            <DrawnUnderline width={200} color1={theme.primaryColor} color2={theme.secondaryColor} startFrame={14} />
          </div>
        )}
        <GlassCard
          accentColor={theme.primaryColor}
          style={{
            padding: opts.panelPadding ?? "32px 28px",
            width: "100%",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            borderRadius: `${ft.radiusPanel}px`,
            background: ft.panelBg(palette),
            boxShadow: ft.panelShadow,
          }}
        >
          {opts.children}
        </GlassCard>
        {opts.caption && (
          <div
            style={{
              fontSize: `${fs(26)}px`,
              color: "rgba(255,255,255,0.8)",
              fontFamily: getFontFamily(theme.fontFamilyName),
              textAlign: "center",
              maxWidth: "92%",
              lineHeight: 1.3,
              textShadow: readableGlow("", 26, 1.4),
            }}
          >
            {opts.caption}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );

  // --- BAR CHART scene ---
  if (type === "bar-chart" && chartData && chartData.length >= 1) {
    // data-rankings pack (M6): the WITHHELD-#1 beat — the leader bar's label
    // reads "???" until the scene's last ~1.5s, then flips to the real name.
    // Data arrives ASCENDING from the pack post-processor, so the leader is
    // the max bar and already animates last; masking is label-only (bar
    // heights never change → no reflow, deterministic, frame-driven).
    // Absent formatPack = legacy bar-chart, byte-identical.
    let displayData = chartData;
    if (theme.formatPack === "data-rankings" && chartData.length >= 2) {
      const maxIdx = chartData.reduce(
        (a, c, i, arr) => (c.value > arr[a].value ? i : a), 0);
      const revealFrame = Math.max(30, durationInFrames - 45);
      if (frame < revealFrame) {
        displayData = chartData.map((d, i) => (i === maxIdx ? { ...d, label: "???" } : d));
      }
    }
    return DataSceneShell({
      heading: title,
      caption: subtitle,
      children: (
        <BarChart
          data={displayData}
          primaryColor={theme.primaryColor}
          secondaryColor={theme.secondaryColor}
          fontFamily={getFontFamily(theme.fontFamilyName)}
          startFrame={12}
        />
      ),
    });
  }

  // --- DONUT / PIE CHART scene ---
  if (type === "chart" && chartData && chartData.length >= 1) {
    return DataSceneShell({
      heading: title,
      caption: subtitle,
      panelPadding: "26px",
      children: (
        <DonutChart
          data={chartData}
          primaryColor={theme.primaryColor}
          secondaryColor={theme.secondaryColor}
          fontFamily={getFontFamily(theme.fontFamilyName)}
          startFrame={12}
        />
      ),
    });
  }

  // --- LINE CHART scene ---
  if (type === "line-chart" && chartData && chartData.length >= 2) {
    return DataSceneShell({
      heading: title,
      caption: subtitle,
      children: (
        <LineChart
          data={chartData}
          primaryColor={theme.primaryColor}
          secondaryColor={theme.secondaryColor}
          fontFamily={getFontFamily(theme.fontFamilyName)}
          startFrame={12}
        />
      ),
    });
  }

  // --- RATING scene (star rating with partial clip-path fill + count-up) ---
  if (type === "rating" && typeof ratingValue === "number") {
    return DataSceneShell({
      heading: title,
      caption: subtitle ?? (text && !/^\d/.test(text) ? text : undefined),
      panelPadding: "40px 30px",
      children: (
        <StarRating
          value={ratingValue}
          max={ratingMax ?? 5}
          primaryColor={theme.primaryColor}
          secondaryColor={theme.secondaryColor}
          fontFamily={getFontFamily(theme.fontFamilyName)}
          startFrame={10}
          idPrefix={`sr${sceneIndex}`}
        />
      ),
    });
  }

  // --- UI-DEMO scene (simulated app walkthrough: cursor + typing + results) ---
  // The article's flagship idea — a product/app demo built entirely in code:
  // a moving cursor (never teleports), a click ripple, a field that types
  // itself, a loading spinner, then results that check in one by one.
  if (type === "ui-demo") {
    const ff = getFontFamily(theme.fontFamilyName);
    const query = (text || title || "search anything").slice(0, 30);
    const rows = (listItems && listItems.length
      ? listItems
      : subtitle
      ? [subtitle]
      : ["Result found", "Ready to go"]
    ).slice(0, 4);
    // Timeline is BUDGETED against the scene length so the full beat (type →
    // load → results → click) always lands — even on a short 90-frame scene,
    // where a fixed timeline used to push the results past the end.
    const budget = durationInFrames;
    const typeStart = Math.round(budget * 0.12);
    const typeEnd = Math.round(budget * 0.48);
    const typeFrames = Math.max(6, typeEnd - typeStart);
    // Chars/sec chosen so the query finishes typing exactly by typeEnd.
    const CPS = Math.max(6, query.length / (typeFrames / fps));
    const fieldClick = Math.max(6, typeStart - 4);
    const spinnerStart = typeEnd + 2;
    const spinnerDur = Math.max(8, Math.round(budget * 0.1));
    const resultsStart = spinnerStart + spinnerDur;
    const rowSpan = Math.max(4, Math.min(8, Math.floor((budget * 0.86 - resultsStart) / Math.max(1, rows.length))));
    const rowsEnd = resultsStart + rows.length * rowSpan;
    const buttonClick = Math.min(budget - 6, rowsEnd + 8);

    const windowIn = spring({ fps, frame, config: { damping: 18, stiffness: 120, mass: 0.7 }, durationInFrames: 12 });

    // Cursor clicks the field just before typing, holds, then travels to the
    // button and clicks it around buttonClick (holds derived from a 14f travel).
    const cStart = 4;
    const cTravel = 14;
    const cursorWaypoints: CursorWaypoint[] = [
      { x: 30, y: 26, hold: Math.max(0, fieldClick - cStart - cTravel) },
      { x: 50, y: 34, hold: Math.max(4, buttonClick - fieldClick - cTravel) },
      { x: 50, y: 70 },
    ];

    const btnIn = spring({ fps, frame: Math.max(0, frame - rowsEnd), config: { damping: 14, stiffness: 160, mass: 0.6 }, durationInFrames: 14 });
    const depress = frame >= buttonClick && frame < buttonClick + 6 ? 0.95 : 1;

    return (
      <AbsoluteFill>
        {BackgroundLayer}
        {SharedLayers}
        {/* App window */}
        <div
          style={{
            position: "absolute",
            top: "20%",
            left: "11%",
            right: "11%",
            bottom: "27%",
            zIndex: 20,
            opacity: windowIn,
            transform: `translateY(${interpolate(windowIn, [0, 1], [30, 0])}px) scale(${interpolate(windowIn, [0, 1], [0.94, 1])})`,
            display: "flex",
            flexDirection: "column",
            borderRadius: "20px",
            overflow: "hidden",
            background: "rgba(12,14,20,0.82)",
            backdropFilter: "blur(16px)",
            border: `1px solid ${theme.primaryColor}30`,
            boxShadow: `0 24px 70px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04)`,
          }}
        >
          {/* Chrome header */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "14px 18px", background: "rgba(255,255,255,0.05)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
            <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#ff5f57" }} />
            <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#febc2e" }} />
            <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#28c840" }} />
            <div style={{ flex: 1, marginLeft: "12px", padding: "6px 14px", borderRadius: "8px", background: "rgba(255,255,255,0.06)", fontSize: "18px", color: "rgba(255,255,255,0.6)", fontFamily: BRAND_MONO.family, fontWeight: BRAND_MONO.weight, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              ILLUSTRATION{title ? ` · ${title}` : " · Example interface"}
            </div>
          </div>
          {/* Body */}
          <div style={{ position: "relative", flex: 1, padding: "26px 26px", display: "flex", flexDirection: "column", gap: "18px" }}>
            <TypingField
              text={query}
              startFrame={typeStart}
              charsPerSec={CPS}
              label={subtitle || "PROMPT"}
              placeholder="Type here…"
              accentColor={theme.primaryColor}
              fontFamily={ff}
            />
            {/* Results appear after the loading spinner */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {rows.map((r, i) => {
                const rs = resultsStart + i * rowSpan;
                const p = spring({ fps, frame: Math.max(0, frame - rs), config: { damping: 18, stiffness: 130 }, durationInFrames: 12 });
                if (frame < rs) return null;
                return (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      opacity: p,
                      transform: `translateX(${interpolate(p, [0, 1], [-24, 0])}px)`,
                      padding: "10px 14px",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.05)",
                      border: "1px solid rgba(255,255,255,0.06)",
                    }}
                  >
                    <AnimatedCheck size={30} color={theme.primaryColor} startFrame={rs + 4} />
                    <div style={{ fontSize: "24px", color: "#fff", fontFamily: ff, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r}</div>
                  </div>
                );
              })}
            </div>
            {/* CTA button inside the app */}
            {ctaText && frame >= rowsEnd - 2 && (
              <div style={{ marginTop: "auto", display: "flex", justifyContent: "center" }}>
                <div
                  style={{
                    transform: `scale(${interpolate(btnIn, [0, 1], [0.8, 1]) * depress})`,
                    opacity: btnIn,
                    padding: "14px 40px",
                    borderRadius: "40px",
                    background: `linear-gradient(90deg, ${theme.primaryColor}, ${theme.secondaryColor})`,
                    color: "#fff",
                    fontSize: "26px",
                    fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
                    fontFamily: ff,
                    letterSpacing: "2px",
                    textTransform: "uppercase",
                    boxShadow: `0 8px 24px ${theme.primaryColor}50`,
                  }}
                >
                  {ctaText}
                </div>
              </div>
            )}
            {/* Loading spinner overlays the body while "fetching" */}
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
              <LoadingSpinner startFrame={spinnerStart} durationInFrames={spinnerDur} size={64} color={theme.primaryColor} />
            </div>
          </div>
        </div>
        {/* Click ripples at the field and the button */}
        <ClickRipple x={50} y={34} startFrame={fieldClick} color={theme.primaryColor} />
        <ClickRipple x={50} y={70} startFrame={buttonClick} color={theme.secondaryColor} />
        {/* The cursor, above everything */}
        <AnimatedCursor waypoints={cursorWaypoints} startFrame={cStart} travelFrames={cTravel} color="#ffffff" />
      </AbsoluteFill>
    );
  }

  // --- SPLIT scene (default/fallback — now uses lower-third layout) ---
  // Title goes into a lower-third, main text stays centered
  return (
    <AbsoluteFill>
      {BackgroundLayer}
      {SharedLayers}
      {/* Lower-third for title */}
      {title && (
        <LowerThird
          title={title}
          subtitle={subtitle}
          accentColor={theme.primaryColor}
          secondaryColor={theme.secondaryColor}
          durationInFrames={durationInFrames}
          variant="accent-bar"
          fontFamily={getFontFamily(theme.fontFamilyName)}
          titleWeight={FONT_METRICS[theme.fontFamilyName].displayWeight}
          palette={palette}
          finish={finish}
        />
      )}
      {/* Main text stack — anchor + alignment follow the look's text layout.
          Counter-parallax against the camera pan (calm looks stay planar). */}
      <div style={{ position: "absolute", top: textLayout === "banner-low" ? "48%" : textLayout === "top-ticker" ? "16%" : "35%", left: 0, right: 0, display: "flex", flexDirection: "column", gap: "16px", zIndex: 20, transform: `${look.motion === "calm" ? "" : `translate(${(-basePanX * 0.15).toFixed(2)}px, ${(-basePanY * 0.15).toFixed(2)}px)`}${textPunchTransform}` || undefined, transformOrigin: textPunch?.origin, ...stackStyle }}>
        {text && (
          <AnimatedText
            text={text}
            glowColor={theme.primaryColor}
            fontFamilyName={theme.fontFamilyName}
            overlayType={theme.overlayType}
            animationMode={animMode}
            fontScale={fscale}
            textCase={look.titleCase}
            align={textAlignMode}
            treatment={titleTreatment === "gradient-fill" ? "gradient-fill" : "solid"}
            springMul={sMul}
            finish={finish}
            landingPop={micro.has("landing-pop")}
            emphasisSweep={micro.has("emphasis-sweep")}
            sweepFrame={energy.kineticStart}
            statHitFrame={energy.kineticStart}
          />
        )}
        {!title && subtitle && (
          <AnimatedText
            text={subtitle}
            glowColor={theme.primaryColor}
            fontFamilyName={theme.fontFamilyName}
            overlayType={theme.overlayType}
            animationMode={animMode}
            fontSize={theme.overlayType === "vhs-glitch" ? 26 : 30}
            fontScale={fscale}
            textCase={look.titleCase}
            align={textAlignMode}
            springMul={sMul}
            finish={finish}
          />
        )}
        {secondaryText && (
          <div style={{
            fontSize: `${fs(28)}px`,
            color: theme.secondaryColor,
            fontFamily: getFontFamily(theme.fontFamilyName),
            fontWeight: FONT_METRICS[theme.fontFamilyName].bodyWeight,
            textShadow: readableGlow(ft.textGlow(theme.secondaryColor), fs(28), 1.2),
            backgroundColor: ft.panelBg(palette),
            backdropFilter: "blur(8px)",
            padding: "10px 20px",
            borderRadius: `${ft.radiusChip}px`,
            border: ft.panelBorder(palette),
            letterSpacing: "0.07em",
            textTransform: "uppercase",
          }}>
          {secondaryText}
          </div>
        )}
      </div>
    </AbsoluteFill>
    );
};

// Every scene layout reserves its text bands assuming captions live at the
// bottom (see the heroTop comment): "center" sits exactly on metric/countdown
// numbers and "top" on list/comparison/data headers, and at zIndex 40 the
// caption always wins. All positions therefore clamp to the bottom band; the
// parameter survives only for props-JSON compatibility.
/**
 * Bottom edge the hero stack must stay above. The caption wrapper sits at
 * bottom:24% and its box adds 16px of padding, putting its top edge near 71%;
 * 67% leaves room for that plus the entrance transforms that shift blocks
 * during the first second, when the collision is most visible.
 */
const HERO_BOTTOM_LIMIT_PCT = 67;
/** Highest the stack may be raised to. Above this it collides with the HUD. */
const HERO_TOP_MIN_PCT = 12;

const getSubtitleWrapperStyle = (_position?: "top" | "center" | "bottom"): React.CSSProperties => {
  return {
    position: "absolute",
    width: "100%",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 40,
    bottom: "24%",
  };
};

const getSubtitleBoxStyle = (
  theme: ThemeProps,
  palette: Palette,
  finish: Finish,
): React.CSSProperties => {
  const isRetro = theme.overlayType === "vhs-glitch";
  const ft = FINISH_TOKENS[finish] ?? FINISH_TOKENS.neon;
  return {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    padding: "16px 28px",
    // 78% keeps the box clear of Instagram's right-side icon rail (~120px of
    // the 1080px width is covered by UI) while staying centered.
    maxWidth: "78%",
    background: isRetro ? "rgba(0, 0, 0, 0.65)" : ft.panelBg(palette),
    backdropFilter: "blur(12px)",
    borderRadius: `${ft.radiusPanel}px`,
    border: isRetro ? "3px solid #ffffff" : ft.panelBorder(palette) || "1px solid rgba(255, 255, 255, 0.1)",
    boxShadow: isRetro ? "5px 5px 0px rgba(0,0,0,1)" : ft.panelShadow,
  };
};

interface Word {
  text: string;
  start: number;
  end: number;
}

interface Phrase {
  words: Word[];
  start: number;
  end: number;
  styleIndex: number;
}

// Max characters per phrase — keeps a phrase short enough to fit on ONE line
// at full subtitle size, so words never wrap (let alone break mid-word).
const PHRASE_MAX_CHARS = 24;

const groupSubtitlesIntoPhrases = (subtitles: Word[]): Phrase[] => {
  const phrases: Phrase[] = [];
  let currentWords: Word[] = [];

  for (let i = 0; i < subtitles.length; i++) {
    const word = subtitles[i];
    const prevWord = currentWords[currentWords.length - 1];
    const currentChars = currentWords.reduce((acc, w) => acc + w.text.length + 1, 0);

    // Start a new phrase if:
    // 1. Current phrase has 4 words
    // 2. Or adding this word would exceed the one-line character budget
    // 3. Or there is a significant pause between words (> 0.5 seconds)
    // 4. Or it's the first word
    const isNewPhrase = currentWords.length === 0 ||
                        currentWords.length >= 4 ||
                        currentChars + word.text.length > PHRASE_MAX_CHARS ||
                        (prevWord && (word.start - prevWord.end) > 0.5);
                        
    if (isNewPhrase && currentWords.length > 0) {
      phrases.push({
        words: currentWords,
        start: currentWords[0].start,
        end: currentWords[currentWords.length - 1].end,
        styleIndex: phrases.length,
      });
      currentWords = [];
    }
    
    currentWords.push(word);
  }
  
  if (currentWords.length > 0) {
    phrases.push({
      words: currentWords,
      start: currentWords[0].start,
      end: currentWords[currentWords.length - 1].end,
      styleIndex: phrases.length,
    });
  }
  
  return phrases;
};

// Font size that guarantees the whole phrase fits on one line inside the
// subtitle box (~85% of a 1080px frame). Never drops below the 28px
// mobile-readability floor; single overlong words shrink instead of splitting.
const getPhraseFontSize = (phrase: Phrase, wordOverheadPx = 16): number => {
  const chars =
    phrase.words.reduce((acc, w) => acc + w.text.length, 0) +
    Math.max(0, phrase.words.length - 1);
  // ~0.62em average glyph width for a bold sans + per-word margin/padding
  const available = 860 - phrase.words.length * wordOverheadPx;
  return Math.max(28, Math.min(36, Math.floor(available / (chars * 0.62))));
};

// Stat tokens (numbers, percents, prices) get the accent color in captions —
// data is what the viewer should catch, and color-coding it is a standard
// pro-caption habit. Color-only (never size/weight), so metrics stay constant
// and the one-line guarantee holds.
const isStatToken = (t: string) => /[\d%$]/.test(t);

const KaraokeSubtitles: React.FC<{
  subtitles: Array<{ text: string; start: number; end: number }>;
  theme: ThemeProps;
  palette: Palette;
  finish: Finish;
  /** word-pulse micro-detail: sustained breathing scale on the active word. */
  wordPulse?: boolean;
  /** Beat grid (frames per beat) — syncs the pulse to the music (Q34:b). */
  beatFrames?: number;
  /** Style-epoch index — rotates which caption style each seed lands on. */
  styleEpoch?: number;
}> = ({ subtitles, theme, palette, finish, wordPulse, beatFrames, styleEpoch }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  // Group words into static phrases
  const phrases = React.useMemo(() => {
    return groupSubtitlesIntoPhrases(subtitles);
  }, [subtitles]);

  // ONE karaoke style per video (seed-picked). Rotating styles per phrase
  // within a single video reads as randomized template output; cross-video
  // variety is preserved by the seed.
  // 0 bounce / 1 pill / 2 neon / 3 grow-lift / 4 underline sweep /
  // 5 spoken-word pop-in (words materialize as spoken, each in its own pill) /
  // 6 karaoke fill (color sweeps through the active word).
  // styleEpoch rotates which style each seed lands on — the channel's caption
  // "look of the week" drifts per era (epoch 0/absent = historical mapping).
  const styleType = (((theme.seed ?? 0) >>> 3) + (styleEpoch ?? 0) * 3) % 7;

  // Find active phrase
  const activePhraseIndex = phrases.findIndex(
    (p) => currentTime >= p.start && currentTime <= p.end
  );

  if (activePhraseIndex === -1) {
    // Style 5's whole idea is that words DON'T pre-show — no lead-in preview.
    if (styleType === 5) return null;
    // Static dim lead-in for the 8 frames before the next phrase starts (the
    // old spring evaluated at negative frames and rendered at scale 0).
    const nextPhraseIndex = phrases.findIndex((p) => p.start > currentTime);
    if (nextPhraseIndex === -1) return null;
    const phrase = phrases[nextPhraseIndex];
    const phraseStartFrame = phrase.start * fps;
    if (frame < phraseStartFrame - 8) return null;

    const leadOpacity = interpolate(
      frame,
      [phraseStartFrame - 8, phraseStartFrame],
      [0, 0.35],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
    );
    const previewFontSize = getPhraseFontSize(phrase);
    return (
      <div style={getSubtitleWrapperStyle(theme.subtitlePosition)}>
        <div style={{ ...getSubtitleBoxStyle(theme, palette, finish), opacity: leadOpacity }}>
          {phrase.words.map((word, idx) => (
            <span
              key={idx}
              style={{
                color: "rgba(255, 255, 255, 0.4)",
                margin: "0 8px",
                fontSize: `${previewFontSize}px`,
                fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
                fontFamily: getFontFamily(theme.fontFamilyName),
                display: "inline-block",
                whiteSpace: "nowrap",
              }}
            >
              {word.text}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const phrase = phrases[activePhraseIndex];

  // Last STARTED word. findIndex over start..end ranges returns -1 inside the
  // natural gaps in ASR word timings, which flipped already-spoken words back
  // to dim several times a second — constant flicker.
  let activeWordIndex = -1;
  for (let i = 0; i < phrase.words.length; i++) {
    if (currentTime >= phrase.words[i].start) activeWordIndex = i;
  }

  // Phrase box: settle in from 96% + quick fade — never scale a caption from
  // zero. Fade out over the trailing gap (skipped when the next phrase butts
  // up directly, so contiguous speech never blinks).
  const phraseStartFrame = phrase.start * fps;
  const phraseEndFrame = phrase.end * fps;
  const relativeFrame = frame - phraseStartFrame;
  const boxIn = spring({
    frame: relativeFrame,
    fps,
    config: { damping: 200, stiffness: 160, mass: 0.6 },
    durationInFrames: 8,
  });
  const boxScale = interpolate(boxIn, [0, 1], [0.96, 1]);
  const nextPhrase = phrases[activePhraseIndex + 1];
  const hasTrailingGap = !nextPhrase || nextPhrase.start - phrase.end > 0.15;
  const boxOpacity =
    interpolate(relativeFrame, [0, 5], [0, 1], {
      easing: Easing.out(Easing.quad),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }) *
    (hasTrailingGap
      ? interpolate(frame, [phraseEndFrame - 4, phraseEndFrame], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1);

  // Style 1's constant pill padding (24px) + 4px margins widens every word —
  // budget for it so the one-line guarantee (no wrapping, no split words) holds.
  // Style 5's per-word pills are wider still (28px padding + 8px margins).
  const phraseFontSize = `${getPhraseFontSize(phrase, styleType === 1 ? 28 : styleType === 5 ? 38 : 16)}px`;

  // Style 5 drops the shared caption box entirely — every spoken word carries
  // its own pill, so a mostly-empty container plate would just read as a slab.
  const boxOverride: React.CSSProperties =
    styleType === 5
      ? { background: "transparent", backdropFilter: "none", border: "none", boxShadow: "none" }
      : {};

  return (
    <div style={getSubtitleWrapperStyle(theme.subtitlePosition)}>
      <div style={{ ...getSubtitleBoxStyle(theme, palette, finish), ...boxOverride, opacity: boxOpacity, transform: `scale(${boxScale})` }}>
        {phrase.words.map((word, idx) => {
          const isActive =
            idx === activeWordIndex && currentTime <= word.end + 0.08;
          const isPast =
            idx < activeWordIndex || (idx === activeWordIndex && !isActive);

          const wordRelativeFrame = frame - word.start * fps;
          const wordBounce = spring({
            frame: wordRelativeFrame,
            fps,
            config: { damping: 14, mass: 0.5, stiffness: 160 },
            durationInFrames: 10,
          });
          // Highlight resolve driven explicitly from frames — CSS `transition`
          // never runs in Remotion (each frame renders independently).
          const wordT = interpolate(wordRelativeFrame, [0, 3], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });

          let wordStyle: React.CSSProperties = {};

          if (styleType === 0) {
            // Style 0: Bounce Highlight
            wordStyle = {
              color: isActive
                ? theme.primaryColor
                : isPast
                ? "#ffffff"
                : "rgba(255, 255, 255, 0.4)",
              fontSize: phraseFontSize,
              transform: isActive
                ? `scale(${interpolate(wordBounce, [0, 1], [1.0, 1.1])})`
                : "scale(1.0)",
              textShadow: isActive
                ? `0 0 12px ${theme.primaryColor}${alphaHex(wordT * 0.5)}`
                : "none",
            };
          } else if (styleType === 1) {
            // Style 1: Karaoke Block / Pill — constant padding so the line
            // never reflows; only the background color animates.
            wordStyle = {
              color: isActive ? inkOn(theme.secondaryColor) : isPast ? "#ffffff" : "rgba(255, 255, 255, 0.4)",
              backgroundColor: isActive
                ? theme.secondaryColor
                : "transparent",
              padding: "4px 12px",
              borderRadius: "8px",
              fontSize: phraseFontSize,
              transform: isActive
                ? `scale(${interpolate(wordBounce, [0, 1], [1.0, 1.05])})`
                : "scale(1.0)",
              boxShadow: isActive
                ? "0 4px 10px rgba(0,0,0,0.3)"
                : "none",
            };
          } else if (styleType === 2) {
            // Style 2: Neon Glow (single soft layer — stacked 30px shadows
            // read as compression shimmer)
            wordStyle = {
              color: isActive ? "#ffffff" : isPast ? "#e2e8f0" : "rgba(255, 255, 255, 0.3)",
              fontSize: phraseFontSize,
              transform: isActive
                ? `scale(${interpolate(wordBounce, [0, 1], [1.0, 1.1])})`
                : "scale(1.0)",
              textShadow: isActive
                ? `0 0 12px ${theme.primaryColor}${alphaHex(wordT * 0.8)}`
                : "none",
            };
          } else if (styleType === 3) {
            // Style 3: Minimalist Grow & Lift
            wordStyle = {
              color: isActive ? theme.primaryColor : isPast ? "#ffffff" : "rgba(255, 255, 255, 0.4)",
              fontSize: phraseFontSize,
              transform: isActive
                ? `scale(${interpolate(wordBounce, [0, 1], [1.0, 1.1])}) translateY(${interpolate(wordBounce, [0, 1], [0, -3])}px)`
                : "scale(1.0) translateY(0px)",
            };
          } else if (styleType === 4) {
            // Style 4: Underline Sweep — a colored bar sweeps in under the
            // active word (constant metrics: border-bottom is always present,
            // only its color animates, so the line never reflows).
            wordStyle = {
              color: isActive || isPast ? "#ffffff" : "rgba(255, 255, 255, 0.4)",
              fontSize: phraseFontSize,
              borderBottom: `4px solid ${
                isActive ? `${theme.primaryColor}${alphaHex(wordT)}` : "transparent"
              }`,
              paddingBottom: "2px",
              transform: isActive
                ? `scale(${interpolate(wordBounce, [0, 1], [1.0, 1.06])})`
                : "scale(1.0)",
            };
          } else if (styleType === 5) {
            // Style 5: Spoken-word pop-in — the modern Reels caption: a word
            // exists ONLY once it is spoken, springing in inside its own pill;
            // the active word's pill is the accent color. Every span always
            // occupies layout (opacity/transform only), so nothing reflows.
            wordStyle = {
              // The ACTIVE pill is filled with the accent itself, so hardcoded
              // white failed on every light/pastel style pack. inkOn picks the
              // ink that actually contrasts — same fix the "boxed" title
              // treatment already carries.
              color: isActive ? inkOn(theme.primaryColor) : "#ffffff",
              fontSize: phraseFontSize,
              opacity: wordT,
              padding: "6px 14px",
              borderRadius: "10px",
              backgroundColor: isActive
                ? theme.primaryColor
                : "rgba(8, 10, 16, 0.78)",
              textShadow: isActive ? "0 1px 3px rgba(0,0,0,0.45)" : "none",
              transform: `translateY(${interpolate(wordBounce, [0, 1], [10, 0])}px) scale(${interpolate(wordBounce, [0, 1], [0.8, 1])})`,
              boxShadow: isActive
                ? `0 6px 18px ${theme.primaryColor}55`
                : "0 4px 12px rgba(0,0,0,0.35)",
            };
          } else {
            // Style 6: Karaoke Fill — the accent color sweeps left-to-right
            // through the active word (classic karaoke, done with a
            // background-clip gradient; color-only, so metrics are constant).
            if (isActive) {
              const wordSpan = Math.max(0.001, word.end - word.start);
              const wp = Math.min(1, Math.max(0, (currentTime - word.start) / wordSpan));
              // legibility-ok: the shared caption plate is on the CONTAINER
              // (getSubtitleBoxStyle), not this span, so clipping this span's
              // own background to the glyphs costs nothing — the substrate is
              // still painted behind the whole phrase. Style 5 is the only
              // variant that drops the container plate, and it gives every word
              // its own pill instead.
              wordStyle = {
                fontSize: phraseFontSize,
                backgroundImage: `linear-gradient(90deg, ${theme.primaryColor} ${wp * 100}%, rgba(255,255,255,0.38) ${wp * 100}%)`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                textShadow: "none",
              };
            } else {
              wordStyle = {
                fontSize: phraseFontSize,
                color: isPast ? theme.primaryColor : "rgba(255, 255, 255, 0.38)",
              };
            }
          }

          // Accent-tint stat tokens (numbers / % / $) in the classic styles so
          // data pops even before/after it is spoken. Color-only override.
          if (styleType <= 4 && !isActive && isStatToken(word.text)) {
            wordStyle.color = isPast
              ? theme.secondaryColor
              : `${theme.secondaryColor}99`;
          }

          // word-pulse micro-detail: the active word keeps BREATHING while it
          // is spoken (the entrance bounce above is a one-shot; this sustains
          // the life), beat-synced when the track's BPM is known. Transform +
          // brightness only — no reflow, no metric change, so the one-line
          // guarantee and the contrast floor hold. Style 5's per-word pill
          // pop is already the loudest caption treatment, so it opts out.
          if (wordPulse && isActive && styleType !== 5) {
            const period = beatFrames && beatFrames > 4 ? beatFrames : 12;
            const pulse =
              1 + 0.06 * (0.5 + 0.5 * Math.sin((2 * Math.PI * frame) / period));
            wordStyle.transform = `${wordStyle.transform ?? ""} scale(${pulse})`.trim();
            wordStyle.filter = "brightness(1.15)";
          }

          return (
            <span
              key={idx}
              style={{
                margin: styleType === 1 ? "0 2px" : styleType === 5 ? "0 4px" : "0 8px",
                // Real loaded weight — 800 was synthetic (fuzzy) for every
                // family except Inter; Share Tech Mono has no bold at all.
                fontWeight: FONT_METRICS[theme.fontFamilyName].displayWeight,
                fontFamily: getFontFamily(theme.fontFamilyName),
                display: "inline-block",
                whiteSpace: "nowrap",
                ...wordStyle,
              }}
            >
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// Main composition
// ============================================================================
// ---------------------------------------------------------------------------
// AccentDot — micro-detail "accent-dot" (Q24d): ONE 10px accent dot parked
// beside the title region (per textLayout), springing to the opposite offset
// at every scene boundary — a cross-scene through-line that reads as a
// designer's hand. Global layer (like CutCover) because the travel spans
// cuts; O(1) DOM, transform-only, never enters the caption band.
// ---------------------------------------------------------------------------
const AccentDot: React.FC<{
  sceneStarts: number[];
  accent: string;
  textLayout: string;
  heroAnchor: number;
}> = ({ sceneStarts, accent, textLayout, heroAnchor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let idx = 0;
  for (let i = 0; i < sceneStarts.length - 1; i++) {
    if (frame >= sceneStarts[i]) idx = i;
  }
  const local = frame - sceneStarts[idx];
  const t = spring({
    fps,
    frame: local,
    config: { damping: 13, stiffness: 120, mass: 0.7 },
    durationInFrames: 26,
  });
  const off = (i: number) => (((i % 2) + 2) % 2 === 0 ? -52 : 52);
  const x = interpolate(t, [0, 1], [off(idx - 1), off(idx)]);
  const topPct =
    textLayout === "banner-low" ? 46 : textLayout === "top-ticker" ? 7 : Math.max(10, heroAnchor - 5);
  return (
    <div
      style={{
        position: "absolute",
        top: `${topPct}%`,
        left: textLayout === "left-rail" ? "9%" : "50%",
        transform: `translateX(${x.toFixed(1)}px)`,
        width: 10,
        height: 10,
        borderRadius: 5,
        background: accent,
        boxShadow: `0 0 12px ${accent}80`,
        opacity: 0.9,
        zIndex: 30,
        pointerEvents: "none",
      }}
    />
  );
};

// ---------------------------------------------------------------------------
// FollowChip — the single follow-ask for loop-ending packs (M3). Those videos
// have no outro card (the last frame is the replay seam and must stay payoff),
// so one ≤60-frame pill mid-video carries the one ask instead — the
// follow-ask-once contract's new home. Top-center inside the IG safe zones
// (top ~150px, right rail and bottom band avoided); one non-wrapping line, so
// Pain Point 6 (no word splitting) holds by construction. No hardcoded heavy
// font weights (Chrome synthesizes missing weights into fuzz — §4.5 rule).
// ---------------------------------------------------------------------------
const FollowChip: React.FC<{
  handle: string;
  startFrame: number;
  accent: string;
}> = ({ handle, startFrame, accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = frame - startFrame;
  const LIFE = 60; // 2s at 30fps — long enough to read, short enough to skip
  if (local < 0 || local > LIFE) return null;
  const enter = spring({ frame: local, fps, config: { damping: 14, stiffness: 160 } });
  const exit = interpolate(local, [LIFE - 10, LIFE], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div
      style={{
        position: "absolute",
        top: "11%",
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        zIndex: 95,
        pointerEvents: "none",
        opacity: enter * exit,
        transform: `translateY(${interpolate(enter, [0, 1], [-28, 0])}px)`,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          whiteSpace: "nowrap",
          padding: "12px 22px",
          borderRadius: 999,
          background: "rgba(10, 12, 18, 0.72)",
          border: `1.5px solid ${accent}`,
          boxShadow: "0 4px 24px rgba(0, 0, 0, 0.35)",
          // Brand chrome face — the chip repeats on every loop-ending post,
          // so it wears the account signature, not the video's display font.
          fontFamily: BRAND.family,
          fontWeight: BRAND.chromeWeight,
          fontSize: 26,
          letterSpacing: 1,
          color: "#ffffff",
        }}
      >
        <span style={{ color: accent }}>+</span>
        <span>FOLLOW</span>
        <span style={{ opacity: 0.85 }}>@{handle}</span>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// SeriesChip — the recurring series name on the opening seconds, so episodes
// read as one show with the sound off. Frame 0 is the published cover and a
// cover does not animate: the chip is fully present at frame 0 (no entrance)
// and only fades OUT. Same slot and brand chrome as FollowChip, which runs
// mid-video, so the two never share a frame. One non-wrapping line (Pain
// Point 6 holds by construction).
// ---------------------------------------------------------------------------
const SERIES_CHIP_LIFE = 84;
const SeriesChip: React.FC<{ label: string; accent: string }> = ({ label, accent }) => {
  const frame = useCurrentFrame();
  if (frame > SERIES_CHIP_LIFE) return null;
  const exit = interpolate(frame, [SERIES_CHIP_LIFE - 12, SERIES_CHIP_LIFE], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div
      style={{
        position: "absolute",
        top: "11%",
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        zIndex: 95,
        pointerEvents: "none",
        opacity: exit,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          whiteSpace: "nowrap",
          padding: "10px 20px",
          borderRadius: 999,
          background: "rgba(10, 12, 18, 0.72)",
          border: `1.5px solid ${accent}`,
          fontFamily: BRAND.family,
          fontWeight: BRAND.chromeWeight,
          fontSize: 24,
          letterSpacing: 3,
          color: "#ffffff",
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: 4, background: accent, flexShrink: 0 }} />
        <span>{label}</span>
      </div>
    </div>
  );
};

export const Main = ({ scenes, theme, pipeline, voiceoverUrl, subtitles }: z.infer<typeof CompositionProps>) => {
  const { fps, width, height } = useVideoConfig();
  const currentFrame = useCurrentFrame();
  const resolvedVoiceoverUrl = React.useMemo(() => {
    if (!voiceoverUrl) return "";
    if (!voiceoverUrl.startsWith("http://") && !voiceoverUrl.startsWith("https://")) {
      return staticFile(voiceoverUrl);
    }
    try {
      const parsed = new URL(voiceoverUrl);
      if (parsed.pathname.startsWith("/public/")) {
        const filename = parsed.pathname.substring("/public/".length);
        return staticFile(filename);
      }
    } catch (e) {
      // ignore
    }
    return voiceoverUrl;
  }, [voiceoverUrl]);

  if (!scenes || scenes.length === 0) {
    return (
      <AbsoluteFill style={{ backgroundColor: "#020205" }}>
        <div style={{ color: "#ffffff", padding: 20, fontFamily: BRAND.family }}>No scenes loaded.</div>
      </AbsoluteFill>
    );
  }

  // Motion engine: a separate film (pure motion graphics, no stock media) in
  // one of the styles under src/remotion/motion/. Taken when the backend
  // named a style (theme.motionStyle) or the pack is the original
  // motion-explainer; branches before any legacy work so every other render
  // is exactly as before. Both fields are fixed for the whole render, so the
  // hook order below is stable per composition.
  const motionStyleId = resolveStyleId(theme?.motionStyle, theme?.formatPack);
  if (motionStyleId) {
    const xStyle = STYLES[motionStyleId];
    const xSeed = (theme?.seed ?? 0) >>> 0;
    const xAccent = xStyle.accentOf(xStyle.deriveLook(xSeed));
    const xTrack = theme?.musicTrack && theme.musicTrack !== "none" ? theme.musicTrack : undefined;
    const xStarts: number[] = [0];
    for (const s of scenes) xStarts.push(xStarts[xStarts.length - 1] + s.durationInFrames);
    const xSeries = (theme?.seriesLabel ?? "").trim().slice(0, 28);
    const xHandle = theme?.followHandle ?? "";
    return (
      <MotionVideo
        style={xStyle}
        scenes={scenes}
        subtitles={subtitles}
        voiceoverSrc={resolvedVoiceoverUrl}
        musicSrc={xTrack && MUSIC_MAP[xTrack] ? staticFile(MUSIC_MAP[xTrack]) : undefined}
        seed={xSeed}
        formatPack={theme?.formatPack}
        // Props from before the engine carry no motionStyle: plan them with
        // the rules they were written against.
        legacyPlan={!theme?.motionStyle}
        beatFrames={framesPerBeat(xTrack, fps)}
        overlay={
          <>
            {xSeries && <SeriesChip label={xSeries} accent={xAccent} />}
            {theme?.loopEnding === true && xHandle && scenes.length >= 3 && (
              <FollowChip
                handle={xHandle}
                startFrame={xStarts[Math.min(Math.max(1, Math.floor(scenes.length / 2)), scenes.length - 2)] + 8}
                accent={xAccent}
              />
            )}
          </>
        }
      />
    );
  }

  // Fallback default theme parameters if undefined
  const activeTheme: ThemeProps = {
    primaryColor: theme?.primaryColor ?? defaultTheme.primaryColor,
    secondaryColor: theme?.secondaryColor ?? defaultTheme.secondaryColor,
    overlayType: theme?.overlayType ?? defaultTheme.overlayType,
    fontFamilyName: height > width ? "Geist" : theme?.fontFamilyName ?? defaultTheme.fontFamilyName,
    musicTrack: theme?.musicTrack ?? defaultTheme.musicTrack ?? "none",
    cameraMotion: theme?.cameraMotion ?? defaultTheme.cameraMotion ?? "ken-burns",
    subtitlePosition: theme?.subtitlePosition ?? defaultTheme.subtitlePosition ?? "bottom",
    overlayOpacity: theme?.overlayOpacity ?? defaultTheme.overlayOpacity ?? 1,
    transitionStyle: theme?.transitionStyle ?? defaultTheme.transitionStyle ?? "crossfade",
    gradientOverlay: theme?.gradientOverlay ?? defaultTheme.gradientOverlay ?? "none",
    seed: theme?.seed ?? defaultTheme.seed ?? 0,
    formatPack: theme?.formatPack,
  };

  // Loop-ending pack signals (M3) — read from the RAW props theme: the
  // activeTheme fallback object above intentionally whitelists the legacy
  // fields. Both are backend-set and absent on every legacy/manual render,
  // so every loop treatment below is dead code unless the pack asked for it.
  const loopEnding = theme?.loopEnding === true;
  const followHandle = theme?.followHandle ?? "";
  const seriesLabel = (theme?.seriesLabel ?? "").trim().slice(0, 28);

  // Derive the per-video "look" from the seed. This is the single source of
  // the big, perceptible variety between videos (background treatment, chrome,
  // color grade, motion personality, layout) — computed once, shared by all
  // scenes so it stays consistent within a video and unique between videos.
  const look = React.useMemo(() => deriveLook((activeTheme.seed ?? 0) >>> 0), [activeTheme.seed]);

  // Full working palette from the two style-pack hexes (pure color math) and
  // the per-video design language (independent seeded stream, overlay-aware).
  const palette = React.useMemo(
    () => derivePalette(activeTheme.primaryColor, activeTheme.secondaryColor),
    [activeTheme.primaryColor, activeTheme.secondaryColor],
  );
  const finish = React.useMemo(
    () => deriveFinish((activeTheme.seed ?? 0) >>> 0, look, activeTheme.overlayType ?? "clean"),
    [activeTheme.seed, look, activeTheme.overlayType],
  );

  // Per-BOUNDARY cut plan: both sides of every cut share one spec, so exit
  // and enter motion are complementary (a real edit, not two uncoordinated
  // edge animations). Derived render-side from the seed — no schema changes.
  const baseCutPlan = React.useMemo(
    () =>
      deriveCutPlan(
        (activeTheme.seed ?? 0) >>> 0,
        scenes.length,
        activeTheme.transitionStyle ?? "crossfade",
        look.motion,
        { loopEnding, epoch: theme?.styleEpoch ?? 0 },
      ),
    [activeTheme.seed, scenes.length, activeTheme.transitionStyle, look.motion, loopEnding, theme?.styleEpoch],
  );

  // Absolute start frame of each scene (prefix sums); sceneStarts[i] is where
  // scene i begins, sceneStarts[scenes.length] is the total duration.
  const sceneStarts = React.useMemo(() => {
    const starts: number[] = [0];
    for (const s of scenes) starts.push(starts[starts.length - 1] + s.durationInFrames);
    return starts;
  }, [scenes]);

  // Music beat grid (Q34:b): accent moments quantize to the track's measured
  // BPM; scene boundaries stay narration-timed. undefined for "none".
  const beatFrames = framesPerBeat(activeTheme.musicTrack ?? undefined, fps);

  // Style-epoch drift (backend prop, read from RAW props like loopEnding —
  // the render never reads a clock). Epoch 0 / absent must leave every
  // consumer bit-identical. The level offset is a small deterministic
  // per-epoch nudge (±0.04) so the whole era feels slightly calmer/livelier.
  const styleEpoch = theme?.styleEpoch ?? 0;
  const epochLevelOffset =
    styleEpoch > 0 ? (makeRng(((styleEpoch * 0x9e3779b1) >>> 0) || 1)() - 0.5) * 0.08 : 0;

  // Per-scene energy schedule — "energy is a schedule, not a level". Uses the
  // POST-TTS durations from props, so beat frames are real reading time.
  const energyPlan = React.useMemo(
    () =>
      deriveEnergy(
        (activeTheme.seed ?? 0) >>> 0,
        scenes.length,
        scenes.map((s) => s.durationInFrames),
        { loopEnding, beatFrames, epochLevelOffset },
      ),
    [activeTheme.seed, scenes, loopEnding, beatFrames, epochLevelOffset],
  );

  // Render-side only: existing scheduled props opt in automatically. The
  // Tall-portrait safe zones; shorter portrait, landscape and square keep
  // their existing stack fitters (the diagram needs vertical reading room).
  const storyPlan = React.useMemo(() => deriveStoryMotion(
    scenes, subtitles, energyPlan.scenes, fps,
    activeTheme.formatPack, height / width >= 1.5,
  ), [scenes, subtitles, energyPlan, fps, width, height, activeTheme.formatPack]);
  const cutPlan = React.useMemo(() => baseCutPlan.map((cut, i) => {
    if (i === 0 || i === scenes.length) return cut;
    return {...cut, style: storyCutStyle(cut.style, scenes[i - 1], scenes[i], storyPlan[i - 1], storyPlan[i])};
  }), [baseCutPlan, scenes, storyPlan]);
  const overlaps = cutPlan.map((cut, i) => i > 0 && i < scenes.length
    ? transitionOverlapFrames(cut.style, scenes[i - 1].durationInFrames,
      scenes[i].durationInFrames, activeTheme.formatPack) : 0);
  const activeSceneIndex = Math.max(0, scenes.findIndex((_, i) => currentFrame < sceneStarts[i + 1]));
  const activeStory = storyPlan[activeSceneIndex];
  const isDirected = activeStory.kind !== "legacy";

  // Seed-driven finishing layers (grain, leaks, letterbox, edge frame, ...)
  // matched to the look so they read as designed, not random.
  const polish = React.useMemo(
    () => derivePolish((activeTheme.seed ?? 0) >>> 0, look, activeTheme.overlayType ?? "clean"),
    [activeTheme.seed, look, activeTheme.overlayType],
  );

  // Loop-ending kills EndSettle: its last-30-frame vignette deepening would
  // pop dark->bright across the replay seam. All other polish layers stay.
  // With a beat grid, the pulse period rounds to the nearest whole number of
  // beats (Q34:b) so the glow breathes with the music.
  const polishFx = React.useMemo(() => {
    let p = loopEnding ? { ...polish, endSettle: false } : polish;
    if (beatFrames && beatFrames > 1 && p.pulse) {
      p = {
        ...p,
        pulsePeriod: Math.max(1, Math.round(p.pulsePeriod / beatFrames)) * beatFrames,
      };
    }
    return p;
  }, [polish, loopEnding, beatFrames]);

  // Prism family (kaleidoscope / blend layers / giant type) — independent
  // seeded stream like polish; most seeds never draw it.
  const prism = React.useMemo(
    () => derivePrism((activeTheme.seed ?? 0) >>> 0, look, activeTheme.overlayType ?? "clean"),
    [activeTheme.seed, look, activeTheme.overlayType],
  );

  // The video's two micro-details ("the little effects") — seeded, eligibility
  // gated by the polish/chrome the video actually has.
  const micro = React.useMemo(
    () => deriveMicroDetails((activeTheme.seed ?? 0) >>> 0, look, polish),
    [activeTheme.seed, look, polish],
  );

  const cutBoundaries = React.useMemo(
    () =>
      sceneStarts
        .slice(1, -1)
        .map((frame, i) => ({ frame, spec: cutPlan[i + 1] })),
    [sceneStarts, cutPlan],
  );

  // Watermark text from pipeline config
  const watermarkText = pipeline?.watermark;
  const totalScenes = scenes.length;

  return (
    <AbsoluteFill style={{ backgroundColor: "#010103" }}>
      {/* Global Voiceover Audio Track */}
      {resolvedVoiceoverUrl && (
        <Audio
          src={resolvedVoiceoverUrl}
          volume={1.0}
        />
      )}

      {/* Dynamic Background Music */}
      {activeTheme.musicTrack !== "none" && (
        <Audio
          src={staticFile(MUSIC_MAP[activeTheme.musicTrack!])}
          volume={isDirected ? storyMusicVolume(currentFrame - sceneStarts[activeSceneIndex], activeStory.revealFrame) : 0.2}
          loop
        />
      )}

      {/* Sequenced Scenes with Transitions */}
      <Series>
        {scenes.map((scene, index) => (
          <Series.Sequence
            key={index}
            durationInFrames={scene.durationInFrames + overlaps[index + 1]}
            offset={-overlaps[index]}
            layout="none"
          >
            {/* Only visuals overlap. Keep every scene's audio window unchanged. */}
            <Sequence durationInFrames={scene.durationInFrames} layout="none">
            {/* Audio pattern-interrupts: impact under the hook punch, pop
                under animated stats — but a whoosh ONLY under the heavy
                dressed cuts (the cut plan makes those every ~3rd boundary).
                A whoosh on every scene change is the loudest amateur tell in
                short-form sound design. Calm looks stay silent throughout. */}
            {look.motion !== "calm" && (
              index === 0 ? (
                <>
                  <Audio src={staticFile("sfx/impact.wav")} volume={0.5} />
                  {/* Anticipation riser: crescendos through the hook's last
                      ~0.6s INTO the first cut — an audio-only pull toward the
                      payoff, so the hook's visuals stay clean (Q19:b). */}
                  <Sequence from={Math.max(0, scene.durationInFrames - 18)} layout="none">
                    <Audio src={staticFile("sfx/riser.wav")} volume={0.4} />
                  </Sequence>
                </>
              ) : (
                cutPlan[index] && WHOOSH_CUTS.has(cutPlan[index].style) ? (
                  <Audio src={staticFile("sfx/whoosh.wav")} volume={0.25} />
                ) : null
              )
            )}
            {look.motion !== "calm" && storyPlan[index].kind === "legacy" && (scene.type === "metric" || scene.type === "countdown") && (
              <Audio src={staticFile("sfx/pop.wav")} volume={0.35} />
            )}
            {/* One restrained accent at the main action, no competing entry
                pop/stat burst. Assets already ship in CI; no new downloads. */}
            {look.motion !== "calm" && storyPlan[index].kind !== "legacy" && (
              <Sequence from={storyPlan[index].revealFrame} durationInFrames={Math.min(18, scene.durationInFrames - storyPlan[index].revealFrame)} layout="none">
                <Audio src={staticFile(storyPlan[index].kind === "compression" ? "sfx/pop.wav" : "sfx/tick.wav")} volume={0.22} />
              </Sequence>
            )}
            {/* Brand ident on the outro card — deliberately NOT gated on
                look.motion: the sonic signature is part of the brand, not
                the video's energy. Delayed to land with the logo spring
                (logo enters ~frame 10). */}
            {scene.type === "outro" && (
              <Sequence from={10} layout="none">
                <Audio src={staticFile("sfx/sting.wav")} volume={0.4} />
              </Sequence>
            )}
            </Sequence>
            <SceneTransition
              durationInFrames={scene.durationInFrames + overlaps[index + 1]}
              transitionStyle={activeTheme.transitionStyle!}
              sceneIndex={index}
              seed={activeTheme.seed}
              enterCut={cutPlan[index]}
              exitCut={cutPlan[index + 1]}
              accentColor={activeTheme.primaryColor}
            >
              <DynamicScene
                imageUrl={scene.imageUrl}
                videoUrl={scene.videoUrl}
                brollClips={scene.brollClips}
                text={scene.text}
                title={scene.title}
                subtitle={scene.subtitle}
                secondaryText={scene.secondaryText}
                type={scene.type}
                durationInFrames={scene.durationInFrames}
                theme={activeTheme}
                look={look}
                palette={palette}
                finish={finish}
                prism={prism}
                flareIn={!!cutPlan[index] && cutPlan[index].style !== "none" && cutPlan[index].style !== "punch-in"}
                flareOut={!!cutPlan[index + 1] && cutPlan[index + 1].style !== "none" && cutPlan[index + 1].style !== "punch-in"}
                enterPunch={cutPlan[index]?.style === "punch-in"}
                textAnimation={scene.textAnimation}
                energy={energyPlan.scenes[index]}
                micro={micro}
                sceneIndex={index}
                totalScenes={totalScenes}
                leftLabel={scene.leftLabel}
                rightLabel={scene.rightLabel}
                listItems={scene.listItems}
                countFrom={scene.countFrom}
                countTo={scene.countTo}
                countSuffix={scene.countSuffix}
                ctaText={scene.ctaText}
                chartData={scene.chartData}
                ratingValue={scene.ratingValue}
                ratingMax={scene.ratingMax}
                sourceDomain={scene.sourceDomain}
                newsAlert={scene.newsAlert}
                storyBeat={storyPlan[index]}
                incomingMetric={index > 0 && storyPlan[index - 1].kind === "metric" && storyPlan[index].kind !== "legacy"
                  ? sharedMetric(scenes[index - 1], scene) : undefined}
                outgoingMetric={index + 1 < scenes.length && storyPlan[index].kind === "metric" && storyPlan[index + 1].kind !== "legacy"
                  ? sharedMetric(scene, scenes[index + 1]) : undefined}
                storySubject={
                  index > 0 && storyPlan[index - 1].kind !== "legacy" && sharedSubject(scenes[index - 1], scene) ||
                  index + 1 < scenes.length && storyPlan[index + 1].kind !== "legacy" && sharedSubject(scene, scenes[index + 1]) || undefined
                }
              />
            </SceneTransition>
          </Series.Sequence>
        ))}
      </Series>

      {/* Global Theme Overlay wrapper with customizable opacity.
          Minimal/editorial looks damp the HUD so it doesn't fight the design. */}
      <div style={{ position: "absolute", inset: 0, opacity: isDirected ? 0 : (activeTheme.overlayOpacity ?? 1) * (look.mutedHud ? 0.4 : 1) }}>
        <HudOverlay
          primaryColor={activeTheme.primaryColor}
          secondaryColor={activeTheme.secondaryColor}
          overlayType={activeTheme.overlayType}
          gradientOverlay={activeTheme.gradientOverlay}
        />
      </div>

      {/* Seed-driven cinematic finishing layers (grain / leaks / letterbox /
          edge frame / pulse) — cohesive with the look, capped at 3 textures. */}
      <PolishStack
        polish={polishFx}
        look={look}
        primaryColor={activeTheme.primaryColor}
        secondaryColor={activeTheme.secondaryColor}
        totalFrames={sceneStarts[scenes.length]}
        seed={(activeTheme.seed ?? 0) >>> 0}
        stillFrom={
          energyPlan.scenes[scenes.length - 1]?.still
            ? sceneStarts[scenes.length - 1]
            : undefined
        }
        grainBreath={micro.has("grain-breath")}
      />

      {/* Prism thin border frame — gated in derivePrism so it never doubles
          with the polish edge frame / letterbox / cinema bars. */}
      {prism.enabled && prism.borderFrame && (
        <PrismFrame
          primaryColor={activeTheme.primaryColor}
          secondaryColor={activeTheme.secondaryColor}
          neon={finish === "neon"}
        />
      )}

      {/* Global Karaoke Subtitles Overlay */}
      {subtitles && subtitles.length > 0 && (
        <KaraokeSubtitles subtitles={subtitles} theme={activeTheme} palette={palette} finish={finish} wordPulse={micro.has("word-pulse")} beatFrames={beatFrames} styleEpoch={styleEpoch} />
      )}

      {/* Cross-cut cover: carries each cut's peak ACROSS the boundary —
          the one thing butted sequences can't do from inside a scene. */}
      <CutCover
        boundaries={cutBoundaries}
        primaryColor={activeTheme.primaryColor}
        fringe={micro.has("cut-fringe")}
        tease={micro.has("edge-tease")}
      />

      {/* Micro-detail "accent-dot" (Q24d): the cross-scene through-line. */}
      {micro.has("accent-dot") && (
        <AccentDot
          sceneStarts={sceneStarts}
          accent={clampAccentLuminance(activeTheme.primaryColor)}
          textLayout={look.textLayout}
          heroAnchor={look.heroAnchor}
        />
      )}

      {/* Watermark chip (from pipeline config) — brand chrome face on an
          ink plate so the handle reads as a designed mark on every look
          (TEXT_ZONES: alpha-plate). */}
      {watermarkText && (
        <div
          style={{
            position: "absolute",
            // Instagram's caption/actions UI covers the bottom ~320px and the
            // right ~120px of a 1080x1920 Reel — a bottom-right watermark is
            // invisible there. Bottom-left above the caption zone is safe.
            bottom: "18%",
            left: "4%",
            padding: "7px 16px",
            borderRadius: 999,
            background: withAlpha(palette.ink, 0.72),
            border: `1px solid ${withAlpha(palette.edge, 0.5)}`,
            fontSize: "15px",
            color: "rgba(255,255,255,0.82)",
            fontFamily: BRAND.family,
            fontWeight: BRAND.chromeWeight,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            opacity: 0.8,
            zIndex: 100,
            pointerEvents: "none",
          }}
        >
          {watermarkText}
        </div>
      )}

      {/* The single follow-ask on loop-ending packs (no outro card exists).
          Placed at the start of a mid-video scene — never the hook, never
          the payoff — so the ask rides attention without costing the end. */}
      {seriesLabel && <SeriesChip label={seriesLabel} accent={activeTheme.primaryColor} />}
      {loopEnding && followHandle && scenes.length >= 3 && (
        <FollowChip
          handle={followHandle}
          startFrame={
            sceneStarts[
              Math.min(Math.max(1, Math.floor(scenes.length / 2)), scenes.length - 2)
            ] + 8
          }
          accent={activeTheme.primaryColor}
        />
      )}
    </AbsoluteFill>
  );
};
