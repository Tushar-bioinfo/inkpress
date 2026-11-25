// W3-B Stage 1 round-2 capture: ONE Chrome (tools/chrome.mjs withBrowser), ONE load of variants.html, 3 sheet PNGs + gates.json.
// Run: flock /tmp/inkpress-chrome.lock env TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_CDP_TIMEOUT_MS=90000 node capture-r2.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../../../tools/chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'variants-r2.html');
const W = 3008, H = 1240;

await withBrowser(async (browser) => {
  const p = await browser.page(page, { width: W, height: H });
  const info = await p.eval('window.__w3b');
  const checks = await p.eval(`(() => {
    const vps = Array.from(document.querySelectorAll('.vp'));
    const html = vps.map((v) => v.innerHTML).join('');
    const shantell = Array.from(document.querySelectorAll('.vp text, .vp tspan')).filter((t) => /Shantell/i.test(getComputedStyle(t).fontFamily)).map((t) => getComputedStyle(t).fontWeight);
    const handW = Array.from(document.querySelectorAll('.vp text[data-font="hand"]')).map((t) => getComputedStyle(t).fontWeight);
    const families = Array.from(new Set(Array.from(document.querySelectorAll('.vp text')).map((t) => getComputedStyle(t).fontFamily.split(',')[0] + ' ' + getComputedStyle(t).fontWeight)));
    const styled = Array.from(document.querySelectorAll('.vp *')).filter((n) => n.style && n.style.filter && n.style.filter !== 'none').length;
    return {
      stages: vps.length,
      filters: (html.match(/<filter\\b|\\sfilter=|filter:\\s*(drop-shadow|blur)/g) || []).length + styled,
      tonePatterns: (html.match(/url\\(#[^)]*-(tone|dots)[1-4]\\)|url\\(#[^)]*-hatch\\)/g) || []).length,
      handWeights: Array.from(new Set(handW)),
      shantellWeights: Array.from(new Set(shantell)),
      textFamilies: families,
      mathItems: document.querySelectorAll('.vp .ink-math-item').length,
    };
  })()`);
  const g = info.gates || {};
  const ids = Object.keys(g);
  const sum = (k) => ids.reduce((a, id) => a + (Number(g[id][k]) || 0), 0);
  const summary = {
    stages: ids.length, pageErrors: (p.errors || []).length, sceneErrors: (info.errors || []).length,
    filters: checks.filters, handWeights: checks.handWeights, shantellWeights: checks.shantellWeights,
    minFont: Math.min(...ids.map((id) => g[id].minFont)),
    toneBehindText: sum('toneBehindText'), flatBodies: sum('flatBodies'), flatCards: sum('flatCards'),
    unpenciledHand: sum('unpenciledHand'), ungroundedPlots: sum('ungroundedPlots'), inlineSlashFraction: sum('inlineSlashFraction'),
    regViolation: sum('regViolations'), glowLeak: ids.some((id) => g[id].glowLeak),
    textOverlap: sum('textOverlap'), onLine: sum('onLine'), outOfSafe: sum('outOfSafe'), smallText: sum('smallText'),
  };
  const out = { summary, checks, pageErrors: p.errors, info };
  fs.writeFileSync(path.join(here, 'gates-r2.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(summary, null, 1));
  if ((info.errors || []).length) console.log('SCENE ERRORS', info.errors);
  const names = { g1: 'w3b-r2-g1-flow-snake.png', g2: 'w3b-r2-g2-blocks-pipeline.png', g3: 'w3b-r2-g3-blocks-op.png', g4: 'w3b-r2-g4-blocks-bars.png' };
  for (const k of ['g1', 'g2', 'g3', 'g4']) {
    const h = await p.eval(`(async () => { document.body.dataset.show = '${k}'; window.scrollTo(0, 0); await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.getElementById('${k}').getBoundingClientRect().height; })()`);
    const buf = await p.png();
    const file = path.join(here, names[k]);
    fs.writeFileSync(file, buf);
    console.log('wrote', file, buf.length, 'sectionH', Math.round(h));
  }
  await p.close();
});
