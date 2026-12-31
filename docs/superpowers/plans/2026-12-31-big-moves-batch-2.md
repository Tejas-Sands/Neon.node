# Big moves, batch 2: the other 20 moves, then all 16 styles

> Executed inline and sequentially (no subagents: usage limit). Steps use
> checkbox (`- [ ]`) syntax.

**Goal:** no scene just sits there. Every scene gets one big move, a smaller
spoken hit, and often a big cut, in all 16 styles.

**Spec:** `../specs/2026-12-31-big-moves-design.md` (approved). The user said
"yes start batch 2, same branch, no push" on 2026-12-31.

## Global constraints

- Branch `big-moves`. No push, no merge. `main.py` is not touched: the hint's
  prompt line waits for the user's yes (Task 9).
- Legacy plans and styles without `moves` render exactly as before.
- Words stay whole, on one line, never per-letter. Only the script's own words
  and numbers. No WebGL, no randomness beyond `hash`, no CSS animation.
- Quiz `options`/`reveal`, `logo`, and bars with a withheld leader never get a
  move that covers or gives away their content.
- No move repeats within a video.

## The 20

| Family | Move | Needs |
|---|---|---|
| type | `heavy` word swells thin to black as it is spoken | a spoken word, a stretchable face |
| type | `cylinder` the scene's lines on a turning drum | 3 or more short lines |
| type | `echo` word flies in dragging copies | a spoken word |
| type | `texture` moving pattern inside the word | a spoken word |
| fact | `crowd` 100 dots, N lit; or dots forming the number | a number |
| fact | `scale` zoom out from the small value to the big one | two values, ratio 1.5 or more |
| fact | `fill` liquid rises to N% | a share of a whole |
| object | `assemble` / `exploded` / `swarm` | a library object |
| camera | `depth` / `orbit` | any readable scene |
| cut | `grow` bars rise over the frame | bars, nothing withheld |
| cut | `morph` object becomes the next object | an object on both sides |
| cut | `whip` `world` `match` `flood` `curl` `burn` | nothing |

A share of a whole: "N%" with 0 < N <= 100 and no change word nearby (more,
faster, up, drop...). "40% faster" is not 40 dots of 100.

## Timing

- A covering move starts 48 frames in at the earliest (18 to arrive, 30 to
  read), lasts 34, and leaves 24 after it. It starts on a spoken key word when
  one falls in that window. Camera moves keep the words on screen: from frame
  30, 40 long, 20 after.
- Cuts: 14 frames after the boundary; covering ones start 8 before it.
- The small spoken hit stays, at least 14 frames clear of the big move.

## Paint a style supplies (StyleMoves)

`openers`, `cuts` (which it can take), `shard`, `behind`, `Bit`, and new:
`Field` (full-frame backdrop of a takeover), `inks` (three colours that read on
Field, plus one that reads on the second ink), `type` (face, case, CSS). The
engine now draws the giant number itself, so `Giant` goes away.

## Tasks

### 1. Planner (`moves/acts.ts`)
- [x] Failing checks: fit table, share rule, timing windows, no repeats, quiz and
      withheld bars excluded, deterministic, every move reachable over seeds.
- [x] `planMoves(beats, starts, words, fps, salt, allow)` returns per beat
      `{ opener, act: { kind, at, len, word } | null, hit, cut }`. Commit.

### 2. Paint interface
- [x] `Field`, `shape`, `type` for Neon and Brutal; `flexFamily` in `fonts.ts`
      loads a face's whole weight range from the file it already uses. Contrast
      pairs for every ink on Field. Commit. (As built: shapes and type replaced
      `inks` and `Giant`; slam's second line now uses the style's second voice.
      Brutal's display faces have one weight, so it never plays `heavy`.)

### 3. Type acts. ### 4. Fact acts. ### 5. Object acts. ### 6. Camera acts.
- [x] Each: draw, look at stills in both styles, fix, commit.

### 7. Cuts
- [x] `SceneTrack` skips the style's own cut where the engine plays one;
      `Cuts.tsx` lays the frozen old frame over the live one. Each cut has its
      sound and keeps clear of the act and the spoken hit. Stills, commit.

### 8. Checkpoint: Neon and Brutal
- [ ] Every check section, text safety, `tsc`, legacy baseline 0 differ, stress,
      quiz and rankings fixtures. Render full narrated samples, measure stillness
      and render time. **The user watches before the other styles start.**

### 9. Roll-out
- [ ] Paint for the other 14 styles in groups of four or five, stills and
      samples for each group.
- [ ] Hint: optional scene word read by the picker; the `main.py` prompt line
      only after the user approves the exact change.
