// W2-A Stage 2 verify: ONE Chrome, ONE load of stage2-verify.html (real atlas cue items on the new engine/cue.js).
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node stage2-capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'stage2-verify.html');
const W = 2024, H = 3680;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w2aS2');
  const checks = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
    const shantell = Array.from(document.querySelectorAll('.vp text, .vp tspan')).filter((t) => /Shantell/i.test(getComputedStyle(t).fontFamily)).map((t) => getComputedStyle(t).fontWeight);
    return {
      stages: vps.length,
      filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
      tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
      shantellWeights: Array.from(new Set(shantell)),
      textFamilies: Array.from(new Set(Array.from(document.querySelectorAll('.vp text')).map((t) => getComputedStyle(t).fontFamily.split(',')[0] + ' ' + getComputedStyle(t).fontWeight))),
    };
  })()`);
  const tag = process.env.W2A_TAG || '';
  fs.writeFileSync(path.join(here, `stage2-gates${tag}.json`), JSON.stringify({ info, checks, pageErrors: p.errors }, null, 1));
  console.log(JSON.stringify({ checks, pageErrors: p.errors, errors: info.errors }, null, 1));
  for (const g of ['s1', 's2']) {
    await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const buf = await p.png();
    const out = path.join(here, `w2a-s2-${g}${tag}.png`);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length);
  }
  await p.close();
});
