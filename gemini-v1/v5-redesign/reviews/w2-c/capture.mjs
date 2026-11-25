// W2-C Stage 1 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants.html, 3 section PNGs.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'variants.html');
const W = 3008, H = 1280;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w2c');
  // DOM checks that can be read straight off the rendered page
  const checks = await p.eval(`(() => {
    const html = Array.from(document.querySelectorAll('.vp')).map((g) => g.innerHTML).join('');
    const handW = Array.from(document.querySelectorAll('text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
    return {
      stages: document.querySelectorAll('.vp svg').length,
      protoFilters: (html.match(/filter[:=]/g) || []).length + Array.from(document.querySelectorAll('.vp text, .vp .ink-math-item, .vp [data-riso-item]')).filter((n) => n.style && n.style.filter).length,
      protoTonePatterns: (html.match(/-(tone|dots)[1-4]\\)|-hatch\\)/g) || []).length,
      handTextWeights: Array.from(new Set(handW)),
      pencilizedHandImages: document.querySelectorAll('.ink-layer-fg image').length,
      fontWeights: Array.from(new Set(Array.from(document.querySelectorAll('.vp text')).map((t) => { const s = getComputedStyle(t); return s.fontFamily.split(',')[0] + '|' + s.fontWeight; }))),
      rawFilterAttrs: document.querySelectorAll('.vp [filter]').length,
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  console.log(JSON.stringify({ info, checks, pageErrors: p.errors }, null, 1));
  const names = { g1: 'w2c-g1-detail-tokens', g2: 'w2c-g2-detail-attention', g3: 'w2c-g3-lesson-q-calc-cuts' };
  for (const g of ['g1', 'g2', 'g3']) {
    await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const buf = await p.png();
    const out = path.join(here, `${names[g]}.png`);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length);
  }
  await p.close();
});
