import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;

function makeDomStub() {
  class FakeEl {
    constructor(tag, ns = null) {
      this.tagName = tag.toUpperCase();
      this.ns = ns;
      this.id = '';
      this.className = '';
      this.dataset = {};
      this.attrs = {};
      this.children = [];
      this.parentNode = null;
      this._innerHTML = '';
      this.textContent = '';
      this.clientWidth = 1920;
      this.clientHeight = 1080;
      this.offsetWidth = 100;
      this.offsetHeight = 40;
      const props = new Map();
      this.style = new Proxy({}, {
        get(_t, prop) {
          if (prop === 'setProperty') return (k, v) => props.set(k, String(v));
          if (prop === 'getPropertyValue') return (k) => props.get(k) || '';
          if (prop === 'removeProperty') return (k) => props.delete(k);
          return _t[prop];
        },
        set(_t, prop, val) { _t[prop] = val; return true; },
      });
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === 'class') this.className = String(v);
      if (k === 'id') this.id = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    removeAttribute(k) { delete this.attrs[k]; }
    appendChild(ch) {
      if (ch.parentNode) ch.parentNode.removeChild(ch);
      ch.parentNode = this;
      this.children.push(ch);
      return ch;
    }
    removeChild(ch) {
      const idx = this.children.indexOf(ch);
      if (idx >= 0) this.children.splice(idx, 1);
      ch.parentNode = null;
      return ch;
    }
    set innerHTML(v) {
      this._innerHTML = String(v);
      this.children = [];
      if (this._innerHTML.includes('<defs>')) {
        const defs = new FakeEl('defs');
        defs._raw = '<defs>';
        defs.insertAdjacentHTML = (_pos, html) => { defs._raw += html; };
        this.appendChild(defs);
      }
      if (this._innerHTML.includes('class="ink-fg"')) {
        const g = new FakeEl('g');
        g.className = 'ink-fg';
        this.appendChild(g);
      }
    }
    get innerHTML() { return this._innerHTML; }
    querySelector(sel) {
      if (sel === '.ink-fg') return this.children.find((c) => c.className === 'ink-fg') || null;
      if (sel === 'defs') return this.children.find((c) => c.tagName === 'DEFS') || null;
      return null;
    }
    querySelectorAll() { return []; }
    getContext() {
      return {
        font: '700 44px sans-serif',
        save() {}, restore() {}, fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        arc() {}, closePath() {}, fill() {}, quadraticCurveTo() {}, stroke() {},
        measureText(s) {
          return {
            width: String(s).length * 10,
            actualBoundingBoxAscent: 12,
            actualBoundingBoxDescent: 3,
            fontBoundingBoxAscent: 14,
            fontBoundingBoxDescent: 4,
          };
        },
        canvas: { width: 1920, height: 1080 },
      };
    }
    getBoundingClientRect() { return { left: 0, top: 0, width: 1920, height: 1080 }; }
    addEventListener() {}
    removeEventListener() {}
    setPointerCapture() {}
    get classList() {
      const el = this;
      return {
        toggle(cls, on) {
          const set = new Set(el.className.split(/\s+/).filter(Boolean));
          if (on) set.add(cls); else set.delete(cls);
          el.className = [...set].join(' ');
        },
        contains(cls) { return el.className.split(/\s+/).includes(cls); },
        add(cls) { this.toggle(cls, true); },
        remove(cls) { this.toggle(cls, false); },
      };
    }
  }
  const head = new FakeEl('head');
  const body = new FakeEl('body');
  const root = new FakeEl('div');
  body.appendChild(root);
  const findById = (el, id) => {
    if (el.id === id) return el;
    for (const ch of el.children || []) {
      const hit = findById(ch, id);
      if (hit) return hit;
    }
    return null;
  };
  const document = {
    head, body, activeElement: null,
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById(id) { return findById(head, id) || findById(body, id) || null; },
    querySelector(sel) { return sel.startsWith('#') ? this.getElementById(sel.slice(1)) : null; },
    createElement(tag) { return new FakeEl(tag); },
    createElementNS(ns, tag) { return new FakeEl(tag, ns); },
  };
  const windowObj = { location: { search: '' }, addEventListener() {}, removeEventListener() {} };
  return { root, head, body, document, window: windowObj };
}

