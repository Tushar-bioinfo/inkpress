import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {
  AUDIO_PRESETS,
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
} from './audio.mjs';
import {
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_RANGE_SEC,
  PAUSE_DEFAULT_SEC,
  countSpokenWords,
  parsePauseSegments,
  stripPauseTags,
} from './audio-text.mjs';
import * as audioText from './audio-text.mjs';
import { loadProfile } from './kit.mjs';
import { TEX_FIELD_KEYS, findInlineSlashFractions } from './lesson-lint.mjs';
import {
  MAX_NEW_IDEAS_PER_PART,
  validateEpisodeReachBack,
  validateSeriesPlan,
  validateVisualsRepetition,
} from './series.mjs';

export {
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_RANGE_SEC,
  PAUSE_DEFAULT_SEC,
};

export const GATE6_PILLARS = Object.freeze([
  'sayItShowIt',
  'firstPrinciples',
  'qualifiedNaming',
  'calmPacing',
  'fullPlateCraft',
  'l3ClassFidelity',
]);

export const GATE6_STORY_CHECKS = Object.freeze([
  'zeroImagination',
  'fourAngleIntuition',
]);

export const GATE6_RUBRICS = Object.freeze({
  sayItShowIt: 'Every spoken claim binds to a drawing/spotlight/reveal within +/-0.25s; zero spoilers; zero ghost chips; rejections struck cleanly above 70% digits in c2.',
  zeroImagination: 'Zero-Imagination watch audit: no causal, geometric, or area sentence leaves the viewer on a static table/card picturing geometry in their head; includes >= 1 micro-mechanism cutaway.',
  firstPrinciples: 'Concrete study/toy first; Formula-First Named Recipe -> Operand-by-Operand Provenance (waived only if prereqKnows >= 2); <= 3 new ideas; explicit break beat; reachBack in scenes 1-3 for part >= 2.',
  fourAngleIntuition: 'All 4 transfer intuition angles (Logical, Mathematical, Visual, Geometrical) organically proven and mapped via meta.angles or beat angles[].',
  qualifiedNaming: 'Keep real technical terms and unpack generously; exact "of what" qualifiers across speech, bare L3 plate labels (S1), and Symbol Ledger.',
  calmPacing: 'Warm friend-over-coffee voice, divided breathing beats (30-65 words), [pause 0.7] short + [pause 1.5]-[pause 2.0] / [pause breath] (1.7s) breathing pauses, 0.30/1.50/1.70s holds (1.80s/2.00s inter-beat gaps), [112, 155] spoken WPM (target 135, warn >158, fail >168, rate 0.87), clean captions.vtt.',
  fullPlateCraft: 'paintPastelBg oil-pastel ground, engine-automatic live: 1 1.0x focus (Rose own-hue rest + P1-P4 focus no glow, Night glow no container rings, dim 0.20/0.42), L3 bare labels (zero capsule S.tag), S1 crayon Space Mono + matched KaTeX Greek islands, 4B pen + fill:"crayon", antiCollage, 5A+ camera, W1-W3 gates (attentionChoreography, canvasUtilization, textScaleToSpace, restingContrast, motionLiveness, roseHueKept, roseNoFlip, focusPaletteOnlyLive, noContainerGlow).',
  l3ClassFidelity: 'All 9 L3+ sections complete in offline class.html, live toy.compute sliders, per-move Kokoro Listen .mk sync, mobile Expand >= 820px, zero stretching.',
});

export const REQUIRED_ANGLES = Object.freeze([
  'logical',
  'mathematical',
  'visual',
  'geometrical',
]);

const CALM_PRESET = AUDIO_PRESETS['calm-tutor'];

export const CALM_PACING_BOUNDS = Object.freeze({
  passMin: CALM_TUTOR_WPM_BOUNDS.min,
  passMax: CALM_TUTOR_WPM_BOUNDS.max,
  targetWpm: CALM_TUTOR_WPM_BOUNDS.target,
  warnAbove: CALM_TUTOR_WPM_BOUNDS.warnAbove,
  failAbove: CALM_TUTOR_WPM_BOUNDS.failAbove,
  failMin: CALM_TUTOR_WPM_BOUNDS.min - 10,
  failMax: CALM_TUTOR_WPM_BOUNDS.failAbove,
  rate: CALM_PRESET.rate,
  leadSec: CALM_TUTOR_HOLDS.leadSec,
  holdSec: CALM_TUTOR_HOLDS.holdSec,
  resultHoldSec: CALM_TUTOR_HOLDS.resultHoldSec,
  predictHoldSec: CALM_TUTOR_HOLDS.predictHoldSec,
  computeHoldSec: CALM_TUTOR_HOLDS.computeHoldSec,
  pauseDefaultSec: PAUSE_DEFAULT_SEC,
  pauseBreathSec: PAUSE_BREATH_SEC,
  pauseBreathRangeSec: PAUSE_BREATH_RANGE_SEC,
});

export const BEAT_PACING_BOUNDS = Object.freeze({
  draftTargetWpm: CALM_TUTOR_WPM_BOUNDS.target,
  maxMajorTransitionsPerBeat: 2,
  minAvgMultiStateSettledSec: 3.0,
  minStateSettledSec: 1.50,
  warnStateSettledSec: 2.20,
  minFormulaSettledSec: 4.00,
  minFormulaTotalSettledSec: 3.50,
  warnFormulaSettledSec: 4.50,
  minPostHoldSec: 0.80,
  warnPostHoldSec: 1.00,
});

const VIDEO_TEX_FIELDS = new Set([...TEX_FIELD_KEYS, 'formulaTex', 'pluggedTex']);

const PANEL_KINDS = new Set(['panel', 'card', 'figure', 'plot', 'table', 'box']);
const NON_PANEL_KINDS = new Set([
  'label', 'marker', 'annotation', 'axis', 'callout', 'tag', 'chip',
  'dot', 'dots', 'line', 'bracket', 'mark', 'arrow', 'strike', 'legend', 'badge', 'title',
]);

const STATIC_PLATE_KINDS = new Set([
  'table', 'text', 'card', 'equation', 'formula', 'plate', 'prose',
  'title', 'badge', 'chip', 'label', 'callout', 'note', 'summary', 'worked',
]);
export const GEOMETRY_PART_KINDS = new Set([
  'plot', 'curve', 'figure', 'graph', 'chart', 'dist', 'distribution',
  'histogram', 'scatter', 'density', 'ramp', 'function', 'axes', 'axis',
  'bars', 'bar', 'dots', 'dot', 'pip', 'pips', 'wedge', 'tail', 'numberline',
  'roc', 'auc',
  'vector', 'vectors', 'matrix-space', 'subspace', 'projection', 'plane',
  'field', 'wave', 'waves', 'signal', 'spectrum',
  'diagram', 'schematic', 'anatomy', 'molecule', 'enzyme', 'pocket',
  'cell', 'tissue', 'membrane', 'network', 'circuit', 'tree', 'flow', 'pipeline',
  'fence', 'threshold', 'slider', 'dial', 'gauge', 'map', 'geometry',
  'surface', 'contour', 'trajectory', 'landscape', 'grid', 'lattice',
  'population', 'cohort', 'scanner', 'parabola',
  'mechanism', 'cutaway', 'morph', 'visual',
]);

const GEOMETRY_ID_RE = /(?:curve|plot|tail|ramp|roc|auc|dist|density|hist|bell|scatter|axis|axes|graph|chart|bar|fence|threshold|slider|dial|gauge|wedge|overlap|dot|pip|line|vector|subspace|proj(?:ection)?|plane|field|wave|signal|spectrum|diagram|schematic|anatomy|molecule|enzyme|pocket|(?<!table)cell|tissue|membrane|network|circuit|tree|flow|pipeline|map|geom(?:etry)?|mech(?:anism)?|cutaway|morph)/i;

const CAUSAL_GEOMETRIC_PATTERNS = [
  // Spatial, area, symmetry, and distribution-shape claims
  'mirror(?:s|ed|ing)?',
  'split(?:s|ting)?',
  'shrink(?:s|ing)?|shrank|shrunk',
  'squeez(?:e|es|ed|ing)',
  'stretch(?:es|ed|ing)?',
  'explod(?:e|es|ed|ing)?',
  'rocket(?:s|ed|ing)?',
  'push(?:es|ed|ing)?\\s+(?:outward|inward|farther|further|away|up(?:ward)?|down(?:ward)?|left(?:ward)?|right(?:ward)?|apart|together)',
  'slid(?:e|es|ing)|slid',
  'spill(?:s|ed|ing)?',
  'leav(?:e|es|ing)\\s+(?:only\\s+)?(?:\\d+(?:\\.\\d+)?%|[a-z-]+(?:\\s+[a-z-]+)?\\s+percent)\\s+(?:in\\s+the\\s+middle|between|inside)',
  'overlap(?:s|ped|ping)?',
  'one-sided|two-sided|one-tailed|two-tailed',
  'flatten(?:s|ed|ing)?',
  'sharpen(?:s|ed|ing)?',
  'wider\\s+than|narrower\\s+than|thinner\\s+tail|heavier\\s+tail',
  // Linear algebra / spatial / geometric transformations
  'project(?:s|ed|ing|ion|ions)?',
  'rotat(?:e|es|ed|ing|ion|ions)',
  'shear(?:s|ed|ing)?',
  'scal(?:e|es|ed|ing)',
  'collaps(?:e|es|ed|ing)',
  'expand(?:s|ed|ing)?|expansion',
  'compress(?:es|ed|ing|ion)?',
  'shift(?:s|ed|ing)?',
  'tilt(?:s|ed|ing)?',
  'bend(?:s|ing)?|bent',
  'curv(?:e|es|ed|ing)',
  'narrow(?:s|ed|ing)?',
  'widen(?:s|ed|ing)?',
  'invert(?:s|ed|ing)?|inversion',
  'flip(?:s|ped|ping)?',
  'slic(?:e|es|ed|ing)',
  'partition(?:s|ed|ing)?',
  'carv(?:e|es|ed|ing)',
  // Biology / physics / dynamics / gradients
  'fold(?:s|ed|ing)?|unfold(?:s|ed|ing)?',
  'bind(?:s|ing)?|bound(?=\\s+(?:to|into|in|at|with|by))',
  'dock(?:s|ed|ing)?',
  'cancel(?:s|ed|led|ing|ling|lation)?(?:\\s+out)?',
  'interfer(?:e|es|ed|ing|ence)',
  'converg(?:e|es|ed|ing|ence)',
  'diverg(?:e|es|ed|ing|ence)',
  'grow(?:s|ing|th)?|grew',
  'decay(?:s|ed|ing)?',
  'dominat(?:e|es|ed|ing)',
  'outweigh(?:s|ed|ing)?',
  'flow(?:s|ed|ing)?',
  'diffus(?:e|es|ed|ing|ion)',
  'gradient(?:s)?|slope(?:s|d|ing)?|descend(?:s|ed|ing)?|climb(?:s|ed|ing)?',
  // Area / volume / distance / angle / boundary / region changes
  '(?:area|volume|distance|angle|boundary|boundaries|region|regions|radius|diameter|length|height|width|perimeter|amplitude|curvature|spread|variance|gap|margin|barrier)\\s+(?:chang(?:e|es|ed|ing)|grow(?:s|ing)?|shrink(?:s|ing)?|increas(?:e|es|ed|ing)|decreas(?:e|es|ed|ing)|doubl(?:e|es|ed|ing)|halv(?:e|es|ed|ing)|drop(?:s|ped|ping)?|ris(?:e|es|ing)|fall(?:s|ing)?|shift(?:s|ed|ing)?|widen(?:s)?|narrow(?:s)?|expand(?:s)?|contract(?:s)?|collaps(?:e|es)|vanish(?:es)?|flatten(?:s|ed)?|steepen(?:s)?|tilt(?:s)?|rotat(?:e|es)|mov(?:e|es))',
  '(?:chang(?:e|es|ed|ing)|alter(?:s|ed|ing)?|increas(?:e|es|ed|ing)|decreas(?:e|es|ed|ing)|reduc(?:e|es|ed|ing)|doubl(?:e|es|ed|ing)|halv(?:e|es|ed|ing)|clos(?:e|es|ed|ing)|open(?:s|ed|ing)?|lower(?:s|ed|ing)?|rais(?:e|es|ed|ing))\\s+(?:the\\s+|its\\s+|their\\s+|this\\s+|that\\s+)?(?:[a-z0-9-]+\\s+){0,2}(?:area|volume|distance|angle|boundary|boundaries|region|regions|gap|barrier|amplitude|width|height|shape|conformation|pocket|subspace|plane|trajectory|energy)',
];
export const CAUSAL_GEOMETRIC_CLAIM_RE = new RegExp(`\\b(?:${CAUSAL_GEOMETRIC_PATTERNS.join('|')})\\b`, 'i');

const LOOKUP_TRAP_RE = /\b(?:(?:[ztf]|chi-?square)[-\s]table|lookup|trap|cross\s+out|reject(?:ed|ing)?|decision\s+threshold)\b/i;

const MATH_TRANSFORM_PATTERNS = [
  // Core nonlinear, probabilistic, and scoring transform terms
  'softmax',
  'exponential',
  'e\\^',
  'sigmoid',
  'logits?',
  '(?:softmax|scaling|boltzmann|annealing|inverse)\\s+temperature|temperature(?:\\s+|[-])(?:scaling|scaled|parameter|dial|schedule)',
  'normaliz(?:e|es|ed|ing|ation)',
  'roc\\b',
  'auc\\b',
  'transform(?:s|ed|ing|ation)?',
  'converter',
  'sharpen(?:s|ed|ing)?',
  'flatten(?:s|ed|ing)?',
  'tail\\s+area',
  'one-sided|two-sided|one-tailed|two-tailed',
  'overlap(?:s|ped|ping)?',
  'convolu(?:tion|tional)',
  'attention\\s+weights?',
  'gradient',
  'bayesian',
  'posterior',
  // Matrix multiplication, projection, eigendecomposition / PCA
  'matrix\\s+(?:multipl(?:y|ies|ied|ying|ication)|product|transform(?:ation)?|projection|factorization|inversion|decompos(?:e|ition))',
  '(?:linear|orthogonal|vector)\\s+(?:transform(?:ation)?|projection|map(?:ping)?)',
  '(?:dot|inner|cross|outer)\\s+product',
  'project(?:s|ed|ing|ion|ions)?\\s+(?:onto|into|along|down)',
  'principal\\s+component(?:s)?',
  'pca',
  'eigendecomposition',
  'eigenvalue(?:s)?',
  'eigenvector(?:s)?',
  'singular\\s+value(?:s)?',
  'svd',
  'covariance\\s+matrix',
  'dimensionality\\s+reduction',
  // Bayes posterior / likelihood update
  "bayes(?:'s|\\s+rule|\\s+theorem|\\s+update|\\s+factor)?",
  'likelihood(?:s)?',
  'prior\\s+(?:distribution|probability|odds|belief|density|times|multiplied|update|to\\s+posterior)',
  'posterior(?:\\s+(?:update|distribution|probability|odds))?',
  'conditional\\s+probability',
  // Derivative / gradient / integral
  'derivative(?:s)?',
  'differentiat(?:e|es|ed|ing|ion)',
  'chain\\s+rule',
  'jacobian',
  'hessian',
  'integral(?:s)?',
  'integrat(?:e|es|ed|ing|ion)',
  'antiderivative',
  'riemann\\s+sum',
  'differential\\s+equation(?:s)?',
  // Log / exp / power / sigmoid / activation
  'logarithm(?:s|ic)?',
  'log(?:2|10|(?=\\s*\\()|\\s+(?:scale|transform|odds|ratio|likelihood))',
  'ln(?=\\s*\\()',
  'exp(?=\\s*\\()',
  'exponentiat(?:e|es|ed|ing|ion)',
  'power\\s+(?:law|transform|rule|function|scaling)',
  'logistic(?:\\s+function|\\s+curve|\\s+regression)?',
  'activation(?:\\s+function)?',
  'relu',
  'gelu',
  'tanh',
  'softplus',
  // Fourier / convolution / wave superposition
  'fourier(?:\\s+transform|\\s+series)?',
  'fft',
  'dft',
  'frequency\\s+(?:domain|spectrum)',
  'spectral\\s+(?:density|decomposition)',
  'superposition',
  'wave\\s+(?:interference|cancellation|addition|sum)',
  '(?:constructive|destructive)\\s+interference',
  'phase\\s+shift',
  'impulse\\s+response',
  'laplace\\s+transform',
  // Michaelis-Menten / Hill kinetics / reaction rate
  'michaelis[\\s-]menten',
  'hill\\s+(?:kinetics|equation|coefficient|curve)',
  'enzyme\\s+(?:kinetics|catalysis|binding|saturation)',
  'binding\\s+(?:kinetics|pocket|affinity|curve|isotherm)',
  'reaction\\s+(?:rate|velocity|kinetics|pathway)',
  'activation\\s+energy',
  'catalytic\\s+(?:rate|efficiency|cycle)',
  'substrate\\s+(?:concentration|binding|saturation)',
  'dissociation\\s+constant',
  'rate\\s+(?:law|constant|equation)',
  'vmax',
  'kcat',
  'k_?m',
  // Normalization / standardization
  'standardiz(?:e|es|ed|ing|ation)',
  'z-score(?:s)?',
  '(?:batch|layer)\\s+norm(?:alization)?',
  'min-max\\s+scal(?:e|ing)',
  'rescal(?:e|es|ed|ing)',
  'whitening',
  'unit\\s+(?:length|norm|vector)',
  // Lookup / table / cutoff / quantile / threshold
  'lookup(?:\\s+table)?',
  'critical\\s+(?:value|cutoff|threshold|region)',
  'quantile(?:s)?',
  'percentile(?:s)?',
  'threshold(?:s|ing)?',
  'cutoff(?:s)?',
  'decision\\s+boundary',
  'p-value(?:s)?',
  'cdf',
  'pdf',
  'inverse\\s+cdf',
  '(?:z|t|f|chi-square)-table',
];
export const MATH_TRANSFORM_RE = new RegExp(`\\b(?:${MATH_TRANSFORM_PATTERNS.join('|')})(?:\\b|(?<=\\^))`, 'i');

const BUILTIN_PRONOUNCE_PROBES = Object.freeze([
  'scRNA-seq',
  'snRNA-seq',
  'RNA-seq',
  'H&E',
  'ReLU',
  'softmax',
  'PCA',
  'SVD',
  'AUC',
  'ROC',
  'UMAP',
  't-SNE',
  'GLM',
  'MLE',
  'DNA',
  'RNA',
  'CPU',
  'GPU',
]);

function deriveBuiltinPhoneticLeaks() {
  const seen = new Set();
  const leaks = [];
  const pushLeak = (rawTerm, rawRep) => {
    const rep = String(rawRep || '').replace(/\s+/g, ' ').trim();
    if (!rep) return;
    if (rawTerm && rep.toLowerCase() === String(rawTerm).trim().toLowerCase()) return;
    const norm = rep.toLowerCase();
    if (seen.has(norm)) return;
    seen.add(norm);
    leaks.push(rep);
  };
  if (Array.isArray(audioText.DEFAULT_PRONOUNCE)) {
    for (const entry of audioText.DEFAULT_PRONOUNCE) {
      if (Array.isArray(entry) && typeof entry[1] === 'string') {
        pushLeak(null, entry[1]);
      }
    }
  }
  for (const term of BUILTIN_PRONOUNCE_PROBES) {
    pushLeak(term, audioText.normalizeForSpeech(term, {}));
  }
  return Object.freeze(leaks.sort((a, b) => b.length - a.length));
}

export const BUILTIN_PHONETIC_LEAKS = deriveBuiltinPhoneticLeaks();

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function interpolateNumbersInText(text, numbers) {
  const src = String(text ?? '');
  if (!isPlainObject(numbers)) return src;
  return src.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*\}\}|\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (full, m1, m2) => {
    const keyPath = m1 || m2;
    const res = resolveNumberPath(numbers, keyPath);
    return res.found && res.value !== undefined && res.value !== null ? String(res.value) : full;
  });
}

function parseVttTimestamp(raw) {
  const m = /^\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})\s*$/.exec(String(raw || ''));
  if (!m) return null;
  const hh = m[1] ? Number(m[1]) : 0;
  const mm = Number(m[2]);
  const ss = Number(m[3]);
  const ms = Number(m[4]);
  return hh * 3600 + mm * 60 + ss + ms / 1000;
}

/**
 * Parse WebVTT blocks into ordered `{ index, id, startSec, endSec, text }` cue objects,
 * skipping header/metadata blocks and inline cue span tags while preserving math inequalities.
 */
