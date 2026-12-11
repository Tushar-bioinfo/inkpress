#!/usr/bin/env bash
# Regression test suite covering FIXLIST items (under 2 min). Uses a temp project dir under $FABLE_TMP or /tmp.
set -u
export FABLE_VOICE_PROVIDER=kokoro
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN="$(dirname "$HERE")"
FABLE="$PLUGIN/bin/fable"
BASE="${FABLE_TMP:-${TMPDIR:-/tmp}}"
mkdir -p "$BASE"
PROJ="$(mktemp -d "$BASE/fable-regress-XXXXXX")"
MARK="$PROJ/.mark"; touch "$MARK"
trap 'rm -rf "$PROJ"' EXIT
mkdir -p "$PROJ/films"
fail=0
pass=0

run() {
  local name="$1" want="$2"; shift 2
  local t0=$SECONDS out code
  out="$("$@" 2>&1)"
  code=$?
  LAST="$out"
  if [ "$code" -eq "$want" ]; then
    pass=$((pass + 1))
    printf 'OK   %-32s exit %s (%ss)\n' "$name" "$code" "$((SECONDS - t0))"
    return 0
  else
    fail=$((fail + 1))
    printf 'FAIL %-32s exit %s want %s (%ss)\n' "$name" "$code" "$want" "$((SECONDS - t0))"
    echo "$out" | head -n 10
    return 1
  fi
}

must_grep() {
  local name="$1" pat="$2"
  if echo "$LAST" | grep -qE -- "$pat"; then return 0; fi
  fail=$((fail + 1))
  echo "FAIL $name: grep /$pat/ missed in:"
  echo "$LAST" | head -n 10
  return 1
}

# M5: strict flag parser
run "M5 --bogus=123"       2 "$FABLE" plan x --bogus=123 --dir "$PROJ"
run "M5 --verbose=false"   2 "$FABLE" plan x --verbose=false --dir "$PROJ"
run "M5 -x"                2 "$FABLE" plan x -x --dir "$PROJ"
run "M5 --look"            2 "$FABLE" check x --look riso --dir "$PROJ"
run "M5 --voice"           2 "$FABLE" voice x --voice af_heart --dir "$PROJ"

# M6: numeric flag validation
run "M6 --workers abc"     2 "$FABLE" check x --workers abc --dir "$PROJ"
run "M6 --crf abc"         2 "$FABLE" build x --crf abc --dir "$PROJ"
run "M6 --p abc"           2 "$FABLE" still x s1 --p abc --dir "$PROJ"
run "M6 --p 1.5"           2 "$FABLE" still x s1 --p 1.5 --dir "$PROJ"

# M17: title escaping + newline stripping
run "M17 new title" 0 "$FABLE" new m17 --title $'A\n$&\'\\B' --dir "$PROJ"
run "M17 plan m17"  0 "$FABLE" plan m17 --dir "$PROJ"

# L4: proof.mjs clock rounding 59.967 -> 1:00.0
node --input-type=module -e "
import { pickMoments } from '${PLUGIN}/kit/tools/proof.mjs';
const beats = Array.from({length: 8}, (_, m) => ({ m, start: m === 7 ? 0 : m * 0.1, dur: 120, set: m === 7 ? [{ key: 'k', over: 59.967 / 0.85 }] : [{ key: 'k', over: 0.2 }] }));
const out = pickMoments([{ i: 0, beats }], [3600], [0], 8);
const last = out[out.length - 1];
if (last.time !== '1:00.0') { console.error('got', last.time); process.exit(1); }
console.log('OK   L4 clock(59.967)               ->', last.time);
" || { echo "FAIL L4 clock(59.967)"; fail=$((fail + 1)); }
pass=$((pass + 1))

# L6 & Suspect 3: doctor uses PATH CHROME_PATH and node >= 22, usage shows --crf and -clip.mp4
CHROME_PATH=google-chrome run "S3 doctor bare CHROME_PATH" 0 "$FABLE" doctor
run "L6 usage" 0 "$FABLE" --help
must_grep "L6 usage has --crf" '--crf'
must_grep "L6 usage has -clip.mp4" '-clip\.mp4'

