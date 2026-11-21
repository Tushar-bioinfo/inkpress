// Stills of a lesson at the end of each beat (or at given fractions of each beat), plus console errors.
// node lesson/shots.mjs <lesson> <look> <pal> <outDir> [--beats 1,4,8] [--at 0.5,0.98|pause] [--mode step]
// --at pause = the think stop of each beat that has one (question shown, answer hidden).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [lesson = 'dense-layer', look = 'plate', pal = 'rose', outDir = 'out/lesson-pilot', ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
const pick = opt('--beats') ? opt('--beats').split(',').map(Number) : null;
const fracs = (opt('--at') || '0.995').split(',').map((f) => (f === 'pause' || f === 'mid' ? f : Number(f)));
const mode = opt('--mode') || 'play';
fs.mkdirSync(path.resolve(root, outDir), { recursive: true });

await withBrowser(async (browser) => {
  const u = pathToFileURL(path.join(root, 'lesson.html'));
  u.search = new URLSearchParams({ lesson, look, pal, mode, t: '0' }).toString();
  const page = await browser.page(u);
  const beats = await page.eval('window.__lesson.beats');
  console.log(`dur ${(beats[beats.length - 1].t1).toFixed(1)} s, ${beats.length} beats`);
  const warn = await page.eval('window.__lesson.warnings');
  if (warn.length) console.log('layout warnings:\n  ' + warn.join('\n  '));
  for (let k = 0; k < beats.length; k++) {
    if (pick && !pick.includes(k + 1)) continue;
    for (const f of fracs) {
      const b = beats[k];
      if (f === 'pause' && !(b.pauses || []).length) continue;
      if (f === 'mid' && b.mid == null) continue;
      const tt = f === 'pause' ? b.pauses[0] - 1e-4 : f === 'mid' ? b.mid : b.t0 + (b.t1 - b.t0) * f;
      await page.eval(`(window.__lesson.show(${tt}), new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`);
      const name = `${lesson}_${look}_${pal}_b${k + 1}${f === 'pause' ? '_think' : f === 'mid' ? '_mid' : fracs.length > 1 ? '_' + Math.round(f * 100) : ''}.png`;
      fs.writeFileSync(path.resolve(root, outDir, name), await page.png());
      console.log(`b${k + 1} ${b.name} t=${tt.toFixed(1)} -> ${name}`);
    }
  }
  if (page.errors.length) { console.error('ERRORS:\n' + page.errors.join('\n')); process.exitCode = 1; }
  else console.log('no console errors');
});
