import test from 'node:test';
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadKit } from '../cli/kit.mjs';
import { evaluate } from '../tools/lint.mjs';
import { lintLesson } from '../cli/lesson-lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;
const VALID_TOKENS = new Set(['ink', 'mute', 'paper', 'paper2', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4', 'rubber', 'deep']);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-v3-guardrails-'));
test.after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function runCatalogCli(args) {
  return cp.spawnSync(process.execPath, [path.join(ROOT, 'cli', 'catalog.mjs'), ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: path.join(TMP, 'state'),
      INKPRESS_PROFILE: path.join(TMP, 'profile.json'),
      INKPRESS_LIBRARY: path.join(TMP, 'library'),
    },
  });
}

function makeRecorder(opts = {}) {
  const seed = opts.seed != null ? opts.seed : 7;
  const dark = Boolean(opts.dark);
  const shapes = [];
  const textCalls = [];
  const issues = [];
  const groups = [];
  const clips = [];
  let regDepth = 0;
  let curScale = 1;
  let curLive = 0;

  const checkColor = (tok, where) => {
    if (tok == null || tok === false) return;
    assert.equal(typeof tok, 'string', `${where}: colour token must be string`);
    if (/^true:[a-z0-9_.]+$/i.test(tok) || /^data:#[0-9a-f]{6}$/i.test(tok)) return;
    assert.ok(!HEX_RE.test(tok), `${where}: raw colour forbidden: ${tok}`);
    assert.ok(VALID_TOKENS.has(tok), `${where}: unknown palette token ${tok}`);
  };

  const recordStyle = (kind, geom, st) => {
    const s = st || {};
    checkColor(s.c, `${kind}.c`);
    checkColor(s.fc, `${kind}.fc`);
    if (s.draw != null && s.draw <= 0.002) return;
    if (s.a != null && s.a <= 0.002) return;
    if (regDepth > 0 && s.fill && s.off === true) {
      throw new Error(`${kind}: offset fill enabled inside reg:true`);
    }
    if (regDepth > 0 && (s.offX != null || s.offY != null)) {
      throw new Error(`${kind}: offX/offY set inside reg:true`);
    }
    shapes.push({
      kind,
      geom,
      st: { ...s },
      inReg: regDepth > 0,
      groupScale: curScale,
      groupLive: curLive,
    });
  };

  const hash01 = (key) => {
    let h = (2166136261 ^ seed) >>> 0;
    const str = String(key);
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, p) => a + (b - a) * p;
  const tw = (t, a, b, ease) => {
    if (b <= a) return t >= b ? 1 : 0;
    const p = clamp((t - a) / (b - a), 0, 1);
    if (ease === 'out') return 1 - Math.pow(1 - p, 3);
    if (ease === 'in') return p * p * p;
    if (ease === 'lin') return p;
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  };

  const S = {
    pal: { id: dark ? 'night' : 'rose', dark },
    look: { id: 'plate', safeMargin: 110, capsLabel: true, capsDisplay: true, fonts: { display: 'monospace', label: 'monospace', num: 'sans-serif', hand: 'cursive' } },
    clamp,
    mix,
    tw,
    enter: (t, t0, dur) => tw(t, t0, t0 + (dur != null ? dur : 0.4), 'out'),
    seg: (q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1),
    rnd: (k) => hash01(k),
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const prevReg = regDepth;
      const prevScale = curScale;
      const prevLive = curLive;
      if (o && o.reg === true) regDepth++;
      else if (o && o.reg === false) regDepth = 0;
      if (o && o.scale != null) curScale *= Number(o.scale);
      if (o && o.live !== undefined) curLive = Number(o.live) || 0;
      groups.push({ ...(o || {}), inReg: regDepth > 0 });
      try { if (fn) fn(); } finally { regDepth = prevReg; curScale = prevScale; curLive = prevLive; }
    },
    clip(b, fn) { clips.push(b); if (fn) fn(); },
    hero(fn) { if (fn) fn(); },
    dim(_f, fn) { if (fn) fn(); },
    withNums(_c, fn) { if (fn) fn(); },
    transition() {},
    issue(what, fix) { issues.push({ what, fix }); },
    rect(x, y, w, h, st) { recordStyle('rect', { x, y, w, h }, st); },
    line(x1, y1, x2, y2, st) { recordStyle('line', { x1, y1, x2, y2 }, st); },
    arrow(x1, y1, x2, y2, st) { recordStyle('arrow', { x1, y1, x2, y2 }, st); },
    wave(x1, y1, x2, y2, st) { recordStyle('wave', { x1, y1, x2, y2 }, st); },
    path(pts, st) { recordStyle('path', { pts }, st); },
    poly(pts, st) { recordStyle('poly', { pts }, st); },
    brace(x1, x2, y, st) { recordStyle('brace', { x1, x2, y }, st); return [(x1 + x2) * 0.5, y + 20]; },
    circle(cx, cy, r, st) { recordStyle('circle', { cx, cy, r }, st); },
    ring(cx, cy, r, st) { recordStyle('ring', { cx, cy, r }, st); },
    arc(cx, cy, r, a0, a1, st) { recordStyle('arc', { cx, cy, r, a0, a1 }, st); },
    wedge(cx, cy, r, a0, a1, st) { recordStyle('wedge', { cx, cy, r, a0, a1 }, st); },
    dot(cx, cy, r, st) { recordStyle('dot', { cx, cy, r }, st); },
    label(x, y, str, st) {
      const s = st || {};
      checkColor(s.c, 'label.c');
      const sz = Number(s.size != null ? s.size : 44);
      assert.ok(sz >= 34, `label font size ${sz} < 34 for "${str}"`);
      textCalls.push({ kind: 'label', x, y, str: String(str), size: sz, st: { ...s } });
      const w = Math.max(sz * 0.85, String(str).length * sz * 0.60);
      const anc = s.anchor || 'middle';
      const bx = anc === 'start' ? x : anc === 'end' ? x - w : x - w / 2;
      return { x: bx, y: y - sz * 0.47, w, h: sz * 0.94 };
    },
    num(x, y, val, st) {
      const s = st || {};
      checkColor(s.c, 'num.c');
      const sz = Number(s.size != null ? s.size : 180);
      assert.ok(sz >= 34, `num font size ${sz} < 34`);
      textCalls.push({ kind: 'num', x, y, val, size: sz, st: { ...s } });
      return { x: x - sz, y: y - sz * 0.44, w: sz * 2, h: sz * 0.88 };
    },
    tag(x, y, str, st) {
      const s = st || {};
      checkColor(s.c, 'tag.c');
      const sz = Number(s.size != null ? s.size : 44);
      assert.ok(sz >= 34, `tag font size ${sz} < 34`);
      textCalls.push({ kind: 'tag', x, y, str: String(str), size: sz, st: { ...s } });
      return { x: x - 90, y: y - 30, w: 180, h: 60 };
    },
    math(x, y, latex, st) {
      const s = st || {};
      checkColor(s.c, 'math.c');
      const sz = Number(s.size != null ? s.size : 96);
      assert.ok(sz >= 34, `math font size ${sz} < 34`);
      textCalls.push({ kind: 'math', x, y, latex: String(latex), size: sz, st: { ...s } });
      return { x: x - sz, y: y - sz * 0.5, w: sz * 2, h: sz };
    },
    part(_name, _x, _y, _sz, _p) {},
  };

  return { S, shapes, textCalls, issues, groups, clips };
}

