#!/usr/bin/env node
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
process.env.TMPDIR = process.env.TMPDIR || '/tmp';
process.env.INKPRESS_STATE_DIR = process.env.INKPRESS_STATE_DIR || '/tmp/ink-state-bench';
process.env.INKPRESS_LIBRARY = process.env.INKPRESS_LIBRARY || '/tmp/ink-lib-bench';

const { loadKit, loadProfile, loadSpecInput, applyDefaults, writeFigScript } = await import(pathToFileURL(path.join(ROOT, 'cli', 'kit.mjs')).href);
const { buildHtmlBundle } = await import(pathToFileURL(path.join(ROOT, 'cli', 'bundle.mjs')).href);
const { buildLessonHtml } = await import(pathToFileURL(path.join(ROOT, 'cli', 'lesson.mjs')).href);
const { loadLessonInput } = await import(pathToFileURL(path.join(ROOT, 'cli', 'lesson-lint.mjs')).href);
const { withBrowser } = await import(pathToFileURL(path.join(ROOT, 'tools', 'chrome.mjs')).href);
const { buildFastFigureHtml, buildFastLessonHtml, diffPngBuffers } = await import(pathToFileURL(path.join(ROOT, 'gemini-v1', 'tools-prototype', 'fast-bundle-proto.mjs')).href);
const { renderFramesFast } = await import(pathToFileURL(path.join(ROOT, 'gemini-v1', 'tools-prototype', 'fast-render-proto.mjs')).href);

function sampleChromeRssKb() {
  if (process.platform !== 'linux') return 0;
  try {
    let sum = 0;
    for (const p of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(p)) continue;
      try {
        const st = fs.readFileSync(`/proc/${p}/status`, 'utf8');
        const nm = st.match(/^Name:\s+(\S+)/m);
        if (!nm || !/chrome|chromium/i.test(nm[1])) continue;
        const rm = st.match(/^VmRSS:\s+(\d+)\s+kB/m);
        if (rm) sum += Number(rm[1]) || 0;
      } catch {}
    }
    return sum;
  } catch { return 0; }
}

