#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import {
  readSeriesDoc,
  runSeries,
  validateEpisodeReachBack,
  validateSeriesDoc,
  validateSeriesPlan,
  validateVisualsRepetition,
} from '../cli/series.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-series-v2-test-'));

after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function captureLog(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  try {
    const code = fn();
    return { code, text: lines.join('\n') };
  } finally {
    console.log = orig;
  }
}

test('full series.json schema: plan, home, episodes, openLoops, blocks, ruleSentences, visualsUsed + --file override', () => {
  const seriesDir = path.join(TMP, 'series-dir');
  const prevDir = process.env.INKPRESS_SERIES_DIR;
  const prevMem = process.env.VIZOS_MEMORY_PY;
  process.env.INKPRESS_SERIES_DIR = seriesDir;
  process.env.VIZOS_MEMORY_PY = '';

  try {
    const p1 = captureLog(() => runSeries([
      'plan', 't-basics',
      '--part', '1',
      '--phase', 'What',
      '--question', 'Why is s an unreliable stand-in for sigma at small n?',
      '--new-ideas', 'sample uncertainty,standard error,t-width',
      '--home-name', 'resting-pulse-14',
      '--toy-script', 'ep1/toy.mjs',
      '--numbers-file', 'ep1/numbers.json',
      '--orientation', 'landscape',
      '--seed', '14',
    ]));
    assert.equal(p1.code, 0, p1.text);
    assert.match(p1.text, /^series: wrote /);

    const p1Dup = captureLog(() => runSeries([
      'plan', 't-basics',
      '--part', '1',
      '--phase', 'What',
      '--question', 'Why is s an unreliable stand-in for sigma at small n?',
      '--new-ideas', 'sample uncertainty,standard error,t-width',
      '--home-name', 'resting-pulse-14',
      '--toy-script', 'ep1/toy.mjs',
      '--numbers-file', 'ep1/numbers.json',
      '--orientation', 'landscape',
      '--seed', '14',
    ]));
    assert.equal(p1Dup.code, 0);
    assert.match(p1Dup.text, /^series: unchanged /);

    const add1 = captureLog(() => runSeries([
      'add', 't-basics',
      '--part', '1',
      '--phase', 'What',
      '--question', 'Why is s an unreliable stand-in for sigma at small n?',
      '--path', 'ep1/episode.json',
      '--video-path', 'ep1/out/episode.mp4',
      '--class-path', 'ep1/out/class.html',
      '--concepts', 'xbar,s,se',
      '--rule-sentence', 'When sigma is unknown, s fluctuates too, so tails must widen.',
      '--analogy', 'fourteen pulse dots',
      '--template', 'T5',
      '--template', 'T2',
      '--block', 'se=s01.c',
      '--date', '2026-11-25',
    ]));
    assert.equal(add1.code, 0, add1.text);
    assert.doesNotMatch(add1.text, /^WARN /m);

    const add2 = captureLog(() => runSeries([
      'add', 't-basics',
      '--part', '2',
      '--phase', 'How',
      '--question', 'How does df lock the t-table row?',
      '--path', 'ep2/episode.json',
      '--video-path', 'ep2/out/episode.mp4',
      '--class-path', 'ep2/out/class.html',
      '--concepts', 'df,t-star',
      '--rule-sentence', 'Fixing the sample mean locks the last observation.',
      '--analogy', 'padlocked card',
      '--template', 'T3',
      '--reach-back', 'Revisits 14 resting pulses and SE=2.539 from Part 1',
      '--date', '2026-11-25',
    ]));
    assert.equal(add2.code, 0, add2.text);

    const loop1 = captureLog(() => runSeries(['loop', 't-basics', 'Why is 1.771 wrong for 95% confidence?']));
    assert.equal(loop1.code, 0);

    const showJson = captureLog(() => runSeries(['show', 't-basics', '--json']));
    assert.equal(showJson.code, 0);
    const parsed = JSON.parse(showJson.text);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.series, 't-basics');
    assert.equal(parsed.home.name, 'resting-pulse-14');
    assert.equal(parsed.home.seed, 14);
    assert.equal(parsed.plan.length, 1);
    assert.deepEqual(parsed.plan[0].newIdeas, ['sample uncertainty', 'standard error', 't-width']);
    assert.equal(parsed.episodes.length, 2);
    assert.equal(parsed.episodes[0].videoPath, 'ep1/out/episode.mp4');
    assert.equal(parsed.episodes[0].classPath, 'ep1/out/class.html');
    assert.equal(parsed.ruleSentences.length, 2);
    assert.equal(parsed.visualsUsed.length, 2);
    assert.deepEqual(parsed.openLoops, ['Why is 1.771 wrong for 95% confidence?']);

    // --file <path> override works without positional slug
    const customFile = path.join(TMP, 'custom', 'ep-series.json');
    const fp = captureLog(() => runSeries([
      'plan', '--file', customFile,
      '--part', '1', '--phase', 'Why', '--question', 'Why does n-1 unbias variance?',
      '--new-ideas', 'df,unbiasedness',
    ]));
    assert.equal(fp.code, 0, fp.text);
    assert.equal(fs.existsSync(customFile), true);

    const fl = captureLog(() => runSeries(['loop', '--file', customFile, 'What about paired differences?']));
    assert.equal(fl.code, 0, fl.text);

    const fsShow = captureLog(() => runSeries(['show', '--file', customFile, '--compact']));
    assert.equal(fsShow.code, 0);
    const customDoc = JSON.parse(fsShow.text);
    assert.equal(customDoc.series, 'ep-series');
    assert.equal(customDoc.plan[0].phase, 'Why');
    assert.deepEqual(customDoc.openLoops, ['What about paired differences?']);
  } finally {
    if (prevDir === undefined) delete process.env.INKPRESS_SERIES_DIR;
    else process.env.INKPRESS_SERIES_DIR = prevDir;
    if (prevMem === undefined) delete process.env.VIZOS_MEMORY_PY;
    else process.env.VIZOS_MEMORY_PY = prevMem;
  }
});

