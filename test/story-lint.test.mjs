import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  CALM_TUTOR_HOLDS as AUDIO_HOLDS,
  CALM_TUTOR_WPM_BOUNDS as AUDIO_WPM_BOUNDS,
  resolveBeatHoldSec,
  resolveEffectiveBeatHoldSec,
} from '../cli/audio.mjs';
import { normalizeForSpeech, parsePauseSegments } from '../cli/audio-text.mjs';
import { interpolateEpisodeWithNumbers } from '../cli/video.mjs';
import {
  BEAT_PACING_BOUNDS,
  BUILTIN_PHONETIC_LEAKS,
  CALM_PACING_BOUNDS,
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  CAUSAL_GEOMETRIC_CLAIM_RE,
  DEFAULT_POINT_PAUSE_SEC,
  GATE6_PILLARS,
  GATE6_RUBRICS,
  GATE6_STORY_CHECKS,
  GEOMETRY_PART_KINDS,
  MATH_TRANSFORM_RE,
  NOOP_ZOOM_MIN_SCALE,
  PAUSE_BREATH_RANGE_SEC,
  PAUSE_BREATH_SEC,
  PAUSE_DEFAULT_SEC,
  POINT_PAUSE_SEC,
  REQUIRED_ANGLES,
  SHOT_VERBS,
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
  resolveLintPointPauseSec,
  runVideoLint,
  validateGate6Audit,
} from '../cli/video-lint.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const DEFAULT_FILLED_SPINE = `# Teaching Spine

