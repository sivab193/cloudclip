#!/usr/bin/env bash
set -euo pipefail
FF="${FFMPEG:-ffmpeg}"
FRAMES="$1"; OUT="$2"
mkdir -p "$OUT"

echo "== VP9 + alpha (small; Resolve, After Effects, web) =="
"$FF" -y -hide_banner -loglevel error -stats \
  -framerate 30 -i "$FRAMES/f%05d.png" \
  -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 26 \
  -auto-alt-ref 0 -row-mt 1 -threads 8 \
  "$OUT/cloudclip-reel-overlays.webm"

echo "== QuickTime Animation + alpha (universal in editors) =="
"$FF" -y -hide_banner -loglevel error -stats \
  -framerate 30 -i "$FRAMES/f%05d.png" \
  -c:v qtrle -pix_fmt argb \
  "$OUT/cloudclip-reel-overlays.mov"

ls -lh "$OUT"
