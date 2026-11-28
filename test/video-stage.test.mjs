import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { checkFocusPaletteOnlyLive, checkMotionLiveness, checkNoContainerGlow, checkRestingContrast, checkRoseHueKept, checkRoseNoFlip, checkThinkCardUnfocused, evaluate, runLint } from '../tools/lint.mjs';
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
    rejectMark(box, opts) { calls.push({ m: 'rejectMark', box, opts: { ...(opts || {}) }, a: curAlpha }); },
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

test('Ink.stage preserved & Ink.cue unified focus dim constants (0.35 rose / 0.42 night over 2.1 s smoothstep, spotlight 0.45, ponder 0.30)', () => {
  const { Ink } = loadVideoEnv();
  assert.equal(typeof Ink.stage?.compile, 'function', 'Ink.stage.compile must remain intact');

  // Unified focus dim applies across all modes (Rose 0.35 / Night 0.42 over 2.1 s smoothstep)
  const roseDim = Ink.riso.ROSE_FOCUS.dim;
  const roseMid = (1 + roseDim) / 2;
  assert.equal(roseDim, 0.35);
  assert.ok(Math.abs(Ink.cue.verbs().focus.dur - 2.1) < 1e-6);
  assert.equal(Ink.cue.verbs().focus.ease, 'smoothstep');
  assert.equal(Ink.cue.FOCUS_DIM.rose, roseDim);
  assert.equal(Ink.cue.FOCUS_DIM.night, 0.42);
  assert.equal(Ink.cue.FOCUS_DIM.spotlight, 0.45);
  assert.equal(Ink.cue.FOCUS_DIM.ponder, 0.30);
  assert.equal(Ink.cue.FOCUS_DIM.legacyRose, undefined);
  assert.equal(Ink.cue.FOCUS_DIM.legacyNight, undefined);

  const defaultPlan = Ink.cue.compile([['focus', 'a', { at: 0, until: 6 }]]);
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 1.05, 'b', { dark: false }).a - roseMid) < 1e-6, 'mid-ramp smoothstep at 1.05s on Rose');
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 1.05, 'b', { dark: true }).a - 0.71) < 1e-6, 'mid-ramp smoothstep at 1.05s on Night');
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 2.5, 'b', { dark: false }).a - roseDim) < 1e-6);
  assert.ok(Math.abs(Ink.cue.state(defaultPlan, 2.5, 'b', { dark: true }).a - 0.42) < 1e-6);

  const overridePlan = Ink.cue.compile([['focus', 'a', { at: 0, dim: 0.25, until: 6 }]], { mode: 'video' });
  assert.ok(Math.abs(Ink.cue.state(overridePlan, 2.5, 'b', { dark: false }).a - 0.25) < 1e-6);

  const v5Plan = Ink.cue.compile([['focus', 'a', { at: 0, until: 6 }]], { mode: 'video' });
  assert.ok(Math.abs(Ink.cue.state(v5Plan, 2.5, 'b', { dark: false }).a - roseDim) < 1e-6);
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

test('W2 R3 Margin bracket rejection: cross & drawStrike purged; S.rejectMark emits data-role="reject-bracket"', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true });
  assert.equal(Ink.cue.verbs().cross, undefined, 'cross verb purged in W2');
  assert.equal(Ink.cue.drawStrike, undefined, 'Ink.cue.drawStrike purged in W2');
  assert.throws(() => Ink.cue.compile([['cross', 'trapCell', 'strike', { at: 0, dur: 0.4, until: 2 }]]), /unknown verb "cross"/);

  Ink.scene({
    id: 'r3-margin-bracket-check',
    dur: 2,
    draw(S) {
      S.rejectMark({ x: 500, y: 400, w: 180, h: 80 }, { id: 'trapCell', p: 1, rejectNote: '90%, not 95%' });
    },
  });
  const ctrl = Ink.mount(dom.root, { scene: 'r3-margin-bracket-check', look: 'plate', pal: 'rose', t: 1.0 });
  const fgHtml = dom.root.children[0].children[2].children[1].children[0].querySelector('.ink-fg').innerHTML;
  assert.ok(fgHtml.includes('data-role="reject-bracket"'), 'R3 margin bracket emitted');
  assert.ok(fgHtml.includes('data-reject-id="trapCell"'), 'reject id preserved');
  assert.ok(fgHtml.includes('90%, not 95%'), 'reject note rendered');
  assert.equal(fgHtml.includes('data-role="strike"'), false, 'zero strike lines emitted');
  ctrl.destroy();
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
  const bracketIdx = fgHtml.lastIndexOf('data-role="reject-bracket"');
  assert.ok(koIdx > 0 && txtIdx > koIdx && bracketIdx > txtIdx, 'SVG R3 margin bracket paints strictly AFTER knockout rect and digits');
  assert.ok(fgHtml.includes('data-reject-id="koCard"') && fgHtml.includes('data-reject-id="trapMath"'), 'R3 margin brackets emitted for rejected SVG & math parts');
  assert.equal(fgHtml.includes('data-role="strike"'), false, 'zero legacy strike lines in SVG');
  assert.ok(fgHtml.includes('mean = 63.3'), 'numbers interpolation substituted {sample.mean}');
  assert.ok(fgHtml.includes('90%, not 95%'), 'rejectTag rendered');

  const mathLayer = overPane.children[1];
  const trapNode = mathLayer.children.find((n) => n.dataset.latex.includes('\\bar{x}-\\mu'));
  assert.ok(trapNode, 'LaTeX command braces preserved during interpolation');
  assert.equal(trapNode.dataset.rejected, '1', 'rejected math item flagged via data-rejected');
  assert.equal(trapNode.classList.contains('ink-math-rejected'), false, 'legacy .ink-math-rejected class purged in W2');
  assert.equal(trapNode.querySelector('svg.ink-math-strike'), null, 'legacy svg.ink-math-strike purged in W2');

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
          autoLean: false,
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
            { at: 1.5, focus: ['ans'] },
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
  let fr = Ink.video.evaluateFrame(tl, 0.59, resolved, false, {});
  assert.ok(fr.partStates.dots.live > 0, '0.12s attention lead activates before clause:0');

  // Dim ramps: Rose (0.35) and Night (0.42) fade over 2.1 s smootherstep
  const roseDim = Ink.riso.ROSE_FOCUS.dim;
  const roseMid = (1 + roseDim) / 2;
  fr = Ink.video.evaluateFrame(tl, 1.53, resolved, false, {});
  assert.ok(fr.partStates.ans.a > roseMid - 0.07 && fr.partStates.ans.a < roseMid + 0.07, `rose mid-ramp at t=1.53 (~${roseMid}), got ${fr.partStates.ans.a}`);
  const frRoseEnd = Ink.video.evaluateFrame(tl, 2.65, resolved, false, {});
  assert.ok(Math.abs(frRoseEnd.partStates.ans.a - roseDim) < 0.02, `rose finished ramp to ${roseDim} by t=2.65, got ${frRoseEnd.partStates.ans.a}`);
  const frNightMid = Ink.video.evaluateFrame(tl, 1.53, resolved, true, {});
  assert.ok(frNightMid.partStates.ans.a > 0.65 && frNightMid.partStates.ans.a < 0.78, `night mid-ramp at t=1.53 (~0.71), got ${frNightMid.partStates.ans.a}`);
  const frNight = Ink.video.evaluateFrame(tl, 2.65, resolved, true, {});
  assert.ok(Math.abs(frNight.partStates.ans.a - 0.42) < 0.02, `night finished ramp to 0.42 by t=2.65, got ${frNight.partStates.ans.a}`);

  // At clause:1 (2.7 - 0.12 = 2.58): pop becomes unknown
  fr = Ink.video.evaluateFrame(tl, 2.8, resolved, false, {});
  assert.equal(fr.partStates.pop.unknown, true);

  // At pause:1 (3.7): release (>= 4.2s before b2 focus) brings parts smoothly back to 1.0 over W1 outSec=2.4s
  fr = Ink.video.evaluateFrame(tl, 6.2, resolved, false, {});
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
  assert.equal(pNum.tex, '\\frac{\\htmlClass{ink-math-lv ink-lvw-1000}{9}}{{9 + 50}}');
  assert.equal(pNum.hasLv, true);
  assert.equal(pNum.maxWeight, 1);

  const pNestedOuter = Ink.preprocessMathFocus('\\focus{frac}{\\frac{\\focus{num}{9}}{59}}', { frac: 1 });
  assert.equal(pNestedOuter.tex, '\\htmlClass{ink-math-lv ink-lvw-1000}{\\frac{{9}}{59}}');
  const pNestedInner = Ink.preprocessMathFocus('\\focus{frac}{\\frac{\\focus{num}{9}}{59}}', { num: 1 });
  assert.equal(pNestedInner.tex, '{\\frac{\\htmlClass{ink-math-lv ink-lvw-1000}{9}}{59}}');
  const pCleared = Ink.preprocessMathFocus('\\focus{num,@tp}{9} + \\focus{den}{50}', {});
  assert.equal(pCleared.tex, '{9} + {50}');
  assert.equal(pCleared.hasLv, false);
  const pAtTag = Ink.preprocessMathFocus('P(\\focus{@tp}{+|sick})', { '@tp': 1 });
  assert.equal(pAtTag.tex, 'P(\\htmlClass{ink-math-lv ink-lvw-1000}{+|sick})');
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
      beats: [
        {
          id: 'b0',
          narration: 'Look at the numerator nine true positives right now. [pause 0.5] Notice how false positives dim smoothly. [pause 0.5] Now step back to see the full rate.',
          subCues: [
            { at: 'clause:0', focus: 'eq:num', twins: ['@tp'] },
            { at: 'clause:1', spotlight: { targets: 'dots:fp', twins: ['@fp'], zoom: 'dots' } },
            { at: 'clause:2', release: true },
          ],
        },
        {
          id: 'b1',
          narration: 'Now examine the summary card cleanly.',
          durSec: 3.0,
          subCues: [{ at: 'start', focus: ['summary'] }],
        },
      ],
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
  const clause1T = clause1.end - 0.05;
  const rec1 = makeCallRecorder({ dark: true });
  reg.scene.draw(rec1.S, clause1T);
  const fr1 = reg.getLastFrame();
  assert.ok(fr1.cam.scale > 1.05, 'spotlight.zoom should zoom into dots');
  assert.equal(seenDots.fp.live, 1);
  assert.ok(rec1.S._videoAttention && rec1.S._videoAttention.zoomActive === true);

  // Release at clause:2 (>= 4.2s before b1) returns camera A->B->A back to wide and restores full alphas over W1 outSec=2.4s
  const clause2 = reg.timeline.beats[0].clauses[2];
  const clause2EndT = Math.min(reg.timeline.beats[0].end - 0.1, clause2.start + 2.6);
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
        { id: 'b0', narration: 'Highlight the badge.', durSec: 6.0, subCues: [{ at: 'start', focus: ['badge', 'bigBox'] }] },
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
  regW.scene.draw(recW.S, 2.0);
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
  regW.scene.draw(recWExplicit.S, 2.0);
  const glowsExplicit = recWExplicit.calls.filter((c) => c.m === 'focusGlow');
  assert.equal(glowsExplicit.length, 1, 'part with explicit glowPts emits stroke autoGlow; bigBox still emits none');

  // Random-access seek(t) deterministically preserves scene rank assignment (Cue 1 -> rank 0, Cue 2 -> rank 1 regardless of seek order)
  const frB1First = Ink.video.evaluateFrame(regW.timeline, 7.0, { anchors: assets.anchors, parts: assets.parts, order: ['badge', 'bigBox', 'summary'] }, false, null);
  const frB0After = Ink.video.evaluateFrame(regW.timeline, 2.0, { anchors: assets.anchors, parts: assets.parts, order: ['badge', 'bigBox', 'summary'] }, false, null);
  assert.equal(frB1First.partStates.summary.focusRank, 2, 'Cue 3 (summary after split badge+bigBox) keeps rank 2 even when probed before Cue 1');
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
          { at: 'clause:0', focus: 'eq:tp', twins: ['@tp'] },
          { at: 'clause:1', spotlight: { targets: 'cohort:fp', twins: ['@fp'], zoom: 'cohort' } },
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
            assert.ok(domState.g4Clones >= 1, 'night: G4 glow clone rendered under \\focus match');
            assert.equal(domState.shim, 0, 'night: W2 G4 shimmer disabled (shimmer: false)');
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
          if (pal === 'night') {
            assert.equal(lintRep.checks.focusNoBlur, 0, `${pal}: focusNoBlur = 0`);
            assert.equal(lintRep.checks.lightFilter, 0, `${pal}: lightFilter = 0`);
          } else {
            const blurCheck = await page.eval('({ probe: Ink.probe(), blurPx: Ink.riso.ROSE_FOCUS.blurPx })');
            const blurProbe = blurCheck.probe;
            assert.equal(blurProbe.focusBlurs.length, 0, 'rose: zero disallowed focusBlurs');
            assert.ok(blurProbe.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === blurCheck.blurPx), `rose: W1 S2 blur strictly on dimmed siblings at ${blurCheck.blurPx}px`);
          }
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
          holds: { leadSec: 0.4, postSec: 3.0 },
          subCues: [{ at: 'clause:0', shot: 'cut', to: 'sib' }],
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
        const rejNote = pr1.items.find((it) => it.str === 'bad' && it.kind === 'reject-note');
        assert.ok(rejNote && rejNote.size === 40, `R3 reject-note size defaults to 40, got ${rejNote && rejNote.size}`);
        assert.ok(Array.isArray(pr1.rejectBrackets) && pr1.rejectBrackets.length >= 1, 'R3 margin bracket recorded on rej');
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
        const rep = await runLint(pFrozen, {
          sample: 'keyframes',
          enforceAttention: false,
          limits: { focusPaletteOnlyLive: false, roseHueKept: false, roseNoFlip: false },
        });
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
        const rep = await runLint(pAnim, {
          sample: 'keyframes',
          enforceAttention: false,
          limits: { focusPaletteOnlyLive: false, roseHueKept: false, roseNoFlip: false },
        });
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
    autoLean: false,
    scenes: [{
      id: 's01',
      initialParts: ['struct', 'groupA', 'groupB', 'sib'],
      beats: [{
        id: 'b0',
        narration: 'First look closely at group A equation while siblings settle cleanly. [pause] Now compare group A together with group B at once. [pause] Then shift cleanly onto group B without dark flash. [pause] Release everything softly back to rest.',
        subCues: [
          { at: 'clause:0', focus: ['groupA:gA'] },
          { at: 'clause:1', focus: ['groupA:gA'], twins: ['groupB:gB'] },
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
  const frDual = Ink.video.evaluateFrame(tl, cs[1].end - 0.1, resolved, false, {});
  assert.ok(frDual.partStates.groupA.focusWeights['gA'] >= 0.99 && frDual.partStates.groupB.focusWeights['gB'] >= 0.99, 'both groups simultaneously live in dual-rank clause');
  const roseDim = Ink.riso.ROSE_FOCUS.dim;
  assert.ok(Math.abs(frDual.partStates.sib.effA - roseDim) < 0.02, `sibling settles cleanly to ${roseDim} while struct holds 1.0, got ${frDual.partStates.sib.effA}`);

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
            cs[2].start + 1.45,
            cs[2].end - 0.1,
            cs[3].start + 0.9,
          ];
          const samples = [];
          for (const t of denseTimes) {
            const probe = await page.eval(`window.__ink.seek(${t}); Ink.probe();`);
            samples.push({ t, probe });
          }

          if (palObj.dark) {
            assert.equal(checkRoseHueKept(samples, { palette: palObj }).violations.length, 0, `${pal}: roseHueKept clean across hand-off`);
            assert.equal(checkRoseNoFlip(samples, { palette: palObj }).violations.length, 0, `${pal}: roseNoFlip clean across hand-off`);
            assert.equal(checkFocusPaletteOnlyLive(samples, { palette: palObj }).violations.length, 0, `${pal}: focusPaletteOnlyLive clean across hand-off`);
          }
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
            assert.equal(lblA.color.toLowerCase(), '#6a4ba8');
            assert.equal(lblB.color.toLowerCase(), '#ff5fa2');
            assert.ok(Math.abs(lblSib.effA - roseDim) < 0.03, `Rose sibling fades to ~${roseDim}, got ${lblSib.effA}`);
          } else {
            assert.ok(Math.abs(lblSib.effA - 0.42) < 0.03, `Night sibling fades to ~0.42, got ${lblSib.effA}`);
          }
          assert.ok(Math.abs(axisLbl.effA - 1.0) < 1e-3, 'structure axes hold 1.0 during focus');

          // Hand-off frame (cs[2].start + 1.45): Group B stays live without dark flash while Group A has smoothly dimmed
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

test('N2 Single-Dim Guarantee: ctx.alpha, ctx.dim, ctx.spot, defObj.*, and pState.effA never double-dim (0.35 Rose / 0.42 Night)', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true, withKatex: true });
  const ep = {
    id: 'n2-single-dim',
    autoLean: false,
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

  for (const [pal, expectedDim] of [['rose', Ink.riso.ROSE_FOCUS.dim], ['night', 0.42]]) {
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

test('T2-2: single-source POINT_PAUSE_SEC (1.3s), [pause point] parsing & overrides, and subCue sc.pause without dead holds', () => {
  const { Ink } = loadVideoEnv();
  assert.equal(Ink.video.POINT_PAUSE_SEC, 1.3);
  assert.equal(Ink.video.pointPauseSec, 1.3);
  assert.equal(Ink.video.DEFAULTS.pointPauseSec, 1.3);

  const mixed = 'Bare [pause] short [pause short] breath [pause breath] point [pause point] custom [pause 1.1] end.';
  const segs = Ink.video.parsePauseSegments(mixed);
  const pauseSegs = segs.filter((s) => s.kind === 'pause');
  assert.equal(pauseSegs.length, 5);
  assert.deepEqual(Array.from(pauseSegs, (s) => s.sec), [0.7, 0.7, 1.7, 1.3, 1.1]);
  assert.equal(pauseSegs[0].pauseKind, undefined);
  assert.equal(pauseSegs[3].pauseKind, 'point');
  assert.equal(Ink.video.stripPauseTags('Look [pause point] here [pause] now.'), 'Look here now.');

  const overrideSegs = Ink.video.parsePauseSegments('One [pause point] two [pause] three.', { pointPauseSec: 2.25 });
  const overridePauses = overrideSegs.filter((s) => s.kind === 'pause');
  assert.equal(overridePauses[0].sec, 2.25);
  assert.equal(overridePauses[0].pauseKind, 'point');
  assert.equal(overridePauses[1].sec, 0.7, 'bare [pause] stays 0.7s even when pointPauseSec is overridden');

  assert.equal(Ink.video.parsePauseSegments('[pause point]', { pointPauseSec: 0.01 })[0].sec, 0.1);
  assert.equal(Ink.video.parsePauseSegments('[pause point]', { pointPauseSec: 25 })[0].sec, 8.0);
  assert.equal(Ink.video.parsePauseSegments('[pause point]', { pointPauseSec: 'bad' })[0].sec, 1.3);

  const assets = {
    parts: {
      eq: { box: { x: 400, y: 300, w: 600, h: 160 }, draw() {} },
    },
  };
  const makeEp = (extra = {}) => ({
    id: 't2-2-ep',
    ...extra,
    scenes: [{
      id: 's01',
      initialParts: ['eq'],
      beats: [{
        id: 'b0',
        narration: 'Look at lambda [pause point] then weight squared.',
        subCues: [
          { at: 'clause:0', shot: 'lean', target: 'eq', pause: true },
          { at: 'clause:1', shot: 'walk', focus: 'eq:w', pause: 2.3 },
        ],
      }],
    }],
  });

  const regDefault = Ink.video.register(makeEp(), assets, null, { id: 't2-2-default' });
  assert.equal(regDefault.pointPauseSec, 1.3);
  assert.equal(regDefault.timeline.pointPauseSec, 1.3);
  assert.equal(Ink._meta['t2-2-default'].pointPauseSec, 1.3);
  assert.equal(regDefault.timeline.beats[0].pauses[0].sec, 1.3);
  assert.equal(regDefault.timeline.beats[0].pauses[0].kind, 'point');
  const pauseHolds = regDefault.holds.filter((h) => h.kind === 'pause');
  assert.equal(pauseHolds.length, 1, 'sc.pause must not insert extra silent dead holds');
  assert.equal(pauseHolds[0].pauseKind, 'point');
  assert.equal(regDefault.timeline.shotOps.length, 2);
  assert.equal(regDefault.timeline.shotOps[0].pauseSec, 1.3);
  assert.equal(regDefault.timeline.shotOps[1].pauseSec, 2.3);
  assert.equal(regDefault.timeline.focusOps[0].pauseSec, 1.3);
  assert.equal(regDefault.timeline.focusOps[1].pauseSec, 2.3);

  const tlAudio = Ink.video.compileTimeline(makeEp({ audio: { pointPauseSec: 2.0 } }), null);
  assert.equal(tlAudio.pointPauseSec, 2.0);
  assert.equal(tlAudio.beats[0].pauses[0].sec, 2.0);
  assert.equal(tlAudio.shotOps[0].pauseSec, 2.0);

  const tlEp = Ink.video.compileTimeline(makeEp({ pointPauseSec: 2.4, audio: { pointPauseSec: 2.0 } }), null);
  assert.equal(tlEp.pointPauseSec, 2.4);
  assert.equal(tlEp.beats[0].pauses[0].sec, 2.4);

  const tlOpts = Ink.video.compileTimeline(makeEp({ pointPauseSec: 2.4, audio: { pointPauseSec: 2.0 } }), null, { pointPauseSec: 1.1 });
  assert.equal(tlOpts.pointPauseSec, 1.1);
  assert.equal(tlOpts.beats[0].pauses[0].sec, 1.1);
  assert.equal(tlOpts.shotOps[0].pauseSec, 1.1);
});

test('T2-1: shot verbs choreography (center -> lean -> walk -> back -> cut), twins, beat-level shot, and unknown verb safety', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['titleLM', 'oldCard', 'eq', 'plot', 'pic2'],
    anchors: {
      titleLM: { x: 80, y: 60, w: 600, h: 60 },
      oldCard: { x: 140, y: 200, w: 400, h: 300 },
      eq: { x: 180, y: 180, w: 600, h: 160 },
      plot: { x: 1000, y: 200, w: 600, h: 420 },
      pic2: { x: 1120, y: 240, w: 540, h: 380 },
    },
    parts: {
      titleLM: { landmark: true, draw() {} },
      oldCard: { draw() {} },
      eq: { draw() {} },
      plot: { draw() {} },
      pic2: { draw() {} },
    },
  };

  const ep = {
    id: 't2-1-choreo',
    scenes: [{
      id: 's01',
      initialParts: ['titleLM', 'oldCard'],
      beats: [
        {
          id: 'b1',
          landmarks: ['titleLM'],
          narration: 'Look at old card first. [pause 0.4] Now bring the equation center stage alone. [pause 0.4] Lean onto lambda penalty closely. [pause 0.4] Walk to the squared weight and matching plot curve.',
          holds: { leadSec: 0.2, postSec: 2.0 },
          subCues: [
            { at: 'clause:0', focus: 'oldCard' },
            { at: 'clause:1', shot: 'center', target: 'eq' },
            { at: 'clause:2', shot: { verb: 'lean', target: 'eq:lambda', preset: 'detail' }, dur: 0.5 },
            { at: 'clause:3', shot: 'walk', focus: 'eq:w2', twins: ['plot:penalty'] },
          ],
        },
        {
          id: 'b2',
          narration: 'Still leaned in across the beat to check the error term. [pause 0.4] Step back wide while keeping error lit. [pause 0.4] Cut to the second picture now.',
          holds: { leadSec: 0.2, postSec: 2.0 },
          subCues: [
            { at: 'clause:0', shot: 'walk', focus: 'eq:err', twins: 'eq:err' },
            { at: 'clause:1', shot: 'back' },
            { at: 'clause:2', shot: 'cut', to: 'pic2', dur: 0.2 },
          ],
        },
      ],
    }],
  };

  const reg = Ink.video.register(ep, assets, null);
  const tl = reg.timeline;
  const resolved = { anchors: assets.anchors, parts: assets.parts, order: assets.order };

  assert.deepEqual(Array.from(tl.shotOps, (s) => s.verb), ['center', 'lean', 'walk', 'walk', 'back', 'cut']);

  const b1 = tl.beats[0];
  const b2 = tl.beats[1];

  // After center completes (at clause:1 start + 0.9s retire+breath + 0.9s enter -> check at clause:2 start - 0.15)
  const frCenter = Ink.video.evaluateFrame(tl, b1.clauses[2].start - 0.18, resolved, false, {});
  assert.equal(frCenter.partStates.oldCard.visible, false, 'center retires oldCard');
  assert.equal(frCenter.partStates.titleLM.visible, true, 'center preserves landmarks');
  assert.equal(frCenter.partStates.eq.visible, true, 'center shows eq');
  assert.equal(frCenter.partStates.eq.centered, true, 'center marks single target centered');
  assert.ok(Math.abs((180 + frCenter.partStates.eq.dx + 300) - 960) < 1e-3, 'centered eq X aligns with stage center 960');
  assert.ok(Math.abs((180 + frCenter.partStates.eq.dy + 80) - 540) < 1e-3, 'centered eq Y aligns with stage center 540');
  assert.equal(frCenter.activeFocusIds.length, 0, 'center releases stale focus on retired oldCard');
  assert.ok(Math.abs(frCenter.cam.scale - 1) < 1e-4, 'center leaves camera wide');

  // After lean completes (clause:2 start + 1.85s past W1 inSec=1.8s, before clause:3 attentionLead)
  const leanPeakT = b1.clauses[2].start + 1.85;
  const frLean = Ink.video.evaluateFrame(tl, leanPeakT, resolved, false, {});
  assert.ok(frLean.cam.scale >= 1.08, `lean zooms onto centered eq, got ${frLean.cam.scale}`);
  const projCenterX = frLean.cam.x + 960 * frLean.cam.scale;
  const projCenterY = frLean.cam.y + 540 * frLean.cam.scale;
  assert.ok(Math.abs(projCenterX - 960) < 1e-3 && Math.abs(projCenterY - 540) < 1e-3, 'lean frames centered eq optically');
  assert.ok(frLean.partStates.eq.focusWeights.lambda >= 0.99, 'lean lights eq:lambda');
  assert.ok(tl.cameraOps.some((op) => op.shotVerb === 'lean' && !op.isWide));
  assert.ok(tl.focusOps.some((op) => op.shotVerb === 'lean' && op.targets.includes('eq:lambda')));

  // After walk 1 settles (clause:3 + 1.85s): focus moves to eq:w2 + twin plot:penalty, camera does NOT move
  const walk1T = b1.clauses[3].start + 1.85;
  const frWalk1 = Ink.video.evaluateFrame(tl, walk1T, resolved, false, {});
  assert.ok(Math.abs(frWalk1.cam.scale - frLean.cam.scale) < 1e-6, 'walk does not alter camera scale');
  assert.ok(Math.abs(frWalk1.cam.x - frLean.cam.x) < 1e-6 && Math.abs(frWalk1.cam.y - frLean.cam.y) < 1e-6, 'walk does not pan camera');
  assert.ok(frWalk1.partStates.eq.focusWeights.w2 >= 0.99, 'walk shifts focus to eq:w2');
  assert.ok(frWalk1.partStates.plot.focusWeights.penalty >= 0.99, 'walk lights declared twin plot:penalty');
  assert.ok((frWalk1.partStates.eq.focusWeights.lambda || 0) < 0.05, 'previous key eq:lambda fades off');
  const walk1FocusOp = tl.focusOps.find((op) => op.shotVerb === 'walk' && op.targets.includes('eq:w2'));
  assert.deepEqual([...walk1FocusOp.twins], ['plot:penalty']);

  // Beat 2 walk 2: camera holds leaned pose across beat boundary, deduplicates focus+twins
  const walk2T = b2.clauses[0].start + 1.85;
  const frWalk2 = Ink.video.evaluateFrame(tl, walk2T, resolved, false, {});
  assert.ok(Math.abs(frWalk2.cam.scale - frLean.cam.scale) < 1e-6, 'lean holds across beat boundary through walk');
  assert.ok(frWalk2.partStates.eq.focusWeights.err >= 0.99);
  const walk2FocusOp = tl.focusOps.find((op) => op.shotVerb === 'walk' && op.targets.includes('eq:err'));
  assert.deepEqual([...walk2FocusOp.targets], ['eq:err']);
  assert.deepEqual([...walk2FocusOp.twins], ['eq:err']);

  // Back: pulls camera wide while KEEPING eq:err lit!
  const backT = b2.clauses[2].start - 0.18;
  const frBack = Ink.video.evaluateFrame(tl, backT, resolved, false, {});
  assert.ok(Math.abs(frBack.cam.scale - 1) < 1e-4 && frBack.cam.active === false, 'back pulls camera back to wide');
  assert.deepEqual([...frBack.activeFocusIds], ['eq:err'], 'back keeps previously lit piece lit');
  assert.ok(frBack.partStates.eq.focusWeights.err >= 0.99);

  // Cut: swaps eq out for pic2 at authored layout, keeps landmark, resets stale focus
  const cutT = b2.end - 0.2;
  const frCut = Ink.video.evaluateFrame(tl, cutT, resolved, false, {});
  assert.equal(frCut.partStates.eq.visible, false, 'cut retires eq');
  assert.equal(frCut.partStates.pic2.visible, true, 'cut reveals pic2');
  assert.equal(frCut.partStates.pic2.centered, false, 'cut places pic2 at authored coordinates');
  assert.equal(frCut.partStates.pic2.dx, 0);
  assert.equal(frCut.partStates.pic2.dy, 0);
  assert.equal(frCut.partStates.titleLM.visible, true, 'cut preserves landmarks');
  assert.equal(frCut.activeFocusIds.length, 0, 'cut releases stale focus on retired eq');

  // Back with release:true (>= 4.2s before next focus) releases focus; direct lean -> cut resets camera wide
  const tlBackRelease = Ink.video.compileTimeline({
    id: 't2-1-back-rel',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'pic2'],
      beats: [{
        id: 'b0',
        narration: 'Lean in. [pause 0.2] Back and release.',
        durSec: 9.0,
        subCues: [
          { at: 0.0, shot: 'lean', target: 'eq:a', dur: 0.5 },
          { at: 2.0, shot: 'back', release: true, dur: 0.5 },
          { at: 7.0, shot: 'walk', focus: 'pic2' },
        ],
      }],
    }],
  }, null);
  const frRel = Ink.video.evaluateFrame(tlBackRelease, 4.6, resolved, false, {});
  assert.ok(Math.abs(frRel.cam.scale - 1) < 1e-4);
  assert.equal(frRel.activeFocusIds.length, 0);

  const tlLeanCut = Ink.video.compileTimeline({
    id: 't2-1-lean-cut',
    scenes: [{
      id: 's01',
      initialParts: ['eq'],
      beats: [{
        id: 'b0',
        narration: 'Lean in. [pause 0.2] Direct cut to pic2 and back.',
        durSec: 8.0,
        subCues: [
          { at: 0.0, shot: 'lean', target: 'eq:a', dur: 0.5 },
          { at: 2.0, shot: 'cut', to: 'pic2', dur: 0, returnAt: 4.0 },
        ],
      }],
    }],
  }, null);
  const frDirectCut = Ink.video.evaluateFrame(tlLeanCut, 2.05, resolved, false, {});
  assert.ok(Math.abs(frDirectCut.cam.scale - 1) < 1e-4, 'direct lean -> cut resets camera to wide');
  assert.equal(frDirectCut.partStates.pic2.visible, true);
  assert.equal(frDirectCut.partStates.eq.visible, false);
  const frReturned = Ink.video.evaluateFrame(tlLeanCut, 4.5, resolved, false, {});
  assert.equal(frReturned.partStates.eq.visible, true, 'cut returnAt restores prior part');
  assert.equal(frReturned.partStates.pic2.visible, false, 'cut returnAt retires cutaway part');

  // Beat-level shot, standalone twins, and unknown shot verb safety
  const tlBeatShot = Ink.video.compileTimeline({
    id: 't2-1-beat-shot',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'plot'],
      beats: [
        {
          id: 'b0',
          shot: 'lean',
          target: 'eq:a',
          dur: 12,
          subCues: [
            { at: 1.0, focus: 'eq:b', twins: ['plot:b', 'eq:b'] },
            { at: 2.0, shot: '  UNKNOWN_VERB  ', target: 'eq' },
          ],
        },
      ],
    }],
  }, null);
  assert.equal(tlBeatShot.shotOps.length, 1, 'unknown shot verb ignored safely');
  assert.equal(tlBeatShot.shotOps[0].verb, 'lean');
  assert.ok(tlBeatShot.cameraOps[0].t1 - tlBeatShot.cameraOps[0].t0 <= 1.35, 'beat.dur is not treated as camera push duration');
  const twinFocusOp = tlBeatShot.focusOps.find((op) => op.targets.includes('eq:b'));
  assert.deepEqual([...twinFocusOp.targets], ['eq:b', 'plot:b']);
  assert.deepEqual([...twinFocusOp.twins], ['plot:b', 'eq:b']);
});

