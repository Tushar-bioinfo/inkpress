import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { checkFocusPaletteOnlyLive, checkMotionLiveness, checkNoContainerGlow, checkRestingContrast, checkRoseHueKept, checkRoseNoFlip, evaluate, runLint } from '../tools/lint.mjs';
import { buildVideoStageHtml } from '../cli/video.mjs';
import { PAUSE_BREATH_SEC, PAUSE_DEFAULT_SEC, parsePauseSegments as cliParsePauseSegments } from '../cli/audio-text.mjs';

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
    querySelectorAll(sel) {
      if (sel === 'text[data-ink-text="1"]') {
        const out = [];
        const re = /<text\b([^>]*\bdata-ink-text="1"[^>]*)>([\s\S]*?)<\/text>/g;
        let m;
        while ((m = re.exec(this._innerHTML))) {
          const attrsStr = m[1];
          const inner = m[2].replace(/<[^>]+>/g, '');
          const readAttr = (k) => {
            const am = new RegExp(`\\b${k}="([^"]*)"`).exec(attrsStr);
            return am ? am[1] : null;
          };
          out.push({
            textContent: inner,
            dataset: { kind: readAttr('data-kind') || '', size: readAttr('data-size') || '' },
            style: {},
            getAttribute: readAttr,
            getBoundingClientRect: () => ({ left: 200, top: 200, width: 120, height: 32 }),
            closest: () => null,
          });
        }
        return out;
      }
      return [];
    }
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

test('Ink.stage preserved & Ink.cue unified focus dim constants (0.20 rose / 0.42 night over 2.1 s smoothstep, spotlight 0.45, ponder 0.30)', () => {
  const { Ink } = loadVideoEnv();
  assert.equal(typeof Ink.stage?.compile, 'function', 'Ink.stage.compile must remain intact');

  // Unified focus dim applies across all modes (no legacyRose 0.22 / legacyNight 0.20 split)
  assert.ok(Math.abs(Ink.cue.verbs().focus.dur - 2.1) < 1e-6);
  assert.equal(Ink.cue.verbs().focus.ease, 'smoothstep');
  assert.equal(Ink.cue.FOCUS_DIM.rose, 0.20);
  assert.equal(Ink.cue.FOCUS_DIM.night, 0.42);
  assert.equal(Ink.cue.FOCUS_DIM.spotlight, 0.45);
  assert.equal(Ink.cue.FOCUS_DIM.ponder, 0.30);
  assert.equal(Ink.cue.FOCUS_DIM.legacyRose, undefined);
  assert.equal(Ink.cue.FOCUS_DIM.legacyNight, undefined);

  const defaultPlan = Ink.cue.compile([['focus', 'a', { at: 0, until: 6 }]]);
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 1.05, 'b', { dark: false }).a - 0.60) < 1e-6, 'mid-ramp smoothstep at 1.05s on Rose');
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 1.05, 'b', { dark: true }).a - 0.71) < 1e-6, 'mid-ramp smoothstep at 1.05s on Night');
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 2.5, 'b', { dark: false }).a - 0.20) < 1e-6);
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 2.5, 'b', { dark: true }).a - 0.42) < 1e-6);

  const overridePlan = Ink.cue.compile([['focus', 'a', { at: 0, dim: 0.30, until: 6 }]], { mode: 'video' });
  assert.ok(Math.abs(Ink.cue.state(overridePlan, 2.5, 'b', { dark: false }).a - 0.30) < 1e-6);

  const v5Plan = Ink.cue.compile([['focus', 'a', { at: 0, until: 6 }]], { mode: 'video' });
  assert.ok(Math.abs(Ink.cue.state(v5Plan, 2.5, 'b', { dark: false }).a - 0.20) < 1e-6);
  assert.ok(Math.abs(Ink.cue.state(v5Plan, 2.5, 'b', { dark: true }).a - 0.42) < 1e-6);

  const rankPlan = Ink.cue.compile([
    ['spotlight', 'alpha', { at: 0, until: 1.2 }],
    ['spotlight', 'beta', { at: 2.2, until: 4.0 }],
  ], { mode: 'video' });
  assert.equal(Ink.cue.state(rankPlan, 0.8, 'alpha', { dark: false })._focusRank, 0);
  assert.equal(Ink.cue.state(rankPlan, 3.0, 'beta', { dark: false })._focusRank, 1);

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

  // Dim ramps: both Rose (0.20) and Night (0.42) smoothstep over 2.1 s
  fr = Ink.video.evaluateFrame(tl, 1.20, resolved, false, {});
  assert.ok(fr.partStates.ans.a > 0.70 && fr.partStates.ans.a < 0.85, `rose mid-smoothstep at t=1.20 (~0.78), got ${fr.partStates.ans.a}`);
  const frRoseEnd = Ink.video.evaluateFrame(tl, 2.65, resolved, false, {});
  assert.ok(Math.abs(frRoseEnd.partStates.ans.a - 0.20) < 0.02, `rose finished smoothstep to 0.20 by t=2.65, got ${frRoseEnd.partStates.ans.a}`);
  const frNightMid = Ink.video.evaluateFrame(tl, 1.20, resolved, true, {});
  assert.ok(frNightMid.partStates.ans.a > 0.78 && frNightMid.partStates.ans.a < 0.90, `night mid-smoothstep at t=1.20 (~0.84), got ${frNightMid.partStates.ans.a}`);
  const frNight = Ink.video.evaluateFrame(tl, 2.65, resolved, true, {});
  assert.ok(Math.abs(frNight.partStates.ans.a - 0.42) < 0.02, `night finished smoothstep to 0.42 by t=2.65, got ${frNight.partStates.ans.a}`);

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

