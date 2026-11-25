// W2-B Stage 2 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of stage2-verify.html (live engine/fx.js),
// DOM gates + per-stage probe gates -> stage2-gates.json, one PNG per section (s1..s6).
// Run under the shared lock:
//   flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node stage2-capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'stage2-verify.html');
const W = 3728, H = 3000;
const SHEETS = {
  s1: 'w2b-s2-1-ponder-qmark.png',
  s2: 'w2b-s2-2-pulse-blunt.png',
  s3: 'w2b-s2-3-sync-shear-warp.png',
  s4: 'w2b-s2-4-cascade-sweep-crop.png',
  s5: 'w2b-s2-5-travel-dock-lens.png',
  s6: 'w2b-s2-6-motion-curves.png',
};

import { pathToFileURL } from 'node:url';

const DOMQ = `(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    return {
      filters: Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length
        + (html.match(/<filter\\b|filter="url|drop-shadow|blur\\(/g) || []).length,
      handWeights: Array.from(new Set(Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight))),
      tonePatterns: (html.match(/-(tone|dots)[1-4]\\)|-hatch\\)/g) || []).length,
      glowGroups: document.querySelectorAll('.vp [data-ink-glow], .vp [data-riso="glow"]').length,
      katex: document.querySelectorAll('.vp .katex').length,
    };
  })()`;
const keys = ['toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'regViolations', 'onLine', 'smallText'];
const all = { results: [], sections: {} };

await withBrowser(async (browser) => {
  for (const [g, file] of Object.entries(SHEETS)) {
    const url = pathToFileURL(page).toString() + '?only=' + g;
    const p = await browser.page(url, { width: W, height: H });
    const info = await p.eval('window.__w2b');
    const dom = await p.eval(DOMQ);
    const height = await p.eval(`Math.ceil(document.getElementById('${g}').getBoundingClientRect().height) + 34`);
    all.results.push(...info.results);
    all.sections[g] = { stages: info.stages, mountMs: info.mountMs, errors: info.errors, pageErrors: p.errors, dom, height, delegate: info.delegate, qMarkExport: info.qMarkExport, springEnds: info.springEnds };
    await p.eval('(async () => { window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()');
    const buf = await p.png();
    const out = path.join(here, file);
    fs.writeFileSync(out, buf);
    console.log('wrote', out, buf.length, 'stages', info.stages, 'mountMs', info.mountMs);
    await p.close();
  }
});
const S = Object.values(all.sections);
const sum = {
  stages: all.results.length,
  errors: S.flatMap((x) => x.errors), pageErrors: S.flatMap((x) => x.pageErrors),
  filters: S.reduce((a, x) => a + x.dom.filters, 0),
  handWeights: Array.from(new Set(S.flatMap((x) => x.dom.handWeights))),
  tonePatterns: S.reduce((a, x) => a + x.dom.tonePatterns, 0),
  katex: S.reduce((a, x) => a + x.dom.katex, 0),
  delegate: all.sections.s1 && all.sections.s1.delegate, qMarkExport: S[0].qMarkExport, springEnds: S[0].springEnds,
  totals: Object.fromEntries(keys.map((k) => [k, all.results.reduce((s, r) => s + (r[k] || 0), 0)])),
  textOverlapAny: all.results.filter((r) => r.textOverlap && (Array.isArray(r.textOverlap) ? r.textOverlap.length : r.textOverlap)).map((r) => r.id),
  glowLeakAny: all.results.filter((r) => r.glowLeak).map((r) => r.id),
  minFont: Math.min(...all.results.map((r) => (r.minFont == null ? 999 : r.minFont))),
  heights: Object.fromEntries(Object.entries(all.sections).map(([k, v]) => [k, v.height])),
  offenders: all.results.filter((r) => keys.some((k) => r[k]) || r.glowLeak || (r.textOverlap && (Array.isArray(r.textOverlap) ? r.textOverlap.length : r.textOverlap))).map((r) => ({ id: r.id, ...Object.fromEntries(keys.filter((k) => r[k]).map((k) => [k, r[k]])), detail: r.detail })),
};
fs.writeFileSync(path.join(here, 'stage2-gates.json'), JSON.stringify({ sum, sections: all.sections, results: all.results }, null, 1));
console.log(JSON.stringify(sum, null, 1));