# H1a: fake chrome death -> exit 2, 1 error line
cat << 'EOF' > "$PROJ/fake-chrome.sh"
#!/usr/bin/env bash
exit 1
EOF
chmod +x "$PROJ/fake-chrome.sh"
cat << 'EOF' > "$PROJ/films/h1die.js"
Fable.film({ id: 'h1die', name: 'Die', shots: [{ id: 's1', card: true, say: 'Hello world.', draw: (S) => Fable.look.card(S, ['Hi']) }] });
EOF
CHROME_PATH="$PROJ/fake-chrome.sh" run "H1 chrome exits -> exit 2" 2 "$FABLE" plan h1die --dir "$PROJ"
[ "$(echo "$LAST" | wc -l)" -eq 1 ] || { echo "FAIL H1 lines > 1"; fail=$((fail + 1)); }

# H1b: top-level infinite loop -> timeout -> exit 2
cat << 'EOF' > "$PROJ/films/h1loop.js"
while (true) {}
EOF
FABLE_GOTO_MS=2000 run "H1 infinite loop -> exit 2" 2 "$FABLE" plan h1loop --dir "$PROJ"
must_grep "H1 timeout fix:" 'timeout.*fix:'

# H2: build lock -> exit 2
mkdir -p "$PROJ/out/h1die"
echo "$$" > "$PROJ/out/h1die/.lock"
run "H2 build lock -> exit 2" 2 "$FABLE" build h1die --dir "$PROJ"
must_grep "H2 lock msg" 'another fable run is building h1die'
rm -f "$PROJ/out/h1die/.lock"

# H5: throw after Fable.film -> exit 1
cat << 'EOF' > "$PROJ/films/h5throw.js"
Fable.film({ id: 'h5throw', name: 'Throw', shots: [{ id: 's1', card: true, say: 'Hello world.', draw: (S) => Fable.look.card(S, ['Hi']) }] });
throw new Error('boom after film');
EOF
run "H5 post-film throw -> exit 1" 1 "$FABLE" plan h5throw --dir "$PROJ"
must_grep "H5 error text" 'boom after film'

# H6: unknown fields on film / shot / shorthand / beat
cat << 'EOF' > "$PROJ/films/h6bad.js"
Fable.film({ id: 'h6bad', name: 'Bad', shots: [{ id: 's1', card: true, focuses: 'a', say: 'Hello world.', draw: (S) => Fable.look.card(S, ['Hi']) }] });
EOF
run "H6 unknown shorthand field" 1 "$FABLE" plan h6bad --dir "$PROJ"
must_grep "H6 suggests focus" 'unknown shot field "focuses".*did you mean "focus"'

cat << 'EOF' > "$PROJ/films/h6film.js"
Fable.film({ id: 'h6film', namee: 'Bad', shots: [{ id: 's1', card: true, say: 'Hello world.', draw: (S) => Fable.look.card(S, ['Hi']) }] });
EOF
run "H6 unknown film field" 1 "$FABLE" plan h6film --dir "$PROJ"
must_grep "H6 suggests name" 'unknown film field "namee".*did you mean "name"'

# L5: duplicate film id
cat << 'EOF' > "$PROJ/films/l5dup.js"
Fable.film({ id: 'l5dup', name: 'A', shots: [{ id: 's1', card: true, say: 'Hello world.', draw: (S) => Fable.look.card(S, ['Hi']) }] });
Fable.film({ id: 'l5dup', name: 'B', shots: [{ id: 's1', card: true, say: 'Hello world.', draw: (S) => Fable.look.card(S, ['Hi']) }] });
EOF
run "L5 duplicate id" 1 "$FABLE" plan l5dup --dir "$PROJ"
must_grep "L5 duplicate msg" 'duplicate film id "l5dup"'

