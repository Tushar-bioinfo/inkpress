import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { defaultMaxBrowsers, withBrowser } from '../tools/chrome.mjs';
import { runLint } from '../tools/lint.mjs';
import { buildEpisodeNarration } from './audio.mjs';
import { wavSamplesToMp3DataUri } from './audio-engines.mjs';
import { createSilenceSamples, encodeWav, readWav } from './audio-sfx.mjs';
import { formatVtt, stripPauseTags } from './audio-text.mjs';
import { CLASS_FONT_FAMILIES, VIDEO_FONT_FAMILIES, buildSharedHead } from './bundle.mjs';
import { ALLOWED_LOOKS, ALLOWED_PALS, ROOT, loadProfile } from './kit.mjs';
import { formatVideoLintLines, lintVideoEpisode, resolveEpisodePaths, runVideoLint, validateGate6Audit } from './video-lint.mjs';

export const VIDEO_MAX_BYTES = Math.floor(19.8 * 1024 * 1024);
const CLOUD_TARGET_BYTES = Math.min(VIDEO_MAX_BYTES, 19_800_000);

const ALLOWED_SHAPES = Object.freeze(['build-by-hand', 'follow-the-data', 'ground-up']);
const ALLOWED_STYLES = Object.freeze(['side-by-side', 'trace-one', 'break-first', 'zoom', 'build-and-break']);
const VIDEO_FORMATS = Object.freeze(['stills', 'clip', 'video', 'class', 'all']);
const ALLOWED_RENDER_MODES = Object.freeze(['local', 'cloud', 'colab', 'auto']);
const ALLOWED_CLOUD_FORMATS = Object.freeze(['png', 'jpeg']);

const VIDEO_STAGE_SCRIPTS = Object.freeze([
  'engine/vendor/katex/katex.min.js',
  'engine/tokens.js',
  'engine/riso.js',
  'engine/ink.js',
  'engine/looks.js',
  'engine/parts.js',
  'engine/micro.js',
  'engine/fx.js',
  'engine/cue.js',
  'engine/video-stage.js',
]);

const VIDEO_CLASS_SCRIPTS = Object.freeze([
  'engine/vendor/katex/katex.min.js',
  'engine/tokens.js',
  'engine/riso.js',
  'engine/ink.js',
  'engine/looks.js',
  'engine/parts.js',
  'engine/micro.js',
  'engine/fx.js',
  'engine/cue.js',
  'engine/video-stage.js',
  'engine/class-shell.js',
]);

const MIME_BY_EXT = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function fileToDataUri(absPath, cache = new Map()) {
  if (cache.has(absPath)) return cache.get(absPath);
  if (!fs.existsSync(absPath)) throw new Error(`Referenced asset not found: ${absPath}`);
  const ext = path.extname(absPath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const uri = `data:${mime};base64,${fs.readFileSync(absPath).toString('base64')}`;
  cache.set(absPath, uri);
  return uri;
}

function inlineCssFile(cssPath, cache = new Map()) {
  const dir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, 'utf8');
  css = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (full, _q, rawUrl) => {
    const clean = rawUrl.trim();
    if (/^(#|data:|https?:|blob:)/i.test(clean) || !clean) return full;
    const rel = clean.split(/[?#]/)[0];
    if (!rel) return full;
    return `url("${fileToDataUri(path.resolve(dir, rel), cache)}")`;
  });
  return css.replace(/\n{3,}/g, '\n\n').replace(/<\/(style)/gi, '<\\/$1').trim();
}

function escapeScriptBody(js) {
  return String(js || '').replace(/<\/(script)/gi, '<\\/$1');
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readScriptSafe(relPath) {
  const abs = path.isAbsolute(relPath) ? relPath : path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) throw new Error(`Engine script not found: ${abs}`);
  return escapeScriptBody(fs.readFileSync(abs, 'utf8'));
}

function relDisplay(absPath) {
  const rel = path.relative(process.cwd(), absPath);
  return rel && !rel.startsWith('..') ? rel : absPath;
}

function writeAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
}

/**
 * Compute initial target H.264 video bitrate cap to keep full episodes safely under 19.8 MB.
 * Formula: `maxVkbps = Math.max(400, Math.floor((19.0 * 8192) / durSec) - 96)`.
 */
export function computeVideoBitrateCap(durSec, opts = {}) {
  const d = Math.max(1, Number(durSec) || 1);
  const audioKbps = Number.isFinite(Number(opts.audioKbps)) ? Number(opts.audioKbps) : 96;
  const budgetMb = Number.isFinite(Number(opts.budgetMb)) ? Number(opts.budgetMb) : 19.0;
  const maxVkbps = Math.max(400, Math.floor((budgetMb * 8192) / d) - audioKbps);
  return {
    durSec: d,
    crf: 18,
    maxVkbps,
    bufsizeKbps: maxVkbps * 2,
    audioKbps,
    maxBytes: VIDEO_MAX_BYTES,
  };
}

/**
 * Compute tighter bitrate + higher CRF ladder for automatic re-encodes whenever an MP4 exceeds 19.8 MB.
 */
export function tightenBitrateCap(durSec, attempt = 1) {
  const d = Math.max(1, Number(durSec) || 1);
  const plans = [
    { crf: 21, budgetMb: 18.5, audioKbps: 96, minVkbps: 150 },
    { crf: 24, budgetMb: 17.5, audioKbps: 96, minVkbps: 110 },
    { crf: 28, budgetMb: 16.5, audioKbps: 64, minVkbps: 80 },
  ];
  const cfg = plans[Math.min(plans.length - 1, Math.max(0, attempt - 1))];
  const maxVkbps = Math.max(cfg.minVkbps, Math.floor((cfg.budgetMb * 8192) / d) - cfg.audioKbps);
  return {
    durSec: d,
    crf: cfg.crf,
    maxVkbps,
    bufsizeKbps: maxVkbps * 2,
    audioKbps: cfg.audioKbps,
    maxBytes: VIDEO_MAX_BYTES,
  };
}

function resolveDotPath(root, dotPath) {
  if (!root || !dotPath) return undefined;
  let cur = root;
  for (const seg of String(dotPath).split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[seg];
  }
  return cur;
}

function formatNumVal(val) {
  if (val == null) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return String(val);
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
  }
  return String(val);
}

/** Recursively interpolate `{key.path}` and `{{key.path}}` placeholders against `numbers` while preserving LaTeX commands. */
export function interpolateEpisodeWithNumbers(val, numbers) {
  if (!numbers || val == null) return val;
  if (typeof val === 'string') {
    if (!val.includes('{')) return val;
    let out = val.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (full, kp) => {
      const v = resolveDotPath(numbers, kp);
      return v === undefined ? full : formatNumVal(v);
    });
    out = out.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (full, kp, offset, whole) => {
      const before = whole.slice(0, offset);
      if (/(?:\\[A-Za-z]+|[_^]|})$/.test(before)) return full;
      const v = resolveDotPath(numbers, kp);
      return v === undefined ? full : formatNumVal(v);
    });
    return out;
  }
  if (Array.isArray(val)) return val.map((item) => interpolateEpisodeWithNumbers(item, numbers));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = interpolateEpisodeWithNumbers(v, numbers);
    }
    return out;
  }
  return val;
}

function readEpisodeBundle(epInput) {
  const { epDir, episodePath } = resolveEpisodePaths(epInput);
  if (!fs.existsSync(episodePath)) {
    throw new Error(`episode.json not found at ${episodePath}`);
  }
  const episode = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
  const relAsset = typeof episode.assets === 'string' ? episode.assets : 'assets.js';
  const assetsPath = path.isAbsolute(relAsset) ? relAsset : path.join(epDir, relAsset);
  if (!fs.existsSync(assetsPath)) {
    throw new Error(`assets.js not found at ${assetsPath}`);
  }
  const assetsSrc = fs.readFileSync(assetsPath, 'utf8');

  const numbersRel = typeof episode.numbersFile === 'string'
    ? episode.numbersFile
    : (typeof episode.meta?.numbersFile === 'string' ? episode.meta.numbersFile : 'numbers.json');
  const numbersPath = path.isAbsolute(numbersRel) ? numbersRel : path.join(epDir, numbersRel);
  const numbers = fs.existsSync(numbersPath) ? JSON.parse(fs.readFileSync(numbersPath, 'utf8')) : {};

  const toyRel = typeof episode.toyScript === 'string' ? episode.toyScript : 'toy.mjs';
  const toyPath = path.isAbsolute(toyRel) ? toyRel : path.join(epDir, toyRel);
  const toySrc = fs.existsSync(toyPath) ? fs.readFileSync(toyPath, 'utf8') : null;

  const cuesPath = path.join(epDir, 'narration', 'cues.json');
  const cues = fs.existsSync(cuesPath) ? JSON.parse(fs.readFileSync(cuesPath, 'utf8')) : null;

  return { epDir, episodePath, episode, assetsPath, assetsSrc, numbersPath, numbers, toyPath, toySrc, cuesPath, cues };
}

function bundleAssetsForBrowser(assetsSrc) {
  let code = String(assetsSrc || '');
  code = code.replace(/^#![^\r\n]*(?:\r?\n|$)/, '');
  code = code.replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/\bimport\.meta\.url\b/g, '"file:///assets.js"');
  code = code.replace(/\bexport\s+default\s+/g, 'module.exports = ');
  code = code.replace(/\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g, 'function $1');
  code = code.replace(/\bexport\s+(const|let|var)\s+/g, '$1 ');
  code = code.replace(/\bexport\s*\{[^}]*\}\s*;?/g, '');
  const fnMatch = /\bfunction\s+(createAssets|buildAssets|build)\b/.exec(code);
  const fallbackExpose = fnMatch
    ? `if (Object.keys(module.exports).length === 0 && typeof ${fnMatch[1]} === 'function') { module.exports.${fnMatch[1]} = ${fnMatch[1]}; }`
    : '';
  return escapeScriptBody(`(function (global) {
  var module = { exports: {} };
  var exports = module.exports;
  ${code}
  ${fallbackExpose}
  var resolved = global.__INK_VIDEO_ASSETS
    || (global.Ink && global.Ink.videoAssets)
    || (typeof module.exports === 'function' ? module.exports : (Object.keys(module.exports).length ? module.exports : module.exports.default));
  global.__INK_VIDEO_ASSETS = resolved;
})(window);`);
}

function bundleToyForBrowser(toySrc, fallbackNumbers = {}) {
  if (!toySrc) {
    return `window.__INK_VIDEO_TOY = { compute: function () { return ${JSON.stringify(fallbackNumbers)}; } };`;
  }
  let code = String(toySrc || '');
  code = code.replace(/^#![^\r\n]*(?:\r?\n|$)/, '');
  code = code.replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/\bimport\.meta\.url\b/g, '"file:///toy.mjs"');
  code = code.replace(/\bexport\s+default\s+/g, 'module.exports = ');
  code = code.replace(/\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g, 'function $1');
  code = code.replace(/\bexport\s+(const|let|var)\s+/g, '$1 ');
  code = code.replace(/\bexport\s*\{[^}]*\}\s*;?/g, '');
  return escapeScriptBody(`(function (global) {
  var module = { exports: {} };
  var exports = module.exports;
  var process = { argv: [], env: {} };
  ${code}
  var fn = typeof compute === 'function' ? compute : (typeof module.exports === 'function' ? module.exports : module.exports.compute);
  global.__INK_VIDEO_TOY = {
    compute: typeof fn === 'function' ? fn : function () { return ${JSON.stringify(fallbackNumbers)}; }
  };
})(window);`);
}

/** Compute total rendered frames using ceiling alignment so video never ends short of audio. */
export function computeTotalFrames(durSec, fps = 30) {
  const safeDur = Number(durSec) || 0;
  const safeFps = Math.max(1, Number(fps) || 30);
  return Math.max(1, Math.ceil(safeDur * safeFps - 1e-6));
}

/**
 * Pure browser-serializable DOM fingerprint for exact-DOM frame deduplication.
 * Shared 1-to-1 between local `captureFrameOnPage` and cloud `window.LL.renderAt`.
 */
export function computeStageDomFingerprint(rootEl) {
  const root = rootEl || (typeof document !== 'undefined' ? document.getElementById('stage-root') : null);
  const vp = root ? root.querySelector('.ink-layer-content') : null;
  const orn = root ? root.querySelector('.ink-layer-orn') : null;
  const panes = root ? root.querySelectorAll('.ink-layer-pane') : [];
  const win = typeof window !== 'undefined' ? window : null;
  const pendingAssets = win && win.__ink ? Number(win.__ink.pendingAssets || 0) : 0;
  const canDedup = Boolean(
    root
    && panes.length > 0
    && root.querySelectorAll('canvas').length <= 1
    && !(pendingAssets > 0)
  );
  const parts = [
    vp ? vp.style.cssText : '',
    orn ? orn.innerHTML : '',
  ];
  for (let i = 0; i < panes.length; i++) {
    const pe = panes[i];
    const defs = pe.querySelector('defs');
    const fg = pe.querySelector('.ink-fg');
    const ml = pe.querySelector('.ink-layer-math');
    parts.push(
      pe.style.cssText,
      defs ? defs.innerHTML : '',
      fg ? fg.innerHTML : '',
      ml ? ml.innerHTML : '',
    );
  }
  return { canDedup, parts };
}

/** Element-wise equality check for DOM fingerprint part arrays. */
export function domFingerprintsEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Check whether a worker batch starts contiguously after its last rendered frame. */
export function isBatchContiguous(batchStart, cacheState) {
  return Boolean(cacheState && batchStart === cacheState.lastFrameIndex + 1);
}

