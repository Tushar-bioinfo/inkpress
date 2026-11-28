import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { acquireBrowserLock, defaultMaxBrowsers, withBrowser } from '../tools/chrome.mjs';
import { runLint } from '../tools/lint.mjs';
import { buildEpisodeNarration } from './audio.mjs';
import { wavSamplesToMp3DataUri } from './audio-engines.mjs';
import { createSilenceSamples, encodeWav, readWav } from './audio-sfx.mjs';
import { formatVtt, stripPauseTags } from './audio-text.mjs';
import { CLASS_FONT_FAMILIES, VIDEO_FONT_FAMILIES, buildSharedHead } from './bundle.mjs';
import { ALLOWED_LOOKS, ALLOWED_PALS, ROOT, loadProfile, loadTokensFast } from './kit.mjs';
import { formatVideoLintLines, formatVisualLintLines, lintVideoEpisode, resolveEpisodePaths, runVideoLint, validateGate6Audit } from './video-lint.mjs';

export const VIDEO_MAX_BYTES = 19_800_000;
export const CLOUD_TARGET_BYTES = 19_300_000;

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

function writeFileIfChanged(filePath, data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data ?? ''), 'utf8');
  try {
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.size === buf.length && Buffer.compare(fs.readFileSync(filePath), buf) === 0) {
        return false;
      }
    }
  } catch {}
  writeAtomic(filePath, buf);
  return true;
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
    { crf: 21, budgetMb: 18.0, audioKbps: 96, minVkbps: 150 },
    { crf: 24, budgetMb: 17.0, audioKbps: 96, minVkbps: 110 },
    { crf: 28, budgetMb: 16.0, audioKbps: 64, minVkbps: 80 },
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

function parsePointPauseOption(rawVal) {
  if (rawVal === undefined || rawVal === null) return undefined;
  if (typeof rawVal === 'boolean' || String(rawVal).trim() === '') {
    throw new Error(`Invalid --point-pause ${JSON.stringify(rawVal)} (expected finite positive seconds, e.g. 1.3)`);
  }
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`Invalid --point-pause ${JSON.stringify(rawVal)} (expected finite positive seconds, e.g. 1.3)`);
  }
  return num;
}

/** Validate an explicit `--rate` option (finite positive multiplier, e.g. `0.87`). */
export function parseRateOption(rawVal) {
  if (rawVal === undefined || rawVal === null) return undefined;
  if (typeof rawVal === 'boolean' || String(rawVal).trim() === '') {
    throw new Error(`Invalid --rate ${JSON.stringify(rawVal)} (expected finite positive number, e.g. 0.87)`);
  }
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`Invalid --rate ${JSON.stringify(rawVal)} (expected finite positive number, e.g. 0.87)`);
  }
  return num;
}

/** Parse a tri-state CLI boolean flag (`true|'true'|'1'` -> `true`, `false|'false'|'0'|null` -> `false`, `undefined` -> `undefined`). */
export function parseTriStateBoolFlag(rawVal, flagName = '--flag') {
  if (rawVal === undefined) return undefined;
  if (rawVal === true || rawVal === 1) return true;
  if (rawVal === false || rawVal === null || rawVal === 0) return false;
  if (typeof rawVal === 'string') {
    const norm = rawVal.trim().toLowerCase();
    if (norm === 'true' || norm === '1') return true;
    if (norm === 'false' || norm === '0') return false;
  }
  throw new Error(`Invalid ${flagName} ${JSON.stringify(rawVal)} (expected true|false|1|0)`);
}

function extractInitiallyVisibleByPart(assetsModule, sceneIds, numbers) {
  var result = { default: {}, byScene: {} };
  if (!assetsModule) return result;
  var extractFromRaw = function (raw, sid) {
    var map = {};
    if (!raw) return map;
    var obj = raw;
    try {
      var ctx = { numbers: numbers || {}, knobs: {}, t: 0, dark: false, pal: {}, sceneId: sid || null };
      if (typeof obj === 'function') obj = obj(ctx);
      else if (obj && typeof obj.build === 'function') obj = obj.build(ctx);
      else if (obj && typeof obj.createAssets === 'function') obj = obj.createAssets(ctx);
    } catch (_) {
      obj = null;
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return map;
    var parts = (obj.parts && typeof obj.parts === 'object' && !Array.isArray(obj.parts)) ? obj.parts : null;
    if (!parts) return map;
    var keys = Object.keys(parts);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      if (parts[id] && parts[id].initiallyVisible) map[id] = true;
    }
    return map;
  };
  var isObj = typeof assetsModule === 'object' && !Array.isArray(assetsModule);
  var isFnOrBuilder = typeof assetsModule === 'function'
    || (isObj && (typeof assetsModule.build === 'function' || typeof assetsModule.createAssets === 'function'));
  var hasTopParts = Boolean(isObj && assetsModule.parts && typeof assetsModule.parts === 'object' && !Array.isArray(assetsModule.parts));
  result.default = (isFnOrBuilder || hasTopParts) ? extractFromRaw(assetsModule, null) : {};
  var sids = Array.isArray(sceneIds) ? sceneIds : [];
  for (var si = 0; si < sids.length; si++) {
    var sid = sids[si];
    if (!sid) continue;
    if (isObj && Object.prototype.hasOwnProperty.call(assetsModule, sid) && assetsModule[sid]) {
      result.byScene[sid] = extractFromRaw(assetsModule[sid], sid);
    } else if (isFnOrBuilder) {
      result.byScene[sid] = extractFromRaw(assetsModule, sid);
    } else {
      result.byScene[sid] = Object.assign({}, result.default);
    }
  }
  return result;
}