export function parseVttCues(vttText) {
  const norm = String(vttText || '').replace(/\r\n?/g, '\n');
  const blocks = norm.split(/\n[ \t]*\n/);
  const cues = [];
  const tsRe = /^\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})(?:\s+.*)?$/;
  const vttTagRe = /<\/?(?:c|i|b|u|v|lang|ruby|rt)(?:\.[^>\s]+)?(?:\s+[^>]*)?>/gi;
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    const firstNonEmpty = lines.find((l) => l.trim().length > 0);
    if (!firstNonEmpty) continue;
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)\b/i.test(firstNonEmpty.trim())) continue;
    const tsIdx = lines.findIndex((l) => tsRe.test(l));
    let id = null;
    let startSec = null;
    let endSec = null;
    let textLines;
    if (tsIdx >= 0) {
      const tsMatch = tsRe.exec(lines[tsIdx]);
      startSec = tsMatch ? parseVttTimestamp(tsMatch[1]) : null;
      endSec = tsMatch ? parseVttTimestamp(tsMatch[2]) : null;
      for (let k = tsIdx - 1; k >= 0; k--) {
        const cand = lines[k].trim();
        if (cand) {
          id = cand;
          break;
        }
      }
      textLines = lines.slice(tsIdx + 1);
    } else {
      textLines = lines.filter((l) => l.trim().length > 0 && !/^\d+$/.test(l.trim()));
    }
    if (textLines.length === 0) continue;
    const cleaned = textLines.join(' ').replace(vttTagRe, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned) {
      cues.push({
        index: cues.length,
        id,
        startSec,
        endSec,
        text: cleaned,
      });
    }
  }
  return cues;
}

/**
 * Extract spoken cue payload text from WebVTT, skipping header/metadata blocks,
 * cue identifiers, timestamps, and standard WebVTT inline cue span tags.
 */
export function extractVttCueText(vttText) {
  return parseVttCues(vttText).map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Count whole-token occurrences of `phrase` in `text` (case-insensitive, whitespace-normalized)
 * using Unicode word boundaries so substrings like "eta" in "detail" never collide.
 */
export function countPhraseTokenMatches(text, phrase) {
  const normText = String(text || '').replace(/\s+/g, ' ').trim();
  const normPhrase = String(phrase || '').replace(/\s+/g, ' ').trim();
  if (!normText || !normPhrase) return 0;
  const escaped = escapeRegExp(normPhrase).replace(/ /g, '\\s+');
  const lead = /^[\p{L}\p{N}_]/u.test(normPhrase) ? '(?<![\\p{L}\\p{N}_])' : '';
  const trail = /[\p{L}\p{N}_]$/u.test(normPhrase) ? '(?![\\p{L}\\p{N}_])' : '';
  const re = new RegExp(`${lead}${escaped}${trail}`, 'giu');
  return (normText.match(re) || []).length;
}

function collectEpisodeAuthoredBeats(episode, numbers) {
  const beatsOut = [];
  const scenes = Array.isArray(episode?.scenes) ? episode.scenes : [];
  for (const sc of scenes) {
    const sceneId = typeof sc?.id === 'string' ? sc.id : null;
    const beats = Array.isArray(sc?.beats) ? sc.beats : [];
    for (const beat of beats) {
      if (!isPlainObject(beat)) continue;
      const raw = interpolateNumbersInText(collectBeatNarrationText(beat), numbers);
      const authoredPlain = stripPauseTags(raw);
      if (!authoredPlain) continue;
      beatsOut.push({
        beatId: typeof beat.id === 'string' && beat.id.trim() ? beat.id.trim() : null,
        sceneId,
        authoredPlain,
      });
    }
  }
  return beatsOut;
}

function collectEpisodeAuthoredPlainText(episode, numbers) {
  return collectEpisodeAuthoredBeats(episode, numbers)
    .map((b) => b.authoredPlain)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCueBeatWindow(beatCue) {
  if (!isPlainObject(beatCue)) return null;
  const vs = toFiniteNumber(beatCue.voiceStartSec);
  const ve = toFiniteNumber(beatCue.voiceEndSec);
  if (vs !== null && ve !== null && ve > vs) {
    return { startSec: vs, endSec: ve };
  }
  const bs = toFiniteNumber(beatCue.beatStartSec);
  const be = toFiniteNumber(beatCue.beatEndSec);
  if (bs !== null && be !== null && be > bs) {
    return { startSec: bs, endSec: be };
  }
  if (Array.isArray(beatCue.clauses) && beatCue.clauses.length > 0) {
    const starts = beatCue.clauses.map((c) => toFiniteNumber(c?.episodeStartSec)).filter((v) => v !== null);
    const ends = beatCue.clauses.map((c) => toFiniteNumber(c?.episodeEndSec)).filter((v) => v !== null);
    if (starts.length > 0 && ends.length > 0) {
      const s = Math.min(...starts);
      const e = Math.max(...ends);
      if (e > s) return { startSec: s, endSec: e };
    }
  }
  return null;
}

function alignVttCuesToBeats(vttCues, authoredBeats, cues) {
  if (!cues || !Array.isArray(vttCues) || vttCues.length === 0 || !Array.isArray(authoredBeats) || authoredBeats.length === 0) {
    return { aligned: false, mode: 'episode', pairs: null };
  }
  const beatRecords = authoredBeats.map((b) => {
    const beatCue = b.beatId ? lookupLintBeatCue(cues, b.beatId) : null;
    return {
      beatId: b.beatId,
      authoredPlain: b.authoredPlain,
      beatCue,
      window: getCueBeatWindow(beatCue),
      vttTexts: [],
    };
  });
  const byBeatId = new Map();
  for (const rec of beatRecords) {
    if (rec.beatId) byBeatId.set(rec.beatId, rec);
  }

  // Strategy A: explicit VTT cue identifier matching beatId
  if (vttCues.every((c) => c.id && byBeatId.has(c.id))) {
    for (const c of vttCues) byBeatId.get(c.id).vttTexts.push(c.text);
    return { aligned: true, mode: 'id', pairs: beatRecords };
  }

  // Strategy B: VTT cue timestamps matched against cues.json beat/voice windows
  const windowedBeats = beatRecords.filter((r) => r.window !== null);
  const allVttTimed = vttCues.every((c) => c.startSec !== null && c.endSec !== null);
  if (windowedBeats.length > 0 && allVttTimed) {
    let allMatched = true;
    for (const c of vttCues) {
      let bestRec = null;
      let bestOverlap = 0;
      for (const rec of windowedBeats) {
        const overlap = Math.min(c.endSec, rec.window.endSec) - Math.max(c.startSec, rec.window.startSec);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestRec = rec;
        }
      }
      if (!bestRec) {
        const mid = (c.startSec + c.endSec) / 2;
        let bestDist = Infinity;
        for (const rec of windowedBeats) {
          if (mid >= rec.window.startSec - 0.25 && mid <= rec.window.endSec + 0.25) {
            const center = (rec.window.startSec + rec.window.endSec) / 2;
            const dist = Math.abs(mid - center);
            if (dist < bestDist) {
              bestDist = dist;
              bestRec = rec;
            }
          }
        }
      }
      if (!bestRec) {
        allMatched = false;
        break;
      }
      bestRec.vttTexts.push(c.text);
    }
    if (allMatched) {
      return { aligned: true, mode: 'timestamp', pairs: beatRecords };
    }
    return { aligned: false, mode: 'episode', pairs: null };
  }

  // Strategy C: ordered beat cues in cues.json when timestamps are absent (1:1 with VTT cues)
  const rawOrderedIds = Array.isArray(cues.beatList)
    ? cues.beatList.map((b) => (b && typeof b.beatId === 'string' ? b.beatId.trim() : null))
    : authoredBeats.map((b) => (b.beatId && isPlainObject(cues.beats?.[b.beatId]) ? b.beatId : null));
  const orderedCueBeatIds = [];
  const seenIds = new Set();
  for (const bid of rawOrderedIds) {
    if (!bid || seenIds.has(bid) || !byBeatId.has(bid)) continue;
    seenIds.add(bid);
    orderedCueBeatIds.push(bid);
  }
  if (orderedCueBeatIds.length > 0 && orderedCueBeatIds.length === vttCues.length) {
    for (let i = 0; i < vttCues.length; i++) {
      byBeatId.get(orderedCueBeatIds[i]).vttTexts.push(vttCues[i].text);
    }
    return { aligned: true, mode: 'order', pairs: beatRecords };
  }

  return { aligned: false, mode: 'episode', pairs: null };
}

function toList(val) {
  if (val == null) return [];
  if (Array.isArray(val)) return val.filter((x) => x != null && x !== '').map(String);
  return [String(val)];
}

export function resolveEpisodePaths(epInput) {
  const abs = path.resolve(String(epInput || '.'));
  if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
    return {
      epDir: path.dirname(abs),
      episodePath: abs,
    };
  }
  return {
    epDir: abs,
    episodePath: path.join(abs, 'episode.json'),
  };
}

function makeStubStage(numbers) {
  const noopBox = { x: 100, y: 100, w: 400, h: 300, anchors: {} };
  const handler = {
    get(_t, prop) {
      if (prop === 'W') return 1920;
      if (prop === 'H') return 1080;
      if (prop === 'pal') {
        return {
          id: 'rose',
          dark: false,
          paper: '#F4ECDD',
          paper2: '#EADFCB',
          ink: '#2B1A4F',
          mathInk: '#3A2766',
          mute: '#7A6A93',
          c1: '#EE4C8B',
          c2: '#6A4BA8',
          c3: '#D4276F',
          c4: '#4E3A9E',
        };
      }
      if (prop === 'dark') return false;
      if (prop === 'numbers') return numbers || {};
      if (prop === 'g' || prop === 'dim' || prop === 'clip') {
        return (...args) => {
          const fn = [...args].reverse().find((a) => typeof a === 'function');
          if (fn) return fn();
          return noopBox;
        };
      }
      return () => noopBox;
    },
  };
  return new Proxy({}, handler);
}

function transformEsmForSandbox(src) {
  let code = String(src || '');
  code = code.replace(/^#![^\r\n]*(?:\r?\n|$)/, '');
  // Strip pure relative/node imports if any exist while preserving runtime bindings safely
  code = code.replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/\bimport\.meta\.url\b/g, '"file:///assets.js"');
  code = code.replace(/\bexport\s+default\s+/g, 'module.exports = ');
  code = code.replace(/\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g, 'function $1');
  code = code.replace(/\bexport\s+(const|let|var)\s+/g, '$1 ');
  code = code.replace(/\bexport\s*\{[^}]*\}\s*;?/g, '');
  return code;
}

function normalizeAssetChunk(raw, ctx) {
  let resolved = raw;
  if (typeof resolved === 'function') resolved = resolved(ctx);
  else if (resolved && typeof resolved.build === 'function') resolved = resolved.build(ctx);
  else if (resolved && typeof resolved.createAssets === 'function') resolved = resolved.createAssets(ctx);
  if (!isPlainObject(resolved)) return { parts: {}, anchors: {}, order: [], targets: new Set() };

  const parts = isPlainObject(resolved.parts) ? resolved.parts : {};
  const anchors = { ...(isPlainObject(resolved.anchors) ? resolved.anchors : {}) };
  for (const [id, def] of Object.entries(parts)) {
    if (isPlainObject(def)) {
      const box = def.box || (def.x != null && def.y != null && def.w != null && def.h != null
        ? { x: def.x, y: def.y, w: def.w, h: def.h }
        : null);
      if (box && !anchors[id]) anchors[id] = box;
      if (!box && def.anchor && anchors[def.anchor] && !anchors[id]) anchors[id] = anchors[def.anchor];
    }
  }
  const order = Array.isArray(resolved.order) && resolved.order.length
    ? resolved.order.map(String)
    : Object.keys(parts);
  const targets = new Set([...Object.keys(parts), ...Object.keys(anchors)]);
  return { parts, anchors, order, targets };
}

/**
 * Safely inspect `assets.js` in a restricted Node VM and extract declared parts, anchors,
 * panel metadata, and math fields (supporting global, function-builder, and per-scene maps).
 */
export function inspectEpisodeAssets(epDir, numbers = {}, episode = null) {
  const relAsset = typeof episode?.assets === 'string' ? episode.assets : 'assets.js';
  const assetsPath = path.isAbsolute(relAsset) ? relAsset : path.join(epDir, relAsset);
  if (!fs.existsSync(assetsPath)) {
    return {
      ok: false,
      assetsPath,
      rawSrc: null,
      error: `assets.js not found at ${assetsPath}`,
      global: { parts: {}, anchors: {}, order: [], targets: new Set() },
      byScene: {},
      allParts: {},
      allAnchors: {},
      allTargets: new Set(),
      mathFields: [],
    };
  }

  const rawSrc = fs.readFileSync(assetsPath, 'utf8');
  const transformed = transformEsmForSandbox(rawSrc);
  const moduleObj = { exports: {} };
  const inkObj = {
    videoAssets: null,
    palette: () => makeStubStage(numbers).pal,
    look: () => ({ id: 'plate', fonts: {} }),
  };
  const windowObj = { Ink: inkObj, __INK_VIDEO_ASSETS: null };
  const sandbox = {
    module: moduleObj,
    exports: moduleObj.exports,
    window: windowObj,
    globalThis: null,
    Ink: inkObj,
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    JSON,
    Set,
    Map,
    RegExp,
    Error,
    console: { log() {}, warn() {}, error() {} },
  };
  sandbox.globalThis = sandbox;

  // Capture named function declarations (e.g. createAssets) if ESM stripped export keyword
  const fnMatch = /\bfunction\s+(createAssets|buildAssets|build)\b/.exec(transformed);
  const tailExpose = fnMatch
    ? `\nif (module.exports && typeof module.exports === 'object' && Object.keys(module.exports).length === 0 && typeof ${fnMatch[1]} === 'function') { module.exports.${fnMatch[1]} = ${fnMatch[1]}; }`
    : '';

  try {
    vm.runInNewContext(`${transformed}\n${tailExpose}`, sandbox, { filename: assetsPath, timeout: 500 });
  } catch (err) {
    return {
      ok: false,
      assetsPath,
      rawSrc,
      error: `error evaluating ${path.basename(assetsPath)}: ${err.message}`,
      global: { parts: {}, anchors: {}, order: [], targets: new Set() },
      byScene: {},
      allParts: {},
      allAnchors: {},
      allTargets: new Set(),
      mathFields: [],
    };
  }

  let exported = null;
  if (windowObj.__INK_VIDEO_ASSETS != null) exported = windowObj.__INK_VIDEO_ASSETS;
  else if (sandbox.__INK_VIDEO_ASSETS != null) exported = sandbox.__INK_VIDEO_ASSETS;
  else if (inkObj.videoAssets != null) exported = inkObj.videoAssets;
  else if (typeof moduleObj.exports === 'function') exported = moduleObj.exports;
  else if (isPlainObject(moduleObj.exports) && Object.keys(moduleObj.exports).length > 0) exported = moduleObj.exports;
  else if (isPlainObject(moduleObj.exports?.default) || typeof moduleObj.exports?.default === 'function') exported = moduleObj.exports.default;

  if (!exported) {
    return {
      ok: false,
      assetsPath,
      rawSrc,
      error: `${path.basename(assetsPath)} did not export parts/anchors or a builder function`,
      global: { parts: {}, anchors: {}, order: [], targets: new Set() },
      byScene: {},
      allParts: {},
      allAnchors: {},
      allTargets: new Set(),
      mathFields: [],
    };
  }

  const ctx = {
    S: makeStubStage(numbers),
    t: 0,
    pal: makeStubStage(numbers).pal,
    dark: false,
    numbers: numbers || {},
    knobs: {},
  };

  const isGlobalAssetModule = typeof exported === 'function'
    || typeof exported.build === 'function'
    || typeof exported.createAssets === 'function'
    || isPlainObject(exported.parts)
    || isPlainObject(exported.anchors);

  const globalAssets = isGlobalAssetModule
    ? normalizeAssetChunk(exported, ctx)
    : { parts: {}, anchors: {}, order: [], targets: new Set() };

  const byScene = {};
  const sceneIds = Array.isArray(episode?.scenes)
    ? episode.scenes.map((sc) => sc?.id).filter(Boolean)
    : [];

  if (isPlainObject(exported)) {
    for (const [k, v] of Object.entries(exported)) {
      if (['parts', 'anchors', 'order', 'build', 'createAssets', 'default'].includes(k)) continue;
      if (isPlainObject(v) || typeof v === 'function') {
        byScene[k] = normalizeAssetChunk(v, { ...ctx, sceneId: k });
      }
    }
  }
  for (const sid of sceneIds) {
    if (!byScene[sid]) {
      byScene[sid] = normalizeAssetChunk(exported, { ...ctx, sceneId: sid });
    }
  }

  const allParts = { ...globalAssets.parts };
  const allAnchors = { ...globalAssets.anchors };
  const allTargets = new Set(globalAssets.targets);
  for (const chunk of Object.values(byScene)) {
    Object.assign(allParts, chunk.parts);
    Object.assign(allAnchors, chunk.anchors);
    for (const t of chunk.targets) allTargets.add(t);
  }

  const mathFields = [];
  for (const [id, def] of Object.entries(allParts)) {
    if (!isPlainObject(def)) continue;
    if (def.math != null) {
      const tex = typeof def.math === 'string' ? def.math : (def.math.tex ?? def.math.latex ?? '');
      if (typeof tex === 'string' && tex.trim()) {
        mathFields.push({ path: `assets.parts.${id}.math`, tex });
      }
    }
    for (const k of ['formulaTex', 'pluggedTex']) {
      if (typeof def[k] === 'string' && def[k].trim()) {
        mathFields.push({ path: `assets.parts.${id}.${k}`, tex: def[k] });
      }
    }
  }

  return {
    ok: true,
    assetsPath,
    rawSrc,
    error: null,
    global: globalAssets,
    byScene,
    allParts,
    allAnchors,
    allTargets,
    mathFields,
  };
}

function getBeatSpeechAndPauseCounts(beat) {
  const raw = Array.isArray(beat?.narration)
    ? beat.narration.join(' ')
    : String(beat?.narration ?? beat?.say ?? '');
  const segs = parsePauseSegments(raw);
  return {
    raw,
    clauseCount: segs.filter((s) => s.kind === 'speech').length,
    pauseCount: segs.filter((s) => s.kind === 'pause').length,
  };
}