/** Build a self-contained `video-stage.html` bundle for headless Chrome rendering (`stills`, `clip`, `video`). */
export function buildVideoStageHtml({
  episode,
  assetsSrc,
  cues = null,
  numbers = {},
  sceneId = null,
  look = 'plate',
  pal = 'rose',
  fps = 30,
} = {}) {
  const { fontsCss, katexCss, typeCss } = buildSharedHead({
    looks: [look],
    fontFamilies: VIDEO_FONT_FAMILIES,
    includeTypeCss: true,
  });
  const engineScripts = VIDEO_STAGE_SCRIPTS.map((rel) => `<script>\n${readScriptSafe(rel)}\n</script>`).join('\n  ');
  const assetsBundle = bundleAssetsForBrowser(assetsSrc);
  const defaultFps = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 30;

  const boot = `(function () {
  'use strict';
  var EPISODE = ${escapeScriptBody(JSON.stringify(episode))};
  var CUES = ${escapeScriptBody(JSON.stringify(cues || null))};
  var NUMBERS = ${escapeScriptBody(JSON.stringify(numbers || {}))};
  var LOOK = ${JSON.stringify(look)};
  var PAL = ${JSON.stringify(pal)};
  var SCENE_ID = ${JSON.stringify(sceneId || null)};
  var DEFAULT_FPS = ${defaultFps};
  var ASSETS = window.__INK_VIDEO_ASSETS || {};
  var root = document.getElementById('stage-root');
  var q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  var qFps = Number(q.get('fps'));
  var STAGE_FPS = Number.isFinite(qFps) && qFps > 0 ? qFps : DEFAULT_FPS;
  var DEDUP_DISABLED = q.get('dedup') === '0' || q.get('reuse') === '0';
  var EFF_SCENE_ID = q.get('only') || SCENE_ID;

  var computeStageDomFingerprint = ${computeStageDomFingerprint.toString()};
  var domFingerprintsEqual = ${domFingerprintsEqual.toString()};
  window.__inkDomFingerprint = computeStageDomFingerprint;
  window.__inkDomFingerprintsEqual = domFingerprintsEqual;
  window.__inkRenderPrevParts = null;

  var reg = Ink.video.register(EPISODE, ASSETS, CUES, {
    id: EPISODE.id || (EPISODE.meta && EPISODE.meta.id) || 'video-episode',
    sceneId: EFF_SCENE_ID,
    numbers: NUMBERS,
    clipToPlate: true,
  });
  var ctrl = Ink.mount(root, {
    scene: reg.id,
    look: LOOK,
    pal: PAL,
    t: 0,
    ui: false,
    clipToPlate: true,
  });
  window.__inkVideo = {
    id: reg.id,
    dur: reg.dur,
    timeline: reg.timeline,
    holds: reg.holds,
    keyframes: reg.keyframes,
    ctrl: ctrl,
  };
  window.LL = {
    ready: Promise.resolve(window.__ink && window.__ink.ready).then(function () { return true; }),
    duration: reg.dur,
    fps: STAGE_FPS,
    chapters: (reg.timeline && Array.isArray(reg.timeline.sceneRanges))
      ? reg.timeline.sceneRanges.map(function (s) { return { id: s.id, start: s.start, end: s.end }; })
      : [],
    async renderAt(t, opts) {
      if (window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.pause === 'function') {
        Ink._activeCtrl.pause();
      }
      if (window.__ink && typeof window.__ink.seek === 'function') {
        window.__ink.seek(Number(t) || 0);
      }
      var fp = computeStageDomFingerprint(root);
      var allowReuse = Boolean(opts && opts.reuse === true && !DEDUP_DISABLED);
      var prev = window.__inkRenderPrevParts;
      var matchesPrev = Boolean(fp.canDedup && prev && domFingerprintsEqual(prev, fp.parts));
      if (allowReuse && matchesPrev) {
        return { status: 'reused' };
      }
      window.__inkRenderPrevParts = fp.canDedup ? fp.parts : null;
      if (window.__ink && window.__ink.frameReady) {
        await window.__ink.frameReady;
      }
      return { status: 'rendered' };
    },
  };
})();`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Inkpress Video Stage — ${escapeHtml(episode?.meta?.title || episode?.id || 'episode')}</title>
  <style>
${fontsCss}
  </style>
  <style>
${katexCss}
  </style>${typeCss ? `\n  <style>\n${typeCss}\n  </style>` : ''}
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0B0C0E; }
    #stage-root { width: 100%; height: 100%; position: relative; overflow: hidden; }
  </style>
  ${engineScripts}
  <script>
${assetsBundle}
  </script>
</head>
<body>
  <div id="stage-root"></div>
  <script>
${escapeScriptBody(boot)}
  </script>
</body>
</html>
`;
}

function resolveFfmpegOrThrow() {
  const ffCheck = cp.spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (ffCheck.error || ffCheck.status !== 0) {
    const err = new Error('ffmpeg not found on PATH');
    err.path = 'ffmpeg';
    throw err;
  }
}

function buildContactSheetHtml(shots, palTokens) {
  const cols = Math.min(3, Math.max(1, shots.length));
  const rows = Math.ceil(shots.length / cols);
  const tileW = 640;
  const tileH = 360;
  const capH = 34;
  const pad = 16;
  const width = cols * tileW + (cols + 1) * pad;
  const height = rows * (tileH + capH) + (rows + 1) * pad;
  const paper = (palTokens && palTokens.paper) || '#F4ECDD';
  const ink = (palTokens && palTokens.ink) || '#2B1A4F';
  const cards = shots.map((s) => (
    `<div class="tile"><img src="${escapeHtml(pathToFileURL(s.file).toString())}"><div class="cap">${escapeHtml(s.label)}</div></div>`
  )).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; background: ${paper}; color: ${ink}; font-family: ui-monospace, Menlo, monospace; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, ${tileW}px); gap: ${pad}px; padding: ${pad}px; box-sizing: border-box; }
  .tile { display: flex; flex-direction: column; width: ${tileW}px; }
  .tile img { width: ${tileW}px; height: ${tileH}px; display: block; object-fit: contain; border: 2px solid ${ink}; box-sizing: border-box; }
  .cap { height: ${capH}px; line-height: ${capH}px; font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
<div class="grid">${cards}</div>
<script>
window.__ink = {
  ready: Promise.all(Array.from(document.images).map(function (img) {
    return (img.complete ? Promise.resolve() : new Promise(function (r) { img.onload = r; img.onerror = r; }))
      .then(function () { return img.decode ? img.decode().catch(function () {}) : undefined; });
  })).then(function () { return true; })
};
</script>
</body>
</html>`;
  return { html, width, height };
}

function buildInitScaffold({ slug, part, shape, style, topic }) {
  const title = topic ? String(topic).trim() : slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const toyJs = `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function compute(knobs = {}) {
  const n = Math.max(4, Math.round(Number(knobs.n ?? 16)));
  const s = Math.max(1, Number(knobs.s ?? 8));
  const xbar = Number(knobs.xbar ?? 64);
  const se = Number((s / Math.sqrt(n)).toFixed(3));
  const df = n - 1;
  const tStar = df <= 12 ? 2.179 : (df <= 18 ? 2.131 : 2.086);
  const me = Number((tStar * se).toFixed(2));
  return {
    sample: { n, s, xbar, df },
    calc: { se, tStar, me },
  };
}

const isMain = typeof process !== 'undefined' && Array.isArray(process.argv) && process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const numbers = compute();
  fs.writeFileSync(path.join(dir, 'numbers.json'), JSON.stringify(numbers, null, 2) + '\\n', 'utf8');
}
`;

  const assetsJs = `(function (global) {
  'use strict';

  function drawHeroStage(S, pState, ctx) {
    var nums = (ctx && ctx.numbers) || {};
    var n = (nums.sample && nums.sample.n) || 16;
    var s = (nums.sample && nums.sample.s) || 8;
    var se = (nums.calc && nums.calc.se) || 2;
    S.plotBox(180, 140, 1560, 760, { edges: true, seed: 11 });
    S.label(960, 210, 'Sample spread to standard error (n = ' + n + ')', {
      size: 42, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, live: pState.live, a: pState.effA,
    });
    var dots = Math.min(20, Math.max(4, Math.round(n)));
    for (var i = 0; i < dots; i++) {
      var px = 300 + (i / Math.max(1, dots - 1)) * 1320;
      var py = 540 + Math.sin(i * 1.7) * 95;
      S.dot(px, py, 14, { c: 'c1', a: pState.effA });
    }
    S.line(300, 680, 1620, 680, { c: 'ink', w: 4, a: pState.effA });
    S.label(960, 760, 's = ' + s + '   |   SE = ' + se, {
      size: 38, c: 'c3', font: 'tabular', preserveCase: true, live: pState.live, a: pState.effA,
    });
  }

  function createAssets() {
    return {
      order: ['heroPlot', 'formulaCard'],
      anchors: {
        heroPlot: { x: 180, y: 140, w: 1560, h: 760 },
        formulaCard: { x: 420, y: 240, w: 1080, h: 520 },
      },
      parts: {
        heroPlot: {
          kind: 'figure',
          box: { x: 180, y: 140, w: 1560, h: 760 },
          draw: drawHeroStage,
        },
        formulaCard: {
          kind: 'card',
          box: { x: 420, y: 240, w: 1080, h: 520 },
          plotBox: { x: 420, y: 240, w: 1080, h: 520, edges: true },
          math: {
            x: 960,
            y: 480,
            tex: '\\\\mathrm{SE} = \\\\dfrac{s}{\\\\sqrt{n}} = \\\\dfrac{ {sample.s} }{ \\\\sqrt{ {sample.n} } } = {calc.se}',
            size: 70,
            c: 'c3',
          },
          label: {
            x: 960,
            y: 650,
            text: 'Standard error shrinks with square root of n',
            size: 36,
            c: 'mathInk',
            qual: true,
          },
        },
      },
    };
  }

  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;

  const s01Js = `(function () {
  'use strict';
  if (typeof window !== 'undefined' && window.Ink && window.Ink.video && window.__INK_VIDEO_ASSETS) {
    // Thin scene hook: loaded cleanly by video-stage.html when inspecting s01 directly.
    window.__INK_VIDEO_SCENE_ID = 's01';
  }
})();
`;

  const s02BeatThink = part >= 2
    ? {
        reachBack: true,
        q: 'Remember from Part 1: why does sample spread s change from sample to sample?',
        prompt: 'Recall Part 1 before dividing by square root of n.',
      }
    : undefined;

  const episode = {
    meta: {
      id: slug,
      title,
      topic: topic || title,
      part,
      shape,
      style,
      createdAt: new Date().toISOString().slice(0, 10),
    },
    series: {
      part,
      ...(part >= 2 ? { reachBack: { fromPart: part - 1, summary: `Builds directly on Part ${part - 1}.` } } : {}),
    },
    ...(part >= 2 ? { reachBack: { fromPart: part - 1, summary: `Builds directly on Part ${part - 1}.` } } : {}),
    audio: {
      preset: 'calm-tutor',
      engine: 'kokoro',
      voice: 'tutor',
      rate: 0.92,
      adaptiveWpm: true,
    },
    pronounce: {},
    scenes: [
      {
        id: 's01',
        title: 'Concrete starting example',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            narration: 'Start with a concrete sample of {sample.n} measurements [pause 0.7] whose individual spread is {sample.s} around a mean of {sample.xbar}, so we can watch the uncertainty shrink cleanly.',
            shows: [
              { claim: 'individual sample points on the plate', target: 'heroPlot', at: 'clause:0' },
              { claim: 'sample spread s and standard error summary', target: 'heroPlot', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['heroPlot'], focus: ['heroPlot'], glowClass: 'container' },
              { at: 'clause:1', focus: ['heroPlot'], release: true },
            ],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b',
            ...(s02BeatThink ? { think: s02BeatThink, stop: true } : {}),
            narration: 'Now retire the raw scatter plate [pause 0.7] and replace it with one clean formula card showing standard error equals sample spread {sample.s} divided by square root of {sample.n}, giving {calc.se}.',
            shows: [
              { claim: 'stacked fraction formula card for standard error', target: 'formulaCard', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', replace: { out: ['heroPlot'], in: ['formulaCard'], breathSec: 0.3 } },
              { at: 'clause:1', focus: ['formulaCard'], glowClass: 'container' },
            ],
            result: true,
            holds: { leadSec: 0.3, postSec: 1.6 },
          },
        ],
      },
    ],
    class: {
      cover: {
        kick: `Part ${part}`,
        title,
        lead: 'See how individual spread turns into standard error of the sample mean as sample size grows.',
        legend: [
          ['c1', 'n', 'sample size (individuals)', 'n'],
          ['c2', 's', 'sample SD of individuals', 's'],
          ['c3', 'SE', 'standard error of the sample mean', 'se'],
        ],
      },
      knobs: [
        { id: 'n', tex: 'n', min: 4, max: 40, step: 1, value: 16, color: 'c1', digits: 0 },
        { id: 's', tex: 's', min: 2, max: 20, step: 0.5, value: 8, color: 'c2', digits: 1 },
      ],
      moves: [
        {
          id: 'move-1',
          fig: 1,
          beatId: 's01.a',
          audioBeat: 's01.a',
          cueAt: 'end',
          say: 'With n = {sample.n} observations and sample spread s = {sample.s}, individual points span widely around x-bar = {sample.xbar}.',
          formulaOrigin: {
            title: 'Why individual spread stays roughly stable',
            body: 'Adding more people reveals the underlying spread more accurately without shrinking individual variation.',
          },
        },
        {
          id: 'move-2',
          fig: 2,
          beatId: 's01.b',
          audioBeat: 's01.b',
          cueAt: 'end',
          say: 'Dividing s = {sample.s} by the square root of {sample.n} yields standard error {calc.se} for the sample mean.',
        },
      ],
      l3: {
        knows: 1,
        answer: {
          title: 'Short answer',
          say: 'Standard error shrinks by \\(\\sqrt{n}\\) because averaging {sample.n} independent measurements cancels random individual noise.',
        },
        refreshers: [
          {
            id: 'ref-sd',
            concept: 'sample-sd',
            title: 'What is sample standard deviation s?',
            body: 'Sample SD measures typical distance of one individual from the sample mean.',
            tex: 's = {sample.s}',
          },
        ],
        worked: {
          title: 'Worked calculation ladder',
          fig: 2,
          rows: [
            {
              id: 'se',
              step: 'SE',
              prefix: 'SE =',
              color: 'c3',
              pluggedTex: '\\dfrac{ {sample.s} }{ \\sqrt{ {sample.n} } }',
              result: '{calc.se}',
            },
            {
              id: 'me',
              step: 'ME',
              prefix: 'ME =',
              color: 'c1',
              pluggedTex: '{calc.tStar} \\times {calc.se}',
              result: '{calc.me}',
            },
          ],
        },
        breaks: {
          title: 'Where standard error breaks',
          say: 'Dividing by square root of n assumes independent observations; clustered samples carry less independent information.',
          moveId: 'move-2',
          errata: [
            { courseSays: 'Use SE for sample means', convention: 'Independent draws', whatWeUse: 'SE = s divided by √n = {calc.se}' },
          ],
        },
        doNotConfuse: {
          leftHeader: 'Standard error (SE)',
          rightHeader: 'Sample SD (s)',
          rows: [
            { this: 'Spread of sample means', that: 'Spread of individuals' },
            { this: 'Shrinks as n increases', that: 'Stays near population spread' },
          ],
        },
        examAngles: [
          {
            id: 'exam-1',
            kind: 'reversed',
            fig: 2,
            hold: true,
            q: 'If sample size n quadruples while sample SD stays at {sample.s}, what happens to standard error (?)',
            a: 'Standard error drops by half because the denominator grows by square root of 4.',
          },
        ],
        ruleSentence: {
          text: 'Keep individual spread s for one measurement, and divide by root n when tracking averages.',
        },
        symbolLedger: [
          { key: 'n', tex: 'n', name: 'sample size of individuals', now: '{sample.n}', unit: 'count', color: 'c1' },
          { key: 's', tex: 's', name: 'sample SD of individuals', now: '{sample.s}', unit: 'bpm', color: 'c2' },
          { key: 'se', tex: '\\mathrm{SE}', name: 'standard error of the sample mean', now: '{calc.se}', unit: 'bpm', color: 'c3' },
        ],
        readNext: '<b>Read next →</b> Confidence intervals combine SE with the t critical cutoff.',
        provenance: {
          claim: 'Standard error scales inversely with square root of n under independence.',
          evidence: 'Computed directly from toy.mjs for n = {sample.n}, s = {sample.s}.',
          uncertainty: 'Depends on independence and finite variance.',
          unknown: 'True population mean and sigma.',
        },
        sources: [
          { title: `${title} Spine`, where: 'SPINE.md' },
        ],
      },
    },
  };

  const spineMd = `# ${title} — Teaching Spine

## 0. Start
- Topic: ${title}
- Part: ${part}
- Shape: ${shape}
- Story style: ${style}

## 1. Anchor & Core Idea
- Start with concrete toy values generated by \`toy.mjs\` into \`numbers.json\`.
- Keep one primary visual active per beat; retire or replace finished cards before introducing the next.

## 2–12. Scene & Class Parity
- Every narrated claim in \`episode.json\` binds to a declared part/anchor in \`assets.js\`.
- Single-source \`ink video build <ep> --format all\` builds both \`out/episode.mp4\` (<= 19.8 MB) and offline L3+ \`out/class.html\`.
`;

  const factsJson = {
    claims: [
      { id: 'se-scaling', claim: 'Standard error scales by 1 / sqrt(n) for independent observations.', source: 'toy.mjs' },
    ],
    errata: [],
  };

  return { toyJs, assetsJs, s01Js, episode, spineMd, factsJson };
}

