#!/usr/bin/env node
// Pure offline Node unit tests for Wave 1-B audio pacing, inline pauses, phonetic isolation,
// adaptive WPM quantization, cues.json timestamps, and subtle earcon peak capping.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_RANGE_SEC,
  PAUSE_DEFAULT_SEC,
  PAUSE_MAX_SEC,
  PAUSE_MIN_SEC,
  countSpokenWords,
  formatPauseTag,
  formatVtt,
  normalizeForSpeech,
  parsePauseSegments,
  resolveEnginePointPauseSec,
  resolvePointPauseSec,
  stripPauseTags,
} from '../cli/audio-text.mjs';
import {
  SUBTLE_EARCON_MAX_PEAK,
  assembleTimeline,
  measurePeak,
  readWav,
  synthEarcon,
} from '../cli/audio-sfx.mjs';
import {
  AUDIO_SAMPLE_RATE,
  VOICE_PRESETS,
  getAudioCacheDir,
  resolveVoice,
  synthesizeBatch,
} from '../cli/audio-engines.mjs';
import {
  ADAPTIVE_WPM_RATE_CONFIG,
  AUDIO_PRESETS,
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  buildEpisodeNarration,
  quantizeAdaptiveRate,
  resolveAudioPreset,
  splicePauseSegments,
  synthesizeNarrationWithPauses,
} from '../cli/audio.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-pacing-test-'));
after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

/**
 * Deterministic offline PCM synth factory.
 * Duration of each clause depends linearly on word count and inversely on `rate`:
 *   spokenSec = (words * 60 / baseWpmAtRate1) / rate
 * Every generated sample has non-zero amplitude (1200..4200) so zero-sample silence splices
 * can be verified sample-by-sample.
 */
function createMockSynth({ baseWpmAtRate1 = 140, sampleRate = AUDIO_SAMPLE_RATE } = {}) {
  const calls = [];
  const synth = ({ text, voice, rate, engine, sampleRate: reqSr }) => {
    const sr = reqSr || sampleRate;
    calls.push({ text, voice, rate, engine, sampleRate: sr });
    const words = Math.max(1, String(text || '').trim().split(/\s+/).filter(Boolean).length);
    const durSec = (words * 60) / (baseWpmAtRate1 * rate);
    const nSamples = Math.max(120, Math.round(durSec * sr));
    const samples = new Int16Array(nSamples);
    for (let i = 0; i < nSamples; i++) {
      // Strictly non-zero deterministic waveform so silence detection is unambiguous.
      samples[i] = i % 2 === 0 ? 1800 : -1800;
    }
    return { samples, sampleRate: sr, voice };
  };
  return { synth, calls };
}

describe('AUDIO_PRESETS and voice alias resolution', () => {
  test('calm-tutor and standard-clip presets match locked spec defaults', () => {
    assert.deepEqual(CALM_TUTOR_WPM_BOUNDS, {
      min: 112,
      max: 155,
      target: 135,
      warnAbove: 158,
      failAbove: 168,
    });
    assert.deepEqual(CALM_TUTOR_HOLDS, {
      leadSec: 0.3,
      holdSec: 1.5,
      resultHoldSec: 1.7,
      predictHoldSec: 5.5,
      computeHoldSec: 6.5,
    });

    const calm = AUDIO_PRESETS['calm-tutor'];
    assert.deepEqual(calm, {
      engine: 'kokoro',
      voice: 'tutor',
      rate: 0.87,
      adaptiveWpm: {
        min: 112,
        max: 155,
        target: 135,
        warnAbove: 158,
        failAbove: 168,
      },
      leadSec: 0.3,
      holdSec: 1.5,
      resultHoldSec: 1.7,
      predictHoldSec: 5.5,
      computeHoldSec: 6.5,
      sfx: 'subtle',
    });
    assert.equal(calm.adaptiveWpm, CALM_TUTOR_WPM_BOUNDS);
    assert.equal(Number((calm.leadSec + calm.holdSec).toFixed(2)), 1.8);
    assert.equal(Number((calm.leadSec + calm.resultHoldSec).toFixed(2)), 2.0);

    const std = AUDIO_PRESETS['standard-clip'];
    assert.equal(std.rate, 1.0);
    assert.equal(std.leadSec, 0.35);
    assert.equal(std.holdSec, 0.65);
    assert.equal(std.sfx, 'subtle');
    assert.equal(std.adaptiveWpm, null);

    assert.equal(resolveAudioPreset('calm-tutor'), calm);
    assert.equal(resolveAudioPreset('standard-clip'), std);
    assert.throws(() => resolveAudioPreset('unknown-preset'), /Unknown audio preset/);
  });

  test('tutor voice alias resolves cleanly to Kokoro af_heart', () => {
    assert.equal(VOICE_PRESETS.kokoro.tutor, 'af_heart');
    assert.equal(resolveVoice('tutor', 'kokoro'), 'af_heart');
    assert.equal(resolveVoice('Tutor', 'kokoro'), 'af_heart');
    assert.equal(resolveVoice('af_heart', 'kokoro'), 'af_heart');
  });
});

