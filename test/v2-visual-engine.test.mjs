import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadKit } from '../cli/kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VALID_TOKENS = new Set(['ink', 'mute', 'paper', 'paper2', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']);
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;

const FLAGSHIPS = [
  { id: 'rocLinked', file: 'engine/comps/stats/roc-linked.js', card: 'engine/comps/stats/roc-linked.card.md' },
  { id: 'bayesPopulation', file: 'engine/comps/stats/bayes-population.js', card: 'engine/comps/stats/bayes-population.card.md' },
  { id: 'convWindow', file: 'engine/comps/dl/conv-window.js', card: 'engine/comps/dl/conv-window.card.md' },
  { id: 'tissueSpecimen', file: 'engine/comps/bio/tissue-specimen.js', card: 'engine/comps/bio/tissue-specimen.card.md' },
  { id: 'basisWarp', file: 'engine/comps/math/basis-warp.js', card: 'engine/comps/math/basis-warp.card.md' },
  { id: 'attentionScores', file: 'engine/comps/dl/attention-scores.js', card: 'engine/comps/dl/attention-scores.card.md' },
  { id: 'attentionMap', file: 'engine/comps/dl/attention-map.js', card: 'engine/comps/dl/attention-map.card.md' },
  { id: 'attentionGeometry', file: 'engine/comps/dl/attention-geometry.js', card: 'engine/comps/dl/attention-geometry.card.md' },
  { id: 'phasePortrait', file: 'engine/comps/bio/phase-portrait.js', card: 'engine/comps/bio/phase-portrait.card.md' },
  { id: 'toggleSwitch', file: 'engine/comps/bio/toggle-switch.js', card: 'engine/comps/bio/toggle-switch.card.md' },
];

function makeRecorder(opts = {}) {
  const seed = opts.seed != null ? opts.seed : 7;
  const dark = Boolean(opts.dark);
  const shapes = [];
  const textCalls = [];
  const issues = [];
  const groups = [];
  const clips = [];
  let regDepth = 0;
  let curScale = 1;

  const strokePx = (w) => {
    if (w === undefined || w === null || w === 'mark') return 6;
    if (w === 'guide') return 3;
    if (w === 'hero') return 9;
    return Number(w);
  };

  const checkColor = (tok, where) => {
    if (tok == null || tok === false) return;
    assert.equal(typeof tok, 'string', `${where}: colour token must be string, got ${typeof tok}`);
    if (/^true:[a-z0-9_.]+$/i.test(tok) || /^data:#[0-9a-f]{6}$/i.test(tok)) return;
    assert.ok(!HEX_RE.test(tok), `${where}: raw colour forbidden: ${tok}`);
    assert.ok(VALID_TOKENS.has(tok), `${where}: unknown palette token ${tok}`);
  };

  const recordStyle = (kind, geom, st) => {
    const s = st || {};
    checkColor(s.c, `${kind}.c`);
    checkColor(s.fc, `${kind}.fc`);
    if (s.draw != null && s.draw <= 0.002) return;
    if (s.a != null && s.a <= 0.002) return;
    if (regDepth > 0 && s.fill && s.off === true) {
      throw new Error(`${kind}: offset fill enabled inside reg:true`);
    }
    if (regDepth > 0 && (s.offX != null || s.offY != null)) {
      throw new Error(`${kind}: offX/offY set inside reg:true`);
    }
    let screenSw;
    if (kind === 'dot') {
      screenSw = s.w ? strokePx(s.w) * curScale : 0;
    } else if (kind === 'path' && typeof geom.pts === 'string') {
      screenSw = (s.w === 0 || s.w === false) ? 0 : strokePx(s.w) * curScale * curScale;
    } else {
      screenSw = (s.w === 0 || s.w === false) ? 0 : strokePx(s.w) * curScale;
    }
    shapes.push({ kind, geom, st: { ...s }, inReg: regDepth > 0, groupScale: curScale, screenSw });
  };

  const hash01 = (key) => {
    let h = (2166136261 ^ seed) >>> 0;
    const str = String(key);
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, p) => a + (b - a) * p;
  const tw = (t, a, b, ease) => {
    if (b <= a) return t >= b ? 1 : 0;
    const p = clamp((t - a) / (b - a), 0, 1);
    if (ease === 'out') return 1 - Math.pow(1 - p, 3);
    if (ease === 'in') return p * p * p;
    if (ease === 'lin') return p;
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  };

  const S = {
    pal: { id: dark ? 'night' : 'rose', dark },
    clamp,
    mix,
    tw,
    enter: (t, t0, dur) => tw(t, t0, t0 + (dur != null ? dur : 0.4), 'out'),
    data: (hex) => {
      const m = /^#?[0-9a-fA-F]{6}$/.exec(String(hex || ''));
      if (!m) throw new Error(`Invalid data hex ${hex}`);
      return 'data:' + (hex[0] === '#' ? hex.toLowerCase() : '#' + hex.toLowerCase());
    },
    key(t, keys) {
      if (!keys || !keys.length) return 0;
      if (t <= keys[0][0]) return keys[0][1];
      for (let i = 1; i < keys.length; i++) {
        if (t < keys[i][0]) {
          const p = tw(t, keys[i - 1][0], keys[i][0], keys[i][2] || 'io');
          const a0 = keys[i - 1][1], a1 = keys[i][1];
          return Array.isArray(a0) ? a0.map((v, j) => mix(v, a1[j], p)) : mix(a0, a1, p);
        }
      }
      return keys[keys.length - 1][1];
    },
    seg: (q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1),
    rnd: (k) => hash01(k),
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const prevReg = regDepth;
      const prevScale = curScale;
      if (o && o.reg === true) regDepth++;
      else if (o && o.reg === false) regDepth = 0;
      if (o && o.scale != null) curScale *= Number(o.scale);
      groups.push({ ...(o || {}), inReg: regDepth > 0 });
      try { if (fn) fn(); } finally { regDepth = prevReg; curScale = prevScale; }
    },
    clip(b, fn) {
      clips.push(b);
      if (fn) fn();
    },
    hero(fn) { if (fn) fn(); },
    dim(_f, fn) { if (fn) fn(); },
    withNums(_c, fn) { if (fn) fn(); },
    issue(what, fix) { issues.push({ what, fix }); },
    rect(x, y, w, h, st) { recordStyle('rect', { x, y, w, h }, st); },
    line(x1, y1, x2, y2, st) { recordStyle('line', { x1, y1, x2, y2 }, st); },
    arrow(x1, y1, x2, y2, st) { recordStyle('arrow', { x1, y1, x2, y2 }, st); },
    wave(x1, y1, x2, y2, st) { recordStyle('wave', { x1, y1, x2, y2 }, st); },
    path(pts, st) { recordStyle('path', { pts }, st); },
    poly(pts, st) { recordStyle('poly', { pts }, st); },
    brace(x1, x2, y, st) { recordStyle('brace', { x1, x2, y }, st); return [(x1 + x2) * 0.5, y + 20]; },
    circle(cx, cy, r, st) { recordStyle('circle', { cx, cy, r }, st); },
    ring(cx, cy, r, st) { recordStyle('ring', { cx, cy, r }, st); },
    arc(cx, cy, r, a0, a1, st) { recordStyle('arc', { cx, cy, r, a0, a1 }, st); },
    wedge(cx, cy, r, a0, a1, st) { recordStyle('wedge', { cx, cy, r, a0, a1 }, st); },
    dot(cx, cy, r, st) { recordStyle('dot', { cx, cy, r }, st); },
    label(x, y, str, st) {
      const s = st || {};
      checkColor(s.c, 'label.c');
      const sz = Number(s.size != null ? s.size : 44);
      assert.ok(sz >= 34, `label font size ${sz} < 34 for "${str}"`);
      textCalls.push({ kind: 'label', x, y, str: String(str), size: sz, st: { ...s } });
      const w = Math.max(sz * 0.85, String(str).length * sz * 0.58);
      const anc = s.anchor || 'middle';
      const bx = anc === 'start' ? x : anc === 'end' ? x - w : x - w / 2;
      return { x: bx, y: y - sz * 0.47, w, h: sz * 0.94 };
    },
    num(x, y, val, st) {
      const s = st || {};
      checkColor(s.c, 'num.c');
      const sz = Number(s.size != null ? s.size : 180);
      assert.ok(sz >= 34, `num font size ${sz} < 34`);
      textCalls.push({ kind: 'num', x, y, val, size: sz, st: { ...s } });
      return { x: x - sz, y: y - sz * 0.44, w: sz * 2, h: sz * 0.88 };
    },
    tag(x, y, str, st) {
      const s = st || {};
      checkColor(s.c, 'tag.c');
      const sz = Number(s.size != null ? s.size : 44);
      assert.ok(sz >= 34, `tag font size ${sz} < 34`);
      textCalls.push({ kind: 'tag', x, y, str: String(str), size: sz, st: { ...s } });
      return { x: x - 90, y: y - 30, w: 180, h: 60 };
    },
    math(x, y, latex, st) {
      const s = st || {};
      checkColor(s.c, 'math.c');
      const sz = Number(s.size != null ? s.size : 96);
      assert.ok(sz >= 34, `math font size ${sz} < 34`);
      textCalls.push({ kind: 'math', x, y, latex: String(latex), size: sz, st: { ...s } });
      return { x: x - sz, y: y - sz * 0.5, w: sz * 2, h: sz };
    },
    part(_name, _x, _y, _sz, _p) {},
  };

  return { S, shapes, textCalls, issues, groups, clips };
}