function toFiniteNumber(v) {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function estimateBeatMaxSec(beat, beatCue) {
  const cueDur = toFiniteNumber(beatCue?.durSec);
  if (cueDur != null && cueDur > 0) {
    return cueDur + 0.5;
  }
  const beatDur = toFiniteNumber(beat?.durSec) ?? toFiniteNumber(beat?.dur);
  if (beatDur != null && beatDur > 0) {
    return beatDur + 0.5;
  }
  const text = collectBeatNarrationText(beat);
  const segs = parsePauseSegments(text);
  const words = countSpokenWords(text);
  const pauseSum = segs.reduce((s, x) => s + (x.kind === 'pause' ? x.sec : 0), 0);
  const lead = toFiniteNumber(beat?.holds?.leadSec) ?? toFiniteNumber(beat?.audioLead) ?? CALM_PACING_BOUNDS.leadSec;
  const explicitPost = toFiniteNumber(beat?.holds?.postSec) ?? toFiniteNumber(beat?.audioHold) ?? toFiniteNumber(beat?.holdSec);
  const post = explicitPost != null
    ? Math.max(0, explicitPost)
    : (beat?.stop === 'compute'
      ? CALM_PACING_BOUNDS.computeHoldSec
      : (beat?.think || beat?.predict || beat?.stop
        ? CALM_PACING_BOUNDS.predictHoldSec
        : CALM_PACING_BOUNDS.resultHoldSec));
  // Generous ceiling for draft beats (down to ~85 WPM spoken + pauses + holds), while rejecting absurd offsets like 999s
  return Math.max(12, Math.ceil(Number(((words / 1.4) + pauseSum + Math.max(0, lead) + post + 4).toFixed(6))));
}

function validateCueAt(atSpec, beat, fieldPath, fails, beatCue = null) {
  if (atSpec == null || atSpec === '') {
    fails.push({
      field: fieldPath,
      msg: 'missing timing `at` value',
      fix: `set ${fieldPath} to "clause:0", "pause:0", "start", "end", or a numeric offset in seconds`,
    });
    return;
  }
  if (typeof atSpec === 'number') {
    if (!Number.isFinite(atSpec) || atSpec < 0) {
      fails.push({ field: fieldPath, msg: `invalid numeric timing ${atSpec}`, fix: `use a finite number >= 0 at ${fieldPath}` });
      return;
    }
    const maxSec = estimateBeatMaxSec(beat, beatCue);
    if (atSpec > maxSec) {
      fails.push({
        field: fieldPath,
        msg: `numeric timing ${atSpec}s exceeds beat duration ceiling (${maxSec.toFixed(1)}s)`,
        fix: `use a timing within [0, ${maxSec.toFixed(1)}]s or bind to "clause:i" / "pause:i" at ${fieldPath}`,
      });
    }
    return;
  }
  const raw = String(atSpec).trim();
  if (['start', 'end', 'settled', 'beatStart', 'beatEnd', 'voiceStart', 'voiceEnd', 'post', 'hold'].includes(raw)) {
    return;
  }
  const { clauseCount, pauseCount } = getBeatSpeechAndPauseCounts(beat);
  const mClause = /^clause:(\d+)(?::(start|mid|end))?(?:\s*[+-]\s*[\d.]+)?$/i.exec(raw);
  if (mClause) {
    const idx = Number(mClause[1]);
    if (clauseCount > 0 && idx >= clauseCount) {
      fails.push({
        field: fieldPath,
        msg: `${raw} references clause ${idx}, but beat has only ${clauseCount} speech clause(s)`,
        fix: `use clause:0..${Math.max(0, clauseCount - 1)} or add narration text for clause ${idx}`,
      });
    }
    return;
  }
  const mPause = /^pause:(\d+)(?::(start|mid|end))?(?:\s*[+-]\s*[\d.]+)?$/i.exec(raw);
  if (mPause) {
    const idx = Number(mPause[1]);
    if (idx >= pauseCount) {
      fails.push({
        field: fieldPath,
        msg: `${raw} references pause ${idx}, but beat has only ${pauseCount} [pause X] / [pause breath] tag(s)`,
        fix: `add [pause X] or [pause breath] tag(s) in narration or adjust ${fieldPath}`,
      });
    }
    return;
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) return;
  fails.push({
    field: fieldPath,
    msg: `invalid timing expression ${JSON.stringify(atSpec)}`,
    fix: `set ${fieldPath} to "clause:0", "pause:0", "start", "end", or a non-negative number`,
  });
}

function collectTexViolations(node, at, out, depth = 0) {
  if (depth > 14 || node == null || typeof node !== 'object') return;
  const entries = Array.isArray(node) ? node.map((v, i) => [i, v]) : Object.entries(node);
  for (const [k, v] of entries) {
    const p = Array.isArray(node) ? `${at}[${k}]` : (at ? `${at}.${k}` : String(k));
    if (typeof v === 'string' && !Array.isArray(node) && VIDEO_TEX_FIELDS.has(k)) {
      const slashHits = findInlineSlashFractions(v);
      if (slashHits.length) {
        out.push({
          field: p,
          msg: `inline slash fraction "${slashHits[0]}" in TeX (stacked \\dfrac only)`,
          fix: `rewrite ${p} using \\dfrac{num}{den} instead of inline "/"`,
        });
      }
      if (/\\frac(?![a-zA-Z])\s*\{/.test(v)) {
        out.push({
          field: p,
          msg: `cramped \\frac{...}{...} in ${p} (use stacked \\dfrac{...}{...})`,
          fix: `replace \\frac with \\dfrac in ${p}`,
        });
      }
    } else if (v && typeof v === 'object') {
      collectTexViolations(v, p, out, depth + 1);
    }
  }
}

function resolveNumberPath(numbers, keyPath) {
  let cur = numbers;
  for (const seg of String(keyPath).split('.')) {
    if (cur == null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, seg)) {
      return { found: false, value: undefined };
    }
    cur = cur[seg];
  }
  return { found: true, value: cur };
}

function collectPlaceholderViolations(node, numbers, at, out, depth = 0) {
  if (depth > 14 || node == null) return;
  if (typeof node === 'string') {
    const isTexField = VIDEO_TEX_FIELDS.has(at.split('.').pop().replace(/\[\d+\]$/, ''));
    const phRe = /\{\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*\}\}|\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g;
    for (const m of node.matchAll(phRe)) {
      const isDouble = Boolean(m[1]);
      const keyPath = m[1] || m[2];
      if (!isDouble) {
        const before = node.slice(0, m.index);
        if (/(?:\\[A-Za-z]+|[_^]|})$/.test(before)) continue;
        // In TeX fields, only enforce single-brace placeholders if dotted ({a.b}) or matching numbers key exists at top
        if (isTexField && !keyPath.includes('.')) continue;
      }
      const res = resolveNumberPath(numbers, keyPath);
      if (!res.found) {
        out.push({
          field: at,
          msg: `unresolved numbers placeholder {${keyPath}}`,
          fix: `define ${keyPath} in numbers.json or fix the placeholder in ${at}`,
        });
      }
    }
    return;
  }
  if (typeof node !== 'object') return;
  const entries = Array.isArray(node) ? node.map((v, i) => [i, v]) : Object.entries(node);
  for (const [k, v] of entries) {
    const p = Array.isArray(node) ? `${at}[${k}]` : (at ? `${at}.${k}` : String(k));
    collectPlaceholderViolations(v, numbers, p, out, depth + 1);
  }
}

function boxOfPart(id, parts, anchors) {
  const def = isPlainObject(parts[id]) ? parts[id] : null;
  if (def && isPlainObject(def.box)) return def.box;
  if (def && def.x != null && def.y != null && def.w != null && def.h != null) {
    return { x: def.x, y: def.y, w: def.w, h: def.h };
  }
  if (isPlainObject(anchors[id])) return anchors[id];
  if (def && isPlainObject(def.plotBox)) return def.plotBox;
  return null;
}

function boxesOverlapFraction(a, b) {
  if (!a || !b) return 0;
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.w, b.x + b.w);
  const iy1 = Math.min(a.y + a.h, b.y + b.h);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  const inter = (ix1 - ix0) * (iy1 - iy0);
  const minArea = Math.max(1, Math.min(a.w * a.h, b.w * b.h));
  return inter / minArea;
}

function classifyPanelPart(id, parts, anchors, landmarksSet) {
  if (!id || landmarksSet.has(id)) return { isPanel: false, explicitPanel: false, box: null };
  const dotIdx = id.indexOf('.');
  if (dotIdx > 0 && parts[id.slice(0, dotIdx)]) return { isPanel: false, explicitPanel: false, box: null };
  const def = isPlainObject(parts[id]) ? parts[id] : {};
  if (def.landmark === true) return { isPanel: false, explicitPanel: false, box: null };
  const kind = String(def.kind || '').toLowerCase();
  const role = String(def.role || '').toLowerCase();
  if (NON_PANEL_KINDS.has(kind)) return { isPanel: false, explicitPanel: false, box: null };

  const box = boxOfPart(id, parts, anchors);
  const explicitPanel = def.isPanel === true
    || def.panel === true
    || PANEL_KINDS.has(kind)
    || role === 'panel'
    || role === 'card'
    || isPlainObject(def.plotBox);

  const largeBoxPanel = !explicitPanel
    && Boolean(box && box.w >= 260 && box.h >= 200)
    && !(def.label && !def.draw && !def.layers)
    && !(def.math && !def.draw && !def.layers);

  return {
    isPanel: explicitPanel || largeBoxPanel,
    explicitPanel,
    box,
  };
}

function countDistinctActivePanels(activeSet, parts, anchors, landmarksSet, isSoloLayout) {
  const explicitIds = [];
  const implicitIds = [];
  for (const id of activeSet) {
    const info = classifyPanelPart(id, parts, anchors, landmarksSet);
    if (!info.isPanel) continue;
    if (info.explicitPanel) explicitIds.push({ id, box: info.box });
    else implicitIds.push({ id, box: info.box });
  }

  // When a scene/beat uses explicit solo layout, overlapping implicit sub-layers of one hero figure merge into 1 hero cluster.
  const distinctImplicit = [];
  for (const cand of implicitIds) {
    const merged = distinctImplicit.some((existing) => (
      cand.box && existing.box && boxesOverlapFraction(cand.box, existing.box) >= (isSoloLayout ? 0.12 : 0.35)
    ));
    if (!merged) distinctImplicit.push(cand);
  }

  // Merge implicit shapes that overlap explicit panels
  const extraImplicit = distinctImplicit.filter((cand) => !explicitIds.some((ep) => (
    cand.box && ep.box && boxesOverlapFraction(cand.box, ep.box) >= 0.35
  )));

  return {
    panelIds: [...explicitIds.map((x) => x.id), ...extraImplicit.map((x) => x.id)],
    explicitCount: explicitIds.length,
    totalCount: explicitIds.length + extraImplicit.length,
  };
}

export function parseFocusTarget(raw) {
  const val = isPlainObject(raw) ? (raw.target ?? raw.id) : raw;
  if (typeof val !== 'string') {
    return { raw: val, kind: 'invalid', partId: null, subKey: null, tag: null, reason: 'focus target must be a non-empty string' };
  }
  const s = val.trim();
  if (!s) {
    return { raw: s, kind: 'invalid', partId: null, subKey: null, tag: null, reason: 'focus target must be a non-empty string' };
  }
  if (s === '*') {
    return { raw: s, kind: 'wildcard', partId: null, subKey: null, tag: null };
  }
  if (s.startsWith('@')) {
    if (s.length < 2 || /\s/.test(s)) {
      return { raw: s, kind: 'invalid', partId: null, subKey: null, tag: null, reason: `invalid shared focus tag "${s}" (expected "@tag")` };
    }
    return { raw: s, kind: 'tag', partId: null, subKey: s, tag: s };
  }
  const col = s.indexOf(':');
  if (col !== -1) {
    const partId = s.slice(0, col).trim();
    const subKey = s.slice(col + 1).trim();
    if (!partId || !subKey || /\s/.test(partId)) {
      return { raw: s, kind: 'invalid', partId: null, subKey: null, tag: null, reason: `malformed scoped focus target "${s}" (expected "partId:subKey")` };
    }
    return { raw: s, kind: 'scoped', partId, subKey, tag: null };
  }
  return { raw: s, kind: 'part', partId: s, subKey: null, tag: null };
}

function extractFocusEvent(ev) {
  if (!isPlainObject(ev)) return { hasOp: false, isRelease: false, targets: [] };
  const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
  const rawFocusSpec = ev.focus !== undefined
    ? ev.focus
    : (spObj
      ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
      : ev.spotlight);
  const isRelease = ev.release === true
    || (spObj && spObj.release === true)
    || ev.spotlight === false
    || rawFocusSpec === '*'
    || (Array.isArray(rawFocusSpec) && rawFocusSpec.length === 0);
  if (isRelease) return { hasOp: true, isRelease: true, targets: [] };
  if (rawFocusSpec != null) {
    const items = Array.isArray(rawFocusSpec) ? rawFocusSpec : [rawFocusSpec];
    const targets = items
      .map((x) => (isPlainObject(x) ? String(x.target ?? x.id ?? '').trim() : String(x ?? '').trim()))
      .filter(Boolean);
    return { hasOp: true, isRelease: false, targets };
  }
  return { hasOp: false, isRelease: false, targets: [] };
}

function isFocusedTarget(partId, focusTargets) {
  if (!focusTargets || focusTargets.size === 0) return false;
  if (focusTargets.has(partId)) return true;
  for (const f of focusTargets) {
    const parsed = parseFocusTarget(f);
    if (parsed.kind === 'tag') return true;
    if (parsed.partId && (parsed.partId === partId || parsed.partId.startsWith(`${partId}.`) || partId.startsWith(`${parsed.partId}.`))) {
      return true;
    }
  }
  return false;
}

function runAntiCollageCheck(episode, assetsInfo, fails) {
  const active = new Set();
  const docked = new Set();
  const landmarks = new Set();
  const dimmedStreak = new Map();
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];

  let activeFocus = new Set();
  let hasDimmedFocus = false;

  const partsForScene = (sceneId) => {
    const sc = assetsInfo.byScene?.[sceneId];
    return {
      parts: { ...assetsInfo.global.parts, ...(sc?.parts || {}) },
      anchors: { ...assetsInfo.global.anchors, ...(sc?.anchors || {}) },
    };
  };

  const applyEvent = (ev, sceneParts, sceneAnchors) => {
    if (!ev || typeof ev !== 'object') return;
    if (Array.isArray(ev.landmarks)) {
      for (const lm of ev.landmarks) landmarks.add(String(lm));
    }
    if (isPlainObject(ev.replace)) {
      for (const outId of toList(ev.replace.out)) {
        active.delete(outId);
        docked.delete(outId);
        dimmedStreak.delete(outId);
      }
      for (const inId of toList(ev.replace.in)) {
        active.add(inId);
        docked.delete(inId);
      }
    }
    if (ev.solo) {
      const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
      const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
      const soloSet = new Set(soloIds);
      for (const curId of Array.from(active)) {
        if (!soloSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
          active.delete(curId);
          dimmedStreak.delete(curId);
        }
      }
      for (const id of soloIds) {
        active.add(id);
        docked.delete(id);
      }
    }
    for (const rId of toList(ev.retire)) {
      active.delete(rId);
      docked.delete(rId);
      dimmedStreak.delete(rId);
    }
    if (ev.dockChip) {
      const list = Array.isArray(ev.dockChip) ? ev.dockChip : [ev.dockChip];
      for (const item of list) {
        const id = isPlainObject(item) ? String(item.id || item.part || '') : String(item || '');
        if (id) {
          active.add(id);
          docked.add(id);
          dimmedStreak.delete(id);
        }
      }
    }
    for (const id of [...toList(ev.reveal), ...toList(ev.show), ...toList(ev.unknown)]) {
      active.add(id);
      docked.delete(id);
    }

    const fEv = extractFocusEvent(ev);
    if (fEv.hasOp) {
      if (fEv.isRelease) {
        activeFocus = new Set();
        hasDimmedFocus = false;
      } else {
        activeFocus = new Set(fEv.targets);
        hasDimmedFocus = activeFocus.size > 0;
      }
    }
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const { parts: scParts, anchors: scAnchors } = partsForScene(sc.id);
    for (const id of toList(sc.initialParts)) {
      active.add(id);
      docked.delete(id);
    }

    const beats = Array.isArray(sc.beats) ? sc.beats : [];
    for (let bi = 0; bi < beats.length; bi++) {
      const beat = beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const isSoloLayout = String(beat.layout || sc.layout || '').toLowerCase() === 'solo';

      applyEvent({
        landmarks: beat.landmarks,
        replace: beat.replace,
        solo: beat.solo,
        retire: beat.retire,
        dockChip: beat.dockChip,
        reveal: beat.reveal,
        show: beat.show,
        unknown: beat.unknown,
        spotlight: beat.spotlight,
        focus: beat.focus,
        release: beat.release,
      }, scParts, scAnchors);

      let beatMaxPanels = countDistinctActivePanels(
        new Set([...active].filter((id) => !docked.has(id))),
        scParts,
        scAnchors,
        landmarks,
        isSoloLayout,
      );

      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (const sub of subCues) {
        applyEvent(sub, scParts, scAnchors);
        const snap = countDistinctActivePanels(
          new Set([...active].filter((id) => !docked.has(id))),
          scParts,
          scAnchors,
          landmarks,
          isSoloLayout,
        );
        if (snap.totalCount > beatMaxPanels.totalCount) beatMaxPanels = snap;
      }

      if (beatMaxPanels.totalCount >= 3) {
        fails.push({
          field: `${bp}.antiCollage`,
          msg: `simultaneous collage of ${beatMaxPanels.totalCount} boxed panels (${beatMaxPanels.panelIds.join(', ')}) active in one beat without sequential retire/replace/solo`,
          fix: 'sequence panels one-by-one using retire, replace: { out, in }, solo, or dockChip instead of displaying >= 3 panels at once',
        });
      }

      // Check lingering dimmed full-size panels across >= 2 consecutive beats
      const settledPanels = countDistinctActivePanels(
        new Set([...active].filter((id) => !docked.has(id))),
        scParts,
        scAnchors,
        landmarks,
        isSoloLayout,
      );

      for (const pid of Array.from(dimmedStreak.keys())) {
        if (!active.has(pid) || docked.has(pid)) dimmedStreak.delete(pid);
      }

      for (const pid of settledPanels.panelIds) {
        if (hasDimmedFocus && !isFocusedTarget(pid, activeFocus)) {
          const next = (dimmedStreak.get(pid) || 0) + 1;
          dimmedStreak.set(pid, next);
          if (next >= 2) {
            fails.push({
              field: `${bp}.antiCollage`,
              msg: `dimmed full-size panel "${pid}" lingers across ${next} consecutive beats without retiring or docking as dockChip`,
              fix: `retire "${pid}", replace it, solo the new figure, or dock it via dockChip instead of leaving dimmed panels on plate`,
            });
          }
        } else {
          dimmedStreak.set(pid, 0);
        }
      }
    }
  }
}

function classifyStagePartRole(id, parts) {
  const def = isPlainObject(parts?.[id]) ? parts[id] : {};
  const kind = String(def.kind || '').toLowerCase();
  const role = String(def.role || '').toLowerCase();
  const idStr = String(id || '');

  const isGeometry = def.geometry === true
    || def.isGeometry === true
    || def.cutaway === true
    || GEOMETRY_PART_KINDS.has(kind)
    || GEOMETRY_PART_KINDS.has(role)
    || (
      !STATIC_PLATE_KINDS.has(kind)
      && !STATIC_PLATE_KINDS.has(role)
      && GEOMETRY_ID_RE.test(idStr)
    );

  const isStaticPlate = !isGeometry && (
    STATIC_PLATE_KINDS.has(kind)
    || STATIC_PLATE_KINDS.has(role)
    || Boolean((def.math || def.label) && !def.draw && !def.layers)
    || /(?:table|card|formula|eq(?:uation)?|text|plate|note|summary|callout|chip|badge)/i.test(idStr)
  );

  return { isGeometry, isStaticPlate, kind, role };
}

function collectBeatNarrationText(beat) {
  const raw = Array.isArray(beat?.narration)
    ? beat.narration.join(' ')
    : (beat?.narration ?? beat?.say ?? '');
  return typeof raw === 'string' ? raw : String(raw || '');
}

function runStaticTableCausalClaimCheck(episode, assetsInfo, fails) {
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const active = new Set();

  const partsForScene = (sceneId) => {
    const sc = assetsInfo.byScene?.[sceneId];
    return { ...assetsInfo.global.parts, ...(sc?.parts || {}) };
  };

  const applyStageEvent = (ev, beatStageIds) => {
    if (!isPlainObject(ev)) return;
    if (isPlainObject(ev.replace)) {
      for (const outId of toList(ev.replace.out)) active.delete(outId);
      for (const inId of toList(ev.replace.in)) {
        active.add(inId);
        beatStageIds.add(inId);
      }
    }
    if (ev.solo != null) {
      const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
      const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
      active.clear();
      for (const id of soloIds) {
        active.add(id);
        beatStageIds.add(id);
      }
    }
    for (const rId of toList(ev.retire)) active.delete(rId);
    for (const id of [...toList(ev.reveal), ...toList(ev.show), ...toList(ev.unknown)]) {
      active.add(id);
      beatStageIds.add(id);
    }
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const scParts = partsForScene(sc.id);
    for (const id of toList(sc.initialParts)) active.add(id);

    const beats = Array.isArray(sc.beats) ? sc.beats : [];
    for (let bi = 0; bi < beats.length; bi++) {
      const beat = beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;

      const beatStageIds = new Set(active);
      applyStageEvent(beat, beatStageIds);
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (const sub of subCues) applyStageEvent(sub, beatStageIds);

      const plainNarr = stripPauseTags(collectBeatNarrationText(beat));
      const claimMatch = CAUSAL_GEOMETRIC_CLAIM_RE.exec(plainNarr);
      if (!claimMatch) continue;

      const showsList = Array.isArray(beat.shows) ? beat.shows : [];
      const hasVisualProofCue = showsList.some((sh) => {
        if (!isPlainObject(sh)) return false;
        const shKind = String(sh.kind || '').toLowerCase();
        const isProofKind = shKind === 'contrast' || shKind === 'cutaway' || sh.cutaway === true;
        if (!isProofKind) return false;
        const targets = [...toList(sh.target), ...toList(sh.targets)];
        return targets.some((tid) => classifyStagePartRole(tid, scParts).isGeometry);
      });
      if (hasVisualProofCue) continue;

      const stageRoles = [...beatStageIds].map((id) => ({ id, ...classifyStagePartRole(id, scParts) }));
      const showTargets = showsList.flatMap((sh) => (
        isPlainObject(sh) ? [...toList(sh.target), ...toList(sh.targets)] : []
      ));
      const showRoles = showTargets.map((id) => ({ id, ...classifyStagePartRole(id, scParts) }));

      const stageHasGeometry = stageRoles.some((r) => r.isGeometry);
      const stageHasStaticPlate = stageRoles.some((r) => r.isStaticPlate);
      const showsHaveGeometry = showRoles.some((r) => r.isGeometry);
      const showsOnlyStatic = showRoles.length > 0 && !showsHaveGeometry && showRoles.some((r) => r.isStaticPlate);

      if ((!stageHasGeometry && (stageHasStaticPlate || showsOnlyStatic)) || (stageHasStaticPlate && showsOnlyStatic)) {
        fails.push({
          rule: 'static-table-causal-claim',
          field: `${bp}.static-table-causal-claim`,
          msg: `beat "${beat.id || bp}" makes causal/geometric/area claim (${JSON.stringify(claimMatch[0])}) while stage holds only a static table/text plate without a contrast/cutaway visual proof cue targeting geometry/plot parts`,
          fix: `cut or zoom to a geometry/plot part and add shows[]: { ..., kind: "contrast" | "cutaway", target: "<geometryPart>" } on ${bp}`,
        });
      }
    }
  }
}

