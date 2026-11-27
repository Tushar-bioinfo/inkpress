import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { evaluate, lintSamples } from '../tools/lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeRichDom() {
  const byId = new Map();

  function parseTagAttrs(attrStr) {
    const attrs = {};
    for (const m of String(attrStr || '').matchAll(/([\w:-]+)="([^"]*)"/g)) {
      attrs[m[1]] = m[2];
    }
    return attrs;
  }

  function makeClassList(el) {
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
      offsetHeight: 60,
      classList: null,
      _fgGroup: null,
      _defs: null,
      get innerHTML() { return _innerHTML; },
      set innerHTML(v) {
        _innerHTML = String(v || '');
        if (tag === 'svg') {
          el._fgGroup = makeEl('g');
          el._fgGroup.className = 'ink-fg';
          el._defs = makeEl('defs');
          const defsM = /<defs>([\s\S]*?)<\/defs>/.exec(_innerHTML);
          el._defs._raw = defsM ? defsM[1] : '';
          el._defs.insertAdjacentHTML = (_pos, html) => { el._defs._raw += String(html || ''); };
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
        if (child.parentNode) chRemove(child);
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
      insertAdjacentHTML(_where, html) { _innerHTML += String(html || ''); },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 1920, height: 1080 }; },
      getBBox() {
        return _innerHTML ? { x: 160, y: 140, width: 1500, height: 740 } : { x: 0, y: 0, width: 0, height: 0 };
      },
      querySelector(sel) {
        if (sel === '.ink-fg') return el._fgGroup;
        if (sel === 'defs') return el._defs;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'text[data-ink-text="1"]') {
          const texts = [];
          for (const m of (_innerHTML || '').matchAll(/<text\b([^>]*data-ink-text="1"[^>]*)>([\s\S]*?)<\/text>/g)) {
            const a = parseTagAttrs(m[1]);
            const rawInner = m[2].replace(/<[^>]+>/g, '');
            const x = Number(a.x) || 0;
            const y = Number(a.y) || 0;
            const sz = Number(a['data-size']) || 44;
            const anchor = a['text-anchor'] || 'middle';
            const w = Math.max(sz * 0.85, rawInner.length * sz * 0.6);
            const h = sz * 0.94;
            const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w * 0.5;
            const top = y - h * 0.5;
            texts.push({
              textContent: rawInner,
              dataset: { kind: a['data-kind'] || 'label', size: String(sz) },
              style: { fontWeight: '700', fontFamily: 'sans-serif' },
              getAttribute: (k) => (k in a ? a[k] : null),
              getBoundingClientRect: () => ({ left, top, width: w, height: h }),
              closest: () => null,
            });
          }
          return texts;
        }
        if (sel === '[data-role="strike"]') {
          const out = [];
          for (const m of (_innerHTML || '').matchAll(/<g\b([^>]*data-role="strike"[^>]*)>/g)) {
            const a = parseTagAttrs(m[1]);
            out.push({
              getAttribute: (k) => (k in a ? a[k] : null),
              getBoundingClientRect: () => ({ left: 400, top: 260, width: 200, height: 40 }),
            });
          }
          return out;
        }
        return [];
      },
      getContext() {
        return {
          font: '700 44px sans-serif',
          textBaseline: 'alphabetic',
          fillStyle: '',
          save() {}, restore() {}, fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
          arc() {}, quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {},
          measureText(str) {
            const sz = parseFloat((this.font.match(/([\d.]+)px/) || [0, 44])[1]) || 44;
            const w = String(str).length * sz * 0.58;
            return {
              width: w,
              actualBoundingBoxLeft: 0,
              actualBoundingBoxRight: w,
              actualBoundingBoxAscent: sz * 0.72,
              actualBoundingBoxDescent: sz * 0.18,
              fontBoundingBoxAscent: sz * 0.8,
              fontBoundingBoxDescent: sz * 0.2,
            };
          },
          canvas: { width: 1920, height: 1080 },
        };
      },
    };
    function chRemove(ch) {
      if (ch.parentNode && ch.parentNode.children) {
        const i = ch.parentNode.children.indexOf(ch);
        if (i >= 0) ch.parentNode.children.splice(i, 1);
      }
      ch.parentNode = null;
    }
    el.classList = makeClassList(el);
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const document = {
    head,
    body,
    documentElement: makeEl('html'),
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => (sel.startsWith('#') ? byId.get(sel.slice(1)) || null : null),
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
  };
  const window = {
    document,
    location: { search: '' },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => { cb(0); return 1; },
    cancelAnimationFrame() {},
  };
  return { document, window, makeEl };
}

