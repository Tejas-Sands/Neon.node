# Motion graphics only, in six styles: design

Date: 2026-12-10. Status: awaiting user approval. Nothing is built yet.
Reviewed once by a fresh builder; its three questions are answered in the text.

## Intent

The first live post in the Quorath-inspired motion-graphics style (pack
`motion-explainer`, 2026-12-08) convinced the user that this is the quality
the channel needs. In their words: "it is high time to properly switch to only
these type of high quality animation instead of the ones we are using", with
"atleast 5 new animation styles closer to this while keeping the quorth one
too". The reason is to be taken seriously and to have a real shot at spreading.
They added: "keep in mind the font is also good and goes with each style".

So every auto-posted video becomes pure motion graphics, in one of six styles
that are different worlds, not recolours. Stock footage under text goes away.

## Goals

1. Every auto-channel render uses the motion engine, whatever its content
   format. No stock video, no legacy look.
2. Six styles: **Instrument** (the existing Quorath-inspired one, visually
   unchanged), **Blueprint**, **Paper**, **Poster**, **Terminal**, **Glass**.
   Each owns its layouts, motion language, background, frame, cuts, captions,
   sound accents and fonts.
3. Inside a style, the seed still varies palette, font pairing and several
   signature details, so two videos in the same style do not match.
4. Fonts are curated per style as pairings. The five new styles fit text from
   measured letter widths, never estimates. Instrument keeps its own fitter
   and fonts so that it does not change.
5. The style is chosen by the backend, follows the topic, never repeats twice
   in a row, and is recorded on every post so the feedback loop can learn.
6. One switch restores today's behavior exactly.

## Non-goals

- No change to scripts, prompts, content gates, topic selection, voice,
  caption text, or anything in the frozen posting path (CLAUDE.md Rule 1).
- Manual/API renders keep the legacy renderer unless they ask for a style.
- The legacy renderer (`Main.tsx` and friends) is not deleted. It still serves
  manual renders and the switch back.
- No new npm dependencies. `npm ci` runs on every production render.
- Portrait 9:16 only. The auto channel posts nothing else.
- The Scenery branch is untouched.

## Anti-goals (a failure even if it works)

- Six paint jobs on one set of layouts.
- A style that is harder to read than Instrument. Readability is a floor.
- Any on-screen word the script did not supply (fabrication guard).
- A word split across lines (Pain Point 6).
- A black, blank or half-arrived frame 0 (it is the reel cover, §4.19).
- A second follow ask (follow-ask-once).
- A quiz answer shown or hinted before the reveal; a ranking leader named
  before the last 45 frames of the chart.
- Renders slow enough to threaten a posting slot.
- More than three full-frame flashes per second.

## Constraints

- **Determinism.** Everything is a pure function of (frame, props, seed).
  `makeRng(seed)` only; never `Math.random()` or `Date.now()`. No CSS
  animations or transitions. Each style has its own RNG stream constant and a
  fixed, append-only list of draws.
- **RNG streams.** In use on the render side: `0x9e3779b9 0x51ed270b
  0x7f4a7c15 0x6d1b9f37 0x3d9f2b6e 0x44c1e6a9 0x27d4eb2f 0x1b873593
  0x9e3779b1 0x5ce7e12b`. New: blueprint `0x2c1b3c6d`, paper `0x297a2d39`,
  poster `0x165667b1`, terminal `0x85ebca77`, glass `0xc2b2ae3d`. Python style
  pick: `video_seed ^ 0x6A09E667` (in use there: `0x1F83D9AB 0x3C6EF372
  0x5F0C4A21`).
- **Styling lives in React** (Rule 2). Python gets selection plumbing only: a
  pure module plus a few lines in `main.py`. No prompt changes.
- **CI has no assets.** Fonts load lazily from Google at render time through
  `@remotion/google-fonts` 4.0.482, only the families the chosen look needs.
- **Git.** `git pull --rebase` before every push; never force-push `main`.
- `AI_CONTEXT.md` is gitignored: record this work there as §4.27, locally.

