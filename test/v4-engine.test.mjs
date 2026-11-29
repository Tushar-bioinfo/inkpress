import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../tools/lint.mjs';
import { lintLesson, loadLessonInput } from '../cli/lesson-lint.mjs';
import { buildClassHtml } from '../cli/lesson.mjs';
import { loadKit } from '../cli/kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadEngineVm(files = ['engine/tokens.js', 'engine/riso.js', 'engine/looks.js', 'engine/ink.js', 'engine/fx.js', 'engine/tiles.js', 'engine/tiles-bio.js']) {
  const ctx = vm.createContext({
    Ink: {},
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, RegExp, Error,
    console: { log() {}, warn() {}, error() {} },
  });
  ctx.globalThis = ctx;
  for (const rel of files) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return ctx;
}

test('engine/riso.js: exports Ink.riso/RisoPens, dark night shadow/plotFill fixes, deterministic helpers, zero Math.random', () => {
  const src = read('engine/riso.js');
  assert.ok(!/\bMath\.random\s*\(/.test(src), 'engine/riso.js must not call Math.random()');

  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js']);
  const R = ctx.Ink.riso;
  assert.ok(R && ctx.RisoPens === R, 'Ink.riso and RisoPens exported');

  const rose = ctx.Ink.tokens.palettes.rose;
  const night = ctx.Ink.tokens.palettes.night;
  assert.equal(night.paper, '#15122B');
  assert.equal(night.c1, '#6880F1');
  assert.equal(night.c3, '#F8348D');

  // Dark plateShadow must use deep indigo-black #070512, never bright c4 (#B95AF7)
  const shDark = R.boxShadow({ x: 100, y: 100, w: 400, h: 300 }, 11, night);
  assert.ok(shDark.body.includes(R.DEEP), 'dark boxShadow uses deep indigo-black');
  assert.ok(!shDark.body.includes(night.c4), 'dark boxShadow must not use bright c4 lavender');

  // Light boxShadow keeps c4 plate tint
  const shLight = R.boxShadow({ x: 100, y: 100, w: 400, h: 300 }, 11, rose);
  assert.ok(shLight.body.includes(rose.c4), 'light boxShadow uses rose c4');

  // Dark stock base must stay dark (never mix #FBF7EE light cream)
  assert.notEqual(R.stockBase(night).toUpperCase(), '#FBF7EE');
  const sbDark = R.hex2rgb(R.stockBase(night));
  assert.ok((sbDark[0] + sbDark[1] + sbDark[2]) / 3 < 80, 'dark stockBase remains deep dark');

  // Deterministic cell + blobPts + spreadTicks + placeLabel
  const pts1 = R.blobPts(200, 200, 14, 77, 10);
  const pts2 = R.blobPts(200, 200, 14, 77, 10);
  assert.deepEqual(pts1, pts2, 'blobPts deterministic');
  const c1 = R.cell(pts1, rose.c1, rose, { seed: 77, clipId: 'c_test' });
  const c2 = R.cell(pts1, rose.c1, rose, { seed: 77, clipId: 'c_test' });
  assert.equal(c1.body, c2.body, 'cell output deterministic');
  assert.ok(c1.body.includes('data-k="crayon"') && c1.body.includes('data-k="line"'));

  const spread = R.spreadTicks([{ pos: 100 }, { pos: 105 }], 28, 80, 300);
  assert.ok(spread[1].at - spread[0].at >= 27.9, 'spreadTicks enforces minGap');

  const pt = R.placeLabel({ at: [200, 200], w: 60, h: 30, avoid: { boxes: [{ x: 210, y: 150, w: 80, h: 80 }] } });
  assert.equal(pt.length, 2);
});

test('tokens.json, tokens.js, and looks.js keep rose + night Candidate A hexes and V4 type scale', () => {
  const json = JSON.parse(read('engine/tokens.json'));
  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js', 'engine/looks.js']);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.Ink.tokens.palettes)), json.palettes);
  assert.deepEqual(json.type.companionEq, [60, 72]);
  assert.deepEqual(json.type.outsideLabel, [34, 36]);
  assert.deepEqual(json.type.handNote, [36, 38]);

  const night = ctx.Ink.palette('night');
  assert.equal(night.paper, '#15122B');
  // V5 W5-P2A night pick "R1 order · AA-lifted" (gemini-v1/v5-redesign/reviews/w5-p2-palettes-glow/PICK.md)
  assert.equal(night.c1, '#6880F1');
  assert.equal(night.c2, '#4CC9F0');
  assert.equal(night.c3, '#F8348D');
  assert.equal(night.c4, '#B95AF7');
  assert.deepEqual([night.cat1, night.cat2, night.cat3, night.cat4], ['#F8348D', '#6880F1', '#4CC9F0', '#B95AF7']);
  assert.deepEqual([night.paper, night.paper2, night.ink, night.mute], ['#15122B', '#1F1A3D', '#F5EAD3', '#9D94BC']);
  const rose = ctx.Ink.palette('rose');
  assert.deepEqual([rose.c1, rose.c2, rose.c3, rose.c4], ['#6A4BA8', '#FF5FA2', '#C9A0FF', '#D9C2FF'], 'rose W1 4-pen palette');

  // plate.bg falls back cleanly in Node VM without canvas
  const fakeCtx = { save() {}, restore() {}, fillRect() {}, beginPath() {}, roundRect() {}, fill() {}, set fillStyle(_) {} };
  ctx.Ink.look('plate').bg(fakeCtx, night, () => 0.5, { seed: 3 });
});

test('engine/fx.js and engine/tiles-bio.js expose V4 FX/motion/detail APIs with zero raw hex or Math.random', () => {
  for (const rel of ['engine/fx.js', 'engine/tiles-bio.js']) {
    const src = read(rel);
    assert.ok(!/\bMath\.random\s*\(/.test(src), `${rel} must not use Math.random()`);
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), `${rel} must not contain raw hex`);
  }
  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js', 'engine/ink.js', 'engine/fx.js', 'engine/tiles.js', 'engine/tiles-bio.js']);
  const fxIds = ctx.Ink.fx.list().map((x) => x.id);
  for (const id of ['trace', 'travel', 'dock', 'lens', 'pop', 'pulse', 'gridWarp']) {
    assert.ok(fxIds.includes(id), `missing Ink.fx.${id}`);
  }
  assert.equal(typeof ctx.Ink.motion.E, 'object', 'missing Ink.motion.E');
  assert.equal(typeof ctx.Ink.motion.E.io, 'function', 'missing Ink.motion.E.io');
  for (const k of ['span', 'part', 'dock', 'lens', 'focus', 'timeline', 'travel', 'sweep', 'trace', 'warpStroke', 'gridWarp']) {
    assert.equal(typeof ctx.Ink.motion[k], 'function', `missing Ink.motion.${k}`);
  }
  for (const k of ['mito', 'receptor', 'synapse', 'ribosome', 'transcribeBubble']) {
    assert.equal(typeof ctx.Ink.detail[k], 'function', `missing Ink.detail.${k}`);
  }
});

