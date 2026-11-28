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
import vm from 'node:vm';
import { acquireBrowserLock, withBrowser } from '../tools/chrome.mjs';
import { encodeWav, readWav } from '../cli/audio-sfx.mjs';
import { lintVideoEpisode } from '../cli/video-lint.mjs';
import {
  CLOUD_TARGET_BYTES,
  RENDER_DEFAULT_CDP_TIMEOUT_MS,
  VIDEO_MAX_BYTES,
  buildVideoClip,
  buildVideoStageHtml,
  computeTotalFrames,
  computeVideoBitrateCap,
  createRenderCoordinator,
  dispatchRenderTarget,
  initVideoEpisode,
  isBatchContiguous,
  isRecoverableCdpError,
  narrateVideoEpisode,
  parseRateOption,
  parseTriStateBoolFlag,
  renderFramesAndMux,
  renderFramesViaCloud,
  resolveCloudRenderScript,
  resolveColabRenderScript,
  resolveRenderCdpTimeoutMs,
  resolveVideoMaxBrowsers,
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
        shows: [{ claim: 'sample blocks', target: 'groupProp', at: 'start' }],
        subCues: [{ at: 'start', solo: ['groupProp'] }],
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
    assert.ok(epDoc.scenes[0].beats[1].narration.includes('[pause 0.7]') && epDoc.scenes[0].beats[1].narration.includes('[pause point]'));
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
  test('topic-neutral initVideoEpisode scaffold has zoomable props, accurate knobs, and clean draft lint', async () => {
    for (const part of [1, 2]) {
      const topicName = part === 1 ? 'Group Scaling' : 'Bayes Rule';
      const epDir = path.join(TMP, `scaffold-part-${part}`);
      initVideoEpisode(`neutral-topic-${part}`, { out: epDir, part, topic: topicName });
      const epRaw = fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8');
      const assetsRaw = fs.readFileSync(path.join(epDir, 'assets.js'), 'utf8');
      const toyRaw = fs.readFileSync(path.join(epDir, 'toy.mjs'), 'utf8');
      const factsRaw = fs.readFileSync(path.join(epDir, 'facts.json'), 'utf8');
      const spineRaw = fs.readFileSync(path.join(epDir, 'SPINE.md'), 'utf8');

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

      // SPINE.md: 6-line Teaching Brief (honest starter framing) + 5 unanswered yes/no self-checks + zero blank/TODO placeholders
      assert.equal(/\b(?:TODO|TBD)\b/i.test(spineRaw), false, 'SPINE.md must not contain TODO/TBD placeholders');
      const briefAnswers = [];
      for (const [idx, promptText] of [
        [1, 'What is really happening, in my own words'],
        [2, 'The wrong guess a beginner makes'],
        [3, 'What the viewer will see that shows the guess is wrong'],
        [4, 'One everyday picture, why it behaves like the math, and where it stops working'],
        [5, 'The real situation it lives in'],
        [6, 'The arc (question -> surprise -> payoff -> where it breaks)'],
      ]) {
        const lineRe = new RegExp(`^${idx}\\.\\s+\\*\\*${promptText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\*\\*\\s+(.+)$`, 'm');
        const m = lineRe.exec(spineRaw);
        assert.ok(m && m[1].trim().length >= 12, `SPINE.md missing populated Teaching Brief line ${idx}: ${promptText}`);
        briefAnswers.push(m[1].trim());
      }
      assert.match(briefAnswers[0], /starter equal-groups example/i, 'SPINE.md line 1 must honestly label starter example');
      assert.ok(briefAnswers[0].includes(topicName), `SPINE.md line 1 should name target topic ${topicName} to replace starter lines with`);
      for (let idx = 1; idx < briefAnswers.length; idx++) {
        assert.equal(
          briefAnswers[idx].includes(topicName),
          false,
          `SPINE.md Teaching Brief line ${idx + 1} must not interpolate ${topicName} into equal-groups claims`,
        );
      }
      for (const falseClaim of [`${topicName} combines`, `Treating ${topicName}`, `behaves like ${topicName}`]) {
        assert.equal(spineRaw.includes(falseClaim), false, `SPINE.md must not claim "${falseClaim}"`);
      }
      const selfChecksMatch = /## Self-Checks \(Yes \/ No\)\r?\n([\s\S]*?)(?:\r?\n## |\s*$)/.exec(spineRaw);
      assert.ok(selfChecksMatch, 'SPINE.md missing "## Self-Checks (Yes / No)" section');
      const selfChecksBlock = selfChecksMatch[1];
      assert.equal(/\b(?:Yes|No)\s*[—–-]/i.test(selfChecksBlock), false, 'SPINE.md Self-Checks must remain unanswered');
      for (const selfCheck of [
        'Would a tired viewer lean in at second 5?',
        'Is there one drawn object they would remember tomorrow?',
        'Does every number have a place on screen?',
        'Is exactly one thing lit per sentence?',
        'Is any scene just a chart with labels?',
      ]) {
        const checkRe = new RegExp(`^-\\s+${selfCheck.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+\\(Yes \\/ No\\)\\s*$`, 'm');
        assert.match(selfChecksBlock, checkRe, `SPINE.md missing unanswered self-check: ${selfCheck}`);
      }

      // assets.js: custom S.path + S.crayon + ctx.spot, S.part('jar', ...), zero 1720x800, zero S.strike/cross, all parts zoomable >= 1.08x
      assert.ok(assetsRaw.includes('S.path('), 'assets.js should use S.path(...)');
      assert.ok(assetsRaw.includes('S.crayon('), 'assets.js should use S.crayon(...)');
      assert.ok(assetsRaw.includes('ctx.spot('), 'assets.js should use ctx.spot(...)');
      assert.ok(/S\.part\(\s*['"]jar['"]/.test(assetsRaw), "assets.js should call S.part('jar', ...)");
      assert.equal(/\b1720\b/.test(assetsRaw), false, 'assets.js must not use 1720x800 near-full-page boxes');
      assert.equal(/S\.strike\b|rejectMark/i.test(assetsRaw), false, 'assets.js must not use S.strike or cross marks');

      const vmSandbox = {
        Ink: {
          _parts: {},
          part(name, fn) {
            this._parts[name] = fn;
          },
          hash01(key, seed = 0) {
            const s = `${seed}:${key}`;
            let h = 2166136261;
            for (let i = 0; i < s.length; i++) {
              h ^= s.charCodeAt(i);
              h = Math.imul(h, 16777619);
            }
            return (h >>> 0) / 4294967296;
          },
        },
        window: null,
        globalThis: null,
        Math,
        Number,
        String,
        Array,
        Object,
        Boolean,
        JSON,
        Set,
        Map,
        RegExp,
        console: { log() {}, warn() {}, error() {} },
      };
      vmSandbox.window = vmSandbox;
      vmSandbox.globalThis = vmSandbox;
      vm.createContext(vmSandbox);
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine', 'cue.js'), 'utf8'), vmSandbox, { filename: 'engine/cue.js' });
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine', 'video-stage.js'), 'utf8'), vmSandbox, { filename: 'engine/video-stage.js' });
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine', 'parts.js'), 'utf8'), vmSandbox, { filename: 'engine/parts.js' });
      vm.runInContext(assetsRaw, vmSandbox, { filename: 'assets.js' });
      const builtAssets = vmSandbox.__INK_VIDEO_ASSETS();
      const numbers = JSON.parse(fs.readFileSync(path.join(epDir, 'numbers.json'), 'utf8'));
      const { compute } = await import(pathToFileURL(path.join(epDir, 'toy.mjs')).href);

      for (const reqPart of ['groupProp', 'formulaEq', 'pourTray', 'capacityJar']) {
        assert.ok(builtAssets.parts[reqPart], `assets.js missing required part ${reqPart}`);
        assert.deepEqual(builtAssets.anchors[reqPart], builtAssets.parts[reqPart].box, `anchor ${reqPart} must match declared part.box`);
      }
      assert.ok(builtAssets.anchors['groupProp:step'], 'assets.js must declare groupProp:step sub-key anchor');

      function resolveStrokePad(opts = {}) {
        const w = opts.w;
        if (w === 0) return 0;
        if (w === 'hero') return 3;
        if (w === 'mark') return 2;
        if (w === 'guide') return 1.25;
        const n = Number(w);
        return Number.isFinite(n) && n > 0 ? n / 2 : 1.5;
      }

      function interpolateNumStr(raw, numMap) {
        let out = String(raw ?? '').replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (full, kp, offset, whole) => {
          let cur = numMap;
          for (const seg of kp.split('.')) {
            if (cur == null || typeof cur !== 'object') return full;
            cur = cur[seg];
          }
          if (cur === undefined || cur === null) return full;
          const formatted = String(cur);
          const before = whole.slice(0, offset);
          if (/\\(?:focus\s*\{[^}]*\}|lv|frac|dfrac|tfrac|sqrt|text|mathrm|mathbf|ca|cb|cc|cd|mu)\s*$/.test(before)) {
            return `{${formatted}}`;
          }
          return formatted;
        });
        out = out.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (full, kp, offset, whole) => {
          const before = whole.slice(0, offset);
          if (/\\[A-Za-z]+\s*$/.test(before)) return full;
          let cur = numMap;
          for (const seg of kp.split('.')) {
            if (cur == null || typeof cur !== 'object') return full;
            cur = cur[seg];
          }
          return cur === undefined || cur === null ? full : String(cur);
        });
        return out;
      }

      function stripTexCommands(tex) {
        let s = String(tex ?? '');
        for (let i = 0; i < 4; i++) {
          const next = s.replace(/\\focus\s*\{[^}]*\}\s*\{([^{}]*)\}/g, '$1');
          if (next === s) break;
          s = next;
        }
        s = s.replace(/\\times\b/g, '×');
        s = s.replace(/\\[A-Za-z]+/g, '');
        return s.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
      }

      function createRecordingStage(inkObj, drawNumbers) {
        const records = [];
        const partCalls = [];
        let ox = 0;
        let oy = 0;
        const normalizeSpotKeys = (opts = {}) => {
          const out = [];
          const add = (val) => {
            if (val == null) return;
            if (Array.isArray(val)) {
              for (const item of val) add(item);
              return;
            }
            const s = String(val).trim();
            if (s && !out.includes(s)) out.push(s);
          };
          add(opts.spotKey);
          add(opts.focus);
          add(opts.spotKeys);
          return out;
        };
        const pushBox = (kind, minX, minY, maxX, maxY, opts = {}) => {
          records.push({
            kind,
            minX,
            minY,
            maxX,
            maxY,
            spotKey: opts.spotKey ?? opts.focus ?? null,
            spotKeys: normalizeSpotKeys(opts),
          });
        };
        const recordPts = (kind, pts, opts = {}) => {
          const pad = resolveStrokePad(opts);
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const pt of pts || []) {
            const x = ox + Number(pt[0]);
            const y = oy + Number(pt[1]);
            if (x - pad < minX) minX = x - pad;
            if (y - pad < minY) minY = y - pad;
            if (x + pad > maxX) maxX = x + pad;
            if (y + pad > maxY) maxY = y + pad;
          }
          if (Number.isFinite(minX)) pushBox(kind, minX, minY, maxX, maxY, opts);
        };
        const recS = {
          tw: (v, a = 0, b = 1) => (b > a ? Math.max(0, Math.min(1, (Number(v) - a) / (b - a))) : 1),
          mix: (a, b, t) => a + (b - a) * t,
          clamp: (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v),
          g(opts, fn) {
            const prevOx = ox;
            const prevOy = oy;
            ox += Number(opts?.x || 0);
            oy += Number(opts?.y || 0);
            try {
              return fn();
            } finally {
              ox = prevOx;
              oy = prevOy;
            }
          },
          part(name, x, y, size, params) {
            partCalls.push({ name, params });
            const fn = inkObj._parts[name];
            assert.equal(typeof fn, 'function', `unknown part ${name}`);
            recS.g({ x, y }, () => fn(recS, params || {}, size || 100));
          },
          path(pts, opts) { recordPts('path', pts, opts); },
          crayon(pts, opts) { recordPts('crayon', pts, { w: 0, ...(opts || {}) }); },
          poly(pts, opts) { recordPts('poly', pts, opts); },
          line(x0, y0, x1, y1, opts) { recordPts('line', [[x0, y0], [x1, y1]], opts); },
          rect(x, y, w, h, opts = {}) {
            const pad = resolveStrokePad(opts);
            const sx = ox + Number(x);
            const sy = oy + Number(y);
            pushBox('rect', sx - pad, sy - pad, sx + Number(w) + pad, sy + Number(h) + pad, opts);
          },
          circle(cx, cy, r, opts = {}) {
            const pad = resolveStrokePad(opts);
            const sx = ox + Number(cx);
            const sy = oy + Number(cy);
            const rr = Number(r) + pad;
            pushBox('circle', sx - rr, sy - rr, sx + rr, sy + rr, opts);
          },
          label(x, y, str, opts = {}) {
            const sz = Number(opts.size ?? 48);
            const txt = String(str ?? '');
            const w = Math.max(sz * 0.6, txt.length * sz * 0.62);
            const h = sz * 0.92;
            const anchor = opts.anchor || 'middle';
            const sx = ox + Number(x);
            const sy = oy + Number(y);
            const x0 = anchor === 'start' ? sx : (anchor === 'end' ? sx - w : sx - w * 0.5);
            pushBox('label', x0, sy - h * 0.5, x0 + w, sy + h * 0.5, opts);
          },
          math(x, y, tex, opts = {}) {
            const sz = Number(opts.size ?? 64);
            const visible = stripTexCommands(interpolateNumStr(tex, drawNumbers));
            const w = Math.max(sz, visible.length * sz * 0.56);
            const h = sz * 1.18;
            const anchor = opts.anchor || 'middle';
            const sx = ox + Number(x);
            const sy = oy + Number(y);
            const x0 = anchor === 'start' ? sx : (anchor === 'end' ? sx - w : sx - w * 0.5);
            const texFocusKeys = [...String(tex ?? '').matchAll(/\\focus\s*\{([^}]+)\}/g)].map((m) => m[1]);
            const mergedSpotKeys = [
              ...(Array.isArray(opts.spotKeys) ? opts.spotKeys : (opts.spotKeys ? [opts.spotKeys] : [])),
              ...texFocusKeys,
            ];
            pushBox('math', x0, sy - h * 0.5, x0 + w, sy + h * 0.5, { ...opts, spotKeys: mergedSpotKeys });
          },
        };
        return { recS, records, partCalls };
      }

      function recordPart(def, drawNumbers, speechP = 1) {
        const { recS, records, partCalls } = createRecordingStage(vmSandbox.Ink, drawNumbers);
        const pState = { effA: 1, a: 1, visible: true, enterP: 1, retireP: 0 };
        const drawCtx = {
          numbers: drawNumbers,
          speechP,
          beatP: speechP,
          spot: (key, opts) => ({ ...opts, spotKey: key, live: 1 }),
        };
        if (typeof def.draw === 'function') def.draw(recS, pState, drawCtx);
        if (def.label) recS.label(def.label.x, def.label.y, def.label.text, def.label);
        if (def.math) recS.math(def.math.x, def.math.y, def.math.tex, def.math);
        return { records, partCalls };
      }

      const stepPrimitives = [];
      const slot0Primitives = [];
      const drawnBoundsByPart = {};
      for (const [partId, def] of Object.entries(builtAssets.parts)) {
        let partMinX = Infinity;
        let partMinY = Infinity;
        let partMaxX = -Infinity;
        let partMaxY = -Infinity;
        let totalPrims = 0;

        for (const speechP of [0, 0.5, 1]) {
          const { records } = recordPart(def, numbers, speechP);
          if (partId === 'groupProp') {
            stepPrimitives.push(...records.filter((rec) => rec.spotKey === 'step'));
            slot0Primitives.push(...records.filter((rec) => rec.spotKey === 'slot0'));
          }

          totalPrims += records.length;
          for (const rec of records) {
            assert.ok(
              rec.minX >= def.box.x && rec.minY >= def.box.y
              && rec.maxX <= def.box.x + def.box.w && rec.maxY <= def.box.y + def.box.h,
              `part "${partId}" ${rec.kind} [${rec.minX.toFixed(1)}, ${rec.minY.toFixed(1)}, ${rec.maxX.toFixed(1)}, ${rec.maxY.toFixed(1)}] escaped box ${JSON.stringify(def.box)} at speechP=${speechP}`,
            );
            partMinX = Math.min(partMinX, rec.minX);
            partMinY = Math.min(partMinY, rec.minY);
            partMaxX = Math.max(partMaxX, rec.maxX);
            partMaxY = Math.max(partMaxY, rec.maxY);
          }
        }
        assert.ok(totalPrims > 0, `part "${partId}" must emit primitives`);
        drawnBoundsByPart[partId] = {
          x: partMinX,
          y: partMinY,
          w: partMaxX - partMinX,
          h: partMaxY - partMinY,
        };
      }

      // Assert groupProp:step sub-key anchor sits strictly inside groupProp.box
      const stepAnchor = builtAssets.anchors['groupProp:step'];
      const gpBox = builtAssets.parts.groupProp.box;
      assert.ok(
        stepAnchor.x > gpBox.x && stepAnchor.y > gpBox.y
        && stepAnchor.x + stepAnchor.w < gpBox.x + gpBox.w
        && stepAnchor.y + stepAnchor.h < gpBox.y + gpBox.h,
        'groupProp:step anchor must sit strictly inside groupProp.box',
      );

      // Assert co-visible s01.b parts do not overlap
      const s01bIds = ['formulaEq', 'pourTray', 'capacityJar'];
      for (let i = 0; i < s01bIds.length; i++) {
        for (let j = i + 1; j < s01bIds.length; j++) {
          const a = builtAssets.parts[s01bIds[i]].box;
          const b = builtAssets.parts[s01bIds[j]].box;
          const disjoint = (a.x + a.w <= b.x) || (b.x + b.w <= a.x) || (a.y + a.h <= b.y) || (b.y + b.h <= a.y);
          assert.equal(disjoint, true, `co-visible s01.b parts ${s01bIds[i]} and ${s01bIds[j]} must not overlap`);
        }
      }

      const epDoc = JSON.parse(epRaw);
      const tl = vmSandbox.Ink.video.compileTimeline(epDoc, null);
      const leanOps = tl.cameraOps.filter((op) => !op.isWide && op.shotVerb === 'lean');
      assert.equal(leanOps.length, 2, 'scaffold must compile 2 authored lean camera moves');

      const projectBox = (box, cam) => ({
        x0: cam.x + box.x * cam.scale,
        y0: cam.y + box.y * cam.scale,
        x1: cam.x + (box.x + box.w) * cam.scale,
        y1: cam.y + (box.y + box.h) * cam.scale,
      });

      const s01aLeanOp = leanOps.find((op) => op.to?.target === 'groupProp:step');
      assert.ok(s01aLeanOp, 'missing cameraOp targeting groupProp:step');
      const zStep = vmSandbox.Ink.video.checkNoopZoom(stepAnchor, s01aLeanOp.to);
      assert.equal(zStep.ok, true, `groupProp:step failed checkNoopZoom: scale=${zStep.scale}`);
      assert.ok(zStep.scale >= 1.15, `groupProp:step zoom ${zStep.scale} < 1.15`);
      assert.ok(vmSandbox.Ink.video.checkNoopZoom(stepAnchor).scale >= 1.15);
      const camStep = vmSandbox.Ink.cue.cameraForBox(stepAnchor, s01aLeanOp.to);
      const projStep = projectBox(stepAnchor, camStep);
      assert.ok(
        projStep.x0 >= 0 && projStep.y0 >= 0 && projStep.x1 <= 1920 && projStep.y1 <= 1080,
        `projected groupProp:step ${JSON.stringify(projStep)} clipped outside 1920x1080`,
      );
      assert.ok(stepPrimitives.some((rec) => rec.kind === 'label'), 'step focus must include its label');
      assert.ok(slot0Primitives.length > 0, 'slot0 focus must include slot 0 primitives');
      for (const count of [2, 8]) {
        const { records } = recordPart(builtAssets.parts.groupProp, compute({ count, step: 6 }));
        stepPrimitives.push(...records.filter((rec) => rec.spotKey === 'step'));
        slot0Primitives.push(...records.filter((rec) => rec.spotKey === 'slot0'));
      }
      for (const [tag, list] of [['slot0', slot0Primitives], ['step', stepPrimitives]]) {
        for (const rec of list) {
          assert.ok(
            rec.minX > stepAnchor.x && rec.minY > stepAnchor.y
            && rec.maxX < stepAnchor.x + stepAnchor.w && rec.maxY < stepAnchor.y + stepAnchor.h,
            `${tag}-focused ${rec.kind} ${JSON.stringify(rec)} escaped anchor ${JSON.stringify(stepAnchor)}`,
          );
        }
      }
      const stepMinX = Math.min(...stepPrimitives.map((rec) => rec.minX));
      const stepMinY = Math.min(...stepPrimitives.map((rec) => rec.minY));
      const projectedFocus = projectBox({
        x: stepMinX,
        y: stepMinY,
        w: Math.max(...stepPrimitives.map((rec) => rec.maxX)) - stepMinX,
        h: Math.max(...stepPrimitives.map((rec) => rec.maxY)) - stepMinY,
      }, camStep);
      assert.ok(
        projectedFocus.x0 > 0 && projectedFocus.y0 > 0 && projectedFocus.x1 < 1920 && projectedFocus.y1 < 1080,
        `projected step focus ${JSON.stringify(projectedFocus)} clipped at the stage edge`,
      );

      let previousLevel = 0;
      for (const [count, step, total, expectedLevel] of [
        [6, 1, 6, 0.125],
        [6, 4, 24, 0.5],
        [6, 6, 36, 0.75],
        [8, 6, 48, 0.95],
      ]) {
        const result = compute({ count, step });
        assert.deepEqual(result.input, { count, step, offset: 2 });
        assert.equal(result.calc.total, total);
        for (const id of ['groupProp', 'pourTray']) {
          const { records } = recordPart(builtAssets.parts[id], result);
          const slots = records.filter((rec) => rec.kind === 'crayon');
          assert.equal(slots.length, count, `${id} should draw ${count} slots`);
          if (id === 'groupProp') {
            assert.equal(slots[0].spotKey, 'slot0', 'groupProp slot 0 should use focus key slot0');
            assert.ok(slots.slice(1).every((rec) => rec.spotKey === 'units'), 'groupProp slots > 0 should use focus key units');
            const focused = records.filter((rec) => rec.spotKey === 'step');
            assert.equal(focused.filter((rec) => rec.kind === 'label').length, 1);
            assert.equal(focused.filter((rec) => rec.kind === 'path').length, step + 2, 'step focus should include the three bracket strokes and first-slot dividers');
          }
          for (const [i, slot] of slots.entries()) {
            const dividers = records.filter((rec) => rec.kind === 'path'
              && rec.minX > slot.minX && rec.minY > slot.minY
              && rec.maxX < slot.maxX && rec.maxY < slot.maxY);
            assert.equal(dividers.length, step - 1, `${id} slot ${i} at step=${step}`);
            const key = id === 'pourTray' ? 'k' : (i === 0 ? 'step' : 'units');
            assert.ok(dividers.every((rec) => rec.spotKey === key), `${id} slot ${i} should use focus key ${key}`);
          }
        }
        const { partCalls } = recordPart(builtAssets.parts.capacityJar, result);
        assert.equal(partCalls.length, 1);
        const [{ name, params: { level } }] = partCalls;
        assert.equal(name, 'jar');
        assert.equal(level, expectedLevel, `jar level at total=${total}`);
        assert.ok(level > previousLevel, `jar level must increase at total=${total}`);
        previousLevel = level;
      }
      assert.deepEqual(epDoc.class.knobs.map(({ id, min, max, step, value }) => ({ id, min, max, step, value })), [
        { id: 'count', min: 2, max: 8, step: 1, value: 6 },
        { id: 'step', min: 1, max: 6, step: 1, value: 4 },
      ]);
      assert.deepEqual(compute({ count: 12, step: 12 }).input, { count: 8, step: 6, offset: 2 });

      const s01bLeanOp = leanOps.find((op) => op.to?.target === 'formulaEq');
      assert.ok(s01bLeanOp, 'missing cameraOp targeting formulaEq');
      const eqBox = builtAssets.parts.formulaEq.box;
      const zEq = vmSandbox.Ink.video.checkNoopZoom(eqBox, s01bLeanOp.to);
      assert.equal(zEq.ok, true, `formulaEq failed checkNoopZoom: scale=${zEq.scale}`);
      assert.ok(zEq.scale >= 1.08 && zEq.scale >= 1.15 && zEq.scale >= 1.25, `formulaEq zoom ${zEq.scale} < 1.25`);
      const camEq = vmSandbox.Ink.cue.cameraForBox(eqBox, s01bLeanOp.to);
      for (const [labelName, targetRect] of [
        ['formulaEq.box', eqBox],
        ['formulaEq.drawnBounds', drawnBoundsByPart.formulaEq],
      ]) {
        const proj = projectBox(targetRect, camEq);
        assert.ok(
          proj.x0 >= 0 && proj.y0 >= 0 && proj.x1 <= 1920 && proj.y1 <= 1080,
          `projected ${labelName} ${JSON.stringify(proj)} clipped outside 1920x1080`,
        );
      }

      const litPrimitivesForTargets = (focusTargets, recordsByPart) => {
        const out = [];
        for (const rawTarget of focusTargets) {
          const col = rawTarget.indexOf(':');
          const partId = col > 0 ? rawTarget.slice(0, col) : rawTarget;
          const subKey = col > 0 ? rawTarget.slice(col + 1) : null;
          const partRecs = recordsByPart[partId] || [];
          const matched = subKey ? partRecs.filter((rec) => rec.spotKeys.includes(subKey)) : partRecs;
          assert.ok(matched.length > 0, `focus target "${rawTarget}" must match at least one recorded primitive`);
          for (const rec of matched) out.push({ target: rawTarget, partId, rec });
        }
        return out;
      };

      const paramSamples = [
        ['default', numbers],
        ['count2-step6', compute({ count: 2, step: 6 })],
        ['count8-step6', compute({ count: 8, step: 6 })],
      ];
      const recordedScenes = [];
      for (const [label, numSet] of paramSamples) {
        for (const speechP of [0, 0.5, 1]) {
          const recordsByPart = {};
          for (const [partId, def] of Object.entries(builtAssets.parts)) {
            recordsByPart[partId] = recordPart(def, numSet, speechP).records;
          }
          recordedScenes.push({ label, speechP, recordsByPart });
        }
      }

      const allSubCues = epDoc.scenes[0].beats.flatMap((beat) => (beat.subCues || []).map((sc, scIdx) => ({
        beatId: beat.id,
        scIdx,
        sc,
      })));
      assert.equal(tl.shotOps.length, allSubCues.length, 'compiled shotOps must match authored subCues');

      const clipViolations = [];
      const worstByKey = new Map();
      let checkedLitFrames = 0;
      const frameSteps = Math.ceil(tl.dur * 30);
      for (let i = 0; i <= frameSteps; i++) {
        const t = Math.min(tl.dur, i / 30);
        const frame = vmSandbox.Ink.video.evaluateFrame(tl, t, builtAssets, false, numbers);
        const activeEntries = Object.entries(frame.focusWeights || {}).filter(([, w]) => w > 0.05);
        if (activeEntries.length === 0) continue;
        checkedLitFrames++;
        const activeTargets = activeEntries.map(([target]) => target);
        const weightByTarget = new Map(activeEntries);
        for (const { label, speechP, recordsByPart } of recordedScenes) {
          for (const { target, partId, rec } of litPrimitivesForTargets(activeTargets, recordsByPart)) {
            const pState = frame.partStates?.[partId];
            const dx = pState?.dx || 0;
            const dy = pState?.dy || 0;
            const corners = [
              [rec.minX + dx, rec.minY + dy],
              [rec.maxX + dx, rec.minY + dy],
              [rec.minX + dx, rec.maxY + dy],
              [rec.maxX + dx, rec.maxY + dy],
            ];
            let maxOvershoot = 0;
            let worstCorner = null;
            for (const [cx, cy] of corners) {
              const px = frame.cam.x + cx * frame.cam.scale;
              const py = frame.cam.y + cy * frame.cam.scale;
              if (px < 0 || py < 0 || px > 1920 || py > 1080) {
                const ov = Math.max(-px, -py, px - 1920, py - 1080);
                if (ov > maxOvershoot) {
                  maxOvershoot = ov;
                  worstCorner = [px, py];
                }
              }
            }
            if (worstCorner) {
              const key = `${target}|${label}|${speechP}|${rec.kind}`;
              const prev = worstByKey.get(key);
              if (!prev || maxOvershoot > prev.maxOvershoot) {
                const w = weightByTarget.get(target) || 0;
                worstByKey.set(key, {
                  maxOvershoot,
                  msg: `t=${t.toFixed(3)}s focus=${target} (w=${w.toFixed(2)}) [${label}, speechP=${speechP}] ${rec.kind} corner=[${worstCorner[0].toFixed(1)}, ${worstCorner[1].toFixed(1)}] overshoot=${maxOvershoot.toFixed(1)}px at scale=${frame.cam.scale.toFixed(3)}x`,
                });
              }
            }
          }
        }
      }
      assert.ok(checkedLitFrames > 0, 'evaluateFrame 1/30s sampling must observe lit frames');
      for (const { msg } of worstByKey.values()) clipViolations.push(msg);
      assert.deepEqual(
        clipViolations,
        [],
        `all 1/30s interpolated lit/fading primitives must keep all 4 corners strictly inside [0, 1920] x [0, 1080]:\n${clipViolations.join('\n')}`,
      );
      assert.equal(epDoc.audio.rate, 0.87);
      assert.equal(epDoc.audio.pointPauseSec, undefined);
      const b0 = epDoc.scenes[0].beats[0];
      const b1 = epDoc.scenes[0].beats[1];
      assert.deepEqual(b0.holds, { leadSec: 0.3, postSec: 1.5 });
      assert.deepEqual(b1.holds, { leadSec: 0.3, postSec: part >= 2 ? 4.5 : 1.7 });
      assert.ok(b0.narration.includes('[pause 0.7]') && b0.narration.includes('[pause point]'));
      assert.ok(b1.narration.includes('[pause 0.7]') && b1.narration.includes('[pause point]'));
      assert.deepEqual(b0.subCues.map((s) => s.shot?.verb), ['center', 'lean', 'walk', 'back']);
      assert.equal(b0.subCues[0].shot.target, 'groupProp');
      assert.equal(b0.subCues[0].shot.focus, undefined);
      assert.equal(b0.subCues[1].shot.frame, 'groupProp:step');
      assert.equal(b0.subCues[1].shot.focus, 'groupProp:slot0');
      assert.equal(b0.subCues[2].shot.focus, 'groupProp:step');
      assert.deepEqual(b0.subCues[3].shot, { verb: 'back' });
      assert.deepEqual(b1.subCues.map((s) => s.shot?.verb), ['cut', 'lean', 'walk', 'walk', 'back']);
      assert.deepEqual(b1.subCues[0].shot.to, ['formulaEq', 'pourTray', 'capacityJar']);
      assert.equal(b1.subCues[1].shot.target, 'formulaEq:n');
      assert.equal(b1.subCues[1].shot.frame, 'formulaEq');
      assert.equal(b1.subCues[2].shot.focus, 'formulaEq:k');
      assert.equal(b1.subCues[3].shot.focus, 'formulaEq:out');
      assert.deepEqual(b1.subCues[4].shot, { verb: 'back', twins: [] });
      assert.equal(epRaw.toLowerCase().includes('each block'), false, 'episode.json must not reference legacy "each block"');
      assert.ok(epDoc.class.moves[0].say.includes('each tray slot'));
      assert.ok(epDoc.class.moves[0].formulaOrigin.title.includes('each tray slot'));
      assert.ok(epDoc.class.moves[0].formulaOrigin.body.includes('individual slot height'));
      for (const beat of [b0, b1]) {
        assert.equal(/:\s*\[pause/i.test(beat.narration) || /:\s*$/.test(beat.narration), false, 'narration must not use choppy colon fragments');
        assert.equal(/\bright\?/i.test(beat.narration), false, 'narration must not use "right?"');
        for (const sc of beat.subCues) {
          assert.equal(sc.release === true || sc.shot?.release === true, false, 'starter subCues must not emit release:true');
          const rawFocus = sc.focus ?? sc.shot?.focus ?? sc.shot?.target;
          if (rawFocus != null && !sc.shot?.to) {
            const count = Array.isArray(rawFocus) ? rawFocus.length : 1;
            assert.ok(count <= 1, `subCue must focus <= 1 undeclared target, got ${JSON.stringify(rawFocus)}`);
          }
        }
      }

      const staticRes = lintVideoEpisode(epDir, { draft: true });
      assert.equal(staticRes.ok, true, `part ${part} static lint failed: ${JSON.stringify(staticRes.fails)}`);
      assert.equal(staticRes.warns.length, 0, `part ${part} static lint warns: ${JSON.stringify(staticRes.warns)}`);

      await narrateVideoEpisode(epDir, {
        offline: true,
        synth: async (text) => {
          const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
          const durSec = Math.max(0.35, (words / 135) * 60);
          const samples = new Int16Array(Math.max(1, Math.round(durSec * 24000)));
          return { wavBuf: encodeWav(samples, 24000), durSec };
        },
      });
      const voicedRes = lintVideoEpisode(epDir, { draft: false });
      assert.equal(voicedRes.ok, true, `part ${part} voiced static lint failed: ${JSON.stringify(voicedRes.fails)}`);
      assert.equal(voicedRes.warns.length, 0, `part ${part} voiced static lint warns: ${JSON.stringify(voicedRes.warns)}`);
    }
  });

  test('verifyVideoEpisode and video lint --visual check the scaffold in Chrome', async () => {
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
    assert.equal(vr1.visual.warns.length, 0, `visual warns: ${JSON.stringify(vr1.visual?.warns)}`);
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

describe('Phase 0a --point-pause CLI wiring, validation, and stage HTML forwarding', () => {
  test('ink video narrate --point-pause 2.0 splices [pause point], updates cues.json, cleans captions, and rejects invalid values', async () => {
    const epDir = path.join(TMP, 'point-pause-cli-ep');
    initVideoEpisode('point-pause-demo', { out: epDir });
    const epPath = path.join(epDir, 'episode.json');
    const epDoc = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    epDoc.scenes[0].beats[0].narration = 'Notice the first block [pause point] before moving to the next group.';
    epDoc.scenes[0].beats[1].narration = 'Combined groups [pause point] equal {calc.total} in total.';
    fs.writeFileSync(epPath, JSON.stringify(epDoc, null, 2), 'utf8');

    const binPath = path.join(ROOT, 'bin', 'ink');
    const cliRun = cp.spawnSync(binPath, [
      'video', 'narrate', epDir, '--engine', 'espeak', '--offline', '--point-pause', '2.0',
    ], {
      cwd: ROOT,
      encoding: 'utf8',
      env: {
        ...process.env,
        INKPRESS_STATE_DIR: path.join(TMP, 'state'),
        INKPRESS_PROFILE: path.join(TMP, 'profile.json'),
      },
    });
    assert.equal(cliRun.status, 0, `ink video narrate failed: ${cliRun.stdout} ${cliRun.stderr}`);

    const cuesPath = path.join(epDir, 'narration', 'cues.json');
    const cues = JSON.parse(fs.readFileSync(cuesPath, 'utf8'));
    assert.equal(cues.pointPauseSec, 2);
    assert.equal(cues.beats['s01.a'].pauses.length, 1);
    assert.equal(cues.beats['s01.a'].pauses[0].pauseKind, 'point');
    assert.equal(cues.beats['s01.a'].pauses[0].sec, 2);
    assert.equal(cues.beats['s01.b'].pauses[0].pauseKind, 'point');
    assert.equal(cues.beats['s01.b'].pauses[0].sec, 2);

    const clipPath = path.join(epDir, 'narration', 'clips', 's01.a.wav');
    const clipWav = readWav(clipPath);
    const pStart = Math.round(cues.beats['s01.a'].pauses[0].beatStartSec * clipWav.sampleRate);
    const pEnd = Math.round(cues.beats['s01.a'].pauses[0].beatEndSec * clipWav.sampleRate);
    assert.equal(pEnd - pStart, Math.round(2.0 * clipWav.sampleRate));
    for (let i = pStart; i < pEnd; i++) {
      assert.equal(clipWav.samples[i], 0, `expected zero silence sample at ${i}`);
    }

    const vtt = fs.readFileSync(path.join(epDir, 'out', 'captions.vtt'), 'utf8');
    assert.equal(vtt.includes('[pause'), false);
    assert.equal(vtt.includes('point]'), false);
    assert.ok(vtt.includes('Notice the first block before moving to the next group.'));

    // Usage help includes [--point-pause SEC]
    const logs = [];
    const origLog = console.log;
    console.log = (...args) => logs.push(args.join(' '));
    try {
      const helpCode = await runVideo(['--help']);
      assert.equal(helpCode, 0);
      assert.match(logs.join('\n'), /--point-pause SEC/);
    } finally {
      console.log = origLog;
    }

    // Invalid --point-pause rejections
    for (const badVal of ['0', '-1.5', 'abc', 'NaN']) {
      await assert.rejects(
        () => narrateVideoEpisode(epDir, { engine: 'espeak', offline: true, pointPauseSec: badVal }),
        /Invalid --point-pause/,
      );
    }

    const errLogs = [];
    const origErrLog = console.log;
    console.log = (...args) => errLogs.push(args.join(' '));
    let badCliCode;
    try {
      badCliCode = await runVideo(['narrate', epDir, '--point-pause', 'abc', '--json']);
    } finally {
      console.log = origErrLog;
    }
    assert.equal(badCliCode, 1);
    const errPayload = JSON.parse(errLogs.join('\n'));
    assert.equal(errPayload.ok, false);
    assert.match(errPayload.error, /Invalid --point-pause/);

    // buildVideoStageHtml forwards pointPauseSec from cues and explicit option into Ink.video.register
    const assetsSrc = fs.readFileSync(path.join(epDir, 'assets.js'), 'utf8');
    const numbers = JSON.parse(fs.readFileSync(path.join(epDir, 'numbers.json'), 'utf8'));
    const htmlFromCues = buildVideoStageHtml({ episode: epDoc, assetsSrc, cues, numbers });
    assert.match(htmlFromCues, /var POINT_PAUSE_SEC = 2;/);
    assert.match(htmlFromCues, /regOpts\.pointPauseSec = POINT_PAUSE_SEC/);

    const htmlExplicit = buildVideoStageHtml({ episode: epDoc, assetsSrc, cues, numbers, pointPauseSec: 2.75 });
    assert.match(htmlExplicit, /var POINT_PAUSE_SEC = 2\.75;/);
  });
});

function createMultiSceneSubsetFixture() {
  const assetsSrc = `(function (global) {
  'use strict';
  function createAssets() {
    var mkBox = function (x, y, w, h) { return { x: x, y: y, w: w, h: h }; };
    var mkFig = function (id, x, y, w, h, label, extra) {
      return Object.assign({
        kind: 'figure',
        box: mkBox(x, y, w, h),
        draw: function (S, pState) {
          S.plotBox(x, y, w, h, { seed: 4 });
          S.label(x + w * 0.5, y + h * 0.5, label, {
            size: 40, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
          });
        },
      }, extra || {});
    };
    return {
      order: ['bgMark', 'banner', 'partA', 'partRetireInS01', 'partCarry', 'partDockCarry', 'partB', 'partC'],
      anchors: {
        bgMark: mkBox(140, 120, 220, 90),
        banner: mkBox(140, 230, 320, 90),
        partA: mkBox(500, 180, 560, 360),
        partRetireInS01: mkBox(1120, 180, 520, 360),
        partCarry: mkBox(500, 580, 560, 320),
        partDockCarry: mkBox(1120, 580, 420, 260),
        partB: mkBox(360, 220, 1180, 580),
        partC: mkBox(420, 240, 1080, 540),
      },
      parts: {
        bgMark: mkFig('bgMark', 140, 120, 220, 90, 'Static BG'),
        banner: mkFig('banner', 140, 230, 320, 90, 'Init Banner', { initiallyVisible: true }),
        partA: mkFig('partA', 500, 180, 560, 360, 'Part A'),
        partRetireInS01: mkFig('partRetireInS01', 1120, 180, 520, 360, 'Retire S01'),
        partCarry: mkFig('partCarry', 500, 580, 560, 320, 'Carry S01->S02'),
        partDockCarry: mkFig('partDockCarry', 1120, 580, 420, 260, 'Dock Carry'),
        partB: mkFig('partB', 360, 220, 1180, 580, 'Part B (S02)'),
        partC: mkFig('partC', 420, 240, 1080, 540, 'Part C (S03)'),
      },
    };
  }
  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;

  const episode = {
    meta: {
      id: 'subset-visibility-ep',
      title: 'Multi-scene subset isolation fixture',
      part: 1,
      shape: 'build-by-hand',
      style: 'build-and-break',
    },
    scenes: [
      {
        id: 's01',
        title: 'Scene one',
        layout: 'solo',
        initialParts: ['partA', 'partRetireInS01', 'partCarry'],
        beats: [
          {
            id: 's01.a',
            narration: 'Inspect part A first.',
            shows: [{ claim: 'partA shown', target: 'partA', at: 'start' }],
            subCues: [{ at: 'start', dockChip: [{ id: 'partDockCarry', corner: 'tr' }] }],
            holds: { leadSec: 0, postSec: 1.4 },
          },
          {
            id: 's01.b',
            narration: 'Retire temporary part cleanly.',
            shows: [{ claim: 'partA stays visible', target: 'partA', at: 'start' }],
            subCues: [{ at: 'start', retire: ['partRetireInS01'] }],
            holds: { leadSec: 0, postSec: 1.4 },
          },
        ],
      },
      {
        id: 's02',
        title: 'Scene two',
        layout: 'solo',
        beats: [
          {
            id: 's02.a',
            narration: 'Cut to part B cleanly.',
            shows: [{ claim: 'partB shown', target: 'partB', at: 'start' }],
            subCues: [
              { at: 'start', shot: { verb: 'cut', to: ['partB'] } },
              { at: 'start', retire: ['banner'] },
            ],
            holds: { leadSec: 0, postSec: 1.6 },
          },
        ],
      },
      {
        id: 's03',
        title: 'Scene three',
        layout: 'solo',
        beats: [
          {
            id: 's03.a',
            narration: 'Reveal part C in final scene.',
            shows: [{ claim: 'partC shown', target: 'partC', at: 'start' }],
            subCues: [{ at: 'start', reveal: ['partC'] }],
            holds: { leadSec: 0, postSec: 1.4 },
          },
        ],
      },
    ],
  };

  const cues = {
    schemaVersion: 1,
    scenes: {
      s01: { sceneId: 's01', startSec: 0, endSec: 2.8, durSec: 2.8 },
      s02: { sceneId: 's02', startSec: 2.8, endSec: 4.4, durSec: 1.6 },
      s03: { sceneId: 's03', startSec: 4.4, endSec: 5.8, durSec: 1.4 },
    },
    beats: {
      's01.a': { beatId: 's01.a', sceneId: 's01', durSec: 1.4, leadSec: 0, holdSec: 1.4, clauses: [{ index: 0, text: 'Inspect part A first.', beatStartSec: 0, beatEndSec: 0.7 }], pauses: [] },
      's01.b': { beatId: 's01.b', sceneId: 's01', durSec: 1.4, leadSec: 0, holdSec: 1.4, clauses: [{ index: 0, text: 'Retire temporary part cleanly.', beatStartSec: 0, beatEndSec: 0.7 }], pauses: [] },
      's02.a': { beatId: 's02.a', sceneId: 's02', durSec: 1.6, leadSec: 0, holdSec: 1.6, clauses: [{ index: 0, text: 'Cut to part B cleanly.', beatStartSec: 0, beatEndSec: 0.8 }], pauses: [] },
      's03.a': { beatId: 's03.a', sceneId: 's03', durSec: 1.4, leadSec: 0, holdSec: 1.4, clauses: [{ index: 0, text: 'Reveal part C in final scene.', beatStartSec: 0, beatEndSec: 0.7 }], pauses: [] },
    },
  };

  return { episode, assetsSrc, cues, numbers: {} };
}

describe('Phase 2 Bug 1: native stage scene-range culling (--first N, --scene, ?only=, ?scenes=)', () => {
  const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

  function loadStageVm(assetsSrc) {
    const ctx = vm.createContext({ Ink: {}, console: { warn() {}, log() {}, error() {} } });
    ctx.globalThis = ctx;
    ctx.window = ctx;
    vm.runInContext(fs.readFileSync(path.join(ROOT_DIR, 'engine', 'video-stage.js'), 'utf8'), ctx, {
      filename: 'engine/video-stage.js',
    });
    vm.runInContext(assetsSrc, ctx, { filename: 'assets.js' });
    return ctx;
  }

  function assertPartStatesMatch(actualFrame, expectedFrame, partIds, label) {
    assert.ok(Math.abs(actualFrame.globalT - expectedFrame.globalT) < 1e-9, `${label} globalT: ${actualFrame.globalT} != ${expectedFrame.globalT}`);
    assert.equal(actualFrame.sceneId, expectedFrame.sceneId, `${label} sceneId`);
    for (const pid of partIds) {
      const a = actualFrame.partStates[pid];
      const e = expectedFrame.partStates[pid];
      assert.ok(a && e, `${label} missing partState for ${pid}`);
      for (const field of ['visible', 'retired', 'docked', 'centered', 'state']) {
        assert.equal(a[field], e[field], `${label} ${pid}.${field}`);
      }
      for (const numField of ['a', 'effA', 'dx', 'dy']) {
        assert.ok(
          Math.abs((a[numField] || 0) - (e[numField] || 0)) < 1e-6,
          `${label} ${pid}.${numField}: ${a[numField]} != ${e[numField]}`,
        );
      }
    }
  }

  test('Ink.video.compileTimeline / applySceneRange project exact state across --first, --scene, non-contiguous [s01, s03], and crossing-cut retires', () => {
    const fx = createMultiSceneSubsetFixture();
    const ctx = loadStageVm(fx.assetsSrc);
    const assets = ctx.__INK_VIDEO_ASSETS();
    const partIds = assets.order;

    const fullTl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues);
    assert.equal(fullTl.sceneRange, null);
    assert.equal(fullTl.sceneRanges.length, 3);
    const s01Range = fullTl.sceneRanges[0];
    const s02Range = fullTl.sceneRanges[1];
    const s03Range = fullTl.sceneRanges[2];
    const rangeDur = (r) => r.end - r.start;

    // --first 1
    const first1Tl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues, { sceneRange: { first: 1 } });
    assert.ok(Math.abs(first1Tl.dur - rangeDur(s01Range)) < 1e-9);
    for (const sampleT of [0, 0.2, 0.7, 1.4, 2.0, rangeDur(s01Range) - (1 / 30)]) {
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, sampleT, assets, false, fx.numbers);
      const subFr = ctx.Ink.video.evaluateFrame(first1Tl, sampleT, assets, false, fx.numbers);
      assertPartStatesMatch(subFr, fullFr, partIds, `--first 1 t=${sampleT}`);
      assert.equal(subFr.partStates.partB.visible, false);
      assert.equal(subFr.partStates.partC.visible, false);
    }
    const first1EndFr = ctx.Ink.video.evaluateFrame(first1Tl, rangeDur(s01Range), assets, false, fx.numbers);
    assert.equal(first1EndFr.sceneId, 's01');
    assert.equal(first1EndFr.partStates.partB.visible, false);
    assert.equal(first1EndFr.partStates.partC.visible, false);

    // --scene s02 (carried-in state + retired-before state from full timeline)
    const s02Tl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues, { sceneId: 's02' });
    assert.ok(Math.abs(s02Tl.dur - rangeDur(s02Range)) < 1e-9);
    for (const localT of [0, 0.05, 0.3, 0.8, 1.2]) {
      const globalT = s02Range.start + localT;
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, globalT, assets, false, fx.numbers);
      const subFr = ctx.Ink.video.evaluateFrame(s02Tl, localT, assets, false, fx.numbers);
      assertPartStatesMatch(subFr, fullFr, partIds, `--scene s02 localT=${localT}`);
      assert.equal(subFr.partStates.partC.visible, false);
      assert.equal(subFr.partStates.partRetireInS01.retired, fullFr.partStates.partRetireInS01.retired);
    }

    // Non-contiguous ['s01', 's03']
    const nc13Tl = ctx.Ink.video.applySceneRange(fullTl, ['s01', 's03']);
    assert.ok(Math.abs(nc13Tl.dur - (rangeDur(s01Range) + rangeDur(s03Range))) < 1e-9);
    for (const localT of [0.3, 1.6]) {
      const subFr = ctx.Ink.video.evaluateFrame(nc13Tl, localT, assets, false, fx.numbers);
      assertPartStatesMatch(
        subFr,
        ctx.Ink.video.evaluateFrame(fullTl, localT, assets, false, fx.numbers),
        partIds,
        `[s01, s03] in s01 localT=${localT}`,
      );
      assert.equal(subFr.partStates.partB.visible, false, 's01 must hide s02 partB');
      assert.equal(subFr.partStates.partC.visible, false, 's01 must hide s03 partC');
    }
    for (const offset of [0.05, 0.5, 1.0]) {
      const localT = rangeDur(s01Range) + offset;
      const globalT = s03Range.start + offset;
      const subFr = ctx.Ink.video.evaluateFrame(nc13Tl, localT, assets, false, fx.numbers);
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, globalT, assets, false, fx.numbers);
      assertPartStatesMatch(subFr, fullFr, partIds, `[s01, s03] in s03 offset=${offset}`);
      assert.equal(subFr.partStates.partB.visible, true, '[s01, s03] carries s02 partB at full timeline s03');
      assert.equal(subFr.partStates.banner.visible, false, '[s01, s03] respects s02 banner retirement');
      assert.equal(subFr.partStates.banner.retired, true);
      assert.equal(subFr.partStates.partC.visible, true);
    }

    // Crossing-cut transition across scene boundary (partA enters s01, retires over 0.4s starting at s02 start)
    const crossEp = structuredClone(fx.episode);
    crossEp.scenes[1].beats[0].subCues.push({ at: 'start', retire: ['partA'], dur: 0.4 });
    const crossFull = ctx.Ink.video.compileTimeline(crossEp, fx.cues);
    const crossS02 = ctx.Ink.video.applySceneRange(crossFull, 's02');
    const crossNc = ctx.Ink.video.applySceneRange(crossFull, ['s01', 's03']);
    const crossS02Start = crossFull.sceneRanges[1].start;
    for (const off of [0.0, 0.1, 0.25, 0.5]) {
      assertPartStatesMatch(
        ctx.Ink.video.evaluateFrame(crossS02, off, assets, false, fx.numbers),
        ctx.Ink.video.evaluateFrame(crossFull, crossS02Start + off, assets, false, fx.numbers),
        partIds,
        `crossing-cut s02 off=${off}`,
      );
    }
    const crossS03Start = crossFull.sceneRanges[2].start;
    assertPartStatesMatch(
      ctx.Ink.video.evaluateFrame(crossNc, rangeDur(crossFull.sceneRanges[0]) + 0.1, assets, false, fx.numbers),
      ctx.Ink.video.evaluateFrame(crossFull, crossS03Start + 0.1, assets, false, fx.numbers),
      partIds,
      'crossing-cut [s01, s03] carries s02 retirement cleanly',
    );
  });

  test('per-scene initiallyVisible stays strictly scoped across --first 2, [s01, s03], and [s01, s03, s04] in VM', () => {
    const fx = createMultiSceneSubsetFixture();
    const assetsSrc = fx.assetsSrc.replace(', { initiallyVisible: true }', '');
    const ep4 = structuredClone(fx.episode);
    ep4.scenes[1].initialParts = ['banner'];
    ep4.scenes[1].beats[0].subCues = ep4.scenes[1].beats[0].subCues.filter((sc) => !(sc.retire && sc.retire.includes('banner')));
    ep4.scenes[2].beats[0].subCues.push({ at: 'start', retire: ['banner'] });
    ep4.scenes.push({
      id: 's04',
      initialParts: ['banner'],
      beats: [{ id: 's04.a', narration: 'Scene four.', shows: [{ claim: 'partA shown', target: 'partA', at: 'start' }], holds: { leadSec: 0, postSec: 1.2 } }],
    });
    const ctx = loadStageVm(assetsSrc);
    const assets = ctx.__INK_VIDEO_ASSETS();
    const fullTl = ctx.Ink.video.compileTimeline(ep4, {});
    const s01Range = fullTl.sceneRanges[0];
    const s02Range = fullTl.sceneRanges[1];
    const s03Range = fullTl.sceneRanges[2];
    const s04Range = fullTl.sceneRanges[3];
    const rangeDur = (r) => r.end - r.start;

    const first2Tl = ctx.Ink.video.applySceneRange(fullTl, { first: 2 });
    assert.equal(ctx.Ink.video.evaluateFrame(first2Tl, 0.2, assets, false, {}).partStates.banner.visible, false);
    assert.equal(ctx.Ink.video.evaluateFrame(first2Tl, rangeDur(s01Range) + 0.2, assets, false, {}).partStates.banner.visible, true);

    const nc13Tl = ctx.Ink.video.applySceneRange(fullTl, ['s01', 's03']);
    assert.equal(ctx.Ink.video.evaluateFrame(nc13Tl, 0.2, assets, false, {}).partStates.banner.visible, false);
    assert.equal(ctx.Ink.video.evaluateFrame(nc13Tl, rangeDur(s01Range) + 0.8, assets, false, {}).partStates.banner.visible, false);

    const nc134Tl = ctx.Ink.video.applySceneRange(fullTl, ['s01', 's03', 's04']);
    assert.equal(ctx.Ink.video.evaluateFrame(nc134Tl, 0.2, assets, false, {}).partStates.banner.visible, false);
    assert.equal(ctx.Ink.video.evaluateFrame(nc134Tl, rangeDur(s01Range) + 0.8, assets, false, {}).partStates.banner.visible, false);
    const localS04 = rangeDur(s01Range) + rangeDur(s03Range) + 0.2;
    assert.equal(ctx.Ink.video.evaluateFrame(nc134Tl, localS04, assets, false, {}).partStates.banner.visible, true);
    assertPartStatesMatch(
      ctx.Ink.video.evaluateFrame(nc134Tl, localS04, assets, false, {}),
      ctx.Ink.video.evaluateFrame(fullTl, s04Range.start + 0.2, assets, false, {}),
      assets.order,
      '[s01, s03, s04] s04 per-scene initialParts',
    );
    assert.ok(rangeDur(s02Range) > 0);
  });

  test('real headless Chrome: native scene-range culling via buildVideoStageHtml, ?only= / ?scenes=, stageCloudRenderDir, and buildVideoClip --first 1', async () => {
    const fx = createMultiSceneSubsetFixture();
    const workDir = path.join(TMP, 'native-subset-chrome');
    fs.mkdirSync(workDir, { recursive: true });

    const stageFullPath = path.join(workDir, 'stage-full.html');
    const stageFirst1Path = path.join(workDir, 'stage-first1.html');
    const stageScene2Path = path.join(workDir, 'stage-scene2.html');
    const stageNc13Path = path.join(workDir, 'stage-nc13.html');

    const fullHtml = buildVideoStageHtml({ episode: fx.episode, assetsSrc: fx.assetsSrc, cues: fx.cues, numbers: fx.numbers });
    const first1Html = buildVideoStageHtml({ episode: fx.episode, assetsSrc: fx.assetsSrc, cues: fx.cues, numbers: fx.numbers, sceneRange: { first: 1 } });
    const scene2Html = buildVideoStageHtml({ episode: fx.episode, assetsSrc: fx.assetsSrc, cues: fx.cues, numbers: fx.numbers, sceneId: 's02' });
    const nc13Html = buildVideoStageHtml({ episode: fx.episode, assetsSrc: fx.assetsSrc, cues: fx.cues, numbers: fx.numbers, sceneRange: ['s01', 's03'] });

    const legacyOverrideToken = 'computeSubsetPart' + 'Overrides';
    const legacyGateToken = '_subset' + 'Gate';
    for (const html of [fullHtml, first1Html, scene2Html, nc13Html]) {
      assert.equal(html.includes(legacyOverrideToken), false, 'stage HTML must not reference deleted override helper');
      assert.equal(html.includes(legacyGateToken), false, 'stage HTML must not contain legacy subset-gate hacks');
    }

    fs.writeFileSync(stageFullPath, fullHtml, 'utf8');
    fs.writeFileSync(stageFirst1Path, first1Html, 'utf8');
    fs.writeFileSync(stageScene2Path, scene2Html, 'utf8');
    fs.writeFileSync(stageNc13Path, nc13Html, 'utf8');

    const cloudStaged = stageCloudRenderDir({
      episode: fx.episode,
      assetsSrc: fx.assetsSrc,
      cues: fx.cues,
      numbers: fx.numbers,
      sceneRange: { first: 1 },
      fps: 4,
    });
    const cloudStagedHtml = fs.readFileSync(cloudStaged.stageHtmlPath, 'utf8');
    assert.equal(cloudStagedHtml.includes(legacyGateToken), false);
    assert.ok(cloudStaged.durSec < 3.5, `expected cloud staged --first 1 durSec < 3.5, got ${cloudStaged.durSec}`);

    try {
      await withBrowser(async (browser) => {
        const inspect = async (url, seekT) => {
          const page = await browser.page(url, { cdpTimeoutMs: 120000 });
          try {
            const res = await page.eval(`(async () => {
              await window.LL.ready;
              await window.LL.renderAt(${Number(seekT)});
              const p = window.Ink.probe();
              return {
                dur: window.LL.duration,
                visibleLabels: (p.items || []).filter((it) => it && it.str && (it.effA == null || it.effA > 0.05)).map((it) => it.str),
              };
            })()`);
            assert.deepEqual(page.errors, [], `browser errors for ${url}: ${page.errors.join('; ')}`);
            return { dur: res.dur, labels: new Set(res.visibleLabels) };
          } finally {
            await page.close();
          }
        };

        const rFull = await inspect(pathToFileURL(stageFullPath).toString(), 3.2);
        const rFullS03 = await inspect(pathToFileURL(stageFullPath).toString(), 4.8);
        const rFirst1 = await inspect(pathToFileURL(stageFirst1Path).toString(), 2.8);
        const rScene2 = await inspect(pathToFileURL(stageScene2Path).toString(), 0.4);
        const rOnlyS02 = await inspect(pathToFileURL(stageFullPath).toString() + '?only=s02', 0.4);
        const rScenes13 = await inspect(pathToFileURL(stageFullPath).toString() + '?scenes=s01,s03', 3.2);
        const rNc13S01 = await inspect(pathToFileURL(stageNc13Path).toString(), 1.0);
        const rNc13 = await inspect(pathToFileURL(stageNc13Path).toString(), 3.2);
        const rCloud = await inspect(pathToFileURL(cloudStaged.stageHtmlPath).toString(), 1.0);

        assert.ok(rFirst1.dur < rFull.dur);
        assert.ok(rCloud.dur === rFirst1.dur);
        assert.equal(rFirst1.labels.has('Part B (S02)'), false, '--first 1 must hide s02 partB');
        assert.equal(rFirst1.labels.has('Part C (S03)'), false, '--first 1 must hide s03 partC');
        assert.equal(rScene2.labels.has('Part B (S02)'), true, '--scene s02 must show s02 partB');
        assert.equal(rScene2.labels.has('Retire S01'), false, '--scene s02 must keep s01-retired part hidden');
        assert.equal(rScene2.labels.has('Part C (S03)'), false, '--scene s02 must hide s03 partC');
        assert.equal(rOnlyS02.dur, rScene2.dur);
        assert.equal(rOnlyS02.labels.has('Part B (S02)'), true);
        assert.equal(rOnlyS02.labels.has('Part C (S03)'), false);
        assert.equal(rNc13S01.labels.has('Part B (S02)'), false, '[s01, s03] in s01 must hide s02 partB');
        assert.equal(rNc13S01.labels.has('Part C (S03)'), false, '[s01, s03] in s01 must hide s03 partC');
        assert.equal(rNc13.dur, rScenes13.dur);
        assert.equal(rNc13.labels.has('Part C (S03)'), true, '[s01, s03] must show s03 partC');
        assert.equal(rNc13.labels.has('Part B (S02)'), rFullS03.labels.has('Part B (S02)'), '[s01, s03] carries s02 partB at s03 identically to full');
        assert.equal(rNc13.labels.has('Init Banner'), false, '[s01, s03] keeps s02-retired banner hidden');
        assert.equal(rNc13.labels.has('Retire S01'), false, '[s01, s03] keeps s01-retired part hidden');
        assert.equal(rScenes13.labels.has('Part C (S03)'), true);
        assert.equal(rScenes13.labels.has('Part B (S02)'), rNc13.labels.has('Part B (S02)'));
        assert.equal(rScenes13.labels.has('Init Banner'), false);
      }, { cdpTimeoutMs: 120000 });
    } finally {
      cloudStaged.cleanup();
    }

    // End-to-end buildVideoClip --first 1 --draft on disk
    const clipEpDir = path.join(TMP, 'subset-seam-clip-ep');
    fs.mkdirSync(clipEpDir, { recursive: true });
    fs.writeFileSync(path.join(clipEpDir, 'episode.json'), JSON.stringify(fx.episode, null, 2));
    fs.writeFileSync(path.join(clipEpDir, 'assets.js'), fx.assetsSrc);
    fs.writeFileSync(path.join(clipEpDir, 'cues.json'), JSON.stringify(fx.cues, null, 2));
    fs.writeFileSync(path.join(clipEpDir, 'numbers.json'), JSON.stringify(fx.numbers, null, 2));

    const draftCtx = loadStageVm(fx.assetsSrc);
    const fullDraftDur = draftCtx.Ink.video.compileTimeline(fx.episode, null).dur;
    const s01DraftDur = draftCtx.Ink.video.compileTimeline(fx.episode, null, { sceneRange: { first: 1 } }).dur;
    const clipOut = path.join(TMP, 'subset-first1.mp4');
    const clipRes = await buildVideoClip(clipEpDir, {
      first: 1,
      draft: true,
      fps: 4,
      workers: 1,
      out: clipOut,
    });
    assert.equal(fs.existsSync(clipOut), true);
    assert.ok(clipRes.bytes > 1000, `expected mp4 bytes > 1000, got ${clipRes.bytes}`);
    assert.ok(Math.abs(clipRes.durSec - s01DraftDur) < 0.05 && clipRes.durSec < fullDraftDur - 1.0, `expected s01 draft clip duration ~${s01DraftDur}s (far shorter than full ${fullDraftDur}s), got ${clipRes.durSec}`);
  });
});

describe('Phase 2 Bug 2: video narrate --rate override, tri-state --adaptive-wpm / --no-adaptive-wpm, and validation', () => {
  test('parseRateOption, parseTriStateBoolFlag, narrateVideoEpisode, and runVideo narrate handle rate & adaptiveWpm cleanly', async () => {
    assert.equal(parseRateOption(undefined), undefined);
    assert.equal(parseRateOption('0.84'), 0.84);
    for (const bad of ['0', '-1', 'abc', '', true]) {
      assert.throws(() => parseRateOption(bad), /Invalid --rate/);
    }

    assert.equal(parseTriStateBoolFlag(undefined, '--adaptive-wpm'), undefined);
    assert.equal(parseTriStateBoolFlag(true, '--adaptive-wpm'), true);
    assert.equal(parseTriStateBoolFlag('true', '--adaptive-wpm'), true);
    assert.equal(parseTriStateBoolFlag('1', '--adaptive-wpm'), true);
    assert.equal(parseTriStateBoolFlag(false, '--adaptive-wpm'), false);
    assert.equal(parseTriStateBoolFlag('false', '--adaptive-wpm'), false);
    assert.equal(parseTriStateBoolFlag('0', '--adaptive-wpm'), false);
    assert.throws(() => parseTriStateBoolFlag('bogus', '--adaptive-wpm'), /Invalid --adaptive-wpm/);

    const epDir = path.join(TMP, 'rate-narrate-ep');
    initVideoEpisode('rate-narrate', { out: epDir });
    const epPath = path.join(epDir, 'episode.json');
    const epDoc = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    epDoc.audio = { preset: 'calm-tutor', engine: 'espeak', voice: 'tutor', rate: 0.87, adaptiveWpm: true };
    fs.writeFileSync(epPath, JSON.stringify(epDoc, null, 2), 'utf8');

    const mkSynth = (baseWpm = 195) => ({ text, voice, rate, sampleRate }) => {
      const sr = sampleRate || 24000;
      const words = Math.max(1, String(text || '').trim().split(/\s+/).filter(Boolean).length);
      const nSamples = Math.max(120, Math.round(((words * 60) / (baseWpm * rate)) * sr));
      return { samples: new Int16Array(nSamples).fill(900), sampleRate: sr, voice };
    };

    // Explicit --rate without --adaptive-wpm locks 0.84 verbatim even when episode.json has adaptiveWpm: true
    const locked = await narrateVideoEpisode(epDir, {
      engine: 'kokoro',
      offline: true,
      rate: '0.84',
      cacheDir: path.join(TMP, 'vn-cache-lock'),
      synth: mkSynth(195),
    });
    assert.equal(locked.passes, 1);
    assert.equal(locked.cues.beats['s01.a'].rateUsed, 0.84);

    // Explicit --rate + adaptiveWpm: true scales proportionally so Pass-2 rateUsed < default 0.87 Pass-2 (0.72)
    const scaled = await narrateVideoEpisode(epDir, {
      engine: 'kokoro',
      offline: true,
      rate: '0.84',
      adaptiveWpm: true,
      cacheDir: path.join(TMP, 'vn-cache-scaled'),
      synth: mkSynth(195),
    });
    assert.equal(scaled.passes, 2);
    assert.ok(scaled.cues.beats['s01.a'].rateUsed < 0.72, `expected scaled rateUsed < 0.72, got ${scaled.cues.beats['s01.a'].rateUsed}`);

    // episode.audio = { rate: 0.84, adaptiveWpm: true } with no CLI --rate also scales proportionally
    const epScaledDoc = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    epScaledDoc.audio.rate = 0.84;
    fs.writeFileSync(epPath, JSON.stringify(epScaledDoc, null, 2), 'utf8');
    const epScaled = await narrateVideoEpisode(epDir, {
      engine: 'kokoro',
      offline: true,
      cacheDir: path.join(TMP, 'vn-cache-ep-scaled'),
      synth: mkSynth(195),
    });
    assert.equal(epScaled.passes, 2);
    assert.ok(epScaled.cues.beats['s01.a'].rateUsed < 0.72);

    // Explicit --adaptive-wpm=false disables adaptive rewriting instead of coercing to true
    const epDisabled = await narrateVideoEpisode(epDir, {
      engine: 'kokoro',
      offline: true,
      adaptiveWpm: 'false',
      cacheDir: path.join(TMP, 'vn-cache-ep-disabled'),
      synth: mkSynth(195),
    });
    assert.equal(epDisabled.passes, 1);
    assert.equal(epDisabled.cues.beats['s01.a'].rateUsed, 0.84);

    // runVideo CLI tests with espeak
    assert.equal(await runVideo(['narrate', epDir, '--engine', 'espeak', '--offline', '--rate', '0.84']), 0);
    const cuesAfterRate = JSON.parse(fs.readFileSync(path.join(epDir, 'narration', 'cues.json'), 'utf8'));
    assert.equal(cuesAfterRate.beats['s01.a'].rateUsed, 0.84);

    // Force out-of-range fast speech via high rate in episode.json so --adaptive-wpm=false and --adaptive-wpm=0 are distinguishable from true
    epScaledDoc.audio.rate = 1.45;
    fs.writeFileSync(epPath, JSON.stringify(epScaledDoc, null, 2), 'utf8');
    assert.equal(await runVideo(['narrate', epDir, '--engine', 'espeak', '--offline', '--adaptive-wpm=false']), 0);
    const cuesFalseFlag = JSON.parse(fs.readFileSync(path.join(epDir, 'narration', 'cues.json'), 'utf8'));
    assert.equal(cuesFalseFlag.beats['s01.a'].rateUsed, 1.45, '--adaptive-wpm=false must not coerce to true');

    assert.equal(await runVideo(['narrate', epDir, '--engine', 'espeak', '--offline', '--adaptive-wpm=0']), 0);
    const cuesZeroFlag = JSON.parse(fs.readFileSync(path.join(epDir, 'narration', 'cues.json'), 'utf8'));
    assert.equal(cuesZeroFlag.beats['s01.a'].rateUsed, 1.45, '--adaptive-wpm=0 must disable adaptive clamping');

    assert.equal(await runVideo(['narrate', epDir, '--engine', 'espeak', '--offline', '--adaptive-wpm']), 0);
    assert.equal(await runVideo(['narrate', epDir, '--engine', 'espeak', '--offline', '--adaptive-wpm=true']), 0);

    // Public bin/ink CLI end-to-end tests (--adaptive-wpm=false at end AND before another flag, --adaptive-wpm=0, --adaptive-wpm, --rate 0.84)
    const binPath = path.join(ROOT, 'bin', 'ink');
    const runBinInk = (argv) => cp.spawnSync(process.execPath, [binPath, ...argv], {
      cwd: ROOT,
      encoding: 'utf8',
      env: {
        ...process.env,
        INKPRESS_STATE_DIR: process.env.INKPRESS_STATE_DIR,
        INKPRESS_PROFILE: process.env.INKPRESS_PROFILE,
        INKPRESS_SERIES_DIR: process.env.INKPRESS_SERIES_DIR,
      },
    });

    const helpLogs = [];
    const origHelpLog = console.log;
    console.log = (...a) => helpLogs.push(a.join(' '));
    try {
      assert.equal(await runVideo(['--help']), 0);
    } finally {
      console.log = origHelpLog;
    }
    assert.equal(helpLogs.join('\n').includes('--no-adaptive-wpm'), false, 'runVideo usage must not advertise removed --no-adaptive-wpm');
    assert.match(helpLogs.join('\n'), /--adaptive-wpm/);
    const binHelp = runBinInk(['video', '--help']);
    assert.equal(binHelp.status, 0);
    assert.equal(binHelp.stdout.includes('--no-adaptive-wpm'), false, 'bin/ink video --help must not advertise removed --no-adaptive-wpm');

    for (const [label, argv, expectedRate] of [
      ['bin-end-false', ['video', 'narrate', epDir, '--engine', 'espeak', '--offline', '--adaptive-wpm=false'], 1.45],
      ['bin-before-offline', ['video', 'narrate', epDir, '--adaptive-wpm=false', '--engine', 'espeak', '--offline'], 1.45],
      ['bin-zero', ['video', 'narrate', epDir, '--adaptive-wpm=0', '--engine', 'espeak', '--offline'], 1.45],
      ['bin-rate-084', ['video', 'narrate', epDir, '--engine', 'espeak', '--offline', '--rate', '0.84'], 0.84],
    ]) {
      const res = runBinInk(argv);
      assert.equal(res.status, 0, `${label} failed: ${res.stdout} ${res.stderr}`);
      const cuesOut = JSON.parse(fs.readFileSync(path.join(epDir, 'narration', 'cues.json'), 'utf8'));
      assert.equal(cuesOut.beats['s01.a'].rateUsed, expectedRate, `${label} rateUsed mismatch`);
    }
    assert.equal(runBinInk(['video', 'narrate', epDir, '--adaptive-wpm', '--engine', 'espeak', '--offline']).status, 0);
    assert.equal(runBinInk(['video', 'narrate', epDir, '--engine', 'espeak', '--offline', '--adaptive-wpm']).status, 0);
    assert.equal(runBinInk(['video', 'narrate', epDir, '--adaptive-wpm=true', '--engine', 'espeak', '--offline']).status, 0);

    const badBin = runBinInk(['video', 'narrate', epDir, '--adaptive-wpm=bogus', '--json']);
    assert.equal(badBin.status, 1);
    const badBinPayload = JSON.parse(badBin.stdout);
    assert.equal(badBinPayload.ok, false);
    assert.match(badBinPayload.error, /Invalid --adaptive-wpm/);

    // Invalid --rate & --adaptive-wpm fail cleanly with JSON error
    for (const badArgs of [
      ['narrate', epDir, '--rate', '0', '--json'],
      ['narrate', epDir, '--rate', '-1', '--json'],
      ['narrate', epDir, '--rate', 'abc', '--json'],
      ['narrate', epDir, '--adaptive-wpm=bogus', '--json'],
    ]) {
      const origLog = console.log;
      const lines = [];
      console.log = (...a) => lines.push(a.join(' '));
      let rc;
      try {
        rc = await runVideo(badArgs);
      } finally {
        console.log = origLog;
      }
      assert.equal(rc, 1, `expected exit 1 for ${badArgs.join(' ')}`);
      const payload = JSON.parse(lines.join('\n'));
      assert.equal(payload.ok, false);
      assert.equal(typeof payload.error, 'string');
    }

    // plugin-audio/SKILL.md spoken WPM wording & 4,300 byte ceiling
    const skillMd = fs.readFileSync(path.join(ROOT, 'plugin-audio', 'SKILL.md'), 'utf8');
    assert.ok(Buffer.byteLength(skillMd, 'utf8') <= 4300, `plugin-audio/SKILL.md exceeded 4300 bytes: ${Buffer.byteLength(skillMd, 'utf8')}`);
    assert.ok(skillMd.includes('spoken WPM'), 'plugin-audio/SKILL.md must preserve "spoken WPM" wording');
    assert.ok(skillMd.includes('--adaptive-wpm=false'), 'plugin-audio/SKILL.md must document --adaptive-wpm=false');
  });
});

describe('Phase 2 Bug 3: RAM-safe resolveVideoMaxBrowsers and Chrome lock-contention verify', () => {
  test('resolveVideoMaxBrowsers caps by RAM, CPUs, INKPRESS_MAX_BROWSERS, explicit maxBrowsers, and 2 GiB floor', () => {
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 8192, cpus: 6, env: {}, platform: 'linux' }), 3);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 3000, cpus: 6, env: {}, platform: 'linux' }), 2);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 2948, cpus: 6, env: {}, platform: 'linux' }), 2);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 2498, cpus: 6, env: {}, platform: 'linux' }), 1);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 2497, cpus: 6, env: {}, platform: 'linux' }), 0);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 2100, cpus: 6, env: {}, platform: 'linux' }), 0);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 1900, cpus: 6, env: {}, platform: 'linux' }), 0);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: () => 1900, cpus: 6, env: {}, platform: 'linux' }), 0);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: null, cpus: 6, env: {}, platform: 'linux' }), 1);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 8192, cpus: 2, env: {}, platform: 'linux' }), 2);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 8192, cpus: 6, env: { INKPRESS_MAX_BROWSERS: '1' }, platform: 'linux' }), 1);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 1900, cpus: 6, env: { INKPRESS_MAX_BROWSERS: '1' }, platform: 'linux' }), 1);
    assert.equal(resolveVideoMaxBrowsers({ memAvailableMb: 8192, cpus: 6, env: { INKPRESS_MAX_BROWSERS: '4' }, platform: 'linux' }), 4);
    assert.equal(resolveVideoMaxBrowsers({ maxBrowsers: 2, memAvailableMb: 8192, cpus: 6, env: { INKPRESS_MAX_BROWSERS: '1' } }), 2);
    assert.equal(resolveVideoMaxBrowsers({ maxBrowsers: 5, memAvailableMb: 1900, cpus: 1, env: {} }), 5);

    for (const bad of [0, -1, 1.5, 'abc', true, '']) {
      assert.throws(() => resolveVideoMaxBrowsers({ maxBrowsers: bad }), /Invalid maxBrowsers/);
    }
    for (const badEnv of ['0', '-1', '1.5', 'abc']) {
      assert.throws(() => resolveVideoMaxBrowsers({ env: { INKPRESS_MAX_BROWSERS: badEnv } }), /Invalid INKPRESS_MAX_BROWSERS/);
    }
  });

  test('verifyVideoEpisode enforces 2 GiB Chrome RAM floor (idle-slot, post-lock, relaunch) while allowing contention & explicit override', async () => {
    const epDir = path.join(TMP, 'lock-verify-ep');
    initVideoEpisode('lock-verify', { out: epDir });
    const lockDir = path.join(TMP, 'isolated-chrome-locks');
    const idleLockDir = path.join(TMP, 'isolated-idle-locks');

    // 1. Idle-slot low memory (NO held lock): rejects BEFORE acquiring slot 0 or calling withBrowserFn
    for (const lowMb of [1900, 2100]) {
      let browserCalls = 0;
      await assert.rejects(
        () => verifyVideoEpisode(epDir, {
          draft: true,
          mid: false,
          lockDir: idleLockDir,
          env: {},
          memAvailableMb: lowMb,
          cpus: 6,
          withBrowserFn: async () => {
            browserCalls++;
            throw new Error('should never acquire lock or launch Chrome below 2 GiB floor');
          },
        }),
        /Insufficient free RAM/,
      );
      assert.equal(browserCalls, 0, `idle-slot low RAM (${lowMb} MiB) must not invoke withBrowserFn`);
    }

    // 2. Post-lock / pre-tab RAM drop: rejects immediately after lock/launch without opening stage tabs
    {
      const readings = [3000, 1900];
      let pageCalls = 0;
      await assert.rejects(
        () => verifyVideoEpisode(epDir, {
          draft: true,
          mid: false,
          lockDir: idleLockDir,
          env: {},
          memAvailableMb: () => readings.shift() ?? 1900,
          cpus: 6,
          withBrowserFn: async (fn) => fn({
            async page() {
              pageCalls++;
              throw new Error('must not open stage tabs after post-lock RAM drop');
            },
          }),
        }),
        /Insufficient free RAM/,
      );
      assert.equal(pageCalls, 0);
    }

    // 3. Relaunch RAM drop in renderFramesAndMux: rejects on relaunch without a second Chrome launch
    {
      const readings = [3000, 2600, 1900];
      const fx = createStaticFixture({ durSec: 1.0, twoScenes: false });
      let browserCalls = 0;
      await assert.rejects(
        () => renderFramesAndMux({
          ...fx,
          look: 'plate',
          pal: 'rose',
          fps: 4,
          audioWavPath: null,
          outPath: path.join(TMP, 'relaunch-ram-drop.mp4'),
          workers: 1,
          env: {},
          cpus: 6,
          memAvailableMb: () => readings.shift() ?? 1900,
          withBrowserFn: async (fn) => {
            browserCalls++;
            return fn({
              async page() {
                return {
                  errors: [],
                  async eval() {
                    throw new Error('CDP WebSocket closed unexpectedly');
                  },
                  async close() {},
                };
              },
            });
          },
        }),
        /Insufficient free RAM/,
      );
      assert.equal(browserCalls, 1, 'relaunch below 2 GiB floor must abort before second Chrome launch');
    }

    // 4. Explicit override on low RAM (maxBrowsers: 1 and INKPRESS_MAX_BROWSERS=1) succeeds with real Chrome
    const overrideMax = await verifyVideoEpisode(epDir, {
      draft: true,
      mid: false,
      lockDir: idleLockDir,
      env: {},
      memAvailableMb: 1900,
      cpus: 1,
      maxBrowsers: 1,
    });
    assert.equal(overrideMax.ok, true);

    const overrideEnv = await verifyVideoEpisode(epDir, {
      draft: true,
      mid: false,
      lockDir: idleLockDir,
      env: { INKPRESS_MAX_BROWSERS: '1' },
      memAvailableMb: 1900,
      cpus: 1,
    });
    assert.equal(overrideEnv.ok, true);

    // 5. Real lock contention with deterministic ample RAM/CPU inputs (no mutation of process.env)
    const heldLock = await acquireBrowserLock({ maxBrowsers: 1, lockDir });
    try {
      assert.equal(heldLock.slot, 0);

      // Deterministic ample RAM + CPUs allows verify to take slot 1 cleanly
      const okRes = await verifyVideoEpisode(epDir, {
        draft: true,
        mid: false,
        lockDir,
        lockTimeoutMs: 5000,
        env: {},
        memAvailableMb: 8192,
        cpus: 6,
      });
      assert.equal(okRes.ok, true);
      assert.equal(okRes.skippedVisual, false);

      // Explicit maxBrowsers: 1 blocks on held slot 0 and fails with lock timeout
      await assert.rejects(
        () => verifyVideoEpisode(epDir, {
          draft: true,
          mid: false,
          lockDir,
          lockTimeoutMs: 400,
          maxBrowsers: 1,
          env: {},
          memAvailableMb: 8192,
          cpus: 6,
        }),
        /Timed out waiting for Chrome browser lock slot \(1 max\)/,
      );

      // Constrained RAM (2500 MB) resolves 1 slot and blocks on held slot 0 with lock timeout
      await assert.rejects(
        () => verifyVideoEpisode(epDir, {
          draft: true,
          mid: false,
          lockDir,
          lockTimeoutMs: 400,
          env: {},
          memAvailableMb: 2500,
          cpus: 6,
        }),
        /Timed out waiting for Chrome browser lock slot \(1 max\)/,
      );
    } finally {
      await heldLock.release();
    }

    // 6. Lock-wait RAM drop: slot 0 held, verify waits for release, then RAM drops [3000, 1900] -> withBrowserFn called 0 times & slot released cleanly
    {
      const waitLockDir = path.join(TMP, 'lock-wait-ram-drop-locks');
      const slot0 = await acquireBrowserLock({ maxBrowsers: 1, lockDir: waitLockDir });
      let launchCalls = 0;
      const readings = [3000, 1900];
      const tStart = Date.now();
      const relTimer = setTimeout(() => { slot0.release().catch(() => {}); }, 120);
      try {
        await assert.rejects(
          () => verifyVideoEpisode(epDir, {
            draft: true,
            mid: false,
            lockDir: waitLockDir,
            lockTimeoutMs: 5000,
            env: {},
            cpus: 1,
            memAvailableMb: () => readings.shift() ?? 1900,
            acquireLockFn: acquireBrowserLock,
            withBrowserFn: async () => {
              launchCalls++;
              throw new Error('withBrowserFn/Chrome must never be called when RAM dropped during lock wait');
            },
          }),
          /Insufficient free RAM.*2 GiB/i,
        );
      } finally {
        clearTimeout(relTimer);
        await slot0.release();
      }
      assert.equal(launchCalls, 0, 'Chrome launcher must be called 0 times after post-lock RAM drop');
      assert.ok(Date.now() - tStart >= 80, 'verifyVideoEpisode must have waited on lock slot 0 before post-lock RAM recheck');
      const reacquired = await acquireBrowserLock({ maxBrowsers: 1, lockDir: waitLockDir, lockTimeoutMs: 300 });
      await reacquired.release();
    }

    // 7. Default withBrowser path (no custom withBrowserFn/acquireLockFn) also rejects post-lock RAM drop before launching Chrome
    {
      const defWaitLockDir = path.join(TMP, 'lock-wait-default-withbrowser-locks');
      const slot0 = await acquireBrowserLock({ maxBrowsers: 1, lockDir: defWaitLockDir });
      const readings = [2600, 1900];
      const relTimer = setTimeout(() => { slot0.release().catch(() => {}); }, 120);
      try {
        await assert.rejects(
          () => verifyVideoEpisode(epDir, {
            draft: true,
            mid: false,
            lockDir: defWaitLockDir,
            lockTimeoutMs: 5000,
            env: {},
            cpus: 6,
            memAvailableMb: () => readings.shift() ?? 1900,
          }),
          /Insufficient free RAM.*2 GiB/i,
        );
      } finally {
        clearTimeout(relTimer);
        await slot0.release();
      }
      const reacquired = await acquireBrowserLock({ maxBrowsers: 1, lockDir: defWaitLockDir, lockTimeoutMs: 300 });
      await reacquired.release();
    }
  });

  test('early maxBrowsers validation leaves zero temp dirs and env propagation reaches dispatch/fallback/planRenderWorkers', async () => {
    // 1. Invalid maxBrowsers throws BEFORE allocating ink-video-render-* temp dirs (using isolated test-owned TMPDIR)
    const isolatedTmp = fs.mkdtempSync(path.join(TMP, 'isolated-tmp-root-'));
    const prevTmpEnv = { TMPDIR: process.env.TMPDIR, TMP: process.env.TMP, TEMP: process.env.TEMP };
    process.env.TMPDIR = isolatedTmp;
    process.env.TMP = isolatedTmp;
    process.env.TEMP = isolatedTmp;
    const fx = createStaticFixture({ durSec: 1.0, twoScenes: false });
    try {
      for (const badCap of [0, 'abc']) {
        await assert.rejects(
          () => renderFramesAndMux({
            ...fx,
            look: 'plate',
            pal: 'rose',
            fps: 4,
            audioWavPath: null,
            outPath: path.join(TMP, `bad-cap-${String(badCap)}.mp4`),
            maxBrowsers: badCap,
          }),
          /Invalid maxBrowsers/,
        );
        assert.deepEqual(fs.readdirSync(isolatedTmp), [], `invalid maxBrowsers (${badCap}) leaked entries in isolated TMPDIR`);
      }
    } finally {
      for (const k of ['TMPDIR', 'TMP', 'TEMP']) {
        if (prevTmpEnv[k] === undefined) delete process.env[k];
        else process.env[k] = prevTmpEnv[k];
      }
    }

    // 2. renderFramesAndMux forwards injected env into planRenderWorkers while keeping lock maxBrowsers=1 distinct from tab workers=2
    const tinyJpeg = createTinyJpegBuffer();
    const animFx = createAnimatedFixture({ durSec: 6.0 }); // 24 frames @ 4 fps -> allows 2 workers via INKPRESS_RENDER_WORKERS
    let seenBrowserOpts = null;
    const prevRenderWorkers = process.env.INKPRESS_RENDER_WORKERS;
    process.env.INKPRESS_RENDER_WORKERS = '1';
    try {
      const resDistinct = await renderFramesAndMux({
        ...animFx,
        look: 'plate',
        pal: 'rose',
        fps: 4,
        audioWavPath: null,
        outPath: path.join(TMP, 'env-prop-direct.mp4'),
        dedup: false,
        workerStaggerMs: 0,
        memAvailableMb: 8192,
        cpus: 6,
        env: { INKPRESS_MAX_BROWSERS: '1', INKPRESS_RENDER_WORKERS: '2' },
        withBrowserFn: async (fn, bOpts) => {
          seenBrowserOpts = bOpts;
          return fn({
            async page() {
              return {
                errors: [],
                async eval(expr) { return String(expr).includes('window.__inkVideo.dur') ? 6.0 : true; },
                async jpeg() { return tinyJpeg; },
                async close() {},
              };
            },
          });
        },
      });
      assert.equal(seenBrowserOpts.maxBrowsers, 1, 'Chrome process lock cap must honor INKPRESS_MAX_BROWSERS=1');
      assert.equal(resDistinct.workersUsed, 2, 'tab worker count must honor injected INKPRESS_RENDER_WORKERS=2 independently of lock cap');

      // 3. dispatchRenderTarget forwards opts.env to local renderFramesAndMux
      let dispatchBrowserOpts = null;
      const resDispatch = await dispatchRenderTarget({
        ...animFx,
        look: 'plate',
        pal: 'rose',
        fps: 4,
        audioWavPath: null,
        outPath: path.join(TMP, 'env-prop-dispatch.mp4'),
      }, {
        renderMode: 'local',
        dedup: false,
        workerStaggerMs: 0,
        memAvailableMb: 8192,
        cpus: 6,
        env: { INKPRESS_MAX_BROWSERS: '1', INKPRESS_RENDER_WORKERS: '2' },
        withBrowserFn: async (fn, bOpts) => {
          dispatchBrowserOpts = bOpts;
          return fn({
            async page() {
              return {
                errors: [],
                async eval(expr) { return String(expr).includes('window.__inkVideo.dur') ? 6.0 : true; },
                async jpeg() { return tinyJpeg; },
                async close() {},
              };
            },
          });
        },
      });
      assert.equal(dispatchBrowserOpts.maxBrowsers, 1);
      assert.equal(resDispatch.workersUsed, 2);
      assert.equal(resDispatch.renderBackend, 'local');

      // 4. renderFramesViaCloud fallback forwards injected env (and cpus) into localFallback
      const exit2 = writeMockScript('mock-env-prop-exit2.mjs', 'process.exit(2);\n');
      let fallbackArgs = null;
      const injectedEnv = { ...process.env, INKPRESS_CLOUD_RENDER_SCRIPT: exit2, INKPRESS_MAX_BROWSERS: '1', INKPRESS_RENDER_WORKERS: '2' };
      await renderFramesViaCloud({
        ...fx,
        outPath: path.join(TMP, 'env-prop-cloud-fallback.mp4'),
        renderMode: 'cloud',
        env: injectedEnv,
        cpus: 6,
        localFallback: async (args) => {
          fallbackArgs = args;
          createSilentTestMp4(args.outPath, 1.0);
          return { outPath: args.outPath, durSec: 1.0, totalFrames: 4, fps: 4, bytes: fs.statSync(args.outPath).size };
        },
      });
      assert.equal(fallbackArgs.env, injectedEnv, 'cloud fallback must forward exact env into localFallback');
    } finally {
      if (prevRenderWorkers === undefined) delete process.env.INKPRESS_RENDER_WORKERS;
      else process.env.INKPRESS_RENDER_WORKERS = prevRenderWorkers;
    }
  });
});
