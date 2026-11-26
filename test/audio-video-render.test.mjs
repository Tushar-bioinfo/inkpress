#!/usr/bin/env node
// Sprint 3 tests: window.LL contract, exact-DOM dedup hardening, frame ceiling timing,
// non-contiguous batch reset, stageCloudRenderDir, --cloud --dry-run (mock + real), and fallback ladder.
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { readWav } from '../cli/audio-sfx.mjs';
import {
  VIDEO_MAX_BYTES,
  buildVideoStageHtml,
  computeTotalFrames,
  initVideoEpisode,
  isBatchContiguous,
  narrateVideoEpisode,
  renderFramesAndMux,
  renderFramesViaCloud,
  resolveCloudRenderScript,
  resolveColabRenderScript,
  runVideo,
  stageCloudRenderDir,
} from '../cli/video.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-audio-video-render-test-'));

const prevStateDir = process.env.INKPRESS_STATE_DIR;
const prevProfile = process.env.INKPRESS_PROFILE;
const prevSeriesDir = process.env.INKPRESS_SERIES_DIR;
process.env.INKPRESS_STATE_DIR = path.join(TMP, 'state');
process.env.INKPRESS_PROFILE = path.join(TMP, 'profile.json');
process.env.INKPRESS_SERIES_DIR = path.join(TMP, 'series');

after(() => {
  if (prevStateDir === undefined) delete process.env.INKPRESS_STATE_DIR;
  else process.env.INKPRESS_STATE_DIR = prevStateDir;
  if (prevProfile === undefined) delete process.env.INKPRESS_PROFILE;
  else process.env.INKPRESS_PROFILE = prevProfile;
  if (prevSeriesDir === undefined) delete process.env.INKPRESS_SERIES_DIR;
  else process.env.INKPRESS_SERIES_DIR = prevSeriesDir;
  fs.rmSync(TMP, { recursive: true, force: true });
});

function ffprobeJson(file) {
  const res = cp.spawnSync('ffprobe', [
    '-v', 'error', '-show_format', '-show_streams', '-of', 'json', file,
  ], { encoding: 'utf8' });
  assert.equal(res.status, 0, `ffprobe failed on ${file}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

function createStaticFixture({ durSec = 2.1, twoScenes = false } = {}) {
  const assetsSrc = `(function (global) {
  'use strict';
  function createAssets() {
    return {
      order: ['plateA', 'plateB'],
      anchors: {
        plateA: { x: 220, y: 160, w: 1480, h: 740 },
        plateB: { x: 320, y: 220, w: 1280, h: 620 },
      },
      parts: {
        plateA: {
          kind: 'figure',
          box: { x: 220, y: 160, w: 1480, h: 740 },
          draw: function (S, pState) {
            S.plotBox(220, 160, 1480, 740, { edges: true, seed: 3 });
            S.dot(960, 520, 26, { c: 'c1', a: pState.effA });
            S.label(960, 240, 'Static sample plate', {
              size: 42, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
            });
          },
        },
        plateB: {
          kind: 'card',
          box: { x: 320, y: 220, w: 1280, h: 620 },
          plotBox: { x: 320, y: 220, w: 1280, h: 620, edges: true },
          math: {
            x: 960,
            y: 500,
            tex: '\\\\mathrm{SE} = \\\\dfrac{s}{\\\\sqrt{n}} = 2',
            size: 64,
            c: 'c3',
          },
        },
      },
    };
  }
  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;

  const scenes = [
    {
      id: 's01',
      title: 'Scene one',
      layout: 'solo',
      initialParts: ['plateA'],
      beats: [
        {
          id: 's01.a',
          narration: 'Inspect the static sample plate cleanly.',
          shows: [{ claim: 'static plate', target: 'plateA', at: 'start' }],
          holds: { leadSec: 0, postSec: durSec },
        },
      ],
    },
  ];
  const beats = {
    's01.a': {
      beatId: 's01.a',
      sceneId: 's01',
      durSec,
      leadSec: 0,
      holdSec: durSec,
      clauses: [{ index: 0, text: 'Inspect the static sample plate cleanly.', beatStartSec: 0, beatEndSec: durSec * 0.5 }],
      pauses: [],
    },
  };

  if (twoScenes) {
    scenes.push({
      id: 's02',
      title: 'Scene two',
      layout: 'solo',
      beats: [
        {
          id: 's02.a',
          narration: 'Replace with the formula card cleanly.',
          shows: [{ claim: 'formula card', target: 'plateB', at: 'start' }],
          subCues: [{ at: 'start', replace: { out: ['plateA'], in: ['plateB'], breathSec: 0.2 } }],
          holds: { leadSec: 0, postSec: 1.5 },
        },
      ],
    });
    beats['s02.a'] = {
      beatId: 's02.a',
      sceneId: 's02',
      durSec: 1.5,
      leadSec: 0,
      holdSec: 1.5,
      clauses: [{ index: 0, text: 'Replace with the formula card cleanly.', beatStartSec: 0, beatEndSec: 0.8 }],
      pauses: [],
    };
  }

  const episode = {
    meta: {
      id: 'render-test-ep',
      title: 'Render verification fixture',
      part: 1,
      shape: 'build-by-hand',
      style: 'build-and-break',
    },
    scenes,
  };
  const cues = {
    schemaVersion: 1,
    beats,
  };

  return { episode, assetsSrc, cues, numbers: {} };
}

function writeMockScript(name, body) {
  const file = path.join(TMP, name);
  fs.writeFileSync(file, body, 'utf8');
  return file;
}

function createSilentTestMp4(outPath, durSec = 1.0) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = cp.spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=black:s=320x180:r=4',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono',
    '-t', String(durSec),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-ar', '48000', '-ac', '1',
    outPath,
  ], { encoding: 'utf8' });
  assert.equal(res.status, 0, `ffmpeg silent mp4 failed: ${res.stderr}`);
}

