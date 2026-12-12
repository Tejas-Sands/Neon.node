# Object Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every motion style draws the story's real subject from a library of 450+ objects, in at least three treatments of its own, with a five-role ornament kit and seeded motion.

**Architecture:** A generated, committed vocabulary drawn from Tabler Icons 3.57.0 (MIT) plus a hand-written concept table live in `engine/library/`. The planner attaches `Beat.objects` to non-legacy beats. Each style gains `art.tsx` (object treatments, ornaments, motion) and draws objects only in free space. A Gallery dev composition shows each style's library for review.

**Tech Stack:** TypeScript, React, Remotion 4.0.482, `@remotion/paths`, three/@react-three/fiber (Studio only), tsx for scripts.

**Spec:** `docs/superpowers/specs/2026-12-12-object-library-design.md`

## Global Constraints

- **Source.** Tabler Icons `3.57.0`, MIT, read only by `scripts/make-objects.ts`. The generated `engine/library/objects.ts` is committed, and its header carries Tabler's LICENSE text verbatim. No runtime dependency is added.
- **Exclusions.** No vocabulary id may be in these categories: Brand, Letters, Numbers, Text, Math, Zodiac, Gender. No id may match `^(brand|letter|number|alphabet|badge|rating|file-type|math)-`, contain `letter` or `number`, or carry a `-`-separated token in: `api sql json html css seo http https xml pdf txt doc zip svg png jpg gif csv ad hd 4k 8k tm nft abc`.
- **Size.** `CONCEPTS.length >= 160`. Distinct object ids `>= 450`.
- **Legacy.** The 16 legacy icon names keep their exact paths. Legacy-plan beats get `objects = { main: null, items: null, sides: null }` and `icon = pickIcon(blob)`. `scripts/motion-baseline.sh compare` reports `0 differ` after every task.
- **Determinism.** No `Math.random`, `Date.now` or CSS animation. Picks use `hash` from `engine/rng.ts`. Existing `deriveLook` draws are untouched.
- **Cover.** `art.enterDur + 2 <= -style.hookEnter`, so a hook object started at `enterAt + 2` has landed by frame 0.
- **Words.** No letters or numerals beyond the script's. No check or cross marks on versus sides, quiz options or reveal. Words never split (AI_CONTEXT Pain Point 6).
- **Performance.**
  - No per-frame full-frame SVG filters.
  - At most 2 `backdrop-filter` elements on screen.
  - A style's full render of `tests/fixtures/motion-objects.json` takes at most 1.2× its pre-library time.
- **Density.** At most one ornament per scene. An object is drawn only in space the layout computed as free.
- **Git.** Branch `object-library`, one commit per task, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Merge and push to main only after the user watches that batch, with `git pull --rebase` first.
- **Tooling.**
  - Studio renders need `MOTION_GL=swangle` (shots) or `--gl=swangle` (CLI).
  - The shell aliases `sed` to `sd`; use `/usr/bin/sed`.
  - `AI_CONTEXT.md` is local-only. Add a ledger line per task.

## Review Focus

1. **Ambiguous everyday words.** "Watch this", "trained on", "Apple", "charged with" and "fired" must not draw a watch, train, fruit, battery or flame. Pinned in Task 2.
2. **Rankings withhold their leader.** A bar label's object would reveal the withheld leader before its frame. Under `data-rankings`, bars get `items: null`. Pinned in Task 3.
3. **Long text leaves no room.** A 6-word, 3-line claim plus a 3-line sub must draw no hero object rather than overlap. Pinned per style in the adoption procedure, step 5 (stress fixture).
4. **Text with no matchable words** (empty, numbers only, non-Latin) gives `null` and never throws. Pinned in Task 2.
5. **Legacy props are unchanged** after every task: baseline compare.

---

## File structure

```
scripts/make-objects.ts                generator: Tabler JSON -> engine/library/objects.ts
scripts/review-objects.ts              prints ledger headlines -> matched objects (precision review)
src/remotion/motion/engine/library/
  concepts.ts                          CONCEPTS (hand-written data)
  objects.ts                           OBJECTS, SOLIDS (generated, committed)
  match.ts                             matchConcepts, pickObject
  motion.ts                            Entrance/Idle poses
  ornaments.ts                         ornament path builders, wobblePath
src/remotion/motion/engine/icons.ts    LEGACY_ICONS + merged ICONS
src/remotion/motion/engine/types.ts    BeatObjects, StyleArt, MotionStyle.art
src/remotion/motion/engine/plan.ts     Beat.objects
src/remotion/motion/dev/Gallery.tsx, dev/entry-gallery.tsx
src/remotion/motion/styles/<id>/art.tsx   one per style (Phase B)
tests/fixtures/motion-objects.json     a story that exercises every slot
```

