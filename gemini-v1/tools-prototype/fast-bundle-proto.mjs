#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const LOOK_FONTS = {
  plate: new Set(['Space Mono', 'Big Shoulders Display', 'Shantell Sans']),
  poster: new Set(['Big Shoulders Display', 'Space Grotesk', 'Shantell Sans', 'Space Mono']),
};

const assetCache = new Map();
function fileToDataUri(absPath) {
  if (assetCache.has(absPath)) return assetCache.get(absPath);
  const ext = path.extname(absPath).toLowerCase();
  const mime = ext === '.woff2' ? 'font/woff2'
    : ext === '.woff' ? 'font/woff'
    : ext === '.ttf' ? 'font/ttf'
    : ext === '.svg' ? 'image/svg+xml'
    : 'application/octet-stream';
  const uri = `data:${mime};base64,${fs.readFileSync(absPath).toString('base64')}`;
  assetCache.set(absPath, uri);
  return uri;
}

function inlineCssFiltered(cssPath, { allowedFamilies = null } = {}) {
  const dir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, 'utf8');
  css = css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    if (allowedFamilies) {
      const m = block.match(/font-family:\s*['"]([^'"]+)['"]/i);
      if (m && !allowedFamilies.has(m[1])) return '';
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
    return `url("${fileToDataUri(path.resolve(dir, rel))}")`;
  });
  return css.replace(/\n{3,}/g, '\n\n').replace(/<\/(style)/gi, '<\\/$1').trim();
}

function readScriptSafe(relOrAbs) {
  const abs = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(ROOT, relOrAbs);
  return fs.readFileSync(abs, 'utf8').replace(/<\/(script)/gi, '<\\/$1');
}

function stripLegacyLessonBoard(lessonJsSrc) {
  const lines = lessonJsSrc.split('\n');
  const startMarker = lines.findIndex((l) => l.includes('// ---------- compile ----------'));
  const filmMarker = lines.findIndex((l) => l.includes('// FILM (v8)'));
  if (startMarker < 0 || filmMarker < 0 || filmMarker <= startMarker) return lessonJsSrc;

  // Parse 2-space-indented top-level blocks in the legacy region and keep only the
  // transitive helper closure referenced by the v8 film engine (dataAt, keyAt, shapeTex,
  // fly, plotGeo, plotMap, axesCross, foldPlane).
  const blocks = [];
  let i = startMarker;
  while (i < filmMarker) {
    const m = /^  (?:function\s+([A-Za-z_$][\w$]*)|const\s+([A-Za-z_$][\w$]*)\s*=)/.exec(lines[i]);
    if (m) {
      const name = m[1] || m[2];
      const st = i;
      i += 1;
      while (i < filmMarker && !(/^  (?:function\s+|const\s+|\/\/ ----)/.test(lines[i]) && !lines[i].startsWith('    '))) i += 1;
      blocks.push({ name, src: lines.slice(st, i).join('\n') });
    } else {
      i += 1;
    }
  }

  const tailRaw = lines.slice(filmMarker).join('\n');
  const tailRuntime = tailRaw.replace(/Ink\.lessonInternals\s*=.*/, '');
  const kept = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    const corpus = `${tailRuntime}\n${blocks.filter((b) => kept.has(b.name)).map((b) => b.src).join('\n')}`;
    for (const b of blocks) {
      if (kept.has(b.name)) continue;
      if (new RegExp(`\\b${b.name}\\b`).test(corpus)) {
        kept.add(b.name);
        changed = true;
      }
    }
  }

  const sharedHelpers = blocks.filter((b) => kept.has(b.name)).map((b) => b.src).join('\n');
  const head = lines.slice(0, startMarker).join('\n')
    .replace('const les = spec.beats && spec.beats.some((b) => b.shot) ? compileFilm(spec) : compile(spec);',
      'const les = compileFilm(spec);');
  const tail = tailRaw
    .replace(
      'Ink.lessonInternals = { compileFilm, compile, P, DUR, HOLDS, solveLayout, boxOf, calcPlan, stageLayout, CALC };',
      'Ink.lessonInternals = { compileFilm, calcPlan, stageLayout, CALC };',
    );
  return `${head}\n${sharedHelpers}\n${tail}`;
}

