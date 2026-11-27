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
import { encodeWav, readWav } from '../cli/audio-sfx.mjs';
import { lintVideoEpisode } from '../cli/video-lint.mjs';
import {
  CLOUD_TARGET_BYTES,
  RENDER_DEFAULT_CDP_TIMEOUT_MS,
  VIDEO_MAX_BYTES,
  buildVideoStageHtml,
  computeTotalFrames,
  computeVideoBitrateCap,
  createRenderCoordinator,
  initVideoEpisode,
  isBatchContiguous,
  isRecoverableCdpError,
  narrateVideoEpisode,
  renderFramesAndMux,
  renderFramesViaCloud,
  resolveCloudRenderScript,
  resolveColabRenderScript,
  resolveRenderCdpTimeoutMs,
  runFfmpegDirectMux,
  runVideo,
  stageCloudRenderDir,
  tightenBitrateCap,
  verifyVideoEpisode,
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

function createSilentVideoOnlyMp4(outPath, durSec = 1.2, size = '320x180', fps = 10) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = cp.spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `testsrc=size=${size}:rate=${fps}`,
    '-t', String(durSec),
    '-an',
    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
    outPath,
  ], { encoding: 'utf8' });
  assert.equal(res.status, 0, `ffmpeg video-only mp4 failed: ${res.stderr}`);
}

function createToneWav(outPath, durSec = 1.2, sampleRate = 48000) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const n = Math.max(1, Math.round(durSec * sampleRate));
  const samples = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    samples[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 6000);
  }
  fs.writeFileSync(outPath, encodeWav(samples, sampleRate));
}