function loadV2Engine() {
  const { Ink, vmCtx } = loadKit({ includeLooks: true, includeParts: false });
  for (const rel of ['engine/ink.js', 'engine/parts.js', 'engine/micro.js', 'engine/cue.js', 'engine/comp.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), vmCtx, { filename: rel });
  }
  for (const fl of FLAGSHIPS) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, fl.file), 'utf8'), vmCtx, { filename: fl.file });
  }
  return { Ink, vmCtx };
}

test('source files: zero raw hex/rgb/hsl, zero Math.random, and cards <= 15 lines', () => {
  const engineFiles = ['engine/micro.js', 'engine/cue.js', 'engine/comp.js', ...FLAGSHIPS.map((f) => f.file)];
  for (const rel of engineFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(HEX_RE.test(src), false, `${rel} must contain no raw hex/rgb/hsl colors`);
    assert.equal(/\bMath\.random\b/.test(src), false, `${rel} must not use Math.random`);
  }
  for (const fl of FLAGSHIPS) {
    const cardPath = path.join(ROOT, fl.card);
    assert.ok(fs.existsSync(cardPath), `Missing card ${fl.card}`);
    const lines = fs.readFileSync(cardPath, 'utf8').trimEnd().split('\n');
    assert.ok(lines.length <= 15, `${fl.card} has ${lines.length} lines (must be <= 15)`);
  }
});

test('DESIGN.md codifies Law 0, Two Registers, 5-width strokes, knockout, new bans, and 16-item checklist', () => {
  const md = fs.readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8');
  assert.ok(md.includes('0. **Few words, many facts.**'), 'Missing Law 0');
  assert.ok(md.includes('Two registers and the pens'), 'Missing Two registers section');
  assert.ok(md.includes('Instrument stroke hierarchy (5 widths)'), 'Missing 5-width stroke hierarchy');
  assert.ok(md.includes("bg: 'knockout'"), 'Missing knockout background spec');
  assert.ok(md.includes('**C1 Cause:**') && md.includes('**D6**'), 'Missing 16-item Information-Density Checklist');
});

test('Ink.micro: all primitives work on rose & night, enforce reg:true, open dataPoint fill, zero-span guard, vector anchors, and collision-aware labels', () => {
  const { Ink } = loadV2Engine();
  const primitives = ['dataPoint', 'axisPro', 'dimLine', 'scaleBar', 'brace', 'pips', 'loupe', 'vector', 'quiver', 'fixedPoint', 'leader', 'knockout', 'bluntArrow', 'label', 'beginFrame', 'checkOverlaps'];
  for (const p of primitives) {
    assert.equal(typeof Ink.micro[p], 'function', `Ink.micro.${p} missing`);
  }

  for (const dark of [false, true]) {
    const rec = makeRecorder({ dark });
    const S = rec.S;
    Ink.micro.beginFrame(S);
    assert.equal(Ink.micro.w(S, 'hair', 1), dark ? 1.5 : 1.25);
    assert.equal(Ink.micro.w(S, 'hair', 1.5), (dark ? 1.5 : 1.25) / 1.5);

    Ink.micro.knockout(S, { x: 100, y: 100, w: 600, h: 400 });
    const ax = Ink.micro.axisPro(S, { x: 150, y: 150, w: 400, h: 300, xt: [0, 0.5, 1], yt: [0, 1], xMinor: [0.25, 0.75], xl: 'X', yl: 'Y' });
    ax.curve((v) => v * v, { c: 'c1' });
    Ink.micro.dataPoint(S, ax.px(0.5), ax.py(0.25), { selected: true, c: 'c3' });

    // Sol P1 #1: open dataPoint must fill with paper so underlying curve doesn't bleed through
    Ink.micro.dataPoint(S, ax.px(0.8), ax.py(0.64), { open: true, c: 'c1' });
    const openDot = rec.shapes.find((sh) => sh.kind === 'dot' && Math.abs(sh.geom.cx - ax.px(0.8)) < 1);
    assert.ok(openDot && openDot.st.fill === 'solid' && openDot.st.fc === 'paper', 'open dataPoint must emit fc: paper solid fill');

    Ink.micro.dimLine(S, 150, 130, 550, 130, { label: '400 px' });
    Ink.micro.scaleBar(S, 170, 420, 80, '50 um');
    Ink.micro.brace(S, 150, 470, 550, 470, { label: 'SUM' });
    Ink.micro.pips(S, 600, 160, 7, { max: 10 });
    const vec = Ink.micro.vector(S, 620, 320, 740, 260, { projectOnto: [1, 0], label: 'v' });
    // Sol P2 #9: full vector anchor keys
    for (const k of ['x1', 'y1', 'x2', 'y2', 'a', 'b', 'from', 'to', 'tip', 'proj', 'box']) {
      assert.ok(vec[k] != null, `vector missing anchor key "${k}"`);
    }
    Ink.micro.quiver(S, { x: 600, y: 340, w: 180, h: 120 }, () => [1, -0.5]);
    Ink.micro.fixedPoint(S, 680, 220, 'saddle');
    Ink.micro.bluntArrow(S, [[600, 500], [680, 500]], { c: 'c1' });
    Ink.micro.leader(S, { x: 200, y: 200, w: 60, h: 60 }, [320, 200], { label: 'PT' });
    Ink.micro.loupe(S, { cx: 350, cy: 300, r: 18 }, { x: 820, y: 180, w: 140, h: 140 }, (S2, b) => {
      Ink.micro.dataPoint(S2, b.x + 70, b.y + 70, { c: 'c1' });
    });

    assert.ok(rec.shapes.length > 20);
    assert.ok(rec.shapes.every((sh) => sh.inReg), 'All Ink.micro marks must run inside reg:true');
    assert.ok(rec.shapes.every((sh) => sh.st.wobble == null || sh.st.wobble === 0), 'Ink.micro marks must have wobble 0');

    // Sol P2 #8: zero-span axis guard must return finite midpoint without NaN
    const zeroAx = Ink.micro.axisPro(S, { x: 1000, y: 200, w: 200, h: 100, xr: [5, 5], yr: [2, 2], mute: true });
    assert.ok(Number.isFinite(zeroAx.px(5)) && Number.isFinite(zeroAx.py(2)), 'zero-span axisPro must return finite coords');
  }

  // Opus Task #1 (X1): Collision-aware Ink.micro.label resolves overlapping labels into adjacent spots
  const recCol = makeRecorder();
  Ink.micro.beginFrame(recCol.S);
  Ink.micro.label(recCol.S, 'FIRST LABEL', [400, 400], { size: 36, c: 'ink' });
  Ink.micro.label(recCol.S, 'SECOND LABEL', [400, 400], { size: 36, c: 'c1' });
  assert.equal(Ink.micro.checkOverlaps(recCol.S).length, 0, 'Ink.micro.label must avoid colliding labels');
  assert.equal(recCol.issues.length, 0);
});