function loadV3Engine() {
  const { Ink, vmCtx } = loadKit({ includeLooks: true, includeParts: false });
  for (const rel of ['engine/ink.js', 'engine/parts.js', 'engine/micro.js', 'engine/cue.js', 'engine/comp.js', 'engine/fx.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), vmCtx, { filename: rel });
  }
  return { Ink, vmCtx };
}

// Pure-Node minimal DOM for Ink.mount / seek / probe (ZERO Chrome)
function makeFakeDom() {
  const byId = new Map();

  function makeClassList(el) {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toggle: (c, f) => (f === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (f ? set.add(c) : set.delete(c))),
    };
  }

  function parseSvgTexts(html) {
    const nodes = [];
    const re = /<text\b([^>]*data-ink-text="1"[^>]*)>([\s\S]*?)<\/text>/g;
    let m;
    while ((m = re.exec(html || ''))) {
      const attrs = m[1];
      const rawInner = m[2].replace(/<[^>]+>/g, '');
      const getA = (k) => {
        const am = new RegExp(`\\b${k}="([^"]*)"`).exec(attrs);
        return am ? am[1] : '';
      };
      const x = Number(getA('x')) || 0;
      const y = Number(getA('y')) || 0;
      const sz = Number(getA('data-size')) || 44;
      const kind = getA('data-kind') || 'label';
      const anchor = getA('text-anchor') || 'middle';
      const w = Math.max(sz * 0.85, rawInner.length * sz * 0.6);
      const h = sz * 0.94;
      const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w * 0.5;
      const top = y - h * 0.5;
      const styleStr = getA('style');
      nodes.push({
        textContent: rawInner,
        dataset: { kind, size: String(sz) },
        style: {
          fontWeight: (styleStr.match(/font-weight:([^;]+)/) || [])[1] || '700',
          fontFamily: (styleStr.match(/font-family:([^;]+)/) || [])[1] || 'sans-serif',
        },
        getAttribute: (k) => getA(k),
        getBoundingClientRect: () => ({ left, top, width: w, height: h }),
        closest: () => null,
      });
    }
    return nodes;
  }

  function makeEl(tag) {
    const attrs = {};
    const children = [];
    let _innerHTML = '';
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      style: {},
      dataset: {},
      children,
      parentNode: null,
      clientWidth: 1920,
      clientHeight: 1080,
      offsetWidth: 120,
      offsetHeight: 48,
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
        }
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === 'id') { el.id = String(v); byId.set(el.id, el); }
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) { return attrs[k] || null; },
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
      insertAdjacentHTML(_where, html) { _innerHTML += String(html || ''); },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() {
        return { left: 0, top: 0, width: 1920, height: 1080 };
      },
      getBBox() {
        return _innerHTML ? { x: 200, y: 200, width: 800, height: 400 } : { x: 0, y: 0, width: 0, height: 0 };
      },
      querySelector(sel) {
        if (sel === '.ink-fg') return el._fgGroup;
        if (sel === 'defs') return el._defs;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'text[data-ink-text="1"]') return parseSvgTexts(_innerHTML);
        return [];
      },
      getContext() {
        return {
          font: '700 44px sans-serif',
          textBaseline: 'alphabetic',
          fillStyle: '',
          save() {},
          restore() {},
          fillRect() {},
          clearRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          quadraticCurveTo() {},
          closePath() {},
          fill() {},
          measureText(str) {
            const sz = parseFloat((this.font.match(/([\d.]+)px/) || [0, 44])[1]) || 44;
            const w = String(str).length * sz * 0.6;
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
        };
      },
    };
    el.classList = makeClassList(el);
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const document = {
    head,
    body,
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
  };
  const win = {
    document,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => { cb(0); return 1; },
    cancelAnimationFrame() {},
  };
  return { document, window: win, makeEl };
}

