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
  checkNoCrossOrStrike,
  checkRejectBracketClear,
  checkRestingContrast,
  checkRoseHueKept,
  checkRoseNoFlip,
  checkRosePensOnly,
  checkTextBackdrop,
  checkThinkCardUnfocused,
  checkEqAccentTable,
  evaluate,
  findRawLatexInText,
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
        if (sel === '[data-role="reject-bracket"]') {
          const out = [];
          const re = /<g\b([^>]*\bdata-role="reject-bracket"[^>]*)>/g;
          let m;
          while ((m = re.exec(_innerHTML))) {
            const attrsStr = m[1];
            const readAttr = (k) => {
              const am = new RegExp(`\\b${k}="([^"]*)"`).exec(attrsStr);
              return am ? am[1] : null;
            };
            const boxRaw = (readAttr('data-ink-box') || '').split(',').map(Number);
            const rect = boxRaw.length === 4 && boxRaw.every(Number.isFinite)
              ? { left: boxRaw[0], top: boxRaw[1], width: boxRaw[2], height: boxRaw[3] }
              : { left: 0, top: 0, width: 16, height: 60 };
            out.push({
              dataset: {
                role: 'reject-bracket',
                rejectId: readAttr('data-reject-id') || '',
                rejectP: readAttr('data-reject-p') || '',
                strokeWidth: readAttr('data-stroke-width') || '',
                inkBox: readAttr('data-ink-box') || '',
              },
              style: {},
              getAttribute: readAttr,
              getBoundingClientRect: () => rect,
            });
          }
          return out;
        }
        if (sel === '[data-riso="shimmer"]' || sel === '[data-ink-breathe="1"]') {
          const needle = sel === '[data-riso="shimmer"]' ? 'data-riso="shimmer"' : 'data-ink-breathe="1"';
          const out = [];
          const re = new RegExp(`<[^>]*\\b${needle.replace(/"/g, '"')}[^>]*>`, 'g');
          let m;
          while ((m = re.exec(_innerHTML))) out.push({ getAttribute: () => '1' });
          for (const ch of children) {
            if (ch && ((sel === '[data-ink-breathe="1"]' && ch.dataset && ch.dataset.inkBreathe === '1')
              || (sel === '[data-riso="shimmer"]' && ch.dataset && ch.dataset.riso === 'shimmer'))) {
              out.push(ch);
            }
          }
          return out;
        }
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

function loadV8Env(opts = {}) {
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
  if (!opts.noKatex) {
    vm.runInContext(read('engine/vendor/katex/katex.min.js'), ctx, { filename: 'engine/vendor/katex/katex.min.js' });
    dom.window.katex = ctx.katex;
  }
  for (const rel of ['engine/tokens.js', 'engine/riso.js', 'engine/looks.js', 'engine/ink.js', 'engine/cue.js', 'engine/parts.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return { Ink: ctx.Ink, dom, ctx };
}

test('1. W1 / Focus Look v2: Single-source ROSE_FOCUS (4 pens, 0.85/1.00, 0.35 dim, 1.2px blur, 0 breathe), resting hue preservation, zero URL flags', () => {
  const tokensJson = JSON.parse(read('engine/tokens.json'));
  assert.equal(DEFAULT_LIMITS.focusMaxScale, 1.0, 'DEFAULT_LIMITS.focusMaxScale === 1.0');
  assert.equal(tokensJson.limits.focusMaxScale, 1.0, 'tokens.json focusMaxScale === 1.0');
  assert.equal(tokensJson.limits.focusBlurOnlyDimmed, 0, 'tokens.json replaces focusNoBlur with focusBlurOnlyDimmed');
  const expectedPalKeys = ['id', 'kind', 'dark', 'paper', 'paper2', 'ink', 'mathInk', 'mute', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4'];
  assert.deepEqual(Object.keys(tokensJson.palettes.rose), expectedPalKeys, 'zero extra author palette tokens added to rose');
  assert.deepEqual(Object.keys(tokensJson.palettes.night), expectedPalKeys, 'zero extra author palette tokens added to night');
  assert.deepEqual(
    {
      ink: tokensJson.palettes.rose.ink,
      mathInk: tokensJson.palettes.rose.mathInk,
      mute: tokensJson.palettes.rose.mute,
      c1: tokensJson.palettes.rose.c1,
      c2: tokensJson.palettes.rose.c2,
      c3: tokensJson.palettes.rose.c3,
      c4: tokensJson.palettes.rose.c4,
    },
    {
      ink: '#2B1A4F',
      mathInk: '#2B1A4F',
      mute: '#7B6E88',
      c1: '#6A4BA8',
      c2: '#FF5FA2',
      c3: '#C9A0FF',
      c4: '#D9C2FF',
    },
    'Rose palette locked to 4 W1 pens'
  );

  const { Ink, dom } = loadV8Env();
  const rose = Ink.palette('rose');
  const night = Ink.palette('night');

  // Verify single-source table Ink.riso.ROSE_FOCUS
  const rf = Ink.riso.ROSE_FOCUS;
  assert.ok(rf && Array.isArray(rf.pals) && rf.pals.length === 4);
  assert.deepEqual(Array.from(rf.pals, (p) => [p.top, p.under]), [
    ['#6A4BA8', '#2B1A4F'],
    ['#FF5FA2', '#6B0F2E'],
    ['#C9A0FF', '#3D1E7A'],
    ['#D9C2FF', '#C2187E'],
  ]);
  assert.deepEqual({ ...rf.rest }, { op: 0.85, inkUnder: '#2B1A4F', inkOp: 0.85 });
  assert.equal(rf.breathe, undefined, 'W1 retires Rose breathing');
  assert.equal(rf.dim, 0.35);
  assert.equal(rf.blurPx, 1.2);
  assert.equal(rf.inSec, 1.8);
  assert.equal(rf.outSec, 2.4);
  assert.equal(rf.handoffSec, 1.4);
  assert.equal(rf.fadeSec, 2.1);
  assert.equal(rf.focusUnderOp, 1.00);
  assert.equal(rf.offsetScale, 0.75);

  assert.equal(Ink.riso.shadowPink(rose).toLowerCase(), '#3d1e7a', 'derived P3 under #3D1E7A for shadowPink');
  assert.equal(Ink.resolveDuotone(night, true), null, 'Night ignores duotone option');
  assert.equal(Ink.resolveDuotone(rose, false), null, 'Explicit duotone:false disables duotone on Rose');
  const duAutoRest = Ink.resolveDuotone(rose, 'auto', false);
  assert.ok(duAutoRest && duAutoRest.enabled, 'Rose duotone is ALWAYS ON even when hasFocus=false');
  assert.equal(duAutoRest.inkUnder.toLowerCase(), '#2b1a4f');
  assert.equal(duAutoRest.inkUnderOp, 0.85);
  assert.equal(duAutoRest.restUnderOp, 0.85);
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

  // Resting frame (t = 0): duotone ALWAYS ON, P1..P4 top over under @ 0.85
  const rootRest = dom.makeEl('div');
  const ctrlRest = Ink.mount(rootRest, { scene: 'v8-default-focus', look: 'plate', pal: 'rose', t: 0 });
  const prRest = ctrlRest.probe(0);
  const fgRest = rootRest.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prRest.duotoneActive, true, 'Rose duotone active at t=0 (zero live items)');
  assert.equal(prRest.roseBreatheCount, 0, 'Rose emits zero breathing nodes at rest');
  assert.ok(fgRest.includes('data-riso="duotone"'), 'Rose emits duotone under-print at rest');
  const c4Rest = prRest.items.find((it) => it.str.includes('resting eta'));
  assert.equal(c4Rest.color.toLowerCase(), '#d9c2ff', 'resting c4 keeps P4 top #D9C2FF');
  assert.equal(c4Rest.underColor.toLowerCase(), '#c2187e', 'resting c4 under-print is P4 magenta #C2187E');
  assert.equal(c4Rest.underOp, 0.85, 'resting under-print opacity is 0.85');
  const inkRest = prRest.items.find((it) => it.str.toLowerCase().includes('ink note'));
  assert.equal(inkRest.color.toLowerCase(), '#6a4ba8', 'resting ink label snaps to P1 top #6A4BA8');
  assert.equal(inkRest.underColor.toLowerCase(), '#2b1a4f', 'resting ink under-print is P1 indigo #2B1A4F');
  assert.equal(inkRest.underOp, 0.85);
  ctrlRest.destroy();

  // Active frame (t = 1.1): focus NEVER shifts hue; siblings dim to 0.35 + S2 blur; Night N1 untouched
  const rootR = dom.makeEl('div');
  const ctrlR = Ink.mount(rootR, { scene: 'v8-default-focus', look: 'plate', pal: 'rose', t: 1.1 });
  const prR = ctrlR.probe(1.1);
  const fgR = rootR.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prR.duotoneActive, true);
  assert.equal(prR.roseBreatheCount, 0, 'Rose emits zero breathing nodes while active');
  assert.equal(prR.focusBlurs.length, 0, 'Rose active S2 blur triggers zero focusBlurs violations');
  assert.ok(prR.blurFilters.length >= 1 && prR.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === rf.blurPx), `Rose S2 fixed-${rf.blurPx} blur applied only to dimmed non-structure items`);
  assert.ok(fgR.includes('data-focus-scale="1.000"') && !fgR.includes('scale(1.0800)'));
  assert.ok(/#c9a0ff/i.test(fgR) && /#3d1e7a/i.test(fgR), 'Rose live c3 item stays P3 #C9A0FF / #3D1E7A (no hue shift)');
  assert.ok(fgR.includes('opacity="0.350"'), 'Rose unfocused siblings dim to 0.350');
  const c4Live = prR.items.find((it) => it.str.includes('resting eta'));
  assert.equal(c4Live.color.toLowerCase(), '#d9c2ff', 'resting c4 NEVER shifts color when siblings focus');
  const c3Live = prR.items.find((it) => it.str.includes('Balanced'));
  assert.equal(c3Live.color.toLowerCase(), '#c9a0ff', 'focused c3 keeps own pen P3 #C9A0FF');
  assert.equal(c3Live.underOp, 1.0, 'focused item under-print rises to 1.00');
  ctrlR.destroy();

  const rootN = dom.makeEl('div');
  const ctrlN = Ink.mount(rootN, { scene: 'v8-default-focus', look: 'plate', pal: 'night', t: 1.1 });
  const prN = ctrlN.probe(1.1);
  const fgN = rootN.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prN.duotoneActive, false);
  assert.equal(prN.focusBlurs.length, 0);
  assert.equal(prN.nightBreatheCount, 0);
  assert.ok(fgN.includes('data-focus-scale="1.000"') && /#303078/i.test(fgN) && /#5059c8/i.test(fgN));
  assert.ok(fgN.includes('data-band-op="1.000"') && fgN.includes('opacity="0.420"'));
  ctrlN.destroy();
});

test('2. W1 Rose Zero Breathing (Constant 1.00 Under-Print), Own-Pen Hue Preservation, KaTeX \\lv Clones, & Paper LRU Cache', () => {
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
  const ctrl = Ink.mount(root, { scene: 'v8-rank-breathe', look: 'plate', pal: 'rose', t: 1.1 });
  const prPeak = ctrl.probe(1.1);
  assert.equal(prPeak.roseBreatheCount, 0, 'W1: zero Rose breathing nodes');
  const mathLayer = root.children[0].children[2].children[1].children[1];
  const fxPeak = mathLayer.children.find((c) => c.classList.contains('ink-math-fx'));
  assert.ok(fxPeak, 'Rose duotone mounts .ink-math-fx clones');
  const eq1LvPeak = fxPeak.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-lvonly'));
  const eq1Rest = fxPeak.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-nonlvonly'));
  assert.ok(eq1LvPeak && eq1Rest, '\\lv splits live vs resting under-pass clones');
  assert.ok(Math.abs(parseFloat(eq1LvPeak.style.opacity) - 1.0) <= 0.02, `Focused under-print holds constant 1.00 at t=1.1, got ${eq1LvPeak.style.opacity}`);
  // Resting clone inside \lv: 0.85 * 0.35 = 0.2975
  assert.ok(Math.abs(parseFloat(eq1Rest.style.opacity) - 0.2975) <= 0.02, `resting non-lv clone attenuates cleanly (0.85 * 0.35 = 0.2975), got ${eq1Rest.style.opacity}`);

  // Check t = 2.2 holds constant 1.00 (no breathing trough)
  const pr22 = ctrl.probe(2.2);
  assert.equal(pr22.roseBreatheCount, 0);
  const fxTrough = mathLayer.children.find((c) => c.classList.contains('ink-math-fx'));
  const eq1LvTrough = fxTrough.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-lvonly'));
  assert.ok(Math.abs(parseFloat(eq1LvTrough.style.opacity) - 1.00) <= 0.02, `Focused under-print stays constant 1.00 at t=2.2 (zero breathing), got ${eq1LvTrough.style.opacity}`);

  // Verify focus NEVER shifts hue (kHue = 0) & deterministic cold seek back
  const prAtZero = ctrl.probe(0);
  const prPeak2 = ctrl.probe(1.1);
  const p1 = prPeak2.items.find((it) => it.str === 'focus-p1');
  const p2 = prPeak2.items.find((it) => it.str === 'focus-p2');
  const eq1 = prPeak2.items.find((it) => it.id === 'eq1');
  const eq2 = prPeak2.items.find((it) => it.id === 'eq2');
  assert.equal(prAtZero.items.find((it) => it.id === 'eq1').rank, 0);
  assert.equal(prAtZero.items.find((it) => it.id === 'eq2').rank, 1);
  assert.deepEqual([eq1.rank, eq2.rank, p1.rank, p2.rank], [0, 1, 2, 3], 'ranks tracked cleanly');
  assert.equal(eq1.color.toLowerCase(), '#6a4ba8', 'eq1 (mathInk) keeps P1 #6A4BA8 with kHue=0');
  assert.equal(eq2.color.toLowerCase(), '#6a4ba8', 'eq2 (mathInk) keeps P1 #6A4BA8 with kHue=0');
  assert.equal(p1.color.toLowerCase(), '#6a4ba8', 'p1 (c1) keeps P1 #6A4BA8');
  assert.equal(p2.color.toLowerCase(), '#ff5fa2', 'p2 (c2) keeps P2 #FF5FA2');

  const prRePeak = ctrl.probe(1.1);
  assert.equal(prRePeak.items.find((it) => it.str === 'focus-p2').color.toLowerCase(), '#ff5fa2');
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
  const hackMatch = new RegExp(`<g[^>]*opacity="0.350"[^>]*>[\\s\\S]*?size-hack resting`).test(fgR);
  assert.ok(hackMatch, 'resting text fades to 0.350 without flipping');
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
  assert.ok(fgN.includes('stroke-width="16.5"') && fgN.includes('stroke-width="13"'), 'Night N1 G2 wire glow scales with stroke width (10 + baseW)');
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
    var targetDim = PAL === 'night' ? 0.42 : (Ink.riso && Ink.riso.ROSE_FOCUS ? Ink.riso.ROSE_FOCUS.dim : 0.35);
    var slowDim = focusActive ? (1 - (1 - targetDim) * smoothstep(0.5, 2.6, t)) : 1.0;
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
      { x: 310, title: 'P1 Old Purple', c: 'c1', eq: 'w_1 = \\\\eta_1 g', num: 1.0 },
      { x: 740, title: 'P2 Hot Pink', c: 'c2', eq: 'w_2 = \\\\eta_2 g', num: 2.0 },
      { x: 1170, title: 'P3 Lilac', c: 'c3', eq: 'w_3 = \\\\eta_3 g', num: 3.0 },
      { x: 1600, title: 'P4 Lavender', c: 'c4', eq: 'w_4 = \\\\eta_4 g', num: 4.0 },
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

            assert.equal(pr.focusBlurs.length, 0, `${job.out}: zero disallowed focusBlurs`);
            if (job.pal === 'rose') {
              assert.equal(pr.roseBreatheCount, 0, `${job.out}: zero Rose breathing`);
            } else {
              assert.equal(pr.nightBreatheCount, 0, `${job.out}: zero Night breathing`);
            }

            const lintRep = await runLint(page, { comp: 'static', enforceGraphicFill: false });
            assert.equal(lintRep.checks.focusNoContainer, 0, `${job.out}: 0 focusNoContainer`);
            assert.equal(lintRep.checks.waxBandHeight, 0, `${job.out}: 0 waxBandHeight`);
            assert.equal(lintRep.checks.nightBandContrast, 0, `${job.out}: 0 nightBandContrast`);
            assert.equal(lintRep.checks.textBackdrop, 0, `${job.out}: 0 textBackdrop`);
            assert.equal(lintRep.checks.greekFallback, 0, `${job.out}: 0 greekFallback`);
            assert.equal(lintRep.checks.noContainerGlow, 0, `${job.out}: 0 noContainerGlow`);
            if (job.pal === 'night' || (job.scene === 'gd' && job.t === 0)) {
              assert.equal(lintRep.checks.focusNoBlur, 0, `${job.out}: 0 focusNoBlur`);
              assert.equal(lintRep.checks.lightFilter, 0, `${job.out}: 0 lightFilter`);
            }
            if (job.pal === 'night') {
              assert.equal(lintRep.checks.rosePensOnly, 0, `${job.out}: 0 rosePensOnly`);
              assert.equal(lintRep.checks.noBreathe, 0, `${job.out}: 0 noBreathe`);
              assert.equal(lintRep.checks.focusBlurOnlyDimmed, 0, `${job.out}: 0 focusBlurOnlyDimmed`);
            } else if (job.scene === 'p1p4') {
              const p1 = pr.items.find((it) => it.str && it.str.includes('P1 Old Purple'));
              const p4 = pr.items.find((it) => it.str && it.str.includes('P4 Lavender'));
              assert.equal(p1 && p1.color.toLowerCase(), '#6a4ba8');
              assert.equal(p4 && p4.color.toLowerCase(), '#d9c2ff');
            }

            if (job.scene === 'gd' && job.t >= 3) {
              const domCheck = await page.eval(`(() => {
                const fxClones = [...document.querySelectorAll('.ink-math-fx .ink-duotone-clone')];
                const lvClones = fxClones.filter((c) => c.classList.contains('ink-lvonly')).map((cl) => ({
                  colors: Array.from(new Set([cl, ...cl.querySelectorAll('*')].map((n) => getComputedStyle(n).color))),
                  lvColors: Array.from(new Set([...cl.querySelectorAll('.ink-math-lv, .ink-math-lv *')].map((n) => getComputedStyle(n).color))),
                }));
                const fgHtml = document.querySelector('.ink-layer-fg .ink-fg').innerHTML;
                return { lvClones, fgHtml, blurPx: Ink.riso.ROSE_FOCUS.blurPx };
              })()`);
              assert.ok(domCheck.lvClones.length >= 1, 'Chrome Rose focus H: lv duotone clone present');
              assert.ok(domCheck.fgHtml.includes('data-focus-scale="1.000"') && domCheck.fgHtml.includes('opacity="0.350"'), 'Chrome Rose focus H: scale 1.000 & 0.350 dim');
              assert.equal(domCheck.blurPx, 1.2);
              assert.ok(pr.blurFilters.length >= 1 && pr.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === domCheck.blurPx), `Chrome Rose focus H: S2 fixed-${domCheck.blurPx} blur on dimmed siblings`);
            }
          } finally {
            await page.close();
          }
        }
      });
    }

    assert.equal(gdSamplesRose.length, 2, 'collected t=0 rest and t=3.3 focus Rose samples');
    const [restRoseS, focusRoseS] = gdSamplesRose;
    const findRestEta = (s) => s.probe.items.find((it) => it.str && it.str.includes('Too small'));
    const findBalLbl = (s) => s.probe.items.find((it) => it.str && it.str.includes('Balanced'));
    assert.equal(findRestEta(restRoseS).color.toLowerCase(), '#d9c2ff');
    assert.equal(findRestEta(focusRoseS).color.toLowerCase(), '#d9c2ff', 'Rose resting c4 keeps own pen P4 across focus');
    assert.equal(findBalLbl(restRoseS).color.toLowerCase(), '#c9a0ff');
    assert.equal(findBalLbl(focusRoseS).color.toLowerCase(), '#c9a0ff', 'Rose focused c3 keeps own pen P3 across focus (kHue=0)');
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
        subCues: [{ at: 0.0, focus: ['editorial', 'equation', 'tbl', 'figures', 'stickers'], twins: ['editorial', 'equation', 'tbl', 'figures', 'stickers'] }]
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
          for (const [label, t] of [['rest', 0], ['mid', 1.1], ['settled', 2.2], ['settled2', 3.3]]) {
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

          assert.equal(checkNoContainerGlow(samples, { palette: palObj }).violations.length, 0, `${pal}: noContainerGlow clean`);
          assert.equal(checkTextBackdrop(samples[2].probe).violations.length, 0, `${pal}: textBackdrop clean`);

          const settledP = samples[2].probe;
          if (!palObj.dark) {
            assert.equal(settledP.roseBreatheCount, 0, 'Rose emits zero breathing nodes');
            assert.equal(settledP.focusBlurs.length, 0, 'Rose S2 blur produces zero focusBlurs violations');
            assert.ok(settledP.blurFilters.length >= 1 && settledP.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === 1.2), 'Rose S2 blur applied only to dimmed siblings at sigma=1.2');
            const rowCells = ['1.00', '0.20', '0.14'].map((s) => settledP.items.find((it) => it.kind === 'cell' && it.str === s));
            assert.ok(rowCells.every((c) => c && c.live > 0.99 && c.underOp === 1.0), 'Rose focused table row cells reach live=1 & underOp=1.00');
            const focusCell = settledP.items.find((it) => it.kind === 'cell' && it.str === '1.10');
            assert.ok(focusCell && focusCell.live > 0.99 && focusCell.color.toLowerCase() === '#c9a0ff', 'Rose single focused table cell keeps c3 P3 #C9A0FF (kHue=0)');
            assert.equal(settledP.paintedItems.filter((p) => p.kind === 'table' || p.kind === 'table-ground' || p.kind === 'row-highlight').length, 0, 'Table rules and row wash keep single print');
            const liveCard = settledP.paintedItems.find((p) => p.kind === 'rect' && p.live > 0.5);
            assert.ok(liveCard && liveCard.duotone && liveCard.underOp === 1.0, 'Rose live card rect holds outline duotone with underOp=1.00');
            const liveStk = settledP.paintedItems.find((p) => p.kind === 'sticker' && p.live > 0.5);
            assert.ok(liveStk && liveStk.duotone && liveStk.color.toLowerCase() === '#6a4ba8' && liveStk.underOp === 1.0, 'Rose live sticker keeps c1 P1 #6A4BA8 with underOp=1.00');
            const mathFocus = domStats.settled.mathDuoOps.filter((x) => x > 0.98);
            const mathFocus2 = domStats.settled2.mathDuoOps.filter((x) => x > 0.98);
            assert.ok(mathFocus.length >= 1 && mathFocus.length === mathFocus2.length, 'KaTeX under-print holds constant 1.00 (no breathing)');
          } else {
            assert.equal(checkRoseHueKept(samples, { palette: palObj }).violations.length, 0, 'night: roseHueKept clean');
            assert.equal(checkRoseNoFlip(samples, { palette: palObj }).violations.length, 0, 'night: roseNoFlip clean');
            assert.equal(checkFocusPaletteOnlyLive(samples, { palette: palObj }).violations.length, 0, 'night: focusPaletteOnlyLive clean');
            const frPeak = checkFocusRules(settledP, { dark: palObj.dark });
            assert.equal(frPeak.pass, true, `night: checkFocusRules pass: ${JSON.stringify(frPeak)}`);
            const rc = checkRestingContrast([samples[2], samples[3]], { palette: palObj });
            assert.equal(rc.pass, true, `night: restingContrast clean: ${JSON.stringify(rc.violations)}`);

            const cardGl = settledP.glowLayers.find((g) => g.kind === 'rect');
            assert.ok(cardGl && cardGl.cls === 'outline' && cardGl.enclosedItems === 1, 'Night live card emits outline glow enclosing only its single label');
            assert.equal(domStats.settled.stickerGlows, 1, 'Night live sticker emits masked silhouette glow');
            assert.equal(domStats.settled.stickerGlowCircles, 0, 'Night sticker glow uses zero circular disc');
            const stkGl = settledP.glowLayers.find((g) => g.kind === 'sticker');
            assert.ok(stkGl && stkGl.shape === 'silhouette', 'Night sticker glowLayer recorded as silhouette');
            assert.equal(settledP.nightShimmerCount, 0, 'Night emits zero shimmer');
            assert.equal(settledP.nightBreatheCount, 0, 'Night emits zero breathing glow');
            assert.ok(domStats.settled.gGlowOps.length > 0 && domStats.settled2.gGlowOps.length === domStats.settled.gGlowOps.length);
            for (let k = 0; k < domStats.settled.gGlowOps.length; k++) {
              assert.ok(Math.abs(domStats.settled2.gGlowOps[k] - domStats.settled.gGlowOps[k]) < 0.005, `Night shape glow layer ${k} holds constant (no breathing)`);
            }
            for (let k = 0; k < domStats.settled.txtGlowOps.length; k++) {
              assert.ok(Math.abs(domStats.settled2.txtGlowOps[k] - domStats.settled.txtGlowOps[k]) < 0.005, `Night text glow layer ${k} holds constant (no breathing)`);
            }
            for (let k = 0; k < domStats.settled.mathGlowOps.length; k++) {
              assert.ok(Math.abs(domStats.settled2.mathGlowOps[k] - domStats.settled.mathGlowOps[k]) < 0.005, `Night math glow layer ${k} holds constant (no breathing)`);
            }
            const midDim = domStats.mid.dimqVal.find(Boolean);
            const endDim = domStats.settled.dimqVal.find(Boolean);
            assert.ok(Number(midDim) > 0.55 && Number(midDim) < 0.85, `Night \\lv dimq smoothersteps at t=1.1 (~0.69), got ${midDim}`);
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
            { at: 0.0, focus: ['a:value', 'eq:theta'], twins: ['a:value', 'eq:theta'] },
            { at: 0.3, focus: ['b:value', 'eq:lr'], twins: ['b:value', 'eq:lr'] },
            { at: 0.6, focus: ['a:value', 'b:value', 'eq:theta', 'eq:lr', 'mover'], twins: ['a:value', 'b:value', 'eq:theta', 'eq:lr', 'mover'] }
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
          S.focus({ dim: S.pal.dark ? 0.42 : 0.35 });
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

          // F2 (Rose): Sibling axes/plotBox solid (1.0) and label/math (~0.35, never 0.09/0.008)
          const sibLbl = seqProbe.items.find((it) => it.kind === 'label' && it.str === 'Sibling Label');
          const sibMath = seqProbe.items.find((it) => it.kind === 'math' && String(it.str || '').includes('y ='));
          const sibAxis = seqProbe.items.find((it) => it.isAxis === true && Math.abs((it.effA ?? 1) - 1.0) < 0.02);
          assert.ok(sibAxis, 'F2: sibling S.axes stays solid ~1.0');
          assert.ok(sibLbl && Math.abs(sibLbl.effA - 0.35) < 0.04, `F2 Rose: sibling label effA ~0.35 (got ${sibLbl?.effA})`);
          assert.ok(sibMath && Math.abs(sibMath.effA - 0.35) < 0.04, `F2 Rose: sibling \\focus math effA ~0.35 (got ${sibMath?.effA})`);

          // F8: 34px Rose c1 (P1 #6A4BA8 / #2B1A4F) keeps own pen & passes restingContrast
          const step34 = seqProbe.items.find((it) => it.kind === 'label' && it.str === 'Step');
          assert.ok(step34 && step34.color.toLowerCase() === '#6a4ba8' && step34.underColor.toLowerCase() === '#2b1a4f', 'F8: 34px c1 label keeps P1 #6A4BA8 / #2B1A4F');
          assert.equal(checkRestingContrast([seqProbe]).pass, true, 'F8: restingContrast passes with 34px Rose c1');

          // F11: Multi-\focus inside single S.math emits smooth .ink-math-lv.ink-lvw-* spans + lvonly under-clone (no rank color flip)
          const mInfo = await randPage.eval(`(() => {
            const clones = Array.from(document.querySelectorAll('.ink-duotone-clone.ink-lvonly'));
            const lvSpans = Array.from(document.querySelectorAll('.ink-math-item.ink-duotone-lv .ink-math-lv'));
            const root = document.querySelector('.ink-math-item.ink-duotone-lv');
            const cs = root ? getComputedStyle(root) : null;
            return {
              cloneClasses: clones.map((c) => c.className),
              lvClasses: lvSpans.map((s) => s.className),
              dpVars: lvSpans.map((s) => getComputedStyle(s).getPropertyValue('--ink-dp').trim()),
              rootDp: cs ? cs.getPropertyValue('--ink-dp').trim() : '',
            };
          })()`);
          assert.ok(mInfo.lvClasses.filter((c) => c.includes('ink-lvw-')).length >= 2, 'F11: KaTeX renders smooth .ink-lvw-* spans for both \\focus terms');
          assert.ok(mInfo.cloneClasses.some((c) => c.includes('ink-lvonly')), 'F11: lvonly under-clone rendered');
          assert.ok(mInfo.dpVars.every((v) => v && v.startsWith('rgba(')), `F11: smooth --ink-dp rgba paints (${JSON.stringify(mInfo.dpVars)})`);

          // F1b: Moving live S.num holds one constant rank across 4 positions (> 60px apart)
          const moverRanks = [];
          const moverXs = [];
          for (const tm of [1.1, 1.6, 2.2, 2.8]) {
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
  assert.equal(pr25.items.find((it) => it.id === 'itemB').color.toLowerCase(), '#ff5fa2');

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
  assert.ok(cloneClsN11.some((c) => c.includes('ink-lvonly')), 'N11: emits ink-lvonly under-clone for all lit symbols');
  assert.ok(cloneClsN11.some((c) => c.includes('ink-nonlvonly')), 'N11: emits ink-nonlvonly under-clone for unlit context symbols');
  const mNodeN11 = mLayerN11.children.find((c) => c.classList.contains('ink-duotone-lv'));
  assert.ok(mNodeN11 && String(mNodeN11.innerHTML).includes('ink-math-lv'), 'N11: renders .ink-math-lv spans');
  const baseCss = dom.document.head.children.map((n) => n.textContent || n.innerHTML || '').join('\n');
  assert.ok(baseCss.includes('.ink-lvonly'), 'N11: stylesheet includes .ink-lvonly rules');
  cN11.destroy();
});