const ASSETS_WORKED_MATH_RE = /\b(?:S\.(?:eq|focusNum)\s*\(|formulaTex\b|pluggedTex\b|workedCalc\b|(?:dotUnroll|addBias)\s*\(|Math\.(?:exp|expm1|log|log10|log2|log1p|pow|tanh|sinh|cosh|atan2)\s*\()/;
const ASSETS_TRANSFORM_HELPER_RE = /\b(?:softmax|sigmoid|relu|gelu|softplus|matMul|matmul|dotProduct|crossProduct|project(?:Vec|Vector|Point|Points|Onto|ion)?|eigen(?:val|vec|decomp|Solve|pair)?|pcaTransform|svd|bayesUpdate|posterior|likelihood|michaelisMenten|hillKinetics|reactionRate|fourier|fft|dft|convolve|superpose|superposition|waveSum|waveSuperposition|standardize|zScore|normalize|normalCdf|normalPdf|tCdf|tPdf|quantile|invNorm|derivative|gradientStep|gradientDescent|integrate|riemannSum)\s*(?:\(|[:=]\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>))/;

function scanAssetsForMathTransforms(assetsInfo) {
  if (!assetsInfo) return null;
  for (const [id, def] of Object.entries(assetsInfo.allParts || {})) {
    if (!isPlainObject(def)) continue;
    if (typeof def.formulaTex === 'string' && def.formulaTex.trim()) {
      return { matched: true, label: `${id}.formulaTex`, reason: `worked math/transform in assets.js ("${id}.formulaTex")` };
    }
    if (typeof def.pluggedTex === 'string' && def.pluggedTex.trim()) {
      return { matched: true, label: `${id}.pluggedTex`, reason: `worked math/transform in assets.js ("${id}.pluggedTex")` };
    }
    if (def.focusNum || def.workedCalc || def.transform) {
      const key = def.focusNum ? 'focusNum' : (def.workedCalc ? 'workedCalc' : 'transform');
      return { matched: true, label: `${id}.${key}`, reason: `worked math/transform in assets.js ("${id}.${key}")` };
    }
  }

  const srcRaw = typeof assetsInfo.rawSrc === 'string'
    ? assetsInfo.rawSrc
    : (assetsInfo.assetsPath && fs.existsSync(assetsInfo.assetsPath) ? fs.readFileSync(assetsInfo.assetsPath, 'utf8') : '');
  if (!srcRaw) return null;

  const src = srcRaw
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/[^\r\n]*/g, '$1 ');

  const mWorked = ASSETS_WORKED_MATH_RE.exec(src);
  if (mWorked) {
    const label = mWorked[0].replace(/\s*\($/, '').trim();
    return { matched: true, label, reason: `worked math/transform in assets.js ("${label}")` };
  }
  const mHelper = ASSETS_TRANSFORM_HELPER_RE.exec(src);
  if (mHelper) {
    const label = mHelper[0].replace(/\s*(?:\(|[:=][\s\S]*)$/, '').trim();
    return { matched: true, label, reason: `worked math/transform in assets.js ("${label}")` };
  }
  return null;
}

function evaluateMechanismCutaway(episode, assetsInfo) {
  const scenes = Array.isArray(episode?.scenes) ? episode.scenes : [];
  const allBeats = [];
  for (const sc of scenes) {
    if (isPlainObject(sc) && Array.isArray(sc.beats)) {
      for (const b of sc.beats) if (isPlainObject(b)) allBeats.push(b);
    }
  }

  let reason = null;
  if (episode?.meta?.hasMathTransform === true) reason = 'meta.hasMathTransform';
  else if (episode?.meta?.hasLookupTrap === true) reason = 'meta.hasLookupTrap';

  if (!reason && assetsInfo?.ok) {
    for (const [id, def] of Object.entries(assetsInfo.allParts || {})) {
      if (!isPlainObject(def)) continue;
      const kind = String(def.kind || '').toLowerCase();
      const role = String(def.role || '').toLowerCase();
      if (kind === 'table' || role === 'table') {
        reason = `lookup table part "${id}"`;
        break;
      }
    }
  }

  if (!reason) {
    for (const b of allBeats) {
      if (toList(b.rejected).length > 0 || (Array.isArray(b.subCues) && b.subCues.some((sub) => toList(sub?.rejected).length > 0))) {
        reason = `rejected lookup/trap candidate in beat "${b.id || '?'}"`;
        break;
      }
      const plain = stripPauseTags(collectBeatNarrationText(b));
      const claimText = (Array.isArray(b.shows) ? b.shows : []).map((sh) => String(sh?.claim || '')).join(' ');
      const combined = `${plain} ${claimText}`;
      const mTrap = LOOKUP_TRAP_RE.exec(combined);
      if (mTrap) {
        reason = `lookup trap ("${mTrap[0]}")`;
        break;
      }
      const mTx = MATH_TRANSFORM_RE.exec(combined);
      if (mTx) {
        reason = `mathematical transformation ("${mTx[0]}")`;
        break;
      }
    }
  }

  if (!reason) {
    const assetsTx = scanAssetsForMathTransforms(assetsInfo);
    if (assetsTx) reason = assetsTx.reason;
  }

  const hasCutaway = allBeats.some((b) => Array.isArray(b.shows) && b.shows.some((sh) => (
    isPlainObject(sh) && (sh.cutaway === true || String(sh.kind || '').toLowerCase() === 'cutaway')
  )));

  return {
    needed: Boolean(reason),
    reason,
    hasCutaway,
    ok: !reason || hasCutaway,
  };
}

const GREEK_TEX_RE = /\\(?:alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|varrho|sigma|varsigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega)\b/;
const SYMBOLIC_TEX_IDENT_RE = new RegExp(
  `(?:(?<!\\\\)\\b[a-zA-Z]\\b|${GREEK_TEX_RE.source}|\\\\(?:mathrm|operatorname|text|mathbf|boldsymbol|mathit|mathsf)\\s*\\{\\s*[A-Za-z][A-Za-z0-9]*\\s*\\}|\\\\(?:bar|hat|tilde|vec|dot)\\s*\\{\\s*(?:[a-zA-Z]|${GREEK_TEX_RE.source})\\s*\\}|(?:[a-zA-Z]|${GREEK_TEX_RE.source})\\^\\*)`,
);

function inspectTexForWorkedPlugged(tex) {
  const raw = String(tex || '').trim();
  if (!raw) {
    return { hasPluggedNumericCalc: false, hasPluggedPlaceholderCalc: false, hasInlineSymbolicRecipe: false, operandCount: 0 };
  }
  const cleaned = raw
    .replace(/\\(?:color|textcolor)\s*\{[^}]*\}/g, ' ')
    .replace(/_(?:\{(?:[^{}]|\{[^}]*\})*\}|[A-Za-z0-9])/g, ' ');
  const hasArithmeticOp = /\\dfrac|\\frac|\\times|\\cdot|\\pm|\\div|\\sqrt|\^|\+|-/.test(cleaned);

  const withoutPlaceholders = cleaned.replace(/\{\s*[A-Za-z_][A-Za-z0-9_.-]*\s*\}/g, ' ');
  const numMatches = withoutPlaceholders.match(/(?<![A-Za-z_])\d+(?:\.\d+)?(?![A-Za-z_])/g) || [];
  const placeholderMatches = cleaned.match(/\{\s*[A-Za-z_][A-Za-z0-9_.-]*\.[A-Za-z0-9_.-]*\s*\}/g) || [];
  const hasExpLiteral = /(?:e\s*\^\s*\{?\s*-?\d+(?:\.\d+)?\s*\}?|\bexp\s*\(\s*-?\d+(?:\.\d+)?\s*\))/i.test(withoutPlaceholders);

  const hasPluggedNumericCalc = hasArithmeticOp && (numMatches.length >= 2 || (hasExpLiteral && numMatches.length >= 1));
  const hasPluggedPlaceholderCalc = hasArithmeticOp && placeholderMatches.length >= 2;

  const segments = cleaned.split(/=|\\propto|\\approx|\\equiv|\\to|\\mapsto/);
  const hasInlineSymbolicRecipe = segments.some((seg) => {
    const s = seg.trim();
    if (!s || !/\\dfrac|\\frac|\\times|\\cdot|\\pm|\\div|\\sqrt|\^|\+|-/.test(s)) return false;
    if (/\{\s*[A-Za-z_][A-Za-z0-9_.-]*\.[A-Za-z0-9_.-]*\s*\}/.test(s)) return false;
    if (/(?<![A-Za-z_])\d+(?:\.\d+)?(?![A-Za-z_])/.test(s)) return false;
    return SYMBOLIC_TEX_IDENT_RE.test(s);
  });

  const operandCount = Math.max(
    hasPluggedNumericCalc ? (numMatches.length >= 2 ? 2 : 1) : 0,
    hasPluggedPlaceholderCalc ? placeholderMatches.length : 0,
  );

  return {
    hasPluggedNumericCalc,
    hasPluggedPlaceholderCalc,
    hasInlineSymbolicRecipe,
    operandCount,
  };
}

function extractPartMathTex(def) {
  if (!isPlainObject(def)) return '';
  if (typeof def.pluggedTex === 'string' && def.pluggedTex.trim()) return def.pluggedTex;
  if (def.math != null) {
    const tex = typeof def.math === 'string' ? def.math : (def.math.tex ?? def.math.latex ?? '');
    if (typeof tex === 'string' && tex.trim()) return tex;
  }
  if (typeof def.formulaTex === 'string' && def.formulaTex.trim()) return def.formulaTex;
  return '';
}

function isPrereqWaived(episode, beat, partDef, partId) {
  const candidates = [beat?.prereqKnows, partDef?.prereqKnows, episode?.meta?.prereqKnows, episode?.prereqKnows];
  const keys = [beat?.concept, partDef?.concept, partId, beat?.id, '*', 'default'].filter(Boolean);
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 2) return true;
    if (isPlainObject(val)) {
      for (const k of keys) {
        if (typeof val[k] === 'number' && Number.isFinite(val[k]) && val[k] >= 2) return true;
      }
    }
  }
  return false;
}

function isSymbolicFormulaPart(partId, partDef) {
  if (!isPlainObject(partDef)) return /(?:formula|recipe)/i.test(String(partId || ''));
  const kind = String(partDef.kind || '').toLowerCase();
  const role = String(partDef.role || '').toLowerCase();
  if (kind === 'formula' || role === 'formula' || role === 'recipe') return true;
  if (typeof partDef.formulaTex === 'string' && partDef.formulaTex.trim() && !partDef.pluggedTex) {
    const fInfo = inspectTexForWorkedPlugged(partDef.formulaTex);
    if (!fInfo.hasPluggedNumericCalc && !fInfo.hasPluggedPlaceholderCalc && (fInfo.hasInlineSymbolicRecipe || /=|\\propto/.test(partDef.formulaTex))) {
      return true;
    }
  }
  if (partDef.math != null) {
    const tex = typeof partDef.math === 'string' ? partDef.math : (partDef.math.tex ?? partDef.math.latex ?? '');
    const info = inspectTexForWorkedPlugged(tex);
    if (!info.hasPluggedNumericCalc && !info.hasPluggedPlaceholderCalc && (info.hasInlineSymbolicRecipe || /=|\\propto/.test(tex))) {
      return true;
    }
  }
  return /(?:formula|recipe)/i.test(String(partId || '')) && !partDef.worked;
}

function countValidProvenanceCues(beat) {
  let count = 0;
  const subCues = Array.isArray(beat?.subCues) ? beat.subCues : [];
  for (const sub of subCues) {
    const p = sub?.provenance;
    if (isPlainObject(p) && typeof p.symbol === 'string' && p.symbol.trim() && (p.meaning || p.color)) {
      count += 1;
    }
  }
  if (Array.isArray(beat?.provenance)) {
    for (const p of beat.provenance) {
      if (isPlainObject(p) && typeof p.symbol === 'string' && p.symbol.trim() && (p.meaning || p.color)) {
        count += 1;
      }
    }
  }
  return count;
}

function runFormulaProvenanceCheck(episode, assetsInfo, fails) {
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  let seenSymbolicFormula = false;

  const partsForScene = (sceneId) => {
    const sc = assetsInfo.byScene?.[sceneId];
    return { ...assetsInfo.global.parts, ...(sc?.parts || {}) };
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const scParts = partsForScene(sc.id);
    const beats = Array.isArray(sc.beats) ? sc.beats : [];

    for (let bi = 0; bi < beats.length; bi++) {
      const beat = beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;

      const beatPartIds = new Set([
        ...toList(beat.reveal),
        ...toList(beat.show),
        ...toList(beat.solo?.parts ?? beat.solo?.in ?? beat.solo),
        ...toList(beat.replace?.in),
        ...(Array.isArray(beat.shows) ? beat.shows.flatMap((sh) => (isPlainObject(sh) ? toList(sh.target) : [])) : []),
      ]);
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (const sub of subCues) {
        if (!isPlainObject(sub)) continue;
        for (const id of [
          ...toList(sub.reveal),
          ...toList(sub.show),
          ...toList(sub.solo?.parts ?? sub.solo?.in ?? sub.solo),
          ...toList(sub.replace?.in),
        ]) beatPartIds.add(id);
      }

      let beatRevealsSymbolic = false;
      for (const pid of beatPartIds) {
        if (isSymbolicFormulaPart(pid, scParts[pid])) beatRevealsSymbolic = true;
      }

      const provenanceCues = countValidProvenanceCues(beat);
      const checkedParts = new Set();

      for (const pid of beatPartIds) {
        if (checkedParts.has(pid)) continue;
        checkedParts.add(pid);
        const def = scParts[pid];
        const tex = extractPartMathTex(def);
        if (!isPlainObject(def) || !tex) continue;
        const info = inspectTexForWorkedPlugged(tex);

        const isExplicitWorked = def.worked === true
          || String(def.kind || '').toLowerCase() === 'worked'
          || String(def.role || '').toLowerCase() === 'worked'
          || beat.worked === true;

        const triggers = info.hasPluggedNumericCalc
          || (isExplicitWorked && (info.hasPluggedNumericCalc || info.hasPluggedPlaceholderCalc))
          || (info.hasPluggedPlaceholderCalc && !info.hasInlineSymbolicRecipe);

        if (!triggers) continue;
        if (isPrereqWaived(episode, beat, def, pid)) continue;

        const declaredFormulaPart = beat.formulaPart || def.formulaPart || null;
        const hasPartFormulaTex = typeof def.formulaTex === 'string' && def.formulaTex.trim().length > 0;
        const hasSymbolic = Boolean(
          (declaredFormulaPart && assetsInfo.allTargets.has(String(declaredFormulaPart)))
          || seenSymbolicFormula
          || beatRevealsSymbolic
          || hasPartFormulaTex
          || info.hasInlineSymbolicRecipe,
        );
        const neededCues = info.operandCount >= 2 ? 2 : 1;
        const missing = [];
        if (!hasSymbolic) missing.push('symbolic formula recipe (formulaPart or prior/paired symbolic equation)');
        if (provenanceCues < neededCues) {
          missing.push(`at least ${neededCues} operand provenance subCue(s) (found ${provenanceCues})`);
        }
        if (missing.length > 0) {
          fails.push({
            rule: 'formula-provenance-missing',
            field: `${bp}.formula-provenance-missing`,
            msg: `worked plugged math part "${pid}" in beat "${beat.id || bp}" is missing ${missing.join(' and ')}`,
            fix: `reveal the symbolic formula first (formulaPart) and bind operand subCues with provenance: { symbol, meaning, color }, or waive via prereqKnows >= 2`,
          });
        }
      }

      if (beatRevealsSymbolic || beat.formulaPart) {
        seenSymbolicFormula = true;
      }
    }
  }
}

function normalizeAngleName(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'geometric' || s === 'geometry') return 'geometrical';
  if (s === 'logic') return 'logical';
  if (s === 'math') return 'mathematical';
  return s;
}

function runFourAngleCoverageCheck(episode, seenBeatIds, draft, fails) {
  const covered = new Set();
  let hasAnyDeclaration = false;

  const metaAngles = episode?.meta?.angles ?? episode?.angles;
  if (metaAngles != null) {
    hasAnyDeclaration = true;
    if (!isPlainObject(metaAngles)) {
      fails.push({
        rule: 'four-angle-coverage',
        field: 'meta.angles',
        msg: 'meta.angles must be an object mapping logical, mathematical, visual, geometrical to beat ID(s)',
        fix: 'set meta.angles: { logical: [...], mathematical: [...], visual: [...], geometrical: [...] }',
      });
    } else {
      for (const [rawKey, val] of Object.entries(metaAngles)) {
        const angle = normalizeAngleName(rawKey);
        const beatIds = toList(val);
        if (beatIds.length === 0) continue;
        let hasValidBeat = false;
        for (const bid of beatIds) {
          if (!seenBeatIds.has(bid)) {
            fails.push({
              rule: 'four-angle-coverage',
              field: `meta.angles.${rawKey}`,
              msg: `meta.angles.${rawKey} references unknown beat id "${bid}"`,
              fix: `map meta.angles.${rawKey} to declared beat id(s) in scenes[*].beats[*]`,
            });
          } else {
            hasValidBeat = true;
          }
        }
        if (hasValidBeat && REQUIRED_ANGLES.includes(angle)) {
          covered.add(angle);
        }
      }
    }
  }

  const scenes = Array.isArray(episode?.scenes) ? episode.scenes : [];
  for (const sc of scenes) {
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    for (const beat of sc.beats) {
      if (!isPlainObject(beat)) continue;
      const beatAngles = [...toList(beat.angles), ...toList(beat.angle)];
      if (beatAngles.length > 0) hasAnyDeclaration = true;
      for (const rawA of beatAngles) {
        const norm = normalizeAngleName(rawA);
        if (REQUIRED_ANGLES.includes(norm)) covered.add(norm);
      }
    }
  }

  if (!draft || hasAnyDeclaration) {
    const missing = REQUIRED_ANGLES.filter((a) => !covered.has(a));
    if (missing.length > 0) {
      fails.push({
        rule: 'four-angle-coverage',
        field: 'meta.angles',
        msg: `missing 4-angle transfer intuition coverage for: ${missing.join(', ')}`,
        fix: 'cover all four angles (logical, mathematical, visual, geometrical) via meta.angles or beat angles[]',
      });
    }
  }
}

const RUNTIME_PACING_DEFAULTS = Object.freeze({
  attentionLeadSec: 0.12,
  retireDurSec: 0.6,
  breathSec: 0.3,
  enterDurSec: 0.9,
  revealDurSec: 0.4,
  cutawayRetireDurSec: 0.35,
  cutawayBreathSec: 0.10,
  cutawayEnterDurSec: 0.45,
  cutawayReturnEnterDurSec: 0.40,
  contrastRetireDurSec: 0.4,
  contrastEnterDurSec: 0.45,
});

const FORMULA_PART_KINDS = new Set(['formula', 'equation', 'recipe', 'worked']);

function roundLintSec(v) {
  return Number(Number(v || 0).toFixed(4));
}

function roundEstSec(v) {
  return Number(Number(v || 0).toFixed(2));
}

function resolveLintAudioPreset(episode, opts = {}) {
  const rawName = String(opts.preset || episode?.audio?.preset || 'calm-tutor').trim();
  const presetName = AUDIO_PRESETS[rawName] ? rawName : 'calm-tutor';
  return {
    presetName,
    preset: AUDIO_PRESETS[presetName],
  };
}

function resolveDraftTargetWpm(episode, presetName, preset, opts = {}) {
  const optTarget = toFiniteNumber(opts.targetWpm);
  if (optTarget != null && optTarget > 0) return Math.max(60, optTarget);

  const epAdaptiveTarget = toFiniteNumber(episode?.audio?.adaptiveWpm?.target);
  if (epAdaptiveTarget != null && epAdaptiveTarget > 0) return Math.max(60, epAdaptiveTarget);

  const epWpmTarget = toFiniteNumber(episode?.audio?.wpmTarget);
  if (epWpmTarget != null && epWpmTarget > 0) return Math.max(60, epWpmTarget);

  const optProfileWpm = toFiniteNumber(opts.profile?.wpmTarget);
  if (optProfileWpm != null && optProfileWpm > 0) return Math.max(60, optProfileWpm);

  if (presetName === 'calm-tutor') {
    let baseWpm = CALM_TUTOR_WPM_BOUNDS.target;
    try {
      const prof = loadProfile();
      const profWpm = toFiniteNumber(prof?.wpmTarget);
      if (profWpm != null && profWpm > 0) baseWpm = profWpm;
    } catch {
      // Fallback cleanly to CALM_TUTOR_WPM_BOUNDS.target if profile is unreadable
    }
    if (episode?.audio?.adaptiveWpm === false) {
      const rate = toFiniteNumber(opts.rate) ?? toFiniteNumber(episode?.audio?.rate);
      if (rate != null && rate > 0) {
        return Math.max(60, Math.round(baseWpm * (rate / CALM_PRESET.rate)));
      }
    }
    return Math.max(60, baseWpm);
  }

  const rate = toFiniteNumber(opts.rate) ?? toFiniteNumber(episode?.audio?.rate) ?? preset.rate ?? 1.0;
  const scaled = Math.round(CALM_TUTOR_WPM_BOUNDS.target * (rate / CALM_PRESET.rate));
  return Math.max(60, scaled);
}

function resolveLintLeadSec(beat, preset = CALM_PRESET, hasAudioContent = true) {
  const explicit = toFiniteNumber(beat?.holds?.leadSec)
    ?? toFiniteNumber(beat?.audioLead)
    ?? toFiniteNumber(beat?.leadSec);
  if (explicit != null) return Math.max(0, explicit);
  return hasAudioContent ? (preset.leadSec ?? CALM_PACING_BOUNDS.leadSec) : 0;
}