## Teaching Brief
1. **What is really happening, in my own words?** One changing input shifts the balance linearly until two opposing pushes match.
2. **Wrong guess a beginner makes:** Assuming a fixed threshold behaves identically regardless of sample or group spread.
3. **What the viewer will see that shows the guess is wrong:** The cutoff bar holds still while the measured spread spills past the target zone.
4. **One everyday picture, why it behaves like the math, and where it stops working:** Two linked water tanks sharing one pipe; works for steady pressure, breaks when viscosity clogs flow.
5. **Real situation it lives in:** Calibrating safe cutoff tolerances on small laboratory batches.
6. **Arc (question -> surprise -> payoff -> where it breaks):** Question the shortcut -> surprise at hidden spread -> payoff with dynamic adjustment -> breaks under heavy skewness.
`;

function makeTempEpisode({
  assets = {},
  assetsSrc = null,
  drawnProps = [],
  episode,
  cues = null,
  gate6 = null,
  vtt = null,
  numbers = null,
  spine = DEFAULT_FILLED_SPINE,
  series = null,
}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-story-lint-'));
  fs.mkdirSync(path.join(dir, 'narration'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'assets.js'),
    assetsSrc != null
      ? String(assetsSrc)
      : `globalThis.__INK_VIDEO_ASSETS = ${JSON.stringify(assets, null, 2)};\n`
        + drawnProps.map((id) => `globalThis.__INK_VIDEO_ASSETS.parts[${JSON.stringify(id)}].draw = (S) => S.circle(800, 420, 32);\n`).join(''),
    'utf8',
  );
  fs.writeFileSync(
    path.join(dir, 'episode.json'),
    JSON.stringify(episode, null, 2) + '\n',
    'utf8',
  );
  if (spine !== null) {
    fs.writeFileSync(path.join(dir, 'SPINE.md'), String(spine), 'utf8');
  }
  if (series) {
    fs.writeFileSync(
      path.join(dir, 'series.json'),
      JSON.stringify(series, null, 2) + '\n',
      'utf8',
    );
  }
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
  const goodArrayProv = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'good-array-prov', title: 'Formula-first array provenance', prereqKnows: { se: 1 }, angles: fullAngles('s03.d1') },
      scenes: [{
        id: 's03',
        beats: [{
          id: 's03.d1',
          concept: 'se',
          formulaPart: 'seFormula',
          narration: 'Standard error equals s over root n. [pause 0.7] Plug in nine point five, our sample SD of individuals, and fourteen, our sample size, to get two point five three nine.',
          shows: [
            { claim: 'symbolic SE recipe', target: 'seFormula', at: 'clause:0' },
            { claim: 'worked SE calculation', target: 'sePlugged', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', reveal: ['seFormula'], focus: ['seFormula'] },
            {
              at: 'clause:1',
              reveal: ['sePlugged'],
              focus: ['sePlugged'],
              provenance: [
                { symbol: 's', meaning: 'sample SD of individuals', color: 'c2' },
                { symbol: 'n', meaning: 'sample size', color: 'c1' },
              ],
            },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(goodProv.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));

    const arrRes = lintVideoEpisode(goodArrayProv.dir, { draft: false });
    assert.equal(arrRes.ok, true, JSON.stringify(arrRes.fails));
  } finally {
    goodProv.cleanup();
    goodArrayProv.cleanup();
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
    predictHoldSec: 4.5,
    computeHoldSec: 6.5,
  });
  assert.equal(CALM_PACING_BOUNDS.rate, 0.87);
  assert.equal(CALM_PACING_BOUNDS.leadSec, 0.30);
  assert.equal(CALM_PACING_BOUNDS.holdSec, 1.50);
  assert.equal(CALM_PACING_BOUNDS.resultHoldSec, 1.70);
  assert.equal(CALM_PACING_BOUNDS.predictHoldSec, 4.50);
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
  assert.equal(CALM_PACING_BOUNDS.pointPauseSec, DEFAULT_POINT_PAUSE_SEC);
  assert.equal(POINT_PAUSE_SEC, 1.3);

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
    anchors: {
      'noisyWave:peak': { x: 420, y: 240, w: 480, h: 240 },
    },
    parts: {
      noisyWave: { kind: 'wave', box: { x: 140, y: 120, w: 1640, h: 780 }, customPicture: true },
      fftFormula: {
        kind: 'formula',
        box: { x: 560, y: 300, w: 800, h: 220 },
        math: { x: 960, y: 410, tex: '\\hat{f}(\\omega) = \\int f(t) e^{-i\\omega t}\\,dt' },
      },
      spectrumCutaway: { kind: 'spectrum', box: { x: 140, y: 120, w: 1640, h: 780 }, customPicture: true },
      filteredWave: { kind: 'wave', box: { x: 140, y: 120, w: 1640, h: 780 }, customPicture: true },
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
    drawnProps: ['noisyWave'],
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
            subCues: [
              { at: 'clause:0', replace: { out: ['noisyWave'], in: ['fftFormula'], breathSec: 0.3 } },
              { at: 'clause:0:mid', shot: 'lean', target: 'fftFormula' },
              { at: 'clause:1', shot: 'back' },
            ],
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
    drawnProps: ['noisyWave'],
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
              { at: 'clause:1', replace: { out: ['tagLow'], in: ['tagHigh'], breathSec: 0.1 }, shot: 'lean', frame: 'noisyWave:peak' },
              { at: 'clause:2', replace: { out: ['tagHigh'], in: ['tagCut'], breathSec: 0.1 }, shot: 'back' },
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
    anchors: {
      'resistorCutaway:lattice': { x: 420, y: 260, w: 540, h: 280 },
    },
    parts: {
      circuitDiagram: { kind: 'circuit', box: { x: 140, y: 120, w: 1640, h: 780 }, customPicture: true },
      ohmFormula: {
        kind: 'formula',
        box: { x: 560, y: 300, w: 800, h: 220 },
        math: { x: 960, y: 410, tex: 'I = \\dfrac{V}{R}' },
      },
      resistorCutaway: { kind: 'mechanism', box: { x: 140, y: 120, w: 1640, h: 780 }, customPicture: true },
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
    drawnProps: ['resistorCutaway'],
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
            subCues: [
              { at: 'clause:0', solo: ['ohmFormula'] },
              { at: 'clause:0:mid', shot: 'lean', target: 'ohmFormula' },
              { at: 'clause:1', shot: 'back' },
            ],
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
    drawnProps: ['resistorCutaway'],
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
            { at: 'clause:0:mid', shot: 'lean', frame: 'resistorCutaway:lattice' },
            { at: 'clause:1', reveal: ['ohmStrip'] },
            { at: 'clause:1:end', shot: 'back' },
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
    anchors: {
      'fluxCutaway:front': { x: 520, y: 260, w: 520, h: 260 },
    },
    parts: {
      slabPlot: { kind: 'plot', box: { x: 140, y: 120, w: 1640, h: 780 } },
      fluxCutaway: { kind: 'flow', box: { x: 140, y: 120, w: 1640, h: 780 }, customPicture: true },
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
    drawnProps: ['fluxCutaway'],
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
            { at: 'clause:1:mid', shot: 'lean', frame: 'fluxCutaway:front' },
            { at: 'clause:1:end', shot: 'back' },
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
    anchors: {
      'membranePlot:pore': { x: 520, y: 260, w: 520, h: 260 },
    },
    parts: {
      membranePlot: { kind: 'membrane', box: { x: 160, y: 140, w: 1600, h: 760 }, customPicture: true },
      fluxOverlay: { kind: 'tag', box: { x: 640, y: 200, w: 280, h: 60 } },
    },
  };

  // Valid breath/short pause bindings and [pause 1.5]..[pause 2.0] tags
  const validBreath = makeTempEpisode({
    assets,
    drawnProps: ['membranePlot'],
    episode: {
      meta: { id: 'osmosis-breath', title: 'Osmotic breath pauses', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        layout: 'solo',
        beats: [{
          id: 's01.a',
          narration: 'Water molecules move steadily across the selective membrane [pause short] toward higher solute density [pause point] raising hydrostatic column height until crossing rates match cleanly [pause 1.5] at balance [pause breath].',
          shows: [
            { claim: 'membrane plot', target: 'membranePlot', at: 'clause:0' },
            { claim: 'flux balance tag', target: 'fluxOverlay', at: 'pause:1' },
          ],
          subCues: [
            { at: 'clause:0', solo: ['membranePlot'] },
            { at: 'clause:0:mid', shot: 'lean', frame: 'membranePlot:pore' },
            { at: 'pause:1', reveal: ['fluxOverlay'] },
            { at: 'pause:2:end', focus: ['membranePlot'] },
            { at: 'clause:3', shot: 'back' },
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
      osmosisPlot: { kind: 'mechanism', box: { x: 160, y: 140, w: 1600, h: 760 }, customPicture: true },
      membraneTube: { kind: 'membrane', box: { x: 560, y: 300, w: 720, h: 240 } },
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
          subCues: [
            { at: 'clause:0', solo: ['osmosisPlot', 'membraneTube'] },
            { at: 'clause:0:mid', shot: 'lean', target: 'membraneTube' },
            { at: 'clause:1', shot: 'back', release: true },
          ],
        },
        {
          id: 's01.b',
          result: true,
          // 27 words @ 135 WPM = 12.0s + 1.7s [pause breath] + 0.30 lead + max(0, 1.70 - 1.70) hold = 14.0s
          narration: 'Notice how net solvent influx slows smoothly until rising fluid column pressure balances concentration push exactly at steady osmotic equilibrium inside the vertical glass tube chamber now. [pause breath]',
          shows: [{ claim: 'equilibrium height', target: 'osmosisPlot', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', solo: ['osmosisPlot'] }],
        },
        {
          id: 's01.c',
          stop: 'predict',
          // 21 words @ 135 WPM = 9.3333..s (9.33) + 1.5s pause + 0.30 lead + 4.50 predictHold = 15.6333..s (15.63)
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

  const ep = makeTempEpisode({ assets, drawnProps: ['osmosisPlot'], episode, numbers });
  try {
    const draftRes = lintVideoEpisode(ep.dir, { draft: true });
    assert.equal(draftRes.ok, true, JSON.stringify(draftRes.fails));
    assert.equal(draftRes.warns.length, 0, JSON.stringify(draftRes.warns));
    assert.equal(draftRes.estPreset, 'calm-tutor');
    assert.equal(draftRes.estTargetWpm, 135);
    assert.equal(draftRes.estDurSec, 76.77);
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
      holdSec: 0,
      estDurSec: 14,
    });
    assert.deepEqual(draftRes.beatEstDurSec[2], {
      beatId: 's01.c',
      sceneId: 's01',
      words: 21,
      spokenSec: 9.33,
      pauseSec: 1.5,
      leadSec: 0.3,
      holdSec: 4.5,
      estDurSec: 15.63,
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
      'EST  estDurSec=76.8s (135 WPM, calm-tutor) | s01.a=14.5s, s01.b=14.0s, s01.c=15.6s, s01.d=16.4s, s01.e=16.3s',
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
    assert.equal(parsedJson.estDurSec, 76.77);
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
    assert.equal(singleBeatEst.holdSec, 0);
    assert.equal(singleBeatEst.estDurSec, 2.89);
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
              { at: 'clause:0', focus: ['eq:num', '@tp'], twins: ['@tp'] },
              { at: 'clause:1', spotlight: { targets: ['dots:fp', '@fp'], twins: ['@fp'], zoom: true, dim: 0.4 } },
              { at: 'clause:2', release: true },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.b',
            narration: 'Now zoom directly onto the dot grid false alarms [pause 0.7] compare back to our tagged positives at wide view [pause 0.7] and release every dim.',
            shows: [{ claim: 'zoom dot grid and wide compare', kind: 'contrast', target: 'dots', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', spotlight: { targets: ['dots:fp', '@fp'], twins: ['@fp'], zoom: 'dots', dim: 0.38 } },
              { at: 'clause:1', spotlight: { targets: '@tp', zoom: 'wide' } },
              { at: 'post', release: true },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.c',
            narration: 'Keep the denominator steady across the beat [pause 0.7] while tagging the matching bar cells cleanly.',
            focus: 'eq:den',
            twins: [],
            shows: [{ claim: 'denominator and bars match', target: 'bars', at: 'clause:0' }],
            subCues: [
              { at: 'clause:1', reveal: ['bars'], focus: '@tp' },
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

// ---------- 20. GATE6_RUBRICS W1/W2/W3 alignment ----------
test('20. GATE6_RUBRICS: reflects W1 focus (4 Rose pens P1-P4, N1 Night quiet halo, 0.35+blur/0.42), W2 rejected: 1 margin bracket, and W3 custom assets/camera/one-thing', () => {
  const rubric = GATE6_RUBRICS.fullPlateCraft;
  const sayRubric = GATE6_RUBRICS.sayItShowIt;
  assert.match(GATE6_RUBRICS.calmPacing, /Natural Flow/);
  assert.match(GATE6_RUBRICS.calmPacing, /no word cap/);
  assert.match(GATE6_RUBRICS.calmPacing, /\[pause point\] \(1\.3s\)/);
  assert.match(GATE6_RUBRICS.calmPacing, /\[pause breath\]/);
  assert.equal(/30-65 words/.test(GATE6_RUBRICS.calmPacing), false, 'stale 30-65 beat word cap must be removed from calmPacing rubric');
  assert.ok(!/flipped duotone/i.test(rubric), `stale flipped duotone text must be removed: ${rubric}`);
  assert.ok(!rubric.includes('0.38/0.42'), `stale 0.38/0.42 dim must be removed: ${rubric}`);
  assert.ok(!/struck cleanly/i.test(sayRubric), `stale struck cleanly text must be removed: ${sayRubric}`);
  assert.ok(sayRubric.includes('rejected: 1') && sayRubric.includes('margin bracket'), `sayItShowIt missing rejected: 1 margin bracket: ${sayRubric}`);
  assert.ok(sayRubric.includes('one thing lit per sentence'), `sayItShowIt missing one-thing rule: ${sayRubric}`);
  for (const snippet of [
    'live: 1',
    'custom-drawn assets',
    'Rose 4 locked duotone pens P1-P4',
    'no glow',
    'Night N1 quiet halo',
    '0.35+blur/0.42',
    'zoom >= 1.08x',
    'attentionChoreography',
    'canvasUtilization',
    'textScaleToSpace',
    'restingContrast',
    'motionLiveness',
    'rosePensOnly',
    'focusBlurOnlyDimmed',
    'spotOnePlace',
    'noCrossOrStrike',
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

// ---------- 23. camera-noop-zoom (W3 T1-4 Error 1) ----------
test('23. camera-noop-zoom: rejects lean/camera/spotlight.zoom targets resolving < 1.08x via real engine helper; passes zoomable parts & per-key frames', () => {
  assert.equal(NOOP_ZOOM_MIN_SCALE, 1.08);
  const assets = {
    parts: {
      fullPlateProp: { kind: 'prop', box: { x: 100, y: 110, w: 1720, h: 800 }, customPicture: true },
      smallFormula: { kind: 'formula', box: { x: 560, y: 300, w: 800, h: 220 } },
      arrayFullPlate: { kind: 'prop', box: [100, 110, 1720, 800], customPicture: true },
      arraySmallProp: { kind: 'prop', box: [560, 300, 800, 220], customPicture: true },
    },
  };

  // 23a. Negative: 1720x800 full-page part fails via shot:'lean', camera:'fullPlateProp', spotlight.zoom:true,
  // [x,y,w,h] full-page box, beat-level directives, and supported camera:{box}/[x,y,w,h] boxes
  for (const [label, beatPatch] of [
    ['shot lean', { subCues: [{ at: 'clause:0', shot: 'lean', target: 'fullPlateProp' }, { at: 'clause:1', shot: 'back' }] }],
    ['shot object lean', { subCues: [{ at: 'clause:0', shot: { verb: 'lean', target: 'fullPlateProp' } }, { at: 'clause:1', shot: 'back' }] }],
    ['camera string', { subCues: [{ at: 'clause:0', camera: 'fullPlateProp', focus: 'fullPlateProp' }, { at: 'clause:1', shot: 'back' }] }],
    ['spotlight zoom true', { subCues: [{ at: 'clause:0', spotlight: { targets: ['fullPlateProp'], zoom: true } }, { at: 'clause:1', shot: 'back' }] }],
    ['array box full plate', { initialParts: ['arrayFullPlate'], shows: [{ claim: 'array plate', target: 'arrayFullPlate', at: 'clause:0' }], subCues: [{ at: 'clause:0', shot: 'lean', target: 'arrayFullPlate' }, { at: 'clause:1', shot: 'back' }] }],
    ['camera box object', { subCues: [{ at: 'clause:0', camera: { box: { x: 100, y: 110, w: 1720, h: 800 } } }, { at: 'clause:1', shot: 'back' }] }],
    ['camera box array', { subCues: [{ at: 'clause:0', camera: [100, 110, 1720, 800] }, { at: 'clause:1', shot: 'back' }] }],
    ['beat-level shot lean', { shot: { verb: 'lean', target: 'fullPlateProp' }, subCues: [{ at: 'clause:1', shot: 'back' }] }],
    ['beat-level camera string', { camera: 'fullPlateProp', subCues: [{ at: 'clause:1', shot: 'back' }] }],
    ['beat-level spotlight zoom', { spotlight: { targets: ['fullPlateProp'], zoom: true }, subCues: [{ at: 'clause:1', shot: 'back' }] }],
    ['shot lean full-page camera.box with zoom:wide', { subCues: [{ at: 'clause:0', shot: { verb: 'lean', camera: { target: 'smallFormula', box: { x: 100, y: 110, w: 1720, h: 800 } }, zoom: 'wide' } }, { at: 'clause:1', shot: 'back' }] }],
    ['shot lean full-page target with zoom:{wide:true}', { subCues: [{ at: 'clause:0', shot: { verb: 'lean', target: 'fullPlateProp', zoom: { wide: true } } }, { at: 'clause:1', shot: 'back' }] }],
  ]) {
    const bad = makeTempEpisode({
      assets,
      episode: {
        meta: { id: 'noop-zoom-bad', title: label, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: beatPatch.initialParts || ['fullPlateProp'],
          beats: [{
            id: 's01.a',
            narration: 'Look closely across this full-page plate [pause point] before pulling wide again.',
            shows: beatPatch.shows || [{ claim: 'full plate prop', target: 'fullPlateProp', at: 'clause:0' }],
            ...beatPatch,
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(bad.dir, { draft: true });
      assert.equal(res.ok, false, `${label}: expected camera-noop-zoom failure`);
      const err = res.fails.find((f) => f.rule === 'camera-noop-zoom');
      assert.ok(err, `${label}: expected camera-noop-zoom fail, got ${JSON.stringify(res.fails)}`);
      assert.ok(err.msg.includes('1.00') && err.msg.includes('1.08'), `${label}: must state observed vs 1.08x: ${err.msg}`);
      assert.ok(err.fix.includes('give it its own smaller part'), `${label}: fix must say "give it its own smaller part": ${err.fix}`);
    } finally {
      bad.cleanup();
    }
  }

  // 23b. Negative: explicit zoom: 1.02 fails on zoomable part, frame:'part:key' with small anchor, AND frame:'part:key' missing anchor (fallback)
  for (const [label, extraAnchors, subCue] of [
    ['explicit 1.02 on zoomable part', {}, { at: 'clause:0', shot: { verb: 'lean', target: 'smallFormula', zoom: 1.02 } }],
    ['explicit 1.02 on scoped frame with anchor', { 'fullPlateProp:axisX': { x: 240, y: 720, w: 620, h: 140 } }, { at: 'clause:0', shot: 'lean', frame: 'fullPlateProp:axisX', zoom: 1.02 }],
    ['explicit 1.02 on scoped frame without anchor', {}, { at: 'clause:0', shot: 'lean', frame: 'fullPlateProp:axisX', zoom: 1.02 }],
    ['scoped frame without anchor falls back to full plate', {}, { at: 'clause:0', shot: 'lean', frame: 'fullPlateProp:axisX', focus: 'fullPlateProp:axisX' }],
    ['declared full-page anchor overrides small part box', { smallFormula: [100, 110, 1720, 800] }, { at: 'clause:0', shot: 'lean', target: 'smallFormula' }],
  ]) {
    const ep = makeTempEpisode({
      assets: { ...assets, anchors: extraAnchors },
      episode: {
        meta: { id: 'noop-zoom-explicit', title: label, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: ['fullPlateProp', 'smallFormula'],
          beats: [{
            id: 's01.a',
            narration: 'Lean slightly into the target region on screen [pause point] and step back cleanly.',
            shows: [{ claim: 'target region', target: 'smallFormula', at: 'clause:0' }],
            subCues: [subCue, { at: 'clause:1', shot: 'back' }],
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      assert.equal(res.ok, false, `${label}: expected failure`);
      const err = res.fails.find((f) => f.rule === 'camera-noop-zoom');
      assert.ok(err && err.fix.includes('give it its own smaller part'), `${label}: expected camera-noop-zoom, got ${JSON.stringify(res.fails)}`);
      assert.doesNotMatch(err.fix, /fullPlateProp:axisX:<key>/);
      if (label.includes('1.02')) assert.ok(err.msg.includes('1.02'), `${label}: expected 1.02 in ${err.msg}`);
    } finally {
      ep.cleanup();
    }
  }

  // 23b2. Negative (schema only, ZERO phantom camera-noop-zoom): unsupported bare direct rect camera:{x,y,w,h}
  for (const [directive, field] of [
    [{ camera: { target: 'smallFormula', box: { bad: true } } }, '.camera.box'],
    [{ shot: { verb: 'lean', cam: { target: 'smallFormula', box: [0, 0, 0, 100] } } }, '.shot.cam.box'],
    [{ shot: 'lean', camera: { target: 'smallFormula', box: false } }, '.camera.box'],
  ]) {
    const ep = makeTempEpisode({
      assets,
      episode: {
        meta: { id: 'malformed-camera-box', title: 'Malformed camera box', angles: fullAngles('s01.a') },
        scenes: [{ id: 's01', beats: [{ id: 's01.a', narration: 'Frame the formula.', subCues: [{ at: 'start', ...directive }] }] }],
        class: {},
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      assert.ok(res.fails.some((f) => f.field.endsWith(field)), JSON.stringify(res.fails));
    } finally {
      ep.cleanup();
    }
  }

  const bareRectEp = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'noop-zoom-bare-rect', title: 'Bare rect camera', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['fullPlateProp'],
        beats: [{
          id: 's01.a',
          narration: 'Keep narration steady across this beat [pause point] while pulling wide.',
          shows: [{ claim: 'plate', target: 'fullPlateProp', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', camera: { x: 100, y: 110, w: 1720, h: 800 } }, { at: 'clause:1', shot: 'back' }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(bareRectEp.dir, { draft: true });
    assert.equal(res.ok, false);
    assert.equal(res.fails.filter((f) => f.rule === 'camera-noop-zoom').length, 0, `unexpected phantom camera-noop-zoom: ${JSON.stringify(res.fails)}`);
  } finally {
    bareRectEp.cleanup();
  }

  // 23c. Positive: zoomable 800x220 part (>= 1.08x), declared small anchor, [x,y,w,h] small box,
  // anchors overriding full-page part box, camera:{box}/[x,y,w,h], and camera:false suppressing spotlight.zoom
  for (const [label, sceneCfg] of [
    ['smallFormula + declared anchor frame', {
      assets: { anchors: { 'fullPlateProp:axisX': { x: 240, y: 720, w: 620, h: 140 } }, parts: assets.parts },
      initialParts: ['fullPlateProp', 'smallFormula'],
      shows: [
        { claim: 'formula', target: 'smallFormula', at: 'clause:0' },
        { claim: 'axis detail', target: 'fullPlateProp', at: 'clause:1' },
      ],
      beatPatch: {
        narration: 'First lean calmly into the compact symbolic formula strip on screen [pause point] then lean smoothly onto one measured axis key on our main visual [pause point] before pulling back wide.',
        subCues: [
          { at: 'clause:0', shot: 'lean', target: 'smallFormula' },
          { at: 'clause:1', shot: 'lean', frame: 'fullPlateProp:axisX', focus: 'fullPlateProp:axisX' },
          { at: 'clause:2', shot: 'back' },
        ],
      },
    }],
    ['array box small + object shot + camera:false suppressing spotlight.zoom', {
      assets: { anchors: { fullPlateProp: [560, 300, 800, 220] }, parts: assets.parts },
      initialParts: ['fullPlateProp', 'arraySmallProp'],
      shows: [{ claim: 'array small', target: 'arraySmallProp', at: 'clause:0' }],
      beatPatch: {
        narration: 'First lean smoothly into our compact array-boxed prop on screen [pause point] and highlight the broad plate without zooming [pause point] before pulling back wide.',
        subCues: [
          { at: 'clause:0', shot: { verb: 'lean', target: 'arraySmallProp' } },
          { at: 'clause:1', camera: false, spotlight: { targets: ['fullPlateProp'], zoom: true } },
          { at: 'clause:2', shot: 'back' },
        ],
      },
    }],
    ['beat-level camera:false suppresses spotlight.zoom + camera array/object small box', {
      assets,
      initialParts: ['fullPlateProp', 'smallFormula'],
      shows: [{ claim: 'small formula', target: 'smallFormula', at: 'clause:0' }],
      beatPatch: {
        camera: false,
        spotlight: { targets: ['fullPlateProp'], zoom: true },
        narration: 'First frame the small formula coordinates directly via camera box [pause point] then step cleanly onto its second half [pause point] before returning wide.',
        subCues: [
          { at: 'clause:0', camera: { target: 'fullPlateProp', box: { x: 560, y: 300, w: 800, h: 220 } } },
          { at: 'clause:1', camera: [560, 300, 800, 220] },
          { at: 'clause:2', shot: 'back' },
        ],
      },
    }],
    ['shot lean target part:key resolves scoped anchor', {
      assets: { anchors: { 'fullPlateProp:axisX': { x: 240, y: 720, w: 620, h: 140 } }, parts: assets.parts },
      initialParts: ['fullPlateProp'],
      shows: [{ claim: 'axis detail', target: 'fullPlateProp', at: 'clause:0' }],
      beatPatch: {
        narration: 'Lean straight into the measured horizontal axis anchor sitting cleanly along the lower margin of our main drawn physical visual on stage today [pause point] before pulling smoothly back wide again.',
        subCues: [
          { at: 'clause:0', shot: { verb: 'lean', target: 'fullPlateProp:axisX' } },
          { at: 'clause:1', shot: 'back' },
        ],
      },
    }],
  ]) {
    const goodZoom = makeTempEpisode({
      assets: sceneCfg.assets,
      drawnProps: [sceneCfg.initialParts[0]],
      episode: {
        meta: { id: 'noop-zoom-ok', title: label, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: sceneCfg.initialParts,
          beats: [{
            id: 's01.a',
            shows: sceneCfg.shows,
            ...sceneCfg.beatPatch,
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(goodZoom.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    } finally {
      goodZoom.cleanup();
    }
  }
});

// ---------- 24. multi-lit-sentence (W3 T1-4 Error 2) ----------
test('24. multi-lit-sentence: rejects > 1 undeclared focus key per sentence/at-slot; allows 1 key or declared twins', () => {
  const assets = {
    parts: {
      springProp: {
        kind: 'prop',
        box: { x: 560, y: 300, w: 800, h: 220 },
        customPicture: true,
      },
      eqBox: {
        kind: 'formula',
        box: { x: 560, y: 560, w: 800, h: 220 },
        math: '\\focus{a}{a} + \\focus{b}{b} = \\focus{c}{c}',
      },
    },
  };

  // 24a. Negative variants: >1 undeclared key in focus, spotlight, shot.focus, shot lean target,
  // clause:0 + clause:0+0.1 collision, beat-level focus + clause:0 collision, beat.twins non-leakage,
  // whole-part + scoped collision, and explicit multi-focus on shot:'back' / shot:'cut'
  const badSubCueVariants = [
    ['focus array', {}, [{ at: 'clause:0', focus: ['eqBox:a', 'eqBox:b'] }, { at: 'clause:1', shot: 'back' }]],
    ['spotlight.targets', {}, [{ at: 'clause:0', spotlight: { targets: ['eqBox:a', 'eqBox:b'] } }, { at: 'clause:1', shot: 'back' }]],
    ['outer twins override spotlight.twins', {}, [
      { at: 'clause:0', twins: [], spotlight: { targets: ['eqBox:a', 'eqBox:b'], twins: ['eqBox:b'] } },
    ]],
    ['shot.twins override outer twins', {}, [
      { at: 'clause:0', shot: { verb: 'walk', focus: ['eqBox:a', 'eqBox:b'], twins: [] }, twins: ['eqBox:a', 'eqBox:b'] },
    ]],
    ['outer twins override spotlight.twins on string shot', {}, [
      { at: 'clause:0', shot: 'walk', focus: ['eqBox:a', 'eqBox:b'], twins: [], spotlight: { twins: ['eqBox:a', 'eqBox:b'] } },
    ]],
    ['shot.twins override shot.spotlight.twins', {}, [
      { at: 'clause:0', shot: { verb: 'walk', twins: [], spotlight: { targets: ['eqBox:a', 'eqBox:b'], twins: ['eqBox:b'] } } },
    ]],
    ['shot.walk focus', {}, [{ at: 'clause:0', shot: { verb: 'walk', focus: ['eqBox:a', 'eqBox:b'] } }, { at: 'clause:1', shot: 'back' }]],
    ['shot.lean target', {}, [{ at: 'clause:0', shot: { verb: 'lean', target: ['eqBox:a', 'eqBox:b'], frame: 'eqBox' } }, { at: 'clause:1', shot: 'back' }]],
    ['same at collision', {}, [
      { at: 'clause:0', focus: ['eqBox:a'] },
      { at: 'clause:0', focus: ['eqBox:b'] },
      { at: 'clause:1', shot: 'back' },
    ]],
    ['clause:0 + clause:0+0.1 collision', {}, [
      { at: 'clause:0', focus: ['eqBox:a'] },
      { at: 'clause:0+0.1', focus: ['eqBox:b'] },
      { at: 'clause:1', shot: 'back' },
    ]],
    ['beat-level focus + clause:0 collision', { focus: 'eqBox:a' }, [
      { at: 'clause:0', focus: 'eqBox:b' },
      { at: 'clause:1', shot: 'back' },
    ]],
    ['beat.twins does NOT exempt later subCue without twins', { twins: ['eqBox:b'] }, [
      { at: 'clause:0', shot: 'lean', target: 'eqBox', spotlight: { targets: ['eqBox:a', 'eqBox:b'] } },
      { at: 'clause:1', shot: 'back' },
    ]],
    ['whole-part + scoped collision', {}, [
      { at: 'clause:0', focus: ['eqBox', 'eqBox:a'] },
      { at: 'clause:1', shot: 'back' },
    ]],
    ['explicit focus on shot:back', {}, [
      { at: 'clause:0', shot: 'lean', target: 'eqBox', focus: 'eqBox:a' },
      { at: 'clause:1', shot: 'back', focus: ['eqBox:a', 'eqBox:b'] },
    ]],
    ['explicit focus on shot:cut', {}, [
      { at: 'clause:0', shot: 'lean', target: 'eqBox', focus: 'eqBox:a' },
      { at: 'clause:1', shot: 'cut', focus: ['eqBox:a', 'eqBox:b'] },
    ]],
  ];

  for (const [label, beatPatch, subCues] of badSubCueVariants) {
    const ep = makeTempEpisode({
      assets,
      episode: {
        meta: { id: 'multi-lit-bad', title: label, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: ['springProp', 'eqBox'],
          beats: [{
            id: 's01.a',
            narration: 'Watch the first and second terms together [pause point] before pulling back.',
            shows: [{ claim: 'terms', target: 'eqBox', at: 'clause:0' }],
            ...beatPatch,
            subCues,
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      assert.equal(res.ok, false, `${label}: expected multi-lit-sentence failure`);
      const err = res.fails.find((f) => f.rule === 'multi-lit-sentence');
      assert.ok(err, `${label}: missing multi-lit-sentence fail in ${JSON.stringify(res.fails)}`);
      assert.ok(err.msg.includes('eqBox:a'), `${label}: expected key in msg: ${err.msg}`);
      assert.ok(err.fix.includes('limit 1') && err.fix.includes('twins'), `${label}: expected self-contained limit + twins fix: ${err.fix}`);
    } finally {
      ep.cleanup();
    }
  }

  // 24b. Positive variants: 1 key per clause (with camera-only back, structural cut, release:true),
  // and 2 keys allowed when declared in twins on the SAME event (subCue, shot, spotlight, or beat)
  for (const [label, beatPatch, subCues] of [
    ['sequential single keys + back/cut/release', {}, [
      { at: 'clause:0', shot: 'lean', target: 'eqBox', focus: 'eqBox:a', twins: [] },
      { at: 'clause:0+0.3', shot: 'cut' },
      { at: 'clause:1', shot: 'walk', focus: 'eqBox:b', twins: [] },
      { at: 'clause:1:end', release: true },
      { at: 'clause:2', shot: 'walk', focus: 'eqBox:c', twins: [] },
      { at: 'clause:2:end', shot: 'back' },
    ]],
    ['subCue.twins', {}, [
      { at: 'clause:0', shot: 'lean', target: 'eqBox', focus: ['eqBox:a', 'springProp'], twins: ['springProp'] },
      { at: 'clause:1', shot: 'walk', focus: 'eqBox:b', twins: [] },
      { at: 'clause:2', shot: 'walk', focus: 'eqBox:c', twins: [] },
      { at: 'clause:2:end', shot: 'back' },
    ]],
    ['shot.twins', {}, [
      { at: 'clause:0', shot: { verb: 'lean', target: 'eqBox', focus: ['eqBox:a', 'springProp'], twins: ['springProp'] } },
      { at: 'clause:1', shot: 'walk', focus: 'eqBox:b', twins: [] },
      { at: 'clause:2', shot: 'walk', focus: 'eqBox:c', twins: [] },
      { at: 'clause:2:end', shot: 'back' },
    ]],
    ['shot.twins overrides outer empty twins', {}, [
      { at: 'clause:0', twins: [], shot: { verb: 'lean', target: 'eqBox', focus: ['eqBox:a', 'springProp'], twins: ['springProp'] } },
      { at: 'clause:1', shot: 'walk', focus: 'eqBox:b', twins: [] },
      { at: 'clause:2', shot: 'walk', focus: 'eqBox:c', twins: [] },
      { at: 'clause:2:end', shot: 'back' },
    ]],
    ['spotlight.twins + beat.twins', { twins: ['springProp'] }, [
      { at: 'clause:0', shot: 'lean', target: 'eqBox', spotlight: { targets: ['eqBox:a', 'springProp'], twins: ['springProp'] } },
      { at: 'clause:1', shot: 'walk', focus: 'eqBox:b', twins: [] },
      { at: 'clause:2', shot: 'walk', focus: 'eqBox:c', twins: [] },
      { at: 'clause:2:end', shot: 'back' },
    ]],
    ['beat.focus + beat.twins', { focus: ['eqBox:a', 'springProp'], twins: ['springProp'] }, [
      { at: 'clause:0', camera: 'eqBox' },
      { at: 'clause:1', shot: 'walk', focus: 'eqBox:b', twins: [] },
      { at: 'clause:2', shot: 'walk', focus: 'eqBox:c', twins: [] },
      { at: 'clause:2:end', shot: 'back' },
    ]],
  ]) {
    const ep = makeTempEpisode({
      assets,
      drawnProps: ['springProp'],
      episode: {
        meta: { id: 'multi-lit-ok', title: label, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: ['springProp', 'eqBox'],
          beats: [{
            id: 's01.a',
            narration: 'First examine the highlighted spring term carefully on screen [pause point] then add the middle offset beside it cleanly [pause point] and check the combined final sum.',
            shows: [{ claim: 'equation terms', target: 'eqBox', at: 'clause:0' }],
            ...beatPatch,
            subCues,
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: expected pass, got ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.length, 0, `${label}: expected 0 warns, got ${JSON.stringify(res.warns)}`);
    } finally {
      ep.cleanup();
    }
  }
});

// ---------- 25. verbal-tic (W3 T1-4 Warning 1) ----------
test('25. verbal-tic (warn only): detects repeated tags within 90s, consecutive-beat openers, and prior series opener without hardcoding words', () => {
  const assets = {
    parts: {
      propBox: { kind: 'prop', box: { x: 560, y: 300, w: 800, h: 220 }, customPicture: true },
    },
  };
  const mkEp = (beats, extraMeta = {}, series = null) => makeTempEpisode({
    assets,
    series,
    episode: {
      meta: { id: 'tic-test', title: 'Verbal tic test', angles: fullAngles('s01.a'), ...extraMeta },
      scenes: [{ id: 's01', initialParts: ['propBox'], beats }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  // 25a. Warn (never error) on repeated question tag within 90s + repeated consecutive beat opener (deduped to 1) + matching previous series opener
  const badTic = mkEp(
    [
      {
        id: 's01.a',
        narration: 'Picture two buckets connected by one narrow pipe, make sense? [pause 0.7] Filling the left bucket pushes water right across, MAKE SENSE?',
        shows: [{ claim: 'buckets', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
      {
        id: 's01.b',
        narration: 'Look carefully now, raising the pipe resistance slows every droplet crossing between chambers cleanly.',
        shows: [{ claim: 'pipe resistance', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', focus: 'propBox' }],
      },
      {
        id: 's01.c',
        narration: 'LOOK CAREFULLY NOW! Equilibrium still arrives once both fluid columns reach identical height cleanly.',
        shows: [{ claim: 'equilibrium height', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', focus: 'propBox' }],
      },
    ],
    { part: 2, prevOpener: 'Picture two buckets sliding down a steep ramp together.', reachBack: { fromPart: 1, summary: 'Recalls flow.' } },
  );
  const badTicData = JSON.parse(fs.readFileSync(path.join(badTic.dir, 'episode.json'), 'utf8'));
  badTicData.scenes[0].beats[0].think = { reachBack: true, q: 'Why?', prompt: 'Recall Part 1.' };
  fs.writeFileSync(path.join(badTic.dir, 'episode.json'), JSON.stringify(badTicData, null, 2));
  try {
    const res = lintVideoEpisode(badTic.dir, { draft: false });
    assert.equal(res.ok, true, `verbal-tic must NEVER be an error: ${JSON.stringify(res.fails)}`);
    const ticWarns = res.warns.filter((w) => w.rule === 'verbal-tic');
    const tagWarns = ticWarns.filter((w) => w.msg.includes('make sense?'));
    const openerWarns = ticWarns.filter((w) => w.msg.includes('look carefully now'));
    assert.equal(tagWarns.length, 1, `expected 1 normalized tag warn: ${JSON.stringify(ticWarns)}`);
    assert.equal(openerWarns.length, 1, `expected 1 deduped normalized consecutive opener warn: ${JSON.stringify(ticWarns)}`);
    assert.ok(ticWarns.some((w) => w.msg.includes('picture two buckets')), `expected series opener warn: ${JSON.stringify(ticWarns)}`);
    for (const w of ticWarns) {
      assert.ok(w.fix && w.fix.includes('observed'), `expected self-contained fix msg: ${JSON.stringify(w)}`);
    }
  } finally {
    badTic.cleanup();
  }

  // 25b. Also detects previous series episode opener from series.json (legacy opener field)
  const seriesMatch = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Remember?', prompt: 'Recall Part 1.' },
        narration: 'Watch what happens when pressure doubles across this narrow valve right now [pause 0.7] and both levels settle smoothly.',
        shows: [{ claim: 'valve flow', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'ep2', part: 2, reachBack: { fromPart: 1, summary: 'Recalls Part 1.' } },
    {
      series: 'pipes',
      episodes: [
        { id: 'ep1', part: 1, opener: 'Watch what happens when you pinch the intake tube gently.' },
      ],
    },
  );
  try {
    const res = lintVideoEpisode(seriesMatch.dir, { draft: true });
    assert.equal(res.ok, true);
    assert.ok(res.warns.some((w) => w.rule === 'verbal-tic' && w.msg.includes('watch what happens when')));
  } finally {
    seriesMatch.cleanup();
  }

  // 25c. Clean pass: varied openers + single check-in question + different series opener -> 0 verbal-tic warns
  const cleanTic = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Remember?', prompt: 'Recall Part 1.' },
        narration: 'Two connected tanks share one open brass valve at their base cleanly, clear so far? [pause 0.7] Water drains smoothly toward the lower side.',
        shows: [{ claim: 'tanks', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
      {
        id: 's01.b',
        narration: 'Adding salt only to the right chamber changes the density balance immediately across the valve.',
        shows: [{ claim: 'density shift', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', focus: 'propBox' }],
      },
    ],
    { part: 2, prevOpener: 'Start with three colored blocks lined along a wooden ruler.', reachBack: { fromPart: 1, summary: 'Recalls Part 1.' } },
  );
  try {
    const res = lintVideoEpisode(cleanTic.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.equal(res.warns.filter((w) => w.rule === 'verbal-tic').length, 0, JSON.stringify(res.warns));
  } finally {
    cleanTic.cleanup();
  }

  // 25d. Canonical `ink series add` manifest fixtures (path -> prior episode.json, NO opener field):
  // - local series.json part: 1 -> part: 2
  // - canonical INKPRESS_SERIES_DIR/<slug>.json part: 1 -> part: 2
  // - Part 1 negative case (manifest also has Part 2 with matching opener -> 0 warns on Part 1)
  // - Strict part - 1 (Part 3 with matching opener from Part 1 only -> 0 warns on Part 3 when Part 2 differs)
  const ep1Dir = mkEp(
    [
      {
        id: 's01.a',
        narration: 'Picture two buckets sitting side by side across a steady bench [pause 0.7] while brass valves stay wide open.',
        shows: [{ claim: 'buckets', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'pipes-p1', part: 1, series: 'hydraulic-pipes' },
  );
  const ep2ManifestLocal = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Recall?', prompt: 'Remember Part 1.' },
        narration: 'Picture two buckets connected through one narrow copper valve today [pause 0.7] before pressure begins climbing.',
        shows: [{ claim: 'buckets', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'pipes-p2', part: 2, series: 'hydraulic-pipes', reachBack: { fromPart: 1, summary: 'Recalls buckets.' } },
  );
  const ep2ManifestCanonical = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Recall?', prompt: 'Remember Part 1.' },
        narration: 'Picture two buckets filled to unequal heights above the bench [pause 0.7] before opening the valve.',
        shows: [{ claim: 'buckets', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'pipes-p2c', part: 2, series: 'hydraulic-pipes', reachBack: { fromPart: 1, summary: 'Recalls buckets.' } },
  );
  const ep2Diff = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Recall?', prompt: 'Remember Part 1.' },
        narration: 'Two narrow gauges record static fluid head above the bronze manifold [pause 0.7] before opening.',
        shows: [{ claim: 'gauges', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'pipes-p2d', part: 2, series: 'hydraulic-pipes', reachBack: { fromPart: 1, summary: 'Recalls buckets.' } },
  );
  const ep3MatchesP1Only = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Recall?', prompt: 'Remember Part 2.' },
        narration: 'Picture two buckets draining simultaneously into a wide basin below [pause 0.7] after steady flow.',
        shows: [{ claim: 'basin', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'pipes-p3', part: 3, series: 'hydraulic-pipes', reachBack: { fromPart: 2, summary: 'Recalls gauges.' } },
    {
      slug: 'hydraulic-pipes',
      episodes: [
        { part: 1, id: 'pipes-p1', path: path.join(ep1Dir.dir, 'episode.json') },
        { part: 2, id: 'pipes-p2d', path: path.join(ep2Diff.dir, 'episode.json') },
      ],
    },
  );
  const seriesStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-series-dir-'));
  const prevSeriesDir = process.env.INKPRESS_SERIES_DIR;
  try {
    const manifestObj = {
      slug: 'hydraulic-pipes',
      title: 'Hydraulic Pipes',
      episodes: [
        { part: 1, id: 'pipes-p1', path: path.join(ep1Dir.dir, 'episode.json'), videoPath: path.join(ep1Dir.dir, 'out', 'episode.mp4') },
        { part: 2, id: 'pipes-p2c', path: path.join(ep2ManifestCanonical.dir, 'episode.json'), videoPath: path.join(ep2ManifestCanonical.dir, 'out', 'episode.mp4') },
      ],
    };
    fs.writeFileSync(path.join(ep2ManifestLocal.dir, 'series.json'), JSON.stringify({
      slug: 'hydraulic-pipes',
      episodes: [
        { part: 1, id: 'pipes-p1', path: path.join(ep1Dir.dir, 'episode.json') },
        { part: 2, id: 'pipes-p2', path: path.join(ep2ManifestLocal.dir, 'episode.json') },
      ],
    }, null, 2));
    fs.writeFileSync(path.join(ep1Dir.dir, 'series.json'), JSON.stringify(manifestObj, null, 2));
    fs.writeFileSync(path.join(seriesStoreDir, 'hydraulic-pipes.json'), JSON.stringify(manifestObj, null, 2));
    process.env.INKPRESS_SERIES_DIR = seriesStoreDir;

    const rLocal = lintVideoEpisode(ep2ManifestLocal.dir, { draft: false });
    assert.equal(rLocal.ok, true);
    assert.ok(rLocal.warns.some((w) => w.rule === 'verbal-tic' && w.msg.includes('picture two buckets')), `local manifest: ${JSON.stringify(rLocal.warns)}`);

    const rCanon = lintVideoEpisode(ep2ManifestCanonical.dir, { draft: false });
    assert.equal(rCanon.ok, true);
    assert.ok(rCanon.warns.some((w) => w.rule === 'verbal-tic' && w.msg.includes('picture two buckets')), `canonical manifest: ${JSON.stringify(rCanon.warns)}`);

    const rPart1 = lintVideoEpisode(ep1Dir.dir, { draft: false });
    assert.equal(rPart1.ok, true);
    assert.equal(rPart1.warns.filter((w) => w.rule === 'verbal-tic').length, 0, `Part 1 must never compare to Part 2: ${JSON.stringify(rPart1.warns)}`);

    const rPart3 = lintVideoEpisode(ep3MatchesP1Only.dir, { draft: false });
    assert.equal(rPart3.ok, true);
    assert.equal(rPart3.warns.filter((w) => w.rule === 'verbal-tic').length, 0, `Part 3 only compares part - 1 (Part 2): ${JSON.stringify(rPart3.warns)}`);

    for (const [fixture, narration] of [
      [ep1Dir, 'Why? Two buckets sit side by side on a steady workbench while both brass valves stay wide open.'],
      [ep2ManifestCanonical, 'Why? The higher of these two buckets pushes water through the narrower valve before its pressure begins to fall.'],
    ]) {
      const episodePath = path.join(fixture.dir, 'episode.json');
      const episode = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
      episode.scenes[0].beats[0].narration = narration;
      fs.writeFileSync(episodePath, JSON.stringify(episode));
    }
    const rQuestion = lintVideoEpisode(ep2ManifestCanonical.dir, { draft: false });
    assert.ok(rQuestion.warns.some((w) => w.rule === 'verbal-tic' && /opener "why".*previous series/.test(w.msg)), JSON.stringify(rQuestion.warns));
  } finally {
    if (prevSeriesDir === undefined) delete process.env.INKPRESS_SERIES_DIR;
    else process.env.INKPRESS_SERIES_DIR = prevSeriesDir;
    fs.rmSync(seriesStoreDir, { recursive: true, force: true });
    ep1Dir.cleanup();
    ep2ManifestLocal.cleanup();
    ep2ManifestCanonical.cleanup();
    ep2Diff.cleanup();
    ep3MatchesP1Only.cleanup();
  }

  // 25e. Second-sentence match only + ordinary conditional + 90s vs >90s recurrence
  const p1FirstSent = mkEp(
    [
      {
        id: 's01.a',
        narration: 'Two brass cylinders balance weight evenly across this narrow fulcrum [pause 0.7] when air leaves gently.',
        shows: [{ claim: 'cylinders', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
    ],
    { id: 'cond-p1', part: 1 },
  );
  const p2SecondSent = mkEp(
    [
      {
        id: 's01.a',
        think: { reachBack: true, q: 'Recall?', prompt: 'Recall Part 1.' },
        narration: 'Water enters this brass tank steadily today. Two brass cylinders balance weight cleanly [pause 0.7] once settled.',
        shows: [{ claim: 'cylinders', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
      },
      {
        id: 's01.b',
        narration: 'If it rains, the gate sticks tightly along the rusting steel channel beside our mill.',
        shows: [{ claim: 'gate', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', focus: 'propBox' }],
      },
      {
        id: 's01.c',
        narration: 'If it rains, we can try the side entrance before rising water reaches the stone sill.',
        shows: [{ claim: 'entrance', target: 'propBox', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', focus: 'propBox' }],
      },
    ],
    { id: 'cond-p2', part: 2, reachBack: { fromPart: 1, summary: 'Recalls cylinders.' } },
    { episodes: [{ part: 1, id: 'cond-p1', path: path.join(p1FirstSent.dir, 'episode.json') }] },
  );
  const nonConsecWithin90 = mkEp([
    {
      id: 's01.a',
      narration: 'Notice carefully here, raising left pressure speeds every drop flowing smoothly [pause 0.7] across the gauge.',
      shows: [{ claim: 'left pressure', target: 'propBox', at: 'clause:0' }],
      subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
    },
    {
      id: 's01.b',
      narration: 'Widening the brass valve diameter lowers velocity right down inside the center throat immediately.',
      shows: [{ claim: 'valve', target: 'propBox', at: 'clause:0' }],
      subCues: [{ at: 'clause:0', focus: 'propBox' }],
    },
    {
      id: 's01.c',
      narration: 'Notice carefully here, steady pressure restores flat levels across both tall glass tubes reliably.',
      shows: [{ claim: 'flat levels', target: 'propBox', at: 'clause:0' }],
      subCues: [{ at: 'clause:0', focus: 'propBox' }],
    },
  ]);
  const nonConsecOver90 = mkEp([
    {
      id: 's01.a',
      narration: 'Notice carefully here, raising left pressure speeds every drop flowing smoothly [pause 0.7] across the gauge.',
      shows: [{ claim: 'left pressure', target: 'propBox', at: 'clause:0' }],
      subCues: [{ at: 'clause:0', shot: 'lean', target: 'propBox' }, { at: 'clause:1', shot: 'back' }],
    },
    {
      id: 's01.b',
      durSec: 95,
      narration: 'Widening the brass valve diameter lowers velocity right down inside the center throat immediately.',
      shows: [{ claim: 'valve', target: 'propBox', at: 'clause:0' }],
      subCues: [{ at: 'clause:0', focus: 'propBox' }],
    },
    {
      id: 's01.c',
      narration: 'Notice carefully here, steady pressure restores flat levels across both tall glass tubes reliably.',
      shows: [{ claim: 'flat levels', target: 'propBox', at: 'clause:0' }],
      subCues: [{ at: 'clause:0', focus: 'propBox' }],
    },
  ]);
  try {
    const rCond = lintVideoEpisode(p2SecondSent.dir, { draft: false });
    assert.equal(rCond.ok, true);
    assert.equal(rCond.warns.filter((w) => w.rule === 'verbal-tic').length, 0, `second-sentence/conditional: ${JSON.stringify(rCond.warns)}`);

    const rWithin = lintVideoEpisode(nonConsecWithin90.dir, { draft: true });
    assert.equal(rWithin.ok, true);
    assert.ok(rWithin.warns.some((w) => w.rule === 'verbal-tic' && w.msg.includes('notice carefully here')), `within 90s: ${JSON.stringify(rWithin.warns)}`);

    const rOver = lintVideoEpisode(nonConsecOver90.dir, { draft: true });
    assert.equal(rOver.ok, true);
    assert.equal(rOver.warns.filter((w) => w.rule === 'verbal-tic').length, 0, `>90s gap: ${JSON.stringify(rOver.warns)}`);
  } finally {
    p1FirstSent.cleanup();
    p2SecondSent.cleanup();
    nonConsecWithin90.cleanup();
    nonConsecOver90.cleanup();
  }
});

// ---------- 26. equation-not-walked (W3 T1-4 Warning 2) ----------
test('26. equation-not-walked (warn only): warns on < min(N, 4) distinct-key focus sentences on first appearance; passes when walked', () => {
  const assets3 = {
    parts: {
      pictureProp: { kind: 'diagram', box: { x: 140, y: 140, w: 600, h: 400 }, customPicture: true },
      eqOne: {
        kind: 'formula',
        box: { x: 560, y: 580, w: 800, h: 220 },
        math: { x: 960, y: 690, tex: '\\focus{alpha}{\\alpha} = 0.05' },
      },
      eqTwo: {
        kind: 'formula',
        box: { x: 560, y: 580, w: 800, h: 220 },
        math: { x: 960, y: 690, tex: '\\focus{a}{a} + \\focus{b}{b} = 1' },
      },
      eqThree: {
        kind: 'formula',
        box: { x: 560, y: 580, w: 800, h: 220 },
        math: { x: 960, y: 690, tex: '\\focus{y}{y} = \\focus{m}{m}\\focus{x}{x}' },
      },
      eqSix: {
        kind: 'formula',
        box: { x: 560, y: 580, w: 800, h: 220 },
        math: {
          x: 960,
          y: 690,
          tex: '\\focus{k1}{a} + \\focus{k2}{b} + \\focus{k3}{c} + \\focus{k4}{d} + \\focus{k5}{e} + \\focus{k6}{f}',
        },
      },
    },
  };

  // 26a. Negative: 3-key equation gets only 1 focus sentence on first appearance -> WARN (still ok: true)
  const unwalked = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-unwalked', title: 'Unwalked equation', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqThree'],
        beats: [{
          id: 's01.a',
          narration: 'Here is our whole linear equation standing clearly below the diagram on screen [pause point] right before stepping back wide again.',
          shows: [{ claim: 'equation', target: 'eqThree', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqThree', focus: 'eqThree:y' },
            { at: 'clause:1', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(unwalked.dir, { draft: false });
    assert.equal(res.ok, true, `equation-not-walked must NEVER fail: ${JSON.stringify(res.fails)}`);
    const w = res.warns.find((x) => x.rule === 'equation-not-walked');
    assert.ok(w, `expected equation-not-walked warn, got ${JSON.stringify(res.warns)}`);
    assert.ok(w.msg.includes('eqThree') && w.msg.includes('1') && w.msg.includes('min 3'), w.msg);
    assert.ok(w.fix.includes('1/3') && w.fix.includes('min(3, 4)'), w.fix);
  } finally {
    unwalked.cleanup();
  }

  // 26b. Negative: all 3 keys crammed in 1 clause via twins -> still warns (< 3 sentences);
  // N = 1 tagged equation unwalked warns (0/1); repeated key + twin (clause:0 a + twin b, clause:1 a -> 1/2) warns
  const crammedTwins = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-crammed-twins', title: 'All keys in 1 sentence', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqThree'],
        beats: [{
          id: 's01.a',
          narration: 'Output equals rate times input highlighted all together in one single clause cleanly [pause point] before pulling back wide again.',
          shows: [{ claim: 'equation', target: 'eqThree', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqThree', focus: ['eqThree:y', 'eqThree:m', 'eqThree:x'], twins: ['eqThree:m', 'eqThree:x'] },
            { at: 'clause:1', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const unwalkedOne = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-n1-unwalked', title: 'N=1 unwalked', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqOne'],
        beats: [{
          id: 's01.a',
          narration: 'Look closely at our single fixed constant value standing neatly below the diagram across our stage today [pause point] right before pulling smoothly back wide again.',
          shows: [{ claim: 'constant value', target: 'eqOne', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqOne' },
            { at: 'clause:1', shot: 'back' },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const repeatKeyPlusTwin = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-repeat-twin', title: 'Repeated key + twin', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqTwo'],
        beats: [{
          id: 's01.a',
          narration: 'Watch the first share carefully alongside its companion balancing weight on screen right now [pause point] then revisit the exact same first share cleanly [pause point] before pulling back wide.',
          shows: [{ claim: 'pair', target: 'eqTwo', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqTwo', focus: ['eqTwo:a', 'eqTwo:b'], twins: ['eqTwo:b'] },
            { at: 'clause:1', shot: 'walk', focus: 'eqTwo:a' },
            { at: 'clause:2', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(crammedTwins.dir, { draft: false });
    assert.equal(res.ok, true, JSON.stringify(res.fails));
    assert.ok(res.warns.some((x) => x.rule === 'equation-not-walked'));

    const r1 = lintVideoEpisode(unwalkedOne.dir, { draft: false });
    assert.equal(r1.ok, true, `N=1 unwalked fails: ${JSON.stringify(r1.fails)}`);
    assert.ok(r1.warns.some((x) => x.rule === 'equation-not-walked' && x.fix.includes('0/1')), `N=1 unwalked: ${JSON.stringify(r1.warns)}`);

    const rRep = lintVideoEpisode(repeatKeyPlusTwin.dir, { draft: false });
    assert.equal(rRep.ok, true, `repeatKeyPlusTwin fails: ${JSON.stringify(rRep.fails)}`);
    assert.ok(rRep.warns.some((x) => x.rule === 'equation-not-walked' && x.fix.includes('1/2')), `repeat key + twin: ${JSON.stringify(rRep.warns)}`);
  } finally {
    crammedTwins.cleanup();
    unwalkedOne.cleanup();
    repeatKeyPlusTwin.cleanup();
  }

  for (const [label, subCues, warn] of [
    ['focus before first reveal', [
      { at: 'clause:0', focus: 'eqTwo:a' },
      { at: 'clause:1', focus: 'eqTwo:b' },
      { at: 'clause:2', reveal: 'eqTwo' },
    ], true],
    ['cut listed before earlier focus', [
      { at: 'clause:2', shot: { verb: 'cut', to: 'pictureProp' } },
      { at: 'clause:1', focus: 'eqTwo:b' },
      { at: 'clause:0', reveal: 'eqTwo', focus: 'eqTwo:a' },
    ], false],
  ]) {
    const ep = makeTempEpisode({
      assets: assets3,
      episode: {
        meta: { id: 'equation-span', title: label, prereqKnows: 2, angles: fullAngles('s01.a') },
        scenes: [{ id: 's01', beats: [{
          id: 's01.a',
          narration: 'Watch the first term [pause point] then the second term [pause point] before we change the plate.',
          subCues,
        }] }],
        class: {},
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      assert.equal(res.warns.some((w) => w.rule === 'equation-not-walked'), warn, `${label}: ${JSON.stringify(res.warns)}`);
    } finally {
      ep.cleanup();
    }
  }

  for (const [label, sceneCfg, warn, expectedFix] of [
    ['beat.shows[] claim-only does not open equation span', {
      initialParts: [],
      shows: [{ claim: 'eq', target: 'eqTwo', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', focus: 'eqTwo:a' },
        { at: 'clause:1', focus: 'eqTwo:b' },
        { at: 'clause:2', reveal: 'eqTwo' },
      ],
    }, true, '0/2'],
    ['replace delays entry by retireDur + breathSec', {
      initialParts: ['pictureProp'],
      shows: [{ claim: 'picture then eq', target: 'pictureProp', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', replace: { out: 'pictureProp', in: 'eqTwo', retireDur: 6, breathSec: 3 }, focus: 'eqTwo:a' },
        { at: 'clause:1', focus: 'eqTwo:b' },
      ],
    }, true, '0/2'],
    ['replace delayed entry walks after enterAt', {
      initialParts: ['pictureProp'],
      shows: [{ claim: 'picture then eq', target: 'pictureProp', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', replace: { out: 'pictureProp', in: 'eqTwo', retireDur: 0.2, breathSec: 0.1 } },
        { at: 'clause:1', focus: 'eqTwo:a' },
        { at: 'clause:2', focus: 'eqTwo:b' },
      ],
    }, false, null],
    ['solo:false is a no-op and does not close eqTwo', {
      initialParts: ['pictureProp', 'eqTwo'],
      shows: [{ claim: 'eq', target: 'eqTwo', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', focus: 'eqTwo:a', twins: [] },
        { at: 'clause:1', solo: false, focus: 'eqTwo:b', twins: [] },
      ],
    }, false, null],
  ]) {
    const ep = makeTempEpisode({
      assets: assets3,
      episode: {
        meta: { id: 'equation-span-parity', title: label, prereqKnows: 2, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: sceneCfg.initialParts,
          beats: [{
            id: 's01.a',
            narration: 'Watch the first term [pause point] then the second term [pause point] before we change the plate.',
            shows: sceneCfg.shows,
            subCues: sceneCfg.subCues,
          }],
        }],
        class: {},
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      const eqWarn = res.warns.find((w) => w.rule === 'equation-not-walked');
      assert.equal(Boolean(eqWarn), warn, `${label}: ${JSON.stringify(res.warns)}`);
      if (expectedFix) assert.ok(eqWarn.fix.includes(expectedFix), `${label}: ${JSON.stringify(eqWarn)}`);
    } finally {
      ep.cleanup();
    }
  }

  // 26c. Positive: N = 1 walked, 3-key walked across 3 clauses, and 6-key walked across min(6, 4) = 4 clauses
  const walkedOne = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-n1-walked', title: 'N=1 walked', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqOne'],
        beats: [{
          id: 's01.a',
          narration: 'Notice how alpha marks our single fixed reference constant sitting neatly beneath the hand-drawn physical diagram today [pause point] before pulling smoothly back wide again.',
          shows: [{ claim: 'alpha value', target: 'eqOne', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqOne', focus: 'eqOne:alpha' },
            { at: 'clause:1', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const walked3 = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-walked-3', title: 'Walked 3-key equation', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqThree'],
        beats: [{
          id: 's01.a',
          narration: 'Look at the total output quantity on the left [pause point] driven by the constant rate multiplier [pause point] applied to the horizontal input count [pause point] before stepping wide.',
          shows: [{ claim: 'walked equation', target: 'eqThree', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqThree', focus: 'eqThree:y' },
            { at: 'clause:1', shot: 'walk', focus: 'eqThree:m' },
            { at: 'clause:2', shot: 'walk', focus: 'eqThree:x' },
            { at: 'clause:3', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const walked6 = makeTempEpisode({
    assets: assets3,
    episode: {
      meta: { id: 'eq-walked-6', title: 'Walked 6-key equation to cap 4', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqSix'],
        beats: [{
          id: 's01.a',
          narration: 'Check the first contribution on the left [pause point] then the second contribution beside it [pause point] followed by the third [pause point] and fourth pieces [pause point] before pulling wide.',
          shows: [{ claim: 'walked 6-key eq', target: 'eqSix', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqSix', focus: 'eqSix:k1' },
            { at: 'clause:1', shot: 'walk', focus: 'eqSix:k2' },
            { at: 'clause:2', shot: 'walk', focus: 'eqSix:k3' },
            { at: 'clause:3', shot: 'walk', focus: 'eqSix:k4' },
            { at: 'clause:4', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const r1ok = lintVideoEpisode(walkedOne.dir, { draft: false });
    assert.equal(r1ok.ok, true, JSON.stringify(r1ok.fails));
    assert.equal(r1ok.warns.filter((w) => w.rule === 'equation-not-walked').length, 0, JSON.stringify(r1ok.warns));

    const r3 = lintVideoEpisode(walked3.dir, { draft: false });
    assert.equal(r3.ok, true, JSON.stringify(r3.fails));
    assert.equal(r3.warns.filter((w) => w.rule === 'equation-not-walked').length, 0, JSON.stringify(r3.warns));

    const r6 = lintVideoEpisode(walked6.dir, { draft: false });
    assert.equal(r6.ok, true, JSON.stringify(r6.fails));
    assert.equal(r6.warns.filter((w) => w.rule === 'equation-not-walked').length, 0, JSON.stringify(r6.warns));
  } finally {
    walkedOne.cleanup();
    walked3.cleanup();
    walked6.cleanup();
  }

  // 26d. Helper-generated / closed-over TeX via S.math(x, y, buildTex()) + reused scene-local ID `eq` across s01 vs s02
  const helperAssetsSrc = `
    function buildTex() {
      return ['x', 'y', 'z'].map((k) => '\\\\focus{' + k + '}{' + k + '}').join(' + ');
    }
    globalThis.__INK_VIDEO_ASSETS = {
      parts: {
        pictureProp: { kind: 'diagram', box: { x: 140, y: 140, w: 600, h: 400 }, draw(S) { S.path([[160, 200], [500, 320]]); } },
        eqHelper: { kind: 'formula', box: { x: 560, y: 580, w: 800, h: 220 }, draw(S) { S.math(960, 690, buildTex()); } },
      },
    };
  `;
  const helperUnwalked = makeTempEpisode({
    assetsSrc: helperAssetsSrc,
    episode: {
      meta: { id: 'eq-helper-bad', title: 'Helper TeX unwalked', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqHelper'],
        beats: [{
          id: 's01.a',
          narration: 'Here our helper builds one complete symbolic spatial sum right below the clean physical diagram on stage [pause point] before pulling smoothly wide again.',
          shows: [{ claim: 'helper eq', target: 'eqHelper', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', shot: 'lean', target: 'eqHelper', focus: 'eqHelper:x' }, { at: 'clause:1', shot: 'back', twins: [] }],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const helperWalked = makeTempEpisode({
    assetsSrc: helperAssetsSrc,
    episode: {
      meta: { id: 'eq-helper-ok', title: 'Helper TeX walked', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pictureProp', 'eqHelper'],
        beats: [{
          id: 's01.a',
          narration: 'First examine the horizontal position coordinate along the axis [pause point] then add the vertical height offset beside it [pause point] then include forward depth cleanly [pause point] before returning smoothly wide.',
          shows: [{ claim: 'helper eq', target: 'eqHelper', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'eqHelper', focus: 'eqHelper:x' },
            { at: 'clause:1', shot: 'walk', focus: 'eqHelper:y' },
            { at: 'clause:2', shot: 'walk', focus: 'eqHelper:z' },
            { at: 'clause:3', shot: 'back', twins: [] },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const reusedSceneAssetsSrc = `
    globalThis.__INK_VIDEO_ASSETS = {
      s01: {
        parts: {
          pictureProp: { kind: 'diagram', box: { x: 140, y: 140, w: 600, h: 400 }, draw(S) { S.path([[160, 200], [500, 320]]); } },
          eq: { kind: 'formula', box: { x: 560, y: 580, w: 800, h: 220 }, math: { x: 960, y: 690, tex: '\\\\focus{a}{a} = \\\\focus{b}{b}' } },
        },
      },
      s02: {
        parts: {
          pictureProp2: { kind: 'diagram', box: { x: 140, y: 140, w: 600, h: 400 }, draw(S) { S.path([[160, 200], [500, 320]]); } },
          eq: { kind: 'formula', box: { x: 560, y: 580, w: 800, h: 220 }, math: { x: 960, y: 690, tex: '\\\\focus{c}{c} + \\\\focus{d}{d} = \\\\focus{e}{e}' } },
        },
      },
    };
  `;
  const reusedLocalIdUnwalked = makeTempEpisode({
    assetsSrc: reusedSceneAssetsSrc,
    episode: {
      meta: { id: 'eq-reused-id', title: 'Reused local eq ID', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [
        {
          id: 's01',
          initialParts: ['pictureProp', 'eq'],
          beats: [{
            id: 's01.a',
            narration: 'First compare the balanced left quantity carefully on screen [pause point] directly against its equal partner on the right side [pause point] before stepping smoothly back wide.',
            shows: [{ claim: 'eq s1', target: 'eq', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: 'lean', target: 'eq', focus: 'eq:a' },
              { at: 'clause:1', shot: 'walk', focus: 'eq:b' },
              { at: 'clause:2', shot: 'back', twins: [] },
            ],
          }],
        },
        {
          id: 's02',
          initialParts: ['pictureProp2', 'eq'],
          beats: [{
            id: 's02.a',
            narration: 'Now show the complete new three-term relationship in scene two right below our picture on stage [pause point] before pulling back wide again.',
            shows: [{ claim: 'eq s2', target: 'eq', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: 'lean', target: 'eq', focus: 'eq:c' },
              { at: 'clause:1', shot: 'back', twins: [] },
            ],
          }],
        },
      ],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const rHU = lintVideoEpisode(helperUnwalked.dir, { draft: false });
    assert.equal(rHU.ok, true, JSON.stringify(rHU.fails));
    assert.ok(rHU.warns.some((x) => x.rule === 'equation-not-walked' && x.fix.includes('1/3')), `helper unwalked: ${JSON.stringify(rHU.warns)}`);

    const rHO = lintVideoEpisode(helperWalked.dir, { draft: false });
    assert.equal(rHO.ok, true, JSON.stringify(rHO.fails));
    assert.equal(rHO.warns.filter((x) => x.rule === 'equation-not-walked').length, 0, `helper walked: ${JSON.stringify(rHO.warns)}`);

    const rReuse = lintVideoEpisode(reusedLocalIdUnwalked.dir, { draft: false });
    assert.equal(rReuse.ok, true, JSON.stringify(rReuse.fails));
    const reuseWarns = rReuse.warns.filter((x) => x.rule === 'equation-not-walked');
    assert.equal(reuseWarns.length, 1, `expected warn only on s02 eq: ${JSON.stringify(reuseWarns)}`);
    assert.ok(reuseWarns[0].field.includes('scenes[1]') && reuseWarns[0].fix.includes('1/3'), JSON.stringify(reuseWarns[0]));
  } finally {
    helperUnwalked.cleanup();
    helperWalked.cleanup();
    reusedLocalIdUnwalked.cleanup();
  }
});

// ---------- 27. chart-only-episode (W3 T1-4 Warning 3) ----------
test('27. chart-only-episode (warn only): warns on generic charts/tables/text and unreferenced/chart-drawn parts; passes with referenced real drawn pictures & Ink.part', async () => {
  const { CHART_ONLY_KINDS, TEXT_OR_CHROME_KINDS } = await import('../cli/video-lint.mjs');
  for (const banned of ['roc', 'auc', 'tail']) {
    assert.equal(GEOMETRY_PART_KINDS.has(banned), false);
    assert.equal(CHART_ONLY_KINDS.has(banned), false, `CHART_ONLY_KINDS must not hardcode topic term "${banned}"`);
    assert.equal(TEXT_OR_CHROME_KINDS.has(banned), false, `TEXT_OR_CHROME_KINDS must not hardcode topic term "${banned}"`);
  }

  const baseEp = {
    meta: { id: 'chart-only', title: 'Chart only check', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Here we inspect the visual balance very carefully across our cleanly hand-drawn figure sitting right on stage today [pause point] right before pulling smoothly back wide.',
        shows: [{ claim: 'visual balance', target: 'mainBars', at: 'clause:0' }],
        subCues: [
          { at: 'clause:0', solo: ['mainBars'], shot: 'lean', frame: 'mainBars:detail' },
          { at: 'clause:1', shot: 'back' },
        ],
      }],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };
  const basePropEp = {
    ...baseEp,
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Here we inspect the physical prop balance very carefully across our cleanly hand-drawn figure resting on stage today [pause point] right before pulling smoothly back wide.',
        shows: [{ claim: 'prop balance', target: 'mainProp', at: 'clause:0' }],
        subCues: [
          { at: 'clause:0', solo: ['mainProp'], shot: 'lean', frame: 'mainProp:detail' },
          { at: 'clause:1', shot: 'back' },
        ],
      }],
    }],
  };

  // 27a. Negative: bars+card, chart kinds drawing S.path/S.circle, unused helpers, metadata-only prop/roc/auc/tail -> WARN
  const assetsWithProp = (draw) => `export default {
    anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } },
    parts: { mainProp: { box: { x: 160, y: 140, w: 1600, h: 760 }, ${draw} } }
  };`;
  const retireOnly = structuredClone(basePropEp);
  delete retireOnly.scenes[0].beats[0].shows;
  delete retireOnly.scenes[0].beats[0].narration;
  retireOnly.scenes[0].beats[0].subCues[0] = { at: 'clause:0', retire: 'mainProp', camera: 'mainProp:detail' };

  const claimedOnlyEp = structuredClone(baseEp);
  claimedOnlyEp.scenes[0].beats[0].shows = [{ claim: 'visual balance', target: 'claimedPic', at: 'clause:0' }];

  const subCueShowAliasEp = structuredClone(basePropEp);
  subCueShowAliasEp.scenes[0].beats[0].subCues[0] = { at: 'clause:0', show: 'mainProp', shot: 'lean', frame: 'mainProp:detail' };

  const negativeVariants = [
    ['dead draw', basePropEp, assetsWithProp('draw(S) { if (false) S.circle(300, 300, 40); }')],
    ['drawless customPicture', basePropEp, assetsWithProp('customPicture: true')],
    ['unknown Ink.part', basePropEp, assetsWithProp("draw(S) { Ink.part('missing')(S, {}, 100); }")],
    ['unknown S.part', basePropEp, assetsWithProp("draw(S) { S.part('missing', 300, 300, 100); }")],
    ['lookup without invocation', basePropEp, assetsWithProp("draw() { Ink.part('jar'); }")],
    ['retire and camera only', retireOnly, assetsWithProp('draw(S) { S.circle(300, 300, 40); }')],
    ['beat.shows[] claim-only picture', claimedOnlyEp, `export default { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 } }, claimedPic: { kind: 'prop', box: { x: 200, y: 200, w: 600, h: 400 }, draw(S) { S.circle(300, 300, 40); } } } };`],
    ['subCue show alias without reveal/solo', subCueShowAliasEp, assetsWithProp('draw(S) { S.circle(300, 300, 40); }')],
    ['empty Ink.part standalone', basePropEp, `Ink.part('empty', () => {}); export default { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'prop', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { S.part('empty', 300, 300, 100); } } } };`],
    ['empty Ink.part alongside bars S.path', baseEp, `Ink.part('empty', () => {}); export default { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { S.path([[200, 400], [500, 380]]); S.part('empty', 300, 300, 100); } } } };`],
    ['bars + card only', baseEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 } }, refCard: { kind: 'card', box: { x: 200, y: 200, w: 1200, h: 600 } } } };`],
    ['bars with S.path only', baseEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S, pState, ctx) { S.path([[200, 400], [500, 380]], ctx.spot('band')); } } } };`],
    ['plot with S.circle only', baseEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { S.circle(300, 300, 40); } } } };`],
    ['scatter with S.path only', baseEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'scatter', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { S.path([[200, 400], [500, 380]]); } } } };`],
    ['unused helper part with S.path/Ink.part', baseEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 } }, unusedHelper: { kind: 'prop', box: { x: 100, y: 100, w: 300, h: 200 }, draw(S) { Ink.part('seesaw')(S, {}); S.path([[0, 0], [10, 10]]); } } } };`],
    ['metadata-only prop without draw/customPicture', basePropEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'prop', box: { x: 160, y: 140, w: 1600, h: 760 } } } };`],
    ['metadata-only roc', basePropEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'roc', box: { x: 160, y: 140, w: 1600, h: 760 } } } };`],
    ['metadata-only auc', basePropEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'auc', box: { x: 160, y: 140, w: 1600, h: 760 } } } };`],
    ['metadata-only tail', basePropEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'tail', box: { x: 160, y: 140, w: 1600, h: 760 } } } };`],
  ];
  for (const [label, epObj, assetsSrc] of negativeVariants) {
    const ep = makeTempEpisode({ assetsSrc, episode: epObj });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: chart-only-episode must NEVER fail: ${JSON.stringify(res.fails)}`);
      const w = res.warns.find((x) => x.rule === 'chart-only-episode');
      assert.ok(w, `${label}: expected chart-only-episode warn, got ${JSON.stringify(res.warns)}`);
      assert.ok(w.fix.includes('S.path') && w.fix.includes('Ink.part'));
    } finally {
      ep.cleanup();
    }
  }

  // 27b. Positive: referenced non-chart S.path/S.poly, customPicture, top-level Ink.part('myProp', draw) + export default,
  // and Ink.part('jar') / S.part('seesaw', ...) / Ink.partsMeta.jar pass with 0 chart-only-episode warns
  const positiveVariants = [
    ['custom non-chart S.path + S.poly', basePropEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'prop', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S, pState, ctx) { S.path([[200, 400], [500, 380]], ctx.spot('band')); S.poly([[0, 0], [50, 0], [25, 40]]); } } } };`],
    ['customPicture classifies executed drawing', basePropEp, assetsWithProp('kind: "chart", customPicture: true, draw(S) { S.circle(300, 300, 40); }')],
    ['Ink.part seesaw on bars', baseEp, `globalThis.__INK_VIDEO_ASSETS = { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { Ink.part('seesaw')(S, {}); } } } };`],
    ['top-level Ink.part registration + export default', basePropEp, `Ink.part('myProp', (S) => { S.path([[200, 400], [500, 380]]); }); export default { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'prop', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { S.part('myProp', 300, 300, 100); } } } };`],
    ['Ink.part jar + S.part seesaw + Ink.partsMeta.jar', basePropEp, `export default { anchors: { 'mainProp:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainProp: { kind: 'prop', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { if (!Ink.partsMeta.jar) throw new Error('missing partsMeta.jar'); Ink.part('jar')(S, { x: 300, y: 300, w: 180, h: 260, fill: 0.5 }); S.part('seesaw', 700, 400, 160); } } } };`],
    ['builder function resolving real library prop Ink.part jar', baseEp, `export default (ctx) => { const jar = Ink.part('jar'); if (!Ink.partsMeta.jar) throw new Error('missing partsMeta.jar'); return { anchors: { 'mainBars:detail': { x: 240, y: 240, w: 600, h: 200 } }, parts: { mainBars: { kind: 'bars', box: { x: 160, y: 140, w: 1600, h: 760 }, draw(S) { jar(S, { x: 300, y: 300, w: 180, h: 260, fill: 0.5 }); } } } }; };`],
  ];
  for (const [label, epObj, assetsSrc] of positiveVariants) {
    const ep = makeTempEpisode({ assetsSrc, episode: epObj });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.filter((w) => w.rule === 'chart-only-episode').length, 0, `${label}: ${JSON.stringify(res.warns)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    } finally {
      ep.cleanup();
    }
  }

  // 27c. Export and builder failures surface at assets.js.
  for (const [assetsSrc, message] of [
    ["export default () => Ink.part('nonexistent');", /nonexistent/],
    ["export default { get build() { throw new Error('builder getter failed'); } };", /builder getter failed/],
    ["Object.defineProperty(window, '__INK_VIDEO_ASSETS', { get() { throw new Error('export getter failed'); } });", /export getter failed/],
    ["export default () => Ink.parts.seesaw;", /seesaw/],
    ["export default { parts: { mainProp: { get math() { throw new Error('math getter failure'); } } } };", /math getter failure/],
  ]) {
    const ep = makeTempEpisode({ assetsSrc, episode: basePropEp });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      assert.ok(res.fails.some((f) => f.field === 'assets.js' && message.test(f.msg)), JSON.stringify(res.fails));
    } finally {
      ep.cleanup();
    }
  }
});

// ---------- 28. scene-without-lean-back (W3 T1-4 Warning 4) ----------
test('28. scene-without-lean-back (warn only): warns when scene lacks chronological effective lean -> back choreography; passes with lean+back or camera+wide', () => {
  const assets = {
    parts: {
      fullProp: { kind: 'prop', box: { x: 120, y: 120, w: 1680, h: 800 }, customPicture: true },
      smallProp: { kind: 'prop', box: { x: 560, y: 300, w: 800, h: 220 }, customPicture: true },
    },
  };

  // 28a. Warn cases: 2-beat scene with no camera, 1-beat zoomable scene with no camera, lean without back,
  // 1-beat full-page-only without split/anchor lean, and reversed back before lean
  for (const [label, beats] of [
    ['2 beats no camera', [
      { id: 's01.a', narration: 'First observe the full spring assembly carefully along the wooden bench under steady horizontal room lighting.', shows: [{ claim: 'prop', target: 'fullProp', at: 'clause:0' }], subCues: [{ at: 'clause:0', solo: ['fullProp'] }] },
      { id: 's01.b', narration: 'Next check how stretching changes tension force reliably as weights hang calmly from the lower bronze hook.', shows: [{ claim: 'prop', target: 'fullProp', at: 'clause:0' }], subCues: [{ at: 'clause:0', focus: 'fullProp' }] },
    ]],
    ['1 beat zoomable no camera', [
      { id: 's01.a', narration: 'Examine this compact spring tag carefully right below the brass bar across our physical bench apparatus today.', shows: [{ claim: 'small prop', target: 'smallProp', at: 'clause:0' }], subCues: [{ at: 'clause:0', solo: ['smallProp'] }] },
    ]],
    ['lean without back', [
      { id: 's01.a', narration: 'Lean directly into the small spring detail on our bench apparatus right beside the brass collar marker today.', shows: [{ claim: 'small prop', target: 'smallProp', at: 'clause:0' }], subCues: [{ at: 'clause:0', solo: ['smallProp'], shot: 'lean', target: 'smallProp' }] },
    ]],
    ['1-beat full-page-only', [
      { id: 's01.a', narration: 'Inspect the entire drawn physical wall diagram from left edge to right edge cleanly without splitting parts.', shows: [{ claim: 'full prop', target: 'fullProp', at: 'clause:0' }], subCues: [{ at: 'clause:0', solo: ['fullProp'] }] },
    ]],
    ['same-time lean and back', [{
      id: 's01.a',
      narration: 'Examine the spring assembly and return to its position on the bench.',
      shows: [{ claim: 'spring', target: 'smallProp', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', solo: ['smallProp'], shot: 'lean', target: 'smallProp' },
        { at: 'clause:0', shot: 'back' },
      ],
    }]],
    ['reversed back before lean', [
      {
        id: 's01.a',
        narration: 'Pull back wide first over the workbench [pause point] before leaning into the compact spring assembly at the end.',
        shows: [{ claim: 'small prop', target: 'smallProp', at: 'clause:1' }],
        subCues: [
          { at: 'clause:0', shot: 'back' },
          { at: 'clause:1', solo: ['smallProp'], shot: 'lean', target: 'smallProp' },
        ],
      },
    ]],
  ]) {
    const ep = makeTempEpisode({
      assets,
      episode: {
        meta: { id: 'no-lean-back', title: label, angles: fullAngles('s01.a') },
        scenes: [{ id: 's01', beats }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      if (label === 'same-time lean and back' || label === 'reversed back before lean') {
        assert.equal(res.ok, false, `${label}: no-op shot back must fail camera-noop-zoom`);
        assert.ok(res.fails.length > 0 && res.fails.every((f) => f.rule === 'camera-noop-zoom'), `${label}: expected only camera-noop-zoom fails, got ${JSON.stringify(res.fails)}`);
      } else {
        assert.equal(res.ok, true, `${label}: scene-without-lean-back must NEVER error: ${JSON.stringify(res.fails)}`);
      }
      const w = res.warns.find((x) => x.rule === 'scene-without-lean-back');
      assert.ok(w, `${label}: expected scene-without-lean-back warn, got ${JSON.stringify(res.warns)}`);
      assert.ok(w.fix.includes('lean') || w.fix.includes('back'), `${label}: fix should mention lean/back: ${w.fix}`);
      if (label === '1-beat full-page-only') {
        assert.ok(w.fix.includes('split full-page asset') || w.fix.includes('smaller sub-key anchor'), `1-beat full-page fix must advise splitting or framing anchor: ${w.fix}`);
      }
    } finally {
      ep.cleanup();
    }
  }

  // 28a2. Ineffective full-page lean -> back also warns scene-without-lean-back
  const ineffectiveLean = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'ineffective-lean', title: 'Full plate lean+back', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Attempt leaning across the giant full-screen plate cleanly [pause point] before pulling back wide across the scene.',
          shows: [{ claim: 'full prop', target: 'fullProp', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', solo: ['fullProp'], shot: 'lean', target: 'fullProp' },
            { at: 'clause:1', shot: 'back' },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(ineffectiveLean.dir, { draft: false });
    assert.ok(res.warns.some((x) => x.rule === 'scene-without-lean-back'), `expected scene-without-lean-back warn on ineffective lean: ${JSON.stringify(res.warns)}`);
  } finally {
    ineffectiveLean.cleanup();
  }

  // 28b. Clean cases: lean+back, camera+returnAt (with >= 20 words and customPicture: true -> 0 warns)
  for (const [label, beats] of [
    ['lean + back', [
      {
        id: 's01.a',
        narration: 'Lean cleanly into the compact spring coil resting neatly inside our sturdy physical bench mount on stage [pause point] and then pull smoothly back wide.',
        shows: [{ claim: 'small prop', target: 'smallProp', at: 'clause:0' }],
        subCues: [
          { at: 'clause:0', solo: ['smallProp'], shot: 'lean', target: 'smallProp' },
          { at: 'clause:1', shot: 'back' },
        ],
      },
    ]],
    ['lean + center wide', [{
      id: 's01.a',
      narration: 'Lean into the compact spring coil resting neatly inside our sturdy physical bench mount on stage [pause point] and then let the centered coil sit wide.',
      shows: [{ claim: 'spring', target: 'smallProp', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', solo: ['smallProp'], shot: 'lean', target: 'smallProp' },
        { at: 'clause:1', shot: { verb: 'center', target: 'smallProp' } },
      ],
    }]],
    ['camera + returnAt', [
      {
        id: 's01.a',
        narration: 'Push steadily onto the compact spring coil resting neatly inside our sturdy physical bench mount on stage [pause point] and then return cleanly wide.',
        shows: [{ claim: 'small prop', target: 'smallProp', at: 'clause:0' }],
        subCues: [
          { at: 'clause:0', solo: ['smallProp'], camera: { target: 'smallProp', returnAt: 'clause:1' } },
        ],
      },
    ]],
  ]) {
    const ep = makeTempEpisode({
      assets,
      drawnProps: ['smallProp'],
      episode: {
        meta: { id: 'lean-back-ok', title: label, angles: fullAngles('s01.a') },
        scenes: [{ id: 's01', beats }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, JSON.stringify(res.fails));
      assert.equal(res.warns.filter((w) => w.rule === 'scene-without-lean-back').length, 0, `${label}: ${JSON.stringify(res.warns)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    } finally {
      ep.cleanup();
    }
  }
});