## Phase A: engine

### Task 1: Vocabulary

**Files:**
- Create: `src/remotion/motion/engine/library/concepts.ts`, `scripts/make-objects.ts`, `src/remotion/motion/engine/library/objects.ts` (generated)
- Modify: `src/remotion/motion/engine/icons.ts`, `scripts/check-motion.ts` (new section `library` in `SECTIONS`)

**Interfaces:**
- Produces: `interface Concept { id: string; re: RegExp; objects: readonly string[] }`, `CONCEPTS: readonly Concept[]`, `OBJECTS: Record<string, string[]>`, `SOLIDS: Record<string, string[]>`, `LEGACY_ICONS: Record<string, string[]>`, `ICONS = { ...OBJECTS, ...LEGACY_ICONS }`.

- [ ] **Step 1:** Write the failing `library` checks:
  - `CONCEPTS.length >= 160`; distinct objects `>= 450`.
  - Concept ids are unique, and every `re.source` contains `\b`.
  - Every concept object is in `ICONS`.
  - No object id breaks the exclusions (the same deny regex as the generator, exported from `concepts.ts` as `DENY_ID`).
  - `JSON.stringify(LEGACY_ICONS)` equals a 16-entry snapshot taken from today's `icons.ts`, pasted into the check.
  - Every `SOLIDS` key is also in `OBJECTS`.
- [ ] **Step 2:** Run `npx tsx@latest scripts/check-motion.ts library`. Expected: FAIL (module missing).
- [ ] **Step 3:** Write `concepts.ts`, covering every domain in the spec and ordered specific before generic. Find ids with `icons.json` tags. Bare `watch train model apple windows charge fire drive plant tablet python spring crash` never trigger on their own. Each concept lists 2-6 objects, at least one with a filled version where Tabler has one. The 8 Gallery ids (Task 5) must be among the objects.
- [ ] **Step 4:** Write `scripts/make-objects.ts`:
  - `npm pack @tabler/icons@3.57.0` into an `os.tmpdir()` mkdtemp.
  - Read `tabler-nodes-outline.json`, `tabler-nodes-filled.json`, `icons.json` and `LICENSE`.
  - Throw on a missing id, a denied id or a denied category.
  - Emit `objects.ts`: a header (generated-file note, source and version, LICENSE verbatim), then `OBJECTS` and `SOLIDS` (`d` strings only, keys sorted).
- [ ] **Step 5:** In `icons.ts`, rename today's record to `export const LEGACY_ICONS` and export `ICONS = { ...OBJECTS, ...LEGACY_ICONS }`. `pickIcon` is unchanged.
- [ ] **Step 6:** Run the generator, then `check-motion.ts` (all sections; fx already resamples every `ICONS` entry into the 24 box) and `npx tsc --noEmit -p .`. Expected: all ok.
- [ ] **Step 7:** Run `scripts/motion-baseline.sh capture after && scripts/motion-baseline.sh compare`. Expected: `0 differ`.
- [ ] **Step 8:** Commit "Add the object vocabulary (Tabler, MIT) and concept table".

### Task 2: Matcher and precision review

**Files:**
- Create: `src/remotion/motion/engine/library/match.ts`, `scripts/review-objects.ts`
- Modify: `scripts/check-motion.ts` (`library` section), `concepts.ts` (fixes from the review)

**Interfaces:**
- Consumes: `CONCEPTS`, `ICONS`.
- Produces: `matchConcepts(text: string): Concept[]` (table order, case-insensitive) and `pickObject(text: string, salt: number, used: ReadonlySet<string>): string | null`. `pickObject` returns the first unused object over the matched concepts in order. Within a concept, variants are tried starting at index `hash(salt, conceptIndex) % objects.length`, wrapping. It never mutates `used`.

