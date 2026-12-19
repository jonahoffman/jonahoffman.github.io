#!/bin/bash
# Add photos to the photography grid, resized for the web.
#
#   scripts/add-photos.sh ~/Pictures/export/*.jpg
#
# Each photo is resized to at most 1800px on its long edge (plus a 640px
# thumbnail for the grid), saved as a JPEG with its metadata (camera, dates, any GPS location) removed, and named by
# the date stored in it (falling back to today) plus its original name, so
# the newest shows first. Uses macOS's built-in `sips`; strips metadata with
# `exiftool` (brew install exiftool), and refuses to run without it.
set -euo pipefail
command -v exiftool >/dev/null || { echo "needs exiftool to strip location data: brew install exiftool"; exit 1; }
root="$(cd "$(dirname "$0")/.." && pwd)/docs/photography"
dest="$root/photos"; thumbs="$root/thumbs"
mkdir -p "$dest" "$thumbs"
[ $# -gt 0 ] || { echo "usage: $0 photo.jpg [more.jpg ...]"; exit 1; }
for src in "$@"; do
  [ -f "$src" ] || { echo "skip (not a file): $src"; continue; }
  taken=$(sips -g creation "$src" 2>/dev/null | awk '/creation:/{print $2}' | tr ':' '-')
  [[ "$taken" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || taken=$(date +%F)
  base=$(basename "${src%.*}" | tr '[:upper:] ' '[:lower:]-' | tr -cd 'a-z0-9-_')
  out="$dest/$taken-$base.jpg"
  thumb="$thumbs/$(basename "$out")"
  sips -s format jpeg -s formatOptions 80 -Z 1800 "$src" --out "$out" >/dev/null
  sips -s format jpeg -s formatOptions 72 -Z 640 "$src" --out "$thumb" >/dev/null
  # Remove all metadata but keep the color profile.
  exiftool -q -q -overwrite_original -all= --icc_profile:all "$out" "$thumb"
  echo "added $(basename "$out") ($(du -h "$out" | cut -f1 | tr -d ' '), thumb $(du -h "$thumb" | cut -f1 | tr -d ' '))"
done
echo "Alt text and captions go in docs/_data/photos.yml, keyed by those filenames."
