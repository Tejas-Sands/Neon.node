// motion/engine/library/picks.ts — the seeded choices a style's art makes for
// one slot of one beat: which treatment draws the object, which shared
// entrance and idle it moves with, which ornament variant marks the words.
//
// A slot's salt is hash(look.kindSalt, beat.index * 8 + slot), so every slot
// of every beat draws independently and the same seed always gives the same
// video. Pure; loaded by Node scripts.
import { hash } from "../rng";

/** The beat's main object (hook hero, icon, accent). */
export const SLOT_MAIN = 0;
/** List item i (gates, options, bar rows) or versus side i. */
export const slotItem = (i: number): number => 1 + Math.max(0, Math.min(5, Math.floor(i)));
/** The beat's one ornament. */
export const SLOT_ORNAMENT = 7;

/** The integer salt of one slot of one beat. */
export const slotSalt = (kindSalt: number, beatIndex: number, slot: number): number => Math.floor(hash(kindSalt, beatIndex * 8 + slot) * 0x7fffffff);

/** hash(salt, k) as an index below n (0 when n < 2). */
export const pickIndex = (salt: number, k: number, n: number): number => (n < 2 ? 0 : Math.min(n - 1, Math.floor(hash(salt, k) * n)));

export const treatmentPick = (salt: number, n: number): number => pickIndex(salt, 1, n);
export const entrancePick = <E>(salt: number, list: readonly E[]): E => list[pickIndex(salt, 2, list.length)];
export const idlePick = <I>(salt: number, list: readonly I[]): I => list[pickIndex(salt, 3, list.length)];
export const variantPick = (salt: number, n: number): number => pickIndex(salt, 4, n);
