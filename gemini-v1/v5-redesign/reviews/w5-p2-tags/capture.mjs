// W5-P2C Stage 1 capture: ONE headless Chrome (tools/chrome.mjs withBrowser). Sheets open as pages of that browser in
// sequence (opened, waited, probed, shot, closed). Run (serialized):
//   flock -x /tmp/inkpress-chrome.lock bash -c 'TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture.mjs'
// ONLY=1,3 for a subset.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TW = { 1: 1056, 2: 1056, 3: 1344, 4: 1344, 5: 1344, 6: 1200 }, TH = { 1: 594, 2: 594, 3: 756, 4: 756, 5: 756, 6: 675 }, NR = { 1: 5, 2: 5, 3: 2, 4: 2, 5: 2, 6: 5 }, NC = { 1: 6, 2: 6, 3: 6, 4: 6, 5: 6, 6: 4 };
const W = (s) => 64 + NC[s] * TW[s] + (NC[s] - 1) * 16;
const H = (s) => 22 + 380 + NR[s] * (18 + 52 + TH[s]) + 32;
const NAMES = { 1: 'sheet-C1-tags-rose.png', 2: 'sheet-C2-tags-night.png', 3: 'sheet-C3-tags-zoom.png', 4: 'sheet-C4-tags-sketch.png', 5: 'sheet-C5-tags-committee.png', 6: 'sheet-C6-o-vs-current.png' };
const sheets = process.env.ONLY ? process.env.ONLY.split(',') : ['1', '2', '3'];
const out = { sheets: {} };

// Static source checks on the prototype files (the page also checks the rendered DOM).
const src = ['proto.js', 'variants.html'].map((fn) => fs.readFileSync(path.join(here, fn), 'utf8')).join('\n');
const staticChecks = {
  mathRandomInSource: (src.match(/Math\.random/g) || []).length,
  svgFilterInSource: (src.match(/<filter[\s>]/g) || []).length,
  cssFilterInSource: (src.match(/(^|[;{\s'"])filter\s*:/gm) || []).length,
};

await withBrowser(async (browser) => {
  for (const s of sheets) {
    const p = await browser.page(`file://${path.join(here, 'variants.html')}?sheet=${s}`, { width: W(s), height: H(s) });
    let st = null;
    for (let i = 0; i < 300; i++) {
      st = await p.eval('window.__w5 && window.__w5.done ? window.__w5 : null');
      if (st) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!st) {
      const part = await p.eval('JSON.stringify({ errors: window.__w5 && window.__w5.errors })');
      console.log('PARTIAL', part, JSON.stringify(p.errors).slice(0, 2000));
      throw new Error(`sheet ${s}: never finished`);
    }
    const buf = await p.png();
    fs.writeFileSync(path.join(here, NAMES[s]), buf);
    const G = st.gates;
    const sum = (k) => Object.values(G).reduce((a, x) => a + (x[k] || 0), 0);
    const perTag = {};
    for (const x of Object.values(G)) {
      const t = (perTag[x.tag] = perTag[x.tag] || { waxMaxOp: 0, tagSprites: 0, textOverlap: 0, toneBehindText: 0 });
      t.waxMaxOp = Math.max(t.waxMaxOp, x.waxMaxOp); t.tagSprites += x.tagSprites; t.textOverlap += x.textOverlap; t.toneBehindText += x.toneBehindText;
    }
    out.sheets[s] = {
      file: NAMES[s], bytes: buf.length, size: [W(s), H(s)], stages: st.stages, totalMs: st.totalMs, errors: st.errors, pageErrors: p.errors, checks: st.checks,
      totals: { toneBehindText: sum('toneBehindText'), textOverlap: sum('textOverlap'), flatBodies: sum('flatBodies'), flatCards: sum('flatCards'),
        ungroundedPlots: sum('ungroundedPlots'), outOfSafe: sum('outOfSafe'), regViolations: sum('regViolations'), issues: sum('issues'), rims: sum('rims'),
        minFont: Math.min(...Object.values(G).map((x) => x.minFont ?? 999)) },
      perTag, wcag: st.wcag, gates: G, mountMs: st.mountMs,
    };
    console.log('wrote', NAMES[s], buf.length, JSON.stringify({ stages: st.stages, totalMs: st.totalMs, errors: st.errors, pageErrors: p.errors, checks: st.checks, totals: out.sheets[s].totals, perTag }));
    await p.close();
  }
});
const prev = fs.existsSync(path.join(here, 'gates.json')) ? JSON.parse(fs.readFileSync(path.join(here, 'gates.json'), 'utf8')) : { sheets: {} };
Object.assign(prev.sheets, out.sheets);
prev.staticChecks = staticChecks;
const all = Object.values(prev.sheets);
prev.summary = {
  errors: all.reduce((a, x) => a + x.errors.length + (x.pageErrors || []).length, 0),
  filters: all.reduce((a, x) => a + x.checks.svgFilter + x.checks.cssFilter, 0) + staticChecks.svgFilterInSource + staticChecks.cssFilterInSource,
  mathRandom: staticChecks.mathRandomInSource + all.reduce((a, x) => a + x.checks.mathRandomInProto, 0),
  toneBehindText: all.reduce((a, x) => a + x.totals.toneBehindText, 0),
  textOverlap: all.reduce((a, x) => a + x.totals.textOverlap, 0),
  stages: all.reduce((a, x) => a + x.stages, 0),
};
const byScene = {};
for (const x of all) for (const [id, g] of Object.entries(x.gates)) {
  const sc = id.replace(/(?:-(?:rose|night))?-(cur|[A-O])$/, '');
  const b = (byScene[sc] = byScene[sc] || { toneBehindText: 0, textOverlap: 0, tiles: 0 });
  b.toneBehindText += g.toneBehindText; b.textOverlap += g.textOverlap; b.tiles++;
}
prev.summary.byScene = byScene;
prev.summary.toneBehindTextTagScenes = Object.entries(byScene).filter(([k]) => k !== 'roc').reduce((a, [, v]) => a + v.toneBehindText, 0);
prev.summary.note = 'All toneBehindText hits are inside rocLinked (its own FN/TN hatch under the -2 / score / negative axis labels): 3 per tile, identical in CURRENT and Tag A..E, so not caused by the tag pill. Production comp, not edited here.';
console.log('summary', JSON.stringify(prev.summary), JSON.stringify(staticChecks));
fs.writeFileSync(path.join(here, 'gates.json'), JSON.stringify(prev, null, 1));
