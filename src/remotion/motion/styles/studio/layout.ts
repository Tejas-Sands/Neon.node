// styles/studio/layout.ts — the layout of the sign scenes (hook, slam, card,
// payoff): the words at the top of the content area, and under them, when
// there is room, a band of floor where toys tumble into place.
import { ALERT_LABEL } from "../../engine/safe";
import type { Beat } from "../../engine/types";
import { COL, W, band, fitBlock, fitRole, labelH, type Band, type Fitted, type Kit } from "./kit";

/** Height a label plate takes at the top of the content area, with its gap. */
export const labelRoom = (label: string) => (label ? labelH() + 34 : 0);
/** The payoff arrow's width, px. */
export const ARROW = 120;
const SUB_GAP = 36;
/** The least floor band worth drawing toys on, px. */
export const MIN_BAND = 260;

export interface SignLayout {
  label: string;
  head: Fitted;
  align: "left" | "center";
  headTop: number;
  sub: Fitted | null;
  subTop: number;
  arrow: boolean;
  arrowTop: number;
  /** The toys' floor band, or null when the words fill the column. */
  set: Band | null;
}

export function signLayout(k: Kit, beat: Beat): SignLayout {
  const look = k.look;
  const c = beat.content;
  const kind = beat.kind as "hook" | "slam" | "card" | "payoff";
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const base = Math.round({ hook: 176, slam: 180, card: 112, payoff: 120 }[kind] * look.typeScale);
  const align = kind === "slam" ? "center" : "left";
  const lab = labelRoom(label);
  const arrow = kind === "payoff";
  const arrowH = Math.round(ARROW * 0.6);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: Math.round(COL.w * 0.92), base: kind === "card" ? 44 : 46, min: 30, maxLines: 3 }) : null;
  const below = (sub ? SUB_GAP + sub.height : 0) + (arrow ? SUB_GAP + arrowH : 0);
  const room = COL.h - lab - below - 20;
  let head = fitBlock(k, "display", c.head, { maxW: COL.w, base, min: 44, maxLines: 5 }, room - MIN_BAND);
  if (head.height > room - MIN_BAND) head = fitBlock(k, "display", c.head, { maxW: COL.w, base, min: 44, maxLines: 5 }, room);
  const headTop = COL.top + lab + 20;
  const subTop = Math.round(headTop + head.height + SUB_GAP);
  const arrowTop = Math.round(subTop + (sub ? sub.height + SUB_GAP : 0));
  const textBottom = headTop + head.height + below;
  const top = textBottom + 24;
  // The floor stays clear of the caption band below the column.
  const h = Math.min(540, COL.bottom + 30 - top);
  const set = h >= MIN_BAND ? band(0, top, W, h, h - 40) : null;
  return { label, head, align, headTop, sub, subTop, arrow, arrowTop, set };
}
