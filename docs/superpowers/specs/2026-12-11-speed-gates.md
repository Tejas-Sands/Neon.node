# Speed gates for round-2 experiments (Task 1)

Date: 2026-12-11. Machine: 8 cores, Intel UHD (CometLake-U GT2) with
`/dev/dri`. Renders were run at `--concurrency=4` (a CI runner has 4 cores)
by `scripts/speedtest/run.sh`. Each composition is 1080x1920, 150 frames,
and each time includes the bundle step. Test-only packages:
`@remotion/three@4.0.482`, `three@0.187.0` (released 2026-10-30),
`@react-three/fiber@9.8.2` (2026-10-14), `@remotion/motion-blur@4.0.482`,
all installed with `--no-save`.

| Render | default GL | `--gl=swangle` |
| --- | ---: | ---: |
| Instrument (motion-explainer, frames 0-149) | 113.3 s | 523.5 s |
| Css (headline + moving card + gradient) | 48.1 s | 109.2 s |
| Three (metal torus knot, 2 lights, floor, dolly) | 103.1 s | 161.0 s |
| Shader (full-frame 3-octave fbm, WebGL2) | 75.3 s | 83.4 s |
| Blur (Css inside CameraMotionBlur, 6 samples) | 89.9 s | 678.5 s |

The middle frames of Three and Shader are correct and identical under both
GL settings, so output is deterministic across backends.

## What the numbers mean

- Remotion 4.0.482's default `gl` is `null`, which passes no `--use-gl` flag
  and leaves the choice to Chrome. Here Chrome uses the Intel GPU. A CI
  runner has no GPU, so WebGL there needs `--gl=swangle` (Remotion's docs
  say an empty canvas is otherwise possible).
- Swangle is a software GPU, and it slows everything, CSS included:
  Instrument takes 4.6x as long and Css 2.3x. So it must never be global.
- WebGL itself is cheap compared with that tax: under swangle, Three adds
  about 52 s over Css per 150 frames and Shader is cheaper than Css.
- Motion blur multiplies frame cost by its sample count. Under swangle that
  becomes catastrophic (6.2x Css).

## Decisions

| Experiment | Decision | Scope |
| --- | --- | --- |
| three | **adopt** | Studio only. Real 3D numerals and objects through `@remotion/three`. |
| shader | **adopt, narrowly** | Only inside a style already on the swangle list (Studio's background). Chrome stays CSS metal and Riso uses a static grain tile, so neither pays the swangle tax. |
| blur | **adopt, narrowly** | Only around cuts of 12 frames or fewer, `samples ≤ 4`, and only in styles that do not use swangle. |
| swangle | **per-style** | `main.py` passes `--gl=swangle` only when `theme.motionStyle` is on a one-line list (`["studio"]`). Every other render keeps today's flags. |

## Rulings

- The round-1 budget is "≤ 1.5x Instrument". Studio would pay the swangle tax
  on all its CSS, so its budget is **≤ 3x Instrument's default-GL sample time
  on this machine**, and it gets confirmed by the CI log of its first live
  render. Why: the user asked for wilder experiments, and a 3x render still
  finishes well inside a run (CI runs take 7-14 min; the job limit is 6 h).
  Cost if wrong: a slow posting run. The kill switch is the repo Variable
  `MOTION_STYLES` without `studio`.
- This machine's swangle approximates CI's software path. Its default GL does
  not (it uses a GPU CI lacks). So the CSS-style budgets measured locally are
  optimistic for CI, as in round 1.