function loadEnv({ withDom = false } = {}) {
  const dom = withDom ? makeDomStub() : null;
  const ctxObj = {
    Ink: {},
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp,
    parseFloat, parseInt, isFinite, isNaN,
    console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: (fn) => { fn(0); return 1; },
    cancelAnimationFrame() {},
  };
  if (dom) {
    dom.window.Ink = ctxObj.Ink;
    ctxObj.document = dom.document;
    ctxObj.window = dom.window;
  }
  ctxObj.globalThis = ctxObj;
  const ctx = vm.createContext(ctxObj);
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  for (const rel of [
    'engine/tokens.js',
    'engine/riso.js',
    'engine/ink.js',
    'engine/looks.js',
    'engine/micro.js',
    'engine/fx.js',
    'engine/cue.js',
    'engine/video-stage.js',
  ]) {
    run(rel);
  }
  return { Ink: ctx.Ink, ctx, dom };
}

function makeRecorder({ dark = false } = {}) {
  const shapes = [];
  const labels = [];
  let regDepth = 0;
  let alpha = 1;
  const record = (m, geom, st) => {
    const s = st || {};
    shapes.push({ m, geom, st: { ...s }, inReg: regDepth > 0, a: (s.a != null ? s.a : 1) * alpha });
  };
  const S = {
    pal: { id: dark ? 'night' : 'rose', dark },
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const pReg = regDepth;
      const pA = alpha;
      if (o && o.reg === true) regDepth++;
      else if (o && o.reg === false) regDepth = 0;
      if (o && o.a != null) alpha *= o.a;
      try { if (fn) fn(S); } finally { regDepth = pReg; alpha = pA; }
    },
    path(pts, st) { record('path', { pts }, st); },
    poly(pts, st) { record('poly', { pts }, st); },
    line(x1, y1, x2, y2, st) { record('line', { x1, y1, x2, y2 }, st); },
    dot(x, y, r, st) { record('dot', { x, y, r }, st); },
    circle(x, y, r, st) { record('circle', { x, y, r }, st); },
    rect(x, y, w, h, st) { record('rect', { x, y, w, h }, st); },
    label(x, y, str, st) {
      const s = st || {};
      const sz = Number(s.size != null ? s.size : 44);
      assert.ok(sz >= 34, `label font size ${sz} < 34 for "${str}"`);
      labels.push({ x, y, str: String(str), size: sz, st: { ...s }, inReg: regDepth > 0 });
      return { x: x - 60, y: y - 20, w: 120, h: 40 };
    },
    clip(_b, fn) { if (fn) fn(S); },
    dim(_f, fn) { if (fn) fn(S); },
  };
  return { S, shapes, labels };
}

test('source purity: engine/fx.js and engine/video-stage.js have zero Math.random, raw colors, or off:true', () => {
  for (const rel of ['engine/fx.js', 'engine/video-stage.js']) {
    const src = read(rel);
    assert.equal(HEX_RE.test(src), false, `${rel} must contain zero raw hex/rgb/hsl`);
    assert.equal(/\bMath\.random\b/.test(src), false, `${rel} must contain zero Math.random`);
    assert.equal(/\boff\s*:\s*true\b|\boffX\s*:|\boffY\s*:/.test(src), false, `${rel} must contain zero print offsets`);
  }
});

