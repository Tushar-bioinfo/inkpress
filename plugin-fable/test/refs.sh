#!/usr/bin/env bash
# Reference build: the three example films built through the plugin, voiced, each 19.8 MB or less.
#   refs.sh           all three films in full (about 10 minutes each on an idle 6-core machine)
#   refs.sh --first   only the first three shots of softmax, as a voiced clip (about 1 minute)
# The project is kept so the videos can be watched: $FABLE_REFS, else <tmp>/fable-refs. Needs Chrome, ffmpeg, voice.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN="$(dirname "$HERE")"
FABLE="$PLUGIN/bin/fable"
PROJ="${FABLE_REFS:-${FABLE_TMP:-${TMPDIR:-/tmp}}/fable-refs}"
MAX=19800000
mkdir -p "$PROJ/films"
fail=0
one() {   # one <id> <mp4 name> [build flags]
  local id="$1" mp4="$PROJ/out/$1/$2"; shift 2
  cp "$("$FABLE" example "$id")" "$PROJ/films/" || { echo "FAIL $id: no example"; fail=1; return; }
  local out; out="$("$FABLE" build "$id" --dir "$PROJ" "$@" 2>&1)"; local code=$?
  echo "$out" | grep -E '^(mp4|time|check|voice|error)' | sed "s/^/$id  /"
  [ $code -eq 0 ] || { echo "FAIL $id: build exit $code"; echo "$out" | tail -n 8; fail=1; return; }
  [ -s "$mp4" ] || { echo "FAIL $id: missing $mp4"; fail=1; return; }
  local size; size="$(stat -c%s "$mp4")"
  [ "$size" -le $MAX ] || { echo "FAIL $id: $size bytes > $MAX"; fail=1; }
  echo "$out" | grep -qE 'voice [0-9]+/[0-9]+ beats' || { echo "FAIL $id: no voice line"; fail=1; }
  echo "$out" | grep -qE 'voice 0/' && { echo "FAIL $id: silent"; fail=1; }
  echo "OK   $id  $mp4  $size bytes"
}
if [ "${1:-}" = "--first" ]; then
  one softmax softmax-clip.mp4 --only 1,2,3
else
  for id in least-squares softmax dogma; do one "$id" "$id.mp4"; done
fi
[ $fail -eq 0 ] && echo "refs: PASS  ($PROJ)" || echo "refs: FAIL  ($PROJ)"
exit $fail