test('Ink.cue: all 13 active verbs (cross purged), A->B->A, chronological 3+ queue conflict, half-open 10ms sweep, finite travel, dynamic carry, tightened circle, morph guards', () => {
  const { Ink } = loadV2Engine();
  assert.equal(Object.keys(Ink.cue.verbs()).length, 13);
  assert.equal(Ink.cue.verbs().cross, undefined, 'W2: cross verb purged');

  // Focus conflict rejected without queue:true, resolved cleanly for 3+ overlapping cues with queue:true (Sol P1 #2)
  assert.throws(() => Ink.cue.compile([
    ['spotlight', 'a', { at: 0, dur: 0.5, until: 2.0 }],
    ['mark', 'b', 'circle', { at: 1.0, dur: 0.5, until: 2.5 }],
  ]), /focus conflict/);

  const queuedPlan = Ink.cue.compile([
    ['spotlight', 'a', { at: 0, dur: 0.4, until: 1.0 }],
    ['mark', 'b', 'box', { at: 0.25, dur: 0.4, until: 1.0 }],
    ['mark', 'c', 'circle', { at: 0.5, dur: 0.4 }], // indefinite tail
  ], { queue: true });
  const ordered = [...queuedPlan.cues].sort((a, b) => a.start - b.start);
  assert.equal(ordered[0].target, 'a');
  assert.equal(ordered[1].target, 'b');
  assert.equal(ordered[2].target, 'c');
  assert.ok(ordered[1].start >= ordered[0].end && ordered[2].start >= ordered[1].end, 'finite focus cues must schedule before indefinite cue');

  // Reversed finite before earlier indefinite requested time (Sol P1 #1)
  const mixedPlan = Ink.cue.compile([
    ['spotlight', 'a', { at: 0, dur: 0.4, until: 1.0 }],
    ['mark', 'indef', 'circle', { at: 0.25, dur: 0.4 }], // no until, requested earlier than fin2
    ['mark', 'fin2', 'box', { at: 0.5, dur: 0.4, until: 1.2 }],
  ], { queue: true });
  const mixedOrd = [...mixedPlan.cues].sort((a, b) => a.start - b.start);
  assert.equal(mixedOrd[0].target, 'a');
  assert.equal(mixedOrd[1].target, 'fin2');
  assert.equal(mixedOrd[2].target, 'indef');
  assert.ok(mixedOrd[2].start >= mixedOrd[1].end, 'indefinite cue must defer past all finite queued cues');

  // Two indefinite focus cues must still reject even with queue:true
  assert.throws(() => Ink.cue.compile([
    ['spotlight', 'a', { at: 0, dur: 0.4 }],
    ['mark', 'b', 'circle', { at: 0.5, dur: 0.4 }],
  ], { queue: true }), /focus conflict/);

  // Same-target scale conflict resolved cleanly with queue:true (finite before indefinite)
  const scaleQueued = Ink.cue.compile([
    ['scale', 'boxA', 1.2, { at: 0, dur: 0.5, until: 1.5 }],
    ['scale', 'boxA', 1.3, { at: 0.5, dur: 0.5 }],
    ['scale', 'boxA', 1.1, { at: 0.75, dur: 0.5, until: 2.5 }],
  ], { queue: true });
  const ordSc = [...scaleQueued.cues].sort((a, b) => a.start - b.start);
  assert.ok(ordSc[1].start >= ordSc[0].end && ordSc[2].start >= ordSc[1].end);
  assert.equal(ordSc[2].until, null);

  // Sol P2 #5: exact half-open [start, end) sweep-line catches sub-microsecond overlaps while allowing touching boundaries
  assert.throws(() => Ink.cue.compile([
    ['appear', 'a', { at: 0, dur: 1.0 }],
    ['appear', 'b', { at: 0, dur: 1.0 }],
    ['appear', 'c', { at: 0.99999995, dur: 0.5 }],
  ]), /concurrent moving/);

  // Exact touching boundary equality (end == next start) is NOT concurrent
  const backToBack = Ink.cue.compile([
    ['appear', 'a', { at: 0, dur: 1.0 }],
    ['appear', 'b', { at: 0, dur: 1.0 }],
    ['appear', 'c', { at: 1.0, dur: 1.0 }],
  ]);
  assert.equal(backToBack.cues.length, 3);

  // Sol P1 #6, Opus Task #12 & Sol P2 #6: literal numeric carry (including sci notation) banned; dynamic binding works
  assert.throws(() => Ink.cue.compile([['travel', 'boxA', 'boxB', { at: 0, dur: 0.8, carry: '42' }]]), /literal numeric carry/);
  assert.throws(() => Ink.cue.compile([['travel', 'boxA', 'boxB', { at: 0, dur: 0.8, carry: '+3' }]]), /literal numeric carry/);
  assert.throws(() => Ink.cue.compile([['travel', 'boxA', 'boxB', { at: 0, dur: 0.8, carry: '1e2' }]]), /literal numeric carry/);
  assert.throws(() => Ink.cue.compile([['travel', 'boxA', 'boxB', { at: 0, dur: 0.8, carry: '-3.5E-2%' }]]), /literal numeric carry/);
  assert.throws(() => Ink.cue.compile([['disappear', 'x', { how: 'fade', isValueChange: true }]]), /banned/);

  // Full 11-verb determinism A -> B -> A & stroke invariance under scale
  const plan = Ink.cue.compile([
    ['appear', 'boxA', { at: 0, how: 'draw', dur: 0.4 }],
    ['fade', 'boxB', { at: 0.5, dur: 0.6, until: 2.5 }],
    ['scale', 'boxA', 1.4, { at: 1.2, dur: 0.7, until: 3.0 }],
    ['glow', 'boxA', { at: 1.5, dur: 0.4, until: 2.4 }],
    ['spotlight', 'boxB', { at: 3.0, dur: 0.7, until: 5.0 }],
    ['mark', 'boxA', 'circle', { at: 5.6, dur: 0.5, until: 7.0 }],
    ['annotate', 'boxA', 'VALUE', { at: 6.0, dur: 0.6 }],
    ['travel', 'boxA', 'boxB', { at: 7.2, dur: 0.8, carry: { from: 'a.readouts.val', dec: 0 }, trail: 3 }],
    ['morph', 'boxA', 'boxB', { at: 8.2, dur: 0.9 }],
    ['disappear', 'boxB', { at: 9.2, how: 'undraw', dur: 0.4 }],
  ], { queue: true, allowManyMoves: true });

  const anchors = {
    boxA: { x: 240, y: 260, w: 220, h: 180 },
    boxB: { x: 840, y: 260, w: 220, h: 180 },
  };
  const readouts = { a: { readouts: { val: 42 } } };

  for (const dark of [false, true]) {
    const rA1 = makeRecorder({ dark });
    const stA1 = Ink.cue.state(plan, 2.0, 'boxA', { dark });
    assert.ok(Math.abs(stA1.scale * stA1.strokeScale - 1) < 1e-6);
    Ink.cue.overlay(rA1.S, plan, 2.0, anchors, { dark, readouts });

    const rB = makeRecorder({ dark });
    Ink.cue.overlay(rB.S, plan, 7.6, anchors, { dark, readouts });
    assert.ok(rB.shapes.length > 0);
    assert.ok(rB.textCalls.some((t) => t.str === '42'), 'dynamic travel carry must resolve readout value 42');

    const rA2 = makeRecorder({ dark });
    const stA2 = Ink.cue.state(plan, 2.0, 'boxA', { dark });
    Ink.cue.overlay(rA2.S, plan, 2.0, anchors, { dark, readouts });
    assert.deepEqual(stA1, stA2, 'Seek A -> B -> A state must be identical');
    assert.deepEqual(rA1.shapes, rA2.shapes, 'Seek A -> B -> A overlay shapes must be identical');
  }

  // Sol P1 #6 / Opus Task #12: finite travel lifetime (exits cleanly after endIn + 0.3s)
  const trPlan = Ink.cue.compile([['travel', 'boxA', 'boxB', { at: 1.0, dur: 1.0, carry: 'OD' }]]);
  const rMid = makeRecorder();
  Ink.cue.overlay(rMid.S, trPlan, 1.5, anchors);
  assert.ok(rMid.shapes.length > 0 && rMid.textCalls.some((t) => t.str === 'OD'));
  const rAfter = makeRecorder();
  Ink.cue.overlay(rAfter.S, trPlan, 2.4, anchors);
  assert.equal(rAfter.shapes.length, 0, 'travel without hold:true must exit after arrival + 0.3s');

  // Sol P2 #6: Tightened mark circle respects 10px stroke+wobble margin inside safe frame [74..1846, 74..1006]
  const mkPlan = Ink.cue.compile([['mark', 'boxA', 'circle', { at: 0, dur: 0.4, until: 2.0 }]]);
  for (const boxEdge of [
    { x: 1185, y: 745, w: 420, h: 170 },
    { x: 74, y: 74, w: 200, h: 100 },
    { x: 1646, y: 906, w: 200, h: 100 },
  ]) {
    const rMk = makeRecorder();
    Ink.cue.overlay(rMk.S, mkPlan, 1.0, { boxA: boxEdge });
    const mkPath = rMk.shapes.find((s) => s.kind === 'path');
    assert.ok(mkPath && mkPath.geom.pts.every(([px, py]) => px >= 84 && px <= 1836 && py >= 84 && py <= 996),
      'mark circle vertices must maintain 10px margin inside safe frame [74..1846, 74..1006]');
  }

  // V5 (W2-A pick A): glow is the same filter-free C1 light in rose and night: live > 0.9 in both palettes,
  // zero rings / circles in the overlay, and every overlay mark sits in a dim:false group.
  const glowPlan = Ink.cue.compile([['glow', 'boxA', { at: 0, dur: 0.4, until: 2.0 }]]);
  for (const dark of [false, true]) {
    const rG = makeRecorder({ dark });
    Ink.cue.overlay(rG.S, glowPlan, 1.0, anchors, { dark });
    assert.ok(!rG.shapes.some((s) => s.kind === 'circle' || s.kind === 'ring'), `${dark ? 'night' : 'rose'} glow must draw no ring`);
    assert.ok(Ink.cue.state(glowPlan, 1.0, 'boxA', { dark }).live > 0.9, `${dark ? 'night' : 'rose'} glow must light the target`);
  }
  // V5: spotlight dims siblings to the same 0.45 in rose and night
  const spPlan = Ink.cue.compile([['spotlight', 'boxA', { at: 0, dur: 0.4, until: 2.0 }]]);
  for (const dark of [false, true]) {
    assert.ok(Math.abs(Ink.cue.state(spPlan, 1.0, 'boxB', { dark }).a - 0.45) < 1e-6, 'spotlight sibling dim must be 0.45 in both palettes');
  }
  // V5: travel default dur 1.4 s; the carry rides as a flag and lands under the target on arrival
  assert.equal(Ink.cue.verbs().travel.dur, 1.4);
  const trLand = Ink.cue.compile([['travel', 'boxA', 'boxB', { at: 0, dur: 1.0, until: 3.0, carry: 'Y' }]]);
  const rLand = makeRecorder();
  Ink.cue.overlay(rLand.S, trLand, 0.99, anchors);
  assert.ok(rLand.textCalls.some((t) => t.str === 'Y' && t.size >= 54), 'arrived carry must land as a >= 54 px flag');
  assert.ok(rLand.groups.some((g) => g.dim === false), 'cue overlay marks must sit in a dim:false group');
  // V5 (W2-A pick B): annotate is a pastel S.tag note + leader
  const anPlan = Ink.cue.compile([['annotate', 'boxA', 'KEY WEIGHT', { at: 0, dur: 0.6 }]]);
  const rAn = makeRecorder();
  Ink.cue.overlay(rAn.S, anPlan, 1.0, anchors);
  assert.ok(rAn.textCalls.some((t) => t.kind === 'tag' && t.str === 'KEY WEIGHT' && t.size >= 44), 'annotate note must be an S.tag pill (>= 44 px)');

  // Annotate collision raises S.issue instead of overlapping silently
  const crowded = {};
  for (let gx = 100; gx < 1800; gx += 110) {
    for (let gy = 100; gy < 960; gy += 75) {
      crowded[`blk_${gx}_${gy}`] = { x: gx, y: gy, w: 105, h: 70 };
    }
  }
  const colPlan = Ink.cue.compile([['annotate', 'blk_540_400', 'LONG ANNOTATION LABEL', { at: 0, dur: 0.5 }]]);
  const rCol = makeRecorder();
  const ovCol = Ink.cue.overlay(rCol.S, colPlan, 0.5, crowded);
  assert.ok(rCol.issues.length > 0 && ovCol.issues.length > 0, 'Annotation collision must raise S.issue');

  // Sol P2 #8: Morph poly & grid guards on empty/1-pt inputs (< 2 pts returns [])
  assert.deepEqual(JSON.parse(JSON.stringify(Ink.cue.morphPoly([], [[0, 0], [10, 0]], 0.5))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(Ink.cue.morphPoly([[5, 5]], [[5, 5]], 0.5))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(Ink.cue.morphGrid([], [[1]], 0.5))), []);
  const mGrid = JSON.parse(JSON.stringify(Ink.cue.morphGrid([[0, 1], [1, 0]], [[1, 0], [0, 1]], 0.5)));
  assert.deepEqual(mGrid, [[0.5, 0.5], [0.5, 0.5]]);
  const mPoly = Ink.cue.morphPoly([[0, 0], [10, 0], [10, 10], [0, 10]], [[0, 0], [20, 0], [20, 20], [0, 20]], 0.5, 16);
  assert.equal(mPoly.length, 16);
});

