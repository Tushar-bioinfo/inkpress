// W4-C Stage 1 capture: ONE Chrome (tools/chrome.mjs withBrowser). Each sheet loads variants.html?only=gN in its
// own page (opened, probed, shot, closed in sequence) so no single page exceeds the 60 s ready window.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = 3008, H = 2500;
const names = { g1: 'w4c-g1-bayes-rare.png', g2: 'w4c-g2-bayes-common.png', g3: 'w4c-g3-roc-linked.png' };
const groups = process.env.ONLY ? process.env.ONLY.split(',') : ['g1', 'g2', 'g3'];
const keys = ['smallText', 'textOverlap', 'onLine', 'outOfSafe', 'toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'unpenciledHand', 'inlineSlashFraction', 'regViolations'];
const src = fs.readFileSync(path.join(here, 'proto.js'), 'utf8');
const out = { sheets: {}, gates: {}, mountMs: {}, pageErrors: [], errors: [], stages: 0, checks: {
  rawHexInProto: (src.match(/#[0-9a-fA-F]{6}\b|rgba?\(|hsla?\(/g) || []).length,
  mathRandomInProto: (src.match(/Math\.random/g) || []).length, filters: 0, tonePatterns: 0, mathItems: 0, handWeights: [] } };

await withBrowser(async (browser) => {
  for (const g of groups) {
    const p = await browser.page(`file://${path.join(here, 'variants.html')}?only=${g}`, { width: W, height: H });
    const info = await p.eval('window.__w4c');
    const chk = await p.eval(`(() => {
      const vps = Array.from(document.querySelectorAll('.vp'));
      const html = vps.map((v) => v.innerHTML).join('');
      const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
      return {
        filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
        tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
        handWeights: Array.from(new Set(Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight))),
        mathItems: document.querySelectorAll('.vp .ink-math-item').length,
      };
    })()`);
    out.checks.filters += chk.filters; out.checks.tonePatterns += chk.tonePatterns; out.checks.mathItems += chk.mathItems;
    out.checks.handWeights = Array.from(new Set(out.checks.handWeights.concat(chk.handWeights)));
    Object.assign(out.gates, info.gates); Object.assign(out.mountMs, info.mountMs);
    out.pageErrors.push(...p.errors); out.errors.push(...info.errors); out.stages += info.stages;
    out.sheets[g] = { stages: info.stages, totalMs: info.totalMs };
    await p.eval(`(async () => { document.body.dataset.show = '${g}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const buf = await p.png();
    fs.writeFileSync(path.join(here, names[g]), buf);
    console.log('wrote', path.join(here, names[g]), buf.length, JSON.stringify(out.sheets[g]));
    await p.close();
  }
});
const G = out.gates;
out.totals = Object.fromEntries(keys.map((k) => [k, Object.values(G).reduce((s, x) => s + (x[k] || 0), 0)]));
out.totals.glowLeak = Object.values(G).some((x) => x.glowLeak);
out.totals.minFont = Math.min(...Object.values(G).map((x) => x.minFont ?? 999));
out.totals.issues = Object.values(G).reduce((s, x) => s + (x.issues || []).length, 0);
out.nonzero = Object.fromEntries(Object.entries(G).map(([id, x]) => [id, Object.fromEntries(keys.filter((k) => x[k]).map((k) => [k, x[k]]))]).filter(([, v]) => Object.keys(v).length));
fs.writeFileSync(path.join(here, process.env.ONLY ? `gates-${process.env.ONLY.replace(/,/g, '-')}.json` : 'gates.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ sheets: out.sheets, stages: out.stages, pageErrors: out.pageErrors, errors: out.errors, checks: out.checks, totals: out.totals, nonzero: out.nonzero }, null, 1));
