import { z } from "zod";

export const COMP_NAME = "MyComp";

export const SceneSchema = z.object({
  imageUrl: z.string(),
  /**
   * Optional stock video clip (relative public/ path or absolute URL) used as
   * the scene background instead of imageUrl. Set by the backend for the
   * opening hook scene — motion in the first frame protects the Instagram
   * 3-second-hold ranking signal. imageUrl remains the fallback.
   */
  videoUrl: z.string().optional(),
  /**
   * Backend-set b-roll clips for this scene (clip 0 mirrors videoUrl). The
   * backend guarantees clip 0's source covers the whole (post-TTS) scene and
   * clip 1 — when present — covers any cut point >= 50% of the scene, so the
   * renderer can switch clips mid-scene. durationSec is the SOURCE clip length
   * so a <Loop> can protect against running off a clip's end. Backend-only
   * like videoUrl — no prompt/ALLOWED_* sync. Safely ignored when absent.
   */
  brollClips: z
    .array(z.object({ src: z.string(), durationSec: z.number().optional() }))
    .optional(),
  text: z.string(),
  durationInFrames: z.number(),
  type: z
    .enum([
      "hero",
      "testimonial",
      "metric",
      "split",
      "countdown",
      "comparison",
      "list",
      "cta",
      "outro",
      // Data-driven scene types (article: animated charts / ratings / UI demos).
      // All degrade gracefully to a plain scene when their data is absent, so
      // adding them never breaks an existing render path.
      "bar-chart",
      "chart",
      "line-chart",
      "rating",
      "ui-demo",
    ])
    .optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  secondaryText: z.string().optional(),
  extraImages: z.array(z.string()).optional(),
  extraItems: z.array(z.string()).optional(),
  numberVal: z.number().optional(),
  urlVal: z.string().optional(),
  textAnimation: z
    .enum([
      "typewriter",
      "glitch-decode",
      "fade-up",
      "slide-in",
      "word-by-word",
      "scale-pop",
      "blur-in",
      "wave",
      "none",
    ])
    .optional(),
  // Comparison scene fields
  leftLabel: z.string().optional(),
  rightLabel: z.string().optional(),
  // List scene fields
  listItems: z.array(z.string()).optional(),
  /** From script_form.py: a one-word hint for the scene's big move (a plain
   * string, so an unknown word can never fail a render) and the spoken word
   * it should land on. */
  moveHint: z.string().optional(),
  keyWord: z.string().optional(),
  /**
   * Quiz packs (backend-set by apply_pack_postprocess, never LLM-authored):
   * which listItems row is the verified correct answer. Render-side quiz
   * skins may echo it AT/AFTER the reveal only — the option grid itself
   * stays neutral. Backend-only like brollClips — no prompt/ALLOWED_* sync.
   */
  correctIndex: z.number().optional(),
  /**
   * Source attribution (backend-set from the trusted topic_meta URL, never
   * LLM-authored): the story's publisher domain, shown as a small "via X"
   * chip on the hook. Also supplied on a split body scene ONLY when its text
   * exactly matches the judge's validated literal article excerpt; the story
   * renderer then shows an attributed excerpt. Backend-only — no prompt /
   * ALLOWED_* sync. Safely ignored when absent.
   */
  sourceDomain: z.string().optional(),
  /** Backend-only: a dated, confirmed high-impact source event. Never LLM
   * authored or inferred from feed age. Only the opening uses the graphic. */
  newsAlert: z.boolean().optional(),
  // Countdown scene fields
  countFrom: z.number().optional(),
  countTo: z.number().optional(),
  countSuffix: z.string().optional(),
  // CTA scene fields
  ctaText: z.string().optional(),
  // Data-driven scene fields (bar-chart / chart / line-chart / rating).
  // Optional so every existing scene stays valid without them.
  chartData: z
    .array(z.object({ label: z.string(), value: z.number() }))
    .optional(),
  ratingValue: z.number().optional(),
  ratingMax: z.number().optional(),
});