## Approaches

| Approach | What it is | Trade-off |
| --- | --- | --- |
| A. Recolour | Keep today's 12 scene layouts; swap colours, fonts, backgrounds | Fast. Every style lays out and moves like Instrument, so it is one style six times. Rejected: defeats the request. |
| B. Six films | Copy `explainer/` five times and restyle each | Full freedom. Timeline, sound, captions, text fitting and every guard exist six times; a fix never propagates. Rejected. |
| **C. One engine, six style kits** | A shared spine plus one folder per style implementing one contract | Styles differ fully; each guard is written once. More up-front structure. **Chosen** (the user handed over the how; this is my call). |

## Architecture

```
src/remotion/motion/
  engine/
    MotionVideo.tsx   props -> plan -> style.Stage; voice, music, SFX; overlay chips
    plan.ts           script scenes -> beats (pure, pack-aware)
    timeline.ts       starts, active scene, boundaries, hit envelopes
    text.ts           whole-word line fitting from measured widths
    fontMetrics.ts    GENERATED per-font letter-width tables
    fonts.ts          lazy font registry: key -> loader + metrics
    captions.ts       phrase building (24-char budget) and active word; no styling
    sfx.tsx           cue placement, outside any layer that duplicates children
    safe.ts           safe-area constants
    types.ts          the style contract
  styles/
    instrument/       today's explainer/ code, moved; look stream unchanged
    blueprint/  paper/  poster/  terminal/  glass/
        look.ts  stage.tsx  scenes.tsx  kit.tsx  captions.tsx
  index.ts            registry: style id -> MotionStyle
```

`src/remotion/explainer/` is removed once `styles/instrument/` renders
pixel-identical stills for the existing fixture. That comparison is a one-time
gate for the move, not a standing test. After it, two things keep Instrument
stable: it keeps its private estimate-based fitter and font table (its `kit`
does not use `engine/text.ts`), and the planner has a legacy mode (below).

### The style contract

```ts
interface MotionStyle<L> {
  id: StyleId;
  deriveLook(seed: number): L;            // own stream, fixed append-only draws
  fontsOf(look: L): FontKey[];            // the engine loads exactly these
  accentOf(look: L): string;              // colour for the overlay chips
  chipTone(look: L): "dark" | "light";    // plate tone for the overlay chips
  kindSalt(look: L): number;              // planner tie-breaks
  Stage: React.FC<StageProps<L>>;         // background, frame, scene track, cuts, texture
  scenes: Record<BeatKind, React.FC<SceneCtx<L>>>;   // every beat, compile-checked
  Captions: React.FC<CaptionProps<L>>;
  sfx: Partial<Record<SfxCue, { file: string; volume: number }>>;
}
```

The engine offers a default `<SceneTrack>` (one `Sequence` per scene, scene 0
entering at a negative offset). A style's `Stage` may use it or supply its own
track. Blueprint does: its scenes sit on one sheet and the camera travels.

### Beats

Fifteen kinds. Twelve exist today; three are new because quiz, rankings and
excerpt scenes have never rendered in the motion engine.

`hook ticker dial versus gates options bars icon card excerpt slam stamp reveal
payoff logo`

The planner is shared and pure, with two rule sets. Props that carry
`theme.motionStyle` use the rules below. Props without it (the switch is off,
or an old `motion-explainer` props file) use **legacy mode**: today's
`planBeats` rules exactly, with no `excerpt`, no `options`/`reveal`, no
`alert`. That is what makes "switch off = today's render" literally true.

First match wins:

1. `type: outro` -> `logo`.
2. Scene 0 -> `hook`. Carries `alert` when `newsAlert` is true and `via` when
   `sourceDomain` is set.
3. Pack `quiz-reveal`: `list` -> `options` (lettered, neutral, no marks of any
   kind); `countdown` -> `dial`; the last `metric`/`split` -> `reveal`, which
   carries the answer letter taken from the options scene's `correctIndex`.
