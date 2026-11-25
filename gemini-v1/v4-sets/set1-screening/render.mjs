#!/usr/bin/env node
// Set 1 (Screening) renderer: one headless Chrome, one page at a time.
//   TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 node gemini-v1/v4-sets/set1-screening/render.mjs [page-name ...]   (default: page 1)
// Renders page-01-roc-threshold.html?bg=pastel&pi=0.6 at 1920x1080 plus a 2x detail crop, then runs the
// annotation check (window.__annCheck) and exits non-zero on page errors or any annotation error.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });
// page name -> 2x detail crop (the busiest region of that page)
const PAGES = {
  'page-01-roc-threshold': { x: 840, y: 100, w: 960, h: 540, z: 2 },  // gutter arrows, readouts, ROC square
  'page-02-ppv-prevalence': { x: 840, y: 70, w: 960, h: 540, z: 2 },  // sick column, test arrows, positives strip
  'page-03-ppv-breakeven': [
    ['zoom', { x: 1060, y: 360, w: 760, h: 540, z: 2 }],          // hero + pencil hand note
    ['zoom-markers', { x: 120, y: 330, w: 760, h: 430, z: 2 }],  // the three crayon markers + readouts
  ],
};
const want = process.argv.slice(2).length ? process.argv.slice(2) : ['page-01-roc-threshold'];

async function ready(page) {
  await page.eval(`(async function () {
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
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

let fail = false;
await withBrowser(async (browser) => {
  for (const NAME of want) {
    const ZOOM = PAGES[NAME];
    if (!ZOOM) { console.log('unknown page', NAME); fail = true; continue; }
    const u = pathToFileURL(path.join(DIR, `${NAME}.html`));
    u.search = '?bg=pastel&pi=0.6';
    const file = path.join(OUT, `${NAME}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    let chk = null;
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      const model = await page.eval('JSON.stringify(window.__M || null)');
      console.log('OK', path.relative(process.cwd(), file));
      console.log('  model', model);
      if (page.errors.length) console.log('  PAGE ERRORS', page.errors.slice(0, 5));
      if (chk) {
        console.log(`  texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
        chk.errors.forEach((e) => console.log('   ERR ', e));
        chk.warnings.forEach((e) => console.log('   warn', e));
      } else console.log('  annotation check missing');
      if (page.errors.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0 || chk.flatBodies || chk.flatCards || chk.unpenciledHand) fail = true;
    } finally {
      await page.close();
    }
    for (const [suf, box] of Array.isArray(ZOOM) ? ZOOM : [['zoom', ZOOM]]) await crop(browser, file, path.join(OUT, `${NAME}-${suf}.png`), box);
  }
});
if (fail) { console.log('FAIL'); process.exit(1); }
