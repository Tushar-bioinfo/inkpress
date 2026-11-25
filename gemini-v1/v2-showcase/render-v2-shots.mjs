#!/usr/bin/env node
// Strictly-serialized single-browser renderer for Inkpress V2 golden sheets, mute tests, and 3 showcases.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../../tools/chrome.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SHOWCASE_DIR = path.join(ROOT, 'gemini-v1', 'v2-showcase');
const OUT_DIR = path.join(SHOWCASE_DIR, 'shots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const COMPS = [
  'rocLinked',
  'bayesPopulation',
  'convWindow',
  'tissueSpecimen',
  'basisWarp',
  'attentionGeometry',
  'toggleSwitch',
  'phasePortrait',
];

const SHOWCASES = [
  { id: 'showcase-a-screening', file: 'showcase-a-screening.html', dur: 36, keyT: 22.0 },
  { id: 'showcase-b-pathology', file: 'showcase-b-pathology.html', dur: 30, keyT: 18.0, mapsT: 26.5 },
  { id: 'showcase-c-conv-reuse', file: 'showcase-c-conv-reuse.html', dur: 30, keyT: 18.5, mapsT: 26.5 },
];

const report = { golden: [], showcases: [], errors: [] };

async function waitReady(page) {
  await page.eval(`(async function () {
    if (window.__ink && window.__ink.ready) await window.__ink.ready;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  })()`);
}

async function renderContactSheet(browser, frames, outFile, bgHex, fgHex) {
  const cols = 3;
  const rows = 2;
  const tw = 616;
  const th = 346;
  const gap = 16;
  const pad = 20;
  const labelH = 28;
  const width = pad * 2 + cols * tw + (cols - 1) * gap;
  const height = pad * 2 + rows * (th + labelH) + (rows - 1) * gap;

  const cards = frames.map((f) => {
    const b64 = fs.readFileSync(f.file).toString('base64');
    return `<div class="c"><img src="data:image/png;base64,${b64}"><div class="l">${f.label}</div></div>`;
  }).join('');

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;background:${bgHex};color:${fgHex};font:700 15px/1 ui-monospace,monospace;}
    .g{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${pad}px;}
    .c{display:flex;flex-direction:column;gap:6px;}
    .c img{width:${tw}px;height:${th}px;border:1.5px solid ${fgHex};display:block;}
    .l{height:${labelH - 6}px;letter-spacing:0.04em;}
  </style></head><body><div class="g">${cards}</div><script>
    window.__ink = { ready: Promise.all(Array.from(document.images).map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r; }))).then(() => true) };
  </script></body></html>`;

  const tmpHtml = path.join('/tmp', `v2-sheet-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf8');
  try {
    const page = await browser.page(pathToFileURL(tmpHtml), { width, height });
    try {
      await waitReady(page);
      const buf = await page.png({ skipRaf: true });
      fs.writeFileSync(outFile, buf);
    } finally {
      await page.close();
    }
  } finally {
    try { fs.unlinkSync(tmpHtml); } catch {}
  }
}