test('T2-5: resolved-scale no-op zoom helpers (Ink.cue & Ink.video resolveZoomScale / checkNoopZoom)', () => {
  const { Ink } = loadVideoEnv();
  assert.equal(Ink.cue.NOOP_ZOOM_MIN_SCALE, 1.08);
  assert.equal(Ink.video.NOOP_ZOOM_MIN_SCALE, 1.08);

  const nearFullObj = { x: 100, y: 140, w: 1720, h: 800 };
  const nearFullArr = [100, 140, 1720, 800];
  for (const box of [nearFullObj, nearFullArr]) {
    const rCue = Ink.cue.resolveZoomScale(box);
    const rVid = Ink.video.resolveZoomScale(box);
    const chk = Ink.video.checkNoopZoom(box);
    assert.equal(rCue.scale, 1);
    assert.equal(rCue.minScale, 1.08);
    assert.equal(rCue.isNoop, true);
    assert.equal(rVid.scale, 1);
    assert.equal(rVid.isNoop, true);
    assert.equal(chk.ok, false);
    assert.equal(chk.isNoop, true);
  }

  const compactObj = { x: 520, y: 120, w: 680, h: 140 };
  const compactArr = [520, 120, 680, 140];
  for (const box of [compactObj, compactArr]) {
    const rCue = Ink.cue.resolveZoomScale(box);
    const chk = Ink.video.checkNoopZoom(box);
    assert.ok(rCue.scale >= 1.08, `compact equation box zooms >= 1.08, got ${rCue.scale}`);
    assert.equal(rCue.isNoop, false);
    assert.equal(chk.ok, true);
    assert.equal(chk.isNoop, false);
  }

  // Respects opts.preset, opts.zoom, opts.minScale, and invalid inputs
  const mediumBox = { x: 300, y: 200, w: 720, h: 420 };
  const rPush = Ink.video.resolveZoomScale(mediumBox, { preset: 'push' });
  const rDetail = Ink.video.resolveZoomScale(mediumBox, { preset: 'detail' });
  assert.ok(rDetail.scale > rPush.scale, 'preset:detail resolves deeper scale than preset:push');
  const rZoom = Ink.video.resolveZoomScale(compactObj, { zoom: 1.5 });
  assert.ok(Math.abs(rZoom.scale - 1.5) < 1e-6);
  const rHighMin = Ink.video.checkNoopZoom(compactObj, { zoom: 1.4, minScale: 1.6 });
  assert.equal(rHighMin.ok, false);
  assert.equal(rHighMin.isNoop, true);
  assert.equal(rHighMin.minScale, 1.6);
  const rBadMin = Ink.video.resolveZoomScale(compactObj, { minScale: 'nope' });
  assert.equal(rBadMin.minScale, 1.08);
  const rDegenerate = Ink.video.checkNoopZoom({ x: 0, y: 0, w: 0, h: 0 });
  assert.equal(rDegenerate.scale, 1);
  assert.equal(rDegenerate.isNoop, true);
  assert.equal(rDegenerate.ok, false);
});

test('Fix Pass 1 BLOCKING #1: voiced cuesData pauseKind preserved on beat.pauses and timeline.holds', () => {
  const { Ink } = loadVideoEnv();
  const ep = {
    id: 'voiced-pausekind',
    scenes: [{
      id: 's01',
      beats: [
        { id: 'b0', narration: 'First [pause point] and second [pause].' },
        { id: 'b1', narration: 'Third [pause point].' },
      ],
    }],
  };
  const cuesData = {
    beats: {
      b0: {
        durSec: 6.0,
        leadSec: 0.4,
        holdSec: 1.5,
        clauses: [
          { index: 0, text: 'First', beatStartSec: 0, beatEndSec: 1.0 },
          { index: 1, text: 'and second', beatStartSec: 2.5, beatEndSec: 3.0 },
        ],
        pauses: [
          { index: 0, sec: 1.5, beatStartSec: 1.0, beatEndSec: 2.5, pauseKind: 'point' },
          { index: 1, sec: 0.7, beatStartSec: 3.0, beatEndSec: 3.7 },
        ],
      },
      b1: {
        durSec: 5.0,
        leadSec: 0.3,
        holdSec: 1.5,
        clauses: [{ index: 0, text: 'Third', beatStartSec: 0, beatEndSec: 0.8 }],
        pauses: [
          { index: 0, sec: 1.8, beatStartSec: 0.8, beatEndSec: 2.6, kind: 'point', pauseKind: 'point' },
        ],
      },
    },
  };
  const reg = Ink.video.register(ep, { anchors: {}, parts: {} }, cuesData);
  assert.equal(reg.timeline.beats[0].pauses[0].kind, 'point');
  assert.equal(reg.timeline.beats[0].pauses[1].kind, undefined);
  assert.equal(reg.timeline.beats[1].pauses[0].kind, 'point');
  assert.equal(reg.beats[0].pauses[0].kind, 'point');
  assert.equal(reg.beats[1].pauses[0].kind, 'point');
  const pauseHolds = reg.holds.filter((h) => h.kind === 'pause');
  assert.equal(pauseHolds.length, 3);
  assert.equal(pauseHolds[0].pauseKind, 'point');
  assert.equal(pauseHolds[1].pauseKind, undefined);
  assert.equal(pauseHolds[2].pauseKind, 'point');
});