describe('window.LL cloud-render stage contract in real headless Chrome', () => {
  test('exposes ready/duration/fps/chapters, honors ?fps=, and detects defs.innerHTML / orn / multi-canvas mutations', async () => {
    const fx = createStaticFixture({ durSec: 2.0, twoScenes: true });
    const stageHtml = buildVideoStageHtml({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 24,
    });
    const stagePath = path.join(TMP, 'll-contract-stage.html');
    fs.writeFileSync(stagePath, stageHtml, 'utf8');

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(stagePath), { cdpTimeoutMs: 120000 });
      try {
        const meta = await page.eval(`(async () => {
          const readyVal = await window.LL.ready;
          return {
            readyVal,
            duration: window.LL.duration,
            inkVideoDur: window.__inkVideo.dur,
            fps: window.LL.fps,
            chapters: window.LL.chapters,
          };
        })()`);

        assert.equal(meta.readyVal, true);
        assert.ok(meta.duration > 0);
        assert.equal(meta.duration, meta.inkVideoDur);
        assert.equal(meta.fps, 24);
        assert.deepEqual(meta.chapters, [
          { id: 's01', start: 0, end: 2.0 },
          { id: 's02', start: 2.0, end: 3.5 },
        ]);

        const flow = await page.eval(`(async () => {
          const r1 = await window.LL.renderAt(0.5);
          const r2 = await window.LL.renderAt(0.5, { reuse: true });
          const r3 = await window.LL.renderAt(0.5);

          // Mutate defs.innerHTML while keeping childElementCount identical
          const pane = Array.from(document.querySelectorAll('#stage-root .ink-layer-pane')).find((p) => p.querySelector('defs'));
          const defs = pane.querySelector('defs');
          const countBefore = defs.childElementCount;
          if (!defs.firstElementChild) {
            const p = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
            p.setAttribute('id', 'test-pat');
            defs.appendChild(p);
          }
          const countMid = defs.childElementCount;
          defs.firstElementChild.setAttribute('data-shade-mutated', 'v1');
          const countAfter = defs.childElementCount;
          const rAfterDefsMut = await window.LL.renderAt(0.5, { reuse: true });
          const rAfterDefsReused = await window.LL.renderAt(0.5, { reuse: true });

          // Mutate .ink-layer-orn innerHTML
          const orn = document.querySelector('#stage-root .ink-layer-orn');
          orn.setAttribute('data-tmp', '1');
          orn.innerHTML += '<!-- orn-change -->';
          const rAfterOrnMut = await window.LL.renderAt(0.5, { reuse: true });

          // Add second <canvas> so canDedup becomes false and prevParts is cleared
          const extraCanvas = document.createElement('canvas');
          document.getElementById('stage-root').appendChild(extraCanvas);
          const rWithTwoCanvases = await window.LL.renderAt(0.5, { reuse: true });
          const prevAfterDisable = window.__inkRenderPrevParts;

          return {
            r1,
            r2,
            r3,
            countMid,
            countAfter,
            rAfterDefsMut,
            rAfterDefsReused,
            rAfterOrnMut,
            rWithTwoCanvases,
            prevAfterDisable,
          };
        })()`);

        assert.deepEqual(flow.r1, { status: 'rendered' });
        assert.deepEqual(flow.r2, { status: 'reused' });
        assert.deepEqual(flow.r3, { status: 'rendered' });
        assert.equal(flow.countMid, flow.countAfter, 'childElementCount stayed identical');
        assert.deepEqual(flow.rAfterDefsMut, { status: 'rendered' }, 'same-count defs.innerHTML change MUST force re-render');
        assert.deepEqual(flow.rAfterDefsReused, { status: 'reused' });
        assert.deepEqual(flow.rAfterOrnMut, { status: 'rendered' }, '.ink-layer-orn mutation MUST force re-render');
        assert.deepEqual(flow.rWithTwoCanvases, { status: 'rendered' }, 'multiple canvases must disable dedup');
        assert.equal(flow.prevAfterDisable, null, 'canDedup=false must clear prev fingerprint');
        assert.deepEqual(page.errors, [], `unexpected page errors: ${page.errors.join('; ')}`);
      } finally {
        await page.close();
      }

      // Check ?fps=12&dedup=0 query overrides
      const qUrl = `${pathToFileURL(stagePath).toString()}?fps=12&dedup=0`;
      const qPage = await browser.page(qUrl, { cdpTimeoutMs: 120000 });
      try {
        const qRes = await qPage.eval(`(async () => {
          const a = await window.LL.renderAt(0.5);
          const b = await window.LL.renderAt(0.5, { reuse: true });
          return { fps: window.LL.fps, a, b };
        })()`);
        assert.equal(qRes.fps, 12);
        assert.deepEqual(qRes.a, { status: 'rendered' });
        assert.deepEqual(qRes.b, { status: 'rendered' });
        assert.deepEqual(qPage.errors, []);
      } finally {
        await qPage.close();
      }
    }, { cdpTimeoutMs: 120000 });
  });
});

