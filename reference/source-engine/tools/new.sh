#!/usr/bin/env bash
# Start a new Inkpress project: copy the kit (engine, pages, tools, examples, rules) into a folder.
# usage: tools/new.sh <target-dir>
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST="${1:?usage: tools/new.sh <target-dir>}"
if [ -e "$DST/engine/ink.js" ]; then echo "already an Inkpress project: $DST" >&2; exit 1; fi
mkdir -p "$DST/out"
for d in engine stickers tools scenes briefs; do cp -R "$SRC/$d" "$DST/"; done
for f in scene.html strip.html gallery.html parts.html DESIGN.md ENGINE.md SKILL.md; do cp "$SRC/$f" "$DST/"; done
echo "Inkpress project ready: $DST"
echo "open $DST/gallery.html"
