#!/usr/bin/env node
// Set 2 / Pathology renderer: one headless Chrome (tools/chrome.mjs lock), pages strictly one after another.
//   node gemini-v1/v4-sets/set2-pathology/render.mjs [page-02 page-03]   (no argument = all pages)
// Writes shots/page-01-slide-to-stains.png (1920x1080) and a 2x detail crop, prints the annotation check,
// exits non-zero on page errors, an empty or failing check.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../../tools/chrome.mjs';

process.env.TMPDIR = process.env.TMPDIR || '/tmp';
process.env.INKPRESS_MAX_BROWSERS = process.env.INKPRESS_MAX_BROWSERS || '1';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });

// zoom = the 2x detail crop [x, y, w, h], centred on each page's smallest bodies
const ALL = [
  { name: 'page-01-slide-to-stains', q: '?bg=pastel&pi=0.6', zoom: [100, 160, 960, 540], zoom2: [700, 160, 960, 540] },
  { name: 'page-02-beer-lambert-od', q: '?bg=pastel&pi=0.6', zoom: [900, 150, 960, 540] },
  { name: 'page-03-tissue-probes', q: '?bg=pastel&pi=0.6', zoom: [140, 200, 960, 540] },
];
// node render.mjs [page-02 page-03 ...]  (prefix match; no argument = every page)
const want = process.argv.slice(2);
const PAGES = want.length ? ALL.filter((p) => want.some((w) => p.name.startsWith(w))) : ALL;
if (!PAGES.length) { console.log('no page matches', want.join(' ')); process.exit(2); }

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
    try { await ready(page); fs.writeFileSync(file, await page.png({ skipRaf: true })); console.log('OK', path.relative(process.cwd(), file)); } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

let failed = false;
await withBrowser(async (browser) => {
  for (const pg of PAGES) {
    const u = pathToFileURL(path.join(DIR, `${pg.name}.html`));
    u.search = pg.q;
    const file = path.join(OUT, `${pg.name}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    let chk = null, model = null, errs = [];
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      model = await page.eval('JSON.stringify(window.__M || null)');
      errs = page.errors.slice();
    } finally { await page.close(); }
    console.log('OK', path.relative(process.cwd(), file));
    if (errs.length) console.log('PAGE ERRORS', errs.slice(0, 5));
    if (chk) {
      console.log(`  texts ${chk.texts}  lines ${chk.lines}  areas ${chk.areas}  flatBodies ${chk.flatBodies}  flatCards ${chk.flatCards}  unpenciledHand ${chk.unpenciledHand}  errors ${chk.errors.length}  warnings ${chk.warnings.length}  pageErrors ${errs.length}`);
      chk.errors.forEach((e) => console.log('   ERR ', e));
      chk.warnings.forEach((e) => console.log('   warn', e));
    } else console.log('  annotation check missing');
    console.log('  model', model);
    // every gate must be zero: page errors, check errors and warnings, flat bodies, flat cards, unpenciled hand notes
    if (errs.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0
      || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0) failed = true;
    const [x, y, w, h] = pg.zoom;
    await crop(browser, file, path.join(OUT, `${pg.name}-zoom.png`), x, y, w, h, 2);
    if (pg.zoom2) await crop(browser, file, path.join(OUT, `${pg.name}-zoom2.png`), ...pg.zoom2, 2);
  }
});
if (failed) { console.log('FAIL'); process.exit(1); }
