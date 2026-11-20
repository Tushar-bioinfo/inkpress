import cp from 'node:child_process';
import { runProfile as runLessonProfile } from './profile.mjs';
import { runSeries } from './series.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { ALLOWED_LOOKS, ALLOWED_PALS, ROOT, loadKit, loadProfile } from './kit.mjs';
import { formatLintLines, lintLesson, loadLessonInput, runLessonLint } from './lesson-lint.mjs';

const LESSON_FORMATS = Object.freeze(['page', 'play', 'still', 'video']);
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

function inlineCssAssets(cssPath, cache) {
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
    return `url("${fileToDataUri(path.resolve(dir, rel), cache)}")`;
  });
  return css.replace(/<\/(style)/gi, '<\\/$1');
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

export function buildLessonHtml({ spec, jsSrc, look = 'plate', pal = 'rose', mode = 'step' }) {
  const templatePath = path.join(ROOT, 'lesson.html');
  let html = fs.readFileSync(templatePath, 'utf8');
  const cache = new Map();

  // Patch URLSearchParams(location.search) defaults while keeping explicit query parameters authoritative.
  const defaults = { lesson: spec.id, look, pal, mode };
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

  // Discover stylesheets dynamically from lesson.html and inline them + their font/asset URLs.
  html = html.replace(/<link\b([^>]*)>/gi, (full, attrs) => {
    const rel = readAttr(attrs, 'rel');
    const href = readAttr(attrs, 'href');
    if (rel.toLowerCase() !== 'stylesheet' || !href || /^(data:|https?:|blob:)/i.test(href)) return full;
    const cssPath = path.resolve(ROOT, href);
    if (!fs.existsSync(cssPath)) throw new Error(`Stylesheet not found: ${cssPath}`);
    return `<style>\n${inlineCssAssets(cssPath, cache)}\n  </style>`;
  });

  // Discover script tags dynamically from lesson.html in exact load order and inline each file.
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (full, attrs) => {
    const src = readAttr(attrs, 'src');
    if (!src || /^(data:|https?:|blob:)/i.test(src)) return full;
    const jsPath = path.resolve(ROOT, src);
    if (!fs.existsSync(jsPath)) throw new Error(`Script referenced by lesson.html not found: ${jsPath}`);
    return `<script>\n${escapeScriptBody(fs.readFileSync(jsPath, 'utf8'))}\n  </script>`;
  });

  if (!replacedLoader) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `  ${injected}\n</head>`);
    else html = `${injected}\n${html}`;
  }

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>Inkpress Lesson — ${escapeHtml(spec.id)}</title>`);
  return html;
}

function buildCosineTemplate(id) {
  return `// Starter lesson: cosine similarity between two 2D vectors.
// CHANGE: data values, objects, knobs, and beats below, then run:
//   ink lesson lint ${id}.js && ink lesson build ${id}.js --format page
Ink.lesson({
  id: ${JSON.stringify(id)},
  seed: 7,

  // CHANGE: toy input vectors u and v (try numbers that clearly point differently).
  data: {
    u: [[0.9], [0.3]],
    v: [[0.4], [0.8]],
  },

  // CHANGE: interactive sliders for step mode and the drag beat in play mode.
  knobs: [
    { id: 'u1', bind: 'u[0]', min: -1, max: 1, tex: 'u_1' },
    { id: 'u2', bind: 'u[1]', min: -1, max: 1, tex: 'u_2' },
    { id: 'v1', bind: 'v[0]', min: -1, max: 1, tex: 'v_1' },
    { id: 'v2', bind: 'v[1]', min: -1, max: 1, tex: 'v_2' },
  ],

  // CHANGE: named stage objects (ids stay fixed across beats so they slide smoothly).
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'vec', label: 'vectors', icon: 'pixels', of: 'u', c: 'c1' },
        { id: 'angle', label: 'angle', icon: 'hinge', c: 'c3' },
      ],
    },
    u: { kind: 'tensor', of: 'u', sym: 'u', role: 'query', c: 'c1', rows: 'd_#', rowRole: 'dim' },
    v: { kind: 'tensor', of: 'v', sym: 'v', role: 'key', c: 'c4', rows: 'd_#', rowRole: 'dim' },
    plane: { kind: 'plane', w: 500, h: 500, xr: [-1.2, 1.2], yr: [-1.2, 1.2], xl: 'd_1', yl: 'd_2' },
    cosEq: { kind: 'eq', tex: '\\\\cos\\\\theta=\\\\frac{{u}\\\\cdot{v}}{\\\\|{u}\\\\|\\\\,\\\\|{v}\\\\|}', size: 72 },
  },

  // CHANGE: beats tell the story step by step (q <= 8 words, say <= 14 words, <= 2 knobs/beat).
  beats: [
    {
      name: 'overview',
      q: 'How close are two vectors?',
      say: 'We compare direction by measuring the angle between two vectors.',
      layout: 'hero',
      show: ['arch'],
      do: [['enter', 'arch'], ['wait', 2]],
    },
    {
      name: 'inputs',
      q: 'What numbers enter?',
      say: 'Each vector holds two coordinates along our two axes.',
      layout: 'pair',
      show: ['u', 'v'],
      do: [['zoomIn', 'arch.vec', ['u', 'v']]],
    },
    {
      name: 'by hand',
      q: 'Where do they point?',
      say: 'Plot both vectors from the origin to see the angle.',
      layout: 'plot',
      show: ['u', 'v'],
      hero: 'plane',
      do: [['enter', 'plane'], ['morph', 'u', 'plane']],
    },
    {
      name: 'formula',
      q: 'How do we normalize alignment?',
      say: 'Divide the dot product by both lengths so scale drops out.',
      layout: 'row',
      show: ['u', '\\\\cdot', 'v'],
      below: ['cosEq'],
      do: [['enter', 'cosEq']],
    },
    {
      name: 'what if',
      q: 'What if u turns toward v?',
      say: 'Slide u_2 up to line the arrows up.',
      layout: 'plot',
      show: ['u', 'v'],
      hero: 'plane',
      do: [['knob', 'u2', [[0, 0.3], [3, 0.9], [6, 0.3]]]],
    },
  ],
});
`;
}

function buildBlankTemplate(id) {
  return `// Blank dense-layer lesson starter.