test('lesson.html and cli/lesson.mjs buildClassHtml wire engine/riso.js and InkClassShell cleanly', () => {
  const lessonHtml = read('lesson.html');
  assert.ok(lessonHtml.includes('<script src="engine/riso.js"></script>'), 'lesson.html loads engine/riso.js');

  const loaded = loadLessonInput('lessons/dense-layer.js');
  assert.ok(loaded.ok, loaded.msg);
  const html = buildClassHtml({ spec: loaded.spec, jsSrc: loaded.jsSrc, look: 'plate', pal: 'rose' });
  assert.ok(html.includes('InkClassShell.mount'), 'class HTML mounts InkClassShell');
  assert.ok(html.includes('Ink.riso'), 'class HTML inlines engine/riso.js');
  const stripped = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const extRefs = [...stripped.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]).filter((u) => !/^data:|^#/i.test(u));
  assert.deepEqual(extRefs, [], 'class HTML has zero external src/href references');
});

test('tools/lint.mjs and cli/lesson-lint.mjs enforce V4 mechanical checks and stacked fractions', () => {
  const okSample = [{
    t: 0,
    probe: {
      minFont: 40,
      maxWords: 4,
      words: 1,
      outOfSafe: 0,
      textOverlap: 0,
      boxedText: 0,
      inkBox: { x: 300, y: 220, w: 1320, h: 640 },
      items: [
        { kind: 'label', str: 'Rate', size: 44, box: { x: 320, y: 240, w: 160, h: 52 } },
        { kind: 'math', tex: '\\dfrac{a}{b}', str: '\\dfrac{a}{b}', size: 80, box: { x: 800, y: 200, w: 120, h: 90 } },
      ],
      flatBodies: 0,
      flatCards: 0,
      unpenciledHand: 0,
      ungroundedPlots: 0,
      inlineSlashFractions: [],
    },
  }];
  const resOk = evaluate(okSample, { comp: 'static', dur: 0 });
  assert.equal(resOk.pass, true, `clean V4 probe passes: ${JSON.stringify(resOk.fails)}`);

  for (const badPatch of [
    { flatBodies: 2 },
    { flatCards: 1 },
    { unpenciledHand: 1 },
    { ungroundedPlots: 1 },
    { inlineSlashFractions: ['a / b'] },
  ]) {
    const s = structuredClone(okSample);
    Object.assign(s[0].probe, badPatch);
    const r = evaluate(s, { comp: 'static', dur: 0 });
    assert.equal(r.pass, false, `expected failure for ${JSON.stringify(badPatch)}`);
  }

  const resBad = lintLesson({
    id: 'bad-frac',
    data: { x: [[2]] },
    objects: { x: { kind: 'tensor', of: 'x', sym: 'a / b', role: 'bad', c: 'c1' } },
    beats: [{ name: 'only', shot: ['hero', 'x'], say: 'Check fraction.' }],
  });
  assert.ok(resBad.fails.some((f) => /fraction|slash/i.test(f.msg + ' ' + f.fix)), 'lesson-lint flags inline slash in sym');

  const resGood = lintLesson({
    id: 'good-frac',
    data: { x: [[2]] },
    objects: { x: { kind: 'tensor', of: 'x', sym: '\\dfrac{a}{b}', role: 'good', c: 'c1' } },
    beats: [{ name: 'only', shot: ['hero', 'x'], say: 'Check fraction.' }],
  });
  assert.equal(resGood.ok, true, `expected stacked \\dfrac sym to pass: ${JSON.stringify(resGood.fails)}`);
});

// ---------- V5 Wave 5 regressions (Waves 1-4 locked contracts) ----------

// Full engine in the kit VM (riso + ink + micro + cue + comp + fx + forms + comps), as fig.html loads it.
function loadV5Engine() {
  const { Ink, vmCtx } = loadKit({ includeLooks: true, includeParts: false });
  for (const rel of ['engine/ink.js', 'engine/parts.js']) vm.runInContext(read(rel), vmCtx, { filename: rel });
  return Ink;
}

// Call recorder stage: every listed S.* pen is recorded; S.g / S.dim / S.clip run their callback. Exposes S.cell,
// S.crayon and S.pip, so Ink.micro.isRiso(S) is true and the V4 code paths run (not the Node mock fallbacks).
const PENS = ['g', 'cell', 'crayon', 'pip', 'path', 'line', 'rect', 'circle', 'poly', 'dot', 'text', 'label', 'tag', 'tagBody',
  'math', 'val', 'num', 'issue', 'plotBox', 'focusGlow', 'bar', 'table', 'arrow', 'brace', 'clip', 'dim', 'focus', 'wedge', 'arc',
  'ring', 'part', 'sticker', 'axes', 'hand', 'note'];