function loadV3MountEnv() {
  const dom = makeFakeDom();
  const ctx = vm.createContext({
    window: dom.window,
    document: dom.document,
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    JSON,
    Set,
    Map,
    Promise,
    Error,
    RegExp,
    parseFloat,
    parseInt,
    isFinite,
    isNaN,
    console,
    requestAnimationFrame: dom.window.requestAnimationFrame,
    cancelAnimationFrame: dom.window.cancelAnimationFrame,
  });
  ctx.globalThis = ctx;
  for (const rel of ['engine/tokens.js', 'engine/looks.js', 'engine/ink.js', 'engine/micro.js', 'engine/cue.js', 'engine/fx.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  return { Ink: dom.window.Ink, ctx, dom };
}

// ---------- 1. Ink.cue V3 contracts ----------
test('Ink.cue: downward-only targetMatches, ancestor live:0/hasLiveChild, focus, camera + withCamera, fx dispatch, Ink.stage.compile', () => {
  const { Ink } = loadV3Engine();

  // Downward-only targetMatches + isAncestorOf
  assert.equal(Ink.cue.targetMatches('bayes.loupe', 'bayes.loupe'), true);
  assert.equal(Ink.cue.targetMatches('bayes.loupe.dot', 'bayes.loupe'), true);
  assert.equal(Ink.cue.targetMatches('bayes', 'bayes.loupe'), false, 'child cue must NEVER match parent container');
  assert.equal(Ink.cue.isAncestorOf('bayes', 'bayes.loupe'), true);
  assert.equal(Ink.cue.isAncestorOf('bayes.loupe', 'bayes'), false);

  // spotlight('bayes.loupe') must NOT set live:1 on ancestor 'bayes'
  const spotPlan = Ink.cue.compile([['spotlight', 'bayes.loupe', { at: 0, dur: 0.4, until: 2.0 }]]);
  for (const dark of [false, true]) {
    const stParent = Ink.cue.state(spotPlan, 1.0, 'bayes', { dark });
    const stChild = Ink.cue.state(spotPlan, 1.0, 'bayes.loupe', { dark });
    const stSibling = Ink.cue.state(spotPlan, 1.0, 'other', { dark });
    assert.equal(stParent.hasLiveChild, true, 'ancestor must report hasLiveChild: true');
    assert.equal(stParent.live, 0, 'ancestor must have live: 0 (no outer container glow)');
    assert.equal(stParent.dim, 1, 'ancestor must stay un-dimmed (dim: 1)');
    assert.equal(stParent.a, 1);
    assert.ok(stChild.live > 0.9, 'spotlighted child must have live > 0.9');
    assert.ok(stSibling.dim < 0.6 && stSibling.a < 0.6, 'unrelated sibling must dim');
  }

  // focus verb: dims non-matching targets cleanly without ring or glow
  const focusPlan = Ink.cue.compile([['focus', 'tissue.patch', { at: 0, dur: 0.5, until: 2.0 }]]);
  for (const dark of [false, true]) {
    const stFoc = Ink.cue.state(focusPlan, 1.0, 'tissue.patch', { dark });
    const stAnc = Ink.cue.state(focusPlan, 1.0, 'tissue', { dark });
    const stOther = Ink.cue.state(focusPlan, 1.0, 'odPlot', { dark });
    assert.equal(stFoc.live, 0, 'focus verb must not emit glow/ring live signal');
    assert.equal(stFoc.a, 1);
    assert.equal(stAnc.hasLiveChild, true);
    assert.equal(stAnc.live, 0);
    assert.equal(stAnc.a, 1);
    assert.equal(Ink.riso.ROSE_FOCUS.dim, 0.35, 'locked B-1 ROSE_FOCUS.dim is 0.35');
    const expectedDim = dark ? 0.42 : Ink.riso.ROSE_FOCUS.dim;
    assert.ok(Math.abs(stOther.a - expectedDim) < 0.02, `expected dimmed alpha ~${expectedDim}, got ${stOther.a}`);
    const rec = makeRecorder({ dark });
    Ink.cue.overlay(rec.S, focusPlan, 1.0, { 'tissue.patch': { x: 200, y: 200, w: 300, h: 300 }, odPlot: { x: 800, y: 200, w: 300, h: 300 } }, { dark });
    assert.equal(rec.shapes.length, 0, 'focus verb must draw 0 overlay rings/glows');
  }

  // camera verb + Ink.cue.camera + Ink.cue.withCamera + S._cameraScale
  const anchors = {
    patch: { x: 240, y: 260, w: 240, h: 240 },
    odPlot: { x: 900, y: 220, w: 500, h: 420 },
  };
  const camPlan = Ink.cue.compile([
    ['camera', 'patch', { at: 1.0, dur: 1.2, until: 4.0, fit: 0.62, maxScale: 3.0 }],
  ]);
  const camBefore = Ink.cue.camera(camPlan, 0.5, anchors);
  assert.deepEqual(JSON.parse(JSON.stringify(camBefore)), { x: 0, y: 0, scale: 1, active: false, target: null });
  const camZoomed1 = Ink.cue.camera(camPlan, 2.5, anchors);
  assert.equal(camZoomed1.active, true);
  assert.equal(camZoomed1.target, 'patch');
  assert.ok(camZoomed1.scale > 1.5 && camZoomed1.scale <= 3.0);
  const camAfter = Ink.cue.camera(camPlan, 5.0, anchors);
  assert.equal(camAfter.active, false);
  assert.equal(camAfter.scale, 1);
  // Exact A -> B -> A parity
  assert.deepEqual(JSON.parse(JSON.stringify(Ink.cue.camera(camPlan, 2.5, anchors))), JSON.parse(JSON.stringify(camZoomed1)));

  const recCam = makeRecorder();
  let seenCamScale = null;
  let scaledHairW = null;
  assert.equal(recCam.S._cameraScale, undefined);
  Ink.cue.withCamera(recCam.S, camZoomed1, (S) => {
    seenCamScale = S._cameraScale;
    scaledHairW = Ink.micro.w(S, 'hair');
  });
  assert.equal(seenCamScale, camZoomed1.scale);
  assert.equal(recCam.S._cameraScale, undefined, 'withCamera must restore previous S._cameraScale');
  assert.ok(scaledHairW < Ink.micro.w(recCam.S, 'hair'), 'Ink.micro.w must divide stroke width by S._cameraScale');
  assert.ok(recCam.groups.some((g) => Math.abs(g.scale - camZoomed1.scale) < 1e-6 && Math.abs(g.x - camZoomed1.x) < 1e-6));

  // fx verb dispatching to Ink.fx.run inside Ink.cue.overlay
  const fxPlan = Ink.cue.compile([
    ['fx', 'dualSync', 'patch', { to: 'odPlot', at: 0, dur: 0.8, until: 2.0, carry: 'OD' }],
  ]);
  const recFx = makeRecorder();
  const ovFx = Ink.cue.overlay(recFx.S, fxPlan, 0.5, anchors);
  assert.ok(ovFx.active.some((a) => a.verb === 'fx'));
  assert.ok(recFx.shapes.length >= 3, 'fx cue must dispatch to Ink.fx.run and emit shapes');
  assert.ok(recFx.textCalls.some((t) => t.str === 'OD'));

  // Ink.stage.compile beat plan validation
  const valid6Beats = [
    { id: 'overview', q: 'How do all parts connect?', focus: '*', show: ['tissue', 'odPlot', 'heMaps'], cam: 'wide', change: 'none', mark: null, hold: 2.2 },
    { id: 'zoom-tissue', q: 'What is inside the tissue patch?', focus: 'tissue.patch', show: ['tissue.patch'], cam: { to: 'tissue.patch', fit: 0.62, maxScale: 2.4 }, change: 'none', mark: null, hold: 1.5 },
    { id: 'mark-epi', q: 'Where is the epithelium layer?', focus: 'tissue.patch', show: ['tissue.patch'], cam: { to: 'tissue.patch', fit: 0.62, maxScale: 2.4 }, change: 'none', mark: ['epithelium', 'EPITHELIUM'], hold: 1.5 },
    { id: 'absorb', q: 'How does stain absorb light?', focus: 'tissue.patch', show: ['tissue.patch', 'odReadout'], cam: { to: 'tissue.patch', fit: 0.62, maxScale: 2.4 }, change: 'incidentLight', mark: null, hold: 1.5 },
    { id: 'zoom-od', q: 'How do stain vectors separate colors?', focus: 'odPlot', show: ['odPlot'], cam: { to: 'odPlot', fit: 0.68, maxScale: 1.8 }, change: 'none', mark: null, hold: 1.5 },
    { id: 'coupled', q: 'How do probe and maps move together?', focus: '*', show: ['tissue', 'odPlot', 'heMaps'], cam: 'wide', change: 'none', mark: null, hold: 2.0 },
  ];
  const stagePlan = Ink.stage.compile(valid6Beats);
  assert.equal(stagePlan.beats.length, 6);
  assert.equal(stagePlan.at(0.5).id, 'overview');
  assert.equal(stagePlan.at(stagePlan.dur - 0.1).id, 'coupled');

  const cloneBeats = () => valid6Beats.map((b) => ({ ...b, show: [...b.show], cam: typeof b.cam === 'object' ? { ...b.cam } : b.cam }));

  // Missing focus throws
  { const b = cloneBeats(); delete b[1].focus; assert.throws(() => Ink.stage.compile(b), /focus/); }
  // q > 8 words throws
  { const b = cloneBeats(); b[1].q = 'One two three four five six seven eight nine?'; assert.throws(() => Ink.stage.compile(b), /max 8/); }
  // show > 3 on non-wide beat throws
  { const b = cloneBeats(); b[1].show = ['a', 'b', 'c', 'd']; assert.throws(() => Ink.stage.compile(b), /max 3/); }
  // non-wide open throws
  { const b = cloneBeats(); b[0].cam = { to: 'tissue.patch', fit: 0.62 }; assert.throws(() => Ink.stage.compile(b), /first beat.*wide/); }
  // non-wide close throws
  { const b = cloneBeats(); b[5].cam = { to: 'odPlot', fit: 0.62 }; assert.throws(() => Ink.stage.compile(b), /last beat.*wide/); }
  // hold < 1.2 throws
  { const b = cloneBeats(); b[2].hold = 1.0; assert.throws(() => Ink.stage.compile(b), /1\.2/); }
  // simultaneous driver + camera move throws
  { const b = cloneBeats(); b[1].change = 'incidentLight'; assert.throws(() => Ink.stage.compile(b), /camera move.*driver|driver.*camera/); }
});

// ---------- 2. Ink.micro V3 contracts ----------
test('Ink.micro: marker, cell, layout, default avoidObstacles, fixed overlap issue, knockoutPill, leader', () => {
  const { Ink } = loadV3Engine();

  // marker: 2-pass thin+shadow, corners on >= 120px, box on < 120px, live: 0
  for (const dark of [false, true]) {
    const recBig = makeRecorder({ dark });
    const mBig = Ink.micro.marker(recBig.S, { x: 200, y: 200, w: 220, h: 160 });
    assert.equal(mBig.kind, 'corners');
    assert.equal(recBig.shapes.length, 8, 'corners draws 4 shadow + 4 primary brackets');
    assert.ok(recBig.shapes.every((sh) => sh.st.live === 0 && sh.groupLive === 0), 'marker must force live: 0');
    assert.ok(recBig.shapes.slice(0, 4).every((sh) => sh.st.c === (dark ? 'c4' : 'ink')));
    assert.ok(recBig.shapes.slice(4).every((sh) => sh.st.c === 'c3'));

    const recSmall = makeRecorder({ dark });
    const mSmall = Ink.micro.marker(recSmall.S, { x: 200, y: 200, w: 90, h: 80 });
    assert.equal(mSmall.kind, 'box');
    assert.equal(recSmall.shapes.length, 2, 'box draws 1 shadow + 1 primary outline');
    assert.ok(recSmall.shapes.every((sh) => sh.st.live === 0));
  }

  // cell: solid paper/paper2 base + flat signed tint + polarity bar, zero halftone
  for (const dark of [false, true]) {
    const recPos = makeRecorder({ dark });
    Ink.micro.beginFrame(recPos.S);
    Ink.micro.cell(recPos.S, { x: 200, y: 200, w: 96, h: 96 }, 0.75, { maxAbs: 1 });
    assert.ok(recPos.shapes.every((sh) => !/^(tone|dots)[1-4]$|^hatch$/.test(sh.st.fill || '')), 'cell must emit zero halftone/hatch patterns');
    assert.equal(recPos.shapes[0].st.fc, dark ? 'paper2' : 'paper');
    assert.equal(recPos.shapes[0].st.fill, 'solid');
    const posTint = recPos.shapes.find((sh) => sh.st.fc === 'c1' && sh.st.fill === 'solid' && sh.st.fillAlpha < 0.5);
    const posBar = recPos.shapes.find((sh) => sh.st.fc === 'c1' && sh.st.fill === 'solid' && sh.st.fillAlpha > 0.8);
    assert.ok(posTint && posBar, 'positive cell needs flat c1 tint + solid c1 polarity bar');
    assert.ok(posBar.geom.pts[0][1] > 280, 'positive polarity bar sits at bottom of cell');
    assert.ok(recPos.textCalls.some((t) => t.st.c === 'ink' && t.size >= 34));

    const recNeg = makeRecorder({ dark });
    Ink.micro.beginFrame(recNeg.S);
    Ink.micro.cell(recNeg.S, { x: 200, y: 200, w: 96, h: 96 }, -0.5, { maxAbs: 1 });
    const negBar = recNeg.shapes.find((sh) => sh.st.fc === 'c2' && sh.st.fill === 'solid' && sh.st.fillAlpha > 0.8);
    assert.ok(negBar && negBar.geom.pts[0][1] < 210, 'negative polarity bar sits at top of cell');
  }

  // layout: centered balanced slots for '1', '1-1', '1-1-1', 'hero+read'
  const recLay = makeRecorder();
  for (const [preset, expectedLen] of [['1', 1], ['1-1', 2], ['1-1-1', 3], ['hero+read', 2]]) {
    const slots = Ink.micro.layout(recLay.S, preset);
    assert.equal(slots.length, expectedLen, `layout("${preset}") slot count`);
    for (const sl of slots) {
      assert.ok(sl.x >= 74 && sl.y >= 74 && sl.x + sl.w <= 1920 - 74 && sl.y + sl.h <= 1080 - 74);
    }
    const leftEdge = slots[0].x;
    const rightEdge = 1920 - (slots[slots.length - 1].x + slots[slots.length - 1].w);
    assert.ok(Math.abs(leftEdge - rightEdge) < 1e-6, `layout("${preset}") must be horizontally centered`);
    if (slots.length >= 2) {
      const gap = slots[1].x - (slots[0].x + slots[0].w);
      assert.ok(Math.abs(gap - 56) < 1e-6, `default gap must be 56px, got ${gap}`);
    }
    if (preset === 'hero+read') {
      assert.ok(slots.hero.w > slots.read.w * 1.5);
    }
  }

  // default-on avoidObstacles + fixed:true still raising text-overlap + knockoutPill
  const recObs = makeRecorder();
  Ink.micro.beginFrame(recObs.S);
  Ink.micro.reserveBox(recObs.S, { x: 480, y: 380, w: 80, h: 40 });
  const movedBox = Ink.micro.label(recObs.S, 'CLEAR', [520, 400], { size: 36, c: 'ink' });
  const hitObs = movedBox.x < 560 && movedBox.x + movedBox.w > 480 && movedBox.y < 420 && movedBox.y + movedBox.h > 380;
  assert.equal(hitObs, false, 'avoidObstacles must be ON by default and nudge label clear of reserved box');

  const recFix = makeRecorder();
  Ink.micro.beginFrame(recFix.S);
  Ink.micro.label(recFix.S, 'ALPHA', [600, 500], { size: 36, fixed: true });
  Ink.micro.label(recFix.S, 'BETA', [600, 500], { size: 36, fixed: true });
  assert.ok(recFix.issues.some((i) => i.what === 'text-overlap'), 'fixed:true colliding with earlier label must still raise S.issue("text-overlap")');

  const recPill = makeRecorder();
  Ink.micro.beginFrame(recPill.S);
  Ink.micro.label(recPill.S, 'PILL', [700, 500], { size: 36, knockoutPill: true });
  const pillShape = recPill.shapes.find((sh) => sh.st.fc === 'paper' && sh.st.fill === 'solid' && sh.st.w === 0);
  assert.ok(pillShape && Math.abs(pillShape.st.fillAlpha - 0.92) < 1e-6, 'knockoutPill must draw borderless paper pill');

  // leader clearance & default 'label' font
  const recLead = makeRecorder();
  Ink.micro.beginFrame(recLead.S);
  const ld = Ink.micro.leader(recLead.S, { x: 300, y: 300, w: 120, h: 100 }, [500, 350], { label: 'EPITHELIUM' });
  assert.equal(recLead.textCalls[0].st.font, 'label', 'leader default font must be "label"');
  assert.ok(ld.end[0] < 500, 'leader shaft must stop short of label position');
  assert.ok(ld.labelPos[0] - ld.end[0] >= 14, 'leader must maintain >= 14px clearance from shaft end to label');
});

// ---------- 3. Ink.fx V3 contracts ----------
test('Ink.fx: list/get/run for all 9 effects + link & bluntArrow aliases, zero raw hex/Math.random/print offsets', () => {
  const { Ink } = loadV3Engine();
  const fxSrc = fs.readFileSync(path.join(ROOT, 'engine', 'fx.js'), 'utf8');
  assert.equal(HEX_RE.test(fxSrc), false, 'engine/fx.js must contain zero raw hex/rgb/hsl');
  assert.equal(/\bMath\.random\b/.test(fxSrc), false, 'engine/fx.js must contain zero Math.random');
  assert.equal(/\boff\s*:\s*true\b|\boffX\s*:|\boffY\s*:/.test(fxSrc), false, 'engine/fx.js must use zero print offsets');

  const expectedIds = ['residualSquare', 'dualSync', 'pulseCascade', 'sweep', 'basisShear', 'condCrop', 'ghostTrail', 'ponder', 'texMorph', 'bluntArrow'];
  const listed = Ink.fx.list().map((x) => x.id);
  for (const id of expectedIds) {
    assert.ok(listed.includes(id), `Ink.fx.list() missing ${id}`);
    assert.equal(Ink.fx.get(id).id, id);
  }
  assert.equal(Ink.fx.get('link').id, 'dualSync', 'link alias must resolve to dualSync');

  const cases = [
    ['residualSquare', { from: [400, 400], to: [400, 520] }, 0.7, { c: 'c2' }],
    ['dualSync', { from: { x: 200, y: 300, w: 120, h: 100 }, to: { x: 640, y: 300, w: 120, h: 100 } }, 0.6, { carry: '42%' }],
    ['link', { from: { x: 200, y: 300, w: 120, h: 100 }, to: { x: 640, y: 300, w: 120, h: 100 } }, 0.6, {}],
    ['pulseCascade', { pts: [[200, 300], [420, 340], [660, 300]] }, 0.85, { weight: 0.9 }],
    ['sweep', { box: { x: 200, y: 200, w: 360, h: 360 } }, 0.5, { rows: 6, cols: 6, window: [3, 3], eliminate: true }],
    ['basisShear', { box: { x: 600, y: 240, w: 500, h: 500 } }, 0.6, { mat: [[1.3, 0.4], [-0.2, 1.1]] }],
    ['condCrop', { box: { x: 500, y: 240, w: 500, h: 400 } }, 0.85, {}],
    ['ponder', { box: { x: 400, y: 300, w: 800, h: 360 } }, 0.7, { prompt: 'Which side wins?' }],
    ['texMorph', { box: { x: 800, y: 400, w: 320, h: 120 } }, 0.5, { texA: '\\frac{\\ca{a}}{\\cb{b}}', texB: '\\ca{a} + \\cb{b}' }],
    ['bluntArrow', { pts: [[200, 400], [420, 400]] }, 1.0, { c: 'c2' }],
  ];
  for (const [id, anchors, p, opts] of cases) {
    const rec = makeRecorder();
    Ink.micro.beginFrame(rec.S);
    const out = Ink.fx.run(rec.S, id, anchors, p, opts);
    assert.ok(out != null, `Ink.fx.run('${id}') returned null`);
    assert.ok(rec.shapes.length > 0 || rec.textCalls.length > 0, `Ink.fx.run('${id}') emitted nothing`);
    assert.ok(rec.shapes.every((sh) => sh.inReg), `Ink.fx.run('${id}') must run inside reg:true`);
  }

  // ghostTrail forces mute:true on echoes k >= 1 and restores on k === 0
  const recGhost = makeRecorder();
  const seenEchoes = [];
  Ink.fx.run(recGhost.S, 'ghostTrail', {
    drawFn(u, k, meta) {
      seenEchoes.push({ k, metaMute: meta.mute, sMute: Boolean(recGhost.S._inkMute) });
      recGhost.S.dot(300 + u * 200, 400, 8, { c: 'c1', fc: 'c1', fill: 'solid' });
    },
  }, 0.8, { count: 3, span: 0.3 });
  assert.ok(seenEchoes.filter((e) => e.k >= 1).every((e) => e.metaMute === true && e.sMute === true));
  const headEcho = seenEchoes.find((e) => e.k === 0);
  assert.ok(headEcho && headEcho.metaMute === false && headEcho.sMute === false);
});

// ---------- 4. engine/ink.js + engine/looks.js V3 contracts (pure-Node mock DOM) ----------
test('engine/ink.js + engine/looks.js: tightened glowCss, focal-only useGlow, hold:solo lifecycle, toneBehindText, titleConflict/titleWords/regViolations', () => {
  const { Ink, dom } = loadV3MountEnv();

  // 4a. Tightened glowCss & focal-only useGlow on night vs rose
  Ink.scene({
    id: 'v3-glow-test',
    dur: 6,
    draw(S) {
      // Small hue focal mark -> SHOULD glow on night
      S.circle(400, 400, 30, { c: 'c3', fc: 'c3', fill: 'solid', live: 1 });
      // Neutral ink shape -> auto skipGlow
      S.circle(600, 400, 30, { c: 'ink', fill: null, live: 1 });
      // Pattern fill -> auto skipGlow
      S.rect(800, 360, 80, 80, { c: 'c1', fc: 'c1', fill: 'tone2', live: 1 });
      // Large unfilled container (> 200px) -> auto skipGlow
      S.rect(1000, 200, 400, 300, { c: 'c1', fill: null, live: 1 });
    },
  });

  const rootNight = dom.makeEl('div');
  const ctrlNight = Ink.mount(rootNight, { scene: 'v3-glow-test', look: 'plate', pal: 'night', t: 1 });
  const pNight = ctrlNight.probe(1);
  assert.equal(pNight.glowCount, 1, 'only the single small hue focal mark should glow on night');
  assert.ok(pNight.glowAreaFrac > 0 && pNight.glowAreaFrac < 0.05);
  const fgHtmlNight = rootNight.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.ok(!fgHtmlNight.includes('drop-shadow') && !fgHtmlNight.includes('filter') && fgHtmlNight.includes('data-ink-glow'), 'V5: neon ladder glow, zero CSS/SVG filters');

  const rootRose = dom.makeEl('div');
  const ctrlRose = Ink.mount(rootRose, { scene: 'v3-glow-test', look: 'plate', pal: 'rose', t: 1 });
  const pRose = ctrlRose.probe(1);
  const fgHtmlRose = rootRose.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.equal(pRose.glowCount, 0, 'Sprint 3: Rose omits blur/neon glow marks in favor of flipped duotone');
  assert.equal(pRose.glowAreaFrac, 0, 'Sprint 3: Rose glowAreaFrac is 0');
  assert.equal(pRose.duotoneActive, true, 'Sprint 3: Rose activates flipped duotone on focused scene');
  assert.ok(fgHtmlRose.includes('data-riso="duotone"') && pRose.focusBlurs.length === 0, 'Sprint 3: Rose emits duotone under-pass with zero blur');

  // 4b. hold: 'solo' centered opening title lifecycle & auto-extended dur
  const drawCalls = [];
  const soloDef = Ink.scene({
    id: 'v3-solo-test',
    dur: 8,
    title: { text: 'SLIDE TO STAIN MAPS', hold: 'solo' },
    draw(S, t) {
      drawCalls.push(t);
      S.circle(960, 540, 80, { c: 'c1', fc: 'c1', fill: 'solid' });
    },
  });
  assert.equal(soloDef.dur, 10, 'hold:solo must auto-extend scene dur by 2.0s');

  const rootSolo = dom.makeEl('div');
  const ctrlSolo = Ink.mount(rootSolo, { scene: 'v3-solo-test', look: 'plate', pal: 'rose', t: 0 });
  drawCalls.length = 0;

  const pMidTitle = ctrlSolo.probe(1.0);
  assert.equal(drawCalls.length, 0, 'sceneDef.draw must NOT run for t < 2.0');
  assert.equal(pMidTitle.titleConflict, false);
  assert.equal(pMidTitle.titleWords, 4);
  const soloSvg = rootSolo.children[0].children[2].children[1].children[0]._fgGroup.innerHTML;
  assert.ok(soloSvg.includes('x="960.0" y="520.0"'), 'solo title must be centered at (960, 520)');
  assert.ok(soloSvg.includes('x="963.0" y="523.0"'), 'solo title must draw crisp +3,+3 tint shadow');
  assert.equal(soloSvg.includes('-dots3)'), false, 'solo title must NOT emit heroPatch dots3 pattern');

  // Breath window [1.85, 2.00]: neither title nor scene foreground
  const pBreath = ctrlSolo.probe(1.92);
  assert.equal(drawCalls.length, 0);
  assert.equal(pBreath.items.length, 0);

  // Scene local time starts at t - 2.0 for t >= 2.0
  const pBody = ctrlSolo.probe(2.5);
  assert.equal(drawCalls.length, 1);
  assert.ok(Math.abs(drawCalls[0] - 0.5) < 1e-6, `sceneDef.draw must receive t - 2.0 (expected 0.5, got ${drawCalls[0]})`);
  assert.equal(pBody.titleConflict, false);

  // 4c. toneBehindText detection (raw tone triggers; intervening paper cover clears) + regViolations
  Ink.scene({
    id: 'v3-probe-checks',
    dur: 4,
    draw(S, t) {
      S.rect(300, 300, 300, 120, { c: 'c1', fc: 'c1', fill: 'tone2', w: 0 });
      if (t >= 2) {
        S.rect(310, 310, 280, 100, { c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 0.96, w: 0 });
      }
      S.label(450, 360, 'RAW TONE', { size: 40, c: 'ink' });
      S.g({ reg: true }, () => {
        S.rect(800, 300, 100, 100, { c: 'c2', fc: 'c2', fill: 'solid', off: true });
        S.line(800, 500, 900, 500, { c: 'c1', w: 3, wobble: 0.9 });
      });
    },
  });
  const rootPr = dom.makeEl('div');
  const ctrlPr = Ink.mount(rootPr, { scene: 'v3-probe-checks', look: 'plate', pal: 'rose', t: 0 });
  const pDirty = ctrlPr.probe(0.5);
  assert.equal(pDirty.toneBehindText.length, 1);
  assert.equal(pDirty.toneBehindText[0].fillKind, 'tone2');
  assert.ok(pDirty.regViolations.some((v) => v.kind === 'reg-violation' && v.what === 'offset-in-reg'));
  assert.ok(pDirty.regViolations.some((v) => v.kind === 'reg-violation' && v.what === 'wobble-in-reg'));

  const pClean = ctrlPr.probe(2.5);
  assert.equal(pClean.toneBehindText.length, 0, 'intervening opaque paper cover must clear toneBehindText');

  // 4d. titleConflict === true when solo title and foreground coexist
  Ink.scene({
    id: 'v3-title-conflict',
    dur: 4,
    title: { text: 'TOO MANY WORDS IN TITLE' },
    draw(S) {
      S.label(960, 520, 'CONFLICT', { size: 72, _kind: 'title', _soloTitle: true });
      S.circle(400, 400, 50, { c: 'c1', fc: 'c1', fill: 'solid' });
    },
  });
  const rootConf = dom.makeEl('div');
  const ctrlConf = Ink.mount(rootConf, { scene: 'v3-title-conflict', look: 'plate', pal: 'rose', t: 0 });
  const pConf = ctrlConf.probe(0);
  assert.equal(pConf.titleConflict, true, 'coexisting solo title and foreground must set titleConflict: true');
  assert.equal(pConf.titleWords, 5);
});

// ---------- 5. lesson.html & engine/lesson.js ----------
test('lesson.html & engine/lesson.js: #say wrapping CSS, flyTrail single-digit paper pill, CALCDRAW.curve >= 48px clearance', () => {
  const html = fs.readFileSync(path.join(ROOT, 'lesson.html'), 'utf8');
  const sayBlock = (html.match(/#say\s*\{[^}]*\}/) || [])[0] || '';
  assert.ok(sayBlock.includes('white-space: normal'), '#say must set white-space: normal');
  assert.ok(sayBlock.includes('clamp('), '#say must use responsive clamp() font-size');
  assert.equal(sayBlock.includes('white-space: nowrap'), false, '#say must NOT use white-space: nowrap');
  assert.equal(sayBlock.includes('text-overflow: ellipsis'), false, '#say must NOT use text-overflow: ellipsis');
  assert.ok(/body\.step\s+#say\s*\{\s*display:\s*flex;/.test(html), 'body.step #say must use display: flex');

  // Execute real Ink.lesson scene to verify flyTrail & CALCDRAW.curve behavior
  const ctx = vm.createContext({ Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Ink: {} });
  ctx.globalThis = ctx;
  ctx.Ink.scene = (def) => { ctx._scene = def; return def; };
  ctx.Ink.hash01 = () => 0.5;
  for (const rel of ['engine/lmath.js', 'engine/lesson.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  const les = ctx.Ink.lesson({
    id: 'v3-curve-fly',
    data: { x: [[0.6], [-0.4]] },
    ops: [{ out: 'y', fn: 'map', of: 'x', act: 'relu' }],
    objects: {
      x: { kind: 'tensor', of: 'x', sym: 'x', role: 'in', c: 'c1' },
      y: { kind: 'tensor', of: 'y', sym: 'y', role: 'out', c: 'c3', blank: true },
      relu: { kind: 'plot', fn: 'relu', xr: [-1, 1], yr: [-0.2, 1.2], c: 'c3' },
    },
    beats: [
      { name: 'curve', shot: ['stage', ['x', 'relu', 'y']], do: [['calc', 'y', { style: 'curve', plot: 'relu' }]], say: 'Map input through curve.' },
    ],
  });
  const beat = les.beats[0];
  const st = beat.steps.find((s) => s.verb === 'calc');
  // Sample mid-flight of first cell (u ~ 0.87 so flyTrail is mid-arc)
  const d0 = st.dk[0];
  const tFly = st.t0 + 0.87 * d0;
  const recFly = makeRecorder();
  ctx._scene.draw(recFly.S, tFly);

  // flyTrail emits dashed arc [6, 5] w:2 + opaque paper pill + single moving digit (no 3 ghost copies of '0.60')
  const dashedArc = recFly.shapes.find((sh) => sh.kind === 'path' && Array.isArray(sh.st.dash) && sh.st.dash[0] === 6 && sh.st.dash[1] === 5 && sh.st.w === 2);
  assert.ok(dashedArc, 'flyTrail must draw dashed arc (w:2, dash:[6,5])');
  const paperPill = recFly.shapes.find((sh) => sh.kind === 'poly' && sh.st.fc === 'paper' && sh.st.fill === 'solid' && Math.abs(sh.st.fillAlpha - 0.92) < 1e-6);
  assert.ok(paperPill, 'flyTrail must draw opaque paper pill (fillAlpha:0.92)');
  const flyDigits = recFly.textCalls.filter((tc) => tc.str === '0.60' && tc.st.c === 'c3');
  assert.equal(flyDigits.length, 1, `flyTrail must emit exactly 1 moving digit (no 3 ghost copies), got ${flyDigits.length}`);

  // Sample settled-at-y-axis phase (u ~ 0.72) to verify CALCDRAW.curve >= 48px y-axis clearance & paper pill
  const tCurve = st.t0 + 0.72 * d0;
  const recCurve = makeRecorder();
  ctx._scene.draw(recCurve.S, tCurve);
  const c3Label = recCurve.textCalls.find((tc) => tc.str === '0.60' && tc.st.c === 'c3');
  const c3HorizLine = recCurve.shapes.find((sh) => sh.kind === 'line' && sh.st.c === 'c3' && sh.st.dash === true);
  assert.ok(c3Label && c3HorizLine, 'CALCDRAW.curve must render horizontal dashed c3 line and result label');
  const yAxisX = c3HorizLine.geom.x2;
  assert.ok(Math.abs(c3Label.x - yAxisX) >= 48, `CALCDRAW.curve result clearance ${Math.abs(c3Label.x - yAxisX)}px must be >= 48px`);
  assert.ok(recCurve.shapes.some((sh) => sh.kind === 'poly' && sh.st.fc === 'paper' && sh.st.fill === 'solid' && Math.abs(sh.st.fillAlpha - 0.92) < 1e-6), 'CALCDRAW.curve result must sit on opaque paper pill');
});

// ---------- 6. tools/lint.mjs V3 evaluate() guardrails ----------
test('tools/lint.mjs: evaluate() fails on toneBehindText, glowLeak, titleExclusive, titleWords, regViolation, domTextCut, fromCharCode(35/0x23) while clean frames pass', () => {
  const baseSample = (patch = {}) => [{
    t: 0,
    probe: {
      t: 0,
      items: [{ kind: 'label', str: 'CELL', size: 40, box: { x: 400, y: 400, w: 120, h: 40 } }],
      words: 1,
      minFont: 40,
      textOverlap: 0,
      outOfSafe: 0,
      inkBox: { x: 300, y: 200, w: 1320, h: 680 },
      heroBox: { x: 300, y: 200, w: 1320, h: 680 },
      hash: 'aaaa0001',
      boxedText: 0,
      mathWords: 0,
      toneBehindText: [],
      glowCount: 4,
      glowAreaFrac: 0.04,
      titleConflict: false,
      titleWords: 3,
      regViolations: [],
      ...patch,
    },
  }];

  const clean = evaluate(baseSample(), { comp: 'static', rawSrc: 'S.rect(0,0,10,10,{fc:"c1"});' });
  assert.equal(clean.pass, true, `clean frame should pass: ${JSON.stringify(clean.fails)}`);

  const rTone = evaluate(baseSample({ toneBehindText: [{ i: 0, kind: 'label', str: 'CELL', box: { x: 400, y: 400, w: 120, h: 40 }, fillKind: 'tone2' }] }), { comp: 'static' });
  assert.equal(rTone.pass, false);
  assert.ok(rTone.fails.some((f) => f.check === 'toneBehindText'));

  const rGlowCnt = evaluate(baseSample({ glowCount: 13 }), { comp: 'static' });
  assert.equal(rGlowCnt.pass, false);
  assert.ok(rGlowCnt.fails.some((f) => f.check === 'glowLeak'));

  const rGlowArea = evaluate(baseSample({ glowAreaFrac: 0.15 }), { comp: 'static' });
  assert.equal(rGlowArea.pass, false);
  assert.ok(rGlowArea.fails.some((f) => f.check === 'glowLeak'));

  const rTitleEx = evaluate(baseSample({ titleConflict: true }), { comp: 'static' });
  assert.equal(rTitleEx.pass, false);
  assert.ok(rTitleEx.fails.some((f) => f.check === 'titleExclusive'));

  const rTitleW = evaluate(baseSample({ titleWords: 5 }), { comp: 'static' });
  assert.equal(rTitleW.pass, false);
  assert.ok(rTitleW.fails.some((f) => f.check === 'titleWords'));

  const rReg = evaluate(baseSample({ regViolations: [{ kind: 'reg-violation', what: 'offset-in-reg', box: { x: 100, y: 100, w: 50, h: 50 } }] }), { comp: 'static' });
  assert.equal(rReg.pass, false);
  assert.ok(rReg.fails.some((f) => f.check === 'regViolation'));

  // small-offset alone should NOT trigger regViolation hard fail
  const rSmallOff = evaluate(baseSample({ regViolations: [{ kind: 'small-offset', what: 'small-shape-offset', box: { x: 100, y: 100, w: 50, h: 50 } }] }), { comp: 'static' });
  assert.equal(rSmallOff.pass, true);

  const rDomCut = evaluate(baseSample(), { comp: 'static', domTextCut: [{ selector: '#say', overflowPx: 24, scrollWidth: 824, clientWidth: 800 }] });
  assert.equal(rDomCut.pass, false);
  assert.ok(rDomCut.fails.some((f) => f.check === 'domTextCut'));

  const rChar35 = evaluate(baseSample(), { comp: 'static', rawSrc: 'const col = String.fromCharCode(35) + "ff00aa";' });
  assert.equal(rChar35.pass, false);
  assert.ok(rChar35.fails.some((f) => f.check === 'rawColour'));

  const rCharHex = evaluate(baseSample(), { comp: 'static', rawSrc: 'const col = String.fromCharCode(0x23) + "ff00aa";' });
  assert.equal(rCharHex.pass, false);
  assert.ok(rCharHex.fails.some((f) => f.check === 'rawColour'));
});

// ---------- 7. cli/catalog.mjs & cli/lesson-lint.mjs ----------
test('cli/catalog.mjs & cli/lesson-lint.mjs: --list fx, --inspect fx:residualSquare (<60 tok), --budget-check V3 gates, >78-char say warn', () => {
  const listFx = runCatalogCli(['--list', 'fx', '--compact']);
  assert.equal(listFx.status, 0, listFx.stderr);
  const fxObj = JSON.parse(listFx.stdout.trim());
  assert.equal(fxObj.ok, true);
  assert.ok(Array.isArray(fxObj.fx));
  for (const id of ['residualSquare', 'dualSync', 'link', 'pulseCascade', 'sweep', 'basisShear', 'condCrop', 'ghostTrail', 'ponder', 'texMorph', 'bluntArrow']) {
    assert.ok(fxObj.fx.includes(id), `--list fx missing ${id}`);
  }

  const insp = runCatalogCli(['--inspect', 'fx:residualSquare', '--compact']);
  assert.equal(insp.status, 0, insp.stderr);
  const inspText = insp.stdout.trim();
  const inspObj = JSON.parse(inspText);
  assert.equal(inspObj.ok, true);
  assert.equal(inspObj.id, 'residualSquare');
  const estTokens = Math.ceil(Buffer.byteLength(inspText, 'utf8') / 4);
  assert.ok(estTokens < 60, `--inspect fx:residualSquare --compact estTokens=${estTokens} must be < 60 (${inspText})`);

  // --budget-check rejects allowOverlap:true, hold:'stay' without static:true, String.fromCharCode(35), title > 4 words
  const htmlFixtures = [
    ['allow-overlap.html', '<script>Ink.micro.label(S, "A", [100,100], { allowOverlap: true });</script>', 'allowOverlap'],
    ['stay-timed.html', '<script>Ink.scene({ id: "s", dur: 8, title: { text: "SHORT", hold: "stay" }, draw() {} });</script>', 'title.hold'],
    ['fromchar.html', '<script>const c = String.fromCharCode(35) + "112233";</script>', 'source'],
    ['long-title.html', '<script>Ink.scene({ id: "s", dur: 8, title: { text: "ONE TWO THREE FOUR FIVE", hold: "solo" }, draw() {} });</script>', 'title'],
  ];
  for (const [fname, content, expectedField] of htmlFixtures) {
    const fp = path.join(TMP, fname);
    fs.writeFileSync(fp, content, 'utf8');
    const r = runCatalogCli(['--budget-check', fp, '--compact']);
    assert.equal(r.status, 2, `${fname} must exit 2, got ${r.status}: ${r.stdout}`);
    const obj = JSON.parse(r.stdout.trim());
    assert.equal(obj.status, 'FAIL');
    assert.ok(obj.issues.some((i) => i.field === expectedField), `${fname} expected issue field ${expectedField}: ${r.stdout}`);
  }

  // hold:'stay' IS allowed when static:true
  const okStay = path.join(TMP, 'ok-static-stay.html');
  fs.writeFileSync(okStay, '<script>Ink.scene({ id: "s", static: true, title: { text: "STATIC TITLE", hold: "stay" }, draw() {} });</script>', 'utf8');
  assert.equal(runCatalogCli(['--budget-check', okStay, '--compact']).status, 0);

  // .beats.json validation (valid passes exit 0, invalid fails exit 2)
  const goodBeats = path.join(TMP, 'good.beats.json');
  fs.writeFileSync(goodBeats, JSON.stringify({
    id: 'good-plan',
    title: 'SLIDE TO STAIN MAPS',
    beats: [
      { id: 'b1', q: 'How do parts connect?', focus: '*', show: ['a', 'b'], cam: 'wide', change: 'none', hold: 2.0 },
      { id: 'b2', q: 'What is inside patch?', focus: 'a', show: ['a'], cam: { to: 'a', fit: 0.62 }, change: 'none', hold: 1.5 },
      { id: 'b3', q: 'How do they couple?', focus: '*', show: ['a', 'b'], cam: 'wide', change: 'none', hold: 2.0 },
    ],
  }));
  assert.equal(runCatalogCli(['--budget-check', goodBeats, '--compact']).status, 0);

  const badBeats = path.join(TMP, 'bad.beats.json');
  fs.writeFileSync(badBeats, JSON.stringify({
    id: 'bad-plan',
    title: 'ONE TWO THREE FOUR FIVE',
    beats: [
      { id: 'b1', q: 'One two three four five six seven eight nine?', focus: 'a', show: ['a', 'b', 'c', 'd'], cam: { to: 'a' }, change: 'drv', hold: 0.5 },
      { id: 'b2', q: 'Missing wide close?', focus: 'b', show: ['b'], cam: { to: 'b' }, change: 'none', hold: 1.5 },
    ],
  }));
  const badBeatsRes = runCatalogCli(['--budget-check', badBeats, '--compact']);
  assert.equal(badBeatsRes.status, 2);
  const badBeatsObj = JSON.parse(badBeatsRes.stdout.trim());
  assert.equal(badBeatsObj.status, 'FAIL');
  assert.ok(badBeatsObj.issues.length >= 4);

  // lesson-lint soft warning for > 78-char say (while <= 14 words stays ok: true)
  const longSayRes = lintLesson({
    id: 'long-say-warn',
    data: { x: [[0.5]] },
    objects: { x: { kind: 'tensor', of: 'x', sym: 'x', role: 'val', c: 'c1' } },
    beats: [
      {
        name: 'overview',
        shot: 'wide',
        q: 'Why does it wrap?',
        say: 'Supercalifragilistic transformation demonstration illustrating extraordinarily lengthened caption character boundaries cleanly.',
      },
    ],
  });
  assert.equal(longSayRes.ok, true, `>78-char say must be a soft warning, not a hard fail: ${JSON.stringify(longSayRes.fails)}`);
  assert.ok(longSayRes.warns.some((w) => w.field === 'beats[0].say' && />78 chars/.test(w.msg)), 'expected >78-char soft warning on beats[0].say');
});