function loadEnv() {
  const dom = makeRichDom();
  const mk = dom.document.createElement;
  dom.document.createElement = (t) => {
    const e = mk(t);
    const g = e.getContext;
    e.getContext = () => new Proxy(g(), {
      get: (o, k) => (k in o ? o[k] : (k === 'canvas' ? e : () => ({ data: new Uint8ClampedArray(64) }))),
    });
    e.toDataURL = () => 'data:image/png;base64,AA';
    return e;
  };
  const ctx = vm.createContext({
    window: dom.window,
    document: dom.document,
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp,
    parseFloat, parseInt, isFinite, isNaN,
    console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: dom.window.requestAnimationFrame,
    cancelAnimationFrame: dom.window.cancelAnimationFrame,
  });
  ctx.globalThis = ctx;
  for (const rel of [
    'engine/tokens.js',
    'engine/riso.js',
    'engine/looks.js',
    'engine/ink.js',
    'engine/micro.js',
    'engine/cue.js',
    'engine/video-stage.js',
  ]) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return { Ink: dom.window.Ink, dom };
}

function mountParts(Ink, dom, id, drawFn, opts = {}) {
  Ink.scene({ id, dur: 2, static: true, ...opts.sceneOpts, draw: drawFn });
  const root = dom.makeEl('div');
  const ctrl = Ink.mount(root, { scene: id, look: opts.look || 'plate', pal: opts.pal || 'rose', t: opts.t ?? 0 });
  const probe = ctrl.probe(opts.t ?? 0);
  const fgSvg = root.children[0].children[2].children[1].children[0];
  const fgHtml = fgSvg.querySelector('.ink-fg').innerHTML;
  const defsHtml = fgSvg.querySelector('defs')._raw || '';
  return { root, ctrl, probe, fgHtml, defsHtml };
}

function extractDefBody(defsHtml, id) {
  const re = new RegExp(`<g id="${id}"[^>]*>([\\s\\S]*?)</g>(?=\\s*(?:<g id="|<clipPath|<mask|<pattern|$))`);
  const m = re.exec(defsHtml);
  if (m) return m[1];
  const idx = defsHtml.indexOf(`id="${id}"`);
  if (idx < 0) return '';
  const start = defsHtml.indexOf('>', idx) + 1;
  const next = defsHtml.indexOf('data-ink-def=', start);
  return next > start ? defsHtml.slice(start, next) : defsHtml.slice(start);
}

const count = (s, re) => (String(s).match(re) || []).length;

