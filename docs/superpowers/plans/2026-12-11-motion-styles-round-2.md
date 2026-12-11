# Motion Styles Round 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ten new motion styles, eleven shared effects, three speed-gated experiments and per-style polish, shipped in two user-approved batches.

**Architecture:** Effects live once in `src/remotion/motion/engine/fx/` and take a style's colours, faces and timing as props. Each new style is a folder implementing the existing `MotionStyle` contract, and opts into effects where they fit its motion language. The backend picker learns a batch's ids only when the user approves that batch's samples.

**Tech Stack:** Remotion 4.0.482, React 19.2, TypeScript, `@remotion/google-fonts`, `@remotion/paths` (installed); added by their tasks: `@remotion/media-utils`, and, if their gates pass, `@remotion/three` + `three` + `@react-three/fiber`, `@remotion/motion-blur`. Python 3 for the picker.

**Spec:** `docs/superpowers/specs/2026-12-11-motion-styles-round-2-design.md` (art direction tables, effect contracts), on top of `docs/superpowers/specs/2026-12-10-motion-styles-design.md` (round 1: contract, grounding, safe areas, performance rules). Read both.

## Global Constraints

- Frozen posting path (CLAUDE.md Rule 1): never edit Meta Graph code, delivery dispatch, `worker.js`, `wrangler.jsonc`, or the workflow's run/posting steps. Before saving `main.py` or `generate_now.py`, `git diff` must show no hunk inside a function named in AI_CONTEXT §0.
- Determinism: pure functions of (frame, props, seed). `makeRng`/`hash` from `engine/rng.ts` only. Never `Math.random()`, `Date.now()`, `performance.now()`, CSS `animation`/`transition`, timers. A WebGL program's only time input is the frame.
- New style streams (append to `STREAM`): neon `0x428a2f98`, sketch `0x71374491`, transit `0xb5c0fbcf`, isometric `0xe9b5dba5`, dither `0x3956c25b`, brutal `0x59f111f1`, comic `0x923f82a4`, riso `0xab1c5ed5`, chrome `0xd807aa98`, studio `0x12835b01`. Look draws are a fixed list, consumed unconditionally, append-only forever.
- Text never splits a word: display lines come from `fitLines`/`fitOneLine` as `nowrap` blocks; no `break-word`/`break-all`, no per-letter spans in a wrapping container.
- Grounding: styles and effects print only `beat.content` (and the chrome allowed by round 1). Effects print only the strings they are passed. No invented words or numbers, including chrome on a transit line badge (scene index only), dimension text or sound words.
- Frame 0 is the cover: hook opaque and within 5% of its final transform at frame 0; no cut effect on the first boundary.
- Quiz options unmarked; ranking leader `???` until `withholdUntil`.
- No more than three full-frame flashes per second (Neon flicker, Chrome glints, Comic impacts, power cuts).
- Dependencies: only official `@remotion/*` at exactly `4.0.482` plus their declared peers; each added by the task that needs it.
- Speed: a full sample render of any style ≤ 1.5x Instrument's on the same machine at the same concurrency.
- Live styles (`instrument blueprint paper poster terminal glass`) are not edited before Phase E. The Instrument pixel baseline (`scripts/motion-baseline.sh compare`) must pass at the end of every phase.
- `motion_styles.STYLES` is append-only; a batch's ids are added only in its "register and push" task.
- Commit each task on branch `motion-styles-2` when its checks pass. Push only in the register-and-push tasks, after the user's OK, with `git pull --rebase` first.
- Live posting scripts are not tests: never run `test_quick_publish.py` or `test_meta_graph_api.py`.

## Review Focus

1. A string the particle morph or zoom-through gets with no letters to work with: a number like `$1.2B`, `-3%` or `8.6/10`, or a headline with no counter glyph (`MILK TEA`, `XYZ`). Expected: the morph still forms legible shapes; the zoom falls back to the style's normal cut, never a crash or a blank frame.
2. A render with no voiceover (dev stills, `audio=false`, a missing file): `useVoiceLevel()` returns 0 and the render never waits on audio.
3. Handwriting, pixel and wide display faces on the stress fixture (14-word headline, a 22-character word): text shrinks to fit and never overflows the column.
4. Light grounds (Sketch, Transit, Brutal, Riso, Comic, Isometric) under the overlay chips and Instagram's interface: contrast pairs hold and nothing essential sits in the unsafe areas.
5. Quiz and rankings in every new style: no option looks chosen before the reveal, and the leader stays `???` until its frame, including inside effects (a recap grid tile, a particle morph of a bar label).

