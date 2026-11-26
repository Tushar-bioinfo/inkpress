import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  CALM_PACING_BOUNDS,
  CAUSAL_GEOMETRIC_CLAIM_RE,
  GATE6_PILLARS,
  GATE6_STORY_CHECKS,
  GEOMETRY_PART_KINDS,
  MATH_TRANSFORM_RE,
  REQUIRED_ANGLES,
  estimateBeatMaxSec,
  lintVideoEpisode,
  validateGate6Audit,
} from '../cli/video-lint.mjs';

function makeTempEpisode({ assets = {}, assetsSrc = null, episode, cues = null, gate6 = null }) {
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
  if (cues) {
    fs.writeFileSync(
      path.join(dir, 'narration', 'cues.json'),
      JSON.stringify(cues, null, 2) + '\n',
      'utf8',
    );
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

// ---------- 6. calmPacing locked thresholds & estimateBeatMaxSec ----------
test('6. calmPacing: passes [120, 162], warns [110..119] & [163..175], fails <110 or >175 with --rate 0.92 fix hint', () => {
  assert.equal(CALM_PACING_BOUNDS.leadSec, 0.30);
  assert.equal(CALM_PACING_BOUNDS.resultHoldSec, 1.60);

  // Verify estimateBeatMaxSec default lead (0.30) and non-stop post (1.60)
  // 14 words / 1.4 = 10 + 0.30 + 1.60 + 4 = 15.9 -> ceil = 16
  assert.equal(estimateBeatMaxSec({ narration: Array.from({ length: 14 }, () => 'word').join(' ') }), 16);

  const assets = { parts: { heroPlot: { kind: 'plot', box: { x: 160, y: 140, w: 1600, h: 760 } } } };
  const episode = {
    meta: { id: 'wpm-bounds', title: 'WPM bounds', angles: fullAngles('s01.a') },
    audio: { preset: 'calm-tutor', rate: 0.92 },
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
    { wpm: 109.5, expectOk: false, expectWarn: false },
    { wpm: 110.0, expectOk: true, expectWarn: true },
    { wpm: 119.9, expectOk: true, expectWarn: true },
    { wpm: 120.0, expectOk: true, expectWarn: false },
    { wpm: 147.1, expectOk: true, expectWarn: false },
    { wpm: 162.0, expectOk: true, expectWarn: false },
    { wpm: 162.5, expectOk: true, expectWarn: true },
    { wpm: 175.0, expectOk: true, expectWarn: true },
    { wpm: 175.5, expectOk: false, expectWarn: false },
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
        assert.ok(fail && fail.fix.includes('--rate 0.92'), `wpm=${tc.wpm}: expected --rate 0.92 fix hint, got ${JSON.stringify(fail)}`);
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
