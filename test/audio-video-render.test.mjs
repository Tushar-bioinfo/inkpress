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
  computeSubsetPartOverrides,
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

describe('Phase 2 Bug 1: subset part visibility overrides (--first N, --scene, ?only=)', () => {
  test('computeSubsetPartOverrides projects exact unified partOps across --first, --scene, and boundary timestamps', () => {
    const fx = createMultiSceneSubsetFixture();
    const ep = fx.episode;

    // Full episode -> empty overrides
    assert.deepEqual(
      computeSubsetPartOverrides(ep, ep, fx.cues),
      { partOps: {} },
    );

    // --first 1 (s01 only)
    const first1Ep = { ...ep, scenes: ep.scenes.slice(0, 1) };
    const ovFirst1 = computeSubsetPartOverrides(ep, first1Ep, fx.cues);
    assert.deepEqual(ovFirst1.partOps.partB, [{ type: 'show', t0: 1002.8, t1: 1002.8 }]);
    assert.deepEqual(ovFirst1.partOps.partC, [{ type: 'show', t0: 1002.8, t1: 1002.8 }]);
    assert.deepEqual(ovFirst1.partOps.banner, [{ type: 'show', t0: 1002.8, t1: 1002.8 }]);
    assert.equal('bgMark' in ovFirst1.partOps, false, 'unmanaged static part bgMark must stay untouched');
    assert.deepEqual(ovFirst1.partOps.partA, [{ type: 'show', t0: 0, t1: 0 }]);
    assert.equal(ovFirst1.partOps.partRetireInS01.length, 2);
    assert.equal(ovFirst1.partOps.partRetireInS01[1].type, 'retire');

    // --first 2 (s01 + s02)
    const first2Ep = { ...ep, scenes: ep.scenes.slice(0, 2) };
    const ovFirst2 = computeSubsetPartOverrides(ep, first2Ep, fx.cues);
    assert.deepEqual(ovFirst2.partOps.partC, [{ type: 'show', t0: 1004.4, t1: 1004.4 }]);
    assert.deepEqual(ovFirst2.partOps.partB, [{ type: 'show', t0: 3.13, t1: 3.43 }]);
    assert.equal(ovFirst2.partOps.banner.length, 1);
    assert.equal(ovFirst2.partOps.banner[0].type, 'retire');
    assert.equal(ovFirst2.partOps.banner[0].t0, 2.8);

    // --scene s01 matches --first 1
    const ovScene1 = computeSubsetPartOverrides(ep, ep, fx.cues, { sceneId: 's01' });
    assert.deepEqual(ovScene1, ovFirst1);

    // --scene s02 (exact shifted prefix for prior ops, in-scene cut/retire, deferred s03)
    const ovScene2 = computeSubsetPartOverrides(ep, ep, fx.cues, { sceneId: 's02' });
    assert.deepEqual(ovScene2.partOps.partC, [{ type: 'show', t0: 1001.6, t1: 1001.6 }]);
    assert.deepEqual(ovScene2.partOps.partRetireInS01, [
      { type: 'show', t0: -2.8, t1: -2.8 },
      { type: 'retire', t0: -1.4, t1: -0.8, drift: 40 },
    ]);
    assert.deepEqual(ovScene2.partOps.partA, [
      { type: 'show', t0: -2.8, t1: -2.8 },
      { type: 'retire', t0: 0, t1: 0.25, drift: 40 },
    ]);
    assert.deepEqual(ovScene2.partOps.partCarry, [
      { type: 'show', t0: -2.8, t1: -2.8 },
      { type: 'retire', t0: 0, t1: 0.25, drift: 40 },
    ]);
    assert.deepEqual(ovScene2.partOps.partDockCarry, [
      { type: 'dock', t0: -2.8, t1: -2.2, dockCfg: { id: 'partDockCarry', corner: 'tr' } },
    ]);
    assert.deepEqual(ovScene2.partOps.partB, [{ type: 'show', t0: 0.33, t1: 0.63 }]);
    assert.deepEqual(ovScene2.partOps.banner, [{ type: 'retire', t0: 0, t1: 0.6, drift: 40 }]);

    // Exact boundary timestamp probe: s01 endPart reveals at s01.end (2.0s), s02 startPart reveals at s02.start (2.0s)
    const boundaryEp = {
      meta: { id: 'boundary-probe-ep', title: 'Boundary probe' },
      scenes: [
        {
          id: 's01',
          beats: [{
            id: 's01.a',
            subCues: [{ at: 2.0, reveal: ['endPart'] }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
        {
          id: 's02',
          beats: [{
            id: 's02.a',
            subCues: [{ at: 'start', reveal: ['startPart'] }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
      ],
    };
    const boundaryCues = {
      schemaVersion: 1,
      beats: {
        's01.a': { beatId: 's01.a', sceneId: 's01', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's02.a': { beatId: 's02.a', sceneId: 's02', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
      },
    };
    const ovBoundaryS1 = computeSubsetPartOverrides(boundaryEp, boundaryEp, boundaryCues, { sceneId: 's01' });
    assert.deepEqual(ovBoundaryS1.partOps.endPart, [{ type: 'show', t0: 2.0, t1: 2.4 }]);
    assert.deepEqual(ovBoundaryS1.partOps.startPart, [{ type: 'show', t0: 1002, t1: 1002 }]);
  });

  test('subset visibility probes (initiallyVisible retire+re-reveal, solo retire+re-reveal, non-contiguous [s01,s03], crossing-cut retire) match full episode in engine VM and real Chrome', async () => {
    const probeAssetsSrc = `(function (global) {
  'use strict';
  function createAssets() {
    var mkBox = function (x, y, w, h) { return { x: x, y: y, w: w, h: h }; };
    var mkFig = function (x, y, w, h, label, extra) {
      return Object.assign({
        kind: 'figure',
        box: mkBox(x, y, w, h),
        draw: function (S, pState) {
          S.plotBox(x, y, w, h, { seed: 6 });
          S.label(x + w * 0.5, y + h * 0.5, label, {
            size: 36, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
          });
        },
      }, extra || {});
    };
    return {
      order: ['initBanner', 'bannerOmitted', 'carrySolo', 'crossRetire', 'partB', 's02Transient', 'partC'],
      anchors: {
        initBanner: mkBox(100, 100, 260, 90),
        bannerOmitted: mkBox(100, 210, 260, 90),
        carrySolo: mkBox(420, 140, 480, 340),
        crossRetire: mkBox(960, 140, 480, 340),
        partB: mkBox(420, 520, 560, 340),
        s02Transient: mkBox(1020, 520, 460, 320),
        partC: mkBox(500, 300, 720, 420),
      },
      parts: {
        initBanner: mkFig(100, 100, 260, 90, 'Init Banner', { initiallyVisible: true }),
        bannerOmitted: mkFig(100, 210, 260, 90, 'Banner Omitted', { initiallyVisible: true }),
        carrySolo: mkFig(420, 140, 480, 340, 'Carry Solo'),
        crossRetire: mkFig(960, 140, 480, 340, 'Cross Retire'),
        partB: mkFig(420, 520, 560, 340, 'Part B'),
        s02Transient: mkFig(1020, 520, 460, 320, 'S02 Transient'),
        partC: mkFig(500, 300, 720, 420, 'Part C'),
      },
    };
  }
  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;

    const probeEpisode = {
      meta: { id: 'subset-probes-ep', title: 'Subset visibility probe episode' },
      scenes: [
        {
          id: 's01',
          title: 'Scene one',
          layout: 'solo',
          initialParts: ['carrySolo', 'crossRetire'],
          beats: [
            {
              id: 's01.a',
              narration: 'Retire initBanner immediately and start retiring crossRetire across the scene cut.',
              subCues: [
                { at: 'start', retire: ['initBanner'] },
                { at: 1.9, retire: ['crossRetire'] },
              ],
              holds: { leadSec: 0, postSec: 2.0 },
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
              narration: 'Solo partB (retiring carrySolo), briefly reveal s02Transient, then retire s02Transient and bannerOmitted.',
              subCues: [
                { at: 'start', solo: ['partB'] },
                { at: 0.1, reveal: ['s02Transient'] },
                { at: 0.7, retire: ['s02Transient', 'bannerOmitted'] },
              ],
              holds: { leadSec: 0, postSec: 1.5 },
            },
            {
              id: 's02.b',
              narration: 'Re-reveal initBanner and carrySolo in beat two.',
              subCues: [
                { at: 'start', reveal: ['initBanner', 'carrySolo'] },
              ],
              holds: { leadSec: 0, postSec: 1.5 },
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
              narration: 'Reveal partC in scene three.',
              subCues: [
                { at: 'start', reveal: ['partC'] },
              ],
              holds: { leadSec: 0, postSec: 1.5 },
            },
          ],
        },
      ],
    };

    const probeCues = {
      schemaVersion: 1,
      scenes: {
        s01: { sceneId: 's01', startSec: 0, endSec: 2.0, durSec: 2.0 },
        s02: { sceneId: 's02', startSec: 2.0, endSec: 5.0, durSec: 3.0 },
        s03: { sceneId: 's03', startSec: 5.0, endSec: 6.5, durSec: 1.5 },
      },
      beats: {
        's01.a': { beatId: 's01.a', sceneId: 's01', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's02.a': { beatId: 's02.a', sceneId: 's02', durSec: 1.5, leadSec: 0, holdSec: 1.5, clauses: [], pauses: [] },
        's02.b': { beatId: 's02.b', sceneId: 's02', durSec: 1.5, leadSec: 0, holdSec: 1.5, clauses: [], pauses: [] },
        's03.a': { beatId: 's03.a', sceneId: 's03', durSec: 1.5, leadSec: 0, holdSec: 1.5, clauses: [], pauses: [] },
      },
    };

    // 1. Node VM evaluation comparing fullTl vs direct --scene s02 AND non-contiguous [s01, s03]
    const stagePath = path.join(ROOT, 'engine', 'video-stage.js');
    const vmCtx = vm.createContext({ Ink: {}, console: { warn() {}, log() {}, error() {} } });
    vmCtx.globalThis = vmCtx;
    vmCtx.window = vmCtx;
    vm.runInContext(fs.readFileSync(stagePath, 'utf8'), vmCtx, { filename: 'engine/video-stage.js' });
    vm.runInContext(probeAssetsSrc, vmCtx);
    const probeAssets = vmCtx.__INK_VIDEO_ASSETS();
    const fullTl = vmCtx.Ink.video.compileTimeline(probeEpisode, probeCues);

    // Direct --scene s02 check
    const s02Ov = computeSubsetPartOverrides(probeEpisode, probeEpisode, probeCues, { sceneId: 's02' });
    const s02Tl = vmCtx.Ink.video.compileTimeline(probeEpisode, probeCues, { sceneId: 's02' });
    for (const [pid, ops] of Object.entries(s02Ov.partOps)) {
      s02Tl.partOps[pid] = ops.map((o) => ({ ...o }));
    }

    const fullAtCut = vmCtx.Ink.video.evaluateFrame(fullTl, 2.0, probeAssets, false, {});
    const subAtCut = vmCtx.Ink.video.evaluateFrame(s02Tl, 0.0, probeAssets, false, {});
    assert.equal(subAtCut.partStates.initBanner.visible, false, 'initBanner retired in s01 must be hidden at start of s02');
    assert.equal(subAtCut.partStates.initBanner.retired, true);
    assert.equal(subAtCut.partStates.crossRetire.visible, true, 'crossing-cut retire must remain visible at t=0 of s02');
    assert.equal(subAtCut.partStates.crossRetire.retired, false);
    assert.ok(
      Math.abs(subAtCut.partStates.crossRetire.a - fullAtCut.partStates.crossRetire.a) < 1e-4,
      `expected crossing-cut alpha ~${fullAtCut.partStates.crossRetire.a}, got ${subAtCut.partStates.crossRetire.a}`,
    );
    assert.ok(Math.abs(subAtCut.partStates.crossRetire.a - 0.9815) < 5e-4);

    const subAtMid = vmCtx.Ink.video.evaluateFrame(s02Tl, 1.0, probeAssets, false, {});
    assert.equal(subAtMid.partStates.initBanner.visible, false, 'initBanner stays hidden before s02.b reveal');
    assert.equal(subAtMid.partStates.carrySolo.visible, false, 'carrySolo retired by solo at s02.a must be hidden at t=1.0');
    assert.equal(subAtMid.partStates.crossRetire.visible, false, 'crossRetire must finish retiring after t=0.5');
    assert.equal(subAtMid.partStates.crossRetire.retired, true);
    assert.equal(subAtMid.partStates.crossRetire.a, 0);

    const subAtReveal = vmCtx.Ink.video.evaluateFrame(s02Tl, 2.2, probeAssets, false, {});
    assert.equal(subAtReveal.partStates.initBanner.visible, true, 'initBanner must re-reveal in s02.b');
    assert.equal(subAtReveal.partStates.initBanner.a, 1);
    assert.equal(subAtReveal.partStates.carrySolo.visible, true, 'carrySolo must re-reveal in s02.b');
    assert.equal(subAtReveal.partStates.carrySolo.a, 1);

    // Non-contiguous [s01, s03] check (omits s02)
    const nonContigEp = { ...probeEpisode, scenes: [probeEpisode.scenes[0], probeEpisode.scenes[2]] };
    const ncOv = computeSubsetPartOverrides(probeEpisode, nonContigEp, probeCues);
    const ncTl = vmCtx.Ink.video.compileTimeline(nonContigEp, probeCues);
    for (const [pid, ops] of Object.entries(ncOv.partOps)) {
      ncTl.partOps[pid] = ops.map((o) => ({ ...o }));
    }
    for (const [subT, fullT] of [[0.5, 0.5], [1.5, 1.5], [2.1, 5.1], [3.0, 6.0]]) {
      const fFull = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, probeAssets, false, {});
      const fNc = vmCtx.Ink.video.evaluateFrame(ncTl, subT, probeAssets, false, {});
      for (const pid of ['initBanner', 'bannerOmitted', 'carrySolo', 'crossRetire', 's02Transient', 'partC']) {
        assert.equal(
          fNc.partStates[pid].visible,
          fFull.partStates[pid].visible,
          `[s01,s03] mismatch for ${pid} at subT=${subT} (fullT=${fullT}): got ${fNc.partStates[pid].visible}, expected ${fFull.partStates[pid].visible}`,
        );
      }
      assert.equal(fNc.partStates.s02Transient.visible, false, `omitted s02Transient must stay hidden at subT=${subT}`);
    }

    // 2. Real headless Chrome verification across direct --scene s02, non-contiguous [s01, s03], and ?only=s02
    const stageS02Html = buildVideoStageHtml({
      episode: probeEpisode,
      assetsSrc: probeAssetsSrc,
      cues: probeCues,
      sceneId: 's02',
    });
    const stageNcHtml = buildVideoStageHtml({
      episode: nonContigEp,
      fullEpisode: probeEpisode,
      assetsSrc: probeAssetsSrc,
      cues: probeCues,
    });
    const stageFullHtml = buildVideoStageHtml({
      episode: probeEpisode,
      assetsSrc: probeAssetsSrc,
      cues: probeCues,
    });
    const s02StagePath = path.join(TMP, 'probe-s02-stage.html');
    const ncStagePath = path.join(TMP, 'probe-nc-stage.html');
    const fullProbeStagePath = path.join(TMP, 'probe-full-stage.html');
    fs.writeFileSync(s02StagePath, stageS02Html, 'utf8');
    fs.writeFileSync(ncStagePath, stageNcHtml, 'utf8');
    fs.writeFileSync(fullProbeStagePath, stageFullHtml, 'utf8');

    const evalPartSnapshot = async (page, t) => page.eval(`(async () => {
      await window.LL.ready;
      await window.LL.renderAt(${Number(t)});
      const ev = Ink.video.evaluateFrame(window.__inkVideo.timeline, ${Number(t)}, window.__INK_VIDEO_ASSETS(), false, {});
      const out = {};
      for (const [k, v] of Object.entries(ev.partStates)) {
        out[k] = { visible: Boolean(v.visible), retired: Boolean(v.retired), a: Number(v.a || 0) };
      }
      return out;
    })()`);

    await withBrowser(async (browser) => {
      for (const url of [
        pathToFileURL(s02StagePath).toString(),
        `${pathToFileURL(fullProbeStagePath).toString()}?only=s02`,
      ]) {
        const p = await browser.page(url, { cdpTimeoutMs: 120000 });
        try {
          const at0 = await evalPartSnapshot(p, 0.0);
          assert.equal(at0.initBanner.visible, false);
          assert.equal(at0.crossRetire.visible, true);
          assert.equal(at0.crossRetire.retired, false);
          assert.ok(Math.abs(at0.crossRetire.a - 0.9815) < 5e-4, `Chrome t=0 crossRetire alpha=${at0.crossRetire.a}`);

          const at1 = await evalPartSnapshot(p, 1.0);
          assert.equal(at1.initBanner.visible, false);
          assert.equal(at1.carrySolo.visible, false);
          assert.equal(at1.crossRetire.visible, false);
          assert.equal(at1.crossRetire.retired, true);
          assert.equal(at1.crossRetire.a, 0);
          assert.equal(at1.partB.visible, true);

          const at22 = await evalPartSnapshot(p, 2.2);
          assert.equal(at22.initBanner.visible, true);
          assert.equal(at22.initBanner.a, 1);
          assert.equal(at22.carrySolo.visible, true);
          assert.equal(at22.carrySolo.a, 1);
          assert.deepEqual(p.errors, []);
        } finally {
          await p.close();
        }
      }

      const pNc = await browser.page(pathToFileURL(ncStagePath).toString(), { cdpTimeoutMs: 120000 });
      try {
        const inS01 = await evalPartSnapshot(pNc, 1.0);
        assert.equal(inS01.s02Transient.visible, false);
        assert.equal(inS01.bannerOmitted.visible, true);
        assert.equal(inS01.partC.visible, false);

        const inS03 = await evalPartSnapshot(pNc, 3.0);
        assert.equal(inS03.s02Transient.visible, false, 'omitted s02Transient must never replay in s03');
        assert.equal(inS03.bannerOmitted.visible, false, 'bannerOmitted retired in omitted s02 must be hidden in s03');
        assert.equal(inS03.partC.visible, true);
        assert.deepEqual(pNc.errors, []);
      } finally {
        await pNc.close();
      }
    }, { cdpTimeoutMs: 120000 });
  });

  test('crossing-cut reconstruction preserves 30 fps frame-time visual fields (a, dx, dy, visible, retired, docked, centered) within 1e-6 across overlap ops, first-op retire, and non-contiguous [s01,s03] splices in VM & Chrome', async () => {
    const crossAssetsSrc = `(function (global) {
  'use strict';
  function createAssets() {
    var mkBox = function (x, y, w, h) { return { x: x, y: y, w: w, h: h }; };
    var mkFig = function (x, y, w, h, label, extra) {
      return Object.assign({
        kind: 'figure',
        box: mkBox(x, y, w, h),
        draw: function (S, pState) {
          S.plotBox(x, y, w, h, { seed: 7 });
          S.label(x + w * 0.5, y + h * 0.5, label, {
            size: 36, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
          });
        },
      }, extra || {});
    };
    return {
      order: [
        'overlapOut', 'overlapIo', 'firstRetNoInit', 'firstRetInit',
        'ncRetCross', 'ncShowOutCross', 'ncShowIoCross',
        'ncFirstRetNoInit', 'ncFirstRetInit', 's03Part',
      ],
      anchors: {
        overlapOut: mkBox(80, 80, 320, 180),
        overlapIo: mkBox(420, 80, 320, 180),
        firstRetNoInit: mkBox(760, 80, 320, 180),
        firstRetInit: mkBox(1100, 80, 320, 180),
        ncRetCross: mkBox(80, 320, 320, 180),
        ncShowOutCross: mkBox(420, 320, 320, 180),
        ncShowIoCross: mkBox(760, 320, 320, 180),
        ncFirstRetNoInit: mkBox(1100, 320, 320, 180),
        ncFirstRetInit: mkBox(80, 560, 320, 180),
        s03Part: mkBox(420, 560, 420, 180),
      },
      parts: {
        overlapOut: mkFig(80, 80, 320, 180, 'Overlap Out'),
        overlapIo: mkFig(420, 80, 320, 180, 'Overlap Io'),
        firstRetNoInit: mkFig(760, 80, 320, 180, 'FirstRet NoInit'),
        firstRetInit: mkFig(1100, 80, 320, 180, 'FirstRet Init', { initiallyVisible: true }),
        ncRetCross: mkFig(80, 320, 320, 180, 'NC Ret Cross'),
        ncShowOutCross: mkFig(420, 320, 320, 180, 'NC ShowOut Cross'),
        ncShowIoCross: mkFig(760, 320, 320, 180, 'NC ShowIo Cross'),
        ncFirstRetNoInit: mkFig(1100, 320, 320, 180, 'NC FirstRet NoInit'),
        ncFirstRetInit: mkFig(80, 560, 320, 180, 'NC FirstRet Init', { initiallyVisible: true }),
        s03Part: mkFig(420, 560, 420, 180, 'S03 Part'),
      },
    };
  }
  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
`;

    const crossEpisode = {
      meta: { id: 'cross-cuts-ep', title: 'Crossing cut reconstruction probe' },
      scenes: [
        {
          id: 's01',
          title: 'Scene one',
          layout: 'solo',
          initialParts: ['ncRetCross'],
          beats: [{
            id: 's01.a',
            narration: 'Overlapping show+retire and first-op retire crossing s01->s02 at 2.0s.',
            subCues: [
              { at: 1.8, reveal: ['overlapOut'] },
              { at: 1.8, reveal: ['overlapIo'], enterDur: 0.9 },
              { at: 1.9, retire: ['overlapOut', 'overlapIo', 'firstRetNoInit', 'firstRetInit'] },
            ],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
        {
          id: 's02',
          title: 'Scene two (omitted in [s01, s03])',
          layout: 'solo',
          beats: [{
            id: 's02.a',
            narration: 'Crossing retire and crossing reveals starting at 3.8-3.9s across 4.0s cut.',
            subCues: [
              { at: 1.8, reveal: ['ncShowIoCross'], enterDur: 0.9 },
              { at: 1.9, retire: ['ncRetCross', 'ncFirstRetNoInit', 'ncFirstRetInit'] },
              { at: 1.9, reveal: ['ncShowOutCross'] },
            ],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
        {
          id: 's03',
          title: 'Scene three',
          layout: 'solo',
          beats: [{
            id: 's03.a',
            narration: 'Reveal final part in s03.',
            subCues: [{ at: 'start', reveal: ['s03Part'] }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
      ],
    };

    const crossCues = {
      schemaVersion: 1,
      scenes: {
        s01: { sceneId: 's01', startSec: 0, endSec: 2.0, durSec: 2.0 },
        s02: { sceneId: 's02', startSec: 2.0, endSec: 4.0, durSec: 2.0 },
        s03: { sceneId: 's03', startSec: 4.0, endSec: 6.0, durSec: 2.0 },
      },
      beats: {
        's01.a': { beatId: 's01.a', sceneId: 's01', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's02.a': { beatId: 's02.a', sceneId: 's02', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's03.a': { beatId: 's03.a', sceneId: 's03', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
      },
    };

    const stagePath = path.join(ROOT, 'engine', 'video-stage.js');
    const vmCtx = vm.createContext({ Ink: {}, console: { warn() {}, log() {}, error() {} } });
    vmCtx.globalThis = vmCtx;
    vmCtx.window = vmCtx;
    vm.runInContext(fs.readFileSync(stagePath, 'utf8'), vmCtx, { filename: 'engine/video-stage.js' });
    vm.runInContext(crossAssetsSrc, vmCtx);
    const crossAssets = vmCtx.__INK_VIDEO_ASSETS();
    const fullTl = vmCtx.Ink.video.compileTimeline(crossEpisode, crossCues);

    // 1. VM Case A: isolated s02
    const s02Ov = computeSubsetPartOverrides(crossEpisode, crossEpisode, crossCues, { sceneId: 's02', assets: crossAssets });
    const s02Tl = vmCtx.Ink.video.compileTimeline(crossEpisode, crossCues, { sceneId: 's02' });
    for (const [pid, ops] of Object.entries(s02Ov.partOps)) {
      s02Tl.partOps[pid] = ops.map((o) => ({ ...o }));
    }
    for (const [subT, fullT] of [[0.0, 2.0], [0.2, 2.2], [0.5, 2.5], [1.0, 3.0]]) {
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, crossAssets, false, {});
      const sEv = vmCtx.Ink.video.evaluateFrame(s02Tl, subT, crossAssets, false, {});
      for (const pid of ['overlapOut', 'overlapIo', 'firstRetNoInit', 'firstRetInit']) {
        assert.ok(
          Math.abs(sEv.partStates[pid].a - fEv.partStates[pid].a) < 1e-4,
          `Case A VM ${pid} alpha mismatch at subT=${subT} (fullT=${fullT}): got ${sEv.partStates[pid].a}, expected ${fEv.partStates[pid].a}`,
        );
        assert.equal(sEv.partStates[pid].visible, fEv.partStates[pid].visible, `Case A VM ${pid} visible mismatch at ${subT}`);
        assert.equal(sEv.partStates[pid].retired, fEv.partStates[pid].retired, `Case A VM ${pid} retired mismatch at ${subT}`);
      }
    }
    const vmCaseA0 = vmCtx.Ink.video.evaluateFrame(s02Tl, 0.0, crossAssets, false, {}).partStates;
    assert.ok(Math.abs(vmCaseA0.overlapOut.a - 0.56742) < 1e-4);
    assert.equal(vmCaseA0.firstRetNoInit.a, 0);
    assert.ok(Math.abs(vmCaseA0.firstRetInit.a - 0.98148) < 1e-4);

    // 2. VM Case B: non-contiguous [s01, s03]
    const ncEp = { ...crossEpisode, scenes: [crossEpisode.scenes[0], crossEpisode.scenes[2]] };
    const ncOv = computeSubsetPartOverrides(crossEpisode, ncEp, crossCues, { assets: crossAssets });
    const ncOvFromSrc = computeSubsetPartOverrides(crossEpisode, ncEp, crossCues, { assetsSrc: crossAssetsSrc });
    assert.deepEqual(ncOvFromSrc, ncOv, 'assetsSrc VM initiallyVisible extraction must match opts.assets');
    const ncTl = vmCtx.Ink.video.compileTimeline(ncEp, crossCues);
    for (const [pid, ops] of Object.entries(ncOv.partOps)) {
      ncTl.partOps[pid] = ops.map((o) => ({ ...o }));
    }
    for (const preT of [1.9, 1.99]) {
      const preSt = vmCtx.Ink.video.evaluateFrame(ncTl, preT, crossAssets, false, {}).partStates;
      assert.equal(preSt.ncRetCross.visible, true);
      assert.equal(preSt.ncRetCross.a, 1, `s01 ncRetCross must stay 1 at t=${preT}`);
      assert.equal(preSt.ncShowOutCross.visible, false);
      assert.equal(preSt.ncShowOutCross.a, 0, `s01 ncShowOutCross must stay 0 at t=${preT}`);
      assert.equal(preSt.ncShowIoCross.visible, false);
      assert.equal(preSt.ncShowIoCross.a, 0, `s01 ncShowIoCross must stay 0 at t=${preT}`);
      assert.equal(preSt.ncFirstRetNoInit.a, 0);
      assert.equal(preSt.ncFirstRetInit.a, 1);
    }
    for (const [subT, fullT] of [[2.0, 4.0], [2.2, 4.2], [2.3, 4.3], [2.5, 4.5], [2.7, 4.7], [3.0, 5.0]]) {
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, crossAssets, false, {});
      const nEv = vmCtx.Ink.video.evaluateFrame(ncTl, subT, crossAssets, false, {});
      for (const pid of ['ncRetCross', 'ncShowOutCross', 'ncShowIoCross', 'ncFirstRetNoInit', 'ncFirstRetInit', 's03Part']) {
        assert.ok(
          Math.abs(nEv.partStates[pid].a - fEv.partStates[pid].a) < 1e-6,
          `Case B VM ${pid} alpha mismatch at subT=${subT} (fullT=${fullT}): got ${nEv.partStates[pid].a}, expected ${fEv.partStates[pid].a}`,
        );
        assert.equal(nEv.partStates[pid].visible, fEv.partStates[pid].visible, `Case B VM ${pid} visible mismatch at ${subT}`);
        assert.equal(nEv.partStates[pid].retired, fEv.partStates[pid].retired, `Case B VM ${pid} retired mismatch at ${subT}`);
      }
    }

    // 30 fps production frame times across the entire 4.0s [s01, s03] clip (frames 0..119), including frames 65 & 68
    const ncParts = ['ncRetCross', 'ncShowOutCross', 'ncShowIoCross', 'ncFirstRetNoInit', 'ncFirstRetInit', 's03Part'];
    for (let frame = 0; frame < 120; frame++) {
      const subT = frame / 30;
      const fullT = subT < 2.0 ? subT : subT + 2.0;
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, crossAssets, false, {});
      const nEv = vmCtx.Ink.video.evaluateFrame(ncTl, subT, crossAssets, false, {});
      for (const pid of ncParts) {
        const fs = fEv.partStates[pid];
        const ns = nEv.partStates[pid];
        assert.ok(Math.abs(ns.a - fs.a) < 1e-6, `frame ${frame} (${subT.toFixed(6)}s) ${pid} a: ${ns.a} != ${fs.a}`);
        assert.ok(Math.abs(ns.dx - fs.dx) < 1e-6, `frame ${frame} (${subT.toFixed(6)}s) ${pid} dx: ${ns.dx} != ${fs.dx}`);
        assert.ok(Math.abs(ns.dy - fs.dy) < 1e-6, `frame ${frame} (${subT.toFixed(6)}s) ${pid} dy: ${ns.dy} != ${fs.dy}`);
        assert.equal(ns.retired, fs.retired, `frame ${frame} ${pid} retired`);
        assert.equal(ns.visible, fs.visible, `frame ${frame} ${pid} visible`);
        assert.equal(ns.docked, fs.docked, `frame ${frame} ${pid} docked`);
        assert.equal(ns.centered, fs.centered, `frame ${frame} ${pid} centered`);
      }
      if (frame === 65) {
        assert.ok(Math.abs(nEv.partStates.ncRetCross.a - 0.648834) < 1e-6, `frame 65 ncRetCross.a=${nEv.partStates.ncRetCross.a}`);
        assert.ok(Math.abs(nEv.partStates.ncFirstRetInit.a - 0.648834) < 1e-6, `frame 65 ncFirstRetInit.a=${nEv.partStates.ncFirstRetInit.a}`);
      }
      if (frame === 68) {
        assert.ok(Math.abs(nEv.partStates.ncRetCross.a - 0.235254) < 1e-6, `frame 68 ncRetCross.a=${nEv.partStates.ncRetCross.a}`);
        assert.ok(Math.abs(nEv.partStates.ncRetCross.dx - (-30.589849)) < 1e-4, `frame 68 ncRetCross.dx=${nEv.partStates.ncRetCross.dx}`);
        assert.ok(Math.abs(nEv.partStates.ncFirstRetInit.a - 0.235254) < 1e-6, `frame 68 ncFirstRetInit.a=${nEv.partStates.ncFirstRetInit.a}`);
        assert.ok(Math.abs(nEv.partStates.ncFirstRetInit.dx - (-30.589849)) < 1e-4, `frame 68 ncFirstRetInit.dx=${nEv.partStates.ncFirstRetInit.dx}`);
      }
    }

    // Plain-object globalThis.__INK_VIDEO_ASSETS fixture for initiallyVisible non-contiguous splice
    const plainObjAssetsSrc = `globalThis.__INK_VIDEO_ASSETS = ${JSON.stringify({
      order: crossAssets.order,
      anchors: crossAssets.anchors,
      parts: Object.fromEntries(
        Object.entries(crossAssets.parts).map(([k, v]) => [k, { kind: v.kind, box: v.box, ...(v.initiallyVisible ? { initiallyVisible: true } : {}) }]),
      ),
    })};\n`;
    const ncOvPlain = computeSubsetPartOverrides(crossEpisode, ncEp, crossCues, { assetsSrc: plainObjAssetsSrc });
    assert.deepEqual(ncOvPlain, ncOv, 'plain-object assetsSrc must match function assetsSrc overrides');

    // 3. Real Chrome parity across --scene s02, ?only=s02, and non-contiguous [s01, s03] (function & plain-object assetsSrc)
    const crossS02Path = path.join(TMP, 'cross-s02-stage.html');
    const crossFullPath = path.join(TMP, 'cross-full-stage.html');
    const crossNcPath = path.join(TMP, 'cross-nc-stage.html');
    const crossNcPlainPath = path.join(TMP, 'cross-nc-plain-stage.html');
    const ncStageHtml = buildVideoStageHtml({ episode: ncEp, fullEpisode: crossEpisode, assetsSrc: crossAssetsSrc, cues: crossCues });
    fs.writeFileSync(crossS02Path, buildVideoStageHtml({ episode: crossEpisode, assetsSrc: crossAssetsSrc, cues: crossCues, sceneId: 's02' }), 'utf8');
    fs.writeFileSync(crossFullPath, buildVideoStageHtml({ episode: crossEpisode, assetsSrc: crossAssetsSrc, cues: crossCues }), 'utf8');
    fs.writeFileSync(crossNcPath, ncStageHtml, 'utf8');
    fs.writeFileSync(crossNcPlainPath, buildVideoStageHtml({ episode: ncEp, fullEpisode: crossEpisode, assetsSrc: plainObjAssetsSrc, cues: crossCues }), 'utf8');

    // Sol 6.2 R4 counterexamples (VM boot & stage HTML setups)
    const runEmittedStageBootInVm = (stageHtml, assetsCode, querySearch) => {
      const scripts = [...stageHtml.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      const bootScript = scripts[scripts.length - 1];
      const bootVm = vm.createContext({
        Ink: {
          scene(def) { return def; },
          mount() { return {}; },
        },
        document: { getElementById() { return null; } },
        location: { search: querySearch || '' },
        URLSearchParams,
        console: { warn() {}, log() {}, error() {} },
      });
      bootVm.globalThis = bootVm;
      bootVm.window = bootVm;
      vm.runInContext(fs.readFileSync(stagePath, 'utf8'), bootVm, { filename: 'engine/video-stage.js' });
      vm.runInContext(assetsCode, bootVm, { filename: 'assets.js' });
      vm.runInContext(bootScript, bootVm, { filename: 'boot.js' });
      return bootVm;
    };

    const assertVisualFieldsClose = (actual, expected, label) => {
      assert.ok(Math.abs(actual.a - expected.a) < 1e-6, `${label} a: ${actual.a} != ${expected.a}`);
      assert.ok(Math.abs(actual.dx - expected.dx) < 1e-6, `${label} dx: ${actual.dx} != ${expected.dx}`);
      assert.ok(Math.abs(actual.dy - expected.dy) < 1e-6, `${label} dy: ${actual.dy} != ${expected.dy}`);
      assert.equal(actual.visible, expected.visible, `${label} visible`);
      assert.equal(actual.retired, expected.retired, `${label} retired`);
      assert.equal(actual.docked, expected.docked, `${label} docked`);
      assert.equal(actual.centered, expected.centered, `${label} centered`);
    };

    // Counterexample 1 (Major #1): ?only=s03 and ?only=s01 on pre-cut [s01, s03] stage (VM boot)
    const bootS03Vm = runEmittedStageBootInVm(ncStageHtml, crossAssetsSrc, '?only=s03');
    for (const [sceneT, fullT] of [[5 / 30, 4 + 5 / 30], [8 / 30, 4 + 8 / 30]]) {
      const fFull = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, crossAssets, false, {});
      const fBoot = bootS03Vm.Ink.video.evaluateFrame(bootS03Vm.__inkVideo.timeline, sceneT, crossAssets, false, {});
      for (const pid of ['ncRetCross', 'ncFirstRetInit', 'ncShowOutCross', 'ncShowIoCross', 's03Part']) {
        assertVisualFieldsClose(fBoot.partStates[pid], fFull.partStates[pid], `VM [s01,s03]?only=s03 t=${sceneT.toFixed(6)} ${pid}`);
      }
      if (Math.abs(sceneT - 5 / 30) < 1e-9) {
        assert.ok(Math.abs(fBoot.partStates.ncRetCross.a - 0.648834) < 1e-6);
        assert.ok(Math.abs(fBoot.partStates.ncRetCross.dx - (-14.046639)) < 1e-4);
        assert.equal(fBoot.partStates.ncRetCross.visible, true);
        assert.equal(fBoot.partStates.ncRetCross.retired, false);
        assert.ok(Math.abs(fBoot.partStates.ncFirstRetInit.a - 0.648834) < 1e-6);
      }
    }
    const bootS01Vm = runEmittedStageBootInVm(ncStageHtml, crossAssetsSrc, '?only=s01');
    const fBootS01 = bootS01Vm.Ink.video.evaluateFrame(bootS01Vm.__inkVideo.timeline, 1.95, crossAssets, false, {});
    assert.equal(fBootS01.partStates.ncRetCross.a, 1);
    assert.equal(fBootS01.partStates.ncRetCross.visible, true);

    // Counterexample 2 (Major #2): scene-keyed plain assets where ncFirstRetInit has initiallyVisible: false in s01 and true in s03
    const mkPlainSceneParts = (initVisS01Flag) => Object.fromEntries(
      Object.entries(crossAssets.parts).map(([k, v]) => [
        k,
        {
          kind: v.kind,
          box: v.box,
          ...((k === 'ncFirstRetInit' ? initVisS01Flag : Boolean(v.initiallyVisible)) ? { initiallyVisible: true } : {}),
        },
      ]),
    );
    const sceneKeyedPlainObj = {
      s01: { order: crossAssets.order, anchors: crossAssets.anchors, parts: mkPlainSceneParts(false) },
      s02: { order: crossAssets.order, anchors: crossAssets.anchors, parts: mkPlainSceneParts(false) },
      s03: { order: crossAssets.order, anchors: crossAssets.anchors, parts: mkPlainSceneParts(true) },
    };
    const sceneKeyedPlainSrc = `globalThis.__INK_VIDEO_ASSETS = ${JSON.stringify(sceneKeyedPlainObj)};\n`;
    const skOv = computeSubsetPartOverrides(crossEpisode, ncEp, crossCues, { assetsSrc: sceneKeyedPlainSrc });
    assert.deepEqual(
      computeSubsetPartOverrides(crossEpisode, ncEp, crossCues, { assets: sceneKeyedPlainObj }),
      skOv,
      'scene-keyed assets object and assetsSrc must produce identical overrides',
    );
    const skTl = vmCtx.Ink.video.compileTimeline(ncEp, crossCues);
    for (const [pid, ops] of Object.entries(skOv.partOps)) {
      skTl.partOps[pid] = ops.map((o) => ({ ...o }));
    }
    const skFrame10Full = vmCtx.Ink.video.evaluateFrame(fullTl, 10 / 30, sceneKeyedPlainObj.s01, false, {});
    const skFrame10Clip = vmCtx.Ink.video.evaluateFrame(skTl, 10 / 30, sceneKeyedPlainObj.s01, false, {});
    assert.equal(skFrame10Full.partStates.ncFirstRetInit.a, 0);
    assert.equal(skFrame10Full.partStates.ncFirstRetInit.visible, false);
    assert.equal(skFrame10Clip.partStates.ncFirstRetInit.a, 0, 's03 initiallyVisible must not leak into s01');
    assert.equal(skFrame10Clip.partStates.ncFirstRetInit.visible, false);
    for (const frame of [65, 68]) {
      const subT = frame / 30;
      const fullT = subT + 2.0;
      const fFull = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, sceneKeyedPlainObj.s03, false, {});
      const fClip = vmCtx.Ink.video.evaluateFrame(skTl, subT, sceneKeyedPlainObj.s03, false, {});
      assertVisualFieldsClose(fClip.partStates.ncFirstRetInit, fFull.partStates.ncFirstRetInit, `VM scene-keyed frame ${frame} ncFirstRetInit`);
    }
    const crossNcSceneKeyedPath = path.join(TMP, 'cross-nc-scene-keyed-stage.html');
    const ncSceneKeyedHtml = buildVideoStageHtml({ episode: ncEp, fullEpisode: crossEpisode, assetsSrc: sceneKeyedPlainSrc, cues: crossCues });
    fs.writeFileSync(crossNcSceneKeyedPath, ncSceneKeyedHtml, 'utf8');
    const skBootS03Vm = runEmittedStageBootInVm(ncSceneKeyedHtml, sceneKeyedPlainSrc, '?only=s03');
    for (const [sceneT, fullT] of [[5 / 30, 4 + 5 / 30], [8 / 30, 4 + 8 / 30]]) {
      const fFull = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, sceneKeyedPlainObj.s03, false, {});
      const fBoot = skBootS03Vm.Ink.video.evaluateFrame(skBootS03Vm.__inkVideo.timeline, sceneT, sceneKeyedPlainObj.s03, false, {});
      assertVisualFieldsClose(fBoot.partStates.ncFirstRetInit, fFull.partStates.ncFirstRetInit, `VM scene-keyed ?only=s03 t=${sceneT.toFixed(6)} ncFirstRetInit`);
    }

    // Counterexample 3 (Major #3): 0.7s enterDur reveal (3.9..4.6 -> 1.9..2.6) preserves < 0.7 easeOut side
    const crossEp07 = JSON.parse(JSON.stringify(crossEpisode));
    crossEp07.scenes[1].beats[0].subCues[2] = { at: 1.9, reveal: ['ncShowOutCross'], enterDur: 0.7 };
    const ncEp07 = { ...crossEp07, scenes: [crossEp07.scenes[0], crossEp07.scenes[2]] };
    const fullTl07 = vmCtx.Ink.video.compileTimeline(crossEp07, crossCues);
    const ncOv07 = computeSubsetPartOverrides(crossEp07, ncEp07, crossCues, { assets: crossAssets });
    const ncTl07 = vmCtx.Ink.video.compileTimeline(ncEp07, crossCues);
    for (const [pid, ops] of Object.entries(ncOv07.partOps)) {
      ncTl07.partOps[pid] = ops.map((o) => ({ ...o }));
    }
    const f07Full65 = vmCtx.Ink.video.evaluateFrame(fullTl07, 4 + 5 / 30, crossAssets, false, {});
    const f07Clip65 = vmCtx.Ink.video.evaluateFrame(ncTl07, 65 / 30, crossAssets, false, {});
    assert.ok(Math.abs(f07Full65.partStates.ncShowOutCross.a - 0.762769) < 1e-6);
    assertVisualFieldsClose(f07Clip65.partStates.ncShowOutCross, f07Full65.partStates.ncShowOutCross, 'VM 0.7s enterDur frame 65 ncShowOutCross');
    const crossNc07Path = path.join(TMP, 'cross-nc-07-stage.html');
    const nc07Html = buildVideoStageHtml({ episode: ncEp07, fullEpisode: crossEp07, assetsSrc: crossAssetsSrc, cues: crossCues });
    fs.writeFileSync(crossNc07Path, nc07Html, 'utf8');
    const boot07S03Vm = runEmittedStageBootInVm(nc07Html, crossAssetsSrc, '?only=s03');
    const f07Boot65 = boot07S03Vm.Ink.video.evaluateFrame(boot07S03Vm.__inkVideo.timeline, 5 / 30, crossAssets, false, {});
    assertVisualFieldsClose(f07Boot65.partStates.ncShowOutCross, f07Full65.partStates.ncShowOutCross, 'VM 0.7s enterDur ?only=s03 frame 65 ncShowOutCross');

    const evalSnap = async (page, t, sceneKey = null) => page.eval(`(async () => {
      await window.LL.ready;
      await window.LL.renderAt(${Number(t)});
      const rawAssets = typeof window.__INK_VIDEO_ASSETS === 'function' ? window.__INK_VIDEO_ASSETS() : window.__INK_VIDEO_ASSETS;
      const resolvedAssets = (${JSON.stringify(sceneKey)} && rawAssets && rawAssets[${JSON.stringify(sceneKey)}]) ? rawAssets[${JSON.stringify(sceneKey)}] : rawAssets;
      const ev = Ink.video.evaluateFrame(window.__inkVideo.timeline, ${Number(t)}, resolvedAssets, false, {});
      const out = {};
      for (const [k, v] of Object.entries(ev.partStates)) {
        out[k] = {
          visible: Boolean(v.visible),
          retired: Boolean(v.retired),
          docked: Boolean(v.docked),
          centered: Boolean(v.centered),
          a: Number(v.a || 0),
          dx: Number(v.dx || 0),
          dy: Number(v.dy || 0),
        };
      }
      return out;
    })()`);

    await withBrowser(async (browser) => {
      for (const url of [pathToFileURL(crossS02Path).toString(), `${pathToFileURL(crossFullPath).toString()}?only=s02`]) {
        const p = await browser.page(url, { cdpTimeoutMs: 120000 });
        try {
          const at0 = await evalSnap(p, 0.0);
          assert.ok(Math.abs(at0.overlapOut.a - 0.56742) < 1e-4, `Chrome overlapOut@0=${at0.overlapOut.a}`);
          assert.ok(Math.abs(at0.overlapIo.a - vmCaseA0.overlapIo.a) < 1e-4);
          assert.equal(at0.firstRetNoInit.a, 0);
          assert.ok(Math.abs(at0.firstRetInit.a - 0.98148) < 1e-4, `Chrome firstRetInit@0=${at0.firstRetInit.a}`);

          const at05 = await evalSnap(p, 0.5);
          for (const pid of ['overlapOut', 'overlapIo', 'firstRetNoInit', 'firstRetInit']) {
            assert.equal(at05[pid].a, 0, `Chrome ${pid} must reach 0 at t=0.5`);
            assert.equal(at05[pid].retired, true);
            assert.equal(at05[pid].visible, false);
          }
          assert.deepEqual(p.errors, []);
        } finally {
          await p.close();
        }
      }

      for (const ncUrl of [pathToFileURL(crossNcPath).toString(), pathToFileURL(crossNcPlainPath).toString()]) {
        const pNc = await browser.page(ncUrl, { cdpTimeoutMs: 120000 });
        try {
          for (const preT of [1.9, 1.99]) {
            const pre = await evalSnap(pNc, preT);
            assert.equal(pre.ncRetCross.visible, true);
            assert.equal(pre.ncRetCross.a, 1);
            assert.equal(pre.ncFirstRetInit.visible, true);
            assert.equal(pre.ncFirstRetInit.a, 1);
            assert.equal(pre.ncShowOutCross.visible, false);
            assert.equal(pre.ncShowOutCross.a, 0);
            assert.equal(pre.ncShowIoCross.visible, false);
            assert.equal(pre.ncShowIoCross.a, 0);
          }
          const at20 = await evalSnap(pNc, 2.0);
          assert.ok(Math.abs(at20.ncRetCross.a - 0.98148) < 1e-4, `Chrome ncRetCross@2.0=${at20.ncRetCross.a}`);
          assert.equal(at20.ncFirstRetNoInit.a, 0);
          assert.ok(Math.abs(at20.ncFirstRetInit.a - 0.98148) < 1e-4);
          assert.ok(Math.abs(at20.ncShowOutCross.a - vmCtx.Ink.video.evaluateFrame(fullTl, 4.0, crossAssets, false, {}).partStates.ncShowOutCross.a) < 1e-4);
          assert.ok(Math.abs(at20.ncShowIoCross.a - vmCtx.Ink.video.evaluateFrame(fullTl, 4.0, crossAssets, false, {}).partStates.ncShowIoCross.a) < 1e-4);

          const at22 = await evalSnap(pNc, 2.2);
          assert.ok(Math.abs(at22.ncRetCross.a - 0.5) < 1e-4, `Chrome ncRetCross@2.2=${at22.ncRetCross.a}`);
          assert.ok(Math.abs(at22.ncFirstRetInit.a - 0.5) < 1e-4);
          assert.ok(Math.abs(at22.ncShowOutCross.a - vmCtx.Ink.video.evaluateFrame(fullTl, 4.2, crossAssets, false, {}).partStates.ncShowOutCross.a) < 1e-4);
          assert.ok(Math.abs(at22.ncShowIoCross.a - vmCtx.Ink.video.evaluateFrame(fullTl, 4.2, crossAssets, false, {}).partStates.ncShowIoCross.a) < 1e-4);

          for (const frame of [65, 68]) {
            const subT = frame / 30;
            const fullT = subT + 2.0;
            const chromeSt = await evalSnap(pNc, subT);
            const fullSt = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, crossAssets, false, {}).partStates;
            for (const pid of ncParts) {
              assertVisualFieldsClose(chromeSt[pid], fullSt[pid], `Chrome frame ${frame} ${pid}`);
            }
          }

          const at25 = await evalSnap(pNc, 2.5);
          assert.equal(at25.ncRetCross.visible, false);
          assert.equal(at25.ncRetCross.retired, true);
          assert.equal(at25.ncRetCross.a, 0);
          assert.equal(at25.ncShowOutCross.visible, true);
          assert.equal(at25.ncShowOutCross.a, 1);

          const at27 = await evalSnap(pNc, 2.7);
          assert.equal(at27.ncShowIoCross.visible, true);
          assert.equal(at27.ncShowIoCross.a, 1);
          assert.deepEqual(pNc.errors, []);
        } finally {
          await pNc.close();
        }
      }

      // Chrome Counterexample 1 (Major #1): ?only=s03 on pre-cut [s01, s03] stage
      const pNcOnly3 = await browser.page(`${pathToFileURL(crossNcPath).toString()}?only=s03`, { cdpTimeoutMs: 120000 });
      try {
        for (const [sceneT, fullT] of [[5 / 30, 4 + 5 / 30], [8 / 30, 4 + 8 / 30]]) {
          const chromeSt = await evalSnap(pNcOnly3, sceneT);
          const fullSt = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, crossAssets, false, {}).partStates;
          for (const pid of ['ncRetCross', 'ncFirstRetInit', 'ncShowOutCross', 'ncShowIoCross', 's03Part']) {
            assertVisualFieldsClose(chromeSt[pid], fullSt[pid], `Chrome [s01,s03]?only=s03 t=${sceneT.toFixed(6)} ${pid}`);
          }
          if (Math.abs(sceneT - 5 / 30) < 1e-9) {
            assert.ok(Math.abs(chromeSt.ncRetCross.a - 0.648834) < 1e-6);
            assert.ok(Math.abs(chromeSt.ncRetCross.dx - (-14.046639)) < 1e-4);
            assert.equal(chromeSt.ncRetCross.visible, true);
            assert.equal(chromeSt.ncRetCross.retired, false);
            assert.ok(Math.abs(chromeSt.ncFirstRetInit.a - 0.648834) < 1e-6);
          }
        }
        assert.deepEqual(pNcOnly3.errors, []);
      } finally {
        await pNcOnly3.close();
      }

      // Chrome Counterexample 2 (Major #2): scene-keyed plain assets (initiallyVisible false in s01, true in s03)
      const pSk = await browser.page(pathToFileURL(crossNcSceneKeyedPath).toString(), { cdpTimeoutMs: 120000 });
      try {
        const skChrome10 = await evalSnap(pSk, 10 / 30, 's01');
        assert.equal(skChrome10.ncFirstRetInit.a, 0, 'Chrome s01 frame 10 ncFirstRetInit must stay hidden');
        assert.equal(skChrome10.ncFirstRetInit.visible, false);
        for (const frame of [65, 68]) {
          const subT = frame / 30;
          const fullT = subT + 2.0;
          const skChromeSt = await evalSnap(pSk, subT, 's03');
          const skFullSt = vmCtx.Ink.video.evaluateFrame(fullTl, fullT, sceneKeyedPlainObj.s03, false, {}).partStates;
          assertVisualFieldsClose(skChromeSt.ncFirstRetInit, skFullSt.ncFirstRetInit, `Chrome scene-keyed frame ${frame} ncFirstRetInit`);
        }
        assert.deepEqual(pSk.errors, []);
      } finally {
        await pSk.close();
      }

      // Chrome Counterexample 3 (Major #3): 0.7s enterDur reveal parity
      const p07 = await browser.page(pathToFileURL(crossNc07Path).toString(), { cdpTimeoutMs: 120000 });
      try {
        const ch07_65 = await evalSnap(p07, 65 / 30);
        assertVisualFieldsClose(ch07_65.ncShowOutCross, f07Full65.partStates.ncShowOutCross, 'Chrome 0.7s enterDur frame 65 ncShowOutCross');
        assert.ok(Math.abs(ch07_65.ncShowOutCross.a - 0.762769) < 1e-6);
        assert.deepEqual(p07.errors, []);
      } finally {
        await p07.close();
      }
    }, { cdpTimeoutMs: 120000 });
  });

  test('per-scene initiallyVisible does not leak across contiguous --first 2, non-contiguous [s01,s03], or gated [s01,s03,s04] in VM & Chrome', async () => {
    const stagePath = path.join(ROOT, 'engine', 'video-stage.js');
    const vmCtx = vm.createContext({ Ink: {}, console: { warn() {}, log() {}, error() {} } });
    vmCtx.globalThis = vmCtx;
    vmCtx.window = vmCtx;
    vm.runInContext(fs.readFileSync(stagePath, 'utf8'), vmCtx, { filename: 'engine/video-stage.js' });

    const runEmittedStageBootInVm = (stageHtml, assetsCode, querySearch) => {
      const scripts = [...stageHtml.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      const bootScript = scripts[scripts.length - 1];
      const bootVm = vm.createContext({
        Ink: {
          scene(def) { return def; },
          mount() { return {}; },
        },
        document: { getElementById() { return null; } },
        location: { search: querySearch || '' },
        URLSearchParams,
        console: { warn() {}, log() {}, error() {} },
      });
      bootVm.globalThis = bootVm;
      bootVm.window = bootVm;
      vm.runInContext(fs.readFileSync(stagePath, 'utf8'), bootVm, { filename: 'engine/video-stage.js' });
      vm.runInContext(assetsCode, bootVm, { filename: 'assets.js' });
      vm.runInContext(bootScript, bootVm, { filename: 'boot.js' });
      return bootVm;
    };

    const assertVisualFieldsClose = (actual, expected, label) => {
      assert.ok(Math.abs(actual.a - expected.a) < 1e-6, `${label} a: ${actual.a} != ${expected.a}`);
      assert.ok(Math.abs(actual.dx - expected.dx) < 1e-6, `${label} dx: ${actual.dx} != ${expected.dx}`);
      assert.ok(Math.abs(actual.dy - expected.dy) < 1e-6, `${label} dy: ${actual.dy} != ${expected.dy}`);
      assert.equal(actual.visible, expected.visible, `${label} visible`);
      assert.equal(actual.retired, expected.retired, `${label} retired`);
      assert.equal(actual.docked, expected.docked, `${label} docked`);
      assert.equal(actual.centered, expected.centered, `${label} centered`);
    };

    const evalSnap = async (page, t, sceneKey = null) => page.eval(`(async () => {
      await window.LL.ready;
      await window.LL.renderAt(${Number(t)});
      const rawAssets = typeof window.__INK_VIDEO_ASSETS === 'function' ? window.__INK_VIDEO_ASSETS() : window.__INK_VIDEO_ASSETS;
      const resolvedAssets = (${JSON.stringify(sceneKey)} && rawAssets && rawAssets[${JSON.stringify(sceneKey)}]) ? rawAssets[${JSON.stringify(sceneKey)}] : rawAssets;
      const ev = Ink.video.evaluateFrame(window.__inkVideo.timeline, ${Number(t)}, resolvedAssets, false, {});
      const out = {};
      for (const [k, v] of Object.entries(ev.partStates)) {
        out[k] = {
          visible: Boolean(v.visible),
          retired: Boolean(v.retired),
          docked: Boolean(v.docked),
          centered: Boolean(v.centered),
          a: Number(v.a || 0),
          dx: Number(v.dx || 0),
          dy: Number(v.dy || 0),
        };
      }
      return out;
    })()`);

    const applyOv = (tl, ov) => {
      for (const [pid, ops] of Object.entries(ov.partOps)) {
        tl.partOps[pid] = ops.map((o) => ({ ...o }));
      }
    };

    const mkPlainSceneAsset = (order, anchors, boxes, initSet) => ({
      order,
      anchors,
      parts: Object.fromEntries(order.map((pid) => {
        const b = boxes[pid];
        return [pid, {
          kind: 'figure',
          box: { ...b },
          plotBox: { ...b, edges: true },
          ...(initSet.has(pid) ? { initiallyVisible: true } : {}),
        }];
      })),
    });

    // Repro A & B: 3-scene fixture (s01: true, s02: false, s03: false)
    const order3 = ['retS02Part', 'revS03Part'];
    const boxes3 = {
      retS02Part: { x: 100, y: 120, w: 360, h: 200 },
      revS03Part: { x: 540, y: 120, w: 360, h: 200 },
    };
    const assets3Obj = {
      s01: mkPlainSceneAsset(order3, boxes3, boxes3, new Set(['retS02Part', 'revS03Part'])),
      s02: mkPlainSceneAsset(order3, boxes3, boxes3, new Set()),
      s03: mkPlainSceneAsset(order3, boxes3, boxes3, new Set()),
    };
    const assets3Src = `globalThis.__INK_VIDEO_ASSETS = ${JSON.stringify(assets3Obj)};\n`;

    const ep3 = {
      meta: { id: 'initvis-3s-ep', title: 'Per-scene initiallyVisible 3-scene probe' },
      scenes: [
        {
          id: 's01',
          title: 'Scene 1',
          layout: 'solo',
          beats: [{ id: 's01.a', narration: 'Scene one.', subCues: [], holds: { leadSec: 0, postSec: 2.0 } }],
        },
        {
          id: 's02',
          title: 'Scene 2',
          layout: 'solo',
          beats: [{
            id: 's02.a',
            narration: 'Retire part in scene two.',
            subCues: [{ at: 1.9, retire: ['retS02Part'] }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
        {
          id: 's03',
          title: 'Scene 3',
          layout: 'solo',
          beats: [{
            id: 's03.a',
            narration: 'Reveal part in scene three.',
            subCues: [{ at: 1.0, reveal: ['revS03Part'] }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
      ],
    };
    const cues3 = {
      schemaVersion: 1,
      scenes: {
        s01: { sceneId: 's01', startSec: 0, endSec: 2.0, durSec: 2.0 },
        s02: { sceneId: 's02', startSec: 2.0, endSec: 4.0, durSec: 2.0 },
        s03: { sceneId: 's03', startSec: 4.0, endSec: 6.0, durSec: 2.0 },
      },
      beats: {
        's01.a': { beatId: 's01.a', sceneId: 's01', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's02.a': { beatId: 's02.a', sceneId: 's02', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's03.a': { beatId: 's03.a', sceneId: 's03', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
      },
    };

    const fullTl3 = vmCtx.Ink.video.compileTimeline(ep3, cues3);

    // Repro A: Contiguous --first 2 ([s01, s02])
    const first2Ep = { ...ep3, scenes: ep3.scenes.slice(0, 2) };
    const ovFirst2 = computeSubsetPartOverrides(ep3, first2Ep, cues3, { assetsSrc: assets3Src });
    assert.deepEqual(
      computeSubsetPartOverrides(ep3, first2Ep, cues3, { assets: assets3Obj }),
      ovFirst2,
      'Repro A: assets and assetsSrc must yield identical overrides',
    );
    assert.equal(ovFirst2.partOps.retS02Part.some((op) => op.type === 'show' && op.t0 <= 0.01), false, 'j=0 must not inject synthetic show@0 for retS02Part');
    assert.equal(ovFirst2.partOps.revS03Part.some((op) => op.type === 'show' && op.t0 <= 10), false, 'j=0 must not inject synthetic show@0 for revS03Part');

    const first2Tl = vmCtx.Ink.video.compileTimeline(first2Ep, cues3);
    applyOv(first2Tl, ovFirst2);
    const first2Html = buildVideoStageHtml({ episode: first2Ep, fullEpisode: ep3, assetsSrc: assets3Src, cues: cues3 });
    const first2BootVm = runEmittedStageBootInVm(first2Html, assets3Src, '');
    const first2Only2BootVm = runEmittedStageBootInVm(first2Html, assets3Src, '?only=s02');

    for (const [subT, fullT, sKey] of [[1.0, 1.0, 's01'], [2.5, 2.5, 's02'], [118 / 30, 118 / 30, 's02']]) {
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl3, fullT, assets3Obj[sKey], false, {});
      const cEv = vmCtx.Ink.video.evaluateFrame(first2Tl, subT, assets3Obj[sKey], false, {});
      const bEv = first2BootVm.Ink.video.evaluateFrame(first2BootVm.__inkVideo.timeline, subT, assets3Obj[sKey], false, {});
      for (const pid of order3) {
        assertVisualFieldsClose(cEv.partStates[pid], fEv.partStates[pid], `Repro A VM clip t=${subT.toFixed(6)} ${pid}`);
        assertVisualFieldsClose(bEv.partStates[pid], fEv.partStates[pid], `Repro A VM boot t=${subT.toFixed(6)} ${pid}`);
      }
      if (sKey === 's02') {
        assert.equal(cEv.partStates.retS02Part.a, 0);
        assert.equal(cEv.partStates.retS02Part.visible, false);
        assert.equal(cEv.partStates.retS02Part.retired, false);
        assert.equal(cEv.partStates.revS03Part.a, 0);
        assert.equal(cEv.partStates.revS03Part.visible, false);
        assert.equal(cEv.partStates.revS03Part.retired, false);
      } else {
        assert.equal(cEv.partStates.retS02Part.a, 1);
        assert.equal(cEv.partStates.retS02Part.visible, true);
      }
    }
    for (const [onlyT, fullT] of [[0.5, 2.5], [58 / 30, 118 / 30]]) {
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl3, fullT, assets3Obj.s02, false, {});
      const oEv = first2Only2BootVm.Ink.video.evaluateFrame(first2Only2BootVm.__inkVideo.timeline, onlyT, assets3Obj.s02, false, {});
      for (const pid of order3) {
        assertVisualFieldsClose(oEv.partStates[pid], fEv.partStates[pid], `Repro A VM ?only=s02 t=${onlyT.toFixed(6)} ${pid}`);
      }
    }

    // Repro B: Non-contiguous [s01, s03] (no spurious _subsetGate retire)
    const nc13Ep = { ...ep3, scenes: [ep3.scenes[0], ep3.scenes[2]] };
    const ovNc13 = computeSubsetPartOverrides(ep3, nc13Ep, cues3, { assetsSrc: assets3Src });
    assert.equal(ovNc13.partOps.revS03Part.some((op) => op._subsetGate || op.type === 'retire'), false, 'Repro B: revS03Part must not emit spurious _subsetGate retire');

    const nc13Tl = vmCtx.Ink.video.compileTimeline(nc13Ep, cues3);
    applyOv(nc13Tl, ovNc13);
    const nc13Html = buildVideoStageHtml({ episode: nc13Ep, fullEpisode: ep3, assetsSrc: assets3Src, cues: cues3 });
    const nc13BootVm = runEmittedStageBootInVm(nc13Html, assets3Src, '');
    const nc13Only1BootVm = runEmittedStageBootInVm(nc13Html, assets3Src, '?only=s01');
    const nc13Only3BootVm = runEmittedStageBootInVm(nc13Html, assets3Src, '?only=s03');

    for (const [subT, fullT, sKey] of [[1.0, 1.0, 's01'], [2.1, 4.1, 's03'], [3.5, 5.5, 's03']]) {
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl3, fullT, assets3Obj[sKey], false, {});
      const cEv = vmCtx.Ink.video.evaluateFrame(nc13Tl, subT, assets3Obj[sKey], false, {});
      const bEv = nc13BootVm.Ink.video.evaluateFrame(nc13BootVm.__inkVideo.timeline, subT, assets3Obj[sKey], false, {});
      assertVisualFieldsClose(cEv.partStates.revS03Part, fEv.partStates.revS03Part, `Repro B VM clip t=${subT} revS03Part`);
      assertVisualFieldsClose(bEv.partStates.revS03Part, fEv.partStates.revS03Part, `Repro B VM boot t=${subT} revS03Part`);
      if (subT === 2.1) {
        assert.equal(cEv.partStates.revS03Part.a, 0);
        assert.equal(cEv.partStates.revS03Part.visible, false);
        assert.equal(cEv.partStates.revS03Part.retired, false, 'Repro B: must not set retired=true before reveal in s03');
      } else {
        assert.equal(cEv.partStates.revS03Part.a, 1);
        assert.equal(cEv.partStates.revS03Part.visible, true);
        assert.equal(cEv.partStates.revS03Part.retired, false);
      }
    }
    assertVisualFieldsClose(
      nc13Only1BootVm.Ink.video.evaluateFrame(nc13Only1BootVm.__inkVideo.timeline, 1.0, assets3Obj.s01, false, {}).partStates.revS03Part,
      vmCtx.Ink.video.evaluateFrame(fullTl3, 1.0, assets3Obj.s01, false, {}).partStates.revS03Part,
      'Repro B VM ?only=s01 t=1.0 revS03Part',
    );
    for (const [onlyT, fullT] of [[0.1, 4.1], [1.5, 5.5]]) {
      assertVisualFieldsClose(
        nc13Only3BootVm.Ink.video.evaluateFrame(nc13Only3BootVm.__inkVideo.timeline, onlyT, assets3Obj.s03, false, {}).partStates.revS03Part,
        vmCtx.Ink.video.evaluateFrame(fullTl3, fullT, assets3Obj.s03, false, {}).partStates.revS03Part,
        `Repro B VM ?only=s03 t=${onlyT} revS03Part`,
      );
    }

    // Repro C: 4-scene [s01, s03, s04] (s03: true, s01/s02/s04: false), both without & with prior ops before s03
    const order4 = ['partNoPrior', 'partPriorS02Retire', 'partPriorS01Op'];
    const boxes4 = {
      partNoPrior: { x: 100, y: 120, w: 340, h: 180 },
      partPriorS02Retire: { x: 480, y: 120, w: 340, h: 180 },
      partPriorS01Op: { x: 860, y: 120, w: 340, h: 180 },
    };
    const assets4Obj = {
      s01: mkPlainSceneAsset(order4, boxes4, boxes4, new Set()),
      s02: mkPlainSceneAsset(order4, boxes4, boxes4, new Set()),
      s03: mkPlainSceneAsset(order4, boxes4, boxes4, new Set(order4)),
      s04: mkPlainSceneAsset(order4, boxes4, boxes4, new Set()),
    };
    const assets4Src = `globalThis.__INK_VIDEO_ASSETS = ${JSON.stringify(assets4Obj)};\n`;

    const ep4 = {
      meta: { id: 'initvis-4s-ep', title: 'Contiguous successor after gated scene probe' },
      scenes: [
        {
          id: 's01',
          title: 'Scene 1',
          layout: 'solo',
          beats: [{
            id: 's01.a',
            narration: 'Reveal and retire partPriorS01Op in s01.',
            subCues: [
              { at: 0.5, reveal: ['partPriorS01Op'] },
              { at: 1.0, retire: ['partPriorS01Op'] },
            ],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
        {
          id: 's02',
          title: 'Scene 2 (omitted)',
          layout: 'solo',
          beats: [{
            id: 's02.a',
            narration: 'Crossing retire for partPriorS02Retire in s02.',
            subCues: [{ at: 1.9, retire: ['partPriorS02Retire'] }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
        {
          id: 's03',
          title: 'Scene 3 (initiallyVisible=true)',
          layout: 'solo',
          beats: [{ id: 's03.a', narration: 'Scene three.', subCues: [], holds: { leadSec: 0, postSec: 2.0 } }],
        },
        {
          id: 's04',
          title: 'Scene 4 (initiallyVisible=false)',
          layout: 'solo',
          beats: [{
            id: 's04.a',
            narration: 'Reveal all three parts in s04.',
            subCues: [{ at: 1.5, reveal: order4 }],
            holds: { leadSec: 0, postSec: 2.0 },
          }],
        },
      ],
    };
    const cues4 = {
      schemaVersion: 1,
      scenes: {
        s01: { sceneId: 's01', startSec: 0, endSec: 2.0, durSec: 2.0 },
        s02: { sceneId: 's02', startSec: 2.0, endSec: 4.0, durSec: 2.0 },
        s03: { sceneId: 's03', startSec: 4.0, endSec: 6.0, durSec: 2.0 },
        s04: { sceneId: 's04', startSec: 6.0, endSec: 8.0, durSec: 2.0 },
      },
      beats: {
        's01.a': { beatId: 's01.a', sceneId: 's01', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's02.a': { beatId: 's02.a', sceneId: 's02', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's03.a': { beatId: 's03.a', sceneId: 's03', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
        's04.a': { beatId: 's04.a', sceneId: 's04', durSec: 2.0, leadSec: 0, holdSec: 2.0, clauses: [], pauses: [] },
      },
    };

    const fullTl4 = vmCtx.Ink.video.compileTimeline(ep4, cues4);
    const nc134Ep = { ...ep4, scenes: [ep4.scenes[0], ep4.scenes[2], ep4.scenes[3]] };
    const ovNc134 = computeSubsetPartOverrides(ep4, nc134Ep, cues4, { assetsSrc: assets4Src });
    assert.deepEqual(
      computeSubsetPartOverrides(ep4, nc134Ep, cues4, { assets: assets4Obj }),
      ovNc134,
      'Repro C: assets and assetsSrc must yield identical overrides',
    );
    assert.equal(ovNc134.partOps.partNoPrior.filter((op) => op._subsetGate).length, 0, 'partNoPrior must not emit gate');
    assert.deepEqual(
      ovNc134.partOps.partPriorS02Retire.filter((op) => op._subsetGate).map((op) => op.t0),
      [2.000001, 4.000001],
      'partPriorS02Retire must gate s03 and re-gate contiguous s04',
    );
    assert.deepEqual(
      ovNc134.partOps.partPriorS01Op.filter((op) => op._subsetGate).map((op) => op.t0),
      [2.000001, 4.000001],
      'partPriorS01Op must gate s03 and re-gate contiguous s04',
    );

    const nc134Tl = vmCtx.Ink.video.compileTimeline(nc134Ep, cues4);
    applyOv(nc134Tl, ovNc134);
    const nc134Html = buildVideoStageHtml({ episode: nc134Ep, fullEpisode: ep4, assetsSrc: assets4Src, cues: cues4 });
    const nc134BootVm = runEmittedStageBootInVm(nc134Html, assets4Src, '');
    const nc134Only3BootVm = runEmittedStageBootInVm(nc134Html, assets4Src, '?only=s03');
    const nc134Only4BootVm = runEmittedStageBootInVm(nc134Html, assets4Src, '?only=s04');

    for (const [subT, fullT, sKey] of [[0.5, 0.5, 's01'], [2.1, 4.1, 's03'], [4.5, 6.5, 's04'], [5.95, 7.95, 's04']]) {
      const fEv = vmCtx.Ink.video.evaluateFrame(fullTl4, fullT, assets4Obj[sKey], false, {});
      const cEv = vmCtx.Ink.video.evaluateFrame(nc134Tl, subT, assets4Obj[sKey], false, {});
      const bEv = nc134BootVm.Ink.video.evaluateFrame(nc134BootVm.__inkVideo.timeline, subT, assets4Obj[sKey], false, {});
      for (const pid of order4) {
        assertVisualFieldsClose(cEv.partStates[pid], fEv.partStates[pid], `Repro C VM clip t=${subT} ${pid}`);
        assertVisualFieldsClose(bEv.partStates[pid], fEv.partStates[pid], `Repro C VM boot t=${subT} ${pid}`);
      }
      if (subT === 0.5) {
        for (const pid of order4) {
          assert.equal(cEv.partStates[pid].a, 0);
          assert.equal(cEv.partStates[pid].visible, false);
          assert.equal(cEv.partStates[pid].retired, false);
        }
      } else if (subT === 2.1) {
        assert.equal(cEv.partStates.partNoPrior.a, 1);
        assert.equal(cEv.partStates.partNoPrior.visible, true);
        assert.ok(cEv.partStates.partPriorS02Retire.a > 0.5);
        assert.equal(cEv.partStates.partPriorS02Retire.visible, true);
        assert.equal(cEv.partStates.partPriorS02Retire.retired, false);
        assert.equal(cEv.partStates.partPriorS01Op.a, 0);
        assert.equal(cEv.partStates.partPriorS01Op.visible, false);
        assert.equal(cEv.partStates.partPriorS01Op.retired, true);
      } else if (subT === 4.5) {
        for (const pid of order4) {
          assert.equal(cEv.partStates[pid].a, 0, `Repro C s04 t=4.5 ${pid} must stay hidden`);
          assert.equal(cEv.partStates[pid].visible, false);
        }
        assert.equal(cEv.partStates.partNoPrior.retired, false);
        assert.equal(cEv.partStates.partPriorS02Retire.retired, true);
        assert.equal(cEv.partStates.partPriorS01Op.retired, true);
      } else if (subT === 5.95) {
        for (const pid of order4) {
          assert.equal(cEv.partStates[pid].a, 1);
          assert.equal(cEv.partStates[pid].visible, true);
          assert.equal(cEv.partStates[pid].retired, false);
        }
      }
    }
    for (const pid of order4) {
      assertVisualFieldsClose(
        nc134Only3BootVm.Ink.video.evaluateFrame(nc134Only3BootVm.__inkVideo.timeline, 0.1, assets4Obj.s03, false, {}).partStates[pid],
        vmCtx.Ink.video.evaluateFrame(fullTl4, 4.1, assets4Obj.s03, false, {}).partStates[pid],
        `Repro C VM ?only=s03 t=0.1 ${pid}`,
      );
      assertVisualFieldsClose(
        nc134Only4BootVm.Ink.video.evaluateFrame(nc134Only4BootVm.__inkVideo.timeline, 0.5, assets4Obj.s04, false, {}).partStates[pid],
        vmCtx.Ink.video.evaluateFrame(fullTl4, 6.5, assets4Obj.s04, false, {}).partStates[pid],
        `Repro C VM ?only=s04 t=0.5 ${pid}`,
      );
    }

    // Real Chrome parity for Repro A, Repro B, and Repro C
    const first2StagePath = path.join(TMP, 'initvis-first2-stage.html');
    const nc13StagePath = path.join(TMP, 'initvis-nc13-stage.html');
    const nc134StagePath = path.join(TMP, 'initvis-nc134-stage.html');
    fs.writeFileSync(first2StagePath, first2Html, 'utf8');
    fs.writeFileSync(nc13StagePath, nc13Html, 'utf8');
    fs.writeFileSync(nc134StagePath, nc134Html, 'utf8');

    await withBrowser(async (browser) => {
      const pFirst2 = await browser.page(pathToFileURL(first2StagePath).toString(), { cdpTimeoutMs: 120000 });
      try {
        for (const [subT, fullT, sKey] of [[1.0, 1.0, 's01'], [2.5, 2.5, 's02'], [118 / 30, 118 / 30, 's02']]) {
          const chSt = await evalSnap(pFirst2, subT, sKey);
          const fSt = vmCtx.Ink.video.evaluateFrame(fullTl3, fullT, assets3Obj[sKey], false, {}).partStates;
          for (const pid of order3) {
            assertVisualFieldsClose(chSt[pid], fSt[pid], `Chrome Repro A t=${subT.toFixed(6)} ${pid}`);
          }
          if (sKey === 's02') {
            assert.equal(chSt.retS02Part.a, 0);
            assert.equal(chSt.retS02Part.visible, false);
            assert.equal(chSt.retS02Part.retired, false);
            assert.equal(chSt.revS03Part.a, 0);
            assert.equal(chSt.revS03Part.visible, false);
            assert.equal(chSt.revS03Part.retired, false);
          }
        }
        assert.deepEqual(pFirst2.errors, []);
      } finally {
        await pFirst2.close();
      }

      const pNc13 = await browser.page(pathToFileURL(nc13StagePath).toString(), { cdpTimeoutMs: 120000 });
      try {
        for (const [subT, fullT, sKey] of [[1.0, 1.0, 's01'], [2.1, 4.1, 's03'], [3.5, 5.5, 's03']]) {
          const chSt = await evalSnap(pNc13, subT, sKey);
          const fSt = vmCtx.Ink.video.evaluateFrame(fullTl3, fullT, assets3Obj[sKey], false, {}).partStates;
          assertVisualFieldsClose(chSt.revS03Part, fSt.revS03Part, `Chrome Repro B t=${subT} revS03Part`);
          if (subT === 2.1) {
            assert.equal(chSt.revS03Part.a, 0);
            assert.equal(chSt.revS03Part.visible, false);
            assert.equal(chSt.revS03Part.retired, false);
          }
        }
        assert.deepEqual(pNc13.errors, []);
      } finally {
        await pNc13.close();
      }

      const pNc134 = await browser.page(pathToFileURL(nc134StagePath).toString(), { cdpTimeoutMs: 120000 });
      try {
        for (const [subT, fullT, sKey] of [[0.5, 0.5, 's01'], [2.1, 4.1, 's03'], [4.5, 6.5, 's04'], [5.95, 7.95, 's04']]) {
          const chSt = await evalSnap(pNc134, subT, sKey);
          const fSt = vmCtx.Ink.video.evaluateFrame(fullTl4, fullT, assets4Obj[sKey], false, {}).partStates;
          for (const pid of order4) {
            assertVisualFieldsClose(chSt[pid], fSt[pid], `Chrome Repro C t=${subT} ${pid}`);
          }
          if (subT === 4.5) {
            for (const pid of order4) {
              assert.equal(chSt[pid].a, 0);
              assert.equal(chSt[pid].visible, false);
            }
          }
        }
        assert.deepEqual(pNc134.errors, []);
      } finally {
        await pNc134.close();
      }
    }, { cdpTimeoutMs: 120000 });
  });

  test('real headless Chrome hides deferred/retired-before parts on sliced clips, --scene, ?only=, cloud stage, and buildVideoClip --first 1', async () => {
    const fx = createMultiSceneSubsetFixture();
    const subset1Ep = { ...fx.episode, scenes: fx.episode.scenes.slice(0, 1) };

    const stageClipHtml = buildVideoStageHtml({
      episode: subset1Ep,
      fullEpisode: fx.episode,
      assetsSrc: fx.assetsSrc,
      cues: fx.cues,
      numbers: fx.numbers,
    });
    const stageScene2Html = buildVideoStageHtml({
      episode: fx.episode,
      assetsSrc: fx.assetsSrc,
      cues: fx.cues,
      numbers: fx.numbers,
      sceneId: 's02',
    });
    const stageFullHtml = buildVideoStageHtml({
      episode: fx.episode,
      assetsSrc: fx.assetsSrc,
      cues: fx.cues,
      numbers: fx.numbers,
    });

    const clipStagePath = path.join(TMP, 'subset-first1-stage.html');
    const scene2StagePath = path.join(TMP, 'subset-scene2-stage.html');
    const fullStagePath = path.join(TMP, 'subset-full-stage.html');
    fs.writeFileSync(clipStagePath, stageClipHtml, 'utf8');
    fs.writeFileSync(scene2StagePath, stageScene2Html, 'utf8');
    fs.writeFileSync(fullStagePath, stageFullHtml, 'utf8');

    const cloudStaged = stageCloudRenderDir({
      episode: subset1Ep,
      fullEpisode: fx.episode,
      assetsSrc: fx.assetsSrc,
      cues: fx.cues,
      numbers: fx.numbers,
    });

    const evalVisibilityAt = async (page, t) => page.eval(`(async () => {
      await window.LL.ready;
      await window.LL.renderAt(${Number(t)});
      const ctrl = window.__inkVideo.ctrl;
      const fr = ctrl && typeof ctrl.frame === 'function' ? ctrl.frame : null;
      const root = document.getElementById('stage-root');
      const states = {};
      if (fr && fr.partStates) {
        for (const [k, v] of Object.entries(fr.partStates)) {
          states[k] = { visible: Boolean(v.visible), retired: Boolean(v.retired), docked: Boolean(v.docked) };
        }
      } else {
        const assets = window.__INK_VIDEO_ASSETS();
        const ev = Ink.video.evaluateFrame(window.__inkVideo.timeline, ${Number(t)}, assets, false, {});
        for (const [k, v] of Object.entries(ev.partStates)) {
          states[k] = { visible: Boolean(v.visible), retired: Boolean(v.retired), docked: Boolean(v.docked) };
        }
      }
      const evNow = Ink.video.evaluateFrame(window.__inkVideo.timeline, ${Number(t)}, window.__INK_VIDEO_ASSETS(), false, {});
      const activeParts = Object.entries(evNow.partStates).filter(([, s]) => s.visible).map(([k]) => k);
      return { states, activeParts, dur: window.LL.duration };
    })()`);

    try {
      await withBrowser(async (browser) => {
        // 1. Sliced --first 1 stage + cloud staged stage
        for (const url of [pathToFileURL(clipStagePath).toString(), pathToFileURL(cloudStaged.stageHtmlPath).toString()]) {
          const p1 = await browser.page(url, { cdpTimeoutMs: 120000 });
          try {
            for (const t of [0, 1.5, 2.7]) {
              const res = await evalVisibilityAt(p1, t);
              assert.equal(res.states.partB.visible, false, `partB must be hidden in s01 at t=${t}`);
              assert.equal(res.states.partC.visible, false, `partC must be hidden in s01 at t=${t}`);
              assert.equal(res.activeParts.includes('partB'), false);
              assert.equal(res.activeParts.includes('partC'), false);
              assert.equal(res.states.partA.visible, true, `partA must be visible in s01 at t=${t}`);
              assert.equal(res.states.bgMark.visible, true, `unmanaged bgMark must stay visible in s01 at t=${t}`);
              assert.equal(res.states.banner.visible, true, `initiallyVisible banner must stay visible in s01 at t=${t}`);
            }
            assert.deepEqual(p1.errors, []);
          } finally {
            await p1.close();
          }
        }

        // 2. --scene s02 stage
        const p2 = await browser.page(pathToFileURL(scene2StagePath), { cdpTimeoutMs: 120000 });
        try {
          const atMid = await evalVisibilityAt(p2, 1.0);
          assert.equal(atMid.states.partC.visible, false, 'deferred partC must be hidden in s02');
          assert.equal(atMid.states.partRetireInS01.visible, false, 'part retired in s01 must stay hidden in s02');
          assert.equal(atMid.states.partB.visible, true, 'partB must be visible in s02');
          assert.equal(atMid.states.partDockCarry.visible, true, 'carried-in docked part must stay visible in s02');
          assert.equal(atMid.states.partDockCarry.docked, true, 'carried-in docked part must remain docked');
          assert.equal(atMid.states.partCarry.visible, false, 'carried-in partCarry retired by s02 cut');
          assert.equal(atMid.states.banner.visible, false, 'banner retired in s02 must be hidden by t=1.0');
          assert.deepEqual(p2.errors, []);
        } finally {
          await p2.close();
        }

        // 3. Runtime ?only=s01 and ?only=s02 on full multi-scene stage.html
        const pOnly1 = await browser.page(`${pathToFileURL(fullStagePath).toString()}?only=s01`, { cdpTimeoutMs: 120000 });
        try {
          for (const t of [0, 2.6]) {
            const res = await evalVisibilityAt(pOnly1, t);
            assert.equal(res.states.partB.visible, false, `?only=s01 must hide partB at t=${t}`);
            assert.equal(res.states.partC.visible, false, `?only=s01 must hide partC at t=${t}`);
            assert.equal(res.states.partA.visible, true);
            assert.equal(res.states.bgMark.visible, true);
            assert.equal(res.states.banner.visible, true);
          }
          assert.deepEqual(pOnly1.errors, []);
        } finally {
          await pOnly1.close();
        }

        const pOnly2 = await browser.page(`${pathToFileURL(fullStagePath).toString()}?only=s02`, { cdpTimeoutMs: 120000 });
        try {
          const res = await evalVisibilityAt(pOnly2, 1.0);
          assert.equal(res.states.partC.visible, false, '?only=s02 must hide partC');
          assert.equal(res.states.partRetireInS01.visible, false, '?only=s02 must hide part retired in s01');
          assert.equal(res.states.partB.visible, true);
          assert.equal(res.states.partDockCarry.visible, true);
          assert.deepEqual(pOnly2.errors, []);
        } finally {
          await pOnly2.close();
        }
      }, { cdpTimeoutMs: 120000 });
    } finally {
      cloudStaged.cleanup();
    }

    // 4. End-to-end buildVideoClip --first 1 --draft on disk
    const clipEpDir = path.join(TMP, 'subset-clip-ep');
    fs.mkdirSync(clipEpDir, { recursive: true });
    fs.writeFileSync(path.join(clipEpDir, 'episode.json'), JSON.stringify(fx.episode, null, 2), 'utf8');
    fs.writeFileSync(path.join(clipEpDir, 'assets.js'), fx.assetsSrc, 'utf8');
    const clipOut = path.join(clipEpDir, 'out', 'clip-first1.mp4');
    const clipRes = await buildVideoClip(clipEpDir, {
      first: 1,
      draft: true,
      fps: 4,
      workers: 1,
      out: clipOut,
    });
    assert.equal(fs.existsSync(clipOut), true);
    assert.ok(clipRes.bytes > 1000 && clipRes.durSec > 5.0 && clipRes.durSec < 8.0, `expected s01 draft clip duration ~6.67s (far shorter than full 3-scene ~14s), got ${clipRes.durSec}`);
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
