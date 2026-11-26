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
  checkFocusRules,
  checkTextBackdrop,
  evaluate,
  isAllowedLightFilter,
  isAllowedNightGlowFilter,
  runLint,
} from '../tools/lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ENGINE_VERIFY_DIR = '/tmp/inkpress-sprint3-glow/engine-verify';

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

test('1. Sprint 3 Defaults & Zero Author Surface: live:1 auto-selects Rose P2 / Night glow+N3b, scale 1.000, legacy focusStyle no-op', () => {
  const tokensJson = JSON.parse(read('engine/tokens.json'));
  assert.equal(DEFAULT_LIMITS.focusMaxScale, 1.0, 'DEFAULT_LIMITS.focusMaxScale === 1.0');
  assert.equal(tokensJson.limits.focusMaxScale, 1.0, 'tokens.json focusMaxScale === 1.0');
  const expectedPalKeys = ['id', 'kind', 'dark', 'paper', 'paper2', 'ink', 'mathInk', 'mute', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4'];
  assert.deepEqual(Object.keys(tokensJson.palettes.rose), expectedPalKeys, 'zero extra author palette tokens added to rose');
  assert.deepEqual(Object.keys(tokensJson.palettes.night), expectedPalKeys, 'zero extra author palette tokens added to night');

  const { Ink, dom } = loadV8Env();
  const rose = Ink.palette('rose');
  const night = Ink.palette('night');

  assert.equal(Ink.riso.shadowPink(rose).toLowerCase(), '#8a1948', 'derived wine shadowPink #8A1948');
  assert.equal(Ink.resolveDuotone(night, true, true), null, 'Night ignores duotone option');
  assert.equal(Ink.resolveDuotone(rose, false, true), null, 'Explicit duotone:false disables duotone on Rose');
  assert.equal(Ink.resolveDuotone(rose, 'auto', false), null, 'Auto duotone stays off when scene has zero live items');
  const duAuto = Ink.resolveDuotone(rose, 'auto', true);
  assert.ok(duAuto && duAuto.enabled);
  assert.equal(duAuto.restPrimary.toLowerCase(), rose.mathInk.toLowerCase());
  assert.equal(duAuto.restUnder.toLowerCase(), rose.c3.toLowerCase());
  assert.equal(duAuto.focusPrimary.toLowerCase(), rose.c3.toLowerCase());
  assert.equal(duAuto.focusUnder.toLowerCase(), '#8a1948');
  assert.equal(duAuto.restUnderOp, 0.55);
  assert.equal(duAuto.focusUnderOp, 0.85);
  assert.equal(duAuto.blend, 'multiply');

  Ink.scene({
    id: 'v8-default-focus',
    dur: 2,
    draw(S) {
      S.focusNum(745, 300, 2.18, { dec: 2, size: 190, c: 'c3', focusStyle: 'f4c' });
      S.text(400, 600, 'resting eta = 0.05', { size: 44, c: 'c4' });
      S.text(960, 600, 'Balanced η = 0.25', { size: 44, c: 'c3', live: 1 });
    },
  });

  const rootR = dom.makeEl('div');
  const ctrlR = Ink.mount(rootR, { scene: 'v8-default-focus', look: 'plate', pal: 'rose', t: 1 });
  const prR = ctrlR.probe(1);
  const fgR = rootR.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prR.duotoneActive, true);
  assert.equal(prR.focusBlurs.length, 0);
  assert.ok(fgR.includes('data-focus-scale="1.000"') && !fgR.includes('scale(1.0800)'));
  assert.ok(/#8a1948/i.test(fgR) && fgR.includes('fill-opacity="0.850"'));
  assert.ok(fgR.includes('opacity="0.380"'));
  ctrlR.destroy();

  const rootN = dom.makeEl('div');
  const ctrlN = Ink.mount(rootN, { scene: 'v8-default-focus', look: 'plate', pal: 'night', t: 1 });
  const prN = ctrlN.probe(1);
  const fgN = rootN.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(prN.duotoneActive, false);
  assert.equal(prN.focusBlurs.length, 0);
  assert.ok(fgN.includes('data-focus-scale="1.000"') && /#303078/i.test(fgN) && /#5059c8/i.test(fgN));
  assert.ok(fgN.includes('data-band-op="1.000"'));
  ctrlN.destroy();
});

test('2. Partial live interpolation, KaTeX descendant color stripping, & paper LRU cache', () => {
  const { Ink, dom } = loadV8Env();
  const rose = Ink.palette('rose');

  Ink.scene({
    id: 'v8-interp-katex',
    dur: 2,
    draw(S, t) {
      const lv = Math.min(1, Math.max(0, t));
      S.text(500, 300, 'interpolated', { size: 46, c: 'c3', live: lv });
      S.math(600, 500, 'w_{\\text{next}} = w - \\lv{\\eta} \\cdot g', { size: 84, live: 1 });
      S.math(1300, 500, 'L(w) = (w - 3)^2', { size: 84, live: 1 });
      S.math(1300, 680, 'g = 2\\,(w - 3)', { size: 66 });
    },
  });

  const rootHalf = dom.makeEl('div');
  const ctrlHalf = Ink.mount(rootHalf, { scene: 'v8-interp-katex', look: 'plate', pal: 'rose', t: 0.5 });
  const fgHalf = rootHalf.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  // At live=0.5: underOp = mix(0.55, 0.85, 0.5) = 0.700; under color = mixHex('#d4276f', '#8a1948', 0.5)
  assert.ok(fgHalf.includes('opacity="0.700"'), 'live=0.5 interpolates duotone under-pass opacity to 0.700');

  const mathLayer = rootHalf.children[0].children[2].children[1].children[1];
  const fxLayer = mathLayer.children.find((c) => c.classList.contains('ink-math-fx'));
  assert.ok(fxLayer, 'Rose active duotone mounts .ink-math-fx clones');
  const focusedClone = fxLayer.children.find((c) => c.classList.contains('ink-duotone-clone') && !c.classList.contains('ink-nonlvonly'));
  const restingClone = fxLayer.children.find((c) => c.classList.contains('ink-duotone-clone') && c.classList.contains('ink-nonlvonly'));
  assert.ok(focusedClone, 'Focused equation / \\lv emits under-pass clone');
  assert.ok(restingClone, 'Resting / non-lv equation emits under-pass clone');
  assert.equal(focusedClone.style.color.toLowerCase(), '#8a1948', 'Focused KaTeX clone under-pass is #8A1948');
  assert.equal(restingClone.style.color.toLowerCase(), rose.c3.toLowerCase(), 'Resting KaTeX clone under-pass is PINK c3');
  assert.ok(!/color:\s*#d4276f/i.test(focusedClone.innerHTML), 'Primary PINK inline descendant color is stripped from focused under-pass HTML');
  // Weak spot (a): resting non-lv clone attenuated by 0.72 -> 0.55 * 0.38 * 0.72 ~= 0.150
  assert.ok(Math.abs(parseFloat(restingClone.style.opacity) - 0.150) <= 0.02, `Weak spot (a): resting non-lv clone attenuated to ~0.150, got ${restingClone.style.opacity}`);
  ctrlHalf.destroy();

  // Paper LRU cache hit + Ink.clearPaperCache() reset
  assert.equal(Ink._cacheLimits.paperBg, 8, 'paperBg LRU limit is 8');
  Ink.clearPaperCache();
  let bgDraws = 0;
  const origPaint = Ink.riso.paintPastelBg;
  Ink.riso.paintPastelBg = (ctx, pal, opts) => { bgDraws += 1; return origPaint(ctx, pal, opts); };
  try {
    const r1 = dom.makeEl('div');
    const c1 = Ink.mount(r1, { scene: 'v8-interp-katex', look: 'plate', pal: 'rose', t: 1 });
    c1.destroy();
    const r2 = dom.makeEl('div');
    const c2 = Ink.mount(r2, { scene: 'v8-interp-katex', look: 'plate', pal: 'rose', t: 1 });
    c2.destroy();
    assert.equal(bgDraws, 1, 'Identical {look, pal, seed} reuses in-memory paperBg cache');
    Ink.clearPaperCache();
    const r3 = dom.makeEl('div');
    const c3 = Ink.mount(r3, { scene: 'v8-interp-katex', look: 'plate', pal: 'rose', t: 1 });
    c3.destroy();
    assert.equal(bgDraws, 2, 'Ink.clearPaperCache() clears cached background');
  } finally {
    Ink.riso.paintPastelBg = origPaint;
  }
});

test('3. All 7 Replicability Gaps & 3 Rose Weak Spots covered natively by engine', () => {
  const { Ink, dom } = loadV8Env();
  const rose = Ink.palette('rose');
  const night = Ink.palette('night');

  Ink.scene({
    id: 'v8-gaps-scene',
    dur: 1,
    draw(S) {
      // Gap 4: S.axes + xl/yl excluded from duotone
      const P = S.axes({ x: 140, y: 160, w: 420, h: 360, xr: [0, 4], yr: [0, 4], xt: [0, 2, 4], yt: [0, 2, 4], xl: 'step', yl: 'loss' });
      // Gap 7: two Night curves with different sw (6.5 vs 3.0)
      P.curve((x) => x * 0.8, { c: 'c4', w: 6.5, live: 1 }, [0, 4]);
      S.path([[160, 620], [520, 680]], { c: 'c2', w: 3.0, live: 1 });
      // Gap 5 + Weak spot (b): small resting dot r<=12 -> offset (3, 2.5)
      S.dot(280, 740, 10, { c: 'c1' });
      // Gap 5 + Weak spot (c): focused Rose crayon card softens omitted fa/op
      S.rect(620, 160, 260, 140, { c: 'ink', fc: 'c1', fill: 'crayon', w: 4, r: 10, live: 1 });
      // Gap 5: bar under-pass + arrow
      S.bar(620, 340, 320, 40, 0.6, { c: 'c3', ticks: false, live: 1 });
      S.arrow(620, 460, 880, 460, { c: 'c2', w: 5, live: 1 });
      // Gap 1: size 46.004 without live stays resting!
      S.text(620, 560, 'size-hack resting', { size: 46.004, c: 'c4' });
      // Gap 6: Night tag has G4 text glow, zero shimmer
      S.tag(620, 660, 'focus tag', { c: 'c3', size: 44, live: 1 });
      // Gap 2 & Gap 3: 3x3 table with ONE single live cell (r=2, c=1)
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
  assert.ok(fgR.includes('data-riso-item="crayon"') && /data-ink-box="12\d{2}\.\d,44\d\.\d,168\.0,118\.0"/.test(fgR), 'Gap 3: single live cell emits cell-sized crayon wash (168x118)');
  assert.ok(!/data-ink-box="10\d{2}\.\d,44\d\.\d,516\.0,118\.0"/.test(fgR), 'Gap 3: single live cell does NOT emit full row-width wash (516x118)');
  assert.ok(fgR.includes('transform="translate(7.0 6.0)"') || fgR.includes('x="627.0"'), 'Gap 5: card emits (7,6) outline under-pass');
  assert.ok(fgR.includes('transform="translate(3.0 2.5)"'), 'Weak spot (b): small resting dot r<=12 uses crisp (3, 2.5) offset');
  // Gap 1: size-hack resting gets resting dim opacity 0.380 and mathInk color
  const hackMatch = new RegExp(`<g[^>]*opacity="0.380"[^>]*>[\\s\\S]*?size-hack resting`).test(fgR);
  assert.ok(hackMatch, 'Gap 1: size 46.004 without live stays resting and dimmed');
  // Gap 4: axis title 'step' has zero duotone under-pass around it
  assert.ok(!/data-riso="duotone"[^>]*>[^<]*<text[^>]*>step</.test(fgR), 'Gap 4: axis title gets zero duotone');
  // Card wash uses softened defaults on focused Rose crayon fill (no heavy opaque fill obscuring text)
  assert.ok(!/data-riso="card"[^>]*opacity="0\.85/.test(fgR), 'Weak spot (c): focused Rose crayon card avoids heavy 0.85 opaque overlay');
  // Gap 3 lint compatibility
  assert.equal(checkTextBackdrop(prR).pass, true, 'cell-highlight preserved by checkTextBackdrop');
  ctrlR.destroy();

  // Night checks
  const rootN = dom.makeEl('div');
  const ctrlN = Ink.mount(rootN, { scene: 'v8-gaps-scene', look: 'plate', pal: 'night', t: 0.5 });
  const fgN = rootN.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  const prN = ctrlN.probe(0.5);
  assert.ok(fgN.includes('data-glow="data"'), 'Gap 2: Night live cell emits G3 data recipe (data-glow="data")');
  assert.ok(!fgN.includes('data-riso="shimmer"'), 'Gap 6 & Gap 2: Night tag and table cell emit ZERO shimmer');
  // Gap 7: stroke widths include base 6.5+22=28.5 and 3+22=25.0
  assert.ok(fgN.includes('stroke-width="28.5"') && fgN.includes('stroke-width="25"'), 'Gap 7: Night G2 wire glow scales with each curve own stroke width (6.5 & 3.0)');
  assert.equal(prN.focusBlurs.length, 0, 'Night engine glow passes probe.focusBlurs');
  ctrlN.destroy();
});

test('4. Headless Chrome Engine-Only Parity Renders + KaTeX Descendant Computed Color + Macron Diagnostic', async () => {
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
<title>Sprint 3 Engine-Only Parity</title>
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
  var SCENE = P.get('scene') || 'A';

  function valley(x0, y0, w, h, n) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n, v = (u - 0.55) * 2;
      pts.push([x0 + u * w, y0 + h - h * v * v * 0.82]);
    }
    return pts;
  }
  function on(x0, y0, w, h, u) {
    var v = (u - 0.55) * 2;
    return [x0 + u * w, y0 + h - h * v * v * 0.82];
  }

  function frameA(S) {
    S.num(330, 300, 1.5, { dec: 1, sign: true, size: 150, c: 'c4' });
    S.num(745, 300, 2.18, { dec: 2, size: 190, c: 'c3', live: 1 });
    S.num(1140, 300, -6, { dec: 0, size: 150, c: 'c2' });
    S.tag(1565, 235, 'slope −6', { c: 'c3', size: 46, preserveCase: true, live: 1 });
    S.tag(1565, 365, 'slope +2', { c: 'c2', size: 46, preserveCase: true });
    S.math(560, 565, 'w_{\\\\text{next}} = w - \\\\lv{\\\\eta} \\\\cdot g', { size: 84, live: 1 });
    S.math(1390, 565, 'L(w) = (w - 3)^2', { size: 84, live: 1 });
    S.math(560, 700, 'g = 2\\\\,(w - 3)', { size: 66 });
    S.math(1390, 700, '\\\\eta = 0.25', { size: 66 });
    S.text(400, 880, 'Too small η = 0.05', { size: 44, c: 'c4' });
    S.text(960, 880, 'Balanced η = 0.25', { size: 44, c: 'c3', live: 1 });
    S.text(1520, 880, 'Too big η = 0.9', { size: 44, c: 'c2' });
  }

  function frameB(S) {
    S.g({ reg: true }, function () {
      var ax = 170, ay = 180, aw = 400, ah = 560;
      S.arrow(ax, ay + ah + 40, ax, ay - 10, { c: 'ink', w: 4 });
      S.arrow(ax - 10, ay + ah + 40, ax + aw + 40, ay + ah + 40, { c: 'ink', w: 4 });
      S.path(valley(ax + 20, ay + 240, aw, ah - 260, 40), { c: 'c2', w: 4.5, dash: '14 10' });
      S.path(valley(ax + 20, ay + 40, aw, ah - 60, 48), { c: 'c4', w: 6.5, live: 1 });

      var bx = 640, by = 180, bw = 420, bh = 560;
      S.arrow(bx, by + bh + 40, bx, by - 10, { c: 'ink', w: 4 });
      S.arrow(bx - 10, by + bh + 40, bx + bw + 40, by + bh + 40, { c: 'ink', w: 4 });
      S.path(valley(bx + 20, by + 40, bw, bh - 60, 48), { c: 'c4', w: 6.5 });
      [0.06, 0.16].forEach(function (u) {
        var q = on(bx + 20, by + 40, bw, bh - 60, u);
        S.dot(q[0], q[1], 11, { c: 'c3' });
      });
      var b0 = on(bx + 20, by + 40, bw, bh - 60, 0.26), b1 = on(bx + 20, by + 40, bw, bh - 60, 0.43);
      S.arrow(b0[0] + 26, b0[1] + 6, b1[0] - 10, b1[1] - 34, { c: 'c2', w: 6, live: 1 });
      S.pip(b0[0], b0[1] - 20, 24, { c: 'c3', seed: 11, live: 1 });
      var m = on(bx + 20, by + 40, bw, bh - 60, 0.55);
      S.dot(m[0], m[1] + 2, 9, { c: 'c1' });

      [[150, 0.22, 'c4', 0], [222, 0.64, 'c3', 1], [294, 0.91, 'c2', 0]].forEach(function (B) {
        S.bar(1150, B[0], 600, 46, B[1], { c: B[2], ticks: false, live: B[3] });
      });

      S.table({
        x: 1150, y: 390, rows: 4, cols: 3, colW: [180, 210, 210], rowH: 72, header: true, rowTok: false, seed: 47,
        cell: function (r, c) {
          var D = [['η', 'steps', 'loss'], ['0.05', '120', '0.31'], ['0.25', '18', '0.02'], ['0.9', '∞', '—']];
          return { text: D[r][c], c: r === 2 ? 'c3' : 'ink', size: 40, live: r === 2 ? 1 : 0 };
        },
      });

      S.rect(1150, 728, 280, 150, { c: 'ink', w: 4, r: 10, fill: 'crayon', fc: 'c1', live: 1 });
      S.rect(1470, 728, 280, 150, { c: 'ink', w: 4, r: 10, fill: 'crayon', fc: 'c4' });

      for (var i = 0; i < 5; i++) {
        S.pip(1210 + i * 120, 950, 20, { c: i === 2 ? 'c3' : 'c2', seed: 30 + i, live: i === 2 ? 1 : 0 });
      }
    });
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
    dur: 1,
    draw: function (S) {
      if (SCENE === 'A') frameA(S);
      else if (SCENE === 'B') frameB(S);
      else if (SCENE === 'table3x3') frameTable3x3(S);
      else frameMacron(S);
    },
  });
  window.__ctrl = Ink.mount(document.getElementById('stage-root'), {
    scene: 'v8-engine-verify', look: 'plate', pal: PAL, t: 0.5, ui: false, clipToPlate: true,
  });
})();
</script>
</body>
</html>
`, 'utf8');

    const renderBatches = [
      [
        { pal: 'rose', scene: 'A', out: 'engine-rose-A.png' },
        { pal: 'rose', scene: 'B', out: 'engine-rose-B.png' },
        { pal: 'rose', scene: 'table3x3', out: 'table-3x3-rose.png' },
      ],
      [
        { pal: 'night', scene: 'A', out: 'engine-night-A.png' },
        { pal: 'night', scene: 'B', out: 'engine-night-B.png' },
        { pal: 'night', scene: 'table3x3', out: 'table-3x3-night.png' },
        { pal: 'rose', scene: 'macron', out: null },
      ],
    ];

    for (const batch of renderBatches) {
      await withBrowser(async (browser) => {
        for (const job of batch) {
          const u = pathToFileURL(htmlPath);
          u.searchParams.set('pal', job.pal);
          u.searchParams.set('scene', job.scene);
          const page = await browser.page(u.toString());
          try {
            await page.seek(0.5);
            if (!job.out) {
              // Bonus diagnostic check: inspect KaTeX \bar{x} macron .accent-body computed filter & dimensions
              const mBuf = await page.png();
              fs.writeFileSync(path.join(ENGINE_VERIFY_DIR, 'macron-check.png'), mBuf);
              const macronInfo = await page.eval(`(() => {
                const katexEl = document.querySelector('.ink-layer-math > .ink-math-item:not(.ink-lab-item) .katex');
                const ab = document.querySelector('.ink-layer-math > .ink-math-item:not(.ink-lab-item) .accent-body');
                const abRect = ab ? ab.getBoundingClientRect() : null;
                return {
                  katexFilter: katexEl ? getComputedStyle(katexEl).filter : null,
                  accentFilter: ab ? getComputedStyle(ab).filter : null,
                  accentText: ab ? ab.textContent : null,
                  accentHeight: abRect ? Number(abRect.height.toFixed(2)) : null,
                };
              })()`);
              assert.equal(macronInfo.katexFilter, 'url("#crayon-c1-0")', 'Diagnostic confirmed: primary .katex applies #crayon-c1-0 displacement filter over thin .accent-body macron glyph');
              continue;
            }
            const buf = await page.png();
            assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${job.out}: valid PNG`);
            assert.equal(buf.readUInt32BE(16), 1920);
            assert.equal(buf.readUInt32BE(20), 1080);
            fs.writeFileSync(path.join(ENGINE_VERIFY_DIR, job.out), buf);

            assert.deepEqual(page.errors, [], `${job.out}: zero page/console errors`);

            const lintRep = await runLint(page, { comp: 'static', enforceGraphicFill: false });
            assert.equal(lintRep.checks.focusNoContainer, 0, `${job.out}: 0 focusNoContainer`);
            assert.equal(lintRep.checks.focusNoBlur, 0, `${job.out}: 0 focusNoBlur`);
            assert.equal(lintRep.checks.waxBandHeight, 0, `${job.out}: 0 waxBandHeight`);
            assert.equal(lintRep.checks.nightBandContrast, 0, `${job.out}: 0 nightBandContrast`);
            assert.equal(lintRep.checks.lightFilter, 0, `${job.out}: 0 lightFilter`);
            assert.equal(lintRep.checks.textBackdrop, 0, `${job.out}: 0 textBackdrop`);
            assert.equal(lintRep.checks.greekFallback, 0, `${job.out}: 0 greekFallback`);
            const isShowcase = job.scene === 'A' || job.scene === 'B';
            const unexpectedFails = isShowcase ? lintRep.fails.filter((f) => f.check !== 'glowLeak') : lintRep.fails;
            assert.deepEqual(unexpectedFails, [], `${job.out}: unexpected runLint fails = ${JSON.stringify(unexpectedFails)}`);
            if (!isShowcase) assert.equal(lintRep.pass, true, `${job.out}: runLint fails = ${JSON.stringify(lintRep.fails)}`);

            if (job.scene === 'A' && job.pal === 'rose') {
              const domCheck = await page.eval(`(() => {
                const fxClones = [...document.querySelectorAll('.ink-math-fx .ink-duotone-clone')];
                const inspectClone = (cl) => {
                  const txt = String(cl.textContent || '').replace(/\\s+/g, '');
                  const spans = [cl, ...cl.querySelectorAll('*')];
                  const colors = Array.from(new Set(spans.map((n) => getComputedStyle(n).color)));
                  const lvColors = Array.from(new Set([...cl.querySelectorAll('.ink-math-lv, .ink-math-lv *')].map((n) => getComputedStyle(n).color)));
                  const hasInlineColor = spans.slice(1).some((n) => n.style && n.style.color);
                  return {
                    text: txt,
                    cls: cl.className,
                    colors,
                    lvColors,
                    hasInlineColor,
                    op: cl.style.opacity,
                  };
                };
                const clones = fxClones.map(inspectClone);
                const fgHtml = document.querySelector('.ink-layer-fg .ink-fg').innerHTML;
                return { clones, fgHtml };
              })()`);

              const lwFocused = domCheck.clones.find((c) => c.text.includes('L(w)'));
              assert.ok(lwFocused, 'Chrome Rose A: L(w) under-pass clone present');
              assert.deepEqual(lwFocused.colors, ['rgb(138, 25, 72)'], `Chrome Rose A: L(w) all descendants strictly #8A1948, got ${JSON.stringify(lwFocused.colors)}`);
              assert.equal(lwFocused.hasInlineColor, false, 'Chrome Rose A: L(w) clone descendants stripped inline color');

              const wnextLv = domCheck.clones.find((c) => c.text.includes('next') && c.cls.includes('ink-lvonly'));
              const wnextRest = domCheck.clones.find((c) => c.text.includes('next') && c.cls.includes('ink-nonlvonly'));
              assert.ok(wnextLv && wnextRest, 'Chrome Rose A: w_next splits lv vs non-lv under-pass clones');
              assert.deepEqual(wnextLv.lvColors, ['rgb(138, 25, 72)'], `Chrome Rose A: w_next .ink-math-lv strictly #8A1948, got ${JSON.stringify(wnextLv.lvColors)}`);
              assert.ok(wnextLv.colors.every((c) => c === 'rgb(138, 25, 72)' || c === 'rgba(0, 0, 0, 0)'), `Chrome Rose A: w_next \\lv has zero non-wine ink, got ${JSON.stringify(wnextLv.colors)}`);
              assert.ok(wnextRest.colors.includes('rgb(212, 39, 111)') && wnextRest.colors.every((c) => c === 'rgb(212, 39, 111)' || c === 'rgba(0, 0, 0, 0)'), `Chrome Rose A: w_next resting under-pass strictly #D4276F/transparent, got ${JSON.stringify(wnextRest.colors)}`);

              const gRest = domCheck.clones.find((c) => c.text.includes('g=2'));
              assert.ok(gRest, 'Chrome Rose A: g=2(w-3) resting under-pass clone present');
              assert.deepEqual(gRest.colors, ['rgb(212, 39, 111)'], `Chrome Rose A: g resting clone strictly #D4276F, got ${JSON.stringify(gRest.colors)}`);

              const balLab = domCheck.clones.find((c) => c.cls.includes('ink-lab-item') && c.text.includes('Balanced'));
              assert.ok(balLab, 'Chrome Rose A: Greek label island clone present');
              assert.deepEqual(balLab.colors, ['rgb(138, 25, 72)'], `Chrome Rose A: Balanced η = 0.25 clone strictly #8A1948, got ${JSON.stringify(balLab.colors)}`);

              assert.ok(domCheck.fgHtml.includes('data-focus-scale="1.000"') && /#8a1948/i.test(domCheck.fgHtml), 'Chrome Rose A: SVG scale 1.000 & #8A1948 hero shadow');
            }

            if (job.scene === 'A' && job.pal === 'night') {
              const nightCheck = await page.eval(`(() => {
                const fg = document.querySelector('.ink-layer-fg .ink-fg').innerHTML;
                const fxShims = document.querySelectorAll('.ink-math-fx svg[data-ink-overlay="glow"]').length;
                return { fg, fxShims };
              })()`);
              assert.ok(nightCheck.fg.includes('data-focus-scale="1.000"') && /#303078/i.test(nightCheck.fg) && nightCheck.fg.includes('data-band-op="1.000"') && /#5059c8/i.test(nightCheck.fg), 'Chrome Night A: N3b band #303078 op 1.0 + #5059C8 shadow');
              assert.ok(nightCheck.fxShims >= 1, 'Chrome Night A: math G4 shimmer rendered');
            }
          } finally {
            await page.close();
          }
        }
      });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