4. Pack `data-rankings`: `bar-chart` -> `bars` with `withhold`: the leader's
   label reads `???` until `max(30, duration - 45)` frames, label only, bar
   sizes untouched (the rule `Main.tsx` uses today). The last
   `metric`/`split` -> `reveal`.
5. Pack `people-types` (always five scenes): scene 1 -> `card` tone accent,
   scene 2 -> `card` tone alert, scene 3 -> `slam`, `cta` -> `stamp`.
6. Every pack, in today's order: list with 2+ items -> `gates`; chart with 2+
   points -> `bars`; comparison with a label -> `versus`; countdown with both
   ends -> `dial`; rating -> `ticker`; a body scene with `sourceDomain` ->
   `excerpt`; text that leads with a number -> `ticker`; `cta` with text ->
   `stamp`; last scene -> `payoff`; otherwise `icon`/`card`/`slam` in a seeded
   order that never repeats the previous beat.

Rule 6 keeps today's order. `excerpt` is the only place quotation marks may
appear, and only with its "via domain" attribution. `main.py` already tags
one body scene with `sourceDomain` when its text is a validated literal
excerpt; that is the scene this beat is for.

### Grounding

Every word on screen comes from the scene's own fields. Chrome text is limited
to the channel name, the scene index, and a fixed list of structural words per
style (for example `FIG.`, `SHEET`, `STEP`, `FILE`, `No.`). Each style exports
that list as one constant. Chrome never states anything about the story:
no `ACCESS GRANTED`, no `BREAKING` unless `newsAlert` is set by the backend,
no `BEFORE/AFTER` when the script gave no labels.

Numerals are held to the same rule, strictly. The only numbers chrome may show
are ones the video itself defines: scene index and total, elapsed time, and
progress. Every other number on screen comes from a scene field. So a
dimension line, ruler, gauge or readout carries a figure only when the script
supplied that figure; otherwise it is drawn without numerals. Handwritten
notes take their text from the scene's `subtitle`, `secondaryText` or `title`,
and are omitted when none is free. No seed, hash or invented measurement is
ever displayed.

### Text and fonts

- For the five new styles, `scripts/measure-fonts.py` (dev-time, fonttools)
  reads each font file at the exact weight used, writes per-letter advance widths to
  `engine/fontMetrics.ts`, and that file is committed. Variable fonts are
  instantiated at the weight before measuring.
- `engine/text.ts` packs whole words into explicit lines and shrinks until the
  longest word and every line fit, using summed letter widths plus tracking
  plus a 3% margin. Each line renders as one `nowrap` block. Mixed case is
  supported, which Paper and Glass need.
- Each style draws one **pairing** (display + label, plus body where the
  style has one), never independent faces, so combinations always match.
  Instrument keeps its two independent draws so its output does not change.

### Safe areas (engine constants)

Content column: top 15% to bottom 33%, 90px side padding. Captions: one line
in the band at bottom 25%. Nothing essential in the top 13%, the bottom 20%
or the right 120px, where Instagram draws its own interface.

### Cover, cuts, sound

- Scene 0 enters at a negative offset so the hook has landed on frame 0. No
  cut treatment plays on the first boundary. Holds for every style.
- Each style has one transition family (table below). Full-frame flashes stay
  under three per second.
- The engine places sound cues (hook impact, riser, cut, number lock, stamp,
  logo sting) outside any layer that duplicates its children. A style maps
  cues to files and volumes. The six committed `public/sfx/*.wav` are reused;
  new ones may be synthesized with `scripts/generate_sfx.py`.

### Performance rules

No per-frame full-frame SVG filters (turbulence, displacement). Noise is a
static tile that only moves. Particles draw on canvas. At most two
`backdrop-filter` elements on screen at once. Full-frame blur above 12px only
inside transitions of 12 frames or fewer. Budget: a full render of any style
takes no more than 1.5x Instrument's time on the same machine.

## The six styles

Each style commits to one motion language: one main easing, one base timing
unit, one transition family, one stagger. Frames are at 30fps.

