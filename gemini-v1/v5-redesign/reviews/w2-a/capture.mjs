// W2-A Stage 1 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants.html, 2 sheet PNGs.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'variants.html');
const W = 3008, H = 2530;   // g3 (picked) uses the left 2 columns

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w2a');
  const checks = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    const shantell = Array.from(document.querySelectorAll('.vp text, .vp tspan')).filter((t) => /Shantell/i.test(getComputedStyle(t).fontFamily)).map((t) => getComputedStyle(t).fontWeight);
    const handW = Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
    const families = Array.from(new Set(Array.from(document.querySelectorAll('.vp text')).map((t) => getComputedStyle(t).fontFamily.split(',')[0] + ' ' + getComputedStyle(t).fontWeight)));
    const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
    return {
      stages: vps.length,
      filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
      tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
      handWeights: Array.from(new Set(handW)),
      shantellWeights: Array.from(new Set(shantell)),
      textFamilies: families,
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  console.log(JSON.stringify({ info, checks, pageErrors: p.errors }, null, 1));
  const names = { g1: 'w2a-g1-glow-spotlight.png', g2: 'w2a-g2-annotate-travel.png', g3: 'w2a-picked.png' };
  for (const g of ['g1', 'g2', 'g3']) {
    const h = await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.getElementById('${g}').getBoundingClientRect().height; })()`);
    const buf = await p.png();
    const out = path.join(here, names[g]);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length, 'sectionH', Math.round(h));
  }
  await p.close();
});