test('Ink.motion.subSpan: sequential, overlap, dwell, and easing mapping', () => {
  const { Ink } = loadEnv();
  const { subSpan } = Ink.motion;

  assert.equal(subSpan(0, 0, 4), 0);
  assert.equal(subSpan(0.24, 1, 4, { ease: 'lin' }), 0);
  assert.ok(Math.abs(subSpan(0.375, 1, 4, { ease: 'lin' }) - 0.5) < 1e-6);
  assert.equal(subSpan(0.5, 1, 4, { ease: 'lin' }), 1);
  assert.equal(subSpan(1, 3, 4), 1);
  assert.equal(subSpan(0.5, 5, 4), 0);

  // overlap allows step 1 to start before step 0 finishes
  const s1Ov = subSpan(0.3, 1, 3, { overlap: 0.4, ease: 'lin' });
  assert.ok(s1Ov > 0 && s1Ov < 1);

  // dwell reaches 1 before slot ends and holds through dwell window
  assert.equal(subSpan(0.45, 0, 2, { dwell: 0.2, ease: 'lin' }), 1);
  assert.ok(subSpan(0.2, 0, 2, { dwell: 0.2, ease: 'lin' }) > 0.49);
});

test('Ink.motion.tweenValue: numeric easing + true minus U+2212 formatting', () => {
  const { Ink } = loadEnv();
  const { tweenValue } = Ink.motion;

  const r0 = tweenValue(-6, 4, 0, { dec: 2, sign: true });
  assert.equal(r0.value, -6);
  assert.equal(r0.text, '\u22126.00');
  assert.equal(r0.p, 0);

  const rMid = tweenValue(-6, 4, 0.5, { ease: 'lin', dec: 1, sign: true, prefix: 'g = ', unit: '%' });
  assert.equal(rMid.value, -1);
  assert.equal(rMid.text, 'g = \u22121.0%');

  const rTinyNeg = tweenValue(-0.001, 1, 0, { dec: 2 });
  assert.equal(rTinyNeg.text, '0.00', 'sub-precision negative rounds cleanly without minus zero');

  const rPos = tweenValue(0, 1.5, 1, { dec: 2, sign: true, suffix: ' step' });
  assert.equal(rPos.text, '+1.50 step');
});

test('Ink.motion.followCurve: supports both polyline and fn(u), exact arc-length headPts and unit tangent', () => {
  const { Ink } = loadEnv();
  const { followCurve } = Ink.motion;

  const polyRes0 = followCurve([[100, 500], [500, 500], [500, 100]], 0, { ease: 'lin' });
  assert.deepEqual([polyRes0.x, polyRes0.y], [100, 500]);
  assert.equal(polyRes0.headPts.length, 1);
  assert.ok(Math.abs(Math.hypot(polyRes0.dx, polyRes0.dy) - 1) < 1e-6);

  const polyResMid = followCurve([[100, 500], [500, 500], [500, 100]], 0.5, { ease: 'lin' });
  assert.ok(Math.abs(polyResMid.x - 500) < 1e-4 && Math.abs(polyResMid.y - 500) < 1e-4);

  const fnRes = followCurve((u) => [200 + 800 * u, 600 - 300 * Math.sin(Math.PI * u)], 0.5, { steps: 40, ease: 'lin' });
  assert.equal(fnRes.pts.length, 41);
  assert.ok(Math.abs(fnRes.x - 600) < 1e-3 && Math.abs(fnRes.y - 300) < 1e-3);
  assert.ok(Math.abs(Math.hypot(fnRes.dx, fnRes.dy) - 1) < 1e-6);
  assert.ok(Math.abs(fnRes.angle - Math.atan2(fnRes.dy, fnRes.dx)) < 1e-6);
  assert.ok(fnRes.headPts.length > 5 && fnRes.headPts.length <= 41);
});