test('Ink.comp: 3 LODs x 2 palettes x mute test, cueState draw/fillA/wipe/scale, zero label overlaps, and all 8 flagship readouts', () => {
  const { Ink } = loadV2Engine();
  Ink.comp.registerBuiltins();

  assert.ok(Ink.comp.has('detail.encoder'));
  assert.ok(Ink.comp.has('detail.image'));
  assert.ok(Ink.comp.has('tile.graph'));
  assert.ok(Ink.comp.has('part.lamp'));

  const boxes = {
    s: { x: 40, y: 40, w: 180, h: 180 },
    m: { x: 100, y: 100, w: 460, h: 420 },
    l: { x: 200, y: 120, w: 920, h: 740 },
  };

  for (const fl of FLAGSHIPS) {
    assert.ok(Ink.comp.has(fl.id), `Missing flagship ${fl.id}`);
    for (const lod of ['s', 'm', 'l']) {
      for (const dark of [false, true]) {
        const rec = makeRecorder({ dark, seed: 1 });
        Ink.micro.beginFrame(rec.S);
        const res = Ink.comp.render(rec.S, fl.id, boxes[lod], { size: lod, instanceId: 'test-1' });
        assert.equal(res.lod, lod);
        assert.equal(rec.issues.length, 0, `${fl.id} (${lod}, dark=${dark}) emitted issues: ${JSON.stringify(rec.issues)}`);
        assert.equal(Ink.micro.checkOverlaps(rec.S).length, 0, `${fl.id} (${lod}, dark=${dark}) has label overlaps`);
        assert.ok(rec.shapes.length > 0, `${fl.id} (${lod}) drew 0 shapes`);
        if (lod === 's') {
          assert.equal(rec.textCalls.length, 0, `${fl.id} LOD s must emit 0 text`);
        }
        assert.ok(Object.keys(res.parts).length >= 2, `${fl.id} (${lod}) must return named parts`);
      }

      const recMute = makeRecorder({ dark: false, seed: 1 });
      Ink.micro.beginFrame(recMute.S);
      Ink.comp.render(recMute.S, fl.id, boxes[lod], { size: lod, mute: true, instanceId: 'test-mute' });
      assert.equal(recMute.textCalls.length, 0, `${fl.id} (${lod}) mute=true must emit 0 text`);
      assert.ok(recMute.shapes.length > 0, `${fl.id} (${lod}) mute=true must still render geometry`);
    }

    // Seed invariance of parts keys across seed=1 vs seed=2
    const r1 = makeRecorder({ seed: 1 });
    const r2 = makeRecorder({ seed: 2 });
    const res1 = Ink.comp.render(r1.S, fl.id, boxes.l, { size: 'l', seed: 1, instanceId: 's1' });
    const res2 = Ink.comp.render(r2.S, fl.id, boxes.l, { size: 'l', seed: 2, instanceId: 's2' });
    assert.deepEqual(Object.keys(res1.parts).sort(), Object.keys(res2.parts).sort(), `${fl.id} parts keys must be seed-invariant`);

    // Stage-coordinate transform check
    const rTx = makeRecorder({ seed: 1 });
    const resTx = Ink.comp.render(rTx.S, fl.id, boxes.m, { size: 'm', transform: { x: 100, y: 50, scale: 1 }, instanceId: 's1' });
    const resBase = Ink.comp.render(makeRecorder({ seed: 1 }).S, fl.id, boxes.m, { size: 'm', instanceId: 's1' });
    const firstKey = Object.keys(resBase.parts)[0];
    assert.ok(Math.abs((resTx.parts[firstKey].cx - resBase.parts[firstKey].cx) - 100) < 1e-6, `${fl.id} transform x must shift anchors`);
  }

  // Sol P1 #2, #3, #4, #5: cueState forwarding (visible:false, centered scaled wipe, all-primitive stroke invariance, string-path draw, direct o.focus dimming)
  const rHid = makeRecorder();
  const resHid = Ink.comp.render(rHid.S, 'rocLinked', boxes.m, { size: 'm', cueState: { visible: false } });
  assert.equal(rHid.shapes.length, 0, 'cueState.visible=false must emit 0 shapes');
  assert.ok(resHid && resHid.id === 'rocLinked' && resHid.parts && resHid.anchors, 'hidden render returns structured envelope');

  // Scaled wipe clip rect in centered scale coordinate space (Sol P1 #3a)
  Ink.comp.define('proxyProbe', {
    domain: 'math',
    parts: ['main'],
    draw(S, box) {
      S.dot(box.x + 20, box.y + 20, 5, { c: 'c1' });
      S.dot(box.x + 40, box.y + 20, 5, { c: 'c1', w: 2 });
      S.path('M10,10L50,50', { c: 'ink', w: 2 });
      S.path('M10,60L50,60', { c: 'ink' });
      S.path([[10, 80], [50, 80]], { c: 'c2' });
      S.path('M0,0H10V10Z M20,0H30V10Z M40,0H50V10Z M60,0H70V10Z', { c: 'c3', fc: 'c3', fill: 'solid', w: 1 });
      S.path('M100,100A10,10,0,1,0,120,100Z', { c: 'c4', fill: null, w: 4 });
      S.path('M0 0 A30 20 0 0140 0', { c: 'c1', fill: null, w: 3 });
      S.line(box.x, box.y, box.x + 40, box.y + 40, { c: 'ink' });
      S.arrow(box.x, box.y + 10, box.x + 40, box.y + 10, { c: 'ink' });
      S.rect(box.x, box.y, 40, 40, { c: 'ink' });
      S.circle(box.x + 60, box.y + 60, 20, { c: 'ink' });
      S.ring(box.x + 60, box.y + 60, 30, { c: 'c3' });
      S.poly([[0, 0], [20, 0], [10, 20]], { c: 'ink' });
      S.arc(box.x + 80, box.y + 60, 15, 0, 90, { c: 'ink' });
      S.wave(box.x, box.y + 50, box.x + 80, box.y + 50, { c: 'c1' });
      S.brace(box.x, box.x + 80, box.y + 90, { c: 'ink' });
      return { parts: { main: box }, readouts: {} };
    },
  });

  const probeBox = { x: 100, y: 100, w: 200, h: 200 };
  const rProbe1 = makeRecorder();
  Ink.comp.render(rProbe1.S, 'proxyProbe', probeBox, { size: 'm' });
  const rProbe2 = makeRecorder();
  Ink.comp.render(rProbe2.S, 'proxyProbe', probeBox, { size: 'm', cueState: { visible: true, scale: 2, wipe: 0.5 } });
  assert.deepEqual(JSON.parse(JSON.stringify(rProbe2.clips[0])), { x: 0, y: 0, w: 200, h: 400 }, 'centered 2x scaled wipe(0.5) must clip to left half [0..200, 0..400]');

  // Every stroked primitive preserves exact screen stroke width under 2x scale, and unstroked dot stays unstroked!
  assert.equal(rProbe2.shapes.length, rProbe1.shapes.length);
  for (let si = 0; si < rProbe1.shapes.length; si++) {
    const a1 = rProbe1.shapes[si], a2 = rProbe2.shapes[si];
    assert.equal(a1.kind, a2.kind);
    assert.ok(Math.abs(a2.screenSw - a1.screenSw) < 1e-6, `${a1.kind}[${si}] screen stroke drifted under 2x scale: ${a2.screenSw} != ${a1.screenSw}`);
  }
  assert.equal(rProbe2.shapes[0].screenSw, 0, 'unstroked S.dot must remain unstroked (0 px, not 6 px!) under scale:2');

  // String-form S.path intermediate draw < 1 & draw === 0 (Sol P1 #3c)
  const rDrawZero = makeRecorder();
  Ink.comp.render(rDrawZero.S, 'proxyProbe', probeBox, { size: 'm', cueState: { visible: true, draw: 0 } });
  assert.equal(rDrawZero.shapes.length, 0, 'cueState.draw=0 must suppress string paths and dots too');

  const rDrawHalf = makeRecorder();
  Ink.comp.render(rDrawHalf.S, 'proxyProbe', probeBox, { size: 'm', cueState: { visible: true, scale: 2, draw: 0.5 } });
  const linConverted = rDrawHalf.shapes.find((s) => s.kind === 'path' && Array.isArray(s.geom.pts) && s.geom.pts.length === 2 && s.geom.pts[0][1] === 10);
  assert.ok(linConverted && linConverted.st.draw === 0.5 && Math.abs(linConverted.screenSw - 2) < 1e-6, 'single linear string S.path at draw=0.5 must convert to array points with compensated stroke');
  const compoundSliced = rDrawHalf.shapes.find((s) => s.kind === 'path' && typeof s.geom.pts === 'string' && s.st.c === 'c3');
  assert.ok(compoundSliced && (compoundSliced.geom.pts.match(/M/g) || []).length === 2, '4-subpath compound S.path at draw=0.5 must slice to 2 subpaths');
  const curvedSampled = rDrawHalf.shapes.find((s) => s.kind === 'path' && Array.isArray(s.geom.pts) && s.geom.pts.length > 8 && s.st.c === 'c4');
  assert.ok(curvedSampled && curvedSampled.st.draw === 0.5 && (curvedSampled.st.a == null || curvedSampled.st.a === 1) && Math.abs(curvedSampled.screenSw - 4) < 1e-6, 'curved string S.path at draw=0.5 must sample into polyline points revealing along length at full opacity with compensated stroke');
  const compactArcSampled = rDrawHalf.shapes.find((s) => s.kind === 'path' && Array.isArray(s.geom.pts) && s.geom.pts.length > 8 && s.st.c === 'c1');
  assert.ok(compactArcSampled && compactArcSampled.st.draw === 0.5 && (compactArcSampled.st.a == null || compactArcSampled.st.a === 1) && Math.abs(compactArcSampled.screenSw - 3) < 1e-6, 'compact-flag elliptical arc M0 0 A30 20 0 0140 0 at draw=0.5 must sample into polyline points revealing along length');

  // Sol P1 #3b: direct o.focus dims base pass to 0.25 and clip-lifts focused part on BOTH rose & night
  for (const dark of [false, true]) {
    const rFocus = makeRecorder({ dark });
    Ink.micro.beginFrame(rFocus.S);
    Ink.comp.render(rFocus.S, 'rocLinked', boxes.m, { size: 'm', focus: 'rocPlot' });
    assert.ok(rFocus.groups.some((g) => g.a === 0.25), `dark=${dark} direct o.focus must dim base pass to 0.25`);
    assert.ok(rFocus.clips.length > 0 && rFocus.groups.some((g) => g.a === 1), `dark=${dark} direct o.focus must clip-lift focused pass at full opacity`);
    assert.equal(Ink.micro.checkOverlaps(rFocus.S).length, 0, `dark=${dark} direct o.focus must not self-collide labels`);
    // V5 (W1/W4-B): symmetric C1 focus glow (live=1) on both rose & night; felt c3 focus circle removed
    const c3FocusRings = rFocus.shapes.filter((s) => s.kind === 'circle' && s.st.c === 'c3' && s.geom.r > 40);
    assert.equal(c3FocusRings.length, 0, `dark=${dark} direct o.focus must not draw a felt c3 focus ring`);
    assert.ok(rFocus.groups.some((g) => g.live === 1), `dark=${dark} direct o.focus must elevate live on focused part`);
  }

  // Exact numeric & visual audit checks for all 8 flagships
  const rocM = makeRecorder();
  Ink.micro.beginFrame(rocM.S);
  Ink.comp.render(rocM.S, 'rocLinked', boxes.m, { size: 'm' });
  const rocMSemantic = rocM.textCalls.filter((t) => !/^-?\d+(?:\.\d+)?$/.test(t.str));
  assert.ok(rocMSemantic.length <= 3, `rocLinked LOD m must emit <= 3 semantic texts (got ${rocMSemantic.length}: ${rocMSemantic.map((t) => t.str).join(', ')})`);
  assert.equal(rocM.textCalls.some((t) => t.str === '0.5' || t.str === '-1' || t.str === '2'), false, 'rocLinked LOD m must drop middle ticks');
  const roc = Ink.comp.render(makeRecorder().S, 'rocLinked', boxes.l);
  assert.ok(Math.abs(roc.readouts.auc - 0.894) < 0.005, `rocLinked AUC=${roc.readouts.auc}`);

  // Bayes: Sol P1 #7 & P1 #4 exact integer PPV + exact drawn TP/FN disc counts (261/39) + TN hatch + mirrored layout + condBar below square
  const rBayesRare = makeRecorder();
  const bayesRare = Ink.comp.render(rBayesRare.S, 'bayesPopulation', boxes.l, { state: { p: 0.02, sens: 0.90, spec: 0.85, crop: 1 } });
  assert.equal(bayesRare.readouts.nTP, 18);
  assert.equal(bayesRare.readouts.nPos, 165);
  assert.ok(Math.abs(bayesRare.readouts.ppvPct - (100 * 18 / 165)) < 1e-6);
  assert.ok(bayesRare.parts.sickCol.x > bayesRare.parts.wellCol.x, 'sick column must sit on right adjacent to loupe');
  assert.ok(bayesRare.parts.condBar.y >= bayesRare.parts.square.y + bayesRare.parts.square.h, 'condBar must sit below square');
  assert.ok(rBayesRare.shapes.some((s) => s.st.c === 'mute' && s.st.fill === 'hatch'), 'TN block must use mute hatch');

  const rBayesCount = makeRecorder();
  const bayesCount = Ink.comp.render(rBayesCount.S, 'bayesPopulation', boxes.l, { state: { p: 0.30, sens: 0.87, spec: 0.85 } });
  assert.equal(bayesCount.readouts.nTP, 261);
  assert.equal(bayesCount.readouts.nFN, 39);
  const tpDiscShape = rBayesCount.shapes.find((s) => s.kind === 'path' && typeof s.geom.pts === 'string' && s.st.fc === 'c1');
  const fnDiscShape = rBayesCount.shapes.find((s) => s.kind === 'path' && typeof s.geom.pts === 'string' && s.st.fc === 'paper' && s.st.c === 'c1');
  const tpDrawn = tpDiscShape ? (tpDiscShape.geom.pts.match(/M/g) || []).length : 0;
  const fnDrawn = fnDiscShape ? (fnDiscShape.geom.pts.match(/M/g) || []).length : 0;
  assert.equal(tpDrawn, 261, `Bayes LOD l drawn TP dots (${tpDrawn}) must equal exact integer nTP (261)`);
  assert.equal(fnDrawn, 39, `Bayes LOD l drawn FN dots (${fnDrawn}) must equal exact integer nFN (39)`);

  const bayesCommon = Ink.comp.render(makeRecorder().S, 'bayesPopulation', boxes.l, { state: { p: 0.30, sens: 0.90, spec: 0.85 } });
  assert.ok(Math.abs(bayesCommon.readouts.ppvPct - 72.0) < 1e-6);

  // ConvWindow: Sol P2 #8 validation guards + digit7 & 12x12 crop
  assert.throws(() => Ink.comp.render(makeRecorder().S, 'convWindow', boxes.l, { state: { image: [] } }), /at least 3 rows/);
  assert.throws(() => Ink.comp.render(makeRecorder().S, 'convWindow', boxes.l, { state: { image: [[1, 2, 3], [1, 2], [1, 2, 3]] } }), /ragged/);
  const conv = Ink.comp.render(makeRecorder().S, 'convWindow', boxes.l, { state: { image: 'digit7', kernel: 'sobelX', at: 2 } });
  assert.equal(conv.readouts.sum, 3);
  const convR = Ink.comp.render(makeRecorder().S, 'convWindow', boxes.l, { state: { image: 'digit7', kernel: 'sobelX', at: 4 } });
  assert.equal(convR.readouts.sum, -4);
  const convM = makeRecorder();
  Ink.comp.render(convM.S, 'convWindow', boxes.m, { size: 'm' });
  assert.equal(convM.textCalls.some((t) => t.str === 'KERNEL'), false, 'convWindow LOD m must drop KERNEL label');

  // TissueSpecimen: LOD-invariant nT + 48x48 H/E rasters + niche=false/pips=false + ring exclusion
  const ch48 = Ink.comp.tissueChannels({ gridSize: 48, seed: 7 });
  assert.equal(ch48.hGrid.length, 48);
  assert.equal(ch48.eGrid.length, 48);
  const nucCrop = Ink.comp.findNucleusCrop(ch48, 12);
  assert.equal(nucCrop.crop.length, 12);
  assert.equal(nucCrop.crop[0].length, 12);
  const maxH = Math.max(...ch48.hGrid.flat());
  assert.ok(ch48.hGrid[24][24] < maxH * 0.25, 'lumen center H must stay near 0');
  const tisS = Ink.comp.render(makeRecorder().S, 'tissueSpecimen', boxes.s, { size: 's', state: { radiusUm: 105, seed: 7 } });
  const tisM = Ink.comp.render(makeRecorder().S, 'tissueSpecimen', boxes.m, { size: 'm', state: { radiusUm: 105, seed: 7 } });
  const tisL = Ink.comp.render(makeRecorder().S, 'tissueSpecimen', boxes.l, { size: 'l', state: { radiusUm: 105, seed: 7 } });
  assert.equal(tisS.readouts.nT, tisL.readouts.nT, 'tissueSpecimen nT must be LOD-invariant');
  assert.equal(tisM.readouts.nT, tisL.readouts.nT, 'tissueSpecimen nT must match between m and l');

  // BasisWarp: flip, shear, projection
  const bwDef = Ink.comp.render(makeRecorder().S, 'basisWarp', boxes.l);
  assert.ok(Math.abs(bwDef.readouts.det - 1.35) < 0.005);
  const bwFlip = Ink.comp.render(makeRecorder().S, 'basisWarp', boxes.l, { state: 'flip' });
  assert.ok(Math.abs(bwFlip.readouts.det - (-1.12)) < 0.005 && bwFlip.readouts.flipped === true);
  const bwProj = Ink.comp.render(makeRecorder().S, 'basisWarp', boxes.l, { state: 'projection' });
  assert.ok(Math.abs(bwProj.readouts.det - 0.5945) < 0.001);
  assert.ok(bwProj.readouts.cH > 0.7 && bwProj.readouts.cE > 0.25);

  // AttentionScores & AttentionMap (W4-B split components) + AttentionGeometry wrapper
  const attScores = Ink.comp.render(makeRecorder().S, 'attentionScores', boxes.l, { state: 'base' });
  assert.ok(Math.abs(attScores.readouts.raw[0] - 1.28) < 1e-6);
  assert.ok(attScores.readouts.w[0] > attScores.readouts.w[1] && attScores.readouts.best === 0);
  const attMap = Ink.comp.render(makeRecorder().S, 'attentionMap', boxes.l, { state: 'base' });
  assert.ok(Math.abs(attMap.readouts.y[0] - 0.3404) < 0.01 && Math.abs(attMap.readouts.y[1] - 0.2747) < 0.01);
  assert.ok(attMap.readouts.tipErrorPx < 0.5, `attentionMap tip error ${attMap.readouts.tipErrorPx} px >= 0.5`);
  const attM = makeRecorder();
  Ink.comp.render(attM.S, 'attentionGeometry', boxes.m, { size: 'm' });
  assert.ok(attM.textCalls.length <= 3, `attentionGeometry LOD m must emit <= 3 texts`);
  const att = Ink.comp.render(makeRecorder().S, 'attentionGeometry', boxes.l, { state: 'base' });
  assert.ok(Math.abs(att.readouts.raw[0] - 1.28) < 1e-6);
  assert.ok(Math.abs(att.readouts.y[0] - 0.3404) < 0.01 && Math.abs(att.readouts.y[1] - 0.2747) < 0.01);
  assert.ok(att.readouts.tipErrorPx < 0.5, `attentionGeometry tip error ${att.readouts.tipErrorPx} px >= 0.5`);

  // ToggleSwitch: smooth upper branch to u=2.20 & hysteresis at u=1.0
  const togUp = Ink.comp.render(makeRecorder().S, 'toggleSwitch', boxes.l, { state: { u: 1.0, dir: 'up' } });
  const togDown = Ink.comp.render(makeRecorder().S, 'toggleSwitch', boxes.l, { state: { u: 1.0, dir: 'down' } });
  assert.equal(togUp.readouts.branch, 'low');
  assert.equal(togDown.readouts.branch, 'high');
  assert.ok(togDown.readouts.tetR > togUp.readouts.tetR + 1.5);
  assert.ok(togUp.readouts.highMaxU >= 2.15, `toggleSwitch high branch must extend to u>=2.15 (got ${togUp.readouts.highMaxU})`);

  // PhasePortrait: exact fixed points & night trajectory dot styling
  const phRest = Ink.comp.render(makeRecorder().S, 'phasePortrait', boxes.l, { state: 'rest' });
  const phSpike = Ink.comp.render(makeRecorder({ dark: true }).S, 'phasePortrait', boxes.l, { state: 'spiking' });
  assert.equal(phRest.readouts.fixedPoint.kind, 'stable');
  assert.ok(Math.abs(phRest.readouts.fixedPoint.v - (-1.124)) < 0.02);
  assert.equal(phSpike.readouts.fixedPoint.kind, 'unstable');
  assert.ok(Math.abs(phSpike.readouts.fixedPoint.v - (-0.746)) < 0.02);
});

