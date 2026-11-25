// W1-B Stage 2 verification: ONE headless Chrome, ONE load of verify.html, four sheet PNGs + verify.json.
//   flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 \
//     node gemini-v1/v5-redesign/reviews/w1-b/verify.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, 'verify.html')).href;
const SHEET_H = 1180;

await withBrowser(async (browser) => {
  const page = await browser.page(url, { width: 1920, height: SHEET_H });
  await page.eval('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))');
  for (let i = 1; i <= 4; i++) {
    await page.eval(`(async () => { window.scrollTo(0, document.getElementById('sheet-${i}').offsetTop); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const png = await page.png();
    const out = join(here, `stage2-sheet-${i}.png`);
    writeFileSync(out, png);
    console.log('wrote', out);
  }
  writeFileSync(join(here, 'verify.json'), await page.eval('JSON.stringify(window.__w1bVerify())'));
  console.log('errors:', JSON.stringify(page.errors));
  await page.close();
});
