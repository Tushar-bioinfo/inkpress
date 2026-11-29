import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const PAUSE_MIN_SEC = 0.1;
export const PAUSE_MAX_SEC = 8.0;
export const PAUSE_DEFAULT_SEC = 0.7;
export const PAUSE_DEFAULT_RANGE_SEC = Object.freeze({ min: 0.6, max: 0.8 });
export const PAUSE_BREATH_SEC = 1.7;
export const PAUSE_BREATH_RANGE_SEC = Object.freeze({ min: 1.5, max: 2.0 });

const DEFAULT_POINT_PAUSE_FALLBACK_SEC = 1.3;
const DEFAULT_VIDEO_STAGE_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine', 'video-stage.js');
const enginePointPauseCache = new Map();

function clampPauseSec(raw, fallback = PAUSE_DEFAULT_SEC) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.min(PAUSE_MAX_SEC, Math.max(PAUSE_MIN_SEC, n)).toFixed(4));
}

function parsePositiveFinite(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Read `Ink.video.POINT_PAUSE_SEC` (or `pointPauseSec` / `DEFAULTS.pointPauseSec`) directly from
 * `engine/video-stage.js` via a cached VM evaluation keyed by file `mtimeMs` and `size`.
 * Falls back to `1.3` only when the engine file does not yet define it.
 */
export function resolveEnginePointPauseSec(enginePath = DEFAULT_VIDEO_STAGE_PATH) {
  const absPath = path.resolve(enginePath || DEFAULT_VIDEO_STAGE_PATH);
  try {
    const stat = fs.statSync(absPath);
    const cached = enginePointPauseCache.get(absPath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      return cached.value;
    }
    const src = fs.readFileSync(absPath, 'utf8');
    const ctx = vm.createContext({
      Ink: {},
      console: { warn() {}, log() {}, error() {} },
    });
    vm.runInContext(src, ctx, { filename: absPath });
    const video = ctx.Ink && ctx.Ink.video;
    const raw = video?.POINT_PAUSE_SEC ?? video?.pointPauseSec ?? video?.DEFAULTS?.pointPauseSec;
    const parsed = parsePositiveFinite(raw);
    const value = parsed != null
      ? clampPauseSec(parsed, DEFAULT_POINT_PAUSE_FALLBACK_SEC)
      : DEFAULT_POINT_PAUSE_FALLBACK_SEC;
    enginePointPauseCache.set(absPath, { mtimeMs: stat.mtimeMs, size: stat.size, value });
    return value;
  } catch {
    return DEFAULT_POINT_PAUSE_FALLBACK_SEC;
  }
}

/**
 * Resolve point pause duration (clamped to `[PAUSE_MIN_SEC, PAUSE_MAX_SEC]`) with precedence:
 * `opts.pointPauseSec ?? episode?.pointPauseSec ?? episode?.audio?.pointPauseSec ?? Ink.video.POINT_PAUSE_SEC`.
 */
export function resolvePointPauseSec(opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const chosen = parsePositiveFinite(o.pointPauseSec)
    ?? parsePositiveFinite(o.episode?.pointPauseSec)
    ?? parsePositiveFinite(o.episode?.audio?.pointPauseSec)
    ?? resolveEnginePointPauseSec(o.enginePath);
  return clampPauseSec(chosen, DEFAULT_POINT_PAUSE_FALLBACK_SEC);
}

const PAUSE_TAG_SOURCE = '\\[\\s*pause(?:\\s+(?:(breath|short|point)|([+-]?(?:\\d+\\.?\\d*|\\.\\d+))\\s*(?:secs?|s)?))?\\s*\\]';

function makePauseRe() {
  return new RegExp(PAUSE_TAG_SOURCE, 'gi');
}

/** Format an inline `[pause Xs]` tag (`0.7s` short, `'breath'` -> `1.7s`, `'point'` -> resolved `pointPauseSec`, clamped to `[0.1, 8.0]`). */
export function formatPauseTag(sec = PAUSE_DEFAULT_SEC, opts = {}) {
  if (typeof sec === 'string') {
    const token = sec.trim().toLowerCase();
    if (token === 'breath') return `[pause ${PAUSE_BREATH_SEC}]`;
    if (token === 'short') return `[pause ${PAUSE_DEFAULT_SEC}]`;
    if (token === 'point') return `[pause ${resolvePointPauseSec(opts)}]`;
  }
  const raw = Number(sec);
  const clamped = Number.isFinite(raw)
    ? clampPauseSec(raw, PAUSE_DEFAULT_SEC)
    : PAUSE_DEFAULT_SEC;
  return `[pause ${clamped}]`;
}

const DEFAULT_PRONOUNCE = Object.freeze([
  [/\bscRNA-seq\b/gi, 'single cell R N A seek'],
  [/\bRNA-seq\b/gi, 'R N A seek'],
  [/\bsnRNA-seq\b/gi, 'single nucleus R N A seek'],
  [/\bH&E\b/g, 'H and E'],
  [/\bReLU\b/g, 'rel-loo'],
  [/\bsoftmax\b/gi, 'soft-max'],
  [/\bPCA\b/g, 'P C A'],
  [/\bSVD\b/g, 'S V D'],
  [/\bAUC\b/g, 'A U C'],
  [/\bROC\b/g, 'R O C'],
  [/\bUMAP\b/g, 'U-map'],
  [/\bt-SNE\b/gi, 'T-snee'],
  [/\bGLM\b/g, 'G L M'],
  [/\bMLE\b/g, 'M L E'],
  [/\bDNA\b/g, 'D N A'],
  [/\bRNA\b/g, 'R N A'],
  [/\bCPU\b/g, 'C P U'],
  [/\bGPU\b/g, 'G P U'],
]);

const GREEK_WORDS = {
  alpha: 'alpha',
  beta: 'beta',
  gamma: 'gamma',
  delta: 'delta',
  epsilon: 'epsilon',
  zeta: 'zeta',
  eta: 'eta',
  theta: 'theta',
  iota: 'iota',
  kappa: 'kappa',
  lambda: 'lambda',
  mu: 'mu',
  nu: 'nu',
  xi: 'xi',
  omicron: 'omicron',
  pi: 'pi',
  rho: 'rho',
  sigma: 'sigma',
  tau: 'tau',
  upsilon: 'upsilon',
  phi: 'phi',
  chi: 'kai',
  psi: 'psi',
  omega: 'omega',
};

const UNICODE_GREEK_WORDS = {
  'α': 'alpha',
  'β': 'beta',
  'γ': 'gamma',
  'δ': 'delta',
  'ε': 'epsilon',
  'ζ': 'zeta',
  'η': 'eta',
  'θ': 'theta',
  'ι': 'iota',
  'κ': 'kappa',
  'λ': 'lambda',
  'μ': 'mu',
  'ν': 'nu',
  'ξ': 'xi',
  'ο': 'omicron',
  'π': 'pi',
  'ρ': 'rho',
  'σ': 'sigma',
  'ς': 'sigma',
  'τ': 'tau',
  'υ': 'upsilon',
  'φ': 'phi',
  'χ': 'kai',
  'ψ': 'psi',
  'ω': 'omega',
  'Α': 'alpha',
  'Β': 'beta',
  'Γ': 'gamma',
  'Δ': 'delta',
  'Ε': 'epsilon',
  'Ζ': 'zeta',
  'Η': 'eta',
  'Θ': 'theta',
  'Ι': 'iota',
  'Κ': 'kappa',
  'Λ': 'lambda',
  'Μ': 'mu',
  'Ν': 'nu',
  'Ξ': 'xi',
  'Ο': 'omicron',
  'Π': 'pi',
  'Ρ': 'rho',
  'Σ': 'sigma',
  'Τ': 'tau',
  'Υ': 'upsilon',
  'Φ': 'phi',
  'Χ': 'kai',
  'Ψ': 'psi',
  'Ω': 'omega',
};

const UNICODE_GREEK_RE = new RegExp(`([${Object.keys(UNICODE_GREEK_WORDS).join('')}])`, 'g');

/** Parse inline `[pause Xs]`, `[pause short]` (`0.7s`), `[pause point]`, and `[pause breath]` (`1.7s`) tags into ordered speech/pause segments. */
export function parsePauseSegments(text, opts = {}) {
  const src = String(text ?? '');
  if (!src.trim()) return [];
  const re = makePauseRe();
  const segs = [];
  let cachedPointSec;
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    const speech = src.slice(last, m.index).replace(/\s+/g, ' ').trim();
    if (speech) segs.push({ kind: 'speech', text: speech });
    let rawSec;
    let pauseKind;
    if (m[1]) {
      const tok = m[1].toLowerCase();
      if (tok === 'breath') {
        rawSec = PAUSE_BREATH_SEC;
      } else if (tok === 'point') {
        if (cachedPointSec === undefined) cachedPointSec = resolvePointPauseSec(opts);
        rawSec = cachedPointSec;
        pauseKind = 'point';
      } else {
        rawSec = PAUSE_DEFAULT_SEC;
      }
    } else if (m[2] !== undefined) {
      rawSec = Number(m[2]);
    } else {
      rawSec = PAUSE_DEFAULT_SEC;
    }
    if (Number.isFinite(rawSec)) {
      const sec = clampPauseSec(rawSec);
      const pauseSeg = { kind: 'pause', sec };
      if (pauseKind) pauseSeg.pauseKind = pauseKind;
      segs.push(pauseSeg);
    }
    last = m.index + m[0].length;
  }
  const tail = src.slice(last).replace(/\s+/g, ' ').trim();
  if (tail) segs.push({ kind: 'speech', text: tail });
  return segs;
}

