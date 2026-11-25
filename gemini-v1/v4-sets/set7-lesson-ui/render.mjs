#!/usr/bin/env node
// V4 Set 7 renderer: one headless Chrome, one page at a time.
//   TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 node gemini-v1/v4-sets/set7-lesson-ui/render.mjs
// Captures three lesson states at the full 1920x1080 viewport (stage + V4 chrome), runs window.__annCheck() on each,
// then writes a 3-up contact sheet and a 2x crop of the bottom chrome + hand note. Exits non-zero on any check failure.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const PAGE = process.argv.includes('class') ? 'class' : 'stage';
const NAME = PAGE === 'class' ? 'page-02-lesson-softmax-class' : 'page-01-lesson-softmax';
const STATES = PAGE === 'class' ? [
  ['page-02-scores', '?still=1&at=scores'],
  ['page-02-think', '?still=1&at=total'],
  ['page-02-divide', '?still=1&at=formula&split=0.55'],
  ['page-02-knob', '?still=1&at=knob&z1=3.2'],
  ['page-02-notes', '?still=1&at=notes&split=0.5'],
] : [
  ['page-01-step1', '?bg=pastel&pi=0.6&step=1'],
  ['page-01-step3-think', '?bg=pastel&pi=0.6&step=3&pause=1'],
  ['page-01-step4-knob', '?bg=pastel&pi=0.6&step=4&z1=3.2'],
  ['page-01-step3-notes', '?bg=pastel&pi=0.6&step=3&pause=1&notes=1'],
  ['page-01-step2-nobar', '?bg=pastel&pi=0.6&step=2&bar=0'],
  ['page-01-step3-crowded', '?bg=pastel&pi=0.6&step=3&z1=2.45&z3=1.15'],
];
const SHEET = PAGE === 'class' ? ['page-02-scores', 'page-02-think', 'page-02-divide'] : ['page-01-step1', 'page-01-step3-think', 'page-01-step4-knob'];
const ZOOM = { from: 'page-01-step4-knob', file: 'page-01-lesson-zoom', x: 960, y: 660, w: 800, h: 420 };
const KEYS = ['flatBodies', 'flatCards', 'unpenciledHand', 'ungroundedPlots'];

function ffmpeg(args) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('error', rej); p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
  });
}
async function ready(page) {
  await page.eval(`(async function () {
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

let failed = false;
const shots = {};
await withBrowser(async (browser) => {
  for (const [name, query] of STATES) {
    const u = pathToFileURL(path.join(DIR, `${NAME}.html`));
    u.search = query;
    const file = path.join(OUT, `${name}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      shots[name] = file;
      const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      // the class page must be at the step, scores and split the query asked for, or the shot proves nothing
      if (PAGE === 'class') {
        const q = new URLSearchParams(query), got = JSON.parse(await page.eval('JSON.stringify({ at: __lesson.active, z: __lesson.ST.z, split: __lesson.split })'));
        const bad = [];
        if (q.get('at') && got.at !== q.get('at')) bad.push(`at ${q.get('at')} but the reading line is on ${got.at}`);
        ['z1', 'z3'].forEach((k, j) => { if (q.get(k) && Math.abs(got.z[j * 2] - +q.get(k)) > 1e-9) bad.push(`${k} ${q.get(k)} but the page uses ${got.z[j * 2]}`); });
        if (q.get('split') && String(got.split) !== q.get('split')) bad.push(`split ${q.get('split')} but the page has ${got.split}`);
        bad.forEach((b) => console.log('   STATE', b)); if (bad.length) failed = true;
      }
      console.log('OK', path.relative(process.cwd(), file));
      if (!chk) { console.log('  __annCheck missing'); failed = true; continue; }
      console.log(`  ${query}: texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, ` + KEYS.map((k) => `${k} ${chk[k]}`).join(', ')
        + ` -> errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
      chk.errors.forEach((e) => console.log('   ERR ', e));
      chk.warnings.forEach((e) => console.log('   warn', e));
      page.errors.slice(0, 5).forEach((e) => console.log('   PAGE', e));
      if (page.errors.length || chk.errors.length || chk.warnings.length || !chk.texts || !chk.lines || KEYS.some((k) => chk[k] !== 0)) failed = true;
    } finally { await page.close(); }
  }
});

// 3-up contact sheet (each 960x540, one row) and the 2x chrome crop: both straight from the PNGs with ffmpeg
const list = SHEET.map((n) => shots[n]).filter(Boolean);
if (list.length === 3) {
  const sheet = path.join(OUT, PAGE === 'class' ? 'page-02-class-sheet.png' : 'page-01-lesson-sheet.png');
  await ffmpeg([...list.flatMap((f) => ['-i', f]), '-filter_complex',
    list.map((_, i) => `[${i}:v]scale=960:540[v${i}]`).join(';') + ';' + list.map((_, i) => `[v${i}]`).join('') + 'hstack=inputs=3', sheet]);
  console.log('OK', path.relative(process.cwd(), sheet));
  const z = PAGE === 'class' ? { from: 'page-02-divide', file: 'page-02-class-zoom', x: 1000, y: 0, w: 920, h: 1080 } : ZOOM, zf = path.join(OUT, `${z.file}.png`);
  await ffmpeg(['-i', shots[z.from], '-vf', `crop=${z.w}:${z.h}:${z.x}:${z.y},scale=${z.w * 2}:${z.h * 2}:flags=lanczos`, zf]);
  console.log('OK', path.relative(process.cwd(), zf));
} else failed = true;

if (failed) { console.log('FAIL: page errors or annotation errors (see above)'); process.exitCode = 1; }