function resolveLintPostHoldSec(beat, preset = CALM_PRESET) {
  const explicit = toFiniteNumber(beat?.holds?.postSec)
    ?? toFiniteNumber(beat?.audioHold)
    ?? toFiniteNumber(beat?.holdSec);
  if (explicit != null) return Math.max(0, explicit);
  if (beat && beat.stop === 'compute') {
    return preset.computeHoldSec ?? preset.predictHoldSec ?? preset.holdSec ?? CALM_PACING_BOUNDS.computeHoldSec;
  }
  if (beat && (beat.think || beat.predict || beat.stop)) {
    return preset.predictHoldSec ?? preset.holdSec ?? CALM_PACING_BOUNDS.predictHoldSec;
  }
  if (beat && beat.result) {
    return preset.resultHoldSec ?? preset.holdSec ?? CALM_PACING_BOUNDS.resultHoldSec;
  }
  return preset.holdSec ?? CALM_PACING_BOUNDS.holdSec;
}

function computeBeatDurationEstimate(beat, { sceneId = 's01', beatIndex = 0, preset = CALM_PRESET, targetWpm = CALM_TUTOR_WPM_BOUNDS.target, numbers = null } = {}) {
  const beatId = String(beat?.id || beat?.name || `${sceneId}.${String.fromCharCode(97 + beatIndex)}`);
  const rawText = collectBeatNarrationText(beat);
  const text = isPlainObject(numbers) ? interpolateNumbersInText(rawText, numbers) : rawText;
  const segs = parsePauseSegments(text);
  const words = countSpokenWords(text);
  const spokenSecRaw = words > 0 ? (words * 60) / targetWpm : 0;
  const pauseSecRaw = segs.reduce((sum, s) => sum + (s.kind === 'pause' ? s.sec : 0), 0);
  const hasAudio = words > 0 || pauseSecRaw > 0;
  const leadSecRaw = resolveLintLeadSec(beat, preset, hasAudio);
  const holdSecRaw = resolveLintPostHoldSec(beat, preset);
  const minBeatDurRaw = hasAudio ? (leadSecRaw + spokenSecRaw + pauseSecRaw + holdSecRaw) : holdSecRaw;
  const explicitDur = toFiniteNumber(beat?.durSec) ?? toFiniteNumber(beat?.dur);
  const estDurSecRaw = explicitDur != null && explicitDur > minBeatDurRaw ? explicitDur : minBeatDurRaw;

  return {
    rawDurSec: estDurSecRaw,
    entry: {
      beatId,
      sceneId,
      words,
      spokenSec: roundEstSec(spokenSecRaw),
      pauseSec: roundEstSec(pauseSecRaw),
      leadSec: roundEstSec(leadSecRaw),
      holdSec: roundEstSec(holdSecRaw),
      estDurSec: roundEstSec(estDurSecRaw),
    },
  };
}

/**
 * Estimate pre-TTS duration (`estDurSec`) for a single beat using target WPM,
 * parsed inline `[pause ...]` tags, and preset/override holds.
 */
export function estimateBeatDuration(beat, opts = {}) {
  const episode = opts.episode || null;
  const resolved = resolveLintAudioPreset(episode, opts);
  const targetWpm = resolveDraftTargetWpm(episode, resolved.presetName, resolved.preset, opts);
  const { entry } = computeBeatDurationEstimate(beat, {
    sceneId: String(opts.sceneId || beat?.sceneId || 's01'),
    beatIndex: Number.isInteger(opts.beatIndex) ? opts.beatIndex : 0,
    preset: resolved.preset,
    targetWpm,
    numbers: opts.numbers || null,
  });
  return entry;
}

/**
 * Estimate pre-TTS total and per-beat durations (`estDurSec`) for an entire episode
 * before Kokoro TTS synthesis.
 */
export function estimateEpisodeDuration(episode, opts = {}) {
  const resolved = resolveLintAudioPreset(episode, opts);
  const targetWpm = resolveDraftTargetWpm(episode, resolved.presetName, resolved.preset, opts);
  const scenes = Array.isArray(episode?.scenes)
    ? episode.scenes
    : (Array.isArray(episode?.beats) ? [{ id: 's01', beats: episode.beats }] : []);

  const beats = [];
  let totalDurRaw = 0;
  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const sceneId = String(sc.id || `s${String(si + 1).padStart(2, '0')}`);
    const scBeats = Array.isArray(sc.beats) ? sc.beats : [];
    for (let bi = 0; bi < scBeats.length; bi++) {
      const beat = scBeats[bi];
      if (!isPlainObject(beat)) continue;
      const { rawDurSec, entry } = computeBeatDurationEstimate(beat, {
        sceneId,
        beatIndex: bi,
        preset: resolved.preset,
        targetWpm,
        numbers: opts.numbers || null,
      });
      beats.push(entry);
      totalDurRaw += rawDurSec;
    }
  }

  return {
    preset: resolved.presetName,
    targetWpm: Number(Number(targetWpm).toFixed(1)),
    estDurSec: roundEstSec(totalDurRaw),
    beats,
  };
}

function lookupLintBeatCue(cues, beatId) {
  if (!cues || !beatId) return null;
  if (isPlainObject(cues.beats) && cues.beats[beatId]) return cues.beats[beatId];
  if (Array.isArray(cues.beatList)) {
    return cues.beatList.find((b) => b && b.beatId === beatId) || null;
  }
  if (Array.isArray(cues.beats)) {
    return cues.beats.find((b) => b && b.beatId === beatId) || null;
  }
  return null;
}

function buildLintBeatTiming(beat, beatCue, startCursor, timingOpts = {}) {
  const bStart = roundLintSec(startCursor);
  if (
    beatCue
    && Number.isFinite(Number(beatCue.durSec))
    && Number(beatCue.durSec) > 0
    && Array.isArray(beatCue.clauses)
  ) {
    const durSec = Number(beatCue.durSec);
    const leadSec = Number(beatCue.leadSec) || 0;
    const holdSec = Number(beatCue.holdSec) || 0;
    const bEnd = roundLintSec(bStart + durSec);
    const vStart = roundLintSec(bStart + leadSec);
    const clauses = beatCue.clauses.map((cl, idx) => ({
      index: cl.index != null ? cl.index : idx,
      start: roundLintSec(vStart + Number(cl.beatStartSec || 0)),
      end: roundLintSec(vStart + Number(cl.beatEndSec || 0)),
    }));
    const pauses = (Array.isArray(beatCue.pauses) ? beatCue.pauses : []).map((p, idx) => ({
      index: p.index != null ? p.index : idx,
      start: roundLintSec(vStart + Number(p.beatStartSec || 0)),
      end: roundLintSec(vStart + Number(p.beatEndSec || 0)),
    }));
    const lastAudio = Math.max(
      vStart,
      clauses.length ? clauses[clauses.length - 1].end : vStart,
      pauses.length ? pauses[pauses.length - 1].end : vStart,
    );
    const voiceEnd = roundLintSec(Math.min(bEnd, Math.max(vStart, lastAudio)));
    return {
      start: bStart,
      end: bEnd,
      dur: roundLintSec(durSec),
      leadSec: roundLintSec(leadSec),
      holdSec: roundLintSec(holdSec),
      voiceStart: vStart,
      voiceEnd,
      clauses,
      pauses,
    };
  }

  const preset = timingOpts.preset || CALM_PRESET;
  const wpm = toFiniteNumber(timingOpts.targetWpm) || BEAT_PACING_BOUNDS.draftTargetWpm;
  const rawNarration = collectBeatNarrationText(beat);
  const narration = isPlainObject(timingOpts.numbers)
    ? interpolateNumbersInText(rawNarration, timingOpts.numbers)
    : rawNarration;
  const segs = parsePauseSegments(narration);
  const hasSpeech = segs.some((s) => s.kind === 'speech');
  const hasAnySeg = segs.length > 0;
  const leadSec = resolveLintLeadSec(beat, preset, hasAnySeg);
  const holdSec = resolveLintPostHoldSec(beat, preset);

  let cursor = 0;
  const clauses = [];
  const pauses = [];
  let ci = 0;
  let pi = 0;
  const vStart = roundLintSec(bStart + leadSec);

  for (const seg of segs) {
    if (seg.kind === 'speech') {
      const w = countSpokenWords(seg.text);
      const dur = w > 0 ? roundLintSec(Math.max(0.35, (w * 60) / wpm)) : 0;
      clauses.push({
        index: ci++,
        start: roundLintSec(vStart + cursor),
        end: roundLintSec(vStart + cursor + dur),
      });
      cursor += dur;
    } else if (seg.kind === 'pause') {
      const dur = roundLintSec(seg.sec);
      pauses.push({
        index: pi++,
        start: roundLintSec(vStart + cursor),
        end: roundLintSec(vStart + cursor + dur),
      });
      cursor += dur;
    }
  }

  const clipDurSec = roundLintSec(cursor);
  const explicitDur = toFiniteNumber(beat?.durSec) ?? toFiniteNumber(beat?.dur);
  const minDur = (hasSpeech || clipDurSec > 0) ? (leadSec + clipDurSec + holdSec) : Math.max(2.0, holdSec);
  const durSec = roundLintSec(explicitDur != null && explicitDur > minDur ? explicitDur : minDur);
  const bEnd = roundLintSec(bStart + durSec);
  const lastAudio = Math.max(
    vStart,
    clauses.length ? clauses[clauses.length - 1].end : vStart,
    pauses.length ? pauses[pauses.length - 1].end : vStart,
  );
  const voiceEnd = roundLintSec(Math.min(bEnd, Math.max(vStart, lastAudio)));

  return {
    start: bStart,
    end: bEnd,
    dur: durSec,
    leadSec: roundLintSec(leadSec),
    holdSec: roundLintSec(holdSec),
    voiceStart: vStart,
    voiceEnd,
    clauses,
    pauses,
  };
}

function resolveLintCueTime(atSpec, bt, leadAdvance = RUNTIME_PACING_DEFAULTS.attentionLeadSec) {
  const clampSec = (v) => Math.max(bt.start, Math.min(bt.end, v));
  const bStart = bt.start;
  const bEnd = bt.end;
  const vStart = bt.voiceStart;
  const vEnd = bt.voiceEnd;
  const adv = leadAdvance != null ? Number(leadAdvance) : RUNTIME_PACING_DEFAULTS.attentionLeadSec;

  if (atSpec == null || atSpec === 'start' || atSpec === 'beatStart') {
    return { t: bStart, isPostCue: false };
  }
  if (typeof atSpec === 'number' && Number.isFinite(atSpec)) {
    return { t: roundLintSec(clampSec(bStart + atSpec)), isPostCue: bStart + atSpec >= vEnd - 0.01 };
  }

  const raw = String(atSpec).trim();
  if (!raw) return { t: bStart, isPostCue: false };
  if (raw === 'end' || raw === 'settled' || raw === 'beatEnd') {
    return { t: roundLintSec(Math.max(bStart, bEnd - 0.05)), isPostCue: true };
  }
  if (raw === 'post' || raw === 'hold' || raw === 'voiceEnd') {
    return { t: vEnd, isPostCue: true };
  }
  if (raw === 'voiceStart') {
    return { t: vStart, isPostCue: false };
  }

  const mClause = /^clause:(\d+)(?::(start|mid|end))?(?:\s*([+-]\s*[\d.]+))?$/i.exec(raw);
  if (mClause) {
    const idx = Number(mClause[1]);
    const part = (mClause[2] || 'start').toLowerCase();
    const offset = mClause[3] ? Number(mClause[3].replace(/\s+/g, '')) : 0;
    const cl = bt.clauses[idx];
    if (cl) {
      let base;
      if (part === 'end') base = cl.end;
      else if (part === 'mid') base = (cl.start + cl.end) * 0.5;
      else base = cl.start - adv;
      return { t: roundLintSec(clampSec(base + offset)), isPostCue: false };
    }
    const span = Math.max(0.4, vEnd - vStart);
    const est = vStart + (idx / Math.max(1, bt.clauses.length + 1)) * span - adv + offset;
    return { t: roundLintSec(clampSec(est)), isPostCue: false };
  }

  const mPause = /^pause:(\d+)(?::(start|mid|end))?(?:\s*([+-]\s*[\d.]+))?$/i.exec(raw);
  if (mPause) {
    const idx = Number(mPause[1]);
    const part = (mPause[2] || 'start').toLowerCase();
    const offset = mPause[3] ? Number(mPause[3].replace(/\s+/g, '')) : 0;
    const p = bt.pauses[idx];
    if (p) {
      const base = part === 'end' ? p.end : part === 'mid' ? (p.start + p.end) * 0.5 : p.start;
      return { t: roundLintSec(clampSec(base + offset)), isPostCue: false };
    }
    return { t: roundLintSec(clampSec(vEnd + offset)), isPostCue: true };
  }

  const num = Number(raw);
  if (Number.isFinite(num)) {
    return { t: roundLintSec(clampSec(bStart + num)), isPostCue: bStart + num >= vEnd - 0.01 };
  }
  return { t: bStart, isPostCue: false };
}