/** Scaffold a clean single-source `/ink-video` episode directory and generate `numbers.json` from `toy.mjs`. */
export function initVideoEpisode(slug, opts = {}) {
  if (!slug || !/^[a-z0-9][a-z0-9_-]*$/i.test(slug)) {
    throw new Error(`invalid episode slug ${JSON.stringify(slug || '')} | fix: pass ink video init <slug>`);
  }
  const part = opts.part != null ? Number(opts.part) : 1;
  if (!Number.isInteger(part) || part < 1) {
    throw new Error(`--part must be a positive integer, got ${JSON.stringify(opts.part)}`);
  }
  const shape = opts.shape || 'build-by-hand';
  if (!ALLOWED_SHAPES.includes(shape)) {
    throw new Error(`--shape must be one of ${ALLOWED_SHAPES.join('|')}, got ${JSON.stringify(shape)}`);
  }
  const style = opts.style || 'build-and-break';
  if (!ALLOWED_STYLES.includes(style)) {
    throw new Error(`--style must be one of ${ALLOWED_STYLES.join('|')}, got ${JSON.stringify(style)}`);
  }

  const epDir = path.resolve(opts.out || slug);
  const episodePath = path.join(epDir, 'episode.json');
  if (fs.existsSync(episodePath) && !opts.force) {
    throw new Error(`${relDisplay(episodePath)} already exists | fix: choose another directory or pass --force`);
  }

  fs.mkdirSync(path.join(epDir, 'scenes'), { recursive: true });
  fs.mkdirSync(path.join(epDir, 'narration'), { recursive: true });
  fs.mkdirSync(path.join(epDir, 'out'), { recursive: true });

  const { toyJs, assetsJs, s01Js, episode, spineMd, factsJson } = buildInitScaffold({
    slug,
    part,
    shape,
    style,
    topic: opts.topic || '',
  });

  const toyPath = path.join(epDir, 'toy.mjs');
  fs.writeFileSync(toyPath, toyJs, 'utf8');
  fs.writeFileSync(path.join(epDir, 'assets.js'), assetsJs, 'utf8');
  fs.writeFileSync(path.join(epDir, 'scenes', 's01.js'), s01Js, 'utf8');
  fs.writeFileSync(path.join(epDir, 'SPINE.md'), spineMd, 'utf8');
  fs.writeFileSync(path.join(epDir, 'facts.json'), JSON.stringify(factsJson, null, 2) + '\n', 'utf8');
  fs.writeFileSync(episodePath, JSON.stringify(episode, null, 2) + '\n', 'utf8');

  const toyRun = cp.spawnSync(process.execPath, [toyPath], { cwd: epDir, encoding: 'utf8' });
  if (toyRun.status !== 0) {
    throw new Error(`toy.mjs execution failed: ${toyRun.stderr || toyRun.stdout || toyRun.status}`);
  }

  return {
    epDir,
    episodePath,
    numbersPath: path.join(epDir, 'numbers.json'),
  };
}

/** Synthesize episode narration with `[pause Xs]`, adaptive WPM, `cues.json`, WAV clips, and clean `out/captions.vtt`. */
export async function narrateVideoEpisode(epInput, opts = {}) {
  const bundle = readEpisodeBundle(epInput);
  const profile = loadProfile();
  const interpolatedEpisode = interpolateEpisodeWithNumbers(bundle.episode, bundle.numbers);
  const captionsOutPath = opts.captionsOutPath
    ? path.resolve(opts.captionsOutPath)
    : path.join(bundle.epDir, 'out', 'captions.vtt');

  const res = await buildEpisodeNarration(interpolatedEpisode, {
    profile,
    preset: opts.preset || bundle.episode.audio?.preset || profile.audioPreset || 'calm-tutor',
    engine: opts.engine || bundle.episode.audio?.engine || profile.audioEngine,
    voice: opts.voice || bundle.episode.audio?.voice || profile.audioVoice || 'tutor',
    rate: opts.rate != null ? Number(opts.rate) : (bundle.episode.audio?.rate ?? profile.audioRate),
    adaptiveWpm: opts.adaptiveWpm !== undefined ? opts.adaptiveWpm : bundle.episode.audio?.adaptiveWpm,
    offline: Boolean(opts.offline),
    cacheDir: opts.cacheDir,
    synth: opts.synth,
    synthBatch: opts.synthBatch,
    outDir: bundle.epDir,
    captionsOutPath,
  });

  return {
    epDir: bundle.epDir,
    ...res,
  };
}

/** Validate `audit-gate6.json` checklist in `epDir`. */
export function auditVideoEpisode(epInput) {
  return validateGate6Audit(epInput);
}

/** Render settled per-beat PNG stills and `contact-sheet.png` into `out/stills/` via headless Chrome. */
export async function buildVideoStills(epInput, opts = {}) {
  const bundle = readEpisodeBundle(epInput);
  const profile = loadProfile();
  const look = opts.look || profile.look || 'plate';
  const pal = opts.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
  if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);

  const slug = bundle.episode.meta?.id || bundle.episode.id || path.basename(bundle.epDir);
  const stillsDir = opts.out ? path.resolve(opts.out) : path.join(bundle.epDir, 'out', 'stills');
  fs.mkdirSync(stillsDir, { recursive: true });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-stills-'));
  try {
    const stageHtml = buildVideoStageHtml({
      episode: bundle.episode,
      assetsSrc: bundle.assetsSrc,
      cues: opts.draft ? null : bundle.cues,
      numbers: bundle.numbers,
      sceneId: opts.scene || null,
      look,
      pal,
    });
    const outDir = path.join(bundle.epDir, 'out');
    fs.mkdirSync(outDir, { recursive: true });
    const stageHtmlPath = path.join(outDir, 'stage.html');
    writeAtomic(stageHtmlPath, stageHtml);

    const kit = await import('./kit.mjs').then((m) => m.loadKit());
    const palTokens = kit.Ink.tokens?.palettes?.[pal] || kit.Ink.tokens?.palettes?.rose || {};
    const shots = [];

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: 120000 });
      try {
        const beats = await page.eval(`(window.__inkVideo && window.__inkVideo.timeline && window.__inkVideo.timeline.beats)
          ? window.__inkVideo.timeline.beats.map(function (b) { return { id: b.id, start: b.start, end: b.end }; })
          : []`);
        if (!Array.isArray(beats) || beats.length === 0) {
          throw new Error('Video stage runtime did not expose timeline beats');
        }
        for (let i = 0; i < beats.length; i++) {
          const b = beats[i];
          const sampleT = Math.max(b.start, b.end - 0.12);
          await page.seek(sampleT);
          const safeId = String(b.id || `b${i + 1}`).replace(/[^a-z0-9._-]+/gi, '_');
          const fileName = `${slug}_${look}_${pal}_b${String(i + 1).padStart(2, '0')}_${safeId}.png`;
          const pngPath = path.join(stillsDir, fileName);
          fs.writeFileSync(pngPath, await page.png({ skipRaf: true }));
          shots.push({ label: `${b.id || `b${i + 1}`} (${sampleT.toFixed(1)}s)`, file: pngPath });
        }
        if (page.errors.length > 0) {
          throw new Error(`Console/page errors during still render: ${page.errors.join('; ')}`);
        }
      } finally {
        await page.close();
      }

      const sheet = buildContactSheetHtml(shots, palTokens);
      const sheetHtmlPath = path.join(tmpDir, 'contact-sheet.html');
      fs.writeFileSync(sheetHtmlPath, sheet.html, 'utf8');
      const sheetPage = await browser.page(pathToFileURL(sheetHtmlPath), {
        width: sheet.width,
        height: sheet.height,
        cdpTimeoutMs: 120000,
      });
      try {
        fs.writeFileSync(path.join(stillsDir, 'contact-sheet.png'), await sheetPage.png());
      } finally {
        await sheetPage.close();
      }
    }, { cdpTimeoutMs: 120000 });

    return {
      epDir: bundle.epDir,
      stillsDir,
      contactSheetPath: path.join(stillsDir, 'contact-sheet.png'),
      shots,
    };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
}

function runFfmpegEncodeFromRaw({ rawVideoPath, audioWavPath, outPath, durSec, cap, isSilent = false }) {
  const tmpOut = `${outPath}.enc.${process.pid}.${cap.crf}.mp4`;
  const args = [
    '-y', '-loglevel', 'error',
    '-i', rawVideoPath,
    '-i', audioWavPath,
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-crf', String(cap.crf),
    '-maxrate', `${cap.maxVkbps}k`,
    '-bufsize', `${cap.bufsizeKbps}k`,
    '-preset', 'fast',
    '-pix_fmt', 'yuv420p',
  ];
  if (durSec >= 0.6 && !isSilent) {
    args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');
  }
  args.push(
    '-c:a', 'aac',
    '-ar', '48000',
    '-ac', '1',
    '-b:a', `${cap.audioKbps}k`,
    '-shortest',
    '-movflags', '+faststart',
    tmpOut,
  );
  const res = cp.spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.status !== 0) {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
    throw new Error(`ffmpeg encode failed (crf ${cap.crf}): ${res.stderr || res.status}`);
  }
  fs.renameSync(tmpOut, outPath);
  return fs.statSync(outPath).size;
}

