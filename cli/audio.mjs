import cp from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, loadKit, loadProfile } from './kit.mjs';
import { loadLessonInput, lintLesson, formatLintLines } from './lesson-lint.mjs';
import { runLesson } from './lesson.mjs';
import {
  countSpokenWords,
  formatVtt,
  normalizeForSpeech,
  parsePauseSegments,
  parseScriptInput,
  resolvePointPauseSec,
  stripPauseTags,
  trailingPauseSecFromSegments,
} from './audio-text.mjs';
import {
  SUBTLE_EARCON_MAX_PEAK,
  assembleTimeline,
  concatInt16,
  createSilenceSamples,
  encodeWav,
} from './audio-sfx.mjs';
import {
  AUDIO_SAMPLE_RATE,
  PRESET_NAMES,
  VOICE_PRESETS,
  detectEngines,
  encodeAudioFile,
  getAudioCacheDir,
  resolveEngine,
  resolveVoice,
  setupEngine,
  synthesizeBatch,
  wavSamplesToMp3DataUri,
} from './audio-engines.mjs';
import { buildAudioCardHtml } from './audio-card.mjs';

export const CALM_TUTOR_WPM_BOUNDS = Object.freeze({
  min: 112,
  max: 155,
  target: 135,
  warnAbove: 158,
  failAbove: 168,
});

export const Q_HOLD_MIN_SEC = 3.5;

export const CALM_TUTOR_HOLDS = Object.freeze({
  leadSec: 0.3,
  holdSec: 1.5,
  resultHoldSec: 1.7,
  predictHoldSec: 4.5,
  computeHoldSec: 6.5,
});

export const AUDIO_PRESETS = Object.freeze({
  'calm-tutor': Object.freeze({
    engine: 'kokoro',
    voice: 'tutor',
    rate: 0.87,
    adaptiveWpm: CALM_TUTOR_WPM_BOUNDS,
    ...CALM_TUTOR_HOLDS,
    sfx: 'subtle',
  }),
  'standard-clip': Object.freeze({
    engine: 'auto',
    voice: 'tutor',
    rate: 1.0,
    adaptiveWpm: null,
    leadSec: 0.35,
    holdSec: 0.65,
    resultHoldSec: 0.65,
    predictHoldSec: 1.5,
    computeHoldSec: 1.5,
    sfx: 'subtle',
  }),
});

export const ADAPTIVE_WPM_RATE_CONFIG = Object.freeze({
  step: 0.04,
  minRate: 0.72,
  maxRate: 1.04,
});

function roundSec(v) {
  return Number(Number(v || 0).toFixed(6));
}

function writeAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
}

/** Look up a named audio pacing preset (`calm-tutor` or `standard-clip`). */
export function resolveAudioPreset(name = 'calm-tutor') {
  const key = String(name || 'calm-tutor').trim();
  const preset = AUDIO_PRESETS[key];
  if (!preset) {
    throw new Error(`Unknown audio preset "${key}" | fix: use ${Object.keys(AUDIO_PRESETS).join(', ')}`);
  }
  return preset;
}

/** Quantize adaptive speaking rate onto `0.04` steps clamped inside `[0.72, 1.04]` when spoken WPM leaves target bounds. */
export function quantizeAdaptiveRate(currentRate, spokenWpm, cfg = {}) {
  const minWpm = Number.isFinite(Number(cfg.min)) ? Number(cfg.min) : CALM_TUTOR_WPM_BOUNDS.min;
  const maxWpm = Number.isFinite(Number(cfg.max)) ? Number(cfg.max) : CALM_TUTOR_WPM_BOUNDS.max;
  const targetWpm = Number.isFinite(Number(cfg.target)) ? Number(cfg.target) : CALM_TUTOR_WPM_BOUNDS.target;
  const step = Number.isFinite(Number(cfg.step)) && Number(cfg.step) > 0 ? Number(cfg.step) : ADAPTIVE_WPM_RATE_CONFIG.step;
  const minRate = Number.isFinite(Number(cfg.minRate)) ? Number(cfg.minRate) : ADAPTIVE_WPM_RATE_CONFIG.minRate;
  const maxRate = Number.isFinite(Number(cfg.maxRate)) ? Number(cfg.maxRate) : ADAPTIVE_WPM_RATE_CONFIG.maxRate;

  const rate = Number(currentRate);
  const wpm = Number(spokenWpm);
  if (!Number.isFinite(rate) || rate <= 0) return minRate;
  if (!Number.isFinite(wpm) || wpm <= 0) return rate;
  if (wpm >= minWpm && wpm <= maxWpm) return rate;

  const rawNext = rate * (targetWpm / wpm);
  const quantized = Math.round(rawNext / step) * step;
  const clamped = Math.max(minRate, Math.min(maxRate, quantized));
  return Number(clamped.toFixed(4));
}

function clampScaledRate(val) {
  return Number(Math.max(0.5, Math.min(1.8, Number(val))).toFixed(4));
}

function scaleAdaptiveConfig(cfg, baseRate, presetRate) {
  const bRate = Number(baseRate);
  const pRate = Number(presetRate);
  if (!Number.isFinite(bRate) || bRate <= 0 || !Number.isFinite(pRate) || pRate <= 0 || Math.abs(bRate - pRate) <= 1e-4) {
    return cfg;
  }
  const scale = bRate / pRate;
  const out = { ...cfg };
  for (const key of ['min', 'max', 'target', 'warnAbove', 'failAbove']) {
    if (out[key] != null && Number.isFinite(Number(out[key]))) {
      out[key] = Number((Number(out[key]) * scale).toFixed(2));
    }
  }
  const safeBase = clampScaledRate(bRate);
  let minRate = out.minRate != null && Number.isFinite(Number(out.minRate))
    ? clampScaledRate(Number(out.minRate) * scale)
    : safeBase;
  let maxRate = out.maxRate != null && Number.isFinite(Number(out.maxRate))
    ? clampScaledRate(Number(out.maxRate) * scale)
    : safeBase;
  if (minRate > safeBase) minRate = safeBase;
  if (maxRate < safeBase) maxRate = safeBase;
  if (minRate > maxRate) minRate = maxRate;
  out.minRate = minRate;
  out.maxRate = maxRate;
  return out;
}

const ADAPTIVE_WPM_ALLOWED_KEYS = new Set([
  'min', 'max', 'target', 'warnAbove', 'failAbove', 'step', 'minRate', 'maxRate',
]);

function normalizeAdaptiveOption(rawVal, flagName = 'adaptiveWpm') {
  if (rawVal === undefined) return undefined;
  if (rawVal === null) return null;
  if (rawVal === true || rawVal === 1) return true;
  if (rawVal === false || rawVal === 0) return false;
  if (typeof rawVal === 'string') {
    const norm = rawVal.trim().toLowerCase();
    if (norm === 'true' || norm === '1') return true;
    if (norm === 'false' || norm === '0') return false;
    throw new Error(`Invalid ${flagName} ${JSON.stringify(rawVal)} (expected true|false|1|0)`);
  }
  const isPlainObj = rawVal !== null
    && typeof rawVal === 'object'
    && !Array.isArray(rawVal)
    && (Object.getPrototypeOf(rawVal) === Object.prototype || Object.getPrototypeOf(rawVal) === null);
  if (isPlainObj) {
    const cleaned = {};
    for (const key of Object.keys(rawVal)) {
      if (!ADAPTIVE_WPM_ALLOWED_KEYS.has(key)) {
        throw new Error(`Invalid ${flagName} key ${JSON.stringify(key)} (allowed: ${[...ADAPTIVE_WPM_ALLOWED_KEYS].join(', ')})`);
      }
      const val = rawVal[key];
      if (val === undefined) continue;
      if ((typeof val !== 'number' && typeof val !== 'string') || (typeof val === 'string' && val.trim() === '')) {
        throw new Error(`Invalid ${flagName}.${key} ${JSON.stringify(val)} (expected finite positive number)`);
      }
      const num = Number(val);
      if (!Number.isFinite(num) || num <= 0) {
        throw new Error(`Invalid ${flagName}.${key} ${JSON.stringify(val)} (expected finite positive number)`);
      }
      cleaned[key] = num;
    }
    if (cleaned.min !== undefined && cleaned.max !== undefined && cleaned.min > cleaned.max) {
      throw new Error(`Invalid ${flagName} bounds: min (${cleaned.min}) > max (${cleaned.max})`);
    }
    if (cleaned.minRate !== undefined && cleaned.maxRate !== undefined && cleaned.minRate > cleaned.maxRate) {
      throw new Error(`Invalid ${flagName} rate bounds: minRate (${cleaned.minRate}) > maxRate (${cleaned.maxRate})`);
    }
    if (cleaned.warnAbove !== undefined && cleaned.failAbove !== undefined && cleaned.warnAbove > cleaned.failAbove) {
      throw new Error(`Invalid ${flagName} thresholds: warnAbove (${cleaned.warnAbove}) > failAbove (${cleaned.failAbove})`);
    }
    return cleaned;
  }
  throw new Error(`Invalid ${flagName} ${JSON.stringify(rawVal)} (expected true|false|1|0 or config object)`);
}

