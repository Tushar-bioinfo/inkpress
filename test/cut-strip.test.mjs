#!/usr/bin/env node
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../cli/main.mjs';
import { withBrowser } from '../tools/chrome.mjs';
import {
  collectTimelineCuts,
  initVideoEpisode,
  narrateVideoEpisode,
  runVideo,
  verifyVideoEpisode,
} from '../cli/video.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PROBE_CHECK = path.join(ROOT, 'tools', 'probe-check.mjs');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-cut-strip-test-'));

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

function readPngHeader(filePath) {
  const buf = fs.readFileSync(filePath);
  const magicOk = buf.length > 64
    && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
  const ihdrType = buf.toString('latin1', 12, 16);
  const width = ihdrType === 'IHDR' ? buf.readUInt32BE(16) : 0;
  const height = ihdrType === 'IHDR' ? buf.readUInt32BE(20) : 0;
  return { magicOk, ihdrType, width, height, bytes: buf.length };
}

async function captureRunVideo(argv) {
  const origLog = console.log;
  const lines = [];
  console.log = (...args) => lines.push(args.join(' '));
  try {
    const code = await runVideo(argv);
    return { code, stdout: lines.join('\n') };
  } finally {
    console.log = origLog;
  }
}

describe('ink video verify --strip cut-boundary contact strip', () => {
  test('collectTimelineCuts handles 0 cuts, scene boundaries, cut shot verbs, deduplication, and clamping', () => {
    assert.deepEqual(
      collectTimelineCuts({ dur: 5.0, sceneRanges: [{ id: 's01', start: 0, end: 5 }], shotOps: [{ t: 1, verb: 'lean' }] }),
      [],
    );

    const cuts = collectTimelineCuts({
      dur: 10.0,
      sceneRanges: [
        { id: 's01', start: 0, end: 4.0 },
        { id: 's02', start: 4.0, end: 10.0 },
      ],
      shotOps: [
        { t: 0.05, verb: 'cut', beatId: 's01.a', target: 'p1' },
        { t: 4.0, verb: 'cut', beatId: 's02.a', target: 'p2' }, // coincides with s01->s02 boundary
        { t: 9.95, verb: 'cut', beatId: 's02.b', target: 'p3' },
      ],
    });
    assert.equal(cuts.length, 3);
    assert.deepEqual(cuts.map((c) => [c.index, c.kind, c.t, c.beforeT, c.afterT]), [
      [1, 'shot-cut', 0.05, 0, 0.15],
      [2, 'scene-boundary+shot-cut', 4.0, 3.9, 4.1],
      [3, 'shot-cut', 9.95, 9.85, 10.0],
    ]);
  });

  test('verify --strip writes <ep-dir>/out/stills/cut-strip.png with 2*cuts frames in 1 Chrome boot & reports --json summary', async () => {
    const epDir = path.join(TMP, 'strip-multi-cut');
    initVideoEpisode('strip-multi-cut', { out: epDir });
    const epPath = path.join(epDir, 'episode.json');
    const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));

    // Split scaffold's two beats into two scenes so we have:
    // 1) scene boundary s01 -> s02
    // 2) s02.a clause:0 cut shot verb (0.3s after s02 start)
    // Total = 2 distinct cuts -> 4 frames in cut-strip.png
    const beat1 = ep.scenes[0].beats[0];
    const beat2 = { ...ep.scenes[0].beats[1], id: 's02.a' };
    ep.scenes = [
      { ...ep.scenes[0], id: 's01', beats: [beat1] },
      { id: 's02', title: 'Symbolic view', layout: 'solo', beats: [beat2] },
    ];
    ep.meta.angles = {
      logical: ['s01.a'],
      mathematical: ['s02.a'],
      visual: ['s01.a'],
      geometrical: ['s02.a'],
    };
    ep.class.moves[1].beatId = 's02.a';
    ep.class.moves[1].audioBeat = 's02.a';
    fs.writeFileSync(epPath, JSON.stringify(ep, null, 2) + '\n', 'utf8');

    let browserCalls = 0;
    const spyWithBrowser = async (fn, opts) => {
      browserCalls++;
      return withBrowser(fn, opts);
    };

    const res = await verifyVideoEpisode(epDir, {
      draft: true,
      strip: true,
      withBrowserFn: spyWithBrowser,
    });
    assert.equal(browserCalls, 1, 'verify --strip must reuse ONE Chrome boot');
    assert.equal(res.ok, true, `verify fails: static=${JSON.stringify(res.static.fails)} visual=${JSON.stringify(res.visual?.fails)}`);
    const expectedStripPath = path.join(epDir, 'out', 'stills', 'cut-strip.png');
    assert.equal(res.cutStripPath, expectedStripPath);
    assert.ok(res.cutStrip && res.cutStrip.enabled === true);
    assert.equal(res.cutStrip.cutCount, 2);
    assert.equal(res.cutStrip.frameCount, 4);
    assert.equal(res.cutStrip.frameCount, res.cutStrip.cutCount * 2);
    assert.equal(fs.existsSync(expectedStripPath), true, 'cut-strip.png must exist');

    const hdr = readPngHeader(expectedStripPath);
    assert.equal(hdr.magicOk, true, 'cut-strip.png must have valid PNG magic bytes');
    assert.equal(hdr.ihdrType, 'IHDR');
    assert.equal(hdr.width, 1328);
    assert.ok(hdr.height >= 800, `expected 2-row strip height >= 800, got ${hdr.height}`);

    // Remove strip and verify CLI `--strip --json` recreates it cleanly with exact counts + timestamps
    fs.rmSync(expectedStripPath, { force: true });
    const cliJson = await captureRunVideo(['verify', epDir, '--draft', '--strip', '--json']);
    assert.equal(cliJson.code, 0, cliJson.stdout);
    const parsed = JSON.parse(cliJson.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.cutStripPath, expectedStripPath);
    assert.equal(parsed.cutStrip.cutCount, 2);
    assert.equal(parsed.cutStrip.frameCount, 4);
    assert.equal(parsed.cutStrip.cuts.length, 2);
    assert.equal(parsed.cutStrip.cuts[0].kind, 'scene-boundary');
    assert.equal(parsed.cutStrip.cuts[1].kind, 'shot-cut');
    for (const c of parsed.cutStrip.cuts) {
      assert.ok(Math.abs(c.beforeT - Math.max(0, c.t - 0.1)) < 0.002);
      assert.ok(Math.abs(c.afterT - (c.t + 0.1)) < 0.002);
    }
    assert.equal(fs.existsSync(expectedStripPath), true);
  });

  test('verify --strip on 0-cut episode prints clear message, exits 0, and writes no cut-strip.png; usage documents --strip', async () => {
    const zeroDir = path.join(TMP, 'strip-zero-cut');
    initVideoEpisode('strip-zero-cut', { out: zeroDir });
    const epPath = path.join(zeroDir, 'episode.json');
    const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    // Keep both scaffolded beats in a single scene s01 so assets.js stays clean,
    // and replace s01.b's `cut` shot verb with explicit retire + reveal so cutCount === 0.
    ep.scenes[0].beats[1].subCues[0] = {
      at: 'clause:0',
      retire: ['groupProp'],
      reveal: ['formulaEq', 'pourTray', 'capacityJar'],
      shot: { verb: 'back' },
    };
    fs.writeFileSync(epPath, JSON.stringify(ep, null, 2) + '\n', 'utf8');

    const zeroStripPath = path.join(zeroDir, 'out', 'stills', 'cut-strip.png');
    const textRun = await captureRunVideo(['verify', zeroDir, '--draft', '--strip']);
    assert.equal(textRun.code, 0, textRun.stdout);
    assert.match(textRun.stdout, /cut-strip skipped.*No cuts found \(0 scene boundaries, 0 cut shot verbs\)/i);
    assert.equal(fs.existsSync(zeroStripPath), false, '0-cut episode must NOT write cut-strip.png');

    const jsonRun = await captureRunVideo(['verify', zeroDir, '--draft', '--strip', '--json']);
    assert.equal(jsonRun.code, 0, jsonRun.stdout);
    const parsed = JSON.parse(jsonRun.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.cutStripPath, null);
    assert.equal(parsed.cutStrip.cutCount, 0);
    assert.equal(parsed.cutStrip.frameCount, 0);
    assert.deepEqual(parsed.cutStrip.cuts, []);
    assert.equal(fs.existsSync(zeroStripPath), false, '0-cut episode --json must NOT write cut-strip.png');

    // Usage strings document --strip
    const helpRes = await captureRunVideo(['--help']);
    assert.equal(helpRes.code, 0);
    assert.match(helpRes.stdout, /verify[^\n]*--strip/);
    const verifyUsage = await captureRunVideo(['verify']);
    assert.equal(verifyUsage.code, 1);
    assert.match(verifyUsage.stdout, /--strip/);
  });

  test('cli/main.mjs parseArgs treats bare --strip as boolean flag without swallowing positional args', () => {
    const afterPos = parseArgs(['verify', 'ep-dir', '--strip']);
    assert.deepEqual(afterPos.pos, ['verify', 'ep-dir']);
    assert.equal(afterPos.flags.strip, true);

    const beforePos = parseArgs(['verify', '--strip', 'ep-dir']);
    assert.deepEqual(beforePos.pos, ['verify', 'ep-dir']);
    assert.equal(beforePos.flags.strip, true);
  });

  test('tools/probe-check.mjs strip fails closed on a 0-cut episode even when a stale cut-strip.png is on disk', async () => {
    const zeroDir = path.join(TMP, 'probe-stale-zero-cut');
    initVideoEpisode('probe-stale-zero-cut', { out: zeroDir });
    const epPath = path.join(zeroDir, 'episode.json');
    const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
    ep.scenes[0].beats[1].subCues[0] = {
      at: 'clause:0',
      retire: ['groupProp'],
      reveal: ['formulaEq', 'pourTray', 'capacityJar'],
      shot: { verb: 'back' },
    };
    fs.writeFileSync(epPath, JSON.stringify(ep, null, 2) + '\n', 'utf8');
    await narrateVideoEpisode(zeroDir, { engine: 'espeak', preset: 'calm-tutor', offline: true });

    const preVerify = await captureRunVideo(['verify', zeroDir, '--strip']);
    assert.equal(preVerify.code, 0, `expected non-draft 0-cut verify --strip to exit 0:\n${preVerify.stdout}`);
    assert.match(preVerify.stdout, /video cut-strip skipped/i);

    const stalePath = path.join(zeroDir, 'out', 'stills', 'cut-strip.png');
    fs.mkdirSync(path.dirname(stalePath), { recursive: true });
    fs.writeFileSync(stalePath, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(96, 1)]));

    const probeRes = cp.spawnSync(process.execPath, [PROBE_CHECK, 'strip'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, INKPRESS_PROBE_EPISODE: zeroDir },
    });
    assert.notEqual(probeRes.status, 0, `expected non-zero exit when cut-strip is skipped:\n${probeRes.stdout}\n${probeRes.stderr}`);
    assert.match(`${probeRes.stdout}\n${probeRes.stderr}`, /cut-strip|skipped|missing/i);
    assert.equal(fs.existsSync(stalePath), false, 'stale pre-planted cut-strip.png must be deleted before running ink');
  });
});