// CHANGE: data, knobs, objects, and beats below, then run:
//   ink lesson lint ${id}.js && ink lesson build ${id}.js --format page
Ink.lesson({
  id: ${JSON.stringify(id)},
  seed: 7,

  // CHANGE: toy inputs only (z and h are computed automatically by lmath).
  data: {
    x: [[0.8], [0.4]],
    W: [[0.7, -0.5]],
    b: [[0.1]],
  },

  // CHANGE: map your tensor names to layer roles (x, W, b, z, h, act).
  layer: { x: 'x', W: 'W', b: 'b', z: 'z', h: 'h', act: 'relu' },

  // CHANGE: bind sliders to cells in data (max 2 knobs used per beat).
  knobs: [
    { id: 'x1', bind: 'x[0]', min: 0, max: 1, tex: 'x_1' },
    { id: 'x2', bind: 'x[1]', min: 0, max: 1, tex: 'x_2' },
  ],

  // CHANGE: define the objects on stage.
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'in', label: 'input', icon: 'pixels', of: 'x', c: 'c1' },
        { id: 'dense', label: 'layer', icon: 'dense', c: 'c4' },
        { id: 'out', label: 'output', icon: 'cells', of: 'h', c: 'c3' },
      ],
    },
    x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rows: '\\\\ca{x_#}', rowRole: 'feature' },
    W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rows: 'n_#', rowRole: 'neuron', cols: '\\\\ca{x_#}', colRole: 'input' },
    b: { kind: 'tensor', of: 'b', sym: 'b', role: 'bias', c: 'c2' },
    z: { kind: 'tensor', of: 'z', sym: 'z', role: 'sum', c: 'ink', blank: true },
    h: { kind: 'tensor', of: 'h', sym: 'h', role: 'output', c: 'c3', blank: true },
    relu: { kind: 'plot', fn: 'relu', w: 380, h: 260, xr: [-1.2, 1.2], yr: [-0.3, 1.2], xl: 'z', yl: '\\\\cc{h}', tex: '\\\\cc{h}=\\\\max(0,\\\\,z)' },
  },

  // CHANGE: add beats (overview -> by hand -> closing what-if question).
  beats: [
    {
      name: 'overview',
      q: 'What does this layer do?',
      say: 'Inputs pass through weights and ReLU to produce one output.',
      layout: 'hero',
      show: ['arch'],
      do: [['enter', 'arch'], ['wait', 2]],
    },
    {
      name: 'by hand',
      q: 'How does neuron 1 compute z?',
      say: 'Multiply weights by inputs, add the bias, then apply ReLU.',
      layout: 'calc',
      show: ['W', 'x', '+', 'b', '=', 'z', '\\\\to', 'h'],
      side: 'relu',
      do: [['zoomIn', 'arch.dense'], ['enter', ['relu', 'h']], ['dotUnroll', 0], ['addBias', 0], ['activate', 0]],
    },
    {
      name: 'what if',
      q: 'What if x_2 grows larger?',
      say: 'Slide x_2 up and watch how the ReLU output moves.',
      layout: 'plot',
      show: ['x', '\\\\to', 'z', '\\\\to', 'h'],
      hero: 'relu',
      do: [['knob', 'x2', [[0, 0.4], [3, 1.0], [6, 0.4]]]],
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
  const defName = format === 'play' ? `${id}-play.html` : `${id}.${ext}`;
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
    console.log('usage: ink lesson build <lesson.js|lesson.json> --format page|play|still|video [--look plate|poster] [--pal rose|night] [--out DIR|FILE] [--fps N]');
    return 1;
  }
  const format = flags.format || 'page';
  if (!LESSON_FORMATS.includes(format)) {
    console.log(`FAIL --format | expected one of ${LESSON_FORMATS.join(', ')}, got ${JSON.stringify(format)} | fix: pass --format page|play|still|video`);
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

  if (format === 'page' || format === 'play') {
    const html = buildLessonHtml({ spec, jsSrc: loaded.jsSrc, look, pal, mode: format === 'play' ? 'play' : 'step' });
    fs.mkdirSync(path.dirname(out.file), { recursive: true });
    fs.writeFileSync(out.file, html, 'utf8');
    console.log(`OK   ${spec.id} ${format} ${relDisplay(out.file)}`);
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
  fs.writeFileSync(bundlePath, buildLessonHtml({ spec, jsSrc: loaded.jsSrc, look, pal, mode: 'play' }), 'utf8');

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
          const beats = await page.eval('(window.__lesson && (window.__lesson.beats || (window.__lesson.les && window.__lesson.les.beats))) || []');
          if (!Array.isArray(beats) || beats.length === 0) {
            throw new Error('Lesson runtime did not expose any beats on window.__lesson.beats');
          }
          for (let k = 0; k < beats.length; k++) {
            const b = beats[k];
            const tEnd = Math.max(b.t0, Math.min(b.t1 - 0.02, b.t0 + (b.t1 - b.t0) * 0.995));
            await page.eval(`(function () {
              if (window.__lesson && typeof window.__lesson.show === 'function') window.__lesson.show(${tEnd});
              else if (window.__ink && typeof window.__ink.seek === 'function') window.__ink.seek(${tEnd});
              return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
            })()`);
            const pngName = `${spec.id}_${look}_${pal}_b${String(k + 1).padStart(2, '0')}.png`;
            const pngPath = path.join(out.dir, pngName);
            fs.writeFileSync(pngPath, await page.png());
            shots.push({ name: b.name || `beat ${k + 1}`, file: pngPath });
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
    const fps = Math.max(1, Number(flags.fps) || 30);
    fs.mkdirSync(path.dirname(out.file), { recursive: true });
    let totalFrames = 0;
    let dur = 0;

    await withBrowser(async (browser) => {
      const page = await browser.page(url);
      try {
        dur = await page.eval('(window.__lesson && window.__lesson.les && window.__lesson.les.dur) || (window.__lesson && window.__lesson.beats && window.__lesson.beats.length ? window.__lesson.beats[window.__lesson.beats.length - 1].t1 : 0) || (window.__ink && window.__ink.dur) || 0');
        totalFrames = Math.max(1, Math.round(dur * fps));

        const ff = cp.spawn('ffmpeg', [
          '-y', '-loglevel', 'error',
          '-f', 'image2pipe', '-vcodec', 'png', '-r', String(fps),
          '-i', 'pipe:0',
          '-c:v', 'libx264',
          '-profile:v', 'high',
          '-crf', '18',
          '-preset', 'fast',
          '-pix_fmt', 'yuv420p',
          '-movflags', '+faststart',
          out.file,
        ], { stdio: ['pipe', 'ignore', 'pipe'] });

        let ffErr = '';
        ff.stderr.on('data', (d) => { ffErr += d.toString(); });
        const ffDone = new Promise((res, rej) => {
          ff.once('error', rej);
          ff.once('exit', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${ffErr.trim()}`))));
        });

        for (let f = 0; f < totalFrames; f++) {
          const tt = f / fps;
          await page.eval(`(function () {
            if (window.__lesson && typeof window.__lesson.show === 'function') window.__lesson.show(${tt});
            else if (window.__ink && typeof window.__ink.seek === 'function') window.__ink.seek(${tt});
            return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
          })()`);
          const png = await page.png();
          if (!ff.stdin.write(png)) {
            await new Promise((r) => ff.stdin.once('drain', r));
          }
        }
        if (page.errors.length > 0) {
          ff.stdin.end();
          throw new Error(`Console/page errors: ${page.errors.join('; ')}`);
        }
        ff.stdin.end();
        await ffDone;
      } finally {
        await page.close();
      }
    });

    console.log(`OK   ${spec.id} video ${relDisplay(out.file)} (${totalFrames} frames, ${dur.toFixed(1)}s)`);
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
    console.log('  ink lesson build <lesson.js|lesson.json> --format page|play|still|video [--look plate|poster] [--pal rose|night] [--out DIR|FILE] [--fps N]');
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