test('8. Sprint 5 W2: Night N1 Quiet Halo Recipes, Own-Hue G4 Core, Zero Shimmer/Breathe, Live-Tracking Glow Opacity', () => {
  const { Ink, dom } = loadV8Env();
  const night = Ink.palette('night');
  const rose = Ink.palette('rose');
  const gr = Ink.riso.GLOW_RECIPES;

  assert.equal(gr.G4.layers.length, 1, 'N1 G4 has exactly 1 halo layer (cream haze retired)');
  assert.deepEqual(
    { w: gr.G4.layers[0].w, blur: gr.G4.layers[0].blur, op: gr.G4.layers[0].op, blend: gr.G4.layers[0].blend },
    { w: 6, blur: 5, op: 0.42, blend: 'screen' },
    'N1 G4 layer matches locked spec'
  );
  assert.equal(gr.G4.layers[0].col('#ABCDEF', night), '#ABCDEF', 'N1 G4 uses own hue (no cream haze)');
  assert.equal(gr.G4.core, 'hue', 'N1 G4 core prints in own hue');
  assert.equal(gr.G4.shimmer, false, 'N1 G4 retires shimmer');

  assert.equal(gr.G2.layers.length, 2, 'N1 G2 has 2 layers');
  assert.deepEqual(
    JSON.parse(JSON.stringify(gr.G2.layers.map((L) => ({ w: L.w, blur: L.blur, op: L.op, blend: L.blend })))),
    [{ w: 10, blur: 8, op: 0.30, blend: 'screen' }, { w: 3, blur: 2, op: 0.5, blend: 'screen' }],
    'N1 G2 layers match locked spec'
  );
  assert.equal(gr.G2.core, 'lit');

  assert.equal(gr.G3.layers.length, 2, 'N1 G3 has 2 layers');
  assert.deepEqual(
    JSON.parse(JSON.stringify(gr.G3.layers.map((L) => ({ w: L.w, blur: L.blur || 0, op: L.op, blend: L.blend })))),
    [{ w: 6, blur: 5, op: 0.36, blend: 'screen' }, { w: 2, blur: 0, op: 0.5, blend: 'screen' }],
    'N1 G3 layers match locked spec'
  );
  assert.equal(gr.G3.core, 'lit');
  assert.equal(gr.G3.wireCore, true);
  assert.deepEqual(
    { ...Ink.riso.GLOW_REACH_OF.dark },
    { disc: 10, text: 6, container: 6, wire: 10, body: 6, outline: 6 },
    'N1 GLOW_REACH_OF.dark matches locked spec'
  );
  assert.equal(Ink.riso.shimmerSvg(100, 300, 400, night.c3, night), '', 'shimmerSvg suppressed on dark palettes');
  assert.ok(Ink.riso.shimmerSvg(100, 300, 400, rose.c3, rose).includes('data-riso="shimmer"'), 'shimmerSvg unaffected on light palettes if invoked');

  Ink.scene({
    id: 'w2-n1-live-track',
    dur: 4.0,
    draw(S, t) {
      const lv = t < 0.8 ? (t / 0.8) : (t <= 2.6 ? 1 : (t < 3.4 ? Math.max(0, 1 - (t - 2.6) / 0.8) : 0));
      S.label(480, 220, 'Own Hue Label', { id: 'n1-lbl', size: 64, c: 'c1', live: lv });
      S.num(960, 220, 42.5, { dec: 1, id: 'n1-num', size: 120, c: 'c2', live: lv });
      S.math(960, 420, '\\lv{E} = mc^2', { id: 'n1-math', size: 70, c: 'c4', live: lv });
      S.path([[280, 620], [520, 560], [760, 620]], { c: 'c3', w: 5, live: lv });
      S.bar(1020, 590, 360, 40, 0.65, { c: 'c1', ticks: false, live: lv });
      S.cell([[1480, 570], [1560, 570], [1560, 650], [1480, 650]], { c: 'c2', live: lv });
    },
  });

  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: 'w2-n1-live-track', look: 'plate', pal: 'night', t: 1.1 });
  const fgEl = root.children[0].children[2].children[1].children[0]._fgGroup;
  const fg11 = fgEl.innerHTML;
  const pr11 = ctrl.probe(1.1);
  const pr22 = ctrl.probe(2.2);
  const prRamp = ctrl.probe(0.4);
  const prWear = ctrl.probe(3.0);
  const prOff = ctrl.probe(3.8);

  assert.equal(pr11.nightShimmerCount, 0, 'Night scene emits 0 shimmer elements');
  assert.equal(pr11.nightBreatheCount, 0, 'Night scene emits 0 breathing glow elements');
  assert.ok(!fg11.includes('data-riso="shimmer"'), 'FG SVG contains zero data-riso="shimmer"');
  assert.ok(!fg11.includes('data-ink-breathe="1"'), 'FG SVG contains zero data-ink-breathe="1"');
  assert.ok(fg11.includes('stroke-width="4.80"') && !fg11.includes('stroke-width="12.80"'), 'G4 text uses single 6px*0.8=4.80px halo with no cream haze');

  const lblItem = pr11.items.find((it) => it.id === 'n1-lbl');
  const numItem = pr11.items.find((it) => it.id === 'n1-num');
  const mathItem = pr11.items.find((it) => it.id === 'n1-math');
  assert.equal(lblItem.color.toLowerCase(), night.c1.toLowerCase(), 'Night focused S.label core keeps own hue (not litInk)');
  assert.equal(numItem.color.toLowerCase(), night.c2.toLowerCase(), 'Night focused S.num core keeps own hue (not litInk)');
  assert.equal(mathItem.color.toLowerCase(), night.c4.toLowerCase(), 'Night focused S.math core keeps own hue (not litInk)');
  assert.notEqual(lblItem.color.toLowerCase(), Ink.riso.litInk(night, night.c1).toLowerCase(), 'N1 label color !== litInk');

  assert.ok(pr11.nightGlowOps.length >= 6, 'Night scene records emitted glow ops across text/num/math/motion/data');
  assert.deepEqual(pr11.nightGlowOps, pr22.nightGlowOps, 'Night glow opacities hold constant when live === 1 (t=1.1 vs t=2.2)');
  assert.ok(prRamp.nightGlowOps.length === pr11.nightGlowOps.length && prRamp.nightGlowOps[0] > 0 && prRamp.nightGlowOps[0] < pr11.nightGlowOps[0], 'Night glow ramps in monotonically with live');
  assert.ok(prWear.nightGlowOps.length === pr11.nightGlowOps.length && prWear.nightGlowOps[0] > 0 && prWear.nightGlowOps[0] < pr11.nightGlowOps[0], 'Night glow wears off smoothly with live');
  assert.equal(prOff.nightGlowOps.length, 0, 'Night glow clears cleanly when live returns to 0');
  ctrl.destroy();
});

test('9. Sprint 5 W2: Rose S.crayon Sharp Polygon Fix & Complete X/Strike Purge Across Engine, Cue, Forms, Tiles', () => {
  const { Ink, dom, ctx } = loadV8Env();
  vm.runInContext(read('engine/story.js'), ctx, { filename: 'engine/story.js' });
  vm.runInContext(read('kit.index.js'), ctx, { filename: 'kit.index.js' });
  vm.runInContext(read('forms/table.js'), ctx, { filename: 'forms/table.js' });
  vm.runInContext(read('engine/tiles.js'), ctx, { filename: 'engine/tiles.js' });
  vm.runInContext(read('engine/tiles-core.js'), ctx, { filename: 'engine/tiles-core.js' });

  // 9a. 4-point S.crayon Rose duotone uses sharp polygon (zero curve commands, exact bbox)
  Ink.scene({
    id: 'w2-rose-crayon-poly',
    dur: 1,
    draw(S) {
      assert.equal(S.strike, undefined, 'S.strike removed from stage S');
      S.crayon([[240, 220], [640, 220], [640, 420], [240, 420]], { id: 'cr-box', c: 'c1', live: 0 });
    },
  });
  const rCr = dom.makeEl('div');
  const cCr = Ink.mount(rCr, { scene: 'w2-rose-crayon-poly', look: 'plate', pal: 'rose', t: 0.5 });
  const fgCr = rCr.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const duoM = /data-riso-item="crayon"[\s\S]*?<g data-riso="duotone"[^>]*><path d="([^"]+)"/.exec(fgCr);
  assert.ok(duoM, 'Rose S.crayon emits duotone under-outline path');
  assert.ok(!/[CQSTA]/i.test(duoM[1]), `S.crayon Rose duotone path uses sharp polygon (no curves): ${duoM[1]}`);
  const coords = [...duoM[1].matchAll(/(-?[\d.]+)[,\s]+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(coords.length >= 4, 'Polygon path has >= 4 corners');
  const minX = Math.min(...coords.map((p) => p[0])), maxX = Math.max(...coords.map((p) => p[0]));
  const minY = Math.min(...coords.map((p) => p[1])), maxY = Math.max(...coords.map((p) => p[1]));
  assert.ok(Math.abs(minX - 240) <= 6 && Math.abs(maxX - 640) <= 6 && Math.abs(minY - 220) <= 6 && Math.abs(maxY - 420) <= 6, 'Polygon under-outline bbox matches S.crayon corners (not oval ring)');
  cCr.destroy();

  // 9b. Ink.cue cross verb & drawStrike purged
  assert.equal(Ink.cue.drawStrike, undefined, 'Ink.cue.drawStrike removed');
  for (const kind of ['strike', 'x', 'hatch']) {
    assert.throws(() => Ink.cue.compile([['cross', 'targetA', kind]], { anchors: { targetA: { x: 100, y: 100, w: 120, h: 40 } } }), /unknown verb/i, `Ink.cue rejects purged cross(${kind})`);
  }

  // 9c. forms/table.js bool: false uses mute hollow pip (zero crossing lines)
  Ink.scene({
    id: 'w2-forms-table-bool',
    dur: 1,
    draw(S) {
      const tblForm = Ink.form('table');
      const data = { cols: [{ name: 'Model', type: 'category' }, { name: 'Pass', type: 'bool' }], rows: [['Ours', true], ['Old', false]] };
      const computed = tblForm.compute(data, {});
      tblForm.draw(S, { x: 260, y: 200, w: 800, h: 500 }, { ctx: { minFont: 34, look: 'plate' } }, { computed, data, reveal: 1, focus: -1, p: 1, variant: 'lookup' });
    },
  });
  const rTf = dom.makeEl('div');
  const cTf = Ink.mount(rTf, { scene: 'w2-forms-table-bool', look: 'plate', pal: 'rose', t: 1 });
  const prTf = cTf.probe(1);
  assert.equal(prTf.hasStrikeOrCross, false, 'forms/table bool false hasStrikeOrCross === false');
  assert.equal(prTf.strikes.length, 0);
  const boolPip = prTf.paintedItems.find((p) => p.kind === 'pip' && p.c === 'mute');
  assert.ok(boolPip, 'forms/table bool false emits mute hollow pip');
  cTf.destroy();

  // 9d. tiles-core.js table, tally, doc cut states emit zero strikes and use step-back + R3 brackets
  Ink.scene({
    id: 'w2-tiles-purge',
    dur: 1,
    draw(S) {
      const tCtx = { main: 'c1', minFont: 34, val: (_id, x, y, o) => S.label(x, y, '4', o) };
      S.g({ x: 380, y: 360 }, () => {
        Ink.tile('table').draw(S, { cols: ['A', 'B'], rows: [['x', '1'], ['y', '2'], ['old', '9']], cut: [2] }, 280, 1, tCtx);
      });
      S.g({ x: 960, y: 360 }, () => {
        Ink.tile('tally').draw(S, { n: 6, lit: 2, cut: 2 }, 280, 1, tCtx);
      });
      S.g({ x: 1480, y: 360 }, () => {
        Ink.tile('doc').draw(S, { lines: 5, cut: [3] }, 280, 1, tCtx);
      });
    },
  });
  const rTc = dom.makeEl('div');
  const cTc = Ink.mount(rTc, { scene: 'w2-tiles-purge', look: 'plate', pal: 'rose', t: 1 });
  const prTc = cTc.probe(1);
  assert.equal(prTc.hasStrikeOrCross, false, 'tiles-core table/tally/doc cut emit zero strikes or X');
  assert.equal(prTc.strikes.length, 0);
  assert.ok(prTc.rejectBrackets.length >= 1, 'tiles-core table cut row emits R3 margin bracket');
  cTc.destroy();
});

test('10. Sprint 5 W2: R3 Margin Bracket Across Item Types, Partial Progress, Note Fallbacks & Video-Stage Rejected State', () => {
  const { Ink, dom, ctx } = loadV8Env();
  vm.runInContext(read('engine/video-stage.js'), ctx, { filename: 'engine/video-stage.js' });

  Ink.scene({
    id: 'w2-r3-items',
    dur: 2,
    draw(S, t) {
      const p = t < 1 ? 0.45 : 1;
      S.label(520, 180, 'Old guess', { id: 'rej-lbl', size: 48, c: 'c1', live: 1, rejected: p, rejectNote: 'wrong sign' });
      S.math(520, 340, 'E = m c^3', { id: 'rej-math', size: 64, c: 'c3', live: 1, rejected: p, rejectNote: 'cube' });
      S.g({ id: 'rej-bar-grp', rejected: p, rejectNote: 'stale' }, () => {
        S.bar(460, 480, 280, 44, 0.72, { c: 'c4', ticks: false, live: 1 });
        S.label(770, 502, '72%', { id: 'rej-bar-val', size: 40, anchor: 'start', live: 1 });
      });
      S.dot(520, 670, 14, { id: 'rej-dot', c: 'c1', live: 1, rejected: p });
      S.crayon([[460, 770], [720, 770], [720, 870], [460, 870]], { id: 'rej-cr', c: 'c4', live: 1, rejected: p });
    },
  });
  const r10 = dom.makeEl('div');
  const c10 = Ink.mount(r10, { scene: 'w2-r3-items', look: 'plate', pal: 'rose', t: 1.5 });
  const prFull = c10.probe(1.5);
  assert.equal(prFull.hasStrikeOrCross, false);
  assert.equal(prFull.strikes.length, 0);
  assert.equal(prFull.rejectBrackets.length, 5, 'R3 emits 5 margin brackets across label, math, bar+label group, dot, crayon');

  const lblRej = prFull.items.find((it) => it.id === 'rej-lbl');
  const barValRej = prFull.items.find((it) => it.id === 'rej-bar-val');
  const mathRej = prFull.items.find((it) => it.id === 'rej-math');
  const dotRej = prFull.paintedItems.find((p) => p.id === 'rej-dot');
  const crRej = prFull.paintedItems.find((p) => p.id === 'rej-cr');
  for (const [name, it] of [['label', lblRej], ['group-child label', barValRej], ['math', mathRej], ['dot', dotRej], ['crayon', crRej]]) {
    assert.ok(it && it.rejected === true, `${name} marked rejected`);
    assert.equal(it.live, 0, `${name} forces live === 0`);
    assert.ok(Math.abs(it.effA - 0.5) <= 0.02, `${name} steps back to 0.5 alpha, got ${it.effA}`);
  }
  assert.equal(lblRej.c, 'c1', 'Rejected label keeps c1 token');
  assert.equal((lblRej.rawColor || lblRej.color).toLowerCase(), Ink.palette('rose').c1.toLowerCase(), 'Rejected label preserves own P1 c1 #6A4BA8');
  assert.equal(lblRej.color.toLowerCase(), '#6a4ba8', 'Rejected label keeps P1 top #6A4BA8');
  assert.equal(lblRej.underColor.toLowerCase(), '#2b1a4f', 'Rejected label keeps P1 under #2B1A4F');

  const brDot = prFull.rejectedItems.find((r) => r.id === 'rej-dot');
  assert.ok(brDot && Math.abs(brDot.bracketBox.x - (brDot.itemBox.x - 34)) < 1, 'Bracket spine sits 34px left of itemBox');
  assert.ok(Math.abs(brDot.bracketBox.y - (brDot.itemBox.y - 8)) < 1 && Math.abs(brDot.bracketBox.w - 16) < 1, 'Bracket padY=8 & hook=16');
  assert.ok(Math.abs(brDot.bracketBox.h - (brDot.itemBox.h + 16)) < 1, 'Bracket spans itemBox.h + 16');

  // Verify partial draw-on progress (t=0.5 -> p=0.45 vs t=1.5 -> p=1)
  const fgFull = r10.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  c10.seek(0.5);
  const prPart = c10.probe(0.5);
  const fgPart = r10.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const brDotPart = prPart.rejectedItems.find((r) => r.id === 'rej-dot');
  assert.ok(brDotPart && brDotPart.p === 0.45, 'Partial reject p recorded as 0.45');
  const partDotPaths = /data-reject-id="rej-dot"[^>]*>([\s\S]*?)<\/g>/.exec(fgPart);
  const fullDotPaths = /data-reject-id="rej-dot"[^>]*>([\s\S]*?)<\/g>/.exec(fgFull);
  assert.ok(partDotPaths && fullDotPaths && partDotPaths[1] !== fullDotPaths[1], 'Partial p=0.45 bracket stroke differs from p=1');
  c10.destroy();

  // 10b. rejectNote auto-placement fallback: left -> below -> right
  Ink.scene({
    id: 'w2-r3-fallbacks',
    dur: 1,
    draw(S) {
      S.dot(950, 240, 24, { id: 'fb-left', c: 'c1', rejected: 1, rejectNote: 'left ok' });
      S.dot(140, 420, 24, { id: 'fb-below', c: 'c1', rejected: 1, rejectNote: 'too wide left' });
      // Block below so left is OOB and below collides -> falls back to right
      S.rect(90, 720, 320, 120, { c: 'ink', fc: 'paper2', fill: 'solid', w: 2 });
      S.dot(140, 660, 24, { id: 'fb-right', c: 'c1', rejected: 1, rejectNote: 'go right' });
    },
  });
  const rFb = dom.makeEl('div');
  const cFb = Ink.mount(rFb, { scene: 'w2-r3-fallbacks', look: 'plate', pal: 'rose', t: 0.5 });
  const prFb = cFb.probe(0.5);
  assert.deepEqual(
    JSON.parse(JSON.stringify(prFb.rejectedItems.map((r) => [r.id, r.placement]))),
    [['fb-left', 'left'], ['fb-below', 'below'], ['fb-right', 'right']],
    'rejectNote falls back cleanly: left -> below -> right'
  );
  for (const r of prFb.rejectedItems) {
    assert.ok(r.noteBox && r.noteBox.x >= 68 && r.noteBox.y >= 68 && (r.noteBox.x + r.noteBox.w) <= 1852 && (r.noteBox.y + r.noteBox.h) <= 1012, `${r.id} noteBox stays in SAFE`);
  }
  cFb.destroy();

  // 10c. Ink.video.register semantic rejected state
  const ep = {
    id: 'w2-vs-reject',
    scenes: [{
      id: 's01',
      beats: [{
        id: 'b0',
        narration: 'Reject both stale equation and stale card.',
        subCues: [
          { at: 'start', reveal: ['badEq', 'badBox', 'badCentered', 'goodEq'], rejected: [{ id: 'badEq', note: 'unit mismatch' }, 'badBox', { id: 'badCentered', note: 'off' }], rejectNote: 'off by 10x', focus: 'goodEq' },
        ],
        holds: { leadSec: 0.2, postSec: 1.4 },
      }],
    }],
  };
  const assets = {
    parts: {
      badEq: {
        box: { x: 420, y: 240, w: 300, h: 120 },
        math: { tex: 'E = m c^3', size: 60 },
      },
      badBox: {
        box: { x: 420, y: 460, w: 280, h: 120 },
        draw(S, pState) {
          S.rect(420, 460, 280, 120, { c: 'c4', fc: 'paper', fill: 'solid', w: 3, a: pState.effA, live: pState.live });
          S.label(560, 520, 'v = 10x', { id: 'vs-box-lbl', size: 42, c: 'c4', a: pState.effA, live: pState.live });
        },
      },
      badCentered: {
        box: { x: 260, y: 660, w: 900, h: 110 },
        draw(S, pState) {
          S.label(710, 715, 'Short centered label', { id: 'vs-centered-lbl', size: 44, c: 'c1', a: pState.effA, live: pState.live });
        },
      },
      goodEq: {
        box: { x: 1080, y: 340, w: 340, h: 120 },
        math: { tex: '\\lv{E = m c^2}', size: 68 },
      },
    },
  };
  Ink.video.register(ep, assets, null);
  const rVs = dom.makeEl('div');
  const cVs = Ink.mount(rVs, { scene: 'w2-vs-reject', look: 'plate', pal: 'rose', t: 1.0 });
  const prVs = cVs.probe(1.0);
  assert.equal(prVs.hasStrikeOrCross, false, 'video-stage rejected state emits zero strikes');
  assert.equal(prVs.rejectBrackets.length, 3, 'video-stage emits 3 R3 brackets');
  assert.ok(prVs.rejectBrackets.some((b) => b.id === 'badEq' && b.note === 'unit mismatch'), 'video-stage preserves per-part rejectNote');
  assert.ok(prVs.rejectBrackets.some((b) => b.id === 'badBox' && b.note === 'off by 10x'), 'video-stage preserves beat-level rejectNote');
  const brCentered = prVs.rejectedItems.find((b) => b.id === 'badCentered');
  assert.ok(brCentered && brCentered.itemBox.x > 400, `centered label itemBox uses actual text width (x=${brCentered?.itemBox?.x}, not container 260)`);
  assert.ok(brCentered && Math.abs(brCentered.bracketBox.x - (brCentered.itemBox.x - 34)) < 1, 'R3 bracket sits 34px left of rendered centered text actual left edge');
  const vsBoxLbl = prVs.items.find((it) => it.id === 'vs-box-lbl');
  assert.ok(vsBoxLbl && vsBoxLbl.rejected === true && vsBoxLbl.live === 0 && Math.abs(vsBoxLbl.effA - 0.5) <= 0.02, 'video-stage rejected child label steps back to 0.5 and forces live=0');
  cVs.destroy();
});