test('Ink.motion.stepPath: roll (curveFn & Catmull-Rom), hop, bounce (spring squash), slide, object waypoints', () => {
  const { Ink } = loadEnv();
  const { stepPath } = Ink.motion;

  // Object waypoints with extra metadata (including `w`, ensuring point x/y wins over box w/h!)
  const wps = [
    { x: 240, y: 300, w: 0, loss: 9 },
    { x: 640, y: 650, w: 1.5, loss: 2.25 },
    { x: 840, y: 740, w: 2.25, loss: 0.56 },
    { x: 960, y: 780, w: 3.0, loss: 0 },
  ];

  // p=0 starts cleanly at wp[0] with settled=false
  const st0 = stepPath(wps, 0, { mode: 'roll' });
  assert.equal(st0.x, 240);
  assert.equal(st0.y, 300);
  assert.equal(st0.completedCount, 0);
  assert.equal(st0.totalSteps, 3);
  assert.equal(st0.settled, false);
  assert.equal(st0.visitedPts.length, 1);

  // hop raises y (negative screen offset) mid-step
  const stHop = stepPath([[200, 600], [600, 600]], 0.43, { mode: 'hop', dwell: 0.14, ease: 'lin' });
  assert.ok(stHop.y < 520, `expected upward parabolic arc (y < 520), got y=${stHop.y}`);
  assert.equal(stHop.stepIdx, 0);

  // custom arcHeight honored
  const stHopCustom = stepPath([[200, 600], [600, 600]], 0.5, { mode: 'hop', dwell: 0, arcHeight: 200, ease: 'lin' });
  assert.ok(Math.abs(stHopCustom.y - 400) < 1e-4, `expected peak y=400 with arcHeight=200, got ${stHopCustom.y}`);

  // bounce produces squash/stretch deformation during flight/landing and settles at 1,1 at p=1
  const stBounce = stepPath([[200, 600], [600, 600]], 0.85, { mode: 'bounce', dwell: 0.25 });
  assert.ok(stBounce.scaleX !== 1 || stBounce.scaleY !== 1, 'bounce phase applies landing squash');
  const stEnd = stepPath(wps, 1, { mode: 'bounce' });
  assert.equal(stEnd.settled, true);
  assert.equal(stEnd.completedCount, 3);
  assert.deepEqual([stEnd.scaleX, stEnd.scaleY], [1, 1]);
  assert.deepEqual([stEnd.x, stEnd.y], [960, 780]);
  assert.equal(stEnd.visitedPts.length, 4);

  // roll with parametric curveFn(u) -> [x, y]
  const parabola = (u) => [240 + 720 * u, 780 - 480 * (1 - u) * (1 - u)];
  const stCurve = stepPath([[240, 300], [600, 660], [960, 780]], 0.5, { mode: 'roll', curveFn: parabola, dwell: 0 });
  assert.ok(stCurve.trailPts.length >= 4);

  // roll with scalar curveFn(x) -> y
  const scalarQuad = (x) => 780 - 0.001 * (x - 960) * (x - 960);
  const stScalar = stepPath([[260, scalarQuad(260)], [960, 780]], 0.5, { mode: 'roll', curveFn: scalarQuad, dwell: 0, ease: 'lin' });
  assert.ok(Math.abs(stScalar.y - scalarQuad(stScalar.x)) < 5);

  // slide with speedScale
  const stFast = stepPath([[200, 400], [800, 400]], 0.5, { mode: 'slide', speedScale: 2 });
  assert.equal(stFast.settled, true);
  assert.equal(stFast.x, 800);
});

