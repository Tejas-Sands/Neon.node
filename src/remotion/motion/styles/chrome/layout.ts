// styles/chrome/layout.ts — the layout of the sign scenes (hook, slam, card,
// payoff), computed without a frame.
import { ALERT_LABEL } from "../../engine/safe";
import type { Beat } from "../../engine/types";
import { COL, fitBlock, fitRole, labelH, type Fitted, type Kit } from "./kit";

/** Height a label plate takes at the top of the content area, with its gap. */
export const labelRoom = (label: string) => (label ? labelH() + 34 : 0);
/** The payoff arrow's width, px. */
export const ARROW = 130;
const SUB_GAP = 40;

export interface SignLayout {
  label: string;
  head: Fitted;
  align: "left" | "center";
  /** Top-left of the headline's block (its first line box), stage px. */
  headX: number;
  headTop: number;
  sub: Fitted | null;
  subTop: number;
  arrow: boolean;
  arrowTop: number;
}

export function signLayout(k: Kit, beat: Beat): SignLayout {
  const look = k.look;
  const c = beat.content;
  const kind = beat.kind as "hook" | "slam" | "card" | "payoff";
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const base = Math.round({ hook: 196, slam: 196, card: 124, payoff: 132 }[kind] * look.typeScale);
  const align = kind === "slam" ? "center" : "left";
  const lab = labelRoom(label);
  const arrow = kind === "payoff";
  const arrowH = Math.round(ARROW * 0.72);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: Math.round(COL.w * 0.92), base: kind === "card" ? 44 : 46, min: 30, maxLines: 3 }) : null;
  const below = (sub ? SUB_GAP + sub.height : 0) + (arrow ? SUB_GAP + arrowH : 0);
  const pad = 30;
  const head = fitBlock(k, "display", c.head, { maxW: COL.w, base, min: 44, maxLines: 5 }, COL.h - lab - below - pad * 2);
  const blockH = head.height + below;
  const headTop = Math.round(Math.max(COL.top + lab + pad, COL.top + lab + (COL.h - lab - blockH) / 2));
  const subTop = Math.round(headTop + head.height + SUB_GAP);
  const arrowTop = Math.round(subTop + (sub ? sub.height + SUB_GAP : 0) - (sub ? 0 : 0));
  return { label, head, align, headX: COL.x, headTop, sub, subTop, arrow, arrowTop };
}

export type { Fitted };