test('Fix Pass 1 BLOCKING #2: chronological pending-returns queue for cut returnAt and emitCameraPush returnAt', () => {
  const { Ink } = loadVideoEnv();
  const baseAssets = {
    order: ['titleLM', 'eq', 'plot', 'pic2'],
    anchors: {
      titleLM: { x: 80, y: 60, w: 500, h: 60 },
      eq: { x: 160, y: 180, w: 540, h: 180 },
      plot: { x: 1000, y: 180, w: 600, h: 420 },
      pic2: { x: 980, y: 200, w: 520, h: 320 },
    },
    parts: {
      titleLM: { landmark: true, draw() {} },
      eq: { draw() {} },
      plot: { draw() {} },
      pic2: { draw() {} },
    },
  };

  // A. lean -> cut(returnAt) with intervening walk & lean, and multi-beat holdAcrossBeats preservation
  const tlIntervene = Ink.video.compileTimeline({
    id: 'cut-intervene',
    scenes: [{
      id: 's01',
      initialParts: ['titleLM', 'eq'],
      beats: [
        {
          id: 'b0',
          landmarks: ['titleLM'],
          durSec: 8.0,
          subCues: [
            { at: 0.0, shot: 'lean', target: 'eq', dur: 0.4 },
            { at: 1.5, shot: 'cut', to: 'pic2', dur: 0, returnAt: 4.5 },
            { at: 2.5, shot: 'walk', focus: 'pic2:bar' },
            { at: 3.0, shot: 'lean', target: 'pic2:bar', dur: 0.4 },
          ],
        },
        {
          id: 'b1',
          durSec: 4.0,
          subCues: [{ at: 0.2, shot: 'walk', focus: 'eq' }],
        },
      ],
    }],
  }, null);
  const frWalk = Ink.video.evaluateFrame(tlIntervene, 2.7, baseAssets, false, {});
  assert.equal(frWalk.partStates.pic2.visible, true);
  assert.equal(frWalk.partStates.eq.visible, false);
  assert.deepEqual([...frWalk.activeFocusIds], ['pic2:bar']);
  const frSubLean = Ink.video.evaluateFrame(tlIntervene, 3.6, baseAssets, false, {});
  assert.ok(frSubLean.cam.scale >= 1.08 && frSubLean.camTarget === 'pic2', 'intervening lean zooms cutaway part');
  const frAfterRet = Ink.video.evaluateFrame(tlIntervene, 5.8, baseAssets, false, {});
  assert.equal(frAfterRet.partStates.pic2.visible, false, 'cutaway part retired at returnAt');
  assert.equal(frAfterRet.partStates.eq.visible, true, 'pre-cut part restored at returnAt');
  assert.equal(frAfterRet.activeFocusIds.length, 0, 'intervening cutaway walk focus released at returnAt');
  assert.ok(frAfterRet.cam.scale >= 1.08 && frAfterRet.camTarget === 'eq', 'camera returns to pre-cut lean on eq');
  const frNextBeat = Ink.video.evaluateFrame(tlIntervene, 8.3, baseAssets, false, {});
  assert.ok(frNextBeat.cam.scale >= 1.08 && frNextBeat.camTarget === 'eq', 'restored lean holdsAcrossBeats into b1');

  // B. cut onto already-visible part & landmark with returnAt never retires them
  const tlAlreadyVis = Ink.video.compileTimeline({
    id: 'cut-already-vis',
    scenes: [{
      id: 's01',
      initialParts: ['titleLM', 'eq', 'plot'],
      beats: [{
        id: 'b0',
        landmarks: ['titleLM'],
        durSec: 6.0,
        subCues: [{ at: 1.0, shot: 'cut', to: ['plot', 'titleLM'], dur: 0, returnAt: 3.0 }],
      }],
    }],
  }, null);
  const frMidCut = Ink.video.evaluateFrame(tlAlreadyVis, 2.0, baseAssets, false, {});
  assert.equal(frMidCut.partStates.eq.visible, false);
  assert.equal(frMidCut.partStates.plot.visible, true);
  assert.equal(frMidCut.partStates.titleLM.visible, true);
  const frPostCut = Ink.video.evaluateFrame(tlAlreadyVis, 4.0, baseAssets, false, {});
  assert.equal(frPostCut.partStates.eq.visible, true);
  assert.equal(frPostCut.partStates.plot.visible, true, 'already-visible plot never retired at returnAt');
  assert.equal(frPostCut.partStates.titleLM.visible, true, 'landmark never retired at returnAt');

  // C. centered part cut -> returnAt restores centered: true
  const tlCenteredCut = Ink.video.compileTimeline({
    id: 'cut-centered-ret',
    scenes: [{
      id: 's01',
      beats: [{
        id: 'b0',
        durSec: 6.0,
        subCues: [
          { at: 0.0, shot: 'center', target: 'eq' },
          { at: 1.0, shot: 'cut', to: 'pic2', dur: 0, returnAt: 3.0 },
        ],
      }],
    }],
  }, null);
  const frRestoredCenter = Ink.video.evaluateFrame(tlCenteredCut, 3.8, baseAssets, false, {});
  assert.equal(frRestoredCenter.partStates.eq.visible, true);
  assert.equal(frRestoredCenter.partStates.eq.centered, true, 'restored part preserves centered: true');
  assert.ok(Math.abs((160 + frRestoredCenter.partStates.eq.dx + 270) - 960) < 1e-3);

  // D. bare { shot: 'cut' } without target leaves active parts intact
  const tlBareCut = Ink.video.compileTimeline({
    id: 'bare-cut',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'plot'],
      beats: [{ id: 'b0', durSec: 4.0, subCues: [{ at: 1.0, shot: 'cut' }] }],
    }],
  }, null);
  const frBare = Ink.video.evaluateFrame(tlBareCut, 2.0, baseAssets, false, {});
  assert.equal(frBare.partStates.eq.visible, true);
  assert.equal(frBare.partStates.plot.visible, true);

  // E. nested camera.returnAt on cut emits single clean pullback (no duplicate push returnAt)
  const tlNestedRet = Ink.video.compileTimeline({
    id: 'nested-cam-ret',
    scenes: [{
      id: 's01',
      initialParts: ['eq'],
      beats: [{
        id: 'b0',
        durSec: 6.0,
        subCues: [{ at: 1.0, shot: 'cut', to: 'pic2', dur: 0, camera: { target: 'pic2', zoom: 1.4, returnAt: 3.5 } }],
      }],
    }],
  }, null);
  const cutWideOps = tlNestedRet.cameraOps.filter((op) => op.isWide && op.t0 >= 3.4);
  assert.equal(cutWideOps.length, 1, 'nested camera.returnAt stripped so cut owns single return');

  // F. emitCameraPush returnAt scheduled chronologically & invalid returnAt <= tStart ignored
  const tlPushRet = Ink.video.compileTimeline({
    id: 'push-ret-queue',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'plot'],
      beats: [
        {
          id: 'b0',
          durSec: 6.0,
          subCues: [
            { at: 1.0, camera: { target: 'eq', returnAt: 3.5, holdAcrossBeats: true } },
            { at: 2.0, focus: 'eq:a' },
          ],
        },
        {
          id: 'b1',
          durSec: 4.0,
          subCues: [
            { at: 1.0, camera: { target: 'plot', returnAt: 0 } },
          ],
        },
        {
          id: 'b2',
          durSec: 3.0,
        },
      ],
    }],
  }, null);
  assert.ok(Ink.video.evaluateFrame(tlPushRet, 2.5, baseAssets, false, {}).cam.scale >= 1.08);
  assert.ok(Math.abs(Ink.video.evaluateFrame(tlPushRet, 5.2, baseAssets, false, {}).cam.scale - 1) < 1e-4);
  const badRetWide = tlPushRet.cameraOps.find((op) => op.t0 < 10.0 && op.isWide && op.from && op.from.target === 'plot');
  assert.equal(badRetWide, undefined, 'returnAt <= tStart must not emit invalid pullback');
  assert.ok(Ink.video.evaluateFrame(tlPushRet, 8.5, baseAssets, false, {}).cam.scale >= 1.08, 'b1 push remains zoomed until beat end');
});

test('Fix Pass 1 BLOCKING #3: centered part lean -> cut frame-1 camera pullback has zero teleport jump', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['eq', 'pic2'],
    anchors: {
      eq: { x: 140, y: 160, w: 500, h: 160 },
      pic2: { x: 1000, y: 200, w: 520, h: 320 },
    },
    parts: { eq: { draw() {} }, pic2: { draw() {} } },
  };
  const tl = Ink.video.compileTimeline({
    id: 'center-lean-cut-smooth',
    scenes: [{
      id: 's01',
      beats: [{
        id: 'b0',
        durSec: 5.0,
        subCues: [
          { at: 0.0, shot: 'center', target: 'eq' },
          { at: 0.5, shot: 'lean', target: 'eq', dur: 0.4 },
          { at: 2.0, shot: 'cut', to: 'pic2', retireDur: 0.4, enterDur: 0.4, dur: 0.8 },
        ],
      }],
    }],
  }, null);
  const frPre = Ink.video.evaluateFrame(tl, 1.98, assets, false, {});
  const frF1 = Ink.video.evaluateFrame(tl, 2.02, assets, false, {});
  const frMidRetire = Ink.video.evaluateFrame(tl, 2.25, assets, false, {});
  const frRetiredPull = Ink.video.evaluateFrame(tl, 2.45, assets, false, {});
  const frDone = Ink.video.evaluateFrame(tl, 2.85, assets, false, {});

  assert.ok(frF1.partStates.eq.retireP > 0 && !frF1.partStates.eq.retired);
  assert.equal(frRetiredPull.partStates.eq.retired, true);
  assert.ok(frRetiredPull.cam.scale > 1.02, 'camera still pulling wide after retire finishes');

  const frames = [frPre, frF1, frMidRetire, frRetiredPull, frDone];
  for (let i = 0; i < frames.length; i++) {
    assert.ok(Math.abs(frames[i].cam.cx - 960) < 1e-2, `sample ${i}: cam.cx remains centered at 960, got ${frames[i].cam.cx}`);
    assert.ok(Math.abs(frames[i].cam.cy - 540) < 1e-2, `sample ${i}: cam.cy remains centered at 540, got ${frames[i].cam.cy}`);
    if (i > 0) {
      assert.ok(frames[i].cam.scale <= frames[i - 1].cam.scale + 1e-6, 'scale pulls out monotonically');
    }
  }
  assert.ok(Math.abs(frDone.cam.scale - 1) < 1e-4);
});

test('Fix Pass 1 MAJOR #4: multi-scene lean holds within scene and resets wide + uncentered on scene boundary', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['eq', 'plot'],
    anchors: {
      eq: { x: 180, y: 180, w: 500, h: 160 },
      plot: { x: 1000, y: 200, w: 600, h: 400 },
    },
    parts: { eq: { draw() {} }, plot: { draw() {} } },
  };
  const makeMultiEp = (holdAcrossScenes) => ({
    id: 'multi-scene-lean',
    scenes: [
      {
        id: 's01',
        beats: [
          {
            id: 'b1',
            durSec: 4.0,
            subCues: [
              { at: 0.0, shot: 'center', target: 'eq' },
              { at: 0.4, shot: 'lean', target: 'eq', dur: 0.4, ...(holdAcrossScenes ? { holdAcrossScenes: true } : {}) },
            ],
          },
          {
            id: 'b2',
            durSec: 3.0,
            subCues: [{ at: 0.2, shot: 'walk', focus: 'eq:w' }],
          },
        ],
      },
      {
        id: 's02',
        initialParts: ['plot'],
        beats: [{ id: 'b3', durSec: 4.0 }],
      },
    ],
  });

  const tlDefault = Ink.video.compileTimeline(makeMultiEp(false), null);
  assert.ok(Ink.video.evaluateFrame(tlDefault, 4.5, assets, false, {}).cam.scale >= 1.08, 'lean holds across beats inside s01');
  const frS2 = Ink.video.evaluateFrame(tlDefault, 7.05, assets, false, {});
  assert.ok(Math.abs(frS2.cam.scale - 1) < 1e-4, 'scene boundary resets camera to wide');
  assert.equal(frS2.partStates.eq.centered, false, 'scene boundary uncenters prior scene part');
  assert.equal(frS2.partStates.eq.dx, 0);
  assert.equal(frS2.partStates.eq.dy, 0);

  const tlOptIn = Ink.video.compileTimeline(makeMultiEp(true), null);
  assert.ok(Ink.video.evaluateFrame(tlOptIn, 7.05, assets, false, {}).cam.scale >= 1.08, 'holdAcrossScenes: true preserves zoom');
});

test('Fix Pass 1 MAJOR #5: pointPauseSec and resolveZoomScale / cameraForBox validation parity', () => {
  const { Ink } = loadVideoEnv();
  const makeEp = (extra = {}) => ({
    id: 'pause-val-parity',
    ...extra,
    scenes: [{
      id: 's01',
      beats: [{
        id: 'b0',
        narration: 'Look [pause point] here.',
        subCues: [
          { at: 0.2, shot: 'walk', focus: 'eq', pause: 0 },
          { at: 0.5, shot: 'walk', focus: 'eq', pause: -1 },
          { at: 0.8, shot: 'walk', focus: 'eq', pause: '   ' },
        ],
      }],
    }],
  });

  for (const bad of [0, -1, false, true, '   ', 'nope']) {
    const tl = Ink.video.compileTimeline(
      makeEp({ pointPauseSec: 2.3, audio: { pointPauseSec: 1.9 } }),
      null,
      { pointPauseSec: bad }
    );
    assert.equal(tl.pointPauseSec, 2.3, `invalid opts.pointPauseSec=${JSON.stringify(bad)} falls back to episode.pointPauseSec`);
    assert.equal(tl.shotOps[0].pauseSec, null);
    assert.equal(tl.shotOps[1].pauseSec, null);
    assert.equal(tl.shotOps[2].pauseSec, null);
  }
  const tlFallback15 = Ink.video.compileTimeline(
    makeEp({ pointPauseSec: false, audio: { pointPauseSec: 0 } }),
    null,
    { pointPauseSec: -2 }
  );
  assert.equal(tlFallback15.pointPauseSec, 1.3);

  const box = { x: 520, y: 120, w: 680, h: 140 };
  for (const badMin of [0, -1, false, true, '   ', NaN]) {
    const r = Ink.cue.resolveZoomScale(box, { minScale: badMin });
    assert.equal(r.minScale, 1.08, `invalid minScale=${JSON.stringify(badMin)} defaults to 1.08`);
    assert.equal(r.valid, true);
    assert.equal(r.isNoop, false);
  }
  for (const badPad of ['nope', false, true, '']) {
    const r = Ink.video.resolveZoomScale(box, { pad: badPad });
    assert.ok(Number.isFinite(r.scale) && r.scale >= 1.08, `invalid pad=${JSON.stringify(badPad)} falls back cleanly`);
  }
  for (const badBox of [null, {}, { x: 0, y: 0, w: 0, h: 0 }]) {
    const r = Ink.cue.resolveZoomScale(badBox);
    assert.equal(r.valid, false);
    assert.equal(r.isNoop, true);
    assert.equal(r.scale, 1);
  }
});

test('Fix Pass 1 MAJOR #6 & MINOR #15: array/circle anchors and non-string shot.frame resolution', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['arrPart', 'circPart'],
    anchors: {
      arrPart: [120, 140, 420, 180],
      circPart: { cx: 400, cy: 320, r: 90 },
    },
    parts: {
      arrPart: { draw() {} },
      circPart: { draw() {} },
    },
  };
  const tl = Ink.video.compileTimeline({
    id: 'anchors-and-frames',
    scenes: [{
      id: 's01',
      initialParts: ['arrPart', 'circPart'],
      beats: [{
        id: 'b0',
        durSec: 10.0,
        subCues: [
          { at: 0.0, shot: 'lean', target: 'arrPart', dur: 0.4 },
          { at: 2.0, shot: 'lean', target: 'circPart', dur: 0.4 },
          { at: 4.0, shot: 'lean', target: 'arrPart', frame: [120, 140, 420, 180], dur: 0.4 },
          { at: 6.0, shot: 'lean', target: 'arrPart', frame: { x: 120, y: 140, w: 420, h: 180 }, dur: 0.4 },
          { at: 8.0, shot: 'lean', target: 'arrPart', frame: { box: [120, 140, 420, 180], pad: 20, zoom: 1.5 }, dur: 0.4 },
        ],
      }],
    }],
  }, null);

  for (const tCheck of [0.6, 2.6, 4.6, 6.6, 8.6]) {
    const fr = Ink.video.evaluateFrame(tl, tCheck, assets, false, {});
    assert.ok(fr.cam.scale >= 1.25, `t=${tCheck}: camera zooms onto array/circle/frame box, got ${fr.cam.scale}`);
  }
  assert.ok(Math.abs(Ink.video.evaluateFrame(tl, 8.6, assets, false, {}).cam.scale - 1.5) < 1e-4);
  assert.equal(tl.shotOps.some((s) => typeof s.camTarget === 'string' && s.camTarget.includes('[object')), false);
});

test('Fix Pass 1 MAJOR #7: layoutOnly center/uncenter preserves enterP === 1 on already-visible parts', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['eq', 'plot'],
    anchors: {
      eq: { x: 180, y: 180, w: 600, h: 160 },
      plot: { x: 1000, y: 200, w: 600, h: 400 },
    },
    parts: { eq: { draw() {} }, plot: { draw() {} } },
  };
  const tl = Ink.video.compileTimeline({
    id: 'layout-only-enterp',
    scenes: [{
      id: 's01',
      initialParts: ['eq'],
      beats: [{
        id: 'b0',
        durSec: 4.0,
        subCues: [
          { at: 1.0, shot: 'center', target: 'eq', dur: 0.6 },
          { at: 2.5, reveal: 'plot', enterDur: 0.6 },
        ],
      }],
    }],
  }, null);

  for (const tCheck of [1.15, 1.35, 2.65, 2.85]) {
    const fr = Ink.video.evaluateFrame(tl, tCheck, assets, false, {});
    assert.equal(fr.partStates.eq.enterP, 1, `t=${tCheck}: layoutOnly must not reset enterP from 1`);
  }
  const frMidCenter = Ink.video.evaluateFrame(tl, 1.3, assets, false, {});
  assert.ok(frMidCenter.partStates.eq.dx > 10 && frMidCenter.partStates.eq.dx < 470, 'dx smoothly animates during layoutOnly center');
});

test('Fix Pass 1 MAJOR #8: centered parts align frame.camAnchors, Layer 6 R3 bracket/tag, ponder/think, and Ink.cue.overlay', () => {
  const { Ink } = loadVideoEnv({ withDom: true });
  const assets = {
    order: ['eq'],
    anchors: { eq: { x: 180, y: 180, w: 600, h: 160 } },
    parts: {
      eq: {
        box: { x: 180, y: 180, w: 600, h: 160 },
        draw(S) { S.rect(180, 180, 600, 160, { c: 'ink' }); },
      },
    },
  };
  const reg = Ink.video.register({
    id: 'centered-overlays',
    scenes: [{
      id: 's01',
      beats: [{
        id: 'b0',
        durSec: 4.0,
        subCues: [{
          at: 0.0,
          shot: 'center',
          target: 'eq',
          rejected: { id: 'eq', tag: 'BAD' },
          think: { target: 'eq', prompt: 'Check centered?' },
          cues: [['mark', 'eq', 'box']],
        }],
      }],
    }],
  }, assets, null);

  const rec = makeCallRecorder();
  reg.scene.draw(rec.S, 1.5);
  const fr = reg.getLastFrame();
  assert.deepEqual({ ...fr.camAnchors.eq }, { x: 660, y: 460, w: 600, h: 160 });
  assert.deepEqual({ ...fr.shiftedAnchors.eq }, { x: 660, y: 460, w: 600, h: 160 });

  const rejCall = rec.calls.find((c) => c.m === 'rejectMark' && c.opts && c.opts.id === 'eq');
  assert.ok(rejCall, 'Layer 6 R3 rejectMark emitted for centered eq');
  assert.equal(rejCall.opts.rejectNote, 'BAD');
  assert.deepEqual({ ...rejCall.box }, { x: 660, y: 460, w: 600, h: 160 });
  const strikeLines = rec.calls.filter((c) => c.m === 'line' && c.opts && c.opts.role === 'strike');
  assert.equal(strikeLines.length, 0, 'legacy strike lines purged in W2');
  const ponderCard = rec.calls.find((c) => c.m === 'poly' && c.opts && c.opts.c === 'c1' && c.opts.fc === 'paper' && c.opts.pen === '4b');
  assert.ok(ponderCard && Array.isArray(ponderCard.pts) && ponderCard.pts.length >= 10, 'Q-B index card rendered for centered camAnchors.eq');
  const cardXs = ponderCard.pts.map((pt) => pt[0]);
  const cardYs = ponderCard.pts.map((pt) => pt[1]);
  assert.ok(Math.abs((Math.min(...cardXs) + Math.max(...cardXs)) * 0.5 - 960) < 3, 'Q-B index card X aligns with centered camAnchors.eq');
  assert.ok(Math.abs((Math.min(...cardYs) + Math.max(...cardYs)) * 0.5 - 540) < 3, 'Q-B index card Y aligns with centered camAnchors.eq');
  const ponderLabels = rec.calls.filter((c) => c.m === 'label' && c.opts && c.opts.font === 'hand' && c.opts.anchor === 'start');
  assert.equal(ponderLabels.map((c) => c.str).join(' '), 'Check centered?', 'Q-B prompt renders untruncated across wrapped lines');
  assert.ok(ponderLabels.every((l) => l.x >= Math.min(...cardXs) && l.x <= Math.max(...cardXs)), 'Q-B prompt lines sit inside centered card');
  const markPath = rec.calls.find((c) => c.m === 'path' && c.opts && c.opts.c === 'c3' && c.opts.closed === true && Array.isArray(c.pts) && c.pts.length > 4);
  assert.ok(markPath, 'Ink.cue.overlay mark emits closed c3 path');
  const markXs = markPath.pts.map((pt) => pt[0]);
  const markYs = markPath.pts.map((pt) => pt[1]);
  assert.ok(Math.abs((Math.min(...markXs) + Math.max(...markXs)) * 0.5 - 960) < 2, 'Ink.cue.overlay mark X aligns with centered camAnchors.eq');
  assert.ok(Math.abs((Math.min(...markYs) + Math.max(...markYs)) * 0.5 - 540) < 2, 'Ink.cue.overlay mark Y aligns with centered camAnchors.eq');
});

