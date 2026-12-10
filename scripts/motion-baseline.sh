#!/usr/bin/env bash
# Pixel-identity gate for the Instrument (Quorath) style.
#
#   scripts/motion-baseline.sh capture [before|after]   render the stills
#   scripts/motion-baseline.sh compare [a] [b]          exit 1 on any difference
#
# Renders the production composition (MyComp) on the two legacy-mode
# fixtures, six seeds each, frame 0 plus four frames per scene (two of them
# inside the cut window), into out/motion-baseline/<name>/. "before" is
# captured once from the code as it was before the engine refactor; every
# later "after" capture must match it exactly, because a prop set without
# theme.motionStyle must keep rendering what it rendered then.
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
import sys
from pathlib import Path

from PIL import Image, ImageChops

a, b = Path(sys.argv[1]), Path(sys.argv[2])
files = sorted(p.relative_to(a) for p in a.rglob("*.png"))
if not files:
    sys.exit(f"no stills under {a}")
missing = [str(f) for f in files if not (b / f).exists()]
extra = sorted(str(p.relative_to(b)) for p in b.rglob("*.png") if not (a / p.relative_to(b)).exists())
diff = []
for f in files:
    if not (b / f).exists():
        continue
    ia, ib = Image.open(a / f).convert("RGB"), Image.open(b / f).convert("RGB")
    if ia.size != ib.size:
        diff.append((str(f), "size"))
        continue
    box = ImageChops.difference(ia, ib).getbbox()
    if box:
        diff.append((str(f), box))
for f, box in diff[:40]:
    print(f"DIFF {f} {box}")
for f in missing[:20]:
    print(f"MISSING in {b.name}: {f}")
for f in extra[:20]:
    print(f"EXTRA in {b.name}: {f}")
print(f"{len(files)} stills compared: {len(diff)} differ, {len(missing)} missing, {len(extra)} extra")
sys.exit(1 if (diff or missing or extra) else 0)
PY
    ;;
  *)
    echo "usage: $0 capture [before|after] | compare [a] [b]" >&2
    exit 2
    ;;
esac