// 1. Default "4b" pen on ALL buildStrokeAndFill geometry primitives
test('Default 4b pen applies across S.line, S.path, S.arrow, S.axes, S.rect, S.poly, S.circle, S.wedge, S.brace, S.arc, S.wave', () => {
  const { Ink, dom } = loadEnv();
  const primitives = [
    ['line', (S) => S.line(200, 200, 500, 220, { c: 'ink', w: 4 })],
    ['path', (S) => S.path([[200, 260], [340, 210], [500, 280]], { c: 'c1', w: 4 })],
    ['arrow', (S) => S.arrow(200, 320, 500, 340, { c: 'c2', w: 4 })],
    ['axes', (S) => S.axes({ x: 200, y: 380, w: 320, h: 200, xr: [0, 10], yr: [0, 10], xt: [0, 5, 10], yt: [0, 10] })],
    ['rect', (S) => S.rect(600, 200, 180, 100, { c: 'ink', w: 4 })],
    ['poly', (S) => S.poly([[620, 350], [780, 350], [700, 480]], { c: 'c3', w: 4 })],
    ['circle', (S) => S.circle(920, 260, 60, { c: 'c1', w: 4 })],
    ['wedge', (S) => S.wedge(920, 460, 70, 20, 110, { c: 'c2', w: 4 })],
    ['brace', (S) => S.brace(600, 820, 560, { c: 'ink', w: 4 })],
    ['arc', (S) => S.arc(1100, 280, 70, 0, 140, { c: 'c3', w: 4 })],
    ['wave', (S) => S.wave(1040, 450, 1280, 450, { c: 'c1', w: 4 })],
  ];

  for (const [name, drawFn] of primitives) {
    const out = mountParts(Ink, dom, `prim-${name}`, drawFn);
    const penCount = count(out.fgHtml, /data-riso="pen"/g);
    assert.ok(penCount >= 1, `${name}: expected >= 1 data-riso="pen", got ${penCount}`);
    assert.ok(out.defsHtml.includes('stroke-dasharray='), `${name}: expected sketch strand dasharrays in cached defs`);
    out.ctrl.destroy();
  }

  // Supported pen variants: sketch, hb, crayon, colour
  for (const mode of ['4b', 'sketch', 'hb', 'crayon', 'colour']) {
    const out = mountParts(Ink, dom, `mode-${mode}`, (S) => {
      S.line(200, 200, 600, 200, { c: 'c1', w: 4 });
    }, { sceneOpts: { pen: mode } });
    assert.equal(count(out.fgHtml, /data-riso="pen"/g), 1, `pen=${mode} emits data-riso="pen"`);
    out.ctrl.destroy();
  }
});