describe('Inline [pause Xs] parser, word counter, and phonetic isolation', () => {
  test('parsePauseSegments parses [pause Xs], [pause short], [pause breath], defaults bare [pause] to 0.70s, clamps [0.1, 8.0], and handles edge cases', () => {
    assert.equal(PAUSE_MIN_SEC, 0.1);
    assert.equal(PAUSE_MAX_SEC, 8.0);
    assert.equal(PAUSE_DEFAULT_SEC, 0.7);
    assert.deepEqual(PAUSE_DEFAULT_RANGE_SEC, { min: 0.6, max: 0.8 });
    assert.equal(PAUSE_BREATH_SEC, 1.7);
    assert.deepEqual(PAUSE_BREATH_RANGE_SEC, { min: 1.5, max: 2.0 });
    assert.equal(formatPauseTag(), '[pause 0.7]');
    assert.equal(formatPauseTag('short'), '[pause 0.7]');
    assert.equal(formatPauseTag('breath'), '[pause 1.7]');
    assert.equal(formatPauseTag(0.65), '[pause 0.65]');
    assert.equal(formatPauseTag(0.01), '[pause 0.1]');
    assert.equal(formatPauseTag(12), '[pause 8]');

    const named = parsePauseSegments('First [pause short] reveal [pause breath] done [pause 1.6] tail.');
    assert.deepEqual(named, [
      { kind: 'speech', text: 'First' },
      { kind: 'pause', sec: 0.7 },
      { kind: 'speech', text: 'reveal' },
      { kind: 'pause', sec: 1.7 },
      { kind: 'speech', text: 'done' },
      { kind: 'pause', sec: 1.6 },
      { kind: 'speech', text: 'tail.' },
    ]);
    assert.equal(stripPauseTags('Reveal [pause breath], check [pause short]!'), 'Reveal, check!');
    assert.equal(countSpokenWords('Reveal [pause breath] check [pause 1.8]!'), 2);
    assert.equal(normalizeForSpeech('Step [pause breath] next [pause short].'), 'Step next.');

    const bare = parsePauseSegments('First clause [pause] second clause.');
    assert.deepEqual(bare, [
      { kind: 'speech', text: 'First clause' },
      { kind: 'pause', sec: 0.7 },
      { kind: 'speech', text: 'second clause.' },
    ]);
    assert.equal(stripPauseTags('Wait [pause], look!'), 'Wait, look!');

    const basic = parsePauseSegments('First clause [pause 0.7] second clause [pause 1.2s] third.');
    assert.deepEqual(basic, [
      { kind: 'speech', text: 'First clause' },
      { kind: 'pause', sec: 0.7 },
      { kind: 'speech', text: 'second clause' },
      { kind: 'pause', sec: 1.2 },
      { kind: 'speech', text: 'third.' },
    ]);

    const clamped = parsePauseSegments('[pause 0.01] tiny [pause 0] [pause 12s] huge [PAUSE .5S]');
    assert.deepEqual(clamped, [
      { kind: 'pause', sec: 0.1 },
      { kind: 'speech', text: 'tiny' },
      { kind: 'pause', sec: 0.1 },
      { kind: 'pause', sec: 8.0 },
      { kind: 'speech', text: 'huge' },
      { kind: 'pause', sec: 0.5 },
    ]);

    const edges = parsePauseSegments('  [pause 0.6]  Middle  [pause 0.4s] [pause 0.8]  ');
    assert.deepEqual(edges, [
      { kind: 'pause', sec: 0.6 },
      { kind: 'speech', text: 'Middle' },
      { kind: 'pause', sec: 0.4 },
      { kind: 'pause', sec: 0.8 },
    ]);

    assert.deepEqual(parsePauseSegments('[pause 1.5]'), [{ kind: 'pause', sec: 1.5 }]);
    assert.deepEqual(parsePauseSegments('Plain text only.'), [{ kind: 'speech', text: 'Plain text only.' }]);
    assert.deepEqual(parsePauseSegments('   '), []);
    assert.deepEqual(parsePauseSegments(null), []);
  });

  test('stripPauseTags and countSpokenWords produce clean display text and accurate counts', () => {
    const raw = 'Suppose [pause 0.7] we check x-bar = 63.3 [pause 1.2s], then compare μ and σ — carefully.';
    const plain = stripPauseTags(raw);
    assert.equal(plain, 'Suppose we check x-bar = 63.3, then compare μ and σ — carefully.');
    assert(!plain.includes('[pause'));

    const punctuationTight = stripPauseTags('Wait [pause 0.6], look [pause 0.5]!');
    assert.equal(punctuationTight, 'Wait, look!');

    // Words: Suppose, we, check, x-bar, 63.3, then, compare, μ, and, σ, carefully => 11 (= and — excluded)
    assert.equal(countSpokenWords(raw), 11);
    assert.equal(countSpokenWords('[pause 2.0]'), 0);
  });

  test('normalizeForSpeech isolates phonetic respellings strictly from sayPlain and WebVTT', async () => {
    const raw = 'Semaglutide [pause 0.7] lowers HbA1c via ReLU, with x̄ ± s and μ [pause 0.6] checked.';
    const pronounce = {
      Semaglutide: 'sema-GLOO-tide',
      HbA1c: 'H B A one C',
    };

    const spoken = normalizeForSpeech(raw, pronounce);
    assert(!spoken.includes('[pause'), `pause syntax leaked into spoken: ${spoken}`);
    assert(spoken.includes('sema-GLOO-tide'));
    assert(spoken.includes('H B A one C'));
    assert(spoken.includes('rel-loo'));
    assert(spoken.includes('x bar'));
    assert(spoken.includes('plus or minus'));
    assert(spoken.includes('mu'));

    const plain = stripPauseTags(raw);
    assert(!plain.includes('sema-GLOO-tide'));
    assert(!plain.includes('H B A one C'));
    assert(!plain.includes('rel-loo'));
    assert(!plain.includes('x bar'));
    assert(plain.includes('Semaglutide') && plain.includes('HbA1c') && plain.includes('ReLU') && plain.includes('x̄'));

    const { synth } = createMockSynth({ baseWpmAtRate1: 140 });
    const epRes = await buildEpisodeNarration({
      id: 'phonetic-isolation-test',
      pronounce,
      scenes: [{
        id: 's01',
        beats: [{ id: 's01.a', narration: raw }],
      }],
    }, {
      cacheDir: path.join(TMP, 'cache-phonetic'),
      synth,
    });

    assert.equal(epRes.cues.beats['s01.a'].sayPlain, plain);
    assert(!epRes.vtt.includes('[pause'));
    assert(!epRes.vtt.includes('sema-GLOO-tide'));
    assert(!epRes.vtt.includes('H B A one C'));
    assert(!epRes.vtt.includes('rel-loo'));
    assert(!epRes.vtt.includes('x bar'));
    assert(epRes.vtt.includes('Semaglutide') && epRes.vtt.includes('HbA1c') && epRes.vtt.includes('ReLU'));
    assert.equal(epRes.cues.beats['s01.a'].clauses[0].text, 'Semaglutide');
    assert.equal(epRes.cues.beats['s01.a'].clauses[1].text, 'lowers HbA1c via ReLU, with x̄ ± s and μ');
    assert.equal(epRes.cues.beats['s01.a'].clauses[2].text, 'checked.');

    const vttFromMixed = formatVtt([
      { startSec: 0, endSec: 2, text: 'Alpha [pause 0.7] beta.' },
      { startSec: 2, endSec: 3, text: '   ' },
      { startSec: 3, endSec: 5, sayPlain: 'Gamma delta.', text: 'gamma-phonetic' },
    ]);
    assert(!vttFromMixed.includes('[pause'));
    assert(!vttFromMixed.includes('gamma-phonetic'));
    assert(vttFromMixed.includes('1\n00:00:00.000 --> 00:00:02.000\nAlpha beta.'));
    assert(vttFromMixed.includes('2\n00:00:03.000 --> 00:00:05.000\nGamma delta.'));
  });
});

