#!/usr/bin/env node
/**
 * Empirical Baseline Profiler for Inkpress.
 * Read-only on the repo; all state/temp outputs go to /tmp.
 */
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const BENCH_ENV = {
  ...process.env,
  TMPDIR: process.env.TMPDIR || '/tmp',
  INKPRESS_STATE_DIR: process.env.INKPRESS_STATE_DIR || '/tmp/ink-state-bench',
  INKPRESS_LIBRARY: process.env.INKPRESS_LIBRARY || '/tmp/ink-lib-bench',
};
process.env.TMPDIR = BENCH_ENV.TMPDIR;
process.env.INKPRESS_STATE_DIR = BENCH_ENV.INKPRESS_STATE_DIR;
process.env.INKPRESS_LIBRARY = BENCH_ENV.INKPRESS_LIBRARY;

const {
  loadKit,
  loadProfile,
  loadSpecInput,
  applyDefaults,
} = await import(pathToFileURL(path.join(ROOT, 'cli', 'kit.mjs')).href);
const { buildHtmlBundle } = await import(pathToFileURL(path.join(ROOT, 'cli', 'bundle.mjs')).href);
const { resolveTour } = await import(pathToFileURL(path.join(ROOT, 'cli', 'tour.mjs')).href);
const { buildLessonHtml } = await import(pathToFileURL(path.join(ROOT, 'cli', 'lesson.mjs')).href);
const { loadLessonInput } = await import(pathToFileURL(path.join(ROOT, 'cli', 'lesson-lint.mjs')).href);
const { withBrowser } = await import(pathToFileURL(path.join(ROOT, 'tools', 'chrome.mjs')).href);

const mb = (bytes) => (bytes / (1024 * 1024)).toFixed(3);

function measureSpawn(cmd, args, env = BENCH_ENV) {
  const t0 = performance.now();
  const res = cp.spawnSync(cmd, args, { cwd: ROOT, env, encoding: 'utf8' });
  return { status: res.status, ms: performance.now() - t0, stdout: res.stdout || '', stderr: res.stderr || '' };
}

function sampleProcTreeRssKb(rootPid) {
  if (process.platform !== 'linux') return 0;
  let entries;
  try { entries = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)); } catch { return 0; }
  const childrenByPpid = new Map();
  const rssByPid = new Map();
  for (const pidStr of entries) {
    try {
      const status = fs.readFileSync(`/proc/${pidStr}/status`, 'utf8');
      const ppidM = status.match(/^PPid:\s+(\d+)/m);
      const rssM = status.match(/^VmRSS:\s+(\d+)\s+kB/m);
      const pid = Number(pidStr);
      const ppid = ppidM ? Number(ppidM[1]) : 0;
      const rss = rssM ? Number(rssM[1]) : 0;
      if (!childrenByPpid.has(ppid)) childrenByPpid.set(ppid, []);
      childrenByPpid.get(ppid).push(pid);
      rssByPid.set(pid, rss);
    } catch {}
  }
  const queue = [rootPid];
  const seen = new Set();
  let totalKb = 0;
  while (queue.length > 0) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    totalKb += rssByPid.get(p) || 0;
    for (const k of (childrenByPpid.get(p) || [])) queue.push(k);
  }
  return totalKb;
}

function sampleAllChromeRssKb() {
  if (process.platform !== 'linux') return 0;
  let entries;
  try { entries = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)); } catch { return 0; }
  let sum = 0;
  for (const pidStr of entries) {
    try {
      const status = fs.readFileSync(`/proc/${pidStr}/status`, 'utf8');
      const nameM = status.match(/^Name:\s+(\S+)/m);
      if (!nameM || !/chrome|chromium/i.test(nameM[1])) continue;
      const rssM = status.match(/^VmRSS:\s+(\d+)\s+kB/m);
      if (rssM) sum += Number(rssM[1]) || 0;
    } catch {}
  }
  return sum;
}

