#!/usr/bin/env node
// V4 Set 5 renderer: one headless Chrome, one page at a time.
//   node gemini-v1/v4-sets/set5-library-motion/render.mjs [01 02 03] [video]
// Page 3 is the motion page: it is loaded once and seeked (window.__seek) to each key frame; every key frame gets
// a PNG and its own annotation check, then a 4x2 contact sheet and 2x crops; with `video` the whole loop is also
// captured at 15 fps and piped straight into ffmpeg (no frame files on disk).
// Renders page 1 (bio specimens) at 1920x1080 on the oil-pastel plate, runs the annotation check,
// writes a 2x detail crop, and exits non-zero on page errors or any annotation error.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { withBrowser } from '../../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  // [file, query, zoom crop x, y, w, h]
  ['page-01-bio-assets-sheet', '?bg=pastel&pi=0.6', 180, 220, 960, 540],
  ['page-02-bio-machines', '?bg=pastel&pi=0.6', 600, 220, 960, 540],
].filter(([name]) => {
  // node render.mjs [01 02 ...]  -> only those pages (default: all)
  const want = process.argv.slice(2).filter((a) => /^\d+$/.test(a));
  return !want.length || want.some((w) => name.includes(`page-${w.padStart(2, '0')}`));
});
// extra 2x crops of the smallest bodies: [page, suffix, x, y, w, h]
const EXTRA = [
  ['page-01-bio-assets-sheet', 'zoom-receptor', 1280, 220, 560, 460],
  ['page-02-bio-machines', 'zoom-synapse', 1280, 220, 560, 460],
  ['page-02-bio-machines', 'zoom-mitosis', 100, 250, 600, 420],
];

// the motion page: key frames (scene seconds) and 2x crops taken from one of those frames
const MOTION = {
  name: 'page-03-motion', query: '?bg=pastel&pi=0.6&t=0&still=1',
  frames: [1.0, 2.7, 4.6, 6.2, 8.2, 10.6, 12.2, 14.4],
  flight: [5.6, 5.8, 6.0, 6.2, 6.4, 6.6, 6.8, 7.1],   // the dock path: 8 receptor-window crops in one 4 x 2 strip
  flightBox: [1280, 220, 560, 460],
  crops: [
    [8.2, 'zoom-dock', 1280, 220, 560, 460],      // docked ligand, ticks, phosphate
    [8.2, 'zoom-note', 1270, 200, 580, 680],      // receptor window + the binding note under it
    [10.6, 'zoom-dna-mid', 700, 250, 540, 400],   // mRNA half grown
    [12.2, 'zoom-dna', 700, 250, 540, 400],       // bubble, hybrid, full mRNA
    [2.7, 'zoom-lens', 560, 260, 900, 560],       // the lens mid-flight
  ],
  fps: 15,
};
const ARGS = process.argv.slice(2), WANT = ARGS.filter((a) => /^\d+$/.test(a));
const DO_MOTION = !WANT.length || WANT.some((w) => w.padStart(2, '0') === '03');
const DO_VIDEO = ARGS.includes('video');

function ffmpeg(args, input) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
    p.on('error', rej); p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
    if (input) input(p.stdin);
  });
}

