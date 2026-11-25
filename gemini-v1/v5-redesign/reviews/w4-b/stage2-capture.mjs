// W4-B Stage 2 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of stage2.html (production Ink.comp.render),
// one page load per sheet (?g=g1..g4) so each stays inside the 60 s ready window; 4 sheet PNGs trimmed to sectionH + 40, and stage2-gates.json.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node stage2-capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const page = path.join(here, 'stage2.html');
const W = 3008, H = 4500;   // tall enough for a 5-row sheet; each PNG is trimmed to its section
const SRC = ['engine/comp.js', 'engine/comps/dl/attention-scores.js', 'engine/comps/dl/attention-map.js', 'engine/comps/dl/attention-geometry.js', 'engine/comps/dl/conv-window.js'];

const names = { g1: 'stage2-g1-attention.png', g2: 'stage2-g2-attention-custom.png', g3: 'stage2-g3-conv.png', g4: 'stage2-g4-lod-focus.png' };
const all = { pageErrors: [], errors: [], stages: 0, gates: {}, results: {}, checks: { stages: 0, filters: 0, tonePatterns: 0, handWeights: [], mathItems: 0 } };
const pageUrl = (g) => pathToFileURL(page).toString() + '?g=' + g;

await withBrowser(async (browser) => {
  for (const g of Object.keys(names)) {
    const p = await browser.page(pageUrl(g), { width: W, height: H });
    const info = await p.eval('window.__w4b');
    const c = await p.eval(`(() => {
      const vps = Array.from(document.querySelectorAll('.vp')).filter((v) => v.offsetParent !== null);
      const html = vps.map((v) => v.innerHTML).join('');
      const handW = Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
      const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
      return {
        stages: vps.length,
        filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
        tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
        handWeights: Array.from(new Set(handW)),
        mathItems: document.querySelectorAll('.vp .ink-math-item').length,
      };
    })()`);
    all.pageErrors.push(...p.errors.map((e) => `${g}: ${e}`));
    all.errors.push(...info.errors);
    all.stages += info.stages;
    Object.assign(all.gates, info.gates);
    Object.assign(all.results, info.results);
    for (const k of ['stages', 'filters', 'tonePatterns', 'mathItems']) all.checks[k] += c[k];
    all.checks.handWeights = Array.from(new Set(all.checks.handWeights.concat(c.handWeights)));
    const h = await p.eval(`(async () => { window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.getElementById('${g}').getBoundingClientRect().height; })()`);
    const buf = await p.png();
    const file = path.join(here, names[g]);
    fs.writeFileSync(file, buf);
    const keepH = Math.round(h) + 40;
    const py = spawnSync('python3', ['-c', 'import sys\nfrom PIL import Image\np, h = sys.argv[1], int(sys.argv[2])\nim = Image.open(p)\nif im.height > h: im.crop((0, 0, im.width, h)).save(p, optimize=True)\nprint(Image.open(p).size)', file, String(keepH)], { encoding: 'utf8' });
    console.log('wrote', path.basename(file), 'stages', info.stages, 'sectionH', Math.round(h), 'trimmed', (py.stdout || py.stderr).trim());
    await p.close();
  }
});

const checks = all.checks;
checks.rawHexInSrc = 0; checks.mathRandomInSrc = 0;
for (const rel of SRC) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  checks.rawHexInSrc += (src.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/g) || []).length;
  checks.mathRandomInSrc += (src.match(/\bMath\.random\b/g) || []).length;
}
checks.cardLines = Object.fromEntries(['attention-scores', 'attention-map', 'attention-geometry', 'conv-window'].map((c) => [c, fs.readFileSync(path.join(root, `engine/comps/dl/${c}.card.md`), 'utf8').trimEnd().split('\n').length]));
const G = all.gates;
const keys = ['smallText', 'textOverlap', 'onLine', 'outOfSafe', 'toneBehindText', 'flatBodies', 'flatCards', 'ungroundedPlots', 'unpenciledHand', 'inlineSlashFraction', 'regViolations'];
const totals = Object.fromEntries(keys.map((k) => [k, Object.values(G).reduce((s, g) => s + (g[k] || 0), 0)]));
totals.glowLeak = Object.values(G).some((g) => g.glowLeak);
totals.minFont = Math.min(...Object.values(G).map((g) => g.minFont ?? 999));
totals.issues = Object.values(G).reduce((s, g) => s + (g.issues || []).length, 0);
const nonzero = Object.fromEntries(Object.entries(G).map(([id, g]) => [id, Object.fromEntries(keys.filter((k) => g[k]).map((k) => [k, g[k]]).concat(g.issues && g.issues.length ? [['issues', g.issues]] : []))]).filter(([, v]) => Object.keys(v).length));
fs.writeFileSync(path.join(here, 'stage2-gates.json'), JSON.stringify({ pageErrors: all.pageErrors, errors: all.errors, stages: all.stages, checks, totals, nonzero, gates: G, results: all.results }, null, 1));
console.log(JSON.stringify({ pageErrors: all.pageErrors, errors: all.errors, stages: all.stages, checks, totals, nonzero }, null, 1));