- [ ] **Step 1:** Write failing checks.
  - These must pick an object of the named concept:
    - "Robot vacuums now grow arms" → the robot-vacuum concept
    - "Coffee machine used 1TB of data" → coffee
    - "Batteries beat gas turbines" → battery
    - "A password of 123456 exposed Danish ID numbers" → password
    - "Your phone can now check a text for scams" → smartphone
    - "Solar just passed nuclear power worldwide" → solar
  - These must not match the named concepts:
    - "Watch this before you update" → no wristwatch
    - "The model was trained on 2 trillion tokens" → no rail or vehicle
    - "Apple erased the off switch" → no fruit
    - "He was charged with fraud" → no battery
    - "Microsoft fired 600 people" → no flame
  - These return `null` without throwing: `""`, `"40%"`, `"日本語のテキスト"`.
  - Same args give the same id. An id in `used` is skipped. Variants differ across at least 2 of 8 salts for "battery".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement `match.ts`.
- [ ] **Step 4:** Write `scripts/review-objects.ts`. It prints `headline → concept → object`, or `—`, for every `topic.title`, `topic.display_title` and `topic.subject` in `public/post_ledger.json`, and every `title` in `public/processed_news_stories.json`.
- [ ] **Step 5:** Run the review.
  - Fix every silly match in `concepts.ts`, and regenerate `objects.ts` if objects changed.
  - Re-run until no line is wrong.
  - Pin 10 of the review's lines (5 positives, 5 negatives) as checks.
- [ ] **Step 6:** Run `check-motion.ts library` and tsc. Expected: ok.
- [ ] **Step 7:** Commit "Match story words to library objects".

### Task 3: Planner

**Files:**
- Modify: `src/remotion/motion/engine/types.ts`, `src/remotion/motion/engine/plan.ts`, `scripts/check-motion.ts` (`plan` section)

**Interfaces:**
- Consumes: `pickObject`, `pickIcon`.
- Produces: `interface BeatObjects { main: string | null; items: string[] | null; sides: [string, string] | null }` and `Beat.objects: BeatObjects`.
- In non-legacy plans, beats are processed in order and share one `used` set. `objects` is filled as follows:
  - **`main`:** `pickObject(blobOf(s), opts.salt + i, used)` for every kind except `logo` and `reveal`.
  - **`items`:** for gates, options and bars, one `pickObject` per raw item with the shared set, distinct. Only when every item matched; never for bars under `data-rankings`.
  - **`sides`:** for versus, left label+body and right label+body. Only when both match.
  - **`icon`:** `objects.main ?? pickIcon(blob)`.

- [ ] **Step 1:** Write failing `plan` checks:
  - For every fixture in legacy mode, every beat has all-null `objects` and `icon === pickIcon(...)` of its old value. Snapshot the icons per fixture before the change.
  - The non-legacy `motion-objects.json` hook has `main` within the robot-vacuum concept, and `icon === main`.
  - A gates beat "Battery|Solar panel|Wind turbine" gets 3 distinct items. "Battery|Banana bread|Wind turbine" gets `null`.
  - A versus beat with "Phone" / "Laptop" gets `sides`. One unmatched side gives `null`.
  - A rankings bars beat gets `items === null`.
  - No id repeats across a video while unused variants exist.
  - Same salt gives the same objects.
- [ ] **Step 2:** Run `check-motion.ts plan`. Expected: FAIL.
- [ ] **Step 3:** Implement, and write `tests/fixtures/motion-objects.json`. It is a motion-explainer story of 7 scenes:
  1. hook: "Robot vacuums now grow arms" / "Matic Droid", via `theverge.com`
  2. icon: about a coffee machine
  3. gates: the 3 energy items above
  4. versus: Phone vs Laptop
  5. a card with subject words
  6. a ticker: "1 TB"
  7. payoff
- [ ] **Step 4:** Run `check-motion.ts` (all sections), tsc, and the baseline compare. Expected: ok, `0 differ`.
- [ ] **Step 5:** Commit "Attach library objects to beats".

### Task 4: Motion and ornament geometry

**Files:**
- Create: `src/remotion/motion/engine/library/motion.ts`, `src/remotion/motion/engine/library/ornaments.ts`
- Modify: `scripts/check-motion.ts` (`library` section)

**Interfaces:**
- **Motion types:**
  - `type Entrance = "draw"|"pop"|"drop"|"slide"|"spin"|"flip"|"wipe"|"flicker"|"stamp"|"rise"`; `ENTRANCES: readonly Entrance[]`
  - `type Idle = "none"|"bob"|"sway"|"pulse"|"wiggle"|"drift"`; `IDLES`
  - `interface Pose { opacity; x; y; scale; rot; draw; clip }` (numbers; x and y as fractions of size; rot in degrees)
  - `REST = { opacity: 1, x: 0, y: 0, scale: 1, rot: 0, draw: 1, clip: 1 }`
