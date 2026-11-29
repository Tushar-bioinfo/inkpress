import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './kit.mjs';
import { formatNum } from '../tools/numbers.mjs';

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

const assetCache = new Map();

function fileToDataUri(absPath) {
  if (assetCache.has(absPath)) return assetCache.get(absPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Referenced asset not found: ${absPath}`);
  }
  const ext = path.extname(absPath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const b64 = fs.readFileSync(absPath).toString('base64');
  const uri = `data:${mime};base64,${b64}`;
  assetCache.set(absPath, uri);
  return uri;
}

export const LOCKED_LOOK_FONTS = new Set([
  'Space Mono',
  'Big Shoulders Display',
  'Space Grotesk',
  'Shantell Sans',
]);
export const VIDEO_FONT_FAMILIES = new Set([
  ...LOCKED_LOOK_FONTS,
  'JetBrains Mono',
]);
export const CLASS_FONT_FAMILIES = new Set([
  ...LOCKED_LOOK_FONTS,
  'JetBrains Mono',
  'Bricolage Grotesque',
  'Inter Tight',
]);
const LOCKED_LOOKS = new Set(['plate', 'poster']);

const BUILTIN_FORMS = new Set([
  'blocks', 'dist', 'equation', 'flow', 'matrix', 'plot', 'scale', 'table', 'tree', 'vectors', 'whole',
]);
const DETAIL_NET_KINDS = new Set(['encoder', 'decoder', 'unet', 'layer', 'vector', 'tokens', 'grid']);
const DETAIL_TISSUE_KINDS = new Set(['image', 'map', 'field', 'mask']);
const PLAIN_BLOCK_KINDS = new Set(['op', 'bars']);
const CORE_TILES = new Set(['table', 'tally', 'curve', 'vessel', 'graph', 'net', 'doc', 'line']);
const BIO_TILES = new Set(['helix', 'strand', 'chain', 'cell']);

function inlineCssAssets(cssPath, { allowedFamilies = null } = {}) {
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
    if (/^(#|data:|https?:|blob:)/i.test(clean) || !clean) return full;
    const rel = clean.split(/[?#]/)[0];
    const abs = path.resolve(dir, rel);
    return `url("${fileToDataUri(abs)}")`;
  });

  return css.replace(/\n{3,}/g, '\n\n').replace(/<\/(style)/gi, '<\\/$1').trim();
}

function readScriptSafe(relOrAbs) {
  const abs = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(ROOT, relOrAbs);
  if (!fs.existsSync(abs)) {
    throw new Error(`Script file not found: ${abs}`);
  }
  return fs.readFileSync(abs, 'utf8').replace(/<\/(script)/gi, '<\\/$1');
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function selectKitFiles(items, kitFiles) {
  const needed = new Set();
  const formsAll = kitFiles.filter((f) => f.startsWith('forms/'));
  const patternsAll = kitFiles.filter((f) => f.startsWith('patterns/'));

  const addSpec = (spec) => {
    if (!spec) return;
    if (spec.form) {
      const fRel = `forms/${spec.form}.js`;
      if (kitFiles.includes(fRel)) needed.add(fRel);
      else formsAll.forEach((x) => needed.add(x));
    }
    if (spec.pattern) {
      const pRel = `patterns/${spec.pattern}.js`;
      if (kitFiles.includes(pRel)) needed.add(pRel);
      else patternsAll.forEach((x) => needed.add(x));
    }
  };

  for (const item of items) {
    addSpec(item.fig?.spec || item.spec);
    const tp = item.tourPayload || (item.tourFrame && item.tourFrame.payload);
    if (tp) {
      addSpec(tp.overview);
      if (tp.intro === 'build') needed.add('patterns/build-up.js');
      for (const st of tp.stops || []) addSpec(st.spec);
    }
  }
  return kitFiles.filter((f) => needed.has(f));
}

function specHasSticker(val) {
  if (!val || typeof val !== 'object') return false;
  if (Array.isArray(val)) return val.some(specHasSticker);
  if (typeof val.sticker === 'string' && val.sticker.length > 0) return true;
  if (val.kind === 'sticker' || val.part === 'sticker') return true;
  return Object.values(val).some(specHasSticker);
}

function collectBlocks(raw) {
  const out = [];
  const walk = (x) => {
    if (!x) return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (typeof x === 'object') out.push(x);
  };
  walk(raw);
  return out;
}

export function analyzeBundleAssets(items, kitFiles = []) {
  let keepFullAssets = !Array.isArray(items) || items.length === 0;
  let needsTour = false;
  let needsStickers = false;
  let needsTiles = false;
  let needsTilesCore = false;
  let needsTilesBio = false;
  let needsDetailNet = false;
  let needsDetailTissue = false;

  const inspectSpec = (spec) => {
    if (!spec || typeof spec !== 'object') {
      keepFullAssets = true;
      return;
    }
    if (spec.slot) {
      keepFullAssets = true;
      return;
    }
    if (spec.tour != null) needsTour = true;
    if (specHasSticker(spec)) needsStickers = true;

    const form = spec.form;
    if (!form || !BUILTIN_FORMS.has(form)) {
      if (spec.tour == null) keepFullAssets = true;
      return;
    }

    if (form === 'flow') {
      needsTiles = true;
      needsTilesCore = true;
      for (const dataObj of [spec.data, spec.b?.data, spec.dataB]) {
        const steps = dataObj && Array.isArray(dataObj.steps) ? dataObj.steps : [];
        for (const s of steps) {
          if (!s || typeof s !== 'object') continue;
          const tk = typeof s.tile === 'string'
            ? s.tile
            : (s.tile && typeof s.tile === 'object' ? s.tile.kind : null);
          if (tk && !CORE_TILES.has(tk)) needsTilesBio = true;
          if (s.part === 'sticker') needsStickers = true;
        }
      }
    } else if (form === 'blocks') {
      for (const dataObj of [spec.data, spec.b?.data, spec.dataB]) {
        const blks = collectBlocks(dataObj && dataObj.blocks);
        for (const b of blks) {
          const k = b && b.kind;
          if (!k) continue;
          if (DETAIL_NET_KINDS.has(k)) {
            needsTiles = true;
            needsDetailNet = true;
          } else if (DETAIL_TISSUE_KINDS.has(k)) {
            needsTiles = true;
            needsDetailTissue = true;
          } else if (CORE_TILES.has(k)) {
            needsTiles = true;
            needsTilesCore = true;
          } else if (BIO_TILES.has(k)) {
            needsTiles = true;
            needsTilesBio = true;
          } else if (!PLAIN_BLOCK_KINDS.has(k)) {
            needsTiles = true;
            needsTilesCore = true;
            needsTilesBio = true;
            needsDetailNet = true;
            needsDetailTissue = true;
          }
        }
      }
    }
  };

  for (const item of items || []) {
    if (!item || item.slotSrc || item.sceneSrc || (Array.isArray(item.tourSlotSrcs) && item.tourSlotSrcs.some(Boolean))) {
      keepFullAssets = true;
    }
    const tp = item && (item.tourPayload || (item.tourFrame && item.tourFrame.payload));
    if (tp || item?.kind === 'tour') {
      needsTour = true;
      if (tp) {
        inspectSpec(tp.overview);
        for (const st of tp.stops || []) inspectSpec(st && st.spec);
      } else {
        keepFullAssets = true;
      }
      continue;
    }
    const sp = item && (item.fig?.spec || item.spec);
    if (!sp) {
      keepFullAssets = true;
      continue;
    }
    inspectSpec(sp);
  }

  if (keepFullAssets) {
    return {
      keepFullAssets: true,
      needsTour: true,
      needsStickers: true,
      needsTiles: true,
      needsTilesCore: true,
      needsTilesBio: true,
      needsDetailNet: true,
      needsDetailTissue: true,
      selectedKitFiles: selectKitFiles(items || [], kitFiles),
    };
  }

  if (needsTilesCore || needsTilesBio || needsDetailNet || needsDetailTissue) {
    needsTiles = true;
  }

  return {
    keepFullAssets: false,
    needsTour,
    needsStickers,
    needsTiles,
    needsTilesCore,
    needsTilesBio,
    needsDetailNet,
    needsDetailTissue,
    selectedKitFiles: selectKitFiles(items || [], kitFiles),
  };
}

const sharedHeadCache = new Map();

export function buildSharedHead({ looks = [], fontFamilies = null, includeTypeCss = true } = {}) {
  const allLockedLooks = looks.every((l) => !l || LOCKED_LOOKS.has(l));
  const allowedFamilies = fontFamilies
    ? new Set(fontFamilies)
    : (allLockedLooks ? LOCKED_LOOK_FONTS : null);
  const incType = includeTypeCss !== false;
  const cacheKey = JSON.stringify([incType, allowedFamilies ? [...allowedFamilies].sort() : null]);
  if (sharedHeadCache.has(cacheKey)) {
    return { ...sharedHeadCache.get(cacheKey) };
  }
  const fontsCss = inlineCssAssets(
    path.join(ROOT, 'engine', 'vendor', 'fonts.css'),
    { allowedFamilies },
  );
  const katexCss = inlineCssAssets(path.join(ROOT, 'engine', 'vendor', 'katex', 'katex.min.css'));
  const typeCssPath = path.join(ROOT, 'engine', 'type.css');
  const typeCss = incType && fs.existsSync(typeCssPath)
    ? inlineCssAssets(typeCssPath)
    : '';
  const result = { fontsCss, katexCss, typeCss };
  sharedHeadCache.set(cacheKey, result);
  return { ...result };
}

function buildCoreScripts(items, kitFiles) {
  const feats = analyzeBundleAssets(items, kitFiles);
  const list = [
    'engine/vendor/katex/katex.min.js',
    'engine/tokens.js',
    'engine/riso.js',
    'engine/ink.js',
    'engine/looks.js',
    'engine/parts.js',
  ];
  if (feats.needsTiles) list.push('engine/tiles.js');
  if (feats.needsTilesCore) list.push('engine/tiles-core.js');
  if (feats.needsTilesBio) list.push('engine/tiles-bio.js');
  // Detailed drawings: same load order as fig.html and cli/kit.mjs when needed or full-asset mode.
  if (feats.needsDetailNet) list.push('engine/detail-net.js');
  if (feats.needsDetailTissue) list.push('engine/detail-tissue.js');
  if (!feats.keepFullAssets) {
    // Pruned bundles: forms/patterns/details that call Ink.micro.* / Ink.fx.* (matrix & table cells, detail-net token
    // columns, follow-one's ? cloud + pulse) only draw their V4 marks when those modules are present, as in fig.html.
    const users = [...list, ...feats.selectedKitFiles].map((rel) => readScriptSafe(rel));
    const needsFx = users.some((src) => /\bInk\.fx\b/.test(src));
    const needsMicro = needsFx || users.some((src) => /\bInk\.micro\b/.test(src));
    if (needsMicro) list.push('engine/micro.js');
    if (needsFx) list.push('engine/fx.js');
  }
  if (feats.keepFullAssets) {
    list.push(
      'engine/micro.js',
      'engine/cue.js',
      'engine/comp.js',
      'engine/fx.js',
      'engine/comps/stats/roc-linked.js',
      'engine/comps/stats/bayes-population.js',
      'engine/comps/dl/conv-window.js',
      'engine/comps/dl/attention-scores.js',
      'engine/comps/dl/attention-map.js',
      'engine/comps/dl/attention-geometry.js',
      'engine/comps/math/basis-warp.js',
      'engine/comps/bio/tissue-specimen.js',
      'engine/comps/bio/toggle-switch.js',
      'engine/comps/bio/phase-portrait.js',
    );
  }
  if (feats.needsStickers) list.push('stickers/stickers.js');
  list.push('engine/story.js');
  if (feats.needsTour) list.push('engine/tour.js');
  list.push(...feats.selectedKitFiles);

  const core = list.map(readScriptSafe);

  for (const item of items) {
    if (item.slotSrc) core.push(item.slotSrc.replace(/<\/(script)/gi, '<\\/$1'));
    if (Array.isArray(item.tourSlotSrcs)) {
      for (const src of item.tourSlotSrcs) {
        if (src) core.push(src.replace(/<\/(script)/gi, '<\\/$1'));
      }
    }
    if (item.sceneSrc) core.push(item.sceneSrc.replace(/<\/(script)/gi, '<\\/$1'));
    if (item.fig) {
      core.push(`Ink.story(${JSON.stringify(item.fig.spec)}, ${JSON.stringify({ comp: item.fig.comp, target: item.fig.target })});`);
    }
    if (item.tourPayload) {
      core.push(`Ink.tour(${JSON.stringify(item.tourPayload)});`);
    }
    if (item.tourFrame) {
      core.push(`Ink.tourFrameScene(${JSON.stringify(item.id)}, ${JSON.stringify(item.tourFrame.payload)}, ${JSON.stringify(item.tourFrame.frameDef)}, ${JSON.stringify({ comp: item.tourFrame.comp, target: item.tourFrame.target })});`);
    }
  }
  return core;
}

export function buildHtmlBundle({ id, look, pal, fig = null, slotSrc = null, sceneSrc = null, tourPayload = null, tourSlotSrcs = null, kitFiles = [], fontFamilies = null, includeTypeCss = true }) {
  const { fontsCss, katexCss, typeCss } = buildSharedHead({ looks: [look], fontFamilies, includeTypeCss });
  const scripts = buildCoreScripts([{ id, fig, slotSrc, sceneSrc, tourPayload, tourSlotSrcs }], kitFiles);

  const bootScript = `
(function () {
  var DEFAULT_SCENE = ${JSON.stringify(id)};
  var DEFAULT_LOOK = ${JSON.stringify(look || 'plate')};
  var DEFAULT_PAL = ${JSON.stringify(pal || 'rose')};

  var searchParams = new URLSearchParams(window.location.search);
  var hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  function getParam(k) {
    var v = searchParams.get(k);
    return v !== null ? v : hashParams.get(k);
  }

  var looks = Ink.looks();
  var palettes = Ink.palettes();
  var lookReq = getParam('look');
  var lookId = (lookReq && looks.indexOf(lookReq) !== -1) ? lookReq
    : (looks.indexOf(DEFAULT_LOOK) !== -1 ? DEFAULT_LOOK : looks[0]);
  var palReq = getParam('pal');
  var palId = (palReq && palettes.indexOf(palReq) !== -1) ? palReq
    : (palettes.indexOf(DEFAULT_PAL) !== -1 ? DEFAULT_PAL : palettes[0]);

  var tParam = getParam('t');
  var hasT = tParam !== null && tParam !== '' && !isNaN(parseFloat(tParam));
  var t = hasT ? parseFloat(tParam) : 0;
  var uiParam = getParam('ui');
  var ui = uiParam === '0' ? false : true;
  var seed = getParam('seed');

  var root = document.getElementById('stage-root');
  var ctrl = Ink.mount(root, { scene: DEFAULT_SCENE, look: lookId, pal: palId, t: t, ui: ui, seed: seed });
  if (!hasT) {
    ctrl.ready.then(function () { ctrl.play(); });
  }
})();
`.trim();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inkpress — ${escapeHtml(id)}</title>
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
</head>
<body>
  <div id="stage-root"></div>
  <script>
${scripts.join('\n</script>\n  <script>\n')}
  </script>
  <script>
${bootScript}
  </script>
</body>
</html>
`;
}

function resolveItemAnswer(item) {
  const fig = item.fig || null;
  let raw = item.fig?.spec?.answer ?? item.spec?.answer ?? null;
  if ((raw == null || String(raw).trim() === '') && item.tourFrame) {
    const tf = item.tourFrame;
    const pl = tf.payload || {};
    const fr = tf.frameDef || {};
    if (fr.kind === 'stop') raw = pl.stops?.[fr.stopIndex]?.spec?.answer ?? null;
    else if (fr.kind === 'overview') raw = pl.overview?.answer ?? null;
    else if (fr.kind === 'final') raw = pl.answer ?? null;
  }
  if (raw == null || String(raw).trim() === '') return '';
  const numMap = new Map();
  if (fig) {
    for (const a of fig.assertions || []) {
      numMap.set(a.id, formatNum(a.value, a.dec, a.unit));
    }
    for (const set of [fig.computed, fig.computedB, fig.computedLink]) {
      if (!set || !set.nums) continue;
      for (const [k, n] of Object.entries(set.nums)) {
        const key = set.ns ? `${set.ns}.${k}` : k;
        if (!numMap.has(key)) {
          numMap.set(key, formatNum(n.value, n.dec != null ? n.dec : 2, n.unit || ''));
        }
      }
    }
  }
  return String(raw).replace(/\{num:([a-zA-Z0-9_.-]+)\}/g, (full, key) => (
    numMap.has(key) ? numMap.get(key) : full
  )).trim();
}

export function buildPageBundle({ items, look, pal, tokens, kitFiles = [], fontFamilies = null, includeTypeCss = true }) {
  const looks = [look, ...(items || []).map((it) => it && it.look)].filter(Boolean);
  const { fontsCss, katexCss, typeCss } = buildSharedHead({ looks, fontFamilies, includeTypeCss });
  const scripts = buildCoreScripts(items, kitFiles);
  const palTok = (tokens && tokens.palettes && tokens.palettes[pal]) || (tokens && tokens.palettes && tokens.palettes.rose) || {};
  const paper = palTok.paper || '#F4ECDD';
  const paper2 = palTok.paper2 || paper;
  const ink = palTok.ink || '#2B1A4F';
  const mute = palTok.mute || '#7A6A93';
  const c1 = palTok.c1 || '#EE4C8B';
  const c3 = palTok.c3 || c1;
  const fontFamily = look === 'poster'
    ? "'Space Grotesk', sans-serif"
    : "'Space Mono', monospace";

  const sectionsHtml = items.map((item, idx) => {
    const spec = item.fig?.spec || item.spec || {};
    const q = spec.question || spec.title || '';
    const qHtml = q ? `\n      <h2 class="ink-question">${escapeHtml(q)}</h2>` : '';
    const ans = resolveItemAnswer(item);
    const ansHtml = ans
      ? `\n      <details class="ink-answer">\n        <summary class="ink-answer-toggle">Answer</summary>\n        <p class="ink-answer-body">${escapeHtml(ans)}</p>\n      </details>`
      : '';
    return `    <section class="ink-figure" data-idx="${idx}">${qHtml}
      <div class="ink-frame" id="fig-frame-${idx}"></div>
      <div class="ink-controls" id="fig-ctrl-${idx}">
        <button type="button" class="ink-btn ink-play" aria-label="Play">&#9654;</button>
        <button type="button" class="ink-btn ink-replay" aria-label="Replay">&#8634;</button>
        <input type="range" class="ink-scrub" min="0" max="1000" value="1000" step="1" aria-label="Timeline">
        <span class="ink-time"></span>
      </div>${ansHtml}
    </section>`;
  }).join('\n');

  const mountConfig = items.map((item, idx) => ({
    elId: `fig-frame-${idx}`,
    ctrlId: `fig-ctrl-${idx}`,
    id: item.id,
    look: item.look || look || 'plate',
    pal: item.pal || pal || 'rose',
  }));

  const bootScript = `
(function () {
  var ITEMS = ${JSON.stringify(mountConfig)};
  var ctrls = ITEMS.map(function (cfg, idx) {
    var el = document.getElementById(cfg.elId);
    var ctrlBar = document.getElementById(cfg.ctrlId);
    var sc = Ink.scene(cfg.id);
    var endT = sc.static ? 0 : (sc.dur || 12);
    var playBtn = ctrlBar ? ctrlBar.querySelector('.ink-play') : null;
    var replayBtn = ctrlBar ? ctrlBar.querySelector('.ink-replay') : null;
    var scrubEl = ctrlBar ? ctrlBar.querySelector('.ink-scrub') : null;
    var timeEl = ctrlBar ? ctrlBar.querySelector('.ink-time') : null;
    var st = {
      idx: idx, id: cfg.id, look: cfg.look, pal: cfg.pal,
      el: el, ctrlBar: ctrlBar, playBtn: playBtn, replayBtn: replayBtn,
      scrubEl: scrubEl, timeEl: timeEl, ctrl: null, mounted: false, endT: endT, curT: endT,
      playing: false, raf: 0, lastTs: 0, seenObserver: false, inView: false
    };
    if (ctrlBar && !(endT > 0)) {
      ctrlBar.hidden = true;
    }
    el.addEventListener('click', function () {
      ensureMounted(st).then(function () { togglePlay(st); });
    });
    if (playBtn) {
      playBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        ensureMounted(st).then(function () { togglePlay(st); });
      });
    }
    if (replayBtn) {
      replayBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        ensureMounted(st).then(function () { playOnce(st); });
      });
    }
    if (scrubEl) {
      scrubEl.addEventListener('input', function () {
        var frac = Number(scrubEl.value) / 1000;
        ensureMounted(st).then(function () {
          stopAnim(st, false);
          seekTo(st, frac * st.endT);
        });
      });
    }
    syncUi(st);
    return st;
  });

  function ensureMounted(st) {
    if (st.ctrl) return st.ctrl.ready;
    st.ctrl = Ink.mount(st.el, {
      scene: st.id, look: st.look, pal: st.pal, t: st.curT, ui: false, skipGlobal: true
    });
    st.mounted = true;
    return st.ctrl.ready.then(function () {
      if (st.ctrl) seekTo(st, st.curT);
    });
  }

  function unmountFig(st) {
    if (!st || allPinned || st.idx === 0 || !st.ctrl || st.playing) return;
    stopAnim(st, false);
    if (typeof st.ctrl.destroy === 'function') st.ctrl.destroy();
    st.ctrl = null;
    st.mounted = false;
    st.el.innerHTML = '';
  }

  function syncUi(st) {
    if (st.playBtn) {
      st.playBtn.innerHTML = st.playing ? '&#10074;&#10074;' : '&#9654;';
      st.playBtn.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
    }
    if (st.scrubEl && st.endT > 0) {
      st.scrubEl.value = String(Math.round((st.curT / st.endT) * 1000));
    }
    if (st.timeEl) {
      st.timeEl.textContent = st.endT > 0 ? (st.curT.toFixed(1) + 's / ' + st.endT.toFixed(1) + 's') : '';
    }
  }

  function seekTo(st, t) {
    var clamped = Math.max(0, Math.min(st.endT, Number(t) || 0));
    st.curT = clamped;
    if (st.ctrl) st.ctrl.seek(clamped);
    syncUi(st);
  }

  function stopAnim(st, restAtEnd) {
    if (st.raf) {
      cancelAnimationFrame(st.raf);
      st.raf = 0;
    }
    st.playing = false;
    st.lastTs = 0;
    if (restAtEnd) seekTo(st, st.endT);
    else syncUi(st);
  }

  function playFrom(st, startT) {
    stopAnim(st, false);
    if (!(st.endT > 0)) {
      seekTo(st, 0);
      return;
    }
    st.playing = true;
    seekTo(st, startT);
    function step(ts) {
      if (!st.playing) return;
      if (!st.lastTs) st.lastTs = ts;
      var dt = Math.max(0, (ts - st.lastTs) / 1000);
      st.lastTs = ts;
      var nextT = st.curT + dt;
      if (nextT >= st.endT) {
        st.playing = false;
        st.raf = 0;
        st.lastTs = 0;
        seekTo(st, st.endT);
        return;
      }
      seekTo(st, nextT);
      st.raf = requestAnimationFrame(step);
    }
    st.raf = requestAnimationFrame(step);
  }

  function playOnce(st) {
    playFrom(st, 0);
  }

  function togglePlay(st) {
    if (st.playing) {
      stopAnim(st, false);
      return;
    }
    var fromT = st.curT >= st.endT - 0.02 ? 0 : st.curT;
    playFrom(st, fromT);
  }

  var hasIO = typeof IntersectionObserver === 'function';
  var allPinned = !hasIO;

  function mountAll() {
    allPinned = true;
    return Promise.all(ctrls.map(function (st) { return ensureMounted(st); })).then(function () {
      return new Promise(function (res) {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { res(true); });
        });
      });
    });
  }

  window.__inkPage = { items: ctrls, ensureMounted: ensureMounted, unmountFig: unmountFig, mountAll: mountAll };

  var vh = window.innerHeight || 1080;
  var initialMounts = [];
  ctrls.forEach(function (st) {
    var rect = st.el.getBoundingClientRect();
    var nearFold = st.idx === 0 || (rect.bottom >= -600 && rect.top <= vh + 600);
    if (!hasIO || nearFold) initialMounts.push(ensureMounted(st));
  });

  Promise.all(initialMounts).then(function () {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (ctrls.length > 0 && ctrls[0].ctrl) {
          Ink._activeCtrl = ctrls[0].ctrl;
        }
        window.__ink = {
          ready: Promise.resolve(true),
          mountAll: mountAll,
          get frameReady() {
            return Promise.all(ctrls.map(function (st) {
              return st.ctrl && st.ctrl.frameReady ? st.ctrl.frameReady : Promise.resolve(true);
            }));
          },
          get pendingAssets() {
            var total = 0;
            for (var i = 0; i < ctrls.length; i++) {
              if (ctrls[i].ctrl && ctrls[i].ctrl.pendingAssets) total += ctrls[i].ctrl.pendingAssets;
            }
            return total;
          },
          seek: function (t) { return ctrls[0] && ctrls[0].ctrl ? ctrls[0].ctrl.seek(t) : undefined; },
          probe: function (t) { return ctrls[0] && ctrls[0].ctrl ? ctrls[0].ctrl.probe(t) : null; },
          dur: ctrls[0] ? ctrls[0].endT : 0
        };

        if (hasIO) {
          var mountIo = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              var idx = Number(entry.target.getAttribute('data-idx'));
              var st = ctrls[idx];
              if (!st) return;
              if (entry.isIntersecting) ensureMounted(st);
              else unmountFig(st);
            });
          }, { rootMargin: '600px 0px', threshold: 0 });
          document.querySelectorAll('.ink-figure').forEach(function (sec) { mountIo.observe(sec); });
        }

        var reduced = typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced && hasIO) {
          var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              var idx = Number(entry.target.getAttribute('data-idx'));
              var st = ctrls[idx];
              if (!st) return;
              if (!st.seenObserver) {
                st.seenObserver = true;
                st.inView = entry.isIntersecting;
                return;
              }
              if (!st.inView && entry.isIntersecting) {
                ensureMounted(st).then(function () { playOnce(st); });
              } else if (st.inView && !entry.isIntersecting) {
                stopAnim(st, true);
              }
              st.inView = entry.isIntersecting;
            });
          }, { threshold: 0.35 });
          document.querySelectorAll('.ink-figure').forEach(function (sec) { io.observe(sec); });
        }
      });
    });
  });
})();
`.trim();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inkpress Page</title>
  <style>
${fontsCss}
  </style>
  <style>
${katexCss}
  </style>${typeCss ? `\n  <style>\n${typeCss}\n  </style>` : ''}
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: ${paper};
      color: ${ink};
      font-family: ${fontFamily};
    }
    .ink-page {
      max-width: 1152px;
      margin: 0 auto;
      padding: 48px 24px 72px;
      display: flex;
      flex-direction: column;
      gap: 56px;
    }
    .ink-figure {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ink-question {
      margin: 0;
      font-size: 1.35rem;
      line-height: 1.35;
      font-weight: 700;
      color: ${ink};
    }
    .ink-frame {
      width: 100%;
      aspect-ratio: 16 / 9;
      position: relative;
      overflow: hidden;
      cursor: pointer;
    }
    .ink-controls {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 2px;
      color: ${mute};
      font-size: 0.85rem;
    }
    .ink-controls[hidden] {
      display: none;
    }
    .ink-btn {
      appearance: none;
      background: ${paper2};
      color: ${ink};
      border: 1px solid ${mute};
      border-radius: 6px;
      padding: 4px 10px;
      font: inherit;
      font-size: 0.82rem;
      line-height: 1.2;
      cursor: pointer;
    }
    .ink-btn:hover {
      border-color: ${c1};
      color: ${c3};
    }
    .ink-scrub {
      flex: 1;
      accent-color: ${c1};
      cursor: pointer;
      height: 4px;
    }
    .ink-time {
      font-variant-numeric: tabular-nums;
      min-width: 6.5em;
      text-align: right;
      color: ${mute};
    }
    .ink-answer {
      background: ${paper2};
      border-left: 3px solid ${c1};
      border-radius: 4px;
      padding: 8px 14px;
      font-size: 0.95rem;
      line-height: 1.45;
    }
    .ink-answer-toggle {
      cursor: pointer;
      font-weight: 700;
      color: ${c3};
      list-style: none;
      user-select: none;
    }
    .ink-answer-toggle::-webkit-details-marker {
      display: none;
    }
    .ink-answer-toggle::before {
      content: '+ ';
      font-weight: 700;
    }
    .ink-answer[open] .ink-answer-toggle::before {
      content: '− ';
    }
    .ink-answer-body {
      margin: 8px 0 2px;
      color: ${ink};
    }
  </style>
</head>
<body>
  <main class="ink-page">
${sectionsHtml}
  </main>
  <script>
${scripts.join('\n</script>\n  <script>\n')}
  </script>
  <script>
${bootScript}
  </script>
</body>
</html>
`;
}