function createTinyJpegBuffer(width = 64, height = 64) {
  const res = cp.spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `color=c=navy:s=${width}x${height}:d=0.1`,
    '-frames:v', '1',
    '-f', 'image2pipe', '-vcodec', 'mjpeg',
    'pipe:1',
  ], { encoding: null });
  assert.equal(res.status, 0, `ffmpeg tiny jpeg failed: ${res.stderr?.toString()}`);
  assert.ok(Buffer.isBuffer(res.stdout) && res.stdout.length > 100);
  return res.stdout;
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

    // Multi-worker test: 6.0s @ 4 fps = 24 frames across 2 tabs in ONE real headless Chrome session
    const fxMulti = createStaticFixture({ durSec: 6.0, twoScenes: false });
    const multiOut = path.join(TMP, 'dedup-multi.mp4');
    let realMultiBrowsers = 0;
    const realMultiErr = [];
    const origStdErrWrite = process.stderr.write.bind(process.stderr);
    process.stderr.write = (chunk, ...rest) => {
      realMultiErr.push(String(chunk));
      return origStdErrWrite(chunk, ...rest);
    };
    let resMulti;
    try {
      resMulti = await renderFramesAndMux({
        ...fxMulti,
        look: 'plate',
        pal: 'rose',
        fps: 4,
        audioWavPath: null,
        outPath: multiOut,
        workers: 2,
        dedup: true,
        workerStaggerMs: 50,
        withBrowserFn: async (fn, opts) => {
          realMultiBrowsers++;
          return withBrowser(fn, opts);
        },
      });
    } finally {
      process.stderr.write = origStdErrWrite;
    }
    assert.equal(realMultiBrowsers, 1, 'real Chrome multi-tab render must open 1 browser session');
    assert.match(realMultiErr.join(''), /\[render\] backend=local tasks=\d+ frames=24 bytes=\d+ elapsed=\d+\.\ds/);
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
    delete epDoc.meta.angles;
    epDoc.scenes[0].beats = [
      {
        id: 's01.a',
        narration: 'Sample blocks.',
        shows: [{ claim: 'sample blocks', target: 'heroPlot', at: 'start' }],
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

  test('runVideo --cloud --dry-run forwards 19300000 target + --video-only, stages bundle, verifies 0.87x scaffold, and cleans temp dir', async () => {
    assert.equal(CLOUD_TARGET_BYTES, 19_300_000);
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
    const epDoc = JSON.parse(fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8'));
    assert.equal(epDoc.audio.rate, 0.87);
    assert.deepEqual(epDoc.scenes[0].beats[0].holds, { leadSec: 0.3, postSec: 1.5 });
    assert.deepEqual(epDoc.scenes[0].beats[1].holds, { leadSec: 0.3, postSec: 1.7 });
    assert.ok(epDoc.scenes[0].beats[0].narration.includes('[pause 0.7]'));
    assert.ok(epDoc.scenes[0].beats[1].narration.includes('[pause 0.7]') && epDoc.scenes[0].beats[1].narration.includes('[pause 1.6]'));
    assert.equal(await runVideo(['lint', epDir, '--draft']), 0);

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
    assert.ok(cap.argv.includes('--target-bytes') && cap.argv[cap.argv.indexOf('--target-bytes') + 1] === '19300000');
    assert.ok(cap.argv.includes('--video-only'), 'directMux default must pass --video-only');
    assert.equal(cap.argv.includes('--audio'), false, 'directMux default must omit remote --audio');
    assert.ok(cap.argv.includes('--workers') && cap.argv[cap.argv.indexOf('--workers') + 1] === '3');
    assert.ok(cap.argv.includes('--tasks') && cap.argv[cap.argv.indexOf('--tasks') + 1] === '2');
    assert.ok(cap.argv.includes('--task-timeout') && cap.argv[cap.argv.indexOf('--task-timeout') + 1] === '20m');
    assert.ok(cap.argv.includes('--stage-query') && cap.argv[cap.argv.indexOf('--stage-query') + 1] === 'dedup=0');
    assert.ok(cap.argv.includes('--dry-run'));
  });

  test('real viz-vid/tools/render-cloud.mjs --dry-run runs end-to-end on staged bundle with --video-only & 19300000 target (or skips if absent)', async (t) => {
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
    assert.equal(res.directMux, true);
    assert.equal(res.renderBackend, 'cloud');
    assert.equal(res.bytes, 0);
    assert.match(res.stdout, /\[dry-run\] project:/);
    assert.match(res.stdout, /\[dry-run\] bundle:.*\(video-only\)/);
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
    const colabRawMp4 = path.join(TMP, 'colab-raw-src.mp4');
    createSilentVideoOnlyMp4(colabRawMp4, 1.0, '320x180', 10);
    const fail1 = writeMockScript('mock-fail1.mjs', 'process.exit(1);\n');
    const exit2 = writeMockScript('mock-colab-exit2.mjs', 'process.exit(2);\n');
    const okColab = writeMockScript('mock-colab-ok.mjs', `
      import fs from 'node:fs';
      const outIdx = process.argv.indexOf('--out');
      const outPath = process.argv[outIdx + 1];
      fs.copyFileSync(${JSON.stringify(colabRawMp4)}, outPath);
    `);

    // auto: Cloud exit 2 -> Colab success (with directMux stream-copy)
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
    assert.equal(rColab.directMux, true);
    assert.equal(rColab.reencoded, false);
    assert.ok(rColab.bytes > 1000 && rColab.bytes <= VIDEO_MAX_BYTES);
    const colabProbe = ffprobeJson(colabOut);
    assert.ok(colabProbe.streams.some((s) => s.codec_type === 'video' && s.codec_name === 'h264'));
    assert.ok(colabProbe.streams.some((s) => s.codec_type === 'audio' && s.codec_name === 'aac'));

    // auto: Cloud exit 2 -> Colab exit 2 -> localFallback
    let localCalls = 0;
    const autoBothUnconfOut = path.join(TMP, 'auto-unconf-local.mp4');
    const rAutoUnconf = await renderFramesViaCloud({
      ...fx,
      outPath: autoBothUnconfOut,
      renderMode: 'auto',
      env: {
        ...process.env,
        INKPRESS_CLOUD_RENDER_SCRIPT: exit2,
        INKPRESS_COLAB_RENDER_SCRIPT: exit2,
      },
      localFallback: async ({ outPath }) => {
        localCalls++;
        createSilentTestMp4(outPath, 1.0);
        return { outPath, durSec: 1.0, totalFrames: 4, fps: 4, bytes: fs.statSync(outPath).size, dedupStats: { captured: 1, reused: 3, total: 4 } };
      },
    });
    assert.equal(localCalls, 1);
    assert.equal(rAutoUnconf.renderBackend, 'local');
    assert.match(rAutoUnconf.fallbackReason, /Cloud Run.*Colab/);

    // auto: Cloud exit 1 (post-render/script error) MUST skip Colab and fall back directly to localFallback
    const colabCountFile = path.join(TMP, 'colab-skip-count.txt');
    const spyColab = writeMockScript('mock-spy-colab.mjs', `
      import fs from 'node:fs';
      fs.appendFileSync(${JSON.stringify(colabCountFile)}, 'called\\n');
      process.exit(0);
    `);
    const autoLocalOut = path.join(TMP, 'auto-local.mp4');
    const rAutoLocal = await renderFramesViaCloud({
      ...fx,
      outPath: autoLocalOut,
      renderMode: 'auto',
      env: {
        ...process.env,
        INKPRESS_CLOUD_RENDER_SCRIPT: fail1,
        INKPRESS_COLAB_RENDER_SCRIPT: spyColab,
      },
      localFallback: async ({ outPath }) => {
        localCalls++;
        createSilentTestMp4(outPath, 1.0);
        return { outPath, durSec: 1.0, totalFrames: 4, fps: 4, bytes: fs.statSync(outPath).size, dedupStats: { captured: 1, reused: 3, total: 4 } };
      },
    });
    assert.equal(localCalls, 2);
    assert.equal(fs.existsSync(colabCountFile), false, 'auto mode MUST skip Colab fallback on Cloud kind === "error"');
    assert.equal(rAutoLocal.renderBackend, 'local');
    assert.match(rAutoLocal.fallbackReason, /Cloud Run render exited with code 1/);

    await assert.rejects(
      () => renderFramesViaCloud({
        ...fx,
        outPath: path.join(TMP, 'auto-err-dryrun.mp4'),
        renderMode: 'auto',
        dryRun: true,
        env: {
          ...process.env,
          INKPRESS_CLOUD_RENDER_SCRIPT: fail1,
          INKPRESS_COLAB_RENDER_SCRIPT: spyColab,
        },
      }),
      /Cloud Run render exited with code 1/,
    );
    assert.equal(fs.existsSync(colabCountFile), false, 'dryRun on Cloud error must also skip Colab');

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
    assert.equal(localCalls, 3);
    assert.equal(rColabLocal.renderBackend, 'local');
    assert.match(rColabLocal.fallbackReason, /Colab render not configured/);
  });

  test('W6 --format clip defaults --cloud-format jpeg, respects explicit override, and emits 1-line [render] summary on stderr', async () => {
    const capJson = path.join(TMP, 'clip-cloud-format-args.json');
    const mockCloud = writeMockScript('mock-clip-format-cloud.mjs', `
      import fs from 'node:fs';
      fs.writeFileSync(${JSON.stringify(capJson)}, JSON.stringify(process.argv.slice(2)));
    `);
    const epDir = path.join(TMP, 'clip-fmt-ep');
    initVideoEpisode('clip-fmt-demo', { out: epDir });

    const stderrLines = [];
    const origWrite = process.stderr.write.bind(process.stderr);
    const prevCloud = process.env.INKPRESS_CLOUD_RENDER_SCRIPT;
    process.env.INKPRESS_CLOUD_RENDER_SCRIPT = mockCloud;
    process.stderr.write = (chunk, ...rest) => {
      stderrLines.push(String(chunk));
      return origWrite(chunk, ...rest);
    };
    try {
      const codeClipDefault = await runVideo(['build', epDir, '--format', 'clip', '--draft', '--cloud', '--dry-run', '--fps', '4']);
      assert.equal(codeClipDefault, 0);
      const argsDefault = JSON.parse(fs.readFileSync(capJson, 'utf8'));
      assert.equal(argsDefault[argsDefault.indexOf('--format') + 1], 'jpeg', '--format clip must default --cloud-format to jpeg');

      const codeClipExplicit = await runVideo(['build', epDir, '--format', 'clip', '--draft', '--cloud', '--dry-run', '--cloud-format', 'png', '--fps', '4']);
      assert.equal(codeClipExplicit, 0);
      const argsExplicit = JSON.parse(fs.readFileSync(capJson, 'utf8'));
      assert.equal(argsExplicit[argsExplicit.indexOf('--format') + 1], 'png', 'explicit --cloud-format png must override clip jpeg default');
    } finally {
      process.stderr.write = origWrite;
      if (prevCloud === undefined) delete process.env.INKPRESS_CLOUD_RENDER_SCRIPT;
      else process.env.INKPRESS_CLOUD_RENDER_SCRIPT = prevCloud;
    }

    const joinedErr = stderrLines.join('');
    assert.match(joinedErr, /\[render\] start backend=cloud-video-only format=jpeg tasks=auto frames=\d+/);
    assert.match(joinedErr, /\[render\] backend=cloud-dry-run tasks=auto frames=\d+ bytes=0 elapsed=\d+\.\ds/);
  });
});

describe('Cloud direct segment mux (< 19.8 MB), local re-encode fallback, and directMux=false', () => {
  test('runFfmpegDirectMux and renderFramesViaCloud direct-mux stream-copy H.264 + AAC + faststart when under cap', async () => {
    const rawVideo = path.join(TMP, 'direct-raw.mp4');
    const wavPath = path.join(TMP, 'direct-audio.wav');
    createSilentVideoOnlyMp4(rawVideo, 1.2, '320x180', 10);
    createToneWav(wavPath, 1.2, 48000);

    const directOut = path.join(TMP, 'direct-unit.mp4');
    const dmuxBytes = runFfmpegDirectMux({
      rawVideoPath: rawVideo,
      audioWavPath: wavPath,
      outPath: directOut,
      durSec: 1.2,
    });
    assert.ok(dmuxBytes > 1000);
    const unitBuf = fs.readFileSync(directOut);
    const moovIdx = unitBuf.indexOf(Buffer.from('moov'));
    const mdatIdx = unitBuf.indexOf(Buffer.from('mdat'));
    assert.ok(moovIdx > 0 && mdatIdx > moovIdx, 'direct-mux MP4 must have faststart moov before mdat');

    const mockArgsJson = path.join(TMP, 'direct-cloud-args.json');
    const mockCloud = writeMockScript('mock-direct-cloud.mjs', `
      import fs from 'node:fs';
      const argv = process.argv.slice(2);
      const outPath = argv[argv.indexOf('--out') + 1];
      fs.writeFileSync(${JSON.stringify(mockArgsJson)}, JSON.stringify(argv));
      fs.copyFileSync(${JSON.stringify(rawVideo)}, outPath);
    `);

    const fx = createStaticFixture({ durSec: 1.2, twoScenes: false });
    const outPath = path.join(TMP, 'cloud-direct-muxed.mp4');
    const res = await renderFramesViaCloud({
      ...fx,
      fps: 10,
      audioWavPath: wavPath,
      outPath,
      renderMode: 'cloud',
      env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: mockCloud },
    });

    const args = JSON.parse(fs.readFileSync(mockArgsJson, 'utf8'));
    assert.ok(args.includes('--video-only'));
    assert.equal(args[args.indexOf('--target-bytes') + 1], '19300000');
    assert.equal(res.renderBackend, 'cloud');
    assert.equal(res.directMux, true);
    assert.equal(res.reencoded, false);
    assert.ok(res.bytes > 1000 && res.bytes <= VIDEO_MAX_BYTES);

    const probe = ffprobeJson(outPath);
    const vStream = probe.streams.find((s) => s.codec_type === 'video');
    const aStream = probe.streams.find((s) => s.codec_type === 'audio');
    assert.equal(vStream?.codec_name, 'h264');
    assert.equal(vStream?.pix_fmt, 'yuv420p');
    assert.equal(aStream?.codec_name, 'aac');
    assert.equal(Number(aStream?.sample_rate), 48000);
    assert.equal(aStream?.channels, 1);

    // Over-cap directMuxMaxBytes triggers automatic local re-encode fallback (directMux: false, reencoded: true)
    const reencOut = path.join(TMP, 'cloud-reencoded.mp4');
    const reencRes = await renderFramesViaCloud({
      ...fx,
      fps: 10,
      audioWavPath: wavPath,
      outPath: reencOut,
      directMuxMaxBytes: 1000,
      renderMode: 'cloud',
      env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: mockCloud },
    });
    assert.equal(reencRes.renderBackend, 'cloud');
    assert.equal(reencRes.directMux, false);
    assert.equal(reencRes.reencoded, true);
    assert.ok(reencRes.bytes > 1000 && reencRes.bytes <= VIDEO_MAX_BYTES);
    const reencProbe = ffprobeJson(reencOut);
    assert.equal(reencProbe.streams.find((s) => s.codec_type === 'video')?.codec_name, 'h264');
    assert.equal(reencProbe.streams.find((s) => s.codec_type === 'audio')?.codec_name, 'aac');

    // directMux: false preserves remote encode path (--audio, --out absOutPath, no --video-only)
    const remoteArgsJson = path.join(TMP, 'remote-encode-args.json');
    const mockRemoteEnc = writeMockScript('mock-remote-encode.mjs', `
      import fs from 'node:fs';
      const argv = process.argv.slice(2);
      const outPath = argv[argv.indexOf('--out') + 1];
      fs.writeFileSync(${JSON.stringify(remoteArgsJson)}, JSON.stringify(argv));
      fs.copyFileSync(${JSON.stringify(directOut)}, outPath);
    `);
    const remoteOut = path.join(TMP, 'cloud-remote-encoded.mp4');
    const remoteRes = await renderFramesViaCloud({
      ...fx,
      fps: 10,
      audioWavPath: wavPath,
      outPath: remoteOut,
      directMux: false,
      renderMode: 'cloud',
      env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: mockRemoteEnc },
    });
    const remoteArgs = JSON.parse(fs.readFileSync(remoteArgsJson, 'utf8'));
    assert.equal(remoteArgs.includes('--video-only'), false);
    assert.ok(remoteArgs.includes('--audio'));
    assert.equal(remoteArgs[remoteArgs.indexOf('--out') + 1], remoteOut);
    assert.equal(remoteArgs[remoteArgs.indexOf('--target-bytes') + 1], '19300000');
    assert.equal(remoteRes.directMux, false);
    assert.equal(remoteRes.reencoded, false);
    assert.equal(remoteRes.bytes, fs.statSync(directOut).size);
  });
});