# M7: empty / unknown --only -> exit 2
run "M7 --only ,,," 2 "$FABLE" check h1die --only ",,," --dir "$PROJ"
must_grep "M7 lists valid ids" 'valid: s1'
run "M7 --only nope" 2 "$FABLE" check h1die --only nope --dir "$PROJ"

# H7: check --only writes sheet-only-1.png without touching sheet-1.png
cat << 'EOF' > "$PROJ/films/h7sh.js"
function card(t) { return (S) => Fable.look.card(S, [t, 'second', 'third']); }
Fable.film({ id: 'h7sh', name: 'H7', shots: [
  { id: 's1', card: true, say: 'First shot here.', draw: card('First') },
  { id: 's2', card: true, say: 'Second shot here.', draw: card('Second') },
] });
EOF
run "H7 full check" 0 "$FABLE" check h7sh --dir "$PROJ"
h_before="$(sha256sum "$PROJ/out/h7sh/sheet-1.png" | awk '{print $1}')"
run "H7 --only s1" 0 "$FABLE" check h7sh --only s1 --dir "$PROJ"
[ -s "$PROJ/out/h7sh/sheet-only-1.png" ] || { echo "FAIL H7 missing sheet-only-1.png"; fail=$((fail + 1)); }
h_after="$(sha256sum "$PROJ/out/h7sh/sheet-1.png" | awk '{print $1}')"
[ "$h_before" = "$h_after" ] || { echo "FAIL H7 modified sheet-1.png"; fail=$((fail + 1)); }

# H3 + H4: voice 0-byte wav recovery + speed staleness
if "$FABLE" doctor | grep -q '^ok      model'; then
  cat << 'EOF' > "$PROJ/films/h34.js"
Fable.film({ id: 'h34', name: 'Voice', speed: 0.9, shots: [
  { id: 's1', card: true, say: 'Short voice test.', draw: (S) => Fable.look.card(S, ['Voice', 'test', 'card']) }
] });
EOF
  run "H3 initial voice" 0 "$FABLE" voice h34 --dir "$PROJ"
  wav="$(ls "$PROJ/out/h34/audio/"*.wav | head -n 1)"
  : > "$wav"
  run "H3 0-byte wav recovery" 0 "$FABLE" voice h34 --dir "$PROJ"
  [ "$(stat -c%s "$wav")" -gt 44 ] || { echo "FAIL H3 wav still <= 44 bytes"; fail=$((fail + 1)); }
  sed -i 's/speed: 0.9/speed: 1.1/' "$PROJ/films/h34.js"
  run "H4 speed stale check" 0 "$FABLE" check h34 --dir "$PROJ"
  must_grep "H4 stale reported" '1 stale: run fable voice'
fi

# M13 + T1 + T2 + M15 + M9 + M10 + M11 + M12 + L1 + L3
cat << 'EOF' > "$PROJ/films/reg-allow.js"
Fable.film({
  id: 'reg-allow', name: 'Allow', allow: 'tooSmall',
  shots: [
    { id: 's1', scene: 'a', say: 'Tiny box allowed globally.', draw: (S, c) => {
      c.part('p', () => Fable.look.block(S, 920, 500, 80, 80, { color: 'a2' }));
    }, show: 'p', focus: 'p' }
  ]
});
EOF
run "M13 film string allow check" 0 "$FABLE" check reg-allow --dir "$PROJ"
must_grep "M13 check 1 allow" 'check: 0 ok, 1 allow, 0 fail'
must_grep "T4 allow summary line" '^allow: 01\.1 tooSmall'