test('Fix Pass 1 MAJOR #9 & MINOR #10-#14: shot interactions, beat forwarding, center stale focus, guards, and twins consistency', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['titleLM', 'oldCard', 'eq', 'plot', 'badge'],
    anchors: {
      titleLM: { x: 80, y: 60, w: 500, h: 60 },
      oldCard: { x: 140, y: 200, w: 400, h: 200 },
      eq: { x: 180, y: 180, w: 600, h: 160 },
      plot: { x: 1000, y: 200, w: 500, h: 320 },
      badge: { x: 1450, y: 80, w: 300, h: 100 },
    },
    parts: {
      titleLM: { landmark: true, draw() {} },
      oldCard: { draw() {} },
      eq: { draw() {} },
      plot: { draw() {} },
      badge: { draw() {} },
    },
  };

  // MAJOR #9: walk + spotlight, center + reveal (no duplicate show), back + twins union
  const tl9 = Ink.video.compileTimeline({
    id: 'shot-interactions',
    scenes: [{
      id: 's01',
      initialParts: ['titleLM', 'oldCard'],
      beats: [{
        id: 'b0',
        landmarks: ['titleLM'],
        durSec: 8.0,
        subCues: [
          { at: 0.0, shot: 'center', target: 'eq', reveal: ['badge', 'eq'], dur: 0.2, retireDur: 0.1, breathSec: 0, enterDur: 0.1 },
          { at: 1.5, shot: 'walk', spotlight: 'eq:w2' },
          { at: 3.0, shot: 'walk', spotlight: { target: 'eq:w3', twins: ['plot:w3'], dim: 0.35 } },
          { at: 4.5, shot: 'back', twins: ['plot:extra'] },
        ],
      }],
    }],
  }, null);
  const frAfterCenter = Ink.video.evaluateFrame(tl9, 0.5, assets, false, {});
  assert.equal(frAfterCenter.partStates.oldCard.visible, false);
  assert.equal(frAfterCenter.partStates.eq.centered, true);
  assert.equal(frAfterCenter.partStates.badge.visible, true, 'center + reveal shows badge');
  assert.equal(tl9.partOps.eq.filter((op) => op.type === 'show').length, 1, 'no duplicate show op when eq is in both target and reveal');
  assert.deepEqual([...Ink.video.evaluateFrame(tl9, 1.6, assets, false, {}).activeFocusIds], ['eq:w2']);
  const walkObjFocus = tl9.focusOps.find((op) => op.targets.includes('eq:w3'));
  assert.deepEqual([...walkObjFocus.targets], ['eq:w3', 'plot:w3']);
  assert.equal(walkObjFocus.spotDim, 0.35);
  assert.deepEqual([...Ink.video.evaluateFrame(tl9, 4.6, assets, false, {}).activeFocusIds], ['eq:w3', 'plot:w3', 'plot:extra']);

  // MINOR #10: beat-level b.shot forwards dim, retireDur, breathSec, enterDur, center while excluding b.dur
  const tl10 = Ink.video.compileTimeline({
    id: 'beat-shot-forward',
    scenes: [{
      id: 's01',
      initialParts: ['oldCard'],
      beats: [{
        id: 'b0',
        shot: 'center',
        target: 'eq',
        focus: 'eq',
        dim: 0.33,
        retireDur: 0.2,
        breathSec: 0.1,
        enterDur: 0.25,
        center: false,
        dur: 15,
      }],
    }],
  }, null);
  assert.equal(tl10.focusOps[0].spotDim, 0.33);
  assert.equal(tl10.partOps.oldCard[1].t1, 0.2);
  assert.equal(tl10.partOps.eq[0].t0, 0.3);
  assert.equal(tl10.partOps.eq[0].t1, 0.55);
  assert.equal(tl10.partOps.eq[0].centered, undefined);

  // MINOR #11: center releases stale focus on landmark / scoped / @tag even when outIds.length === 0
  const tl11 = Ink.video.compileTimeline({
    id: 'center-stale-focus',
    scenes: [{
      id: 's01',
      initialParts: ['titleLM', 'eq'],
      beats: [{
        id: 'b0',
        landmarks: ['titleLM'],
        durSec: 6.0,
        subCues: [
          { at: 0.0, focus: 'titleLM' },
          { at: 1.0, shot: 'center', target: 'eq' },
          { at: 2.5, focus: 'eq:lambda' },
          { at: 3.5, shot: 'center', target: 'eq' },
          { at: 4.5, focus: '@tagA' },
          { at: 5.2, shot: 'center', target: 'eq' },
        ],
      }],
    }],
  }, null);
  assert.equal(Ink.video.evaluateFrame(tl11, 1.2, assets, false, {}).activeFocusIds.length, 0);
  assert.equal(Ink.video.evaluateFrame(tl11, 3.7, assets, false, {}).activeFocusIds.length, 0);
  assert.equal(Ink.video.evaluateFrame(tl11, 5.4, assets, false, {}).activeFocusIds.length, 0);

  // MINOR #12, #13, #14: camera:false, toList(false), invalid shot.dur, uniform twins
  const tlGuards = Ink.video.compileTimeline({
    id: 'guards-and-twins',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'plot'],
      beats: [{
        id: 'b0',
        durSec: 8.0,
        subCues: [
          { at: 0.0, shot: 'lean', target: 'eq', camera: false, dur: 'bad' },
          { at: 1.5, shot: 'walk', focus: 'eq:a', twins: false, dur: true },
          { at: 3.0, focus: 'plot:b', cam: false },
          { at: 4.5, shot: 'back', focus: 'eq:c' },
          { at: 6.0, shot: 'cut', to: 'plot', focus: 'plot:d', dur: false },
        ],
      }],
    }],
  }, null);
  assert.equal(tlGuards.cameraOps.length, 0, 'camera:false / cam:false emits zero cameraOps');
  for (const op of tlGuards.focusOps) {
    if (op.targets.includes('eq:a')) {
      assert.deepEqual([...op.twins], [], 'twins: false yields empty array (never "false")');
    } else {
      assert.equal(op.twins, undefined, 'omitted twins keeps focusOp.twins === undefined across all verbs');
    }
    assert.equal(op.targets.includes('false'), false, 'toList(false) never yields "false"');
  }
  for (const ops of Object.values(tlGuards.partOps)) {
    for (const op of ops) {
      assert.ok(Number.isFinite(op.t0) && Number.isFinite(op.t1), 'invalid shot.dur never yields NaN timestamps');
    }
  }
});

const fixPass2Assets = {
  order: ['eq', 'pic2'],
  anchors: {
    eq: { x: 180, y: 180, w: 500, h: 160 },
    'eq:term': { x: 210, y: 215, w: 90, h: 50 },
    pic2: { x: 980, y: 200, w: 520, h: 320 },
  },
  parts: { eq: { draw() {} }, pic2: { draw() {} } },
};

function compileFixPass2Timeline(Ink, subCues, durSec = 8) {
  return Ink.video.compileTimeline({
    id: 'fix-pass-2',
    scenes: [{ id: 's01', initialParts: ['eq'], beats: [{ id: 'b1', durSec, subCues }] }],
  }, null);
}

test('Fix Pass 2 N1: empty and focus-only cut returns leave later camera moves alone', () => {
  const { Ink } = loadVideoEnv();
  for (const focus of [undefined, 'pic2']) {
    const tl = compileFixPass2Timeline(Ink, [
      { at: 1, shot: 'cut', focus, returnAt: 3 },
      { at: 2, shot: 'lean', target: 'eq', focus, dur: 0.4 },
    ]);
    const beforeReturn = Ink.video.evaluateFrame(tl, 2.8, fixPass2Assets, false, {});
    const frame = Ink.video.evaluateFrame(tl, 3.6, fixPass2Assets, false, {});
    assert.ok(beforeReturn.cam.scale > 1.08);
    assert.equal(frame.cam.scale, beforeReturn.cam.scale, 'later lean still frames eq after the cut return');
    assert.deepEqual([...frame.activeFocusIds], focus ? [] : ['eq']);
  }
});

test('Fix Pass 2 N2: earlier camera and focus returns run before delayed center and cut entry', () => {
  const { Ink } = loadVideoEnv();
  for (const shot of ['center', 'cut']) {
    const tl = compileFixPass2Timeline(Ink, [
      { at: 0, camera: { target: 'eq', dur: 0.4, returnAt: 1.2 } },
      { at: 0.5, shot: 'cut', focus: 'eq', returnAt: 1.2 },
      {
        at: 1, shot, target: 'pic2', retireDur: 0.4, breathSec: 0.1, focus: 'pic2',
        camera: { target: 'pic2', zoom: 1.4, dur: 0.4 },
        ...(shot === 'cut' ? { returnAt: 3 } : {}),
      },
    ]);
    const cameraReturn = tl.cameraOps.find((op) => op.t0 === 1.2 && op.isWide);
    assert.equal(cameraReturn?.from.target, 'eq', `${shot}: earlier camera pullback starts on time`);
    const cameraEntry = tl.cameraOps.find((op) => op.t0 === 1.5 && op.to?.target === 'pic2');
    assert.equal(cameraEntry?.from, null, `${shot}: delayed entry follows the pullback`);
    const focusBeforeEntry = Ink.video.evaluateFrame(tl, 1.3, fixPass2Assets, false, {});
    assert.deepEqual([...focusBeforeEntry.activeFocusIds], [], `${shot}: earlier focus releases on time`);
    const focusAfterEntry = Ink.video.evaluateFrame(tl, 1.6, fixPass2Assets, false, {});
    assert.deepEqual([...focusAfterEntry.activeFocusIds], ['pic2'], `${shot}: focus activates at entry`);
    if (shot === 'cut') {
      const cutReturn = tl.cameraOps.find((op) => op.t0 === 3);
      assert.equal(cutReturn?.to, null, 'return restores the camera state at cutaway entry');
    }
  }
});

test('Fix Pass 2 N3: a scoped camera hold keeps its centered part across scenes', () => {
  const { Ink } = loadVideoEnv();
  const tl = Ink.video.compileTimeline({
    id: 'held-center',
    scenes: [
      { id: 's01', beats: [{ id: 'b1', durSec: 4, subCues: [
        { at: 0, shot: 'center', target: 'eq' },
        { at: 0.4, shot: 'lean', frame: 'eq:term', dur: 0.4, holdAcrossScenes: true },
      ] }] },
      { id: 's02', beats: [{ id: 'b2', durSec: 5, subCues: [{ at: 1, reveal: 'pic2' }] }] },
    ],
  }, null);
  const before = Ink.video.evaluateFrame(tl, 3.99, fixPass2Assets, false, {});
  const after = Ink.video.evaluateFrame(tl, 4.01, fixPass2Assets, false, {});
  assert.ok(before.partStates.eq.dx > 0);
  assert.equal(after.partStates.eq.centered, true);
  assert.equal(after.partStates.eq.dx, before.partStates.eq.dx);
  assert.equal(after.cam.cx, before.cam.cx);
  assert.equal(after.cam.cy, before.cam.cy);
  assert.equal(Ink.video.evaluateFrame(tl, 5.7, fixPass2Assets, false, {}).partStates.eq.dx, 0);
});

test('Fix Pass 2 N4: retired part and scoped anchors return to authored positions after pullback', () => {
  const { Ink } = loadVideoEnv();
  const tl = compileFixPass2Timeline(Ink, [
    { at: 0, shot: 'center', target: 'eq' },
    { at: 0.5, shot: 'lean', target: 'eq', dur: 0.4 },
    { at: 2, shot: 'cut', to: 'pic2', retireDur: 0.4, dur: 0.8 },
  ]);
  const pulling = Ink.video.evaluateFrame(tl, 2.45, fixPass2Assets, false, {});
  assert.equal(pulling.partStates.eq.retired, true);
  assert.ok(Math.abs(pulling.cam.cx - 960) < 0.01 && Math.abs(pulling.cam.cy - 540) < 0.01);
  const after = Ink.video.evaluateFrame(tl, 5, fixPass2Assets, false, {});
  assert.equal(after.partStates.eq.visible, false);
  assert.equal(after.cam.scale, 1);
  for (const key of ['eq', 'eq:term']) {
    assert.deepEqual({ ...after.camAnchors[key] }, fixPass2Assets.anchors[key]);
    assert.deepEqual({ ...after.shiftedAnchors[key] }, fixPass2Assets.anchors[key]);
  }
});

test('Fix Pass 2 N5: numeric string shot zooms preserve the camera target', () => {
  const { Ink } = loadVideoEnv();
  for (const zoom of ['1.6', 1.6, 'eq']) {
    const tl = compileFixPass2Timeline(Ink, [{ at: 1, shot: 'lean', target: 'eq', zoom, dur: 0.4 }]);
    const frame = Ink.video.evaluateFrame(tl, 2, fixPass2Assets, false, {});
    assert.equal(frame.cam.target, 'eq');
    if (zoom !== 'eq') assert.ok(Math.abs(frame.cam.scale - 1.6) < 1e-6);
    else assert.ok(frame.cam.scale > 1.08);
  }
});

test('Fix Pass 2 N6: cut returns at the beat end finish restoring the prior part', () => {
  const { Ink } = loadVideoEnv();
  for (const returnAt of ['end', 4]) {
    const tl = compileFixPass2Timeline(Ink, [{ at: 1, shot: 'cut', to: 'pic2', returnAt }], 4);
    const restore = tl.partOps.eq.find((op) => op.type === 'show' && op.t0 > 1);
    const retire = tl.partOps.pic2.find((op) => op.type === 'retire');
    assert.ok(retire?.t0 > 1 && retire.t1 <= restore?.t0);
    assert.ok(restore.t0 < tl.dur && restore.t1 <= tl.dur);
    const frame = Ink.video.evaluateFrame(tl, tl.dur, fixPass2Assets, false, {});
    assert.equal(frame.partStates.eq.visible, true);
    assert.equal(frame.partStates.eq.enterP, 1);
    assert.equal(frame.partStates.pic2.visible, false);
  }
});

test('T2-8: camera choreography fixture + deterministic snapshot test (center -> lean -> walk -> back -> cut)', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['titleLM', 'eq', 'plot', 'pic2'],
    anchors: {
      titleLM: { x: 80, y: 60, w: 500, h: 60 },
      eq: { x: 180, y: 180, w: 540, h: 160 },
      plot: { x: 1020, y: 200, w: 580, h: 360 },
      pic2: { x: 980, y: 220, w: 520, h: 320 },
    },
    parts: {
      titleLM: { landmark: true, draw() {} },
      eq: { draw() {} },
      plot: { draw() {} },
      pic2: { draw() {} },
    },
  };
  const ep = {
    id: 't2-8-choreo-snapshot',
    scenes: [{
      id: 's01',
      initialParts: ['titleLM', 'plot'],
      beats: [
        {
          id: 'b1',
          landmarks: ['titleLM'],
          narration: 'Center equation [pause point] lean lambda [pause point] walk w squared.',
          subCues: [
            { at: 'clause:0', shot: 'center', target: 'eq', dur: 0.4, retireDur: 0.2, breathSec: 0.1, enterDur: 0.2 },
            { at: 'clause:1', shot: { verb: 'lean', target: 'eq:lambda', preset: 'detail' }, dur: 0.4 },
            { at: 'clause:2', shot: 'walk', focus: 'eq:w2', twins: ['plot:penalty'] },
          ],
        },
        {
          id: 'b2',
          narration: 'Walk err [pause point] back wide [pause point] cut pic2.',
          subCues: [
            { at: 'clause:0', shot: 'walk', focus: 'eq:err' },
            { at: 'clause:1', shot: 'back', dur: 0.4 },
            { at: 'clause:2', shot: 'cut', to: 'pic2', dur: 0.3, retireDur: 0.2, breathSec: 0.05, enterDur: 0.2, returnAt: 'end' },
          ],
        },
      ],
    }],
  };
  const cuesData = {
    beats: {
      b1: {
        durSec: 10.6,
        leadSec: 0.4,
        holdSec: 1.6,
        clauses: [
          { index: 0, text: 'Center equation', beatStartSec: 0.0, beatEndSec: 1.4 },
          { index: 1, text: 'lean lambda', beatStartSec: 2.7, beatEndSec: 4.5 },
          { index: 2, text: 'walk w squared.', beatStartSec: 5.8, beatEndSec: 8.6 },
        ],
        pauses: [
          { index: 0, sec: 1.3, beatStartSec: 1.4, beatEndSec: 2.7, pauseKind: 'point' },
          { index: 1, sec: 1.3, beatStartSec: 4.5, beatEndSec: 5.8, pauseKind: 'point' },
        ],
      },
      b2: {
        durSec: 11.4,
        leadSec: 0.4,
        holdSec: 2.0,
        clauses: [
          { index: 0, text: 'Walk err', beatStartSec: 0.0, beatEndSec: 2.0 },
          { index: 1, text: 'back wide', beatStartSec: 3.3, beatEndSec: 5.3 },
          { index: 2, text: 'cut pic2.', beatStartSec: 6.6, beatEndSec: 9.0 },
        ],
        pauses: [
          { index: 0, sec: 1.3, beatStartSec: 2.0, beatEndSec: 3.3, pauseKind: 'point' },
          { index: 1, sec: 1.3, beatStartSec: 5.3, beatEndSec: 6.6, pauseKind: 'point' },
        ],
      },
    },
  };

  const tl = Ink.video.compileTimeline(ep, cuesData);
  const shotSnap = Array.from(tl.shotOps, (s) => ({
    t: s.t,
    beatId: s.beatId,
    verb: s.verb,
    target: Array.isArray(s.target) ? [...s.target] : s.target,
    focus: [...s.focus],
    twins: [...s.twins],
    camTarget: s.camTarget,
  }));
  assert.deepEqual(shotSnap, [
    { t: 0.28, beatId: 'b1', verb: 'center', target: 'eq', focus: [], twins: [], camTarget: null },
    { t: 2.98, beatId: 'b1', verb: 'lean', target: 'eq:lambda', focus: ['eq:lambda'], twins: [], camTarget: 'eq:lambda' },
    { t: 6.08, beatId: 'b1', verb: 'walk', target: ['eq:w2', 'plot:penalty'], focus: ['eq:w2', 'plot:penalty'], twins: ['plot:penalty'], camTarget: null },
    { t: 10.88, beatId: 'b2', verb: 'walk', target: 'eq:err', focus: ['eq:err'], twins: [], camTarget: null },
    { t: 14.18, beatId: 'b2', verb: 'back', target: null, focus: ['eq:err'], twins: [], camTarget: 'wide' },
    { t: 17.48, beatId: 'b2', verb: 'cut', target: 'pic2', focus: [], twins: [], camTarget: null },
  ]);

  const camSnap = Array.from(tl.cameraOps, (c) => ({
    t0: c.t0,
    t1: c.t1,
    isWide: c.isWide,
    shotVerb: c.shotVerb || null,
    to: c.to ? c.to.target : null,
  }));
  assert.deepEqual(camSnap, [
    { t0: 2.98, t1: 3.38, isWide: false, shotVerb: 'lean', to: 'eq:lambda' },
    { t0: 14.18, t1: 14.58, isWide: true, shotVerb: 'back', to: null },
  ]);

  const focusSnap = Array.from(tl.focusOps, (f) => ({
    t: f.t,
    shotVerb: f.shotVerb,
    targets: [...f.targets],
    release: f.release,
  }));
  assert.deepEqual(focusSnap, [
    { t: 2.98, shotVerb: 'lean', targets: ['eq:lambda'], release: false },
    { t: 6.08, shotVerb: 'walk', targets: ['eq:w2', 'plot:penalty'], release: false },
    { t: 10.88, shotVerb: 'walk', targets: ['eq:err'], release: false },
    { t: 17.73, shotVerb: 'cut', targets: [], release: true },
  ]);

  // Expected detail camera on centered eq: { x: 690, y: 460, w: 540, h: 160 }
  const centeredEqCam = Ink.cue.cameraForBox({ x: 690, y: 460, w: 540, h: 160 }, { preset: 'detail' });
  const sampleAt = (t) => {
    const fr = Ink.video.evaluateFrame(tl, t, assets, false, {});
    return {
      scale: Number(fr.cam.scale.toFixed(4)),
      cx: Number(fr.cam.cx.toFixed(2)),
      cy: Number(fr.cam.cy.toFixed(2)),
      camTarget: fr.camTarget,
      activeFocusIds: [...fr.activeFocusIds],
      eqVis: fr.partStates.eq.visible,
      eqCentered: fr.partStates.eq.centered,
      picVis: fr.partStates.pic2.visible,
    };
  };

  const sampled = [
    sampleAt(1.5),   // after center enter
    sampleAt(5.0),   // lean peak
    sampleAt(8.5),   // walk 1
    sampleAt(12.9),  // walk 2 across beat
    sampleAt(15.5),  // back wide
    sampleAt(19.0),  // cut to pic2
    sampleAt(22.0),  // cut returnAt 'end' restores eq
  ];
  assert.deepEqual(sampled, [
    { scale: 1, cx: 960, cy: 540, camTarget: null, activeFocusIds: [], eqVis: true, eqCentered: true, picVis: false },
    { scale: Number(centeredEqCam.scale.toFixed(4)), cx: 960, cy: 540, camTarget: 'eq', activeFocusIds: ['eq:lambda'], eqVis: true, eqCentered: true, picVis: false },
    { scale: Number(centeredEqCam.scale.toFixed(4)), cx: 960, cy: 540, camTarget: 'eq', activeFocusIds: ['eq:w2', 'plot:penalty'], eqVis: true, eqCentered: true, picVis: false },
    { scale: Number(centeredEqCam.scale.toFixed(4)), cx: 960, cy: 540, camTarget: 'eq', activeFocusIds: ['eq:err'], eqVis: true, eqCentered: true, picVis: false },
    { scale: 1, cx: 960, cy: 540, camTarget: null, activeFocusIds: ['eq:err'], eqVis: true, eqCentered: true, picVis: false },
    { scale: 1, cx: 960, cy: 540, camTarget: null, activeFocusIds: [], eqVis: false, eqCentered: false, picVis: true },
    { scale: 1, cx: 960, cy: 540, camTarget: null, activeFocusIds: [], eqVis: true, eqCentered: true, picVis: false },
  ]);
  assert.deepEqual(sampleAt(5.0), sampled[1], 'reverse seek A->B->A preserves exact camera/focus snapshot');
});