function makeStage(Ink, { dark = false } = {}) {
  const calls = [];
  const base = { W: 1920, H: 1080, pal: Ink.palette(dark ? 'night' : 'rose'), dark, look: Ink.look('plate'), ctx: { minFont: 34 } };
  const S = new Proxy(base, {
    get(o, k) {
      if (k in o || typeof k === 'symbol' || !PENS.includes(k)) return o[k];
      return (...args) => {
        calls.push({ m: k, args });
        const fn = [...args].reverse().find((a) => typeof a === 'function');
        if (fn) return fn(S);
        if (['tag', 'label', 'text', 'math', 'val', 'num'].includes(k)) return { x: args[0] || 0, y: args[1] || 0, w: 80, h: 40, anchors: {} };
        return undefined;
      };
    },
  });
  const styles = () => calls.flatMap((c) => c.args.filter((a) => a && typeof a === 'object' && !Array.isArray(a)));
  return { S, calls, styles };
}

test('V5 riso: brush bold/dry retired from VARIANTS.brush and draw() falls back silently to sketch/soft', () => {
  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js']);
  const R = ctx.Ink.riso;
  const brush = Object.keys(R.VARIANTS.brush);
  assert.ok(!brush.includes('bold') && !brush.includes('dry'), `brush variants still expose bold/dry: ${brush}`);
  assert.ok(brush.includes('base') && brush.includes('fine'));
  const pts = [[100, 100], [220, 140], [340, 120], [460, 180]];
  const o = { paper: '#F4ECDD', c: '#2B1A4F', w: 3, seed: 11 };
  const soft = R.draw('sketch', 'soft', pts, { ...o });
  assert.ok(soft.length > 0);
  for (const v of ['bold', 'dry']) assert.equal(R.draw('brush', v, pts, { ...o }), soft, `brush.${v} must render exactly as sketch/soft`);
});