cat << 'EOF' > "$PROJ/films/reg-t1.js"
Fable.film({
  id: 'reg-t1', name: 'T1',
  shots: [
    { id: 'big', scene: 'f', say: 'Big formula term passes.', show: 'eq', focus: 'eq', draw: (S, c) => {
      c.part('eq', () => Fable.look.eq(S, 'x^2', 960, 540, { size: 110 }));
    } },
    { id: 'tiny', scene: 's', say: 'Tiny box without big text fails.', show: 'bx', focus: 'bx', draw: (S, c) => {
      c.part('bx', () => Fable.look.block(S, 935, 515, 50, 50, { color: 'a2' }));
    } }
  ]
});
EOF
run "T1 96px passes, tiny is a hint" 0 "$FABLE" check reg-t1 --dir "$PROJ"
must_grep "T1 hint fix text" '02\.1 tiny WARN tooSmall.*draw it 96\+ px'
echo "$LAST" | grep -q '01\.1 big [A-Z]* tooSmall' && { echo "FAIL T1 big formula failed tooSmall"; fail=$((fail + 1)); }

cat << 'EOF' > "$PROJ/films/reg-rules.js"
function drawRules(S, c) {
  var L = Fable.look;
  c.part('a', () => L.block(S, 200, 200, 200, 200, { color: 'a1' }));
  c.part('b', () => L.block(S, 860, 200, 200, 200, { color: 'a2' }));
  c.part('c', () => L.block(S, 1520, 200, 200, 200, { color: 'a2' }));
  c.part('old', () => L.label(S, 'OLD', 960, 540, { size: 60 }));
  c.part('new', () => L.label(S, 'NEW', 960, 540, { size: 60 }));
  c.part('cut', () => L.label(S, 'EDGE', 1880, 700, { size: 60 }));
  c.part('line', () => {
    L.line(S, 500, 820, 1420, 820, { color: 'a2', w: 'data', lint: true });
    L.label(S, 'CROSS', 960, 820, { size: 48 });
  });
}
Fable.film({
  id: 'reg-rules', name: 'Rules',
  shots: [
    { id: 'card', card: true, say: 'Testing all plan and frame rules.', draw: (S) => Fable.look.card(S, ['Rule', 'check', 'suite']) },
    { id: 'alllit', scene: 's1', draw: drawRules, allow: ['tooSmall', 'offCentre'], beats: [
      { say: 'Three parts all lit warns noFocus.', show: ['a', 'b', 'c'] },
      { say: 'Missing camera warns only here.', cam: { on: 'nope' } },
      { say: 'Wide camera stops missing warning.', cam: 'wide', allow: 'noLean' },
    ] },
    { id: 'overlap', scene: 's2', draw: drawRules, allow: ['tooSmall'], beats: [
      { say: 'Show old first.', show: 'old', focus: 'old', cam: { on: [960, 540], z: 1 } },
      { say: 'Swap old and new without false overlap.', hide: 'old', show: 'new', focus: 'new', allow: 'noLean' },
      { say: 'Allowed offStage still catches cutText.', hide: 'new', show: 'cut', focus: 'cut', allow: ['offStage'], cam: 'wide' },
      { say: 'Long line hits text at zoom.', hide: 'cut', show: 'line', focus: 'line', cam: { on: 'line', z: 3 } },
      { say: 'Off center low zoom fails sceneEnd.', cam: { on: [100, 100], z: 1 } },
    ] }
  ]
});
EOF
run "T2+M15+M9+M10+M11+M12+L3 check" 1 "$FABLE" check reg-rules --dir "$PROJ"
must_grep "T2 allowMany" 'film WARN allowMany.*allow is for one deliberate exception: fix the layout instead'
must_grep "M15 noFocus text" '02\.1.*alllit WARN noFocus.*3\+ parts visible and all lit: add focus'
[ "$(echo "$LAST" | grep -c 'noFocus')" -eq 1 ] || { echo "FAIL M15 duplicated noFocus"; fail=$((fail + 1)); }
echo "$LAST" | grep -q '03\.2 overlap FAIL textOverlap' && { echo "FAIL M9 false textOverlap on hide/show"; fail=$((fail + 1)); }
must_grep "M10 cutText with allowed offStage" '03\.3 overlap FAIL cutText'
must_grep "M11 textOnLine segment vs box" '03\.4 overlap FAIL textOnLine'
[ "$(echo "$LAST" | grep -c 'camMissing')" -eq 1 ] || { echo "FAIL M12 sticky camMissing"; fail=$((fail + 1)); }
echo "$LAST" | grep -q 'sceneEnd' && { echo "FAIL A1 sceneEnd still fires"; fail=$((fail + 1)); } || { echo "OK   A1 sceneEnd removed"; pass=$((pass + 1)); }
[ "$(echo "$LAST" | wc -l)" -le 40 ] || { echo "FAIL M16 check > 40 lines"; fail=$((fail + 1)); }