test('T2-3: auto-lean fallback (unframed zoomable lean, same-part hold, >= 1.3s cooldown, scene-end wide, < 1.08 skip & opt-out)', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['eq', 'plot', 'badge', 'bigPlot'],
    anchors: {
      eq: { x: 180, y: 200, w: 480, h: 160 },
      plot: { x: 1060, y: 220, w: 520, h: 320 },
      badge: { x: 1400, y: 180, w: 280, h: 140 },
      bigPlot: { x: 100, y: 140, w: 1720, h: 800 },
    },
    parts: {
      eq: { draw() {} },
      plot: { draw() {} },
      badge: { draw() {} },
      bigPlot: { draw() {} },
    },
  };

  // A. Zoomable part auto-leans, holds across same-part sub-focuses, shifts after >= 1.3s, steps back at scene end
  const tlA = Ink.video.compileTimeline({
    id: 't2-3-hold-stepback',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'plot'],
      beats: [
        {
          id: 'b0',
          durSec: 6.0,
          subCues: [
            { at: 0.0, focus: 'eq:a' },
            { at: 0.6, focus: 'eq:b' },
            { at: 2.0, focus: 'eq:c' },
          ],
        },
        {
          id: 'b1',
          durSec: 5.0,
          subCues: [
            { at: 0.0, focus: 'plot:curve' },
          ],
        },
      ],
    }],
  }, null);
  const autoLeansA = tlA.cameraOps.filter((op) => op.autoLean && !op.isWide);
  assert.deepEqual(Array.from(autoLeansA, (op) => op.to.target), ['eq', 'plot'], 'holds eq across same-part focus cues, then shifts to plot in b1');
  assert.ok(Ink.video.evaluateFrame(tlA, 1.5, assets, false, {}).cam.scale >= 1.08);
  assert.equal(Ink.video.evaluateFrame(tlA, 3.0, assets, false, {}).camTarget, 'eq');
  assert.equal(Ink.video.evaluateFrame(tlA, 7.6, assets, false, {}).camTarget, 'plot');
  const frEndA = Ink.video.evaluateFrame(tlA, tlA.dur, assets, false, {});
  assert.ok(Math.abs(frEndA.cam.scale - 1) < 1e-4 && frEndA.cam.active === false, 'steps back wide at scene end');

  // B. Cooldown: runtime evalCameraAt never executes two camera moves inside one pointPauseSec (1.3s) window
  const tlCooldown = Ink.video.compileTimeline({
    id: 't2-3-cooldown',
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'plot', 'badge'],
      beats: [{
        id: 'b0',
        durSec: 6.0,
        subCues: [
          { at: 0.0, focus: 'eq' },
          { at: 0.5, focus: 'plot' },
          { at: 2.0, focus: 'badge' },
        ],
      }],
    }],
  }, null);
  assert.equal(Ink.video.evaluateFrame(tlCooldown, 1.0, assets, false, {}).camTarget, 'eq', 'eq leans at t=0.0');
  assert.equal(Ink.video.evaluateFrame(tlCooldown, 1.5, assets, false, {}).camTarget, 'eq', 'plot at 0.5s suppressed by 1.3s runtime cooldown');
  const frBadge = Ink.video.evaluateFrame(tlCooldown, 3.5, assets, false, {});
  assert.ok(frBadge.cam.scale >= 1.08 && frBadge.camTarget === 'badge', 'badge at 2.0s (>= 1.3s after eq) accepts zoom');

  // C. Near-full-page part (1720x800, resolved scale < 1.08) NEVER auto-leans and steps back when moving from zoomable -> full-page
  assert.equal(Ink.video.resolveZoomScale(assets.anchors.bigPlot).isNoop, true);
  const tlBig = Ink.video.compileTimeline({
    id: 't2-3-near-full',
    scenes: [{
      id: 's01',
      initialParts: ['bigPlot', 'eq'],
      beats: [{
        id: 'b0',
        durSec: 8.0,
        subCues: [
          { at: 0.0, focus: 'bigPlot' },
          { at: 2.0, focus: 'eq' },
          { at: 4.5, focus: 'bigPlot' },
        ],
      }],
    }],
  }, null);
  assert.ok(Math.abs(Ink.video.evaluateFrame(tlBig, 1.4, assets, false, {}).cam.scale - 1) < 1e-4, 'never leans onto 1720x800 near-full-page part');
  const frZoomEq = Ink.video.evaluateFrame(tlBig, 3.5, assets, false, {});
  assert.ok(frZoomEq.cam.scale >= 1.08 && frZoomEq.camTarget === 'eq', 'leans onto zoomable eq at t=3.5');
  const frReturnWide = Ink.video.evaluateFrame(tlBig, 6.0, assets, false, {});
  assert.ok(Math.abs(frReturnWide.cam.scale - 1) < 1e-4, 'steps back cleanly when focus moves to near-full-page part');

  // D. Opt-out (episode.autoLean: false / beat.autoLean: false) & authored camera beats emit zero autoLean ops
  const tlOptOut = Ink.video.compileTimeline({
    id: 't2-3-optout',
    autoLean: false,
    scenes: [{
      id: 's01',
      initialParts: ['eq'],
      beats: [{ id: 'b0', durSec: 4.0, subCues: [{ at: 0.0, focus: 'eq' }] }],
    }],
  }, null);
  assert.equal(tlOptOut.cameraOps.length, 0);

  const tlBeatOptOut = Ink.video.compileTimeline({
    id: 't2-3-beat-optout',
    scenes: [{
      id: 's01',
      initialParts: ['eq'],
      beats: [
        { id: 'b0', autoLean: false, durSec: 4.0, subCues: [{ at: 0.0, focus: 'eq' }] },
        { id: 'b1', durSec: 4.0, subCues: [{ at: 0.0, camera: false, focus: 'eq' }] },
      ],
    }],
  }, null);
  assert.equal(tlBeatOptOut.cameraOps.length, 0);

  // E. Rejection/comparison beats keep camera wide so rejected R3 siblings are not off-framed, while subsequent beats still auto-lean
  const tlCompareWide = Ink.video.compileTimeline({
    id: 't2-3-compare-wide',
    scenes: [{
      id: 's01',
      beats: [
        { id: 'b0', durSec: 4.0, subCues: [{ at: 'start', reveal: ['badge', 'eq'], rejected: ['badge'], focus: 'eq' }] },
        { id: 'b1', durSec: 4.5, subCues: [{ at: 'start', show: 'plot', focus: 'plot' }] },
      ],
    }],
  }, null);
  const frWideCompare = Ink.video.evaluateFrame(tlCompareWide, 1.5, assets, false, {});
  assert.ok(Math.abs(frWideCompare.cam.scale - 1) < 1e-4, 'stays wide during rejection comparison beat');
  assert.equal(frWideCompare.partStates.badge.offFrameA, 1, 'rejected sibling keeps offFrameA=1 while camera stays wide');
  assert.equal(frWideCompare.partStates.badge.visible, true, 'rejected sibling stays visible for R3 margin bracket');
  const frNextLean = Ink.video.evaluateFrame(tlCompareWide, 5.5, assets, false, {});
  assert.ok(frNextLean.cam.scale >= 1.08 && frNextLean.camTarget === 'plot', 'subsequent non-comparison beat still auto-leans');
});

test('T2-4: per-key framing (frame: "part:key" & shot:"lean" target:"part:key") via S.g _onBox measured boxes', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true });
  const plotBox = { x: 100, y: 140, w: 1720, h: 800 };
  assert.equal(Ink.video.checkNoopZoom(plotBox).ok, false, 'parent 1720x800 plot is whole-part no-op');

  const assets = {
    order: ['plot', 'eq'],
    anchors: {
      plot: plotBox,
      eq: { x: 200, y: 200, w: 460, h: 140 },
    },
    parts: {
      plot: {
        box: plotBox,
        draw(S, _p, ctx) {
          S.axes({ x: 180, y: 240, w: 1560, h: 420, xr: [0, 10], yr: [0, 10], xt: [0, 5, 10], yt: [0, 5, 10] });
          S.line(180, 240, 180, 660, { c: 'c2', w: 5, wobble: 0, ...ctx.spot('axisY') });
          S.label(130, 450, 'Loss', { size: 42, c: 'c2', ...ctx.spot('axisY') });
          S.g(ctx.spot('peak'), () => {
            S.circle(1360, 260, 48, { c: 'c3', w: 4 });
            S.label(1360, 190, 'Peak', { size: 42, c: 'c3' });
          });
        },
      },
      eq: {
        box: { x: 200, y: 200, w: 460, h: 140 },
        draw(S) { S.rect(200, 200, 460, 140, { c: 'ink' }); },
      },
    },
  };

  // A. Cold first-frame evaluateFrame frames measured plot:axisY (>= 1.08x) without fading parent plot
  const ep = {
    id: 't2-4-per-key',
    scenes: [{
      id: 's01',
      initialParts: ['plot'],
      beats: [
        {
          id: 'b0',
          durSec: 4.5,
          subCues: [{ at: 0.0, shot: 'lean', target: 'plot:axisY', dur: 0.4 }],
        },
        {
          id: 'b1',
          durSec: 4.5,
          subCues: [{ at: 0.0, frame: 'plot:peak', focus: 'plot:peak', dur: 0.4 }],
        },
      ],
    }],
  };
  const reg = Ink.video.register(ep, assets, null);
  const frCold = Ink.video.evaluateFrame(reg.timeline, 1.0, { anchors: assets.anchors, parts: assets.parts, order: assets.order }, false, {});
  assert.ok(frCold.cam.scale >= 1.08, `plot:axisY frames at zoom >= 1.08x even inside 1720x800 plot, got ${frCold.cam.scale}`);
  assert.equal(frCold.camTarget, 'plot:axisY');
  assert.equal(frCold.partStates.plot.offFrameA, 1, 'parent plot stays visible while zoomed onto plot:axisY');
  assert.ok(frCold.keyBoxes['plot:axisY'] && frCold.keyBoxes['plot:axisY'].w < 300);

  // B. Real Ink.mount DOM S.g._onBox capture populates stateRef.measuredKeyBoxes & S._videoAttention.keyBoxes
  const ctrl = Ink.mount(dom.root, { scene: reg.scene, look: 'plate', pal: 'rose', t: 5.5, clipToPlate: false });
  const frMount = reg.getLastFrame();
  const measBoxes = reg.getMeasuredKeyBoxes();
  assert.ok(frMount.cam.scale >= 1.08, `plot:peak frames at zoom >= 1.08x via S.g _onBox, got ${frMount.cam.scale}`);
  assert.equal(frMount.camTarget, 'plot:peak');
  assert.ok(measBoxes['plot:peak'] && Math.abs((measBoxes['plot:peak'].x + measBoxes['plot:peak'].w * 0.5) - 1360) < 40);
  assert.ok(frMount.keyBoxes['plot:peak'] && frMount.keyBoxes['plot:peak'].h < 250);
  ctrl.destroy();

  // C. Static anchor takes precedence, centered part shifts keyBoxes without double-shifting, and missing key falls back to parent part
  const staticAssets = {
    order: ['plot', 'eq'],
    anchors: {
      plot: plotBox,
      eq: { x: 200, y: 200, w: 460, h: 140 },
      'plot:axisY': { x: 150, y: 300, w: 80, h: 200 },
    },
    parts: assets.parts,
  };
  const tlStatic = Ink.video.compileTimeline({
    id: 't2-4-static-center',
    scenes: [{
      id: 's01',
      beats: [
        { id: 'b0', durSec: 3.0, subCues: [{ at: 0.0, shot: 'lean', frame: 'plot:axisY', dur: 0.4 }] },
        { id: 'b1', durSec: 3.0, subCues: [{ at: 0.0, shot: 'lean', target: 'eq:missingKey', dur: 0.4 }] },
      ],
    }],
  }, null);
  const frStatic = Ink.video.evaluateFrame(tlStatic, 1.0, staticAssets, false, {});
  assert.deepEqual({ ...frStatic.keyBoxes['plot:axisY'] }, { x: 150, y: 300, w: 80, h: 200 }, 'explicit static anchor overrides measurement');
  const frFallback = Ink.video.evaluateFrame(tlStatic, 4.0, staticAssets, false, {});
  assert.equal(frFallback.camTarget, 'eq', 'unmeasured eq:missingKey falls back cleanly to parent eq');
  assert.ok(frFallback.cam.scale >= 1.08);
});

test('T2-7: provenance.from number travel (midpoint arc coordinates, palette tokens, renderFrame & graceful skip)', () => {
  const { Ink } = loadVideoEnv();
  const assets = {
    order: ['toy', 'eq'],
    anchors: {
      toy: { x: 180, y: 500, w: 240, h: 140 },
      'toy:val': { x: 220, y: 520, w: 120, h: 80 },
      eq: { x: 1000, y: 240, w: 500, h: 180 },
      'eq:slot': { x: 1180, y: 280, w: 120, h: 80 },
    },
    parts: {
      toy: { draw(S) { S.rect(180, 500, 240, 140, { c: 'c1' }); } },
      eq: { draw(S) { S.rect(1000, 240, 500, 180, { c: 'c3' }); } },
    },
  };
  const ep = {
    id: 't2-7-prov',
    scenes: [{
      id: 's01',
      initialParts: ['toy', 'eq'],
      beats: [{
        id: 'b0',
        durSec: 5.0,
        provenance: [
          { from: 'toy:val', to: 'eq:slot', text: '{val}', c: 'c3', at: 1.0, dur: 1.0 },
          { from: 'missingAnchor', to: 'eq:slot', value: '99', c: 'c2', at: 1.0, dur: 1.0 },
        ],
        subCues: [
          { at: 3.0, provenance: { from: 'toy', to: 'eq', label: 'done', c: 'c1', dur: 0.8 } },
        ],
      }],
    }],
  };

  const reg = Ink.video.register(ep, assets, null, { numbers: { val: '31.81' } });
  const tl = reg.timeline;
  assert.equal(tl.provenanceOps.length, 3);

  const frBefore = Ink.video.evaluateFrame(tl, 0.5, assets, false, { val: '31.81' });
  assert.equal(frBefore.activeProvenance.length, 0);

  // Midpoint t = 1.5 (p = 0.5): fromPt = (280, 560), toPt = (1240, 320), straightMidY = 440, arc lifted upward (y < 440)
  const frMid = Ink.video.evaluateFrame(tl, 1.5, assets, false, { val: '31.81' });
  assert.equal(frMid.activeProvenance.length, 1, 'missingAnchor skipped gracefully');
  const pv = frMid.activeProvenance[0];
  assert.equal(pv.text, '31.81');
  assert.equal(pv.c, 'c3');
  assert.equal(pv.live, 1);
  assert.equal(pv.a, 1);
  assert.ok(Math.abs(pv.x - 760) < 1e-2, `midpoint x halfway between 280 and 1240, got ${pv.x}`);
  assert.ok(pv.y < 440 - 40, `midpoint y lifted cleanly along arc (< 400), got ${pv.y}`);

  // Landing fade-out (rawP = 0.92 -> a < 0.5)
  const frLand = Ink.video.evaluateFrame(tl, 1.92, assets, false, { val: '31.81' });
  assert.equal(frLand.activeProvenance.length, 1);
  assert.ok(frLand.activeProvenance[0].a < 0.5, `fades out cleanly as it lands, got a=${frLand.activeProvenance[0].a}`);

  // Render at midpoint emits dashed 4B guide trail + traveling crisp S.label in c3, live: 1
  const rec = makeCallRecorder();
  reg.scene.draw(rec.S, 1.5);
  const trail = rec.calls.find((c) => c.m === 'path' && c.opts.pen === '4b' && c.opts.dash === '10 8');
  const tokLbl = rec.calls.find((c) => c.m === 'label' && c.str === '31.81');
  assert.ok(trail && trail.opts.c === 'c3', '4B dashed guide trail drawn in c3');
  assert.ok(tokLbl && tokLbl.opts.c === 'c3' && tokLbl.opts.live === 1, 'traveling token label drawn in c3 with live: 1');

  // Second subCue provenance fires cleanly at t = 3.4 and completes by t = 4.2
  const frSub = Ink.video.evaluateFrame(tl, 3.4, assets, false, { val: '31.81' });
  assert.equal(frSub.activeProvenance.length, 1);
  assert.equal(frSub.activeProvenance[0].text, 'done');
  assert.equal(frSub.activeProvenance[0].c, 'c1');
  const frAfter = Ink.video.evaluateFrame(tl, 4.2, assets, false, { val: '31.81' });
  assert.equal(frAfter.activeProvenance.length, 0);
});