function killProcTree(rootPid) {
  if (!rootPid || process.platform !== 'linux') return;
  try {
    const entries = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n));
    const kids = new Map();
    for (const p of entries) {
      try {
        const s = fs.readFileSync(`/proc/${p}/status`, 'utf8');
        const m = s.match(/^PPid:\s+(\d+)/m);
        if (m) {
          const pp = Number(m[1]);
          if (!kids.has(pp)) kids.set(pp, []);
          kids.get(pp).push(Number(p));
        }
      } catch {}
    }
    const stack = [rootPid], seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const c of (kids.get(cur) || [])) stack.push(c);
    }
    for (const pid of [...seen].reverse()) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
  } catch {}
}

async function runWithRssMonitor(cmd, args, { env = BENCH_ENV, timeoutMs = 45_000 } = {}) {
  const t0 = performance.now();
  const logDir = fs.mkdtempSync(path.join(BENCH_ENV.TMPDIR || '/tmp', 'ink-rss-log-'));
  const outLog = path.join(logDir, 'out.log');
  const errLog = path.join(logDir, 'err.log');
  const outFd = fs.openSync(outLog, 'w');
  const errFd = fs.openSync(errLog, 'w');
  let fdsClosed = false;
  const closeFds = () => {
    if (fdsClosed) return;
    fdsClosed = true;
    try { fs.closeSync(outFd); } catch {}
    try { fs.closeSync(errFd); } catch {}
  };

  let peakRssKb = 0;
  let chromePeakRssKb = 0;
  let poll;
  try {
    const child = cp.spawn(cmd, args, { cwd: ROOT, env, stdio: ['ignore', outFd, errFd] });
    poll = setInterval(() => {
      const rss = sampleProcTreeRssKb(child.pid);
      if (rss > peakRssKb) peakRssKb = rss;
      const cRss = sampleAllChromeRssKb();
      if (cRss > chromePeakRssKb) chromePeakRssKb = cRss;
    }, 200);

    const exitCode = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        killProcTree(child.pid);
        reject(new Error(`Timed out after ${timeoutMs}ms: ${cmd} ${args.join(' ')}`));
      }, timeoutMs);
      child.once('error', (err) => { clearTimeout(timer); reject(err); });
      child.once('exit', (code) => { clearTimeout(timer); resolve(code); });
    });
    closeFds();
    const stdout = fs.existsSync(outLog) ? fs.readFileSync(outLog, 'utf8') : '';
    const stderr = fs.existsSync(errLog) ? fs.readFileSync(errLog, 'utf8') : '';
    return { exitCode, ms: performance.now() - t0, peakRssKb, chromePeakRssKb, stdout, stderr };
  } finally {
    if (poll) clearInterval(poll);
    closeFds();
    fs.rmSync(logDir, { recursive: true, force: true });
  }
}

async function runWithRetry(cmd, args, { env = BENCH_ENV, timeoutMs = 45_000, retries = 1 } = {}) {
  let retriesUsed = 0;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await runWithRssMonitor(cmd, args, { env, timeoutMs });
      return { ...res, retriesUsed };
    } catch (err) {
      lastErr = err;
      retriesUsed++;
    }
  }
  throw lastErr;
}