| | Instrument | Blueprint | Paper | Poster | Terminal | Glass |
| --- | --- | --- | --- | --- | --- | --- |
| Mood | urgent, technical, electric | precise, curious, engineered | warm, smart, tactile | bold, loud, confident | raw, insider, mechanical | calm, premium, clear |
| World | dark instrument panel | drafting sheet | printed paper, cut and inked | flat colour fields | CRT console | drifting colour behind frosted panels |
| Ground | near-black | blueprint blue or graphite | light paper stock | 2-3 flat colours per video | black, phosphor ink | deep or soft gradient |
| Main easing | `0.16,1,0.3,1` + overshoot | `0.22,1,0.36,1`, no overshoot | `0.4,0,0.2,1`, stepped on twos | `0.16,1,0.3,1`, hard | none: stepped typing | `0.22,1,0.36,1`, overshoot under 2% |
| Base unit | 10f | 12f | 15f | 8f | 6f | 14f |
| Stagger | 3f | 2f | 4f | 2f | line by line, 2-3f | 3f |
| Transitions | glitch, flash, punch, bars | camera travel across the sheet | page slide, tear, fold | colour-block wipes | clear, scroll, sync roll | depth push, blur dissolve |
| Signature | RGB-split slam, particle hero | everything draws itself; dimension lines measure things | highlighter swipes, torn clippings, ink stamps | type as the image, giant cropped numerals | the machine prints everything | floating panels, light sweep, soft depth |
| Texture | scanlines, grain | grid, registration marks | paper grain, halftone | none or faint print grain | scanlines, glow, bezel | none |
| Captions | plate, bare or underline | mono annotation, pencil underline | label strip, marker highlight | solid block, active word inverted | status line, inverse video | frosted pill, accent word |

### Instrument (existing)

Unchanged look and stream (`seed ^ 0x1b873593`, 15 draws). It gains the three
new beats and the withheld-leader bars so quiz and rankings can land on it.

### Blueprint

A drafting sheet with a major/minor grid, registration marks and a title block
(channel name, sheet n of N). Strokes draw on with `pathLength`. Dimension
lines extend, and where the script supplies a number (ticker, bars, dial) that
number ticks up on the line; everywhere else the arrows are drawn unnumbered. All scenes sit on one large sheet and
the camera pans and zooms between regions in 16-20 frames with ease-in-out,
grid layers moving at slightly different rates.

Beats: hook in a construction box with unnumbered dimension arrows; ticker as
a dimension line growing to the scene's value; dial as a protractor arc;
versus as two elevations either side of a centre line; gates and options as
numbered or lettered callout bubbles on leader lines; bars against an
unnumbered tick ruler with each bar's own value; icon as an
exploded wireframe of the existing line icons; card and excerpt as a circled
"detail" callout; slam in stencil caps over a rule; stamp inside a revision
stamp frame; reveal and payoff as the drawing completing; logo as the title
block growing into the channel name.

Fonts (display + label): Barlow Condensed 700 + IBM Plex Mono 500; Saira
Condensed 700 + Red Hat Mono 500; Big Shoulders Display 800 + Martian Mono
500; Oswald 600 + Share Tech Mono 400; Chakra Petch 700 + JetBrains Mono 500;
Teko 600 + IBM Plex Mono 500. On some seeds the scene's secondary line is set
as a margin note in Architects Daughter 400.

Seeded: palette (6: cyan on navy, white on blueprint blue, amber on graphite,
mint on slate, and two more in family), pairing, sheet layout path (column,
zigzag, spiral), grid density, title-block position, hand note on/off, type
scale, planner salt.

### Paper

Light paper stock with print ink and cut paper. Elements move "on twos": their
positions update every second frame with a small per-step rotation jitter, so
it feels handled, not tweened. A marker swipes a highlight across numbers and
key words with multiply blending. Cards are torn clippings with soft shadows.

