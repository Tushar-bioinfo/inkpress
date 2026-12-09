// Built-in local Kokoro ONNX voice provider (default everywhere, zero network).
// Keeps Kokoro-specific normalization (R2 standalone-A "eh", clause-acronym spelling, built-in espeak-ng respellings),
// cache key format (byte-identical to pre-provider builds so no existing Kokoro film re-voices), and Python runner.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackProc, EnvError } from '../chrome.mjs';

export const DEFAULT_VOICE = 'af_heart';
export const DEFAULT_SPEED = 0.84;
/* bump when normalizeForSpeech, splitSentences or kokoro_synth.py changes what is spoken (or how it sounds): it is part
   of every wav key, so stale audio re-speaks */
export const VOICE_VER = 4;
/* seconds of silence kokoro_synth.py puts between the trimmed (30 ms edge) sentences of one beat (raised from 0.35 s
   by +0.27 s to match the trimmed Kokoro padding so legacy multi-sentence beats keep their ~0.68 s heard gap) */
export const SENTENCE_PAUSE = 0.62;

export class UsageError extends Error {}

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

export const UNICODE_GREEK = Object.freeze({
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

/* Shared base transform: custom pronounce overrides (parked so later transforms cannot rewrite them) + Greek expansion.
   Optional middleTransform runs while custom pronounce values are still parked (used by Kokoro only). */
export function applyPronounceAndGreek(text, pronounce, middleTransform = null) {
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
  if (middleTransform) out = middleTransform(out);
  out = out.replace(PARKED_RE, (ch) => { const v = parked[ch.charCodeAt(0) - PARK0]; return v === undefined ? ch : v; });
  return out.replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim();
}

/* Kokoro-normalized text: custom pronounce + Greek + clause acronym spelling + built-in espeak-ng respellings + R2 "eh". */
export function normalizeForSpeech(text, pronounce) {
  return applyPronounceAndGreek(text, pronounce, (s) => {
    let out = spellUpperClauses(s);
    for (const [re, rep] of DEFAULT_PRONOUNCE) out = out.replace(re, rep);
    return out.replace(R2_V, 'eh').replace(R2_C, 'eh');
  });
}

/* Raw English text for external command providers: film pronounce + Greek expansion ONLY (no Kokoro espeak-ng hacks). */
export function normalizeRawForSpeech(text, pronounce) {
  return applyPronounceAndGreek(text, pronounce, null);
}

/* Kokoro voice id pattern (e.g. af_heart, bm_george) */
export function isKokoroVoiceId(v) {
  return typeof v === 'string' && /^[abefhijpz][fm]_[a-z0-9_]+$/i.test(v.trim());
}

const HOME = homedir();
const TOOLS_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const VOICE = {
  python: process.env.KOKORO_PYTHON || join(HOME, '.inkpress/venvs/kokoro/bin/python'),
  synth: join(TOOLS_DIR, 'kokoro_synth.py'),
  model: process.env.KOKORO_MODEL || join(HOME, '.inkpress/models/kokoro/kokoro-v1.0.onnx'),
  voices: process.env.KOKORO_VOICES || join(HOME, '.inkpress/models/kokoro/voices-v1.0.bin'),
};
const ENV = { python: 'KOKORO_PYTHON', model: 'KOKORO_MODEL', voices: 'KOKORO_VOICES', synth: '' };

/* missing Kokoro pieces: [{ what, path, env }] */
export function voiceMissing() {
  return Object.keys(VOICE).filter((k) => !existsSync(VOICE[k])).map((k) => ({ what: k, path: VOICE[k], env: ENV[k] }));
}

/* Kokoro cache key: byte-identical to pre-provider builds so existing Kokoro films never re-voice. */
export function kokoroKeyOf(segments, voice, speed) {
  return createHash('sha1').update(JSON.stringify([segments, voice, speed, SENTENCE_PAUSE, VOICE_VER])).digest('hex').slice(0, 16);
}

export async function runKokoroSynth(jobs, voice) {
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

export function kokoroDoctorChecks() {
  let pyOk = existsSync(VOICE.python), pyMsg = VOICE.python;
  if (pyOk) {
    const r = spawnSync(VOICE.python, ['-c', 'import kokoro_onnx, numpy'], { encoding: 'utf8', timeout: 60000 });
    if (r.status !== 0) { pyOk = false; pyMsg += ' cannot import kokoro_onnx'; }
  }
  return [
    { ok: pyOk, name: 'voice-py', msg: pyOk ? pyMsg : `${pyMsg} | fix: set KOKORO_PYTHON (a python with kokoro_onnx, numpy)` },
    { ok: existsSync(VOICE.model), name: 'model', msg: existsSync(VOICE.model) ? VOICE.model : `${VOICE.model} | fix: set KOKORO_MODEL (kokoro-v1.0.onnx)` },
    { ok: existsSync(VOICE.voices), name: 'voices', msg: existsSync(VOICE.voices) ? VOICE.voices : `${VOICE.voices} | fix: set KOKORO_VOICES (voices-v1.0.bin)` },
  ];
}
