import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './kit.mjs';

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

function inlineCssAssets(cssPath) {
  const dir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, 'utf8');

  css = css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    if (!/\.woff2/i.test(block)) return block;
    return block
      .replace(/,\s*url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)/gi, '')
      .replace(/url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)\s*,/gi, '');
  });

  css = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (full, _q, rawUrl) => {
    const clean = rawUrl.trim();
    if (/^(data:|https?:|blob:)/i.test(clean)) return full;
    const rel = clean.split(/[?#]/)[0];
    const abs = path.resolve(dir, rel);
    return `url("${fileToDataUri(abs)}")`;
  });

  return css.replace(/<\/(style)/gi, '<\\/$1');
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

function buildSharedHead() {
  const fontsCss = inlineCssAssets(path.join(ROOT, 'engine', 'vendor', 'fonts.css'));
  const katexCss = inlineCssAssets(path.join(ROOT, 'engine', 'vendor', 'katex', 'katex.min.css'));
  return { fontsCss, katexCss };
}

function buildCoreScripts(items, kitFiles) {
  const core = [
    'engine/vendor/katex/katex.min.js',
    'engine/tokens.js',
    'engine/ink.js',
    'engine/looks.js',
    'engine/parts.js',
    'engine/tiles.js',
    'engine/tiles-core.js',
    'engine/tiles-bio.js',
    // Detailed drawings: same files and order as fig.html and cli/kit.mjs. Without them an html or
    // page build silently falls back to the plain drawings while stills come out detailed.
    'engine/detail-net.js',
    'engine/detail-tissue.js',
    'stickers/stickers.js',
    'engine/story.js',
    'engine/tour.js',
    ...selectKitFiles(items, kitFiles),
  ].map(readScriptSafe);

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

export function buildHtmlBundle({ id, look, pal, fig = null, slotSrc = null, sceneSrc = null, tourPayload = null, tourSlotSrcs = null, kitFiles = [] }) {
  const { fontsCss, katexCss } = buildSharedHead();
  const scripts = buildCoreScripts([{ fig, slotSrc, sceneSrc, tourPayload, tourSlotSrcs }], kitFiles);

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
  </style>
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

export function buildPageBundle({ items, look, pal, tokens, kitFiles = [] }) {
  const { fontsCss, katexCss } = buildSharedHead();
  const scripts = buildCoreScripts(items, kitFiles);
  const palTok = (tokens && tokens.palettes && tokens.palettes[pal]) || (tokens && tokens.palettes && tokens.palettes.rose) || {};
  const paper = palTok.paper || '#F4ECDD';
  const ink = palTok.ink || '#2B1A4F';
  const fontFamily = look === 'poster'
    ? "'Space Grotesk', sans-serif"
    : "'Space Mono', monospace";

  const sectionsHtml = items.map((item, idx) => {
    const spec = item.fig?.spec || item.spec || {};
    const q = spec.question || spec.title || '';
    const qHtml = q ? `\n      <h2 class="ink-question">${escapeHtml(q)}</h2>` : '';
    return `    <section class="ink-figure" data-idx="${idx}">${qHtml}
      <div class="ink-frame" id="fig-frame-${idx}"></div>
    </section>`;
  }).join('\n');

  const mountConfig = items.map((item, idx) => ({
    elId: `fig-frame-${idx}`,
    id: item.id,
    look: item.look || look || 'plate',
    pal: item.pal || pal || 'rose',
  }));

  const bootScript = `
(function () {
  var ITEMS = ${JSON.stringify(mountConfig)};
  var ctrls = ITEMS.map(function (cfg) {
    var el = document.getElementById(cfg.elId);
    var sc = Ink.scene(cfg.id);
    var endT = sc.static ? 0 : (sc.dur || 12);
    var ctrl = Ink.mount(el, { scene: cfg.id, look: cfg.look, pal: cfg.pal, t: endT, ui: false, skipGlobal: true });
    var st = { id: cfg.id, el: el, ctrl: ctrl, endT: endT, raf: 0, seenObserver: false, inView: false };
    el.addEventListener('click', function () {
      ctrl.ready.then(function () { playOnce(st); });
    });
    return st;
  });

  function stopAnim(st, restAtEnd) {
    if (st.raf) {
      cancelAnimationFrame(st.raf);
      st.raf = 0;
    }
    if (restAtEnd) st.ctrl.seek(st.endT);
  }

  function playOnce(st) {
    stopAnim(st, false);
    if (!(st.endT > 0)) {
      st.ctrl.seek(0);
      return;
    }
    var start = 0;
    st.ctrl.seek(0);
    function step(ts) {
      if (!start) start = ts;
      var elapsed = (ts - start) / 1000;
      if (elapsed >= st.endT) {
        st.ctrl.seek(st.endT);
        st.raf = 0;
        return;
      }
      st.ctrl.seek(elapsed);
      st.raf = requestAnimationFrame(step);
    }
    st.raf = requestAnimationFrame(step);
  }

  window.__inkPage = { items: ctrls };

  Promise.all(ctrls.map(function (st) {
    return st.ctrl.ready.then(function () {
      st.ctrl.seek(st.endT);
    });
  })).then(function () {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (ctrls.length > 0) {
          Ink._activeCtrl = ctrls[0].ctrl;
        }
        window.__ink = {
          ready: Promise.resolve(true),
          seek: function (t) { return ctrls[0] ? ctrls[0].ctrl.seek(t) : undefined; },
          probe: function (t) { return ctrls[0] ? ctrls[0].ctrl.probe(t) : null; },
          dur: ctrls[0] ? ctrls[0].endT : 0
        };

        var reduced = typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced && typeof IntersectionObserver === 'function') {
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
                playOnce(st);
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
  </style>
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
      gap: 14px;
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
