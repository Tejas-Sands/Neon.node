#!/usr/bin/env bash
# scripts/speedtest/run.sh — Task 1 of the round-2 plan. Renders each test
# composition and a 150-frame Instrument baseline at --concurrency=4, with
# the default GL and with --gl=swangle, and prints wall seconds per render.
# Needs the test-only packages: npm install --no-save @remotion/three@4.0.482
#   three@0.187.0 @react-three/fiber@9.8.2 @remotion/motion-blur@4.0.482
set -uo pipefail
cd "$(dirname "$0")/../.."
OUT=out/speedtest
mkdir -p "$OUT"
CONC="${CONC:-4}"

run() { # name gl cmd...
  local name="$1" gl="$2"; shift 2
  local flag=(); [ "$gl" = swangle ] && flag=(--gl=swangle)
  local t0 t1
  t0=$(date +%s.%N)
  if "$@" "${flag[@]}" --concurrency="$CONC" --log=error > "$OUT/$name-$gl.log" 2>&1; then
    t1=$(date +%s.%N)
    printf "%-12s %-8s %6.1fs\n" "$name" "$gl" "$(echo "$t1 - $t0" | bc)"
  else
    printf "%-12s %-8s FAILED (see %s)\n" "$name" "$gl" "$OUT/$name-$gl.log"
  fi
}

for gl in default swangle; do
  run instrument "$gl" npx remotion render src/remotion/motion/dev/entry-instrument.tsx MotionDev "$OUT/instrument-$gl.mp4" \
    --props=tests/fixtures/motion-explainer.json --frames=0-149
  for id in Css Three Shader Blur; do
    run "$id" "$gl" npx remotion render scripts/speedtest/entry.tsx "$id" "$OUT/$id-$gl.mp4"
  done
done