function profileCliAndKit() {
  const helpRun = measureSpawn(process.execPath, [path.join(ROOT, 'bin', 'ink'), '--help']);
  const tokensRun = measureSpawn(process.execPath, [path.join(ROOT, 'bin', 'ink'), 'tokens']);
  const partsRun = measureSpawn(process.execPath, [path.join(ROOT, 'bin', 'ink'), 'parts']);

  const kitProbeScript = `
    import { performance } from 'node:perf_hooks';
    import { loadKit, computeKitHash } from ${JSON.stringify(pathToFileURL(path.join(ROOT, 'cli', 'kit.mjs')).href)};
    const m0 = process.memoryUsage();
    const t0 = performance.now();
    const kit = loadKit({ libraryDir: ${JSON.stringify(BENCH_ENV.INKPRESS_LIBRARY)} });
    const tLoadMs = performance.now() - t0;
    const m1 = process.memoryUsage();
    const tH0 = performance.now();
    const hash = computeKitHash();
    const tHashMs = performance.now() - tH0;
    const tP0 = performance.now();
    const kitFull = loadKit({ libraryDir: ${JSON.stringify(BENCH_ENV.INKPRESS_LIBRARY)}, includeParts: true, includeLooks: true });
    const tLoadFullMs = performance.now() - tP0;
    const m2 = process.memoryUsage();
    console.log(JSON.stringify({
      tLoadMs, tLoadFullMs, tHashMs, hash: hash.slice(0, 12),
      rssBeforeMb: m0.rss / 1048576, rssAfterLoadMb: m1.rss / 1048576, rssAfterFullMb: m2.rss / 1048576,
      heapBeforeMb: m0.heapUsed / 1048576, heapAfterLoadMb: m1.heapUsed / 1048576, heapAfterFullMb: m2.heapUsed / 1048576,
      formsCount: kit.Ink.forms().length, patternsCount: kit.Ink.patterns().length,
      recipesCount: kit.recipesMeta.length, partsCount: kitFull.partsMeta.length, stickersCount: kitFull.stickersMeta.length,
    }));
  `;
  const kitSub = measureSpawn(process.execPath, ['--input-type=module', '-e', kitProbeScript]);
  const kitMetrics = JSON.parse(kitSub.stdout.trim());

  const FINGERPRINT_DIRS = ['cli', 'tools', 'engine', 'forms', 'patterns', 'stickers'];
  const FINGERPRINT_FILES = ['fig.html', 'kit.index.js', 'kit.pairs.json', 'VERSION'];
  const rels = [...FINGERPRINT_FILES];
  const walk = (rel) => {
    let names;
    try { names = fs.readdirSync(path.join(ROOT, rel)); } catch { return; }
    for (const n of names.sort()) {
      if (n === '.DS_Store') continue;
      const r = `${rel}/${n}`;
      if (fs.statSync(path.join(ROOT, r)).isDirectory()) walk(r);
      else rels.push(r);
    }
  };
  for (const d of FINGERPRINT_DIRS) walk(d);
  let totalFiles = 0, totalBytes = 0, vendorFiles = 0, vendorBytes = 0;
  for (const rel of rels) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const sz = fs.statSync(abs).size;
    totalFiles += 1;
    totalBytes += sz;
    if (rel.startsWith('engine/vendor/')) { vendorFiles += 1; vendorBytes += sz; }
  }

  return {
    cliStartup: {
      helpMs: Number(helpRun.ms.toFixed(2)),
      tokensMs: Number(tokensRun.ms.toFixed(2)),
      partsMs: Number(partsRun.ms.toFixed(2)),
    },
    loadKit: kitMetrics,
    computeKitHashScan: {
      totalFiles, totalBytes, totalMb: Number(mb(totalBytes)),
      vendorFiles, vendorBytes, vendorMb: Number(mb(vendorBytes)),
    },
  };
}

function inlineCssFileSize(relCss) {
  const absCss = path.join(ROOT, relCss);
  const dir = path.dirname(absCss);
  let css = fs.readFileSync(absCss, 'utf8');
  css = css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    if (!/\.woff2/i.test(block)) return block;
    return block
      .replace(/,\s*url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)/gi, '')
      .replace(/url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)\s*,/gi, '');
  });
  let inlinedAssetBytes = 0, inlinedFileCount = 0;
  const assetDetails = [];
  const inlinedCss = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (full, _q, rawUrl) => {
    const clean = rawUrl.trim();
    if (/^(data:|https?:|blob:)/i.test(clean)) return full;
    const rel = clean.split(/[?#]/)[0];
    const rawBuf = fs.readFileSync(path.resolve(dir, rel));
    const uri = `data:font/woff2;base64,${rawBuf.toString('base64')}`;
    inlinedAssetBytes += uri.length;
    inlinedFileCount += 1;
    assetDetails.push({ file: rel, rawBytes: rawBuf.length, dataUriBytes: uri.length });
    return `url("${uri}")`;
  });
  return {
    rawCssBytes: Buffer.byteLength(css, 'utf8'),
    inlinedTotalBytes: Buffer.byteLength(inlinedCss, 'utf8'),
    inlinedAssetBytes, inlinedFileCount, assetDetails,
  };
}

