// styles/riso/layout.ts — the sheet layout of the sign scenes (hook, slam,
// card, payoff), computed without a frame so the stage can find where the
// hook's headline sits (the window reveal grows its letters).
import type { HeadlineLayout } from "../../engine/fx";
import { ALERT_LABEL, SAFE } from "../../engine/safe";
import type { Beat } from "../../engine/types";
import { COL, STRIP, W, disc, fitBlock, fitRole, freeDisc, hash, kitOf, roomAround, stripH, type Fitted, type Kit, type Rect } from "./kit";
import type { RisoLook } from "./look";

/** Height a label strip takes at the top of the sheet, with its gap. */
export const labelRoom = (label: string) => (label ? stripH(STRIP) + 30 : 0);
/** The payoff arrow's width, px. */
export const ARROW = 120;
const SUB_GAP = 36;
/** The hook's hero (a library object) under its words: gap above it and
 * its sizes, px. */
const HERO_GAP = 44;
const HERO_MAX = 240;
const HERO_MIN = 150;
/** Objects keep left of the button rail, like the type. */
const RIGHT = SAFE.W - SAFE.railRight - 10;

/** How the first ink sits behind the headline. */
export type SignShape = "band" | "disc" | "half" | "free";

export interface SignLayout {
  label: string;
  head: Fitted;
  /** Top-left of the headline's first line box, stage px. */
  headX: number;
  headTop: number;
  sub: Fitted | null;
  subTop: number;
  arrow: boolean;
  arrowTop: number;
  shape: SignShape;
  /** Ink A: behind the headline (or, for a slam, where no type is). */
  aRect: Rect | null;
  aRound: string | undefined;
  /** Ink B: a disc where no type is, overprinting ink A's edge. */
  bRect: Rect | null;
  /** The slam's key word gets a block of ink B. */
  keyWord: boolean;
  /** The hook's hero square (stage px): left-aligned under its words like
   * the type, else right of the deck under ink A's band (left of the rail);
   * null with no object (every legacy plan) or no room. It takes only the
   * room the words leave: they never shrink or move for it. */
  hero: { x: number; y: number; s: number } | null;
}