export const ThemeSchema = z.object({
  primaryColor: z.string(),
  secondaryColor: z.string(),
  overlayType: z.enum([
    "grid-hud",
    "particles",
    "clean",
    "vhs-glitch",
    "fantasy-sparks",
    "aurora",
  ]),
  fontFamilyName: z.enum([
    // Retired-but-valid (pre-2026-08 catalog): old props render forever, but
    // no STYLE_PACK or prompt references these five anymore.
    "Share Tech Mono",
    "Orbitron",
    "Inter",
    "Playfair Display",
    "Courier New",
    // 2026-08 professional catalog (Inter above stays active too).
    "Space Grotesk",
    "Archivo",
    "Sora",
    "Bricolage Grotesque",
    "Fraunces",
    "JetBrains Mono",
  ]),
  musicTrack: z
    .enum(["ambient-tech", "lofi-chill", "cosmic-synth", "none"])
    .default("none"),
  cameraMotion: z
    .enum([
      "ken-burns",
      "pan-horizontal",
      "zoom-slow",
      "static",
      "dynamic-zoom-rotate",
      "pan-tilt",
      "pulse-zoom",
      "glitch-shift",
      "orbit-drift",
      "vertigo",
    ])
    .default("ken-burns"),
  subtitlePosition: z.enum(["top", "center", "bottom"]).default("bottom"),
  overlayOpacity: z.number().min(0).max(1).default(1),
  transitionStyle: z
    .enum([
      "crossfade",
      "slide-left",
      "zoom-through",
      "glitch-cut",
      "wipe-down",
      "iris-open",
      "blur-dissolve",
      "scale-rotate",
      "push-up",
      "spin-blur",
      "none",
    ])
    .default("crossfade"),
  aspectRatio: z.enum(["9:16", "16:9", "1:1", "4:5"]).default("9:16"),
  gradientOverlay: z
    .enum(["none", "top-to-bottom", "radial-center", "diagonal"])
    .default("none"),
  /**
   * Per-video randomness seed. Propagated from the Python backend
   * (derived from session_id) so every video gets a unique — but fully
   * deterministic and render-safe — sequence of transitions, camera
   * moves, shape motion and text animations. Optional for backwards
   * compatibility; falls back to 0 when absent.
   */
  seed: z.number().optional(),
  /**
   * Format-pack name (backend-set, format_packs.py registry — e.g.
   * "quiz-reveal"). Render-side pack skins and the loop-ending treatments
   * key off this. Absent (every legacy/manual render) = legacy rendering,
   * bit-for-bit. Backend-only like seed — no prompt/ALLOWED_* sync.
   */
  formatPack: z.string().optional(),
  // Motion engine style id (src/remotion/motion/styles/*). Backend-set, like
  // formatPack; kept a free string so a new style needs no schema sync. An
  // unknown id renders as "instrument". Absent = legacy routing (the engine
  // is used only for the motion-explainer pack, with its original rules).
  motionStyle: z.string().optional(),
  /**
   * Handle (no @) shown by the FollowChip overlay on loop-ending packs —
   * the single follow-ask replacing the outro card. Absent = no chip.
   */
  followHandle: z.string().optional(),
  /**
   * Explicit loop-ending switch (backend-set: LOOP_ENDING env AND the pack
   * bit). Gates ALL render-side loop treatments — energy final-scene
   * liveliness, the hard cut into the reveal, the EndSettle skip, and the
   * FollowChip. Never inferred from scene shapes; absent = legacy ending.
   */
  loopEnding: z.boolean().optional(),
  /**
   * Series name shown by the SeriesChip on the opening seconds (backend-set
   * from the curated pack label or the topic's growth pillar; never
   * LLM-authored). Absent = no chip. Backend-only like followHandle.
   */
  seriesLabel: z.string().optional(),
  /**
   * Style-epoch index (backend-set, main.py current_style_epoch): the
   * channel's style center drifts subtly every few days (anti
   * template-fatigue). Render-side consumers derive small deterministic
   * offsets from it (caption style, transition accents, energy) — the render
   * never reads a clock. Absent or 0 = bit-identical no-drift rendering.
   */
  styleEpoch: z.number().int().min(0).optional(),
});

export const PipelineSchema = z
  .object({
    outputFormat: z.enum(["mp4", "webm", "gif"]).default("mp4"),
    quality: z.enum(["draft", "standard", "high"]).default("standard"),
    watermark: z.string().optional(),
    webhookUrl: z.string().url().optional(),
    callbackId: z.string().optional(),
    priority: z.enum(["low", "normal", "urgent"]).default("normal"),
  })
  .optional();

export const SubtitleWordSchema = z.object({
  text: z.string(),
  start: z.number(), // in seconds
  end: z.number(),   // in seconds
});