const RENDER_RAM_FLOOR_MB = 2048;
const RENDER_BURST_RAM_THRESHOLD_MB = 4608;
const RENDER_PER_WORKER_RAM_MB = 450;
const RENDER_RUNTIME_SHED_HEADROOM_MB = 128;
const RENDER_DEFAULT_WORKERS = 3;
const RENDER_BURST_WORKERS = 4;
const RENDER_SMALL_CLIP_MIN_FRAMES = 24;
const RENDER_MAX_BUFFERED_FRAMES_MIN = 64;
const RENDER_MAX_BUFFERED_BYTES = 48 * 1024 * 1024;
const RENDER_EXTRA_LOCK_TIMEOUT_MS = 2500;

/** Read Linux MemAvailable in MiB from /proc/meminfo (falling back to os.freemem elsewhere). */
export function readLinuxMemAvailableMb({ platform = process.platform, meminfoText = null } = {}) {
  let text = meminfoText;
  if (text == null) {
    if (platform !== 'linux') {
      return Math.floor(os.freemem() / (1024 * 1024));
    }
    try {
      text = fs.readFileSync('/proc/meminfo', 'utf8');
    } catch {
      return Math.floor(os.freemem() / (1024 * 1024));
    }
  }
  const match = /^MemAvailable:\s*(\d+)\s*kB/mi.exec(text) || /^MemFree:\s*(\d+)\s*kB/mi.exec(text);
  return match ? Math.floor(Number(match[1]) / 1024) : null;
}

/** Plan safe headless Chrome worker count, batch size, and browser lock limit while enforcing >= 2 GiB free RAM. */
export function planRenderWorkers({
  totalFrames,
  requestedWorkers = null,
  env = process.env,
  memAvailableMb = undefined,
  burstMemAvailableMb = undefined,
  cpus = undefined,
  platform = process.platform,
  alreadyRunningWorkers = 0,
} = {}) {
  const frames = Math.max(1, Math.floor(Number(totalFrames) || 1));
  const cpuRaw = cpus ?? (typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length);
  const cpuCount = Math.max(1, Math.floor(Number(cpuRaw) || 1));
  const availMb = memAvailableMb !== undefined
    ? (memAvailableMb == null ? null : Number(memAvailableMb))
    : readLinuxMemAvailableMb({ platform });
  const burstAvailMb = burstMemAvailableMb !== undefined
    ? (burstMemAvailableMb == null ? null : Number(burstMemAvailableMb))
    : availMb;

  const hasRequested = requestedWorkers != null && String(requestedWorkers).trim() !== '';
  const envWorkers = env && env.INKPRESS_RENDER_WORKERS != null && String(env.INKPRESS_RENDER_WORKERS).trim() !== ''
    ? env.INKPRESS_RENDER_WORKERS
    : null;
  const explicitRaw = hasRequested ? requestedWorkers : envWorkers;
  let explicit = null;
  if (explicitRaw != null) {
    const parsed = Number(explicitRaw);
    if (!Number.isFinite(parsed) || parsed < 1 || !Number.isInteger(parsed)) {
      throw new Error(`Invalid --workers / INKPRESS_RENDER_WORKERS value: ${JSON.stringify(explicitRaw)}`);
    }
    explicit = parsed;
  }

  const envMaxRaw = env && env.INKPRESS_MAX_BROWSERS != null && String(env.INKPRESS_MAX_BROWSERS).trim() !== ''
    ? Number(env.INKPRESS_MAX_BROWSERS)
    : NaN;
  const envMaxBrowsers = Number.isFinite(envMaxRaw) && envMaxRaw >= 1 ? Math.floor(envMaxRaw) : null;
  const baseDefaultMax = defaultMaxBrowsers({ platform, env });

  const running = Math.max(0, Math.floor(Number(alreadyRunningWorkers) || 0));
  let ramMaxWorkers;
  if (availMb == null || !Number.isFinite(availMb)) {
    ramMaxWorkers = Math.max(1, RENDER_DEFAULT_WORKERS);
  } else if (running > 0) {
    const extraByRam = Math.floor(Math.max(0, availMb - RENDER_RAM_FLOOR_MB) / RENDER_PER_WORKER_RAM_MB);
    ramMaxWorkers = Math.max(1, running + extraByRam);
  } else {
    ramMaxWorkers = Math.max(1, Math.floor(Math.max(0, availMb - RENDER_RAM_FLOOR_MB) / RENDER_PER_WORKER_RAM_MB));
  }

  let workers;
  let reason;
  if (explicit === 1) {
    workers = 1;
    reason = 'explicit-1';
  } else if (explicit != null) {
    let w = explicit;
    if (envMaxBrowsers != null) w = Math.min(w, envMaxBrowsers);
    w = Math.min(w, ramMaxWorkers, frames);
    workers = Math.max(1, w);
    reason = 'explicit';
  } else if (frames < RENDER_SMALL_CLIP_MIN_FRAMES) {
    workers = 1;
    reason = 'small-clip';
  } else {
    const burstEligible = envMaxBrowsers != null
      && envMaxBrowsers >= RENDER_BURST_WORKERS
      && burstAvailMb != null
      && Number.isFinite(burstAvailMb)
      && burstAvailMb >= RENDER_BURST_RAM_THRESHOLD_MB
      && cpuCount >= RENDER_BURST_WORKERS;
    let autoTarget = burstEligible ? RENDER_BURST_WORKERS : Math.min(RENDER_DEFAULT_WORKERS, cpuCount);
    if (envMaxBrowsers != null) autoTarget = Math.min(autoTarget, envMaxBrowsers);
    autoTarget = Math.min(autoTarget, ramMaxWorkers, Math.max(1, Math.floor(frames / 8)));
    workers = Math.max(1, autoTarget);
    reason = burstEligible && workers === RENDER_BURST_WORKERS ? 'auto-burst' : 'auto';
  }

  const lockMaxBrowsers = envMaxBrowsers != null
    ? envMaxBrowsers
    : Math.max(baseDefaultMax, workers);

  let batchSize;
  if (workers <= 1) {
    batchSize = frames;
  } else if (frames < workers * 8) {
    batchSize = Math.max(1, Math.ceil(frames / (workers * 2)));
  } else {
    batchSize = Math.max(12, Math.min(30, Math.ceil(frames / (workers * 4))));
  }

  return {
    workers,
    batchSize,
    lockMaxBrowsers,
    memAvailableMb: availMb,
    envMaxBrowsers,
    ramMaxWorkers,
    reason,
  };
}