test('plan validation: hard fail when newIdeas > 3 or invalid phase', () => {
  const okPlan = validateSeriesPlan([
    { part: 1, phase: 'What', question: 'Q1?', newIdeas: ['a', 'b', 'c'] },
  ]);
  assert.equal(okPlan.ok, true);

  const badPlan = validateSeriesPlan([
    { part: 1, phase: 'What', question: 'Q1?', newIdeas: ['a', 'b', 'c', 'd'] },
  ]);
  assert.equal(badPlan.ok, false);
  assert.match(badPlan.errors[0], /at most 3 new ideas/);

  const badPhase = validateSeriesPlan([
    { part: 1, phase: 'When', question: 'Q1?', newIdeas: ['a'] },
  ]);
  assert.equal(badPhase.ok, false);
  assert.match(badPhase.errors[0], /What\|How\|Why/);

  const customFile = path.join(TMP, 'plan-fail.json');
  const cliFail = captureLog(() => runSeries([
    'plan', '--file', customFile,
    '--part', '1', '--phase', 'What', '--question', 'Too many ideas',
    '--new-ideas', 'idea1,idea2,idea3,idea4',
  ]));
  assert.equal(cliFail.code, 1);
  assert.match(cliFail.text, /FAIL series .*at most 3 new ideas/);
  assert.equal(fs.existsSync(customFile), false);
});

