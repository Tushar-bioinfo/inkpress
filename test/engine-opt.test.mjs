import test from 'node:test';
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  resolveCdpTimeoutMs,
  defaultMaxBrowsers,
  chromeTmpRoot,
  chromeSpawnEnv,
  acquireBrowserLock,
  createCdpSender,
} from '../tools/chrome.mjs';
import {
  LOCKED_LOOK_FONTS,
  analyzeBundleAssets,
  buildHtmlBundle,
  buildPageBundle,
} from '../cli/bundle.mjs';
import { appendRuns, MAX_RUNS_LINES } from '../cli/build.mjs';
import { buildLessonHtml, pickBeatStillTime } from '../cli/lesson.mjs';
import { lintLesson, loadLessonInput } from '../cli/lesson-lint.mjs';
import { loadKit, loadSpecInput } from '../cli/kit.mjs';
import { resolveTour } from '../cli/tour.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeDomStub() {
  const listeners = new Map();
  let nextObserver = null;
  let imageDecodes = 0;

  class FakeEl {
    constructor(tag, ns = null) {
      this.tagName = tag.toUpperCase();
      this.ns = ns;
      this.id = '';
      this.className = '';
      this.dataset = {};
      this.style = {};
      this.attrs = {};
      this.children = [];
      this.parentNode = null;
      this._innerHTML = '';
      this.textContent = '';
      this.clientWidth = 1920;
      this.clientHeight = 1080;
      this.offsetWidth = 80;
      this.offsetHeight = 40;
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === 'class') this.className = String(v);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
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
      return null;
    }
    querySelectorAll(sel) {
      if (sel.startsWith('[data-ink-def=')) return [];
      return [];
    }
    getContext() {
      return {
        save() {}, restore() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        arc() {}, closePath() {}, fill() {}, quadraticCurveTo() {},
        measureText(s) { return { width: String(s).length * 10, actualBoundingBoxAscent: 12, actualBoundingBoxDescent: 3, fontBoundingBoxAscent: 14, fontBoundingBoxDescent: 4 }; },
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

  const document = {
    head,
    body,
    activeElement: null,
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById(id) {
      return head.children.find((c) => c.id === id) || null;
    },
    createElement(tag) { return new FakeEl(tag); },
    createElementNS(ns, tag) { return new FakeEl(tag, ns); },
  };

  const windowObj = {
    location: { search: '' },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
  };

  class FakeResizeObserver {
    constructor(cb) { this.cb = cb; this.disconnected = false; nextObserver = this; }
    observe() {}
    disconnect() { this.disconnected = true; }
  }

  let decodeBlocker = null;

  class FakeImage {
    decode() {
      imageDecodes += 1;
      return decodeBlocker ? decodeBlocker() : Promise.resolve();
    }
  }

  return {
    root,
    document,
    window: windowObj,
    listeners,
    ResizeObserver: FakeResizeObserver,
    Image: FakeImage,
    setDecodeBlocker: (fn) => { decodeBlocker = fn; },
    getLastObserver: () => nextObserver,
    getImageDecodes: () => imageDecodes,
  };
}

function makeEngineEnv({ withDom = false } = {}) {
  const dom = withDom ? makeDomStub() : null;
  const ctxObj = {
    Ink: {},
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error,
    console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: (fn) => { fn(0); return 1; },
    cancelAnimationFrame() {},
  };
  if (dom) {
    dom.window.Ink = ctxObj.Ink;
    ctxObj.document = dom.document;
    ctxObj.window = dom.window;
    ctxObj.ResizeObserver = dom.ResizeObserver;
    ctxObj.Image = dom.Image;
  }
  const ctx = vm.createContext(ctxObj);
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  run('engine/tokens.js');
  run('engine/ink.js');
  run('engine/looks.js');
  run('engine/lmath.js');
  run('engine/lesson.js');
  run('engine/story.js');
  return { Ink: ctx.Ink, ctx, dom, run };
}

test('tools/chrome.mjs: timeout resolution, Linux socket guards, max-browser defaults, semaphore & CDP deadline', async () => {
  assert.equal(resolveCdpTimeoutMs({}, {}), 30_000);
  assert.equal(resolveCdpTimeoutMs({}, { INKPRESS_CDP_TIMEOUT_MS: '12500' }), 12_500);
  assert.equal(resolveCdpTimeoutMs({ cdpTimeoutMs: 4200 }, { INKPRESS_CDP_TIMEOUT_MS: '12500' }), 4200);

  assert.equal(defaultMaxBrowsers({ platform: 'linux', totalMemBytes: 11 * 1024 ** 3, swapTotalBytes: 0, env: {} }), 1);
  assert.equal(defaultMaxBrowsers({ platform: 'linux', totalMemBytes: 32 * 1024 ** 3, swapTotalBytes: 0, env: {} }), 1);
  assert.equal(defaultMaxBrowsers({ platform: 'linux', totalMemBytes: 32 * 1024 ** 3, swapTotalBytes: 4 * 1024 ** 3, env: {} }), 2);
  assert.equal(defaultMaxBrowsers({ platform: 'linux', totalMemBytes: 8 * 1024 ** 3, swapTotalBytes: 0, env: { INKPRESS_MAX_BROWSERS: '3' } }), 3);

  const longDir = '/tmp/' + 'a'.repeat(90);
  if (process.platform === 'linux' && fs.existsSync('/tmp')) {
    assert.equal(chromeTmpRoot({ TMPDIR: longDir }), '/tmp');
    assert.equal(chromeSpawnEnv({ TMPDIR: longDir }).TMPDIR, '/tmp');
  }

  // OS-backed semaphore lock: real multi-process mutual exclusion + SIGKILL crash recovery + timeout + idempotence
  const lockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-lock-test-'));
  try {
    const chromeUrl = pathToFileURL(path.join(ROOT, 'tools', 'chrome.mjs')).href;
    const activeFlag = path.join(lockDir, 'active.flag');
    const racerCode = `
      import fs from 'node:fs';
      import { acquireBrowserLock } from ${JSON.stringify(chromeUrl)};
      const [lockDir, activeFlag] = process.argv.slice(1);
      const lk = await acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 5000, pollMs: 5 });
      try {
        const fd = fs.openSync(activeFlag, 'wx');
        fs.closeSync(fd);
        await new Promise((r) => setTimeout(r, 20));
        fs.unlinkSync(activeFlag);
      } finally {
        await lk.release();
      }
    `;
    await Promise.all([0, 1, 2, 3].map(() => new Promise((res, rej) => {
      const child = cp.spawn(process.execPath, ['--input-type=module', '-e', racerCode, lockDir, activeFlag], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stderr = '';
      child.stderr.on('data', (d) => { stderr += d.toString(); });
      child.on('error', rej);
      child.on('exit', (code) => {
        if (code === 0) res();
        else rej(new Error(`racer exited ${code}: ${stderr}`));
      });
    })));
    assert.equal(fs.existsSync(activeFlag), false);

    // Real SIGKILL crash recovery: child acquires slot, gets SIGKILLed, parent acquires same slot cleanly
    const holderCode = `
      import { acquireBrowserLock } from ${JSON.stringify(chromeUrl)};
      const lockDir = process.argv[1];
      await acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 2000, pollMs: 5 });
      process.stdout.write('ACQUIRED\\n');
      setInterval(() => {}, 1000);
    `;
    const holder = cp.spawn(process.execPath, ['--input-type=module', '-e', holderCode, lockDir], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let holderOut = '';
    let holderErr = '';
    holder.stderr.on('data', (d) => { holderErr += d.toString(); });
    await new Promise((res, rej) => {
      holder.stdout.on('data', (d) => {
        holderOut += d.toString();
        if (holderOut.includes('ACQUIRED\n')) res();
      });
      holder.once('error', rej);
      holder.once('exit', (code) => {
        if (!holderOut.includes('ACQUIRED\n')) rej(new Error(`holder exited early (${code}): ${holderErr}`));
      });
    });

    await assert.rejects(
      () => acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 80, pollMs: 5 }),
      /Timed out waiting for Chrome browser lock slot/,
    );
    const holderExit = new Promise((res) => holder.once('exit', res));
    holder.kill('SIGKILL');
    await holderExit;

    const recovered = await acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 500, pollMs: 5 });
    assert.equal(recovered.slot, 0);
    await recovered.release();

    const l1 = await acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 500, pollMs: 10 });
    assert.equal(l1.slot, 0);
    await assert.rejects(
      () => acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 60, pollMs: 10 }),
      /Timed out waiting for Chrome browser lock slot/,
    );
    await l1.release();
    await l1.release(); // idempotent

    const l2 = await acquireBrowserLock({ maxBrowsers: 1, lockDir, lockTimeoutMs: 500, pollMs: 10 });
    assert.equal(l2.slot, 0);
    await l2.release();
  } finally {
    fs.rmSync(lockDir, { recursive: true, force: true });
  }

  // Per-command CDP timeout rejects with method name and invokes teardown callback
  let timedOut = false;
  const fakeWs = { readyState: 1, send() {} };
  const cdp = createCdpSender(fakeWs, {
    timeoutMs: 30,
    onTimeout: async () => { timedOut = true; },
  });
  await assert.rejects(
    () => cdp.send('Page.captureScreenshot', { format: 'png' }),
    /CDP command "Page\.captureScreenshot" timed out after 30 ms/,
  );
  assert.equal(timedOut, true);
  cdp.closePending('done');

  // Synchronous throw inside onTimeout must still reject cleanly instead of hanging pending promise
  const throwingCdp = createCdpSender(fakeWs, {
    timeoutMs: 25,
    onTimeout: () => { throw new Error('teardown failed synchronously'); },
  });
  await assert.rejects(
    () => throwingCdp.send('Runtime.evaluate', { expression: '1+1' }),
    /CDP command "Runtime\.evaluate" timed out after 25 ms/,
  );
  throwingCdp.closePending('done');

  // tools/chrome.mjs page.seek & page.png await window.__ink.frameReady before screenshot
  const chromeSrc = read('tools/chrome.mjs');
  assert.ok(chromeSrc.includes('window.__ink.frameReady'), 'chrome page helpers must await frameReady');
});

