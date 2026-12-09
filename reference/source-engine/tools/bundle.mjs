#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function usage() {
  console.error('Usage: node tools/bundle.mjs <scene> [look] [pal] [out.html]');
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length < 1 || args[0] === '-h' || args[0] === '--help') {
  usage();
}

const scene = args[0];
if (!/^[a-z0-9_-]+$/i.test(scene)) {
  console.error(`Invalid scene id: ${scene}`);
  process.exit(1);
}

const look = args[1] || 'plate';
const pal = args[2] || 'rose';
const outPath = args[3]
  ? path.resolve(process.cwd(), args[3])
  : path.join(ROOT, 'out', 'bundle', `${scene}_${look}_${pal}.html`);

const scenePath = path.join(ROOT, 'scenes', `${scene}.js`);
if (!fs.existsSync(scenePath)) {
  console.error(`Scene file not found: ${scenePath}`);
  process.exit(1);
}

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

const dataUriCache = new Map();

function fileToDataUri(absPath) {
  if (dataUriCache.has(absPath)) {
    return dataUriCache.get(absPath);
  }
  if (!fs.existsSync(absPath)) {
    throw new Error(`Referenced asset not found: ${absPath}`);
  }
  const ext = path.extname(absPath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const b64 = fs.readFileSync(absPath).toString('base64');
  const uri = `data:${mime};base64,${b64}`;
  dataUriCache.set(absPath, uri);
  return uri;
}

function inlineCssFonts(cssPath) {
  const dir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, 'utf8');

  css = css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    if (!/\.woff2/i.test(block)) return block;
    return block
      .replace(/,\s*url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)/gi, '')
      .replace(/url\([^)]+\.(?:woff|ttf)["']?\)\s*format\(["']?(?:woff|truetype)["']?\)\s*,/gi, '');
  });

  css = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (full, _quote, rawUrl) => {
    const clean = rawUrl.trim();
    if (/^(data:|https?:|blob:)/i.test(clean)) return full;
    const rel = clean.split(/[?#]/)[0];
    const abs = path.resolve(dir, rel);
    return `url("${fileToDataUri(abs)}")`;
  });

  const leftover = [...css.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g)]
    .map((m) => m[2].trim())
    .filter((u) => !u.startsWith('data:'));
  if (leftover.length > 0) {
    throw new Error(`Unresolved url() references in ${cssPath}: ${leftover.join(', ')}`);
  }

  return css.replace(/<\/(style)/gi, '<\\/$1');
}

function safeInlineJs(relPath) {
  const absPath = path.join(ROOT, relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Script file not found: ${absPath}`);
  }
  return fs.readFileSync(absPath, 'utf8').replace(/<\/(script)/gi, '<\\/$1');
}

const fontsCss = inlineCssFonts(path.join(ROOT, 'engine', 'vendor', 'fonts.css'));
const katexCss = inlineCssFonts(path.join(ROOT, 'engine', 'vendor', 'katex', 'katex.min.css'));

const scripts = [
  'engine/vendor/katex/katex.min.js',
  'engine/tokens.js',
  'engine/ink.js',
  'engine/looks.js',
  'engine/parts.js',
  'stickers/stickers.js',
  `scenes/${scene}.js`,
].map(safeInlineJs);

const bootScript = `
(function () {
  var DEFAULT_SCENE = ${JSON.stringify(scene)};
  var DEFAULT_LOOK = ${JSON.stringify(look)};
  var DEFAULT_PAL = ${JSON.stringify(pal)};

  var searchParams = new URLSearchParams(window.location.search);
  var hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  function getParam(k) {
    var v = searchParams.get(k);
    return v !== null ? v : hashParams.get(k);
  }

  var looks = Ink.looks();
  var palettes = Ink.palettes();

  var lookReq = getParam('look');
  var lookId = (lookReq && looks.indexOf(lookReq) !== -1)
    ? lookReq
    : (looks.indexOf(DEFAULT_LOOK) !== -1 ? DEFAULT_LOOK : looks[0]);

  var palReq = getParam('pal');
  var palId;
  if (palReq && palettes.indexOf(palReq) !== -1) {
    palId = palReq;
  } else if (lookReq && lookId !== DEFAULT_LOOK) {
    var lk = Ink.look(lookId);
    palId = (lk && lk.defaultPalettes && lk.defaultPalettes[0]) || DEFAULT_PAL;
  } else if (palettes.indexOf(DEFAULT_PAL) !== -1) {
    palId = DEFAULT_PAL;
  } else {
    var defLk = Ink.look(lookId);
    palId = (defLk && defLk.defaultPalettes && defLk.defaultPalettes[0]) || palettes[0];
  }

  var tParam = getParam('t');
  var hasT = tParam !== null && tParam !== '' && !isNaN(parseFloat(tParam));
  var t = hasT ? parseFloat(tParam) : 0;
  var uiParam = getParam('ui');
  var ui = uiParam === '0' ? false : true;
  var seed = getParam('seed');

  var root = document.getElementById('stage-root');
  var ctrl = Ink.mount(root, {
    scene: DEFAULT_SCENE,
    look: lookId,
    pal: palId,
    t: t,
    ui: ui,
    seed: seed
  });
  if (!hasT) {
    ctrl.ready.then(function () {
      ctrl.play();
    });
  }
})();
`.trim();

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inkpress — ${scene}</title>
  <style>
${fontsCss}
  </style>
  <style>
${katexCss}
  </style>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0B0C0E;
    }
    #stage-root {
      width: 100%;
      height: 100%;
      position: relative;
      overflow: hidden;
    }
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

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');

const bytes = Buffer.byteLength(html, 'utf8');
const kb = (bytes / 1024).toFixed(1);
const mb = (bytes / (1024 * 1024)).toFixed(2);
const relOut = path.relative(ROOT, outPath) || outPath;
console.log(`Bundled ${relOut} (${mb} MB, ${kb} KB, ${bytes} bytes)`);
