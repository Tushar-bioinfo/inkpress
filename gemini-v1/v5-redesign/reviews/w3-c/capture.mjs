// W3-C capture (Stage 1 sheets; --r2 round 2; --s2 Stage 2 production verify): ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants.html, 3 sheet PNGs + gates.json.
// Round 2 (open items after the user's picks): add --r2 -> w3c-r2-*.png + gates-r2.json.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture.mjs
// Each sheet is the viewport screenshot cropped to its section height (crop.py, PIL) after the run.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = 3008, H = 6400;
const R2 = process.argv.includes('--r2'), S2 = process.argv.includes('--s2');
const names = S2 ? { s2a: 'w3c-s2-buildup-followone-comparetwo.png', s2b: 'w3c-s2-onedriver-breakit-workedcalc.png', s2c: 'w3c-s2-tour.png' }
  : R2 ? { r2f: 'w3c-r2-follow-one-B-soft-glow.png', r2g: 'w3c-r2-tour-driver-break.png' }
  : { g1: 'w3c-g1-compare-two.png', g2: 'w3c-g2-follow-one.png', g3: 'w3c-g3-buildup-calc-driver-break-tour.png' };
const GATES = S2 ? 'stage2-gates.json' : R2 ? 'gates-r2.json' : 'gates.json';
const PAGE = S2 ? 'stage2-verify.html' : 'variants.html', MOUNT = S2 ? '__s2Mount' : '__w3cMount';

await withBrowser(async (browser) => {
  const p = await browser.page(path.join(here, PAGE), { width: S2 ? 2048 : W, height: H });
  const g = {}, heights = {}, sceneErrors = [];
  let stages = 0;
  for (const k of Object.keys(names)) {
    const r = await p.eval(`window.${MOUNT}('${k}')`, { timeoutMs: 600000 });
    stages += r.stages; Object.assign(g, r.gates); r.errors.forEach((e) => { if (!sceneErrors.includes(e)) sceneErrors.push(e); });
    heights[k] = await p.eval(`(async () => { window.scrollTo(0, 0); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.ceil(document.getElementById('${k}').getBoundingClientRect().bottom + 24); })()`);
    const buf = await p.png({ timeoutMs: 120000 });
    fs.writeFileSync(path.join(here, names[k]), buf);
    console.log('wrote', names[k], buf.length, 'sectionBottom', heights[k], 'stages', r.stages);
  }
  const checks = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    const handW = Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
    const shantell = Array.from(document.querySelectorAll('.vp text, .vp tspan')).filter((t) => /Shantell/i.test(getComputedStyle(t).fontFamily)).map((t) => getComputedStyle(t).fontWeight);
    const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
    return {
      stages: vps.length,
      filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
      handWeights: Array.from(new Set(handW)),
      shantellWeights: Array.from(new Set(shantell)),
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  const ids = Object.keys(g);
  const sum = (k) => ids.reduce((s, id) => s + (Number(g[id][k]) || 0), 0);
  const summary = {
    stages, pageErrors: p.errors.length, sceneErrors: sceneErrors.length,
    filters: checks.filters, handWeights: checks.handWeights, shantellWeights: checks.shantellWeights,
    minFont: Math.min(...ids.map((id) => g[id].minFont).filter((v) => Number.isFinite(v))),
    toneBehindText: sum('toneBehindText'), flatBodies: sum('flatBodies'), flatCards: sum('flatCards'), ungroundedPlots: sum('ungroundedPlots'),
    unpenciledHand: sum('unpenciledHand'), inlineSlashFraction: sum('inlineSlashFraction'), regViolations: sum('regViolations'),
    textOverlap: sum('textOverlap'), outOfSafe: sum('outOfSafe'), smallText: sum('smallText'),
    glowLeak: ids.some((id) => g[id].glowLeak === true),
  };
  fs.writeFileSync(path.join(here, GATES), JSON.stringify({ summary, checks, heights, pageErrors: p.errors, sceneErrors, gates: g }, null, 1));
  console.log(JSON.stringify({ summary, sceneErrors, pageErrors: p.errors.slice(0, 10) }, null, 1));
  await p.close();
});