Beats: hook set like a front page (rule, headline, deck) under a nameplate
with the channel name; ticker as a large serif numeral rolling like an
odometer with a drawn ring; dial as an inked pie; versus as two clippings side
by side, the second highlighted; gates as a ruled notepad with drawn ticks;
options as the same notepad with letters and no ticks; bars inked with hatch
fill; icon as a halftone stamp; card as a typed index card; excerpt as a pull
quote with attribution; slam in large italic between rules, without quote
marks; stamp as a rubber stamp with uneven ink; reveal circled by the marker;
payoff underlined by a scribble; logo as the nameplate.

Fonts (display + body + label): Fraunces 900 + Newsreader 500 + Special
Elite; Playfair Display 800 + Source Serif 4 500 + Courier Prime 700; DM Serif
Display 400 + IBM Plex Serif 500 + IBM Plex Mono 500; Instrument Serif 400 +
Newsreader 500 + Space Mono 400; Bodoni Moda 800 + Libre Caslon Text 400 +
Courier Prime 700; Gloock 400 + Source Serif 4 500 + Special Elite; Young
Serif 400 + Bitter 500 + IBM Plex Mono 500. On some seeds the scene's
secondary line is set as a margin note in Caveat 700. Headlines are sentence
case.

Seeded: palette (6 paper + two-ink sets: cream/black/vermilion, newsprint/
navy/mustard, salmon/ink/teal, kraft/black/white, mint/forest/coral,
white/cobalt/red), pairing, transition subset, highlighter shape, jitter
amount, halftone placement, margin note on/off, type scale, planner salt.

### Poster

Flat colour, no glow, no gradients. Each scene permutes the video's two or
three colours, so the cut itself is a colour change carried by a full-frame
block wipe. Text enters by mask from behind a block edge, never by fading.
Headlines are stacked blocks with every line fitted to the column width.
One oversized, cropped numeral or icon sits behind the readable text.

Beats: hook as a justified block headline with one word on an accent block;
ticker as a split-flap numeral filling most of the frame; dial as huge
numerals with a colour inversion per count; versus as the frame split into two
colour halves; gates and options as full-width rows stacking like a tracklist
(options carry letters and no marks); bars as thick flat bars from the left
edge with values inside; icon as a large filled silhouette, cropped; card and
excerpt as a tilted label; slam one word per line; stamp as a circular badge;
reveal and payoff on a colour inversion; logo as the channel name in block
type.

Fonts (display + label): Archivo Black 400 + Archivo 600; Anton 400 + Inter
Tight 600; Bebas Neue 400 + Space Grotesk 600; Big Shoulders Display 900 +
Inter Tight 600; League Gothic 400 + Hanken Grotesk 600; Syne 800 + Syne 600;
Unbounded 900 + Space Grotesk 600; Dela Gothic One 400 + Epilogue 600.

Seeded: palette (8 two- or three-colour sets), pairing, wipe directions,
alignment (left or centre), background numeral on/off, tilt of labels, type
scale, planner salt.

### Terminal

A CRT console: phosphor ink on black, scanlines, glow from text shadow, and a
visible dark-grey bezel with rounded inner corners. The bezel is never pure
black: `check-cover-frame.sh` fails a frame whose corners fall below 3/255
luma. Nothing eases. Text types at a constant rate with a
blinking cursor, and blocks print line by line. Each scene opens with a prompt
line made only of chrome (for example `> scene 02`), then the scene's own text
prints as output.

Beats: hook printed in large pixel type under a header with the channel name
and the scene counter; ticker counting up beside a progress bar; dial as a large
count with a spinner; versus as two prompts `A>` and `B>`; gates as `[ ]`
turning to `[x]`; options as `A)` to `D)`, unmarked; bars as block-character
bars; icon as the line icons drawn on a pixel grid; card and excerpt in a
box-drawing frame; slam with an inverse-video highlight; stamp as an inverse
block; reveal and payoff in a result panel; logo as a large banner of the
channel name.

