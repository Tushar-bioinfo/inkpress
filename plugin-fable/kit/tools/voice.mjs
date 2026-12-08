// Local narration (Kokoro ONNX, no network): one wav per beat, its sentences joined by SENTENCE_PAUSE s of silence,
// named by hash(sentences, voice, speed, pause, VOICE_VER), so an unchanged beat is never spoken again, even after
// beats move. One Python process speaks every changed beat.
//   out/<id>/audio/<hash>.wav, audio/index.json ("<shotId>.<beat>" -> { key, text, spokenText, segments, voice, speed, ver, sec, size, file }),
//   out/<id>/durations.json + durations.js (for the player)
// Env: KOKORO_PYTHON, KOKORO_MODEL, KOKORO_VOICES. Voice, speed and pronounce come only from Fable.film({ voice, speed, pronounce }).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackProc, EnvError } from './chrome.mjs';

export const DEFAULT_VOICE = 'af_heart';
export const DEFAULT_SPEED = 0.84;
/* bump when normalizeForSpeech, splitSentences or kokoro_synth.py changes what is spoken (or how it sounds): it is part
   of every wav key, so stale audio re-speaks */
export const VOICE_VER = 4;
/* seconds of silence kokoro_synth.py puts between the trimmed (30 ms edge) sentences of one beat (raised from 0.35 s
   by +0.27 s to match the trimmed Kokoro padding so legacy multi-sentence beats keep their ~0.68 s heard gap) */
export const SENTENCE_PAUSE = 0.62;
class UsageError extends Error {}

/* minimal built-in table; a film sets its domain acronyms with Fable.film({ pronounce }) */
const DEFAULT_PRONOUNCE = Object.freeze([
  [/\bchi-square(d)?\b/gi, 'kai-square$1'],
  [/\bchi squared\b/gi, 'kai squared'],
  [/\bPoisson\b/gi, 'pwah-sahn'],
  [/\bsoftmax\b/gi, 'soft-max'],
  [/\bReLU\b/g, 'rel-loo'],
  [/\bUMAP\b/g, 'U-map'],
  [/\bt-SNE\b/gi, 'T-snee'],
  [/\b[sS]iRNA(s)?\b/g, 'S-I RNA$1'],
]);

/* Kokoro standalone-A rules (R2, two principles): "eh" respelling keeps one espeak-ng pass so surrounding function words
   stay naturally assimilated (0 harm on 24 adversarial article controls, 0 off-target on 546 real sentences).
   V: lone "a"/"A" before a vowel-initial word (where the article would be "an") is the letter (Unicode-safe boundaries).
   C: mid-sentence capital "A" before a word (where the article would be lowercase) is the letter. */