test('11. Sprint 5 W2: Headless Chrome Proof Renders (N1 Night, Rose S.crayon Poly, R3 Rose, R3 Night) + Lint Gates', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const PROOF_DIR = '/tmp/inkpress-sprint5-w2-impl';
  fs.mkdirSync(PROOF_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-w2-chrome-'));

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
      cueJs: pathToFileURL(path.join(ROOT, 'engine/cue.js')).toString(),
      partsJs: pathToFileURL(path.join(ROOT, 'engine/parts.js')).toString(),
      videoStageJs: pathToFileURL(path.join(ROOT, 'engine/video-stage.js')).toString(),
    };

    const htmlPath = path.join(tmpDir, 'w2-proof.html');
    fs.writeFileSync(htmlPath, `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Sprint 5 Workshop 2 Proof Renders</title>
<link rel="stylesheet" href="${engineUrls.fontsCss}">
<link rel="stylesheet" href="${engineUrls.katexCss}">
<link rel="stylesheet" href="${engineUrls.typeCss}">
<style>html, body { margin: 0; padding: 0; }</style>
<script src="${engineUrls.katexJs}"></script>
<script src="${engineUrls.tokensJs}"></script>
<script src="${engineUrls.risoJs}"></script>
<script src="${engineUrls.inkJs}"></script>
<script src="${engineUrls.looksJs}"></script>
<script src="${engineUrls.cueJs}"></script>
<script src="${engineUrls.partsJs}"></script>
<script src="${engineUrls.videoStageJs}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var P = new URLSearchParams(location.search);
  var PAL = P.get('pal') || 'rose';
  var SCENE = P.get('scene') || 'n1-night';

  function drawN1Night(S) {
    S.text(960, 115, 'Night Focus N1: Quiet Halo', { size: 52, c: 'ink', isTitle: true });
    S.plotBox(140, 175, 1640, 760);
    S.num(360, 275, 2.48, { dec: 2, size: 120, c: 'c3', live: 1 });
    S.label(360, 470, 'Own hue label', { id: 'n1-lbl', size: 46, c: 'c1', live: 1 });
    S.math(430, 660, '\\\\lv{E} = m c^2', { id: 'n1-eq', size: 68, c: 'c4', live: 1 });
    var Ax = S.axes({ x: 960, y: 235, w: 680, h: 360, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4] });
    Ax.curve(function (x) { return 0.45 * Math.pow(x - 2, 2) + 0.5; }, { c: 'c3', w: 6, live: 1 }, [0.2, 3.8]);
    Ax.dot(2, 0.5, { c: 'c2', r: 12, live: 1 });
    S.arrow(980, 745, 1340, 745, { c: 'c2', w: 6, live: 1 });
    S.bar(980, 825, 620, 44, 0.72, { c: 'c1', ticks: false, live: 1 });
  }

  function drawRoseCrayonPoly(S) {
    S.text(960, 130, 'Rose S.crayon Sharp Polygon Fix', { size: 52, c: 'ink', isTitle: true });
    S.crayon([[280, 240], [740, 240], [740, 560], [280, 560]], { id: 'cr-rect', c: 'c1', live: 0 });
    S.label(510, 650, '4-pt Rect (280,240..740,560)', { size: 40, c: 'ink' });
    S.crayon([[980, 270], [1540, 240], [1600, 570], [940, 540]], { id: 'cr-quad', c: 'c3', live: 0 });
    S.label(1270, 650, '4-pt Trapezoid (Zero Oval)', { size: 40, c: 'ink' });
  }

  function drawR3Rose(S) {
    S.text(960, 115, 'R3 Margin Bracket on Rose', { size: 52, c: 'ink', isTitle: true });
    S.plotBox(140, 175, 1640, 770);
    S.label(760, 265, 'Linear guess y = 2x', { id: 'r3-lbl', size: 48, c: 'c1', live: 0, rejected: 1, rejectNote: 'wrong slope' });
    S.math(760, 430, 'E = m c^3', { id: 'r3-math', size: 68, c: 'c3', live: 0, rejected: 1, rejectNote: 'cube' });
    S.g({ id: 'r3-bar-grp', rejected: 1, rejectNote: 'stale' }, function () {
      S.bar(580, 575, 320, 44, 0.68, { c: 'c4', ticks: false });
      S.label(935, 597, '68%', { size: 42, anchor: 'start', c: 'c4' });
    });
    // Near left safe margin so note automatically falls back to below
    S.dot(145, 760, 18, { id: 'r3-dot', c: 'c1', rejected: 1, rejectNote: 'outlier' });
    S.label(1380, 430, 'Accepted: E = m c^2', { size: 46, c: 'c3', live: 1 });
  }

  if (SCENE === 'r3-night') {
    var ep = {
      id: 'w2-proof-r3-night',
      scenes: [{
        id: 's01',
        beats: [{
          id: 'b0',
          narration: 'Drop false cubic model and highlight quadratic law.',
          subCues: [
            { at: 'start', reveal: ['badPart', 'goodPart'], rejected: [{ id: 'badPart', note: 'stale' }], focus: 'goodPart' },
          ],
          holds: { leadSec: 0.2, postSec: 1.6 },
        }],
      }],
    };
    var assets = {
      parts: {
        badPart: {
          box: { x: 460, y: 310, w: 360, h: 110 },
          draw: function (S, pState) {
            S.label(640, 365, 'Cubic y = x^3', { id: 'vs-bad-lbl', size: 48, c: 'c1', a: pState.effA, live: pState.live });
          },
        },
        goodPart: {
          box: { x: 1060, y: 260, w: 460, h: 240 },
          draw: function (S, pState) {
            S.num(1290, 290, 2.0, { dec: 1, size: 120, c: 'c3', a: pState.effA, live: pState.live });
            S.label(1290, 470, 'Quadratic fit', { size: 46, c: 'c3', a: pState.effA, live: pState.live });
          },
        },
      },
    };
    Ink.video.register(ep, assets, null);
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: 'w2-proof-r3-night', look: 'plate', pal: PAL, t: 1.0, ui: false, clipToPlate: true,
    });
  } else {
    Ink.scene({
      id: 'w2-proof-scene',
      dur: 4,
      draw: function (S) {
        if (SCENE === 'n1-night') drawN1Night(S);
        else if (SCENE === 'rose-crayon') drawRoseCrayonPoly(S);
        else drawR3Rose(S);
      },
    });
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: 'w2-proof-scene', look: 'plate', pal: PAL, t: 1.1, ui: false, clipToPlate: true,
    });
  }
})();
</script>
</body>
</html>
`, 'utf8');

    const jobs = [
      { pal: 'night', scene: 'n1-night', t: 1.1, out: 'n1-night-check.png' },
      { pal: 'rose', scene: 'rose-crayon', t: 0.5, out: 'rose-crayon-poly-check.png' },
      { pal: 'rose', scene: 'r3-rose', t: 0.8, out: 'r3-rose-check.png' },
      { pal: 'night', scene: 'r3-night', t: 1.0, out: 'r3-night-check.png' },
    ];

    await withBrowser(async (browser) => {
      for (const job of jobs) {
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('pal', job.pal);
        u.searchParams.set('scene', job.scene);
        const page = await browser.page(u.toString());
        try {
          await page.seek(job.t);
          const buf = await page.png();
          assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${job.out}: valid PNG`);
          assert.equal(buf.readUInt32BE(16), 1920, `${job.out}: width 1920`);
          assert.equal(buf.readUInt32BE(20), 1080, `${job.out}: height 1080`);
          fs.writeFileSync(path.join(PROOF_DIR, job.out), buf);
          assert.deepEqual(page.errors, [], `${job.out}: zero page/console errors`);

          const pr = await page.probe(job.t);
          assert.equal(pr.hasStrikeOrCross, false, `${job.out}: hasStrikeOrCross === false`);
          assert.equal(pr.strikes.length, 0, `${job.out}: zero strikes`);
          assert.equal(pr.focusBlurs.length, 0, `${job.out}: zero focusBlurs`);
          assert.equal(pr.roseBreatheCount, 0, `${job.out}: zero Rose breathing`);
          assert.equal(pr.nightBreatheCount, 0, `${job.out}: zero Night breathing`);

          const lintRep = await runLint(page, { comp: 'static', enforceGraphicFill: false });
          assert.equal(lintRep.checks.focusNoContainer, 0, `${job.out}: 0 focusNoContainer`);
          assert.equal(lintRep.checks.waxBandHeight, 0, `${job.out}: 0 waxBandHeight`);
          assert.equal(lintRep.checks.textBackdrop, 0, `${job.out}: 0 textBackdrop`);
          assert.equal(lintRep.checks.greekFallback, 0, `${job.out}: 0 greekFallback`);
          assert.equal(lintRep.checks.noContainerGlow, 0, `${job.out}: 0 noContainerGlow`);
          assert.equal(lintRep.checks.textOverlap, 0, `${job.out}: 0 textOverlap (${JSON.stringify(pr.textOverlap)})`);
          if (job.pal === 'night' || job.scene !== 'r3-rose') {
            assert.equal(lintRep.checks.focusNoBlur, 0, `${job.out}: 0 focusNoBlur`);
            assert.equal(lintRep.checks.lightFilter, 0, `${job.out}: 0 lightFilter`);
          } else {
            assert.ok(pr.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === 1.2), 'Chrome r3-rose: S2 blur only on dimmed siblings');
          }
          if (job.pal === 'night') {
            assert.equal(lintRep.checks.rosePensOnly, 0, `${job.out}: 0 rosePensOnly`);
            assert.equal(lintRep.checks.noBreathe, 0, `${job.out}: 0 noBreathe`);
            assert.equal(lintRep.checks.focusBlurOnlyDimmed, 0, `${job.out}: 0 focusBlurOnlyDimmed`);
          }

          if (job.scene === 'n1-night') {
            assert.equal(pr.nightShimmerCount, 0, 'Chrome N1: 0 shimmer');
            assert.equal(pr.nightBreatheCount, 0, 'Chrome N1: 0 breathing glow');
            const prHold2 = await page.probe(2.2);
            assert.deepEqual(pr.nightGlowOps, prHold2.nightGlowOps, 'Chrome N1: constant Night glow ops between t=1.1 and t=2.2');
            const nightPal = JSON.parse(read('engine/tokens.json')).palettes.night;
            const n1Lbl = pr.items.find((it) => it.id === 'n1-lbl');
            assert.equal(n1Lbl.color.toLowerCase(), nightPal.c1.toLowerCase(), 'Chrome N1: label prints in own hue');
          } else if (job.scene === 'rose-crayon') {
            const polyDom = await page.eval(`(() => {
              const st = document.querySelector('#stage-root > div');
              const sr = st ? st.getBoundingClientRect() : { left: 0, top: 0, width: 1920, height: 1080 };
              const sx = 1920 / (sr.width || 1920), sy = 1080 / (sr.height || 1080);
              const items = [...document.querySelectorAll('[data-riso-item="crayon"]')];
              return items.map((g) => {
                const dg = g.querySelector('[data-riso="duotone"]');
                const p = dg ? dg.querySelector('path') : null;
                const r = p ? p.getBoundingClientRect() : null;
                const tm = dg ? /translate\\((-?[\\d.]+)\\s+(-?[\\d.]+)\\)/.exec(dg.getAttribute('transform') || '') : null;
                return {
                  d: p ? p.getAttribute('d') : null,
                  dx: tm ? Number(tm[1]) : 0,
                  dy: tm ? Number(tm[2]) : 0,
                  rect: r ? { x: (r.left - sr.left) * sx, y: (r.top - sr.top) * sy, w: r.width * sx, h: r.height * sy } : null,
                };
              });
            })()`);
            assert.equal(polyDom.length, 2, 'Chrome Rose crayon: 2 duotone crayon paths rendered');
            for (const cItem of polyDom) {
              assert.ok(cItem.d && !/[CQSTA]/i.test(cItem.d), `Chrome Rose crayon: sharp polygon d="${cItem.d}"`);
            }
            const rc = polyDom[0].rect;
            const ax = rc ? rc.x - polyDom[0].dx : NaN;
            const ay = rc ? rc.y - polyDom[0].dy : NaN;
            assert.ok(
              rc && Math.abs(ax - 280) <= 10 && Math.abs(ay - 240) <= 10 && Math.abs(rc.w - 460) <= 14 && Math.abs(rc.h - 320) <= 14,
              `Chrome Rose crayon bbox (minus duotone offset) matches [280,240,460,320] within +-14px, got x=${ax}, y=${ay}, w=${rc && rc.w}, h=${rc && rc.h}`
            );
          } else if (job.scene === 'r3-rose') {
            assert.equal(pr.rejectBrackets.length, 4, 'Chrome R3 Rose: 4 brackets in DOM');
            const dotBr = pr.rejectBrackets.find((b) => b.id === 'r3-dot');
            assert.ok(dotBr && dotBr.placement === 'below', `Chrome R3 Rose: left-edge dot falls back to below, got ${dotBr && dotBr.placement}`);
            for (const b of pr.rejectBrackets) {
              assert.ok(b.box && b.box.x >= 50 && b.box.y >= 50 && (b.box.x + b.box.w) <= 1860 && (b.box.y + b.box.h) <= 1020, 'Chrome R3 Rose bracket inside stage');
              assert.ok(b.noteBox && b.noteBox.x >= 68 && b.noteBox.y >= 68 && (b.noteBox.x + b.noteBox.w) <= 1852 && (b.noteBox.y + b.noteBox.h) <= 1012, 'Chrome R3 Rose noteBox inside SAFE');
            }
          } else if (job.scene === 'r3-night') {
            assert.equal(pr.nightShimmerCount, 0, 'Chrome R3 Night: 0 shimmer');
            assert.equal(pr.nightBreatheCount, 0, 'Chrome R3 Night: 0 breathe');
            assert.ok(pr.rejectBrackets.length >= 1, 'Chrome R3 Night: video-stage bracket emitted');
            const vsLbl = pr.items.find((it) => it.id === 'vs-bad-lbl');
            assert.ok(vsLbl && vsLbl.rejected === true && vsLbl.live === 0 && Math.abs(vsLbl.effA - 0.5) <= 0.02, 'Chrome R3 Night: rejected part stepped back to 0.5');
            const brNight = pr.rejectedItems.find((b) => b.id === 'badPart');
            assert.ok(brNight && brNight.itemBox && brNight.itemBox.x < 440, `Chrome R3 Night: centered label uses wider rendered text bbox (x=${brNight?.itemBox?.x} < container 460)`);
            assert.ok(brNight && Math.abs(brNight.bracketBox.x - (brNight.itemBox.x - 34)) < 1, 'Chrome R3 Night: R3 bracket sits cleanly 34px left of rendered Cubic y = x^3 text');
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

test('12. Sprint 5 W1 Unit Contracts (§§1, 2, 4, 6 & POINT_PAUSE_SEC=1.3): Cut Clock/Attention Hold, Release Drop, Smootherstep Envelope, 1-at-a-Time Split', () => {
  const { Ink, ctx } = loadV8Env();
  for (const rel of ['engine/micro.js', 'engine/fx.js', 'engine/video-stage.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }

  // Phase-0 lock: POINT_PAUSE_SEC = 1.3
  assert.equal(Ink.video.POINT_PAUSE_SEC, 1.3, 'POINT_PAUSE_SEC === 1.3');
  assert.equal(Ink.video.pointPauseSec, 1.3);
  assert.equal(Ink.video.DEFAULTS.pointPauseSec, 1.3);
  const pauseSegs = Ink.video.parsePauseSegments('First step [pause point] second step.');
  assert.equal(pauseSegs.find((s) => s.kind === 'pause').sec, 1.3, '[pause point] resolves to 1.3s');

  // §§1, 2, 4, 6 end-to-end episode compilation + evaluation (both Rose & Night)
  const ep = {
    id: 'w1-contracts-unit',
    scenes: [
      {
        id: 's01',
        initialParts: ['k1', 'k2', 'k3'],
        beats: [
          {
            id: 'b0',
            narration: 'Introduce k1, then k2, then k3 one at a time across the beat.',
            durSec: 4.5,
            subCues: [{ at: 0.0, focus: ['k1', 'k2', 'k3'] }],
          },
          {
            id: 'b1',
            narration: 'Now compare k1 and k2 together before releasing for a full window.',
            durSec: 7.0,
            subCues: [
              { at: 0.0, focus: ['k1', 'k2'] },
              { at: 2.0, release: true },
            ],
          },
          {
            id: 'b2',
            narration: 'Focus k3 first [pause 0.5] drop late release right before cut.',
            subCues: [
              { at: 0.0, focus: 'k3' },
              { at: 3.4, release: true },
            ],
          },
          {
            id: 'b3',
            narration: 'Cut to k4 immediately at clause zero while k3 fades out with held clock.',
            durSec: 3.0,
            clauses: [{ id: 'c0', text: 'Now show k4.' }],
            subCues: [
              { at: 'start', shot: { verb: 'cut', to: 'k4', focus: 'k4' } },
              { at: 'post', release: true },
            ],
          },
        ],
      },
    ],
  };

  let capturedHoldCtx = null;
  const assets = {
    order: ['k1', 'k2', 'k3', 'k4'],
    parts: {
      k1: { box: { x: 100, y: 200, w: 260, h: 160 }, draw(S, p) { S.text(230, 280, 'k1', { size: 42, c: 'c1', live: p.live }); } },
      k2: { box: { x: 420, y: 200, w: 260, h: 160 }, draw(S, p) { S.text(550, 280, 'k2', { size: 42, c: 'c2', live: p.live }); } },
      k3: {
        box: { x: 740, y: 200, w: 260, h: 160 },
        draw(S, p, partCtx) {
          capturedHoldCtx = { beatId: partCtx.beat ? partCtx.beat.id : null, clauseIdx: partCtx.clauseIdx, beatP: partCtx.beatP, live: p.live };
          S.text(870, 280, `k3:${partCtx.clauseIdx}`, { size: 42, c: 'c3', live: p.live });
        },
      },
      k4: { box: { x: 1060, y: 200, w: 260, h: 160 }, draw(S, p) { S.text(1190, 280, 'k4', { size: 42, c: 'c4', live: p.live }); } },
    },
  };

  const reg = Ink.video.register(ep, assets, null);
  const tl = reg.timeline;
  const b0Ops = tl.focusOps.filter((o) => o.t < tl.beats[1].start - 1e-4);
  // §6 split: [k1, k2, k3] over b0 span -> 3 evenly spaced >=1.5s slots starting at 0
  assert.deepEqual(Array.from(b0Ops, (o) => [...o.targets]), [['k1'], ['k2'], ['k3']], '§6: new 3-target focus splits into 3 sequential >=1.5s slots');
  assert.equal(b0Ops[0].t, 0, '§6: slot 0 starts at 0');
  const b0SlotSpan = tl.beats[1].start / 3;
  assert.ok(b0SlotSpan >= 1.5 && Math.abs(b0Ops[1].t - b0SlotSpan) < 1e-3 && Math.abs(b0Ops[2].t - 2 * b0SlotSpan) < 1e-3, `§6: evenly spaced >=1.5s slots (${Array.from(b0Ops, (o) => o.t).join(', ')})`);

  // §6 comparison exception: b1 [k1, k2] were already known in s01 -> stays simultaneous!
  const b1Focus = tl.focusOps.find((o) => Math.abs(o.t - tl.beats[1].start) < 1e-4);
  assert.deepEqual([...b1Focus.targets], ['k1', 'k2'], '§6: all-known comparison [k1, k2] stays simultaneous');

  // §2 release drop & keep: b1 release at +2.0 has 5.0s >= 4.2s before b2 focus -> KEPT; b2 release at +3.4 before cut -> DROPPED; b3 post release before ep end -> DROPPED
  const keptReleases = tl.focusOps.filter((o) => o.release && !o.staleClear);
  assert.equal(keptReleases.length, 1, '§2: keeps only release with >=4.2s gap and no cut before next focus');
  assert.ok(Math.abs(keptReleases[0].t - (tl.beats[1].start + 2.0)) < 1e-4);

  // §1 Cut Clock & Attention Hold: k3 retires at b3.start (clause:0) -> holdT = b3.start - 0.001
  const resolvedAssets = {
    order: assets.order,
    parts: assets.parts,
    anchors: { k1: assets.parts.k1.box, k2: assets.parts.k2.box, k3: assets.parts.k3.box, k4: assets.parts.k4.box },
  };
  const rK3 = tl.partOps.k3.find((o) => o.type === 'retire');
  assert.ok(rK3, 'k3 has retire op from b3 cut');
  const frPre = Ink.video.evaluateFrame(tl, rK3.t0 - 0.05, resolvedAssets, false, null);
  const frFade = Ink.video.evaluateFrame(tl, rK3.t0 + 0.12, resolvedAssets, false, null);
  assert.equal(frPre.partStates.k3.clauseIdx, 1, 'k3 in b2 clause:1 before cut');
  assert.equal(frFade.partStates.k3._held, true, '§1: k3 clock held during retire fade');
  assert.equal(frFade.partStates.k3.clauseIdx, 1, '§1: held clock stays at b2 clause:1 instead of resetting to -1/0');
  assert.equal(frFade.partStates.k3.beat.id, 'b2', '§1: held beat stays b2 across cut boundary');
  assert.ok(Math.abs(frFade.partStates.k3.live - frPre.partStates.k3.live) < 0.02, '§1: leaving part keeps its exact live attention across cut');
  assert.ok(frFade.partStates.k3.rawA < 0.9, '§1: retire fades alpha while clock & focus hold');

  // §4 focusNoJump (<= 0.06 per 25fps frame) & focusNoDip on both Rose and Night
  for (const dark of [false, true]) {
    let prevW = null;
    let maxStep = 0;
    let maxUpDip = 0;
    let prevDim = 1;
    // Scan b0..b1 transition up to kept release at b1+2.0
    const scanEnd = tl.beats[1].start + 2.0 - 0.02;
    for (let t = 0; t <= scanEnd; t += 0.04) {
      const f = Ink.video.evaluateFrame(tl, t, resolvedAssets, dark, null);
      const wMap = {};
      for (const k of ['k1', 'k2', 'k3']) wMap[k] = f.partStates[k].live;
      if (prevW) {
        for (const k of ['k1', 'k2', 'k3']) {
          maxStep = Math.max(maxStep, Math.abs(wMap[k] - prevW[k]));
        }
      }
      if (t > 2.2 && t <= scanEnd && prevDim < 0.99) {
        // Spotlight stays continuously active from 0s until release at b1+2.0 -> dimOthers must NEVER dip back up
        maxUpDip = Math.max(maxUpDip, f.dimOthers - prevDim);
      }
      prevDim = f.dimOthers;
      prevW = wMap;
    }
    assert.ok(maxStep <= 0.06, `§4 (${dark ? 'night' : 'rose'}): max 25fps focus weight step ${maxStep.toFixed(4)} <= 0.06`);
    assert.ok(maxUpDip <= 1e-4, `§4 (${dark ? 'night' : 'rose'}): zero upward dip in dimOthers during hand-off (maxUpDip=${maxUpDip})`);
  }

  // §4 kept release eases out smoothly over 2.4s without dipping focused item k1 below 1.0 dim
  const relStart = keptReleases[0].t;
  const relMid = Ink.video.evaluateFrame(tl, relStart + 1.2, resolvedAssets, false, null);
  assert.equal(relMid.releasing, true);
  assert.equal(relMid.partStates.k1.dim, 1, '§4: releasing focused part k1 keeps dim=1.0 (no dip)');
  assert.ok(Math.abs(relMid.dimOthers - 0.675) < 0.03, `§2/§4: kept release mid-point (t+1.2s of 2.4s) ~0.675, got ${relMid.dimOthers}`);
});

test('13. Sprint 5 W1 §§3, 5 & Source Purity: 4-Pen Raw Hex Snap, Smootherstep Equation (0.002) Without Unlit Blur, S2 Blur Guard & Telemetry', () => {
  const vsSrc = read('engine/video-stage.js');
  assert.equal(/Math\.random/.test(vsSrc), false, 'engine/video-stage.js contains ZERO Math.random()');
  assert.equal(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/.test(vsSrc), false, 'engine/video-stage.js contains ZERO hex/rgb/hsl color literals');
  for (const rel of ['engine/tokens.json', 'engine/tokens.js', 'engine/riso.js', 'engine/ink.js', 'engine/video-stage.js']) {
    assert.equal(/__W1\b/.test(read(rel)), false, `${rel} ships ZERO window.__W1 workshop flags`);
  }

  const { Ink, dom } = loadV8Env();
  const LOCKED_TOP = new Set(['#6a4ba8', '#ff5fa2', '#c9a0ff', '#d9c2ff']);
  const LOCKED_UNDER = new Set(['#2b1a4f', '#6b0f2e', '#3d1e7a', '#c2187e']);

  // §3 Raw hex snapping maps mixed/noisy hexes to nearest of the 4 locked pens; old colors retired
  for (const raw of ['data:#6A4BA8', 'data:#5D4299', 'data:#E85595', 'data:#BE95F0', 'data:#D2B8FF', 'data:#DF73FF', 'data:#4E3A9E']) {
    const snapped = Ink.riso.rosePenFor(raw);
    assert.ok(LOCKED_TOP.has(snapped.top.toLowerCase()), `${raw} snaps top ${snapped.top} to locked pen`);
    assert.ok(LOCKED_UNDER.has(snapped.under.toLowerCase()), `${raw} snaps under ${snapped.under} to locked pen`);
  }
  const risoSrc = read('engine/riso.js');
  assert.equal(/#DF73FF|#4A1670/i.test(risoSrc), false, 'Old Heliotrope #DF73FF / #4A1670 purged from engine/riso.js');

  // §4/§5 Smooth equation weights (> 0.002) without blurring unlit symbols + S2 blur guard
  Ink.scene({
    id: 'w1-math-s2-check',
    dur: 3,
    draw(S, t) {
      S.focus({ dim: Ink.riso.ROSE_FOCUS.dim, spotActive: true, spotAny: true, weights: { a: t >= 1 ? 0.01 : 0, b: t >= 1 ? 0.65 : 0 }, t });
      S.plotBox(120, 120, 1680, 840);
      S.axes({ x: 200, y: 240, w: 460, h: 360, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'x', yl: 'y' });
      S.math(1200, 320, '\\focus{a}{\\alpha} + \\focus{b}{\\beta} + z', {
        id: 'eqSmooth',
        size: 76,
        live: 0.65,
        focusWeights: { a: 0.01, b: 0.65 },
        dimExempt: false,
      });
      S.text(1200, 620, 'Dimmed sibling item', { id: 'sibItem', size: 46, c: 'c2', live: 0 });
      S.text(1200, 740, 'Focused item', { id: 'liveItem', size: 46, c: 'c3', live: 1 });
    },
  });

  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: 'w1-math-s2-check', look: 'plate', pal: 'rose', t: 1.5 });
  const pr = ctrl.probe(1.5);
  assert.equal(pr.roseBreatheCount, 0, 'roseBreatheCount === 0');
  assert.equal(pr.nightBreatheCount, 0, 'nightBreatheCount === 0');
  assert.equal(pr.focusBlurs.length, 0, 'zero focusBlurs violations');
  // Dimmed sibling blurred at ROSE_FOCUS.blurPx (1.2), NOT focused item, NOT structure, NOT eqSmooth internal unlit symbol 'z'
  const expectedBlurPx = Ink.riso.ROSE_FOCUS.blurPx;
  assert.ok(pr.blurFilters.some((b) => b.itemId === 'sibItem' && b.stdDeviation === expectedBlurPx && b.dimmed), `dimmed sibling gets fixed ${expectedBlurPx}px arithmetic blur`);
  assert.equal(pr.blurFilters.some((b) => b.itemId === 'liveItem'), false, 'focused item receives zero S2 blur');
  assert.equal(pr.blurFilters.some((b) => b.onStructure), false, 'structure receives zero S2 blur');

  // Verify eqSmooth matched a=0.01 (>0.002) and b=0.65 smoothly via .ink-math-lv.ink-lvw-* spans & rgba --ink-dp
  const mathLayer = root.children[0].children[2].children[1].children[1];
  const eqNode = mathLayer.children.find((n) => !n.classList.contains('ink-math-fx') && n.dataset && n.dataset.latex && n.dataset.latex.includes('ink-math-lv'));
  assert.ok(eqNode && eqNode.innerHTML.includes('ink-lvw-10') && eqNode.innerHTML.includes('ink-lvw-650'), '§4: 0.002 threshold matches weight 0.01 (10) & 0.65 (650) continuously');
  assert.ok(String(eqNode.style.color || '').startsWith('rgba('), '§4: unlit equation rest color uses rgba alpha (prevents fraction/adjacent darkening)');
  ctrl.destroy();
});

test('14. Sprint 5 W1 Proof PNGs (Real Headless Chromium 1920x1080): rose-4pens-rest.png, rose-s2-focus-blur.png, cut-hold-check.png', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const W1_PROOF_DIR = '/tmp/inkpress-sprint5-w1-impl';
  fs.mkdirSync(W1_PROOF_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-w1-proof-'));

  try {
    const u = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlPath = path.join(tmpDir, 'w1-proofs.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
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
</head><body><div id="stage-root"></div>
<script>
(function () {
  var SCENE = new URLSearchParams(location.search).get('scene') || 'rest';
  if (SCENE === 'cut') {
    var ep = {
      id: 'w1-cut-proof',
      scenes: [{
        id: 's01',
        initialParts: ['panelOld'],
        beats: [
          {
            id: 'b0',
            narration: 'Examine model error carefully first [pause 0.5] and hold clause one steady right across the cut.',
            subCues: [{ at: 'clause:0', focus: 'panelOld' }]
          },
          {
            id: 'b1',
            narration: 'Switch cleanly now.',
            subCues: [{ at: 'start', shot: { verb: 'cut', to: 'panelNew', focus: 'panelNew' } }]
          }
        ]
      }]
    };
    var assets = {
      order: ['panelOld', 'panelNew'],
      parts: {
        panelOld: {
          box: { x: 220, y: 240, w: 660, h: 520 },
          draw: function (S, pState, ctx) {
            var cIdx = ctx.clauseIdx;
            S.rect(220, 240, 660, 520, { c: 'c3', fc: 'paper2', fill: 'solid', w: 4, r: 12, live: pState.live });
            S.num(550, 390, cIdx >= 1 ? 0.18 : 9.99, { dec: 2, size: 140, c: 'c3', live: pState.live });
            S.label(550, 560, cIdx >= 1 ? 'HELD STATE (clause:1)' : 'REVERTED TO clause:0', { size: 42, c: 'c3', preserveCase: true, live: pState.live });
          }
        },
        panelNew: {
          box: { x: 1020, y: 240, w: 660, h: 520 },
          draw: function (S, pState) {
            S.rect(1020, 240, 660, 520, { c: 'c2', fc: 'paper2', fill: 'solid', w: 4, r: 12, live: pState.live });
            S.num(1350, 390, 2.41, { dec: 2, size: 140, c: 'c2', live: pState.live });
            S.label(1350, 560, 'NEW PANEL', { size: 42, c: 'c2', preserveCase: true, live: pState.live });
          }
        }
      }
    };
    var reg = Ink.video.register(ep, assets, null);
    window.__w1CutRetireT = reg.timeline.partOps.panelOld.find(function (o) { return o.type === 'retire'; }).t0;
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: reg.scene, look: 'plate', pal: 'rose', t: window.__w1CutRetireT + 0.12, ui: false, clipToPlate: true
    });
  } else {
    Ink.scene({
      id: 'w1-proof-' + SCENE,
      dur: 3,
      draw: function (S, t) {
        if (SCENE === 'rest') {
          S.text(960, 120, 'W1 Locked 4 Duotone Pens at Rest (0.85 Under-Print)', { size: 50, c: 'ink', isTitle: true });
          var pens = [
            { x: 275, c: 'c1', name: 'P1 Old Purple', sub: '#6A4BA8 / #2B1A4F', v: 1.25 },
            { x: 730, c: 'c2', name: 'P2 Hot Pink', sub: '#FF5FA2 / #6B0F2E', v: 2.50 },
            { x: 1185, c: 'c3', name: 'P3 Lilac', sub: '#C9A0FF / #3D1E7A', v: 3.75 },
            { x: 1640, c: 'c4', name: 'P4 Lavender', sub: '#D9C2FF / #C2187E', v: 5.00 }
          ];
          pens.forEach(function (p) {
            S.rect(p.x - 205, 220, 410, 580, { c: p.c, fc: 'paper2', fill: 'solid', w: 4, r: 12 });
            S.label(p.x, 285, p.name, { size: 38, c: p.c, preserveCase: true });
            S.num(p.x, 420, p.v, { dec: 2, size: 110, c: p.c });
            S.bar(p.x - 125, 535, 250, 42, 0.72, { c: p.c, ticks: false });
            S.label(p.x, 665, p.sub, { size: 34, c: p.c, preserveCase: true });
          });
          S.label(960, 895, 'Structure: P1 Indigo #2B1A4F · Mute: #7B6E88 · Zero breathe · Zero blur', { size: 34, c: 'mute', preserveCase: true });
        } else {
          S.focus({ dim: Ink.riso.ROSE_FOCUS.dim, spotActive: true, spotAny: true, weights: { eta: 1 }, t: t });
          S.text(960, 115, 'S2 Focus Dim (0.35) + Fixed 1.2px Blur on Siblings Only', { size: 48, c: 'ink', isTitle: true });
          S.plotBox(140, 185, 620, 620, { seed: 41 });
          var Ax = S.axes({ x: 190, y: 235, w: 520, h: 520, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'step', yl: 'loss' });
          Ax.curve(function (v) { return 0.35 * (v - 2.2) * (v - 2.2) + 0.6; }, { c: 'c3', w: 6, live: 1 }, [0.2, 3.8]);
          Ax.curve(function (v) { return 3.4 - 0.55 * v; }, { c: 'c2', w: 4.5, live: 0 }, [0.2, 3.8]);
          S.rect(840, 200, 920, 250, { c: 'c3', fc: 'paper2', fill: 'solid', w: 4, r: 12, live: 1 });
          S.math(1300, 325, 'w_{t+1} = w_t - \\\\focus{eta}{\\\\eta} \\\\cdot g', { size: 70, focusWeights: { eta: 1 }, live: 1 });
          S.num(990, 620, 2.18, { dec: 2, size: 150, c: 'c3', live: 1 });
          S.text(990, 745, 'Focused P3 Lilac (1.00)', { size: 36, c: 'c3', live: 1 });
          S.num(1545, 620, -6, { dec: 0, size: 130, c: 'c2', live: 0 });
          S.text(1545, 745, 'Sibling (0.35 + 1.2px)', { size: 36, c: 'c2', live: 0 });
        }
      }
    });
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: 'w1-proof-' + SCENE, look: 'plate', pal: 'rose', t: 1.5, ui: false, clipToPlate: true
    });
  }
})();
</script></body></html>`, 'utf8');

    const jobs = [
      { scene: 'rest', out: 'rose-4pens-rest.png' },
      { scene: 's2', out: 'rose-s2-focus-blur.png' },
      { scene: 'cut', out: 'cut-hold-check.png' },
    ];

    await withBrowser(async (browser) => {
      for (const job of jobs) {
        const uJob = pathToFileURL(htmlPath);
        uJob.searchParams.set('scene', job.scene);
        const page = await browser.page(uJob.toString());
        try {
          if (job.scene === 'cut') {
            const retT = await page.eval('window.__w1CutRetireT');
            await page.seek(retT + 0.12);
          } else {
            await page.seek(1.5);
          }
          const buf = await page.png();
          assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${job.out}: valid PNG`);
          assert.equal(buf.readUInt32BE(16), 1920, `${job.out}: 1920 width`);
          assert.equal(buf.readUInt32BE(20), 1080, `${job.out}: 1080 height`);
          fs.writeFileSync(path.join(W1_PROOF_DIR, job.out), buf);
          assert.deepEqual(page.errors, [], `${job.out}: zero page/console errors`);

          const pr = await page.eval('Ink.probe()');
          assert.equal(pr.roseBreatheCount, 0, `${job.out}: zero Rose breathing`);
          assert.equal(pr.focusBlurs.length, 0, `${job.out}: zero focusBlurs violations`);
          if (job.scene === 'rest') {
            assert.equal(pr.blurFilters.length, 0, `${job.out}: zero blur filters at rest`);
          } else if (job.scene === 's2') {
            assert.ok(pr.blurFilters.length >= 1 && pr.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === 1.2), `${job.out}: S2 fixed-1.2 blur only on dimmed siblings`);
          } else if (job.scene === 'cut') {
            const heldLbl = pr.items.find((it) => it.str && it.str.includes('HELD STATE'));
            assert.ok(heldLbl && heldLbl.live > 0.99, `${job.out}: leaving panel retains held clock (clause:1) & live focus while fading`);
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

test('15. Final Batch A Regressions: Focused Eq S2 Blur Guard, Rose duotone:false Locked Pen Lift, tiles-core R3 34/8/16px Geometry & class-shell Rose Tokens', () => {
  const { Ink, dom, ctx } = loadV8Env();
  for (const rel of ['engine/micro.js', 'engine/fx.js', 'engine/video-stage.js', 'engine/tiles.js', 'engine/tiles-core.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }

  // A. L3 BLOCKING #1: Focused \focus{a}{\lambda} + \focus{b}{w^2} handing off eq:a -> eq:b receives 0 S2 blurs mid-ramp & mid-handoff
  const epEq = {
    id: 'batch-a-eq-s2-guard',
    autoLean: false,
    scenes: [{
      id: 's01',
      initialParts: ['eq', 'sib'],
      beats: [
        { id: 'b0', durSec: 2.2, subCues: [{ at: 0.0, focus: 'eq:a' }] },
        { id: 'b1', durSec: 3.0, subCues: [{ at: 0.0, focus: 'eq:b' }] },
      ],
    }],
  };
  const eqAssets = {
    order: ['eq', 'sib'],
    anchors: {
      eq: { x: 460, y: 260, w: 1000, h: 240 },
      sib: { x: 460, y: 600, w: 1000, h: 160 },
    },
    parts: {
      eq: {
        box: { x: 460, y: 260, w: 1000, h: 240 },
        draw(S, _p, partCtx) {
          S.math(960, 380, '\\focus{a}{\\lambda} + \\focus{b}{w^2}', { id: 'eqHandoff', size: 76, ...partCtx.mathSpot() });
        },
      },
      sib: {
        box: { x: 460, y: 600, w: 1000, h: 160 },
        draw(S, p) {
          S.text(960, 680, 'Dimmed sibling sentence', { id: 'sibHandoff', size: 46, c: 'c2', live: p.live });
        },
      },
    },
  };
  const regEq = Ink.video.register(epEq, eqAssets, null);
  const rEq = dom.makeEl('div');
  const cEq = Ink.mount(rEq, { scene: regEq.scene, look: 'plate', pal: 'rose', t: 0.9, clipToPlate: false });
  for (const probeT of [0.9, 2.9]) {
    cEq.seek(probeT);
    const prEq = cEq.probe(probeT);
    assert.equal(prEq.focusBlurs.length, 0, `t=${probeT}: zero focusBlurs violations`);
    assert.equal(checkFocusRules(prEq).pass, true, `t=${probeT}: checkFocusRules passes`);
    assert.equal(
      prEq.blurFilters.some((bf) => bf.itemId === 'eqHandoff' || bf.inFocusedEquation === true),
      false,
      `t=${probeT}: focused \\focus{...} equation receives ZERO S2 blur filters`
    );
    const sibBlur = prEq.blurFilters.find((bf) => bf.itemId === 'sibHandoff');
    assert.ok(sibBlur && sibBlur.stdDeviation === Ink.riso.ROSE_FOCUS.blurPx && sibBlur.dimmed && !sibBlur.onFocused && !sibBlur.inFocusedEquation, `t=${probeT}: sibling still gets ${Ink.riso.ROSE_FOCUS.blurPx}px S2 blur`);
    const mathLayer = rEq.children[0].children[2].children[1].children[1];
    const eqNode = mathLayer.children.find((n) => n.dataset && n.dataset.id === 'eqHandoff');
    assert.ok(eqNode && !String(eqNode.style.filter || '').includes('ink-s2-blur'), `t=${probeT}: eqNode DOM style.filter has zero ink-s2-blur`);
  }
  cEq.destroy();

  // B. L3 MAJOR #4: Rose duotone: false contrast lift snaps strictly to locked pen under hex (never #9675c7)
  Ink.scene({
    id: 'batch-a-rose-duotone-off-lift',
    dur: 1,
    draw(S) {
      S.tag(480, 320, 'Lilac tag', { id: 'tag-c3', c: 'c3', duotone: false });
      S.label(480, 440, 'Lilac label', { id: 'lbl-c3', c: 'c3', duotone: false });
      S.label(480, 560, 'Pink label', { id: 'lbl-c2', c: 'c2', duotone: false });
      S.label(480, 680, 'Lavender label', { id: 'lbl-c4', c: 'c4', duotone: false });
    },
  });
  const rLift = dom.makeEl('div');
  const cLift = Ink.mount(rLift, { scene: 'batch-a-rose-duotone-off-lift', look: 'plate', pal: 'rose', t: 0.5 });
  const prLift = cLift.probe(0.5);
  const rpoLift = checkRosePensOnly(prLift);
  assert.equal(rpoLift.pass, true, `duotone:false Rose tokens have 0 checkRosePensOnly violations: ${JSON.stringify(rpoLift.violations)}`);
  const findItem = (id, kind) => prLift.items.find((it) => it.id === id && (!kind || it.kind === kind));
  assert.equal(findItem('tag-c3', 'tag').color.toLowerCase(), '#3d1e7a', 'S.tag c3 duotone:false snaps to locked P3 under #3D1E7A');
  assert.equal(findItem('lbl-c3', 'label').color.toLowerCase(), '#3d1e7a', 'S.label c3 duotone:false snaps to locked P3 under #3D1E7A');
  assert.equal(findItem('lbl-c2', 'label').color.toLowerCase(), '#6b0f2e', 'S.label c2 duotone:false snaps to locked P2 under #6B0F2E');
  assert.equal(findItem('lbl-c4', 'label').color.toLowerCase(), '#c2187e', 'S.label c4 duotone:false snaps to locked P4 under #C2187E');
  assert.equal(prLift.items.some((it) => String(it.color || '').toLowerCase() === '#9675c7'), false, 'never synthesizes off-pen #9675c7');
  cLift.destroy();

  // C. L1 MINOR #4: tiles-core table cut-row R3 bracket uses locked 34px left, +/-8px vertical span, 16px hook, w:5.5
  Ink.scene({
    id: 'batch-a-tiles-cut-r3',
    dur: 1,
    draw(S) {
      const tCtx = { main: 'c1', minFont: 34, val: (_id, x, y, o) => S.label(x, y, '4', o) };
      S.g({ x: 520, y: 420 }, () => {
        Ink.tile('table').draw(S, { cols: ['A', 'B'], rows: [['x', '1'], ['y', '2'], ['old', '9']], cut: [2] }, 280, 1, tCtx);
      });
    },
  });
  const rCut = dom.makeEl('div');
  const cCut = Ink.mount(rCut, { scene: 'batch-a-tiles-cut-r3', look: 'plate', pal: 'rose', t: 1 });
  const prCut = cCut.probe(1);
  const cutRej = prCut.rejectedItems.find((r) => r.id === 'cut-row-2');
  const cutBr = prCut.rejectBrackets.find((b) => b.id === 'cut-row-2');
  assert.ok(cutRej && cutBr, 'cut-row-2 rejectedItem & rejectBracket recorded');
  assert.ok(Math.abs((cutRej.itemBox.x - cutRej.bracketBox.x) - 34) < 1e-3, `cut-row R3 left offset === 34px (got ${cutRej.itemBox.x - cutRej.bracketBox.x})`);
  assert.ok(Math.abs(cutRej.bracketBox.w - 16) < 1e-3, `cut-row R3 hook === 16px (got ${cutRej.bracketBox.w})`);
  assert.ok(Math.abs((cutRej.bracketBox.h - cutRej.itemBox.h) - 16) < 1e-3, `cut-row R3 vertical span adds 2*8px=16px (got ${cutRej.bracketBox.h - cutRej.itemBox.h})`);
  assert.ok(Math.abs(cutBr.strokeW - 5.5) < 1e-3, `cut-row R3 strokeW === 5.5 (got ${cutBr.strokeW})`);
  cCut.destroy();

  // D. L3 MINOR #7: class-shell.js & class-shell.css purge all retired Rose hex fallbacks
  const retiredRoseRe = /#(?:EE4C8B|D4276F|4E3A9E|3A2766|7A6A93)\b/i;
  for (const rel of ['engine/class-shell.js', 'engine/class-shell.css']) {
    const src = read(rel);
    assert.equal(retiredRoseRe.test(src), false, `${rel} contains ZERO retired Rose hexes`);
  }
  const cssSrc = read('engine/class-shell.css');
  for (const tokHex of ['#2B1A4F', '#7B6E88', '#6A4BA8', '#FF5FA2', '#C9A0FF', '#D9C2FF']) {
    assert.ok(cssSrc.toUpperCase().includes(tokHex), `engine/class-shell.css uses W1 Rose token ${tokHex}`);
  }
});

test('16. Sprint 6 Track A Unit Regressions: Ink.looksLikeLatex + S.label KaTeX Islands, Thin c3 Stroke Duotone Scaling, & Tall R3 Margin Brackets', () => {
  const { Ink, dom } = loadV8Env();
  const rose = Ink.palette('rose');

  // 1. Ink.looksLikeLatex, unwrapMathDelimiters & isWholeMathExpression coverage (including $...$ and paths)
  for (const s of ['\\tfrac{1}{2}', '\\dfrac{a}{b}', 'C_0', 'C_{0}', 'x^2', '\\sqrt{n}', 'keep \\tfrac{1}{2} each step', '$\\frac{1}{2}$']) {
    assert.equal(Ink.looksLikeLatex(s), true, `looksLikeLatex(${JSON.stringify(s)}) must be true`);
  }
  for (const s of ['foo_bar', 'my_var_1', 'Cubic y = x^3', 'Linear guess y = 2x', 'C:\\Users\\alice\\frac\\notes.txt', '\\\\server\\share\\alpha\\file.png', '']) {
    assert.equal(Ink.looksLikeLatex(s), false, `looksLikeLatex(${JSON.stringify(s)}) must be false`);
  }
  assert.equal(Ink.unwrapMathDelimiters('$\\frac{1}{2}$'), '\\frac{1}{2}');
  assert.equal(Ink.isWholeMathExpression('$\\frac{1}{2}$'), true);
  assert.equal(Ink.isWholeMathExpression('keep \\tfrac{1}{2} each step'), false);
  assert.equal(Ink.isWholeMathExpression('C:\\Users\\alice\\frac.txt'), false);

  // 2. S.label auto-routes bare LaTeX & $...$ to KaTeX islands while preserving Windows paths and flagging KaTeX errors
  Ink.scene({
    id: 's6-d1-label-latex',
    dur: 1,
    draw(S) {
      S.label(480, 260, '\\tfrac{1}{2}', { id: 'lbl-tex', size: 46, c: 'c2' });
      S.label(960, 260, 'keep \\tfrac{1}{2} each step', { id: 'lbl-mixed', size: 46, c: 'c3' });
      S.label(1440, 260, 'C_0', { id: 'lbl-sub', size: 46, c: 'c1' });
      S.label(420, 420, 'Use $\\frac{a}{b}$ here', { id: 'lbl-dollar', size: 44, c: 'ink' });
      S.label(960, 420, 'Keep \\frac {1} {2} of it', { id: 'lbl-spaced', size: 44, c: 'ink' });
      S.label(1440, 420, 'C:\\temp\\notes.txt', { id: 'lbl-winpath', size: 36, c: 'ink' });
      S.label(1440, 500, 'C:\\alpha\\file.txt', { id: 'lbl-winpath-alpha', size: 36, c: 'ink' });
    },
  });
  const rD1 = dom.makeEl('div');
  const cD1 = Ink.mount(rD1, { scene: 's6-d1-label-latex', look: 'plate', pal: 'rose', t: 0.5 });
  const prD1 = cD1.probe(0.5);
  assert.equal(prD1.rawLatexInText.length, 0, `auto-routed KaTeX + path labels emit zero rawLatexInText: ${JSON.stringify(prD1.rawLatexInText)}`);
  assert.equal(findRawLatexInText(prD1).pass, true);
  const mlD1 = rD1.children[0].children[2].children[1].children[1];
  const texLab = mlD1.children.find((n) => n.dataset && n.dataset.id === 'lbl-tex');
  const dolLab = mlD1.children.find((n) => n.dataset && n.dataset.id === 'lbl-dollar');
  const spLab = mlD1.children.find((n) => n.dataset && n.dataset.id === 'lbl-spaced');
  assert.ok(texLab && texLab.innerHTML.includes('class="katex"') && !texLab.innerHTML.includes('TFRAC'), 'capsLabel preserves \\tfrac lowercase and renders KaTeX');
  assert.ok(dolLab && dolLab.innerHTML.includes('class="katex"') && !dolLab.innerHTML.includes('$'), 'Use $\\frac{a}{b}$ here splits KaTeX island without literal $');
  assert.ok(spLab && spLab.innerHTML.includes('class="katex"') && !spLab.innerHTML.includes('katex-error'), 'Keep \\frac {1} {2} of it renders KaTeX cleanly');
  const alphaPathItem = prD1.items.find((it) => it.id === 'lbl-winpath-alpha');
  assert.ok(alphaPathItem && !String(alphaPathItem.str || '').includes('\u03b1') && !alphaPathItem.hasKatexIslands, 'C:\\alpha\\file.txt stays literal path without Greek rewrite');
  cD1.destroy();

  Ink.scene({
    id: 's6-d1-label-raw-optout',
    dur: 1,
    draw(S) {
      S.label(480, 260, '\\tfrac{1}{2}', { id: 'lbl-raw', size: 46, c: 'c2', islands: false });
      S.math(1120, 260, '\\frac{\\badcmd}{2}', { id: 'math-badcmd', size: 46, c: 'ink' });
    },
  });
  const rD1Bad = dom.makeEl('div');
  const cD1Bad = Ink.mount(rD1Bad, { scene: 's6-d1-label-raw-optout', look: 'plate', pal: 'rose', t: 0.5 });
  const prD1Bad = cD1Bad.probe(0.5);
  assert.ok(prD1Bad.rawLatexInText.some((e) => e.reason === 'raw-latex-text'), 'islands:false raw LaTeX caught by probe().rawLatexInText');
  assert.ok(prD1Bad.rawLatexInText.some((e) => e.reason === 'katex-error'), '\\frac{\\badcmd}{2} KaTeX error caught by probe().rawLatexInText');
  assert.equal(findRawLatexInText(prD1Bad).pass, false);
  cD1Bad.destroy();

  // No-KaTeX fallback detection (escaped span with data-ink-katex-fallback="1" fails lint)
  const noK = loadV8Env({ noKatex: true });
  noK.Ink.scene({
    id: 's6-d1-nokatex-fallback',
    dur: 1,
    draw(S) {
      S.math(480, 260, '\\tfrac{1}{2} < 1', { id: 'math-nok', size: 46, c: 'ink' });
    },
  });
  const rNoK = noK.dom.makeEl('div');
  const cNoK = noK.Ink.mount(rNoK, { scene: 's6-d1-nokatex-fallback', look: 'plate', pal: 'rose', t: 0.5 });
  const prNoK = cNoK.probe(0.5);
  const mlNoK = rNoK.children[0].children[2].children[1].children[1];
  const fbNode = mlNoK.children.find((n) => n.dataset && n.dataset.id === 'math-nok');
  assert.ok(fbNode && fbNode.innerHTML.includes('data-ink-katex-fallback="1"') && fbNode.innerHTML.includes('&lt;'), 'no-KaTeX fallback stays XML-escaped and tagged');
  assert.ok(prNoK.rawLatexInText.some((e) => e.reason === 'katex-fallback'), 'no-KaTeX fallback caught by probe().rawLatexInText');
  assert.equal(findRawLatexInText(prNoK).pass, false);
  cNoK.destroy();

  // 3. Thin open c3 stroke on Rose scales duotone offset proportionally and restrains pastel underOp
  Ink.scene({
    id: 's6-d2-thin-c3',
    dur: 1,
    draw(S) {
      S.path([[240, 470], [880, 470]], { id: 'thin-c3', c: 'c3', pen: '4b', w: 5, live: 1 });
    },
  });
  const rD2 = dom.makeEl('div');
  const cD2 = Ink.mount(rD2, { scene: 's6-d2-thin-c3', look: 'plate', pal: 'rose', t: 0.5 });
  const prD2 = cD2.probe(0.5);
  const fgD2 = rD2.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const duoM = /data-riso="duotone"[^>]*opacity="([0-9.]+)"[^>]*transform="translate\(([-\d.]+)\s+([-\d.]+)\)"/.exec(fgD2);
  assert.ok(duoM, `thin c3 stroke emits duotone group: ${fgD2}`);
  const underOpD2 = Number(duoM[1]);
  const dxD2 = Number(duoM[2]);
  const dyD2 = Number(duoM[3]);
  assert.ok(dxD2 <= 1.5 && dyD2 <= 1.2, `thin w=5 duotone offset scaled cleanly (${dxD2}x${dyD2} <= 1.5x1.2)`);
  assert.ok(underOpD2 <= 0.52, `pastel c3 thin underOp restrained (${underOpD2} <= 0.52)`);
  assert.equal(checkRosePensOnly(prD2).pass, true, 'locked Rose 4-pen hexes remain valid');
  const paintedThin = prD2.paintedItems.find((p) => p.id === 'thin-c3');
  assert.ok(paintedThin && paintedThin.color.toLowerCase() === rose.c3.toLowerCase() && paintedThin.underColor.toLowerCase() === '#3d1e7a');
  cD2.destroy();

  // 4. Single-line label rejection & shallow card above close bottom obstacle produce tall >= 104px margin brackets + non-inline note
  Ink.scene({
    id: 's6-d3-tall-brackets',
    dur: 1,
    draw(S) {
      // Single-line label (O-Bloom s04.a style)
      S.label(1480, 296, 'ant is in?', { id: 'bloom-guess', size: 48, c: 'ink', font: 'labelVideo', preserveCase: true, rejected: 1, rejectNote: 'never added' });
      // Shallow card above close bottom obstacle bar (O-Simpson s04.b pooledCard style)
      S.rect(300, 294, 800, 48, { id: 'beams-bar', c: 'ink', fc: 'c4', fill: 'crayon', w: 3 });
      S.rejectMark({ x: 400, y: 217, w: 600, h: 73 }, { id: 'pooledCard', p: 1, a: 1, rejectNote: 'different mixes', minBracketH: 140, stageCoords: true });
      S.label(700, 245, 'pooled 78 vs 83', { id: 'pooled-lbl', size: 56, c: 'ink', a: 0.5 });
      S.line(400, 290, 1000, 290, { c: 'ink', pen: '4b', w: 4, a: 0.5 });
    },
  });
  const rD3 = dom.makeEl('div');
  const cD3 = Ink.mount(rD3, { scene: 's6-d3-tall-brackets', look: 'plate', pal: 'rose', t: 0.5 });
  const prD3 = cD3.probe(0.5);
  const bloomRej = prD3.rejectedItems.find((r) => r.id === 'bloom-guess');
  assert.ok(bloomRej && bloomRej.bracketBox.h >= 104, `single-line label gets >= 104px tall bracket (got ${bloomRej?.bracketBox?.h})`);
  assert.ok(bloomRej.bracketBox.h / Math.max(1, bloomRej.bracketBox.w) >= 6.0, `tall bracket aspect >= 6.0`);
  assert.ok(bloomRej.placement === 'below' || bloomRej.placement === 'above', `single-line label note avoids inline left, got ${bloomRej.placement}`);
  assert.ok(Math.abs((bloomRej.bracketBox.y + bloomRej.bracketBox.h * 0.5) - (bloomRej.itemBox.y + bloomRej.itemBox.h * 0.5)) <= 1, 'unobstructed single-line label bracket is centered on label');

  const pooledRej = prD3.rejectedItems.find((r) => r.id === 'pooledCard');
  assert.ok(pooledRej && pooledRej.bracketBox.h >= 104, `shallow card above bottom obstacle expands upward to >= 104px (got ${pooledRej?.bracketBox?.h})`);
  assert.ok(pooledRej.bracketBox.h / Math.max(1, pooledRej.bracketBox.w) >= 6.0, `pooledCard bracket aspect >= 6.0`);
  assert.ok(pooledRej.bracketBox.y + pooledRej.bracketBox.h < 294, `pooledCard bracket clears bottom beams bar at y=294 (brY1=${pooledRej.bracketBox.y + pooledRej.bracketBox.h})`);
  assert.equal(pooledRej.placement, 'above', `shallow card above bottom obstacle places reject note compactly above item (got ${pooledRej.placement})`);
  assert.ok(pooledRej.noteBox && pooledRej.noteBox.y + pooledRej.noteBox.h >= 217 - 36, `shallow card note anchors near item top y=217 rather than bracket top ${pooledRej.bracketBox.y}`);
  assert.equal(checkRejectBracketClear(prD3).pass, true, `tall R3 brackets pass checkRejectBracketClear: ${JSON.stringify(checkRejectBracketClear(prD3).violations)}`);
  cD3.destroy();

  // 5. Light-mode Rose S.crayon/S.pip/S.cell pass checkRosePensOnly while off-palette crayon hex fails, and S.path(d) checks straight lines while keeping curves clear
  Ink.scene({
    id: 's6-riso-and-path',
    dur: 1,
    draw(S) {
      S.crayon([[220, 220], [420, 220], [420, 320], [220, 320]], { c: 'c2' });
      S.pip(560, 270, 26, { c: 'c3' });
      S.cell([[680, 220], [820, 220], [820, 320], [680, 320]], { c: 'c1' });
      S.circle(400, 580, 42, { id: 'stone-1', c: 'ink', fc: 'c1', fill: 'crayon', w: 3 });
      S.g({ x: 400, y: 580 }, () => {
        S.path('M -70 0 L 70 0 M 0 -70 L 0 70', { c: 'c3', w: 4 });
      });
      S.circle(820, 580, 42, { id: 'stone-2', c: 'ink', fc: 'c1', fill: 'crayon', w: 3 });
      S.path('M 740 580 C 780 510 860 510 900 580', { c: 'c3', w: 4 });
    },
  });
  const rRisoOk = dom.makeEl('div');
  const cRisoOk = Ink.mount(rRisoOk, { scene: 's6-riso-and-path', look: 'plate', pal: 'rose', t: 0.5 });
  const prRisoOk = cRisoOk.probe(0.5);
  assert.equal(checkRosePensOnly(prRisoOk).pass, true, `Rose crayon/pip/cell pass checkRosePensOnly: ${JSON.stringify(checkRosePensOnly(prRisoOk).violations)}`);
  const csRiso = checkNoCrossOrStrike(prRisoOk);
  assert.equal(csRiso.pass, false, 'S.path(string) transformed straight crosshair bisecting circle triggers checkNoCrossOrStrike Part 2b');
  assert.ok(!csRiso.violations.some((v) => Math.abs((v.target?.x || 0) - 778) < 25), 'curved C S.path(string) over stone-2 stays exempt');
  cRisoOk.destroy();

  Ink.scene({
    id: 's6-riso-offpal-bad',
    dur: 1,
    draw(S) {
      S.crayon([[220, 220], [420, 220], [420, 320], [220, 320]], { c: 'true:fluo.dapi', duotone: false });
    },
  });
  const rRisoBad = dom.makeEl('div');
  const cRisoBad = Ink.mount(rRisoBad, { scene: 's6-riso-offpal-bad', look: 'plate', pal: 'rose', t: 0.5 });
  const prRisoBad = cRisoBad.probe(0.5);
  assert.ok(prRisoBad.svgColors.includes('#4d6bff'), 'clipped/visible off-palette S.crayon hex #4d6bff extracted into probe().svgColors');
  assert.equal(checkRosePensOnly(prRisoBad).pass, false, 'off-palette hex on Rose S.crayon fails checkRosePensOnly via SVG audit');
  cRisoBad.destroy();

  // 6. Top safe-edge target extends downward to >=104px instead of clipping to 76px short bracket
  Ink.scene({
    id: 's6-top-safe-edge',
    dur: 1,
    draw(S) {
      S.rejectMark({ x: 1280, y: 78, w: 160, h: 28 }, { id: 'top-safe-edge', p: 1, a: 1, minBracketH: 104, stageCoords: true });
    },
  });
  const rTopSafe = dom.makeEl('div');
  const cTopSafe = Ink.mount(rTopSafe, { scene: 's6-top-safe-edge', look: 'plate', pal: 'rose', t: 0.5 });
  const prTopSafe = cTopSafe.probe(0.5);
  const topRej = prTopSafe.rejectedItems.find((r) => r.id === 'top-safe-edge');
  assert.ok(topRej && topRej.bracketBox && topRej.bracketBox.h >= 104, `top-safe-edge extends downward cleanly to >=104px (got ${topRej?.bracketBox?.h})`);
  assert.equal(checkRejectBracketClear(prTopSafe).pass, true, `top-safe-edge bracket passes checkRejectBracketClear: ${JSON.stringify(checkRejectBracketClear(prTopSafe).violations)}`);
  cTopSafe.destroy();
});

test('17. Sprint 6 Track A Headless Chrome Verification PNGs (D1 Provenance LaTeX, D2 Thin c3 Stroke, D3 Tall R3 Brackets)', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const VERIFY_DIR = '/tmp/inkpress-s6-track-a';
  fs.mkdirSync(VERIFY_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-s6-verify-'));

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
      microJs: pathToFileURL(path.join(ROOT, 'engine/micro.js')).toString(),
      fxJs: pathToFileURL(path.join(ROOT, 'engine/fx.js')).toString(),
      cueJs: pathToFileURL(path.join(ROOT, 'engine/cue.js')).toString(),
      partsJs: pathToFileURL(path.join(ROOT, 'engine/parts.js')).toString(),
      videoStageJs: pathToFileURL(path.join(ROOT, 'engine/video-stage.js')).toString(),
    };

    const htmlPath = path.join(tmpDir, 's6-verify.html');
    fs.writeFileSync(htmlPath, `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Sprint 6 Track A Verification Renders</title>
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
<script src="${engineUrls.microJs}"></script>
<script src="${engineUrls.fxJs}"></script>
<script src="${engineUrls.cueJs}"></script>
<script src="${engineUrls.partsJs}"></script>
<script src="${engineUrls.videoStageJs}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var SCENE = new URLSearchParams(location.search).get('scene') || 'd1';
  if (SCENE === 'd1') {
    var ep = {
      id: 's6-verify-d1',
      autoLean: false,
      scenes: [{
        id: 's01',
        initialParts: ['g1', 'eq'],
        beats: [{
          id: 'b0',
          durSec: 4.0,
          subCues: [
            { at: 0.2, focus: 'eq:half', provenance: { from: 'g1', to: 'eq:half', symbol: '\\\\tfrac{1}{2}', color: 'c2', dur: 1.2 } }
          ]
        }]
      }]
    };
    var assets = {
      order: ['g1', 'eq'],
      anchors: {
        g1: { x: 220, y: 420, w: 360, h: 300 },
        eq: { x: 960, y: 260, w: 720, h: 260 },
        'eq:half': { x: 1370, y: 330, w: 130, h: 120 }
      },
      parts: {
        g1: {
          box: { x: 220, y: 420, w: 360, h: 300 },
          draw: function (S, pState) {
            S.rect(220, 420, 360, 300, { c: 'ink', fc: 'c4', fill: 'crayon', w: 4, a: pState.effA });
            S.label(400, 765, 'Step 1 glass', { size: 40, c: 'ink', a: pState.effA });
          }
        },
        eq: {
          box: { x: 960, y: 260, w: 720, h: 260 },
          draw: function (S, pState) {
            S.math(1320, 390, 'C_1 = C_0 \\\\cdot \\\\lv{\\\\tfrac{1}{2}}', { size: 78, c: 'mathInk', live: pState.live, a: pState.effA });
          }
        }
      }
    };
    Ink.video.register(ep, assets, null);
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: 's6-verify-d1', look: 'plate', pal: 'rose', t: 0.8, ui: false, clipToPlate: true
    });
  } else if (SCENE === 'd2') {
    Ink.scene({
      id: 's6-verify-d2',
      dur: 2,
      static: true,
      draw: function (S) {
        S.text(960, 120, 'Thin Rose c3 Stroke vs Reference c3 Label', { size: 50, c: 'ink', isTitle: true });
        S.plotBox(140, 180, 1640, 740);
        for (var col = 0; col < 4; col++) {
          S.circle(320 + col * 130, 360, 42, { c: 'ink', fc: 'c1', fill: 'crayon', w: 3, live: 0, a: 0.30 });
        }
        // Focused thin w=5 open c3 stroke clearly below the circles (not bisecting)
        S.path([[240, 540], [880, 540]], { id: 'thin-c3', c: 'c3', pen: '4b', w: 5, live: 1 });
        S.label(560, 615, 'Focused w=5 c3 open stroke', { size: 42, c: 'c3', live: 1 });
        S.label(1360, 420, 'Reference P3 Lilac', { size: 50, c: 'c3', live: 1 });
        S.bar(1120, 520, 480, 46, 0.72, { c: 'c3', ticks: false, live: 1 });
      }
    });
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: 's6-verify-d2', look: 'plate', pal: 'rose', t: 0.5, ui: false, clipToPlate: true
    });
  } else {
    Ink.scene({
      id: 's6-verify-d3',
      dur: 2,
      static: true,
      draw: function (S) {
        S.text(960, 115, 'Tall Architectural R3 Margin Brackets', { size: 50, c: 'ink', isTitle: true });
        S.plotBox(140, 175, 1640, 760);
        // Case A: single-line label rejection (O-Bloom s04.a)
        S.label(1440, 310, 'ant is in?', {
          id: 'bloom-guess', size: 48, c: 'ink', font: 'labelVideo', preserveCase: true,
          rejected: 1, rejectNote: 'never added'
        });
        // Case B: shallow card above close bottom obstacle bar (O-Simpson s04.b)
        S.bar(260, 560, 740, 48, 0.78, { id: 'beams-bar', c: 'c4', ticks: false, live: 1 });
        S.label(630, 650, 'Share bar beams (close obstacle below)', { size: 38, c: 'ink', live: 1 });
        S.rejectMark({ x: 320, y: 472, w: 620, h: 74 }, {
          id: 'pooledCard', p: 1, a: 1, rejectNote: 'different mixes', minBracketH: 140, stageCoords: true
        });
        S.label(630, 502, 'pooled 78 vs 83', { size: 54, c: 'ink', a: 0.85, dimExempt: true });
        S.line(320, 546, 940, 546, { c: 'ink', pen: '4b', w: 4, a: 0.85, dimExempt: true });
      }
    });
    window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
      scene: 's6-verify-d3', look: 'plate', pal: 'rose', t: 0.5, ui: false, clipToPlate: true
    });
  }
})();
</script>
</body>
</html>
`, 'utf8');

    const jobs = [
      { scene: 'd1', t: 0.8, out: 'verify-d1-provenance-latex.png' },
      { scene: 'd2', t: 0.5, out: 'verify-d2-thin-c3-stroke.png' },
      { scene: 'd3', t: 0.5, out: 'verify-d3-tall-r3-brackets.png' },
    ];

    await withBrowser(async (browser) => {
      for (const job of jobs) {
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('scene', job.scene);
        const page = await browser.page(u.toString());
        try {
          await page.seek(job.t);
          const buf = await page.png();
          assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${job.out}: valid PNG`);
          assert.equal(buf.readUInt32BE(16), 1920, `${job.out}: 1920px wide`);
          assert.equal(buf.readUInt32BE(20), 1080, `${job.out}: 1080px tall`);
          fs.writeFileSync(path.join(VERIFY_DIR, job.out), buf);
          assert.deepEqual(page.errors, [], `${job.out}: zero page/console errors`);

          const pr = await page.probe(job.t);
          const lintRep = await runLint(page, { comp: 'static', t: job.t, enforceGraphicFill: false });
          assert.equal(lintRep.checks.rawLatexInText, 0, `${job.out}: 0 rawLatexInText (${JSON.stringify(lintRep.fails)})`);
          assert.equal(lintRep.checks.rosePensOnly, 0, `${job.out}: 0 rosePensOnly (${JSON.stringify(lintRep.fails)})`);
          assert.equal(lintRep.checks.noCrossOrStrike, 0, `${job.out}: 0 noCrossOrStrike (${JSON.stringify(lintRep.fails)})`);
          assert.equal(lintRep.checks.rejectBracketClear, 0, `${job.out}: 0 rejectBracketClear (${JSON.stringify(lintRep.fails)})`);
          assert.equal(lintRep.checks.textOverlap, 0, `${job.out}: 0 textOverlap`);

          if (job.scene === 'd1') {
            assert.equal(pr.rawLatexInText.length, 0);
            const katexCount = await page.eval('document.querySelectorAll(".ink-layer-math .katex .mfrac").length');
            assert.ok(katexCount >= 2, `D1: stacked KaTeX fractions rendered in DOM (got ${katexCount})`);
            const d1GapOk = await page.eval(`(() => {
              const m = Array.from(document.querySelectorAll('.ink-layer-math .ink-math-item')).find((n) => n.textContent && n.textContent.includes('1') && n.textContent.includes('2') && !n.textContent.includes('='));
              const paths = Array.from(document.querySelectorAll('path[stroke-dasharray]'));
              if (!m || !paths.length) return { ok: false, reason: 'missing math or dashed path' };
              const r = m.getBoundingClientRect();
              const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.5;
              const last = paths[paths.length - 1];
              const pt = last.getPointAtLength(last.getTotalLength());
              return { ok: Math.hypot(pt.x - cx, pt.y - cy) >= 28, dist: Math.hypot(pt.x - cx, pt.y - cy) };
            })()`);
            assert.ok(d1GapOk && d1GapOk.ok, `D1: provenance dashed arc clears flying math token (${JSON.stringify(d1GapOk)})`);
          } else if (job.scene === 'd2') {
            const thinInfo = await page.eval(`(() => {
              const g = Array.from(document.querySelectorAll('[data-riso="duotone"]')).find((n) => Array.from(n.querySelectorAll('g[stroke], path[stroke]')).some((el) => (el.getAttribute('stroke') || '').toLowerCase() === '#3d1e7a'));
              const tr = g ? (g.getAttribute('transform') || '') : '';
              const m = /translate\\(([-\\d.]+)\\s+([-\\d.]+)\\)/.exec(tr);
              return { op: g ? Number(g.getAttribute('opacity')) : NaN, dx: m ? Number(m[1]) : NaN, dy: m ? Number(m[2]) : NaN };
            })()`);
            assert.ok(
              thinInfo && Number.isFinite(thinInfo.dx) && Number.isFinite(thinInfo.dy) && Number.isFinite(thinInfo.op)
              && thinInfo.dx > 0 && thinInfo.dy > 0 && thinInfo.op > 0
              && thinInfo.dx <= 1.5 && thinInfo.dy <= 1.2,
              `D2 Chrome: thin duotone offset scaled (${JSON.stringify(thinInfo)})`
            );
            assert.ok(thinInfo && thinInfo.op <= 0.52, `D2 Chrome: pastel c3 thin underOp restrained (${thinInfo.op})`);
            const paintedThin = pr.paintedItems.find((p) => p.id === 'thin-c3');
            assert.ok(paintedThin && paintedThin.underOp <= 0.52 && paintedThin.underColor.toLowerCase() === '#3d1e7a');
          } else if (job.scene === 'd3') {
            const b1 = pr.rejectedItems.find((r) => r.id === 'bloom-guess');
            const b2 = pr.rejectedItems.find((r) => r.id === 'pooledCard');
            assert.ok(b1 && b1.bracketBox.h >= 104 && b1.bracketBox.h / Math.max(1, b1.bracketBox.w) >= 6.0 && b1.placement !== 'left', `D3 bloom-guess tall & non-inline: ${JSON.stringify(b1)}`);
            assert.ok(b2 && b2.bracketBox.h >= 104 && b2.bracketBox.h / Math.max(1, b2.bracketBox.w) >= 6.0, `D3 pooledCard tall: ${JSON.stringify(b2)}`);
            assert.ok(b2.bracketBox.y + b2.bracketBox.h < 560, `D3 pooledCard bracket clears beams-bar at y=560 (got ${b2.bracketBox.y + b2.bracketBox.h})`);
            assert.equal(b2.placement, 'above', `D3 pooledCard note placed above card (got ${b2.placement})`);
            assert.ok(b2.noteBox && (b2.noteBox.y + b2.noteBox.h) <= b2.itemBox.y - 16, `D3 pooledCard note clears card/bar (${JSON.stringify(b2.noteBox)})`);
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

test('Sprint 6 Track B B1: Q-B Index Card (wrap/fit ladder/no overlap), F-C orphan adoption (pos/neg/spine/no-chain), and E-B2 Rose hue + checkEqAccentTable', async () => {
  const { Ink, dom, ctx } = loadV8Env();
  vm.runInContext(read('engine/micro.js'), ctx, { filename: 'engine/micro.js' });
  vm.runInContext(read('engine/fx.js'), ctx, { filename: 'engine/fx.js' });
  vm.runInContext(read('engine/video-stage.js'), ctx, { filename: 'engine/video-stage.js' });

  // 1. Q-B Index Card: balanced DP wrap, 23-word prompt >= 45px in <= 4 lines, zero truncation, ? non-overlap
  const longPrompt23 = 'When the sample size grows four times larger while the population spread stays fixed, what happens to the standard error of the mean?';
  assert.equal(longPrompt23.split(/\s+/).length, 23);

  function captureFxCalls(dark) {
    const calls = [];
    const S = {
      pal: Ink.palette(dark ? 'night' : 'rose'),
      g(o, fn) {
        if (typeof o === 'function') { fn = o; o = {}; }
        calls.push({ m: 'g', opts: { ...(o || {}) } });
        if (fn) fn(S);
      },
      focus(cfg) { calls.push({ m: 'focus', cfg: { ...(cfg || {}) } }); },
      poly(pts, opts) { calls.push({ m: 'poly', pts, opts: { ...(opts || {}) } }); },
      path(pts, opts) { calls.push({ m: 'path', pts, opts: { ...(opts || {}) } }); },
      dot(x, y, r, opts) { calls.push({ m: 'dot', x, y, r, opts: { ...(opts || {}) } }); },
      circle(x, y, r, opts) { calls.push({ m: 'circle', x, y, r, opts: { ...(opts || {}) } }); },
      label(x, y, str, opts) {
        const w = String(str).length * (opts?.size || 40) * 0.52;
        const h = (opts?.size || 40) * 1.1;
        const box = { x: opts?.anchor === 'start' ? x : x - w * 0.5, y: y - h * 0.5, w, h };
        calls.push({ m: 'label', x, y, str, opts: { ...(opts || {}) }, box });
        return box;
      },
    };
    return { S, calls };
  }

  for (const dark of [false, true]) {
    const rec = captureFxCalls(dark);
    const res23 = Ink.fx.ponder(rec.S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
      prompt: longPrompt23,
      u: 1.9,
      hold: 4.5,
      badgeC: 'c3',
    });
    assert.ok(res23.lines.length >= 2 && res23.lines.length <= 4, `23-word prompt fits in <=4 lines (${res23.lines.length})`);
    assert.ok(res23.fitSize >= 45, `23-word prompt renders at >= 45 px (got ${res23.fitSize})`);
    assert.equal(res23.lines.join(' '), longPrompt23, '23-word prompt never truncated');
    assert.ok(res23.A >= 0.999);
    const lbls = rec.calls.filter((c) => c.m === 'label');
    assert.equal(lbls.length, res23.lines.length);
    for (const lb of lbls) {
      assert.ok(lb.box.w <= res23.maxW + 1e-3, `line "${lb.str}" fits maxW=${res23.maxW}`);
      const qBox = res23.mark.box;
      const overlapsQ = qBox.x < lb.box.x + lb.box.w && qBox.x + qBox.w > lb.box.x
        && qBox.y < lb.box.y + lb.box.h && qBox.y + qBox.h > lb.box.y;
      assert.equal(overlapsQ, false, '? gutter mark never overlaps prompt line box');
    }
    const shadowPoly = rec.calls.find((c) => c.m === 'poly' && c.opts.w === 0 && c.opts.fc === (dark ? 'paper' : 'ink'));
    const cardPoly = rec.calls.find((c) => c.m === 'poly' && c.opts.w === 4 && c.opts.c === 'c1');
    assert.ok(shadowPoly && shadowPoly.pts.length > 6, 'L-shaped shadow sliver follows ragged card seam vertices');
    assert.ok(cardPoly && cardPoly.pts.length >= 36, 'card polygon has 36 ragged vertices');
    const thUn = (1.0 * Math.PI) / 180;
    const cu = Math.cos(thUn), su = Math.sin(thUn);
    const unrot = (pt) => [
      res23.cx + (pt[0] - res23.cx) * cu - (pt[1] - res23.cy) * su,
      res23.cy + (pt[0] - res23.cx) * su + (pt[1] - res23.cy) * cu,
    ];
    const distSeg = (p, a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
      return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    };
    const minDistBoundary = (p, poly) => {
      let best = Infinity;
      for (let i = 0; i < poly.length; i++) {
        best = Math.min(best, distSeg(p, poly[i], poly[(i + 1) % poly.length]));
      }
      return best;
    };
    const pip = (p, poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > p[1]) !== (yj > p[1])) && (p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    };
    const shUn = shadowPoly.pts.map(unrot);
    const cdUn = cardPoly.pts.map(unrot);
    for (const v of cdUn) {
      assert.equal(minDistBoundary(v, shUn) > 0.05 && pip(v, shUn), false, 'zero ragged card vertices poke inside shadow polygon');
    }
    for (const v of shUn) {
      assert.equal(minDistBoundary(v, cdUn) > 0.05 && pip(v, cdUn), false, 'zero shadow vertices lie strictly inside card polygon');
    }
    const dots = rec.calls.filter((c) => c.m === 'circle' && c.opts.c === (dark ? 'c4' : 'c1'));
    assert.equal(dots.length, 3, '3 dwell dots rendered');
    assert.equal(dots.filter((d) => d.opts.fill === 'solid').length, 1, 'at u=1.9/dwell~0.36, 1st dwell dot filled');

    const recShort = captureFxCalls(dark);
    const resShort = Ink.fx.ponder(recShort.S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
      prompt: 'Which side wins?',
    });
    assert.deepEqual(Array.from(resShort.lines), ['Which side wins?']);
    assert.equal(resShort.fitSize, dark ? 58 : 60);
    assert.equal(resShort.A, 1, 'standalone Ink.fx.ponder(..., p=1) renders at peak A=1');
    const shShort = recShort.calls.find((c) => c.m === 'poly' && c.opts.w === 0 && c.opts.fc === (dark ? 'paper' : 'ink'));
    const cdShort = recShort.calls.find((c) => c.m === 'poly' && c.opts.w === 4 && c.opts.c === 'c1');
    const shShortUn = shShort.pts.map((pt) => [
      resShort.cx + (pt[0] - resShort.cx) * cu - (pt[1] - resShort.cy) * su,
      resShort.cy + (pt[0] - resShort.cx) * su + (pt[1] - resShort.cy) * cu,
    ]);
    const cdShortUn = cdShort.pts.map((pt) => [
      resShort.cx + (pt[0] - resShort.cx) * cu - (pt[1] - resShort.cy) * su,
      resShort.cy + (pt[0] - resShort.cx) * su + (pt[1] - resShort.cy) * cu,
    ]);
    for (const v of cdShortUn) {
      assert.equal(minDistBoundary(v, shShortUn) > 0.05 && pip(v, shShortUn), false, 'short card: zero bottom/right vertices poke into shadow polygon');
    }
  }

  // 1b. L1-M3: Tight target (<520px), unbreakable long word, and 1-word prompt never overflow maxW
  {
    const recTight = captureFxCalls(false);
    const resLong = Ink.fx.ponder(recTight.S, { box: { x: 200, y: 200, w: 540, h: 420 } }, 1.0, {
      prompt: 'What is the antidisestablishmentarianism example?',
    });
    assert.equal(resLong.maxW, 260, '540px target computes maxW=260');
    const lblsLong = recTight.calls.filter((c) => c.m === 'label');
    assert.ok(lblsLong.length >= 2, 'long word wraps across multiple lines');
    for (const lb of lblsLong) {
      assert.ok(lb.box.w <= resLong.maxW + 1e-3, `line "${lb.str}" (${lb.box.w.toFixed(1)}) <= maxW (${resLong.maxW})`);
    }
    assert.ok(resLong.card.w <= 540, `card width ${resLong.card.w} fits within 540px target`);

    const recOne = captureFxCalls(false);
    const resOne = Ink.fx.ponder(recOne.S, { box: { x: 200, y: 200, w: 540, h: 420 } }, 1.0, {
      prompt: 'antidisestablishmentarianism',
    });
    for (const lb of recOne.calls.filter((c) => c.m === 'label')) {
      assert.ok(lb.box.w <= resOne.maxW + 1e-3, `1-word prompt line "${lb.str}" <= maxW (${resOne.maxW})`);
    }

    const recSub520 = captureFxCalls(false);
    const resSub520 = Ink.fx.ponder(recSub520.S, { box: { x: 200, y: 200, w: 440, h: 320 } }, 1.0, {
      prompt: 'Short tight card?',
    });
    assert.equal(resSub520.maxW, 160, '440px target honors locked maxW formula (440 - 80 - 200 = 160) without 240px floor');
    for (const lb of recSub520.calls.filter((c) => c.m === 'label')) {
      assert.ok(lb.box.w <= resSub520.maxW + 1e-3, `narrow <520px line "${lb.str}" <= 160`);
    }
    assert.ok(resSub520.card.w <= 440, `narrow <520px card (${resSub520.card.w}) fits within target 440`);
  }

  // 2. F-C per-part orphan-label adoption (positive + negative cases)
  Ink.scene({
    id: 's6-fc-adoption',
    dur: 2,
    draw(S) {
      // Part A: live rect + unkeyed text & island labels within reach, plus unlit neighbour & cross-part & spine & chained label
      S.g({ _partTag: 'partA' }, () => {
        S.rect(200, 260, 120, 80, { c: 'c3', fc: 'c3', fill: 'crayon', live: 1, _focusGroup: 'sw:on' });
        S.label(260, 380, 'on', { size: 40, c: 'ink' });
        S.label(260, 210, 'bit α', { size: 40, c: 'ink' }); // KaTeX island orphan (type:'math', isLab:true)
        // Chained second orphan near "on" label (y=380), far from rect (y=260..340, gap to 475 is 135 > 1.5*40=60, aligned ext 2.5*40=100 < 135)
        S.label(260, 480, 'chained-should-stay-dim', { size: 40, c: 'ink' });

        // Unlit keyed mark in same part -> its orphan stays dim ("3" / "off")
        S.rect(620, 260, 120, 80, { c: 'c1', fc: 'c1', fill: 'crayon', live: 0, _focusGroup: 'sw:off' });
        S.label(680, 380, 'off', { size: 40, c: 'ink' });
        S.label(680, 215, '3', { size: 40, c: 'ink' });

        // Spine exclusion: long thin live rail (h <= 14, w >= 3*max(labelW,60)) must NOT adopt nearby orphan
        S.rect(200, 680, 1400, 10, { c: 'c2', fc: 'c2', fill: 'solid', live: 1, _focusGroup: 'rail:main' });
        S.label(500, 725, 'spine-orphan', { size: 40, c: 'ink' });
      });
      // Part B: orphan sitting close to Part A's live mark but tagged with different _partTag -> stays dim
      S.g({ _partTag: 'partB' }, () => {
        S.label(380, 300, 'cross-part-80%', { size: 40, c: 'ink' });
      });
    },
  });
  const fcRoot = dom.makeEl('div');
  const fcCtrl = Ink.mount(fcRoot, { scene: 's6-fc-adoption', look: 'plate', pal: 'rose', t: 0.5 });
  const fcProbe = fcCtrl.probe(0.5);
  const byLowerStr = (s) => fcProbe.items.find((it) => String(it.str || '').toLowerCase() === s);
  const fcOn = byLowerStr('on');
  const fcIsland = byLowerStr('bit α');
  const fcChain = byLowerStr('chained-should-stay-dim');
  const fcOff = byLowerStr('off');
  const fcThree = byLowerStr('3');
  const fcSpine = byLowerStr('spine-orphan');
  const fcCross = byLowerStr('cross-part-80%');
  assert.ok(fcOn && fcOn.live > 0.9 && fcOn.fcAdopted === true && !fcOn.spotDimmed, '"on" label adopts live keyed mark');
  assert.ok(fcIsland && fcIsland.live > 0.9 && fcIsland.fcAdopted === true && fcIsland.hasKatexIslands, 'KaTeX island label "bit α" adopts live keyed mark');
  assert.ok(fcChain && (fcChain.live || 0) <= 0.05 && fcChain.spotDimmed === true && !fcChain.fcAdopted, 'never chains from adopted label');
  assert.ok(fcOff && (fcOff.live || 0) <= 0.05 && fcOff.spotDimmed === true, 'unlit mark neighbour "off" stays dim');
  assert.ok(fcThree && (fcThree.live || 0) <= 0.05 && fcThree.spotDimmed === true, 'unlit mark neighbour "3" stays dim');
  assert.ok(fcSpine && (fcSpine.live || 0) <= 0.05 && fcSpine.spotDimmed === true, 'long thin spine rail does not adopt orphan');
  assert.ok(fcCross && (fcCross.live || 0) <= 0.05 && fcCross.spotDimmed === true, 'cross-_partTag orphan stays dim');
  fcCtrl.destroy();

  // 3. E-B2 Rose table + checkEqAccentTable pass/fail assertions
  assert.deepEqual({ ...Ink.riso.ROSE_EQ_ACCENTS }, {
    c1: '#6A4BA8',
    c2: '#C2187E',
    c3: '#6A4BA8',
    c4: '#C2187E',
    none: '#6A4BA8',
  });
  const rosePal = Ink.palette('rose');
  const nightPal = Ink.palette('night');
  assert.equal(Ink.riso.eqAccentFor(rosePal, 'c1'), '#6A4BA8');
  assert.equal(Ink.riso.eqAccentFor(rosePal, 'c2'), '#C2187E');
  assert.equal(Ink.riso.eqAccentFor(rosePal, 'c3'), '#6A4BA8');
  assert.equal(Ink.riso.eqAccentFor(rosePal, 'c4'), '#C2187E');
  assert.equal(Ink.riso.eqAccentFor(rosePal, 'none'), '#6A4BA8');
  assert.equal(Ink.riso.eqAccentFor(nightPal, 'c2'), null);

  const okTable = checkEqAccentTable();
  assert.equal(okTable.pass, true, `default Rose eqAccents passes checkEqAccentTable (${JSON.stringify(okTable.violations)})`);
  const badHotPink = checkEqAccentTable({ rose: { ...rosePal, eqAccents: { c2: '#FF5FA2' } } });
  assert.equal(badHotPink.pass, false, '#FF5FA2 fails paper contrast < 3.0');
  assert.ok(badHotPink.violations.some((v) => v.hex === '#ff5fa2' && v.paperContrast < 3.0));
  const badDeepViolet = checkEqAccentTable({ rose: { ...rosePal, eqAccents: { c3: '#3D1E7A' } } });
  assert.equal(badDeepViolet.pass, false, '#3D1E7A fails mathInk contrast < 2.0');
  assert.ok(badDeepViolet.violations.some((v) => v.hex === '#3d1e7a' && v.mathInkContrast < 2.0));
  const badOffPal = checkEqAccentTable({ rose: { ...rosePal, eqAccents: { c1: '#00AA55' } } });
  assert.equal(badOffPal.pass, false, 'off-palette hex rejected');
  assert.ok(badOffPal.violations.some((v) => v.inPalette === false));

  // 4. Headless Chromium verification of E-B2 computed CSS colors + F-C real-DOM adoption + Q-B card lint
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-s6-b1-'));
  try {
    const readUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlPath = path.join(tmpDir, 's6-b1-verify.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${readUrl('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${readUrl('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${readUrl('engine/type.css')}">
<style>html,body,#stage-root{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;position:relative;}</style>
<script src="${readUrl('engine/vendor/katex/katex.min.js')}"></script>
<script src="${readUrl('engine/tokens.js')}"></script>
<script src="${readUrl('engine/riso.js')}"></script>
<script src="${readUrl('engine/looks.js')}"></script>
<script src="${readUrl('engine/ink.js')}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var Q = new URLSearchParams(location.search);
  var pal = Q.get('pal') || 'rose';
  var twin = Q.get('twin') || 'c3';
  Ink.scene({
    id: 's6-eb2-chrome',
    dur: 2,
    static: true,
    draw: function (S) {
      S.plotBox(140, 140, 1640, 800);
      if (twin !== 'none') {
        S.g({ _partTag: 'glasses' }, function () {
          S.rect(240, 280, 260, 200, { c: twin, fc: twin, fill: 'crayon', live: 1, _focusGroup: 'glasses:hops' });
          S.label(370, 540, 'half-life', { size: 42, c: 'ink' });
          S.rect(240, 620, 260, 160, { c: 'c1', fc: 'c1', fill: 'crayon', live: 0, _focusGroup: 'glasses:rest' });
          S.label(370, 830, '80%', { size: 42, c: 'ink' });
        });
      }
      S.g({ _partTag: 'eq' }, function () {
        S.math(1120, 440, 'C_1 = C_0 \\\\cdot \\\\focus{half}{\\\\tfrac{1}{2}}', {
          size: 84,
          c: 'mathInk',
          focusWeights: { half: 1 },
          live: 1,
        });
      });
    },
  });
  window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
    scene: 's6-eb2-chrome', look: 'plate', pal: pal, t: 0.5, ui: false, clipToPlate: true,
  });
})();
</script>
</body>
</html>`, 'utf8');

    await withBrowser(async (browser) => {
      const cases = [
        { pal: 'rose', twin: 'c3', expHex: '#6a4ba8', expRgb: 'rgb(106, 75, 168)' },
        { pal: 'rose', twin: 'c2', expHex: '#c2187e', expRgb: 'rgb(194, 24, 126)' },
        { pal: 'rose', twin: 'none', expHex: '#6a4ba8', expRgb: 'rgb(106, 75, 168)' },
        { pal: 'night', twin: 'c2', expHex: null, expRgb: null },
      ];
      for (const cs of cases) {
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('pal', cs.pal);
        u.searchParams.set('twin', cs.twin);
        const page = await browser.page(u.toString());
        try {
          await page.seek(0.5);
          const info = await page.eval(`(() => {
            const m = document.querySelector('.ink-layer-math > .ink-math-item:not(.ink-lab-item)');
            const lv = m ? m.querySelector('.ink-math-lv.ink-lvw-1000') : null;
            const inner = lv ? (lv.querySelector('.mord') || lv) : null;
            return {
              attr: m ? m.getAttribute('data-eq-accent') : null,
              lvColor: lv ? getComputedStyle(lv).color : null,
              innerColor: inner ? getComputedStyle(inner).color : null,
              probe: Ink.probe(0.5),
            };
          })()`);
          assert.deepEqual(page.errors, [], `${cs.pal}/${cs.twin}: zero console errors`);
          assert.equal(info.probe.twinTok, cs.twin);
          assert.equal(info.probe.eqAccentHex ? info.probe.eqAccentHex.toLowerCase() : null, cs.expHex);
          if (cs.expHex) {
            assert.equal(info.attr && info.attr.toLowerCase(), cs.expHex, `${cs.pal}/${cs.twin}: data-eq-accent matches`);
            assert.equal(info.lvColor, cs.expRgb, `${cs.pal}/${cs.twin}: lit span computes to ${cs.expRgb}`);
            assert.equal(info.innerColor, cs.expRgb, `${cs.pal}/${cs.twin}: lit descendant computes to ${cs.expRgb}`);
            if (cs.twin !== 'none') {
              const adopted = info.probe.items.find((it) => String(it.str || '').toLowerCase() === 'half-life');
              const dimNeighbour = info.probe.items.find((it) => String(it.str || '').toLowerCase() === '80%');
              assert.ok(adopted && adopted.live > 0.9 && adopted.fcAdopted === true, 'Chrome F-C adopted half-life');
              assert.ok(dimNeighbour && (dimNeighbour.live || 0) <= 0.05 && dimNeighbour.spotDimmed === true, 'Chrome F-C kept 80% dim');
            }
          } else {
            assert.equal(info.attr, null, 'Night: no data-eq-accent set');
            assert.notEqual(info.lvColor, 'rgb(194, 24, 126)', 'Night: unchanged from Rose accent');
          }
          const rep = await runLint(page, { comp: 'static', t: 0.5, enforceGraphicFill: false });
          assert.equal(rep.checks.rosePensOnly, 0, `${cs.pal}/${cs.twin}: rosePensOnly=0 (${JSON.stringify(rep.fails)})`);
          assert.equal(rep.checks.eqAccentTable, 0, `${cs.pal}/${cs.twin}: eqAccentTable=0`);
        } finally {
          await page.close();
        }
      }
    }, { maxBrowsers: 3 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Sprint 6 Final R2 Regressions: F-C 2px fixed tie-break, E-B2 large-area twin vote & Rose-only scope, mixed SVG path Part 2b, and Bloom Night s04.a R3 layout', () => {
  const { Ink, dom } = loadV8Env();

  // 1. L1-M4: Exact 3-mark 2px tie-break (20, 21.5, 23 px) must NOT transitively drift to 23px lit mark
  Ink.scene({
    id: 's6-fc-no-drift',
    dur: 1,
    draw(S) {
      S.g({ _partTag: 'p1' }, () => {
        S.label(400, 300, 'ok', { size: 40, anchor: 'start', preserveCase: true, c: 'ink' }); // box y: 281.6..318.4, x: 400..~448
        S.rect(360, 338.4, 200, 100, { c: 'c1', fc: 'c1', fill: 'crayon', live: 0, _focusGroup: 'g:m1' }); // gap=20.0, area=20000
        S.rect(360, 339.9, 150, 60, { c: 'c1', fc: 'c1', fill: 'crayon', live: 0, _focusGroup: 'g:m2' });  // gap=21.5, area=9000
        S.rect(360, 341.4, 120, 40, { c: 'c2', fc: 'c2', fill: 'crayon', live: 1, _focusGroup: 'g:m3' });  // gap=23.0, area=4800
      });
    },
  });
  const rTie = dom.makeEl('div');
  const cTie = Ink.mount(rTie, { scene: 's6-fc-no-drift', look: 'plate', pal: 'rose', t: 0.5 });
  const prTie = cTie.probe(0.5);
  const okLbl = prTie.items.find((it) => String(it.str || '').toLowerCase() === 'ok');
  assert.ok(okLbl && (okLbl.live || 0) <= 0.05 && okLbl.spotDimmed === true && !okLbl.fcAdopted, '23px lit mark does NOT transitively hijack from 20px unlit mark');
  cTie.destroy();

  // 2. L1-M5: E-B2 large-area (>MAX_GLOW_BOX_AREA) live c2 crayon beats small live c3 circle; custom light palette does NOT inherit Rose accents
  Ink.scene({
    id: 's6-eb2-large-area',
    dur: 1,
    draw(S) {
      S.g({ _partTag: 'fig' }, () => {
        S.rect(180, 180, 520, 360, { c: 'c2', fc: 'c2', fill: 'crayon', live: 1, _focusGroup: 'fig:big' }); // 187,200 px^2 > MAX_GLOW_BOX_AREA
        S.circle(1300, 620, 12, { c: 'c3', fc: 'c3', fill: 'solid', live: 1, _focusGroup: 'fig:dot' });     // 576 px^2
      });
      S.g({ _partTag: 'eq' }, () => {
        S.math(1120, 340, 'C_1 = \\lv{\\tfrac{1}{2}}', { size: 72, c: 'mathInk', live: 1 });
      });
    },
  });
  const rLarge = dom.makeEl('div');
  const cLarge = Ink.mount(rLarge, { scene: 's6-eb2-large-area', look: 'plate', pal: 'rose', t: 0.5 });
  const prLarge = cLarge.probe(0.5);
  assert.equal(prLarge.twinTok, 'c2', 'large >MAX_GLOW_BOX_AREA c2 rect wins E-B2 twin vote over small c3 circle');
  assert.equal(prLarge.eqAccentHex?.toLowerCase(), '#c2187e');
  cLarge.destroy();

  const customLightPal = {
    id: 'custom-light',
    name: 'custom-light',
    dark: false,
    paper: '#FFFFFF',
    paper2: '#F2F4F8',
    ink: '#111111',
    mathInk: '#6A4BA8',
    mute: '#666666',
    c1: '#0055AA',
    c2: '#CC3300',
    c3: '#008855',
    c4: '#AA6600',
  };
  assert.equal(Ink.riso.eqAccentFor(customLightPal, 'c2'), null, 'eqAccentFor returns null for unrelated custom light palette');
  Ink.palette(customLightPal);
  const rCust = dom.makeEl('div');
  const cCust = Ink.mount(rCust, { scene: 's6-eb2-large-area', look: 'plate', pal: 'custom-light', t: 0.5 });
  const prCust = cCust.probe(0.5);
  assert.equal(prCust.eqAccentHex, null, 'custom light palette scene has eqAccentHex=null (never leaks Rose accents)');
  const mlCust = rCust.children[0].children[2].children[1].children[1];
  const eqNodeCust = mlCust.children.find((n) => n.classList && n.classList.contains('ink-has-lv'));
  assert.equal(eqNodeCust?.getAttribute('data-eq-accent'), null, 'custom light palette math node omits data-eq-accent');
  cCust.destroy();

  // 3. L1-M7: Mixed curved + straight SVG path string retains provably straight bisecting segment for Part 2b
  Ink.scene({
    id: 's6-mixed-path-part2b',
    dur: 1,
    draw(S) {
      S.circle(300, 470, 42, { id: 'stone-mixed', c: 'ink', fc: 'c1', fill: 'crayon', w: 3 });
      S.path('M230 470 L370 470 M500 500 Q530 520 560 500', { c: 'c3', w: 4 });
    },
  });
  const rMix = dom.makeEl('div');
  const cMix = Ink.mount(rMix, { scene: 's6-mixed-path-part2b', look: 'plate', pal: 'rose', t: 0.5 });
  const prMix = cMix.probe(0.5);
  const csMix = checkNoCrossOrStrike(prMix);
  assert.equal(csMix.pass, false, 'mixed straight + curved SVG path still catches straight bisection over circle at (300, 470)');
  assert.ok(csMix.violations.some((v) => v.kind === 'hand-drawn-strike-shape'));
  cMix.destroy();

  // 4. L2-M1: Bloom Night s04.a exact geometry places "never added" non-inline below "ant is in?" and centers >=104px bracket
  Ink.scene({
    id: 's6-bloom-night-s04a-layout',
    dur: 1,
    draw(S) {
      S.label(1520, 196, 'maybe', { size: 72, c: 'c2', font: 'labelVideo', preserveCase: true });
      S.label(1690, 296, 'ant is in?', {
        id: 'guess', size: 48, c: 'mathInk', font: 'labelVideo', preserveCase: true,
        rejected: 1, rejectNote: 'never added',
      });
      S.label(1640, 432, '3 of 8 lit', { size: 52, c: 'c2', font: 'labelVideo', preserveCase: true });
    },
  });
  const rBloom = dom.makeEl('div');
  const cBloom = Ink.mount(rBloom, { scene: 's6-bloom-night-s04a-layout', look: 'plate', pal: 'night', t: 0.5 });
  const prBloom = cBloom.probe(0.5);
  const guessRej = prBloom.rejectedItems.find((r) => r.id === 'guess');
  assert.ok(guessRej, 'Bloom Night guess rejection recorded');
  assert.equal(guessRej.placement, 'below', `never added sits cleanly below ant is in?, not inline left (got ${guessRej.placement})`);
  assert.ok(guessRej.bracketBox.h >= 104, `bracket height >= 104px (got ${guessRej.bracketBox.h})`);
  const brMidY = guessRej.bracketBox.y + guessRej.bracketBox.h * 0.5;
  const ibMidY = guessRej.itemBox.y + guessRej.itemBox.h * 0.5;
  assert.ok(Math.abs(brMidY - ibMidY) <= 22, `bracket centered within obstacle-free band near ant is in? center (drift=${Math.abs(brMidY - ibMidY).toFixed(1)}px)`);
  assert.equal(checkRejectBracketClear(prBloom).pass, true, `Bloom Night R3 layout passes checkRejectBracketClear: ${JSON.stringify(checkRejectBracketClear(prBloom).violations)}`);
  cBloom.destroy();
});

test('Sprint 6 Q-B Safe-Plate Clamping: low-bottom & edge targets clamp card + (12, 16) shadow & dwell dots inside [96..1824] x [92..984], centered targets unchanged', () => {
  const { Ink, ctx } = loadV8Env();
  vm.runInContext(read('engine/micro.js'), ctx, { filename: 'engine/micro.js' });
  vm.runInContext(read('engine/fx.js'), ctx, { filename: 'engine/fx.js' });

  function captureFxCalls(dark, dims) {
    const calls = [];
    const S = {
      pal: Ink.palette(dark ? 'night' : 'rose'),
      ...(dims ? { W: dims.W, H: dims.H } : {}),
      g(o, fn) {
        if (typeof o === 'function') { fn = o; o = {}; }
        calls.push({ m: 'g', opts: { ...(o || {}) } });
        if (fn) fn(S);
      },
      focus(cfg) { calls.push({ m: 'focus', cfg: { ...(cfg || {}) } }); },
      poly(pts, opts) { calls.push({ m: 'poly', pts, opts: { ...(opts || {}) } }); },
      path(pts, opts) { calls.push({ m: 'path', pts, opts: { ...(opts || {}) } }); },
      dot(x, y, r, opts) { calls.push({ m: 'dot', x, y, r, opts: { ...(opts || {}) } }); },
      circle(x, y, r, opts) { calls.push({ m: 'circle', x, y, r, opts: { ...(opts || {}) } }); },
      label(x, y, str, opts) {
        const w = String(str).length * (opts?.size || 40) * 0.52;
        const h = (opts?.size || 40) * 1.1;
        const box = { x: opts?.anchor === 'start' ? x : x - w * 0.5, y: y - h * 0.5, w, h };
        calls.push({ m: 'label', x, y, str, opts: { ...(opts || {}) }, box });
        return box;
      },
    };
    return { S, calls };
  }

  const thUn = (1.0 * Math.PI) / 180;
  const cu = Math.cos(thUn);
  const su = Math.sin(thUn);
  const unrot = (pt, cx, cy) => [
    cx + (pt[0] - cx) * cu - (pt[1] - cy) * su,
    cy + (pt[0] - cx) * su + (pt[1] - cy) * cu,
  ];

  const edgeCases = [
    {
      name: 'low-bottom banner multi-line',
      box: { x: 260, y: 840, w: 1400, h: 120 },
      prompt: 'If Alice and Bob only shout their mixes in public, how can they end up with the same secret?',
      check: (res) => {
        assert.ok(res.cy < 900, `low-bottom multi-line clamped upward (cy=${res.cy})`);
        assert.equal(res.cx, 960, 'low-bottom banner stays horizontally centered at 960');
      },
    },
    {
      name: 'low-bottom banner short 1-line',
      box: { x: 260, y: 840, w: 1400, h: 120 },
      prompt: 'What stays hidden?',
      check: (res) => {
        assert.ok(res.cy < 900, `low-bottom short clamped upward (cy=${res.cy})`);
        assert.equal(res.cx, 960, 'low-bottom short banner stays horizontally centered at 960');
      },
    },
    {
      name: 'top edge target',
      box: { x: 260, y: 20, w: 1400, h: 100 },
      prompt: 'Why does this top rule hold?',
      check: (res) => {
        assert.equal(res.card.y, 92, 'top edge card clamps cleanly to safeY0=92');
        assert.ok(res.cy > 70, `top edge center shifts down (cy=${res.cy})`);
      },
    },
    {
      name: 'left edge target',
      box: { x: 20, y: 420, w: 540, h: 200 },
      prompt: 'What shifts on the left?',
      check: (res) => {
        assert.equal(res.card.x, 96, 'left edge card clamps cleanly to safeX0=96');
        assert.ok(res.cx > 290, `left edge center shifts right (cx=${res.cx})`);
      },
    },
    {
      name: 'right edge target',
      box: { x: 1420, y: 420, w: 480, h: 200 },
      prompt: 'What shifts on the right?',
      check: (res) => {
        assert.ok(Math.abs((res.card.x + res.card.w + 16) - 1824) < 1e-9, `right edge shadow margin clamps to 1824 (got ${res.card.x + res.card.w + 16})`);
        assert.ok(res.cx < 1660, `right edge center shifts left (cx=${res.cx})`);
      },
    },
    {
      name: 'bottom-right corner target',
      box: { x: 1380, y: 840, w: 520, h: 140 },
      prompt: 'Can both edges clamp cleanly together?',
      check: (res) => {
        assert.ok(res.cx < 1640, `bottom-right corner X clamped left (cx=${res.cx})`);
        assert.ok(res.cy < 910, `bottom-right corner Y clamped up (cy=${res.cy})`);
      },
    },
  ];

  for (const dark of [false, true]) {
    for (const tc of edgeCases) {
      const rec = captureFxCalls(dark);
      const res = Ink.fx.ponder(rec.S, { box: tc.box }, 1.0, {
        prompt: tc.prompt,
        u: 1.9,
        hold: 4.5,
      });
      tc.check(res);

      assert.ok(res.card.x >= 96, `${tc.name} (${dark ? 'night' : 'rose'}): card.x >= 96 (got ${res.card.x})`);
      assert.ok(res.card.y >= 92, `${tc.name} (${dark ? 'night' : 'rose'}): card.y >= 92 (got ${res.card.y})`);
      assert.ok(res.card.x + res.card.w + 12 <= 1824, `${tc.name} (${dark ? 'night' : 'rose'}): card + 12 shadow <= 1824 (got ${res.card.x + res.card.w + 12})`);
      assert.ok(res.card.y + res.card.h + 16 <= 984, `${tc.name} (${dark ? 'night' : 'rose'}): card + 16 shadow <= 984 (got ${res.card.y + res.card.h + 16})`);
      assert.ok(Math.abs(res.cx - (res.card.x + res.card.w * 0.5)) < 1e-9, `${tc.name}: cx matches clamped card center`);
      assert.ok(Math.abs(res.cy - (res.card.y + res.card.h * 0.5)) < 1e-9, `${tc.name}: cy matches clamped card center`);

      const cardPoly = rec.calls.find((c) => c.m === 'poly' && c.opts.w === 4 && c.opts.c === 'c1');
      const shadowPoly = rec.calls.find((c) => c.m === 'poly' && c.opts.w === 0 && c.opts.fc === (dark ? 'paper' : 'ink'));
      assert.ok(cardPoly && shadowPoly, `${tc.name}: card and shadow polygons rendered`);

      const cardXs = cardPoly.pts.map((pt) => pt[0]);
      const cardYs = cardPoly.pts.map((pt) => pt[1]);
      assert.ok(Math.abs((Math.min(...cardXs) + Math.max(...cardXs)) * 0.5 - res.cx) < 4, `${tc.name}: rotated card X center aligns with clamped cx`);
      assert.ok(Math.abs((Math.min(...cardYs) + Math.max(...cardYs)) * 0.5 - res.cy) < 4, `${tc.name}: rotated card Y center aligns with clamped cy`);

      for (const poly of [cardPoly.pts, shadowPoly.pts]) {
        for (const pt of poly) {
          assert.ok(pt[0] >= 68 && pt[0] <= 1852, `${tc.name}: rotated vertex x=${pt[0].toFixed(2)} inside lint safe [68..1852]`);
          assert.ok(pt[1] >= 68 && pt[1] <= 1012, `${tc.name}: rotated vertex y=${pt[1].toFixed(2)} inside lint safe [68..1012]`);
          assert.ok(pt[0] >= 56 && pt[0] <= 1864 && pt[1] >= 56 && pt[1] <= 1024, `${tc.name}: rotated vertex inside plate [56..1864] x [56..1024]`);
        }
      }

      const shUn = shadowPoly.pts.map((pt) => unrot(pt, res.cx, res.cy));
      const shMaxX = Math.max(...shUn.map((pt) => pt[0]));
      const shMaxY = Math.max(...shUn.map((pt) => pt[1]));
      assert.ok(Math.abs(shMaxX - (res.card.x + res.card.w + 12)) < 1e-6, `${tc.name}: unrotated shadow right matches card+12`);
      assert.ok(Math.abs(shMaxY - (res.card.y + res.card.h + 16)) < 1e-6, `${tc.name}: unrotated shadow bottom matches card+16`);
      assert.ok(shMaxX <= 1824 + 1e-6 && shMaxY <= 984 + 1e-6, `${tc.name}: unrotated shadow within safeX1=1824, safeY1=984`);

      const dots = rec.calls.filter((c) => c.m === 'circle' && c.opts.c === (dark ? 'c4' : 'c1'));
      assert.equal(dots.length, 3, `${tc.name}: 3 dwell dots rendered`);
      for (const d of dots) {
        assert.ok(d.x - d.r >= res.card.x && d.x + d.r <= res.card.x + res.card.w, `${tc.name}: dwell dot X inside card`);
        assert.ok(d.y - d.r >= res.card.y && d.y + d.r <= res.card.y + res.card.h, `${tc.name}: dwell dot Y inside card`);
        assert.ok(d.x - d.r >= 96 && d.x + d.r <= 1824 && d.y - d.r >= 92 && d.y + d.r <= 984, `${tc.name}: dwell dot inside safe plate [96..1824] x [92..984]`);
      }

      const lbls = rec.calls.filter((c) => c.m === 'label');
      assert.ok(lbls.length >= 1, `${tc.name}: prompt labels rendered`);
      for (const lb of lbls) {
        assert.ok(lb.box.x >= res.card.x && lb.box.x + lb.box.w <= res.card.x + res.card.w, `${tc.name}: label X inside card`);
        assert.ok(lb.box.y >= res.card.y && lb.box.y + lb.box.h <= res.card.y + res.card.h, `${tc.name}: label Y inside card`);
        assert.ok(lb.box.x >= 96 && lb.box.x + lb.box.w <= 1824 && lb.box.y >= 92 && lb.box.y + lb.box.h <= 984, `${tc.name}: label inside safe plate`);
      }
    }

    const longPrompt23 = 'When the sample size grows four times larger while the population spread stays fixed, what happens to the standard error of the mean?';
    for (const pText of ['Which side wins?', longPrompt23]) {
      const recCentered = captureFxCalls(dark);
      const resCentered = Ink.fx.ponder(recCentered.S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
        prompt: pText,
        u: 1.9,
        hold: 4.5,
      });
      assert.equal(resCentered.cx, 960, `centered target keeps exact cx=960 (${dark ? 'night' : 'rose'})`);
      assert.equal(resCentered.cy, 540, `centered target keeps exact cy=540 (${dark ? 'night' : 'rose'})`);
      assert.equal(resCentered.card.x, 960 - resCentered.card.w * 0.5, 'centered card.x unchanged');
      assert.equal(resCentered.card.y, 540 - resCentered.card.h * 0.5, 'centered card.y unchanged');
    }
  }

  const recCustom = captureFxCalls(false, { W: 1280, H: 720 });
  const resCustom = Ink.fx.ponder(recCustom.S, { box: { x: 100, y: 600, w: 1080, h: 100 } }, 1.0, {
    prompt: 'Does custom stage height clamp cleanly?',
    u: 1.9,
    hold: 4.5,
  });
  assert.ok(resCustom.card.x >= 96 && resCustom.card.y >= 92, 'custom stage: card top-left >= safeX0/safeY0');
  assert.ok(resCustom.card.x + resCustom.card.w + 12 <= 1280 - 96, 'custom stage: card + 12 shadow <= 1280 - 96');
  assert.ok(resCustom.card.y + resCustom.card.h + 16 <= 720 - 96, 'custom stage: card + 16 shadow <= 720 - 96');
});

test('Sprint 6 Q-B Exclusive Focus (VM DOM + Real Chromium Rose & Night): dims live/dim:false/KaTeX/siblings without double-dim, S2-blurs Rose bg, keeps card crisp on top & passes runLint', async () => {
  // 1. VM DOM verification across Rose & Night (previously live:1 circle, dim:false label, KaTeX \lv eq, already-dimmed sibling)
  const { Ink, dom, ctx } = loadV8Env();
  vm.runInContext(read('engine/micro.js'), ctx, { filename: 'engine/micro.js' });
  vm.runInContext(read('engine/fx.js'), ctx, { filename: 'engine/fx.js' });

  Ink.scene({
    id: 'qb-exclusive-vm',
    dur: 4.5,
    draw(S, t) {
      S.plotBox(140, 140, 1640, 800);
      S.circle(320, 320, 72, { id: 'liveCirc', c: 'c2', fill: 'crayon', live: 1 });
      S.bar(220, 480, 260, 44, 0.72, { id: 'liveBar', c: 'c3', live: 1 });
      S.text(350, 560, 'Exempt label', { id: 'exemptLbl', size: 46, c: 'c1', dim: false });
      S.text(1240, 420, 'Already dim', { id: 'dimSib', size: 44, c: 'c4', live: 0 });
      S.math(1240, 290, 'L(w) = \\lv{\\eta} + x', { id: 'eqBg', size: 78, live: 1 });
      Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
        prompt: 'Which term stays lit?',
        u: t,
        hold: 4.5,
      });
    },
  });

  for (const pal of ['rose', 'night']) {
    const expectedDim = pal === 'night' ? 0.42 : Ink.riso.ROSE_FOCUS.dim;
    const root = dom.makeEl('div');
    const ctrl = Ink.mount(root, { scene: 'qb-exclusive-vm', look: 'plate', pal, t: 1.9 });
    const pr = ctrl.probe(1.9);

    assert.ok(pr.thinkCard && pr.thinkCard.active === true, `${pal}: probe.thinkCard active`);
    assert.equal(pr.thinkCard.A, 1, `${pal}: thinkCard.A === 1 at u=1.9`);
    assert.equal(pr.thinkCard.dimK, 1, `${pal}: thinkCard.dimK === 1 at u=1.9`);
    assert.equal(pr.focusBlurs.length, 0, `${pal}: zero disallowed focusBlurs`);
    assert.equal(checkThinkCardUnfocused(pr).pass, true, `${pal}: checkThinkCardUnfocused passes (${JSON.stringify(checkThinkCardUnfocused(pr).violations)})`);

    const exemptItem = pr.items.find((it) => it.id === 'exemptLbl');
    const dimSibItem = pr.items.find((it) => it.id === 'dimSib');
    const eqItem = pr.items.find((it) => it.id === 'eqBg');
    const liveCircItem = pr.paintedItems.find((it) => it.id === 'liveCirc');
    const liveBarItem = pr.paintedItems.find((it) => it.id === 'liveBar');
    const cardLbl = pr.items.find((it) => it.isThinkCard === true);

    for (const [nm, it] of [['exemptLbl', exemptItem], ['dimSib', dimSibItem], ['eqBg', eqItem], ['liveCirc', liveCircItem], ['liveBar', liveBarItem]]) {
      assert.ok(it, `${pal}: missing bg item ${nm}`);
      assert.equal(it.live || 0, 0, `${pal}: ${nm} dampened to live=0`);
      assert.equal(it.spotDimmed, true, `${pal}: ${nm} spotDimmed=true`);
      assert.ok(Math.abs(it.effA - expectedDim) <= 0.015, `${pal}: ${nm} effA=${it.effA} matches ${expectedDim} (no double-dim)`);
      if (pal === 'rose') assert.equal(it.s2Blurred, true, `rose: ${nm} has s2Blurred=true`);
    }
    assert.ok(cardLbl && cardLbl.effA >= 0.99 && !cardLbl.spotDimmed && !cardLbl.s2Blurred, `${pal}: Q-B card prompt stays crisp & unblurred`);

    const paneEl = root.children[0].children[2].children[1];
    assert.equal(paneEl.children[0].style.zIndex, '2', `${pal}: fgSvg raised to zIndex=2 above bg math`);
    const mathNodes = paneEl.children[1].children.filter((n) => n.classList.contains('ink-math-item') && !n.classList.contains('ink-duotone-clone'));
    const eqNode = mathNodes.find((n) => n.dataset && n.dataset.id === 'eqBg');
    assert.ok(eqNode && eqNode.style.zIndex === '1', `${pal}: background KaTeX equation sits at zIndex=1 behind Q-B card`);
    if (pal === 'rose') {
      assert.ok(/#ink-s2-blur-50/.test(eqNode.style.filter), `rose: KaTeX equation receives S2 blur filter (${eqNode.style.filter})`);
    }
    ctrl.destroy();
  }

  // 2. Real Headless Chromium Verification (Rose + Night) + full runLint
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-s6-qb-focus-'));
  try {
    const readUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlPath = path.join(tmpDir, 'qb-focus-verify.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${readUrl('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${readUrl('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${readUrl('engine/type.css')}">
<style>html,body,#stage-root{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;position:relative;}</style>
<script src="${readUrl('engine/vendor/katex/katex.min.js')}"></script>
<script src="${readUrl('engine/tokens.js')}"></script>
<script src="${readUrl('engine/riso.js')}"></script>
<script src="${readUrl('engine/looks.js')}"></script>
<script src="${readUrl('engine/ink.js')}"></script>
<script src="${readUrl('engine/micro.js')}"></script>
<script src="${readUrl('engine/fx.js')}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var Q = new URLSearchParams(location.search);
  var pal = Q.get('pal') || 'rose';
  Ink.scene({
    id: 'qb-focus-chrome',
    dur: 4.5,
    draw: function (S, t) {
      S.plotBox(140, 140, 1640, 800);
      S.circle(380, 320, 76, { id: 'liveCirc', c: 'c2', fill: 'crayon', live: 1 });
      S.bar(260, 560, 420, 48, 0.72, { id: 'liveBar', c: 'c3', live: 1 });
      S.text(470, 660, 'Exempt label', { id: 'exemptLbl', size: 46, c: 'c1', dim: false });
      S.text(1240, 430, 'Already dim', { id: 'dimSib', size: 44, c: 'c4', live: 0 });
      S.text(1240, 770, 'Lower point', { id: 'lowLbl', size: 46, c: 'ink', live: 1 });
      S.circle(1240, 680, 42, { id: 'lowDot', c: 'c1', fill: 'crayon', live: 1 });
      S.math(1240, 290, 'L(w) = \\\\lv{\\\\eta} + x', { id: 'eqBg', size: 78, live: 1 });
      Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
        prompt: 'Which term stays lit?',
        u: t,
        hold: 4.5,
      });
    },
  });
  window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
    scene: 'qb-focus-chrome', look: 'plate', pal: pal, t: 1.9, ui: false, clipToPlate: true,
  });
})();
</script>
</body>
</html>`, 'utf8');

    await withBrowser(async (browser) => {
      for (const pal of ['rose', 'night']) {
        const expectedDim = pal === 'night' ? 0.42 : 0.35;
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('pal', pal);
        const page = await browser.page(u.toString());
        try {
          await page.seek(1.9);
          const info = await page.eval(`(() => {
            const p = Ink.probe(1.9);
            const activePane = Array.from(document.querySelectorAll('.ink-layer-pane')).find((el) => getComputedStyle(el).display !== 'none') || document;
            const fg = activePane.querySelector('.ink-layer-fg');
            const eq = activePane.querySelector('.ink-layer-math > .ink-math-item[data-id="eqBg"]');
            const fgZ = fg ? getComputedStyle(fg).zIndex : null;
            const eqZ = eq ? getComputedStyle(eq).zIndex : null;
            const eqFilter = eq ? getComputedStyle(eq).filter : null;
            const eqOp = eq ? Number(getComputedStyle(eq).opacity) : null;
            return { probe: p, fgZ, eqZ, eqFilter, eqOp };
          })()`);
          assert.deepEqual(page.errors, [], `${pal}: zero Chromium errors`);
          assert.equal(info.fgZ, '2', `${pal}: fgSvg computed z-index=2`);
          assert.equal(info.eqZ, '1', `${pal}: background KaTeX equation computed z-index=1`);
          assert.ok(Math.abs(info.eqOp - expectedDim) <= 0.02, `${pal}: KaTeX computed opacity=${info.eqOp} matches ${expectedDim}`);
          if (pal === 'rose') {
            assert.ok(/#ink-s2-blur-50/.test(String(info.eqFilter)), `${pal}: KaTeX computed filter has S2 blur (${info.eqFilter})`);
          }
          assert.equal(checkThinkCardUnfocused(info.probe).pass, true, `${pal}: Chromium probe passes checkThinkCardUnfocused`);

          const rep = await runLint(page, { comp: 'static', t: 1.9, enforceGraphicFill: false });
          assert.equal(rep.pass, true, `${pal}: runLint passes cleanly (${JSON.stringify(rep.fails)})`);
          assert.equal(rep.checks.thinkCardUnfocused, 0);
          assert.equal(rep.checks.focusBlurOnlyDimmed, 0);
          assert.equal(rep.checks.restingContrast, 0);
          assert.equal(rep.checks.rosePensOnly, 0);
        } finally {
          await page.close();
        }
      }
    }, { maxBrowsers: 3 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Sprint 6 Q-B L1 Regressions (VM DOM): R3 bracket stability, full-stage paper wipe + stale spotLevel, MAJOR-3 cross-layer lint, and \\lv ramp polish', () => {
  const { Ink, dom, ctx } = loadV8Env();
  vm.runInContext(read('engine/micro.js'), ctx, { filename: 'engine/micro.js' });
  vm.runInContext(read('engine/fx.js'), ctx, { filename: 'engine/fx.js' });

  // 1. BLOCKING-1: Q-B overlapping rejected background part keeps R3 bracket/note identical & passes checkRejectBracketClear
  Ink.scene({
    id: 'qb-l1-blocking1-vm',
    dur: 6.0,
    draw(S, t) {
      S.plotBox(140, 140, 1640, 800);
      S.rect(820, 420, 340, 140, { id: 'trap', c: 'c2', fc: 'c2', fill: 'crayon', rejected: 1, rejectNote: 'wrong guess' });
      if (t >= 1.0) {
        Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
          prompt: 'Why is the guess rejected?',
          u: t - 1.0,
          hold: 4.5,
        });
      }
    },
  });
  for (const pal of ['rose', 'night']) {
    const r = dom.makeEl('div');
    const c = Ink.mount(r, { scene: 'qb-l1-blocking1-vm', look: 'plate', pal, t: 0.5 });
    const prBase = c.probe(0.5);
    const prPeak = c.probe(2.9);
    const baseRej = prBase.rejectedItems.find((x) => x.id === 'trap');
    const peakRej = prPeak.rejectedItems.find((x) => x.id === 'trap');
    assert.ok(baseRej && peakRej, `${pal}: rejected item trap present before and during Q-B`);
    assert.deepEqual(peakRej.bracketBox, baseRej.bracketBox, `${pal}: R3 bracketBox unchanged under overlapping Q-B card`);
    assert.deepEqual(peakRej.noteBox, baseRej.noteBox, `${pal}: R3 noteBox unchanged under overlapping Q-B card`);
    assert.equal(peakRej.placement, baseRej.placement, `${pal}: R3 placement unchanged under overlapping Q-B card`);
    const thinkGraphics = prPeak.graphicBoxes.filter((g) => g.isThinkCard === true);
    assert.ok(thinkGraphics.some((g) => g.kind === 'poly'), `${pal}: Q-B card poly tagged isThinkCard in graphicBoxes`);
    assert.ok(thinkGraphics.some((g) => g.kind === 'cell'), `${pal}: Q-B ? cloud cell tagged isThinkCard in graphicBoxes`);
    assert.ok(thinkGraphics.some((g) => g.kind === 'circle'), `${pal}: Q-B dwell dot tagged isThinkCard in graphicBoxes`);
    assert.equal(checkRejectBracketClear(prPeak).pass, true, `${pal}: checkRejectBracketClear passes (${JSON.stringify(checkRejectBracketClear(prPeak).violations)})`);
    assert.equal(evaluate([{ t: 2.9, probe: prPeak }], { comp: 'static', enforceGraphicFill: false }).checks.rejectBracketClear, 0);
    c.destroy();
  }

  // 2. BLOCKING-2: Full-stage unstroked paper wipe (w: 0) with both resting and live:1 background items
  for (const hasLive of [false, true]) {
    Ink.scene({
      id: `qb-l1-blocking2-vm-${hasLive ? 'live' : 'rest'}`,
      dur: 4.5,
      draw(S, t) {
        S.rect(0, 0, 1920, 1080, { id: 'bgWipe', fc: 'paper', fill: 'solid', w: 0 });
        S.circle(320, 320, 72, { id: 'bgCirc', c: 'c2', fill: 'crayon', live: hasLive ? 1 : 0 });
        S.text(420, 620, 'Background label', { id: 'bgLbl', size: 44, c: 'c1', live: hasLive ? 1 : 0 });
        Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
          prompt: 'Which side wins?',
          u: t,
          hold: 4.5,
        });
      },
    });
    for (const pal of ['rose', 'night']) {
      const expectedDim = pal === 'night' ? 0.42 : Ink.riso.ROSE_FOCUS.dim;
      const r = dom.makeEl('div');
      const c = Ink.mount(r, { scene: `qb-l1-blocking2-vm-${hasLive ? 'live' : 'rest'}`, look: 'plate', pal, t: 1.9 });
      for (const sampleT of [0.22, 1.9]) {
        const pr = c.probe(sampleT);
        const wipe = pr.paintedItems.find((it) => it.id === 'bgWipe');
        assert.ok(wipe, `${pal} live=${hasLive} t=${sampleT}: bgWipe in paintedItems`);
        assert.equal(wipe.strokeC, null, `${pal} live=${hasLive} t=${sampleT}: unstroked wipe has strokeC: null`);
        assert.equal(wipe.strokeColor, null, `${pal} live=${hasLive} t=${sampleT}: unstroked wipe has strokeColor: null`);
        assert.equal(wipe.effA, 1, `${pal} live=${hasLive} t=${sampleT}: unstroked wipe keeps effA === 1`);
        assert.equal(wipe.s2Blurred, false, `${pal} live=${hasLive} t=${sampleT}: unstroked wipe has s2Blurred: false`);
        assert.equal(wipe.spotDimmed, false, `${pal} live=${hasLive} t=${sampleT}: unstroked wipe has spotDimmed: false`);
        if (sampleT === 1.9) {
          assert.equal(checkThinkCardUnfocused(pr).pass, true, `${pal} live=${hasLive}: checkThinkCardUnfocused passes (${JSON.stringify(checkThinkCardUnfocused(pr).violations)})`);
          const circ = pr.paintedItems.find((it) => it.id === 'bgCirc');
          const lbl = pr.items.find((it) => it.id === 'bgLbl');
          assert.ok(circ && Math.abs(circ.effA - expectedDim) <= 0.015, `${pal} live=${hasLive}: bgCirc dimmed to ${expectedDim}`);
          assert.ok(lbl && Math.abs(lbl.effA - expectedDim) <= 0.015, `${pal} live=${hasLive}: bgLbl dimmed to ${expectedDim}`);
          if (pal === 'rose') {
            assert.equal(circ.s2Blurred, true);
            assert.equal(lbl.s2Blurred, true);
          }
        }
      }
      c.destroy();
    }
  }

  // 3. MAJOR-3: boxedText, toneBehindText, wireframeTextBoxes, and noCrossOrStrike during Q-B enter/peak/exit
  Ink.scene({
    id: 'qb-l1-major3-vm',
    dur: 4.5,
    draw(S, t) {
      // Surrounds both VM DOM stub text rect [200,200,120,32] and real Q-B prompt/cloud footprint
      S.rect(140, 140, 1520, 620, { c: 'c1', w: 3 });
      S.rect(140, 140, 1520, 620, { fc: 'c3', fill: 'tone2', w: 0 });
      S.line(120, 216, 1520, 216, { c: 'c2', w: 4 });
      Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
        prompt: 'Does the curve stay crisp?',
        u: t,
        hold: 4.5,
      });
    },
  });
  for (const pal of ['rose', 'night']) {
    const r = dom.makeEl('div');
    const c = Ink.mount(r, { scene: 'qb-l1-major3-vm', look: 'plate', pal, t: 0.20 });
    for (const [phase, sampleT] of [['enter', 0.20], ['peak', 1.9], ['exit', 4.30]]) {
      const pr = c.probe(sampleT);
      if (phase === 'enter' || phase === 'exit') {
        assert.ok(pr.thinkCard && pr.thinkCard.A > 0.05 && pr.thinkCard.A < 0.85, `${pal} ${phase}: ramp A=${pr.thinkCard?.A}`);
      }
      assert.equal(pr.boxedText, 0, `${pal} ${phase}: boxedText === 0`);
      assert.equal(pr.toneBehindText.length, 0, `${pal} ${phase}: toneBehindText === 0`);
      assert.equal(pr.wireframeTextBoxes.length, 0, `${pal} ${phase}: wireframeTextBoxes === 0`);
      assert.equal(checkNoCrossOrStrike(pr).pass, true, `${pal} ${phase}: checkNoCrossOrStrike passes (${JSON.stringify(checkNoCrossOrStrike(pr).violations)})`);
    }
    c.destroy();
  }

  // 4. MINOR: \lv equation ramp double-dim polish (Rose & Night)
  Ink.scene({
    id: 'qb-l1-minor-lv-ramp',
    dur: 4.5,
    draw(S, t) {
      S.circle(320, 320, 60, { c: 'c2', fill: 'crayon', live: 1 });
      S.math(1240, 290, 'L(w) = \\lv{\\eta} + x', { id: 'eqBg', size: 78, live: 1 });
      Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
        prompt: 'Which term stays lit?',
        u: t,
        hold: 4.5,
      });
    },
  });
  for (const pal of ['rose', 'night']) {
    const r = dom.makeEl('div');
    const c = Ink.mount(r, { scene: 'qb-l1-minor-lv-ramp', look: 'plate', pal, t: 0.10 });
    for (const sampleT of [0.10, 0.20, 0.35, 1.9]) {
      c.probe(sampleT);
      const paneEl = r.children[0].children[2].children[1];
      const mathLayer = paneEl.children[1];
      const eqNode = mathLayer.children.find((n) => n.dataset && n.dataset.id === 'eqBg' && !n.classList.contains('ink-duotone-clone') && !n.classList.contains('ink-glow-clone'));
      assert.ok(eqNode, `${pal} t=${sampleT}: eqBg node found`);
      const nodeOp = parseFloat(eqNode.style.opacity);
      const eqLive = Number(eqNode.dataset.live || 0);
      if (pal === 'rose') {
        const drest = eqNode.style.getPropertyValue('--ink-drest');
        if (eqLive > 0.002) {
          const am = /rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/.exec(drest);
          assert.ok(am, `${pal} t=${sampleT}: --ink-drest rgba found (${drest})`);
          const effUnlit = nodeOp * Number(am[1]);
          assert.ok(effUnlit >= 0.33 && effUnlit <= 0.37, `${pal} t=${sampleT}: unlit alpha=${effUnlit.toFixed(3)} stays near 0.35 (no double-dim)`);
          const fxLayer = mathLayer.children.find((ch) => ch.classList && ch.classList.contains('ink-math-fx'));
          const clRest = fxLayer.children.find((ch) => ch.classList && ch.classList.contains('ink-nonlvonly'));
          assert.ok(clRest, `${pal} t=${sampleT}: clRest clone present`);
          const clOp = parseFloat(clRest.style.opacity);
          assert.ok(clOp >= 0.28 && clOp <= 0.32, `${pal} t=${sampleT}: clRest opacity=${clOp.toFixed(3)} stays near 0.298`);
        } else {
          assert.equal(drest, '', `${pal} t=${sampleT}: --ink-drest cleared at settled peak`);
          assert.ok(nodeOp >= 0.33 && nodeOp <= 0.37, `${pal} t=${sampleT}: settled unlit opacity=${nodeOp.toFixed(3)} matches 0.35`);
        }
      } else {
        const dimqOp = parseFloat(eqNode.style.getPropertyValue('--ink-dimq-op'));
        if (eqLive > 0.002) {
          const effUnlit = nodeOp * dimqOp;
          assert.ok(effUnlit >= 0.40 && effUnlit <= 0.44, `${pal} t=${sampleT}: Night dimq alpha=${effUnlit.toFixed(3)} stays near 0.42 (no double-dim)`);
        } else {
          assert.ok(nodeOp >= 0.40 && nodeOp <= 0.44, `${pal} t=${sampleT}: Night settled opacity=${nodeOp.toFixed(3)} matches 0.42`);
          assert.ok(Math.abs(dimqOp - 1) <= 0.01, `${pal} t=${sampleT}: Night dimq-op reaches 1.000 at settled peak`);
        }
      }
    }
    c.destroy();
  }
});

