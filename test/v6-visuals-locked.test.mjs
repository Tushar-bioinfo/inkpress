import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  evaluate,
  wcagContrast,
  checkFocusRules,
  checkWaxBandHeight,
  checkLabelContainers,
  findGreekOutsideKatex,
  checkGreekFallback,
  checkTextBackdrop,
  checkNightFillStrength,
  checkNightBandContrast,
  isAllowedLightFilter,
  isAllowedNightGlowFilter,
} from '../tools/lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeDomStub() {
  const byId = new Map();
  function makeClassList() {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toggle: (c, f) => (f === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (f ? set.add(c) : set.delete(c))),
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
      classList: makeClassList(),
      _fgGroup: null,
      _defs: null,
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
      insertAdjacentHTML(_where, h) { _innerHTML += String(h || ''); },
      addEventListener() {},
      removeEventListener() {},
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
        if (el.className === 'ink-math-item' || el.classList.contains('ink-lab-item')) {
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
        if (sel === 'text[data-ink-text="1"]') {
          const out = [];
          const re = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
          let m;
          while ((m = re.exec(_innerHTML))) {
            const attrStr = m[1] || '';
            if (!/data-ink-text="1"/.test(attrStr)) continue;
            const kindM = /data-kind="([^"]+)"/.exec(attrStr);
            const szM = /data-size="([^"]+)"/.exec(attrStr);
            const xM = /\bx="([^"]+)"/.exec(attrStr);
            const yM = /\by="([^"]+)"/.exec(attrStr);
            const fontM = /data-font="([^"]+)"/.exec(attrStr);
            const txt = m[2].replace(/<[^>]+>/g, '');
            const nx = xM ? Number(xM[1]) : 400;
            const ny = yM ? Number(yM[1]) : 300;
            const nsz = szM ? Number(szM[1]) : 44;
            out.push({
              dataset: { kind: kindM ? kindM[1] : 'label', size: String(nsz) },
              textContent: txt,
              style: { fontWeight: '700', fontFamily: "'Space Mono', monospace" },
              getAttribute(k) {
                if (k === 'data-font') return fontM ? fontM[1] : null;
                if (k === 'transform') return null;
                return null;
              },
              getBoundingClientRect() {
                return { left: nx - 60, top: ny - nsz * 0.5, width: Math.max(40, txt.length * nsz * 0.55), height: nsz };
              },
              closest() { return null; },
            });
          }
          return out;
        }
        if (sel === '.ink-prose-run') {
          const out = [];
          const re = /<span class="ink-prose-run">([\s\S]*?)<\/span>/g;
          let m;
          while ((m = re.exec(_innerHTML))) {
            out.push({ textContent: m[1].replace(/<[^>]+>/g, '') });
          }
          return out;
        }
        return [];
      },
    };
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

function loadV6Env({ withKatex = true, withVideo = true } = {}) {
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
  if (withKatex) {
    vm.runInContext(read('engine/vendor/katex/katex.min.js'), ctx, { filename: 'engine/vendor/katex/katex.min.js' });
    dom.window.katex = ctx.katex;
  }
  const files = ['engine/tokens.js', 'engine/riso.js', 'engine/looks.js', 'engine/ink.js', 'engine/cue.js'];
  if (withVideo) files.push('engine/video-stage.js');
  for (const rel of files) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return { Ink: ctx.Ink, dom, ctx };
}

test('1. Oil-Pastel Background & Plate Frame (v3): pi=0.42, figs=[] (no calm band), original frame redrawn in pen:crayon', () => {
  const { Ink } = loadV6Env({ withKatex: false, withVideo: false });
  const plate = Ink.look('plate');
  assert.equal(plate.pastel, true, 'plate.pastel remains true');
  assert.equal(plate.calmBand, false, 'plate.calmBand is false (no calm band behind figures)');
  assert.equal(typeof Ink.riso.paintPastelBg, 'function', 'Ink.riso.paintPastelBg exported');
  const bgCalls = [];
  const orig = Ink.riso.paintPastelBg;
  Ink.riso.paintPastelBg = (ctx, pal, opts) => { bgCalls.push({ pal: pal.id, opts }); return orig(ctx, pal, opts); };
  const fakeCtx = {
    save() {}, restore() {}, fillRect() {}, drawImage() {}, beginPath() {}, rect() {}, fill() {},
  };
  plate.bg(fakeCtx, Ink.palette('rose'), Ink.makeRnd(1), { seed: 7, figs: [{ x: 100, y: 100, w: 600, h: 400 }] });
  plate.bg(fakeCtx, Ink.palette('night'), Ink.makeRnd(2), { seed: 7, figs: [{ x: 100, y: 100, w: 600, h: 400 }] });
  assert.equal(bgCalls.length, 2, 'plate.bg invokes paintPastelBg on both Rose and Night');
  for (const call of bgCalls) {
    assert.equal(call.opts.pi, 0.42, `${call.pal}: oil-pastel pi defaults to 0.42`);
    assert.deepEqual(Array.from(call.opts.figs), [], `${call.pal}: figs forced to [] (no calm band)`);
  }
  // Original plate frame redrawn in pen: 'crayon'
  const ornCalls = [];
  const mockS = {
    rect(x, y, w, h, st) { ornCalls.push({ m: 'rect', x, y, w, h, st }); },
    line(x1, y1, x2, y2, st) { ornCalls.push({ m: 'line', x1, y1, x2, y2, st }); },
    circle(cx, cy, r, st) { ornCalls.push({ m: 'circle', cx, cy, r, st }); },
  };
  plate.ornament(mockS);
  assert.ok(ornCalls.length >= 16, 'plate ornament draws outer/inner rects, 8 corner ticks, and 2 reg targets');
  assert.ok(ornCalls.every((c) => c.st && c.st.pen === 'crayon'), 'every plate ornament mark uses pen: "crayon"');
  const outer = ornCalls.find((c) => c.m === 'rect' && c.x === 36);
  const inner = ornCalls.find((c) => c.m === 'rect' && c.x === 50);
  assert.ok(outer && outer.st.w === 6.5, 'outer frame inset 36 w 6.5');
  assert.ok(inner && inner.st.w === 2.6 && inner.st.a === 0.65, 'inner frame inset 50 mute w 2.6 a 0.65');
});

