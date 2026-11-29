#!/usr/bin/env node
// Render every step of a Fable lesson to PNG with headless Chrome and print each step's lint result.
//   node tools/render-lesson.mjs <lesson>[:<theme>] [--steps 1,3] [--v 0.9] [--sheet]
//   -> out/lesson-<lesson>-<theme>-s<n>.png   (+ out/_sheet-lesson-<lesson>-<theme>.png with --sheet, 4 columns)
// Theme defaults to press; the player falls back to plate when the press theme file is missing.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = join(ROOT, 'out');
mkdirSync(OUT, { recursive: true });

function chrome(args) {
  return new Promise((res) => {
    const ud = mkdtempSync(join(process.env.FABLE_TMP || tmpdir(), 'fable-chrome-'));
    const p = spawn(CHROME, ['--headless=new', '--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + ud,
      '--window-size=1920,1080', '--hide-scrollbars', '--force-device-scale-factor=1', '--mute-audio', '--allow-file-access-from-files',
      '--run-all-compositor-stages-before-draw', '--virtual-time-budget=6000', ...args], { stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = ''; p.stdout.on('data', (d) => (buf += d));
    p.on('close', () => { try { rmSync(ud, { recursive: true, force: true }); } catch {} res(buf); });
  });
}
function parse(dom) {
  const m = dom.match(/<script type="application\/json" id="fable-result">([\s\S]*?)<\/script>/);
  if (!m) return { ok: false, error: 'no result block (page did not finish)', issues: [] };
  try { return JSON.parse(m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')); } catch { return { ok: false, error: 'bad result json', issues: [] }; }
}
const url = (l, t, s, v) => 'file://' + join(ROOT, 'lesson.html') + `?l=${l}&t=${t}&s=${s}&shot=1` + (v != null ? `&v=${v}` : '');

const argv = process.argv.slice(2);
const target = argv.find((a, i) => !a.startsWith('--') && !['--steps', '--v'].includes(argv[i - 1]));
if (!target) { console.error('usage: node tools/render-lesson.mjs <lesson>[:<theme>] [--steps 1,3] [--v x] [--sheet]'); process.exit(2); }
const [lesson, want = 'press'] = target.split(':');
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const v = opt('--v');
if (!existsSync(join(ROOT, 'lessons', lesson + '.js'))) { console.error('no file lessons/' + lesson + '.js'); process.exit(2); }

/* probe step 1 for the step count and the theme the player actually used */
const probe = parse(await chrome(['--dump-dom', url(lesson, want, 1, v)]));
if (probe.error || !probe.n) { console.log('ERROR    probe ' + lesson + ':' + want + '\n   ' + String(probe.error).split('\n').slice(0, 4).join('\n   ')); process.exit(1); }
const theme = probe.theme;
if (theme !== want) console.log(`note: theme "${want}" not found, the player used "${theme}"`);
let steps = opt('--steps') ? opt('--steps').split(',').map(Number).filter((s) => s >= 1 && s <= probe.n) : Array.from({ length: probe.n }, (_, i) => i + 1);

async function one(s) {
  const png = join(OUT, `lesson-${lesson}-${theme}-s${s}.png`), u = url(lesson, theme, s, v);
  const [, dom] = await Promise.all([chrome(['--screenshot=' + png, u]), chrome(['--dump-dom', u])]);
  return { s, png, ...parse(dom) };
}
const results = [], N = 4;
for (let i = 0; i < steps.length; i += N) results.push(...await Promise.all(steps.slice(i, i + N).map(one)));
let bad = 0;
for (const r of results) {
  const tag = r.error ? 'ERROR' : !r.ok ? 'ERROR' : r.issues.length ? `LINT ${r.issues.length}` : 'OK';
  if (tag !== 'OK') bad++;
  console.log(`${tag.padEnd(8)} ${lesson}:${theme} s${r.s}/${probe.n}  ${r.png.replace(ROOT + '/', '')}`);
  if (r.error) console.log('   ' + String(r.error).split('\n').slice(0, 4).join('\n   '));
  for (const i of (r.issues || []).slice(0, 14)) console.log('   ' + JSON.stringify(i));
}
writeFileSync(join(OUT, 'last-render-lesson.json'), JSON.stringify(results, null, 1));
if (argv.includes('--sheet')) {
  const sheet = join(OUT, `_sheet-lesson-${lesson}-${theme}.png`);
  await new Promise((res) => {
    const p = spawn('python3', [join(ROOT, 'tools', 'sheet.py'), sheet, '4', ...results.map((r) => r.png)], { stdio: 'inherit' });
    p.on('close', (c) => { if (c) bad++; res(); });
  });
}
process.exit(bad ? 1 : 0);
