// Set 8 render: one headless Chrome (tools/chrome.mjs withBrowser), ann-check must be all zeros, then an ffmpeg contact sheet.
//   TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_LOCK_TIMEOUT_MS=300000 node gemini-v1/v4-sets/set8-calc-table/render.mjs
//   node gemini-v1/v4-sets/set8-calc-table/render.mjs --sheet-only   (rebuild the sheet from the saved PNG, no Chrome)
import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(DIR, 'shots');
const PAGE = 'page-01-table-calc';
const PNG = path.join(SHOTS, `${PAGE}.png`);
const SHEET = path.join(SHOTS, 'page-01-sheet.png');
fs.mkdirSync(SHOTS, { recursive: true });

// detail crops at 1x (each shown at 2x). Bottom row is 2*CELLS.h tall:
//   left  = KCAL bars + PRICE sparklines for apple, lemon, cherry (dip, climb, plunge)
//   right = full stacked fraction "177 over 4 = 44.25" (framed from the measured KaTeX boxes) over the hand note
const CROP_CELLS = { x: 554, y: 300, w: 480, h: 378 };
const CROP_HAND = { x: 108, y: 866, w: 480, h: 130 };
const ROW_H = CROP_CELLS.h * 2;
function cropKatex(kx) {
  const h = (ROW_H - CROP_HAND.h * 2) / 2, B = kx && kx.kxB, F = kx && kx.frac;
  if (!B || !F) return { x: 1096, y: 368, w: 480, h };
  const x = Math.round(F.x0 - 24 + 480 >= B.x1 + 16 ? F.x0 - 24 : B.x1 + 24 - 480), y = Math.round((B.y0 + B.y1) / 2 - h / 2);
  if (x > F.x0 - 8 || x + 480 < B.x1 + 8 || y > B.y0 - 8 || y + h < B.y1 + 8) console.log(`  ! fraction crop tight: crop x ${x}..${x + 480}, y ${y}..${y + h}; frac x0 ${F.x0}, eq ${JSON.stringify(B)}`);
  return { x, y, w: 480, h };
}

async function capture() {
  const url = pathToFileURL(path.join(DIR, `${PAGE}.html`)).href + '?bg=pastel&pi=0.6';
  return withBrowser(async (browser) => {
    const page = await browser.page(url, { width: 1920, height: 1080 });
    const res = await page.eval('window.__annCheck()');
    const kx = await page.eval('window.__kx || null');
    fs.writeFileSync(PNG, await page.png());
    const out = { ...res, pageErrors: page.errors.length, pageErrorList: page.errors, kx };
    await page.close();
    return out;
  });
}

function sheet(kx) {
  const CROP_KATEX = cropKatex(kx);
  const c = (r) => `crop=${r.w}:${r.h}:${r.x}:${r.y},scale=${r.w * 2}:${r.h * 2}:flags=lanczos`;
  const right = `[0:v]${c(CROP_KATEX)},pad=960:${CROP_KATEX.h * 2}:0:0:color=0xF4ECDD[k];[0:v]${c(CROP_HAND)},pad=960:${CROP_HAND.h * 2}:0:0:color=0xF4ECDD[h];[k][h]vstack=inputs=2,pad=960:${ROW_H}:0:0:color=0xF4ECDD[r]`;
  const fc = `[0:v]${c(CROP_CELLS)}[l];${right};[l][r]hstack=inputs=2[b];[0:v][b]vstack=inputs=2[o]`;
  cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', PNG, '-filter_complex', fc, '-map', '[o]', '-frames:v', '1', SHEET], { stdio: 'inherit' });
}

let kx = null;
if (!process.argv.includes('--sheet-only')) {
  const r = await capture();
  kx = r.kx;
  fs.writeFileSync(path.join(SHOTS, 'ann-check.json'), JSON.stringify(r, null, 2));
  const line = `ann-check ${PAGE}: errors ${r.errors.length}, warnings ${r.warnings.length}, pageErrors ${r.pageErrors}, flatBodies ${r.flatBodies}, flatCards ${r.flatCards}, unpenciledHand ${r.unpenciledHand}, ungroundedPlots ${r.ungroundedPlots}`;
  console.log(line);
  [...r.errors, ...r.warnings, ...r.pageErrorList].forEach((e) => console.log('  - ' + e));
  const zero = !r.errors.length && !r.warnings.length && !r.pageErrors && !r.flatBodies && !r.flatCards && !r.unpenciledHand && !r.ungroundedPlots;
  if (!zero) process.exitCode = 1;
} else kx = JSON.parse(fs.readFileSync(path.join(SHOTS, 'ann-check.json'), 'utf8')).kx;
sheet(kx);
console.log(`shot  ${path.relative(process.cwd(), PNG)}\nsheet ${path.relative(process.cwd(), SHEET)}`);
