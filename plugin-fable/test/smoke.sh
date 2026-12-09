#!/usr/bin/env bash
# Smoke test: words unit test, motion test (set laws, kit maps, mid-beat lint, tie, carry, fable strip one / many /
# --moving, run journal), real test (figure and medium calls, textOnFigure, saidNotShown), look test, kit test, cue test, table test (L.table, when
# present), v3 cli test (series, profile, harvest, note, cold-run hygiene), install test (fable-install, triage), doctor, then new + plan + check (riso) + still
# on the template film in a throw-away project. Exits 0 when all pass. Needs Chrome; does not need ffmpeg or the voice.
# About 2 minutes.
set -u
export FABLE_VOICE_PROVIDER=kokoro
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN="$(dirname "$HERE")"
FABLE="$PLUGIN/bin/fable"
BASE="${FABLE_TMP:-${TMPDIR:-/tmp}}"
mkdir -p "$BASE"
PROJ="$(mktemp -d "$BASE/fable-smoke-XXXXXX")"
MARK="$PROJ/.mark"; touch "$MARK"
trap 'rm -rf "$PROJ"' EXIT
fail=0
step() { local name="$1"; shift; local t0=$SECONDS out code; out="$("$@" 2>&1)"; code=$?; printf '%-28s exit %s  %ss\n' "$name" "$code" "$((SECONDS - t0))"; LAST="$out"; return $code; }

step "words test" node "$PLUGIN/test/words.test.mjs" || { echo "$LAST"; fail=1; }
step "voice-teaching test" node "$PLUGIN/test/voice-teaching.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
step "voice-providers test" node "$PLUGIN/test/voice-providers.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
step "motion test" node "$PLUGIN/test/motion.test.mjs" || { echo "$LAST"; fail=1; }
step "real test" node "$PLUGIN/test/real.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
if step "look test" node "$PLUGIN/test/look.test.mjs"; then
  echo "$LAST" | tail -n 1
else
  echo "$LAST"; fail=1
fi
if step "kit test" node "$PLUGIN/test/kit.test.mjs"; then
  echo "$LAST" | tail -n 1
else
  echo "$LAST"; fail=1
fi
step "cue test" node "$PLUGIN/test/cue.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
if [ -f "$PLUGIN/test/table.test.mjs" ]; then
  step "table test" node "$PLUGIN/test/table.test.mjs" || { echo "$LAST"; fail=1; }
  echo "$LAST" | tail -n 1
else
  echo "table test                   skipped (no test/table.test.mjs)"
fi
step "v3 cli test" node "$PLUGIN/test/v3-cli.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
step "install test" node "$PLUGIN/test/install.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
step "stale test" node "$PLUGIN/test/stale.test.mjs" || { echo "$LAST"; fail=1; }
echo "$LAST" | tail -n 1
step "doctor" "$FABLE" doctor; code=$?
if [ $code -ne 0 ]; then
  echo "$LAST" | grep -q '^ok      chrome' || { echo "$LAST"; fail=1; }      # voice / ffmpeg may be missing: still fine here
fi
step "new smoke" "$FABLE" new smoke --dir "$PROJ" || { echo "$LAST"; fail=1; }
step "new refuses overwrite" "$FABLE" new smoke --dir "$PROJ" && { echo "new overwrote a film"; fail=1; }
step "plan smoke" "$FABLE" plan smoke --dir "$PROJ" || { echo "$LAST"; fail=1; }
echo "$LAST" | grep -q '^plan smoke: 3 shots, 5 beats' || { echo "plan totals line missing"; echo "$LAST"; fail=1; }
step "check smoke" "$FABLE" check smoke --dir "$PROJ" || { echo "$LAST"; fail=1; }
echo "$LAST" | grep -q '^check: 5 ok, 0 allow, 0 fail' || { echo "check totals wrong"; echo "$LAST"; fail=1; }
for f in sheet-1.png script.md run.jsonl stills/shot-02-b3.png stills/shot-01-b1.png; do
  [ -s "$PROJ/out/smoke/$f" ] || { echo "missing out/smoke/$f"; fail=1; }
done
step "still smoke 2.2" "$FABLE" still smoke 2.2 --dir "$PROJ" || { echo "$LAST"; fail=1; }
[ -s "$PROJ/out/smoke/stills/still-02-b2.png" ] || { echo "missing still"; fail=1; }
step "--look rejected (exit 2)" "$FABLE" check smoke --look riso --dir "$PROJ"; [ $? -eq 2 ] || { echo "--look did not exit 2"; fail=1; }
echo "$LAST" | grep -q 'one look only' || { echo "--look message wrong"; echo "$LAST"; fail=1; }
step "unknown command (exit 2)" "$FABLE" nope; [ $? -eq 2 ] || { echo "unknown command did not exit 2"; fail=1; }
# nothing written inside the plugin folder
new="$(find "$PLUGIN" -newer "$MARK" -type f 2>/dev/null | head -5)"
[ -z "$new" ] || { echo "written inside the plugin: $new"; fail=1; }
[ $fail -eq 0 ] && echo "smoke: PASS" || echo "smoke: FAIL"
exit $fail