test('engine/looks.js: LOOKS.plate.usesInkBox is false while LOOKS.poster.usesInkBox stays true', () => {
  const { Ink } = makeEngineEnv();
  assert.equal(Ink.look('plate').usesInkBox, false);
  assert.equal(Ink.look('poster').usesInkBox, true);
});

test('engine/ink.js: S.g return + wobble/reg inheritance, S.axes zero-span, mathNodes pruning, LRU cache, lazy decode/underPane/ornSvg & destroy()', async () => {
  const { Ink, dom } = makeEngineEnv({ withDom: true });

  // S.axes zero-span guard + S.g return value + S.g({ reg: true, wobble: 0 })
  let axesOut = null;
  let gRet = null;
  let drawT = 0;
  Ink.sticker('demo_stk', { line: 'data:image/png;base64,AA==', tone: 'data:image/png;base64,AA==' });
  Ink.scene({
    id: 'opt-test',
    dur: 4,
    draw(S, t) {
      drawT = t;
      gRet = S.g({ reg: true, wobble: 0 }, () => {
        S.rect(100, 100, 120, 80, { c: 'ink', fc: 'c1', fill: 'solid' });
        return { anchorX: 160, anchorY: 140 };
      });
      // Outer shape keeps default wobble cleanly; S.axes handles zero-span ranges
      const ax = S.axes({ x: 200, y: 200, w: 300, h: 200, xr: [5, 5], yr: [2, 2] });
      axesOut = [ax.px(5), ax.py(2)];
      // Changing anonymous math latex across frames triggers slot:* pruning
      S.math(400, 300, `x=${Math.round(t * 10)}`, { size: 44 });
      S.math(500, 300, `fixed=${Math.round(t * 10)}`, { id: 'named', size: 44 });
    },
  });

  const ctrl = Ink.mount(dom.root, { scene: 'opt-test', look: 'poster', pal: 'rose', ui: true });
  await ctrl.ready;

  assert.deepEqual(gRet, { anchorX: 160, anchorY: 140 });
  assert.equal(Number.isFinite(axesOut[0]) && Number.isFinite(axesOut[1]), true);
  assert.equal(drawT, 0);
  // Zero stickers called -> zero Image.decode() calls
  assert.equal(dom.getImageDecodes(), 0);
  // Poster has empty ornament -> ornSvg has empty innerHTML (no 144 defs cloned)
  const stage = dom.root.children[0];
  const ornSvg = stage.children[1];
  const contentViewport = stage.children[2];
  const underPaneEl = contentViewport.children[0];
  assert.equal(ornSvg.innerHTML, '');
  assert.equal(underPaneEl.children.length, 2);
  // underPane fgSvg was NOT populated with buildDefsHtml because it's lazy!
  assert.equal(underPaneEl.children[0].innerHTML, '');

  // Seek across many frames with changing anonymous math -> slot:* nodes are pruned, not leaked!
  const overPaneEl = contentViewport.children[1];
  const mathLayer = overPaneEl.children[1];
  for (let i = 1; i <= 20; i++) {
    ctrl.seek(i * 0.15);
  }
  const visibleAnonCount = mathLayer.children.filter((n) => n.dataset.latex?.startsWith('x=')).length;
  assert.equal(visibleAnonCount, 1);

  // Verify LRU eviction cap (<= 512) on mathHtmlCache via 600 distinct formulas
  Ink.scene({
    id: 'math-lru-test',
    dur: 1,
    draw(S) {
      for (let i = 0; i < 600; i++) {
        S.math(300, 300, `v_${i}`, { id: `m${i}`, size: 44 });
      }
    },
  });
  const ctrl2 = Ink.mount(dom.root, { scene: 'math-lru-test', look: 'plate', pal: 'rose', ui: false });
  await ctrl2.ready;
  assert.equal(Ink._cacheLimits.math, 512);

  // destroy() / unmount() disconnects ResizeObserver, removes window listeners, and clears stage
  const ro = dom.getLastObserver();
  assert.equal(ro.disconnected, false);
  assert.equal(dom.listeners.get('resize')?.size > 0, true);
  ctrl2.destroy();
  assert.equal(ro.disconnected, true);
  assert.equal(dom.root.children.length, 0);
  assert.equal(typeof ctrl.unmount, 'function');
  ctrl.unmount();
  assert.equal(dom.listeners.get('resize')?.size || 0, 0);
  assert.equal(dom.listeners.get('keydown')?.size || 0, 0);

  // Late sticker decode triggered after initial mount on a later seek(t) is tracked by frameReady
  Ink.scene({
    id: 'late-sticker-test',
    dur: 4,
    draw(S, t) {
      if (t >= 1.5) S.sticker('demo_stk', 500, 500, 200);
      else S.rect(200, 200, 120, 80, { c: 'ink', fc: 'c1', fill: 'solid' });
    },
  });
  const lateCtrl = Ink.mount(dom.root, { scene: 'late-sticker-test', look: 'plate', pal: 'rose', ui: false });
  await lateCtrl.ready;
  assert.equal(lateCtrl.pendingAssets, 0);
  let resolveDecode;
  const decodeGate = new Promise((r) => { resolveDecode = r; });
  dom.setDecodeBlocker(() => decodeGate);
  lateCtrl.seek(2);
  assert.equal(lateCtrl.pendingAssets > 0, true);
  assert.equal(dom.window.__ink.pendingAssets > 0, true);
  const beforeUnlock = await Promise.race([
    dom.window.__ink.frameReady.then(() => 'ready'),
    new Promise((r) => setTimeout(() => r('pending'), 20)),
  ]);
  assert.equal(beforeUnlock, 'pending');
  resolveDecode();
  await dom.window.__ink.frameReady;
  assert.equal(lateCtrl.pendingAssets, 0);
  lateCtrl.destroy();
});

