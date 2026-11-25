// W1-C Stage 2 verify: ONE Chrome, ONE load of verify.html (live engine only) -> PNG + verify-gates.json.
import { withBrowser } from '../../../../tools/chrome.mjs';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, 'verify.html')).href;


await withBrowser(async (browser) => {
  const page = await browser.page(url, { width: 3000, height: 2520 });
  await page.eval('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))');
  const gates = await page.eval('window.__w1c.gates()');
  writeFileSync(join(here, 'verify-gates.json'), JSON.stringify({ errors: page.errors, gates }, null, 2));
  writeFileSync(join(here, 'w1c-stage2-verify.png'), await page.png());
  console.log('wrote w1c-stage2-verify.png; page errors:', page.errors.length ? page.errors : 'none');
});