test('Sprint 6 Q-B L1 Regressions (Real Headless Chromium Rose & Night): R3 stability, paper wipe, cross-layer runLint, and \\lv ramp opacity', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-s6-qb-l1-'));
  try {
    const readUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const htmlPath = path.join(tmpDir, 'qb-l1-regressions.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="${readUrl('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${readUrl('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${readUrl('engine/type.css')}">
<style>html,body,#stage-root{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;position:relative;}</style>
<script src="${readUrl('engine/vendor/katex/katex.min.js')}"></script>
<script src="${readUrl('engine/tokens.js')}"></script>
<script src="${readUrl('engine/riso.js')}"></script>
<script src="${readUrl('engine/looks.js')}"></script>
<script src="${readUrl('engine/ink.js')}"></script>
<script src="${readUrl('engine/micro.js')}"></script>
<script src="${readUrl('engine/fx.js')}"></script>
</head>
<body>
<div id="stage-root"></div>
<script>
(function () {
  var Q = new URLSearchParams(location.search);
  var pal = Q.get('pal') || 'rose';
  Ink.scene({
    id: 'qb-l1-chrome',
    dur: 6.0,
    draw: function (S, t) {
      S.rect(0, 0, 1920, 1080, { id: 'bgWipe', fc: 'paper', fill: 'solid', w: 0 });
      S.plotBox(140, 140, 1640, 800);
      S.circle(260, 260, 68, { id: 'liveCirc', c: 'c2', fill: 'crayon', live: 1 });
      S.math(1340, 240, 'L(w) = \\\\lv{\\\\eta} + x', { id: 'eqBg', size: 78, live: 1 });
      // Background frameRect + tone2 + horizontal line under left/center Q-B card prompt & ? cloud
      S.rect(480, 460, 460, 160, { c: 'c1', w: 3 });
      S.rect(480, 460, 460, 160, { fc: 'c3', fill: 'tone2', w: 0 });
      S.line(480, 532, 960, 532, { c: 'c2', w: 4 });
      // Background rejected part under right side of Q-B card footprint
      S.rect(1160, 470, 220, 120, { id: 'trap', c: 'c2', fc: 'c2', fill: 'crayon', rejected: 1, rejectNote: 'wrong' });
      if (t >= 1.0) {
        Ink.fx.ponder(S, { box: { x: 140, y: 120, w: 1640, h: 840 } }, 1.0, {
          prompt: 'Why is the guess rejected?',
          u: t - 1.0,
          hold: 4.5,
        });
      }
    },
  });
  window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
    scene: 'qb-l1-chrome', look: 'plate', pal: pal, t: 0.5, ui: false, clipToPlate: true,
  });
})();
</script>
</body>
</html>`, 'utf8');

    await withBrowser(async (browser) => {
      for (const pal of ['rose', 'night']) {
        const u = pathToFileURL(htmlPath);
        u.searchParams.set('pal', pal);
        const page = await browser.page(u.toString());
        try {
          await page.seek(0.5);
          const prBase = await page.probe(0.5);
          const baseTrap = prBase.rejectedItems.find((x) => x.id === 'trap');
          assert.ok(baseTrap && baseTrap.bracketBox && baseTrap.noteBox, `${pal}: baseline trap R3 present`);

          // Enter ramp check (t=1.20 => u=0.20)
          await page.seek(1.20);
          const enterInfo = await page.eval(`(() => {
            const p = Ink.probe(1.20);
            const activePane = Array.from(document.querySelectorAll('.ink-layer-pane')).find((el) => getComputedStyle(el).display !== 'none') || document;
            const eq = activePane.querySelector('.ink-layer-math > .ink-math-item[data-id="eqBg"]');
            const dimq = eq ? eq.querySelector('.ink-math-dimq') : null;
            const eqOp = eq ? Number(getComputedStyle(eq).opacity) : null;
            const dimqOp = dimq ? Number(getComputedStyle(dimq).opacity) : null;
            const dimqCol = dimq ? getComputedStyle(dimq).color : null;
            return { probe: p, eqOp, dimqOp, dimqCol };
          })()`);
          assert.equal(enterInfo.probe.boxedText, 0, `${pal} enter: boxedText === 0`);
          assert.equal(enterInfo.probe.toneBehindText.length, 0, `${pal} enter: toneBehindText === 0`);
          if (pal === 'night' && enterInfo.eqOp != null && enterInfo.dimqOp != null) {
            const effNightUnlit = enterInfo.eqOp * enterInfo.dimqOp;
            assert.ok(effNightUnlit >= 0.40 && effNightUnlit <= 0.44, `${pal} enter: Night unlit dimq opacity=${effNightUnlit.toFixed(3)} stays near 0.42`);
          } else if (pal === 'rose' && enterInfo.eqOp != null && enterInfo.dimqCol) {
            const mRgba = /rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/.exec(enterInfo.dimqCol);
            if (mRgba) {
              const effRoseUnlit = enterInfo.eqOp * Number(mRgba[1]);
              assert.ok(effRoseUnlit >= 0.33 && effRoseUnlit <= 0.37, `${pal} enter: Rose unlit text alpha=${effRoseUnlit.toFixed(3)} stays near 0.35`);
            }
          }

          // Peak check (t=2.9 => u=1.9)
          await page.seek(2.9);
          const prPeak = await page.probe(2.9);
          const peakTrap = prPeak.rejectedItems.find((x) => x.id === 'trap');
          assert.ok(peakTrap && peakTrap.bracketBox && peakTrap.noteBox, `${pal}: peak trap R3 present`);
          for (const k of ['x', 'y', 'w', 'h']) {
            assert.ok(Math.abs(peakTrap.bracketBox[k] - baseTrap.bracketBox[k]) <= 1, `${pal}: bracketBox.${k} stable (${peakTrap.bracketBox[k]} vs ${baseTrap.bracketBox[k]})`);
            assert.ok(Math.abs(peakTrap.noteBox[k] - baseTrap.noteBox[k]) <= 1, `${pal}: noteBox.${k} stable (${peakTrap.noteBox[k]} vs ${baseTrap.noteBox[k]})`);
          }
          assert.equal(peakTrap.placement, baseTrap.placement, `${pal}: R3 placement unchanged`);
          const wipePeak = prPeak.paintedItems.find((it) => it.id === 'bgWipe');
          assert.ok(wipePeak && wipePeak.strokeC === null && wipePeak.effA === 1 && wipePeak.s2Blurred === false, `${pal}: full-stage paper wipe unstroked/unblurred at peak`);

          for (const lintT of [1.20, 2.9, 5.30]) {
            await page.seek(lintT);
            const rep = await runLint(page, { comp: 'static', t: lintT, enforceGraphicFill: false });
            assert.equal(rep.checks.rejectBracketClear, 0, `${pal} t=${lintT}: rejectBracketClear=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.thinkCardUnfocused, 0, `${pal} t=${lintT}: thinkCardUnfocused=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.boxedText, 0, `${pal} t=${lintT}: boxedText=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.toneBehindText, 0, `${pal} t=${lintT}: toneBehindText=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.noCrossOrStrike, 0, `${pal} t=${lintT}: noCrossOrStrike=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.focusBlurOnlyDimmed, 0, `${pal} t=${lintT}: focusBlurOnlyDimmed=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.restingContrast, 0, `${pal} t=${lintT}: restingContrast=0 (${JSON.stringify(rep.fails)})`);
            assert.equal(rep.checks.rosePensOnly, 0, `${pal} t=${lintT}: rosePensOnly=0 (${JSON.stringify(rep.fails)})`);
          }
          assert.deepEqual(page.errors, [], `${pal}: zero Chromium errors`);
        } finally {
          await page.close();
        }
      }
    }, { maxBrowsers: 3 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------- Sprint 6 probe-perf: probe().svgColors parser (string reference + live-DOM fast path) ----------
const SVG_PAINT_FIXTURES = [
  { name: 'stroke/fill attrs, 3-digit hex, inline style', fg: '<path fill="#ABC" stroke="#123456"></path><rect style="fill:#444444;stroke: #555"></rect><text fill=\'#0a0a0a\'><tspan fill="#0b0b0b">x</tspan></text>', defs: '', want: ['#aabbcc', '#123456', '#444444', '#555555', '#0a0a0a', '#0b0b0b'] },
  { name: 'excluded: data-riso shadow/plate, display/visibility none, fleck, unknown', fg: '<g data-riso="shadow"><path fill="#111111"></path></g><path fill="#222222" display="none"></path><g style="display: none"><path fill="#333333"></path></g><path fill="#666666" data-fleck="grain"></path><g visibility="hidden"><path fill="#777777"></path></g><path data-ink-unknown="1" fill="#888888"></path><text display="none"><tspan fill="#999999">kept</tspan></text><path fill="#121212"></path>', defs: '', want: ['#999999', '#121212'] },
  { name: 'nested defs, gradients, unreferenced symbol, use + symbol, xlink:href, cycle', fg: '<defs><g id="d1"><path fill="#aa0000"></path></g><linearGradient id="lg"><stop stop-color="#00ff00"></stop></linearGradient><defs><path id="d2" stroke="#ab0000"></path></defs></defs><symbol id="sy"><path fill="#bb0000"></path></symbol><symbol id="unused"><path fill="#cc0000"></path></symbol><use href="#sy" stroke="#dd0000"></use><use xlink:href="#d1"></use><use href="#d2"></use><g id="cyc"><use href="#cyc"></use><path fill="#ee0000"></path></g>', defs: '', want: ['#dd0000', '#bb0000', '#aa0000', '#ab0000', '#ee0000'] },
  { name: 'use resolved from the outer defs, hidden use dropped', fg: '<use href="#ext" fill="#010101"></use><use href="#ext2" data-riso="plate"></use>', defs: '<g id="ext"><path fill="#0000aa"></path></g><g id="ext2"><path fill="#0000bb"></path></g><clipPath id="cp"><path id="inclip" fill="#0000cc"></path></clipPath>', want: ['#010101', '#0000aa'] },
  { name: 'no ids anywhere: a bare <use> paint is not read', fg: '<use fill="#abcdef"></use><path fill="#fedcba"></path>', defs: '', want: ['#fedcba'] },
  { name: 'use chain deeper than 8 stops expanding', fg: '<use href="#u0"></use>', defs: Array.from({ length: 12 }, (_, i) => `<g id="u${i}"><path fill="#0000${(16 + i).toString(16)}"></path>${i < 11 ? `<use href="#u${i + 1}"></use>` : ''}</g>`).join(''), want: null },
];

test('Sprint 6 probe-perf: svgColors string parser (VM / mock DOM reference) — defs, <use>, <symbol>, exclusions, inline style; fromDom declines a mock DOM', () => {
  const { Ink, dom } = loadV8Env({ noKatex: true });
  assert.equal(typeof Ink._svgPaintHexes.fromString, 'function');
  for (const fx of SVG_PAINT_FIXTURES) {
    const got = Ink._svgPaintHexes.fromString(fx.fg, fx.defs);
    if (fx.want) assert.deepEqual(Array.from(got), fx.want, fx.name);
  }
  const deep = Array.from(Ink._svgPaintHexes.fromString(SVG_PAINT_FIXTURES[5].fg, SVG_PAINT_FIXTURES[5].defs));
  assert.deepEqual(deep, Array.from({ length: 9 }, (_, i) => `#0000${(16 + i).toString(16)}`), 'depth 0..8 expanded, depth 9+ not');
  assert.deepEqual(Array.from(Ink._svgPaintHexes.fromString('', '<g id="x"></g>')), []);
  // Linear parser: a 2 MB, 20k-tag stage parses well under a second (the old slice-per-tag parser was O(N^2)).
  const big = Array.from({ length: 20000 }, (_, i) => `<path d="M${i} 0 L ${i} 9 ${'L 1 2 '.repeat(8)}" fill="#${(i % 4096).toString(16).padStart(3, '0')}" stroke-width="2"></path>`).join('');
  const t0 = Date.now();
  const bigOut = Ink._svgPaintHexes.fromString(`<g>${big}</g>`, '');
  assert.equal(bigOut.length, 4096);
  assert.ok(Date.now() - t0 < 1500, `20k-tag parse took ${Date.now() - t0} ms`);
  // Mock (VM) DOM elements are not live DOM: the fast path declines, so probe() keeps the string parser.
  const el = dom.document.createElement('g');
  assert.equal(Ink._svgPaintHexes.fromDom(el, null, ''), null);
});

test('Sprint 6 probe-perf: svgColors live-DOM path equals the string parser in real Chromium, bails to it on unsafe markup, and is fast on a large stage', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-svgpaint-'));
  try {
    const src = (rel) => pathToFileURL(path.join(ROOT, rel)).toString();
    const htmlPath = path.join(tmpDir, 'svg-paint.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8">
<script src="${src('engine/tokens.js')}"></script><script src="${src('engine/riso.js')}"></script><script src="${src('engine/ink.js')}"></script>
</head><body><div id="host"></div><script>window.__ink = { ready: Promise.resolve(true) };</script></body></html>`);
    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(htmlPath).toString());
      try {
        const res = await page.eval(`((fixtures) => {
          const host = document.getElementById('host');
          const P = Ink._svgPaintHexes;
          const mount = (fg, defs) => {
            host.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><defs>' + defs + '</defs><g class="fg">' + fg + '</g></svg>';
            return { g: host.querySelector('g.fg'), d: host.querySelector('svg > defs') };
          };
          const out = [];
          for (const fx of fixtures) {
            for (const tracked of ['', ['<g id="ext"><path fill="#00aa00"></path></g>', '<g id="sy"><path fill="#00bb00"></path></g>']]) {
              const { g, d } = mount(fx.fg, fx.defs);
              const ref = P.fromString(g.innerHTML, (Array.isArray(tracked) ? tracked.join('') : tracked) + d.innerHTML);
              const viaCss = P.fromDom(g, d, tracked);
              const viaMarkup = P.fromDom(g, d, () => tracked, () => g.innerHTML);
              out.push({ name: fx.name + (tracked ? ' +tracked' : ''), ref, viaCss, viaMarkup });
            }
          }
          // Markup the string parser reads differently: the DOM path must decline (null), never disagree.
          const bail = {};
          for (const [k, fg, tracked] of [
            ['comment', '<g><!-- <path fill="#ff0000"></path> --><path fill="#00ff00"></path></g>', ''],
            ['svg style', '<style>path { fill: red }</style><path fill="#00ff00"></path>', ''],
            ['cut tracked defs', '<use href="#q"></use>', ['<g id="q"><path fill="#0f0f0f"></path>']],
          ]) {
            const { g, d } = mount(fg, '');
            bail[k] = { dom: P.fromDom(g, d, tracked), ref: P.fromString(g.innerHTML, (Array.isArray(tracked) ? tracked.join('') : tracked) + d.innerHTML) };
          }
          // '=' inside a non-keyword attribute value with single quotes can still match: both paths agree.
          const eq = mount('<path data-x="fill=\\'#13579b\\'" fill="#246800"></path>', '');
          const eqRes = { ref: P.fromString(eq.g.innerHTML, ''), viaCss: P.fromDom(eq.g, eq.d, ''), viaMarkup: P.fromDom(eq.g, eq.d, '', eq.g.innerHTML) };
          // Large stage: 6000 painted paths with long d, 200 defs sprites, 60 uses.
          const defsBig = Array.from({ length: 200 }, (_, i) => '<g id="sp' + i + '"><path d="M0 0 L 9 9" fill="#' + (0x100000 + i * 97).toString(16) + '"></path></g>').join('');
          const fgBig = Array.from({ length: 6000 }, (_, i) => '<path d="M' + i + ' 0' + ' L 1 2 3 4'.repeat(12) + '" fill="#' + (i % 4096).toString(16).padStart(3, '0') + '" stroke="#202020" stroke-width="2"' + (i % 50 === 0 ? ' data-riso="shadow"' : '') + '></path>' + (i % 100 === 0 ? '<use href="#sp' + (i / 100) + '"></use>' : '')).join('');
          const big = mount(fgBig, defsBig);
          const tm = (f) => { f(); const t0 = performance.now(); let r; for (let i = 0; i < 5; i++) r = f(); return { ms: (performance.now() - t0) / 5, r }; };
          const html = big.g.innerHTML;
          const sRef = tm(() => P.fromString(big.g.innerHTML, big.d.innerHTML));
          const sDom = tm(() => P.fromDom(big.g, big.d, '', html));
          return { out, bail, eqRes, big: { same: JSON.stringify(sRef.r) === JSON.stringify(sDom.r), n: sRef.r.length, refMs: sRef.ms, domMs: sDom.ms } };
        })(${JSON.stringify(SVG_PAINT_FIXTURES)})`);
        for (const r of res.out) {
          assert.ok(Array.isArray(r.viaCss) && Array.isArray(r.viaMarkup), `${r.name}: DOM path taken`);
          assert.deepEqual(r.viaCss, r.ref, `${r.name}: DOM (selector guard) == string parser`);
          assert.deepEqual(r.viaMarkup, r.ref, `${r.name}: DOM (markup guard) == string parser`);
        }
        for (const [k, v] of Object.entries(res.bail)) assert.equal(v.dom, null, `${k}: DOM path declines (ref ${JSON.stringify(v.ref)})`);
        assert.deepEqual(res.eqRes.viaCss, res.eqRes.ref, "'=' value: selector guard parity");
        assert.deepEqual(res.eqRes.viaMarkup, res.eqRes.ref, "'=' value: markup guard parity");
        assert.ok(res.eqRes.ref.includes('#13579b'), 'string parser reads the quoted fill= inside data-x (kept as reference behaviour)');
        assert.equal(res.big.same, true, 'large stage: DOM path == string parser');
        assert.ok(res.big.n > 100, `large stage colours ${res.big.n}`);
        assert.ok(res.big.domMs < 250 && res.big.refMs < 500, `large stage timings dom=${res.big.domMs.toFixed(1)} ms ref=${res.big.refMs.toFixed(1)} ms`);
      } finally {
        await page.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