test('V5 focus: cue glow & spotlight are symmetric in rose and night (0.45 sibling dim, zero circles, zero filters)', () => {
  const Ink = loadV5Engine();
  const anchors = { 'a.b': { x: 400, y: 300, w: 200, h: 120 }, z: { x: 900, y: 300, w: 200, h: 120 } };
  for (const verb of ['glow', 'spotlight']) {
    const plan = Ink.cue.compile([[verb, 'a.b', { at: 0, dur: 0.4, until: 3 }]]);
    const states = [false, true].map((dark) => ({
      lit: Ink.cue.state(plan, 1.5, 'a.b', { dark }),
      sib: Ink.cue.state(plan, 1.5, 'z', { dark }),
    }));
    assert.deepEqual(states[0], states[1], `${verb}: rose and night cue states must match`);
    assert.ok(states[0].lit.live > 0.9 && states[0].lit.a === 1, `${verb}: target is lit`);
    if (verb === 'spotlight') assert.ok(Math.abs(states[0].sib.dim - 0.45) < 1e-6, `spotlight sibling dim 0.45, got ${states[0].sib.dim}`);
    for (const dark of [false, true]) {
      const st = makeStage(Ink, { dark });
      Ink.cue.overlay(st.S, plan, 1.5, anchors, { dark });
      assert.ok(st.calls.some((c) => c.m === 'focusGlow'), `${verb} (${dark ? 'night' : 'rose'}): overlay uses S.focusGlow`);
      assert.equal(st.calls.filter((c) => c.m === 'circle' || c.m === 'ring').length, 0, `${verb}: zero felt circles`);
      assert.ok(!/filter|drop-shadow|blur\(/.test(JSON.stringify(st.styles())), `${verb}: zero CSS/SVG filters`);
    }
  }
});

test('V5 micro: leader clamps its label inside `within` without crossing it; marker keeps box/underline and remaps circle', () => {
  const Ink = loadV5Engine();
  const st = makeStage(Ink);
  assert.equal(Ink.micro.isRiso(st.S), true, 'recorder stage takes the V4 path');
  Ink.micro.beginFrame(st.S);
  const W = { x: 100, y: 100, w: 1200, h: 800 };
  const ld = Ink.micro.leader(st.S, { x: 300, y: 300, w: 120, h: 100 }, [1880, 1060], { label: 'EPITHELIUM', within: W });
  assert.equal(ld.clamped, true, 'an out-of-bounds label is clamped');
  const P = { x: ld.labelBox.x - 14, y: ld.labelBox.y - 6, w: ld.labelBox.w + 28, h: ld.labelBox.h + 12 };
  assert.ok(P.x >= W.x && P.y >= W.y && P.x + P.w <= W.x + W.w && P.y + P.h <= W.y + W.h, `label pill ${JSON.stringify(P)} must sit inside within`);
  // Zero crossing: no sample along the shaft (excluding the landing end) falls inside the label pill.
  const inside = ([x, y]) => x > P.x + 1 && x < P.x + P.w - 1 && y > P.y + 1 && y < P.y + P.h - 1;
  for (let i = 1; i < ld.pts.length; i++) {
    const [a, b] = [ld.pts[i - 1], ld.pts[i]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      assert.ok(!inside([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), 'leader shaft crosses its own label');
    }
  }

  const box = { x: 200, y: 200, w: 220, h: 160 };
  for (const [kind, want] of [['box', 'box'], ['underline', 'underline'], ['circle', 'box'], ['bracket', 'underline'], ['corners', 'focus']]) {
    const sm = makeStage(Ink);
    assert.equal(Ink.micro.marker(sm.S, box, { kind }).kind, want, `marker ${kind} -> ${want}`);
    assert.equal(sm.calls.filter((c) => c.m === 'circle' || c.m === 'ring').length, 0, `marker ${kind}: never circles`);
    assert.ok(sm.styles().every((o) => !o.live), `marker ${kind}: always live 0`);
  }
});

test('V5 tile(table): zero tone/dots/hatch behind row text for every hl mode (toneBehindText === 0)', () => {
  const Ink = loadV5Engine();
  const data = { cols: ['run', 'n', 'ms'], rows: [['a', 12, 4.2], ['b', 18, 3.1], ['c', 9, 5.8]], lit: 1, cut: [2] };
  for (const hl of ['plate', 'band', 'ledger']) {
    const st = makeStage(Ink);
    Ink.tile('table').draw(st.S, { ...data, hl }, 300, 1, { subject: 'core', main: 'c1', minFont: 34, index: 0, val: (id, x, y, o) => st.S.val(id, x, y, o) });
    assert.ok(st.calls.length > 6, `table hl ${hl} draws`);
    const pattern = st.styles().filter((o) => /^(tone|dots)[1-4]$|^hatch$/.test(String(o.fill || '')));
    assert.equal(pattern.length, 0, `table hl ${hl}: pattern fills behind text: ${JSON.stringify(pattern)}`);
  }
});

test('V5 matrix/heat: no \\det A by default, rows/cols axis metadata drawn, data.readout "det" opts in', () => {
  const Ink = loadV5Engine();
  const heat = {
    id: 'h', pattern: 'build-up', form: 'matrix', variant: 'heat',
    data: { a: [[1, 2], [3, 4]], rows: { role: 'sample', names: ['s1', 's2'] }, cols: { role: 'gene', names: ['g1', 'g2'] } },
  };
  const r0 = Ink.resolve(heat, { comp: 'static', target: 'html' });
  assert.equal(r0.ok, true, JSON.stringify(r0.errors));
  assert.equal(r0.fig.computed.readout, null, 'heat has no readout by default');
  assert.ok(!(r0.fig.computed.nums.det && r0.fig.computed.nums.det.shown), 'det is not shown by default');
  const st = makeStage(Ink);
  Ink.form('matrix').draw(st.S, { x: 100, y: 100, w: 1200, h: 800 }, r0.fig, { reveal: 1, computed: r0.fig.computed, variant: 'heat', role: 'a', t: 1 });
  const drawn = JSON.stringify(st.calls.map((c) => c.args.filter((a) => typeof a !== 'function')));
  assert.ok(!/\\\\det/.test(drawn), 'heat draws no hardcoded \\det A');
  const labels = st.calls.filter((c) => c.m === 'label').map((c) => c.args[2]);
  for (const name of ['s1', 's2', 'g1', 'g2', 'sample', 'gene']) assert.ok(labels.includes(name), `axis label ${name} drawn (got ${labels})`);

  const r1 = Ink.resolve({ ...heat, data: { ...heat.data, readout: 'det' } }, { comp: 'static', target: 'html' });
  assert.equal(r1.ok, true, JSON.stringify(r1.errors));
  assert.equal(r1.fig.computed.readout, 'det');
  assert.equal(r1.fig.computed.readoutLabel, '\\det A');
  assert.equal(r1.fig.computed.nums.det.value, -2);
});

test('V5 comps: attentionScores + attentionMap register standalone, attentionGeometry delegates; scripts wired before the preset', () => {
  const Ink = loadV5Engine();
  for (const id of ['attentionScores', 'attentionMap', 'attentionGeometry']) assert.equal(Ink.comp.has(id), true, `Ink.comp ${id} registered`);
  assert.equal(Ink.comp.list().length, 10, 'ten flagship comps');
  const geoSrc = read('engine/comps/dl/attention-geometry.js');
  assert.match(geoSrc, /sub\('attentionMap'/);
  assert.match(geoSrc, /sub\('attentionScores'/);

  const atlasPath = path.join(ROOT, 'out/asset-atlas/index.html');
  const hasAtlas = fs.existsSync(atlasPath);
  const order = (text, prefix) => ['attention-scores.js', 'attention-map.js', 'attention-geometry.js'].map((f) => text.indexOf(`${prefix}engine/comps/dl/${f}`));
  const targets = [
    ['fig.html', 'src="'],
    ...(hasAtlas ? [['out/asset-atlas/index.html', 'src="../../']] : []),
    ['cli/bundle.mjs', "'"],
  ];
  for (const [rel, prefix] of targets) {
    const [s, m, g] = order(read(rel), prefix);
    assert.ok(s >= 0 && m >= 0 && g >= 0, `${rel}: all three attention scripts listed`);
    assert.ok(s < g && m < g, `${rel}: attention-scores.js and attention-map.js load before attention-geometry.js`);
  }
  if (hasAtlas) {
    assert.ok(!read('out/asset-atlas/index.html').includes('class-shell.css'), 'atlas no longer links engine/class-shell.css');
  }
  for (const rel of ['engine/class-shell.css', 'engine/class-shell.js']) assert.ok(fs.existsSync(path.join(ROOT, rel)), `${rel} kept for --format class`);
  for (const rel of ['scene.html', 'gallery.html', 'parts.html', 'strip.html']) {
    const html = read(rel);
    const t = html.indexOf('<script src="engine/tokens.js"></script>');
    const r = html.indexOf('<script src="engine/riso.js"></script>');
    const i = html.indexOf('<script src="engine/ink.js"></script>');
    assert.ok(t >= 0 && t < r && r < i, `${rel}: engine/riso.js loads between tokens.js and ink.js`);
  }
});

test('V5 bundles: pruned exports carry engine/micro.js / engine/fx.js exactly when their forms/patterns/details call them', async () => {
  const { buildHtmlBundle } = await import('../cli/bundle.mjs');
  const kit = loadKit();
  const head = (rel) => read(rel).slice(0, 400);
  const cases = [
    [{ id: 'pl', form: 'plot', variant: 'scatter', pattern: 'build-up', data: { points: [[0, 1], [1, 2], [2, 3], [3, 5]] } }, false, false],
    [{ id: 'm', form: 'matrix', variant: 'heat', pattern: 'build-up', data: { a: [[1, 2], [3, 4]] } }, true, false],
    [{ id: 'enc', form: 'blocks', pattern: 'build-up', data: { blocks: [{ kind: 'encoder', name: 'Enc' }, { kind: 'decoder', name: 'Dec' }] } }, true, false],
    [{ id: 'fo', form: 'flow', pattern: 'follow-one', data: { steps: [{ name: 'A', value: 2 }, { name: 'B', value: 3 }] } }, true, true],
  ];
  for (const [spec, wantMicro, wantFx] of cases) {
    const r = kit.Ink.resolve(spec, { comp: 'static', target: 'html' });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    const html = buildHtmlBundle({ id: spec.id, look: 'plate', pal: 'rose', fig: r.fig, kitFiles: kit.kitFiles });
    assert.equal(html.includes(head('engine/micro.js')), wantMicro, `${spec.id}: micro.js ${wantMicro ? 'needed' : 'not needed'}`);
    assert.equal(html.includes(head('engine/fx.js')), wantFx, `${spec.id}: fx.js ${wantFx ? 'needed' : 'not needed'}`);
  }
});

// ---------- V5 W5-P2 redesign: dark crayon C1, dark Tag O, hybrid focus glow ----------
function makeFakeDom() {
  const byId = new Map();

  function makeClassList(el) {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toggle: (c, f) => (f === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (f ? set.add(c) : set.delete(c))),
    };
  }

  function parseSvgTexts(html) {
    const nodes = [];
    const re = /<text\b([^>]*data-ink-text="1"[^>]*)>([\s\S]*?)<\/text>/g;
    let m;
    while ((m = re.exec(html || ''))) {
      const attrs = m[1];
      const rawInner = m[2].replace(/<[^>]+>/g, '');
      const getA = (k) => {
        const am = new RegExp(`\\b${k}="([^"]*)"`).exec(attrs);
        return am ? am[1] : '';
      };
      const x = Number(getA('x')) || 0;
      const y = Number(getA('y')) || 0;
      const sz = Number(getA('data-size')) || 44;
      const kind = getA('data-kind') || 'label';
      const anchor = getA('text-anchor') || 'middle';
      const w = Math.max(sz * 0.85, rawInner.length * sz * 0.6);
      const h = sz * 0.94;
      const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w * 0.5;
      const top = y - h * 0.5;
      const styleStr = getA('style');
      nodes.push({
        textContent: rawInner,
        dataset: { kind, size: String(sz) },
        style: {
          fontWeight: (styleStr.match(/font-weight:([^;]+)/) || [])[1] || '700',
          fontFamily: (styleStr.match(/font-family:([^;]+)/) || [])[1] || 'sans-serif',
        },
        getAttribute: (k) => getA(k),
        getBoundingClientRect: () => ({ left, top, width: w, height: h }),
        closest: () => null,
      });
    }
    return nodes;
  }

  function makeEl(tag) {
    const attrs = {};
    const children = [];
    let _innerHTML = '';
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      style: {},
      dataset: {},
      children,
      parentNode: null,
      clientWidth: 1920,
      clientHeight: 1080,
      offsetWidth: 120,
      offsetHeight: 48,
      classList: null,
      _fgGroup: null,
      _defs: null,
      get innerHTML() { return _innerHTML; },
      set innerHTML(v) {
        _innerHTML = String(v || '');
        if (tag === 'svg') {
          el._fgGroup = makeEl('g');
          el._fgGroup.className = 'ink-fg';
          el._defs = makeEl('defs');
        }
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === 'id') { el.id = String(v); byId.set(el.id, el); }
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) { return attrs[k] || null; },
      appendChild(child) {
        child.parentNode = el;
        children.push(child);
        if (child.id) byId.set(child.id, child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      insertAdjacentHTML(_where, html) { _innerHTML += String(html || ''); },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() {
        return { left: 0, top: 0, width: 1920, height: 1080 };
      },
      getBBox() {
        return _innerHTML ? { x: 200, y: 200, width: 800, height: 400 } : { x: 0, y: 0, width: 0, height: 0 };
      },
      querySelector(sel) {
        if (sel === '.ink-fg') return el._fgGroup;
        if (sel === 'defs') return el._defs;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'text[data-ink-text="1"]') return parseSvgTexts(_innerHTML);
        return [];
      },
      getContext() {
        return {
          font: '700 44px sans-serif',
          textBaseline: 'alphabetic',
          fillStyle: '',
          save() {},
          restore() {},
          fillRect() {},
          clearRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          quadraticCurveTo() {},
          closePath() {},
          fill() {},
          measureText(str) {
            const sz = parseFloat((this.font.match(/([\d.]+)px/) || [0, 44])[1]) || 44;
            const w = String(str).length * sz * 0.6;
            return {
              width: w,
              actualBoundingBoxLeft: 0,
              actualBoundingBoxRight: w,
              actualBoundingBoxAscent: sz * 0.72,
              actualBoundingBoxDescent: sz * 0.18,
              fontBoundingBoxAscent: sz * 0.8,
              fontBoundingBoxDescent: sz * 0.2,
            };
          },
        };
      },
    };
    el.classList = makeClassList(el);
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const document = {
    head,
    body,
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
  };
  const win = {
    document,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => { cb(0); return 1; },
    cancelAnimationFrame() {},
  };
  return { document, window: win, makeEl };
}

// Mount env with engine/riso.js loaded (the hybrid glow lives there); the fake canvas answers any missing 2D call.
function loadRisoMountEnv() {
  const dom = makeFakeDom();
  const mk = dom.document.createElement;
  dom.document.createElement = (t) => {
    const e = mk(t);
    const g = e.getContext;
    e.getContext = () => new Proxy(g(), { get: (o, k) => (k in o ? o[k] : (k === 'canvas' ? e : () => ({ data: new Uint8ClampedArray(64) }))) });
    e.toDataURL = () => 'data:image/png;base64,AA';
    return e;
  };
  const ctx = vm.createContext({
    window: dom.window, document: dom.document, Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp,
    parseFloat, parseInt, isFinite, isNaN, console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: dom.window.requestAnimationFrame, cancelAnimationFrame: dom.window.cancelAnimationFrame,
  });
  ctx.globalThis = ctx;
  for (const rel of ['engine/tokens.js', 'engine/riso.js', 'engine/looks.js', 'engine/ink.js', 'engine/micro.js', 'engine/cue.js', 'engine/fx.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return { Ink: dom.window.Ink, dom };
}
const count = (s, re) => (s.match(re) || []).length;

test('V5 W5-P2B dark crayon C1: two wax passes, paper2 tooth, litInk sheen, zero DEEP; rose crayon unchanged', () => {
  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js']);
  const R = ctx.Ink.riso;
  const night = ctx.Ink.tokens.palettes.night, rose = ctx.Ink.tokens.palettes.rose;
  const pts = R.rrectPts(100, 100, 300, 160, 6, 8);
  const body = R.crayon(pts, night.c3, night, { seed: 21 }).body;
  assert.equal(count(body, /data-wax="-24"/g), 1, 'pass 1 at -24 deg');
  assert.equal(count(body, /data-wax="12"/g), 1, 'pass 2 at +12 deg');
  assert.ok(!body.includes(R.DEEP) && !body.includes(R.mixHex(night.c3, R.DEEP, 0.45)), 'zero DEEP flecks');
  const tooth = count(body, /data-fleck="tooth"/g);
  assert.ok(tooth > 0 && tooth <= 110, 'paper2 pin tooth, capped at 110: ' + tooth);
  assert.ok(body.includes('stroke="' + night.paper2 + '"'), 'tooth in paper2');
  assert.equal(count(body, /data-sheen="1"/g), 6, 'six litInk sheen strokes');
  assert.ok(body.includes('stroke="' + R.mixHex(night.c3, night.ink, 0.5) + '"'), 'sheen = mix(hue, ink, .5)');
  // V6 v3 Night fill rule: non-wash solid Night crayon fills use 0.5x Rose fill strength at 0.72 opacity (shadows 0.43)
  assert.ok(body.includes('fill="' + night.c3 + '" fill-opacity="0.220"'), 'pure hue body tint dimmed 0.5x to a .22');
  assert.ok(body.includes('data-riso="crayon-dark"') && body.includes('opacity="0.720"'), 'night solid crayon wrapped at 0.72 opacity');
  assert.ok(R.crayon(pts, night.c4, night, { a: 0.30, shadow: true, seed: 3 }).body.includes('opacity="0.430"'), 'night card shadow at 0.43 opacity');
  // explicit caller a / op scale at 0.5x against the old dark defaults (a .26, op .375): a .1 -> .085; a .85 -> .719
  assert.ok(R.crayon(pts, night.c1, night, { a: 0.10, op: 0.12, seed: 3 }).body.includes('fill-opacity="0.085"'));
  assert.ok(R.crayon(pts, night.c1, night, { a: 0.85, op: 0.5, seed: 3 }).body.includes('fill-opacity="0.719"'));
  assert.ok(R.crayon(pts, night.c1, night, { a: 0, op: 0.2, seed: 3 }).body.includes('fill-opacity="0.000"'), 'a 0 stays 0');
  assert.ok(R.crayon(pts, night.c1, night, { a: 0.3, rawA: true, seed: 3 }).body.includes('fill-opacity="0.300"'), 'rawA unscaled');
  // wash: pure hue, a .16, one pass, zero flecks, soft 4B edge
  const wash = R.crayon(pts, night.c3, night, { wash: true, seed: 9 }).body;
  assert.ok(wash.includes('fill="' + night.c3 + '" fill-opacity="0.160"'));
  assert.equal(count(wash, /data-wax=/g), 1);
  assert.equal(count(wash, /data-fleck|data-sheen/g), 0, 'wash has zero flecks');
  assert.ok(wash.length > R.crayon(pts, night.c3, night, { wash: true, seed: 9, edge: false }).body.length, 'wash edge drawn');
  // rose keeps the light crayon: no wax-pass tags, no paper2 tooth markers
  const rb = R.crayon(pts, rose.c3, rose, { seed: 21 }).body;
  assert.equal(count(rb, /data-wax|data-fleck|data-sheen/g), 0, 'rose crayon untouched');
  assert.ok(rb.includes('fill-opacity="0.2"'), 'rose body tint a .2');
});

test('V5 W5-P2C dark Tag O wax underswoosh on real pills only; rose tagBody unchanged', () => {
  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js']);
  const R = ctx.Ink.riso;
  const night = ctx.Ink.tokens.palettes.night, rose = ctx.Ink.tokens.palettes.rose;
  const box = { x: 400, y: 300, w: 160, h: 40 };
  const t = R.tagBody(box, night.c3, night, { seed: 7, id: 'tg1' });
  assert.equal(t.fill, R.mixHex(night.c3, night.paper2, 0.84), 'pale ground fill mix(hue, paper2, .84)');
  assert.ok(t.body.includes('data-tag="O"') && t.body.includes('data-tag-edge="swoosh"'), 'underswoosh drawn');
  assert.ok(t.def.includes('id="tg1-sw"'), 'swoosh clip id from o.id');
  assert.ok(!t.body.includes('data-pen') && !/data-riso="shadow"/.test(t.body), 'zero outline');
  const c08 = R.chalk(night, night.c3, 0.08);
  assert.ok(t.body.includes('fill="' + c08 + '" fill-opacity="0.55"'), 'chalk(hue, .08) swoosh base at .55');
  assert.deepEqual(JSON.parse(JSON.stringify(t.box)), { x: 376, y: 290, w: 208, h: 60 }, 'pill box unchanged');
  // non-pill shapes: thin accent bar (looks.js title), vertical tab (lesson.js), padless coin (fx.js)
  for (const [b, o] of [
    [{ x: 850, y: 600, w: 220, h: 0 }, { padX: 0, padY: 7 }],
    [{ x: 100, y: 100, w: 2, h: 300 }, { padX: 4, padY: 0 }],
    [{ x: 100, y: 100, w: 60, h: 60 }, { padX: 0, padY: 0, r: 30 }],
    [box, { swoosh: false }],
    [box, { edge: false }],
  ]) {
    const nb = R.tagBody(b, night.c3, night, { seed: 5, ...o });
    assert.ok(!nb.body.includes('swoosh') && !nb.body.includes('data-tag="O"'), 'no underswoosh on ' + JSON.stringify([b, o]));
  }
  // rose: the CURRENT Soft Pastel pill
  const rt = R.tagBody(box, rose.c3, rose, { seed: 7 });
  assert.equal(rt.fill, R.mixHex(rose.c3, rose.paper, 0.66));
  assert.ok(!rt.body.includes('swoosh') && !rt.body.includes('data-tag="O"'));
});

test('V5/Sprint 3 theme-keyed focus: Rose empty focusMark + flipped duotone, Night G2/G3 glow recipes, theme dims .38 / .42, cue spotlight .45', () => {
  for (const rel of ['engine/riso.js', 'engine/ink.js']) assert.ok(!/Math\.random\s*\(/.test(read(rel)), rel + ': zero Math.random');
  const ctx = loadEngineVm(['engine/tokens.js', 'engine/riso.js']);
  const R = ctx.Ink.riso;
  const night = ctx.Ink.tokens.palettes.night, rose = ctx.Ink.tokens.palettes.rose;
  // backward compatible exports
  assert.equal(R.GLOW_REACH, 19);
  assert.equal(R.GLOW_RUNGS.light.length, 6);
  assert.equal(typeof R.glowLadder, 'function');
  assert.equal(typeof R.litInk, 'function');
  assert.equal(R.glowRungs(night).length, 13, 'night text rungs: NB core 3 + ambient 10');
  assert.deepEqual(JSON.parse(JSON.stringify(R.GLOW_HYBRID.NB.slice(3).map((r) => r[0]))), [16, 20, 24, 28, 32, 36, 40, 44, 48, 52]);
  const box = { x: 100, y: 100, w: 200, h: 60 }, d = R.rrectD(100, 100, 200, 60, 30), dSmall = R.rrectD(100, 100, 200, 60, 6), open = 'M0 0L100 40L200 0';
  const ops = (s) => count(s, /<path /g);
  // Rose (!dark): focusMark returns empty across all classes (Rose uses flipped duotone instead of glow marks)
  for (const [clsName, sh] of [['disc', { d, fill: true }], ['container', { d, box, r: 30, tag: true }], ['container', { d, box, r: 6 }], ['wire', { d: open }], ['body', { d, fill: true }]]) {
    const rm = R.focusMark(clsName, sh, rose.c3, rose, { k: 1 });
    assert.equal(rm.behind, '', `rose ${clsName}: zero behind glow`);
    assert.equal(rm.front, '', `rose ${clsName}: zero front glow`);
    assert.equal(rm.reach, 0, `rose ${clsName}: zero reach`);
  }
  const roseBand = R.textBacking({ x: 10, y: 10, w: 100, h: 40 }, rose.c3, rose, { k: 1 });
  assert.ok(roseBand.includes('data-riso="wax-band"') && roseBand.includes('#6A4BA8') && !roseBand.includes('rx='), 'rose textBacking uses ragged partial-height waxBand');
  // Night (dark): G2 motion (disc, wire, large pip r>=22) and G3 data (body r<22, container); container+tag empty
  let m = R.focusMark('disc', { d, fill: true }, night.c3, night, { k: 1 });
  assert.equal(ops(m.behind), 2, 'night disc: G2 N1 2 layers');
  assert.ok(m.behind.includes('data-glow-recipe="G2"') && m.def.includes('id="ink-glow-b8"'), 'night disc emits G2 ink-glow-b8 filter');
  m = R.focusMark('container', { d, box, r: 30, tag: true }, night.c3, night, { k: 1 });
  assert.equal(m.behind, '', 'night tag container retired (L3 open editorial label)');
  assert.equal(m.front, '', 'night tag hairline retired (L3 open editorial label)');
  m = R.focusMark('wire', { d: open }, night.c3, night, { k: 1 });
  assert.equal(ops(m.behind), 2, 'night wire: G2 N1 2 layers');
  assert.ok(m.behind.includes('data-glow-recipe="G2"'));
  m = R.focusMark('body', { d: dSmall, fill: true }, night.c3, night, { k: 1 });
  assert.equal(ops(m.behind), 2, 'night small bar / pip: G3 N1 2 layers');
  assert.ok(m.behind.includes('data-glow-recipe="G3"') && m.def.includes('id="ink-glow-b4_5"'));
  m = R.focusMark('body', { d, radius: 26, fill: true }, night.c3, night, { k: 1 });
  assert.ok(m.behind.includes('data-glow-recipe="G2"'), 'night large pip r>=22 upgrades to G2');
  assert.equal(R.glowReach(night, 'disc'), 10);
  assert.equal(R.glowReach(night, 'wire'), 10);
  assert.equal(R.glowReach(night, 'body'), 6);
  assert.equal(R.glowReach(rose, 'wire'), 0);
  assert.equal(R.glowReach(rose, 'container'), 0);

  // engine dispatch through Ink.mount (riso loaded)
  const { Ink, dom } = loadRisoMountEnv();
  const dims = {};
  Ink.scene({
    id: 'v5-hybrid-glow', dur: 2,
    draw(S) {
      dims[S.pal.id] = S.focus().dim;
      S.circle(300, 300, 30, { c: 'c3', fc: 'c3', fill: 'solid', live: 1 });
      S.label(900, 200, 'LIVE', { c: 'c3', size: 44, live: 1 });
      S.tag(900, 400, 'tag', { c: 'c3', live: 1, size: 44 });
      S.plotBox(1200, 500, 400, 300, { live: 1 });
      S.bar(100, 900, 400, 40, 0.6, { c: 'c2', live: 1, ticks: false });
      S.pip(1000, 800, 12, { c: 'c3', live: 1 });
      S.focusGlow({ x: 1300, y: 100, w: 200, h: 80, r: 6 }, { tok: 'c3' });
      S.focusGlow([[1300, 300], [1500, 320], [1600, 280]], { tok: 'c1' });
      S.cell(Ink.riso.blobPts(600, 800, 40, 3, 10), { c: 'c1', live: 1 });
      S.label(600, 100, 'sibling', { c: 'ink', size: 44 });
    },
  });
  const out = {};
  for (const pal of ['rose', 'night']) {
    const root = dom.makeEl('div');
    const ctrl = Ink.mount(root, { scene: 'v5-hybrid-glow', look: 'plate', pal, t: 1 });
    const p = ctrl.probe(1);
    const html = root.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
    const cls = {};
    for (const mm of html.matchAll(/data-glow="(\w+)"/g)) cls[mm[1]] = (cls[mm[1]] || 0) + 1;
    out[pal] = { p, html, cls };
    assert.ok(!/drop-shadow|feDropShadow/.test(html), pal + ': zero drop-shadow filters');
    if (pal === 'rose') {
      assert.equal(p.focusBlurs.length, 0, 'rose: zero blur on focused/unfocused-non-dimmed elements');
      const badFilters = [...html.matchAll(/filter="([^"]+)"/g)].map((fm) => fm[1]).filter((f) => f !== 'url(#crayon-c1-0)' && f !== 'url(#crayon-c1-sm)' && !/^url\(#ink-s2-blur-/.test(f));
      assert.deepEqual(badFilters, [], 'rose: only locked crayon tooth or S2 blur filters allowed on SVG elements');
      assert.equal(p.roseBreatheCount, 0, 'rose: zero breathe animations');
      assert.equal(p.glowCount, 0, 'rose: glowCount is 0 (W1 duotone active)');
      assert.equal(p.glowAreaFrac, 0, 'rose: glowAreaFrac is 0');
      assert.equal(p.duotoneActive, true, 'rose: duotoneActive true');
      assert.ok(html.includes('data-riso="duotone"'), 'rose: emits flipped duotone under-passes');
    } else {
      const badFilters = [...html.matchAll(/filter="([^"]+)"/g)].map((fm) => fm[1]).filter((f) => !/^url\(#(?:crayon-c1-(?:0|sm)|ink-glow-b\d+(?:_\d+)?)\)$/.test(f));
      assert.deepEqual(badFilters, [], 'night: only locked crayon tooth and ink-glow-b* blur filters allowed');
      assert.ok(p.glowAreaFrac > 0 && p.glowAreaFrac <= 0.12, 'night: glowAreaFrac within the lint budget, got ' + p.glowAreaFrac);
      assert.equal(p.duotoneActive, false, 'night: duotoneActive false');
    }
  }
  assert.equal(Ink.riso.ROSE_FOCUS.dim, 0.35, 'locked B-1 ROSE_FOCUS.dim is 0.35');
  assert.deepEqual({ ...dims }, { rose: Ink.riso.ROSE_FOCUS.dim, night: 0.42 }, 'S.focus() default dim is theme-aware (B-1 0.35 rose)');
  assert.ok(out.rose.html.includes('opacity="0.350"'), 'rose sibling dims to .35');
  assert.ok(out.night.html.includes('opacity="0.420"'), 'night sibling dims to .42');
  assert.ok(!out.rose.cls.text, 'rose: L3 open live label uses flipped duotone + sibling dim only (zero glow container)');
  assert.ok(out.night.cls.text >= 1 && out.night.p.focusContainers.length === 0, 'night: L3 open live label uses G4 type glow + sibling dim only (zero backing container)');
  assert.equal(out.rose.cls.disc, undefined, 'rose: zero glow discs (flipped duotone used)');
  assert.equal(out.night.cls.disc, 2, 'night: circle + cell are focal G2 discs');
  assert.equal(out.night.cls.container, 1, 'night: focusGlow box (tag container & visible plotBox frame retired)');
  assert.equal(out.night.cls.wire, 1, 'night: open wire emits G2 glow');
  assert.equal(out.night.cls.body, 2, 'night: bar + pip are focal bodies');
  assert.ok(out.night.html.includes(Ink.palette('night').c3) && out.night.html.includes('data-riso="glow"'), 'night G4 focus preserves hue core c3 + glow layers');

  // cue spotlight keeps its own 0.45 sibling dim in both palettes (engine/cue.js untouched)
  const Ik = loadV5Engine();
  const plan = Ik.cue.compile([['spotlight', 'a.b', { at: 0, dur: 0.4, until: 3 }]]);
  for (const dark of [false, true]) assert.ok(Math.abs(Ik.cue.state(plan, 1.5, 'z', { dark }).dim - 0.45) < 1e-6);
});