- **Motion functions:**
  - `enterPose(kind, f, at, dur, salt): Pose`
  - `idlePose(kind, f, since, salt): Pose` (REST plus offsets)
  - `objectPose(enter, idle, f, at, dur, salt): Pose` (idle starts at `at + dur`)
  - `poseTransform(p: Pose, size: number): string`
- **Ornaments:**
  - `type OrnamentRole = "pointer"|"ring"|"underline"|"accent"|"frame"`
  - `ORNAMENT_ROLES`; `ORNAMENT_SHAPES: Record<OrnamentRole, number> = { pointer: 5, ring: 3, underline: 5, accent: 5, frame: 3 }`
  - `ornamentPaths(role, shape, w, h, salt, hand): string[]` (`hand` 0 = clean … 1 = wobbly)
  - `wobblePath(d: string, amp: number, salt: number, n = 48): string`

- [ ] **Step 1:** Write failing checks:
  - For every entrance, `enterPose(k, at + dur + j, at, dur, s)` deep-equals `REST` for j in 0..30.
  - Before `at`, a pose is unseen: `opacity === 0 || draw === 0 || clip === 0 || scale === 0`.
  - `flicker` changes visibility at most 3 times per 30 frames after its first 6.
  - Idle caps: `|y| <= 0.03`, `|rot| <= 3`, `|scale - 1| <= 0.03`, `|x| <= 0.04` (wiggle rot ≤ 2).
  - Every `ornamentPaths` result parses with `@remotion/paths` `getLength > 0` and stays in `[-0.1w, 1.1w] × [-0.1h, 1.1h]`.
  - `wobblePath` is deterministic and differs across salts.
  - `poseTransform(REST, s)` is `"none"`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement both modules. Every entrance except `draw` and `wipe` starts at opacity 0 and reaches 1 within its first third. Pre-states:
  - `draw`: draw 0 → 1, opacity 1
  - `wipe`: clip 0 → 1, opacity 1
  - `pop`, `stamp`: scale from 0 and from 1.6
  - `drop`, `rise`: y from −0.6 and +0.4
  - `slide`: x from ±0.5 by `hash(salt)`
  - `spin`: rot from ±90
  - `flip`: scale 0 → 1, as rotateY's projection
  - `flicker`: on/off pattern from `hash`, steady by `dur`
- [ ] **Step 4:** Run `check-motion.ts library fx` and tsc. Expected: ok.
- [ ] **Step 5:** Commit "Add the shared motion and ornament geometry".

### Task 5: Art contract and Gallery

**Files:**
- Modify: `src/remotion/motion/engine/types.ts`, `scripts/motion-shots.mjs` (`--entry gallery`), `scripts/check-motion.ts` (`styles` section)
- Create: `src/remotion/motion/dev/Gallery.tsx`, `src/remotion/motion/dev/entry-gallery.tsx`

**Interfaces:**
- Consumes: Task 4 types.
- Produces:
  - `interface ObjectArtProps<L> { look: L; id: string; size: number; variant: number; at: number; salt: number; risk?: boolean }`
  - `interface OrnamentArtProps<L> { look: L; role: OrnamentRole; w: number; h: number; variant: number; at: number; salt: number }`
  - `interface StyleArt<L> { treatments: readonly string[]; ornaments: Readonly<Record<OrnamentRole, number>>; entrances: readonly Entrance[]; idles: readonly Idle[]; enterDur: number; ground: (look: L) => string; Object: React.FC<ObjectArtProps<L>>; Ornament: React.FC<OrnamentArtProps<L>> }`
  - `MotionStyle.art?: StyleArt<L>`
  - `ADOPTED: readonly StyleId[]` in check-motion, starting empty.
- Gallery: composition `Gallery`, 1080×1920, 30 fps, 120 frames. Props: `{ style: StyleId; seed: number; page: "objects" | "ornaments" }`.
  - The objects page has one row per treatment and 8 columns: `robot vacuum-cleaner battery-charging device-mobile coffee rocket car brain`. Cells are 120 px and enter at `20 + col * 4`.
  - The ornaments page has one row per role and one column per variant.
  - Both pages are drawn on `art.ground(look)`.

