// Stills of a lesson, many states from ONE page load: each shot drives window.__lesson in place (seek / goBeat / show),
// checks the page really shows that state, then captures. Chrome loads the page once per run, never once per shot.
//   node lesson/shots.mjs <lesson> <look> <pal> <outDir> [--beats 1,4,8] [--at 0.5,0.98|pause|mid] [--mode play|step|class]
//                         [--states bar,nobar,notes,thinkoff] [--size 1920x1080]
// --at pause = the think stop of each beat that has one (question shown, answer hidden).
// --mode step   = lesson.html step player (V4 chrome: #say, #bar); --states adds chrome states shot once each at the first picked beat.
// --mode class  = the Class reading mode (engine/class-shell): one shot per reading step (think stops shot unanswered, then answered).
// Exit 1 on console errors or on any shot whose checked state does not match what was asked.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv.slice(2).some((a) => a === '-h' || a === '--help')) {
  console.log('usage: node lesson/shots.mjs <lesson> [look] [pal] [outDir] [--beats 1,4] [--at 0.5,0.98|pause|mid] [--mode play|step|class] [--states bar,nobar,notes,thinkoff] [--size WxH]');
  process.exit(0);
}
const [lesson = 'dense-layer', look = 'plate', pal = 'rose', outDir = 'out/lesson-pilot', ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
const pick = opt('--beats') ? opt('--beats').split(',').map(Number) : null;
const fracs = (opt('--at') || '0.995').split(',').map((f) => (f === 'pause' || f === 'mid' ? f : Number(f)));
const mode = opt('--mode') || 'play';
const states = (opt('--states') || '').split(',').filter(Boolean);
const [W, H] = (opt('--size') || (mode === 'class' ? '1600x1000' : '1920x1080')).split('x').map(Number);
if (!['play', 'step', 'class'].includes(mode)) { console.error(`--mode must be play, step or class, got ${mode}`); process.exit(2); }
const outAbs = path.resolve(process.cwd(), outDir);
fs.mkdirSync(outAbs, { recursive: true });

const FRAME = 'new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))';
const bad = [];
const save = async (page, name, note) => {
  fs.writeFileSync(path.join(outAbs, name), await page.png({ skipRaf: true }));
  console.log(`${note} -> ${name}`);
};
// one inline check per shot: the asked state against what the page reports
const verify = (what, got, want) => {
  const miss = Object.entries(want).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${k}=${JSON.stringify(got[k])} (want ${JSON.stringify(v)})`);
  if (miss.length) { bad.push(`${what}: ${miss.join(', ')}`); console.log(`  STATE MISMATCH ${what}: ${miss.join(', ')}`); }
  return !miss.length;
};

async function classUrl() {
  // the class page is a build (engine/class-shell inlined), written once to a temp file
  const { buildClassHtml } = await import('../cli/lesson.mjs');
  const { loadLessonInput } = await import('../cli/lesson-lint.mjs');
  const file = ['lessons', 'examples/lessons'].flatMap((d) => [`${d}/${lesson}.js`, `${d}/${lesson}.json`]).map((f) => path.join(root, f)).find((f) => fs.existsSync(f))
    || (fs.existsSync(lesson) ? path.resolve(lesson) : null);
  if (!file) throw new Error(`lesson ${lesson} not found under lessons/ or examples/lessons/`);
  const loaded = loadLessonInput(file);
  if (!loaded.ok) throw new Error(`${loaded.field}: ${loaded.msg}`);
  const tmp = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'ink-class-')), `${loaded.spec.id}-class.html`);
  fs.writeFileSync(tmp, buildClassHtml({ spec: loaded.spec, jsSrc: loaded.jsSrc, look, pal }), 'utf8');
  const u = pathToFileURL(tmp); u.search = new URLSearchParams({ still: '1' }).toString();
  return { u, id: loaded.spec.id };
}

await withBrowser(async (browser) => {
  let u, id = lesson;
  if (mode === 'class') ({ u, id } = await classUrl());
  else { u = pathToFileURL(path.join(root, 'lesson.html')); u.search = new URLSearchParams({ lesson, look, pal, mode, t: '0' }).toString(); }
  const page = await browser.page(u, { width: W, height: H });
  let shots = 0;

  if (mode === 'class') {
    const steps = await page.eval('window.__lesson.STEPS.map(s => ({ id: s.id, fig: s.fig, hold: !!s.hold, think: !!s.think }))');
    console.log(`class: ${steps.length} reading steps`);
    for (const s of steps) {
      if (pick && !pick.includes(s.fig)) continue;
      await page.eval(`window.__lesson.show(${JSON.stringify(s.id)})`);
      const st = await page.eval('({ active: window.__lesson.active, step: window.__lesson.ST.step, paused: window.__lesson.ST.paused })');
      verify(s.id, st, { active: s.id, step: s.fig, paused: s.hold });
      await save(page, `${id}_class_${s.id}.png`, `${s.id} move ${s.fig}${s.hold ? ' (think, answer hidden)' : ''}`); shots++;
      if (s.think) {
        await page.eval(`(window.__lesson.class.reveal(${JSON.stringify(s.id)}), ${FRAME})`);
        const st2 = await page.eval(`({ paused: window.__lesson.ST.paused, open: document.querySelector('.st[data-id="${s.id}"]').classList.contains('open') })`);
        verify(`${s.id} answered`, st2, { paused: false, open: true });
        await save(page, `${id}_class_${s.id}_answer.png`, `${s.id} answered`); shots++;
      }
    }
  } else {
    const beats = await page.eval('window.__lesson.beats');
    console.log(`dur ${(beats[beats.length - 1].t1).toFixed(1)} s, ${beats.length} beats`);
    const warn = await page.eval('window.__lesson.warnings');
    if (warn.length) console.log('layout warnings:\n  ' + warn.join('\n  '));
    const hasState = await page.eval('typeof window.__lesson.state === "function"');
    for (let k = 0; k < beats.length; k++) {
      if (pick && !pick.includes(k + 1)) continue;
      for (const f of fracs) {
        const b = beats[k];
        if (f === 'pause' && !(b.pauses || []).length) continue;
        if (f === 'mid' && b.mid == null) continue;
        const tt = f === 'pause' ? b.pauses[0] - 1e-4 : f === 'mid' ? b.mid : b.t0 + (b.t1 - b.t0) * f;
        await page.eval(`(window.__lesson.seek ? window.__lesson.seek(${tt}) : (window.__lesson.show(${tt}), ${FRAME}))`);
        if (hasState) {
          const st = await page.eval('window.__lesson.state()');
          const want = { beat: k };
          if (mode === 'step' && f === 'pause') want.atStop = true;
          verify(`b${k + 1}@${typeof f === 'number' ? f : f}`, st, want);
        }
        const name = `${lesson}_${look}_${pal}_b${k + 1}${mode === 'step' ? '_step' : ''}${f === 'pause' ? '_think' : f === 'mid' ? '_mid' : fracs.length > 1 ? '_' + Math.round(f * 100) : ''}.png`;
        await save(page, name, `b${k + 1} ${b.name} t=${tt.toFixed(1)}`); shots++;
      }
    }
    // chrome states (step player only), each set in place, checked, shot, then put back
    if (mode === 'step' && states.length) {
      const k0 = (pick ? pick[0] : 1) - 1, b = beats[Math.max(0, Math.min(beats.length - 1, k0))];
      const tt = b.t0 + (b.t1 - b.t0) * 0.995;
      const SET = {
        bar: ['window.__lesson.setBar(true)', { bar: true }],
        nobar: ['window.__lesson.setBar(false)', { bar: false }],
        notes: ['window.__lesson.setNotes(true)', { notes: true }],
        thinkoff: ['window.__lesson.setThink(false)', { think: false }],
      };
      const UNDO = { nobar: 'window.__lesson.setBar(true)', notes: 'window.__lesson.setNotes(false)', thinkoff: 'window.__lesson.setThink(true)' };
      for (const s of states) {
        if (!SET[s]) { bad.push(`unknown state ${s}`); continue; }
        await page.eval(`(${SET[s][0]}, window.__lesson.seek(${tt}))`);
        verify(`state ${s}`, await page.eval('window.__lesson.state()'), SET[s][1]);
        await save(page, `${lesson}_${look}_${pal}_b${k0 + 1}_step_${s}.png`, `state ${s}`); shots++;
        if (UNDO[s]) await page.eval(`(${UNDO[s]}, ${FRAME})`);
      }
    }
  }
  console.log(`${shots} shots from one page load`);
  if (page.errors.length) { console.error('ERRORS:\n' + page.errors.join('\n')); process.exitCode = 1; }
  else console.log('no console errors');
  if (bad.length) { console.error(`STATE CHECKS FAILED (${bad.length}):\n  ` + bad.join('\n  ')); process.exitCode = 1; }
  else console.log('all shot states verified');
});