function isFormulaVisualPart(partId, partDef, beat) {
  if (toList(beat?.formulaPart).includes(partId)) return true;
  if (Array.isArray(beat?.shows)) {
    for (const sh of beat.shows) {
      if (!isPlainObject(sh)) continue;
      const shKind = String(sh.kind || '').toLowerCase();
      if ((shKind === 'formula' || shKind === 'equation') && [...toList(sh.target), ...toList(sh.targets)].includes(partId)) {
        return true;
      }
    }
  }
  if (!isPlainObject(partDef)) return false;
  if (partDef.formula === true) return true;
  const kind = String(partDef.kind || '').toLowerCase();
  const role = String(partDef.role || '').toLowerCase();
  if (FORMULA_PART_KINDS.has(kind) || FORMULA_PART_KINDS.has(role)) return true;
  if (partDef.math != null) return true;
  if (typeof partDef.formulaTex === 'string' && partDef.formulaTex.trim()) return true;
  if (typeof partDef.pluggedTex === 'string' && partDef.pluggedTex.trim()) return true;
  if (typeof partDef.draw === 'function') {
    const { isGeometry } = classifyStagePartRole(partId, { [partId]: partDef });
    if (!isGeometry && /\bS\.(?:math|eq)\s*\(/.test(String(partDef.draw))) return true;
  }
  return false;
}

function isMajorVisualPart(partId, scParts, scAnchors, beat) {
  if (!partId) return false;
  const dotIdx = partId.indexOf('.');
  if (dotIdx > 0 && scParts[partId.slice(0, dotIdx)]) return false;
  const def = isPlainObject(scParts[partId]) ? scParts[partId] : {};
  const kind = String(def.kind || '').toLowerCase();
  const role = String(def.role || '').toLowerCase();
  if (def.isPanel === true || def.panel === true) return true;
  if (NON_PANEL_KINDS.has(kind) || NON_PANEL_KINDS.has(role)) return false;
  if (PANEL_KINDS.has(kind) || role === 'panel' || role === 'card' || isPlainObject(def.plotBox)) return true;

  const box = boxOfPart(partId, scParts, scAnchors);
  const largeBox = !box || (box.w >= 260 && box.h >= 200);
  if (GEOMETRY_PART_KINDS.has(kind) || GEOMETRY_PART_KINDS.has(role)) return largeBox;
  if (isFormulaVisualPart(partId, def, beat)) return largeBox;
  return Boolean(box && box.w >= 260 && box.h >= 200 && (def.draw || def.layers));
}

function runBeatPacingAndDwellCheck(episode, assetsInfo, cues, fails, warns, timingOpts = {}) {
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const active = new Set();
  const docked = new Set();
  const landmarks = new Set();
  const cutawayStack = [];
  const openSpans = new Map();
  const allSpans = [];
  const resolvedPreset = resolveLintAudioPreset(episode, timingOpts);
  const resolvedTargetWpm = resolveDraftTargetWpm(episode, resolvedPreset.presetName, resolvedPreset.preset, timingOpts);
  const beatTimingOpts = {
    preset: resolvedPreset.preset,
    targetWpm: resolvedTargetWpm,
    numbers: timingOpts.numbers || null,
  };

  const partsForScene = (sceneId) => {
    const sc = assetsInfo.byScene?.[sceneId];
    return {
      parts: { ...assetsInfo.global.parts, ...(sc?.parts || {}) },
      anchors: { ...assetsInfo.global.anchors, ...(sc?.anchors || {}) },
    };
  };

  let cursorSec = 0;
  let flatBeatIdx = 0;
  const beatRecords = [];

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const { parts: scParts, anchors: scAnchors } = partsForScene(sc.id);
    const scInitialParts = toList(sc.initialParts);
    const beats = Array.isArray(sc.beats) ? sc.beats : [];

    for (let bi = 0; bi < beats.length; bi++) {
      const beat = beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, beatTimingOpts);
      cursorSec = bt.end;

      const curBeatIdx = flatBeatIdx++;
      const beatMeta = {
        bp,
        id: beatId,
        beat,
        bt,
        beatIndex: curBeatIdx,
        majorTransitions: 0,
        transitionTargets: [],
        enteredMajorSpans: [],
        manualMajorRetiredInBeat: false,
      };
      beatRecords.push(beatMeta);

      if (Array.isArray(beat.landmarks)) {
        for (const lm of beat.landmarks) landmarks.add(String(lm));
      }

      const closeSpan = (id, tRetire) => {
        const sp = openSpans.get(id);
        if (!sp) return;
        sp.retireAt = roundLintSec(Math.max(sp.enterAt, tRetire));
        sp.retireBeatIndex = curBeatIdx;
        openSpans.delete(id);
      };

      const openSpan = (id, tEnter, durEnter, isPostCue) => {
        if (openSpans.has(id)) return openSpans.get(id);
        const def = scParts[id];
        const isMajor = isMajorVisualPart(id, scParts, scAnchors, beat);
        const isFormula = isFormulaVisualPart(id, def, beat);
        const span = {
          id,
          beatId,
          beatPath: bp,
          beatIndex: curBeatIdx,
          beatVoiceStart: bt.voiceStart,
          beatVoiceEnd: bt.voiceEnd,
          enterAt: roundLintSec(tEnter),
          settledAt: roundLintSec(tEnter + Math.max(0, durEnter)),
          retireAt: null,
          retireBeatIndex: null,
          isMajor,
          isFormula,
          isPostCue: Boolean(isPostCue),
        };
        openSpans.set(id, span);
        allSpans.push(span);
        if (isMajor) beatMeta.enteredMajorSpans.push(span);
        return span;
      };

      const recordTransition = (ids) => {
        beatMeta.majorTransitions += 1;
        const label = ids.filter((id) => isMajorVisualPart(id, scParts, scAnchors, beat)).join('+');
        if (label) beatMeta.transitionTargets.push(label);
      };

      if (bi === 0) {
        for (const id of scInitialParts) {
          if (!active.has(id)) {
            active.add(id);
            docked.delete(id);
            openSpan(id, bt.start, 0, false);
          }
        }
      }

      const events = [];
      const hasBeatDirectives = beat.reveal || beat.show || beat.retire || beat.replace || beat.solo
        || beat.dockChip || beat.cutaway || beat.contrast || beat.split || beat.unknown;
      if (hasBeatDirectives) {
        events.push({
          t: bt.start,
          isPostCue: false,
          order: 0,
          spec: {
            reveal: beat.reveal || beat.show,
            retire: beat.retire,
            replace: beat.replace,
            solo: beat.solo,
            dockChip: beat.dockChip,
            cutaway: beat.cutaway,
            contrast: beat.contrast,
            split: beat.split,
            unknown: beat.unknown,
            landmarks: beat.landmarks,
            enterDur: beat.enterDur,
            retireDur: beat.retireDur,
          },
        });
      }

      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const { t, isPostCue } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
        events.push({ t, isPostCue, order: sci + 1, spec: sub });
      }
      events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      const anyMajor = (ids) => ids.some((id) => isMajorVisualPart(id, scParts, scAnchors, beat));

      for (const ev of events) {
        const scSpec = ev.spec;
        const t0 = ev.t;

        if (Array.isArray(scSpec.landmarks)) {
          for (const lm of scSpec.landmarks) landmarks.add(String(lm));
        }

        const hasStructuredTransition = Boolean(
          (scSpec.replace && isPlainObject(scSpec.replace))
          || scSpec.solo
          || scSpec.cutaway
          || scSpec.contrast
          || scSpec.split,
        );

        if (scSpec.replace && isPlainObject(scSpec.replace)) {
          const outIds = toList(scSpec.replace.out);
          const inIds = toList(scSpec.replace.in);
          const rDur = scSpec.replace.retireDur != null ? Number(scSpec.replace.retireDur) : RUNTIME_PACING_DEFAULTS.retireDurSec;
          const bDur = scSpec.replace.breathSec != null ? Number(scSpec.replace.breathSec) : RUNTIME_PACING_DEFAULTS.breathSec;
          const eDur = scSpec.replace.enterDur != null ? Number(scSpec.replace.enterDur) : RUNTIME_PACING_DEFAULTS.enterDurSec;
          for (const id of outIds) {
            active.delete(id);
            docked.delete(id);
            closeSpan(id, t0);
          }
          const enterAt = roundLintSec(t0 + (outIds.length ? rDur + bDur : 0));
          for (const id of inIds) {
            active.add(id);
            docked.delete(id);
            openSpan(id, enterAt, eDur, ev.isPostCue);
          }
          if (anyMajor(outIds) || anyMajor(inIds)) {
            recordTransition(inIds.length ? inIds : outIds);
            beatMeta.manualMajorRetiredInBeat = false;
          }
        }

        if (scSpec.solo) {
          const soloObj = isPlainObject(scSpec.solo) ? scSpec.solo : null;
          const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : scSpec.solo);
          const soloSet = new Set(soloIds);
          const rDur = soloObj?.retireDur != null ? Number(soloObj.retireDur) : RUNTIME_PACING_DEFAULTS.retireDurSec;
          const bDur = soloObj?.breathSec != null ? Number(soloObj.breathSec) : RUNTIME_PACING_DEFAULTS.breathSec;
          const eDur = soloObj?.enterDur != null ? Number(soloObj.enterDur) : RUNTIME_PACING_DEFAULTS.enterDurSec;
          const outIds = Array.from(active).filter((curId) => !soloSet.has(curId) && !landmarks.has(curId) && !docked.has(curId));
          const enterIds = soloIds.filter((id) => !active.has(id) || outIds.includes(id));
          for (const id of outIds) {
            active.delete(id);
            docked.delete(id);
            closeSpan(id, t0);
          }
          const enterAt = roundLintSec(t0 + (outIds.length ? rDur + bDur : 0));
          for (const id of soloIds) {
            if (!active.has(id)) {
              active.add(id);
              docked.delete(id);
              openSpan(id, enterAt, outIds.length ? eDur : 0, ev.isPostCue);
            }
          }
          if (anyMajor(outIds) && anyMajor(enterIds)) {
            recordTransition(enterIds);
            beatMeta.manualMajorRetiredInBeat = false;
          }
        }

        if (scSpec.retire) {
          const rIds = toList(scSpec.retire);
          for (const id of rIds) {
            active.delete(id);
            docked.delete(id);
            closeSpan(id, t0);
          }
          if (!hasStructuredTransition && anyMajor(rIds)) {
            beatMeta.manualMajorRetiredInBeat = true;
          }
        }

        if (scSpec.dockChip) {
          const list = Array.isArray(scSpec.dockChip) ? scSpec.dockChip : [scSpec.dockChip];
          for (const item of list) {
            if (!item) continue;
            const id = isPlainObject(item) ? String(item.id || item.part || '') : String(item);
            if (id) {
              active.add(id);
              docked.add(id);
              closeSpan(id, t0);
            }
          }
        }

        const revealIds = [...toList(scSpec.reveal), ...toList(scSpec.show), ...toList(scSpec.unknown)];
        if (revealIds.length > 0) {
          const eDur = scSpec.enterDur != null ? Number(scSpec.enterDur) : RUNTIME_PACING_DEFAULTS.revealDurSec;
          const newlyShownMajor = [];
          for (const id of revealIds) {
            if (!active.has(id)) {
              active.add(id);
              docked.delete(id);
              openSpan(id, t0, eDur, ev.isPostCue);
              if (isMajorVisualPart(id, scParts, scAnchors, beat)) newlyShownMajor.push(id);
            }
          }
          if (!hasStructuredTransition && beatMeta.manualMajorRetiredInBeat && newlyShownMajor.length > 0) {
            recordTransition(newlyShownMajor);
            beatMeta.manualMajorRetiredInBeat = false;
          }
        }

        if (scSpec.cutaway) {
          const isReturn = scSpec.cutaway === 'return' || (isPlainObject(scSpec.cutaway) && scSpec.cutaway.return === true);
          if (isReturn) {
            const popped = cutawayStack.pop();
            if (popped) {
              const hard = Boolean(isPlainObject(scSpec.cutaway) && scSpec.cutaway.hardCut);
              const rDur = hard ? 0 : (isPlainObject(scSpec.cutaway) && scSpec.cutaway.retireDur != null ? Number(scSpec.cutaway.retireDur) : RUNTIME_PACING_DEFAULTS.cutawayRetireDurSec);
              const bDur = hard ? 0 : (isPlainObject(scSpec.cutaway) && scSpec.cutaway.breathSec != null ? Number(scSpec.cutaway.breathSec) : RUNTIME_PACING_DEFAULTS.cutawayBreathSec);
              const eDur = hard ? 0 : (isPlainObject(scSpec.cutaway) && scSpec.cutaway.enterDur != null ? Number(scSpec.cutaway.enterDur) : RUNTIME_PACING_DEFAULTS.cutawayReturnEnterDurSec);
              for (const id of popped.to) {
                active.delete(id);
                docked.delete(id);
                closeSpan(id, t0);
              }
              const retEnterAt = roundLintSec(t0 + (popped.to.length ? rDur + bDur : 0));
              for (const id of popped.saved) {
                if (!active.has(id)) {
                  active.add(id);
                  docked.delete(id);
                  openSpan(id, retEnterAt, eDur, ev.isPostCue);
                }
              }
              if (anyMajor(popped.to) || anyMajor(popped.saved)) {
                recordTransition(popped.saved.length ? popped.saved : popped.to);
                beatMeta.manualMajorRetiredInBeat = false;
              }
            }
          } else {
            const cw = isPlainObject(scSpec.cutaway) ? scSpec.cutaway : { to: scSpec.cutaway };
            const toIds = toList(cw.to || cw.parts || cw.target || cw.in);
            const toSet = new Set(toIds);
            const dockIds = toList(cw.dock);
            const dockSet = new Set(dockIds);
            const outIds = cw.from
              ? toList(cw.from).filter((id) => !toSet.has(id))
              : Array.from(active).filter((id) => !toSet.has(id) && !landmarks.has(id) && !docked.has(id));
            const hard = Boolean(cw.hardCut);
            const rDur = hard ? 0 : (cw.retireDur != null ? Number(cw.retireDur) : RUNTIME_PACING_DEFAULTS.cutawayRetireDurSec);
            const bDur = hard ? 0 : (cw.breathSec != null ? Number(cw.breathSec) : RUNTIME_PACING_DEFAULTS.cutawayBreathSec);
            const eDur = hard ? 0 : (cw.enterDur != null ? Number(cw.enterDur) : RUNTIME_PACING_DEFAULTS.cutawayEnterDurSec);
            for (const id of outIds) {
              if (dockSet.has(id)) {
                active.add(id);
                docked.add(id);
              } else {
                active.delete(id);
                docked.delete(id);
              }
              closeSpan(id, t0);
            }
            const enterAt = roundLintSec(t0 + (outIds.length ? rDur + bDur : 0));
            for (const id of toIds) {
              if (!active.has(id)) {
                active.add(id);
                docked.delete(id);
                openSpan(id, enterAt, eDur, ev.isPostCue);
              }
            }
            if (anyMajor(outIds) || anyMajor(toIds)) {
              recordTransition(toIds.length ? toIds : outIds);
              beatMeta.manualMajorRetiredInBeat = false;
            }
            const retRes = cw.returnAt != null ? resolveLintCueTime(cw.returnAt, bt, 0) : null;
            if (retRes && retRes.t > enterAt) {
              for (const id of toIds) {
                active.delete(id);
                docked.delete(id);
                closeSpan(id, retRes.t);
              }
              const restoreAt = roundLintSec(retRes.t + (toIds.length ? rDur + bDur : 0));
              for (const id of outIds) {
                if (!active.has(id)) {
                  active.add(id);
                  docked.delete(id);
                  openSpan(id, restoreAt, eDur, retRes.isPostCue);
                }
              }
              if (anyMajor(toIds) || anyMajor(outIds)) {
                recordTransition(outIds.length ? outIds : toIds);
                beatMeta.manualMajorRetiredInBeat = false;
              }
            } else {
              cutawayStack.push({ saved: outIds.slice(), to: toIds.slice() });
            }
          }
        }

        if (scSpec.contrast || scSpec.split) {
          const cfg = scSpec.contrast
            ? (isPlainObject(scSpec.contrast) ? scSpec.contrast : { parts: toList(scSpec.contrast) })
            : (isPlainObject(scSpec.split) ? scSpec.split : { parts: toList(scSpec.split) });
          const pIds = [];
          if (cfg.left) pIds.push(String(cfg.left));
          if (cfg.right) pIds.push(String(cfg.right));
          for (const id of toList(cfg.parts)) {
            if (!pIds.includes(id)) pIds.push(id);
          }
          const pairIds = pIds.slice(0, 2);
          const pairSet = new Set(pairIds);
          const eDur = cfg.enterDur != null ? Number(cfg.enterDur) : RUNTIME_PACING_DEFAULTS.contrastEnterDurSec;
          const outIds = cfg.retireOthers !== false
            ? Array.from(active).filter((curId) => !pairSet.has(curId) && !landmarks.has(curId) && !docked.has(curId))
            : [];
          for (const id of outIds) {
            active.delete(id);
            docked.delete(id);
            closeSpan(id, t0);
          }
          const enterIds = [];
          for (const id of pairIds) {
            if (!active.has(id)) {
              active.add(id);
              docked.delete(id);
              openSpan(id, t0, eDur, ev.isPostCue);
              enterIds.push(id);
            }
          }
          if (anyMajor(outIds) && anyMajor(enterIds)) {
            recordTransition(enterIds);
            beatMeta.manualMajorRetiredInBeat = false;
          }
        }
      }
    }
  }

  const episodeEnd = roundLintSec(cursorSec);
  for (const sp of openSpans.values()) {
    sp.retireAt = roundLintSec(Math.max(sp.enterAt, episodeEnd));
    sp.retireBeatIndex = flatBeatIdx;
  }

  // (1) beat-visual-cramming
  for (const bm of beatRecords) {
    if (bm.majorTransitions > BEAT_PACING_BOUNDS.maxMajorTransitionsPerBeat) {
      fails.push({
        rule: 'beat-visual-cramming',
        field: `${bm.bp}.beat-visual-cramming`,
        msg: `beat "${bm.id}" crams ${bm.majorTransitions} full-stage visual transitions (${bm.transitionTargets.join(' -> ')}) into one beat (max ${BEAT_PACING_BOUNDS.maxMajorTransitionsPerBeat})`,
        fix: `split "${bm.id}" into separate sub-beats (e.g. ${bm.id}1, ${bm.id}2) so each visual state gets dedicated breathing dwell`,
      });
    } else if (bm.majorTransitions === 2 && bm.enteredMajorSpans.length >= 3) {
      const avgSettled = bm.enteredMajorSpans.reduce(
        (sum, sp) => sum + Math.max(0, sp.retireAt - sp.settledAt),
        0,
      ) / bm.enteredMajorSpans.length;
      if (avgSettled < BEAT_PACING_BOUNDS.minAvgMultiStateSettledSec) {
        fails.push({
          rule: 'beat-visual-cramming',
          field: `${bm.bp}.beat-visual-cramming`,
          msg: `beat "${bm.id}" crams ${bm.enteredMajorSpans.length} major visual states with only ${avgSettled.toFixed(2)}s average settled dwell (min ${BEAT_PACING_BOUNDS.minAvgMultiStateSettledSec.toFixed(1)}s)`,
          fix: `split "${bm.id}" into separate sub-beats (e.g. ${bm.id}1, ${bm.id}2) or add pause dwell`,
        });
      }
    }
  }

  // (2) formula-beat-dwell
  const failedFormulaSpans = new Set();
  const beatByIndex = new Map(beatRecords.map((bm) => [bm.beatIndex, bm]));
  for (const sp of allSpans) {
    if (!sp.isFormula) continue;
    const settledSec = roundLintSec(sp.retireAt - sp.settledAt);
    const retiredSameBeat = sp.retireBeatIndex === sp.beatIndex;
    const bm = beatByIndex.get(sp.beatIndex);
    const seenPost = new Set();
    const postMajorSpans = retiredSameBeat && bm
      ? bm.enteredMajorSpans.filter((other) => {
          if (other === sp || other.enterAt < sp.retireAt - 0.01 || seenPost.has(other.id)) return false;
          seenPost.add(other.id);
          return true;
        })
      : [];

    if (retiredSameBeat && postMajorSpans.length >= 1 && (settledSec < BEAT_PACING_BOUNDS.minFormulaSettledSec || postMajorSpans.length >= 2)) {
      failedFormulaSpans.add(sp);
      fails.push({
        rule: 'formula-beat-dwell',
        field: `${sp.beatPath}.formula-beat-dwell`,
        msg: `formula "${sp.id}" in beat "${sp.beatId}" gets only ${Math.max(0, settledSec).toFixed(2)}s settled dwell (min ${BEAT_PACING_BOUNDS.minFormulaSettledSec.toFixed(1)}s) and is overwritten mid-beat by ${postMajorSpans.length} subsequent visual state(s) (${postMajorSpans.map((s) => s.id).join(', ')})`,
        fix: `give formula "${sp.id}" its own sub-beat or >= ${BEAT_PACING_BOUNDS.minFormulaSettledSec.toFixed(1)}s settled dwell instead of overwriting it mid-beat`,
      });
    } else if (settledSec < BEAT_PACING_BOUNDS.minFormulaTotalSettledSec) {
      failedFormulaSpans.add(sp);
      fails.push({
        rule: 'formula-beat-dwell',
        field: `${sp.beatPath}.formula-beat-dwell`,
        msg: `formula "${sp.id}" in beat "${sp.beatId}" gets only ${Math.max(0, settledSec).toFixed(2)}s settled dwell (min ${BEAT_PACING_BOUNDS.minFormulaTotalSettledSec.toFixed(1)}s)`,
        fix: `split "${sp.beatId}" into sub-beats or add pause/holds.postSec dwell so formula "${sp.id}" has breathing room`,
      });
    } else if (retiredSameBeat && postMajorSpans.length === 1) {
      warns.push({
        rule: 'formula-beat-dwell',
        field: `${sp.beatPath}.formula-beat-dwell`,
        msg: `formula "${sp.id}" in beat "${sp.beatId}" is overwritten mid-beat by "${postMajorSpans[0].id}"`,
        fix: `consider splitting "${sp.beatId}" so formula "${sp.id}" holds through the beat pause`,
      });
    } else if (settledSec < BEAT_PACING_BOUNDS.warnFormulaSettledSec) {
      warns.push({
        rule: 'formula-beat-dwell',
        field: `${sp.beatPath}.formula-beat-dwell`,
        msg: `formula "${sp.id}" in beat "${sp.beatId}" has brief settled dwell (${settledSec.toFixed(2)}s; target >= ${BEAT_PACING_BOUNDS.warnFormulaSettledSec.toFixed(1)}s)`,
        fix: `add pause or holds.postSec breathing dwell for formula "${sp.id}"`,
      });
    }
  }

  // (3) beat-state-dwell
  for (const sp of allSpans) {
    if (!sp.isMajor || failedFormulaSpans.has(sp)) continue;
    const settledSec = roundLintSec(sp.retireAt - sp.settledAt);
    const skippedBeforeEnter = sp.retireAt <= sp.enterAt + 0.01;
    const entersAfterVoice = !sp.isPostCue && sp.beatVoiceEnd > sp.beatVoiceStart && sp.settledAt >= sp.beatVoiceEnd;

    if (skippedBeforeEnter) {
      fails.push({
        rule: 'beat-state-dwell',
        field: `${sp.beatPath}.beat-state-dwell`,
        msg: `visual state "${sp.id}" in beat "${sp.beatId}" is retired before entering (skipped frames; next transition overlaps retire/breath window)`,
        fix: `space transitions further apart or split "${sp.beatId}" into sub-beats`,
      });
    } else if (settledSec < BEAT_PACING_BOUNDS.minStateSettledSec || entersAfterVoice) {
      const reasons = [];
      if (settledSec < BEAT_PACING_BOUNDS.minStateSettledSec) {
        reasons.push(`only ${Math.max(0, settledSec).toFixed(2)}s settled dwell (min ${BEAT_PACING_BOUNDS.minStateSettledSec.toFixed(1)}s)`);
      }
      if (entersAfterVoice) {
        reasons.push('finishes entering after beat narration ends');
      }
      fails.push({
        rule: 'beat-state-dwell',
        field: `${sp.beatPath}.beat-state-dwell`,
        msg: `visual state "${sp.id}" in beat "${sp.beatId}" ${reasons.join(' and ')}`,
        fix: `split "${sp.beatId}" into sub-beats or add pause/holds.postSec dwell so "${sp.id}" settles cleanly`,
      });
    } else if (!sp.isFormula && settledSec < BEAT_PACING_BOUNDS.warnStateSettledSec) {
      warns.push({
        rule: 'beat-state-dwell',
        field: `${sp.beatPath}.beat-state-dwell`,
        msg: `visual state "${sp.id}" in beat "${sp.beatId}" has brief settled dwell (${settledSec.toFixed(2)}s; target >= ${BEAT_PACING_BOUNDS.warnStateSettledSec.toFixed(1)}s)`,
        fix: `add pause/holds.postSec or split "${sp.beatId}" into sub-beats`,
      });
    }
  }

  const preset = String(cues?.preset || episode.audio?.preset || 'calm-tutor');
  if (preset === 'calm-tutor') {
    for (const bm of beatRecords) {
      const wc = countSpokenWords(collectBeatNarrationText(bm.beat));
      const postRaw = bm.beat?.holds?.postSec;
      if (wc > 0 && postRaw != null && Number.isFinite(Number(postRaw))) {
        const ps = Number(postRaw);
        if (ps < BEAT_PACING_BOUNDS.minPostHoldSec) {
          fails.push({
            rule: 'beat-state-dwell',
            field: `${bm.bp}.holds.postSec`,
            msg: `beat "${bm.id}" holds.postSec ${ps}s < ${BEAT_PACING_BOUNDS.minPostHoldSec.toFixed(2)}s (calm-tutor target ${CALM_PACING_BOUNDS.holdSec.toFixed(2)}s standard / ${CALM_PACING_BOUNDS.resultHoldSec.toFixed(2)}s result)`,
            fix: `set ${bm.bp}.holds.postSec to ${CALM_PACING_BOUNDS.holdSec.toFixed(2)} (or ${CALM_PACING_BOUNDS.resultHoldSec.toFixed(2)} on result beats)`,
          });
        } else if (ps < BEAT_PACING_BOUNDS.warnPostHoldSec) {
          warns.push({
            rule: 'beat-state-dwell',
            field: `${bm.bp}.holds.postSec`,
            msg: `beat "${bm.id}" holds.postSec ${ps}s < ${BEAT_PACING_BOUNDS.warnPostHoldSec.toFixed(2)}s (calm-tutor target ${CALM_PACING_BOUNDS.holdSec.toFixed(2)}s)`,
            fix: `raise ${bm.bp}.holds.postSec toward ${CALM_PACING_BOUNDS.holdSec.toFixed(2)}`,
          });
        }
      }
    }
  }
}

function isPillarPassing(val) {
  if (val === true) return true;
  if (typeof val === 'string') return /^pass$/i.test(val.trim());
  if (isPlainObject(val)) {
    if (val.pass === true || val.ok === true) return true;
    const status = String(val.status || val.verdict || '').trim();
    return /^pass$/i.test(status);
  }
  return false;
}

/**
 * Validate `audit-gate6.json` in `epDir`:
 * requires `verdict === 'PASS'`, reviewer model/role, all 6 pillars passing, zero unresolved high defects,
 * and enforces the "Zero-Imagination" watch audit & 4-angle transfer intuition checks.
 */