test('reachBack enforcement: part >= 2 fails without reachBack metadata or early scenes 1-3 think stop', () => {
  assert.equal(validateEpisodeReachBack({ part: 1 }).ok, true);
  assert.equal(validateEpisodeReachBack({ part: 2 }).ok, false);
  assert.equal(validateEpisodeReachBack({ part: 2, reachBack: '' }).ok, false);
  assert.equal(validateEpisodeReachBack({ part: 2, reachBack: {} }).ok, false);
  assert.equal(validateEpisodeReachBack({ part: 2, reachBack: false }).ok, false);

  // Think stop only in scene 4 MUST FAIL
  const scene4Only = validateEpisodeReachBack({
    part: 2,
    scenes: [
      { id: 's01' },
      { id: 's02' },
      { id: 's03' },
      { id: 's04', think: { reachBack: true, prompt: 'Too late' } },
    ],
  });
  assert.equal(scene4Only.ok, false);
  assert.match(scene4Only.errors[0], /scenes 1-3/);

  // Think stop in scene 2 passes
  const scene2Pass = validateEpisodeReachBack({
    part: 2,
    scenes: [
      { id: 's01' },
      { id: 's02', beats: [{ id: 's02.b', think: { reachBack: true, prompt: 'Recall Part 1 SE?' } }] },
    ],
  });
  assert.equal(scene2Pass.ok, true);
  assert.equal(scene2Pass.hasReachBack, true);

  // CLI add enforcement with episode JSON file on disk
  const seriesFile = path.join(TMP, 'rb-series.json');
  const ep2Bad = path.join(TMP, 'ep2-bad.json');
  fs.writeFileSync(ep2Bad, JSON.stringify({
    part: 2,
    scenes: [{ id: 's01' }, { id: 's02' }, { id: 's03' }, { id: 's04', think: { reachBack: true } }],
  }));

  const failNoRb = captureLog(() => runSeries([
    'add', '--file', seriesFile,
    '--part', '2', '--question', 'Why df?', '--path', ep2Bad,
  ]));
  assert.equal(failNoRb.code, 1);
  assert.match(failNoRb.text, /FAIL series .*reachBack/);

  const ep2Good = path.join(TMP, 'ep2-good.json');
  fs.writeFileSync(ep2Good, JSON.stringify({
    part: 2,
    scenes: [{ id: 's01' }, { id: 's02', think: { reachBack: true, prompt: 'Recall Part 1?' } }],
  }));
  const passFileThink = captureLog(() => runSeries([
    'add', '--file', seriesFile,
    '--part', '2', '--question', 'Why df?', '--path', ep2Good,
  ]));
  assert.equal(passFileThink.code, 0, passFileThink.text);

  // --reach-back CLI flag also satisfies part 3 even when path doesn't exist
  const passMeta = captureLog(() => runSeries([
    'add', '--file', seriesFile,
    '--part', '3', '--question', 'Why t-table?', '--path', 'missing/ep3.json',
    '--reach-back', 'Recalls df=n-1 padlock from Part 2',
  ]));
  assert.equal(passMeta.code, 0, passMeta.text);
});

test('visualsUsed repetition warnings: repeated analogy and 3 consecutive templates', () => {
  // 2 consecutive templates -> no warning
  const twoOnly = validateVisualsRepetition({
    episodes: [
      { part: 1, visualsUsed: { analogies: ['rain gauge'], templates: ['T2'] } },
      { part: 2, visualsUsed: { analogies: ['padlock'], templates: ['T2'] } },
    ],
    visualsUsed: [
      { part: 1, analogies: ['rain gauge'], templates: ['T2'] },
      { part: 2, analogies: ['padlock'], templates: ['T2'] },
    ],
  });
  assert.equal(twoOnly.warnings.length, 0, `unexpected warnings: ${twoOnly.warnings}`);

  // 3 consecutive templates across episodes + repeated analogy -> 2 warnings
  const threeConsec = validateVisualsRepetition({
    episodes: [
      { part: 1, visualsUsed: { analogies: ['Rain Gauge'], templates: ['T2'] } },
      { part: 2, visualsUsed: { analogies: ['padlock'], templates: ['T2'] } },
      { part: 3, visualsUsed: { analogies: ['rain gauge'], templates: ['T2'] } },
    ],
  });
  assert.equal(threeConsec.warnings.length, 2);
  assert.ok(threeConsec.warnings.some((w) => /analogy .* repeated/i.test(w)));
  assert.ok(threeConsec.warnings.some((w) => /repeated 3 consecutive times/i.test(w)));

  // 3 consecutive templates within one episode
  const withinEp = validateVisualsRepetition({
    episodes: [{ part: 1, visualsUsed: { templates: ['T1', 'T1', 'T1'] } }],
  });
  assert.equal(withinEp.warnings.length, 1);
  assert.match(withinEp.warnings[0], /repeated 3 consecutive times/);

  // CLI add emits WARN series on repetition
  const visFile = path.join(TMP, 'vis-series.json');
  assert.equal(captureLog(() => runSeries([
    'add', '--file', visFile, '--part', '1', '--question', 'Q1', '--path', 'ep1.json',
    '--analogy', 'balance scale', '--template', 'T2',
  ])).code, 0);
  const addWarn = captureLog(() => runSeries([
    'add', '--file', visFile, '--part', '2', '--question', 'Q2', '--path', 'ep2.json',
    '--analogy', 'Balance Scale', '--template', 'T2', '--reach-back', 'Recalls scale from Part 1',
  ]));
  assert.equal(addWarn.code, 0);
  assert.match(addWarn.text, /^WARN series \| visualsUsed: analogy "Balance Scale" repeated/m);

  const loaded = readSeriesDoc({ file: visFile });
  const docCheck = validateSeriesDoc(loaded.doc);
  assert.equal(docCheck.ok, true);
  assert.equal(docCheck.warnings.length, 1);
});