describe('PCM silence splicing, WAV integrity, and SHA-256 caching', () => {
  test('splicePauseSegments injects exact zero-sample PCM counts at 48kHz and 24kHz and WAV roundtrips identically', async () => {
    for (const sr of [48000, 24000]) {
      const { synth } = createMockSynth({ baseWpmAtRate1: 140, sampleRate: sr });
      const res = await synthesizeNarrationWithPauses(
        'One two three four [pause 0.5] five six seven eight [pause 0.25s] nine ten.',
        {
          preset: 'calm-tutor',
          adaptiveWpm: false,
          sampleRate: sr,
          cacheDir: path.join(TMP, `cache-pcm-${sr}`),
          synth,
        },
      );

      assert.equal(res.sampleRate, sr);
      const decoded = readWav(res.wavBuffer);
      assert.equal(decoded.sampleRate, sr);
      assert.equal(decoded.samples.length, res.samples.length);
      assert.deepEqual(decoded.samples, res.samples);

      const expectedPause0 = Math.round(0.5 * sr);
      const expectedPause1 = Math.round(0.25 * sr);
      const p0Start = Math.round(res.pauses[0].beatStartSec * sr);
      const p0End = Math.round(res.pauses[0].beatEndSec * sr);
      const p1Start = Math.round(res.pauses[1].beatStartSec * sr);
      const p1End = Math.round(res.pauses[1].beatEndSec * sr);

      assert.equal(p0End - p0Start, expectedPause0);
      assert.equal(p1End - p1Start, expectedPause1);
      assert.equal(
        res.samples.length,
        Math.round(res.spokenSec * sr) + expectedPause0 + expectedPause1,
      );

      // Every sample in pause intervals must be strictly 0; bordering speech samples must be non-zero.
      for (let i = p0Start; i < p0End; i++) assert.equal(res.samples[i], 0, `non-zero pause0 sample at ${i}`);
      for (let i = p1Start; i < p1End; i++) assert.equal(res.samples[i], 0, `non-zero pause1 sample at ${i}`);
      assert.notEqual(res.samples[p0Start - 1], 0);
      assert.notEqual(res.samples[p0End], 0);
      assert.notEqual(res.samples[p1Start - 1], 0);
      assert.notEqual(res.samples[p1End], 0);
    }

    // Also validate splicePauseSegments direct sample math with uneven segment sequence
    const segs = parsePauseSegments('[pause 0.1] hello [pause 0.2]');
    const sp = splicePauseSegments(segs, [{ samples: new Int16Array([100, -100, 200]), sampleRate: 1000, voice: 'af_heart' }], 1000);
    assert.deepEqual(Array.from(sp.samples), [
      ...new Array(100).fill(0),
      100, -100, 200,
      ...new Array(200).fill(0),
    ]);
    assert.equal(sp.voice, 'af_heart');
    assert.equal(sp.clauses[0].beatStartSec, 0.1);
    assert.equal(sp.clauses[0].beatEndSec, 0.103);
    assert.equal(sp.pauses[0].beatStartSec, 0);
    assert.equal(sp.pauses[0].beatEndSec, 0.1);
    assert.equal(sp.pauses[1].beatStartSec, 0.103);
    assert.equal(sp.pauses[1].beatEndSec, 0.303);
  });

  test('SHA-256 clause cache respects INKPRESS_HOME and explicit cacheDir override', async () => {
    const customHome = path.join(TMP, 'custom-inkpress-home');
    const prevHome = process.env.INKPRESS_HOME;
    const prevState = process.env.INKPRESS_STATE_DIR;
    process.env.INKPRESS_HOME = customHome;
    delete process.env.INKPRESS_STATE_DIR;

    try {
      const expectedDir = path.join(customHome, 'state', 'audio-cache');
      assert.equal(getAudioCacheDir(), expectedDir);
      assert.equal(getAudioCacheDir(path.join(TMP, 'explicit-cache')), path.resolve(TMP, 'explicit-cache'));

      const { synth, calls } = createMockSynth({ baseWpmAtRate1: 140 });
      const items = [
        { spoken: 'Clause one.' },
        { spoken: 'Clause two.' },
        { spoken: 'Clause one.' }, // duplicate inside same batch
      ];

      const b1 = await synthesizeBatch(items, { engine: 'kokoro', voice: 'tutor', rate: 0.87, synth });
      assert.equal(calls.length, 2, 'identical uncached clauses in same batch should synthesize once');
      assert.equal(b1.items[0].cached, false);
      assert.equal(b1.items[1].cached, false);
      assert.equal(b1.items[2].cached, true);
      assert.equal(fs.readdirSync(expectedDir).filter((f) => f.endsWith('.wav')).length, 2);

      const b2 = await synthesizeBatch(items, { engine: 'kokoro', voice: 'tutor', rate: 0.87, synth });
      assert.equal(calls.length, 2, 'second run must hit SHA-256 cache with zero new synth calls');
      assert(b2.items.every((it) => it.cached === true));
    } finally {
      if (prevHome === undefined) delete process.env.INKPRESS_HOME;
      else process.env.INKPRESS_HOME = prevHome;
      if (prevState !== undefined) process.env.INKPRESS_STATE_DIR = prevState;
    }
  });
});

