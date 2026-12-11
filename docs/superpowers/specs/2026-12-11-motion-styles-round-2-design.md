# Motion styles, round 2: design

Date: 2026-12-11. Status: approved by the user ("ALL OF THEM"), who asked to
skip the questions ("just dive in"). Every call below that the user did not
make is marked as mine.

Builds on `2026-12-10-motion-styles-design.md` (round 1). Everything there
still holds unless this document says otherwise: the engine/style split, the
style contract, the 15 beat kinds, grounding, measured text fitting, safe
areas, the cover rule, the performance rules, and the backend picker.

## Intent

Round 1's six styles went live on 2026-12-11 and the user's verdict was
"awesome". They then asked for much more: more styles at this level, "crazy
new components", "even crazier experimentation", and research first. They saw
a researched shortlist (artifact "Motion styles round two",
https://claude.ai/artifact/LcrYau4oRNiRLzXjPb2W51) and chose every item on it.
The reason has not changed: videos that get taken seriously and can spread.

## Goals

1. Ten new styles, each a whole world (layouts, motion language, transitions,
   captions, fonts, sound), not a recolour: **neon, sketch, transit,
   isometric, dither** (batch 1), then **brutal, comic, riso, chrome, studio**
   (batch 2).
2. Seven new shared effects, built once in the engine and drawn in each
   style's colours and fonts: particle morph, zoom-through cut, icon morph,
   recap grid, voice-reactive level, breathing type, window reveal.
3. The four tricks that each live in one style today (split-flap digits from
   Poster, odometer from Paper, letter scramble and particle object from
   Instrument) become shared effects too.
4. Three experiments, each kept only if it passes a measured speed gate: real
   3D (`@remotion/three`), shader backgrounds (plain WebGL), motion blur
   (`@remotion/motion-blur`).
5. Polish: a per-style follow/series chip and a per-style sound kit.

## Non-goals

- No change to scripts, prompts, gates, topic selection, voice or caption
  text. No change to anything in the frozen posting path (CLAUDE.md Rule 1).
- No maps, timelines or other components that need script fields which don't
  exist yet.
- The six live styles keep their current output until the retrofit task
  (Phase E), which needs fresh samples and the user's OK, like any new style.

## Anti-goals

Every round-1 anti-goal (spec §Anti-goals) applies to every new style and
effect. In particular: no on-screen word the script did not supply, no split
words, no blank or half-arrived frame 0, no second follow ask, no quiz answer
before the reveal, no ranking leader before its frame, and no more than three
full-frame flashes per second (this matters for Neon flicker, Chrome glints
and Comic impact frames). Also:

- A style that is a near-copy of a live one. Each new style's table row below
  says how it stays distinct.
- Comic speech balloons or sound words ("BOOM", "ZAP"): they put words in
  someone's mouth. Narration boxes only.
- Imitating a real transit authority's map, signage or typeface, a real
  game's look, or a real brand.

## Constraints

- **Determinism**: as round 1. Effects take a seed or derive from
  `hash(frame, i)`. A WebGL program's only time input is the frame number.
- **RNG streams**: new style streams, distinct from every stream listed in
  the round-1 spec: neon `0x428a2f98`, sketch `0x71374491`, transit
  `0xb5c0fbcf`, isometric `0xe9b5dba5`, dither `0x3956c25b`, brutal
  `0x59f111f1`, comic `0x923f82a4`, riso `0xab1c5ed5`, chrome `0xd807aa98`,
  studio `0x12835b01`. Effects get no look stream; the calling style passes
  the parameters.
- **Dependencies**: round 1's "no new npm packages" is lifted for round 2,
  for official `@remotion/*` packages pinned to `4.0.482` and for whatever
  they need as peers (`three`, `@react-three/fiber`). Each package is added
  only by the task that needs it, and an experiment's packages only if that
  experiment passes its speed gate.
- **Speed**: a full render of any style stays within 1.5x Instrument's time
  on the same machine. Experiments are measured at `--concurrency=4` (a CI
  runner has 4 cores).
- **Registration**: a new style is added in 8 places. `engine/types.ts`
  `STYLE_IDS`, `engine/rng.ts` `STREAM`, `motion/index.ts`, `engine/faces.ts`
  plus `fonts.ts` plus regenerated `fontMetrics.ts`, `dev/entry-<id>.tsx`,
  `scripts/motion-samples.py` `SAMPLES`, and in `motion_styles.py`
  `STYLES`/`PACK_STYLES`/`_AFFINITY`. The backend is updated only when the
  user approves the batch's samples. That is the moment a style starts
  posting.
- **Backend seed contract**: `motion_styles.STYLES` is append-only (draws
  iterate it).
- **Git**: branch `motion-styles-2`, one commit per finished piece, `git pull
  --rebase` before any push, and a push only after the user watches the
  batch.

## Approaches

| Approach | Trade-off |
| --- | --- |
| A. Effects inside each style | Every effect gets built 16 times; a fix never propagates. Rejected. |
| **B. Effects in `engine/fx/`, styles opt in** | Each effect is written once, takes the style's colours, faces and timing as props, and each style decides which effects it uses and where. **Chosen (my call).** |
| C. Effects as new beat kinds | Every style would have to draw them, and the planner and the grounding rules change. Rejected: effects are ways of drawing existing content, not new content. |

Existing one-style tricks are **ported** to `engine/fx/`, not moved. The live
styles keep their own copies, so their output cannot change (my call;
Instrument's pixel baseline stays valid).

## Architecture additions

```
src/remotion/motion/
  engine/
    fx/
      ParticleMorph.tsx  text A -> particles -> text B (canvas)
      ZoomThrough.tsx    transition Wrap: dive through a glyph's counter
      counter.ts         find a glyph's enclosed counter (canvas pixels)
      IconMorph.tsx      icon A -> icon B by resampled polylines
      RecapGrid.tsx      Stage helper: frozen mini scenes in a grid
      voice.tsx          VoiceProvider + useVoiceLevel(): 0..1 per frame
      Breathe.tsx        word swell via text-stroke (no layout change)
      WindowReveal.tsx   transition Wrap: next scene inside headline letters
      SplitFlap.tsx  Odometer.tsx  Scramble.tsx  ParticleObject.tsx  (ports)
      index.ts
    types.ts             + optional MotionStyle.Chip
  styles/<10 new ids>/   look.ts stage.tsx scenes.tsx kit.tsx captions.tsx index.ts
```

### Effect contracts

- **ParticleMorph** `{ from: string; to: string; face: FaceKey; size: number;
  colors: [string, string]; start: number; dur: number; seed: number;
  density?: number }`. It samples both strings from an offscreen canvas after
  the face is loaded, then maps particle i to target i mod n. Holds `from`
  before `start` and `to` after `start + dur`, so both ends are crisp text
  shapes. Prints only the strings it is given.
- **ZoomThrough**: a `SceneTrack` `Wrap` plus `findCounter(text, face)`. It
  returns the first glyph with an enclosed counter (`0 O o D P Q R A B a b d
  e g o p q 4 6 8 9`) and that counter's centre. With no counter glyph, it
  returns `null` and the cut falls back to the style's normal transition.
- **IconMorph** `{ from: string; to: string; color; strokeWidth; start; dur
  }`. Icon names come from `engine/icons.ts`. Both icons are resampled to 160
  points along their joined subpaths (`@remotion/paths`), then interpolated
  point by point.
- **RecapGrid** `{ beats; starts; renderScene; at: number; dur: number;
  layout: "bento" | "strip" }`. Each tile is `renderScene(i)` inside `<Freeze
  frame={settled}>`, scaled down. Scene 0 is the last tile to land, so the
  loop back to the opening is seamless.
- **Voice level** `useVoiceLevel(): number` in [0, 1], smoothed over 3
  frames. It comes from `@remotion/media-utils` `useAudioData` +
  `visualizeAudio` on `voiceoverSrc`. With no audio it is 0 and never blocks
  a render.
- **Breathe** `{ amount: number }` (0..1). It applies `-webkit-text-stroke:
  amount * 0.03em currentColor` with `paint-order: stroke fill`. Advance
  widths don't change, so the fitter is unaffected.
- **WindowReveal**: a `Wrap` that clips the incoming scene with an inline SVG
  `clipPath` of the outgoing headline (same face, same fitted lines), then
  scales the clip until it covers the frame.

## The ten styles

Columns as in round 1. Frames at 30fps. "fx" lists the shared effects the
style uses (the builder may add more where they fit the language).

| | Neon | Sketch | Transit | Isometric | Dither |
| --- | --- | --- | --- | --- | --- |
| World | neon signs on a dark wall, wet-floor reflection | marker on notebook paper or whiteboard | a generic metro diagram: 45° lines, station dots | isometric tabletop; data as blocks | two inks; shading from ordered-dither dots |
| Ground | near-black wall (brick, concrete or tile by seed) | white or off-white stock, grid/ruled/dots by seed | light or night diagram ground | soft pastel or bold flat floor with iso grid | the paper ink (cream, white, pink, yellow) |
| Easing | ignition: 2-3 flickers in 6f then steady; arrivals `0.16,1,0.3,1` | drawn strokes `0.4,0,0.6,1`; all motion on twos | travel `0.65,0,0.35,1`; arrivals `0.22,1,0.36,1` | `0.34,1.56,0.64,1` (toy bounce, small) | stepped on twos, no easing |
| Base unit | 9f | 12f | 12f | 10f | 8f |
| Stagger | 3f per tube | 4f | 3f | 3f | 2f |
| Transitions | power down/up (≤3 flashes/s); zoom-through | camera slides to the next area of the page; eraser wipe | camera travels the line behind a train dot | camera pans across the iso world; blocks drop/rise | dither threshold dissolve |
| Signature | tubes draw on, glow, reflection | line boil (jitter re-seeded every 2f), circles/arrows/underlines, highlighter | lists as stations, versus as a fork, numbers on line badges | towers rise, tiles flip, extruded numerals | shaded primitives (sphere, cylinder, gradient) dithered at 1/4 res, crisp pixel type |
| Captions | dark plate with a tube outline; active word brighter | handwritten line, marker underline grows | route-colour pill | flat pill with iso shadow | ink bar, active word inverted |
| Fonts (candidates; proof sheet decides) | Tilt Neon, Comfortaa, Quicksand, Nunito | Permanent Marker, Kalam, Caveat Brush, Patrick Hand, Gochi Hand | Overpass, Atkinson Hyperlegible, Red Hat Display, Public Sans | Archivo Black, Lexend, Fredoka, Rubik | Silkscreen, Pixelify Sans, Tiny5, Press Start 2P (kicker only), Geist Mono |
| fx | particle morph, icon morph, voice level (buzz), zoom-through | breathe, icon morph (drawn), recap | recap (stations), odometer | particle morph, split-flap | scramble, window reveal |
| Distinct from | Instrument: physical signage, not a HUD; no scanlines | Paper: hand-drawn, not print | all | all | Terminal: never green-on-black, never typed lines |

| | Brutal | Comic | Riso | Chrome | Studio |
| --- | --- | --- | --- | --- | --- |
| World | bright cards, 6px outlines, hard offset shadows, bento grids | comic page: panels, gutters, Ben-Day dots, speed lines | 2-3 fluorescent inks overprinted on paper | liquid-metal type, star glints, dark studio | solid 3D on a studio floor |
| Ground | flat bright (cream, lilac, mint by seed) | white page | paper stock | dark radial studio | soft studio gradient |
| Easing | 4f slams, 3f press into shadow | `0.2,1.4,0.4,1` + 2f impact holds | `0.4,0,0.2,1` on twos | `0.16,1,0.3,1` | `0.22,1,0.36,1`, camera in-out |
| Base unit | 6f | 8f | 12f | 10f | 14f |
| Stagger | 2f | 3f | 4f | 3f | 4f |
| Transitions | next card slides over at a hard angle | next panel slams in | the second ink prints after the first | light sweep + chrome wipe | camera dolly / orbit |
| Signature | press-down on beats, stickers | speed lines on the key number, narration boxes | misregistration drift, multiply overprint, grain | light sweep, glints (≤3 flashes/s) | extruded numerals, objects tumble into place |
| Captions | outlined card | yellow narration box | ink strip | chrome bar | frosted plate |
| Fonts | Archivo Black, Space Grotesk, Rubik Mono One, Dela Gothic One | Bangers, Luckiest Guy, Comic Neue | Bowlby One, Rubik Mono One, Anybody, Space Grotesk | Syne, Unbounded, Michroma, Krona One | Unbounded, Outfit, Sora |
| fx | split-flap, recap | particle morph (burst), zoom-through | window reveal, odometer | particle morph, window reveal | particle object, voice level |
| Distinct from | Poster: cards and outlines, never full-bleed type | all | Paper: no clippings, tape or newspaper serif | Instrument: no HUD | all |
| Gated | — | — | — | full metal look needs 3D (Task 1); otherwise CSS gradient metal | real 3D if Task 1 passes; otherwise CSS-3D extrusion |

## Backend (per batch, on approval)

- Append the batch's ids to `STYLES` (append-only).
- `PACK_STYLES["people-types"]` grows to paper, poster, glass + neon, sketch,
  brutal, comic, riso (my call: warm, personal looks; the technical worlds
  stay out).
- Affinity (my call): security → dither 1.5; science → isometric 1.4, studio
  1.4; money → transit 1.3, brutal 1.4; consumer → neon 1.6, chrome 1.5;
  builders → isometric 1.4, dither 1.3. Nothing outside [1.0, 1.8].
- The rotation stays the round-1 picker: the last style is removed, the one
  before is halved, feedback guardrails are unchanged. With 11 or 16 styles,
  each one gets fewer posts, so the per-style ledger fills more slowly. The
  user accepted this trade-off when choosing all of them.

## Polish

- `MotionStyle.Chip?: React.FC<{ kind: "follow" | "series"; text: string;
  look: L; t: number; progress: number }>`. `Main.tsx` keeps the text, timing
  and the single-follow-ask logic, and calls the style's Chip only for the
  drawing. A style without one keeps today's pill.
- Sound kit: new synthesized cues in `scripts/generate_sfx.py`: `flap`,
  `click`, `buzz`, `scribble`, `chime`, `thud`. They are committed as
  `public/sfx/*.wav` like the existing six, and `SfxCue["file"]` grows to
  match.

## Rollout

1. Task 1 (speed gates) decides the experiments.
2. Effects, then batch 1. Render one sample per batch-1 style; the user
   watches. On their OK: backend registration for batch 1, `git pull
   --rebase`, push.
3. Batch 2 the same way.
4. Phase E: retrofit the six live styles with effects, then per-style chips,
   with samples and the user's OK before pushing.

## Risks

- Scale: ten styles at round-1 quality is several sessions of work. Each
  piece is committed when done, and `AI_CONTEXT.md` §4.28 plus this spec and
  the plan are the resume point.
- Handwriting and pixel faces have unusual widths. A face that fails its
  proof sheet is dropped.
- WebGL in CI must use software rendering (`--gl=swangle`). If that flag
  slows the CSS styles too, it is passed only for renders of styles that
  need it (Task 1 measures this).
- `@remotion/media-utils` decodes the whole voiceover in the browser (a few
  MB). Measured in Task 2.