test('Sprint 4 W2: scoped part:sub, @tag, spotlight shorthand, \\focus{key}{expr}, ctx helpers, zoom return, and autoGlow suppression', () => {
  const { Ink } = loadVideoEnv({ withDom: true, withKatex: true });

  // 1. preprocessMathFocus & interpolateString key safety
  const pNum = Ink.preprocessMathFocus('\\frac{\\focus{num}{9}}{\\focus{den}{9 + 50}}', { num: 1 });
  assert.equal(pNum.tex, '\\frac{\\lv{9}}{{9 + 50}}');
  assert.equal(pNum.hasLv, true);
  assert.equal(pNum.maxWeight, 1);

  const pNestedOuter = Ink.preprocessMathFocus('\\focus{frac}{\\frac{\\focus{num}{9}}{59}}', { frac: 1 });
  assert.equal(pNestedOuter.tex, '\\lv{\\frac{{9}}{59}}');
  const pNestedInner = Ink.preprocessMathFocus('\\focus{frac}{\\frac{\\focus{num}{9}}{59}}', { num: 1 });
  assert.equal(pNestedInner.tex, '{\\frac{\\lv{9}}{59}}');
  const pCleared = Ink.preprocessMathFocus('\\focus{num,@tp}{9} + \\focus{den}{50}', {});
  assert.equal(pCleared.tex, '{9} + {50}');
  assert.equal(pCleared.hasLv, false);
  const pAtTag = Ink.preprocessMathFocus('P(\\focus{@tp}{+|sick})', { '@tp': 1 });
  assert.equal(pAtTag.tex, 'P(\\lv{+|sick})');
  const pEsc = Ink.preprocessMathFocus('a \\\\focus{b}{c} \\focusX{b}{c}', { b: 1 });
  assert.equal(pEsc.tex, 'a \\\\focus{b}{c} \\focusX{b}{c}');

  const interp = Ink.video.interpolateString('\\frac{\\focus{num}{{tp}}}{\\focus{den}{{total}}}', { num: 999, tp: 9, total: 59 });
  assert.equal(interp, '\\frac{\\focus{num}{9}}{\\focus{den}{59}}');

  // 2. Scoped focus + @tag + spotlight.zoom + release auto-return + Layer 2 autoGlow rules
  const ep = {
    id: 'bayes-sync-unit',
    fps: 30,
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'dots', 'badge', 'summary', 'bigBox'],
      beats: [{
        id: 'b0',
        narration: 'Look at the numerator nine true positives right now. [pause 0.5] Notice how false positives dim smoothly. [pause 0.5] Now step back to see the full rate.',
        subCues: [
          { at: 'clause:0', focus: ['eq:num', '@tp'] },
          { at: 'clause:1', spotlight: { targets: ['dots:fp', '@fp'], zoom: 'dots' } },
          { at: 'clause:2', release: true },
        ],
      }],
    }],
  };

  let seenEq = null;
  let seenDots = null;
  let seenWhole = null;
  const assets = {
    anchors: {
      eq: { x: 180, y: 200, w: 620, h: 200 },
      dots: { x: 960, y: 200, w: 720, h: 420 },
      badge: { x: 200, y: 700, w: 220, h: 100 },
      summary: { x: 520, y: 700, w: 300, h: 120 },
      bigBox: { x: 900, y: 650, w: 820, h: 460 },
    },
    parts: {
      eq: {
        box: { x: 180, y: 200, w: 620, h: 200 },
        draw(S, pState, ctx) {
          seenEq = {
            ctxLiveNum: ctx.live('num'),
            ctxLiveDen: ctx.live('den'),
            ctxIsNum: ctx.isFocused('num'),
            ctxDimFactorNum: ctx.dimFactor('num'),
            ctxDimFactorDen: ctx.dimFactor('den'),
            ctxDimDen: ctx.dim('den'),
            ctxAlphaDen: ctx.alpha('den', 0.8),
            ctxHasSub: ctx.hasSubFocus,
            pSpot: pState.spot('@tp'),
            pHasSub: pState.hasSubFocus,
          };
          S.math(490, 300, '\\frac{\\focus{num}{9}}{\\focus{den}{59}}', { size: 72 });
        },
      },
      dots: {
        box: { x: 960, y: 200, w: 720, h: 420 },
        draw(S, _p, ctx) {
          seenDots = { tp: ctx.spot('@tp'), fp: ctx.spot('@fp'), hasSub: ctx.hasSubFocus };
          S.dot(1100, 340, 12, { c: 'c1', ...ctx.spot('@tp') });
          S.dot(1400, 340, 12, { c: 'c2', ...ctx.spot('@fp') });
        },
      },
      badge: {
        box: { x: 200, y: 700, w: 220, h: 100 },
        draw(S) { S.rect(200, 700, 220, 100, { c: 'c1' }); },
      },
      summary: {
        box: { x: 520, y: 700, w: 300, h: 120 },
        draw(S) { S.label(670, 760, 'Rate', { size: 44 }); },
      },
      bigBox: {
        box: { x: 900, y: 650, w: 820, h: 460 },
        draw(S) { S.rect(900, 650, 820, 460, { c: 'c4' }); },
      },
    },
    order: ['eq', 'dots', 'badge', 'summary', 'bigBox'],
  };

  const reg = Ink.video.register(ep, assets, null);
  assert.equal(reg.timeline.beats[0].clauses.length, 3);
  const clause0 = reg.timeline.beats[0].clauses[0];
  const clause0MidT = Math.min(clause0.end - 0.05, clause0.start + 1.0);
  const rec0Mid = makeCallRecorder({ dark: true });
  reg.scene.draw(rec0Mid.S, clause0MidT);
  assert.ok(seenEq.ctxDimFactorDen > 0.60 && seenEq.ctxDimFactorDen < 0.78, `Night smoothstep mid-ramp at +1.0s (~0.68), got ${seenEq.ctxDimFactorDen}`);
  assert.equal(seenEq.ctxAlphaDen, 0.8, 'ctx.alpha returns un-dimmed baseA so flushToSvg dims only once');
  assert.equal(seenEq.ctxDimDen, 1, 'ctx.dim returns un-dimmed baseA so flushToSvg dims only once');

  const clause0T = clause0.end - 0.05;
  const rec0 = makeCallRecorder({ dark: true });
  reg.scene.draw(rec0.S, clause0T);
  const fr0 = reg.getLastFrame();

  assert.equal(seenEq.ctxIsNum, true);
  assert.equal(seenEq.ctxLiveNum, 1);
  assert.equal(seenEq.ctxLiveDen, 0);
  assert.equal(seenEq.ctxDimFactorNum, 1);
  assert.ok(Math.abs(seenEq.ctxDimFactorDen - 0.42) < 1e-3, `Night dimFactor settles to 0.42 by clause0 end, got ${seenEq.ctxDimFactorDen}`);
  assert.equal(seenEq.ctxAlphaDen, 0.8);
  assert.equal(seenEq.ctxHasSub, true);
  assert.equal(seenEq.pHasSub, true);
  assert.equal(seenDots.tp.live, 1);
  assert.equal(seenDots.fp.live, 0);
  assert.equal(seenDots.fp.dimExempt, false);
  // Clause 0: no autoGlow ring around sub-focused eq/dots!
  assert.equal(rec0.calls.filter((c) => c.m === 'focusGlow').length, 0, 'sub-focused parts must not emit container autoGlow');
  assert.ok(rec0.S._videoAttention && rec0.S._videoAttention.hasSubFocus === true);

  // Clause 1: spotlight.zoom focuses dots:fp / @fp and zooms into dots
  const clause1 = reg.timeline.beats[0].clauses[1];
  const clause1T = Math.min(clause1.end - 0.05, clause1.start + 1.4);
  const rec1 = makeCallRecorder({ dark: true });
  reg.scene.draw(rec1.S, clause1T);
  const fr1 = reg.getLastFrame();
  assert.ok(fr1.cam.scale > 1.05, 'spotlight.zoom should zoom into dots');
  assert.equal(seenDots.fp.live, 1);
  assert.ok(rec1.S._videoAttention && rec1.S._videoAttention.zoomActive === true);

  // Release at clause:2 returns camera A->B->A back to wide and restores full alphas
  const clause2 = reg.timeline.beats[0].clauses[2];
  const clause2EndT = Math.min(reg.dur - 0.2, clause2.start + 1.6);
  const recRel = makeCallRecorder({ dark: true });
  reg.scene.draw(recRel.S, clause2EndT);
  const frRel = reg.getLastFrame();
  assert.ok(Math.abs(frRel.cam.scale - 1) < 1e-3, 'release:true should return sub-cue zoom to wide');
  assert.equal(frRel.partStates.dots.hasSubFocus, false);

  // Whole-part focus compat + Night Layer 2 uses explicit glowD/glowPts ONLY (never pState.box containers)
  const epWhole = {
    id: 'whole-compat',
    scenes: [{
      id: 's0',
      initialParts: ['badge', 'bigBox'],
      beats: [
        { id: 'b0', narration: 'Highlight the badge.', durSec: 3.0, subCues: [{ at: 'start', focus: ['badge', 'bigBox'] }] },
        { id: 'b1', narration: 'Then shift to summary.', durSec: 3.0, subCues: [{ at: 'start', focus: ['summary'] }] },
      ],
    }],
  };
  const recW = makeCallRecorder({ dark: true });
  assets.parts.badge.draw = (S, _p, ctx) => {
    seenWhole = { liveTp: ctx.live('tp'), dimTp: ctx.dim('tp'), spotTp: ctx.spot('tp'), hasSub: ctx.hasSubFocus };
    S.rect(200, 700, 220, 100, { c: 'c1', ...ctx.spot('tp') });
  };
  const regW = Ink.video.register(epWhole, assets, null);
  regW.scene.draw(recW.S, 1.0);
  assert.equal(seenWhole.hasSub, false);
  assert.equal(seenWhole.liveTp, 1);
  assert.equal(seenWhole.dimTp, 1);
  assert.equal(seenWhole.spotTp.live, 1);
  assert.equal(seenWhole.spotTp._focusRank, 0);
  const glowsNoExplicit = recW.calls.filter((c) => c.m === 'focusGlow');
  assert.equal(glowsNoExplicit.length, 0, 'parts without explicit glowD/glowPts never fall back to pState.box stadium rings');

  // Adding explicit glowPts on badge emits stroke glow on Layer 2 while container parts without glowD/glowPts stay suppressed
  assets.parts.badge.glowPts = [[200, 750], [420, 750]];
  const recWExplicit = makeCallRecorder({ dark: true });
  regW.scene.draw(recWExplicit.S, 1.0);
  const glowsExplicit = recWExplicit.calls.filter((c) => c.m === 'focusGlow');
  assert.equal(glowsExplicit.length, 1, 'part with explicit glowPts emits stroke autoGlow; bigBox still emits none');

  // Random-access seek(t) deterministically preserves scene rank assignment (Cue 1 -> rank 0, Cue 2 -> rank 1 regardless of seek order)
  const frB1First = Ink.video.evaluateFrame(regW.timeline, 4.0, { anchors: assets.anchors, parts: assets.parts, order: ['badge', 'bigBox', 'summary'] }, false, null);
  const frB0After = Ink.video.evaluateFrame(regW.timeline, 1.0, { anchors: assets.anchors, parts: assets.parts, order: ['badge', 'bigBox', 'summary'] }, false, null);
  assert.equal(frB1First.partStates.summary.focusRank, 1, 'Cue 2 keeps rank 1 even when probed before Cue 1');
  assert.equal(frB0After.partStates.badge.focusRank, 0, 'Cue 1 keeps rank 0 when re-sought after Cue 2');

  // 3. Real Ink.mount DOM probe().attention check across Rose and Night
  const host = loadVideoEnv({ withDom: true, withKatex: true });
  const domStage = host.dom.document.createElement('div');
  const regMount = host.Ink.video.register(ep, assets, null);
  const ctrl = host.Ink.mount(domStage, { scene: regMount.scene, look: 'plate', pal: 'rose', clipToPlate: false });
  ctrl.seek(clause0T);
  const prActive = ctrl.probe();
  assert.ok(prActive.attention);
  assert.equal(prActive.attention.hasLvMath, true);
  assert.ok(prActive.attention.litCount >= 2);
  assert.ok(prActive.attention.dimCount >= 1);
  assert.equal(prActive.attention.clauseCount, 3);
  assert.equal(evaluate([{ t: clause0T, probe: prActive }], { comp: 'motion' }).checks.attentionChoreography, 0);
  ctrl.seek(clause2EndT);
  const prRel = ctrl.probe();
  assert.equal(prRel.attention.hasLvMath, false);
  assert.equal(prRel.attention.dimCount, 0);
  ctrl.destroy();
});