describe('2-pass quantized adaptive WPM clamping', () => {
  test('quantizeAdaptiveRate quantizes in 0.04 steps and clamps inside [0.72, 1.04]', () => {
    assert.equal(ADAPTIVE_WPM_RATE_CONFIG.step, 0.04);
    assert.equal(ADAPTIVE_WPM_RATE_CONFIG.minRate, 0.72);
    assert.equal(ADAPTIVE_WPM_RATE_CONFIG.maxRate, 1.04);

    // Already inside [112, 155] -> unchanged
    assert.equal(quantizeAdaptiveRate(0.87, 135), 0.87);
    assert.equal(quantizeAdaptiveRate(0.87, 112), 0.87);
    assert.equal(quantizeAdaptiveRate(0.87, 155), 0.87);
    assert.equal(quantizeAdaptiveRate(0.87, 126.4), 0.87);
    assert.equal(quantizeAdaptiveRate(0.87, 146.0), 0.87);

    // Too fast (175 WPM at 0.87 => raw = 0.87 * 135 / 175 = 0.6711 -> clamped 0.72)
    assert.equal(quantizeAdaptiveRate(0.87, 175), 0.72);
    // Moderately fast (162 WPM at 0.92 => raw = 0.92 * 135 / 162 = 0.7667 -> 0.76)
    assert.equal(quantizeAdaptiveRate(0.92, 162), 0.76);
    // Very fast -> floor clamp 0.72
    assert.equal(quantizeAdaptiveRate(0.87, 240), 0.72);

    // Too slow (100 WPM at 0.87 => raw = 0.87 * 135 / 100 = 1.1745 -> clamped 1.04)
    assert.equal(quantizeAdaptiveRate(0.87, 100), 1.04);
    // Moderately slow (108 WPM at 0.80 => raw = 0.80 * 135 / 108 = 1.00)
    assert.equal(quantizeAdaptiveRate(0.80, 108), 1.00);
  });

  test('2-pass adaptive synthesis brings fast and slow beats into [112, 155] WPM with 0.04 quantized rates', async () => {
    // Fast narrator: base 195 WPM at rate 1.0 -> Pass 1 @ 0.87 is 169.65 WPM (> 155)
    // Pass 2 quantizes: 0.87 * 135 / 169.65 = 0.6923 -> clamped 0.72 -> 195 * 0.72 = 140.4 WPM in [112, 155]!
    const fastMock = createMockSynth({ baseWpmAtRate1: 195 });
    const fastRes = await synthesizeNarrationWithPauses(
      'One two three four five [pause 0.7] six seven eight nine ten.',
      {
        preset: 'calm-tutor',
        cacheDir: path.join(TMP, 'cache-adapt-fast'),
        synth: fastMock.synth,
      },
    );
    assert.equal(fastRes.passes, 2);
    assert.equal(fastRes.rateUsed, 0.72);
    assert(fastRes.spokenWpm >= 112 && fastRes.spokenWpm <= 155, `expected fast spokenWpm in [112, 155], got ${fastRes.spokenWpm}`);
    assert(fastRes.effectiveWpm < fastRes.spokenWpm, 'effectiveWpm should be lower than spokenWpm when pauses exist');

    // Slow narrator: base 118 WPM at rate 1.0 -> Pass 1 @ 0.87 is 102.66 WPM (< 112)
    // Pass 2 quantizes: 0.87 * 135 / 102.66 = 1.144 -> clamped to 1.04 -> 118 * 1.04 = 122.72 WPM in [112, 155]!
    const slowMock = createMockSynth({ baseWpmAtRate1: 118 });
    const slowRes = await synthesizeNarrationWithPauses(
      'One two three four five six seven eight nine ten.',
      {
        preset: 'calm-tutor',
        cacheDir: path.join(TMP, 'cache-adapt-slow'),
        synth: slowMock.synth,
      },
    );
    assert.equal(slowRes.passes, 2);
    assert.equal(slowRes.rateUsed, 1.04);
    assert(slowRes.spokenWpm >= 112 && slowRes.spokenWpm <= 155, `expected slow spokenWpm in [112, 155], got ${slowRes.spokenWpm}`);
    assert.equal(slowRes.effectiveWpm, slowRes.spokenWpm, 'with no inline pauses, effectiveWpm equals spokenWpm');

    // Already in range: base 155 WPM at rate 1.0 -> Pass 1 @ 0.87 is 134.85 WPM -> stays at 1 pass
    const okMock = createMockSynth({ baseWpmAtRate1: 155 });
    const okRes = await synthesizeNarrationWithPauses(
      'One two three four five six seven eight nine ten.',
      {
        preset: 'calm-tutor',
        cacheDir: path.join(TMP, 'cache-adapt-ok'),
        synth: okMock.synth,
      },
    );
    assert.equal(okRes.passes, 1);
    assert.equal(okRes.rateUsed, 0.87);
    assert(okRes.spokenWpm >= 112 && okRes.spokenWpm <= 155);
  });

  test('synthesizeBatch honors per-item item.rate overrides for cache keys and synth({ rate })', async () => {
    const { synth, calls } = createMockSynth({ baseWpmAtRate1: 150 });
    const cacheDir = path.join(TMP, 'cache-per-item-rate');
    const items = [
      { spoken: 'Shared clause text.', rate: 0.72 },
      { spoken: 'Shared clause text.', rate: 1.04 },
      { spoken: 'Default rate clause.' },
    ];
    const b1 = await synthesizeBatch(items, {
      engine: 'kokoro',
      voice: 'tutor',
      rate: 0.87,
      cacheDir,
      synth,
    });
    assert.equal(calls.length, 3);
    assert.equal(calls[0].rate, 0.72);
    assert.equal(calls[1].rate, 1.04);
    assert.equal(calls[2].rate, 0.87);
    assert.notEqual(b1.items[0].wavPath, b1.items[1].wavPath, 'different item rates must produce distinct SHA-256 cache entries');
    assert.ok(b1.items[0].durationSec > b1.items[1].durationSec, 'slower rate 0.72 must synthesize longer audio than 1.04');

    const b2 = await synthesizeBatch(items, {
      engine: 'kokoro',
      voice: 'tutor',
      rate: 0.87,
      cacheDir,
      synth,
    });
    assert.equal(calls.length, 3, 'repeat batch with per-item rates must hit cache cleanly');
    assert(b2.items.every((it) => it.cached === true));
  });

  test('buildEpisodeNarration flattens multi-rate Pass-2 adaptive beats into ONE synthesizeBatch call', async () => {
    // Beat A speaks fast (200 WPM @ 1.0 -> 174 WPM @ 0.87 -> Pass-2 rate 0.72)
    // Beat B speaks slow (110 WPM @ 1.0 -> 95.7 WPM @ 0.87 -> Pass-2 rate 1.04)
    // Beat C speaks in-bounds (155 WPM @ 1.0 -> 134.85 WPM @ 0.87 -> stays Pass 1)
    const fastTextA = 'Alpha rapid clause one [pause 0.7] alpha rapid clause two.';
    const slowTextB = 'Beta deliberate clause one [pause 0.7] beta deliberate clause two.';
    const okTextC = 'Gamma steady clause stays inside bounds.';

    const batchCalls = [];
    const customBatch = async (items, opts) => {
      batchCalls.push({
        batchRate: opts.rate,
        items: items.map((it) => ({ spoken: it.spoken || it.text, rate: it.rate != null ? it.rate : opts.rate })),
      });
      return synthesizeBatch(items, {
        ...opts,
        synth: ({ text, voice, rate, sampleRate }) => {
          const baseWpm = text.toLowerCase().includes('alpha')
            ? 200
            : (text.toLowerCase().includes('beta') ? 110 : 155);
          const words = Math.max(1, String(text || '').trim().split(/\s+/).filter(Boolean).length);
          const durSec = (words * 60) / (baseWpm * rate);
          const nSamples = Math.max(120, Math.round(durSec * sampleRate));
          const samples = new Int16Array(nSamples);
          for (let i = 0; i < nSamples; i++) samples[i] = i % 2 === 0 ? 1500 : -1500;
          return { samples, sampleRate, voice };
        },
      });
    };

    const episode = {
      id: 'single-batch-pass2-ep',
      scenes: [{
        id: 's01',
        beats: [
          { id: 's01.a', narration: fastTextA },
          { id: 's01.b', narration: slowTextB },
          { id: 's01.c', narration: okTextC },
        ],
      }],
    };

    const res = await buildEpisodeNarration(episode, {
      preset: 'calm-tutor',
      cacheDir: path.join(TMP, 'cache-single-batch-pass2'),
      synthBatch: customBatch,
    });

    assert.equal(res.passes, 2);
    assert.equal(batchCalls.length, 2, `expected exactly 2 synthBatch calls (1 Pass-1 + 1 combined Pass-2), got ${batchCalls.length}`);
    assert.equal(batchCalls[0].items.length, 5, 'Pass 1 should synthesize all 5 speech clauses');
    assert.equal(batchCalls[1].items.length, 4, 'Pass 2 should flatten both out-of-bounds beats (4 clauses) into 1 batch');
    const pass2Rates = batchCalls[1].items.map((it) => it.rate);
    assert.deepEqual(pass2Rates, [0.72, 0.72, 1.04, 1.04]);

    assert.equal(res.cues.beats['s01.a'].rateUsed, 0.72);
    assert.equal(res.cues.beats['s01.b'].rateUsed, 1.04);
    assert.equal(res.cues.beats['s01.c'].rateUsed, 0.87);
    for (const bid of ['s01.a', 's01.b', 's01.c']) {
      const wpm = res.cues.beats[bid].spokenWpm;
      assert(wpm >= 112 && wpm <= 155, `${bid} spokenWpm ${wpm} out of [112, 155]`);
    }
    assert.equal(res.totalClauses, 5);
    assert.equal(res.cachedCount, 0);
  });
});