test('engine/lesson.js: ABLOCK.net ops-only guard, 4-input workGeo/closeDot, FOVER.activate plot precedence, configurable crumbRoot', () => {
  const { Ink } = makeEngineEnv();
  const { ABLOCK, workGeo, closeDot, FOVER, compileFilm } = Ink.lessonInternals;

  // 1. ABLOCK.net + ABLOCK.dims on ops-only lesson (matvec op, no spec.layer) + multi-layer accuracy
  const opsMatvecLesson = {
    id: 'ops-net',
    data: { a: [[0.8], [0.4]], M: [[0.5, -0.3], [0.2, 0.9]] },
    ops: [{ out: 'y', fn: 'matvec', W: 'M', x: 'a' }],
    objects: {
      arch: { kind: 'arch', blocks: [{ id: 'l1', label: 'layer', icon: 'net', inner: ['M'], in: 'a', out: 'y' }] },
      a: { kind: 'tensor', of: 'a', sym: 'a', role: 'in', c: 'c1' },
      M: { kind: 'tensor', of: 'M', sym: 'M', role: 'w', c: 'c4' },
      y: { kind: 'tensor', of: 'y', sym: 'y', role: 'out', c: 'c3' },
    },
    beats: [{ name: 'w', shot: 'wide', say: 'Overview of net block.' }],
  };
  const compiledMv = compileFilm(opsMatvecLesson);
  const Vmv = compiledMv.values(compiledMv.data);
  const lines = [];
  const fakeS = {
    line: (...args) => lines.push(args),
    circle() {},
    dot() {},
    math() {},
    label() {},
    num() {},
    val() {},
    rect() {},
    path() {},
    arc() {},
    poly() {},
    arrow() {},
    g(_o, fn) { if (typeof _o === 'function') return _o(); if (fn) return fn(); },
  };
  const ctxMv = { V: Vmv, lay: {}, objs: opsMatvecLesson.objects, les: compiledMv };
  assert.doesNotThrow(() => ABLOCK.net(fakeS, 960, 540, 380, ctxMv, opsMatvecLesson.objects.arch.blocks[0], 1));
  assert.equal(lines.length, 4); // 2x2 net
  assert.equal(ABLOCK.dims(ctxMv, opsMatvecLesson.objects.arch.blocks[0]), '\\ca{2}\\to\\cd{2}');

  // Multi-layer ops-only network resolves distinct dimensions per block (2->3 and 3->1)
  const multiLayerSpec = {
    id: 'ops-multi-net',
    data: {
      x: [[0.8], [0.4]],
      W1: [[0.1, 0.2], [0.3, 0.4], [0.5, 0.6]],
      W2: [[0.2, -0.3, 0.4]],
    },
    ops: [
      { out: 'h1', fn: 'matvec', W: 'W1', x: 'x' },
      { out: 'y', fn: 'matvec', W: 'W2', x: 'h1' },
    ],
    objects: {
      arch: {
        kind: 'arch',
        blocks: [
          { id: 'l1', label: 'hidden', icon: 'net', inner: ['W1'], in: 'x', out: 'h1' },
          { id: 'l2', label: 'head', icon: 'net', inner: ['W2'], in: 'h1', out: 'y' },
        ],
      },
      x: { kind: 'tensor', of: 'x', sym: 'x', role: 'in', c: 'c1' },
      W1: { kind: 'tensor', of: 'W1', sym: 'W_1', role: 'w', c: 'c4' },
      h1: { kind: 'tensor', of: 'h1', sym: 'h_1', role: 'h', c: 'ink' },
      W2: { kind: 'tensor', of: 'W2', sym: 'W_2', role: 'w', c: 'c4' },
      y: { kind: 'tensor', of: 'y', sym: 'y', role: 'out', c: 'c3' },
    },
    beats: [{ name: 'w', shot: 'wide', say: 'Two layers in sequence.' }],
  };
  const compiledMulti = compileFilm(multiLayerSpec);
  const ctxMulti = {
    V: compiledMulti.values(compiledMulti.data),
    lay: {},
    objs: multiLayerSpec.objects,
    les: compiledMulti,
  };
  const [bL1, bL2] = multiLayerSpec.objects.arch.blocks;
  assert.equal(ABLOCK.dims(ctxMulti, bL1), '\\ca{2}\\to\\cd{3}');
  assert.equal(ABLOCK.dims(ctxMulti, bL2), '\\ca{3}\\to\\cd{1}');
  const mlLines = [];
  const mlS = { ...fakeS, line: (...args) => mlLines.push(args) };
  ABLOCK.net(mlS, 600, 540, 340, ctxMulti, bL1, 1);
  assert.equal(mlLines.length, 6);
  mlLines.length = 0;
  ABLOCK.net(mlS, 1200, 540, 340, ctxMulti, bL2, 1);
  assert.equal(mlLines.length, 3);

  // Pure ops-only without matvec falls back gracefully without crashing
  const ctxFallback = { V: { z: [[1], [2]] }, lay: {}, objs: {}, les: { ops: [] } };
  assert.doesNotThrow(() => ABLOCK.net(fakeS, 960, 540, 380, ctxFallback, { id: 'b', icon: 'net' }, 1));
  assert.equal(ABLOCK.dims(ctxFallback, { id: 'b', icon: 'net' }), '');

  // 2. workGeo preserves exact legacy slots for n=1, 2, 3 and only shifts layout for n>=4
  for (const n of [1, 2, 3]) {
    assert.deepEqual([...workGeo({ n, fast: false }).xs], [620, 960, 1300]);
    assert.deepEqual([...workGeo({ n, fast: true }).xs], [280, 600, 920]);
  }
  const g4 = workGeo({ n: 4, fast: false });
  assert.equal(g4.xs.length, 4);
  assert.ok(g4.xs.every((x) => Number.isFinite(x)));
  assert.ok(g4.xs[0] >= 350 && g4.xs[3] <= 1570);

  // closeDot on 4-input layer produces finite geometry without crashing
  const fourInSpec = {
    id: 'four-in',
    data: { x: [[0.5], [0.2], [0.8], [0.4]], W: [[0.1, 0.2, 0.3, 0.4]], b: [[0.1]] },
    layer: { x: 'x', W: 'W', b: 'b', z: 'z', h: 'h', act: 'relu' },
    objects: {
      x: { kind: 'tensor', of: 'x', sym: 'x', role: 'in', c: 'c1' },
      W: { kind: 'tensor', of: 'W', sym: 'W', role: 'w', c: 'c4' },
      b: { kind: 'tensor', of: 'b', sym: 'b', role: 'b', c: 'c2' },
      z: { kind: 'tensor', of: 'z', sym: 'z', role: 'z', c: 'ink' },
    },
    beats: [{ name: 'close', shot: ['close', 'W', 0], say: 'Four inputs close dot.' }],
  };
  const fourLes = compileFilm(fourInSpec);
  const b0 = fourLes.beats[0];
  const dotStep = b0.steps.find((s) => s.verb === 'dotUnroll');
  assert.equal(dotStep.n, 4);
  const ctx4 = {
    t: dotStep.t0 + 5,
    lay: fourInSpec.layer,
    V: fourLes.values(fourInSpec.data),
    objs: fourInSpec.objects,
    beat: b0,
    pose: b0.poses,
    camZ: 1.4,
    toScreen: (q) => q,
    rowOut: { id: 'W', row: 0, k: 1, out: 1, back: 0, D: dotStep.t0 + 6.3, st: dotStep },
  };
  const drawnX = [];
  const fakeS4 = {
    ...fakeS,
    label(x, y) { drawnX.push([x, y]); },
    math(x, y) { drawnX.push([x, y]); },
  };
  assert.doesNotThrow(() => closeDot(fakeS4, dotStep, ctx4, workGeo(dotStep), 0, ctx4.V._dots[0].terms, 4));
  assert.ok(drawnX.length > 0 && drawnX.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));

  // 3. FOVER.activate & pull framing keep exact plot ID consistency
  const plotHits = [];
  const actCtx = {
    lay: { z: 'z', h: 'h' },
    V: { z: [[0.5]], h: [[0.62]] },
    pose: { relu: { x: 100, y: 200, s: 1 }, sigPlot: { x: 900, y: 500, s: 1 } },
    objs: {
      relu: { w: 400, h: 300, xr: [-1, 1], yr: [-1, 1] },
      sigPlot: { w: 400, h: 300, xr: [-1, 1], yr: [-1, 1] },
    },
  };
  const actS = {
    ...fakeS,
    label(x, y) { plotHits.push([x, y]); },
    dot(x, y) { plotHits.push([x, y]); },
  };
  FOVER.activate(actS, { row: 0, opt: { plot: 'sigPlot' } }, 0.6, actCtx);
  assert.ok(plotHits.some(([x]) => x > 800), `expected sigPlot around x=900, got ${JSON.stringify(plotHits)}`);

  // If requested sigPlot pose is missing, FOVER.activate must NOT mismatch sigPlot onto relu's pose
  plotHits.length = 0;
  FOVER.activate(actS, { row: 0, opt: { plot: 'sigPlot' } }, 0.6, {
    ...actCtx,
    pose: { relu: actCtx.pose.relu },
  });
  assert.equal(plotHits.length, 0);

  // Pull framing poses the requested opt.plot instead of hardcoding relu
  const pullSigLes = compileFilm({
    id: 'pull-sig',
    data: { x: [[0.5]], W: [[0.8]], b: [[0.1]] },
    layer: { x: 'x', W: 'W', b: 'b', z: 'z', h: 'h', act: 'sigmoid' },
    objects: {
      x: { kind: 'tensor', of: 'x', sym: 'x', role: 'in', c: 'c1' },
      W: { kind: 'tensor', of: 'W', sym: 'W', role: 'w', c: 'c4' },
      b: { kind: 'tensor', of: 'b', sym: 'b', role: 'b', c: 'c2' },
      z: { kind: 'tensor', of: 'z', sym: 'z', role: 'z', c: 'ink' },
      h: { kind: 'tensor', of: 'h', sym: 'h', role: 'h', c: 'c3' },
      sigPlot: { kind: 'plot', w: 480, h: 360, xr: [-2, 2], yr: [0, 1], fn: 'sigmoid' },
    },
    beats: [{ name: 'p', shot: ['pull', 0], do: [['activate', 0, { plot: 'sigPlot' }]], say: 'Activate on sigmoid plot.' }],
  });
  assert.ok(pullSigLes.beats[0].poses.sigPlot, 'pull framing must pose requested opt.plot');
  assert.equal(pullSigLes.beats[0].poses.relu, undefined, 'pull framing must not spuriously add relu');

  // 4. Configurable crumbRoot (spec.crumbRoot / arch.root) & default 'net'
  const bioLes = compileFilm({
    id: 'bio-crumb',
    crumbRoot: 'bio',
    data: { a: [[1], [2]] },
    objects: {
      arch: { kind: 'arch', blocks: [{ id: 'dna', label: 'DNA', icon: 'vector', of: 'a', inner: 'a' }] },
      a: { kind: 'tensor', of: 'a', sym: 'a', role: 'counts', c: 'c1', block: 'DNA' },
    },
    beats: [{ name: 'in', shot: ['dive', 'arch.dna'], say: 'Inside DNA block.' }],
  });
  assert.deepEqual([...bioLes.beats[0].crumb], ['bio', 'DNA']);

  const defLes = compileFilm({
    id: 'def-crumb',
    data: { a: [[1], [2]] },
    objects: {
      arch: { kind: 'arch', blocks: [{ id: 'dna', label: 'DNA', icon: 'vector', of: 'a', inner: 'a' }] },
      a: { kind: 'tensor', of: 'a', sym: 'a', role: 'counts', c: 'c1', block: 'DNA' },
    },
    beats: [{ name: 'in', shot: ['dive', 'arch.dna'], say: 'Default crumb root.' }],
  });
  assert.deepEqual([...defLes.beats[0].crumb], ['net', 'DNA']);
});