- [ ] **Step 1:** Write failing `styles` checks. For each id in `ADOPTED`:
  - `art` exists; `treatments.length >= 3`.
  - Every role has `>= 3` variants.
  - `entrances.length >= 3` and ⊂ `ENTRANCES`; `idles.length >= 2` and ⊂ `IDLES`.
  - `enterDur + 2 <= -hookEnter`.
  - For styles not in `ADOPTED`, `art` is absent. Temporarily put `paper` in `ADOPTED` to see the check fail, then remove it.
- [ ] **Step 2:** Implement the types, Gallery, the entry and motion-shots support: `--entry gallery --style <id> --page objects|ornaments`.
- [ ] **Step 3:** Run tsc and `check-motion.ts styles`. Expected: ok.
- [ ] **Step 4:** Commit "Add the style art contract and the Gallery".

## Phase B: styles

### Adoption procedure (every style task follows it)

1. Add `<id>` to `ADOPTED` and run `STYLE=<id> npx tsx@latest scripts/check-motion.ts styles`. Expected: FAIL (no `art`).
2. Time the pre-library render. Use a copy of `tests/fixtures/motion-objects.json` with `theme.motionStyle = <id>`, then run `time npx remotion render src/remotion/index.ts MyComp /tmp/.../before.mp4 --props=<copy> --concurrency=4` (Studio: `--gl=swangle`). Note the seconds.
3. Write `styles/<id>/art.tsx` from the style's row below and export `art` from `styles/<id>/index.ts`.
   - **Treatments** that need a solid are used only when `SOLIDS[id]` exists. Otherwise they fall back to the first treatment.
   - **Picks:**
     - treatment `hash(salt, 1) % n`
     - entrance `hash(salt, 2)` over the row's entrances
     - idle `hash(salt, 3)` over the row's idles
     - ornament variant `hash(salt, 4)`
   - **Scene salt:** `hash(look.kindSalt, beat.index * 8 + slot)`.
4. Wire the row's slots in `styles/<id>/scenes.tsx` (and its layout file) using `beat.objects`.
   - The hook hero starts at `enterAt + 2`.
   - An object goes only in space the layout computed as free; with no room, there is no object.
   - At most one ornament per scene.
   - Legacy plans (all-null objects) must render as before.
5. Render the Gallery (both pages) and shots of `motion-objects.json` and `motion-stress.json`: `--frames dense`, seeds 11 and 2024. Look at every frame:
   - no object or ornament over text, the caption band or the UI zones
   - frame 0 complete
   - each entrance and idle reads
6. Run every check. Expected: all ok, `0 differ`, and after ≤ 1.2× before.
   - tsc
   - `check-motion.ts` (all sections)
   - `STYLE=<id> check-motion.ts styles`
   - `node scripts/check-text-safety.mjs`
   - `MOTION_STYLE=<id> scripts/check-cover-frame.sh tests/fixtures/motion-objects.json 11 2024`
   - the baseline compare
   - the step-2 render again
7. Commit "Give <Style> its object library", and add an AI_CONTEXT ledger line.

### Per-style art direction

Each row stays inside the style's world (round-1/round-2 tables). Slot keys: H = hook hero, I = icon beat, L = list rows (`items`), V = versus sides, A = accent object on card, slam or payoff (`main`).

