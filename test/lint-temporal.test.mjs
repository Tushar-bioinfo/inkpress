import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STACKED_PAUSE_CAP_SEC,
  TEMPORAL_LINT_RULES,
  Q_HOLD_MIN_SEC,
  lintVideoEpisode,
} from '../cli/video-lint.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'test', 'fixtures', 'lint-temporal');
const VALID_CUT_DIR = path.join(FIXTURES_DIR, 'valid-cut');
const MUTATIONS_DIR = path.join(FIXTURES_DIR, 'mutations');
const TEMPORAL_CLI = path.join(REPO_ROOT, 'tools', 'lint-temporal.mjs');

const BASE_SPINE = [
  '# Temporal Test Spine',
  '',
  '## Teaching Brief',
  '1. **What is really happening, in my own words?** Each discrete slot scales the incoming input by one-half along a steady linear tray.',
  '2. **Wrong guess a beginner makes:** Assuming scaling moves linearly up without tracking the half attenuation per step.',
  '3. **What the viewer will see that shows the guess is wrong:** The cutaway ramp shows each step cutting height in half across the tray.',
  '4. **One everyday picture, why it behaves like the math, and where it stops working:** A notched tray pouring half at a time; breaks when slots hold uneven capacities.',
  '5. **Real situation it lives in:** Tracking proportional decay across discrete batches.',
  '6. **Arc (question -> surprise -> payoff -> where it breaks):** Question step scaling -> cut to formula -> tie half factor to ramp -> uneven capacity limit.',
  '',
].join('\n');

const BASE_ASSETS_SRC = `globalThis.__INK_VIDEO_ASSETS = {
  anchors: {
    'trayProp:slot0': { x: 300, y: 280, w: 240, h: 200 },
    'trayProp:slot1': { x: 560, y: 280, w: 240, h: 200 },
    'eqHalf:half': { x: 1220, y: 280, w: 180, h: 180 },
    'cutawayWave:ramp': { x: 420, y: 280, w: 280, h: 220 },
  },
  parts: {
    trayProp: {
      kind: 'prop',
      box: { x: 260, y: 240, w: 620, h: 360 },
      customPicture: true,
      draw(S, pState) {
        S.poly([[260, 240], [880, 240], [880, 600], [260, 600]], { c: 'c1', fill: 'crayon', a: pState.effA });
        S.label(570, 420, 'Tray step', { size: 42, c: 'ink', a: pState.effA });
      },
    },
    eqHalf: {
      kind: 'equation',
      box: { x: 980, y: 260, w: 640, h: 240 },
      math: {
        x: 1300,
        y: 380,
        tex: '\\\\focus{a}{y} = \\\\focus{half}{\\\\dfrac{1}{2}} \\\\cdot x',
        size: 64,
        c: 'mathInk',
      },
    },
    cutawayWave: {
      kind: 'mechanism',
      box: { x: 340, y: 240, w: 680, h: 360 },
      customPicture: true,
      draw(S, pState) {
        S.path([[380, 520], [560, 380], [740, 310], [960, 280]], { c: 'c2', w: 5, a: pState.effA });
        S.label(680, 560, 'Wave ramp', { size: 42, c: 'ink', a: pState.effA });
      },
    },
    smallBox: {
      kind: 'prop',
      box: { x: 420, y: 260, w: 540, h: 220 },
      customPicture: true,
    },
    fullBoard: {
      kind: 'prop',
      box: { x: 100, y: 110, w: 1720, h: 800 },
      customPicture: true,
    },
  },
};
`;