function profileBundles() {
  const kit = loadKit({ libraryDir: BENCH_ENV.INKPRESS_LIBRARY });
  const profile = loadProfile();
  const fileBytes = (rel) => fs.statSync(path.join(ROOT, rel)).size;
  const fontsInfo = inlineCssFileSize('engine/vendor/fonts.css');
  const katexCssInfo = inlineCssFileSize('engine/vendor/katex/katex.min.css');

  function measureFigureBundle(idArg) {
    const loaded = loadSpecInput(idArg, kit);
    let html;
    const needed = new Set();
    const addSpec = (s) => {
      if (!s) return;
      if (s.form && kit.kitFiles.includes(`forms/${s.form}.js`)) needed.add(`forms/${s.form}.js`);
      if (s.pattern && kit.kitFiles.includes(`patterns/${s.pattern}.js`)) needed.add(`patterns/${s.pattern}.js`);
    };
    if (loaded.kind === 'tour') {
      const tr = resolveTour(loaded, { flags: {}, profile, kit, mode: 'standard', format: 'html', target: 'html' });
      const tour = tr.tour;
      html = buildHtmlBundle({ id: tour.id, look: tour.look, pal: tour.pal, tourPayload: tour.payload, tourSlotSrcs: tour.slotSrcs, kitFiles: kit.kitFiles });
      addSpec(tour.payload.overview);
      if (tour.payload.intro === 'build') needed.add('patterns/build-up.js');
      for (const st of tour.payload.stops || []) addSpec(st.spec);
    } else {
      const spec = applyDefaults(loaded.spec, { profile, kit });
      const fig = kit.Ink.resolve(spec, { comp: 'timed', target: 'html' }).fig;
      html = buildHtmlBundle({ id: fig.id, look: fig.ctx.look, pal: fig.ctx.pal, fig, slotSrc: loaded.slotSrc, kitFiles: kit.kitFiles });
      addSpec(fig.spec);
    }
    const selectedKitFiles = kit.kitFiles.filter((f) => needed.has(f));
    return {
      katexJsBytes: fileBytes('engine/vendor/katex/katex.min.js'),
      katexCssAndFontsBytes: katexCssInfo.inlinedTotalBytes,
      lookFontsBytes: fontsInfo.inlinedTotalBytes,
      lookFontsBreakdown: fontsInfo.assetDetails,
      stickersBytes: fileBytes('stickers/stickers.js'),
      detailNetBytes: fileBytes('engine/detail-net.js'),
      detailTissueBytes: fileBytes('engine/detail-tissue.js'),
      tilesAllBytes: fileBytes('engine/tiles.js') + fileBytes('engine/tiles-core.js') + fileBytes('engine/tiles-bio.js'),
      tilesSplit: { tilesJs: fileBytes('engine/tiles.js'), tilesCoreJs: fileBytes('engine/tiles-core.js'), tilesBioJs: fileBytes('engine/tiles-bio.js') },
      inkJsBytes: fileBytes('engine/ink.js'),
      looksJsBytes: fileBytes('engine/looks.js'),
      partsJsBytes: fileBytes('engine/parts.js'),
      storyJsBytes: fileBytes('engine/story.js'),
      tourJsBytes: fileBytes('engine/tour.js'),
      tokensJsBytes: fileBytes('engine/tokens.js'),
      formsAndPatternsBytes: selectedKitFiles.reduce((s, r) => s + fileBytes(r), 0),
      formsAndPatternsFiles: selectedKitFiles,
      totalHtmlBytes: Buffer.byteLength(html, 'utf8'),
      totalHtmlMb: Number(mb(Buffer.byteLength(html, 'utf8'))),
    };
  }

  function measureLessonBundle(relPath) {
    const loaded = loadLessonInput(relPath);
    const html = buildLessonHtml({ spec: loaded.spec, jsSrc: loaded.jsSrc, look: 'plate', pal: 'rose', mode: 'step' });
    const lessonSrc = fs.readFileSync(path.join(ROOT, 'engine', 'lesson.js'), 'utf8');
    const lines = lessonSrc.split('\n');
    const filmMarkerIdx = lines.findIndex((l) => l.includes('// FILM (v8)'));
    const legacySrc = lines.slice(0, filmMarkerIdx).join('\n');
    const filmSrc = lines.slice(filmMarkerIdx).join('\n');
    return {
      katexJsBytes: fileBytes('engine/vendor/katex/katex.min.js'),
      katexCssAndFontsBytes: katexCssInfo.inlinedTotalBytes,
      lookFontsBytes: fontsInfo.inlinedTotalBytes,
      lessonJsBytes: Buffer.byteLength(lessonSrc, 'utf8'),
      lessonJsLegacyBoardBytes: Buffer.byteLength(legacySrc, 'utf8'),
      lessonJsLegacyBoardLines: filmMarkerIdx,
      lessonJsFilmBytes: Buffer.byteLength(filmSrc, 'utf8'),
      lessonJsFilmLines: lines.length - filmMarkerIdx,
      lmathJsBytes: fileBytes('engine/lmath.js'),
      tourJsBytes: fileBytes('engine/tour.js'),
      inkJsBytes: fileBytes('engine/ink.js'),
      looksJsBytes: fileBytes('engine/looks.js'),
      partsJsBytes: fileBytes('engine/parts.js'),
      tokensJsBytes: fileBytes('engine/tokens.js'),
      lessonSpecBytes: Buffer.byteLength(loaded.jsSrc, 'utf8'),
      totalHtmlBytes: Buffer.byteLength(html, 'utf8'),
      totalHtmlMb: Number(mb(Buffer.byteLength(html, 'utf8'))),
    };
  }

  return {
    pcaAxis: measureFigureBundle('pca-axis'),
    autoencoderTour: measureFigureBundle('autoencoder-tour'),
    softmaxLesson: measureLessonBundle('lessons/softmax.js'),
  };
}