test('Final Batch A Regressions: Short Spotlight Split, 1.4s Hand-off Ramp, Auto-Lean After 1x, Non-Monotonic Per-Key Seek, _videoAttention & evalFocusTimeline', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true });

  // A. L1 R2 BLOCKING: W1 §6 1.5 s spotlight slot cap, droppedTargets tracking (never marked known), & <0.6 s window
  const slotAssets = {
    order: ['p1', 'p2', 'p3', 'p4'],
    anchors: {
      p1: { x: 100, y: 200, w: 300, h: 160 },
      p2: { x: 500, y: 200, w: 300, h: 160 },
      p3: { x: 900, y: 200, w: 300, h: 160 },
      p4: { x: 1300, y: 200, w: 300, h: 160 },
    },
    parts: { p1: { draw() {} }, p2: { draw() {} }, p3: { draw() {} }, p4: { draw() {} } },
  };
  const tlSplit24 = Ink.video.compileTimeline({
    id: 'batch-a-split-24',
    scenes: [{
      id: 's01',
      initialParts: ['p1', 'p2', 'p3'],
      beats: [
        { id: 'b0', durSec: 2.4, subCues: [{ at: 0.0, focus: ['p1', 'p2', 'p3'] }] },
        { id: 'b1', durSec: 4.5, subCues: [{ at: 0.0, focus: ['p1', 'p2', 'p3'] }] },
      ],
    }],
  }, null);
  assert.deepEqual(
    Array.from(tlSplit24.focusOps, (o) => ({
      t: o.t,
      targets: [...o.targets],
      allKnown: o.allKnown,
      ...(o.droppedTargets ? { droppedTargets: [...o.droppedTargets] } : {}),
    })),
    [
      { t: 0, targets: ['p1'], allKnown: false, droppedTargets: ['p2', 'p3'] },
      { t: 2.4, targets: ['p1'], allKnown: false },
      { t: 3.9, targets: ['p2'], allKnown: false },
      { t: 5.4, targets: ['p3'], allKnown: false },
    ],
    '2.4s beat with 3 unintroduced targets emits 1 slot (p1), records droppedTargets [p2,p3] without marking them known so later b1 splits instead of allKnown:true'
  );
  for (const tCheck of [0.5, 1.2, 2.0]) {
    const fr = Ink.video.evaluateFrame(tlSplit24, tCheck, slotAssets, false, {});
    assert.equal(fr.focusWeights.p2 || 0, 0, `dropped p2 never lights at t=${tCheck}`);
    assert.equal(fr.focusWeights.p3 || 0, 0, `dropped p3 never lights at t=${tCheck}`);
  }

  const tlSplitShort = Ink.video.compileTimeline({
    id: 'batch-a-split-short',
    scenes: [{
      id: 's01',
      initialParts: ['p1', 'p2', 'p3', 'p4'],
      beats: [{
        id: 'b0',
        durSec: 6.0,
        subCues: [
          { at: 0.0, focus: ['p1', 'p2', 'p3'] },
          { at: 0.5, focus: 'p4' },
          { at: 1.5, focus: ['p1', 'p2', 'p3'] },
        ],
      }],
    }],
  }, null);
  assert.deepEqual(
    Array.from(tlSplitShort.focusOps, (o) => ({
      t: o.t,
      targets: [...o.targets],
      allKnown: o.allKnown,
      ...(o.droppedTargets ? { droppedTargets: [...o.droppedTargets] } : {}),
    })),
    [
      { t: 0, targets: ['p1'], allKnown: false, droppedTargets: ['p2', 'p3'] },
      { t: 0.5, targets: ['p4'], allKnown: false },
      { t: 1.5, targets: ['p1'], allKnown: false },
      { t: 3, targets: ['p2'], allKnown: false },
      { t: 4.5, targets: ['p3'], allKnown: false },
    ],
    '0.5s subCue window emits strictly 1 target (p1) and drops [p2,p3] without marking them known'
  );

  // B. L1 BLOCKING #1b: hand-off incoming target ramps over handoffSec=1.4s -> >=0.999 at +1.4s, max 25fps step <= 0.06
  const splitAssets = {
    order: ['p1', 'p2', 'p3'],
    anchors: { p1: { x: 100, y: 200, w: 300, h: 160 }, p2: { x: 500, y: 200, w: 300, h: 160 }, p3: { x: 900, y: 200, w: 300, h: 160 } },
    parts: { p1: { draw() {} }, p2: { draw() {} }, p3: { draw() {} } },
  };
  const regHand = Ink.video.register({
    id: 'batch-a-handoff-14',
    autoLean: false,
    scenes: [{
      id: 's01',
      initialParts: ['p1', 'p2'],
      beats: [
        { id: 'b0', durSec: 2.5, subCues: [{ at: 0.0, focus: 'p1' }] },
        { id: 'b1', durSec: 2.5, subCues: [{ at: 0.0, focus: 'p2' }] },
      ],
    }],
  }, splitAssets, null);
  const frMidHand = Ink.video.evaluateFrame(regHand.timeline, 2.5 + 0.7, splitAssets, false, {});
  assert.ok(Math.abs((frMidHand.focusWeights.p1 || 0) - 0.5) < 1e-3 && Math.abs((frMidHand.focusWeights.p2 || 0) - 0.5) < 1e-3, 'symmetric 0.5/0.5 midpoint at +0.7s of 1.4s handoff');
  const frEndHand = Ink.video.evaluateFrame(regHand.timeline, 2.5 + 1.4, splitAssets, false, {});
  assert.ok((frEndHand.focusWeights.p2 || 0) >= 0.999, `incoming target reaches >=0.999 after 1.4s handoff (got ${frEndHand.focusWeights.p2})`);
  assert.ok((frEndHand.focusWeights.p1 || 0) <= 0.002, `outgoing target finishes <=0.002 after 1.4s handoff (got ${frEndHand.focusWeights.p1})`);
  const series25 = regHand.scene.evalFocusTimeline(0.04, { dark: false });
  let maxDelta = 0;
  for (let i = 1; i < series25.length; i++) {
    const pW = series25[i - 1].focusWeights;
    const cW = series25[i].focusWeights;
    for (const k of new Set([...Object.keys(pW), ...Object.keys(cW)])) {
      maxDelta = Math.max(maxDelta, Math.abs((cW[k] || 0) - (pW[k] || 0)));
    }
  }
  assert.ok(maxDelta <= 0.06, `1.4s handoff keeps 25fps maxDelta=${maxDelta.toFixed(4)} <= 0.06`);

  // C. L1 MAJOR #2a: zoomable target cued 0.6s after 1x full-page target STILL auto-leans
  const leanAssets = {
    order: ['bigPlot', 'eq'],
    anchors: {
      bigPlot: { x: 100, y: 140, w: 1720, h: 800 },
      eq: { x: 180, y: 200, w: 480, h: 160 },
    },
    parts: { bigPlot: { draw() {} }, eq: { draw() {} } },
  };
  const tlBigThenEq = Ink.video.compileTimeline({
    id: 'batch-a-1x-then-zoom',
    scenes: [{
      id: 's01',
      initialParts: ['bigPlot', 'eq'],
      beats: [{
        id: 'b0',
        durSec: 4.5,
        subCues: [
          { at: 0.0, focus: 'bigPlot' },
          { at: 0.6, focus: 'eq' },
        ],
      }],
    }],
  }, null);
  const frWideStart = Ink.video.evaluateFrame(tlBigThenEq, 0.3, leanAssets, false, {});
  assert.ok(Math.abs(frWideStart.cam.scale - 1) < 1e-4, '1x full-page bigPlot stays wide at t=0.3');
  const frZoomAfter = Ink.video.evaluateFrame(tlBigThenEq, 2.0, leanAssets, false, {});
  assert.ok(frZoomAfter.cam.scale >= 1.08 && frZoomAfter.camTarget === 'eq', `eq cued 0.6s after 1x full-page STILL auto-leans (scale=${frZoomAfter.cam.scale}, target=${frZoomAfter.camTarget})`);

  // C2. L1/L3 R2 MAJOR: pointPauseSec (1.3 s) cooldown enforced on auto-lean zCheck.isNoop pull-back
  const noopCooldownAssets = {
    order: ['eqA', 'bigPlot'],
    anchors: {
      eqA: { x: 180, y: 200, w: 480, h: 160 },
      bigPlot: { x: 100, y: 140, w: 1720, h: 800 },
    },
    parts: { eqA: { draw() {} }, bigPlot: { draw() {} } },
  };
  assert.equal(Ink.video.resolveZoomScale(noopCooldownAssets.anchors.bigPlot).isNoop, true);

  const tlNoopHeld = Ink.video.compileTimeline({
    id: 'r2-noop-cooldown-held',
    scenes: [{
      id: 's01',
      initialParts: ['eqA', 'bigPlot'],
      beats: [{
        id: 'b0',
        durSec: 6.0,
        subCues: [
          { at: 0.4, focus: 'eqA' },
          { at: 0.8, focus: 'bigPlot' },
        ],
      }],
    }],
  }, null);
  for (const tCheck of [1.2, 2.0]) {
    const frHeld = Ink.video.evaluateFrame(tlNoopHeld, tCheck, noopCooldownAssets, false, {});
    assert.ok(frHeld.cam.scale >= 1.08 && frHeld.camTarget === 'eqA', `dt=0.4s < 1.3s holds eqA lean at t=${tCheck} without reversing mid-push (scale=${frHeld.cam.scale}, target=${frHeld.camTarget})`);
  }

  const tlNoopWide = Ink.video.compileTimeline({
    id: 'r2-noop-cooldown-wide',
    scenes: [{
      id: 's01',
      initialParts: ['eqA', 'bigPlot'],
      beats: [{
        id: 'b0',
        durSec: 6.0,
        subCues: [
          { at: 0.4, focus: 'eqA' },
          { at: 2.0, focus: 'bigPlot' },
        ],
      }],
    }],
  }, null);
  const frPreWide = Ink.video.evaluateFrame(tlNoopWide, 1.8, noopCooldownAssets, false, {});
  assert.ok(frPreWide.cam.scale >= 1.08 && frPreWide.camTarget === 'eqA', `leans onto eqA before 2.0s bigPlot cue (scale=${frPreWide.cam.scale})`);
  const frPostWide = Ink.video.evaluateFrame(tlNoopWide, 3.5, noopCooldownAssets, false, {});
  assert.ok(Math.abs(frPostWide.cam.scale - 1) < 1e-4 && frPostWide.cam.active === false && frPostWide.camTarget === null, `dt=1.6s >= 1.3s cleanly steps back wide at t=3.5 (scale=${frPostWide.cam.scale}, target=${frPostWide.camTarget})`);

  // D. L1 MAJOR #2b: non-monotonic 1 -> 3 -> 1s seek on animated per-key box aims at t=1 box (x=360), never stale t=3 box (x=760)
  const animAssets = {
    order: ['plot'],
    anchors: { plot: { x: 100, y: 140, w: 1720, h: 800 } },
    parts: {
      plot: {
        box: { x: 100, y: 140, w: 1720, h: 800 },
        draw(S, pState) {
          const xDot = 160 + 200 * pState.t;
          S.g({ ...pState.spot('dot') }, () => {
            S.circle(xDot, 540, 60, { c: 'c3', w: 4 });
          });
        },
      },
    },
  };
  const regAnim = Ink.video.register({
    id: 'batch-a-non-monotonic-key',
    autoLean: false,
    scenes: [{
      id: 's01',
      initialParts: ['plot'],
      beats: [{
        id: 'b0',
        durSec: 4.5,
        subCues: [{ at: 0.0, shot: 'lean', target: 'plot:dot', dur: 0.2 }],
      }],
    }],
  }, animAssets, null);
  const ctrlAnim = Ink.mount(dom.root, { scene: regAnim.scene, look: 'plate', pal: 'rose', t: 1.0, clipToPlate: false });
  ctrlAnim.seek(1.0);
  const fr1a = regAnim.getLastFrame();
  ctrlAnim.seek(3.0);
  const fr3 = regAnim.getLastFrame();
  ctrlAnim.seek(1.0);
  const fr1b = regAnim.getLastFrame();
  const centerX = (b) => b.x + b.w * 0.5;
  assert.ok(Math.abs(centerX(fr1a.keyBoxes['plot:dot']) - 360) < 25, `t=1a box centers near 360, got ${centerX(fr1a.keyBoxes['plot:dot'])}`);
  assert.ok(Math.abs(centerX(fr3.keyBoxes['plot:dot']) - 760) < 25, `t=3 box centers near 760, got ${centerX(fr3.keyBoxes['plot:dot'])}`);
  assert.ok(Math.abs(centerX(fr1b.keyBoxes['plot:dot']) - 360) < 25, `t=1b after 1->3->1 re-aims near 360 (not stale 760), got ${centerX(fr1b.keyBoxes['plot:dot'])}`);
  assert.ok(Math.abs(fr1b.cam.cx - fr1a.cam.cx) < 1e-2, `camera cx on return to t=1 matches t=1a (${fr1a.cam.cx} vs ${fr1b.cam.cx})`);
  ctrlAnim.destroy();

  // E. L1/L3 MAJOR #3: S._videoAttention exposes twins/hasTwins/allKnown/sceneId & evalFocusTimeline (sceneDef, Ink._evalFocusTimeline, window.__ink)
  const attnEp = {
    id: 'batch-a-attn-meta',
    autoLean: false,
    scenes: [
      {
        id: 'sceneA',
        initialParts: ['p1', 'p2'],
        beats: [
          {
            id: 'b0',
            durSec: 4.0,
            subCues: [
              { at: 0.0, focus: 'p1', twins: ['p2'] },
              { at: 2.0, focus: ['p1', 'p2'] },
            ],
          },
        ],
      },
      {
        id: 'sceneB',
        initialParts: ['p3'],
        beats: [{ id: 'b1', durSec: 2.0, subCues: [{ at: 0.0, focus: 'p3' }] }],
      },
    ],
  };
  const regAttn = Ink.video.register(attnEp, splitAssets, null);
  const recTw = makeCallRecorder({ dark: false });
  regAttn.scene.draw(recTw.S, 1.0);
  assert.deepEqual([...recTw.S._videoAttention.twins], ['p2']);
  assert.equal(recTw.S._videoAttention.hasTwins, true);
  assert.equal(recTw.S._videoAttention.allKnown, false);
  assert.equal(recTw.S._videoAttention.sceneId, 'sceneA');

  const recKnown = makeCallRecorder({ dark: false });
  regAttn.scene.draw(recKnown.S, 2.5);
  assert.deepEqual([...recKnown.S._videoAttention.twins], []);
  assert.equal(recKnown.S._videoAttention.hasTwins, false);
  assert.equal(recKnown.S._videoAttention.allKnown, true);
  assert.equal(recKnown.S._videoAttention.sceneId, 'sceneA');

  const recS2 = makeCallRecorder({ dark: false });
  regAttn.scene.draw(recS2.S, 5.0);
  assert.equal(recS2.S._videoAttention.sceneId, 'sceneB');

  const ctrlAttn = Ink.mount(dom.root, { scene: regAttn.scene, look: 'plate', pal: 'night', t: 1.0, clipToPlate: false });
  assert.equal(typeof regAttn.scene.evalFocusTimeline, 'function');
  assert.equal(typeof Ink._evalFocusTimeline['batch-a-attn-meta'], 'function');
  assert.equal(typeof dom.window.__ink.evalFocusTimeline, 'function');

  const tlRose = regAttn.scene.evalFocusTimeline(0.04, { dark: false });
  const tlNight = dom.window.__ink.evalFocusTimeline(0.04);
  assert.ok(tlRose.length >= 150 && Math.abs(tlRose[tlRose.length - 1].t - regAttn.dur) < 1e-4, '25fps timeline covers [0, dur]');
  assert.equal(tlRose[0].sceneId, 'sceneA');
  assert.equal(tlRose[tlRose.length - 1].sceneId, 'sceneB');
  const sample50 = tlRose.find((r) => Math.abs(r.t - 2.2) < 1e-4);
  const eval50 = Ink.video.evaluateFrame(regAttn.timeline, 2.2, splitAssets, false, {});
  assert.ok(sample50 && Math.abs(sample50.dimOthers - eval50.dimOthers) < 1e-4 && sample50.spotlightActive === eval50.spotlightActive);
  const roseDim = Ink.riso.ROSE_FOCUS.dim;
  assert.ok(Math.abs(sample50.dimOthers - roseDim) < 0.01, `Rose dimOthers settles to ${roseDim} (got ${sample50.dimOthers})`);
  const night50 = tlNight.find((r) => Math.abs(r.t - 2.2) < 1e-4);
  assert.ok(night50 && Math.abs(night50.dimOthers - 0.42) < 0.01, `Night mount defaults evalFocusTimeline to dark=true (0.42, got ${night50.dimOthers})`);
  ctrlAttn.destroy();
});

test('Sprint 6 Track A: provenance LaTeX S.math dispatch + provenance-mid keyframe, and shallow rejected part minBracketH', () => {
  const { Ink } = loadVideoEnv();

  // 1. Provenance with \tfrac{1}{2}, C_0, and explicit pr.tex compiles isMath=true, emits provenance-mid keyframes, and dispatches to S.math
  const provAssets = {
    order: ['g1', 'eq'],
    anchors: {
      g1: { x: 240, y: 520, w: 180, h: 160 },
      eq: { x: 1120, y: 260, w: 460, h: 180 },
      'eq:half': { x: 1260, y: 300, w: 120, h: 80 },
    },
    parts: {
      g1: { draw(S) { S.rect(240, 520, 180, 160, { c: 'c1' }); } },
      eq: { draw(S) { S.rect(1120, 260, 460, 180, { c: 'c3' }); } },
    },
  };
  const provEp = {
    id: 's6-prov-latex',
    scenes: [{
      id: 's01',
      initialParts: ['g1', 'eq'],
      beats: [{
        id: 'b0',
        durSec: 6.0,
        provenance: [
          { from: 'g1', to: 'eq:half', symbol: '\\tfrac{1}{2}', color: 'c2', at: 0.4, dur: 1.0 },
          { from: 'g1', to: 'eq:half', symbol: 'C_0', color: 'c1', at: 1.8, dur: 0.8 },
          { from: 'g1', to: 'eq:half', tex: '\\sqrt{n}', color: 'c3', at: 3.0, dur: 0.8 },
          { from: 'g1', to: 'eq:half', label: 'done', color: 'c1', at: 4.2, dur: 0.8 },
          { from: 'g1', to: 'eq:half', symbol: '$\\frac{1}{2}$', color: 'c2', at: 5.1, dur: 0.8 },
          { from: 'g1', to: 'eq:half', label: 'keep \\tfrac{1}{2} step', color: 'c3', at: 6.0, dur: 0.8 },
        ],
      }],
    }],
  };
  provEp.scenes[0].beats[0].durSec = 7.5;
  const regProv = Ink.video.register(provEp, provAssets, null);
  const tl = regProv.timeline;
  assert.equal(tl.provenanceOps.length, 6);
  assert.deepEqual(
    Array.from(tl.provenanceOps, (o) => o.isMath),
    [true, true, true, false, true, false],
    'whole TeX/delimited math marks isMath=true while plain/mixed prose keeps isMath=false'
  );
  const provKfs = tl.keyframes.filter((k) => k.kind === 'provenance-mid');
  assert.deepEqual(
    Array.from(provKfs, (k) => k.t),
    [0.9, 2.2, 3.4, 4.6, 5.5, 6.4],
    'compileChores emits provenance-mid keyframe at midpoint of every provenance travel window'
  );
  assert.ok(
    provKfs.every((k) => Number.isFinite(k.t0) && Number.isFinite(k.t1) && k.t >= k.t0 && k.t <= k.t1),
    'provenance-mid keyframes carry t0/t1 travel bounds'
  );

  for (const [tCheck, renderedTex, origTex] of [[0.9, '\\dfrac{1}{2}', '\\tfrac{1}{2}'], [2.2, 'C_0', 'C_0'], [3.4, '\\sqrt{n}', '\\sqrt{n}'], [5.5, '\\frac{1}{2}', '$\\frac{1}{2}$']]) {
    const fr = Ink.video.evaluateFrame(tl, tCheck, provAssets, false, null);
    assert.equal(fr.activeProvenance.length, 1);
    assert.equal(fr.activeProvenance[0].isMath, true);
    const rec = makeCallRecorder();
    regProv.scene.draw(rec.S, tCheck);
    const mathCall = rec.calls.find((c) => c.m === 'math' && c.tex === renderedTex);
    const lblCall = rec.calls.find((c) => c.m === 'label' && (c.str === renderedTex || c.str === origTex));
    assert.ok(mathCall && mathCall.opts.size >= 52 && mathCall.opts.live === 1 && mathCall.opts.dimExempt === true && mathCall.opts.focus === false, `t=${tCheck}: dispatches ${renderedTex} to S.math at >=52px`);
    assert.equal(lblCall, undefined, `t=${tCheck}: never dispatches ${origTex} to S.label`);
    const arcCall = rec.calls.find((c) => c.m === 'path' && Array.isArray(c.pts) && c.pts.length >= 2);
    if (arcCall) {
      const endPt = arcCall.pts[arcCall.pts.length - 1];
      const tokDist = Math.hypot(endPt[0] - fr.activeProvenance[0].x, endPt[1] - fr.activeProvenance[0].y);
      assert.ok(tokDist >= 30, `t=${tCheck}: provenance dashed arc trims >=30px short of token center (got ${tokDist.toFixed(1)}px)`);
    }
  }
  const recPlain = makeCallRecorder();
  regProv.scene.draw(recPlain.S, 4.6);
  assert.ok(recPlain.calls.find((c) => c.m === 'label' && c.str === 'done'), 'plain label provenance still renders via S.label');
  assert.equal(recPlain.calls.find((c) => c.m === 'math' && c.tex === 'done'), undefined);

  const recMixed = makeCallRecorder();
  regProv.scene.draw(recMixed.S, 6.4);
  assert.ok(recMixed.calls.find((c) => c.m === 'label' && c.str === 'keep \\tfrac{1}{2} step'), 'mixed prose+TeX provenance dispatches via S.label (KaTeX island split)');
  assert.equal(recMixed.calls.find((c) => c.m === 'math' && c.tex === 'keep \\tfrac{1}{2} step'), undefined);

  // 2. Shallow rejected part passes minBracketH floor >= 104 (up to 140) to S.rejectMark
  const rejAssets = {
    order: ['pooledCard', 'tinyCard'],
    anchors: {
      pooledCard: { x: 300, y: 170, w: 800, h: 150 },
      tinyCard: { x: 300, y: 500, w: 400, h: 60 },
    },
    parts: {
      pooledCard: {
        box: { x: 300, y: 170, w: 800, h: 150 },
        draw(S, pState) {
          S.label(700, 245, 'pooled 78 vs 83', { size: 56, a: pState.effA });
        },
      },
      tinyCard: {
        box: { x: 300, y: 500, w: 400, h: 60 },
        draw(S, pState) {
          S.label(500, 530, 'tiny', { size: 44, a: pState.effA });
        },
      },
    },
  };
  const rejEp = {
    id: 's6-shallow-rej',
    scenes: [{
      id: 's01',
      initialParts: ['pooledCard', 'tinyCard'],
      beats: [{
        id: 'b0',
        durSec: 3.0,
        subCues: [{ at: 'start', rejected: [{ id: 'pooledCard', note: 'different mixes' }, { id: 'tinyCard', note: 'too small' }] }],
      }],
    }],
  };
  const regRej = Ink.video.register(rejEp, rejAssets, null);
  const recRej = makeCallRecorder();
  regRej.scene.draw(recRej.S, 1.0);
  const rmPooled = recRej.calls.find((c) => c.m === 'rejectMark' && c.opts.id === 'pooledCard');
  const rmTiny = recRej.calls.find((c) => c.m === 'rejectMark' && c.opts.id === 'tinyCard');
  assert.ok(rmPooled && rmPooled.opts.minBracketH === 140, `pooledCard (box.h=150) passes minBracketH=140, got ${rmPooled?.opts?.minBracketH}`);
  assert.ok(rmTiny && rmTiny.opts.minBracketH === 104, `tinyCard (box.h=60) passes minBracketH=104, got ${rmTiny?.opts?.minBracketH}`);
});

