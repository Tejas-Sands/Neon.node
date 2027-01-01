// motion/index.ts — the style registry. Routing rules live in
// engine/resolve.ts (pure, so scripts can test them).
import type { MotionStyle, StyleId } from "./engine/types";
import { blueprint } from "./styles/blueprint";
import { glass } from "./styles/glass";
import { instrument } from "./styles/instrument";
import { neon } from "./styles/neon";
import { paper } from "./styles/paper";
import { poster } from "./styles/poster";
import { sketch } from "./styles/sketch";
import { terminal } from "./styles/terminal";
import { transit } from "./styles/transit";
import { isometric } from "./styles/isometric";
import { dither } from "./styles/dither";
import { brutal } from "./styles/brutal";
import { comic } from "./styles/comic";
import { riso } from "./styles/riso";
import { chrome } from "./styles/chrome";
import { studio } from "./styles/studio";
import { tiles } from "./styles/tiles";
import { liquid } from "./styles/liquid";
import { papercut } from "./styles/papercut";
import { deco } from "./styles/deco";
import { desktop } from "./styles/desktop";

export { MotionVideo } from "./engine/MotionVideo";
export { MOTION_EXPLAINER_PACK, resolveStyleId } from "./engine/resolve";
export type { MotionStyle, StyleId } from "./engine/types";

export const STYLES: Record<StyleId, MotionStyle> = {
  instrument,
  blueprint,
  paper,
  poster,
  terminal,
  glass,
  neon,
  sketch,
  transit,
  isometric,
  dither,
  brutal,
  comic,
  riso,
  chrome,
  studio,
  tiles,
  liquid,
  papercut,
  deco,
  desktop,
};
