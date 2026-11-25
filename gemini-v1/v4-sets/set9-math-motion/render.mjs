#!/usr/bin/env node
// V4 Set 9 renderer: one headless Chrome, the motion page loaded ONCE and seeked (window.__seek).
//   TMPDIR=/tmp INKPRESS_MAX_BROWSERS=1 INKPRESS_LOCK_TIMEOUT_MS=300000 node gemini-v1/v4-sets/set9-math-motion/render.mjs [novideo]
// 8 key frames (incl. the beat-0 opening title, mid grid warp, the tip-to-tail walk and the final hold) -> PNG + ann-check each (all zeros
// required), a 4x2 contact sheet via ffmpeg, then the whole loop at 15 fps piped straight into ffmpeg as an MP4
// (scale 1280, yuv420p). Every video frame is also ann-checked and the failures are counted.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const NAME = 'page-01-math-motion', QUERY = '?bg=pastel&pi=0.6&t=0&still=1';
// title · basis + unit square · x built from hops · mid grid warp · warp landed · walk 1 a1 · walk 2 a2 hop · final hold
const FRAMES = [1.0, 3.4, 4.2, 5.8, 7.0, 8.0, 9.3, 12.6];
const FPS = 15;
const DO_VIDEO = !process.argv.includes('novideo');

function ffmpeg(args, input) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
    p.on('error', rej); p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
    if (input) input(p.stdin).catch(rej);
  });
}
const KEYS = ['flatBodies', 'flatCards', 'unpenciledHand', 'ungroundedPlots'];
function bad(chk, page) {
  return page.errors.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0 || KEYS.some((k) => chk[k] !== 0);
}
function line(chk, page) {
  return `texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, ` + KEYS.map((k) => `${k} ${chk[k]}`).join(', ')
    + ` -> errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`;
}

let failed = false;
const summary = { frames: 0, errors: 0, warnings: 0, pageErrors: 0, flatBodies: 0, flatCards: 0, unpenciledHand: 0, ungroundedPlots: 0 };
const vsum = { frames: 0, bad: 0, first: [] };

await withBrowser(async (browser) => {
  const u = pathToFileURL(path.join(DIR, `${NAME}.html`));
  u.search = QUERY;
  const page = await browser.page(u, { width: 1920, height: 1080 });
  try {
    await page.eval(`(async function () {
      if (window.__ink && window.__ink.ready) await window.__ink.ready;
      await document.fonts.ready;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return true;
    })()`);
    const seek = (t) => page.eval(`(async function () { window.__seek(${t}); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const check = async () => JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
    const shots = [];
    for (const t of FRAMES) {
      await seek(t);
      const file = path.join(OUT, `${NAME}-t${t.toFixed(1).padStart(4, '0')}.png`);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      shots.push(file);
      const chk = await check();
      if (!chk) { console.log(`t=${t.toFixed(1)} __annCheck missing`); failed = true; continue; }
      console.log(`t=${t.toFixed(1)} ${line(chk, page)}`);
      chk.errors.forEach((e) => console.log('   ERR ', e));
      chk.warnings.forEach((e) => console.log('   warn', e));
      if (page.errors.length) console.log('   PAGE ERRORS', page.errors.slice(0, 5));
      summary.frames++; summary.errors += chk.errors.length; summary.warnings += chk.warnings.length; summary.pageErrors = page.errors.length;
      KEYS.forEach((k) => { summary[k] += chk[k]; });
      if (bad(chk, page)) failed = true;
    }
    const sheet = path.join(OUT, `${NAME}-sheet.png`);
    await ffmpeg([...shots.flatMap((f) => ['-i', f]), '-filter_complex',
      shots.map((_, i) => `[${i}:v]scale=480:270[v${i}]`).join(';') + ';' + shots.map((_, i) => `[v${i}]`).join('')
      + `xstack=inputs=${shots.length}:layout=` + shots.map((_, i) => `${(i % 4) * 480}_${Math.floor(i / 4) * 270}`).join('|'), sheet]);
    console.log('OK', path.relative(process.cwd(), sheet));

    if (DO_VIDEO) {
      const dur = JSON.parse(await page.eval('JSON.stringify(window.__motion.dur)'));
      const n = Math.round(dur * FPS), mp4 = path.join(OUT, `${NAME}.mp4`);
      await ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4], async (stdin) => {
        for (let i = 0; i < n; i++) {
          const t = i / FPS;
          await seek(t);
          const buf = await page.png({ skipRaf: true });
          if (!stdin.write(buf)) await new Promise((r) => stdin.once('drain', r));
          const chk = await check();
          vsum.frames++;
          if (bad(chk, page)) { vsum.bad++; if (vsum.first.length < 6) vsum.first.push(`t=${t.toFixed(2)}: ${(chk && chk.errors[0]) || (chk && chk.warnings[0]) || 'counts'}`); }
        }
        stdin.end();
      });
      console.log('OK', path.relative(process.cwd(), mp4), `(${n} frames, ${FPS} fps, ${dur.toFixed(1)} s)`);
      console.log(`video frames ann-checked: ${vsum.frames}, failing ${vsum.bad}`);
      vsum.first.forEach((s) => console.log('   VID ', s));
    }
  } finally { await page.close(); }
});

console.log('SUMMARY keyframes', JSON.stringify(summary));
if (failed) { console.log('FAIL: page errors or annotation errors (see above)'); process.exitCode = 1; }
