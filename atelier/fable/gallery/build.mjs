#!/usr/bin/env node
// Builds gallery/index.html (images by relative path) and
// gallery/fable-directions.html (single file, base64 JPEGs). Run: node gallery/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..', 'out');
const cacheDir = path.join(here, '.cache');
const LIMIT = Math.floor((Number(process.env.FABLE_LIMIT_MB) || 15) * 1024 * 1024);
// width / quality attempts, best first
const TIERS = [[1600, 85], [1440, 80], [1280, 75], [1120, 70], [960, 65], [800, 60]];

const dirs = JSON.parse(fs.readFileSync(path.join(here, 'directions.json'), 'utf8'));
const template = fs.readFileSync(path.join(here, 'template.html'), 'utf8');
fs.mkdirSync(cacheDir, { recursive: true });

const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
const pngPath = (id, n) => path.join(outDir, `${id}-p${n}.png`);

// --- find images
const found = [], missing = [];
for (const d of dirs) for (let n = 1; n <= 3; n++) {
  const p = pngPath(d.id, n);
  (fs.existsSync(p) ? found : missing).push({ id: d.id, n, p });
}
console.log(`images found ${found.length}/${dirs.length * 3}`);
if (missing.length) console.log('missing (shown as "not rendered yet"): ' + missing.map((m) => `${m.id}-p${m.n}`).join(' '));

// --- template fill (function replacer: no $-pattern surprises)
function fill(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return template.replace('/*__DATA__*/null', () => json);
}

// --- index.html
const idx = {
  directions: dirs.map((d) => ({
    ...d,
    imgs: [1, 2, 3].map((n) => {
      const p = pngPath(d.id, n);
      // always reference; page falls back to the tile if the file is absent. ?v= busts stale browser cache.
      const v = fs.existsSync(p) ? Math.floor(fs.statSync(p).mtimeMs) : 0;
      return `../out/${d.id}-p${n}.png` + (v ? `?v=${v}` : '');
    }),
  })),
};
const indexPath = path.join(here, 'index.html');
fs.writeFileSync(indexPath, fill(idx));

// --- JPEG conversion with python3 PIL
const PY = `
import sys, json
from PIL import Image
for j in json.load(sys.stdin):
    im = Image.open(j["src"]).convert("RGB")
    w = j["width"]
    if im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(j["dst"], "JPEG", quality=j["quality"], optimize=True, progressive=True)
`;
function convert(width, quality) {
  const jobs = [], map = {};
  for (const f of found) {
    const dst = path.join(cacheDir, `${f.id}-p${f.n}-w${width}-q${quality}.jpg`);
    map[`${f.id}-${f.n}`] = dst;
    if (!fs.existsSync(dst) || fs.statSync(dst).mtimeMs < fs.statSync(f.p).mtimeMs) jobs.push({ src: f.p, dst, width, quality });
  }
  if (jobs.length) {
    const r = spawnSync('python3', ['-I', '-c', PY], { input: JSON.stringify(jobs), encoding: 'utf8' });
    if (r.status !== 0) { console.error('PIL conversion failed:\n' + (r.stderr || r.error)); process.exit(1); }
  }
  console.log(`  tier ${width}px q${quality}: converted ${jobs.length}, cached ${found.length - jobs.length}`);
  return map;
}

let single = null, used = null, note = '';
for (let i = 0; i < TIERS.length; i++) {
  const [w, q] = TIERS[i];
  const map = convert(w, q);
  const data = {
    directions: dirs.map((d) => ({
      ...d,
      imgs: [1, 2, 3].map((n) => {
        const f = map[`${d.id}-${n}`];
        return f ? 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64') : null;
      }),
    })),
  };
  const html = fill(data);
  const size = Buffer.byteLength(html);
  single = html; used = [w, q];
  if (size <= LIMIT) { if (i > 0) note = `NOTE: over ${mb(LIMIT)} at 1600px q85, lowered to ${w}px q${q}.`; break; }
  if (i === TIERS.length - 1) note = `WARNING: still over ${mb(LIMIT)} at the lowest tier (${w}px q${q}).`;
}
const singlePath = path.join(here, 'fable-directions.html');
fs.writeFileSync(singlePath, single);

console.log(`wrote ${indexPath}  ${mb(fs.statSync(indexPath).size)}`);
console.log(`wrote ${singlePath}  ${mb(fs.statSync(singlePath).size)}  (JPEG ${used[0]}px q${used[1]}, limit ${mb(LIMIT)})`);
if (note) console.log(note);