export const CompositionProps = z.object({
  scenes: z.array(SceneSchema),
  theme: ThemeSchema.optional(),
  pipeline: PipelineSchema.optional(),
  voiceoverUrl: z.string().optional(),
  subtitles: z.array(SubtitleWordSchema).optional(),
});

// ============================================================================
// Artistic Scenery branch — 10-20s fast-cut montage of breathtaking scenery.
// Separate schema on purpose: the montage is clip-driven and beat-timed, not
// narration-driven, so forcing it through SceneSchema (whose durations get
// overwritten by TTS) would fight the format. Rendered by the ArtisticScenery
// composition; props are produced by generate_scenery.py.
// ============================================================================
export const SCENERY_COMP_NAME = "ArtisticScenery";

export const SceneryClipSchema = z.object({
  /** Relative public/ path (resolved via staticFile) or absolute URL. */
  src: z.string(),
  kind: z.enum(["video", "image"]),
  /**
   * Source clip length in seconds (from the stock API), video only. Lets the
   * cut engine trim into a clip (startFrom) without ever running off its end.
   */
  durationSec: z.number().optional(),
});

export const SceneryMoodSchema = z.enum(["ethereal", "epic", "serene", "electric"]);

export const SceneryProps = z.object({
  clips: z.array(SceneryClipSchema),
  /** The single poetic overlay line shown on the final hold. Never word-split. */
  overlayLine: z.string().default(""),
  /** Small label under the overlay line — the real, named place. */
  placeName: z.string().default(""),
  musicTrack: z
    .enum(["calm-piano", "floating-cities", "healing-ambient", "dreamy-flashback", "none"])
    .default("calm-piano"),
  mood: SceneryMoodSchema.default("epic"),
  /** Total montage length, decided by the backend (10-20s → 300-600 @ 30fps). */
  durationInFrames: z.number().default(450),
  /** Per-video seed (from session_id) driving the whole cut plan. */
  seed: z.number().default(0),
});

export const defaultSceneryProps: z.infer<typeof SceneryProps> = {
  clips: [
    { src: "https://images.unsplash.com/photo-1519681393784-d120267933ba?q=80&w=1080&auto=format&fit=crop", kind: "image" },
    { src: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?q=80&w=1080&auto=format&fit=crop", kind: "image" },
    { src: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=1080&auto=format&fit=crop", kind: "image" },
    { src: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=1080&auto=format&fit=crop", kind: "image" },
    { src: "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?q=80&w=1080&auto=format&fit=crop", kind: "image" },
  ],
  overlayLine: "Earth, unedited",
  placeName: "Lofoten, Norway",
  musicTrack: "calm-piano",
  mood: "epic",
  durationInFrames: 450,
  seed: 0,
};

// Aspect ratio → pixel dimension mapping
export const ASPECT_RATIO_MAP: Record<string, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
};

export const defaultMyCompProps: z.infer<typeof CompositionProps> = {
  scenes: [
    {
      imageUrl:
        "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=600&auto=format&fit=crop",
      text: "BOOTING NEURAL NET...",
      durationInFrames: 175,
    },
    {
      imageUrl:
        "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?q=80&w=600&auto=format&fit=crop",
      text: "SCANNING SECTOR 04...",
      durationInFrames: 175,
    },
    {
      imageUrl:
        "https://images.unsplash.com/photo-1515621061946-eff1c2a352bd?q=80&w=600&auto=format&fit=crop",
      text: "CONNECTION SECURE",
      durationInFrames: 175,
    },
    {
      imageUrl:
        "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=600&auto=format&fit=crop",
      text: "ACCESS GRANTED",
      durationInFrames: 175,
    },
    {
      imageUrl:
        "https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?q=80&w=600&auto=format&fit=crop",
      text: "DOWNLOADING DATA...",
      durationInFrames: 175,
    },
    {
      imageUrl:
        "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=600&auto=format&fit=crop",
      text: "SYSTEM ONLINE",
      durationInFrames: 175,
    },
  ],
  theme: {
    primaryColor: "#00f0ff",
    secondaryColor: "#ff007f",
    overlayType: "grid-hud",
    fontFamilyName: "Share Tech Mono",
    musicTrack: "none",
    cameraMotion: "ken-burns",
    subtitlePosition: "bottom",
    overlayOpacity: 1,
    transitionStyle: "crossfade",
    aspectRatio: "9:16",
    gradientOverlay: "none",
  },
};

export const DURATION_IN_FRAMES = 1050;
export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;