# M8: still --p skips lint and exits 0
run "M8 still --p no lint" 0 "$FABLE" still reg-t1 tiny.1 --p 0.5 --dir "$PROJ"
[ -s "$PROJ/out/reg-t1/stills/still-02-b1-p0.5.png" ] || { echo "FAIL M8 missing still-02-b1-p0.5.png"; fail=$((fail + 1)); }

# A7: lens part bbox sealed (L.lens + L.figure + L.within + L.texture via Z.pose)
cat << 'EOF' > "$PROJ/films/reg-a7.js"
(function () {
  var G = Fable.geo;
  function drawTower(S, pose) {
    var L = Fable.look;
    return L.figure(S, 'tower', pose, function (P) {
      var body = P(G.rect(-60, -310, 120, 620, 20));
      L.path(S, body, { fill: 'a1', stroke: false });
      L.within(S, body, function () {
        L.path(S, P([[-60, -140], [60, -140]]), { color: 'a2', w: P.len(8) });
        L.texture(S, body, 'grain', { angle: 90, color: 'paper' });
      });
      L.texture(S, body, 'hatch', { angle: 30, color: 'a2' });
    });
  }
  Fable.film({
    id: 'reg-a7', name: 'A7 Lens Seal',
    shots: [
      { id: 'card', card: true, say: 'Lens sealing check.', draw: function (S) { Fable.look.card(S, ['Lens', 'seal']); } },
      { id: 'zoom', scene: 's1', draw: function (S, c) {
        var L = Fable.look, towerPose = { x: 560, y: 570, k: 1, turn: 0 };
        c.part('tower', function () { drawTower(S, towerPose); });
        c.part('lens', function () {
          L.lens(S, { at: [560, 420], r: 30, to: [1260, 520], R: 250, w: 8 }, function (Z) {
            drawTower(S, Z.pose(towerPose));
          });
        });
      }, beats: [
        { say: 'One tall tower and its lens.', show: ['tower', 'lens'], focus: 'lens', cam: 'wide' },
        { say: 'Close look inside the lens.', focus: 'lens', cam: { on: 'lens', z: 1.35 } }
      ] }
    ]
  });
})();
EOF
run "A7 lens seal check" 0 "$FABLE" check reg-a7 --dir "$PROJ"
must_grep "A7 0 fail" '^check: 3 ok, 0 allow, 0 fail'
if echo "$LAST" | grep -q 'offCentre'; then
  echo "FAIL A7 offCentre warning"; fail=$((fail + 1))
else
  echo "OK   A7 no offCentre warning"; pass=$((pass + 1))
fi
if PROJ_DIR="$PROJ" PLUGIN_DIR="$PLUGIN" node --input-type=module -e '
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const { launch } = await import(pathToFileURL(join(process.env.PLUGIN_DIR, "kit", "tools", "chrome.mjs")).href);
const T = await import(pathToFileURL(join(process.env.PLUGIN_DIR, "kit", "tools", "film.mjs")).href);
const b = await launch();
try {
  const { pg } = await T.loadFilm(b, T.filmPaths(process.env.PROJ_DIR, "reg-a7"), { silent: true });
  const res = await pg.eval(`(function () {
    var b0 = Fable.filmShot("reg-a7", "zoom", "riso", null, { beat: 0 });
    var b1 = Fable.filmShot("reg-a7", "zoom", "riso", null, { beat: 1 });
    return { box: b0.box, cam: b1.cam };
  })()`);
  const okBox = res.box && res.box[3] <= 2 * 250 + 8;
  const okCam = res.cam && res.cam[2] === 1.35 && Math.abs(res.cam[0] - 1020) <= 15 && Math.abs(res.cam[1] - 520) <= 15;
  if (!okBox || !okCam) { console.error("FAIL A7 bbox/cam:", JSON.stringify(res)); process.exit(1); }
  console.log("OK   A7 lens bbox & cam              ->", JSON.stringify(res));
} finally { await b.close(); }
'; then
  pass=$((pass + 1))
