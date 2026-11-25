// Full-size close-up of chosen cards: node zoom.mjs micro-leader,micro-bluntarrow  (ONE Chrome; run under flock)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ids = (process.argv[2] || 'micro-leader').split(',');
const url = pathToFileURL(join(here, 'verify.html')).href + '?big=' + ids.join(',');
await withBrowser(async (browser) => {
  const page = await browser.page(url, { width: 1920, height: 1062 });
  await page.eval('document.fonts.ready.then(() => window.__ink.ready).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))');
  for (const id of ids) {
    for (const [k, pal] of [[0, 'rose'], [1, 'night']]) {
      await page.eval(`(async () => { const s = document.getElementById('sheet-${ids.indexOf(id) + 1}'); const f = s.querySelectorAll('.frame')[${k}]; window.scrollTo(0, f.getBoundingClientRect().top + window.scrollY); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
      const out = join(here, `zoom-${id}-${pal}.png`);
      writeFileSync(out, await page.png());
      console.log('wrote', out);
    }
  }
  console.log('errors:', JSON.stringify(page.errors));
  await page.close();
});
