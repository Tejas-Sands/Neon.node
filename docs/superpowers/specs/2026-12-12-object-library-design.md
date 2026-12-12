# Object library: design

Date: 2026-12-12. Status: the user chose the direction ("go with your pick for
the library") and handed over the how. Every call below is mine unless it is
quoted.

Builds on the motion-styles specs (`2026-12-10-motion-styles-design.md`,
`2026-12-11-motion-styles-round-2-design.md`). Everything there still holds:
the engine/style split, the 15 beat kinds, grounding, measured text fitting,
safe areas, the cover rule, the performance rules.

## Intent

The user, after the hook rework: "we can add much much more designed objects
and motion, just keep the types as this much only, but try to modify and give
new angles to all the things (paper, sketch)... make more reusable objects for
each of them, like a full blown library, in which each element is used
randomly and therefore should have a good enough size of all the things (as i
said a proper artistic art gallery to choose design from)".

Earlier the same day they called Studio's random toys "very weird 3d shapes
... which has no use from the topic". The line they approved: random only
within what fits the story. A robot story gets a robot, drawn a different way
each time. Decorations point at or frame the words. Never an unrelated shape.

## Today

- The story's subject appears in one beat kind only (icon). All 16 styles
  share 16 line icons (`engine/icons.ts`), picked by 15 keyword rules. A robot
  story gets `chip`.
- Everything else is type plus 3-6 signature pieces per style (Paper's tape
  and stamps, Comic's bursts, Isometric's cubes).

## Goals

1. **Vocabulary.** At least 160 subject concepts and 450 distinct drawable
   objects, so a story shows its actual subject.
2. **Treatments.** Every style draws an object at least 3 different ways, in
   its own art language.
3. **Ornaments.** Every style has a kit of 5 roles with at least 3 variants
   each: pointer, ring, underline, accent, frame. They point at, circle,
   underline or frame the words; they never carry words.
4. **Motion.** Every object and ornament has an entrance; objects also have an
   idle motion. Each style allows at least 3 entrances and 2 idles from a
   shared vocabulary.
5. **Slots.** Objects appear beyond the icon beat: the hook's hero, list rows,
   the two sides of a versus, and an accent on card, slam and payoff. This
   happens only where the style's layout leaves free room.
6. **Random, seeded.** Treatment, variant, ornament and motion picks come from
   `hash`/`makeRng`. The same seed always gives the same video. No object
   repeats within a video while an unused variant exists.
7. **A gallery.** A dev composition shows one style's whole library on a
   sheet: treatments × sample objects, and ornament roles × variants. This is
   the "art gallery" for review.

## Non-goals

- No new styles, beat kinds, script fields or zod enums. Everything is
  render-side, and `main.py` is untouched.
- No raster art or generated images. CI has no asset store, and a picture
  that isn't vector breaks the graphics look.
- No change to legacy-plan renders. Props without `theme.motionStyle` render
  exactly as before: baseline 396 stills, 0 differ.

## Anti-goals

- An object unrelated to the scene's own words. No match means no object.
  A wrong object is worse than none.
- An object or ornament over text, inside the caption band, or in Instagram's
  UI zones.
- A hook object still arriving at frame 0. The cover is complete.
- On-screen letters or numerals the script didn't supply. Brand logos,
  letter, number and file-type icons are excluded from the vocabulary.
- A check mark or cross that reads as a verdict on a versus side or a quiz
  option.
- Every slot filled every time. Words lead; objects support them.

## Constraints

- **Source.** Tabler Icons `3.57.0`, MIT. Its `tabler-nodes-outline.json` and
  `tabler-nodes-filled.json` already give each icon as a list of `path`
  elements on a 24×24 grid. That is the engine's icon format: stroke-only,
  drawable with the `pathLength` trick, and resampled by `@remotion/paths`.
  Only ids the concept table uses are copied into a generated, committed
  module, with Tabler's copyright and MIT text in its header. There is no
  runtime dependency, so CI installs nothing new.
- **Vocabulary exclusions.**
  - Categories Brand, Letters, Numbers, Text, Math, Zodiac and Gender.
  - Names starting `brand-`, `letter-`, `number-`, `alphabet-`, `badge-`,
    `rating-`, `file-type-` or `math-`, or containing `letter` or `number`.
  - Names with a lettered token (`api sql json html css seo http https xml pdf
    txt doc zip svg png jpg gif csv ad hd 4k 8k tm nft abc`).
- **Legacy.** The 16 legacy icon names keep their legacy paths. Library
  objects are merged into `ICONS` with legacy entries winning. `pickIcon` is
  unchanged. In legacy plans every new beat field is empty.
- **Determinism.** As round 1: no `Math.random`, `Date.now` or CSS animation.
  Picks use `hash(salt, index)` with the planner's `opts.salt` (style-derived)
  or the style's `look.kindSalt`. Existing `deriveLook` draws are untouched.
  Any new draw is appended after the existing ones (CLAUDE.md Rule 2).
- **Cover.** A hook object's entrance ends by frame 0 (`hookEnter` is −40 in
  most styles).
- **Performance.** Round 1's rules hold:
  - no per-frame full-frame SVG filters
  - at most two `backdrop-filter` elements on screen
  - a full render within 1.5× Instrument's time
  - no style slower than 1.2× its own pre-library render
