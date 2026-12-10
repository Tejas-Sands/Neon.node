// motion/engine/safe.ts — layout constants every style composes inside.
//
// Reels/Shorts UI covers the top ~13%, the bottom ~20% and a right-hand rail;
// the caption band sits at 25% from the bottom. Content therefore lives in
// one column: top 15% to bottom 33%, 90px side padding.
export const SAFE = {
  W: 1080,
  H: 1920,
  /** Content column top, as a fraction of the height. */
  top: 0.15,
  /** Content column bottom inset, as a fraction of the height. */
  bottom: 0.33,
  /** Column side padding, px. */
  side: 90,
  /** Caption baseline band: distance from the bottom, fraction of height. */
  captionBottom: 0.25,
  /** Keep essentials out of this many px at the right edge. */
  railRight: 120,
  /** Nothing essential above this fraction / below (1 - this) fraction. */
  uiTop: 0.13,
  uiBottom: 0.2,
} as const;

/** Usable column width in px. */
export const COLUMN_W = SAFE.W - SAFE.side * 2;

export const CHANNEL_NAME = "NEON NODE";

/** Fixed engine-level label a hook may show when beat.alert is set. */
export const ALERT_LABEL = "BREAKING NEWS";

/** Default scene-0 entrance offset: the hook has landed by frame 0, which is
 * the reel's cover (AI_CONTEXT §4.19). */
export const HOOK_ENTER = -9;