describe('buildEpisodeNarration cues.json timestamps and disk artifacts', () => {
  test('emits accurate beat-local and scene-local clauses[]/pauses[], locked hold durations, and WAV/VTT outputs', async () => {
    const outDir = path.join(TMP, 'ep-out');
    const cacheDir = path.join(TMP, 'cache-ep');
    const { synth } = createMockSynth({ baseWpmAtRate1: 155 });

    const episode = {
      id: 'mod3-t-basics',
      pronounce: { 'x̄': 'x bar' },
      scenes: [
        {
          id: 's01',
          beats: [
            {
              id: 's01.a',
              narration: 'Suppose we measure 14 adults [pause 0.7] with mean x̄ equal to 63.3 bpm.',
            },
            {
              id: 's01.b',
              result: true,
              narration: 'Therefore [pause breath] the standard error is 2.54 bpm.',
            },
          ],
        },
        {
          id: 's02',
          beats: [
            {
              id: 's02.a',
              stop: 'predict',
              narration: '[pause 0.6] Before checking the table, [pause 0.8] guess whether the critical value grows.',
            },
            {
              id: 's02.b',
              stop: 'compute',
              narration: 'Compute the margin of error [pause] using your table value now.',
            },
          ],
        },
      ],
    };

    const res = await buildEpisodeNarration(episode, {
      preset: 'calm-tutor',
      cacheDir,
      outDir,
      synth,
    });

    const { cues, vtt } = res;
    assert.equal(cues.schemaVersion, 1);
    assert.equal(cues.preset, 'calm-tutor');
    assert.equal(cues.voice, 'af_heart');
    assert.equal(cues.sampleRate, AUDIO_SAMPLE_RATE);

    const b1a = cues.beats['s01.a'];
    const b1b = cues.beats['s01.b'];
    const b2a = cues.beats['s02.a'];
    const b2b = cues.beats['s02.b'];
    assert(b1a && b1b && b2a && b2b);

    // Required cues.json fields
    for (const b of [b1a, b1b, b2a, b2b]) {
      for (const key of [
        'beatId', 'sceneId', 'sceneStartSec', 'beatStartSec', 'beatEndSec',
        'durSec', 'spokenSec', 'pauseSec', 'spokenWpm', 'rateUsed', 'sayPlain',
        'clauses', 'pauses',
      ]) {
        assert.notEqual(b[key], undefined, `missing cues.json field ${key} on ${b.beatId}`);
      }
      assert(b.spokenWpm >= 112 && b.spokenWpm <= 155, `${b.beatId} WPM out of bounds: ${b.spokenWpm}`);
      assert.equal(b.rateUsed, 0.87);
    }

    // Scene 1 starts at 0; Scene 2 starts cleanly at end of Scene 1
    assert.equal(cues.scenes.s01.startSec, 0);
    assert.equal(b1a.sceneId, 's01');
    assert.equal(b1a.beatStartSec, 0);
    assert.equal(b1b.beatStartSec, b1a.beatEndSec);
    assert.equal(cues.scenes.s01.endSec, b1b.beatEndSec);
    assert.equal(cues.scenes.s02.startSec, cues.scenes.s01.endSec);
    assert.equal(b2a.sceneId, 's02');
    assert.equal(b2a.sceneStartSec, cues.scenes.s02.startSec);
    assert.equal(b2a.beatStartSec, cues.scenes.s02.startSec);

    // Locked holds from calm-tutor preset: normal 1.5 (1.8s gap), result 1.7 (2.0s gap), predict 5.5, compute 6.5; lead 0.3
    assert.equal(b1a.leadSec, 0.3);
    assert.equal(b1a.holdSec, 1.5);
    assert.equal(b1b.holdSec, 1.7);
    assert.equal(b2a.holdSec, 5.5);
    assert.equal(b2b.holdSec, 6.5);
    assert.equal(b1b.pauses[0].sec, 1.7);
    assert.equal(b2b.pauses[0].sec, 0.7);
    assert(Math.abs(b1a.durSec - (0.3 + b1a.spokenSec + 0.7 + 1.5)) < 1e-3);
    assert(Math.abs(b1b.durSec - (0.3 + b1b.spokenSec + 1.7 + 1.7)) < 1e-3);
    assert(Math.abs(b2a.durSec - (0.3 + b2a.spokenSec + 1.4 + 5.5)) < 1e-3);
    assert(Math.abs(b2b.durSec - (0.3 + b2b.spokenSec + 0.7 + 6.5)) < 1e-3);

    // Beat-local & scene-local clause/pause offsets
    assert.equal(b1a.clauses[0].beatStartSec, 0);
    assert.equal(b1a.pauses[0].beatStartSec, b1a.clauses[0].beatEndSec);
    assert.equal(b1a.pauses[0].sec, 0.7);
    assert.equal(b1a.clauses[1].beatStartSec, b1a.pauses[0].beatEndSec);
    assert.equal(b1a.clauses[0].sceneStartSec, 0.3);
    assert(Math.abs(b1a.pauses[0].sceneStartSec - (0.3 + b1a.pauses[0].beatStartSec)) < 1e-3);

    // In s01.b, sceneStartSec = 0, so scene-local starts at b1a.durSec + leadSec (0.3)
    const b1bVoiceInScene = b1a.durSec + 0.3;
    assert(Math.abs(b1b.clauses[0].sceneStartSec - b1bVoiceInScene) < 1e-3);
    assert(Math.abs(b1b.pauses[0].sceneStartSec - (b1bVoiceInScene + b1b.pauses[0].beatStartSec)) < 1e-3);

    // In s02.a, scene-local resets to 0 + leadSec (0.3), starting with leading pause [pause 0.6]
    assert.equal(b2a.pauses[0].beatStartSec, 0);
    assert.equal(b2a.pauses[0].sec, 0.6);
    assert(Math.abs(b2a.pauses[0].sceneStartSec - 0.3) < 1e-3);
    assert(Math.abs(b2a.clauses[0].sceneStartSec - 0.9) < 1e-3);
    assert(Math.abs(b2a.pauses[1].sceneStartSec - (0.3 + b2a.pauses[1].beatStartSec)) < 1e-3);

    // Files written on disk & readable as valid WAV/JSON/VTT
    assert(fs.existsSync(res.files.cuesPath));
    assert(fs.existsSync(res.files.episodeWavPath));
    assert(fs.existsSync(res.files.manifestPath));
    assert(fs.existsSync(res.files.captionsPath));
    assert.equal(res.files.clipPaths.length, 4);

    const diskCues = JSON.parse(fs.readFileSync(res.files.cuesPath, 'utf8'));
    assert.deepEqual(diskCues.beats['s01.a'].clauses, b1a.clauses);

    const epWav = readWav(res.files.episodeWavPath);
    assert.equal(epWav.sampleRate, AUDIO_SAMPLE_RATE);
    assert.equal(epWav.samples.length, res.episodeSamples.length);

    assert(!vtt.includes('[pause'));
    assert(!vtt.includes('x bar'));
    assert(vtt.includes('x̄'));
  });
});

