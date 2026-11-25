// W1-C Stage 1 capture: ONE Chrome, ONE page load of variants.html, one PNG per section + gates.json.
import { withBrowser } from '../../../../tools/chrome.mjs';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, 'variants.html')).href;
const SECTIONS = { table: 1400, receptor: 1400, wheel: 1400, synapse: 1400 };

await withBrowser(async (browser) => {
  const page = await browser.page(url, { width: 3100, height: 1900 });
  await page.eval('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))');
  const gates = await page.eval('window.__w1c.gates()');
  writeFileSync(join(here, 'gates.json'), JSON.stringify({ errors: page.errors, gates }, null, 2));
  for (const id of Object.keys(SECTIONS)) {
    await page.eval(`(async () => { document.body.dataset.show = ${JSON.stringify(id)}; window.scrollTo(0, 0);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))); return true; })()`);
    writeFileSync(join(here, `w1c-${id}.png`), await page.png());
    console.log('wrote', `w1c-${id}.png`);
  }
  console.log('page errors:', page.errors.length ? page.errors : 'none');
});
