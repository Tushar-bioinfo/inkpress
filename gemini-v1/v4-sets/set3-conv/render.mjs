#!/usr/bin/env node
// V4 Set 3 renderer: one headless Chrome (tools/chrome.mjs lock), pages strictly one after another.
//   node gemini-v1/v4-sets/set3-conv/render.mjs
// Renders page 1 at 1920x1080 plus a 2x detail crop, runs window.__annCheck(), and exits non-zero on
// page errors, a missing/empty check, or any annotation error.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../../tools/chrome.mjs';

process.env.TMPDIR = process.env.TMPDIR || '/tmp';
process.env.INKPRESS_MAX_BROWSERS = process.env.INKPRESS_MAX_BROWSERS || '1';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  // [file stem, query, zoom crop x, y, w, h] (crop at 2x: window -> kernel -> note -> map)
  ['page-01-conv-window', 'bg=pastel&pi=0.6', 620, 200, 960, 540],
  ['page-02-conv-response', 'bg=pastel&pi=0.6', 900, 110, 960, 540],
];
// node render.mjs page-02   -> only pages whose stem contains the argument
const ONLY = process.argv[2];
if (ONLY) PAGES.splice(0, PAGES.length, ...PAGES.filter((p) => p[0].includes(ONLY)));

async function ready(page) {
  await page.eval(`(async function () {
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

async function crop(browser, src, file, x, y, w, h, z) {
  const W = Math.round(w * z), H = Math.round(h * z);
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;overflow:hidden}
    div{width:${W}px;height:${H}px;background:url(data:image/png;base64,${fs.readFileSync(src).toString('base64')}) -${x * z}px -${y * z}px/${1920 * z}px ${1080 * z}px no-repeat}</style><div></div>`;
  const tmp = path.join(OUT, '.crop.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: W, height: H });
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      console.log('OK', path.relative(process.cwd(), file));
    } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

let failed = false;
await withBrowser(async (browser) => {
  for (const [stem, q, cx, cy, cw, ch] of PAGES) {
    const u = pathToFileURL(path.join(DIR, `${stem}.html`));
    u.search = `?${q}`;
    const file = path.join(OUT, `${stem}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    let chk = null, errs = [], eq = null;
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      const model = await page.eval('JSON.stringify(window.__M || null)');
      eq = JSON.parse(await page.eval('JSON.stringify(window.__eqCheck ? window.__eqCheck() : null)'));
      errs = page.errors.slice();
      console.log('OK', path.relative(process.cwd(), file));
      console.log('  model', model);
    } finally { await page.close(); }
    if (errs.length) console.log('  PAGE ERRORS', errs.slice(0, 5));
    if (chk) {
      console.log(`  texts=${chk.texts} lines=${chk.lines} areas=${chk.areas} flatBodies=${chk.flatBodies} flatCards=${chk.flatCards} unpenciledHand=${chk.unpenciledHand} ungroundedPlots=${chk.ungroundedPlots} errors=${chk.errors.length} warnings=${chk.warnings.length} pageErrors=${errs.length}`);
      chk.errors.forEach((e) => console.log('   ERR ', e));
      chk.warnings.forEach((e) => console.log('   warn', e));
    } else console.log('  annCheck: missing');
    // pages with a KaTeX equation (HTML, not seen by ann-check) report their own box check
    if (eq) {
      console.log(`  equation box=${eq.box.join(',')} strokeHits=${eq.strokeHits.length} inFrame=${eq.inFrame}`);
      if (eq.strokeHits.length || !eq.inFrame) { console.log('   ERR  equation', eq.strokeHits.join(',')); failed = true; }
    }
    if (errs.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0
      || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0 || chk.ungroundedPlots !== 0) failed = true;
    await crop(browser, file, path.join(OUT, `${stem}-zoom.png`), cx, cy, cw, ch, 2);
  }
});
if (failed) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