describe('Exact-DOM dedup hardening, frame ceiling timing, and non-contiguous batch reset', () => {
  test('computeTotalFrames uses Math.ceil ceiling and isBatchContiguous detects non-contiguous gaps', () => {
    assert.equal(computeTotalFrames(2.0, 30), 60);
    assert.equal(computeTotalFrames(2.01, 30), 61);
    assert.equal(computeTotalFrames(2.1, 4), 9);
    assert.equal(computeTotalFrames(0.3, 10), 3);
    assert.equal(computeTotalFrames(0, 30), 1);

    assert.equal(isBatchContiguous(0, { lastFrameIndex: -1 }), true);
    assert.equal(isBatchContiguous(12, { lastFrameIndex: 11 }), true);
    assert.equal(isBatchContiguous(24, { lastFrameIndex: 11 }), false);
    assert.equal(isBatchContiguous(12, { lastFrameIndex: -1 }), false);
  });

  test('renderFramesAndMux tracks dedupStats, respects dedup=false & --no-dedup, aligns Math.ceil frame count, and resets non-contiguous worker batches', async () => {
    // durSec = 1.1s at 4 fps: Math.round(4.4)=4 (1.0s, trims audio!) vs Math.ceil(4.4 - 1e-6)=5 (1.25s, preserves audio tail)
    const fx = createStaticFixture({ durSec: 1.1, twoScenes: false });
    const dedupOut = path.join(TMP, 'dedup-on.mp4');
    const resOn = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath: dedupOut,
      workers: 1,
      dedup: true,
    });

    assert.equal(resOn.totalFrames, 5, 'Math.ceil(1.1 * 4 - 1e-6) must yield 5 frames');
    assert.equal(resOn.dedupStats.total, 5);
    assert.equal(resOn.dedupStats.captured + resOn.dedupStats.reused, 5);
    assert.ok(resOn.dedupStats.reused > 0, `expected reused frames on static fixture, got ${JSON.stringify(resOn.dedupStats)}`);
    assert.ok(resOn.dedupStats.captured >= 1);

    const probeOn = ffprobeJson(dedupOut);
    const vStream = probeOn.streams.find((s) => s.codec_type === 'video');
    const aStream = probeOn.streams.find((s) => s.codec_type === 'audio');
    assert.ok(vStream && aStream);
    assert.ok(Number(aStream.duration) >= 1.1 - 1e-3, `audio duration ${aStream.duration}s must not be trimmed below 1.1s`);
    assert.ok(Number(probeOn.format.duration) >= 1.1 - 1e-3, `container duration ${probeOn.format.duration}s must cover 1.1s`);

    const noDedupOut = path.join(TMP, 'dedup-off.mp4');
    const resOff = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath: noDedupOut,
      workers: 1,
      dedup: false,
    });
    assert.deepEqual(resOff.dedupStats, { captured: 5, reused: 0, total: 5 });

    // Multi-worker test: 6.0s @ 4 fps = 24 frames across 2 workers -> batchSize=6 (4 batches)
    const fxMulti = createStaticFixture({ durSec: 6.0, twoScenes: false });
    const multiOut = path.join(TMP, 'dedup-multi.mp4');
    const resMulti = await renderFramesAndMux({
      ...fxMulti,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath: multiOut,
      workers: 2,
      dedup: true,
    });
    assert.equal(resMulti.totalFrames, 24);
    assert.equal(resMulti.dedupStats.total, 24);
    assert.equal(resMulti.dedupStats.captured + resMulti.dedupStats.reused, 24);
    assert.ok(resMulti.dedupStats.reused > 0);
    if (resMulti.workersUsed >= 2) {
      // With >= 2 workers and 4 batches of 6 frames, at least 3 fresh batch starts occur
      assert.ok(resMulti.dedupStats.captured >= 3, `expected >= 3 fresh captures across worker batches, got ${JSON.stringify(resMulti.dedupStats)}`);
    }

    // CLI --no-dedup flag check through runVideo on a compact lint-clean episode
    const epDir = path.join(TMP, 'cli-nodedup-ep');
    initVideoEpisode('cli-nodedup', { out: epDir });
    const epPath = path.join(epDir, 'episode.json');
    const epDoc = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    epDoc.scenes[0].beats = [
      {
        id: 's01.a',
        narration: 'Sample scatter.',
        shows: [{ claim: 'sample scatter', target: 'heroPlot', at: 'start' }],
        subCues: [{ at: 'start', solo: ['heroPlot'] }],
        holds: { leadSec: 0.3, postSec: 1.2 },
      },
    ];
    epDoc.class.moves = epDoc.class.moves.slice(0, 1);
    fs.writeFileSync(epPath, JSON.stringify(epDoc, null, 2), 'utf8');
    const cliOut = path.join(epDir, 'out', 'cli-nodedup.mp4');
    const cliExit = await runVideo([
      'build', epDir, '--format', 'video', '--draft', '--no-dedup', '--fps', '4', '--workers', '1', '--out', cliOut,
    ]);
    assert.equal(cliExit, 0);
    assert.equal(fs.existsSync(cliOut), true);
    assert.ok(fs.statSync(cliOut).size > 5000);
  });
});