test('2. Theme-keyed Focus Look v2 / W1: 1.0x scale, Rose 4-pen duotone (0.85/1.00, 0.35 dim + S2 blur, 0 breathe), Night N1 + G4', () => {
  const { Ink, dom } = loadV6Env();
  const rose = Ink.palette('rose');
  const night = Ink.palette('night');

  // Single-source ROSE_FOCUS table + waxBand verification
  assert.ok(Ink.riso.ROSE_FOCUS && Array.isArray(Ink.riso.ROSE_FOCUS.pals) && Ink.riso.ROSE_FOCUS.pals.length === 4, 'ROSE_FOCUS exports P1..P4');
  assert.deepEqual(Array.from(Ink.riso.ROSE_FOCUS.pals, (p) => [p.top, p.under]), [
    ['#6A4BA8', '#2B1A4F'],
    ['#FF5FA2', '#6B0F2E'],
    ['#C9A0FF', '#3D1E7A'],
    ['#D9C2FF', '#C2187E'],
  ]);
  assert.equal(Ink.riso.ROSE_FOCUS.breathe, undefined, 'Rose breathing retired in W1');
  assert.equal(Ink.riso.ROSE_FOCUS.dim, 0.35);
  assert.equal(Ink.riso.ROSE_FOCUS.blurPx, 1.2);
  assert.equal(Ink.riso.ROSE_FOCUS.fadeSec, 2.1);
  assert.equal(Ink.riso.ROSE_FOCUS.offsetScale, 0.75);
  assert.equal(Ink.riso.shadowPink(rose).toLowerCase(), '#3d1e7a', 'Rose shadowPink derives #3D1E7A from P3 under');
  const wbRose = Ink.riso.waxBand({ left: 500, right: 860, baseY: 500, H: 175 }, rose, { seed: 90 });
  assert.ok(wbRose.heightFrac <= 0.80 && Math.abs(wbRose.heightFrac - 0.72) < 1e-6, 'waxBand heightFrac defaults to 0.72 (<= 0.80)');
  assert.ok(wbRose.body.includes('data-riso="wax-band"'));
  assert.ok(wbRose.body.includes('filter="url(#crayon-c1-0)"'));
  assert.ok(wbRose.body.includes('mix-blend-mode:multiply'));
  assert.ok(wbRose.body.includes(rose.c1), 'Rose wax band uses P1 top #6A4BA8 (c1)');

  const wbNight = Ink.riso.waxBand({ left: 500, right: 860, baseY: 500, H: 175 }, night, { seed: 91 });
  assert.equal(wbNight.bandHex.toLowerCase(), '#303078', 'Night N3b band defaults to navy #303078');
  assert.equal(wbNight.bandOp, 1.0, `Night N3b band op is 1.0, got ${wbNight.bandOp}`);
  assert.ok(wbNight.contrast >= 3.0, `Night digit/band contrast >= 3.0, got ${wbNight.contrast}`);

  // Hard cap <= 0.80*H when caller requests > 0.80
  const wbCapped = Ink.riso.waxBand({ left: 500, right: 860, baseY: 500, H: 175 }, rose, { heightFrac: 0.96 });
  assert.equal(wbCapped.heightFrac, 0.80, 'waxBand caps heightFrac at 0.80 by default');

  // Always-on duotone on Rose even with zero live items, and W1 P1..P4 hue preservation + 0.35 sibling dim + S2 fixed-1.2 blur
  Ink.scene({
    id: 'f4c-hero-scene',
    dur: 3,
    draw(S, t) {
      S.focus({ style: 'legacy' });
      const liveHero = t >= 0.5 ? 1 : 0;
      S.focusNum(679, 320, 63.3, { dec: 1, size: 200, c: 'c3', live: liveHero, to: [679, 460], focusStyle: 'f4c' });
      S.label(1100, 320, 'sibling context', { font: 'labelVideo', size: 40, c: 'c2' });
    },
  });

  // Rose rest (t=0): duotone ALWAYS ON (0.85 underOp) + hue preserved + zero breathing
  {
    const root0 = dom.makeEl('div');
    const ctrl0 = Ink.mount(root0, { scene: 'f4c-hero-scene', look: 'plate', pal: 'rose', t: 0 });
    const pr0 = ctrl0.probe(0);
    const fg0 = root0.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
    assert.equal(pr0.duotoneActive, true, 'rose: duotone always on at rest (t=0)');
    assert.ok(fg0.includes('data-riso="duotone"'), 'rose: emits duotone under-print at rest');
    assert.equal(pr0.roseBreatheCount, 0, 'rose: zero breathing nodes at rest');
    const sibRest = pr0.items.find((it) => it.str.includes('sibling context'));
    assert.equal(sibRest.color.toLowerCase(), rose.c2.toLowerCase(), 'rose: resting c2 label keeps c2 hue');
    assert.equal(sibRest.underOp, 0.85, 'rose: resting duotone underOp is 0.85');
    ctrl0.destroy();
  }

  for (const palId of ['rose', 'night']) {
    const root = dom.makeEl('div');
    const ctrl = Ink.mount(root, { scene: 'f4c-hero-scene', look: 'plate', pal: 'rose', t: 1.1 });
    if (palId === 'night') ctrl.set({ pal: 'night' });
    const fgSvg = root.children[0].children[2].children[1].children[0];
    const fgHtml = fgSvg._fgGroup.innerHTML;
    const defsHtml = fgSvg._defs ? fgSvg._defs._raw : '';
    const pr = ctrl.probe(1.1);
    assert.ok(fgHtml.includes('data-focus-scale="1.000"'), `${palId}: 1.000 scale (1.08x retired)`);
    assert.ok(!fgHtml.includes('scale(1.0800)'), `${palId}: zero 1.08x scaling transform`);
    assert.ok(fgHtml.includes('data-riso="wax-band"'), `${palId}: ragged partial band emitted`);
    assert.ok(fgHtml.includes('filter="url(#crayon-c1-0)"'), `${palId}: crayon tooth applied`);
    assert.ok(fgHtml.includes(palId === 'rose' ? 'opacity="0.350"' : 'opacity="0.420"'), `${palId}: sibling fade 0.35 / 0.42`);
    if (palId === 'rose') {
      assert.ok(/#c9a0ff/i.test(fgHtml) && /#3d1e7a/i.test(fgHtml) && fgHtml.includes('mix-blend-mode:multiply'), 'rose: focused c3 keeps P3 #C9A0FF over #3D1E7A multiply (zero hue shift)');
      assert.ok(/#ff5fa2/i.test(fgHtml) && /#6b0f2e/i.test(fgHtml), 'rose: resting sibling keeps c2 P2 #FF5FA2 / #6B0F2E (no flip)');
      assert.ok(!/drop-shadow\(|feDropShadow/i.test(fgHtml), 'rose: zero drop-shadow filters');
      const expBlurPx = Ink.riso.ROSE_FOCUS.blurPx;
      assert.ok(fgHtml.includes(`stdDeviation="${expBlurPx}"`) && fgHtml.includes('operator="arithmetic"'), `rose: S2 fixed-${expBlurPx} feComposite blur present on dimmed sibling`);
      assert.ok(pr.blurFilters.length >= 1 && pr.blurFilters.every((bf) => bf.dimmed && !bf.onFocused && !bf.onStructure && bf.stdDeviation === expBlurPx), `rose: blurFilters strictly on dimmed non-structure items at sigma=${expBlurPx}`);
      assert.equal(pr.roseBreatheCount, 0, 'rose: zero breathing');
      assert.equal(pr.duotoneActive, true, 'rose: duotoneActive reported');
    } else {
      assert.ok(/#303078/i.test(fgHtml) && fgHtml.includes('data-band-op="1.000"'), 'night: N3b navy band #303078 @ 1.0');
      assert.ok(/#5059c8/i.test(fgHtml) && fgHtml.includes('fill-opacity="0.450"') && fgHtml.includes('mix-blend-mode:screen'), 'night: #5059C8 shadow @ 0.45 screen');
      assert.ok(fgHtml.includes('data-riso="glow"') && fgHtml.includes('data-glow="num"') && fgHtml.includes('filter="url(#ink-glow-b') && (defsHtml + fgHtml).includes('id="ink-glow-b'), 'night: G4 blur glow layers + ink-glow-b* defs');
      assert.ok(!/drop-shadow\(|feDropShadow/i.test(fgHtml), 'night: zero drop-shadow filters');
      assert.equal(pr.nightBreatheCount, 0, 'night: zero breathing (W2 preserved)');
      assert.equal(pr.duotoneActive, false, 'night: duotoneActive false');
    }
    assert.equal(pr.focusContainers.length, 0, `${palId}: zero focusContainers`);
    assert.equal(pr.focusBlurs.length, 0, `${palId}: zero disallowed focusBlurs`);
    assert.equal(pr.waxBands.length, 1, `${palId}: probe records waxBand metadata`);
    assert.ok(pr.waxBands[0].heightFrac <= 0.80, `${palId}: wax band <= 0.80*H`);
    const lintRes = evaluate([{ t: 1.1, probe: pr }], { comp: 'static', enforceGraphicFill: false });
    assert.equal(lintRes.checks.focusNoContainer, 0, `${palId}: focusNoContainer passes`);
    assert.equal(lintRes.checks.focusBlurOnlyDimmed, 0, `${palId}: focusBlurOnlyDimmed passes`);
    assert.equal(lintRes.checks.waxBandHeight, 0, `${palId}: waxBandHeight passes`);
    assert.equal(lintRes.checks.nightBandContrast, 0, `${palId}: nightBandContrast passes`);
    assert.equal(lintRes.checks.noContainerGlow, 0, `${palId}: noContainerGlow passes`);
    assert.equal(lintRes.checks.rosePensOnly, 0, `${palId}: rosePensOnly passes`);
    assert.equal(lintRes.checks.noBreathe, 0, `${palId}: noBreathe passes`);
    ctrl.destroy();
  }

  // focusMaxScale locked to 1.0 rejects legacy 1.08x scaling
  assert.equal(checkFocusRules({ focusItems: [{ kind: 'num', str: '63.3', scale: 1.08 }], palette: rose }).pass, false);
});

test('3. L3 Open Editorial Labels: capsule S.tag retired everywhere, bare #crayon-c1-0 hue type + optional 4B underline/leader + 28px clear zone', () => {
  const { Ink, dom } = loadV6Env();
  let tagRet = null;
  Ink.scene({
    id: 'l3-open-labels',
    dur: 2,
    draw(S) {
      tagRet = S.tag(460, 260, '95% CI for μ = ?', { c: 'c2', size: 44, preserveCase: true, underline: true, live: 1 });
      S.tag(1200, 260, 'tail 0.025', { c: 'c3', size: 40, preserveCase: true, to: [1165, 360] });
    },
  });
  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: 'l3-open-labels', look: 'plate', pal: 'rose', t: 1 });
  const overPane = root.children[0].children[2].children[1];
  const fgHtml = overPane.children[0]._fgGroup.innerHTML;
  const pr = ctrl.probe(1);

  assert.ok(tagRet && tagRet.clearPad === 28, 'L3 S.tag returns 28 px clearPad');
  assert.ok(tagRet.clearZone && Math.round(tagRet.clearZone.w - tagRet.w) === 56, 'L3 clearZone adds 28 px on each side');
  assert.ok(tagRet.anchors && tagRet.anchors.top && tagRet.anchors.bottom, 'L3 S.tag preserves connector anchors');
  assert.ok(!fgHtml.includes('data-riso="tag"'), 'Zero capsule pill emitted for S.tag');
  assert.ok(fgHtml.includes('data-riso="l3-underline"'), 'Optional L3 partial 4B underline emitted');
  assert.ok(fgHtml.includes('data-riso="l3-leader"'), 'Optional L3 4B leader + crayon dot emitted');
  assert.equal(pr.labelContainers.length, 0, 'Zero label containers in probe');
  // focusMark('container', { tag: true }) returns empty in both Rose and Night
  for (const pal of [Ink.palette('rose'), Ink.palette('night')]) {
    const fm = Ink.riso.focusMark('container', { box: { x: 10, y: 10, w: 120, h: 40 }, tag: true }, pal.c3, pal, { k: 1 });
    assert.equal(fm.behind, '', 'zero tag container behind glow');
    assert.equal(fm.front, '', 'zero tag container front keyline');
  }
  ctrl.destroy();
});

test('4. S1 Crayon Writing Everywhere + Matched KaTeX Greek Islands + Small-size #crayon-c1-sm tooth', () => {
  const { Ink, dom } = loadV6Env();
  const css = read('engine/type.css');
  assert.ok(css.includes('--ink-island-scale: 1.12em'), 'type.css sets k = 1.12');
  assert.ok(css.includes('--ink-island-stem: 0.027em'), 'type.css sets +0.027em stem');
  assert.ok(css.includes('ink-crayon-sm'), 'type.css wires small-size #crayon-c1-sm');

  // looks.js label font stack drops KaTeX_Math fallback
  const plate = Ink.look('plate');
  assert.ok(plate.fonts.label.includes("'Space Mono'") && !plate.fonts.label.includes('KaTeX_Math'), 'plate label stack drops KaTeX fallback');
  assert.ok(plate.fonts.labelVideo.includes("'Space Mono'") && !plate.fonts.labelVideo.includes('KaTeX_Math'), 'plate labelVideo stack drops KaTeX fallback');

  // ensureCrayonFilter injects BOTH #crayon-c1-0 and #crayon-c1-sm
  const fx = Ink.ensureCrayonFilter(dom.document);
  assert.ok(fx.innerHTML.includes('id="crayon-c1-0"') && fx.innerHTML.includes('id="crayon-c1-sm"'), 'Both #crayon-c1-0 and #crayon-c1-sm injected');
  assert.equal(Ink.crayonFilterFor(44, 1), 'crayon-c1-0');
  assert.equal(Ink.crayonFilterFor(28, 1), 'crayon-c1-sm', 'Small text <= 30px automatically selects #crayon-c1-sm');
  assert.equal(Ink.crayonFilterFor(34, 0.38), 'crayon-c1-sm', 'Small muted text (<=36px at 0.38) automatically selects #crayon-c1-sm');

  // splitSymbolIslands parses Greek, combining macrons, tuples, and math variables cleanly
  const segs1 = Ink.splitSymbolIslands('unseen population (μ, σ)');
  assert.deepEqual(JSON.parse(JSON.stringify(segs1)), [{ kind: 'prose', text: 'unseen population ' }, { kind: 'math', tex: '(\\mu, \\sigma)' }]);
  const segs2 = Ink.splitSymbolIslands('sample mean x\u0304 = 63.3 bpm');
  assert.ok(segs2.some((s) => s.kind === 'math' && s.tex === '\\bar{x}'), 'x̄ routes to \\bar{x} KaTeX island');
  const segs3 = Ink.splitSymbolIslands('sample SD s = 9.5');
  assert.ok(segs3.some((s) => s.kind === 'math' && s.tex === 's'), 's = 9.5 routes s to KaTeX island');

  Ink.scene({
    id: 's1-islands-scene',
    dur: 2,
    draw(S) {
      S.text(400, 200, 'sample mean x\u0304 = 63.3 bpm', { size: 42, c: 'c3' });
      S.label(400, 320, 'unseen population (μ, σ)', { font: 'labelVideo', size: 40, c: 'c2' });
      S.tag(400, 440, '95% CI for μ = ?', { size: 42, c: 'c4', preserveCase: true });
      S.label(400, 560, 'NIGHT', { size: 34, c: 'mute', a: 0.38 });
      S.math(1100, 320, '\\mathrm{SE} = \\dfrac{9.5}{\\sqrt{14}}', { size: 72, live: 1 });
    },
  });

  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: 's1-islands-scene', look: 'plate', pal: 'night', t: 0 });
  const overPane = root.children[0].children[2].children[1];
  const fgHtml = overPane.children[0]._fgGroup.innerHTML;
  const mathLayer = overPane.children[1];
  const pr = ctrl.probe(0);

  // Small muted SVG label "NIGHT" gets #crayon-c1-sm
  assert.ok(fgHtml.includes('filter="url(#crayon-c1-sm)"'), 'Small muted Space Mono uses #crayon-c1-sm');
  // Greek/macron labels routed to HTML .ink-lab-item with .katex islands
  const labNodes = mathLayer.children.filter((n) => n.classList.contains('ink-lab-item'));
  assert.equal(labNodes.length, 3, 'All 3 Greek/macron prose labels routed to matched KaTeX islands');
  for (const n of labNodes) {
    assert.ok(n.innerHTML.includes('class="katex"'), 'KaTeX island rendered inside .ink-lab-item');
    assert.equal(n.style.filter, '', 'Zero inline blur/drop-shadow filter on .ink-lab-item');
  }
  // Night live S.math has ZERO drop-shadow blur
  const eqNode = mathLayer.children.find((n) => (String(n.className || '').split(/\s+/).includes('ink-math-item') || n.classList.contains('ink-math-item')) && !n.classList.contains('ink-lab-item'));
  assert.equal(eqNode.style.filter, '', 'Night live S.math has zero drop-shadow blur');
  assert.equal(pr.greekOutsideKatex.length, 0, 'Zero Greek outside KaTeX in probe');
  const lintRes = evaluate([{ t: 0, probe: pr }], { comp: 'static', enforceGraphicFill: false });
  assert.equal(lintRes.checks.greekOutsideKatex, 0);
  assert.equal(lintRes.checks.focusBlurOnlyDimmed, 0);
  ctrl.destroy();
});

test('5. Active Cinematography (Ink.video): cutaway (Table <-> Curve AUC & e^x ramp), contrast, split, zoom with zero flicker or layout jump', () => {
  const { Ink } = loadV6Env({ withKatex: false, withVideo: true });
  const episode = {
    id: 'active-cine',
    scenes: [{
      id: 's03',
      initialParts: ['table'],
      beats: [
        {
          id: 's03.a',
          narration: 'Look at 1.771 in the table [pause 0.5] now switch to the t curve AUC [pause 0.5] and back to the table.',
          durSec: 9,
          subCues: [
            { at: 'clause:1', cutaway: { to: 'curve', returnAt: 'clause:2', retireDur: 0.3, breathSec: 0.1, enterDur: 0.35 } },
          ],
        },
        {
          id: 's03.b',
          narration: 'Cut to the e^x ramp cutaway, then split table and curve side by side, then zoom into the tail.',
          durSec: 10,
          cutaway: { to: 'exp_ramp', focus: 'exp_ramp' },
          subCues: [
            { at: 'clause:1', split: { left: 'table', right: 'curve', ratio: 0.48, gutter: 48 } },
            { at: 'clause:2', contrast: { left: 'table', right: 'curve', focus: 'curve' }, zoom: { target: 'curve', scale: 1.4, dur: 0.8 } },
          ],
        },
      ],
    }],
  };
  const assets = {
    parts: {
      table: { box: { x: 140, y: 180, w: 680, h: 620 }, draw() {} },
      curve: { box: { x: 960, y: 180, w: 780, h: 620 }, draw() {} },
      exp_ramp: { box: { x: 320, y: 200, w: 1280, h: 640 }, draw() {} },
    },
    order: ['table', 'curve', 'exp_ramp'],
  };
  const tl = Ink.video.compileTimeline(episode, null);
  const resolvedAssets = { parts: assets.parts, anchors: { table: assets.parts.table.box, curve: assets.parts.curve.box, exp_ramp: assets.parts.exp_ramp.box }, order: assets.order };

  // Beat 1 start: table visible, curve hidden
  const fStart = Ink.video.evaluateFrame(tl, 0.2, resolvedAssets, false, null);
  assert.equal(fStart.partStates.table.visible, true);
  assert.equal(fStart.partStates.curve.visible, false);

  // Mid Beat 1 cutaway: curve visible, cutaway active
  const cutOp = tl.cutawayOps[0];
  const fCut = Ink.video.evaluateFrame(tl, cutOp.t0 + 0.45, resolvedAssets, false, null);
  assert.equal(fCut.cutaway.active, true);
  assert.equal(fCut.partStates.curve.visible, true);
  assert.equal(fCut.partStates.table.visible, false);

  // Beat 1 return: table restored cleanly
  const fRet = Ink.video.evaluateFrame(tl, cutOp.t1 + 0.9, resolvedAssets, false, null);
  assert.equal(fRet.partStates.table.visible, true);
  assert.equal(fRet.partStates.curve.visible, false);

  // Continuity check across back-and-forth transitions (no abrupt alpha jump > 0.25 in a 0.02s step)
  let prevTableA = Ink.video.evaluateFrame(tl, 0, resolvedAssets, false, null).partStates.table.rawA;
  for (let t = 0.02; t <= tl.dur; t += 0.02) {
    const fr = Ink.video.evaluateFrame(tl, t, resolvedAssets, false, null);
    const curA = fr.partStates.table.rawA;
    assert.ok(Math.abs(curA - prevTableA) <= 0.25, `table alpha smooth at t=${t.toFixed(2)}: ${prevTableA} -> ${curA}`);
    prevTableA = curA;
  }

  // Beat 2: split exposes deterministic left/right slots and both parts visible
  const spOp = tl.splitOps[0];
  const fSplit = Ink.video.evaluateFrame(tl, spOp.t0 + 0.6, resolvedAssets, false, null);
  assert.equal(fSplit.split.active, true);
  assert.ok(fSplit.split.slots && fSplit.split.slots.left.w > 700 && fSplit.split.slots.right.w > 700);
  assert.equal(fSplit.partStates.table.visible, true);
  assert.equal(fSplit.partStates.curve.visible, true);
  assert.equal(fSplit.partStates.exp_ramp.visible, false);

  // Beat 2: initial focus on exp_ramp smoothly dims table to 0.35 Rose over 2.1s; contrast later focuses curve + zoom pushes camera > 1.0
  assert.equal(Ink.video.POINT_PAUSE_SEC, 1.3, 'POINT_PAUSE_SEC updated to 1.3 per Phase-0 lock');
  const fOps = Array.isArray(tl.focusOps) ? tl.focusOps : [];
  assert.ok(fOps.length > 0, 'focusOps populated for Beat 2 cutaway focus');
  const fRampMid = Ink.video.evaluateFrame(tl, fOps[0].t + 1.05, resolvedAssets, false, null);
  assert.ok(Math.abs(fRampMid.dimOthers - 0.675) < 0.04, `first focus smoothly dims partner (~0.675 mid-ramp), got ${fRampMid.dimOthers}`);
  assert.ok(Math.abs(fSplit.partStates.table.dim - 0.35) < 0.02, `re-entered table settles to 0.35 Rose dim during split, got ${fSplit.partStates.table.dim}`);
  const ctOp = tl.contrastOps[0];
  const fContrastMid = Ink.video.evaluateFrame(tl, ctOp.t0 + 1.05, resolvedAssets, false, null);
  assert.equal(fContrastMid.contrast.active, true);
  assert.ok(fContrastMid.partStates.curve.live > 0.5, `contrast focuses curve smoothly over 1.8s (got ${fContrastMid.partStates.curve.live})`);
  assert.ok(Math.abs(fContrastMid.partStates.table.dim - 0.35) < 0.02, `contrast preserves smooth 0.35 Rose dim, got ${fContrastMid.partStates.table.dim}`);
  assert.ok(fContrastMid.cam.scale > 1.05, `zoom shorthand activates camera push, got scale=${fContrastMid.cam.scale}`);
});

test('6. Generalized Visual Linter Gates in tools/lint.mjs catch all V6 defects and pass clean F4-C/L3/S1 frames', () => {
  const nightPal = JSON.parse(read('engine/tokens.json')).palettes.night;
  const rosePal = JSON.parse(read('engine/tokens.json')).palettes.rose;

  // Light filter allowlist accepts #crayon-c1-0 AND #crayon-c1-sm, rejects blur/drop-shadow; Night allows #ink-glow-b* & engineGlow blurs
  assert.equal(isAllowedLightFilter('url(#crayon-c1-0)'), true);
  assert.equal(isAllowedLightFilter('url(#crayon-c1-sm)'), true);
  assert.equal(isAllowedLightFilter({ kind: 'svg-filter', id: 'crayon-c1-sm', value: 'url(#crayon-c1-sm)', hasBlur: false }), true);
  assert.equal(isAllowedLightFilter('blur(4px)'), false);
  assert.equal(isAllowedLightFilter('drop-shadow(0 0 8px #F8348D)'), false);
  assert.equal(isAllowedNightGlowFilter('url(#ink-glow-b10)'), true);
  assert.equal(isAllowedNightGlowFilter('url(#ink-glow-b3_5)'), true);
  assert.equal(isAllowedNightGlowFilter({ kind: 'svg-filter', id: 'ink-glow-b10', value: 'url(#ink-glow-b10)', hasBlur: true }), true);
  assert.equal(isAllowedNightGlowFilter({ kind: 'css-filter', value: 'blur(10.0px)', engineGlow: true }), true);
  assert.equal(isAllowedNightGlowFilter({ kind: 'css-filter', value: 'blur(8px)', engineGlow: false }), false);
  assert.equal(isAllowedNightGlowFilter('drop-shadow(0 0 8px #F8348D)'), false);

  // Gate A: focusNoContainer & focusBlurOnlyDimmed (Rose allows S2 blur only on dimmed siblings; Night allows engineGlow blur, rejects drop-shadow/scale > 1.0)
  const nightPassGlow = checkFocusRules({
    filters: [{ kind: 'svg-filter', id: 'ink-glow-b10', value: 'url(#ink-glow-b10)', hasBlur: true, engineGlow: true }],
    focusBlurs: [],
    focusItems: [{ kind: 'num', str: '63.3', scale: 1.0 }],
    palette: nightPal,
  });
  assert.equal(nightPassGlow.pass, true);
  const roseRejectGlow = checkFocusRules({
    filters: [{ kind: 'svg-filter', id: 'ink-glow-b10', value: 'url(#ink-glow-b10)', hasBlur: true, engineGlow: true }],
    focusBlurs: [{ kind: 'svg-filter', value: 'url(#ink-glow-b10)' }],
    focusItems: [{ kind: 'num', str: '63.3', scale: 1.0 }],
    palette: rosePal,
  });
  assert.equal(roseRejectGlow.pass, false);

  const badFocus = evaluate([{
    t: 0,
    probe: {
      items: [{ kind: 'num', str: '63.3', size: 200, box: { x: 600, y: 200, w: 340, h: 180 } }],
      heroBox: { x: 200, y: 120, w: 1200, h: 720 },
      inkBox: { x: 200, y: 120, w: 1200, h: 720 },
      focusContainers: [{ kind: 'html-focus-pill', str: '63.3' }],
      focusBlurs: [{ kind: 'css-filter', value: 'drop-shadow(0 0 12px #F8348D)' }],
      focusItems: [{ kind: 'num', str: '63.3', scale: 1.08 }],
      palette: nightPal,
    },
  }], { comp: 'static' });
  assert.equal(badFocus.pass, false);
  assert.ok(badFocus.fails.some((f) => f.check === 'focusNoContainer'));
  assert.ok(badFocus.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));

  // Gate B: waxBandHeight (> 0.8*H fails; >= 0.9*H also fails boxedText/wireframeTextBox)
  const badBand = evaluate([{
    t: 0,
    probe: {
      items: [{ kind: 'num', str: '63.3', size: 200, box: { x: 600, y: 200, w: 340, h: 180 } }],
      heroBox: { x: 200, y: 120, w: 1200, h: 720 },
      inkBox: { x: 200, y: 120, w: 1200, h: 720 },
      waxBands: [{ heightFrac: 0.95, str: '63.3', box: { x: 580, y: 190, w: 380, h: 200 }, dark: false }],
      palette: rosePal,
    },
  }], { comp: 'static' });
  assert.equal(badBand.pass, false);
  assert.ok(badBand.fails.some((f) => f.check === 'waxBandHeight'));
  assert.ok(badBand.fails.some((f) => f.check === 'boxedText'));
  assert.ok(badBand.fails.some((f) => f.check === 'wireframeTextBox'));
  assert.equal(checkWaxBandHeight([{ heightFrac: 0.72 }]).pass, true);

  // Gate C: L3 labelContainer
  const badLabel = evaluate([{
    t: 0,
    probe: {
      items: [{ kind: 'tag', str: 'tail 0.025', size: 40, box: { x: 800, y: 300, w: 220, h: 48 } }],
      heroBox: { x: 200, y: 120, w: 1200, h: 720 },
      inkBox: { x: 200, y: 120, w: 1200, h: 720 },
      labelContainers: [{ kind: 'tagBody', str: 'tail 0.025', box: { x: 776, y: 290, w: 268, h: 68 } }],
      palette: rosePal,
    },
  }], { comp: 'static' });
  assert.equal(badLabel.pass, false);
  assert.ok(badLabel.fails.some((f) => f.check === 'labelContainer'));
  assert.equal(checkLabelContainers({ labelContainers: [] }).pass, true);

  // Gate D: greekFallback (and greekOutsideKatex count alias)
  const badGreek = evaluate([{
    t: 0,
    probe: {
      items: [{ kind: 'label', str: 'unseen population (μ, σ)', size: 40, box: { x: 400, y: 300, w: 480, h: 48 } }],
      heroBox: { x: 200, y: 120, w: 1200, h: 720 },
      inkBox: { x: 200, y: 120, w: 1200, h: 720 },
      palette: rosePal,
    },
  }], { comp: 'static' });
  assert.equal(badGreek.pass, false);
  assert.ok(badGreek.fails.some((f) => f.check === 'greekFallback'));
  assert.equal(badGreek.checks.greekFallback, 1);
  assert.equal(badGreek.checks.greekOutsideKatex, 1);
  // Passes when routed through KaTeX islands
  assert.equal(checkGreekFallback({ items: [{ kind: 'label', str: 'unseen population (μ, σ)', hasKatexIslands: true }] }).pass, true);
  assert.equal(findGreekOutsideKatex({ items: [{ kind: 'label', str: 'unseen population (μ, σ)', hasKatexIslands: true }] }).pass, true);

  // Gate E: nightBandContrast
  const badNightBand = checkNightBandContrast([{
    dark: true, fgHex: nightPal.c3, bandHex: nightPal.c4, paperHex: nightPal.paper, bandOp: 1.0, str: '63.3',
  }], nightPal);
  assert.equal(badNightBand.pass, false, 'Full-strength Night violet band under magenta fails contrast');
  assert.ok(badNightBand.violations[0].contrast < 3.0);

  const goodNightBand = checkNightBandContrast([{
    dark: true, fgHex: nightPal.c3, bandHex: nightPal.c4, paperHex: nightPal.paper, bandOp: 0.50, str: '63.3',
  }], nightPal);
  assert.equal(goodNightBand.pass, true, 'Night violet band at op=0.50 passes >= 3.0 contrast');
  assert.ok(goodNightBand.checked[0].contrast >= 3.0);
  assert.ok(wcagContrast('#F5EAD3', '#15122B') > 12);

  // Gate F: textBackdrop ("Nothing behind text"; hero wax band <= 0.8*H and thin accent bar <= 30px exempt)
  const badBackdrop = evaluate([{
    t: 0,
    probe: {
      items: [{ kind: 'math', str: 'SE = 2.539', size: 60, box: { x: 200, y: 180, w: 420, h: 90 } }],
      heroBox: { x: 200, y: 120, w: 1200, h: 720 },
      inkBox: { x: 200, y: 120, w: 1200, h: 720 },
      textBackdrops: [{ kind: 'crayon-wash', str: 'SE = 2.539', box: { x: 130, y: 140, w: 750, h: 170 } }],
      palette: rosePal,
    },
  }], { comp: 'static' });
  assert.equal(badBackdrop.pass, false);
  assert.ok(badBackdrop.fails.some((f) => f.check === 'textBackdrop'));
  assert.equal(checkTextBackdrop({
    textBackdrops: [{ kind: 'crayon-wash', str: 'title', box: { x: 590, y: 906, w: 790, h: 28 } }],
    waxBands: [{ heightFrac: 0.72, str: '63.3' }],
  }).pass, true, 'thin accent bar <= 30px and hero wax band <= 0.8*H are exempt from textBackdrop');

  // Gate G: nightFillStrength (large non-wash Night crayon fills <= 0.55x Rose / <= 0.78 op)
  const badNightFill = evaluate([{
    t: 0,
    probe: {
      items: [{ kind: 'label', str: 'SE', size: 54, box: { x: 500, y: 470, w: 80, h: 54 } }],
      heroBox: { x: 200, y: 120, w: 1200, h: 720 },
      inkBox: { x: 200, y: 120, w: 1200, h: 720 },
      nightCrayonFills: [{ c: 'c2', box: { x: 413, y: 370, w: 269, h: 240 }, area: 64560, dark: true, fillStrengthScale: 1.0, groupOp: 1.0 }],
      palette: nightPal,
    },
  }], { comp: 'static' });
  assert.equal(badNightFill.pass, false);
  assert.ok(badNightFill.fails.some((f) => f.check === 'nightFillStrength'));
  assert.equal(checkNightFillStrength({
    palette: nightPal,
    nightCrayonFills: [{ c: 'c2', box: { x: 413, y: 370, w: 269, h: 240 }, area: 64560, dark: true, fillStrengthScale: 0.5, groupOp: 0.72 }],
  }).pass, true);
});

test('7. V6 v3 Delta: invisible S.plotBox, retired at-rest heroPatch, bold-italic KaTeX Greek islands + NBSP + S.note Greek, Night crayonDark dimming', () => {
  const { Ink, dom } = loadV6Env();
  const css = read('engine/type.css');
  assert.ok(css.includes('.katex .boldsymbol') && css.includes('font-weight: 700') && css.includes('font-style: italic'), 'type.css preserves .boldsymbol in KaTeX_Math 700 italic');
  assert.ok(css.includes(':is(.ink-lab-item, .lab) .katex :is(.mathnormal, .boldsymbol)'), 'label islands use KaTeX_Math-BoldItalic (700 italic)');

  Ink.scene({
    id: 'v3-delta-scene',
    dur: 2,
    draw(S) {
      S.plotBox(140, 120, 1500, 800);
      S.line(220, 820, 1540, 820, { c: 'ink', w: 4, axis: true });
      S.num(500, 420, 60, { dec: 0, size: 150, c: 'c3', live: 0 });
      S.tag(900, 260, '95% CI for μ = ?', { c: 'c3', size: 38, preserveCase: true });
      S.note(1200, 460, 's ≠ σ', { c: 'c2', size: 44 });
      S.crayon([[400, 560], [720, 560], [720, 760], [400, 760]], { c: 'c2', fa: 0.60, mis: 3, edge: false, seed: 54 });
    },
  });

  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: 'v3-delta-scene', look: 'plate', pal: 'night', t: 0 });
  const overPane = root.children[0].children[2].children[1];
  const fgHtml = overPane.children[0]._fgGroup.innerHTML;
  const mathLayer = overPane.children[1];
  const pr = ctrl.probe(0);

  // Invisible S.plotBox: no stock/edge/plate drawn, yet plotBoxes & graphicFill/ungroundedPlots stay intact
  assert.ok(!fgHtml.includes('data-riso="stock"'), 'S.plotBox emits zero stock fill');
  assert.ok(!fgHtml.includes('data-riso="edge"'), 'S.plotBox emits zero edges');
  assert.ok(!fgHtml.includes('data-riso="plate"'), 'S.plotBox emits zero plate shadow');
  assert.equal(pr.plotBoxes.length, 1, 'S.plotBox still registers invisible layout/lint region');
  assert.equal(pr.ungroundedPlots.length, 0, 'axis inside invisible S.plotBox remains grounded');

  // Retired at-rest heroPatch: plain two-pass print with zero tone/dots patch
  assert.ok(!fgHtml.includes('tone3') && !fgHtml.includes('dots3'), 'at-rest S.num emits zero heroPatch');

  // Default L3 partial underline on S.tag without explicit underline:true
  assert.ok(fgHtml.includes('data-riso="l3-underline"'), 'S.tag emits L3 partial 4B underline by default');

  // NBSP run edges & S.note Greek routed to KaTeX island
  const labNodes = mathLayer.children.filter((n) => n.classList.contains('ink-lab-item'));
  assert.equal(labNodes.length, 2, 'Both S.tag with μ and S.note with σ routed to KaTeX islands');
  assert.ok(labNodes.some((n) => n.innerHTML.includes('\u00A0')), 'NBSP preserved at prose run edges');
  assert.equal(pr.greekOutsideKatex.length, 0, 'zero raw Greek outside KaTeX');

  // Night crayon dimming: 0.5x Rose strength at 0.72 opacity
  assert.ok(fgHtml.includes('data-riso="crayon-dark"') && fgHtml.includes('opacity="0.720"'), 'Night solid crayon uses 0.72 group opacity');
  assert.equal(pr.nightCrayonFills.length, 1);
  assert.equal(pr.nightCrayonFills[0].fillStrengthScale, 0.5);
  assert.equal(pr.nightCrayonFills[0].groupOp, 0.72);

  // All v3 lint gates pass cleanly
  const lintRes = evaluate([{ t: 0, probe: pr }], { comp: 'static', enforceGraphicFill: false });
  assert.equal(lintRes.checks.textBackdrop, 0, `textBackdrop passes: ${JSON.stringify(lintRes.fails)}`);
  assert.equal(lintRes.checks.greekFallback, 0, `greekFallback passes: ${JSON.stringify(lintRes.fails)}`);
  assert.equal(lintRes.checks.nightFillStrength, 0, `nightFillStrength passes: ${JSON.stringify(lintRes.fails)}`);
  ctrl.destroy();
});