/** Resolve adaptive WPM configuration, disabling on false/null and scaling bounds proportionally for non-default rates. */
export function resolveAdaptiveConfig(optsAdaptive, presetAdaptive, { baseRate, presetRate } = {}) {
  const normalized = normalizeAdaptiveOption(optsAdaptive, 'adaptiveWpm');
  if (normalized === false || normalized === null) return null;
  const base = presetAdaptive || AUDIO_PRESETS['calm-tutor'].adaptiveWpm;
  if (normalized === true) {
    return scaleAdaptiveConfig({ ...ADAPTIVE_WPM_RATE_CONFIG, ...base }, baseRate, presetRate);
  }
  if (normalized && typeof normalized === 'object') {
    const merged = { ...ADAPTIVE_WPM_RATE_CONFIG, ...base, ...normalized };
    if (merged.min > merged.max) {
      throw new Error(`Invalid adaptiveWpm bounds: min (${merged.min}) > max (${merged.max})`);
    }
    if (merged.minRate > merged.maxRate) {
      throw new Error(`Invalid adaptiveWpm rate bounds: minRate (${merged.minRate}) > maxRate (${merged.maxRate})`);
    }
    if (normalized.target !== undefined) {
      if (merged.target < merged.min || merged.target > merged.max) {
        throw new Error(`Invalid adaptiveWpm target (${merged.target}) outside [${merged.min}, ${merged.max}]`);
      }
    } else if (normalized.min !== undefined || normalized.max !== undefined) {
      merged.target = Math.min(merged.max, Math.max(merged.min, merged.target));
    }
    if (normalized.max !== undefined) {
      if (normalized.failAbove === undefined) {
        merged.failAbove = merged.max + 13;
      }
      if (merged.failAbove != null && merged.failAbove < merged.max) {
        throw new Error(`Invalid adaptiveWpm thresholds: failAbove (${merged.failAbove}) < max (${merged.max})`);
      }
      if (normalized.warnAbove === undefined) {
        merged.warnAbove = Math.min(merged.max + 3, merged.failAbove);
      }
    }
    if (merged.warnAbove != null && merged.warnAbove < merged.max) {
      throw new Error(`Invalid adaptiveWpm thresholds: warnAbove (${merged.warnAbove}) < max (${merged.max})`);
    }
    if (merged.failAbove != null && merged.failAbove < merged.max) {
      throw new Error(`Invalid adaptiveWpm thresholds: failAbove (${merged.failAbove}) < max (${merged.max})`);
    }
    if (merged.warnAbove != null && merged.failAbove != null && merged.warnAbove > merged.failAbove) {
      throw new Error(`Invalid adaptiveWpm thresholds: warnAbove (${merged.warnAbove}) > failAbove (${merged.failAbove})`);
    }
    const hasExplicitBound = ['min', 'max', 'target', 'warnAbove', 'failAbove', 'minRate', 'maxRate']
      .some((k) => normalized[k] !== undefined);
    return hasExplicitBound ? merged : scaleAdaptiveConfig(merged, baseRate, presetRate);
  }
  return presetAdaptive
    ? scaleAdaptiveConfig({ ...ADAPTIVE_WPM_RATE_CONFIG, ...presetAdaptive }, baseRate, presetRate)
    : null;
}

/** Splice synthesized speech clause PCM buffers with exact zero-sample PCM silence for inline pauses. */
export function splicePauseSegments(segments = [], clauseResults = [], fallbackSampleRate = AUDIO_SAMPLE_RATE) {
  let clipSampleRate = Number(fallbackSampleRate) > 0 ? Number(fallbackSampleRate) : AUDIO_SAMPLE_RATE;
  for (const item of clauseResults) {
    if (item && Number(item.sampleRate) > 0) {
      clipSampleRate = Number(item.sampleRate);
      break;
    }
  }

  const chunks = [];
  const clauses = [];
  const pauses = [];
  let si = 0;
  let clauseIdx = 0;
  let pauseIdx = 0;
  let curSamples = 0;
  let spokenSamples = 0;
  let pauseSamples = 0;
  let voice = null;

  for (const seg of segments) {
    if (!seg) continue;
    if (seg.kind === 'speech') {
      const item = clauseResults[si++] || {};
      if (item.voice) voice = item.voice;
      const itemSamples = item.samples instanceof Int16Array
        ? item.samples
        : Int16Array.from(item.samples || []);
      const beatStartSec = curSamples / clipSampleRate;
      curSamples += itemSamples.length;
      spokenSamples += itemSamples.length;
      const beatEndSec = curSamples / clipSampleRate;
      chunks.push(itemSamples);
      clauses.push({
        index: clauseIdx++,
        text: seg.text,
        beatStartSec: roundSec(beatStartSec),
        beatEndSec: roundSec(beatEndSec),
      });
    } else if (seg.kind === 'pause') {
      const silence = createSilenceSamples(seg.sec, clipSampleRate);
      const beatStartSec = curSamples / clipSampleRate;
      curSamples += silence.length;
      pauseSamples += silence.length;
      const beatEndSec = curSamples / clipSampleRate;
      chunks.push(silence);
      const pauseEntry = {
        index: pauseIdx++,
        sec: seg.sec,
        beatStartSec: roundSec(beatStartSec),
        beatEndSec: roundSec(beatEndSec),
      };
      if (seg.pauseKind) {
        pauseEntry.pauseKind = seg.pauseKind;
        pauseEntry.kind = seg.pauseKind;
      }
      pauses.push(pauseEntry);
    }
  }

  const samples = concatInt16(chunks);
  return {
    samples,
    sampleRate: clipSampleRate,
    spokenSamples,
    pauseSamples,
    spokenSec: roundSec(spokenSamples / clipSampleRate),
    pauseSec: roundSec(pauseSamples / clipSampleRate),
    clipDurSec: roundSec(samples.length / clipSampleRate),
    clauses,
    pauses,
    voice,
  };
}

/** Synthesize a single narration string with inline `[pause Xs]` splicing and optional 2-pass adaptive WPM clamping. */
export async function synthesizeNarrationWithPauses(narration, opts = {}) {
  const presetName = opts.preset === false || opts.preset === null ? 'standard-clip' : (opts.preset || 'calm-tutor');
  const preset = resolveAudioPreset(presetName);
  const reqEngine = opts.engine || preset.engine || 'auto';
  const reqVoice = opts.voice || preset.voice || 'tutor';
  let rateUsed = Number(opts.rate != null ? opts.rate : preset.rate) || preset.rate;
  const pronounce = opts.pronounce || {};
  const cacheDir = getAudioCacheDir(opts.cacheDir);
  const offline = Boolean(opts.offline);
  const profile = opts.profile || null;
  const targetSampleRate = Number(opts.sampleRate) > 0 ? Number(opts.sampleRate) : AUDIO_SAMPLE_RATE;
  const synth = opts.synth || null;
  const batchFn = typeof opts.synthBatch === 'function' ? opts.synthBatch : synthesizeBatch;
  const hasExplicitRate = opts.rate != null;
  const parsedOptAdaptive = normalizeAdaptiveOption(opts.adaptiveWpm, 'adaptiveWpm');
  const effectiveAdaptiveOpt = (hasExplicitRate && parsedOptAdaptive === undefined) ? false : parsedOptAdaptive;
  const adaptiveCfg = resolveAdaptiveConfig(effectiveAdaptiveOpt, preset.adaptiveWpm, {
    baseRate: rateUsed,
    presetRate: preset.rate,
  });
  const maxPasses = Math.max(1, Number(opts.maxAdaptivePasses) || 2);

  const rawText = String(narration ?? '');
  const pointPauseSec = resolvePointPauseSec({ pointPauseSec: opts.pointPauseSec, episode: opts.episode });
  const segments = parsePauseSegments(rawText, { pointPauseSec });
  const sayPlain = stripPauseTags(rawText);
  const words = countSpokenWords(sayPlain);
  const speechItems = [];
  for (const seg of segments) {
    if (seg.kind !== 'speech') continue;
    const spoken = normalizeForSpeech(seg.text, pronounce);
    speechItems.push({ text: seg.text, spoken: spoken || seg.text, voice: reqVoice });
  }

  if (speechItems.length === 0) {
    const spliced = splicePauseSegments(segments, [], targetSampleRate);
    return {
      samples: spliced.samples,
      wavBuffer: encodeWav(spliced.samples, spliced.sampleRate),
      sampleRate: spliced.sampleRate,
      engine: reqEngine,
      voice: resolveVoice(reqVoice, reqEngine === 'auto' ? 'kokoro' : reqEngine),
      rateUsed,
      pointPauseSec,
      words,
      sayPlain,
      spokenSec: 0,
      pauseSec: spliced.pauseSec,
      durSec: spliced.clipDurSec,
      spokenWpm: 0,
      effectiveWpm: 0,
      wpmWarn: false,
      wpmFail: false,
      passes: 0,
      cachedCount: 0,
      totalClauses: 0,
      clauses: spliced.clauses,
      pauses: spliced.pauses,
    };
  }

  let passes = 0;
  let batch = await batchFn(speechItems, {
    engine: reqEngine,
    voice: reqVoice,
    rate: rateUsed,
    offline,
    profile,
    cacheDir,
    sampleRate: targetSampleRate,
    synth,
  });
  passes = 1;
  let spliced = splicePauseSegments(segments, batch.items, targetSampleRate);

  const computeRawSpokenWpm = (sp) => {
    const rawSec = sp.spokenSamples / sp.sampleRate;
    return rawSec > 0 && words > 0 ? (words / rawSec) * 60 : 0;
  };

  let rawSpokenWpm = computeRawSpokenWpm(spliced);
  for (let pass = 1; pass < maxPasses; pass++) {
    if (!adaptiveCfg || words <= 0 || spliced.spokenSamples <= 0) break;
    if (rawSpokenWpm >= adaptiveCfg.min && rawSpokenWpm <= adaptiveCfg.max) break;
    const nextRate = quantizeAdaptiveRate(rateUsed, rawSpokenWpm, adaptiveCfg);
    if (Math.abs(nextRate - rateUsed) < 0.005) break;
    rateUsed = nextRate;
    batch = await batchFn(speechItems, {
      engine: reqEngine,
      voice: reqVoice,
      rate: rateUsed,
      offline,
      profile,
      cacheDir,
      sampleRate: targetSampleRate,
      synth,
    });
    passes++;
    spliced = splicePauseSegments(segments, batch.items, targetSampleRate);
    rawSpokenWpm = computeRawSpokenWpm(spliced);
  }

  const rawSpokenSec = spliced.spokenSamples / spliced.sampleRate;
  const rawClipDurSec = spliced.samples.length / spliced.sampleRate;
  const spokenWpm = rawSpokenSec > 0 && words > 0 ? Number(((words / rawSpokenSec) * 60).toFixed(1)) : 0;
  const effectiveWpm = rawClipDurSec > 0 && words > 0 ? Number(((words / rawClipDurSec) * 60).toFixed(1)) : 0;
  const wpmWarn = Boolean(adaptiveCfg?.warnAbove && spokenWpm > adaptiveCfg.warnAbove);
  const wpmFail = Boolean(adaptiveCfg?.failAbove && spokenWpm > adaptiveCfg.failAbove);

  return {
    samples: spliced.samples,
    wavBuffer: encodeWav(spliced.samples, spliced.sampleRate),
    sampleRate: spliced.sampleRate,
    engine: batch.engine,
    voice: spliced.voice || resolveVoice(reqVoice, batch.engine === 'mock' ? 'kokoro' : batch.engine),
    rateUsed,
    pointPauseSec,
    words,
    sayPlain,
    spokenSec: spliced.spokenSec,
    pauseSec: spliced.pauseSec,
    durSec: spliced.clipDurSec,
    spokenWpm,
    effectiveWpm,
    wpmWarn,
    wpmFail,
    passes,
    cachedCount: batch.items.filter((x) => x.cached).length,
    totalClauses: speechItems.length,
    clauses: spliced.clauses,
    pauses: spliced.pauses,
  };
}

