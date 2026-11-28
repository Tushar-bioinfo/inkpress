#!/usr/bin/env node
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCdpSender, withBrowser } from '../tools/chrome.mjs';
import { parseArgs } from '../cli/main.mjs';
import { buildClassHtml } from '../cli/lesson.mjs';
import { lintLesson, loadLessonInput } from '../cli/lesson-lint.mjs';
import { lintVideoEpisode, validateGate6Audit } from '../cli/video-lint.mjs';
import {
  VIDEO_MAX_BYTES,
  computeVideoBitrateCap,
  initVideoEpisode,
  tightenBitrateCap,
} from '../cli/video.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-video-cli-test-'));

after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function runInk(args, extraEnv = {}, cwd = ROOT) {
  return cp.spawnSync(BIN, args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: path.join(TMP, 'state'),
      INKPRESS_PROFILE: path.join(TMP, 'profile.json'),
      INKPRESS_SERIES_DIR: path.join(TMP, 'series'),
      VIZOS_HOME: path.join(TMP, 'vizos'),
      VIZOS_MEMORY_PY: '',
      ...extraEnv,
    },
  });
}

function ffprobeJson(file) {
  const res = cp.spawnSync('ffprobe', [
    '-v', 'error', '-show_format', '-show_streams', '-of', 'json', file,
  ], { encoding: 'utf8' });
  assert.equal(res.status, 0, `ffprobe failed on ${file}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

function isPngFile(filePath) {
  const buf = fs.readFileSync(filePath);
  return buf.length > 64 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
}

function createTwoSceneParityFixture(dir, { part = 1, extraEpisodePatch = null } = {}) {
  fs.mkdirSync(path.join(dir, 'scenes'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'narration'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'out'), { recursive: true });

  const toySrc = `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function compute(knobs = {}) {
  const n = Math.max(4, Math.round(Number(knobs.n ?? 14)));
  const s = Math.max(1, Number(knobs.s ?? 9.5));
  const xbar = 63.3;
  const df = n - 1;
  const se = Number((s / Math.sqrt(n)).toFixed(3));
  const tStar = df <= 13 ? 2.160 : (df <= 19 ? 2.093 : 2.045);
  const me = Number((tStar * se).toFixed(2));
  return {
    sample: { n, s, xbar, df },
    calc: { se, tStar, me },
    trap: { val: 1.771 },
  };
}

const isMain = typeof process !== 'undefined' && Array.isArray(process.argv) && process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const d = path.dirname(fileURLToPath(import.meta.url));
  fs.writeFileSync(path.join(d, 'numbers.json'), JSON.stringify(compute(), null, 2) + '\\n', 'utf8');
}
`;
  fs.writeFileSync(path.join(dir, 'toy.mjs'), toySrc, 'utf8');
  const toyRun = cp.spawnSync(process.execPath, [path.join(dir, 'toy.mjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(toyRun.status, 0, toyRun.stderr);

  const assetsSrc = `(function (global) {
  'use strict';

  function createAssets() {
    return {
      order: ['heroPlot', 'pulseMeter', 'sampleDots', 'meanMarker', 'sdBracket', 'formulaCard', 'tailPlot'],
      anchors: {
        heroPlot: { x: 180, y: 140, w: 1560, h: 760 },
        pulseMeter: { x: 220, y: 220, w: 220, h: 140 },
        sampleDots: { x: 260, y: 260, w: 1400, h: 420 },
        meanMarker: { x: 920, y: 240, w: 80, h: 460 },
        sdBracket: { x: 940, y: 520, w: 320, h: 140 },
        formulaCard: { x: 420, y: 220, w: 1080, h: 520 },
        tailPlot: { x: 240, y: 180, w: 1440, h: 680 },
        tailCutoff: { x: 640, y: 360, w: 640, h: 260 },
      },
      parts: {
        heroPlot: {
          kind: 'figure',
          box: { x: 180, y: 140, w: 1560, h: 760 },
          draw: function (S, pState) {
            S.plotBox(180, 140, 1560, 760, { edges: true, seed: 5 });
            S.label(960, 200, 'Resting pulse sample of 14 adults', {
              size: 42, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
            });
          },
        },
        pulseMeter: {
          kind: 'prop',
          box: { x: 220, y: 220, w: 220, h: 140 },
          draw: function (S, pState) {
            S.poly([[230, 230], [430, 230], [430, 350], [230, 350]], {
              c: 'ink', fc: 'paper2', fill: 'solid', w: 4, a: pState.effA,
            });
            S.path([[248, 295], [282, 295], [300, 255], [320, 330], [340, 275], [362, 295], [412, 295]], {
              c: 'c2', w: 4.5, a: pState.effA,
            });
          },
        },
        sampleDots: {
          kind: 'dots',
          box: { x: 260, y: 260, w: 1400, h: 420 },
          draw: function (S, pState, ctx) {
            var n = (ctx.numbers && ctx.numbers.sample && ctx.numbers.sample.n) || 14;
            for (var i = 0; i < Math.min(20, n); i++) {
              S.dot(320 + i * 74, 440 + Math.sin(i) * 60, 14, { c: 'c1', a: pState.effA });
            }
          },
        },
        meanMarker: {
          kind: 'marker',
          box: { x: 920, y: 240, w: 80, h: 460 },
          draw: function (S, pState, ctx) {
            var xbar = (ctx.numbers && ctx.numbers.sample && ctx.numbers.sample.xbar) || 63.3;
            S.line(960, 260, 960, 680, { c: 'c3', w: 5, a: pState.effA });
            S.label(960, 725, 'x̄ = ' + xbar + ' bpm', {
              size: 38, c: 'c3', font: 'tabular', preserveCase: true, qual: true, a: pState.effA,
            });
          },
        },
        sdBracket: {
          kind: 'bracket',
          box: { x: 940, y: 520, w: 320, h: 140 },
          draw: function (S, pState, ctx) {
            var sVal = (ctx.numbers && ctx.numbers.sample && ctx.numbers.sample.s) || 9.5;
            S.line(960, 560, 1240, 560, { c: 'c2', w: 5, a: pState.effA });
            S.label(1100, 610, 'sample SD s = ' + sVal + ' bpm', {
              size: 36, c: 'c2', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
            });
          },
        },
        formulaCard: {
          kind: 'card',
          box: { x: 420, y: 220, w: 1080, h: 520 },
          plotBox: { x: 420, y: 220, w: 1080, h: 520, edges: true },
          math: {
            x: 960,
            y: 440,
            tex: '\\\\mathrm{SE} = \\\\dfrac{s}{\\\\sqrt{n}} = \\\\dfrac{ {sample.s} }{ \\\\sqrt{ {sample.n} } } = {calc.se}',
            size: 68,
            c: 'c3',
          },
          label: {
            x: 960,
            y: 620,
            text: 'Standard error of sample mean',
            size: 36,
            c: 'mathInk',
            qual: true,
          },
        },
        tailPlot: {
          kind: 'figure',
          box: { x: 240, y: 180, w: 1440, h: 680 },
          plotBox: { x: 240, y: 180, w: 1440, h: 680, edges: true },
          draw: function (S, pState, ctx) {
            var tStar = (ctx.numbers && ctx.numbers.calc && ctx.numbers.calc.tStar) || 2.16;
            var me = (ctx.numbers && ctx.numbers.calc && ctx.numbers.calc.me) || 5.48;
            var df = (ctx.numbers && ctx.numbers.sample && ctx.numbers.sample.df) || 13;
            var zCrit = 1.96;
            var baseY = 720;
            var zX = 820;
            var tX = zX + Math.round((tStar - zCrit) * 1400);
            S.line(320, baseY, 1600, baseY, { c: 'ink', w: 4, a: pState.effA });
            S.line(zX, baseY, tX, baseY, { c: 'c2', w: 7, a: pState.effA });
            S.line(zX, 620, zX, baseY + 24, { c: 'mute', w: 4.5, a: pState.effA });
            S.label(zX - 18, 796, 'z = 1.96', {
              size: 36, c: 'mute', font: 'tabular', anchor: 'end', preserveCase: true, qual: true, a: pState.effA,
            });
            S.line(tX, 600, tX, baseY + 24, { c: 'c1', w: 5.5, a: pState.effA });
            S.label(tX + 18, 796, 't* = ' + tStar.toFixed(3), {
              size: 36, c: 'c1', font: 'tabular', anchor: 'start', preserveCase: true, qual: true, a: pState.effA,
            });
            S.path([[zX, 575], [zX, 545], [tX, 545], [tX, 575]], { c: 'c2', w: 4.5, a: pState.effA });
            S.label((zX + tX) / 2, 490, 'widens from z to t* (df = ' + df + ')', {
              size: 36, c: 'c2', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
            });
            S.label(960, 330, 't* = ' + tStar.toFixed(3) + '   ME = ' + me.toFixed(2) + ' bpm', {
              size: 46, c: 'c1', font: 'tabular', preserveCase: true, qual: true, a: pState.effA,
            });
          },
        },
      },
    };
  }

  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;
  fs.writeFileSync(path.join(dir, 'assets.js'), assetsSrc, 'utf8');

  const baseEpisode = {
    meta: {
      id: 't-parity-ep',
      title: 'Why t widens beyond z on small samples',
      topic: 't-interval parity fixture',
      part,
      shape: 'build-by-hand',
      style: 'build-and-break',
      angles: {
        logical: ['s01.a'],
        mathematical: ['s01.b'],
        visual: ['s01.a', 's02.a'],
        geometrical: ['s02.a'],
      },
    },
    series: {
      part,
      plan: [
        { part: 1, phase: 'What', question: 'Why is s noisier than sigma?', newIdeas: ['sample uncertainty', 'standard error', 't-cutoff'] },
      ],
      ...(part >= 2 ? { reachBack: { fromPart: 1, summary: 'Recalls resting pulse spread from Part 1.' } } : {}),
    },
    ...(part >= 2 ? { reachBack: { fromPart: 1, summary: 'Recalls resting pulse spread from Part 1.' } } : {}),
    audio: {
      preset: 'calm-tutor',
      engine: 'espeak',
      voice: 'tutor',
      rate: 0.87,
      adaptiveWpm: true,
    },
    pronounce: {
      ReLU: 'rel-loo',
      xbar: 'x bar',
    },
    scenes: [
      {
        id: 's01',
        title: 'Concrete resting pulse sample',
        layout: 'solo',
        beats: [
          {
            id: 's01.a',
            narration: 'Suppose we measure resting pulse in {sample.n} adults [pause 0.7] and observe a sample mean of {sample.xbar} beats per minute, [pause 0.7] with an individual sample standard deviation s of {sample.s} beats per minute.',
            shows: [
              { claim: '14 adult pulse dots inside the solo plot', target: 'sampleDots', at: 'clause:0' },
              { claim: 'sample mean marker at 63.3 bpm', target: 'meanMarker', at: 'clause:1' },
              { claim: 'individual sample SD bracket at 9.5 bpm', target: 'sdBracket', at: 'clause:2' },
            ],
            subCues: [
              { at: 'clause:0', solo: ['heroPlot', 'pulseMeter', 'sampleDots'], focus: ['sampleDots'], glowClass: 'body' },
              { at: 'clause:1', reveal: ['meanMarker'], focus: ['meanMarker'], glowClass: 'wire' },
              { at: 'clause:2', reveal: ['sdBracket'], focus: ['sdBracket'], camera: { target: 'sdBracket', preset: 'detail' }, glowClass: 'container' },
            ],
            holds: { leadSec: 0.3, postSec: 1.5 },
          },
          {
            id: 's01.b',
            ...(part >= 2 ? { think: { reachBack: true, q: 'From Part 1, why does s vary across samples?', prompt: 'Recall Part 1 before computing SE.' }, stop: true } : {}),
            narration: 'Now retire the raw pulse scatter [pause 0.7] and bring in the standard error card dividing {sample.s} by the square root of {sample.n}, giving {calc.se} beats per minute.',
            shows: [
              { claim: 'stacked fraction standard error card', target: 'formulaCard', at: 'clause:1' },
            ],
            subCues: [
              { at: 'clause:0', replace: { out: ['heroPlot', 'pulseMeter', 'sampleDots', 'meanMarker', 'sdBracket'], in: ['formulaCard'], breathSec: 0.3 }, camera: 'wide' },
              { at: 'clause:1', focus: ['formulaCard'], glowClass: 'container' },
            ],
            result: true,
            holds: { leadSec: 0.3, postSec: part >= 2 ? 4.5 : 1.7 },
          },
        ],
      },
      {
        id: 's02',
        title: 'Critical cutoff and margin of error',
        layout: 'solo',
        beats: [
          {
            id: 's02.a',
            narration: 'Next replace the formula card cleanly [pause 0.7] with the tail cutoff showing critical value {calc.tStar}, [pause 0.7] then step back to see the full margin of error of {calc.me} beats per minute for {sample.df} degrees of freedom.',
            shows: [
              { claim: 't cutoff and margin of error figure', target: 'tailPlot', at: 'clause:1', kind: 'cutaway', cutaway: true },
            ],
            subCues: [
              { at: 'clause:0', replace: { out: ['formulaCard'], in: ['tailPlot'], breathSec: 0.3 } },
              { at: 'clause:1', focus: ['tailPlot'], camera: { target: 'tailCutoff', preset: 'detail' }, glowClass: 'container' },
              { at: 'clause:2', camera: 'wide' },
            ],
            holds: { leadSec: 0.3, postSec: 1.2 },
          },
        ],
      },
    ],
    class: {
      cover: {
        kick: 'PHC 6756 · Parity Fixture',
        title: 'Why the t cutoff sits wider than z',
        lead: 'Replace unknown population spread with sample SD {sample.s}, and the tails widen cleanly.',
        legend: [
          ['c1', 'n', 'sample size of resting pulses', 'n'],
          ['c2', 's', 'sample SD of individuals', 's'],
          ['c3', 'SE', 'standard error of the sample mean', 'se'],
        ],
      },
      knobs: [
        { id: 'n', tex: 'n', min: 6, max: 30, step: 1, value: 14, color: 'c1', digits: 0 },
        { id: 's', tex: 's', min: 4, max: 18, step: 0.5, value: 9.5, color: 'c2', digits: 1 },
      ],
      moves: [
        {
          id: 'move-1',
          fig: 1,
          beatId: 's01.a',
          audioBeat: 's01.a',
          cueAt: 'end',
          clauses: [
            'Suppose we measure resting pulse in {sample.n} adults',
            'and observe a sample mean of {sample.xbar} beats per minute,',
            'with an individual sample standard deviation s of {sample.s} beats per minute.',
          ],
          say: 'Sample mean stays near {sample.xbar} bpm while individual spread is {sample.s} bpm.',
          formulaOrigin: {
            title: 'Why individual SD does not shrink with n',
            body: 'Each new adult adds information about population spread without making individuals closer together.',
          },
        },
        {
          id: 'move-2',
          fig: 2,
          beatId: 's01.b',
          audioBeat: 's01.b',
          cueAt: 'end',
          say: 'Standard error divides {sample.s} by root {sample.n} to yield {calc.se} bpm.',
        },
        {
          id: 'move-3',
          fig: 3,
          beatId: 's02.a',
          audioBeat: 's02.a',
          cueAt: 'end',
          say: 'Multiplying {calc.tStar} by SE gives margin of error {calc.me} bpm.',
        },
      ],
      l3: {
        knows: 1,
        answer: {
          title: 'Short answer',
          say: 'Because sample SD s varies from sample to sample, we pair SE with the Student t cutoff for {sample.df} degrees of freedom.',
        },
        refreshers: [
          {
            id: 'ref-se',
            concept: 'standard-error',
            title: 'What is standard error of the mean?',
            body: 'Standard error shrinks individual spread s by the square root of {sample.n}.',
            tex: '\\mathrm{SE} = \\dfrac{s}{\\sqrt{n}}',
          },
        ],
        worked: {
          title: 'Worked calculation ladder',
          fig: 2,
          rows: [
            {
              id: 'se',
              step: 'SE',
              prefix: 'SE =',
              color: 'c3',
              pluggedTex: '\\dfrac{ {sample.s} }{ \\sqrt{ {sample.n} } }',
              result: '{calc.se}',
            },
            {
              id: 'me',
              step: 'ME',
              prefix: 'ME =',
              color: 'c1',
              pluggedTex: '{calc.tStar} \\times {calc.se}',
              result: '{calc.me}',
            },
          ],
        },
        breaks: {
          title: 'Where normal z breaks down',
          say: 'Using 1.96 from normal z ignores uncertainty in s and under-covers true means on small samples.',
          moveId: 'move-3',
          errata: [
            { courseSays: 'Use t when sigma unknown', convention: 'df = n - 1', whatWeUse: 't* = {calc.tStar} at df = {sample.df}' },
          ],
        },
        doNotConfuse: {
          leftHeader: 'Standard error (SE)',
          rightHeader: 'Sample SD (s)',
          rows: [
            { this: 'Spread of sample means ({calc.se})', that: 'Spread of individuals ({sample.s})' },
          ],
        },
        examAngles: [
          {
            id: 'exam-1',
            kind: 'reversed',
            fig: 3,
            hold: true,
            q: 'If sample SD doubles while n stays at {sample.n}, how does margin of error change (?)',
            a: 'Margin of error doubles linearly with s.',
          },
        ],
        ruleSentence: {
          text: 'Estimate individual spread with s, divide by root n for SE, and multiply by t*.',
        },
        symbolLedger: [
          { key: 'n', tex: 'n', name: 'sample size of adults', now: '{sample.n}', unit: 'adults', color: 'c1' },
          { key: 's', tex: 's', name: 'sample SD of individuals', now: '{sample.s}', unit: 'bpm', color: 'c2' },
          { key: 'se', tex: '\\mathrm{SE}', name: 'standard error of the mean', now: '{calc.se}', unit: 'bpm', color: 'c3' },
        ],
        readNext: '<b>Read next →</b> Two-sample t intervals.',
        provenance: {
          claim: 'Small-sample confidence intervals use Student t(n - 1).',
          evidence: 'Computed directly from toy.mjs for n = {sample.n}, s = {sample.s}.',
          uncertainty: 'Sensitive to strong outliers on tiny n.',
          unknown: 'True population mean and sigma.',
        },
        sources: [
          { title: 'PHC 6756 Module 3.1', where: 'Parity test fixture' },
        ],
      },
    },
  };

  if (extraEpisodePatch) {
    Object.assign(baseEpisode, extraEpisodePatch);
  }
  const spineMd = `# Why t widens beyond z on small samples — Teaching Spine

## Teaching Brief
1. **What is really happening, in my own words:** Estimating unknown population spread from 14 adults introduces extra sampling noise in s, so the Student t cutoff stretches wider than normal z to protect 95% coverage.
2. **The wrong guess a beginner makes:** Plugging 1.96 from the normal z table whenever a sample mean is computed, assuming sample SD s behaves like the exact population sigma.
3. **What the viewer will see that shows the guess is wrong:** Fourteen resting-pulse readings beside a pulse monitor mark both x-bar and s, then the tail cutoff plot widens from z to t* = 2.160 at df = 13.
4. **One everyday picture, why it behaves like the math, and where it stops working:** Reading a clinic wrist pulse monitor across 14 patients mirrors estimating spread from a small sample, and breaks if strong non-normal outliers skew the sample mean.
5. **The real situation it lives in:** Computing a 95% confidence interval for mean resting heart rate in a small 14-adult biostatistics cohort when true population sigma is unknown.
6. **The arc (question -> surprise -> payoff -> where it breaks):** Measure 14 adult pulses -> separate individual spread s from standard error SE -> widen the cutoff to t* = 2.160 for margin of error 5.48 bpm -> show where normal z under-covers small samples.

## Self-Checks (Yes / No)
- Would a tired viewer lean in at second 5? Yes
- Is there one drawn object they would remember tomorrow? Yes
- Does every number have a place on screen? Yes
- Is exactly one thing lit per sentence? Yes
- Is any scene just a chart with labels? No
`;
  fs.writeFileSync(path.join(dir, 'SPINE.md'), spineMd, 'utf8');
  fs.writeFileSync(path.join(dir, 'episode.json'), JSON.stringify(baseEpisode, null, 2) + '\n', 'utf8');
  return baseEpisode;
}

function writeValidGate6(dir) {
  const doc = {
    verdict: 'PASS',
    reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-external' },
    pillars: {
      sayItShowIt: 'PASS',
      firstPrinciples: 'PASS',
      qualifiedNaming: 'PASS',
      calmPacing: 'PASS',
      fullPlateCraft: 'PASS',
      l3ClassFidelity: 'PASS',
      zeroImagination: 'PASS',
      fourAngleIntuition: 'PASS',
    },
    unresolvedHigh: 0,
    defects: [],
  };
  fs.writeFileSync(path.join(dir, 'audit-gate6.json'), JSON.stringify(doc, null, 2) + '\n', 'utf8');
}

describe('cli/main.mjs flag registration & command dispatch', () => {
  test('parseArgs accepts all Wave 3-A bool, multi, and value flags without throwing', () => {
    const parsed = parseArgs([
      'my-ep',
      '--draft',
      '--adaptive-wpm',
      '--check-gate6',
      '--skip-audit',
      '--cloud',
      '--dry-run',
      '--no-dedup',
      '--render', 'cloud',
      '--tasks', '4',
      '--task-timeout', '20m',
      '--cloud-format', 'png',
      '--cloud-workers', '4',
      '--confirm-knows', 's=2',
      '--confirm-knows', 'df=1',
      '--add-confusion', 'sigma vs s',
      '--prereqs', 'mean,sd',
      '--shape', 'build-by-hand',
      '--style', 'build-and-break',
      '--preset', 'calm-tutor',
      '--scene', 's01',
      '--first', '1',
      '--part', '2',
      '--note', 'worked pulses',
      '--skill', 'ink-video',
      '--home', '/tmp/home',
      '--voice', 'tutor',
      '--topic', 't-interval',
      '--file', '/tmp/learner.yaml',
      '--format', 'all',
      '--look', 'plate',
      '--pal', 'rose',
      '--out', '/tmp/out',
      '--engine', 'kokoro',
      '--rate', '0.92',
    ]);

    assert.equal(parsed.pos[0], 'my-ep');
    assert.equal(parsed.flags.draft, true);
    assert.equal(parsed.flags['adaptive-wpm'], true);
    assert.equal(parsed.flags['check-gate6'], true);
    assert.equal(parsed.flags['skip-audit'], true);
    assert.equal(parsed.flags.cloud, true);
    assert.equal(parsed.flags['dry-run'], true);
    assert.equal(parsed.flags['no-dedup'], true);
    assert.equal(parsed.flags.render, 'cloud');
    assert.equal(parsed.flags.tasks, '4');
    assert.equal(parsed.flags['task-timeout'], '20m');
    assert.equal(parsed.flags['cloud-format'], 'png');
    assert.equal(parsed.flags['cloud-workers'], '4');
    assert.deepEqual(parsed.flags['confirm-knows'], ['s=2', 'df=1']);
    assert.deepEqual(parsed.flags['add-confusion'], ['sigma vs s']);
    assert.deepEqual(parsed.flags.prereqs, ['mean,sd']);
    assert.equal(parsed.flags.shape, 'build-by-hand');
    assert.equal(parsed.flags.style, 'build-and-break');
    assert.equal(parsed.flags.preset, 'calm-tutor');
    assert.equal(parsed.flags.scene, 's01');
    assert.equal(parsed.flags.first, '1');
    assert.equal(parsed.flags.part, '2');
    assert.equal(parsed.flags.rate, '0.92');

    // W6 bare BOOL_FLAGS preserve following positional args
    const w6 = parseArgs(['verify', 'ep-dir', '--mid', '--no-mid', '--force-visual', '--video-only', '--no-direct-mux', 'extra-pos']);
    assert.deepEqual(w6.pos, ['verify', 'ep-dir', 'extra-pos']);
    assert.equal(w6.flags.mid, true);
    assert.equal(w6.flags['no-mid'], true);
    assert.equal(w6.flags['force-visual'], true);
    assert.equal(w6.flags['video-only'], true);
    assert.equal(w6.flags['no-direct-mux'], true);
  });

  test('tools/chrome.mjs: multi-window tabs stay visible and session CDP timeout never kills shared browser', async () => {
    // 1. Unit check: session-scoped timeout passes sessionId and closeSessionPending leaves other sessions intact
    const seen = [];
    const fakeWs = { readyState: 1, send() {} };
    const cdp = createCdpSender(fakeWs, {
      timeoutMs: 30,
      onTimeout: (_err, ctx) => {
        seen.push(ctx);
        if (ctx?.sessionId) cdp.closeSessionPending(ctx.sessionId, 'session timed out');
      },
    });
    const pOther = cdp.send('Page.captureScreenshot', {}, 'sess-B', 5000);
    await assert.rejects(() => cdp.send('Page.captureScreenshot', {}, 'sess-A', 25), /timed out/);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].sessionId, 'sess-A');
    // Session B is still live and resolves when a message arrives for id=1
    fakeWs.onmessage({ data: JSON.stringify({ id: 1, result: { data: 'ok-B' } }) });
    assert.deepEqual(await pOther, { data: 'ok-B' });

    // 2. Real Chromium check: 2 concurrent pages both report visibilityState === 'visible'
    const dummyHtml = path.join(TMP, 'vis-check.html');
    fs.writeFileSync(dummyHtml, '<!doctype html><html><body><script>window.__ink={ready:Promise.resolve()};</script></body></html>', 'utf8');
    await withBrowser(async (browser) => {
      const p1 = await browser.page(pathToFileURL(dummyHtml), { width: 640, height: 360 });
      const p2 = await browser.page(pathToFileURL(dummyHtml), { width: 640, height: 360 });
      try {
        const [v1, v2] = await Promise.all([
          p1.eval('document.visibilityState'),
          p2.eval('document.visibilityState'),
        ]);
        assert.equal(v1, 'visible', 'Tab 1 must stay visible when Tab 2 opens (newWindow: true)');
        assert.equal(v2, 'visible', 'Tab 2 must stay visible');
      } finally {
        await p1.close();
        await p2.close();
      }
    });
  });

  test('tools/chrome.mjs: timed-out, closed, or detached sessions reject immediately with close reason instead of Session with given id not found', async () => {
    // 1. Unit check on createCdpSender: Target.detachedFromTarget & Inspector.detached
    const detached = [];
    const fakeWs = { readyState: 1, send() {} };
    const cdp = createCdpSender(fakeWs, {
      timeoutMs: 5000,
      onSessionDetached: (sessionId, reason) => {
        detached.push({ sessionId, reason });
      },
    });
    const pA = cdp.send('Runtime.evaluate', { expression: '1' }, 'sess-A', 5000);
    const pB = cdp.send('Runtime.evaluate', { expression: '2' }, 'sess-B', 5000);
    const pC = cdp.send('Runtime.evaluate', { expression: '3' }, 'sess-C', 5000);

    fakeWs.onmessage({
      data: JSON.stringify({
        method: 'Target.detachedFromTarget',
        params: { sessionId: 'sess-A', targetId: 't-A' },
      }),
    });
    await assert.rejects(pA, /CDP session closed \(Target\.detachedFromTarget\)/);
    assert.deepEqual(detached, [{ sessionId: 'sess-A', reason: 'CDP session closed (Target.detachedFromTarget)' }]);

    fakeWs.onmessage({
      data: JSON.stringify({
        method: 'Inspector.detached',
        sessionId: 'sess-C',
        params: { reason: 'Render process gone.' },
      }),
    });
    await assert.rejects(pC, /CDP session closed \(Inspector\.detached: Render process gone\.\)/);
    assert.equal(detached.length, 2);
    assert.equal(detached[1].sessionId, 'sess-C');

    // Session B remains live and resolves cleanly for id=2
    fakeWs.onmessage({ data: JSON.stringify({ id: 2, result: { ok: true } }) });
    assert.deepEqual(await pB, { ok: true });
    cdp.closePending('done');

    // 2. Real Chromium check: timed-out & closed pages reject immediately with close reason
    const dummyHtml = path.join(TMP, 'session-close-check.html');
    fs.writeFileSync(dummyHtml, '<!doctype html><html><body><script>window.__ink={ready:Promise.resolve()};</script></body></html>', 'utf8');
    await withBrowser(async (browser) => {
      const p1 = await browser.page(pathToFileURL(dummyHtml), { width: 640, height: 360 });
      try {
        await assert.rejects(
          () => p1.eval('new Promise(() => {})', { timeoutMs: 150 }),
          /CDP command "Runtime\.evaluate" timed out after 150 ms/,
        );
        const t0 = Date.now();
        await assert.rejects(
          () => p1.eval('1 + 1'),
          (err) => {
            assert.match(err.message, /CDP session closed after timeout: CDP command "Runtime\.evaluate" timed out after 150 ms/);
            assert.doesNotMatch(err.message, /Session with given id not found/);
            return true;
          },
        );
        assert.ok(Date.now() - t0 < 1000, 'subsequent eval on timed-out page must reject immediately');

        const p2 = await browser.page(pathToFileURL(dummyHtml), { width: 640, height: 360 });
        try {
          assert.equal(await p2.eval('1 + 1'), 2, 'shared browser stays healthy after p1 timeout');
          await p2.close();
          const t1 = Date.now();
          await assert.rejects(
            () => p2.eval('1 + 1'),
            (err) => {
              assert.match(err.message, /CDP session closed: Page closed/);
              assert.doesNotMatch(err.message, /Session with given id not found/);
              return true;
            },
          );
          assert.ok(Date.now() - t1 < 1000, 'subsequent eval on closed page must reject immediately');
        } finally {
          await p2.close();
        }
      } finally {
        await p1.close();
      }
    });
  });

  test('bin/ink dispatches learner, series, profile, lesson profile/series, and video --help', () => {
    assert.equal(runInk(['profile', '--json']).status, 0);
    assert.equal(runInk(['learner', 'show', '--topic', 't-interval', '--prereqs', 'mean,sd']).status, 0);
    assert.equal(runInk(['lesson', 'profile', '--topic', 't-interval']).status, 0);
    assert.equal(runInk(['series', 'show', 'demo-series']).status, 0);
    assert.equal(runInk(['lesson', 'series', 'show', 'demo-series']).status, 0);
    const vh = runInk(['video', '--help']);
    assert.equal(vh.status, 0);
    assert.match(vh.stdout, /ink video <init\|lint\|verify\|narrate\|build\|audit>/);
    assert.match(vh.stdout, /--rate 0\.87/);
  });

  test('bin/ink video build accepts bare --cloud --dry-run --no-dedup flags cleanly', () => {
    const epDir = path.join(TMP, 'bin-cloud-dryrun-ep');
    initVideoEpisode('bin-cloud-dryrun', { out: epDir });
    const capPath = path.join(TMP, 'bin-cloud-dryrun-cap.json');
    const mockCloud = path.join(TMP, 'mock-bin-cloud.mjs');
    fs.writeFileSync(mockCloud, `
      import fs from 'node:fs';
      fs.writeFileSync(${JSON.stringify(capPath)}, JSON.stringify(process.argv.slice(2)));
      console.log('[dry-run] bin-ink cloud ok');
    `, 'utf8');
    const res = runInk(
      ['video', 'build', epDir, '--format', 'video', '--draft', '--cloud', '--dry-run', '--no-dedup', '--tasks', '2', '--cloud-workers', '3', '--fps', '4'],
      { INKPRESS_CLOUD_RENDER_SCRIPT: mockCloud },
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const argv = JSON.parse(fs.readFileSync(capPath, 'utf8'));
    assert.ok(argv.includes('--dry-run'));
    assert.ok(argv.includes('--tasks') && argv[argv.indexOf('--tasks') + 1] === '2');
    assert.ok(argv.includes('--workers') && argv[argv.indexOf('--workers') + 1] === '3');
    assert.ok(argv.includes('--stage-query') && argv[argv.indexOf('--stage-query') + 1] === 'dedup=0');
  });
});

describe('cli/lesson.mjs & cli/lesson-lint.mjs Wave 3-A upgrades', () => {
  test('buildClassHtml skips #crayon-c1-0 without EISDIR and delegates audio to InkClassShell without duplicate voiceBar', () => {
    const loaded = loadLessonInput('lessons/dense-layer.js');
    assert.equal(loaded.ok, true);
    const clips = [{ k: 0, lead: 0.35, dur: 1.5, durSec: 1.5, dataUri: 'data:audio/mpeg;base64,SUQz', clauses: [{ index: 0, beatStartSec: 0, beatEndSec: 1.5, text: 'Dense layer' }] }];
    const html = buildClassHtml({ spec: loaded.spec, jsSrc: loaded.jsSrc, look: 'plate', pal: 'rose', audioClips: clips });
    assert.ok(html.includes('InkClassShell.mount'), 'mounts InkClassShell');
    assert.ok(html.includes('audioClips: shellAudioClips'), 'passes audioClips into InkClassShell');
    assert.ok(!html.includes('id="iclsListen"'), 'duplicate floating voiceBar iclsListen removed');
    assert.ok(!html.includes('id="iclsAutoVoice"'), 'duplicate floating voiceBar iclsAutoVoice removed');
    assert.ok(html.includes('#crayon-c1-0'), 'retains #crayon-c1-0 crayon filter');
  });

  test('lintLesson supports decoupled narration track (30-65 target, <20/>75 warn, >90 fail) while keeping say cap', () => {
    const mkLesson = (beatPatch) => ({
      id: 'narr-track-test',
      data: { x: [[2]] },
      ops: [{ out: 'y', fn: 'map', of: 'x', act: 'relu' }],
      objects: {
        x: { kind: 'tensor', of: 'x', sym: 'x', c: 'c1', role: 'in' },
        y: { kind: 'tensor', of: 'y', sym: 'y', c: 'c3', role: 'out', blank: true },
      },
      beats: [
        {
          name: 'overview',
          shot: 'wide',
          say: 'Inputs pass through ReLU.',
          ...beatPatch,
        },
      ],
    });

    // 36 words + [pause 0.7] passes cleanly with 0 fails and 0 narration warnings
    const okNarr = 'Start with our single concrete input measurement on the plate [pause 0.7] and watch how the positive activation passes cleanly straight through to the output node without altering its exact size or sign at all.';
    const okRes = lintLesson(mkLesson({ narration: okNarr }));
    assert.equal(okRes.ok, true, JSON.stringify(okRes.fails));
    assert.equal(okRes.warns.filter((w) => w.field.includes('narration')).length, 0);

    // Pause tag value [pause 2.0] matching derived output 2 must NOT false-fail derived-number check
    const pauseSafe = lintLesson(mkLesson({ narration: 'Hold for a brief breath [pause 2] before checking how positive values travel forward across the network layer to reach our final unit activation clearly and calmly.' }));
    assert.equal(pauseSafe.ok, true, JSON.stringify(pauseSafe.fails));

    // < 20 words -> soft warn, still ok: true
    const shortRes = lintLesson(mkLesson({ narration: 'Short narration with only ten spoken words in this beat.' }));
    assert.equal(shortRes.ok, true);
    assert.ok(shortRes.warns.some((w) => w.field === 'beats[0].narration' && /under 20/i.test(w.msg)));

    // > 75 and <= 90 -> soft warn, ok: true
    const eightyWords = Array.from({ length: 80 }, () => 'word').join(' ');
    const warnLongRes = lintLesson(mkLesson({ narration: eightyWords }));
    assert.equal(warnLongRes.ok, true);
    assert.ok(warnLongRes.warns.some((w) => w.field === 'beats[0].narration' && /over 75/i.test(w.msg)));

    // > 90 -> hard fail
    const ninetyFiveWords = Array.from({ length: 95 }, () => 'word').join(' ');
    const failLongRes = lintLesson(mkLesson({ narration: ninetyFiveWords }));
    assert.equal(failLongRes.ok, false);
    assert.ok(failLongRes.fails.some((f) => f.field === 'beats[0].narration' && /max 90/i.test(f.msg)));
  });
});

describe('Bitrate cap math & init scaffolding', () => {
  test('computeVideoBitrateCap & tightenBitrateCap enforce <= 19.8 MB budget for 60s and 540s', () => {
    const cap60 = computeVideoBitrateCap(60);
    assert.equal(cap60.maxVkbps, 2498);
    assert.equal(cap60.bufsizeKbps, 4996);
    assert.equal(cap60.audioKbps, 96);
    assert.equal(cap60.crf, 18);
    assert.equal(cap60.maxBytes, VIDEO_MAX_BYTES);

    const cap540 = computeVideoBitrateCap(540);
    assert.equal(cap540.maxVkbps, 400);
    assert.equal(cap540.bufsizeKbps, 800);

    const tight1 = tightenBitrateCap(540, 1);
    const tight3 = tightenBitrateCap(540, 3);
    assert.equal(tight1.crf, 21);
    assert.ok(tight1.maxVkbps < 250, `expected tightened 540s bitrate < 250 kbps, got ${tight1.maxVkbps}`);
    assert.equal(tight3.crf, 28);
    assert.equal(tight3.audioKbps, 64);
    const estBytes = ((tight3.maxVkbps + tight3.audioKbps) * 1000 / 8) * 540;
    assert.ok(estBytes <= VIDEO_MAX_BYTES, `tightened 540s max bytes ${estBytes} must fit <= ${VIDEO_MAX_BYTES}`);
  });

  test('ink video init scaffolds valid episode with locked calm-tutor cadence & passes ink video lint --draft', () => {
    const initDir = path.join(TMP, 'init-ep');
    const r = runInk(['video', 'init', 'demo-se', '--part', '2', '--shape', 'build-by-hand', '--style', 'build-and-break', '--out', initDir]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const rel of ['episode.json', 'SPINE.md', 'toy.mjs', 'numbers.json', 'facts.json', 'assets.js', 'scenes/s01.js']) {
      assert.equal(fs.existsSync(path.join(initDir, rel)), true, `missing scaffolded ${rel}`);
    }
    const scaffoldEp = JSON.parse(fs.readFileSync(path.join(initDir, 'episode.json'), 'utf8'));
    assert.equal(scaffoldEp.audio.preset, 'calm-tutor');
    assert.equal(scaffoldEp.audio.rate, 0.87);
    assert.deepEqual(scaffoldEp.scenes[0].beats[0].holds, { leadSec: 0.3, postSec: 1.5 });
    assert.deepEqual(scaffoldEp.scenes[0].beats[1].holds, { leadSec: 0.3, postSec: 4.5 });
    assert.ok(scaffoldEp.scenes[0].beats[0].narration.includes('[pause 0.7]'));
    assert.ok(scaffoldEp.scenes[0].beats[1].narration.includes('[pause 0.7]'));

    const lintRes = runInk(['video', 'lint', initDir, '--draft']);
    assert.equal(lintRes.status, 0, lintRes.stdout + lintRes.stderr);
    assert.match(lintRes.stdout, /^OK   demo-se \(0 warns\)/m);

    const verifyJson = runInk(['video', 'verify', initDir, '--draft', '--json']);
    assert.equal(verifyJson.status, 0, verifyJson.stdout + verifyJson.stderr);
    const parsedVerify = JSON.parse(verifyJson.stdout);
    assert.equal(parsedVerify.ok, true);
    assert.equal(parsedVerify.static.ok, true);
    assert.equal(parsedVerify.visual.pass, true);
    assert.ok(Array.isArray(parsedVerify.shots) && parsedVerify.shots.length >= 4, 'verify captures mid+end stills');
    assert.ok(parsedVerify.shots.some((s) => s.kind === 'mid') && parsedVerify.shots.some((s) => s.kind === 'end'));
    assert.equal(fs.existsSync(parsedVerify.contactSheetPath), true, 'verify writes contact-sheet.png');
    assert.ok(!/undefined/i.test(verifyJson.stdout), 'verify JSON contains zero undefined strings');
  });
});

describe('cli/video-lint.mjs parity checks & seeded defect rejection', () => {
  test('clean 2-scene parity fixture passes lint; every seeded defect is rejected cleanly', () => {
    const cleanDir = path.join(TMP, 'clean-parity');
    createTwoSceneParityFixture(cleanDir);
    const okRes = lintVideoEpisode(cleanDir, { draft: true });
    assert.equal(okRes.ok, true, JSON.stringify(okRes.fails));
    assert.equal(okRes.warns.length, 0, JSON.stringify(okRes.warns));

    // Helper to clone fixture and mutate
    const withDefect = (name, mutator) => {
      const d = path.join(TMP, `defect-${name}`);
      fs.cpSync(cleanDir, d, { recursive: true });
      mutator(d);
      return lintVideoEpisode(d, { draft: false });
    };

    // 1. Unresolved shows[].target
    const badShow = withDefect('bad-show', (d) => {
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.scenes[0].beats[0].shows[0].target = 'missingPart';
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badShow.ok, false);
    assert.ok(badShow.fails.some((f) => f.field.includes('shows[0].target') && /unresolved target/.test(f.msg)));

    // 2. Unresolved subCues[*].focus & camera.target
    const badSubCue = withDefect('bad-subcue', (d) => {
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.scenes[0].beats[0].subCues[0].focus = ['ghostTarget'];
      ep.scenes[1].beats[0].subCues[1].camera = { target: 'missingCamBox', preset: 'detail' };
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badSubCue.ok, false);
    assert.ok(badSubCue.fails.some((f) => f.field.includes('focus') && /unresolved target/.test(f.msg)));
    assert.ok(badSubCue.fails.some((f) => f.field.includes('camera.target') && /unresolved target/.test(f.msg)));

    // 3. Simultaneous 3-card collage (antiCollage)
    const badCollage = withDefect('collage', (d) => {
      fs.writeFileSync(path.join(d, 'assets.js'), `globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          cardA: { kind: 'card', box: { x: 100, y: 180, w: 500, h: 600 } },
          cardB: { kind: 'card', box: { x: 700, y: 180, w: 500, h: 600 } },
          cardC: { kind: 'card', box: { x: 1300, y: 180, w: 500, h: 600 } }
        }
      };`);
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.scenes = [{
        id: 's01',
        beats: [{
          id: 's01.a',
          narration: 'Here we dump three separate panels simultaneously onto one crowded plate without retiring anything across the beat so all three stay visible at once.',
          shows: [{ claim: 'three cards at once', target: 'cardA', at: 'clause:0' }],
          subCues: [{ at: 'clause:0', reveal: ['cardA', 'cardB', 'cardC'] }],
        }],
      }];
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badCollage.ok, false);
    assert.ok(badCollage.fails.some((f) => f.field.includes('antiCollage') && /simultaneous collage/.test(f.msg)));

    // 4. Lingering dimmed panel across >= 2 consecutive beats
    const badLinger = withDefect('linger', (d) => {
      fs.writeFileSync(path.join(d, 'assets.js'), `globalThis.__INK_VIDEO_ASSETS = {
        parts: {
          cardA: { kind: 'card', box: { x: 120, y: 180, w: 720, h: 620 } },
          cardB: { kind: 'card', box: { x: 1020, y: 180, w: 720, h: 620 } }
        }
      };`);
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.scenes = [{
        id: 's01',
        beats: [
          {
            id: 's01.a',
            narration: 'Beat one introduces both cards and focuses only on card B while leaving card A dimmed in full size.',
            shows: [{ claim: 'card B', target: 'cardB', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', reveal: ['cardA', 'cardB'], focus: ['cardB'] }],
          },
          {
            id: 's01.b',
            narration: 'Beat two keeps talking about card B while card A continues lingering dimmed on the plate across two consecutive beats.',
            shows: [{ claim: 'card B still focused', target: 'cardB', at: 'clause:0' }],
            subCues: [{ at: 'clause:0', focus: ['cardB'] }],
          },
        ],
      }];
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badLinger.ok, false);
    assert.ok(badLinger.fails.some((f) => f.field.includes('antiCollage') && /lingers across 2 consecutive beats/.test(f.msg)));

    // 5 & 6. Phonetic leak and [pause tag leak in captions.vtt
    const badVtt = withDefect('vtt-leaks', (d) => {
      fs.writeFileSync(path.join(d, 'out', 'captions.vtt'), 'WEBVTT\n\n1\n00:00:00.000 --> 00:00:03.000\nWatch rel-loo [pause 0.7] cleanly.\n', 'utf8');
    });
    assert.equal(badVtt.ok, false);
    assert.ok(badVtt.fails.some((f) => f.field === 'captions.vtt' && /\[pause/.test(f.msg)));
    assert.ok(badVtt.fails.some((f) => f.field === 'captions.vtt' && /rel-loo/.test(f.msg)));

    // 7. spokenWpm out of range in cues.json (185 WPM > 175 hard calm-tutor bound)
    const badWpm = withDefect('bad-wpm', (d) => {
      fs.writeFileSync(path.join(d, 'narration', 'cues.json'), JSON.stringify({
        preset: 'calm-tutor',
        beatList: [
          { beatId: 's01.a', words: 40, spokenSec: 12.97, spokenWpm: 185.0 },
        ],
      }));
    });
    assert.equal(badWpm.ok, false);
    assert.ok(badWpm.fails.some((f) => f.field.includes('spokenWpm')));

    // 7b. Numeric shows[].at exceeding beat duration ceiling (e.g. 999s) MUST fail
    const badTiming = withDefect('bad-timing-999', (d) => {
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.scenes[0].beats[0].shows[0].at = 999;
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badTiming.ok, false);
    assert.ok(badTiming.fails.some((f) => f.field.includes('shows[0].at') && /exceeds beat duration/.test(f.msg)));

    // 7c. Gate 6 audit with unresolved high defect marked "unfixed" MUST fail
    const badGate6Dir = path.join(TMP, 'bad-gate6-unfixed');
    fs.cpSync(cleanDir, badGate6Dir, { recursive: true });
    fs.writeFileSync(path.join(badGate6Dir, 'audit-gate6.json'), JSON.stringify({
      verdict: 'PASS',
      reviewer: { model: 'claude-opus-5-5', role: 'fresh-eyes-visual-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
      },
      defects: [{ severity: 'high', status: 'unfixed', symptom: 'test blocker' }],
    }, null, 2));
    const g6Unfixed = validateGate6Audit(badGate6Dir);
    assert.equal(g6Unfixed.ok, false, 'high defect with status "unfixed" must NOT pass Gate 6');
    assert.ok(g6Unfixed.fails.some((f) => f.field === 'audit-gate6.defects'));

    // 8. newIdeas > 3 in series plan
    const badIdeas = withDefect('too-many-ideas', (d) => {
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.series.plan[0].newIdeas = ['a', 'b', 'c', 'd'];
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badIdeas.ok, false);
    assert.ok(badIdeas.fails.some((f) => f.field === 'series.plan' && /at most 3 new ideas/.test(f.msg)));

    // 9. missing reachBack on part: 2 (and passes when present)
    const part2NoRb = withDefect('part2-no-rb', (d) => {
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.meta.part = 2;
      ep.series.part = 2;
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(part2NoRb.ok, false);
    assert.ok(part2NoRb.fails.some((f) => f.field === 'series.reachBack'));

    const part2Dir = path.join(TMP, 'part2-valid');
    createTwoSceneParityFixture(part2Dir, { part: 2 });
    assert.equal(lintVideoEpisode(part2Dir, { draft: true }).ok, true);

    // 10. inline a/b and \frac{a}{b} in TeX
    const badFrac = withDefect('bad-frac', (d) => {
      const ep = JSON.parse(fs.readFileSync(path.join(d, 'episode.json'), 'utf8'));
      ep.class.l3.refreshers[0].tex = '\\frac{s}{\\sqrt{n}}';
      ep.class.l3.worked.rows[0].pluggedTex = 's / n';
      fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify(ep, null, 2));
    });
    assert.equal(badFrac.ok, false);
    assert.ok(badFrac.fails.some((f) => /\\frac/.test(f.msg)));
    assert.ok(badFrac.fails.some((f) => /inline slash fraction/.test(f.msg)));

    // 11 & 12. Gate 6 enforcement on --format video & --format all, plus audit --check-gate6
    const buildVidNoAudit = runInk(['video', 'build', cleanDir, '--format', 'video']);
    assert.equal(buildVidNoAudit.status, 1);
    assert.match(buildVidNoAudit.stdout, /audit-gate6/);

    const buildAllNoAudit = runInk(['video', 'build', cleanDir, '--format', 'all']);
    assert.equal(buildAllNoAudit.status, 1);
    assert.match(buildAllNoAudit.stdout, /audit-gate6/);

    writeValidGate6(cleanDir);
    const auditPass = runInk(['video', 'audit', cleanDir, '--check-gate6']);
    assert.equal(auditPass.status, 0, auditPass.stdout);
    assert.match(auditPass.stdout, /OK   gate6 PASS/);
    assert.equal(validateGate6Audit(cleanDir).ok, true);
  });
});

describe('Chromium + ffmpeg single-source builds (stills, class, narrate + all)', () => {
  test('ink video build --format stills --draft produces valid beat PNGs + contact-sheet.png', async () => {
    const epDir = path.join(TMP, 'stills-ep');
    createTwoSceneParityFixture(epDir);
    const res = runInk(['video', 'build', epDir, '--format', 'stills', '--draft']);
    assert.equal(res.status, 0, res.stdout + res.stderr);

    const stillsDir = path.join(epDir, 'out', 'stills');
    const files = fs.readdirSync(stillsDir).filter((f) => f.endsWith('.png'));
    assert.ok(files.includes('contact-sheet.png'), `missing contact-sheet.png in ${files}`);
    assert.equal(files.filter((f) => f !== 'contact-sheet.png').length, 3, 'expected 3 per-beat PNG stills');
    for (const f of files) {
      assert.equal(isPngFile(path.join(stillsDir, f)), true, `${f} is not a valid PNG`);
    }
  });

  test('ink video build --format class --draft renders offline 9-section L3+ InkClassShell in Chromium with #crayon-c1-0 and live sliders', async () => {
    const epDir = path.join(TMP, 'class-ep');
    createTwoSceneParityFixture(epDir);
    const res = runInk(['video', 'build', epDir, '--format', 'class', '--draft']);
    assert.equal(res.status, 0, res.stdout + res.stderr);

    const classHtmlPath = path.join(epDir, 'out', 'class.html');
    assert.equal(fs.existsSync(classHtmlPath), true);
    const html = fs.readFileSync(classHtmlPath, 'utf8');
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/i.test(html), 'out/class.html must contain ZERO external URLs');
    assert.ok(html.includes('crayon-c1-0'), 'out/class.html must include #crayon-c1-0');

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(classHtmlPath), { width: 1440, height: 900 });
      try {
        const check = await page.eval(`(() => {
          const root = document.querySelector('#lesson');
          const sections = [...root.querySelectorAll('.scene[data-section]')].map((el) => el.dataset.section);
          return {
            sections,
            hasCrayonFilter: Boolean(document.getElementById('crayon-c1-0')),
            seBefore: document.querySelector('[data-worked-res="0"]')?.textContent?.trim(),
            ledgerNBefore: document.querySelector('[data-ledger-now="0"]')?.textContent?.trim(),
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        })()`);

        assert.deepEqual(check.sections, [
          'answer', 'refreshers', 'moves', 'worked', 'breaks',
          'do-not-confuse', 'exam-angles', 'symbol-ledger', 'provenance',
        ]);
        assert.equal(check.hasCrayonFilter, true, '#crayon-c1-0 mounted in Chromium DOM');
        assert.ok(check.overflowX <= 0, `no horizontal overflow, got ${check.overflowX}`);
        assert.equal(check.ledgerNBefore, '14');

        await page.eval(`(() => {
          const inp = document.getElementById('ctl-n');
          inp.value = '25';
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        })()`);
        await new Promise((r) => setTimeout(r, 80));

        const afterKnob = await page.eval(`(() => ({
          seAfter: document.querySelector('[data-worked-res="0"]')?.textContent?.trim(),
          ledgerNAfter: document.querySelector('[data-ledger-now="0"]')?.textContent?.trim(),
        }))()`);
        assert.equal(afterKnob.ledgerNAfter, '25', 'Symbol Ledger updates live from toy.mjs compute()');
        assert.equal(Number(afterKnob.seAfter), Number((9.5 / Math.sqrt(25)).toFixed(3)), 'Worked Breakdown updates live from toy.mjs compute()');
        assert.deepEqual(page.errors, [], `unexpected Chromium errors: ${page.errors.join('; ')}`);
      } finally {
        await page.close();
      }
    });
  });

  test('ink video narrate + build --format all produces clean captions.vtt, <=19.8MB episode.mp4, and voiced class.html', async () => {
    const epDir = path.join(TMP, 'full-ep');
    createTwoSceneParityFixture(epDir);
    writeValidGate6(epDir);

    const nar = runInk(['video', 'narrate', epDir, '--engine', 'espeak', '--preset', 'calm-tutor', '--rate', '0.87']);
    assert.equal(nar.status, 0, nar.stdout + nar.stderr);
    assert.equal(fs.existsSync(path.join(epDir, 'narration', 'cues.json')), true);
    assert.equal(fs.existsSync(path.join(epDir, 'narration', 'episode.wav')), true);
    assert.equal(fs.existsSync(path.join(epDir, 'narration', 'manifest.json')), true);
    assert.equal(fs.existsSync(path.join(epDir, 'out', 'captions.vtt')), true);

    const cuesDoc = JSON.parse(fs.readFileSync(path.join(epDir, 'narration', 'cues.json'), 'utf8'));
    assert.equal(cuesDoc.beats['s01.a'].leadSec, 0.3);
    assert.equal(cuesDoc.beats['s01.a'].holdSec, 1.5);
    assert.equal(cuesDoc.beats['s01.b'].holdSec, 1.7);
    assert.equal(cuesDoc.beats['s01.a'].pauses[0].sec, 0.7);

    const vtt = fs.readFileSync(path.join(epDir, 'out', 'captions.vtt'), 'utf8');
    assert.ok(vtt.startsWith('WEBVTT'));
    assert.ok(!/\[pause/i.test(vtt), 'captions.vtt must contain ZERO [pause tags');
    assert.ok(!/rel-loo/i.test(vtt), 'captions.vtt must contain ZERO phonetic pronounce replacements');

    const built = runInk(['video', 'build', epDir, '--format', 'all', '--fps', '4']);
    assert.equal(built.status, 0, built.stdout + built.stderr);

    const mp4Path = path.join(epDir, 'out', 'episode.mp4');
    const classPath = path.join(epDir, 'out', 'class.html');
    assert.equal(fs.existsSync(mp4Path), true);
    assert.equal(fs.existsSync(classPath), true);
    const bytes = fs.statSync(mp4Path).size;
    assert.ok(bytes > 10_000 && bytes <= VIDEO_MAX_BYTES, `MP4 size ${bytes} must be <= ${VIDEO_MAX_BYTES}`);

    const info = ffprobeJson(mp4Path);
    const vStream = info.streams.find((s) => s.codec_type === 'video');
    const aStream = info.streams.find((s) => s.codec_type === 'audio');
    assert.ok(vStream && vStream.codec_name === 'h264', 'expected h264 video stream');
    assert.ok(aStream && aStream.codec_name === 'aac' && Number(aStream.sample_rate) === 48000, 'expected 48kHz AAC audio stream');

    const classHtml = fs.readFileSync(classPath, 'utf8');
    assert.ok(classHtml.includes('data:audio/mpeg;base64,'), 'class.html embeds base64 MP3 clips');
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/i.test(classHtml), 'class.html contains ZERO external URLs');

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(classPath), { width: 1440, height: 900 });
      try {
        const voiced = await page.eval(`(() => ({
          listenBtns: document.querySelectorAll('.icls-listen-btn').length,
          autoBtn: Boolean(document.querySelector('.icls-auto-btn')),
          clauses: document.querySelectorAll('.icls-clause').length,
        }))()`);
        assert.ok(voiced.listenBtns >= 1, 'voiced class.html renders unified per-move Listen pill(s)');
        assert.equal(voiced.autoBtn, true, 'voiced class.html renders Auto-advance toggle');
        assert.ok(voiced.clauses >= 1, 'voiced class.html renders clause spans for .mk sync');
        assert.deepEqual(page.errors, [], `unexpected voiced class errors: ${page.errors.join('; ')}`);
      } finally {
        await page.close();
      }
    });
  });
});
