// motion/engine/resolve.ts — which style (if any) a render uses. Pure.
//
// A render uses the motion engine when its props name a style
// (theme.motionStyle, set by the backend) or when the format pack is the
// original motion-explainer. An id this build does not know falls back to
// Instrument, so a newer backend can never crash an older renderer.
import { STYLE_IDS, type StyleId } from "./types";

export const MOTION_EXPLAINER_PACK = "motion-explainer";

export function resolveStyleId(motionStyle: unknown, formatPack: unknown): StyleId | null {
  if (typeof motionStyle === "string" && motionStyle.trim()) {
    const id = motionStyle.trim().toLowerCase();
    return (STYLE_IDS as readonly string[]).includes(id) ? (id as StyleId) : "instrument";
  }
  return formatPack === MOTION_EXPLAINER_PACK ? "instrument" : null;
}
