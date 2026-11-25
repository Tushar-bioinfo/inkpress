// W1-A Stage 2 verify: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of stage2-verify.html (live engine files),
// one PNG + probe-gate JSON per group. Run under the shared lock:
//   flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node <this file>
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'stage2-verify.html');
const W = 2400, H = 1880;
const only = process.argv[2] ? process.argv[2].split(',') : null;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const groups = await p.eval('window.__w1aGroups');
  console.log('groups', JSON.stringify(groups), 'pageErrors', JSON.stringify(p.errors || []));
  const all = [];
  for (const [g] of groups) {
    if (only && !only.includes(g)) continue;
    const res = await p.eval(`window.__w1aShow(${JSON.stringify(g)})`);
    const buf = await p.png();
    const out = path.join(here, `w1a-s2-${g}.png`);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length, 'filters', res.filters, 'glowGroups', res.glowGroups, 'handWeights', JSON.stringify(res.handWeights), 'errors', JSON.stringify(res.errors));
    all.push(res);
  }
  fs.writeFileSync(path.join(here, 'stage2-gates.json'), JSON.stringify(all, null, 1));
  await p.close();
  // Same Chrome: the pre-change engine copies in ./baseline (riso.js, ink.js, looks.js, 01-foundations.js), gates only,
  // to tell flags this change introduced from flags that were already there.
  const pb = await browser.page(pathToFileURL(page).toString() + '?base=1', { width: W, height: H });
  const base = [];
  for (const g of ['f1', 'f2', 'f3', 's2']) {
    if (only && !only.includes(g)) continue;
    base.push(await pb.eval(`window.__w1aShow(${JSON.stringify(g)})`));
  }
  fs.writeFileSync(path.join(here, 'stage2-gates-baseline.json'), JSON.stringify(base, null, 1));
  console.log('baseline groups', base.length, 'pageErrors', JSON.stringify(pb.errors || []));
  await pb.close();
});