test('Ink.motion.drawStepPath & drawRollAlong: progressive rendering (zero full dump at p=0), live DOM lint compliance', () => {
  const { Ink, dom } = loadEnv({ withDom: true });
  const wps = [[220, 320], [580, 640], [860, 760], [1080, 800]];

  // 1. At p = 0: zero trail paths and zero breadcrumbs — only the initial live marker dot!
  const rec0 = makeRecorder();
  Ink.motion.drawStepPath(rec0.S, wps, 0, { mode: 'hop', head: true, c: 'c1' });
  assert.equal(rec0.shapes.filter((sh) => sh.m === 'path').length, 0, 'p=0 must NOT emit full path arrows');
  assert.equal(rec0.shapes.filter((sh) => sh.m === 'dot').length, 1, 'p=0 draws only starting marker dot');
  assert.ok(rec0.shapes.every((sh) => sh.inReg), 'all drawStepPath shapes run inside reg:true');

  // 2. At p = 0.55: completed segment + active segment + chevron arrowheads + 0.55 breadcrumbs + live marker + label >= 34px
  const recMid = makeRecorder();
  const stMid = Ink.motion.drawStepPath(recMid.S, wps, 0.55, {
    mode: 'hop',
    head: true,
    dash: true,
    c: 'c1',
    label: (st) => `step ${st.stepIdx + 1}`,
  });
  assert.ok(stMid.completedSegs.length === 1);
  assert.ok(recMid.shapes.filter((sh) => sh.m === 'path').length >= 2, 'completed + active trail paths emitted');
  const crumbs = recMid.shapes.filter((sh) => sh.m === 'dot' && Math.abs(sh.a - 0.55) < 1e-4);
  assert.equal(crumbs.length, 2, 'visited waypoints get subtle 0.55 breadcrumbs');
  assert.equal(recMid.labels.length, 1);
  assert.equal(recMid.labels[0].str, 'step 2');
  assert.ok(recMid.labels[0].size >= 34);

  // 3. drawRollAlong draws progressive headPts + tangent arrow + bead
  const recRoll = makeRecorder();
  const rollSt = Ink.motion.drawRollAlong(recRoll.S, (u) => [200 + 800 * u, 700 - 300 * Math.sin(Math.PI * u)], 0.6, {
    c: 'c3',
    head: true,
    tangent: true,
    guide: true,
    label: 'descent',
  });
  assert.ok(rollSt.x > 500 && rollSt.y < 700);
  assert.ok(recRoll.shapes.some((sh) => sh.m === 'path') && recRoll.shapes.some((sh) => sh.m === 'dot'));
  assert.equal(recRoll.labels[0].str, 'descent');

  // 4. Live Ink.mount SVG probe passes zero flatBodies, zero regViolations, zero textBackdrops
  Ink.scene({
    id: 'v7-dom-check',
    dur: 2,
    draw(S, t) {
      const p = S.tw(t, 0, 2, 'lin');
      Ink.motion.drawStepPath(S, wps, p, { mode: 'bounce', c: 'c1', head: true, label: 'w' });
      Ink.motion.drawRollAlong(S, [[1180, 320], [1420, 620], [1640, 760]], p, { c: 'c3', tangent: true });
    },
  });
  const ctrl = Ink.mount(dom.root, { scene: 'v7-dom-check', look: 'plate', pal: 'rose', t: 1.0 });
  const pr0 = ctrl.probe(0);
  const prMid = ctrl.probe(1.1);
  assert.notEqual(pr0.hash, prMid.hash, 'DOM stage frame changes progressively between t=0 and t=1.1');
  assert.equal(prMid.flatBodies.length, 0, 'zero flatBodies');
  assert.equal(prMid.regViolations.length, 0, 'zero regViolations');
  assert.equal(prMid.textBackdrops.length, 0, 'zero textBackdrops');
  ctrl.destroy();
});

test('Ink.motion.morphPts & Ink.fx (stepPath, bouncePath, rollAlong, morphShape) direct + Ink.cue integration', () => {
  const { Ink } = loadEnv();
  const { morphPts } = Ink.motion;

  const tri = [[0, 0], [100, 0], [50, 100]];
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const m0 = morphPts(tri, sq, 0, { closed: true, ease: 'lin' });
  const mHalf = morphPts(tri, sq, 0.5, { closed: true, ease: 'lin' });
  const m1 = morphPts(tri, sq, 1, { closed: true, ease: 'lin' });
  assert.equal(m0.length, 32, 'default count >= 32');
  assert.equal(mHalf.length, 32);
  assert.equal(m1.length, 32);

  // Open polyline preserves exact endpoints
  const openA = [[100, 200], [400, 200]];
  const openB = [[100, 600], [400, 600]];
  const om = morphPts(openA, openB, 0.5, { closed: false, ease: 'lin', count: 10 });
  assert.equal(om.length, 10);
  assert.deepEqual(JSON.parse(JSON.stringify(om[0])), [100, 400]);
  assert.deepEqual(JSON.parse(JSON.stringify(om[9])), [400, 400]);

  // All 4 Ink.fx entries registered and runnable directly + via Ink.cue
  const listed = Ink.fx.list().map((x) => x.id);
  for (const id of ['stepPath', 'rollAlong', 'bouncePath', 'morphShape']) {
    assert.ok(listed.includes(id), `Ink.fx.list() missing ${id}`);
  }

  const anchors = {
    a: { cx: 200, cy: 300, r: 10 },
    b: { cx: 600, cy: 500, r: 10 },
    c: { cx: 900, cy: 650, r: 10 },
  };
  const plan = Ink.cue.compile([
    ['fx', 'stepPath', '*', { waypoints: ['a', 'b', 'c'], at: 0, dur: 1.0, c: 'c1' }],
    ['fx', 'bouncePath', '*', { waypoints: [[200, 400], [500, 400]], at: 0, dur: 1.0, c: 'c2' }],
    ['fx', 'rollAlong', '*', { curve: [[200, 700], [600, 700]], at: 0, dur: 1.0, c: 'c3' }],
    ['fx', 'morphShape', '*', { ptsA: tri, ptsB: sq, at: 0, dur: 1.0, fill: 'crayon', c: 'c4' }],
  ], { allowManyMoves: true });

  const rec = makeRecorder();
  Ink.cue.overlay(rec.S, plan, 0.5, anchors, {});
  assert.ok(rec.shapes.length >= 6, 'all 4 Ink.fx cues draw cleanly through Ink.cue.overlay');
  assert.ok(rec.shapes.every((sh) => sh.inReg), 'all Ink.fx shapes stay in reg:true');
});

