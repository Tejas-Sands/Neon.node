# Big moves: design

Date: 2026-12-31. Status: approved by the user in conversation ("YUUPPPP,
GOOOOOO") from the proposal they were shown. Calls marked (mine) were not in it.

## Intent

The user: "CRAZIER, REUSABLE ANIMATION ... so that view just gets blown away by
the beauty and complexity of my video art and of course the facts are there in
awesome fonts ... almost all of them is elite enough to be randomized or just a
hint from the simple llm is enough".

## Today (measured 2026-12-31 on out/motion-library/explainer-*.mp4)

- In 12 of 16 styles the content area is near-still for 63-77% of the video,
  with holds of about 5-6 s. A scene enters, then rests.
- The hook has settled by frame 0 (the cover) and then only pushes in 4%.
  Weekly median 3-second skip is 67-83%.
- Shared effects are wired by hand into a few styles each (zoom-through: 2).
- Nothing in the script can ask for a kind of motion.

## Approaches

1. **One shared move library in the engine (chosen by the user).** A move is an
   engine wrapper around a finished scene. It works on any style; the style
   supplies only paint.
2. More styles: quick variety, but every new one would freeze the same way.
3. Full 3D everywhere: biggest wow, slowest on a CI runner with no GPU, and the
   hardest to keep readable.

## Design

- **A move wraps a scene.** Scenes are pure functions of the frame, so the
  engine can draw one several times: cut into shards, split in two, or dived
  into. No style's scene code changes.
- **A style's paint** is one object, `moves`: which openers it allows, its shard
  edge, its debris piece, and how it draws a giant number. A style without
  `moves` renders exactly as before. Legacy plans never move.
- **Openers (hook only, one per video):** `shatter`, `burst`, `crash`, `slam`.
- **Fit before random.** Each opener states what it needs: `burst` a library
  object, `crash` a letter with a closed hole, `slam` a number in the hook's own
  words. The seed picks among those that fit.
- **Spoken hit (every other scene, and the hook once its opener is done):** one
  small kick on the frame the narrator says the scene's key word.
- **Hint (later batch):** one optional word per scene from the LLM (`explode`,
  `grow`, `reveal`, `compare`, `collapse`, `calm`). Missing or unknown = seeded
  pick. It needs a prompt line in `main.py`; no posting code changes.

## Rules

- **Cover:** frames 0-4 are the exact settled layout (AI_CONTEXT 4.19).
- **Readable:** an opener is over by frame 40 and leaves at least 30 frames of
  still headline, else the hook gets none. (mine; 94% of the last 36 live motion
  hooks are long enough)
- **Truthful:** `slam` prints only the script's own number with its unit and
  scale word, whole, never cropped while it holds. (mine)
- **At rest, nothing changes:** outside its window a move renders the plain
  scene, once.
- Whole words only; no WebGL; deterministic (`hash`); no strobing.

## Batches

1. Openers, spoken hit and picker, in Neon and Brutal. The user watches it.
2. The other 20 moves (type, facts, objects, camera, cuts), then all 16 styles,
   the variable headline fonts, and the hint, in small batches.
3. Remotion's ready-made effects that pass a CI speed test.

Nothing is pushed or merged to `main` until the user has watched that batch.