else
  fail=$((fail + 1))
fi

# A1/A3/A9: axis cutText on camera lean and x.at: 'under'
cat << 'EOF' > "$PROJ/films/reg-axis.js"
(function () {
  function drawChart(S, c, box, xAt) {
    var L = Fable.look, xOpt = { dom: [0, 10], ticks: [0, 5, 10], label: 'time in months' };
    if (xAt) xOpt.at = xAt;
    c.part('axes', function () {
      L.axes(S, box, { x: xOpt, y: { dom: [0, 10], ticks: [0, 5, 10], label: 'count' } });
    });
    c.part('bars', function () {
      L.block(S, 500, 560, 160, 260, { color: 'a1' });
      L.block(S, 820, 360, 160, 460, { color: 'a2' });
      L.block(S, 1140, 480, 160, 340, { color: 'a1' });
    });
  }
  Fable.film({
    id: 'reg-axis', name: 'Axis Framing',
    shots: [
      { id: 'card', card: true, say: 'Axis framing check.', draw: function (S) { Fable.look.card(S, ['Axis', 'framing']); } },
      { id: 'dimlean', scene: 's1', draw: function (S, c) { drawChart(S, c, { x: 260, y: 240, w: 1200, h: 580 }); }, beats: [
        { say: 'Dimmed axes while zoomed on bars.', show: ['axes', 'bars'], focus: 'bars', cam: { on: 'bars', z: 1.5 } }
      ] },
      { id: 'litlean', scene: 's2', draw: function (S, c) { drawChart(S, c, { x: 260, y: 240, w: 1200, h: 580 }); }, beats: [
        { say: 'Lit axes while zoomed fail cut text.', show: ['axes', 'bars'], focus: ['axes', 'bars'], cam: { on: 'bars', z: 1.5 }, allow: ['offStage'] }
      ] },
      { id: 'wideedge', scene: 's3', draw: function (S, c) { drawChart(S, c, { x: 260, y: 240, w: 1440, h: 580 }); }, beats: [
        { say: 'Wide lit axis label past edge.', show: ['axes', 'bars'], focus: ['axes', 'bars'], cam: 'wide' },
        { say: 'Wide dimmed axis label past edge.', focus: 'bars', cam: 'wide' }
      ] },
      { id: 'under', scene: 's4', draw: function (S, c) { drawChart(S, c, { x: 260, y: 240, w: 1440, h: 580 }, 'under'); }, beats: [
        { say: 'Wide chart with label under axis.', show: ['axes', 'bars'], focus: ['axes', 'bars'], cam: 'wide' }
      ] }
    ]
  });
})();
EOF
run "A1/A3/A9 dimlean + under pass" 0 "$FABLE" check reg-axis --only dimlean,under --dir "$PROJ"
must_grep "A1/A3/A9 2 ok 0 fail" '^check: 2 ok, 0 allow, 0 fail'
run "A1/A3/A9 litlean + wideedge fail" 1 "$FABLE" check reg-axis --only litlean,wideedge --dir "$PROJ"
must_grep "A1/A3 litlean cutText axis hint" "03\\.1 litlean FAIL cutText .*\\| fix: axis text past the edge:.*x\\.at: 'under'"
must_grep "A1/A9 wideedge offStage axis hint" "04\\.1 wideedge FAIL offStage .*\\| fix: axis text past the edge:.*x\\.at: 'under'"
must_grep "A1/A9 wideedge cutText axis hint" "04\\.2 wideedge FAIL cutText .*\\| fix: axis text past the edge:.*x\\.at: 'under'"

