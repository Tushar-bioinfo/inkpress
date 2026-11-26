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
        set(_t, prop, val) {
          _t[prop] = val;
          return true;
        },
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
      if (sel === 'svg.ink-math-strike') return this.children.find((c) => c.tagName === 'SVG' && c.className === 'ink-math-strike') || null;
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
    head,
    body,
    activeElement: null,
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById(id) { return findById(head, id) || findById(body, id) || null; },
    querySelector(sel) { return sel.startsWith('#') ? this.getElementById(sel.slice(1)) : null; },
    createElement(tag) { return new FakeEl(tag); },
    createElementNS(ns, tag) { return new FakeEl(tag, ns); },
  };

  const windowObj = {
    location: { search: '' },
    addEventListener() {},
    removeEventListener() {},
  };

  return { root, head, body, document, window: windowObj, FakeEl };
}

function loadVideoEnv({ withDom = false, withKatex = false } = {}) {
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
  if (withKatex) {
    run('engine/vendor/katex/katex.min.js');
    if (dom) dom.window.katex = ctx.katex;
  }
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

function makeCallRecorder({ dark = false } = {}) {
  const calls = [];
  let camScale;
  let curAlpha = 1;
  let curDimExempt = false;
  let curX = 0;
  let curY = 0;
  let curScale = 1;
  const S = {
    pal: { id: dark ? 'night' : 'rose', dark },
    get _cameraScale() { return camScale; },
    set _cameraScale(v) { camScale = v; },
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const pA = curAlpha;
      const pD = curDimExempt;
      const pX = curX;
      const pY = curY;
      const pS = curScale;
      if (o && o.a != null) curAlpha *= o.a;
      if (o && o.dim === false) curDimExempt = true;
      if (o && o.x != null) curX += o.x;
      if (o && o.y != null) curY += o.y;
      if (o && o.scale != null) curScale *= o.scale;
      calls.push({ m: 'g', opts: { ...(o || {}) }, a: curAlpha, dimExempt: curDimExempt, camScale });
      try { if (fn) fn(S); } finally {
        curAlpha = pA; curDimExempt = pD; curX = pX; curY = pY; curScale = pS;
      }
    },
    focus(cfg) { calls.push({ m: 'focus', cfg: { ...(cfg || {}) } }); return cfg; },
    focusGlow(target, opts) { calls.push({ m: 'focusGlow', target, opts: { ...(opts || {}) } }); },
    plotBox(x, y, w, h, opts) { calls.push({ m: 'plotBox', x, y, w, h, opts: { ...(opts || {}) }, a: curAlpha }); return { x, y, w, h }; },
    rect(x, y, w, h, opts) { calls.push({ m: 'rect', x, y, w, h, opts: { ...(opts || {}) }, a: curAlpha, dx: curX, dy: curY }); return { x, y, w, h }; },
    line(x1, y1, x2, y2, opts) { calls.push({ m: 'line', x1, y1, x2, y2, opts: { ...(opts || {}) }, a: curAlpha, dimExempt: curDimExempt }); },
    arrow(x1, y1, x2, y2, opts) { calls.push({ m: 'arrow', x1, y1, x2, y2, opts: { ...(opts || {}) }, a: curAlpha }); },
    wave(x1, y1, x2, y2, opts) { calls.push({ m: 'wave', x1, y1, x2, y2, opts: { ...(opts || {}) }, a: curAlpha }); },
    path(pts, opts) { calls.push({ m: 'path', pts, opts: { ...(opts || {}) }, a: curAlpha }); },
    poly(pts, opts) { calls.push({ m: 'poly', pts, opts: { ...(opts || {}) }, a: curAlpha }); },
    circle(cx, cy, r, opts) { calls.push({ m: 'circle', cx, cy, r, opts: { ...(opts || {}) }, a: curAlpha }); },
    ring(cx, cy, r, opts) { calls.push({ m: 'ring', cx, cy, r, opts: { ...(opts || {}) }, a: curAlpha }); },
    dot(cx, cy, r, opts) { calls.push({ m: 'dot', cx, cy, r, opts: { ...(opts || {}) }, a: curAlpha }); },
    label(x, y, str, opts) { calls.push({ m: 'label', x, y, str, opts: { ...(opts || {}) }, a: curAlpha }); return { x, y, w: 120, h: 44 }; },
    tag(x, y, str, opts) { calls.push({ m: 'tag', x, y, str, opts: { ...(opts || {}) }, a: curAlpha }); return { x, y, w: 140, h: 48 }; },
    math(x, y, tex, opts) { calls.push({ m: 'math', x, y, tex, opts: { ...(opts || {}) }, a: curAlpha }); return { x, y, w: 160, h: 64 }; },
    pip(x, y, r, opts) { calls.push({ m: 'pip', x, y, r, opts: { ...(opts || {}) }, a: curAlpha }); },
    clip(_b, fn) { if (fn) fn(S); },
    dim(_f, fn) { if (fn) fn(S); },
  };
  return { S, calls };
}

test('source purity: engine/cue.js and engine/video-stage.js contain zero Math.random() or raw hex/rgb/hsl literals', () => {
  for (const rel of ['engine/cue.js', 'engine/video-stage.js']) {
    const src = read(rel);
    assert.equal(/\bMath\.random\b/.test(src), false, `${rel} must not use Math.random`);
    const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(HEX_RE.test(noComments), false, `${rel} must not contain raw hex/rgb/hsl literals`);
  }
});

