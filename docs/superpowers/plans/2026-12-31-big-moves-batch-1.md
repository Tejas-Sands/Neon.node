# Big Moves Batch 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline; the user's usage limit rules out parallel agents). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Neon and Brutal hooks open with one of four big moves, and every scene kicks once on its spoken key word.

**Architecture:** `engine/moves/` holds pure planning and geometry (`plan.ts`) and one React wrapper (`Moves.tsx`) that `MotionVideo.renderScene` puts around every scene of a style that has `moves`. The headline's position is measured from the DOM, so no style needs layout math.

**Tech Stack:** TypeScript, React, Remotion 4.0.482. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-31-big-moves-design.md`

## Global Constraints

- Frames 0-4 of the hook are the exact settled layout; an opener ends by frame 40 and needs `beat.dur >= 70`.
- Legacy plans and styles without `moves` render exactly as before.
- Outside its window a move renders the plain scene, once.
- No `Math.random`, `Date.now`, CSS animation, WebGL or per-letter spans.
- `slam` prints only the hook's own number, unit and scale word.
- Local branch `big-moves`. Nothing is pushed.

## Review Focus

1. A hook with no number, object or closed letter still opens (`shatter`). Task 1.
2. "GPT-5", "iPhone 17" and bare years are names or dates, never slammed. Task 1.
3. "9 million routers" slams "9 million", never a bare "9". Task 1.
4. No subtitles, or a key word that is never spoken: no hit, no crash. Task 1.
5. A headline whose face closes no letter (Tilt Neon) still crash-zooms. Task 2.

---

### Task 1: Planning and geometry

**Files:** Create `src/remotion/motion/engine/moves/plan.ts`; modify `scripts/check-motion.ts` (new `moves` section).

**Produces:**
- `type Opener = "shatter" | "burst" | "crash" | "slam"`, `OPENERS`
- `OPEN_AT = 5`, `OPEN_END = 40`, `READ_MIN = 30`
- `heroNumber(beat: Beat): string[] | null` (one or two lines)
- `openersFor(beat: Beat): Opener[]`
- `pickOpener(beat: Beat, salt: number, allowed: readonly Opener[]): Opener | null`
- `spokenHit(beat: Beat, words: Word[], startFrame: number, fps: number): number` (scene-local, -1 = none)
- `shards(salt: number, cx: number, cy: number): Shard[]` tiling 1080x1920
- `partAt(opener, f): number` 0 at rest, 1 fully apart
- `kickAt(f: number, hit: number): number`

- [x] Write the `moves` section: the Review Focus cases above, every opener reached over 200 salts, `partAt` = 0 outside `(OPEN_AT, OPEN_END)`, shard areas summing to 1080*1920 within 0.5%, determinism.
- [x] Run `npx tsx@latest scripts/check-motion.ts moves`; it fails (module missing).
- [x] Implement `plan.ts`; the section passes.
- [x] Commit.

### Task 2: The wrapper

**Files:** Create `engine/moves/Moves.tsx`, `engine/moves/headline.ts`; modify `engine/types.ts` (`StyleMoves`, `MotionStyle.moves?`), `engine/MotionVideo.tsx`, `engine/fx/ZoomThrough.tsx` (split `counterIn(ch, font, size, asc, desc)` out of `findCounter`).

**Produces:**
```ts
export interface StyleMoves<L> {
  openers: readonly Opener[];
  edge: (look: L) => { color: string; width: number; glow?: string };
  Bit: React.FC<{ look: L; i: number; size: number }>;
  Giant: React.FC<{ look: L; lines: string[] }>; // full frame, 1080x1920
}
```
`useHeadline(ref, head): { x, y, w, h, hole: {x, y, r} } | null` measures the largest text of the hook under `delayRender`.

- [x] Implement; `MotionVideo` wraps scenes only when `style.moves && !legacyPlan`, and adds the opener's and hit's sound cues to the style's own.
- [x] Type-check; `check-motion` (all sections) and `check-text-safety` pass.
- [x] Commit.

### Task 3: Neon and Brutal paint

**Files:** Create `styles/neon/moves.tsx`, `styles/brutal/moves.tsx`; modify both `index.ts`; `scripts/check-motion.ts` (each `moves` style has a unique, known opener list).

- [x] Implement both. (Dropped: a `theme.opener` switch to force one for review; a seed already selects each.)
- [x] Look at stills of all four openers in both styles (frames 0-44), the stress fixture, and a scene's spoken hit. Fix what looks wrong.
- [x] Frame 0 equals the pre-change frame 0 in both styles; legacy baseline `0 differ`.
- [x] Commit.

### Task 4: Samples

- [x] Render narrated samples at production scale: each opener once in each style. Measure near-still share against the December samples and render time against the same video without moves.
- [x] Update `AI_CONTEXT.md` (local) and memory. Hand over for viewing. No push.