describe('Subtle earcon peak cap (<= 0.14 / -17.1 dBFS)', () => {
  test('all synthEarcon kinds and assembled timelines enforce subtle peak <= 0.14', () => {
    assert.equal(SUBTLE_EARCON_MAX_PEAK, 0.14);
    for (const kind of ['tick', 'chime', 'ponder', 'pop']) {
      const ear = synthEarcon(kind, 48000);
      const peak = measurePeak(ear);
      const dbfs = 20 * Math.log10(peak);
      assert(peak > 0.01, `earcon ${kind} unexpectedly silent: ${peak}`);
      assert(peak <= 0.14, `earcon ${kind} exceeded 0.14 cap: ${peak}`);
      assert(dbfs < -16.0, `earcon ${kind} exceeded -16 dBFS: ${dbfs.toFixed(2)}`);
    }

    // Even when a caller requests gain > 1, assembleTimeline caps subtle SFX peak <= 0.14
    const tl = assembleTimeline({
      sampleRate: 48000,
      totalSamples: 48000,
      clips: [],
      sfx: [{ kind: 'chime', startSample: 0, gain: 5.0 }],
    });
    const tlPeak = measurePeak(tl);
    assert(tlPeak <= 0.1401, `timeline SFX exceeded 0.14 cap: ${tlPeak}`);
    assert(20 * Math.log10(tlPeak) < -16.0);
  });
});

