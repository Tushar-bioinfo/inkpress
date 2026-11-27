import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import {
  DEFAULT_LIMITS,
  checkFocusPaletteOnlyLive,
  checkFocusRules,
  checkMotionLiveness,
  checkNoContainerGlow,
  checkRestingContrast,
  checkRoseHueKept,
  checkRoseNoFlip,
  checkTextBackdrop,
  evaluate,
  isAllowedLightFilter,
  isAllowedNightGlowFilter,
  runLint,
} from '../tools/lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ENGINE_VERIFY_DIR = path.join(os.tmpdir(), 'inkpress-focus-glow-verify');

function makeDomStub() {
  const byId = new Map();
  function makeClassList(elRef) {
    const set = new Set();
    return {
      add: (...cs) => {
        for (const c of cs) set.add(c);
        elRef._syncClassFromSet(set);
      },
      remove: (...cs) => {
        for (const c of cs) set.delete(c);
        elRef._syncClassFromSet(set);
      },
      contains: (c) => set.has(c) || String(elRef.className || '').split(/\s+/).includes(c),
      toggle: (c, f) => {
        if (f === undefined ? !set.has(c) : f) set.add(c);
        else set.delete(c);
        elRef._syncClassFromSet(set);
      },
    };
  }
  function makeEl(tag) {
    const attrs = {};
    const children = [];
    let _innerHTML = '';
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      style: {
        setProperty(k, v) { this[k] = String(v); },
        getPropertyValue(k) { return this[k] || ''; },
        removeProperty(k) { delete this[k]; },
      },
      dataset: {},
      children,
      parentNode: null,
      clientWidth: 1920,
      clientHeight: 1080,
      offsetWidth: 160,
      offsetHeight: 48,
      _fgGroup: null,
      _defs: null,
      _syncClassFromSet(set) {
        const merged = new Set([...String(el.className || '').split(/\s+/).filter(Boolean), ...set]);
        el.className = Array.from(merged).join(' ');
      },
      get firstChild() { return children[0] || null; },
      get innerHTML() { return _innerHTML; },
      set innerHTML(v) {
        _innerHTML = String(v || '');
        children.length = 0;
        if (tag === 'svg') {
          el._fgGroup = makeEl('g');
          el._fgGroup.className = 'ink-fg';
          el._defs = makeEl('defs');
          const m = /<defs>([\s\S]*?)<\/defs>/.exec(_innerHTML);
          el._defs._raw = m ? m[1] : '';
          el._defs.insertAdjacentHTML = (_pos, h) => { el._defs._raw += String(h || ''); };
        }
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === 'id') { el.id = String(v); byId.set(el.id, el); }
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) { return k in attrs ? attrs[k] : null; },
      removeAttribute(k) { delete attrs[k]; },
      appendChild(child) {
        if (child.parentNode && child.parentNode !== el) child.parentNode.removeChild(child);
        if (children.includes(child)) children.splice(children.indexOf(child), 1);
        child.parentNode = el;
        children.push(child);
        if (child.id) byId.set(child.id, child);
        return child;
      },
      insertBefore(child, ref) {
        if (child.parentNode && child.parentNode !== el) child.parentNode.removeChild(child);
        if (children.includes(child)) children.splice(children.indexOf(child), 1);
        child.parentNode = el;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, child);
        else children.push(child);
        if (child.id) byId.set(child.id, child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      insertAdjacentHTML(_where, h) { _innerHTML += String(h || ''); },
      addEventListener() {},
      removeEventListener() {},
      cloneNode() {
        const cl = makeEl(tag);
        cl.className = el.className;
        cl.style = { ...el.style };
        cl.dataset = { ...el.dataset };
        cl._innerHTML = _innerHTML.replace(
          /style="([^"]*)"/gi,
          (_m, css) => `style="${css}"`,
        );
        return cl;
      },
      getContext() {
        return {
          font: '',
          textBaseline: 'alphabetic',
          fillStyle: '',
          strokeStyle: '',
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          lineCap: 'round',
          lineWidth: 1,
          save() {},
          restore() {},
          fillRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          quadraticCurveTo() {},
          arc() {},
          closePath() {},
          fill() {},
          stroke() {},
          drawImage() {},
          rect() {},
          measureText(str) {
            const sz = parseFloat((this.font.match(/([\d.]+)px/) || [0, 40])[1]) || 40;
            return {
              width: String(str).length * sz * 0.56,
              actualBoundingBoxLeft: 0,
              actualBoundingBoxRight: String(str).length * sz * 0.56,
              actualBoundingBoxAscent: sz * 0.72,
              actualBoundingBoxDescent: sz * 0.14,
              fontBoundingBoxAscent: sz * 0.82,
              fontBoundingBoxDescent: sz * 0.2,
            };
          },
        };
      },
      getBoundingClientRect() {
        if (el.classList.contains('ink-math-item') || el.classList.contains('ink-lab-item')) {
          return { left: 400, top: 300, width: 220, height: 50 };
        }
        return { left: 0, top: 0, width: 1920, height: 1080 };
      },
      getBBox() {
        return _innerHTML ? { x: 180, y: 140, width: 1400, height: 720 } : { x: 0, y: 0, width: 0, height: 0 };
      },
      querySelector(sel) {
        if (sel === '.ink-fg') return el._fgGroup;
        if (sel === 'defs') return el._defs;
        if (sel === 'svg.ink-math-strike') return children.find((c) => c.className === 'ink-math-strike') || null;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '*') return el._descendants || [];
        if (sel === 'text[data-ink-text="1"]') {
          const out = [];
          const re = /<text\b([^>]*\bdata-ink-text="1"[^>]*)>([\s\S]*?)<\/text>/g;
          let m;
          while ((m = re.exec(_innerHTML))) {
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
        if (sel === '.ink-prose-run') {
          const out = [];
          const re = /<span class="ink-prose-run">([\s\S]*?)<\/span>/g;
          let m;
          while ((m = re.exec(_innerHTML))) out.push({ textContent: m[1].replace(/<[^>]+>/g, '') });
          return out;
        }
        return [];
      },
    };
    el.classList = makeClassList(el);
    return el;
  }
  const head = makeEl('head');
  const body = makeEl('body');
  const documentElement = makeEl('html');
  const root = makeEl('div');
  body.appendChild(root);
  const document = {
    head,
    body,
    documentElement,
    createElement: (t) => makeEl(t),
    createElementNS: (_ns, t) => makeEl(t),
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => (sel.startsWith('#') ? byId.get(sel.slice(1)) || null : null),
    querySelectorAll: () => [],
    fonts: { ready: Promise.resolve(), load: () => Promise.resolve(), status: 'loaded' },
  };
  const window = {
    document,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (fn) => { fn(0); return 1; },
    cancelAnimationFrame() {},
  };
  return { document, window, root, makeEl };
}

