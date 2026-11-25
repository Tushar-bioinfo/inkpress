#!/usr/bin/env node
// Set 4 (Flagships) renderer: one headless Chrome, one page at a time.
//   node gemini-v1/v4-sets/set4-flagships/render.mjs [page numbers]
//   node gemini-v1/v4-sets/set4-flagships/render.mjs bg   (plot-background options on page 2 + sheets in shots/plotbg/)
// Renders each page at 1920x1080 on the locked oil-pastel plate, writes a 2x detail crop,
// runs the annotation check and exits non-zero on page errors or any check error.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });
// page -> 2x detail crop (x, y, w, h at 1920x1080). Pick pages by number: node render.mjs 2 4 (default: all).
const PAGES = [
  ['page-01-toggle-switch', { x: 160, y: 100, w: 960, h: 540, z: 2 }],   // circuit + left of the phase plane
  ['page-02-phase-portrait', { x: 120, y: 120, w: 960, h: 540, z: 2 }],  // phase plane + loop
  ['page-03-basis-warp', { x: 600, y: 140, w: 960, h: 540, z: 2 }],      // matrix + warped plane
  ['page-04-attention-geometry', { x: 120, y: 140, w: 960, h: 540, z: 2 }], // keys + softmax bar
];
const QUERY = '?bg=pastel&pi=0.6';
const BG_MODE = process.argv[2] === 'bg'; // node render.mjs bg : plot-background options on page 2 + comparison sheets
const pick = process.argv.slice(2).map(Number).filter(Boolean);
const RUN = BG_MODE ? [] : pick.length ? PAGES.filter((_, i) => pick.includes(i + 1)) : PAGES;
const PLOT_BGS = [['paper', 'NOW · FLAT PAPER'], ['sand', 'SAND STOCK'], ['lilac', 'LILAC CRAYON'], ['blush', 'BLUSH CRAYON'], ['grid', 'HAND GRID'], ['pastel', 'SOFT PASTEL']];

async function ready(page) {
  await page.eval(`(async function () {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

async function crop(browser, src, file, { x, y, w, h, z }) {
  const W = Math.round(w * z), H = Math.round(h * z);
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;overflow:hidden}
    div{width:${W}px;height:${H}px;background:url(data:image/png;base64,${fs.readFileSync(src).toString('base64')}) -${x * z}px -${y * z}px/${1920 * z}px ${1080 * z}px no-repeat}</style><div></div>`;
  const tmp = path.join(OUT, '.crop.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: W, height: H });
    try { await ready(page); fs.writeFileSync(file, await page.png({ skipRaf: true })); console.log('OK', path.relative(process.cwd(), file)); } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

async function sheet(browser, frames, file, tw, th) {
  const gap = 14, pad = 18, lh = 34, cols = 2;
  const w = pad * 2 + tw * cols + gap, h = pad * 2 + Math.ceil(frames.length / cols) * (th + lh + gap);
  const cards = frames.map((f) => `<div><div class="l">${f.label}</div><img src="data:image/png;base64,${fs.readFileSync(f.file).toString('base64')}"></div>`).join('');
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;background:#2B1A4F;color:#F4ECDD;font:700 20px/1 ui-monospace,monospace}
    .g{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${pad}px}.l{height:${lh}px;letter-spacing:.06em}
    img{width:${tw}px;height:${th}px;display:block}</style><div class="g">${cards}</div>`;
  const tmp = path.join(OUT, '.sheet.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: w, height: h });
    try { await ready(page); fs.writeFileSync(file, await page.png({ skipRaf: true })); console.log('OK', path.relative(process.cwd(), file)); } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

let failed = false;
await withBrowser(async (browser) => {
  for (const [PAGE, ZOOM] of RUN) {
    const u = pathToFileURL(path.join(DIR, `${PAGE}.html`));
    u.search = QUERY;
    const file = path.join(OUT, `${PAGE}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    let chk = null;
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      const model = await page.eval('JSON.stringify({ M: window.__M || null, traj: window.__traj || null })');
      console.log('OK', path.relative(process.cwd(), file));
      console.log('  model', model);
      if (page.errors.length) console.log('  PAGE ERRORS', page.errors.slice(0, 5));
      if (chk) {
        console.log(`  texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
        chk.errors.forEach((e) => console.log('   ERR ', e));
        chk.warnings.forEach((e) => console.log('   warn', e));
      } else console.log('  annotation check missing');
      if (page.errors.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0
        || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0) failed = true;
    } finally {
      await page.close();
    }
    await crop(browser, file, path.join(OUT, `${PAGE}-zoom.png`), ZOOM);
  }
  if (BG_MODE) {
    const dir = path.join(OUT, 'plotbg'); fs.mkdirSync(dir, { recursive: true });
    const full = [], zoom = [];
    for (const [bg, label] of PLOT_BGS) {
      const u = pathToFileURL(path.join(DIR, 'page-02-phase-portrait.html'));
      u.search = QUERY + '&plotbg=' + bg;
      const file = path.join(dir, `page-02-${bg}.png`);
      const page = await browser.page(u, { width: 1920, height: 1080 });
      try {
        await ready(page);
        fs.writeFileSync(file, await page.png({ skipRaf: true }));
        const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck())'));
        console.log('OK', path.relative(process.cwd(), file), `texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
        chk.errors.forEach((e) => console.log('   ERR ', e));
        if (page.errors.length || chk.errors.length || chk.warnings.length || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0) failed = true;
      } finally { await page.close(); }
      full.push({ file, label });
      const zf = path.join(dir, `page-02-${bg}-zoom.png`);
      await crop(browser, file, zf, { x: 140, y: 170, w: 560, h: 350, z: 1.68 });
      zoom.push({ file: zf, label });
    }
    await sheet(browser, full, path.join(dir, 'plotbg-sheet.png'), 940, 529);
    await sheet(browser, zoom, path.join(dir, 'plotbg-zoom-sheet.png'), 940, 588);
  }
});
if (failed) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