function profileAgentDocs() {
  const dirs = ['plugin', 'plugin-lesson', 'plugin-motion', 'cards'];
  const extraFiles = ['lesson/README.md'];
  const groups = {};
  let grandBytes = 0, grandWords = 0, grandChars = 0;

  const countFile = (abs) => {
    const text = fs.readFileSync(abs, 'utf8');
    const bytes = Buffer.byteLength(text, 'utf8');
    const chars = text.length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return { bytes, chars, words, estTokens: Math.round(chars / 4) };
  };

  for (const d of dirs) {
    const absDir = path.join(ROOT, d);
    if (!fs.existsSync(absDir)) continue;
    const files = [];
    const walk = (cur) => {
      for (const ent of fs.readdirSync(cur).sort()) {
        const p = path.join(cur, ent);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (d !== 'cards' || ent.endsWith('.md')) files.push(p);
      }
    };
    walk(absDir);
    let b = 0, c = 0, w = 0;
    const fileList = [];
    for (const f of files) {
      const m = countFile(f);
      b += m.bytes; c += m.chars; w += m.words;
      fileList.push({ file: path.relative(ROOT, f), ...m });
    }
    groups[d] = { fileCount: files.length, bytes: b, words: w, estTokens: Math.round(c / 4), files: fileList };
    grandBytes += b; grandWords += w; grandChars += c;
  }

  for (const rel of extraFiles) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const m = countFile(abs);
    groups[rel] = { fileCount: 1, ...m };
    grandBytes += m.bytes; grandWords += m.words; grandChars += m.chars;
  }

  return { groups, total: { bytes: grandBytes, words: grandWords, estTokens: Math.round(grandChars / 4) } };
}