test('Sprint 6 Track B B1: Q-B timing envelope (0.6/0.5/3.5s min hold, 4.5s predict, lastClause start, smooth exit) and _partTag forwarding', () => {
  const { Ink } = loadVideoEnv();
  assert.equal(Ink.video.Q_ENTER_SEC, 0.6);
  assert.equal(Ink.video.Q_EXIT_SEC, 0.5);
  assert.equal(Ink.video.Q_HOLD_MIN_SEC, 3.5);
  assert.equal(Ink.video.DEFAULTS.predictHoldSec, 4.5);
  assert.equal(Ink.video.DEFAULTS.computeHoldSec, 6.5);

  const qbEp = {
    id: 's6-qb-timing',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [
        {
          id: 'b_short_clamp',
          narration: 'Look closely now. [pause breath]',
          predict: { prompt: 'What should happen after this short explicit hold?' },
          holds: { leadSec: 0.4, postSec: 1.0 },
        },
        {
          id: 'b_default_predict',
          narration: 'Now predict the next step. [pause breath]',
          think: { prompt: 'Which side grows faster here?' },
        },
        {
          id: 'b_compute',
          narration: 'Compute the ratio.',
          stop: 'compute',
          think: { prompt: 'What is 12 divided by 3?' },
        },
      ],
    }],
  };
  const qbAssets = {
    order: ['fig'],
    anchors: { fig: { x: 200, y: 180, w: 1200, h: 640 } },
    parts: {
      fig: {
        box: { x: 200, y: 180, w: 1200, h: 640 },
        draw(S, pState) {
          S.rect(200, 180, 1200, 640, { c: 'c1', a: pState.effA });
        },
      },
    },
  };

  const reg = Ink.video.register(qbEp, qbAssets, null);
  const tl = reg.timeline;
  assert.equal(tl.beats[0].holdSec, 3.5, 'postSec: 1.0 on predict beat is clamped up to Q_HOLD_MIN_SEC=3.5');
  assert.equal(tl.beats[1].holdSec, 4.5, 'default predict/think beat uses predictHoldSec=4.5');
  assert.equal(tl.beats[2].holdSec, 6.5, 'default compute stop uses computeHoldSec=6.5');

  // b_short_clamp: t0 starts at lastClause.end (< voiceEnd because of trailing [pause breath])
  const b0 = tl.beats[0];
  const th0 = tl.thinkOps[0];
  assert.ok(th0.t0 < b0.voiceEnd - 1.0, `th0.t0 (${th0.t0}) starts at lastClause.end before trailing [pause breath] (voiceEnd=${b0.voiceEnd})`);
  assert.equal(th0.t0, b0.clauses[b0.clauses.length - 1].end);
  assert.ok(th0.t1 - th0.t0 >= 3.5 + 1.5, 'trailing [pause breath] adds to stop window while preserving >= 3.5s postSec');

  // Verify A >= 0.99 dwell duration >= 2.4s on minimum 3.5s hold via direct evalThinkAt or subCue-free 3.5s beat
  const minEp = {
    id: 's6-qb-min',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [{
        id: 'b_min',
        narration: 'Check.',
        think: { prompt: 'Hold for minimum window?' },
        holds: { leadSec: 0.4, postSec: 1.0 },
      }],
    }],
  };
  const minReg = Ink.video.register(minEp, qbAssets, null);
  const minTh = minReg.timeline.thinkOps[0];
  assert.ok(Math.abs((minTh.t1 - minTh.t0) - 3.5) < 1e-4);
  let fullReadableSec = 0;
  for (let u = 0; u <= 3.5; u += 0.05) {
    const fr = Ink.video.evaluateFrame(minReg.timeline, minTh.t0 + u, qbAssets, false, {});
    if (fr.think.active && fr.think.A >= 0.99) fullReadableSec += 0.05;
  }
  assert.ok(fullReadableSec >= 2.35, `A >= 0.99 dwell >= 2.4s on 3.5s hold (got ${fullReadableSec.toFixed(2)}s)`);

  // Probe b_default_predict (predictHoldSec=4.5) at enter 0.3s, read 1.9s, and exit 4.2s
  const th1 = tl.thinkOps[1];
  const th1NoBreathEp = {
    id: 's6-qb-default-45',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [{
        id: 'b1',
        narration: 'Predict now.',
        think: { prompt: 'What happens next?' },
      }],
    }],
  };
  const reg45 = Ink.video.register(th1NoBreathEp, qbAssets, null);
  const op45 = reg45.timeline.thinkOps[0];
  assert.ok(Math.abs((op45.t1 - op45.t0) - 4.5) < 1e-4);

  const frEnter = Ink.video.evaluateFrame(reg45.timeline, op45.t0 + 0.3, qbAssets, false, {});
  assert.equal(frEnter.think.active, true);
  assert.ok(frEnter.think.A > 0.7 && frEnter.think.A < 0.95, `enter u=0.3s ramps A cleanly (${frEnter.think.A})`);
  assert.ok(frEnter.think.dy > 0, `enter u=0.3s rises in (dy=${frEnter.think.dy})`);
  assert.ok(frEnter.think.dimK > 0.5 && frEnter.think.dimK < 1.0);

  const frRead = Ink.video.evaluateFrame(reg45.timeline, op45.t0 + 1.9, qbAssets, false, {});
  assert.equal(frRead.think.active, true);
  assert.ok(frRead.think.A >= 0.999, `read u=1.9s holds peak A (${frRead.think.A})`);
  assert.equal(frRead.think.exit, 0);
  assert.ok(frRead.think.dwell > 0.3 && frRead.think.dwell < 0.45);
  assert.ok(Math.abs(frRead.think.dimK - 1) < 1e-6);

  const frExit = Ink.video.evaluateFrame(reg45.timeline, op45.t0 + 4.2, qbAssets, false, {});
  assert.equal(frExit.think.active, true, 'active across [t0, t1] during exit');
  assert.ok(frExit.think.exit > 0.2 && frExit.think.exit < 0.8, `exit u=4.2s runs 0.5s curve (${frExit.think.exit})`);
  assert.ok(frExit.think.A > 0.2 && frExit.think.A < 0.8);
  assert.ok(frExit.think.dy < 0, `exit lifts out (dy=${frExit.think.dy})`);
  assert.ok(frExit.think.dimK > 0.2 && frExit.think.dimK < 0.8);

  const frNearEnd = Ink.video.evaluateFrame(reg45.timeline, op45.t1 - 0.02, qbAssets, false, {});
  assert.equal(frNearEnd.think.active, true);
  assert.ok(frNearEnd.think.A < 0.02, `smoothly approaches 0 before t1 (zero snap-off, got ${frNearEnd.think.A})`);

  // Verify _partTag forwarded by withPartTransform
  const rec = makeCallRecorder();
  reg.scene.draw(rec.S, th1.t0 - 0.2);
  const partGroupCall = rec.calls.find((c) => c.m === 'g' && c.opts && c.opts._partTag === 'fig');
  assert.ok(partGroupCall, 'withPartTransform forwards _partTag: pState.id on S.g');
});

test('Sprint 6 Final R2: beat.compute/string predict stops, short recorded & late subCue exit without bleed, provenance interval dedup, and 0.35 fallback dim', () => {
  // 1. L1-M1: standalone beat.compute object, string beat.predict, string beat.compute
  const { Ink } = loadVideoEnv();
  const stopAssets = {
    order: ['fig'],
    anchors: { fig: { x: 200, y: 180, w: 1200, h: 640 } },
    parts: {
      fig: {
        box: { x: 200, y: 180, w: 1200, h: 640 },
        draw(S, pState) { S.rect(200, 180, 1200, 640, { c: 'c1', a: pState.effA }); },
      },
    },
  };
  const computeEp = {
    id: 's6-compute-str-stops',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [
        { id: 'b_comp_obj', narration: 'Compute.', compute: { prompt: 'How many?' } },
        { id: 'b_pred_str', narration: 'Predict.', predict: 'Which wins?' },
        { id: 'b_comp_str', narration: 'Calculate.', compute: 'Add 2 and 3' },
      ],
    }],
  };
  const compReg = Ink.video.register(computeEp, stopAssets, null);
  const compTl = compReg.timeline;
  assert.equal(compTl.beats[0].holdSec, 6.5, 'standalone beat.compute object gets 6.5s computeHoldSec');
  assert.equal(compTl.beats[1].holdSec, 4.5, 'standalone string beat.predict gets 4.5s predictHoldSec');
  assert.equal(compTl.beats[2].holdSec, 6.5, 'standalone string beat.compute gets 6.5s computeHoldSec');
  assert.equal(compTl.thinkOps.length, 3);
  assert.equal(compTl.thinkOps[0].prompt, 'How many?');
  assert.equal(compTl.thinkOps[1].prompt, 'Which wins?');
  assert.equal(compTl.thinkOps[2].prompt, 'Add 2 and 3');
  assert.equal(compTl.holds.filter((h) => h.kind === 'predict').length, 3, 'all 3 stops classify as predict holdKind');

  // 2. L1-M2: short 2s recorded beat (non-final & final) never extends t1 past bt.end and exits cleanly
  const shortRecEp = {
    id: 's6-short-recorded',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [
        { id: 'b_rec_short', narration: 'Look.', think: { prompt: 'Fast beat?' } },
        { id: 'b_next', narration: 'Next beat continues here without card bleed.' },
      ],
    }],
  };
  const shortCues = {
    beats: {
      b_rec_short: {
        durSec: 2.0,
        leadSec: 0.2,
        holdSec: 0.37,
        clauses: [{ index: 0, text: 'Look.', beatStartSec: 0, beatEndSec: 1.43 }],
        pauses: [],
      },
      b_next: {
        durSec: 3.0,
        leadSec: 0.2,
        holdSec: 0.8,
        clauses: [{ index: 0, text: 'Next beat continues here without card bleed.', beatStartSec: 0, beatEndSec: 2.0 }],
        pauses: [],
      },
    },
  };
  const shortReg = Ink.video.register(shortRecEp, stopAssets, shortCues);
  const shortTh = shortReg.timeline.thinkOps[0];
  assert.ok(shortTh && Math.abs(shortTh.t0 - 1.63) < 1e-4, `short recorded stop starts at voiceEnd 1.63s (got ${shortTh?.t0})`);
  assert.ok(Math.abs(shortTh.t1 - 2.0) < 1e-4, `short recorded stop clamps t1 to bt.end=2.0 (got ${shortTh?.t1})`);
  const frMidShort = Ink.video.evaluateFrame(shortReg.timeline, 1.815, stopAssets, false, {});
  assert.ok(frMidShort.think.active && frMidShort.think.A >= 0.99, `short recorded card reaches full A=1 mid-hold (got ${frMidShort.think.A})`);
  const frEndShort = Ink.video.evaluateFrame(shortReg.timeline, 2.0, stopAssets, false, {});
  assert.ok(frEndShort.think.exit >= 0.99 && frEndShort.think.A <= 0.001 && frEndShort.think.dimK <= 0.001, `short recorded card exits smoothly to A=0 at t1=2.0 (exit=${frEndShort.think.exit}, A=${frEndShort.think.A})`);
  const frNextBeat = Ink.video.evaluateFrame(shortReg.timeline, 2.1, stopAssets, false, {});
  assert.equal(frNextBeat.think.active, false, 'short recorded stop NEVER bleeds into following beat');

  // Late draft subCue at voiceEnd (2.4s available hold < 3.5s) exits cleanly at bt.end
  const lateSubEp = {
    id: 's6-late-subcue',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [{
        id: 'b_late',
        narration: 'Watch the change.',
        subCues: [{ at: 'voiceEnd', think: 'How many?' }],
      }],
    }],
  };
  const lateReg = Ink.video.register(lateSubEp, stopAssets, null);
  const lateBt = lateReg.timeline.beats[0];
  const lateTh = lateReg.timeline.thinkOps[0];
  assert.ok(Math.abs(lateTh.t1 - lateBt.end) < 1e-4, `late subCue clamps t1 to bt.end=${lateBt.end} (got ${lateTh.t1})`);
  const frLateMid = Ink.video.evaluateFrame(lateReg.timeline, (lateTh.t0 + lateTh.t1) * 0.5, stopAssets, false, {});
  assert.ok(frLateMid.think.active && frLateMid.think.A >= 0.99);
  const frLateEnd = Ink.video.evaluateFrame(lateReg.timeline, lateTh.t1, stopAssets, false, {});
  assert.ok(frLateEnd.think.exit >= 0.99 && frLateEnd.think.A <= 0.001, `late subCue completes exit=1, A=0 at t1 (got exit=${frLateEnd.think.exit}, A=${frLateEnd.think.A})`);

  // 3. L1-m2: compileTimeline preserves two provenance-mid keyframes with distinct [t0, t1] intervals within 0.02s
  const provCloseEp = {
    id: 's6-prov-close',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [{
        id: 'b0',
        durSec: 3.4839,
        provenance: [
          { from: 'fig', to: 'fig', symbol: 'a', at: 3.4639, dur: 0.05 },
          { from: 'fig', to: 'fig', symbol: 'b', at: 3.4739, dur: 0.05 },
        ],
      }],
    }],
  };
  const provCloseReg = Ink.video.register(provCloseEp, stopAssets, null);
  const closeKfs = provCloseReg.timeline.keyframes.filter((k) => k.kind === 'provenance-mid');
  assert.equal(closeKfs.length, 2, 'both provenance-mid keyframes preserved when [t0, t1] intervals differ');
  assert.deepEqual(Array.from(closeKfs, (k) => k.t), [3.4739, 3.4789]);
  const frFirstMid = Ink.video.evaluateFrame(provCloseReg.timeline, 3.4739, stopAssets, false, {});
  const f2AtFirstMid = frFirstMid.activeProvenance.find((p) => Math.abs(p.t0 - 3.4739) < 1e-4);
  assert.ok(!f2AtFirstMid || f2AtFirstMid.a === 0, 'second flight is at alpha=0 at 3.4739 (so 3.4789 midpoint is essential)');
  for (const kf of closeKfs) {
    const fr = Ink.video.evaluateFrame(provCloseReg.timeline, kf.t, stopAssets, false, {});
    const op = fr.activeProvenance.find((p) => Math.abs(p.t0 - kf.t0) < 1e-4 && Math.abs(p.t1 - kf.t1) < 1e-4);
    assert.ok(op && op.a > 0.5, `flight [${kf.t0}, ${kf.t1}] is visible at its midpoint ${kf.t}`);
  }

  // 4. L1-m3: standalone video-stage without Ink.cue / Ink.riso agrees with ROSE_FOCUS.dim (0.35)
  const standaloneCtx = vm.createContext({
    Ink: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mix: (a, b, t) => a + (b - a) * t },
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp, parseFloat, parseInt, isFinite, isNaN,
    console: { log() {}, warn() {}, error() {} },
  });
  standaloneCtx.globalThis = standaloneCtx;
  vm.runInContext(read('engine/video-stage.js'), standaloneCtx, { filename: 'engine/video-stage.js' });
  const standaloneEp = {
    id: 's6-standalone-dim',
    scenes: [{
      id: 's01',
      initialParts: ['a', 'b'],
      beats: [{ id: 'b0', durSec: 4.0, subCues: [{ at: 'start', focus: ['a'] }] }],
    }],
  };
  const standaloneAssets = {
    order: ['a', 'b'],
    anchors: { a: { x: 200, y: 200, w: 300, h: 200 }, b: { x: 800, y: 200, w: 300, h: 200 } },
    parts: { a: { draw() {} }, b: { draw() {} } },
  };
  const stTl = standaloneCtx.Ink.video.compileTimeline(standaloneEp, null, {});
  const stFr = standaloneCtx.Ink.video.evaluateFrame(stTl, 2.5, standaloneAssets, false, {});
  assert.ok(Math.abs(stFr.partStates.b.effA - 0.35) < 1e-4, `standalone fallback Rose dim must be 0.35 (got ${stFr.partStates.b.effA})`);
});