| Style | Treatments | Ornaments (5 roles, ≥3 each) | Entrances | Idles | Slots |
| --- | --- | --- | --- | --- | --- |
| paper | ink stamp (rough edge, stamp ink); cut-out solid in a palette paper colour, 3 px offset shadow, ±4° tilt, held by tape; printed clipping (line art on a torn card, halftone) | tape strips and pins (frame), inked hand ring, highlighter underline, torn-tag pointer, stamp-star accent | stamp, slide, flip, drop (on twos) | none, sway | H I L V A |
| sketch | marker line art, double pass, boil every 2 f; hatched (45° hatching clipped to the solid); highlighted (line art over a highlighter blob) | doodle arrows, hand rings, wavy/double/scribble underlines, stars/sparkles/dash clusters, brackets/braces, all boiled | draw, pop, wipe (on twos) | wiggle, sway | H I L V A |
| studio | coin with icon; extruded clay solid (SVGLoader → ExtrudeGeometry, cached per id); icon on a clay plinth | extruded arrows, clay rings, dot accents, plinth frames, groove underlines | drop (tumble), spin (roll), rise | sway (turntable ±12°), bob | H I V A |
| neon | single tube; double tube (two colours, 6 px apart); tube on a dark acrylic backplate with 4 screws | tube arrows, rings, underlines, spark accents, bracket frames | flicker (≤3 flashes/s), draw, pop | pulse (hum), none | H I L V |
| comic | inked (6 px outline, flat fill, Ben-Day shade); on an impact burst (no words); in a mini inset panel | block arrows, bursts, speed-line underlines, radiating accents, panel-corner frames | pop (2 f impact hold), stamp, slide | wiggle (shake), none | H I V A |
| riso | two-ink overprint (fill ink A, outline ink B, 3-6 px misregistration); halftone fill + outline; single-ink solid with grain | overprint arrows, rings, scribble underlines, stars, registration-mark frames | wipe (second ink after the first), slide, pop | drift, none | H I L V |
| brutal | die-cut sticker (white border, 6 px outline, hard shadow); outlined card tile; solid with outline and offset shadow | sticker arrows, outlined rings, squiggle underlines, asterisks/stars, tape frames | stamp (4 f slam), drop, slide | none, wiggle | H I L V A |
| isometric | icon printed on an iso floor tile; extruded solid (stacked offset layers); icon on a cube face | floor arrows, tile rings, floor-line underlines, cube accents, corner-bracket frames | drop (small bounce), rise, flip | bob, none | H I L V |
| poster | large flat solid inside the column; solid on a colour disc; two-tone (solid + offset outline) | bold arrows, disc rings, bar underlines, star/seal accents, hazard-stripe frames | wipe, flip, stamp | none, sway | H I V A |
| glass | frosted orb (counts toward the 2 backdrops); frosted tile with glow; outline over a colour bloom (no backdrop) | soft rings, light-sweep underlines, glass-chip accents, pill frames, soft arrows | pop (blur to sharp), rise, slide | drift, pulse | H I L V |
| chrome | metal-gradient stroke + glint; metal disc with an inset icon; specular outline | metal arrows, chrome rings, bevel underlines, star glints (≤3 flashes/s), bevel brackets | wipe (light sweep), pop, spin | sway, pulse | H I V |
| transit | pictogram on a rounded-square sign tile; in a station roundel; on a line-colour badge (generic, no real system) | 45° line arrows, interchange rings, platform-stripe underlines, station-dot accents, chevron frames | slide (along the line), flip, pop | none, pulse | H I L V |
| dither | dithered solid (Bayer shading); 1-bit pixel outline; dithered object with drop shadow | pixel arrows, dithered rings, checker underlines, pixel stars, pixel brackets | wipe (stepped), flicker, pop | pulse (threshold shimmer), none | H I L V |
| blueprint | outline with centerlines; exploded parts that assemble; cross-hatched section | dimension-line underlines (numerals only if supplied), leader pointers, callout rings, registration-mark accents, ruler frames | draw, slide (assemble), wipe | none, drift | H I V A |
| terminal | pixel icon; ASCII grid from the solid (only `# * + = - .`); icon in a box-drawing window | `-->` pointers, box rings, `====` underlines, block-cursor accents, `[ ]` frames | wipe (row by row), flicker, draw | pulse (cursor blink), none | H I L |
| instrument | glowing drawn icon; particle object; icon inside a HUD reticle | scan-arc pointers, reticle rings, tick-ruler underlines, blip accents, bracket frames | draw, flicker (glitch-in), pop | pulse, none | H I V |

### Tasks 6-22: one per style, in this order

6 paper, 7 sketch, then **Task 8: checkpoint.** Render both Galleries and full samples (`scripts/motion-samples.py` for paper and sketch), show the user, apply their notes, and merge and push only on their OK. Then:

- Batch 2: 9 studio, 10 neon, 11 comic, 12 riso
- Batch 3: 13 brutal, 14 isometric, 15 poster, 16 glass
- Batch 4: 17 chrome, 18 transit, 19 dither, 20 blueprint
- Batch 5: 21 terminal, 22 instrument

Each batch ends like Task 8: Galleries, samples, the user watches, then a merge and push. Instrument is last because its legacy baseline must stay `0 differ`.

### Task 23: Wrap-up

- [ ] After the last batch, update `AI_CONTEXT.md` (§4 motion entry), the `motion-explainer-pack` memory and the spec's status line. Commit "Record the object library".
