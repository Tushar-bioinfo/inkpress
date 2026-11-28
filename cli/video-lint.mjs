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
  trailingPauseSecFromSegments,
} from './audio-text.mjs';
import * as audioText from './audio-text.mjs';
import { loadProfile } from './kit.mjs';
import { TEX_FIELD_KEYS, findInlineSlashFractions } from './lesson-lint.mjs';
import {
  MAX_NEW_IDEAS_PER_PART,
  getSeriesDir,
  validateEpisodeReachBack,
  validateSeriesPlan,
  validateVisualsRepetition,
} from './series.mjs';

export const DEFAULT_POINT_PAUSE_SEC = 1.3;
export const POINT_PAUSE_SEC = DEFAULT_POINT_PAUSE_SEC;
export const NOOP_ZOOM_MIN_SCALE = 1.08;
export const SHOT_VERBS = Object.freeze(['center', 'lean', 'walk', 'back', 'cut']);

export {
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_RANGE_SEC,
  PAUSE_DEFAULT_SEC,
};

const ENGINE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine');
let cachedEngineHelpers = null;
let cachedPartsEngine = null;

function loadPartsEngineSource() {
  const partsPath = path.join(ENGINE_DIR, 'parts.js');
  const stat = fs.statSync(partsPath);
  if (cachedPartsEngine && cachedPartsEngine.mtimeMs === stat.mtimeMs && cachedPartsEngine.size === stat.size) {
    return cachedPartsEngine;
  }
  const src = fs.readFileSync(partsPath, 'utf8');
  cachedPartsEngine = { partsPath, src, mtimeMs: stat.mtimeMs, size: stat.size };
  return cachedPartsEngine;
}

function loadVideoEngineHelpers() {
  const cuePath = path.join(ENGINE_DIR, 'cue.js');
  const stagePath = path.join(ENGINE_DIR, 'video-stage.js');
  const cueStat = fs.statSync(cuePath);
  const stageStat = fs.statSync(stagePath);
  if (
    cachedEngineHelpers
    && cachedEngineHelpers.cueMtimeMs === cueStat.mtimeMs
    && cachedEngineHelpers.cueSize === cueStat.size
    && cachedEngineHelpers.stageMtimeMs === stageStat.mtimeMs
    && cachedEngineHelpers.stageSize === stageStat.size
  ) {
    return cachedEngineHelpers.helpers;
  }

  const ctx = vm.createContext({
    Ink: {},
    console: { log() {}, warn() {}, error() {} },
  });
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInContext(fs.readFileSync(cuePath, 'utf8'), ctx, { filename: cuePath });
  vm.runInContext(fs.readFileSync(stagePath, 'utf8'), ctx, { filename: stagePath });

  const cueApi = ctx.Ink?.cue || {};
  const videoApi = ctx.Ink?.video || {};
  const resolveZoomScale = typeof videoApi.resolveZoomScale === 'function'
    ? videoApi.resolveZoomScale
    : cueApi.resolveZoomScale;
  const checkNoopZoom = typeof videoApi.checkNoopZoom === 'function'
    ? videoApi.checkNoopZoom
    : cueApi.checkNoopZoom;
  const draftBeatTiming = typeof videoApi.draftBeatTiming === 'function'
    ? videoApi.draftBeatTiming
    : null;
  const offFrameAlpha = typeof cueApi.offFrameAlpha === 'function'
    ? cueApi.offFrameAlpha
    : null;
  const minScale = toFiniteNumber(videoApi.NOOP_ZOOM_MIN_SCALE ?? cueApi.NOOP_ZOOM_MIN_SCALE) ?? NOOP_ZOOM_MIN_SCALE;
  const shotVerbs = Array.isArray(videoApi.SHOT_VERBS) && videoApi.SHOT_VERBS.length
    ? Object.freeze(videoApi.SHOT_VERBS.map((v) => String(v).toLowerCase()))
    : SHOT_VERBS;

  const helpers = {
    resolveZoomScale,
    checkNoopZoom,
    offFrameAlpha,
    draftBeatTiming,
    NOOP_ZOOM_MIN_SCALE: minScale,
    SHOT_VERBS: shotVerbs,
  };
  cachedEngineHelpers = {
    cueMtimeMs: cueStat.mtimeMs,
    cueSize: cueStat.size,
    stageMtimeMs: stageStat.mtimeMs,
    stageSize: stageStat.size,
    helpers,
  };
  return helpers;
}

function clampLintPauseSec(raw) {
  return Number(Math.min(audioText.PAUSE_MAX_SEC, Math.max(audioText.PAUSE_MIN_SEC, raw)).toFixed(4));
}

function toPositiveFiniteNumber(v) {
  const n = toFiniteNumber(v);
  return n != null && n > 0 ? n : null;
}

/**
 * Resolve `[pause point]` duration (Phase 0 locked default `1.3` s), honoring:
 * `opts.pointPauseSec ?? cues?.pointPauseSec ?? episode.pointPauseSec ?? episode.audio?.pointPauseSec`
 * (positive finite only, accepting `cues` via `opts.cues` or the 3rd argument),
 * then use the positive `Ink.video.POINT_PAUSE_SEC` from the engine.
 */
export function resolveLintPointPauseSec(episode = null, opts = {}, cues = null) {
  const o = isPlainObject(opts) ? opts : {};
  const ep = isPlainObject(episode) ? episode : (isPlainObject(o.episode) ? o.episode : null);
  const cuesObj = isPlainObject(cues) ? cues : (isPlainObject(o.cues) ? o.cues : null);
  const direct = toPositiveFiniteNumber(o.pointPauseSec)
    ?? toPositiveFiniteNumber(cuesObj?.pointPauseSec)
    ?? toPositiveFiniteNumber(ep?.pointPauseSec)
    ?? toPositiveFiniteNumber(ep?.audio?.pointPauseSec);
  if (direct != null) {
    return clampLintPauseSec(direct);
  }
  const enginePause = toPositiveFiniteNumber(audioText.resolveEnginePointPauseSec(o.enginePath));
  return enginePause == null ? DEFAULT_POINT_PAUSE_SEC : clampLintPauseSec(enginePause);
}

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
  sayItShowIt: 'Every spoken claim binds to a drawing/spotlight/reveal within +/-0.25s; one thing lit per sentence unless twins declared; zero spoilers; zero ghost chips; rejected parts marked with a c2 margin bracket (rejected: 1 for S.* draw items, no X/strikethrough).',
  zeroImagination: 'Zero-Imagination watch audit: no causal, geometric, or area sentence leaves the viewer on a static table/card picturing geometry in their head; includes >= 1 micro-mechanism cutaway.',
  firstPrinciples: 'Concrete study/toy first; Formula-First Named Recipe -> Operand-by-Operand Provenance (waived only if prereqKnows >= 2); <= 3 new ideas; explicit break beat; reachBack in scenes 1-3 for part >= 2.',
  fourAngleIntuition: 'All 4 transfer intuition angles (Logical, Mathematical, Visual, Geometrical) organically proven and mapped via meta.angles or beat angles[].',
  qualifiedNaming: 'Keep real technical terms and unpack generously; exact "of what" qualifiers across speech, bare L3 plate labels (S1), and Symbol Ledger.',
  calmPacing: 'Plain global English friend-over-coffee voice, Natural Flow (connected sentences), idea-paced beats (one idea per beat, no word cap), [pause 0.7] brief + [pause point] (1.3s) after each step + beat-end [pause breath] (1.7s, max 1/beat), 0.30/1.50/1.70s holds (think/predict >= 3.5s, default 4.5s/6.5s), [112, 155] spoken WPM (target 135, warn >158, fail >168, rate 0.87), clean captions.vtt.',
  fullPlateCraft: 'paintPastelBg oil-pastel ground, custom-drawn assets (S.path/S.poly/ctx.spot), engine-automatic live: 1 1.0x focus (Rose 4 locked duotone pens P1-P4 own-hue rest 0.85->1.00 no glow, Night N1 quiet halo no shimmer/breathe/container rings, dim 0.35+blur/0.42), L3 bare labels (zero capsule S.tag), S1 crayon Space Mono + matched KaTeX Greek islands, 4B pen + fill:"crayon", antiCollage, 5A+ camera (zoom >= 1.08x), W1-W3 gates (attentionChoreography, canvasUtilization, textScaleToSpace, restingContrast, motionLiveness, rosePensOnly, focusBlurOnlyDimmed, spotOnePlace, noCrossOrStrike, noContainerGlow).',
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
  pointPauseSec: DEFAULT_POINT_PAUSE_SEC,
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

export const Q_HOLD_MIN_SEC = 3.5;
export const THINK_PROMPT_WARN_WORDS = 14;
export const THINK_PROMPT_MAX_WORDS = 18;
export const THINK_PROMPT_MAX_CHARS = 110;
export const STACKED_PAUSE_CAP_SEC = 2.0;
export const TEMPORAL_LINT_RULES = Object.freeze([
  'cut-continuity',
  'stacked-pause-cap',
  'raw-latex-leak',
  'camera-noop-zoom',
]);

const VIDEO_TEX_FIELDS = new Set([...TEX_FIELD_KEYS, 'formulaTex', 'pluggedTex']);

const PANEL_KINDS = new Set(['panel', 'card', 'figure', 'plot', 'table', 'box']);
const NON_PANEL_KINDS = new Set([
  'label', 'marker', 'annotation', 'axis', 'callout', 'tag', 'chip',
  'dot', 'dots', 'line', 'bracket', 'mark', 'arrow', 'rejected', 'margin-bracket',
  'legend', 'badge', 'title',
]);

const STATIC_PLATE_KINDS = new Set([
  'table', 'text', 'card', 'equation', 'formula', 'plate', 'prose',
  'title', 'badge', 'chip', 'label', 'callout', 'note', 'summary', 'worked',
]);
export const GEOMETRY_PART_KINDS = new Set([
  'plot', 'curve', 'figure', 'graph', 'chart', 'dist', 'distribution',
  'histogram', 'scatter', 'density', 'ramp', 'function', 'axes', 'axis',
  'bars', 'bar', 'dots', 'dot', 'pip', 'pips', 'wedge', 'numberline',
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

function formatLintInterpVal(val) {
  if (val == null) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return String(val);
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
  }
  return String(val);
}

function interpolateNumbersInText(text, numbers) {
  const src = String(text ?? '');
  if (!isPlainObject(numbers) || !src.includes('{')) return src;
  let out = src.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (full, kp) => {
    const res = resolveNumberPath(numbers, kp);
    return !res.found || res.value === undefined ? full : formatLintInterpVal(res.value);
  });
  out = out.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (full, kp, offset, whole) => {
    const before = whole.slice(0, offset);
    if (/(?:\\[A-Za-z]+|[_^]|})$/.test(before)) return full;
    const res = resolveNumberPath(numbers, kp);
    return !res.found || res.value === undefined ? full : formatLintInterpVal(res.value);
  });
  return out;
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
  if (val == null || val === false || val === '') return [];
  if (Array.isArray(val)) return val.filter((x) => x != null && x !== false && x !== '').map(String);
  return [String(val)];
}

function dedupStringList(items) {
  const out = [];
  const seen = new Set();
  for (const item of toList(items)) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function extractPartIds(val) {
  const out = [];
  const seen = new Set();
  for (const item of toList(val)) {
    const parsed = parseFocusTarget(item);
    if (parsed.partId && !seen.has(parsed.partId)) {
      seen.add(parsed.partId);
      out.push(parsed.partId);
    }
  }
  return out;
}

function isRejectedTruthy(val) {
  if (val == null || val === false || val === '' || val === 0) return false;
  if (val === true) return true;
  if (typeof val === 'number') return Number.isFinite(val) && val > 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return Boolean(s) && s !== 'false' && s !== '0' && s !== 'no' && s !== 'none';
  }
  if (Array.isArray(val)) return val.some((entry) => isRejectedTruthy(entry));
  if (isPlainObject(val)) {
    if (val.rejected === false || val.rejected === 0) return false;
    return Boolean(
      val.id || val.target || val.part || val.rejectNote || val.note || val.tag || val.rejected,
    );
  }
  return false;
}

function toLintRectBox(box) {
  if (!box) return null;
  if (Array.isArray(box)) {
    if (box.length < 4) return null;
    const x = Number(box[0]);
    const y = Number(box[1]);
    const w = Number(box[2]);
    const h = Number(box[3]);
    return (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h))
      ? { x, y, w, h }
      : null;
  }
  if (isPlainObject(box.box) && box.box !== box) return toLintRectBox(box.box);
  if (box.w != null && box.h != null && box.x != null && box.y != null) {
    const x = Number(box.x);
    const y = Number(box.y);
    const w = Number(box.w);
    const h = Number(box.h);
    return (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h))
      ? { x, y, w, h }
      : null;
  }
  if (box.cx != null && box.cy != null) {
    const cx = Number(box.cx);
    const cy = Number(box.cy);
    const r = box.r != null ? Number(box.r) : 16;
    return (Number.isFinite(cx) && Number.isFinite(cy) && Number.isFinite(r))
      ? { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }
      : null;
  }
  return null;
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
  const clampFn = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mixFn = (a, b, t) => a + (b - a) * t;
  const handler = {
    get(_t, prop) {
      if (prop === 'W') return 1920;
      if (prop === 'H') return 1080;
      if (prop === 'pal') {
        return {
          id: 'rose',
          kind: 'light, 2-ink',
          dark: false,
          paper: '#F4ECDD',
          paper2: '#EADFCB',
          ink: '#2B1A4F',
          mathInk: '#2B1A4F',
          mute: '#7B6E88',
          c1: '#6A4BA8',
          c2: '#FF5FA2',
          c3: '#C9A0FF',
          c4: '#D9C2FF',
          cat1: '#6A4BA8',
          cat2: '#FF5FA2',
          cat3: '#C9A0FF',
          cat4: '#D9C2FF',
        };
      }
      if (prop === 'dark') return false;
      if (prop === 'numbers') return numbers || {};
      if (prop === 'tw') return (val, a = 0, b = 1) => (b > a ? clampFn((Number(val) - a) / (b - a), 0, 1) : 1);
      if (prop === 'mix') return mixFn;
      if (prop === 'clamp') return clampFn;
      if (prop === 'data') return () => 'c1';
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

const PROBE_SHAPE_METHODS = new Set([
  'path', 'poly', 'circle', 'arc', 'wedge', 'brace', 'crayon', 'sticker', 'rect', 'ring',
  'pip', 'cell', 'dot', 'line', 'arrow', 'wave',
]);
const PROBE_CHART_METHODS = new Set([
  'plotBox', 'axes', 'axis', 'bars', 'bar', 'scatter', 'hist', 'histogram',
]);

function extractMathTextFromArgs(args) {
  const out = [];
  for (const arg of args) {
    if (typeof arg === 'string' && arg.trim()) out.push(arg);
    else if (isPlainObject(arg)) {
      const tex = arg.tex ?? arg.latex;
      if (typeof tex === 'string' && tex.trim()) out.push(tex);
    }
  }
  return out;
}

const PROBE_GEOM_KEYS = [
  'x', 'y', 'w', 'h', 'r', 'rx', 'ry', 'cx', 'cy',
  'x0', 'y0', 'x1', 'y1', 'a0', 'a1', 'start', 'end',
  'scale', 'size', 'p', 'val', 'value', 'values', 'count', 'n',
  'pts', 'points', 'fill', 'frac', 'ratio', 'progress',
];

function serializeGeomArg(arg, depth = 0) {
  if (depth > 3 || arg == null) return '';
  if (typeof arg === 'number') {
    return Number.isFinite(arg) ? String(Math.round(arg * 10) / 10) : '';
  }
  if (typeof arg === 'boolean') return arg ? '1' : '0';
  if (typeof arg === 'string') return arg.length <= 24 ? arg : arg.slice(0, 24);
  if (Array.isArray(arg)) {
    const items = [];
    const cap = Math.min(arg.length, 24);
    for (let i = 0; i < cap; i++) {
      const s = serializeGeomArg(arg[i], depth + 1);
      if (s) items.push(s);
    }
    return `[${arg.length}:${items.join(',')}]`;
  }
  if (isPlainObject(arg)) {
    const parts = [];
    for (const k of PROBE_GEOM_KEYS) {
      if (arg[k] !== undefined) {
        const s = serializeGeomArg(arg[k], depth + 1);
        if (s) parts.push(`${k}=${s}`);
      }
    }
    return parts.length ? `{${parts.join(',')}}` : '';
  }
  return '';
}

function probePartDraw(def, numbers, inkObj, trackingState, ctxOverrides = null) {
  const info = {
    hasDraw: false,
    mathTexts: [],
    textCalls: [],
    partCalls: new Set(),
    partCallCount: 0,
    spotKeys: new Set(),
    shapeOps: new Set(),
    shapeOpCount: 0,
    chartOps: new Set(),
    geomSigCalls: [],
    geomSignature: '',
    threw: false,
  };
  if (!isPlainObject(def) || typeof def.draw !== 'function') return info;
  info.hasDraw = true;

  const recordSpotKey = (rawKey) => {
    const items = Array.isArray(rawKey) ? rawKey : [rawKey];
    for (const item of items) {
      if (item == null) continue;
      for (const tok of String(item).split(/[\s,|]+/)) {
        const t = tok.trim();
        if (t) info.spotKeys.add(t);
      }
    }
  };

  const clampFn = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mixFn = (a, b, t) => a + (b - a) * t;
  const noopBox = { x: 100, y: 100, w: 400, h: 300, anchors: {} };
  const pal = makeStubStage(numbers).pal;
  const isHiddenCall = (args) => {
    for (let ai = args.length - 1; ai >= 0; ai--) {
      const cand = args[ai];
      if (isPlainObject(cand)) {
        if (typeof cand.a === 'number' && cand.a <= 0.002) return true;
        break;
      }
    }
    return false;
  };

  const probeS = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'W') return 1920;
      if (prop === 'H') return 1080;
      if (prop === 'pal') return pal;
      if (prop === 'dark') return false;
      if (prop === 'numbers') return numbers || {};
      if (prop === 'tw') return (val, a = 0, b = 1) => (b > a ? clampFn((Number(val) - a) / (b - a), 0, 1) : 1);
      if (prop === 'mix') return mixFn;
      if (prop === 'clamp') return clampFn;
      if (prop === 'data') return () => 'c1';
      if (prop === 'g' || prop === 'dim' || prop === 'clip' || prop === 'hero' || prop === 'withNums') {
        return (...args) => {
          const fn = [...args].reverse().find((a) => typeof a === 'function');
          if (fn) return fn(probeS);
          return noopBox;
        };
      }
      if (prop === 'part') {
        return (name, _x, _y, size, params) => {
          const key = String(name || '').trim();
          info.partCallCount += 1;
          const partArgSig = serializeGeomArg([_x, _y, size, params]);
          info.geomSigCalls.push(`part:${key}:${partArgSig}`);
          const fn = inkObj.part(key);
          return fn(probeS, params || {}, size || 100);
        };
      }
      if (prop === 'math' || prop === 'eq') {
        return (...args) => {
          const texList = extractMathTextFromArgs(args);
          if (prop === 'math' && typeof args[2] === 'string' && args[2].trim()) {
            info.mathTexts.push(args[2]);
          } else {
            info.mathTexts.push(...texList);
          }
          return noopBox;
        };
      }
      if (prop === 'text' || prop === 'label' || prop === 'note' || prop === 'tag') {
        return (...args) => {
          const optsObj = isPlainObject(args[3]) ? args[3] : null;
          if (optsObj && typeof optsObj.a === 'number' && optsObj.a <= 0.002) {
            return noopBox;
          }
          const rawStr = typeof args[2] === 'string'
            ? args[2]
            : args.find((a) => typeof a === 'string');
          if (prop === 'tag' && optsObj?.math === true) {
            if (typeof rawStr === 'string' && rawStr.trim()) info.mathTexts.push(rawStr);
            return noopBox;
          }
          if (typeof rawStr === 'string' && rawStr.trim()) {
            const str = isPlainObject(numbers) ? interpolateStageString(rawStr, numbers) : rawStr;
            info.textCalls.push({
              method: prop,
              text: String(str).replace(/\s+/g, ' ').trim(),
              rawText: String(rawStr),
              islandsFalse: optsObj?.islands === false,
            });
          }
          return noopBox;
        };
      }
      if (PROBE_SHAPE_METHODS.has(prop)) {
        return (...args) => {
          if (isHiddenCall(args)) return noopBox;
          info.shapeOps.add(prop);
          info.shapeOpCount += 1;
          const sigArgs = args.map((a) => serializeGeomArg(a)).filter(Boolean).join(',');
          info.geomSigCalls.push(`${prop}(${sigArgs})`);
          return noopBox;
        };
      }
      if (PROBE_CHART_METHODS.has(prop)) {
        return (...args) => {
          if (isHiddenCall(args)) return noopBox;
          info.chartOps.add(prop);
          if (prop !== 'plotBox' && prop !== 'axes' && prop !== 'axis') {
            const sigArgs = args.map((a) => serializeGeomArg(a)).filter(Boolean).join(',');
            info.geomSigCalls.push(`${prop}(${sigArgs})`);
          }
          return noopBox;
        };
      }
      return () => noopBox;
    },
  });

  const probePState = {
    t: 1,
    age: 1,
    prog: 1,
    enteredAt: 0,
    nextRetireAt: null,
    effA: 1,
    a: 1,
    visible: true,
    enterP: 1,
    retireP: 0,
    dx: 0,
    dy: 0,
    docked: false,
  };
  const probeCtx = {
    t: 1,
    numbers: numbers || {},
    pal,
    dark: false,
    beat: { id: 's01.a' },
    beatT: 1,
    beatDur: 4,
    beatP: 0.5,
    speechP: 0.5,
    clause: { index: 0, text: '' },
    clauseIdx: 0,
    clauseT: 1,
    clauseDur: 2,
    clauseP: 0.5,
    knobs: {},
    live: 1,
    isFocused: true,
    dim: 1,
    focusKeys: [],
    hasSubFocus: false,
    spot: (k, opts) => {
      recordSpotKey(k);
      return { ...(isPlainObject(opts) ? opts : {}), live: 1 };
    },
    sub: () => 0.5,
    subSpeech: () => 0.5,
    motion: {
      subSpan: () => 0.5,
      tweenValue: (a = 0, b = 1, p = 0.5) => mixFn(a, b, p),
      followCurve: () => ({ x: 0, y: 0, angle: 0 }),
      morphPts: (a) => a || [],
      stepPath: () => ({ pts: [] }),
      drawStepPath: () => {},
      drawRollAlong: () => {},
    },
  };
  if (isPlainObject(ctxOverrides)) {
    Object.assign(probeCtx, ctxOverrides);
    if (ctxOverrides.clauseIdx != null && ctxOverrides.clause == null) {
      probeCtx.clause = { index: ctxOverrides.clauseIdx, text: '' };
    }
    for (const k of ['beatT', 'beatDur', 'beatP', 'speechP', 'clauseIdx', 'clauseT', 'clauseDur', 'clauseP', 'live']) {
      if (ctxOverrides[k] !== undefined) probePState[k] = ctxOverrides[k];
    }
  }
  const mapProbeSub = (p, a = 0, b = 1) => {
    const lo = Number(a);
    const hi = Number(b);
    const cur = Number.isFinite(Number(p)) ? Number(p) : 0;
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
      return cur >= (Number.isFinite(hi) ? hi : 1) ? 1 : 0;
    }
    return clampFn((cur - lo) / (hi - lo), 0, 1);
  };
  probeCtx.sub = (a = 0, b = 1) => mapProbeSub(probeCtx.beatP, a, b);
  probeCtx.subSpeech = (a = 0, b = 1) => mapProbeSub(probeCtx.speechP, a, b);
  probeCtx.motion.subSpan = (p, idxOrB = 0, count) => {
    if (count !== undefined && Number.isFinite(Number(count)) && Number(count) >= 1) {
      const n = Math.max(1, Math.floor(Number(count)));
      const idx = Math.floor(Number(idxOrB) || 0);
      const q = clampFn(Number(p) || 0, 0, 1);
      if (idx < 0) return q > 0 ? 1 : 0;
      if (idx >= n) return 0;
      return clampFn(q * n - idx, 0, 1);
    }
    return mapProbeSub(probeCtx.speechP, p, idxOrB);
  };

  trackingState.active = info;
  try {
    def.draw(probeS, probePState, probeCtx);
  } catch {
    info.threw = true;
  } finally {
    trackingState.active = null;
  }
  info.geomSignature = `${info.shapeOpCount}|${info.partCallCount}|${info.geomSigCalls.join(';')}`;
  return info;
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

function normalizeAssetChunk(raw, ctx, probeFn = null) {
  let resolved = raw;
  if (typeof resolved === 'function') resolved = resolved(ctx);
  else if (resolved && typeof resolved.build === 'function') resolved = resolved.build(ctx);
  else if (resolved && typeof resolved.createAssets === 'function') resolved = resolved.createAssets(ctx);
  if (!isPlainObject(resolved)) return { parts: {}, anchors: {}, order: [], targets: new Set(), partProbes: {} };

  const parts = isPlainObject(resolved.parts) ? resolved.parts : {};
  const rawAnchors = isPlainObject(resolved.anchors) ? resolved.anchors : {};
  const anchors = { ...rawAnchors };
  const partProbes = {};
  for (const [id, def] of Object.entries(parts)) {
    if (isPlainObject(def)) {
      const box = toLintRectBox(def.box)
        || (def.x != null && def.y != null && def.w != null && def.h != null
          ? toLintRectBox({ x: def.x, y: def.y, w: def.w, h: def.h })
          : null);
      if (box && anchors[id] == null) anchors[id] = box;
      if (!box && def.anchor && anchors[def.anchor] != null && anchors[id] == null) anchors[id] = anchors[def.anchor];
      if (typeof probeFn === 'function') {
        partProbes[id] = probeFn(def);
      }
    }
  }
  const order = Array.isArray(resolved.order) && resolved.order.length
    ? resolved.order.map(String)
    : Object.keys(parts);
  const targets = new Set([...Object.keys(parts), ...Object.keys(anchors)]);
  return { parts, anchors, order, targets, partProbes };
}

function emptyAssetsInspection(assetsPath, error, rawSrc = null) {
  return {
    ok: false,
    assetsPath,
    rawSrc,
    error,
    global: { parts: {}, anchors: {}, order: [], targets: new Set(), partProbes: {} },
    byScene: {},
    explicitScenes: new Set(),
    allParts: {},
    allAnchors: {},
    allTargets: new Set(),
    registeredCustomParts: [],
    mathFields: [],
    probePart: null,
  };
}

/**
 * Safely inspect `assets.js` in a restricted Node VM and extract declared parts, anchors,
 * panel metadata, and math fields (supporting global, function-builder, and per-scene maps,
 * plus `Ink.part` registry and `engine/parts.js` starter-kit prop lookup).
 */
export function inspectEpisodeAssets(epDir, numbers = {}, episode = null) {
  const relAsset = typeof episode?.assets === 'string' ? episode.assets : 'assets.js';
  const assetsPath = path.isAbsolute(relAsset) ? relAsset : path.join(epDir, relAsset);
  if (!fs.existsSync(assetsPath)) {
    return emptyAssetsInspection(assetsPath, `assets.js not found at ${assetsPath}`);
  }

  const rawSrc = fs.readFileSync(assetsPath, 'utf8');
  const transformed = transformEsmForSandbox(rawSrc);
  const moduleObj = { exports: {} };
  const clampFn = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mixFn = (a, b, t) => a + (b - a) * t;
  const rawParts = Object.create(null);
  const trackingState = { active: null };
  const wrapTrackedPart = (name, fn) => {
    if (typeof fn !== 'function') return fn;
    return function trackedPart(...args) {
      const info = trackingState.active;
      const beforeShapes = info ? info.shapeOpCount : 0;
      const result = fn.apply(this, args);
      if (info && info.shapeOpCount > beforeShapes) {
        info.partCalls.add(String(name));
      }
      return result;
    };
  };
  const inkObj = {
    _parts: rawParts,
    partsMeta: {},
    videoAssets: null,
    clamp: clampFn,
    mix: mixFn,
    palette: () => makeStubStage(numbers).pal,
    look: () => ({ id: 'plate', fonts: {} }),
    part(name, draw, meta) {
      if (draw === undefined) {
        const fn = rawParts[name];
        if (!fn) throw new Error(`Unknown part: ${name}`);
        return wrapTrackedPart(name, fn);
      }
      rawParts[name] = draw;
      if (meta !== undefined) inkObj.partsMeta[name] = meta;
      return draw;
    },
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
  const vmCtx = vm.createContext(sandbox);

  try {
    const partsEngine = loadPartsEngineSource();
    vm.runInContext(partsEngine.src, vmCtx, { filename: partsEngine.partsPath, timeout: 500 });
  } catch (err) {
    return emptyAssetsInspection(assetsPath, `error loading starter-kit parts: ${err.message}`, rawSrc);
  }
  const builtinPartNames = new Set(Object.keys(rawParts));

  // Capture named function declarations (e.g. createAssets) if ESM stripped export keyword
  const fnMatch = /\bfunction\s+(createAssets|buildAssets|build)\b/.exec(transformed);
  const tailExpose = fnMatch
    ? `\nif (module.exports && typeof module.exports === 'object' && Object.keys(module.exports).length === 0 && typeof ${fnMatch[1]} === 'function') { module.exports.${fnMatch[1]} = ${fnMatch[1]}; }`
    : '';

  try {
    vm.runInContext(`${transformed}\n${tailExpose}`, vmCtx, { filename: assetsPath, timeout: 500 });
  } catch (err) {
    return emptyAssetsInspection(assetsPath, `error evaluating ${path.basename(assetsPath)}: ${err.message}`, rawSrc);
  }

  const ctx = {
    S: makeStubStage(numbers),
    t: 0,
    pal: makeStubStage(numbers).pal,
    dark: false,
    numbers: numbers || {},
    knobs: {},
  };

  const probeCache = new WeakMap();
  const probePart = (def, ctxOverrides = null) => {
    if (!isPlainObject(def)) return null;
    if (!ctxOverrides) {
      if (probeCache.has(def)) return probeCache.get(def);
      const res = probePartDraw(def, numbers, inkObj, trackingState);
      probeCache.set(def, res);
      return res;
    }
    return probePartDraw(def, numbers, inkObj, trackingState, ctxOverrides);
  };
  const probeFn = (def) => probePart(def);

  let globalAssets;
  const byScene = {};
  const explicitScenes = new Set();
  const sceneIds = Array.isArray(episode?.scenes)
    ? episode.scenes.map((sc) => sc?.id).filter(Boolean)
    : [];

  try {
    let exported = null;
    if (windowObj.__INK_VIDEO_ASSETS != null) exported = windowObj.__INK_VIDEO_ASSETS;
    else if (sandbox.__INK_VIDEO_ASSETS != null) exported = sandbox.__INK_VIDEO_ASSETS;
    else if (inkObj.videoAssets != null) exported = inkObj.videoAssets;
    else if (typeof moduleObj.exports === 'function') exported = moduleObj.exports;
    else if (isPlainObject(moduleObj.exports) && Object.keys(moduleObj.exports).length > 0) exported = moduleObj.exports;
    else if (isPlainObject(moduleObj.exports?.default) || typeof moduleObj.exports?.default === 'function') exported = moduleObj.exports.default;

    if (!exported) {
      return emptyAssetsInspection(assetsPath, `${path.basename(assetsPath)} did not export parts/anchors or a builder function`, rawSrc);
    }

    const isGlobalAssetModule = typeof exported === 'function'
      || typeof exported.build === 'function'
      || typeof exported.createAssets === 'function'
      || isPlainObject(exported.parts)
      || isPlainObject(exported.anchors);

    globalAssets = isGlobalAssetModule
      ? normalizeAssetChunk(exported, ctx, probeFn)
      : { parts: {}, anchors: {}, order: [], targets: new Set(), partProbes: {} };

    if (isPlainObject(exported)) {
      for (const [k, v] of Object.entries(exported)) {
        if (['parts', 'anchors', 'order', 'build', 'createAssets', 'default'].includes(k)) continue;
        if (isPlainObject(v) || typeof v === 'function') {
          byScene[k] = normalizeAssetChunk(v, { ...ctx, sceneId: k }, probeFn);
          explicitScenes.add(k);
        }
      }
    }
    for (const sid of sceneIds) {
      if (!byScene[sid]) {
        byScene[sid] = normalizeAssetChunk(exported, { ...ctx, sceneId: sid }, probeFn);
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
    const seenMathEntries = new Set();
    const pushMathField = (fieldPath, tex) => {
      if (typeof tex !== 'string' || !tex.trim()) return;
      const dedupKey = `${fieldPath}::${tex}`;
      if (seenMathEntries.has(dedupKey)) return;
      seenMathEntries.add(dedupKey);
      mathFields.push({ path: fieldPath, tex });
    };
    const collectChunkMathFields = (chunk) => {
      for (const [id, def] of Object.entries(chunk?.parts || {})) {
        if (!isPlainObject(def)) continue;
        if (def.math != null) {
          const tex = typeof def.math === 'string' ? def.math : (def.math.tex ?? def.math.latex ?? '');
          pushMathField(`assets.parts.${id}.math`, tex);
        }
        for (const k of ['formulaTex', 'pluggedTex']) {
          pushMathField(`assets.parts.${id}.${k}`, def[k]);
        }
        const probe = chunk?.partProbes?.[id];
        if (probe && Array.isArray(probe.mathTexts)) {
          for (const tex of probe.mathTexts) {
            pushMathField(`assets.parts.${id}.math`, tex);
          }
        }
      }
    };
    collectChunkMathFields(globalAssets);
    for (const chunk of Object.values(byScene)) {
      collectChunkMathFields(chunk);
    }

    const registeredCustomParts = Object.keys(rawParts).filter((k) => !builtinPartNames.has(k));

    return {
      ok: true,
      assetsPath,
      rawSrc,
      error: null,
      global: globalAssets,
      byScene,
      explicitScenes,
      allParts,
      allAnchors,
      allTargets,
      registeredCustomParts,
      mathFields,
      probePart,
    };
  } catch (err) {
    return emptyAssetsInspection(assetsPath, `error building ${path.basename(assetsPath)}: ${err.message}`, rawSrc);
  }
}

function getBeatSpeechAndPauseCounts(beat, pointPauseSec = DEFAULT_POINT_PAUSE_SEC) {
  const raw = Array.isArray(beat?.narration)
    ? beat.narration.join(' ')
    : String(beat?.narration ?? beat?.say ?? '');
  const segs = parsePauseSegments(raw, { pointPauseSec });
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

function isLintQuestionStopBeat(beat) {
  if (!beat) return false;
  const rawStop = typeof beat.stop === 'string' ? beat.stop.trim().toLowerCase() : '';
  const hasStopFlag = Boolean(rawStop || isPlainObject(beat.stop) || beat.stop === true);
  return Boolean(beat.think || beat.predict || beat.compute || hasStopFlag);
}

function isLintComputeStopBeat(beat) {
  if (!beat) return false;
  const rawStop = typeof beat.stop === 'string' ? beat.stop.trim().toLowerCase() : '';
  return Boolean(beat.compute || rawStop === 'compute');
}

function resolveLintEffectiveHoldSec(beat, rawHoldSec, segs) {
  const trailingPauseSec = trailingPauseSecFromSegments(segs);
  if (isLintQuestionStopBeat(beat)) {
    return { holdSec: rawHoldSec, rawHoldSec, trailingPauseSec };
  }
  return {
    holdSec: roundLintSec(Math.max(0, rawHoldSec - trailingPauseSec)),
    rawHoldSec,
    trailingPauseSec,
  };
}

export function estimateBeatMaxSec(beat, beatCue, opts = {}) {
  const cueDur = toFiniteNumber(beatCue?.durSec);
  if (cueDur != null && cueDur > 0) {
    return cueDur + 0.5;
  }
  const beatDur = toFiniteNumber(beat?.durSec) ?? toFiniteNumber(beat?.dur);
  if (beatDur != null && beatDur > 0) {
    return beatDur + 0.5;
  }
  const pointPauseSec = resolveLintPointPauseSec(opts?.episode || null, opts);
  const text = collectBeatNarrationText(beat);
  const segs = parsePauseSegments(text, { pointPauseSec });
  const words = countSpokenWords(text);
  const pauseSum = segs.reduce((s, x) => s + (x.kind === 'pause' ? x.sec : 0), 0);
  const lead = toFiniteNumber(beat?.holds?.leadSec) ?? toFiniteNumber(beat?.audioLead) ?? CALM_PACING_BOUNDS.leadSec;
  const explicitPost = toFiniteNumber(beat?.holds?.postSec) ?? toFiniteNumber(beat?.audioHold) ?? toFiniteNumber(beat?.holdSec);
  const isStop = isLintQuestionStopBeat(beat);
  const isCompute = isLintComputeStopBeat(beat);
  const rawPost = explicitPost != null
    ? (isStop ? Math.max(Q_HOLD_MIN_SEC, explicitPost) : Math.max(0, explicitPost))
    : (isCompute
      ? CALM_PACING_BOUNDS.computeHoldSec
      : (isStop
        ? CALM_PACING_BOUNDS.predictHoldSec
        : CALM_PACING_BOUNDS.resultHoldSec));
  const { holdSec: post } = resolveLintEffectiveHoldSec(beat, rawPost, segs);
  // Generous ceiling for draft beats (down to ~85 WPM spoken + pauses + holds), while rejecting absurd offsets like 999s
  return Math.max(12, Math.ceil(Number(((words / 1.4) + pauseSum + Math.max(0, lead) + post + 4).toFixed(6))));
}

function validateCueAt(atSpec, beat, fieldPath, fails, beatCue = null, pointPauseSec = DEFAULT_POINT_PAUSE_SEC, episode = null) {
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
    const maxSec = estimateBeatMaxSec(beat, beatCue, { pointPauseSec, episode });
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
  const { clauseCount, pauseCount } = getBeatSpeechAndPauseCounts(beat, pointPauseSec);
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
        msg: `${raw} references pause ${idx}, but beat has only ${pauseCount} [pause X] / [pause point] / [pause breath] tag(s)`,
        fix: `add [pause X], [pause point], or [pause breath] tag(s) in narration or adjust ${fieldPath}`,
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

const RUNTIME_DOUBLE_BRACE_RE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;

function isEscapedAt(str, idx) {
  let bs = 0;
  for (let i = idx - 1; i >= 0 && str[i] === '\\'; i--) bs++;
  return (bs % 2) === 1;
}

function findTexDoubleBraceOwner(tex, matchStart) {
  if (typeof tex !== 'string' || matchStart <= 0) return null;
  let pos = matchStart;
  while (pos > 0 && /\s/.test(tex[pos - 1])) pos--;
  if (pos > 0 && (tex[pos - 1] === '^' || tex[pos - 1] === '_') && !isEscapedAt(tex, pos - 1)) {
    return { kind: 'op', token: tex[pos - 1], start: pos - 1, prefix: tex.slice(pos - 1, matchStart) };
  }
  let p = matchStart;
  while (p > 0) {
    while (p > 0 && /\s/.test(tex[p - 1])) p--;
    if (p <= 0) break;
    const ch = tex[p - 1];
    if ((ch === '}' || ch === ']') && !isEscapedAt(tex, p - 1)) {
      const openCh = ch === '}' ? '{' : '[';
      let depth = 1;
      let j = p - 2;
      while (j >= 0 && depth > 0) {
        if (tex[j] === ch && !isEscapedAt(tex, j)) depth++;
        else if (tex[j] === openCh && !isEscapedAt(tex, j)) depth--;
        j--;
      }
      if (depth !== 0) return null;
      p = j + 1;
    } else {
      break;
    }
  }
  const cmdMatch = /(\\[A-Za-z]+)$/.exec(tex.slice(0, p));
  if (cmdMatch) {
    const cmdStart = p - cmdMatch[1].length;
    if (!isEscapedAt(tex, cmdStart)) {
      return { kind: 'cmd', token: cmdMatch[1], start: cmdStart, prefix: tex.slice(cmdStart, matchStart) };
    }
  }
  return null;
}

function collectTexDoubleBraceWarnings(node, at, out, numbers = null, depth = 0) {
  if (depth > 14 || node == null || typeof node !== 'object' || !isPlainObject(numbers)) return;
  const entries = Array.isArray(node) ? node.map((v, i) => [i, v]) : Object.entries(node);
  for (const [k, v] of entries) {
    const p = Array.isArray(node) ? `${at}[${k}]` : (at ? `${at}.${k}` : String(k));
    if (typeof v === 'string' && !Array.isArray(node) && VIDEO_TEX_FIELDS.has(k)) {
      for (const m of v.matchAll(RUNTIME_DOUBLE_BRACE_RE)) {
        const kp = m[1];
        const owner = findTexDoubleBraceOwner(v, m.index);
        if (!owner) continue;
        const res = resolveNumberPath(numbers, kp);
        if (!res.found || res.value === undefined) continue;
        const observed = v.slice(owner.start, m.index + m[0].length);
        const canUseSingleBrace = /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(kp);
        const safeKey = `n${kp.replace(/^[^A-Za-z0-9_]+/, '')}`;
        const suggested = canUseSingleBrace
          ? `${owner.prefix}{ {${kp}} }`
          : `${owner.prefix}{ {${safeKey}} }`;
        const fix = canUseSingleBrace
          ? `observed ${JSON.stringify(observed)} (limit: space outer TeX braces around placeholders): rewrite as ${suggested}`
          : `observed ${JSON.stringify(observed)} (limit: single-brace placeholders must start with a letter/underscore and be spaced from outer TeX braces): rename key "${kp}" in numbers.json to "${safeKey}" and rewrite as ${suggested}`;
        out.push({
          rule: 'tex-double-brace-collision',
          field: p,
          msg: `TeX placeholder collision ${JSON.stringify(observed)} in ${p} (double-brace interpolation strips outer TeX braces)`,
          fix,
        });
      }
    } else if (v && typeof v === 'object') {
      collectTexDoubleBraceWarnings(v, p, out, numbers, depth + 1);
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
      const before = node.slice(0, m.index);
      if (!isDouble) {
        if (/(?:\\[A-Za-z]+|[_^]|})$/.test(before)) continue;
        // In TeX fields, only enforce single-brace placeholders if dotted ({a.b}) or matching numbers key exists at top
        if (isTexField && !keyPath.includes('.')) continue;
      } else if (isTexField && !keyPath.includes('.')) {
        // Keep literal LaTeX text groups like \text{{cat}} or \text {{cat}} intact; KaTeX renders them as text.
        if (/\\(?:text|textrm|textbf|textit|textnormal|mbox)\s*\{?$/.test(before)) continue;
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
  const anchorBox = anchors?.[id] != null ? toLintRectBox(anchors[id]) : null;
  if (anchorBox) return anchorBox;
  const def = isPlainObject(parts?.[id]) ? parts[id] : null;
  if (!def) return null;
  const defBox = toLintRectBox(def.box);
  if (defBox) return defBox;
  if (def.x != null && def.y != null && def.w != null && def.h != null) {
    const xywh = toLintRectBox({ x: def.x, y: def.y, w: def.w, h: def.h });
    if (xywh) return xywh;
  }
  if (def.anchor && anchors?.[def.anchor] != null) {
    const linked = toLintRectBox(anchors[def.anchor]);
    if (linked) return linked;
  }
  return toLintRectBox(def.plotBox);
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

const SHOT_MERGE_FIELDS = [
  'target', 'part', 'to', 'show', 'focus', 'spotlight', 'frame', 'twins',
  'zoom', 'scale', 'camera', 'cam', 'dur', 'preset', 'pad', 'fit',
  'pause', 'release', 'retireOthers', 'returnAt', 'returnDur',
  'holdAcrossBeats', 'holdAcrossScenes', 'c', 'spotDim', 'dim', 'glowClass', 'brackets',
  'retireDur', 'breathSec', 'enterDur', 'center',
];

function normalizeLintShotSpec(sc) {
  if (!isPlainObject(sc) || sc.shot == null) return null;
  const raw = sc.shot;
  const obj = isPlainObject(raw) ? raw : null;
  const verbRaw = obj
    ? (obj.verb !== undefined ? obj.verb : (obj.kind !== undefined ? obj.kind : obj.type))
    : raw;
  if (typeof verbRaw !== 'string') {
    return { invalid: true, raw: verbRaw, obj, isObj: Boolean(obj) };
  }
  const verb = verbRaw.trim().toLowerCase();
  const { SHOT_VERBS: allowedVerbs } = loadVideoEngineHelpers();
  if (!allowedVerbs.includes(verb)) {
    return { invalid: true, raw: verbRaw, verb, obj, isObj: Boolean(obj) };
  }
  const merged = { invalid: false, verb, isObj: Boolean(obj), obj };
  for (const key of SHOT_MERGE_FIELDS) {
    if (obj && obj[key] !== undefined) {
      merged[key] = obj[key];
    } else if (sc[key] !== undefined) {
      merged[key] = sc[key];
    }
  }
  return merged;
}

function buildLintShotCameraSpec(shot, fallbackTarget) {
  if (!shot || shot.camera === false || shot.cam === false) return null;
  const camField = shot.camera !== undefined ? shot.camera : shot.cam;
  if (camField === 'wide' || camField === '*' || (isPlainObject(camField) && camField.wide)) {
    return 'wide';
  }
  if (shot.frame === 'wide' || shot.frame === '*') {
    return 'wide';
  }
  const base = isPlainObject(camField)
    ? { ...camField }
    : Array.isArray(camField)
      ? (toLintRectBox(camField) ? { box: toLintRectBox(camField) } : {})
      : (isPlainObject(shot.zoom) ? { ...shot.zoom } : {});
  if (typeof camField === 'string' && !base.target && !base.to) base.target = camField;
  const zoomNum = toFiniteNumber(shot.zoom);
  if (typeof shot.zoom === 'string' && zoomNum == null && !base.target && !base.to) base.target = shot.zoom;
  if (zoomNum != null && base.zoom == null) base.zoom = zoomNum;
  const scaleNum = toFiniteNumber(shot.scale);
  if (scaleNum != null && base.scale == null && base.zoom == null) base.scale = scaleNum;
  if (shot.frame != null && shot.frame !== false) {
    if (typeof shot.frame === 'string') {
      const fStr = shot.frame.trim();
      if (fStr === 'wide' || fStr === '*') return 'wide';
      if (fStr) base.target = fStr;
    } else if (Array.isArray(shot.frame)) {
      const rb = toLintRectBox(shot.frame);
      if (rb) base.box = rb;
    } else if (isPlainObject(shot.frame)) {
      if (shot.frame.wide) return 'wide';
      const isRectOrCircle = (
        (shot.frame.x != null && shot.frame.y != null && shot.frame.w != null && shot.frame.h != null)
        || (shot.frame.cx != null && shot.frame.cy != null)
      );
      if (isRectOrCircle) {
        const rb = toLintRectBox(shot.frame);
        if (rb) base.box = rb;
        for (const k of Object.keys(shot.frame)) {
          if (!['x', 'y', 'w', 'h', 'cx', 'cy', 'r'].includes(k)) {
            base[k] = shot.frame[k];
          }
        }
      } else {
        Object.assign(base, shot.frame);
      }
    }
  }
  if (!base.target && base.to) base.target = base.to;
  if (!base.target && base.box == null) base.target = fallbackTarget || null;
  const durNum = toFiniteNumber(shot.dur);
  if (durNum != null && base.dur == null) base.dur = durNum;
  if (shot.preset != null && base.preset == null) base.preset = shot.preset;
  const padNum = toFiniteNumber(shot.pad);
  if (padNum != null && base.pad == null) base.pad = padNum;
  const fitNum = toFiniteNumber(shot.fit);
  if (fitNum != null && base.fit == null) base.fit = fitNum;
  if (shot.brackets != null && base.brackets == null) base.brackets = shot.brackets;
  if (shot.returnAt != null && base.returnAt == null) base.returnAt = shot.returnAt;
  if (shot.returnDur != null && base.returnDur == null) base.returnDur = shot.returnDur;
  return base;
}

function extractTargetStrings(rawSpec) {
  if (rawSpec == null || rawSpec === false || rawSpec === '*') return [];
  const items = Array.isArray(rawSpec) ? rawSpec : [rawSpec];
  return items
    .map((x) => (isPlainObject(x) ? String(x.target ?? x.id ?? '').trim() : (x === false || x == null ? '' : String(x).trim())))
    .filter((s) => s && s !== '*');
}

function getShotTwins(ev, shot, spotlight) {
  const mergedTwins = shot ? shot.twins : ev?.twins;
  return mergedTwins ?? spotlight?.twins;
}

function extractFocusEvent(ev) {
  if (!isPlainObject(ev)) return { hasOp: false, isRelease: false, targets: [], twins: [] };
  const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
  if (shot && !shot.invalid) {
    const spObj = isPlainObject(shot.spotlight) ? shot.spotlight : null;
    const shotFocusRaw = shot.focus !== undefined
      ? shot.focus
      : (spObj
        ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
        : (shot.spotlight !== undefined && shot.spotlight !== false ? shot.spotlight : undefined));
    const rawTwins = getShotTwins(ev, shot, spObj);
    const declaredTwins = dedupStringList(extractTargetStrings(rawTwins));
    const isRelease = shot.release === true
      || (spObj && spObj.release === true)
      || shot.spotlight === false
      || shotFocusRaw === '*'
      || (Array.isArray(shotFocusRaw) && shotFocusRaw.length === 0 && declaredTwins.length === 0);
    if (isRelease) return { hasOp: true, isRelease: true, targets: [], twins: [] };
    const usesTargetFallback = shot.verb === 'lean' || shot.verb === 'walk';
    const baseFocus = shotFocusRaw !== undefined ? shotFocusRaw : (usesTargetFallback ? shot.target : undefined);
    const hasBaseFocus = baseFocus != null && baseFocus !== false && baseFocus !== '*' && (!Array.isArray(baseFocus) || baseFocus.length > 0);
    if (hasBaseFocus || declaredTwins.length > 0) {
      const targets = dedupStringList(
        (hasBaseFocus ? extractTargetStrings(baseFocus) : []).concat(declaredTwins),
      );
      return { hasOp: true, isRelease: false, targets, twins: declaredTwins };
    }
    return { hasOp: false, isRelease: false, targets: [], twins: declaredTwins };
  }

  const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
  const rawFocusSpec = ev.focus !== undefined
    ? ev.focus
    : (spObj
      ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
      : ev.spotlight);
  const rawTwins = ev.twins !== undefined ? ev.twins : (spObj && spObj.twins !== undefined ? spObj.twins : undefined);
  const declaredTwins = dedupStringList(extractTargetStrings(rawTwins));
  const isRelease = ev.release === true
    || (spObj && spObj.release === true)
    || ev.spotlight === false
    || rawFocusSpec === '*'
    || (Array.isArray(rawFocusSpec) && rawFocusSpec.length === 0 && declaredTwins.length === 0);
  if (isRelease) return { hasOp: true, isRelease: true, targets: [], twins: [] };
  if ((rawFocusSpec != null && rawFocusSpec !== false) || declaredTwins.length > 0) {
    const targets = dedupStringList(
      (rawFocusSpec != null && rawFocusSpec !== false ? extractTargetStrings(rawFocusSpec) : []).concat(declaredTwins),
    );
    return { hasOp: true, isRelease: false, targets, twins: declaredTwins };
  }
  return { hasOp: false, isRelease: false, targets: [], twins: [] };
}

function isFocusedTarget(partId, focusTargets, partTags = null) {
  if (!focusTargets || focusTargets.size === 0) return false;
  if (focusTargets.has(partId)) return true;
  for (const f of focusTargets) {
    const parsed = parseFocusTarget(f);
    if (parsed.kind === 'tag') {
      if (partTags == null) return true;
      if (partTags.has(parsed.tag)) return true;
      continue;
    }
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

  const applyEvent = (ev) => {
    if (!ev || typeof ev !== 'object') return;
    if (Array.isArray(ev.landmarks)) {
      for (const lm of ev.landmarks) landmarks.add(String(lm));
    }
    const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
    const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
    if (isStructuralShot) {
      if (shot.verb === 'center') {
        const rawTarget = shot.target ?? shot.part ?? shot.to ?? shot.show ?? null;
        const targetPartIds = extractPartIds(rawTarget);
        const targetSet = new Set(targetPartIds);
        const revealSet = new Set(toList(ev.reveal));
        if (shot.retireOthers !== false && targetPartIds.length > 0) {
          for (const curId of Array.from(active)) {
            if (!targetSet.has(curId) && !revealSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
              active.delete(curId);
              docked.delete(curId);
              dimmedStreak.delete(curId);
            }
          }
        }
        for (const id of [...targetPartIds, ...revealSet]) {
          active.add(id);
          docked.delete(id);
        }
      } else if (shot.verb === 'cut') {
        const rawTo = shot.to ?? shot.target ?? shot.part ?? shot.show ?? null;
        const inIds = extractPartIds(rawTo);
        const inSet = new Set(inIds);
        const revealSet = new Set(toList(ev.reveal));
        if (shot.returnAt == null) {
          if (inIds.length > 0 && shot.retireOthers !== false) {
            for (const curId of Array.from(active)) {
              if (!inSet.has(curId) && !revealSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                active.delete(curId);
                docked.delete(curId);
                dimmedStreak.delete(curId);
              }
            }
          }
          for (const id of [...inIds, ...revealSet]) {
            active.add(id);
            docked.delete(id);
          }
        }
      }
    }
    if (!isStructuralShot && isPlainObject(ev.replace)) {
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
    if (!isStructuralShot && ev.solo) {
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
    if (!isStructuralShot) {
      for (const id of [...toList(ev.reveal), ...toList(ev.show), ...toList(ev.unknown)]) {
        active.add(id);
        docked.delete(id);
      }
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
        shot: beat.shot,
        target: beat.target,
        part: beat.part,
        to: beat.to,
        twins: beat.twins,
        retireOthers: beat.retireOthers,
        returnAt: beat.returnAt,
      });

      let beatMaxPanels = countDistinctActivePanels(
        new Set([...active].filter((id) => !docked.has(id))),
        scParts,
        scAnchors,
        landmarks,
        isSoloLayout,
      );

      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (const sub of subCues) {
        applyEvent(sub);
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
    const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
    const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
    if (isStructuralShot) {
      const rawT = shot.verb === 'cut'
        ? (shot.to ?? shot.target ?? shot.part ?? shot.show)
        : (shot.target ?? shot.part ?? shot.to ?? shot.show);
      const ids = extractPartIds(rawT);
      if (ids.length > 0 && shot.retireOthers !== false) {
        active.clear();
      }
      for (const id of [...ids, ...toList(ev.reveal)]) {
        active.add(id);
        beatStageIds.add(id);
      }
    }
    if (!isStructuralShot && isPlainObject(ev.replace)) {
      for (const outId of toList(ev.replace.out)) active.delete(outId);
      for (const inId of toList(ev.replace.in)) {
        active.add(inId);
        beatStageIds.add(inId);
      }
    }
    if (!isStructuralShot && ev.solo != null) {
      const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
      const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
      active.clear();
      for (const id of soloIds) {
        active.add(id);
        beatStageIds.add(id);
      }
    }
    for (const rId of toList(ev.retire)) active.delete(rId);
    if (!isStructuralShot) {
      for (const id of [...toList(ev.reveal), ...toList(ev.show), ...toList(ev.unknown)]) {
        active.add(id);
        beatStageIds.add(id);
      }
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
      if (isRejectedTruthy(def.rejected)) {
        reason = `rejected lookup/trap part "${id}"`;
        break;
      }
    }
  }

  if (!reason) {
    for (const b of allBeats) {
      if (isRejectedTruthy(b.rejected) || (Array.isArray(b.subCues) && b.subCues.some((sub) => isRejectedTruthy(sub?.rejected)))) {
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
  const countList = (raw) => {
    if (raw == null) return;
    const list = Array.isArray(raw) ? raw : [raw];
    for (const p of list) {
      if (isPlainObject(p) && typeof p.symbol === 'string' && p.symbol.trim() && (p.meaning || p.color)) {
        count += 1;
      }
    }
  };
  const subCues = Array.isArray(beat?.subCues) ? beat.subCues : [];
  for (const sub of subCues) {
    countList(sub?.provenance);
  }
  countList(beat?.provenance);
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

      const extractShotPartIds = (ev) => {
        const shot = ev?.shot != null ? normalizeLintShotSpec(ev) : null;
        if (!shot || shot.invalid) return [];
        if (shot.verb === 'center') return extractPartIds(shot.target ?? shot.part ?? shot.to ?? shot.show);
        if (shot.verb === 'cut') return extractPartIds(shot.to ?? shot.target ?? shot.part ?? shot.show);
        return [];
      };

      const beatPartIds = new Set([
        ...toList(beat.reveal),
        ...toList(beat.show),
        ...toList(beat.solo?.parts ?? beat.solo?.in ?? beat.solo),
        ...toList(beat.replace?.in),
        ...extractShotPartIds(beat),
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
          ...extractShotPartIds(sub),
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
  if (isPlainObject(opts.preset)) {
    return {
      presetName: String(opts.preset.name || episode?.audio?.preset || 'custom'),
      preset: { ...CALM_PRESET, ...opts.preset },
    };
  }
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
  const isStop = isLintQuestionStopBeat(beat);
  const isCompute = isLintComputeStopBeat(beat);
  const explicit = toFiniteNumber(beat?.holds?.postSec)
    ?? toFiniteNumber(beat?.audioHold)
    ?? toFiniteNumber(beat?.holdSec);
  if (explicit != null) return isStop ? Math.max(Q_HOLD_MIN_SEC, explicit) : Math.max(0, explicit);
  if (isCompute) {
    return Math.max(Q_HOLD_MIN_SEC, preset.computeHoldSec ?? preset.predictHoldSec ?? preset.holdSec ?? CALM_PACING_BOUNDS.computeHoldSec);
  }
  if (isStop) {
    return Math.max(Q_HOLD_MIN_SEC, preset.predictHoldSec ?? preset.holdSec ?? CALM_PACING_BOUNDS.predictHoldSec);
  }
  if (beat && beat.result) {
    return preset.resultHoldSec ?? preset.holdSec ?? CALM_PACING_BOUNDS.resultHoldSec;
  }
  return preset.holdSec ?? CALM_PACING_BOUNDS.holdSec;
}

function computeBeatDurationEstimate(beat, {
  sceneId = 's01',
  beatIndex = 0,
  preset = CALM_PRESET,
  targetWpm = CALM_TUTOR_WPM_BOUNDS.target,
  numbers = null,
  pointPauseSec = DEFAULT_POINT_PAUSE_SEC,
} = {}) {
  const beatId = String(beat?.id || beat?.name || `${sceneId}.${String.fromCharCode(97 + beatIndex)}`);
  const rawText = collectBeatNarrationText(beat);
  const text = isPlainObject(numbers) ? interpolateNumbersInText(rawText, numbers) : rawText;
  const segs = parsePauseSegments(text, { pointPauseSec });
  const words = countSpokenWords(text);
  const spokenSecRaw = words > 0 ? (words * 60) / targetWpm : 0;
  const pauseSecRaw = segs.reduce((sum, s) => sum + (s.kind === 'pause' ? s.sec : 0), 0);
  const hasAudio = words > 0 || pauseSecRaw > 0;
  const leadSecRaw = resolveLintLeadSec(beat, preset, hasAudio);
  const rawHoldSec = resolveLintPostHoldSec(beat, preset);
  const { holdSec: holdSecRaw } = resolveLintEffectiveHoldSec(beat, rawHoldSec, segs);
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
  const pointPauseSec = resolveLintPointPauseSec(episode, opts);
  const { entry } = computeBeatDurationEstimate(beat, {
    sceneId: String(opts.sceneId || beat?.sceneId || 's01'),
    beatIndex: Number.isInteger(opts.beatIndex) ? opts.beatIndex : 0,
    preset: resolved.preset,
    targetWpm,
    numbers: opts.numbers || null,
    pointPauseSec,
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
  const pointPauseSec = resolveLintPointPauseSec(episode, opts);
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
        pointPauseSec,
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
      text: typeof cl.text === 'string' ? cl.text : undefined,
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
  const pointPauseSec = resolveLintPointPauseSec(timingOpts.episode || null, timingOpts);
  const rawNarration = collectBeatNarrationText(beat);
  const narration = isPlainObject(timingOpts.numbers)
    ? interpolateNumbersInText(rawNarration, timingOpts.numbers)
    : rawNarration;
  const segs = parsePauseSegments(narration, { pointPauseSec });
  const hasSpeech = segs.some((s) => s.kind === 'speech');
  const hasAnySeg = segs.length > 0;
  const leadSec = resolveLintLeadSec(beat, preset, hasAnySeg);
  const rawHoldSec = resolveLintPostHoldSec(beat, preset);
  const { holdSec } = resolveLintEffectiveHoldSec(beat, rawHoldSec, segs);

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
        text: seg.text,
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

function getSpokenTimingClauses(bt) {
  const raw = Array.isArray(bt?.clauses) ? bt.clauses : [];
  return raw.filter((cl) => (
    typeof cl.text === 'string' && cl.text.trim()
      ? countSpokenWords(cl.text) > 0
      : (cl.end > cl.start + 1e-6)
  ));
}

function resolveLintCueTime(atSpec, bt, leadAdvance = RUNTIME_PACING_DEFAULTS.attentionLeadSec) {
  const clampSec = (v) => Math.max(bt.start, Math.min(bt.end, v));
  const bStart = bt.start;
  const bEnd = bt.end;
  const vStart = bt.voiceStart;
  const vEnd = bt.voiceEnd;
  const adv = leadAdvance != null ? Number(leadAdvance) : RUNTIME_PACING_DEFAULTS.attentionLeadSec;

  if (atSpec == null || atSpec === 'start' || atSpec === 'beatStart' || atSpec === 'enter') {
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

function resolveLintClauseBucket(atSpec, bt, leadAdvance = RUNTIME_PACING_DEFAULTS.attentionLeadSec) {
  const adv = leadAdvance != null ? Number(leadAdvance) : RUNTIME_PACING_DEFAULTS.attentionLeadSec;
  const clauses = Array.isArray(bt?.clauses) ? bt.clauses : [];
  const pauses = Array.isArray(bt?.pauses) ? bt.pauses : [];

  if (atSpec === undefined || atSpec === null || atSpec === '') {
    return clauses.length > 0 ? 'clause:0' : 'start';
  }

  const mapTimeToBucket = (t) => {
    if (clauses.length > 0 && t < clauses[0].start - 1e-4) {
      return 'clause:0';
    }
    for (const cl of clauses) {
      if (t >= cl.start - adv - 1e-4 && t <= cl.end + 1e-4) {
        return `clause:${cl.index}`;
      }
    }
    for (const p of pauses) {
      if (t >= p.start - 1e-4 && t <= p.end + 1e-4) {
        return `pause:${p.index}`;
      }
    }
    if (bt && t >= bt.voiceEnd - 1e-4) {
      return 'post';
    }
    return `num:${roundLintSec(t)}`;
  };

  if (typeof atSpec === 'number') {
    if (!Number.isFinite(atSpec)) return clauses.length > 0 ? 'clause:0' : 'start';
    const { t } = resolveLintCueTime(atSpec, bt, adv);
    return mapTimeToBucket(t);
  }

  const raw = String(atSpec).trim().toLowerCase();
  if (!raw || raw === 'start' || raw === 'beatstart' || raw === 'enter' || raw === 'voicestart') {
    return clauses.length > 0 ? 'clause:0' : 'start';
  }
  if (raw === 'end' || raw === 'settled' || raw === 'beatend' || raw === 'post' || raw === 'hold' || raw === 'voiceend') {
    return 'post';
  }

  const mClause = /^clause:(\d+)(?::(start|mid|end))?(?:\s*([+-]\s*[\d.]+))?$/i.exec(raw);
  if (mClause) {
    const idx = Number(mClause[1]);
    const offset = mClause[3] ? Number(mClause[3].replace(/\s+/g, '')) : 0;
    if (!Number.isFinite(offset) || Math.abs(offset) <= 1e-6) {
      return `clause:${idx}`;
    }
    const { t } = resolveLintCueTime(atSpec, bt, adv);
    const clSelf = clauses[idx];
    if (clSelf && t >= clSelf.start - adv - 1e-4 && t <= clSelf.end + 1e-4) {
      return `clause:${idx}`;
    }
    return mapTimeToBucket(t);
  }

  const mPause = /^pause:(\d+)(?::(start|mid|end))?(?:\s*([+-]\s*[\d.]+))?$/i.exec(raw);
  if (mPause) {
    const idx = Number(mPause[1]);
    const offset = mPause[3] ? Number(mPause[3].replace(/\s+/g, '')) : 0;
    if (!Number.isFinite(offset) || Math.abs(offset) <= 1e-6) {
      return `pause:${idx}`;
    }
    const { t } = resolveLintCueTime(atSpec, bt, adv);
    const pSelf = pauses[idx];
    if (pSelf && t >= pSelf.start - 1e-4 && t <= pSelf.end + 1e-4) {
      return `pause:${idx}`;
    }
    return mapTimeToBucket(t);
  }

  const num = Number(raw);
  if (Number.isFinite(num)) {
    const { t } = resolveLintCueTime(num, bt, adv);
    return mapTimeToBucket(t);
  }
  return raw;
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
  const pointPauseSec = resolveLintPointPauseSec(episode, timingOpts, cues);
  const beatTimingOpts = {
    preset: resolvedPreset.preset,
    targetWpm: resolvedTargetWpm,
    numbers: timingOpts.numbers || null,
    pointPauseSec,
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
        || beat.dockChip || beat.cutaway || beat.contrast || beat.split || beat.unknown
        || beat.shot != null || beat.twins != null;
      if (hasBeatDirectives) {
        const beatShot = beat.shot != null ? normalizeLintShotSpec({ shot: beat.shot }) : null;
        const skipBeatShowAsReveal = Boolean(beatShot && !beatShot.invalid && (beatShot.verb === 'center' || beatShot.verb === 'cut'));
        events.push({
          t: bt.start,
          isPostCue: false,
          order: 0,
          spec: {
            reveal: skipBeatShowAsReveal ? beat.reveal : (beat.reveal || beat.show),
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
            shot: beat.shot,
            target: beat.target,
            part: beat.part,
            to: beat.to,
            show: beat.show,
            focus: beat.focus,
            twins: beat.twins,
            retireOthers: beat.retireOthers,
            returnAt: beat.returnAt,
            breathSec: beat.breathSec,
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
        const shot = scSpec.shot != null ? normalizeLintShotSpec(scSpec) : null;
        const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));

        if (Array.isArray(scSpec.landmarks)) {
          for (const lm of scSpec.landmarks) landmarks.add(String(lm));
        }

        const hasStructuredTransition = Boolean(
          isStructuralShot
          || (scSpec.replace && isPlainObject(scSpec.replace))
          || scSpec.solo
          || scSpec.cutaway
          || scSpec.contrast
          || scSpec.split,
        );

        if (isStructuralShot) {
          if (shot.verb === 'center') {
            const spObj = isPlainObject(shot.spotlight) ? shot.spotlight : null;
            const shotFocusRaw = shot.focus !== undefined
              ? shot.focus
              : (spObj ? (spObj.targets ?? spObj.focus ?? spObj.target) : (shot.spotlight !== undefined && shot.spotlight !== false ? shot.spotlight : undefined));
            const declaredTwins = extractTargetStrings(getShotTwins(scSpec, shot, spObj));
            const focusTargets = (shotFocusRaw != null && shotFocusRaw !== false && shotFocusRaw !== '*')
              ? extractTargetStrings(shotFocusRaw).concat(declaredTwins)
              : declaredTwins;
            const firstFocusPart = extractPartIds(focusTargets)[0] || null;
            const rawTarget = shot.target ?? shot.part ?? shot.to ?? shot.show ?? firstFocusPart;
            const targetPartIds = extractPartIds(rawTarget);
            const structuralRevealIds = toList(scSpec.reveal);
            const targetSet = new Set(targetPartIds);
            const revSet = new Set(structuralRevealIds);
            const rDur = toFiniteNumber(shot.retireDur) ?? RUNTIME_PACING_DEFAULTS.retireDurSec;
            const bDur = toFiniteNumber(shot.breathSec) ?? RUNTIME_PACING_DEFAULTS.breathSec;
            const eDurNum = toFiniteNumber(shot.enterDur);
            const eDur = eDurNum ?? RUNTIME_PACING_DEFAULTS.enterDurSec;
            const outIds = [];
            if (shot.retireOthers !== false && targetPartIds.length > 0) {
              for (const curId of Array.from(active)) {
                if (!targetSet.has(curId) && !revSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                  outIds.push(curId);
                }
              }
              for (const id of outIds) {
                active.delete(id);
                docked.delete(id);
                closeSpan(id, t0);
              }
            }
            const enterAt = roundLintSec(t0 + (outIds.length ? rDur + bDur : 0));
            const enterIds = [];
            for (const id of targetPartIds) {
              if (!active.has(id)) {
                active.add(id);
                docked.delete(id);
                openSpan(id, enterAt, outIds.length ? eDur : (eDurNum ?? 0), ev.isPostCue);
                enterIds.push(id);
              }
            }
            for (const id of structuralRevealIds) {
              if (!active.has(id)) {
                active.add(id);
                docked.delete(id);
                openSpan(id, enterAt, toFiniteNumber(scSpec.enterDur) ?? RUNTIME_PACING_DEFAULTS.revealDurSec, ev.isPostCue);
              }
            }
            if (anyMajor(outIds) && anyMajor(enterIds)) {
              recordTransition(enterIds);
              beatMeta.manualMajorRetiredInBeat = false;
            }
          } else if (shot.verb === 'cut') {
            const rawTo = shot.to ?? shot.target ?? shot.part ?? shot.show;
            const inIds = extractPartIds(rawTo);
            const structuralRevealIds = toList(scSpec.reveal);
            const inSet = new Set(inIds);
            const revSet = new Set(structuralRevealIds);
            const cutDur = toFiniteNumber(shot.dur);
            const rDur = toFiniteNumber(shot.retireDur) ?? cutDur ?? 0.25;
            const bDur = toFiniteNumber(shot.breathSec) ?? (cutDur != null ? 0 : 0.08);
            const eDur = toFiniteNumber(shot.enterDur) ?? cutDur ?? 0.30;
            const outIds = [];
            if (inIds.length > 0 && shot.retireOthers !== false) {
              for (const curId of Array.from(active)) {
                if (!inSet.has(curId) && !revSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                  outIds.push(curId);
                }
              }
              for (const id of outIds) {
                active.delete(id);
                docked.delete(id);
                closeSpan(id, t0);
              }
            }
            const enterAt = roundLintSec(t0 + (outIds.length ? rDur + bDur : 0));
            const enterIds = [];
            for (const id of inIds) {
              if (!active.has(id)) {
                active.add(id);
                docked.delete(id);
                openSpan(id, enterAt, eDur, ev.isPostCue);
                if (!landmarks.has(id) && !docked.has(id)) enterIds.push(id);
              }
            }
            for (const id of structuralRevealIds) {
              if (!active.has(id)) {
                active.add(id);
                docked.delete(id);
                openSpan(id, enterAt, toFiniteNumber(scSpec.enterDur) ?? RUNTIME_PACING_DEFAULTS.revealDurSec, ev.isPostCue);
              }
            }
            if (anyMajor(outIds) && anyMajor(enterIds)) {
              recordTransition(enterIds);
              beatMeta.manualMajorRetiredInBeat = false;
            }
            if (shot.returnAt != null && enterIds.length > 0) {
              const retRes = resolveLintCueTime(shot.returnAt, bt, 0);
              if (retRes && retRes.t > enterAt) {
                for (const id of enterIds) {
                  active.delete(id);
                  docked.delete(id);
                  closeSpan(id, retRes.t);
                }
                const restoreAt = roundLintSec(retRes.t + rDur + bDur);
                for (const id of outIds) {
                  if (!active.has(id)) {
                    active.add(id);
                    docked.delete(id);
                    openSpan(id, restoreAt, eDur, retRes.isPostCue);
                  }
                }
                if (anyMajor(enterIds) || anyMajor(outIds)) {
                  recordTransition(outIds.length ? outIds : enterIds);
                  beatMeta.manualMajorRetiredInBeat = false;
                }
              }
            }
          }
        }

        if (!isStructuralShot && scSpec.replace && isPlainObject(scSpec.replace)) {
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

        if (!isStructuralShot && scSpec.solo) {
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

        const revealIds = isStructuralShot ? [] : [...toList(scSpec.reveal), ...toList(scSpec.show), ...toList(scSpec.unknown)];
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

        if (!isStructuralShot && scSpec.cutaway) {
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

        if (!isStructuralShot && (scSpec.contrast || scSpec.split)) {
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

function normalizeAtSlotKey(atSpec) {
  if (atSpec == null || atSpec === '') return 'start';
  if (typeof atSpec === 'number') return `num:${atSpec}`;
  const raw = String(atSpec).trim().toLowerCase();
  if (!raw) return 'start';
  const mClause = /^(clause:\d+)/i.exec(raw);
  if (mClause) return mClause[1].toLowerCase();
  const mPause = /^(pause:\d+)/i.exec(raw);
  if (mPause) return mPause[1].toLowerCase();
  return raw;
}

function extractAuthoredFocusAndTwins(ev) {
  if (!isPlainObject(ev)) {
    return { hasFocus: false, isRelease: false, targets: [], declaredTwins: new Set() };
  }
  const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
  if (shot && !shot.invalid) {
    const spObj = isPlainObject(shot.spotlight) ? shot.spotlight : null;
    const shotFocusRaw = shot.focus !== undefined
      ? shot.focus
      : (spObj
        ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
        : (shot.spotlight !== undefined && shot.spotlight !== false ? shot.spotlight : undefined));
    const declaredTwins = new Set(extractTargetStrings(getShotTwins(ev, shot, spObj)));
    const isRelease = shot.release === true
      || (spObj && spObj.release === true)
      || shot.spotlight === false
      || shotFocusRaw === '*'
      || (Array.isArray(shotFocusRaw) && shotFocusRaw.length === 0 && declaredTwins.size === 0);
    if (isRelease) return { hasFocus: true, isRelease: true, targets: [], declaredTwins };
    const usesTargetFallback = shot.verb === 'lean' || shot.verb === 'walk';
    const baseFocus = shotFocusRaw !== undefined ? shotFocusRaw : (usesTargetFallback ? shot.target : undefined);
    const hasBaseFocus = baseFocus != null
      && baseFocus !== false
      && baseFocus !== '*'
      && (!Array.isArray(baseFocus) || baseFocus.length > 0);
    if (!hasBaseFocus && declaredTwins.size === 0) {
      return { hasFocus: false, isRelease: false, targets: [], declaredTwins };
    }
    const targets = dedupStringList(hasBaseFocus ? extractTargetStrings(baseFocus) : []);
    return { hasFocus: true, isRelease: false, targets, declaredTwins };
  }

  const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
  const rawFocusSpec = ev.focus !== undefined
    ? ev.focus
    : (spObj
      ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
      : (ev.spotlight !== undefined
        ? ev.spotlight
        : (isPlainObject(ev.cutaway) && ev.cutaway.focus !== undefined
          ? ev.cutaway.focus
          : (isPlainObject(ev.contrast) && ev.contrast.focus !== undefined ? ev.contrast.focus : undefined))));
  const declaredTwins = new Set(extractTargetStrings(ev.twins !== undefined ? ev.twins : spObj?.twins));
  const isRelease = ev.release === true
    || (spObj && spObj.release === true)
    || ev.spotlight === false
    || rawFocusSpec === '*'
    || (Array.isArray(rawFocusSpec) && rawFocusSpec.length === 0 && declaredTwins.size === 0);
  if (isRelease) return { hasFocus: true, isRelease: true, targets: [], declaredTwins };
  if ((rawFocusSpec == null || rawFocusSpec === false) && declaredTwins.size === 0) {
    return { hasFocus: false, isRelease: false, targets: [], declaredTwins };
  }
  const targets = dedupStringList(rawFocusSpec != null && rawFocusSpec !== false ? extractTargetStrings(rawFocusSpec) : []);
  return { hasFocus: true, isRelease: false, targets, declaredTwins };
}

function resolveCameraTargetBox(push, scParts, scAnchors) {
  if (push.box != null) {
    const rb = toLintRectBox(push.box);
    return { box: rb && rb.w > 0 && rb.h > 0 ? rb : null, fellBackToParent: false, resolvedId: push.target || null };
  }
  const targetLabel = typeof push.target === 'string' ? push.target.trim() : '';
  if (!targetLabel) return { box: null, fellBackToParent: false, resolvedId: null };
  const direct = boxOfPart(targetLabel, scParts, scAnchors);
  if (direct) return { box: direct, fellBackToParent: false, resolvedId: targetLabel };
  const colIdx = targetLabel.indexOf(':');
  if (colIdx > 0) {
    const parentId = targetLabel.slice(0, colIdx).trim();
    const parentBox = parentId ? boxOfPart(parentId, scParts, scAnchors) : null;
    if (parentBox) return { box: parentBox, fellBackToParent: true, resolvedId: parentId };
  }
  return { box: null, fellBackToParent: false, resolvedId: null };
}

function getEffectiveNonShotCameraSpec(ev, evPath) {
  const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
  if (ev.camera !== undefined) return { spec: ev.camera, fieldPath: `${evPath}.camera` };
  if (ev.cam !== undefined) return { spec: ev.cam, fieldPath: `${evPath}.cam` };
  if (ev.zoom !== undefined) return { spec: ev.zoom, fieldPath: `${evPath}.zoom` };
  if (spObj) {
    if (spObj.camera !== undefined) return { spec: spObj.camera, fieldPath: `${evPath}.spotlight.camera` };
    if (spObj.cam !== undefined) return { spec: spObj.cam, fieldPath: `${evPath}.spotlight.cam` };
    if (spObj.zoom !== undefined) return { spec: spObj.zoom, fieldPath: `${evPath}.spotlight.zoom` };
  }
  return { spec: undefined, fieldPath: `${evPath}.camera` };
}

function extractCameraPushesFromEvent(ev, evPath) {
  const pushes = [];
  if (!isPlainObject(ev)) return pushes;

  if (ev.shot != null) {
    const shot = normalizeLintShotSpec(ev);
    if (!shot || shot.invalid) return pushes;
    if (shot.camera === false || shot.cam === false) return pushes;
    const spObj = isPlainObject(shot.spotlight) ? shot.spotlight : null;
    const shotFocusRaw = shot.focus !== undefined
      ? shot.focus
      : (spObj
        ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
        : (shot.spotlight !== undefined && shot.spotlight !== false ? shot.spotlight : undefined));
    const declaredTwins = extractTargetStrings(getShotTwins(ev, shot, spObj));
    const hasExplicitShotCam = (shot.frame != null && shot.frame !== false)
      || (shot.camera != null && shot.camera !== false)
      || (shot.cam != null && shot.cam !== false)
      || (shot.zoom != null && shot.zoom !== false);

    if (shot.verb === 'lean' || (['center', 'walk', 'cut'].includes(shot.verb) && hasExplicitShotCam)) {
      let fallback = null;
      if (shot.verb === 'lean') {
        const baseFocus = shotFocusRaw !== undefined ? shotFocusRaw : shot.target;
        const focusTargets = (baseFocus != null && baseFocus !== false && baseFocus !== '*')
          ? extractTargetStrings(baseFocus).concat(declaredTwins)
          : declaredTwins;
        const firstFocusPart = extractPartIds(focusTargets)[0] || null;
        const scopedTarget = typeof shot.target === 'string' && shot.target.indexOf(':') > 0
          ? shot.target.trim()
          : null;
        const targetPartFallback = scopedTarget || (typeof shot.target === 'string'
          ? parseFocusTarget(shot.target).partId
          : (extractPartIds(shot.target)[0] || null));
        const frameTarget = typeof shot.frame === 'string' ? shot.frame : null;
        fallback = frameTarget || shot.part || targetPartFallback || firstFocusPart;
      } else if (shot.verb === 'center') {
        const focusTargets = (shotFocusRaw != null && shotFocusRaw !== false && shotFocusRaw !== '*')
          ? extractTargetStrings(shotFocusRaw).concat(declaredTwins)
          : declaredTwins;
        const firstFocusPart = extractPartIds(focusTargets)[0] || null;
        fallback = extractPartIds(shot.target ?? shot.part ?? shot.to ?? shot.show ?? firstFocusPart)[0] || null;
      } else if (shot.verb === 'walk') {
        const baseFocus = shotFocusRaw !== undefined ? shotFocusRaw : shot.target;
        const focusTargets = (baseFocus != null && baseFocus !== false && baseFocus !== '*')
          ? extractTargetStrings(baseFocus).concat(declaredTwins)
          : declaredTwins;
        fallback = extractPartIds(focusTargets)[0] || null;
      } else if (shot.verb === 'cut') {
        fallback = extractPartIds(shot.to ?? shot.target ?? shot.part ?? shot.show)[0] || null;
      }
      const cObj = buildLintShotCameraSpec(shot, fallback);
      if (cObj && cObj !== 'wide' && (cObj.box != null || (cObj.target != null && cObj.target !== 'wide' && cObj.target !== '*'))) {
        const fieldSuffix = shot.frame != null
          ? 'frame'
          : (shot.camera != null ? 'camera' : (shot.cam != null ? 'cam' : (shot.zoom != null ? 'zoom' : 'shot')));
        pushes.push({
          target: cObj.target || null,
          box: cObj.box,
          camOpts: cObj,
          fieldPath: `${evPath}.${fieldSuffix}`,
        });
      }
    }
    return pushes;
  }

  const focusEv = extractFocusEvent(ev);
  const firstFocusPart = focusEv.targets.map((ft) => parseFocusTarget(ft).partId).find(Boolean) || null;
  const camEntries = [];
  const mainCam = getEffectiveNonShotCameraSpec(ev, evPath);
  if (mainCam.spec !== undefined && mainCam.spec !== null && mainCam.spec !== false) {
    camEntries.push(mainCam);
  }
  if (isPlainObject(ev.cutaway) && ev.cutaway.return !== true) {
    const cwFallback = toList(ev.cutaway.to || ev.cutaway.parts || ev.cutaway.target || ev.cutaway.in)[0] || null;
    if (ev.cutaway.camera !== undefined && ev.cutaway.camera !== null && ev.cutaway.camera !== false) {
      camEntries.push({ spec: ev.cutaway.camera, fieldPath: `${evPath}.cutaway.camera`, fallback: cwFallback, isCutaway: true });
    } else if (ev.cutaway.zoom !== undefined && ev.cutaway.zoom !== null && ev.cutaway.zoom !== false) {
      camEntries.push({ spec: ev.cutaway.zoom, fieldPath: `${evPath}.cutaway.zoom`, fallback: cwFallback, isCutaway: true });
    }
  }

  for (const entry of camEntries) {
    const rawSpec = entry.spec;
    if (rawSpec === 'wide' || rawSpec === '*') continue;
    if (rawSpec === true) {
      const target = entry.fallback || firstFocusPart;
      if (target) pushes.push({ target, box: null, camOpts: {}, fieldPath: entry.fieldPath });
      continue;
    }
    if (typeof rawSpec === 'number') {
      // Bare numeric non-shot camera/zoom yields cObj = { ...num } without target/box -> 0 camera ops in compileTimeline.
      continue;
    }
    if (typeof rawSpec === 'string') {
      const t = rawSpec.trim();
      if (t && t !== 'wide' && t !== '*') {
        pushes.push({ target: t, box: null, camOpts: {}, fieldPath: entry.fieldPath });
      }
      continue;
    }
    if (Array.isArray(rawSpec)) {
      if (!entry.isCutaway) {
        const rb = toLintRectBox(rawSpec);
        if (rb) pushes.push({ target: null, box: rb, camOpts: {}, fieldPath: entry.fieldPath });
      }
      continue;
    }
    if (isPlainObject(rawSpec)) {
      if (rawSpec.wide) continue;
      const t = rawSpec.target || rawSpec.to || entry.fallback || null;
      if (rawSpec.box != null || (t && t !== 'wide' && t !== '*')) {
        pushes.push({ target: t, box: rawSpec.box, camOpts: rawSpec, fieldPath: entry.fieldPath });
      }
    }
  }
  return pushes;
}

const WIDE_CAMERA_POSE = Object.freeze({
  isWide: true,
  scale: 1,
  cx: 960,
  cy: 540,
  target: null,
});

function hasSchemaFailOnField(fails, prefix) {
  if (!Array.isArray(fails) || !prefix) return false;
  const dotPrefix = `${prefix}.`;
  return fails.some((f) => f && f.rule !== 'camera-noop-zoom' && typeof f.field === 'string'
    && (f.field === prefix || f.field.startsWith(dotPrefix)));
}

function runCameraNoopZoomCheck(episode, assetsInfo, fails, cues = null, pointPauseSec = DEFAULT_POINT_PAUSE_SEC) {
  const { checkNoopZoom, NOOP_ZOOM_MIN_SCALE: engineMinScale } = loadVideoEngineHelpers();
  if (typeof checkNoopZoom !== 'function') return;
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  let cursorSec = 0;

  let curPose = WIDE_CAMERA_POSE;
  let holdAcrossBeats = false;
  let holdAcrossScenes = false;
  let activeFromSubCue = false;
  let sceneHadPriorZoom = false;
  let lastPushTime = -Infinity;
  let pendingReturn = null;
  let prevBeatEndedZoomed = false;
  let schemaUnknownCam = false;

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scAnchors = { ...assetsInfo.global.anchors, ...(scChunk?.anchors || {}) };

    if (si > 0 && !holdAcrossScenes) {
      curPose = WIDE_CAMERA_POSE;
      holdAcrossBeats = false;
      activeFromSubCue = false;
      sceneHadPriorZoom = false;
      pendingReturn = null;
      prevBeatEndedZoomed = false;
      schemaUnknownCam = false;
    }

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      if (bi > 0) {
        if (pendingReturn && pendingReturn.t <= bt.start + 1e-6) {
          curPose = pendingReturn.toPose || WIDE_CAMERA_POSE;
          pendingReturn = null;
        }
        prevBeatEndedZoomed = !curPose.isWide;
        if (!curPose.isWide && !holdAcrossBeats) {
          curPose = WIDE_CAMERA_POSE;
          activeFromSubCue = false;
        }
      }

      const evList = [{ order: 0, t: bt.start, ev: beat, evPath: bp, isSubCue: false }];
      if (Array.isArray(beat.subCues)) {
        beat.subCues.forEach((sub, sci) => {
          if (!isPlainObject(sub)) return;
          const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
          evList.push({ order: sci + 1, t, ev: sub, evPath: `${bp}.subCues[${sci}]`, isSubCue: true });
        });
      }
      evList.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      const setWidePose = () => {
        curPose = WIDE_CAMERA_POSE;
        holdAcrossBeats = false;
        holdAcrossScenes = false;
        activeFromSubCue = false;
        prevBeatEndedZoomed = false;
        pendingReturn = null;
        schemaUnknownCam = false;
      };

      const validatePushes = (pushes, ev, evPath, t, isSubCue, opts = {}) => {
        for (const push of pushes) {
          const camOpts = push.camOpts || {};
          const targetLabel = typeof push.target === 'string' ? push.target.trim() : '';
          const reqZoom = toFiniteNumber(camOpts.zoom) ?? toFiniteNumber(camOpts.scale);
          if (reqZoom != null && !camOpts.upToSafeFit && camOpts.maxScale !== 'safe' && reqZoom < engineMinScale) {
            const label = targetLabel || 'camera.box';
            fails.push({
              rule: 'camera-noop-zoom',
              field: `${push.fieldPath}.camera-noop-zoom`,
              msg: `camera/lean target "${label}" requests explicit zoom ${reqZoom.toFixed(2)}x (< ${engineMinScale.toFixed(2)}x minimum)`,
              fix: `part "${label}" requested ${reqZoom.toFixed(2)}x (< ${engineMinScale.toFixed(2)}x minimum): give it its own smaller part (or frame a sub-key like "${targetLabel.split(':')[0] || 'partId'}:<key>") so resolved zoom >= ${engineMinScale.toFixed(2)}x`,
            });
            continue;
          }

          const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
          if (!resolved.box) {
            if (!hasSchemaFailOnField(fails, push.fieldPath) && !hasSchemaFailOnField(fails, evPath)) {
              const label = targetLabel || 'camera.box';
              fails.push({
                rule: 'camera-noop-zoom',
                field: `${push.fieldPath}.camera-noop-zoom`,
                msg: `camera/lean target "${label}" has no declared box or anchor in assets.js; resolved camera does not change`,
                fix: `declare box/anchor for "${label}" in assets.js (smaller than plate so zoom >= ${engineMinScale.toFixed(2)}x) or remove the absent camera move`,
              });
            }
            continue;
          }

          const zoomRes = checkNoopZoom(resolved.box, camOpts);
          if (!zoomRes.ok) {
            const label = targetLabel || 'camera.box';
            const dims = (Number.isFinite(resolved.box.w) && Number.isFinite(resolved.box.h))
              ? `${Math.round(resolved.box.w)}x${Math.round(resolved.box.h)}`
              : 'invalid-box';
            const obsScale = Number.isFinite(zoomRes.scale) ? zoomRes.scale.toFixed(2) : '1.00';
            const minScale = Number.isFinite(zoomRes.minScale) ? zoomRes.minScale.toFixed(2) : NOOP_ZOOM_MIN_SCALE.toFixed(2);
            const fallbackNote = resolved.fellBackToParent ? ` (no declared anchor; fell back to "${resolved.resolvedId}")` : '';
            fails.push({
              rule: 'camera-noop-zoom',
              field: `${push.fieldPath}.camera-noop-zoom`,
              msg: `camera/lean target "${label}"${fallbackNote} (${dims}) resolves to ${obsScale}x zoom (< ${minScale}x minimum)`,
              fix: `part "${label}" resolved to ${obsScale}x (< ${minScale}x minimum): give it its own smaller part (or declare/frame a smaller sub-key anchor like "${targetLabel.split(':')[0] || 'partId'}:<key>") so resolved zoom >= ${minScale}x`,
            });
            continue;
          }

          const nextPose = {
            isWide: false,
            scale: toFiniteNumber(zoomRes.cam?.scale) ?? toFiniteNumber(zoomRes.scale) ?? 1,
            cx: toFiniteNumber(zoomRes.cam?.cx) ?? (resolved.box.x + resolved.box.w * 0.5),
            cy: toFiniteNumber(zoomRes.cam?.cy) ?? (resolved.box.y + resolved.box.h * 0.5),
            target: targetLabel || null,
          };

          const priorPose = curPose;
          curPose = nextPose;
          lastPushTime = t;
          activeFromSubCue = isSubCue;
          prevBeatEndedZoomed = false;
          schemaUnknownCam = false;
          holdAcrossBeats = opts.holdAcrossBeats != null ? opts.holdAcrossBeats : Boolean(camOpts.holdAcrossBeats);
          holdAcrossScenes = opts.holdAcrossScenes != null ? opts.holdAcrossScenes : Boolean(camOpts.holdAcrossScenes);
          const retAt = opts.returnAt ?? camOpts.returnAt ?? (isPlainObject(ev.cutaway) ? ev.cutaway.returnAt : null);
          if (retAt != null) {
            const retT = resolveLintCueTime(retAt, bt, 0).t;
            if (retT > t + 1e-6) {
              pendingReturn = { t: retT, toPose: opts.returnToPrev ? priorPose : WIDE_CAMERA_POSE };
            }
          }
        }
      };

      for (const { ev, evPath, t, isSubCue } of evList) {
        if (!curPose.isWide && lastPushTime < t - 1e-4) {
          sceneHadPriorZoom = true;
        }
        if (pendingReturn && t >= pendingReturn.t - 1e-6) {
          curPose = pendingReturn.toPose || WIDE_CAMERA_POSE;
          pendingReturn = null;
        }

        if (ev.shot != null) {
          const shot = normalizeLintShotSpec(ev);
          if (!shot || shot.invalid) {
            if (hasSchemaFailOnField(fails, evPath)) schemaUnknownCam = true;
            continue;
          }
          const camDisabled = shot.camera === false || shot.cam === false;
          const hasExplicitCam = [shot.frame, shot.camera, shot.cam, shot.zoom].some((v) => v != null && v !== false);

          if (shot.verb === 'back') {
            if (camDisabled) {
              fails.push({
                rule: 'camera-noop-zoom',
                field: `${evPath}.shot.camera-noop-zoom`,
                msg: 'shot "back" disables camera with camera: false; resolved camera does not change',
                fix: 'remove camera: false on shot "back" so camera returns wide cleanly',
              });
            } else if (!schemaUnknownCam && curPose.isWide && !sceneHadPriorZoom && !(prevBeatEndedZoomed && t <= bt.voiceStart + 0.05)) {
              fails.push({
                rule: 'camera-noop-zoom',
                field: `${evPath}.shot.camera-noop-zoom`,
                msg: 'shot "back" declared while camera is already wide (1.00x -> 1.00x); resolved camera does not change',
                fix: 'pair shot "back" after an effective zoom/lean (>= 1.08x) or remove the no-op shot "back"',
              });
            } else if (!curPose.isWide && Math.abs(t - lastPushTime) <= 1e-4) {
              fails.push({
                rule: 'camera-noop-zoom',
                field: `${evPath}.shot.camera-noop-zoom`,
                msg: 'shot "back" fires at the same timestamp as preceding zoom; resolved camera stays wide (1.00x -> 1.00x)',
                fix: 'place shot "back" on a later clause/timestamp after the lean settles',
              });
            }
            setWidePose();
            continue;
          }

          if (shot.verb === 'lean') {
            if (camDisabled) {
              fails.push({
                rule: 'camera-noop-zoom',
                field: `${evPath}.shot.camera-noop-zoom`,
                msg: 'shot "lean" disables camera with camera: false; resolved camera does not change',
                fix: 'remove camera: false or use shot "walk" for focus-only moves without zooming',
              });
              continue;
            }
            const isExplicitWide = buildLintShotCameraSpec(shot, null) === 'wide';
            if (isExplicitWide) {
              if (!schemaUnknownCam && curPose.isWide && !(prevBeatEndedZoomed && t <= bt.voiceStart + 0.05)) {
                fails.push({
                  rule: 'camera-noop-zoom',
                  field: `${evPath}.shot.camera-noop-zoom`,
                  msg: 'shot "lean" declares wide framing while camera is already wide; resolved camera does not change',
                  fix: 'frame a smaller target part/anchor (>= 1.08x) on shot "lean" or use shot "back" after a zoom',
                });
              }
              setWidePose();
              continue;
            }
            const pushes = extractCameraPushesFromEvent(ev, evPath);
            if (pushes.length === 0) {
              if (hasSchemaFailOnField(fails, evPath)) {
                schemaUnknownCam = true;
              } else {
                fails.push({
                  rule: 'camera-noop-zoom',
                  field: `${evPath}.shot.camera-noop-zoom`,
                  msg: 'shot "lean" has no resolvable camera target or box; resolved camera does not change',
                  fix: 'set shot.target / shot.frame to a declared smaller part or anchor in assets.js',
                });
              }
              continue;
            }
            validatePushes(pushes, ev, evPath, t, isSubCue, {
              holdAcrossBeats: shot.holdAcrossBeats !== false,
              holdAcrossScenes: Boolean(shot.holdAcrossScenes),
              returnAt: shot.returnAt,
            });
            continue;
          }

          if (hasExplicitCam && !camDisabled) {
            if (buildLintShotCameraSpec(shot, null) === 'wide') {
              if (shot.verb === 'walk' && !schemaUnknownCam && curPose.isWide && !sceneHadPriorZoom && !(prevBeatEndedZoomed && t <= bt.voiceStart + 0.05)) {
                fails.push({
                  rule: 'camera-noop-zoom',
                  field: `${evPath}.shot.camera-noop-zoom`,
                  msg: 'shot "walk" declares wide camera while camera is already wide; resolved camera does not change',
                  fix: 'use shot "back" after an active zoom or remove redundant wide camera on shot "walk"',
                });
              }
              setWidePose();
            } else {
              const pushes = extractCameraPushesFromEvent(ev, evPath);
              if (pushes.length === 0) {
                if (hasSchemaFailOnField(fails, evPath)) {
                  schemaUnknownCam = true;
                } else {
                  fails.push({
                    rule: 'camera-noop-zoom',
                    field: `${evPath}.shot.camera-noop-zoom`,
                    msg: `shot "${shot.verb}" declares camera/zoom move without a resolvable target or box; resolved camera does not change`,
                    fix: `set a declared target or box on shot "${shot.verb}" or remove the empty camera directive`,
                  });
                }
              } else {
                validatePushes(pushes, ev, evPath, t, isSubCue, {
                  holdAcrossBeats: Boolean(shot.holdAcrossBeats),
                  holdAcrossScenes: Boolean(shot.holdAcrossScenes),
                  returnAt: shot.returnAt,
                  returnToPrev: shot.verb === 'cut',
                });
              }
            }
          } else if (!camDisabled) {
            const rawCutTo = shot.to ?? shot.target ?? shot.part ?? shot.show;
            if (shot.verb === 'center' || (shot.verb === 'cut' && extractPartIds(rawCutTo).length > 0)) {
              setWidePose();
            }
          }
          continue;
        }

        if (ev.camera === false || ev.cam === false) continue;

        const mainCam = getEffectiveNonShotCameraSpec(ev, evPath);
        if (hasSchemaFailOnField(fails, evPath)) {
          const hasCamLike = mainCam.spec !== undefined || (isPlainObject(ev.cutaway) && (ev.cutaway.camera !== undefined || ev.cutaway.zoom !== undefined));
          if (hasCamLike) schemaUnknownCam = true;
        }

        if (mainCam.spec === 'wide' || mainCam.spec === '*' || (isPlainObject(mainCam.spec) && mainCam.spec.wide)) {
          if (!schemaUnknownCam && curPose.isWide && !sceneHadPriorZoom && !(prevBeatEndedZoomed && t <= bt.voiceStart + 0.05) && !ev.replace && !ev.solo && !ev.cutaway) {
            fails.push({
              rule: 'camera-noop-zoom',
              field: `${mainCam.fieldPath}.camera-noop-zoom`,
              msg: `${mainCam.fieldPath} declares wide pullback while camera is already wide (1.00x -> 1.00x); resolved camera does not change`,
              fix: 'pair camera: "wide" after an effective zoom (>= 1.08x) or remove the no-op wide move',
            });
          }
          setWidePose();
          continue;
        }

        const pushes = extractCameraPushesFromEvent(ev, evPath);
        if (mainCam.spec === true && pushes.length === 0) {
          if (!hasSchemaFailOnField(fails, evPath)) {
            fails.push({
              rule: 'camera-noop-zoom',
              field: `${mainCam.fieldPath}.camera-noop-zoom`,
              msg: `${mainCam.fieldPath} is true without a focus target; resolved camera does not change`,
              fix: `set ${mainCam.fieldPath} to a declared partId/anchor or pair it with focus/spotlight targets`,
            });
          }
          continue;
        }

        if (typeof mainCam.spec === 'number') {
          if (!hasSchemaFailOnField(fails, mainCam.fieldPath)) {
            fails.push({
              rule: 'camera-noop-zoom',
              field: `${mainCam.fieldPath}.camera-noop-zoom`,
              msg: `bare numeric ${mainCam.fieldPath} (${mainCam.spec}) has no target or box; resolved camera does not change`,
              fix: `set ${mainCam.fieldPath} to { target: "<partId>", zoom: ${mainCam.spec} } or a declared partId`,
            });
          }
          continue;
        }

        if (pushes.length > 0) {
          validatePushes(pushes, ev, evPath, t, isSubCue);
        }

        if (ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true)) {
          setWidePose();
        }
        const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
        const isRelease = ev.release === true || (spObj && spObj.release === true) || ev.spotlight === false;
        if (isSubCue && isRelease && mainCam.spec == null && activeFromSubCue) {
          setWidePose();
        }
      }
      if (!curPose.isWide) {
        sceneHadPriorZoom = true;
      }
    }
  }
}

const CUT_RELEASE_WINDOW_SEC = 4.2;

function hasResetFlagOnObj(obj) {
  if (!isPlainObject(obj)) return false;
  return obj.reset === true
    || obj.cutReset === true
    || obj.resetFocus === true
    || obj.resetState === true
    || obj.deliberateReset === true;
}

function isDeliberateCutReset(...objs) {
  for (const obj of objs) {
    if (hasResetFlagOnObj(obj)) return true;
    if (isPlainObject(obj?.shot) && hasResetFlagOnObj(obj.shot)) return true;
    if (obj?.verb === 'cut' && obj?.release === true) return true;
    if (isPlainObject(obj?.shot) && (obj.shot.verb === 'cut' || obj.shot === 'cut') && obj.shot.release === true) return true;
  }
  return false;
}

function getEventDeclaredPenColor(ev, shot) {
  const spObj = isPlainObject(ev?.spotlight) ? ev.spotlight : null;
  const shotSp = isPlainObject(shot?.spotlight) ? shot.spotlight : null;
  const raw = shot?.c ?? shot?.color ?? shot?.pen
    ?? shotSp?.c ?? shotSp?.color
    ?? ev?.c ?? ev?.color ?? ev?.pen
    ?? spObj?.c ?? spObj?.color
    ?? null;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function collectDeclaredPersistentSet(container, outSet) {
  if (!isPlainObject(container)) return;
  for (const key of ['persistent', 'carry', 'carryParts', 'persistentParts', 'landmarks']) {
    for (const id of extractPartIds(container[key])) outSet.add(id);
  }
}

function isPartDeclaredPersistent(partId, scParts, landmarksSet, declaredPersistentSet) {
  if (!partId) return false;
  if (landmarksSet.has(partId) || declaredPersistentSet.has(partId)) return true;
  const def = scParts?.[partId];
  return Boolean(isPlainObject(def) && (def.persistent === true || def.carry === true || def.landmark === true));
}

function runCutContinuityCheck(episode, assetsInfo, cues, pointPauseSec, fails) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const episodePersistent = new Set();
  collectDeclaredPersistentSet(episode, episodePersistent);
  collectDeclaredPersistentSet(episode.meta, episodePersistent);

  const activeParts = new Set();
  const dockedParts = new Set();
  const landmarks = new Set();
  const cutawayStack = [];
  const chosenParts = new Map();
  const preCutRevertedStates = new Map();
  let activeFocus = null; // { targets: string[], partIds: Set<string>, color: string|null, beatIndex: number, t: number, fieldPath: string }
  let pendingRelease = null; // { t: number, beatIndex: number, fieldPath: string, prevTargets: string[], prevPartIds: Set<string>, prevColor: string|null, deliberate: boolean, ev: object }
  let hasPriorEvents = false;
  let flatBeatIdx = 0;
  let cursorSec = 0;
  let prevBeatObj = null;
  let prevSceneObj = null;

  const partIdsFromFocusList = (targets) => new Set(extractPartIds(targets));

  const runCutChecksAtCut = ({ cutT, cutBeatIdx, ev, evPath, shot, carriedParts, scParts, declaredPersistent, nextBeat, nextScene }) => {
    if (isDeliberateCutReset(ev, shot, pendingRelease?.ev, prevBeatObj, nextBeat, prevSceneObj, nextScene)) {
      return;
    }

    // (1) 94a6302 / W1 §2 pre-cut focus/color wear-off right before a cut
    if (
      pendingRelease
      && !pendingRelease.deliberate
      && pendingRelease.prevTargets.length > 0
      && (pendingRelease.beatIndex >= cutBeatIdx - 1 || (cutT - pendingRelease.t) <= CUT_RELEASE_WINDOW_SEC + 1e-6)
    ) {
      fails.push({
        rule: 'cut-continuity',
        field: `${pendingRelease.fieldPath}.cut-continuity`,
        msg: `focus/pen state on (${pendingRelease.prevTargets.join(', ')}) is released just before cut at ${evPath} (${Math.max(0, cutT - pendingRelease.t).toFixed(2)}s gap <= ${CUT_RELEASE_WINDOW_SEC.toFixed(1)}s) without deliberate reset`,
        fix: 'remove the pre-cut release: true so state holds across the cut, or declare reset: true on the cut if the reversion is intentional',
      });
    }

    // (2) Pre-cut semantic state revert (e.g. chosen -> settled/unknown) on carried or persistent part
    for (const [pid, rev] of preCutRevertedStates.entries()) {
      if (rev.deliberate || rev.beatIndex < cutBeatIdx - 1) continue;
      if (!carriedParts.has(pid) && !isPartDeclaredPersistent(pid, scParts, landmarks, declaredPersistent)) continue;
      fails.push({
        rule: 'cut-continuity',
        field: `${rev.fieldPath}.cut-continuity`,
        msg: `part "${pid}" state reverts (${rev.fromState} -> ${rev.toState}) right before cut at ${evPath} without deliberate reset`,
        fix: `preserve "${pid}" state up to the cut or declare reset: true on the cut if reverting is intentional`,
      });
    }

    // (3) Shot 'cut' specific checks
    if (shot?.verb === 'cut') {
      const fEv = extractFocusEvent(ev);
      const rawCutTo = shot.to ?? shot.target ?? shot.part ?? shot.show;
      const inIds = extractPartIds(rawCutTo);
      if (inIds.length > 0 && !fEv.hasOp && activeFocus && activeFocus.targets.length > 0) {
        const droppedCarried = [...activeFocus.partIds].filter((pid) => carriedParts.has(pid));
        if (droppedCarried.length > 0) {
          fails.push({
            rule: 'cut-continuity',
            field: `${evPath}.shot.cut-continuity`,
            msg: `cut to (${inIds.join(', ')}) silently drops active focus on carried part(s) (${droppedCarried.join(', ')}) without explicit focus or reset`,
            fix: `keep focus on the carried part(s) (focus: ${JSON.stringify(activeFocus.targets.length === 1 ? activeFocus.targets[0] : activeFocus.targets)}) or declare reset: true / release: true on the cut`,
          });
        }
      }
      const cutColor = getEventDeclaredPenColor(ev, shot);
      if (cutColor && activeFocus?.color && cutColor !== activeFocus.color) {
        const recoloredCarried = [...activeFocus.partIds].filter((pid) => carriedParts.has(pid));
        if (recoloredCarried.length > 0) {
          fails.push({
            rule: 'cut-continuity',
            field: `${evPath}.shot.cut-continuity`,
            msg: `cut changes pen color (${activeFocus.color} -> ${cutColor}) on carried focused part(s) (${recoloredCarried.join(', ')}) without reset: true`,
            fix: `keep consistent pen color ${activeFocus.color} across the cut or declare reset: true`,
          });
        }
      }
    }
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scenePersistent = new Set(episodePersistent);
    if (prevSceneObj) collectDeclaredPersistentSet(prevSceneObj, scenePersistent);
    collectDeclaredPersistentSet(sc, scenePersistent);

    // Scene boundary check (scenes[si - 1] -> scenes[si])
    if (si > 0 && hasPriorEvents && sc.beats.length > 0) {
      const firstBeat = sc.beats.find((b) => isPlainObject(b)) || null;
      if (firstBeat) {
        const firstBeatId = String(firstBeat.id || `${sc.id || 's'}.b1`);
        const firstCue = cues ? lookupLintBeatCue(cues, firstBeatId) : null;
        const firstBt = buildLintBeatTiming(firstBeat, firstCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
        const scenePath = `scenes[${si}]`;
        const entryRetired = new Set([
          ...toList(firstBeat.retire),
          ...toList(firstBeat.replace?.out),
        ]);
        if (Array.isArray(firstBeat.subCues)) {
          for (const sub of firstBeat.subCues) {
            if (!isPlainObject(sub)) continue;
            if (sub.at == null || sub.at === 'start' || sub.at === 'clause:0') {
              for (const rid of toList(sub.retire)) entryRetired.add(rid);
              for (const rid of toList(sub.replace?.out)) entryRetired.add(rid);
            }
          }
        }
        const carriedParts = new Set();
        for (const pid of activeParts) {
          if (entryRetired.has(pid)) continue;
          if (
            isPartDeclaredPersistent(pid, scParts, landmarks, scenePersistent)
            || toList(sc.initialParts).includes(pid)
          ) {
            carriedParts.add(pid);
          }
        }
        const entryRefs = collectSceneReferencedParts({ beats: [firstBeat] });
        for (const pid of entryRefs) {
          if (activeParts.has(pid) && !entryRetired.has(pid)) carriedParts.add(pid);
        }

        runCutChecksAtCut({
          cutT: firstBt.start,
          cutBeatIdx: flatBeatIdx,
          ev: firstBeat,
          evPath: scenePath,
          shot: null,
          carriedParts,
          scParts,
          declaredPersistent: scenePersistent,
          nextBeat: firstBeat,
          nextScene: sc,
        });

        // Carried persistent part pen color or focus drop at scene entry
        if (!isDeliberateCutReset(firstBeat, firstBeat.shot, prevBeatObj, prevSceneObj, sc) && activeFocus) {
          const carriedPersistentFocused = [...activeFocus.partIds].filter((pid) => (
            carriedParts.has(pid) && isPartDeclaredPersistent(pid, scParts, landmarks, scenePersistent)
          ));
          if (carriedPersistentFocused.length > 0) {
            const firstEv = (Array.isArray(firstBeat.subCues) && firstBeat.subCues.find((s) => isPlainObject(s) && (s.at == null || s.at === 'start' || s.at === 'clause:0'))) || firstBeat;
            const firstEvShot = firstEv?.shot != null ? normalizeLintShotSpec(firstEv) : null;
            const firstEvFocus = extractFocusEvent(firstEv);
            if (firstEvFocus.isRelease) {
              fails.push({
                rule: 'cut-continuity',
                field: `${scenePath}.beats[0].cut-continuity`,
                msg: `scene "${sc.id || si}" drops focus on persistent carried part(s) (${carriedPersistentFocused.join(', ')}) at scene cut without reset: true`,
                fix: 'carry the persistent focus into the new scene or declare reset: true',
              });
            }
            const nextColor = getEventDeclaredPenColor(firstEv, firstEvShot);
            if (nextColor && activeFocus.color && nextColor !== activeFocus.color) {
              fails.push({
                rule: 'cut-continuity',
                field: `${scenePath}.beats[0].cut-continuity`,
                msg: `scene "${sc.id || si}" changes pen color (${activeFocus.color} -> ${nextColor}) on persistent carried part(s) (${carriedPersistentFocused.join(', ')}) without reset: true`,
                fix: `keep pen color ${activeFocus.color} on persistent carried part(s) or declare reset: true`,
              });
            }
          }
        }
      }
      pendingRelease = null;
      preCutRevertedStates.clear();
    }

    for (const lm of toList(sc.landmarks)) landmarks.add(lm);
    for (const pid of toList(sc.initialParts)) activeParts.add(pid);

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      const beatPersistent = new Set(scenePersistent);
      collectDeclaredPersistentSet(beat, beatPersistent);

      const evList = [{ order: 0, t: bt.start, ev: beat, evPath: bp }];
      if (Array.isArray(beat.subCues)) {
        beat.subCues.forEach((sub, sci) => {
          if (!isPlainObject(sub)) return;
          const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
          evList.push({ order: sci + 1, t, ev: sub, evPath: `${bp}.subCues[${sci}]` });
        });
      }
      evList.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      for (const { ev, evPath, t } of evList) {
        for (const lm of toList(ev.landmarks)) landmarks.add(lm);

        const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
        if (shot && !shot.invalid && shot.verb === 'cut') {
          if (hasPriorEvents) {
            const rawCutTo = shot.to ?? shot.target ?? shot.part ?? shot.show;
            const inIds = extractPartIds(rawCutTo);
            const inSet = new Set(inIds);
            const revealSet = new Set(toList(ev.reveal));
            const carriedParts = new Set();
            for (const pid of activeParts) {
              const stays = inIds.length === 0 || shot.retireOthers === false
                || inSet.has(pid) || revealSet.has(pid)
                || isPartDeclaredPersistent(pid, scParts, landmarks, beatPersistent)
                || dockedParts.has(pid);
              if (stays) carriedParts.add(pid);
            }
            runCutChecksAtCut({
              cutT: t,
              cutBeatIdx: flatBeatIdx,
              ev,
              evPath,
              shot,
              carriedParts,
              scParts,
              declaredPersistent: beatPersistent,
              nextBeat: beat,
              nextScene: sc,
            });
          }
          pendingRelease = null;
          preCutRevertedStates.clear();
        }

        // Track visibility transitions chronologically
        const isStructural = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
        if (isStructural) {
          if (shot.verb === 'center') {
            const rawTarget = shot.target ?? shot.part ?? shot.to ?? shot.show;
            const keepSet = new Set([...extractPartIds(rawTarget), ...toList(ev.reveal)]);
            if (keepSet.size > 0 && shot.retireOthers !== false) {
              for (const curId of Array.from(activeParts)) {
                if (!keepSet.has(curId) && !landmarks.has(curId) && !dockedParts.has(curId)) {
                  activeParts.delete(curId);
                  chosenParts.delete(curId);
                }
              }
            }
            for (const id of keepSet) { activeParts.add(id); dockedParts.delete(id); }
          } else {
            const rawTo = shot.to ?? shot.target ?? shot.part ?? shot.show;
            const inIds = extractPartIds(rawTo);
            const keepSet = new Set([...inIds, ...toList(ev.reveal)]);
            if (shot.returnAt == null) {
              if (inIds.length > 0 && shot.retireOthers !== false) {
                for (const curId of Array.from(activeParts)) {
                  if (!keepSet.has(curId) && !landmarks.has(curId) && !dockedParts.has(curId)) {
                    activeParts.delete(curId);
                    chosenParts.delete(curId);
                  }
                }
              }
              for (const id of keepSet) { activeParts.add(id); dockedParts.delete(id); }
            }
          }
        } else {
          if (isPlainObject(ev.replace)) {
            for (const outId of toList(ev.replace.out)) { activeParts.delete(outId); dockedParts.delete(outId); chosenParts.delete(outId); }
            for (const inId of toList(ev.replace.in)) { activeParts.add(inId); dockedParts.delete(inId); }
          }
          if (ev.solo) {
            const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
            const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
            const soloSet = new Set(soloIds);
            for (const curId of Array.from(activeParts)) {
              if (!soloSet.has(curId) && !landmarks.has(curId) && !dockedParts.has(curId)) {
                activeParts.delete(curId);
                chosenParts.delete(curId);
              }
            }
            for (const id of soloIds) { activeParts.add(id); dockedParts.delete(id); }
          }
          if (ev.cutaway) {
            const isReturn = ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true);
            if (isReturn) {
              const popped = cutawayStack.pop();
              if (popped) {
                for (const id of popped.to) { activeParts.delete(id); dockedParts.delete(id); }
                for (const id of popped.saved) { activeParts.add(id); dockedParts.delete(id); }
              }
            } else {
              const cw = isPlainObject(ev.cutaway) ? ev.cutaway : { to: ev.cutaway };
              const toIds = toList(cw.to || cw.parts || cw.target || cw.in);
              const toSet = new Set(toIds);
              const outIds = cw.from
                ? toList(cw.from).filter((id) => !toSet.has(id))
                : Array.from(activeParts).filter((id) => !toSet.has(id) && !landmarks.has(id) && !dockedParts.has(id));
              if (cw.returnAt == null) {
                for (const id of outIds) activeParts.delete(id);
                for (const id of toIds) { activeParts.add(id); dockedParts.delete(id); }
                cutawayStack.push({ saved: outIds, to: toIds });
              }
            }
          }
          for (const id of [...toList(ev.reveal), ...toList(ev.show)]) {
            activeParts.add(id);
            dockedParts.delete(id);
          }
        }
        for (const id of toList(ev.retire)) {
          activeParts.delete(id);
          dockedParts.delete(id);
          chosenParts.delete(id);
        }
        if (ev.dockChip != null) {
          const items = Array.isArray(ev.dockChip) ? ev.dockChip : [ev.dockChip];
          for (const item of items) {
            const id = isPlainObject(item) ? String(item.id || item.part || '') : String(item || '');
            if (id) { activeParts.add(id); dockedParts.add(id); }
          }
        }

        // Track semantic state & chosen -> settled/unknown reversions
        for (const id of toList(ev.chosen)) {
          chosenParts.set(id, { t, beatIndex: flatBeatIdx });
          preCutRevertedStates.delete(id);
        }
        for (const toState of ['settled', 'unknown']) {
          for (const id of toList(ev[toState])) {
            if (chosenParts.has(id)) {
              chosenParts.delete(id);
              preCutRevertedStates.set(id, {
                fromState: 'chosen',
                toState,
                t,
                beatIndex: flatBeatIdx,
                fieldPath: evPath,
                deliberate: isDeliberateCutReset(ev, shot, beat),
              });
            }
          }
        }

        // Track focus & release
        const fEv = extractFocusEvent(ev);
        if (fEv.hasOp) {
          if (fEv.isRelease) {
            if (activeFocus && activeFocus.targets.length > 0 && !(shot?.verb === 'cut')) {
              pendingRelease = {
                t,
                beatIndex: flatBeatIdx,
                fieldPath: evPath,
                prevTargets: activeFocus.targets.slice(),
                prevPartIds: new Set(activeFocus.partIds),
                prevColor: activeFocus.color,
                deliberate: isDeliberateCutReset(ev, shot, beat, sc),
                ev,
              };
            }
            activeFocus = null;
          } else if (fEv.targets.length > 0) {
            pendingRelease = null;
            activeFocus = {
              targets: fEv.targets.slice(),
              partIds: partIdsFromFocusList(fEv.targets),
              color: getEventDeclaredPenColor(ev, shot),
              beatIndex: flatBeatIdx,
              t,
              fieldPath: evPath,
            };
          }
        }
        hasPriorEvents = true;
      }

      prevBeatObj = beat;
      flatBeatIdx += 1;
    }
    prevSceneObj = sc;
  }
}

function resolveLintSubCuePauseSec(pauseVal, pointPauseSec) {
  if (pauseVal == null || pauseVal === false) return 0;
  if (pauseVal === true || (typeof pauseVal === 'string' && pauseVal.trim().toLowerCase() === 'point')) {
    return resolveLintPointPauseSec(null, { pointPauseSec });
  }
  const n = toFiniteNumber(pauseVal);
  if (n == null || n <= 0) return 0;
  return clampLintPauseSec(n);
}

function isZeroWordSpeechSegment(seg) {
  return Boolean(seg && seg.kind === 'speech' && countSpokenWords(seg.text) === 0);
}

function isBeatEndCueAt(atSpec, bt) {
  if (atSpec == null) return false;
  if (typeof atSpec === 'string') {
    const raw = atSpec.trim().toLowerCase();
    if (['end', 'beat-end', 'beatend', 'settled', 'post', 'hold', 'voiceend'].includes(raw)) return true;
  }
  const { t } = resolveLintCueTime(atSpec, bt, 0);
  return t >= bt.voiceEnd - 0.05;
}

function runStackedPauseCapCheck(episode, cues, pointPauseSec, numbers, fails, timingOpts = {}) {
  const resolved = resolveLintAudioPreset(episode, timingOpts);
  const targetWpm = resolveDraftTargetWpm(episode, resolved.presetName, resolved.preset, timingOpts);
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const draft = Boolean(timingOpts.draft);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const flatBeats = [];
  let cursorSec = 0;

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, {
        preset: resolved.preset,
        targetWpm,
        pointPauseSec: resolvedPointPauseSec,
        numbers,
        episode,
      });
      cursorSec = bt.end;

      const rawNarration = collectBeatNarrationText(beat);
      const narration = isPlainObject(numbers) ? interpolateNumbersInText(rawNarration, numbers) : rawNarration;
      const segs = parsePauseSegments(narration, { pointPauseSec: resolvedPointPauseSec });
      const hasSpeech = segs.some((s) => s.kind === 'speech' && countSpokenWords(s.text) > 0);

      let trailingPauseSec = 0;
      let trailingStartIdx = segs.length;
      if (hasSpeech) {
        for (let idx = segs.length - 1; idx >= 0; idx--) {
          const seg = segs[idx];
          if (seg.kind !== 'pause') break;
          trailingPauseSec += Number(seg.sec) || 0;
          trailingStartIdx = idx;
        }
      } else {
        for (let idx = 0; idx < segs.length; idx++) {
          if (segs[idx].kind === 'pause') {
            trailingPauseSec += Number(segs[idx].sec) || 0;
            trailingStartIdx = Math.min(trailingStartIdx, idx);
          }
        }
      }
      trailingPauseSec = roundLintSec(trailingPauseSec);

      let leadingPauseSec = 0;
      if (hasSpeech) {
        for (let idx = 0; idx < segs.length; idx++) {
          const seg = segs[idx];
          if (seg.kind !== 'pause') break;
          leadingPauseSec += Number(seg.sec) || 0;
        }
      }
      leadingPauseSec = roundLintSec(leadingPauseSec);

      let endSubCuePauseSec = 0;
      let hasBeatEndStopSubCue = false;
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (const sub of subCues) {
        if (!isPlainObject(sub)) continue;
        const shot = sub.shot != null ? normalizeLintShotSpec(sub) : null;
        const pVal = sub.pause !== undefined ? sub.pause : (shot?.pause);
        if (pVal != null && pVal !== false && isBeatEndCueAt(sub.at, bt)) {
          endSubCuePauseSec += resolveLintSubCuePauseSec(pVal, resolvedPointPauseSec);
        }
        const hasSubStop = Boolean(
          getDirectStopObj(sub)
          || (sub.think != null && sub.think !== false)
          || (sub.predict != null && sub.predict !== false)
          || (sub.compute != null && sub.compute !== false)
          || isThinkStopToken(sub.stop)
        );
        if (hasSubStop) {
          const t0 = resolveLintCueTime(sub.at, bt, sub.leadAdvance).t;
          const rawTEnd = sub.until != null ? resolveLintCueTime(sub.until, bt, 0).t : bt.end;
          const clampedEnd = Math.min(bt.end, rawTEnd);
          const minT1 = Math.min(bt.end, t0 + Q_HOLD_MIN_SEC);
          const t1 = Math.min(bt.end, Math.max(minT1, clampedEnd));
          if (t1 >= bt.end - 0.05) hasBeatEndStopSubCue = true;
        }
      }
      endSubCuePauseSec = roundLintSec(endSubCuePauseSec);

      const explicitPostSec = toFiniteNumber(beat?.holds?.postSec)
        ?? toFiniteNumber(beat?.audioHold)
        ?? toFiniteNumber(beat?.holdSec);
      const hasFullBeatCue = Boolean(
        !draft
        && beatCue
        && Number.isFinite(Number(beatCue.durSec))
        && Number(beatCue.durSec) > 0
        && Array.isArray(beatCue.clauses)
      );
      const effectivePostHoldSec = roundLintSec(
        (hasFullBeatCue && Number.isFinite(Number(beatCue.holdSec))) ? Number(beatCue.holdSec) : bt.holdSec
      );
      const effectiveLeadSec = roundLintSec(
        (hasFullBeatCue && Number.isFinite(Number(beatCue.leadSec))) ? Number(beatCue.leadSec) : bt.leadSec
      );

      // Exempt beats declaring a question/think/predict/compute stop (beat-level or beat-end subCue);
      // their Q_HOLD_MIN_SEC (3.5s+) holds are intentional learner thinking cards, not stacked silence.
      const isExempt = isLintQuestionStopBeat(beat) || hasBeatEndStopSubCue;

      flatBeats.push({
        bp,
        beatId,
        segs,
        hasSpeech,
        trailingPauseSec,
        trailingStartIdx,
        leadingPauseSec,
        endSubCuePauseSec,
        explicitPostSec,
        effectivePostHoldSec,
        effectiveLeadSec,
        isExempt,
      });
    }
  }

  for (let i = 0; i < flatBeats.length; i++) {
    const cur = flatBeats[i];
    const next = i + 1 < flatBeats.length ? flatBeats[i + 1] : null;

    if (!cur.isExempt) {
      const nextLeadSec = next ? next.effectiveLeadSec : 0;
      const nextLeadingPauseSec = next ? next.leadingPauseSec : 0;
      const boundaryTotalSec = roundLintSec(
        cur.trailingPauseSec + cur.endSubCuePauseSec + cur.effectivePostHoldSec + nextLeadSec + nextLeadingPauseSec
      );
      if (boundaryTotalSec > STACKED_PAUSE_CAP_SEC + 1e-6) {
        fails.push({
          rule: 'stacked-pause-cap',
          field: `${cur.bp}.stacked-pause-cap`,
          msg: `beat "${cur.beatId}" stacks ${boundaryTotalSec.toFixed(2)}s pause at beat boundary (trailing=${cur.trailingPauseSec.toFixed(2)}s + subCue=${cur.endSubCuePauseSec.toFixed(2)}s + hold=${cur.effectivePostHoldSec.toFixed(2)}s + nextLead=${nextLeadSec.toFixed(2)}s + nextLeading=${nextLeadingPauseSec.toFixed(2)}s > ${STACKED_PAUSE_CAP_SEC.toFixed(2)}s cap)`,
          fix: `keep stacked pauses at beat boundary <= ${STACKED_PAUSE_CAP_SEC.toFixed(2)}s (remove duplicate trailing [pause ...] or reduce holds.postSec / next leadSec)`,
        });
      }
    }

    // Also flag mid-beat consecutive stacked inline pause tags (> 2.0s) outside the trailing boundary group
    let runSum = 0;
    let runCount = 0;
    const flushMidRun = () => {
      if (runCount >= 2 && runSum > STACKED_PAUSE_CAP_SEC + 1e-6) {
        fails.push({
          rule: 'stacked-pause-cap',
          field: `${cur.bp}.narration.stacked-pause-cap`,
          msg: `beat "${cur.beatId}" stacks ${runCount} consecutive mid-beat [pause] tags totaling ${runSum.toFixed(2)}s (> ${STACKED_PAUSE_CAP_SEC.toFixed(2)}s cap)`,
          fix: `collapse consecutive mid-beat pause tags to a single pause <= ${STACKED_PAUSE_CAP_SEC.toFixed(2)}s`,
        });
      }
      runSum = 0;
      runCount = 0;
    };
    const midLimit = cur.hasSpeech ? cur.trailingStartIdx : 0;
    for (let si = 0; si < midLimit; si++) {
      const seg = cur.segs[si];
      if (isZeroWordSpeechSegment(seg)) continue;
      if (seg.kind === 'pause') {
        runSum += Number(seg.sec) || 0;
        runCount += 1;
      } else {
        flushMidRun();
      }
    }
    flushMidRun();
  }
}

const RAW_LATEX_LEAK_CMD_RE = /\\[A-Za-z]{2,}\s*\{/;
const LINT_WINDOWS_PATH_RE = /(?:[A-Za-z]:\\[^\s"'<>|{}()]+|(?<=^|[\s"'(])\\\\[A-Za-z0-9._-]+(?:\\[^\s"'<>|{}()]+)+|\b[A-Za-z0-9_.-]+(?:\\[A-Za-z0-9_.-]+)+\.[A-Za-z0-9]{1,6}\b)/g;

function maskLintFilePaths(str) {
  const raw = String(str ?? '');
  if (!raw.includes('\\')) return raw;
  return raw.replace(LINT_WINDOWS_PATH_RE, (m) => ' '.repeat(m.length));
}

function matchRawLatexLeakCmd(str) {
  const masked = maskLintFilePaths(str);
  const m = RAW_LATEX_LEAK_CMD_RE.exec(masked);
  return m ? m[0].trim() : null;
}

function stripBalancedLatexCommands(str) {
  let out = String(str ?? '');
  for (let pass = 0; pass < 4; pass++) {
    const next = out
      .replace(/\\[A-Za-z]+\s*\{[^{}]*\}/g, ' ')
      .replace(/\\[A-Za-z]+\b/g, ' ')
      .replace(/[_^]\s*\{[^{}]*\}/g, ' ')
      .replace(/[_^][A-Za-z0-9]+/g, ' ');
    if (next === out) break;
    out = next;
  }
  return out;
}

function hasProseMixedWithLatex(str) {
  if (!matchRawLatexLeakCmd(str)) return false;
  const leftover = stripBalancedLatexCommands(maskLintFilePaths(str));
  return /[A-Za-z]{2,}/.test(leftover);
}

function runRawLatexLeakCheck(episode, assetsInfo, numbers, epDir, draft, fails) {
  const seen = new Set();
  const reportLeak = (field, rawText, sourceLabel) => {
    const cmd = matchRawLatexLeakCmd(rawText);
    if (!cmd) return;
    const snip = String(rawText).replace(/\s+/g, ' ').trim().slice(0, 80);
    const dedupKey = `${field}::${cmd}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    fails.push({
      rule: 'raw-latex-leak',
      field,
      msg: `raw LaTeX command ${JSON.stringify(cmd)} leaks into non-math ${sourceLabel} ${JSON.stringify(snip)}`,
      fix: `move ${JSON.stringify(snip)} to a math-rendered field (S.math / def.math / S.tag(..., { math: true }) / provenance.tex) or render plain prose without raw TeX`,
    });
  };

  const checkStringField = (val, field, sourceLabel) => {
    if (typeof val !== 'string' || !val.trim()) return;
    const interp = isPlainObject(numbers) ? interpolateStageString(val, numbers) : val;
    reportLeak(field, interp, sourceLabel);
  };

  // 1. assets.js static non-math fields and dynamic draw() calls across beat/clause progression
  if (assetsInfo?.ok) {
    const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
    const hasBackslashInNumbers = isPlainObject(numbers) && JSON.stringify(numbers).includes('\\');
    const shouldSweepProbes = Boolean(
      typeof assetsInfo.probePart === 'function'
      && (hasBackslashInNumbers || (typeof assetsInfo.rawSrc === 'string' && (assetsInfo.rawSrc.includes('\\') || assetsInfo.rawSrc.includes('fromCharCode'))))
    );

    const checkChunkParts = (chunk, sceneProbePoints = null, sceneLabel = 'assets.parts') => {
      for (const [pid, def] of Object.entries(chunk?.parts || {})) {
        if (!isPlainObject(def)) continue;
        const pPrefix = `${sceneLabel}.${pid}`;
        for (const fk of ['text', 'title', 'subtitle', 'caption', 'rejectNote', 'rejectTag']) {
          checkStringField(def[fk], `${pPrefix}.${fk}`, `part "${pid}".${fk}`);
        }
        for (const fk of ['label', 'note']) {
          const v = def[fk];
          if (typeof v === 'string') checkStringField(v, `${pPrefix}.${fk}`, `part "${pid}".${fk}`);
          else if (isPlainObject(v)) checkStringField(v.text ?? v.str ?? v.value, `${pPrefix}.${fk}.text`, `part "${pid}".${fk}`);
        }
        if (def.tag != null) {
          if (typeof def.tag === 'string') checkStringField(def.tag, `${pPrefix}.tag`, `part "${pid}".tag`);
          else if (isPlainObject(def.tag) && def.tag.math !== true) {
            checkStringField(def.tag.text ?? def.tag.str ?? def.tag.value, `${pPrefix}.tag.text`, `part "${pid}".tag`);
          }
        }

        const inspectProbeCalls = (pInfo) => {
          if (!pInfo || !Array.isArray(pInfo.textCalls)) return;
          for (const call of pInfo.textCalls) {
            const txt = call?.text || call?.rawText || '';
            if (txt) reportLeak(`${pPrefix}.draw.${call.method || 'text'}`, txt, `S.${call.method || 'text'}()`);
          }
        };

        inspectProbeCalls(chunk?.partProbes?.[pid]);

        if (shouldSweepProbes && typeof def.draw === 'function') {
          const pts = sceneProbePoints || [
            { clauseIdx: 0, beatP: 0.1, speechP: 0.1, clauseP: 0.2, beatT: 0.3, clauseT: 0.2, beatId: 's01.a' },
            { clauseIdx: 0, beatP: 0.5, speechP: 0.5, clauseP: 0.5, beatT: 1.5, clauseT: 0.8, beatId: 's01.a' },
            { clauseIdx: 0, beatP: 0.9, speechP: 0.9, clauseP: 0.9, beatT: 3.2, clauseT: 1.5, beatId: 's01.a' },
            { clauseIdx: 1, beatP: 0.5, speechP: 0.5, clauseP: 0.5, beatT: 2.0, clauseT: 0.8, beatId: 's01.a' },
            { clauseIdx: 2, beatP: 0.85, speechP: 0.85, clauseP: 0.8, beatT: 3.5, clauseT: 1.4, beatId: 's01.a' },
          ];
          for (const pt of pts) {
            const pInfo = assetsInfo.probePart(def, {
              beat: { id: pt.beatId },
              clauseIdx: pt.clauseIdx,
              beatP: pt.beatP,
              speechP: pt.speechP,
              clauseP: pt.clauseP,
              beatT: pt.beatT,
              clauseT: pt.clauseT,
              live: 1,
            });
            inspectProbeCalls(pInfo);
          }
        }
      }
    };

    const defaultProbePts = [];
    let globalMaxClauses = 3;
    for (const sc of scenes) {
      if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
      for (const b of sc.beats) {
        if (!isPlainObject(b)) continue;
        const { clauseCount } = getBeatSpeechAndPauseCounts(b);
        if (clauseCount > globalMaxClauses) globalMaxClauses = clauseCount;
      }
    }
    globalMaxClauses = Math.min(12, Math.max(3, globalMaxClauses));
    for (const bpVal of [0.1, 0.5, 0.9]) {
      defaultProbePts.push({ clauseIdx: 0, beatP: bpVal, speechP: bpVal, clauseP: bpVal, beatT: bpVal * 4, clauseT: bpVal * 2, beatId: 's01.a' });
    }
    for (let ci = 1; ci < globalMaxClauses; ci++) {
      const bpVal = Math.min(0.95, Number(((ci + 0.5) / globalMaxClauses).toFixed(3)));
      defaultProbePts.push({ clauseIdx: ci, beatP: bpVal, speechP: bpVal, clauseP: 0.5, beatT: bpVal * 4, clauseT: 0.8, beatId: 's01.a' });
    }
    checkChunkParts(assetsInfo.global, defaultProbePts, 'assets.parts');

    for (const sc of scenes) {
      if (!isPlainObject(sc) || !sc.id || !assetsInfo.byScene?.[sc.id]) continue;
      if (!assetsInfo.explicitScenes?.has(sc.id)) continue;
      checkChunkParts(assetsInfo.byScene[sc.id], defaultProbePts, `assets.${sc.id}.parts`);
    }
  }

  // 2. episode.json non-math on-screen text fields
  if (isPlainObject(episode.meta)) {
    checkStringField(episode.meta.title, 'meta.title', 'episode title');
  }
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const sp = `scenes[${si}]`;
    checkStringField(sc.title, `${sp}.title`, 'scene title');

    const checkNonMathEventFields = (ev, evPath) => {
      if (!isPlainObject(ev)) return;
      for (const sk of ['think', 'predict', 'compute', 'stop']) {
        const sv = ev[sk];
        if (typeof sv === 'string') {
          checkStringField(sv, `${evPath}.${sk}`, `${sk} prompt`);
        } else if (isPlainObject(sv)) {
          checkStringField(sv.prompt, `${evPath}.${sk}.prompt`, `${sk} prompt`);
          checkStringField(sv.q, `${evPath}.${sk}.q`, `${sk} prompt`);
        }
      }
      for (const rk of ['rejectNote', 'rejectTag']) {
        checkStringField(ev[rk], `${evPath}.${rk}`, rk);
      }
      if (ev.rejected != null) {
        const rList = Array.isArray(ev.rejected) ? ev.rejected : [ev.rejected];
        rList.forEach((item, ri) => {
          if (!isPlainObject(item)) return;
          const rp = Array.isArray(ev.rejected) ? `${evPath}.rejected[${ri}]` : `${evPath}.rejected`;
          for (const nk of ['note', 'rejectNote', 'tag']) {
            checkStringField(item[nk], `${rp}.${nk}`, 'rejection note');
          }
        });
      }
      if (ev.provenance != null) {
        const pList = Array.isArray(ev.provenance) ? ev.provenance : [ev.provenance];
        pList.forEach((pr, pi) => {
          if (!isPlainObject(pr)) return;
          const pp = Array.isArray(ev.provenance) ? `${evPath}.provenance[${pi}]` : `${evPath}.provenance`;
          if (typeof pr.label === 'string' && pr.tex == null && hasProseMixedWithLatex(isPlainObject(numbers) ? interpolateStageString(pr.label, numbers) : pr.label)) {
            checkStringField(pr.label, `${pp}.label`, 'provenance label');
          }
          if (typeof pr.text === 'string' && pr.tex == null && hasProseMixedWithLatex(isPlainObject(numbers) ? interpolateStageString(pr.text, numbers) : pr.text)) {
            checkStringField(pr.text, `${pp}.text`, 'provenance text');
          }
          if (typeof pr.from === 'string' && pr.from.trim() && typeof pr.symbol === 'string' && pr.tex == null) {
            const symInterp = isPlainObject(numbers) ? interpolateStageString(pr.symbol, numbers) : pr.symbol;
            if (hasProseMixedWithLatex(symInterp)) {
              reportLeak(`${pp}.symbol`, symInterp, 'provenance symbol');
            }
          }
        });
      }
      if (Array.isArray(ev.cues)) {
        ev.cues.forEach((cueArr, ci) => {
          if (!Array.isArray(cueArr) || cueArr.length < 2) return;
          const verb = String(cueArr[0] || '').trim().toLowerCase();
          if (verb === 'math' || verb === 'eq') return;
          const cp = `${evPath}.cues[${ci}]`;
          for (let ai = 1; ai < cueArr.length; ai++) {
            const arg = cueArr[ai];
            if (typeof arg === 'string' && ai >= 2) {
              checkStringField(arg, `${cp}[${ai}]`, `cue ${verb} text`);
            } else if (isPlainObject(arg)) {
              for (const ck of ['text', 'label', 'note']) {
                if (typeof arg[ck] === 'string' && !arg.math) {
                  checkStringField(arg[ck], `${cp}[${ai}].${ck}`, `cue ${verb}.${ck}`);
                }
              }
            }
          }
        });
      }
    };

    const beats = Array.isArray(sc.beats) ? sc.beats : [];
    for (let bi = 0; bi < beats.length; bi++) {
      const beat = beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      for (const fk of ['title', 'subtitle', 'caption']) {
        checkStringField(beat[fk], `${bp}.${fk}`, `beat ${fk}`);
      }
      checkNonMathEventFields(beat, bp);
      if (Array.isArray(beat.subCues)) {
        beat.subCues.forEach((sub, sci) => checkNonMathEventFields(sub, `${bp}.subCues[${sci}]`));
      }
    }
  }

  // 3. captions.vtt when !draft
  if (!draft && epDir) {
    const vttPath = [path.join(epDir, 'out', 'captions.vtt'), path.join(epDir, 'captions.vtt')].find((p) => fs.existsSync(p));
    if (vttPath) {
      const vttCues = parseVttCues(fs.readFileSync(vttPath, 'utf8'));
      for (let ci = 0; ci < vttCues.length; ci++) {
        if (vttCues[ci]?.text) {
          reportLeak(`captions.vtt[${ci}]`, vttCues[ci].text, 'captions.vtt');
        }
      }
    }
  }
}

function runMultiLitSentenceCheck(episode, cues, pointPauseSec, fails) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  let cursorSec = 0;
  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      const clauseBuckets = new Map();
      const events = [{ fieldPath: bp, atSpec: undefined, leadAdvance: undefined, ev: beat }];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        events.push({
          fieldPath: `${bp}.subCues[${sci}]`,
          atSpec: sub.at,
          leadAdvance: sub.leadAdvance,
          ev: sub,
        });
      }

      for (const item of events) {
        const fEv = extractAuthoredFocusAndTwins(item.ev);
        if (!fEv.hasFocus || fEv.isRelease) continue;

        const undeclared = fEv.targets.filter((k) => !fEv.declaredTwins.has(k));
        let flaggedSingle = false;
        if (undeclared.length > 1) {
          flaggedSingle = true;
          fails.push({
            rule: 'multi-lit-sentence',
            field: `${item.fieldPath}.multi-lit-sentence`,
            msg: `beat "${beatId}" (${item.fieldPath}) lights ${undeclared.length} undeclared focus keys in one sentence (${undeclared.join(', ')}; limit 1 unless declared in twins)`,
            fix: `observed ${undeclared.length} keys (${undeclared.join(', ')}) vs limit 1 per sentence: split into separate [pause point] subCues lighting 1 key each, or declare partners in twins: [${undeclared.slice(1).map((k) => JSON.stringify(k)).join(', ')}]`,
          });
        }

        if (fEv.targets.length > 0) {
          const bucket = resolveLintClauseBucket(item.atSpec, bt, item.leadAdvance);
          if (!clauseBuckets.has(bucket)) clauseBuckets.set(bucket, []);
          clauseBuckets.get(bucket).push({ fieldPath: item.fieldPath, fEv, undeclared, flaggedSingle });
        }
      }

      for (const [bucket, entries] of clauseBuckets.entries()) {
        if (entries.length < 2 || entries.some((e) => e.flaggedSingle)) continue;
        const combinedUndeclared = [];
        for (const e of entries) {
          for (const t of e.undeclared) {
            if (!combinedUndeclared.includes(t)) combinedUndeclared.push(t);
          }
        }
        if (combinedUndeclared.length > 1) {
          const lastEntry = entries[entries.length - 1];
          fails.push({
            rule: 'multi-lit-sentence',
            field: `${lastEntry.fieldPath}.multi-lit-sentence`,
            msg: `beat "${beatId}" lights ${combinedUndeclared.length} undeclared focus keys at resolved clause "${bucket}" across stacked cues (${combinedUndeclared.join(', ')}; limit 1 unless declared in twins)`,
            fix: `observed ${combinedUndeclared.length} keys (${combinedUndeclared.join(', ')}) at "${bucket}" vs limit 1 per sentence: move the second key to another clause/[pause point] or declare partners in twins: [${combinedUndeclared.slice(1).map((k) => JSON.stringify(k)).join(', ')}]`,
          });
        }
      }
    }
  }
}

const PAUSE_BREATH_TAG_RE = /\[\s*pause\s+breath\s*\]/gi;

function runBreathMidBeatCheck(episode, warns) {
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const narrStr = collectBeatNarrationText(beat);
      if (!narrStr) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const matches = [...narrStr.matchAll(PAUSE_BREATH_TAG_RE)];
      if (matches.length === 0) continue;
      if (matches.length > 1) {
        warns.push({
          rule: 'breath-mid-beat',
          field: `${bp}.narration`,
          msg: `beat "${beatId}" has ${matches.length} [pause breath] tags (limit <= 1 per beat, at beat end only)`,
          fix: `observed ${matches.length} [pause breath] tags (limit <= 1 at beat end): replace mid-beat [pause breath] with [pause point] or split into two beats`,
        });
        continue;
      }
      const m = matches[0];
      const tail = narrStr.slice(m.index + m[0].length);
      if (!/^[\p{P}\s]*$/u.test(tail)) {
        warns.push({
          rule: 'breath-mid-beat',
          field: `${bp}.narration`,
          msg: `beat "${beatId}" places [pause breath] mid-beat before remaining text (limit: beat-end only, <= 1 per beat)`,
          fix: `observed mid-beat [pause breath] (limit: beat-end only): move [pause breath] to the end and use [pause point] mid-beat, or split into two beats`,
        });
      }
    }
  }
}

function lintSetsDiffer(a, b) {
  if (a.size !== b.size) return true;
  for (const v of a) if (!b.has(v)) return true;
  return false;
}

function buildStaticCheckCamSig(ev, evPath, shot, currentCamSig) {
  if (shot && !shot.invalid) {
    const isExplicitWide = buildLintShotCameraSpec(shot, null) === 'wide';
    const noExplicitCam = [shot.frame, shot.camera, shot.cam, shot.zoom].every((v) => v == null || v === false);
    if (shot.verb === 'back' || isExplicitWide || ((shot.verb === 'center' || shot.verb === 'cut') && noExplicitCam)) {
      return { sig: 'wide', holdAcrossBeats: false, holdAcrossScenes: false };
    }
    const pushes = extractCameraPushesFromEvent(ev, evPath);
    if (pushes.length > 0) {
      const p = pushes[pushes.length - 1];
      return {
        sig: JSON.stringify({
          target: p.target || null,
          box: p.box || null,
          zoom: toFiniteNumber(p.camOpts?.zoom),
          scale: toFiniteNumber(p.camOpts?.scale),
          preset: p.camOpts?.preset || null,
        }),
        holdAcrossBeats: shot.verb === 'lean' ? shot.holdAcrossBeats !== false : Boolean(shot.holdAcrossBeats),
        holdAcrossScenes: Boolean(shot.holdAcrossScenes),
      };
    }
    return { sig: currentCamSig, holdAcrossBeats: null, holdAcrossScenes: null };
  }
  const mainCam = getEffectiveNonShotCameraSpec(ev, evPath).spec;
  if (mainCam === 'wide' || mainCam === '*' || (isPlainObject(mainCam) && mainCam.wide)
    || ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true)) {
    return { sig: 'wide', holdAcrossBeats: false, holdAcrossScenes: false };
  }
  const pushes = extractCameraPushesFromEvent(ev, evPath);
  if (pushes.length > 0) {
    const p = pushes[pushes.length - 1];
    return {
      sig: JSON.stringify({
        target: p.target || null,
        box: p.box || null,
        zoom: toFiniteNumber(p.camOpts?.zoom),
        scale: toFiniteNumber(p.camOpts?.scale),
        preset: p.camOpts?.preset || null,
      }),
      holdAcrossBeats: Boolean(p.camOpts?.holdAcrossBeats),
      holdAcrossScenes: Boolean(p.camOpts?.holdAcrossScenes),
    };
  }
  return { sig: currentCamSig, holdAcrossBeats: null, holdAcrossScenes: null };
}

function hasEffectiveProvenanceSpec(prov) {
  const list = Array.isArray(prov) ? prov : (prov != null ? [prov] : []);
  return list.some((item) => isPlainObject(item) && (
    (typeof item.from === 'string' && item.from.trim())
    || item.symbol != null
    || item.value != null
    || item.tex != null
    || item.text != null
  ));
}

function isEffectiveCueEntry(raw) {
  if (!Array.isArray(raw) || raw.length < 2) return false;
  const verb = String(raw[0] || '').trim().toLowerCase();
  if (!verb) return false;
  const last = raw[raw.length - 1];
  const hasOpts = raw.length >= 3 && isPlainObject(last);
  const opts = hasOpts ? last : {};
  const posEnd = hasOpts ? raw.length - 1 : raw.length;
  if (verb === 'scale') {
    const rawK = opts.k !== undefined ? opts.k : (posEnd >= 3 ? raw[2] : undefined);
    const k = toFiniteNumber(rawK) ?? 1.2;
    return Math.abs(k - 1) > 1e-4;
  }
  if (verb === 'fade') {
    const rawTo = opts.to !== undefined ? opts.to : (posEnd >= 3 ? raw[2] : undefined);
    const to = toFiniteNumber(rawTo);
    if (to != null && Math.abs(to - 1) <= 1e-4) return false;
    return true;
  }
  return true;
}

function hasEffectiveCuesList(cuesArr) {
  return Array.isArray(cuesArr) && cuesArr.some((raw) => isEffectiveCueEntry(raw));
}

function runStaticLongBeatCheck(episode, cues, pointPauseSec, numbers, warns) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const active = new Set();
  const docked = new Set();
  const centered = new Set();
  const landmarks = new Set();
  const semStateByPart = new Map();
  const cutawayStack = [];
  const pendingTransitions = [];
  let focusSig = '';
  let camSig = 'wide';
  let camHoldAcrossBeats = false;
  let camHoldAcrossScenes = false;
  let cursorSec = 0;

  const scheduleTransition = (t, run) => {
    pendingTransitions.push({ t: roundLintSec(t), run });
    pendingTransitions.sort((a, b) => a.t - b.t);
  };
  const flushPendingTransitions = (upToT) => {
    while (pendingTransitions.length && (upToT == null || pendingTransitions[0].t <= upToT + 1e-6)) {
      pendingTransitions.shift().run();
    }
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    if (si > 0 && !camHoldAcrossScenes) {
      camSig = 'wide';
      camHoldAcrossBeats = false;
      camHoldAcrossScenes = false;
      centered.clear();
    }
    for (const id of toList(sc.initialParts)) {
      active.add(id);
      docked.delete(id);
    }

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec, numbers });
      cursorSec = bt.end;

      flushPendingTransitions(bt.start);
      if (bi > 0 && !camHoldAcrossBeats) {
        camSig = 'wide';
        camHoldAcrossBeats = false;
        camHoldAcrossScenes = false;
      }

      const spokenClauses = getSpokenTimingClauses(bt);
      const clauseCount = spokenClauses.length;
      const spokenIdxByClauseIndex = new Map(spokenClauses.map((cl, idx) => [cl.index, idx]));
      const activeClauses = new Set();

      const events = [{ order: 0, t: bt.start, ev: beat, evPath: bp, isBeat: true, sub: null }];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
        events.push({ order: sci + 1, t, ev: sub, evPath: `${bp}.subCues[${sci}]`, isBeat: false, sub });
      }
      events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      for (const item of events) {
        const { ev, evPath, t, isBeat, sub } = item;
        flushPendingTransitions(t);

        const prevActive = new Set(active);
        const prevDocked = new Set(docked);
        const prevCentered = new Set(centered);
        const prevFocusSig = focusSig;
        const prevCamSig = camSig;
        let scheduledNewPart = false;
        let otherChanged = false;

        if (Array.isArray(ev.landmarks)) {
          for (const lm of ev.landmarks) landmarks.add(String(lm));
        }
        const rejIds = new Set();
        collectRejectedPartIds(ev.rejected, rejIds);
        for (const rId of rejIds) {
          if (semStateByPart.get(rId) !== 'rejected') {
            semStateByPart.set(rId, 'rejected');
            otherChanged = true;
          }
        }
        for (const cId of toList(ev.chosen)) {
          if (semStateByPart.get(cId) !== 'chosen') {
            semStateByPart.set(cId, 'chosen');
            otherChanged = true;
          }
        }
        for (const sId of toList(ev.settled)) {
          const prevSem = semStateByPart.get(sId);
          if (prevSem !== 'settled') {
            semStateByPart.set(sId, 'settled');
            // settled changes the render only when it clears rejected, chosen or unknown
            if (prevSem != null) otherChanged = true;
          }
        }

        const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
        const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
        let cutHandledFocus = false;

        if (isStructuralShot) {
          if (shot.verb === 'center') {
            const rawTarget = shot.target ?? shot.part ?? shot.to ?? shot.show ?? extractFocusEvent(ev).targets[0];
            const ids = extractPartIds(rawTarget);
            const revIds = toList(ev.reveal);
            const keepSet = new Set([...ids, ...revIds]);
            if (ids.length > 0 && shot.retireOthers !== false) {
              for (const cur of Array.from(active)) {
                if (!keepSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) {
                  active.delete(cur);
                  docked.delete(cur);
                  centered.delete(cur);
                }
              }
            }
            const shouldCenter = ids.length === 1 && shot.center !== false;
            if (shouldCenter) {
              for (const curC of Array.from(centered)) {
                if (!ids.includes(curC)) centered.delete(curC);
              }
              centered.add(ids[0]);
            } else {
              for (const id of ids) centered.delete(id);
            }
            for (const id of keepSet) { active.add(id); docked.delete(id); }
            const fCenter = extractAuthoredFocusAndTwins(ev);
            if (!fCenter.hasFocus && focusSig) {
              const activeTargets = focusSig.split(';')[0].split('|').filter(Boolean);
              const keepPartSet = new Set(ids);
              const stale = activeTargets.some((ft) => {
                const parsed = parseFocusTarget(ft);
                return parsed.kind !== 'part' || !parsed.partId || !keepPartSet.has(parsed.partId);
              });
              if (stale) focusSig = '';
            }
          } else {
            const inIds = extractPartIds(shot.to ?? shot.target ?? shot.part ?? shot.show);
            const revIds = toList(ev.reveal);
            const keepSet = new Set([...inIds, ...revIds]);
            const cutDur = toFiniteNumber(shot.dur);
            const rDur = toFiniteNumber(shot.retireDur) ?? cutDur ?? 0.25;
            const bDur = toFiniteNumber(shot.breathSec) ?? (cutDur != null ? 0 : 0.08);
            const outIds = [];
            if (inIds.length > 0 && shot.retireOthers !== false) {
              for (const cur of Array.from(active)) {
                if (!keepSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) {
                  outIds.push(cur);
                }
              }
              for (const id of outIds) {
                active.delete(id);
                docked.delete(id);
                centered.delete(id);
              }
            }
            if (inIds.length > 0) centered.clear();
            const enterAt = roundLintSec(t + (outIds.length ? rDur + bDur : 0));
            const enteredCutIds = inIds.filter((id) => !active.has(id) && !landmarks.has(id) && !docked.has(id));
            if (enterAt <= t + 1e-6) {
              for (const id of keepSet) { active.add(id); docked.delete(id); }
            } else if (keepSet.size > 0) {
              if ([...keepSet].some((id) => !active.has(id) || docked.has(id))) scheduledNewPart = true;
              scheduleTransition(enterAt, () => {
                for (const id of keepSet) { active.add(id); docked.delete(id); }
              });
            }
            const fCut = extractAuthoredFocusAndTwins(ev);
            if (!fCut.hasFocus && inIds.length > 0 && focusSig) {
              focusSig = '';
              cutHandledFocus = true;
            }
            const cutReturnAt = shot.returnAt ?? (isPlainObject(shot.camera) ? shot.camera.returnAt : null);
            if (cutReturnAt != null && (inIds.length > 0 || fCut.hasFocus)) {
              let retT = resolveLintCueTime(cutReturnAt, bt, 0).t;
              if (retT >= bt.end && (outIds.length || enteredCutIds.length)) {
                retT = Math.min(bt.end - 0.0001, Math.max(enterAt + 0.0001, bt.end - 0.05));
              }
              if (retT > enterAt + 1e-6) {
                scheduleTransition(retT, () => {
                  for (const id of enteredCutIds) { active.delete(id); docked.delete(id); }
                  for (const id of outIds) { active.add(id); docked.delete(id); }
                });
              }
            }
          }
        } else {
          if (isPlainObject(ev.replace)) {
            const outIds = toList(ev.replace.out);
            const inIds = toList(ev.replace.in);
            for (const outId of outIds) { active.delete(outId); docked.delete(outId); centered.delete(outId); }
            const rDur = Math.max(0, toFiniteNumber(ev.replace.retireDur) ?? RUNTIME_PACING_DEFAULTS.retireDurSec);
            const bDur = Math.max(0, toFiniteNumber(ev.replace.breathSec) ?? RUNTIME_PACING_DEFAULTS.breathSec);
            const enterAt = roundLintSec(t + (outIds.length ? rDur + bDur : 0));
            for (const inId of inIds) {
              if (enterAt <= t + 1e-6) { active.add(inId); docked.delete(inId); }
              else {
                if (!active.has(inId) || docked.has(inId)) scheduledNewPart = true;
                scheduleTransition(enterAt, () => { active.add(inId); docked.delete(inId); });
              }
            }
          }
          if (ev.solo) {
            const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
            const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
            const soloSet = new Set(soloIds);
            if (soloIds.length > 0) {
              for (const cur of Array.from(active)) {
                if (!soloSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) {
                  active.delete(cur);
                  centered.delete(cur);
                }
              }
              for (const id of soloIds) { active.add(id); docked.delete(id); centered.delete(id); }
            }
          }
          if (ev.cutaway) {
            const isReturn = ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true);
            if (isReturn) {
              const popped = cutawayStack.pop();
              if (popped) {
                for (const id of popped.to) { active.delete(id); docked.delete(id); centered.delete(id); }
                for (const id of popped.saved) { active.add(id); docked.delete(id); }
              }
            } else {
              const cw = isPlainObject(ev.cutaway) ? ev.cutaway : { to: ev.cutaway };
              const toIds = toList(cw.to || cw.parts || cw.target || cw.in);
              const toSet = new Set(toIds);
              const dockSet = new Set(toList(cw.dock));
              const outIds = cw.from
                ? toList(cw.from).filter((id) => !toSet.has(id))
                : Array.from(active).filter((id) => !toSet.has(id) && !landmarks.has(id) && !docked.has(id));
              for (const id of outIds) {
                centered.delete(id);
                if (dockSet.has(id)) { active.add(id); docked.add(id); }
                else { active.delete(id); docked.delete(id); }
              }
              for (const id of toIds) { active.add(id); docked.delete(id); centered.delete(id); }
              if (cw.returnAt == null) cutawayStack.push({ saved: outIds, to: toIds });
              else {
                const retT = resolveLintCueTime(cw.returnAt, bt, 0).t;
                if (retT > t + 1e-6) {
                  scheduleTransition(retT, () => {
                    for (const id of toIds) { active.delete(id); docked.delete(id); }
                    for (const id of outIds) { active.add(id); docked.delete(id); }
                  });
                }
              }
            }
          }
          for (const cfgKey of ['contrast', 'split']) {
            if (!ev[cfgKey]) continue;
            const cfg = isPlainObject(ev[cfgKey]) ? ev[cfgKey] : { parts: toList(ev[cfgKey]) };
            const pIds = [];
            if (cfg.left) pIds.push(String(cfg.left));
            if (cfg.right) pIds.push(String(cfg.right));
            for (const id of toList(cfg.parts)) if (!pIds.includes(id)) pIds.push(id);
            const pairIds = pIds.slice(0, 2);
            const pairSet = new Set(pairIds);
            if (pairIds.length > 0 && cfg.retireOthers !== false) {
              for (const cur of Array.from(active)) {
                if (!pairSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) {
                  active.delete(cur);
                  centered.delete(cur);
                }
              }
            }
            for (const id of pairIds) { active.add(id); docked.delete(id); centered.delete(id); }
          }
          const revealSrc = isBeat ? (ev.reveal ?? ev.show) : ev.reveal;
          for (const id of [...toList(revealSrc), ...toList(ev.unknown)]) {
            active.add(id);
            docked.delete(id);
          }
        }
        for (const rId of toList(ev.retire)) { active.delete(rId); docked.delete(rId); centered.delete(rId); }
        if (ev.dockChip) {
          const list = Array.isArray(ev.dockChip) ? ev.dockChip : [ev.dockChip];
          for (const entry of list) {
            const id = isPlainObject(entry) ? String(entry.id || entry.part || '') : String(entry || '');
            if (id) { active.add(id); docked.add(id); centered.delete(id); }
          }
        }

        if (!cutHandledFocus) {
          const fEv = extractAuthoredFocusAndTwins(ev);
          if (fEv.isRelease) {
            focusSig = '';
          } else if (fEv.hasFocus) {
            const effTargets = dedupStringList([...fEv.targets, ...fEv.declaredTwins]).sort();
            const spotDim = extractEventSpotDim(ev);
            focusSig = effTargets.length ? `${effTargets.join('|')};dim=${spotDim ?? ''}` : '';
          }
        }

        const camNext = buildStaticCheckCamSig(ev, evPath, shot, camSig);
        camSig = camNext.sig;
        if (camNext.holdAcrossBeats != null) camHoldAcrossBeats = camNext.holdAcrossBeats;
        if (camNext.holdAcrossScenes != null) camHoldAcrossScenes = camNext.holdAcrossScenes;

        if (hasEffectiveProvenanceSpec(ev.provenance)) otherChanged = true;
        if (hasEffectiveCuesList(ev.cues)) otherChanged = true;
        if (!isBeat && (ev.think || ev.predict || ev.compute || isThinkStopToken(ev.stop))) otherChanged = true;

        const changed = lintSetsDiffer(prevActive, active)
          || lintSetsDiffer(prevDocked, docked)
          || lintSetsDiffer(prevCentered, centered)
          || scheduledNewPart
          || focusSig !== prevFocusSig
          || camSig !== prevCamSig
          || otherChanged;

        if (isBeat || !changed || clauseCount < 3) continue;
        const bucket = resolveLintClauseBucket(sub.at, bt, sub.leadAdvance);
        const mCl = /^clause:(\d+)$/.exec(bucket);
        if (mCl) {
          const rawIdx = Number(mCl[1]);
          if (spokenIdxByClauseIndex.has(rawIdx)) {
            activeClauses.add(spokenIdxByClauseIndex.get(rawIdx));
          }
          continue;
        }
        const adv = sub.leadAdvance != null ? Number(sub.leadAdvance) : RUNTIME_PACING_DEFAULTS.attentionLeadSec;
        let matched = false;
        for (let i = 0; i < spokenClauses.length; i++) {
          const cl = spokenClauses[i];
          if (t > cl.start - adv - 1e-4 && t < cl.end - 1e-4) {
            activeClauses.add(i);
            matched = true;
            break;
          }
        }
        if (!matched) {
          for (let i = 0; i < spokenClauses.length; i++) {
            if (spokenClauses[i].start >= t - 1e-4) {
              activeClauses.add(i);
              break;
            }
          }
        }
      }

      flushPendingTransitions(bt.end);
      if (clauseCount < 3) continue;
      const minActive = Math.ceil(clauseCount / 2);
      if (activeClauses.size < minActive) {
        warns.push({
          rule: 'static-long-beat',
          field: `${bp}.subCues`,
          msg: `beat "${beatId}" has ${clauseCount} speech clauses but subCues change focus/shot/reveal on only ${activeClauses.size} distinct clause(s) (min ${minActive} = ceil(${clauseCount}/2))`,
          fix: `observed ${activeClauses.size}/${clauseCount} active clauses (limit >= ${minActive}): add subCues changing focus/shot/reveal on at least ${minActive} distinct clause:i slots`,
        });
      }
    }
  }
}

const MULTI_IDEA_COMMON_EMPHASIS = new Set([
  'not', 'only', 'never', 'always', 'why', 'how', 'what', 'when', 'where', 'who',
  'very', 'both', 'all', 'none', 'no', 'yes', 'first', 'second', 'third', 'last',
  'next', 'every', 'each', 'most', 'more', 'less', 'same', 'different', 'just', 'now',
  'here', 'there', 'this', 'that', 'these', 'those', 'actually', 'really', 'instead',
  'before', 'after', 'exactly', 'twice', 'half', 'double', 'zero', 'one', 'two',
  'three', 'four', 'five', 'true', 'false', 'left', 'right', 'up', 'down', 'much',
  'many', 'still', 'even', 'ever', 'either', 'neither', 'yet', 'so', 'then', 'because',
  'fixed', 'constant', 'total', 'overall', 'whole', 'inside', 'outside',
]);
const MULTI_IDEA_CLAUSE_STOP = new Set([
  'which', 'that', 'who', 'where', 'when', 'while', 'because', 'since', 'so',
  'and', 'or', 'but', 'meaning', 'means', 'just', 'simply', 'with', 'from', 'for',
  'to', 'in', 'on', 'at', 'by', 'as', 'if', 'then', 'than', 'not', 'is', 'are',
  'was', 'were', 'tells', 'shows', 'lets', 'measuring',
]);
const MULTI_IDEA_GENERIC_NOUNS = new Set([
  'thing', 'things', 'part', 'parts', 'number', 'numbers', 'value', 'values',
  'step', 'steps', 'way', 'ways', 'one', 'two', 'zero', 'half', 'result', 'results',
  'answer', 'answers', 'idea', 'ideas', 'point', 'points', 'case', 'cases', 'side',
  'sides', 'end', 'ends', 'lot', 'bit', 'piece', 'pieces', 'amount', 'amounts',
  'group', 'groups', 'score', 'scores', 'person', 'people', 'place', 'places', 'time', 'times',
]);
const MULTI_IDEA_PERSON_SUBJECTS = new Set([
  'he', 'she', 'they', 'i', 'we', 'you', 'who', 'someone', 'anyone', 'everyone', 'nobody',
  'person', 'people', 'patient', 'patients', 'student', 'students', 'doctor', 'friend',
  'child', 'man', 'woman', 'boy', 'girl', 'player', 'character', 'user', 'speaker', 'author',
  'cat', 'cats', 'dog', 'dogs', 'pet', 'pets', 'bird', 'birds', 'horse', 'horses',
  'mouse', 'mice', 'rabbit', 'rabbits', 'fish', 'bear', 'wolf', 'fox', 'monkey', 'animal', 'animals',
  'kid', 'kids', 'baby', 'teacher', 'nurse', 'boss', 'driver', 'neighbor', 'guest',
  'customer', 'client', 'hero', 'villain', 'town', 'city', 'village', 'street', 'cafe', 'shop', 'store',
  'company', 'team',
]);

function normalizeCandidateTerm(raw, { fromBold = false, fromDeclared = false, hasArticle = false, isDefinitional = false } = {}) {
  const s = String(raw || '')
    .replace(/^[\s"'“”‘’()[\].,;:!?*_]+|[\s"'“”‘’()[\].,;:!?*_]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  if (fromDeclared) {
    const stripped = s.replace(/^(?:a|an|the)\s+/i, '').trim() || s;
    return { label: stripped, key: stripped.toLowerCase() };
  }
  if (fromBold) {
    const stripped = s.replace(/^(?:a|an|the|our|this|that)\s+/i, '').trim() || s;
    if (!stripped || /^\d+(?:[.,]\d+)?%?$/.test(stripped)) return null;
    const words = stripped.split(' ').filter(Boolean);
    const lowTerm = stripped.toLowerCase();
    if (words.every((w) => MULTI_IDEA_COMMON_EMPHASIS.has(w.toLowerCase()))) return null;
    if (words.length === 1 && MULTI_IDEA_GENERIC_NOUNS.has(lowTerm)) return null;
    if (words.length === 1 && MULTI_IDEA_CLAUSE_STOP.has(lowTerm) && stripped === lowTerm) return null;
    return { label: stripped, key: lowTerm };
  }
  const stripped = s.replace(/^(?:a|an|the|our|this|that)\s+/i, '').trim();
  const rawWords = stripped.split(/\s+/).filter(Boolean);
  const kept = [];
  for (let i = 0; i < rawWords.length; i++) {
    const clean = rawWords[i].replace(/^[^\p{L}\p{N}-]+|[^\p{L}\p{N}-]+$/gu, '');
    if (!clean) break;
    const low = clean.toLowerCase();
    if (i > 0 && MULTI_IDEA_CLAUSE_STOP.has(low) && !(low === 'of' && i + 1 < rawWords.length)) {
      break;
    }
    kept.push(clean);
    if (kept.length >= 4) break;
  }
  while (kept.length > 0 && MULTI_IDEA_CLAUSE_STOP.has(kept[kept.length - 1].toLowerCase())) {
    kept.pop();
  }
  if (kept.length === 0 || kept.length > 4) return null;
  const term = kept.join(' ');
  const lowTerm = term.toLowerCase();
  if (/^\d+(?:[.,]\d+)?%?$/.test(term)) return null;
  if (kept.every((w) => MULTI_IDEA_COMMON_EMPHASIS.has(w.toLowerCase()))) return null;
  if (kept.length === 1 && MULTI_IDEA_GENERIC_NOUNS.has(lowTerm)) return null;
  if (!hasArticle && kept.length === 1 && /^[A-Z][a-z]+$/.test(term)) return null;
  if (term.length < 2) return null;
  if (term.length === 2 && !/[A-Z0-9]/.test(term)) return null;
  if (!hasArticle && !isDefinitional) {
    const isTechShape = /[-0-9]/.test(term) || /[a-z][A-Z]/.test(term) || /^[A-Z]{2,}$/.test(term);
    const isTitleName = kept.every((w) => /^[A-Z][a-z]+$/.test(w));
    if (kept.length === 1 && !isTechShape) return null;
    if (kept.length >= 2 && isTitleName) return null;
  }
  return { label: term, key: lowTerm };
}

function runMultiIdeaBeatCheck(episode, warns) {
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const seenTerms = new Set();
  const spokenTermSpecs = [
    {
      re: /(?:^|[.!?;]\s+|\b([a-z0-9-]+)\s+)(?:is|are|'s)\s+called\s+(?:(a|an|the)\s+)?([^.,;!?\n]{2,55})/gi,
      subjIdx: 1,
      artIdx: 2,
      termIdx: 3,
      isDefinitional: false,
    },
    {
      re: /,\s*called\s+(?:(a|an|the)\s+)?([^.,;!?\n]{2,55})/gi,
      subjIdx: null,
      artIdx: 1,
      termIdx: 2,
      isDefinitional: false,
    },
    {
      re: /\b(?:is|are|'s)\s+(?:known\s+as|termed|defined\s+as)\s+(?:(a|an|the)\s+)?([^.,;!?\n]{2,55})/gi,
      subjIdx: null,
      artIdx: 1,
      termIdx: 2,
      isDefinitional: true,
    },
    {
      re: /\b(?:which\s+)?we\s+(?:call|name)\s+(?:(?:this|that|it|them)(?:\s+[a-z-]+)?)\s+(?:(a|an|the)\s+)?([^.,;!?\n]{2,55})/gi,
      subjIdx: null,
      artIdx: 1,
      termIdx: 2,
      isDefinitional: false,
    },
  ];
  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const narrStr = collectBeatNarrationText(beat);
      const plain = stripPauseTags(narrStr)
        .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
        .replace(/(?<![A-Za-z0-9_])__([^_\n]+?)__(?![A-Za-z0-9_])/g, '$1');
      const beatNewTerms = [];
      const beatSeenKeys = new Set();

      const addTerm = (raw, opts) => {
        const norm = normalizeCandidateTerm(raw, opts);
        if (!norm) return;
        if (seenTerms.has(norm.key) || beatSeenKeys.has(norm.key)) return;
        beatSeenKeys.add(norm.key);
        seenTerms.add(norm.key);
        beatNewTerms.push(norm.label);
      };

      for (const fieldKey of ['newTerms', 'terms', 'concepts']) {
        for (const item of toList(beat[fieldKey])) addTerm(item, { fromDeclared: true });
      }
      if (typeof beat.concept === 'string' && /[,;]/.test(beat.concept)) {
        for (const item of beat.concept.split(/[,;]/)) addTerm(item, { fromDeclared: true });
      }
      for (const m of narrStr.matchAll(/\*\*([^*\n]+?)\*\*|(?<![A-Za-z0-9_])__([^_\n]+?)__(?![A-Za-z0-9_])/g)) {
        addTerm(m[1] || m[2], { fromBold: true });
      }
      for (const spec of spokenTermSpecs) {
        for (const m of plain.matchAll(spec.re)) {
          if (spec.subjIdx != null && m[spec.subjIdx]) {
            if (MULTI_IDEA_PERSON_SUBJECTS.has(m[spec.subjIdx].toLowerCase())) continue;
          }
          addTerm(m[spec.termIdx], {
            fromBold: false,
            hasArticle: Boolean(m[spec.artIdx]),
            isDefinitional: Boolean(spec.isDefinitional),
          });
        }
      }

      if (beatNewTerms.length >= 2) {
        warns.push({
          rule: 'multi-idea-beat',
          field: `${bp}.narration`,
          msg: `beat "${beatId}" introduces ${beatNewTerms.length} new terms (${beatNewTerms.join(', ')}; limit <= 1 new idea/term per beat)`,
          fix: `observed ${beatNewTerms.length} new terms (${beatNewTerms.join(', ')}) vs limit <= 1 per beat: split into two beats so each new concept gets its own beat`,
        });
      }
    }
  }
}

function isThinkStopToken(val) {
  return val === true || val === 'think' || val === 'predict' || val === 'compute';
}

function getDirectStopObj(container) {
  if (!isPlainObject(container)) return null;
  for (const k of ['think', 'predict', 'compute']) {
    if (isPlainObject(container[k])) return { kind: k, obj: container[k] };
  }
  return null;
}

function interpolateStageString(str, numbers) {
  if (typeof str !== 'string' || !isPlainObject(numbers) || str.indexOf('{') === -1) return str;
  let out = str.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (full, pathKey, offset, whole) => {
    const res = resolveNumberPath(numbers, pathKey);
    if (!res.found || res.value === undefined) return full;
    const formatted = formatLintInterpVal(res.value);
    const before = whole.slice(0, offset);
    if (/\\(?:focus\s*\{[^}]*\}|lv|frac|dfrac|tfrac|sqrt|text|mathrm|mathbf|ca|cb|cc|cd|mu)\s*$/.test(before)) {
      return `{${formatted}}`;
    }
    return formatted;
  });
  out = out.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (full, pathKey, offset, whole) => {
    const before = whole.slice(0, offset);
    if (/\\[A-Za-z]+\s*$/.test(before)) return full;
    const res = resolveNumberPath(numbers, pathKey);
    return !res.found || res.value === undefined ? full : formatLintInterpVal(res.value);
  });
  return out;
}

function resolveLintBeatStop(beat, bp, numbers) {
  if (!beat) return null;
  const rawStop = typeof beat.stop === 'string' ? beat.stop.trim().toLowerCase() : '';
  const hasStopFlag = Boolean(rawStop || isPlainObject(beat.stop) || beat.stop === true);
  const hasStop = Boolean(beat.think || beat.predict || beat.compute || hasStopFlag);
  if (!hasStop) return null;
  const isCompute = Boolean(beat.compute || rawStop === 'compute');
  const kind = isCompute ? 'compute' : ((beat.predict || rawStop === 'predict') ? 'predict' : 'think');
  let cfg = {};
  let cfgKey = null;
  for (const k of ['think', 'predict', 'compute', 'stop']) {
    if (isPlainObject(beat[k])) {
      cfg = beat[k];
      cfgKey = k;
      break;
    }
  }
  const candidates = [
    [cfg.prompt, cfgKey ? `${bp}.${cfgKey}.prompt` : `${bp}.prompt`],
    [cfg.q, cfgKey ? `${bp}.${cfgKey}.q` : `${bp}.q`],
    [typeof beat.think === 'string' ? beat.think : '', `${bp}.think`],
    [typeof beat.predict === 'string' ? beat.predict : '', `${bp}.predict`],
    [typeof beat.compute === 'string' ? beat.compute : '', `${bp}.compute`],
  ];
  let rawPrompt = null;
  let promptField = cfgKey ? `${bp}.${cfgKey}` : `${bp}.${kind}`;
  for (const [cand, field] of candidates) {
    if (typeof cand === 'string' && cand.trim().length > 0) {
      rawPrompt = cand.trim();
      promptField = field;
      break;
    }
  }
  const interp = rawPrompt != null ? interpolateStageString(rawPrompt, numbers) : '';
  const cleanPrompt = rawPrompt != null ? String(interp).replace(/\s+/g, ' ').trim() : '';
  return {
    kind,
    isCompute,
    rawPrompt,
    promptField,
    prompt: cleanPrompt || (rawPrompt == null ? (isCompute ? 'Compute the answer.' : 'Predict what happens next.') : ''),
    target: cfg.target || null,
    stopPath: cfgKey ? `${bp}.${cfgKey}` : `${bp}.${kind}`,
  };
}

function runThinkStopChecks(episode, numbers, fails, warns, cues = null, pointPauseSec = DEFAULT_POINT_PAUSE_SEC) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  let cursorSec = 0;

  const validatePromptString = (clean, fieldPath) => {
    if (!clean) return;
    const words = countSpokenWords(clean);
    const chars = clean.length;
    if (words > THINK_PROMPT_MAX_WORDS || chars > THINK_PROMPT_MAX_CHARS) {
      fails.push({
        rule: 'think-prompt-length',
        field: fieldPath,
        msg: `think/predict/compute prompt has ${words} words, ${chars} chars (hard limit <= ${THINK_PROMPT_MAX_WORDS} words and <= ${THINK_PROMPT_MAX_CHARS} chars)`,
        fix: `observed ${words} words / ${chars} chars (limit <= ${THINK_PROMPT_MAX_WORDS} words and <= ${THINK_PROMPT_MAX_CHARS} chars): shorten ${fieldPath} to <= ${THINK_PROMPT_MAX_WORDS} words and <= ${THINK_PROMPT_MAX_CHARS} chars (target <= ${THINK_PROMPT_WARN_WORDS} words)`,
      });
    } else if (words > THINK_PROMPT_WARN_WORDS) {
      warns.push({
        rule: 'think-prompt-length',
        field: fieldPath,
        msg: `think/predict/compute prompt has ${words} words (target <= ${THINK_PROMPT_WARN_WORDS} words; card shrinks text below base size)`,
        fix: `observed ${words} words (target <= ${THINK_PROMPT_WARN_WORDS}): tighten ${fieldPath} to <= ${THINK_PROMPT_WARN_WORDS} words for full-size type`,
      });
    }
  };

  const checkPromptVal = (stopVal, stopPath) => {
    let rawText = null;
    let fieldPath = stopPath;
    if (typeof stopVal === 'string') {
      if (stopVal.trim().length === 0) return;
      rawText = stopVal.trim();
    } else if (isPlainObject(stopVal)) {
      if (typeof stopVal.prompt === 'string' && stopVal.prompt.trim().length > 0) {
        rawText = stopVal.prompt.trim();
        fieldPath = `${stopPath}.prompt`;
      } else if (typeof stopVal.q === 'string' && stopVal.q.trim().length > 0) {
        rawText = stopVal.q.trim();
        fieldPath = `${stopPath}.q`;
      }
    }
    if (rawText == null) return;
    const interp = interpolateStageString(rawText, numbers);
    const clean = String(interp).replace(/\s+/g, ' ').trim();
    validatePromptString(clean, fieldPath);
  };

  const parseHoldCandidateSec = (rawVal) => {
    const resolved = typeof rawVal === 'string' && isPlainObject(numbers)
      ? interpolateNumbersInText(rawVal, numbers)
      : rawVal;
    if (typeof resolved === 'number') return Number.isFinite(resolved) ? resolved : null;
    if (typeof resolved === 'string') {
      if (resolved.trim() === '') return null;
      const n = Number(resolved);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };

  const checkBeatHold = (beat, beatPath) => {
    const cands = [
      [beat?.holds?.postSec, `${beatPath}.holds.postSec`],
      [beat?.audioHold, `${beatPath}.audioHold`],
      [beat?.holdSec, `${beatPath}.holdSec`],
    ];
    let effective = null;
    for (const [rawVal, field] of cands) {
      const n = parseHoldCandidateSec(rawVal);
      if (n != null) {
        effective = { val: n, field };
        break;
      }
    }
    if (effective && effective.val < Q_HOLD_MIN_SEC) {
      fails.push({
        rule: 'think-hold-too-short',
        field: effective.field,
        msg: `think/predict/compute stop hold ${effective.val}s at ${effective.field} < ${Q_HOLD_MIN_SEC.toFixed(1)}s minimum`,
        fix: `observed ${effective.val}s at ${effective.field} (min ${Q_HOLD_MIN_SEC.toFixed(1)}s): omit ${effective.field} for default 4.5s (think/predict) / 6.5s (compute), or set ${effective.field} >= ${Q_HOLD_MIN_SEC.toFixed(1)}`,
      });
    }
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc)) continue;
    const sp = `scenes[${si}]`;
    for (const k of ['think', 'predict', 'compute']) {
      if (sc[k] != null && sc[k] !== false) checkPromptVal(sc[k], `${sp}.${k}`);
    }

    const beats = Array.isArray(sc.beats) ? sc.beats : [];
    for (let bi = 0; bi < beats.length; bi++) {
      const beat = beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const rawPost = beat?.holds?.postSec;
      const rawAudioHold = beat?.audioHold;
      const rawHoldSec = beat?.holdSec;
      const parsedPost = parseHoldCandidateSec(rawPost);
      const parsedAudioHold = parseHoldCandidateSec(rawAudioHold);
      const parsedHoldSec = parseHoldCandidateSec(rawHoldSec);
      let beatForTiming = beat;
      if (
        (rawPost !== undefined && parsedPost !== rawPost)
        || (rawAudioHold !== undefined && parsedAudioHold !== rawAudioHold)
        || (rawHoldSec !== undefined && parsedHoldSec !== rawHoldSec)
      ) {
        beatForTiming = {
          ...beat,
          ...(isPlainObject(beat.holds) ? { holds: { ...beat.holds, ...(parsedPost != null ? { postSec: parsedPost } : {}) } } : {}),
          ...(parsedAudioHold != null ? { audioHold: parsedAudioHold } : {}),
          ...(parsedHoldSec != null ? { holdSec: parsedHoldSec } : {}),
        };
      }
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beatForTiming, beatCue, cursorSec, {
        pointPauseSec: resolvedPointPauseSec,
        numbers,
        episode,
      });
      cursorSec = bt.end;

      const beatStop = resolveLintBeatStop(beat, bp, numbers);
      if (beatStop && beatStop.rawPrompt != null && beatStop.prompt) {
        validatePromptString(beatStop.prompt, beatStop.promptField);
      }
      if (beatStop) {
        checkBeatHold(beat, bp);
      }

      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const scp = `${bp}.subCues[${sci}]`;
        for (const k of ['think', 'predict', 'compute']) {
          if (sub[k] != null && sub[k] !== false) checkPromptVal(sub[k], `${scp}.${k}`);
        }
        const subStop = getDirectStopObj(sub);
        const hasThink = sub.think != null && sub.think !== false;
        const hasPredict = sub.predict != null && sub.predict !== false;
        const hasCompute = sub.compute != null && sub.compute !== false;
        const hasStopToken = isThinkStopToken(sub.stop);
        if (!subStop && !hasThink && !hasPredict && !hasCompute && !hasStopToken) continue;

        const rawSubStop = typeof sub.stop === 'string' ? sub.stop.trim().toLowerCase() : '';
        const subKind = (hasCompute || rawSubStop === 'compute')
          ? 'compute'
          : ((hasPredict || rawSubStop === 'predict') ? 'predict' : 'think');
        const subStopField = subStop
          ? `${scp}.${subStop.kind}`
          : (hasThink ? `${scp}.think` : (hasPredict ? `${scp}.predict` : (hasCompute ? `${scp}.compute` : `${scp}.stop`)));

        const t0 = resolveLintCueTime(sub.at, bt, sub.leadAdvance).t;
        const rawTEnd = sub.until != null ? resolveLintCueTime(sub.until, bt, 0).t : bt.end;
        const clampedEnd = Math.min(bt.end, rawTEnd);
        const minT1 = Math.min(bt.end, t0 + Q_HOLD_MIN_SEC);
        const t1 = Math.min(bt.end, Math.max(minT1, clampedEnd));
        const cardDur = roundLintSec(Math.max(0, t1 - t0));
        if (cardDur < Q_HOLD_MIN_SEC - 1e-4) {
          fails.push({
            rule: 'think-hold-too-short',
            field: subStopField,
            msg: `subCue ${subKind} card duration ${cardDur.toFixed(2)}s at ${subStopField} < ${Q_HOLD_MIN_SEC.toFixed(1)}s minimum (clamped at beat end)`,
            fix: `observed ${cardDur.toFixed(2)}s card interval [${t0.toFixed(2)}s, ${t1.toFixed(2)}s] (min ${Q_HOLD_MIN_SEC.toFixed(1)}s): move ${scp}.at earlier in the beat or lengthen the containing beat (set ${bp}.holds.postSec >= ${Q_HOLD_MIN_SEC.toFixed(1)})`,
          });
        }
      }
    }
  }
}

function hasExplicitTwinsArray(ev) {
  if (!isPlainObject(ev)) return false;
  const hasOwn = (o, k) => isPlainObject(o) && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined;
  const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
  if (shot && !shot.invalid) {
    const spObj = isPlainObject(shot.spotlight) ? shot.spotlight : null;
    if (hasOwn(shot.obj, 'twins')) return Array.isArray(shot.obj.twins);
    if (hasOwn(ev, 'twins')) return Array.isArray(ev.twins);
    if (hasOwn(spObj, 'twins')) return Array.isArray(spObj.twins);
    return false;
  }
  const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
  if (hasOwn(ev, 'twins')) return Array.isArray(ev.twins);
  if (hasOwn(spObj, 'twins')) return Array.isArray(spObj.twins);
  return false;
}

function extractEventSpotDim(ev) {
  if (!isPlainObject(ev)) return null;
  const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
  if (shot && !shot.invalid) {
    const spObj = isPlainObject(shot.spotlight) ? shot.spotlight : null;
    const spotDimNum = toFiniteNumber(shot.spotDim);
    if (spotDimNum != null) return spotDimNum;
    const dimNum = toFiniteNumber(shot.dim);
    if (dimNum != null) return dimNum;
    if (spObj) {
      const spDim = toFiniteNumber(spObj.spotDim ?? spObj.dim);
      if (spDim != null) return spDim;
    }
    return null;
  }
  const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
  const evSpotDim = toFiniteNumber(ev.spotDim);
  if (evSpotDim != null) return evSpotDim;
  if (spObj) {
    const spDim = toFiniteNumber(spObj.spotDim ?? spObj.dim);
    if (spDim != null) return spDim;
  }
  if (isPlainObject(ev.cutaway)) {
    const cwDim = toFiniteNumber(ev.cutaway.spotDim);
    if (cwDim != null) return cwDim;
  }
  if (isPlainObject(ev.contrast)) {
    const ctDim = toFiniteNumber(ev.contrast.dim);
    if (ctDim != null) return ctDim;
  }
  return null;
}

function collectRejectedPartIds(val, outSet) {
  if (val == null || val === false || val === 0) return;
  if (typeof val === 'string') {
    const id = extractPartIds(val)[0];
    if (id) outSet.add(id);
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) collectRejectedPartIds(item, outSet);
    return;
  }
  if (isPlainObject(val)) {
    if (val.rejected === false || val.rejected === 0) return;
    const raw = val.id ?? val.target ?? val.part;
    if (raw != null) {
      const id = extractPartIds(raw)[0];
      if (id) outSet.add(id);
    }
  }
}

function runEquationFocusMissingTwinsCheck(episode, assetsInfo, cues, pointPauseSec, fails) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const { checkNoopZoom, offFrameAlpha } = loadVideoEngineHelpers();
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];

  const active = new Set();
  const docked = new Set();
  const partState = new Map();
  const landmarks = new Set();
  const cutawayStack = [];
  const pendingTransitions = [];
  const reportedKeys = new Set();
  let focusState = null;
  let activeCam = null;
  let activeCamHoldAcross = false;
  let activeCamHoldAcrossScenes = false;
  let cursorSec = 0;

  const scheduleTransition = (t, run) => {
    pendingTransitions.push({ t: roundLintSec(t), run });
    pendingTransitions.sort((a, b) => a.t - b.t);
  };
  const flushPendingTransitions = (upToT) => {
    while (pendingTransitions.length && (upToT == null || pendingTransitions[0].t <= upToT + 1e-6)) {
      const item = pendingTransitions.shift();
      item.run(item.t);
    }
  };

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const sp = `scenes[${si}]`;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scAnchors = { ...assetsInfo.global.anchors, ...(scChunk?.anchors || {}) };
    const scProbes = { ...(assetsInfo.global.partProbes || {}), ...(scChunk?.partProbes || {}) };
    const partTagsById = new Map();
    for (const [pid, def] of Object.entries(scParts)) {
      partTagsById.set(pid, extractPartFocusTags(pid, def, scProbes[pid]));
      if (isPlainObject(def) && isRejectedTruthy(def.rejected) && !partState.has(pid)) {
        partState.set(pid, 'rejected');
      }
    }

    const isEqPart = (pid, beat) => (
      isFormulaVisualPart(pid, scParts[pid], beat)
      || extractEquationFocusKeys(scParts[pid], scProbes[pid]).length > 0
    );

    const evaluateTwinsAt = ({ beat, beatId, evPath, hasShot, dedupKey }) => {
      if (!focusState || focusState.eqTargets.length === 0 || focusState.hasExplicitTwins) return;
      if (focusState.spotDim != null && Math.min(1, Math.max(0, focusState.spotDim)) >= 0.999) return;
      const anyActiveEq = focusState.eqTargets.some((rawT) => {
        const pid = parseFocusTarget(rawT).partId;
        return Boolean(pid && active.has(pid) && !docked.has(pid) && partState.get(pid) !== 'rejected');
      });
      if (!anyActiveEq) return;

      const targetSet = new Set(focusState.targets);
      const dimmedNonEq = [];
      for (const pid of active) {
        const pSemState = partState.get(pid) || null;
        if (docked.has(pid) || landmarks.has(pid) || pSemState === 'rejected' || pSemState === 'chosen' || pSemState === 'unknown') continue;
        const def = isPlainObject(scParts[pid]) ? scParts[pid] : null;
        if (!def || def.landmark) continue;
        if (isEqPart(pid, beat)) continue;
        const kind = String(def.kind || '').toLowerCase();
        const role = String(def.role || '').toLowerCase();
        const isNonGeomChrome = (NON_PANEL_KINDS.has(kind) && !GEOMETRY_PART_KINDS.has(kind))
          || (NON_PANEL_KINDS.has(role) && !GEOMETRY_PART_KINDS.has(role));
        if (isNonGeomChrome) continue;
        if (isFocusedTarget(pid, targetSet, partTagsById.get(pid) || new Set())) continue;
        if (activeCam && !landmarks.has(pid) && typeof offFrameAlpha === 'function') {
          const oBox = boxOfPart(pid, scParts, scAnchors);
          if (oBox && offFrameAlpha(oBox, activeCam, 1, { landmark: false }) <= 0.05) continue;
        }
        dimmedNonEq.push(pid);
      }

      if (dimmedNonEq.length > 0) {
        const key = dedupKey || `${beatId}:${evPath}:${dimmedNonEq.join(',')}`;
        if (reportedKeys.has(key)) return;
        reportedKeys.add(key);
        const samplePic = dimmedNonEq[0];
        const eqSample = focusState.eqTargets[0];
        const twinsField = hasShot ? `${evPath}.shot.twins` : `${evPath}.twins`;
        const twinsHint = hasShot ? 'shot.twins' : 'twins';
        fails.push({
          rule: 'equation-focus-missing-twins',
          field: twinsField,
          msg: `beat "${beatId}" (${evPath}) focuses equation term ${eqSample} while visible picture part(s) (${dimmedNonEq.join(', ')}) sit fully dimmed without twins declared`,
          fix: `observed ${eqSample} with dimmed ${dimmedNonEq.join(', ')} and no ${twinsHint} key (limit: declare ${twinsHint} or opt out): add ${twinsHint}: ["${samplePic}:<key>"] (or ${twinsHint}: [] to opt out) on ${evPath}`,
        });
      }
    };

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      flushPendingTransitions(bt.start);
      if (si > 0 && bi === 0) {
        if (activeCam && !activeCamHoldAcrossScenes) {
          activeCam = null;
          activeCamHoldAcross = false;
          activeCamHoldAcrossScenes = false;
        }
      } else if (bi > 0 && activeCam && !activeCamHoldAcross) {
        activeCam = null;
        activeCamHoldAcross = false;
        activeCamHoldAcrossScenes = false;
      }
      if (bi === 0) {
        for (const id of toList(sc.initialParts)) {
          active.add(id);
          docked.delete(id);
        }
      }

      const events = [{ order: 0, t: bt.start, ev: beat, evPath: bp, isBeat: true }];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
        events.push({ order: sci + 1, t, ev: sub, evPath: `${bp}.subCues[${sci}]`, isBeat: false });
      }
      events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      const applyNonShotCam = (ev, evPath, t, onDelayedReturn = null) => {
        const mainCam = getEffectiveNonShotCameraSpec(ev, evPath).spec;
        if (mainCam === 'wide' || mainCam === '*' || (isPlainObject(mainCam) && mainCam.wide)
          || ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true)) {
          activeCam = null;
          activeCamHoldAcross = false;
          activeCamHoldAcrossScenes = false;
          return;
        }
        const pushes = extractCameraPushesFromEvent(ev, evPath);
        if (pushes.length > 0 && typeof checkNoopZoom === 'function') {
          const push = pushes[pushes.length - 1];
          const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
          const zr = resolved.box ? checkNoopZoom(resolved.box, push.camOpts || {}) : null;
          if (zr?.cam) {
            const nextCam = zr.cam.active ? zr.cam : null;
            activeCam = nextCam;
            activeCamHoldAcross = Boolean(push.camOpts?.holdAcrossBeats);
            activeCamHoldAcrossScenes = Boolean(push.camOpts?.holdAcrossScenes);
            const retAt = push.camOpts?.returnAt ?? (isPlainObject(ev.cutaway) ? ev.cutaway.returnAt : null);
            if (retAt != null) {
              const retT = resolveLintCueTime(retAt, bt, 0).t;
              if (retT > t + 1e-6) {
                scheduleTransition(retT, (atT) => {
                  if (activeCam === nextCam) {
                    activeCam = null;
                    activeCamHoldAcross = false;
                    activeCamHoldAcrossScenes = false;
                    if (onDelayedReturn) onDelayedReturn(atT);
                  }
                });
              }
            }
          }
        }
      };

      for (const item of events) {
        const { ev, evPath, t } = item;
        flushPendingTransitions(t);
        if (Array.isArray(ev.landmarks)) {
          for (const lm of ev.landmarks) landmarks.add(String(lm));
        }
        for (const uId of toList(ev.unknown)) partState.set(uId, 'unknown');
        const evRejIds = new Set();
        collectRejectedPartIds(ev.rejected, evRejIds);
        for (const rId of evRejIds) partState.set(rId, 'rejected');
        for (const cId of toList(ev.chosen)) partState.set(cId, 'chosen');
        if (!item.isBeat) {
          for (const sId of toList(ev.settled)) partState.set(sId, 'settled');
        }

        const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
        const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
        const fEv = extractAuthoredFocusAndTwins(ev);
        const explicitTwins = hasExplicitTwinsArray(ev);
        const spotDim = extractEventSpotDim(ev);
        const hasShot = Boolean(shot && !shot.invalid);
        const hasShotObj = Boolean(shot && !shot.invalid && shot.isObj);
        let deferredEvaluation = false;

        if (isStructuralShot) {
          if (shot.verb === 'center') {
            const rawTarget = shot.target ?? shot.part ?? shot.to ?? shot.show ?? fEv.targets[0];
            const ids = extractPartIds(rawTarget);
            const revIds = toList(ev.reveal);
            const keepSet = new Set([...ids, ...revIds]);
            if (ids.length > 0 && shot.retireOthers !== false) {
              for (const cur of Array.from(active)) {
                if (!keepSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) {
                  active.delete(cur);
                  docked.delete(cur);
                }
              }
            }
            for (const id of keepSet) { active.add(id); docked.delete(id); }

            const isExplicitWide = buildLintShotCameraSpec(shot, null) === 'wide';
            const noExplicitCam = [shot.frame, shot.camera, shot.cam, shot.zoom].every((v) => v == null || v === false);
            if (isExplicitWide || noExplicitCam) {
              activeCam = null;
              activeCamHoldAcross = false;
              activeCamHoldAcrossScenes = false;
            } else {
              const pushes = extractCameraPushesFromEvent(ev, evPath);
              if (pushes.length > 0 && typeof checkNoopZoom === 'function') {
                const push = pushes[pushes.length - 1];
                const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
                const zr = resolved.box ? checkNoopZoom(resolved.box, push.camOpts || {}) : null;
                if (zr?.cam) {
                  activeCam = zr.cam.active ? zr.cam : null;
                  activeCamHoldAcross = Boolean(shot.holdAcrossBeats);
                  activeCamHoldAcrossScenes = Boolean(shot.holdAcrossScenes);
                }
              }
            }

            if (fEv.isRelease) {
              focusState = null;
            } else if (fEv.hasFocus) {
              const allTargets = dedupStringList([...fEv.targets, ...fEv.declaredTwins]);
              const eqTargets = allTargets.filter((rawT) => {
                const parsed = parseFocusTarget(rawT);
                return parsed.kind === 'scoped' && parsed.partId && isEqPart(parsed.partId, beat);
              });
              focusState = {
                targets: allTargets,
                eqTargets,
                spotDim,
                hasExplicitTwins: explicitTwins,
                sourceEvPath: evPath,
                sourceHasShot: hasShotObj,
              };
            } else if (focusState && (ids.length > 0)) {
              const keepPartSet = new Set(ids);
              const stale = focusState.targets.some((ft) => {
                const parsed = parseFocusTarget(ft);
                return parsed.kind !== 'part' || !parsed.partId || !keepPartSet.has(parsed.partId);
              });
              if (stale) focusState = null;
            }
          } else {
            const inIds = extractPartIds(shot.to ?? shot.target ?? shot.part ?? shot.show);
            const revIds = toList(ev.reveal);
            const keepSet = new Set([...inIds, ...revIds]);
            const cutDur = toFiniteNumber(shot.dur);
            const rDur = toFiniteNumber(shot.retireDur) ?? cutDur ?? 0.25;
            const bDur = toFiniteNumber(shot.breathSec) ?? (cutDur != null ? 0 : 0.08);
            const eDur = toFiniteNumber(shot.enterDur) ?? cutDur ?? 0.30;
            const outIds = [];
            if (inIds.length > 0 && shot.retireOthers !== false) {
              for (const cur of Array.from(active)) {
                if (!keepSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) {
                  outIds.push(cur);
                }
              }
              for (const id of outIds) { active.delete(id); docked.delete(id); }
            }
            const enterAt = roundLintSec(t + (outIds.length ? rDur + bDur : 0));
            const enteredCutIds = inIds.filter((id) => !active.has(id) && !landmarks.has(id) && !docked.has(id));
            const prevCam = {
              cam: activeCam,
              holdAcross: activeCamHoldAcross,
              holdAcrossScenes: activeCamHoldAcrossScenes,
            };
            const isExplicitWide = buildLintShotCameraSpec(shot, null) === 'wide';
            const noExplicitCam = [shot.frame, shot.camera, shot.cam, shot.zoom].every((v) => v == null || v === false);
            const isCamDisabled = shot.camera === false || shot.cam === false;
            const cutCamSpec = !isCamDisabled && !noExplicitCam ? buildLintShotCameraSpec(shot, inIds[0] || null) : null;
            const cutChangedCam = Boolean(
              (cutCamSpec === 'wide' && activeCam)
              || (cutCamSpec && cutCamSpec !== 'wide' && (cutCamSpec.target || cutCamSpec.box))
              || (noExplicitCam && !isCamDisabled && inIds.length > 0 && activeCam),
            );
            const cutReturnAt = shot.returnAt ?? (isPlainObject(cutCamSpec) ? cutCamSpec.returnAt : null);

            if (isExplicitWide || (noExplicitCam && !isCamDisabled && inIds.length > 0)) {
              activeCam = null;
              activeCamHoldAcross = false;
              activeCamHoldAcrossScenes = false;
            }

            const runCutEntry = (atT, isScheduled) => {
              for (const id of keepSet) { active.add(id); docked.delete(id); }
              if (cutCamSpec && cutCamSpec !== 'wide') {
                const pushes = extractCameraPushesFromEvent(ev, evPath);
                if (pushes.length > 0 && typeof checkNoopZoom === 'function') {
                  const push = pushes[pushes.length - 1];
                  const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
                  const zr = resolved.box ? checkNoopZoom(resolved.box, push.camOpts || {}) : null;
                  if (zr?.cam) {
                    activeCam = zr.cam.active ? zr.cam : null;
                    activeCamHoldAcross = Boolean(shot.holdAcrossBeats);
                    activeCamHoldAcrossScenes = Boolean(shot.holdAcrossScenes);
                  }
                }
              }
              if (fEv.isRelease) {
                focusState = null;
              } else if (fEv.hasFocus) {
                const allTargets = dedupStringList([...fEv.targets, ...fEv.declaredTwins]);
                const eqTargets = allTargets.filter((rawT) => {
                  const parsed = parseFocusTarget(rawT);
                  return parsed.kind === 'scoped' && parsed.partId && isEqPart(parsed.partId, beat);
                });
                focusState = {
                  targets: allTargets,
                  eqTargets,
                  spotDim,
                  hasExplicitTwins: explicitTwins,
                  sourceEvPath: evPath,
                  sourceHasShot: hasShotObj,
                };
              } else if (focusState && inIds.length > 0) {
                focusState = null;
              }
              if (isScheduled && atT < bt.end - 0.05) {
                evaluateTwinsAt({
                  beat,
                  beatId,
                  evPath,
                  hasShot: hasShotObj,
                  dedupKey: `${beatId}:${evPath}`,
                });
              }
            };

            if (enterAt > t + 1e-6) {
              deferredEvaluation = true;
              if (fEv.isRelease) focusState = null;
              scheduleTransition(enterAt, (atT) => runCutEntry(atT, true));
            } else {
              runCutEntry(t, false);
            }

            const cutFocusTargets = fEv.hasFocus && !fEv.isRelease ? dedupStringList([...fEv.targets, ...fEv.declaredTwins]) : [];
            const returnsCamera = inIds.length > 0 || cutChangedCam;
            if (cutReturnAt != null && (returnsCamera || cutFocusTargets.length > 0)) {
              let retT = resolveLintCueTime(cutReturnAt, bt, 0).t;
              if (retT >= bt.end && (outIds.length || enteredCutIds.length)) {
                retT = Math.min(bt.end - 0.0001, Math.max(enterAt + 0.0001, bt.end - 0.05));
              }
              if (retT > enterAt + 1e-6) {
                const initialCutFocusSet = new Set(cutFocusTargets);
                scheduleTransition(retT, (atT) => {
                  const toRetire = enteredCutIds.filter((id) => active.has(id) && !landmarks.has(id) && !docked.has(id));
                  const retiredCutSet = new Set(toRetire);
                  const hasCutawayFocus = Boolean(focusState && focusState.targets.some((ft) => {
                    if (initialCutFocusSet.has(ft)) return true;
                    const parsed = parseFocusTarget(ft);
                    return Boolean(parsed.partId && retiredCutSet.has(parsed.partId));
                  }));
                  for (const id of toRetire) { active.delete(id); docked.delete(id); }
                  const restoreDelay = toRetire.length ? rDur + bDur : 0;
                  const available = Math.max(0, bt.end - atT - 0.0001);
                  const returnSpan = restoreDelay + (outIds.length ? eDur : 0);
                  const timeScale = returnSpan > available && returnSpan > 0 ? available / returnSpan : 1;
                  const restoreAt = roundLintSec(atT + restoreDelay * timeScale);
                  const finishRestore = (restT) => {
                    for (const id of outIds) { active.add(id); docked.delete(id); }
                    if (returnsCamera) {
                      activeCam = prevCam.cam;
                      activeCamHoldAcross = prevCam.holdAcross;
                      activeCamHoldAcrossScenes = prevCam.holdAcrossScenes;
                    }
                    if (hasCutawayFocus) focusState = null;
                    if (restT < bt.end - 0.05) {
                      evaluateTwinsAt({
                        beat,
                        beatId,
                        evPath: focusState?.sourceEvPath || evPath,
                        hasShot: focusState?.sourceHasShot ?? true,
                        dedupKey: `${beatId}:cutret:${roundLintSec(restT)}:${(focusState?.eqTargets || []).join(',')}`,
                      });
                    }
                  };
                  if (restoreDelay * timeScale > 1e-6 && outIds.length > 0) {
                    scheduleTransition(restoreAt, finishRestore);
                  } else {
                    finishRestore(atT);
                  }
                });
              }
            }
          }
        } else {
          if (isPlainObject(ev.replace)) {
            const outIds = toList(ev.replace.out);
            const inIds = toList(ev.replace.in);
            for (const outId of outIds) { active.delete(outId); docked.delete(outId); }
            const rDur = Math.max(0, toFiniteNumber(ev.replace.retireDur) ?? RUNTIME_PACING_DEFAULTS.retireDurSec);
            const bDur = Math.max(0, toFiniteNumber(ev.replace.breathSec) ?? RUNTIME_PACING_DEFAULTS.breathSec);
            const enterAt = roundLintSec(t + (outIds.length ? rDur + bDur : 0));
            const pendingIn = [];
            for (const inId of inIds) {
              if (enterAt <= t + 1e-6) { active.add(inId); docked.delete(inId); }
              else pendingIn.push(inId);
            }
            if (pendingIn.length > 0) {
              scheduleTransition(enterAt, (atT) => {
                for (const id of pendingIn) { active.add(id); docked.delete(id); }
                if (atT < bt.end - 0.05) {
                  evaluateTwinsAt({
                    beat,
                    beatId,
                    evPath: focusState?.sourceEvPath || evPath,
                    hasShot: focusState?.sourceHasShot ?? hasShot,
                    dedupKey: `${beatId}:rep:${roundLintSec(atT)}:${(focusState?.eqTargets || []).join(',')}`,
                  });
                }
              });
            }
          }
          if (ev.solo) {
            const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
            const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
            const soloSet = new Set(soloIds);
            for (const cur of Array.from(active)) {
              if (!soloSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) active.delete(cur);
            }
            for (const id of soloIds) { active.add(id); docked.delete(id); }
          }
          if (ev.cutaway) {
            const isReturn = ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true);
            if (isReturn) {
              const popped = cutawayStack.pop();
              if (popped) {
                for (const id of popped.to) { active.delete(id); docked.delete(id); }
                for (const id of popped.saved) { active.add(id); docked.delete(id); }
                activeCam = popped.prevCam;
                activeCamHoldAcross = false;
                activeCamHoldAcrossScenes = false;
              }
            } else {
              const cw = isPlainObject(ev.cutaway) ? ev.cutaway : { to: ev.cutaway };
              const toIds = toList(cw.to || cw.parts || cw.target || cw.in);
              const toSet = new Set(toIds);
              const dockSet = new Set(toList(cw.dock));
              const outIds = cw.from
                ? toList(cw.from).filter((id) => !toSet.has(id))
                : Array.from(active).filter((id) => !toSet.has(id) && !landmarks.has(id) && !docked.has(id));
              for (const id of outIds) {
                if (dockSet.has(id)) { active.add(id); docked.add(id); }
                else { active.delete(id); docked.delete(id); }
              }
              for (const id of toIds) { active.add(id); docked.delete(id); }
              const prevCwCam = activeCam;
              if (cw.returnAt == null) {
                cutawayStack.push({ saved: outIds, to: toIds, prevCam: prevCwCam });
              } else {
                const retT = resolveLintCueTime(cw.returnAt, bt, 0).t;
                if (retT > t + 1e-6) {
                  scheduleTransition(retT, (atT) => {
                    for (const id of toIds) { active.delete(id); docked.delete(id); }
                    for (const id of outIds) { active.add(id); docked.delete(id); }
                    activeCam = prevCwCam;
                    activeCamHoldAcross = false;
                    activeCamHoldAcrossScenes = false;
                    if (atT < bt.end - 0.05) {
                      evaluateTwinsAt({
                        beat,
                        beatId,
                        evPath: focusState?.sourceEvPath || evPath,
                        hasShot: focusState?.sourceHasShot ?? false,
                        dedupKey: `${beatId}:cwret:${roundLintSec(atT)}:${(focusState?.eqTargets || []).join(',')}`,
                      });
                    }
                  });
                }
              }
            }
          }
          for (const cfgKey of ['contrast', 'split']) {
            if (!ev[cfgKey]) continue;
            const cfg = isPlainObject(ev[cfgKey]) ? ev[cfgKey] : { parts: toList(ev[cfgKey]) };
            const pIds = [];
            if (cfg.left) pIds.push(String(cfg.left));
            if (cfg.right) pIds.push(String(cfg.right));
            for (const id of toList(cfg.parts)) if (!pIds.includes(id)) pIds.push(id);
            const pairIds = pIds.slice(0, 2);
            const pairSet = new Set(pairIds);
            if (cfg.retireOthers !== false) {
              for (const cur of Array.from(active)) {
                if (!pairSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) active.delete(cur);
              }
            }
            for (const id of pairIds) { active.add(id); docked.delete(id); }
          }
          const revealSrc = item.isBeat ? (ev.reveal ?? ev.show) : ev.reveal;
          for (const id of [...toList(revealSrc), ...toList(ev.unknown)]) {
            active.add(id);
            docked.delete(id);
          }
        }
        for (const rId of toList(ev.retire)) { active.delete(rId); docked.delete(rId); }
        if (ev.dockChip) {
          const list = Array.isArray(ev.dockChip) ? ev.dockChip : [ev.dockChip];
          for (const entry of list) {
            const id = isPlainObject(entry) ? String(entry.id || entry.part || '') : String(entry || '');
            if (id) { active.add(id); docked.add(id); }
          }
        }

        if (!isStructuralShot) {
          if (hasShot) {
            const isExplicitWide = buildLintShotCameraSpec(shot, null) === 'wide';
            if (shot.verb === 'back' || isExplicitWide) {
              activeCam = null;
              activeCamHoldAcross = false;
              activeCamHoldAcrossScenes = false;
            } else {
              const pushes = extractCameraPushesFromEvent(ev, evPath);
              if (pushes.length > 0 && typeof checkNoopZoom === 'function') {
                const push = pushes[pushes.length - 1];
                const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
                const zr = resolved.box ? checkNoopZoom(resolved.box, push.camOpts || {}) : null;
                if (zr?.cam) {
                  const nextCam = zr.cam.active ? zr.cam : null;
                  activeCam = nextCam;
                  activeCamHoldAcross = shot.verb === 'lean' ? shot.holdAcrossBeats !== false : Boolean(shot.holdAcrossBeats);
                  activeCamHoldAcrossScenes = Boolean(shot.holdAcrossScenes);
                  if (shot.returnAt != null) {
                    const retT = resolveLintCueTime(shot.returnAt, bt, 0).t;
                    if (retT > t + 1e-6) {
                      scheduleTransition(retT, (atT) => {
                        if (activeCam === nextCam) {
                          activeCam = null;
                          activeCamHoldAcross = false;
                          activeCamHoldAcrossScenes = false;
                          if (atT < bt.end - 0.05) {
                            evaluateTwinsAt({
                              beat,
                              beatId,
                              evPath: focusState?.sourceEvPath || evPath,
                              hasShot: focusState?.sourceHasShot ?? true,
                              dedupKey: `${beatId}:camret:${roundLintSec(atT)}:${(focusState?.eqTargets || []).join(',')}`,
                            });
                          }
                        }
                      });
                    }
                  }
                }
              }
            }
          } else {
            applyNonShotCam(ev, evPath, t, (atT) => {
              if (atT < bt.end - 0.05) {
                evaluateTwinsAt({
                  beat,
                  beatId,
                  evPath: focusState?.sourceEvPath || evPath,
                  hasShot: focusState?.sourceHasShot ?? false,
                  dedupKey: `${beatId}:camret:${roundLintSec(atT)}:${(focusState?.eqTargets || []).join(',')}`,
                });
              }
            });
          }

          if (fEv.isRelease) {
            focusState = null;
          } else if (fEv.hasFocus) {
            const allTargets = dedupStringList([...fEv.targets, ...fEv.declaredTwins]);
            const eqTargets = allTargets.filter((rawT) => {
              const parsed = parseFocusTarget(rawT);
              return parsed.kind === 'scoped' && parsed.partId && isEqPart(parsed.partId, beat);
            });
            focusState = {
              targets: allTargets,
              eqTargets,
              spotDim,
              hasExplicitTwins: explicitTwins,
              sourceEvPath: evPath,
              sourceHasShot: hasShotObj,
            };
          } else if (hasShot && shot.verb === 'back' && explicitTwins && focusState) {
            focusState = { ...focusState, hasExplicitTwins: true };
          }
        }

        if (!deferredEvaluation && focusState) {
          const reportPath = fEv.hasFocus || (hasShot && shot.verb === 'back') ? evPath : focusState.sourceEvPath;
          const reportShot = fEv.hasFocus || (hasShot && shot.verb === 'back') ? hasShotObj : focusState.sourceHasShot;
          evaluateTwinsAt({
            beat,
            beatId,
            evPath: reportPath,
            hasShot: reportShot,
            dedupKey: `${beatId}:${evPath}`,
          });
        }
      }
      flushPendingTransitions(bt.end);
    }
    flushPendingTransitions(null);
  }
}

function runShownTargetUnfocusedCheck(episode, assetsInfo, cues, pointPauseSec, fails) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  let cursorSec = 0;
  let carriedFocus = null;
  const pendingTransitions = [];

  const scheduleTransition = (t, run) => {
    pendingTransitions.push({ t: roundLintSec(t), run });
    pendingTransitions.sort((a, b) => a.t - b.t);
  };
  const flushPendingTransitions = (upToT) => {
    while (pendingTransitions.length && (upToT == null || pendingTransitions[0].t <= upToT + 1e-6)) {
      const item = pendingTransitions.shift();
      item.run(item.t);
    }
  };

  const applyFocusEventToState = (state, ev) => {
    const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
    const fEv = extractAuthoredFocusAndTwins(ev);
    const spotDim = extractEventSpotDim(ev);
    const isNonDim = Boolean(
      fEv.isRelease || (spotDim != null && Math.min(1, Math.max(0, spotDim)) >= 0.999),
    );
    if (fEv.hasFocus) {
      if (isNonDim) return null;
      if (shot && !shot.invalid && shot.verb === 'back' && fEv.targets.length === 0 && fEv.declaredTwins.size > 0) {
        return {
          litSet: new Set([...(state?.litSet || []), ...fEv.declaredTwins]),
          spotDim,
        };
      }
      const litSet = new Set([...fEv.targets, ...fEv.declaredTwins]);
      return litSet.size > 0 ? { litSet, spotDim } : null;
    }
    if (shot && !shot.invalid) {
      if (shot.verb === 'cut') {
        const inIds = extractPartIds(shot.to ?? shot.target ?? shot.part ?? shot.show);
        if (inIds.length > 0) return null;
      } else if (shot.verb === 'center') {
        const targetIds = extractPartIds(shot.target ?? shot.part ?? shot.to ?? shot.show);
        if (state && targetIds.length > 0) {
          const keepPartSet = new Set(targetIds);
          const stale = Array.from(state.litSet).some((ft) => {
            const p = parseFocusTarget(ft);
            return p.kind !== 'part' || !p.partId || !keepPartSet.has(p.partId);
          });
          if (stale) return null;
        }
      }
    }
    return state;
  };

  const isCoveredByLitSet = (litSet, ref, partTagsById) => Array.from(litSet).some((lt) => {
    if (lt === ref.target) return true;
    const p = parseFocusTarget(lt);
    if (p.kind === 'part' && p.partId === ref.partId) return true;
    if (p.kind === 'tag') {
      const tags = partTagsById.get(ref.partId);
      return tags ? tags.has(p.tag) : true;
    }
    return false;
  });

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const sp = `scenes[${si}]`;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scProbes = { ...(assetsInfo.global.partProbes || {}), ...(scChunk?.partProbes || {}) };
    const partTagsById = new Map();
    for (const [pid, def] of Object.entries(scParts)) {
      partTagsById.set(pid, extractPartFocusTags(pid, def, scProbes[pid]));
    }

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      flushPendingTransitions(bt.start);

      const keyedRefs = [];
      const addKeyedRef = (rawTarget, atSpec, source, fieldPath, refOrder, leadAdvance) => {
        const parsed = parseFocusTarget(rawTarget);
        if (parsed.kind !== 'scoped') return;
        const bucket = resolveLintClauseBucket(atSpec, bt, leadAdvance);
        const m = /^clause:(\d+)$/i.exec(bucket);
        if (!m) return;
        keyedRefs.push({
          target: parsed.raw,
          partId: parsed.partId,
          source,
          fieldPath,
          clauseIdx: Number(m[1]),
          refTime: resolveLintCueTime(atSpec, bt, leadAdvance).t,
          refOrder,
        });
      };

      const showsList = Array.isArray(beat.shows) ? beat.shows : [];
      for (let shi = 0; shi < showsList.length; shi++) {
        const sh = showsList[shi];
        if (!isPlainObject(sh)) continue;
        if (sh.target != null) {
          addKeyedRef(sh.target, sh.at, 'shows[]', `${bp}.shows[${shi}].target`, 0, undefined);
        }
        if (Array.isArray(sh.targets)) {
          sh.targets.forEach((t, ti) => {
            if (t != null) addKeyedRef(t, sh.at, 'shows[]', `${bp}.shows[${shi}].targets[${ti}]`, 0, undefined);
          });
        }
      }

      const collectTravelRefsFromCues = (cuesArr, atSpec, fieldPrefix, refOrder, leadAdvance) => {
        if (!Array.isArray(cuesArr)) return;
        for (let ci = 0; ci < cuesArr.length; ci++) {
          const cue = cuesArr[ci];
          if (!Array.isArray(cue) || cue.length < 3) continue;
          const v0 = String(cue[0] || '').trim().toLowerCase();
          const v1 = String(cue[1] || '').trim().toLowerCase();
          let travelTo = null;
          if (v0 === 'fx' && v1 === 'travel') {
            const optsObj = isPlainObject(cue[3]) ? cue[3] : [...cue.slice(2)].reverse().find((x) => isPlainObject(x));
            if (optsObj && typeof optsObj.to === 'string') travelTo = optsObj.to;
          } else if (v0 === 'travel') {
            if (typeof cue[2] === 'string') travelTo = cue[2];
            else {
              const optsObj = [...cue.slice(2)].reverse().find((x) => isPlainObject(x));
              if (optsObj && typeof optsObj.to === 'string') travelTo = optsObj.to;
            }
          }
          if (travelTo != null) {
            addKeyedRef(travelTo, atSpec, 'fx.travel', `${fieldPrefix}[${ci}]`, refOrder, leadAdvance);
          }
        }
      };

      collectTravelRefsFromCues(beat.cues, undefined, `${bp}.cues`, 0, undefined);
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub) || !Array.isArray(sub.cues)) continue;
        collectTravelRefsFromCues(sub.cues, sub.at, `${bp}.subCues[${sci}].cues`, sci + 1, sub.leadAdvance);
      }

      const timelineItems = [{ order: 0, t: bt.start, kind: 'event', ev: beat }];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
        timelineItems.push({ order: sci + 1, t, kind: 'event', ev: sub });
      }
      timelineItems.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      const segments = [];
      let segStartT = bt.start;
      const pushSeg = (t0, t1, state) => {
        if (t1 <= t0 + 1e-6) return;
        const prev = segments[segments.length - 1];
        if (prev && Math.abs(prev.t1 - t0) <= 1e-6 && prev.state === state) {
          prev.t1 = t1;
        } else {
          segments.push({ t0, t1, state });
        }
      };

      const flushPendingUpTo = (upToT) => {
        while (pendingTransitions.length && pendingTransitions[0].t <= upToT + 1e-6) {
          const pend = pendingTransitions.shift();
          pushSeg(segStartT, pend.t, carriedFocus);
          segStartT = Math.max(segStartT, pend.t);
          pend.run(pend.t);
        }
      };

      for (const item of timelineItems) {
        flushPendingUpTo(item.t);
        pushSeg(segStartT, item.t, carriedFocus);
        segStartT = Math.max(segStartT, item.t);
        carriedFocus = applyFocusEventToState(carriedFocus, item.ev);

        const shot = item.ev.shot != null ? normalizeLintShotSpec(item.ev) : null;
        if (shot && !shot.invalid && shot.verb === 'cut') {
          const rawTo = shot.to ?? shot.target ?? shot.part ?? shot.show;
          const inIds = extractPartIds(rawTo);
          const cutCamSpec = (shot.camera !== false && shot.cam !== false)
            ? buildLintShotCameraSpec(shot, inIds[0] || null)
            : null;
          const cutReturnAt = shot.returnAt ?? (isPlainObject(cutCamSpec) ? cutCamSpec.returnAt : null);
          const fCut = extractAuthoredFocusAndTwins(item.ev);
          const cutFocusTargets = fCut.hasFocus && !fCut.isRelease
            ? dedupStringList([...fCut.targets, ...fCut.declaredTwins])
            : [];
          if (cutReturnAt != null && (inIds.length > 0 || cutFocusTargets.length > 0)) {
            let retT = resolveLintCueTime(cutReturnAt, bt, 0).t;
            if (retT >= bt.end) retT = Math.min(bt.end - 0.0001, Math.max(item.t + 0.0001, bt.end - 0.05));
            if (retT > item.t + 1e-6) {
              const cutPartSet = new Set(inIds);
              const cutTargetSet = new Set(cutFocusTargets);
              scheduleTransition(retT, () => {
                if (!carriedFocus) return;
                const hasCutawayFocus = Array.from(carriedFocus.litSet).some((ft) => {
                  if (cutTargetSet.has(ft)) return true;
                  const parsed = parseFocusTarget(ft);
                  return Boolean(parsed.partId && cutPartSet.has(parsed.partId));
                });
                if (hasCutawayFocus) carriedFocus = null;
              });
            }
          }
        }
      }
      flushPendingUpTo(bt.end);
      pushSeg(segStartT, bt.end, carriedFocus);

      if (keyedRefs.length === 0) continue;

      const reported = new Set();
      for (const ref of keyedRefs) {
        const clObj = bt.clauses[ref.clauseIdx];
        const nextClObj = bt.clauses[ref.clauseIdx + 1];
        const clStart = clObj ? clObj.start : ref.refTime;
        const clEnd = clObj ? clObj.end : bt.end;
        const evalStartT = ref.refTime < clEnd - 1e-4 ? Math.max(ref.refTime, clStart) : clStart;
        const nextClStart = nextClObj ? nextClObj.start : bt.end;

        const dimmingInClause = segments.filter(
          (seg) => seg.state != null && seg.t1 > evalStartT + 1e-4 && seg.t0 < clEnd - 1e-4,
        );
        if (dimmingInClause.length === 0) continue;

        const coveredInClause = dimmingInClause.some((seg) => isCoveredByLitSet(seg.state.litSet, ref, partTagsById));
        const coveredInPostPause = segments.some((seg) => (
          seg.state != null
          && seg.t1 > clEnd + 1e-4
          && seg.t0 < nextClStart - 1e-4
          && isCoveredByLitSet(seg.state.litSet, ref, partTagsById)
        ));
        if (coveredInClause || coveredInPostPause) continue;

        const dedupKey = `${beatId}:${ref.clauseIdx}:${ref.target}`;
        if (reported.has(dedupKey)) continue;
        reported.add(dedupKey);
        const litMerged = new Set();
        for (const seg of dimmingInClause) {
          for (const lt of seg.state.litSet) litMerged.add(lt);
        }
        const litList = Array.from(litMerged).join(', ') || 'none';
        const clauseKey = `clause:${ref.clauseIdx}`;
        fails.push({
          rule: 'shown-target-unfocused',
          field: ref.fieldPath,
          msg: `beat "${beatId}" ${clauseKey} references "${ref.target}" (${ref.source}) while exclusive focus lights only [${litList}]`,
          fix: `observed unlit "${ref.target}" on ${clauseKey} with lit [${litList}] (limit: every keyed shows[] / fx.travel target on an exclusively focused clause must be lit): add "${ref.target}" to shot.twins, or split into a [pause point] subCue focusing "${ref.target}"`,
        });
      }
    }
  }
  flushPendingTransitions(null);
}

const DUPLICATE_THINK_STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'have', 'has', 'had', 'to', 'of', 'in', 'on', 'at', 'for', 'by', 'with', 'from', 'as',
  'into', 'over', 'under', 'between', 'through', 'about', 'and', 'or', 'but', 'if', 'then', 'than',
  'so', 'that', 'this', 'these', 'those', 'it', 'its', 'we', 'you', 'they', 'their', 'our', 'your',
  'what', 'which', 'who', 'whom', 'whose', 'how', 'when', 'where', 'why',
  'still', 'more', 'most', 'many', 'much', 'some', 'any', 'each', 'every',
]);

function extractContentTokensForThinkCheck(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/(?<!\d)\.(?!\d)/g, ' ')
    .replace(/[^a-z0-9.'\s-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[.'-]+|[.'-]+$/g, ''))
    .filter(Boolean);
  const out = new Set();
  for (const w of words) {
    if (!DUPLICATE_THINK_STOPWORDS.has(w)) out.add(w);
  }
  return out;
}

function collectPartDrawnTextStrings(def, probeInfo, numbers) {
  const texts = [];
  const seen = new Set();
  const pushStr = (raw) => {
    if (typeof raw !== 'string') return;
    const interp = isPlainObject(numbers) ? interpolateStageString(raw, numbers) : raw;
    const clean = String(interp).replace(/\s+/g, ' ').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    texts.push(clean);
  };
  if (probeInfo && Array.isArray(probeInfo.textCalls)) {
    for (const call of probeInfo.textCalls) pushStr(call?.text);
  }
  if (isPlainObject(def)) {
    for (const k of ['text', 'label']) {
      if (typeof def[k] === 'string') pushStr(def[k]);
      else if (isPlainObject(def[k])) pushStr(def[k].text ?? def[k].str ?? def[k].value);
    }
  }
  return texts;
}

function collectBeatVisiblePartsTracker() {
  const active = new Set();
  const docked = new Set();
  const landmarks = new Set();
  const cutawayStack = [];

  const applyEvent = (ev, isBeat = false) => {
    if (!isPlainObject(ev)) return;
    if (Array.isArray(ev.landmarks)) {
      for (const lm of ev.landmarks) landmarks.add(String(lm));
    }
    const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
    const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
    if (isStructuralShot) {
      if (shot.verb === 'center') {
        const rawTarget = shot.target ?? shot.part ?? shot.to ?? shot.show ?? null;
        const keepSet = new Set([...extractPartIds(rawTarget), ...toList(ev.reveal)]);
        if (keepSet.size > 0 && shot.retireOthers !== false) {
          for (const cur of Array.from(active)) {
            if (!keepSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) active.delete(cur);
          }
        }
        for (const id of keepSet) { active.add(id); docked.delete(id); }
      } else {
        const rawTo = shot.to ?? shot.target ?? shot.part ?? shot.show ?? null;
        const inIds = extractPartIds(rawTo);
        const keepSet = new Set([...inIds, ...toList(ev.reveal)]);
        if (shot.returnAt == null) {
          if (inIds.length > 0 && shot.retireOthers !== false) {
            for (const cur of Array.from(active)) {
              if (!keepSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) active.delete(cur);
            }
          }
          for (const id of keepSet) { active.add(id); docked.delete(id); }
        }
      }
    } else {
      if (isPlainObject(ev.replace)) {
        for (const outId of toList(ev.replace.out)) { active.delete(outId); docked.delete(outId); }
        for (const inId of toList(ev.replace.in)) { active.add(inId); docked.delete(inId); }
      }
      if (ev.solo) {
        const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
        const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
        const soloSet = new Set(soloIds);
        for (const cur of Array.from(active)) {
          if (!soloSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) active.delete(cur);
        }
        for (const id of soloIds) { active.add(id); docked.delete(id); }
      }
      if (ev.cutaway) {
        const isReturn = ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true);
        if (isReturn) {
          const popped = cutawayStack.pop();
          if (popped) {
            for (const id of popped.to) { active.delete(id); docked.delete(id); }
            for (const id of popped.saved) { active.add(id); docked.delete(id); }
          }
        } else {
          const cw = isPlainObject(ev.cutaway) ? ev.cutaway : { to: ev.cutaway };
          const toIds = toList(cw.to || cw.parts || cw.target || cw.in);
          const toSet = new Set(toIds);
          const outIds = cw.from
            ? toList(cw.from).filter((id) => !toSet.has(id))
            : Array.from(active).filter((id) => !toSet.has(id) && !landmarks.has(id) && !docked.has(id));
          if (cw.returnAt == null) {
            for (const id of outIds) { active.delete(id); docked.delete(id); }
            for (const id of toIds) { active.add(id); docked.delete(id); }
            cutawayStack.push({ saved: outIds, to: toIds });
          }
        }
      }
      for (const cfgKey of ['contrast', 'split']) {
        if (!ev[cfgKey]) continue;
        const cfg = isPlainObject(ev[cfgKey]) ? ev[cfgKey] : { parts: toList(ev[cfgKey]) };
        const pIds = [];
        if (cfg.left) pIds.push(String(cfg.left));
        if (cfg.right) pIds.push(String(cfg.right));
        for (const id of toList(cfg.parts)) if (!pIds.includes(id)) pIds.push(id);
        const pairIds = pIds.slice(0, 2);
        const pairSet = new Set(pairIds);
        if (cfg.retireOthers !== false) {
          for (const cur of Array.from(active)) {
            if (!pairSet.has(cur) && !landmarks.has(cur) && !docked.has(cur)) active.delete(cur);
          }
        }
        for (const id of pairIds) { active.add(id); docked.delete(id); }
      }
      const revealSrc = isBeat ? (ev.reveal ?? ev.show) : ev.reveal;
      for (const id of [...toList(revealSrc), ...toList(ev.unknown)]) {
        active.add(id);
        docked.delete(id);
      }
    }
    for (const rId of toList(ev.retire)) { active.delete(rId); docked.delete(rId); }
    if (ev.dockChip) {
      const list = Array.isArray(ev.dockChip) ? ev.dockChip : [ev.dockChip];
      for (const item of list) {
        const id = isPlainObject(item) ? String(item.id || item.part || '') : String(item || '');
        if (id) { active.add(id); docked.add(id); }
      }
    }
  };

  return {
    seedScene(sc) {
      for (const id of toList(sc?.initialParts)) {
        active.add(id);
        docked.delete(id);
      }
    },
    applyEvent,
    applyBeat(beat) {
      const visible = new Set(active);
      applyEvent(beat, true);
      for (const id of active) visible.add(id);
      const subCues = Array.isArray(beat?.subCues) ? beat.subCues : [];
      for (const sub of subCues) {
        applyEvent(sub, false);
        for (const id of active) visible.add(id);
      }
      return visible;
    },
    currentActive() {
      return new Set(active);
    },
  };
}

const DUPLICATE_THINK_PROMPT_CUE_RE = /^(?:compute|calculate|predict|estimate|find|solve|work\s+out|guess|what|which|how|why|will|can|could|does|do|is|are|should|would)\b/i;
const DUPLICATE_THINK_CARD_KINDS = new Set(['card', 'text', 'callout', 'note', 'label', 'title', 'badge', 'plate']);

function normalizeThinkCompareText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[?.!,;:…"'“”‘’]+$/g, '')
    .trim();
}

function runDuplicateThinkPromptPartCheck(episode, assetsInfo, numbers, fails, cues = null, pointPauseSec = DEFAULT_POINT_PAUSE_SEC) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const tracker = collectBeatVisiblePartsTracker();
  let cursorSec = 0;

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const sp = `scenes[${si}]`;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scProbes = { ...(assetsInfo.global.partProbes || {}), ...(scChunk?.partProbes || {}) };
    tracker.seedScene(sc);

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec, numbers });
      cursorSec = bt.end;
      const lastClauseIdx = Math.max(0, bt.clauses.length - 1);

      tracker.applyEvent(beat, true);

      const stops = [];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      const orderedSubs = subCues
        .map((sub, sci) => ({
          sub,
          sci,
          t: isPlainObject(sub) ? resolveLintCueTime(sub.at, bt, sub.leadAdvance).t : bt.start,
        }))
        .sort((a, b) => (a.t !== b.t ? a.t - b.t : a.sci - b.sci));

      for (const { sub, sci } of orderedSubs) {
        if (!isPlainObject(sub)) continue;
        tracker.applyEvent(sub, false);
        const scp = `${bp}.subCues[${sci}]`;
        for (const k of ['think', 'predict', 'compute']) {
          if (sub[k] == null || sub[k] === false) continue;
          const obj = isPlainObject(sub[k]) ? sub[k] : null;
          const raw = obj ? ([obj.prompt, obj.q].map((s) => (typeof s === 'string' ? s.trim() : '')).find(Boolean) || null) : (typeof sub[k] === 'string' ? sub[k].trim() : null);
          const interp = raw ? interpolateStageString(raw, numbers) : '';
          const clean = String(interp).replace(/\s+/g, ' ').trim();
          const subBucket = resolveLintClauseBucket(sub.at, bt, sub.leadAdvance);
          const mSub = /^clause:(\d+)$/i.exec(subBucket);
          const stopClauseIdx = mSub ? Number(mSub[1]) : lastClauseIdx;
          stops.push({
            kind: k,
            rawPrompt: raw,
            prompt: clean || (k === 'compute' ? 'Compute the answer.' : 'What happens next?'),
            target: obj?.target || null,
            stopPath: `${scp}.${k}`,
            clauseIdx: stopClauseIdx,
            visibleIds: tracker.currentActive(),
          });
        }
      }

      const beatEndActive = tracker.currentActive();
      const beatStop = resolveLintBeatStop(beat, bp, numbers);
      if (beatStop) {
        stops.push({
          ...beatStop,
          clauseIdx: lastClauseIdx,
          visibleIds: beatEndActive,
        });
      }

      if (stops.length === 0) continue;

      const reported = new Set();
      for (const stop of stops) {
        const targetPartId = typeof stop.target === 'string' ? parseFocusTarget(stop.target).partId : null;
        const candidateIds = new Set(stop.visibleIds);
        if (targetPartId) candidateIds.add(targetPartId);
        const promptContent = extractContentTokensForThinkCheck(stop.prompt);
        const normPrompt = normalizeThinkCompareText(stop.prompt);

        for (const pid of candidateIds) {
          const def = scParts[pid];
          const probe = scProbes[pid];
          if (!def && !probe) continue;
          let texts;
          let maxGeomCalls = 0;
          if (typeof assetsInfo.probePart === 'function' && isPlainObject(def) && typeof def.draw === 'function') {
            const seenPartTexts = new Set();
            texts = [];
            const probeCtxList = [
              { beat: { id: beatId }, clauseIdx: stop.clauseIdx, speechP: 0.5, beatP: 0.5, clauseP: 0.5 },
              { beat: { id: beatId }, clauseIdx: stop.clauseIdx, speechP: 1, beatP: 0.85, clauseP: 1 },
              { beat: { id: beatId }, clauseIdx: stop.clauseIdx, speechP: 1, beatP: 1, clauseP: 1 },
            ];
            for (const ctxOv of probeCtxList) {
              const pInfo = assetsInfo.probePart(def, ctxOv);
              if (pInfo && !pInfo.threw) {
                maxGeomCalls = Math.max(maxGeomCalls, pInfo.shapeOpCount || 0, pInfo.partCallCount || 0);
              }
              for (const s of collectPartDrawnTextStrings(def, pInfo, numbers)) {
                if (!seenPartTexts.has(s)) {
                  seenPartTexts.add(s);
                  texts.push(s);
                }
              }
            }
          } else {
            texts = collectPartDrawnTextStrings(def, probe, numbers);
            if (probe && !probe.threw) {
              maxGeomCalls = Math.max(probe.shapeOpCount || 0, probe.partCallCount || 0);
            }
          }
          const isThinkTarget = Boolean(targetPartId && targetPartId === pid);
          const partKind = isPlainObject(def) ? String(def.kind || def.role || '').trim().toLowerCase() : '';
          const isTextOnlyQuestionCard = maxGeomCalls === 0
            && (DUPLICATE_THINK_CARD_KINDS.has(partKind) || /(?:question|prompt|banner|ask|think)/i.test(pid));

          for (const text of texts) {
            const normDrawn = normalizeThinkCompareText(text);
            let matched = Boolean(normPrompt && normDrawn && normDrawn === normPrompt);
            if (!matched) {
              const drawnWords = countSpokenWords(text);
              const drawnContent = extractContentTokensForThinkCheck(text);
              let sharedCount = 0;
              for (const tok of drawnContent) {
                if (promptContent.has(tok)) sharedCount += 1;
              }
              if (text.includes('?')) {
                const condA = promptContent.size > 0
                  && sharedCount >= 2
                  && (
                    (sharedCount / promptContent.size) >= 0.4
                    || (drawnWords >= 4 && drawnContent.size > 0 && (sharedCount / Math.min(drawnContent.size, promptContent.size)) >= 0.4)
                  );
                const condDefaultCard = stop.rawPrompt == null
                  && isThinkTarget
                  && isTextOnlyQuestionCard
                  && drawnWords >= 4
                  && /\?\s*$/.test(text);
                matched = condA || condDefaultCard;
              } else {
                matched = DUPLICATE_THINK_PROMPT_CUE_RE.test(text)
                  && promptContent.size > 0
                  && drawnContent.size > 0
                  && sharedCount >= 3
                  && (sharedCount / promptContent.size) >= 0.5
                  && (sharedCount / drawnContent.size) >= 0.5;
              }
            }
            if (!matched) continue;

            const dedupKey = `${beatId}:${pid}:${text}`;
            if (reported.has(dedupKey)) continue;
            reported.add(dedupKey);
            fails.push({
              rule: 'duplicate-think-prompt-part',
              field: stop.stopPath,
              msg: `beat "${beatId}" draws duplicate question text ${JSON.stringify(text)} in visible part "${pid}" on a ${stop.kind} stop`,
              fix: `observed hand-drawn question ${JSON.stringify(text)} in part "${pid}" (limit: 0 hand-drawn question banners on ${stop.kind} stops): remove hand-drawn question text from assets.js — the engine draws the Q-B question card automatically; point think.target at the visual scene part`,
            });
          }
        }
      }
    }
  }
}

const SPOKEN_UNITS_MAP = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const SPOKEN_TENS_MAP = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SPOKEN_SCALES_MAP = {
  hundred: 100, thousand: 1000, million: 1e6,
};
const SPOKEN_FRACTIONS_MAP = {
  half: 0.5, halves: 0.5,
  third: 1 / 3, thirds: 1 / 3,
  quarter: 0.25, quarters: 0.25,
  fourth: 0.25, fourths: 0.25,
  fifth: 0.2, fifths: 0.2,
  tenth: 0.1, tenths: 0.1,
};
const SPOKEN_ORDINAL_SKIP = new Set([
  'first', 'second', 'third', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth',
  'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'thirtieth', 'fortieth',
  'fiftieth', 'sixtieth', 'seventieth', 'eightieth', 'ninetieth',
]);

function extractSpokenNumbers(text) {
  const plain = stripPauseTags(text);
  if (!plain) return [];
  const BOUNDARY_PUNCT_RE = /[,.;:!?—–]/;
  const rawTokens = plain.replace(/([—–]+)/g, '$1 ').split(/\s+/);
  const tokens = [];
  for (const raw of rawTokens) {
    if (!raw) continue;
    const leadMatch = /^[,.;:!?—–()"'“”‘’[\]]+/.exec(raw);
    if (leadMatch && BOUNDARY_PUNCT_RE.test(leadMatch[0]) && tokens.length > 0) {
      tokens[tokens.length - 1].breaksAfter = true;
    }
    const trailMatch = /[,.;:!?—–()"'“”‘’[\]]+$/.exec(raw);
    const breaksAfter = Boolean(trailMatch && BOUNDARY_PUNCT_RE.test(trailMatch[0]));
    const cleaned = raw.replace(/^[,.;:!?—–()"'“”‘’[\]]+|[,.;:!?—–()"'“”‘’[\]]+$/g, '');
    if (!cleaned) {
      if (BOUNDARY_PUNCT_RE.test(raw) && tokens.length > 0) {
        tokens[tokens.length - 1].breaksAfter = true;
      }
      continue;
    }
    const low = cleaned.toLowerCase();
    if (/^[a-z]+-[a-z]+$/.test(low)) {
      const [a, b] = low.split('-');
      if (Object.hasOwn(SPOKEN_TENS_MAP, a) && Object.hasOwn(SPOKEN_UNITS_MAP, b) && SPOKEN_UNITS_MAP[b] >= 1 && SPOKEN_UNITS_MAP[b] <= 9) {
        tokens.push({ word: low, compoundVal: SPOKEN_TENS_MAP[a] + SPOKEN_UNITS_MAP[b], breaksAfter });
      } else {
        tokens.push({ word: a, breaksAfter: false }, { word: b, breaksAfter });
      }
      continue;
    }
    tokens.push({ word: low, breaksAfter });
  }

  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    const w = tok.word;
    if (/^\d+(?:st|nd|rd|th)$/i.test(w) || SPOKEN_ORDINAL_SKIP.has(w)) {
      i += 1;
      continue;
    }

    if (tok.compoundVal !== undefined || Object.hasOwn(SPOKEN_UNITS_MAP, w) || Object.hasOwn(SPOKEN_TENS_MAP, w) || Object.hasOwn(SPOKEN_SCALES_MAP, w)) {
      const startIdx = i;
      let total = 0;
      let cur = 0;
      let state = 'start';
      let hasHundred = false;
      let lastScale = Infinity;
      let lastBreaksAfter = false;
      while (i < tokens.length) {
        if (state !== 'start' && lastBreaksAfter) break;
        const curTok = tokens[i];
        const cw = curTok.word;
        if (curTok.compoundVal !== undefined) {
          if (state === 'start' || state === 'hundred' || state === 'scale') {
            cur += curTok.compoundVal;
            state = 'compound';
            lastBreaksAfter = curTok.breaksAfter;
            i += 1;
          } else {
            break;
          }
        } else if (Object.hasOwn(SPOKEN_UNITS_MAP, cw)) {
          const uVal = SPOKEN_UNITS_MAP[cw];
          if (state === 'start') {
            cur = uVal;
            state = 'unit';
          } else if (state === 'ten' && uVal >= 1 && uVal <= 9) {
            cur += uVal;
            state = 'compound';
          } else if ((state === 'hundred' || state === 'scale') && uVal >= 1) {
            cur += uVal;
            state = 'unit';
          } else {
            break;
          }
          lastBreaksAfter = curTok.breaksAfter;
          i += 1;
        } else if (Object.hasOwn(SPOKEN_TENS_MAP, cw)) {
          if (state === 'start' || state === 'hundred' || state === 'scale') {
            cur += SPOKEN_TENS_MAP[cw];
            state = 'ten';
            lastBreaksAfter = curTok.breaksAfter;
            i += 1;
          } else {
            break;
          }
        } else if (cw === 'hundred') {
          if (state === 'start') {
            cur = 100;
            hasHundred = true;
            state = 'hundred';
          } else if (!hasHundred && state === 'unit' && cur >= 1 && cur <= 19) {
            cur *= 100;
            hasHundred = true;
            state = 'hundred';
          } else {
            break;
          }
          lastBreaksAfter = curTok.breaksAfter;
          i += 1;
        } else if (cw === 'thousand' || cw === 'million') {
          const scale = SPOKEN_SCALES_MAP[cw];
          if (scale < lastScale && (state === 'start' || (cur > 0 && (state === 'unit' || state === 'ten' || state === 'compound' || state === 'hundred')))) {
            total += (state === 'start' ? 1 : cur) * scale;
            cur = 0;
            hasHundred = false;
            lastScale = scale;
            state = 'scale';
            lastBreaksAfter = curTok.breaksAfter;
            i += 1;
          } else {
            break;
          }
        } else if (cw === 'and' && (state === 'hundred' || state === 'scale') && !curTok.breaksAfter && i + 1 < tokens.length) {
          const nextTok = tokens[i + 1];
          const nextIsValid = nextTok.compoundVal !== undefined
            || (Object.hasOwn(SPOKEN_UNITS_MAP, nextTok.word) && SPOKEN_UNITS_MAP[nextTok.word] >= 1)
            || Object.hasOwn(SPOKEN_TENS_MAP, nextTok.word);
          const afterNext = tokens[i + 2]?.word;
          const repeatsScale = (state === 'hundred' && afterNext === 'hundred')
            || (state === 'scale' && afterNext && Object.hasOwn(SPOKEN_SCALES_MAP, afterNext) && SPOKEN_SCALES_MAP[afterNext] >= lastScale);
          if (nextIsValid && !repeatsScale) {
            lastBreaksAfter = false;
            i += 1;
          } else {
            break;
          }
        } else {
          break;
        }
      }
      let val = total + cur;

      // Trailing fraction like "one tenth", "three quarters", "two and a half"
      if (!lastBreaksAfter && i < tokens.length) {
        if (Object.hasOwn(SPOKEN_FRACTIONS_MAP, tokens[i].word)) {
          val *= SPOKEN_FRACTIONS_MAP[tokens[i].word];
          i += 1;
        } else if (
          i + 2 < tokens.length
          && tokens[i].word === 'and' && !tokens[i].breaksAfter
          && (tokens[i + 1].word === 'a' || tokens[i + 1].word === 'an') && !tokens[i + 1].breaksAfter
          && Object.hasOwn(SPOKEN_FRACTIONS_MAP, tokens[i + 2].word)
        ) {
          val += SPOKEN_FRACTIONS_MAP[tokens[i + 2].word];
          i += 3;
        } else if (tokens[i].word === 'point' && !tokens[i].breaksAfter) {
          let decStr = '';
          let k = i + 1;
          while (k < tokens.length) {
            const dTok = tokens[k];
            const dw = dTok.word;
            if (/^\d+$/.test(dw)) {
              decStr += dw;
              k += 1;
            } else if (dw === 'oh') {
              decStr += '0';
              k += 1;
            } else if (Object.hasOwn(SPOKEN_UNITS_MAP, dw) && SPOKEN_UNITS_MAP[dw] < 10) {
              decStr += String(SPOKEN_UNITS_MAP[dw]);
              k += 1;
            } else {
              break;
            }
            if (dTok.breaksAfter) break;
          }
          if (decStr) {
            val += Number(`0.${decStr}`);
            i = k;
          }
        }
      }

      if (Number.isFinite(val)) out.push({ value: Number(val.toFixed(6)), wordIdx: startIdx });
      continue;
    }

    if (w === 'point' && !tok.breaksAfter && i + 1 < tokens.length) {
      let decStr = '';
      let k = i + 1;
      while (k < tokens.length) {
        const dTok = tokens[k];
        const dw = dTok.word;
        if (/^\d+$/.test(dw)) { decStr += dw; k += 1; }
        else if (dw === 'oh') { decStr += '0'; k += 1; }
        else if (Object.hasOwn(SPOKEN_UNITS_MAP, dw) && SPOKEN_UNITS_MAP[dw] < 10) { decStr += String(SPOKEN_UNITS_MAP[dw]); k += 1; }
        else break;
        if (dTok.breaksAfter) break;
      }
      if (decStr) {
        out.push({ value: Number(`0.${decStr}`), wordIdx: i });
        i = k;
        continue;
      }
    }

    const numMatch = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?%?$/.exec(w);
    if (numMatch) {
      const cleanNum = Number(`${numMatch[1].replace(/,/g, '')}${numMatch[2] ? `.${numMatch[2]}` : ''}`);
      if (Number.isFinite(cleanNum)) out.push({ value: cleanNum, wordIdx: i });
    }
    i += 1;
  }
  return out;
}

function isMonotonicSequenceSliceValid(slice) {
  if (!Array.isArray(slice) || slice.length < 3) return false;
  const vals = slice.map((s) => s.value);
  if (vals.every((v) => Number.isInteger(v) && v >= 1800 && v <= 2100)) return false;

  const diffs = [];
  for (let i = 1; i < vals.length; i++) {
    diffs.push(vals[i] - vals[i - 1]);
  }
  const inc = diffs.every((d) => d > 0);
  const dec = diffs.every((d) => d < 0);
  if (!inc && !dec) return false;

  // Exclude ordinary unit counts like 1, 2, 3, 4
  if (diffs.every((d) => Math.abs(Math.abs(d) - 1) <= 1e-6)) return false;

  if (vals.every((v) => v > 0)) {
    const ratios = [];
    for (let i = 1; i < vals.length; i++) ratios.push(vals[i] / vals[i - 1]);
    if (inc && ratios.every((r) => r >= 1.5)) {
      const minR = Math.min(...ratios);
      const maxR = Math.max(...ratios);
      if (vals.length >= 4 || maxR / minR <= 4.0) return true;
    }
    if (dec && ratios.every((r) => r <= 0.67)) {
      const inv = ratios.map((r) => 1 / r);
      const minInv = Math.min(...inv);
      const maxInv = Math.max(...inv);
      if (vals.length >= 4 || maxInv / minInv <= 4.0) return true;
    }
  }

  const absDiffs = diffs.map((d) => Math.abs(d));
  const minD = Math.min(...absDiffs);
  const maxD = Math.max(...absDiffs);
  if (minD >= 2 && maxD / minD <= 1.25) return true;

  return false;
}

function findMonotonicGrowthDecaySequence(nums) {
  if (!Array.isArray(nums) || nums.length < 3) return null;
  let best = null;
  for (let i = 0; i <= nums.length - 3; i++) {
    for (let j = nums.length; j >= i + 3; j--) {
      const slice = nums.slice(i, j);
      let gapOk = true;
      for (let k = 1; k < slice.length; k++) {
        if (slice[k].wordIdx - slice[k - 1].wordIdx > 14) {
          gapOk = false;
          break;
        }
      }
      if (!gapOk) continue;
      if (isMonotonicSequenceSliceValid(slice)) {
        if (!best || slice.length > best.length) best = slice;
        break;
      }
    }
  }
  return best;
}

function extractClauseTaggedSpokenNumbers(interpNarr, pointPauseSec = DEFAULT_POINT_PAUSE_SEC) {
  const segs = parsePauseSegments(String(interpNarr || ''), { pointPauseSec });
  const out = [];
  let ci = 0;
  let wordOffset = 0;
  for (const seg of segs) {
    if (seg.kind !== 'speech') continue;
    const nums = extractSpokenNumbers(seg.text);
    for (const item of nums) {
      out.push({ value: item.value, wordIdx: wordOffset + item.wordIdx, clauseIdx: ci });
    }
    wordOffset += Math.max(1, countSpokenWords(seg.text) + 2);
    ci += 1;
  }
  return out;
}

function extractNumericValuesFromLabel(text) {
  const cleaned = String(text || '').replace(/(?:->|=>|→)+/g, ' , ');
  return new Set(extractSpokenNumbers(cleaned).map((x) => x.value));
}

function countSeqValuesMatchedInSet(seq, valSet) {
  if (!valSet || valSet.size === 0) return 0;
  const distinctSeq = [];
  for (const item of seq) {
    if (!distinctSeq.some((v) => Math.abs(v - item.value) <= 1e-6)) {
      distinctSeq.push(item.value);
    }
  }
  let matched = 0;
  for (const sv of distinctSeq) {
    for (const lv of valSet) {
      if (Math.abs(sv - lv) <= 1e-6) {
        matched += 1;
        break;
      }
    }
  }
  return matched;
}

function findSubsequenceMatchingValues(nums, labelValueSet) {
  if (!Array.isArray(nums) || nums.length < 3 || !labelValueSet || labelValueSet.size < 2) return null;
  const capped = nums.slice(0, 32);
  let best = null;
  const search = (startIdx, current) => {
    if (current.length >= 3) {
      if (isMonotonicSequenceSliceValid(current) && countSeqValuesMatchedInSet(current, labelValueSet) >= 2) {
        if (!best || current.length > best.length) best = current.slice();
      }
    }
    if (current.length >= 6) return;
    const last = current[current.length - 1];
    const prev = current.length >= 2 ? current[current.length - 2] : null;
    const dir = prev ? Math.sign(last.value - prev.value) : 0;
    for (let i = startIdx; i < capped.length; i++) {
      const cand = capped[i];
      if (last) {
        if (cand.wordIdx - last.wordIdx > 20) break;
        const stepDir = Math.sign(cand.value - last.value);
        if (stepDir === 0) continue;
        if (dir !== 0 && stepDir !== dir) continue;
      }
      current.push(cand);
      search(i + 1, current);
      current.pop();
    }
  };
  search(0, []);
  return best;
}

function runSpokenSequenceTextOnlyCheck(episode, assetsInfo, numbers, warns, cues = null, pointPauseSec = DEFAULT_POINT_PAUSE_SEC) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const tracker = collectBeatVisiblePartsTracker();
  let cursorSec = 0;

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const sp = `scenes[${si}]`;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scProbes = { ...(assetsInfo.global.partProbes || {}), ...(scChunk?.partProbes || {}) };
    tracker.seedScene(sc);

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      const beatId = String(beat.id || bp);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec, numbers });
      cursorSec = bt.end;
      tracker.applyBeat(beat);

      const rawNarr = collectBeatNarrationText(beat);
      const interpNarr = isPlainObject(numbers) ? interpolateNumbersInText(rawNarr, numbers) : rawNarr;
      const nums = extractClauseTaggedSpokenNumbers(interpNarr, resolvedPointPauseSec);
      if (nums.length < 3) continue;

      const showsList = Array.isArray(beat.shows) ? beat.shows : [];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];

      const collectPartIdsForClauseRange = (minClause, maxClause) => {
        const ids = new Set();
        const addIds = (val) => {
          for (const id of extractPartIds(val)) ids.add(id);
        };
        const matchesClause = (atSpec, leadAdvance) => {
          if (minClause == null || maxClause == null || atSpec == null) return true;
          const bucket = resolveLintClauseBucket(atSpec, bt, leadAdvance);
          const m = /^clause:(\d+)$/i.exec(bucket);
          if (!m) return true;
          const ci = Number(m[1]);
          return ci >= minClause && ci <= maxClause;
        };
        for (const sh of showsList) {
          if (!isPlainObject(sh) || !matchesClause(sh.at, undefined)) continue;
          addIds(sh.target);
          addIds(sh.targets);
        }
        const addEv = (ev, atSpec, leadAdvance) => {
          if (!isPlainObject(ev) || !matchesClause(atSpec, leadAdvance)) return;
          const fEv = extractAuthoredFocusAndTwins(ev);
          for (const t of fEv.targets) addIds(t);
          for (const tw of fEv.declaredTwins) addIds(tw);
          for (const k of ['reveal', 'show', 'solo']) addIds(ev[k]);
          if (isPlainObject(ev.replace)) addIds(ev.replace.in);
          const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
          if (shot && !shot.invalid) {
            addIds(shot.target);
            addIds(shot.to);
            addIds(shot.part);
            addIds(shot.show);
          }
        };
        addEv(beat, undefined, undefined);
        for (const sub of subCues) addEv(sub, sub?.at, sub?.leadAdvance);
        if (ids.size === 0) {
          for (const id of tracker.currentActive()) ids.add(id);
        }
        return ids;
      };

      const hasCutawayForClauseRange = (minClause, maxClause) => {
        if (beat.cutaway) return true;
        const inRange = (atSpec, leadAdvance) => {
          if (minClause == null || maxClause == null || atSpec == null) return true;
          const bucket = resolveLintClauseBucket(atSpec, bt, leadAdvance);
          const m = /^clause:(\d+)$/i.exec(bucket);
          if (!m) return true;
          const ci = Number(m[1]);
          return ci >= minClause && ci <= maxClause;
        };
        if (showsList.some((sh) => isPlainObject(sh) && (sh.cutaway === true || String(sh.kind || '').toLowerCase() === 'cutaway') && inRange(sh.at, undefined))) {
          return true;
        }
        if (subCues.some((sub) => isPlainObject(sub) && sub.cutaway && inRange(sub.at, sub.leadAdvance))) {
          return true;
        }
        return false;
      };

      const inspectPartsForRange = (seqSlice) => {
        const minCl = seqSlice ? Math.min(...seqSlice.map((s) => s.clauseIdx)) : null;
        const maxCl = seqSlice ? Math.max(...seqSlice.map((s) => s.clauseIdx)) : null;
        let partIds = collectPartIdsForClauseRange(minCl, maxCl);
        if (partIds.size === 0 && minCl != null) {
          partIds = collectPartIdsForClauseRange(null, null);
        }
        let partHasCutaway = false;
        let hasProbedOrTextPart = false;
        let anyPartGeomChanged = false;
        let staticGeomCount = 0;
        const inspectedIds = [];
        const singleLabelSets = [];
        const combinedLabelValues = new Set();

        for (const pid of partIds) {
          const def = scParts[pid];
          const probe = scProbes[pid];
          if (!def && !probe) continue;
          if (isPlainObject(def) && (def.cutaway === true || String(def.kind || '').toLowerCase() === 'cutaway')) {
            partHasCutaway = true;
            break;
          }
          inspectedIds.push(pid);
          const hasStaticText = isPlainObject(def) && (def.text != null || def.label != null || def.math != null);
          if ((probe?.hasDraw && !probe.threw) || hasStaticText) {
            hasProbedOrTextPart = true;
          }
          const seenPartTexts = new Set();
          const partTexts = [];
          const recordTexts = (pInfo) => {
            for (const s of collectPartDrawnTextStrings(def, pInfo, numbers)) {
              if (!seenPartTexts.has(s)) {
                seenPartTexts.add(s);
                partTexts.push(s);
              }
            }
          };

          if (typeof assetsInfo.probePart === 'function' && isPlainObject(def) && typeof def.draw === 'function') {
            hasProbedOrTextPart = true;
            const startClause = minCl != null ? minCl : 0;
            const endClause = maxCl != null ? maxCl : Math.max(0, bt.clauses.length - 1);
            const earlyInfo = assetsInfo.probePart(def, {
              beat: { id: beatId },
              clauseIdx: startClause,
              speechP: 0.05,
              beatP: 0.05,
              clauseP: 0.05,
              beatT: 0.2,
              clauseT: 0.1,
            });
            const lateInfo = assetsInfo.probePart(def, {
              beat: { id: beatId },
              clauseIdx: endClause,
              speechP: 0.95,
              beatP: 0.95,
              clauseP: 0.95,
              beatT: 3.8,
              clauseT: 1.9,
            });
            recordTexts(earlyInfo);
            recordTexts(lateInfo);
            const earlyHasGeom = Boolean(earlyInfo && !earlyInfo.threw && earlyInfo.geomSigCalls.length > 0);
            const lateHasGeom = Boolean(lateInfo && !lateInfo.threw && lateInfo.geomSigCalls.length > 0);
            if ((earlyHasGeom || lateHasGeom) && earlyInfo.geomSignature !== lateInfo.geomSignature) {
              anyPartGeomChanged = true;
            }
            if (lateInfo && !lateInfo.threw) {
              staticGeomCount += Math.max(lateInfo.shapeOpCount || 0, lateInfo.partCallCount || 0);
            } else if (probe && !probe.threw) {
              staticGeomCount += Math.max(probe.shapeOpCount || 0, probe.partCallCount || 0);
            }
          } else {
            recordTexts(probe);
            if (probe && !probe.threw) {
              staticGeomCount += Math.max(probe.shapeOpCount || 0, probe.partCallCount || 0);
            }
          }

          for (const txt of partTexts) {
            const vals = extractNumericValuesFromLabel(txt);
            if (vals.size > 0) {
              singleLabelSets.push(vals);
              for (const v of vals) combinedLabelValues.add(v);
            }
          }
        }

        return {
          minCl,
          maxCl,
          partHasCutaway,
          hasProbedOrTextPart,
          anyPartGeomChanged,
          staticGeomCount,
          inspectedIds,
          singleLabelSets,
          combinedLabelValues,
        };
      };

      let seq = findMonotonicGrowthDecaySequence(nums);
      let inspection = inspectPartsForRange(seq);
      if (!seq) {
        for (const labelSet of inspection.singleLabelSets) {
          if (labelSet.size < 2) continue;
          const matchedSub = findSubsequenceMatchingValues(nums, labelSet);
          if (matchedSub) {
            seq = matchedSub;
            inspection = inspectPartsForRange(seq);
            break;
          }
        }
      }
      if (!seq) continue;
      if (hasCutawayForClauseRange(inspection.minCl, inspection.maxCl)) continue;
      if (inspection.partHasCutaway || !inspection.hasProbedOrTextPart || inspection.anyPartGeomChanged) continue;

      const hasNumberStripLabel = inspection.singleLabelSets.some((vs) => countSeqValuesMatchedInSet(seq, vs) >= 2);
      const hasMatchingSequenceText = hasNumberStripLabel
        || countSeqValuesMatchedInSet(seq, inspection.combinedLabelValues) >= 2;
      if (!hasMatchingSequenceText) continue;

      const maxSpoken = Math.max(...seq.map((s) => s.value));
      const minMarks = Math.max(4, seq.length);
      if (hasNumberStripLabel || inspection.staticGeomCount < minMarks || inspection.staticGeomCount < maxSpoken) {
        const seqLabel = seq.map((s) => s.value).join(', ');
        const partLabel = inspection.inspectedIds.join(', ');
        warns.push({
          rule: 'spoken-sequence-text-only',
          field: bp,
          msg: `beat "${beatId}" speaks monotonic sequence [${seqLabel}] matching text label while shown/focused part(s) (${partLabel}) stay static (${inspection.staticGeomCount} non-text geometric mark(s), max ${maxSpoken}) with no cutaway`,
          fix: `observed static geometry (${inspection.staticGeomCount} mark(s)) for sequence [${seqLabel}]: animate drawn growth across the beat or draw changing quantities in a field sized for the largest spoken count, not only as a text strip`,
        });
      }
    }
  }
}

const VERBAL_TIC_GLUE_WORDS = new Set([
  'a', 'an', 'the', 'in', 'on', 'at', 'to', 'of', 'for', 'by', 'with', 'from', 'as',
  'it', 'this', 'that', 'these', 'those', 'we', 'you', 'they', 'he', 'she', 'i',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'has', 'have', 'had', 'do', 'does', 'did',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
]);
const TIC_SUBORDINATORS = new Set([
  'if', 'when', 'whenever', 'while', 'whilst', 'although', 'though', 'because',
  'since', 'unless', 'until', 'before', 'after', 'once', 'as', 'where', 'wherever', 'whether',
]);
const TIC_PREPOSITIONS = new Set([
  'in', 'on', 'at', 'to', 'of', 'for', 'by', 'with', 'without', 'from', 'under', 'over',
  'across', 'between', 'through', 'inside', 'outside', 'along', 'around', 'during',
  'above', 'below', 'beside', 'near', 'into', 'onto', 'toward', 'towards',
]);
const TIC_COORD_CONNECTORS = new Set([
  'and', 'but', 'or', 'yet', 'nor', 'then', 'also', 'still', 'however', 'therefore', 'instead', 'meanwhile',
]);

function isDetachableOpenerWords(words) {
  if (!Array.isArray(words) || words.length < 1 || words.length > 4) return false;
  const first = words[0];
  if (TIC_SUBORDINATORS.has(first) || TIC_PREPOSITIONS.has(first) || TIC_COORD_CONNECTORS.has(first)) {
    return false;
  }
  if (words.length === 1 && VERBAL_TIC_GLUE_WORDS.has(first)) return false;
  if (words.length === 2 && words.every((w) => VERBAL_TIC_GLUE_WORDS.has(w))) return false;
  return true;
}

function normalizeTicPhrase(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/["'“”‘’()[\]]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeTicWords(raw) {
  return normalizeTicPhrase(raw)
    .replace(/[?,.;:!—–-]+$/g, '')
    .replace(/^[?,.;:!—–-]+/g, '')
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9']+$/gi, ''))
    .filter(Boolean);
}

function buildPrefixCandidates(words) {
  const out = [];
  for (const len of [4, 3, 2]) {
    if (words.length >= len) {
      const slice = words.slice(0, len);
      if (!isDetachableOpenerWords(slice)) continue;
      out.push(slice.join(' '));
    }
  }
  return out;
}

function extractBeatTicCandidates(plainText) {
  const text = String(plainText || '').replace(/\s+/g, ' ').trim();
  const tags = [];
  const openers = [];
  let firstSentenceWords = [];
  let firstSentencePunctOpener = null;
  if (!text) return { tags, openers, firstSentenceWords, firstSentencePunctOpener, plainPrefixes: [] };

  let sentStart = 0;
  let sentIdx = 0;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    const isEnd = i === text.length || ch === '.' || ch === '!' || ch === '?';
    if (!isEnd) continue;
    const rawSeg = text.slice(sentStart, i).trim();
    if (sentIdx === 0 && rawSeg) {
      firstSentenceWords = tokenizeTicWords(rawSeg);
    }
    if (ch === '?' && rawSeg) {
      const segWords = tokenizeTicWords(rawSeg);
      if (segWords.length >= 1 && segWords.length <= 4) {
        tags.push({ phrase: `${segWords.join(' ')}?`, offset: sentStart, isFirstSentence: sentIdx === 0 });
      } else {
        const parts = rawSeg.split(/[,;—–:]/);
        if (parts.length > 1) {
          const tailWords = tokenizeTicWords(parts[parts.length - 1]);
          if (tailWords.length >= 1 && tailWords.length <= 4) {
            const tailOffset = sentStart + rawSeg.lastIndexOf(parts[parts.length - 1]);
            tags.push({ phrase: `${tailWords.join(' ')}?`, offset: Math.max(sentStart, tailOffset), isFirstSentence: sentIdx === 0 });
          }
        }
      }
    }
    if (rawSeg) {
      const openerMatch = /^([^,.;:!?—–]+?)(?:[,—–:!])/.exec(rawSeg);
      const rawCandidate = openerMatch ? openerMatch[1] : (ch === '!' ? rawSeg : null);
      if (rawCandidate) {
        const openerWords = tokenizeTicWords(rawCandidate);
        if (isDetachableOpenerWords(openerWords)) {
          const phrase = openerWords.join(' ');
          const entry = { phrase, offset: sentStart, isFirstSentence: sentIdx === 0 };
          openers.push(entry);
          if (sentIdx === 0 && !firstSentencePunctOpener) {
            firstSentencePunctOpener = phrase;
          }
        }
      }
    }
    if (rawSeg || ch === '.' || ch === '!' || ch === '?') sentIdx += 1;
    sentStart = i + 1;
  }

  const plainPrefixes = buildPrefixCandidates(firstSentenceWords);
  return { tags, openers, firstSentenceWords, firstSentencePunctOpener, plainPrefixes };
}

function resolveEpisodeEntryMatch(entry, manifestDir, epDir, episodePath, curId) {
  if (!isPlainObject(entry)) return false;
  if (curId && entry.id && String(entry.id) === curId) return true;
  const rawRef = entry.path;
  if (typeof rawRef !== 'string' || !rawRef.trim()) return false;
  const bases = [manifestDir, epDir, process.cwd()].filter(Boolean);
  for (const base of bases) {
    const resolved = path.isAbsolute(rawRef) ? path.resolve(rawRef) : path.resolve(base, rawRef);
    const epCandidate = resolved.endsWith('.json') ? resolved : path.join(resolved, 'episode.json');
    if (epCandidate === episodePath || resolved === epDir) return true;
  }
  return false;
}

function loadSeriesManifestForEpisode(epDir, episodePath, episode, localSeriesDoc, opts = {}) {
  if (typeof opts.seriesFile === 'string' && opts.seriesFile.trim()) {
    const abs = path.resolve(epDir, opts.seriesFile.trim());
    if (fs.existsSync(abs)) {
      try {
        const doc = JSON.parse(fs.readFileSync(abs, 'utf8'));
        if (isPlainObject(doc)) return { doc, manifestDir: path.dirname(abs) };
      } catch {}
    }
  }

  const epSeriesFile = episode?.series?.file || episode?.meta?.seriesFile;
  if (typeof epSeriesFile === 'string' && epSeriesFile.trim()) {
    const abs = path.resolve(epDir, epSeriesFile.trim());
    if (fs.existsSync(abs)) {
      try {
        const doc = JSON.parse(fs.readFileSync(abs, 'utf8'));
        if (isPlainObject(doc)) return { doc, manifestDir: path.dirname(abs) };
      } catch {}
    }
  }

  if (isPlainObject(localSeriesDoc)) {
    return { doc: localSeriesDoc, manifestDir: epDir };
  }

  const parentSeriesPath = path.join(path.dirname(epDir), 'series.json');
  if (fs.existsSync(parentSeriesPath)) {
    try {
      const doc = JSON.parse(fs.readFileSync(parentSeriesPath, 'utf8'));
      if (isPlainObject(doc) && Array.isArray(doc.episodes)) {
        const curId = String(episode?.meta?.id || episode?.id || '');
        const manifestDir = path.dirname(parentSeriesPath);
        if (doc.episodes.some((e) => resolveEpisodeEntryMatch(e, manifestDir, epDir, episodePath, curId))) {
          return { doc, manifestDir };
        }
      }
    } catch {}
  }

  const seriesDir = getSeriesDir(opts.env || process.env);
  const rawSlug = typeof episode?.series === 'string'
    ? episode.series
    : (episode?.series?.slug || episode?.series?.name || episode?.series?.id || episode?.meta?.series || '');
  const slug = String(rawSlug || '').trim();
  if (slug) {
    const slugPath = path.join(seriesDir, `${slug}.json`);
    if (fs.existsSync(slugPath)) {
      try {
        const doc = JSON.parse(fs.readFileSync(slugPath, 'utf8'));
        if (isPlainObject(doc)) return { doc, manifestDir: seriesDir };
      } catch {}
    }
  }

  if (fs.existsSync(seriesDir)) {
    try {
      const curId = String(episode?.meta?.id || episode?.id || '');
      for (const fname of fs.readdirSync(seriesDir)) {
        if (!fname.endsWith('.json')) continue;
        const full = path.join(seriesDir, fname);
        try {
          const doc = JSON.parse(fs.readFileSync(full, 'utf8'));
          if (isPlainObject(doc) && Array.isArray(doc.episodes)) {
            if (doc.episodes.some((e) => resolveEpisodeEntryMatch(e, seriesDir, epDir, episodePath, curId))) {
              return { doc, manifestDir: seriesDir };
            }
          }
        } catch {}
      }
    } catch {}
  }

  return null;
}

function readEpisodeOpeningNarrationFromEntry(entry, manifestDir, epDir) {
  const rawRef = entry.path;
  if (typeof rawRef !== 'string' || !rawRef.trim()) return null;
  const bases = [manifestDir, epDir, process.cwd()].filter(Boolean);
  let targetJsonPath = null;
  for (const base of bases) {
    const cand = path.isAbsolute(rawRef) ? path.resolve(rawRef) : path.resolve(base, rawRef);
    if (fs.existsSync(cand)) {
      const st = fs.statSync(cand);
      if (st.isFile() && path.extname(cand).toLowerCase() === '.json') {
        targetJsonPath = cand;
        break;
      }
      if (st.isDirectory()) {
        const inner = path.join(cand, 'episode.json');
        if (fs.existsSync(inner)) {
          targetJsonPath = inner;
          break;
        }
      }
    }
  }
  if (!targetJsonPath) return null;

  let prevEp;
  try {
    prevEp = JSON.parse(fs.readFileSync(targetJsonPath, 'utf8'));
  } catch {
    return null;
  }
  if (!isPlainObject(prevEp)) return null;

  const prevDir = path.dirname(targetJsonPath);
  const numRel = typeof prevEp.numbersFile === 'string'
    ? prevEp.numbersFile
    : (typeof prevEp.meta?.numbersFile === 'string' ? prevEp.meta.numbersFile : 'numbers.json');
  const numPath = path.isAbsolute(numRel) ? numRel : path.join(prevDir, numRel);
  let prevNumbers = null;
  if (fs.existsSync(numPath)) {
    try {
      const parsedNums = JSON.parse(fs.readFileSync(numPath, 'utf8'));
      if (isPlainObject(parsedNums)) prevNumbers = parsedNums;
    } catch {}
  }

  const prevBeats = collectEpisodeAuthoredBeats(prevEp, prevNumbers);
  return prevBeats.length > 0 ? prevBeats[0].authoredPlain : null;
}

function resolvePreviousSeriesOpener(episode, epDir, episodePath, seriesCtx) {
  const rawPart = episode?.meta?.part ?? episode?.part ?? episode?.series?.part;
  let curPart = toFiniteNumber(rawPart);
  const curId = String(episode?.meta?.id || episode?.id || '');
  const epList = Array.isArray(seriesCtx?.doc?.episodes) ? seriesCtx.doc.episodes : [];
  if (curPart == null && epList.length) {
    const matched = epList.find((e) => resolveEpisodeEntryMatch(e, seriesCtx.manifestDir, epDir, episodePath, curId));
    if (matched) curPart = toFiniteNumber(matched.part);
  }
  if (curPart != null && (!Number.isInteger(curPart) || curPart < 2)) {
    return null;
  }

  const direct = episode?.meta?.prevOpener
    ?? episode?.meta?.previousOpener
    ?? episode?.series?.prevOpener
    ?? episode?.series?.previousOpener
    ?? episode?.prevOpener;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();

  if (!epList.length || !Number.isInteger(curPart) || curPart < 2) return null;
  const prevEntry = epList.find((e) => Number(e?.part) === curPart - 1) || null;
  if (!isPlainObject(prevEntry)) return null;

  const cand = prevEntry.opener ?? prevEntry.openingLine ?? prevEntry.firstBeatNarration ?? prevEntry.hook;
  if (typeof cand === 'string' && cand.trim()) return cand.trim();

  return readEpisodeOpeningNarrationFromEntry(prevEntry, seriesCtx?.manifestDir || epDir, epDir);
}

function runVerbalTicCheck(episode, epDir, episodePath, seriesCtx, durationEst, cues, numbers, warns) {
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const beatDurMap = new Map();
  if (Array.isArray(durationEst?.beats)) {
    for (const b of durationEst.beats) {
      if (b?.beatId) beatDurMap.set(b.beatId, Number(b.estDurSec) || 0);
    }
  }

  const beatsInfo = [];
  let cursor = 0;
  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const rawText = interpolateNumbersInText(collectBeatNarrationText(beat), numbers);
      const plain = stripPauseTags(rawText);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const cueWin = getCueBeatWindow(beatCue);
      const estDur = beatDurMap.get(beatId) ?? Math.max(4, countSpokenWords(plain) * (60 / 135));
      const tStart = cueWin ? cueWin.startSec : cursor;
      const tEnd = cueWin ? cueWin.endSec : cursor + estDur;
      cursor = Math.max(cursor + estDur, tEnd);

      const extracted = extractBeatTicCandidates(plain);
      const timeAtOffset = (offset) => {
        const frac = plain.length > 0 ? Math.min(1, Math.max(0, offset / plain.length)) : 0;
        return tStart + (tEnd - tStart) * frac;
      };
      beatsInfo.push({
        beatIndex: beatsInfo.length,
        bp,
        beatId,
        plain,
        tStart,
        tEnd,
        tags: extracted.tags.map((x) => ({ phrase: x.phrase, t: timeAtOffset(x.offset), isFirstSentence: x.isFirstSentence })),
        openers: extracted.openers.map((x) => ({ phrase: x.phrase, t: timeAtOffset(x.offset), isFirstSentence: x.isFirstSentence })),
        firstSentencePunctOpener: extracted.firstSentencePunctOpener,
        plainPrefixes: extracted.plainPrefixes,
      });
    }
  }

  if (beatsInfo.length === 0) return;

  const emitted = new Set();
  const emitTic = (key, field, msg, fix) => {
    if (emitted.has(key)) return;
    emitted.add(key);
    warns.push({ rule: 'verbal-tic', field, msg, fix });
  };

  // Unified pass (a) & (b): tags & detachable openers within <= 90s OR consecutive beats (deduplicated per recurrence)
  const occByPhrase = new Map();
  for (const bi of beatsInfo) {
    for (const item of [...bi.tags.map((t) => ({ ...t, kind: 'tag' })), ...bi.openers.map((o) => ({ ...o, kind: 'opener' }))]) {
      if (!occByPhrase.has(item.phrase)) occByPhrase.set(item.phrase, []);
      occByPhrase.get(item.phrase).push({ t: item.t, beatIndex: bi.beatIndex, beatId: bi.beatId, bp: bi.bp, kind: item.kind });
    }
  }
  const matchedPairOpeners = new Map();
  for (const [phrase, occs] of occByPhrase.entries()) {
    if (occs.length < 2) continue;
    occs.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.beatIndex - b.beatIndex));
    for (let i = 1; i < occs.length; i++) {
      const prev = occs[i - 1];
      const cur = occs[i];
      const gap = cur.t - prev.t;
      const isConsec = cur.beatIndex === prev.beatIndex + 1;
      if (!isConsec && gap > 90) continue;

      const pairKey = `${prev.beatIndex}->${cur.beatIndex}`;
      if (!matchedPairOpeners.has(pairKey)) matchedPairOpeners.set(pairKey, new Set());
      matchedPairOpeners.get(pairKey).add(phrase);

      const label = cur.kind === 'tag' ? 'tag' : 'opener';
      if (isConsec) {
        emitTic(
          `recur:${phrase}:${pairKey}`,
          `${cur.bp}.verbal-tic`,
          `consecutive beats "${prev.beatId}" and "${cur.beatId}" repeat ${label} ${JSON.stringify(phrase)} (${gap.toFixed(1)}s apart)`,
          `observed ${JSON.stringify(phrase)} in consecutive beats "${prev.beatId}" and "${cur.beatId}": vary the check-in/opener on "${cur.beatId}"`,
        );
      } else {
        emitTic(
          `recur:${phrase}:${pairKey}`,
          `${cur.bp}.verbal-tic`,
          `repeated ${label} ${JSON.stringify(phrase)} used ${occs.length} times (${gap.toFixed(1)}s apart across beats ${prev.beatId} -> ${cur.beatId}; <= 1 per 90s)`,
          `observed ${JSON.stringify(phrase)} twice within ${gap.toFixed(1)}s (limit <= 1 per 90s): rephrase or vary one check-in/opener`,
        );
      }
    }
  }

  // Shared beat-start plain opener prefixes across consecutive beats and non-consecutive <= 90s beats
  for (let i = 1; i < beatsInfo.length; i++) {
    const cur = beatsInfo[i];
    const curCands = dedupStringList([
      ...(cur.firstSentencePunctOpener ? [cur.firstSentencePunctOpener] : []),
      ...cur.plainPrefixes,
    ]);
    if (curCands.length === 0) continue;

    for (let j = i - 1; j >= 0; j--) {
      const prev = beatsInfo[j];
      const isConsec = j === i - 1;
      const gap = cur.tStart - prev.tStart;
      if (!isConsec && gap > 90) continue;

      const pairKey = `${prev.beatIndex}->${cur.beatIndex}`;
      const prevCands = new Set([
        ...(prev.firstSentencePunctOpener ? [prev.firstSentencePunctOpener] : []),
        ...prev.plainPrefixes,
      ]);
      const shared = curCands.find((p) => prevCands.has(p));
      if (!shared) continue;

      const alreadyMatched = matchedPairOpeners.get(pairKey);
      if (alreadyMatched && Array.from(alreadyMatched).some((m) => m === shared || shared.startsWith(`${m} `) || m.startsWith(`${shared} `))) {
        continue;
      }

      if (isConsec) {
        emitTic(
          `recur:${shared}:${pairKey}`,
          `${cur.bp}.verbal-tic`,
          `consecutive beats "${prev.beatId}" and "${cur.beatId}" start with the same ${shared.split(' ').length}-word opener ${JSON.stringify(shared)}`,
          `observed ${JSON.stringify(shared)} starting consecutive beats "${prev.beatId}" and "${cur.beatId}": vary the opening phrasing of "${cur.beatId}"`,
        );
      } else {
        emitTic(
          `recur:${shared}:${pairKey}`,
          `${cur.bp}.verbal-tic`,
          `repeated opener ${JSON.stringify(shared)} across beats "${prev.beatId}" -> "${cur.beatId}" (${gap.toFixed(1)}s apart; <= 1 per 90s)`,
          `observed ${JSON.stringify(shared)} opening beats within ${gap.toFixed(1)}s (limit <= 1 per 90s): vary the opening phrasing of "${cur.beatId}"`,
        );
      }
      break;
    }
  }

  // (c) Episode first spoken opener matching previous series part (part - 1) first spoken opener
  const prevRaw = resolvePreviousSeriesOpener(episode, epDir, episodePath, seriesCtx);
  if (prevRaw) {
    const prevExt = extractBeatTicCandidates(stripPauseTags(prevRaw));
    const first = beatsInfo[0];
    const seriesOpener = (candidates) => {
      const question = candidates.tags.find((tag) => tag.isFirstSentence && /^[^ ]+\?$/.test(tag.phrase));
      return candidates.firstSentencePunctOpener ?? question?.phrase.slice(0, -1);
    };
    const firstOpener = seriesOpener(first);
    const prevOpener = seriesOpener(prevExt);
    if (firstOpener && firstOpener === prevOpener) {
      const phrase = firstOpener;
      emitTic(
        `series:${phrase}`,
        `${first.bp}.verbal-tic`,
        `episode opener ${JSON.stringify(phrase)} in beat "${first.beatId}" matches the previous series episode's opener`,
        `observed opener ${JSON.stringify(phrase)} repeating prior episode's opening: use a fresh opening hook in "${first.beatId}"`,
      );
    } else {
      const prevPrefs = new Set([
        ...(prevOpener ? [prevOpener] : []),
        ...prevExt.plainPrefixes,
      ]);
      const curPrefs = dedupStringList([
        ...(firstOpener ? [firstOpener] : []),
        ...first.plainPrefixes,
      ]);
      const shared = curPrefs.find((p) => prevPrefs.has(p));
      if (shared) {
        emitTic(
          `series-pref:${shared}`,
          `${first.bp}.verbal-tic`,
          `episode opening ${JSON.stringify(shared)} in beat "${first.beatId}" matches the previous series episode's opener`,
          `observed opening ${JSON.stringify(shared)} repeating prior episode's opening: use a fresh opening hook in "${first.beatId}"`,
        );
      }
    }
  }
}

function extractEquationFocusKeys(partDef, probeInfo = null) {
  if (!isPlainObject(partDef)) return [];
  const texts = [];
  if (typeof partDef.math === 'string') texts.push(partDef.math);
  else if (isPlainObject(partDef.math)) {
    if (typeof partDef.math.tex === 'string') texts.push(partDef.math.tex);
    if (typeof partDef.math.latex === 'string') texts.push(partDef.math.latex);
  }
  for (const k of ['formulaTex', 'pluggedTex', 'tex']) {
    if (typeof partDef[k] === 'string') texts.push(partDef[k]);
  }
  if (probeInfo && Array.isArray(probeInfo.mathTexts)) {
    for (const tex of probeInfo.mathTexts) {
      if (typeof tex === 'string') texts.push(tex);
    }
  }
  if (typeof partDef.draw === 'function') {
    texts.push(String(partDef.draw));
  }
  const keys = [];
  const seen = new Set();
  const re = /\\+focus\s*\{\s*([A-Za-z0-9_.-]+)\s*\}/g;
  for (const txt of texts) {
    for (const m of txt.matchAll(re)) {
      const key = m[1].trim();
      if (key && !seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
  }
  return keys;
}

function extractPartFocusTags(partId, partDef, probeInfo = null) {
  const tags = new Set();
  const addKey = (raw) => {
    const items = Array.isArray(raw) ? raw : [raw];
    for (const item of items) {
      if (item == null) continue;
      for (const tok of String(item).split(/[\s,|]+/)) {
        let t = tok.trim();
        if (!t) continue;
        if (partId && t.startsWith(`${partId}:`)) t = t.slice(partId.length + 1);
        const noAt = t.startsWith('@') ? t.slice(1) : t;
        if (!noAt) continue;
        tags.add(noAt);
        tags.add(`@${noAt}`);
      }
    }
  };
  if (probeInfo?.spotKeys) {
    for (const k of probeInfo.spotKeys) addKey(k);
  }
  if (isPlainObject(partDef)) {
    for (const f of ['tags', 'focusTags', 'focusKeys', 'spotKeys']) {
      if (partDef[f] != null) addKey(partDef[f]);
    }
    for (const k of extractEquationFocusKeys(partDef, probeInfo)) addKey(k);
    if (typeof partDef.draw === 'function') {
      const src = String(partDef.draw);
      for (const m of src.matchAll(/['"](@[A-Za-z0-9_.-]+)['"]/g)) addKey(m[1]);
      for (const m of src.matchAll(/\.spot\s*\(\s*['"]([^'"]+)['"]/g)) addKey(m[1]);
    }
  }
  return tags;
}

function runEquationNotWalkedCheck(episode, assetsInfo, cues, pointPauseSec, warns) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  const globalKeys = new Map();
  for (const [id, def] of Object.entries(assetsInfo.global.parts || {})) {
    const keys = extractEquationFocusKeys(def, assetsInfo.global.partProbes?.[id]);
    if (keys.length >= 1) {
      globalKeys.set(id, { total: keys.length, keys, keySet: new Set(keys), sig: keys.join('\u0000') });
    }
  }

  const firstSpans = new Map();
  const finishedSpanIds = new Set();
  const activeSpanIds = new Map(); // partId -> spanKey
  let cursorSec = 0;

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats)) continue;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const isExplicitScene = Boolean(sc.id && assetsInfo.explicitScenes?.has(sc.id));
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scProbes = { ...(assetsInfo.global.partProbes || {}), ...(scChunk?.partProbes || {}) };

    const sceneKeysByPart = new Map();
    for (const [id, def] of Object.entries(scParts)) {
      const keys = extractEquationFocusKeys(def, scProbes[id]);
      if (keys.length >= 1) {
        const sig = keys.join('\u0000');
        const gMeta = globalKeys.get(id);
        const isSceneLocal = isExplicitScene || Boolean(scChunk?.parts?.[id] && (!gMeta || gMeta.sig !== sig));
        const spanKey = isSceneLocal ? `scene:${sc.id || si}::${id}` : `global::${id}`;
        sceneKeysByPart.set(id, { total: keys.length, keys, keySet: new Set(keys), spanKey });
      }
    }

    const pendingOpens = [];

    const ensureSpanOpen = (pid, bp, beatId) => {
      const meta = sceneKeysByPart.get(pid);
      if (!meta || finishedSpanIds.has(meta.spanKey)) return;
      if (!firstSpans.has(meta.spanKey)) {
        firstSpans.set(meta.spanKey, {
          spanKey: meta.spanKey,
          partId: pid,
          meta,
          bp,
          beatId,
          clauseFocusMap: new Map(),
        });
      }
      activeSpanIds.set(pid, meta.spanKey);
    };

    const flushPendingOpens = (upToT) => {
      if (!pendingOpens.length) return;
      const remaining = [];
      for (const item of pendingOpens) {
        if (upToT == null || item.enterAt <= upToT + 1e-6) {
          ensureSpanOpen(item.partId, item.bp, item.beatId);
        } else {
          remaining.push(item);
        }
      }
      pendingOpens.length = 0;
      pendingOpens.push(...remaining);
    };

    const closePartIfActive = (pid) => {
      const spanKey = activeSpanIds.get(pid);
      if (!spanKey) return;
      activeSpanIds.delete(pid);
      if (firstSpans.has(spanKey)) finishedSpanIds.add(spanKey);
    };

    const recordFocusForEvent = (ev, beatId, clauseBucket) => {
      const fEv = extractAuthoredFocusAndTwins(ev);
      if (!fEv.hasFocus || fEv.isRelease) return;
      const allRawTargets = dedupStringList([...fEv.targets, ...fEv.declaredTwins]);
      for (const rawT of allRawTargets) {
        const parsed = parseFocusTarget(rawT);
        if (parsed.kind !== 'scoped' || !parsed.partId || !parsed.subKey) continue;
        const meta = sceneKeysByPart.get(parsed.partId);
        if (!meta || !meta.keySet.has(parsed.subKey)) continue;
        if (activeSpanIds.get(parsed.partId) !== meta.spanKey) continue;
        const span = firstSpans.get(meta.spanKey);
        const slotId = `${beatId}@${clauseBucket}`;
        if (!span.clauseFocusMap.has(slotId)) {
          span.clauseFocusMap.set(slotId, { allKeys: new Set(), primaryKeys: new Set() });
        }
        const entry = span.clauseFocusMap.get(slotId);
        entry.allKeys.add(parsed.subKey);
        if (!fEv.declaredTwins.has(rawT)) {
          entry.primaryKeys.add(parsed.subKey);
        }
      }
    };

    const applyEventToParts = (ev, bp, beatId, clauseBucket, eventT, isBeat) => {
      if (!isPlainObject(ev)) return;
      flushPendingOpens(eventT);
      const shot = ev.shot != null ? normalizeLintShotSpec(ev) : null;
      const isStructuralShot = Boolean(shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut'));
      if (isStructuralShot) {
        const rawT = shot.verb === 'cut'
          ? (shot.to ?? shot.target ?? shot.part ?? shot.show)
          : (shot.target ?? shot.part ?? shot.to ?? shot.show ?? extractFocusEvent(ev).targets[0]);
        const ids = extractPartIds(rawT);
        const revIds = toList(ev.reveal);
        const keepSet = new Set([...ids, ...revIds]);
        if (ids.length > 0 && shot.retireOthers !== false) {
          for (const cur of Array.from(activeSpanIds.keys())) {
            if (!keepSet.has(cur)) closePartIfActive(cur);
          }
        }
        for (const id of keepSet) ensureSpanOpen(id, bp, beatId);
      } else {
        if (isPlainObject(ev.replace)) {
          const outIds = toList(ev.replace.out);
          const inIds = toList(ev.replace.in);
          for (const outId of outIds) closePartIfActive(outId);
          const rDur = Math.max(0, toFiniteNumber(ev.replace.retireDur) ?? RUNTIME_PACING_DEFAULTS.retireDurSec);
          const bDur = Math.max(0, toFiniteNumber(ev.replace.breathSec) ?? RUNTIME_PACING_DEFAULTS.breathSec);
          const enterAt = roundLintSec(eventT + (outIds.length ? rDur + bDur : 0));
          for (const inId of inIds) {
            if (enterAt <= eventT + 1e-6) ensureSpanOpen(inId, bp, beatId);
            else pendingOpens.push({ partId: inId, enterAt, bp, beatId });
          }
        }
        if (ev.solo) {
          const soloObj = isPlainObject(ev.solo) ? ev.solo : null;
          const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : ev.solo);
          const soloSet = new Set(soloIds);
          for (const cur of Array.from(activeSpanIds.keys())) {
            if (!soloSet.has(cur)) closePartIfActive(cur);
          }
          for (const id of soloIds) ensureSpanOpen(id, bp, beatId);
        }
        if (ev.cutaway && ev.cutaway !== 'return' && ev.cutaway.return !== true) {
          const cutaway = isPlainObject(ev.cutaway) ? ev.cutaway : { to: ev.cutaway };
          const toIds = toList(cutaway.to || cutaway.parts || cutaway.target || cutaway.in);
          const toSet = new Set([...toIds, ...toList(cutaway.dock)]);
          const fromIds = cutaway.from ? toList(cutaway.from) : activeSpanIds.keys();
          for (const id of fromIds) {
            if (!toSet.has(id)) closePartIfActive(id);
          }
          for (const id of toIds) ensureSpanOpen(id, bp, beatId);
        }
        for (const cfgKey of ['contrast', 'split']) {
          if (!ev[cfgKey]) continue;
          const cfg = isPlainObject(ev[cfgKey]) ? ev[cfgKey] : { parts: toList(ev[cfgKey]) };
          const cIds = [];
          if (cfg.left) cIds.push(String(cfg.left));
          if (cfg.right) cIds.push(String(cfg.right));
          for (const id of toList(cfg.parts)) {
            if (!cIds.includes(id)) cIds.push(id);
          }
          const pairIds = cIds.slice(0, 2);
          const pairSet = new Set(pairIds);
          if (cfg.retireOthers !== false) {
            for (const cur of Array.from(activeSpanIds.keys())) {
              if (!pairSet.has(cur)) closePartIfActive(cur);
            }
          }
          for (const id of pairIds) ensureSpanOpen(id, bp, beatId);
        }
        const revealSrc = isBeat ? (ev.reveal ?? ev.show) : ev.reveal;
        for (const id of [...toList(revealSrc), ...toList(ev.unknown)]) {
          ensureSpanOpen(id, bp, beatId);
        }
      }
      for (const rId of toList(ev.retire)) closePartIfActive(rId);
      recordFocusForEvent(ev, beatId, clauseBucket);
    };

    const scBp = `scenes[${si}].beats[0]`;
    const firstBeatId = String(sc.beats[0]?.id || `${sc.id || 's'}.b1`);
    for (const id of toList(sc.initialParts)) {
      ensureSpanOpen(id, scBp, firstBeatId);
    }

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `scenes[${si}].beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      const events = [{ ev: beat, bp, t: bt.start, order: 0, isBeat: true }];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
        events.push({ ev: sub, bp: `${bp}.subCues[${sci}]`, at: sub.at, t, order: sci + 1, isBeat: false });
      }
      events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));
      for (const event of events) {
        const bucket = resolveLintClauseBucket(event.at, bt, event.ev.leadAdvance);
        applyEventToParts(event.ev, event.bp, beatId, bucket, event.t, event.isBeat);
      }
    }

    flushPendingOpens(null);
    for (const cur of Array.from(activeSpanIds.keys())) {
      closePartIfActive(cur);
    }
  }

  for (const span of firstSpans.values()) {
    const meta = span.meta;
    const claimedKeys = new Set();
    for (const { allKeys, primaryKeys } of span.clauseFocusMap.values()) {
      if (allKeys.size === 1) {
        claimedKeys.add([...allKeys][0]);
      } else if (allKeys.size > 1 && primaryKeys.size === 1) {
        claimedKeys.add([...primaryKeys][0]);
      }
    }
    const walkedCount = claimedKeys.size;
    const required = Math.min(meta.total, 4);
    if (walkedCount < required) {
      warns.push({
        rule: 'equation-not-walked',
        field: `${span.bp}.equation-not-walked`,
        msg: `formula "${span.partId}" defines ${meta.total} \\focus{} keys (${meta.keys.join(', ')}) but first appearance receives only ${walkedCount} distinct-key focus sentence(s) (min ${required})`,
        fix: `observed ${walkedCount}/${required} walked keys on "${span.partId}" (min(${meta.total}, 4) = ${required}): add separate [pause point] subCues focusing "${span.partId}:<key>" for at least ${required} distinct keys`,
      });
    }
  }
}

export const CHART_ONLY_KINDS = new Set([
  'plot', 'chart', 'bar', 'bars', 'graph', 'histogram', 'scatter', 'density',
  'dist', 'distribution', 'curve', 'axes', 'axis', 'numberline', 'dots', 'dot',
  'pip', 'pips', 'heatmap', 'boxplot', 'violin',
]);
export const TEXT_OR_CHROME_KINDS = new Set([
  'table', 'text', 'card', 'panel', 'box', 'plate', 'prose',
  'equation', 'formula', 'recipe', 'worked', 'title', 'badge', 'chip',
  'label', 'callout', 'note', 'summary', 'legend', 'tag', 'marker',
  'annotation', 'line', 'bracket', 'mark', 'arrow', 'rejected',
  'margin-bracket',
]);

function collectSceneReferencedParts(sc, { visibleOnly = false } = {}) {
  const referencedIds = new Set(toList(sc?.initialParts));
  const collectRefsFromEv = (ev, isBeat = false) => {
    if (!isPlainObject(ev)) return;
    const add = (ref) => {
      for (const id of extractPartIds(ref)) referencedIds.add(id);
    };
    const shot = normalizeLintShotSpec(ev);
    const structural = shot && !shot.invalid && (shot.verb === 'center' || shot.verb === 'cut');
    add(ev.reveal);
    if (!visibleOnly) {
      add(ev.show);
    } else if (isBeat && !structural && !ev.reveal) {
      add(ev.show);
    }
    add(ev.unknown);
    if (!visibleOnly || !structural) {
      add(ev.replace?.in);
      if (ev.solo) {
        const solo = ev.solo;
        add(isPlainObject(solo) ? (solo.parts || solo.in || solo.id) : solo);
      }
      if (ev.cutaway && ev.cutaway !== 'return' && ev.cutaway.return !== true) {
        const cutaway = isPlainObject(ev.cutaway) ? ev.cutaway : { to: ev.cutaway };
        add(cutaway.to || cutaway.parts || cutaway.target || cutaway.in);
      }
    }
    if (!visibleOnly) {
      for (const k of ['retire', 'chosen', 'settled', 'landmarks']) add(ev[k]);
      add(ev.replace?.out);
      for (const k of ['to', 'parts', 'target', 'in', 'from', 'dock']) add(ev.cutaway?.[k]);
    }
    if (structural) {
      const focus = extractFocusEvent(ev);
      add(shot.verb === 'cut'
        ? (shot.to ?? shot.target ?? shot.part ?? shot.show)
        : (shot.target ?? shot.part ?? shot.to ?? shot.show ?? focus.targets[0]));
    }
    if (visibleOnly && structural) return;
    for (const cfgKey of ['contrast', 'split']) {
      if (isPlainObject(ev[cfgKey])) {
        for (const id of [...extractPartIds(ev[cfgKey].left), ...extractPartIds(ev[cfgKey].right), ...extractPartIds(ev[cfgKey].parts)]) {
          referencedIds.add(id);
        }
      } else {
        for (const id of extractPartIds(ev[cfgKey])) referencedIds.add(id);
      }
    }
    if (visibleOnly) return;
    for (const id of extractPartIds(ev.dockChip)) referencedIds.add(id);
    for (const id of extractPartIds(ev.focus)) referencedIds.add(id);
    if (isPlainObject(ev.spotlight)) {
      for (const k of ['targets', 'focus', 'target', 'camera', 'cam', 'zoom']) {
        if (typeof ev.spotlight[k] === 'string' && !['wide', '*'].includes(ev.spotlight[k].trim())) {
          for (const id of extractPartIds(ev.spotlight[k])) referencedIds.add(id);
        } else if (Array.isArray(ev.spotlight[k])) {
          for (const id of extractPartIds(ev.spotlight[k])) referencedIds.add(id);
        }
      }
    } else {
      for (const id of extractPartIds(ev.spotlight)) referencedIds.add(id);
    }
    for (const ck of ['camera', 'cam', 'zoom']) {
      const cv = ev[ck];
      if (typeof cv === 'string' && !['wide', '*'].includes(cv.trim())) {
        for (const id of extractPartIds(cv)) referencedIds.add(id);
      } else if (isPlainObject(cv) && typeof (cv.target || cv.to) === 'string') {
        for (const id of extractPartIds(cv.target || cv.to)) referencedIds.add(id);
      }
    }
    if (ev.shot != null) {
      const shot = normalizeLintShotSpec(ev);
      if (shot && !shot.invalid) {
        for (const k of ['target', 'part', 'to', 'show', 'focus', 'twins', 'frame']) {
          if (typeof shot[k] === 'string' && ['wide', '*'].includes(shot[k].trim())) continue;
          for (const id of extractPartIds(shot[k])) referencedIds.add(id);
        }
      }
    }
  };

  const beats = Array.isArray(sc?.beats) ? sc.beats : [];
  for (const beat of beats) {
    if (!isPlainObject(beat)) continue;
    if (!visibleOnly && Array.isArray(beat.shows)) {
      for (const sh of beat.shows) {
        if (isPlainObject(sh)) {
          for (const id of [...extractPartIds(sh.target), ...extractPartIds(sh.targets)]) referencedIds.add(id);
        }
      }
    }
    collectRefsFromEv(beat, true);
    if (Array.isArray(beat.subCues)) {
      for (const sub of beat.subCues) collectRefsFromEv(sub, false);
    }
  }
  return referencedIds;
}

function isCustomDrawnPicturePart(def, probeInfo) {
  if (!probeInfo || probeInfo.threw || probeInfo.shapeOps.size === 0) return false;
  if (probeInfo.partCalls.size > 0) return true;
  if (def.customPicture === true) return true;

  const kind = String(def.kind || '').trim().toLowerCase();
  const role = String(def.role || '').trim().toLowerCase();
  return !CHART_ONLY_KINDS.has(kind) && !CHART_ONLY_KINDS.has(role)
    && !TEXT_OR_CHROME_KINDS.has(kind) && !TEXT_OR_CHROME_KINDS.has(role)
    && !isPlainObject(def.plotBox) && probeInfo.chartOps.size === 0;
}

function runChartOnlyEpisodeCheck(episode, assetsInfo, warns) {
  if (!assetsInfo?.ok) return;
  const scenes = Array.isArray(episode?.scenes) ? episode.scenes : [];
  const referencedDefs = [];
  const kindsFound = new Set();

  for (const sc of scenes) {
    if (!isPlainObject(sc)) continue;
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scProbes = { ...(assetsInfo.global.partProbes || {}), ...(scChunk?.partProbes || {}) };
    const visibleIds = collectSceneReferencedParts(sc, { visibleOnly: true });
    for (const pid of collectSceneReferencedParts(sc)) {
      const def = scParts[pid];
      if (!isPlainObject(def)) continue;
      referencedDefs.push({ def, probe: scProbes[pid], visible: visibleIds.has(pid) });
    }
  }

  if (referencedDefs.length === 0) return;

  for (const { def, probe, visible } of referencedDefs) {
    const k = String(def.kind || '').trim().toLowerCase();
    const r = String(def.role || '').trim().toLowerCase();
    if (k) kindsFound.add(k);
    if (r) kindsFound.add(r);
    if (visible && isCustomDrawnPicturePart(def, probe)) return;
  }

  const kindsLabel = kindsFound.size > 0 ? Array.from(kindsFound).join(', ') : 'unspecified';
  warns.push({
    rule: 'chart-only-episode',
    field: 'assets.js.chart-only-episode',
    msg: `episode references ${referencedDefs.length} part slot(s) using only generic chart/table/text kinds (${kindsLabel}) with 0 custom-drawn pictures or props`,
    fix: `observed 0 drawn custom pictures/props across referenced parts (rule: >= 1 drawn everyday picture or prop per episode): draw a referenced non-chart picture part in assets.js using S.path/S.poly/S.circle/S.arc/S.wedge/S.brace + ctx.spot(...) or a registered prop via Ink.part(name) or S.part(name, ...).`,
  });
}

function runSceneWithoutLeanBackCheck(episode, assetsInfo, cues, pointPauseSec, warns) {
  const resolvedPointPauseSec = resolveLintPointPauseSec(episode, { pointPauseSec }, cues);
  const { checkNoopZoom, NOOP_ZOOM_MIN_SCALE: engineMinScale } = loadVideoEngineHelpers();
  const scenes = Array.isArray(episode.scenes) ? episode.scenes : [];
  let cursorSec = 0;

  for (let si = 0; si < scenes.length; si++) {
    const sc = scenes[si];
    if (!isPlainObject(sc) || !Array.isArray(sc.beats) || sc.beats.length === 0) continue;
    const sp = `scenes[${si}]`;
    const sceneId = String(sc.id || sp);
    const scChunk = assetsInfo.byScene?.[sc.id];
    const scParts = { ...assetsInfo.global.parts, ...(scChunk?.parts || {}) };
    const scAnchors = { ...assetsInfo.global.anchors, ...(scChunk?.anchors || {}) };
    const referencedIds = collectSceneReferencedParts(sc);

    let hasEffectiveLean = false;
    let activePushTime = null;
    let activeFromSubCue = false;
    let hasLeanThenReturn = false;

    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi];
      if (!isPlainObject(beat)) continue;
      const bp = `${sp}.beats[${bi}]`;
      const beatId = String(beat.id || `${sc.id || 's'}.b${bi + 1}`);
      const beatCue = cues ? lookupLintBeatCue(cues, beatId) : null;
      const bt = buildLintBeatTiming(beat, beatCue, cursorSec, { pointPauseSec: resolvedPointPauseSec });
      cursorSec = bt.end;

      const rawEvents = [{ order: 0, t: bt.start, ev: beat, evPath: bp, isSubCue: false }];
      const subCues = Array.isArray(beat.subCues) ? beat.subCues : [];
      for (let sci = 0; sci < subCues.length; sci++) {
        const sub = subCues[sci];
        if (!isPlainObject(sub)) continue;
        const { t } = resolveLintCueTime(sub.at, bt, sub.leadAdvance);
        rawEvents.push({ order: sci + 1, t, ev: sub, evPath: `${bp}.subCues[${sci}]`, isSubCue: true });
      }
      rawEvents.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));

      const camActions = [];
      for (const item of rawEvents) {
        const ev = item.ev;
        if (ev.shot != null) {
          const shot = normalizeLintShotSpec(ev);
          if (!shot || shot.invalid || shot.camera === false || shot.cam === false) continue;
          const isExplicitWide = buildLintShotCameraSpec(shot, null) === 'wide';
          const centerResetsWide = shot.verb === 'center'
            && [shot.frame, shot.camera, shot.cam, shot.zoom].every((v) => v == null || v === false);
          if (shot.verb === 'back' || isExplicitWide || centerResetsWide) {
            camActions.push({ t: item.t, order: item.order, kind: 'return', isSubCue: item.isSubCue });
            continue;
          }
          const pushes = extractCameraPushesFromEvent(ev, item.evPath);
          for (const push of pushes) {
            const camOpts = push.camOpts || {};
            const reqZoom = toFiniteNumber(camOpts.zoom) ?? toFiniteNumber(camOpts.scale);
            const impossible = reqZoom != null && !camOpts.upToSafeFit && camOpts.maxScale !== 'safe' && reqZoom < engineMinScale;
            const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
            const effective = !impossible && Boolean(resolved.box) && typeof checkNoopZoom === 'function' && checkNoopZoom(resolved.box, camOpts).ok;
            camActions.push({ t: item.t, order: item.order, kind: 'push', effective, isSubCue: item.isSubCue });
            if (effective && shot.returnAt != null) {
              const retT = resolveLintCueTime(shot.returnAt, bt, 0).t;
              if (retT > item.t + 1e-6) {
                camActions.push({ t: retT, order: item.order + 0.5, kind: 'return', isSubCue: true });
              }
            }
          }
          continue;
        }

        const spObj = isPlainObject(ev.spotlight) ? ev.spotlight : null;
        const mainCam = getEffectiveNonShotCameraSpec(ev, item.evPath).spec;
        if (mainCam === 'wide' || mainCam === '*' || (isPlainObject(mainCam) && mainCam.wide)) {
          camActions.push({ t: item.t, order: item.order, kind: 'return', isSubCue: item.isSubCue });
        }
        if (ev.cutaway === 'return' || (isPlainObject(ev.cutaway) && ev.cutaway.return === true)) {
          camActions.push({ t: item.t, order: item.order, kind: 'return', isSubCue: item.isSubCue });
        }
        const pushes = extractCameraPushesFromEvent(ev, item.evPath);
        for (const push of pushes) {
          const camOpts = push.camOpts || {};
          const reqZoom = toFiniteNumber(camOpts.zoom) ?? toFiniteNumber(camOpts.scale);
          const impossible = reqZoom != null && !camOpts.upToSafeFit && camOpts.maxScale !== 'safe' && reqZoom < engineMinScale;
          const resolved = resolveCameraTargetBox(push, scParts, scAnchors);
          const effective = !impossible && Boolean(resolved.box) && typeof checkNoopZoom === 'function' && checkNoopZoom(resolved.box, camOpts).ok;
          camActions.push({ t: item.t, order: item.order, kind: 'push', effective, isSubCue: item.isSubCue });
          const retAt = camOpts.returnAt ?? (isPlainObject(ev.cutaway) ? ev.cutaway.returnAt : null);
          if (effective && retAt != null) {
            const retT = resolveLintCueTime(retAt, bt, 0).t;
            if (retT > item.t + 1e-6) {
              camActions.push({ t: retT, order: item.order + 0.5, kind: 'return', isSubCue: true });
            }
          }
        }
        const isRelease = ev.release === true || (spObj && spObj.release === true) || ev.spotlight === false;
        if (item.isSubCue && isRelease && mainCam == null) {
          camActions.push({ t: item.t, order: item.order, kind: 'release-return', isSubCue: true });
        }
      }

      camActions.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.order - b.order));
      for (const act of camActions) {
        if (act.kind === 'push') {
          if (act.effective) {
            hasEffectiveLean = true;
            activePushTime = act.t;
            activeFromSubCue = act.isSubCue;
          }
        } else if (activePushTime != null && (act.kind === 'return' || activeFromSubCue)) {
          if (act.t > activePushTime) hasLeanThenReturn = true;
          activePushTime = null;
          activeFromSubCue = false;
        }
      }
    }

    const zoomableParts = [];
    if (typeof checkNoopZoom === 'function') {
      for (const pid of referencedIds) {
        const def = isPlainObject(scParts[pid]) ? scParts[pid] : null;
        if (!def) continue;
        const kind = String(def.kind || '').toLowerCase();
        const role = String(def.role || '').toLowerCase();
        if (NON_PANEL_KINDS.has(kind) || NON_PANEL_KINDS.has(role)) continue;
        const box = boxOfPart(pid, scParts, scAnchors);
        if (box && checkNoopZoom(box).ok) {
          zoomableParts.push(pid);
        }
      }
    }

    if (!hasLeanThenReturn) {
      const samplePart = zoomableParts[0] || [...referencedIds][0] || 'heroPart';
      const fixAction = zoomableParts.length === 0
        ? `split full-page asset "${samplePart}" into a smaller part or frame a smaller sub-key anchor ("${samplePart}:<key>") so lean reaches >= ${engineMinScale.toFixed(2)}x, then pair lean with { at: "clause:1", shot: "back" } in scene "${sceneId}"`
        : (!hasEffectiveLean
          ? `add an effective lean { at: "clause:0", shot: "lean", target: "${samplePart}" } followed by { at: "clause:1", shot: "back" } in scene "${sceneId}"`
          : `add { at: "clause:1", shot: "back" } (or camera: "wide" / returnAt) AFTER the lean in scene "${sceneId}"`);
      warns.push({
        rule: 'scene-without-lean-back',
        field: `${sp}.scene-without-lean-back`,
        msg: `scene "${sceneId}" (${sc.beats.length} beat(s), ${zoomableParts.length} zoomable part(s)) lacks effective lean/camera push followed by back/wide pull-back choreography (lean=${hasEffectiveLean ? 'yes' : 'no'}, lean->back=${hasLeanThenReturn ? 'yes' : 'no'})`,
        fix: `observed lean=${hasEffectiveLean ? 'yes' : 'no'}, lean->back=${hasLeanThenReturn ? 'yes' : 'no'} (rule: every scene pairs an effective >= ${engineMinScale.toFixed(2)}x lean with a subsequent back/wide return): ${fixAction}`,
      });
    }
  }
}

const BRIEF_PLACEHOLDER_RE = /\b(?:TODO|TBD|FIXME|PLACEHOLDER|FILL\s*IN|REPLACE\s*ME)\b/i;
const BRIEF_BRACKET_PROMPT_RE = /\[[^\]]*(?:todo|tbd|fill|write|describe|answer|insert|your\s+|here|\.\.\.)[^\]]*\]/i;
const BRIEF_ANGLE_PROMPT_RE = /<\s*(?:todo|tbd|fill|write|describe|answer|insert|your\s+|here|\.\.\.)[^>]*>/i;
const BRIEF_ONLY_WRAPPER_RE = /^\s*(?:\[[^\]]+\]|<[^>]+>|\.{3,}|_+|-+|n\/a|none)\s*$/i;
const BRIEF_BARE_PROMPT_RE = /(?:what is really happening(?:\s*,\s*in my own words)?|wrong guess a beginner makes|what the viewer will see(?:\s+that shows the guess is wrong)?|one everyday picture(?:\s*,?\s*why it behaves like the math)?|the real situation it lives in|question\s*->\s*surprise\s*->\s*payoff)\s*[?:]*\s*$/i;

function extractTeachingBriefAnswer(rawItem) {
  let text = String(rawItem || '').replace(/\s+/g, ' ').trim();
  text = text.replace(/^(?:\(\s*\d+\s*\)|\d+\s*[.)]|[-*+])\s+/, '').trim();
  const boldQMatch = /^\*\*([^*]+)\*\*\s*(.*)$/.exec(text);
  if (boldQMatch && /[:?]$/.test(boldQMatch[1].trim())) {
    text = boldQMatch[2].trim();
  } else {
    const colonMatch = /^([^:\n]{2,90}):\s*([\s\S]*)$/.exec(text);
    if (colonMatch) {
      text = colonMatch[2].trim();
    }
  }
  return text.replace(/^\*\*|\*\*$/g, '').trim();
}

function isTeachingBriefAnswerFilled(answer) {
  const s = String(answer || '').trim();
  if (!s || s.replace(/\s+/g, '').length < 4) return false;
  if (/\[\s*\]/.test(s)) return false;
  if (BRIEF_PLACEHOLDER_RE.test(s) || BRIEF_BRACKET_PROMPT_RE.test(s) || BRIEF_ANGLE_PROMPT_RE.test(s)) return false;
  if (BRIEF_ONLY_WRAPPER_RE.test(s)) return false;
  if (BRIEF_BARE_PROMPT_RE.test(s)) return false;
  const words = s.match(/[A-Za-z0-9]{1,}/g) || [];
  return words.length >= 2;
}

function runTeachingBriefEmptyCheck(epDir, warns) {
  const spinePath = path.join(epDir, 'SPINE.md');
  const fixText = 'observed 0/6 filled Teaching Brief lines (required 6/6): add a "## Teaching Brief" section at the top of SPINE.md with 6 numbered concrete answers (core mechanism, beginner wrong guess, visible disproof, everyday picture + limit, real situation, arc)';
  if (!fs.existsSync(spinePath)) {
    warns.push({
      rule: 'teaching-brief-empty',
      field: 'SPINE.md.teaching-brief-empty',
      msg: 'SPINE.md is missing (0/6 Teaching Brief lines filled; required 6/6)',
      fix: fixText,
    });
    return;
  }
  const lines = fs.readFileSync(spinePath, 'utf8').split(/\r\n?|\n/);
  let fence = null;
  const noFenceLines = lines.map((line) => {
    if (fence) {
      const closing = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)?.[1];
      if (closing && closing[0] === fence[0] && closing.length >= fence.length) fence = null;
      return '';
    }
    const opening = /^ {0,3}(?:(`{3,})[^`]*|(~{3,}).*)$/.exec(line);
    fence = opening?.[1] ?? opening?.[2] ?? null;
    return fence ? '' : line;
  });
  const cleanRaw = noFenceLines.join('\n').replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ''));
  const headingMatch = /^#{1,3}\s*(?:\d+\s*[.\-):]\s*)?teaching\s+brief\b[^\n]*(?:\n|$)/im.exec(cleanRaw);
  if (!headingMatch) {
    warns.push({
      rule: 'teaching-brief-empty',
      field: 'SPINE.md.teaching-brief-empty',
      msg: 'SPINE.md lacks a "## Teaching Brief" section (0/6 lines filled; required 6/6)',
      fix: fixText,
    });
    return;
  }

  const headingLineIdx = headingMatch.index === 0 ? 0 : cleanRaw.slice(0, headingMatch.index).split('\n').length - 1;
  let preamble = lines.slice(0, headingLineIdx).join('\n');
  preamble = preamble.replace(/^---\n[\s\S]*?\n---\n?/, '');
  preamble = preamble.replace(/<!--[\s\S]*?-->/g, '');
  const preambleLines = preamble.split('\n').map((l) => l.trim()).filter(Boolean);
  const nonTitlePreamble = preambleLines.filter((l, idx) => !(idx === 0 && /^#\s+\S/.test(l)));
  if (nonTitlePreamble.length > 0) {
    warns.push({
      rule: 'teaching-brief-empty',
      field: 'SPINE.md.teaching-brief-empty',
      msg: 'SPINE.md "## Teaching Brief" must sit at the top of SPINE.md (found prior sections or content before it)',
      fix: 'move "## Teaching Brief" (6/6 numbered answers) to the top of SPINE.md immediately beneath the document title',
    });
    return;
  }

  const afterHeading = cleanRaw.slice(headingMatch.index + headingMatch[0].length);
  const stopRe = /^(?:#{1,4}\s+|(?:\*\*\s*)?(?:5\s+)?(?:yes\s*\/\s*no|self[- ]?checks?|checklist)\b|---+\s*$)/im;
  const stopMatch = stopRe.exec(afterHeading);
  const body = stopMatch ? afterHeading.slice(0, stopMatch.index) : afterHeading;

  const slotLines = new Map();
  let lastSlot = null;
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) {
      lastSlot = null;
      continue;
    }
    const mNum = /^(?:\(\s*(\d+)\s*\)|(\d+)\s*[.)])\s+(.*)$/.exec(trimmed);
    if (mNum) {
      const slotNum = Number(mNum[1] ?? mNum[2]);
      if (Number.isInteger(slotNum) && slotNum >= 1 && slotNum <= 6 && !slotLines.has(slotNum)) {
        slotLines.set(slotNum, trimmed);
        lastSlot = slotNum;
      } else {
        lastSlot = null;
      }
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      lastSlot = null;
      continue;
    }
    if (lastSlot != null && /^\s{2,}/.test(line)) {
      slotLines.set(lastSlot, `${slotLines.get(lastSlot)} ${trimmed}`);
    } else {
      lastSlot = null;
    }
  }

  const filledSlots = [];
  const missingSlots = [];
  const uniqueNorms = new Set();
  for (let slot = 1; slot <= 6; slot++) {
    const rawItem = slotLines.get(slot);
    if (!rawItem) {
      missingSlots.push(slot);
      continue;
    }
    const ans = extractTeachingBriefAnswer(rawItem);
    if (!isTeachingBriefAnswerFilled(ans)) {
      missingSlots.push(slot);
      continue;
    }
    filledSlots.push(slot);
    const norm = ans.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (norm) uniqueNorms.add(norm);
  }

  if (filledSlots.length < 6) {
    warns.push({
      rule: 'teaching-brief-empty',
      field: 'SPINE.md.teaching-brief-empty',
      msg: `SPINE.md Teaching Brief has ${filledSlots.length}/6 filled numbered lines (missing slot(s): ${missingSlots.join(', ')}; required 6/6 non-placeholder answers)`,
      fix: `observed ${filledSlots.length}/6 filled Teaching Brief lines in SPINE.md (missing slot(s) ${missingSlots.join(', ')}; required 6/6): fill all 6 numbered Teaching Brief prompts 1..6 with distinct concrete episode-specific answers`,
    });
  } else if (uniqueNorms.size < 6) {
    warns.push({
      rule: 'teaching-brief-empty',
      field: 'SPINE.md.teaching-brief-empty',
      msg: `SPINE.md Teaching Brief repeats identical answers across numbered slots (${uniqueNorms.size}/6 distinct answers; required 6/6 distinct answers)`,
      fix: `observed ${uniqueNorms.size}/6 distinct Teaching Brief answers in SPINE.md (required 6/6): replace copy-pasted placeholders with 6 distinct episode-specific answers`,
    });
  }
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
  const pointPauseSec = resolveLintPointPauseSec(episode, opts, cues);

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

      const scParts = { ...assetsInfo.global.parts, ...assetsInfo.byScene?.[sc.id]?.parts };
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

      const checkCameraTarget = (camSpec, fieldPath, { allowBool = false, allowNumber = false, allowBoxArray = false, allowBareRect = false } = {}) => {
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
        if (typeof camSpec === 'number') {
          if (allowNumber && Number.isFinite(camSpec) && camSpec >= 1.0) return;
          fails.push({
            field: fieldPath,
            msg: allowNumber
              ? `invalid numeric zoom factor ${camSpec} at ${fieldPath} (must be >= 1.0)`
              : `invalid numeric camera target ${camSpec} at ${fieldPath}`,
            fix: allowNumber
              ? `observed zoom ${camSpec} (minimum 1.0): set ${fieldPath} to a finite number >= 1.0 or a declared partId`
              : `set ${fieldPath} to "wide", a declared partId, or { target, zoom }`,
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
        if (Array.isArray(camSpec)) {
          const rb = allowBoxArray ? toLintRectBox(camSpec) : null;
          if (rb && rb.w > 0 && rb.h > 0) return;
          fails.push({
            field: fieldPath,
            msg: `invalid camera/zoom array at ${fieldPath}`,
            fix: `set ${fieldPath} to "wide", a declared partId, or [x, y, w, h] with w > 0, h > 0`,
          });
          return;
        }
        if (isPlainObject(camSpec)) {
          if (camSpec.wide) return;
          const tId = camSpec.target !== undefined ? camSpec.target : camSpec.to;
          if (camSpec.box != null) {
            const box = toLintRectBox(camSpec.box);
            if (!box || box.w <= 0 || box.h <= 0) {
              fails.push({
                field: `${fieldPath}.box`,
                msg: 'camera box must resolve to a rectangle with positive width and height',
                fix: `set ${fieldPath}.box to { x, y, w, h } with w > 0 and h > 0, or remove the box to use the target`,
              });
              return;
            }
          }
          const bareBox = allowBareRect ? toLintRectBox(camSpec) : null;
          const hasBareRect = bareBox && bareBox.w > 0 && bareBox.h > 0;
          if (tId != null) {
            checkCameraTarget(tId, `${fieldPath}.target`, { allowBool: false });
          } else if (camSpec.box == null && !hasBareRect) {
            fails.push({
              field: fieldPath,
              msg: 'camera move missing target or box',
              fix: `set ${fieldPath}.target to a declared part/anchor or ${fieldPath}.box to { x, y, w, h }`,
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

      const checkFocusRefList = (val, fieldPath) => {
        if (val == null || val === false || val === '*') return;
        if (Array.isArray(val)) {
          val.forEach((entry, idx) => checkFocusTarget(entry, `${fieldPath}[${idx}]`));
        } else {
          checkFocusTarget(val, fieldPath);
        }
      };

      const checkSpotlightObj = (sp, fieldPath) => {
        if (sp.release !== undefined && typeof sp.release !== 'boolean') {
          fails.push({
            field: `${fieldPath}.release`,
            msg: 'spotlight.release must be a boolean',
            fix: `set ${fieldPath}.release to true or false`,
          });
        }
        for (const tk of ['targets', 'focus', 'target']) {
          if (sp[tk] === undefined || sp[tk] === null || sp[tk] === '*') continue;
          checkFocusRefList(sp[tk], `${fieldPath}.${tk}`);
        }
        if (sp.twins != null) {
          checkFocusRefList(sp.twins, `${fieldPath}.twins`);
        }
        if (sp.zoom !== undefined && sp.zoom !== null) {
          checkCameraTarget(sp.zoom, `${fieldPath}.zoom`, { allowBool: true, allowNumber: true, allowBoxArray: true });
        }
        if (sp.camera !== undefined && sp.camera !== null) {
          checkCameraTarget(sp.camera, `${fieldPath}.camera`, { allowBool: true, allowBoxArray: true });
        }
        if (sp.cam !== undefined && sp.cam !== null) {
          checkCameraTarget(sp.cam, `${fieldPath}.cam`, { allowBool: true, allowBoxArray: true });
        }
        for (const dk of ['dim', 'spotDim']) {
          if (sp[dk] !== undefined && sp[dk] !== null) {
            const dv = toFiniteNumber(sp[dk]);
            if (dv === null || dv < 0 || dv > 1) {
              fails.push({
                field: `${fieldPath}.${dk}`,
                msg: `spotlight.${dk} must be a number in [0, 1]`,
                fix: `set ${fieldPath}.${dk} to a number between 0 and 1`,
              });
            }
          }
        }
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
            if (entry == null || entry === false || entry === 0) return;
            const entryPath = `${basePath}.rejected${Array.isArray(obj.rejected) ? `[${idx}]` : ''}`;
            const targetId = isPlainObject(entry) ? (entry.id || entry.target) : entry;
            const isPartId = typeof targetId === 'string' && targetId.trim() === targetId
              && targetId && !targetId.includes(':') && !targetId.startsWith('@') && targetId !== '*';
            if (isPartId && (!assetsInfo.ok || Object.hasOwn(scParts, targetId))) return;
            fails.push({
              field: entryPath,
              msg: 'stage rejection requires a declared part id',
              fix: `set ${entryPath} to "partId" or { id: "partId", note: "..." }; use rejected: 1 on S.* draw items in assets.js`,
            });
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
        if (obj.twins != null) {
          checkFocusRefList(obj.twins, `${basePath}.twins`);
        }
        if (obj.focus != null && obj.focus !== '*' && obj.focus !== false) {
          checkFocusRefList(obj.focus, `${basePath}.focus`);
        }
        if (obj.spotlight !== undefined && obj.spotlight !== null && obj.spotlight !== false && obj.spotlight !== '*') {
          if (typeof obj.spotlight === 'string') {
            checkFocusTarget(obj.spotlight, `${basePath}.spotlight`);
          } else if (Array.isArray(obj.spotlight)) {
            obj.spotlight.forEach((idRef, idx) => checkFocusTarget(idRef, `${basePath}.spotlight[${idx}]`));
          } else if (isPlainObject(obj.spotlight)) {
            checkSpotlightObj(obj.spotlight, `${basePath}.spotlight`);
          } else {
            fails.push({
              field: `${basePath}.spotlight`,
              msg: 'invalid spotlight spec',
              fix: `set ${basePath}.spotlight to { targets, zoom, dim } or false`,
            });
          }
        }
        let validShot = null;
        if (obj.shot !== undefined && obj.shot !== null) {
          const shotSpec = normalizeLintShotSpec(obj);
          if (shotSpec?.invalid) {
            const { SHOT_VERBS: allowedVerbs } = loadVideoEngineHelpers();
            fails.push({
              field: `${basePath}.shot`,
              msg: `invalid shot verb ${JSON.stringify(shotSpec.raw)} (expected ${allowedVerbs.join(' | ')})`,
              fix: `observed ${JSON.stringify(shotSpec.raw)} (allowed: ${allowedVerbs.join(', ')}): set ${basePath}.shot to one of ${allowedVerbs.join('|')} or { verb, target, ... }`,
            });
          } else if (shotSpec) {
            validShot = shotSpec;
            const shotObj = shotSpec.isObj ? shotSpec.obj : null;
            const shotPath = `${basePath}.shot`;
            if (shotObj) {
              if (shotObj.part != null) checkTarget(shotObj.part, `${shotPath}.part`);
              for (const k of ['to', 'show']) {
                if (shotObj[k] != null) checkFocusRefList(shotObj[k], `${shotPath}.${k}`);
              }
              if (shotObj.target != null) {
                if (['lean', 'walk', 'back'].includes(shotSpec.verb)) {
                  checkFocusRefList(shotObj.target, `${shotPath}.target`);
                } else if (Array.isArray(shotObj.target)) {
                  shotObj.target.forEach((t, idx) => {
                    const s = String(t ?? '').trim();
                    if (s.includes(':') || s.startsWith('@')) checkFocusTarget(s, `${shotPath}.target[${idx}]`);
                    else checkTarget(t, `${shotPath}.target[${idx}]`);
                  });
                } else {
                  const s = String(shotObj.target).trim();
                  if (s.includes(':') || s.startsWith('@')) checkFocusTarget(s, `${shotPath}.target`);
                  else checkTarget(shotObj.target, `${shotPath}.target`);
                }
              }
              if (shotObj.focus != null && shotObj.focus !== '*' && shotObj.focus !== false) {
                checkFocusRefList(shotObj.focus, `${shotPath}.focus`);
              }
              if (shotObj.twins != null) {
                checkFocusRefList(shotObj.twins, `${shotPath}.twins`);
              }
              if (shotObj.spotlight !== undefined && shotObj.spotlight !== null && shotObj.spotlight !== false && shotObj.spotlight !== '*') {
                if (typeof shotObj.spotlight === 'string') checkFocusTarget(shotObj.spotlight, `${shotPath}.spotlight`);
                else if (Array.isArray(shotObj.spotlight)) shotObj.spotlight.forEach((r, idx) => checkFocusTarget(r, `${shotPath}.spotlight[${idx}]`));
                else if (isPlainObject(shotObj.spotlight)) checkSpotlightObj(shotObj.spotlight, `${shotPath}.spotlight`);
              }
              if (shotObj.frame !== undefined && shotObj.frame !== null && shotObj.frame !== false) {
                checkCameraTarget(shotObj.frame, `${shotPath}.frame`, { allowBool: false, allowBoxArray: true, allowBareRect: true });
              }
              if (shotObj.zoom !== undefined && shotObj.zoom !== null && shotObj.zoom !== false) {
                checkCameraTarget(shotObj.zoom, `${shotPath}.zoom`, { allowBool: true, allowNumber: true, allowBoxArray: true });
              }
              if (shotObj.scale !== undefined && shotObj.scale !== null) {
                const scVal = toFiniteNumber(shotObj.scale);
                if (scVal === null || scVal < 1.0) {
                  fails.push({
                    field: `${shotPath}.scale`,
                    msg: `shot.scale ${JSON.stringify(shotObj.scale)} must be >= 1.0`,
                    fix: `set ${shotPath}.scale to a number >= 1.0`,
                  });
                }
              }
              const sCam = shotObj.camera !== undefined ? shotObj.camera : shotObj.cam;
              if (sCam !== undefined && sCam !== null && sCam !== false) {
                checkCameraTarget(sCam, `${shotPath}.${shotObj.camera !== undefined ? 'camera' : 'cam'}`, { allowBool: true, allowBoxArray: true });
              }
              if (shotObj.release !== undefined && typeof shotObj.release !== 'boolean') {
                fails.push({ field: `${shotPath}.release`, msg: 'shot.release must be a boolean', fix: `set ${shotPath}.release to true or false` });
              }
              if (shotObj.pause !== undefined && shotObj.pause !== null && shotObj.pause !== false && shotObj.pause !== true) {
                const pStr = typeof shotObj.pause === 'string' ? shotObj.pause.trim().toLowerCase() : null;
                const pNum = toFiniteNumber(shotObj.pause);
                if (pStr !== 'point' && (pNum === null || pNum < audioText.PAUSE_MIN_SEC || pNum > audioText.PAUSE_MAX_SEC)) {
                  fails.push({
                    field: `${shotPath}.pause`,
                    msg: `invalid shot.pause ${JSON.stringify(shotObj.pause)} (expected true, "point", or [${audioText.PAUSE_MIN_SEC}, ${audioText.PAUSE_MAX_SEC}]s)`,
                    fix: `set ${shotPath}.pause to "point" (${pointPauseSec}s) or a number in [${audioText.PAUSE_MIN_SEC}, ${audioText.PAUSE_MAX_SEC}]`,
                  });
                }
              }
              if (shotObj.returnAt !== undefined && beatObj) {
                const beatCue = cues ? lookupLintBeatCue(cues, beatObj.id) : null;
                validateCueAt(shotObj.returnAt, beatObj, `${shotPath}.returnAt`, fails, beatCue, pointPauseSec, episode);
              }
            }
            if (obj.part != null) checkTarget(obj.part, `${basePath}.part`);
            if (obj.to != null) checkFocusRefList(obj.to, `${basePath}.to`);
            if (obj.target != null) {
              if (['lean', 'walk', 'back'].includes(shotSpec.verb)) {
                checkFocusRefList(obj.target, `${basePath}.target`);
              } else if (Array.isArray(obj.target)) {
                obj.target.forEach((t, idx) => {
                  const s = String(t ?? '').trim();
                  if (s.includes(':') || s.startsWith('@')) checkFocusTarget(s, `${basePath}.target[${idx}]`);
                  else checkTarget(t, `${basePath}.target[${idx}]`);
                });
              } else {
                const s = String(obj.target).trim();
                if (s.includes(':') || s.startsWith('@')) checkFocusTarget(s, `${basePath}.target`);
                else checkTarget(obj.target, `${basePath}.target`);
              }
            }
            if (obj.frame !== undefined && obj.frame !== null && obj.frame !== false) {
              checkCameraTarget(obj.frame, `${basePath}.frame`, { allowBool: false, allowBoxArray: true, allowBareRect: true });
            }
            if (obj.returnAt !== undefined && beatObj) {
              const beatCue = cues ? lookupLintBeatCue(cues, beatObj.id) : null;
              validateCueAt(obj.returnAt, beatObj, `${basePath}.returnAt`, fails, beatCue, pointPauseSec, episode);
            }
          }
        }
        if (obj.zoom !== undefined && obj.zoom !== null && obj.zoom !== false) {
          checkCameraTarget(obj.zoom, `${basePath}.zoom`, {
            allowBool: true,
            allowNumber: Boolean(validShot),
            allowBoxArray: Boolean(validShot),
          });
        }
        const camSpec = obj.camera !== undefined ? obj.camera : obj.cam;
        if (camSpec !== undefined && camSpec !== null && camSpec !== false) {
          checkCameraTarget(camSpec, `${basePath}.camera`, {
            allowBool: true,
            allowBoxArray: true,
          });
        }
        if (isPlainObject(obj.think) && obj.think.target != null) {
          checkTarget(obj.think.target, `${basePath}.think.target`);
        }
        if (isPlainObject(obj.predict) && obj.predict.target != null) {
          checkTarget(obj.predict.target, `${basePath}.predict.target`);
        }
        if (isPlainObject(obj.compute) && obj.compute.target != null) {
          checkTarget(obj.compute.target, `${basePath}.compute.target`);
        }
        if (isPlainObject(obj.stop) && obj.stop.target != null) {
          checkTarget(obj.stop.target, `${basePath}.stop.target`);
        }
        if (obj.at !== undefined && beatObj) {
          const beatCue = cues ? lookupLintBeatCue(cues, beatObj.id) : null;
          validateCueAt(obj.at, beatObj, `${basePath}.at`, fails, beatCue, pointPauseSec, episode);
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

        // (9) Spoken word count (no beat word cap — idea-paced beats)
        const rawNarr = Array.isArray(beat.narration)
          ? beat.narration.join(' ')
          : (beat.narration ?? beat.say ?? '');
        const narrStr = typeof rawNarr === 'string' ? rawNarr : String(rawNarr || '');
        const wc = countSpokenWords(narrStr);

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
            if (typeof sh.target === 'string' && sh.target.includes(':')) {
              checkFocusTarget(sh.target, `${shp}.target`);
            } else {
              checkTarget(sh.target, `${shp}.target`);
            }
            const beatCue = cues ? lookupLintBeatCue(cues, beat.id) : null;
            validateCueAt(sh.at, beat, `${shp}.at`, fails, beatCue, pointPauseSec, episode);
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
  const seriesCtx = loadSeriesManifestForEpisode(epDir, episodePath, episode, localSeriesDoc, opts);
  const seriesPlan = seriesCtx?.doc?.plan || episode.series?.plan || episode.plan || null;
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

  // (7) Stacked \dfrac only across episode.json + assets.js math fields + TeX brace spacing check
  collectTexViolations(episode, '', fails);
  collectTexDoubleBraceWarnings(episode, '', warns, numbers);
  for (const mf of assetsInfo.mathFields) {
    collectTexViolations({ tex: mf.tex }, mf.path.replace(/\.tex$/, ''), fails);
    collectTexDoubleBraceWarnings({ tex: mf.tex }, mf.path.replace(/\.tex$/, ''), warns, numbers);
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
      pointPauseSec,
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
      pointPauseSec,
    })
    : null;

  // (10) W3 Camera, Attention, Custom-Asset & Pedagogy Lint Rules (D4/D5 + Sprint 6 + Temporal)
  if (assetsInfo.ok && Array.isArray(episode.scenes)) {
    runCameraNoopZoomCheck(episode, assetsInfo, fails, draft ? null : cues, pointPauseSec);
    runCutContinuityCheck(episode, assetsInfo, draft ? null : cues, pointPauseSec, fails);
    runEquationFocusMissingTwinsCheck(episode, assetsInfo, draft ? null : cues, pointPauseSec, fails);
    runShownTargetUnfocusedCheck(episode, assetsInfo, draft ? null : cues, pointPauseSec, fails);
    runDuplicateThinkPromptPartCheck(episode, assetsInfo, numbers, fails, draft ? null : cues, pointPauseSec);
    runEquationNotWalkedCheck(episode, assetsInfo, draft ? null : cues, pointPauseSec, warns);
    runChartOnlyEpisodeCheck(episode, assetsInfo, warns);
    runSceneWithoutLeanBackCheck(episode, assetsInfo, draft ? null : cues, pointPauseSec, warns);
    runSpokenSequenceTextOnlyCheck(episode, assetsInfo, numbers, warns, draft ? null : cues, pointPauseSec);
  }
  if (Array.isArray(episode.scenes)) {
    runMultiLitSentenceCheck(episode, draft ? null : cues, pointPauseSec, fails);
    runThinkStopChecks(episode, numbers, fails, warns, draft ? null : cues, pointPauseSec);
    runStackedPauseCapCheck(episode, draft ? null : cues, pointPauseSec, numbers, fails, {
      draft,
      profile: opts.profile,
      preset: opts.preset,
      targetWpm: opts.targetWpm,
    });
    runRawLatexLeakCheck(episode, assetsInfo, numbers, epDir, draft, fails);
    runBreathMidBeatCheck(episode, warns);
    runStaticLongBeatCheck(episode, draft ? null : cues, pointPauseSec, numbers, warns);
    runMultiIdeaBeatCheck(episode, warns);
    runVerbalTicCheck(episode, epDir, episodePath, seriesCtx, durationEst, draft ? null : cues, numbers, warns);
  }
  runTeachingBriefEmptyCheck(epDir, warns);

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