export async function renderFramesAndMux({
  episode,
  assetsSrc,
  cues,
  numbers,
  sceneId = null,
  look,
  pal,
  fps,
  audioWavPath,
  outPath,
  workers = null,
  dedup = true,
}) {
  resolveFfmpegOrThrow();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-render-'));
  const stageHtmlPath = path.join(tmpDir, 'video-stage.html');
  const rawVideoPath = path.join(tmpDir, 'raw-video.mp4');
  const useDedup = dedup !== false;

  try {
    fs.writeFileSync(stageHtmlPath, buildVideoStageHtml({
      episode,
      assetsSrc,
      cues,
      numbers,
      sceneId,
      look,
      pal,
      fps,
    }), 'utf8');

    const preMemAvailableMb = readLinuxMemAvailableMb();
    const prePlan = planRenderWorkers({
      totalFrames: 1000,
      requestedWorkers: workers,
      memAvailableMb: preMemAvailableMb,
      alreadyRunningWorkers: 0,
    });
    const initialLockMax = prePlan.lockMaxBrowsers;

    let dur = 0;
    let totalFrames = 0;
    let workersUsed = 1;
    const dedupStats = { captured: 0, reused: 0, total: 0 };

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: 120000 });
      try {
        dur = await page.eval('(window.__inkVideo && window.__inkVideo.dur) || (window.__ink && window.__ink.dur) || 1');
        totalFrames = computeTotalFrames(dur, fps);
        dedupStats.total = totalFrames;

        const postMemAvailableMb = readLinuxMemAvailableMb();
        const plan = planRenderWorkers({
          totalFrames,
          requestedWorkers: workers,
          memAvailableMb: postMemAvailableMb,
          burstMemAvailableMb: preMemAvailableMb,
          alreadyRunningWorkers: 1,
        });
        const effectiveLockMax = plan.envMaxBrowsers != null
          ? plan.envMaxBrowsers
          : Math.max(initialLockMax, plan.lockMaxBrowsers);

        const ff = cp.spawn('ffmpeg', [
          '-y', '-loglevel', 'error',
          '-f', 'image2pipe',
          '-vcodec', 'mjpeg',
          '-r', String(fps),
          '-i', 'pipe:0',
          '-c:v', 'libx264',
          '-crf', '14',
          '-preset', 'ultrafast',
          '-threads', '1',
          '-pix_fmt', 'yuv420p',
          rawVideoPath,
        ], { stdio: ['pipe', 'ignore', 'pipe'] });

        let ffErr = '';
        ff.stderr.on('data', (d) => { ffErr += d.toString(); });
        const ffDone = new Promise((res, rej) => {
          ff.once('error', rej);
          ff.once('exit', (code, signal) => {
            if (code === 0) res();
            else rej(new Error(`ffmpeg pipe exited ${code != null ? code : signal}: ${ffErr.trim()}`));
          });
        });

        let ffEnded = false;
        const finishFf = async ({ kill = false } = {}) => {
          if (ffEnded) {
            await ffDone.catch(() => {});
            return;
          }
          ffEnded = true;
          try {
            if (kill) ff.stdin.destroy();
            else ff.stdin.end();
          } catch {}
          if (kill && ff.exitCode === null && ff.signalCode === null) {
            let killer = null;
            try {
              ff.kill('SIGTERM');
              killer = setTimeout(() => {
                try { ff.kill('SIGKILL'); } catch {}
              }, 1000);
              killer.unref?.();
            } catch {}
            await ffDone.catch(() => {});
            if (killer) clearTimeout(killer);
            return;
          }
          await ffDone.catch(() => {});
        };

        const captureFrameOnPage = async (workerPage, tt, cacheState, frameIndex) => {
          const allowDedup = Boolean(useDedup && cacheState.lastJpg != null);
          const needsCapture = await workerPage.eval(`(async () => {
            if (window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.pause === "function") Ink._activeCtrl.pause();
            window.__ink.seek(${Number(tt)});
            const root = document.getElementById('stage-root');
            const fp = window.__inkDomFingerprint(root);
            const prev = window.__inkRenderPrevParts;
            const matchesPrev = Boolean(fp.canDedup && prev && window.__inkDomFingerprintsEqual(prev, fp.parts));
            if (${allowDedup} && matchesPrev) return false;
            window.__inkRenderPrevParts = (${useDedup} && fp.canDedup) ? fp.parts : null;
            if (window.__ink && window.__ink.frameReady) await window.__ink.frameReady;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
            return true;
          })()`, { timeoutMs: 120000 });
          cacheState.lastFrameIndex = frameIndex;
          if (!needsCapture && allowDedup && cacheState.lastJpg != null) {
            dedupStats.reused++;
            return cacheState.lastJpg;
          }
          const jpg = await workerPage.jpeg({ skipRaf: true, quality: 92, timeoutMs: 120000 });
          cacheState.lastJpg = useDedup ? jpg : null;
          dedupStats.captured++;
          return jpg;
        };

        if (plan.workers <= 1) {
          ff.stdin.on('error', () => {});
          const cacheState = { lastJpg: null, lastFrameIndex: -1 };
          try {
            for (let f = 0; f < totalFrames; f++) {
              const tt = f / fps;
              const jpg = await captureFrameOnPage(page, tt, cacheState, f);
              if (!ff.stdin.write(jpg)) {
                await new Promise((r) => {
                  const onDone = () => {
                    ff.stdin.off('drain', onDone);
                    ff.stdin.off('close', onDone);
                    ff.stdin.off('error', onDone);
                    r();
                  };
                  ff.stdin.on('drain', onDone);
                  ff.stdin.on('close', onDone);
                  ff.stdin.on('error', onDone);
                });
              }
            }
            if (page.errors.length > 0) {
              await finishFf({ kill: true });
              throw new Error(`Console/page errors during video render: ${page.errors.join('; ')}`);
            }
            ffEnded = true;
            ff.stdin.end();
            await ffDone;
            workersUsed = 1;
          } catch (err) {
            await finishFf({ kill: true });
            throw err;
          }
        } else {
          let nextBatchStart = 0;
          let nextWriteFrame = 0;
          let bufferedBytes = 0;
          const pendingFrames = new Map();
          const maxBufferedFrames = Math.max(RENDER_MAX_BUFFERED_FRAMES_MIN, plan.workers * plan.batchSize * 2);
          const maxBufferedBytes = RENDER_MAX_BUFFERED_BYTES;
          let aborted = false;
          let abortError = null;
          let lastShedAtMs = 0;
          let writerWake = null;
          const producerWaiters = new Set();

          const wakeWriter = () => {
            if (writerWake) {
              const w = writerWake;
              writerWake = null;
              w();
            }
          };

          const wakeProducers = () => {
            for (const w of Array.from(producerWaiters)) {
              producerWaiters.delete(w);
              w();
            }
          };

          const abortAll = (err) => {
            if (!abortError && err) abortError = err;
            if (aborted) return;
            aborted = true;
            wakeWriter();
            wakeProducers();
            try { ff.stdin.destroy(); } catch {}
            try {
              if (ff.exitCode === null && ff.signalCode === null) ff.kill('SIGTERM');
            } catch {}
          };

          ff.stdin.on('error', (err) => {
            if (!aborted && !ffEnded) abortAll(new Error(`ffmpeg stdin error: ${err.message}`));
          });
          ffDone.catch((err) => {
            if (!aborted) abortAll(err);
          });

          const writeToFfmpeg = (chunk) => new Promise((resolve, reject) => {
            if (aborted) {
              reject(abortError || new Error('Render aborted'));
              return;
            }
            let ok;
            try {
              ok = ff.stdin.write(chunk);
            } catch (err) {
              reject(err);
              return;
            }
            if (ok) {
              resolve();
              return;
            }
            const cleanup = () => {
              ff.stdin.off('drain', onDrain);
              ff.stdin.off('close', onClose);
              ff.stdin.off('error', onErr);
            };
            const onDrain = () => { cleanup(); resolve(); };
            const onClose = () => { cleanup(); reject(abortError || new Error('ffmpeg stdin closed unexpectedly')); };
            const onErr = (err) => { cleanup(); reject(err); };
            ff.stdin.on('drain', onDrain);
            ff.stdin.on('close', onClose);
            ff.stdin.on('error', onErr);
          });

          const writerLoop = (async () => {
            try {
              while (nextWriteFrame < totalFrames && !aborted) {
                if (!pendingFrames.has(nextWriteFrame)) {
                  await new Promise((resolve) => {
                    if (pendingFrames.has(nextWriteFrame) || aborted) {
                      resolve();
                      return;
                    }
                    writerWake = resolve;
                  });
                  continue;
                }
                const jpg = pendingFrames.get(nextWriteFrame);
                pendingFrames.delete(nextWriteFrame);
                bufferedBytes = Math.max(0, bufferedBytes - jpg.length);
                nextWriteFrame++;
                wakeProducers();
                await writeToFfmpeg(jpg);
              }
            } catch (err) {
              abortAll(err);
              throw err;
            }
          })();

          const waitForBufferSpace = async (frameIndex) => {
            while (
              !aborted
              && frameIndex > nextWriteFrame
              && (pendingFrames.size >= maxBufferedFrames || bufferedBytes >= maxBufferedBytes)
            ) {
              await new Promise((resolve) => {
                if (
                  aborted
                  || frameIndex <= nextWriteFrame
                  || (pendingFrames.size < maxBufferedFrames && bufferedBytes < maxBufferedBytes)
                ) {
                  resolve();
                  return;
                }
                producerWaiters.add(resolve);
              });
            }
          };

          const claimNextBatch = (workerId) => {
            if (aborted || nextBatchStart >= totalFrames) return null;
            if (workerId > 0) {
              const liveMb = readLinuxMemAvailableMb();
              const now = Date.now();
              if (
                liveMb != null
                && liveMb < RENDER_RAM_FLOOR_MB + RENDER_RUNTIME_SHED_HEADROOM_MB
                && (now - lastShedAtMs) >= 2000
              ) {
                lastShedAtMs = now;
                return null;
              }
            }
            const start = nextBatchStart;
            const end = Math.min(totalFrames, start + plan.batchSize);
            nextBatchStart = end;
            return { start, end };
          };

          const runWorkerOnPage = async (workerId, workerPage) => {
            let renderedCount = 0;
            const cacheState = { lastJpg: null, lastFrameIndex: -1 };
            while (!aborted) {
              const batch = claimNextBatch(workerId);
              if (!batch) break;
              if (!isBatchContiguous(batch.start, cacheState)) {
                cacheState.lastJpg = null;
                cacheState.lastFrameIndex = -1;
                await workerPage.eval('window.__inkRenderPrevParts = null; true', { timeoutMs: 120000 });
              }
              for (let f = batch.start; f < batch.end; f++) {
                if (aborted) break;
                await waitForBufferSpace(f);
                if (aborted) break;
                const tt = f / fps;
                const jpg = await captureFrameOnPage(workerPage, tt, cacheState, f);
                if (workerPage.errors.length > 0) {
                  const err = new Error(`Console/page errors during video render (worker ${workerId}): ${workerPage.errors.join('; ')}`);
                  abortAll(err);
                  throw err;
                }
                if (aborted) break;
                pendingFrames.set(f, jpg);
                bufferedBytes += jpg.length;
                renderedCount++;
                wakeWriter();
              }
            }
            if (workerPage.errors.length > 0) {
              const err = new Error(`Console/page errors during video render (worker ${workerId}): ${workerPage.errors.join('; ')}`);
              abortAll(err);
              throw err;
            }
            return renderedCount > 0;
          };

          const runExtraWorker = async (workerId) => {
            if (aborted || nextBatchStart >= totalFrames) return false;
            const liveMb = readLinuxMemAvailableMb();
            if (liveMb != null && liveMb < RENDER_RAM_FLOOR_MB + workerId * RENDER_PER_WORKER_RAM_MB) {
              return false;
            }
            try {
              return await withBrowser(async (extraBrowser) => {
                if (aborted || nextBatchStart >= totalFrames) return false;
                const extraPage = await extraBrowser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: 120000 });
                try {
                  return await runWorkerOnPage(workerId, extraPage);
                } finally {
                  await extraPage.close();
                }
              }, {
                cdpTimeoutMs: 120000,
                maxBrowsers: effectiveLockMax,
                lockTimeoutMs: RENDER_EXTRA_LOCK_TIMEOUT_MS,
              });
            } catch (err) {
              if (!aborted && /Timed out waiting for Chrome browser lock slot/i.test(String(err?.message || ''))) {
                return false;
              }
              abortAll(err);
              throw err;
            }
          };

          const workerPromises = [
            runWorkerOnPage(0, page).catch((err) => {
              abortAll(err);
              throw err;
            }),
          ];
          for (let w = 1; w < plan.workers; w++) {
            workerPromises.push(runExtraWorker(w));
          }

          const settled = await Promise.allSettled([...workerPromises, writerLoop]);
          const workerSettled = settled.slice(0, workerPromises.length);
          const firstRejected = settled.find((s) => s.status === 'rejected');
          if (aborted || firstRejected) {
            await finishFf({ kill: true });
            throw abortError || firstRejected?.reason || new Error('Parallel video render failed');
          }
          if (nextWriteFrame !== totalFrames) {
            await finishFf({ kill: true });
            throw new Error(`Parallel video render frame mismatch: wrote ${nextWriteFrame} of ${totalFrames} frames`);
          }
          workersUsed = Math.max(1, workerSettled.filter((s) => s.status === 'fulfilled' && s.value === true).length);
          ffEnded = true;
          ff.stdin.end();
          await ffDone;
        }
      } finally {
        await page.close();
      }
    }, { cdpTimeoutMs: 120000, maxBrowsers: initialLockMax });

    let wavToMux = audioWavPath;
    const isSilent = !wavToMux || !fs.existsSync(wavToMux);
    if (isSilent) {
      wavToMux = path.join(tmpDir, 'silent.wav');
      const silence = createSilenceSamples(Math.max(0.5, dur), 48000);
      fs.writeFileSync(wavToMux, encodeWav(silence, 48000));
    }

    let cap = computeVideoBitrateCap(dur);
    let bytes = runFfmpegEncodeFromRaw({ rawVideoPath, audioWavPath: wavToMux, outPath, durSec: dur, cap, isSilent });
    for (let attempt = 1; bytes > VIDEO_MAX_BYTES && attempt <= 3; attempt++) {
      cap = tightenBitrateCap(dur, attempt);
      bytes = runFfmpegEncodeFromRaw({ rawVideoPath, audioWavPath: wavToMux, outPath, durSec: dur, cap, isSilent });
    }
    if (bytes > VIDEO_MAX_BYTES) {
      throw new Error(`Encoded MP4 (${bytes} bytes) still exceeds 19.8 MB cap (${VIDEO_MAX_BYTES} bytes)`);
    }

    return {
      outPath,
      durSec: dur,
      totalFrames,
      fps,
      bytes,
      cap,
      workersUsed,
      dedupStats,
    };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
}