test('Sprint 6 Q-B think-mid keyframes & transientFade probe metadata during enter/peak/exit', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true, withKatex: true });
  const mkAssets = () => ({
    order: ['fig'],
    anchors: { fig: { x: 200, y: 180, w: 1200, h: 640 } },
    parts: {
      fig: {
        box: { x: 200, y: 180, w: 1200, h: 640 },
        draw(S, pState) { S.rect(200, 180, 1200, 640, { c: 'c1', a: pState.effA }); },
      },
    },
  });

  // 1. Beat-level think stop (4.5s) + subCue think stop emit think-mid keyframes at (t0 + t1) / 2
  const ep = {
    id: 's6-qb-think-mid-fade',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [
        {
          id: 'b_beat_think',
          narration: 'Predict.',
          think: { prompt: 'What share of people need immunity?' },
        },
        {
          id: 'b_sub_think',
          narration: 'Now pause to check the term.',
          subCues: [{ at: 'clause:0', think: 'Which term wins?' }],
        },
      ],
    }],
  };
  const assets = mkAssets();
  const reg = Ink.video.register(ep, assets, null);
  const tl = reg.timeline;
  assert.equal(tl.thinkOps.length, 2);

  const th0 = tl.thinkOps[0];
  const expectedMid0 = Number(((th0.t0 + th0.t1) * 0.5).toFixed(4));
  const kf0 = tl.keyframes.find((k) => k.kind === 'think-mid' && k.beatId === 'b_beat_think');
  assert.ok(kf0, 'beat-level think stop emits think-mid keyframe');
  assert.equal(kf0.t, expectedMid0, `think-mid t equals (t0 + t1) / 2 (${expectedMid0})`);
  const frMid0 = Ink.video.evaluateFrame(tl, kf0.t, assets, false, {});
  assert.equal(frMid0.think.active, true);
  assert.ok(frMid0.think.A >= 0.999, `think-mid samples peak A=1.0 (got ${frMid0.think.A})`);

  const th1 = tl.thinkOps[1];
  const expectedMid1 = Number(((th1.t0 + th1.t1) * 0.5).toFixed(4));
  const kf1 = tl.keyframes.find((k) => k.kind === 'think-mid' && k.beatId === 'b_sub_think');
  assert.ok(kf1, 'subCue think stop emits think-mid keyframe');
  assert.equal(kf1.t, expectedMid1, `subCue think-mid t equals (t0 + t1) / 2 (${expectedMid1})`);

  // 2. Mount and verify probe().items carries transientFade: true on enter/exit and falsy at peak
  const ctrl = Ink.mount(dom.root, { scene: reg.scene, look: 'plate', pal: 'rose', clipToPlate: false });
  const getPromptItems = (pr) => (pr.items || []).filter((it) => it.kind === 'label' && /What share|immunity/i.test(it.str || ''));

  const prEnter = ctrl.probe(th0.t0 + 0.3);
  const enterItems = getPromptItems(prEnter);
  assert.ok(enterItems.length >= 1, 'Q-B prompt rendered at enter u=0.3s');
  assert.ok(enterItems.every((it) => it.effA < 0.99 && it.transientFade === true), `enter items tagged transientFade:true (${JSON.stringify(enterItems)})`);

  const prPeak = ctrl.probe(th0.t0 + 1.9);
  const peakItems = getPromptItems(prPeak);
  assert.ok(peakItems.length >= 1, 'Q-B prompt rendered at peak u=1.9s');
  assert.ok(peakItems.every((it) => it.effA >= 0.99 && !it.transientFade), `peak u=1.9s items have falsy transientFade (${JSON.stringify(peakItems)})`);

  const prThinkMid = ctrl.probe(kf0.t);
  const midItems = getPromptItems(prThinkMid);
  assert.ok(midItems.length >= 1, 'Q-B prompt rendered at think-mid');
  assert.ok(midItems.every((it) => it.effA >= 0.99 && !it.transientFade), 'think-mid items have effA>=0.99 and falsy transientFade');

  const prExit = ctrl.probe(th0.t0 + 4.2);
  const exitItems = getPromptItems(prExit);
  assert.ok(exitItems.length >= 1, 'Q-B prompt rendered at exit u=4.2s');
  assert.ok(exitItems.every((it) => it.effA < 0.99 && it.transientFade === true), `exit u=4.2s items tagged transientFade:true (${JSON.stringify(exitItems)})`);

  const b0EndT = Number((tl.beats[0].end - 0.12).toFixed(4));
  const prBeatEnd = ctrl.probe(b0EndT);
  const endItems = getPromptItems(prBeatEnd);
  assert.ok(endItems.length >= 1, 'Q-B prompt rendered in smooth exit tail at beat-end');
  assert.ok(endItems.every((it) => it.effA < 0.99 && it.transientFade === true), `beat-end tail items tagged transientFade:true (${JSON.stringify(endItems)})`);

  const rc = checkRestingContrast([
    { t: kf0.t, kind: 'think-mid', beatId: 'b_beat_think', settled: false, probe: prThinkMid },
    { t: b0EndT, kind: 'beat-end', beatId: 'b_beat_think', settled: true, probe: prBeatEnd },
  ]);
  assert.equal(rc.pass, true, `checkRestingContrast passes on think-mid + settled beat-end (${JSON.stringify(rc.violations)})`);
  ctrl.destroy();

  // 3. Greek-containing Q-B prompt routes through KaTeX islands (useIslands) and also propagates transientFade
  const greekEp = {
    id: 's6-qb-greek-fade',
    scenes: [{
      id: 's01',
      initialParts: ['fig'],
      beats: [{ id: 'bg', narration: 'Think.', think: { prompt: 'What share of \u03c3?' } }],
    }],
  };
  const greekReg = Ink.video.register(greekEp, mkAssets(), null);
  const greekTh = greekReg.timeline.thinkOps[0];
  const greekHost = dom.document.createElement('div');
  const greekCtrl = Ink.mount(greekHost, { scene: greekReg.scene, look: 'plate', pal: 'rose', clipToPlate: false });
  const getGreekItems = (pr) => (pr.items || []).filter((it) => it.kind === 'label' && /\u03c3|What share/.test(it.str || ''));

  const gEnter = getGreekItems(greekCtrl.probe(greekTh.t0 + 0.3));
  assert.ok(gEnter.length >= 1 && gEnter.every((it) => it.effA < 0.99 && it.transientFade === true), 'KaTeX-island Q-B prompt sets transientFade:true at enter');
  const gPeak = getGreekItems(greekCtrl.probe(greekTh.t0 + 1.9));
  assert.ok(gPeak.length >= 1 && gPeak.every((it) => it.effA >= 0.99 && !it.transientFade), 'KaTeX-island Q-B prompt has falsy transientFade at peak');
  const gExit = getGreekItems(greekCtrl.probe(greekTh.t0 + 4.2));
  assert.ok(gExit.length >= 1 && gExit.every((it) => it.effA < 0.99 && it.transientFade === true), 'KaTeX-island Q-B prompt sets transientFade:true at exit');
  greekCtrl.destroy();
});

test('Sprint 6 draftBeatTiming trailing-pause absorption 1:1 parity with cli/audio.mjs', () => {
  const { Ink } = loadVideoEnv();

  // 1. Non-stop beat ending in [pause breath] (1.70 s) absorbs into post-hold without double-stacking
  const bBreath = {
    id: 'b_breath',
    narration: 'Look at the curve now. [pause breath]',
    holds: { leadSec: 0.3, postSec: 1.5 },
  };
  const dBreath = Ink.video.draftBeatTiming(bBreath);
  const breathSpeechDur = Number((dBreath.clauses[0].beatEndSec - dBreath.clauses[0].beatStartSec).toFixed(4));
  assert.equal(dBreath.holdSec, 0, '1.70s trailing [pause breath] fully absorbs 1.50s rawHoldSec to 0');
  assert.equal(dBreath.durSec, Number((0.3 + breathSpeechDur + 1.7).toFixed(4)), 'durSec does not double-stack 1.50s holdSec');

  const tlBreath = Ink.video.compileTimeline({
    id: 's6-trailing-pause-gap',
    scenes: [{
      id: 's01',
      beats: [
        bBreath,
        { id: 'b2', narration: 'Next sentence.', holds: { leadSec: 0.3, postSec: 1.5 } },
      ],
    }],
  }, null);
  assert.equal(tlBreath.beats[0].holdSec, 0);
  const interBeatGap = Number((tlBreath.beats[1].voiceStart - tlBreath.beats[0].clauses[0].end).toFixed(4));
  assert.equal(interBeatGap, 2.0, 'total inter-beat gap (1.70s breath + 0s hold + 0.30s next lead) equals 2.00s, not 3.50s');

  const dBreathDefault = Ink.video.draftBeatTiming({ id: 'b_breath_def', narration: 'Look at the curve now. [pause breath]' });
  assert.equal(dBreathDefault.holdSec, 0.7, 'default DEFAULTS.holdSec=2.4 minus 1.70s breath equals 0.7s');

  // 2. Non-stop beat ending in [pause 0.7] (0.70 s) -> effectiveHoldSec = 0.80 s (1.50 - 0.70)
  const d07 = Ink.video.draftBeatTiming({
    id: 'b_07',
    narration: 'Check the slope. [pause 0.7]',
    holds: { leadSec: 0.3, postSec: 1.5 },
  });
  const d07Speech = Number((d07.clauses[0].beatEndSec - d07.clauses[0].beatStartSec).toFixed(4));
  assert.equal(d07.holdSec, 0.8, '0.70s trailing pause leaves 0.80s effective holdSec (1.50 - 0.70)');
  assert.equal(d07.durSec, Number((0.3 + d07Speech + 0.7 + 0.8).toFixed(4)));

  // Mid-beat pause untouched; only trailing pause absorbed
  const dMidAndTrail = Ink.video.draftBeatTiming({
    id: 'b_mid_trail',
    narration: 'Part one [pause 1.0] part two [pause 0.7]',
    holds: { leadSec: 0.3, postSec: 1.5 },
  });
  assert.equal(dMidAndTrail.holdSec, 0.8, 'only trailing 0.70s absorbed; mid-beat 1.0s untouched');

  // Beat ending in speech after a mid-beat pause -> trailingPauseSec = 0
  const dMidOnly = Ink.video.draftBeatTiming({
    id: 'b_mid_only',
    narration: 'Part one [pause breath] part two.',
    holds: { leadSec: 0.3, postSec: 1.5 },
  });
  assert.equal(dMidOnly.holdSec, 1.5, 'mid-beat [pause breath] followed by speech leaves holdSec=1.5 unchanged');

  // 3. Two consecutive trailing pauses ([pause 0.7] [pause 0.5]) -> subtracts 1.20 s; clamps at 0 if larger
  const dTwoTrail = Ink.video.draftBeatTiming({
    id: 'b_two_trail',
    narration: 'Two pauses follow. [pause 0.7] [pause 0.5]',
    holds: { leadSec: 0.3, postSec: 1.5 },
  });
  assert.equal(dTwoTrail.holdSec, 0.3, 'two consecutive trailing pauses (0.7 + 0.5 = 1.2s) leave 0.3s (1.5 - 1.2)');

  const dTwoTrailDefault = Ink.video.draftBeatTiming({
    id: 'b_two_trail_def',
    narration: 'Two pauses follow. [pause 0.7] [pause 0.5]',
  });
  assert.equal(dTwoTrailDefault.holdSec, 1.2, 'default 2.4s minus 1.20s consecutive trailing pauses equals 1.2s');

  const dOverClamp = Ink.video.draftBeatTiming({
    id: 'b_over_clamp',
    narration: 'Long tail. [pause 1.0] [pause 0.8]',
    holds: { leadSec: 0.3, postSec: 1.5 },
  });
  assert.equal(dOverClamp.holdSec, 0, 'trailing pauses exceeding rawHoldSec clamp holdSec to 0 (never negative)');

  // 4. Pause-only beat (hasSpeech === false) -> trailingPauseSec = 0, rawHoldSec unchanged
  const dPauseOnly = Ink.video.draftBeatTiming({
    id: 'b_pause_only',
    narration: '[pause breath]',
    holds: { leadSec: 0.3, postSec: 1.5 },
  });
  assert.equal(dPauseOnly.clauses.length, 0);
  assert.equal(dPauseOnly.holdSec, 1.5, 'pause-only beat preserves rawHoldSec=1.5 unchanged');
  assert.equal(dPauseOnly.durSec, 3.5, 'pause-only beat durSec equals 0.3 + 1.7 + 1.5 = 3.5');

  const dPauseOnlyDefault = Ink.video.draftBeatTiming({
    id: 'b_pause_only_def',
    narration: '[pause 0.7] [pause 0.5]',
  });
  assert.equal(dPauseOnlyDefault.clauses.length, 0);
  assert.equal(dPauseOnlyDefault.holdSec, 2.4, 'pause-only beat preserves default DEFAULTS.holdSec=2.4 unchanged');

  // 5. Question-stop beats (think / predict / compute) ending in [pause breath] keep rawHoldSec unchanged
  const dThink = Ink.video.draftBeatTiming({
    id: 'b_q_think',
    narration: 'Think carefully. [pause breath]',
    think: { prompt: 'Which side increases?' },
  });
  assert.equal(dThink.holdSec, 4.5, 'think beat ending in [pause breath] keeps predictHoldSec=4.5 unchanged');

  const dPredClamp = Ink.video.draftBeatTiming({
    id: 'b_q_pred_clamp',
    narration: 'Look closely. [pause breath]',
    predict: { prompt: 'What changes?' },
    holds: { leadSec: 0.3, postSec: 1.0 },
  });
  assert.equal(dPredClamp.holdSec, 3.5, 'predict beat ending in [pause breath] keeps Q_HOLD_MIN_SEC=3.5 unchanged');

  const dCompute = Ink.video.draftBeatTiming({
    id: 'b_q_compute',
    narration: 'Work it out. [pause breath]',
    compute: { prompt: 'What is 3 * 7?' },
  });
  assert.equal(dCompute.holdSec, 6.5, 'compute beat ending in [pause breath] keeps computeHoldSec=6.5 unchanged');

  const dStopExplicit = Ink.video.draftBeatTiming({
    id: 'b_q_stop_explicit',
    narration: 'Pause and check. [pause breath]',
    stop: 'predict',
    holds: { postSec: 5.0 },
  });
  assert.equal(dStopExplicit.holdSec, 5.0, 'explicit postSec=5.0 on question-stop beat stays 5.0 unchanged');

  const tlStop = Ink.video.compileTimeline({
    id: 's6-qstop-breath-window',
    scenes: [{
      id: 's01',
      beats: [
        {
          id: 'b_stop',
          narration: 'Predict the value. [pause breath]',
          think: { prompt: 'What is next?' },
          holds: { leadSec: 0.3, postSec: 4.5 },
        },
      ],
    }],
  }, null);
  const btStop = tlStop.beats[0];
  const thStop = tlStop.thinkOps[0];
  assert.equal(btStop.holdSec, 4.5);
  assert.equal(thStop.t0, btStop.clauses[0].end, 'thinkOps starts at lastClause.end');
  assert.equal(thStop.t1, btStop.end, 'thinkOps ends at bt.end');
  assert.equal(Number((thStop.t1 - thStop.t0).toFixed(4)), 6.2, 'thinkOps preserves full 1.70s breath + 4.50s hold window');
});

test('Sprint 6 Q-B Exclusive Focus in Ink.video: renders above Layer 5/6, dims & S2-blurs all background layers across hold, preserves 4.5s/6.5s default dwell', () => {
  const { Ink, dom } = loadVideoEnv({ withDom: true, withKatex: true });

  // 1. Default dwell constants and compiled timelines
  assert.equal(Ink.video.DEFAULTS.predictHoldSec, 4.5);
  assert.equal(Ink.video.DEFAULTS.computeHoldSec, 6.5);
  assert.equal(Ink.video.Q_HOLD_MIN_SEC, 3.5);

  const dwellEp = {
    id: 'qb-dwell-defaults',
    scenes: [{
      id: 's01',
      beats: [
        { id: 'b_think', narration: 'Look here.', think: { prompt: 'What happens next?' } },
        { id: 'b_predict', narration: 'Look here.', predict: { prompt: 'Predict the output.' } },
        { id: 'b_compute', narration: 'Look here.', compute: { prompt: 'Compute the sum.' } },
      ],
    }],
  };
  const dwellTl = Ink.video.compileTimeline(dwellEp, null);
  assert.equal(dwellTl.beats[0].holdSec, 4.5);
  assert.equal(dwellTl.beats[1].holdSec, 4.5);
  assert.equal(dwellTl.beats[2].holdSec, 6.5);
  assert.ok(Math.abs((dwellTl.thinkOps[0].t1 - dwellTl.thinkOps[0].t0) - 4.5) < 1e-4);
  assert.ok(Math.abs((dwellTl.thinkOps[1].t1 - dwellTl.thinkOps[1].t0) - 4.5) < 1e-4);
  assert.ok(Math.abs((dwellTl.thinkOps[2].t1 - dwellTl.thinkOps[2].t0) - 6.5) < 1e-4);

  // 2. Z-order & exclusive focus across Layer 1..6 + ponder (Layer 7)
  const drawEvents = [];
  const ep = {
    id: 'qb-video-layers',
    scenes: [{
      id: 's01',
      beats: [{
        id: 'b1',
        narration: 'Check the sample against the rejected guess.',
        subCues: [
          {
            at: 'start',
            reveal: ['main', 'trap'],
            focus: ['main'],
            rejected: [{ id: 'trap', tag: 'wrong' }],
            cues: [['mark', 'main', 'box']],
            provenance: { from: 'main', to: 'trap', text: 'move 1', dur: 12 },
          },
        ],
        think: { prompt: 'Why is the guess rejected?' },
      }],
    }],
  };
  const assets = {
    order: ['main', 'trap'],
    anchors: {
      main: { x: 260, y: 260, w: 360, h: 200 },
      trap: { x: 1120, y: 260, w: 360, h: 200 },
    },
    parts: {
      main: {
        box: { x: 260, y: 260, w: 360, h: 200 },
        layers: {
          content(S, pState) {
            drawEvents.push('layer3-content-main');
            S.circle(440, 360, 68, { id: 'mainCirc', c: 'c3', fill: 'crayon', a: pState.effA });
            S.label(440, 500, 'Lit main', { id: 'mainLbl', size: 46, c: 'c3', a: pState.effA });
          },
          over(S) {
            drawEvents.push('layer5-over-main');
            S.label(440, 210, 'Layer 5 over', { id: 'overLbl', size: 42, c: 'c1', dim: false });
          },
        },
      },
      trap: {
        box: { x: 1120, y: 260, w: 360, h: 200 },
        layers: {
          content(S, pState) {
            drawEvents.push('layer3-content-trap');
            S.label(1300, 360, 'Old guess', { id: 'trapLbl', size: 46, c: 'c2', a: pState.effA });
          },
          reject() {
            drawEvents.push('layer6-reject-trap');
          },
        },
      },
    },
  };

  const reg = Ink.video.register(ep, assets, null);
  const th = reg.timeline.thinkOps[0];
  const tMid = th.t0 + 1.9;
  const rec = makeCallRecorder();
  drawEvents.length = 0;
  reg.scene.draw(rec.S, tMid);

  const idxOver = drawEvents.indexOf('layer5-over-main');
  const idxReject = drawEvents.indexOf('layer6-reject-trap');
  const idxRejCall = rec.calls.findIndex((c) => c.m === 'rejectMark');
  const idxCueMark = rec.calls.findIndex((c) => c.m === 'path' && c.opts && c.opts.c === 'c3');
  const idxPonderFocus = rec.calls.findIndex((c) => c.m === 'focus' && c.cfg && c.cfg.thinkFocus === true);
  assert.ok(idxOver >= 0 && idxReject > idxOver, 'Layer 6 executes after Layer 5');
  assert.ok(idxRejCall >= 0 && idxCueMark >= 0 && idxPonderFocus > idxRejCall && idxPonderFocus > idxCueMark,
    'ponder Q-B executes strictly AFTER Layer 5 cues/over/provenance and Layer 6 rejectMark');

  // 3. Full mounted Rose & Night probe verification across hold (u=1.9 and u=3.6)
  for (const pal of ['rose', 'night']) {
    const expectedDim = pal === 'night' ? 0.42 : Ink.riso.ROSE_FOCUS.dim;
    const ctrl = Ink.mount(dom.root, { scene: reg.scene, look: 'plate', pal, t: tMid });
    for (const uCheck of [1.9, 2.9, 3.6]) {
      const pr = ctrl.probe(th.t0 + uCheck);
      assert.ok(pr.thinkCard && pr.thinkCard.active && pr.thinkCard.A === 1, `${pal} u=${uCheck}: Q-B card active at peak`);
      assert.equal(pr.focusBlurs.length, 0, `${pal} u=${uCheck}: zero disallowed focusBlurs`);
      assert.equal(checkThinkCardUnfocused(pr).pass, true, `${pal} u=${uCheck}: checkThinkCardUnfocused passes (${JSON.stringify(checkThinkCardUnfocused(pr).violations)})`);
      const mainLbl = pr.items.find((it) => it.id === 'mainLbl');
      const overLbl = pr.items.find((it) => it.id === 'overLbl');
      const rejNote = pr.items.find((it) => it.kind === 'reject-note');
      const provLbl = pr.items.find((it) => it.str === 'move 1');
      for (const [nm, it] of [['mainLbl', mainLbl], ['overLbl', overLbl], ['rejNote', rejNote], ['provLbl', provLbl]]) {
        assert.ok(it, `${pal} u=${uCheck}: missing ${nm}`);
        if (nm === 'provLbl' && uCheck > 3.0) {
          assert.ok(it.effA <= expectedDim + 0.02, `${pal} u=${uCheck}: ${nm} effA=${it.effA} <= ${expectedDim}`);
        } else {
          assert.ok(Math.abs(it.effA - expectedDim) <= 0.02, `${pal} u=${uCheck}: ${nm} effA=${it.effA} matches ${expectedDim}`);
        }
        if (pal === 'rose') assert.equal(it.s2Blurred, true, `rose u=${uCheck}: ${nm} has s2Blurred=true`);
      }
      const cardLbl = pr.items.find((it) => it.isThinkCard === true);
      assert.ok(cardLbl && cardLbl.effA >= 0.99 && !cardLbl.s2Blurred, `${pal} u=${uCheck}: Q-B card prompt crisp`);
    }
    ctrl.destroy();
  }
});
