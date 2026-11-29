#!/usr/bin/env node
// Local narration for a Fable film (Kokoro ONNX, no network). One wav per beat; one Python process synthesises
// every changed beat.
//   node tools/voice.mjs <film> [--voice af_heart] [--speed 0.9]
//   -> out/film/<film>/audio/<hash>.wav (24 kHz mono, named by hash(text, voice, speed)),
//      audio/index.json ("<shotId>.<beat>" -> { key, text, voice, speed, sec, file }), durations.json + durations.js
// Beat keys and say lines come from the real film page in headless Chrome (tools/film.mjs), not from parsing the file.
// Files are named by content, so an unchanged clause is never spoken again, even after beats move or are inserted.
// Speed: --speed, else the film's `speed`, else 0.9 (calm). Unused <hash>.wav files are removed.
// If the venv, the synth script or the model is missing: warn and exit 0; films then use estimated lengths, silent.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { ROOT, filmInfo, filmDir } from './film.mjs';

const HOME = homedir();
const PY = process.env.KOKORO_PYTHON || join(HOME, '.inkpress/venvs/kokoro/bin/python');
const SYNTH = resolve(ROOT, '../engine-s6/tools/kokoro_synth.py');
const MODEL = process.env.KOKORO_MODEL || join(HOME, '.inkpress/models/kokoro/kokoro-v1.0.onnx');
const VOICES = process.env.KOKORO_VOICES || join(HOME, '.inkpress/models/kokoro/voices-v1.0.bin');

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const film = argv.find((a, i) => !a.startsWith('--') && !['--voice', '--speed'].includes(argv[i - 1]));
if (!film || !/^[\w-]+$/.test(film) || !existsSync(join(ROOT, 'films', film + '.js'))) {
  console.error('usage: node tools/voice.mjs <film> [--voice af_heart] [--speed 0.9]   (films/<film>.js must exist)');
  process.exit(2);
}
const T0 = Date.now();
const info = await filmInfo(film);
const TM = info.timing;   /* same rule as the timeline in kernel/film.js */
const beatDur = (b, a) => (a > 0 ? a + TM.gap : b.words / TM.wps + TM.est) + (b.pause || 0);
const shotDur = (s, secs) => Math.max(s.min || TM.min, s.beats.reduce((t, b, m) => t + beatDur(b, secs[m]), 0) + TM.hold);
const voice = opt('--voice') || info.voice || 'af_heart';
const speed = +(opt('--speed') || info.speed || 0.9);
const dir = join(filmDir(film), 'audio');
mkdirSync(dir, { recursive: true });

const missing = [[PY, 'python venv'], [SYNTH, 'synth script'], [MODEL, 'model'], [VOICES, 'voices']].filter(([p]) => !existsSync(p));
if (missing.length) {
  for (const [p, what] of missing) console.log(`WARN     no ${what}: ${p}`);
  const est = info.shots.reduce((a, s) => a + shotDur(s, []), 0);
  console.log(`WARN     no local voice; films stay silent with estimated lengths (${est.toFixed(1)} s)`);
  process.exit(0);
}

let old = {};
try { old = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')); } catch {}
const known = {};   /* hash -> seconds, from earlier runs */
for (const e of Object.values(old)) if (e && e.key && e.sec > 0) known[e.key] = e.sec;
const keyOf = (text) => createHash('sha1').update(JSON.stringify([text, voice, speed])).digest('hex').slice(0, 16);
const jobs = new Map(), index = {}, beats = [];
let cached = 0;
for (const s of info.shots) for (const b of s.beats) {
  const text = String(b.say || '').trim();
  beats.push({ s, b, text });
  if (!text) continue;
  const key = keyOf(text), file = `audio/${key}.wav`;
  index[b.key] = { key, text, voice, speed, sec: 0, file };
  if (existsSync(join(dir, key + '.wav'))) { cached++; continue; }
  if (!jobs.has(key)) jobs.set(key, { text, voice, speed, lang: voice.startsWith('b') ? 'en-gb' : 'en-us', out: join(dir, key + '.wav') });
}

let synthS = 0;
if (jobs.size) {
  const t = Date.now();
  const res = await new Promise((ok) => {
    const p = spawn(PY, [SYNTH], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => ok({ code, out, err }));
    p.stdin.end(JSON.stringify({ model: MODEL, voices: VOICES, jobs: [...jobs.values()] }));
  });
  synthS = (Date.now() - t) / 1000;
  if (res.code !== 0) {
    console.log('ERROR    kokoro synth failed (' + res.code + '):\n   ' + res.err.trim().split('\n').slice(-6).join('\n   '));
    process.exit(1);
  }
}

const probe = (wav) => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { encoding: 'utf8' });
  const v = parseFloat(r.stdout);
  if (!(v > 0)) throw new Error('ffprobe could not read ' + wav);
  return v;
};
for (const e of Object.values(index)) e.sec = jobs.has(e.key) || !known[e.key] ? +probe(join(dir, e.key + '.wav')).toFixed(3) : known[e.key];
/* remove content-named wavs no beat uses any more (never other files) */
const used = new Set(Object.values(index).map((e) => e.key + '.wav'));
let pruned = 0;
for (const fn of readdirSync(dir)) if (/^[0-9a-f]{16}\.wav$/.test(fn) && !used.has(fn)) { rmSync(join(dir, fn)); pruned++; }

const durations = {}, audio = {};
let audioS = 0, filmS = 0;
for (const s of info.shots) {
  const secs = s.beats.map((b) => (index[b.key] ? index[b.key].sec : 0)), d = shotDur(s, secs); filmS += d;
  s.beats.forEach((b, m) => {
    const e = index[b.key];
    if (e) { durations[b.key] = e.sec; audio[b.key] = { file: e.file, text: e.text }; audioS += e.sec; }
    console.log(`${String(s.i + 1).padStart(2, '0')}.${b.m + 1} ${s.id.padEnd(12)} ${e ? e.sec.toFixed(2).padStart(6) + ' s voice' : '     - silent'}  beat ${beatDur(b, secs[m]).toFixed(2)} s${e && jobs.has(e.key) ? '  (new)' : ''}  "${b.say}"`);
  });
}
writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 1));
writeFileSync(join(filmDir(film), 'durations.json'), JSON.stringify(durations, null, 1));
writeFileSync(join(filmDir(film), 'durations.js'), `/* written by tools/voice.mjs: audio seconds and file per beat ("<shotId>.<beat>") */\n` +
  `window.FABLE_DURATIONS = window.FABLE_DURATIONS || {};\nwindow.FABLE_DURATIONS[${JSON.stringify(film)}] = ${JSON.stringify(durations)};\n` +
  `window.FABLE_AUDIO = window.FABLE_AUDIO || {};\nwindow.FABLE_AUDIO[${JSON.stringify(film)}] = ${JSON.stringify(audio)};\n`);
console.log(`voice ${voice} speed ${speed}: ${jobs.size} synthesised, ${cached} beats cached, ${pruned} unused removed; synth ${synthS.toFixed(1)} s, wall ${((Date.now() - T0) / 1000).toFixed(1)} s`);
console.log(`total voice ${audioS.toFixed(2)} s; film ${filmS.toFixed(2)} s (${beats.length} beats)`);
