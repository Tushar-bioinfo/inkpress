import cp from 'node:child_process';
import { runProfile as runLessonProfile } from './profile.mjs';
import { runSeries } from './series.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { LOCKED_LOOK_FONTS } from './bundle.mjs';
import { ALLOWED_LOOKS, ALLOWED_PALS, ROOT, loadKit, loadProfile } from './kit.mjs';
import { formatLintLines, lintLesson, loadLessonInput, runLessonLint } from './lesson-lint.mjs';
import { buildLessonTimelineAudio, synthesizeLessonAudio } from './audio.mjs';
import { formatVtt } from './audio-text.mjs';

const LESSON_FORMATS = Object.freeze(['page', 'play', 'still', 'video', 'class']);
const LESSON_TOYS = Object.freeze(['dense', 'cosine', 'blank']);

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

function fileToDataUri(absPath, cache) {
  if (cache.has(absPath)) return cache.get(absPath);
  if (!fs.existsSync(absPath)) throw new Error(`Referenced asset not found: ${absPath}`);
  const ext = path.extname(absPath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const uri = `data:${mime};base64,${fs.readFileSync(absPath).toString('base64')}`;
  cache.set(absPath, uri);
  return uri;
}

function inlineCssAssets(cssPath, cache, { allowedFamilies = null } = {}) {
  const dir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, 'utf8');
  css = css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    if (allowedFamilies) {
      const fm = block.match(/font-family:\s*['"]([^'"]+)['"]/i);
      if (fm && !allowedFamilies.has(fm[1])) return '';
    }
    if (!/\.woff2/i.test(block)) return block;
    return block
      .replace(/,\s*url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)/gi, '')
      .replace(/url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)\s*,/gi, '');
  });
  css = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (full, _q, rawUrl) => {
    const clean = rawUrl.trim();
    if (/^(data:|https?:|blob:)/i.test(clean)) return full;
    const rel = clean.split(/[?#]/)[0];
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

function readAttr(attrs, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
}

function relDisplay(absPath) {
  const rel = path.relative(process.cwd(), absPath);
  return rel && !rel.startsWith('..') ? rel : absPath;
}

function defaultOutDir() {
  return path.resolve(process.cwd()) === ROOT ? path.join(ROOT, 'out') : path.join(process.cwd(), 'ink-out');
}

export function pickBeatStillTime(b) {
  const hasPause = (Array.isArray(b?.pauses) && b.pauses.length > 0) || Boolean(b?.hasThink || b?.think);
  const hasQ = typeof b?.q === 'string' && b.q.trim().length > 0;
  if (hasQ && !hasPause) {
    if (typeof b.qAt === 'number' && Number.isFinite(b.qAt)) {
      const opaqueStart = b.qAt + 0.9;
      const opaqueEnd = b.t1 - 0.6;
      if (opaqueStart < opaqueEnd) {
        if (opaqueEnd - opaqueStart >= 0.1) {
          return Math.max(b.t0, Math.min(b.t1 - 0.65, Math.max(b.qAt + 0.95, b.t1 - 0.7)));
        }
        return Math.max(b.t0, (opaqueStart + opaqueEnd) / 2);
      }
      return Math.max(b.t0, Math.min(b.t1 - 0.02, b.qAt + 0.2));
    }
    return Math.max(b.t0, b.t1 - 0.65);
  }
  return Math.max(b.t0, Math.min(b.t1 - 0.02, b.t0 + (b.t1 - b.t0) * 0.995));
}

// Inline every local <link rel=stylesheet> (plus its fonts and images) and every local <script src>, in document order.
function inlineLocalAssets(html, { cache = new Map(), allowedFontFamilies = null, skipScript = () => false } = {}) {
  // Discover stylesheets dynamically from the template and inline them + their font/asset URLs.
  html = html.replace(/<link\b([^>]*)>/gi, (full, attrs) => {
    const rel = readAttr(attrs, 'rel');
    const href = readAttr(attrs, 'href');
    if (rel.toLowerCase() !== 'stylesheet' || !href || /^(data:|https?:|blob:)/i.test(href)) return full;
    const cssPath = path.resolve(ROOT, href);
    if (!fs.existsSync(cssPath)) throw new Error(`Stylesheet not found: ${cssPath}`);
    const allowedFamilies = path.basename(cssPath) === 'fonts.css' ? allowedFontFamilies : null;
    return `<style>\n${inlineCssAssets(cssPath, cache, { allowedFamilies })}\n  </style>`;
  });
  // Discover script tags dynamically from the template in exact load order and inline each file.
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (full, attrs) => {
    const src = readAttr(attrs, 'src');
    if (!src || /^(data:|https?:|blob:)/i.test(src)) return full;
    if (skipScript(src)) return '';
    const jsPath = path.resolve(ROOT, src);
    if (!fs.existsSync(jsPath)) throw new Error(`Script referenced by lesson.html not found: ${jsPath}`);
    return `<script>\n${escapeScriptBody(fs.readFileSync(jsPath, 'utf8'))}\n  </script>`;
  });
  return html;
}

export function buildLessonHtml({ spec, jsSrc, look = 'plate', pal = 'rose', mode = 'step', pruneTour, audioTimings = null, audioClips = null }) {
  const templatePath = path.join(ROOT, 'lesson.html');
  let html = fs.readFileSync(templatePath, 'utf8');
  const cache = new Map();
  const hasLegacyBoard = !Array.isArray(spec?.beats) || !spec.beats.some((b) => b && b.shot);
  // Keep engine/tour.js in --format page (mode === 'step') while lesson.html/test/lesson.test.mjs assert all <script src> tags;
  // omit it in v8 film play/still/video bundles where tour.js is completely unused.
  const shouldPruneTour = pruneTour !== undefined ? Boolean(pruneTour) : (mode !== 'step');
  const allowedFontFamilies = ALLOWED_LOOKS.includes(look) ? LOCKED_LOOK_FONTS : null;

  // Expose q, qAt, and hasThink on window.__lesson.beats for clean still-capture timestamps outside fade-out ramps.
  html = html.replace(
    'mid: b.mid };',
    'mid: b.mid, q: b.q, qAt: b.qAt, hasThink: Array.isArray(b.steps) && b.steps.some(function (s) { return s && s.verb === \'think\'; }) };',
  );

  // Patch URLSearchParams(location.search) defaults while keeping explicit query parameters authoritative.
  const defaults = { lesson: spec.id, look, pal, mode };
  const audioInject = `${audioTimings ? `window.__inkAudioTimings = window.__inkAudioTimings || {}; window.__inkAudioTimings[${JSON.stringify(spec.id)}] = ${JSON.stringify(audioTimings)};\n  ` : ''}${audioClips ? `window.__inkAudioClips = ${JSON.stringify(audioClips)};\n  ` : ''}`;
  const defaultsShim = `<script>
(function () {
  var DEFAULTS = ${JSON.stringify(defaults)};
  var NativeUSP = window.URLSearchParams;
  function PatchedUSP(init) {
    var real = new NativeUSP(init);
    if (init === window.location.search) {
      Object.keys(DEFAULTS).forEach(function (k) {
        if (!real.has(k) && DEFAULTS[k] != null) real.set(k, String(DEFAULTS[k]));
      });
    }
    return real;
  }
  PatchedUSP.prototype = NativeUSP.prototype;
  window.URLSearchParams = PatchedUSP;
  ${audioInject.trim()}
})();
  </script>`;

  const lessonTag = `<script>\n${escapeScriptBody(jsSrc)}\n  </script>`;
  const injected = `${defaultsShim}\n  ${lessonTag}`;

  // Replace the dynamic lessons/ loader BEFORE inlining large engine scripts.
  let replacedLoader = false;
  html = html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs, body) => {
    if (/\bsrc\s*=/.test(attrs)) return full;
    if (!replacedLoader && /lessons\//.test(body) && /(document\.write|createElement|URLSearchParams)/.test(body)) {
      replacedLoader = true;
      return injected;
    }
    return full;
  });

  html = inlineLocalAssets(html, { cache, allowedFontFamilies, skipScript: (src) => !hasLegacyBoard && shouldPruneTour && src === 'engine/tour.js' });

  if (!replacedLoader) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `  ${injected}\n</head>`);
    else html = `${injected}\n${html}`;
  }

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>Inkpress Lesson — ${escapeHtml(spec.id)}</title>`);
  return html;
}

// Class reading mode (V4 Set 7 lock): the lesson's stage pinned in the class shell (engine/class-shell.{css,js}) beside one
// reading column built from its beats. Each beat is one step (its figure move = the beat); a think stop holds the figure at
// its pause until "Show answer", Next or scrolling past; knobs become the slider rows under the figure; the symbols table is
// the closing "Keep this" scene. Everything is inlined, like --format page.
const CLASS_ENGINE = Object.freeze(['engine/vendor/katex/katex.min.js', 'engine/tokens.js', 'engine/riso.js', 'engine/ink.js', 'engine/looks.js', 'engine/parts.js', 'engine/tour.js', 'engine/lmath.js', 'engine/lesson.js', 'engine/class-shell.js']);
export function buildClassHtml({ spec, jsSrc, look = 'plate', pal = 'rose', title, audioTimings = null, audioClips = null } = {}) {
  const cache = new Map();
  const hasLegacyBoard = !Array.isArray(spec?.beats) || !spec.beats.some((b) => b && b.shot);
  const allowedFontFamilies = ALLOWED_LOOKS.includes(look) ? LOCKED_LOOK_FONTS : null;
  const scripts = CLASS_ENGINE.filter((src) => hasLegacyBoard || src !== 'engine/tour.js');
  const opts = { lesson: spec.id, look, pal, title: title || spec.title || null };
  const classAudioSetup = `${audioTimings ? `window.__inkAudioTimings = window.__inkAudioTimings || {}; window.__inkAudioTimings[${JSON.stringify(spec.id)}] = ${JSON.stringify(audioTimings)};\n  ` : ''}${audioClips ? `window.__inkAudioClips = ${JSON.stringify(audioClips)};\n  ` : ''}`;
  const classVoiceHook = audioClips ? `
  var classAudio = Array.isArray(window.__inkAudioClips) ? window.__inkAudioClips : [];
  if (classAudio.some(function (c) { return c && c.dataUri; })) {
    var voicePlayer = new Audio();
    var voiceAuto = false;
    var lastBeatVoice = -1;
    var voiceBar = document.createElement('div');
    voiceBar.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:40;display:flex;gap:8px;align-items:center;padding:8px 12px;background:var(--paper);border:2px solid var(--ink);border-radius:12px 8px 13px 7px;box-shadow:4px 4px 0 var(--c1s);font:700 13px Space Mono,monospace;';
    voiceBar.innerHTML = '<button type="button" id="iclsListen" class="sb" style="padding:4px 12px;font-size:13px;">&#9654; Listen</button><button type="button" id="iclsAutoVoice" class="sb" style="padding:4px 10px;font-size:12px;">auto: off</button>';
    document.body.appendChild(voiceBar);
    var listenBtn = document.getElementById('iclsListen');
    var autoBtn = document.getElementById('iclsAutoVoice');
    function activeBeatIdx() {
      var st = shell.STEPS.find(function (s) { return s.id === shell.active; });
      return st && st.beat != null ? st.beat : Math.max(0, (shell.ST.step || 1) - 1);
    }
    function playBeatVoice(k) {
      var c = classAudio[k];
      if (!c || !c.dataUri) { voicePlayer.pause(); return; }
      if (lastBeatVoice !== k || voicePlayer.src !== c.dataUri) {
        lastBeatVoice = k;
        voicePlayer.src = c.dataUri;
        voicePlayer.currentTime = 0;
      }
      voicePlayer.play().catch(function () {});
      listenBtn.innerHTML = '&#10074;&#10074; Pause';
    }
    listenBtn.onclick = function () {
      if (!voicePlayer.paused) { voicePlayer.pause(); listenBtn.innerHTML = '&#9654; Listen'; }
      else playBeatVoice(activeBeatIdx());
    };
    autoBtn.onclick = function () {
      voiceAuto = !voiceAuto;
      autoBtn.textContent = voiceAuto ? 'auto: on' : 'auto: off';
      if (voiceAuto) playBeatVoice(activeBeatIdx());
    };
    voicePlayer.addEventListener('ended', function () { listenBtn.innerHTML = '&#9654; Listen'; });
    addEventListener('scroll', function () {
      if (!voiceAuto) return;
      var k = activeBeatIdx();
      if (k !== lastBeatVoice) playBeatVoice(k);
    }, { passive: true });
  }` : '';
  const boot = `(function () {
  'use strict';
  ${classAudioSetup}var OPT = ${JSON.stringify(opts)};
  var q = new URLSearchParams(location.search);
  var les = Ink.lesson(OPT.lesson);
  var lookId = Ink.look(q.get('look') || OPT.look).id, palId = Ink.palette(q.get('pal') || OPT.pal).id, pal = Ink.palette(palId);
  les.dark = !!pal.dark;
  var pickBeatStillTime = ${pickBeatStillTime.toString()};
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var B = les.beats.map(function (b) {
    var th = b.spec && b.spec.think;
    var info = { t0: b.t0, t1: b.t1, pauses: b.pauses || [], q: b.q, qAt: b.qAt, hasThink: !!th };
    return { b: b, th: th, end: pickBeatStillTime(info), stop: (b.pauses && b.pauses.length) ? b.pauses[0] - 1e-4 : null };
  });
  var slug = function (s, k) { return (String(s || 'beat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'beat') + '-' + (k + 1); };
  var scenes = [], cur = null;
  B.forEach(function (x, k) {
    var b = x.b, id = slug(b.name, k);
    if (!cur || (b.title && k > 0)) { cur = { kick: 'Part ' + (scenes.length + 1), title: esc(b.title || b.name), steps: [] }; scenes.push(cur); }
    if (x.th && x.stop != null) cur.steps.push({ id: id + '-think', fig: k + 1, hold: true, beat: k,
      think: { q: esc(x.th.q), a: 'The figure answers it: ' + esc(b.say || b.name) + '.' } });
    cur.steps.push({ id: id, fig: k + 1, beat: k, say: esc(b.say || b.name) + (b.q ? ' <b>' + esc(b.q) + '</b>' : '') });
  });
  var objs = (les.spec && les.spec.objects) || {};
  var colorOf = function (c) { return c && c !== 'ink' && pal[c] ? c : null; };
  var knobs = les.knobs.map(function (k) { var o = objs[k.path[0]] || {}; return { id: k.id, tex: k.tex || k.id, min: k.min, max: k.max, step: k.step || 0.05, value: k.base, color: colorOf(o.c), digits: 2 }; });
  if (knobs.length) scenes.push({ kick: 'Try it', title: 'Move a slider, watch it follow', steps: [{ id: 'knob', fig: B.length, knobs: true,
    say: 'Drag the sliders under the figure. Every number in the figure follows them.' }] });
  var rows = [], seen = {};
  Object.keys(objs).forEach(function (id) { var o = objs[id]; if (o && o.sym && o.role && !seen[o.sym]) { seen[o.sym] = 1; var c = colorOf(o.c); rows.push([c ? '\\\\textcolor{' + pal[c] + '}{' + o.sym + '}' : o.sym, esc(o.role)]); } });
  var legend = [], lseen = {};
  Object.keys(objs).forEach(function (id) { var o = objs[id], c = o && colorOf(o.c); if (o && o.sym && c && !lseen[o.sym]) { lseen[o.sym] = 1; legend.push([c, esc(o.sym), esc(o.role || '')]); } });
  var ctrl = null, lastT = -1;
  var shell = InkClassShell.mount({
    root: '#lesson', pal: pal,
    cover: { kick: 'A lesson', title: esc(OPT.title || les.id), lead: esc((les.beats[0] && les.beats[0].say) || ''), legend: legend.length ? legend : null },
    scenes: scenes, moves: B.length, formulaStep: null,
    notes: { fig: B.length, lead: 'Keep this: ' + B.length + ' moves, one figure. Every number was computed from the inputs.', rows: rows },
    knobs: knobs,
    onKnob: function (id, v) { les.setKnob(id, v); lastT = -1; },
    onReset: function () { les.resetKnobs(); lastT = -1; },
    animDur: function (fig) { var x = B[fig - 1]; return x ? Math.min(4, Math.max(0.3, x.end - x.b.t0)) : 0.9; },
    stage: {
      mount: function (el) { ctrl = Ink.mount(el, { scene: les.scene, look: lookId, pal: palId, t: 0, ui: false }); this.ready = ctrl.ready; },
      draw: function (ST) {
        var x = B[ST.step - 1]; if (!x || !ctrl) return;
        var target = ST.paused && x.stop != null ? x.stop : x.end;
        var tt = ST.u >= 1 ? target : x.b.t0 + (target - x.b.t0) * ST.u;
        if (Math.abs(tt - lastT) < 1e-6) return; lastT = tt; ctrl.seek(tt);
      },
    },
  });
  // the step player's names, so lesson/shots.mjs and the CLI drive both modes the same way
  window.__lesson.les = les;
  window.__lesson.beats = B.map(function (x) { var b = x.b; return { name: b.name, t0: b.t0, t1: b.t1, pauses: b.pauses, say: b.say, mid: b.mid }; });
  window.__lesson.warnings = les.warnings.concat(shell.warnings);
  window.__lesson.state = function () { return { mode: 'class', active: shell.active, step: shell.ST.step, paused: shell.ST.paused, t: lastT, split: shell.split, revealed: Array.from(shell.revealed) }; };${classVoiceHook}
})();`;
  let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inkpress Class — ${escapeHtml(spec.id)}</title>
  <link rel="stylesheet" href="engine/vendor/fonts.css">
  <link rel="stylesheet" href="engine/vendor/katex/katex.min.css">
  <link rel="stylesheet" href="engine/class-shell.css">
${scripts.map((src) => `  <script src="${src}"></script>`).join('\n')}
  <script>\n${escapeScriptBody(jsSrc)}\n  </script>
</head>
<body>
<main id="lesson"></main>
<script>
${escapeScriptBody(boot)}
</script>
</body>
</html>
`;
  html = inlineLocalAssets(html, { cache, allowedFontFamilies });
  return html;
}

function buildCosineTemplate(id) {
  return `// Starter lesson (v8 film): cosine similarity normalizes out length to compare direction.
// CHANGE: data values, ops, objects, knobs, and shot beats below, then run:
//   ink lesson lint ${id}.js && ink lesson build ${id}.js --format page
Ink.lesson({
  id: ${JSON.stringify(id)},
  seed: 7,
  crumbRoot: 'cos',

  // CHANGE: unit direction vectors u, v and stretch scalar s (never type derived numbers).
  data: {
    u: [[0.8], [0.6]],
    v: [[0.6], [0.8]],
    s: [[2.0]],
  },

  // CHANGE: derive scaled vector a, raw dot product, normalized unit vector uHat, and cosine similarity.
  ops: [
    { out: 'a', fn: 'mul', a: 'u', b: 's' },
    { out: 'raw', fn: 'dot', a: 'a', b: 'v' },
    { out: 'uHat', fn: 'div', a: 'a', b: 's' },
    { out: 'cos', fn: 'dot', a: 'uHat', b: 'v' },
  ],

  // CHANGE: interactive slider scaling a's length while angle stays fixed.
  knobs: [
    { id: 'len', bind: 's[0]', min: 0.5, max: 3, tex: '\\\\|a\\\\|' },
  ],

  // CHANGE: named stage objects (use rowTex/colTex, never legacy rows/rowRole).
  objects: {
    arch: {
      kind: 'arch',
      root: 'cos',
      blocks: [
        { id: 'vec', label: 'vectors', icon: 'bars', of: 'a', inner: ['a', 'v'], out: 'a' },
        { id: 'norm', label: 'norm', icon: 'sum', inner: ['s', 'uHat'], in: 'a', out: 'uHat' },
        { id: 'sim', label: 'cosine', icon: 'vector', of: 'cos', inner: ['raw', 'cos'], in: 'uHat' },
      ],
    },
    s: { kind: 'tensor', of: 's', sym: '\\\\|a\\\\|', role: 'length', c: 'c2', block: 'norm' },
    a: { kind: 'tensor', of: 'a', sym: 'a', role: 'query', c: 'c1', rowTex: '\\\\ca{d_#}', block: 'vectors' },
    v: { kind: 'tensor', of: 'v', sym: 'v', role: 'key', c: 'c4', rowTex: '\\\\cd{d_#}', block: 'vectors' },
    raw: { kind: 'tensor', of: 'raw', sym: 'a\\\\cdot v', role: 'raw dot', c: 'ink', block: 'cosine' },
    uHat: { kind: 'tensor', of: 'uHat', sym: '\\\\hat{a}', role: 'unit', c: 'c3', blank: true, rowTex: 'd_#', block: 'norm' },
    cos: { kind: 'tensor', of: 'cos', sym: '\\\\cos\\\\theta', role: 'cosine', c: 'c3', blank: true, block: 'cosine' },
  },

  // CHANGE: v8 film shots (q <= 8 words, say <= 14 words, <= 2 knobs/beat).
  beats: [
    {
      name: 'overview',
      title: 'Cosine similarity',
      shot: 'wide',
      say: 'Cosine similarity measures angle after dividing out vector length.',
    },
    {
      name: 'inputs',
      shot: ['dive', 'arch.vec'],
      say: 'Start with scaled vector a and unit vector v.',
    },
    {
      name: 'normalize',
      shot: ['stage', ['a', '/', 's', '=', 'uHat']],
      do: [['calc', 'uHat', { style: 'each' }]],
      say: 'Divide a by its length to get a unit direction vector.',
    },
    {
      name: 'by hand',
      shot: ['stage', ['uHat', '*', 'v', '=', 'cos']],
      do: [['calc', 'cos']],
      say: 'Dot the unit vectors to compute cosine similarity of their angle.',
    },
    {
      name: 'what if',
      shot: ['stage', ['a', '->', 'raw', '|', 'uHat', '->', 'cos']],
      q: 'Does stretching a change cosine?',
      do: [['knob', 'len', [[0, 2], [3, 0.5], [6, 3], [8, 2]]]],
      say: 'Stretch length s: raw dot scales, yet cosine stays fixed.',
    },
  ],
});
`;
}

function buildBlankTemplate(id) {
  return `// Blank dense-layer v8 film starter.
// CHANGE: data, ops, knobs, objects, and shot beats below, then run:
//   ink lesson lint ${id}.js && ink lesson build ${id}.js --format page
Ink.lesson({
  id: ${JSON.stringify(id)},
  seed: 7,

  // CHANGE: toy inputs only (wx, z, and h are computed automatically by ops).
  data: {
    x: [[0.8], [0.4]],
    W: [[0.7, -0.5]],
    b: [[0.1]],
  },

  // CHANGE: explicit ops pipeline (no derived numbers typed).
  ops: [
    { out: 'wx', fn: 'matvec', W: 'W', x: 'x' },
    { out: 'z', fn: 'add', a: 'wx', b: 'b' },
    { out: 'h', fn: 'map', of: 'z', act: 'relu' },
  ],

  // CHANGE: bind sliders to cells in data (max 2 knobs used per beat).
  knobs: [
    { id: 'x1', bind: 'x[0]', min: 0, max: 1, tex: 'x_1' },
    { id: 'x2', bind: 'x[1]', min: 0, max: 1, tex: 'x_2' },
  ],

  // CHANGE: define the objects on stage (use rowTex/colTex, never legacy rows/rowRole).
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'in', label: 'input', icon: 'vector', of: 'x', inner: 'x', out: 'x' },
        { id: 'dense', label: 'layer', icon: 'net', inner: ['W', 'b'], in: 'x', out: 'z' },
        { id: 'relu', label: 'ReLU', icon: 'hinge', inner: 'relu', in: 'z', out: 'h' },
      ],
    },
    x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rowTex: '\\\\ca{x_#}', block: 'input' },
    W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rowTex: 'n_#', colTex: '\\\\ca{x_#}', block: 'layer' },
    b: { kind: 'tensor', of: 'b', sym: 'b', role: 'bias', c: 'c2', block: 'layer' },
    wx: { kind: 'tensor', of: 'wx', sym: 'Wx', role: 'dot', c: 'ink', blank: true, block: 'layer' },
    z: { kind: 'tensor', of: 'z', sym: 'z', role: 'sum', c: 'ink', blank: true, block: 'layer' },
    h: { kind: 'tensor', of: 'h', sym: 'h', role: 'output', c: 'c3', blank: true, block: 'ReLU' },
    relu: { kind: 'plot', fn: 'relu', w: 480, h: 300, xr: [-1.2, 1.2], yr: [-0.3, 1.2], xl: 'z', tex: '\\\\cc{h}=\\\\max(0,\\\\,z)', block: 'ReLU' },
  },

  // CHANGE: add v8 film beats (wide overview -> by-hand calc -> closing what-if question).
  beats: [
    {
      name: 'overview',
      title: 'Dense layer',
      shot: 'wide',
      say: 'Inputs pass through weights and ReLU to produce one output.',
    },
    {
      name: 'weights',
      shot: ['stage', ['W', '*', 'x', '=', 'wx']],
      do: [['calc', 'wx']],
      say: 'Multiply weights by inputs to form the weighted sum.',
    },
    {
      name: 'by hand',
      shot: ['stage', ['wx', '+', 'b', '=', 'z']],
      do: [['calc', 'z']],
      say: 'Add the bias term to shift the weighted sum.',
    },
    {
      name: 'activate',
      shot: ['dive', 'arch.relu'],
      do: [['calc', 'h']],
      say: 'Pass the sum through ReLU to get the final output.',
    },
    {
      name: 'what if',
      shot: ['hero', 'relu'],
      q: 'What if x_2 grows larger?',
      do: [['knob', 'x2', [[0, 0.4], [3, 1.0], [6, 0.4]]]],
      say: 'Slide x_2 up and watch how the ReLU output moves.',
    },
  ],
});
`;
}

function buildDenseTemplate(id) {
  const pilotPath = path.join(ROOT, 'lessons', 'dense-layer.js');
  const header = `// Starter lesson copied from the dense-layer pilot.
// CHANGE: edit data, layer, knobs, objects, and beats, then run:
//   ink lesson lint ${id}.js && ink lesson build ${id}.js --format page
`;
  if (fs.existsSync(pilotPath)) {
    const src = fs.readFileSync(pilotPath, 'utf8');
    const replaced = src.replace(/(\bid\s*:\s*)(['"])dense-layer\2/, `$1${JSON.stringify(id)}`);
    return header + replaced;
  }
  return buildBlankTemplate(id);
}

function runLessonInit(pos, flags) {
  const id = pos[0];
  if (!id || !/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
    console.log('FAIL id | expected a lesson id like "my-lesson" | fix: pass ink lesson init <id> [--toy dense|cosine|blank]');
    return 1;
  }
  const toy = flags.toy || 'dense';
  if (!LESSON_TOYS.includes(toy)) {
    console.log(`FAIL --toy | expected one of ${LESSON_TOYS.join(', ')}, got ${JSON.stringify(toy)} | fix: pass --toy dense|cosine|blank`);
    return 1;
  }
  const outPath = path.resolve(flags.out || `${id}.js`);
  if (fs.existsSync(outPath) && !flags.force) {
    console.log(`FAIL --out | ${relDisplay(outPath)} already exists | fix: choose another id/path or pass --force`);
    return 1;
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const content = toy === 'cosine' ? buildCosineTemplate(id)
    : toy === 'blank' ? buildBlankTemplate(id)
    : buildDenseTemplate(id);
  fs.writeFileSync(outPath, content, 'utf8');
  console.log(relDisplay(outPath));
  return 0;
}

function resolveLessonOut(outFlag, format, id) {
  if (format === 'still') {
    if (!outFlag) return { dir: path.join(defaultOutDir(), id) };
    const abs = path.resolve(outFlag);
    if (/\.(png|html|mp4)$/i.test(path.basename(outFlag)) && !(fs.existsSync(abs) && fs.statSync(abs).isDirectory())) {
      return { err: `FAIL --out | --format still writes multiple PNGs + sheet.png and needs a directory | fix: pass a folder path to --out` };
    }
    return { dir: abs };
  }
  const ext = format === 'video' ? 'mp4' : 'html';
  const defName = format === 'play' ? `${id}-play.html` : format === 'class' ? `${id}-class.html` : `${id}.${ext}`;
  if (!outFlag) return { file: path.join(defaultOutDir(), defName) };
  const abs = path.resolve(outFlag);
  if (outFlag.endsWith('/') || outFlag.endsWith(path.sep) || (fs.existsSync(abs) && fs.statSync(abs).isDirectory())) {
    return { file: path.join(abs, defName) };
  }
  const m = path.basename(outFlag).match(/\.([a-z0-9]+)$/i);
  if (!m) return { file: path.join(abs, defName) };
  if (m[1].toLowerCase() !== ext) {
    return { err: `FAIL --out | ${outFlag} must end in .${ext} for --format ${format} | fix: pass a folder or a .${ext} file` };
  }
  return { file: abs };
}

function buildContactSheetHtml(shots, palTokens) {
  const cols = Math.min(3, Math.max(1, shots.length));
  const rows = Math.ceil(shots.length / cols);
  const tileW = 640;
  const tileH = 360;
  const capH = 32;
  const pad = 16;
  const width = cols * tileW + (cols + 1) * pad;
  const height = rows * (tileH + capH) + (rows + 1) * pad;
  const paper = (palTokens && palTokens.paper) || '#F4ECDD';
  const ink = (palTokens && palTokens.ink) || '#2B1A4F';
  const cards = shots.map((s, idx) => (
    `<div class="tile"><img src="${escapeHtml(pathToFileURL(s.file).toString())}"><div class="cap">b${idx + 1} ${escapeHtml(s.name)}</div></div>`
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

async function runLessonBuild(pos, flags) {
  const fileArg = pos[0];
  if (!fileArg) {
    console.log('usage: ink lesson build <lesson.js|lesson.json> --format page|play|still|video|class [--look plate|poster] [--pal rose|night] [--out DIR|FILE] [--fps N]');
    return 1;
  }
  const format = flags.format || 'page';
  if (!LESSON_FORMATS.includes(format)) {
    console.log(`FAIL --format | expected one of ${LESSON_FORMATS.join(', ')}, got ${JSON.stringify(format)} | fix: pass --format page|play|still|video|class`);
    return 1;
  }
  const profile = loadProfile();
  const look = flags.look || profile.look || 'plate';
  const pal = flags.pal || profile.pal || 'rose';
  if (!ALLOWED_LOOKS.includes(look)) {
    console.log(`FAIL --look | expected one of ${ALLOWED_LOOKS.join(', ')}, got ${JSON.stringify(look)} | fix: pass --look plate|poster`);
    return 1;
  }
  if (!ALLOWED_PALS.includes(pal)) {
    console.log(`FAIL --pal | expected one of ${ALLOWED_PALS.join(', ')}, got ${JSON.stringify(pal)} | fix: pass --pal rose|night`);
    return 1;
  }

  const loaded = loadLessonInput(fileArg);
  if (!loaded.ok) {
    console.log(`FAIL ${loaded.field} | ${loaded.msg} | fix: ${loaded.fix}`);
    return 1;
  }

  const lintRes = lintLesson(loaded.spec);
  if (!lintRes.ok) {
    for (const line of formatLintLines(lintRes)) console.log(line);
    return 1;
  }
  for (const w of lintRes.warns) console.log(`WARN ${w.field} | ${w.msg} | fix: ${w.fix}`);

  const spec = loaded.spec;
  const out = resolveLessonOut(flags.out, format, spec.id);
  if (out.err) {
    console.log(out.err);
    return 1;
  }

  const wantsAudio = Boolean(flags.audio || spec.audio === true || spec.audio?.enabled);
  let lessonAudio = null;
  if (wantsAudio && format !== 'still') {
    lessonAudio = await synthesizeLessonAudio(spec, {
      ...flags,
      embedDataUri: ['page', 'play', 'class'].includes(format),
    });
    if (lessonAudio.fallbackWarn) console.log(`WARN audio | ${lessonAudio.fallbackWarn}`);
  }
  const audioTimings = lessonAudio ? lessonAudio.timings : null;
  const audioClips = lessonAudio ? lessonAudio.beatClips.map(({ k, lead, dur, dataUri }) => ({ k, lead, dur, dataUri })) : null;

  if (format === 'page' || format === 'play') {
    const html = buildLessonHtml({ spec, jsSrc: loaded.jsSrc, look, pal, mode: format === 'play' ? 'play' : 'step', audioTimings, audioClips });
    fs.mkdirSync(path.dirname(out.file), { recursive: true });
    fs.writeFileSync(out.file, html, 'utf8');
    console.log(`OK   ${spec.id} ${format} ${relDisplay(out.file)}${lessonAudio ? ` (audio:${lessonAudio.engine})` : ''}`);
    return 0;
  }

  if (format === 'class') {
    const html = buildClassHtml({ spec, jsSrc: loaded.jsSrc, look, pal, audioTimings, audioClips });
    fs.mkdirSync(path.dirname(out.file), { recursive: true });
    fs.writeFileSync(out.file, html, 'utf8');
    console.log(`OK   ${spec.id} class ${relDisplay(out.file)}${lessonAudio ? ` (audio:${lessonAudio.engine})` : ''}`);
    return 0;
  }

  if (format === 'video') {
    const ffCheck = cp.spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    if (ffCheck.error || ffCheck.status !== 0) {
      console.log('FAIL video | ffmpeg not found on PATH | fix: install ffmpeg and put it on PATH, or use --format play');
      return 1;
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-lesson-build-'));
  const bundlePath = path.join(tmpDir, `${spec.id}.html`);
  fs.writeFileSync(bundlePath, buildLessonHtml({ spec, jsSrc: loaded.jsSrc, look, pal, mode: 'play', audioTimings }), 'utf8');

  try {
    const url = pathToFileURL(bundlePath);
    url.search = new URLSearchParams({ lesson: spec.id, look, pal, mode: 'play', t: '0', ui: '0' }).toString();

    if (format === 'still') {
      const kit = loadKit();
      const palTokens = kit.Ink.tokens?.palettes?.[pal] || kit.Ink.tokens?.palettes?.rose || {};
      fs.mkdirSync(out.dir, { recursive: true });
      const shots = [];

      await withBrowser(async (browser) => {
        const page = await browser.page(url);
        try {
          const beats = await page.eval(`(function () {
            var L = window.__lesson || {};
            var lesBeats = (L.les && L.les.beats) || [];
            var pubBeats = L.beats || [];
            var src = pubBeats.length ? pubBeats : lesBeats;
            return src.map(function (b, i) {
              var lb = lesBeats[i] || {};
              return {
                name: b.name || lb.name,
                t0: b.t0 != null ? b.t0 : lb.t0,
                t1: b.t1 != null ? b.t1 : lb.t1,
                pauses: b.pauses || lb.pauses || [],
                q: b.q != null ? b.q : lb.q,
                qAt: b.qAt != null ? b.qAt : lb.qAt,
                hasThink: b.hasThink != null
                  ? b.hasThink
                  : Boolean(Array.isArray(lb.steps) && lb.steps.some(function (s) { return s && s.verb === 'think'; })),
              };
            });
          })()`);
          if (!Array.isArray(beats) || beats.length === 0) {
            throw new Error('Lesson runtime did not expose any beats on window.__lesson.beats');
          }
          for (let k = 0; k < beats.length; k++) {
            const b = beats[k];
            const tEnd = pickBeatStillTime(b);
            await page.eval(`(async function () {
              if (window.__lesson && typeof window.__lesson.show === 'function') window.__lesson.show(${tEnd});
              else if (window.__ink && typeof window.__ink.seek === 'function') window.__ink.seek(${tEnd});
              if (window.__ink && window.__ink.frameReady) await window.__ink.frameReady;
              await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
              return true;
            })()`);
            const pngName = `${spec.id}_${look}_${pal}_b${String(k + 1).padStart(2, '0')}.png`;
            const pngPath = path.join(out.dir, pngName);
            fs.writeFileSync(pngPath, await page.png({ skipRaf: true }));
            shots.push({ name: b.name || `beat ${k + 1}`, file: pngPath });
          }
          const runtimeWarnings = await page.eval('(window.__lesson && Array.isArray(window.__lesson.warnings)) ? window.__lesson.warnings : []');
          for (const w of runtimeWarnings || []) {
            console.log(`WARN runtime | ${w}`);
          }
          if (page.errors.length > 0) {
            throw new Error(`Console/page errors: ${page.errors.join('; ')}`);
          }
        } finally {
          await page.close();
        }

        const sheet = buildContactSheetHtml(shots, palTokens);
        const sheetHtmlPath = path.join(tmpDir, 'sheet.html');
        fs.writeFileSync(sheetHtmlPath, sheet.html, 'utf8');
        const sheetPage = await browser.page(pathToFileURL(sheetHtmlPath), { width: sheet.width, height: sheet.height });
        try {
          fs.writeFileSync(path.join(out.dir, 'sheet.png'), await sheetPage.png());
        } finally {
          await sheetPage.close();
        }
      });

      console.log(`OK   ${spec.id} still ${relDisplay(out.dir)} (${shots.length} beats + sheet.png)`);
      return 0;
    }

    // format === 'video'
    const fps = Math.max(1, Number(flags.fps) || 24);
    fs.mkdirSync(path.dirname(out.file), { recursive: true });
    let totalFrames = 0;
    let dur = 0;

    await withBrowser(async (browser) => {
      const page = await browser.page(url, { cdpTimeoutMs: 120000 });
      try {
        dur = await page.eval('(window.__lesson && window.__lesson.les && window.__lesson.les.dur) || (window.__lesson && window.__lesson.beats && window.__lesson.beats.length ? window.__lesson.beats[window.__lesson.beats.length - 1].t1 : 0) || (window.__ink && window.__ink.dur) || 0');
        totalFrames = Math.max(1, Math.round(dur * fps));

        let audioWavPath = null;
        if (lessonAudio) {
          const chromeBeats = await page.eval('(window.__lesson && window.__lesson.beats) || []');
          const tl = buildLessonTimelineAudio(chromeBeats, lessonAudio, { sfxMode: lessonAudio.sfxMode });
          audioWavPath = path.join(tmpDir, 'episode.wav');
          fs.writeFileSync(audioWavPath, tl.wavBuffer);
          if (flags.captions) {
            const p = path.parse(path.resolve(out.file));
            fs.writeFileSync(path.join(p.dir, `${p.name}.vtt`), formatVtt(tl.cues), 'utf8');
          }
        }

        const ffArgs = [
          '-y', '-loglevel', 'error',
          '-f', 'image2pipe', '-vcodec', 'mjpeg', '-r', String(fps),
          '-i', 'pipe:0',
        ];
        if (audioWavPath) {
          ffArgs.push('-i', audioWavPath);
        }
        ffArgs.push(
          '-c:v', 'libx264',
          '-profile:v', 'high',
          '-crf', '18',
          '-preset', 'fast',
          '-pix_fmt', 'yuv420p',
        );
        if (audioWavPath) {
          if (dur >= 0.6) ffArgs.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');
          ffArgs.push('-c:a', 'aac', '-ar', '48000', '-ac', '1', '-b:a', '96k', '-shortest');
        }
        ffArgs.push('-movflags', '+faststart', out.file);

        const ff = cp.spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });

        let ffErr = '';
        ff.stderr.on('data', (d) => { ffErr += d.toString(); });
        const ffDone = new Promise((res, rej) => {
          ff.once('error', rej);
          ff.once('exit', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${ffErr.trim()}`))));
        });

        let ffEnded = false;
        const finishFf = async () => {
          if (ffEnded) return;
          ffEnded = true;
          try { ff.stdin.end(); } catch {}
          await ffDone.catch(() => {});
        };

        try {
          let lastProgressAt = Date.now();
          for (let f = 0; f < totalFrames; f++) {
            const tt = f / fps;
            await page.eval(`(async function () {
              if (window.__lesson && typeof window.__lesson.show === 'function') window.__lesson.show(${tt});
              else if (window.__ink && typeof window.__ink.seek === 'function') window.__ink.seek(${tt});
              if (window.__ink && window.__ink.frameReady) await window.__ink.frameReady;
              await new Promise(function (r) { requestAnimationFrame(r); });
              return true;
            })()`, { timeoutMs: 120000 });
            const jpg = await page.jpeg({ skipRaf: true, quality: 92, timeoutMs: 120000 });
            if (!ff.stdin.write(jpg)) {
              await new Promise((r) => ff.stdin.once('drain', r));
            }
            const now = Date.now();
            if (now - lastProgressAt >= 10000 && f + 1 < totalFrames) {
              lastProgressAt = now;
              const pct = Math.round(((f + 1) / totalFrames) * 100);
              process.stderr.write(`render ${spec.id}: frame ${f + 1}/${totalFrames} (${pct}%)\n`);
            }
          }
          const runtimeWarnings = await page.eval('(window.__lesson && Array.isArray(window.__lesson.warnings)) ? window.__lesson.warnings : []');
          for (const w of runtimeWarnings || []) {
            console.log(`WARN runtime | ${w}`);
          }
          if (page.errors.length > 0) {
            await finishFf();
            throw new Error(`Console/page errors: ${page.errors.join('; ')}`);
          }
          ffEnded = true;
          ff.stdin.end();
          await ffDone;
        } catch (err) {
          await finishFf();
          throw err;
        }
      } finally {
        await page.close();
      }
    }, { cdpTimeoutMs: 120000 });

    console.log(`OK   ${spec.id} video ${relDisplay(out.file)} (${totalFrames} frames, ${dur.toFixed(1)}s${lessonAudio ? `, audio:${lessonAudio.engine}` : ''})`);
    return 0;
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
}

// Rebuild an argv array from parsed flags so profile/series (which parse argv themselves) get their options.
function flagsToArgv(pos, flags) {
  const out = [...pos];
  for (const [k, v] of Object.entries(flags || {})) {
    if (k === 'help') { out.push('--help'); continue; }
    const vals = Array.isArray(v) ? v : [v];
    for (const one of vals) { if (one === true) out.push(`--${k}`); else out.push(`--${k}`, String(one)); }
  }
  return out;
}

export async function runLesson(pos, flags) {
  const [sub, ...rest] = pos;
  if (!sub || flags.help) {
    console.log('usage: ink lesson <profile|series|init|lint|build> ...');
    console.log('  ink lesson profile [--topic "<words>"]');
    console.log('  ink lesson series show|add|loop <slug> ...');
    console.log('  ink lesson init <id> [--toy dense|cosine|blank] [--out FILE] [--force]');
    console.log('  ink lesson lint <lesson.js|lesson.json>');
    console.log('  ink lesson build <lesson.js|lesson.json> --format page|play|still|video|class [--look plate|poster] [--pal rose|night] [--out DIR|FILE] [--fps N]');
    return flags.help ? 0 : 1;
  }
  switch (sub) {
    case 'profile':
      return runLessonProfile(flagsToArgv(rest, flags));
    case 'series':
      return runSeries(flagsToArgv(rest, flags));
    case 'init':
      return runLessonInit(rest, flags);
    case 'lint':
      return runLessonLint(rest[0]);
    case 'build':
      return await runLessonBuild(rest, flags);
    default:
      console.log(`unknown lesson subcommand ${JSON.stringify(sub)} | fix: use profile, series, init, lint, or build`);
      return 1;
  }
}