async function profileBuildsAndChrome() {
  const outRoot = fs.mkdtempSync(path.join(BENCH_ENV.TMPDIR, 'ink-bench-out-'));
  fs.rmSync(BENCH_ENV.INKPRESS_STATE_DIR, { recursive: true, force: true });
  fs.mkdirSync(BENCH_ENV.INKPRESS_STATE_DIR, { recursive: true });

  const inkBin = path.join(ROOT, 'bin', 'ink');
  const results = {};

  try {
    const pcaCold = await runWithRetry(process.execPath, [inkBin, 'build', 'pca-axis', '--format', 'still', '--out', path.join(outRoot, 'pca-cold.png')], { timeoutMs: 45_000, retries: 1 });
    const pcaWarm = await runWithRetry(process.execPath, [inkBin, 'build', 'pca-axis', '--format', 'still', '--out', path.join(outRoot, 'pca-warm.png')], { timeoutMs: 45_000, retries: 1 });
    results.pcaStill = {
      cold: { ms: Number(pcaCold.ms.toFixed(1)), peakRssMb: Number((pcaCold.peakRssKb / 1024).toFixed(2)), chromePeakRssMb: Number((pcaCold.chromePeakRssKb / 1024).toFixed(2)), exitCode: pcaCold.exitCode, retriesUsed: pcaCold.retriesUsed },
      warm: { ms: Number(pcaWarm.ms.toFixed(1)), peakRssMb: Number((pcaWarm.peakRssKb / 1024).toFixed(2)), chromePeakRssMb: Number((pcaWarm.chromePeakRssKb / 1024).toFixed(2)), exitCode: pcaWarm.exitCode, retriesUsed: pcaWarm.retriesUsed },
    };

    const tourHtml = await runWithRetry(process.execPath, [inkBin, 'build', 'autoencoder-tour', '--format', 'html', '--out', path.join(outRoot, 'autoencoder-tour.html')], { timeoutMs: 45_000, retries: 1 });
    results.autoencoderTourHtml = {
      ms: Number(tourHtml.ms.toFixed(1)),
      peakRssMb: Number((tourHtml.peakRssKb / 1024).toFixed(2)),
      chromePeakRssMb: Number((tourHtml.chromePeakRssKb / 1024).toFixed(2)),
      exitCode: tourHtml.exitCode,
      retriesUsed: tourHtml.retriesUsed,
    };

    try {
      const tourVideo = await runWithRssMonitor(process.execPath, [inkBin, 'build', 'autoencoder-tour', '--format', 'video', '--out', path.join(outRoot, 'autoencoder-tour.mp4')], { timeoutMs: 60_000 });
      results.autoencoderTourVideo = {
        mode: 'full',
        ms: Number(tourVideo.ms.toFixed(1)),
        peakRssMb: Number((tourVideo.peakRssKb / 1024).toFixed(2)),
        chromePeakRssMb: Number((tourVideo.chromePeakRssKb / 1024).toFixed(2)),
        exitCode: tourVideo.exitCode,
      };
    } catch (err) {
      results.autoencoderTourVideo = { mode: 'timeout_60s', error: err.message };
    }

    const softmaxStill = await runWithRetry(process.execPath, [inkBin, 'lesson', 'build', 'lessons/softmax.js', '--format', 'still', '--out', path.join(outRoot, 'softmax-still')], { timeoutMs: 45_000, retries: 1 });
    results.softmaxStill = {
      ms: Number(softmaxStill.ms.toFixed(1)),
      peakRssMb: Number((softmaxStill.peakRssKb / 1024).toFixed(2)),
      chromePeakRssMb: Number((softmaxStill.chromePeakRssKb / 1024).toFixed(2)),
      exitCode: softmaxStill.exitCode,
      retriesUsed: softmaxStill.retriesUsed,
    };

    async function benchSequentialFrames(targetName, urlStr, seekFnExpr, totalFrames = 150, fps = 30) {
      let peakChromeRssKb = 0;
      const t0 = performance.now();
      await withBrowser(async (browser) => {
        const page = await browser.page(urlStr);
        const timer = setInterval(() => {
          const sum = sampleAllChromeRssKb();
          if (sum > peakChromeRssKb) peakChromeRssKb = sum;
        }, 200);
        try {
          const tCap0 = performance.now();
          let totalPngBytes = 0;
          for (let f = 0; f < totalFrames; f++) {
            await page.eval(seekFnExpr(f / fps));
            const buf = await page.png();
            totalPngBytes += buf.length;
          }
          const captureMs = performance.now() - tCap0;
          results[targetName] = {
            frames: totalFrames,
            totalMs: Number((performance.now() - t0).toFixed(1)),
            captureLoopMs: Number(captureMs.toFixed(1)),
            msPerFrame: Number((captureMs / totalFrames).toFixed(2)),
            fpsMeasured: Number((totalFrames / (captureMs / 1000)).toFixed(2)),
            peakChromeRssMb: Number((peakChromeRssKb / 1024).toFixed(2)),
            avgPngKb: Number((totalPngBytes / totalFrames / 1024).toFixed(2)),
          };
        } finally {
          clearInterval(timer);
          await page.close();
        }
      });
    }

    const loadedLes = loadLessonInput('lessons/softmax.js');
    const lesBundlePath = path.join(outRoot, 'softmax-play.html');
    fs.writeFileSync(lesBundlePath, buildLessonHtml({ spec: loadedLes.spec, jsSrc: loadedLes.jsSrc, look: 'plate', pal: 'rose', mode: 'play' }), 'utf8');
    const lesUrl = pathToFileURL(lesBundlePath);
    lesUrl.search = new URLSearchParams({ lesson: loadedLes.spec.id, look: 'plate', pal: 'rose', mode: 'play', t: '0', ui: '0' }).toString();

    await benchSequentialFrames(
      'seq150Softmax',
      lesUrl.toString(),
      (tt) => `(function () {
        if (window.__lesson && typeof window.__lesson.show === 'function') window.__lesson.show(${tt});
        else if (window.__ink && typeof window.__ink.seek === 'function') window.__ink.seek(${tt});
        return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
      })()`,
      150, 30,
    );

    const kit = loadKit({ libraryDir: BENCH_ENV.INKPRESS_LIBRARY });
    const loadedPca = loadSpecInput('pca-axis', kit);
    const pcaRes = kit.Ink.resolve(applyDefaults(loadedPca.spec, { profile: loadProfile(), kit }), { comp: 'timed', target: 'video' });
    const pcaHtmlPath = path.join(outRoot, 'pca-axis.html');
    fs.writeFileSync(pcaHtmlPath, buildHtmlBundle({ id: pcaRes.fig.id, look: pcaRes.fig.ctx.look, pal: pcaRes.fig.ctx.pal, fig: pcaRes.fig, kitFiles: kit.kitFiles }), 'utf8');
    const pcaUrl = pathToFileURL(pcaHtmlPath);
    pcaUrl.search = new URLSearchParams({ look: pcaRes.fig.ctx.look, pal: pcaRes.fig.ctx.pal, t: '0', ui: '0' }).toString();

    await benchSequentialFrames(
      'seq150PcaAxis',
      pcaUrl.toString(),
      (tt) => `(() => { if (window.Ink && Ink._activeCtrl) Ink._activeCtrl.pause(); window.__ink.seek(${tt}); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()`,
      150, 30,
    );

    await withBrowser(async (browser) => {
      const page = await browser.page(lesUrl.toString());
      try {
        const samples = [];
        const tSweep = await page.eval(`(function () {
          var b = (window.__lesson.beats || []).find(function (x) { return x.name === 'what if'; });
          return b ? (b.t0 + 2.0) : 5.0;
        })()`);
        for (let f = 0; f < 300; f++) {
          const z1 = -1 + (4.5 * f) / 299;
          const snap = await page.eval(`(function () {
            window.__lesson.les.setKnob('z1', ${z1.toFixed(4)});
            window.__lesson.show(${tSweep});
            var mathLayerNodes = document.querySelectorAll('.ink-math-item').length;
            var svgDefsChildren = Array.from(document.querySelectorAll('svg defs')).reduce(function (s, d) { return s + d.children.length; }, 0);
            var totalDom = document.querySelectorAll('*').length;
            var heap = (performance && performance.memory) ? performance.memory.usedJSHeapSize : null;
            return { mathLayerNodes: mathLayerNodes, svgDefsChildren: svgDefsChildren, totalDom: totalDom, usedJSHeapMb: heap != null ? heap / 1048576 : null };
          })()`);
          if (f === 0 || f === 99 || f === 199 || f === 299) samples.push({ frame: f + 1, z1: Number(z1.toFixed(3)), ...snap });
        }
        results.knobSweep300 = samples;
      } finally {
        await page.close();
      }
    });
  } finally {
    fs.rmSync(outRoot, { recursive: true, force: true });
  }
  return results;
}

const report = {
  timestamp: new Date().toISOString(),
  nodeVersion: process.version,
  platform: process.platform,
  arch: process.arch,
  cpus: os.cpus().length,
  env: { TMPDIR: BENCH_ENV.TMPDIR, INKPRESS_STATE_DIR: BENCH_ENV.INKPRESS_STATE_DIR, INKPRESS_LIBRARY: BENCH_ENV.INKPRESS_LIBRARY },
  cliAndKit: profileCliAndKit(),
  bundles: profileBundles(),
  agentDocs: profileAgentDocs(),
  chromeAndBuilds: await profileBuildsAndChrome(),
};
console.log(JSON.stringify(report, null, 2));