function logCheck(label, chk, page) {
  if (chk) {
    console.log(`  ${label}annotations: texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, ungroundedPlots ${chk.ungroundedPlots} -> errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
    chk.errors.forEach((e) => console.log('   ERR ', e));
    chk.warnings.forEach((e) => console.log('   warn', e));
  } else console.log(`  ${label}annotations: __annCheck missing`);
  return page.errors.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0
    || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0 || chk.ungroundedPlots !== 0;
}

async function ready(page) {
  await page.eval(`(async function () {
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

async function crop(browser, src, file, x, y, w, h, z) {
  const W = Math.round(w * z), H = Math.round(h * z);
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;overflow:hidden}
    div{width:${W}px;height:${H}px;background:url(data:image/png;base64,${fs.readFileSync(src).toString('base64')}) -${x * z}px -${y * z}px/${1920 * z}px ${1080 * z}px no-repeat}</style><div></div>`;
  const tmp = path.join(OUT, '.crop.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: W, height: H });
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      console.log('OK', path.relative(process.cwd(), file));
    } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

let failed = false;
await withBrowser(async (browser) => {
  for (const [name, query, cx, cy, cw, ch] of PAGES) {
    const u = pathToFileURL(path.join(DIR, `${name}.html`));
    u.search = query;
    const file = path.join(OUT, `${name}.png`);
    const page = await browser.page(u, { width: 1920, height: 1080 });
    let chk = null;
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      console.log('OK', path.relative(process.cwd(), file));
      if (page.errors.length) console.log('  PAGE ERRORS', page.errors.slice(0, 5));
      if (chk) {
        console.log(`  annotations: texts ${chk.texts}, lines ${chk.lines}, areas ${chk.areas}, flatBodies ${chk.flatBodies}, flatCards ${chk.flatCards}, unpenciledHand ${chk.unpenciledHand}, ungroundedPlots ${chk.ungroundedPlots} -> errors ${chk.errors.length}, warnings ${chk.warnings.length}, pageErrors ${page.errors.length}`);
        chk.errors.forEach((e) => console.log('   ERR ', e));
        chk.warnings.forEach((e) => console.log('   warn', e));
      } else console.log('  annotations: __annCheck missing');
      if (page.errors.length > 0 || !chk || chk.texts === 0 || chk.lines === 0 || chk.errors.length > 0 || chk.warnings.length > 0 || chk.flatBodies !== 0 || chk.flatCards !== 0 || chk.unpenciledHand !== 0 || chk.ungroundedPlots !== 0) failed = true;
    } finally {
      await page.close();
    }
    await crop(browser, file, path.join(OUT, `${name}-zoom.png`), cx, cy, cw, ch, 2);
    for (const [pg, suf, ex, ey, ew, eh] of EXTRA) if (pg === name) await crop(browser, file, path.join(OUT, `${name}-${suf}.png`), ex, ey, ew, eh, 2);
  }

  if (!DO_MOTION) return;
  const u = pathToFileURL(path.join(DIR, `${MOTION.name}.html`));
  u.search = MOTION.query;
  const page = await browser.page(u, { width: 1920, height: 1080 });
  const shots = {};
  try {
    await ready(page);
    const seek = async (t) => page.eval(`(async function () { window.__seek(${t}); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    for (const t of MOTION.frames) {
      await seek(t);
      const file = path.join(OUT, `${MOTION.name}-t${t.toFixed(1).padStart(4, '0')}.png`);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      shots[t] = file;
      const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
      console.log('OK', path.relative(process.cwd(), file));
      if (page.errors.length) console.log('  PAGE ERRORS', page.errors.slice(0, 5));
      if (logCheck(`t=${t.toFixed(1)} `, chk, page)) failed = true;
    }
    // the ligand's whole path, so a mid-flight overlap can't hide between key frames
    const tmpd = fs.mkdtempSync(path.join(os.tmpdir(), 'set5-flight-')), fl = [];
    try {
      for (const t of MOTION.flight) {
        await seek(t);
        const f = path.join(tmpd, `f${fl.length}.png`); fs.writeFileSync(f, await page.png({ skipRaf: true })); fl.push(f);
        const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
        if (logCheck(`flight t=${t.toFixed(1)} `, chk, page)) failed = true;
      }
      const [bx, by, bw, bh] = MOTION.flightBox, cw = Math.round(bw * 0.75), ch = Math.round(bh * 0.75), strip = path.join(OUT, `${MOTION.name}-flight.png`);
      await ffmpeg([...fl.flatMap((f) => ['-i', f]), '-filter_complex', fl.map((_, i) => `[${i}:v]crop=${bw}:${bh}:${bx}:${by},scale=${cw}:${ch}[v${i}]`).join(';') + ';' + fl.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${fl.length}:layout=` + fl.map((_, i) => `${(i % 4) * cw}_${Math.floor(i / 4) * ch}`).join('|'), strip]);
      console.log('OK', path.relative(process.cwd(), strip));
    } finally { fs.rmSync(tmpd, { recursive: true, force: true }); }
    if (DO_VIDEO) {
      const dur = JSON.parse(await page.eval('JSON.stringify(window.__motion.dur)'));
      const n = Math.round(dur * MOTION.fps), mp4 = path.join(OUT, `${MOTION.name}.mp4`);
      await ffmpeg(['-f', 'image2pipe', '-framerate', String(MOTION.fps), '-c:v', 'png', '-i', '-', '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4], async (stdin) => {
        for (let i = 0; i < n; i++) { await seek(i / MOTION.fps); const buf = await page.png({ skipRaf: true }); if (!stdin.write(buf)) await new Promise((r) => stdin.once('drain', r)); }
        stdin.end();
      });
      console.log('OK', path.relative(process.cwd(), mp4), `(${n} frames, ${MOTION.fps} fps, ${dur.toFixed(1)} s)`);
    }
  } finally { await page.close(); }
  // contact sheet: the key frames in order, 4 x 2, each 480 x 270
  const sheet = path.join(OUT, `${MOTION.name}-sheet.png`), list = MOTION.frames.map((t) => shots[t]);
  await ffmpeg([...list.flatMap((f) => ['-i', f]), '-filter_complex', list.map((_, i) => `[${i}:v]scale=480:270[v${i}]`).join(';') + ';' + list.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${list.length}:layout=` + list.map((_, i) => `${(i % 4) * 480}_${Math.floor(i / 4) * 270}`).join('|'), sheet]);
  console.log('OK', path.relative(process.cwd(), sheet));
  for (const [t, suf, ex, ey, ew, eh] of MOTION.crops) await crop(browser, shots[t], path.join(OUT, `${MOTION.name}-${suf}.png`), ex, ey, ew, eh, 2);
});

if (failed) {
  console.log('FAIL: page errors or annotation errors (see above)');
  process.exitCode = 1;
}
