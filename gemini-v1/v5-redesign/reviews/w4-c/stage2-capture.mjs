// W4-C Stage 2 capture: ONE Chrome (tools/chrome.mjs withBrowser). stage2.html runs the PRODUCTION comps
// (engine/comps/stats/bayes-population.js, roc-linked.js) through Ink.comp.render; one page per sheet, probed, shot, closed.
// The viewport height is the sheet height + 40 px footer (3 rows of 960 x 540 stages).
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node stage2-capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'stage2.html');
const ROWS = 3;
const SECTION_H = 22 + 38 + 10 + ROWS * (28 + 6 + 540) + (ROWS - 1) * 12;   // must equal the measured section height
const W = 3992, H = SECTION_H + 40;
const SRC = ['engine/comps/stats/bayes-population.js', 'engine/comps/stats/roc-linked.js'].map((f) => path.join(here, '../../../..', f));
const keys = ['smallText', 'textOverlap', 'onLine', 'outOfSafe', 'toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'unpenciledHand', 'inlineSlashFraction', 'regViolations', 'boxedText'];
const names = { bayes: 'w4c-s2-bayes.png', roc: 'w4c-s2-roc.png' };
const groups = process.env.ONLY ? process.env.ONLY.split(',') : ['bayes', 'roc'];
const G = {}, errors = [], pageErrors = [], readouts = {}, sectionH = {};
let stages = 0, checks = null;
await withBrowser(async (browser) => {
  for (const s of groups) {
    const p = await browser.page(`${pathToFileURL(page).href}?s=${s}`, { width: W, height: H });
    const info = await p.eval('window.__w4cS2');
    Object.assign(G, info.gates || {});
    Object.assign(readouts, info.readouts || {});
    errors.push(...(info.errors || []));
    pageErrors.push(...(p.errors || []));
    stages += info.stages || 0;
    sectionH[s] = info.sectionH;
    if (Math.abs(info.sectionH - SECTION_H) > 2) errors.push(`${s}: section height ${info.sectionH} != ${SECTION_H} (footer trim off)`);
    const c = await p.eval(`(() => {
      const html = Array.from(document.querySelectorAll('.vp')).map((v) => v.innerHTML).join('');
      const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
      return {
        filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
        mathItems: document.querySelectorAll('.vp .ink-math-item').length,
        handWeights: Array.from(new Set(Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight))),
      };
    })()`);
    checks = checks ? { filters: checks.filters + c.filters, mathItems: checks.mathItems + c.mathItems, handWeights: [...new Set([...checks.handWeights, ...c.handWeights])] } : c;
    await p.eval(`(async () => { window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return 1; })()`);
    const buf = await p.png();
    const file = path.join(here, names[s]);
    fs.writeFileSync(file, buf);
    console.log('wrote', file, buf.length, 'stages', info.stages, 'sectionH', info.sectionH, 'viewport', `${W}x${H}`);
    await p.close();
  }
});
const src = SRC.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
checks.rawHexInComps = (src.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/g) || []).length;
checks.mathRandomInComps = (src.match(/Math\.random/g) || []).length;
const totals = Object.fromEntries(keys.map((k) => [k, Object.values(G).reduce((s, g) => s + (g[k] || 0), 0)]));
totals.glowLeak = Object.values(G).some((g) => g.glowLeak);
totals.maxGlowAreaFrac = Math.max(0, ...Object.values(G).map((g) => g.glowAreaFrac || 0));
totals.maxGlowCount = Math.max(0, ...Object.values(G).map((g) => g.glowCount || 0));
totals.minFont = Math.min(...Object.values(G).map((g) => g.minFont ?? 999));
totals.issues = Object.values(G).reduce((s, g) => s + (g.issues || []).length, 0);
const nonzero = Object.fromEntries(Object.entries(G).map(([id, g]) => [id, Object.fromEntries([...keys, 'glowLeak'].filter((k) => g[k]).map((k) => [k, g[k]]))]).filter(([, v]) => Object.keys(v).length));
const issues = Object.fromEntries(Object.entries(G).filter(([, g]) => (g.issues || []).length).map(([id, g]) => [id, g.issues]));
const out = { pageErrors, errors, stages, sectionH, viewport: { W, H }, checks, totals, nonzero, issues, readouts, gates: G };
fs.writeFileSync(path.join(here, process.env.ONLY ? `stage2-gates-${process.env.ONLY.replace(/,/g, '-')}.json` : 'stage2-gates.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ pageErrors, errors, stages, sectionH, checks, totals, nonzero, issues }, null, 1));