function resolveSiblingRenderScript(envKey, scriptName, env = process.env) {
  const override = env && env[envKey] != null ? String(env[envKey]).trim() : '';
  if (override) {
    const abs = path.resolve(override);
    return fs.existsSync(abs) && fs.statSync(abs).isFile() ? abs : null;
  }
  const candidates = [
    path.resolve(ROOT, '../viz-vid/tools', scriptName),
    path.resolve(ROOT, '../../viz-vid/tools', scriptName),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

/** Resolve viz-vid Cloud Run dispatcher (`INKPRESS_CLOUD_RENDER_SCRIPT` or sibling `viz-vid/tools/render-cloud.mjs`). */
export function resolveCloudRenderScript(env = process.env) {
  return resolveSiblingRenderScript('INKPRESS_CLOUD_RENDER_SCRIPT', 'render-cloud.mjs', env);
}

/** Resolve viz-vid Colab dispatcher (`INKPRESS_COLAB_RENDER_SCRIPT` or sibling `viz-vid/tools/render-colab.mjs`). */
export function resolveColabRenderScript(env = process.env) {
  return resolveSiblingRenderScript('INKPRESS_COLAB_RENDER_SCRIPT', 'render-colab.mjs', env);
}

let videoStageVmCtx = null;
function loadVideoStageVm() {
  if (videoStageVmCtx) return videoStageVmCtx;
  const ctx = vm.createContext({
    Ink: {},
    console: { warn() {}, log() {}, error() {} },
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine', 'video-stage.js'), 'utf8'), ctx, {
    filename: 'engine/video-stage.js',
  });
  videoStageVmCtx = ctx;
  return ctx;
}

function computeEpisodeTimelineMeta(episode, cues = null, sceneId = null) {
  try {
    const ctx = loadVideoStageVm();
    const tl = ctx.Ink.video.compileTimeline(episode, cues || null, { sceneId: sceneId || null });
    const durSec = Math.max(0.5, Number(tl?.dur) || 0.5);
    const chapters = Array.isArray(tl?.sceneRanges)
      ? tl.sceneRanges.map((s) => ({ id: s.id, start: s.start, end: s.end }))
      : [];
    return { durSec, chapters };
  } catch {
    const allScenes = Array.isArray(episode?.scenes)
      ? episode.scenes
      : (Array.isArray(episode?.beats) ? [{ id: episode.id || 's01', beats: episode.beats }] : []);
    const scenes = sceneId ? allScenes.filter((sc) => sc && sc.id === sceneId) : allScenes;
    let cursor = 0;
    const chapters = [];
    for (let si = 0; si < scenes.length; si++) {
      const sc = scenes[si];
      const scId = sc?.id || `s${String(si + 1).padStart(2, '0')}`;
      const scStart = cursor;
      const beats = Array.isArray(sc?.beats) ? sc.beats : [];
      for (let bi = 0; bi < beats.length; bi++) {
        const b = beats[bi];
        const bId = String((b && b.id) || `${scId}.b${bi + 1}`);
        const d = Number(cues?.beats?.[bId]?.durSec ?? b?.durSec ?? b?.dur ?? 4.0);
        cursor += Number.isFinite(d) && d > 0 ? d : 4.0;
      }
      chapters.push({ id: scId, start: Number(scStart.toFixed(4)), end: Number(cursor.toFixed(4)) });
    }
    return { durSec: Math.max(0.5, Number(cursor.toFixed(4))), chapters };
  }
}

/**
 * Stage an isolated temporary project folder (`stage.html` outside `out/` + `timings.json` + silent `audio.wav` if needed)
 * compatible with `viz-vid/tools/render-cloud.mjs` and `packProjectBundle()`.
 */
export function stageCloudRenderDir({
  episode,
  assetsSrc,
  cues = null,
  numbers = {},
  sceneId = null,
  look = 'plate',
  pal = 'rose',
  fps = 30,
  audioWavPath = null,
} = {}) {
  const effFps = Math.max(1, Number(fps) || 30);
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-cloud-stage-'));
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try { fs.rmSync(stageDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  };

  try {
    const stageHtmlPath = path.join(stageDir, 'stage.html');
    fs.writeFileSync(stageHtmlPath, buildVideoStageHtml({
      episode,
      assetsSrc,
      cues,
      numbers,
      sceneId,
      look,
      pal,
      fps: effFps,
    }), 'utf8');

    const { durSec, chapters } = computeEpisodeTimelineMeta(episode, cues, sceneId);
    const totalFrames = computeTotalFrames(durSec, effFps);

    let resolvedAudioPath = audioWavPath ? path.resolve(audioWavPath) : null;
    let generatedSilentAudio = false;
    if (!resolvedAudioPath || !fs.existsSync(resolvedAudioPath)) {
      resolvedAudioPath = path.join(stageDir, 'audio.wav');
      const silence = createSilenceSamples(Math.max(0.5, durSec), 48000);
      fs.writeFileSync(resolvedAudioPath, encodeWav(silence, 48000));
      generatedSilentAudio = true;
    }

    const timings = {
      draft: false,
      fps: effFps,
      duration: durSec,
      totalFrames,
      audio: { path: 'audio.wav' },
      chapters,
    };
    const timingsPath = path.join(stageDir, 'timings.json');
    fs.writeFileSync(timingsPath, JSON.stringify(timings, null, 2) + '\n', 'utf8');

    return {
      stageDir,
      stageHtmlPath,
      timingsPath,
      timings,
      audioWavPath: resolvedAudioPath,
      generatedSilentAudio,
      durSec,
      totalFrames,
      fps: effFps,
      chapters,
      cleanup,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}

function runNodeScriptCapture(scriptPath, args, env = process.env) {
  return new Promise((resolve) => {
    const child = cp.spawn(process.execPath, [scriptPath, ...args], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (error) => resolve({ code: null, signal: null, stdout, stderr, error }));
    child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr, error: null }));
  });
}

/** Offload rendering + muxing to Cloud Run / Colab with clean fallback ladder to `renderFramesAndMux`. */
export async function renderFramesViaCloud({
  episode,
  assetsSrc,
  cues = null,
  numbers = {},
  sceneId = null,
  look = 'plate',
  pal = 'rose',
  fps = 30,
  audioWavPath = null,
  outPath,
  workers = null,
  dedup = true,
  tasks = null,
  taskTimeout = null,
  cloudFormat = 'png',
  cloudWorkers = 4,
  dryRun = false,
  renderMode = 'cloud',
  env = process.env,
  localFallback = renderFramesAndMux,
} = {}) {
  const mode = String(renderMode || 'cloud').toLowerCase();
  if (!['cloud', 'colab', 'auto'].includes(mode)) {
    throw new Error(`Invalid cloud render mode ${JSON.stringify(renderMode)} (expected cloud|colab|auto)`);
  }
  const effFormat = String(cloudFormat || 'png').toLowerCase();
  if (!ALLOWED_CLOUD_FORMATS.includes(effFormat)) {
    throw new Error(`Invalid --cloud-format ${JSON.stringify(cloudFormat)} (expected png|jpeg)`);
  }
  const effCloudWorkers = cloudWorkers != null && String(cloudWorkers).trim() !== '' ? Number(cloudWorkers) : 4;
  if (!Number.isInteger(effCloudWorkers) || effCloudWorkers < 1 || effCloudWorkers > 16) {
    throw new Error(`Invalid --cloud-workers ${JSON.stringify(cloudWorkers)} (expected integer 1..16)`);
  }
  if (!outPath) throw new Error('outPath is required for renderFramesViaCloud');
  const effFps = Math.max(1, Number(fps) || 30);
  const absOutPath = path.resolve(outPath);

  const buildRemoteArgs = (backend, staged) => {
    const args = [
      '--project', staged.stageDir,
      '--stage', 'stage.html',
      '--audio', staged.audioWavPath,
      '--out', absOutPath,
      '--fps', String(staged.fps),
      '--format', effFormat,
      '--target-bytes', String(CLOUD_TARGET_BYTES),
      '--workers', String(effCloudWorkers),
    ];
    if (backend === 'cloud') {
      if (tasks != null && String(tasks).trim() !== '') {
        args.push('--tasks', String(tasks).trim());
      }
      if (taskTimeout != null && String(taskTimeout).trim() !== '') {
        args.push('--task-timeout', String(taskTimeout).trim());
      }
    }
    if (dedup === false) {
      args.push('--stage-query', 'dedup=0');
    }
    if (dryRun) {
      args.push('--dry-run');
    }
    return args;
  };

  let fallbackReason = null;
  const staged = stageCloudRenderDir({
    episode,
    assetsSrc,
    cues,
    numbers,
    sceneId,
    look,
    pal,
    fps: effFps,
    audioWavPath,
  });

  try {
    const tryBackend = async (backend, scriptPath) => {
      const label = backend === 'cloud' ? 'Cloud Run' : 'Colab';
      if (!scriptPath) {
        return { ok: false, kind: 'missing', reason: `${label} render script not found` };
      }
      const run = await runNodeScriptCapture(scriptPath, buildRemoteArgs(backend, staged), env);
      if (run.error) {
        return { ok: false, kind: 'error', reason: `${label} render spawn failed: ${run.error.message}`, run };
      }
      if (run.code === 0) {
        return { ok: true, backend, run };
      }
      if (run.code === 2) {
        return { ok: false, kind: 'unconfigured', reason: `${label} render not configured (exit 2)`, run };
      }
      const detail = (run.stderr || run.stdout || '').trim();
      return {
        ok: false,
        kind: 'error',
        reason: `${label} render exited ${run.code != null ? `with code ${run.code}` : `by signal ${run.signal}`}${detail ? `: ${detail}` : ''}`,
        run,
      };
    };

    const finishSuccess = (attempt) => {
      const { backend, run } = attempt;
      if (dryRun) {
        return {
          outPath: absOutPath,
          durSec: staged.durSec,
          totalFrames: staged.totalFrames,
          fps: staged.fps,
          bytes: 0,
          dryRun: true,
          stdout: run.stdout,
          renderBackend: backend,
        };
      }
      if (!fs.existsSync(absOutPath)) {
        throw new Error(`${backend} render exited 0 without creating ${absOutPath}`);
      }
      const bytes = fs.statSync(absOutPath).size;
      if (bytes <= 0 || bytes > VIDEO_MAX_BYTES) {
        throw new Error(`${backend} render output size (${bytes} bytes) out of range (1..${VIDEO_MAX_BYTES})`);
      }
      return {
        outPath: absOutPath,
        durSec: staged.durSec,
        totalFrames: staged.totalFrames,
        fps: staged.fps,
        bytes,
        stdout: run.stdout,
        renderBackend: backend,
      };
    };

    if (mode === 'cloud' || mode === 'colab') {
      const scriptPath = mode === 'cloud' ? resolveCloudRenderScript(env) : resolveColabRenderScript(env);
      const attempt = await tryBackend(mode, scriptPath);
      if (attempt.ok) return finishSuccess(attempt);
      if (dryRun || attempt.kind === 'error') {
        throw new Error(attempt.reason);
      }
      fallbackReason = attempt.reason;
    } else {
      const cloudAttempt = await tryBackend('cloud', resolveCloudRenderScript(env));
      if (cloudAttempt.ok) return finishSuccess(cloudAttempt);
      process.stderr.write(`[ink-video] WARN ${cloudAttempt.reason}; checking Colab fallback\n`);

      const colabAttempt = await tryBackend('colab', resolveColabRenderScript(env));
      if (colabAttempt.ok) return finishSuccess(colabAttempt);
      if (dryRun) {
        throw new Error(`${cloudAttempt.reason}; ${colabAttempt.reason}`);
      }
      fallbackReason = `${cloudAttempt.reason}; ${colabAttempt.reason}`;
    }
  } finally {
    staged.cleanup();
  }

  process.stderr.write(`[ink-video] WARN ${fallbackReason}; falling back to local renderer\n`);
  const localRes = await localFallback({
    episode,
    assetsSrc,
    cues,
    numbers,
    sceneId,
    look,
    pal,
    fps: effFps,
    audioWavPath,
    outPath: absOutPath,
    workers,
    dedup,
  });
  return {
    ...localRes,
    renderBackend: 'local',
    fallbackReason,
  };
}

function toBoolFlag(val) {
  return val === true || val === 'true' || val === '1';
}

function resolveRenderMode(opts = {}) {
  const raw = opts.renderMode ?? opts.render;
  if (raw != null && String(raw).trim() !== '') {
    const mode = String(raw).trim().toLowerCase();
    if (!ALLOWED_RENDER_MODES.includes(mode)) {
      throw new Error(`Invalid --render ${JSON.stringify(raw)} (expected ${ALLOWED_RENDER_MODES.join('|')})`);
    }
    return mode;
  }
  return toBoolFlag(opts.cloud) ? 'cloud' : 'local';
}

async function dispatchRenderTarget(params, opts = {}) {
  const renderMode = resolveRenderMode(opts);
  const dedup = opts.dedup !== undefined ? Boolean(opts.dedup) : !toBoolFlag(opts.noDedup ?? opts['no-dedup']);
  if (renderMode === 'local') {
    if (toBoolFlag(opts.dryRun ?? opts['dry-run'])) {
      throw new Error('--dry-run requires --cloud or --render cloud|colab|auto');
    }
    const localRes = await renderFramesAndMux({ ...params, dedup });
    return { ...localRes, renderBackend: 'local' };
  }
  return renderFramesViaCloud({
    ...params,
    dedup,
    renderMode,
    tasks: opts.tasks,
    taskTimeout: opts.taskTimeout ?? opts['task-timeout'],
    cloudFormat: opts.cloudFormat ?? opts['cloud-format'] ?? 'png',
    cloudWorkers: opts.cloudWorkers ?? opts['cloud-workers'] ?? 4,
    dryRun: toBoolFlag(opts.dryRun ?? opts['dry-run']),
    env: opts.env || process.env,
  });
}

/** Render Stop 2 first `--first N` scene(s) or `--scene <id>` preview clip into `out/clip.mp4`. */
export async function buildVideoClip(epInput, opts = {}) {
  const bundle = readEpisodeBundle(epInput);
  const profile = loadProfile();
  const look = opts.look || profile.look || 'plate';
  const pal = opts.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
  if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);

  const fps = Math.max(1, Number(opts.fps) || 30);
  const firstN = Math.max(1, Number(opts.first) || 1);
  const scenes = Array.isArray(bundle.episode.scenes) ? bundle.episode.scenes : [];
  if (scenes.length === 0) throw new Error('Episode contains no scenes');

  let subsetScenes;
  if (opts.scene) {
    const found = scenes.find((s) => s && s.id === opts.scene);
    if (!found) throw new Error(`Scene ${JSON.stringify(opts.scene)} not found in episode.json`);
    subsetScenes = [found];
  } else {
    subsetScenes = scenes.slice(0, firstN);
  }

  const subsetEpisode = { ...bundle.episode, scenes: subsetScenes };
  const outPath = opts.out ? path.resolve(opts.out) : path.join(bundle.epDir, 'out', 'clip.mp4');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-clip-wav-'));
  try {
    let audioWavPath = null;
    const epWav = path.join(bundle.epDir, 'narration', 'episode.wav');
    if (!opts.draft && fs.existsSync(epWav) && bundle.cues && bundle.cues.scenes) {
      const startSec = Number(bundle.cues.scenes[subsetScenes[0].id]?.startSec ?? 0);
      const lastSceneId = subsetScenes[subsetScenes.length - 1].id;
      const endSec = Number(bundle.cues.scenes[lastSceneId]?.endSec ?? bundle.cues.totalDurSec ?? 0);
      if (endSec > startSec) {
        const { samples, sampleRate } = readWav(epWav);
        const s0 = Math.max(0, Math.min(samples.length, Math.round(startSec * sampleRate)));
        const s1 = Math.max(s0 + 1, Math.min(samples.length, Math.round(endSec * sampleRate)));
        audioWavPath = path.join(tmpDir, 'clip.wav');
        fs.writeFileSync(audioWavPath, encodeWav(samples.subarray(s0, s1), sampleRate));
      }
    } else if (!opts.draft && !fs.existsSync(epWav)) {
      throw new Error(`narration/episode.wav not found in ${bundle.epDir} | fix: run \`ink video narrate\` first or pass --draft`);
    }

    const res = await dispatchRenderTarget({
      episode: subsetEpisode,
      assetsSrc: bundle.assetsSrc,
      cues: opts.draft ? null : bundle.cues,
      numbers: bundle.numbers,
      sceneId: null,
      look,
      pal,
      fps,
      audioWavPath,
      outPath,
      workers: opts.workers,
    }, opts);

    return { epDir: bundle.epDir, ...res };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
}

/** Render full episode MP4 (`<= 19.8 MB`) + clean `out/captions.vtt`, enforcing Gate 6 unless `--draft` or `--skip-audit`. */
export async function buildVideoMp4(epInput, opts = {}) {
  const bundle = readEpisodeBundle(epInput);
  if (!opts.draft && !opts.skipAudit) {
    const g6 = validateGate6Audit(bundle.epDir);
    if (!g6.ok) {
      const msg = g6.fails.map((f) => `FAIL ${f.field} | ${f.msg} | fix: ${f.fix}`).join('\n');
      const err = new Error(`Gate 6 audit required before building final video:\n${msg}`);
      err.gate6 = g6;
      throw err;
    }
  }

  const profile = loadProfile();
  const look = opts.look || profile.look || 'plate';
  const pal = opts.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
  if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);

  const fps = Math.max(1, Number(opts.fps) || 30);
  const outPath = opts.out ? path.resolve(opts.out) : path.join(bundle.epDir, 'out', 'episode.mp4');
  const epWav = path.join(bundle.epDir, 'narration', 'episode.wav');
  if (!opts.draft && !fs.existsSync(epWav)) {
    throw new Error(`narration/episode.wav not found in ${bundle.epDir} | fix: run \`ink video narrate\` first or pass --draft`);
  }

  const res = await dispatchRenderTarget({
    episode: bundle.episode,
    assetsSrc: bundle.assetsSrc,
    cues: opts.draft ? null : bundle.cues,
    numbers: bundle.numbers,
    sceneId: opts.scene || null,
    look,
    pal,
    fps,
    audioWavPath: opts.draft ? null : epWav,
    outPath,
    workers: opts.workers,
  }, opts);

  if (res.dryRun) {
    return {
      epDir: bundle.epDir,
      captionsPath: null,
      ...res,
    };
  }

  // Ensure clean captions.vtt exists alongside out/episode.mp4
  const vttOutPath = path.join(path.dirname(outPath), 'captions.vtt');
  const existingVtt = [vttOutPath, path.join(bundle.epDir, 'out', 'captions.vtt'), path.join(bundle.epDir, 'captions.vtt')].find((p) => fs.existsSync(p));
  if (existingVtt && existingVtt !== vttOutPath) {
    fs.copyFileSync(existingVtt, vttOutPath);
  } else if (!existingVtt && bundle.cues && Array.isArray(bundle.cues.beatList)) {
    const vttCues = bundle.cues.beatList
      .filter((b) => b && b.sayPlain)
      .map((b) => ({
        startSec: Number(b.voiceStartSec ?? b.beatStartSec ?? 0),
        endSec: Number(b.voiceEndSec ?? b.beatEndSec ?? 0),
        sayPlain: stripPauseTags(b.sayPlain),
        text: stripPauseTags(b.sayPlain),
      }));
    writeAtomic(vttOutPath, formatVtt(vttCues));
  }

  return {
    epDir: bundle.epDir,
    captionsPath: fs.existsSync(vttOutPath) ? vttOutPath : null,
    ...res,
  };
}

function buildClassAudioClipsMap(epDir, episode, cues) {
  if (!cues || !cues.beats) return null;
  const out = {};
  let count = 0;

  const attachClip = (key, beatId) => {
    const bc = cues.beats[beatId];
    if (!bc) return;
    const wavPath = path.join(epDir, 'narration', 'clips', `${beatId}.wav`);
    if (!fs.existsSync(wavPath)) return;
    const { samples, sampleRate } = readWav(wavPath);
    if (!samples.length) return;
    const dataUri = wavSamplesToMp3DataUri(samples, sampleRate, '64k');
    out[key] = {
      src: dataUri,
      durSec: Number(bc.clipDurSec ?? (samples.length / sampleRate)),
      clauses: Array.isArray(bc.clauses) ? bc.clauses : [],
    };
    count++;
  };

  for (const beatId of Object.keys(cues.beats)) {
    attachClip(beatId, beatId);
  }
  return count > 0 ? out : null;
}

function hasTemplate(str) {
  if (typeof str !== 'string' || str.indexOf('{') === -1) return false;
  if (/\{\{[^}]+\}\}/.test(str)) return true;
  const re = /\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    const before = str.slice(0, m.index);
    if (!/(?:\\[A-Za-z]+|[_^]|})$/.test(before)) return true;
  }
  return false;
}