test('Ink.stage preserved & Ink.cue unified focus dim constants (0.38 rose / 0.42 night, spotlight 0.45, ponder 0.30)', () => {
  const { Ink } = loadVideoEnv();
  assert.equal(typeof Ink.stage?.compile, 'function', 'Ink.stage.compile must remain intact');

  // Legacy compile() preserves v3 guardrail defaults
  const legacyPlan = Ink.cue.compile([['focus', 'a', { at: 0, dur: 0.6, until: 3 }]]);
  assert.ok(Math.abs(Ink.cue.state(legacyPlan, 1.5, 'b', { dark: false }).a - 0.22) < 1e-6);
  assert.ok(Math.abs(Ink.cue.state(legacyPlan, 1.5, 'b', { dark: true }).a - 0.20) < 1e-6);

  // Unified focus dim (mode: 'video' / unifiedDim: true) uses 0.38 (rose) / 0.42 (night) with 0.6s io default
  assert.equal(Ink.cue.verbs().focus.dur, 0.6);
  assert.equal(Ink.cue.verbs().focus.ease, 'io');
  assert.equal(Ink.cue.FOCUS_DIM.rose, 0.38);
  assert.equal(Ink.cue.FOCUS_DIM.night, 0.42);
  assert.equal(Ink.cue.FOCUS_DIM.spotlight, 0.45);
  assert.equal(Ink.cue.FOCUS_DIM.ponder, 0.30);

  const v5Plan = Ink.cue.compile([['focus', 'a', { at: 0, until: 3 }]], { mode: 'video' });
  assert.ok(Math.abs(Ink.cue.state(v5Plan, 1.5, 'b', { dark: false }).a - 0.38) < 1e-6);
  assert.ok(Math.abs(Ink.cue.state(v5Plan, 1.5, 'b', { dark: true }).a - 0.42) < 1e-6);

  const spotPlan = Ink.cue.compile([['spotlight', 'a', { at: 0, until: 3 }]], { mode: 'video' });
  assert.ok(Math.abs(Ink.cue.state(spotPlan, 1.5, 'b', { dark: false }).dim - 0.45) < 1e-6);
  assert.ok(Math.abs(Ink.cue.state(spotPlan, 1.5, 'b', { dark: true }).dim - 0.45) < 1e-6);
});

test('Decision 5A+ camera: optical centering, deeper detail/tail push, safe clamping, plate-edge parity, visibleRect, offFrameAlpha, S._cameraScale', () => {
  const { Ink } = loadVideoEnv();
  const SAFE = Ink.cue.SAFE;
  assert.deepEqual({ ...SAFE }, { x0: 68, y0: 68, x1: 1852, y1: 1012 });

  // 1. Deeper detail push (1.35x - 1.65x) optically centered
  const detailBox = { x: 760, y: 390, w: 400, h: 300 };
  const camDetail = Ink.cue.cameraForBox(detailBox, { preset: 'detail' });
  assert.ok(camDetail.scale >= 1.35 && camDetail.scale <= 1.65, `expected detail scale in [1.35, 1.65], got ${camDetail.scale}`);
  const centerX = camDetail.x + (detailBox.x + detailBox.w * 0.5) * camDetail.scale;
  const centerY = camDetail.y + (detailBox.y + detailBox.h * 0.5) * camDetail.scale;
  assert.ok(Math.abs(centerX - 960) < 1e-6 && Math.abs(centerY - 540) < 1e-6, 'centered subject maps directly to stage center');

  // 2. Right-edge tail push (Decision 5A+): plate edge [0..1920, 0..1080] NEVER pulls inward AND box stays strictly inside SAFE
  const tailBox = { x: 1440, y: 420, w: 340, h: 320 };
  const camTail = Ink.cue.cameraForBox(tailBox, { preset: 'tail', zoom: 1.50 });
  assert.ok(camTail.scale >= 1.35 && camTail.scale <= 1.65);
  const proj = (px, py, c) => [c.x + px * c.scale, c.y + py * c.scale];
  const [pLeft] = proj(0, 0, camTail);
  const [pRight, pBottom] = proj(1920, 1080, camTail);
  const [, pTop] = proj(0, 0, camTail);
  assert.ok(pLeft <= 1e-6 && pTop <= 1e-6, 'left/top plate edges never pull inward');
  assert.ok(pRight >= 1920 - 1e-6 && pBottom >= 1080 - 1e-6, 'right/bottom plate edges never pull inward');
  const [bx0, by0] = proj(tailBox.x, tailBox.y, camTail);
  const [bx1, by1] = proj(tailBox.x + tailBox.w, tailBox.y + tailBox.h, camTail);
  assert.ok(bx0 >= SAFE.x0 - 1e-6 && by0 >= SAFE.y0 - 1e-6 && bx1 <= SAFE.x1 + 1e-6 && by1 <= SAFE.y1 + 1e-6,
    `tailBox projected [${bx0},${by0},${bx1},${by1}] must sit strictly inside SAFE`);

  // 3. Oversized box clamps scale cleanly to sMaxFit
  const hugeBox = { x: 140, y: 120, w: 1200, h: 720 };
  const camHuge = Ink.cue.cameraForBox(hugeBox, { zoom: 2.2, pad: 48 });
  assert.ok(camHuge.scale <= camHuge.sMaxFit + 1e-6 && camHuge.scale >= 1.0);
  const [hx0, hy0] = proj(hugeBox.x, hugeBox.y, camHuge);
  const [hx1, hy1] = proj(hugeBox.x + hugeBox.w, hugeBox.y + hugeBox.h, camHuge);
  assert.ok(hx0 >= SAFE.x0 - 1e-6 && hy0 >= SAFE.y0 - 1e-6 && hx1 <= SAFE.x1 + 1e-6 && hy1 <= SAFE.y1 + 1e-6);

  // 4. visibleRect + offFrameAlpha fading >20% outside over p in [0.15, 0.55] (landmarks exempt)
  const vrWide = Ink.cue.visibleRect({ x: 0, y: 0, scale: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(vrWide)), { x: 56, y: 56, w: 1808, h: 968, x0: 56, y0: 56, x1: 1864, y1: 1024 });
  const vrTail = Ink.cue.visibleRect(camTail);
  assert.ok(Math.abs(vrTail.w - 1808 / camTail.scale) < 1e-4 && vrTail.x1 <= 1920 && vrTail.x > 400);
  const farLeft = { x: 100, y: 300, w: 200, h: 200 };
  assert.equal(Ink.cue.offFrameAlpha(farLeft, camTail, 0.10), 1, 'before 0.15 stays at 1');
  const midFade = Ink.cue.offFrameAlpha(farLeft, camTail, 0.35);
  assert.ok(midFade > 0.1 && midFade < 0.9, `expected smooth mid-fade, got ${midFade}`);
  assert.equal(Ink.cue.offFrameAlpha(farLeft, camTail, 0.55), 0, 'by 0.55 fades out completely');
  assert.equal(Ink.cue.offFrameAlpha(farLeft, camTail, 0.55, { landmark: true }), 1, 'landmarks stay visible');

  // 5. withCamera sets and restores S._cameraScale even if callback throws
  const rec = makeCallRecorder();
  Ink.cue.withCamera(rec.S, camTail, (S) => {
    assert.equal(S._cameraScale, camTail.scale);
  });
  assert.equal(rec.S._cameraScale, undefined);
  assert.throws(() => {
    Ink.cue.withCamera(rec.S, camTail, () => { throw new Error('boom'); });
  }, /boom/);
  assert.equal(rec.S._cameraScale, undefined, 'withCamera restores S._cameraScale in finally');
});