function detectFigureFeatures({ items, kitFiles }) {
  let needsKatex = false, needsStickers = false, needsTiles = false, needsTilesBio = false;
  let needsDetailNet = false, needsDetailTissue = false, needsTour = false;
  const kitNeeded = new Set();

  const inspectSpec = (spec) => {
    if (!spec) return;
    if (spec.form && kitFiles.includes(`forms/${spec.form}.js`)) kitNeeded.add(`forms/${spec.form}.js`);
    if (spec.pattern && kitFiles.includes(`patterns/${spec.pattern}.js`)) kitNeeded.add(`patterns/${spec.pattern}.js`);
    if (spec.form === 'equation') needsKatex = true;
    if (spec.form === 'blocks') {
      needsTiles = true; needsDetailNet = true; needsDetailTissue = true; needsTilesBio = true;
    }
    const blob = JSON.stringify(spec);
    if (/\\(frac|theta|alpha|beta|sigma|sum|cdot|times|sqrt|hat|vec)|\$/.test(blob)) needsKatex = true;
    if (/"sticker"|S\.sticker/.test(blob)) needsStickers = true;
  };

  for (const item of items) {
    const srcBlob = [item.slotSrc, item.sceneSrc, ...(item.tourSlotSrcs || [])].filter(Boolean).join('\n');
    if (srcBlob) {
      if (/\.(math|tag)\s*\(|katex/i.test(srcBlob)) needsKatex = true;
      if (/\.sticker\s*\(|Ink\.sticker/.test(srcBlob)) needsStickers = true;
      if (/\.tile\s*\(|Ink\.tile/.test(srcBlob)) { needsTiles = true; needsTilesBio = true; }
      if (/Ink\.detail/.test(srcBlob)) { needsDetailNet = true; needsDetailTissue = true; }
    }
    inspectSpec(item.fig?.spec || item.spec);
    if (item.tourPayload) {
      needsTour = true;
      inspectSpec(item.tourPayload.overview);
      if (item.tourPayload.intro === 'build') kitNeeded.add('patterns/build-up.js');
      for (const st of item.tourPayload.stops || []) inspectSpec(st.spec);
    }
    for (const rel of kitNeeded) {
      const fSrc = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      if (/\.math\s*\(|math\s*:\s*true/.test(fSrc)) needsKatex = true;
      if (/\.sticker\s*\(/.test(fSrc)) needsStickers = true;
      if (/Ink\.tile|Ink\.kindDraw|Ink\.detail/.test(fSrc)) {
        needsTiles = true; needsTilesBio = true; needsDetailNet = true; needsDetailTissue = true;
      }
    }
  }
  return {
    needsKatex, needsStickers, needsTiles, needsTilesBio, needsDetailNet, needsDetailTissue, needsTour,
    selectedKitFiles: kitFiles.filter((f) => kitNeeded.has(f)),
  };
}

export function buildFastFigureHtml({ id, look = 'plate', pal = 'rose', fig = null, slotSrc = null, sceneSrc = null, tourPayload = null, tourSlotSrcs = null, kitFiles = [] }) {
  const feats = detectFigureFeatures({ items: [{ fig, slotSrc, sceneSrc, tourPayload, tourSlotSrcs }], kitFiles });
  const fontsCss = inlineCssFiltered(path.join(ROOT, 'engine', 'vendor', 'fonts.css'), { allowedFamilies: LOOK_FONTS[look] || null });
  const katexCss = feats.needsKatex ? inlineCssFiltered(path.join(ROOT, 'engine', 'vendor', 'katex', 'katex.min.css')) : '';

  const scripts = [];
  if (feats.needsKatex) scripts.push('engine/vendor/katex/katex.min.js');
  scripts.push('engine/tokens.js', 'engine/ink.js', 'engine/looks.js', 'engine/parts.js');
  if (feats.needsTiles) {
    scripts.push('engine/tiles.js', 'engine/tiles-core.js');
    if (feats.needsTilesBio) scripts.push('engine/tiles-bio.js');
  }
  if (feats.needsDetailNet) scripts.push('engine/detail-net.js');
  if (feats.needsDetailTissue) scripts.push('engine/detail-tissue.js');
  if (feats.needsStickers) scripts.push('stickers/stickers.js');
  scripts.push('engine/story.js');
  if (feats.needsTour) scripts.push('engine/tour.js');
  scripts.push(...feats.selectedKitFiles);

  const scriptBodies = scripts.map(readScriptSafe);
  if (slotSrc) scriptBodies.push(slotSrc.replace(/<\/(script)/gi, '<\\/$1'));
  if (Array.isArray(tourSlotSrcs)) for (const s of tourSlotSrcs) if (s) scriptBodies.push(s.replace(/<\/(script)/gi, '<\\/$1'));
  if (sceneSrc) scriptBodies.push(sceneSrc.replace(/<\/(script)/gi, '<\\/$1'));
  if (fig) scriptBodies.push(`Ink.story(${JSON.stringify(fig.spec)}, ${JSON.stringify({ comp: fig.comp, target: fig.target })});`);
  if (tourPayload) scriptBodies.push(`Ink.tour(${JSON.stringify(tourPayload)});`);

  const bootScript = `(function () {
  var DEFAULT_SCENE = ${JSON.stringify(id)}, DEFAULT_LOOK = ${JSON.stringify(look)}, DEFAULT_PAL = ${JSON.stringify(pal)};
  var sp = new URLSearchParams(window.location.search), hp = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  function getParam(k) { var v = sp.get(k); return v !== null ? v : hp.get(k); }
  var looks = Ink.looks(), palettes = Ink.palettes();
  var lr = getParam('look'), lookId = (lr && looks.indexOf(lr) !== -1) ? lr : (looks.indexOf(DEFAULT_LOOK) !== -1 ? DEFAULT_LOOK : looks[0]);
  var pr = getParam('pal'), palId = (pr && palettes.indexOf(pr) !== -1) ? pr : (palettes.indexOf(DEFAULT_PAL) !== -1 ? DEFAULT_PAL : palettes[0]);
  var tp = getParam('t'), hasT = tp !== null && tp !== '' && !isNaN(parseFloat(tp)), t = hasT ? parseFloat(tp) : 0;
  var ui = getParam('ui') === '0' ? false : true, seed = getParam('seed');
  var ctrl = Ink.mount(document.getElementById('stage-root'), { scene: DEFAULT_SCENE, look: lookId, pal: palId, t: t, ui: ui, seed: seed });
  if (!hasT) ctrl.ready.then(function () { ctrl.play(); });
})();`;

  return {
    features: feats,
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inkpress — ${id}</title>
  <style>\n${fontsCss}\n  </style>${katexCss ? `\n  <style>\n${katexCss}\n  </style>` : ''}
  <style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0B0C0E}#stage-root{width:100%;height:100%;position:relative;overflow:hidden}</style>
</head>
<body>
  <div id="stage-root"></div>
  <script>\n${scriptBodies.join('\n</script>\n  <script>\n')}\n  </script>
  <script>\n${bootScript}\n  </script>
</body>
</html>\n`,
  };
}

export function buildFastLessonHtml({ spec, jsSrc, look = 'plate', pal = 'rose', mode = 'step' }) {
  const isFilm = Array.isArray(spec.beats) && spec.beats.some((b) => b.shot);
  let html = fs.readFileSync(path.join(ROOT, 'lesson.html'), 'utf8');
  const allowedFonts = LOOK_FONTS[look] || null;
  const specStr = JSON.stringify(spec) + '\n' + jsSrc;
  const needsKatex = /\\|tex\s*:|kind\s*:\s*['"](eq|tensor|plot|plane)['"]/.test(specStr) || mode === 'step';

  const defaults = { lesson: spec.id, look, pal, mode };
  const defaultsShim = `<script>(function(){var D=${JSON.stringify(defaults)},N=window.URLSearchParams;function P(i){var r=new N(i);if(i===window.location.search)Object.keys(D).forEach(function(k){if(!r.has(k)&&D[k]!=null)r.set(k,String(D[k]));});return r;}P.prototype=N.prototype;window.URLSearchParams=P;})();</script>`;
  const injected = `${defaultsShim}\n  <script>\n${jsSrc.replace(/<\/(script)/gi, '<\\/$1')}\n  </script>`;

  let replacedLoader = false;
  html = html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs, body) => {
    if (/\bsrc\s*=/.test(attrs)) return full;
    if (!replacedLoader && /lessons\//.test(body) && /(document\.write|createElement|URLSearchParams)/.test(body)) {
      replacedLoader = true;
      return injected;
    }
    return full;
  });
  html = html.replace(/<link\b([^>]*)>/gi, (full, attrs) => {
    const hm = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (!hm) return full;
    const href = hm[1];
    if (href.includes('katex') && !needsKatex) return '';
    const cssPath = path.resolve(ROOT, href);
    const filtered = href.includes('fonts.css')
      ? inlineCssFiltered(cssPath, { allowedFamilies: allowedFonts })
      : inlineCssFiltered(cssPath);
    return `<style>\n${filtered}\n  </style>`;
  });
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (full, attrs) => {
    const sm = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (!sm) return full;
    const src = sm[1];
    if (src.includes('katex') && !needsKatex) return '';
    if (isFilm && src === 'engine/tour.js') return '';
    let body = fs.readFileSync(path.resolve(ROOT, src), 'utf8');
    if (isFilm && src === 'engine/lesson.js') body = stripLegacyLessonBoard(body);
    return `<script>\n${body.replace(/<\/(script)/gi, '<\\/$1')}\n  </script>`;
  });
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>Inkpress Lesson — ${spec.id}</title>`);
  return { html, isFilm, needsKatex };
}

export function decodePngRgba(buf) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error('Not a valid PNG buffer');
  let offset = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idats = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    offset += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) throw new Error(`Unsupported PNG: ${bitDepth}/${colorType}`);
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], rowIn = y * (stride + 1) + 1, rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[rowOut - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[rowOut - stride + x - bpp] : 0;
      let outVal = val;
      if (f === 1) outVal = (val + a) & 0xff;
      else if (f === 2) outVal = (val + b) & 0xff;
      else if (f === 3) outVal = (val + ((a + b) >> 1)) & 0xff;
      else if (f === 4) outVal = (val + paeth(a, b, c)) & 0xff;
      recon[rowOut + x] = outVal;
    }
  }
  if (bpp === 4) return { width, height, rgba: recon };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
    rgba[j] = recon[i]; rgba[j + 1] = recon[i + 1]; rgba[j + 2] = recon[i + 2]; rgba[j + 3] = 255;
  }
  return { width, height, rgba };
}

export function diffPngBuffers(pngA, pngB) {
  if (pngA.equals(pngB)) return { equal: true, diffPixels: 0, totalPixels: null, maxChannelDiff: 0 };
  const a = decodePngRgba(pngA), b = decodePngRgba(pngB);
  if (a.width !== b.width || a.height !== b.height) return { equal: false, reason: 'dimension mismatch', diffPixels: -1 };
  let diffPixels = 0, maxChannelDiff = 0;
  for (let i = 0; i < a.rgba.length; i += 4) {
    const m = Math.max(Math.abs(a.rgba[i] - b.rgba[i]), Math.abs(a.rgba[i + 1] - b.rgba[i + 1]), Math.abs(a.rgba[i + 2] - b.rgba[i + 2]), Math.abs(a.rgba[i + 3] - b.rgba[i + 3]));
    if (m > 0) { diffPixels += 1; if (m > maxChannelDiff) maxChannelDiff = m; }
  }
  return { equal: diffPixels === 0, diffPixels, totalPixels: a.width * a.height, maxChannelDiff };
}