- **Git.** Branch `object-library`, one commit per finished piece. Push to
  main only after the user watches samples, with `git pull --rebase` first.

## Approaches

| Approach | Trade-off |
| --- | --- |
| A. Hand-draw a library per style | Unique, but 16 × hundreds of drawings. It never reaches "good enough size". Rejected. |
| **B. One shared vocabulary; each style draws it** | Tabler's objects are already in the engine's line format. Each style adds treatments, ornaments and motion in its own language. Size comes from the vocabulary, art from the style. **Chosen (my call).** |
| C. Raster illustrations (generated or stock) | Breaks the vector look, needs CI asset materialization, uneven quality. Rejected. |

## Design

### Vocabulary (`engine/library/`)

- `concepts.ts`, hand-written data: `CONCEPTS: Concept[]` with
  `{ id, re, objects }`, ordered specific before generic (`robot vacuum`
  before `robot`).
  - Every pattern is word-bounded and uses unambiguous or multi-word forms.
  - Banned as bare triggers: `watch` (verb), `train` (AI training), `model`,
    `apple`, `windows`, `charge`, `fire`, `drive`, `plant`, `tablet`,
    `python`, `spring`, `crash`.
  - Each concept lists 2-6 objects that depict it. Where Tabler has a filled
    version, at least one of them has it.
- `objects.ts`, generated by `scripts/make-objects.ts`: `OBJECTS` (outline
  paths) and `SOLIDS` (filled paths, only where Tabler has one).
- `match.ts`: `matchConcepts(text)` and `pickObject(...)`.
- Domains to cover:
  - AI and computing; devices
  - networking and internet; data and cloud; software and development
  - security and privacy; money and markets
  - energy and power; vehicles and transport; space
  - home and appliances; health and medicine; biology
  - climate, environment and weather; science and lab
  - law and government; work and jobs
  - social, media and communication; shopping and delivery
  - food and drink; time; maps and places; education
  - games and entertainment; music, audio, photo and video
  - buildings and industry; tools and hardware

### Planner (`engine/plan.ts`, non-legacy plans only)

`Beat.objects = { main, items, sides }`:

- **`main`:** the first unused object among the concepts the beat's own words
  match.
  - Matched concepts are scanned in table order.
  - Within a concept, variants are tried in seeded order.
  - `null` when nothing matches or every matching object is already used.
- **`items`:** for gates, options and bars, one object per item, distinct,
  only when every item matches; otherwise `null`. A half-filled row looks
  broken.
- **`sides`:** for versus, both sides' objects, only when both sides match;
  otherwise `null`.
- **`icon`:** becomes `objects.main ?? pickIcon(blob)`, so every style's icon
  beat shows the real subject. Legacy plans keep `pickIcon(blob)` and get
  empty objects.

### Motion (`engine/library/motion.ts`)

- **Entrances:** `draw pop drop slide spin flip wipe flicker stamp rise`.
- **Idles:** `none bob sway pulse wiggle drift`.
- Each is a pure function of `(frame, at, dur, salt)` giving a pose:
  `opacity, x, y, scale, rot, draw, clip`.
- An entrance is fully arrived at `at + dur` and stays exact after that.
- `flicker` holds the round-2 limit: at most 3 flashes per second.

### Ornament geometry (`engine/library/ornaments.ts`)

- Pure, seeded path builders in a local box:
  - arrows (straight, curve, loop, zigzag, hook)
  - rings (clean or hand: wobble, overshoot, double loop)
  - underlines (straight, wave, double, scribble, swoosh)
  - accents (sparkle, star, burst, plus, dash cluster)
  - frames (corners, square brackets, braces)
- `wobblePath` for hand-drawn styles.
- Styles stroke and fill them in their own way.

### Style art (`styles/<id>/art.tsx`)

The style contract gets an optional `art: StyleArt<L>`:

- `treatments`: names.
- `ornaments`: a variant count per role.
- `Object`: draws one object in a size×size box, given treatment variant,
  `at` and salt. Its entrance and idle are picked from the style's allowed
  lists.
- `Ornament`: draws one role variant in a w×h box.
- `enterDur`: frames an object's entrance takes.

Scenes use `art` for their slots. The gallery uses it for review.

### Placement

A style draws an object only in space its layout computed as free: a band
under the words (as Studio's hero), a row gutter, a versus panel, a corner.
When there's no room, no object.

Ornaments sit outside text boxes:

- underline: below the last line, inside the gap
- ring: outside the token's or object's box with padding
- pointer: crosses no text box
- accent: next to a block corner
- frame: around a block, outside it

### Per-style art direction

Each style's row in the plan names its three treatments, ornament look,
allowed entrances and idles, and which slots it fills, all within the
style's existing world (round-1 and round-2 tables).

## Review and rollout

1. Engine first; then Paper and Sketch (the two the user named).
2. Gallery sheets plus samples go to the user before the other 14 styles.
3. Then the other styles in batches, each batch watched before its push.
4. Instrument is last, because it carries the legacy baseline.

## Risks

- **Silly matches.** Mitigated by:
  - specific-first ordering and banned bare words
  - a review of every past ledger headline through the matcher
  - pinned positive and negative checks
- **Busy frames.** Mitigated by the free-room rule, a single accent per scene,
  and the samples review.
- **Render cost** (Neon glow, Studio extrusion, Glass blur). Mitigated by a
  per-style speed check.