test('showcase HTML files, render-v2-shots.mjs, and RECOMPUTE-TABLES exist and parse cleanly', () => {
  const htmlFiles = [
    'gemini-v1/v2-showcase/golden-sheet.html',
    'gemini-v1/v2-showcase/showcase-a-screening.html',
    'gemini-v1/v2-showcase/showcase-b-pathology.html',
    'gemini-v1/v2-showcase/showcase-c-conv-reuse.html',
  ];
  for (const rel of htmlFiles) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing ${rel}`);
    const html = fs.readFileSync(abs, 'utf8');
    assert.equal(/https?:\/\//i.test(html), false, `${rel} must not reference external URLs`);
    const scripts = [...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
    for (const [, code] of scripts) {
      if (!code.trim()) continue;
      new vm.Script(code, { filename: rel });
    }
  }

  const rendererSrc = fs.readFileSync(path.join(ROOT, 'gemini-v1/v2-showcase/render-v2-shots.mjs'), 'utf8');
  for (const shot of [
    'golden-convWindow-done-mute.png',
    'golden-basisWarp-flip-mute.png',
    'maps-rose.png',
  ]) {
    assert.ok(rendererSrc.includes(shot), `render-v2-shots.mjs missing ${shot}`);
  }

  const tbl = fs.readFileSync(path.join(ROOT, 'gemini-v1/v2-showcase/RECOMPUTE-TABLES.md'), 'utf8');
  for (const tok of ['0.5945', '48x48', '12x12', '-1.124', '-0.746']) {
    assert.ok(tbl.includes(tok), `RECOMPUTE-TABLES.md missing "${tok}"`);
  }
});

test('showcase scenes execute cleanly across time slices (rose, night, mute) with zero issues and zero label overlaps', () => {
  const showcaseFiles = [
    { rel: 'gemini-v1/v2-showcase/golden-sheet.html', search: '?comp=rocLinked&pal=rose&mode=grid&ui=0', times: [0] },
    { rel: 'gemini-v1/v2-showcase/golden-sheet.html', search: '?comp=convWindow&pal=rose&mode=mute&state=done&ui=0', times: [0], mute: true },
    { rel: 'gemini-v1/v2-showcase/golden-sheet.html', search: '?comp=basisWarp&pal=rose&mode=mute&state=flip&ui=0', times: [0], mute: true },
    { rel: 'gemini-v1/v2-showcase/golden-sheet.html', search: '?comp=bayesPopulation&pal=night&mode=mute&ui=0', times: [0], mute: true },
    { rel: 'gemini-v1/v2-showcase/showcase-a-screening.html', search: '?pal=rose&ui=0', times: [0, 6, 9.6, 11, 16, 22, 34] },
    { rel: 'gemini-v1/v2-showcase/showcase-b-pathology.html', search: '?pal=rose&ui=0', times: [0, 5, 10, 18, 25, 26.5, 29] },
    { rel: 'gemini-v1/v2-showcase/showcase-c-conv-reuse.html', search: '?pal=night&ui=0', times: [0, 4, 6.6, 12, 16.5, 18.5, 22, 26.5, 28] },
  ];

  for (const item of showcaseFiles) {
    const { Ink, vmCtx } = loadV2Engine();
    let mounted = null;
    vmCtx.window = { location: { search: item.search }, __inkMute: Boolean(item.mute) };
    vmCtx.document = { getElementById: () => ({}) };
    vmCtx.URLSearchParams = URLSearchParams;
    Ink.mount = (_root, opts) => {
      mounted = opts;
      return { ready: Promise.resolve(), play() {} };
    };

    const html = fs.readFileSync(path.join(ROOT, item.rel), 'utf8');
    const scripts = [...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
    for (const [, code] of scripts) {
      if (code.trim()) vm.runInContext(code, vmCtx, { filename: item.rel });
    }
    assert.ok(mounted && mounted.scene, `${item.rel} (${item.search}) must call Ink.mount`);
    const sc = Ink.scene(mounted.scene);
    const dark = mounted.pal === 'night';
    for (const t of item.times) {
      const rec = makeRecorder({ dark, seed: sc.seed || 7 });
      sc.draw(rec.S, t);
      assert.equal(rec.issues.length, 0, `${item.rel} (${item.search}) at t=${t} emitted issues: ${JSON.stringify(rec.issues)}`);
      assert.equal(Ink.micro.checkOverlaps(rec.S).length, 0, `${item.rel} (${item.search}) at t=${t} has label overlaps`);
      assert.ok(rec.shapes.length > 0, `${item.rel} at t=${t} emitted 0 shapes`);
      if (item.mute) {
        assert.equal(rec.textCalls.length, 0, `${item.rel} mute mode emitted text`);
      }
    }
  }
});