test('Auto-tag rejection strikes: Ink.cue.drawStrike & cross default to c2, w >= 6, data-role="strike"', () => {
  const { Ink } = loadVideoEnv();
  const plan = Ink.cue.compile([['cross', 'trapCell', 'strike', { at: 0, dur: 0.4, until: 2 }]]);
  const rec = makeCallRecorder();
  Ink.cue.overlay(rec.S, plan, 1.0, { trapCell: { x: 500, y: 400, w: 180, h: 80 } });
  const ln = rec.calls.find((c) => c.m === 'line');
  assert.ok(ln, 'cross emits strike line');
  assert.equal(ln.opts.c, 'c2');
  assert.ok(ln.opts.w >= 6, `strike stroke width must be >= 6, got ${ln.opts.w}`);
  assert.equal(ln.opts['data-role'], 'strike');
  assert.equal(ln.opts.strike, true);
  assert.equal(ln.dimExempt, true);
});

test('Ink.video 6-layer z-order: SVG reject strike paints strictly after knockout & digits; HTML KaTeX rejected math renders .ink-math-strike; {key.path} preserves LaTeX', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true, withKatex: true });
  const ep = {
    id: 'z-order-ep',
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Sample mean {sample.mean} beats trap {trap.val}.',
        subCues: [
          { at: 'start', reveal: ['koCard', 'trapMath', 'meanLabel'], rejected: [{ id: 'koCard', tag: '90%, not 95%' }, 'trapMath'] },
        ],
        holds: { leadSec: 0.4, postSec: 2.0 },
      }],
    }],
  };

  const events = [];
  const assets = {
    parts: {
      koCard: {
        box: { x: 420, y: 300, w: 260, h: 120 },
        layers: {
          base(S) { events.push('base'); S.plotBox(400, 280, 300, 160); },
          glow(S) { events.push('glow'); S.focusGlow({ x: 420, y: 300, w: 260, h: 120 }, { tok: 'c2', live: 1 }); },
          content(S, pState) {
            events.push('content');
            S.rect(420, 300, 260, 120, { c: 'ink', fc: 'paper', fill: 'solid', w: 2, isKnockout: true, a: pState.effA });
            S.label(550, 360, '1.771', { size: 48, c: 'ink', a: pState.effA });
          },
          veil() { events.push('veil'); },
          over() { events.push('over'); },
          reject() { events.push('reject'); },
        },
      },
      trapMath: {
        box: { x: 820, y: 300, w: 220, h: 120 },
        math: { tex: '\\dfrac{\\bar{x}-\\mu}{s/\\sqrt{n}}', size: 64 },
      },
      meanLabel: {
        box: { x: 1120, y: 300, w: 320, h: 80 },
        label: { text: 'mean = {sample.mean}', size: 44 },
      },
    },
  };

  Ink.video.register(ep, assets, null, { numbers: { sample: { mean: 63.3 }, trap: { val: 1.771 } } });
  const ctrl = Ink.mount(dom.root, { scene: 'z-order-ep', look: 'plate', pal: 'rose', t: 0.6 });
  events.length = 0;
  ctrl.seek(0.6);

  assert.deepEqual(events, ['base', 'glow', 'content', 'veil', 'over', 'reject'], '6 layers execute strictly in order');

  const contentViewport = dom.root.children[0].children[2];
  assert.equal(contentViewport.style.clipPath, 'inset(56px 56px 56px 56px round 6px)', 'clipToPlate engaged on video scene');

  const overPane = contentViewport.children[1];
  const fgHtml = overPane.children[0].querySelector('.ink-fg').innerHTML;
  const koIdx = fgHtml.indexOf('data-riso="knockout"');
  const txtIdx = fgHtml.indexOf('>1.771<');
  const roseC2 = Ink.palette('rose').c2;
  const strikeIdx = fgHtml.lastIndexOf(`stroke="${roseC2}"`);
  assert.ok(koIdx > 0 && txtIdx > koIdx && strikeIdx > txtIdx, 'SVG c2 rejection strike paints strictly AFTER knockout rect and digits');
  assert.ok(fgHtml.includes('mean = 63.3'), 'numbers interpolation substituted {sample.mean}');
  assert.ok(fgHtml.includes('90%, not 95%'), 'rejectTag rendered');

  const mathLayer = overPane.children[1];
  const trapNode = mathLayer.children.find((n) => n.dataset.latex.includes('\\bar{x}-\\mu'));
  assert.ok(trapNode, 'LaTeX command braces preserved during interpolation');
  assert.ok(trapNode.classList.contains('ink-math-rejected'), 'rejected math item flagged');
  const mathStrike = trapNode.querySelector('svg.ink-math-strike');
  assert.ok(mathStrike && mathStrike.getAttribute('data-role') === 'strike');

  assert.ok(Array.isArray(globalThis.window?.__ink?.holds || dom.window.__ink.holds), 'window.__ink.holds exposed');
  assert.ok(Array.isArray(dom.window.__ink.keyframes), 'window.__ink.keyframes exposed');
  ctrl.destroy();
});

