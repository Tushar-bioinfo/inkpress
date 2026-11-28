#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { after, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { withBrowser } from '../tools/chrome.mjs';
import { buildVideoStageHtml, buildVideoClip } from '../cli/video.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE_DIR = path.join(ROOT, 'test', 'fixtures', 'subset-seam');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-subset-seam-test-'));

after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function loadFixture() {
  const episode = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'episode.json'), 'utf8'));
  const assetsSrc = fs.readFileSync(path.join(FIXTURE_DIR, 'assets.js'), 'utf8');
  const cues = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'cues.json'), 'utf8'));
  const numbers = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'numbers.json'), 'utf8'));
  return { episode, assetsSrc, cues, numbers };
}

function loadStageVm(assetsSrc) {
  const ctx = vm.createContext({ Ink: {}, console: { warn() {}, log() {}, error() {} } });
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine', 'video-stage.js'), 'utf8'), ctx, {
    filename: 'engine/video-stage.js',
  });
  vm.runInContext(assetsSrc, ctx, { filename: 'assets.js' });
  return ctx;
}

function decodePngRgba(buf) {
  let p = 8;
  let w = 0;
  let h = 0;
  let ch = 4;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = d.readUInt32BE(0);
      h = d.readUInt32BE(4);
      ch = d[9] === 6 ? 4 : 3;
    }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? px[dst + i - ch] : 0;
      const b = y ? px[dst - stride + i] : 0;
      const c = y && i >= ch ? px[dst - stride + i - ch] : 0;
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c;
        const pa = Math.abs(q - a);
        const pb = Math.abs(q - b);
        const pc = Math.abs(q - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      px[dst + i] = v & 255;
    }
  }
  return { w, h, ch, px };
}

function countRegionDiffPixels(imgA, imgB, box) {
  assert.equal(imgA.w, imgB.w);
  assert.equal(imgA.h, imgB.h);
  assert.equal(imgA.ch, imgB.ch);
  let diff = 0;
  const x0 = Math.max(0, Math.floor(box.x));
  const y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(imgA.w, Math.ceil(box.x + box.w));
  const y1 = Math.min(imgA.h, Math.ceil(box.y + box.h));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * imgA.w + x) * imgA.ch;
      if (
        imgA.px[i] !== imgB.px[i]
        || imgA.px[i + 1] !== imgB.px[i + 1]
        || imgA.px[i + 2] !== imgB.px[i + 2]
      ) {
        diff++;
      }
    }
  }
  return diff;
}

function assertPartStatesEqual(actualFrame, expectedFrame, partIds, label) {
  assert.ok(Math.abs(actualFrame.globalT - expectedFrame.globalT) < 1e-9, `${label} globalT: ${actualFrame.globalT} != ${expectedFrame.globalT}`);
  assert.equal(actualFrame.sceneId, expectedFrame.sceneId, `${label} sceneId`);
  for (const pid of partIds) {
    const a = actualFrame.partStates[pid];
    const e = expectedFrame.partStates[pid];
    assert.ok(a && e, `${label} missing partState for ${pid}`);
    for (const field of ['visible', 'retired', 'docked', 'centered', 'state', 'enteredAt', 'nextRetireAt']) {
      assert.equal(a[field], e[field], `${label} ${pid}.${field}`);
    }
    for (const numField of ['a', 'effA', 'dx', 'dy', 'age', 'prog']) {
      assert.ok(
        Math.abs((a[numField] || 0) - (e[numField] || 0)) < 1e-6,
        `${label} ${pid}.${numField}: ${a[numField]} != ${e[numField]}`,
      );
    }
  }
}