// 2. Explicit opt-outs (scene, group, shape) and S.ring felt invariant
test('Explicit pen opt-out (felt, none, false) and S.ring always stays felt dashed', () => {
  const { Ink, dom } = loadEnv();

  for (const optOut of ['felt', 'none', false]) {
    const out = mountParts(Ink, dom, `scene-opt-${String(optOut)}`, (S) => {
      S.line(200, 200, 500, 200, { c: 'ink', w: 4 });
      S.rect(200, 260, 200, 120, { c: 'c1', w: 4 });
      S.circle(600, 300, 60, { c: 'c2', w: 4 });
    }, { sceneOpts: { pen: optOut } });
    assert.equal(count(out.fgHtml, /data-riso="pen"/g), 0, `scene.pen=${String(optOut)} must emit 0 data-riso="pen"`);
    assert.ok(count(out.fgHtml, /<path d="/g) >= 3, `scene.pen=${String(optOut)} emits smooth felt paths`);
    out.ctrl.destroy();
  }

  // Group opt-out + per-shape opt-out + S.ring
  const mixed = mountParts(Ink, dom, 'mixed-opt', (S) => {
    S.line(200, 180, 500, 180, { c: 'ink', w: 4 }); // 4b default
    S.line(200, 220, 500, 220, { c: 'ink', w: 4, pen: 'felt' }); // per-shape opt-out
    S.line(200, 260, 500, 260, { c: 'ink', w: 4, pen: false }); // per-shape false opt-out
    S.g({ pen: 'felt' }, () => {
      S.rect(200, 300, 160, 90, { c: 'c1', w: 4 }); // group felt
      S.rect(400, 300, 160, 90, { c: 'c1', w: 4, pen: '4b' }); // shape re-enables 4b
    });
    S.g({ pen: 'crayon' }, () => {
      S.ring(700, 320, 64, { c: 'c3', w: 4 }); // S.ring MUST stay felt dashed even inside crayon group
    });
  });

  assert.equal(count(mixed.fgHtml, /data-riso="pen"/g), 2, 'only default line + explicit shape pen:4b emit data-riso="pen"');
  assert.ok(mixed.fgHtml.includes('stroke-dasharray="16 11"'), 'S.ring keeps smooth dashed felt stroke');
  mixed.ctrl.destroy();
});

// 3. reg: true 4B/crayon precision, exact overshoot guard, degenerate guards, zero regViolation, S._cameraScale
test('reg: true instrument precision (exact: true, zero regViolation, tick overshoot=0, S._cameraScale scaling)', () => {
  const { Ink, dom } = loadEnv();
  const R = Ink.riso;

  // Degenerate polylines return ''
  assert.equal(R.draw('sketch', 'soft', [], { c: '#000', w: 3, seed: 1 }), '');
  assert.equal(R.draw('sketch', 'soft', [[100, 100]], { c: '#000', w: 3, seed: 1 }), '');
  assert.equal(R.draw('sketch', 'soft', [[100, 100], [100.2, 100.2]], { c: '#000', w: 3, seed: 1 }), '');
  assert.equal(R.draw('crayon', 'base', [[100, 100], [100.1, 100.1]], { c: '#000', w: 3, seed: 1 }), '');

  // Short exact tick (L = 16 <= 36) keeps 0 overshoot (bounds tight to [100..100, 192..208])
  const tickSvg = R.draw('sketch', 'soft', [[100, 192], [100, 208]], { c: '#2B1A4F', w: 2.5, exact: true, seed: 17 });
  const ys = [...tickSvg.matchAll(/[-+]?\d+(?:\.\d+)?/g)];
  assert.ok(tickSvg.length > 0 && ys.length > 0);
  // Extract coordinate pairs from M/L commands
  const coords = [...tickSvg.matchAll(/[ML](-?[\d.]+)\s+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(coords.length >= 4);
  for (const [, y] of coords) {
    assert.ok(y >= 191.0 && y <= 209.0, `short exact tick y=${y} must not overshoot beyond 1px`);
  }

  // Delicate strand width when hw < 1.2 (fine 1.4px stroke)
  const fineSvg = R.draw('sketch', 'soft', [[100, 200], [400, 200]], { c: '#2B1A4F', w: 1.4, exact: true, seed: 19 });
  const widths = [...fineSvg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(widths.length > 0 && Math.max(...widths) < 0.8 && Math.min(...widths) >= 0.4, `expected delicate stroke-widths < 0.8 when hw < 1.2, got ${widths}`);

  // Mounted reg: true scene with axes, ticks, curve, rect, poly -> data-riso="pen" & regViolations === 0
  const regOut = mountParts(Ink, dom, 'reg-precision', (S) => {
    S.g({ reg: true, wobble: 0 }, () => {
      S.plotBox(140, 120, 1200, 760);
      const ax = S.axes({ x: 220, y: 200, w: 1000, h: 580, xr: [0, 10], yr: [0, 1], xt: [0, 5, 10], yt: [0, 0.5, 1] });
      ax.curve((x) => Math.exp(-0.3 * x), { c: 'c1', w: 4 });
      S.rect(400, 300, 200, 120, { c: 'c2', w: 3 });
      S.poly([[700, 500], [820, 420], [900, 540]], { c: 'c3', w: 3, sharp: true });
    });
  });
  assert.ok(count(regOut.fgHtml, /data-riso="pen"/g) >= 9, 'axes, ticks, curve, rect, poly all render with 4B pen in reg:true');
  assert.equal(regOut.probe.regViolations.length, 0, 'zero regViolations in reg:true 4B mode');
  regOut.ctrl.destroy();

  // S._cameraScale scales pen stroke width in reg:true
  const cam1 = mountParts(Ink, dom, 'cam-sc1', (S) => {
    S._cameraScale = 1;
    S.g({ reg: true, wobble: 0 }, () => S.line(200, 300, 700, 300, { c: 'c1', w: 6 }));
  });
  const cam2 = mountParts(Ink, dom, 'cam-sc2', (S) => {
    S._cameraScale = 2;
    S.g({ reg: true, wobble: 0 }, () => S.line(200, 300, 700, 300, { c: 'c1', w: 6 }));
  });
  const camUse1 = /<use href="#([^"]+)"/.exec(cam1.fgHtml)[1];
  const camUse2 = /<use href="#([^"]+)"/.exec(cam2.fgHtml)[1];
  const w1 = Math.max(...[...extractDefBody(cam1.defsHtml, camUse1).matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1])));
  const w2 = Math.max(...[...extractDefBody(cam2.defsHtml, camUse2).matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1])));
  assert.ok(w2 < w1, `S._cameraScale=2 stroke width (${w2}) must be thinner than scale=1 (${w1})`);
  cam1.ctrl.destroy();
  cam2.ctrl.destroy();
});