test('Solo hero, sequential transitions (retire, replace with 0.3s paper breath, solo preserving landmarks, dockChip <= 12%)', () => {
  const { Ink } = loadVideoEnv();
  const ep = {
    id: 'seq-trans',
    scenes: [{
      id: 's01',
      layout: 'solo',
      beats: [
        {
          id: 'b1',
          narration: 'Start with a single hero figure.',
          solo: ['heroA'],
          landmarks: ['axisLM'],
          subCues: [
            { at: 'start', reveal: ['axisLM'] },
            { at: 1.0, replace: { out: ['heroA'], in: ['heroB'], breathSec: 0.3 } },
          ],
          holds: { leadSec: 0.2, postSec: 2.0 },
        },
        {
          id: 'b2',
          narration: 'Now dock B and bring C solo.',
          subCues: [
            { at: 'start', dockChip: [{ id: 'heroB', corner: 'tr', label: 'Ref', value: '63.3' }] },
            { at: 1.0, solo: ['heroC'] },
          ],
          holds: { leadSec: 0.2, postSec: 2.0 },
        },
      ],
    }],
  };

  const assets = {
    parts: {
      axisLM: { box: { x: 100, y: 900, w: 1600, h: 40 }, landmark: true, draw() {} },
      heroA: { box: { x: 140, y: 200, w: 600, h: 500 }, draw(S, p) { S.rect(140, 200, 600, 500, { a: p.effA }); } },
      heroB: { box: { x: 400, y: 200, w: 900, h: 500 }, draw(S, p) { S.rect(400, 200, 900, 500, { a: p.effA }); } },
      heroC: { box: { x: 200, y: 160, w: 1500, h: 700 }, draw(S, p) { S.rect(200, 160, 1500, 700, { a: p.effA }); } },
    },
  };

  const reg = Ink.video.register(ep, assets, null);
  const tl = reg.timeline;
  const resolved = { anchors: Object.fromEntries(Object.entries(assets.parts).map(([k, v]) => [k, v.box])), parts: assets.parts, order: ['axisLM', 'heroA', 'heroB', 'heroC'] };

  // At t=0.1: solo heroA visible at full alpha
  let fr = Ink.video.evaluateFrame(tl, 0.1, resolved, false, {});
  assert.equal(fr.partStates.heroA.visible, true);
  assert.equal(fr.partStates.heroA.a, 1);
  assert.equal(fr.partStates.heroB.visible, false);

  // At t=1.3: mid-retire of heroA (started at 1.0, dur 0.6) -> fading & drifting left (-x toward nearest edge 56)
  fr = Ink.video.evaluateFrame(tl, 1.3, resolved, false, {});
  assert.equal(fr.partStates.heroA.visible, true);
  assert.ok(fr.partStates.heroA.a > 0.2 && fr.partStates.heroA.a < 0.8);
  assert.ok(fr.partStates.heroA.dx < -10, `expected leftward drift toward nearest plate edge, got dx=${fr.partStates.heroA.dx}`);
  assert.equal(fr.partStates.heroB.visible, false);

  // At t=1.75: inside 0.3s paper breath [1.6, 1.9] -> heroA strictly retired (a=0, visible=false), heroB not yet visible!
  fr = Ink.video.evaluateFrame(tl, 1.75, resolved, false, {});
  assert.equal(fr.partStates.heroA.visible, false);
  assert.equal(fr.partStates.heroA.a, 0);
  assert.equal(fr.partStates.heroA.retired, true);
  assert.equal(fr.partStates.heroB.visible, false);
  assert.equal(fr.partStates.heroB.a, 0);

  // At t=2.35: heroB entering [1.9, 2.8]
  fr = Ink.video.evaluateFrame(tl, 2.35, resolved, false, {});
  assert.equal(fr.partStates.heroA.visible, false);
  assert.equal(fr.partStates.heroB.visible, true);
  assert.ok(fr.partStates.heroB.a > 0.1 && fr.partStates.heroB.a < 0.9);

  // At b2 start + 0.5: heroB docked as corner chip <= 12% of safe area
  const b2Start = tl.beats[1].start;
  fr = Ink.video.evaluateFrame(tl, b2Start + 0.2, resolved, false, {});
  assert.equal(fr.partStates.heroB.docked, true);
  const db = fr.partStates.heroB.dockBox;
  assert.ok(db && (db.w * db.h) / (1784 * 944) <= 0.12, 'dockChip area must be <= 12% of safe area');

  // At b2 start + 1.0: solo('heroC') preserves landmark axisLM AND docked heroB!
  fr = Ink.video.evaluateFrame(tl, b2Start + 2.0, resolved, false, {});
  assert.equal(fr.partStates.heroC.visible, true);
  assert.equal(fr.partStates.axisLM.visible, true, 'landmark preserved across solo');
  assert.equal(fr.partStates.heroB.docked, true, 'docked chip preserved across solo');

  // Verify retired heroA is never passed to draw()
  const rec = makeCallRecorder();
  reg.scene.draw(rec.S, 1.75);
  assert.equal(rec.calls.filter((c) => c.m === 'rect').length, 0, 'retired and breath parts make zero draw calls');
});