// ---------- 29. teaching-brief-empty (W3 T1-4 Warning 5) ----------
test('29. teaching-brief-empty (warn only): warns when SPINE.md is missing or Teaching Brief has placeholders/misplaced/unnumbered/duplicate slots; passes when 6 lines filled at top', () => {
  const assets = {
    anchors: { 'fullProp:band': { x: 300, y: 260, w: 600, h: 200 } },
    parts: {
      fullProp: { kind: 'prop', box: { x: 120, y: 120, w: 1680, h: 800 }, customPicture: true },
    },
  };
  const episode = {
    meta: { id: 'brief-check', title: 'Teaching brief check', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      beats: [{
        id: 's01.a',
        narration: 'Inspect the drawn physical picture carefully along its center band right on stage [pause point] before pulling back wide.',
        shows: [{ claim: 'full prop', target: 'fullProp', at: 'clause:0' }],
        subCues: [{ at: 'clause:0', solo: ['fullProp'], shot: 'lean', frame: 'fullProp:band' }, { at: 'clause:1', shot: 'back' }],
      }],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };

  const badSpines = [
    ['missing SPINE.md', null],
    ['answers inside a code fence', '# Spine\n\n## Teaching Brief\n~~~md\n'
      + DEFAULT_FILLED_SPINE.split('## Teaching Brief\n')[1] + '\n~~~~\n'],
    ['no Teaching Brief heading', '# Teaching Spine\n\n## 0. Start\n- Topic: Demo\n'],
    ['placeholder TODO & bracket lines', `# Spine\n\n## Teaching Brief\n1. **What is really happening:** [fill in your own words]\n2. **Wrong guess:** TODO\n3. **Visible disproof:** Two bars differ clearly.\n4. **Everyday picture:** Rubber band pulling back.\n5. **Real situation:** Clinical dose tuning.\n6. **Arc:** \n`],
    ['Teaching Brief buried below another section', `# Teaching Spine\n\n## 0. Warmup Notes\nSome extra notes appearing before the teaching brief section.\n\n## Teaching Brief\n1. Rescales scores into positive weights cleanly.\n2. Wrong guess assumes linear sum equals raw score.\n3. Tall bars overshoot one hundred percent visibly.\n4. Fixed-length ribbon shared proportionally.\n5. Model class probabilities in clinical triage.\n6. Hook -> twist -> exponential payoff -> limit.\n`],
    ['unnumbered dash bullets instead of 1..6', `# Teaching Spine\n\n## Teaching Brief\n- Rescales scores into positive weights cleanly.\n- Wrong guess assumes linear sum equals raw score.\n- Tall bars overshoot one hundred percent visibly.\n- Fixed-length ribbon shared proportionally.\n- Model class probabilities in clinical triage.\n- Hook -> twist -> exponential payoff -> limit.\n`],
    ['duplicate slot number 5 missing 6', `# Teaching Spine\n\n## Teaching Brief\n1. Rescales scores into positive weights cleanly.\n2. Wrong guess assumes linear sum equals raw score.\n3. Tall bars overshoot one hundred percent visibly.\n4. Fixed-length ribbon shared proportionally.\n5. Model class probabilities in clinical triage.\n5. Duplicate fifth slot pretending to be six.\n`],
    ['6x identical copy-pasted answers', `# Teaching Spine\n\n## Teaching Brief\n1. **Q1:** Same answer here.\n2. **Q2:** Same answer here.\n3. **Q3:** Same answer here.\n4. **Q4:** Same answer here.\n5. **Q5:** Same answer here.\n6. **Q6:** Same answer here.\n`],
  ];
  badSpines.push(
    ['fenced code block before Teaching Brief', '# Spine\\n\\n```txt\\nnotes before brief\\n```\\n\\n## Teaching Brief\\n'
      + DEFAULT_FILLED_SPINE.split('## Teaching Brief\\n')[1]],
    ['HTML-commented answers inside Teaching Brief', '# Spine\\n\\n## Teaching Brief\\n<!--\\n'
      + DEFAULT_FILLED_SPINE.split('## Teaching Brief\\n')[1] + '-->\\n'],
  );
  for (const [label, spine] of badSpines) {
    const ep = makeTempEpisode({ assets, episode, spine });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: teaching-brief-empty must NEVER fail: ${JSON.stringify(res.fails)}`);
      const w = res.warns.find((x) => x.rule === 'teaching-brief-empty');
      assert.ok(w, `${label}: expected teaching-brief-empty warn, got ${JSON.stringify(res.warns)}`);
      assert.ok(w.fix.includes('Teaching Brief') && w.fix.includes('6/6'), `${label}: fix should cite Teaching Brief & 6/6: ${w.fix}`);
    } finally {
      ep.cleanup();
    }
  }

  // Clean filled 6-line brief (including scientific brackets like [0, 1] inside prose)
  const goodSpine = `# Teaching Spine

## Teaching Brief
1. **What is really happening, in my own words?** Each step rescales scores inside [0, 1] without changing rank order.
2. **Wrong guess a beginner makes:** Believing raw scores directly equal probabilities.
3. **What the viewer will see that shows the guess is wrong:** Two tall bars add to well above one hundred percent before rescaling.
4. **One everyday picture, why it behaves like the math, and where it stops working:** Cutting one fixed-length ribbon into shares; breaks when negative numbers enter.
5. **Real situation it lives in:** Turning model preferences into calibrated class chances.
6. **Arc:** Question why scores do not sum to one -> surprise at exponential spread -> payoff -> breaks with extreme logits.

## 5 Yes/No Self-Checks
1. Would a tired viewer lean in at second 5? Yes.
`;
  const cleanEp = makeTempEpisode({ assets, episode, spine: goodSpine });
  try {
    const res = lintVideoEpisode(cleanEp.dir, { draft: false });
    assert.equal(res.ok, true);
    assert.equal(res.warns.filter((w) => w.rule === 'teaching-brief-empty').length, 0, JSON.stringify(res.warns));
  } finally {
    cleanEp.cleanup();
  }
});

// ---------- 30. [pause point] 1.3s draft duration, shot verb validation & W2 rejected re-keying ----------
test('30. W3 [pause point] (default 1.3s + overrides), shot schema validation, and W2 rejected part references', () => {
  assert.deepEqual(SHOT_VERBS, ['center', 'lean', 'walk', 'back', 'cut']);
  assert.equal(resolveLintPointPauseSec({}), 1.3);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 2.1 }), 2.1);
  assert.equal(resolveLintPointPauseSec({ audio: { pointPauseSec: 1.8 } }), 1.8);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 2.1, audio: { pointPauseSec: 1.8 } }), 2.1);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5 }, { pointPauseSec: 0 }), 1.5);
  assert.equal(resolveLintPointPauseSec({ audio: { pointPauseSec: 1.8 } }, { pointPauseSec: -1 }), 1.8);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 0, audio: { pointPauseSec: 0 } }, { pointPauseSec: Number.NaN }), 1.3);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: -2, audio: { pointPauseSec: 0 } }), 1.3);
  assert.equal(resolveLintPointPauseSec({}, { cues: { pointPauseSec: 2.0 } }), 2.0);
  assert.equal(resolveLintPointPauseSec({}, {}, { pointPauseSec: 2.0 }), 2.0);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5, audio: { pointPauseSec: 1.8 } }, { cues: { pointPauseSec: 2.0 } }), 2.0);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5, audio: { pointPauseSec: 1.8 } }, {}, { pointPauseSec: 2.0 }), 2.0);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5 }, { pointPauseSec: 2.4, cues: { pointPauseSec: 2.0 } }), 2.4);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5 }, { pointPauseSec: 2.4 }, { pointPauseSec: 2.0 }), 2.4);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5 }, { pointPauseSec: 0, cues: { pointPauseSec: 2.0 } }), 2.0);
  assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5 }, { pointPauseSec: Number.NaN }, { pointPauseSec: 2.0 }), 2.0);
  for (const badCuesPause of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(resolveLintPointPauseSec({ pointPauseSec: 1.5 }, {}, { pointPauseSec: badCuesPause }), 1.5);
    assert.equal(resolveLintPointPauseSec({ audio: { pointPauseSec: 1.8 } }, { cues: { pointPauseSec: badCuesPause } }), 1.8);
    assert.equal(resolveLintPointPauseSec({}, {}, { pointPauseSec: badCuesPause }), 1.3);
  }

  // [pause point] draft duration estimation: 22 words @ 135 WPM = 9.78s + 1.3s point pause + 0.30 lead + 1.50 hold = 12.88s
  const beatWithPoint = {
    id: 's01.a',
    narration: 'Notice how this single bracketed phrase lands [pause point] right before the next visual highlight moves across our clean mechanical diagram on screen today.',
    shows: [{ claim: 'spring prop', target: 'springProp', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'center', target: 'springProp' } },
      { at: 'pause:0', shot: { verb: 'lean', target: 'springProp', pause: 'point' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  };
  const estDefault = estimateBeatDuration(beatWithPoint);
  assert.equal(estDefault.pauseSec, 1.3);
  assert.equal(estDefault.estDurSec, 12.88);

  const estEpOverride = estimateEpisodeDuration({
    pointPauseSec: 2.0,
    scenes: [{ id: 's01', beats: [beatWithPoint] }],
  });
  assert.equal(estEpOverride.beats[0].pauseSec, 2.0);
  assert.equal(estEpOverride.beats[0].estDurSec, 13.58);

  const estZeroOptOverride = estimateEpisodeDuration({
    pointPauseSec: 1.5,
    scenes: [{ id: 's01', beats: [beatWithPoint] }],
  }, { pointPauseSec: 0 });
  assert.equal(estZeroOptOverride.beats[0].pauseSec, 1.5);

  const estAudioOverride = estimateEpisodeDuration({
    audio: { pointPauseSec: 1.6 },
    scenes: [{ id: 's01', beats: [beatWithPoint] }],
  });
  assert.equal(estAudioOverride.beats[0].pauseSec, 1.6);

  const estCuesOverride = estimateEpisodeDuration({
    scenes: [{ id: 's01', beats: [beatWithPoint] }],
  }, { cues: { pointPauseSec: 2.0 } });
  assert.equal(estCuesOverride.beats[0].pauseSec, 2.0);
  assert.equal(estCuesOverride.beats[0].estDurSec, 13.58);

  // All 5 shot verbs + [pause point] + W2 rejected part references work seamlessly in lintVideoEpisode --draft
  const assets = {
    anchors: { anchorOnly: { x: 600, y: 300, w: 80, h: 80 } },
    parts: {
      springProp: { kind: 'prop', box: { x: 560, y: 240, w: 800, h: 220 }, customPicture: true },
      jarProp: { kind: 'prop', box: { x: 560, y: 520, w: 800, h: 220 }, customPicture: true },
    },
  };
  const baseValidEpisode = {
    meta: { id: 'shot-rejected-ok', title: 'Shot verbs + rejected part', angles: fullAngles('s01.a') },
    scenes: [{
      id: 's01',
      beats: [
        beatWithPoint,
        {
          id: 's01.b',
          narration: 'Compare the wrong candidate marked carefully by our left margin bracket [pause point] then cut straight onto the jar cutaway before returning smoothly back to the main plate.',
          shows: [
            { claim: 'rejected candidate', target: 'springProp', at: 'clause:0' },
            { claim: 'jar cutaway', kind: 'cutaway', cutaway: true, target: 'jarProp', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', shot: 'walk', focus: 'springProp', rejected: [{ id: 'springProp', note: 'wrong guess' }] },
            { at: 'clause:1', shot: { verb: 'cut', to: 'jarProp' } },
          ],
        },
      ],
    }],
    class: { cover: {}, knobs: [], moves: [], l3: {} },
  };
  const validShotAndRejected = makeTempEpisode({
    assets,
    drawnProps: ['springProp'],
    episode: baseValidEpisode,
  });
  try {
    const draftRes = lintVideoEpisode(validShotAndRejected.dir, { draft: true });
    assert.equal(draftRes.ok, true, JSON.stringify(draftRes.fails));
    assert.equal(draftRes.warns.length, 0, JSON.stringify(draftRes.warns));
    assert.equal(draftRes.beatEstDurSec[0].pauseSec, 1.3);
  } finally {
    validShotAndRejected.cleanup();
  }

  // cues.pointPauseSec flows through lintVideoEpisode when episode.pointPauseSec is unset; opts overrides it and invalid <= 0 falls through cleanly
  const cuesPointPauseEp = makeTempEpisode({
    assets,
    drawnProps: ['springProp'],
    episode: baseValidEpisode,
    cues: { schemaVersion: 1, preset: 'calm-tutor', pointPauseSec: 2.0, beats: {} },
  });
  const cuesZeroFallbackEp = makeTempEpisode({
    assets,
    drawnProps: ['springProp'],
    episode: baseValidEpisode,
    cues: { schemaVersion: 1, preset: 'calm-tutor', pointPauseSec: 0, beats: {} },
  });
  const cuesZeroWithEpFallback = makeTempEpisode({
    assets,
    drawnProps: ['springProp'],
    episode: { ...baseValidEpisode, pointPauseSec: 1.7 },
    cues: { schemaVersion: 1, preset: 'calm-tutor', pointPauseSec: 0, beats: {} },
  });
  try {
    const cuesRes = lintVideoEpisode(cuesPointPauseEp.dir, { draft: false });
    assert.equal(cuesRes.ok, true, JSON.stringify(cuesRes.fails));
    assert.equal(cuesRes.warns.length, 0, JSON.stringify(cuesRes.warns));
    assert.equal(cuesRes.beatEstDurSec[0].pauseSec, 2.0);
    assert.equal(cuesRes.beatEstDurSec[0].estDurSec, 13.58);

    const optsOverrideRes = lintVideoEpisode(cuesPointPauseEp.dir, { draft: false, pointPauseSec: 2.6 });
    assert.equal(optsOverrideRes.ok, true, JSON.stringify(optsOverrideRes.fails));
    assert.equal(optsOverrideRes.beatEstDurSec[0].pauseSec, 2.6);
    assert.equal(optsOverrideRes.beatEstDurSec[0].estDurSec, 14.18);

    const zeroOptsFallthroughRes = lintVideoEpisode(cuesPointPauseEp.dir, { draft: false, pointPauseSec: 0 });
    assert.equal(zeroOptsFallthroughRes.ok, true, JSON.stringify(zeroOptsFallthroughRes.fails));
    assert.equal(zeroOptsFallthroughRes.beatEstDurSec[0].pauseSec, 2.0);

    const cuesZeroDefaultRes = lintVideoEpisode(cuesZeroFallbackEp.dir, { draft: false });
    assert.equal(cuesZeroDefaultRes.ok, true, JSON.stringify(cuesZeroDefaultRes.fails));
    assert.equal(cuesZeroDefaultRes.beatEstDurSec[0].pauseSec, 1.3);
    assert.equal(cuesZeroDefaultRes.beatEstDurSec[0].estDurSec, 12.88);

    const cuesZeroEpFallbackRes = lintVideoEpisode(cuesZeroWithEpFallback.dir, { draft: false });
    assert.equal(cuesZeroEpFallbackRes.ok, true, JSON.stringify(cuesZeroEpFallbackRes.fails));
    assert.equal(cuesZeroEpFallbackRes.beatEstDurSec[0].pauseSec, 1.7);
  } finally {
    cuesPointPauseEp.cleanup();
    cuesZeroFallbackEp.cleanup();
    cuesZeroWithEpFallback.cleanup();
  }

  // Invalid shot verb is rejected with self-contained message; a rejected part triggers mechanism-cutaway-present while rejected: false / 0 does NOT
  const invalidShot = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'bad-shot', title: 'Bad shot verb', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Try an unsupported shot verb [pause point] and step back.',
          shows: [{ claim: 'prop', target: 'springProp', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'pan', target: 'springProp' },
            { at: 'clause:1', shot: 'back' },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const rejectedOneNoCut = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'rej1-nocut', title: 'Rejected part without cutaway', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Mark candidate with margin bracket [pause point] without cutaway.',
          shows: [{ claim: 'prop', target: 'springProp', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'springProp', rejected: 'springProp' },
            { at: 'clause:1', shot: 'back' },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  for (const rejected of [1, true, { rejectNote: 'wrong guess' }, { part: 'springProp' }, 'springProp:sub', '@wrong', 'anchorOnly']) {
    const ep = makeTempEpisode({
      assets,
      episode: {
        meta: { id: 'invalid-rejection', title: 'Invalid rejection', angles: fullAngles('s01.a') },
        scenes: [{ id: 's01', beats: [{
          id: 's01.a', narration: 'Check the spring.', rejected,
          subCues: [{ at: 'start', rejected: [rejected] }],
        }] }],
        class: {},
      },
    });
    try {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      const errors = res.fails.filter((f) => /\.rejected(?:\[0\])?$/.test(f.field));
      assert.equal(errors.length, 2, JSON.stringify(res.fails));
      assert.ok(errors.every((f) => f.fix.includes('{ id') && f.fix.includes('assets.js')));
    } finally {
      ep.cleanup();
    }
  }
  const rejectedZeroNoCut = makeTempEpisode({
    assets,
    episode: {
      meta: { id: 'rej0-nocut', title: 'rejected:false without cutaway', angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Show candidate normally [pause point] and step back.',
          shows: [{ claim: 'prop', target: 'springProp', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'springProp', rejected: [false, 0, null] },
            { at: 'clause:1', shot: 'back' },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const rBad = lintVideoEpisode(invalidShot.dir, { draft: true });
    assert.equal(rBad.ok, false);
    assert.ok(rBad.fails.some((f) => f.field.endsWith('.shot') && f.msg.includes('"pan"') && f.fix.includes('center')));

    const rRej1 = lintVideoEpisode(rejectedOneNoCut.dir, { draft: false });
    assert.equal(rRej1.ok, false);
    assert.ok(rRej1.fails.some((f) => f.rule === 'mechanism-cutaway-present'), JSON.stringify(rRej1.fails));

    const rRej0 = lintVideoEpisode(rejectedZeroNoCut.dir, { draft: false });
    assert.equal(rRej0.ok, true, JSON.stringify(rRej0.fails));
  } finally {
    invalidShot.cleanup();
    rejectedOneNoCut.cleanup();
    rejectedZeroNoCut.cleanup();
  }
});

// ---------- 31. T1-5 Doc Guard (Workshop 3 / W1 / W2 invariants) ----------
test('31. T1-5 doc guard: enforces W3/W2/W1 byte budgets, restored examples, BAD->GOOD, custom-asset recipe, Teaching Brief, shot verbs, 1.3s pause, and purged syntax', () => {
  const videoDir = path.join(REPO_ROOT, 'plugin-video');
  const videoSkillPath = path.join(videoDir, 'SKILL.md');
  const teachVideoPath = path.join(videoDir, 'TEACH-VIDEO.md');
  const motionSkillPath = path.join(REPO_ROOT, 'plugin-motion', 'SKILL.md');

  const skillText = fs.readFileSync(videoSkillPath, 'utf8');
  const teachText = fs.readFileSync(teachVideoPath, 'utf8');
  const motionText = fs.readFileSync(motionSkillPath, 'utf8');

  // Lint the shipped JSON verbatim with symbolic equation and prop assets.
  const skeletonMatch = /^## 10\.[^\n]*\n[\s\S]*?^```json\s*\n([\s\S]*?)^```/m.exec(teachText);
  assert.ok(skeletonMatch, '§10 must include a fenced episode.json skeleton');
  const skeletonEpisode = JSON.parse(skeletonMatch[1]);
  const skeletonNumbers = { toy: { a: 3, b: 2 }, calc: { y: 5, trap: 6 } };
  const skeleton = makeTempEpisode({
    episode: skeletonEpisode,
    numbers: skeletonNumbers,
    assetsSrc: String.raw`export default {
      parts: {
        eq: {
          kind: 'formula',
          box: { x: 640, y: 210, w: 640, h: 180 },
          math: '\\focus{a}{a} + \\focus{b}{b} = \\focus{y}{y}',
          symbolic: true,
        },
        toy: {
          kind: 'prop', box: { x: 480, y: 440, w: 360, h: 220 },
          draw(S, state, ctx) {
            S.circle(560, 500, 30, ctx.spot('a'));
            S.circle(720, 500, 30, ctx.spot('b'));
          },
        },
        picture: {
          kind: 'mechanism', box: { x: 920, y: 440, w: 420, h: 220 },
          draw(S, state, ctx) {
            S.circle(1010, 520, 30, ctx.spot('bead'));
            S.circle(1220, 520, 30, ctx.spot('trap'));
          },
        },
        trapCard: { kind: 'card', box: { x: 570, y: 640, w: 280, h: 120 } },
      },
    };`,
  });
  try {
    const result = lintVideoEpisode(skeleton.dir, { draft: true });
    assert.deepEqual(result.fails, [], '§10 must lint with zero errors');
    assert.deepEqual(result.warns, [], '§10 must lint with zero warnings');
  } finally {
    skeleton.cleanup();
  }

  // Runtime check on §10 skeleton: cited sources, rejected part, and twins stay visible (effA > 0) and wide
  const stageCtx = vm.createContext({ Ink: {}, console: { log() {}, warn() {}, error() {} } });
  stageCtx.window = stageCtx;
  stageCtx.globalThis = stageCtx;
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'cue.js'), 'utf8'), stageCtx);
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'video-stage.js'), 'utf8'), stageCtx);
  const skeletonParts = {
    eq: { kind: 'formula', box: { x: 640, y: 210, w: 640, h: 180 }, math: '\\focus{a}{a} + \\focus{b}{b} = \\focus{y}{y}', symbolic: true },
    toy: { kind: 'prop', box: { x: 480, y: 440, w: 360, h: 220 } },
    picture: { kind: 'mechanism', box: { x: 920, y: 440, w: 420, h: 220 } },
    trapCard: { kind: 'card', box: { x: 570, y: 640, w: 280, h: 120 } },
  };
  const skeletonResolved = {
    parts: skeletonParts,
    anchors: Object.fromEntries(Object.entries(skeletonParts).map(([k, v]) => [k, v.box])),
    order: Object.keys(skeletonParts),
  };
  const tl = stageCtx.Ink.video.compileTimeline(skeletonEpisode, null);
  assert.equal(tl.provenanceOps.length, 2, '§10 skeleton must compile 2 provenance cues');
  for (const op of tl.provenanceOps) {
    const fr = stageCtx.Ink.video.evaluateFrame(tl, op.t0, skeletonResolved, false, skeletonNumbers);
    assert.ok(fr.partStates.toy.effA > 0, `cited source toy must stay visible (effA=${fr.partStates.toy.effA}) at ${op.from}`);
    assert.ok(fr.partStates.eq.effA > 0, `target eq must stay visible (effA=${fr.partStates.eq.effA}) at ${op.to}`);
    assert.ok(fr.cam.scale <= 1.001, `camera must stay wide during provenance citation (scale=${fr.cam.scale})`);
  }
  const rejOp = tl.stateOps.find((o) => o.state === 'rejected' && o.partId === 'trapCard');
  assert.ok(rejOp, '§10 skeleton must compile rejected stateOp for trapCard');
  const frRej = stageCtx.Ink.video.evaluateFrame(tl, rejOp.t + 0.05, skeletonResolved, false, skeletonNumbers);
  assert.ok(frRej.partStates.trapCard.effA > 0, `rejected trapCard must stay visible (effA=${frRej.partStates.trapCard.effA})`);
  assert.equal(frRej.partStates.trapCard.state, 'rejected');
  assert.ok(frRej.cam.scale <= 1.001, `camera must stay wide during rejection (scale=${frRej.cam.scale})`);
  const toyTwinOp = tl.focusOps.find((o) => Array.isArray(o.twins) && o.twins.some((t) => String(t).startsWith('toy:')));
  assert.ok(toyTwinOp, '§10 skeleton must compile toy twin focus cue in s02.a');
  for (const evalT of [toyTwinOp.t, toyTwinOp.t + 0.5]) {
    const frToy = stageCtx.Ink.video.evaluateFrame(tl, evalT, skeletonResolved, false, skeletonNumbers);
    assert.ok(frToy.partStates.toy.effA > 0, `twin toy must stay visible at t=${evalT} (effA=${frToy.partStates.toy.effA})`);
    assert.ok(frToy.partStates.eq.effA > 0, `twin eq must stay visible at t=${evalT} (effA=${frToy.partStates.eq.effA})`);
    assert.ok(frToy.cam.scale <= 1.001, `camera must stay wide for toy twins at t=${evalT} (scale=${frToy.cam.scale})`);
  }
  const twinOp = tl.focusOps.find((o) => Array.isArray(o.twins) && o.twins.includes('picture:bead'));
  assert.ok(twinOp, '§10 skeleton must compile picture:bead twin focus cue in s02.b');
  for (const evalT of [twinOp.t, twinOp.t + 0.5]) {
    const frTwin = stageCtx.Ink.video.evaluateFrame(tl, evalT, skeletonResolved, false, skeletonNumbers);
    assert.ok(frTwin.partStates.picture.effA > 0, `twin picture must stay visible at t=${evalT} (effA=${frTwin.partStates.picture.effA})`);
    assert.ok(frTwin.partStates.eq.effA > 0, `twin eq must stay visible at t=${evalT} (effA=${frTwin.partStates.eq.effA})`);
    assert.ok(frTwin.cam.scale <= 1.001, `camera must stay wide for twins at t=${evalT} (scale=${frTwin.cam.scale})`);
  }

  // 1. Exact byte budgets & frontmatter description length
  const skillBytes = Buffer.byteLength(skillText, 'utf8');
  const teachBytes = Buffer.byteLength(teachText, 'utf8');
  assert.ok(skillBytes <= 4092, `plugin-video/SKILL.md must be <= 4092 B (Sprint 6 net <= 0 B), got ${skillBytes} B`);
  assert.ok(teachBytes <= 24466, `plugin-video/TEACH-VIDEO.md must be <= 24466 B (Sprint 6 net <= 0 B), got ${teachBytes} B`);
  assert.ok(skillBytes <= 4096, `plugin-video/SKILL.md must be <= 4096 B, got ${skillBytes} B`);
  assert.ok(teachBytes <= 24576, `plugin-video/TEACH-VIDEO.md must be <= 24576 B, got ${teachBytes} B`);
  assert.ok(
    skillBytes + teachBytes <= 28672,
    `SKILL.md + TEACH-VIDEO.md must be <= 28672 B, got ${skillBytes + teachBytes} B`,
  );

  const fmMatch = skillText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(fmMatch, 'plugin-video/SKILL.md must open with YAML frontmatter');
  const descMatch = fmMatch[1].match(/^description:\s*(.+)$/m);
  assert.ok(descMatch, 'plugin-video/SKILL.md frontmatter must declare description');
  const desc = descMatch[1].trim().replace(/^(['"])(.*)\1$/, '$2');
  assert.ok(desc.length > 0 && desc.length < 350, `frontmatter description.length must be < 350, got ${desc.length}`);

  // 2. "right?" verbal-tic cap <= 1 across plugin-video/SKILL.md + TEACH-VIDEO.md
  const rightCount = (`${skillText}\n${teachText}`.match(/right\?/gi) || []).length;
  assert.ok(rightCount <= 1, `expected <= 1 "right?" across SKILL.md + TEACH-VIDEO.md, got ${rightCount}`);

  // 3. Restored 3 co-written examples in TEACH-VIDEO.md (section 8)
  const s8Start = teachText.indexOf('## 8.');
  const s9Start = teachText.indexOf('## 9.');
  assert.ok(s8Start !== -1 && s9Start > s8Start, 'TEACH-VIDEO.md must contain ## 8. and ## 9. sections');
  const section8 = teachText.slice(s8Start, s9Start);
  assert.ok(section8.length >= 4000, `expected restored §8 examples >= 4000 chars, got ${section8.length}`);
  assert.match(section8, /pattern,\s*not template/i, '§8 must label the 3 examples "pattern, not template"');

  const ex1Start = teachText.indexOf('### 8.1');
  const ex2Start = teachText.indexOf('### 8.2');
  const ex3Start = teachText.indexOf('### 8.3');
  assert.ok(ex1Start > s8Start && ex2Start > ex1Start && ex3Start > ex2Start && s9Start > ex3Start, '§8 must have subsections 8.1, 8.2, 8.3');

  const ex1 = teachText.slice(ex1Start, ex2Start);
  assert.ok(ex1.length >= 1700, `§8.1 t-test tails example too short (${ex1.length} chars)`);
  for (const pat of [/1\.771/, /2\.160/, /t\(13\)|row 13/i, /0\.025|two and a half/i, /95%|ninety-five/i, /90%|ninety/i, /\brejected\b/, /\brejectNote\b/]) {
    assert.match(ex1, pat, `§8.1 t-test tails missing ${pat}`);
  }

  const ex2 = teachText.slice(ex2Start, ex3Start);
  assert.ok(ex2.length >= 1700, `§8.2 softmax example too short (${ex2.length} chars)`);
  for (const pat of [/\bmat\b/i, /\broof\b/i, /\bmoon\b/i, /\blogits\b/i, /\btemperature\b/i, /53\s*\/\s*27\s*\/\s*20/, /fifty-three,\s*twenty-seven\s+and\s+twenty/i, /84\s*\/\s*11\s*\/\s*4|eighty-four/i, /98\s*\/\s*1\.8|ninety-eight/i]) {
    assert.match(ex2, pat, `§8.2 softmax example missing ${pat}`);
  }

  const ex3 = teachText.slice(ex3Start, s9Start);
  assert.ok(ex3.length >= 1700, `§8.3 ROC example too short (${ex3.length} chars)`);
  for (const pat of [/100\s+patients|hundred\s+patients/i, /five\s+of\s+them|5\s+sick/i, /\bfence\b/i, /\bsensitivity\b/i, /false[\s-]alarm/i, /\bAUC\b/, /\bROC\b/]) {
    assert.match(ex3, pat, `§8.3 ROC example missing ${pat}`);
  }

  // 4. BAD -> GOOD rewrite (§9)
  const s10Start = teachText.indexOf('## 10.');
  assert.ok(s10Start > s9Start, 'TEACH-VIDEO.md must contain ## 10.');
  const section9 = teachText.slice(s9Start, s10Start);
  assert.ok(section9.length >= 1000, `§9 BAD -> GOOD rewrite too short (${section9.length} chars)`);
  for (const pat of [/BAD\s*->\s*GOOD/, /\*\*BAD\*\*/, /\*\*GOOD\*\*/, /rubber band/i, /\bbead/i, /`lean`/, /`walk`/, /`back`/, /`cut`/]) {
    assert.match(section9, pat, `§9 BAD -> GOOD missing ${pat}`);
  }

  // 5. 4-step custom-asset recipe (A2)
  const s5Start = teachText.indexOf('## 5.');
  const s6Start = teachText.indexOf('## 6.');
  assert.ok(s5Start !== -1 && s6Start > s5Start, 'TEACH-VIDEO.md must contain ## 5. and ## 6.');
  const section5 = teachText.slice(s5Start, s6Start);
  assert.match(section5, /Draw your own asset in 4 steps/i);
  const recipeSteps = section5.match(/^\d+\.\s+\*\*/gm) || [];
  assert.ok(recipeSteps.length >= 4, `expected >= 4 numbered steps in custom-asset recipe, got ${recipeSteps.length}`);
  for (const pat of [/\bS\.path\b/, /\bS\.poly\b/, /fill:\s*['"]crayon['"]/, /\bctx\.spot\b/, /\bInk\.part\b/]) {
    assert.match(section5, pat, `§5 custom-asset recipe missing ${pat}`);
  }
  assert.match(skillText, /\bS\.path\b/, 'SKILL.md must reference S.path');
  assert.match(skillText, /\bctx\.spot\b/, 'SKILL.md must reference ctx.spot');

  // 6. Teaching Brief (6 prompts + 5 checks)
  const s1Start = teachText.indexOf('## 1.');
  const s2Start = teachText.indexOf('## 2.');
  assert.ok(s1Start !== -1 && s2Start > s1Start, 'TEACH-VIDEO.md must contain ## 1. and ## 2.');
  const section1 = teachText.slice(s1Start, s2Start);
  assert.match(section1, /Teaching Brief/);
  const briefPrompts = section1.match(/^\d+\.\s+/gm) || [];
  assert.equal(briefPrompts.length, 6, `expected 6 numbered Teaching Brief prompts, got ${briefPrompts.length}`);
  assert.match(section1, /5 yes\/no checks/i);
  const briefChecks = section1.match(/^- .+\?/gm) || [];
  assert.equal(briefChecks.length, 5, `expected 5 yes/no check questions, got ${briefChecks.length}`);
  assert.match(skillText, /Teaching Brief/);
  assert.match(skillText, /6 lines/);
  assert.match(skillText, /5 yes\/no checks/i);

  // 7. 5 shot verbs (center, lean, walk, back, cut)
  const s4Start = teachText.indexOf('## 4.');
  assert.ok(s4Start !== -1 && s5Start > s4Start, 'TEACH-VIDEO.md must contain ## 4.');
  const section4 = teachText.slice(s4Start, s5Start);
  for (const verb of SHOT_VERBS) {
    assert.ok(section4.includes(`\`${verb}\``), `TEACH-VIDEO.md §4 missing shot verb \`${verb}\``);
    assert.ok(skillText.includes(`\`${verb}\``), `SKILL.md missing shot verb \`${verb}\``);
  }
  assert.match(section4, /center\s*->\s*lean\s*->\s*walk\s*->\s*back\s*->\s*cut/);

  // 8. Locked 1.3 s [pause point] & Natural-Flow narration rule + W2 margin bracket contract
  assert.equal(POINT_PAUSE_SEC, 1.3);
  assert.match(skillText, /\[pause point\][^\n]*1\.3\s*s|1\.3\s*s[^\n]*\[pause point\]/i, 'SKILL.md must document 1.3 s [pause point]');
  assert.match(teachText, /\[pause point\][^\n]*1\.3\s*s|1\.3\s*s[^\n]*\[pause point\]/i, 'TEACH-VIDEO.md must document 1.3 s [pause point]');
  assert.match(teachText, /Natural Flow rule/i);
  assert.match(teachText, /connected talk|connected sentences/i);
  assert.match(teachText, /\bBAD\b[\s\S]{0,160}\bGOOD\b/);
  assert.match(skillText, /plain global English,\s*one idea per beat \(no word cap\)/i);
  assert.match(skillText, /say the why and every middle step/i);
  assert.match(skillText, /`?\[pause breath\]`? only at beat end/i);
  assert.match(skillText, /split beats by idea, never trim depth/i);
  assert.match(skillText, /each met alone earlier in this scene/i);
  assert.match(teachText, /each met alone earlier in this scene/i);
  assert.match(teachText, /visible and fully dimmed/i);
  assert.match(ex2, /(?:two thousand nine hundred eighty-one|2981)/i, '§8.2 must speak T=0.5 exponential value');
  assert.match(ex2, /(?:three thousand forty-three|3043)/i, '§8.2 must speak T=0.5 sum');
  assert.match(ex2, /(?:three point seven nine|3\.79)/i, '§8.2 must speak T=3 exponential value');
  assert.match(ex2, /(?:seven point one four|7\.14)/i, '§8.2 must speak T=3 sum');
  assert.equal(/logits[\s\S]{0,120}one hundred percent/i.test(ex2), false, '§8.2 must NOT describe logits in percent units');
  assert.match(ex3, /\bdecision threshold\b/i, '§8.3 must include decision threshold');

  // M8 R2: single-idea beat splits & exact 100.0% baseline softmax normalization
  const beatBlocks = (text) => text.match(/^> ".*"$/gm) || [];
  const ex1Beats = beatBlocks(ex1);
  assert.ok(ex1Beats.some((b) => /\btails\b/i.test(b) && !/one-sided cutoff/i.test(b)), '§8.1 must put tails in its own beat');
  assert.ok(ex1Beats.some((b) => /one-sided cutoff/i.test(b) && !/\btails\b/i.test(b)), '§8.1 must split one-sided cutoff into a separate beat');
  assert.ok(ex1Beats.some((b) => /degrees of freedom/i.test(b) && !/one point seven seven one/i.test(b) && !/critical value/i.test(b)), '§8.1 must isolate degrees of freedom beat');
  assert.ok(ex1Beats.some((b) => /one point seven seven one/i.test(b) && /five plus five/i.test(b) && !/critical value/i.test(b)), '§8.1 must isolate rejected 1.771 trap beat');
  assert.ok(ex1Beats.some((b) => /two point one six zero/i.test(b) && /critical value/i.test(b) && !/degrees of freedom/i.test(b)), '§8.1 must isolate 2.160 critical value beat');
  assert.match(ex1, /Beats 4–6:/, '§8.1 Shots must renumber Beat 4 to Beats 4–6');
  const ex2Beats = beatBlocks(ex2);
  assert.match(ex2, /eighty-four point four[^\n]*eleven point four[^\n]*four point two/i, '§8.2 baseline softmax must sum to 100.0% (84.4 / 11.4 / 4.2)');
  assert.equal(/eighty-four percent,\s*roof eleven,\s*and moon four/i.test(ex2), false, '§8.2 must NOT use 99% rounded baseline sum');
  assert.ok(ex2Beats.some((b) => /dial called temperature/i.test(b) && !/zero point five/i.test(b) && !/turn temperature to three/i.test(b)), '§8.2 must isolate temperature dial intro beat');
  assert.ok(ex2Beats.some((b) => /zero point five/i.test(b) && /three thousand forty-three/i.test(b) && !/turn temperature to three/i.test(b)), '§8.2 must isolate T=0.5 worked case beat');
  assert.ok(ex2Beats.some((b) => /turn temperature to three/i.test(b) && /seven point one four/i.test(b) && !/zero point five/i.test(b)), '§8.2 must isolate T=3 worked case beat');
  const ex3Beats = beatBlocks(ex3);
  assert.ok(ex3Beats.some((b) => /\bsensitivity\b/i.test(b) && !/false positive rate/i.test(b)), '§8.3 must split sensitivity into its own beat');
  assert.ok(ex3Beats.some((b) => /Of all healthy people, the share we flag by mistake is the false positive rate\./i.test(b) && !/\bsensitivity\b/i.test(b)), '§8.3 must define false positive rate over all healthy people in its own beat');
  const sec9Beats = beatBlocks(section9);
  assert.ok(sec9Beats.some((b) => /lambda at zero/i.test(b) && /thirty-one point eight one/i.test(b) && !/lambda to two/i.test(b) && !/Refitting/i.test(b)), '§9 must isolate lambda=0 case');
  assert.ok(sec9Beats.some((b) => /lambda to two/i.test(b) && /sixty-three point six two/i.test(b) && !/lambda at zero/i.test(b) && !/Refitting/i.test(b)), '§9 must isolate lambda=2 case');
  assert.ok(sec9Beats.some((b) => /Refitting/i.test(b) && /zero point seven six/i.test(b) && !/lambda at zero/i.test(b) && !/lambda to two/i.test(b)), '§9 must isolate refitted case');
  assert.equal(/2\.5\s*px/i.test(skillText), false, 'SKILL.md must not contain 2.5 px blur literal');
  assert.equal(/2\.5\s*px/i.test(teachText), false, 'TEACH-VIDEO.md must not contain 2.5 px blur literal');
  assert.equal(/blur[^\n]*2\.5/i.test(skillText), false, 'SKILL.md must not contain 2.5 blur literal');
  assert.equal(/blur[^\n]*2\.5/i.test(teachText), false, 'TEACH-VIDEO.md must not contain 2.5 blur literal');
  assert.match(teachText, /<=\s*14[^\n]*18[^\n]*110/);
  assert.match(teachText, /3\.5`?\s*s/);
  assert.match(teachText, /shot\.twins[^\n]*twins:\s*\[\]/);
  assert.match(teachText, /\{\s*\{a\.b\}\s*\}/);

  // Wave 2 doc guards (Show don't assume, plot grounding, growth drawn + toy capacity, small craft payoffs, Q-B card focus, 4-pen toy rule)
  assert.equal(
    briefChecks[3],
    '- Does every changing number actually change in the drawn picture (sized for the max count), not just a text label?',
    'Brief check #4 must ask about changing numbers changing in the drawn picture (sized for max count)',
  );
  assert.match(skillText, /max spoken count[^\n]*growth changes the picture/i, 'SKILL.md must require sizing for max spoken count');
  assert.match(teachText, /minute cap cuts scope[^\n]*never middle steps/i, 'TEACH-VIDEO.md must state minute cap cuts scope, never middle steps');
  assert.match(teachText, /walk 1-2 concrete toy points onto axes aloud/i, 'TEACH-VIDEO.md must document plot/axis grounding');
  assert.match(teachText, /Growth drawn, not written/i, 'TEACH-VIDEO.md must include Growth drawn, not written');
  assert.match(teachText, /Small craft payoffs[^\n]*~2 s settle hold/i, 'TEACH-VIDEO.md must include small craft payoffs (~2 s settle hold)');
  assert.match(teachText, /0\.35[^\n]*1\.2 px[^\n]*NEVER hand-draw question text\/banner/i, 'TEACH-VIDEO.md must forbid hand-drawing Q-B question text/banner');
  assert.match(teachText, /think\.target/i, 'TEACH-VIDEO.md must point think.target at visual scene part');
  assert.match(teachText, /shows\[\][^\n]*fx\.travel[^\n]*shot\.focus[^\n]*shot\.twins/i, 'TEACH-VIDEO.md must require shows[] & fx.travel keyed targets to be lit');
  assert.match(teachText, /4 locked pens \+ shape\/pattern|4 pens \+ shape\/pattern/i, 'TEACH-VIDEO.md must enforce 4-pen + shape/pattern toy rule');
  for (const purpose of ['check', 'notice', 'predict', 'reassure', 'reframe', 'surprise']) {
    assert.match(teachText, new RegExp(`^\\s*-\\s*${purpose}:`, 'm'), `TEACH-VIDEO.md must document check-in purpose "${purpose}"`);
  }
  for (const [name, content] of [['plugin-video/SKILL.md', skillText], ['plugin-video/TEACH-VIDEO.md', teachText], ['plugin-motion/SKILL.md', motionText]]) {
    assert.match(content, /rejected:\s*1/i, `${name} must document W2 rejected: 1`);
    assert.match(content, /margin bracket/i, `${name} must document W2 margin bracket`);
  }

  const roseLine = teachText.split('\n').find((line) => /Rose = 4 duotone pens/.test(line));
  assert.ok(roseLine, 'TEACH-VIDEO.md must document the locked Rose pens');
  for (const [top, under] of [['#6A4BA8', '#2B1A4F'], ['#FF5FA2', '#6B0F2E'], ['#C9A0FF', '#3D1E7A'], ['#D9C2FF', '#C2187E']]) {
    assert.ok(roseLine.includes(top) && roseLine.includes(under), `Rose pen missing ${top} / ${under}`);
  }
  assert.match(teachText, /N1 Quiet Halo[^\n]*text and equations[^\n]*one[^\n]*halo[^\n]*shapes[^\n]*two[^\n]*layers/i);
  assert.match(motionText, /Night:[^\n]*text\/equations[^\n]*one[^\n]*halo[^\n]*shapes[^\n]*two[^\n]*layers/i);

  // 9. Purged syntax & stale numbers absent across plugin-video/*.md and plugin-motion/SKILL.md
  const pluginVideoDocs = fs.readdirSync(videoDir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => [`plugin-video/${f}`, fs.readFileSync(path.join(videoDir, f), 'utf8')]);
  const allCheckedDocs = [...pluginVideoDocs, ['plugin-motion/SKILL.md', motionText]];

  const bannedPatterns = [
    ['never zoom + swap data', /never\s+zoom\s*\+\s*swap\s+data/i],
    ['no zoom while', /no\s+zoom\s+while/i],
    ['lights every twin', /lights\s+every\s+twin/i],
    ['Ink.cue([', /\bInk\.cue\s*\(\s*\[/],
    ['S.strike', /\bS\.strike\b/],
    ['drawStrike', /\bdrawStrike\b/],
    ['{"at":"post","release":true}', /\{\s*['"]?at['"]?\s*:\s*['"]post['"]\s*,\s*['"]?release['"]?\s*:\s*true\s*\}/],
    ['3-5 pushes ceiling', /\b3\s*[-–—]\s*5\s+pushes\b/i],
  ];
  for (const [fileLabel, content] of allCheckedDocs) {
    for (const [ruleName, re] of bannedPatterns) {
      assert.equal(re.test(content), false, `${fileLabel} must NOT contain purged ${ruleName}`);
    }
  }
  for (const [fileLabel, content] of pluginVideoDocs) {
    assert.equal(/51\s*\/\s*27\s*\/\s*21/.test(content), false, `${fileLabel} must NOT contain wrong softmax numbers 51/27/21`);
    assert.equal(/fifty-one[\s\S]{0,20}twenty-seven[\s\S]{0,20}twenty-one/i.test(content), false, `${fileLabel} must NOT contain wrong softmax words 51/27/21`);
  }

  // 10. Turn-1 read manifest excludes ../ink-motion/SKILL.md
  const firstReadLine = skillText.split(/\r?\n/).find((l) => /\*\*First read/i.test(l));
  assert.ok(firstReadLine, 'plugin-video/SKILL.md must have a **First read** manifest line');
  assert.ok(firstReadLine.includes('SKILL.md') && firstReadLine.includes('TEACH-VIDEO.md'), `First read must list SKILL.md + TEACH-VIDEO.md: ${firstReadLine}`);
  assert.equal(firstReadLine.includes('ink-motion/SKILL.md'), false, `First read must NOT list ink-motion/SKILL.md: ${firstReadLine}`);
  assert.equal(skillText.includes('../ink-motion/SKILL.md'), false, 'plugin-video/SKILL.md must NOT include ../ink-motion/SKILL.md');
});

// ---------- 32. Sprint 6: Removed beat word cap (110-word single-idea beat passes cleanly) ----------
test('32. Sprint 6: removes beat word cap — 110-word single-idea beat with pauses and subCues passes cleanly', () => {
  const longSingleIdeaNarration = [
    'Before we check any table or draw any line, let us look closely at the water tank sitting in front of us on the table right now.',
    '[pause 0.7] Inside the lower pipe, a steady valve lets exactly one tenth of the remaining water flow out during every single minute of the experiment.',
    '[pause point] At minute zero, the upper tank holds eighty liters, so during the first minute one tenth leaves, which is eight liters, leaving seventy-two liters in the tank.',
    '[pause point] During the second minute, the valve still opens for one tenth of what remains, so it removes seven point two liters and leaves sixty-four point eight liters.',
    '[pause point] That is why the drop shrinks every single minute, because less water stays above the pipe. [pause breath]',
  ].join(' ');
  const wordCount = longSingleIdeaNarration.replace(/\[[^\]]+\]/g, ' ').trim().split(/\s+/).length;
  assert.ok(wordCount >= 110, `expected >= 110 words in fixture, got ${wordCount}`);

  const ep = makeTempEpisode({
    assets: {
      anchors: { 'tankProp:valve': { x: 400, y: 380, w: 320, h: 200 } },
      parts: {
        tankProp: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, customPicture: true },
      },
    },
    drawnProps: ['tankProp'],
    episode: {
      meta: { id: 'sprint6-no-word-cap', title: 'Idea-paced long beat', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['tankProp'],
        beats: [{
          id: 's01.a',
          narration: longSingleIdeaNarration,
          shows: [{ claim: 'water tank valve', kind: 'cutaway', cutaway: true, target: 'tankProp', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: { verb: 'center', target: 'tankProp' } },
            { at: 'clause:1', shot: { verb: 'lean', target: 'tankProp:valve', frame: 'tankProp:valve' } },
            { at: 'clause:2', shot: { verb: 'walk', focus: 'tankProp:min1' } },
            { at: 'clause:3', shot: { verb: 'walk', focus: 'tankProp:min2' } },
            { at: 'clause:4', shot: { verb: 'back' } },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  try {
    const res = lintVideoEpisode(ep.dir, { draft: false });
    assert.equal(res.ok, true, `110-word beat must pass without word-cap error: ${JSON.stringify(res.fails)}`);
    assert.deepEqual(res.warns, [], `110-word single-idea beat with pauses/subCues must emit 0 warns: ${JSON.stringify(res.warns)}`);
  } finally {
    ep.cleanup();
  }
});

// ---------- 33. Sprint 6: breath-mid-beat warning ----------
test('33. breath-mid-beat (warn only): warns on mid-beat or duplicate [pause breath]; passes on single beat-end [pause breath]', () => {
  const mk = (narration) => makeTempEpisode({
    assets: {
      anchors: { 'pic:sub': { x: 300, y: 240, w: 320, h: 200 } },
      parts: { pic: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, customPicture: true } },
    },
    drawnProps: ['pic'],
    episode: {
      meta: { id: 'breath-check', title: 'Breath check', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pic'],
        beats: [{
          id: 's01.a',
          narration,
          shows: [{ claim: 'mechanism', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: { verb: 'lean', target: 'pic:sub', frame: 'pic:sub' } },
            { at: 'clause:1', shot: { verb: 'back' } },
          ],
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const mid = mk('First part ends here. [pause breath] Second part continues after it.');
  const dup = mk('First step finishes. [pause point] Second step finishes. [pause breath] [pause breath]');
  const trailingPause = mk('A step. [pause breath]… [pause 0.7]');
  const okEnd = mk('First step finishes clearly. [pause point] Second step settles cleanly. [pause breath]');
  const okPunct = mk('First step finishes clearly. [pause point] Second step settles cleanly. [pause breath].');
  const okUnicodePunct = mk('A step. [pause breath]…');
  try {
    for (const [label, ep] of [['mid-beat', mid], ['duplicate', dup], ['trailing-pause', trailingPause]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      if (label === 'duplicate') {
        assert.equal(res.ok, false, `${label}: stacked trailing pauses > 2.00s must fail stacked-pause-cap`);
        assert.ok(res.fails.length > 0 && res.fails.every((f) => f.rule === 'stacked-pause-cap'), `${label}: expected only stacked-pause-cap fails, got ${JSON.stringify(res.fails)}`);
      } else {
        assert.equal(res.ok, true, `${label}: warn-only rule must not fail: ${JSON.stringify(res.fails)}`);
      }
      const w = res.warns.find((x) => x.rule === 'breath-mid-beat');
      assert.ok(w, `${label}: expected breath-mid-beat warn, got ${JSON.stringify(res.warns)}`);
      assert.ok(w.fix.includes('observed') && w.fix.includes('limit'), `${label}: self-contained fix expected: ${w.fix}`);
    }
    for (const [label, ep] of [['beat-end', okEnd], ['beat-end+punct', okPunct], ['beat-end+unicode-ellipsis', okUnicodePunct]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.filter((x) => x.rule === 'breath-mid-beat').length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    }
  } finally {
    mid.cleanup();
    dup.cleanup();
    trailingPause.cleanup();
    okEnd.cleanup();
    okPunct.cleanup();
    okUnicodePunct.cleanup();
  }
});

// ---------- 34. Sprint 6: static-long-beat warning ----------
test('34. static-long-beat (warn only): warns on >= 3 clauses with < ceil(clauses/2) active subCue clauses; passes when active', () => {
  const mk = (narration, subCues, extraParts = {}, initialParts = ['pic'], beatExtras = {}) => makeTempEpisode({
    assets: {
      anchors: { 'pic:a': { x: 300, y: 240, w: 320, h: 200 } },
      parts: {
        pic: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, customPicture: true },
        ...extraParts,
      },
    },
    drawnProps: ['pic', ...Object.keys(extraParts)],
    episode: {
      meta: { id: 'static-long', title: 'Static long beat', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts,
        beats: [{
          id: 's01.a',
          narration,
          shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
          subCues,
          ...beatExtras,
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const threeClauses = 'One opens cleanly. [pause point] Two explains step. [pause point] Three wraps up. [pause breath]';
  const fourClauses = 'First clause opens cleanly. [pause point] Second clause explains step one. [pause point] Third clause explains step two. [pause point] Fourth clause wraps up. [pause breath]';
  const fiveClauses = 'One opens. [pause point] Two steps. [pause point] Three compares. [pause point] Four checks. [pause point] Five closes. [pause breath]';
  const twoClauses = 'First clause opens cleanly. [pause point] Second clause closes cleanly. [pause breath]';
  const leadingPauseThree = '[pause 0.7] One opens cleanly. [pause point] Two explains step. [pause point] Three wraps up. [pause breath]';
  const twoWithEllipsisTail = 'First step opens cleanly. [pause point] Second step wraps up cleanly. [pause breath]…';

  const bad4 = mk(fourClauses, [
    { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
    { at: 'clause:0:end', shot: { verb: 'back' } },
  ]);
  const bad5 = mk(fiveClauses, [
    { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
    { at: 'clause:2', shot: { verb: 'back' } },
  ]);
  const badNoopReveal = mk(threeClauses, [
    { at: 'clause:0', reveal: [] },
    { at: 'clause:1', reveal: [] },
  ]);
  const badNoopSettled = mk(
    threeClauses,
    [
      { at: 'clause:1', settled: 'pic' },
      { at: 'clause:2', settled: 'pic2' },
    ],
    { pic2: { kind: 'mechanism', box: { x: 240, y: 200, w: 320, h: 200 }, customPicture: true } },
    ['pic', 'pic2'],
  );
  const badRepeatWalk = mk(threeClauses, [
    { at: 'clause:0', shot: { verb: 'walk', focus: 'pic:a' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'pic:a' } },
    { at: 'clause:2', shot: { verb: 'walk', focus: 'pic:a' } },
  ]);
  const badBeatRevealOneSubCue = mk(
    threeClauses,
    [{ at: 'clause:1', shot: { verb: 'walk', focus: 'pic:a' } }],
    {},
    [],
    { reveal: 'pic' },
  );
  const badIdentityScaleCue = mk(threeClauses, [
    { at: 'clause:0', cues: [['scale', 'pic', 1]] },
    { at: 'clause:1', cues: [['scale', 'pic', 1]] },
  ]);
  const badIdentityFadeCue = mk(threeClauses, [
    { at: 'clause:0', cues: [['fade', 'pic', 1]] },
    { at: 'clause:1', cues: [['fade', 'pic', { to: 1 }]] },
  ]);
  const goodEffectiveScaleFadeCue = mk(threeClauses, [
    { at: 'clause:0', cues: [['scale', 'pic', 1.2]] },
    { at: 'clause:1', cues: [['fade', 'pic', { to: 0.4 }]] },
  ]);
  const goodRejectedThenSettled = mk(threeClauses, [
    { at: 'clause:0', rejected: ['pic'] },
    { at: 'clause:1', settled: 'pic' },
  ]);
  const goodBeatRevealTwoSubCues = mk(
    threeClauses,
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
    {},
    [],
    { reveal: 'pic' },
  );
  const goodLeadingPause = mk(
    leadingPauseThree,
    [
      { at: 'pause:1:mid', reveal: 'p2' },
      { at: 'pause:2:mid', reveal: 'p3' },
    ],
    {
      p2: { kind: 'mechanism', box: { x: 240, y: 200, w: 320, h: 200 }, customPicture: true },
      p3: { kind: 'mechanism', box: { x: 640, y: 200, w: 320, h: 200 }, customPicture: true },
    },
  );
  const goodEllipsisTail = mk(twoWithEllipsisTail, [
    { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
    { at: 'clause:0:end', shot: { verb: 'back' } },
  ]);
  const good4 = mk(fourClauses, [
    { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
    { at: 'clause:2', shot: { verb: 'back' } },
  ]);
  const good2 = mk(twoClauses, [
    { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
    { at: 'clause:0:end', shot: { verb: 'back' } },
  ]);
  try {
    const rBad4 = lintVideoEpisode(bad4.dir, { draft: false });
    assert.equal(rBad4.ok, true);
    const w4 = rBad4.warns.find((x) => x.rule === 'static-long-beat');
    assert.ok(w4 && w4.fix.includes('1/4') && w4.fix.includes('>= 2'), JSON.stringify(rBad4.warns));

    const rBad5 = lintVideoEpisode(bad5.dir, { draft: false });
    assert.equal(rBad5.ok, true);
    const w5 = rBad5.warns.find((x) => x.rule === 'static-long-beat');
    assert.ok(w5 && w5.fix.includes('2/5') && w5.fix.includes('>= 3'), JSON.stringify(rBad5.warns));

    const rNoop = lintVideoEpisode(badNoopReveal.dir, { draft: false });
    assert.equal(rNoop.ok, true);
    const wNoop = rNoop.warns.find((x) => x.rule === 'static-long-beat');
    assert.ok(wNoop && wNoop.fix.includes('0/3'), `two reveal:[] must warn 0/3: ${JSON.stringify(rNoop.warns)}`);

    const rNoopSettled = lintVideoEpisode(badNoopSettled.dir, { draft: false });
    assert.equal(rNoopSettled.ok, true, JSON.stringify(rNoopSettled.fails));
    const wNoopSettled = rNoopSettled.warns.find((x) => x.rule === 'static-long-beat');
    assert.ok(wNoopSettled && wNoopSettled.fix.includes('0/3'), `two no-op settled must warn 0/3: ${JSON.stringify(rNoopSettled.warns)}`);

    const rRepWalk = lintVideoEpisode(badRepeatWalk.dir, { draft: false });
    assert.equal(rRepWalk.ok, true);
    const wRepWalk = rRepWalk.warns.find((x) => x.rule === 'static-long-beat');
    assert.ok(wRepWalk && wRepWalk.fix.includes('1/3'), `identical walk cues must warn 1/3: ${JSON.stringify(rRepWalk.warns)}`);

    const rBeatInit = lintVideoEpisode(badBeatRevealOneSubCue.dir, { draft: false });
    assert.equal(rBeatInit.ok, true);
    const wBeatInit = rBeatInit.warns.find((x) => x.rule === 'static-long-beat');
    assert.ok(wBeatInit && wBeatInit.fix.includes('1/3') && wBeatInit.fix.includes('>= 2'), `beat-level reveal must not supply a subCue change: ${JSON.stringify(rBeatInit.warns)}`);

    for (const [label, ep] of [['identity-scale', badIdentityScaleCue], ['identity-fade', badIdentityFadeCue]]) {
      const rId = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(rId.ok, true, `${label}: ${JSON.stringify(rId.fails)}`);
      const wId = rId.warns.find((x) => x.rule === 'static-long-beat');
      assert.ok(wId && wId.fix.includes('0/3'), `${label}: identity cue must still warn 0/3, got ${JSON.stringify(rId.warns)}`);
    }

    for (const [label, ep] of [
      ['4-clause-2-active', good4],
      ['2-clause-skips', good2],
      ['leading-pause-2-reveals', goodLeadingPause],
      ['ellipsis-tail-2-clauses', goodEllipsisTail],
      ['beat-reveal-with-2-subcues', goodBeatRevealTwoSubCues],
      ['rejected-then-settled', goodRejectedThenSettled],
      ['effective-scale-fade-cues', goodEffectiveScaleFadeCue],
    ]) {
      const rOk = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(rOk.ok, true, `${label}: ${JSON.stringify(rOk.fails)}`);
      assert.equal(rOk.warns.filter((x) => x.rule === 'static-long-beat').length, 0, `${label}: ${JSON.stringify(rOk.warns)}`);
    }
  } finally {
    bad4.cleanup();
    bad5.cleanup();
    badNoopReveal.cleanup();
    badNoopSettled.cleanup();
    badRepeatWalk.cleanup();
    badBeatRevealOneSubCue.cleanup();
    badIdentityScaleCue.cleanup();
    badIdentityFadeCue.cleanup();
    goodEffectiveScaleFadeCue.cleanup();
    goodRejectedThenSettled.cleanup();
    goodBeatRevealTwoSubCues.cleanup();
    goodLeadingPause.cleanup();
    goodEllipsisTail.cleanup();
    good4.cleanup();
    good2.cleanup();
  }
});

// ---------- 35. Sprint 6: multi-idea-beat soft warning ----------
test('35. multi-idea-beat (warn only): warns with "split into two beats" on >= 2 new terms; skips repeated terms and common bold emphasis', () => {
  const mk = (beats) => makeTempEpisode({
    assets: {
      anchors: { 'pic:a': { x: 300, y: 240, w: 320, h: 200 } },
      parts: { pic: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, customPicture: true } },
    },
    drawnProps: ['pic'],
    episode: {
      meta: { id: 'multi-idea', title: 'Multi-idea beat check', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{ id: 's01', initialParts: ['pic'], beats }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const twoSpoken = mk([{
    id: 's01.a',
    narration: 'This waiting time is called the half-life. [pause point] Later, this falling shape is called exponential decay. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const twoBold = mk([{
    id: 's01.a',
    narration: 'Here **sensitivity** measures caught cases, [pause point] while **specificity** measures cleared healthy cases. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const shortMixedBold = mk([{
    id: 's01.a',
    narration: 'We measure **pH** first, [pause point] and then check **pKa** right beside it. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const personNamesOk = mk([{
    id: 's01.a',
    narration: 'She is called Alice. He is called Bob. [pause point] Watch their water glasses drain. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const singleCharBold = mk([{
    id: 's01.a',
    narration: 'We compare **x** and **y**. [pause point] Look closely at both. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const longDeclaredTerms = mk([{
    id: 's01.a',
    terms: ['average treatment effect on treated', 'average treatment effect on controls'],
    narration: 'Look at how both groups compare here. [pause point] Keep both effects distinct. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const petNamesOk = mk([{
    id: 's01.a',
    narration: 'The first cat is called mittens. The second cat is called socks. [pause point] Watch them nap. [pause breath]',
    shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  }]);
  const cleanSplit = mk([
    {
      id: 's01.a',
      narration: 'This four-hour wait is called the **half-life**, and it is **not** a fixed milligram amount. [pause point] Watch one full glass drain. [pause breath]',
      shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
        { at: 'clause:1', shot: { verb: 'back' } },
      ],
    },
    {
      id: 's01.b',
      narration: 'Remember that the half-life stays steady, [pause point] so this repeating drop is called **exponential decay** and it **never** hits zero. [pause breath]',
      shows: [{ claim: 'pic', target: 'pic', at: 'clause:0' }],
      subCues: [
        { at: 'clause:0', shot: { verb: 'walk', focus: 'pic:a' } },
        { at: 'clause:1', shot: { verb: 'back' } },
      ],
    },
  ]);

  try {
    for (const [label, ep] of [
      ['spoken-frames', twoSpoken],
      ['bold-terms', twoBold],
      ['mixed-case-bold-pH-pKa', shortMixedBold],
      ['single-char-bold-x-y', singleCharBold],
      ['long-declared-terms', longDeclaredTerms],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: soft warn must not fail: ${JSON.stringify(res.fails)}`);
      const w = res.warns.find((x) => x.rule === 'multi-idea-beat');
      assert.ok(w, `${label}: expected multi-idea-beat warn, got ${JSON.stringify(res.warns)}`);
      assert.ok(w.fix.includes('split into two beats'), `${label}: fix must say "split into two beats": ${w.fix}`);
      if (label === 'mixed-case-bold-pH-pKa') {
        assert.ok(w.msg.includes('pH') && w.msg.includes('pKa'), `must keep pH and pKa: ${w.msg}`);
      } else if (label === 'single-char-bold-x-y') {
        assert.ok(w.msg.includes('x') && w.msg.includes('y'), `must keep x and y: ${w.msg}`);
      } else if (label === 'long-declared-terms') {
        assert.ok(w.msg.includes('average treatment effect on treated') && w.msg.includes('average treatment effect on controls'), `must keep full declared terms: ${w.msg}`);
      }
    }
    for (const [label, ep] of [['clean-split', cleanSplit], ['person-names', personNamesOk], ['pet-names', petNamesOk]]) {
      const rOk = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(rOk.ok, true, `${label}: ${JSON.stringify(rOk.fails)}`);
      assert.equal(rOk.warns.filter((x) => x.rule === 'multi-idea-beat').length, 0, `${label}: ${JSON.stringify(rOk.warns)}`);
    }
  } finally {
    twoSpoken.cleanup();
    twoBold.cleanup();
    shortMixedBold.cleanup();
    singleCharBold.cleanup();
    longDeclaredTerms.cleanup();
    personNamesOk.cleanup();
    petNamesOk.cleanup();
    cleanSplit.cleanup();
  }
});