describe('Local multi-worker CDP timeout resilience & error classification', () => {
  test('resolveRenderCdpTimeoutMs and isRecoverableCdpError classify transient CDP errors vs fatal JS errors', () => {
    assert.equal(RENDER_DEFAULT_CDP_TIMEOUT_MS, 180_000);
    assert.equal(resolveRenderCdpTimeoutMs({}, {}), 180_000);
    assert.equal(resolveRenderCdpTimeoutMs({}, { INKPRESS_CDP_TIMEOUT_MS: '240000' }), 240_000);
    assert.equal(resolveRenderCdpTimeoutMs({ cdpTimeoutMs: 95_000 }, { INKPRESS_CDP_TIMEOUT_MS: '240000' }), 95_000);

    for (const msg of [
      'CDP command "Page.captureScreenshot" timed out after 180000 ms',
      'CDP WebSocket closed unexpectedly',
      'Chrome startup timeout',
      'Chrome failed to start after retry: timeout',
      'Chrome connection closed',
      'Chrome exited (1): crash',
      'Timed out waiting for Chrome browser lock slot (3 max)',
      'window.__ink.ready timed out (file:///tmp/stage.html)',
      'Target closed',
      'Session closed',
      'Execution context was destroyed',
    ]) {
      assert.equal(isRecoverableCdpError(new Error(msg)), true, `expected recoverable: ${msg}`);
    }

    for (const msg of [
      'Page JS error: ReferenceError: badSymbol is not defined',
      'Console/page errors during video render (worker 1): boom',
      'Navigation error (net::ERR_FILE_NOT_FOUND) for file:///missing.html',
      'TypeError: Cannot read properties of null',
      'ffmpeg pipe exited 1: invalid stream',
    ]) {
      assert.equal(isRecoverableCdpError(new Error(msg)), false, `expected non-recoverable: ${msg}`);
    }
    const flagged = new Error('CDP command "Runtime.evaluate" timed out after 1000 ms');
    flagged.nonRecoverable = true;
    assert.equal(isRecoverableCdpError(flagged), false);
  });

  test('single-Chrome multi-tab render sheds extra tab on CDP timeout, retries transient frames once, and fails fast on Page JS error', async () => {
    const tinyJpeg = createTinyJpegBuffer();
    const fx = createStaticFixture({ durSec: 6.0, twoScenes: false }); // 24 frames @ 4 fps -> batchSize 6
    const outPath = path.join(TMP, 'resilient-multi.mp4');

    let browserCalls = 0;
    let pageCalls = 0;
    let w1CapturedBeforeFail = 0;
    let resetsObserved = 0;
    const seenFrames = new Set();

    const makeHarness = ({ failExtraOnFrame = 2, failExtraStartup = false, failExtraJs = false, transientOnceFrame = null } = {}) => async (fn) => {
      browserCalls++;
      let prevPartsCleared = true;
      let didTransientOnce = false;
      const browser = {
        async page() {
          const id = pageCalls++;
          if (failExtraStartup && id > 0) {
            throw new Error('Chrome startup timeout');
          }
          let curTime = 0;
          const page = {
            errors: [],
            async eval(expr) {
              const s = String(expr);
              if (s.includes('window.__inkVideo.dur')) return 6.0;
              if (s.includes('window.__inkRenderPrevParts = null')) {
                resetsObserved++;
                prevPartsCleared = true;
                return true;
              }
              const m = /window\.__ink\.seek\(([^)]+)\)/.exec(s);
              if (m) curTime = Number(m[1]);
              const frameIdx = Math.round(curTime * 4);
              if (failExtraJs && id > 0) {
                throw new Error('Page JS error: ReferenceError: brokenAsset is not defined');
              }
              if (transientOnceFrame != null && frameIdx === transientOnceFrame && !didTransientOnce) {
                didTransientOnce = true;
                throw new Error('CDP command "Runtime.evaluate" timed out after 180000 ms');
              }
              if (id === 1 && failExtraOnFrame != null && w1CapturedBeforeFail >= failExtraOnFrame) {
                throw new Error('CDP command "Page.captureScreenshot" timed out after 180000 ms');
              }
              if (id === 0 && !prevPartsCleared && seenFrames.has(frameIdx - 1) === false) {
                // Non-contiguous frame must have had prevParts reset first
              }
              prevPartsCleared = false;
              seenFrames.add(frameIdx);
              if (id === 1) w1CapturedBeforeFail++;
              // Slow down worker 0 slightly on first batch so worker 1 definitely picks up batches too
              if (id === 0 && frameIdx < 6) {
                await new Promise((r) => setTimeout(r, 8));
              }
              return true;
            },
            async jpeg() {
              return tinyJpeg;
            },
            async close() {},
          };
          return page;
        },
      };
      return fn(browser);
    };

    const res = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath,
      workers: 2,
      dedup: true,
      workerStaggerMs: 0,
      memAvailableMb: 8192,
      withBrowserFn: makeHarness({ failExtraOnFrame: 2 }),
    });

    assert.equal(browserCalls, 1, 'multi-tab local render must use exactly 1 shared Chrome browser');
    assert.equal(pageCalls, 2, '2 workers must open 2 tabs inside that 1 Chrome browser');
    assert.equal(res.totalFrames, 24);
    assert.equal(res.dedupStats.total, 24);
    assert.equal(res.dedupStats.captured + res.dedupStats.reused, 24);
    assert.equal(seenFrames.size, 24, 'all 24 distinct frames must be rendered cleanly');
    assert.ok(resetsObserved >= 2, `expected non-contiguous prevParts reset on batch pickup, got ${resetsObserved}`);
    const probe = ffprobeJson(outPath);
    const vStream = probe.streams.find((s) => s.codec_type === 'video');
    assert.equal(Number(vStream?.nb_frames), 24);

    // Per-frame 1-retry: single transient frame timeout retries once on same tab without shedding worker 1
    browserCalls = 0;
    pageCalls = 0;
    w1CapturedBeforeFail = 0;
    seenFrames.clear();
    const retryOut = path.join(TMP, 'resilient-per-frame-retry.mp4');
    const resRetry = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath: retryOut,
      workers: 2,
      dedup: true,
      workerStaggerMs: 0,
      memAvailableMb: 8192,
      withBrowserFn: makeHarness({ failExtraOnFrame: null, transientOnceFrame: 7 }),
    });
    assert.equal(browserCalls, 1);
    assert.equal(pageCalls, 2);
    assert.equal(resRetry.workersUsed, 2, 'per-frame 1-retry should prevent tab shedding on a single transient error');
    assert.equal(resRetry.totalFrames, 24);
    assert.equal(resRetry.dedupStats.captured + resRetry.dedupStats.reused, 24);
    assert.equal(seenFrames.size, 24);

    // Extra worker fails on the VERY LAST batch after Worker 0 finished earlier batches -> Worker 0 backstop completes it
    browserCalls = 0;
    pageCalls = 0;
    w1CapturedBeforeFail = 0;
    seenFrames.clear();
    let batch2SawTimeout = false;
    const lastBatchOut = path.join(TMP, 'resilient-last-batch.mp4');
    const lastBatchHarness = async (fn) => {
      browserCalls++;
      return fn({
        async page() {
          const id = pageCalls++;
          let curTime = 0;
          return {
            errors: [],
            async eval(expr) {
              const s = String(expr);
              if (s.includes('window.__inkVideo.dur')) return 6.0;
              if (s.includes('window.__inkRenderPrevParts = null')) return true;
              const m = /window\.__ink\.seek\(([^)]+)\)/.exec(s);
              if (m) curTime = Number(m[1]);
              const frameIdx = Math.round(curTime * 4);
              if (id === 1 && frameIdx >= 18 && !batch2SawTimeout) {
                batch2SawTimeout = true;
                throw new Error('CDP WebSocket closed unexpectedly');
              }
              if (id === 0 && frameIdx < 18) await new Promise((r) => setTimeout(r, 4));
              seenFrames.add(frameIdx);
              return true;
            },
            async jpeg() { return tinyJpeg; },
            async close() {},
          };
        },
      });
    };
    const resLast = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath: lastBatchOut,
      workers: 2,
      dedup: true,
      workerStaggerMs: 0,
      memAvailableMb: 8192,
      withBrowserFn: lastBatchHarness,
    });
    assert.equal(browserCalls, 1);
    assert.equal(pageCalls, 2);
    assert.equal(resLast.totalFrames, 24);
    assert.equal(seenFrames.size, 24);
    assert.equal(Number(ffprobeJson(lastBatchOut).streams.find((s) => s.codec_type === 'video')?.nb_frames), 24);

    // Worker 0 recoverable CDP timeout in single-worker mode triggers fresh browser restart and finishes cleanly
    let w0BrowserCalls = 0;
    const w0Seen = new Set();
    const w0Out = path.join(TMP, 'resilient-w0-single.mp4');
    const w0Harness = async (fn) => {
      const bCall = w0BrowserCalls++;
      let reopened = false;
      return fn({
        async page() {
          if (bCall === 0 && reopened) {
            throw new Error('CDP WebSocket closed unexpectedly');
          }
          let curTime = 0;
          return {
            errors: [],
            async eval(expr) {
              const s = String(expr);
              if (s.includes('window.__inkVideo.dur')) return 2.0; // 8 frames @ 4 fps -> single worker
              if (s.includes('window.__inkRenderPrevParts = null')) return true;
              const m = /window\.__ink\.seek\(([^)]+)\)/.exec(s);
              if (m) curTime = Number(m[1]);
              const frameIdx = Math.round(curTime * 4);
              if (bCall === 0 && frameIdx === 3) {
                reopened = true;
                throw new Error('CDP command "Runtime.evaluate" timed out after 180000 ms');
              }
              w0Seen.add(frameIdx);
              return true;
            },
            async jpeg() { return tinyJpeg; },
            async close() {},
          };
        },
      });
    };
    const w0Res = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath: w0Out,
      workers: 1,
      dedup: true,
      memAvailableMb: 8192,
      withBrowserFn: w0Harness,
    });
    assert.equal(w0BrowserCalls, 2, 'Worker 0 should recover across fresh browser launch');
    assert.equal(w0Res.totalFrames, 8);
    assert.equal(w0Seen.size, 8);
    assert.equal(Number(ffprobeJson(w0Out).streams.find((s) => s.codec_type === 'video')?.nb_frames), 8);

    // Non-recoverable Page JS error on extra tab must fail immediately inside the 1 browser session
    browserCalls = 0;
    pageCalls = 0;
    await assert.rejects(
      () => renderFramesAndMux({
        ...fx,
        look: 'plate',
        pal: 'rose',
        fps: 4,
        audioWavPath: null,
        outPath: path.join(TMP, 'fail-js-multi.mp4'),
        workers: 2,
        dedup: true,
        workerStaggerMs: 0,
        memAvailableMb: 8192,
        withBrowserFn: makeHarness({ failExtraJs: true }),
      }),
      /Page JS error/,
    );
    assert.equal(browserCalls, 1);
  });
});

