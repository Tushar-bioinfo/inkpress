#!/usr/bin/env bash
# Reference build: the example films built through the plugin, voiced.
#   refs.sh                                  every film in plugin-fable/examples/*.js in full (local Chrome)
#   refs.sh --first                          only the first three shots of the first example, as a voiced clip
#   refs.sh --cloud [--tasks N] [--task-timeout DUR]   render frames in Google Cloud Run (voice & encode stay local)
# Env: FABLE_REFS (output project dir), FABLE_REFS_CLOUD=1, FABLE_REFS_TASKS, FABLE_REFS_TASK_TIMEOUT.
# The project is kept so the videos can be watched: $FABLE_REFS, else <tmp>/fable-refs. Needs Chrome, ffmpeg, voice.
set -u
export FABLE_VOICE_PROVIDER=kokoro
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN="$(dirname "$HERE")"
FABLE="$PLUGIN/bin/fable"
PROJ="${FABLE_REFS:-${FABLE_TMP:-${TMPDIR:-/tmp}}/fable-refs}"
first=0
cloud=0
has_tasks=0
has_timeout=0
build_flags=()
while [ $# -gt 0 ]; do
  case "$1" in
    --first) first=1; shift ;;
    --cloud) cloud=1; build_flags+=(--cloud); shift ;;
    --tasks)
      [ $# -ge 2 ] || { echo "FAIL refs.sh: --tasks needs a value"; exit 2; }
      has_tasks=1; build_flags+=(--tasks "$2"); shift 2 ;;
    --tasks=*) has_tasks=1; build_flags+=("$1"); shift ;;
    --task-timeout)
      [ $# -ge 2 ] || { echo "FAIL refs.sh: --task-timeout needs a value"; exit 2; }
      has_timeout=1; build_flags+=(--task-timeout "$2"); shift 2 ;;
    --task-timeout=*) has_timeout=1; build_flags+=("$1"); shift ;;
    -h|--help)
      echo "usage: refs.sh [--first] [--cloud] [--tasks N] [--task-timeout DUR]"
      exit 0 ;;
    *)
      echo "FAIL refs.sh: unknown flag $1 (usage: refs.sh [--first] [--cloud] [--tasks N] [--task-timeout DUR])"
      exit 2 ;;
  esac
done
if [ "$cloud" -eq 0 ] && [ "${FABLE_REFS_CLOUD:-0}" = "1" ]; then
  cloud=1; build_flags+=(--cloud)
fi
if [ "$cloud" -eq 1 ] && [ "$has_tasks" -eq 0 ] && [ -n "${FABLE_REFS_TASKS:-}" ]; then
  build_flags+=(--tasks "$FABLE_REFS_TASKS")
fi
if [ "$cloud" -eq 1 ] && [ "$has_timeout" -eq 0 ] && [ -n "${FABLE_REFS_TASK_TIMEOUT:-}" ]; then
  build_flags+=(--task-timeout "$FABLE_REFS_TASK_TIMEOUT")
fi
mkdir -p "$PROJ/films"
fail=0
one() {   # one <id> <mp4 name> [build flags]
  local id="$1" mp4="$PROJ/out/$1/$2"; shift 2
  cp "$("$FABLE" example "$id")" "$PROJ/films/" || { echo "FAIL $id: no example"; fail=1; return; }
  local out; out="$("$FABLE" build "$id" --dir "$PROJ" "$@" 2>&1)"; local code=$?
  echo "$out" | grep -E '^(mp4|time|check|voice|cloud|error)' | sed "s/^/$id  /"
  [ $code -eq 0 ] || { echo "FAIL $id: build exit $code"; echo "$out" | tail -n 8; fail=1; return; }
  [ -s "$mp4" ] || { echo "FAIL $id: missing $mp4"; fail=1; return; }
  local size; size="$(stat -c%s "$mp4")"
  echo "$out" | grep -qE 'voice [0-9]+/[0-9]+ beats' || { echo "FAIL $id: no voice line"; fail=1; }
  echo "$out" | grep -qE 'voice 0/' && { echo "FAIL $id: silent"; fail=1; }
  echo "OK   $id  $mp4  $size bytes"
}
examples=()
for f in "$PLUGIN"/examples/*.js; do
  [ -e "$f" ] || continue
  examples+=("$(basename "$f" .js)")
done
if [ "${#examples[@]}" -eq 0 ]; then
  echo "FAIL refs.sh: no example films in $PLUGIN/examples/"
  exit 2
fi
if [ "$first" -eq 1 ]; then
  id="${examples[0]}"
  one "$id" "$id-clip.mp4" --only 1,2,3 "${build_flags[@]}"
else
  for id in "${examples[@]}"; do one "$id" "$id.mp4" "${build_flags[@]}"; done
fi
[ $fail -eq 0 ] && echo "refs: PASS  ($PROJ)" || echo "refs: FAIL  ($PROJ)"
exit $fail