// 4. Dashed 4B/crayon/colour strokes via splitPolylineByDash with compound paths (<= 24 paths)
test('Dashed 4B/crayon/colour strokes emit compound paths (<= 24 <path> elements) without dropping back to felt', () => {
  const { Ink, dom } = loadEnv();
  const R = Ink.riso;

  // splitPolylineByDash unit checks
  const segsArr = JSON.parse(JSON.stringify(R.splitPolylineByDash([[0, 0], [100, 0]], [20, 10], false)));
  assert.equal(segsArr.length, 4); // [0..20], [30..50], [60..80], [90..100]
  assert.deepEqual(segsArr[0], [[0, 0], [20, 0]]);
  assert.deepEqual(segsArr[1], [[30, 0], [50, 0]]);

  const segsOdd = R.splitPolylineByDash([[0, 0], [55, 0]], '10', false); // odd -> [10, 10]
  assert.equal(segsOdd.length, 3); // [0..10], [20..30], [40..50]

  const segsClosed = R.splitPolylineByDash([[0, 0], [40, 0], [40, 40], [0, 40]], '20, 20', true);
  assert.equal(segsClosed.length, 4);

  // Long dashed curve in sketch, colour, and crayon: compound paths stay lean (<= 24 <path> nodes)
  const curvePts = Array.from({ length: 40 }, (_, i) => [100 + i * 18, 400 - 140 * Math.sin((i / 39) * Math.PI)]);
  for (const [fam, variant] of [['sketch', 'soft'], ['colour', 'base'], ['crayon', 'base']]) {
    const svg = R.draw(fam, variant, curvePts, { c: '#EE4C8B', w: 4, exact: true, dash: [14, 10], seed: 31 });
    const pCount = count(svg, /<path /g);
    assert.ok(pCount >= 4 && pCount <= 24, `${fam}/${variant} dashed curve path count=${pCount} must be compact (4..24)`);
    assert.ok(svg.includes(' L') || count(svg, /M[\d.-]+\s+[\d.-]+/g) >= 5, `${fam}/${variant} uses compound multi-M subpaths`);
  }

  // Mounted scene: dash: "14 10", dash: true, dash: [10, 6] + animated draw: 0.5
  const dashed = mountParts(Ink, dom, 'dashed-4b', (S) => {
    S.g({ reg: true, wobble: 0 }, () => {
      S.path(curvePts, { c: 'c1', w: 4, dash: '14 10' });
      S.line(180, 620, 1400, 620, { c: 'c2', w: 3, dash: true });
      S.line(180, 680, 1400, 680, { c: 'c3', w: 3.5, dash: [10, 6], pen: 'crayon' });
    });
  });
  assert.equal(count(dashed.fgHtml, /data-riso="pen"/g), 3, 'all 3 dashed marks use data-riso="pen"');
  const useIds = [...dashed.fgHtml.matchAll(/<g data-riso="pen"[^>]*><use href="#([^"]+)"/g)].map((m) => m[1]);
  assert.equal(useIds.length, 3);
  for (const id of useIds) {
    const defBody = extractDefBody(dashed.defsHtml, id);
    const nPaths = count(defBody, /<path /g);
    assert.ok(nPaths >= 4 && nPaths <= 24, `def ${id} has ${nPaths} <path> nodes (expected <= 24)`);
  }
  dashed.ctrl.destroy();

  // Partial animated stroke (draw: 0.5) renders inline without bloating <defs>
  const anim = mountParts(Ink, dom, 'anim-inline', (S) => {
    S.path(curvePts, { c: 'c1', w: 4, dash: [14, 10], draw: 0.5 });
  });
  assert.equal(count(anim.fgHtml, /data-riso="pen"/g), 1);
  assert.equal(count(anim.fgHtml, /<use href="#/g), 0, 'draw < 0.999 emits inline without <use>');
  assert.ok(!anim.defsHtml.includes('-rpn'), 'draw < 0.999 does not cache partial frames in <defs>');
  anim.ctrl.destroy();
});

// 5. fill: "crayon" in print register AND reg: true, on BOTH Rose and Night (C1), plus glowCount === 1
test('fill: "crayon" works in print register (mis:3) and reg:true (mis:0) on Rose & Night, with glowCount === 1', () => {
  const { Ink, dom } = loadEnv();

  // Print register vs reg: true coordinate shift check
  const printOut = mountParts(Ink, dom, 'cr-print', (S) => {
    S.poly([[200, 200], [500, 200], [500, 420], [200, 420]], { c: 'c1', fc: 'c1', fill: 'crayon', w: 3, fillAlpha: 0.42 });
  }, { pal: 'night' });
  assert.equal(count(printOut.fgHtml, /data-riso-item="crayon"/g), 1);
  assert.ok(printOut.defsHtml.includes('data-wax="-24"') && printOut.defsHtml.includes('data-wax="12"'), 'Night C1 cross-grain wax passes');
  assert.ok(printOut.defsHtml.includes('data-fleck="tooth"') && printOut.defsHtml.includes('data-sheen="1"'), 'Night C1 tooth + sheen');
  printOut.ctrl.destroy();

  const regNight = mountParts(Ink, dom, 'cr-reg-night', (S) => {
    S.g({ reg: true, wobble: 0 }, () => {
      S.wedge(500, 500, 180, 10, 120, { c: 'c1', fc: 'c1', fill: 'crayon', fillAlpha: 0.45, w: 3, live: 1 });
    });
  }, { pal: 'night' });
  assert.equal(count(regNight.fgHtml, /data-riso-item="crayon"/g), 1);
  assert.equal(count(regNight.fgHtml, /data-riso="pen"/g), 1);
  assert.equal(regNight.probe.regViolations.length, 0, 'reg:true crayon fill causes zero regViolation');
  assert.equal(regNight.probe.glowCount, 1, 'live crayon-filled polygon with outline emits 1 glow, not 2');
  assert.ok(regNight.defsHtml.includes('M500 500L'), 'reg:true crayon clip uses exact apex (500,500) with mis=0');
  assert.ok(regNight.defsHtml.includes('data-wax="-24"') && regNight.defsHtml.includes('data-wax="12"'));
  regNight.ctrl.destroy();

  // Rose wash + print register mis=3 vs mis=0 in reg:true
  const regRose = mountParts(Ink, dom, 'cr-reg-rose', (S) => {
    S.g({ reg: true, wobble: 0 }, () => {
      S.rect(200, 200, 240, 140, { c: 'c2', fc: 'c2', fill: 'crayon', wash: true, fillAlpha: 0.3, w: 3 });
    });
  }, { pal: 'rose' });
  assert.equal(count(regRose.fgHtml, /data-riso-item="crayon"/g), 1);
  assert.equal(regRose.probe.regViolations.length, 0);
  assert.ok(!regRose.defsHtml.includes('data-wax='), 'Rose palette uses light crayon path');
  regRose.ctrl.destroy();

  const printShiftRose = mountParts(Ink, dom, 'cr-shift-rose', (S) => {
    S.rect(200, 200, 240, 140, { c: 'c1', fc: 'c1', fill: 'crayon', w: 0, wobble: 0 });
  }, { pal: 'rose' });
  // Print register defaults mis: 3 -> first vertex (200, 200) shifts to (203, 203)
  assert.ok(printShiftRose.defsHtml.includes('M203 203'), 'print register shifts crayon fill by mis=3px');
  printShiftRose.ctrl.destroy();

  // S.crayon in reg:true defaults mis: 0 and sets live glow properly
  const scReg = mountParts(Ink, dom, 'sc-reg', (S) => {
    S.g({ reg: true }, () => {
      S.crayon([[300, 300], [500, 300], [500, 450], [300, 450]], { c: 'c3', live: 1 });
    });
  }, { pal: 'night' });
  assert.ok(scReg.fgHtml.includes('M300 300'), 'S.crayon inside reg:true uses mis=0');
  assert.equal(scReg.probe.glowCount, 1, 'S.crayon with live:1 contributes glowCount === 1');
  scReg.ctrl.destroy();
});

// 6. R3 Margin bracket: S.strike is purged; rejected: 1 emits data-role="reject-bracket" with zero zOcclusion
test('W2 R3 Margin bracket: S.strike is purged and rejected label emits 4B margin bracket with zero zOcclusion', () => {
  const { Ink, dom } = loadEnv();
  assert.equal(Ink.S?.strike, undefined, 'S.strike removed on Ink.S prototype if any');
  const out = mountParts(Ink, dom, 'reject-bracket-4b', (S) => {
    assert.equal(S.strike, undefined, 'S.strike is purged from draw context');
    S.plotBox(140, 120, 1500, 800);
    S.line(220, 800, 1500, 800, { c: 'ink', w: 4, axis: true });
    S.line(220, 800, 220, 200, { c: 'ink', w: 4, axis: true });
    S.rect(400, 260, 200, 96, { c: 'paper', fc: 'paper', fill: 'solid', w: 0, off: false });
    S.label(500, 308, '95%', { size: 44, c: 'c3', rejected: 1, rejectNote: 'wrong' });
  });
  assert.ok(out.fgHtml.includes('data-role="reject-bracket"'), 'rejected:1 emits R3 data-role="reject-bracket"');
  assert.ok(!out.fgHtml.includes('data-role="strike"'), 'zero legacy data-role="strike"');
  assert.equal(out.probe.regViolations.length, 0);
  assert.equal(out.probe.strikes.length, 0);
  assert.equal(out.probe.hasStrikeOrCross, false);
  assert.ok(out.probe.rejectedItems.length >= 1, 'probe records rejectedItems');
  const res = evaluate([{ t: 0, probe: out.probe }], { comp: 'static' });
  assert.equal(res.checks.noCrossOrStrike, 0);
  assert.equal(res.checks.zOcclusion, 0);
  out.ctrl.destroy();
});

// 7. Ink.video.register default pen="4b" + drawDockChipDefault crayon wash fallback
test('Ink.video.register sets pen: "4b" by default and drawDockChipDefault uses crayon wash fallback', () => {
  const { Ink } = loadEnv();
  const ep = {
    id: 'vid-pen-test',
    scenes: [{
      id: 's01',
      beats: [
        { id: 'b1', narration: 'Step one.', subCues: [{ at: 'start', reveal: ['box1'] }] },
        { id: 'b2', narration: 'Dock it.', subCues: [{ at: 'start', dockChip: [{ id: 'box1', label: 'Mean', value: '63.3' }] }] },
      ],
    }],
  };
  const assets = {
    parts: {
      box1: { box: { x: 200, y: 200, w: 300, h: 200 }, draw(S, p) { S.rect(200, 200, 300, 200, { a: p.effA }); } },
    },
  };

  const regDefault = Ink.video.register(ep, assets, null);
  assert.equal(regDefault.scene.pen, '4b');

  const regOptOut = Ink.video.register({ ...ep, id: 'vid-felt', pen: 'felt' }, assets, null);
  assert.equal(regOptOut.scene.pen, 'felt');

  // Verify drawDockChipDefault fallback when S.plotBox is absent
  const rectCalls = [];
  const fakeS = {
    pal: { dark: false },
    g(_o, fn) { if (fn) fn(); },
    rect(x, y, w, h, st) { rectCalls.push({ x, y, w, h, st }); },
    label() {},
    focus() {},
  };
  regDefault.scene.draw(fakeS, regDefault.timeline.beats[1].start + 0.1);
  assert.equal(rectCalls.length, 1);
  assert.equal(rectCalls[0].st.fill, 'crayon');
  assert.equal(rectCalls[0].st.wash, true);
  assert.equal(rectCalls[0].st.fc, 'paper2');
  assert.equal(rectCalls[0].st.c, 'ink');
  assert.equal(rectCalls[0].st.pen, '4b');
});

// 8. tools/lint.mjs flatArea warning vs clean fills
test('tools/lint.mjs lintSamples emits flatArea warning on large colored solid wedge, 0 on crayon/paper/faint', () => {
  const { Ink, dom } = loadEnv();

  // Large colored solid wedge (fillAlpha: 0.42) -> flatArea warning, pass === true
  const solidWedge = mountParts(Ink, dom, 'flat-wedge', (S) => {
    S.plotBox(140, 120, 1520, 820);
    S.line(220, 820, 1540, 820, { c: 'ink', w: 4, axis: true });
    S.line(220, 820, 220, 180, { c: 'ink', w: 4, axis: true });
    S.wedge(900, 500, 180, 0, 110, { c: 'c1', fc: 'c1', fill: 'solid', fillAlpha: 0.42, w: 3, reg: true, wobble: 0 });
  });
  assert.equal(solidWedge.probe.flatAreas.length, 1, `expected 1 flatArea, got ${JSON.stringify(solidWedge.probe.flatAreas)}`);
  const warnRes = lintSamples([{ t: 0, probe: solidWedge.probe }], { comp: 'static' });
  assert.equal(warnRes.pass, true, 'flatArea is a warning, not a fail');
  const faWarn = warnRes.warns.find((w) => w.check === 'flatArea');
  assert.ok(faWarn, 'expected flatArea warning');
  assert.ok(faWarn.fix.includes('fill: "crayon"'), `expected actionable fix, got: ${faWarn.fix}`);
  solidWedge.ctrl.destroy();

  // Clean variants: fill: "crayon", fc: "paper", faint fillAlpha: 0.10 -> 0 flatAreas and 0 warnings
  for (const [tag, st] of [
    ['crayon', { c: 'c1', fc: 'c1', fill: 'crayon', fillAlpha: 0.42, w: 3, reg: true, wobble: 0 }],
    ['paper', { c: 'ink', fc: 'paper', fill: 'solid', fillAlpha: 0.94, w: 3, reg: true, wobble: 0 }],
    ['faint', { c: 'c1', fc: 'c1', fill: 'solid', fillAlpha: 0.10, w: 3, reg: true, wobble: 0 }],
  ]) {
    const clean = mountParts(Ink, dom, `clean-${tag}`, (S) => {
      S.plotBox(140, 120, 1520, 820);
      S.line(220, 820, 1540, 820, { c: 'ink', w: 4, axis: true });
      S.line(220, 820, 220, 180, { c: 'ink', w: 4, axis: true });
      S.wedge(900, 500, 180, 0, 110, st);
    });
    assert.equal(clean.probe.flatAreas.length, 0, `${tag}: expected 0 flatAreas, got ${JSON.stringify(clean.probe.flatAreas)}`);
    const res = lintSamples([{ t: 0, probe: clean.probe }], { comp: 'static' });
    assert.equal(res.pass, true);
    assert.equal(res.warns.filter((w) => w.check === 'flatArea').length, 0, `${tag}: expected 0 flatArea warnings`);
    clean.ctrl.destroy();
  }
});