function makeTempEpisode({ episode, assetsSrc = BASE_ASSETS_SRC, numbers = null, cues = null, vtt = null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-lint-temporal-'));
  fs.writeFileSync(path.join(dir, 'episode.json'), JSON.stringify(episode, null, 2));
  fs.writeFileSync(path.join(dir, 'assets.js'), assetsSrc);
  fs.writeFileSync(path.join(dir, 'SPINE.md'), BASE_SPINE);
  if (numbers !== null) {
    fs.writeFileSync(path.join(dir, 'numbers.json'), JSON.stringify(numbers, null, 2));
  }
  if (cues !== null) {
    fs.mkdirSync(path.join(dir, 'narration'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'narration', 'cues.json'), JSON.stringify(cues, null, 2));
  }
  if (vtt !== null) {
    fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'out', 'captions.vtt'), vtt);
  }
  return {
    dir,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function runTemporalCliProc(args, envExtra = null) {
  try {
    const stdout = execFileSync(process.execPath, [TEMPORAL_CLI, ...args], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: envExtra ? { ...process.env, ...envExtra } : process.env,
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: err.stdout ? String(err.stdout) : '',
      stderr: err.stderr ? String(err.stderr) : '',
    };
  }
}

test('1. Exported temporal constants and clean mutations directory structure', () => {
  assert.equal(STACKED_PAUSE_CAP_SEC, 2.0);
  assert.equal(Q_HOLD_MIN_SEC, 3.5);
  assert.deepEqual(TEMPORAL_LINT_RULES, [
    'cut-continuity',
    'stacked-pause-cap',
    'raw-latex-leak',
    'camera-noop-zoom',
  ]);
  const entries = fs.readdirSync(MUTATIONS_DIR, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  assert.equal(entries.every((e) => e.isDirectory()), true, 'mutations/ must contain only fixture directories');
  assert.deepEqual(
    entries.map((e) => e.name),
    ['94a6302-reversion', 'camera-absent', 'raw-latex-leak', 'stacked-pause'],
  );
});

test('2. tools/lint-temporal.mjs CLI contract: valid-cut, 4 single-rule mutations, last-positional wins, env fallback, --json, exit 2', () => {
  const fullValid = lintVideoEpisode(VALID_CUT_DIR, { draft: false });
  assert.equal(fullValid.ok, true, JSON.stringify(fullValid.fails));
  assert.equal(fullValid.warns.length, 0, JSON.stringify(fullValid.warns));

  const cliValid = runTemporalCliProc([VALID_CUT_DIR]);
  assert.equal(cliValid.status, 0, cliValid.stderr + cliValid.stdout);
  assert.equal(cliValid.stdout.trim(), '');

  const expectedRules = {
    '94a6302-reversion': 'cut-continuity',
    'stacked-pause': 'stacked-pause-cap',
    'raw-latex-leak': 'raw-latex-leak',
    'camera-absent': 'camera-noop-zoom',
  };
  for (const [name, rule] of Object.entries(expectedRules)) {
    const mutDir = path.join(MUTATIONS_DIR, name);
    const res = runTemporalCliProc([mutDir]);
    assert.equal(res.status, 1, `${name}: expected exit 1, got ${res.status} stderr=${res.stderr}`);
    const lines = res.stdout.trim().split('\n').filter(Boolean);
    assert.ok(lines.length >= 1, `${name}: expected at least 1 output line`);
    for (const line of lines) {
      assert.match(line, /^\S+ \S+ .+/, `${name}: expected "<rule> <field> <msg>" format, got: ${line}`);
      assert.equal(line.split(' ')[0], rule, `${name}: expected single isolated rule "${rule}", got line: ${line}`);
    }
  }

  // Last positional wins (with multiple positionals AND overriding STUDIO_MUTATION_FIXTURE)
  const mutReversion = path.join(MUTATIONS_DIR, '94a6302-reversion');
  const mutPause = path.join(MUTATIONS_DIR, 'stacked-pause');
  const lastBad = runTemporalCliProc([VALID_CUT_DIR, mutReversion]);
  assert.equal(lastBad.status, 1);
  assert.match(lastBad.stdout, /^cut-continuity /);

  const lastGood = runTemporalCliProc([mutReversion, VALID_CUT_DIR], { STUDIO_MUTATION_FIXTURE: mutPause });
  assert.equal(lastGood.status, 0, lastGood.stdout + lastGood.stderr);
  assert.equal(lastGood.stdout.trim(), '');

  // STUDIO_MUTATION_FIXTURE fallback when no positionals given
  const envOnly = runTemporalCliProc([], { STUDIO_MUTATION_FIXTURE: mutPause });
  assert.equal(envOnly.status, 1);
  assert.match(envOnly.stdout, /^stacked-pause-cap /);

  // --json output contract
  const jsonValid = runTemporalCliProc(['--json', VALID_CUT_DIR]);
  assert.equal(jsonValid.status, 0);
  const parsedOk = JSON.parse(jsonValid.stdout);
  assert.equal(parsedOk.ok, true);
  assert.deepEqual(parsedOk.findings, []);

  const jsonBad = runTemporalCliProc(['--json', path.join(MUTATIONS_DIR, 'raw-latex-leak')]);
  assert.equal(jsonBad.status, 1);
  const parsedBad = JSON.parse(jsonBad.stdout);
  assert.equal(parsedBad.ok, false);
  assert.ok(parsedBad.findings.length >= 1 && parsedBad.findings.every((f) => f.rule === 'raw-latex-leak'));

  // Exit code 2 errors: missing arg, unknown option, missing file, bad JSON
  const cleanEnv = { STUDIO_MUTATION_FIXTURE: '' };
  assert.equal(runTemporalCliProc([], cleanEnv).status, 2);
  assert.equal(runTemporalCliProc(['--bogus-flag', VALID_CUT_DIR], cleanEnv).status, 2);
  assert.equal(runTemporalCliProc([path.join(FIXTURES_DIR, 'does-not-exist')], cleanEnv).status, 2);

  const badJsonDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-temporal-badjson-'));
  try {
    fs.writeFileSync(path.join(badJsonDir, 'episode.json'), '{not-valid-json');
    assert.equal(runTemporalCliProc([badJsonDir], cleanEnv).status, 2);
  } finally {
    fs.rmSync(badJsonDir, { recursive: true, force: true });
  }
});

test('3. cut-continuity: rejects pre-cut release/revert/drop/recolor without reset; allows deliberate reset & clean carry', () => {
  const mkCutEp = (mutator) => {
    const ep = {
      meta: { id: 'cut-cont', title: 'Cut continuity check', prereqKnows: 2, angles: { logical: ['s01.a'], mathematical: ['s01.b'], visual: ['s01.a'], geometrical: ['s01.a'] } },
      audio: { preset: 'calm-tutor', rate: 0.87 },
      scenes: [{
        id: 's01',
        initialParts: ['trayProp'],
        landmarks: ['trayProp'],
        beats: [
          {
            id: 's01.a',
            narration: 'Inspect the tray compartment steadily [pause point] before pulling back.',
            shows: [{ claim: 'tray cutaway', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' } },
              { at: 'clause:1', shot: { verb: 'back' } },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.b',
            narration: 'Cut smoothly onto the equation while preserving carried state [pause point] then lean into the half factor [pause point] and step back.',
            shows: [{ claim: 'eq half', target: 'eqHalf', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'cut', to: 'eqHalf', focus: 'eqHalf:a', twins: [], reset: true } },
              { at: 'clause:1', shot: { verb: 'lean', target: 'eqHalf:half', frame: 'eqHalf' } },
              { at: 'clause:2', shot: { verb: 'back' } },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    };
    mutator(ep);
    return makeTempEpisode({ episode: ep });
  };

  const preCutRelease = mkCutEp((ep) => {
    ep.scenes[0].beats[0].subCues.push({ at: 'post', release: true });
    delete ep.scenes[0].beats[1].subCues[0].shot.reset;
  });
  const deliberateResetAfterRelease = mkCutEp((ep) => {
    ep.scenes[0].beats[0].subCues.push({ at: 'post', release: true });
    // reset: true on cut allows pre-cut release deliberately
  });
  const silentDropCarriedFocus = mkCutEp((ep) => {
    ep.scenes[0].beats[0].subCues[0].shot.focus = 'trayProp:slot0';
    ep.scenes[0].beats[1].subCues[0].shot = { verb: 'cut', to: ['eqHalf', 'trayProp'] };
  });
  const chosenRevertPreCut = mkCutEp((ep) => {
    ep.scenes[0].beats[0].subCues[0].chosen = 'trayProp';
    ep.scenes[0].beats[0].subCues.push({ at: 'clause:1', settled: 'trayProp' });
    delete ep.scenes[0].beats[1].subCues[0].shot.reset;
  });
  const sceneBoundaryColorFlip = makeTempEpisode({
    episode: {
      meta: { id: 'cut-color-flip', title: 'Scene cut color flip', prereqKnows: 2, angles: { logical: ['s01.a'], mathematical: ['s02.a'], visual: ['s01.a'], geometrical: ['s02.a'] } },
      audio: { preset: 'calm-tutor', rate: 0.87 },
      scenes: [
        {
          id: 's01',
          initialParts: ['trayProp'],
          landmarks: ['trayProp'],
          beats: [{
            id: 's01.a',
            narration: 'Highlight slot zero in rose pen one [pause point] before pulling back.',
            shows: [{ claim: 'tray', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' }, spotlight: { targets: ['trayProp:slot0'], c: 'c1' } },
              { at: 'clause:1', shot: { verb: 'back' } },
            ],
          }],
        },
        {
          id: 's02',
          initialParts: ['trayProp'],
          beats: [{
            id: 's02.a',
            narration: 'Continue with the same carried tray [pause point] then lean in and pull wide.',
            shows: [{ claim: 'tray carry', target: 'trayProp', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' }, spotlight: { targets: ['trayProp:slot0'], c: 'c2' } },
              { at: 'clause:1', shot: { verb: 'back' } },
            ],
          }],
        },
      ],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  try {
    for (const [label, ep] of [
      ['preCutRelease', preCutRelease],
      ['silentDropCarriedFocus', silentDropCarriedFocus],
      ['chosenRevertPreCut', chosenRevertPreCut],
      ['sceneBoundaryColorFlip', sceneBoundaryColorFlip],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected cut-continuity failure`);
      assert.ok(res.fails.some((f) => f.rule === 'cut-continuity'), `${label}: expected cut-continuity fail, got ${JSON.stringify(res.fails)}`);
    }

    const okDelib = lintVideoEpisode(deliberateResetAfterRelease.dir, { draft: false });
    assert.equal(okDelib.ok, true, JSON.stringify(okDelib.fails));
    assert.equal(okDelib.warns.length, 0, JSON.stringify(okDelib.warns));
  } finally {
    preCutRelease.cleanup();
    deliberateResetAfterRelease.cleanup();
    silentDropCarriedFocus.cleanup();
    chosenRevertPreCut.cleanup();
    sceneBoundaryColorFlip.cleanup();
  }
});

test('4. stacked-pause-cap: caps stacked pauses <= 2.0s while respecting Sprint 6 absorption and Q_HOLD_MIN_SEC stops', () => {
  const mkPauseEp = (beat1Patch, beat2Holds = { leadSec: 0.3, postSec: 1.5 }, cues = null) => makeTempEpisode({
    cues,
    episode: {
      meta: { id: 'pause-cap', title: 'Stacked pause check', prereqKnows: 2, angles: { logical: ['s01.a'], mathematical: ['s01.b'], visual: ['s01.a'], geometrical: ['s01.b'] } },
      audio: { preset: 'calm-tutor', rate: 0.87 },
      scenes: [{
        id: 's01',
        initialParts: ['trayProp'],
        beats: [
          {
            id: 's01.a',
            narration: 'Inspect the tray compartment carefully on our workbench [pause point] before pulling back wide.',
            shows: [{ claim: 'tray', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' } },
              { at: 'clause:1', shot: { verb: 'back' } },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
            ...beat1Patch,
          },
          {
            id: 's01.b',
            narration: 'Cut to the formula strip [pause point] then lean cleanly onto the half factor [pause point] before pulling back.',
            shows: [{ claim: 'eq', target: 'eqHalf', at: 'clause:0' }],
            subCues: [
              { at: 'clause:0', shot: { verb: 'cut', to: 'eqHalf', reset: true } },
              { at: 'clause:1', shot: { verb: 'lean', target: 'eqHalf:half', frame: 'eqHalf' } },
              { at: 'clause:2', shot: { verb: 'back' } },
            ],
            holds: beat2Holds,
          },
        ],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  // Negative cases:
  const stackedTrailingTags = mkPauseEp({
    narration: 'Inspect the tray compartment carefully [pause point] before pulling back wide. [pause point] [pause 1.9]',
  });
  const unabsorbedCues = mkPauseEp(
    { narration: 'Inspect the tray compartment carefully [pause point] before pulling back wide. [pause breath]' },
    { leadSec: 0.3, postSec: 1.5 },
    {
      pointPauseSec: 1.3,
      beats: {
        's01.a': { beatId: 's01.a', startSec: 0, leadSec: 0.3, durSec: 6.2, holdSec: 1.5, clauses: [{ text: 'Inspect the tray', beatStartSec: 0, beatEndSec: 1.7 }, { text: 'before pulling back wide', beatStartSec: 3.0, beatEndSec: 4.2 }] },
        's01.b': { beatId: 's01.b', startSec: 7.7, leadSec: 0.3, durSec: 7.5, holdSec: 1.5, clauses: [{ text: 'Cut to formula', beatStartSec: 0, beatEndSec: 1.5 }, { text: 'then lean half', beatStartSec: 2.8, beatEndSec: 4.0 }, { text: 'before pulling back', beatStartSec: 5.3, beatEndSec: 5.7 }] },
      },
    },
  );
  const midBeatRun = mkPauseEp({
    narration: 'Inspect the tray carefully [pause point] [pause 1.2] before pulling back wide.',
  });
  const endSubCuePauseStack = mkPauseEp({
    subCues: [
      { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' } },
      { at: 'clause:1', shot: { verb: 'back' } },
      { at: 'end', pause: 1.0 },
    ],
  });

  // Positive cases:
  const absorbedBreath = mkPauseEp({
    narration: 'Inspect the tray compartment carefully [pause point] before pulling back wide. [pause breath]',
  }, { leadSec: 0.3, postSec: 1.5 });
  const exemptThinkStop = mkPauseEp({
    think: 'Which slot holds half next?',
    stop: true,
    narration: 'Inspect the tray compartment carefully [pause point] and predict the next slot cleanly. [pause breath]',
    holds: { leadSec: 0.3, postSec: 4.5 },
  });

  try {
    for (const [label, ep] of [
      ['stackedTrailingTags', stackedTrailingTags],
      ['unabsorbedCues', unabsorbedCues],
      ['midBeatRun', midBeatRun],
      ['endSubCuePauseStack', endSubCuePauseStack],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected stacked-pause-cap fail`);
      assert.ok(res.fails.some((f) => f.rule === 'stacked-pause-cap'), `${label}: missing stacked-pause-cap in ${JSON.stringify(res.fails)}`);
    }

    for (const [label, ep] of [['absorbedBreath', absorbedBreath], ['exemptThinkStop', exemptThinkStop]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.fails.filter((f) => f.rule === 'stacked-pause-cap').length, 0, `${label}: unexpected stacked-pause-cap: ${JSON.stringify(res.fails)}`);
      if (label === 'absorbedBreath') {
        assert.equal(res.ok, true, `${label}: ${JSON.stringify(res.fails)}`);
      }
    }
  } finally {
    stackedTrailingTags.cleanup();
    unabsorbedCues.cleanup();
    midBeatRun.cleanup();
    endSubCuePauseStack.cleanup();
    absorbedBreath.cleanup();
    exemptThinkStop.cleanup();
  }
});

test('5. raw-latex-leak: flags mid-beat S.text/label/tag/prompt/VTT leaks; passes rendered math & Windows paths', () => {
  const mkTexEp = ({ assetsSrc = BASE_ASSETS_SRC, title = 'Latex check', think = null, vtt = null } = {}) => makeTempEpisode({
    assetsSrc,
    vtt,
    episode: {
      meta: { id: 'latex-check', title, prereqKnows: 2, angles: { logical: ['s01.a'], mathematical: ['s01.a'], visual: ['s01.a'], geometrical: ['s01.a'] } },
      audio: { preset: 'calm-tutor', rate: 0.87 },
      scenes: [{
        id: 's01',
        initialParts: ['trayProp', 'eqHalf'],
        beats: [{
          id: 's01.a',
          ...(think ? { think, stop: true } : {}),
          narration: 'Examine the tray step carefully [pause point] and inspect the rendered formula cleanly before stepping back.',
          shows: [
            { claim: 'tray cutaway', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' },
            { claim: 'eq', target: 'eqHalf', at: 'clause:1' },
          ],
          subCues: [
            { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' } },
            { at: 'clause:1', shot: { verb: 'back' }, provenance: { symbol: 'h', tex: '\\dfrac{1}{2}', meaning: 'half factor', from: 'trayProp:slot0' } },
          ],
          holds: { leadSec: 0.3, postSec: think ? 4.5 : 1.5 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  const midBeatLeak = mkTexEp({
    assetsSrc: BASE_ASSETS_SRC.replace(
      'draw(S, pState) {\n        S.poly',
      "draw(S, pState, ctx) {\n        if (ctx.clauseIdx >= 1 || ctx.beatP >= 0.4) S.text(570, 500, 'Scale \\\\tfrac{1}{2} now', { size: 32, c: 'c2' });\n        S.poly",
    ),
  });
  const tagNoMathLeak = mkTexEp({
    assetsSrc: BASE_ASSETS_SRC.replace(
      "kind: 'prop',\n      box: { x: 260, y: 240, w: 620, h: 360 },",
      "kind: 'prop',\n      box: { x: 260, y: 240, w: 620, h: 360 },\n      tag: { text: 'Ratio \\\\frac{1}{2}', math: false },",
    ),
  });
  const promptLeak = mkTexEp({ think: 'What is \\sqrt{x} here?' });
  const vttLeak = mkTexEp({
    vtt: 'WEBVTT\n\n1\n00:00:00.300 --> 00:00:07.000\nKeep \\tfrac{1}{2} per step cleanly.\n',
  });

  const mathTagOk = mkTexEp({
    assetsSrc: BASE_ASSETS_SRC.replace(
      'draw(S, pState) {\n        S.poly',
      "draw(S, pState, ctx) {\n        S.tag(570, 500, '\\\\tfrac{1}{2}', { math: true, c: 'c2' });\n        S.poly",
    ),
  });
  const windowsPathOk = mkTexEp({ title: 'Path check' , assetsSrc: BASE_ASSETS_SRC.replace("'Tray step'", "'C:\\\\Users\\\\demo\\\\file.txt'") });

  try {
    for (const [label, ep] of [
      ['midBeatLeak', midBeatLeak],
      ['tagNoMathLeak', tagNoMathLeak],
      ['promptLeak', promptLeak],
      ['vttLeak', vttLeak],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected raw-latex-leak fail`);
      assert.ok(res.fails.some((f) => f.rule === 'raw-latex-leak'), `${label}: missing raw-latex-leak in ${JSON.stringify(res.fails)}`);
    }

    for (const [label, ep] of [['mathTagOk', mathTagOk], ['windowsPathOk', windowsPathOk]]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.fails.filter((f) => f.rule === 'raw-latex-leak').length, 0, `${label}: unexpected raw-latex-leak: ${JSON.stringify(res.fails)}`);
    }
  } finally {
    midBeatLeak.cleanup();
    tagNoMathLeak.cleanup();
    promptLeak.cleanup();
    vttLeak.cleanup();
    mathTagOk.cleanup();
    windowsPathOk.cleanup();
  }
});

test('6. camera-noop-zoom extensions + preserved dwell rules (beat-state-dwell, formula-beat-dwell)', () => {
  const mkCamEp = (subCuesOrScenes) => {
    const scenes = Array.isArray(subCuesOrScenes[0]?.beats)
      ? subCuesOrScenes
      : [{
        id: 's01',
        initialParts: ['trayProp', 'smallBox', 'fullBoard'],
        beats: [{
          id: 's01.a',
          narration: 'Look across the apparatus carefully [pause point] and return smoothly wide.',
          shows: [{ claim: 'tray', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' }],
          subCues: subCuesOrScenes,
          holds: { leadSec: 0.3, postSec: 1.5 },
        }],
      }];
    return makeTempEpisode({
      episode: {
        meta: { id: 'cam-ext', title: 'Camera check', prereqKnows: 2, angles: { logical: ['s01.a'], mathematical: ['s01.a'], visual: ['s01.a'], geometrical: ['s01.a'] } },
        audio: { preset: 'calm-tutor', rate: 0.87 },
        scenes,
        class: { cover: {}, knobs: [], moves: [], l3: {} },
      },
    });
  };

  const centerToBack = mkCamEp([
    { at: 'clause:0', shot: { verb: 'center', target: 'trayProp' } },
    { at: 'clause:1', shot: { verb: 'back' } },
  ]);
  const leanCamFalse = mkCamEp([
    { at: 'clause:0', shot: { verb: 'lean', target: 'smallBox', camera: false } },
    { at: 'clause:1', shot: { verb: 'back' } },
  ]);
  const leanNoTarget = mkCamEp([
    { at: 'clause:0', shot: { verb: 'lean' } },
    { at: 'clause:1', shot: { verb: 'back' } },
  ]);
  const cameraTrueNoFocus = mkCamEp([
    { at: 'clause:0', camera: true, show: 'smallBox' },
    { at: 'clause:1', shot: { verb: 'back' } },
  ]);
  const bareNumericCam = mkCamEp([
    { at: 'clause:0', shot: { verb: 'walk', zoom: 1.35 } },
    { at: 'clause:1', shot: { verb: 'back' } },
  ]);
  const sameTsCancel = mkCamEp([
    { at: 'clause:0', shot: { verb: 'lean', target: 'smallBox' } },
    { at: 'clause:0', shot: { verb: 'back' } },
  ]);

  const cutWalkBackAfterLean = mkCamEp([{
    id: 's01',
    initialParts: ['trayProp', 'eqHalf'],
    beats: [
      {
        id: 's01.a',
        narration: 'Lean into slot zero [pause point] on the tray.',
        shows: [{ claim: 'tray', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' }],
        subCues: [{ at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' } }],
        holds: { leadSec: 0.3, postSec: 1.5 },
      },
      {
        id: 's01.b',
        narration: 'Cut to the equation [pause point] walk to half [pause point] and return wide.',
        shows: [{ claim: 'eq', target: 'eqHalf', at: 'clause:0' }],
        subCues: [
          { at: 'clause:0', shot: { verb: 'cut', to: 'eqHalf', focus: 'eqHalf:a', twins: [], reset: true } },
          { at: 'clause:1', shot: { verb: 'walk', focus: 'eqHalf:half' } },
          { at: 'clause:2', shot: { verb: 'back' } },
        ],
        holds: { leadSec: 0.3, postSec: 1.5 },
      },
    ],
  }]);

  // Verify existing dwell rules stay active
  const shortHoldDwell = makeTempEpisode({
    episode: {
      meta: { id: 'dwell-check', title: 'Dwell check', prereqKnows: 2, angles: { logical: ['s01.a'], mathematical: ['s01.a'], visual: ['s01.a'], geometrical: ['s01.a'] } },
      audio: { preset: 'calm-tutor', rate: 0.87 },
      scenes: [{
        id: 's01',
        initialParts: ['trayProp'],
        beats: [{
          id: 's01.a',
          narration: 'Watch the tray step [pause point] and return wide.',
          shows: [{ claim: 'tray', target: 'trayProp', kind: 'cutaway', cutaway: true, at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: { verb: 'lean', target: 'trayProp:slot0', frame: 'trayProp' } },
            { at: 'clause:1', shot: { verb: 'back' } },
          ],
          holds: { leadSec: 0.3, postSec: 0.2 },
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    },
  });

  try {
    for (const [label, ep] of [
      ['centerToBack', centerToBack],
      ['leanCamFalse', leanCamFalse],
      ['leanNoTarget', leanNoTarget],
      ['cameraTrueNoFocus', cameraTrueNoFocus],
      ['bareNumericCam', bareNumericCam],
      ['sameTsCancel', sameTsCancel],
    ]) {
      const res = lintVideoEpisode(ep.dir, { draft: false });
      assert.equal(res.ok, false, `${label}: expected camera-noop-zoom fail`);
      assert.ok(res.fails.some((f) => f.rule === 'camera-noop-zoom'), `${label}: missing camera-noop-zoom in ${JSON.stringify(res.fails)}`);
    }

    const okAfterLean = lintVideoEpisode(cutWalkBackAfterLean.dir, { draft: false });
    assert.equal(okAfterLean.ok, true, JSON.stringify(okAfterLean.fails));
    assert.equal(okAfterLean.warns.length, 0, JSON.stringify(okAfterLean.warns));

    const rDwell = lintVideoEpisode(shortHoldDwell.dir, { draft: false });
    assert.equal(rDwell.ok, false);
    assert.ok(rDwell.fails.some((f) => f.rule === 'beat-state-dwell'), JSON.stringify(rDwell.fails));
  } finally {
    centerToBack.cleanup();
    leanCamFalse.cleanup();
    leanNoTarget.cleanup();
    cameraTrueNoFocus.cleanup();
    bareNumericCam.cleanup();
    sameTsCancel.cleanup();
    cutWalkBackAfterLean.cleanup();
    shortHoldDwell.cleanup();
  }
});
