// W1-B Stage 1 capture: ONE headless Chrome, ONE page load of variants.html, three group PNGs + a check JSON.
// Run (from repo root):
//   flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 \
//     node gemini-v1/v5-redesign/reviews/w1-b/capture.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, 'variants.html')).href;
const GROUP_H = 1660;
const groups = ['cell', 'ann', 'dim'];

await withBrowser(async (browser) => {
  const page = await browser.page(url, { width: 1920, height: GROUP_H });
  await page.eval('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))');
  for (const g of groups) {
    await page.eval(`(async () => { const el = document.getElementById('g-${g}'); window.scrollTo(0, el.offsetTop); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const png = await page.png();
    const out = join(here, `w1b-${g}.png`);
    writeFileSync(out, png);
    console.log('wrote', out, png.length);
  }
  const check = await page.eval('JSON.stringify(window.__w1bCheck())');
  writeFileSync(join(here, 'check.json'), check);
  console.log('errors:', JSON.stringify(page.errors));
  await page.close();
});