test('forms/vectors.js, forms/tree.js, patterns/break-it.js edge-case fixes', () => {
  const { Ink, run } = makeEngineEnv();
  run('forms/vectors.js');
  run('forms/tree.js');
  run('patterns/build-up.js');
  run('patterns/break-it.js');

  // 1. vectors/add opposite vectors -> zero-sum [0, 0] produces finite mark coords
  const vecRes = Ink.resolve({
    id: 'vec-opp',
    form: 'vectors',
    variant: 'add',
    pattern: 'build-up',
    data: { vectors: [{ name: 'a', v: [3, 1] }, { name: 'b', v: [-3, -1] }] },
  }, { comp: 'static', target: 'still' });
  assert.equal(vecRes.ok, true);
  const marks = [];
  const stubS = {
    look: Ink.look('plate'), pal: Ink.palette('rose'),
    g(_o, fn) { if (typeof _o === 'function') return _o(); if (fn) return fn(); },
    dim(_f, fn) { if (fn) return fn(); },
    hero(fn) { return fn(); },
    clip(_b, fn) { return fn(); },
    withNums(_c, fn) { return fn(); },
    issue() {}, transition() {},
    line() {}, arrow() {}, circle() {}, dot() {}, ring() {}, wedge() {}, arc() {}, wave() {},
    brace: () => [0, 0], bar() {}, path() {}, poly() {}, rect() {}, part() {}, sticker() {},
    label: () => ({ x: 0, y: 0, w: 10, h: 10 }),
    tag: () => ({ x: 0, y: 0, w: 10, h: 10 }),
    note: () => ({ x: 0, y: 0, w: 10, h: 10 }),
    math() {},
    num: () => ({ x: 0, y: 0, w: 10, h: 10 }),
    val: () => ({ x: 0, y: 0, w: 10, h: 10 }),
    tw: (t, a, b) => Math.max(0, Math.min(1, (t - a) / ((b - a) || 1e-9))),
    mix: (a, b, p) => a + (b - a) * p,
    clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    enter: () => 1, pulse: () => 0, key: (_t, ks) => ks[ks.length - 1][1], rnd: () => 0.5,
  };
  Ink.form('vectors').draw(stubS, { x: 100, y: 100, w: 1200, h: 700 }, { ...vecRes.fig, form: { ...vecRes.fig.form, ordered: false } }, {
    data: vecRes.fig.data,
    params: vecRes.fig.params,
    variant: 'add',
    computed: vecRes.fig.computed,
    reveal: 1,
    mark(i, x, y) { marks.push([i, x, y]); },
  });
  assert.ok(marks.length === 3 && marks.every(([, x, y]) => Number.isFinite(x) && Number.isFinite(y)));

  // 2. tree/dendrogram zero-height merges & cut=0 -> finite Y coordinates
  const treeLines = [];
  const treeS = { ...stubS, line(x1, y1, x2, y2) { treeLines.push([x1, y1, x2, y2]); } };
  const treeRes = Ink.resolve({
    id: 'tree-zero',
    form: 'tree',
    variant: 'dendrogram',
    pattern: 'build-up',
    data: { leaves: ['A', 'B'], merges: [[0, 1, 0]] },
    params: { cut: 0 },
  }, { comp: 'static', target: 'still' });
  assert.equal(treeRes.ok, true);
  Ink.form('tree').draw(treeS, { x: 100, y: 100, w: 1200, h: 700 }, treeRes.fig, {
    data: treeRes.fig.data,
    params: { cut: 0 },
    variant: 'dendrogram',
    computed: treeRes.fig.computed,
    reveal: 1,
  });
  assert.ok(treeLines.length > 0 && treeLines.flat().every(Number.isFinite));

  // 3. patterns/break-it checks variant-level still === 'overlay' in timed mode
  const brRes = Ink.resolve({
    id: 'tree-break',
    form: 'tree',
    variant: 'dendrogram',
    pattern: 'break-it',
    data: { leaves: ['A', 'B', 'C'], merges: [[0, 1, 1], [2, 3, 3]] },
    driver: { param: 'cut', from: 0.5, to: 3.5 },
  }, { comp: 'timed', target: 'video' });
  assert.equal(brRes.ok, true);
  const capturedStops = [];
  const origDraw = Ink.form('tree').draw;
  Ink.form('tree').draw = (_S, _box, _fig, state) => { capturedStops.push(state.stops); };
  try {
    const built = Ink.pattern('break-it').build(brRes.fig);
    built.draw(stubS, built.dur);
    assert.ok(Array.isArray(capturedStops[0]), 'timed break-it should pass stops for variant still=overlay');
  } finally {
    Ink.form('tree').draw = origDraw;
  }
});

