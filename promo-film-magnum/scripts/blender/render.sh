#!/bin/bash
# Renders Blender stills for PROJECT MAGNUM, skipping any that already exist.
#
#   scripts/blender/render.sh desk notebook clock_night        # desk shots
#   scripts/blender/render.sh studio rupee_full rupee_rim      # studio shots (studio.py)
#
# BLENDER (path to the binary), THREADS (8), RES (4608x2592) and SAMPLES can be set.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BLENDER="${BLENDER:-blender}"
SCRIPT="$1"; shift
OUT="$ROOT/.work/renders/$SCRIPT"
mkdir -p "$OUT"
for shot in "$@"; do
  if [ -f "$OUT/$shot.png" ]; then echo "skip $shot"; continue; fi
  start=$(date +%s)
  "$BLENDER" -b -t "${THREADS:-8}" -P "$HERE/$SCRIPT.py" -- --shot "$shot" --out "$OUT/$shot.tmp.png" \
    --res "${RES:-4608x2592}" --samples "${SAMPLES:-160}" > "$OUT/$shot.log" 2>&1
  mv "$OUT/$shot.tmp.png" "$OUT/$shot.png"
  echo "$shot: $(( $(date +%s) - start )) s"
done