Fonts (display + body): VT323 400 alone; Pixelify Sans 700 + IBM Plex Mono
500; Silkscreen 700 + Space Mono 400; JetBrains Mono 800 + JetBrains Mono 500;
IBM Plex Mono 700 + IBM Plex Mono 500; Jersey 10 400 + Fira Code 500; Doto 900
+ DM Mono 500.

Seeded: palette (6: green, amber, white on blue, cyan/magenta, red, ice),
pairing, typing rate, cursor shape, prompt glyph, transition subset, scanline
strength, type scale, planner salt.

### Glass

Three or four soft colour fields drift slowly behind frosted panels. Panels
enter by rising 24px, scaling from 0.96 and sharpening from a 12px blur. A
single light sweep crosses a panel as it lands. Layers shift slightly with a
slow camera drift for depth. Cuts are never hard.

Beats: hook on a large slab with the light sweep; ticker counting smoothly
inside a ring gauge; dial as a ring; versus as two panels, the second lifting
forward while the first recedes; gates as pills that fill as they land;
options as unfilled lettered pills; bars as rounded bars with value pills;
icon inside a glass orb; card and excerpt as panels; slam with a gradient fill
on the key word; stamp as a pill with a pulse ring; reveal and payoff with a
soft bloom; logo as an orb resolving into the channel name.

Fonts (display + label): Plus Jakarta Sans 800 + 500; Manrope 800 + 500;
Outfit 700 + 400; Sora 700 + 400; Figtree 800 + 500; Urbanist 800 + 500; Onest
700 + 500; Geist 700 + Geist Mono 500. Headlines are sentence case.

Seeded: palette (8, five dark and three light), pairing, field layout, panel
corner radius, depth amount, transition subset, type scale, planner salt.

## Choosing the style (backend)

New pure module `motion_styles.py` (imports nothing from `main`):

- `STYLES`: the six ids.
- Pack eligibility: `people-types` may use only `paper`, `poster`, `glass`
  (its copy is warm and is told to avoid a tech HUD). Every other pack may use
  all six.
- Topic affinity: soft weights from the trusted topic title and growth
  pillar. Initial table: security and breaches favour `terminal` and
  `instrument`; space and science favour `blueprint` and `instrument`; money
  and business favour `paper` and `poster`; everyday consumer tech favours
  `glass`, `poster` and `paper`; AI, chips and developer topics lean
  `instrument`, `terminal`, `blueprint`. Weights sit between 1.0 and 1.8.
- Anti-repeat: the most recent posted style is removed when more than one is
  eligible; the one before it is halved.
- Learned weight: the existing feedback `styles` bucket, read with the same
  rules as every other learned choice: epsilon slice stays uniform, learned
  multipliers clamped to [0.5, 2.0], cold start is neutral, buckets below the
  minimum sample count count as 1.0. No guardrail changes.
- `MOTION_STYLE` env pins one style. `MOTION_STYLES` env restricts the
  eligible list; empty or invalid means all six.

`main.py`, in `_execute_render_unlocked` just after `apply_style_director`:

- If `MOTION_ONLY` is on (default) and the session is an auto channel, or the
  caller passed `theme_overrides.motionStyle`: resolve a style, set
  `theme.motionStyle`, and turn every stock-video fetch off for this render.
- Otherwise nothing is set and the render is today's, byte for byte. The
  `motion-explainer` pack without a `motionStyle` still renders Instrument.
- In the ledger metadata the render assembles, `style_pack` becomes
  `motion:<id>` for motion renders. This is the metadata dict built after the
  render, not a `record_post_to_ledger` call site. The existing `styles`
  bucket then learns per motion style with no change to scoring code.

`generate_now.py`, pack rotation only: under `MOTION_ONLY` the mix becomes
`motion-explainer` x10, `data-rankings`, `quiz-reveal`, `people-types`, and
brief-less degrades go to `motion-explainer`. The engine still renders any
pack, so a pinned pack, an experiment arm or a remake of an old winner keeps
working.