test('cli/bundle.mjs: 4 locked font subsetting, declared dependency pruning, tourFrame preservation, slot full-asset safety & lazy page IO', async () => {
  const kit = loadKit();

  // 1. Font subsetting retains all 4 locked look families and drops parked families
  const pcaLoaded = loadSpecInput('pca-axis', kit);
  const pcaResolved = kit.Ink.resolve(pcaLoaded.spec, { comp: 'static', target: 'html' });
  assert.equal(pcaResolved.ok, true);
  const pcaHtml = buildHtmlBundle({ id: 'pca-axis', look: 'plate', pal: 'rose', fig: pcaResolved.fig, kitFiles: kit.kitFiles });
  for (const fam of LOCKED_LOOK_FONTS) {
    assert.ok(pcaHtml.includes(`font-family: '${fam}'`), `missing locked font ${fam}`);
  }
  for (const parked of ['Fraunces', 'Bricolage Grotesque', 'Inter Tight', 'JetBrains Mono']) {
    assert.ok(!pcaHtml.includes(`font-family: '${parked}'`), `parked font ${parked} leaked into bundle`);
  }
  assert.ok(!pcaHtml.includes("Ink.sticker('crow_negative'") && !pcaHtml.includes('Generated by tools/sticker.py'), 'unused stickers inlined');
  assert.ok(!pcaHtml.includes('Ink.tour ='), 'unused tour.js inlined into figure bundle');

  // 2. Tour preserves tour.js + declared detail drawers for autoencoder-tour while pruning unused tiles-core/bio & stickers
  const aeTour = resolveTour(loadSpecInput('autoencoder-tour', kit), { kit, format: 'html' });
  assert.equal(aeTour.ok, true);
  const aeHtml = buildHtmlBundle({ id: 'autoencoder-tour', look: 'poster', pal: 'night', tourPayload: aeTour.tour.payload, kitFiles: kit.kitFiles });
  assert.ok(aeHtml.includes('Ink.tour('), 'tour payload missing');
  assert.ok(aeHtml.includes('Ink.detail.encoder'), 'detail-net missing for autoencoder-tour');
  assert.ok(aeHtml.includes('Ink.detail.image'), 'detail-tissue missing for autoencoder-tour image blocks');
  assert.ok(!aeHtml.includes("Ink.sticker('crow_negative'"), 'unused stickers included for autoencoder-tour');

  // 2b. Pure encoder/decoder blocks figure keeps detail-net and prunes detail-tissue & tour
  const encResolved = kit.Ink.resolve({
    id: 'enc-only',
    form: 'blocks',
    pattern: 'build-up',
    data: { blocks: [{ kind: 'encoder', name: 'Enc' }, { kind: 'decoder', name: 'Dec' }] },
  }, { comp: 'static', target: 'html' });
  assert.equal(encResolved.ok, true);
  const encHtml = buildHtmlBundle({ id: 'enc-only', look: 'plate', pal: 'rose', fig: encResolved.fig, kitFiles: kit.kitFiles });
  assert.ok(encHtml.includes('Ink.detail.encoder'), 'detail-net missing for encoder blocks');
  assert.ok(!encHtml.includes('Ink.detail.image'), 'detail-tissue unnecessarily included for encoder/decoder blocks');

  const runBundleCoreScripts = (html, filename) => {
    const scriptBlocks = [...html.matchAll(/<script>\n([\s\S]*?)\n\s*<\/script>/g)].map((m) => m[1]);
    assert.ok(scriptBlocks.length > 2, 'expected inlined script blocks + boot script');
    const env = { Math, console, setTimeout, clearTimeout, document: { createElementNS: () => ({}), createElement: () => ({}) } };
    env.window = env;
    env.self = env;
    env.globalThis = env;
    for (const block of scriptBlocks.slice(0, -1)) {
      vm.runInNewContext(block, env, { filename });
    }
    return env;
  };

  // 2c. compare-two flow figure scans spec.b.data (retaining tiles-bio when only B uses helix)
  const flowCmpSpec = {
    id: 'flow-cmp-helix',
    form: 'flow',
    pattern: 'compare-two',
    data: {
      steps: [
        { name: 'Prep', tile: { kind: 'doc', lines: 5 }, value: 2 },
        { name: 'Score', value: 4 },
      ],
    },
    b: {
      data: {
        steps: [
          { name: 'Prep', tile: { kind: 'helix' }, value: 3 },
          { name: 'Score', value: 8 },
        ],
      },
    },
  };
  const flowCmpResolved = kit.Ink.resolve(flowCmpSpec, { comp: 'static', target: 'html' });
  assert.equal(flowCmpResolved.ok, true, JSON.stringify(flowCmpResolved));
  const flowFeats = analyzeBundleAssets([{ fig: flowCmpResolved.fig, spec: flowCmpResolved.fig.spec }], kit.kitFiles);
  assert.equal(flowFeats.needsTilesBio, true, 'compare-two flow must scan spec.b.data for bio tiles');
  const flowHtml = buildHtmlBundle({ id: 'flow-cmp-helix', look: 'plate', pal: 'rose', fig: flowCmpResolved.fig, kitFiles: kit.kitFiles });
  assert.ok(flowHtml.includes("Ink.tile('helix'"), 'tiles-bio missing from compare-two flow HTML bundle');
  const bundleEnv = runBundleCoreScripts(flowHtml, 'flow-cmp-helix-bundle.js');
  assert.equal(bundleEnv.Ink.tiles().includes('helix'), true);
  assert.equal(bundleEnv.Ink.resolve(flowCmpSpec, { comp: 'static', target: 'html' }).ok, true);

  // 2d. compare-two blocks figure scans spec.b.data for detail-tissue & bio tiles
  const blocksCmpSpec = {
    id: 'blocks-cmp-b',
    form: 'blocks',
    pattern: 'compare-two',
    data: { blocks: [{ kind: 'op', name: 'A1', text: 'x' }, { kind: 'op', name: 'A2', text: 'y' }] },
    b: { data: { blocks: [{ kind: 'image', name: 'Slide' }, { kind: 'helix', name: 'DNA' }] } },
  };
  const blocksCmpResolved = kit.Ink.resolve(blocksCmpSpec, { comp: 'static', target: 'html' });
  assert.equal(blocksCmpResolved.ok, true, JSON.stringify(blocksCmpResolved));
  const blocksFeats = analyzeBundleAssets([{ fig: blocksCmpResolved.fig, spec: blocksCmpResolved.fig.spec }], kit.kitFiles);
  assert.equal(blocksFeats.needsDetailTissue, true, 'compare-two blocks must scan spec.b.data for detail-tissue');
  assert.equal(blocksFeats.needsTilesBio, true, 'compare-two blocks must scan spec.b.data for bio tiles');
  const blocksHtml = buildHtmlBundle({ id: 'blocks-cmp-b', look: 'plate', pal: 'rose', fig: blocksCmpResolved.fig, kitFiles: kit.kitFiles });
  assert.ok(blocksHtml.includes('Ink.detail.image'), 'detail-tissue missing from compare-two blocks HTML bundle');
  assert.ok(blocksHtml.includes("Ink.tile('helix'"), 'tiles-bio missing from compare-two blocks HTML bundle');
  const bundleEnv2 = runBundleCoreScripts(blocksHtml, 'blocks-cmp-b-bundle.js');
  assert.equal(typeof bundleEnv2.Ink.detail.image, 'function');
  assert.equal(bundleEnv2.Ink.tiles().includes('helix'), true);
  assert.equal(bundleEnv2.Ink.resolve(blocksCmpSpec, { comp: 'static', target: 'html' }).ok, true);

  // 3. Custom slot code retains full assets (stickers, tiles, detail, tour)
  const slotFeats = analyzeBundleAssets([{ fig: pcaResolved.fig, slotSrc: 'Ink.slot("x", {});' }], kit.kitFiles);
  assert.equal(slotFeats.keepFullAssets, true);
  assert.equal(slotFeats.needsStickers, true);
  assert.equal(slotFeats.needsDetailNet, true);
  assert.equal(slotFeats.needsDetailTissue, true);
  assert.equal(slotFeats.needsTour, true);

  // 4. tourFrame preserved in buildPageBundle + lazy IntersectionObserver wired + mountAll() + non-IO fallback
  const pageItems = [
    { id: 'pca-axis', fig: pcaResolved.fig, spec: pcaResolved.fig.spec },
    { id: 'pca-axis-2', fig: { ...pcaResolved.fig, spec: { ...pcaResolved.fig.spec, id: 'pca-axis-2' } }, spec: pcaResolved.fig.spec },
    {
      id: 'ae-stop-0',
      look: 'plate',
      pal: 'rose',
      spec: { id: 'ae-stop-0', question: 'Encoder?' },
      tourFrame: { sceneId: 'ae-stop-0', payload: aeTour.tour.payload, frameDef: aeTour.tour.frames[0], comp: 'static', target: 'page' },
    },
  ];
  const pageHtml = buildPageBundle({
    look: 'plate',
    pal: 'rose',
    tokens: kit.Ink.tokens,
    kitFiles: kit.kitFiles,
    items: pageItems,
  });
  assert.ok(pageHtml.includes('Ink.tourFrameScene('), 'tourFrameScene missing from page bundle');
  assert.ok(pageHtml.includes("rootMargin: '600px 0px'"), 'lazy mount IntersectionObserver missing');
  assert.ok(pageHtml.includes('unmountFig'), 'lazy unmountFig helper missing');
  assert.ok(pageHtml.includes('mountAll'), 'window.__ink.mountAll missing');

  const scriptMatches = [...pageHtml.matchAll(/<script>\n([\s\S]*?)\n\s*<\/script>/g)];
  const bootCode = scriptMatches[scriptMatches.length - 1][1];
  const runPageBoot = (withIO) => {
    const mounted = [];
    const destroyed = [];
    const frames = pageItems.map((_, idx) => ({
      addEventListener() {},
      getBoundingClientRect: () => ({ top: idx === 0 ? 0 : 5000, bottom: idx === 0 ? 500 : 5500 }),
      innerHTML: '',
    }));
    const ctrlsDom = pageItems.map(() => ({ querySelector: () => null, hidden: false }));
    const secEls = pageItems.map((_, idx) => ({ getAttribute: (k) => (k === 'data-idx' ? String(idx) : null) }));
    const winObj = { matchMedia: () => ({ matches: false }) };
    const pendingCounts = pageItems.map((_, idx) => idx + 1);
    const idToIdx = new Map(pageItems.map((it, idx) => [it.id, idx]));
    const ctxObj = {
      window: winObj,
      document: {
        getElementById(id) {
          if (id.startsWith('fig-frame-')) return frames[Number(id.slice('fig-frame-'.length))];
          if (id.startsWith('fig-ctrl-')) return ctrlsDom[Number(id.slice('fig-ctrl-'.length))];
          return null;
        },
        querySelectorAll(sel) { return sel === '.ink-figure' ? secEls : []; },
      },
      Ink: {
        scene: (id) => ({ id, dur: 4 }),
        mount(_el, o) {
          mounted.push(o.scene);
          const idx = idToIdx.get(o.scene) ?? 0;
          const ctrlObj = {
            ready: Promise.resolve(true),
            frameReady: Promise.resolve(true),
            get pendingAssets() { return pendingCounts[idx]; },
            seek() {},
            probe() { return null; },
            destroy() { destroyed.push(o.scene); },
          };
          return ctrlObj;
        },
      },
      Promise,
      Number,
      String,
      Math,
      PromiseRejectionEvent: undefined,
      requestAnimationFrame: (fn) => { fn(0); return 1; },
      cancelAnimationFrame() {},
    };
    if (withIO) {
      ctxObj.IntersectionObserver = class FakeIO {
        observe() {}
      };
    }
    winObj.innerHeight = 1080;
    vm.runInNewContext(bootCode, ctxObj, { filename: 'page-boot.js' });
    return { ctxObj, winObj, mounted, destroyed, pendingCounts };
  };

  // Case A: IntersectionObserver undefined -> mounts ALL 3 figures even when off-screen, refuses unmount, aggregates pendingAssets
  const noIo = runPageBoot(false);
  await new Promise((r) => setTimeout(r, 15));
  await noIo.winObj.__ink.ready;
  assert.deepEqual([...noIo.mounted], ['pca-axis', 'pca-axis-2', 'ae-stop-0']);
  assert.equal(noIo.winObj.__ink.pendingAssets, 6);
  noIo.pendingCounts[0] = 0;
  noIo.pendingCounts[1] = 0;
  noIo.pendingCounts[2] = 0;
  assert.equal(noIo.winObj.__ink.pendingAssets, 0);
  noIo.winObj.__inkPage.unmountFig(noIo.winObj.__inkPage.items[2]);
  assert.equal(noIo.destroyed.length, 0);

  // Case B: IntersectionObserver defined -> mounts only near-fold first, mountAll() mounts & pins all and exposes combined pendingAssets
  const withIo = runPageBoot(true);
  await new Promise((r) => setTimeout(r, 15));
  await withIo.winObj.__ink.ready;
  assert.deepEqual([...withIo.mounted], ['pca-axis']);
  assert.equal(withIo.winObj.__ink.pendingAssets, 1);
  await withIo.winObj.__ink.mountAll();
  assert.deepEqual([...withIo.mounted], ['pca-axis', 'pca-axis-2', 'ae-stop-0']);
  assert.equal(withIo.winObj.__ink.pendingAssets, 6);
  withIo.winObj.__inkPage.unmountFig(withIo.winObj.__inkPage.items[2]);
  assert.equal(withIo.destroyed.length, 0);
});