function normalizeEpisodeScenes(episode) {
  if (Array.isArray(episode?.scenes)) {
    return episode.scenes.map((sc, si) => ({
      sceneId: String(sc?.id || `s${String(si + 1).padStart(2, '0')}`),
      beats: Array.isArray(sc?.beats) ? sc.beats : [],
    }));
  }
  const beats = Array.isArray(episode?.beats) ? episode.beats : [];
  const scenes = [];
  const byId = new Map();
  for (const b of beats) {
    const sid = String(b?.sceneId || 's01');
    if (!byId.has(sid)) {
      const entry = { sceneId: sid, beats: [] };
      byId.set(sid, entry);
      scenes.push(entry);
    }
    byId.get(sid).beats.push(b);
  }
  return scenes;
}

function parseFiniteSec(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    if (raw.trim() === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function getBeatStopInfo(beat) {
  if (!beat) return { isStop: false, isCompute: false };
  const rawStop = typeof beat.stop === 'string' ? beat.stop.trim().toLowerCase() : '';
  const hasStopFlag = Boolean(
    rawStop
    || (beat.stop && typeof beat.stop === 'object' && !Array.isArray(beat.stop))
    || beat.stop === true,
  );
  const isStop = Boolean(beat.think || beat.predict || beat.compute || hasStopFlag);
  const isCompute = Boolean(beat.compute || rawStop === 'compute');
  return { isStop, isCompute };
}

function isQuestionStopBeat(beat) {
  return getBeatStopInfo(beat).isStop;
}

/** Resolve post-beat hold duration, enforcing the Q-B minimum hold floor (`3.5s`) on question stops. */
export function resolveBeatHoldSec(beat, preset = null, { minExplicitSec = 0 } = {}) {
  const { isStop, isCompute } = getBeatStopInfo(beat);
  const explicit = parseFiniteSec(beat?.holds?.postSec)
    ?? parseFiniteSec(beat?.audioHold)
    ?? parseFiniteSec(beat?.holdSec);
  if (explicit !== null) {
    return isStop
      ? Math.max(Q_HOLD_MIN_SEC, explicit)
      : Math.max(minExplicitSec, explicit);
  }
  if (isCompute) {
    return Math.max(Q_HOLD_MIN_SEC, preset?.computeHoldSec ?? preset?.predictHoldSec ?? preset?.holdSec ?? 6.5);
  }
  if (isStop) {
    return Math.max(Q_HOLD_MIN_SEC, preset?.predictHoldSec ?? preset?.holdSec ?? 4.5);
  }
  if (beat?.result) {
    return preset?.resultHoldSec ?? preset?.holdSec ?? 0.65;
  }
  return preset?.holdSec ?? 0.65;
}

/** Resolve effective post-beat hold, absorbing trailing inline `[pause ...]` into non-stop holds while keeping question stops intact. */
export function resolveEffectiveBeatHoldSec(beat, preset = null, segments = [], opts = {}) {
  const rawHoldSec = resolveBeatHoldSec(beat, preset, opts);
  const trailingPauseSec = trailingPauseSecFromSegments(segments);
  if (isQuestionStopBeat(beat)) {
    return { holdSec: rawHoldSec, rawHoldSec, trailingPauseSec };
  }
  return {
    holdSec: roundSec(Math.max(0, rawHoldSec - trailingPauseSec)),
    rawHoldSec,
    trailingPauseSec,
  };
}

/**
 * Batch-synthesize an entire episode's beats with `[pause Xs]` PCM splicing, 2-pass adaptive WPM clamping,
 * exact per-beat and per-scene `cues.json`, subtle earcon mixing, and display-clean `captions.vtt`.
 */
export async function buildEpisodeNarration(episode, opts = {}) {
  const profile = opts.profile || null;
  const presetName = opts.preset || episode?.audio?.preset || 'calm-tutor';
  const preset = resolveAudioPreset(presetName);
  const reqEngine = opts.engine || episode?.audio?.engine || preset.engine || 'auto';
  const reqVoice = opts.voice || episode?.audio?.voice || preset.voice || 'tutor';
  const fallbackRate = episode?.audio?.rate != null
    ? episode.audio.rate
    : (profile?.audioRate != null ? profile.audioRate : preset.rate);
  const baseRate = Number(opts.rate != null ? opts.rate : fallbackRate) || preset.rate;
  const sfxMode = String(opts.sfx || episode?.audio?.sfx || preset.sfx || 'subtle').toLowerCase();
  const pronounce = { ...(episode?.pronounce || {}), ...(opts.pronounce || {}) };
  const cacheDir = getAudioCacheDir(opts.cacheDir);
  const offline = Boolean(opts.offline);
  const targetSampleRate = Number(opts.sampleRate) > 0 ? Number(opts.sampleRate) : AUDIO_SAMPLE_RATE;
  const synth = opts.synth || null;
  const batchFn = typeof opts.synthBatch === 'function' ? opts.synthBatch : synthesizeBatch;
  const hasExplicitRate = opts.rate != null;
  const parsedOptAdaptive = normalizeAdaptiveOption(opts.adaptiveWpm, 'adaptiveWpm');
  const rawAdaptiveOpt = parsedOptAdaptive !== undefined
    ? parsedOptAdaptive
    : (hasExplicitRate ? false : episode?.audio?.adaptiveWpm);
  const adaptiveCfg = resolveAdaptiveConfig(rawAdaptiveOpt, preset.adaptiveWpm, {
    baseRate,
    presetRate: preset.rate,
  });
  const maxPasses = Math.max(1, Number(opts.maxAdaptivePasses) || 2);
  const pointPauseSec = resolvePointPauseSec({ pointPauseSec: opts.pointPauseSec, episode });

  const rawScenes = normalizeEpisodeScenes(episode);
  const flatBeatEntries = [];
  const speakingEntries = [];

  for (let si = 0; si < rawScenes.length; si++) {
    const sc = rawScenes[si];
    for (let bi = 0; bi < sc.beats.length; bi++) {
      const beat = sc.beats[bi] || {};
      const beatId = String(beat.id || beat.name || `${sc.sceneId}.${String.fromCharCode(97 + bi)}`);
      const rawText = String(beat.narration ?? beat.say ?? '').trim();
      const segments = parsePauseSegments(rawText, { pointPauseSec });
      const sayPlain = stripPauseTags(rawText);
      const words = countSpokenWords(sayPlain);
      const explicitLead = parseFiniteSec(beat.holds?.leadSec) ?? parseFiniteSec(beat.audioLead);
      const leadSec = explicitLead !== null ? Math.max(0, explicitLead) : preset.leadSec;
      const { holdSec, trailingPauseSec } = resolveEffectiveBeatHoldSec(beat, preset, segments);
      const beatVoice = beat.voice || reqVoice;

      const speechClauses = [];
      for (const seg of segments) {
        if (seg.kind !== 'speech') continue;
        const spoken = normalizeForSpeech(seg.text, pronounce);
        speechClauses.push({ text: seg.text, spoken: spoken || seg.text, voice: beatVoice });
      }

      const entry = {
        si,
        bi,
        sceneId: sc.sceneId,
        beatId,
        beat,
        rawText,
        sayPlain,
        words,
        segments,
        speechClauses,
        leadSec,
        holdSec,
        trailingPauseSec,
        rateUsed: baseRate,
        spliced: null,
        cachedFlags: [],
      };
      flatBeatEntries.push(entry);
      if (speechClauses.length > 0) speakingEntries.push(entry);
    }
  }

  let usedEngine = reqEngine;
  let epSampleRate = targetSampleRate;
  let passes = 0;

  async function synthEntryPlan(planEntries, fallbackRate) {
    const items = [];
    const spans = [];
    for (const { ent, rate } of planEntries) {
      const start = items.length;
      for (const cl of ent.speechClauses) items.push({ ...cl, rate });
      spans.push({ ent, rate, start, count: items.length - start });
    }
    if (items.length === 0) return;
    const uniqueRates = new Set(planEntries.map((p) => p.rate));
    const batch = await batchFn(items, {
      engine: reqEngine,
      voice: reqVoice,
      rate: uniqueRates.size === 1 ? [...uniqueRates][0] : fallbackRate,
      offline,
      profile,
      cacheDir,
      sampleRate: targetSampleRate,
      synth,
    });
    usedEngine = batch.engine || usedEngine;
    for (const sp of spans) {
      const slice = batch.items.slice(sp.start, sp.start + sp.count);
      sp.ent.rateUsed = sp.rate;
      sp.ent.spliced = splicePauseSegments(sp.ent.segments, slice, targetSampleRate);
      sp.ent.cachedFlags = slice.map((x) => Boolean(x.cached));
      epSampleRate = sp.ent.spliced.sampleRate;
    }
  }

  if (speakingEntries.length > 0) {
    await synthEntryPlan(speakingEntries.map((ent) => ({ ent, rate: baseRate })), baseRate);
    passes = 1;

    for (let pass = 1; pass < maxPasses; pass++) {
      if (!adaptiveCfg) break;
      const retryPlan = [];
      for (const ent of speakingEntries) {
        const sp = ent.spliced;
        if (!sp || ent.words <= 0 || sp.spokenSamples <= 0) continue;
        const rawSpokenWpm = (ent.words / (sp.spokenSamples / sp.sampleRate)) * 60;
        if (rawSpokenWpm >= adaptiveCfg.min && rawSpokenWpm <= adaptiveCfg.max) continue;
        const nextRate = quantizeAdaptiveRate(ent.rateUsed, rawSpokenWpm, adaptiveCfg);
        if (Math.abs(nextRate - ent.rateUsed) < 0.005) continue;
        retryPlan.push({ ent, rate: nextRate });
      }
      if (retryPlan.length === 0) break;
      passes++;
      await synthEntryPlan(retryPlan, baseRate);
    }
  }

  for (const ent of flatBeatEntries) {
    if (!ent.spliced) {
      ent.spliced = splicePauseSegments(ent.segments, [], epSampleRate);
    }
  }

  const timelineClips = [];
  const sfxEvents = [];
  const vttCues = [];
  const scenesMap = {};
  const sceneList = [];
  const beatsMap = {};
  const beatList = [];
  const manifestClips = [];
  const wpmWarnings = [];
  const wpmFailures = [];

  let cursorSec = 0;
  let totalClauses = 0;
  let cachedCount = 0;
  let firstResolvedVoice = resolveVoice(reqVoice, usedEngine === 'mock' ? 'kokoro' : usedEngine);

  for (let si = 0; si < rawScenes.length; si++) {
    const sc = rawScenes[si];
    const sceneStartSec = cursorSec;
    const sceneBeatIds = [];
    const sceneEntries = flatBeatEntries.filter((e) => e.si === si);

    if (sfxMode === 'subtle' && si > 0 && sceneEntries.length > 0) {
      sfxEvents.push({
        kind: 'tick',
        startSample: Math.round(sceneStartSec * epSampleRate),
        gain: 0.7,
        maxPeak: SUBTLE_EARCON_MAX_PEAK,
      });
    }

    for (const ent of sceneEntries) {
      const sp = ent.spliced;
      const hasSpeech = ent.speechClauses.length > 0;
      const clipDurSec = sp.samples.length / epSampleRate;
      const explicitDur = Number(ent.beat?.durSec ?? ent.beat?.dur);
      const minBeatDur = hasSpeech
        ? ent.leadSec + clipDurSec + ent.holdSec
        : (clipDurSec > 0 ? ent.leadSec + clipDurSec + ent.holdSec : ent.holdSec);
      const durSec = Number.isFinite(explicitDur) && explicitDur > minBeatDur ? explicitDur : minBeatDur;

      const beatStartSec = cursorSec;
      const beatEndSec = beatStartSec + durSec;
      const sceneBeatStartSec = beatStartSec - sceneStartSec;
      const sceneBeatEndSec = beatEndSec - sceneStartSec;
      const voiceStartSec = beatStartSec + (hasSpeech || clipDurSec > 0 ? ent.leadSec : 0);
      const voiceEndSec = voiceStartSec + clipDurSec;
      const voiceSceneStartSec = sceneBeatStartSec + (hasSpeech || clipDurSec > 0 ? ent.leadSec : 0);

      if (sp.voice) firstResolvedVoice = sp.voice;
      totalClauses += ent.speechClauses.length;
      cachedCount += ent.cachedFlags.filter(Boolean).length;

      if (sp.samples.length > 0) {
        timelineClips.push({
          samples: sp.samples,
          startSample: Math.round(voiceStartSec * epSampleRate),
          gain: 1.0,
        });
      }

      if (sfxMode === 'subtle') {
        if (isQuestionStopBeat(ent.beat)) {
          const ponderAt = Math.min(Math.max(beatStartSec, beatEndSec - 0.3), voiceEndSec);
          sfxEvents.push({
            kind: 'ponder',
            startSample: Math.round(ponderAt * epSampleRate),
            gain: 0.8,
            maxPeak: SUBTLE_EARCON_MAX_PEAK,
          });
        } else if (ent.beat?.result) {
          const chimeAt = Math.max(voiceStartSec, Math.min(beatEndSec - 0.35, voiceEndSec + 0.25));
          sfxEvents.push({
            kind: 'chime',
            startSample: Math.round(chimeAt * epSampleRate),
            gain: 0.85,
            maxPeak: SUBTLE_EARCON_MAX_PEAK,
          });
        }
      }

      if (ent.sayPlain) {
        vttCues.push({
          startSec: roundSec(voiceStartSec),
          endSec: roundSec(Math.max(voiceEndSec, voiceStartSec + 0.1)),
          text: ent.sayPlain,
          sayPlain: ent.sayPlain,
        });
      }

      const rawSpokenSec = sp.spokenSamples / epSampleRate;
      const rawClipDurSec = sp.samples.length / epSampleRate;
      const spokenWpm = rawSpokenSec > 0 && ent.words > 0 ? Number(((ent.words / rawSpokenSec) * 60).toFixed(1)) : 0;
      const effectiveWpm = rawClipDurSec > 0 && ent.words > 0 ? Number(((ent.words / rawClipDurSec) * 60).toFixed(1)) : 0;

      if (ent.words > 0 && rawSpokenSec > 0) {
        if (adaptiveCfg?.failAbove && spokenWpm > adaptiveCfg.failAbove) {
          wpmFailures.push({ beatId: ent.beatId, spokenWpm, limit: adaptiveCfg.failAbove });
        } else if (adaptiveCfg?.warnAbove && spokenWpm > adaptiveCfg.warnAbove) {
          wpmWarnings.push({ beatId: ent.beatId, spokenWpm, limit: adaptiveCfg.warnAbove });
        }
      }

      const clauses = sp.clauses.map((cl) => ({
        index: cl.index,
        text: cl.text,
        beatStartSec: cl.beatStartSec,
        beatEndSec: cl.beatEndSec,
        sceneStartSec: roundSec(voiceSceneStartSec + cl.beatStartSec),
        sceneEndSec: roundSec(voiceSceneStartSec + cl.beatEndSec),
        episodeStartSec: roundSec(voiceStartSec + cl.beatStartSec),
        episodeEndSec: roundSec(voiceStartSec + cl.beatEndSec),
      }));

      const pauses = sp.pauses.map((p) => {
        const entry = {
          index: p.index,
          sec: p.sec,
          beatStartSec: p.beatStartSec,
          beatEndSec: p.beatEndSec,
          sceneStartSec: roundSec(voiceSceneStartSec + p.beatStartSec),
          sceneEndSec: roundSec(voiceSceneStartSec + p.beatEndSec),
          episodeStartSec: roundSec(voiceStartSec + p.beatStartSec),
          episodeEndSec: roundSec(voiceStartSec + p.beatEndSec),
        };
        if (p.pauseKind) {
          entry.pauseKind = p.pauseKind;
          entry.kind = p.pauseKind;
        }
        return entry;
      });

      const beatCue = {
        beatId: ent.beatId,
        sceneId: ent.sceneId,
        sceneStartSec: roundSec(sceneStartSec),
        beatStartSec: roundSec(beatStartSec),
        beatEndSec: roundSec(beatEndSec),
        sceneBeatStartSec: roundSec(sceneBeatStartSec),
        sceneBeatEndSec: roundSec(sceneBeatEndSec),
        voiceStartSec: roundSec(voiceStartSec),
        voiceEndSec: roundSec(voiceEndSec),
        voiceSceneStartSec: roundSec(voiceSceneStartSec),
        leadSec: roundSec(hasSpeech || clipDurSec > 0 ? ent.leadSec : 0),
        holdSec: roundSec(ent.holdSec),
        trailingPauseSec: roundSec(ent.trailingPauseSec),
        durSec: roundSec(durSec),
        clipDurSec: roundSec(clipDurSec),
        spokenSec: sp.spokenSec,
        pauseSec: sp.pauseSec,
        words: ent.words,
        spokenWpm,
        effectiveWpm,
        rateUsed: ent.rateUsed,
        voice: sp.voice || firstResolvedVoice,
        sayPlain: ent.sayPlain,
        clauses,
        pauses,
      };

      beatsMap[ent.beatId] = beatCue;
      beatList.push(beatCue);
      sceneBeatIds.push(ent.beatId);

      if (sp.samples.length > 0) {
        const wavBuf = encodeWav(sp.samples, epSampleRate);
        const relPath = `narration/clips/${ent.beatId}.wav`;
        const inputHash = crypto.createHash('sha256').update(JSON.stringify({
          engine: usedEngine,
          voice: beatCue.voice,
          rate: ent.rateUsed,
          pointPauseSec,
          pauseAware: true,
          text: ent.rawText,
        })).digest('hex');
        const audioHash = crypto.createHash('sha256').update(wavBuf).digest('hex');
        manifestClips.push({
          beatId: ent.beatId,
          path: relPath,
          text: ent.rawText,
          sayPlain: ent.sayPlain,
          inputHash,
          audioHash,
          sampleRate: epSampleRate,
          sampleCount: sp.samples.length,
          _wavBuf: wavBuf,
        });
      }

      cursorSec = beatEndSec;
    }

    const sceneEndSec = cursorSec;
    const sceneEntry = {
      sceneId: sc.sceneId,
      startSec: roundSec(sceneStartSec),
      endSec: roundSec(sceneEndSec),
      durSec: roundSec(sceneEndSec - sceneStartSec),
      beats: sceneBeatIds,
    };
    scenesMap[sc.sceneId] = sceneEntry;
    sceneList.push(sceneEntry);
  }

  const totalDurSec = roundSec(cursorSec);
  const totalSamples = Math.max(1, Math.round(cursorSec * epSampleRate));
  const episodeSamples = assembleTimeline({
    sampleRate: epSampleRate,
    totalSamples,
    clips: timelineClips,
    sfx: sfxEvents,
    maxSfxPeak: SUBTLE_EARCON_MAX_PEAK,
  });
  const episodeWavBuffer = encodeWav(episodeSamples, epSampleRate);
  const vtt = formatVtt(vttCues);

  const cues = {
    schemaVersion: 1,
    preset: presetName,
    engine: usedEngine,
    voice: firstResolvedVoice,
    sampleRate: epSampleRate,
    pointPauseSec,
    totalDurSec,
    scenes: scenesMap,
    sceneList,
    beats: beatsMap,
    beatList,
  };

  const manifest = {
    schemaVersion: 1,
    preset: presetName,
    voice: {
      engine: usedEngine,
      id: firstResolvedVoice,
      rate: baseRate,
      pauseAware: true,
    },
    clips: manifestClips.map(({ _wavBuf, ...rest }) => rest),
  };

  let files = null;
  if (opts.outDir) {
    const outDir = path.resolve(opts.outDir);
    const cuesPath = path.join(outDir, 'narration', 'cues.json');
    const episodeWavPath = path.join(outDir, 'narration', 'episode.wav');
    const manifestPath = path.join(outDir, 'narration', 'manifest.json');
    const captionsPath = opts.captionsOutPath ? path.resolve(opts.captionsOutPath) : path.join(outDir, 'captions.vtt');
    const clipPaths = [];

    for (const mc of manifestClips) {
      const absClip = path.join(outDir, mc.path);
      writeAtomic(absClip, mc._wavBuf);
      clipPaths.push(absClip);
    }
    writeAtomic(cuesPath, JSON.stringify(cues, null, 2) + '\n');
    writeAtomic(episodeWavPath, episodeWavBuffer);
    writeAtomic(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    writeAtomic(captionsPath, vtt);

    files = { outDir, cuesPath, episodeWavPath, manifestPath, captionsPath, clipPaths };
  }

  return {
    cues,
    vtt,
    episodeSamples,
    episodeWavBuffer,
    sampleRate: epSampleRate,
    engine: usedEngine,
    voice: firstResolvedVoice,
    preset: presetName,
    pointPauseSec,
    totalDurSec,
    cachedCount,
    totalClauses,
    passes,
    manifest,
    wpmWarnings,
    wpmFailures,
    files,
  };
}

function relDisplay(absPath) {
  const rel = path.relative(process.cwd(), absPath);
  return rel && !rel.startsWith('..') ? rel : absPath;
}

export function sidecarPath(filePath, newExt) {
  const p = path.parse(path.resolve(filePath));
  return path.join(p.dir, `${p.name}${newExt}`);
}

function defaultOutDir() {
  return path.resolve(process.cwd()) === ROOT ? path.join(ROOT, 'out') : path.join(process.cwd(), 'ink-out');
}

function resolveSpeakOut(outFlag, format, stem = 'audio') {
  const ext = format === 'card' ? 'html' : format;
  if (!outFlag) return path.join(defaultOutDir(), `${stem}.${ext}`);
  const abs = path.resolve(outFlag);
  if (outFlag.endsWith('/') || outFlag.endsWith(path.sep) || (fs.existsSync(abs) && fs.statSync(abs).isDirectory())) {
    return path.join(abs, `${stem}.${ext}`);
  }
  return abs;
}

function inferSpeakFormat(flags) {
  if (flags.format) return String(flags.format).toLowerCase();
  if (flags.out) {
    const ext = path.extname(flags.out).toLowerCase();
    if (ext === '.html' || ext === '.htm') return 'card';
    if (ext === '.wav') return 'wav';
    if (ext === '.m4a') return 'm4a';
    if (ext === '.mp3') return 'mp3';
  }
  return 'mp3';
}

function readStdinIfPiped() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function probeDurationSec(filePath) {
  const res = cp.spawnSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', filePath,
  ], { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`ffprobe failed for ${filePath}: ${res.stderr || res.status}`);
  }
  return Number(res.stdout.trim()) || 0;
}

/** Synthesize per-beat audio for a lesson spec and return timings, clips, and combined WAV. */
export async function synthesizeLessonAudio(spec, flags = {}) {
  const profile = loadProfile();
  const presetName = flags.preset || spec.audio?.preset || profile.audioPreset || null;
  const preset = presetName ? resolveAudioPreset(presetName) : null;

  const engine = flags.engine || spec.audio?.engine || profile.audioEngine || preset?.engine || 'auto';
  const voice = flags.voice || spec.audio?.voice || profile.audioVoice || preset?.voice || 'tutor';
  const rate = Number(flags.rate != null ? flags.rate : (spec.audio?.rate != null ? spec.audio.rate : (profile.audioRate != null ? profile.audioRate : (preset?.rate || 1.0)))) || 1.0;
  const sfxMode = String(flags.sfx || spec.audio?.sfx || profile.audioSfx || preset?.sfx || 'subtle').toLowerCase();
  const pronounce = spec.pronounce || {};
  const beats = Array.isArray(spec.beats) ? spec.beats : [];
  const rawFlagAdaptive = flags.adaptiveWpm !== undefined ? flags.adaptiveWpm : flags['adaptive-wpm'];
  const explicitAdaptive = normalizeAdaptiveOption(rawFlagAdaptive, '--adaptive-wpm');
  const hasExplicitRate = flags.rate != null;
  const effectiveAdaptiveOpt = explicitAdaptive !== undefined
    ? explicitAdaptive
    : (hasExplicitRate ? false : spec.audio?.adaptiveWpm);
  const adaptiveCfg = resolveAdaptiveConfig(
    effectiveAdaptiveOpt,
    preset?.adaptiveWpm || null,
    { baseRate: rate, presetRate: preset?.rate },
  );
  const cacheDir = getAudioCacheDir(flags.cacheDir);
  const synth = flags.synth || null;
  const batchFn = typeof flags.synthBatch === 'function' ? flags.synthBatch : synthesizeBatch;
  const targetSampleRate = Number(flags.sampleRate) > 0 ? Number(flags.sampleRate) : AUDIO_SAMPLE_RATE;
  const pointPauseSec = resolvePointPauseSec({
    pointPauseSec: flags.pointPauseSec ?? flags['point-pause'],
    episode: spec,
  });

  const items = [];
  const beatMap = [];
  for (let k = 0; k < beats.length; k++) {
    const b = beats[k];
    const rawText = String(b.narration || b.say || '').trim();
    const segments = parsePauseSegments(rawText, { pointPauseSec });
    const sayPlain = stripPauseTags(rawText);
    const words = countSpokenWords(sayPlain);
    const hasInlinePauses = segments.some((s) => s.kind === 'pause');
    const speechSegs = segments.filter((s) => s.kind === 'speech');
    if (speechSegs.length === 0) {
      const isStop = isQuestionStopBeat(b);
      const explicitLead = parseFiniteSec(b?.holds?.leadSec) ?? parseFiniteSec(b?.audioLead);
      const lead = isStop ? (explicitLead !== null ? Math.max(0, explicitLead) : (preset ? preset.leadSec : 0.35)) : 0;
      const hold = isStop ? resolveBeatHoldSec(b, preset, { minExplicitSec: 0.15 }) : 0;
      const pauseSp = isStop ? splicePauseSegments(segments, [], targetSampleRate) : null;
      const pauseDur = pauseSp ? pauseSp.samples.length / pauseSp.sampleRate : 0;
      beatMap.push({ k, hasAudio: false, rawText: '', sayPlain: '', spoken: '', segments, words: 0, lead, hold, pauseDur });
      continue;
    }

    const defaultLead = preset ? preset.leadSec : 0.35;
    const explicitLead = parseFiniteSec(b.holds?.leadSec) ?? parseFiniteSec(b.audioLead);
    const lead = explicitLead !== null ? Math.max(0, explicitLead) : defaultLead;
    const { holdSec: hold } = resolveEffectiveBeatHoldSec(b, preset, segments, { minExplicitSec: 0.15 });

    const startIdx = items.length;
    if (hasInlinePauses || adaptiveCfg || speechSegs.length > 1) {
      for (const seg of speechSegs) {
        const spoken = normalizeForSpeech(seg.text, pronounce);
        items.push({ text: seg.text, spoken: spoken || seg.text, voice: b.voice || voice, rate });
      }
    } else {
      const spoken = normalizeForSpeech(rawText, pronounce);
      items.push({ text: rawText, spoken: spoken || rawText, voice: b.voice || voice, rate });
    }
    const count = items.length - startIdx;
    beatMap.push({
      k,
      hasAudio: true,
      startIdx,
      count,
      rawText,
      sayPlain,
      spoken: items.slice(startIdx, startIdx + count).map((x) => x.spoken).join(' '),
      segments,
      words,
      lead,
      hold,
      rateUsed: rate,
      spliced: null,
      cachedCount: 0,
    });
  }

  let batch = items.length > 0
    ? await batchFn(items, { engine, voice, rate, offline: Boolean(flags.offline), profile, cacheDir, sampleRate: targetSampleRate, synth })
    : { engine: 'none', fallbackWarn: null, items: [] };

  for (const bm of beatMap) {
    if (!bm.hasAudio) continue;
    const slice = batch.items.slice(bm.startIdx, bm.startIdx + bm.count);
    bm.spliced = splicePauseSegments(bm.segments, slice, targetSampleRate);
    bm.cachedCount = slice.filter((x) => x.cached).length;
  }

  if (adaptiveCfg && items.length > 0) {
    const byRate = new Map();
    for (const bm of beatMap) {
      if (!bm.hasAudio || !bm.spliced || bm.words <= 0 || bm.spliced.spokenSamples <= 0) continue;
      const rawWpm = (bm.words / (bm.spliced.spokenSamples / bm.spliced.sampleRate)) * 60;
      if (rawWpm >= adaptiveCfg.min && rawWpm <= adaptiveCfg.max) continue;
      const nextRate = quantizeAdaptiveRate(bm.rateUsed, rawWpm, adaptiveCfg);
      if (Math.abs(nextRate - bm.rateUsed) < 0.005) continue;
      if (!byRate.has(nextRate)) byRate.set(nextRate, []);
      byRate.get(nextRate).push(bm);
    }
    for (const [nextRate, group] of byRate.entries()) {
      const retryItems = [];
      const retrySpans = [];
      for (const bm of group) {
        const s0 = retryItems.length;
        for (const it of items.slice(bm.startIdx, bm.startIdx + bm.count)) {
          retryItems.push({ ...it, rate: nextRate });
        }
        retrySpans.push({ bm, s0, count: retryItems.length - s0 });
      }
      const retryBatch = await batchFn(retryItems, {
        engine,
        voice,
        rate: nextRate,
        offline: Boolean(flags.offline),
        profile,
        cacheDir,
        sampleRate: targetSampleRate,
        synth,
      });
      for (const sp of retrySpans) {
        const slice = retryBatch.items.slice(sp.s0, sp.s0 + sp.count);
        sp.bm.rateUsed = nextRate;
        sp.bm.spliced = splicePauseSegments(sp.bm.segments, slice, targetSampleRate);
        sp.bm.cachedCount = slice.filter((x) => x.cached).length;
      }
    }
  }

  const timings = [];
  const beatClips = [];
  let cachedCount = 0;

  for (const bm of beatMap) {
    if (!bm.hasAudio) {
      const pauseDur = bm.pauseDur || 0;
      const minDur = (bm.lead || 0) + pauseDur + (bm.hold || 0);
      timings.push({
        k: bm.k,
        minDur: Number(minDur.toFixed(3)),
        audioDur: Number(pauseDur.toFixed(3)),
        lead: bm.lead || 0,
        hold: bm.hold || 0,
      });
      beatClips.push({
        k: bm.k,
        lead: bm.lead || 0,
        hold: bm.hold || 0,
        dur: 0,
        dataUri: null,
        text: '',
        sayPlain: '',
        spoken: '',
      });
      continue;
    }
    cachedCount += bm.cachedCount;
    const sp = bm.spliced;
    const audioDur = sp.samples.length / sp.sampleRate;
    const minDur = bm.lead + audioDur + bm.hold;
    const rawSpokenSec = sp.spokenSamples / sp.sampleRate;
    const spokenWpm = rawSpokenSec > 0 && bm.words > 0 ? Number(((bm.words / rawSpokenSec) * 60).toFixed(1)) : 0;
    const effectiveWpm = audioDur > 0 && bm.words > 0 ? Number(((bm.words / audioDur) * 60).toFixed(1)) : 0;
    timings.push({ k: bm.k, minDur: Number(minDur.toFixed(3)), audioDur: Number(audioDur.toFixed(3)), lead: bm.lead, hold: bm.hold });
    beatClips.push({
      k: bm.k,
      lead: bm.lead,
      hold: bm.hold,
      dur: Number(audioDur.toFixed(3)),
      samples: sp.samples,
      text: bm.sayPlain,
      sayPlain: bm.sayPlain,
      spoken: bm.spoken,
      voice: sp.voice || resolveVoice(voice, batch.engine === 'none' ? 'espeak' : batch.engine),
      clauses: sp.clauses,
      pauses: sp.pauses,
      spokenSec: sp.spokenSec,
      pauseSec: sp.pauseSec,
      spokenWpm,
      effectiveWpm,
      rateUsed: bm.rateUsed,
      dataUri: flags.embedDataUri ? wavSamplesToMp3DataUri(sp.samples, sp.sampleRate, '64k') : null,
    });
  }

  return {
    engine: batch.engine,
    voice: resolveVoice(voice, batch.engine === 'none' ? 'espeak' : batch.engine),
    fallbackWarn: batch.fallbackWarn,
    sfxMode,
    cachedCount,
    totalClips: items.length,
    timings,
    beatClips,
  };
}

/** Assemble 48kHz WAV timeline + optional SFX + VTT cues from measured Chrome beat timings. */
export function buildLessonTimelineAudio(chromeBeats, lessonAudio, { sfxMode = 'off' } = {}) {
  const totalSec = chromeBeats.length ? chromeBeats[chromeBeats.length - 1].t1 : 0;
  const totalSamples = Math.max(1, Math.round(totalSec * AUDIO_SAMPLE_RATE));
  const clips = [];
  const sfx = [];
  const cues = [];

  for (let k = 0; k < chromeBeats.length; k++) {
    const cb = chromeBeats[k];
    const bc = lessonAudio.beatClips[k];
    if (sfxMode === 'subtle') {
      if (k > 0) {
        sfx.push({ kind: 'tick', startSample: Math.round(cb.t0 * AUDIO_SAMPLE_RATE), gain: 0.7, maxPeak: SUBTLE_EARCON_MAX_PEAK });
      }
      if (Array.isArray(cb.pauses) && cb.pauses.length > 0) {
        sfx.push({ kind: 'ponder', startSample: Math.round(cb.pauses[0] * AUDIO_SAMPLE_RATE), gain: 0.8, maxPeak: SUBTLE_EARCON_MAX_PEAK });
      }
      if (k === chromeBeats.length - 1) {
        const chimeAt = Math.max(cb.t0 + 0.2, cb.t1 - 0.55);
        sfx.push({ kind: 'chime', startSample: Math.round(chimeAt * AUDIO_SAMPLE_RATE), gain: 0.85, maxPeak: SUBTLE_EARCON_MAX_PEAK });
      }
    }
    if (bc && bc.samples) {
      const startSec = cb.t0 + (bc.lead ?? 0.35);
      const startSample = Math.round(startSec * AUDIO_SAMPLE_RATE);
      clips.push({ samples: bc.samples, startSample, gain: 1.0 });
      cues.push({
        startSec,
        endSec: startSec + bc.dur,
        text: stripPauseTags(bc.sayPlain ?? bc.text),
      });
    }
  }

  const samples = assembleTimeline({ sampleRate: AUDIO_SAMPLE_RATE, totalSamples, clips, sfx, maxSfxPeak: SUBTLE_EARCON_MAX_PEAK });
  return { wavBuffer: encodeWav(samples, AUDIO_SAMPLE_RATE), cues, totalSec: samples.length / AUDIO_SAMPLE_RATE };
}

/** Mux an MP4 video with WAV/audio, automatically extending the last frame with tpad if audio is longer. */
export function muxVideoWithAudio({ videoPath, audioPath, outPath, fit = 'pad' }) {
  const vidDur = probeDurationSec(videoPath);
  const audDur = probeDurationSec(audioPath);
  const delta = Math.max(0, audDur - vidDur);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpOut = `${outPath}.mux.${process.pid}.mp4`;

  const args = ['-y', '-loglevel', 'error', '-i', videoPath, '-i', audioPath];
  if (fit === 'pad' && delta > 0.05) {
    args.push(
      '-vf', `tpad=stop_mode=clone:stop_duration=${(delta + 0.15).toFixed(3)}`,
      '-c:v', 'libx264', '-profile:v', 'high', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p',
    );
  } else {
    args.push('-c:v', 'copy');
  }
  args.push(
    '-c:a', 'aac', '-ar', String(AUDIO_SAMPLE_RATE), '-ac', '1', '-b:a', '96k',
    '-map', '0:v:0', '-map', '1:a:0',
  );
  if (fit === 'trim') args.push('-shortest');
  args.push('-movflags', '+faststart', tmpOut);

  const res = cp.spawnSync('ffmpeg', args, { encoding: 'utf8' });
  if (res.status !== 0) {
    fs.rmSync(tmpOut, { force: true });
    throw new Error(`ffmpeg mux failed: ${res.stderr || res.status}`);
  }
  fs.renameSync(tmpOut, outPath);
  return { outPath, videoDur: vidDur, audioDur: audDur, finalDur: probeDurationSec(outPath), paddedSec: delta > 0.05 && fit === 'pad' ? delta + 0.15 : 0 };
}

/** Synthesize inline/file/dialogue speech + subtle SFX to an audio file or HTML card, with optional VTT/manifest sidecars. */
export async function synthesizeSpeechToFile({
  text = '',
  file = '',
  dialogue = false,
  pronounce = {},
  preset: presetOpt,
  engine,
  voice,
  rate,
  sfx,
  offline = false,
  format = 'mp3',
  bitrate = '96k',
  normalize = true,
  outPath,
  look,
  pal,
  title,
  captions = false,
  captionOutPath = '',
  manifest = false,
  manifestOutPath = '',
  profile: passedProfile,
  cacheDir,
  synth,
  pointPauseSec,
} = {}) {
  const profile = passedProfile || loadProfile();
  const script = parseScriptInput({ text, file, dialogue: Boolean(dialogue), pronounce });
  const preset = presetOpt ? resolveAudioPreset(presetOpt) : null;
  const reqEngine = engine || script.engine || profile.audioEngine || preset?.engine || 'auto';
  const reqVoice = voice || script.voice || (script.isDialogue ? 'host' : profile.audioVoice || preset?.voice || 'tutor');
  const reqRate = Number(rate != null ? rate : (script.rate != null ? script.rate : (profile.audioRate != null ? profile.audioRate : (preset?.rate || 1.0)))) || 1.0;
  const sfxMode = String(sfx || script.sfx || profile.audioSfx || preset?.sfx || 'subtle').toLowerCase();
  const mergedPronounce = { ...(script.pronounce || {}), ...(pronounce || {}) };
  const resolvedPointPauseSec = resolvePointPauseSec({ pointPauseSec });

  const segPlans = [];
  const flatItems = [];
  for (const seg of script.segments) {
    const rawSegText = String(seg.rawText ?? seg.text ?? '');
    const pauseSegs = parsePauseSegments(rawSegText, { pointPauseSec: resolvedPointPauseSec });
    const hasPause = pauseSegs.some((p) => p.kind === 'pause');
    const speechSegs = pauseSegs.filter((p) => p.kind === 'speech');
    if (hasPause && speechSegs.length > 0) {
      const startIdx = flatItems.length;
      for (const ps of speechSegs) {
        const spk = normalizeForSpeech(ps.text, mergedPronounce);
        flatItems.push({ ...seg, text: ps.text, spoken: spk || ps.text });
      }
      segPlans.push({ seg, pauseSegs, startIdx, count: flatItems.length - startIdx, hasPause: true });
    } else {
      const startIdx = flatItems.length;
      flatItems.push(seg);
      segPlans.push({ seg, pauseSegs, startIdx, count: 1, hasPause: false });
    }
  }

  const batch = await synthesizeBatch(flatItems, {
    engine: reqEngine,
    voice: reqVoice,
    rate: reqRate,
    offline: Boolean(offline),
    profile,
    cacheDir: getAudioCacheDir(cacheDir),
    synth,
  });

  const clips = [];
  const sfxEvents = [];
  const cues = [];
  let cursorSec = 0;

  if (sfxMode === 'subtle') {
    sfxEvents.push({ kind: 'pop', startSample: 0, gain: 0.7, maxPeak: SUBTLE_EARCON_MAX_PEAK });
    cursorSec = 0.06;
  }

  for (let i = 0; i < segPlans.length; i++) {
    const plan = segPlans[i];
    const seg = plan.seg;
    const slice = batch.items.slice(plan.startIdx, plan.startIdx + plan.count);
    let segSamples;
    let segDurSec;
    let segVoice;
    if (plan.hasPause) {
      const sp = splicePauseSegments(plan.pauseSegs, slice, AUDIO_SAMPLE_RATE);
      segSamples = sp.samples;
      segDurSec = sp.clipDurSec;
      segVoice = sp.voice || slice[0]?.voice;
    } else {
      segSamples = slice[0].samples;
      segDurSec = slice[0].durationSec;
      segVoice = slice[0].voice;
    }
    if (i > 0 && sfxMode === 'subtle') {
      sfxEvents.push({ kind: 'tick', startSample: Math.round(Math.max(0, cursorSec - 0.1) * AUDIO_SAMPLE_RATE), gain: 0.65, maxPeak: SUBTLE_EARCON_MAX_PEAK });
    }
    const startSample = Math.round(cursorSec * AUDIO_SAMPLE_RATE);
    clips.push({ samples: segSamples, startSample, gain: 1.0 });
    const endSec = cursorSec + segDurSec;
    cues.push({
      id: seg.id,
      speaker: seg.speaker,
      voice: segVoice,
      startSec: Number(cursorSec.toFixed(3)),
      endSec: Number(endSec.toFixed(3)),
      text: stripPauseTags(seg.text),
    });
    cursorSec = endSec + (i < segPlans.length - 1 ? (seg.pauseMs || 220) / 1000 : 0.15);
  }

  if (sfxMode === 'subtle') {
    sfxEvents.push({ kind: 'chime', startSample: Math.round(Math.max(0, cursorSec - 0.05) * AUDIO_SAMPLE_RATE), gain: 0.8, maxPeak: SUBTLE_EARCON_MAX_PEAK });
    cursorSec += 0.3;
  }

  const timeline = assembleTimeline({
    sampleRate: AUDIO_SAMPLE_RATE,
    totalSamples: Math.round(cursorSec * AUDIO_SAMPLE_RATE),
    clips,
    sfx: sfxEvents,
    maxSfxPeak: SUBTLE_EARCON_MAX_PEAK,
  });

  const resolvedOut = path.resolve(outPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-speak-'));
  try {
    const rawWav = path.join(tmpDir, 'joined.wav');
    fs.writeFileSync(rawWav, encodeWav(timeline, AUDIO_SAMPLE_RATE));

    if (format === 'card') {
      const mp3Path = path.join(tmpDir, 'card.mp3');
      encodeAudioFile(rawWav, mp3Path, { format: 'mp3', bitrate, normalize });
      const mp3Buffer = fs.readFileSync(mp3Path);
      const kit = loadKit();
      const html = buildAudioCardHtml({
        title: title || script.title || (script.isDialogue ? 'Inkpress Dialogue' : 'Inkpress Audio Summary'),
        mp3Buffer,
        segments: cues,
        look: look || profile.look || 'plate',
        pal: pal || profile.pal || 'rose',
        tokens: kit.Ink.tokens,
        meta: {
          engine: batch.engine,
          voice: script.isDialogue ? [...new Set(cues.map((c) => c.voice))].join(' + ') : batch.items[0]?.voice,
          durationSec: timeline.length / AUDIO_SAMPLE_RATE,
        },
      });
      fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
      fs.writeFileSync(resolvedOut, html, 'utf8');
    } else {
      encodeAudioFile(rawWav, resolvedOut, { format, bitrate, normalize });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (captions) {
    fs.writeFileSync(path.resolve(captionOutPath || sidecarPath(resolvedOut, '.vtt')), formatVtt(cues), 'utf8');
  }
  const durationSec = timeline.length / AUDIO_SAMPLE_RATE;
  if (manifest) {
    fs.writeFileSync(path.resolve(manifestOutPath || sidecarPath(resolvedOut, '.audio.json')), JSON.stringify({
      engine: batch.engine,
      durationSec: Number(durationSec.toFixed(3)),
      segments: cues,
    }, null, 2) + '\n', 'utf8');
  }

  const cachedCount = batch.items.filter((x) => x.cached).length;
  const voiceSummary = script.isDialogue ? [...new Set(cues.map((c) => c.voice))].join('+') : (batch.items[0]?.voice || reqVoice);
  return {
    outPath: resolvedOut,
    engine: batch.engine,
    voiceSummary,
    cachedCount,
    totalCount: batch.items.length,
    durationSec,
    cues,
    fallbackWarn: batch.fallbackWarn,
  };
}

async function runSpeak(pos, flags) {
  const profile = loadProfile();
  const format = inferSpeakFormat(flags);
  if (!['mp3', 'wav', 'm4a', 'card'].includes(format)) {
    console.log(`FAIL --format | expected mp3, wav, m4a, or card, got ${JSON.stringify(format)} | fix: pass --format mp3|wav|m4a|card`);
    return 1;
  }

  const fileArg = flags.in || (Array.isArray(pos) && pos[0]) || '';
  const stdinText = (!flags.text && !fileArg) ? readStdinIfPiped() : '';
  const isDlgHint = Boolean(flags.dialogue);
  const outPath = resolveSpeakOut(flags.out, format, isDlgHint ? 'dialogue' : 'summary');

  const res = await synthesizeSpeechToFile({
    text: flags.text || stdinText,
    file: fileArg,
    dialogue: isDlgHint,
    preset: flags.preset,
    engine: flags.engine,
    voice: flags.voice,
    rate: flags.rate,
    sfx: flags.sfx,
    offline: Boolean(flags.offline),
    format,
    normalize: true,
    outPath,
    look: flags.look,
    pal: flags.pal,
    title: flags.title,
    captions: Boolean(flags.captions),
    manifest: Boolean(flags.manifest),
    profile,
  });
  if (res.fallbackWarn) console.log(`WARN audio | ${res.fallbackWarn}`);

  console.log(`OK   audio ${relDisplay(res.outPath)} (${res.durationSec.toFixed(1)}s, ${res.engine}:${res.voiceSummary}, ${res.cachedCount}/${res.totalCount} cached)`);
  return 0;
}

async function runAudioLesson(pos, flags) {
  const fileArg = pos[0];
  if (!fileArg) {
    console.log('usage: ink audio lesson <lesson.js|lesson.json> [--format mp3|wav|m4a|card|video|play|page|class] [--engine auto|...] [--voice tutor|...] [--sfx off|subtle] [--out FILE]');
    return 1;
  }
  const format = String(flags.format || 'mp3').toLowerCase();
  if (['video', 'play', 'page', 'class'].includes(format)) {
    return await runLesson(['build', fileArg], { ...flags, format, audio: true });
  }
  if (!['mp3', 'wav', 'm4a', 'card'].includes(format)) {
    console.log(`FAIL --format | expected mp3, wav, m4a, card, video, play, page, or class, got ${JSON.stringify(format)} | fix: pass a valid --format`);
    return 1;
  }

  const loaded = loadLessonInput(fileArg);
  if (!loaded.ok) {
    console.log(`FAIL ${loaded.field} | ${loaded.msg} | fix: ${loaded.fix}`);
    return 1;
  }
  const lintRes = lintLesson(loaded.spec);
  if (!lintRes.ok) {
    for (const line of formatLintLines(lintRes)) console.log(line);
    return 1;
  }

  const lessonAudio = await synthesizeLessonAudio(loaded.spec, flags);
  if (lessonAudio.fallbackWarn) console.log(`WARN audio | ${lessonAudio.fallbackWarn}`);

  const clips = [];
  const sfx = [];
  const cues = [];
  let cursor = 0;
  for (let k = 0; k < lessonAudio.beatClips.length; k++) {
    const bc = lessonAudio.beatClips[k];
    if (lessonAudio.sfxMode === 'subtle' && k > 0) {
      sfx.push({ kind: 'tick', startSample: Math.round(cursor * AUDIO_SAMPLE_RATE), gain: 0.7 });
    }
    if (bc.samples) {
      const startSec = cursor + (bc.lead ?? 0.35);
      clips.push({ samples: bc.samples, startSample: Math.round(startSec * AUDIO_SAMPLE_RATE), gain: 1.0 });
      cues.push({
        id: loaded.spec.beats[k]?.name || `beat-${k + 1}`,
        startSec: Number(startSec.toFixed(3)),
        endSec: Number((startSec + bc.dur).toFixed(3)),
        text: bc.text,
      });
      cursor = startSec + bc.dur + (bc.hold ?? 0.65);
    } else {
      const timingMinDur = Number(lessonAudio.timings[k]?.minDur) || 0;
      cursor += timingMinDur > 0 ? timingMinDur : 1.5;
    }
  }
  if (lessonAudio.sfxMode === 'subtle') {
    sfx.push({ kind: 'chime', startSample: Math.round(Math.max(0, cursor - 0.35) * AUDIO_SAMPLE_RATE), gain: 0.8 });
  }

  const timeline = assembleTimeline({
    sampleRate: AUDIO_SAMPLE_RATE,
    totalSamples: Math.round(cursor * AUDIO_SAMPLE_RATE),
    clips,
    sfx,
  });

  const outPath = resolveSpeakOut(flags.out, format, `${loaded.spec.id}-audio`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-lesson-'));
  try {
    const rawWav = path.join(tmpDir, 'lesson.wav');
    fs.writeFileSync(rawWav, encodeWav(timeline, AUDIO_SAMPLE_RATE));
    if (format === 'card') {
      const mp3Path = path.join(tmpDir, 'lesson.mp3');
      encodeAudioFile(rawWav, mp3Path, { format: 'mp3', bitrate: '96k', normalize: true });
      const kit = loadKit();
      const profile = loadProfile();
      const html = buildAudioCardHtml({
        title: flags.title || loaded.spec.title || loaded.spec.id,
        mp3Buffer: fs.readFileSync(mp3Path),
        segments: cues,
        look: flags.look || profile.look || 'plate',
        pal: flags.pal || profile.pal || 'rose',
        tokens: kit.Ink.tokens,
        meta: {
          engine: lessonAudio.engine,
          voice: lessonAudio.voice,
          durationSec: timeline.length / AUDIO_SAMPLE_RATE,
        },
      });
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, html, 'utf8');
    } else {
      encodeAudioFile(rawWav, outPath, { format, bitrate: '96k', normalize: true });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (flags.captions) {
    fs.writeFileSync(sidecarPath(outPath, '.vtt'), formatVtt(cues), 'utf8');
  }
  console.log(`OK   audio-lesson ${loaded.spec.id} ${relDisplay(outPath)} (${(timeline.length / AUDIO_SAMPLE_RATE).toFixed(1)}s, ${lessonAudio.engine}:${lessonAudio.voice}, ${lessonAudio.cachedCount}/${lessonAudio.totalClips} cached)`);
  return 0;
}

async function runMux(pos, flags) {
  const videoArg = pos[0];
  if (!videoArg || !fs.existsSync(path.resolve(videoArg))) {
    console.log('usage: ink audio mux <video.mp4> (--text "..." | --in script | --audio-file audio.wav) [--fit pad|trim] [--out voiced.mp4]');
    return 1;
  }
  const videoPath = path.resolve(videoArg);
  const outPath = path.resolve(flags.out || sidecarPath(videoPath, '-voiced.mp4'));
  const fit = flags.fit || 'pad';

  if (flags['audio-file']) {
    const audioPath = path.resolve(flags['audio-file']);
    if (!fs.existsSync(audioPath)) {
      console.log(`FAIL --audio-file | file not found: ${audioPath} | fix: pass an existing audio file`);
      return 1;
    }
    const res = muxVideoWithAudio({ videoPath, audioPath, outPath, fit });
    console.log(`OK   mux ${relDisplay(outPath)} (${res.finalDur.toFixed(1)}s, padded ${res.paddedSec.toFixed(1)}s)`);
    return 0;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-mux-'));
  try {
    const wavPath = path.join(tmpDir, 'narration.wav');
    const fileArg = flags.in || (Array.isArray(pos) && pos[1]) || '';
    const stdinText = (!flags.text && !fileArg) ? readStdinIfPiped() : '';
    const synth = await synthesizeSpeechToFile({
      text: flags.text || stdinText,
      file: fileArg,
      dialogue: Boolean(flags.dialogue),
      engine: flags.engine,
      voice: flags.voice,
      rate: flags.rate,
      sfx: flags.sfx,
      offline: Boolean(flags.offline),
      format: 'wav',
      normalize: true,
      outPath: wavPath,
      captions: Boolean(flags.captions),
      captionOutPath: sidecarPath(outPath, '.vtt'),
    });
    if (synth.fallbackWarn) console.log(`WARN audio | ${synth.fallbackWarn}`);
    const res = muxVideoWithAudio({ videoPath, audioPath: wavPath, outPath, fit });
    console.log(`OK   mux ${relDisplay(outPath)} (${res.finalDur.toFixed(1)}s, padded ${res.paddedSec.toFixed(1)}s)`);
    return 0;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function runVoices(flags) {
  let targetEngine = flags.engine;
  if (!targetEngine || targetEngine === 'auto') {
    try {
      targetEngine = resolveEngine({ engine: 'auto', offline: Boolean(flags.offline) }).engine;
    } catch {
      targetEngine = 'kokoro';
    }
  }
  const table = VOICE_PRESETS[targetEngine];
  if (!table) {
    console.log(`FAIL --engine | unknown engine ${JSON.stringify(targetEngine)} | fix: use ${Object.keys(VOICE_PRESETS).join(', ')}`);
    return 1;
  }
  if (flags.json) {
    console.log(JSON.stringify({ engine: targetEngine, presets: table }, null, 2));
    return 0;
  }
  console.log(`VOICES (${targetEngine}):`);
  for (const preset of PRESET_NAMES) {
    console.log(`  ${preset.padEnd(8)} -> ${table[preset]}`);
  }
  return 0;
}

function runDoctor(flags) {
  const det = detectEngines();
  let autoChoice = null;
  let offlineChoice = null;
  try { autoChoice = resolveEngine({ engine: 'auto', offline: false }).engine; } catch {}
  try { offlineChoice = resolveEngine({ engine: 'auto', offline: true }).engine; } catch {}

  const report = {
    autoEngine: autoChoice,
    offlineEngine: offlineChoice,
    ffmpeg: det.ffmpeg,
    ffprobe: det.ffprobe,
    engines: det,
  };
  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
    return 0;
  }
  console.log(`AUDIO DOCTOR: auto=${autoChoice || 'none'} (local-only) | ffmpeg=${det.ffmpeg ? 'ok' : 'MISSING'}`);
  console.log(`  kokoro     : ${det.kokoro.available ? 'ready (offline ONNX)' : 'not installed -> run: ink audio setup kokoro'}`);
  console.log(`  edge       : ${det.edge.available ? 'ready (opt-in: --engine edge)' : 'missing -> pip/uv tool install edge-tts'}`);
  console.log(`  piper      : ${det.piper.available ? `ready (${det.piper.models.join(', ')})` : 'not installed -> run: ink audio setup piper'}`);
  if (process.platform === 'darwin') {
    console.log(`  macos      : say=${det.say.available ? 'ready' : 'no'}`);
  }
  console.log(`  byok opt-in: GEMINI_API_KEY=${det.gemini.keySet ? 'set' : 'unset'} | OPENAI_API_KEY=${det.openai.keySet ? 'set' : 'unset'} | ELEVENLABS_API_KEY=${det.elevenlabs.keySet ? 'set' : 'unset'}`);
  console.log(`  espeak     : ${det.espeak.available ? `ready (${det.espeak.bin})` : 'missing'}`);
  return 0;
}

export async function runAudio(pos, flags) {
  const [sub, ...rest] = pos;
  if (!sub || flags.help) {
    console.log('usage: ink audio <speak|lesson|mux|voices|doctor|setup> [args]');
    console.log('  ink audio speak [script] (--text "..." | --in script) [--format mp3|wav|m4a|card] [--engine auto|...] [--voice tutor|warm|crisp|british|host|guest] [--dialogue] [--sfx subtle|off] [--captions] [--out FILE]');
    console.log('  ink audio lesson <lesson.js> [--format mp3|card|video|play|page|class] [--engine auto|...] [--voice tutor|...] [--sfx subtle|off] [--captions] [--out FILE]');
    console.log('  ink audio mux <video.mp4> (--text "..." | --in script | --audio-file audio.wav) [--fit pad|trim] [--out voiced.mp4]');
    console.log('  ink audio voices [--engine ...] [--compact]');
    console.log('  ink audio doctor [--json]');
    console.log('  ink audio setup <kokoro|piper>');
    return flags.help ? 0 : 1;
  }

  switch (sub) {
    case 'speak':
      return await runSpeak(rest, flags);
    case 'lesson':
      return await runAudioLesson(rest, flags);
    case 'mux':
      return await runMux(rest, flags);
    case 'voices':
      return runVoices(flags);
    case 'doctor':
      return runDoctor(flags);
    case 'setup': {
      const target = rest[0] || 'kokoro';
      const res = setupEngine(target);
      console.log(`OK   setup ${res.engine} (${res.modelDir})`);
      return 0;
    }
    default:
      console.log(`unknown audio subcommand ${JSON.stringify(sub)} | fix: use speak, lesson, mux, voices, doctor, or setup`);
      return 1;
  }
}