Render side: `ThemeSchema` gains `motionStyle: z.string().optional()`
(backend-set, like `formatPack`). `Main.tsx` branches to the motion engine
when it is present, or when the pack is `motion-explainer`. An unknown id
renders Instrument; a posting slot is never lost to a bad value.

`.github/workflows/generate_video.yml`, flags step only: export `MOTION_ONLY`,
`MOTION_STYLE`, `MOTION_STYLES`, and `MOTION_PACK`. The last one is missing
today, so setting that repo Variable currently does nothing in CI. The run
step and every posting step stay untouched. **This file is covered by Rule 1
in part, so this edit needs the user's explicit yes.**

- With the yes: four `echo "X=${{ vars.X || '<default>' }}" >> "$GITHUB_ENV"`
  lines join the existing block. Repo Variables then switch the feature with
  no deploy.
- Without it: the workflow is not touched. The flags still exist as code
  defaults and work locally, but in CI the only way to switch back or drop a
  style is a pushed one-line change to the default. The code default stays ON
  either way; the rollout order does not change.

## Checks

- `npx tsc --noEmit` and `node scripts/check-text-safety.mjs`.
- `scripts/check-cover-frame.sh` run for every style, six seeds, each fixture.
- New `scripts/check-motion-styles.mjs`: ink on ground contrast at least 7:1,
  accent on ground at least 4.5:1 where it carries text and 3:1 for large
  display; unique RNG stream constants; a metrics table for every font in
  every pairing.
- Font proof sheet: one still per font showing its widest test strings inside
  the fitted box.
- Fixtures in `tests/fixtures/`: news (existing), legacy shape with outro,
  quiz, rankings, people. Each mirrors what `apply_pack_postprocess` emits.
- Contact sheets: stills at each beat's midpoint for every fixture, style and
  two seeds, tiled for review. Every style is looked at, not assumed.
- Instrument regression: stills before and after the move must match (same
  fixture, six seeds, eight frames each), in legacy plan mode.
- `test_motion_styles.py`: eligibility, anti-repeat, clamps and epsilon floor,
  seed determinism, switch off returns nothing, unknown id, pins.
- All existing Python suites still pass.
- Render time per style measured against the 1.5x budget.

## Rollout

1. Build and verify locally. Nothing is pushed.
2. Render one sample video per style into `out/motion-styles/` and show the
   user.
3. On the user's go: `git pull --rebase`, push. The code default is ON, as
   this user prefers; the next scheduled run posts in a motion style.
4. Switch back: repo Variable `MOTION_ONLY=false`. Drop one style:
   `MOTION_STYLES` without it.

## Calls made on the user's behalf

- News slots all move to the motion script shape (24-36 seconds, 5-6 scenes,
  ends on the payoff with the follow chip, no outro card). The 40-55 second
  shape leaves the rotation.
- People-types episodes use only Paper, Poster and Glass.
- Python picks the style. This adds selection plumbing to `main.py`, which is
  not styling but does touch the file Rule 2 guards.
- Instrument keeps its current text fitter and fonts, so it stays exactly as
  it is; only the five new styles use measured widths.
- Chrome shows no invented numbers or notes (see Grounding). Blueprint's
  dimension lines are numbered only where the script gives a number.
- No new npm packages; effects are built from what is installed.

## Left to the builder

Exact palette values (within the contrast rules), exact draw lists per style,
the affinity table's keywords, whether new SFX are worth synthesizing, whether
scene image fetching can be skipped safely for motion renders (`imageUrl` is
a required field), and an optional Studio composition for previewing beats.
A font that fails its proof sheet is dropped from its pool.

## Risks

- Six styles is a lot of surface. Quality is protected by the contact-sheet
  review of every style and the user's sign-off on samples before any push.
- Paper and three Glass palettes are light. Overlay chips take a tone per
  style, and the bottom and right safe areas stay clear.
- A Google Fonts outage fails a render. That risk exists today.
- One motion post so far (11 views; that week ranged 5 to 154). Nothing can be
  concluded about reach either way. The per-style ledger label exists so that
  it can be, later.