test('Clause-synced attention (cuesData + 124 WPM draft fallback), release, unknown, chosen, ponder, macro brackets without cut text, holds & keyframes', () => {
  const { Ink } = loadVideoEnv();
  const ep = {
    id: 'sync-ep',
    scenes: [{
      id: 's01',
      beats: [
        {
          id: 'b1',
          narration: 'First look at sample dots [pause 0.7] and population mu [pause 0.6] then gather.',
          subCues: [
            { at: 'clause:0', reveal: ['dots', 'pop', 'ans'], focus: ['dots'] },
            { at: 'clause:1', unknown: ['pop'], focus: ['pop'] },
            { at: 'pause:1', release: true },
          ],
          holds: { leadSec: 0.6, postSec: 2.0 },
        },
        {
          id: 'b2',
          narration: 'Zoom tightly onto the tail and find the answer.',
          camera: { target: 'dots', preset: 'macro', brackets: true },
          subCues: [
            { at: 'clause:0', chosen: ['ans'] },
          ],
          think: { prompt: 'Which tail grows?' },
          holds: { leadSec: 0.6, postSec: 5.5 },
        },
      ],
    }],
  };

  // Explicit cuesData for b1; b2 absent to also verify mixed/draft fallback
  const cuesData = {
    beats: {
      'b1': {
        beatId: 'b1',
        leadSec: 0.6,
        holdSec: 2.0,
        durSec: 6.6,
        clauses: [
          { index: 0, text: 'First look at sample dots', beatStartSec: 0.0, beatEndSec: 1.4 },
          { index: 1, text: 'and population mu', beatStartSec: 2.1, beatEndSec: 3.1 },
          { index: 2, text: 'then gather.', beatStartSec: 3.7, beatEndSec: 4.3 },
        ],
        pauses: [
          { index: 0, sec: 0.7, beatStartSec: 1.4, beatEndSec: 2.1 },
          { index: 1, sec: 0.6, beatStartSec: 3.1, beatEndSec: 3.7 },
        ],
      },
    },
  };

  const assets = {
    parts: {
      dots: { box: { x: 200, y: 200, w: 400, h: 300 }, draw(S, p) { S.rect(200, 200, 400, 300, { a: p.effA }); } },
      pop: { box: { x: 700, y: 200, w: 400, h: 300 }, draw(S, p) { S.rect(700, 200, 400, 300, { a: p.effA }); } },
      ans: { box: { x: 1200, y: 200, w: 300, h: 200 }, draw(S, p) { S.rect(1200, 200, 300, 200, { a: p.effA }); } },
    },
  };

  const reg = Ink.video.register(ep, assets, cuesData);
  const tl = reg.timeline;
  const resolved = { anchors: { dots: assets.parts.dots.box, pop: assets.parts.pop.box, ans: assets.parts.ans.box }, parts: assets.parts, order: ['dots', 'pop', 'ans'] };

  // clause:0 start = 0.6, attention lead = 0.12 -> starts at 0.48!
  let fr = Ink.video.evaluateFrame(tl, 0.50, resolved, false, {});
  assert.ok(fr.partStates.dots.live > 0, '0.12s attention lead activates before clause:0');

  // After dim ramp (0.48 + 0.65 = 1.13): ans dimmed to 0.38 (rose) / 0.42 (night)
  fr = Ink.video.evaluateFrame(tl, 1.20, resolved, false, {});
  assert.ok(Math.abs(fr.partStates.ans.a - 0.38) < 0.02);
  let frNight = Ink.video.evaluateFrame(tl, 1.20, resolved, true, {});
  assert.ok(Math.abs(frNight.partStates.ans.a - 0.42) < 0.02);

  // At clause:1 (2.7 - 0.12 = 2.58): pop becomes unknown
  fr = Ink.video.evaluateFrame(tl, 2.8, resolved, false, {});
  assert.equal(fr.partStates.pop.unknown, true);

  // At pause:1 (3.7): release brings parts smoothly back to 1.0 over 0.8s io
  fr = Ink.video.evaluateFrame(tl, 4.6, resolved, false, {});
  assert.ok(Math.abs(fr.partStates.ans.a - 1.0) < 1e-4, 'release restores settled parts to 1.0');

  // b2 (draft 124 WPM fallback) + macro brackets + ponder think stop + A->B->A pull back at end
  const b2 = tl.beats[1];
  assert.ok(b2.clauses.length === 1 && b2.dur > 6.0);
  const recMacro = makeCallRecorder();
  reg.scene.draw(recMacro.S, b2.voiceEnd + 0.4);
  assert.ok(recMacro.calls.some((c) => c.m === 'path' && c.opts.c === 'c3'), 'macro brackets emitted');
  assert.equal(recMacro.calls.some((c) => c.m === 'label' && /cut\s+\d+\s*\//i.test(String(c.str))), false, 'no cut n/N text in video');
  const frThink = Ink.video.evaluateFrame(tl, b2.voiceEnd + 0.4, resolved, false, {});
  assert.equal(frThink.think.active, true);
  assert.equal(frThink.think.op.dim, 0.30);

  // End of b2 pulls back wide (A -> B -> A parity)
  const frEnd = Ink.video.evaluateFrame(tl, tl.dur, resolved, false, {});
  assert.ok(Math.abs(frEnd.cam.scale - 1) < 1e-4 && frEnd.cam.active === false, 'closing frame returns wide');

  // Holds & keyframes validation
  assert.ok(reg.holds.some((h) => h.kind === 'pause' && Math.abs((h.end - h.start) - 0.7) < 0.01));
  assert.ok(reg.holds.some((h) => h.kind === 'predict'));
  assert.ok(reg.keyframes.some((k) => k.kind === 'beat-start'));
  assert.ok(reg.keyframes.some((k) => k.kind === 'clause-mid'));
  assert.ok(reg.keyframes.some((k) => k.kind === 'camera-peak'));
  assert.ok(reg.keyframes.some((k) => k.kind === 'beat-end'));

  // Pure draft mode (cuesData = null)
  const draftReg = Ink.video.register(ep, assets, null);
  assert.equal(draftReg.timeline.isDraft, true);
  assert.ok(draftReg.holds.filter((h) => h.kind === 'pause').length === 2);
});

test('Ink.video.createClassAdapter: live knob recompute, setMove, setActiveClause sync, getActiveAnchorBox, and destroy', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true });
  const episode = {
    id: 't-class-ep',
    scenes: [{
      id: 's01',
      beats: [
        {
          id: 's01.a',
          narration: 'Sample mean is {xbar}. [pause 0.5] Standard error is {se}.',
          shows: [{ claim: 'mean', target: 'meanBox', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', reveal: ['meanBox', 'seBox'], focus: ['meanBox'] },
            { at: 'clause:1', focus: ['seBox'] },
          ],
          holds: { leadSec: 0.4, postSec: 2.0 },
        },
        {
          id: 's01.b',
          narration: 'Zoom on SE box.',
          subCues: [{ at: 'start', reveal: ['seBox'], focus: ['seBox'] }],
          holds: { leadSec: 0.4, postSec: 2.0 },
        },
      ],
    }],
    class: {
      knobs: [
        { id: 'n', value: 14, min: 2, max: 50, step: 1 },
        { id: 's', value: 9.5, min: 1, max: 20, step: 0.5 },
      ],
      moves: [
        { id: 'move-1', fig: 1, beatId: 's01.a', cueAt: 'clause:0' },
        { id: 'move-2', fig: 2, beatId: 's01.b', cueAt: 'end' },
      ],
    },
  };

  const toyModule = {
    compute(k) {
      const se = Number((k.s / Math.sqrt(k.n)).toFixed(3));
      return { xbar: 63.3, se };
    },
  };

  const cues = {
    beats: {
      's01.a': {
        beatId: 's01.a',
        leadSec: 0.4,
        holdSec: 2.0,
        durSec: 4.5,
        clauses: [
          { index: 0, text: 'Sample mean is 63.3.', beatStartSec: 0.0, beatEndSec: 1.0 },
          { index: 1, text: 'Standard error is 2.539.', beatStartSec: 1.5, beatEndSec: 2.6 },
        ],
        pauses: [{ index: 0, sec: 0.5, beatStartSec: 1.0, beatEndSec: 1.5 }],
      },
      's01.b': {
        beatId: 's01.b',
        leadSec: 0.4,
        holdSec: 2.0,
        durSec: 3.4,
        clauses: [{ index: 0, text: 'Zoom on SE box.', beatStartSec: 0.0, beatEndSec: 1.0 }],
        pauses: [],
      },
    },
  };

  const assets = (ctx) => ({
    parts: {
      meanBox: {
        box: { x: 180, y: 240, w: 340, h: 180 },
        draw(S, p) { S.label(350, 330, `mean ${ctx.numbers.xbar}`, { size: 42, a: p.effA, preserveCase: true }); },
      },
      seBox: {
        box: { x: 960, y: 240, w: 380, h: 180 },
        draw(S, p) { S.label(1150, 330, `SE ${ctx.numbers.se}`, { size: 42, a: p.effA, preserveCase: true }); },
      },
    },
  });

  const adapter = Ink.video.createClassAdapter(episode, assets, cues, toyModule);
  const ctrl = adapter.mount(dom.root);
  assert.ok(ctrl);
  assert.equal(adapter.getNumbers().se, 2.539);
  assert.deepEqual({ ...adapter.getActiveAnchorBox() }, { x: 180, y: 240, w: 340, h: 180 });

  // Switch active clause to clause 1 (SE) -> active anchor shifts to seBox!
  adapter.setActiveClause(1);
  assert.deepEqual({ ...adapter.getActiveAnchorBox() }, { x: 960, y: 240, w: 380, h: 180 });

  // Move sliders -> toyModule.compute recomputes live and updates rendered SVG
  const nextNums = adapter.setKnobs({ n: 25, s: 10 });
  assert.equal(nextNums.se, 2);
  const fgHtml = dom.root.children[0].children[2].children[1].children[0].querySelector('.ink-fg').innerHTML;
  assert.ok(fgHtml.includes('>SE 2<'), `expected updated SE 2 in SVG, got ${fgHtml}`);

  // setMove(1) advances to move-2
  const m2 = adapter.setMove(1);
  assert.equal(m2.moveIndex, 1);
  assert.deepEqual({ ...m2.anchorBox }, { x: 960, y: 240, w: 380, h: 180 });

  // InkClassShell bridge compatibility: mount(el, ST with pal object), setPalette('night'), resize(), setActiveClause(idx, match, st)
  assert.equal(adapter.setPalette('night'), 'night');
  adapter.resize();
  const c0 = adapter.setActiveClause(0, null, { beatId: 's01.a', fig: 1 });
  assert.deepEqual({ ...c0.anchorBox }, { x: 180, y: 240, w: 340, h: 180 });
  const shellMountCtrl = adapter.mount(dom.root, { step: 1, u: 1, still: false, pal: Ink.palette('night'), dark: true, knobs: { n: 16, s: 8 } });
  assert.ok(shellMountCtrl);
  assert.equal(adapter.getNumbers().se, 2);

  adapter.destroy();
});