test('End-to-end Ink.video + Ink.motion A->B->A seek parity and progressive GD trajectory', () => {
  const { Ink, dom } = loadEnv({ withDom: true });
  const ep = {
    id: 'gd-motion-e2e',
    scenes: [{
      id: 's01',
      beats: [
        {
          id: 'b1',
          narration: 'Ball rolls smoothly down the valley [pause 0.3] then stops.',
          subCues: [{ at: 'start', reveal: ['valley'] }],
          holds: { leadSec: 0.2, postSec: 0.6 },
        },
        {
          id: 'b2',
          narration: 'Overshooting step bounces across the ridge.',
          subCues: [{ at: 'start', replace: { out: ['valley'], in: ['explode'], breathSec: 0.1 } }],
          holds: { leadSec: 0.2, postSec: 0.6 },
        },
      ],
    }],
  };

  const mapX = (w) => 300 + ((w + 1) / 8) * 1320;
  const mapY = (w) => 840 - ((w - 3) * (w - 3) / 16) * 580;

  const assets = {
    parts: {
      valley: {
        box: { x: 240, y: 180, w: 1440, h: 720 },
        draw(S, pState, ctx) {
          const m = ctx.motion;
          const p = ctx.sub(0.1, 0.85, 'io');
          const st = m.drawRollAlong(S, (u) => {
            const w = 0 + 2.8 * u;
            return [mapX(w), mapY(w)];
          }, p, { c: 'c1', head: true, tangent: true, a: pState.effA });
          const tv = m.tweenValue(0, 2.8, p, { dec: 2, prefix: 'w = ' });
          S.label(st.x, st.y - 54, tv.text, { size: 38, c: 'c1', font: 'tabular', a: pState.effA });
        },
      },
      explode: {
        box: { x: 240, y: 180, w: 1440, h: 720 },
        draw(S, pState, ctx) {
          const m = ctx.motion;
          const wps = [[mapX(0), mapY(0)], [mapX(6.2), mapY(6.2)], [mapX(-1.0), mapY(-1.0)]];
          m.drawStepPath(S, wps, pState.prog, { mode: 'bounce', c: 'c2', head: true, a: pState.effA });
        },
      },
    },
  };

  Ink.video.register(ep, assets, null);
  const ctrl = Ink.mount(dom.root, { scene: 'gd-motion-e2e', look: 'plate', pal: 'rose', t: 0 });
  const hStart = ctrl.probe(0.1).hash;
  const hMid = ctrl.probe(1.6).hash;
  const hLate = ctrl.probe(4.2).hash;
  // Seek forward and back to verify exact A -> B -> A parity
  const hMidRevisit = ctrl.probe(1.6).hash;
  assert.notEqual(hStart, hMid);
  assert.notEqual(hMid, hLate);
  assert.equal(hMidRevisit, hMid, 'exact deterministic A->B->A seek parity');
  ctrl.destroy();
});