function deriveSubsetPartOverridesFromTimelines(fullTl, subTl, subsetSceneIds, initiallyVisibleByPart) {
  var empty = { partOps: {} };
  var initVisMap = initiallyVisibleByPart || {};
  if (!fullTl || !fullTl.partOps || !Array.isArray(fullTl.sceneRanges) || fullTl.sceneRanges.length === 0) {
    return empty;
  }
  var fullRanges = fullTl.sceneRanges;
  var fullById = {};
  for (var fi = 0; fi < fullRanges.length; fi++) {
    var fr = fullRanges[fi];
    if (fr && fr.id && !fullById[fr.id]) {
      fullById[fr.id] = {
        id: fr.id,
        fullIdx: fi,
        fullStart: Number(fr.start) || 0,
        fullEnd: Number(fr.end) || 0,
      };
    }
  }

  var segments = [];
  var subRanges = (subTl && Array.isArray(subTl.sceneRanges) && subTl.sceneRanges.length > 0)
    ? subTl.sceneRanges
    : null;
  if (subRanges) {
    for (var si = 0; si < subRanges.length; si++) {
      var sr = subRanges[si];
      var meta = sr && sr.id ? fullById[sr.id] : null;
      if (!meta) continue;
      var prevSeg = segments.length > 0 ? segments[segments.length - 1] : null;
      var isContig = Boolean(
        prevSeg
        && meta.fullIdx === prevSeg.fullIdx + 1
        && Math.abs(meta.fullStart - prevSeg.fullEnd) <= 1e-4
      );
      segments.push({
        id: meta.id,
        fullIdx: meta.fullIdx,
        fullStart: meta.fullStart,
        fullEnd: meta.fullEnd,
        localStart: Number(sr.start) || 0,
        localEnd: Number(sr.end) || 0,
        isLastFullScene: meta.fullIdx === fullRanges.length - 1,
        isContiguousFromPrev: isContig,
      });
    }
  } else {
    var targetIds = Array.isArray(subsetSceneIds) ? subsetSceneIds.filter(Boolean) : [];
    var cursor = 0;
    for (var ti = 0; ti < targetIds.length; ti++) {
      var meta2 = fullById[targetIds[ti]];
      if (!meta2) continue;
      var dur2 = Math.max(0, meta2.fullEnd - meta2.fullStart);
      var prevSeg2 = segments.length > 0 ? segments[segments.length - 1] : null;
      var isContig2 = Boolean(
        prevSeg2
        && meta2.fullIdx === prevSeg2.fullIdx + 1
        && Math.abs(meta2.fullStart - prevSeg2.fullEnd) <= 1e-4
      );
      segments.push({
        id: meta2.id,
        fullIdx: meta2.fullIdx,
        fullStart: meta2.fullStart,
        fullEnd: meta2.fullEnd,
        localStart: cursor,
        localEnd: cursor + dur2,
        isLastFullScene: meta2.fullIdx === fullRanges.length - 1,
        isContiguousFromPrev: isContig2,
      });
      cursor += dur2;
    }
  }

  if (segments.length === 0) return empty;
  if (segments.length === fullRanges.length) {
    var allMatch = true;
    for (var ki = 0; ki < segments.length; ki++) {
      if (segments[ki].fullIdx !== ki) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return empty;
  }

  var eps = 1e-6;
  var roundT = function (v) { return Number(Number(v || 0).toFixed(4)); };
  function isInitVisForScene(initVisSpec, sceneId, partId) {
    if (!initVisSpec || typeof initVisSpec !== 'object') return false;
    if (initVisSpec.byScene && typeof initVisSpec.byScene === 'object' && sceneId
      && Object.prototype.hasOwnProperty.call(initVisSpec.byScene, sceneId)) {
      return Boolean(initVisSpec.byScene[sceneId] && initVisSpec.byScene[sceneId][partId]);
    }
    if (initVisSpec.default && typeof initVisSpec.default === 'object') {
      return Boolean(initVisSpec.default[partId]);
    }
    return Boolean(initVisSpec[partId]);
  }
  function sliceChronologicalOpsForWindow(ops, f0) {
    var activeStart = 0;
    var activeEnd = ops.length;
    for (var gi = 0; gi < ops.length; gi++) {
      var gOp = ops[gi];
      if (!gOp || gOp._subsetGate !== true) continue;
      var gt0 = Number(gOp.t0) || 0;
      if (gt0 <= f0 + 2e-6) {
        activeStart = gi + 1;
      } else {
        activeEnd = gi;
        break;
      }
    }
    return ops.slice(activeStart, activeEnd);
  }
  function shiftOpTiming(op, delta) {
    var origT0 = Number(op.t0) || 0;
    var origT1 = op.t1 != null ? Number(op.t1) : origT0;
    var origSpan = Math.max(0, origT1 - origT0);
    var newT0 = roundT(origT0 + delta);
    var newT1 = Math.max(newT0, roundT(origT1 + delta));
    if (op.type !== 'retire' && origSpan > 1e-4) {
      var newSpan = newT1 - newT0;
      if (origSpan < 0.7 && newSpan >= 0.7) {
        newT1 = newT0 + Math.min(origSpan, 0.7 - 1e-9);
      } else if (origSpan >= 0.7 && newSpan < 0.7) {
        newT1 = newT0 + Math.max(origSpan, 0.7 + 1e-9);
      }
    }
    var copy = Object.assign({}, op, { t0: newT0, t1: newT1 });
    delete copy._subsetGate;
    return copy;
  }

  var subDur = (subTl && Number.isFinite(Number(subTl.dur)))
    ? Number(subTl.dur)
    : segments[segments.length - 1].localEnd;
  var subPartOps = (subTl && subTl.partOps && typeof subTl.partOps === 'object') ? subTl.partOps : {};
  var outPartOps = {};

  var partIds = Object.keys(fullTl.partOps);
  for (var pi = 0; pi < partIds.length; pi++) {
    var partId = partIds[pi];
    var fullOps = fullTl.partOps[partId];
    if (!Array.isArray(fullOps) || fullOps.length === 0) continue;

    var subOps = Array.isArray(subPartOps[partId]) ? subPartOps[partId] : [];
    var projectedOps = [];
    var lastEmittedFullIdx = -1;
    var hasGate = false;
    var prevSegInitVis = segments.length > 0 ? isInitVisForScene(initVisMap, segments[0].id, partId) : false;

    for (var j = 0; j < segments.length; j++) {
      var seg = segments[j];
      var f0 = seg.fullStart;
      var f1 = seg.fullEnd;
      var l0 = seg.localStart;
      var delta = l0 - f0;
      var nextSeg = j + 1 < segments.length ? segments[j + 1] : null;
      var nextIsContiguous = Boolean(nextSeg && nextSeg.isContiguousFromPrev);
      var segFullOps = sliceChronologicalOpsForWindow(fullOps, f0);
      var initShowT = roundT(delta);
      if (segFullOps.length > 0 && segFullOps[0]) {
        var firstShiftedT0 = roundT((Number(segFullOps[0].t0) || 0) + delta);
        if (firstShiftedT0 < initShowT) initShowT = firstShiftedT0;
      }

      if (j === 0) {
        for (var oi0 = 0; oi0 < segFullOps.length; oi0++) {
          var cand0 = segFullOps[oi0];
          if (!cand0 || cand0._subsetGate) continue;
          var c0T0 = Number(cand0.t0) || 0;
          if (c0T0 < f0 - eps) {
            projectedOps.push(shiftOpTiming(cand0, delta));
            lastEmittedFullIdx = oi0;
          } else {
            break;
          }
        }
      } else {
        var gInitVis = isInitVisForScene(initVisMap, seg.id, partId);
        var needsGate = (!seg.isContiguousFromPrev) || (hasGate && gInitVis !== prevSegInitVis);
        if (needsGate) {
          // Gate retire at l0 + 1e-6: the engine processes an op only when op.t0 <= t + 1e-6,
          // so this gate fires strictly for t >= l0 and resets the replayed state. Then replay the
          // full prefix (full t0 < f0 - eps) shifted by delta, rounded like the rest of the splice.
          var gPrevIdx = -1;
          for (var goi = 0; goi < segFullOps.length; goi++) {
            var gCand = segFullOps[goi];
            if (!gCand || gCand._subsetGate) continue;
            if ((Number(gCand.t0) || 0) < f0 - eps) gPrevIdx = goi; else break;
          }
          if (gPrevIdx >= 0 || projectedOps.length > 0) {
            var gateT2 = l0 + 1e-6;
            projectedOps.push({ type: 'retire', t0: gateT2, t1: gateT2, _subsetGate: true });
            if (gInitVis) projectedOps.push({ type: 'show', t0: initShowT, t1: initShowT });
            for (var gpi = 0; gpi <= gPrevIdx; gpi++) {
              var gOp = segFullOps[gpi];
              if (!gOp || gOp._subsetGate) continue;
              projectedOps.push(shiftOpTiming(gOp, delta));
            }
            lastEmittedFullIdx = gPrevIdx;
            hasGate = true;
          }
        }
      }

      var endBoundaryBudget = null;
      if (!seg.isLastFullScene && !nextIsContiguous && j === segments.length - 1) {
        endBoundaryBudget = {};
        for (var si2 = 0; si2 < subOps.length; si2++) {
          var sOp = subOps[si2];
          if (!sOp) continue;
          if (Math.abs((Number(sOp.t0) || 0) - seg.localEnd) <= eps) {
            var stype = sOp.type || 'show';
            endBoundaryBudget[stype] = (endBoundaryBudget[stype] || 0) + 1;
          }
        }
      }

      for (var wi = 0; wi < segFullOps.length; wi++) {
        var op = segFullOps[wi];
        if (!op || op._subsetGate) continue;
        var opT0 = Number(op.t0) || 0;
        if (opT0 < f0 - eps) continue;

        var include = false;
        if (nextIsContiguous) {
          include = opT0 < f1 - eps;
        } else if (seg.isLastFullScene) {
          include = opT0 <= f1 + eps;
        } else if (opT0 < f1 - eps) {
          include = true;
        } else if (endBoundaryBudget && Math.abs(opT0 - f1) <= eps) {
          var otype = op.type || 'show';
          if ((endBoundaryBudget[otype] || 0) > 0) {
            endBoundaryBudget[otype] -= 1;
            include = true;
          }
        }

        if (!include) continue;
        projectedOps.push(shiftOpTiming(op, delta));
        lastEmittedFullIdx = wi;
      }

      prevSegInitVis = isInitVisForScene(initVisMap, seg.id, partId);
    }

    if (projectedOps.length === 0) {
      var deferT = roundT(Math.max(0, subDur) + 1000);
      projectedOps = [{ type: 'show', t0: deferT, t1: deferT }];
    }

    outPartOps[partId] = projectedOps;
  }

  return { partOps: outPartOps };
}

function applySubsetPartOverrides(timeline, overrides) {
  if (!timeline || !overrides || !overrides.partOps || typeof overrides.partOps !== 'object') return;
  if (!timeline.partOps || typeof timeline.partOps !== 'object') timeline.partOps = {};
  var keys = Object.keys(overrides.partOps);
  for (var i = 0; i < keys.length; i++) {
    var pid = keys[i];
    var ops = overrides.partOps[pid];
    if (Array.isArray(ops)) {
      timeline.partOps[pid] = ops.map(function (op) { return Object.assign({}, op); });
    }
  }
}

function resolveInitiallyVisibleFromAssetsSrc(assetsSrc, sceneIds, numbers) {
  if (!assetsSrc || typeof assetsSrc !== 'string') return { default: {}, byScene: {} };
  try {
    const inkStub = {
      videoAssets: null,
      _parts: Object.create(null),
      clamp: (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v),
      mix: (a, b, t) => a + (b - a) * t,
      part(name, draw) {
        if (draw !== undefined) this._parts[name] = draw;
        return this._parts[name];
      },
    };
    const sandbox = {
      Ink: inkStub,
      console: { warn() {}, log() {}, error() {} },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const vmCtx = vm.createContext(sandbox);
    vm.runInContext(bundleAssetsForBrowser(assetsSrc), vmCtx, { filename: 'assets.js', timeout: 500 });
    const assetsMod = vmCtx.__INK_VIDEO_ASSETS || inkStub.videoAssets || null;
    return extractInitiallyVisibleByPart(assetsMod, sceneIds, numbers);
  } catch {
    return { default: {}, byScene: {} };
  }
}

/**
 * Compile full vs subset timelines to prevent parts owned by omitted scenes from leaking early
 * and preserve carried-in / retired-before visibility across `--first N` / `--scene <id>` clips.
 */
export function computeSubsetPartOverrides(fullEpisode, subsetEpisodeOrScenes, cues = null, opts = {}) {
  const empty = { partOps: {} };
  if (!fullEpisode || typeof fullEpisode !== 'object') return empty;

  const fullScenes = Array.isArray(fullEpisode.scenes) && fullEpisode.scenes.length > 0
    ? fullEpisode.scenes
    : (Array.isArray(fullEpisode.beats) ? [{ id: fullEpisode.id || 's01', beats: fullEpisode.beats, initialParts: fullEpisode.initialParts }] : []);
  if (fullScenes.length <= 1) return empty;

  const normalizeSceneId = (sc, fallbackIdx) => String(sc?.id || `s${String(fallbackIdx + 1).padStart(2, '0')}`);
  const fullIdByRef = new Map();
  for (let i = 0; i < fullScenes.length; i++) {
    if (fullScenes[i]) fullIdByRef.set(fullScenes[i], normalizeSceneId(fullScenes[i], i));
  }

  let subsetScenes = [];
  let subsetEpisodeObj = null;
  if (subsetEpisodeOrScenes == null) {
    if (opts.sceneId) {
      const hit = fullScenes.find((sc, idx) => sc && normalizeSceneId(sc, idx) === opts.sceneId);
      if (hit) subsetScenes = [hit];
    } else {
      subsetScenes = fullScenes.slice();
    }
  } else if (typeof subsetEpisodeOrScenes === 'string') {
    const hit = fullScenes.find((sc, idx) => sc && normalizeSceneId(sc, idx) === subsetEpisodeOrScenes);
    if (hit) subsetScenes = [hit];
  } else if (Array.isArray(subsetEpisodeOrScenes)) {
    for (let i = 0; i < subsetEpisodeOrScenes.length; i++) {
      const item = subsetEpisodeOrScenes[i];
      if (!item) continue;
      if (typeof item === 'string') {
        const hit = fullScenes.find((sc, idx) => sc && normalizeSceneId(sc, idx) === item);
        if (hit) subsetScenes.push(hit);
      } else if (typeof item === 'object') {
        subsetScenes.push(item);
      }
    }
  } else if (typeof subsetEpisodeOrScenes === 'object') {
    subsetEpisodeObj = subsetEpisodeOrScenes;
    subsetScenes = Array.isArray(subsetEpisodeOrScenes.scenes) && subsetEpisodeOrScenes.scenes.length > 0
      ? subsetEpisodeOrScenes.scenes.slice()
      : (Array.isArray(subsetEpisodeOrScenes.beats)
        ? [{ id: subsetEpisodeOrScenes.id || 's01', beats: subsetEpisodeOrScenes.beats, initialParts: subsetEpisodeOrScenes.initialParts }]
        : []);
  }

  if (opts.sceneId && subsetScenes.length > 1) {
    const hit = subsetScenes.find((sc, idx) => sc && normalizeSceneId(sc, idx) === opts.sceneId);
    subsetScenes = hit ? [hit] : [];
  }

  if (subsetScenes.length === 0) return empty;
  if (!opts.sceneId && subsetScenes.length === fullScenes.length) {
    const allSameOrder = fullScenes.every((sc, idx) => {
      const subSc = subsetScenes[idx];
      const fullId = normalizeSceneId(sc, idx);
      const subId = fullIdByRef.get(subSc) || normalizeSceneId(subSc, idx);
      return Boolean(subSc && subId === fullId);
    });
    if (allSameOrder) return empty;
  }

  const ctx = loadVideoStageVm();
  const compileOpts = {};
  const rawPP = opts?.pointPauseSec ?? cues?.pointPauseSec;
  if (rawPP !== null && rawPP !== undefined && rawPP !== '' && typeof rawPP !== 'boolean') {
    const pp = Number(rawPP);
    if (Number.isFinite(pp) && pp > 0) compileOpts.pointPauseSec = pp;
  }

  const fullTl = ctx.Ink.video.compileTimeline(fullEpisode, cues || null, compileOpts);
  const subCompileOpts = { ...compileOpts };
  let subInput = subsetEpisodeObj;
  if (opts.sceneId) {
    subCompileOpts.sceneId = opts.sceneId;
    if (!subInput) subInput = fullEpisode;
  } else if (!subInput || subsetScenes !== subInput.scenes) {
    subInput = { ...fullEpisode, scenes: subsetScenes };
  }
  const subTl = ctx.Ink.video.compileTimeline(subInput, cues || null, subCompileOpts);
  const subsetSceneIds = (subTl.sceneRanges || []).map((sr) => sr.id);
  let initiallyVisibleByPart = opts && opts.initiallyVisibleByPart;
  if (!initiallyVisibleByPart) {
    if (opts && opts.assets) {
      initiallyVisibleByPart = extractInitiallyVisibleByPart(opts.assets, subsetSceneIds, opts.numbers);
    } else if (opts && opts.assetsSrc) {
      initiallyVisibleByPart = resolveInitiallyVisibleFromAssetsSrc(opts.assetsSrc, subsetSceneIds, opts.numbers);
    }
  }
  return deriveSubsetPartOverridesFromTimelines(fullTl, subTl, subsetSceneIds, initiallyVisibleByPart);
}

/** Build a self-contained `video-stage.html` bundle for headless Chrome rendering (`stills`, `clip`, `video`). */
export function buildVideoStageHtml({
  episode,
  assetsSrc,
  cues = null,
  numbers = {},
  sceneId = null,
  fullEpisode = null,
  look = 'plate',
  pal = 'rose',
  fps = 30,
  pointPauseSec = undefined,
} = {}) {
  const explicitPointPause = parsePointPauseOption(pointPauseSec);
  const cuesRawPointPause = cues && cues.pointPauseSec;
  const cuesPointPause = (
    cuesRawPointPause !== null
    && cuesRawPointPause !== undefined
    && cuesRawPointPause !== ''
    && typeof cuesRawPointPause !== 'boolean'
    && Number.isFinite(Number(cuesRawPointPause))
    && Number(cuesRawPointPause) > 0
  )
    ? Number(cuesRawPointPause)
    : undefined;
  const stagePointPauseSec = explicitPointPause !== undefined ? explicitPointPause : cuesPointPause;

  const baseFullEpisode = fullEpisode || episode;
  const fullSceneCount = Array.isArray(baseFullEpisode?.scenes)
    ? baseFullEpisode.scenes.length
    : (Array.isArray(baseFullEpisode?.beats) ? 1 : 0);
  const epSceneCount = Array.isArray(episode?.scenes)
    ? episode.scenes.length
    : (Array.isArray(episode?.beats) ? 1 : 0);
  const needsSubsetOverrides = Boolean(
    (fullEpisode && fullEpisode !== episode && fullSceneCount > 1)
    || (sceneId && fullSceneCount > 1)
  );
  const subsetPartOverrides = needsSubsetOverrides
    ? computeSubsetPartOverrides(baseFullEpisode, episode, cues, {
        sceneId: sceneId || null,
        pointPauseSec: stagePointPauseSec,
        assetsSrc,
        numbers,
      })
    : null;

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
  var SUBSET_PART_OVERRIDES = ${escapeScriptBody(JSON.stringify(subsetPartOverrides || null))};
  var DEFAULT_FPS = ${defaultFps};
  var POINT_PAUSE_SEC = ${stagePointPauseSec !== undefined ? JSON.stringify(stagePointPauseSec) : 'undefined'};
  var ASSETS = window.__INK_VIDEO_ASSETS || {};
  var root = document.getElementById('stage-root');
  var q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  var qFps = Number(q.get('fps'));
  var STAGE_FPS = Number.isFinite(qFps) && qFps > 0 ? qFps : DEFAULT_FPS;
  var DEDUP_DISABLED = q.get('dedup') === '0' || q.get('reuse') === '0';
  var Q_ONLY = q.get('only');
  var EFF_SCENE_ID = Q_ONLY || SCENE_ID;

  var computeStageDomFingerprint = ${computeStageDomFingerprint.toString()};
  var domFingerprintsEqual = ${domFingerprintsEqual.toString()};
  var extractInitiallyVisibleByPart = ${extractInitiallyVisibleByPart.toString()};
  var deriveSubsetPartOverridesFromTimelines = ${deriveSubsetPartOverridesFromTimelines.toString()};
  var applySubsetPartOverrides = ${applySubsetPartOverrides.toString()};
  window.__inkDomFingerprint = computeStageDomFingerprint;
  window.__inkDomFingerprintsEqual = domFingerprintsEqual;
  window.__inkRenderPrevParts = null;

  var regOpts = {
    id: EPISODE.id || (EPISODE.meta && EPISODE.meta.id) || 'video-episode',
    sceneId: EFF_SCENE_ID,
    numbers: NUMBERS,
    clipToPlate: true,
  };
  if (POINT_PAUSE_SEC !== undefined) regOpts.pointPauseSec = POINT_PAUSE_SEC;
  var reg = Ink.video.register(EPISODE, ASSETS, CUES, regOpts);
  if (Q_ONLY && Array.isArray(EPISODE.scenes) && EPISODE.scenes.length > 1 && (!SUBSET_PART_OVERRIDES || Q_ONLY !== SCENE_ID)) {
    var fullCompileOpts = {};
    if (POINT_PAUSE_SEC !== undefined) fullCompileOpts.pointPauseSec = POINT_PAUSE_SEC;
    var fullTl = Ink.video.compileTimeline(EPISODE, CUES, fullCompileOpts);
    if (SUBSET_PART_OVERRIDES && !SCENE_ID) {
      applySubsetPartOverrides(fullTl, SUBSET_PART_OVERRIDES);
    }
    var initVisFromAssets = extractInitiallyVisibleByPart(ASSETS, [EFF_SCENE_ID], NUMBERS);
    var runtimeOverrides = deriveSubsetPartOverridesFromTimelines(fullTl, reg.timeline, [EFF_SCENE_ID], initVisFromAssets);
    applySubsetPartOverrides(reg.timeline, runtimeOverrides);
  } else if (SUBSET_PART_OVERRIDES) {
    applySubsetPartOverrides(reg.timeline, SUBSET_PART_OVERRIDES);
  }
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
  const hasMidPairs = shots.length >= 2 && shots.length % 2 === 0 && shots.some((s) => s && s.kind === 'mid');
  const cols = hasMidPairs ? 2 : Math.min(3, Math.max(1, shots.length));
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
  const count = Math.max(2, Math.min(8, Math.round(Number(knobs.count ?? 6))));
  const step = Math.max(1, Math.min(6, Math.round(Number(knobs.step ?? 4))));
  const offset = Number(knobs.offset ?? 2);
  const total = Number((count * step).toFixed(2));
  const shifted = Number((total + offset).toFixed(2));
  const average = Number((shifted / count).toFixed(2));
  return {
    input: { count, step, offset },
    calc: { total, shifted, average },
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

  function drawGroupProp(S, pState, ctx) {
    var nums = (ctx && ctx.numbers) || {};
    var count = (nums.input && nums.input.count) || 6;
    var step = (nums.input && nums.input.step) || 4;
    var total = (nums.calc && nums.calc.total) || (count * step);
    var speechP = ctx && ctx.speechP != null ? ctx.speechP : 1;
    // Make the slot divisions readable by the time the camera leans in.
    var growP = Math.max(0.72, Math.min(1, 0.72 + 0.28 * speechP));

    S.label(960, 224, count + ' equal tray slots', Object.assign({
      size: 42, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
    }, ctx.spot('units')));

    S.path(
      [[154, 260], [180, 260], [180, 792], [1740, 792], [1740, 260], [1766, 260]],
      Object.assign({ c: 'ink', pen: '4b', w: 5, a: pState.effA }, ctx.spot('total'))
    );

    var cols = Math.min(8, Math.max(2, Math.round(count)));
    var x0 = 224;
    var spanW = 1492;
    var gap = 16;
    var slotW = Math.max(60, Math.floor((spanW - gap * (cols - 1)) / cols));
    var endX = x0 + (cols - 1) * (slotW + gap) + slotW;
    var baseY = 740;
    var fillH = Math.round(432 * growP);
    var topY = baseY - fillH;
    var divisions = Math.max(1, Math.min(6, Math.round(step)));

    for (var i = 0; i < cols; i++) {
      var bx = x0 + i * (slotW + gap);
      var pts = [[bx, topY], [bx + slotW, topY], [bx + slotW, baseY], [bx, baseY]];
      S.crayon(pts, Object.assign({
        c: i % 2 === 0 ? 'c1' : 'c2', seed: 30 + i, a: pState.effA,
      }, ctx.spot(i === 0 ? 'slot0' : 'units')));
      for (var k = 1; k < divisions; k++) {
        var ty = Math.round(baseY - (fillH * k) / divisions);
        S.path([[bx + 12, ty], [bx + slotW - 12, ty]], Object.assign({
          c: 'ink', pen: '4b', w: 3, a: pState.effA,
        }, ctx.spot(i === 0 ? 'step' : 'units')));
      }
    }

    S.path([[202, topY], [202, baseY]], Object.assign({
      c: 'c2', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('step')));
    S.path([[194, topY], [210, topY]], Object.assign({
      c: 'c2', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('step')));
    S.path([[194, baseY], [210, baseY]], Object.assign({
      c: 'c2', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('step')));

    S.path([[x0, 814], [endX, 814]], Object.assign({
      c: 'c3', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('total')));
    S.path([[x0, 806], [x0, 822]], Object.assign({
      c: 'c3', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('total')));
    S.path([[endX, 806], [endX, 822]], Object.assign({
      c: 'c3', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('total')));

    S.label(x0 + slotW / 2, 764, 'step = ' + step + ' units', Object.assign({
      size: 34, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
    }, ctx.spot('step')));
    S.label(1380, 856, 'total = ' + total + ' units', Object.assign({
      size: 42, c: 'c3', font: 'tabular', preserveCase: true, qual: true, a: pState.effA,
    }, ctx.spot('total')));
  }

  function drawPourTray(S, pState, ctx) {
    var nums = (ctx && ctx.numbers) || {};
    var count = (nums.input && nums.input.count) || 6;
    var step = (nums.input && nums.input.step) || 4;
    var speechP = ctx && ctx.speechP != null ? ctx.speechP : 1;
    var growP = Math.max(0.32, Math.min(1, 0.32 + 0.68 * speechP));

    var cols = Math.min(8, Math.max(2, Math.round(count)));
    var x0 = 144;
    var spanW = 972;
    var gap = 14;
    var cellW = Math.max(48, Math.floor((spanW - gap * (cols - 1)) / cols));
    var endX = x0 + (cols - 1) * (cellW + gap) + cellW;
    var baseY = 890;
    var stripH = Math.round(504 * growP);
    var stripY = baseY - stripH;
    var divisions = Math.max(1, Math.min(6, Math.round(step)));

    S.path(
      [[122, 380], [134, 380], [134, 902], [endX + 10, 902], [endX + 10, 380], [endX + 22, 380]],
      Object.assign({ c: 'ink', pen: '4b', w: 4, a: pState.effA }, ctx.spot('out'))
    );

    for (var i = 0; i < cols; i++) {
      var bx = x0 + i * (cellW + gap);
      var pts = [[bx, stripY], [bx + cellW, stripY], [bx + cellW, baseY], [bx, baseY]];
      S.crayon(pts, Object.assign({
        c: 'c1', seed: 60 + i, a: pState.effA,
      }, ctx.spot('n')));
      for (var k = 1; k < divisions; k++) {
        var ty = Math.round(baseY - (stripH * k) / divisions);
        S.path([[bx + 10, ty], [bx + cellW - 10, ty]], Object.assign({
          c: 'ink', pen: '4b', w: 3, a: pState.effA,
        }, ctx.spot('k')));
      }
    }

    S.path([[110, stripY], [110, baseY]], Object.assign({
      c: 'c2', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('k')));
    S.path([[102, stripY], [118, stripY]], Object.assign({
      c: 'c2', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('k')));
    S.path([[102, baseY], [118, baseY]], Object.assign({
      c: 'c2', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('k')));

    S.path([[x0, 920], [endX, 920]], Object.assign({
      c: 'c3', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('out')));
    S.path([[x0, 912], [x0, 928]], Object.assign({
      c: 'c3', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('out')));
    S.path([[endX, 912], [endX, 928]], Object.assign({
      c: 'c3', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('out')));

    S.path([[endX + 28, 638], [endX + 90, 638], [endX + 72, 624]], Object.assign({
      c: 'ink', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('out')));
    S.path([[endX + 90, 638], [endX + 72, 652]], Object.assign({
      c: 'ink', pen: '4b', w: 4, a: pState.effA,
    }, ctx.spot('out')));
  }

  function drawCapacityJar(S, pState, ctx) {
    var nums = (ctx && ctx.numbers) || {};
    var count = (nums.input && nums.input.count) || 6;
    var step = (nums.input && nums.input.step) || 4;
    var total = (nums.calc && nums.calc.total) || (count * step);
    var speechP = ctx && ctx.speechP != null ? ctx.speechP : 1;
    var growP = Math.max(0.32, Math.min(1, 0.32 + 0.68 * speechP));
    var MAX_CAP = 48;
    var level = Math.max(0.04, Math.min(0.95, (total / MAX_CAP) * growP));

    S.part('jar', 1524, 476, 840, {
      level: level,
      ticks: 4,
      c: 'c1',
      a: pState.effA,
      spot: ctx.spot,
    });
    S.label(1524, 886, 'Jar holds ' + total, Object.assign({
      size: 42, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
    }, ctx.spot('liquid')));
  }

  function createAssets() {
    return {
      order: ['groupProp', 'formulaEq', 'pourTray', 'capacityJar'],
      anchors: {
        groupProp: { x: 140, y: 198, w: 1640, h: 684 },
        // Fits the widest first slot at count=2 and the centered label at count=8.
        'groupProp:step': { x: 152, y: 302, w: 824, h: 484 },
        formulaEq: { x: 108, y: 98, w: 840, h: 240 },
        pourTray: { x: 96, y: 368, w: 1116, h: 568 },
        capacityJar: { x: 1244, y: 120, w: 560, h: 816 },
      },
      parts: {
        groupProp: {
          kind: 'figure',
          box: { x: 140, y: 198, w: 1640, h: 684 },
          draw: drawGroupProp,
        },
        formulaEq: {
          kind: 'equation',
          box: { x: 108, y: 98, w: 840, h: 240 },
          label: {
            x: 528,
            y: 146,
            text: 'Equal-group total',
            size: 44,
            c: 'mathInk',
            font: 'labelVideo',
            preserveCase: true,
            qual: true,
            focus: 'out',
          },
          math: {
            x: 528,
            y: 256,
            tex: 'T = \\\\focus{n}{n} \\\\times \\\\focus{k}{k} = \\\\focus{n}{ {input.count} } \\\\times \\\\focus{k}{ {input.step} } = \\\\focus{out}{ {calc.total} }',
            size: 64,
            c: 'mathInk',
          },
        },
        pourTray: {
          kind: 'figure',
          box: { x: 96, y: 368, w: 1116, h: 568 },
          draw: drawPourTray,
        },
        capacityJar: {
          kind: 'figure',
          box: { x: 1244, y: 120, w: 560, h: 816 },
          draw: drawCapacityJar,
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
        q: 'Remember from Part 1: what happens to the total when each equal step doubles?',
        prompt: 'Recall Part 1 before multiplying count by step.',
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
      angles: {
        logical: ['s01.a'],
        mathematical: ['s01.b'],
        visual: ['s01.a'],
        geometrical: ['s01.b'],
      },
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
      rate: 0.87,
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
            narration: 'Picture a divided tray holding {input.count} equal slots right in front of you, [pause 0.7] and look closely at the first slot sitting on the left edge. [pause point] Its crisp marks divide that slot into a steady step of {input.step} units, [pause point] and stepping back shows that same {input.step}-unit step repeating across all {input.count} slots for {calc.total} units in all before we touch a single symbol.',
            shows: [
              { claim: 'divided tray holding equal compartments', target: 'groupProp', at: 'clause:0' },
              { claim: 'first filled slot framed up close', target: 'groupProp', at: 'clause:1' },
              { claim: 'fixed step size marked inside the first slot', target: 'groupProp', at: 'clause:2' },
              { claim: 'combined total across the whole tray', target: 'groupProp', at: 'clause:3' },
            ],
            subCues: [
              { at: 'clause:0', shot: { verb: 'center', target: 'groupProp' } },
              { at: 'clause:1', shot: { verb: 'lean', frame: 'groupProp:step', focus: 'groupProp:slot0' } },
              { at: 'clause:2', shot: { verb: 'walk', focus: 'groupProp:step' } },
              { at: 'clause:3', shot: { verb: 'back' } },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.b',
            ...(s02BeatThink ? { think: s02BeatThink, stop: true } : {}),
            narration: 'Now pour the tray into our marked jar and write the same pattern as one compact equation. [pause 0.7] First, n counts the {input.count} equal groups we lined up, [pause point] while k records the {input.step} units sitting inside each group. [pause point] Multiply those two numbers together to reach {calc.total}, [pause point] so stepping back shows that total of {calc.total} sitting right beside the matching liquid level inside the jar.',
            shows: [
              { claim: 'divided tray strip pouring equal groups into the marked jar', target: 'pourTray', at: 'clause:0' },
              { claim: 'compact equal-group equation paired with the tray', target: 'formulaEq', at: 'clause:1' },
              { claim: 'jar liquid level matching the combined total', target: 'capacityJar', at: 'clause:4' },
            ],
            subCues: [
              { at: 'clause:0', shot: { verb: 'cut', to: ['formulaEq', 'pourTray', 'capacityJar'] } },
              { at: 'clause:1', shot: { verb: 'lean', target: 'formulaEq:n', frame: 'formulaEq' }, provenance: { symbol: 'n', meaning: 'count of equal groups', color: 'c1' } },
              { at: 'clause:2', shot: { verb: 'walk', focus: 'formulaEq:k' }, provenance: { symbol: 'k', meaning: 'size of each step', color: 'c2' } },
              { at: 'clause:3', shot: { verb: 'walk', focus: 'formulaEq:out' } },
              { at: 'clause:4', shot: { verb: 'back', twins: [] } },
            ],
            result: true,
            holds: { leadSec: 0.3, postSec: s02BeatThink ? 4.5 : 1.7 },
          },
        ],
      },
    ],
    class: {
      cover: {
        kick: `Part ${part}`,
        title,
        lead: 'See how concrete inputs combine step by step into the full result.',
        legend: [
          ['c1', 'n', 'count of equal groups', 'count'],
          ['c2', 'k', 'step size per group', 'step'],
          ['c3', 'T', 'combined total across groups', 'total'],
        ],
      },
      knobs: [
        { id: 'count', tex: 'n', min: 2, max: 8, step: 1, value: 6, color: 'c1', digits: 0 },
        { id: 'step', tex: 'k', min: 1, max: 6, step: 1, value: 4, color: 'c2', digits: 0 },
      ],
      moves: [
        {
          id: 'move-1',
          fig: 1,
          beatId: 's01.a',
          audioBeat: 's01.a',
          cueAt: 'end',
          say: 'With n = {input.count} groups and step k = {input.step}, each tray slot stands cleanly side by side.',
          formulaOrigin: {
            title: 'Why each tray slot stays the same height',
            body: 'Adding more groups repeats the same step size without changing individual slot height.',
          },
        },
        {
          id: 'move-2',
          fig: 2,
          beatId: 's01.b',
          audioBeat: 's01.b',
          cueAt: 'end',
          say: 'Multiplying {input.count} equal groups by step {input.step} yields total {calc.total}.',
        },
      ],
      l3: {
        knows: 1,
        answer: {
          title: 'Short answer',
          say: 'Combining {input.count} equal groups of size {input.step} produces {calc.total} because repeated steps add linearly.',
        },
        refreshers: [
          {
            id: 'ref-step',
            concept: 'step-size',
            title: 'What does step size k measure?',
            body: 'Step size k measures the exact amount carried by each equal group.',
            tex: 'k = {input.step}',
          },
        ],
        worked: {
          title: 'Worked calculation ladder',
          fig: 2,
          rows: [
            {
              id: 'total',
              step: 'Total',
              prefix: 'T =',
              color: 'c3',
              pluggedTex: '{input.count} \\times {input.step}',
              result: '{calc.total}',
            },
            {
              id: 'avg',
              step: 'Shifted average',
              prefix: 'A =',
              color: 'c1',
              pluggedTex: '\\dfrac{ {calc.shifted} }{ {input.count} }',
              result: '{calc.average}',
            },
          ],
        },
        breaks: {
          title: 'Where equal-group scaling breaks',
          say: 'Multiplying count by a single step assumes every group shares the same size; uneven groups must be summed piece by piece.',
          moveId: 'move-2',
          errata: [
            { courseSays: 'Assume constant step k', convention: 'Uniform groups', whatWeUse: 'T = n × k = {calc.total}' },
          ],
        },
        doNotConfuse: {
          leftHeader: 'Group count (n)',
          rightHeader: 'Step size (k)',
          rows: [
            { this: 'How many equal groups', that: 'Size inside one group' },
            { this: 'Unitless count', that: 'Measured in units per group' },
          ],
        },
        examAngles: [
          {
            id: 'exam-1',
            kind: 'reversed',
            fig: 2,
            hold: true,
            q: 'If group count n doubles while step size stays at {input.step}, what happens to the total (?)',
            a: 'The combined total doubles because twice as many equal groups contribute.',
          },
        ],
        ruleSentence: {
          text: 'Check each single step first, then scale by group count to reach the total.',
        },
        symbolLedger: [
          { key: 'n', tex: 'n', name: 'count of equal groups', now: '{input.count}', unit: 'groups', color: 'c1' },
          { key: 'k', tex: 'k', name: 'size of each step', now: '{input.step}', unit: 'units', color: 'c2' },
          { key: 'T', tex: 'T', name: 'combined total', now: '{calc.total}', unit: 'units', color: 'c3' },
        ],
        readNext: '<b>Read next →</b> Replace this baseline scaffold with your topic spine and numbers.',
        provenance: {
          claim: 'Uniform groups combine linearly with group count.',
          evidence: 'Computed directly from toy.mjs for count = {input.count}, step = {input.step}.',
          uncertainty: 'Depends on each group carrying the same step.',
          unknown: 'External offsets beyond the baseline.',
        },
        sources: [
          { title: `${title} Spine`, where: 'SPINE.md' },
        ],
      },
    },
  };

  const spineMd = `# ${title} — Teaching Spine

## Teaching Brief
1. **What is really happening, in my own words:** Starter equal-groups example (replace these starter lines with ${title}): uniform tray slots each carry the same step size, so the combined total grows linearly with group count and step size.
2. **The wrong guess a beginner makes:** Starter equal-groups example: treating the combined total as a black-box shortcut or assuming group count and step size play interchangeable roles.
3. **What the viewer will see that shows the guess is wrong:** Starter equal-groups example: side-by-side equal compartments in a hand-drawn measuring tray pour into a marked glass jar, showing visibly how count and step size act differently.
4. **One everyday picture, why it behaves like the math, and where it stops working:** Starter equal-groups example: a divided measuring tray emptied into a marked jar behaves like equal-group multiplication whenever every slot holds the same step, and stops working as soon as slots hold uneven amounts.
5. **The real situation it lives in:** Starter equal-groups example: measuring repeated batches, doses, or allocations where a fixed amount per unit repeats across a known number of equal groups.
6. **The arc (question -> surprise -> payoff -> where it breaks):** Starter equal-groups example: ask how equal groups build a total -> separate count from step size in the drawn tray -> tie the equation to the rising jar level -> show where unequal groups break the rule.

## Self-Checks (Yes / No)
- Would a tired viewer lean in at second 5? (Yes / No)
- Is there one drawn object they would remember tomorrow? (Yes / No)
- Does every number have a place on screen? (Yes / No)
- Is exactly one thing lit per sentence? (Yes / No)
- Is any scene just a chart with labels? (Yes / No)

## Start
- Topic: ${title}
- Part: ${part}
- Shape: ${shape}
- Story style: ${style}

## Single-Source Build
- Start with concrete toy values generated by \`toy.mjs\` into \`numbers.json\`; every narrated claim in \`episode.json\` binds to a declared part in \`assets.js\`.
- \`ink video build <ep> --format all\` builds both \`out/episode.mp4\` (<= 19.8 MB) and offline L3+ \`out/class.html\`.
`;

  const factsJson = {
    claims: [
      { id: 'linear-groups', claim: 'Uniform groups combine linearly as count times step size.', source: 'toy.mjs' },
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
  const pointPauseSec = parsePointPauseOption(opts.pointPauseSec);
  const explicitRate = parseRateOption(opts.rate);
  const explicitAdaptiveWpm = (opts.adaptiveWpm && typeof opts.adaptiveWpm === 'object')
    ? opts.adaptiveWpm
    : parseTriStateBoolFlag(opts.adaptiveWpm, '--adaptive-wpm');
  const bundle = readEpisodeBundle(epInput);
  const profile = loadProfile();
  const interpolatedEpisode = interpolateEpisodeWithNumbers(bundle.episode, bundle.numbers);
  const captionsOutPath = opts.captionsOutPath
    ? path.resolve(opts.captionsOutPath)
    : path.join(bundle.epDir, 'out', 'captions.vtt');
  const resolvedAdaptiveWpm = explicitAdaptiveWpm !== undefined
    ? explicitAdaptiveWpm
    : (explicitRate !== undefined ? false : bundle.episode.audio?.adaptiveWpm);

  const res = await buildEpisodeNarration(interpolatedEpisode, {
    profile,
    preset: opts.preset || bundle.episode.audio?.preset || profile.audioPreset || 'calm-tutor',
    engine: opts.engine || bundle.episode.audio?.engine || profile.audioEngine,
    voice: opts.voice || bundle.episode.audio?.voice || profile.audioVoice || 'tutor',
    rate: explicitRate,
    pointPauseSec,
    adaptiveWpm: resolvedAdaptiveWpm,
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

async function capturePngWithRetry(page, pngOpts) {
  const capture = () => (pngOpts === undefined ? page.png() : page.png(pngOpts));
  try {
    return await capture();
  } catch (err) {
    if ((Array.isArray(page?.errors) && page.errors.length > 0) || !isRecoverableCdpError(err)) {
      throw err;
    }
    return capture();
  }
}

/** Render settled per-beat PNG stills and `contact-sheet.png` into `out/stills/` via headless Chrome. */
export async function buildVideoStills(epInput, opts = {}) {
  const effEnv = opts.env || process.env;
  validateVideoBrowserCapOpts({ maxBrowsers: opts.maxBrowsers, env: effEnv });
  const bundle = readEpisodeBundle(epInput);
  const profile = loadProfile();
  const look = opts.look || profile.look || 'plate';
  const pal = opts.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
  if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);

  const effCdpTimeoutMs = resolveRenderCdpTimeoutMs(opts, effEnv);
  const withBrowserFn = typeof opts.withBrowserFn === 'function' ? opts.withBrowserFn : withBrowser;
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
    writeFileIfChanged(stageHtmlPath, stageHtml);

    const tokens = loadTokensFast();
    const palTokens = tokens?.palettes?.[pal] || tokens?.palettes?.rose || {};
    const shots = [];

    await withVideoBrowser(withBrowserFn, async (browser) => {
      const page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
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
          fs.writeFileSync(pngPath, await capturePngWithRetry(page, { skipRaf: true }));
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
        cdpTimeoutMs: effCdpTimeoutMs,
      });
      try {
        fs.writeFileSync(path.join(stillsDir, 'contact-sheet.png'), await capturePngWithRetry(sheetPage));
      } finally {
        await sheetPage.close();
      }
    }, { ...opts, env: effEnv, cdpTimeoutMs: effCdpTimeoutMs });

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

/**
 * Single-pass video episode verification:
 * 1) Static lint (`--draft`, `--check-gate6`) failing fast without launching Chrome unless `--force-visual`.
 * 2) Compile `out/stage.html` once (skipping write if byte-identical).
 * 3) ONE Chrome session: Tab 1 runs `runLint(sample='keyframes', comp='motion')` and captures beat `mid`+`end`
 *    (or `end`-only with `--no-mid`) PNG stills into `out/stills/`; Tab 2 renders `contact-sheet.png`.
 */
export async function verifyVideoEpisode(epInput, opts = {}) {
  const effEnv = opts.env || process.env;
  validateVideoBrowserCapOpts({ maxBrowsers: opts.maxBrowsers, env: effEnv });
  const profile = loadProfile();
  const look = opts.look || profile.look || 'plate';
  const pal = opts.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
  if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);

  const effCdpTimeoutMs = resolveRenderCdpTimeoutMs(opts, effEnv);
  const draft = Boolean(opts.draft);
  const checkGate6 = Boolean(opts.checkGate6 ?? opts['check-gate6']);
  const forceVisual = Boolean(opts.forceVisual ?? opts['force-visual']);
  const includeMid = opts.mid === false || opts.noMid === true || opts['no-mid'] === true ? false : true;
  const withBrowserFn = typeof opts.withBrowserFn === 'function' ? opts.withBrowserFn : withBrowser;

  const staticRes = lintVideoEpisode(epInput, { draft });
  if (checkGate6) {
    const g6 = validateGate6Audit(staticRes.epDir);
    if (!g6.ok) staticRes.fails.push(...g6.fails);
    staticRes.ok = staticRes.fails.length === 0;
    staticRes.gate6 = g6;
  }

  const outDir = path.join(staticRes.epDir, 'out');
  const stageHtmlPath = path.join(outDir, 'stage.html');
  const stillsDir = opts.out ? path.resolve(opts.out) : path.join(outDir, 'stills');
  const contactSheetPath = path.join(stillsDir, 'contact-sheet.png');

  if (!staticRes.ok && !forceVisual) {
    return {
      ok: false,
      epDir: staticRes.epDir,
      stageHtmlPath: fs.existsSync(stageHtmlPath) ? stageHtmlPath : null,
      stillsDir,
      contactSheetPath: null,
      shots: [],
      static: staticRes,
      visual: null,
      skippedVisual: true,
    };
  }

  const bundle = readEpisodeBundle(epInput);
  const slug = bundle.episode.meta?.id || bundle.episode.id || path.basename(bundle.epDir);
  const stageHtml = buildVideoStageHtml({
    episode: bundle.episode,
    assetsSrc: bundle.assetsSrc,
    cues: draft ? null : bundle.cues,
    numbers: bundle.numbers,
    sceneId: opts.scene || null,
    look,
    pal,
  });
  fs.mkdirSync(outDir, { recursive: true });
  writeFileIfChanged(stageHtmlPath, stageHtml);
  fs.mkdirSync(stillsDir, { recursive: true });

  const tokens = loadTokensFast();
  const palTokens = tokens?.palettes?.[pal] || tokens?.palettes?.rose || {};
  const shots = [];
  let visualRes = null;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-verify-'));
  try {
    await withVideoBrowser(withBrowserFn, async (browser) => {
      const page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
      try {
        visualRes = await runLint(page, {
          id: slug,
          sample: 'keyframes',
          look,
          pal,
          comp: 'motion',
        });

        const beats = await page.eval(`(window.__inkVideo && window.__inkVideo.timeline && window.__inkVideo.timeline.beats)
          ? window.__inkVideo.timeline.beats.map(function (b) {
              return { id: b.id, start: b.start, end: b.end, voiceStart: b.voiceStart, voiceEnd: b.voiceEnd };
            })
          : []`);
        if (!Array.isArray(beats) || beats.length === 0) {
          throw new Error('Video stage runtime did not expose timeline beats');
        }

        for (let i = 0; i < beats.length; i++) {
          const b = beats[i];
          const bId = b.id || `b${i + 1}`;
          const bNum = String(i + 1).padStart(2, '0');
          const safeId = String(bId).replace(/[^a-z0-9._-]+/gi, '_');
          const endT = Math.max(b.start, b.end - 0.12);

          if (includeMid) {
            const hasSpeechSpan = Number.isFinite(b.voiceStart)
              && Number.isFinite(b.voiceEnd)
              && b.voiceEnd > b.voiceStart + 0.05;
            const rawMid = hasSpeechSpan
              ? (b.voiceStart + b.voiceEnd) * 0.5
              : b.start + (b.end - b.start) * 0.5;
            const midT = Math.max(b.start, Math.min(endT, rawMid));
            await page.seek(midT);
            const midFile = `${slug}_${look}_${pal}_b${bNum}_${safeId}_mid.png`;
            const midPath = path.join(stillsDir, midFile);
            fs.writeFileSync(midPath, await capturePngWithRetry(page, { skipRaf: true }));
            shots.push({
              beatId: bId,
              kind: 'mid',
              t: Number(midT.toFixed(3)),
              label: `${bId} mid (${midT.toFixed(1)}s)`,
              file: midPath,
            });
          }

          await page.seek(endT);
          const endFile = `${slug}_${look}_${pal}_b${bNum}_${safeId}.png`;
          const endPath = path.join(stillsDir, endFile);
          fs.writeFileSync(endPath, await capturePngWithRetry(page, { skipRaf: true }));
          shots.push({
            beatId: bId,
            kind: 'end',
            t: Number(endT.toFixed(3)),
            label: `${bId} (${endT.toFixed(1)}s)`,
            file: endPath,
          });
        }

        if (page.errors.length > 0) {
          throw new Error(`Console/page errors during verify: ${page.errors.join('; ')}`);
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
        cdpTimeoutMs: effCdpTimeoutMs,
      });
      try {
        fs.writeFileSync(contactSheetPath, await capturePngWithRetry(sheetPage));
      } finally {
        await sheetPage.close();
      }
    }, { ...opts, env: effEnv, cdpTimeoutMs: effCdpTimeoutMs });
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }

  return {
    ok: Boolean(staticRes.ok && visualRes && visualRes.pass),
    epDir: bundle.epDir,
    stageHtmlPath,
    stillsDir,
    contactSheetPath,
    shots,
    static: staticRes,
    visual: visualRes,
    skippedVisual: false,
  };
}

function validateAndRenameFfmpegOut(tmpOut, outPath, maxBytes = null) {
  let bytes = 0;
  try {
    bytes = fs.statSync(tmpOut).size;
  } catch (err) {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
    throw err;
  }
  const limit = (maxBytes != null && Number.isFinite(Number(maxBytes)) && Number(maxBytes) > 0)
    ? Number(maxBytes)
    : null;
  if (bytes <= 0 || (limit != null && bytes > limit)) {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
    return bytes;
  }
  try {
    fs.renameSync(tmpOut, outPath);
  } catch (err) {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
    throw err;
  }
  return bytes;
}

function runFfmpegEncodeFromRaw({ rawVideoPath, audioWavPath, outPath, durSec, cap, isSilent = false, maxBytes = null }) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpOut = `${outPath}.enc.${process.pid}.${Date.now()}.${cap.crf}.mp4`;
  const args = [
    '-y', '-loglevel', 'error',
    '-i', rawVideoPath,
    '-i', audioWavPath,
    '-map', '0:v:0',
    '-map', '1:a:0',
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
  if (res.error || res.status !== 0) {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
    throw new Error(`ffmpeg encode failed (crf ${cap.crf}): ${res.error?.message || res.stderr || res.status}`);
  }
  return validateAndRenameFfmpegOut(tmpOut, outPath, maxBytes);
}

/** Stream-copy H.264 video with mono 48 kHz AAC audio (with optional loudnorm) and `+faststart`. */
export function runFfmpegDirectMux({ rawVideoPath, audioWavPath, outPath, durSec, audioKbps = 96, isSilent = false, maxBytes = null }) {
  resolveFfmpegOrThrow();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpOut = `${outPath}.dmux.${process.pid}.${Date.now()}.mp4`;
  const args = [
    '-y', '-loglevel', 'error',
    '-i', rawVideoPath,
    '-i', audioWavPath,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'copy',
  ];
  if (Number(durSec) >= 0.6 && !isSilent) {
    args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');
  }
  args.push(
    '-c:a', 'aac',
    '-ar', '48000',
    '-ac', '1',
    '-b:a', `${Number(audioKbps) || 96}k`,
    '-shortest',
    '-movflags', '+faststart',
    tmpOut,
  );
  const res = cp.spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.error || res.status !== 0) {
    try { fs.rmSync(tmpOut, { force: true }); } catch {}
    throw new Error(`ffmpeg direct mux failed: ${res.error?.message || res.stderr || res.status}`);
  }
  return validateAndRenameFfmpegOut(tmpOut, outPath, maxBytes);
}

const RENDER_RAM_FLOOR_MB = 2048;
const RENDER_BURST_RAM_THRESHOLD_MB = 4608;
const RENDER_PER_WORKER_RAM_MB = 450;
const RENDER_PER_TAB_RAM_MB = 200;
const RENDER_RUNTIME_SHED_HEADROOM_MB = 128;
const RENDER_DEFAULT_WORKERS = 3;
const RENDER_BURST_WORKERS = 4;
const RENDER_SMALL_CLIP_MIN_FRAMES = 24;
const RENDER_MAX_BUFFERED_FRAMES_MIN = 64;
const RENDER_MAX_BUFFERED_BYTES = 48 * 1024 * 1024;
export const RENDER_DEFAULT_CDP_TIMEOUT_MS = 180_000;
const RENDER_WORKER_STAGGER_MS = 200;
const RENDER_MAX_BATCH_RETRIES = 3;
const RENDER_MAX_WORKER0_RECOVERIES = 2;

const NON_RECOVERABLE_CDP_RE = /Page JS error|Console\/page errors|Navigation error|\b(?:ReferenceError|TypeError|SyntaxError|RangeError)\b/i;
const RECOVERABLE_CDP_RE = /CDP command .* timed out|CDP WebSocket|Chrome startup timeout|Chrome failed to start|Chrome connection closed|Chrome exited \(|Timed out waiting for Chrome browser lock slot|window\.__ink\.ready timed out|Target closed|Session closed|Inspected target navigated or closed|Execution context was destroyed|Protocol error/i;

/** Resolve CDP command timeout for video rendering (`opts.cdpTimeoutMs` > `INKPRESS_CDP_TIMEOUT_MS` > 180,000 ms). */
export function resolveRenderCdpTimeoutMs(opts = {}, env = process.env) {
  const optVal = opts && opts.cdpTimeoutMs != null ? Number(opts.cdpTimeoutMs) : NaN;
  if (Number.isFinite(optVal) && optVal > 0) return optVal;
  const envVal = env && env.INKPRESS_CDP_TIMEOUT_MS ? Number(env.INKPRESS_CDP_TIMEOUT_MS) : NaN;
  if (Number.isFinite(envVal) && envVal > 0) return envVal;
  return RENDER_DEFAULT_CDP_TIMEOUT_MS;
}

/** Return true only for transient CDP / Chrome startup / lock / WebSocket timeout errors (never JS page exceptions). */
export function isRecoverableCdpError(err) {
  if (!err || err.nonRecoverable === true) return false;
  const msg = String(err?.message || err || '');
  if (!msg || NON_RECOVERABLE_CDP_RE.test(msg)) return false;
  return RECOVERABLE_CDP_RE.test(msg);
}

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

function validateVideoBrowserCapOpts({ maxBrowsers = null, env = process.env } = {}) {
  if (maxBrowsers !== undefined && maxBrowsers !== null) {
    if (typeof maxBrowsers === 'boolean' || String(maxBrowsers).trim() === '') {
      throw new Error(`Invalid maxBrowsers value: ${JSON.stringify(maxBrowsers)}`);
    }
    const parsed = Number(maxBrowsers);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1) {
      throw new Error(`Invalid maxBrowsers value: ${JSON.stringify(maxBrowsers)} (expected integer >= 1)`);
    }
    return { explicitOverride: true, value: parsed };
  }
  if (env && env.INKPRESS_MAX_BROWSERS != null && String(env.INKPRESS_MAX_BROWSERS).trim() !== '') {
    const rawEnv = env.INKPRESS_MAX_BROWSERS;
    if (typeof rawEnv === 'boolean') {
      throw new Error(`Invalid INKPRESS_MAX_BROWSERS value: ${JSON.stringify(rawEnv)}`);
    }
    const parsedEnv = Number(rawEnv);
    if (!Number.isFinite(parsedEnv) || !Number.isInteger(parsedEnv) || parsedEnv < 1) {
      throw new Error(`Invalid INKPRESS_MAX_BROWSERS value: ${JSON.stringify(rawEnv)} (expected integer >= 1)`);
    }
    return { explicitOverride: true, value: parsedEnv };
  }
  return { explicitOverride: false, value: null };
}

function readLiveMemAvailableMb({ memAvailableMb = undefined, platform = process.platform } = {}) {
  const raw = typeof memAvailableMb === 'function' ? memAvailableMb() : memAvailableMb;
  if (raw === undefined) {
    return readLinuxMemAvailableMb({ platform });
  }
  if (raw == null || typeof raw === 'boolean' || String(raw).trim() === '') {
    return null;
  }
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

/** Resolve RAM-safe Chrome browser lock slot cap (explicit > INKPRESS_MAX_BROWSERS > min(3, cpus, ramSlots), 0 if < floor). */
export function resolveVideoMaxBrowsers({
  maxBrowsers = null,
  env = process.env,
  memAvailableMb = undefined,
  cpus = undefined,
  platform = process.platform,
} = {}) {
  const { explicitOverride, value } = validateVideoBrowserCapOpts({ maxBrowsers, env });
  if (explicitOverride) return value;

  const availMb = readLiveMemAvailableMb({ memAvailableMb, platform });
  if (availMb == null) {
    return defaultMaxBrowsers({ platform, env });
  }

  const cpuRaw = cpus ?? (typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length);
  const cpuCount = Math.max(1, Math.floor(Number(cpuRaw) || 1));
  const ramSlots = Math.floor(Math.max(0, availMb - RENDER_RAM_FLOOR_MB) / RENDER_PER_WORKER_RAM_MB);
  if (ramSlots < 1) return 0;
  return Math.min(RENDER_DEFAULT_WORKERS, cpuCount, ramSlots);
}

function buildVideoBrowserOpts(opts = {}, effCdpTimeoutMs = RENDER_DEFAULT_CDP_TIMEOUT_MS) {
  const effEnv = opts.env || process.env;
  const effMaxBrowsers = resolveVideoMaxBrowsers({
    maxBrowsers: opts.maxBrowsers,
    env: effEnv,
    memAvailableMb: opts.memAvailableMb,
    cpus: opts.cpus,
    platform: opts.platform,
  });
  return {
    cdpTimeoutMs: effCdpTimeoutMs,
    maxBrowsers: effMaxBrowsers,
    env: effEnv,
    ...(opts.lockDir ? { lockDir: opts.lockDir } : {}),
    ...(opts.lockTimeoutMs != null ? { lockTimeoutMs: opts.lockTimeoutMs } : {}),
  };
}

async function withVideoBrowser(withBrowserFn, fn, opts = {}) {
  const effEnv = opts.env || process.env;
  const effPlatform = opts.platform || process.platform;
  const effCdpTimeoutMs = resolveRenderCdpTimeoutMs(opts, effEnv);
  const { explicitOverride, value: explicitCap } = validateVideoBrowserCapOpts({
    maxBrowsers: opts.maxBrowsers,
    env: effEnv,
  });
  const preMemMb = readLiveMemAvailableMb({ memAvailableMb: opts.memAvailableMb, platform: effPlatform });
  const effMaxBrowsers = explicitOverride
    ? explicitCap
    : resolveVideoMaxBrowsers({
        env: effEnv,
        memAvailableMb: preMemMb,
        cpus: opts.cpus,
        platform: effPlatform,
      });
  if (!explicitOverride && effMaxBrowsers < 1) {
    const err = new Error(
      `Insufficient free RAM to launch Chrome (${preMemMb} MiB available; requires >= ${RENDER_RAM_FLOOR_MB + RENDER_PER_WORKER_RAM_MB} MiB to keep >= ${RENDER_RAM_FLOOR_MB} MiB / 2 GiB RAM floor free; set INKPRESS_MAX_BROWSERS=1 to override)`,
    );
    err.nonRecoverable = true;
    throw err;
  }

  const wrappedFn = async (browser, preMemForCallback) => {
    const postMemMb = readLiveMemAvailableMb({ memAvailableMb: opts.memAvailableMb, platform: effPlatform });
    if (!explicitOverride && postMemMb != null && postMemMb < RENDER_RAM_FLOOR_MB) {
      const err = new Error(
        `Insufficient free RAM after Chrome lock/launch (${postMemMb} MiB available < ${RENDER_RAM_FLOOR_MB} MiB / 2 GiB RAM floor; closing Chrome before opening stage tabs; set INKPRESS_MAX_BROWSERS=1 to override)`,
      );
      err.nonRecoverable = true;
      throw err;
    }
    return fn(browser, { preMemMb: preMemForCallback, postMemMb, maxBrowsers: effMaxBrowsers });
  };

  const useTwoPhaseLock = !explicitOverride && (withBrowserFn === withBrowser || typeof opts.acquireLockFn === 'function');
  if (!useTwoPhaseLock) {
    const browserOpts = {
      cdpTimeoutMs: effCdpTimeoutMs,
      maxBrowsers: effMaxBrowsers,
      env: effEnv,
      ...(opts.lockDir ? { lockDir: opts.lockDir } : {}),
      ...(opts.lockTimeoutMs != null ? { lockTimeoutMs: opts.lockTimeoutMs } : {}),
    };
    return withBrowserFn((browser) => wrappedFn(browser, preMemMb), browserOpts);
  }

  const lockFn = typeof opts.acquireLockFn === 'function' ? opts.acquireLockFn : acquireBrowserLock;
  const hostLock = await lockFn({
    maxBrowsers: effMaxBrowsers,
    lockDir: opts.lockDir,
    lockTimeoutMs: opts.lockTimeoutMs,
    env: effEnv,
  });
  let innerLockDir = null;
  try {
    const postLockMemMb = readLiveMemAvailableMb({ memAvailableMb: opts.memAvailableMb, platform: effPlatform });
    const postLockMax = resolveVideoMaxBrowsers({
      env: effEnv,
      memAvailableMb: postLockMemMb,
      cpus: opts.cpus,
      platform: effPlatform,
    });
    if (postLockMax < 1) {
      const err = new Error(
        `Insufficient free RAM after acquiring Chrome lock slot (${postLockMemMb} MiB available; requires >= ${RENDER_RAM_FLOOR_MB + RENDER_PER_WORKER_RAM_MB} MiB to keep >= ${RENDER_RAM_FLOOR_MB} MiB / 2 GiB RAM floor free; aborting before Chrome launch; set INKPRESS_MAX_BROWSERS=1 to override)`,
      );
      err.nonRecoverable = true;
      throw err;
    }
    innerLockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-inner-lock-'));
    const innerBrowserOpts = {
      cdpTimeoutMs: effCdpTimeoutMs,
      maxBrowsers: 1,
      lockDir: innerLockDir,
      env: effEnv,
      ...(opts.lockTimeoutMs != null ? { lockTimeoutMs: opts.lockTimeoutMs } : {}),
    };
    const effectivePreMemMb = postLockMemMb !== undefined ? postLockMemMb : preMemMb;
    return await withBrowserFn((browser) => wrappedFn(browser, effectivePreMemMb), innerBrowserOpts);
  } finally {
    if (innerLockDir) {
      try { fs.rmSync(innerLockDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
    }
    await hostLock.release();
  }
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
    const w = Math.min(explicit, ramMaxWorkers, frames);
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

export function createRenderCoordinator({
  totalFrames,
  workers,
  batchSize,
  maxBufferedFrames = null,
  maxBufferedBytes = null,
  memAvailableMb = undefined,
  onAbort = null,
} = {}) {
  const safeTotalFrames = Math.max(1, Math.floor(Number(totalFrames) || 1));
  const safeWorkers = Math.max(1, Math.floor(Number(workers) || 1));
  const safeBatchSize = Math.max(1, Math.floor(Number(batchSize) || 1));
  const effMaxBufferedFrames = (maxBufferedFrames != null && Number.isFinite(Number(maxBufferedFrames)) && Number(maxBufferedFrames) >= 1)
    ? Math.floor(Number(maxBufferedFrames))
    : Math.max(RENDER_MAX_BUFFERED_FRAMES_MIN, safeWorkers * safeBatchSize * 2);
  const effMaxBufferedBytes = (maxBufferedBytes != null && Number.isFinite(Number(maxBufferedBytes)) && Number(maxBufferedBytes) >= 1)
    ? Math.floor(Number(maxBufferedBytes))
    : RENDER_MAX_BUFFERED_BYTES;

  const retryBatches = [];
  let nextBatchStart = 0;
  let nextWriteFrame = 0;
  let inFlightBatches = 0;
  let activeWorkerCount = 1;
  let allWorkersDone = false;
  let bufferedBytes = 0;
  const pendingFrames = new Map();
  const workerRenderedCounts = new Array(safeWorkers).fill(0);
  let aborted = false;
  let abortError = null;
  let lastShedAtMs = 0;
  let writerWake = null;
  const producerWaiters = new Set();
  const workWaiters = new Set();
  const staggerWaiters = new Set();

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

  const wakeWorkWaiters = () => {
    for (const w of Array.from(workWaiters)) {
      workWaiters.delete(w);
      w();
    }
  };

  const wakeStaggers = () => {
    for (const w of Array.from(staggerWaiters)) {
      staggerWaiters.delete(w);
      w();
    }
  };

  const hasUnclaimedWork = () => retryBatches.length > 0 || nextBatchStart < safeTotalFrames;

  const sleepAbortable = (ms, isSessionEnded = () => false) => {
    if (ms <= 0 || aborted || isSessionEnded() || !hasUnclaimedWork()) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        staggerWaiters.delete(finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      timer.unref?.();
      staggerWaiters.add(finish);
      if (aborted || isSessionEnded() || !hasUnclaimedWork()) finish();
    });
  };

  const abortAll = (err) => {
    if (!abortError && err) abortError = err;
    if (aborted) return;
    aborted = true;
    wakeWriter();
    wakeProducers();
    wakeWorkWaiters();
    wakeStaggers();
    if (typeof onAbort === 'function') {
      try { onAbort(err); } catch {}
    }
  };

  const hasUrgentRetry = (frameIndex) => (
    retryBatches.length > 0
    && retryBatches[0].start < frameIndex
    && (retryBatches[0].start <= nextWriteFrame || activeWorkerCount <= 1)
  );

  const waitForBufferSpace = async (frameIndex, isSessionEnded = () => false) => {
    while (
      !aborted
      && !isSessionEnded()
      && frameIndex > nextWriteFrame
      && (pendingFrames.size >= effMaxBufferedFrames || bufferedBytes >= effMaxBufferedBytes)
    ) {
      if (hasUrgentRetry(frameIndex)) return 'yield';
      await new Promise((resolve) => {
        if (
          aborted
          || isSessionEnded()
          || frameIndex <= nextWriteFrame
          || hasUrgentRetry(frameIndex)
          || (pendingFrames.size < effMaxBufferedFrames && bufferedBytes < effMaxBufferedBytes)
        ) {
          resolve();
          return;
        }
        producerWaiters.add(resolve);
      });
    }
    if (aborted) return 'aborted';
    if (isSessionEnded()) return 'session-ended';
    return 'ok';
  };

  const waitForWorkOrDone = () => new Promise((resolve) => {
    if (aborted || hasUnclaimedWork() || inFlightBatches === 0) {
      resolve();
      return;
    }
    workWaiters.add(resolve);
  });

  const claimNextBatch = (workerId) => {
    if (aborted || !hasUnclaimedWork()) return null;
    if (workerId > 0) {
      const liveMb = readLiveMemAvailableMb({ memAvailableMb });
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
    let batch;
    if (retryBatches.length > 0) {
      batch = retryBatches.shift();
    } else {
      const start = nextBatchStart;
      const end = Math.min(safeTotalFrames, start + safeBatchSize);
      nextBatchStart = end;
      batch = { start, end, attempts: 0 };
    }
    inFlightBatches++;
    if (!hasUnclaimedWork()) wakeStaggers();
    return batch;
  };

  const releaseBatch = (batch, requeueFromFrame = null, incrementAttempt = false) => {
    if (!batch) return;
    inFlightBatches = Math.max(0, inFlightBatches - 1);
    if (requeueFromFrame != null && requeueFromFrame < batch.end && !aborted) {
      const attempts = batch.attempts + (incrementAttempt ? 1 : 0);
      retryBatches.push({ start: requeueFromFrame, end: batch.end, attempts });
      retryBatches.sort((a, b) => a.start - b.start);
    }
    wakeProducers();
    wakeWorkWaiters();
  };

  const pushFrame = (workerId, frameIndex, jpg) => {
    if (aborted || frameIndex < nextWriteFrame || pendingFrames.has(frameIndex)) return false;
    pendingFrames.set(frameIndex, jpg);
    bufferedBytes += jpg.length;
    if (workerId >= 0 && workerId < workerRenderedCounts.length) {
      workerRenderedCounts[workerId]++;
    }
    wakeWriter();
    return true;
  };

  const takeNextFrame = () => {
    if (!pendingFrames.has(nextWriteFrame)) return null;
    const jpg = pendingFrames.get(nextWriteFrame);
    pendingFrames.delete(nextWriteFrame);
    bufferedBytes = Math.max(0, bufferedBytes - jpg.length);
    nextWriteFrame++;
    wakeProducers();
    return jpg;
  };

  const waitForNextFrame = () => new Promise((resolve) => {
    if (pendingFrames.has(nextWriteFrame) || aborted || allWorkersDone) {
      resolve();
      return;
    }
    writerWake = resolve;
  });

  return {
    isAborted: () => aborted,
    getAbortError: () => abortError,
    isAllWorkersDone: () => allWorkersDone,
    hasRemainingWork: hasUnclaimedWork,
    getInFlightBatches: () => inFlightBatches,
    getNextWriteFrame: () => nextWriteFrame,
    getWorkersUsed: () => Math.max(1, workerRenderedCounts.filter((c) => c > 0).length),
    getWorkerRenderedCount: (workerId) => workerRenderedCounts[workerId] || 0,
    getPendingCount: () => pendingFrames.size,
    getBufferedBytes: () => bufferedBytes,
    getRetryBatchesCount: () => retryBatches.length,
    markAllWorkersDone: () => {
      allWorkersDone = true;
      wakeWriter();
    },
    wakeStaggers,
    wakeProducers,
    wakeWriter,
    wakeWorkWaiters,
    sleepAbortable,
    abortAll,
    waitForBufferSpace,
    waitForWorkOrDone,
    claimNextBatch,
    releaseBatch,
    pushFrame,
    takeNextFrame,
    waitForNextFrame,
    enterExtraWorker: () => { activeWorkerCount++; },
    leaveExtraWorker: () => {
      activeWorkerCount = Math.max(1, activeWorkerCount - 1);
      wakeProducers();
      wakeWorkWaiters();
    },
  };
}

export async function renderFramesAndMux({
  episode,
  assetsSrc,
  cues,
  numbers,
  sceneId = null,
  fullEpisode = null,
  look,
  pal,
  fps,
  audioWavPath,
  outPath,
  workers = null,
  dedup = true,
  cdpTimeoutMs = null,
  maxBytes = null,
  workerStaggerMs = RENDER_WORKER_STAGGER_MS,
  withBrowserFn = withBrowser,
  memAvailableMb = undefined,
  cpus = undefined,
  platform = process.platform,
  maxBrowsers = null,
  lockDir = null,
  lockTimeoutMs = null,
  acquireLockFn = undefined,
  env = process.env,
}) {
  validateVideoBrowserCapOpts({ maxBrowsers, env });
  const effCdpTimeoutMs = resolveRenderCdpTimeoutMs({ cdpTimeoutMs }, env);
  resolveFfmpegOrThrow();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-render-'));
  const stageHtmlPath = path.join(tmpDir, 'video-stage.html');
  const rawVideoPath = path.join(tmpDir, 'raw-video.mp4');
  const useDedup = dedup !== false;
  const capLimit = (maxBytes != null && Number.isFinite(Number(maxBytes)) && Number(maxBytes) > 0)
    ? Math.min(VIDEO_MAX_BYTES, Number(maxBytes))
    : VIDEO_MAX_BYTES;
  const effStaggerMs = Number.isFinite(Number(workerStaggerMs)) && Number(workerStaggerMs) >= 0
    ? Number(workerStaggerMs)
    : RENDER_WORKER_STAGGER_MS;
  const startedAt = Date.now();

  try {
    fs.writeFileSync(stageHtmlPath, buildVideoStageHtml({
      episode,
      assetsSrc,
      cues,
      numbers,
      sceneId,
      fullEpisode,
      look,
      pal,
      fps,
    }), 'utf8');

    let initialized = false;
    let dur = 0;
    let totalFrames = 0;
    let plan = null;
    let workersUsed = 1;
    const dedupStats = { captured: 0, reused: 0, total: 0 };

    let ff = null;
    let ffDone = null;
    let ffEnded = false;
    let finishFf = async () => {};
    let nextSingleFrame = 0;
    let multi = null;
    const extraWorkerSettled = [];
    let writerLoopPromise = null;
    let worker0Recoveries = 0;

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
      })()`, { timeoutMs: effCdpTimeoutMs });
      if (!needsCapture && allowDedup && cacheState.lastJpg != null) {
        cacheState.lastFrameIndex = frameIndex;
        dedupStats.reused++;
        return cacheState.lastJpg;
      }
      const jpg = await workerPage.jpeg({ skipRaf: true, quality: 92, timeoutMs: effCdpTimeoutMs });
      cacheState.lastFrameIndex = frameIndex;
      cacheState.lastJpg = useDedup ? jpg : null;
      dedupStats.captured++;
      return jpg;
    };

    const captureFrameWithRetry = async (workerPage, tt, cacheState, frameIndex) => {
      try {
        return await captureFrameOnPage(workerPage, tt, cacheState, frameIndex);
      } catch (err) {
        if (workerPage.errors.length > 0 || !isRecoverableCdpError(err)) {
          throw err;
        }
        cacheState.lastJpg = null;
        cacheState.lastFrameIndex = -1;
        await workerPage.eval('window.__inkRenderPrevParts = null; true', { timeoutMs: effCdpTimeoutMs }).catch(() => {});
        return captureFrameOnPage(workerPage, tt, cacheState, frameIndex);
      }
    };

    const spawnFfmpeg = () => {
      ff = cp.spawn('ffmpeg', [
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
      ffDone = new Promise((res, rej) => {
        ff.once('error', rej);
        ff.once('exit', (code, signal) => {
          if (code === 0) res();
          else rej(new Error(`ffmpeg pipe exited ${code != null ? code : signal}: ${ffErr.trim()}`));
        });
      });

      finishFf = async ({ kill = false } = {}) => {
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
    };

    const createMultiPipeline = () => {
      const coord = createRenderCoordinator({
        totalFrames,
        workers: plan.workers,
        batchSize: plan.batchSize,
        memAvailableMb,
        onAbort: () => {
          try { ff.stdin.destroy(); } catch {}
          try {
            if (ff.exitCode === null && ff.signalCode === null) ff.kill('SIGTERM');
          } catch {}
        },
      });

      ff.stdin.on('error', (err) => {
        if (!coord.isAborted() && !ffEnded) coord.abortAll(new Error(`ffmpeg stdin error: ${err.message}`));
      });
      ffDone.catch((err) => {
        if (!coord.isAborted()) coord.abortAll(err);
      });

      const writeToFfmpeg = (chunk) => new Promise((resolve, reject) => {
        if (coord.isAborted()) {
          reject(coord.getAbortError() || new Error('Render aborted'));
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
        const onClose = () => { cleanup(); reject(coord.getAbortError() || new Error('ffmpeg stdin closed unexpectedly')); };
        const onErr = (err) => { cleanup(); reject(err); };
        ff.stdin.on('drain', onDrain);
        ff.stdin.on('close', onClose);
        ff.stdin.on('error', onErr);
      });

      writerLoopPromise = (async () => {
        try {
          while (coord.getNextWriteFrame() < totalFrames && !coord.isAborted()) {
            const jpg = coord.takeNextFrame();
            if (jpg == null) {
              if (coord.isAllWorkersDone()) break;
              await coord.waitForNextFrame();
              continue;
            }
            await writeToFfmpeg(jpg);
          }
        } catch (err) {
          coord.abortAll(err);
          throw err;
        }
      })();
      writerLoopPromise.catch(() => {}); // Prevent unhandledRejection before Worker 0 finishes cleanup

      const runExtraTab = async (browser, workerId, isSessionEnded = () => false) => {
        coord.enterExtraWorker();
        try {
          if (effStaggerMs > 0) {
            await coord.sleepAbortable(workerId * effStaggerMs, isSessionEnded);
          }
          if (coord.isAborted() || isSessionEnded() || !coord.hasRemainingWork()) return false;
          const liveMb = readLiveMemAvailableMb({ memAvailableMb, platform });
          if (liveMb != null && liveMb < RENDER_RAM_FLOOR_MB + workerId * RENDER_PER_TAB_RAM_MB) {
            return false;
          }
          let extraPage = null;
          let activeBatch = null;
          let currentFrame = 0;
          try {
            extraPage = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
            if (coord.isAborted() || isSessionEnded()) {
              return coord.getWorkerRenderedCount(workerId) > 0;
            }
            const cacheState = { lastJpg: null, lastFrameIndex: -1 };
            while (!coord.isAborted() && !isSessionEnded()) {
              const batch = coord.claimNextBatch(workerId);
              if (!batch) break;
              activeBatch = batch;
              currentFrame = batch.start;
              if (!isBatchContiguous(batch.start, cacheState)) {
                cacheState.lastJpg = null;
                cacheState.lastFrameIndex = -1;
                await extraPage.eval('window.__inkRenderPrevParts = null; true', { timeoutMs: effCdpTimeoutMs });
              }
              for (let f = batch.start; f < batch.end; f++) {
                currentFrame = f;
                if (coord.isAborted() || isSessionEnded()) break;
                const space = await coord.waitForBufferSpace(f, isSessionEnded);
                if (space === 'aborted' || space === 'session-ended' || coord.isAborted() || isSessionEnded()) break;
                if (space === 'yield') {
                  coord.releaseBatch(activeBatch, f, false);
                  activeBatch = null;
                  break;
                }
                const tt = f / fps;
                const jpg = await captureFrameWithRetry(extraPage, tt, cacheState, f);
                if (extraPage.errors.length > 0) {
                  const err = new Error(`Console/page errors during video render (worker ${workerId}): ${extraPage.errors.join('; ')}`);
                  err.nonRecoverable = true;
                  throw err;
                }
                if (coord.isAborted() || isSessionEnded()) break;
                coord.pushFrame(workerId, f, jpg);
                currentFrame = f + 1;
              }
              if (activeBatch) {
                const unfinished = coord.isAborted() || isSessionEnded();
                coord.releaseBatch(activeBatch, unfinished ? currentFrame : null, false);
                activeBatch = null;
              }
            }
            if (extraPage.errors.length > 0) {
              const err = new Error(`Console/page errors during video render (worker ${workerId}): ${extraPage.errors.join('; ')}`);
              err.nonRecoverable = true;
              throw err;
            }
            return coord.getWorkerRenderedCount(workerId) > 0;
          } catch (err) {
            if (activeBatch) {
              const exhausted = activeBatch.attempts >= RENDER_MAX_BATCH_RETRIES;
              coord.releaseBatch(activeBatch, currentFrame, true);
              activeBatch = null;
              if (exhausted && err && typeof err === 'object') err.nonRecoverable = true;
            }
            if (!coord.isAborted() && (!extraPage || extraPage.errors.length === 0) && isRecoverableCdpError(err)) {
              process.stderr.write(`[ink-video] WARN worker ${workerId} tab shed after recoverable CDP error: ${err?.message || err}\n`);
              return coord.getWorkerRenderedCount(workerId) > 0;
            }
            coord.abortAll(err);
            throw err;
          } finally {
            try { await extraPage?.close(); } catch {}
          }
        } finally {
          coord.leaveExtraWorker();
        }
      };

      return {
        ...coord,
        runExtraTab,
      };
    };

    for (;;) {
      let w0Result = 'done';
      try {
        w0Result = await withVideoBrowser(withBrowserFn, async (browser, memInfo) => {
          let page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
          let sessionEnded = false;
          const sessionExtraPromises = [];
          try {
            if (!initialized) {
              dur = await page.eval(
                '(window.__inkVideo && window.__inkVideo.dur) || (window.__ink && window.__ink.dur) || 1',
                { timeoutMs: effCdpTimeoutMs },
              );
              totalFrames = computeTotalFrames(dur, fps);
              dedupStats.total = totalFrames;

              plan = planRenderWorkers({
                totalFrames,
                requestedWorkers: workers,
                env,
                cpus,
                platform,
                memAvailableMb: memInfo.postMemMb,
                burstMemAvailableMb: memInfo.preMemMb,
                alreadyRunningWorkers: 1,
              });

              spawnFfmpeg();
              initialized = true;

              if (plan.workers <= 1) {
                ff.stdin.on('error', () => {});
              } else {
                multi = createMultiPipeline();
              }
            }

            if (plan.workers > 1 && multi && !multi.isAborted() && multi.hasRemainingWork()) {
              for (let w = 1; w < plan.workers; w++) {
                const wp = multi.runExtraTab(browser, w, () => sessionEnded);
                wp.catch(() => {}); // Prevent unhandledRejection before Worker 0 finishes cleanup
                sessionExtraPromises.push(wp);
              }
            }

            if (plan.workers <= 1) {
              const cacheState = { lastJpg: null, lastFrameIndex: -1 };
              while (nextSingleFrame < totalFrames) {
                try {
                  const tt = nextSingleFrame / fps;
                  const jpg = await captureFrameWithRetry(page, tt, cacheState, nextSingleFrame);
                  if (page.errors.length > 0) {
                    throw new Error(`Console/page errors during video render: ${page.errors.join('; ')}`);
                  }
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
                  nextSingleFrame++;
                } catch (err) {
                  if (page.errors.length > 0 || !isRecoverableCdpError(err) || worker0Recoveries >= RENDER_MAX_WORKER0_RECOVERIES) {
                    throw err;
                  }
                  worker0Recoveries++;
                  process.stderr.write(`[ink-video] WARN worker 0 CDP timeout at frame ${nextSingleFrame}; recovering (${worker0Recoveries}/${RENDER_MAX_WORKER0_RECOVERIES})\n`);
                  cacheState.lastJpg = null;
                  cacheState.lastFrameIndex = -1;
                  try { await page.close(); } catch {}
                  try {
                    page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
                  } catch (reopenErr) {
                    if (isRecoverableCdpError(reopenErr)) return 'restart-browser';
                    throw reopenErr;
                  }
                }
              }
              if (page.errors.length > 0) {
                throw new Error(`Console/page errors during video render: ${page.errors.join('; ')}`);
              }
              ffEnded = true;
              ff.stdin.end();
              await ffDone;
              workersUsed = 1;
              return 'done';
            }

            const cacheState = { lastJpg: null, lastFrameIndex: -1 };
            while (!multi.isAborted()) {
              const batch = multi.claimNextBatch(0);
              if (!batch) {
                if (!multi.isAborted() && multi.getInFlightBatches() > 0) {
                  await multi.waitForWorkOrDone();
                  continue;
                }
                break;
              }
              let activeBatch = batch;
              let currentFrame = batch.start;
              try {
                if (!isBatchContiguous(batch.start, cacheState)) {
                  cacheState.lastJpg = null;
                  cacheState.lastFrameIndex = -1;
                  await page.eval('window.__inkRenderPrevParts = null; true', { timeoutMs: effCdpTimeoutMs });
                }
                for (let f = batch.start; f < batch.end; f++) {
                  currentFrame = f;
                  if (multi.isAborted()) break;
                  const space = await multi.waitForBufferSpace(f);
                  if (space === 'aborted' || space === 'session-ended' || multi.isAborted()) break;
                  if (space === 'yield') {
                    multi.releaseBatch(activeBatch, f, false);
                    activeBatch = null;
                    break;
                  }
                  const tt = f / fps;
                  const jpg = await captureFrameWithRetry(page, tt, cacheState, f);
                  if (page.errors.length > 0) {
                    const err = new Error(`Console/page errors during video render (worker 0): ${page.errors.join('; ')}`);
                    err.nonRecoverable = true;
                    throw err;
                  }
                  if (multi.isAborted()) break;
                  multi.pushFrame(0, f, jpg);
                  currentFrame = f + 1;
                }
                if (activeBatch) {
                  multi.releaseBatch(activeBatch, multi.isAborted() ? currentFrame : null, false);
                  activeBatch = null;
                }
              } catch (err) {
                if (activeBatch) {
                  const exhausted = activeBatch.attempts >= RENDER_MAX_BATCH_RETRIES;
                  multi.releaseBatch(activeBatch, currentFrame, true);
                  activeBatch = null;
                  if (exhausted && err && typeof err === 'object') err.nonRecoverable = true;
                }
                if (
                  page.errors.length > 0
                  || multi.isAborted()
                  || !isRecoverableCdpError(err)
                  || worker0Recoveries >= RENDER_MAX_WORKER0_RECOVERIES
                ) {
                  multi.abortAll(err);
                  throw err;
                }
                worker0Recoveries++;
                process.stderr.write(`[ink-video] WARN worker 0 CDP timeout at frame ${currentFrame}; recovering (${worker0Recoveries}/${RENDER_MAX_WORKER0_RECOVERIES})\n`);
                cacheState.lastJpg = null;
                cacheState.lastFrameIndex = -1;
                try { await page.close(); } catch {}
                try {
                  page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
                } catch (reopenErr) {
                  if (isRecoverableCdpError(reopenErr)) return 'restart-browser';
                  multi.abortAll(reopenErr);
                  throw reopenErr;
                }
              }
            }
            if (page.errors.length > 0) {
              const err = new Error(`Console/page errors during video render (worker 0): ${page.errors.join('; ')}`);
              multi.abortAll(err);
              throw err;
            }
            return 'done';
          } finally {
            sessionEnded = true;
            if (multi) {
              multi.wakeStaggers();
              multi.wakeProducers();
            }
            try { await page?.close(); } catch {}
            if (sessionExtraPromises.length > 0) {
              const settled = await Promise.allSettled(sessionExtraPromises);
              extraWorkerSettled.push(...settled);
            }
          }
        }, { maxBrowsers, lockDir, lockTimeoutMs, acquireLockFn, memAvailableMb, cpus, platform, env, cdpTimeoutMs: effCdpTimeoutMs });
      } catch (outerErr) {
        if ((!multi || !multi.isAborted()) && isRecoverableCdpError(outerErr) && worker0Recoveries < RENDER_MAX_WORKER0_RECOVERIES) {
          worker0Recoveries++;
          process.stderr.write(`[ink-video] WARN worker 0 browser session error; restarting (${worker0Recoveries}/${RENDER_MAX_WORKER0_RECOVERIES}): ${outerErr?.message || outerErr}\n`);
          continue;
        }
        if (multi) multi.abortAll(outerErr);
        await finishFf({ kill: true });
        throw outerErr;
      }
      if (w0Result === 'restart-browser' && (!multi || !multi.isAborted())) continue;
      break;
    }

    if (multi) {
      multi.markAllWorkersDone();
      const [writerSettled] = await Promise.allSettled([writerLoopPromise]);
      const firstRejected = [...extraWorkerSettled, writerSettled].find((s) => s.status === 'rejected');
      if (multi.isAborted() || firstRejected) {
        await finishFf({ kill: true });
        throw multi.getAbortError() || firstRejected?.reason || new Error('Parallel video render failed');
      }
      if (multi.getNextWriteFrame() !== totalFrames) {
        await finishFf({ kill: true });
        throw new Error(`Parallel video render frame mismatch: wrote ${multi.getNextWriteFrame()} of ${totalFrames} frames`);
      }
      workersUsed = multi.getWorkersUsed();
      ffEnded = true;
      ff.stdin.end();
      await ffDone;
    }

    let wavToMux = audioWavPath;
    const isSilent = !wavToMux || !fs.existsSync(wavToMux);
    if (isSilent) {
      wavToMux = path.join(tmpDir, 'silent.wav');
      const silence = createSilenceSamples(Math.max(0.5, dur), 48000);
      fs.writeFileSync(wavToMux, encodeWav(silence, 48000));
    }

    let cap = computeVideoBitrateCap(dur, { budgetMb: 18.4 });
    let bytes = runFfmpegEncodeFromRaw({ rawVideoPath, audioWavPath: wavToMux, outPath, durSec: dur, cap, isSilent, maxBytes: capLimit });
    for (let attempt = 1; (bytes <= 0 || bytes > capLimit) && attempt <= 3; attempt++) {
      cap = tightenBitrateCap(dur, attempt);
      bytes = runFfmpegEncodeFromRaw({ rawVideoPath, audioWavPath: wavToMux, outPath, durSec: dur, cap, isSilent, maxBytes: capLimit });
    }
    if (bytes <= 0 || bytes > capLimit) {
      throw new Error(`Encoded MP4 (${bytes} bytes) still exceeds cap (${capLimit} bytes)`);
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    process.stderr.write(`[render] backend=local tasks=${workersUsed} frames=${totalFrames} bytes=${bytes} elapsed=${elapsedSec}s\n`);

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

let videoStageVmCache = null;
function loadVideoStageVm() {
  const absPath = path.join(ROOT, 'engine', 'video-stage.js');
  const stat = fs.statSync(absPath);
  if (videoStageVmCache && videoStageVmCache.mtimeMs === stat.mtimeMs && videoStageVmCache.size === stat.size) {
    return videoStageVmCache.ctx;
  }
  const ctx = vm.createContext({
    Ink: {},
    console: { warn() {}, log() {}, error() {} },
  });
  vm.runInContext(fs.readFileSync(absPath, 'utf8'), ctx, {
    filename: 'engine/video-stage.js',
  });
  videoStageVmCache = { mtimeMs: stat.mtimeMs, size: stat.size, ctx };
  return ctx;
}

function computeEpisodeTimelineMeta(episode, cues = null, sceneId = null, opts = {}) {
  try {
    const ctx = loadVideoStageVm();
    const compileOpts = { sceneId: sceneId || null };
    const rawPP = opts?.pointPauseSec ?? cues?.pointPauseSec;
    if (rawPP !== null && rawPP !== undefined && rawPP !== '' && typeof rawPP !== 'boolean') {
      const pp = Number(rawPP);
      if (Number.isFinite(pp) && pp > 0) compileOpts.pointPauseSec = pp;
    }
    const tl = ctx.Ink.video.compileTimeline(episode, cues || null, compileOpts);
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
  fullEpisode = null,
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
      fullEpisode,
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

/** Offload rendering + muxing to Cloud Run / Colab with direct local segment mux when < 19.8 MB and clean fallback ladder. */
export async function renderFramesViaCloud({
  episode,
  assetsSrc,
  cues = null,
  numbers = {},
  sceneId = null,
  fullEpisode = null,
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
  directMux = true,
  maxBytes = null,
  directMuxMaxBytes = null,
  cdpTimeoutMs = null,
  maxBrowsers = null,
  lockDir = null,
  lockTimeoutMs = null,
  memAvailableMb = undefined,
  cpus = undefined,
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
  const useDirectMux = directMux !== false;
  const capLimit = (maxBytes != null && Number.isFinite(Number(maxBytes)) && Number(maxBytes) > 0)
    ? Math.min(VIDEO_MAX_BYTES, Number(maxBytes))
    : VIDEO_MAX_BYTES;
  const directMuxLimit = (directMuxMaxBytes != null && Number.isFinite(Number(directMuxMaxBytes)) && Number(directMuxMaxBytes) > 0)
    ? Math.min(capLimit, Number(directMuxMaxBytes))
    : capLimit;
  const startedAt = Date.now();

  let fallbackReason = null;
  const staged = stageCloudRenderDir({
    episode,
    assetsSrc,
    cues,
    numbers,
    sceneId,
    fullEpisode,
    look,
    pal,
    fps: effFps,
    audioWavPath,
  });
  const cloudVideoPath = path.join(staged.stageDir, 'cloud-video.mp4');

  const tasksLabelFor = (backend) => (
    backend === 'cloud'
      ? (tasks != null && String(tasks).trim() !== '' ? String(tasks).trim() : 'auto')
      : '1'
  );

  const buildRemoteArgs = (backend) => {
    const args = [
      '--project', staged.stageDir,
      '--stage', 'stage.html',
    ];
    if (useDirectMux) {
      args.push('--out', cloudVideoPath, '--video-only');
    } else {
      args.push('--audio', staged.audioWavPath, '--out', absOutPath);
    }
    args.push(
      '--fps', String(staged.fps),
      '--format', effFormat,
      '--target-bytes', String(CLOUD_TARGET_BYTES),
      '--workers', String(effCloudWorkers),
    );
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

  try {
    const tryBackend = async (backend, scriptPath) => {
      const label = backend === 'cloud' ? 'Cloud Run' : 'Colab';
      if (!scriptPath) {
        return { ok: false, kind: 'missing', reason: `${label} render script not found` };
      }
      const startBackend = useDirectMux ? `${backend}-video-only` : backend;
      process.stderr.write(`[render] start backend=${startBackend} format=${effFormat} tasks=${tasksLabelFor(backend)} frames=${staged.totalFrames}\n`);
      const run = await runNodeScriptCapture(scriptPath, buildRemoteArgs(backend), env);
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
      const emitCloudFinish = (resObj) => {
        const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
        const tag = resObj.dryRun
          ? `${backend}-dry-run`
          : (resObj.directMux ? `${backend}-direct-mux` : (resObj.reencoded ? `${backend}-reencoded` : backend));
        process.stderr.write(`[render] backend=${tag} tasks=${tasksLabelFor(backend)} frames=${staged.totalFrames} bytes=${resObj.bytes} elapsed=${elapsedSec}s\n`);
        return resObj;
      };

      if (dryRun) {
        return emitCloudFinish({
          outPath: absOutPath,
          durSec: staged.durSec,
          totalFrames: staged.totalFrames,
          fps: staged.fps,
          bytes: 0,
          dryRun: true,
          directMux: useDirectMux,
          stdout: run.stdout,
          renderBackend: backend,
        });
      }
      if (!useDirectMux) {
        if (!fs.existsSync(absOutPath)) {
          throw new Error(`${backend} render exited 0 without creating ${absOutPath}`);
        }
        const bytes = fs.statSync(absOutPath).size;
        if (bytes <= 0 || bytes > capLimit) {
          throw new Error(`${backend} render output size (${bytes} bytes) out of range (1..${capLimit})`);
        }
        return emitCloudFinish({
          outPath: absOutPath,
          durSec: staged.durSec,
          totalFrames: staged.totalFrames,
          fps: staged.fps,
          bytes,
          stdout: run.stdout,
          renderBackend: backend,
          directMux: false,
          reencoded: false,
        });
      }

      if (!fs.existsSync(cloudVideoPath)) {
        throw new Error(`${backend} --video-only render exited 0 without creating ${cloudVideoPath}`);
      }
      const cloudVideoBytes = fs.statSync(cloudVideoPath).size;
      if (cloudVideoBytes <= 0) {
        throw new Error(`${backend} --video-only render created empty file ${cloudVideoPath}`);
      }

      resolveFfmpegOrThrow();
      const audioKbps = 96;
      const estAudioBytes = Math.ceil(((audioKbps * 1000) / 8) * staged.durSec) + 256 * 1024;

      if (cloudVideoBytes + estAudioBytes < directMuxLimit) {
        try {
          const muxedBytes = runFfmpegDirectMux({
            rawVideoPath: cloudVideoPath,
            audioWavPath: staged.audioWavPath,
            outPath: absOutPath,
            durSec: staged.durSec,
            audioKbps,
            isSilent: staged.generatedSilentAudio,
            maxBytes: directMuxLimit,
          });
          if (muxedBytes > 0 && muxedBytes <= directMuxLimit) {
            return emitCloudFinish({
              outPath: absOutPath,
              durSec: staged.durSec,
              totalFrames: staged.totalFrames,
              fps: staged.fps,
              bytes: muxedBytes,
              stdout: run.stdout,
              renderBackend: backend,
              directMux: true,
              reencoded: false,
            });
          }
          process.stderr.write(`[ink-video] WARN direct mux (${muxedBytes} bytes) exceeded cap (${directMuxLimit}); re-encoding locally\n`);
        } catch (muxErr) {
          process.stderr.write(`[ink-video] WARN direct mux failed (${muxErr?.message || muxErr}); re-encoding locally\n`);
        }
      }

      let cap = computeVideoBitrateCap(staged.durSec, { budgetMb: 18.4 });
      let bytes = runFfmpegEncodeFromRaw({
        rawVideoPath: cloudVideoPath,
        audioWavPath: staged.audioWavPath,
        outPath: absOutPath,
        durSec: staged.durSec,
        cap,
        isSilent: staged.generatedSilentAudio,
        maxBytes: capLimit,
      });
      for (let attemptIdx = 1; (bytes <= 0 || bytes > capLimit) && attemptIdx <= 3; attemptIdx++) {
        cap = tightenBitrateCap(staged.durSec, attemptIdx);
        bytes = runFfmpegEncodeFromRaw({
          rawVideoPath: cloudVideoPath,
          audioWavPath: staged.audioWavPath,
          outPath: absOutPath,
          durSec: staged.durSec,
          cap,
          isSilent: staged.generatedSilentAudio,
          maxBytes: capLimit,
        });
      }
      if (bytes <= 0 || bytes > capLimit) {
        throw new Error(`Re-encoded ${backend} MP4 (${bytes} bytes) out of range (1..${capLimit})`);
      }
      return emitCloudFinish({
        outPath: absOutPath,
        durSec: staged.durSec,
        totalFrames: staged.totalFrames,
        fps: staged.fps,
        bytes,
        cap,
        stdout: run.stdout,
        renderBackend: backend,
        directMux: false,
        reencoded: true,
      });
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
      if (cloudAttempt.ok) {
        if (dryRun) return finishSuccess(cloudAttempt);
        try {
          return finishSuccess(cloudAttempt);
        } catch (finErr) {
          const reason = `Cloud Run finalization failed: ${finErr?.message || finErr}`;
          process.stderr.write(`[ink-video] WARN ${reason}; skipping Colab fallback\n`);
          fallbackReason = reason;
        }
      } else if (cloudAttempt.kind === 'error') {
        if (dryRun) {
          throw new Error(cloudAttempt.reason);
        }
        process.stderr.write(`[ink-video] WARN ${cloudAttempt.reason}; skipping Colab fallback\n`);
        fallbackReason = cloudAttempt.reason;
      } else {
        process.stderr.write(`[ink-video] WARN ${cloudAttempt.reason}; checking Colab fallback\n`);
        const colabAttempt = await tryBackend('colab', resolveColabRenderScript(env));
        if (colabAttempt.ok) {
          if (dryRun) return finishSuccess(colabAttempt);
          try {
            return finishSuccess(colabAttempt);
          } catch (finErr) {
            const reason = `Colab finalization failed: ${finErr?.message || finErr}`;
            process.stderr.write(`[ink-video] WARN ${reason}\n`);
            fallbackReason = `${cloudAttempt.reason}; ${reason}`;
          }
        } else {
          if (dryRun) {
            throw new Error(`${cloudAttempt.reason}; ${colabAttempt.reason}`);
          }
          fallbackReason = `${cloudAttempt.reason}; ${colabAttempt.reason}`;
        }
      }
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
    ...(fullEpisode ? { fullEpisode } : {}),
    look,
    pal,
    fps: effFps,
    audioWavPath,
    outPath: absOutPath,
    workers,
    dedup,
    cdpTimeoutMs,
    ...(maxBrowsers != null ? { maxBrowsers } : {}),
    ...(lockDir ? { lockDir } : {}),
    ...(lockTimeoutMs != null ? { lockTimeoutMs } : {}),
    ...(memAvailableMb !== undefined ? { memAvailableMb } : {}),
    ...(cpus !== undefined ? { cpus } : {}),
    env,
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

export async function dispatchRenderTarget(params, opts = {}) {
  const renderMode = resolveRenderMode(opts);
  const dedup = opts.dedup !== undefined ? Boolean(opts.dedup) : !toBoolFlag(opts.noDedup ?? opts['no-dedup']);
  const cdpTimeoutMs = opts.cdpTimeoutMs ?? opts['cdp-timeout'];
  const effEnv = opts.env || process.env;
  const browserPassThrough = {
    ...(opts.maxBrowsers != null ? { maxBrowsers: opts.maxBrowsers } : {}),
    ...(opts.lockDir ? { lockDir: opts.lockDir } : {}),
    ...(opts.lockTimeoutMs != null ? { lockTimeoutMs: opts.lockTimeoutMs } : {}),
    ...(opts.memAvailableMb !== undefined ? { memAvailableMb: opts.memAvailableMb } : {}),
    ...(opts.cpus !== undefined ? { cpus: opts.cpus } : {}),
    ...(typeof opts.withBrowserFn === 'function' ? { withBrowserFn: opts.withBrowserFn } : {}),
  };
  if (renderMode === 'local') {
    if (toBoolFlag(opts.dryRun ?? opts['dry-run'])) {
      throw new Error('--dry-run requires --cloud or --render cloud|colab|auto');
    }
    const localRes = await renderFramesAndMux({
      ...params,
      dedup,
      cdpTimeoutMs,
      ...(opts.workerStaggerMs !== undefined ? { workerStaggerMs: opts.workerStaggerMs } : {}),
      ...browserPassThrough,
      env: effEnv,
    });
    return { ...localRes, renderBackend: 'local' };
  }
  const directMux = opts.directMux !== undefined
    ? Boolean(opts.directMux)
    : !toBoolFlag(opts.noDirectMux ?? opts['no-direct-mux']);
  return renderFramesViaCloud({
    ...params,
    dedup,
    renderMode,
    tasks: opts.tasks,
    taskTimeout: opts.taskTimeout ?? opts['task-timeout'],
    cloudFormat: opts.cloudFormat ?? opts['cloud-format'] ?? 'png',
    cloudWorkers: opts.cloudWorkers ?? opts['cloud-workers'] ?? 4,
    dryRun: toBoolFlag(opts.dryRun ?? opts['dry-run']),
    directMux,
    maxBytes: opts.maxBytes,
    directMuxMaxBytes: opts.directMuxMaxBytes,
    cdpTimeoutMs,
    ...browserPassThrough,
    env: effEnv,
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

    const explicitCloudFormat = opts.cloudFormat ?? opts['cloud-format'];
    const clipRenderOpts = explicitCloudFormat != null && String(explicitCloudFormat).trim() !== ''
      ? opts
      : { ...opts, cloudFormat: 'jpeg' };

    const res = await dispatchRenderTarget({
      episode: subsetEpisode,
      fullEpisode: bundle.episode,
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
    }, clipRenderOpts);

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

  var classAdapterOpts = {
    look: lookId,
    pal: palId,
    numbers: NUMBERS,
  };
  if (CUES && typeof CUES.pointPauseSec === 'number' && isFinite(CUES.pointPauseSec) && CUES.pointPauseSec > 0) {
    classAdapterOpts.pointPauseSec = CUES.pointPauseSec;
  }
  var adapter = Ink.video.createClassAdapter(EPISODE, ASSETS, CUES, TOY, classAdapterOpts);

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
    'json', 'compact', 'offline', 'visual', 'cloud', 'dry-run', 'no-dedup', 'no-direct-mux',
    'mid', 'no-mid', 'force-visual', 'video-only',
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
  'usage: ink video <init|lint|verify|narrate|build|audit> ...',
  '  ink video init <slug> [--part 1] [--shape build-by-hand|follow-the-data|ground-up] [--style side-by-side|trace-one|break-first|zoom|build-and-break] [--out DIR] [--force]',
  '  ink video lint <ep-dir> [--draft] [--visual] [--look plate|poster] [--pal rose|night] [--scene s01] [--cdp-timeout MS] [--json] [--compact] [--check-gate6]',
  '  ink video verify <ep-dir> [--draft] [--look plate|poster] [--pal rose|night] [--scene s01] [--mid] [--no-mid] [--force-visual] [--check-gate6] [--cdp-timeout MS] [--json] [--compact]',
  '  ink video narrate <ep-dir> [--preset calm-tutor] [--engine kokoro] [--voice tutor] [--rate 0.87] [--point-pause SEC] [--adaptive-wpm[=true|false]] [--offline]',
  '  ink video build <ep-dir> --format stills|clip|video|class|all [--scene s01] [--first 1] [--workers N] [--cloud] [--render local|cloud|colab|auto] [--tasks N|auto] [--task-timeout DUR] [--cloud-format png|jpeg] [--cloud-workers N] [--dry-run] [--no-dedup] [--no-direct-mux] [--cdp-timeout MS] [--draft] [--skip-audit] [--look plate|poster] [--pal rose|night] [--out DIR|FILE]',
  '  ink video audit <ep-dir> [--check-gate6] [--json]',
].join('\n');

function hasJsonIntent(posOrArgv, flags = null) {
  if (flags && (flags.json || flags.compact)) {
    return { json: Boolean(flags.json), compact: Boolean(flags.compact) };
  }
  if (!Array.isArray(posOrArgv)) return { json: false, compact: false };
  return {
    json: posOrArgv.some((a) => a === '--json' || a === '--json=true'),
    compact: posOrArgv.some((a) => a === '--compact' || a === '--compact=true'),
  };
}

function emitVideoError(flags, msg, textFallback = null) {
  const errText = String(msg || 'unknown error');
  if (flags && (flags.json || flags.compact)) {
    const payload = { ok: false, error: errText };
    console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
  } else {
    console.log(textFallback != null ? String(textFallback) : `FAIL video | ${errText}`);
  }
}

export async function runVideo(posOrArgv = [], maybeFlags = null) {
  let pos;
  let flags;
  try {
    if (maybeFlags && typeof maybeFlags === 'object' && !Array.isArray(maybeFlags)) {
      pos = posOrArgv;
      flags = maybeFlags;
    } else {
      ({ pos, flags } = parseFlagsArray(Array.isArray(posOrArgv) ? posOrArgv : []));
    }
  } catch (err) {
    emitVideoError(hasJsonIntent(posOrArgv, maybeFlags), err?.message || String(err));
    return 1;
  }

  const [sub, ...rest] = pos;
  if (flags.help) {
    console.log(VIDEO_USAGE);
    return 0;
  }
  if (!sub) {
    emitVideoError(flags, 'missing video subcommand', VIDEO_USAGE);
    return 1;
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
      if (!rest[0]) {
        emitVideoError(
          flags,
          'missing <ep-dir> for ink video lint',
          'usage: ink video lint <ep-dir> [--draft] [--visual] [--look plate|poster] [--pal rose|night] [--scene s01] [--cdp-timeout MS] [--json] [--compact] [--check-gate6]',
        );
        return 1;
      }
      if (!flags.visual) {
        return runVideoLint(rest[0], flags);
      }
      const draft = Boolean(flags.draft);
      const staticRes = lintVideoEpisode(rest[0], { draft });
      if (flags['check-gate6'] || flags.checkGate6) {
        const g6 = validateGate6Audit(staticRes.epDir);
        if (!g6.ok) staticRes.fails.push(...g6.fails);
        staticRes.ok = staticRes.fails.length === 0;
        staticRes.gate6 = g6;
      }

      const bundle = readEpisodeBundle(rest[0]);
      const profile = loadProfile();
      const look = flags.look || profile.look || 'plate';
      const pal = flags.pal || profile.pal || 'rose';
      if (!ALLOWED_LOOKS.includes(look)) throw new Error(`Invalid --look ${JSON.stringify(look)}`);
      if (!ALLOWED_PALS.includes(pal)) throw new Error(`Invalid --pal ${JSON.stringify(pal)}`);
      const effCdpTimeoutMs = resolveRenderCdpTimeoutMs({ cdpTimeoutMs: flags['cdp-timeout'] ?? flags.cdpTimeoutMs });
      const outDir = path.join(bundle.epDir, 'out');
      fs.mkdirSync(outDir, { recursive: true });
      const stageHtmlPath = path.join(outDir, 'stage.html');
      const stageHtml = buildVideoStageHtml({
        episode: bundle.episode,
        assetsSrc: bundle.assetsSrc,
        cues: draft ? null : bundle.cues,
        numbers: bundle.numbers,
        sceneId: flags.scene || null,
        look,
        pal,
      });
      writeFileIfChanged(stageHtmlPath, stageHtml);
      const visualRes = await withVideoBrowser(withBrowser, async (browser) => {
        const page = await browser.page(pathToFileURL(stageHtmlPath), { cdpTimeoutMs: effCdpTimeoutMs });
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
      }, { cdpTimeoutMs: effCdpTimeoutMs, env: process.env });

      const combinedOk = Boolean(staticRes.ok && visualRes && visualRes.pass);
      if (flags.json || flags.compact) {
        const payload = { ok: combinedOk, static: staticRes, visual: visualRes };
        console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
      } else {
        for (const line of formatVideoLintLines(staticRes)) console.log(line);
        for (const line of formatVisualLintLines(visualRes, relDisplay(stageHtmlPath))) console.log(line);
      }
      return combinedOk ? 0 : 1;
    }

    if (sub === 'verify') {
      const epDir = rest[0];
      if (!epDir) {
        emitVideoError(
          flags,
          'missing <ep-dir> for ink video verify',
          'usage: ink video verify <ep-dir> [--draft] [--look plate|poster] [--pal rose|night] [--scene s01] [--mid] [--no-mid] [--force-visual] [--check-gate6] [--cdp-timeout MS] [--json] [--compact]',
        );
        return 1;
      }
      const noMid = toBoolFlag(flags['no-mid'] || flags.noMid);
      const midOpt = noMid ? false : (flags.mid !== undefined ? toBoolFlag(flags.mid) : true);
      const res = await verifyVideoEpisode(epDir, {
        draft: Boolean(flags.draft),
        look: flags.look,
        pal: flags.pal,
        scene: flags.scene,
        mid: midOpt,
        forceVisual: toBoolFlag(flags['force-visual'] || flags.forceVisual),
        checkGate6: Boolean(flags['check-gate6'] || flags.checkGate6),
        cdpTimeoutMs: flags['cdp-timeout'] ?? flags.cdpTimeoutMs,
        out: flags.out,
      });
      if (flags.json || flags.compact) {
        console.log(flags.compact ? JSON.stringify(res) : JSON.stringify(res, null, 2));
      } else {
        for (const line of formatVideoLintLines(res.static)) console.log(line);
        const stageLabel = res.stageHtmlPath ? relDisplay(res.stageHtmlPath) : '';
        if (res.skippedVisual) {
          for (const line of formatVisualLintLines(null, stageLabel)) console.log(line);
        } else {
          for (const line of formatVisualLintLines(res.visual, stageLabel)) console.log(line);
          console.log(`OK   video stills ${relDisplay(res.stillsDir)} (${res.shots.length} shots + contact-sheet.png)`);
        }
      }
      return res.ok ? 0 : 1;
    }

    if (sub === 'narrate') {
      const epDir = rest[0];
      if (!epDir) {
        emitVideoError(
          flags,
          'missing <ep-dir> for ink video narrate',
          'usage: ink video narrate <ep-dir> [--preset calm-tutor] [--engine kokoro] [--voice tutor] [--rate 0.87] [--point-pause SEC] [--adaptive-wpm[=true|false]] [--offline]',
        );
        return 1;
      }
      const rawAdaptive = flags['adaptive-wpm'] !== undefined ? flags['adaptive-wpm'] : flags.adaptiveWpm;
      const adaptiveWpmOpt = parseTriStateBoolFlag(rawAdaptive, '--adaptive-wpm');
      const res = await narrateVideoEpisode(epDir, {
        preset: flags.preset,
        engine: flags.engine,
        voice: flags.voice,
        rate: flags.rate,
        pointPauseSec: flags['point-pause'] ?? flags.pointPause ?? flags.pointPauseSec,
        adaptiveWpm: adaptiveWpmOpt,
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
        emitVideoError(
          flags,
          'missing <ep-dir> for ink video audit',
          'usage: ink video audit <ep-dir> [--check-gate6] [--json]',
        );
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
        emitVideoError(
          flags,
          !epDir ? 'missing <ep-dir> for ink video build' : `invalid or missing --format ${JSON.stringify(flags.format || '')}`,
          `usage: ink video build <ep-dir> --format ${VIDEO_FORMATS.join('|')} [--scene s01] [--first 1] [--workers N] [--cloud] [--render local|cloud|colab|auto] [--tasks N|auto] [--task-timeout DUR] [--cloud-format png|jpeg] [--cloud-workers N] [--dry-run] [--no-dedup] [--no-direct-mux] [--cdp-timeout MS] [--draft] [--skip-audit] [--look plate|poster] [--pal rose|night] [--out DIR|FILE]`,
        );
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
      const noDirectMux = toBoolFlag(flags['no-direct-mux'] || flags.noDirectMux);
      const common = {
        look: flags.look,
        pal: flags.pal,
        scene: flags.scene,
        first: flags.first,
        fps: flags.fps,
        workers: flags.workers,
        dedup: !noDedup,
        noDedup,
        directMux: !noDirectMux,
        noDirectMux,
        cdpTimeoutMs: flags['cdp-timeout'] ?? flags.cdpTimeoutMs,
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

    emitVideoError(
      flags,
      `unknown video subcommand ${JSON.stringify(sub)}`,
      `unknown video subcommand ${JSON.stringify(sub)} | fix: ${VIDEO_USAGE.split('\n')[0]}`,
    );
    return 1;
  } catch (err) {
    emitVideoError(flags, err?.message || String(err));
    return 1;
  }
}