describe('[pause point] & resolvePointPauseSec single-source engine contract', () => {
  test('parsePauseSegments, stripPauseTags, countSpokenWords, normalizeForSpeech, and formatPauseTag handle [pause point]', () => {
    const engineDefault = resolveEnginePointPauseSec();
    assert.ok(Number.isFinite(engineDefault) && engineDefault >= PAUSE_MIN_SEC && engineDefault <= PAUSE_MAX_SEC);

    assert.equal(formatPauseTag('point'), `[pause ${engineDefault}]`);
    assert.equal(formatPauseTag('POINT', { pointPauseSec: 2.25 }), '[pause 2.25]');
    assert.equal(formatPauseTag('point', { pointPauseSec: 0.02 }), `[pause ${PAUSE_MIN_SEC}]`);
    assert.equal(formatPauseTag('point', { pointPauseSec: 15 }), `[pause ${PAUSE_MAX_SEC}]`);

    const segs = parsePauseSegments(
      'First [pause point] second [pause short] third [pause] fourth [pause breath] fifth [pause 1.25] end.',
      { pointPauseSec: 2.0 },
    );
    assert.deepEqual(segs, [
      { kind: 'speech', text: 'First' },
      { kind: 'pause', sec: 2.0, pauseKind: 'point' },
      { kind: 'speech', text: 'second' },
      { kind: 'pause', sec: 0.7 },
      { kind: 'speech', text: 'third' },
      { kind: 'pause', sec: 0.7 },
      { kind: 'speech', text: 'fourth' },
      { kind: 'pause', sec: 1.7 },
      { kind: 'speech', text: 'fifth' },
      { kind: 'pause', sec: 1.25 },
      { kind: 'speech', text: 'end.' },
    ]);
    assert.equal('pauseKind' in segs[3], false);
    assert.equal('pauseKind' in segs[5], false);
    assert.equal('pauseKind' in segs[7], false);
    assert.equal('pauseKind' in segs[9], false);

    const caseInsensitive = parsePauseSegments('Zoom in [PAUSE POINT], look closely.');
    assert.deepEqual(caseInsensitive, [
      { kind: 'speech', text: 'Zoom in' },
      { kind: 'pause', sec: engineDefault, pauseKind: 'point' },
      { kind: 'speech', text: ', look closely.' },
    ]);

    assert.equal(stripPauseTags('Focus here [pause point], then check [PAUSE POINT]!'), 'Focus here, then check!');
    assert.equal(countSpokenWords('Focus here [pause point] check [pause short].'), 3);
    const spoken = normalizeForSpeech('Focus [pause point] on x̄ [PAUSE POINT] now.');
    assert(!spoken.includes('pause') && !spoken.includes('point'));
  });

  test('resolveEnginePointPauseSec reads engine VM with mtimeMs cache invalidation and fallback precedence', () => {
    const mockEnginePath = path.join(TMP, 'mock-video-stage.js');

    // Absent POINT_PAUSE_SEC -> fallback 1.3
    fs.writeFileSync(mockEnginePath, '(function(g){ g.Ink = { video: { DEFAULTS: {} } }; })(globalThis);\n', 'utf8');
    assert.equal(resolveEnginePointPauseSec(mockEnginePath), 1.3);

    // DEFAULTS.pointPauseSec -> picked up after mtimeMs/size change
    fs.writeFileSync(mockEnginePath, '(function(g){ g.Ink = { video: { DEFAULTS: { pointPauseSec: 2.1 } } }; })(globalThis);\n', 'utf8');
    fs.utimesSync(mockEnginePath, new Date(Date.now() + 2000), new Date(Date.now() + 2000));
    assert.equal(resolveEnginePointPauseSec(mockEnginePath), 2.1);

    // pointPauseSec beats DEFAULTS.pointPauseSec, and POINT_PAUSE_SEC beats both
    fs.writeFileSync(mockEnginePath, '(function(g){ g.Ink = { video: { pointPauseSec: 2.4, DEFAULTS: { pointPauseSec: 2.1 } } }; })(globalThis);\n', 'utf8');
    fs.utimesSync(mockEnginePath, new Date(Date.now() + 4000), new Date(Date.now() + 4000));
    assert.equal(resolveEnginePointPauseSec(mockEnginePath), 2.4);

    fs.writeFileSync(mockEnginePath, '(function(g){ g.Ink = { video: { POINT_PAUSE_SEC: 1.85, pointPauseSec: 2.4, DEFAULTS: { pointPauseSec: 2.1 } } }; })(globalThis);\n', 'utf8');
    fs.utimesSync(mockEnginePath, new Date(Date.now() + 6000), new Date(Date.now() + 6000));
    assert.equal(resolveEnginePointPauseSec(mockEnginePath), 1.85);

    // Exact precedence: opts.pointPauseSec > episode.pointPauseSec > episode.audio.pointPauseSec > engine default
    const epBoth = { pointPauseSec: 2.75, audio: { pointPauseSec: 1.25 } };
    const epAudioOnly = { audio: { pointPauseSec: 1.25 } };
    assert.equal(resolvePointPauseSec({ pointPauseSec: 3.1, episode: epBoth, enginePath: mockEnginePath }), 3.1);
    assert.equal(resolvePointPauseSec({ episode: epBoth, enginePath: mockEnginePath }), 2.75);
    assert.equal(resolvePointPauseSec({ episode: epAudioOnly, enginePath: mockEnginePath }), 1.25);
    assert.equal(resolvePointPauseSec({ enginePath: mockEnginePath }), 1.85);

    // Clamping [0.1, 8.0] and ignoring invalid non-positive/boolean/NaN overrides
    assert.equal(resolvePointPauseSec({ pointPauseSec: 0.01, enginePath: mockEnginePath }), 0.1);
    assert.equal(resolvePointPauseSec({ pointPauseSec: 25, enginePath: mockEnginePath }), 8.0);
    assert.equal(resolvePointPauseSec({ pointPauseSec: -2, episode: { pointPauseSec: 0, audio: { pointPauseSec: false } }, enginePath: mockEnginePath }), 1.85);
    assert.equal(resolvePointPauseSec({ pointPauseSec: Number.NaN, enginePath: mockEnginePath }), 1.85);
  });

  test('synthesizeNarrationWithPauses and buildEpisodeNarration splice exact silence & record pauseKind="point" across 1.0/1.3/2.0/3.0s', async () => {
    for (const ppSec of [1.0, 1.3, 2.0, 3.0]) {
      const sr = 24000;
      const { synth } = createMockSynth({ baseWpmAtRate1: 145, sampleRate: sr });

      const single = await synthesizeNarrationWithPauses(
        'Look closely [pause point] at the curve [pause short] here.',
        {
          preset: 'calm-tutor',
          adaptiveWpm: false,
          sampleRate: sr,
          pointPauseSec: ppSec,
          cacheDir: path.join(TMP, `cache-pp-single-${ppSec}`),
          synth,
        },
      );
      assert.equal(single.pointPauseSec, ppSec);
      assert.equal(single.pauses.length, 2);
      assert.equal(single.pauses[0].pauseKind, 'point');
      assert.equal(single.pauses[0].kind, 'point');
      assert.equal(single.pauses[0].sec, ppSec);
      assert.equal('pauseKind' in single.pauses[1], false);
      assert.equal('kind' in single.pauses[1], false);
      assert.equal(single.pauses[1].sec, 0.7);

      const outDir = path.join(TMP, `ep-pp-${ppSec}`);
      const epRes = await buildEpisodeNarration({
        id: `pp-ep-${ppSec}`,
        audio: { pointPauseSec: ppSec },
        scenes: [{
          id: 's01',
          beats: [{
            id: 's01.a',
            narration: 'Zoom in on this point [pause point] then step back [pause breath] cleanly.',
          }],
        }],
      }, {
        preset: 'calm-tutor',
        adaptiveWpm: false,
        sampleRate: sr,
        cacheDir: path.join(TMP, `cache-pp-ep-${ppSec}`),
        outDir,
        synth,
      });

      assert.equal(epRes.pointPauseSec, ppSec);
      assert.equal(epRes.cues.pointPauseSec, ppSec);
      const bCue = epRes.cues.beats['s01.a'];
      assert.equal(bCue.pauses.length, 2);
      assert.equal(bCue.pauses[0].pauseKind, 'point');
      assert.equal(bCue.pauses[0].kind, 'point');
      assert.equal(bCue.pauses[0].sec, ppSec);
      assert.equal('pauseKind' in bCue.pauses[1], false);
      assert.equal('kind' in bCue.pauses[1], false);
      assert.equal(bCue.pauses[1].sec, 1.7);

      const diskCues = JSON.parse(fs.readFileSync(epRes.files.cuesPath, 'utf8'));
      assert.equal(diskCues.pointPauseSec, ppSec);
      assert.equal(diskCues.beats['s01.a'].pauses[0].pauseKind, 'point');
      assert.equal(diskCues.beats['s01.a'].pauses[0].kind, 'point');

      const clipWav = readWav(epRes.files.clipPaths[0]);
      const p0Start = Math.round(bCue.pauses[0].beatStartSec * sr);
      const p0End = Math.round(bCue.pauses[0].beatEndSec * sr);
      assert.equal(p0End - p0Start, Math.round(ppSec * sr));
      for (let i = p0Start; i < p0End; i++) {
        assert.equal(clipWav.samples[i], 0, `expected zero sample at ${i} for pointPauseSec=${ppSec}`);
      }
      assert.notEqual(clipWav.samples[p0Start - 1], 0);
      assert.notEqual(clipWav.samples[p0End], 0);

      assert.equal(epRes.vtt.includes('[pause'), false);
      assert.equal(epRes.vtt.includes('point]'), false);
      assert.ok(epRes.vtt.includes('Zoom in on this point then step back cleanly.'));
    }
  });

  test('buildEpisodeNarration cues.json preserves [pause point] kind/pauseKind parity in Ink.video.compileTimeline', async () => {
    const enginePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine', 'video-stage.js');
    const ctx = vm.createContext({
      Ink: {},
      console: { warn() {}, log() {}, error() {} },
    });
    vm.runInContext(fs.readFileSync(enginePath, 'utf8'), ctx, { filename: enginePath });
    assert.equal(ctx.Ink.video.POINT_PAUSE_SEC, 1.3);
    assert.equal(resolveEnginePointPauseSec(), 1.3);
    const engineDefaultSec = ctx.Ink.video.POINT_PAUSE_SEC;
    assert.equal(resolveEnginePointPauseSec(), engineDefaultSec);

    for (const { label, episodeExtra, expectedSec } of [
      { label: 'default', episodeExtra: {}, expectedSec: engineDefaultSec },
      { label: 'override', episodeExtra: { audio: { pointPauseSec: 2.0 } }, expectedSec: 2.0 },
    ]) {
      const { synth } = createMockSynth({ baseWpmAtRate1: 145, sampleRate: 24000 });
      const ep = {
        id: `pp-parity-${label}`,
        ...episodeExtra,
        scenes: [{
          id: 's01',
          beats: [{
            id: 's01.a',
            narration: 'Look closely at the curve [pause point] then check the slope [pause short] here.',
          }],
        }],
      };

      const epRes = await buildEpisodeNarration(ep, {
        preset: 'calm-tutor',
        adaptiveWpm: false,
        sampleRate: 24000,
        cacheDir: path.join(TMP, `cache-pp-parity-${label}`),
        synth,
      });

      const tl = ctx.Ink.video.compileTimeline(ep, epRes.cues);
      assert.equal(tl.isDraft, false);
      assert.equal(epRes.cues.beats['s01.a'].pauses[0].pauseKind, 'point');
      assert.equal(epRes.cues.beats['s01.a'].pauses[0].kind, 'point');
      assert.equal(tl.beats[0].pauses[0].kind, 'point');
      assert.equal(tl.beats[0].pauses[0].sec, expectedSec);
      assert.equal('kind' in tl.beats[0].pauses[1], false);

      const pauseHold = tl.holds.find((h) => h.kind === 'pause');
      assert.ok(pauseHold);
      assert.equal(pauseHold.pauseKind, 'point');
      assert.equal(tl.pointPauseSec, epRes.pointPauseSec);
      assert.equal(tl.pointPauseSec, expectedSec);
    }
  });
});