export function validateGate6Audit(epDir, opts = {}) {
  const { epDir: resolvedDir, episodePath } = resolveEpisodePaths(epDir);
  const auditPath = path.join(resolvedDir, 'audit-gate6.json');
  const checklist = [];
  const storyChecks = [];
  const fails = [];

  if (!fs.existsSync(auditPath)) {
    return {
      ok: false,
      auditPath,
      verdict: null,
      fails: [{
        field: 'audit-gate6.json',
        msg: `missing Gate 6 fresh-eyes audit file at ${auditPath}`,
        fix: `create audit-gate6.json with verdict: "PASS", reviewer model/role, all 6 pillars + zeroImagination + fourAngleIntuition passing, and 0 unresolved high defects (or pass --draft / --skip-audit for previews)`,
      }],
      checklist: GATE6_PILLARS.map((p) => ({ pillar: p, pass: false })),
      storyChecks: GATE6_STORY_CHECKS.map((p) => ({ check: p, pass: false })),
    };
  }

  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
  } catch (err) {
    return {
      ok: false,
      auditPath,
      verdict: null,
      fails: [{
        field: 'audit-gate6.json',
        msg: `invalid JSON in audit-gate6.json: ${err.message}`,
        fix: 'fix JSON syntax in audit-gate6.json',
      }],
      checklist: GATE6_PILLARS.map((p) => ({ pillar: p, pass: false })),
      storyChecks: GATE6_STORY_CHECKS.map((p) => ({ check: p, pass: false })),
    };
  }

  if (!isPlainObject(doc)) {
    return {
      ok: false,
      auditPath,
      verdict: null,
      fails: [{ field: 'audit-gate6.json', msg: 'audit-gate6.json must be a JSON object', fix: 'write a JSON object to audit-gate6.json' }],
      checklist: GATE6_PILLARS.map((p) => ({ pillar: p, pass: false })),
      storyChecks: GATE6_STORY_CHECKS.map((p) => ({ check: p, pass: false })),
    };
  }

  if (doc.verdict !== 'PASS') {
    fails.push({
      field: 'audit-gate6.verdict',
      msg: `Gate 6 verdict is ${JSON.stringify(doc.verdict ?? null)} (required "PASS")`,
      fix: 'resolve all high defects and update verdict to "PASS" in audit-gate6.json',
    });
  }

  const hasReviewer = (typeof doc.reviewer === 'string' && doc.reviewer.trim().length > 0)
    || (isPlainObject(doc.reviewer) && Boolean(doc.reviewer.model || doc.reviewer.role || doc.reviewer.name))
    || Boolean(doc.reviewerModel && doc.reviewerRole);
  if (!hasReviewer) {
    fails.push({
      field: 'audit-gate6.reviewer',
      msg: 'missing reviewer model/role metadata in audit-gate6.json',
      fix: 'record reviewer: { model, role } (fresh-eyes external model/role) in audit-gate6.json',
    });
  }

  const pillars = isPlainObject(doc.pillars) ? doc.pillars : {};
  for (const pillar of GATE6_PILLARS) {
    const pass = isPillarPassing(pillars[pillar]);
    checklist.push({ pillar, pass });
    if (!pass) {
      fails.push({
        field: `audit-gate6.pillars.${pillar}`,
        msg: `Gate 6 pillar "${pillar}" is missing or not marked PASS`,
        fix: `verify "${pillar}" and mark audit-gate6.json pillars.${pillar} = "PASS" (or true)`,
      });
    }
  }

  // Inspect optional sibling episode.json for v2 story audit enforcement
  let siblingEpisode = null;
  if (fs.existsSync(episodePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
      if (isPlainObject(parsed)) siblingEpisode = parsed;
    } catch {
      siblingEpisode = null;
    }
  }

  const episodeUsesV2Story = Boolean(
    siblingEpisode && (
      siblingEpisode.meta?.angles != null
      || siblingEpisode.angles != null
      || Number(siblingEpisode.meta?.storyVersion ?? 0) >= 2
      || (Array.isArray(siblingEpisode.scenes) && siblingEpisode.scenes.some((sc) => (
        Array.isArray(sc?.beats) && sc.beats.some((b) => (
          b?.angles != null
          || b?.angle != null
          || (Array.isArray(b?.shows) && b.shows.some((sh) => sh?.cutaway === true || String(sh?.kind || '').toLowerCase() === 'cutaway'))
        ))
      )))
    ),
  );

  const strictStory = Boolean(
    opts.strict
    || opts.requireStoryChecks
    || Number(doc.schemaVersion ?? doc.version ?? 0) >= 2
    || isPlainObject(doc.watchAudit)
    || episodeUsesV2Story,
  );

  const rawZeroImagination = pillars.zeroImagination
    ?? doc.watchAudit?.zeroImagination
    ?? doc.zeroImagination
    ?? (isPlainObject(pillars.sayItShowIt) ? pillars.sayItShowIt.zeroImagination : undefined);
  const rawFourAngle = pillars.fourAngleIntuition
    ?? doc.watchAudit?.fourAngleIntuition
    ?? doc.fourAngleIntuition
    ?? (isPlainObject(pillars.firstPrinciples) ? pillars.firstPrinciples.fourAngleIntuition : undefined);

  const storyEntries = [
    {
      key: 'zeroImagination',
      raw: rawZeroImagination,
      fix: 'run the Gate 6 Zero-Imagination watch audit and mark pillars.zeroImagination = "PASS"',
    },
    {
      key: 'fourAngleIntuition',
      raw: rawFourAngle,
      fix: 'verify Logical, Mathematical, Visual, and Geometrical coverage and mark pillars.fourAngleIntuition = "PASS"',
    },
  ];

  for (const entry of storyEntries) {
    const provided = entry.raw !== undefined;
    const pass = provided ? isPillarPassing(entry.raw) : !strictStory;
    storyChecks.push({ check: entry.key, pass, explicit: provided });
    if ((provided && !isPillarPassing(entry.raw)) || (!provided && strictStory)) {
      fails.push({
        rule: entry.key,
        field: `audit-gate6.pillars.${entry.key}`,
        msg: provided
          ? `Gate 6 story check "${entry.key}" is not marked PASS (${JSON.stringify(entry.raw)})`
          : `Gate 6 story check "${entry.key}" is missing (required for v2/strict Gate 6 audit)`,
        fix: entry.fix,
      });
    }
  }

  const unresolvedHighCount = Number(doc.unresolvedHigh ?? 0);
  const defectList = Array.isArray(doc.defects) ? doc.defects : [];
  const isDefectUnresolved = (d) => {
    if (d.resolved === false) return true;
    if (d.resolved === true) return false;
    return !/^(?:resolved|fixed|closed)$/i.test(String(d.status || '').trim());
  };
  const unresolvedHighItems = defectList.filter((d) => (
    isPlainObject(d) && String(d.severity || '').toLowerCase() === 'high' && isDefectUnresolved(d)
  ));
  if (unresolvedHighCount > 0 || unresolvedHighItems.length > 0) {
    fails.push({
      field: 'audit-gate6.defects',
      msg: `Gate 6 audit has ${Math.max(unresolvedHighCount, unresolvedHighItems.length)} unresolved high-severity defect(s)`,
      fix: 'fix every high-severity defect, re-verify, and mark it resolved in audit-gate6.json',
    });
  }

  const unresolvedZeroImaginationDefects = defectList.filter((d) => (
    isPlainObject(d)
    && isDefectUnresolved(d)
    && (
      String(d.pillar || '').toLowerCase() === 'zeroimagination'
      || d.zeroImagination === true
      || String(d.category || '').toLowerCase() === 'unshown-mental-math'
    )
  ));
  if (unresolvedZeroImaginationDefects.length > 0) {
    fails.push({
      rule: 'zeroImagination',
      field: 'audit-gate6.zeroImagination',
      msg: `Gate 6 Zero-Imagination watch audit has ${unresolvedZeroImaginationDefects.length} unresolved unshown-mental-math defect(s)`,
      fix: 'replace static-table/card mental math with active back-and-forth visual proof or micro-mechanism cutaway and mark resolved',
    });
  }

  // Enforce mechanism-cutaway-present on v2/strict Gate 6 audits when episode.json is present
  if (siblingEpisode && strictStory) {
    const assetsInfo = inspectEpisodeAssets(resolvedDir, {}, siblingEpisode);
    const cut = evaluateMechanismCutaway(siblingEpisode, assetsInfo);
    if (!cut.ok) {
      fails.push({
        rule: 'mechanism-cutaway-present',
        field: 'episode.mechanism-cutaway-present',
        msg: `Gate 6 failed: episode contains ${cut.reason} without an explicit micro-mechanism cutaway (shows[].cutaway: true or kind: "cutaway")`,
        fix: 'add at least one micro-mechanism cutaway beat with shows[]: { ..., kind: "cutaway", cutaway: true }',
      });
    }
  }

  return {
    ok: fails.length === 0,
    auditPath,
    verdict: doc.verdict || null,
    reviewer: doc.reviewer || (doc.reviewerModel ? { model: doc.reviewerModel, role: doc.reviewerRole } : null),
    checklist,
    storyChecks,
    fails,
  };
}

/**
 * Lint an `/ink-video` episode directory against all structural, asset-binding,
 * post-narrate VTT/WPM, series, stacked-fraction, and anti-collage contracts.
 */
