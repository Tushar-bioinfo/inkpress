import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CALM_TUTOR_HOLDS as AUDIO_HOLDS,
  CALM_TUTOR_WPM_BOUNDS as AUDIO_WPM_BOUNDS,
} from '../cli/audio.mjs';
import { normalizeForSpeech } from '../cli/audio-text.mjs';
import {
  BEAT_PACING_BOUNDS,
  BUILTIN_PHONETIC_LEAKS,
  CALM_PACING_BOUNDS,
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  CAUSAL_GEOMETRIC_CLAIM_RE,
  GATE6_PILLARS,
  GATE6_RUBRICS,
  GATE6_STORY_CHECKS,
  GEOMETRY_PART_KINDS,
  MATH_TRANSFORM_RE,
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_SEC,
  REQUIRED_ANGLES,
  VIDEO_LINT_USAGE,
  countPhraseTokenMatches,
  estimateBeatDuration,
  estimateBeatMaxSec,
  estimateEpisodeDuration,
  extractVttCueText,
  formatVideoLintLines,
  formatVisualLintLines,
  lintVideoEpisode,
  parseFocusTarget,
  parseVttCues,
  runVideoLint,
  validateGate6Audit,
} from '../cli/video-lint.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeTempEpisode({ assets = {}, assetsSrc = null, episode, cues = null, gate6 = null, vtt = null, numbers = null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-story-lint-'));
  fs.mkdirSync(path.join(dir, 'narration'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'assets.js'),
    assetsSrc != null
      ? String(assetsSrc)
      : `globalThis.__INK_VIDEO_ASSETS = ${JSON.stringify(assets, null, 2)};\n`,
    'utf8',
  );
  fs.writeFileSync(
    path.join(dir, 'episode.json'),
    JSON.stringify(episode, null, 2) + '\n',
    'utf8',
  );
  if (numbers) {
    fs.writeFileSync(
      path.join(dir, 'numbers.json'),
      JSON.stringify(numbers, null, 2) + '\n',
      'utf8',
    );
  }
  if (cues) {
    fs.writeFileSync(
      path.join(dir, 'narration', 'cues.json'),
      JSON.stringify(cues, null, 2) + '\n',
      'utf8',
    );
  }
  if (vtt != null) {
    fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'out', 'captions.vtt'), String(vtt), 'utf8');
  }
  if (gate6) {
    fs.writeFileSync(
      path.join(dir, 'audit-gate6.json'),
      JSON.stringify(gate6, null, 2) + '\n',
      'utf8',
    );
  }
  return {
    dir,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function fullAngles(beatId = 's01.a') {
  return {
    logical: [beatId],
    mathematical: [beatId],
    visual: [beatId],
    geometrical: [beatId],
  };
}

// ---------- 1. static-table-causal-claim ----------
test('1. static-table-causal-claim: rejects causal/geometric/area claims on static table/text plate; passes with contrast/cutaway geometry cue', () => {
  const assets = {
    parts: {
      tTable: { kind: 'table', box: { x: 160, y: 140, w: 1400, h: 720 } },
      tCurveAuc: { kind: 'curve', box: { x: 180, y: 160, w: 1480, h: 700 } },
      eqCard: { kind: 'card', box: { x: 300, y: 200, w: 1100, h: 500 } },
    },
  };

  // Negative 1a: Static t-table making "mirror ... leaves 90% in the middle" claim with zero cutaway/contrast
  const badTable = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bad-table', title: 'Bad static table', angles: fullAngles('s03.b') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.b',
          narration: 'That one point seven seven one under point zero five is a trap [pause 0.6] because if you mirror point zero five on the left, you lose ten percent total, leaving only ninety percent in the middle instead of ninety-five.',
          shows: [
            { claim: 'highlight 1.771 in t-table', target: 'tTable', at: 'clause:0' },
            { claim: 'explain 90 percent middle on table', target: 'tTable', at: 'clause:1' },
          ],
          subCues: [{ at: 'clause:0', solo: ['tTable'], focus: ['tTable'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(badTable.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(
      res.fails.some((f) => f.rule === 'static-table-causal-claim' && f.field.includes('static-table-causal-claim')),
      `expected static-table-causal-claim fail, got: ${JSON.stringify(res.fails)}`,
    );
  } finally {
    badTable.cleanup();
  }

  // Negative 1b: Claiming kind: "contrast" while still targeting ONLY the static table must STILL fail
  const fakeContrast = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'fake-contrast', title: 'Contrast on table only', angles: fullAngles('s03.b') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.b',
          narration: 'When you split point zero five across both tails, the cutoff fence has to push outward to hold the same area cleanly on the curve.',
          shows: [
            { claim: 'verbal contrast inside table header', kind: 'contrast', target: 'tTable', at: 'clause:0' },
          ],
          subCues: [{ at: 'clause:0', solo: ['tTable'], focus: ['tTable'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(fakeContrast.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'static-table-causal-claim'));
  } finally {
    fakeContrast.cleanup();
  }

  // Negative 1c: Static equation card stating "explode" / "stretch" / "overlap" / "spill"
  const badEqCard = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bad-eq', title: 'Bad equation card', angles: fullAngles('s02.a') },
      scenes: [{
        id: 's02',
        beats: [{
          id: 's02.a',
          narration: 'Because the exponential explodes on bigger gaps, dividing by half stretches the scores apart and pushes the healthy curve to spill across the overlap.',
          shows: [{ claim: 'softmax equation card', target: 'eqCard', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['eqCard'], focus: ['eqCard'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(badEqCard.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'static-table-causal-claim'));
  } finally {
    badEqCard.cleanup();
  }

  // Positive 1d: Back-and-forth Table <-> Curve AUC cutaway targeting tCurveAuc passes cleanly
  const goodCutaway = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'good-cutaway', title: 'Table to curve cutaway', angles: fullAngles('s03.b') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.b',
          narration: 'That one point seven seven one under point zero five is the classic trap [pause 0.6] because if you mirror point zero five on the left, you lose ten percent total, leaving only ninety percent in the middle. [pause 0.7] So we strike it and lock in two point one six zero.',
          shows: [
            { claim: 'zoom onto 1.771 in t-table', target: 'tTable', at: 'clause:0' },
            { claim: 'hard cutaway to t(13) AUC curve shrinking center to 90%', kind: 'cutaway', cutaway: true, target: 'tCurveAuc', at: 'clause:1' },
            { claim: 'snap back to table strike 1.771', target: 'tTable', at: 'clause:2' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['tTable'], focus: ['tTable'] },
            { at: 'clause:1', replace: { out: ['tTable'], in: ['tCurveAuc'], breathSec: 0.2 }, focus: ['tCurveAuc'] },
            { at: 'clause:2', replace: { out: ['tCurveAuc'], in: ['tTable'], breathSec: 0.2 }, rejected: ['tTable'], focus: ['tTable'] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(goodCutaway.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
  } finally {
    goodCutaway.cleanup();
  }
});

// ---------- 2. mechanism-cutaway-present ----------
test('2. mechanism-cutaway-present: required at final & Gate 6 for math transforms and lookup traps; passes with cutaway: true or kind: "cutaway"', () => {
  const assets = {
    parts: {
      logitBars: { kind: 'bars', box: { x: 160, y: 160, w: 1400, h: 680 } },
      expRamp: { kind: 'ramp', box: { x: 180, y: 160, w: 1480, h: 700 } },
      probBars: { kind: 'bars', box: { x: 160, y: 160, w: 1400, h: 680 } },
    },
  };

  // Negative 2a: Softmax transformation with NO cutaway -> allowed in draft, ERROR at final & Gate 6
  const noCutaway = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'softmax-no-cutaway', title: 'Softmax without ramp', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Our model hands out raw preference scores called logits for mat, roof, and moon [pause 0.7] and softmax turns them directly into clean probabilities adding up to one hundred percent.',
          shows: [
            { claim: 'raw logit bars', target: 'logitBars', at: 'clause:0' },
            { claim: 'final probability bars', target: 'probBars', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['logitBars'], focus: ['logitBars'] },
            { at: 'clause:1', replace: { out: ['logitBars'], in: ['probBars'], breathSec: 0.3 }, focus: ['probBars'] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    },
  });
  try {
    const draftRes = lintVideoEpisode(noCutaway.dir, { draft: true });
    assert.equal(draftRes.ok, true, `draft should not fail mechanism-cutaway-present: ${JSON.stringify(draftRes.fails)}`);

    const finalRes = lintVideoEpisode(noCutaway.dir, { draft: false });
    assert.equal(finalRes.ok, false);
    assert.ok(finalRes.fails.some((f) => f.rule === 'mechanism-cutaway-present'));

    const g6Res = validateGate6Audit(noCutaway.dir);
    assert.equal(g6Res.ok, false);
    assert.ok(g6Res.fails.some((f) => f.rule === 'mechanism-cutaway-present'));
  } finally {
    noCutaway.cleanup();
  }

  // Positive 2b: Explicit e^x ramp cutaway with cutaway: true passes final & Gate 6
  const withCutaway = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'softmax-with-ramp', title: 'Softmax with e^x ramp', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Our model hands out raw preference scores called logits [pause 0.7] then cuts onto the exponential ramp where four rockets up to fifty-four point six [pause 0.7] before normalizing into final probabilities.',
          shows: [
            { claim: 'raw logit bars', target: 'logitBars', at: 'clause:0' },
            { claim: 'e^x ramp micro-mechanism cutaway', target: 'expRamp', cutaway: true, at: 'clause:1' },
            { claim: 'normalized probability bars', target: 'probBars', at: 'clause:2' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['logitBars'], focus: ['logitBars'] },
            { at: 'clause:1', replace: { out: ['logitBars'], in: ['expRamp'], breathSec: 0.2 }, focus: ['expRamp'] },
            { at: 'clause:2', replace: { out: ['expRamp'], in: ['probBars'], breathSec: 0.2 }, focus: ['probBars'] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    },
  });
  try {
    const finalRes = lintVideoEpisode(withCutaway.dir, { draft: false });
    assert.equal(finalRes.ok, true, JSON.stringify(finalRes.fails));
    const g6Res = validateGate6Audit(withCutaway.dir);
    assert.equal(g6Res.ok, true, JSON.stringify(g6Res.fails));
  } finally {
    withCutaway.cleanup();
  }
});

// ---------- 3. formula-provenance-missing ----------
test('3. formula-provenance-missing: flags cold plugged equations; passes with formulaPart + provenance subCues or prereqKnows >= 2 waiver', () => {
  const assets = {
    parts: {
      seFormula: {
        kind: 'formula',
        box: { x: 300, y: 200, w: 900, h: 200 },
        math: { x: 750, y: 300, tex: '\\mathrm{SE} = \\dfrac{s}{\\sqrt{n}}' },
      },
      sePlugged: {
        kind: 'worked',
        box: { x: 300, y: 440, w: 900, h: 240 },
        math: { x: 750, y: 560, tex: '\\mathrm{SE} = \\dfrac{9.5}{\\sqrt{14}} = 2.539' },
      },
    },
  };

  // Negative 3a: Cold plugged numeric equation without symbolic recipe or operand provenance
  const coldPlug = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'cold-plug', title: 'Cold plugged SE', prereqKnows: { se: 1 }, angles: fullAngles('s03.d1') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.d1',
          concept: 'se',
          narration: 'Dividing nine point five by the square root of fourteen gives standard error two point five three nine beats per minute right away on screen.',
          shows: [{ claim: 'plugged SE value', target: 'sePlugged', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['sePlugged'], focus: ['sePlugged'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(coldPlug.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(
      res.fails.some((f) => f.rule === 'formula-provenance-missing'),
      `expected formula-provenance-missing, got: ${JSON.stringify(res.fails)}`,
    );
  } finally {
    coldPlug.cleanup();
  }

  // Negative 3b: Symbolic formula present, but only 1 provenance cue for 2 operands -> still fails
  const oneCue = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'one-cue', title: 'Incomplete provenance', angles: fullAngles('s03.d1') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.d1',
          formulaPart: 'seFormula',
          narration: 'Standard error equals s over root n. [pause 0.7] Plug in nine point five, our sample SD of individuals, [pause 0.6] divided by root fourteen to get two point five three nine.',
          shows: [
            { claim: 'symbolic SE formula', target: 'seFormula', at: 'clause:0' },
            { claim: 'plugged SE calculation', target: 'sePlugged', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', reveal: ['seFormula'], focus: ['seFormula'] },
            { at: 'clause:1', reveal: ['sePlugged'], focus: ['sePlugged'], provenance: { symbol: 's', meaning: 'sample SD', color: 'c2' } },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(oneCue.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'formula-provenance-missing'));
  } finally {
    oneCue.cleanup();
  }

  // Positive 3c: Formula-first + 2 operand provenance subCues passes cleanly
  const goodProv = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'good-prov', title: 'Formula-first provenance', prereqKnows: { se: 1 }, angles: fullAngles('s03.d1') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.d1',
          concept: 'se',
          formulaPart: 'seFormula',
          narration: 'Standard error equals s over root n. [pause 0.7] Plug in nine point five, our sample SD of individuals, [pause 0.6] divide by the square root of fourteen, our sample size, [pause 0.6] and we get two point five three nine.',
          shows: [
            { claim: 'symbolic SE recipe', target: 'seFormula', at: 'clause:0' },
            { claim: 'worked SE calculation', target: 'sePlugged', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', reveal: ['seFormula'], focus: ['seFormula'] },
            { at: 'clause:1', reveal: ['sePlugged'], focus: ['sePlugged'], provenance: { symbol: 's', meaning: 'sample SD of individuals', color: 'c2' } },
            { at: 'clause:2', focus: ['sePlugged'], provenance: { symbol: 'n', meaning: 'sample size', color: 'c1' } },
            { at: 'post', release: true },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(goodProv.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
  } finally {
    goodProv.cleanup();
  }

  // Positive 3d: Waived when prereqKnows >= 2 (by concept map or numeric meta.prereqKnows)
  const waived = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'waived-se', title: 'Waived SE', prereqKnows: { se: 2 }, angles: fullAngles('s03.d1') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.d1',
          concept: 'se',
          narration: 'Recall standard error equals s over root n, so nine point five over root fourteen gives two point five three nine beats per minute.',
          shows: [{ claim: 'plugged SE value', target: 'sePlugged', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['sePlugged'], focus: ['sePlugged'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(waived.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
  } finally {
    waived.cleanup();
  }
});

// ---------- 4. four-angle-coverage ----------
test('4. four-angle-coverage: validates Logical, Mathematical, Visual, Geometrical coverage via meta.angles or beat angles[]', () => {
  assert.deepEqual(REQUIRED_ANGLES, ['logical', 'mathematical', 'visual', 'geometrical']);
  const assets = {
    parts: {
      heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } },
    },
  };
  const baseBeat = {
    id: 's01.a',
    narration: 'Picture fourteen adults resting pulse measurements laid out cleanly across the plate [pause 0.7] showing center sixty-three point three and individual spread nine point five.',
    shows: [{ claim: 'pulse plot', target: 'heroPlot', at: 'clause:0' }],
    subCues: [{ at: 'clause:0', solo: ['heroPlot'], focus: ['heroPlot'] }],
  };

  // Negative 4a: Missing all angle declarations at final (!draft) -> FAIL
  const missingAll = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'no-angles', title: 'Missing angles' },
      scenes: [{ id: 's01', beats: [baseBeat] }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    assert.equal(lintVideoEpisode(missingAll.dir, { draft: true }).ok, true, 'unannotated draft allowed');
    const finalRes = lintVideoEpisode(missingAll.dir, { draft: false });
    assert.equal(finalRes.ok, false);
    assert.ok(finalRes.fails.some((f) => f.rule === 'four-angle-coverage' && /geometrical/.test(f.msg)));
  } finally {
    missingAll.cleanup();
  }

  // Negative 4b: Partial meta.angles (missing geometrical) + unknown beatId -> FAIL
  const partialAngles = makeTempEpisode({
    assets,
    episode: {
      meta: {
        id: 'partial-angles',
        title: 'Partial angles',
        angles: { logical: ['s01.a'], mathematical: ['s01.a'], visual: ['ghostBeat'] },
      },
      scenes: [{ id: 's01', beats: [baseBeat] }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(partialAngles.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'four-angle-coverage' && f.msg.includes('ghostBeat')));
    assert.ok(res.fails.some((f) => f.rule === 'four-angle-coverage' && f.msg.includes('geometrical')));
  } finally {
    partialAngles.cleanup();
  }

  // Positive 4c: Beat-level angles[] covering all 4 across beats -> PASS
  const beatAngles = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'beat-angles', title: 'Beat angles coverage' },
      scenes: [{
        id: 's01',
        beats: [
          { ...baseBeat, id: 's01.a', angles: ['logical', 'visual'] },
          { ...baseBeat, id: 's01.b', angles: ['mathematical', 'geometrical'] },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(beatAngles.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
  } finally {
    beatAngles.cleanup();
  }
});

// ---------- 5. Gate 6 Zero-Imagination & 4-Angle enforcement ----------
test('5. Gate 6 audit: enforces Zero-Imagination watch audit & 4-angle intuition on v2/strict audits and catches unshown-mental-math defects', () => {
  assert.equal(GATE6_PILLARS.length, 6);
  assert.deepEqual(GATE6_STORY_CHECKS, ['zeroImagination', 'fourAngleIntuition']);

  const assets = { parts: { heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } } } };
  const epBase = {
    meta: { id: 'g6-test', title: 'Gate 6 test', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Measure fourteen resting pulses and mark their sample mean sixty-three point three beats per minute clearly on the axis.',
        shows: [{ claim: 'pulse plot', target: 'heroPlot', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', solo: ['heroPlot'] }],
      }],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };

  // Negative 5a: zeroImagination explicitly FAIL -> fails Gate 6
  const failZi = makeTempEpisode({
    assets,
    episode: epBase,
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'FAIL', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    },
  });
  try {
    const res = validateGate6Audit(failZi.dir);
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.field === 'audit-gate6.pillars.zeroImagination'));
  } finally {
    failZi.cleanup();
  }

  // Negative 5b: Unresolved unshown-mental-math defect fails Gate 6 even if severity is medium
  const defectZi = makeTempEpisode({
    assets,
    episode: epBase,
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [{ severity: 'medium', category: 'unshown-mental-math', status: 'open', symptom: 'static table while describing 90% AUC' }],
    },
  });
  try {
    const res = validateGate6Audit(defectZi.dir);
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.field === 'audit-gate6.zeroImagination'));
  } finally {
    defectZi.cleanup();
  }

  // Positive 5c: Legacy 6-pillar fixture without v2 story metadata remains backward compatible
  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-g6-legacy-'));
  try {
    fs.writeFileSync(path.join(legacyDir, 'audit-gate6.json'), JSON.stringify({
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-external' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    }));
    assert.equal(validateGate6Audit(legacyDir).ok, true);
    assert.equal(validateGate6Audit(legacyDir, { strict: true }).ok, false);
  } finally {
    fs.rmSync(legacyDir, { recursive: true, force: true });
  }
});

// ---------- 6. calmPacing W5 synced thresholds & estimateBeatMaxSec ----------
test('6. calmPacing (W5 sync): passes [112, 155], warns [102..111] & [159..168], fails <102 or >168 with --rate 0.87 fix hint', () => {
  assert.equal(CALM_TUTOR_WPM_BOUNDS, AUDIO_WPM_BOUNDS);
  assert.equal(CALM_TUTOR_HOLDS, AUDIO_HOLDS);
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
  assert.equal(CALM_PACING_BOUNDS.rate, 0.87);
  assert.equal(CALM_PACING_BOUNDS.leadSec, 0.30);
  assert.equal(CALM_PACING_BOUNDS.holdSec, 1.50);
  assert.equal(CALM_PACING_BOUNDS.resultHoldSec, 1.70);
  assert.equal(CALM_PACING_BOUNDS.predictHoldSec, 5.50);
  assert.equal(CALM_PACING_BOUNDS.computeHoldSec, 6.50);
  assert.equal(CALM_PACING_BOUNDS.passMin, 112);
  assert.equal(CALM_PACING_BOUNDS.passMax, 155);
  assert.equal(CALM_PACING_BOUNDS.targetWpm, 135);
  assert.equal(CALM_PACING_BOUNDS.warnAbove, 158);
  assert.equal(CALM_PACING_BOUNDS.failAbove, 168);
  assert.equal(CALM_PACING_BOUNDS.failMin, 102);
  assert.equal(CALM_PACING_BOUNDS.failMax, 168);
  assert.equal(BEAT_PACING_BOUNDS.draftTargetWpm, 135);
  assert.equal(PAUSE_DEFAULT_SEC, 0.7);
  assert.equal(PAUSE_BREATH_SEC, 1.7);
  assert.deepEqual(PAUSE_BREATH_RANGE_SEC, { min: 1.5, max: 2.0 });

  // Verify estimateBeatMaxSec default lead (0.30), non-stop post (1.70), compute post (6.50), and breath pauses
  // 14 words / 1.4 = 10 + 0.30 + 1.70 + 4 = 16
  assert.equal(estimateBeatMaxSec({ narration: Array.from({ length: 14 }, () => 'word').join(' ') }), 16);
  // 14 words / 1.4 = 10 + [pause breath](1.7) + 0.30 + 6.50 + 4 = 22.5 -> ceil = 23
  assert.equal(
    estimateBeatMaxSec({
      stop: 'compute',
      narration: `${Array.from({ length: 7 }, () => 'word').join(' ')} [pause breath] ${Array.from({ length: 7 }, () => 'word').join(' ')}`,
    }),
    23,
  );

  const assets = { parts: { heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } } } };
  const episode = {
    meta: { id: 'wpm-bounds', title: 'WPM bounds', angles: fullAngles('s01.a') },
    audio: { preset: 'calm-tutor', rate: 0.87 },
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Measure fourteen adults resting pulses on the calm plate [pause 0.7] and inspect their steady sample mean sixty-three point three beats per minute together.',
        shows: [{ claim: 'pulse plot', target: 'heroPlot', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', solo: ['heroPlot'] }],
      }],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };

  const cases = [
    { wpm: 101.5, expectOk: false, expectWarn: false },
    { wpm: 102.0, expectOk: true, expectWarn: true },
    { wpm: 111.9, expectOk: true, expectWarn: true },
    { wpm: 112.0, expectOk: true, expectWarn: false },
    { wpm: 135.0, expectOk: true, expectWarn: false },
    { wpm: 155.0, expectOk: true, expectWarn: false },
    { wpm: 158.0, expectOk: true, expectWarn: false },
    { wpm: 158.5, expectOk: true, expectWarn: true },
    { wpm: 168.0, expectOk: true, expectWarn: true },
    { wpm: 168.5, expectOk: false, expectWarn: false },
  ];

  for (const tc of cases) {
    const ep = makeTempEpisode({
      assets,
      episode,
      cues: {
        preset: 'calm-tutor',
        beatList: [{ beatId: 's01.a', words: 24, spokenSec: (24 / tc.wpm) * 60, spokenWpm: tc.wpm }],
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, tc.expectOk, `wpm=${tc.wpm}: expected ok=${tc.expectOk}, fails=${JSON.stringify(res.fails)}`);
      const hasWpmWarn = res.warns.some((w) => w.rule === 'calmPacing' && w.field.includes('spokenWpm'));
      assert.equal(hasWpmWarn, tc.expectWarn, `wpm=${tc.wpm}: expected warn=${tc.expectWarn}, warns=${JSON.stringify(res.warns)}`);
      if (!tc.expectOk) {
        const fail = res.fails.find((f) => f.rule === 'calmPacing');
        assert.ok(fail && fail.fix.includes('--rate 0.87'), `wpm=${tc.wpm}: expected --rate 0.87 fix hint, got ${JSON.stringify(fail)}`);
      }
      if (tc.expectWarn) {
        const warn = res.warns.find((w) => w.rule === 'calmPacing' && w.field.includes('spokenWpm'));
        assert.ok(warn && warn.fix.includes('--rate 0.87'), `wpm=${tc.wpm}: expected --rate 0.87 warn fix hint, got ${JSON.stringify(warn)}`);
      }
    } finally {
      ep.cleanup();
    }
  }
});

// ---------- 7. Unseen Domain: PCA / Eigenvector Projection ----------
test('7. Unseen domain (PCA / eigenvector projection): catches static-table projection/collapse claims, enforces cutaway, and verifies subspace/projection kinds + \\mathrm{PC}_1', () => {
  for (const kind of ['subspace', 'projection', 'vectors', 'matrix-space']) {
    assert.ok(GEOMETRY_PART_KINDS.has(kind), `expected GEOMETRY_PART_KINDS to include ${kind}`);
  }
  assert.ok(CAUSAL_GEOMETRIC_CLAIM_RE.test('collapses onto the principal eigenvector subspace'));
  assert.ok(MATH_TRANSFORM_RE.test('eigendecomposition and matrix projection'));

  const assets = {
    parts: {
      covTable: { kind: 'table', box: { x: 160, y: 140, w: 1300, h: 700 } },
      eigSubspace: { kind: 'subspace', box: { x: 180, y: 140, w: 1520, h: 720 } },
      eigProj: { kind: 'projection', box: { x: 180, y: 140, w: 1520, h: 720 } },
      pcFormula: {
        kind: 'formula',
        box: { x: 260, y: 180, w: 960, h: 200 },
        math: { x: 740, y: 280, tex: '\\mathrm{PC}_1 = \\mathbf{w}_1^T \\mathbf{x}' },
      },
      pcWorked: {
        kind: 'worked',
        box: { x: 260, y: 420, w: 960, h: 220 },
        math: { x: 740, y: 530, tex: '\\mathrm{PC}_1 = 0.80 \\cdot 4.0 + 0.60 \\cdot 3.0 = 5.0' },
      },
    },
  };

  // 7a. Static covariance table claiming rotation + collapse onto eigenvector subspace -> static-table-causal-claim FAIL
  const badStaticPca = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'pca-bad-table', title: 'Static PCA table', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Multiplying by the projection matrix rotates the frame and collapses every 2D point onto the principal eigenvector line, shrinking perpendicular distance to zero.',
          shows: [{ claim: 'covariance matrix table', target: 'covTable', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['covTable'], focus: ['covTable'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(badStaticPca.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'static-table-causal-claim'));
  } finally {
    badStaticPca.cleanup();
  }

  // 7b. PCA projection with geometry parts but NO cutaway -> mechanism-cutaway-present FAIL at final & Gate 6
  const noCutPca = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'pca-no-cutaway', title: 'PCA without cutaway', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Principal component analysis finds the first eigenvector [pause 0.7] and applies a matrix projection onto that one-dimensional subspace cleanly.',
          shows: [{ claim: '2D cloud on subspace', target: 'eigSubspace', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['eigSubspace'], focus: ['eigSubspace'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    },
  });
  try {
    const finalRes = lintVideoEpisode(noCutPca.dir, { draft: false });
    assert.equal(finalRes.ok, false);
    assert.ok(finalRes.fails.some((f) => f.rule === 'mechanism-cutaway-present'));
    const g6Res = validateGate6Audit(noCutPca.dir);
    assert.equal(g6Res.ok, false);
    assert.ok(g6Res.fails.some((f) => f.rule === 'mechanism-cutaway-present'));
  } finally {
    noCutPca.cleanup();
  }

  // 7c. Full PCA episode with projection cutaway + \mathrm{PC}_1 symbolic recipe + 2 operand provenance subCues -> PASS
  const goodPca = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'pca-good', title: 'PCA eigenvector projection', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [
          {
            id: 's01.a',
            narration: 'Multiplying by the first eigenvector rotates our coordinate frame [pause 0.7] and collapses every 2D point perpendicularly onto the principal subspace line.',
            shows: [
              { claim: 'eigenvector subspace axes', target: 'eigSubspace', at: 'clause:0' },
              { claim: 'orthogonal matrix projection onto PC1 line', kind: 'cutaway', cutaway: true, target: 'eigProj', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['eigSubspace'], focus: ['eigSubspace'] },
              { at: 'clause:1', replace: { out: ['eigSubspace'], in: ['eigProj'], breathSec: 0.2 }, focus: ['eigProj'] },
            ],
          },
          {
            id: 's01.b',
            formulaPart: 'pcFormula',
            narration: 'Compute each coordinate with the inner product PC one equals w one transpose x. [pause 0.7] Plug in weight zero point eight zero along x, [pause 0.7] plus weight zero point six zero along y, giving coordinate five point zero.',
            shows: [
              { claim: 'symbolic PC1 projection formula', target: 'pcFormula', at: 'clause:0' },
              { claim: 'worked PC1 dot product', target: 'pcWorked', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['pcFormula'], focus: ['pcFormula'] },
              { at: 'clause:1', reveal: ['pcWorked'], focus: ['pcWorked'], provenance: { symbol: 'w_1', meaning: 'unit eigenvector direction', color: 'c1' } },
              { at: 'clause:2', focus: ['pcWorked'], provenance: { symbol: 'x', meaning: 'centered observation vector', color: 'c2' } },
            ],
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    },
  });
  try {
    const finalRes = lintVideoEpisode(goodPca.dir, { draft: false });
    assert.equal(finalRes.ok, true, JSON.stringify(finalRes.fails));
    const g6Res = validateGate6Audit(goodPca.dir);
    assert.equal(g6Res.ok, true, JSON.stringify(g6Res.fails));
  } finally {
    goodPca.cleanup();
  }
});

// ---------- 8. Unseen Domain: Bayes Posterior Update & Multi-Letter \\mathrm{...} Provenance ----------
test('8. Unseen domain (Bayes posterior update): catches static-card shift/narrow claims, recognizes multi-letter \\mathrm{} symbols, and passes with density cutaway', () => {
  assert.ok(GEOMETRY_PART_KINDS.has('density'));
  assert.ok(CAUSAL_GEOMETRIC_CLAIM_RE.test('the posterior shifts rightward and narrows as likelihood outweighs prior'));

  const assets = {
    parts: {
      bayesCard: { kind: 'card', box: { x: 240, y: 160, w: 1200, h: 620 } },
      posteriorDensity: { kind: 'density', box: { x: 180, y: 160, w: 1520, h: 700 } },
      bayesColdPlugged: {
        kind: 'worked',
        box: { x: 260, y: 260, w: 1120, h: 280 },
        math: { x: 820, y: 400, tex: '\\mathrm{Posterior} = \\dfrac{0.90 \\times 0.05}{0.14} = 0.321' },
      },
      bayesInlineSym: {
        kind: 'worked',
        box: { x: 260, y: 260, w: 1280, h: 280 },
        math: {
          x: 900,
          y: 400,
          tex: '\\mathrm{Posterior} = \\dfrac{\\mathrm{Likelihood} \\times \\mathrm{Prior}}{\\mathrm{Evidence}} = \\dfrac{0.90 \\times 0.05}{0.14} = 0.321',
        },
      },
    },
  };

  // 8a. Static Bayes card stating posterior shift + narrow -> static-table-causal-claim FAIL
  const badBayesCard = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bayes-bad-card', title: 'Static Bayes card', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'As fresh diagnostic test data arrives, the posterior shifts rightward and narrows sharply because the likelihood outweighs our initial prior.',
          shows: [{ claim: 'Bayes equation card', target: 'bayesCard', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['bayesCard'], focus: ['bayesCard'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(badBayesCard.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'static-table-causal-claim'));
  } finally {
    badBayesCard.cleanup();
  }

  // 8b. Cold plugged Bayes fraction -> formula-provenance-missing FAIL
  const coldBayes = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bayes-cold', title: 'Cold Bayes plug', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Multiplying point nine zero by point zero five and dividing by point one four gives zero point three two one directly on the plate.',
          shows: [{ claim: 'plugged posterior calc', target: 'bayesColdPlugged', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['bayesColdPlugged'], focus: ['bayesColdPlugged'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(coldBayes.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'formula-provenance-missing'));
  } finally {
    coldBayes.cleanup();
  }

  // 8c. Inline multi-letter \mathrm{} symbolic equation with only 1 provenance cue -> fails ONLY on missing 2nd cue (symbolic recipe recognized!)
  const oneCueBayes = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bayes-one-cue', title: 'Bayes one cue', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Posterior equals likelihood times prior over evidence. [pause 0.7] Plug in ninety percent test sensitivity first.',
          shows: [{ claim: 'Bayes equation', target: 'bayesInlineSym', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', solo: ['bayesInlineSym'], focus: ['bayesInlineSym'], provenance: { symbol: '\\mathrm{Likelihood}', meaning: 'true positive rate', color: 'c1' } },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(oneCueBayes.dir, { draft: true });
    assert.equal(res.ok, false);
    const f = res.fails.find((x) => x.rule === 'formula-provenance-missing');
    assert.ok(f, `expected formula-provenance-missing, got ${JSON.stringify(res.fails)}`);
    assert.ok(!f.msg.includes('symbolic formula recipe'), `multi-letter \\mathrm{} inline recipe should be recognized: ${f.msg}`);
    assert.ok(f.msg.includes('operand provenance'), `expected missing operand provenance: ${f.msg}`);
  } finally {
    oneCueBayes.cleanup();
  }

  // 8d. Inline multi-letter \mathrm{} symbolic equation + 2 provenance cues + density cutaway -> PASS at final
  const goodBayes = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bayes-good', title: 'Bayes posterior update', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [
          {
            id: 's01.a',
            narration: 'As likelihood multiplies the prior pointwise, the posterior density shifts rightward and narrows tightly around the true disease probability.',
            shows: [
              { claim: 'pointwise likelihood x prior density cutaway', kind: 'cutaway', cutaway: true, target: 'posteriorDensity', at: 'clause:0' },
            ],
            subCues: [{ at: 'clause:0', solo: ['posteriorDensity'], focus: ['posteriorDensity'] }],
          },
          {
            id: 's01.b',
            narration: 'Posterior equals likelihood times prior over evidence. [pause 0.7] Plug in point nine zero for sensitivity [pause 0.6] times point zero five base rate prior, yielding zero point three two one.',
            shows: [{ claim: 'worked Bayes calculation', target: 'bayesInlineSym', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', solo: ['bayesInlineSym'], focus: ['bayesInlineSym'] },
              { at: 'clause:1', focus: ['bayesInlineSym'], provenance: { symbol: '\\mathrm{Likelihood}', meaning: 'test sensitivity', color: 'c1' } },
              { at: 'clause:2', focus: ['bayesInlineSym'], provenance: { symbol: '\\mathrm{Prior}', meaning: 'disease prevalence', color: 'c2' } },
            ],
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(goodBayes.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
  } finally {
    goodBayes.cleanup();
  }
});

// ---------- 9. Unseen Domain: Enzyme Kinetics / Michaelis-Menten Binding Pocket ----------
test('9. Unseen domain (enzyme kinetics / Michaelis-Menten): pocket/enzyme kinds, \\mathrm{Vmax}/\\mathrm{Km} provenance, and binding pocket cutaway', () => {
  for (const kind of ['pocket', 'enzyme', 'molecule', 'diagram', 'mechanism']) {
    assert.ok(GEOMETRY_PART_KINDS.has(kind), `expected GEOMETRY_PART_KINDS to include ${kind}`);
  }

  const assets = {
    parts: {
      kineticsTable: { kind: 'table', box: { x: 180, y: 140, w: 1200, h: 680 } },
      enzymeDiagram: { kind: 'enzyme', box: { x: 180, y: 140, w: 1480, h: 720 } },
      bindingPocket: { kind: 'pocket', box: { x: 320, y: 200, w: 1120, h: 620 } },
      mmFormula: {
        kind: 'formula',
        box: { x: 240, y: 180, w: 1080, h: 200 },
        math: { x: 780, y: 280, tex: 'v = \\dfrac{\\mathrm{Vmax} \\cdot [\\mathrm{S}]}{\\mathrm{Km} + [\\mathrm{S}]}' },
      },
      mmWorked: {
        kind: 'worked',
        box: { x: 240, y: 420, w: 1080, h: 220 },
        math: { x: 780, y: 530, tex: 'v = \\dfrac{120 \\cdot 25}{15 + 25} = 75' },
      },
      mmColdWorked: {
        kind: 'worked',
        box: { x: 240, y: 420, w: 1080, h: 220 },
        formulaTex: 'v = \\dfrac{\\mathrm{Vmax} \\cdot [\\mathrm{S}]}{\\mathrm{Km} + [\\mathrm{S}]}',
        pluggedTex: 'v = \\dfrac{120 \\cdot 25}{15 + 25} = 75',
      },
    },
  };

  // 9a. Static kinetics table describing folding/docking/lowering activation energy -> static-table-causal-claim FAIL
  const badKineticsTable = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'mm-bad-table', title: 'Static kinetics table', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'The enzyme binding pocket folds and docks snugly around the substrate to lower activation energy so reaction velocity climbs until saturation dominates.',
          shows: [{ claim: 'Michaelis-Menten rate table', target: 'kineticsTable', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['kineticsTable'], focus: ['kineticsTable'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(badKineticsTable.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'static-table-causal-claim'));
  } finally {
    badKineticsTable.cleanup();
  }

  // 9b. Cold plugged Michaelis-Menten equation without formulaPart/provenance -> formula-provenance-missing FAIL
  const coldMm = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'mm-cold', title: 'Cold Michaelis-Menten', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Multiplying one hundred twenty by twenty-five and dividing by fifteen plus twenty-five gives seventy-five micromolar per second.',
          shows: [{ claim: 'worked rate', target: 'mmWorked', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['mmWorked'], focus: ['mmWorked'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(coldMm.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'formula-provenance-missing'));
  } finally {
    coldMm.cleanup();
  }

  // 9c. Part with formulaTex + pluggedTex still requires operand provenance subCues unless provided
  const texNoProv = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'mm-tex-noprov', title: 'MM formulaTex missing provenance', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Reaction velocity follows Michaelis-Menten kinetics [pause 0.7] and plugs one hundred twenty with twenty-five and fifteen.',
          shows: [{ claim: 'MM rate card', target: 'mmColdWorked', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['mmColdWorked'], focus: ['mmColdWorked'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(texNoProv.dir, { draft: true });
    assert.equal(res.ok, false);
    const f = res.fails.find((x) => x.rule === 'formula-provenance-missing');
    assert.ok(f && !f.msg.includes('symbolic formula recipe'), `formulaTex provides symbolic recipe: ${JSON.stringify(f)}`);
  } finally {
    texNoProv.cleanup();
  }

  // 9d. Full Michaelis-Menten episode with binding pocket cutaway + Vmax/Km provenance -> PASS final & Gate 6
  const goodMm = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'mm-good', title: 'Michaelis-Menten kinetics', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [
          {
            id: 's01.a',
            narration: 'Watch the enzyme molecule approach its substrate [pause 0.7] and cut inside the binding pocket as it folds and docks to lower activation energy.',
            shows: [
              { claim: 'whole enzyme and substrate setup', target: 'enzymeDiagram', at: 'clause:0' },
              { claim: 'binding pocket conformational cutaway', kind: 'cutaway', cutaway: true, target: 'bindingPocket', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['enzymeDiagram'], focus: ['enzymeDiagram'] },
              { at: 'clause:1', replace: { out: ['enzymeDiagram'], in: ['bindingPocket'], breathSec: 0.2 }, focus: ['bindingPocket'] },
            ],
          },
          {
            id: 's01.b',
            formulaPart: 'mmFormula',
            narration: 'Reaction velocity equals Vmax times substrate over Km plus substrate. [pause 0.7] Plug in Vmax one hundred twenty, our maximum turnover ceiling, [pause 0.7] and Km fifteen, our half-saturation constant, giving seventy-five.',
            shows: [
              { claim: 'symbolic Michaelis-Menten formula', target: 'mmFormula', at: 'clause:0' },
              { claim: 'plugged velocity calculation', target: 'mmWorked', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['mmFormula'], focus: ['mmFormula'] },
              { at: 'clause:1', reveal: ['mmWorked'], focus: ['mmWorked'], provenance: { symbol: '\\mathrm{Vmax}', meaning: 'maximum catalytic velocity', color: 'c1' } },
              { at: 'clause:2', focus: ['mmWorked'], provenance: { symbol: '\\mathrm{Km}', meaning: 'half-saturation substrate concentration', color: 'c2' } },
            ],
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    gate6: {
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    },
  });
  try {
    const finalRes = lintVideoEpisode(goodMm.dir, { draft: false });
    assert.equal(finalRes.ok, true, JSON.stringify(finalRes.fails));
    const g6Res = validateGate6Audit(goodMm.dir);
    assert.equal(g6Res.ok, true, JSON.stringify(g6Res.fails));
  } finally {
    goodMm.cleanup();
  }
});

// ---------- 10. assets.js-triggered mechanism-cutaway-present & Wave Cancellation ----------
test('10. assets.js-triggered mechanism-cutaway-present (S.eq, formulaTex/pluggedTex, S.focusNum, workedCalc, transform helpers) and wave cancellation kinds', () => {
  for (const kind of ['wave', 'signal', 'spectrum', 'field']) {
    assert.ok(GEOMETRY_PART_KINDS.has(kind), `expected GEOMETRY_PART_KINDS to include ${kind}`);
  }

  // Neutral episode.json with zero math/lookup keywords in narration or claims
  const makeNeutralEpisode = (withCutaway) => ({
    meta: { id: 'neutral-assets-trigger', title: 'Neutral narration episode', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Here we inspect the physical setup across two calm steps [pause 0.7] before checking the final visual display on stage.',
        shows: [
          { claim: 'initial setup display', target: 'waveCanvas', at: 'clause:0' },
          ...(withCutaway ? [{ claim: 'inside mechanism detail', kind: 'cutaway', cutaway: true, target: 'waveCanvas', at: 'clause:1' }] : []),
        ],
        subCues: [{ at: 'clause:0', solo: ['waveCanvas'], focus: ['waveCanvas'] }],
      }],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  });

  const assetVariants = [
    {
      label: 'S.eq',
      src: `globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          waveCanvas: { kind: 'signal', box: { x: 160, y: 140, w: 1480, h: 720 }, draw(S) { S.eq(900, 400, 'y = a + b'); } },
        },
      };`,
    },
    {
      label: 'formulaTex/pluggedTex',
      src: `globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          waveCanvas: { kind: 'signal', box: { x: 160, y: 140, w: 1480, h: 720 } },
          calcPart: { kind: 'worked', box: { x: 300, y: 300, w: 800, h: 200 }, formulaTex: 'y = a + b', pluggedTex: 'y = 2 + 3 = 5' },
        },
      };`,
    },
    {
      label: 'S.focusNum',
      src: `globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          waveCanvas: { kind: 'signal', box: { x: 160, y: 140, w: 1480, h: 720 }, draw(S) { S.focusNum(900, 400, 42.5, { c: 'c1' }); } },
        },
      };`,
    },
    {
      label: 'workedCalc',
      src: `function workedCalc(a, b) { return a + b; }
      globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          waveCanvas: { kind: 'signal', box: { x: 160, y: 140, w: 1480, h: 720 }, workedCalc },
        },
      };`,
    },
    {
      label: 'transform helper',
      src: `function michaelisMenten(sub, vmax, km) { return (vmax * sub) / (km + sub); }
      globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          waveCanvas: { kind: 'signal', box: { x: 160, y: 140, w: 1480, h: 720 }, draw() { return michaelisMenten(10, 80, 5); } },
        },
      };`,
    },
  ];

  for (const variant of assetVariants) {
    const epMissing = makeTempEpisode({ assetsSrc: variant.src, episode: makeNeutralEpisode(false) });
    try {
      const res = lintVideoEpisode(epMissing.dir, { draft: false });
      assert.equal(res.ok, false, `variant ${variant.label} without cutaway must fail at final`);
      const cutFail = res.fails.find((f) => f.rule === 'mechanism-cutaway-present');
      assert.ok(cutFail && cutFail.msg.includes('assets.js'), `variant ${variant.label} expected assets.js reason, got: ${JSON.stringify(res.fails)}`);
    } finally {
      epMissing.cleanup();
    }

    const epWithCutaway = makeTempEpisode({ assetsSrc: variant.src, episode: makeNeutralEpisode(true) });
    try {
      const res = lintVideoEpisode(epWithCutaway.dir, { draft: false });
      assert.equal(res.ok, true, `variant ${variant.label} with cutaway should pass, got: ${JSON.stringify(res.fails)}`);
    } finally {
      epWithCutaway.cleanup();
    }
  }

  // Comments mentioning S.eq / workedCalc must NOT falsely trigger mechanism-cutaway-present
  const commentOnly = makeTempEpisode({
    assetsSrc: `// Note: no S.eq() or workedCalc() used here\nglobalThis.__INK_VIDEO_ASSETS = { parts: { waveCanvas: { kind: 'signal', box: { x: 160, y: 140, w: 1480, h: 720 } } } };`,
    episode: makeNeutralEpisode(false),
  });
  try {
    const res = lintVideoEpisode(commentOnly.dir, { draft: false });
    assert.equal(res.ok, true, `comment-only assets.js must not trigger mechanism-cutaway-present: ${JSON.stringify(res.fails)}`);
  } finally {
    commentOnly.cleanup();
  }

  // Wave cancellation: static waveCard fails static-table-causal-claim; cutaway on waveSpectrum passes
  const waveAssets = {
    parts: {
      waveCard: { kind: 'card', box: { x: 240, y: 160, w: 1200, h: 640 } },
      waveSpectrum: { kind: 'spectrum', box: { x: 180, y: 140, w: 1520, h: 720 } },
    },
  };
  const badWave = makeTempEpisode({
    assets: waveAssets,
    episode: {
      meta: { id: 'wave-bad', title: 'Static wave card', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'When crest meets trough point by point, the two signals interfere destructively and cancel out wave amplitude completely.',
          shows: [{ claim: 'wave equation card', target: 'waveCard', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['waveCard'], focus: ['waveCard'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(badWave.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'static-table-causal-claim'));
  } finally {
    badWave.cleanup();
  }

  const goodWave = makeTempEpisode({
    assets: waveAssets,
    episode: {
      meta: { id: 'wave-good', title: 'Wave cancellation cutaway', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'When crest meets trough point by point, the two signals interfere destructively and cancel out wave amplitude completely.',
          shows: [{ claim: 'pointwise wave interference cancellation cutaway', kind: 'cutaway', cutaway: true, target: 'waveSpectrum', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['waveSpectrum'], focus: ['waveSpectrum'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(goodWave.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
  } finally {
    goodWave.cleanup();
  }
});

// ---------- 11. beat-visual-cramming ----------
test('11. beat-visual-cramming: flags >= 3 full-stage transitions (replace or retire+reveal) in one beat; passes clean sub-beats & lightweight tag swaps', () => {
  assert.equal(BEAT_PACING_BOUNDS.maxMajorTransitionsPerBeat, 2);

  const assets = {
    parts: {
      noisyWave: { kind: 'wave', box: { x: 140, y: 120, w: 1640, h: 780 } },
      fftFormula: {
        kind: 'formula',
        box: { x: 220, y: 160, w: 1480, h: 700 },
        math: { x: 960, y: 460, tex: '\\hat{f}(\\omega) = \\int f(t) e^{-i\\omega t}\\,dt' },
      },
      spectrumCutaway: { kind: 'spectrum', box: { x: 140, y: 120, w: 1640, h: 780 } },
      filteredWave: { kind: 'wave', box: { x: 140, y: 120, w: 1640, h: 780 } },
      tagLow: { kind: 'tag', box: { x: 300, y: 220, w: 280, h: 54 } },
      tagHigh: { kind: 'tag', box: { x: 300, y: 220, w: 280, h: 54 } },
      tagCut: { kind: 'tag', box: { x: 300, y: 220, w: 280, h: 54 } },
    },
  };

  // 11a. Negative: 3 full-stage replace transitions crammed into s01.b
  const crammedReplace = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'fourier-cram-replace', title: 'Crammed Fourier beat', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            narration: 'Start with a jittery sensor trace sampled cleanly in time [pause 0.7] showing fast high-frequency ripples riding over one slow wave.',
            shows: [{ claim: 'noisy time-domain wave', target: 'noisyWave', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', solo: ['noisyWave'], focus: ['noisyWave'] }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b',
            formulaPart: 'fftFormula',
            narration: 'The spectrum splits frequencies cleanly. [pause 0.7] Inside the frequency prism, spikes separate clearly, [pause 0.6] leaving one smooth signal.',
            shows: [
              { claim: 'Fourier recipe', target: 'fftFormula', at: 'clause:0' },
              { claim: 'spectrum cutaway separating high peak', kind: 'cutaway', cutaway: true, target: 'spectrumCutaway', at: 'clause:1' },
              { claim: 'clean filtered wave', target: 'filteredWave', at: 'clause:2' },
            ],
            subCues: [
              { at: 'clause:0', replace: { out: ['noisyWave'], in: ['fftFormula'], breathSec: 0.2 } },
              { at: 'clause:1', replace: { out: ['fftFormula'], in: ['spectrumCutaway'], breathSec: 0.2 } },
              { at: 'clause:2', replace: { out: ['spectrumCutaway'], in: ['filteredWave'], breathSec: 0.2 } },
            ],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const draftRes = lintVideoEpisode(crammedReplace.dir, { draft: true });
    assert.equal(draftRes.ok, false);
    assert.ok(draftRes.fails.some((f) => f.rule === 'beat-visual-cramming'), `expected beat-visual-cramming in draft: ${JSON.stringify(draftRes.fails)}`);

    const finalRes = lintVideoEpisode(crammedReplace.dir, { draft: false });
    assert.equal(finalRes.ok, false);
    assert.ok(finalRes.fails.some((f) => f.rule === 'beat-visual-cramming'), `expected beat-visual-cramming in final: ${JSON.stringify(finalRes.fails)}`);
  } finally {
    crammedReplace.cleanup();
  }

  // 11b. Negative: manual retire + reveal bypass across 3 transitions in one beat
  const crammedManual = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'fourier-cram-manual', title: 'Manual retire+reveal cram', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            narration: 'Start with a jittery sensor trace sampled cleanly in time [pause 0.7] showing fast high-frequency ripples riding over one slow wave.',
            shows: [{ claim: 'noisy wave', target: 'noisyWave', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', solo: ['noisyWave'] }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b',
            narration: 'First write the integral recipe cleanly. [pause 0.7] Second open the frequency prism cutaway to separate bands, [pause 0.7] and third return to the smoothed wave output.',
            shows: [
              { claim: 'formula', target: 'fftFormula', at: 'clause:0' },
              { claim: 'spectrum cutaway', kind: 'cutaway', cutaway: true, target: 'spectrumCutaway', at: 'clause:1' },
              { claim: 'filtered wave', target: 'filteredWave', at: 'clause:2' },
            ],
            subCues: [
              { at: 'clause:0', retire: ['noisyWave'] },
              { at: 'clause:0 + 0.3', reveal: ['fftFormula'] },
              { at: 'clause:1', retire: ['fftFormula'] },
              { at: 'clause:1 + 0.3', reveal: ['spectrumCutaway'] },
              { at: 'clause:2', retire: ['spectrumCutaway'] },
              { at: 'clause:2 + 0.3', reveal: ['filteredWave'] },
            ],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(crammedManual.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'beat-visual-cramming'), `expected beat-visual-cramming on manual retire+reveal: ${JSON.stringify(res.fails)}`);
  } finally {
    crammedManual.cleanup();
  }

  // 11c. Positive: split cleanly into dedicated sub-beats -> 0 fails, 0 warns
  const splitClean = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'fourier-split-clean', title: 'Well-paced Fourier beats', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            narration: 'Start with a jittery sensor trace sampled cleanly in time [pause 0.7] showing fast high-frequency ripples riding over one slow baseline oscillation.',
            shows: [{ claim: 'noisy wave', target: 'noisyWave', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', solo: ['noisyWave'], focus: ['noisyWave'] }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b1',
            formulaPart: 'fftFormula',
            narration: 'The Fourier transform gives one clean recipe [pause 0.7] measuring how strongly each candidate frequency component is present inside our recorded time signal.',
            shows: [{ claim: 'symbolic Fourier integral', target: 'fftFormula', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', replace: { out: ['noisyWave'], in: ['fftFormula'], breathSec: 0.3 } }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b2',
            narration: 'Inside the frequency spectrum cutaway, that fast chatter stands out as one tall isolated spike [pause 0.7] well away from our steady slow carrier wave.',
            shows: [{ claim: 'spectrum cutaway', kind: 'cutaway', cutaway: true, target: 'spectrumCutaway', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', replace: { out: ['fftFormula'], in: ['spectrumCutaway'], breathSec: 0.3 } }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.c',
            narration: 'Trim out that tall high-frequency spike above our threshold [pause 0.7] and the inverse wave lands cleanly on screen with every jittery fast ripple completely removed.',
            shows: [{ claim: 'filtered clean wave', target: 'filteredWave', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', replace: { out: ['spectrumCutaway'], in: ['filteredWave'], breathSec: 0.3 } }],
            result: true,
            holds: { leadSec: 0.3, postSec: 1.6 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(splitClean.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.length, 0, JSON.stringify(res.warns));
  } finally {
    splitClean.cleanup();
  }

  // 11d. Positive: lightweight tag/overlay swaps on persistent hero curve -> 0 fails, 0 warns
  const lightweightTags = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'fourier-tag-swaps', title: 'Lightweight tag swaps', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            narration: 'Keep the main signal wave steady on screen [pause 0.7] while swapping small frequency callouts from low band [pause 0.7] over to high noise.',
            shows: [
              { claim: 'persistent wave with low tag', target: 'noisyWave', at: 'clause:0' },
              { claim: 'low frequency tag', target: 'tagLow', at: 'clause:0' },
              { claim: 'high frequency tag', target: 'tagHigh', at: 'clause:1' },
              { claim: 'cutoff tag', target: 'tagCut', at: 'clause:2' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['noisyWave'], reveal: ['tagLow'] },
              { at: 'clause:1', replace: { out: ['tagLow'], in: ['tagHigh'], breathSec: 0.1 } },
              { at: 'clause:2', replace: { out: ['tagHigh'], in: ['tagCut'], breathSec: 0.1 } },
            ],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b',
            narration: 'Cut to the full frequency spectrum cutaway [pause 0.7] to verify directly that the high-frequency noise spike isolates cleanly beyond our chosen cutoff threshold.',
            shows: [{ claim: 'spectrum cutaway', kind: 'cutaway', cutaway: true, target: 'spectrumCutaway', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', replace: { out: ['noisyWave', 'tagCut'], in: ['spectrumCutaway'], breathSec: 0.2 } }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(lightweightTags.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.length, 0, JSON.stringify(res.warns));
  } finally {
    lightweightTags.cleanup();
  }
});

// ---------- 12. formula-beat-dwell ----------
test('12. formula-beat-dwell: catches rushed/mid-beat-overwritten formulas in draft & final; allows well-dwelled formulas and long-held strip overlays', () => {
  assert.equal(BEAT_PACING_BOUNDS.minFormulaSettledSec, 4.0);
  assert.equal(BEAT_PACING_BOUNDS.minFormulaTotalSettledSec, 3.5);

  const assets = {
    parts: {
      circuitDiagram: { kind: 'circuit', box: { x: 140, y: 120, w: 1640, h: 780 } },
      ohmFormula: {
        kind: 'formula',
        box: { x: 220, y: 160, w: 1480, h: 700 },
        math: { x: 960, y: 460, tex: 'I = \\dfrac{V}{R}' },
      },
      resistorCutaway: { kind: 'mechanism', box: { x: 140, y: 120, w: 1640, h: 780 } },
      currentCurve: { kind: 'curve', box: { x: 140, y: 120, w: 1640, h: 780 } },
      ohmStrip: {
        kind: 'formula',
        box: { x: 360, y: 120, w: 1200, h: 90 },
        math: { x: 960, y: 165, tex: 'I = \\dfrac{V}{R}' },
      },
    },
  };

  // 12a. Negative: formula card enters at clause:0 and is overwritten mid-beat (< 4.0s settled)
  const rushedFormulaEp = {
    meta: { id: 'ohm-rushed', title: 'Rushed Ohm formula', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      layout: 'solo',
      beats: [
        {
          id: 's01.a',
          narration: 'Here is a simple copper loop powered by one battery [pause 0.7] pushing steady current through a fixed ceramic resistor.',
          shows: [{ claim: 'circuit diagram', target: 'circuitDiagram', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['circuitDiagram'] }],
          holds: { leadSec: 0.3, postSec: 1.2 },
        },
        {
          id: 's01.b',
          formulaPart: 'ohmFormula',
          narration: 'Current equals voltage over resistance. [pause 0.5] Inside the narrow resistor lattice, voltage pushes electrons against collisions [pause 0.5] giving steady current.',
          shows: [
            { claim: 'Ohm formula', target: 'ohmFormula', at: 'clause:0' },
            { claim: 'resistor lattice cutaway', kind: 'cutaway', cutaway: true, target: 'resistorCutaway', at: 'clause:1' },
            { claim: 'current curve', target: 'currentCurve', at: 'clause:2' },
          ],
          subCues: [
            { at: 'clause:0', replace: { out: ['circuitDiagram'], in: ['ohmFormula'], breathSec: 0.2 } },
            { at: 'clause:1', replace: { out: ['ohmFormula'], in: ['resistorCutaway'], breathSec: 0.2 } },
            { at: 'clause:2', replace: { out: ['resistorCutaway'], in: ['currentCurve'], breathSec: 0.2 } },
          ],
          holds: { leadSec: 0.3, postSec: 1.2 },
        },
      ],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };
  const rushedFormula = makeTempEpisode({
    assets,
    episode: rushedFormulaEp,
    cues: {
      preset: 'calm-tutor',
      beatList: [
        {
          beatId: 's01.a',
          words: 19,
          spokenSec: 8.5,
          spokenWpm: 134,
          leadSec: 0.3,
          holdSec: 1.2,
          durSec: 10.7,
          clauses: [
            { index: 0, beatStartSec: 0, beatEndSec: 4.0 },
            { index: 1, beatStartSec: 4.7, beatEndSec: 9.2 },
          ],
          pauses: [{ index: 0, sec: 0.7, beatStartSec: 4.0, beatEndSec: 4.7 }],
        },
        {
          beatId: 's01.b',
          words: 21,
          spokenSec: 9.4,
          spokenWpm: 134,
          leadSec: 0.3,
          holdSec: 1.2,
          durSec: 11.9,
          clauses: [
            { index: 0, beatStartSec: 0, beatEndSec: 3.1 },
            { index: 1, beatStartSec: 3.6, beatEndSec: 8.5 },
            { index: 2, beatStartSec: 9.0, beatEndSec: 10.4 },
          ],
          pauses: [
            { index: 0, sec: 0.5, beatStartSec: 3.1, beatEndSec: 3.6 },
            { index: 1, sec: 0.5, beatStartSec: 8.5, beatEndSec: 9.0 },
          ],
        },
      ],
    },
  });
  try {
    const draftRes = lintVideoEpisode(rushedFormula.dir, { draft: true });
    assert.equal(draftRes.ok, false);
    assert.ok(draftRes.fails.some((f) => f.rule === 'formula-beat-dwell'), `expected formula-beat-dwell in draft: ${JSON.stringify(draftRes.fails)}`);

    const finalRes = lintVideoEpisode(rushedFormula.dir, { draft: false });
    assert.equal(finalRes.ok, false);
    assert.ok(finalRes.fails.some((f) => f.rule === 'formula-beat-dwell'), `expected formula-beat-dwell in final: ${JSON.stringify(finalRes.fails)}`);
  } finally {
    rushedFormula.cleanup();
  }

  // 12b. Negative: formula revealed late in final clause (< 3.5s total settled dwell)
  const lateFormula = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'ohm-late-formula', title: 'Late formula dwell', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          formulaPart: 'ohmFormula',
          narration: 'Look inside the resistor lattice where drifting electrons collide steadily with warm copper atoms [pause 0.7] giving current equals voltage over resistance.',
          shows: [
            { claim: 'resistor lattice cutaway', kind: 'cutaway', cutaway: true, target: 'resistorCutaway', at: 'clause:0' },
            { claim: 'Ohm formula', target: 'ohmFormula', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['resistorCutaway'] },
            { at: 'clause:1', replace: { out: ['resistorCutaway'], in: ['ohmFormula'], breathSec: 0.2 } },
          ],
          holds: { leadSec: 0.3, postSec: 1.2 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    cues: {
      preset: 'calm-tutor',
      beatList: [{
        beatId: 's01.a',
        words: 22,
        spokenSec: 9.8,
        spokenWpm: 135,
        leadSec: 0.3,
        holdSec: 1.2,
        durSec: 12.0,
        clauses: [
          { index: 0, beatStartSec: 0, beatEndSec: 6.8 },
          { index: 1, beatStartSec: 7.5, beatEndSec: 10.5 },
        ],
        pauses: [{ index: 0, sec: 0.7, beatStartSec: 6.8, beatEndSec: 7.5 }],
      }],
    },
  });
  try {
    const res = lintVideoEpisode(lateFormula.dir, { draft: false });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'formula-beat-dwell'), `expected formula-beat-dwell on short final formula: ${JSON.stringify(res.fails)}`);
  } finally {
    lateFormula.cleanup();
  }

  // 12c. Negative: formula has >= 4.0s dwell yet is overwritten mid-beat by 2 subsequent major states
  const overwrittenTwice = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'ohm-overwritten-twice', title: 'Formula overwritten twice', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          formulaPart: 'ohmFormula',
          narration: 'Current equals voltage divided by resistance, which captures how push and opposition balance across the circuit loop. [pause 0.7] Inside the resistor cutaway collisions slow charge drift [pause 0.7] and plot current against voltage cleanly.',
          shows: [
            { claim: 'Ohm formula', target: 'ohmFormula', at: 'clause:0' },
            { claim: 'resistor cutaway', kind: 'cutaway', cutaway: true, target: 'resistorCutaway', at: 'clause:1' },
            { claim: 'current curve', target: 'currentCurve', at: 'clause:2' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['ohmFormula'] },
            { at: 'clause:1', replace: { out: ['ohmFormula'], in: ['resistorCutaway'], breathSec: 0.2 } },
            { at: 'clause:2', replace: { out: ['resistorCutaway'], in: ['currentCurve'], breathSec: 0.2 } },
          ],
          holds: { leadSec: 0.3, postSec: 1.2 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    cues: {
      preset: 'calm-tutor',
      beatList: [{
        beatId: 's01.a',
        words: 35,
        spokenSec: 14.8,
        spokenWpm: 142,
        leadSec: 0.3,
        holdSec: 1.2,
        durSec: 17.7,
        clauses: [
          { index: 0, beatStartSec: 0, beatEndSec: 6.5 },
          { index: 1, beatStartSec: 7.2, beatEndSec: 12.2 },
          { index: 2, beatStartSec: 12.9, beatEndSec: 16.2 },
        ],
        pauses: [
          { index: 0, sec: 0.7, beatStartSec: 6.5, beatEndSec: 7.2 },
          { index: 1, sec: 0.7, beatStartSec: 12.2, beatEndSec: 12.9 },
        ],
      }],
    },
  });
  try {
    const res = lintVideoEpisode(overwrittenTwice.dir, { draft: false });
    assert.equal(res.ok, false);
    const f = res.fails.find((x) => x.rule === 'formula-beat-dwell');
    assert.ok(f && f.msg.includes('overwritten mid-beat by 2 subsequent'), `expected mid-beat 2-state overwrite fail, got: ${JSON.stringify(res.fails)}`);
  } finally {
    overwrittenTwice.cleanup();
  }

  // 12d. Positive: dedicated formula beat held to end + separate cutaway beat -> 0 fails, 0 warns
  const dedicatedFormula = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'ohm-dedicated-formula', title: 'Dedicated Ohm formula beat', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            formulaPart: 'ohmFormula',
            narration: 'Current equals voltage divided by resistance, [pause 0.7] linking the battery potential across our circuit with the total electrical opposition measured in ohms.',
            shows: [{ claim: 'Ohm formula', target: 'ohmFormula', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', solo: ['ohmFormula'] }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
          {
            id: 's01.b',
            narration: 'Cut inside the ceramic resistor lattice cutaway [pause 0.7] and watch drifting electrons scatter repeatedly against vibrating copper atoms to regulate overall current.',
            shows: [{ claim: 'resistor cutaway', kind: 'cutaway', cutaway: true, target: 'resistorCutaway', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', replace: { out: ['ohmFormula'], in: ['resistorCutaway'], breathSec: 0.3 } }],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(dedicatedFormula.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.length, 0, JSON.stringify(res.warns));
  } finally {
    dedicatedFormula.cleanup();
  }

  // 12e. Positive: slim formula strip revealed mid-beat alongside geometry cutaway and held >= 7s (Gate A s03.b1 pattern)
  const stripOverlay = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'ohm-strip-overlay', title: 'Long-held formula strip overlay', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          formulaPart: 'ohmStrip',
          narration: 'Step inside the copper resistor lattice where drifting charge bumps constantly against warm atoms [pause 0.7] so current equals voltage divided by resistance and stays proportional across the whole voltage sweep.',
          shows: [
            { claim: 'resistor cutaway', kind: 'cutaway', cutaway: true, target: 'resistorCutaway', at: 'clause:0' },
            { claim: 'Ohm formula strip', target: 'ohmStrip', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['resistorCutaway'] },
            { at: 'clause:1', reveal: ['ohmStrip'] },
          ],
          holds: { leadSec: 0.3, postSec: 1.2 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(stripOverlay.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.length, 0, JSON.stringify(res.warns));
  } finally {
    stripOverlay.cleanup();
  }
});

// ---------- 13. beat-state-dwell ----------
test('13. beat-state-dwell: catches skipped-before-enter frames, post-voice settling, and short holds.postSec; passes well-paced beats', () => {
  assert.equal(BEAT_PACING_BOUNDS.minStateSettledSec, 1.5);
  assert.equal(BEAT_PACING_BOUNDS.minPostHoldSec, 0.8);

  const assets = {
    parts: {
      slabPlot: { kind: 'plot', box: { x: 140, y: 120, w: 1640, h: 780 } },
      fluxCutaway: { kind: 'flow', box: { x: 140, y: 120, w: 1640, h: 780 } },
      steadyPlot: { kind: 'plot', box: { x: 140, y: 120, w: 1640, h: 780 } },
    },
  };

  // 13a. Negative: overlapping cue spacing retires fluxCutaway before its enter transition starts (skipped frames)
  const skippedFrames = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'flux-skipped', title: 'Overlapping transition timing', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Heat begins concentrated at the left face of the metal bar [pause 0.7] then diffuses across the whole length until temperatures equalize everywhere smoothly.',
          shows: [
            { claim: 'initial slab gradient', target: 'slabPlot', at: 'clause:0' },
            { claim: 'microscopic flux cutaway', kind: 'cutaway', cutaway: true, target: 'fluxCutaway', at: 'clause:0 + 0.2' },
            { claim: 'steady uniform slab', target: 'steadyPlot', at: 'clause:1' },
          ],
          subCues: [
            { at: 'start', solo: ['slabPlot'] },
            { at: 0.2, replace: { out: ['slabPlot'], in: ['fluxCutaway'], breathSec: 0.3 } },
            { at: 0.9, replace: { out: ['fluxCutaway'], in: ['steadyPlot'], breathSec: 0.3 } },
          ],
          holds: { leadSec: 0.3, postSec: 1.2 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(skippedFrames.dir, { draft: false });
    assert.equal(res.ok, false);
    const f = res.fails.find((x) => x.rule === 'beat-state-dwell' && x.msg.includes('retired before entering'));
    assert.ok(f, `expected retired-before-entering beat-state-dwell fail, got: ${JSON.stringify(res.fails)}`);
  } finally {
    skippedFrames.cleanup();
  }

  // 13b. Negative: late-clause replace settles after beat narration ends with < 1.5s dwell
  const postVoiceSettle = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'flux-post-voice', title: 'Late clause post-voice settle', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Watch fast collisions push heat across the left face inside our cutaway [pause 0.7] reaching steady state.',
          shows: [
            { claim: 'flux cutaway', kind: 'cutaway', cutaway: true, target: 'fluxCutaway', at: 'clause:0' },
            { claim: 'steady slab', target: 'steadyPlot', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['fluxCutaway'] },
            { at: 'clause:1', replace: { out: ['fluxCutaway'], in: ['steadyPlot'], breathSec: 0.3 } },
          ],
          holds: { leadSec: 0.3, postSec: 0.85 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    cues: {
      preset: 'calm-tutor',
      beatList: [{
        beatId: 's01.a',
        words: 17,
        spokenSec: 7.2,
        spokenWpm: 142,
        leadSec: 0.3,
        holdSec: 0.85,
        durSec: 9.05,
        clauses: [
          { index: 0, beatStartSec: 0, beatEndSec: 6.2 },
          { index: 1, beatStartSec: 6.9, beatEndSec: 7.9 },
        ],
        pauses: [{ index: 0, sec: 0.7, beatStartSec: 6.2, beatEndSec: 6.9 }],
      }],
    },
  });
  try {
    const res = lintVideoEpisode(postVoiceSettle.dir, { draft: false });
    assert.equal(res.ok, false);
    const f = res.fails.find((x) => x.rule === 'beat-state-dwell' && x.msg.includes('after beat narration ends'));
    assert.ok(f, `expected post-voice settle fail, got: ${JSON.stringify(res.fails)}`);
  } finally {
    postVoiceSettle.cleanup();
  }

  // 13c. Negative: explicit holds.postSec < 0.80s on narrated calm-tutor beat
  const shortHold = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'flux-short-hold', title: 'Short postSec hold', angles: fullAngles('s01.a') },
      audio: { preset: 'calm-tutor', rate: 0.92 },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Heat begins concentrated at the left face of the metal bar [pause 0.7] and spreads steadily rightward toward uniform temperature.',
          shows: [{ claim: 'flux cutaway', kind: 'cutaway', cutaway: true, target: 'fluxCutaway', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['fluxCutaway'] }],
          holds: { leadSec: 0.3, postSec: 0.4 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(shortHold.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'beat-state-dwell' && f.field.endsWith('.holds.postSec')), `expected holds.postSec fail, got: ${JSON.stringify(res.fails)}`);
  } finally {
    shortHold.cleanup();
  }

  // 13d. Positive: well-paced transitions (>= 3s settled dwell, holds 0.3 / 1.2) -> 0 fails, 0 warns
  const wellPaced = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'flux-well-paced', title: 'Well-paced diffusion', angles: fullAngles('s01.a') },
      audio: { preset: 'calm-tutor', rate: 0.92 },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Heat starts packed against the left edge [pause 0.7] while molecular collisions inside our flux cutaway carry energy rightward until the entire bar settles at one uniform temperature.',
          shows: [
            { claim: 'initial slab gradient', target: 'slabPlot', at: 'clause:0' },
            { claim: 'flux cutaway', kind: 'cutaway', cutaway: true, target: 'fluxCutaway', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['slabPlot'] },
            { at: 'clause:1', replace: { out: ['slabPlot'], in: ['fluxCutaway'], breathSec: 0.3 } },
          ],
          holds: { leadSec: 0.3, postSec: 1.2 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(wellPaced.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.length, 0, JSON.stringify(res.warns));
  } finally {
    wellPaced.cleanup();
  }
});

// ---------- 14. captions.vtt pronounce leak detection (W4c) ----------
test('14. captions.vtt pronounce leak detection: allows authored plain-word usage, substrings, VTT headers/NOTE, and {number} interpolation while catching true excess/builtin leaks', () => {
  const assets = {
    parts: {
      heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } },
    },
  };
  const makeEp = (pronounce, narration) => ({
    meta: { id: 'vtt-pronounce-test', title: 'VTT pronounce test', angles: fullAngles('s01.a') },
    pronounce,
    scenes: [{
      id: 's01',
      layout: 'solo',
      beats: [{
        id: 's01.a',
        narration,
        shows: [{ claim: 'plot display', target: 'heroPlot', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', solo: ['heroPlot'] }],
        holds: { leadSec: 0.3, postSec: 1.2 },
      }],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  });

  // 14a. Plain-word authored narration matching pronounce values -> PASS (zero false positives)
  const plainAuthoredText = 'Set learning rate eta to zero point two, update theta alongside x bar, and read the probability of positive given sick carefully.';
  const epPlainAuthored = makeTempEpisode({
    assets,
    episode: makeEp(
      { 'η': 'eta', 'θ': 'theta', 'x̄': 'x bar', 'P(+|sick)': 'probability of positive given sick' },
      plainAuthoredText,
    ),
    vtt: `WEBVTT\n\n1\n00:00:00.300 --> 00:00:08.500\n${plainAuthoredText}\n`,
  });
  try {
    const res = lintVideoEpisode(epPlainAuthored.dir, { draft: false });
    assert.equal(res.ok, true, `plain authored pronounce words must not false-fail: ${JSON.stringify(res.fails)}`);
  } finally {
    epPlainAuthored.cleanup();
  }

  // 14b. Substring collisions ("eta" in "detail"/"beta", "mu" in "formula", "pi" in "picture"/"spike") + VTT header/NOTE -> PASS
  const substringNarr = 'Notice every beta detail in our formula [pause 0.7] as we inspect the clear picture around each tall spike on screen.';
  const epSubstrings = makeTempEpisode({
    assets,
    episode: makeEp({ 'η': 'eta', 'μ': 'mu', 'π': 'pi' }, substringNarr),
    vtt: 'WEBVTT\n\nNOTE eta mu pi\n\n1\n00:00:00.300 --> 00:00:07.000\nNotice every beta detail in our formula as we inspect the clear picture around each tall spike on screen.\n',
  });
  try {
    const res = lintVideoEpisode(epSubstrings.dir, { draft: false });
    assert.equal(res.ok, true, `substrings and NOTE headers must not trigger pronounce leaks: ${JSON.stringify(res.fails)}`);
  } finally {
    epSubstrings.cleanup();
  }

  // 14c. {number.placeholder} interpolation matching a pronounce value -> PASS
  const epPlaceholder = makeTempEpisode({
    assets,
    numbers: { label: { rateName: 'eta' } },
    episode: makeEp(
      { 'η': 'eta' },
      'Adjust step size {label.rateName} slowly across the loss curve [pause 0.7] until every parameter update settles calmly.',
    ),
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:06.800\nAdjust step size eta slowly across the loss curve until every parameter update settles calmly.\n',
  });
  try {
    const res = lintVideoEpisode(epPlaceholder.dir, { draft: false });
    assert.equal(res.ok, true, `interpolated placeholder matching pronounce value must pass: ${JSON.stringify(res.fails)}`);
  } finally {
    epPlaceholder.cleanup();
  }

  // 14d. True leak caught: authored symbol replaced in VTT (including multi-line cue wrapping "x\nbar") -> FAIL
  const epTrueLeak = makeTempEpisode({
    assets,
    episode: makeEp(
      { 'η': 'eta', 'x̄': 'x bar' },
      'Step along parameter η smoothly [pause 0.7] around sample center x̄ as we trace the curve.',
    ),
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:06.500\nStep along parameter eta smoothly around sample center x\nbar as we trace the curve.\n',
  });
  try {
    const res = lintVideoEpisode(epTrueLeak.dir, { draft: false });
    assert.equal(res.ok, false);
    const leaks = res.fails.filter((f) => f.rule === 'vtt-pronounce-leak');
    assert.equal(leaks.length, 2, `expected 2 pronounce leak fails, got: ${JSON.stringify(res.fails)}`);
    assert.ok(leaks.some((f) => f.msg.includes('"eta"')));
    assert.ok(leaks.some((f) => f.msg.includes('"x bar"')));
  } finally {
    epTrueLeak.cleanup();
  }

  // 14e. Mixed authored + leaked count: 1 authored "eta" + 1 symbol "η" -> clean VTT passes, 2x "eta" in VTT fails
  const mixedNarr = 'First name eta clearly [pause 0.7] then write symbol η cleanly beside our plotted curve.';
  const epMixedClean = makeTempEpisode({
    assets,
    episode: makeEp({ 'η': 'eta' }, mixedNarr),
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:06.500\nFirst name eta clearly then write symbol η cleanly beside our plotted curve.\n',
  });
  const epMixedLeaked = makeTempEpisode({
    assets,
    episode: makeEp({ 'η': 'eta' }, mixedNarr),
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:06.500\nFirst name eta clearly then write symbol eta cleanly beside our plotted curve.\n',
  });
  try {
    assert.equal(lintVideoEpisode(epMixedClean.dir, { draft: false }).ok, true);
    const leakRes = lintVideoEpisode(epMixedLeaked.dir, { draft: false });
    assert.equal(leakRes.ok, false);
    assert.ok(leakRes.fails.some((f) => f.rule === 'vtt-pronounce-leak' && /2 in VTT vs 1 authored/.test(f.msg)));
  } finally {
    epMixedClean.cleanup();
    epMixedLeaked.cleanup();
  }

  // 14f. BUILTIN_PHONETIC_LEAKS + deduplication with episode.pronounce + [pause] tag still caught
  const epBuiltinDedup = makeTempEpisode({
    assets,
    episode: makeEp(
      { ReLU: 'rel-loo' },
      'Feed positive inputs through ReLU cleanly [pause 0.7] so the ramp stays active across the domain.',
    ),
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:05.000\nFeed positive inputs through rel-loo cleanly [pause 0.7] so the ramp stays active.\n',
  });
  const epBuiltinOnly = makeTempEpisode({
    assets,
    episode: makeEp({}, 'Feed positive inputs through ReLU cleanly [pause 0.7] so the ramp stays active across the domain.'),
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:05.000\nFeed positive inputs through rel-loo cleanly so the ramp stays active.\n',
  });
  try {
    const dedupRes = lintVideoEpisode(epBuiltinDedup.dir, { draft: false });
    assert.equal(dedupRes.ok, false);
    assert.equal(dedupRes.fails.filter((f) => f.field === 'captions.vtt' && /rel-loo/i.test(f.msg)).length, 1, 'rel-loo must be reported once, not duplicated');
    assert.ok(dedupRes.fails.some((f) => f.field === 'captions.vtt' && /\[pause/.test(f.msg)));

    const builtinRes = lintVideoEpisode(epBuiltinOnly.dir, { draft: false });
    assert.equal(builtinRes.ok, false);
    assert.ok(builtinRes.fails.some((f) => f.field === 'captions.vtt' && /rel-loo/.test(f.msg)));
  } finally {
    epBuiltinDedup.cleanup();
    epBuiltinOnly.cleanup();
  }

  // 14g. extractVttCueText preserves math < / > inequalities while stripping WebVTT cue tags
  const extracted = extractVttCueText('WEBVTT\n\nNOTE ignore eta\n\n1\n00:00:01.000 --> 00:00:03.500\n<v Speaker>Check <i>x</i> & a < b and c > d cleanly.</v>\n');
  assert.equal(extracted, 'Check x & a < b and c > d cleanly.');
  assert.equal(countPhraseTokenMatches(extracted, 'eta'), 0);
  assert.equal(countPhraseTokenMatches(extracted, 'x'), 1);
});

// ---------- 15. Text-mode visual & video lint formatting + generalized regexes (W4c) ----------
test('15. Text-mode visual & video lint formatting (zero "undefined") and generalized regexes', () => {
  // 15a. formatVisualLintLines on tools/lint.mjs shaped fails & warns (no .detail, embedded | fix:)
  const lintJsRes = {
    pass: false,
    checks: { graphicFill: 0.48 },
    fails: [{
      check: 'minFont',
      at: '1.20',
      msg: 'minFont at t=1.20: label "eta" is 28 px (< 34 px by 6 px) | fix: increase size by 6 px to >= 34 px',
      fix: 'increase size by 6 px to >= 34 px',
    }],
    warns: [{
      check: 'graphicFill',
      at: '0.00',
      msg: 'graphicFill at t=0.00: 0.48 below 0.55 target | fix: expand figure bounds',
      fix: 'expand figure bounds',
    }],
  };
  const visLines = formatVisualLintLines(lintJsRes, 'out/stage.html');
  const joinedVis = visLines.join('\n');
  assert.ok(!/\bundefined\b/i.test(joinedVis), `must never contain undefined: ${joinedVis}`);
  assert.equal(visLines[0], 'FAIL visual lint out/stage.html (fails=1, warns=1 graphicFill=0.48)');
  assert.equal(visLines[1], 'FAIL minFont | minFont at t=1.20: label "eta" is 28 px (< 34 px by 6 px) | fix: increase size by 6 px to >= 34 px');
  assert.equal(visLines[2], 'WARN graphicFill | graphicFill at t=0.00: 0.48 below 0.55 target | fix: expand figure bounds');

  // 15b. formatVisualLintLines on skipped/null (text/draft mode), missing fix, legacy detail, and passing result
  assert.deepEqual(
    formatVisualLintLines(null, 'out/stage.html'),
    ['SKIP visual lint out/stage.html (skipped or unavailable in text/draft mode)'],
  );
  const edgeLines = formatVisualLintLines({
    pass: false,
    fails: [{ check: 'zOcclusion', detail: 'cover overlaps strike by 40%' }, { check: 'motion', at: '2.00' }],
    warns: [],
  });
  assert.ok(!/\bundefined\b/i.test(edgeLines.join('\n')));
  assert.equal(edgeLines[1], 'FAIL zOcclusion | cover overlaps strike by 40%');
  assert.equal(edgeLines[2], 'FAIL motion | at t=2.00');
  assert.deepEqual(
    formatVisualLintLines({ pass: true, checks: { graphicFill: 0.62 }, fails: [], warns: [] }, 'out/stage.html'),
    ['OK   visual lint out/stage.html (fails=0, warns=0 graphicFill=0.62)'],
  );

  // 15c. formatVideoLintLines preserves OK format, handles visual attachments, missing fields, and null
  assert.deepEqual(formatVideoLintLines({ ok: true, id: 'demo-ep', fails: [], warns: [] }), ['OK   demo-ep (0 warns)']);
  assert.deepEqual(formatVideoLintLines(null), ['FAIL lint | empty or invalid lint result']);
  const combinedLines = formatVideoLintLines({
    ok: false,
    id: 'demo-ep',
    fails: [{ field: 'meta.title', msg: 'missing title' }],
    warns: [{ check: 'calmPacing', msg: 'slightly fast | fix: use --rate 0.92', fix: 'use --rate 0.92' }],
    visual: lintJsRes,
    visualLabel: 'out/stage.html',
  });
  const combinedText = combinedLines.join('\n');
  assert.ok(!/\bundefined\b/i.test(combinedText), `combined lint text must not contain undefined: ${combinedText}`);
  assert.ok(combinedLines.includes('WARN calmPacing | slightly fast | fix: use --rate 0.92'));
  assert.ok(combinedLines.includes('FAIL meta.title | missing title'));
  assert.ok(combinedLines.includes('FAIL visual lint out/stage.html (fails=1, warns=1 graphicFill=0.48)'));

  // 15d. Generalized symbolic starred symbols (z^*, \theta^*) & lookup tables (f-table)
  const assets = {
    parts: {
      fTable: { kind: 'table', box: { x: 180, y: 140, w: 1200, h: 680 } },
      zWorked: {
        kind: 'worked',
        box: { x: 240, y: 260, w: 1100, h: 280 },
        math: { x: 790, y: 400, tex: '\\mathrm{ME} = z^* \\cdot \\mathrm{SE} = 1.96 \\cdot 2.50 = 4.90' },
      },
      thetaWorked: {
        kind: 'worked',
        box: { x: 240, y: 260, w: 1100, h: 280 },
        math: { x: 790, y: 400, tex: '\\mathrm{Loss} = \\theta^* - \\eta g = 3.00 - 0.20 \\cdot 1.50 = 2.70' },
      },
      curveCutaway: { kind: 'curve', box: { x: 180, y: 160, w: 1480, h: 700 } },
    },
  };
  // z^* and \theta^* inline symbolic recipes recognized when 2 provenance cues are supplied
  for (const [partId, symA, symB] of [
    ['zWorked', 'z^*', '\\mathrm{SE}'],
    ['thetaWorked', '\\theta^*', 'g'],
  ]) {
    const epStar = makeTempEpisode({
      assets,
      episode: {
        meta: { id: `star-${partId}`, title: 'Starred symbolic recipe', angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          layout: 'solo',
          beats: [
            {
              id: 's01.a',
              narration: 'First inspect the active geometry curve cleanly [pause 0.7] to ground how our critical reference point shifts the output.',
              shows: [{ claim: 'geometry cutaway', kind: 'cutaway', cutaway: true, target: 'curveCutaway', at: 'clause:0' }],
              subCues: [{ at: 'clause:0', solo: ['curveCutaway'] }],
              holds: { leadSec: 0.3, postSec: 1.2 },
            },
            {
              id: 's01.b',
              narration: 'Now compute our worked estimate from the starred symbolic recipe [pause 0.7] plugging the first critical reference [pause 0.7] alongside the second operand cleanly.',
              shows: [{ claim: 'worked calculation', target: partId, at: 'clause:0' }],
              subCues: [
                { at: 'clause:0', replace: { out: ['curveCutaway'], in: [partId], breathSec: 0.3 }, provenance: { symbol: symA, meaning: 'critical or optimal reference', color: 'c1' } },
                { at: 'clause:1', focus: [partId], provenance: { symbol: symB, meaning: 'second operand', color: 'c2' } },
              ],
              holds: { leadSec: 0.3, postSec: 1.2 },
            },
          ],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(epStar.dir, { draft: false });
      assert.equal(res.ok, true, `expected ${partId} starred recipe to pass, got: ${JSON.stringify(res.fails)}`);
    } finally {
      epStar.cleanup();
    }
  }

  // Generalized f-table lookup trigger requires cutaway
  const epFTable = makeTempEpisode({
    assets: { parts: { fGrid: { kind: 'plot', box: { x: 180, y: 140, w: 1200, h: 680 } } } },
    episode: {
      meta: { id: 'f-table-no-cut', title: 'F-table without cutaway', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Do not read an F-table blindly without checking the tail ratio directly on the density curve.',
          shows: [{ claim: 'F distribution view', target: 'fGrid', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['fGrid'] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(epFTable.dir, { draft: false });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.rule === 'mechanism-cutaway-present'));
  } finally {
    epFTable.cleanup();
  }
});

// ---------- 16. W5 breath pause tags & hold contract sync ----------
test('16. W5 breath pauses ([pause breath], [pause 1.5]..[pause 2.0], [pause short]) parse, bind pause:i cues, and cite 1.50/1.70s holds', () => {
  const assets = {
    parts: {
      membranePlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } },
      fluxOverlay: { kind: 'tag', box: { x: 640, y: 200, w: 280, h: 60 } },
    },
  };

  // Valid breath/short pause bindings and [pause 1.5]..[pause 2.0] tags
  const validBreath = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'osmosis-breath', title: 'Osmotic breath pauses', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Water molecules move steadily across the selective membrane [pause short] toward higher solute density [pause breath] raising hydrostatic column height until crossing rates match cleanly [pause 1.5] at balance.',
          shows: [
            { claim: 'membrane plot', target: 'membranePlot', at: 'clause:0' },
            { claim: 'flux balance tag', target: 'fluxOverlay', at: 'pause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['membranePlot'] },
            { at: 'pause:1', reveal: ['fluxOverlay'] },
            { at: 'pause:2:end', focus: ['membranePlot'] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(validBreath.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.length, 0, JSON.stringify(res.warns));
  } finally {
    validBreath.cleanup();
  }

  // Out-of-range pause:3 reference & raw [pause breath] leak into captions.vtt + short holds.postSec citing 1.50s / 1.70s
  const badBreath = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'osmosis-bad-breath', title: 'Bad breath pause', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Water molecules drift across a thin selective membrane [pause breath] toward higher dissolved solute density cleanly across the pore.',
          shows: [{ claim: 'membrane plot', target: 'membranePlot', at: 'pause:3' }],
          subCues: [{ at: 'clause:0', solo: ['membranePlot'] }],
          holds: { leadSec: 0.3, postSec: 0.4 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:08.000\nWater molecules drift across a thin selective membrane [pause breath] toward higher dissolved solute density.\n',
  });
  try {
    const res = lintVideoEpisode(badBreath.dir, { draft: false });
    assert.equal(res.ok, false);
    assert.ok(res.fails.some((f) => f.field.includes('shows[0].at') && /only 1 \[pause X\]/.test(f.msg)));
    assert.ok(res.fails.some((f) => f.field === 'captions.vtt' && /\[pause/.test(f.msg)));
    const holdFail = res.fails.find((f) => f.rule === 'beat-state-dwell' && f.field.endsWith('.holds.postSec'));
    assert.ok(holdFail && holdFail.msg.includes('1.50s') && holdFail.msg.includes('1.70s'), `expected 1.50s/1.70s in hold fail: ${JSON.stringify(holdFail)}`);
  } finally {
    badBreath.cleanup();
  }
});

// ---------- 17. W6 Pre-TTS estDurSec in --draft JSON & formatted text ----------
test('17. W6 pre-TTS estDurSec: computes total & per-beat estDurSec across pauses, holds, overrides, profile target WPM, and --draft text/JSON output', () => {
  const assets = {
    parts: {
      osmosisPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } },
    },
  };
  const episode = {
    meta: { id: 'osmosis-est', title: 'Osmotic pressure balance', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      layout: 'solo',
      beats: [
        {
          id: 's01.a',
          // 27 words after {sample.radius} interpolation @ 135 WPM = 12.0s + 0.7s pause + 0.30 lead + 1.50 hold = 14.5s
          narration: 'Water molecules drift across a thin selective membrane [pause 0.7] carrying solvent steadily toward solute concentration equal to {sample.radius} millimolar while larger dissolved ions stay safely blocked outside today.',
          shows: [{ claim: 'osmosis plot', target: 'osmosisPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['osmosisPlot'] }],
        },
        {
          id: 's01.b',
          result: true,
          // 27 words @ 135 WPM = 12.0s + 1.7s [pause breath] + 0.30 lead + 1.70 resultHold = 15.7s
          narration: 'Notice how net solvent influx slows smoothly [pause breath] until rising fluid column pressure balances concentration push exactly at steady osmotic equilibrium inside the vertical glass tube chamber now.',
          shows: [{ claim: 'equilibrium height', target: 'osmosisPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['osmosisPlot'] }],
        },
        {
          id: 's01.c',
          stop: 'predict',
          // 21 words @ 135 WPM = 9.3333..s (9.33) + 1.5s pause + 0.30 lead + 5.50 predictHold = 16.6333..s (16.63)
          narration: 'Before doubling external salt solute concentration outside [pause 1.5] predict whether equilibrium column height rises drops or stays completely unchanged right away here.',
          shows: [{ claim: 'predict height', target: 'osmosisPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['osmosisPlot'] }],
        },
        {
          id: 's01.d',
          stop: 'compute',
          // 20 words @ 135 WPM = 8.8888..s (8.89) + 0.7s [pause short] + 0.30 lead + 6.50 computeHold = 16.3888..s (16.39)
          narration: 'Compute the new balancing pressure head directly [pause short] using our doubled concentration difference across the semipermeable membrane wall surface right now.',
          shows: [{ claim: 'compute pressure head', target: 'osmosisPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['osmosisPlot'] }],
        },
        {
          id: 's01.e',
          // 27 words @ 135 WPM = 12.0s + 2.0s pause + 0.25 explicit lead + 2.00 explicit post = 16.25s
          narration: 'Raising dissolved solute count reduces free solvent escapes [pause 2.0] forcing hydrostatic column pressure twice as high to restore equal crossing rates across every open pore along the barrier.',
          shows: [{ claim: 'doubled equilibrium pressure', target: 'osmosisPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['osmosisPlot'] }],
          holds: { leadSec: 0.25, postSec: 2.0 },
        },
      ],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };
  const numbers = { sample: { radius: 4 } };

  const ep = makeTempEpisode({ assets, episode, numbers });
  try {
    const draftRes = lintVideoEpisode(ep.dir, { draft: true });
    assert.equal(draftRes.ok, true, JSON.stringify(draftRes.fails));
    assert.equal(draftRes.warns.length, 0, JSON.stringify(draftRes.warns));
    assert.equal(draftRes.estPreset, 'calm-tutor');
    assert.equal(draftRes.estTargetWpm, 135);
    assert.equal(draftRes.estDurSec, 79.47);
    assert.equal(draftRes.beatEstDurSec.length, 5);

    assert.deepEqual(draftRes.beatEstDurSec[0], {
      beatId: 's01.a',
      sceneId: 's01',
      words: 27,
      spokenSec: 12,
      pauseSec: 0.7,
      leadSec: 0.3,
      holdSec: 1.5,
      estDurSec: 14.5,
    });
    assert.deepEqual(draftRes.beatEstDurSec[1], {
      beatId: 's01.b',
      sceneId: 's01',
      words: 27,
      spokenSec: 12,
      pauseSec: 1.7,
      leadSec: 0.3,
      holdSec: 1.7,
      estDurSec: 15.7,
    });
    assert.deepEqual(draftRes.beatEstDurSec[2], {
      beatId: 's01.c',
      sceneId: 's01',
      words: 21,
      spokenSec: 9.33,
      pauseSec: 1.5,
      leadSec: 0.3,
      holdSec: 5.5,
      estDurSec: 16.63,
    });
    assert.deepEqual(draftRes.beatEstDurSec[3], {
      beatId: 's01.d',
      sceneId: 's01',
      words: 20,
      spokenSec: 8.89,
      pauseSec: 0.7,
      leadSec: 0.3,
      holdSec: 6.5,
      estDurSec: 16.39,
    });
    assert.deepEqual(draftRes.beatEstDurSec[4], {
      beatId: 's01.e',
      sceneId: 's01',
      words: 27,
      spokenSec: 12,
      pauseSec: 2,
      leadSec: 0.25,
      holdSec: 2,
      estDurSec: 16.25,
    });

    // Formatted --draft text output includes crisp total & per-beat estDurSec without breaking OK line
    const lines = formatVideoLintLines(draftRes);
    const text = lines.join('\n');
    assert.ok(!/\bundefined\b/i.test(text), `must not print undefined: ${text}`);
    assert.equal(lines[0], 'OK   osmosis-est (0 warns)');
    assert.equal(
      lines[1],
      'EST  estDurSec=79.5s (135 WPM, calm-tutor) | s01.a=14.5s, s01.b=15.7s, s01.c=16.6s, s01.d=16.4s, s01.e=16.3s',
    );

    // runVideoLint --draft --json emits estDurSec + beatEstDurSec
    const logs = [];
    const origLog = console.log;
    let jsonExit;
    try {
      console.log = (msg) => logs.push(String(msg));
      jsonExit = runVideoLint(ep.dir, { draft: true, json: true });
    } finally {
      console.log = origLog;
    }
    assert.equal(jsonExit, 0);
    const parsedJson = JSON.parse(logs.join('\n'));
    assert.equal(parsedJson.estDurSec, 79.47);
    assert.equal(parsedJson.beatEstDurSec.length, 5);

    // Profile-derived targetWpm override and single-beat helper + standard-clip preset
    const slowRes = lintVideoEpisode(ep.dir, { draft: true, profile: { wpmTarget: 120 } });
    assert.equal(slowRes.estTargetWpm, 120);
    assert.equal(slowRes.beatEstDurSec[0].spokenSec, 13.5);
    assert.equal(slowRes.beatEstDurSec[0].estDurSec, 16);

    const stdEst = estimateEpisodeDuration({
      audio: { preset: 'standard-clip' },
      scenes: [{ id: 's01', beats: [episode.scenes[0].beats[0]] }],
    }, { numbers });
    assert.equal(stdEst.preset, 'standard-clip');
    assert.equal(stdEst.targetWpm, 155);
    assert.equal(stdEst.beats[0].leadSec, 0.35);
    assert.equal(stdEst.beats[0].holdSec, 0.65);

    const singleBeatEst = estimateBeatDuration({
      id: 's02.a',
      narration: 'Silence only [pause breath]',
    });
    assert.equal(singleBeatEst.words, 2);
    assert.equal(singleBeatEst.pauseSec, 1.7);
    assert.equal(singleBeatEst.estDurSec, 4.39);
  } finally {
    ep.cleanup();
  }
});

// ---------- 18. W6 --help usage flags ----------
test('18. W6 --help usage documents --visual, --look, --pal alongside --draft, --json, --scene, --check-gate6', () => {
  for (const flag of ['--visual', '--look', '--pal', '--draft', '--json', '--scene', '--check-gate6']) {
    assert.ok(VIDEO_LINT_USAGE.includes(flag), `VIDEO_LINT_USAGE missing ${flag}: ${VIDEO_LINT_USAGE}`);
  }

  const origLog = console.log;
  const helpLogs = [];
  let helpExit;
  let missingExit;
  try {
    console.log = (msg) => helpLogs.push(String(msg));
    helpExit = runVideoLint(null, { help: true });
    missingExit = runVideoLint('', {});
  } finally {
    console.log = origLog;
  }
  assert.equal(helpExit, 0);
  assert.equal(missingExit, 1);
  assert.equal(helpLogs.length, 2);
  for (const out of helpLogs) {
    for (const flag of ['--visual', '--look', '--pal', '--draft', '--json', '--scene']) {
      assert.ok(out.includes(flag), `runVideoLint help output missing ${flag}: ${out}`);
    }
  }

  const cliHelp = execFileSync(process.execPath, ['cli/video-lint.mjs', '--help'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  for (const flag of ['--visual', '--look', '--pal', '--draft', '--json', '--scene']) {
    assert.ok(cliHelp.includes(flag), `CLI --help missing ${flag}: ${cliHelp}`);
  }
});

// ---------- 19. Team 2 W2 Attention Choreography (partId:subKey, @tag, spotlight, release) ----------
test('19. W2 attention choreography: accepts partId:subKey, @tag, spotlight (zoom: true | partId | "wide", dim), and release: true while rejecting bad targets', () => {
  assert.deepEqual(parseFocusTarget('eq'), { raw: 'eq', kind: 'part', partId: 'eq', subKey: null, tag: null });
  assert.deepEqual(parseFocusTarget('eq:num'), { raw: 'eq:num', kind: 'scoped', partId: 'eq', subKey: 'num', tag: null });
  assert.deepEqual(parseFocusTarget('@tp'), { raw: '@tp', kind: 'tag', partId: null, subKey: '@tp', tag: '@tp' });
  assert.equal(parseFocusTarget('eq:').kind, 'invalid');
  assert.equal(parseFocusTarget(':num').kind, 'invalid');
  assert.equal(parseFocusTarget('@').kind, 'invalid');

  const assets = {
    parts: {
      eq: { kind: 'equation', box: { x: 120, y: 180, w: 620, h: 240 }, math: '\\dfrac{\\focus{num}{9}}{\\focus{den}{59}}' },
      dots: { kind: 'dots', box: { x: 840, y: 180, w: 780, h: 480 } },
      bars: { kind: 'bars', box: { x: 200, y: 520, w: 640, h: 320 } },
    },
  };

  const fullAngles = (id) => ({ logical: [id], mathematical: [id], visual: [id], geometrical: [id] });
  const good = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'w2-attention-ok', title: 'Attention choreography sync', prereqKnows: 2, angles: fullAngles('s01.a') },
      audio: { preset: 'calm-tutor', rate: 0.87 },
      scenes: [{
        id: 's01',
        initialParts: ['eq', 'dots'],
        beats: [
          {
            id: 's01.a',
            narration: 'Look closely at the true positives in our fraction numerator right now [pause 0.7] then notice how false alarms separate across the dot grid [pause 0.7] before pulling back wide.',
            shows: [{ claim: 'highlight true and false positives across twins', kind: 'cutaway', cutaway: true, target: 'dots', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', focus: ['eq:num', '@tp'] },
              { at: 'clause:1', spotlight: { targets: ['dots:fp', '@fp'], zoom: true, dim: 0.4 } },
              { at: 'clause:2', release: true },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.b',
            narration: 'Now zoom directly onto the dot grid false alarms [pause 0.7] compare back to our tagged positives at wide view [pause 0.7] and release every dim.',
            shows: [{ claim: 'zoom dot grid and wide compare', kind: 'contrast', target: 'dots', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', spotlight: { targets: ['dots:fp', '@fp'], zoom: 'dots', dim: 0.38 } },
              { at: 'clause:1', spotlight: { targets: '@tp', zoom: 'wide' } },
              { at: 'post', release: true },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.c',
            narration: 'Keep the denominator steady across the beat [pause 0.7] while tagging the matching bar cells cleanly.',
            focus: 'eq:den',
            shows: [{ claim: 'denominator and bars match', target: 'bars', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', reveal: ['bars'], focus: '@tp' },
              { at: 'post', spotlight: false },
            ],
            holds: { leadSec: 0.3, postSec: 1.7 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  try {
    const res = lintVideoEpisode(good.dir, { draft: true });
    assert.equal(res.ok, true, `expected valid W2 choreography to pass, got fails=${JSON.stringify(res.fails)}`);
    assert.ok(!res.fails.some((f) => f.rule === 'beat-visual-cramming'), 'spotlight/focus/release subCues must not inflate panel transition count');
    assert.ok(!res.fails.some((f) => f.field?.includes('antiCollage')), 'multi-beat scoped/@tag focus must not false-fail antiCollage dimmed streak');
  } finally {
    good.cleanup();
  }

  const badCases = [
    {
      name: 'missingPart:subKey in focus',
      subCues: [{ at: 'clause:0', focus: ['missingPart:subKey'] }],
      expectField: 'scenes[0].beats[0].subCues[0].focus[0]',
      expectMsg: 'missingPart',
    },
    {
      name: 'malformed eq: and :num and @ in focus',
      subCues: [{ at: 'clause:0', focus: ['eq:', ':num', '@'] }],
      expectField: 'scenes[0].beats[0].subCues[0].focus[0]',
      expectCount: 3,
    },
    {
      name: 'missing part prefix in spotlight.targets',
      subCues: [{ at: 'clause:0', spotlight: { targets: ['ghost:fp', '@fp'], zoom: 'dots' } }],
      expectField: 'scenes[0].beats[0].subCues[0].spotlight.targets[0]',
      expectMsg: 'ghost',
    },
    {
      name: 'unknown part id in spotlight.zoom',
      subCues: [{ at: 'clause:0', spotlight: { targets: ['dots:fp'], zoom: 'missingZoomPart' } }],
      expectField: 'scenes[0].beats[0].subCues[0].spotlight.zoom',
      expectMsg: 'missingZoomPart',
    },
    {
      name: '@tag used in spotlight.zoom',
      subCues: [{ at: 'clause:0', spotlight: { targets: ['dots:fp'], zoom: '@fp' } }],
      expectField: 'scenes[0].beats[0].subCues[0].spotlight.zoom',
      expectMsg: '@fp',
    },
    {
      name: 'out-of-range spotlight.dim',
      subCues: [{ at: 'clause:0', spotlight: { targets: ['dots:fp'], dim: 1.5 } }],
      expectField: 'scenes[0].beats[0].subCues[0].spotlight.dim',
      expectMsg: '[0, 1]',
    },
    {
      name: 'non-boolean release',
      subCues: [{ at: 'clause:0', release: 'yes' }],
      expectField: 'scenes[0].beats[0].subCues[0].release',
      expectMsg: 'boolean',
    },
  ];

  for (const bc of badCases) {
    const ep = makeTempEpisode({
      assets,
      episode: {
        meta: { id: 'w2-attention-bad', title: bc.name, prereqKnows: 2, angles: fullAngles('s01.a') },
        audio: { preset: 'calm-tutor', rate: 0.87 },
        scenes: [{
          id: 's01',
          initialParts: ['eq', 'dots'],
          beats: [{
            id: 's01.a',
            narration: 'Look closely at the true positives in our fraction numerator right now [pause 0.7] and check the dot grid.',
            shows: [{ claim: 'dot grid cutaway', kind: 'cutaway', cutaway: true, target: 'dots', at: 'clause:0' }],
            subCues: bc.subCues,
            holds: { leadSec: 0.3, postSec: 1.5 },
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      assert.equal(res.ok, false, `${bc.name}: expected lint failure`);
      const matching = res.fails.filter((f) => f.field === bc.expectField);
      assert.ok(matching.length > 0, `${bc.name}: expected fail at ${bc.expectField}, got ${JSON.stringify(res.fails)}`);
      if (bc.expectMsg) {
        assert.ok(matching[0].msg.includes(bc.expectMsg), `${bc.name}: expected msg containing ${bc.expectMsg}, got ${matching[0].msg}`);
      }
      if (bc.expectCount != null) {
        const focusFails = res.fails.filter((f) => f.field?.startsWith('scenes[0].beats[0].subCues[0].focus['));
        assert.equal(focusFails.length, bc.expectCount, `${bc.name}: expected ${bc.expectCount} focus fails, got ${JSON.stringify(focusFails)}`);
      }
    } finally {
      ep.cleanup();
    }
  }
});

// ---------- 20. GATE6_RUBRICS.fullPlateCraft W1 & W1-W3 gates (Sprint 4 P1 #1) ----------
test('20. GATE6_RUBRICS.fullPlateCraft: reflects W1 focus rule (0.20/0.42, P1-P4, no glow on Rose, no container rings on Night) & all W1-W3 gates', () => {
  const rubric = GATE6_RUBRICS.fullPlateCraft;
  assert.ok(!/flipped duotone/i.test(rubric), `stale flipped duotone text must be removed: ${rubric}`);
  assert.ok(!rubric.includes('0.38/0.42'), `stale 0.38/0.42 dim must be removed: ${rubric}`);
  for (const snippet of [
    'live: 1',
    'Rose own-hue rest',
    'P1-P4',
    'no glow',
    'Night glow no container rings',
    '0.20/0.42',
    'attentionChoreography',
    'canvasUtilization',
    'textScaleToSpace',
    'restingContrast',
    'motionLiveness',
    'roseHueKept',
    'roseNoFlip',
    'focusPaletteOnlyLive',
    'noContainerGlow',
  ]) {
    assert.ok(rubric.includes(snippet), `GATE6_RUBRICS.fullPlateCraft missing ${JSON.stringify(snippet)}: ${rubric}`);
  }
});

// ---------- 21. Narrowed temperature transform regex (Sprint 4 P2 #1) ----------
test('21. MATH_TRANSFORM_RE temperature: ignores ordinary temperature mentions while catching transform-qualified phrases', () => {
  for (const ordinary of [
    'room temperature',
    'body temperature',
    'uniform temperature',
    'ambient water temperature rises smoothly',
  ]) {
    assert.equal(MATH_TRANSFORM_RE.test(ordinary), false, `ordinary phrase must NOT trigger MATH_TRANSFORM_RE: ${ordinary}`);
  }
  for (const transformPhrase of [
    'softmax temperature',
    'scaling temperature',
    'boltzmann temperature',
    'annealing temperature',
    'inverse temperature',
    'temperature scaling',
    'temperature-scaling',
    'temperature parameter',
    'temperature dial',
    'temperature schedule',
  ]) {
    assert.equal(MATH_TRANSFORM_RE.test(transformPhrase), true, `transform phrase MUST trigger MATH_TRANSFORM_RE: ${transformPhrase}`);
  }

  const assets = {
    parts: {
      heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } },
    },
  };
  const makeTempEp = (id, narration) => makeTempEpisode({
    assets,
    episode: {
      meta: { id, title: id, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration,
          shows: [{ claim: 'plot display', target: 'heroPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['heroPlot'] }],
          holds: { leadSec: 0.3, postSec: 1.5 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const epRoom = makeTempEp('room-temp-ok', 'Hold the sample steadily at room temperature [pause 0.7] while checking baseline counts on our clean plot.');
  const epScaling = makeTempEp('temp-scaling-cut', 'Apply temperature scaling directly to the score vector [pause 0.7] before inspecting final values on our plot.');
  const epSoftmax = makeTempEp('softmax-temp-cut', 'Adjust the softmax temperature parameter carefully [pause 0.7] before inspecting final values on our plot.');
  try {
    const okRes = lintVideoEpisode(epRoom.dir, { draft: false });
    assert.equal(okRes.ok, true, `room temperature without cutaway must pass: ${JSON.stringify(okRes.fails)}`);

    const scalingRes = lintVideoEpisode(epScaling.dir, { draft: false });
    assert.equal(scalingRes.ok, false);
    assert.ok(scalingRes.fails.some((f) => f.rule === 'mechanism-cutaway-present'), `temperature scaling must require cutaway: ${JSON.stringify(scalingRes.fails)}`);

    const softmaxRes = lintVideoEpisode(epSoftmax.dir, { draft: false });
    assert.equal(softmaxRes.ok, false);
    assert.ok(softmaxRes.fails.some((f) => f.rule === 'mechanism-cutaway-present'), `softmax temperature must require cutaway: ${JSON.stringify(softmaxRes.fails)}`);
  } finally {
    epRoom.cleanup();
    epScaling.cleanup();
    epSoftmax.cleanup();
  }
});

// ---------- 22. Per-cue VTT pronounce leak detection & DEFAULT_PRONOUNCE alignment (Sprint 4 P2 #2) ----------
test('22. Per-cue VTT pronounce check: aligns BUILTIN_PHONETIC_LEAKS with audio-text, catches cross-beat masking, and preserves episode-wide fallback', () => {
  for (const tok of ['ReLU', 'softmax', 'PCA', 't-SNE', 'UMAP', 'scRNA-seq', 'H&E', 'GPU']) {
    const spoken = normalizeForSpeech(tok, {});
    assert.ok(BUILTIN_PHONETIC_LEAKS.includes(spoken), `expected BUILTIN_PHONETIC_LEAKS to include ${JSON.stringify(spoken)} for ${tok}`);
  }

  const parsed = parseVttCues(
    'WEBVTT\n\nNOTE ignore\n\ns01.a\n00:00:00.300 --> 00:00:04.500\n<v Tutor>Check <i>soft-max</i> first.</v>\n\n2\n00:00:05.000 --> 00:00:09.000\nThen compute P C A.\n',
  );
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, 's01.a');
  assert.equal(parsed[0].startSec, 0.3);
  assert.equal(parsed[0].endSec, 4.5);
  assert.equal(parsed[0].text, 'Check soft-max first.');
  assert.equal(parsed[1].id, '2');
  assert.equal(parsed[1].text, 'Then compute P C A.');

  const assets = {
    parts: {
      heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } },
    },
  };

  // 22a. Expanded DEFAULT_PRONOUNCE builtin leaks ('soft-max', 'P C A') & single longest-match deduplication ('single cell R N A seek')
  const epSingleEp = (narration, vtt) => makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'builtin-vtt-check', title: 'Builtin VTT leak check', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration,
          shows: [{ claim: 'plot display', target: 'heroPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['heroPlot'] }],
          holds: { leadSec: 0.3, postSec: 1.5 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
    vtt,
  });

  const epSoftmaxPca = epSingleEp(
    'Pass scores through softmax [pause 0.7] and inspect the PCA axes on screen.',
    'WEBVTT\n\n1\n00:00:00.300 --> 00:00:06.000\nPass scores through soft-max and inspect the P C A axes on screen.\n',
  );
  const epScRna = epSingleEp(
    'Cluster scRNA-seq measurements smoothly [pause 0.7] across the clean reference plot.',
    'WEBVTT\n\n1\n00:00:00.300 --> 00:00:06.000\nCluster single cell R N A seek measurements smoothly across the clean reference plot.\n',
  );
  try {
    const res1 = lintVideoEpisode(epSoftmaxPca.dir, { draft: false });
    assert.equal(res1.ok, false);
    assert.ok(res1.fails.some((f) => f.rule === 'vtt-pronounce-leak' && f.msg.includes('"soft-max"')));
    assert.ok(res1.fails.some((f) => f.rule === 'vtt-pronounce-leak' && f.msg.includes('"P C A"')));

    const res2 = lintVideoEpisode(epScRna.dir, { draft: false });
    assert.equal(res2.ok, false);
    const rnaLeaks = res2.fails.filter((f) => f.rule === 'vtt-pronounce-leak');
    assert.equal(rnaLeaks.length, 1, `overlapping RNA sub-phrases must deduplicate to 1 fail, got: ${JSON.stringify(rnaLeaks)}`);
    assert.ok(rnaLeaks[0].msg.includes('"single cell R N A seek"'));
  } finally {
    epSoftmaxPca.cleanup();
    epScRna.cleanup();
  }

  // 22b. Per-cue timestamp-aligned anti-masking test (authored "eta" in beat A omitted in cue 1; leaked "eta" in beat B cue 2)
  const twoBeatEp = {
    meta: { id: 'per-cue-vtt-mask', title: 'Per-cue VTT masking check', angles: fullAngles('s01.a') },
    pronounce: { 'η': 'eta' },
    scenes: [{
      id: 's01',
      layout: 'solo',
      beats: [
        {
          id: 's01.a',
          narration: 'First introduce plain eta clearly [pause 0.7] before plotting the baseline rate.',
          shows: [{ claim: 'plot display', target: 'heroPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['heroPlot'] }],
          holds: { leadSec: 0.3, postSec: 1.5 },
        },
        {
          id: 's01.b',
          narration: 'Then update symbol η calmly [pause 0.7] until the step settles.',
          shows: [{ claim: 'plot display', target: 'heroPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', focus: ['heroPlot'] }],
          holds: { leadSec: 0.3, postSec: 1.5 },
        },
      ],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };
  const timedCues = {
    preset: 'calm-tutor',
    beatList: [
      { beatId: 's01.a', words: 11, spokenSec: 5.0, spokenWpm: 132, voiceStartSec: 0.3, voiceEndSec: 5.5 },
      { beatId: 's01.b', words: 9, spokenSec: 4.1, spokenWpm: 132, voiceStartSec: 7.5, voiceEndSec: 12.5 },
    ],
  };

  const maskedTimed = makeTempEpisode({
    assets,
    episode: twoBeatEp,
    cues: timedCues,
    vtt: [
      'WEBVTT',
      '',
      '1',
      '00:00:00.300 --> 00:00:05.500',
      'First introduce plain step size clearly before plotting the baseline rate.',
      '',
      '2',
      '00:00:07.500 --> 00:00:12.500',
      'Then update symbol eta calmly until the step settles.',
      '',
    ].join('\n'),
  });
  const cleanTimed = makeTempEpisode({
    assets,
    episode: twoBeatEp,
    cues: timedCues,
    vtt: [
      'WEBVTT',
      '',
      '1',
      '00:00:00.300 --> 00:00:05.500',
      'First introduce plain eta clearly before plotting the baseline rate.',
      '',
      '2',
      '00:00:07.500 --> 00:00:12.500',
      'Then update symbol η calmly until the step settles.',
      '',
    ].join('\n'),
  });
  const splitCleanTimed = makeTempEpisode({
    assets,
    episode: twoBeatEp,
    cues: timedCues,
    vtt: [
      'WEBVTT',
      '',
      '1',
      '00:00:00.300 --> 00:00:02.800',
      'First introduce plain eta clearly',
      '',
      '2',
      '00:00:02.800 --> 00:00:05.500',
      'before plotting the baseline rate.',
      '',
      '3',
      '00:00:07.500 --> 00:00:12.500',
      'Then update symbol η calmly until the step settles.',
      '',
    ].join('\n'),
  });

  // 22c. Order-aligned (untimed 1:1 cues) vs episode-wide fallback (merged cue when counts mismatch)
  const untimedCues = {
    preset: 'calm-tutor',
    beatList: [{ beatId: 's01.a' }, { beatId: 's01.b' }],
  };
  const maskedOrdered = makeTempEpisode({
    assets,
    episode: twoBeatEp,
    cues: untimedCues,
    vtt: [
      'WEBVTT',
      '',
      '1',
      '00:00:00.300 --> 00:00:05.500',
      'First introduce plain step size clearly before plotting the baseline rate.',
      '',
      '2',
      '00:00:07.500 --> 00:00:12.500',
      'Then update symbol eta calmly until the step settles.',
      '',
    ].join('\n'),
  });
  const fallbackPass = makeTempEpisode({
    assets,
    episode: twoBeatEp,
    cues: untimedCues,
    vtt: [
      'WEBVTT',
      '',
      '1',
      '00:00:00.300 --> 00:00:12.500',
      'First introduce plain eta clearly before plotting the baseline rate. Then update symbol η calmly until the step settles.',
      '',
    ].join('\n'),
  });
  const fallbackFail = makeTempEpisode({
    assets,
    episode: twoBeatEp,
    cues: untimedCues,
    vtt: [
      'WEBVTT',
      '',
      '1',
      '00:00:00.300 --> 00:00:12.500',
      'First introduce plain eta clearly before plotting the baseline rate. Then update symbol eta calmly until the step settles.',
      '',
    ].join('\n'),
  });

  try {
    const maskedRes = lintVideoEpisode(maskedTimed.dir, { draft: false });
    assert.equal(maskedRes.ok, false, 'beat B leak must NOT be masked by omitted word in beat A');
    assert.ok(
      maskedRes.fails.some((f) => f.rule === 'vtt-pronounce-leak' && f.msg.includes('s01.b') && f.msg.includes('"eta"')),
      `expected beat s01.b eta leak fail, got: ${JSON.stringify(maskedRes.fails)}`,
    );

    assert.equal(lintVideoEpisode(cleanTimed.dir, { draft: false }).ok, true);
    assert.equal(lintVideoEpisode(splitCleanTimed.dir, { draft: false }).ok, true);

    const ordRes = lintVideoEpisode(maskedOrdered.dir, { draft: false });
    assert.equal(ordRes.ok, false, 'untimed 1:1 cue order alignment must catch beat B leak');
    assert.ok(ordRes.fails.some((f) => f.rule === 'vtt-pronounce-leak' && f.msg.includes('s01.b')));

    assert.equal(lintVideoEpisode(fallbackPass.dir, { draft: false }).ok, true);

    const fbFailRes = lintVideoEpisode(fallbackFail.dir, { draft: false });
    assert.equal(fbFailRes.ok, false);
    assert.ok(fbFailRes.fails.some((f) => f.rule === 'vtt-pronounce-leak' && /2 in VTT vs 1 authored/.test(f.msg)));
  } finally {
    maskedTimed.cleanup();
    cleanTimed.cleanup();
    splitCleanTimed.cleanup();
    maskedOrdered.cleanup();
    fallbackPass.cleanup();
    fallbackFail.cleanup();
  }
});