async function benchFastBundlerAndParity() {
  const tmpDir = fs.mkdtempSync(path.join(process.env.TMPDIR, 'ink-fast-bundle-'));
  const kit = loadKit({ libraryDir: process.env.INKPRESS_LIBRARY });
  const profile = loadProfile();
  const out = {};
  try {
    for (const id of ['pca-axis', 'autoencoder']) {
      const loaded = loadSpecInput(id, kit);
      const spec = applyDefaults(loaded.spec, { profile, kit });
      const fig = kit.Ink.resolve(spec, { comp: 'static', target: 'html' }).fig;
      const baseHtml = buildHtmlBundle({ id: fig.id, look: fig.ctx.look, pal: fig.ctx.pal, fig, slotSrc: loaded.slotSrc, kitFiles: kit.kitFiles });
      const opt = buildFastFigureHtml({ id: fig.id, look: fig.ctx.look, pal: fig.ctx.pal, fig, slotSrc: loaded.slotSrc, kitFiles: kit.kitFiles });
      const basePath = path.join(tmpDir, `${id}-base.html`);
      const optPath = path.join(tmpDir, `${id}-opt.html`);
      fs.writeFileSync(basePath, baseHtml, 'utf8');
      fs.writeFileSync(optPath, opt.html, 'utf8');

      let basePng, optPng;
      await withBrowser(async (browser) => {
        const u1 = pathToFileURL(basePath); u1.search = 't=0&ui=0';
        const p1 = await browser.page(u1.toString()); await p1.seek(0); basePng = await p1.png(); await p1.close();
        const u2 = pathToFileURL(optPath); u2.search = 't=0&ui=0';
        const p2 = await browser.page(u2.toString()); await p2.seek(0); optPng = await p2.png(); await p2.close();
      });
      const baseBytes = Buffer.byteLength(baseHtml, 'utf8');
      const optBytes = Buffer.byteLength(opt.html, 'utf8');
      out[id] = {
        baselineBytes: baseBytes, optimizedBytes: optBytes,
        baselineMb: Number((baseBytes / 1048576).toFixed(3)), optimizedMb: Number((optBytes / 1048576).toFixed(3)),
        reductionPct: Number(((1 - optBytes / baseBytes) * 100).toFixed(2)),
        features: opt.features, pixelParity: diffPngBuffers(basePng, optPng),
      };
    }

    const loadedLes = loadLessonInput('lessons/softmax.js');
    const baseLesHtml = buildLessonHtml({ spec: loadedLes.spec, jsSrc: loadedLes.jsSrc, look: 'plate', pal: 'rose', mode: 'play' });
    const optLes = buildFastLessonHtml({ spec: loadedLes.spec, jsSrc: loadedLes.jsSrc, look: 'plate', pal: 'rose', mode: 'play' });
    const baseLesPath = path.join(tmpDir, 'softmax-base.html');
    const optLesPath = path.join(tmpDir, 'softmax-opt.html');
    fs.writeFileSync(baseLesPath, baseLesHtml, 'utf8');
    fs.writeFileSync(optLesPath, optLes.html, 'utf8');

    const baseParityPngs = [];
    const optParityPngs = [];
    await withBrowser(async (browser) => {
      const u1 = pathToFileURL(baseLesPath); u1.search = 'lesson=softmax&look=plate&pal=rose&mode=play&t=0&ui=0';
      const u2 = pathToFileURL(optLesPath); u2.search = 'lesson=softmax&look=plate&pal=rose&mode=play&t=0&ui=0';
      const p1 = await browser.page(u1.toString());
      for (const tt of [0.5, 4.0, 12.0]) {
        await p1.eval(`(function () { window.__lesson.show(${tt}); return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); })()`);
        baseParityPngs.push(await p1.png());
      }
      await p1.close();
      const p2 = await browser.page(u2.toString());
      for (const tt of [0.5, 4.0, 12.0]) {
        await p2.eval(`(function () { window.__lesson.show(${tt}); return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); })()`);
        optParityPngs.push(await p2.png());
      }
      await p2.close();
    });
    const lessonParity = [0.5, 4.0, 12.0].map((tt, idx) => ({ t: tt, ...diffPngBuffers(baseParityPngs[idx], optParityPngs[idx]) }));
    const baseLesBytes = Buffer.byteLength(baseLesHtml, 'utf8');
    const optLesBytes = Buffer.byteLength(optLes.html, 'utf8');
    out['lessons/softmax.js'] = {
      baselineBytes: baseLesBytes, optimizedBytes: optLesBytes,
      baselineMb: Number((baseLesBytes / 1048576).toFixed(3)), optimizedMb: Number((optLesBytes / 1048576).toFixed(3)),
      reductionPct: Number(((1 - optLesBytes / baseLesBytes) * 100).toFixed(2)),
      isFilm: optLes.isFilm, needsKatex: optLes.needsKatex, pixelParity: lessonParity,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return out;
}

async function benchFastRenderer() {
  const tmpDir = fs.mkdtempSync(path.join(process.env.TMPDIR, 'ink-fast-render-'));
  const kit = loadKit({ libraryDir: process.env.INKPRESS_LIBRARY });
  const profile = loadProfile();
  const sampleIndices = [0, 37, 75, 112, 149];

  try {
    const directLessonUrl = pathToFileURL(path.join(ROOT, 'lesson.html'));
    directLessonUrl.search = new URLSearchParams({ lesson: 'softmax', look: 'plate', pal: 'rose', mode: 'play', t: '0', ui: '0' }).toString();
    const loadedLes = loadLessonInput('lessons/softmax.js');
    const baseBundlePath = path.join(tmpDir, 'softmax-seq.html');
    fs.writeFileSync(baseBundlePath, buildLessonHtml({ spec: loadedLes.spec, jsSrc: loadedLes.jsSrc, look: 'plate', pal: 'rose', mode: 'play' }), 'utf8');
    const baseLesUrl = pathToFileURL(baseBundlePath); baseLesUrl.search = directLessonUrl.search;

    const seqSoftmax = await (async () => {
      const t0 = performance.now();
      let peakRssKb = 0, captureLoopMs = 0;
      const sampled = new Map();
      await withBrowser(async (browser) => {
        const poll = setInterval(() => { const r = sampleChromeRssKb(); if (r > peakRssKb) peakRssKb = r; }, 200);
        const page = await browser.page(baseLesUrl.toString());
        try {
          const tCap0 = performance.now();
          for (let f = 0; f < 150; f++) {
            await page.eval(`(function () { window.__lesson.show(${f / 30}); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); })()`);
            const png = await page.png();
            if (sampleIndices.includes(f)) sampled.set(f, png);
          }
          captureLoopMs = performance.now() - tCap0;
        } finally { clearInterval(poll); await page.close(); }
      });
      return { totalMs: Number((performance.now() - t0).toFixed(1)), captureLoopMs: Number(captureLoopMs.toFixed(1)), msPerFrame: Number((captureLoopMs / 150).toFixed(2)), peakChromeRssMb: Number((peakRssKb / 1024).toFixed(2)), sampled };
    })();

    const fastSoftmax = await renderFramesFast({ urlStr: directLessonUrl.toString(), isLesson: true, totalFrames: 150, fps: 30, numTabs: 4, dedup: true });
    const softmaxParity = sampleIndices.map((idx) => ({ frame: idx, ...diffPngBuffers(seqSoftmax.sampled.get(idx), fastSoftmax.frames[idx]) }));

    const loadedPca = loadSpecInput('pca-axis', kit);
    const pcaRes = kit.Ink.resolve(applyDefaults(loadedPca.spec, { profile, kit }), { comp: 'timed', target: 'video' });
    const runDir = path.join(tmpDir, 'pca-run');
    writeFigScript(pcaRes.fig, { sourceLabel: 'bench', dir: runDir });
    const figUrl = pathToFileURL(path.join(ROOT, 'fig.html'));
    figUrl.search = new URLSearchParams({ scene: pcaRes.fig.id, dir: pathToFileURL(runDir + path.sep).href, look: pcaRes.fig.ctx.look, pal: pcaRes.fig.ctx.pal, comp: 'timed', target: 'video', ui: '0', t: '0' }).toString();

    const seqPca = await (async () => {
      const t0 = performance.now();
      let peakRssKb = 0, captureLoopMs = 0;
      const sampled = new Map();
      await withBrowser(async (browser) => {
        const poll = setInterval(() => { const r = sampleChromeRssKb(); if (r > peakRssKb) peakRssKb = r; }, 200);
        const page = await browser.page(figUrl.toString());
        try {
          const tCap0 = performance.now();
          for (let f = 0; f < 150; f++) {
            await page.seek(f / 30);
            const png = await page.png();
            if (sampleIndices.includes(f)) sampled.set(f, png);
          }
          captureLoopMs = performance.now() - tCap0;
        } finally { clearInterval(poll); await page.close(); }
      });
      return { totalMs: Number((performance.now() - t0).toFixed(1)), captureLoopMs: Number(captureLoopMs.toFixed(1)), msPerFrame: Number((captureLoopMs / 150).toFixed(2)), peakChromeRssMb: Number((peakRssKb / 1024).toFixed(2)), sampled };
    })();

    const fastPca = await renderFramesFast({ urlStr: figUrl.toString(), isLesson: false, totalFrames: 150, fps: 30, numTabs: 4, dedup: true });
    const pcaParity = sampleIndices.map((idx) => ({ frame: idx, ...diffPngBuffers(seqPca.sampled.get(idx), fastPca.frames[idx]) }));

    return {
      softmax150: {
        baseline: { totalMs: seqSoftmax.totalMs, captureLoopMs: seqSoftmax.captureLoopMs, msPerFrame: seqSoftmax.msPerFrame, peakChromeRssMb: seqSoftmax.peakChromeRssMb },
        fast4Tabs: { totalMs: fastSoftmax.totalMs, captureLoopMs: fastSoftmax.captureLoopMs, msPerFrame: fastSoftmax.msPerFrame, peakChromeRssMb: fastSoftmax.peakChromeRssMb, capturedCount: fastSoftmax.capturedCount, dedupedCount: fastSoftmax.dedupedCount },
        totalSpeedupX: Number((seqSoftmax.totalMs / fastSoftmax.totalMs).toFixed(2)),
        captureSpeedupX: Number((seqSoftmax.captureLoopMs / fastSoftmax.captureLoopMs).toFixed(2)),
        pixelParity: softmaxParity,
      },
      pcaAxis150: {
        baseline: { totalMs: seqPca.totalMs, captureLoopMs: seqPca.captureLoopMs, msPerFrame: seqPca.msPerFrame, peakChromeRssMb: seqPca.peakChromeRssMb },
        fast4Tabs: { totalMs: fastPca.totalMs, captureLoopMs: fastPca.captureLoopMs, msPerFrame: fastPca.msPerFrame, peakChromeRssMb: fastPca.peakChromeRssMb, capturedCount: fastPca.capturedCount, dedupedCount: fastPca.dedupedCount },
        totalSpeedupX: Number((seqPca.totalMs / fastPca.totalMs).toFixed(2)),
        captureSpeedupX: Number((seqPca.captureLoopMs / fastPca.captureLoopMs).toFixed(2)),
        pixelParity: pcaParity,
      },
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function benchFastCliStartup() {
  const sub = cp.spawnSync(process.execPath, ['--input-type=module', '-e', `
    import crypto from 'node:crypto';
    import fs from 'node:fs';
    import path from 'node:path';
    import { performance } from 'node:perf_hooks';
    import { loadKit, computeKitHash } from ${JSON.stringify(pathToFileURL(path.join(ROOT, 'cli', 'kit.mjs')).href)};
    const ROOT = ${JSON.stringify(ROOT)};

    const tBaseHash0 = performance.now();
    computeKitHash();
    const baseHashMs = performance.now() - tBaseHash0;

    function computeKitHashFast({ statOnly = false } = {}) {
      const DIRS = ['cli', 'tools', 'engine', 'forms', 'patterns', 'stickers'];
      const FILES = ['fig.html', 'kit.index.js', 'kit.pairs.json', 'VERSION'];
      const rels = [...FILES];
      const walk = (rel) => {
        if (rel === 'engine/vendor') return;
        let names;
        try { names = fs.readdirSync(path.join(ROOT, rel)); } catch { return; }
        for (const n of names.sort()) {
          if (n === '.DS_Store') continue;
          const r = rel + '/' + n;
          if (r === 'engine/vendor') continue;
          if (fs.statSync(path.join(ROOT, r)).isDirectory()) walk(r);
          else rels.push(r);
        }
      };
      for (const d of DIRS) walk(d);
      const h = crypto.createHash('sha256');
      let scannedBytes = 0;
      for (const rel of rels) {
        const abs = path.join(ROOT, rel);
        if (!fs.existsSync(abs)) continue;
        if (statOnly) {
          const st = fs.statSync(abs);
          h.update(rel + ':' + st.size + ':' + Math.trunc(st.mtimeMs) + '\\n');
        } else {
          const buf = fs.readFileSync(abs);
          scannedBytes += buf.length;
          h.update(rel + '\\n');
          h.update(buf);
        }
      }
      return { hash: h.digest('hex').slice(0, 12), files: rels.length, scannedBytes };
    }

    const tFC0 = performance.now(); const fastContent = computeKitHashFast({ statOnly: false }); const fastNoVendorMs = performance.now() - tFC0;
    const tFS0 = performance.now(); computeKitHashFast({ statOnly: true }); const fastStatMtimeMs = performance.now() - tFS0;

    const m0 = process.memoryUsage();
    const tTok0 = performance.now();
    const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'tokens.json'), 'utf8'));
    const tokMs = performance.now() - tTok0;
    const m1 = process.memoryUsage();
    const tKit0 = performance.now();
    const kit = loadKit({ libraryDir: process.env.INKPRESS_LIBRARY });
    const kitMs = performance.now() - tKit0;
    const m2 = process.memoryUsage();

    console.log(JSON.stringify({
      computeKitHash: { baselineMs: Number(baseHashMs.toFixed(2)), fastNoVendorMs: Number(fastNoVendorMs.toFixed(2)), fastNoVendorFiles: fastContent.files, fastNoVendorBytes: fastContent.scannedBytes, fastStatMtimeMs: Number(fastStatMtimeMs.toFixed(2)) },
      tokensVsLoadKit: { directTokensJsonMs: Number(tokMs.toFixed(3)), directTokensHeapDeltaKb: Number(((m1.heapUsed - m0.heapUsed) / 1024).toFixed(1)), fullLoadKitMs: Number(kitMs.toFixed(2)), fullLoadKitHeapDeltaKb: Number(((m2.heapUsed - m1.heapUsed) / 1024).toFixed(1)), speedupX: Number((kitMs / Math.max(0.001, tokMs)).toFixed(1)), palettesMatch: JSON.stringify(Object.keys(tokens.palettes)) === JSON.stringify(Object.keys(kit.Ink.tokens.palettes)) }
    }));
  `], { cwd: ROOT, env: process.env, encoding: 'utf8' });
  if (sub.status !== 0) throw new Error(sub.stderr || 'fast cli startup probe failed');
  return JSON.parse(sub.stdout.trim());
}

process.stderr.write('[bench_opt] 1/3 bundlerAndParity...\n');
const bundlerAndParity = await benchFastBundlerAndParity();
process.stderr.write('[bench_opt] 2/3 renderer150Frames...\n');
const renderer150Frames = await benchFastRenderer();
process.stderr.write('[bench_opt] 3/3 cliStartupFast...\n');
const cliStartupFast = benchFastCliStartup();
console.log(JSON.stringify({
  timestamp: new Date().toISOString(),
  bundlerAndParity,
  renderer150Frames,
  cliStartupFast,
}, null, 2));
