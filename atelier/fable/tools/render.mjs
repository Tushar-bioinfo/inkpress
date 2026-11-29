#!/usr/bin/env node
// Render Fable pages to PNG with headless Chrome and print each page's lint result.
//   node tools/render.mjs plate:1 plate:2 sketch:*      (direction:page, * = 1..3)
//   node tools/render.mjs --all                         (every direction folder, pages 1..3)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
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
async function one(d, p) {
  const url = 'file://' + join(ROOT, 'page.html') + '?d=' + d + '&p=' + p, png = join(OUT, `${d}-p${p}.png`);
  const [, dom] = await Promise.all([chrome(['--screenshot=' + png, url]), chrome(['--dump-dom', url])]);
  const m = dom.match(/<script type="application\/json" id="fable-result">([\s\S]*?)<\/script>/);
  let res = { ok: false, error: 'no result block (page did not finish)', issues: [] };
  if (m) { try { res = JSON.parse(m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')); } catch (e) { res.error = 'bad result json'; } }
  return { d, p, png, ...res };
}
let jobs = [];
const argv = process.argv.slice(2);
if (argv.includes('--all')) {
  for (const d of readdirSync(join(ROOT, 'directions'))) for (const p of [1, 2, 3]) if (existsSync(join(ROOT, 'directions', d, `p${p}.js`))) jobs.push([d, p]);
} else for (const a of argv) {
  const [d, p] = a.split(':');
  if (!p || p === '*') { for (const q of [1, 2, 3]) if (existsSync(join(ROOT, 'directions', d, `p${q}.js`))) jobs.push([d, q]); }
  else jobs.push([d, p]);
}
const results = [];
const N = 4;
for (let i = 0; i < jobs.length; i += N) results.push(...await Promise.all(jobs.slice(i, i + N).map(([d, p]) => one(d, p))));
let bad = 0;
for (const r of results) {
  const tag = r.error ? 'ERROR' : r.issues.length ? `LINT ${r.issues.length}` : 'OK';
  if (tag !== 'OK') bad++;
  console.log(`${tag.padEnd(8)} ${r.d}-p${r.p}  ${r.png.replace(ROOT + '/', '')}`);
  if (r.error) console.log('   ' + r.error.split('\n').slice(0, 4).join('\n   '));
  for (const i of r.issues.slice(0, 14)) console.log('   ' + JSON.stringify(i));
}
writeFileSync(join(OUT, 'last-render.json'), JSON.stringify(results, null, 1));
process.exit(bad ? 1 : 0);