export function lintVideoEpisode(epInput, opts = {}) {
  const { epDir, episodePath } = resolveEpisodePaths(epInput);
  const fails = [];
  const warns = [];
  const draft = Boolean(opts.draft);

  if (!fs.existsSync(episodePath)) {
    fails.push({
      field: 'episode.json',
      msg: `episode.json not found at ${episodePath}`,
      fix: 'pass a valid episode directory containing episode.json or run `ink video init <slug>`',
    });
    return { ok: false, id: path.basename(epDir), epDir, fails, warns };
  }

  let episode;
  try {
    episode = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
  } catch (err) {
    fails.push({
      field: 'episode.json',
      msg: `invalid JSON in episode.json: ${err.message}`,
      fix: 'fix the JSON syntax error in episode.json',
    });
    return { ok: false, id: path.basename(epDir), epDir, fails, warns };
  }

  if (!isPlainObject(episode)) {
    fails.push({ field: 'episode.json', msg: 'episode.json must be a JSON object', fix: 'wrap episode spec in { ... }' });
    return { ok: false, id: path.basename(epDir), epDir, fails, warns };
  }

  const id = String(episode.meta?.id || episode.id || path.basename(epDir) || 'episode');

  // (1) Canonical episode.json schema
  if (!isPlainObject(episode.meta)) {
    fails.push({ field: 'meta', msg: 'episode.json requires a meta object', fix: 'add meta: { id, title, part, ... }' });
  } else {
    if (!episode.meta.id && !episode.id) {
      fails.push({ field: 'meta.id', msg: 'meta.id (or episode.id) is required', fix: 'set meta.id to the episode slug' });
    }
    if (typeof episode.meta.title !== 'string' || !episode.meta.title.trim()) {
      fails.push({ field: 'meta.title', msg: 'meta.title must be a non-empty string', fix: 'set meta.title' });
    }
  }

  if (!Array.isArray(episode.scenes) || episode.scenes.length === 0) {
    fails.push({ field: 'scenes', msg: 'episode.json requires a non-empty scenes[] array', fix: 'add at least one scene to scenes[]' });
  }
  if (!isPlainObject(episode.class)) {
    fails.push({ field: 'class', msg: 'episode.json requires a class object for single-source Class compilation', fix: 'add class: { cover, knobs, moves, l3 }' });
  }

  // Load numbers.json if present
  const numbersRel = typeof episode.numbersFile === 'string'
    ? episode.numbersFile
    : (typeof episode.meta?.numbersFile === 'string' ? episode.meta.numbersFile : 'numbers.json');
  const numbersPath = path.isAbsolute(numbersRel) ? numbersRel : path.join(epDir, numbersRel);
  let numbers = null;
  if (fs.existsSync(numbersPath)) {
    try {
      numbers = JSON.parse(fs.readFileSync(numbersPath, 'utf8'));
    } catch (err) {
      fails.push({ field: 'numbers.json', msg: `invalid JSON in ${path.basename(numbersPath)}: ${err.message}`, fix: 'regenerate numbers.json via toy.mjs' });
    }
  }

  // (2) Inspect assets.js
  const assetsInfo = inspectEpisodeAssets(epDir, numbers || {}, episode);
  if (!assetsInfo.ok) {
    fails.push({
      field: 'assets.js',
      msg: assetsInfo.error,
      fix: 'ensure assets.js exists and exports { parts, anchors } or a builder function',
    });
  }

  const cuesPath = path.join(epDir, 'narration', 'cues.json');
  let cues = null;
  if (!draft && fs.existsSync(cuesPath)) {
    try {
      cues = JSON.parse(fs.readFileSync(cuesPath, 'utf8'));
    } catch (err) {
      fails.push({ field: 'narration/cues.json', msg: `invalid JSON in narration/cues.json: ${err.message}`, fix: 're-run `ink video narrate`' });
    }
  }

  const seenSceneIds = new Set();
  const seenBeatIds = new Set();

  if (Array.isArray(episode.scenes)) {
    episode.scenes.forEach((sc, si) => {
      const sp = `scenes[${si}]`;
      if (!isPlainObject(sc)) {
        fails.push({ field: sp, msg: 'scene entry must be an object', fix: `write ${sp} as { id, beats: [...] }` });
        return;
      }
      if (typeof sc.id !== 'string' || !sc.id.trim()) {
        fails.push({ field: `${sp}.id`, msg: 'scene must have a string id', fix: `set ${sp}.id (e.g. "s01")` });
      } else if (seenSceneIds.has(sc.id)) {
        fails.push({ field: `${sp}.id`, msg: `duplicate scene id "${sc.id}"`, fix: 'make scene ids unique' });
      } else {
        seenSceneIds.add(sc.id);
      }

      const scTargets = new Set([
        ...assetsInfo.allTargets,
        ...(assetsInfo.byScene?.[sc.id]?.targets || []),
      ]);

      const checkTarget = (targetId, fieldPath) => {
        if (!assetsInfo.ok) return;
        if (typeof targetId !== 'string' || !targetId.trim()) {
          fails.push({ field: fieldPath, msg: 'target id must be a non-empty string', fix: `pass a declared part/anchor id at ${fieldPath}` });
          return;
        }
        if (!scTargets.has(targetId)) {
          fails.push({
            field: fieldPath,
            msg: `unresolved target "${targetId}" (not declared in assets.js parts/anchors)`,
            fix: `declare "${targetId}" in assets.js parts/anchors or fix ${fieldPath}`,
          });
        }
      };

      const checkFocusTarget = (rawRef, fieldPath) => {
        if (!assetsInfo.ok) return;
        const parsed = parseFocusTarget(rawRef);
        if (parsed.kind === 'wildcard' || parsed.kind === 'tag') return;
        if (parsed.kind === 'invalid') {
          fails.push({
            field: fieldPath,
            msg: parsed.reason,
            fix: `pass a declared partId, "partId:subKey", or "@tag" at ${fieldPath}`,
          });
          return;
        }
        if (parsed.kind === 'scoped') {
          if (!scTargets.has(parsed.raw) && !scTargets.has(parsed.partId)) {
            fails.push({
              field: fieldPath,
              msg: `unresolved focus target "${parsed.raw}" (part "${parsed.partId}" not declared in assets.js parts/anchors)`,
              fix: `declare "${parsed.partId}" in assets.js parts/anchors or fix ${fieldPath}`,
            });
          }
          return;
        }
        checkTarget(parsed.partId, fieldPath);
      };

      const checkCameraTarget = (camSpec, fieldPath, { allowBool = false } = {}) => {
        if (camSpec == null || camSpec === 'wide' || camSpec === '*') return;
        if (typeof camSpec === 'boolean') {
          if (allowBool) return;
          fails.push({
            field: fieldPath,
            msg: `invalid boolean camera target at ${fieldPath}`,
            fix: `set ${fieldPath} to "wide", a declared partId, or { target, zoom }`,
          });
          return;
        }
        if (typeof camSpec === 'string') {
          const s = camSpec.trim();
          if (!s) {
            checkTarget(s, fieldPath);
            return;
          }
          if (s.includes(':')) {
            const parsed = parseFocusTarget(s);
            if (parsed.kind !== 'scoped') {
              fails.push({
                field: fieldPath,
                msg: `malformed camera/zoom target "${s}"`,
                fix: `use a declared partId or "wide" at ${fieldPath}`,
              });
            } else if (assetsInfo.ok && !scTargets.has(s) && !scTargets.has(parsed.partId)) {
              fails.push({
                field: fieldPath,
                msg: `unresolved camera/zoom target "${s}" (part "${parsed.partId}" not declared in assets.js parts/anchors)`,
                fix: `declare "${parsed.partId}" in assets.js parts/anchors or fix ${fieldPath}`,
              });
            }
            return;
          }
          checkTarget(s, fieldPath);
          return;
        }
        if (isPlainObject(camSpec)) {
          if (camSpec.wide) return;
          const tId = camSpec.target !== undefined ? camSpec.target : camSpec.to;
          if (tId != null) {
            checkCameraTarget(tId, `${fieldPath}.target`, { allowBool: false });
          } else if (!isPlainObject(camSpec.box)) {
            fails.push({
              field: fieldPath,
              msg: 'camera move missing target or box',
              fix: `set ${fieldPath}.target to a declared part/anchor`,
            });
          }
          return;
        }
        fails.push({
          field: fieldPath,
          msg: `invalid camera/zoom value (${typeof camSpec})`,
          fix: `set ${fieldPath} to "wide", a declared partId${allowBool ? ', true' : ''}, or { target, zoom }`,
        });
      };

      const checkRefContainer = (obj, basePath, beatObj) => {
        if (!isPlainObject(obj)) return;
        for (const key of ['reveal', 'show', 'retire', 'unknown', 'chosen', 'settled', 'landmarks']) {
          if (obj[key] == null) continue;
          const items = Array.isArray(obj[key]) ? obj[key] : [obj[key]];
          items.forEach((entry, idx) => {
            const targetId = isPlainObject(entry) ? (entry.id || entry.target || entry.part) : entry;
            checkTarget(targetId, `${basePath}.${key}${Array.isArray(obj[key]) ? `[${idx}]` : ''}`);
          });
        }
        if (obj.rejected != null) {
          const items = Array.isArray(obj.rejected) ? obj.rejected : [obj.rejected];
          items.forEach((entry, idx) => {
            const targetId = isPlainObject(entry) ? (entry.id || entry.target) : entry;
            checkTarget(targetId, `${basePath}.rejected${Array.isArray(obj.rejected) ? `[${idx}]` : ''}`);
          });
        }
        if (obj.dockChip != null) {
          const items = Array.isArray(obj.dockChip) ? obj.dockChip : [obj.dockChip];
          items.forEach((entry, idx) => {
            const targetId = isPlainObject(entry) ? (entry.id || entry.part) : entry;
            checkTarget(targetId, `${basePath}.dockChip${Array.isArray(obj.dockChip) ? `[${idx}]` : ''}`);
          });
        }
        if (obj.replace != null) {
          if (!isPlainObject(obj.replace)) {
            fails.push({ field: `${basePath}.replace`, msg: 'replace must be { out, in }', fix: `set ${basePath}.replace to { out: [...], in: [...] }` });
          } else {
            toList(obj.replace.out).forEach((idRef, idx) => checkTarget(idRef, `${basePath}.replace.out[${idx}]`));
            toList(obj.replace.in).forEach((idRef, idx) => checkTarget(idRef, `${basePath}.replace.in[${idx}]`));
          }
        }
        if (obj.solo != null) {
          const soloObj = isPlainObject(obj.solo) ? obj.solo : null;
          const soloList = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : obj.solo);
          soloList.forEach((idRef, idx) => checkTarget(idRef, `${basePath}.solo[${idx}]`));
        }
        if (obj.release !== undefined && typeof obj.release !== 'boolean') {
          fails.push({
            field: `${basePath}.release`,
            msg: 'release must be a boolean',
            fix: `set ${basePath}.release to true or false`,
          });
        }
        if (obj.focus != null && obj.focus !== '*') {
          if (Array.isArray(obj.focus)) {
            obj.focus.forEach((idRef, idx) => checkFocusTarget(idRef, `${basePath}.focus[${idx}]`));
          } else {
            checkFocusTarget(obj.focus, `${basePath}.focus`);
          }
        }
        if (obj.spotlight !== undefined && obj.spotlight !== null && obj.spotlight !== false && obj.spotlight !== '*') {
          if (typeof obj.spotlight === 'string') {
            checkFocusTarget(obj.spotlight, `${basePath}.spotlight`);
          } else if (Array.isArray(obj.spotlight)) {
            obj.spotlight.forEach((idRef, idx) => checkFocusTarget(idRef, `${basePath}.spotlight[${idx}]`));
          } else if (isPlainObject(obj.spotlight)) {
            const sp = obj.spotlight;
            if (sp.release !== undefined && typeof sp.release !== 'boolean') {
              fails.push({
                field: `${basePath}.spotlight.release`,
                msg: 'spotlight.release must be a boolean',
                fix: `set ${basePath}.spotlight.release to true or false`,
              });
            }
            for (const tk of ['targets', 'focus', 'target']) {
              if (sp[tk] === undefined || sp[tk] === null || sp[tk] === '*') continue;
              if (Array.isArray(sp[tk])) {
                sp[tk].forEach((r, idx) => checkFocusTarget(r, `${basePath}.spotlight.${tk}[${idx}]`));
              } else {
                checkFocusTarget(sp[tk], `${basePath}.spotlight.${tk}`);
              }
            }
            if (sp.zoom !== undefined && sp.zoom !== null) {
              checkCameraTarget(sp.zoom, `${basePath}.spotlight.zoom`, { allowBool: true });
            }
            if (sp.camera !== undefined && sp.camera !== null) {
              checkCameraTarget(sp.camera, `${basePath}.spotlight.camera`, { allowBool: true });
            }
            if (sp.cam !== undefined && sp.cam !== null) {
              checkCameraTarget(sp.cam, `${basePath}.spotlight.cam`, { allowBool: true });
            }
            for (const dk of ['dim', 'spotDim']) {
              if (sp[dk] !== undefined && sp[dk] !== null) {
                const dv = toFiniteNumber(sp[dk]);
                if (dv === null || dv < 0 || dv > 1) {
                  fails.push({
                    field: `${basePath}.spotlight.${dk}`,
                    msg: `spotlight.${dk} must be a number in [0, 1]`,
                    fix: `set ${basePath}.spotlight.${dk} to a number between 0 and 1`,
                  });
                }
              }
            }
          } else {
            fails.push({
              field: `${basePath}.spotlight`,
              msg: 'invalid spotlight spec',
              fix: `set ${basePath}.spotlight to { targets, zoom, dim } or false`,
            });
          }
        }
        if (obj.zoom !== undefined && obj.zoom !== null) {
          checkCameraTarget(obj.zoom, `${basePath}.zoom`, { allowBool: true });
        }
        const camSpec = obj.camera !== undefined ? obj.camera : obj.cam;
        if (camSpec !== undefined && camSpec !== null) {
          checkCameraTarget(camSpec, `${basePath}.camera`, { allowBool: false });
        }
        if (isPlainObject(obj.think) && obj.think.target != null) {
          checkTarget(obj.think.target, `${basePath}.think.target`);
        }
        if (isPlainObject(obj.predict) && obj.predict.target != null) {
          checkTarget(obj.predict.target, `${basePath}.predict.target`);
        }
        if (obj.at !== undefined && beatObj) {
          const beatCue = cues ? lookupLintBeatCue(cues, beatObj.id) : null;
          validateCueAt(obj.at, beatObj, `${basePath}.at`, fails, beatCue);
        }
      };

      for (const ip of toList(sc.initialParts)) {
        checkTarget(ip, `${sp}.initialParts`);
      }

      if (!Array.isArray(sc.beats) || sc.beats.length === 0) {
        fails.push({ field: `${sp}.beats`, msg: 'scene must contain at least one beat', fix: `add beats[] to ${sp}` });
        return;
      }

      sc.beats.forEach((beat, bi) => {
        const bp = `${sp}.beats[${bi}]`;
        if (!isPlainObject(beat)) {
          fails.push({ field: bp, msg: 'beat must be an object', fix: `write ${bp} as { id, narration, shows, subCues }` });
          return;
        }
        if (typeof beat.id !== 'string' || !beat.id.trim()) {
          fails.push({ field: `${bp}.id`, msg: 'beat must have a string id', fix: `set ${bp}.id` });
        } else if (seenBeatIds.has(beat.id)) {
          fails.push({ field: `${bp}.id`, msg: `duplicate beat id "${beat.id}"`, fix: 'make beat ids unique' });
        } else {
          seenBeatIds.add(beat.id);
        }

        // (9) Narration word count (30–65 target; warn <20 or >75; fail >90)
        const rawNarr = Array.isArray(beat.narration)
          ? beat.narration.join(' ')
          : (beat.narration ?? beat.say ?? '');
        const narrStr = typeof rawNarr === 'string' ? rawNarr : String(rawNarr || '');
        const wc = countSpokenWords(narrStr);
        if (beat.narration != null && wc > 90) {
          fails.push({
            field: `${bp}.narration`,
            msg: `narration has ${wc} spoken words (max 90; target 30–65)`,
            fix: `split or trim ${bp}.narration to 30–65 spoken words`,
          });
        } else if (beat.narration != null && wc > 75) {
          warns.push({
            field: `${bp}.narration`,
            msg: `narration has ${wc} spoken words (target 30–65; > 75 may drag)`,
            fix: `tighten ${bp}.narration toward 30–65 spoken words`,
          });
        } else if (beat.narration != null && wc > 0 && wc < 20) {
          warns.push({
            field: `${bp}.narration`,
            msg: `narration has ${wc} spoken words (target 30–65; < 20 may feel rushed)`,
            fix: `expand ${bp}.narration to 30–65 spoken words`,
          });
        }

        // (2) Beat shows[] validation
        if (wc > 0 && (!Array.isArray(beat.shows) || beat.shows.length === 0)) {
          fails.push({
            field: `${bp}.shows`,
            msg: 'narrated beat must declare shows[] binding every claim to an asset target',
            fix: `add shows: [{ claim, target, at }] on ${bp}`,
          });
        } else if (Array.isArray(beat.shows)) {
          beat.shows.forEach((sh, shi) => {
            const shp = `${bp}.shows[${shi}]`;
            if (!isPlainObject(sh)) {
              fails.push({ field: shp, msg: 'show entry must be { claim, target, at }', fix: `fix ${shp}` });
              return;
            }
            if (typeof sh.claim !== 'string' || !sh.claim.trim()) {
              fails.push({ field: `${shp}.claim`, msg: 'show entry missing claim text', fix: `add claim string at ${shp}.claim` });
            }
            checkTarget(sh.target, `${shp}.target`);
            const beatCue = cues ? lookupLintBeatCue(cues, beat.id) : null;
            validateCueAt(sh.at, beat, `${shp}.at`, fails, beatCue);
          });
        }

        // (3) Beat-level + subCues[*] target resolution
        checkRefContainer(beat, bp, null);
        if (Array.isArray(beat.subCues)) {
          beat.subCues.forEach((sub, sci) => {
            const scp = `${bp}.subCues[${sci}]`;
            if (!isPlainObject(sub)) {
              fails.push({ field: scp, msg: 'subCue must be an object', fix: `write ${scp} as { at, ... }` });
              return;
            }
            checkRefContainer(sub, scp, beat);
          });
        }
      });
    });
  }

  // (4) Post-narrate VTT cleanliness (!draft when captions.vtt exists)
  const vttPath = [path.join(epDir, 'out', 'captions.vtt'), path.join(epDir, 'captions.vtt')].find((p) => fs.existsSync(p));
  if (!draft && vttPath) {
    const vttText = fs.readFileSync(vttPath, 'utf8');
    if (/\[\s*pause\b/i.test(vttText)) {
      fails.push({
        field: 'captions.vtt',
        msg: 'captions.vtt contains raw [pause ...] tag(s)',
        fix: 'regenerate captions.vtt via `ink video narrate` using stripPauseTags()',
      });
    }
    const checkVttScopeForLeaks = (vttScopeText, authoredScopeText, beatId = null) => {
      if (!vttScopeText) return;
      const reportedLeaks = new Set();
      const reportedExcess = [];

      for (const [k, v] of Object.entries(episode.pronounce || {})) {
        const key = String(k || '').trim();
        const rep = String(v || '').replace(/\s+/g, ' ').trim();
        if (!rep || rep.toLowerCase() === key.toLowerCase()) continue;
        const vttCount = countPhraseTokenMatches(vttScopeText, rep);
        if (vttCount === 0) continue;
        const authoredCount = countPhraseTokenMatches(authoredScopeText, rep);
        if (vttCount > authoredCount) {
          reportedLeaks.add(rep.toLowerCase());
          reportedExcess.push({ phrase: rep, excess: vttCount - authoredCount });
          fails.push({
            rule: 'vtt-pronounce-leak',
            field: 'captions.vtt',
            msg: beatId
              ? `captions.vtt (beat "${beatId}") contains leaked phonetic pronounce replacement ${JSON.stringify(rep)} (for ${JSON.stringify(key)}; ${vttCount} in VTT vs ${authoredCount} authored)`
              : `captions.vtt contains leaked phonetic pronounce replacement ${JSON.stringify(rep)} (for ${JSON.stringify(key)}; ${vttCount} in VTT vs ${authoredCount} authored)`,
            fix: 'keep normalizeForSpeech() strictly on TTS input; write sayPlain to captions.vtt',
          });
        }
      }
      for (const leak of BUILTIN_PHONETIC_LEAKS) {
        if (reportedLeaks.has(leak.toLowerCase())) continue;
        const vttCount = countPhraseTokenMatches(vttScopeText, leak);
        if (vttCount === 0) continue;
        const authoredCount = countPhraseTokenMatches(authoredScopeText, leak);
        const covered = reportedExcess.reduce(
          (sum, prev) => sum + prev.excess * countPhraseTokenMatches(prev.phrase, leak),
          0,
        );
        const netExcess = vttCount - covered - authoredCount;
        if (netExcess > 0) {
          reportedLeaks.add(leak.toLowerCase());
          reportedExcess.push({ phrase: leak, excess: netExcess });
          fails.push({
            rule: 'vtt-pronounce-leak',
            field: 'captions.vtt',
            msg: beatId
              ? `captions.vtt (beat "${beatId}") contains phonetic TTS artifact ${JSON.stringify(leak)} (${vttCount} in VTT vs ${authoredCount} authored)`
              : `captions.vtt contains phonetic TTS artifact ${JSON.stringify(leak)}`,
            fix: 'regenerate captions.vtt from sayPlain text instead of spoken TTS string',
          });
        }
      }
    };

    const parsedVttCues = parseVttCues(vttText);
    const authoredBeats = collectEpisodeAuthoredBeats(episode, numbers);
    const alignment = alignVttCuesToBeats(parsedVttCues, authoredBeats, cues);
    if (alignment.aligned) {
      for (const rec of alignment.pairs) {
        if (rec.vttTexts.length === 0) continue;
        checkVttScopeForLeaks(rec.vttTexts.join(' ').replace(/\s+/g, ' ').trim(), rec.authoredPlain, rec.beatId);
      }
    } else {
      const vttCueText = parsedVttCues.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
      const authoredPlain = authoredBeats.map((b) => b.authoredPlain).join(' ').replace(/\s+/g, ' ').trim();
      checkVttScopeForLeaks(vttCueText, authoredPlain, null);
    }
  }

  // (5) Post-narrate spokenWpm check (!draft when narration/cues.json exists)
  if (!draft && cues) {
    const preset = String(cues.preset || episode.audio?.preset || 'calm-tutor');
    if (preset === 'calm-tutor') {
      const beatCues = Array.isArray(cues.beatList)
        ? cues.beatList
        : Object.values(isPlainObject(cues.beats) ? cues.beats : {});
      for (const bc of beatCues) {
        if (!bc || !(bc.words > 0) || !(bc.spokenWpm > 0)) continue;
        const bid = bc.beatId || 'beat';
        const wpm = Number(bc.spokenWpm);
        if (wpm > CALM_PACING_BOUNDS.failAbove || wpm < CALM_PACING_BOUNDS.failMin) {
          fails.push({
            rule: 'calmPacing',
            field: `cues.${bid}.spokenWpm`,
            msg: `beat "${bid}" spokenWpm ${wpm} outside calm-tutor required range [${CALM_PACING_BOUNDS.failMin}, ${CALM_PACING_BOUNDS.failAbove}]`,
            fix: `re-narrate with --preset calm-tutor --rate ${CALM_PACING_BOUNDS.rate} --adaptive-wpm`,
          });
        } else if (wpm > CALM_PACING_BOUNDS.warnAbove || wpm < CALM_PACING_BOUNDS.passMin) {
          warns.push({
            rule: 'calmPacing',
            field: `cues.${bid}.spokenWpm`,
            msg: `beat "${bid}" spokenWpm ${wpm} outside calm-tutor target [${CALM_PACING_BOUNDS.passMin}, ${CALM_PACING_BOUNDS.passMax}] (warn above ${CALM_PACING_BOUNDS.warnAbove})`,
            fix: `adjust narration rate toward --rate ${CALM_PACING_BOUNDS.rate} or enable --adaptive-wpm`,
          });
        }
      }
    }
  }

  // (6) Series rules via cli/series.mjs
  const localSeriesPath = path.join(epDir, 'series.json');
  let localSeriesDoc = null;
  if (fs.existsSync(localSeriesPath)) {
    try {
      localSeriesDoc = JSON.parse(fs.readFileSync(localSeriesPath, 'utf8'));
    } catch (err) {
      fails.push({ field: 'series.json', msg: `invalid JSON in series.json: ${err.message}`, fix: 'fix series.json syntax' });
    }
  }
  const seriesPlan = localSeriesDoc?.plan || episode.series?.plan || episode.plan || null;
  if (seriesPlan != null) {
    const planCheck = validateSeriesPlan(seriesPlan);
    for (const errMsg of planCheck.errors) {
      fails.push({
        field: 'series.plan',
        msg: errMsg,
        fix: `limit each episode in plan[*] to <= ${MAX_NEW_IDEAS_PER_PART} newIdeas`,
      });
    }
  }
  const partNum = Number(episode.meta?.part ?? episode.part ?? episode.series?.part ?? 1);
  if (Number.isInteger(partNum) && partNum >= 2) {
    const rbEpisode = {
      ...episode,
      part: partNum,
      reachBack: episode.reachBack ?? episode.meta?.reachBack ?? episode.series?.reachBack,
    };
    const rbCheck = validateEpisodeReachBack(rbEpisode, { part: partNum });
    if (!rbCheck.ok) {
      for (const errMsg of rbCheck.errors) {
        fails.push({ field: 'series.reachBack', msg: errMsg, fix: 'add reachBack metadata and a reachBack: true think stop in scenes 1–3' });
      }
    } else {
      const hasMeta = Boolean(rbEpisode.reachBack && rbEpisode.reachBack !== false);
      const earlyScenes = Array.isArray(episode.scenes) ? episode.scenes.slice(0, 3) : [];
      const hasEarlyThink = earlyScenes.some((sc) => (
        (sc?.think && sc.think.reachBack === true)
        || (Array.isArray(sc?.beats) && sc.beats.some((b) => (
          (b?.think && b.think.reachBack === true)
          || (Array.isArray(b?.subCues) && b.subCues.some((sub) => sub?.think && sub.think.reachBack === true))
        )))
      ));
      if (!hasMeta || !hasEarlyThink) {
        fails.push({
          field: 'series.reachBack',
          msg: `part ${partNum} (>= 2) requires BOTH reachBack metadata and a reachBack: true think stop in scenes 1–3`,
          fix: 'include both episode.reachBack (or meta.reachBack) and a think: { reachBack: true, ... } stop in scenes 1–3',
        });
      }
    }
  }
  if (localSeriesDoc) {
    const visCheck = validateVisualsRepetition(localSeriesDoc);
    for (const w of visCheck.warnings) {
      warns.push({ field: 'series.visualsUsed', msg: w, fix: 'vary visual analogies and templates across consecutive episodes' });
    }
  }

  // (7) Stacked \dfrac only across episode.json + assets.js math fields
  collectTexViolations(episode, '', fails);
  for (const mf of assetsInfo.mathFields) {
    collectTexViolations({ tex: mf.tex }, mf.path.replace(/\.tex$/, ''), fails);
  }

  // (8) Anti-collage composition check (Decision §2)
  if (assetsInfo.ok && Array.isArray(episode.scenes)) {
    runAntiCollageCheck(episode, assetsInfo, fails);
  }

  // (8b) Story / Visual-Proof & Pedagogy checks (Sprint 2 Voice + Visual-Lock rules)
  if (assetsInfo.ok && Array.isArray(episode.scenes)) {
    runStaticTableCausalClaimCheck(episode, assetsInfo, fails);
    runFormulaProvenanceCheck(episode, assetsInfo, fails);
    runBeatPacingAndDwellCheck(episode, assetsInfo, draft ? null : cues, fails, warns, {
      numbers,
      profile: opts.profile,
      preset: opts.preset,
      targetWpm: opts.targetWpm,
    });
  }
  if (!draft && Array.isArray(episode.scenes)) {
    const cut = evaluateMechanismCutaway(episode, assetsInfo);
    if (!cut.ok) {
      fails.push({
        rule: 'mechanism-cutaway-present',
        field: 'episode.mechanism-cutaway-present',
        msg: `episode contains ${cut.reason} without an explicit micro-mechanism cutaway (shows[].cutaway: true or kind: "cutaway")`,
        fix: 'add at least one micro-mechanism cutaway beat (e.g. eigenvector projection, enzyme binding pocket, wave cancellation, or function ramp) with shows[]: { ..., kind: "cutaway", cutaway: true }',
      });
    }
  }
  if (Array.isArray(episode.scenes)) {
    runFourAngleCoverageCheck(episode, seenBeatIds, draft, fails);
  }

  // (9b) Placeholder resolution against numbers.json
  if (isPlainObject(numbers)) {
    collectPlaceholderViolations(episode, numbers, '', fails);
  }

  const durationEst = Array.isArray(episode.scenes)
    ? estimateEpisodeDuration(episode, {
      numbers,
      profile: opts.profile,
      preset: opts.preset,
      targetWpm: opts.targetWpm,
    })
    : null;

  return {
    ok: fails.length === 0,
    id,
    epDir,
    episodePath,
    draft,
    ...(durationEst ? {
      estDurSec: durationEst.estDurSec,
      estTargetWpm: durationEst.targetWpm,
      estPreset: durationEst.preset,
      beatEstDurSec: durationEst.beats,
    } : {}),
    fails,
    warns,
  };
}

function formatLintFindingLine(level, item) {
  if (typeof item === 'string') {
    const msg = item.trim() || 'lint finding';
    return `${level} lint | ${msg}`;
  }
  const label = String(item?.field ?? item?.check ?? item?.rule ?? 'lint').trim() || 'lint';
  const fix = item?.fix != null ? String(item.fix).trim() : '';
  const candidates = [item?.detail, item?.msg, item?.message];
  let body = '';
  for (const cand of candidates) {
    if (cand != null && String(cand).trim()) {
      body = String(cand).trim();
      break;
    }
  }
  if (fix) {
    body = body.replace(/\s*\|\s*fix:\s*[\s\S]*$/i, '').trim();
  }
  if (!body) {
    body = item?.at != null ? `at t=${item.at}` : 'lint finding';
  }
  return fix ? `${level} ${label} | ${body} | fix: ${fix}` : `${level} ${label} | ${body}`;
}

/**
 * Format visual lint results (`tools/lint.mjs` `{ check, at, msg, fix }`, legacy `.detail`,
 * or skipped/null in text/draft mode) into deterministic lines with zero `"undefined"` strings.
 */
export function formatVisualLintLines(visualRes, targetLabel = '') {
  const labelSuffix = targetLabel ? ` ${targetLabel}` : '';
  if (!isPlainObject(visualRes)) {
    return [`SKIP visual lint${labelSuffix} (skipped or unavailable in text/draft mode)`];
  }
  const fails = Array.isArray(visualRes.fails) ? visualRes.fails : [];
  const warns = Array.isArray(visualRes.warns) ? visualRes.warns : [];
  const pass = visualRes.pass !== undefined
    ? Boolean(visualRes.pass)
    : (visualRes.ok !== undefined ? Boolean(visualRes.ok) : fails.length === 0);
  const tag = pass ? 'OK  ' : 'FAIL';
  const gfVal = visualRes.checks?.graphicFill;
  const gf = gfVal != null && gfVal !== '' && Number.isFinite(Number(gfVal))
    ? ` graphicFill=${gfVal}`
    : '';
  const idSuffix = labelSuffix || (visualRes.id ? ` ${visualRes.id}` : '');
  const lines = [`${tag} visual lint${idSuffix} (fails=${fails.length}, warns=${warns.length}${gf})`];
  for (const f of fails) lines.push(formatLintFindingLine('FAIL', f));
  for (const w of warns) lines.push(formatLintFindingLine('WARN', w));
  return lines;
}

export function formatVideoLintLines(res) {
  if (!isPlainObject(res)) {
    return ['FAIL lint | empty or invalid lint result'];
  }
  const lines = [];
  const warns = Array.isArray(res.warns) ? res.warns : [];
  const fails = Array.isArray(res.fails) ? res.fails : [];
  for (const w of warns) lines.push(formatLintFindingLine('WARN', w));
  for (const f of fails) lines.push(formatLintFindingLine('FAIL', f));
  const ok = res.ok !== undefined
    ? Boolean(res.ok)
    : (res.pass !== undefined ? Boolean(res.pass) : fails.length === 0);
  if (ok) lines.push(`OK   ${res.id || 'episode'} (${warns.length} warns)`);
  if (res.estDurSec != null && Number.isFinite(Number(res.estDurSec))) {
    const total = Number(res.estDurSec).toFixed(1);
    const metaBits = [];
    if (res.estTargetWpm != null && Number.isFinite(Number(res.estTargetWpm))) {
      metaBits.push(`${Number(res.estTargetWpm)} WPM`);
    }
    if (res.estPreset) metaBits.push(String(res.estPreset));
    const metaSuffix = metaBits.length ? ` (${metaBits.join(', ')})` : '';
    const beatList = Array.isArray(res.beatEstDurSec) ? res.beatEstDurSec : [];
    const beatParts = beatList
      .filter((b) => b && b.beatId && Number.isFinite(Number(b.estDurSec)))
      .map((b) => `${b.beatId}=${Number(b.estDurSec).toFixed(1)}s`);
    const beatSuffix = beatParts.length ? ` | ${beatParts.join(', ')}` : '';
    lines.push(`EST  estDurSec=${total}s${metaSuffix}${beatSuffix}`);
  }
  if (res.visual !== undefined) {
    lines.push(...formatVisualLintLines(res.visual, res.visualLabel || ''));
  }
  return lines;
}

export const VIDEO_LINT_USAGE = 'usage: ink video lint <ep-dir> [--draft] [--visual] [--look plate|poster] [--pal rose|night] [--scene s01] [--json] [--compact] [--check-gate6]';

export function runVideoLint(epInput, flags = {}) {
  if (!epInput || flags.help) {
    console.log(VIDEO_LINT_USAGE);
    return flags.help ? 0 : 1;
  }
  const res = lintVideoEpisode(epInput, { draft: Boolean(flags.draft) });
  if (flags['check-gate6'] || flags.checkGate6) {
    const g6 = validateGate6Audit(res.epDir);
    if (!g6.ok) res.fails.push(...g6.fails);
    res.ok = res.fails.length === 0;
    res.gate6 = g6;
  }
  if (flags.json || flags.compact) {
    console.log(flags.compact ? JSON.stringify(res) : JSON.stringify(res, null, 2));
  } else {
    for (const line of formatVideoLintLines(res)) console.log(line);
  }
  return res.ok ? 0 : 1;
}

function parseDirectLintArgv(argv) {
  const BOOL = new Set(['help', 'draft', 'visual', 'json', 'compact', 'check-gate6']);
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { flags.help = true; continue; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
        continue;
      }
      const k = a.slice(2);
      if (BOOL.has(k)) { flags[k] = true; continue; }
      if (i + 1 < argv.length) { flags[k] = argv[++i]; continue; }
      flags[k] = true;
      continue;
    }
    pos.push(a);
  }
  return { pos, flags };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { pos, flags } = parseDirectLintArgv(process.argv.slice(2));
  process.exitCode = runVideoLint(pos[0], flags);
}