test('cli/lesson.mjs: v8 cosine & blank starters pass lintLesson with 0 errors/warns, compile cleanly, pickBeatStillTime & tour.js pruning', () => {
  const { Ink } = makeEngineEnv();
  const { qNow } = Ink.lessonInternals;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-lesson-opt-'));
  try {
    for (const toy of ['cosine', 'blank']) {
      const outPath = path.join(tmpDir, `${toy}.js`);
      const res = cp.spawnSync(BIN, ['lesson', 'init', toy, '--toy', toy, '--out', outPath], { cwd: ROOT, encoding: 'utf8' });
      assert.equal(res.status, 0, res.stdout + res.stderr);
      const loaded = loadLessonInput(outPath);
      assert.equal(loaded.ok, true);
      const lint = lintLesson(loaded.spec);
      assert.equal(lint.ok, true, JSON.stringify(lint.fails));
      assert.equal(lint.warns.length, 0, `expected 0 lint warnings for ${toy}, got: ${JSON.stringify(lint.warns)}`);
      assert.ok(loaded.spec.beats.every((b) => b.shot), `${toy} beats must use v8 shot:`);
      const compiled = Ink.lesson(loaded.spec);
      if (toy === 'cosine') {
        assert.ok(loaded.spec.ops.some((op) => op.fn === 'div' && op.out === 'uHat'), 'cosine starter must normalize vector via div op');
        assert.ok(loaded.spec.ops.some((op) => op.fn === 'dot' && op.out === 'cos'), 'cosine starter must compute normalized dot product');
        const V0 = compiled.values(compiled.data);
        const normUHat = Math.hypot(V0.uHat[0][0], V0.uHat[1][0]);
        assert.ok(Math.abs(normUHat - 1) < 1e-9, `expected unit norm uHat, got ${normUHat}`);
        const baseCos = V0.cos[0][0];
        assert.ok(Math.abs(baseCos - 0.96) < 1e-9, `expected cos=0.96, got ${baseCos}`);
        const Vhalf = compiled.values({ ...compiled.data, s: [[0.5]] });
        const Vtriple = compiled.values({ ...compiled.data, s: [[3.0]] });
        assert.ok(Math.abs(Vhalf.cos[0][0] - baseCos) < 1e-9 && Math.abs(Vtriple.cos[0][0] - baseCos) < 1e-9, 'cosine must stay invariant under length scaling');
        assert.ok(Vhalf.raw[0][0] < V0.raw[0][0] && V0.raw[0][0] < Vtriple.raw[0][0], 'raw dot product must scale with s');

        // Closing question beat from real compiled film samples inside fully opaque hold (a=1, dim=1)
        const qBeat = compiled.beats[compiled.beats.length - 1];
        const stillT = pickBeatStillTime(qBeat);
        assert.ok(stillT >= qBeat.qAt + 0.9 && stillT <= qBeat.t1 - 0.6, `expected ${stillT} inside opaque hold [${qBeat.qAt + 0.9}, ${qBeat.t1 - 0.6}]`);
        const qState = qNow({ beat: qBeat, t: stillT });
        assert.equal(qState.a, 1);
        assert.equal(qState.dim, 1);
      }
    }

    // pickBeatStillTime keeps closing-q beats in opaque hold [qAt+0.9, t1-0.6], falls back to qAt+0.2 when too short, and keeps end-of-beat on think/pauses
    const qSample = pickBeatStillTime({ t0: 0, t1: 10, q: 'Why?', qAt: 6.0, pauses: [] });
    assert.ok(qSample >= 6.9 && qSample <= 9.4, `expected closing-q sample inside [6.9, 9.4], got ${qSample}`);
    assert.equal(pickBeatStillTime({ t0: 0, t1: 4, q: 'Why?', qAt: 2.8, pauses: [] }), 3.0);
    assert.equal(pickBeatStillTime({ t0: 0, t1: 10, q: 'Why?', pauses: [] }), 9.35);
    assert.ok(pickBeatStillTime({ t0: 0, t1: 10, pauses: [4] }) > 9.9);
    assert.ok(pickBeatStillTime({ t0: 0, t1: 10, q: 'Why?', qAt: 6.0, hasThink: true, pauses: [] }) > 9.9);

    // buildLessonHtml omits parked fonts, omits tour.js on v8 film play bundle, and exposes qAt & hasThink
    const loadedFilm = loadLessonInput('lessons/softmax.js');
    const playHtml = buildLessonHtml({ spec: loadedFilm.spec, jsSrc: loadedFilm.jsSrc, look: 'plate', pal: 'rose', mode: 'play' });
    assert.ok(playHtml.includes('qAt: b.qAt') && playHtml.includes('hasThink:'), 'qAt/hasThink not exposed on window.__lesson.beats');
    assert.ok(!playHtml.includes('Ink.tour ='), 'v8 film play bundle should omit engine/tour.js');
    assert.ok(!playHtml.includes("font-family: 'Fraunces'"), 'parked font leaked into lesson bundle');
    assert.ok(playHtml.includes("font-family: 'Space Mono'"), 'locked font missing from lesson bundle');

    // Legacy v2 board keeps engine/tour.js even when mode === 'play'
    const loadedBoard = loadLessonInput('examples/lessons/cosine.js');
    const boardHtml = buildLessonHtml({ spec: loadedBoard.spec, jsSrc: loadedBoard.jsSrc, look: 'plate', pal: 'rose', mode: 'play' });
    assert.ok(boardHtml.includes('Ink.tourCamera'), 'legacy board bundle must retain engine/tour.js');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('cli/build.mjs: appendRuns uses single OS-kernel node:sqlite lock, appends incrementally, trims atomically, recovers on SIGKILL, and never writes unlocked on timeout', async () => {
  assert.equal(read('cli/build.mjs').includes('python3'), false, 'cli/build.mjs must not depend on python3');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-runs-test-'));
  try {
    const runsPath = path.join(tmpDir, 'runs.jsonl');
    const batch1 = Array.from({ length: 400 }, (_, i) => ({ id: `a${i}`, ok: true }));
    appendRuns(runsPath, batch1);
    const stat1 = fs.statSync(runsPath);
    const batch2 = Array.from({ length: 50 }, (_, i) => ({ id: `b${i}`, ok: true }));
    appendRuns(runsPath, batch2);
    const stat2 = fs.statSync(runsPath);
    assert.equal(stat2.ino, stat1.ino, 'below MAX_RUNS_LINES appendRuns should append in place');

    const batch3 = Array.from({ length: 150 }, (_, i) => ({ id: `c${i}`, ok: true }));
    const oldFd = fs.openSync(runsPath, 'r');
    let preTrimRaw = '';
    try {
      appendRuns(runsPath, batch3);
      preTrimRaw = fs.readFileSync(oldFd, 'utf8');
    } finally {
      fs.closeSync(oldFd);
    }
    const trimStat = fs.statSync(runsPath);
    assert.notEqual(trimStat.ino, stat2.ino, 'trim must atomically replace runs.jsonl with a new inode');
    const preTrimLines = preTrimRaw.trim().split('\n');
    assert.equal(preTrimLines.length, 600, 'original inode must hold appended 450+150 untrimmed lines after atomic rename');
    assert.equal(JSON.parse(preTrimLines[0]).id, 'a0');
    assert.equal(JSON.parse(preTrimLines[599]).id, 'c149');
    const lines = fs.readFileSync(runsPath, 'utf8').trim().split('\n');
    assert.equal(lines.length, MAX_RUNS_LINES);
    assert.equal(JSON.parse(lines[0]).id, 'a100');
    assert.equal(JSON.parse(lines[lines.length - 1]).id, 'c149');
    assert.equal(fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp') || f.endsWith('-journal') || f.endsWith('-wal')).length, 0);

    // Concurrent multi-process appends preserve all 80 JSONL lines with zero lost writes or leftover tmp/journal files
    const concPath = path.join(tmpDir, 'concurrent-runs.jsonl');
    const buildUrl = pathToFileURL(path.join(ROOT, 'cli', 'build.mjs')).href;
    const makeWorkerCode = (count) => `
      import { appendRuns } from ${JSON.stringify(buildUrl)};
      const [runsPath, workerId, cap] = process.argv.slice(1);
      for (let i = 0; i < ${count}; i++) {
        appendRuns(runsPath, [{ w: Number(workerId), i }], Number(cap));
      }
    `;
    const runWorkers = (targetPath, cap, count = 20) => Promise.all([0, 1, 2, 3].map((wid) => new Promise((res, rej) => {
      const child = cp.spawn(process.execPath, ['--input-type=module', '-e', makeWorkerCode(count), targetPath, String(wid), String(cap)], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stderr = '';
      child.stderr.on('data', (d) => { stderr += d.toString(); });
      child.on('error', rej);
      child.on('exit', (code) => {
        if (code === 0) res();
        else rej(new Error(`worker ${wid} exited ${code}: ${stderr}`));
      });
    })));
    await runWorkers(concPath, MAX_RUNS_LINES, 20);
    const concLines = fs.readFileSync(concPath, 'utf8').trim().split('\n');
    assert.equal(concLines.length, 80);
    for (const ln of concLines) JSON.parse(ln);
    assert.equal(fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp') || f.endsWith('-journal') || f.endsWith('-wal')).length, 0);

    // Concurrent multi-process appends WITH frequent trimming (cap=30 across 80 writes) stay intact
    const concTrimPath = path.join(tmpDir, 'concurrent-trim.jsonl');
    await runWorkers(concTrimPath, 30, 20);
    const trimLines = fs.readFileSync(concTrimPath, 'utf8').trim().split('\n');
    assert.equal(trimLines.length, 30);
    for (const ln of trimLines) JSON.parse(ln);
    assert.equal(fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp') || f.endsWith('-journal') || f.endsWith('-wal')).length, 0);

    // External kernel lock held past timeout throws WITHOUT performing an unlocked append, then recovers cleanly after SIGKILL
    const lockedRunsPath = path.join(tmpDir, 'locked-runs.jsonl');
    const sqliteLockFile = `${lockedRunsPath}.lock.sqlite`;
    const holderScript = `
      import { DatabaseSync } from 'node:sqlite';
      const db = new DatabaseSync(process.argv[1]);
      db.exec('BEGIN EXCLUSIVE');
      process.stdout.write('LOCKED\\n');
      setInterval(() => {}, 10000);
    `;
    const holder = cp.spawn(process.execPath, ['--input-type=module', '-e', holderScript, sqliteLockFile], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let hOut = '';
    let hErr = '';
    holder.stderr.on('data', (d) => { hErr += d.toString(); });
    await new Promise((res, rej) => {
      holder.stdout.on('data', (d) => {
        hOut += d.toString();
        if (hOut.includes('LOCKED\n')) res();
      });
      holder.once('error', rej);
      holder.once('exit', (code) => {
        if (!hOut.includes('LOCKED\n')) rej(new Error(`sqlite lock holder exited (${code}): ${hErr}`));
      });
    });

    try {
      assert.throws(
        () => appendRuns(lockedRunsPath, [{ id: 'must-not-write' }], 500, { timeoutMs: 120 }),
        /Timed out waiting for runs\.jsonl lock/,
      );
      assert.equal(fs.existsSync(lockedRunsPath), false, 'appendRuns must NOT write unlocked after timeout');
    } finally {
      if (holder.exitCode === null && holder.signalCode === null) {
        const exited = new Promise((res) => holder.once('exit', res));
        holder.kill('SIGKILL');
        await exited;
      }
    }

    // Kernel automatically releases exclusive lock on SIGKILL; 4 concurrent workers recover all 40 writes cleanly
    await runWorkers(lockedRunsPath, MAX_RUNS_LINES, 10);
    const recoveredLines = fs.readFileSync(lockedRunsPath, 'utf8').trim().split('\n');
    assert.equal(recoveredLines.length, 40, 'all 40 concurrent writes after SIGKILL must succeed');
    for (const ln of recoveredLines) JSON.parse(ln);
    assert.equal(fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp') || f.endsWith('-journal') || f.endsWith('-wal')).length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
