// styles/studio/layout.ts — the layout of the sign scenes (hook, slam, card,
// payoff): the words, and under them, when the scene has a hero (its number
// in 3D, or the hook's subject icon on a coin) and there is room, a band of
// floor for it. Without a hero the words sit at the column's optical centre.
import { ALERT_LABEL } from "../../engine/safe";
import type { Beat } from "../../engine/types";
import { COL, W, band, fitBlock, fitRole, labelH, type Band, type Fitted, type Kit } from "./kit";

/** Height a label plate takes at the top of the content area, with its gap. */
export const labelRoom = (label: string) => (label ? labelH() + 34 : 0);
/** The payoff arrow's width, px. */
export const ARROW = 120;
const SUB_GAP = 36;
/** The least floor band worth drawing a hero on, px. */
export const MIN_BAND = 260;

export interface SignLayout {
  label: string;
  labelTop: number;
  head: Fitted;
  align: "left" | "center";
  headTop: number;
  sub: Fitted | null;
  subTop: number;
  arrow: boolean;
  arrowTop: number;
  /** The hero's floor band, or null (no hero, or the words fill the column). */
  set: Band | null;
  /** The text column the words were fitted to. */
  col: TextCol;
}

/** The text column a sign scene sets its words in: the content column, or
 * (a framed card) a narrower one inside the frame. */
export interface TextCol {
  x: number;
  w: number;
}

export function signLayout(k: Kit, beat: Beat, hero = false, col: TextCol = { x: COL.x, w: COL.w }): SignLayout {
  const look = k.look;
  const c = beat.content;
  const kind = beat.kind as "hook" | "slam" | "card" | "payoff";
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const base = Math.round({ hook: 176, slam: 180, card: 112, payoff: 120 }[kind] * look.typeScale);
  const align = kind === "slam" ? "center" : "left";
  const lab = labelRoom(label);
  // A hook's source credit reads after the claim, never before it (an alert
  // label stays on top: it is the kicker).
  const labelBelow = kind === "hook" && !beat.alert && !!label;
  const above = labelBelow ? 0 : lab;
  const arrow = kind === "payoff";
  const arrowH = Math.round(ARROW * 0.6);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: Math.round(col.w * 0.92), base: kind === "card" ? 44 : 46, min: 30, maxLines: 3 }) : null;
  const below = (sub ? SUB_GAP + sub.height : 0) + (arrow ? SUB_GAP + arrowH : 0) + (labelBelow ? lab : 0);
  const room = COL.h - above - below - 20;
  const spec = { maxW: col.w, base, min: 44, maxLines: 5 };
  let head = fitBlock(k, "display", c.head, spec, hero ? room - MIN_BAND : room);
  if (hero && head.height > room - MIN_BAND) head = fitBlock(k, "display", c.head, spec, room);
  const blockH = above + 20 + head.height + below;
  const lift = hero ? 0 : Math.max(0, Math.round((COL.h - blockH) * 0.4));
  const headTop = COL.top + lift + above + 20;
  const subTop = Math.round(headTop + head.height + SUB_GAP);
  const arrowTop = Math.round(subTop + (sub ? sub.height + SUB_GAP : 0));
  const textEnd = arrow ? arrowTop + arrowH : sub ? subTop + sub.height : headTop + head.height;
  const labelTop = labelBelow ? Math.round(textEnd + 34) : COL.top + lift;
  const textBottom = headTop + head.height + below;
  const top = textBottom + 24;
  // The floor stays clear of the caption band below the column.
  const h = Math.min(540, COL.bottom + 30 - top);
  const set = hero && h >= MIN_BAND ? band(0, top, W, h, h - 40) : null;
  return { label, labelTop, head, align, headTop, sub, subTop, arrow, arrowTop, set, col };
}