describe('W6 single-pass verifyVideoEpisode, ink video lint --visual, and topic-neutral initVideoEpisode', () => {
  test('topic-neutral initVideoEpisode scaffold has clean v3 craft, 0.87x cadence, and passes draft lint + real Chrome verify', async () => {
    for (const part of [1, 2]) {
      const epDir = path.join(TMP, `scaffold-part-${part}`);
      initVideoEpisode(`neutral-topic-${part}`, { out: epDir, part, topic: 'Group Scaling' });
      const epRaw = fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8');
      const assetsRaw = fs.readFileSync(path.join(epDir, 'assets.js'), 'utf8');
      const toyRaw = fs.readFileSync(path.join(epDir, 'toy.mjs'), 'utf8');
      const factsRaw = fs.readFileSync(path.join(epDir, 'facts.json'), 'utf8');

      for (const forbidden of [
        'glowClass',
        'standard error',
        'sample.xbar',
        'retire the raw scatter plate',
        'edges: true',
      ]) {
        assert.equal(epRaw.toLowerCase().includes(forbidden.toLowerCase()), false, `episode.json contains legacy ${forbidden}`);
        assert.equal(assetsRaw.toLowerCase().includes(forbidden.toLowerCase()), false, `assets.js contains legacy ${forbidden}`);
        assert.equal(toyRaw.toLowerCase().includes(forbidden.toLowerCase()), false, `toy.mjs contains legacy ${forbidden}`);
        assert.equal(factsRaw.toLowerCase().includes(forbidden.toLowerCase()), false, `facts.json contains legacy ${forbidden}`);
      }

      const epDoc = JSON.parse(epRaw);
      assert.equal(epDoc.audio.rate, 0.87);
      assert.deepEqual(epDoc.scenes[0].beats[0].holds, { leadSec: 0.3, postSec: 1.5 });
      assert.deepEqual(epDoc.scenes[0].beats[1].holds, { leadSec: 0.3, postSec: 1.7 });
      assert.ok(epDoc.scenes[0].beats[0].narration.includes('[pause 0.7]'));
      assert.ok(epDoc.scenes[0].beats[1].narration.includes('[pause 0.7]') && epDoc.scenes[0].beats[1].narration.includes('[pause 1.6]'));

      const staticRes = lintVideoEpisode(epDir, { draft: true });
      assert.equal(staticRes.ok, true, `part ${part} static lint failed: ${JSON.stringify(staticRes.fails)}`);
      assert.equal(staticRes.warns.length, 0, `part ${part} static lint warns: ${JSON.stringify(staticRes.warns)}`);
    }

    // verifyVideoEpisode: fail-fast skips Chrome when static fails, --force-visual overrides
    const brokenDir = path.join(TMP, 'verify-broken-static');
    initVideoEpisode('broken-static', { out: brokenDir });
    const brokenEpPath = path.join(brokenDir, 'episode.json');
    const brokenEp = JSON.parse(fs.readFileSync(brokenEpPath, 'utf8'));
    brokenEp.scenes[0].beats[0].shows[0].target = 'missingTargetPart';
    fs.writeFileSync(brokenEpPath, JSON.stringify(brokenEp, null, 2), 'utf8');

    let spyBrowsers = 0;
    const spyWithBrowser = async (fn, opts) => {
      spyBrowsers++;
      return withBrowser(fn, opts);
    };
    const skipRes = await verifyVideoEpisode(brokenDir, { draft: true, withBrowserFn: spyWithBrowser });
    assert.equal(skipRes.ok, false);
    assert.equal(skipRes.skippedVisual, true);
    assert.equal(skipRes.visual, null);
    assert.equal(spyBrowsers, 0, 'fail-fast static failure MUST skip launching Chrome');

    // Clean verifyVideoEpisode in 1 Chrome session: mid+end stills + contact-sheet.png + skip identical stage.html write + --no-mid
    const verifyDir = path.join(TMP, 'verify-clean-ep');
    initVideoEpisode('verify-clean', { out: verifyDir });
    const vr1 = await verifyVideoEpisode(verifyDir, { draft: true, withBrowserFn: spyWithBrowser });
    assert.equal(spyBrowsers, 1, 'verifyVideoEpisode must use ONE Chrome session');
    assert.equal(vr1.ok, true, `verify fails: static=${JSON.stringify(vr1.static.fails)} visual=${JSON.stringify(vr1.visual?.fails)}`);
    assert.equal(vr1.skippedVisual, false);
    assert.equal(vr1.visual.pass, true);
    assert.equal(vr1.shots.length, 4, '2 beats x (mid + end) = 4 stills by default');
    assert.equal(vr1.shots.filter((s) => s.kind === 'mid').length, 2);
    assert.equal(vr1.shots.filter((s) => s.kind === 'end').length, 2);
    assert.equal(fs.existsSync(vr1.contactSheetPath), true);
    for (const s of vr1.shots) assert.equal(fs.existsSync(s.file), true);

    const stageMtimeBefore = fs.statSync(vr1.stageHtmlPath).mtimeMs;
    const vrNoMid = await verifyVideoEpisode(verifyDir, { draft: true, mid: false, withBrowserFn: spyWithBrowser });
    assert.equal(spyBrowsers, 2);
    assert.equal(vrNoMid.ok, true);
    assert.equal(vrNoMid.shots.length, 2, '--no-mid captures beat-end stills only');
    assert.equal(vrNoMid.shots.every((s) => s.kind === 'end'), true);
    assert.equal(fs.statSync(vr1.stageHtmlPath).mtimeMs, stageMtimeBefore, 'unchanged out/stage.html must not be rewritten');

    // CLI outputs for `verify` (--json + text) and `lint --visual` (--json + text): single valid JSON & zero "undefined"
    const origLog = console.log;
    const capturedJsonVerify = [];
    console.log = (...args) => capturedJsonVerify.push(args.join(' '));
    try {
      const rcJson = await runVideo(['verify', verifyDir, '--draft', '--json']);
      assert.equal(rcJson, 0);
    } finally {
      console.log = origLog;
    }
    const parsedVerify = JSON.parse(capturedJsonVerify.join('\n'));
    assert.equal(parsedVerify.ok, true);
    assert.equal(parsedVerify.skippedVisual, false);
    assert.equal(parsedVerify.shots.length, 4);

    const capturedTextVerify = [];
    console.log = (...args) => capturedTextVerify.push(args.join(' '));
    try {
      const rcText = await runVideo(['verify', verifyDir, '--draft', '--no-mid']);
      assert.equal(rcText, 0);
    } finally {
      console.log = origLog;
    }
    const verifyText = capturedTextVerify.join('\n');
    assert.equal(verifyText.includes('undefined'), false, `verify text output leaked "undefined": ${verifyText}`);
    assert.match(verifyText, /OK\s+visual lint/);
    assert.match(verifyText, /OK\s+video stills/);

    const capturedJsonLint = [];
    console.log = (...args) => capturedJsonLint.push(args.join(' '));
    try {
      const rcLintJson = await runVideo(['lint', verifyDir, '--draft', '--visual', '--json']);
      assert.equal(rcLintJson, 0);
    } finally {
      console.log = origLog;
    }
    const parsedLint = JSON.parse(capturedJsonLint.join('\n'));
    assert.equal(parsedLint.ok, true);
    assert.equal(parsedLint.static.ok, true);
    assert.equal(parsedLint.visual.pass, true);

    const capturedTextLint = [];
    console.log = (...args) => capturedTextLint.push(args.join(' '));
    try {
      const rcLintText = await runVideo(['lint', verifyDir, '--draft', '--visual']);
      assert.equal(rcLintText, 0);
    } finally {
      console.log = origLog;
    }
    const lintText = capturedTextLint.join('\n');
    assert.equal(lintText.includes('undefined'), false, `lint --visual text output leaked "undefined": ${lintText}`);
    assert.match(lintText, /OK\s+visual lint/);

    // Verify --force-visual runs visual lint even when static fails
    const forceRes = await verifyVideoEpisode(brokenDir, { draft: true, forceVisual: true, withBrowserFn: spyWithBrowser });
    assert.equal(spyBrowsers, 3, '--force-visual must launch Chrome despite static fail');
    assert.equal(forceRes.ok, false);
    assert.equal(forceRes.skippedVisual, false);
    assert.ok(forceRes.visual && typeof forceRes.visual.pass === 'boolean');
  });
});

