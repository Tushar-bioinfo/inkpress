// W4-B Stage 1 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants.html, 3 sheet PNGs + gates.json.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'variants.html');
const W = 3008, H = 1900;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w4b');
  const checks = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    const handW = Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
    const shantell = Array.from(document.querySelectorAll('.vp text, .vp tspan')).filter((t) => /Shantell/i.test(getComputedStyle(t).fontFamily)).map((t) => getComputedStyle(t).fontWeight);
    const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
    return {
      stages: vps.length,
      filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
      tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
      rawHexInProto: null,
      handWeights: Array.from(new Set(handW)),
      shantellWeights: Array.from(new Set(shantell)),
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  const src = fs.readFileSync(path.join(here, 'proto.js'), 'utf8');
  checks.rawHexInProto = (src.match(/#[0-9a-fA-F]{6}\b|rgba?\(|hsla?\(/g) || []).length;
  checks.mathRandomInProto = (src.match(/Math\.random/g) || []).length;
  const G = info.gates || {};
  const keys = ['smallText', 'textOverlap', 'onLine', 'outOfSafe', 'toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'unpenciledHand', 'inlineSlashFraction', 'regViolations'];
  const totals = Object.fromEntries(keys.map((k) => [k, Object.values(G).reduce((s, g) => s + (g[k] || 0), 0)]));
  totals.glowLeak = Object.values(G).some((g) => g.glowLeak);
  totals.minFont = Math.min(...Object.values(G).map((g) => g.minFont ?? 999));
  totals.issues = Object.values(G).reduce((s, g) => s + (g.issues || []).length, 0);
  const nonzero = Object.fromEntries(Object.entries(G).map(([id, g]) => [id, Object.fromEntries(keys.filter((k) => g[k]).map((k) => [k, g[k]]))]).filter(([, v]) => Object.keys(v).length));
  const out = { pageErrors: p.errors, errors: info.errors, stages: info.stages, checks, totals, nonzero, gates: G };
  fs.writeFileSync(path.join(here, 'gates.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ pageErrors: p.errors, errors: info.errors, stages: info.stages, checks, totals, nonzero }, null, 1));
  const names = { g1: 'w4b-g1-attention-scores.png', g2: 'w4b-g2-attention-map-and-geo.png', g3: 'w4b-g3-conv-window.png' };
  const sheetH = {};
  for (const g of ['g1', 'g2', 'g3']) {
    const h = await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.getElementById('${g}').getBoundingClientRect().height; })()`);
    const buf = await p.png();
    const file = path.join(here, names[g]);
    fs.writeFileSync(file, buf);
    console.log('wrote', file, buf.length, 'sectionH', Math.round(h));
    sheetH[names[g]] = Math.round(h) + 30;
  }
  fs.writeFileSync(path.join(here, 'sheet-heights.json'), JSON.stringify(sheetH));
  await p.close();
});