/** Compile single-source `episode.json` + `assets.js` + `toy.mjs` + `cues.json` into self-contained offline `out/class.html`. */
export function buildVideoClass(epInput, opts = {}) {
  const bundle = readEpisodeBundle(epInput);
  const profile = loadProfile();
  const look = opts.look || profile.look || 'plate';
  const pal = opts.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
  if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);

  const outPath = opts.out ? path.resolve(opts.out) : path.join(bundle.epDir, 'out', 'class.html');
  const { fontsCss, katexCss, typeCss } = buildSharedHead({
    looks: [look],
    fontFamilies: CLASS_FONT_FAMILIES,
    includeTypeCss: true,
  });
  const classCss = inlineCssFile(path.join(ROOT, 'engine', 'class-shell.css'));
  const scriptsHtml = VIDEO_CLASS_SCRIPTS
    .map((rel) => `  <script>\n${readScriptSafe(rel)}\n  </script>`)
    .join('\n');

  const assetsBundle = bundleAssetsForBrowser(bundle.assetsSrc);
  const toyBundle = bundleToyForBrowser(bundle.toySrc, bundle.numbers);
  const audioClips = opts.draft ? null : buildClassAudioClipsMap(bundle.epDir, bundle.episode, bundle.cues);

  const boot = `(function () {
  'use strict';
  var EPISODE = ${escapeScriptBody(JSON.stringify(bundle.episode))};
  var CUES = ${escapeScriptBody(JSON.stringify(opts.draft ? null : bundle.cues))};
  var NUMBERS = ${escapeScriptBody(JSON.stringify(bundle.numbers || {}))};
  var AUDIO_CLIPS = ${escapeScriptBody(JSON.stringify(audioClips || null))};
  var LOOK = ${JSON.stringify(look)};
  var PAL = ${JSON.stringify(pal)};
  var ASSETS = window.__INK_VIDEO_ASSETS || {};
  var TOY = window.__INK_VIDEO_TOY || null;

  var q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  var palId = q.get('pal') || PAL;
  var lookId = q.get('look') || LOOK;

  var adapter = Ink.video.createClassAdapter(EPISODE, ASSETS, CUES, TOY, {
    look: lookId,
    pal: palId,
    numbers: NUMBERS,
  });

  var hasTemplate = ${hasTemplate.toString()};

  function asLiveFn(val) {
    if (typeof val !== 'string' || !hasTemplate(val)) return val;
    return function (c) { return Ink.video.interpolateString(val, c || adapter.getNumbers()); };
  }

  function asStaticStr(val) {
    if (typeof val !== 'string' || !hasTemplate(val)) return val;
    return Ink.video.interpolateString(val, adapter.getNumbers());
  }

  function bindFold(item) {
    if (!item || typeof item !== 'object') return asLiveFn(item);
    var copy = Object.assign({}, item);
    if (copy.title != null) copy.title = asStaticStr(copy.title);
    if (copy.q != null) copy.q = asStaticStr(copy.q);
    if (copy.body != null) copy.body = asLiveFn(copy.body);
    if (copy.say != null) copy.say = asLiveFn(copy.say);
    if (copy.tex != null) copy.tex = asStaticStr(copy.tex);
    return copy;
  }

  var cls = EPISODE.class || {};
  var knobs = Array.isArray(cls.knobs) ? cls.knobs : [];
  var initialKnobs = {};
  knobs.forEach(function (k) {
    if (k && k.id) initialKnobs[k.id] = k.value != null ? Number(k.value) : 0;
  });

  var rawMoves = Array.isArray(cls.moves) && cls.moves.length
    ? cls.moves
    : adapter.moves.map(function (m, idx) {
        var bt = adapter.timeline.beats[idx];
        return {
          id: m.id,
          fig: idx + 1,
          beatId: m.beatId || m.id,
          audioBeat: m.beatId || m.id,
          say: bt && bt.beat ? (bt.beat.narration || bt.beat.say || m.id) : m.id,
        };
      });

  var boundMoves = rawMoves.map(function (mv) {
    var copy = Object.assign({}, mv);
    if (copy.say != null) copy.say = asLiveFn(copy.say);
    if (Array.isArray(copy.clauses)) copy.clauses = copy.clauses.map(asLiveFn);
    if (copy.callout && typeof copy.callout === 'object') {
      copy.callout = Object.assign({}, copy.callout, {
        title: asStaticStr(copy.callout.title),
        text: asLiveFn(copy.callout.text),
        body: asLiveFn(copy.callout.body),
      });
    } else if (copy.callout != null) {
      copy.callout = asLiveFn(copy.callout);
    }
    if (copy.formulaOrigin != null) {
      copy.formulaOrigin = Array.isArray(copy.formulaOrigin)
        ? copy.formulaOrigin.map(bindFold)
        : bindFold(copy.formulaOrigin);
    }
    if (copy.more != null) {
      copy.more = Array.isArray(copy.more) ? copy.more.map(bindFold) : bindFold(copy.more);
    }
    if (copy.refresher != null) copy.refresher = bindFold(copy.refresher);
    if (copy.think && typeof copy.think === 'object') {
      copy.think = Object.assign({}, copy.think, {
        q: asLiveFn(copy.think.q),
        a: asLiveFn(copy.think.a),
      });
    }
    if (copy.eq != null) copy.eq = asLiveFn(copy.eq);
    return copy;
  });

  var rawL3 = cls.l3 ? Object.assign({}, cls.l3) : {};
  if (rawL3.answer) {
    rawL3.answer = typeof rawL3.answer === 'string'
      ? asLiveFn(rawL3.answer)
      : Object.assign({}, rawL3.answer, {
          title: asStaticStr(rawL3.answer.title),
          say: asLiveFn(rawL3.answer.say),
          text: asLiveFn(rawL3.answer.text),
          clauses: Array.isArray(rawL3.answer.clauses) ? rawL3.answer.clauses.map(asLiveFn) : rawL3.answer.clauses,
        });
  }
  if (Array.isArray(rawL3.refreshers)) {
    rawL3.refreshers = rawL3.refreshers.map(bindFold);
  }
  if (rawL3.worked) {
    var wSrc = Array.isArray(rawL3.worked) ? { rows: rawL3.worked } : Object.assign({}, rawL3.worked);
    if (wSrc.lead != null) wSrc.lead = asLiveFn(wSrc.lead);
    if (wSrc.formulaOrigin != null) wSrc.formulaOrigin = bindFold(wSrc.formulaOrigin);
    if (Array.isArray(wSrc.rows)) {
      wSrc.rows = wSrc.rows.map(function (r) {
        if (!r || typeof r !== 'object') return r;
        var row = Object.assign({}, r);
        if (row.pluggedTex != null) row.pluggedTex = asLiveFn(row.pluggedTex);
        if (row.formulaTex != null) row.formulaTex = asLiveFn(row.formulaTex);
        if (row.tex != null) row.tex = asLiveFn(row.tex);
        if (row.note != null) row.note = asLiveFn(row.note);
        if (row.result != null && row.format == null) {
          var resRaw = row.result;
          row.format = typeof resRaw === 'function'
            ? resRaw
            : function (c) { return Ink.video.interpolateString(String(resRaw), c || adapter.getNumbers()); };
        }
        return row;
      });
    }
    rawL3.worked = wSrc;
  }
  if (rawL3.breaks) {
    rawL3.breaks = typeof rawL3.breaks === 'string'
      ? asLiveFn(rawL3.breaks)
      : Object.assign({}, rawL3.breaks, {
          say: asLiveFn(rawL3.breaks.say),
          prose: asLiveFn(rawL3.breaks.prose),
          errata: Array.isArray(rawL3.breaks.errata)
            ? rawL3.breaks.errata.map(function (er) {
                return Object.assign({}, er, {
                  courseSays: asLiveFn(er.courseSays),
                  course: asLiveFn(er.course),
                  convention: asLiveFn(er.convention),
                  whatWeUse: asLiveFn(er.whatWeUse),
                  ours: asLiveFn(er.ours),
                });
              })
            : rawL3.breaks.errata,
        });
  }
  if (Array.isArray(rawL3.errata)) {
    rawL3.errata = rawL3.errata.map(function (er) {
      return Object.assign({}, er, {
        courseSays: asLiveFn(er.courseSays),
        course: asLiveFn(er.course),
        convention: asLiveFn(er.convention),
        whatWeUse: asLiveFn(er.whatWeUse),
        ours: asLiveFn(er.ours),
      });
    });
  }
  if (rawL3.doNotConfuse) {
    var dncSrc = Array.isArray(rawL3.doNotConfuse) ? { rows: rawL3.doNotConfuse } : Object.assign({}, rawL3.doNotConfuse);
    if (Array.isArray(dncSrc.rows)) {
      dncSrc.rows = dncSrc.rows.map(function (r) {
        if (Array.isArray(r)) return [asLiveFn(r[0]), asLiveFn(r[1])];
        return Object.assign({}, r, {
          this: asLiveFn(r.this),
          that: asLiveFn(r.that),
          left: asLiveFn(r.left),
          right: asLiveFn(r.right),
        });
      });
    }
    rawL3.doNotConfuse = dncSrc;
  }
  if (rawL3.examAngles) {
    var mapEx = function (ex) {
      return Object.assign({}, ex, { q: asLiveFn(ex.q), a: asLiveFn(ex.a) });
    };
    rawL3.examAngles = Array.isArray(rawL3.examAngles)
      ? rawL3.examAngles.map(mapEx)
      : Object.assign({}, rawL3.examAngles, {
          items: Array.isArray(rawL3.examAngles.items) ? rawL3.examAngles.items.map(mapEx) : [],
        });
  }
  if (rawL3.ruleSentence) {
    rawL3.ruleSentence = typeof rawL3.ruleSentence === 'string'
      ? asLiveFn(rawL3.ruleSentence)
      : Object.assign({}, rawL3.ruleSentence, {
          text: asLiveFn(rawL3.ruleSentence.text),
          say: asLiveFn(rawL3.ruleSentence.say),
          tex: asStaticStr(rawL3.ruleSentence.tex),
        });
  }
  if (Array.isArray(rawL3.symbolLedger)) {
    rawL3.symbolLedger = rawL3.symbolLedger.map(function (r) {
      if (Array.isArray(r)) return [asStaticStr(r[0]), asLiveFn(r[1]), asLiveFn(r[2]), asStaticStr(r[3]), r[4]];
      return Object.assign({}, r, {
        tex: asStaticStr(r.tex),
        sym: asStaticStr(r.sym),
        name: asLiveFn(r.name),
        meaning: asLiveFn(r.meaning),
        now: asLiveFn(r.now),
        value: asLiveFn(r.value),
        unit: asStaticStr(r.unit),
      });
    });
  }
  if (rawL3.readNext != null) rawL3.readNext = asLiveFn(rawL3.readNext);
  if (rawL3.provenance && typeof rawL3.provenance === 'object') {
    rawL3.provenance = Object.assign({}, rawL3.provenance, {
      claim: asLiveFn(rawL3.provenance.claim),
      evidence: asLiveFn(rawL3.provenance.evidence),
      uncertainty: asLiveFn(rawL3.provenance.uncertainty),
      unknown: asLiveFn(rawL3.provenance.unknown),
    });
  }
  rawL3.moves = boundMoves;

  var rawCover = cls.cover || {};
  var cover = {
    kick: asStaticStr(rawCover.kick || ('Part ' + ((EPISODE.meta && EPISODE.meta.part) || 1))),
    title: asStaticStr(rawCover.title || (EPISODE.meta && EPISODE.meta.title) || EPISODE.id || 'Lesson'),
    lead: asStaticStr(rawCover.lead || ''),
    legend: Array.isArray(rawCover.legend) ? rawCover.legend : null,
  };

  var shell = InkClassShell.mount({
    root: '#lesson',
    pal: palId,
    cover: cover,
    knobs: knobs,
    moves: boundMoves.length || adapter.moves.length || 1,
    audioClips: AUDIO_CLIPS,
    l3: rawL3,
    calc: function () { return adapter.getNumbers(); },
    onKnob: function (id, v) {
      var patch = {};
      patch[id] = v;
      adapter.setKnobs(patch);
    },
    onReset: function () {
      adapter.setKnobs(initialKnobs);
    },
    stage: adapter,
  });

  window.__inkVideoClass = { episode: EPISODE, adapter: adapter, shell: shell };
})();`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inkpress Class — ${escapeHtml(bundle.episode?.meta?.title || bundle.episode?.id || 'Episode')}</title>
  <style>