/** Sum consecutive trailing inline pause durations after the final speech segment (0 if no speech segment). */
export function trailingPauseSecFromSegments(segments = []) {
  if (!Array.isArray(segments) || segments.length === 0) return 0;
  if (!segments.some((seg) => seg?.kind === 'speech')) return 0;
  let total = 0;
  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i];
    if (seg?.kind !== 'pause') break;
    const sec = Number(seg.sec);
    if (Number.isFinite(sec) && sec > 0) total += sec;
  }
  return Number(total.toFixed(6));
}

/** Remove `[pause ...]` tags and normalize whitespace for clean captions and transcripts (`sayPlain`). */
export function stripPauseTags(text) {
  return String(text ?? '')
    .replace(makePauseRe(), ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
}

/** Count spoken words in display-clean text (ignoring `[pause ...]` tags and standalone punctuation). */
export function countSpokenWords(text) {
  const plain = stripPauseTags(text);
  if (!plain) return 0;
  return plain
    .split(/[\s\u2014\u2013]+/)
    .filter((tok) => /[\p{L}\p{N}]/u.test(tok))
    .length;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expandLatex(s) {
  let out = String(s || '');
  out = out.replace(/\\(?:ca|cb|cc|cd|text|mathrm|mathbf|mathit|operatorname)\{([^{}]*)\}/g, '$1');
  out = out.replace(/\\hat\{([^{}]+)\}/g, '$1 hat');
  out = out.replace(/\\bar\{([^{}]+)\}/g, '$1 bar');
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, 'square root of $1');
  // One-level nested fractions first, then simple fractions.
  for (let i = 0; i < 2; i++) {
    out = out.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 over $2');
  }
  out = out.replace(/\\\|([^|]+)\\\|/g, 'norm of $1');
  out = out.replace(/\\sum\b/g, 'sum of');
  out = out.replace(/\\prod\b/g, 'product of');
  out = out.replace(/\\cdot\b/g, ' dot ');
  out = out.replace(/\\times\b/g, ' times ');
  out = out.replace(/\\approx\b/g, ' approximately ');
  out = out.replace(/\\le\b/g, ' at most ');
  out = out.replace(/\\ge\b/g, ' at least ');
  out = out.replace(/\\ne\b/g, ' not equal to ');
  out = out.replace(/\\to\b/g, ' to ');
  out = out.replace(/\\([a-zA-Z]+)\b/g, (_, name) => GREEK_WORDS[name] || GREEK_WORDS[name.toLowerCase()] || name);
  out = out.replace(/([A-Za-z0-9)])\^\{([^{}]+)\}/g, (_, base, exp) => (
    exp === '2' ? `${base} squared` : exp === '3' ? `${base} cubed` : `${base} to the ${exp}`
  ));
  out = out.replace(/([A-Za-z0-9)])\^([A-Za-z0-9-]+)/g, (_, base, exp) => (
    exp === '2' ? `${base} squared` : exp === '3' ? `${base} cubed` : `${base} to the ${exp}`
  ));
  out = out.replace(/([A-Za-z])_\{([^{}]+)\}/g, '$1 $2');
  out = out.replace(/([A-Za-z])_([A-Za-z0-9]+)/g, '$1 $2');
  out = out.replace(/[$\\{}]/g, ' ');
  return out;
}