const box = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export function signLayout(k: Kit, beat: Beat): SignLayout {
  const look = k.look;
  const c = beat.content;
  const kind = beat.kind as "hook" | "slam" | "card" | "payoff";
  const label = kind === "hook" ? (beat.alert ? ALERT_LABEL : c.via ? `VIA ${c.via}` : "") : c.kicker;
  const base = Math.round({ hook: 150, slam: 170, card: 110, payoff: 120 }[kind] * look.typeScale);
  const labelH = labelRoom(label);
  const arrow = kind === "payoff";
  const arrowH = Math.round(ARROW * 0.72);
  const sub = c.sub ? fitRole(k, "copy", c.sub, { maxW: Math.round(COL.w * 0.92), base: kind === "card" ? 44 : 46, min: 30, maxLines: 3 }) : null;
  // The band behind the headline runs this far past it; the deck clears it.
  const padOf = (size: number) => Math.round(Math.max(28, size * 0.26));
  const gapOf = (size: number) => Math.max(SUB_GAP, padOf(size) + 30);
  const belowOf = (size: number) => (sub ? gapOf(size) + sub.height : 0) + (arrow ? SUB_GAP + arrowH : 0);
  const pad = 40;
  const head = fitBlock(k, "display", c.head, { maxW: COL.w, base, min: 44, maxLines: 5 }, COL.h - labelH - belowOf(base) - pad * 2);
  const below = belowOf(head.size);
  const blockH = head.height + below;
  const heroRoom = kind === "hook" && beat.objects.main ? Math.floor(Math.min(HERO_MAX, COL.h - labelH - pad * 2 - blockH - HERO_GAP)) : 0;
  const heroS = heroRoom >= HERO_MIN ? heroRoom : 0;
  const group = blockH + (heroS ? HERO_GAP + heroS : 0);
  const headTop = Math.round(Math.max(COL.top + labelH + pad, COL.top + labelH + (COL.h - labelH - group) / 2));
  const headX = COL.x;
  const subTop = Math.round(headTop + head.height + gapOf(head.size));
  const arrowTop = Math.round(subTop + (sub ? sub.height + SUB_GAP : 0));
  const headBox = box(headX, headTop, head.width, head.height);
  const avoid: Rect[] = [headBox];
  if (label) avoid.push(box(COL.x, COL.top, COL.w * 0.7, stripH(STRIP)));
  if (sub) avoid.push(box(COL.x, subTop, sub.width, sub.height));
  if (arrow) avoid.push(box(COL.x, arrowTop, ARROW, arrowH));
  // Else beside the deck: right of the deck (and payoff arrow), from under
  // the band behind the headline down to the content area's foot.
  const besideTop = Math.round(headTop + head.height + padOf(head.size) + 24);
  const besideX = COL.x + Math.max(sub ? sub.width : 0, arrow ? ARROW : 0) + HERO_GAP;
  const besideS = kind === "hook" && beat.objects.main && !heroS ? Math.floor(Math.min(HERO_MAX, RIGHT - besideX, COL.bottom - besideTop)) : 0;
  const hero = heroS ? { x: COL.x, y: headTop + blockH + HERO_GAP, s: heroS } : besideS >= HERO_MIN ? { x: RIGHT - besideS, y: besideTop, s: besideS } : null;
  if (hero) avoid.push(box(hero.x, hero.y, hero.s, hero.s));
  const below0 = avoid.filter((r) => r !== headBox && r.y > headTop);
  const pick = hash(look.kindSalt + 11, beat.index);
  // Ink A behind the headline: a full-bleed band, a disc, or a half disc
  // standing on the band's baseline; a slam keeps its type on the paper
  // (its key word takes ink B) and puts ink A where no type is.
  let shape: SignShape = kind === "slam" ? "free" : pick < 0.45 ? "band" : pick < 0.75 ? "disc" : "half";
  const bandPad = padOf(head.size);
  const bandTop = headTop - bandPad;
  const bandBot = headTop + head.height + bandPad;
  let aRect: Rect | null = null;
  let aRound: string | undefined;
  if (shape === "disc") {
    const cx = headX + head.width * 0.56;
    const cy = headTop + head.height / 2;
    const want = Math.max(head.width, head.height) * 0.6;
    const r = Math.min(want, roomAround(cx, cy, below0, 26), cy - (COL.top - 20));
    if (r >= head.height * 0.62 && r >= 200) {
      aRect = disc(cx, cy, r);
      aRound = "50%";
    } else shape = "band";
  }
  if (shape === "half") {
    // It stands on the band's baseline (everything under it stays paper)
    // and must not reach the chrome above the content area.
    const R = W / 2;
    if (head.height + bandPad * 2 <= R && bandBot - R >= COL.top - 60) {
      aRect = box(0, bandBot - R, W, R);
      aRound = `${R}px ${R}px 0 0`;
    } else shape = "band";
  }
  if (shape === "band") {
    aRect = box(0, bandTop, W, bandBot - bandTop);
    aRound = undefined;
  }
  const typeBoxes = avoid;
  let bRect: Rect | null = null;
  if (aRect && shape !== "free") {
    const ax0 = Math.max(0, aRect.x);
    const ax1 = Math.min(W, aRect.x + aRect.w);
    const cands: [number, number][] = [
      [ax1 - 40, aRect.y + aRect.h],
      [ax1 - 30, aRect.y],
      [ax0 + 40, aRect.y + aRect.h],
      [ax0 + 30, aRect.y],
      [W - 60, aRect.y + aRect.h + 90],
    ];
    bRect = freeDisc(cands, typeBoxes, hash(look.kindSalt + 13, beat.index), 80, 240);
  } else if (shape === "free") {
    // A slam: ink A as a big disc where no type is, ink B overprinting it.
    const cands: [number, number][] = [
      [W - 120, COL.bottom - 150],
      [W - 140, COL.top + 160],
      [140, COL.bottom - 150],
      [140, COL.top + 170],
    ];
    aRect = freeDisc(cands, typeBoxes, hash(look.kindSalt + 17, beat.index), 120, 300);
    aRound = "50%";
    if (aRect) {
      const cx = aRect.x + aRect.w / 2;
      const cy = aRect.y + aRect.h / 2;
      const dx = cx > W / 2 ? -1 : 1;
      bRect = freeDisc([[cx + dx * aRect.w * 0.45, cy + aRect.h * 0.3], [cx + dx * aRect.w * 0.45, cy - aRect.h * 0.3]], typeBoxes, 0, 60, Math.round(aRect.w * 0.36));
    }
  }
  return {
    label,
    head,
    headX,
    headTop,
    sub,
    subTop,
    arrow,
    arrowTop,
    shape,
    aRect,
    aRound,
    bRect,
    keyWord: kind === "slam",
    hero,
  };
}

/** The hook's headline as the window reveal needs it, or null when the cut
 * out of the hook is the plain sheet feed. */
export function windowLayoutOf(look: RisoLook, hook: Beat | undefined): HeadlineLayout | null {
  if (!hook || hook.kind !== "hook" || !look.window || !hook.content.head.trim()) return null;
  const L = signLayout(kitOf(look), hook);
  const fit = L.head;
  return {
    lines: fit.lines,
    face: fit.spec.face.key,
    size: fit.size,
    lineHeight: parseFloat((fit.size * fit.spec.lh).toFixed(1)),
    box: { x: L.headX, y: L.headTop },
    align: "left",
    trackingEm: fit.spec.track,
  };
}

export { SAFE };
