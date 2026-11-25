import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
await withBrowser(async (browser) => {
  const p = await browser.page(path.join(here, 'baseline.html'), { width: 3008, height: 3700 });
  const info = await p.eval('window.__w3c');
  console.log(JSON.stringify({ info, errs: p.errors }, null, 1));
  fs.writeFileSync(path.join(here, 'baseline', 'baseline.png'), await p.png());
  await p.close();
});
