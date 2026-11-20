#!/usr/bin/env node
// Look-regression guard. Renders the five reference scenes on the four locked look/palette pairs at two
// times, reduces every frame to a 96x54 grid of mean colours, and compares with test/golden.json.
// A grid (not a byte hash) because the dark-palette glow antialiases a little differently run to run.
//   node tools/golden.mjs record            write test/golden.json (only when a look change is intended)
//   node tools/golden.mjs check             exit 1 and list every frame that changed
//   node tools/golden.mjs check cosine      only these scenes
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GOLD = path.join(ROOT, 'test', 'golden.json');
const SCENES = { cosine: [4.5, 11], excite: [5, 10], density: [5, 12], infonce: [6, 12], softmax: [8, 16] };
const PAIRS = [['plate', 'rose'], ['plate', 'night'], ['poster', 'rose'], ['poster', 'night']];
const GW = 96, GH = 54;          // grid cells (20 px squares on a 1920x1080 frame)
const TOL = 6, MAX_BAD = 12;     // a cell differs when any channel mean moves more than TOL; allow MAX_BAD cells

// Minimal PNG reader: 8-bit RGB or RGBA, no interlace (what Chrome writes).
function decodePng(buf) {
  let p = 8, w = 0, h = 0, ch = 3; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; if (d[8] !== 8 || (d[9] !== 2 && d[9] !== 6) || d[12]) throw new Error('unsupported PNG'); }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? px[dst + i - ch] : 0, b = y ? px[dst - stride + i] : 0, c = y && i >= ch ? px[dst - stride + i - ch] : 0;
      let v = raw[src + i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + i] = v & 255;
    }
  }
  return { w, h, ch, px };
}
function grid(buf) {
  const { w, h, ch, px } = decodePng(buf), out = Buffer.alloc(GW * GH * 3), cw = w / GW, chh = h / GH;
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = Math.floor(gy * chh); y < Math.floor((gy + 1) * chh); y++) for (let x = Math.floor(gx * cw); x < Math.floor((gx + 1) * cw); x++) {
      const i = (y * w + x) * ch; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
    }
    const o = (gy * GW + gx) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return out;
}
function badCells(a, b) {
  let bad = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) > TOL || Math.abs(a[i + 1] - b[i + 1]) > TOL || Math.abs(a[i + 2] - b[i + 2]) > TOL) bad++;
  return bad;
}

const [mode = 'check', ...only] = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-golden-'));
const out = {};
for (const [scene, times] of Object.entries(SCENES)) {
  if (only.length && !only.includes(scene)) continue;
  for (const [look, pal] of PAIRS) for (const t of times) {
    const key = `${scene}/${look}/${pal}/t${t}`;
    const png = path.join(tmp, key.replace(/\//g, '_') + '.png');
    execFileSync(path.join(ROOT, 'tools', 'shot.sh'), [scene, look, pal, png, '--t', String(t)], { stdio: ['ignore', 'ignore', 'inherit'] });
    out[key] = grid(fs.readFileSync(png));
  }
}
fs.rmSync(tmp, { recursive: true, force: true });

if (mode === 'record') {
  fs.mkdirSync(path.dirname(GOLD), { recursive: true });
  const prev = fs.existsSync(GOLD) && !only.length ? {} : fs.existsSync(GOLD) ? JSON.parse(fs.readFileSync(GOLD, 'utf8')) : {};
  for (const [k, v] of Object.entries(out)) prev[k] = v.toString('base64');
  fs.writeFileSync(GOLD, JSON.stringify(prev, null, 0) + '\n');
  console.log(`recorded ${Object.keys(out).length} frames -> test/golden.json`);
} else {
  const gold = JSON.parse(fs.readFileSync(GOLD, 'utf8'));
  const bad = [];
  for (const [k, v] of Object.entries(out)) {
    const n = gold[k] ? badCells(v, Buffer.from(gold[k], 'base64')) : -1;
    if (n < 0 || n > MAX_BAD) bad.push(`${k} (${n < 0 ? 'no baseline' : n + ' of ' + GW * GH + ' cells differ'})`);
  }
  const total = Object.keys(out).length;
  if (bad.length) { console.log(`LOOK CHANGED in ${bad.length}/${total} frames:\n  ` + bad.join('\n  ')); process.exit(1); }
  console.log(`golden ok: ${total}/${total} frames match`);
}