Pins: 1 in Tasks 3 and 4 (fixture `tests/fixtures/motion-fxedge.json`); 2 in Task 2; 3 and 4 in the style procedure (stress fixture, contrast check); 5 in Task 6 (recap freezes after `withholdUntil`) and the style procedure (quiz and rankings fixtures).

---

## File Structure

```
src/remotion/motion/engine/fx/
  index.ts           re-exports
  voice.tsx          VoiceProvider, useVoiceLevel, smoothLevels (pure)
  particles.ts       assignTargets, morphPoint (pure)
  ParticleMorph.tsx
  counter.ts         COUNTER_GLYPHS, pickCounterGlyph (pure), findCounter (canvas)
  ZoomThrough.tsx
  iconPath.ts        resampleIcon, lerpPolyline (pure)
  IconMorph.tsx
  RecapGrid.tsx
  Breathe.tsx
  WindowReveal.tsx
  SplitFlap.tsx Odometer.tsx Scramble.tsx ParticleObject.tsx   (ports)
src/remotion/motion/dev/entry-fxlab.tsx + FxLab.tsx   effect gallery on fixture beats
src/remotion/motion/styles/{neon,sketch,transit,isometric,dither,brutal,comic,riso,chrome,studio}/
tests/fixtures/motion-fxedge.json
scripts/check-motion.ts       + "fx" section
scripts/speedtest/            Task 1 throwaway compositions (committed with results)
```

---

## Phase A: experiments

### Task 1: Speed gates for real 3D, shaders and motion blur

**Files:**
- Create: `scripts/speedtest/entry.tsx` (compositions `Css`, `Three`, `Shader`, `Blur`, each 1080x1920, 150 frames), `scripts/speedtest/run.sh`, `docs/superpowers/specs/2026-12-11-speed-gates.md` (results)
- Modify: none in `src/` (packages installed with `npm install --no-save` for the test)

**Interfaces:**
- Produces: a decision for each of `three`, `shader`, `blur`: `adopt` or `reject`, and `swangle: global | per-style | none`. Tasks 20, 21 and E read it.