# C15: short-beat (~1.2 s) c.now motion listed by fable strip --moving; reveal-fade-only NOT listed
cat << 'EOF' > "$PROJ/films/reg-c15.js"
(function () {
  Fable.film({
    id: 'reg-c15', name: 'C15 Short Beat Moving', pace: 'legacy',
    allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean'],
    shots: [
      { id: 'card', card: true, say: 'Short beat strip check.', draw: function (S) { Fable.look.card(S, ['Short', 'motion']); } },
      { id: 'shortnow', scene: 's1', draw: function (S, c) {
        var L = Fable.look;
        c.part('base', function () { L.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
        c.part('flow', function () { L.flow(S, [[[720, 540], [1600, 540]]], { t: c.now, speed: 240, color: 'a1' }); });
      }, beats: [
        { say: 'Here is the base shape.', show: 'base', focus: 'base' },
        { say: 'Go.', pause: 0.16, show: 'flow', focus: 'flow' },
        { say: 'Now the picture stays still.', hide: 'flow', focus: 'base' }
      ] },
      { id: 'shortfade', scene: 's2', draw: function (S, c) {
        var L = Fable.look;
        c.part('base', function () { L.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
        c.part('fade', function () { L.block(S, 920, 340, 300, 300, { color: 'a1', seed: 'f' }); });
      }, beats: [
        { say: 'Here is the base shape.', show: 'base', focus: 'base' },
        { say: 'Go.', pause: 0.16, show: 'fade', focus: 'fade' },
        { say: 'Now the picture stays still.', hide: 'fade', focus: 'base' }
      ] },
      { id: 'shortper', scene: 's3', draw: function (S, c) {
        var L = Fable.look;
        c.part('base', function () { L.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
        c.part('pulse', function () {
          var x = 820 + Math.sin(c.now * 2 * Math.PI / 0.37) * 180;
          L.block(S, x, 440, 140, 140, { color: 'a1', seed: 'p' });
        });
      }, beats: [
        { say: 'Here is the base shape.', show: 'base', focus: 'base' },
        { say: 'Go.', pause: 0.16, show: 'pulse', focus: 'pulse' },
        { say: 'Now the picture stays still.', hide: 'pulse', focus: 'base' }
      ] }
    ]
  });
})();
EOF
run "C15 strip --moving short beat" 0 "$FABLE" strip reg-c15 --moving --dir "$PROJ"
must_grep "C15 lists shortnow beat 2 by c.now" 'strip-shortnow\.png.*beat 2 of shot shortnow, moves by c\.now'
must_grep "C15 lists 0.37s-periodic shortper" 'strip-shortper\.png.*beat 2 of shot shortper, moves by c\.now'
if echo "$LAST" | grep -q 'shortfade'; then
  echo "FAIL C15 listed shortfade"; fail=$((fail + 1))
else
  echo "OK   C15 shortfade not listed"; pass=$((pass + 1))
fi
[ -s "$PROJ/out/reg-c15/strip-moving.png" ] && [ -s "$PROJ/out/reg-c15/strip-shortnow.png" ] && [ -s "$PROJ/out/reg-c15/strip-shortper.png" ] || { echo "FAIL C15 missing strip output"; fail=$((fail + 1)); }
[ ! -e "$PROJ/out/reg-c15/strip-shortfade.png" ] || { echo "FAIL C15 created strip-shortfade.png"; fail=$((fail + 1)); }

# Cue: Fitted Plate attention system, strict 1-underline rule, table/region washes, mixed cross-fades, cueMissing fails
run "cue test" 0 node "$PLUGIN/test/cue.test.mjs"

# Cleanliness check: nothing written inside plugin-fable
new="$(find "$PLUGIN" -newer "$MARK" -type f 2>/dev/null | head -5)"
[ -z "$new" ] || { echo "FAIL written inside plugin: $new"; fail=$((fail + 1)); }

echo "regress: $pass pass, $fail fail"
[ $fail -eq 0 ]