await withBrowser(async (browser) => {
  // 1. Render all 8 flagship golden sheets (rose grid, night grid, rose mute)
  for (const comp of COMPS) {
    for (const [pal, mode, suffix] of [
      ['rose', 'grid', 'grid-rose'],
      ['night', 'grid', 'grid-night'],
      ['rose', 'mute', 'mute-rose'],
    ]) {
      const u = pathToFileURL(path.join(SHOWCASE_DIR, 'golden-sheet.html'));
      u.search = new URLSearchParams({ comp, pal, mode, ui: '0' }).toString();
      const page = await browser.page(u, { width: 1920, height: 1080 });
      try {
        await waitReady(page);
        const errs = [...page.errors];
        const outPath = path.join(OUT_DIR, `golden-${comp}-${suffix}.png`);
        const buf = await page.png({ skipRaf: true });
        fs.writeFileSync(outPath, buf);
        report.golden.push({ comp, pal, mode, file: path.relative(ROOT, outPath), bytes: buf.length, errors: errs });
        if (errs.length) report.errors.push({ target: `${comp}-${suffix}`, errs });
        console.log(`OK golden ${comp} ${suffix} (${buf.length} B, errs=${errs.length})`);
      } finally {
        await page.close();
      }
    }
  }

  // 1b. Extra state-verified mute golden sheets (Opus Wave 3 Task #17)
  for (const [comp, state, outName] of [
    ['convWindow', 'done', 'golden-convWindow-done-mute.png'],
    ['basisWarp', 'flip', 'golden-basisWarp-flip-mute.png'],
  ]) {
    const u = pathToFileURL(path.join(SHOWCASE_DIR, 'golden-sheet.html'));
    u.search = new URLSearchParams({ comp, pal: 'rose', mode: 'mute', state, ui: '0' }).toString();
    const page = await browser.page(u, { width: 1920, height: 1080 });
    try {
      await waitReady(page);
      const errs = [...page.errors];
      const outPath = path.join(OUT_DIR, outName);
      const buf = await page.png({ skipRaf: true });
      fs.writeFileSync(outPath, buf);
      report.golden.push({ comp, pal: 'rose', mode: 'mute', state, file: path.relative(ROOT, outPath), bytes: buf.length, errors: errs });
      if (errs.length) report.errors.push({ target: outName, errs });
      console.log(`OK golden ${outName} (${buf.length} B, errs=${errs.length})`);
    } finally {
      await page.close();
    }
  }

  // 2. Render all 3 showcases: 6-frame rose contact sheet + full-res rose & night keyframes
  for (const sc of SHOWCASES) {
    const frames = [];
    const uRose = pathToFileURL(path.join(SHOWCASE_DIR, sc.file));
    uRose.search = new URLSearchParams({ pal: 'rose', t: '0', ui: '0' }).toString();
    const page = await browser.page(uRose, { width: 1920, height: 1080 });
    let roseErrs = [];
    try {
      await waitReady(page);
      const dur = await page.eval('(window.__ink && window.__ink.dur) || ' + sc.dur);
      const times = [0.06, 0.24, 0.42, 0.60, 0.78, 0.94].map((f) => Number((dur * f).toFixed(2)));
      for (let i = 0; i < times.length; i++) {
        const tt = times[i];
        await page.eval(`(window.__ink && window.__ink.seek(${tt}), new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`);
        const fPath = path.join(OUT_DIR, `${sc.id}-f${i + 1}.png`);
        const buf = await page.png({ skipRaf: true });
        fs.writeFileSync(fPath, buf);
        frames.push({ file: fPath, label: `#${i + 1}  t=${tt.toFixed(1)}s / ${dur.toFixed(0)}s` });
      }
      // Full-res rose keyframe
      const keyT = Math.min(dur - 0.5, sc.keyT);
      await page.eval(`(window.__ink && window.__ink.seek(${keyT}), new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`);
      const roseKeyPath = path.join(OUT_DIR, `${sc.id}-key-rose.png`);
      const roseKeyBuf = await page.png({ skipRaf: true });
      fs.writeFileSync(roseKeyPath, roseKeyBuf);

      // Extra Showcase B / C completed-maps rose keyframe
      if (sc.mapsT != null) {
        const mapsT = Math.min(dur - 0.5, sc.mapsT);
        await page.eval(`(window.__ink && window.__ink.seek(${mapsT}), new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`);
        const mapsKeyPath = path.join(OUT_DIR, `${sc.id}-maps-rose.png`);
        const mapsBuf = await page.png({ skipRaf: true });
        fs.writeFileSync(mapsKeyPath, mapsBuf);
        console.log(`OK showcase ${sc.id} maps-rose at t=${mapsT}s (${mapsBuf.length} B)`);
      }

      roseErrs = [...page.errors];
      if (roseErrs.length) report.errors.push({ target: `${sc.id}-rose`, errs: roseErrs });
      console.log(`OK showcase ${sc.id} rose 6 frames + keyframe (${roseKeyBuf.length} B, errs=${roseErrs.length})`);
    } finally {
      await page.close();
    }

    const sheetPath = path.join(OUT_DIR, `${sc.id}-sheet-rose.png`);
    await renderContactSheet(browser, frames, sheetPath, '#F4ECDD', '#2B1A4F');
    for (const f of frames) { try { fs.unlinkSync(f.file); } catch {} }

    // Full-res night keyframe
    const uNight = pathToFileURL(path.join(SHOWCASE_DIR, sc.file));
    uNight.search = new URLSearchParams({ pal: 'night', t: String(sc.keyT), ui: '0' }).toString();
    const pageN = await browser.page(uNight, { width: 1920, height: 1080 });
    let nightErrs = [];
    try {
      await waitReady(pageN);
      const durN = await pageN.eval('(window.__ink && window.__ink.dur) || ' + sc.dur);
      const keyTN = Math.min(durN - 0.5, sc.keyT);
      await pageN.eval(`(window.__ink && window.__ink.seek(${keyTN}), new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`);
      const nightKeyPath = path.join(OUT_DIR, `${sc.id}-key-night.png`);
      const nightKeyBuf = await pageN.png({ skipRaf: true });
      fs.writeFileSync(nightKeyPath, nightKeyBuf);
      nightErrs = [...pageN.errors];
      if (nightErrs.length) report.errors.push({ target: `${sc.id}-night`, errs: nightErrs });
      console.log(`OK showcase ${sc.id} night keyframe (${nightKeyBuf.length} B, errs=${nightErrs.length})`);
    } finally {
      await pageN.close();
    }

    report.showcases.push({
      id: sc.id,
      sheetRose: path.relative(ROOT, sheetPath),
      keyRose: path.relative(ROOT, path.join(OUT_DIR, `${sc.id}-key-rose.png`)),
      keyNight: path.relative(ROOT, path.join(OUT_DIR, `${sc.id}-key-night.png`)),
      roseErrs,
      nightErrs,
    });
  }
});

fs.writeFileSync(path.join(OUT_DIR, 'render-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`DONE: ${report.golden.length} golden PNGs, ${report.showcases.length} showcases, ${report.errors.length} error groups`);
if (report.errors.length) process.exit(1);
