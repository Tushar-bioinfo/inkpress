#!/usr/bin/env node
// Set 6 (stress tests) renderer: one headless Chrome, pages one after another.
//   TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 node gemini-v1/v4-sets/set6-stress-tests/render.mjs [page-02 page-03 ...]
// With no arguments every page renders; with arguments only pages whose name contains one of them.
// Each page renders on the oil-pastel plate, plus 2x detail crops (smallest cells, markers, hand notes), and
// prints the annotation check. Exits non-zero on page errors, a missing/empty check, any annotation error or
// warning, or any flat body / flat card / unpenciled hand note / ungrounded plot, or an equation hit.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const ALL = [
  { name: 'page-01-least-squares', query: '?bg=pastel&pi=0.6', model: '__OLS', zooms: [{ x: 560, y: 170, w: 960, h: 540 }] },
  { name: 'page-02-spatial-niche', query: '?bg=pastel&pi=0.6', model: '__NICHE', zooms: [
    { x: 250, y: 330, w: 480, h: 300 },          // focal crypt: epithelium wedges, nuclei, lumen, counted T cells + markers
    { x: 770, y: 270, w: 400, h: 225 },          // gutter hand note + arrow
  ] },
  { name: 'page-03-grad-descent', query: '?bg=pastel&pi=0.6', model: '__GD', zooms: [
    { x: 150, y: 250, w: 480, h: 270 },          // start point, first steps of both runs, level lines
    { x: 1300, y: 150, w: 480, h: 270 },         // hand note + arrow onto the large run's loss pips
  ] },
];
const want = process.argv.slice(2);
const PAGES = want.length ? ALL.filter((p) => want.some((w) => p.name.includes(w))) : ALL;

async function ready(page) {
  await page.eval(`(async function () {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

async function crop(browser, src, file, { x, y, w, h }, z) {
  const W = Math.round(w * z), H = Math.round(h * z);
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;overflow:hidden}
    div{width:${W}px;height:${H}px;background:url(data:image/png;base64,${fs.readFileSync(src).toString('base64')}) -${x * z}px -${y * z}px/${1920 * z}px ${1080 * z}px no-repeat}</style><div></div>`;
  const tmp = path.join(OUT, '.crop.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: W, height: H });
    try { await ready(page); fs.writeFileSync(file, await page.png({ skipRaf: true, timeoutMs: 120000 })); console.log('OK', path.relative(process.cwd(), file)); } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

let failed = false;
await withBrowser(async (browser) => {
  for (const p of PAGES) {
    const u = pathToFileURL(path.join(DIR, `${p.name}.html`));
    u.search = p.query;
    const file = path.join(OUT, `${p.name}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    let chk = null, errs = [], eq = null;
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true, timeoutMs: 120000 }));
      chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      eq = JSON.parse(await page.eval('JSON.stringify(window.__eqCheck ? window.__eqCheck() : null)'));
      const model = await page.eval(`JSON.stringify(window.${p.model} || null)`);
      errs = page.errors.slice();
      console.log('OK', path.relative(process.cwd(), file));
      if (errs.length) console.log('  PAGE ERRORS', errs.slice(0, 5));
      if (chk) {
        console.log(`  texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${errs.length}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, ungroundedPlots ${chk.ungroundedPlots}`);
        chk.errors.forEach((e) => console.log('   ERR ', e));
        chk.warnings.forEach((e) => console.log('   warn', e));
      } else console.log('  annotation check missing');
      if (eq) console.log('  equation', JSON.stringify(eq));
      console.log('  model', model);
    } finally {
      await page.close();
    }
    if (errs.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0
      || chk.flatBodies > 0 || chk.flatCards > 0 || chk.unpenciledHand > 0 || chk.ungroundedPlots > 0
      || (eq && (eq.strokeHits.length > 0 || !eq.inFrame))) failed = true;
    for (let i = 0; i < p.zooms.length; i++) {
      await crop(browser, file, path.join(OUT, `${p.name}-zoom${i ? i + 1 : ''}.png`), p.zooms[i], 2);
    }
  }
});
if (failed) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
