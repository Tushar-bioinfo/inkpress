// W2-B Stage 1 round-2 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants-r2.html, 3 sheet PNGs.
// Run under the shared lock:
//   flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'variants-r2.html');
const W = 3304, H = 1990;
const SHEETS = { g1: 'w2b-r2-g1-ponder-qmark.png', g2: 'w2b-r2-g2-pulse-blunt.png', g3: 'w2b-r2-g3-sync-shear-warp.png' };

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w2b');
  const dom = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    return {
      filters: Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length
        + (html.match(/<filter\\b|filter="url|drop-shadow|blur\\(/g) || []).length,
      handWeights: Array.from(new Set(Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight))),
      tonePatterns: (html.match(/-(tone|dots)[1-4]\\)|-hatch\\)/g) || []).length,
      glowGroups: document.querySelectorAll('.vp [data-ink-glow], .vp [data-riso="glow"]').length,
    };
  })()`);
  const sum = { stages: info.stages, errors: info.errors, pageErrors: p.errors, dom };
  const keys = ['toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'regViolations', 'onLine', 'smallText'];
  sum.totals = Object.fromEntries(keys.map((k) => [k, info.results.reduce((s, r) => s + (r[k] || 0), 0)]));
  sum.glowLeakAny = info.results.some((r) => r.glowLeak);
  sum.minFont = Math.min(...info.results.map((r) => r.minFont || 999));
  fs.writeFileSync(path.join(here, 'gates-r2.json'), JSON.stringify({ sum, results: info.results }, null, 1));
  console.log(JSON.stringify(sum, null, 1));
  for (const [g, file] of Object.entries(SHEETS)) {
    await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const buf = await p.png();
    const out = path.join(here, file);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length);
  }
  await p.close();
});
