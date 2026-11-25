import fs from 'node:fs';
import path from 'node:path';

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
  theta: 'theta',
  lambda: 'lambda',
  mu: 'mu',
  sigma: 'sigma',
  tau: 'tau',
  phi: 'phi',
  omega: 'omega',
  pi: 'pi',
};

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
  out = out.replace(/\\([a-zA-Z]+)\b/g, (_, name) => GREEK_WORDS[name] || name);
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
export function normalizeForSpeech(text, pronounceMap = {}) {
  let out = String(text ?? '');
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

  // Custom user/lesson pronunciation map BEFORE LaTeX expansion so tokens like z_i or e^z match cleanly.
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

  // Math & arrow operators (convert numeric fractions a/b only; preserve prose slashes like on/off, TCP/IP).
  out = expandLatex(out)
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

  out = out.replace(/\s+/g, ' ').trim();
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
            text: segText,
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
          text: body,
          spoken: normalizeForSpeech(body, mergedPronounce),
          pauseMs: 220,
        });
      } else {
        segments.push({
          id: `seg-${String(segments.length + 1).padStart(2, '0')}`,
          speaker: null,
          voice: null,
          text: lines[i],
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
    text: chunk,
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
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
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

/** Generate a WebVTT caption string from [{ startSec, endSec, text, speaker? }]. */
export function formatVtt(cues = []) {
  const out = ['WEBVTT', ''];
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (!c || !String(c.text || '').trim()) continue;
    const start = fmtVttTime(c.startSec);
    const end = fmtVttTime(Math.max(c.endSec, Number(c.startSec || 0) + 0.1));
    const line = c.speaker ? `${c.speaker}: ${c.text.trim()}` : c.text.trim();
    out.push(String(i + 1));
    out.push(`${start} --> ${end}`);
    out.push(line);
    out.push('');
  }
  return out.join('\n');
}