// ---------- 36. Sprint 6 Q-B: think-hold-too-short & think-prompt-length ----------
test('36. Q-B think stops: enforces holds.postSec >= 3.5 (ERROR) and prompt length (>14 WARN, >18 words or >110 chars ERROR)', () => {
  const mk = (beatPatch, numbers = null, cues = null) => makeTempEpisode({
    numbers,
    cues,
    assets: {
      anchors: { 'pic:a': { x: 300, y: 240, w: 320, h: 200 } },
      parts: { pic: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, customPicture: true } },
    },
    drawnProps: ['pic'],
    episode: {
      meta: { id: 'qb-think-check', title: 'Q-B checks', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pic'],
        beats: [{
          id: 's01.a',
          narration: 'Look at the first glass closely. [pause point] Now make a prediction before we open the tap. [pause breath]',
          shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
            { at: 'clause:1', shot: { verb: 'back' } },
          ],
          ...beatPatch,
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const stageCtx = vm.createContext({ Ink: {}, console: { log() {}, warn() {}, error() {} } });
  stageCtx.window = stageCtx;
  stageCtx.globalThis = stageCtx;
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'cue.js'), 'utf8'), stageCtx);
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'video-stage.js'), 'utf8'), stageCtx);
  const compileStopBeat = (epObj, numbersObj = null, cuesObj = null) => {
    const tl = stageCtx.Ink.video.compileTimeline(epObj, cuesObj);
    const paintedPrompts = tl.thinkOps.map((op) => {
      const interp = numbersObj ? stageCtx.Ink.video.interpolateString(op.prompt, numbersObj) : op.prompt;
      return String(interp != null ? interp : 'What happens next?').trim() || 'What happens next?';
    });
    return { tl, beat0: tl.beats[0], rawBeat0: epObj.scenes[0].beats[0], paintedPrompts };
  };

  const shortHold = mk({ think: { prompt: 'How much medicine stays at hour eight?', target: 'pic' }, holds: { leadSec: 0.3, postSec: 2.0 } });
  const activePostHoldShort = mk({ think: { prompt: 'What happens next?' }, holds: { leadSec: 0.3, postSec: 1.2 } });
  const activeAudioHoldShort = mk({ think: { prompt: 'What happens next?' }, audioHold: 1.2 });
  const activeBeatHoldSecShort = mk({ think: { prompt: 'What happens next?' }, holdSec: 1.2 });
  const interpHoldShort = mk({ think: { prompt: 'What happens next?' }, holds: { postSec: '{toy.h}' } }, { toy: { h: 1.2 } });
  const interpHoldOk = mk({ think: { prompt: 'What happens next?' }, holds: { postSec: '{toy.h}' } }, { toy: { h: 4.5 } });
  const subCueEarlyLongOk = mk({
    holds: { leadSec: 0.3, postSec: 1.2 },
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' }, think: { prompt: 'What happens next?' } },
    ],
  });
  const subCueVoiceEndNoHold = mk({
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
      { at: 'voiceEnd', think: 'Which bin?' },
    ],
  });
  const subCueLateShortHold = mk({
    holds: { leadSec: 0.3, postSec: 0.2 },
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
      { at: 'voiceEnd', think: 'Which bin?' },
    ],
  });
  const synthCuesShortSub = {
    beats: {
      's01.a': {
        beatId: 's01.a',
        durSec: 10.5,
        leadSec: 0.3,
        holdSec: 0.8,
        clauses: [
          { index: 0, text: 'Look at the first glass closely.', beatStartSec: 0, beatEndSec: 2.8 },
          { index: 1, text: 'Now make a prediction before we open the tap.', beatStartSec: 4.1, beatEndSec: 7.7 },
        ],
        pauses: [
          { index: 0, beatStartSec: 2.8, beatEndSec: 4.1 },
          { index: 1, beatStartSec: 7.7, beatEndSec: 9.4 },
        ],
      },
    },
  };
  const subCueWithCuesShort = mk({
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' } },
      { at: 'voiceEnd', think: 'Which bin?' },
    ],
  }, null, synthCuesShortSub);
  const subCueWithCuesEarlyOk = mk({
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
      { at: 'clause:1', shot: { verb: 'back' }, think: 'Which bin?' },
    ],
  }, null, synthCuesShortSub);
  const shadowedHoldOk = mk({ compute: { prompt: 'Compute remaining mg.' }, holds: { leadSec: 0.3, postSec: 4.5 }, audioHold: 1.2 });
  const nestedThinkHoldsIgnored = mk({ think: { prompt: 'What happens next?', holds: { postSec: 1.2 } } });
  const nestedComputeHoldSecIgnored = mk({ stop: 'compute', compute: { prompt: 'Compute remaining mg.', holdSec: 1.8 } });
  const hold35 = mk({ stop: 'predict', predict: { prompt: 'How much stays at hour eight?' }, holds: { leadSec: 0.3, postSec: 3.5 } });
  const hold45 = mk({ think: { prompt: 'How much stays at hour eight?', target: 'pic' }, holds: { leadSec: 0.3, postSec: 4.5 } });
  const holdOmitted = mk({ stop: 'compute', compute: { prompt: 'Compute the remaining milligrams after two halvings.' } });

  const warn15 = mk({
    think: { prompt: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen?', target: 'pic' },
  });
  const nineteenWords = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen?';
  const err19 = mk({ think: { prompt: nineteenWords, target: 'pic' } });
  const err19Q = mk({ think: { q: nineteenWords, target: 'pic' } });
  const err19Str = mk({ think: nineteenWords });
  const strPredict19 = mk({ predict: nineteenWords });
  const strCompute19 = mk({ compute: nineteenWords });
  const objCompute19 = mk({ compute: { prompt: nineteenWords, target: 'pic' } });
  const strPredictOk = mk({ predict: 'How much stays now?' });
  const strComputeOk = mk({ compute: 'Compute half of eighty.' });
  const emptyInterpPromptFallsBackToQ = mk(
    { think: { prompt: '{toy.p}', q: nineteenWords, target: 'pic' } },
    { toy: { p: '' } },
  );
  const spacePromptShadowsLongQ = mk({ think: { prompt: ' ', q: nineteenWords, target: 'pic' } });
  const err115Chars = mk(
    { think: { prompt: 'Predict {calc.desc} now?', target: 'pic' } },
    { calc: { desc: 'supercalifragilisticexpialidocious measurement reading across calibration chamber number seventeen today' } },
  );
  const ok12Words68Chars = mk({
    think: { prompt: 'If half clears every four hours, how much remains at eight hours?', target: 'pic' },
  });
  const badStopTarget = mk({ stop: { kind: 'predict', prompt: 'What stays at hour eight?', target: 'missingPart' } });
  const okStopTarget = mk({ stop: { kind: 'predict', prompt: 'What stays at hour eight?', target: 'pic' } });

  try {
    const rShort = lintVideoEpisode(shortHold.dir, { draft: false });
    assert.equal(rShort.ok, false);
    const fHold = rShort.fails.find((f) => f.rule === 'think-hold-too-short');
    assert.ok(fHold && fHold.msg.includes('2') && fHold.fix.includes('3.5'), JSON.stringify(rShort.fails));

    // M3 runtime parity: active beat-level hold fields clamp to 3.5s in compileTimeline and error in lint
    const activePostEp = JSON.parse(fs.readFileSync(path.join(activePostHoldShort.dir, 'episode.json'), 'utf8'));
    const activePostRt = compileStopBeat(activePostEp);
    assert.equal(activePostRt.beat0.holdSec, 3.5, 'stage runtime clamps active beat holds.postSec: 1.2 to 3.5s');
    assert.equal(resolveBeatHoldSec(activePostRt.rawBeat0), 3.5, 'audio runtime clamps active beat holds.postSec: 1.2 to 3.5s');
    for (const [label, ep, expectSuffix] of [
      ['active-holds-postSec', activePostHoldShort, '.holds.postSec'],
      ['active-audioHold', activeAudioHoldShort, '.audioHold'],
      ['active-holdSec', activeBeatHoldSecShort, '.holdSec'],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected think-hold-too-short error`);
      const f = res.fails.find((x) => x.rule === 'think-hold-too-short');
      assert.ok(f && f.field.endsWith(expectSuffix) && f.fix.includes('3.5'), `${label}: ${JSON.stringify(res.fails)}`);
    }

    // M3 interpolated hold candidates + subCue-only hold severity (WARN, not ERROR)
    const interpShortEp = JSON.parse(fs.readFileSync(path.join(interpHoldShort.dir, 'episode.json'), 'utf8'));
    assert.equal(resolveBeatHoldSec(interpolateEpisodeWithNumbers(interpShortEp, { toy: { h: 1.2 } }).scenes[0].beats[0]), 3.5, 'audio interpolates {toy.h}=1.2 and clamps to 3.5s');
    const rInterpShort = lintVideoEpisode(interpHoldShort.dir, { draft: false });
    assert.equal(rInterpShort.ok, false, 'interpolated {toy.h}=1.2 on beat-level think must error');
    const fInterpShort = rInterpShort.fails.find((x) => x.rule === 'think-hold-too-short');
    assert.ok(fInterpShort && fInterpShort.field.endsWith('.holds.postSec') && fInterpShort.msg.includes('1.2'), JSON.stringify(rInterpShort.fails));

    // Sol M3: subCue clamped card duration vs 3.5s minimum (parity with Ink.video.compileTimeline)
    const earlySubEp = JSON.parse(fs.readFileSync(path.join(subCueEarlyLongOk.dir, 'episode.json'), 'utf8'));
    const earlySubRt = compileStopBeat(earlySubEp);
    assert.ok(earlySubRt.tl.thinkOps[0].t1 - earlySubRt.tl.thinkOps[0].t0 >= 3.5, 'stage compiles early subCue >= 3.5s');
    const rEarlySub = lintVideoEpisode(subCueEarlyLongOk.dir, { draft: false });
    assert.equal(rEarlySub.ok, true, `early subCue with >= 3.5s card duration must pass: ${JSON.stringify(rEarlySub.fails)}`);
    assert.equal(rEarlySub.warns.length, 0);

    for (const [label, ep, cuesObj] of [
      ['subcue-voiceEnd-no-hold', subCueVoiceEndNoHold, null],
      ['subcue-late-short-hold', subCueLateShortHold, null],
      ['subcue-cues-short', subCueWithCuesShort, synthCuesShortSub],
    ]) {
      const epJson = JSON.parse(fs.readFileSync(path.join(ep.dir, 'episode.json'), 'utf8'));
      const rt = compileStopBeat(epJson, null, cuesObj);
      const cardDur = rt.tl.thinkOps[0] ? (rt.tl.thinkOps[0].t1 - rt.tl.thinkOps[0].t0) : 0;
      assert.ok(cardDur < 3.5, `${label}: expected stage card duration < 3.5s, got ${cardDur}`);
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected ERROR think-hold-too-short`);
      const f = res.fails.find((x) => x.rule === 'think-hold-too-short');
      assert.ok(
        f && f.msg.includes('3.5') && f.fix.includes('holds.postSec >= 3.5'),
        `${label}: ${JSON.stringify(res.fails)}`,
      );
    }

    const cuesEarlyEp = JSON.parse(fs.readFileSync(path.join(subCueWithCuesEarlyOk.dir, 'episode.json'), 'utf8'));
    const cuesEarlyRt = compileStopBeat(cuesEarlyEp, null, synthCuesShortSub);
    assert.ok(cuesEarlyRt.tl.thinkOps[0].t1 - cuesEarlyRt.tl.thinkOps[0].t0 >= 3.5);
    const rCuesEarly = lintVideoEpisode(subCueWithCuesEarlyOk.dir, { draft: false });
    assert.equal(rCuesEarly.ok, true, `cues.json early subCue >= 3.5s must pass: ${JSON.stringify(rCuesEarly.fails)}`);

    // M3 runtime parity: nested hold fields ignored by both audio & video runtimes do NOT trigger think-hold-too-short
    const nestedThinkEp = JSON.parse(fs.readFileSync(path.join(nestedThinkHoldsIgnored.dir, 'episode.json'), 'utf8'));
    const nestedThinkRt = compileStopBeat(nestedThinkEp);
    assert.equal(nestedThinkRt.beat0.holdSec, 4.5, 'stage ignores nested think.holds.postSec and uses 4.5s');
    assert.equal(resolveBeatHoldSec(nestedThinkRt.rawBeat0), 4.5, 'audio ignores nested think.holds.postSec and uses 4.5s');

    const nestedComputeEp = JSON.parse(fs.readFileSync(path.join(nestedComputeHoldSecIgnored.dir, 'episode.json'), 'utf8'));
    const nestedComputeRt = compileStopBeat(nestedComputeEp);
    assert.equal(nestedComputeRt.beat0.holdSec, 6.5, 'stage ignores nested compute.holdSec and uses 6.5s');
    assert.equal(resolveBeatHoldSec(nestedComputeRt.rawBeat0), 6.5, 'audio ignores nested compute.holdSec and uses 6.5s');

    const shadowedEp = JSON.parse(fs.readFileSync(path.join(shadowedHoldOk.dir, 'episode.json'), 'utf8'));
    const shadowedRt = compileStopBeat(shadowedEp);
    assert.equal(shadowedRt.beat0.holdSec, 4.5, 'stage prefers holds.postSec 4.5 over audioHold 1.2');
    assert.equal(resolveBeatHoldSec(shadowedRt.rawBeat0), 4.5, 'audio prefers holds.postSec 4.5 over audioHold 1.2');

    for (const [label, ep] of [
      ['interp-hold-4.5s', interpHoldOk],
      ['nested-think-holds-ignored', nestedThinkHoldsIgnored],
      ['nested-compute-holdSec-ignored', nestedComputeHoldSecIgnored],
      ['shadowed-audioHold', shadowedHoldOk],
      ['3.5s', hold35],
      ['4.5s', hold45],
      ['omitted', holdOmitted],
      ['12w-68c', ok12Words68Chars],
      ['stop-target-ok', okStopTarget],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    }

    const rWarn15 = lintVideoEpisode(warn15.dir, { draft: false });
    assert.equal(rWarn15.ok, true, `15-word prompt must only warn: ${JSON.stringify(rWarn15.fails)}`);
    const w15 = rWarn15.warns.find((w) => w.rule === 'think-prompt-length');
    assert.ok(w15 && w15.msg.includes('15 words') && w15.fix.includes('14'), JSON.stringify(rWarn15.warns));

    for (const [label, ep, expectSuffix] of [
      ['think.prompt', err19, '.think.prompt'],
      ['think.q', err19Q, '.think.q'],
      ['string-think', err19Str, '.think'],
      ['string-predict', strPredict19, '.predict'],
      ['string-compute', strCompute19, '.compute'],
      ['compute.prompt', objCompute19, '.compute.prompt'],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected error`);
      const f = res.fails.find((x) => x.rule === 'think-prompt-length');
      assert.ok(f && f.field.endsWith(expectSuffix) && f.msg.includes('19 words') && f.fix.includes('18') && f.fix.includes('110'), `${label}: ${JSON.stringify(res.fails)}`);
    }

    // M4 + Team 2 resolveBeatStop runtime parity: stage skips whitespace-only prompt to select q, and honors string predict/compute
    const emptyPromptEp = JSON.parse(fs.readFileSync(path.join(emptyInterpPromptFallsBackToQ.dir, 'episode.json'), 'utf8'));
    const emptyPromptRt = compileStopBeat(emptyPromptEp, { toy: { p: '' } });
    assert.equal(emptyPromptRt.tl.thinkOps[0].prompt, '{toy.p}', 'stage selects raw non-empty prompt before interpolation');
    assert.equal(emptyPromptRt.paintedPrompts[0], 'What happens next?', 'stage paints default question when interpolated prompt is empty');
    const rEmptyPrompt = lintVideoEpisode(emptyInterpPromptFallsBackToQ.dir, { draft: false });
    assert.equal(rEmptyPrompt.ok, true, `empty interpolated prompt must pass (stage paints default): ${JSON.stringify(rEmptyPrompt.fails)}`);
    assert.equal(rEmptyPrompt.warns.filter((w) => w.rule === 'think-prompt-length').length, 0);

    const spacePromptEp = JSON.parse(fs.readFileSync(path.join(spacePromptShadowsLongQ.dir, 'episode.json'), 'utf8'));
    const spacePromptRt = compileStopBeat(spacePromptEp);
    assert.equal(spacePromptRt.tl.thinkOps[0].prompt, nineteenWords, 'stage skips whitespace-only prompt and falls through to q');
    const rSpacePrompt = lintVideoEpisode(spacePromptShadowsLongQ.dir, { draft: false });
    assert.equal(rSpacePrompt.ok, false, 'whitespace-only prompt falling through to 19-word q must error');
    const fSpace = rSpacePrompt.fails.find((f) => f.rule === 'think-prompt-length');
    assert.ok(fSpace && fSpace.field.endsWith('.think.q'), JSON.stringify(rSpacePrompt.fails));

    const strPredictEp = JSON.parse(fs.readFileSync(path.join(strPredict19.dir, 'episode.json'), 'utf8'));
    const strPredictRt = compileStopBeat(strPredictEp);
    assert.equal(strPredictRt.paintedPrompts[0], nineteenWords, 'stage reads string-valued predict per resolveBeatStop');

    const strComputeEp = JSON.parse(fs.readFileSync(path.join(strCompute19.dir, 'episode.json'), 'utf8'));
    const strComputeRt = compileStopBeat(strComputeEp);
    assert.equal(strComputeRt.paintedPrompts[0], nineteenWords, 'stage reads string-valued compute per resolveBeatStop');

    for (const [label, ep] of [['string-predict-ok', strPredictOk], ['string-compute-ok', strComputeOk]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    }

    const rErrChars = lintVideoEpisode(err115Chars.dir, { draft: false });
    assert.equal(rErrChars.ok, false);
    const fChars = rErrChars.fails.find((f) => f.rule === 'think-prompt-length');
    assert.ok(fChars && fChars.msg.includes('chars') && fChars.fix.includes('<= 18 words') && fChars.fix.includes('<= 110 chars'), JSON.stringify(rErrChars.fails));

    const rBadStopTarget = lintVideoEpisode(badStopTarget.dir, { draft: false });
    assert.equal(rBadStopTarget.ok, false, 'unknown stop.target must fail target validation');
    assert.ok(
      rBadStopTarget.fails.some((f) => f.field && f.field.endsWith('.stop.target')),
      JSON.stringify(rBadStopTarget.fails),
    );
  } finally {
    shortHold.cleanup();
    activePostHoldShort.cleanup();
    activeAudioHoldShort.cleanup();
    activeBeatHoldSecShort.cleanup();
    interpHoldShort.cleanup();
    interpHoldOk.cleanup();
    subCueEarlyLongOk.cleanup();
    subCueVoiceEndNoHold.cleanup();
    subCueLateShortHold.cleanup();
    subCueWithCuesShort.cleanup();
    subCueWithCuesEarlyOk.cleanup();
    shadowedHoldOk.cleanup();
    nestedThinkHoldsIgnored.cleanup();
    nestedComputeHoldSecIgnored.cleanup();
    hold35.cleanup();
    hold45.cleanup();
    holdOmitted.cleanup();
    warn15.cleanup();
    err19.cleanup();
    err19Q.cleanup();
    err19Str.cleanup();
    strPredict19.cleanup();
    strCompute19.cleanup();
    objCompute19.cleanup();
    strPredictOk.cleanup();
    strComputeOk.cleanup();
    emptyInterpPromptFallsBackToQ.cleanup();
    spacePromptShadowsLongQ.cleanup();
    err115Chars.cleanup();
    ok12Words68Chars.cleanup();
    badStopTarget.cleanup();
    okStopTarget.cleanup();
  }
});

// ---------- 37. Sprint 6 E-A: equation-focus-missing-twins ----------
test('37. E-A equation-focus-missing-twins: flags dimmed non-equation picture without twins (s02.a pattern); passes with twins, twins:[], or solo eq', () => {
  const mk = (subCues, { soloEq = false, initialParts = [], extraAssets = '', extraParts = {} } = {}) => makeTempEpisode({
    assetsSrc: `
      globalThis.__INK_VIDEO_ASSETS = {
        anchors: { 'cups:g2': { x: 400, y: 420, w: 420, h: 360 } },
        parts: {
          ${soloEq ? '' : "cups: { kind: 'figure', box: { x: 120, y: 310, w: 1680, h: 680 }, draw(S) { S.circle(800, 420, 32); } },"}
          eq: {
            kind: 'equation',
            box: { x: 160, y: 40, w: 1300, h: 240 },
            math: { x: 810, y: 160, tex: 'C(t) = \\\\focus{c0}{C_0} \\\\times \\\\focus{half}{\\\\left(\\\\dfrac{1}{2}\\\\right)}^\\\\focus{n}{n}' },
          },
          ${extraAssets}
        },
      };
    `,
    episode: {
      meta: { id: 'ea-twins-check', title: 'Equation twins', prereqKnows: 2, angles: fullAngles('s02.a') },
      scenes: [{
        id: 's02',
        initialParts,
        beats: [{
          id: 's02.a',
          formulaPart: 'eq',
          narration: 'Here is the rule. [pause 0.7] C zero is the starting dose. [pause point] One half is the share kept each step. [pause point] And n counts how many steps happened. [pause point] Watch step two up close. [pause point] Now step back wide. [pause breath]',
          shows: [{ claim: 'equation and cups', kind: 'cutaway', cutaway: true, target: 'eq', at: 'clause:0' }],
          subCues,
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const missingTwins = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'cut', to: ['eq', 'cups'], focus: 'eq' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0' } },
    { at: 'clause:2', shot: { verb: 'walk', focus: 'eq:half' } },
    { at: 'clause:3', shot: { verb: 'walk', focus: 'eq:n' } },
    { at: 'clause:4', shot: { verb: 'lean', target: 'cups:g2', frame: 'cups:g2' } },
    { at: 'clause:5', shot: { verb: 'back' } },
  ]);
  const withTwins = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'cut', to: ['eq', 'cups'], focus: 'eq' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0', twins: ['cups:g0'] } },
    { at: 'clause:2', shot: { verb: 'walk', focus: 'eq:half', twins: ['cups:g1'] } },
    { at: 'clause:3', shot: { verb: 'walk', focus: 'eq:n', twins: ['cups:g2'] } },
    { at: 'clause:4', shot: { verb: 'lean', target: 'cups:g2', frame: 'cups:g2' } },
    { at: 'clause:5', shot: { verb: 'back' } },
  ]);
  const withOptOut = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'cut', to: ['eq', 'cups'], focus: 'eq' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0', twins: [] } },
    { at: 'clause:2', shot: { verb: 'walk', focus: 'eq:half', twins: [] } },
    { at: 'clause:3', shot: { verb: 'walk', focus: 'eq:n', twins: [] } },
    { at: 'clause:4', shot: { verb: 'lean', target: 'cups:g2', frame: 'cups:g2' } },
    { at: 'clause:5', shot: { verb: 'back' } },
  ]);
  const soloEquation = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'cut', to: 'eq', focus: 'eq' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0' } },
    { at: 'clause:2', shot: { verb: 'walk', focus: 'eq:half' } },
    { at: 'clause:3', shot: { verb: 'walk', focus: 'eq:n' } },
    { at: 'clause:4', shot: { verb: 'lean', target: 'eq', frame: { x: 200, y: 80, w: 300, h: 160 } } },
    { at: 'clause:5', shot: { verb: 'back' } },
  ], { soloEq: true });

  // M5a: temporary cut to ['eq', 'cups'] with returnAt: 'clause:2' + eq:c0 focus on clause:1 -> ERROR
  const tempCutMissingTwins = mk([
    { at: 'clause:0', shot: { verb: 'cut', to: ['eq', 'cups'], returnAt: 'clause:2' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0' } },
  ]);
  // M5b: eq:c0 focus on clause:0 carried when cups is revealed on clause:1 -> ERROR
  const carriedFocusOnReveal = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'walk', focus: 'eq:c0' } },
    { at: 'clause:1', reveal: 'cups' },
    { at: 'clause:2', release: true },
  ]);
  // M6a: spotlight dim: 1 -> PASS
  const dimOnePass = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'cut', to: ['eq', 'cups'], focus: 'eq' } },
    { at: 'clause:1', spotlight: { target: 'eq:c0', dim: 1 } },
    { at: 'clause:2', spotlight: { target: 'eq:half', dim: 1 } },
    { at: 'clause:3', spotlight: { target: 'eq:n', dim: 1 } },
    { at: 'clause:4', shot: { verb: 'lean', target: 'cups:g2', frame: 'cups:g2' } },
    { at: 'clause:5', shot: { verb: 'back', release: true } },
  ]);
  // M6b: twins: null does NOT suppress -> ERROR
  const nullTwinsFail = mk([
    { at: 'clause:0', reveal: 'eq', shot: { verb: 'cut', to: ['eq', 'cups'], focus: 'eq' } },
    { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0', twins: null } },
  ]);
  // M6c: @tag on partA must NOT mask separate dimmed picture partB -> ERROR flagging partB (not partA)
  const perPartTagFail = mk(
    [
      { at: 'clause:0', reveal: ['eq', 'partA', 'partB'], focus: ['eq:c0', '@pair'] },
    ],
    {
      extraAssets: `
        partA: { kind: 'figure', box: { x: 120, y: 310, w: 600, h: 400 }, draw(S, pState, ctx) { S.circle(300, 400, 50, ctx.spot('@pair')); } },
        partB: { kind: 'figure', box: { x: 820, y: 310, w: 600, h: 400 }, draw(S, pState, ctx) { S.circle(900, 400, 50, ctx.spot('other')); } },
      `,
    },
  );

  // New Major: semantic part states chosen vs rejected -> settled verified against real Ink.video.evaluateFrame
  const chosenPartLit = mk(
    [
      { at: 'clause:0', chosen: ['cups'] },
      { at: 'clause:1', shot: { verb: 'walk', focus: 'eq:c0' } },
      { at: 'clause:2', shot: { verb: 'lean', target: 'cups:g2', frame: 'cups:g2' } },
      { at: 'clause:3', shot: { verb: 'back' } },
    ],
    { initialParts: ['eq', 'cups'] },
  );
  const rejectedThenSettled = mk(
    [
      { at: 'clause:0', rejected: ['cups'] },
      { at: 'clause:1', settled: ['cups'] },
      { at: 'clause:2', shot: { verb: 'walk', focus: 'eq:c0' } },
    ],
    { initialParts: ['eq', 'cups'] },
  );

  try {
    const stageCtx = vm.createContext({ Ink: {}, console: { log() {}, warn() {}, error() {} } });
    stageCtx.window = stageCtx;
    stageCtx.globalThis = stageCtx;
    vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'cue.js'), 'utf8'), stageCtx);
    vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'video-stage.js'), 'utf8'), stageCtx);
    const resolvedStageAssets = {
      parts: {
        cups: { kind: 'figure', box: { x: 120, y: 310, w: 1680, h: 680 } },
        eq: { kind: 'equation', box: { x: 160, y: 40, w: 1300, h: 240 }, math: { x: 810, y: 160, tex: '\\focus{c0}{C_0}' } },
      },
      anchors: {
        cups: { x: 120, y: 310, w: 1680, h: 680 },
        'cups:g2': { x: 400, y: 420, w: 420, h: 360 },
        eq: { x: 160, y: 40, w: 1300, h: 240 },
      },
      order: ['cups', 'eq'],
    };

    const chosenEp = JSON.parse(fs.readFileSync(path.join(chosenPartLit.dir, 'episode.json'), 'utf8'));
    const chosenTl = stageCtx.Ink.video.compileTimeline(chosenEp, null);
    const chosenFocusOp = chosenTl.focusOps.find((o) => Array.isArray(o.targets) && o.targets.includes('eq:c0'));
    assert.ok(chosenFocusOp, 'Probe A must compile eq:c0 focus op');
    const chosenSampleT = Math.min(chosenTl.dur - 0.05, chosenFocusOp.t + 2.5);
    const frChosen = stageCtx.Ink.video.evaluateFrame(chosenTl, chosenSampleT, resolvedStageAssets, false, {});
    assert.equal(frChosen.partStates.cups.visible, true, 'Probe A stage: chosen cups must stay visible');
    assert.equal(frChosen.partStates.cups.dim, 1, 'Probe A stage: chosen cups must stay lit (dim: 1)');
    assert.equal(frChosen.partStates.cups.live, 1, 'Probe A stage: chosen cups must stay live (live: 1)');

    const rChosen = lintVideoEpisode(chosenPartLit.dir, { draft: false });
    assert.equal(rChosen.ok, true, `Probe A chosen cups must NOT fire missing twins: ${JSON.stringify(rChosen.fails)}`);

    const settledEp = JSON.parse(fs.readFileSync(path.join(rejectedThenSettled.dir, 'episode.json'), 'utf8'));
    const settledTl = stageCtx.Ink.video.compileTimeline(settledEp, null);
    const settledFocusOp = settledTl.focusOps.find((o) => Array.isArray(o.targets) && o.targets.includes('eq:c0'));
    assert.ok(settledFocusOp, 'Probe B must compile eq:c0 focus op');
    const settledSampleT = Math.min(settledTl.dur - 0.05, settledFocusOp.t + 2.5);
    const frSettled = stageCtx.Ink.video.evaluateFrame(settledTl, settledSampleT, resolvedStageAssets, false, {});
    assert.equal(frSettled.partStates.cups.visible, true, 'Probe B stage: settled cups must stay visible');
    assert.ok(frSettled.partStates.cups.dim < 0.5, `Probe B stage: settled cups must dim (got dim=${frSettled.partStates.cups.dim})`);
    assert.equal(frSettled.partStates.cups.live, 0, 'Probe B stage: settled cups must be unlit (live: 0)');

    const rSettled = lintVideoEpisode(rejectedThenSettled.dir, { draft: false });
    assert.equal(rSettled.ok, false, 'Probe B rejected->settled cups under eq:c0 focus MUST require twins');
    assert.ok(rSettled.fails.some((f) => f.rule === 'equation-focus-missing-twins' && f.msg.includes('cups')), JSON.stringify(rSettled.fails));

    const rMissing = lintVideoEpisode(missingTwins.dir, { draft: false });
    assert.equal(rMissing.ok, false);
    const twinFails = rMissing.fails.filter((f) => f.rule === 'equation-focus-missing-twins');
    assert.equal(twinFails.length, 3, `expected 3 equation-focus-missing-twins fails (clauses 1..3), got ${JSON.stringify(rMissing.fails)}`);
    assert.ok(twinFails.some((f) => f.msg.includes('eq:half') && f.msg.includes('cups')));
    assert.ok(twinFails.every((f) => f.field.endsWith('.shot.twins') && f.fix.includes('shot.twins')), `expected .shot.twins field & fix: ${JSON.stringify(twinFails)}`);

    for (const [label, ep] of [['temp-cut-returnAt', tempCutMissingTwins], ['carried-focus-reveal', carriedFocusOnReveal], ['twins-null', nullTwinsFail]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected E-A error`);
      assert.ok(res.fails.some((f) => f.rule === 'equation-focus-missing-twins'), `${label}: ${JSON.stringify(res.fails)}`);
    }

    const rTag = lintVideoEpisode(perPartTagFail.dir, { draft: false });
    assert.equal(rTag.ok, false);
    const tagFail = rTag.fails.find((f) => f.rule === 'equation-focus-missing-twins');
    assert.ok(tagFail && tagFail.msg.includes('partB') && !tagFail.msg.includes('partA'), `expected partB only in msg: ${JSON.stringify(rTag.fails)}`);

    for (const [label, ep] of [['with-twins', withTwins], ['opt-out', withOptOut], ['dim-1', dimOnePass], ['solo-eq', soloEquation]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      if (label !== 'solo-eq') assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    }
  } finally {
    chosenPartLit.cleanup();
    rejectedThenSettled.cleanup();
    missingTwins.cleanup();
    withTwins.cleanup();
    withOptOut.cleanup();
    soloEquation.cleanup();
    tempCutMissingTwins.cleanup();
    carriedFocusOnReveal.cleanup();
    dimOnePass.cleanup();
    nullTwinsFail.cleanup();
    perPartTagFail.cleanup();
  }
});

// ---------- 38. Sprint 6: tex-double-brace-collision warning ----------
test('38. tex-double-brace-collision (warn only): warns on unspaced \\cmd{{a.b}}, \\dfrac{1}{{toy.n}}, and ^{{n}}; passes on spaced \\cmd{ {a.b} } and uninterpolated \\text{{cat}} / \\text {{cat}}', () => {
  const mk = (texExpr, assetTex = '\\focus{a}{a} + \\focus{b}{b}', numbers = { a: { b: 4 }, c: { d: 8 }, n: 2, x: 5, toy: { n: 12 } }) => makeTempEpisode({
    numbers,
    assets: {
      anchors: { 'pic:a': { x: 300, y: 240, w: 320, h: 200 } },
      parts: {
        pic: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, customPicture: true },
        eq: { kind: 'equation', box: { x: 160, y: 40, w: 900, h: 200 }, math: { x: 600, y: 140, tex: assetTex } },
      },
    },
    drawnProps: ['pic'],
    episode: {
      meta: { id: 'tex-brace-check', title: 'TeX brace spacing', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['pic', 'eq'],
        beats: [{
          id: 's01.a',
          narration: 'Examine the first piece closely. [pause point] Now step back wide to compare both halves. [pause breath]',
          shows: [{ claim: 'pic', kind: 'cutaway', cutaway: true, target: 'pic', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: { verb: 'lean', target: 'pic:a', frame: 'pic:a' } },
            { at: 'clause:1', shot: { verb: 'back' } },
          ],
        }],
      }],
      class: {
        l3: {
          worked: { rows: [{ pluggedTex: texExpr }] },
        },
      },
    },
  });

  const badDfrac = mk('\\dfrac{{a.b}}{{c.d}}');
  const badLaterArg = mk('\\dfrac{1}{{toy.n}}');
  const badSup = mk('x^{{n}}');
  const badTextKey = mk('\\text{{x}}');
  const badAsset = mk('\\dfrac{ {a.b} }{ {c.d} }', '\\focus{a}{\\frac{{a.b}}{2}}');
  const badNumericKey = mk('\\dfrac{1}{{0}}', '\\focus{a}{a} + \\focus{b}{b}', { '0': 12 });
  const missingDoubleBrace = mk('x + {{missing}}', '\\focus{a}{a} + \\focus{b}{b}', {});
  const textCatEmptyNumbers = mk('\\text{{cat}}', 'a + b', {});
  const spacedTextCatEmptyNumbers = mk('\\text {{cat}}', 'a + b', {});
  const uninterpolatedText = mk('\\text{{cat}}');
  const noNumbersTextCat = mk('\\text{{cat}}', '\\focus{a}{a} + \\focus{b}{b}', null);
  const literalNumericGroupEmptyNumbers = mk('{{1}}', 'a + b', {});
  const goodSpaced = mk('\\dfrac{ {a.b} }{ {c.d} } + \\text{ {x} } + x^{ {n} }');

  try {
    // M7 runtime parity with cli/video.mjs interpolateEpisodeWithNumbers
    assert.equal(interpolateEpisodeWithNumbers('\\text{{cat}}', null), '\\text{{cat}}');
    assert.equal(interpolateEpisodeWithNumbers('\\text {{cat}}', {}), '\\text {{cat}}');
    assert.equal(interpolateEpisodeWithNumbers('{{1}}', {}), '{{1}}');
    assert.equal(interpolateEpisodeWithNumbers('\\dfrac{1}{{0}}', { '0': 12 }), '\\dfrac{1}12');
    assert.equal(interpolateEpisodeWithNumbers('\\dfrac{1}{ {0} }', { '0': 12 }), '\\dfrac{1}{ {0} }');
    assert.equal(interpolateEpisodeWithNumbers('\\dfrac{1}{ {n0} }', { n0: 12 }), '\\dfrac{1}{ 12 }');
    assert.equal(interpolateEpisodeWithNumbers('\\dfrac{1}{{toy.n}}', { toy: { n: 12 } }), '\\dfrac{1}12');
    assert.equal(interpolateEpisodeWithNumbers('\\dfrac{1}{ {toy.n} }', { toy: { n: 12 } }), '\\dfrac{1}{ 12 }');

    const rMissingDouble = lintVideoEpisode(missingDoubleBrace.dir, { draft: false });
    assert.equal(rMissingDouble.ok, false, 'x + {{missing}} with numbers={} must fail placeholder check');
    assert.ok(
      rMissingDouble.fails.some((f) => f.field === 'class.l3.worked.rows[0].pluggedTex' && f.msg === 'unresolved numbers placeholder {missing}'),
      JSON.stringify(rMissingDouble.fails),
    );

    for (const [label, ep, expectSnippet, forbidSnippet] of [
      ['dfrac{{a.b}}', badDfrac, '\\dfrac{ {a.b} }', null],
      ['dfrac{1}{{toy.n}}', badLaterArg, '\\dfrac{1}{ {toy.n} }', null],
      ['sup^{{n}}', badSup, '^{ {n} }', '\\cmd'],
      ['text{{x}}', badTextKey, '\\text{ {x} }', null],
      ['assets.math', badAsset, '\\frac{ {a.b} }', null],
      ['numeric-key-{{0}}', badNumericKey, '\\dfrac{1}{ {n0} }', '{ {0} }'],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: true });
      if (label !== 'assets.math') assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      const hits = res.warns.filter((w) => w.rule === 'tex-double-brace-collision');
      assert.ok(hits.length >= 1, `${label}: expected tex-double-brace-collision warn, got ${JSON.stringify(res.warns)}`);
      assert.ok(hits.some((h) => h.fix.includes(expectSnippet)), `${label}: fix should include ${expectSnippet}: ${JSON.stringify(hits)}`);
      if (forbidSnippet) {
        assert.equal(hits[0].fix.includes(forbidSnippet), false, `${label}: fix must NOT include ${forbidSnippet}: ${hits[0].fix}`);
      }
    }
    for (const [label, ep] of [
      ['uninterpolated-text-cat', uninterpolatedText],
      ['text-cat-empty-numbers', textCatEmptyNumbers],
      ['spaced-text-cat-empty-numbers', spacedTextCatEmptyNumbers],
      ['no-numbers-text-cat', noNumbersTextCat],
      ['literal-{{1}}-empty-numbers', literalNumericGroupEmptyNumbers],
      ['good-spaced', goodSpaced],
    ]) {
      const rOk = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(rOk.ok, true, `${label}: ${JSON.stringify(rOk.fails)}`);
      assert.equal(rOk.fails.length, 0, `${label}: ${JSON.stringify(rOk.fails)}`);
      if (label === 'text-cat-empty-numbers' || label === 'spaced-text-cat-empty-numbers' || label === 'literal-{{1}}-empty-numbers') {
        assert.equal(rOk.warns.length, 0, `${label}: ${JSON.stringify(rOk.warns)}`);
      }
      assert.equal(rOk.warns.filter((w) => w.rule === 'tex-double-brace-collision').length, 0, `${label}: ${JSON.stringify(rOk.warns)}`);
    }
  } finally {
    badDfrac.cleanup();
    badLaterArg.cleanup();
    badSup.cleanup();
    badTextKey.cleanup();
    badAsset.cleanup();
    badNumericKey.cleanup();
    missingDoubleBrace.cleanup();
    textCatEmptyNumbers.cleanup();
    spacedTextCatEmptyNumbers.cleanup();
    uninterpolatedText.cleanup();
    noNumbersTextCat.cleanup();
    literalNumericGroupEmptyNumbers.cleanup();
    goodSpaced.cleanup();
  }
});