function loadV8Env() {
  const dom = makeDomStub();
  const ctxObj = {
    Ink: {},
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp, Uint8Array, Float32Array,
    parseFloat, parseInt, isFinite, isNaN,
    console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: (fn) => { fn(0); return 1; },
    cancelAnimationFrame() {},
    document: dom.document,
    window: dom.window,
  };
  dom.window.Ink = ctxObj.Ink;
  ctxObj.globalThis = ctxObj;
  const ctx = vm.createContext(ctxObj);
  vm.runInContext(read('engine/vendor/katex/katex.min.js'), ctx, { filename: 'engine/vendor/katex/katex.min.js' });
  dom.window.katex = ctx.katex;
  for (const rel of ['engine/tokens.js', 'engine/riso.js', 'engine/looks.js', 'engine/ink.js', 'engine/cue.js', 'engine/parts.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return { Ink: ctx.Ink, dom, ctx };
}

test('1. Focus Look v2: Single-source ROSE_FOCUS, always-on Rose duotone, resting hue preservation, zero URL flags', () => {
  const tokensJson = JSON.parse(read('engine/tokens.json'));
  assert.equal(DEFAULT_LIMITS.focusMaxScale, 1.0, 'DEFAULT_LIMITS.focusMaxScale === 1.0');
  assert.equal(tokensJson.limits.focusMaxScale, 1.0, 'tokens.json focusMaxScale === 1.0');
  const expectedPalKeys = ['id', 'kind', 'dark', 'paper', 'paper2', 'ink', 'mathInk', 'mute', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4'];
  assert.deepEqual(Object.keys(tokensJson.palettes.rose), expectedPalKeys, 'zero extra author palette tokens added to rose');
  assert.deepEqual(Object.keys(tokensJson.palettes.night), expectedPalKeys, 'zero extra author palette tokens added to night');

  const { Ink, dom } = loadV8Env();
  const rose = Ink.palette('rose');
  const night = Ink.palette('night');

  // Verify single-source table Ink.riso.ROSE_FOCUS
  const rf = Ink.riso.ROSE_FOCUS;
  assert.ok(rf && Array.isArray(rf.pals) && rf.pals.length === 4);
  assert.deepEqual(Array.from(rf.pals, (p) => [p.top, p.under]), [
    ['#FF5FA2', '#6B0F2E'],
    ['#D9C2FF', '#C2187E'],
    ['#C9A0FF', '#3D1E7A'],
    ['#DF73FF', '#4A1670'],
  ]);
  assert.deepEqual({ ...rf.rest }, { shade: 0.35, op: 0.50, inkUnder: 'c3', inkOp: 0.55 });
  assert.deepEqual({ ...rf.breathe }, { lo: 0.50, hi: 1.00, period: 2.2 });
  assert.equal(rf.dim, 0.20);
  assert.equal(rf.fadeSec, 2.1);
  assert.equal(rf.offsetScale, 0.75);

  assert.equal(Ink.riso.shadowPink(rose).toLowerCase(), '#8a1948', 'derived wine shadowPink #8A1948');
  assert.equal(Ink.resolveDuotone(night, true), null, 'Night ignores duotone option');
  assert.equal(Ink.resolveDuotone(rose, false), null, 'Explicit duotone:false disables duotone on Rose');
  const duAutoRest = Ink.resolveDuotone(rose, 'auto', false);
  assert.ok(duAutoRest && duAutoRest.enabled, 'Rose duotone is ALWAYS ON even when hasFocus=false');
  assert.equal(duAutoRest.inkUnder.toLowerCase(), rose.c3.toLowerCase());
  assert.equal(duAutoRest.inkUnderOp, 0.55);
  assert.equal(duAutoRest.restUnderOp, 0.50);
  assert.equal(duAutoRest.offsetScale, 0.75);
  assert.equal(duAutoRest.blend, 'multiply');

  Ink.scene({
    id: 'v8-default-focus',
    dur: 3,
    draw(S, t) {
      const lv = t >= 1 ? 1 : 0;
      S.focusNum(745, 300, 2.18, { dec: 2, size: 190, c: 'c3', live: lv, focusStyle: 'f4c' });
      S.text(400, 600, 'resting eta = 0.05', { size: 44, c: 'c4' });
      S.text(960, 600, 'Balanced η = 0.25', { size: 44, c: 'c3', live: lv });
      S.dot(1400, 600, 12, { c: 'c2' });
      S.label(1400, 700, 'ink note', { size: 42, c: 'ink' });
    },
  });

  // Resting frame (t = 0): duotone ALWAYS ON, hue items keep their own hue + mix(hue,#000,0.35)@0.50, ink keeps ink + c3@0.55
  const rootRest = dom.makeEl('div');
  const ctrlRest = Ink.mount(rootRest, { scene: 'v8-default-focus', look: 'plate', pal: 'rose', t: 0 });
  const prRest = ctrlRest.probe(0);
  const fgRest = rootRest.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prRest.duotoneActive, true, 'Rose duotone active at t=0 (zero live items)');
  assert.ok(fgRest.includes('data-riso="duotone"'), 'Rose emits duotone under-print at rest');
  const c4Rest = prRest.items.find((it) => it.str.includes('resting eta'));
  assert.equal(c4Rest.color.toLowerCase(), rose.c4.toLowerCase(), 'resting c4 keeps c4 hue (not mathInk)');
  assert.equal(c4Rest.underColor.toLowerCase(), '#332667', 'resting c4 under-print is mix(#4E3A9E,#000,0.35)=#332667');
  const inkRest = prRest.items.find((it) => it.str.toLowerCase().includes('ink note'));
  assert.equal(inkRest.color.toLowerCase(), rose.ink.toLowerCase(), 'resting ink keeps pal.ink');
  assert.equal(inkRest.underColor.toLowerCase(), rose.c3.toLowerCase(), 'resting ink under-print is c3');
  ctrlRest.destroy();

  // Active frame (t = 1.1 -> P1 & P2): resting items NEVER flip, siblings dim to 0.20, Night N3b untouched
  const rootR = dom.makeEl('div');
  const ctrlR = Ink.mount(rootR, { scene: 'v8-default-focus', look: 'plate', pal: 'rose', t: 1.1 });
  const prR = ctrlR.probe(1.1);
  const fgR = rootR.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prR.duotoneActive, true);
  assert.equal(prR.focusBlurs.length, 0);
  assert.ok(fgR.includes('data-focus-scale="1.000"') && !fgR.includes('scale(1.0800)'));
  assert.ok(/#ff5fa2/i.test(fgR) && /#6b0f2e/i.test(fgR), 'Rose live item gets P1 #FF5FA2 / #6B0F2E');
  assert.ok(fgR.includes('opacity="0.200"'), 'Rose unfocused siblings dim to 0.200');
  const c4Live = prR.items.find((it) => it.str.includes('resting eta'));
  assert.equal(c4Live.color.toLowerCase(), rose.c4.toLowerCase(), 'resting c4 NEVER flips color when siblings focus');
  ctrlR.destroy();

  const rootN = dom.makeEl('div');
  const ctrlN = Ink.mount(rootN, { scene: 'v8-default-focus', look: 'plate', pal: 'night', t: 1.1 });
  const prN = ctrlN.probe(1.1);
  const fgN = rootN.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prN.duotoneActive, false);
  assert.equal(prN.focusBlurs.length, 0);
  assert.ok(fgN.includes('data-focus-scale="1.000"') && /#303078/i.test(fgN) && /#5059c8/i.test(fgN));
  assert.ok(fgN.includes('data-band-op="1.000"') && fgN.includes('opacity="0.420"'));
  ctrlN.destroy();
});

test('2. P1..P4 Rank Cycling, 2.2s Breathing Curve, Random-Access Determinism, KaTeX \\lv, & Paper LRU Cache', () => {
  const { Ink, dom } = loadV8Env();

  Ink.scene({
    id: 'v8-rank-breathe',
    dur: 5,
    draw(S, t) {
      S.text(320, 260, 'focus-p1', { id: 'p1', size: 46, c: 'c1', live: t >= 0.5 ? 1 : 0 });
      S.text(720, 260, 'focus-p2', { id: 'p2', size: 46, c: 'c2', live: t >= 0.5 ? 1 : 0 });
      S.math(560, 500, 'w_{\\text{next}} = w - \\lv{\\eta} \\cdot g', { id: 'eq1', size: 84, live: 1 });
      S.math(1300, 500, 'L(w) = (w - 3)^2', { id: 'eq2', size: 84, live: 1 });
      S.math(1300, 680, 'g = 2\\,(w - 3)', { id: 'eq3', size: 66 });
    },
  });

  const root = dom.makeEl('div');
  // Peak breathe at t = 1.1 (0.75 - 0.25*cos(2*pi*1.1/2.2) = 1.000) vs trough at t = 2.2 (0.500)
  const ctrl = Ink.mount(root, { scene: 'v8-rank-breathe', look: 'plate', pal: 'rose', t: 1.1 });
  const prPeak = ctrl.probe(1.1);
  const mathLayer = root.children[0].children[2].children[1].children[1];
  const fxPeak = mathLayer.children.find((c) => c.classList.contains('ink-math-fx'));
  assert.ok(fxPeak, 'Rose duotone mounts .ink-math-fx clones');
  const eq1LvPeak = fxPeak.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-lvonly'));
  const eq1Rest = fxPeak.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-nonlvonly'));
  assert.ok(eq1LvPeak && eq1Rest, '\\lv splits live vs resting under-pass clones');
  assert.ok(Math.abs(parseFloat(eq1LvPeak.style.opacity) - 1.0) <= 0.02, `P breathe peak at t=1.1 is 1.00, got ${eq1LvPeak.style.opacity}`);
  // Resting clone inside \lv: 0.55 * 0.20 * 0.72 = 0.079
  assert.ok(Math.abs(parseFloat(eq1Rest.style.opacity) - 0.079) <= 0.02, `resting non-lv clone attenuates with 0.20 dim, got ${eq1Rest.style.opacity}`);

  // Check trough at t = 2.2
  ctrl.probe(2.2);
  const fxTrough = mathLayer.children.find((c) => c.classList.contains('ink-math-fx'));
  const eq1LvTrough = fxTrough.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-lvonly'));
  assert.ok(Math.abs(parseFloat(eq1LvTrough.style.opacity) - 0.50) <= 0.02, `P breathe trough at t=2.2 is 0.50, got ${eq1LvTrough.style.opacity}`);

  // Verify P1, P2, P3, P4 chronological scene-wide rank stability & deterministic seek back
  const prAtZero = ctrl.probe(0);
  const prPeak2 = ctrl.probe(1.1);
  const p1 = prPeak2.items.find((it) => it.str === 'focus-p1');
  const p2 = prPeak2.items.find((it) => it.str === 'focus-p2');
  const eq1 = prPeak2.items.find((it) => it.id === 'eq1');
  const eq2 = prPeak2.items.find((it) => it.id === 'eq2');
  // eq1 and eq2 are live from t=0 (ranks 0, 1); p1 and p2 enter at t=0.5 (ranks 2, 3) and never flip eq1/eq2!
  assert.equal(prAtZero.items.find((it) => it.id === 'eq1').rank, 0);
  assert.equal(prAtZero.items.find((it) => it.id === 'eq2').rank, 1);
  assert.deepEqual([eq1.rank, eq2.rank, p1.rank, p2.rank], [0, 1, 2, 3], '4 live items keep chronological P1..P4 ranks');
  assert.equal(eq1.color.toLowerCase(), '#ff5fa2');
  assert.equal(eq2.color.toLowerCase(), '#d9c2ff');
  assert.equal(p1.color.toLowerCase(), '#c9a0ff');
  assert.equal(p2.color.toLowerCase(), '#df73ff');

  const prRePeak = ctrl.probe(1.1);
  assert.equal(prRePeak.items.find((it) => it.str === 'focus-p2').color.toLowerCase(), '#df73ff');
  ctrl.destroy();

  // Paper LRU cache hit + Ink.clearPaperCache() reset
  assert.equal(Ink._cacheLimits.paperBg, 8, 'paperBg LRU limit is 8');
  Ink.clearPaperCache();
  let bgDraws = 0;
  const origPaint = Ink.riso.paintPastelBg;
  Ink.riso.paintPastelBg = (ctx, pal, opts) => { bgDraws += 1; return origPaint(ctx, pal, opts); };
  try {
    const r1 = dom.makeEl('div');
    const c1 = Ink.mount(r1, { scene: 'v8-rank-breathe', look: 'plate', pal: 'rose', t: 1 });
    c1.destroy();
    const r2 = dom.makeEl('div');
    const c2 = Ink.mount(r2, { scene: 'v8-rank-breathe', look: 'plate', pal: 'rose', t: 1 });
    c2.destroy();
    assert.equal(bgDraws, 1, 'Identical {look, pal, seed} reuses in-memory paperBg cache');
    Ink.clearPaperCache();
    const r3 = dom.makeEl('div');
    const c3 = Ink.mount(r3, { scene: 'v8-rank-breathe', look: 'plate', pal: 'rose', t: 1 });
    c3.destroy();
    assert.equal(bgDraws, 2, 'Ink.clearPaperCache() clears cached background');
  } finally {
    Ink.riso.paintPastelBg = origPaint;
  }
});

test('3. 0.75x Misprint Offsets, Structure Exempt from Fade & Duotone, and Night Ring-Free Glow Caps', () => {
  const { Ink, dom } = loadV8Env();

  Ink.scene({
    id: 'v8-gaps-scene',
    dur: 1,
    draw(S) {
      const P = S.axes({ x: 140, y: 160, w: 420, h: 360, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'step', yl: 'loss' });
      P.curve((x) => x * 0.8, { c: 'c4', w: 6.5, live: 1 }, [0, 4]);
      S.path([[160, 620], [520, 680]], { c: 'c2', w: 3.0, live: 1 });
      // Small resting dot r=10 (box 20x20 <= 24) -> 0.75x offset (2.25, 1.88)
      S.dot(280, 740, 10, { c: 'c1' });
      S.rect(620, 160, 260, 140, { c: 'ink', fc: 'c1', fill: 'crayon', w: 4, r: 10, live: 1 });
      S.bar(620, 340, 320, 40, 0.6, { c: 'c3', ticks: false, live: 1 });
      S.arrow(620, 460, 880, 460, { c: 'c2', w: 5, live: 1 });
      S.text(620, 560, 'size-hack resting', { size: 46.004, c: 'c4' });
      S.tag(620, 660, 'focus tag', { c: 'c3', size: 44, live: 1 });
      // S.focusGlow on a huge box (> MAX_GLOW_BOX_AREA) must be dropped, and small rect must default r=min(14,w/2,h/2)
      S.focusGlow({ x: 200, y: 200, w: 900, h: 500 }, { tok: 'c1', live: 1 });
      S.focusGlow({ x: 1060, y: 740, w: 180, h: 80 }, { tok: 'c3', live: 1 });
      S.table({
        x: 1060, y: 180, rows: 3, cols: 3, colW: [180, 180, 180], rowH: 130, header: true, seed: 51,
        cell(r, c) {
          if (r === 2 && c === 1) return { text: '0.18', c: 'c3', size: 40, live: 1 };
          return { text: `${r}.${c}`, c: 'ink', size: 40 };
        },
      });
    },
  });

  // Rose checks
  const rootR = dom.makeEl('div');
  const ctrlR = Ink.mount(rootR, { scene: 'v8-gaps-scene', look: 'plate', pal: 'rose', t: 0.5 });
  const fgR = rootR.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const prR = ctrlR.probe(0.5);
  assert.ok(fgR.includes('transform="translate(5.25 4.5)"') || fgR.includes('x="625.25"'), '0.75x card offset (5.25, 4.5)');
  assert.ok(fgR.includes('transform="translate(2.25 1.88)"'), '0.75x small dot offset (2.25, 1.88)');
  const hackMatch = new RegExp(`<g[^>]*opacity="0.200"[^>]*>[\\s\\S]*?size-hack resting`).test(fgR);
  assert.ok(hackMatch, 'resting text fades to 0.200 without flipping');
  const axisStep = prR.items.find((it) => it.isAxis && it.str.toLowerCase() === 'step');
  assert.ok(axisStep && Math.abs(axisStep.effA - 1) < 1e-4, `axis title keeps effA=1.0, got ${axisStep && axisStep.effA}`);
  assert.ok(!/data-riso="duotone"[^>]*>[^<]*<text[^>]*>step</i.test(fgR), 'axis title gets zero duotone');
  const axisTick = prR.items.find((it) => it.isAxis && it.str === '4');
  assert.ok(axisTick && Math.abs(axisTick.effA - 1) < 1e-4, 'axis tick label never fades');
  assert.equal(checkTextBackdrop(prR).pass, true, 'cell-highlight preserved by checkTextBackdrop');
  ctrlR.destroy();

  // Night checks: huge container glow ignored, small rect glow kept (r <= 14)
  const rootN = dom.makeEl('div');
  const ctrlN = Ink.mount(rootN, { scene: 'v8-gaps-scene', look: 'plate', pal: 'night', t: 0.5 });
  const fgN = rootN.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const prN = ctrlN.probe(0.5);
  assert.ok(fgN.includes('data-glow="data"'), 'Night live cell emits G3 data recipe');
  assert.ok(!fgN.includes('data-riso="shimmer"'), 'Night tag and table cell emit ZERO shimmer');
  assert.ok(fgN.includes('stroke-width="28.5"') && fgN.includes('stroke-width="25"'), 'Night G2 wire glow scales with stroke width');
  assert.equal(prN.focusBlurs.length, 0, 'Night engine glow passes probe.focusBlurs');
  assert.ok(prN.glowLayers.every((g) => g.area <= 0.08 * 1920 * 1080), 'giant S.focusGlow > 8% dropped');
  ctrlN.destroy();
});

test('4. Headless Chrome Engine-Only Parity Renders (Rose Rest, Rose Focus H, Rose P1..P4, Night Ring-Free) + Lint Gates', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  fs.mkdirSync(ENGINE_VERIFY_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-v8-chrome-'));

  try {
    const engineUrls = {
      fontsCss: pathToFileURL(path.join(ROOT, 'engine/vendor/fonts.css')).toString(),
      katexCss: pathToFileURL(path.join(ROOT, 'engine/vendor/katex/katex.min.css')).toString(),
      typeCss: pathToFileURL(path.join(ROOT, 'engine/type.css')).toString(),
      katexJs: pathToFileURL(path.join(ROOT, 'engine/vendor/katex/katex.min.js')).toString(),
      tokensJs: pathToFileURL(path.join(ROOT, 'engine/tokens.js')).toString(),
      risoJs: pathToFileURL(path.join(ROOT, 'engine/riso.js')).toString(),
      inkJs: pathToFileURL(path.join(ROOT, 'engine/ink.js')).toString(),
      looksJs: pathToFileURL(path.join(ROOT, 'engine/looks.js')).toString(),
      partsJs: pathToFileURL(path.join(ROOT, 'engine/parts.js')).toString(),
    };

    const htmlPath = path.join(tmpDir, 'engine-verify.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Sprint 4 Focus Look v2 Engine Parity</title>
<link rel="stylesheet" href="${engineUrls.fontsCss}">
<link rel="stylesheet" href="${engineUrls.katexCss}">
<link rel="stylesheet" href="${engineUrls.typeCss}">
<style>
  html, body { margin: 0; padding: 0; width: 1920px; height: 1080px; overflow: hidden; }
  #stage-root { width: 1920px; height: 1080px; position: relative; overflow: hidden; }
</style>
<script src="${engineUrls.katexJs}"></script>
<script src="${engineUrls.tokensJs}"></script>
<script src="${engineUrls.risoJs}"></script>
<script src="${engineUrls.inkJs}"></script>
<script src="${engineUrls.looksJs}"></script>
<script src="${engineUrls.partsJs}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var P = new URLSearchParams(location.search);
  var PAL = P.get('pal') || 'rose';
  var SCENE = P.get('scene') || 'gd';

  function smoothstep(a, b, x) {
    var p = Math.max(0, Math.min(1, (x - a) / Math.max(1e-6, b - a)));
    return p * p * (3 - 2 * p);
  }

  function frameGD(S, t) {
    var focusActive = t >= 0.5;
    var lv = focusActive ? 1 : 0;
    var slowDim = focusActive ? (1 - 0.80 * smoothstep(0.5, 2.6, t)) : 1.0;
    S.focus({ dim: Number(slowDim.toFixed(4)) });

    // Top row hero numerals & tags: balanced items share id prefix 'bal:' -> P1; equation gets P2
    S.num(330, 265, 1.5, { dec: 1, sign: true, size: 150, c: 'c4', live: 0 });
    S.num(745, 265, 2.18, { dec: 2, size: 190, c: 'c3', live: lv, id: 'bal:hero' });
    S.num(1140, 265, -6, { dec: 0, size: 150, c: 'c2', live: 0 });
    S.tag(1565, 205, 'slope −6', { c: 'c3', size: 46, preserveCase: true, live: lv, id: 'bal:tag' });
    S.tag(1565, 330, 'slope +2', { c: 'c2', size: 46, preserveCase: true, live: 0 });

    // Plot left: parabola with axes (structure: stays solid 1.0)
    var ax = 150, ay = 400, aw = 520, ah = 360;
    var Ax = S.axes({ x: ax, y: ay, w: aw, h: ah, xr: [0, 5], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'w', yl: 'loss', tickSize: 38 });
    Ax.curve(function (x) { return 0.55 * Math.pow(x - 2.6, 2) + 0.4; }, { c: 'c4', w: 6.5, live: lv, id: 'bal:curve' }, [0.2, 4.8]);
    Ax.curve(function (x) { return 0.55 * Math.pow(x - 2.6, 2) + 1.25; }, { c: 'c2', w: 4.5, dash: '14 10', live: 0 }, [0.6, 4.4]);
    Ax.dot(1.3, 1.33, { c: 'c3', r: 10, live: lv, id: 'bal:dot' });
    Ax.dot(3.8, 1.19, { c: 'c1', r: 10, live: 0 });

    // Equations & bottom comparison labels
    S.math(1210, 490, focusActive ? 'w_{\\\\text{next}} = w - \\\\lv{\\\\eta} \\\\cdot g' : 'w_{\\\\text{next}} = w - \\\\eta \\\\cdot g', { size: 84, live: lv, id: 'eq:update' });
    S.math(1210, 635, 'g = 2\\\\,(w - 3)', { size: 62, c: 'mathInk', live: 0 });
    S.bar(860, 740, 700, 44, [{ frac: 0.62, c: 'c3', live: lv }, { frac: 0.38, c: 'c1', live: 0 }], { ticks: false, id: 'bal:bar' });
    S.text(400, 910, 'Too small η = 0.05', { size: 44, c: 'c4', live: 0 });
    S.text(960, 910, 'Balanced η = 0.25', { size: 44, c: 'c3', live: lv, id: 'bal:lbl' });
    S.text(1520, 910, 'Too big η = 0.9', { size: 44, c: 'c2', live: 0 });
  }

  function frameP1P4(S) {
    S.text(960, 175, 'Rose Focus Palette P1 — P4 Ranked Showcase', { size: 52, c: 'ink', isTitle: true });
    var cols = [
      { x: 310, title: 'P1 Hotpink', c: 'c1', eq: 'w_1 = \\\\eta_1 g', num: 1.0 },
      { x: 740, title: 'P2 Lavender', c: 'c2', eq: 'w_2 = \\\\eta_2 g', num: 2.0 },
      { x: 1170, title: 'P3 Lilac', c: 'c3', eq: 'w_3 = \\\\eta_3 g', num: 3.0 },
      { x: 1600, title: 'P4 Heliotrope', c: 'c4', eq: 'w_4 = \\\\eta_4 g', num: 4.0 },
    ];
    cols.forEach(function (col, idx) {
      S.g({ id: 'pcol-' + idx, live: 1 }, function () {
        S.tag(col.x, 310, col.title, { c: col.c, size: 46, preserveCase: true });
        S.num(col.x, 470, col.num, { dec: 1, size: 120, c: col.c });
        S.math(col.x, 650, col.eq, { size: 58 });
        S.bar(col.x - 130, 770, 260, 42, 0.72, { c: col.c, ticks: false });
      });
    });
  }

  function frameNightRingFree(S) {
    S.plotBox(150, 150, 1620, 760);
    var Ax = S.axes({ x: 220, y: 210, w: 680, h: 520, xr: [0, 5], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'step', yl: 'loss' });
    Ax.curve(function (x) { return 0.48 * Math.pow(x - 2.8, 2) + 0.5; }, { c: 'c4', w: 6.5, live: 1 }, [0.2, 4.8]);
    Ax.dot(1.4, 1.44, { c: 'c3', r: 11, live: 1 });
    S.arrow(1020, 340, 1420, 340, { c: 'c2', w: 6, live: 1 });
    S.math(1280, 510, 'w_{\\\\text{next}} = w - \\\\lv{\\\\eta} \\\\cdot g', { size: 78, live: 1 });
    // Giant container focusGlow must be ignored cleanly; bar emits stroke glow without giant stadium ring
    S.focusGlow({ x: 180, y: 180, w: 1500, h: 720 }, { tok: 'c1', live: 1 });
    S.bar(1020, 680, 520, 44, 0.70, { c: 'c3', ticks: false, live: 1 });
    S.text(1280, 820, 'Night focus stroke glow only', { size: 44, c: 'c1' });
  }

  function frameTable3x3(S) {
    S.g({ reg: true }, function () {
      S.plotBox(230, 170, 750, 680);
      var P2 = S.axes({
        x: 340, y: 260, w: 580, h: 500,
        xr: [0, 4], yr: [0, 4.5], xt: [0, 1, 2, 3, 4], yt: [0, 1, 2, 3],
        xl: 'step', yl: 'loss',
      });
      P2.curve(function (x) { return 3.6 / (x + 1); }, { c: 'c4', w: 5, live: 1 }, [0.1, 3.8]);
      P2.dot(1, 1.8, { c: 'c3', r: 10, live: 1 });

      S.table({
        x: 1060, y: 280, rows: 3, cols: 3, colW: [180, 180, 180], rowH: 130, header: true, rowTok: false, seed: 55,
        cell: function (r, c) {
          var D = [['η', 'step', 'loss'], ['0.1', '4', '0.92'], ['0.25', '18', '0.02']];
          var isLive = r === 2 && c === 1;
          return { text: D[r][c], c: isLive ? 'c3' : 'ink', size: 42, live: isLive ? 1 : 0 };
        },
      });
    });
  }

  function frameMacron(S) {
    S.math(960, 420, '\\\\bar{x} = \\\\dfrac{57}{12}', { size: 76, live: 1 });
    S.text(960, 620, 'sample mean x\\u0304', { size: 48, c: 'ink' });
  }

  Ink.scene({
    id: 'v8-engine-verify',
    dur: 5,
    draw: function (S, t) {
      if (SCENE === 'gd') frameGD(S, t);
      else if (SCENE === 'p1p4') frameP1P4(S);
      else if (SCENE === 'nightring') frameNightRingFree(S);
      else if (SCENE === 'table3x3') frameTable3x3(S);
      else frameMacron(S);
    },
  });
  window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
    scene: 'v8-engine-verify', look: 'plate', pal: PAL, t: 0, ui: false, clipToPlate: true,
  });
})();
</script>
</body>
</html>
`, 'utf8');

    const renderBatches = [
      [
        { pal: 'rose', scene: 'gd', t: 0, out: 'rose-rest-t0.png' },
        { pal: 'rose', scene: 'gd', t: 3.3, out: 'rose-focus-H-t3.png' },
        { pal: 'rose', scene: 'p1p4', t: 1.1, out: 'rose-p1-p4-showcase.png' },
        { pal: 'rose', scene: 'table3x3', t: 0.5, out: 'table-3x3-rose.png' },
      ],
      [
        { pal: 'night', scene: 'nightring', t: 1.1, out: 'night-ring-free.png' },
        { pal: 'night', scene: 'table3x3', t: 0.5, out: 'table-3x3-night.png' },
        { pal: 'rose', scene: 'macron', t: 0.5, out: null },
      ],
    ];

    const gdSamplesRose = [];
    for (const batch of renderBatches) {
      await withBrowser(async (browser) => {
        for (const job of batch) {
          const u = pathToFileURL(htmlPath);
          u.searchParams.set('pal', job.pal);
          u.searchParams.set('scene', job.scene);
          const page = await browser.page(u.toString());
          try {
            await page.seek(job.t);
            if (!job.out) {
              const mBuf = await page.png();
              fs.writeFileSync(path.join(ENGINE_VERIFY_DIR, 'macron-check.png'), mBuf);
              const macronInfo = await page.eval(`(() => {
                const katexEl = document.querySelector('.ink-layer-math > .ink-math-item:not(.ink-lab-item) .katex');
                return { katexFilter: katexEl ? getComputedStyle(katexEl).filter : null };
              })()`);
              assert.equal(macronInfo.katexFilter, 'url("#crayon-c1-0")');
              continue;
            }
            const buf = await page.png();
            assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${job.out}: valid PNG`);
            assert.equal(buf.readUInt32BE(16), 1920);
            assert.equal(buf.readUInt32BE(20), 1080);
            fs.writeFileSync(path.join(ENGINE_VERIFY_DIR, job.out), buf);
            assert.deepEqual(page.errors, [], `${job.out}: zero page/console errors`);

            const pr = await page.probe(job.t);
            if (job.scene === 'gd' && job.pal === 'rose') gdSamplesRose.push({ t: job.t, probe: pr });

            const lintRep = await runLint(page, { comp: 'static', enforceGraphicFill: false });
            assert.equal(lintRep.checks.focusNoContainer, 0, `${job.out}: 0 focusNoContainer`);
            assert.equal(lintRep.checks.focusNoBlur, 0, `${job.out}: 0 focusNoBlur`);
            assert.equal(lintRep.checks.waxBandHeight, 0, `${job.out}: 0 waxBandHeight`);
            assert.equal(lintRep.checks.nightBandContrast, 0, `${job.out}: 0 nightBandContrast`);
            assert.equal(lintRep.checks.lightFilter, 0, `${job.out}: 0 lightFilter`);
            assert.equal(lintRep.checks.textBackdrop, 0, `${job.out}: 0 textBackdrop`);
            assert.equal(lintRep.checks.greekFallback, 0, `${job.out}: 0 greekFallback`);
            assert.equal(lintRep.checks.roseHueKept, 0, `${job.out}: 0 roseHueKept`);
            assert.equal(lintRep.checks.roseNoFlip, 0, `${job.out}: 0 roseNoFlip`);
            assert.equal(lintRep.checks.focusPaletteOnlyLive, 0, `${job.out}: 0 focusPaletteOnlyLive`);
            assert.equal(lintRep.checks.noContainerGlow, 0, `${job.out}: 0 noContainerGlow`);

            if (job.scene === 'gd' && job.t >= 3) {
              const domCheck = await page.eval(`(() => {
                const fxClones = [...document.querySelectorAll('.ink-math-fx .ink-duotone-clone')];
                const lvClones = fxClones.filter((c) => c.classList.contains('ink-lvonly')).map((cl) => ({
                  colors: Array.from(new Set([cl, ...cl.querySelectorAll('*')].map((n) => getComputedStyle(n).color))),
                  lvColors: Array.from(new Set([...cl.querySelectorAll('.ink-math-lv, .ink-math-lv *')].map((n) => getComputedStyle(n).color))),
                }));
                const fgHtml = document.querySelector('.ink-layer-fg .ink-fg').innerHTML;
                return { lvClones, fgHtml };
              })()`);
              assert.ok(domCheck.lvClones.length >= 1, 'Chrome Rose focus H: lv duotone clone present');
              assert.ok(domCheck.fgHtml.includes('data-focus-scale="1.000"') && domCheck.fgHtml.includes('opacity="0.200"'), 'Chrome Rose focus H: scale 1.000 & 0.200 dim');
            }
          } finally {
            await page.close();
          }
        }
      });
    }

    assert.equal(gdSamplesRose.length, 2, 'collected t=0 rest and t=3.3 focus Rose samples');
    const pairedLint = evaluate(gdSamplesRose, { comp: 'static', enforceGraphicFill: false });
    assert.equal(pairedLint.checks.roseNoFlip, 0, `t=0 -> t=3.3 Rose transition passes roseNoFlip: ${JSON.stringify(pairedLint.fails)}`);
    assert.equal(pairedLint.checks.roseHueKept, 0, 't=0 -> t=3.3 Rose transition passes roseHueKept');
    assert.equal(pairedLint.checks.focusPaletteOnlyLive, 0, 't=0 -> t=3.3 Rose transition passes focusPaletteOnlyLive');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('5. Universal Live Asset Coverage (table, sticker, card, part, motion, math \\lv/\\focus, num, text/label/tag) + Night Glow Breathing & 2.1s Fade', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-v8-universal-'));
  try {
    const readUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlPath = path.join(tmpDir, 'universal-assets.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${readUrl('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${readUrl('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${readUrl('engine/type.css')}">
<style>html,body,#stage-root{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;}</style>
<script src="${readUrl('engine/vendor/katex/katex.min.js')}"></script>
<script src="${readUrl('engine/tokens.js')}"></script>
<script src="${readUrl('engine/riso.js')}"></script>
<script src="${readUrl('engine/ink.js')}"></script>
<script src="${readUrl('engine/looks.js')}"></script>
<script src="${readUrl('engine/micro.js')}"></script>
<script src="${readUrl('engine/fx.js')}"></script>
<script src="${readUrl('engine/cue.js')}"></script>
<script src="${readUrl('engine/parts.js')}"></script>
<script src="${readUrl('stickers/stickers.js')}"></script>
<script src="${readUrl('engine/video-stage.js')}"></script>
</head>
<body><div id="stage-root"></div>
<script>
(function () {
  var PAL = new URLSearchParams(location.search).get('pal') || 'rose';
  var ep = {
    id: 'universal-assets',
    fps: 30,
    scenes: [{
      id: 's01',
      initialParts: ['structurePlot', 'editorial', 'equation', 'tbl', 'figures', 'stickers'],
      beats: [{
        id: 'b0',
        narration: 'Every live asset holds focus cleanly over six full seconds.',
        durSec: 6.0,
        subCues: [{ at: 0.0, focus: ['editorial', 'equation', 'tbl', 'figures', 'stickers'] }]
      }]
    }]
  };

  Ink.part('miniBeacon', function (S, p, size) {
    var r = size * 0.35;
    S.circle(0, 0, r, { c: p.c || 'c4', fc: 'paper', fill: 'solid', w: 4, a: p.a });
    S.dot(0, 0, r * 0.42, { c: p.c || 'c4', a: p.a });
    S.arrow(0, -r - 28, 0, -r - 4, { c: p.c || 'c4', w: 4, a: p.a });
  });

  var assets = {
    order: ['structurePlot', 'editorial', 'equation', 'tbl', 'figures', 'stickers'],
    anchors: {
      structurePlot: { x: 165, y: 405, w: 530, h: 485 },
      editorial: { x: 110, y: 90, w: 790, h: 265 },
      equation: { x: 930, y: 90, w: 870, h: 250 },
      tbl: { x: 760, y: 390, w: 540, h: 480 },
      figures: { x: 165, y: 405, w: 530, h: 485 },
      stickers: { x: 1340, y: 390, w: 460, h: 480 }
    },
    parts: {
      structurePlot: {
        landmark: true,
        box: { x: 165, y: 405, w: 530, h: 485 },
        draw: function (S, pState) {
          var liveOn = pState.t >= 0.05 ? 1 : 0;
          S.plotBox(195, 435, 485, 425, { seed: 31 });
          var P = S.axes({ x: 195, y: 435, w: 485, h: 425, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'step', yl: 'loss' });
          P.curve(function (v) { return 0.25 * (v - 2) * (v - 2) + 0.8; }, { c: 'c1', w: 5, live: liveOn, _focusGroup: 'fig:curve', _focusRank: 0 }, [0.2, 3.8]);
          P.curve(function (v) { return 3.4 - 0.55 * v; }, { c: 'c4', w: 4, live: 0, dimExempt: false }, [0.2, 3.8]);
        }
      },
      editorial: {
        box: { x: 110, y: 90, w: 790, h: 265 },
        draw: function (S, pState) {
          var liveOn = pState.t >= 0.05 ? 1 : 0;
          S.num(230, 175, 2.18, { dec: 2, size: 136, c: 'c3', live: liveOn, _focusGroup: 'grp:hero', _focusRank: 0 });
          S.num(475, 175, 1.5, { dec: 1, sign: true, size: 110, c: 'c4', live: 0 });
          S.text(725, 130, 'Text P1', { size: 38, c: 'c1', live: liveOn, _focusGroup: 'grp:text', _focusRank: 0 });
          S.label(725, 195, 'Label P2', { size: 38, c: 'c2', preserveCase: true, live: liveOn, _focusGroup: 'grp:lbl', _focusRank: 1 });
          S.tag(725, 260, 'Tag P3', { size: 36, c: 'c3', preserveCase: true, live: liveOn, _focusGroup: 'grp:tag', _focusRank: 2 });
          S.label(315, 310, 'Sibling dim', { size: 34, c: 'c4', preserveCase: true, live: 0 });
        }
      },
      equation: {
        box: { x: 930, y: 90, w: 870, h: 250 },
        draw: function (S, pState) {
          var liveOn = pState.t >= 0.05 ? 1 : 0;
          S.math(1370, 165, 'w_{t+1} = w_t - \\\\focus{lvTerm}{\\\\eta \\\\nabla L}', { size: 56, focusWeights: liveOn ? { lvTerm: 1 } : {}, _focusRank: 0, dimExempt: false });
          S.math(1370, 265, '\\\\lv{P} \\\\propto q \\\\times r', { size: 46, live: liveOn, _focusRank: 1 });
        }
      },
      tbl: {
        box: { x: 760, y: 390, w: 540, h: 480 },
        draw: function (S, pState) {
          var liveOn = pState.t >= 0.05 ? 1 : 0;
          S.table({
            x: 760, y: 420, rows: 4, cols: 3, colW: [180, 180, 180], rowH: 108, header: true, seed: 88,
            cell: function (r, c) {
              if (r === 0) return { text: ['K', 'N', 'V'][c], c: 'ink', size: 36 };
              if (r === 1) return { num: [1.0, 0.20, 0.14][c], dec: 2, c: 'c1', size: 38, live: liveOn, _focusRank: 0 };
              if (r === 2) return c === 1 ? { num: 1.10, dec: 2, c: 'c3', size: 38, live: liveOn, _focusRank: 1 } : { num: [2.0, 0, 4.8][c], dec: 1, c: 'c4', size: 38, live: 0 };
              return { num: [3.0, 0.01, 9.2][c], dec: 2, c: 'c2', size: 36, live: 0 };
            }
          });
        }
      },
      figures: {
        box: { x: 165, y: 405, w: 530, h: 485 },
        draw: function (S, pState, ctx) {
          var liveOn = pState.t >= 0.05 ? 1 : 0;
          var m = ctx.motion;
          S.arrow(220, 520, 410, 470, { c: 'c2', w: 5, head: 'fill', live: liveOn, _focusGroup: 'fig:arr', _focusRank: 1 });
          S.dot(235, 595, 11, { c: 'c1', live: liveOn, _focusGroup: 'fig:dot', _focusRank: 0 });
          S.pip(305, 595, 16, { c: 'c3', filled: true, live: liveOn, _focusGroup: 'fig:pip', _focusRank: 2 });
          S.bar(195, 650, 250, 38, 0.72, { c: 'c2', ticks: false, live: liveOn, _focusGroup: 'fig:bar', _focusRank: 1 });
          S.rect(470, 470, 185, 86, { c: 'c3', fc: 'paper', fill: 'solid', w: 4, r: 10, live: liveOn, _focusGroup: 'fig:card', _focusRank: 2 });
          S.label(562, 513, 'Card', { size: 34, c: 'c3', preserveCase: true, live: liveOn, _focusGroup: 'fig:card', _focusRank: 2 });
          m.drawRollAlong(S, [[205, 775], [320, 745], [470, 770]], 0.75, { c: 'c1', w: 5, r: 13, trail: true, head: true, live: liveOn, _focusGroup: 'fig:roll', _focusRank: 0 });
          m.drawStepPath(S, [[490, 625], [585, 665], [665, 625]], 0.75, { mode: 'hop', c: 'c4', w: 4, r: 11, head: true, breadcrumbs: true, live: liveOn, _focusGroup: 'fig:step', _focusRank: 3 });
          S.part('miniBeacon', 630, 815, 76, { c: 'c4', live: liveOn, _focusRank: 3 });
        }
      },
      stickers: {
        box: { x: 1340, y: 390, w: 460, h: 480 },
        draw: function (S, pState) {
          var liveOn = pState.t >= 0.05 ? 1 : 0;
          S.sticker('fox_positive', 1560, 560, 185, { c: 'c1', live: liveOn, _focusGroup: 'stk:fox', _focusRank: 0 });
          S.sticker('crow_negative', 1560, 825, 145, { c: 'c4', live: 0 });
        }
      }
    }
  };
  var reg = Ink.video.register(ep, assets, null);
  window.__r2Reg = reg;
  Ink.mount(document.getElementById('stage-root'), { scene: reg.scene, look: 'plate', pal: PAL, ui: false });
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
          const samples = [];
          const domStats = {};
          for (const [label, t] of [['rest', 0], ['peak', 1.1], ['trough', 2.2]]) {
            const probe = await page.eval(`window.__ink.seek(${t}); Ink.probe();`);
            samples.push({ t, probe });
            domStats[label] = await page.eval(`(() => {
              const fg = document.querySelector('.ink-fg');
              const mathFx = document.querySelector('.ink-math-fx');
              return {
                gGlowOps: Array.from(fg.querySelectorAll('[data-riso="glow"] > g[opacity]')).map((g) => Number(g.getAttribute('opacity'))),
                txtGlowOps: Array.from(fg.querySelectorAll('g[data-riso="glow"][opacity]')).map((g) => Number(g.getAttribute('opacity'))),
                mathGlowOps: mathFx ? Array.from(mathFx.querySelectorAll('.ink-glow-clone')).map((c) => parseFloat(c.style.opacity || '0')) : [],
                duoOps: Array.from(fg.querySelectorAll('[data-riso="duotone"]')).map((g) => Number(g.getAttribute('opacity') || g.getAttribute('fill-opacity') || '0')),
                mathDuoOps: mathFx ? Array.from(mathFx.querySelectorAll('.ink-duotone-clone.ink-lvonly')).map((c) => parseFloat(c.style.opacity || '0')) : [],
                dimqVal: Array.from(document.querySelectorAll('.ink-math-item.ink-has-lv')).map((n) => n.style.getPropertyValue('--ink-dimq-op')),
                stickerGlowCircles: document.querySelectorAll('[data-ink-glow="sticker"] circle').length,
                stickerGlows: document.querySelectorAll('[data-ink-glow="sticker"]').length
              };
            })()`);
          }

          assert.equal(checkRoseHueKept(samples, { palette: palObj }).violations.length, 0, `${pal}: roseHueKept clean`);
          assert.equal(checkRoseNoFlip(samples, { palette: palObj }).violations.length, 0, `${pal}: roseNoFlip clean`);
          assert.equal(checkFocusPaletteOnlyLive(samples, { palette: palObj }).violations.length, 0, `${pal}: focusPaletteOnlyLive clean`);
          assert.equal(checkNoContainerGlow(samples, { palette: palObj }).violations.length, 0, `${pal}: noContainerGlow clean`);
          assert.equal(checkTextBackdrop(samples[1].probe).violations.length, 0, `${pal}: textBackdrop clean`);
          const frPeak = checkFocusRules(samples[1].probe, { dark: palObj.dark });
          assert.equal(frPeak.pass, true, `${pal}: checkFocusRules pass: ${JSON.stringify(frPeak)}`);
          const rc = checkRestingContrast([samples[1], samples[2]], { palette: palObj });
          assert.equal(rc.pass, true, `${pal}: restingContrast clean: ${JSON.stringify(rc.violations)}`);

          const peakP = samples[1].probe;
          if (!palObj.dark) {
            const rowCells = ['1.00', '0.20', '0.14'].map((s) => peakP.items.find((it) => it.kind === 'cell' && it.str === s));
            assert.ok(rowCells.every((c) => c && c.live > 0.5 && c.rank === 0), 'Rose focused table row cells all hold P1 rank 0');
            const focusCell = peakP.items.find((it) => it.kind === 'cell' && it.str === '1.10');
            assert.ok(focusCell && focusCell.live > 0.5 && focusCell.rank === 1, 'Rose single focused table cell holds P2 rank 1');
            assert.equal(peakP.paintedItems.filter((p) => p.kind === 'table' || p.kind === 'table-ground' || p.kind === 'row-highlight').length, 0, 'Table rules and row wash keep single print');
            const liveCard = peakP.paintedItems.find((p) => p.kind === 'rect' && p.live > 0.5);
            assert.ok(liveCard && liveCard.duotone && liveCard.rank === 2, 'Rose live card rect holds outline duotone P3');
            const liveRanks = new Set(peakP.paintedItems.filter((p) => p.live > 0.5 && p.duotone && p.rank != null).map((p) => p.rank));
            assert.deepEqual([...liveRanks].sort(), [0, 1, 2, 3], 'Live motion/shape/sticker assets span P1..P4 ranks');
            const liveStk = peakP.paintedItems.find((p) => p.kind === 'sticker' && p.live > 0.5);
            assert.ok(liveStk && liveStk.duotone && liveStk.rank === 0, 'Rose live sticker painted with P1 rank');
            const peakDuo = domStats.peak.duoOps.filter((x) => x > 0.7);
            const troughDuo = domStats.trough.duoOps.filter((x) => Math.abs(x - 0.5) < 0.06);
            assert.ok(peakDuo.length >= 10 && troughDuo.length >= 10, 'Rose under-prints breathe 1.0 <-> 0.50 over 2.2s');
            assert.ok(domStats.peak.mathDuoOps.some((x) => x > 0.9) && domStats.trough.mathDuoOps.some((x) => Math.abs(x - 0.5) < 0.05), 'KaTeX under-print breathes');
          } else {
            const cardGl = peakP.glowLayers.find((g) => g.kind === 'rect');
            assert.ok(cardGl && cardGl.cls === 'outline' && cardGl.enclosedItems === 1, 'Night live card emits outline glow enclosing only its single label');
            assert.equal(domStats.peak.stickerGlows, 1, 'Night live sticker emits masked silhouette glow');
            assert.equal(domStats.peak.stickerGlowCircles, 0, 'Night sticker glow uses zero circular disc');
            const stkGl = peakP.glowLayers.find((g) => g.kind === 'sticker');
            assert.ok(stkGl && stkGl.shape === 'silhouette', 'Night sticker glowLayer recorded as silhouette');
            assert.ok(domStats.peak.gGlowOps.length > 0 && domStats.trough.gGlowOps.length === domStats.peak.gGlowOps.length);
            for (let k = 0; k < domStats.peak.gGlowOps.length; k++) {
              assert.ok(Math.abs(domStats.trough.gGlowOps[k] - domStats.peak.gGlowOps[k] * 0.5) < 0.02, `Night shape glow layer ${k} halves peak->trough`);
            }
            for (let k = 0; k < domStats.peak.txtGlowOps.length; k++) {
              assert.ok(Math.abs(domStats.trough.txtGlowOps[k] - domStats.peak.txtGlowOps[k] * 0.5) < 0.02, `Night text glow layer ${k} halves peak->trough`);
            }
            for (let k = 0; k < domStats.peak.mathGlowOps.length; k++) {
              assert.ok(Math.abs(domStats.trough.mathGlowOps[k] - domStats.peak.mathGlowOps[k] * 0.5) < 0.02, `Night math glow layer ${k} halves peak->trough`);
            }
            const midDim = domStats.peak.dimqVal.find(Boolean);
            const endDim = domStats.trough.dimqVal.find(Boolean);
            assert.ok(Number(midDim) > 0.55 && Number(midDim) < 0.85, `Night \\lv dimq smoothsteps at t=1.1 (~0.69), got ${midDim}`);
            assert.ok(Math.abs(Number(endDim) - 0.42) < 0.02, `Night \\lv dimq settles to 0.42 by t=2.2, got ${endDim}`);
          }
          } finally {
          await page.close();
        }
      }
    }, { maxBrowsers: 3 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('6. Sprint 4 R2 Chromium Engine Parity: F1 Seek/Moving/Scoped/Scene2/Cue Ranks, F2 Single-Dim & Structure Solid, F4 String Glow Drop, F5 Frozen Breathing, F8 34px c1, F11 Multi-Rank Math', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-v8-r2-'));
  try {
    const u = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlHead = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="${u('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${u('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${u('engine/type.css')}">
<style>html,body,#stage-root{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;}</style>
<script src="${u('engine/vendor/katex/katex.min.js')}"></script>
<script src="${u('engine/tokens.js')}"></script>
<script src="${u('engine/riso.js')}"></script>
<script src="${u('engine/ink.js')}"></script>
<script src="${u('engine/looks.js')}"></script>
<script src="${u('engine/micro.js')}"></script>
<script src="${u('engine/fx.js')}"></script>
<script src="${u('engine/cue.js')}"></script>
<script src="${u('engine/parts.js')}"></script>
<script src="${u('engine/video-stage.js')}"></script>
</head><body><div id="stage-root"></div>`;

    // Page A: Ink.video covering F1 (a,b,c,d), F2 (Rose & Night), F8, F11
    const videoHtml = path.join(tmpDir, 'r2-video.html');
    fs.writeFileSync(videoHtml, `${htmlHead}<script>
(function () {
  var PAL = new URLSearchParams(location.search).get('pal') || 'rose';
  var ep = {
    id: 'r2-video-audit',
    fps: 30,
    scenes: [
      {
        id: 's01',
        initialParts: ['a', 'b', 'sib', 'eq', 'mover'],
        beats: [{
          id: 'b0',
          narration: 'Scoped subkeys, multi-rank math, moving numbers, and dimmed siblings all align deterministically.',
          durSec: 4.5,
          subCues: [
            { at: 0.0, focus: ['a:value', 'eq:theta'] },
            { at: 0.3, focus: ['b:value', 'eq:lr'] },
            { at: 0.6, focus: ['a:value', 'b:value', 'eq:theta', 'eq:lr', 'mover'] }
          ]
        }]
      },
      {
        id: 's02',
        initialParts: ['s2only'],
        beats: [{
          id: 'b1',
          narration: 'Scene two isolates its own focus ranks without inheriting scene one.',
          durSec: 3.5,
          subCues: [
            { at: 0.0, focus: ['s2only'] }
          ]
        }]
      }
    ]
  };
  var assets = {
    order: ['a', 'b', 'sib', 'eq', 'mover', 's2only'],
    anchors: {
      a: { x: 120, y: 120, w: 300, h: 180 },
      b: { x: 460, y: 120, w: 300, h: 180 },
      sib: { x: 120, y: 360, w: 660, h: 480 },
      eq: { x: 860, y: 140, w: 860, h: 260 },
      mover: { x: 960, y: 480, w: 420, h: 240 },
      s2only: { x: 500, y: 340, w: 500, h: 260 }
    },
    parts: {
      a: {
        box: { x: 120, y: 120, w: 300, h: 180 },
        draw: function (S, pState, ctx) {
          S.num(270, 210, 12, { dec: 0, size: 120, c: 'c1', ...ctx.spot('a:value') });
        }
      },
      b: {
        box: { x: 460, y: 120, w: 300, h: 180 },
        draw: function (S, pState, ctx) {
          S.num(610, 210, 24, { dec: 0, size: 120, c: 'c2', ...ctx.spot('b:value') });
        }
      },
      sib: {
        box: { x: 120, y: 360, w: 660, h: 480 },
        plotBox: { x: 150, y: 400, w: 560, h: 380 },
        label: { text: 'Sibling Label', x: 520, y: 420, size: 46, c: 'ink' },
        math: { tex: 'y = \\\\focus{w}{w} x', x: 420, y: 500, size: 68 },
        draw: function (S) {
          S.axes({ x: 180, y: 560, w: 460, h: 200, xr: [0, 10], yr: [0, 5], xt: [0, 5, 10], yt: [0, 5] });
          S.label(210, 420, 'Step', { size: 34, c: 'c1', live: 0, dimExempt: true, preserveCase: true });
        }
      },
      eq: {
        box: { x: 860, y: 140, w: 860, h: 260 },
        math: { tex: '\\\\focus{theta}{\\\\theta} + \\\\focus{lr}{\\\\eta}', x: 1290, y: 260, size: 84 }
      },
      mover: {
        box: { x: 960, y: 480, w: 420, h: 240 },
        draw: function (S, pState) {
          var dx = pState.t * 95;
          S.num(1020 + dx, 600, 9.8, { dec: 1, size: 120, c: 'c3', live: pState.live });
        }
      },
      s2only: {
        box: { x: 500, y: 340, w: 500, h: 260 },
        draw: function (S, pState) {
          S.num(750, 470, 77, { dec: 0, size: 130, c: 'c1', live: pState.live });
        }
      }
    }
  };
  var reg = Ink.video.register(ep, assets, null);
  window.__r2Reg = reg;
  Ink.mount(document.getElementById('stage-root'), { scene: reg.scene, look: 'plate', pal: PAL, ui: false });
})();
</script></body></html>`);

    // Page B: Standalone Ink.cue + F4 oversized string glow + F5 frozen breathing scene
    const cueAndMiscHtml = path.join(tmpDir, 'r2-misc.html');
    fs.writeFileSync(cueAndMiscHtml, `${htmlHead}<script>
(function () {
  var P = new URLSearchParams(location.search);
  var PAL = P.get('pal') || 'rose';
  var MODE = P.get('mode') || 'cue';
  var plan = MODE === 'cue' ? Ink.cue.compile([
    ['spotlight', 'alpha', { at: 0.0, until: 1.2 }],
    ['spotlight', 'beta',  { at: 2.2, until: 4.0 }]
  ], { mode: 'video' }) : null;

  Ink.mount(document.getElementById('stage-root'), {
    look: 'plate', pal: PAL, ui: false,
    scene: {
      id: 'r2-misc',
      dur: 4.5,
      draw: function (S, t) {
        if (MODE === 'cue') {
          var anchors = { alpha: { x: 240, y: 240, w: 260, h: 180 }, beta: { x: 660, y: 240, w: 260, h: 180 } };
          var stA = Ink.cue.state(plan, t, 'alpha', { dark: S.pal.dark });
          var stB = Ink.cue.state(plan, t, 'beta', { dark: S.pal.dark });
          S.num(370, 330, 11, { dec: 0, size: 120, c: 'c1', live: stA.live, _focusRank: stA._focusRank, _focusGroup: stA._focusGroup });
          S.num(790, 330, 22, { dec: 0, size: 120, c: 'c2', live: stB.live, _focusRank: stB._focusRank, _focusGroup: stB._focusGroup });
          Ink.cue.overlay(S, plan, t, anchors, { dark: S.pal.dark });
        } else if (MODE === 'glow') {
          S.focus({ dim: 0.42 });
          S.focusGlow('M 60 60 L 1860 60 L 1860 1020 L 60 1020 Z', { tok: 'c3', live: 1 });
          S.focusGlow('M 200 200 L 400 200 L 400 300 Z', { tok: 'c3', live: 1 });
          S.num(300, 250, 42, { dec: 0, size: 120, c: 'c3', live: 1 });
        } else if (MODE === 'frozen') {
          S.focus({ dim: S.pal.dark ? 0.42 : 0.20 });
          S.num(540, 420, 3.14, { dec: 2, size: 160, c: 'c3', live: 1 });
          S.label(1120, 420, 'Static resting label', { size: 48, c: 'ink', live: 0 });
        }
      }
    }
  });
})();
</script></body></html>`);

    await withBrowser(async (browser) => {
      // 1. Sequential vs Fresh Late Direct Seek Parity (Rose) & Scoped/Sibling/Multi-Rank/34px checks
      const seqPage = await browser.page(`${pathToFileURL(videoHtml).href}?pal=rose`);
      let s2T = 5.5;
      try {
        s2T = Number((await seqPage.eval('window.__r2Reg.timeline.beats[1].start + 1.0')).toFixed(2));
        for (const t of [0, 0.5, 1.5, 2.8, 3.5, s2T]) {
          await seqPage.seek(t);
        }
        await seqPage.seek(3.2);
        const seqProbe = await seqPage.eval('Ink.probe()');
        await seqPage.seek(s2T);
        const seqS2Probe = await seqPage.eval('Ink.probe()');

        const randPage = await browser.page(`${pathToFileURL(videoHtml).href}?pal=rose`);
        try {
          await randPage.seek(s2T);
          const randS2Probe = await randPage.eval('Ink.probe()');
          await randPage.seek(3.2);
          const randProbe = await randPage.eval('Ink.probe()');

          // F1a: Identical ranks and colors on cold random-access seek vs sequential playback
          const normRanks = (p) => p.items.map((it) => `${it.kind}:${it.str}:${it.rank}:${it.color}:${it.underColor}`);
          assert.deepEqual(normRanks(randProbe), normRanks(seqProbe), 'F1a: cold late seek to s01 t=3.2 matches sequential playback');
          assert.deepEqual(normRanks(randS2Probe), normRanks(seqS2Probe), 'F1a: cold direct seek to s02 t=5.5 matches sequential playback');

          // F1c: Scoped a:value vs b:value distinct ranks (0 vs 1)
          const numA = seqProbe.items.find((it) => it.kind === 'num' && it.str === '12');
          const numB = seqProbe.items.find((it) => it.kind === 'num' && it.str === '24');
          assert.notEqual(numA?.rank, numB?.rank, `F1c: a:value (${numA?.rank}) and b:value (${numB?.rank}) must not collide`);

          // F1d: Scene 2 item starts cleanly at P1 (rank 0), not inheriting Scene 1 nextRank
          const s2Num = randS2Probe.items.find((it) => it.kind === 'num' && it.str === '77');
          assert.equal(s2Num?.rank, 0, 'F1d: Scene 2 focused item gets fresh P1 rank 0');

          // F2 (Rose): Sibling axes/plotBox solid (1.0) and label/math (~0.20, never 0.04/0.008)
          const sibLbl = seqProbe.items.find((it) => it.kind === 'label' && it.str === 'Sibling Label');
          const sibMath = seqProbe.items.find((it) => it.kind === 'math' && String(it.str || '').includes('y ='));
          const sibAxis = seqProbe.items.find((it) => it.isAxis === true && Math.abs((it.effA ?? 1) - 1.0) < 0.02);
          assert.ok(sibAxis, 'F2: sibling S.axes stays solid ~1.0');
          assert.ok(sibLbl && Math.abs(sibLbl.effA - 0.20) < 0.04, `F2 Rose: sibling label effA ~0.20 (got ${sibLbl?.effA})`);
          assert.ok(sibMath && Math.abs(sibMath.effA - 0.20) < 0.04, `F2 Rose: sibling \\focus math effA ~0.20 (got ${sibMath?.effA})`);

          // F8: 34px lifted Rose c1 passes both restingContrast and roseHueKept
          const step34 = seqProbe.items.find((it) => it.kind === 'label' && it.str === 'Step');
          assert.ok(step34, 'F8: 34px c1 label rendered');
          assert.equal(checkRestingContrast([seqProbe]).pass, true, 'F8: restingContrast passes with 34px Rose c1');
          assert.equal(checkRoseHueKept([seqProbe]).pass, true, 'F8: roseHueKept passes with 34px Rose c1');

          // F11: Multi-rank \focus inside single S.math equation emits distinct P1 & P2 CSS clones & colors
          const mInfo = await randPage.eval(`(() => {
            const clones = Array.from(document.querySelectorAll('.ink-duotone-clone.ink-lvonly'));
            const r0Spans = document.querySelectorAll('.ink-math-lv.ink-rank-0');
            const r1Spans = document.querySelectorAll('.ink-math-lv.ink-rank-1');
            const root = document.querySelector('.ink-math-item.ink-duotone-lv');
            const cs = root ? getComputedStyle(root) : null;
            return {
              cloneClasses: clones.map((c) => c.className),
              r0Count: r0Spans.length,
              r1Count: r1Spans.length,
              dp0: cs ? cs.getPropertyValue('--ink-dp-0').trim() : '',
              dp1: cs ? cs.getPropertyValue('--ink-dp-1').trim() : '',
            };
          })()`);
          assert.ok(mInfo.r0Count >= 1 && mInfo.r1Count >= 1, 'F11: KaTeX renders distinct .ink-rank-0 and .ink-rank-1 spans');
          assert.ok(mInfo.cloneClasses.some((c) => c.includes('ink-rankonly-0')) && mInfo.cloneClasses.some((c) => c.includes('ink-rankonly-1')), 'F11: separate rankonly under-clones rendered');
          assert.ok(mInfo.dp0 && mInfo.dp1 && mInfo.dp0 !== mInfo.dp1, `F11: distinct per-rank duotone paints (${mInfo.dp0} vs ${mInfo.dp1})`);

          // F1b: Moving live S.num holds one constant rank across 4 positions (> 60px apart)
          const moverRanks = [];
          const moverXs = [];
          for (const tm of [0.8, 1.4, 2.0, 2.8]) {
            await seqPage.seek(tm);
            const pr = await seqPage.eval('Ink.probe()');
            const mv = pr.items.find((it) => it.kind === 'num' && it.str === '9.8');
            if (mv) {
              moverRanks.push(mv.rank);
              moverXs.push(mv.box?.x ?? 0);
            }
          }
          assert.equal(moverRanks.length, 4);
          assert.ok(Math.abs(moverXs[3] - moverXs[0]) > 150, 'F1b: live S.num moved > 150px');
          assert.equal(new Set(moverRanks).size, 1, `F1b: moving live S.num kept stable rank across motion (${moverRanks.join(',')})`);
        } finally {
          await randPage.close();
        }
      } finally {
        await seqPage.close();
      }

      // 2. F2 (Night) Sibling Single-Dim Check (~0.42, never 0.04/0.008)
      const nightPage = await browser.page(`${pathToFileURL(videoHtml).href}?pal=night`);
      try {
        await nightPage.seek(3.2);
        const nProbe = await nightPage.eval('Ink.probe()');
        const sibLbl = nProbe.items.find((it) => it.kind === 'label' && it.str === 'Sibling Label');
        const sibMath = nProbe.items.find((it) => it.kind === 'math' && String(it.str || '').includes('y ='));
        const sibAxis = nProbe.items.find((it) => it.isAxis === true && Math.abs((it.effA ?? 1) - 1.0) < 0.02);
        assert.ok(sibAxis, 'F2 Night: sibling S.axes stays solid ~1.0');
        assert.ok(sibLbl && Math.abs(sibLbl.effA - 0.42) < 0.04, `F2 Night: sibling label effA ~0.42 (got ${sibLbl?.effA})`);
        assert.ok(sibMath && Math.abs(sibMath.effA - 0.42) < 0.04, `F2 Night: sibling \\focus math effA ~0.42 (got ${sibMath?.effA})`);
      } finally {
        await nightPage.close();
      }

      // 3. F1e Ink.cue Standalone Plan Ranks & Cold Seek Parity
      const cuePage = await browser.page(`${pathToFileURL(cueAndMiscHtml).href}?pal=rose&mode=cue`);
      try {
        await cuePage.seek(3.0);
        const cpLate = await cuePage.eval('Ink.probe()');
        const n22 = cpLate.items.find((it) => it.kind === 'num' && it.str === '22');
        assert.equal(n22?.rank, 1, 'F1e: cold late seek gives Ink.cue beta P2 rank 1');
        await cuePage.seek(0.8);
        const cpEarly = await cuePage.eval('Ink.probe()');
        const n11 = cpEarly.items.find((it) => it.kind === 'num' && it.str === '11');
        assert.equal(n11?.rank, 0, 'F1e: Ink.cue alpha gets P1 rank 0');
      } finally {
        await cuePage.close();
      }

      // 4. F4 String d Full-Plate Glow Blocked vs Valid Bounded Path Allowed
      const glowPage = await browser.page(`${pathToFileURL(cueAndMiscHtml).href}?pal=night&mode=glow`);
      try {
        await glowPage.seek(0.5);
        const gp = await glowPage.eval('Ink.probe()');
        assert.ok(gp.glowLayers.some((g) => g.box && g.box.w === 200 && g.box.h === 100), 'F4: bounded 200x100 string path glow emitted');
        assert.equal(gp.glowLayers.some((g) => !g.box || (g.box.w * g.box.h > 170000)), false, 'F4: oversized full-plate string glow path dropped');
        assert.equal(checkNoContainerGlow([gp]).pass, true, 'F4: checkNoContainerGlow passes once oversized path is blocked');
      } finally {
        await glowPage.close();
      }

      // 5. F5 Frozen Rose & Night Breathing Keeps Same contentHash While Breathing Changes Dom/Hash
      for (const fPal of ['rose', 'night']) {
        const fPage = await browser.page(`${pathToFileURL(cueAndMiscHtml).href}?pal=${fPal}&mode=frozen`);
        try {
          const samples = [];
          for (const t of [0.2, 0.75, 1.3, 1.85, 2.4]) {
            await fPage.seek(t);
            const pr = await fPage.eval('Ink.probe()');
            samples.push({ t, kind: 'speech-liveness', beatId: 'b0', speechWindow: [0.1, 2.9], activeSpeechDur: 2.8, probe: pr });
          }
          const contentHashes = new Set(samples.map((s) => s.probe.contentHash));
          assert.equal(contentHashes.size, 1, `F5 (${fPal}): frozen breathing scene emits identical probe.contentHash across time`);
          const beats = [{ id: 'b0', start: 0, end: 3.0, voiceStart: 0.1, voiceEnd: 2.9 }];
          const ml = checkMotionLiveness(samples, { comp: 'motion', beats });
          assert.equal(ml.pass, false, `F5 (${fPal}): checkMotionLiveness catches frozen breathing scene`);
        } finally {
          await fPage.close();
        }
      }
    }, { maxBrowsers: 3 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('7. Sprint 4 R3 (N1, N3, N4, N7, N11): Standalone Stable Ranks, Zero Duplicate style=, Strict 8% Glow & Exact Bezier BBox, Authored Night Opacity Motion, Mixed \\lv + Multi-Rank \\focus', () => {
  const { Ink, dom } = loadV8Env();
  const tokens = JSON.parse(read('engine/tokens.json'));

  // N1: Standalone Ink.mount with live turnover (A drops out, earlier-drawn B enters, cold late seek matches sequential)
  Ink.scene({
    id: 'n1-turnover',
    dur: 3.5,
    draw(S, t) {
      // B is drawn BEFORE A in draw order, enters at t >= 1, stays live after A drops out at t >= 2
      S.text(400, 300, 'B-item', { id: 'itemB', size: 48, c: 'c2', live: t >= 1 ? 1 : 0 });
      S.text(400, 420, 'A-item', { id: 'itemA', size: 48, c: 'c1', live: t < 2 ? 1 : 0 });
    },
  });
  Ink.scene({
    id: 'n1-dots-turnover',
    dur: 3.5,
    draw(S, t) {
      // Unnamed siblings of the SAME kind+color where earlier dot enters at t >= 1 while later dot is live at t = 0
      S.dot(700, 300, 14, { c: 'c4', live: t >= 1 ? 1 : 0 });
      S.dot(700, 420, 14, { c: 'c4', live: t < 2 ? 1 : 0 });
    },
  });
  Ink.scene({
    id: 'n1-scene2',
    dur: 2.0,
    draw(S) {
      S.text(500, 500, 'S2-item', { id: 'itemS2', size: 48, c: 'c1', live: 1 });
    },
  });

  const rSeq = dom.makeEl('div');
  const cSeq = Ink.mount(rSeq, { scene: 'n1-turnover', look: 'plate', pal: 'rose', t: 0 });
  const pr05 = cSeq.probe(0.5);
  assert.equal(pr05.items.find((it) => it.id === 'itemA').rank, 0, 'N1: A starts P1 (rank 0)');
  const pr15 = cSeq.probe(1.5);
  assert.equal(pr15.items.find((it) => it.id === 'itemA').rank, 0, 'N1: A STAYS P1 when earlier-drawn B enters');
  assert.equal(pr15.items.find((it) => it.id === 'itemB').rank, 1, 'N1: earlier-drawn B gets P2 (rank 1)');
  const pr25 = cSeq.probe(2.5);
  assert.equal(pr25.items.find((it) => it.id === 'itemB').rank, 1, 'N1: B STAYS P2 (rank 1) after A drops out');
  assert.equal(pr25.items.find((it) => it.id === 'itemB').color.toLowerCase(), '#d9c2ff');

  // Cold direct seek to t=2.5 matches sequential playback
  const rCold = dom.makeEl('div');
  const cCold = Ink.mount(rCold, { scene: 'n1-turnover', look: 'plate', pal: 'rose', t: 2.5 });
  const prCold25 = cCold.probe(2.5);
  assert.equal(prCold25.items.find((it) => it.id === 'itemB').rank, 1, 'N1: cold late seek t=2.5 gives B P2 (rank 1)');
  cCold.destroy();

  // Unnamed sibling dots keep stable chronological ranks across turnover
  cSeq.set({ scene: 'n1-dots-turnover' });
  const d05 = cSeq.probe(0.5).paintedItems.filter((p) => p.kind === 'dot');
  assert.equal(d05[1].rank, 0, 'N1: unnamed later dot starts P1 (rank 0)');
  const d15 = cSeq.probe(1.5).paintedItems.filter((p) => p.kind === 'dot');
  assert.deepStrictEqual(Array.from(d15, (d) => d.rank), [1, 0], 'N1: unnamed dots keep [earlier=1, later=0] after earlier dot becomes live');
  const d25 = cSeq.probe(2.5).paintedItems.filter((p) => p.kind === 'dot');
  assert.equal(d25[0].rank, 1, 'N1: unnamed earlier dot STAYS P2 (rank 1) after later dot drops out');

  // ctrl.set({ scene }) recomputes fresh fallback ranks for scene2
  cSeq.set({ scene: 'n1-scene2' });
  const prS2 = cSeq.probe(0.5);
  assert.equal(prS2.items.find((it) => it.id === 'itemS2').rank, 0, 'N1: ctrl.set({ scene }) resets ranks cleanly to P1');
  cSeq.destroy();

  // N3: Zero duplicate style= on resting Rose S.num or any SVG element
  Ink.scene({
    id: 'n3-num-style',
    dur: 1,
    draw(S) {
      S.num(360, 260, 1.5, { dec: 1, sign: true, size: 110, c: 'c4', live: 0 });
      S.num(740, 260, 2.18, { dec: 2, size: 130, c: 'c3', live: 1 });
      S.text(360, 440, 'Rest label', { size: 42, c: 'c1', live: 0 });
      S.tag(740, 440, 'Live tag', { size: 42, c: 'c2', live: 1 });
    },
  });
  const rN3 = dom.makeEl('div');
  const cN3 = Ink.mount(rN3, { scene: 'n3-num-style', look: 'plate', pal: 'rose', t: 0 });
  const fgN3 = rN3.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const tagsN3 = fgN3.match(/<[^>]+>/g) || [];
  for (const tag of tagsN3) {
    const styleCount = (tag.match(/\bstyle=/gi) || []).length;
    assert.ok(styleCount <= 1, `N3: element must never have duplicate style= attr: ${tag}`);
  }
  assert.ok(
    /<text\b[^>]*style="mix-blend-mode:multiply;[^"]*font-size:110/.test(fgN3),
    'N3: resting Rose S.num shadow merges mix-blend-mode and font-size into one style=',
  );
  cN3.destroy();

  // N4: Exact Bezier extrema + Night 8% area cap across S.crayon & S.focusGlow(string, small o.box)
  const cubicBBox = Ink._svgPathBBox('M 0 0 C 0 2000 0 -20000 100 0');
  assert.ok(cubicBBox && cubicBBox.y + cubicBBox.h > 125, `N4: exact cubic extremum (~130.17) captured, got maxY=${cubicBBox ? cubicBBox.y + cubicBBox.h : null}`);
  const quadBBox = Ink._svgPathBBox('M 0 0 Q 0 1000 100 0');
  assert.ok(quadBBox && Math.abs((quadBBox.y + quadBBox.h) - 500) < 1e-3, `N4: exact quadratic extremum 500 captured, got ${quadBBox ? quadBBox.y + quadBBox.h : null}`);

  Ink.scene({
    id: 'n4-glow-cap',
    dur: 1,
    draw(S) {
      // 10% stage area crayon (800 x 240 = 192,000 > 165,888): must NOT glow
      S.crayon([[100, 100], [900, 100], [900, 340], [100, 340]], { c: 'c1', live: 1 });
      // Oversized string path smuggled with tiny o.box: must be dropped
      S.focusGlow('M 60 60 L 1860 60 L 1860 1020 L 60 1020 Z', { box: { x: 100, y: 100, w: 40, h: 40 }, tok: 'c2', live: 1 });
      // Bounded crayon (300 x 200 = 60,000 <= 165,888): valid glow
      S.crayon([[1000, 400], [1300, 400], [1300, 600], [1000, 600]], { c: 'c3', live: 1 });
    },
  });
  const rN4 = dom.makeEl('div');
  const cN4 = Ink.mount(rN4, { scene: 'n4-glow-cap', look: 'plate', pal: 'night', t: 0.5 });
  const prN4 = cN4.probe(0.5);
  assert.equal(prN4.glowLayers.length, 1, 'N4: only bounded 60,000 px^2 crayon emits glow');
  assert.ok(prN4.glowLayers[0].area <= 0.08 * 1920 * 1080);
  assert.equal(checkNoContainerGlow([prN4], { palette: tokens.palettes.night }).pass, true);
  cN4.destroy();

  // N7: Authored Night S.focusGlow opacity fade changes probe.contentHash and passes motion; frozen fails
  Ink.scene({
    id: 'n7-night-fade',
    dur: 2.5,
    draw(S, t) {
      const a = Math.min(1, 0.1 + 0.35 * t);
      S.focusGlow({ x: 300, y: 300, w: 220, h: 120 }, { tok: 'c3', live: 1, a });
      S.rect(300, 300, 220, 120, { c: 'c3', fc: 'paper', fill: 'solid', w: 3, live: 0, dimExempt: true });
    },
  });
  const rN7 = dom.makeEl('div');
  const cN7 = Ink.mount(rN7, { scene: 'n7-night-fade', look: 'plate', pal: 'night', t: 0 });
  const fadeSamples = [0.2, 0.7, 1.2, 1.7, 2.2].map((t) => ({ t, probe: cN7.probe(t) }));
  const fadeHashes = new Set(fadeSamples.map((s) => s.probe.contentHash));
  assert.equal(fadeHashes.size, 5, 'N7: authored Night S.focusGlow opacity fade produces distinct contentHash across frames');
  const fadeEval = evaluate(fadeSamples, {
    comp: 'motion', dur: 2.5, enforceAttention: false, enforceCanvasUtilization: false, enforceTextScale: false, enforceRestingContrast: false,
  });
  assert.equal(fadeEval.checks.motion, 1, 'N7: authored Night S.focusGlow opacity fade passes motion === 1');
  cN7.destroy();

  // N11: Mixed plain \lv{} + multi-rank \focus{} inside single S.math emits .ink-rankonly-plain alongside rank clones
  Ink.scene({
    id: 'n11-mixed-lv',
    dur: 1,
    draw(S) {
      S.math(900, 480, '\\lv{x} + \\focus{a}{y} + \\focus{b}{z}', {
        size: 72,
        focusWeights: { a: 1, b: 1 },
        focusRanks: { a: 0, b: 1 },
        live: 1,
      });
    },
  });
  const rN11 = dom.makeEl('div');
  const cN11 = Ink.mount(rN11, { scene: 'n11-mixed-lv', look: 'plate', pal: 'rose', t: 0.5 });
  const mLayerN11 = rN11.children[0].children[2].children[1].children[1];
  const fxN11 = mLayerN11.children.find((c) => c.classList.contains('ink-math-fx'));
  const cloneClsN11 = fxN11.children.map((c) => c.className);
  assert.ok(cloneClsN11.some((c) => c.includes('ink-rankonly-0')), 'N11: emits ink-rankonly-0');
  assert.ok(cloneClsN11.some((c) => c.includes('ink-rankonly-1')), 'N11: emits ink-rankonly-1');
  assert.ok(cloneClsN11.some((c) => c.includes('ink-rankonly-plain')), 'N11: emits ink-rankonly-plain for unranked \\lv{}');
  const baseCss = dom.document.head.children.map((n) => n.textContent || n.innerHTML || '').join('\n');
  assert.ok(baseCss.includes('.ink-rankonly-plain'), 'N11: stylesheet includes .ink-rankonly-plain rules');
  cN11.destroy();
});
