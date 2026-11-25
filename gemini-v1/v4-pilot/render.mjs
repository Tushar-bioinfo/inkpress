#!/usr/bin/env node
// V4 pilot renderer: one headless Chrome, pages strictly one after another.
//   node gemini-v1/v4-pilot/render.mjs [bg] [fill]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../tools/chrome.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const want = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['bg', 'fill']);
const T = process.env.PILOT_T || '5.5';
const BG_MODES = [
  ['knockout', 'NOW · opaque plate'],
  ['fade-m', 'FADE · medium'],
  ['fade-h', 'FADE · high'],
  ['haze-m', 'HAZE · medium blur'],
  ['haze-h', 'HAZE · high blur'],
  ['wash', 'WASH · tint band'],
];

async function ready(page) {
  await page.eval(`(async function () {
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

async function shot(browser, url, file) {
  const page = await browser.page(url, { width: 1920, height: 1080 });
  try {
    await ready(page);
    fs.writeFileSync(file, await page.png({ skipRaf: true }));
    if (page.errors.length) console.log('PAGE ERRORS', path.basename(file), page.errors.slice(0, 3));
    console.log('OK', path.relative(process.cwd(), file));
  } finally {
    await page.close();
  }
}

async function sheet(browser, frames, file) {
  const tw = 940, th = 529, gap = 14, pad = 18, lh = 34;
  const w = pad * 2 + tw * 2 + gap, h = pad * 2 + Math.ceil(frames.length / 2) * (th + lh + gap);
  const cards = frames.map((f) => `<div><div class="l">${f.label}</div><img src="data:image/png;base64,${fs.readFileSync(f.file).toString('base64')}"></div>`).join('');
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;background:#2B1A4F;color:#F4ECDD;font:700 20px/1 ui-monospace,monospace}
    .g{display:grid;grid-template-columns:repeat(2,${tw}px);gap:${gap}px;padding:${pad}px}.l{height:${lh}px;letter-spacing:.06em}
    img{width:${tw}px;height:${th}px;display:block}</style><div class="g">${cards}</div>`;
  const tmp = path.join(OUT, '.sheet.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: w, height: h });
    try {
      await ready(page);
      fs.writeFileSync(file, await page.png({ skipRaf: true }));
      console.log('OK', path.relative(process.cwd(), file));
    } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

async function crop(browser, src, file, x, y, w, h, z) {
  const W = Math.round(w * z), H = Math.round(h * z);
  const html = `<!doctype html><meta charset="utf-8"><script>window.__ink={ready:Promise.resolve(true)}</script><style>body{margin:0;overflow:hidden}
    div{width:${W}px;height:${H}px;background:url(data:image/png;base64,${fs.readFileSync(src).toString('base64')}) -${x * z}px -${y * z}px/${1920 * z}px ${1080 * z}px no-repeat}</style><div></div>`;
  const tmp = path.join(OUT, '.crop.html');
  fs.writeFileSync(tmp, html);
  try {
    const page = await browser.page(pathToFileURL(tmp), { width: W, height: H });
    try { await ready(page); fs.writeFileSync(file, await page.png({ skipRaf: true })); console.log('OK', path.relative(process.cwd(), file)); } finally { await page.close(); }
  } finally { fs.rmSync(tmp, { force: true }); }
}

await withBrowser(async (browser) => {
  if (want.has('bg')) {
    const frames = [];
    for (const [mode, label] of BG_MODES) {
      const u = pathToFileURL(path.join(DIR, 'screening-pilot.html'));
      u.search = `?pal=rose&t=${T}&ui=0&bg=${mode}&screen=${process.env.PILOT_SCREEN || 'strong'}`;
      const file = path.join(OUT, `bg-${mode}.png`);
      await shot(browser, u, file);
      frames.push({ file, label });
    }
    await sheet(browser, frames, path.join(OUT, 'bg-options-sheet.png'));
  }
  if (want.has('page')) {
    // Chosen recipe on the full page: wash band + strong screen + crayon grain + corner shadow.
    for (const t of (process.env.PILOT_TS || '5.5,37').split(',')) {
      const u = pathToFileURL(path.join(DIR, 'screening-pilot.html'));
      u.search = `?pal=rose&t=${t}&ui=0&bg=wash&screen=strong`;
      const page = await browser.page(u, { width: 1920, height: 1080 });
      try {
        await ready(page);
        const res = await page.eval('JSON.stringify(window.__risoDress({ heroDots: 0.5 }))');
        await page.eval('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
        const file = path.join(OUT, `page-wash-grain-t${t}.png`);
        fs.writeFileSync(file, await page.png({ skipRaf: true }));
        console.log('OK', path.relative(process.cwd(), file), res, page.errors.slice(0, 3));
      } finally { await page.close(); }
    }
  }
  if (want.has('assets')) {
    // Engine assets before (current plate) and after (wash band + strong screen + grain + silhouette shadow).
    const PAGES = [
      ['parts', 'parts-pilot.html', 't=2&ui=0'],
      ['bio-cells', 'tiles-bio-pilot.html', 'scene=cells&q=1&ui=0'],
      ['bio-dogma', 'tiles-bio-pilot.html', 'scene=dogma&q=1&ui=0'],
    ];
    const frames = [];
    for (const [id, file, q] of PAGES) {
      for (const after of [false, true]) {
        const u = pathToFileURL(path.join(DIR, file));
        u.search = `?pal=rose&${q}&` + (after ? 'bg=wash&screen=strong' : 'bg=knockout');
        const page = await browser.page(u, { width: 1920, height: 1080 });
        try {
          await ready(page);
          let res = '';
          if (after) {
            res = await page.eval(`JSON.stringify(window.__risoDress({ mode: 'asset' }))`);
            await page.eval('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
          }
          const out = path.join(OUT, `asset-${id}-${after ? 'after' : 'before'}.png`);
          fs.writeFileSync(out, await page.png({ skipRaf: true }));
          console.log('OK', path.relative(process.cwd(), out), res, page.errors.slice(0, 3));
          frames.push({ file: out, label: `${id.toUpperCase()} · ${after ? 'RISO DRESS' : 'NOW'}` });
        } finally { await page.close(); }
      }
    }
    await sheet(browser, frames, path.join(OUT, 'asset-before-after-sheet.png'));
  }
  if (want.has('layouts')) {
    for (const v of (process.env.LAYOUTS || 'A,B,C').split(',')) {
      const u = pathToFileURL(path.join(DIR, 'layouts.html'));
      u.search = `?v=${v}`;
      const file = path.join(OUT, `layout-${v}.png`);
      const page = await browser.page(u, { width: 1920, height: 1080 });
      try {
        await ready(page);
        fs.writeFileSync(file, await page.png({ skipRaf: true }));
        const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck ? window.__annCheck() : null)'));
        const se = await page.eval('JSON.stringify(window.__SE || null)');
        console.log('OK', path.relative(process.cwd(), file), page.errors.slice(0, 3));
        if (chk) console.log(`  annotations: ${chk.texts} texts, ${chk.lines} strokes, ${chk.areas} areas -> ${chk.errors.length} errors, ${chk.warnings.length} warnings`), chk.errors.forEach((e) => console.log('   ERR ', e)), chk.warnings.forEach((e) => console.log('   warn', e));
        if (se !== 'null') console.log('  SE model', se);
      } finally { await page.close(); }
      await crop(browser, file, path.join(OUT, `layout-${v}-zoom.png`), 900, 120, 960, 540, 2);
    }
  }
  if (want.has('pastel')) {
    // Oil-pastel page background (from the user's reference) vs the dot screen, on pages B and SE.
    const frames = [];
    const runs = (process.env.PASTEL || 'B:pastel,B:pastel-dots,SE:pastel,SE:pastel-dots').split(',').map((r) => r.split(':'));
    for (const [v, bg] of runs) {
      const u = pathToFileURL(path.join(DIR, 'layouts.html'));
      u.search = `?v=${v}&paper=grey&bg=${bg}${process.env.PI ? '&pi=' + process.env.PI : ''}`;
      const file = path.join(OUT, `pastel-${v}-${bg}.png`);
      const page = await browser.page(u, { width: 1920, height: 1080 });
      try {
        await ready(page);
        fs.writeFileSync(file, await page.png({ skipRaf: true }));
        const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck())'));
        console.log('OK', path.relative(process.cwd(), file), page.errors.slice(0, 3), `overlaps ${chk.errors.length}`);
      } finally { await page.close(); }
      frames.push({ file, label: `${v} · BG ${bg.toUpperCase()}` });
      await crop(browser, file, path.join(OUT, `pastel-${v}-${bg}-zoom.png`), 40, 40, 760, 430, 2);
    }
    await sheet(browser, frames, path.join(OUT, 'pastel-sheet.png'));
  }
  if (want.has('papers')) {
    // Sheet paper options (riso stocks) on the collage pages, plus page B for the white band.
    const frames = [];
    const runs = (process.env.PAPERS || 'grey,sage,mist').split(',').flatMap((pp) => [['SE', pp], ['C', pp]]).concat([['B', 'grey']]);
    for (const [v, pp] of runs) {
      const u = pathToFileURL(path.join(DIR, 'layouts.html'));
      u.search = `?v=${v}&paper=${pp}`;
      const file = path.join(OUT, `paper-${v}-${pp}.png`);
      const page = await browser.page(u, { width: 1920, height: 1080 });
      try {
        await ready(page);
        fs.writeFileSync(file, await page.png({ skipRaf: true }));
        const chk = JSON.parse(await page.eval('JSON.stringify(window.__annCheck())'));
        console.log('OK', path.relative(process.cwd(), file), page.errors.slice(0, 3), `overlaps ${chk.errors.length}`, chk.errors.join(' | '));
      } finally { await page.close(); }
      if (v !== 'B') { frames.push({ file, label: `${v} · PAPER ${pp.toUpperCase()}` }); await crop(browser, file, path.join(OUT, `paper-${v}-${pp}-zoom.png`), 1000, 120, 760, 430, 2); }
    }
    await sheet(browser, frames, path.join(OUT, 'paper-options-sheet.png'));
  }
  if (want.has('variants')) {
    // Pen variants on the lab plot + cell, riso plate shadow locked.
    for (const fam of ['sketch', 'brush']) {
      const u = pathToFileURL(path.join(DIR, 'pen-lab.html'));
      u.search = `?pal=rose&sheet=variants&fam=${fam}&sh=plate&pbg=${process.env.LAB_PBG || 'fine'}`;
      const file = path.join(OUT, `variants-${fam}.png`);
      await shot(browser, u, file);
      await crop(browser, file, path.join(OUT, `variants-${fam}-zoom-a.png`), 40, 200, 960, 760, 1.8);
      await crop(browser, file, path.join(OUT, `variants-${fam}-zoom-b.png`), 920, 200, 960, 760, 1.8);
    }
  }
  if (want.has('penlab')) {
    // Pen sheet (5 pens, no shadow) and two shadow sets (4 options each) drawn with one pen.
    const pen = process.env.PEN || 'sketch';
    const runs = [['pen-sheet', 'sheet=pen'], [`shadow-set1-${pen}`, `sheet=shadow&set=1&pen=${pen}`], [`shadow-set2-${pen}`, `sheet=shadow&set=2&pen=${pen}`]];
    for (const [name, q] of runs) {
      const u = pathToFileURL(path.join(DIR, 'pen-lab.html'));
      u.search = `?pal=rose&${q}`;
      await shot(browser, u, path.join(OUT, `${name}.png`));
    }
    // 2x crops so the stroke and shadow texture can be judged at real reading size.
    const crops = [
      ['pen-sheet', 'pen-zoom-a', 40, 200, 1110, 760], ['pen-sheet', 'pen-zoom-b', 770, 200, 1110, 760],
      [`shadow-set1-${pen}`, `shadow-set1-zoom-a`, 40, 200, 960, 760], [`shadow-set1-${pen}`, `shadow-set1-zoom-b`, 920, 200, 960, 760],
      [`shadow-set2-${pen}`, `shadow-set2-zoom-a`, 40, 200, 960, 760], [`shadow-set2-${pen}`, `shadow-set2-zoom-b`, 920, 200, 960, 760],
    ];
    for (const [src, name, x, y, w, h] of crops) await crop(browser, path.join(OUT, `${src}.png`), path.join(OUT, `${name}.png`), x, y, w, h, 1.8);
  }
  if (want.has('ppv')) {
    // PPV page (Screening, t=37): wash band + strong screen + grain + riso plate shadow (locked) + a hand pen.
    //   PPV_PENS=sketch:base,brush:bold   PPV_BGS=plain,fine,grid   (every pen x every bg)
    const t = process.env.PPV_T || '37';
    const pens = (process.env.PPV_PENS || 'sketch:base').split(','), bgs = (process.env.PPV_BGS || 'plain').split(',');
    const full = [], zoom = [];
    for (const pen of pens) for (const bg of bgs) {
      const u = pathToFileURL(path.join(DIR, 'screening-pilot.html'));
      u.search = `?pal=rose&t=${t}&ui=0&bg=wash&screen=strong&plotbg=${bg}`;
      const page = await browser.page(u, { width: 1920, height: 1080 });
      const tag = `${pen.replace(':', '-')}-${bg}`;
      const file = path.join(OUT, `ppv-${tag}.png`);
      try {
        await ready(page);
        const res = await page.eval(`JSON.stringify(window.__risoDress({ heroDots: 0.5, shadow: 'plate', pen: '${pen}' }))`);
        await page.eval('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
        fs.writeFileSync(file, await page.png({ skipRaf: true }));
        console.log('OK', path.relative(process.cwd(), file), res, page.errors.slice(0, 3));
      } finally { await page.close(); }
      const label = `${pen.toUpperCase()} · BG ${bg.toUpperCase()}`;
      full.push({ file, label });
      const zf = path.join(OUT, `ppv-${tag}-zoom.png`);
      await crop(browser, file, zf, 1000, 150, 540, 304, 1.6);
      zoom.push({ file: zf, label });
    }
    const name = process.env.PPV_SHEET || 'ppv';
    if (full.length > 1) { await sheet(browser, full, path.join(OUT, `${name}-sheet.png`)); await sheet(browser, zoom, path.join(OUT, `${name}-zoom-sheet.png`)); }
  }
  if (want.has('fill')) {
    await shot(browser, pathToFileURL(path.join(DIR, 'fill-lab.html')), path.join(OUT, 'fill-lab.png'));
  }
});
