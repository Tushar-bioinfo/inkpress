// Local narration (Kokoro ONNX, no network): one wav per beat, named by hash(text, voice, speed), so an unchanged
// clause is never spoken again, even after beats move. One Python process speaks every changed beat.
//   out/<id>/audio/<hash>.wav, audio/index.json ("<shotId>.<beat>" -> { key, text, voice, speed, sec, size, file }),
//   out/<id>/durations.json + durations.js (for the player)
// Env: KOKORO_PYTHON, KOKORO_MODEL, KOKORO_VOICES. Voice and speed come only from Fable.film({ voice, speed }).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackProc, EnvError } from './chrome.mjs';

export const DEFAULT_VOICE = 'af_heart';
export const DEFAULT_SPEED = 0.9;
class UsageError extends Error {}

const HOME = homedir();
export const VOICE = {
  python: process.env.KOKORO_PYTHON || join(HOME, '.inkpress/venvs/kokoro/bin/python'),
  synth: join(dirname(fileURLToPath(import.meta.url)), 'kokoro_synth.py'),
  model: process.env.KOKORO_MODEL || join(HOME, '.inkpress/models/kokoro/kokoro-v1.0.onnx'),
  voices: process.env.KOKORO_VOICES || join(HOME, '.inkpress/models/kokoro/voices-v1.0.bin'),
};
const ENV = { python: 'KOKORO_PYTHON', model: 'KOKORO_MODEL', voices: 'KOKORO_VOICES', synth: '' };

/* missing voice pieces: [{ what, path, env }] */
export function voiceMissing() {
  return Object.keys(VOICE).filter((k) => !existsSync(VOICE[k])).map((k) => ({ what: k, path: VOICE[k], env: ENV[k] }));
}

function validWav(p) {
  let fd;
  try {
    if (statSync(p).size <= 44) return false;
    const hdr = Buffer.alloc(12);
    fd = openSync(p, 'r');
    const n = readSync(fd, hdr, 0, 12, 0);
    return n === 12 && hdr.toString('ascii', 0, 4) === 'RIFF' && hdr.toString('ascii', 8, 12) === 'WAVE';
  } catch { return false; }
  finally { if (fd != null) try { closeSync(fd); } catch {} }
}

function tryProbe(wav) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { encoding: 'utf8' });
  const v = parseFloat(r.stdout);
  return r.status === 0 && v > 0 ? v : null;
}

function cleanStaleTemps(dir) {
  for (const fn of readdirSync(dir)) {
    const m = fn.match(/\.wav\.tmp\.(\d+)$/);
    if (!m) continue;
    let alive = false;
    try { process.kill(+m[1], 0); alive = true; } catch {}
    if (!alive) try { rmSync(join(dir, fn), { force: true }); } catch {}
  }
}

