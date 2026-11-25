// W1-A Stage 1 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants.html, 3 section PNGs.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'variants.html');
const W = 3008, H = 1300;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w1a');
  // DOM checks that can be read straight off the rendered page
  const checks = await p.eval(`(() => {
    const proto = Array.from(document.querySelectorAll('[data-proto="w1a"]'));
    const html = proto.map((g) => g.innerHTML).join('');
    const handW = Array.from(document.querySelectorAll('text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
    return {
      protoGroups: proto.length,
      protoFilters: (html.match(/filter[:=]/g) || []).length + Array.from(document.querySelectorAll('.vp text, .vp .ink-math-item, .vp [data-riso-item]')).filter((n) => n.style && n.style.filter).length,
      protoTonePatterns: (html.match(/-(tone|dots)[1-4]\\)|-hatch\\)/g) || []).length,
      handTextWeights: Array.from(new Set(handW)),
      pencilizedHandImages: document.querySelectorAll('.ink-layer-fg image').length,
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  console.log(JSON.stringify({ info, checks, pageErrors: p.errors }, null, 1));
  for (const g of ['g1', 'g2']) {
    await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const buf = await p.png();
    const out = path.join(here, `w1a-r3-${g}.png`);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length);
  }
  await p.close();
});