function createAnimatedFixture({ durSec = 6.0 } = {}) {
  const assetsSrc = `(function (global) {
  'use strict';
  function createAssets() {
    return {
      order: ['motionPlate'],
      anchors: {
        motionPlate: { x: 220, y: 160, w: 1480, h: 740 },
      },
      parts: {
        motionPlate: {
          kind: 'figure',
          box: { x: 220, y: 160, w: 1480, h: 740 },
          draw: function (S, pState, ctx) {
            var p = Math.max(0, Math.min(1, Number(ctx && ctx.beatP != null ? ctx.beatP : 0)));
            S.plotBox(220, 160, 1480, 740, { seed: 7 });
            S.dot(300 + 1300 * p, 540, 28, { c: 'c1', a: pState.effA });
            S.label(960, 250, 'Frame progress ' + p.toFixed(3), {
              size: 42, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
            });
          },
        },
      },
    };
  }
  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;

  const episode = {
    meta: {
      id: 'animated-render-ep',
      title: 'Animated multi-tab fixture',
      part: 1,
      shape: 'build-by-hand',
      style: 'build-and-break',
    },
    scenes: [
      {
        id: 's01',
        title: 'Animated motion scene',
        layout: 'solo',
        initialParts: ['motionPlate'],
        beats: [
          {
            id: 's01.a',
            narration: 'Watch the animated dot sweep across the plate cleanly.',
            shows: [{ claim: 'moving dot across plate', target: 'motionPlate', at: 'start' }],
            holds: { leadSec: 0, postSec: durSec },
          },
        ],
      },
    ],
  };
  const cues = {
    schemaVersion: 1,
    beats: {
      's01.a': {
        beatId: 's01.a',
        sceneId: 's01',
        durSec,
        leadSec: 0,
        holdSec: durSec,
        clauses: [{ index: 0, text: 'Watch the animated dot sweep across the plate cleanly.', beatStartSec: 0, beatEndSec: durSec * 0.5 }],
        pauses: [],
      },
    },
  };
  return { episode, assetsSrc, cues, numbers: {} };
}

describe('Team 3 Committee Review Regressions (cap, atomic rename, auto fallback, multi-tab boundary, JSON errors, animated multi-tab)', () => {
  test('VIDEO_MAX_BYTES is exact decimal 19_800_000, CLOUD_TARGET_BYTES is 19_300_000, and bitrate plans fit under 19.8 MB', () => {
    assert.equal(VIDEO_MAX_BYTES, 19_800_000);
    assert.equal(CLOUD_TARGET_BYTES, 19_300_000);

    const cap60 = computeVideoBitrateCap(60);
    assert.equal(cap60.maxVkbps, 2498);
    assert.equal(cap60.bufsizeKbps, 4996);
    assert.equal(cap60.maxBytes, 19_800_000);
    assert.ok(((cap60.maxVkbps + cap60.audioKbps) * 1000 / 8) * 60 <= 19_800_000);

    for (const durSec of [60, 180]) {
      const initCloud = computeVideoBitrateCap(durSec, { budgetMb: 18.4 });
      const initEst = ((initCloud.maxVkbps + initCloud.audioKbps) * 1000 / 8) * durSec;
      assert.ok(initEst <= 19_800_000, `initial 18.4 budget at ${durSec}s (${initEst}) must fit <= 19_800_000`);
    }
    for (const durSec of [60, 180, 540]) {
      for (const attempt of [1, 2, 3]) {
        const tight = tightenBitrateCap(durSec, attempt);
        assert.equal(tight.maxBytes, 19_800_000);
        const est = ((tight.maxVkbps + tight.audioKbps) * 1000 / 8) * durSec;
        assert.ok(est <= 19_800_000, `tighten attempt ${attempt} at ${durSec}s (${est}) must fit <= 19_800_000`);
      }
    }
  });

  test('atomic validate-before-rename never leaves oversized or temp MP4 files and preserves pre-existing target on failure', async () => {
    const atomicDir = fs.mkdtempSync(path.join(TMP, 'atomic-cap-'));
    const rawVideo = path.join(TMP, 'atomic-raw.mp4');
    const wavPath = path.join(TMP, 'atomic-audio.wav');
    createSilentVideoOnlyMp4(rawVideo, 1.2, '320x180', 10);
    createToneWav(wavPath, 1.2, 48000);

    const freshOut = path.join(atomicDir, 'fresh.mp4');
    const dmuxBytes = runFfmpegDirectMux({
      rawVideoPath: rawVideo,
      audioWavPath: wavPath,
      outPath: freshOut,
      durSec: 1.2,
      maxBytes: 500,
    });
    assert.ok(dmuxBytes > 500);
    assert.equal(fs.existsSync(freshOut), false, 'oversized direct-mux must NOT create target file');
    assert.deepEqual(fs.readdirSync(atomicDir), [], 'oversized direct-mux must leave zero temp files');

    const mockCloud = writeMockScript('mock-atomic-cloud.mjs', `
      import fs from 'node:fs';
      const outPath = process.argv[process.argv.indexOf('--out') + 1];
      fs.copyFileSync(${JSON.stringify(rawVideo)}, outPath);
    `);
    const fx = createStaticFixture({ durSec: 1.2, twoScenes: false });

    await assert.rejects(
      () => renderFramesViaCloud({
        ...fx,
        fps: 10,
        audioWavPath: wavPath,
        outPath: freshOut,
        maxBytes: 500,
        renderMode: 'cloud',
        env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: mockCloud },
      }),
      /out of range \(1\.\.500\)/,
    );
    assert.equal(fs.existsSync(freshOut), false, 'oversized cloud re-encode must NOT create target file');
    assert.deepEqual(fs.readdirSync(atomicDir), [], 'oversized cloud re-encode must leave zero stray files');

    const existingOut = path.join(atomicDir, 'existing.mp4');
    fs.writeFileSync(existingOut, 'SENTINEL-KEEP-ME', 'utf8');
    await assert.rejects(
      () => renderFramesViaCloud({
        ...fx,
        fps: 10,
        audioWavPath: wavPath,
        outPath: existingOut,
        maxBytes: 500,
        renderMode: 'cloud',
        env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: mockCloud },
      }),
      /out of range \(1\.\.500\)/,
    );
    assert.equal(fs.readFileSync(existingOut, 'utf8'), 'SENTINEL-KEEP-ME', 'existing target must not be overwritten');
    assert.deepEqual(fs.readdirSync(atomicDir), ['existing.mp4']);

    const tinyJpeg = createTinyJpegBuffer();
    const freshLocalOut = path.join(atomicDir, 'local-fresh.mp4');
    await assert.rejects(
      () => renderFramesAndMux({
        ...fx,
        look: 'plate',
        pal: 'rose',
        fps: 4,
        audioWavPath: null,
        outPath: freshLocalOut,
        maxBytes: 500,
        workers: 1,
        withBrowserFn: async (fn) => fn({
          async page() {
            return {
              errors: [],
              async eval(expr) { return String(expr).includes('window.__inkVideo.dur') ? 1.2 : true; },
              async jpeg() { return tinyJpeg; },
              async close() {},
            };
          },
        }),
      }),
      /exceeds cap \(500 bytes\)/,
    );
    assert.equal(fs.existsSync(freshLocalOut), false, 'oversized local encode must NOT create target file');
    assert.deepEqual(fs.readdirSync(atomicDir), ['existing.mp4']);
  });

  test('--render auto catches finishSuccess post-download/finalization failures and falls back cleanly to localFallback', async () => {
    const fx = createStaticFixture({ durSec: 1.0, twoScenes: false });
    const emptyScript = writeMockScript('mock-empty-out.mjs', `
      import fs from 'node:fs';
      const outPath = process.argv[process.argv.indexOf('--out') + 1];
      fs.writeFileSync(outPath, '');
    `);
    const missingOutScript = writeMockScript('mock-no-out.mjs', '// exits 0 without writing --out\n');
    const exit2 = writeMockScript('mock-auto-exit2.mjs', 'process.exit(2);\n');
    const colabSpyFile = path.join(TMP, 'auto-finish-colab-spy.txt');
    const spyColab = writeMockScript('mock-auto-spy-colab.mjs', `
      import fs from 'node:fs';
      fs.appendFileSync(${JSON.stringify(colabSpyFile)}, 'called\\n');
    `);

    const stderrLines = [];
    const origWrite = process.stderr.write.bind(process.stderr);
    process.stderr.write = (chunk, ...rest) => {
      stderrLines.push(String(chunk));
      return origWrite(chunk, ...rest);
    };

    try {
      let localCalls = 0;
      const fakeLocal = async ({ outPath }) => {
        localCalls++;
        createSilentTestMp4(outPath, 1.0);
        return { outPath, durSec: 1.0, totalFrames: 4, fps: 4, bytes: fs.statSync(outPath).size };
      };

      const resEmptyCloud = await renderFramesViaCloud({
        ...fx,
        outPath: path.join(TMP, 'auto-empty-cloud.mp4'),
        renderMode: 'auto',
        env: {
          ...process.env,
          INKPRESS_CLOUD_RENDER_SCRIPT: emptyScript,
          INKPRESS_COLAB_RENDER_SCRIPT: spyColab,
        },
        localFallback: fakeLocal,
      });
      assert.equal(localCalls, 1);
      assert.equal(fs.existsSync(colabSpyFile), false, 'auto mode must skip Colab after Cloud finishSuccess failure');
      assert.equal(resEmptyCloud.renderBackend, 'local');
      assert.match(resEmptyCloud.fallbackReason, /Cloud Run finalization failed/);

      const resMissingCloud = await renderFramesViaCloud({
        ...fx,
        outPath: path.join(TMP, 'auto-missing-cloud.mp4'),
        renderMode: 'auto',
        env: {
          ...process.env,
          INKPRESS_CLOUD_RENDER_SCRIPT: missingOutScript,
          INKPRESS_COLAB_RENDER_SCRIPT: spyColab,
        },
        localFallback: fakeLocal,
      });
      assert.equal(localCalls, 2);
      assert.equal(fs.existsSync(colabSpyFile), false);
      assert.equal(resMissingCloud.renderBackend, 'local');
      assert.match(resMissingCloud.fallbackReason, /Cloud Run finalization failed/);

      const resEmptyColab = await renderFramesViaCloud({
        ...fx,
        outPath: path.join(TMP, 'auto-empty-colab.mp4'),
        renderMode: 'auto',
        env: {
          ...process.env,
          INKPRESS_CLOUD_RENDER_SCRIPT: exit2,
          INKPRESS_COLAB_RENDER_SCRIPT: emptyScript,
        },
        localFallback: fakeLocal,
      });
      assert.equal(localCalls, 3);
      assert.equal(resEmptyColab.renderBackend, 'local');
      assert.match(resEmptyColab.fallbackReason, /Colab finalization failed/);

      await assert.rejects(
        () => renderFramesViaCloud({
          ...fx,
          outPath: path.join(TMP, 'cloud-strict-empty.mp4'),
          renderMode: 'cloud',
          env: { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: emptyScript },
          localFallback: fakeLocal,
        }),
        /created empty file/,
      );
      assert.equal(localCalls, 3, 'explicit --render cloud must NOT fall back on finishSuccess error');
    } finally {
      process.stderr.write = origWrite;
    }

    const joined = stderrLines.join('');
    assert.match(joined, /WARN Cloud Run finalization failed/);
    assert.match(joined, /WARN Colab finalization failed/);
  });

  test('multi-tab sessionEnded boundary: no batch.end-1 re-queue, no pendingFrames/bufferedBytes leak, wakeProducers wakes parked tab, and restart-browser respawns extra tabs', async () => {
    // Unit test on createRenderCoordinator
    const jpg = Buffer.alloc(64, 7);
    const coord = createRenderCoordinator({
      totalFrames: 20,
      workers: 3,
      batchSize: 4,
      maxBufferedFrames: 2,
      memAvailableMb: 8192,
    });
    assert.equal(coord.pushFrame(0, 0, jpg), true);
    assert.equal(coord.takeNextFrame()?.length, 64);
    assert.equal(coord.getNextWriteFrame(), 1);
    // Frame < nextWriteFrame is rejected without leaking pendingFrames/bufferedBytes
    assert.equal(coord.pushFrame(1, 0, jpg), false);
    assert.equal(coord.getPendingCount(), 0);
    assert.equal(coord.getBufferedBytes(), 0);
    assert.equal(coord.getWorkerRenderedCount(1), 0);

    // Duplicate frame index is rejected without leaking
    assert.equal(coord.pushFrame(1, 5, jpg), true);
    assert.equal(coord.pushFrame(2, 5, jpg), false);
    assert.equal(coord.getPendingCount(), 1);
    assert.equal(coord.getBufferedBytes(), 64);
    assert.equal(coord.getWorkerRenderedCount(1), 1);
    assert.equal(coord.getWorkerRenderedCount(2), 0);

    // Releasing batch after currentFrame = batch.end must NOT re-queue batch.end - 1
    const batch = coord.claimNextBatch(0);
    assert.deepEqual(batch, { start: 0, end: 4, attempts: 0 });
    coord.releaseBatch(batch, batch.end, false);
    assert.equal(coord.getRetryBatchesCount(), 0);

    // Parked producer wakes immediately when sessionEnded + wakeProducers()
    assert.equal(coord.pushFrame(1, 6, jpg), true);
    assert.equal(coord.getPendingCount(), 2);
    let sessionEndedUnit = false;
    let resolvedReason = null;
    const waitPromise = coord.waitForBufferSpace(10, () => sessionEndedUnit).then((r) => {
      resolvedReason = r;
      return r;
    });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(resolvedReason, null, 'producer must stay parked while buffer is full and session is active');
    sessionEndedUnit = true;
    coord.wakeProducers();
    assert.equal(await waitPromise, 'session-ended');

    // End-to-end 3-worker renderFramesAndMux mock with parked extra tab, sessionEnded boundary, and restart-browser respawn
    const tinyJpeg = createTinyJpegBuffer();
    const fx = createStaticFixture({ durSec: 30.0, twoScenes: false }); // 120 frames @ 4 fps, batchSize 12, maxBufferedFrames 72
    const outPath = path.join(TMP, 'respawn-multi.mp4');

    let browserCalls = 0;
    const sessionPages = [];
    const framePushCounts = new Map();
    let tab1ClaimedResolve;
    const tab1Claimed = new Promise((r) => { tab1ClaimedResolve = r; });
    let tab2ParkedResolve;
    const tab2Parked = new Promise((r) => { tab2ParkedResolve = r; });
    let tab2ClosedResolve;
    const tab2Closed = new Promise((r) => { tab2ClosedResolve = r; });
    let tab0FailCount = 0;
    let tab0ReopenedOnce = false;

    const respawnHarness = async (fn) => {
      const bIdx = browserCalls++;
      sessionPages[bIdx] = 0;
      let tabSeq = 0;
      return fn({
        async page() {
          const tabId = tabSeq++;
          if (bIdx === 0 && tab0ReopenedOnce) {
            throw new Error('CDP WebSocket closed unexpectedly');
          }
          if (bIdx === 0 && tabId === 2) {
            await tab1Claimed;
          }
          sessionPages[bIdx]++;
          let curFrame = 0;
          return {
            errors: [],
            async eval(expr) {
              const s = String(expr);
              if (s.includes('window.__inkVideo.dur')) return 30.0;
              if (s.includes('window.__inkRenderPrevParts = null')) return true;
              const m = /window\.__ink\.seek\(([^)]+)\)/.exec(s);
              if (m) {
                curFrame = Math.round(Number(m[1]) * 4);
                if (bIdx === 0) {
                  if (tabId === 1 && curFrame === 12) {
                    tab1ClaimedResolve();
                    await tab2Closed;
                  }
                  if (tabId === 0 && curFrame === 11 && tab0FailCount >= 1) {
                    tab0FailCount++;
                    tab0ReopenedOnce = true;
                    throw new Error('CDP command "Runtime.evaluate" timed out after 180000 ms');
                  }
                }
              }
              return true;
            },
            async jpeg() {
              if (bIdx === 0 && tabId === 0 && curFrame === 11 && tab0FailCount === 0) {
                await tab2Parked;
                tab0FailCount++;
                throw new Error('CDP command "Page.captureScreenshot" timed out after 180000 ms');
              }
              if (bIdx === 0 && tabId === 2 && curFrame === 95) {
                const t = setTimeout(tab2ParkedResolve, 25);
                t.unref?.();
              }
              framePushCounts.set(curFrame, (framePushCounts.get(curFrame) || 0) + 1);
              return tinyJpeg;
            },
            async close() {
              if (bIdx === 0 && tabId === 2) {
                tab2ClosedResolve();
              }
            },
          };
        },
      });
    };

    const res = await renderFramesAndMux({
      ...fx,
      look: 'plate',
      pal: 'rose',
      fps: 4,
      audioWavPath: null,
      outPath,
      workers: 3,
      dedup: true,
      workerStaggerMs: 0,
      memAvailableMb: 8192,
      withBrowserFn: respawnHarness,
    });

    assert.equal(browserCalls, 2, 'must restart browser once on Session 0 reopen failure');
    assert.deepEqual(sessionPages, [3, 3], 'restarted browser session MUST respawn all extra worker tabs (3 -> 3)');
    assert.equal(res.totalFrames, 120);
    assert.equal(res.workersUsed, 3);
    assert.equal(Number(ffprobeJson(outPath).streams.find((s) => s.codec_type === 'video')?.nb_frames), 120);
    // Frame 11 (batch.end - 1 of batch [0..11]) and frame 95 (batch.end - 1 of batch [84..95]) must never be re-rendered
    assert.equal(framePushCounts.get(11), 1, 'completed batch.end-1 (11) must be rendered once');
    assert.equal(framePushCounts.get(95), 1, 'completed batch.end-1 (95) must be rendered once');
  });

  test('runVideo --json / --compact emits strictly valid JSON on errors, usage lists new flags, and verifyVideoEpisode retries sheetPage.png()', async () => {
    const verifyDir = path.join(TMP, 'json-err-ep');
    initVideoEpisode('json-err', { out: verifyDir });
    const missingDir = path.join(TMP, 'nonexistent-video-ep-xyz');

    const captureCli = async (argv) => {
      const origLog = console.log;
      const lines = [];
      console.log = (...args) => lines.push(args.join(' '));
      try {
        const code = await runVideo(argv);
        return { code, text: lines.join('\n') };
      } finally {
        console.log = origLog;
      }
    };

    const jsonCases = [
      ['verify', '--json'],
      ['verify', '--compact'],
      ['verify', verifyDir, '--draft', '--look', 'bogus', '--json'],
      ['verify', missingDir, '--draft', '--force-visual', '--json'],
      ['lint', '--json'],
      ['lint', '--visual', '--json'],
      ['lint', verifyDir, '--draft', '--visual', '--look', 'bogus', '--json'],
      ['lint', missingDir, '--draft', '--visual', '--compact'],
      ['audit', '--json'],
    ];

    for (const argv of jsonCases) {
      const r = await captureCli(argv);
      assert.equal(r.code, 1, `expected exit 1 for ${argv.join(' ')}`);
      const parsed = JSON.parse(r.text);
      assert.equal(parsed.ok, false, `expected ok:false for ${argv.join(' ')}`);
      assert.equal(typeof parsed.error, 'string', `expected string error for ${argv.join(' ')}: ${r.text}`);
      assert.ok(parsed.error.length > 0);
      if (argv.includes('--compact')) {
        assert.equal(r.text.includes('\n'), false, `compact output must be single-line for ${argv.join(' ')}`);
      }
    }

    const helpRes = await captureCli(['--help']);
    assert.equal(helpRes.code, 0);
    assert.match(helpRes.text, /--no-direct-mux/);
    assert.match(helpRes.text, /--cdp-timeout MS/);

    // Verify verifyVideoEpisode passes 180_000 ms CDP timeout by default and retries sheetPage.png() once
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    );
    let seenWithBrowserTimeout = null;
    let sheetPngAttempts = 0;
    const vr = await verifyVideoEpisode(verifyDir, {
      draft: true,
      mid: false,
      withBrowserFn: async (fn, opts) => {
        seenWithBrowserTimeout = opts?.cdpTimeoutMs;
        let pageIdx = 0;
        return fn({
          async page(_url, pageOpts) {
            const idx = pageIdx++;
            if (idx === 0) {
              assert.equal(pageOpts?.cdpTimeoutMs, RENDER_DEFAULT_CDP_TIMEOUT_MS);
              return {
                errors: [],
                async eval(expr) {
                  const s = String(expr);
                  if (s.includes('window.__inkVideo.timeline.beats')) {
                    return [{ id: 's01.a', start: 0, end: 2.0 }, { id: 's01.b', start: 2.0, end: 4.0 }];
                  }
                  if (s.includes('Ink.probe') || s.includes('probes')) {
                    return {
                      pass: true,
                      id: 'json-err',
                      fails: [],
                      warns: [],
                      checks: { graphicFill: 0.5 },
                    };
                  }
                  return {
                    id: 'json-err',
                    pass: true,
                    ok: true,
                    fails: [],
                    warns: [],
                    checks: { graphicFill: 0.5 },
                  };
                },
                async seek() {},
                async probe() {
                  return {
                    pass: true,
                    w: 1920,
                    h: 1080,
                    textBox: { x: 100, y: 100, w: 400, h: 100 },
                    contentBox: { x: 100, y: 100, w: 1700, h: 800 },
                    overlapArea: 0,
                    clips: [],
                    oob: [],
                    graphicFill: 0.5,
                    minTextContrast: 7,
                    tinyLabels: [],
                    textBackdrop: [],
                    wireframeTextBox: 0,
                    focusViolations: [],
                    zOcclusion: 0,
                  };
                },
                async meta() { return { look: 'plate', pal: 'rose' }; },
                async png() { return tinyPng; },
                async close() {},
              };
            }
            return {
              errors: [],
              async png() {
                sheetPngAttempts++;
                if (sheetPngAttempts === 1) {
                  throw new Error('CDP command "Page.captureScreenshot" timed out after 180000 ms');
                }
                return tinyPng;
              },
              async close() {},
            };
          },
        });
      },
    });
    assert.equal(seenWithBrowserTimeout, 180_000);
    assert.equal(sheetPngAttempts, 2, 'sheetPage.png() must retry once on recoverable CDP error');
    assert.equal(fs.existsSync(vr.contactSheetPath), true);
  });

  test('real headless Chrome animated (dedup=false) 2-tab renderFramesAndMux captures all 24 changing frames cleanly', async () => {
    const chromeSrc = fs.readFileSync(path.join(ROOT, 'tools', 'chrome.mjs'), 'utf8');
    const hasNewWindow = /\bnewWindow\s*:\s*true\b/.test(chromeSrc);

    const animFx = createAnimatedFixture({ durSec: 6.0 }); // 24 frames @ 4 fps
    const animOut = path.join(TMP, 'animated-real-chrome-2tab.mp4');
    let browserCalls = 0;
    const stderrChunks = [];
    const origStdErr = process.stderr.write.bind(process.stderr);
    process.stderr.write = (chunk, ...rest) => {
      stderrChunks.push(String(chunk));
      return origStdErr(chunk, ...rest);
    };
    let res;
    try {
      res = await renderFramesAndMux({
        ...animFx,
        look: 'plate',
        pal: 'rose',
        fps: 4,
        audioWavPath: null,
        outPath: animOut,
        workers: 2,
        dedup: false,
        workerStaggerMs: 50,
        withBrowserFn: async (fn, opts) => {
          browserCalls++;
          return withBrowser(fn, opts);
        },
      });
    } finally {
      process.stderr.write = origStdErr;
    }

    const stderrText = stderrChunks.join('');
    assert.equal(browserCalls, 1, 'real Chrome animated 2-tab render must open 1 browser session');
    assert.equal(res.totalFrames, 24);
    assert.deepEqual(res.dedupStats, { captured: 24, reused: 0, total: 24 });
    const probe = ffprobeJson(animOut);
    assert.equal(Number(probe.streams.find((s) => s.codec_type === 'video')?.nb_frames), 24);
    if (hasNewWindow) {
      assert.ok(res.workersUsed >= 2, `expected workersUsed >= 2 with newWindow:true in tools/chrome.mjs, got ${res.workersUsed}`);
      assert.equal(/WARN worker|restarting|tab shed/i.test(stderrText), false, `unexpected worker restart/shed warning: ${stderrText}`);
    }
  });
});