${fontsCss}
  </style>
  <style>
${katexCss}
  </style>${typeCss ? `\n  <style>\n${typeCss}\n  </style>` : ''}
  <style>
${classCss}
  </style>
${scriptsHtml}
  <script>
${assetsBundle}
  </script>
  <script>
${toyBundle}
  </script>
</head>
<body>
  <main id="lesson"></main>
  <script>
${escapeScriptBody(boot)}
  </script>
</body>
</html>
`;

  writeAtomic(outPath, html);
  return { epDir: bundle.epDir, outPath, hasAudio: Boolean(audioClips) };
}

function parseFlagsArray(argv) {
  const BOOL = new Set([
    'help', 'force', 'draft', 'adaptive-wpm', 'check-gate6', 'skip-audit',
    'json', 'compact', 'offline', 'visual', 'cloud', 'dry-run', 'no-dedup',
  ]);
  const MULTI = new Set([]);
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { flags.help = true; continue; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        const k = a.slice(2, eq);
        const v = a.slice(eq + 1);
        if (MULTI.has(k)) { (flags[k] ||= []).push(v); } else { flags[k] = v; }
        continue;
      }
      const k = a.slice(2);
      if (BOOL.has(k)) { flags[k] = true; continue; }
      if (i + 1 >= argv.length) throw new Error(`flag --${k} requires a value`);
      const v = argv[++i];
      if (MULTI.has(k)) { (flags[k] ||= []).push(v); } else { flags[k] = v; }
      continue;
    }
    pos.push(a);
  }
  return { pos, flags };
}

const VIDEO_USAGE = [
  'usage: ink video <init|lint|narrate|build|audit> ...',
  '  ink video init <slug> [--part 1] [--shape build-by-hand|follow-the-data|ground-up] [--style side-by-side|trace-one|break-first|zoom|build-and-break] [--out DIR] [--force]',
  '  ink video lint <ep-dir> [--draft] [--json] [--check-gate6]',
  '  ink video narrate <ep-dir> [--preset calm-tutor] [--engine kokoro] [--voice tutor] [--rate 0.92] [--adaptive-wpm] [--offline]',
  '  ink video build <ep-dir> --format stills|clip|video|class|all [--scene s01] [--first 1] [--workers N] [--cloud] [--render local|cloud|colab|auto] [--tasks N|auto] [--task-timeout DUR] [--cloud-format png|jpeg] [--cloud-workers N] [--dry-run] [--no-dedup] [--draft] [--skip-audit] [--look plate|poster] [--pal rose|night] [--out DIR|FILE]',
  '  ink video audit <ep-dir> [--check-gate6] [--json]',
].join('\n');

export async function runVideo(posOrArgv = [], maybeFlags = null) {
  let pos;
  let flags;
  if (maybeFlags && typeof maybeFlags === 'object' && !Array.isArray(maybeFlags)) {
    pos = posOrArgv;
    flags = maybeFlags;
  } else {
    ({ pos, flags } = parseFlagsArray(Array.isArray(posOrArgv) ? posOrArgv : []));
  }

  const [sub, ...rest] = pos;
  if (!sub || flags.help) {
    console.log(VIDEO_USAGE);
    return flags.help ? 0 : 1;
  }

  try {
    if (sub === 'init') {
      const slug = rest[0];
      const res = initVideoEpisode(slug, {
        part: flags.part,
        shape: flags.shape,
        style: flags.style,
        topic: flags.topic,
        out: flags.out,
        force: Boolean(flags.force),
      });
      console.log(`OK   video init ${relDisplay(res.epDir)} (episode.json + numbers.json)`);
      return 0;
    }

    if (sub === 'lint') {
      const staticExit = runVideoLint(rest[0], flags);
      if (!flags.visual) return staticExit;
      if (!rest[0]) return staticExit;
      const bundle = readEpisodeBundle(rest[0]);
      const profile = loadProfile();
      const look = flags.look || profile.look || 'plate';
      const pal = flags.pal || profile.pal || 'rose';
      const outDir = path.join(bundle.epDir, 'out');
      fs.mkdirSync(outDir, { recursive: true });
      const stageHtmlPath = path.join(outDir, 'stage.html');
      const stageHtml = buildVideoStageHtml({
        episode: bundle.episode,
        assetsSrc: bundle.assetsSrc,
        cues: flags.draft ? null : bundle.cues,
        numbers: bundle.numbers,
        sceneId: flags.scene || null,
        look,
        pal,
      });
      writeAtomic(stageHtmlPath, stageHtml);
      const visualRes = await withBrowser(async (browser) => {
        const page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: 120000 });
        try {
          return await runLint(page, {
            id: bundle.episode.meta?.id || path.basename(bundle.epDir),
            sample: 'keyframes',
            look,
            pal,
            comp: 'motion',
          });
        } finally {
          await page.close();
        }
      }, { cdpTimeoutMs: 120000 });
      if (flags.json || flags.compact) {
        console.log(flags.compact ? JSON.stringify(visualRes) : JSON.stringify(visualRes, null, 2));
      } else {
        const tag = visualRes.pass ? 'OK  ' : 'FAIL';
        const gf = visualRes.checks?.graphicFill != null ? ` graphicFill=${visualRes.checks.graphicFill}` : '';
        console.log(`${tag} visual lint ${relDisplay(stageHtmlPath)} (fails=${visualRes.fails.length}, warns=${visualRes.warns.length}${gf})`);
        for (const f of visualRes.fails) console.log(`FAIL ${f.check} | ${f.detail} | fix: ${f.fix}`);
        for (const w of visualRes.warns) console.log(`WARN ${w.check} | ${w.detail} | fix: ${w.fix}`);
      }
      return (staticExit === 0 && visualRes.pass) ? 0 : 1;
    }

    if (sub === 'narrate') {
      const epDir = rest[0];
      if (!epDir) {
        console.log('usage: ink video narrate <ep-dir> [--preset calm-tutor] [--engine kokoro] [--voice tutor] [--rate 0.92] [--adaptive-wpm]');
        return 1;
      }
      const res = await narrateVideoEpisode(epDir, {
        preset: flags.preset,
        engine: flags.engine,
        voice: flags.voice,
        rate: flags.rate,
        adaptiveWpm: flags['adaptive-wpm'] ? true : undefined,
        offline: Boolean(flags.offline),
      });
      for (const w of res.wpmWarnings || []) {
        console.log(`WARN ${w.beatId} | spokenWpm ${w.spokenWpm} > ${w.limit}`);
      }
      for (const f of res.wpmFailures || []) {
        console.log(`FAIL ${f.beatId} | spokenWpm ${f.spokenWpm} > ${f.limit}`);
      }
      console.log(`OK   video narrate ${relDisplay(res.epDir)} (${res.totalClauses} clauses, ${res.totalDurSec.toFixed(1)}s, ${res.engine}/${res.voice})`);
      return (res.wpmFailures && res.wpmFailures.length > 0) ? 1 : 0;
    }

    if (sub === 'audit') {
      const epDir = rest[0];
      if (!epDir) {
        console.log('usage: ink video audit <ep-dir> [--check-gate6] [--json]');
        return 1;
      }
      const res = auditVideoEpisode(epDir);
      if (flags.json || flags.compact) {
        console.log(flags.compact ? JSON.stringify(res) : JSON.stringify(res, null, 2));
      } else if (res.ok) {
        console.log(`OK   gate6 PASS (${res.checklist.map((c) => c.pillar).join(', ')})`);
      } else {
        for (const f of res.fails) {
          console.log(`FAIL ${f.field} | ${f.msg} | fix: ${f.fix}`);
        }
      }
      return res.ok ? 0 : 1;
    }

    if (sub === 'build') {
      const epDir = rest[0];
      const format = String(flags.format || '').toLowerCase();
      if (!epDir || !VIDEO_FORMATS.includes(format)) {
        console.log(`usage: ink video build <ep-dir> --format ${VIDEO_FORMATS.join('|')} [--scene s01] [--first 1] [--workers N] [--cloud] [--render local|cloud|colab|auto] [--tasks N|auto] [--task-timeout DUR] [--cloud-format png|jpeg] [--cloud-workers N] [--dry-run] [--no-dedup] [--draft] [--skip-audit] [--look plate|poster] [--pal rose|night] [--out DIR|FILE]`);
        return 1;
      }

      const draft = Boolean(flags.draft);
      const skipAudit = Boolean(flags['skip-audit'] || flags.skipAudit);

      // Gate 6 check first before expensive rendering for --format video or --format all
      if ((format === 'video' || format === 'all') && !draft && !skipAudit) {
        const g6 = validateGate6Audit(epDir);
        if (!g6.ok) {
          for (const f of g6.fails) console.log(`FAIL ${f.field} | ${f.msg} | fix: ${f.fix}`);
          return 1;
        }
      }

      const lintRes = lintVideoEpisode(epDir, { draft });
      if (!lintRes.ok) {
        for (const line of formatVideoLintLines(lintRes)) console.log(line);
        return 1;
      }
      for (const w of lintRes.warns) console.log(`WARN ${w.field} | ${w.msg} | fix: ${w.fix}`);

      const noDedup = toBoolFlag(flags['no-dedup'] || flags.noDedup);
      const common = {
        look: flags.look,
        pal: flags.pal,
        scene: flags.scene,
        first: flags.first,
        fps: flags.fps,
        workers: flags.workers,
        dedup: !noDedup,
        noDedup,
        cloud: toBoolFlag(flags.cloud),
        renderMode: flags.render,
        tasks: flags.tasks,
        taskTimeout: flags['task-timeout'] ?? flags.taskTimeout,
        cloudFormat: flags['cloud-format'] ?? flags.cloudFormat,
        cloudWorkers: flags['cloud-workers'] ?? flags.cloudWorkers,
        dryRun: toBoolFlag(flags['dry-run'] || flags.dryRun),
        draft,
        skipAudit,
        out: flags.out,
      };

      if (format === 'stills') {
        const r = await buildVideoStills(epDir, common);
        console.log(`OK   video stills ${relDisplay(r.stillsDir)} (${r.shots.length} beats + contact-sheet.png)`);
        return 0;
      }
      if (format === 'clip') {
        const r = await buildVideoClip(epDir, common);
        if (r.dryRun) {
          if (r.stdout && r.stdout.trim()) console.log(r.stdout.trim());
          console.log(`OK   video clip dry-run (${r.renderBackend}, ${r.totalFrames} frames @ ${r.fps} fps)`);
          return 0;
        }
        console.log(`OK   video clip ${relDisplay(r.outPath)} (${r.durSec.toFixed(1)}s, ${(r.bytes / (1024 * 1024)).toFixed(2)} MB)`);
        return 0;
      }
      if (format === 'video') {
        const r = await buildVideoMp4(epDir, common);
        if (r.dryRun) {
          if (r.stdout && r.stdout.trim()) console.log(r.stdout.trim());
          console.log(`OK   video mp4 dry-run (${r.renderBackend}, ${r.totalFrames} frames @ ${r.fps} fps)`);
          return 0;
        }
        console.log(`OK   video mp4 ${relDisplay(r.outPath)} (${r.durSec.toFixed(1)}s, ${(r.bytes / (1024 * 1024)).toFixed(2)} MB)`);
        return 0;
      }
      if (format === 'class') {
        const r = buildVideoClass(epDir, common);
        console.log(`OK   video class ${relDisplay(r.outPath)}${r.hasAudio ? ' (with audio)' : ''}`);
        return 0;
      }

      // format === 'all'
      const outDir = flags.out ? path.resolve(flags.out) : null;
      const vidRes = await buildVideoMp4(epDir, {
        ...common,
        out: outDir ? path.join(outDir, 'episode.mp4') : undefined,
      });
      if (vidRes.dryRun) {
        if (vidRes.stdout && vidRes.stdout.trim()) console.log(vidRes.stdout.trim());
        console.log(`OK   video all dry-run (${vidRes.renderBackend}, ${vidRes.totalFrames} frames @ ${vidRes.fps} fps)`);
        return 0;
      }
      const clsRes = buildVideoClass(epDir, {
        ...common,
        out: outDir ? path.join(outDir, 'class.html') : undefined,
      });
      console.log(`OK   video all ${relDisplay(vidRes.outPath)} (${(vidRes.bytes / (1024 * 1024)).toFixed(2)} MB) + ${relDisplay(clsRes.outPath)}`);
      return 0;
    }

    console.log(`unknown video subcommand ${JSON.stringify(sub)} | fix: ${VIDEO_USAGE.split('\n')[0]}`);
    return 1;
  } catch (err) {
    console.log(`FAIL video | ${err.message}`);
    return 1;
  }
}