describe('Native stage scene-range culling acceptance (test/fixtures/subset-seam)', () => {
  test('pure-state VM parity across --first 1, --first 2, --scene s02, non-contiguous [s01, s03], reordered [s03, s01], and time windows', () => {
    const fx = loadFixture();
    const ctx = loadStageVm(fx.assetsSrc);
    const assets = ctx.__INK_VIDEO_ASSETS();
    const partIds = assets.order;

    const fullTl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues);
    assert.equal(fullTl.dur, 7.2);
    assert.equal(fullTl.sceneRange, null);

    // 1. --first 1 (s01 only, dur=2.4)
    const first1Tl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues, { sceneRange: { first: 1 } });
    assert.equal(first1Tl.dur, 2.4);
    assert.deepEqual(Array.from(first1Tl.sceneRanges, (s) => s.id), ['s01']);

    for (let f = 0; f < 72; f++) {
      const t = f / 30;
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, t, assets, false, fx.numbers);
      const subFr = ctx.Ink.video.evaluateFrame(first1Tl, t, assets, false, fx.numbers);
      assertPartStatesEqual(subFr, fullFr, partIds, `--first 1 frame=${f} t=${t.toFixed(4)}`);
      // Anti-leak: later-scene parts must NEVER appear in --first 1
      assert.equal(subFr.partStates.s02OnlyPart.visible, false, `--first 1 leaked s02OnlyPart at t=${t}`);
      assert.equal(subFr.partStates.s03LatePart.visible, false, `--first 1 leaked s03LatePart at t=${t}`);
    }
    // Even at the exact end boundary t = 2.4 of --first 1, s02/s03 ops at 2.4+ must be culled
    const f1End = ctx.Ink.video.evaluateFrame(first1Tl, 2.4, assets, false, fx.numbers);
    assert.equal(f1End.partStates.s02OnlyPart.visible, false);
    assert.equal(f1End.partStates.s03LatePart.visible, false);
    assert.equal(f1End.partStates.carryPart.visible, true);

    // 2. --first 2 (s01 + s02, dur=4.8)
    const first2Tl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues, { sceneRange: { first: 2 } });
    assert.equal(first2Tl.dur, 4.8);
    assert.deepEqual(Array.from(first2Tl.sceneRanges, (s) => s.id), ['s01', 's02']);
    for (let f = 0; f < 144; f++) {
      const t = f / 30;
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, t, assets, false, fx.numbers);
      const subFr = ctx.Ink.video.evaluateFrame(first2Tl, t, assets, false, fx.numbers);
      assertPartStatesEqual(subFr, fullFr, partIds, `--first 2 frame=${f} t=${t.toFixed(4)}`);
      assert.equal(subFr.partStates.s03LatePart.visible, false, `--first 2 leaked s03LatePart at t=${t}`);
    }

    // 3. --scene s02 (dur=2.4, local t in [0, 2.4) maps to global [2.4, 4.8))
    const s02Tl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues, { sceneRange: 's02' });
    assert.equal(s02Tl.dur, 2.4);
    assert.deepEqual(Array.from(s02Tl.sceneRanges, (s) => s.id), ['s02']);
    for (let f = 0; f < 72; f++) {
      const localT = f / 30;
      const globalT = 2.4 + localT;
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, globalT, assets, false, fx.numbers);
      const subFr = ctx.Ink.video.evaluateFrame(s02Tl, localT, assets, false, fx.numbers);
      assertPartStatesEqual(subFr, fullFr, partIds, `--scene s02 frame=${f} localT=${localT.toFixed(4)}`);
      assert.equal(subFr.partStates.retireBeforePart.visible, false, 'retired-before part must stay hidden in s02');
      assert.equal(subFr.partStates.retireBeforePart.retired, true);
      assert.equal(subFr.partStates.carryPart.visible, true, 'carried-in part must stay visible in s02');
      assert.equal(subFr.partStates.dockCarryPart.docked, true, 'carried-in docked part must stay docked in s02');
      assert.equal(subFr.partStates.s03LatePart.visible, false, 's03LatePart must stay hidden in s02');
    }
    // Mid-crossing-cut retire of crossCutRetirePart at s02 local t=0.1 (global t=2.5)
    const s02Cross = ctx.Ink.video.evaluateFrame(s02Tl, 0.1, assets, false, fx.numbers);
    assert.equal(s02Cross.partStates.crossCutRetirePart.visible, true);
    assert.equal(s02Cross.partStates.crossCutRetirePart.retired, false);
    assert.ok(s02Cross.partStates.crossCutRetirePart.a > 0.1 && s02Cross.partStates.crossCutRetirePart.a < 0.9);
    const s02AfterRet = ctx.Ink.video.evaluateFrame(s02Tl, 0.6, assets, false, fx.numbers);
    assert.equal(s02AfterRet.partStates.crossCutRetirePart.visible, false);
    assert.equal(s02AfterRet.partStates.crossCutRetirePart.retired, true);

    // 4. Non-contiguous ['s01', 's03'] (dur=4.8)
    const ncTl = ctx.Ink.video.compileTimeline(fx.episode, fx.cues, { sceneRange: ['s01', 's03'] });
    assert.equal(ncTl.dur, 4.8);
    assert.deepEqual(Array.from(ncTl.sceneRanges, (s) => s.id), ['s01', 's03']);
    for (let f = 0; f < 144; f++) {
      const localT = f / 30;
      const globalT = localT < 2.4 ? localT : (localT + 2.4);
      const fullFr = ctx.Ink.video.evaluateFrame(fullTl, globalT, assets, false, fx.numbers);
      const subFr = ctx.Ink.video.evaluateFrame(ncTl, localT, assets, false, fx.numbers);
      assertPartStatesEqual(subFr, fullFr, partIds, `[s01,s03] frame=${f} localT=${localT.toFixed(4)}`);
      assert.equal(subFr.partStates.s02OnlyPart.visible, false, `omitted s02OnlyPart must never appear in [s01,s03] at localT=${localT}`);
    }

    // 5. Reordered ['s03', 's01'] and global-time window { start: 2.4, end: 4.8 }
    const revTl = ctx.Ink.video.applySceneRange(fullTl, ['s03', 's01']);
    assertPartStatesEqual(
      ctx.Ink.video.evaluateFrame(revTl, 1.2, assets, false, fx.numbers),
      ctx.Ink.video.evaluateFrame(fullTl, 6.0, assets, false, fx.numbers),
      partIds,
      'reordered [s03, s01] in s03',
    );
    assertPartStatesEqual(
      ctx.Ink.video.evaluateFrame(revTl, 3.0, assets, false, fx.numbers),
      ctx.Ink.video.evaluateFrame(fullTl, 0.6, assets, false, fx.numbers),
      partIds,
      'reordered [s03, s01] in s01',
    );

    const winTl = ctx.Ink.video.applySceneRange(fullTl, { start: 2.4, end: 4.8 });
    assertPartStatesEqual(
      ctx.Ink.video.evaluateFrame(winTl, 1.2, assets, false, fx.numbers),
      ctx.Ink.video.evaluateFrame(fullTl, 3.6, assets, false, fx.numbers),
      partIds,
      'global window [2.4, 4.8]',
    );
  });

  test('real headless Chrome pixel-exact rendered frame parity & leak detection across FULL, --first 1, --first 2, --scene s02, and [s01, s03]', async () => {
    const fx = loadFixture();
    const writeStage = (name, stageOpts) => {
      const p = path.join(TMP, `${name}.html`);
      fs.writeFileSync(p, buildVideoStageHtml({
        episode: fx.episode,
        assetsSrc: fx.assetsSrc,
        cues: fx.cues,
        numbers: fx.numbers,
        ...stageOpts,
      }), 'utf8');
      return pathToFileURL(p).toString();
    };

    const fullUrl = writeStage('full', {});
    const first1Url = writeStage('first1', { sceneRange: { first: 1 } });
    const first2Url = writeStage('first2', { sceneRange: { first: 2 } });
    const scene2Url = writeStage('scene2', { sceneId: 's02' });
    const nc13Url = writeStage('nc13', { sceneRange: ['s01', 's03'] });

    const captureAt = async (browser, url, t) => {
      const page = await browser.page(url, { cdpTimeoutMs: 120000 });
      try {
        await page.eval(`(async () => {
          await window.LL.ready;
          await window.LL.renderAt(${Number(t)});
          return true;
        })()`);
        const png = await page.png({ skipRaf: true });
        assert.deepEqual(page.errors, [], `Chrome errors for ${url} at t=${t}: ${page.errors.join('; ')}`);
        return { png, rgba: decodePngRgba(png) };
      } finally {
        await page.close();
      }
    };

    await withBrowser(async (browser) => {
      const [
        fullAt10, first1At10, first2At10, nc13At10,
        fullAt25, first2At25, scene2At01,
        fullAt36, first2At36, scene2At12,
        fullAt60, nc13At36,
        first1At24,
      ] = [
        await captureAt(browser, fullUrl, 1.0),
        await captureAt(browser, first1Url, 1.0),
        await captureAt(browser, first2Url, 1.0),
        await captureAt(browser, nc13Url, 1.0),

        await captureAt(browser, fullUrl, 2.5),
        await captureAt(browser, first2Url, 2.5),
        await captureAt(browser, scene2Url, 0.1),

        await captureAt(browser, fullUrl, 3.6),
        await captureAt(browser, first2Url, 3.6),
        await captureAt(browser, scene2Url, 1.2),

        await captureAt(browser, fullUrl, 6.0),
        await captureAt(browser, nc13Url, 3.6),

        await captureAt(browser, first1Url, 2.4),
      ];

      // Exact pixel equality at every shared timestamp
      assert.equal(Buffer.compare(first1At10.rgba.px, fullAt10.rgba.px), 0, '--first 1 @1.0 must match FULL @1.0 pixel-for-pixel');
      assert.equal(Buffer.compare(first2At10.rgba.px, fullAt10.rgba.px), 0, '--first 2 @1.0 must match FULL @1.0 pixel-for-pixel');
      assert.equal(Buffer.compare(nc13At10.rgba.px, fullAt10.rgba.px), 0, '[s01,s03] @1.0 must match FULL @1.0 pixel-for-pixel');

      assert.equal(Buffer.compare(first2At25.rgba.px, fullAt25.rgba.px), 0, '--first 2 @2.5 must match FULL @2.5 (crossing cut)');
      assert.equal(Buffer.compare(scene2At01.rgba.px, fullAt25.rgba.px), 0, '--scene s02 @0.1 must match FULL @2.5 (crossing cut)');

      assert.equal(Buffer.compare(first2At36.rgba.px, fullAt36.rgba.px), 0, '--first 2 @3.6 must match FULL @3.6 pixel-for-pixel');
      assert.equal(Buffer.compare(scene2At12.rgba.px, fullAt36.rgba.px), 0, '--scene s02 @1.2 must match FULL @3.6 pixel-for-pixel');

      assert.equal(Buffer.compare(nc13At36.rgba.px, fullAt60.rgba.px), 0, '[s01,s03] @3.6 must match FULL @6.0 pixel-for-pixel');

      // Leak-failure check: later-scene part s03LatePart MUST be absent in --first 1 and present in FULL @6.0
      assert.notEqual(Buffer.compare(first1At24.rgba.px, fullAt60.rgba.px), 0, '--first 1 end frame must differ from FULL @6.0');
      const s03LateBox = { x: 1220, y: 580, w: 560, h: 340 };
      const lateRegionDiff = countRegionDiffPixels(first1At24.rgba, fullAt60.rgba, s03LateBox);
      assert.ok(lateRegionDiff > 5000, `expected >5000 differing pixels inside s03LatePart region between --first 1 and FULL @6.0, got ${lateRegionDiff}`);
    }, { cdpTimeoutMs: 120000 });

    // CLI buildVideoClip smoke check with non-contiguous sceneRange on fixture (draft uses WPM timing)
    const stageCtx = loadStageVm(fx.assetsSrc);
    const fullDraftTl = stageCtx.Ink.video.compileTimeline(fx.episode, null);
    const ncDraftTl = stageCtx.Ink.video.compileTimeline(fx.episode, null, { sceneRange: ['s01', 's03'] });
    const clipOut = path.join(TMP, 'subset-seam-nc-clip.mp4');
    const clipRes = await buildVideoClip(FIXTURE_DIR, {
      draft: true,
      sceneRange: ['s01', 's03'],
      fps: 4,
      workers: 1,
      out: clipOut,
    });
    assert.equal(fs.existsSync(clipOut), true);
    assert.ok(clipRes.bytes > 1000);
    assert.ok(Math.abs(clipRes.durSec - ncDraftTl.dur) < 0.05, `expected draft [s01, s03] clip dur ${ncDraftTl.dur}, got ${clipRes.durSec}`);
    assert.ok(clipRes.durSec < fullDraftTl.dur - 1.0, `subset clip ${clipRes.durSec} must be shorter than full ${fullDraftTl.dur}`);
  });
});