- [ ] **Step 1:** `npm install --no-save @remotion/three@4.0.482 three @react-three/fiber @remotion/motion-blur@4.0.482` (versions satisfying `@remotion/three@4.0.482`'s peer ranges; record them in the results file).
- [ ] **Step 2:** Write the four compositions. `Css`: an Instrument-like scene, a fitted headline plus a moving card with a shadow. `Three`: a `ThreeCanvas` with an extruded rounded box, `MeshStandardMaterial` (metalness 0.9, roughness 0.2), two lights and a camera dolly driven by frame. `Shader`: a full-frame `<canvas>` WebGL2 fragment shader (3-octave value-noise flow field) drawn in a `useEffect` keyed on frame, wrapped in `delayRender`/`continueRender`. `Blur`: the `Css` scene inside `<CameraMotionBlur samples={6} shutterAngle={180}>`.
- [ ] **Step 3:** `scripts/speedtest/run.sh` renders each with `npx remotion render scripts/speedtest/entry.tsx <Id> out/speedtest/<Id>.mp4 --concurrency=4` twice, once with no `--gl` and once with `--gl=swangle`, and also renders `tests/fixtures/motion-explainer.json` through the Instrument dev entry for 150 frames both ways. It prints seconds per run.
- [ ] **Step 4:** Run it. Check each `Three`/`Shader` output's middle frame is not blank (`ffmpeg -ss 2.5 -frames:v 1`), and look at it.
- [ ] **Step 5:** Decide: an experiment is `adopt` if its swangle render ≤ 1.5x the Instrument render under the same gl setting, and its frames aren't blank. `swangle` is `global` if Instrument with swangle ≤ 1.05x without it, `per-style` if adopted WebGL is needed but swangle slows CSS, and `none` if nothing WebGL was adopted. Write the table and decisions to the results file.
- [ ] **Step 6:** `git checkout package.json package-lock.json && npm ci` (restore). Commit `scripts/speedtest/` and the results file: `git commit -m "Measure 3D, shader and motion-blur render cost under CI settings"`.

---

## Phase B: shared effects

Every effect task ends with the same check, abbreviated **fx-check**: `npx tsc --noEmit 2>&1 | grep "engine/fx/\|dev/FxLab"` prints nothing; `npx tsx@latest scripts/check-motion.ts fx` passes; `node scripts/motion-shots.mjs --entry fxlab --fixture tests/fixtures/motion-fxedge.json --seed 11 --frames dense --out out/motion-dev/fxlab/<effect>` sheet read and correct; `scripts/motion-baseline.sh compare` passes.

### Task 2: Effects scaffold, FxLab and voice level

**Files:**
- Create: `engine/fx/index.ts`, `engine/fx/voice.tsx`, `dev/FxLab.tsx`, `dev/entry-fxlab.tsx`, `tests/fixtures/motion-fxedge.json`
- Modify: `engine/MotionVideo.tsx` (wrap the stage in `<VoiceProvider src={audio ? voiceoverSrc : undefined}>`), `scripts/check-motion.ts` (add section `fx`), `package.json` (`@remotion/media-utils@4.0.482`)

**Interfaces:**
- Produces: `smoothLevels(raw: number[], window = 3): number[]` (pure, trailing mean, clamped to [0, 1]); `VoiceProvider: React.FC<{ src?: string; children }>`; `useVoiceLevel(): number` (0 with no provider or no src). `FxLab: React.FC<{ scenes; seed }>` shows one effect per 90-frame slot on the fixture's real beat content (slots are added by each effect task). `entry-fxlab.tsx` registers composition `MotionDev` (the id `motion-shots.mjs` expects).
- `motion-fxedge.json`: a `motion-explainer`-shaped fixture whose scenes carry `$1.2B`, `-3%`, `8.6/10`, a headline with no counter glyph (`MILK TEA`), and a 22-character word.

- [ ] **Step 1:** Add `fx` to `check-motion.ts` with: `smoothLevels([0,1,0,1], 3)` equals `[0, 0.5, 1/3, 2/3]`; output length equals input length; every value in [0, 1] for inputs in [-1, 2]; the forbidden-pattern scan of round 1 run over `engine/fx/**`. Run it: fails on import.
- [ ] **Step 2:** Implement `voice.tsx`. In the provider, `useAudioData(src)` (null while loading: the level is 0; no `delayRender` of its own), then `visualizeAudio({ fps, frame, audioData, numberOfSamples: 16 })` averaged per frame, then `smoothLevels`. Install the package with `npm install @remotion/media-utils@4.0.482`.
- [ ] **Step 3:** FxLab slot 1: a bar whose height is `useVoiceLevel()`. Render the fxlab sheet with `audio=false`: the bar sits at 0 and the render does not stall.
- [ ] **Step 4:** fx-check. Commit: `Add the shared effects scaffold, the FxLab gallery and a voice level`.

### Task 3: Particle morph

**Files:** Create `engine/fx/particles.ts`, `engine/fx/ParticleMorph.tsx`; Modify `engine/fx/index.ts`, `dev/FxLab.tsx`, `scripts/check-motion.ts`

**Interfaces:**
- Produces: `assignTargets(nFrom: number, nTo: number, seed: number): Int32Array` (length `max(nFrom, nTo)`, entry k = target index for particle k; a seeded permutation so neighbours don't move as a block); `morphPoint(a: [number, number], b: [number, number], k: number, lift: number): [number, number]` (k in [0, 1], arc of height `lift * sin(πk)`); `ParticleMorph` with props exactly as the spec's effect contract.

- [ ] **Step 1:** Tests in `check-motion.ts fx`: `assignTargets(5, 3, 1)` has length 5 and every entry is in [0, 3); the same seed gives the same array, a different seed a different one; `morphPoint(a, b, 0, 50)` equals `a` and `morphPoint(a, b, 1, 50)` equals `b`. Run: fail.
- [ ] **Step 2:** Implement `particles.ts`.
- [ ] **Step 3:** Implement `ParticleMorph.tsx`: a canvas at `size`. Points are sampled once per `(text, face, size)` with `useMemo` from an offscreen canvas after `face(key)` resolves (the engine's font loader already holds the render until loaded). A particle's start is offset by `hash(i, seed) * 0.35 * dur`. Before `start` it draws `from` and after `start + dur` it draws `to`, as particles at their resting points.
- [ ] **Step 4:** FxLab slot: morph the fxedge numbers `$1.2B` → `-3%` → `8.6/10`. fx-check: every rest state reads as its string.
- [ ] **Step 5:** Commit: `Add the particle morph effect`.

### Task 4: Zoom-through cut

**Files:** Create `engine/fx/counter.ts`, `engine/fx/ZoomThrough.tsx`; Modify `index.ts`, `FxLab.tsx`, `check-motion.ts`

**Interfaces:**
- Produces: `COUNTER_GLYPHS = "0OoDPQRABabdegopq4689"`; `pickCounterGlyph(lines: string[]): { line: number; index: number } | null` (pure: the counter glyph nearest the visual centre, uppercase preferred); `findCounter(ch: string, face: FaceKey, size: number): { x: number; y: number; r: number } | null` (canvas: flood-fill from the glyph box centre outward until a background pixel enclosed by ink is found; `r` = radius of the largest inscribed circle, from a distance scan); `ZoomThroughWrap: React.FC<SceneWrapProps & { target: { x: number; y: number; r: number } | null; dur: number }>` (scale about the target from 1 to `1080 * 1.4 / r` with ease-in over `dur`; `target === null` renders children unchanged so the style's own cut shows).

- [ ] **Step 1:** Tests: `pickCounterGlyph(["MILK TEA"])` is `null`; `pickCounterGlyph(["XYZ"])` is `null`; `pickCounterGlyph(["40 MIN"])` is `{line: 0, index: 1}`; `pickCounterGlyph(["BIG", "ROBOT"])` returns a glyph on line 1. Run: fail.
- [ ] **Step 2:** Implement both files.
- [ ] **Step 3:** FxLab slot: zoom from the fxedge headline with a counter into the next beat, and from `MILK TEA` (no zoom; plain hold). fx-check: the dive lands inside the counter and the inside colour fills the frame before the next scene shows.
- [ ] **Step 4:** Commit: `Add the zoom-through cut`.

### Task 5: Icon morph

**Files:** Create `engine/fx/iconPath.ts`, `engine/fx/IconMorph.tsx`; Modify `index.ts`, `FxLab.tsx`, `check-motion.ts`

**Interfaces:**
- Produces: `resampleIcon(name: string, n = 160): [number, number][]` (joins the icon's subpaths from `ICONS[name]` and samples `n` points along their total length with `getLength`/`getPointAtLength` from `@remotion/paths`, in the 24x24 box); `lerpPolyline(a, b, k)`; `IconMorph` props as in the spec's effect contract, drawn as one SVG `polyline` (stroke only, `strokeLinejoin: round`).

- [ ] **Step 1:** Tests: every key of `ICONS` resamples to exactly 160 points inside [−1, 25]²; `lerpPolyline(a, b, 0)` deep-equals `a`, at 1 deep-equals `b`. Run: fail.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** FxLab slot: lock → shield → key → bolt. fx-check: the ends are the true icons and the middle frames have no stray long jump lines (draw a jump between subpaths only when the morph is past 0.9 or under 0.1; elsewhere split the polyline at jumps).
- [ ] **Step 4:** Commit: `Add the icon morph effect`.

### Task 6: Recap grid

**Files:** Create `engine/fx/RecapGrid.tsx`; Modify `index.ts`, `FxLab.tsx`

**Interfaces:**
- Produces: `RecapGrid: React.FC<{ beats: Beat[]; starts: number[]; renderScene: (i: number) => React.ReactNode; at: number; dur: number; layout: "bento" | "strip"; gap: number; radius: number; ground: string }>`. Tile i is `<Freeze frame={settledFrame(beats[i])}>{renderScene(i)}</Freeze>` scaled into its cell. `settledFrame(b)` = `b.dur - 1`; that is after `withholdUntil` for bars, so a ranking leader is already revealed in its tile, and the recap plays after the reveal anyway. Tiles land one by one over `dur`, scene 0 last and centred, so the loop back to the opening reads as one move.

- [ ] **Step 1:** FxLab slot with `tests/fixtures/motion-rankings.json`: fx-check, plus the sheet shows the leader's real name only in its post-reveal tile and no `???` tile next to it.
- [ ] **Step 2:** Commit: `Add the recap grid effect`.

### Task 7: Breathing type

**Files:** Create `engine/fx/Breathe.tsx`; Modify `index.ts`, `FxLab.tsx`

**Interfaces:**
- Produces: `Breathe: React.FC<{ amount: number; children }>` (inline span applying `WebkitTextStroke: ${amount * 0.03}em currentColor`, `paintOrder: "stroke fill"`); `breathAt(t: number, word: Word): number` (0 → 1 over the word's first 4 frames, holds, 1 → 0 over 6 frames after its end).

- [ ] **Step 1:** FxLab slot: a fitted 3-line headline whose words swell with the fixture's subtitle timing. fx-check, plus the fitted lines' measured widths are unchanged by `Breathe` (check-motion compares `fitLines` output with and without it: identical).
- [ ] **Step 2:** Commit: `Add the breathing type effect`.

### Task 8: Window reveal

**Files:** Create `engine/fx/WindowReveal.tsx`; Modify `index.ts`, `FxLab.tsx`

**Interfaces:**
- Produces: `WindowRevealWrap: React.FC<SceneWrapProps & { lines: string[]; face: FaceKey; size: number; lineHeight: number; box: { x: number; y: number }; dur: number }>`. The incoming scene is clipped by an inline `<svg><clipPath id={uid}>` of `<text>` lines in the same face and size the outgoing headline used. The clip scales about the headline's centre from 1 to the factor that covers 1080x1920, with ease-in over `dur`. The `uid` is derived from the scene index, never random.

- [ ] **Step 1:** FxLab slot with the fxedge headline. fx-check: the letters line up exactly with the outgoing headline on the first frame of the reveal.
- [ ] **Step 2:** Commit: `Add the window reveal transition`.

### Task 9: Port the one-style tricks

**Files:** Create `engine/fx/{SplitFlap,Odometer,Scramble,ParticleObject}.tsx`; Modify `index.ts`, `FxLab.tsx`. Read only: `styles/poster/scenes.tsx` (split-flap), `styles/paper/kit.tsx:678` (odometer), `styles/instrument/kit.tsx` (scramble), `styles/instrument/fx.tsx:343` (`ParticleHero`).

**Interfaces:**
- Produces: each component with its source's behaviour and the style-specific values lifted into props (colours, face key, size, timing, seed). Exact prop lists: the source's internal constants become props of the same name in camelCase. No live style imports these.

- [ ] **Step 1:** Port all four. FxLab slots for each.
- [ ] **Step 2:** fx-check, plus `git diff --stat main -- src/remotion/motion/styles/` is empty.
- [ ] **Step 3:** Commit: `Port split-flap, odometer, scramble and the particle object to shared effects`.

---

## The style procedure

Tasks 10-14 and 17-21 each build one style by this procedure. Only that style's folder and its registration lines may change. A needed engine change goes into its own commit first, with a note in the task's report.

**Files (per style `<id>`):**
- Create: `styles/<id>/{look.ts,kit.tsx,stage.tsx,captions.tsx,scenes.tsx,index.ts}`, `dev/entry-<id>.tsx`
- Modify: `engine/types.ts` (`STYLE_IDS` append), `engine/rng.ts` (`STREAM` append), `motion/index.ts`, `engine/faces.ts` + `engine/fonts.ts` (new faces), `engine/fontMetrics.ts` (regenerated), `scripts/motion-samples.py` (`SAMPLES[<id>]`: a fixture not already used by the batch's other samples where possible, a music track, seed 11, narration lines written for that fixture)

**Interfaces:**
- Consumes: the round-1 engine (`face`, `fitLines`/`fitOneLine`/`textWidth`, `barLabelAt`, `SAFE`, `SceneTrack`, `hash`, `lookRng`, `pickOf`) and `engine/fx/*`.
- Produces: `export const <id>: MotionStyle<Look>`.

**Requirements:** as round 1's Tasks 7-11 (plan `2026-12-10-motion-styles.md`, "Requirements (each style)"), with the motion-language row, signature, captions, fonts and fx from this round's spec table. Face candidates that fail the proof sheet are dropped; keep at least three pairings.

- [ ] **P1:** Add the faces, then `python3 -I scripts/measure-fonts.py`; render `--entry fontproof` and confirm every new face passes.
- [ ] **P2:** Write `look.ts`; register the id and stream; `npx tsx@latest scripts/check-motion.ts styles resolve`. Expected: this style passes (determinism over 400 seeds, ≥150 distinct looks, contrast floors 7/4.5/3, stream unique, forbidden patterns).
- [ ] **P3:** Write `kit.tsx`, `stage.tsx`, `captions.tsx`, `scenes.tsx`, `index.ts`. `npx tsc --noEmit 2>&1 | grep "styles/<id>/"` prints nothing.
- [ ] **P4:** Shots: all eight fixtures (the seven `motion-*.json` plus `motion-fxedge.json`) at seed 11, and `motion-explainer.json` at seeds 2024 and 31337: `node scripts/motion-shots.mjs --entry <id> --fixture tests/fixtures/<f> --seed <s> --frames auto --out out/motion-dev/<id>/<name>-s<s>`. Read every sheet and fix what's wrong. Requirements are round 1's (no overflow; safe areas; captions clear of content; quiz unmarked; leader masked; everything settled before its scene ends; stress reads cleanly; three seeds clearly different), plus: it's distinct from the live style named in the spec's "Distinct from" row (put a sheet of each side by side), and the flash count stays at three per second or fewer.
- [ ] **P5:** Stills at scale 0.5 of frame 0, one data beat and the payoff.
- [ ] **P6:** `node scripts/check-text-safety.mjs`; `MOTION_ENTRY=<id> scripts/check-cover-frame.sh tests/fixtures/motion-explainer.json`; `scripts/motion-baseline.sh compare`. All pass.
- [ ] **P7:** Time `python3 scripts/motion-samples.py --render <id>` against the Instrument sample on this machine: ≤ 1.5x per second of video. Look at the sample once.
- [ ] **P8:** Commit: `Add the <Name> motion style`. Update the local `AI_CONTEXT.md` §4.28 checklist line for this style.

---

## Phase C: batch 1

### Tasks 10-14: Neon, Sketch, Transit, Isometric, Dither

One task each, in that order, by the style procedure.

### Task 15: Batch 1 hand-over

- [ ] **Step 1:** Render all five samples: `python3 scripts/motion-samples.py --render neon sketch transit isometric dither` → `out/motion-styles/<id>.mp4`.
- [ ] **Step 2:** Extract a six-frame contact row per sample and look at each (the check from 2026-12-11: anything that looks broken is either mid-animation, confirmed with later frames, or fixed).
- [ ] **Step 3:** Show the user the five files. Stop until they answer.

### Task 16: Register batch 1 and push

**Files:** Modify `motion_styles.py`, `test_motion_styles.py`

- [ ] **Step 1:** Update tests: `STYLES[:6]` is unchanged (append-only); `enabled_styles("bogus")` returns all eleven; `people-types` picks only from `paper poster glass neon sketch` (batch-1 members of the spec's list); a security title weights `dither` 1.5 and `terminal` 1.8; every affinity weight is in [1.0, 1.8]. Run: fail.
- [ ] **Step 2:** Append `neon sketch transit isometric dither` to `STYLES`; extend `PACK_STYLES` and `_AFFINITY` per the spec (batch-1 ids only). Run `python3 test_motion_styles.py`, then the round-1 suite list (plan 2026-12-10, Task 13 Step 3). No `FAIL`.
- [ ] **Step 3:** `npx tsc --noEmit`; `npx tsx@latest scripts/check-motion.ts`; `scripts/motion-baseline.sh compare`. All pass.
- [ ] **Step 4:** Commit `Rotate the five batch-1 motion styles into production`. Then `git checkout main && git pull --rebase && git merge --ff-only motion-styles-2` (rebase the branch onto `origin/main` first if needed; check that main only gained CI ledger files) `&& git push origin main`.
- [ ] **Step 5:** Record the push in AI_CONTEXT §4.28 and the motion memory file.

## Phase D: batch 2

### Tasks 17-21: Brutal, Comic, Riso, Chrome, Studio

By the style procedure. Chrome and Studio read Task 1's decisions. With `three` adopted, Studio draws through `@remotion/three` (add the packages in this task), and the extruded type uses a typeface JSON generated at dev time from the Google font file by a script in `scripts/` (committed output, no runtime fetch). With `three` rejected, Studio is CSS-3D (`transform-style: preserve-3d`, layered extrusion) and Chrome is gradient metal. With `swangle: per-style`, `main.py`'s render command gets `--gl=swangle` only when `theme.motionStyle` is a style that needs WebGL (a single list constant beside the command; the diff touches no §0 function).

With `shader` adopted, Chrome's studio background and Riso's paper may be one full-frame WebGL layer (the only time input is the frame; `delayRender` until drawn). With `blur` adopted, Comic's and Brutal's cuts of 12 frames or fewer may sit inside `<CameraMotionBlur samples={≤6}>`, and nothing longer. Each adopted experiment adds its packages in the first task that uses it. Any style that uses WebGL goes on the `--gl=swangle` list when the decision is `per-style`.

### Task 22: Batch 2 hand-over

Same as Task 15 for `brutal comic riso chrome studio`.

### Task 23: Register batch 2 and push

Same as Task 16 for the batch-2 ids. `enabled_styles("bogus")` returns all sixteen; `people-types` adds `brutal comic riso`. Then commit, pull with rebase, and push.

---

## Phase E: polish and retrofit

### Task 24: Per-style sound kit

**Files:** Modify `scripts/generate_sfx.py` (`make_flap`, `make_click`, `make_buzz`, `make_scribble`, `make_chime`, `make_thud`, each deterministic with its own seed), `engine/types.ts` (`SfxCue["file"]` adds the six names), new `public/sfx/{flap,click,buzz,scribble,chime,thud}.wav`; the ten new styles' `sfxFor`

- [ ] **Step 1:** Generate the files, listen to each through a 1-second sample render, and wire them: neon `buzz`, sketch `scribble`, transit `chime`, isometric `thud`, dither `click`, brutal `thud`, comic `thud`, riso `click`, chrome `chime`, studio `thud`; split-flap users `flap`.
- [ ] **Step 2:** Check that `public/sfx/*.wav` is committed (CI has no assets otherwise) and that `git check-ignore public/sfx/flap.wav` prints nothing. Commit.

### Task 25: Per-style chips

**Files:** Modify `engine/types.ts` (`Chip?: React.FC<ChipProps<L>>`; `ChipProps<L> = { kind: "follow" | "series"; text: string; look: L; t: number; progress: number }`), `src/remotion/MyComp/Main.tsx` (the motion branch near line 3147: when `xStyle.Chip` exists, pass a `render` prop into `SeriesChip`/`FollowChip` so they keep their text, timing and single-ask logic but draw through the style), the ten new styles' `index.ts` + `kit.tsx`

- [ ] **Step 1:** Read `FollowChip` and `SeriesChip` (Main.tsx ~2970-3060) and keep their timing and text untouched. Only the drawing moves.
- [ ] **Step 2:** Implement. Shots of `motion-legacy-outro.json` (follow chip) and a series fixture for each new style. The legacy renderer's chips are pixel-identical (`scripts/motion-baseline.sh compare` plus a `--entry main` still of a non-motion fixture before and after).
- [ ] **Step 3:** Commit. Hand over with samples; push only on the user's OK.

### Task 26: Retrofit the live six with effects

One commit per style, each by P4-P8 of the style procedure, with samples and the user's OK before pushing. Suggested fits: Instrument particle morph on the ticker and zoom-through on one cut; Blueprint icon morph; Paper window reveal; Poster recap grid; Terminal scramble (already its own) plus voice level on the cursor; Glass breathing type. Instrument changes only in non-legacy mode: legacy-plan props must stay pixel-identical (`scripts/motion-baseline.sh compare`).
