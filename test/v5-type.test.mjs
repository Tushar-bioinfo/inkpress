import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  LOCKED_LOOK_FONTS,
  VIDEO_FONT_FAMILIES,
  CLASS_FONT_FAMILIES,
  buildSharedHead,
  buildHtmlBundle,
  buildPageBundle,
} from '../cli/bundle.mjs';
import { loadKit, loadSpecInput } from '../cli/kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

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
        save() {}, restore() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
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
    getElementById(id) {
      return findById(head, id) || findById(body, id) || null;
    },
    querySelector(sel) {
      if (sel.startsWith('#')) return this.getElementById(sel.slice(1));
      return null;
    },
    createElement(tag) { return new FakeEl(tag); },
    createElementNS(ns, tag) { return new FakeEl(tag, ns); },
  };

  const windowObj = {
    location: { search: '' },
    addEventListener() {},
    removeEventListener() {},
  };

  return { root, head, body, document, window: windowObj };
}

function makeEngineEnv({ withDom = false, withRiso = false, withMicro = false } = {}) {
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
  run('engine/tokens.js');
  if (withRiso) run('engine/riso.js');
  run('engine/ink.js');
  run('engine/looks.js');
  if (withMicro) run('engine/micro.js');
  return { Ink: ctx.Ink, ctx, dom, run };
}

test('Decision 1: mathInk tokens match across tokens.json, tokens.js, looks.js, and S.math defaults to mathInk', () => {
  const tokensJson = JSON.parse(read('engine/tokens.json'));
  assert.equal(tokensJson.palettes.rose.mathInk, '#2B1A4F');
  assert.equal(tokensJson.palettes.night.mathInk, '#F5EAD3');

  const { Ink, dom } = makeEngineEnv({ withDom: true });
  assert.equal(JSON.stringify(Ink.tokens), JSON.stringify(tokensJson));
  assert.equal(Ink.palette('rose').mathInk, '#2B1A4F');
  assert.equal(Ink.palette('night').mathInk, '#F5EAD3');
  assert.equal(Ink.resolveColor(Ink.palette('rose'), 'mathInk'), '#2B1A4F');
  assert.equal(Ink.resolveColor(Ink.palette('night'), 'mathInk'), '#F5EAD3');
  assert.equal(Ink.resolveColor({ ink: '#123456', paper: '#F4ECDD' }, 'mathInk'), '#123456', 'mathInk falls back to pal.ink when absent');

  // Verify looks.js fallback palettes (without tokens.js) match tokens.json exactly
  const looksCtx = vm.createContext({ Ink: {}, console: { warn() {} } });
  vm.runInContext(read('engine/looks.js'), looksCtx);
  assert.equal(JSON.stringify(looksCtx.Ink._palettes.rose), JSON.stringify(tokensJson.palettes.rose));
  assert.equal(JSON.stringify(looksCtx.Ink._palettes.night), JSON.stringify(tokensJson.palettes.night));

  Ink.scene({
    id: 'math-ink-default',
    dur: 1,
    draw(S) {
      S.math(400, 300, 't = 2.160', { id: 'def', size: 60 });
      S.math(400, 460, 't^* = 2.160', { id: 'explicit', size: 60, c: 'c3' });
    },
  });
  for (const [palId, expectedRaw, expectedTop] of [['rose', '#2B1A4F', '#6A4BA8'], ['night', '#F5EAD3', '#F5EAD3']]) {
    const ctrl = Ink.mount(dom.root, { scene: 'math-ink-default', look: 'plate', pal: palId, t: 0 });
    const overPane = dom.root.children[0].children[2].children[1];
    const mathLayer = overPane.children[1];
    const defNode = mathLayer.children.find((n) => n.dataset.latex === 't = 2.160');
    const expNode = mathLayer.children.find((n) => n.dataset.latex === 't^* = 2.160');
    assert.equal(defNode.dataset.c, 'mathInk', `${palId} S.math defaults to mathInk token`);
    assert.equal(defNode.dataset.rawColor, expectedRaw, `${palId} default mathInk rawColor`);
    assert.equal(defNode.style.color, expectedTop, `${palId} default mathInk rendered color`);
    if (palId === 'rose') {
      assert.equal(defNode.dataset.underColor, expectedRaw, 'rose default mathInk P1 duotone underColor');
    }
    assert.equal(expNode.style.color, Ink.palette(palId).c3, `${palId} explicit c3 math color preserved`);
    ctrl.destroy();
  }
});