test('Sprint 4 W2: headless Chromium verifies \\focus math + ctx.spot twins + Rose/Night look parity & lint enforcement', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-w2-attn-'));
  try {
    const urls = {
      fontsCss: pathToFileURL(path.join(ROOT, 'engine/vendor/fonts.css')).toString(),
      katexCss: pathToFileURL(path.join(ROOT, 'engine/vendor/katex/katex.min.css')).toString(),
      typeCss: pathToFileURL(path.join(ROOT, 'engine/type.css')).toString(),
      katexJs: pathToFileURL(path.join(ROOT, 'engine/vendor/katex/katex.min.js')).toString(),
      tokensJs: pathToFileURL(path.join(ROOT, 'engine/tokens.js')).toString(),
      risoJs: pathToFileURL(path.join(ROOT, 'engine/riso.js')).toString(),
      inkJs: pathToFileURL(path.join(ROOT, 'engine/ink.js')).toString(),
      looksJs: pathToFileURL(path.join(ROOT, 'engine/looks.js')).toString(),
      microJs: pathToFileURL(path.join(ROOT, 'engine/micro.js')).toString(),
      fxJs: pathToFileURL(path.join(ROOT, 'engine/fx.js')).toString(),
      cueJs: pathToFileURL(path.join(ROOT, 'engine/cue.js')).toString(),
      vsJs: pathToFileURL(path.join(ROOT, 'engine/video-stage.js')).toString(),
    };

    const htmlPath = path.join(tmpDir, 'w2-attn.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${urls.fontsCss}">
<link rel="stylesheet" href="${urls.katexCss}">
<link rel="stylesheet" href="${urls.typeCss}">
<style>
  html, body { margin: 0; padding: 0; width: 1920px; height: 1080px; overflow: hidden; }
  #stage-root { width: 1920px; height: 1080px; position: relative; }
</style>
<script src="${urls.katexJs}"></script>
<script src="${urls.tokensJs}"></script>
<script src="${urls.risoJs}"></script>
<script src="${urls.inkJs}"></script>
<script src="${urls.looksJs}"></script>
<script src="${urls.microJs}"></script>
<script src="${urls.fxJs}"></script>
<script src="${urls.cueJs}"></script>
<script src="${urls.vsJs}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var P = new URLSearchParams(location.search);
  var PAL = P.get('pal') || 'rose';
  var MODE = P.get('mode') || 'choreo';

  var epChoreo = {
    id: 'w2-choreo',
    fps: 30,
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'cohort'],
      beats: [{
        id: 'b0',
        narration: 'Count the true positives right here. [pause 0.5] Compare against all false positives on the grid right now. [pause 0.5] Step back to read the full probability.',
        subCues: [
          { at: 'clause:0', focus: ['eq:tp', '@tp'] },
          { at: 'clause:1', spotlight: { targets: ['cohort:fp', '@fp'], zoom: 'cohort' } },
          { at: 'clause:2', release: true },
        ],
      }],
    }],
  };

  var epFlat = {
    id: 'w2-flat',
    fps: 30,
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'cohort'],
      beats: [{
        id: 'b0',
        narration: 'Look at the equation. [pause 0.5] Everything stays evenly lit across clauses.',
        subCues: [],
      }],
    }],
  };

  var assets = {
    anchors: {
      eq: { x: 160, y: 300, w: 660, h: 360 },
      cohort: { x: 960, y: 260, w: 720, h: 480 },
    },
    parts: {
      eq: {
        box: { x: 160, y: 300, w: 660, h: 360 },
        draw: function (S) {
          S.math(490, 480, 'P(\\\\text{sick} \\\\mid +) = \\\\frac{\\\\focus{@tp}{9}}{\\\\focus{den}{9 + 50}}', { size: 78 });
        },
      },
      cohort: {
        box: { x: 960, y: 260, w: 720, h: 480 },
        draw: function (S, _p, ctx) {
          S.plotBox(960, 260, 720, 480, { fill: false });
          for (var i = 0; i < 6; i++) {
            S.pip(1060 + i * 75, 410, 18, Object.assign({ c: 'c1', seed: 10 + i }, ctx.spot('@tp')));
          }
          for (var j = 0; j < 6; j++) {
            S.pip(1060 + j * 75, 560, 18, Object.assign({ c: 'c2', seed: 40 + j }, ctx.spot('@fp')));
          }
        },
      },
    },
    order: ['eq', 'cohort'],
  };

  var ep = MODE === 'flat' ? epFlat : epChoreo;
  var reg = Ink.video.register(ep, assets, null);
  Ink.mount(document.getElementById('stage-root'), {
    scene: reg.scene,
    look: 'plate',
    pal: PAL,
    ui: false,
    clipToPlate: true,
  });
})();
</script>
</body>
</html>`, 'utf8');

    await withBrowser(async (browser) => {
      for (const pal of ['rose', 'night']) {
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('pal', pal);
        u.searchParams.set('mode', 'choreo');
        const page = await browser.page(u.toString());
        try {
          await page.seek(2.0);
          const domState = await page.eval(`(() => {
            const mItem = document.querySelector('.ink-math-item.ink-has-lv');
            const lv = document.querySelectorAll('.ink-math-lv').length;
            const dimq = document.querySelectorAll('.ink-math-dimq').length;
            const g4Clones = document.querySelectorAll('.ink-glow-clone.ink-lvonly').length;
            const duoClones = document.querySelectorAll('.ink-duotone-clone.ink-lvonly').length;
            const shim = document.querySelectorAll('[data-ink-overlay="glow"]').length;
            return {
              hasLvClass: Boolean(mItem),
              lv, dimq, g4Clones, duoClones, shim,
              probe: Ink.probe(),
            };
          })()`);
          assert.deepEqual(page.errors, [], `${pal}: zero page/console errors`);
          assert.equal(domState.hasLvClass, true, `${pal}: KaTeX formula has .ink-has-lv`);
          assert.ok(domState.lv >= 1 && domState.dimq >= 1, `${pal}: both .ink-math-lv and .ink-math-dimq present`);
          if (pal === 'night') {
            assert.ok(domState.g4Clones >= 1 && domState.shim >= 1, 'night: G4 clones & shimmer rendered under \\focus match');
          } else {
            assert.ok(domState.duoClones >= 1, 'rose: duotone clones rendered under \\focus match');
          }

          // Clause 1 zoom peak into cohort (at t ~ 6.2s, past zoom ramp)
          await page.seek(6.2);
          const zoomProbe = await page.eval('Ink.probe()');
          assert.ok(zoomProbe.attention && zoomProbe.attention.zoomActive, `${pal}: clause 1 spotlight.zoom active`);

          const dur = await page.eval('window.__ink.dur');
          await page.seek(dur - 0.5);
          const relProbe = await page.eval('Ink.probe()');
          const relScale = relProbe.cam && relProbe.cam.scale != null ? relProbe.cam.scale : 1;
          assert.ok(Math.abs(relScale - 1) < 0.05, `${pal}: release returns camera wide (A->B->A), got ${relScale}`);

          const lintRep = await runLint(page, { comp: 'motion', sample: 'keyframes', enforceGraphicFill: false });
          assert.equal(lintRep.checks.attentionChoreography, 0, `${pal}: choreo scene passes attentionChoreography`);
          assert.equal(lintRep.checks.focusNoBlur, 0, `${pal}: focusNoBlur = 0`);
          assert.equal(lintRep.checks.lightFilter, 0, `${pal}: lightFilter = 0`);
        } finally {
          await page.close();
        }
      }

      // Flat multi-clause formula+twin video must fail attentionChoreography
      const uFlat = pathToFileURL(htmlPath);
      uFlat.searchParams.set('pal', 'night');
      uFlat.searchParams.set('mode', 'flat');
      const flatPage = await browser.page(uFlat.toString());
      try {
        const flatLint = await runLint(flatPage, { comp: 'motion', sample: 'keyframes', enforceGraphicFill: false });
        assert.equal(flatLint.pass, false, 'flat multi-clause Bayes scene must fail lint');
        assert.ok(flatLint.checks.attentionChoreography > 0, 'attentionChoreography violation recorded');
        assert.ok(flatLint.fails.some((f) => f.check === 'attentionChoreography'));
      } finally {
        await flatPage.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Sprint 4 W3 + W6 runtime: beats metadata, omitted size defaults, spotDimmed contrast & Chromium motionLiveness', async () => {
  const host = loadVideoEnv({ withDom: true, withKatex: true });
  const metaEp = {
    id: 'w3-w6-meta',
    scenes: [{
      id: 's01',
      initialParts: ['main', 'rej'],
      beats: [
        {
          id: 'b1',
          narration: 'Inspect default label sizing [pause 0.5] and spotlight dimming.',
          subCues: [{ at: 'clause:0', spotlight: { targets: ['main:core'] }, rejected: [{ id: 'rej', tag: 'bad' }] }],
        },
        {
          id: 'b2',
          narration: 'Check resting opacity failure clearly after spotlight release completes.',
          subCues: [{ at: 'clause:0', solo: ['sib'], release: true }],
        },
      ],
    }],
  };
  const metaAssets = {
    order: ['main', 'rej', 'sib'],
    anchors: {
      main: { x: 140, y: 140, w: 900, h: 700 },
      rej: { x: 1120, y: 540, w: 580, h: 300 },
      sib: { x: 1120, y: 180, w: 580, h: 320 },
    },
    parts: {
      main: {
        box: { x: 140, y: 140, w: 900, h: 700 },
        label: { x: 590, y: 200, text: 'Omitted Size Label' },
        draw(S, _p, ctx) {
          S.tag(400, 320, 'Omitted Tag', { c: 'c2', ...ctx.spot('core') });
          S.axes({ x: 220, y: 400, w: 680, h: 340, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2], xl: 'X axis', yl: 'Y axis' });
          S.label(560, 820, 'Spot sibling item', { size: 42, c: 'c1', ...ctx.spot('other') });
        },
      },
      rej: {
        box: { x: 1120, y: 540, w: 580, h: 300 },
        strikeBox: { x: 1200, y: 620, w: 300, h: 80 },
        draw(S) {
          S.label(1350, 660, '9.50', { size: 52, c: 'c3' });
        },
      },
      sib: {
        box: { x: 1120, y: 180, w: 580, h: 320 },
        draw(S) {
          S.label(1410, 340, 'Dim unlit label', { size: 40, c: 'c2', a: 0.15 });
        },
      },
    },
  };

  const reg = host.Ink.video.register(metaEp, metaAssets, null);
  assert.ok(Array.isArray(reg.beats) && reg.beats.length === 2);
  assert.equal(reg.beats[0].id, 'b1');
  assert.ok(reg.beats[0].voiceEnd > reg.beats[0].voiceStart);
  assert.ok(reg.beats[0].pauses.length === 1);
  assert.ok(Array.isArray(host.Ink._meta['w3-w6-meta'].beats) && host.Ink._meta['w3-w6-meta'].beats.length === 2);

  const stageEl = host.dom.document.createElement('div');
  const ctrl = host.Ink.mount(stageEl, { scene: reg.scene, look: 'plate', pal: 'night', clipToPlate: false });
  assert.ok(Array.isArray(host.dom.window.__ink.beats) && host.dom.window.__ink.beats.length === 2, 'window.__ink.beats attached');
  ctrl.destroy();

  // Headless Chromium: verify real DOM probe defaults + restingContrast + frozen vs animated motionLiveness
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-w6-live-'));
  try {
    const urls = {
      fontsCss: pathToFileURL(path.join(ROOT, 'engine/vendor/fonts.css')).toString(),
      tokensJs: pathToFileURL(path.join(ROOT, 'engine/tokens.js')).toString(),
      risoJs: pathToFileURL(path.join(ROOT, 'engine/riso.js')).toString(),
      inkJs: pathToFileURL(path.join(ROOT, 'engine/ink.js')).toString(),
      looksJs: pathToFileURL(path.join(ROOT, 'engine/looks.js')).toString(),
      fxJs: pathToFileURL(path.join(ROOT, 'engine/fx.js')).toString(),
      cueJs: pathToFileURL(path.join(ROOT, 'engine/cue.js')).toString(),
      vsJs: pathToFileURL(path.join(ROOT, 'engine/video-stage.js')).toString(),
    };
    const htmlPath = path.join(tmpDir, 'w6-live.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${urls.fontsCss}">
<script src="${urls.tokensJs}"></script><script src="${urls.risoJs}"></script>
<script src="${urls.inkJs}"></script><script src="${urls.looksJs}"></script>
<script src="${urls.fxJs}"></script><script src="${urls.cueJs}"></script>
<script src="${urls.vsJs}"></script></head><body><div id="stage"></div><script>
(function () {
  var P = new URLSearchParams(location.search);
  var MODE = P.get('mode') || 'frozen';
  if (MODE === 'w3meta') {
    var epM = ${JSON.stringify(metaEp)};
    var assetsM = {
      order: ['main', 'rej', 'sib'],
      anchors: ${JSON.stringify(metaAssets.anchors)},
      parts: {
        main: {
          box: { x: 140, y: 140, w: 900, h: 700 },
          label: { x: 590, y: 200, text: 'Omitted Size Label' },
          draw: function (S, _p, ctx) {
            S.tag(400, 320, 'Omitted Tag', Object.assign({ c: 'c2' }, ctx.spot('core')));
            S.axes({ x: 220, y: 400, w: 680, h: 340, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2], xl: 'X axis', yl: 'Y axis' });
            S.label(560, 820, 'Spot sibling item', Object.assign({ size: 42, c: 'c1' }, ctx.spot('other')));
          }
        },
        rej: {
          box: { x: 1120, y: 540, w: 580, h: 300 },
          strikeBox: { x: 1200, y: 620, w: 300, h: 80 },
          draw: function (S) { S.label(1350, 660, '9.50', { size: 52, c: 'c3' }); }
        },
        sib: {
          box: { x: 1120, y: 180, w: 580, h: 320 },
          draw: function (S) { S.label(1410, 340, 'Dim unlit label', { size: 40, c: 'c2', a: 0.15 }); }
        }
      }
    };
    var regM = Ink.video.register(epM, assetsM, null);
    Ink.mount(document.getElementById('stage'), { scene: regM.scene, look: 'plate', pal: 'night', clipToPlate: false, ui: false });
    return;
  }
  var ep = {
    id: 'w6-live-test',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [{
        id: 'b_long',
        narration: 'One full uninterrupted calm tutor sentence lasting well over two seconds so mid speech checks test liveness cleanly.'
      }]
    }]
  };
  var assets = {
    order: ['fig'],
    anchors: { fig: { x: 140, y: 150, w: 1620, h: 760 } },
    parts: {
      fig: {
        box: { x: 140, y: 150, w: 1620, h: 760 },
        draw: function (S, pState, ctx) {
          var w = MODE === 'anim' ? Math.round(400 + 1160 * (ctx.speechP || 0)) : 1560;
          S.label(950, 175, 'Sample Bar 0.8', { size: 48, c: 'mathInk' });
          S.bar(160, 215, w, 620, 0.8, { c: 'c1', a: 1 });
        }
      }
    }
  };
  var reg = Ink.video.register(ep, assets, null);
  Ink.mount(document.getElementById('stage'), { scene: reg.scene, look: 'plate', pal: 'rose', ui: false });
})();
</script></body></html>`, 'utf8');

    await withBrowser(async (browser) => {
      const uMeta = pathToFileURL(htmlPath);
      uMeta.searchParams.set('mode', 'w3meta');
      const pMeta = await browser.page(uMeta.toString());
      try {
        const meta = await pMeta.meta();
        const b0End = Math.max(0.5, (meta.beats[0].end || 2) - 0.15);
        const b1End = Math.max(b0End + 0.5, (meta.beats[1].end || 4) - 0.15);
        const pr1 = await pMeta.probe(b0End);
        const defLab = pr1.items.find((it) => it.str === 'Omitted Size Label');
        assert.ok(defLab && defLab.size === 48, `defObj.label omitted size defaults to 48, got ${defLab && defLab.size}`);
        const omTag = pr1.items.find((it) => it.str === 'OMITTED TAG' || it.str === 'Omitted Tag');
        assert.ok(omTag && omTag.size === 48, `S.tag omitted size defaults to 48, got ${omTag && omTag.size}`);
        const rejTag = pr1.items.find((it) => it.str === 'bad' && it.inTag);
        assert.ok(rejTag && rejTag.size === 42, `rejectTag size defaults to 42, got ${rejTag && rejTag.size}`);
        const axisTick = pr1.items.find((it) => it.isAxis && it.str === '2');
        assert.ok(axisTick && axisTick.size === 38, `S.axes tickSize defaults to 38, got ${axisTick && axisTick.size}`);
        const axisTitle = pr1.items.find((it) => it.isAxis && (it.str === 'X AXIS' || it.str === 'X axis'));
        assert.ok(axisTitle && axisTitle.size === 44, `S.axes title defaults to >= 44, got ${axisTitle && axisTitle.size}`);
        const spotSib = pr1.items.find((it) => String(it.str || '').toLowerCase() === 'spot sibling item');
        assert.ok(spotSib && spotSib.spotDimmed === true, 'ctx.spot dimmed sibling tagged spotDimmed: true');

        const pr2 = await pMeta.probe(b1End);
        const dimUnlit = pr2.items.find((it) => String(it.str || '').toLowerCase() === 'dim unlit label');
        assert.ok(dimUnlit && !dimUnlit.spotDimmed && Math.abs(dimUnlit.effA - 0.15) < 0.02);
        const rc = checkRestingContrast([{ t: b0End, settled: true, probe: pr1 }, { t: b1End, settled: true, probe: pr2 }]);
        assert.equal(rc.pass, false);
        assert.ok(rc.violations.some((v) => String(v.str || '').toLowerCase() === 'dim unlit label'), 'catches dim unlit resting label');
        assert.ok(!rc.violations.some((v) => String(v.str || '').toLowerCase() === 'spot sibling item'), 'exempts spotDimmed sibling');
      } finally {
        await pMeta.close();
      }

      const uFrozen = pathToFileURL(htmlPath);
      uFrozen.searchParams.set('mode', 'frozen');
      const pFrozen = await browser.page(uFrozen.toString());
      try {
        const rep = await runLint(pFrozen, { sample: 'keyframes', enforceAttention: false });
        assert.equal(rep.pass, false);
        assert.equal(rep.checks.motionLiveness, 1, 'frozen >= 2s beat fails motionLiveness');
        assert.ok(rep.fails.some((f) => f.check === 'motionLiveness' && f.msg.includes('"b_long"')));
      } finally {
        await pFrozen.close();
      }

      const uAnim = pathToFileURL(htmlPath);
      uAnim.searchParams.set('mode', 'anim');
      const pAnim = await browser.page(uAnim.toString());
      try {
        const rep = await runLint(pAnim, { sample: 'keyframes', enforceAttention: false });
        assert.equal(rep.checks.motionLiveness, 0, `animated beat passes motionLiveness: ${JSON.stringify(rep.fails)}`);
        assert.equal(rep.pass, true, JSON.stringify(rep.fails));
      } finally {
        await pAnim.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Team 3 BLOCKING #4 pause-tag parity (cli/audio-text.mjs) + Addendum 1 Item 2 timeline hold, hand-off & dual-rank stress (unit + Chromium)', async () => {
  const { Ink } = loadVideoEnv({ withDom: true, withKatex: true });

  // 1. Exact pause-tag parity with cli/audio-text.mjs
  const pauseText = 'Alpha [pause breath] beta [pause short] gamma [pause] delta [pause 1.25] epsilon [pause 0.01] zeta [pause 25] omega.';
  const cliPauses = cliParsePauseSegments(pauseText).filter((s) => s.kind === 'pause').map((s) => s.sec);
  assert.deepEqual(cliPauses, [PAUSE_BREATH_SEC, PAUSE_DEFAULT_SEC, PAUSE_DEFAULT_SEC, 1.25, 0.1, 8.0]);

  const pauseEp = {
    id: 'pause-parity',
    scenes: [{ id: 's0', beats: [{ id: 'b0', narration: pauseText }] }],
  };
  const pauseReg = Ink.video.register(pauseEp, { anchors: {}, parts: {} }, null);
  const b0 = pauseReg.timeline.beats[0];
  const engPauses = Array.from(b0.pauses, (p) => Number((p.end - p.start).toFixed(3)));
  assert.deepEqual(engPauses, cliPauses, 'engine pause spans match cli/audio-text parsePauseSegments');
  for (let i = 0; i < cliPauses.length; i++) {
    const gap = Number((b0.clauses[i + 1].start - b0.clauses[i].end).toFixed(3));
    assert.ok(Math.abs(gap - cliPauses[i]) < 1e-3, `clause gap ${i} equals pause ${cliPauses[i]}s, got ${gap}`);
  }

  // 2. Unit test: continuous hold across clauses + smooth hand-off + simultaneous dual-rank focus
  const handEp = {
    id: 'handoff-dual-unit',
    scenes: [{
      id: 's01',
      initialParts: ['struct', 'groupA', 'groupB', 'sib'],
      beats: [{
        id: 'b0',
        narration: 'First look closely at group A equation while siblings settle cleanly. [pause] Now compare group A together with group B at once. [pause] Then shift cleanly onto group B without dark flash. [pause] Release everything softly back to rest.',
        subCues: [
          { at: 'clause:0', focus: ['groupA:gA'] },
          { at: 'clause:1', focus: ['groupA:gA', 'groupB:gB'] },
          { at: 'clause:2', focus: ['groupB:gB'] },
          { at: 'clause:3', release: true },
        ],
      }],
    }],
  };
  const handAssets = {
    order: ['struct', 'groupA', 'groupB', 'sib'],
    anchors: {
      struct: { x: 140, y: 140, w: 720, h: 720 },
      groupA: { x: 960, y: 180, w: 620, h: 240 },
      groupB: { x: 960, y: 460, w: 620, h: 240 },
      sib: { x: 960, y: 760, w: 620, h: 120 },
    },
    parts: {
      struct: { landmark: true, draw() {} },
      groupA: { draw() {} },
      groupB: { draw() {} },
      sib: { draw() {} },
    },
  };
  const unitReg = Ink.video.register(handEp, handAssets, null);
  const tl = unitReg.timeline;
  const resolved = handAssets;
  const cs = tl.beats[0].clauses;

  // Across clause:1 onset, groupA stays live===1 with zero dip while groupB becomes live
  for (const t of [cs[0].start + 1.5, cs[1].start - 0.12, cs[1].start, cs[1].start + 0.15, cs[1].start + 1.0]) {
    const fr = Ink.video.evaluateFrame(tl, t, resolved, false, {});
    assert.ok(fr.partStates.groupA.focusWeights['gA'] >= 0.99, `groupA holds live=1 cleanly across dual-rank entrance t=${t}`);
    assert.ok(fr.partStates.struct.effA >= 0.999, `landmark structure stays 1.0 at t=${t}`);
  }
  const frDual = Ink.video.evaluateFrame(tl, cs[1].start + 1.2, resolved, false, {});
  assert.ok(frDual.partStates.groupA.focusWeights['gA'] >= 0.99 && frDual.partStates.groupB.focusWeights['gB'] >= 0.99, 'both groups simultaneously live in dual-rank clause');
  assert.ok(Math.abs(frDual.partStates.sib.effA - 0.20) < 0.02, `sibling settles cleanly to 0.20 while struct holds 1.0, got ${frDual.partStates.sib.effA}`);

  // Across hand-off (clause:2 onset), groupB stays live===1 while groupA fades out smoothly without dark flash
  const frHandMid = Ink.video.evaluateFrame(tl, cs[2].start - 0.02, resolved, false, {});
  assert.ok(frHandMid.partStates.groupB.focusWeights['gB'] >= 0.99, 'groupB stays live===1 during hand-off from groupA');
  assert.ok((frHandMid.partStates.groupA.focusWeights['gA'] || 0) < 1.0 && (frHandMid.partStates.groupA.focusWeights['gA'] || 0) > 0.0, 'groupA fades smoothly during hand-off');

  // 3. Chromium stress test: dual-rank P1+P2 + hand-off Rose & Night frames
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable >= 2048 MB required, got ${availMb.toFixed(0)} MB`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-handoff-stress-'));
  try {
    const readUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlPath = path.join(tmpDir, 'handoff-stress.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${readUrl('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${readUrl('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${readUrl('engine/type.css')}">
<style>html,body,#stage{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;}</style>
<script src="${readUrl('engine/vendor/katex/katex.min.js')}"></script>
<script src="${readUrl('engine/tokens.js')}"></script>
<script src="${readUrl('engine/riso.js')}"></script>
<script src="${readUrl('engine/ink.js')}"></script>
<script src="${readUrl('engine/looks.js')}"></script>
<script src="${readUrl('engine/micro.js')}"></script>
<script src="${readUrl('engine/fx.js')}"></script>
<script src="${readUrl('engine/cue.js')}"></script>
<script src="${readUrl('engine/parts.js')}"></script>
<script src="${readUrl('engine/video-stage.js')}"></script>
</head>
<body><div id="stage"></div>
<script>
(function () {
  var pal = new URLSearchParams(location.search).get('pal') || 'rose';
  var ep = ${JSON.stringify(handEp)};
  var assets = {
    order: ['struct', 'groupA', 'groupB', 'sib'],
    anchors: {
      struct: { x: 160, y: 150, w: 700, h: 720 },
      groupA: { x: 960, y: 180, w: 680, h: 240 },
      groupB: { x: 960, y: 460, w: 680, h: 240 },
      sib: { x: 960, y: 760, w: 680, h: 140 }
    },
    parts: {
      struct: {
        landmark: true,
        box: { x: 160, y: 150, w: 700, h: 720 },
        draw: function (S) {
          S.plotBox(180, 170, 660, 680, { seed: 11 });
          var P = S.axes({ x: 180, y: 170, w: 660, h: 680, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'step', yl: 'loss' });
          P.curve(function (x) { return 0.25 * (x - 2) * (x - 2) + 0.5; }, { c: 'c4', w: 4, dimExempt: true }, [0.2, 3.8]);
        }
      },
      groupA: {
        box: { x: 960, y: 180, w: 680, h: 240 },
        draw: function (S, _p, ctx) {
          S.math(1280, 250, '\\\\focus{gA}{a^2 + b^2}', { size: 64, ...ctx.spot('gA') });
          S.label(1160, 355, 'Group A active', { size: 42, c: 'c1', preserveCase: true, ...ctx.spot('gA') });
          S.dot(1420, 355, 13, { c: 'c1', ...ctx.spot('gA') });
        }
      },
      groupB: {
        box: { x: 960, y: 460, w: 680, h: 240 },
        draw: function (S, _p, ctx) {
          S.label(1160, 540, 'Group B active', { size: 42, c: 'c2', preserveCase: true, ...ctx.spot('gB') });
          S.arrow(1320, 540, 1520, 540, { c: 'c2', w: 5, head: 'fill', ...ctx.spot('gB') });
        }
      },
      sib: {
        box: { x: 960, y: 760, w: 680, h: 140 },
        draw: function (S, _p, ctx) {
          S.label(1220, 825, 'Sibling baseline', { size: 40, c: 'c3', preserveCase: true, ...ctx.spot('sib') });
        }
      }
    }
  };
  var reg = Ink.video.register(ep, assets, null);
  Ink.mount(document.getElementById('stage'), { scene: reg.scene, look: 'plate', pal: pal, ui: false });
})();
</script></body></html>`, 'utf8');

    const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
    await withBrowser(async (browser) => {
      for (const pal of ['rose', 'night']) {
        const palObj = tokens.palettes[pal];
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('pal', pal);
        const page = await browser.page(u.toString());
        try {
          const denseTimes = [
            0,
            cs[0].start + 0.9,
            cs[0].end - 0.1,
            cs[1].start + 0.15,
            cs[1].start + 0.8,
            cs[1].end - 0.1,
            cs[2].start - 0.05,
            cs[2].start + 0.05,
            cs[2].start + 0.18,
            cs[2].start + 0.40,
            cs[2].start + 1.0,
            cs[2].end - 0.1,
            cs[3].start + 0.9,
          ];
          const samples = [];
          for (const t of denseTimes) {
            const probe = await page.eval(`window.__ink.seek(${t}); Ink.probe();`);
            samples.push({ t, probe });
          }

          assert.equal(checkRoseHueKept(samples, { palette: palObj }).violations.length, 0, `${pal}: roseHueKept clean across hand-off`);
          assert.equal(checkRoseNoFlip(samples, { palette: palObj }).violations.length, 0, `${pal}: roseNoFlip clean across hand-off`);
          assert.equal(checkFocusPaletteOnlyLive(samples, { palette: palObj }).violations.length, 0, `${pal}: focusPaletteOnlyLive clean across hand-off`);
          assert.equal(checkNoContainerGlow(samples, { palette: palObj }).violations.length, 0, `${pal}: noContainerGlow clean across hand-off`);

          // Simultaneous dual-rank sample near end of clause:1 (>= 2.1s after c0 start so sibling has settled)
          const dualProbe = samples[5].probe;
          const lblA = dualProbe.items.find((it) => it.str === 'Group A active');
          const lblB = dualProbe.items.find((it) => it.str === 'Group B active');
          const lblSib = dualProbe.items.find((it) => it.str === 'Sibling baseline');
          const axisLbl = dualProbe.items.find((it) => it.isAxis && (it.str === 'step' || it.str === 'STEP'));
          assert.ok(lblA && lblB && lblSib && axisLbl);
          assert.ok(lblA.live >= 0.99 && lblB.live >= 0.99, 'both Group A and Group B simultaneously live');
          if (!palObj.dark) {
            assert.equal(lblA.rank, 0, 'Group A holds P1 (rank 0)');
            assert.equal(lblB.rank, 1, 'Group B holds P2 (rank 1)');
            assert.equal(lblA.color.toLowerCase(), '#ff5fa2');
            assert.equal(lblB.color.toLowerCase(), '#d9c2ff');
            assert.ok(Math.abs(lblSib.effA - 0.20) < 0.03, `Rose sibling fades to ~0.20, got ${lblSib.effA}`);
          } else {
            assert.ok(Math.abs(lblSib.effA - 0.42) < 0.03, `Night sibling fades to ~0.42, got ${lblSib.effA}`);
          }
          assert.ok(Math.abs(axisLbl.effA - 1.0) < 1e-3, 'structure axes hold 1.0 during focus');

          // Hand-off frame (cs[2].start + 1.0): Group B stays live without dark flash while Group A has smoothly dimmed
          const handProbe = samples[10].probe;
          const lblAHand = handProbe.items.find((it) => it.str === 'Group A active');
          const lblBHand = handProbe.items.find((it) => it.str === 'Group B active');
          assert.ok(lblBHand && lblBHand.live >= 0.99, 'Group B remains live after hand-off');
          assert.ok(lblAHand && lblAHand.live <= 0.05 && lblAHand.effA < 0.99, 'Group A releases smoothly after hand-off');
        } finally {
          await page.close();
        }
      }
    }, { maxBrowsers: 3 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('N2 Single-Dim Guarantee: ctx.alpha, ctx.dim, ctx.spot, defObj.*, and pState.effA never double-dim (0.20 Rose / 0.42 Night)', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true, withKatex: true });
  const ep = {
    id: 'n2-single-dim',
    scenes: [{
      id: 's0',
      initialParts: ['focusPart', 'sibCustom', 'sibDecl'],
      beats: [{
        id: 'b0',
        narration: 'Sub-focus on alpha dims unfocused items once while sibling parts also dim exactly once.',
        durSec: 4.0,
        subCues: [{ at: 0.0, focus: ['focusPart:alpha'] }],
      }],
    }],
  };
  const assets = {
    order: ['focusPart', 'sibCustom', 'sibDecl'],
    anchors: {
      focusPart: { x: 100, y: 120, w: 600, h: 400 },
      sibCustom: { x: 800, y: 120, w: 600, h: 400 },
      sibDecl: { x: 800, y: 560, w: 600, h: 300 },
    },
    parts: {
      focusPart: {
        box: { x: 100, y: 120, w: 600, h: 400 },
        draw(S, pState, ctx) {
          S.label(250, 200, 'sub-lit', { size: 44, c: 'c1', ...ctx.spot('alpha') });
          S.label(250, 270, 'sub-spot', { size: 44, c: 'c2', ...ctx.spot('other') });
          S.label(250, 340, 'sub-alpha', { size: 44, c: 'c2', a: ctx.alpha('other', 1) });
          S.label(250, 410, 'sub-alpha08', { size: 44, c: 'c2', a: ctx.alpha('other', 0.8) });
          S.label(250, 480, 'sub-dim', { size: 44, c: 'c2', a: ctx.dim('other') });
        },
      },
      sibCustom: {
        box: { x: 800, y: 120, w: 600, h: 400 },
        draw(S, pState, ctx) {
          S.label(950, 200, 'sib-effA', { size: 44, c: 'c4', a: pState.effA });
          S.label(950, 270, 'sib-baseA', { size: 44, c: 'c4', a: pState.baseA });
          S.label(950, 340, 'sib-alpha', { size: 44, c: 'c4', a: ctx.alpha('k', 1) });
          S.label(950, 410, 'sib-alpha08', { size: 44, c: 'c4', a: ctx.alpha('k', 0.8) });
          S.label(950, 480, 'sib-dim', { size: 44, c: 'c4', a: ctx.dim('k') });
          S.label(840, 500, 'axis-lbl', { size: 38, c: 'ink', isAxis: true, a: pState.effA });
          S.line(840, 500, 1200, 500, { c: 'ink', w: 4, axis: true, a: pState.effA });
        },
      },
      sibDecl: {
        box: { x: 800, y: 560, w: 600, h: 300 },
        label: { text: 'decl-lbl', x: 1000, y: 650, size: 44, c: 'c4' },
        math: { tex: 'y = m x', x: 1000, y: 740, size: 60 },
      },
    },
  };

  for (const [pal, expectedDim] of [['rose', 0.20], ['night', 0.42]]) {
    const reg = Ink.video.register(ep, assets, null);
    const root = dom.document.createElement('div');
    const ctrl = Ink.mount(root, { scene: reg.scene, look: 'plate', pal, t: 3.0, clipToPlate: false });
    const pr = ctrl.probe(3.0);
    const findItem = (str) => pr.items.find((it) => String(it.str || '').toLowerCase() === str);
    assert.ok(Math.abs(findItem('sub-lit').effA - 1.0) < 0.02, `${pal}: sub-lit === 1.0`);
    assert.ok(Math.abs(findItem('axis-lbl').effA - 1.0) < 0.01, `${pal}: axis-lbl stays 1.0`);
    for (const nm of ['sub-spot', 'sub-alpha', 'sub-dim', 'sib-effa', 'sib-basea', 'sib-alpha', 'sib-dim', 'decl-lbl']) {
      const it = findItem(nm);
      assert.ok(it && Math.abs(it.effA - expectedDim) < 0.025, `${pal}: ${nm} single-dim ~${expectedDim}, got ${it && it.effA}`);
    }
    for (const nm of ['sub-alpha08', 'sib-alpha08']) {
      const it = findItem(nm);
      const want = 0.8 * expectedDim;
      assert.ok(it && Math.abs(it.effA - want) < 0.025, `${pal}: ${nm} single-dim ~${want.toFixed(3)}, got ${it && it.effA}`);
    }
    const declMath = pr.items.find((it) => it.kind === 'math' && String(it.str || '').includes('y = m x'));
    assert.ok(declMath && Math.abs(declMath.effA - expectedDim) < 0.025, `${pal}: decl-math single-dim ~${expectedDim}, got ${declMath && declMath.effA}`);
    assert.ok(pr.attention && pr.attention.litCount >= 1 && pr.attention.dimCount >= 1);
    ctrl.destroy();
  }
});