const R2_V = /(?<![\p{L}\p{N}_])[Aa](?=\s+(?:and|or|is|are|in|on|at|of|as|into|onto|over|under|equals?|always|also|already|only)(?![\p{L}\p{N}_]))/gu;
const R2_C = /(?<![.!?:;"“”’)\]\u2026(—-]\s)(?<!^)(?<=\S\s)A(?=\s+[A-Za-z])/gu;

/* espeak-ng reads these 14 initialisms as words in clauses (comma/colon/semicolon/sentence bounded) where uppercase
   letters are at least as many as lowercase letters ("Use ATP.", "In short, use ATP.", "One number, the AUC, ...").
   Plain hyphenated forms with "eh" for A keep one espeak-ng pass. */
const SHORT_ACRONYMS = Object.freeze({
  ATP: 'eh-T-P', ADP: 'eh-D-P', AMP: 'eh-M-P',
  NAD: 'N-eh-D', FAD: 'F-eh-D', AUC: 'eh-U-C',
  ROC: 'R-O-C', VAE: 'V-eh-E', MAE: 'M-eh-E',
  IQR: 'I-Q-R', LED: 'L-E-D', EEG: 'E-E-G',
  ECG: 'E-C-G', EM: 'E-M',
});
const SHORT_ACRONYM_RE = new RegExp(`\\b(${Object.keys(SHORT_ACRONYMS).join('|')})\\b`, 'g');
function spellUpperClauses(text) {
  return text.split(/([,;:!?.]+|\s+—\s+)/).map((part, idx) => {
    if (idx % 2 === 1 || !SHORT_ACRONYM_RE.test(part)) return part;
    SHORT_ACRONYM_RE.lastIndex = 0;
    const up = (part.match(/\p{Lu}/gu) || []).length;
    const lo = (part.match(/\p{Ll}/gu) || []).length;
    return up > 0 && up >= lo ? part.replace(SHORT_ACRONYM_RE, (m) => SHORT_ACRONYMS[m]) : part;
  }).join('');
}

const UNICODE_GREEK = Object.freeze({
  'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ζ': 'zeta', 'η': 'eta', 'θ': 'theta',
  'ι': 'iota', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'ο': 'omicron', 'π': 'pi',
  'ρ': 'rho', 'σ': 'sigma', 'ς': 'sigma', 'τ': 'tau', 'υ': 'upsilon', 'φ': 'phi', 'χ': 'kai', 'ψ': 'psi', 'ω': 'omega',
  'Α': 'alpha', 'Β': 'beta', 'Γ': 'gamma', 'Δ': 'delta', 'Ε': 'epsilon', 'Ζ': 'zeta', 'Η': 'eta', 'Θ': 'theta',
  'Ι': 'iota', 'Κ': 'kappa', 'Λ': 'lambda', 'Μ': 'mu', 'Ν': 'nu', 'Ξ': 'xi', 'Ο': 'omicron', 'Π': 'pi',
  'Ρ': 'rho', 'Σ': 'sigma', 'Τ': 'tau', 'Υ': 'upsilon', 'Φ': 'phi', 'Χ': 'kai', 'Ψ': 'psi', 'Ω': 'omega',
  'µ': 'mu',   /* micro sign U+00B5, as in 5 µm */
});
const UNICODE_GREEK_RE = new RegExp(`([${Object.keys(UNICODE_GREEK).join('')}])`, 'g');
/* a custom pronounce value is parked as one private-use character (U+E000 + index), which no say text or key can hold */
const PARK0 = 0xE000;
const PARKED_RE = /[\uE000-\uF8FF]/g;
/* what a Greek letter is spaced from: a letter, a digit, another Greek letter or a parked value */
const GREEK_NEXT_RE = new RegExp(`[A-Za-z0-9\\uE000-\\uF8FF${Object.keys(UNICODE_GREEK).join('')}]`);

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/* custom pronounce first (longest key first, case-sensitive, literal value), parked behind private-use characters so
   the Greek and built-in tables cannot rewrite them; word boundaries only on ASCII word-character ends. A Greek letter
   gets a space only where it touches a letter or digit: 2σ -> 2 sigma, β-cell -> beta-cell, σ. -> sigma. */
export function normalizeForSpeech(text, pronounce) {
  let out = String(text || '').replace(PARKED_RE, '').trim();   /* private-use characters are reserved for parking */
  if (!out) return '';
  const parked = [];
  if (pronounce && typeof pronounce === 'object') {
    const keys = Object.keys(pronounce).filter((k) => String(k).trim() && typeof pronounce[k] === 'string')
      .sort((a, b) => b.trim().length - a.trim().length || (a < b ? -1 : 1));
    for (const rawKey of keys) {
      const k = String(rawKey).trim(), val = pronounce[rawKey];
      const pre = /^[A-Za-z0-9_]/.test(k) ? '\\b' : '', post = /[A-Za-z0-9_]$/.test(k) ? '\\b' : '';
      const re = new RegExp(`${pre}${escapeRe(k)}${post}`, 'g');
      out = out.replace(re, () => { parked.push(val); return String.fromCharCode(PARK0 + parked.length - 1); });
    }
  }
  out = out.replace(UNICODE_GREEK_RE, (_, ch, at, all) => (GREEK_NEXT_RE.test(all[at - 1] || '') ? ' ' : '') + UNICODE_GREEK[ch]
    + (GREEK_NEXT_RE.test(all[at + 1] || '') ? ' ' : ''));
  /* per-clause uppercase-heavy acronym spelling before DEFAULT_PRONOUNCE expands token counts */
  out = spellUpperClauses(out);
  for (const [re, rep] of DEFAULT_PRONOUNCE) out = out.replace(re, rep);
  out = out.replace(R2_V, 'eh').replace(R2_C, 'eh');
  out = out.replace(PARKED_RE, (ch) => { const v = parked[ch.charCodeAt(0) - PARK0]; return v === undefined ? ch : v; });
  return out.replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim();
}

export function countSpokenWords(text) {
  const s = String(text || '').trim();
  return s ? s.split(/[\s-]+/).filter(Boolean).length : 0;
}

/* split one beat's say into sentences: never inside decimals (63.2), capital initials (J. Smith, U.S.), common abbreviations
   (Dr., e.g., vs.) or an ellipsis; a sentence under minWords words joins its neighbour */
const ABBR = new Set(['dr', 'mr', 'mrs', 'ms', 'prof', 'st', 'vs', 'etc', 'approx', 'cf', 'e.g', 'i.e']);
const nWords = (x) => x.trim().split(/[\s-]+/).filter(Boolean).length;
export function splitSentences(text, minWords = 3) {
  const s = String(text || '').trim().replace(/\s+/g, ' '), raw = [];
  const re = /([.!?]+)(["'”’)\]]*) (?=["'“‘(\[]?(?:\p{Lu}|\p{Ll}{1,3}\p{Lu}))/gu;
  let from = 0, m;
  while ((m = re.exec(s))) {
    if (/^\.{2,}$/.test(m[1])) continue;                       // ellipsis
    if (m[1] === '.') {
      const w = (s.slice(from, m.index).match(/[\p{L}.]+$/u) || [''])[0];
      if ((w.length === 1 && /^\p{Lu}$/u.test(w)) || /^(?:\p{L}\.)+\p{L}$/u.test(w) || ABBR.has(w.toLowerCase())) continue;
    }
    const end = m.index + m[1].length + m[2].length;
    raw.push(s.slice(from, end)); from = end + 1;
  }
  if (from < s.length) raw.push(s.slice(from));
  const out = [];
  for (const seg of raw) {
    if (out.length && (nWords(seg) < minWords || nWords(out[out.length - 1]) < minWords)) out[out.length - 1] += ' ' + seg;
    else out.push(seg);
  }
  return out;
}

/* what Kokoro speaks for one beat: its sentences, each normalized; speak() and freshDurations() both use this */
export function speechSegments(say, pronounce) {
  const segments = splitSentences(say).map((seg) => normalizeForSpeech(seg, pronounce)).filter(Boolean);
  return { segments, spokenText: segments.join(' ') };
}

/* stamp of the film's pronounce table, written into durations.js so the player sees a pronounce change */
export function pronounceStamp(pronounce) {
  const p = pronounce && typeof pronounce === 'object' ? pronounce : {};
  const o = {};
  for (const k of Object.keys(p).sort()) o[k] = p[k];
  return JSON.stringify(o);
}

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
  const pronounce = info.pronounce || null;
  const keyOf = (segments) => createHash('sha1').update(JSON.stringify([segments, voice, speed, SENTENCE_PAUSE, VOICE_VER])).digest('hex').slice(0, 16);
  const lang = voice.startsWith('b') ? 'en-gb' : 'en-us';
  const jobs = new Map(), index = {};
  let cached = 0;
  for (const s of info.shots) for (const b of s.beats) {
    const text = String(b.say || '').trim();
    if (!text) continue;
    const { segments, spokenText } = speechSegments(text, pronounce);
    if (!segments.length) continue;
    const key = keyOf(segments), file = `audio/${key}.wav`, wav = join(dir, key + '.wav');
    index[b.key] = { key, text, spokenText, segments, voice, speed, ver: VOICE_VER, sec: 0, size: 0, file };
    if (validWav(wav)) { cached++; continue; }
    if (!jobs.has(key)) jobs.set(key, { segments, pause: SENTENCE_PAUSE, voice, speed, lang, out: wav });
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
          retry.set(e.key, { segments: e.segments, pause: SENTENCE_PAUSE, voice, speed, lang, out: wav });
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
  for (const [k, e] of Object.entries(index)) { durations[k] = e.sec; audio[k] = { file: e.file, text: e.text, spokenText: e.spokenText, voice: e.voice, speed: e.speed, ver: e.ver }; seconds += e.sec; }
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 1));
  writeFileSync(join(outDir, 'durations.json'), JSON.stringify(durations, null, 1));
  writeFileSync(join(outDir, 'durations.js'), `/* written by fable voice: audio seconds and file per beat ("<shotId>.<beat>") */\n` +
    `window.FABLE_DURATIONS = window.FABLE_DURATIONS || {};\nwindow.FABLE_DURATIONS[${JSON.stringify(info.id)}] = ${JSON.stringify(durations)};\n` +
    `window.FABLE_AUDIO = window.FABLE_AUDIO || {};\nwindow.FABLE_AUDIO[${JSON.stringify(info.id)}] = ${JSON.stringify(audio)};\n` +
    `window.FABLE_PRONOUNCE = window.FABLE_PRONOUNCE || {};\nwindow.FABLE_PRONOUNCE[${JSON.stringify(info.id)}] = ${JSON.stringify(pronounceStamp(pronounce))};\n`);
  return { spoken, cached, pruned, seconds, voice, speed, beats: Object.keys(index).length };
}

/* fresh audio only: text, sentence split, pronunciation, voice, speed and VOICE_VER match the film and wav is valid */
export function freshDurations(outDir, info) {
  const shots = Array.isArray(info) ? info : info.shots;
  const wantVoice = (!Array.isArray(info) && info.voice) || DEFAULT_VOICE;
  const wantSpeed = +(!Array.isArray(info) && info.speed != null ? info.speed : DEFAULT_SPEED);
  const pronounce = !Array.isArray(info) ? (info.pronounce || null) : null;
  const ixf = join(outDir, 'audio', 'index.json'), durations = {}, files = {}, stale = [], missing = [];
  let ix = {};
  try { ix = JSON.parse(readFileSync(ixf, 'utf8')); } catch {}
  for (const s of shots) for (const b of s.beats) {
    if (!b.say) continue;
    const e = ix[b.key];
    const wav = e && e.file ? join(outDir, e.file) : null;
    const wantSpoken = speechSegments(b.say, pronounce).spokenText;
    const spokenOk = e && e.ver === VOICE_VER && e.spokenText === wantSpoken;
    if (e && e.file && e.text === b.say && spokenOk && e.voice === wantVoice && Number(e.speed) === wantSpeed && e.sec > 0 && validWav(wav)) {
      durations[b.key] = e.sec; files[b.key] = wav;
    } else if (e && e.file) stale.push(b.key);
    else missing.push(b.key);
  }
  return { durations, files, stale, missing };
}