test('video-stage.html loads required stylesheets and scripts in exact dependency order and exposes __inkVideo hooks', () => {
  const html = read('video-stage.html');
  for (const css of ['engine/vendor/fonts.css', 'engine/vendor/katex/katex.min.css', 'engine/type.css']) {
    assert.ok(html.includes(`href="${css}"`), `missing stylesheet ${css}`);
  }
  const scripts = [
    'engine/vendor/katex/katex.min.js',
    'engine/tokens.js',
    'engine/riso.js',
    'engine/ink.js',
    'engine/looks.js',
    'engine/micro.js',
    'engine/fx.js',
    'engine/cue.js',
    'engine/video-stage.js',
  ];
  let prevIdx = -1;
  for (const s of scripts) {
    const idx = html.indexOf(`src="${s}"`);
    assert.ok(idx > prevIdx, `script ${s} missing or out of order`);
    prevIdx = idx;
  }
  assert.ok(html.includes('window.__inkVideo') && html.includes('clipToPlate: true'));
});

test('Explicit Beat / Clause / Part Time Contract: ctx.*, pState.*, sub/subSpeech easings, enteredAt/nextRetireAt, re-entry reset, span<=1e-4 fallback', () => {
  const { Ink } = loadVideoEnv();
  const ep = {
    id: 'time-contract-ep',
    scenes: [{
      id: 's01',
      initialParts: ['bg'],
      beats: [
        {
          id: 'b1',
          narration: 'Alpha clause one [pause 0.5] Beta clause two.',
          subCues: [
            { at: 'start', reveal: ['hero'] },
            { at: 0.4, reveal: ['tinySpan'] },
            { at: 2.0, replace: { out: ['hero'], in: ['heroB'], breathSec: 0.2 } },
            { at: 2.5, reveal: ['hero'] }, // re-enter hero later
          ],
          holds: { leadSec: 0.4, postSec: 1.5 },
        },
      ],
    }],
  };
  const cuesData = {
    beats: {
      b1: {
        beatId: 'b1',
        leadSec: 0.4,
        holdSec: 1.5,
        durSec: 4.5,
        clauses: [
          { index: 0, text: 'Alpha clause one', beatStartSec: 0.0, beatEndSec: 1.0 },
          { index: 1, text: 'Beta clause two.', beatStartSec: 1.5, beatEndSec: 2.6 },
        ],
        pauses: [{ index: 0, sec: 0.5, beatStartSec: 1.0, beatEndSec: 1.5 }],
      },
    },
  };
  // b1: start=0, end=4.5, voiceStart=0.4, voiceEnd=3.0.
  // clause 0: [0.4, 1.4], pause 0: [1.4, 1.9], clause 1: [1.9, 3.0], post hold: [3.0, 4.5].

  const seenCtx = [];
  const seenLayerCtx = [];
  const assets = {
    parts: {
      bg: { box: { x: 100, y: 100, w: 1720, h: 880 }, initiallyVisible: true, draw() {} },
      hero: {
        box: { x: 200, y: 200, w: 400, h: 300 },
        layers: {
          base(_S, pState, ctx) { seenLayerCtx.push({ pState, ctx }); },
          content(_S, pState, ctx) {
            seenCtx.push({
              t: ctx.t, beatT: ctx.beatT, beatDur: ctx.beatDur, beatP: ctx.beatP, speechP: ctx.speechP,
              clauseIdx: ctx.clauseIdx, clauseP: ctx.clauseP, clause: ctx.clause,
              clauseT: ctx.clauseT, clauseDur: ctx.clauseDur,
              hasSub: typeof ctx.sub === 'function', hasSubSpeech: typeof ctx.subSpeech === 'function',
              hasMotion: ctx.motion === Ink.motion,
              subHalfLin: ctx.sub(0, 1, 'lin'),
              subSpeechMidOut: ctx.subSpeech(0, 1, 'out'),
              pState: { ...pState },
            });
          },
        },
      },
      heroB: {
        box: { x: 700, y: 200, w: 400, h: 300 },
        draw() {},
      },
      tinySpan: {
        box: { x: 1200, y: 200, w: 200, h: 200 },
        draw() {},
      },
    },
  };

  // Override tinySpan window by placing it in a subCue at voiceEnd so span <= 1e-4 fallback to beatP is tested
  ep.scenes[0].beats[0].subCues[1] = { at: 'voiceEnd', reveal: ['tinySpan'] };

  const reg = Ink.video.register(ep, assets, cuesData);
  const tl = reg.timeline;
  const resolved = {
    anchors: Object.fromEntries(Object.entries(assets.parts).map(([k, v]) => [k, v.box])),
    parts: assets.parts,
    order: ['bg', 'hero', 'heroB', 'tinySpan'],
  };

  // 1. Before first clause (t = 0.2 in leadSec [0, 0.4]): clauseIdx = -1, clause = null, clauseP = 0
  let fr = Ink.video.evaluateFrame(tl, 0.2, resolved, false, {});
  assert.equal(fr.clauseIdx, -1);
  assert.equal(fr.clause, null);
  assert.equal(fr.clauseP, 0);
  assert.equal(fr.speechP, 0);
  assert.ok(Math.abs(fr.beatT - 0.2) < 1e-6);
  assert.ok(Math.abs(fr.beatDur - 4.5) < 1e-6);
  assert.ok(Math.abs(fr.beatP - (0.2 / 4.5)) < 1e-6);
  assert.equal(fr.partStates.bg.enteredAt, 0);
  assert.equal(fr.partStates.hero.enteredAt, 0);
  assert.equal(fr.partStates.hero.nextRetireAt, 2.0);
  assert.ok(Math.abs(fr.partStates.hero.prog - 0.1) < 1e-6);

  // 2. Inside clause 0 (t = 0.9: halfway through [0.4, 1.4])
  fr = Ink.video.evaluateFrame(tl, 0.9, resolved, false, {});
  assert.equal(fr.clauseIdx, 0);
  assert.equal(fr.clause.text, 'Alpha clause one');
  assert.ok(Math.abs(fr.clauseT - 0.5) < 1e-6);
  assert.ok(Math.abs(fr.clauseDur - 1.0) < 1e-6);
  assert.ok(Math.abs(fr.clauseP - 0.5) < 1e-6);
  for (const e of ['lin', 'io', 'out', 'in', 'back', 'spring']) {
    const sv = fr.sub(0, 1, e);
    const ssv = fr.subSpeech(0, 1, e);
    assert.ok(Number.isFinite(sv) && Number.isFinite(ssv), `sub/subSpeech finite for ease=${e}`);
  }
  assert.ok(Math.abs(fr.sub(0, 0.5, 'lin') - (fr.beatP / 0.5)) < 1e-6);

  // 3. Inside mid-beat pause [1.4, 1.9]: holds clause 0 with clauseP = 1
  fr = Ink.video.evaluateFrame(tl, 1.65, resolved, false, {});
  assert.equal(fr.clauseIdx, 0);
  assert.equal(fr.clauseP, 1);

  // 4. Past last clause (t = 3.6 in post hold [3.0, 4.5]): clamped to last clause (idx 1) with clauseP = 1, speechP = 1
  fr = Ink.video.evaluateFrame(tl, 3.6, resolved, false, {});
  assert.equal(fr.clauseIdx, 1);
  assert.equal(fr.clause.text, 'Beta clause two.');
  assert.equal(fr.clauseP, 1);
  assert.equal(fr.speechP, 1);

  // 5. Re-entry resets enteredAt to 2.5 and nextRetireAt to null; tinySpan entered at voiceEnd (3.0) has span=0 -> falls back to beatP
  assert.equal(fr.partStates.hero.enteredAt, 2.5);
  assert.equal(fr.partStates.hero.nextRetireAt, null);
  assert.ok(Math.abs(fr.partStates.hero.age - 1.1) < 1e-6);
  assert.ok(Math.abs(fr.partStates.tinySpan.prog - fr.beatP) < 1e-6);

  // 6. Verify ctx and pState fields inside renderFrame (layers.base + layers.content)
  const rec = makeCallRecorder();
  reg.scene.draw(rec.S, 2.75);
  assert.equal(seenCtx.length, 1);
  assert.equal(seenLayerCtx.length, 1);
  const c0 = seenCtx[0];
  assert.equal(c0.hasMotion, true);
  assert.equal(c0.hasSub, true);
  assert.equal(c0.hasSubSpeech, true);
  assert.equal(c0.clauseIdx, 1);
  assert.ok(c0.clauseP > 0.7 && c0.clauseP < 0.85);
  assert.equal(c0.pState.t, 2.75);
  assert.ok(Math.abs(c0.pState.age - 0.25) < 1e-6);
  assert.ok(Math.abs(c0.pState.prog - 0.5) < 1e-6);
  assert.equal(c0.pState.beatT, c0.beatT);
  assert.equal(c0.pState.beatDur, c0.beatDur);
  assert.equal(c0.pState.beatP, c0.beatP);
  assert.equal(c0.pState.speechP, c0.speechP);
  assert.equal(c0.pState.clauseIdx, c0.clauseIdx);
  assert.equal(c0.pState.clauseP, c0.clauseP);
  assert.equal(seenLayerCtx[0].ctx.motion, Ink.motion);

  // 7. No-clauses beat handles clauseIdx=-1, clause=null gracefully
  const noClauseEp = {
    id: 'no-clause-ep',
    scenes: [{ id: 's01', beats: [{ id: 'b0', narration: '', durSec: 2.0, subCues: [{ at: 'start', reveal: ['bg'] }] }] }],
  };
  const ncReg = Ink.video.register(noClauseEp, { parts: { bg: { box: { x: 100, y: 100, w: 200, h: 200 }, draw() {} } } }, null);
  const ncFr = Ink.video.evaluateFrame(ncReg.timeline, 1.0, { anchors: { bg: { x: 100, y: 100, w: 200, h: 200 } }, parts: { bg: {} }, order: ['bg'] }, false, {});
  assert.equal(ncFr.clauseIdx, -1);
  assert.equal(ncFr.clause, null);
  assert.equal(ncFr.clauseP, 0);
});