// ---------- 39. Sprint 6 Wave 2: shown-target-unfocused (ERROR) ----------
test('39. shown-target-unfocused: catches unlit keyed shows[] / fx.travel target on exclusively focused clause; allows twins, split subCue, or whole-part focus', () => {
  const mk = (shows, subCues, { beatPatch = {}, narration = 'Alice spots a first match on the board. [pause point] Then both sides step back together cleanly. [pause breath]' } = {}) => makeTempEpisode({
    assetsSrc: `
      globalThis.__INK_VIDEO_ASSETS = {
        anchors: {
          'board:firstMatch': { x: 420, y: 260, w: 300, h: 180 },
          'board:waveHint': { x: 860, y: 260, w: 300, h: 180 },
        },
        parts: {
          alice: { kind: 'prop', box: { x: 120, y: 220, w: 220, h: 240 }, draw(S, pState, ctx) { S.circle(220, 320, 30, ctx.spot('token')); } },
          board: {
            kind: 'mechanism',
            box: { x: 380, y: 180, w: 960, h: 420 },
            draw(S, pState, ctx) {
              S.circle(560, 340, 32, ctx.spot('firstMatch'));
              S.circle(980, 340, 32, ctx.spot('waveHint'));
            },
          },
        },
      };
    `,
    episode: {
      meta: { id: 'shown-unfocused', title: 'Shown target unfocused', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['alice', 'board'],
        beats: [{
          id: 's01.a',
          narration,
          shows,
          subCues,
          ...beatPatch,
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const badShowsAndTravel = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' }, cues: [['fx', 'travel', 'alice:token', { to: 'board:waveHint' }]] },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const badTravelOnly = mk(
    [{ claim: 'first match', target: 'board:firstMatch', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' }, cues: [['fx', 'travel', 'alice:token', { to: 'board:waveHint' }]] },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const badBeatFocus = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [{ at: 'clause:1', shot: { verb: 'back' } }],
    { beatPatch: { focus: 'board:firstMatch' } },
  );
  const badLeadingPauseMask = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'pause:0', shot: { verb: 'walk', focus: 'board:waveHint' } },
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
    { narration: '[pause 0.7] Alice spots a first match on the board. [pause point] Then both sides step back together cleanly. [pause breath]' },
  );
  const badBeatCuesTravel = mk(
    [{ claim: 'first match', target: 'board:firstMatch', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
    { beatPatch: { cues: [['fx', 'travel', 'alice:token', { to: 'board:waveHint' }]] } },
  );
  const badPreFocusRelease = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', release: true },
      { at: 'clause:0:mid', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const badInheritedBeatFocusClause1 = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:1' }],
    [{ at: 'clause:1', shot: { verb: 'back' } }],
    { beatPatch: { focus: 'board:firstMatch' } },
  );
  const badLateReleaseClauseEnd = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'clause:0:end', release: true },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const badLateReleasePause = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'pause:0', release: true },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const badInheritedAcrossBeats = makeTempEpisode({
    assetsSrc: `
      globalThis.__INK_VIDEO_ASSETS = {
        anchors: {
          'board:firstMatch': { x: 420, y: 260, w: 300, h: 180 },
          'board:waveHint': { x: 860, y: 260, w: 300, h: 180 },
        },
        parts: {
          board: {
            kind: 'mechanism',
            box: { x: 380, y: 180, w: 960, h: 420 },
            draw(S, pState, ctx) {
              S.circle(560, 340, 32, ctx.spot('firstMatch'));
              S.circle(980, 340, 32, ctx.spot('waveHint'));
            },
          },
        },
      };
    `,
    episode: {
      meta: { id: 'inherited-across-beats', title: 'Inherited across beats', prereqKnows: 2, angles: fullAngles('s01.a') },
      scenes: [{
        id: 's01',
        initialParts: ['board'],
        beats: [
          {
            id: 's01.a',
            narration: 'First we look closely at the starting match. [pause breath]',
            shows: [{ claim: 'first match', target: 'board:firstMatch', at: 'clause:0' }],
            focus: 'board:firstMatch',
          },
          {
            id: 's01.b',
            narration: 'Next we point at the wave hint while focus carried over. [pause breath]',
            shows: [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });
  const okInheritedFixedByTwins = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:1' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'clause:1', shot: { verb: 'back', twins: ['board:waveHint'] } },
    ],
    { beatPatch: { focus: 'board:firstMatch' } },
  );
  const okInheritedFixedByFocus = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:1' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' } },
      { at: 'clause:1', shot: { verb: 'back', focus: 'board:waveHint' } },
    ],
    { beatPatch: { focus: 'board:firstMatch' } },
  );
  const okWithTwins = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch', twins: ['board:waveHint'] }, cues: [['fx', 'travel', 'alice:token', { to: 'board:waveHint' }]] },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const okSplitPauseSubCue = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch' }, cues: [['fx', 'travel', 'alice:token', { to: 'board:waveHint' }]] },
      { at: 'pause:0', shot: { verb: 'walk', focus: 'board:waveHint' } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const okWholeParentFocus = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch', focus: 'board' }, cues: [['fx', 'travel', 'alice:token', { to: 'board:waveHint' }]] },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );
  const okDimOne = mk(
    [{ claim: 'wave hint', target: 'board:waveHint', at: 'clause:0' }],
    [
      { at: 'clause:0', shot: { verb: 'lean', target: 'board:firstMatch', frame: 'board:firstMatch', spotlight: { target: 'board:firstMatch', dim: 1 } } },
      { at: 'clause:1', shot: { verb: 'back' } },
    ],
  );

  try {
    for (const [label, ep] of [
      ['shows+travel', badShowsAndTravel],
      ['travel-only', badTravelOnly],
      ['beat-level-focus', badBeatFocus],
      ['leading-pause-0', badLeadingPauseMask],
      ['beat-cues-travel', badBeatCuesTravel],
      ['pre-focus-release', badPreFocusRelease],
      ['inherited-beat-focus-clause1', badInheritedBeatFocusClause1],
      ['inherited-across-beats', badInheritedAcrossBeats],
      ['late-release-clause-end', badLateReleaseClauseEnd],
      ['late-release-pause', badLateReleasePause],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected shown-target-unfocused error`);
      const f = res.fails.find((x) => x.rule === 'shown-target-unfocused');
      assert.ok(
        f && f.msg.includes('board:waveHint') && f.msg.includes('board:firstMatch') && f.fix.includes('shot.twins') && f.fix.includes('[pause point]'),
        `${label}: ${JSON.stringify(res.fails)}`,
      );
    }

    for (const [label, ep] of [
      ['with-twins', okWithTwins],
      ['split-pause-subcue', okSplitPauseSubCue],
      ['whole-part-focus', okWholeParentFocus],
      ['dim-1', okDimOne],
      ['inherited-fixed-by-twins', okInheritedFixedByTwins],
      ['inherited-fixed-by-focus', okInheritedFixedByFocus],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    }
  } finally {
    badShowsAndTravel.cleanup();
    badTravelOnly.cleanup();
    badBeatFocus.cleanup();
    badLeadingPauseMask.cleanup();
    badBeatCuesTravel.cleanup();
    badPreFocusRelease.cleanup();
    badInheritedBeatFocusClause1.cleanup();
    badLateReleaseClauseEnd.cleanup();
    badLateReleasePause.cleanup();
    badInheritedAcrossBeats.cleanup();
    okInheritedFixedByTwins.cleanup();
    okInheritedFixedByFocus.cleanup();
    okWithTwins.cleanup();
    okSplitPauseSubCue.cleanup();
    okWholeParentFocus.cleanup();
    okDimOne.cleanup();
  }
});

// ---------- 40. Sprint 6 Wave 2: duplicate-think-prompt-part (ERROR) ----------
test('40. duplicate-think-prompt-part: flags hand-drawn question text in assets.js on think/predict/compute beats; allows clean scene parts', () => {
  const mk = (beatPatch, assetsPartsSrc, initialParts = ['scene'], { beatId = 's01.a', subCuesOverride = null } = {}) => makeTempEpisode({
    assetsSrc: `
      globalThis.__INK_VIDEO_ASSETS = {
        anchors: { 'scene:a': { x: 260, y: 240, w: 320, h: 200 } },
        parts: {
          ${assetsPartsSrc}
        },
      };
    `,
    episode: {
      meta: { id: 'dup-think', title: 'Duplicate think prompt', prereqKnows: 2, angles: fullAngles(beatId) },
      scenes: [{
        id: 's01',
        initialParts,
        beats: [{
          id: beatId,
          narration: 'Look closely at both paint buckets. [pause point] Now pause before we mix them together. [pause breath]',
          shows: [{ claim: 'visual scene', kind: 'cutaway', cutaway: true, target: 'scene', at: 'clause:0' }],
          subCues: subCuesOverride || [
            { at: 'clause:0', shot: { verb: 'lean', target: 'scene:a', frame: 'scene:a' } },
            { at: 'clause:1', shot: { verb: 'back' } },
          ],
          ...beatPatch,
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const scenePart = `scene: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, draw(S, s, ctx) { S.circle(500, 420, 40, ctx.spot('a')); S.text(500, 320, 'Bucket A'); } }`;
  const badTargetQuestion = mk(
    { think: { prompt: 'How could two strangers still share a secret?', target: 'question' } },
    `${scenePart}, question: { kind: 'card', box: { x: 420, y: 200, w: 800, h: 200 }, draw(S) { S.text(620, 300, 'How could two strangers still share a secret?'); } }`,
  );
  const badVisibleBanner = mk(
    { predict: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.label(600, 180, 'How could strangers share a secret?'); } }`,
    ['scene', 'banner'],
  );
  const okHiddenBanner = mk(
    { predict: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.label(600, 180, 'How could strangers share a secret?'); } }`,
    ['scene'],
  );
  const badTargetLongDefaultThink = mk(
    { think: { target: 'question' } },
    `${scenePart}, question: { kind: 'card', box: { x: 420, y: 200, w: 800, h: 200 }, draw(S) { S.text(620, 300, 'Can two strangers agree privately?'); } }`,
  );
  const badClauseGated = mk(
    { think: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S, s, ctx) { if (ctx.clauseIdx >= 1) S.text(600, 180, 'How could two strangers still share a secret?'); } }`,
    ['scene', 'banner'],
  );
  const badBeatGated = mk(
    { think: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S, s, ctx) { if (ctx.beat && ctx.beat.id === 's01.b') S.text(600, 180, 'How could two strangers still share a secret?'); } }`,
    ['scene', 'banner'],
    { beatId: 's01.b' },
  );
  const badNoteCall = mk(
    { predict: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.note(600, 180, 'How could two strangers still share a secret?'); } }`,
    ['scene', 'banner'],
  );
  const badHeroCall = mk(
    { predict: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.hero(() => { S.text(600, 180, 'How could two strangers still share a secret?'); }); } }`,
    ['scene', 'banner'],
  );
  const badImperativeCompute = mk(
    { compute: { prompt: 'Compute 0.816 divided by 1.732', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, 'Compute 0.816 divided by 1.732'); } }`,
    ['scene', 'banner'],
  );
  const badInexactImperativeCompute = mk(
    { compute: { prompt: 'Compute 0.816 divided by 1.732', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, 'Compute 0.816 divided by 1.732 now'); } }`,
    ['scene', 'banner'],
  );
  const badExactShort = mk(
    { think: { prompt: 'Which bin?', target: 'scene' } },
    `${scenePart}, banner: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, 'Which bin?'); } }`,
    ['scene', 'banner'],
  );
  const okNumericComputeLabel = mk(
    { compute: { prompt: 'Compute 0.816 divided by 1.732', target: 'scene' } },
    `${scenePart}, labelCard: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, '0.816 / 1.732'); } }`,
    ['scene', 'labelCard'],
  );
  const okToyGivensApples = mk(
    { compute: { prompt: 'Compute the total cost of 3 apples at 2 dollars', target: 'scene' } },
    `${scenePart}, labelCard: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, '3 apples at 2 dollars each'); } }`,
    ['scene', 'labelCard'],
  );
  const okToyGivensMean = mk(
    { compute: { prompt: 'Compute the mean of 2, 4 and 6', target: 'scene' } },
    `${scenePart}, labelCard: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, 'mean of 2, 4 and 6'); } }`,
    ['scene', 'labelCard'],
  );
  const okPredictNonPromptCaption = mk(
    { predict: { prompt: 'Will the sample mean stay near sixty?', target: 'scene' } },
    `${scenePart}, labelCard: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, 'Sample mean near sixty'); } }`,
    ['scene', 'labelCard'],
  );
  const okUnrelatedTargetQuestion = mk(
    { predict: { prompt: 'Which bin will receive the sample?', target: 'scene' } },
    `scene: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, draw(S, s, ctx) { S.circle(500, 420, 40, ctx.spot('a')); S.text(500, 320, 'Where did the first dot land?'); } }`,
  );
  const okRetiredBanner = mk(
    { think: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `${scenePart}, oldQ: { kind: 'card', box: { x: 420, y: 120, w: 720, h: 120 }, draw(S) { S.text(600, 180, 'How could two strangers still share a secret?'); } }`,
    ['scene', 'oldQ'],
    {
      subCuesOverride: [
        { at: 'clause:0', shot: { verb: 'lean', target: 'scene:a', frame: 'scene:a' } },
        { at: 'clause:1', retire: 'oldQ', shot: { verb: 'back' } },
      ],
    },
  );
  const okCleanScene = mk(
    { think: { prompt: 'How could two strangers still share a secret?', target: 'scene' } },
    `scene: { kind: 'mechanism', box: { x: 200, y: 160, w: 1480, h: 720 }, draw(S, s, ctx) { S.circle(500, 420, 40, ctx.spot('a')); S.text(500, 320, 'Bucket A'); S.text(720, 320, 'Higher?'); } }`,
  );

  try {
    const r1 = lintVideoEpisode(badTargetQuestion.dir, { draft: false });
    assert.equal(r1.ok, false);
    const f1 = r1.fails.find((f) => f.rule === 'duplicate-think-prompt-part');
    assert.ok(f1 && f1.msg.includes('question') && f1.fix.includes('Q-B question card') && f1.fix.includes('think.target'), JSON.stringify(r1.fails));

    for (const [label, ep, expectPart] of [
      ['visible-banner', badVisibleBanner, 'banner'],
      ['clause-gated-banner', badClauseGated, 'banner'],
      ['beat-gated-banner', badBeatGated, 'banner'],
      ['S.note-banner', badNoteCall, 'banner'],
      ['S.hero-banner', badHeroCall, 'banner'],
      ['imperative-compute', badImperativeCompute, 'banner'],
      ['inexact-imperative-compute', badInexactImperativeCompute, 'banner'],
      ['exact-short-question', badExactShort, 'banner'],
      ['target-default-think', badTargetLongDefaultThink, 'question'],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected duplicate-think-prompt-part error`);
      assert.ok(
        res.fails.some((f) => f.rule === 'duplicate-think-prompt-part' && f.msg.includes(expectPart)),
        `${label}: ${JSON.stringify(res.fails)}`,
      );
    }

    for (const [label, ep] of [
      ['hidden-banner', okHiddenBanner],
      ['numeric-compute-label', okNumericComputeLabel],
      ['toy-givens-apples', okToyGivensApples],
      ['toy-givens-mean', okToyGivensMean],
      ['predict-non-prompt-caption', okPredictNonPromptCaption],
      ['unrelated-target-question', okUnrelatedTargetQuestion],
      ['retired-banner', okRetiredBanner],
      ['clean-scene', okCleanScene],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      assert.equal(res.warns.length, 0, `${label}: ${JSON.stringify(res.warns)}`);
    }
  } finally {
    badTargetQuestion.cleanup();
    badVisibleBanner.cleanup();
    okHiddenBanner.cleanup();
    badTargetLongDefaultThink.cleanup();
    badClauseGated.cleanup();
    badBeatGated.cleanup();
    badNoteCall.cleanup();
    badHeroCall.cleanup();
    badImperativeCompute.cleanup();
    badInexactImperativeCompute.cleanup();
    badExactShort.cleanup();
    okNumericComputeLabel.cleanup();
    okToyGivensApples.cleanup();
    okToyGivensMean.cleanup();
    okPredictNonPromptCaption.cleanup();
    okUnrelatedTargetQuestion.cleanup();
    okRetiredBanner.cleanup();
    okCleanScene.cleanup();
  }
});

