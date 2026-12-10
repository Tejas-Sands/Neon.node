#!/usr/bin/env bash
# Regression gate for the Instrument (Quorath) style.
#
#   scripts/motion-baseline.sh capture [before|after]   render the stills
#   scripts/motion-baseline.sh compare [a] [b]          exit 1 on a real difference
#
# Renders the production composition (MyComp) on the two legacy-mode
# fixtures, six seeds each, frame 0 plus four frames per scene (two of them
# inside the cut window), into out/motion-baseline/<name>/. "before" is
# captured once from the code as it was before the engine refactor; every
# later "after" capture must match it, because a prop set without
# theme.motionStyle must keep rendering what it rendered then.
#
# "Match" is not byte equality: headless Chrome is not bit-stable between two
# runs of the SAME code. Measured 2026-12-10 on 396 stills (540x960): about
# half differ at all, by 1-2 levels of 255 on up to 0.22% of pixels, and at
# most 9 pixels per still differ by more than 2 levels. A still passes when
# at most MAX_OVER pixels differ by more than LEVEL levels and at most
# MAX_ANY of all pixels differ at all — about four times that noise floor.
# For scale: a one-pixel shift of the frame moves ~50,000 pixels past LEVEL,
# blanking a 60x12 patch of text moves ~800, and a 2-level tint of the whole
# frame changes 100% of pixels.
set -euo pipefail
cd "$(dirname "$0")/.."

SEEDS="11,2024,777001,31337,90210,5150"
FIXTURES=(tests/fixtures/motion-explainer.json tests/fixtures/motion-allbeats.json)
BASE=out/motion-baseline

mode="${1:-}"
case "$mode" in
  capture)
    which="${2:-before}"
    rm -rf "$BASE/$which" out/motion-dev/_bundles/main
    for fixture in "${FIXTURES[@]}"; do
      name="$(basename "$fixture" .json)"
      node scripts/motion-shots.mjs --entry main --fixture "$fixture" \
        --seed "$SEEDS" --frames dense --scale 0.5 --no-sheet --keep-bundle \
        --out "$BASE/$which/$name"
    done
    echo "captured $(find "$BASE/$which" -name '*.png' | wc -l) stills -> $BASE/$which"
    ;;
  compare)
    a="${2:-before}"
    b="${3:-after}"
    python3 - "$BASE/$a" "$BASE/$b" <<'PY'
import os
import sys
from pathlib import Path

from PIL import Image, ImageChops

LEVEL = int(os.environ.get("LEVEL", "2"))          # levels (of 255)
MAX_OVER = int(os.environ.get("MAX_OVER", "40"))   # pixels allowed to differ by more than LEVEL
MAX_ANY = float(os.environ.get("MAX_ANY", "0.01"))  # fraction of pixels allowed to differ at all

a, b = Path(sys.argv[1]), Path(sys.argv[2])
files = sorted(p.relative_to(a) for p in a.rglob("*.png"))
if not files:
    sys.exit(f"no stills under {a}")
missing = [str(f) for f in files if not (b / f).exists()]
extra = sorted(str(p.relative_to(b)) for p in b.rglob("*.png") if not (a / p.relative_to(b)).exists())
fail, noisy, worst_any, worst_over = [], 0, 0.0, 0
for f in files:
    if not (b / f).exists():
        continue
    ia, ib = Image.open(a / f).convert("RGB"), Image.open(b / f).convert("RGB")
    if ia.size != ib.size:
        fail.append((str(f), "size differs"))
        continue
    d = ImageChops.difference(ia, ib)
    if not d.getbbox():
        continue
    # Per-pixel max over channels.
    r, g, bl = d.split()
    hist = ImageChops.lighter(ImageChops.lighter(r, g), bl).histogram()
    n = ia.size[0] * ia.size[1]
    any_frac = sum(hist[1:]) / n
    over = sum(hist[LEVEL + 1:])
    noisy += 1
    if any_frac > MAX_ANY or over > MAX_OVER:
        fail.append((str(f), f"{any_frac:.2%} of pixels differ, {over} by more than {LEVEL} levels"))
    else:
        worst_any, worst_over = max(worst_any, any_frac), max(worst_over, over)
for f, why in fail[:40]:
    print(f"DIFF {f}: {why}")
for f in missing[:20]:
    print(f"MISSING in {b.name}: {f}")
for f in extra[:20]:
    print(f"EXTRA in {b.name}: {f}")
print(
    f"{len(files)} stills compared: {len(fail)} differ, {noisy - len(fail)} within render noise "
    f"(worst passing still: {worst_any:.3%} of pixels, {worst_over} px over {LEVEL} levels), {len(missing)} missing, {len(extra)} extra"
)
sys.exit(1 if (fail or missing or extra) else 0)
PY
    ;;
  *)
    echo "usage: $0 capture [before|after] | compare [a] [b]" >&2
    exit 2
    ;;
esac
