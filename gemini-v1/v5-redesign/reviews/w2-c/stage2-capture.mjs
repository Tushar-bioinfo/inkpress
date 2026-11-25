// W2-C Stage 2 verify: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of stage2-verify.html (LIVE engine files),
// one PNG + probe-gate JSON per group. Run under the shared lock:
//   flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node <this file>
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'stage2-verify.html');
const W = 2040, H = 1800;
const only = process.argv[2] ? process.argv[2].split(',') : null;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const groups = await p.eval('window.__w2cGroups');
  const all = [];
  for (const g of groups) {
    if (only && !only.includes(g)) continue;
    const res = await p.eval(`window.__w2cShow(${JSON.stringify(g)})`);
    const buf = await p.png();
    const out = path.join(here, `w2c-s2-${g}.png`);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length, 'filters', res.filters, 'tonePatterns', res.tonePatterns, 'handWeights', JSON.stringify(res.handWeights), 'errors', JSON.stringify(res.errors));
    all.push(res);
  }
  console.log('pageErrors', JSON.stringify(p.errors || []));
  fs.writeFileSync(path.join(here, 'stage2-gates.json'), JSON.stringify({ pageErrors: p.errors || [], groups: all }, null, 1));
  await p.close();
});
