// W3-B Stage 2 capture: ONE Chrome, one load per sheet of stage2-verify.html (LIVE forms/flow.js, blocks.js, tree.js, whole.js on the
// exact Atlas specs), 3 sheet PNGs + stage2-gates.json.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node stage2-capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'stage2-verify.html');
const W = 3992, H = 2420;   // 4 columns x 4 rows of 960 x 540 stages
const SRC = ['forms/flow.js', 'forms/blocks.js', 'forms/tree.js', 'forms/whole.js'].map((f) => path.join(here, '../../../..', f));

const keys = ['smallText', 'textOverlap', 'onLine', 'outOfSafe', 'toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'unpenciledHand', 'inlineSlashFraction', 'regViolations', 'boxedText'];
const OUT = process.env.W3B_PREFIX || 'w3b-s2';
const names = { f: OUT + '-flow.png', b: OUT + '-blocks.png', t: OUT + '-tree-whole.png' };
const G = {}, errors = [], pageErrors = [];
let checks = null, stages = 0, specsCaptured = null;
await withBrowser(async (browser) => {
  for (const s of ['f', 'b', 't']) {
    const p = await browser.page(`${pathToFileURL(page).href}?s=${s}`, { width: W, height: H });
    const info = await p.eval('window.__w3bS2');
    Object.assign(G, info.gates || {});
    errors.push(...(info.errors || []));
    pageErrors.push(...(p.errors || []));
    stages += info.stages || 0;
    specsCaptured = info.specsCaptured;
    const c = await p.eval(`(() => {
      const html = Array.from(document.querySelectorAll('.vp')).map((v) => v.innerHTML).join('');
      const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
      const handW = Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
      return {
        filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
        tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)/g) || []).length,
        handWeights: Array.from(new Set(handW)),
      };
    })()`);
    checks = checks ? { filters: checks.filters + c.filters, tonePatterns: checks.tonePatterns + c.tonePatterns, handWeights: [...new Set([...checks.handWeights, ...c.handWeights])] } : c;
    await p.eval(`(async () => { window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return 1; })()`);
    const buf = await p.png();
    const file = path.join(here, names[s]);
    fs.writeFileSync(file, buf);
    console.log('wrote', file, buf.length, 'stages', info.stages);
    await p.close();
  }
});
const src = SRC.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
checks.rawHexInForms = (src.match(/#[0-9a-fA-F]{6}\b|rgba?\(/g) || []).length;
checks.mathRandomInForms = (src.match(/Math\.random/g) || []).length;
checks.filterInForms = (src.match(/<filter|drop-shadow|blur\(/g) || []).length;

const totals = Object.fromEntries(keys.map((k) => [k, Object.values(G).reduce((s, g) => s + (g[k] || 0), 0)]));
totals.glowLeak = Object.values(G).some((g) => g.glowLeak);
totals.maxGlowAreaFrac = Math.max(0, ...Object.values(G).map((g) => g.glowAreaFrac || 0));
totals.maxGlowCount = Math.max(0, ...Object.values(G).map((g) => g.glowCount || 0));
totals.minFont = Math.min(...Object.values(G).map((g) => g.minFont ?? 999));
totals.issues = Object.values(G).reduce((s, g) => s + (g.issues || []).length, 0);
const nonzero = Object.fromEntries(Object.entries(G).map(([id, g]) => [id, Object.fromEntries([...keys, 'glowLeak'].filter((k) => g[k]).map((k) => [k, g[k]]))]).filter(([, v]) => Object.keys(v).length));
const issues = Object.fromEntries(Object.entries(G).filter(([, g]) => (g.issues || []).length).map(([id, g]) => [id, g.issues]));
const out = { pageErrors, errors, stages, specsCaptured, checks, totals, nonzero, issues, gates: G };
fs.writeFileSync(path.join(here, (process.env.W3B_GATES || 'stage2-gates.json')), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ pageErrors, errors, stages, specsCaptured, checks, totals, nonzero, issues }, null, 1));