async function runSynth(jobs, voice) {
  if (!jobs.length) return;
  const res = await new Promise((ok) => {
    const p = spawn(VOICE.python, [VOICE.synth], { stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    trackProc(p);
    let err = '';
    p.stdout.on('data', () => {}); p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    p.stdin.on('error', () => {});
    p.on('error', (e) => ok({ code: -1, err: String(e.message) }));
    p.on('close', (code) => ok({ code, err }));
    p.stdin.end(JSON.stringify({ model: VOICE.model, voices: VOICE.voices, jobs }));
  });
  if (res.code !== 0) {
    const uv = res.err.match(/UNKNOWN_VOICE=([^\s]+)/);
    if (uv) throw new UsageError(`unknown voice "${uv[1] || voice}" in Fable.film | fix: set a valid Kokoro voice such as ${DEFAULT_VOICE}`);
    throw new EnvError(`kokoro synth failed (${res.code}): ${res.err.trim().split('\n').slice(-2).join(' / ')} | fix: run fable doctor`);
  }
}

/* speak every beat of info (Fable.filmInfo); returns { spoken, cached, pruned, seconds, missing } */
export async function speak(outDir, info) {
  const missing = voiceMissing();
  if (missing.length) return { missing };
  const voice = info.voice || DEFAULT_VOICE;
  const speed = +(info.speed != null ? info.speed : DEFAULT_SPEED);
  if (typeof voice !== 'string' || !voice.trim()) throw new UsageError('invalid voice in Fable.film | fix: set voice (e.g. af_heart)');
  if (!Number.isFinite(speed) || speed <= 0 || speed > 4) throw new UsageError(`invalid speed "${info.speed}" in Fable.film | fix: set speed between 0.5 and 2.0`);
  const dir = join(outDir, 'audio');
  mkdirSync(dir, { recursive: true });
  cleanStaleTemps(dir);
  let old = {};
  try { old = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')); } catch {}
  const known = {};
  for (const e of Object.values(old)) if (e && e.key && e.sec > 0 && e.size > 44) known[e.key] = { sec: e.sec, size: e.size };
  const keyOf = (text) => createHash('sha1').update(JSON.stringify([text, voice, speed])).digest('hex').slice(0, 16);
  const jobs = new Map(), index = {};
  let cached = 0;
  for (const s of info.shots) for (const b of s.beats) {
    const text = String(b.say || '').trim();
    if (!text) continue;
    const key = keyOf(text), file = `audio/${key}.wav`, wav = join(dir, key + '.wav');
    index[b.key] = { key, text, voice, speed, sec: 0, size: 0, file };
    if (validWav(wav)) { cached++; continue; }
    if (!jobs.has(key)) jobs.set(key, { text, voice, speed, lang: voice.startsWith('b') ? 'en-gb' : 'en-us', out: wav });
  }
  await runSynth([...jobs.values()], voice);

  const retry = new Map();
  let spoken = jobs.size;
  for (const e of Object.values(index)) {
    const wav = join(dir, e.key + '.wav');
    let sz = 0;
    try { sz = statSync(wav).size; } catch {}
    if (jobs.has(e.key)) {
      const v = tryProbe(wav);
      if (!(v > 0)) throw new EnvError(`ffprobe could not read ${wav} | fix: remove ${wav} and run fable voice`);
      e.sec = +v.toFixed(3); e.size = sz;
    } else if (known[e.key] && known[e.key].size === sz) {
      e.sec = known[e.key].sec; e.size = sz;
    } else {
      const v = tryProbe(wav);
      if (v > 0) { e.sec = +v.toFixed(3); e.size = sz; }
      else {
        try { rmSync(wav, { force: true }); } catch {}
        if (!retry.has(e.key)) {
          retry.set(e.key, { text: e.text, voice, speed, lang: voice.startsWith('b') ? 'en-gb' : 'en-us', out: wav });
          cached = Math.max(0, cached - 1);
        }
      }
    }
  }
  if (retry.size) {
    await runSynth([...retry.values()], voice);
    spoken += retry.size;
    for (const e of Object.values(index)) {
      if (!retry.has(e.key)) continue;
      const wav = join(dir, e.key + '.wav');
      const v = tryProbe(wav);
      if (!(v > 0)) throw new EnvError(`ffprobe could not read ${wav} | fix: check kokoro and ffmpeg installation`);
      e.sec = +v.toFixed(3); e.size = statSync(wav).size;
    }
  }
  const used = new Set(Object.values(index).map((e) => e.key + '.wav'));
  let pruned = 0;
  for (const fn of readdirSync(dir)) if (/^[0-9a-f]{16}\.wav$/.test(fn) && !used.has(fn)) { rmSync(join(dir, fn)); pruned++; }
  const durations = {}, audio = {};
  let seconds = 0;
  for (const [k, e] of Object.entries(index)) { durations[k] = e.sec; audio[k] = { file: e.file, text: e.text, voice: e.voice, speed: e.speed }; seconds += e.sec; }
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 1));
  writeFileSync(join(outDir, 'durations.json'), JSON.stringify(durations, null, 1));
  writeFileSync(join(outDir, 'durations.js'), `/* written by fable voice: audio seconds and file per beat ("<shotId>.<beat>") */\n` +
    `window.FABLE_DURATIONS = window.FABLE_DURATIONS || {};\nwindow.FABLE_DURATIONS[${JSON.stringify(info.id)}] = ${JSON.stringify(durations)};\n` +
    `window.FABLE_AUDIO = window.FABLE_AUDIO || {};\nwindow.FABLE_AUDIO[${JSON.stringify(info.id)}] = ${JSON.stringify(audio)};\n`);
  return { spoken, cached, pruned, seconds, voice, speed, beats: Object.keys(index).length };
}

/* fresh audio only: text, voice, speed match the film and wav is valid */
export function freshDurations(outDir, info) {
  const shots = Array.isArray(info) ? info : info.shots;
  const wantVoice = (!Array.isArray(info) && info.voice) || DEFAULT_VOICE;
  const wantSpeed = +(!Array.isArray(info) && info.speed != null ? info.speed : DEFAULT_SPEED);
  const ixf = join(outDir, 'audio', 'index.json'), durations = {}, files = {}, stale = [], missing = [];
  let ix = {};
  try { ix = JSON.parse(readFileSync(ixf, 'utf8')); } catch {}
  for (const s of shots) for (const b of s.beats) {
    if (!b.say) continue;
    const e = ix[b.key];
    const wav = e && e.file ? join(outDir, e.file) : null;
    if (e && e.file && e.text === b.say && e.voice === wantVoice && Number(e.speed) === wantSpeed && e.sec > 0 && validWav(wav)) {
      durations[b.key] = e.sec; files[b.key] = wav;
    } else if (e && e.file) stale.push(b.key);
    else missing.push(b.key);
  }
  return { durations, files, stale, missing };
}