test('Decision 1: engine/type.css encodes 1B + C1-0 rules and Ink.ensureCrayonFilter injects exact #crayon-c1-0', () => {
  const css = read('engine/type.css');
  assert.ok(css.includes('--ink-warm: #2B1A4F'), 'rose warm ink');
  assert.ok(css.includes('--ink-warm: #F5EAD3'), 'night warm ink');
  assert.ok(css.includes(':is(.ink-math-item, .icls, .eq, .lab) .katex'), 'scoped across video stage, class shell, and .eq/.lab');
  assert.match(css, /filter:\s*var\(--ink-crayon-filter,\s*URL\(#crayon-c1-0\)\)/i, 'C1-0 filter applied to .katex');
  assert.ok(css.includes(':where(') && css.includes("'Shantell Sans'") && css.includes('.mop:not(.op-symbol)'), '1B :where hand rule');
  assert.ok(css.includes('.mathnormal') && css.includes('KaTeX_Math') && css.includes('font-style: italic'), '1B italic variables');
  for (const sel of [
    '.sqrt > .root', '.sqrt .hide-tail', '.accent-body', '.delimcenter',
    '.delimsizing.size1', '.delimsizing.size2', '.delimsizing.size3', '.delimsizing.size4',
    '.delimsizing.mult', '.op-symbol.large-op', '.stretchy', '.frac-line',
  ]) {
    assert.ok(css.includes(sel), `metric-bound rule missing: ${sel}`);
  }
  assert.ok(css.includes('border-bottom-color: currentColor;'));
  assert.ok(css.includes('var(--ink-glow,'));

  const { Ink, dom } = makeEngineEnv({ withDom: true });
  const fx1 = Ink.ensureCrayonFilter(dom.document);
  const fx2 = Ink.ensureCrayonFilter(dom.document);
  assert.equal(fx1, fx2, 'ensureCrayonFilter must be idempotent');
  assert.equal(fx1.getAttribute('class'), 'ink-fx-defs');
  assert.equal(fx1.getAttribute('aria-hidden'), 'true');
  assert.ok(fx1.innerHTML.includes('id="crayon-c1-0"'));
  assert.ok(fx1.innerHTML.includes('baseFrequency="0.85"') && fx1.innerHTML.includes('scale="1.25"'));
  assert.ok(fx1.innerHTML.includes('baseFrequency="1.15 1.6"') && fx1.innerHTML.includes('slope="-14"') && fx1.innerHTML.includes('intercept="8.85"'));

  // Host HTML pages link engine/type.css
  for (const page of ['scene.html', 'lesson.html', 'fig.html']) {
    assert.ok(read(page).includes('href="engine/type.css"'), `${page} must link engine/type.css`);
  }
});

test('Decision 2B: plate retains Space Mono CAPS for legacy labels while adding sentence-case labelVideo & tabular JetBrains Mono', () => {
  const { Ink, dom } = makeEngineEnv({ withDom: true });
  const plate = Ink.look('plate');
  assert.equal(plate.capsLabel, true);
  assert.ok(plate.fonts.label.includes("'Space Mono'") && !plate.fonts.label.includes('KaTeX_Math'));
  assert.ok(plate.fonts.labelVideo.includes("'Space Mono'") && !plate.fonts.labelVideo.includes('KaTeX_Math'));
  assert.equal(plate.fonts.labelVideoWeight, 700);
  assert.equal(plate.fonts.labelVideoPreserveCase, true);
  assert.ok(plate.fonts.tabular.includes("'JetBrains Mono'"));
  assert.equal(plate.fonts.tabularWeight, 600);
  assert.equal(plate.fonts.tabularPreserveCase, true);

  Ink.scene({
    id: 'label-2b',
    dur: 1,
    draw(S) {
      S.label(400, 200, 'sample SD of individuals (s)', { font: 'labelVideo', size: 42, qual: true });
      S.label(400, 320, '× SE', { font: 'label', size: 36 });
      S.label(400, 440, '2.539', { font: 'tabular', size: 48 });
      S.label(400, 560, 'sample mean x\u0304 = 63.3 bpm', { font: 'labelVideo', size: 40 });
      S.label(400, 680, 'hand x\u0304', { font: 'hand', size: 40, preserveCase: true });
    },
  });
  const ctrl = Ink.mount(dom.root, { scene: 'label-2b', look: 'plate', pal: 'rose', t: 0 });
  const overPane = dom.root.children[0].children[2].children[1];
  const fgHtml = overPane.children[0].querySelector('.ink-fg').innerHTML;
  const mathLayer = overPane.children[1];
  assert.ok(fgHtml.includes('>sample SD of individuals (s)<'), 'labelVideo preserves sentence case');
  assert.ok(fgHtml.includes('data-qual="1"'), 'qual:true emits data-qual="1"');
  assert.ok(fgHtml.includes('>× SE<'), 'legacy plate.fonts.label keeps CAPS');
  assert.ok(fgHtml.includes('font-variant-numeric:tabular-nums'), 'tabular role emits tabular-nums');
  const labNode = mathLayer.children.find((n) => n.classList.contains('ink-lab-item'));
  assert.ok(labNode && labNode.innerHTML.includes('\\bar{x}'), 'S1 routes x̄ prose label to matched 1B KaTeX island');
  assert.ok(fgHtml.includes('>hand x\u0304<'), 'hand notes preserve combining macron');
  ctrl.destroy();
});

test('cli/bundle.mjs: LOCKED_LOOK_FONTS unchanged; VIDEO_FONT_FAMILIES & CLASS_FONT_FAMILIES + engine/type.css bundling', () => {
  assert.deepEqual([...LOCKED_LOOK_FONTS].sort(), ['Big Shoulders Display', 'Shantell Sans', 'Space Grotesk', 'Space Mono']);
  assert.deepEqual([...VIDEO_FONT_FAMILIES].sort(), ['Big Shoulders Display', 'JetBrains Mono', 'Shantell Sans', 'Space Grotesk', 'Space Mono']);
  assert.deepEqual([...CLASS_FONT_FAMILIES].sort(), ['Big Shoulders Display', 'Bricolage Grotesque', 'Inter Tight', 'JetBrains Mono', 'Shantell Sans', 'Space Grotesk', 'Space Mono']);

  const kit = loadKit();
  const pcaLoaded = loadSpecInput('pca-axis', kit);
  const pcaResolved = kit.Ink.resolve(pcaLoaded.spec, { comp: 'static', target: 'html' });
  const defaultHtml = buildHtmlBundle({ id: 'pca-axis', look: 'plate', pal: 'rose', fig: pcaResolved.fig, kitFiles: kit.kitFiles });
  assert.ok(defaultHtml.includes('crayon-c1-0'), 'default bundle inlines engine/type.css');
  assert.ok(!defaultHtml.includes("font-family: 'JetBrains Mono'"), 'default bundle omits parked JetBrains Mono');

  const videoHead = buildSharedHead({ looks: ['plate'], fontFamilies: VIDEO_FONT_FAMILIES });
  assert.ok(videoHead.fontsCss.includes("font-family: 'JetBrains Mono'"));
  assert.ok(!videoHead.fontsCss.includes("font-family: 'Inter Tight'"));
  assert.ok(videoHead.typeCss.includes('crayon-c1-0'));

  const classHtml = buildPageBundle({
    look: 'plate',
    pal: 'rose',
    tokens: kit.Ink.tokens,
    kitFiles: kit.kitFiles,
    fontFamilies: CLASS_FONT_FAMILIES,
    items: [{ id: 'pca-axis', fig: pcaResolved.fig, spec: pcaResolved.fig.spec }],
  });
  for (const fam of CLASS_FONT_FAMILIES) {
    assert.ok(classHtml.includes(`font-family: '${fam}'`), `CLASS bundle missing ${fam}`);
  }
  assert.ok(!classHtml.includes("font-family: 'Fraunces'"));
});

test('Decisions 3A & 4A + Engine Hooks: Rose sunlit pill + soft rim, Night --ink-glow, \\lv dims .38/.42, knockout, _cameraScale, clipToPlate, .ink-math-strike', () => {
  const { Ink, dom } = makeEngineEnv({ withDom: true, withRiso: true, withMicro: true });
  const rose = Ink.palette('rose');
  const night = Ink.palette('night');

  // F4-C textBacking emits ragged partial-height wax band (zero rounded pill, zero rim stroke, zero blur)
  const tb = Ink.riso.textBacking({ x: 100, y: 100, w: 180, h: 48 }, rose.c3, rose, { k: 1 });
  assert.ok(tb.includes('data-riso="wax-band"') && tb.includes('#6A4BA8') && tb.includes('mix-blend-mode:multiply'), 'F4-C rose wax band present');
  assert.ok(!tb.includes('rx=') && !/blur|drop-shadow/.test(tb), 'zero rounded pill or blur on rose textBacking');

  // Base CSS \lv dim constants + strike CSS
  Ink.ensureCrayonFilter(dom.document);
  Ink.scene({
    id: 'hooks-test',
    dur: 2,
    clipToPlate: true,
    draw(S) {
      S.tag(300, 180, '\\bar{x}', { math: true, c: 'c1', live: 1, qual: true });
      S.math(600, 320, '\\mathrm{SE} = \\dfrac{\\lv{9.5}}{\\sqrt{14}}', { id: 'lv_eq', size: 68, live: 1, qual: true });
      S.math(900, 480, '1.771', { id: 'trap_eq', size: 68, rejected: true });
      S.tagBody({ x: 100, y: 700, w: 140, h: 40 }, { c: 'c2', id: 'ko-tb' });
      Ink.micro.knockout(S, { x: 400, y: 700, w: 160, h: 50 });
      S.pip(700, 720, 10, { c: 'c2', filled: false });
    },
  });

  // Rose mount: sunlit pill + boxShadow soft hue rim on free math, no double-stack inside tag, strike above digits
  const ctrlRose = Ink.mount(dom.root, { scene: 'hooks-test', look: 'plate', pal: 'rose', t: 0 });
  const stageRose = dom.root.children[0];
  const baseCss = dom.document.getElementById('inkpress-base-css').textContent;
  assert.equal(Ink.riso.ROSE_FOCUS.dim, 0.35, 'locked B-1 ROSE_FOCUS.dim is 0.35');
  assert.ok(baseCss.includes('.ink-math-item.ink-has-lv .ink-math-dimq {\n        opacity: var(--ink-dimq-op, 0.35);'));
  assert.ok(baseCss.includes('.ink-math-item.ink-dark.ink-has-lv .ink-math-dimq {\n        opacity: 0.42;'));

  const contentViewport = stageRose.children[2];
  assert.equal(contentViewport.style.clipPath, 'inset(56px 56px 56px 56px round 6px)', 'clipToPlate sets CSS clip-path on viewport');

  const overPane = contentViewport.children[1];
  const fgHtml = overPane.children[0].querySelector('.ink-fg').innerHTML;
  assert.ok(fgHtml.includes('data-riso="knockout"'), 'knockout elements auto-tagged');
  assert.ok(!fgHtml.includes('<clipPath') || !fgHtml.includes('clip-path="url(#stage-plate'), 'no SVG plate clip-path attribute');

  const mathLayer = overPane.children[1];
  const tagMath = mathLayer.children.find((n) => n.dataset.latex === '\\bar{x}');
  const lvMath = mathLayer.children.find((n) => n.dataset.latex.includes('\\lv'));
  const trapMath = mathLayer.children.find((n) => n.dataset.latex === '1.771');

  assert.equal(tagMath.style.backgroundColor, '', 'tag math must not paint a pill container');
  assert.equal(tagMath.dataset.qual, '1');
  assert.equal(lvMath.style.backgroundColor, '', 'F4-C / L3: free live math has zero pill background on rose');
  assert.equal(lvMath.style.boxShadow, '', 'F4-C / L3: free live math has zero pill boxShadow on rose');
  assert.equal(lvMath.style.textShadow, '', 'zero glyph halo on rose');
  assert.equal(lvMath.dataset.qual, '1');

  assert.ok(!trapMath.classList.contains('ink-math-rejected'), 'R3 purges ink-math-rejected');
  const strikeSvg = trapMath.querySelector('svg.ink-math-strike');
  assert.equal(strikeSvg, null, 'R3 purges svg.ink-math-strike');
  assert.ok(fgHtml.includes('data-role="reject-bracket"'), 'rejected math emits R3 data-role="reject-bracket" in SVG');
  assert.ok(fgHtml.includes(rose.c2), 'R3 reject bracket uses rose.c2');
  const roseProbe = ctrlRose.probe(0);
  assert.ok(roseProbe.rejectedItems.length >= 1 && !roseProbe.hasStrikeOrCross, 'probe records rejectedItems with no strike/cross');
  ctrlRose.destroy();

  // Night mount: G4 .ink-glow-clone inside .ink-math-fx (zero shimmer), R3 reject bracket, legacy --ink-glow retired
  const ctrlNight = Ink.mount(dom.root, { scene: 'hooks-test', look: 'plate', pal: 'night', t: 0 });
  const contentViewportN = dom.root.children[0].children[2];
  const overPaneN = contentViewportN.children[1];
  const fgHtmlN = overPaneN.children[0].querySelector('.ink-fg').innerHTML;
  const mathLayerN = overPaneN.children[1];
  const lvNight = mathLayerN.children.find((n) => n.dataset && n.dataset.latex && n.dataset.latex.includes('\\lv'));
  const trapNight = mathLayerN.children.find((n) => n.dataset && n.dataset.latex === '1.771');
  const fxLayerN = mathLayerN.children.find((n) => n.classList && n.classList.contains('ink-math-fx'));
  assert.equal(lvNight.style.textShadow, '', 'Night glow must NOT sit on inline node.style.textShadow');
  assert.equal(lvNight.style.getPropertyValue('--ink-glow'), '', 'Legacy --ink-glow inline variable retired');
  assert.ok(fxLayerN, 'Night live math creates .ink-math-fx glow layer');
  assert.ok(fxLayerN.children.some((c) => c.dataset && c.dataset.inkGlowClone === '1' && c.classList.contains('ink-lvonly')), 'Night \\lv math emits G4 .ink-glow-clone.ink-lvonly');
  assert.equal(fxLayerN.children.filter((c) => c.innerHTML && c.innerHTML.includes('data-riso="shimmer"')).length, 0, 'Night N1 live math emits zero shimmer overlay');
  assert.equal(trapNight.querySelector('svg.ink-math-strike'), null, 'Night R3 purges svg.ink-math-strike');
  const fgDefsN = overPaneN.children[0].querySelector('defs')._raw || '';
  assert.ok(fgHtmlN.includes('data-role="reject-bracket"') && fgDefsN.includes(night.c2), 'Night rejected math emits R3 reject-bracket in night.c2');
  assert.ok(ctrlNight.probe(0).rejectBrackets.some((r) => r.id === 'trap_eq'), 'Night probe records trap_eq reject bracket');
  ctrlNight.destroy();

  // S._cameraScale stroke compensation: reg divides by camScale, print divides by sqrt(camScale), default 1
  const widthsAt = (camScale) => {
    const out = {};
    Ink.scene({
      id: `cam-${camScale ?? 'def'}`,
      dur: 1,
      draw(S) {
        if (camScale != null) S._cameraScale = camScale;
        S.g({ reg: true }, () => { S.line(100, 100, 500, 100, { w: 4, pen: 'felt' }); });
        S.line(100, 200, 500, 200, { w: 4, pen: 'felt' });
      },
    });
    const c = Ink.mount(dom.root, { scene: `cam-${camScale ?? 'def'}`, look: 'plate', pal: 'rose', t: 0 });
    const html = dom.root.children[0].children[2].children[1].children[0].querySelector('.ink-fg').innerHTML.replace(/<g data-riso="duotone"[^>]*>[\s\S]*?<\/g>/g, '');
    const ms = [...html.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
    out.reg = ms[0];
    out.print = ms[1];
    c.destroy();
    return out;
  };
  const w1 = widthsAt(undefined);
  const w4 = widthsAt(4);
  assert.equal(w1.reg, 4);
  assert.equal(w1.print, 4);
  assert.equal(w4.reg, 1, 'reg stroke divides by S._cameraScale (4 / 4 = 1)');
  assert.equal(w4.print, 2, 'print stroke divides by sqrt(S._cameraScale) (4 / 2 = 2)');
});

test('mathHtml disambiguates native Greek \\mu from legacy \\mu{...} mute macro', () => {
  const dom = makeDomStub();
  const ctxObj = {
    Ink: {},
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp,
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
  for (const rel of ['engine/tokens.js', 'engine/ink.js', 'engine/looks.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  const { Ink } = ctx;
  Ink.scene({
    id: 'mu-disambig',
    dur: 1,
    draw(S) {
      S.math(300, 200, 't = \\dfrac{\\bar{x}-\\mu}{s/\\sqrt{n}}', { id: 'greek', size: 60 });
      S.math(300, 400, '\\mu{2\\times 3}', { id: 'muted', size: 60 });
    },
  });
  const ctrl = Ink.mount(dom.root, { scene: 'mu-disambig', look: 'plate', pal: 'rose', t: 0 });
  const mathLayer = dom.root.children[0].children[2].children[1].children[1];
  const greekNode = mathLayer.children.find((n) => n.dataset.latex.includes('\\bar{x}-\\mu'));
  const mutedNode = mathLayer.children.find((n) => n.dataset.latex === '\\mu{2\\times 3}');
  assert.ok(greekNode.innerHTML.includes('class="katex"'), 'real KaTeX HTML generated');
  assert.ok(!greekNode.innerHTML.includes('katex-error'), 'Greek \\mu must render without katex-error');
  assert.ok(greekNode.innerHTML.includes('mathnormal">μ'), 'Greek \\mu renders italic variable');
  assert.ok(!mutedNode.innerHTML.includes('katex-error'), '\\mu{...} mute macro must render without katex-error');
  assert.ok(mutedNode.innerHTML.toLowerCase().includes(Ink.palette('rose').mute.toLowerCase()), '\\mu{...} keeps mute color');
  ctrl.destroy();
});

test('R2 Closure: Rose HTML reading-column tokens achieve WCAG AA (>= 4.5:1) via locked W1 under-print pens & zero retired hex/RGB triples', () => {
  const srgbLum = (hex) => {
    const clean = hex.replace('#', '');
    const rgb = [0, 2, 4].map((i) => {
      const c = parseInt(clean.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const wcagContrast = (a, b) => {
    const la = srgbLum(a);
    const lb = srgbLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  const shellCss = read('engine/class-shell.css');
  const shellJs = read('engine/class-shell.js');
  const typeCss = read('engine/type.css');

  const rootMatch = shellCss.match(/:root\s*\{([\s\S]*?)\}/);
  assert.ok(rootMatch, 'engine/class-shell.css defines :root variables');
  const rootVars = Object.create(null);
  for (const m of rootMatch[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    rootVars[m[1]] = m[2].trim();
  }
  const resolveCssVar = (name, depth = 0) => {
    assert.ok(depth < 6, `cyclic CSS var ${name}`);
    const val = rootVars[name];
    assert.ok(val, `missing :root variable ${name}`);
    const ref = val.match(/^var\((--[a-z0-9-]+)\)$/i);
    return ref ? resolveCssVar(ref[1], depth + 1) : val;
  };

  const paper = resolveCssVar('--paper');
  assert.equal(paper.toUpperCase(), '#F4ECDD');

  const expectedRoseText = {
    '--ink': '#2B1A4F',
    '--c1': '#6A4BA8',
    '--c2': '#6B0F2E',
    '--c3': '#3D1E7A',
    '--c4': '#C2187E',
    '--cz': '#6A4BA8',
    '--ce': '#6B0F2E',
    '--cs': '#3D1E7A',
    '--cp': '#C2187E',
  };
  for (const [tok, wantHex] of Object.entries(expectedRoseText)) {
    const got = resolveCssVar(tok).toUpperCase();
    assert.equal(got, wantHex, `${tok} resolves to locked W1 Rose ink ${wantHex}`);
    const ratio = wcagContrast(got, paper);
    assert.ok(ratio >= 4.5, `${tok} (${got}) on ${paper} must be >= 4.5:1 (got ${ratio.toFixed(2)}:1)`);
  }
  assert.equal(new Set(['--cz', '--ce', '--cs', '--cp'].map((k) => resolveCssVar(k).toUpperCase())).size, 4, '--cz/--ce/--cs/--cp are all visually distinct');

  const retiredRoseRe = /#(?:3A2766|7A6A93|EE4C8B|D4276F|4E3A9E|7E5DBD|AD0255|433193|DF73FF|4A1670)\b/i;
  for (const [label, src] of [['engine/class-shell.css', shellCss], ['engine/class-shell.js', shellJs], ['engine/type.css', typeCss]]) {
    assert.equal(retiredRoseRe.test(src), false, `${label} must contain ZERO retired Rose hexes`);
  }
  assert.equal(/\.ink-math-strike\b/.test(shellCss), false, 'stale .ink-math-strike comment removed from engine/class-shell.css');

  assert.ok(shellJs.includes('ROSE_PENS') && shellJs.includes('ROSE_FOCUS.pens'), 'engine/class-shell.js reads W1 Rose pen .under from Ink.riso');
  for (const underHex of ['#6B0F2E', '#3D1E7A', '#C2187E']) {
    assert.ok(shellJs.includes(underHex), `engine/class-shell.js includes locked W1 Rose under-print fallback ${underHex}`);
  }
  for (const nightHex of ['#6880F1', '#4CC9F0', '#F8348D', '#B95AF7']) {
    assert.ok(shellCss.includes(nightHex) && shellJs.includes(nightHex), `Night neon token ${nightHex} preserved`);
  }

  assert.ok(typeCss.includes('rgba(43, 26, 79, 0.14)'), 'engine/type.css uses #2B1A4F RGB triple (43, 26, 79)');
  assert.equal(/58\s*,\s*39\s*,\s*102/.test(typeCss), false, 'engine/type.css must not contain retired RGB triple 58, 39, 102');
});
