#!/usr/bin/env node
// V4 Set 10 renderer: one headless Chrome, the night comparison page at ?cand=A, B, C (1920x1080 each),
// the annotation check on each (must be all zeros), then one ffmpeg comparison sheet:
//   top row    A | B | C full plates (640x360 each)
//   bottom     per candidate: 2x plot stock + plate shadow corner | 2x hero | 2x hand note (below both)
//   TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_LOCK_TIMEOUT_MS=300000 node gemini-v1/v4-sets/set10-night-dark/render.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const CANDS = ['A', 'B', 'C'];
// 2x detail crops, source rects [x, y, w, h]
const CROP_PLOT = [760, 580, 160, 180];   // plot stock + bar + curve end + plate shadow corner
const CROP_HERO = [1050, 520, 160, 180];  // hero digits on the dot patch
const CROP_NOTE = [1480, 500, 320, 180];  // pencilized hand note

function ffmpeg(args) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('error', rej); p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
  });
}

let failed = false;
const files = {};
await withBrowser(async (browser) => {
  for (const cand of CANDS) {
    const u = pathToFileURL(path.join(DIR, 'page-01-night-compare.html'));
    u.search = `?cand=${cand}&pi=0.6`;
    const file = path.join(OUT, `page-01-night-compare-${cand}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    try {
      await page.eval(`(async function () {
        if (window.__ink && window.__ink.ready) await window.__ink.ready;
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return true;
      })()`);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      files[cand] = file;
      const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      const eq = JSON.parse(await page.eval('JSON.stringify(window.__eqBox || null)'));
      console.log('OK', path.relative(process.cwd(), file), 'eq', eq ? `${eq.x},${eq.y} ${eq.w}x${eq.h}` : 'missing');
      if (page.errors.length) console.log('  PAGE ERRORS', page.errors.slice(0, 5));
      if (chk) {
        console.log(`  ${cand} annotations: texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, ungroundedPlots ${chk.ungroundedPlots} -> errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
        chk.errors.forEach((e) => console.log('   ERR ', e));
        chk.warnings.forEach((e) => console.log('   warn', e));
      } else console.log(`  ${cand} annotations: __annCheck missing`);
      if (page.errors.length > 0 || !chk || !eq || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0
        || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0 || chk.ungroundedPlots !== 0) failed = true;
    } finally {
      await page.close();
    }
  }
});

if (CANDS.every((c) => files[c])) {
  const sheet = path.join(OUT, 'night-palette-compare.png');
  const cr = (r) => `crop=${r[2]}:${r[3]}:${r[0]}:${r[1]},scale=${r[2] * 2}:${r[3] * 2}:flags=lanczos`;
  const parts = [], lay = [], labels = [];
  CANDS.forEach((c, i) => {
    parts.push(`[${i}:v]split=4[a${i}][b${i}][c${i}][d${i}]`, `[a${i}]scale=640:360:flags=lanczos[t${i}]`,
      `[b${i}]${cr(CROP_PLOT)}[p${i}]`, `[c${i}]${cr(CROP_HERO)}[h${i}]`, `[d${i}]${cr(CROP_NOTE)}[n${i}]`);
    const x = i * 640;
    labels.push(`[t${i}]`, `[p${i}]`, `[h${i}]`, `[n${i}]`);
    lay.push(`${x}_0`, `${x}_360`, `${x + 320}_360`, `${x}_720`); // sheet 1920x1080
  });
  await ffmpeg([...CANDS.flatMap((c) => ['-i', files[c]]), '-filter_complex',
    parts.join(';') + ';' + labels.join('') + `xstack=inputs=${labels.length}:layout=${lay.join('|')}`, sheet]);
  console.log('OK', path.relative(process.cwd(), sheet));
}

if (failed) {
  console.log('FAIL: page errors or annotation errors (see above)');
  process.exitCode = 1;
}