// ---------- 41. Sprint 6 Wave 2: spoken-sequence-text-only (soft WARN) ----------
test('41. spoken-sequence-text-only (warn only): warns when growth/decay sequence appears only in text labels with static geometry; passes when geometry animates or cutaway is present', () => {
  const mk = (narration, { drawMarks = 1, cutaway = false, customMarksCode = null, stripText = '1 -> 4 -> 16 -> 64' } = {}) => {
    const marksCode = customMarksCode ?? Array.from(
      { length: drawMarks },
      (_, idx) => `S.circle(${300 + idx * 80}, 420, 22, ctx.spot('m${idx}'));`,
    ).join(' ');
    const textCall = stripText ? `S.text(400, 260, ${JSON.stringify(stripText)});` : '';
    return makeTempEpisode({
      assetsSrc: `
        globalThis.__INK_VIDEO_ASSETS = {
          anchors: { 'board:m0': { x: 260, y: 360, w: 200, h: 160 } },
          parts: {
            board: {
              kind: 'diagram',
              customPicture: true,
              box: { x: 200, y: 160, w: 1480, h: 720 },
              draw(S, pState, ctx) {
                ${marksCode}
                ${textCall}
              },
            },
          },
        };
      `,
      episode: {
        meta: { id: 'seq-text-only', title: 'Spoken sequence geometry', prereqKnows: 2, angles: fullAngles('s01.a') },
        scenes: [{
          id: 's01',
          initialParts: ['board'],
          beats: [{
            id: 's01.a',
            narration,
            shows: [{ claim: 'growth spread', target: 'board', ...(cutaway ? { kind: 'cutaway', cutaway: true } : {}), at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'lean', target: 'board:m0', frame: 'board:m0' } },
              { at: 'clause:1', shot: { verb: 'back' } },
            ],
          }],
        }],
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
  };

  const warnDigits = mk('Watch the flame count jump from 1 to 4 to 16 to 64 across the hall. [pause point] Step back to see the spread. [pause breath]', { drawMarks: 1 });
  const warnWords = mk('Each stage halves the crowd from eighty to forty to twenty to ten people left. [pause point] Step back to compare. [pause breath]', { drawMarks: 1, stripText: '80 -> 40 -> 20 -> 10' });
  const warnCommaWords = mk('The flames jump: one, four, sixteen, sixty-four across the hall. [pause point] Step back to see the spread. [pause breath]', { drawMarks: 1 });
  const warnCommaAndWords = mk('Counts drop: eighty, forty, twenty, and ten people left. [pause point] Step back to compare. [pause breath]', { drawMarks: 1, stripText: '80 -> 40 -> 20 -> 10' });
  const warnPercents = mk('Remaining share drops: 100%, 50%, 25%, 12.5% across rounds. [pause point] Step back cleanly. [pause breath]', { drawMarks: 1, stripText: '100% -> 50% -> 25% -> 12.5%' });
  const warnFourStaticDots = mk('The count grows from two to four to eight. [pause point] Step back cleanly. [pause breath]', {
    customMarksCode: Array.from({ length: 4 }, (_, i) => `S.dot(${300 + i * 70}, 420, 12, ctx.spot('m${i}'));`).join(' '),
    stripText: '2 -> 4 -> 8',
  });
  const warnInterruptingArithmetic = mk('Start with 2 cells, multiply by 2 to get 4, multiply by 2 to get 8. [pause point] Step back cleanly. [pause breath]', {
    drawMarks: 2,
    stripText: '2 -> 4 -> 8',
  });
  const okOhInterjection = mk('Oh, take two cups and four spoons onto the shelf. [pause point] Step back cleanly. [pause breath]', { drawMarks: 1 });
  const okNoNumberStripLabel = mk('The count grows from two to four to eight. [pause point] Step back cleanly. [pause breath]', { drawMarks: 2, stripText: 'Growth chamber' });
  const okMultiMarksAnimated = mk('Watch the flame count jump from 1 to 4 to 16 to 64 across the hall. [pause point] Step back to see the spread. [pause breath]', {
    customMarksCode: "const n = 1 + Math.round(63 * ctx.speechP); for (let i = 0; i < n; i++) S.circle(300 + (i % 8) * 60, 320 + Math.floor(i / 8) * 35, 14, ctx.spot('m0'));",
  });
  const okOneGrowingBar = mk('The count grows from two to four to eight. [pause point] Step back cleanly. [pause breath]', {
    customMarksCode: "const h = 40 + 220 * ctx.speechP; S.rect(400, 620 - h, 80, h, { c: 'c2' }); S.circle(440, 640, 8, ctx.spot('m0'));",
    stripText: '2 -> 4 -> 8',
  });
  const okOneGrowingPath = mk('The count grows from two to four to eight. [pause point] Step back cleanly. [pause breath]', {
    customMarksCode: "const x2 = 340 + 360 * ctx.subSpeech(0.1, 0.9); S.path([[300, 420], [x2, 420]], { c: 'c2', w: 6 }); S.circle(300, 420, 8, ctx.spot('m0'));",
    stripText: '2 -> 4 -> 8',
  });
  const okCutaway = mk('Watch the flame count jump from 1 to 4 to 16 to 64 across the hall. [pause point] Step back to see the spread. [pause breath]', { drawMarks: 1, cutaway: true });
  const okDates = mk('Check clinic records from 1990 and 2000 and 2010 in this archive. [pause point] Step back cleanly. [pause breath]', { drawMarks: 1, stripText: '1990 -> 2000 -> 2010' });
  const okUnitCounts = mk('Line up step 1, step 2, and step 3 along the shelf. [pause point] Step back cleanly. [pause breath]', { drawMarks: 1, stripText: '1 -> 2 -> 3' });
  const primitiveCases = [
    ['prim-pip', "const n = 1 + Math.round(6 * ctx.speechP); for (let i = 0; i < n; i++) S.pip(300 + i * 60, 420, 10, ctx.spot('m0'));"],
    ['prim-cell', "const w = 40 + 180 * ctx.speechP; S.cell([[300,400],[300 + w,400],[300 + w,440],[300,440]]);"],
    ['prim-dot', "const r = 10 + 36 * ctx.speechP; S.dot(300, 420, r);"],
    ['prim-line', "const y1 = 460 + 180 * ctx.speechP; S.line(300, 400, 300, y1);"],
    ['prim-arrow', "const x1 = 340 + 220 * ctx.speechP; S.arrow(300, 400, x1, 440);"],
    ['prim-wave', "const x1 = 340 + 220 * ctx.speechP; S.wave(300, 420, x1, 420);"],
  ].map(([label, code]) => [
    label,
    mk('Watch the flame count jump from 1 to 4 to 16 to 64 across the hall. [pause point] Step back to see the spread. [pause breath]', { customMarksCode: code }),
  ]);

  try {
    const rw1 = lintVideoEpisode(warnDigits.dir, { draft: true });
    assert.equal(rw1.ok, true, `spoken-sequence-text-only must warn softly: ${JSON.stringify(rw1.fails)}`);
    const w1 = rw1.warns.find((w) => w.rule === 'spoken-sequence-text-only');
    assert.ok(w1 && w1.msg.includes('1, 4, 16, 64') && w1.fix.includes('field sized for the largest spoken count'), JSON.stringify(rw1.warns));

    const rw2 = lintVideoEpisode(warnWords.dir, { draft: true });
    assert.equal(rw2.ok, true);
    const w2 = rw2.warns.find((w) => w.rule === 'spoken-sequence-text-only');
    assert.ok(w2 && w2.msg.includes('80, 40, 20, 10'), JSON.stringify(rw2.warns));

    for (const [label, ep, expectedSeq] of [
      ['comma-words', warnCommaWords, '1, 4, 16, 64'],
      ['comma-and-words', warnCommaAndWords, '80, 40, 20, 10'],
      ['percents', warnPercents, '100, 50, 25, 12.5'],
      ['four-static-dots', warnFourStaticDots, '2, 4, 8'],
      ['interrupting-arithmetic', warnInterruptingArithmetic, '2, 4, 8'],
    ]) {
      const rw = lintVideoEpisode(ep.dir, { draft: true });
      assert.equal(rw.ok, true, `${label}: ${JSON.stringify(rw.fails)}`);
      const w = rw.warns.find((x) => x.rule === 'spoken-sequence-text-only');
      assert.ok(w && w.msg.includes(expectedSeq), `${label}: expected [${expectedSeq}], got ${JSON.stringify(rw.warns)}`);
    }

    for (const [label, ep] of [
      ['oh-interjection', okOhInterjection],
      ['no-number-strip-label', okNoNumberStripLabel],
      ['multi-marks-animated', okMultiMarksAnimated],
      ['one-growing-bar', okOneGrowingBar],
      ['one-growing-path', okOneGrowingPath],
      ['cutaway', okCutaway],
      ['dates', okDates],
      ['unit-counts', okUnitCounts],
      ...primitiveCases,
    ]) {
      const rOk = lintVideoEpisode(ep.dir, { draft: true });
      assert.equal(rOk.ok, true, `${label}: ${JSON.stringify(rOk.fails)}`);
      assert.equal(rOk.warns.filter((w) => w.rule === 'spoken-sequence-text-only').length, 0, `${label}: ${JSON.stringify(rOk.warns)}`);
    }
  } finally {
    warnDigits.cleanup();
    warnWords.cleanup();
    warnCommaWords.cleanup();
    warnCommaAndWords.cleanup();
    warnPercents.cleanup();
    warnFourStaticDots.cleanup();
    warnInterruptingArithmetic.cleanup();
    okOhInterjection.cleanup();
    okNoNumberStripLabel.cleanup();
    okMultiMarksAnimated.cleanup();
    okOneGrowingBar.cleanup();
    okOneGrowingPath.cleanup();
    okCutaway.cleanup();
    okDates.cleanup();
    okUnitCounts.cleanup();
    for (const [, ep] of primitiveCases) ep.cleanup();
  }
});

// ---------- 42. Sprint 6 Wave 2 / Team 3: trailing-pause hold absorption parity ----------
test('42. Team 3 trailing-pause hold absorption: lint estDurSec & estimateBeatMaxSec match audio.mjs and video-stage.js', () => {
  const stageCtx = vm.createContext({ Ink: {}, console: { log() {}, warn() {}, error() {} } });
  stageCtx.window = stageCtx;
  stageCtx.globalThis = stageCtx;
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'cue.js'), 'utf8'), stageCtx);
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'video-stage.js'), 'utf8'), stageCtx);

  const STAGE_DEFAULTS = {
    name: 'stage',
    leadSec: 0.6,
    holdSec: 2.4,
    resultHoldSec: 3.2,
    predictHoldSec: 4.5,
    computeHoldSec: 6.5,
  };

  const nonStopBreath = {
    id: 's01.a',
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };
  const nonStopShort = {
    id: 's01.b',
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause 0.7]',
  };
  const thinkBreath = {
    id: 's01.c',
    think: { prompt: 'What happens next?' },
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };
  const computeBreath = {
    id: 's01.d',
    stop: 'compute',
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };
  const pauseOnly = {
    id: 's01.e',
    narration: '[pause breath]',
  };
  const resultBreath = {
    id: 's01.f',
    result: true,
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };
  const mixedCaseComputeStop = {
    id: 's01.g',
    stop: ' Compute ',
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };
  const whitespaceStop = {
    id: 's01.h',
    stop: '   ',
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };
  const legacyHoldSecBeat = {
    id: 's01.i',
    holdSec: 4,
    narration: 'Nine spoken words fill this calm beat cleanly now. [pause breath]',
  };

  // Apples-to-apples 3-way parity under matching stage baseline
  for (const beat of [nonStopBreath, nonStopShort, thinkBreath, computeBreath, pauseOnly, resultBreath]) {
    const segs = parsePauseSegments(beat.narration, { pointPauseSec: 1.3 });
    const audioEff = resolveEffectiveBeatHoldSec(beat, STAGE_DEFAULTS, segs);
    const estCalm = estimateBeatDuration(beat);
    const audioCalm = resolveEffectiveBeatHoldSec(beat, AUDIO_HOLDS, segs);
    const estStage = estimateBeatDuration(beat, { preset: STAGE_DEFAULTS });
    const tl = stageCtx.Ink.video.compileTimeline({
      meta: { id: 'parity', title: 'Parity' },
      scenes: [{ id: 's01', beats: [beat] }],
    }, null);
    assert.equal(estCalm.holdSec, audioCalm.holdSec, `${beat.id}: lint holdSec must match audio under calm-tutor`);
    assert.equal(estStage.holdSec, audioEff.holdSec, `${beat.id}: lint holdSec must match audio under STAGE_DEFAULTS`);
    assert.equal(estStage.holdSec, tl.beats[0].holdSec, `${beat.id}: lint holdSec must match stage under STAGE_DEFAULTS`);
  }

  // Stop string normalization & legacy holdSec alias parity between lint and stage
  for (const [beat, expectedStageHold] of [
    [mixedCaseComputeStop, 6.5],
    [whitespaceStop, 0.7],
    [legacyHoldSecBeat, 2.3],
  ]) {
    const estStage = estimateBeatDuration(beat, { preset: STAGE_DEFAULTS });
    const tl = stageCtx.Ink.video.compileTimeline({
      meta: { id: 'parity-norm', title: 'Parity norm' },
      scenes: [{ id: 's01', beats: [beat] }],
    }, null);
    assert.equal(tl.beats[0].holdSec, expectedStageHold, `${beat.id}: stage holdSec`);
    assert.equal(estStage.holdSec, tl.beats[0].holdSec, `${beat.id}: lint holdSec under STAGE_DEFAULTS must match stage`);
  }
  assert.equal(estimateBeatDuration(whitespaceStop).holdSec, 0, 'calm-tutor treats blank whitespace stop as non-stop (0 after breath absorption)');
  assert.equal(estimateBeatDuration(legacyHoldSecBeat).holdSec, 2.3, 'legacy holdSec: 4 absorbs 1.7s breath to 2.3s');

  // Non-stop beat ending with [pause breath]: 0.30 lead + 1.70 trailingPause + 0.00 hold = 2.00 s overhead (not 3.50 s)
  const estBreath = estimateBeatDuration(nonStopBreath);
  assert.equal(estBreath.leadSec, 0.3);
  assert.equal(estBreath.pauseSec, 1.7);
  assert.equal(estBreath.holdSec, 0);
  assert.equal(estBreath.estDurSec, 6);

  // Non-stop beat ending with [pause 0.7]: hold absorbs 0.7 from 1.5 -> 0.8
  assert.equal(estimateBeatDuration(nonStopShort).holdSec, 0.8);

  // Question stops keep full 4.5s / 6.5s post hold
  assert.equal(estimateBeatDuration(thinkBreath).holdSec, 4.5);
  assert.equal(estimateBeatDuration(computeBreath).holdSec, 6.5);

  // Pause-only beat has trailingPauseSec = 0 so holdSec stays untouched (1.5s)
  assert.equal(estimateBeatDuration(pauseOnly).holdSec, 1.5);

  // estimateBeatMaxSec absorbs trailing pause on non-stop beat (14w/1.4 + 1.7 + 0.3 + 0 + 4 = 16) and preserves question hold (23)
  const fourteenWordsTailBreath = `${Array.from({ length: 14 }, () => 'word').join(' ')} [pause breath]`;
  assert.equal(estimateBeatMaxSec({ narration: fourteenWordsTailBreath }), 16);
  assert.equal(estimateBeatMaxSec({ stop: 'compute', narration: fourteenWordsTailBreath }), 23);
});