describe('Cloud render staging, --cloud --dry-run (mock + real), and fallback ladder', () => {
  test('stageCloudRenderDir creates stage.html outside out/ and non-draft timings.json with silent WAV fallback', () => {
    const fx = createStaticFixture({ durSec: 2.1, twoScenes: true });
    const staged = stageCloudRenderDir({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 30,
      audioWavPath: null,
    });
    try {
      assert.equal(fs.existsSync(path.join(staged.stageDir, 'stage.html')), true);
      assert.equal(fs.existsSync(path.join(staged.stageDir, 'out')), false, 'stage.html must sit outside out/');
      assert.equal(fs.existsSync(staged.timingsPath), true);
      assert.equal(staged.generatedSilentAudio, true);
      assert.equal(fs.existsSync(staged.audioWavPath), true);
      assert.equal(path.basename(staged.audioWavPath), 'audio.wav');

      const timings = JSON.parse(fs.readFileSync(staged.timingsPath, 'utf8'));
      assert.equal(timings.draft, false);
      assert.equal(timings.fps, 30);
      assert.equal(timings.duration, 3.6);
      assert.equal(timings.totalFrames, computeTotalFrames(3.6, 30));
      assert.deepEqual(timings.audio, { path: 'audio.wav' });
      assert.deepEqual(timings.chapters, [
        { id: 's01', start: 0, end: 2.1 },
        { id: 's02', start: 2.1, end: 3.6 },
      ]);

      const wav = readWav(staged.audioWavPath);
      assert.equal(wav.sampleRate, 48000);
      assert.ok(wav.samples.length >= Math.round(3.6 * 48000) - 10);
    } finally {
      staged.cleanup();
    }
    assert.equal(fs.existsSync(staged.stageDir), false, 'cleanup() must delete staged temp dir');
  });

  test('resolveCloudRenderScript & resolveColabRenderScript honor env overrides and sibling layout', () => {
    const mockCloud = writeMockScript('mock-resolve-cloud.mjs', '// mock\n');
    const mockColab = writeMockScript('mock-resolve-colab.mjs', '// mock\n');
    assert.equal(resolveCloudRenderScript({ INKPRESS_CLOUD_RENDER_SCRIPT: mockCloud }), mockCloud);
    assert.equal(resolveColabRenderScript({ INKPRESS_COLAB_RENDER_SCRIPT: mockColab }), mockColab);
    assert.equal(resolveCloudRenderScript({ INKPRESS_CLOUD_RENDER_SCRIPT: path.join(TMP, 'missing.mjs') }), null);
    assert.equal(resolveColabRenderScript({ INKPRESS_COLAB_RENDER_SCRIPT: path.join(TMP, 'missing.mjs') }), null);
  });

  test('runVideo --cloud --dry-run forwards flags, stages bundle, cleans temp dir, and returns cleanly', async () => {
    const captureJson = path.join(TMP, 'mock-dryrun-args.json');
    const mockCloud = writeMockScript('mock-dryrun-cloud.mjs', `
      import fs from 'node:fs';
      import path from 'node:path';
      const argv = process.argv.slice(2);
      const projIdx = argv.indexOf('--project');
      const projectDir = projIdx >= 0 ? argv[projIdx + 1] : null;
      const hasStage = projectDir ? fs.existsSync(path.join(projectDir, 'stage.html')) : false;
      const hasTimings = projectDir ? fs.existsSync(path.join(projectDir, 'timings.json')) : false;
      fs.writeFileSync(${JSON.stringify(captureJson)}, JSON.stringify({ argv, projectDir, hasStage, hasTimings }));
      console.log('[dry-run] mock cloud plan ok');
    `);

    const epDir = path.join(TMP, 'dryrun-ep');
    initVideoEpisode('dryrun-demo', { out: epDir });
    const prevCloud = process.env.INKPRESS_CLOUD_RENDER_SCRIPT;
    process.env.INKPRESS_CLOUD_RENDER_SCRIPT = mockCloud;
    try {
      const code = await runVideo([
        'build', epDir, '--format', 'video', '--draft', '--cloud', '--dry-run',
        '--tasks', '2', '--task-timeout', '20m', '--cloud-format', 'jpeg',
        '--cloud-workers', '3', '--no-dedup', '--fps', '4',
      ]);
      assert.equal(code, 0);
    } finally {
      if (prevCloud === undefined) delete process.env.INKPRESS_CLOUD_RENDER_SCRIPT;
      else process.env.INKPRESS_CLOUD_RENDER_SCRIPT = prevCloud;
    }

    const cap = JSON.parse(fs.readFileSync(captureJson, 'utf8'));
    assert.equal(cap.hasStage, true);
    assert.equal(cap.hasTimings, true);
    assert.equal(fs.existsSync(cap.projectDir), false, 'staged temp dir must be removed after dry-run');
    assert.ok(cap.argv.includes('--stage') && cap.argv[cap.argv.indexOf('--stage') + 1] === 'stage.html');
    assert.ok(cap.argv.includes('--format') && cap.argv[cap.argv.indexOf('--format') + 1] === 'jpeg');
    assert.ok(cap.argv.includes('--target-bytes') && cap.argv[cap.argv.indexOf('--target-bytes') + 1] === '19800000');
    assert.ok(cap.argv.includes('--workers') && cap.argv[cap.argv.indexOf('--workers') + 1] === '3');
    assert.ok(cap.argv.includes('--tasks') && cap.argv[cap.argv.indexOf('--tasks') + 1] === '2');
    assert.ok(cap.argv.includes('--task-timeout') && cap.argv[cap.argv.indexOf('--task-timeout') + 1] === '20m');
    assert.ok(cap.argv.includes('--stage-query') && cap.argv[cap.argv.indexOf('--stage-query') + 1] === 'dedup=0');
    assert.ok(cap.argv.includes('--dry-run'));
  });

  test('real viz-vid/tools/render-cloud.mjs --dry-run runs end-to-end on staged bundle (or skips if absent)', async (t) => {
    const realCloud = resolveCloudRenderScript({});
    if (!realCloud) {
      t.skip('viz-vid/tools/render-cloud.mjs not present in sibling workspace');
      return;
    }
    const epDir = path.join(TMP, 'real-dryrun-ep');
    initVideoEpisode('real-dryrun', { out: epDir });
    await narrateVideoEpisode(epDir, { engine: 'espeak', preset: 'calm-tutor', offline: true });

    const ep = JSON.parse(fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8'));
    const assetsSrc = fs.readFileSync(path.join(epDir, 'assets.js'), 'utf8');
    const cues = JSON.parse(fs.readFileSync(path.join(epDir, 'narration', 'cues.json'), 'utf8'));
    const numbers = JSON.parse(fs.readFileSync(path.join(epDir, 'numbers.json'), 'utf8'));
    const wavPath = path.join(epDir, 'narration', 'episode.wav');

    const res = await renderFramesViaCloud({
      episode: ep,
      assetsSrc,
      cues,
      numbers,
      look: 'plate',
      pal: 'rose',
      fps: 30,
      audioWavPath: wavPath,
      outPath: path.join(epDir, 'out', 'episode.mp4'),
      tasks: '2',
      cloudFormat: 'png',
      cloudWorkers: 4,
      dryRun: true,
      renderMode: 'cloud',
      env: process.env,
    });

    assert.equal(res.dryRun, true);
    assert.equal(res.renderBackend, 'cloud');
    assert.equal(res.bytes, 0);
    assert.match(res.stdout, /\[dry-run\] project:/);
    assert.match(res.stdout, /\[dry-run\] bundle:/);
    assert.match(res.stdout, /\[dry-run\] tasks:\s+2/);
    const projMatch = /\[dry-run\] project:\s+(.+)/.exec(res.stdout);
    assert.ok(projMatch && projMatch[1]);
    assert.equal(fs.existsSync(projMatch[1].trim()), false, 'temp stageDir cleaned up after real dry-run');
  });

  test('exit-2 from render-cloud.mjs cleanly falls back once to real local renderFramesAndMux without looping', async () => {
    const countFile = path.join(TMP, 'cloud-exit2-calls.txt');
    const mockExit2 = writeMockScript('mock-exit2.mjs', `
      import fs from 'node:fs';
      fs.appendFileSync(${JSON.stringify(countFile)}, 'call\\n');
      process.stderr.write('Cloud not configured\\n');
      process.exit(2);
    `);

    const fx = createStaticFixture({ durSec: 1.2, twoScenes: false });
    const outPath = path.join(TMP, 'fallback-local.mp4');
    const res = await renderFramesViaCloud({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath,
      workers: 1,
      renderMode: 'cloud',
      env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: mockExit2 },
    });

    const calls = fs.readFileSync(countFile, 'utf8').trim().split('\n').filter(Boolean);
    assert.equal(calls.length, 1, 'must never retry exit-2 in a loop');
    assert.equal(res.renderBackend, 'local');
    assert.match(res.fallbackReason, /not configured \(exit 2\)/);
    assert.ok(res.bytes > 1000 && res.bytes <= VIDEO_MAX_BYTES);
    assert.ok(res.dedupStats && res.dedupStats.total === computeTotalFrames(1.2, 4));

    const probe = ffprobeJson(outPath);
    assert.ok(probe.streams.some((s) => s.codec_type === 'video' && s.codec_name === 'h264'));
    assert.ok(probe.streams.some((s) => s.codec_type === 'audio' && s.codec_name === 'aac'));
  });

  test('--render auto (cloud -> colab -> local) and --render colab fallback ladder behave cleanly', async () => {
    const fx = createStaticFixture({ durSec: 1.0, twoScenes: false });
    const fail1 = writeMockScript('mock-fail1.mjs', 'process.exit(1);\n');
    const exit2 = writeMockScript('mock-colab-exit2.mjs', 'process.exit(2);\n');
    const okColab = writeMockScript('mock-colab-ok.mjs', `
      import fs from 'node:fs';
      const outIdx = process.argv.indexOf('--out');
      const outPath = process.argv[outIdx + 1];
      fs.writeFileSync(outPath, Buffer.alloc(4096, 1));
    `);

    // auto: Cloud exit 2 -> Colab success
    const colabOut = path.join(TMP, 'auto-colab.mp4');
    const rColab = await renderFramesViaCloud({
      ...fx,
      outPath: colabOut,
      renderMode: 'auto',
      env: {
        ...process.env,
        INKPRESS_CLOUD_RENDER_SCRIPT: exit2,
        INKPRESS_COLAB_RENDER_SCRIPT: okColab,
      },
      localFallback: () => { throw new Error('localFallback should not run when Colab succeeds'); },
    });
    assert.equal(rColab.renderBackend, 'colab');
    assert.equal(rColab.bytes, 4096);

    // auto: Cloud exit 1 -> Colab exit 2 -> localFallback
    let localCalls = 0;
    const autoLocalOut = path.join(TMP, 'auto-local.mp4');
    const rAutoLocal = await renderFramesViaCloud({
      ...fx,
      outPath: autoLocalOut,
      renderMode: 'auto',
      env: {
        ...process.env,
        INKPRESS_CLOUD_RENDER_SCRIPT: fail1,
        INKPRESS_COLAB_RENDER_SCRIPT: exit2,
      },
      localFallback: async ({ outPath }) => {
        localCalls++;
        createSilentTestMp4(outPath, 1.0);
        return { outPath, durSec: 1.0, totalFrames: 4, fps: 4, bytes: fs.statSync(outPath).size, dedupStats: { captured: 1, reused: 3, total: 4 } };
      },
    });
    assert.equal(localCalls, 1);
    assert.equal(rAutoLocal.renderBackend, 'local');
    assert.match(rAutoLocal.fallbackReason, /Cloud Run.*Colab/);

    // colab: exit 2 -> localFallback
    const colabLocalOut = path.join(TMP, 'colab-local.mp4');
    const rColabLocal = await renderFramesViaCloud({
      ...fx,
      outPath: colabLocalOut,
      renderMode: 'colab',
      env: { ...process.env, INKPRESS_COLAB_RENDER_SCRIPT: exit2 },
      localFallback: async ({ outPath }) => {
        localCalls++;
        return { outPath, durSec: 1.0, totalFrames: 4, fps: 4, bytes: 1234 };
      },
    });
    assert.equal(localCalls, 2);
    assert.equal(rColabLocal.renderBackend, 'local');
    assert.match(rColabLocal.fallbackReason, /Colab render not configured/);
  });
});