/** Normalize prose, markdown, math/LaTeX, and bio terms for natural TTS reading. */
export function normalizeForSpeech(clauseText, pronounceMap = {}) {
  let out = String(clauseText ?? '');
  if (!out.trim()) return '';

  // Strip any inline [pause ...] tags so TTS never speaks pause syntax aloud.
  out = out.replace(makePauseRe(), ' ').replace(/[ \t]+([,.;:!?])/g, '$1');
  if (!out.trim()) return '';

  // Strip markdown formatting while keeping spoken labels and preserving math asterisks (e.g. a * b * c).
  out = out
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^\s*](?:[^*]*[^\s*])?)\*(?=[\s.,;:!?)]|$)/g, '$1$2')
    .replace(/__([^_]+)__/g, '$1');

  // Remove leftover {{placeholder}} tokens gracefully if unrendered.
  out = out.replace(/\{\{([^}]+)\}\}/g, '$1');

  // Custom user/lesson pronunciation map BEFORE LaTeX/Unicode expansion so tokens like z_i or e^z match cleanly.
  if (pronounceMap && typeof pronounceMap === 'object') {
    const entries = Object.entries(pronounceMap)
      .filter(([k, v]) => typeof k === 'string' && k.trim() && typeof v === 'string')
      .sort((a, b) => b[0].length - a[0].length);
    for (const [k, v] of entries) {
      const key = k.trim();
      const re = /^[A-Za-z0-9_-]+$/.test(key)
        ? new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(key)}(?![A-Za-z0-9_])`, 'gi')
        : new RegExp(escapeRegExp(key), 'gi');
      out = out.replace(re, v);
    }
  }

  // Expand bare Unicode math symbols alongside LaTeX and operators (strictly TTS-only).
  out = expandLatex(out)
    .replace(/([A-Za-z])\u0304/g, '$1 bar')
    .replace(/([A-Za-z])\u0302/g, '$1 hat')
    .replace(/±/g, ' plus or minus ')
    .replace(/√(\d+(?:\.\d+)?|[A-Za-z]+)/g, ' square root of $1 ')
    .replace(/√/g, ' square root of ')
    .replace(UNICODE_GREEK_RE, (_, ch) => ` ${UNICODE_GREEK_WORDS[ch] || ch} `)
    .replace(/²/g, ' squared')
    .replace(/³/g, ' cubed')
    .replace(/→|->|⇒/g, ' to ')
    .replace(/≤|<=/g, ' at most ')
    .replace(/≥|>=/g, ' at least ')
    .replace(/≠|!=/g, ' not equal to ')
    .replace(/≈/g, ' approximately ')
    .replace(/×/g, ' times ')
    .replace(/·/g, ' dot ')
    .replace(/(?<![A-Za-z0-9_.])(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)(?![A-Za-z0-9_.])/g, '$1 over $2');

  for (const [pat, rep] of DEFAULT_PRONOUNCE) {
    out = out.replace(pat, rep);
  }

  out = out.replace(/\s+([,.;:!?])/g, '$1').replace(/\s+/g, ' ').trim();
  return out;
}

/** Parse inline text, script file (.txt/.md), or structured JSON script into normalized segments. */
export function parseScriptInput({ text = '', file = '', dialogue = false, pronounce = {} } = {}) {
  let raw = String(text || '');
  let ext = '';
  if (file) {
    const abs = path.resolve(file);
    if (!fs.existsSync(abs)) {
      throw new Error(`Script file not found: ${abs}`);
    }
    raw = fs.readFileSync(abs, 'utf8');
    ext = path.extname(abs).toLowerCase();
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('No input text provided (pass --text, --in <file>, or pipe via stdin)');
  }

  const mergedPronounce = { ...(pronounce || {}) };

  if (ext === '.json' || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      throw new Error(`Invalid JSON script: ${err.message}`);
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.segments)) {
      Object.assign(mergedPronounce, parsed.pronounce || {});
      const speakerOrder = [];
      const rolePresets = ['host', 'guest', 'tutor', 'british'];
      const segments = parsed.segments
        .map((seg, i) => {
          const segText = String(seg?.text ?? '').trim();
          if (!segText) return null;
          const speaker = seg.speaker ? String(seg.speaker).trim() : null;
          let voice = seg.voice ? String(seg.voice).trim() : null;
          if (!voice && speaker) {
            let idx = speakerOrder.indexOf(speaker);
            if (idx === -1) {
              idx = speakerOrder.length;
              speakerOrder.push(speaker);
            }
            voice = rolePresets[idx % rolePresets.length];
          }
          return {
            id: String(seg.id || `seg-${String(i + 1).padStart(2, '0')}`),
            speaker,
            voice,
            rawText: segText,
            text: stripPauseTags(segText),
            spoken: normalizeForSpeech(segText, mergedPronounce),
            pauseMs: Number.isFinite(Number(seg.pauseMs)) ? Math.max(0, Number(seg.pauseMs)) : 220,
          };
        })
        .filter(Boolean);
      if (!segments.length) throw new Error('JSON script has no non-empty segments');
      return {
        title: parsed.title || null,
        engine: parsed.engine || null,
        voice: parsed.voice || null,
        rate: parsed.rate != null ? Number(parsed.rate) : null,
        sfx: parsed.sfx || null,
        pronounce: mergedPronounce,
        isDialogue: Boolean(dialogue || segments.some((s) => s.speaker)),
        segments,
      };
    }
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const speakerRe = /^([A-Za-z][A-Za-z0-9 _-]{0,20}):\s+(.+)$/;
  const nonSpeakerLabelRe = /^(?:step|part|beat|phase|item|note|tip|warning|example|figure|table|stage|chapter|section)\b/i;
  const speakerMatches = lines.filter((l) => {
    const m = speakerRe.exec(l);
    return m && !nonSpeakerLabelRe.test(m[1].trim());
  });
  const treatAsDialogue = Boolean(dialogue) || speakerMatches.length >= 2;

  if (treatAsDialogue) {
    const speakerOrder = [];
    const rolePresets = ['host', 'guest', 'tutor', 'british'];
    const segments = [];
    for (let i = 0; i < lines.length; i++) {
      const m = speakerRe.exec(lines[i]);
      if (m) {
        const speaker = m[1].trim();
        const body = m[2].trim();
        let idx = speakerOrder.indexOf(speaker);
        if (idx === -1) {
          idx = speakerOrder.length;
          speakerOrder.push(speaker);
        }
        segments.push({
          id: `seg-${String(segments.length + 1).padStart(2, '0')}`,
          speaker,
          voice: rolePresets[idx % rolePresets.length],
          rawText: body,
          text: stripPauseTags(body),
          spoken: normalizeForSpeech(body, mergedPronounce),
          pauseMs: 220,
        });
      } else {
        segments.push({
          id: `seg-${String(segments.length + 1).padStart(2, '0')}`,
          speaker: null,
          voice: null,
          rawText: lines[i],
          text: stripPauseTags(lines[i]),
          spoken: normalizeForSpeech(lines[i], mergedPronounce),
          pauseMs: 220,
        });
      }
    }
    return {
      title: null,
      engine: null,
      voice: null,
      rate: null,
      sfx: null,
      pronounce: mergedPronounce,
      isDialogue: speakerOrder.length >= 1 || Boolean(dialogue),
      segments,
    };
  }

  // Split prose by paragraphs (blank lines), or keep single concise summary if short.
  const paras = trimmed.split(/\r?\n\s*\r?\n+/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const chunks = paras.length > 1 ? paras : [trimmed.replace(/\s+/g, ' ')];
  const segments = chunks.map((chunk, i) => ({
    id: `seg-${String(i + 1).padStart(2, '0')}`,
    speaker: null,
    voice: null,
    rawText: chunk,
    text: stripPauseTags(chunk),
    spoken: normalizeForSpeech(chunk, mergedPronounce),
    pauseMs: 260,
  }));

  return {
    title: null,
    engine: null,
    voice: null,
    rate: null,
    sfx: null,
    pronounce: mergedPronounce,
    isDialogue: false,
    segments,
  };
}

export function estimateSpeechSec(text, wpm = 165) {
  const words = countSpokenWords(text);
  return words === 0 ? 0 : (words * 60) / Math.max(60, wpm);
}

function fmtVttTime(sec) {
  const msTotal = Math.max(0, Math.round(Number(sec || 0) * 1000));
  const hh = Math.floor(msTotal / 3600000);
  const mm = Math.floor((msTotal % 3600000) / 60000);
  const ss = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/** Generate a WebVTT caption string from [{ startSec, endSec, text, sayPlain?, speaker? }]. */
export function formatVtt(cues = []) {
  const out = ['WEBVTT', ''];
  let num = 0;
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const displayText = stripPauseTags(c?.sayPlain ?? c?.text ?? '');
    if (!displayText) continue;
    const start = fmtVttTime(c.startSec);
    const end = fmtVttTime(Math.max(c.endSec, Number(c.startSec || 0) + 0.1));
    const line = c.speaker ? `${c.speaker}: ${displayText}` : displayText;
    out.push(String(++num));
    out.push(`${start} --> ${end}`);
    out.push(line);
    out.push('');
  }
  return out.join('\n');
}