test('8. V6 §5 Real Drawn Data Objects vs Decorative Text Backdrops: matrix-heat and matrix/multiply highlights pass, decorative crayon patches/fake roles fail', () => {
  const { Ink, dom, ctx } = loadV6Env({ withKatex: true, withVideo: false });
  for (const rel of ['engine/story.js', 'engine/micro.js', 'patterns/build-up.js', 'forms/matrix.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }

  // 1) examples/matrix-heat.json passes textBackdrop with 0 errors in both rose and night
  const heatSpec = JSON.parse(read('examples/matrix-heat.json'));
  const rHeat = Ink.resolve(heatSpec, { comp: 'static', target: 'slide' });
  assert.equal(rHeat.ok, true, `matrix-heat resolve failed: ${JSON.stringify(rHeat.errors)}`);
  const builtHeat = Ink.pattern('build-up').build(rHeat.fig);
  Ink.scene({ id: 'mh-reg', ...builtHeat });

  for (const pal of ['rose', 'night']) {
    const root = dom.makeEl('div');
    const ctrl = Ink.mount(root, { scene: 'mh-reg', look: 'plate', pal, t: 0 });
    const pr = ctrl.probe(0);
    assert.equal(Object.keys(pr.nums).length, 16, `${pal}: all 4x4 heatmap cells rendered`);
    assert.equal(pr.textBackdrops.length, 0, `${pal}: matrix-heat emits zero textBackdrops (got ${JSON.stringify(pr.textBackdrops)})`);
    const lintRes = evaluate([{ t: 0, probe: pr }], { comp: 'static', enforceGraphicFill: false });
    assert.equal(lintRes.checks.textBackdrop, 0, `${pal}: textBackdrop passes: ${JSON.stringify(lintRes.fails)}`);
    if (pal === 'night') {
      assert.equal(lintRes.checks.nightFillStrength, 0, `nightFillStrength passes: ${JSON.stringify(lintRes.fails)}`);
    }
    ctrl.destroy();
  }

  // 2) matrix/multiply active row/col/cell/bias highlights pass textBackdrop with 0 errors
  const mulSpec = {
    id: 'mul-reg',
    pattern: 'build-up',
    form: 'matrix',
    variant: 'multiply',
    data: { a: [[1, 2], [3, 4]], x: [2, 1], bias: [1, -1] },
  };
  const rMul = Ink.resolve(mulSpec, { comp: 'timed', target: 'slide' });
  assert.equal(rMul.ok, true, `matrix-multiply resolve failed: ${JSON.stringify(rMul.errors)}`);
  Ink.scene({
    id: 'mul-reg-scene',
    dur: 2,
    draw(S) {
      Ink.formIn(S, rMul.fig, { x: 110, y: 130, w: 1700, h: 820 }, {
        data: rMul.fig.data,
        params: rMul.fig.params,
        variant: 'multiply',
        computed: rMul.fig.computed,
        reveal: 1,
        focus: [0, 0],
        termK: 0,
        biasActive: true,
        liveP: 1,
        t: 1,
        live: true,
        role: null,
        mark: null,
      });
    },
  });
  const mulRoot = dom.makeEl('div');
  const mulCtrl = Ink.mount(mulRoot, { scene: 'mul-reg-scene', look: 'plate', pal: 'rose', t: 1 });
  const mulPr = mulCtrl.probe(1);
  assert.equal(mulPr.textBackdrops.length, 0, `matrix/multiply active highlights emit zero textBackdrops (got ${JSON.stringify(mulPr.textBackdrops)})`);
  const mulLint = evaluate([{ t: 1, probe: mulPr }], { comp: 'timed', enforceGraphicFill: false });
  assert.equal(mulLint.checks.textBackdrop, 0, `matrix/multiply textBackdrop passes: ${JSON.stringify(mulLint.fails)}`);
  mulCtrl.destroy();

  // 3) Negative control: decorative crayon patches, washes, and unapproved roles behind text/numbers/math MUST fail textBackdrop
  Ink.scene({
    id: 'bad-crayon-backdrops',
    dur: 2,
    draw(S) {
      S.crayon([[260, 160], [540, 160], [540, 240], [260, 240]], { c: 'c1', fa: 0.3, op: 0.4, seed: 11 });
      S.label(400, 200, 'BAD PATCH', { size: 48, c: 'ink' });

      S.crayon([[870, 155], [1030, 155], [1030, 245], [870, 245]], { c: 'c2', fa: 0.3, op: 0.4, seed: 12 });
      S.num(950, 200, 42, { dec: 0, size: 64, c: 'ink', live: 0 });

      S.crayon([[370, 285], [650, 285], [650, 365], [370, 365]], { c: 'c3', wash: true, seed: 13 });
      S.math(510, 325, 'SE = 2.539', { size: 54, c: 'ink' });

      S.crayon([[820, 460], [1080, 460], [1080, 540], [820, 540]], { c: 'c4', fa: 0.3, op: 0.4, role: 'equation-tape', seed: 14 });
      S.label(950, 500, 'FAKE ROLE', { size: 44, c: 'ink' });
    },
  });
  const badRoot = dom.makeEl('div');
  const badCtrl = Ink.mount(badRoot, { scene: 'bad-crayon-backdrops', look: 'plate', pal: 'rose', t: 0 });
  const badPr = badCtrl.probe(0);
  assert.ok(badPr.textBackdrops.length >= 4, `expected >= 4 textBackdrops, got ${badPr.textBackdrops.length}: ${JSON.stringify(badPr.textBackdrops)}`);
  assert.equal(checkTextBackdrop(badPr).pass, false, 'checkTextBackdrop catches all decorative crayon patches/fake roles');
  const badLint = evaluate([{ t: 0, probe: badPr }], { comp: 'static', enforceGraphicFill: false });
  assert.ok(badLint.checks.textBackdrop >= 4, `expected >= 4 textBackdrop failures, got ${badLint.checks.textBackdrop}`);
  assert.ok(badLint.fails.some((f) => f.check === 'textBackdrop'), 'evaluate reports textBackdrop failure');
  badCtrl.destroy();
});

test('9. Sprint 5 Workshop 1 Core Engine Defaults: POINT_PAUSE_SEC=1.3, Rose 4 Pens + S2 Blur, Cut Hold, Release Drop, One-at-a-Time Split', () => {
  const { Ink, dom } = loadV6Env();
  assert.equal(Ink.video.POINT_PAUSE_SEC, 1.3);
  assert.equal(globalThis.window?.__W1, undefined, 'Zero window.__W1 flag required');

  const ep = {
    id: 'w1-v6-smoke',
    scenes: [
      {
        id: 's01',
        initialParts: ['a', 'b', 'c'],
        beats: [
          {
            id: 'b0',
            narration: 'Meet a and b one at a time.',
            durSec: 4.0,
            subCues: [
              { at: 0.0, focus: ['a', 'b'] },
              { at: 3.6, release: true },
            ],
          },
          {
            id: 'b1',
            narration: 'Cut away to c immediately at clause zero.',
            durSec: 2.5,
            subCues: [
              { at: 'start', shot: { verb: 'cut', to: 'c' } },
            ],
          },
        ],
      },
    ],
  };
  const assets = {
    order: ['a', 'b', 'c'],
    parts: {
      a: { box: { x: 200, y: 260, w: 320, h: 160 }, draw(S, pState) { S.text(360, 340, `clause:${pState.clauseIdx}`, { size: 42, c: 'c1', live: pState.live }); } },
      b: { box: { x: 700, y: 260, w: 320, h: 160 }, draw(S, pState) { S.text(860, 340, 'part-b', { size: 42, c: 'c2', live: pState.live }); } },
      c: { box: { x: 500, y: 500, w: 320, h: 160 }, draw(S, pState) { S.text(660, 580, 'part-c', { size: 42, c: 'c3', live: pState.live }); } },
    },
  };
  const reg = Ink.video.register(ep, assets, null);
  const fOps = reg.timeline.focusOps;
  // Section 6 split [a, b] -> [a] at 0, [b] at 2.0; Section 2 dropped release at 3.6 before retire at b1 start
  assert.equal(fOps.filter((o) => !o.release && o.targets[0] === 'a').length, 1, 'split slot 1 = a');
  assert.equal(fOps.filter((o) => !o.release && o.targets[0] === 'b').length, 1, 'split slot 2 = b');
  assert.equal(fOps.filter((o) => o.release && !o.staleClear).length, 0, 'release before cut dropped');

  // Section 1 hold: during retire of b across b0->b1 boundary, b keeps b0's held attention & clock instead of snapping to clause:-1
  const rMid = reg.timeline.partOps.b.find((o) => o.type === 'retire').t0 + 0.12;
  const resolvedV6 = {
    parts: assets.parts,
    anchors: { a: assets.parts.a.box, b: assets.parts.b.box, c: assets.parts.c.box },
    order: assets.order,
  };
  const frHeld = Ink.video.evaluateFrame(reg.timeline, rMid, resolvedV6, false, null);
  assert.ok(frHeld.partStates.b._held === true, 'retiring part uses held clock across cut');

  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: reg.scene, look: 'plate', pal: 'rose', t: 1.9 });
  const pr = ctrl.probe(1.9);
  assert.equal(pr.roseBreatheCount, 0);
  const itemA = pr.items.find((it) => it.str.startsWith('clause:'));
  assert.equal(itemA.underOp, 1.0, 'focused Rose item underOp === 1.00');
  ctrl.destroy();
});
