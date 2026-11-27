import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import {
  checkAttentionChoreography,
  checkCanvasUtilization,
  checkFocusNoDip,
  checkFocusNoJump,
  checkFocusPaletteOnlyLive,
  checkFocusRules,
  checkLightPaletteFilters,
  checkMotionLiveness,
  checkMultiLitFrame,
  checkNightNoBreathe,
  checkNightNoShimmer,
  checkNoBreathe,
  checkNoContainerGlow,
  checkNoCrossOrStrike,
  checkPaletteCollision,
  checkRejectBracketClear,
  checkRejectOveruse,
  checkRestingContrast,
  checkRoseHueKept,
  checkRoseNoFlip,
  checkRosePensOnly,
  checkSpotOnePlace,
  checkTextScaleToSpace,
  evaluate,
  isAllowedLightFilter,
  isAllowedNightGlowFilter,
  runLint,
} from '../tools/lint.mjs';
import { checkNumbers, formatNum } from '../tools/numbers.mjs';
import { writePptx } from '../tools/pptx.mjs';
import { zip } from '../tools/zip.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

function makeGoodSample(t, hash, overrides = {}) {
  return {
    t,
    probe: {
      t,
      items: [
        { kind: 'label', str: 'Optical density', size: 44, box: { x: 240, y: 200, w: 260, h: 48 } },
        { kind: 'num', str: '1.00', size: 140, box: { x: 840, y: 820, w: 240, h: 120 } },
      ],
      words: 2,
      minFont: 44,
      textOverlap: 0,
      outOfSafe: 0,
      inkBox: { x: 300, y: 220, w: 1320, h: 640 },
      hash,
      ...overrides,
    },
  };
}

test('evaluate: passing timed samples', () => {
  const res = evaluate([
    makeGoodSample(0, 'aaa111'),
    makeGoodSample(0.5, 'bbb222'),
    makeGoodSample(1.0, 'ccc333'),
    makeGoodSample(1.5, 'ddd444'),
    makeGoodSample(2.0, 'eee555'),
    makeGoodSample(2.5, 'eee555'),
    makeGoodSample(3.0, 'eee555'),
    makeGoodSample(3.5, 'eee555'),
  ], { comp: 'timed', dur: 3.5 });

  assert.equal(res.pass, true);
  assert.equal(res.fails.length, 0);
  assert.equal(res.checks.minFont, 44);
  assert.equal(res.checks.maxWords, 2);
  assert.equal(res.checks.textOverlap, 0);
  assert.equal(res.checks.outOfSafe, 0);
  assert.equal(res.checks.hero.pass, true);
  assert.equal(res.checks.hero.source, 'inkBox');
  assert.equal(res.checks.motion, 1);
  assert.equal(res.checks.boxedText, 0);
});

test('evaluate: small text fails minFont with single-line details', () => {
  const res = evaluate([
    makeGoodSample(0, 'a1', {
      items: [
        { kind: 'label', str: 'Tiny axis', size: 26, box: { x: 200, y: 200, w: 140, h: 30 } },
      ],
      minFont: 26,
    }),
    makeGoodSample(0.5, 'a2'),
  ], { comp: 'timed', dur: 2.0 });

  assert.equal(res.pass, false);
  const f = res.fails.find((x) => x.check === 'minFont');
  assert.ok(f);
  assert.equal(f.at, 0);
  assert.ok(!f.msg.includes('\n'));
  assert.ok(f.msg.includes('Tiny axis'));
  assert.ok(f.msg.includes('[200,200,140,30]'));
  assert.ok(f.msg.includes('8 px'));
  assert.ok(f.msg.includes('fix:'));
});

test('evaluate: staggered, crowded and form-reported labels fail layout; one clean line passes', () => {
  const L = (str, x, y, w) => ({ kind: 'label', str, size: 44, box: { x, y, w, h: 48 } });
  const run = (items, extra = {}) => evaluate([makeGoodSample(0, 'a1', { items, ...extra })], { comp: 'static' });
  const stag = run([L('DNA', 300, 300, 100), L('RNA', 395, 245, 100), L('PROTEIN', 490, 300, 230)]);   // the middle name raised to fit
  assert.ok(stag.fails.some((f) => f.check === 'layout' && /different heights/.test(f.msg)));
  const tight = run([L('EXTRACT', 300, 300, 220), L('AMPLIFY', 524, 300, 220)]);   // 4 px apart on one line
  assert.ok(tight.fails.some((f) => f.check === 'layout' && /only 4 px apart/.test(f.msg)));
  const said = run([L('DNA', 300, 300, 100)], { issues: [{ what: 'flow: stage names do not fit on one line', fix: 'shorten every stage name' }] });
  const f = said.fails.find((x) => x.check === 'layout');
  assert.ok(f && f.fix === 'shorten every stage name');
  const clean = run([L('DNA', 300, 300, 100), L('RNA', 520, 300, 100), L('PROTEIN', 740, 300, 230), { kind: 'label', str: '12', size: 44, box: { x: 330, y: 360, w: 40, h: 48 } }]);
  assert.equal(clean.checks.layout, 0);
  assert.ok(!clean.fails.some((x) => x.check === 'layout'));
});

test('evaluate: a label with a line through it or touching a dot fails textOnLine; a clear one passes', () => {
  const run = (onLine) => evaluate([makeGoodSample(0, 'a1', { items: [{ kind: 'label', str: 'b', size: 60, box: { x: 300, y: 300, w: 40, h: 64 } }], onLine })], { comp: 'static' });
  const line = run([{ i: 0, kind: 'label', str: 'b', box: { x: 300, y: 300, w: 40, h: 64 } }]);
  assert.equal(line.pass, false);
  assert.ok(line.fails.some((f) => f.check === 'textOnLine' && /drawn line through it/.test(f.msg) && /off the line/.test(f.fix)));
  const dot = run([{ i: 0, kind: 'label', str: 'b', box: { x: 300, y: 300, w: 40, h: 64 }, what: 'shape' }]);
  assert.ok(dot.fails.some((f) => f.check === 'textOnLine' && /touches a dot or a badge/.test(f.msg)));
  const cut = run([{ i: 0, kind: 'label', str: 'b', box: { x: 300, y: 300, w: 40, h: 64 }, what: 'cut' }]);
  assert.ok(cut.fails.some((f) => f.check === 'textOnLine' && /gap cut into a line/.test(f.msg) && /draw the line whole/.test(f.fix)));
  const clear = run([]);
  assert.equal(clear.checks.textOnLine, 0);
  assert.ok(!clear.fails.some((f) => f.check === 'textOnLine'));
});

test('evaluate: a word label far from any drawn thing fails labelFloat; a close one passes', () => {
  const run = (floats) => evaluate([makeGoodSample(0, 'a1', { items: [{ kind: 'label', str: 'encoder', size: 44, box: { x: 300, y: 120, w: 180, h: 48 } }], floats })], { comp: 'static' });
  const bad = run([{ i: 0, kind: 'label', str: 'encoder', box: { x: 300, y: 120, w: 180, h: 48 }, gap: 270 }]);
  assert.equal(bad.pass, false);
  assert.equal(bad.checks.labelFloat, 1);
  const f = bad.fails.find((x) => x.check === 'labelFloat');
  assert.ok(f && f.msg.includes('"encoder" [300,120,180,48] is 270 px from the nearest drawn thing'));
  assert.equal(f.fix, 'put the name within one letter height of the thing it names, or delete it');
  const clear = run([]);
  assert.equal(clear.checks.labelFloat, 0);
  assert.ok(!clear.fails.some((x) => x.check === 'labelFloat'));
});

test('evaluate: overlapping text items fail textOverlap with exact gap', () => {
  const res = evaluate([
    makeGoodSample(3.5, 'a1', {
      items: [
        { kind: 'math', str: 'OD', size: 84, box: { x: 612, y: 380, w: 90, h: 56 } },
        { kind: 'num', str: '1.00', size: 130, box: { x: 690, y: 372, w: 140, h: 70 } },
      ],
    }),
  ], { comp: 'static' });

  assert.equal(res.pass, false);
  assert.equal(res.checks.textOverlap, 1);
  const f = res.fails.find((x) => x.check === 'textOverlap');
  assert.ok(f);
  assert.equal(f.at, 3.5);
  assert.ok(!f.msg.includes('\n'));
  assert.ok(f.msg.includes('"OD" [612,380,90,56] overlaps "1.00" [690,372,140,70] by 12 px'));
  assert.ok(f.fix.includes('12 px'));
});

test('evaluate: hero fails with heroBox on two side groups with empty centre, falls back to inkBox when absent', () => {
  const sideGroupsBase = {
    items: [
      { kind: 'label', str: 'Left group', size: 44, box: { x: 160, y: 260, w: 180, h: 48 } },
      { kind: 'label', str: 'Right group', size: 44, box: { x: 1580, y: 260, w: 180, h: 48 } },
    ],
    inkBox: { x: 140, y: 240, w: 1640, h: 560 },
  };

  const withHeroBox = evaluate([
    makeGoodSample(0, 'h1', {
      ...sideGroupsBase,
      heroBox: { x: 140, y: 240, w: 420, h: 560 },
    }),
  ], { comp: 'static' });

  assert.equal(withHeroBox.pass, false);
  assert.equal(withHeroBox.checks.hero.source, 'heroBox');
  assert.equal(withHeroBox.checks.hero.pass, false);
  const heroFail = withHeroBox.fails.find((x) => x.check === 'hero');
  assert.ok(heroFail);
  assert.ok(heroFail.msg.includes('[140,240,420,560]'));

  const withoutHeroBox = evaluate([
    makeGoodSample(0, 'h1', sideGroupsBase),
  ], { comp: 'static' });

  assert.equal(withoutHeroBox.pass, true);
  assert.equal(withoutHeroBox.checks.hero.source, 'inkBox');
  assert.equal(withoutHeroBox.checks.hero.pass, true);
});

test('evaluate: static sample skips motion', () => {
  const res = evaluate([makeGoodSample(0, 'onlyone')], { comp: 'static' });
  assert.equal(res.pass, true);
  assert.equal(res.checks.motion, null);
});

test('evaluate: boxedText fails', () => {
  const res = evaluate([
    makeGoodSample(1.0, 'b1', { boxedText: 2 }),
  ], { comp: 'static' });

  assert.equal(res.pass, false);
  assert.equal(res.checks.boxedText, 2);
  const f = res.fails.find((x) => x.check === 'boxedText');
  assert.ok(f);
  assert.ok(f.msg.includes('2 > 0'));
});

test('evaluate: mathWords pushes maxWords over 12', () => {
  const res = evaluate([
    makeGoodSample(2.0, 'm1', { words: 8, mathWords: 6 }),
  ], { comp: 'static' });

  assert.equal(res.pass, false);
  assert.equal(res.checks.maxWords, 14);
  const f = res.fails.find((x) => x.check === 'maxWords');
  assert.ok(f);
  assert.ok(f.msg.includes('14 words'));
  assert.ok(f.msg.includes('mathWords'));
});

test('evaluate: rawColour and outOfSafe and consoleErrors', () => {
  const rawSrc = `
    // comment #123456 ignored
    const c = S.data('#112233');
    const bad = '#ff00aa';
  `;
  const res = evaluate([
    makeGoodSample(0, 'r1', {
      items: [{ kind: 'label', str: 'Edge label', size: 44, box: { x: 20, y: 200, w: 180, h: 48 } }],
    }),
  ], { comp: 'static', rawSrc, errors: ['TypeError: boom'] });

  assert.equal(res.pass, false);
  assert.equal(res.checks.rawColour, 1);
  assert.equal(res.checks.dataColours, 1);
  assert.equal(res.checks.outOfSafe, 1);
  assert.equal(res.checks.consoleErrors, 1);
  assert.ok(res.fails.some((f) => f.check === 'rawColour'));
  assert.ok(res.fails.some((f) => f.check === 'outOfSafe'));
  assert.ok(res.fails.some((f) => f.check === 'consoleErrors'));
});

test('evaluate: declared holds exempt static spans from motion; undeclared 2s static fails', () => {
  const samples = [
    makeGoodSample(0.0, 'h0'),
    makeGoodSample(0.5, 'h1'),
    makeGoodSample(1.0, 'h2'),
    makeGoodSample(1.5, 'h2'),
    makeGoodSample(2.0, 'h2'),
    makeGoodSample(2.5, 'h2'),
    makeGoodSample(3.0, 'h2'),
    makeGoodSample(3.5, 'h3'),
    makeGoodSample(4.0, 'h4'),
    makeGoodSample(4.5, 'h4'),
  ];
  const noHold = evaluate(samples, { comp: 'timed', dur: 5.5 });
  assert.equal(noHold.pass, false);
  assert.ok(noHold.fails.some((f) => f.check === 'motion'));

  const withHold = evaluate(samples, { comp: 'timed', dur: 5.5, holds: [[1.0, 3.0]] });
  assert.equal(withHold.pass, true);
  assert.equal(withHold.checks.motion, 1);
});

test('evaluate: structural labels (struct/kind=struct) are exempt from maxWords and nameGap', () => {
  const items = [
    { kind: 'label', str: 'input layer', size: 44, box: { x: 200, y: 200, w: 220, h: 48 } },
    { kind: 'label', str: 'output layer', size: 44, box: { x: 600, y: 200, w: 240, h: 48 } },
    { kind: 'struct', struct: true, str: 'weights matrix neuron features alpha', size: 34, box: { x: 200, y: 760, w: 500, h: 38 } },
    { kind: 'struct', struct: true, str: 'bias vector hidden units beta', size: 34, box: { x: 720, y: 760, w: 460, h: 38 } },
    { kind: 'label', struct: true, str: 'extra structural words gamma', size: 34, box: { x: 1220, y: 760, w: 420, h: 38 } },
    { kind: 'num', str: '1.00', size: 140, box: { x: 840, y: 400, w: 240, h: 120 } },
  ];
  const res = evaluate([makeGoodSample(0, 'st1', { items, words: 8 })], { comp: 'static' });
  assert.equal(res.pass, true);
  assert.equal(res.checks.maxWords, 3);
  assert.equal(res.checks.nameGap, 0);
});

test('numbers: formatNum and checkNumbers', () => {
  assert.equal(formatNum(-1.25, 2), '\u22121.25');
  assert.equal(formatNum(-0.001, 2), '0.00');
  assert.equal(formatNum(45, 0, '°'), '45°');
  assert.equal(formatNum(2.5, 2, 'eV'), '2.50 eV');

  const ok = checkNumbers(
    {
      negTrue: ' \u22121.25 ',
      negAscii: '-0.50 eV',
      pct: ' 45 % ',
      plain: '3.14',
    },
    [
      { id: 'negTrue', value: -1.25, dec: 2, unit: '' },
      { id: 'negAscii', value: -0.5, dec: 2, unit: 'eV' },
      { id: 'pct', value: 45, dec: 0, unit: '%' },
      { id: 'plain', value: 3.1415, dec: 2 },
    ],
  );
  assert.equal(ok.pass, true);
  assert.equal(ok.ok, 4);
  assert.equal(ok.total, 4);
  assert.deepEqual(ok.fails, []);

  const bad = checkNumbers(
    { a: '1.2', b: '\u22122.00' },
    [
      { id: 'a', value: 1.2, dec: 2 },
      { id: 'b', value: 2.0, dec: 2 },
      { id: 'missing', value: 5, dec: 0 },
    ],
  );
  assert.equal(bad.pass, false);
  assert.equal(bad.ok, 0);
  assert.equal(bad.total, 3);
  assert.equal(bad.fails.length, 3);
  assert.ok(bad.fails[0].includes('a'));
  assert.ok(bad.fails[1].includes('b'));
  assert.ok(bad.fails[2].includes('missing'));
});

test('zip: round trip passes python3 -m zipfile -t and extracts exact bytes', () => {
  const payloadA = 'Hello Inkpress UTF-8 \u2212\n';
  const payloadB = Buffer.from([0, 1, 2, 127, 128, 255, 0x89, 0x50, 0x4e, 0x47]);
  const buf = zip([
    { name: 'hello/world.txt', data: payloadA },
    { name: 'bin/data.bin', data: payloadB },
  ]);

  const tmpZip = path.join(os.tmpdir(), `inkpress-zip-test-${process.pid}-${Date.now()}.zip`);
  fs.writeFileSync(tmpZip, buf);
  try {
    const testRun = cp.spawnSync('python3', ['-m', 'zipfile', '-t', tmpZip], { encoding: 'utf8' });
    assert.equal(testRun.status, 0, testRun.stderr || testRun.stdout);

    const readRun = cp.spawnSync(
      'python3',
      [
        '-c',
        'import sys, zipfile, base64; z=zipfile.ZipFile(sys.argv[1]); print(base64.b64encode(z.read("hello/world.txt")).decode()); print(base64.b64encode(z.read("bin/data.bin")).decode())',
        tmpZip,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(readRun.status, 0, readRun.stderr);
    const [b64A, b64B] = readRun.stdout.trim().split(/\r?\n/);
    assert.equal(Buffer.from(b64A, 'base64').toString('utf8'), payloadA);
    assert.equal(Buffer.compare(Buffer.from(b64B, 'base64'), payloadB), 0);
  } finally {
    fs.unlinkSync(tmpZip);
  }
});

test('browser + pptx + runLint: density renders 2 frames -> valid 2-slide pptx & matches tools/lint.sh', async () => {
  const sceneUrl = pathToFileURL(path.join(ROOT, 'scene.html'));
  sceneUrl.searchParams.set('scene', 'density');
  sceneUrl.searchParams.set('look', 'plate');
  sceneUrl.searchParams.set('pal', 'rose');
  sceneUrl.searchParams.set('ui', '0');
  sceneUrl.searchParams.set('t', '0');

  let png1;
  let png2;
  let lintReport;
  let heroNumProbe;

  await withBrowser(async (browser) => {
    const page1 = await browser.page(sceneUrl.toString());
    try {
      assert.equal(await page1.meta(), null);
      assert.deepEqual(page1.errors, []);

      await page1.seek(4.5);
      png1 = await page1.png();
      await page1.seek(14.5);
      png2 = await page1.png();

      assert.equal(png1.subarray(0, 4).toString('hex'), '89504e47');
      assert.equal(png2.subarray(0, 4).toString('hex'), '89504e47');
      assert.equal(png1.readUInt32BE(16), 1920);
      assert.equal(png1.readUInt32BE(20), 1080);
      assert.equal(png2.readUInt32BE(16), 1920);
      assert.equal(png2.readUInt32BE(20), 1080);
      assert.equal(png1.equals(png2), false);
    } finally {
      await page1.close();
    }

    const page2 = await browser.page(sceneUrl.toString());
    try {
      const rawSrc = fs.readFileSync(path.join(ROOT, 'scenes', 'density.js'), 'utf8');
      lintReport = await runLint(page2, { comp: 'timed', rawSrc });
      // Verify single-digit hero strip does not trigger textOnLine, and probe.shapes excludes arrows/guide strokes.
      heroNumProbe = await page2.eval(`(() => {
        const el = document.querySelector('#stage') || document.body;
        const c = Ink.mount(el, {
          look: 'plate', pal: 'rose', skipGlobal: true, ui: false,
          scene: { id: 'hero-dot-check', dur: 1, static: true, draw(S) {
            S.rect(200, 300, 180, 120, { c: 'ink', fc: 'c1', fill: 'solid', w: 'mark' });
            S.arrow(380, 360, 520, 360, { c: 'ink', w: 'mark' });
            S.line(200, 500, 500, 500, { c: 'mute', w: 'guide' });
            S.num(1500, 760, 4, { hero: true, dec: 0, size: 210 });
          } },
        });
        return c.probe(0);
      })()`);
    } finally {
      await page2.close();
    }
  });

  const outPptx = path.join(ROOT, 'out', 'wave1', 'test.pptx');
  const slides = [
    {
      png: png1,
      title: 'Optical Density: Low Absorbance & Beam',
      notes: 'At t = 4.5 s, OD is near 0.05 and most photons reach the gauge.',
      alt: 'Beam passes through lightly tinted cuvette at OD 0.05.',
    },
    {
      png: png2,
      title: 'Optical Density: High Absorbance',
      notes: 'At t = 14.5 s, OD = 2.00 and transmitted intensity drops 100x.',
      alt: 'Dense absorber in cuvette attenuates beam to 1% transmittance.',
    },
  ];
  writePptx({ slides, outPath: outPptx, paper: '#F4ECDD' });
  assert.ok(fs.existsSync(outPptx));

  const zipCheck = cp.spawnSync('python3', ['-m', 'zipfile', '-t', outPptx], { encoding: 'utf8' });
  assert.equal(zipCheck.status, 0, zipCheck.stderr || zipCheck.stdout);

  const hasPythonPptx = cp.spawnSync('python3', ['-c', 'import pptx'], { encoding: 'utf8' });
  if (hasPythonPptx.status === 0) {
    const pyInspect = cp.spawnSync(
      'python3',
      [
        '-c',
        [
          'import json, sys, pptx',
          'prs = pptx.Presentation(sys.argv[1])',
          'out = {"w": prs.slide_width, "h": prs.slide_height, "slides": []}',
          'for s in prs.slides:',
          '    pics = [sh for sh in s.shapes if sh.shape_type == 13]',
          '    descr = pics[0]._element._nvXxPr.cNvPr.get("descr") if pics else None',
          '    tsh = s.shapes.title',
          '    out["slides"].append({',
          '        "title": tsh.text if tsh else None,',
          '        "title_bottom": (tsh.top + tsh.height) if tsh else None,',
          '        "notes": s.notes_slide.notes_text_frame.text,',
          '        "descr": descr,',
          '        "pic_box": [pics[0].left, pics[0].top, pics[0].width, pics[0].height] if pics else None,',
          '    })',
          'print(json.dumps(out))',
        ].join('\n'),
        outPptx,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(pyInspect.status, 0, pyInspect.stderr);
    const parsed = JSON.parse(pyInspect.stdout);
    assert.equal(parsed.w, 12192000);
    assert.equal(parsed.h, 6858000);
    assert.equal(parsed.slides.length, 2);
    for (let i = 0; i < 2; i++) {
      assert.equal(parsed.slides[i].title, slides[i].title);
      assert.ok(parsed.slides[i].title_bottom <= 0);
      assert.equal(parsed.slides[i].notes, slides[i].notes);
      assert.equal(parsed.slides[i].descr, slides[i].alt);
      assert.deepEqual(parsed.slides[i].pic_box, [0, 0, 12192000, 6858000]);
    }
  }

  assert.equal(lintReport.pass, true);
  assert.equal(lintReport.checks.labelFloat, 0);
  assert.equal(heroNumProbe.onLine.length, 0);
  assert.equal(heroNumProbe.shapes.length, 1);
  const shRun = cp.spawnSync('bash', [path.join(ROOT, 'tools', 'lint.sh'), 'density', 'plate', 'rose'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(shRun.status, 0, shRun.stderr || shRun.stdout);
  const shReport = JSON.parse(shRun.stdout);
  assert.equal(lintReport.checks.minFont, shReport.minFont);
  assert.equal(lintReport.checks.maxWords, shReport.maxWords);
  assert.equal(lintReport.checks.motion, shReport.motion);
});

test('cli: tools/lint.mjs runs on scene.html --scene density --look plate --pal rose', () => {
  const run = cp.spawnSync(
    process.execPath,
    [path.join(ROOT, 'tools', 'lint.mjs'), 'scene.html', '--scene', 'density', '--look', 'plate', '--pal', 'rose'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const report = JSON.parse(run.stdout);
  assert.equal(report.pass, true);
  assert.equal(report.checks.minFont, 52);
  assert.equal(report.checks.maxWords, 1);
  assert.equal(report.checks.motion, 1);
});

test('Sprint 4 W2: attentionChoreography lint gate enforces clause focus+dim on multi-clause formula/compound beats while exempting stills/titles/1-clause', () => {
  // 1. Flat 2-clause formula + visual twins -> FAIL
  const flatRes = evaluate([
    makeGoodSample(0.6, 'f0', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 0, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 0, dimCount: 0, unfocusedBrightCount: 3, spotlightActive: false } }),
    makeGoodSample(2.1, 'f1', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 1, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 0, dimCount: 0, unfocusedBrightCount: 3, spotlightActive: false } }),
  ], { comp: 'motion', enforceGraphicFill: false });
  assert.equal(flatRes.pass, false);
  assert.equal(flatRes.checks.attentionChoreography, 1);
  assert.ok(flatRes.fails.some((f) => f.check === 'attentionChoreography'));

  // 2. Whole-container fake focus (spotlightActive=true, 0 dimmed items, no \lv) -> FAIL
  const fakeRes = evaluate([
    makeGoodSample(0.6, 'w0', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 0, partCount: 1, contentItemCount: 4, formulaCount: 1, litCount: 1, dimCount: 0, hasLvMath: false, spotlightActive: true } }),
    makeGoodSample(2.1, 'w1', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 1, partCount: 1, contentItemCount: 4, formulaCount: 1, litCount: 1, dimCount: 0, hasLvMath: false, spotlightActive: true } }),
  ], { comp: 'motion', enforceGraphicFill: false });
  assert.equal(fakeRes.pass, false);
  assert.ok(fakeRes.fails.some((f) => f.check === 'attentionChoreography' && f.msg.includes('0 dimmed')));

  // 3. Real clause-synced focus+dim -> PASS
  const goodRes = evaluate([
    makeGoodSample(0.6, 'g0', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 0, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 2, dimCount: 2, hasLvMath: true, spotlightActive: true, focusTargets: ['eq:num', '@tp'] } }),
    makeGoodSample(2.1, 'g1', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 1, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 1, dimCount: 2, hasLvMath: true, spotlightActive: true, focusTargets: ['eq:den'] } }),
  ], { comp: 'motion', holds: [[0, 3.0]], enforceGraphicFill: false });
  assert.equal(goodRes.checks.attentionChoreography, 0);
  assert.equal(goodRes.fails.length, 0);

  // 4. Per-beat enforcement: Beat 1 good, Beat 2 flat -> FAIL on Beat 2
  const mixedRes = evaluate([
    makeGoodSample(0.6, 'm0', { attention: { beatId: 'b1', clauseCount: 2, clauseIdx: 0, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 2, dimCount: 2, hasLvMath: true, spotlightActive: true } }),
    makeGoodSample(2.1, 'm1', { attention: { beatId: 'b2', clauseCount: 2, clauseIdx: 0, partCount: 2, contentItemCount: 3, formulaCount: 0, litCount: 0, dimCount: 0, spotlightActive: false } }),
  ], { comp: 'motion', enforceGraphicFill: false });
  assert.equal(mixedRes.checks.attentionChoreography, 1);
  assert.ok(mixedRes.fails.some((f) => f.check === 'attentionChoreography' && f.msg.includes('"b2"')));

  // 5. Stuck 3-clause focus without shift or zoom -> WARN
  const stuckRes = evaluate([
    makeGoodSample(0.5, 's0', { attention: { beatId: 'b1', clauseCount: 3, clauseIdx: 0, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 1, dimCount: 2, hasLvMath: true, spotlightActive: true, focusTargets: ['eq:num'] } }),
    makeGoodSample(1.8, 's1', { attention: { beatId: 'b1', clauseCount: 3, clauseIdx: 1, partCount: 2, contentItemCount: 3, formulaCount: 1, litCount: 1, dimCount: 2, hasLvMath: true, spotlightActive: true, focusTargets: ['eq:num'] } }),
  ], { comp: 'motion', enforceGraphicFill: false });
  assert.equal(stuckRes.checks.attentionChoreography, 0);
  assert.ok(stuckRes.warns.some((w) => w.check === 'attentionChoreography'));

  // 6. Exemptions: stills, solo titles, 1-clause beats, and legacy probes without attention
  assert.equal(checkAttentionChoreography([makeGoodSample(0, 'st', { attention: { beatId: 'b1', clauseCount: 3, contentItemCount: 4, formulaCount: 1, litCount: 0, dimCount: 0 } })], { comp: 'static' }).count, 0);
  assert.equal(checkAttentionChoreography([makeGoodSample(0.5, 'tl', { hasSoloTitle: true, attention: { beatId: 'title', clauseCount: 2, contentItemCount: 1, litCount: 0, dimCount: 0 } })], { comp: 'motion' }).count, 0);
  assert.equal(checkAttentionChoreography([makeGoodSample(0.5, 'c1', { attention: { beatId: 'b1', clauseCount: 1, contentItemCount: 4, formulaCount: 1, litCount: 0, dimCount: 0 } })], { comp: 'motion' }).count, 0);
  assert.equal(checkAttentionChoreography([makeGoodSample(0.5, 'lg')], { comp: 'motion' }).count, 0);
});

test('Sprint 4 W3: canvasUtilization & textScaleToSpace catch under-filled layouts & small text in open space while exempting ticks/cells/titles', () => {
  // Synthetic unseen scene A (left plot + empty right band + small 36px label & 46px math in open space)
  const sparseColSample = makeGoodSample(4.0, 'sp-col', {
    graphicBoxes: [{ x: 200, y: 180, w: 1120, h: 680, kind: 'path' }],
    items: [
      { kind: 'tag', str: 'Rate delta', size: 36, box: { x: 1310, y: 240, w: 300, h: 36 } },
      { kind: 'math', str: 'r = -8', size: 46, box: { x: 1320, y: 310, w: 280, h: 52 } },
      { kind: 'label', str: 'Shift right', size: 36, box: { x: 1340, y: 500, w: 240, h: 36 } },
    ],
    inkBox: { x: 200, y: 180, w: 1410, h: 680 },
  });
  sparseColSample.settled = true;
  sparseColSample.beatId = 'b1';

  const resA = evaluate([sparseColSample], { comp: 'motion', enforceAttention: false });
  assert.equal(resA.pass, false);
  assert.ok(resA.checks.canvasUtilization >= 1, 'catches sparse right column + outer band');
  assert.ok(resA.fails.some((f) => f.check === 'canvasUtilization' && f.msg.includes('"b1"')));
  assert.ok(resA.checks.textScaleToSpace >= 2, `catches small label + math in open space, got ${resA.checks.textScaleToSpace}`);
  assert.ok(resA.fails.some((f) => f.check === 'textScaleToSpace' && /48 px|64 px/.test(f.msg)));

  // Synthetic unseen scene B (pushed-down figure leaving massive top + right empty bands + 38-40px labels)
  const pushedDownSample = makeGoodSample(6.0, 'pd-01', {
    graphicBoxes: [{ x: 155, y: 330, w: 1340, h: 600, kind: 'crayon' }],
    items: [
      { kind: 'label', str: '990 CONTROL', size: 40, box: { x: 740, y: 245, w: 320, h: 38 } },
      { kind: 'label', str: '12 treated', size: 38, box: { x: 220, y: 900, w: 220, h: 36 } },
    ],
    inkBox: { x: 155, y: 245, w: 1500, h: 695 },
  });
  pushedDownSample.settled = true;
  const resB = evaluate([pushedDownSample], { comp: 'motion', enforceAttention: false });
  assert.equal(resB.pass, false);
  assert.ok(resB.checks.canvasUtilization >= 1, 'catches pushed-down top + right empty bands');
  assert.ok(resB.warns.some((w) => w.check === 'textScaleToSpace'), 'warns on 38-40px labels inside wide open band');

  // Balanced scene + axis ticks (36px) + dense table cells (36px) + solo title card PASS cleanly
  const balancedSample = makeGoodSample(2.0, 'bal-01', {
    graphicBoxes: [{ x: 140, y: 150, w: 1620, h: 780, kind: 'bar' }],
    items: [
      { kind: 'label', str: 'Treatment response', size: 48, box: { x: 760, y: 120, w: 400, h: 48 } },
      { kind: 'math', str: 'E[Y] = 4.2', size: 72, box: { x: 800, y: 200, w: 320, h: 76 } },
      { kind: 'label', str: '10', size: 36, isAxis: true, box: { x: 180, y: 880, w: 48, h: 36 } },
      { kind: 'cell', str: '0.25', size: 36, isCell: true, box: { x: 520, y: 500, w: 120, h: 40 } },
    ],
    inkBox: { x: 140, y: 120, w: 1620, h: 810 },
  });
  balancedSample.settled = true;
  const balRes = evaluate([balancedSample], { comp: 'motion', enforceAttention: false });
  assert.equal(balRes.checks.canvasUtilization, 0, JSON.stringify(balRes.fails));
  assert.equal(balRes.checks.textScaleToSpace, 0, JSON.stringify(balRes.fails));
  assert.equal(balRes.warns.filter((w) => w.check === 'canvasUtilization' || w.check === 'textScaleToSpace').length, 0);

  const titleSample = makeGoodSample(0.5, 'ttl', {
    hasSoloTitle: true,
    graphicBoxes: [],
    items: [{ kind: 'title', isTitle: true, str: 'Two words', size: 72, box: { x: 640, y: 480, w: 640, h: 80 } }],
    inkBox: { x: 640, y: 480, w: 640, h: 80 },
  });
  assert.equal(checkCanvasUtilization([titleSample], { comp: 'static' }).violations.length, 0);
  assert.equal(checkTextScaleToSpace([titleSample], { comp: 'static' }).violations.length, 0);
});

test('Sprint 4 W3: restingContrast catches dim resting labels on Night/Rose while exempting spotlight siblings & transient fades', () => {
  const nightPal = { id: 'night', dark: true, paper: '#15122B', paper2: '#1F1A3D', ink: '#F5EAD3', mute: '#9D94BC', c1: '#6880F1', c2: '#4CC9F0', c3: '#F8348D', c4: '#B95AF7' };
  const rosePal = { id: 'rose', dark: false, paper: '#F4ECDD', paper2: '#EADFCB', ink: '#2B1A4F', mute: '#7A6A93', c1: '#E24987', c2: '#6A4BA8', c3: '#D4276F', c4: '#4E3A9E' };

  // Low-alpha resting label on Night (c2 @ 0.15 => ~1.32:1) MUST FAIL
  const dimNight = makeGoodSample(21.3, 'dn', {
    palette: nightPal,
    items: [
      { kind: 'label', str: '1 false alarms', size: 40, c: 'c2', color: '#4CC9F0', effA: 0.15, spotDimmed: false, box: { x: 880, y: 920, w: 280, h: 42 } },
      { kind: 'label', str: '9 caught', size: 48, c: 'ink', color: '#F5EAD3', effA: 1.0, box: { x: 400, y: 200, w: 200, h: 48 } },
    ],
  });
  dimNight.settled = true;
  const rNight = checkRestingContrast([dimNight]);
  assert.equal(rNight.pass, false);
  assert.equal(rNight.violations.length, 1);
  assert.ok(rNight.violations[0].contrast < 2.0);

  // Low-alpha resting label on Rose (mute @ 0.30 => ~1.43:1) MUST FAIL
  const dimRose = makeGoodSample(1.0, 'dr', {
    palette: rosePal,
    items: [{ kind: 'label', str: 'faint note', size: 38, c: 'mute', color: '#7A6A93', effA: 0.30, box: { x: 500, y: 400, w: 220, h: 40 } }],
  });
  assert.equal(checkRestingContrast([dimRose]).pass, false);

  // Spotlight-dimmed sibling (spotDimmed: true) + well-contrasted Rose c1 + Night ink MUST PASS
  const spotSibling = makeGoodSample(2.0, 'ss', {
    palette: nightPal,
    items: [
      { kind: 'label', str: 'context dim', size: 44, c: 'c1', color: '#6880F1', effA: 0.42, spotDimmed: true, box: { x: 300, y: 200, w: 220, h: 44 } },
      { kind: 'label', str: 'active focus', size: 48, c: 'ink', color: '#F5EAD3', effA: 1.0, box: { x: 900, y: 200, w: 240, h: 48 } },
    ],
  });
  assert.equal(checkRestingContrast([spotSibling]).pass, true);

  // Brief S.enter ramp (a=0.25 at t=1.0 reaching a=1.0 at t=1.5) MUST PASS
  const fadeSamples = [
    { t: 1.0, probe: { palette: rosePal, items: [{ kind: 'label', str: '83%', size: 72, c: 'c1', color: '#E24987', effA: 0.25, box: { x: 1300, y: 630, w: 120, h: 68 } }] } },
    { t: 1.5, settled: true, probe: { palette: rosePal, items: [{ kind: 'label', str: '83%', size: 72, c: 'c1', color: '#E24987', effA: 1.0, box: { x: 1300, y: 630, w: 120, h: 68 } }] } },
  ];
  assert.equal(checkRestingContrast(fadeSamples).pass, true);

  // Rose Focus Look v2 live duotone pairs: dark underColor backs pastel top ink -> PASS at full alpha, FAIL without underColor or at low effA
  const liveRoseDuotone = makeGoodSample(3.0, 'lrd', {
    palette: rosePal,
    items: [{ kind: 'label', str: 'n = 6 | total = 24', size: 40, c: 'c3', live: 1, color: '#D9C2FF', underColor: '#C2187E', effA: 1.0, box: { x: 400, y: 820, w: 320, h: 44 } }],
  });
  liveRoseDuotone.settled = true;
  assert.equal(checkRestingContrast([liveRoseDuotone]).pass, true);

  const liveRoseNoUnder = makeGoodSample(3.1, 'lrn', {
    palette: rosePal,
    items: [{ kind: 'label', str: 'unbacked pastel', size: 40, c: 'c3', live: 1, color: '#D9C2FF', effA: 1.0, box: { x: 400, y: 820, w: 320, h: 44 } }],
  });
  liveRoseNoUnder.settled = true;
  assert.equal(checkRestingContrast([liveRoseNoUnder]).pass, false);

  const liveRoseDimStuck = makeGoodSample(3.2, 'lrs', {
    palette: rosePal,
    items: [{ kind: 'label', str: 'dimmed focus', size: 40, c: 'c3', live: 1, color: '#D9C2FF', underColor: '#C2187E', effA: 0.20, spotDimmed: false, box: { x: 400, y: 820, w: 320, h: 44 } }],
  });
  liveRoseDimStuck.settled = true;
  assert.equal(checkRestingContrast([liveRoseDimStuck]).pass, false);
});

test('Sprint 4 W6: motionLiveness & per-beat graphicFill diagnostic contract', () => {
  // Frozen >= 2.0s narrated beat fails with exact beatId and speech window
  const frozenBeat = [
    { t: 1.0, kind: 'speech-liveness', beatId: 's02.a', speechWindow: [0.3, 3.5], activeSpeechDur: 3.2, probe: { hash: 'same', graphicBoxes: [{ x: 200, y: 200, w: 400, h: 300, kind: 'bar' }], items: [{ kind: 'label', str: 'x', effA: 1, box: { x: 200, y: 140, w: 40, h: 40 } }] } },
    { t: 1.9, kind: 'speech-liveness', beatId: 's02.a', speechWindow: [0.3, 3.5], activeSpeechDur: 3.2, probe: { hash: 'same', graphicBoxes: [{ x: 200, y: 200, w: 400, h: 300, kind: 'bar' }], items: [{ kind: 'label', str: 'x', effA: 1, box: { x: 200, y: 140, w: 40, h: 40 } }] } },
    { t: 2.7, kind: 'speech-liveness', beatId: 's02.a', speechWindow: [0.3, 3.5], activeSpeechDur: 3.2, probe: { hash: 'same', graphicBoxes: [{ x: 200, y: 200, w: 400, h: 300, kind: 'bar' }], items: [{ kind: 'label', str: 'x', effA: 1, box: { x: 200, y: 140, w: 40, h: 40 } }] } },
  ];
  const mlFail = evaluate(frozenBeat, { comp: 'motion', dur: 4.0, holds: [[0, 4.0]], enforceCanvasUtilization: false, enforceTextScale: false });
  assert.equal(mlFail.checks.motionLiveness, 1);
  assert.ok(mlFail.fails.some((f) => f.check === 'motionLiveness' && f.msg.includes('"s02.a"') && f.msg.includes('0.3..3.5 s')));

  // Animated beat & short beat (< 2.0s speech) & title beat PASS
  const animAndShort = [
    { t: 1.0, kind: 'speech-liveness', beatId: 's01.a', speechWindow: [0.3, 3.5], activeSpeechDur: 3.2, probe: { hash: 'a1', graphicBoxes: [{ x: 200, y: 200, w: 120, h: 300, kind: 'bar' }], items: [] } },
    { t: 1.9, kind: 'speech-liveness', beatId: 's01.a', speechWindow: [0.3, 3.5], activeSpeechDur: 3.2, probe: { hash: 'a2', graphicBoxes: [{ x: 200, y: 200, w: 260, h: 300, kind: 'bar' }], items: [] } },
    { t: 2.7, kind: 'speech-liveness', beatId: 's01.a', speechWindow: [0.3, 3.5], activeSpeechDur: 3.2, probe: { hash: 'a3', graphicBoxes: [{ x: 200, y: 200, w: 400, h: 300, kind: 'bar' }], items: [] } },
    { t: 4.2, kind: 'speech-liveness', beatId: 's01.b', speechWindow: [4.0, 5.4], activeSpeechDur: 1.4, probe: { hash: 'sh', graphicBoxes: [], items: [] } },
    { t: 0.4, kind: 'speech-liveness', beatId: 'title', speechWindow: [0, 2.2], activeSpeechDur: 2.2, probe: { hasSoloTitle: true, hash: 'ttl', graphicBoxes: [], items: [] } },
  ];
  assert.equal(checkMotionLiveness(animAndShort, { comp: 'motion' }).count, 0);
  assert.equal(checkMotionLiveness(frozenBeat, { comp: 'static' }).count, 0);

  // Per-beat graphicFill diagnostic reports worst beatId + t + % + compact other failing beats
  const mkFillSample = (t, beatId, w, h) => ({
    t,
    beatId,
    settled: true,
    probe: {
      t,
      hash: `h-${beatId}`,
      items: [{ kind: 'label', str: 'hdr', size: 48, box: { x: 140, y: 110, w: 220, h: 48 } }],
      graphicBoxes: [{ x: 140, y: 180, w, h, kind: 'bar' }],
      inkBox: { x: 140, y: 110, w: Math.max(w, 1200), h: Math.max(h, 700) },
    },
  });
  const gfRes = evaluate([
    mkFillSample(3.0, 's01.a', 960, 500),  // ~34%
    mkFillSample(7.5, 's02.b', 800, 420),   // ~26% (worst!)
    mkFillSample(12.0, 's03.a', 900, 480), // ~31%
  ], { comp: 'motion', dur: 14.0, holds: [[0, 14.0]], enforceCanvasUtilization: false, enforceTextScale: false });
  const gfFail = gfRes.fails.find((f) => f.check === 'graphicFill');
  assert.ok(gfFail, 'expected graphicFill failure');
  assert.ok(gfFail.msg.includes('"s02.b"'), `expected worst beat s02.b in msg: ${gfFail.msg}`);
  assert.ok(gfFail.msg.includes('t=7.5'), `expected timestamp 7.5 in msg: ${gfFail.msg}`);
  assert.ok(gfFail.msg.includes('"s03.a"') && gfFail.msg.includes('"s01.a"'), `expected additional beats in msg: ${gfFail.msg}`);
});

test('Sprint 4 W6 Chromium: runLint(page) is strictly idempotent and non-destructive to window.LL state', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-w6-ll-'));
  try {
    const urls = {
      fontsCss: pathToFileURL(path.join(ROOT, 'engine/vendor/fonts.css')).toString(),
      tokensJs: pathToFileURL(path.join(ROOT, 'engine/tokens.js')).toString(),
      risoJs: pathToFileURL(path.join(ROOT, 'engine/riso.js')).toString(),
      inkJs: pathToFileURL(path.join(ROOT, 'engine/ink.js')).toString(),
      looksJs: pathToFileURL(path.join(ROOT, 'engine/looks.js')).toString(),
      fxJs: pathToFileURL(path.join(ROOT, 'engine/fx.js')).toString(),
      cueJs: pathToFileURL(path.join(ROOT, 'engine/cue.js')).toString(),
      vsJs: pathToFileURL(path.join(ROOT, 'engine/video-stage.js')).toString(),
    };
    const htmlPath = path.join(tmpDir, 'w6-ll.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${urls.fontsCss}">
<script src="${urls.tokensJs}"></script><script src="${urls.risoJs}"></script>
<script src="${urls.inkJs}"></script><script src="${urls.looksJs}"></script>
<script src="${urls.fxJs}"></script><script src="${urls.cueJs}"></script>
<script src="${urls.vsJs}"></script></head><body><div id="stage"></div><script>
(function () {
  var ep = {
    id: 'w6-idemp',
    scenes: [{
      id: 's01',
      initialParts: ['bars'],
      beats: [
        { id: 'b1', narration: 'First watch the primary bar grow across the plate cleanly right now.', subCues: [{ at: 'clause:0', reveal: ['bars'] }] },
        { id: 'b2', narration: 'Now watch the second stage enter and extend rightward cleanly.', subCues: [{ at: 'clause:0', focus: ['bars'] }] }
      ]
    }]
  };
  var assets = {
    order: ['bars'],
    anchors: { bars: { x: 140, y: 150, w: 1620, h: 760 } },
    parts: {
      bars: {
        box: { x: 140, y: 150, w: 1620, h: 760 },
        draw: function (S, pState, ctx) {
          var p = Math.max(0.2, ctx.speechP || 1);
          S.label(950, 175, 'Growth rate 0.8', { size: 48, c: 'mathInk' });
          S.bar(160, 215, Math.round(1560 * p), 620, 0.8, { c: 'c1', a: pState.effA });
        }
      }
    }
  };
  var reg = Ink.video.register(ep, assets, null);
  Ink.mount(document.getElementById('stage'), { scene: reg.scene, look: 'plate', pal: 'rose', ui: false });
  window.LL = { marker: 'team3-ll-live', timeline: reg.timeline, renderAt: function (t) { window.__ink.seek(t); return 'ok'; } };
  window.__inkRenderPrevParts = ['stale-part'];
})();
</script></body></html>`, 'utf8');

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(htmlPath).toString());
      try {
        await page.seek(1.5);
        const beforeT1 = await page.eval('Ink.probe().hash');
        await page.seek(4.8);
        const beforeT2 = await page.eval('Ink.probe().hash');
        await page.seek(1.5);

        const rep1 = await runLint(page, { sample: 'keyframes', enforceAttention: false });
        const afterState1 = await page.eval('({ t: Ink._activeCtrl.t, prevParts: window.__inkRenderPrevParts, llMarker: window.LL && window.LL.marker, llRenderType: typeof (window.LL && window.LL.renderAt) })');
        const rep2 = await runLint(page, { sample: 'keyframes', enforceAttention: false });
        const afterState2 = await page.eval('({ t: Ink._activeCtrl.t, prevParts: window.__inkRenderPrevParts, llMarker: window.LL && window.LL.marker })');

        assert.equal(rep1.pass, true, `expected pass: ${JSON.stringify(rep1.fails)}`);
        assert.deepEqual(rep1, rep2, 'two consecutive runLint(page) calls produce identical reports');
        assert.ok(Math.abs(afterState1.t - 1.5) < 1e-4 && Math.abs(afterState2.t - 1.5) < 1e-4, 'runLint restores initial stage time');
        assert.equal(afterState1.prevParts, null, 'runLint clears __inkRenderPrevParts cleanly');
        assert.equal(afterState1.llMarker, 'team3-ll-live', 'window.LL preserved');
        assert.equal(afterState1.llRenderType, 'function', 'window.LL.renderAt preserved');

        const afterT1 = await page.eval('Ink.probe().hash');
        await page.seek(4.8);
        const afterT2 = await page.eval('Ink.probe().hash');
        assert.equal(afterT1, beforeT1, 'hash at t1 identical after runLint');
        assert.equal(afterT2, beforeT2, 'hash at t2 identical after runLint');
      } finally {
        await page.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Sprint 5 W1 lint rules: rosePensOnly (aliases roseHueKept/focusPaletteOnlyLive), roseNoFlip, and noContainerGlow', () => {
  const rosePal = {
    id: 'rose',
    dark: false,
    paper: '#F4ECDD',
    paper2: '#EADFCB',
    ink: '#2B1A4F',
    mathInk: '#2B1A4F',
    mute: '#7B6E88',
    c1: '#6A4BA8',
    c2: '#FF5FA2',
    c3: '#C9A0FF',
    c4: '#D9C2FF',
  };
  const nightPal = {
    id: 'night',
    dark: true,
    paper: '#15122B',
    ink: '#F5EAD3',
    mathInk: '#F5EAD3',
    c1: '#6880F1',
    c2: '#4CC9F0',
    c3: '#F8348D',
    c4: '#B95AF7',
  };

  // 1. rosePensOnly: accepts locked 4 pens + mute #7B6E88 + paper mixes, rejects retired hexes
  const rhkPass = checkRosePensOnly({
    palette: rosePal,
    items: [
      { kind: 'label', str: 'Peak', c: 'c1', color: '#6A4BA8', underColor: '#2B1A4F', live: 0, effA: 1 },
      { kind: 'label', str: 'Curve', c: 'c4', color: '#D9C2FF', underColor: '#C2187E', live: 0, effA: 1 },
      { kind: 'label', str: 'Context', c: 'mute', color: '#7B6E88', live: 0, effA: 1 },
    ],
    paintedItems: [
      { kind: 'path', c: 'c2', color: '#FF5FA2', underColor: '#6B0F2E', live: 0, effA: 1 },
    ],
  });
  assert.equal(rhkPass.pass, true);
  assert.equal(checkRoseHueKept({
    palette: rosePal,
    items: [
      { kind: 'label', str: 'Wrong retired', c: 'c4', color: '#3A2766', live: 0, effA: 1 },
    ],
  }).pass, false);

  // 2. roseNoFlip: fails when resting item changes un-composited color on live frame
  const rnfPass = checkRoseNoFlip([
    { t: 0, probe: { palette: rosePal, items: [{ id: 'a', kind: 'label', str: 'A', c: 'c4', color: '#D9C2FF', live: 0, effA: 1 }, { id: 'b', kind: 'label', str: 'B', c: 'c3', color: '#C9A0FF', live: 0, effA: 1 }] } },
    { t: 1, probe: { palette: rosePal, items: [{ id: 'a', kind: 'label', str: 'A', c: 'c4', color: '#D9C2FF', live: 0, effA: 0.3 }, { id: 'b', kind: 'label', str: 'B', c: 'c2', color: '#FF5FA2', live: 1, effA: 1 }] } },
  ]);
  assert.equal(rnfPass.pass, true);
  const rnfFail = checkRoseNoFlip([
    { t: 0, probe: { palette: rosePal, items: [{ id: 'a', kind: 'label', str: 'A', c: 'c4', color: '#D9C2FF', live: 0, effA: 1 }] } },
    { t: 1, probe: { palette: rosePal, items: [{ id: 'a', kind: 'label', str: 'A', c: 'c4', color: '#2B1A4F', live: 0, effA: 0.3 }, { id: 'b', kind: 'label', str: 'B', c: 'c2', color: '#FF5FA2', live: 1, effA: 1 }] } },
  ]);
  assert.equal(rnfFail.pass, false);

  // 3. rosePensOnly / alias focusPaletteOnlyLive: allows P1..P4 at rest, rejects rogue/retired colors (#EE4C8B, #4A1670)
  assert.equal(checkFocusPaletteOnlyLive({
    palette: rosePal,
    items: [{ kind: 'label', str: 'Hot', c: 'c2', color: '#FF5FA2', underColor: '#6B0F2E', live: 0, effA: 1 }],
  }).pass, true);
  assert.equal(checkFocusPaletteOnlyLive({
    palette: rosePal,
    items: [{ kind: 'label', str: 'Retired', c: 'c1', color: '#EE4C8B', live: 0, effA: 1 }],
  }).pass, false);
  assert.equal(checkFocusPaletteOnlyLive({
    palette: rosePal,
    paintedItems: [{ kind: 'bar', c: 'c4', color: '#D9C2FF', underColor: '#4A1670', live: 0, effA: 1 }],
  }).pass, false);

  // 4. noContainerGlow: fails on > 8% area OR rect enclosing >= 2 items
  assert.equal(checkNoContainerGlow({
    palette: nightPal,
    glowLayers: [{ kind: 'path', shape: 'path', cls: 'wire', box: { x: 200, y: 200, w: 300, h: 120 }, area: 36000, enclosedItems: 1 }],
  }).pass, true);
  assert.equal(checkNoContainerGlow({
    palette: nightPal,
    glowLayers: [{ kind: 'glow', shape: 'rect', cls: 'container', box: { x: 100, y: 100, w: 900, h: 400 }, area: 360000, enclosedItems: 1 }],
  }).pass, false);
  assert.equal(checkNoContainerGlow({
    palette: nightPal,
    glowLayers: [{ kind: 'glow', shape: 'rect', cls: 'container', box: { x: 100, y: 100, w: 300, h: 200 }, area: 60000, enclosedItems: 3 }],
  }).pass, false);

  // Wired into evaluate()
  const evalFail = evaluate([{
    t: 0,
    probe: {
      palette: rosePal,
      items: [
        { kind: 'label', str: 'Bad', c: 'c4', color: '#DF73FF', live: 0, effA: 1, box: { x: 200, y: 200, w: 200, h: 48 } },
      ],
    },
  }], { enforceGraphicFill: false, enforceCanvasUtilization: false, enforceTextScale: false, enforceRestingContrast: false });
  assert.ok(evalFail.checks.rosePensOnly > 0);
  assert.equal(evalFail.pass, false);
});

test('Sprint 5 W1b: Rose restingContrast passes locked P1/P2/P3 pairs (including 0.85 rest under-print) while catching unbacked pastel ink', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;

  const sampleLiveRanks = makeGoodSample(1.8, 'rose-ranks-ok', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'Primary focus P2', size: 44, c: 'c2', live: 1, rank: 0, color: '#FF5FA2', underColor: '#6B0F2E', underOp: 1.0, effA: 1.0, box: { x: 260, y: 260, w: 340, h: 46 } },
      { kind: 'label', str: 'Secondary focus P4', size: 42, c: 'c4', live: 1, rank: 1, color: '#D9C2FF', underColor: '#C2187E', underOp: 1.0, effA: 1.0, box: { x: 260, y: 360, w: 360, h: 44 } },
      { kind: 'label', str: 'Resting P3 under-print', size: 44, c: 'c3', live: 0, color: '#C9A0FF', underColor: '#3D1E7A', underOp: 0.85, effA: 1.0, box: { x: 260, y: 420, w: 320, h: 44 } },
      { kind: 'label', str: 'Resting ink label', size: 40, c: 'ink', live: 0, color: rosePal.ink, effA: 1.0, box: { x: 260, y: 480, w: 320, h: 42 } },
    ],
  });
  sampleLiveRanks.settled = true;
  const passRes = checkRestingContrast([sampleLiveRanks], { palette: rosePal });
  assert.equal(passRes.pass, true, `Rose locked pens + 0.85 resting under-print must pass: ${JSON.stringify(passRes.violations)}`);

  const sampleUnbacked = makeGoodSample(1.9, 'rose-unbacked-fail', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'Unbacked P4 pastel', size: 42, c: 'c4', live: 1, rank: 1, color: '#D9C2FF', effA: 1.0, box: { x: 260, y: 360, w: 360, h: 44 } },
    ],
  });
  sampleUnbacked.settled = true;
  const failRes = checkRestingContrast([sampleUnbacked], { palette: rosePal });
  assert.equal(failRes.pass, false);
  assert.equal(failRes.violations.length, 1);
});

test('Sprint 5 R2 (F3/F4/F5/F7/F8): spotDimmed unblinded, missing container glow box fails, contentHash detects frozen breathing, F7 1-part & static-\\lv loophole, 34px c1 parity', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;
  const nightPal = tokens.palettes.night;

  // F3: spotDimmed: true items on Rose with effA > 0.05 must NOT bypass rosePensOnly
  const f3Sample = makeGoodSample(2.4, 'f3-spot-dimmed-retired-ink', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'Dimmed retired c1', size: 46, c: 'c1', live: 0, spotDimmed: true, effA: 0.30, color: '#EE4C8B', box: { x: 200, y: 200, w: 300, h: 48 } },
      { kind: 'label', str: 'Dimmed retired under', size: 46, c: 'c4', live: 0, spotDimmed: true, effA: 0.30, color: '#D9C2FF', underColor: '#4A1670', box: { x: 200, y: 300, w: 280, h: 48 } },
    ],
  });
  assert.equal(checkRosePensOnly([f3Sample], { palette: rosePal }).pass, false, 'F3: spotDimmed retired top hex must fail checkRosePensOnly');
  assert.equal(checkRoseHueKept([f3Sample], { palette: rosePal }).pass, false, 'F3: deprecated alias checkRoseHueKept delegates to checkRosePensOnly');

  // F4: container/rect glowLayer with missing box must fail checkNoContainerGlow
  const f4Sample = makeGoodSample(1.0, 'f4-null-box-container', {
    palette: nightPal,
    glowLayers: [
      { kind: 'focusGlow', shape: 'rect', cls: 'container', box: null, area: null, enclosedItems: 0 },
    ],
  });
  assert.equal(checkNoContainerGlow([f4Sample], { palette: nightPal }).pass, false, 'F4: rect/container glowLayer missing box/area must fail checkNoContainerGlow');

  // F5: Frozen Rose & Night breathing beats keep identical contentHash while SVG hash fluctuates
  const beats = [{ id: 'b0', start: 0, end: 3.0, voiceStart: 0.1, voiceEnd: 2.9 }];
  const frozenSamples = [0.2, 0.8, 1.4, 2.0, 2.6].map((t, idx) => ({
    t,
    kind: 'speech-liveness',
    beatId: 'b0',
    speechWindow: [0.1, 2.9],
    activeSpeechDur: 2.8,
    probe: makeGoodSample(t, `breathing-hash-${idx}`, {
      contentHash: 'frozen-content-hash',
      palette: rosePal,
      attention: { beatId: 'b0', beatStart: 0, beatEnd: 3.0, clauseCount: 1, contentItemCount: 2, partCount: 1, litCount: 1, dimCount: 1 },
    }).probe,
  }));
  const liveFail = checkMotionLiveness(frozenSamples, { comp: 'motion', beats });
  assert.equal(liveFail.pass, false, 'F5: identical contentHash over >= 2.0s speech must fail checkMotionLiveness even when breathing hash changes');
  const motionEvalFail = evaluate(frozenSamples.map((s) => ({ t: s.t, probe: s.probe })), { comp: 'motion', dur: 3.0, enforceCanvasUtilization: false, enforceTextScale: false, enforceAttention: false });
  assert.equal(motionEvalFail.checks.motion, 0, 'F5: identical contentHash over motion frames yields 0 changed fraction despite breathing probe.hash diff');
  assert.ok(motionEvalFail.fails.some((f) => f.check === 'motion'), 'F5: identical contentHash over motion frames fails motion gate despite breathing probe.hash diff');

  const movingSamples = [0.2, 0.8, 1.4, 2.0, 2.6].map((t, idx) => ({
    t,
    kind: 'speech-liveness',
    beatId: 'b0',
    speechWindow: [0.1, 2.9],
    activeSpeechDur: 2.8,
    probe: makeGoodSample(t, `breathing-hash-${idx}`, {
      contentHash: `moving-content-${idx}`,
      palette: rosePal,
      attention: { beatId: 'b0', beatStart: 0, beatEnd: 3.0, clauseCount: 1, contentItemCount: 2, partCount: 1, litCount: 1, dimCount: 1 },
    }).probe,
  }));
  const livePass = checkMotionLiveness(movingSamples, { comp: 'motion', beats });
  assert.equal(livePass.pass, true, 'F5: changing contentHash must pass checkMotionLiveness');

  // F7: 1-part 2-clause animated beat with 1 semanticGroup must NOT false-fail; static unbacked \lv loophole must FAIL
  const onePartSamples = [
    makeGoodSample(0.2, 'f7-1p-a', { attention: { beatId: 'b1p', beatStart: 0, beatEnd: 3, clauseIdx: 0, clauseCount: 2, formulaCount: 0, contentItemCount: 2, partCount: 1, semanticGroupCount: 1, litCount: 0, dimCount: 0 } }),
    makeGoodSample(1.8, 'f7-1p-b', { attention: { beatId: 'b1p', beatStart: 0, beatEnd: 3, clauseIdx: 1, clauseCount: 2, formulaCount: 0, contentItemCount: 2, partCount: 1, semanticGroupCount: 1, litCount: 0, dimCount: 0 } }),
  ];
  assert.equal(checkAttentionChoreography(onePartSamples, { minClauses: 2 }).count, 0, 'F7: 1-part 1-semanticGroup 2-clause beat must not false-fail');

  const staticLvSamples = [
    makeGoodSample(0.2, 'f7-lv-a', { attention: { beatId: 'blv', beatStart: 0, beatEnd: 3, clauseIdx: 0, clauseCount: 2, formulaCount: 1, contentItemCount: 2, partCount: 2, semanticGroupCount: 2, litCount: 1, dimCount: 0, hasLvMath: true, lvSignature: '0:1', spotlightActive: false, beatFocusOpsCount: 0, focusTargets: [] } }),
    makeGoodSample(1.8, 'f7-lv-b', { attention: { beatId: 'blv', beatStart: 0, beatEnd: 3, clauseIdx: 1, clauseCount: 2, formulaCount: 1, contentItemCount: 2, partCount: 2, semanticGroupCount: 2, litCount: 1, dimCount: 0, hasLvMath: true, lvSignature: '0:1', spotlightActive: false, beatFocusOpsCount: 0, focusTargets: [] } }),
  ];
  assert.ok(checkAttentionChoreography(staticLvSamples, { minClauses: 2 }).count >= 1, 'F7: unbacked static \\lv without active focus ops/spotlight must fail checkAttentionChoreography');

  // F8: 34px W1 Rose c1 (#6A4BA8 with #2B1A4F 0.85 under-print) passes BOTH restingContrast and rosePensOnly
  const f8Sample = makeGoodSample(0.2, 'f8-34px-c1', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'Step', size: 34, c: 'c1', live: 0, color: '#6A4BA8', underColor: '#2B1A4F', underOp: 0.85, effA: 1.0, box: { x: 240, y: 240, w: 120, h: 36 } },
    ],
  });
  f8Sample.settled = true;
  assert.equal(checkRestingContrast([f8Sample], { palette: rosePal }).pass, true, 'F8: 34px Rose c1 passes restingContrast');
  assert.equal(checkRosePensOnly([f8Sample], { palette: rosePal }).pass, true, 'F8: 34px Rose c1 passes rosePensOnly');
});

test('Sprint 5 R3 (N5, N6, N8): beatFocusOpsCount loophole closed, Rose 4-pen strict lock vs custom light palettes', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;

  // N5: static \lv with beatFocusOpsCount >= 1 and spotlightActive: false must FAIL checkAttentionChoreography
  const loopholeSamples = [
    makeGoodSample(0.2, 'n5-a', {
      attention: {
        beatId: 'bn5', beatStart: 0, beatEnd: 3, clauseIdx: 0, clauseCount: 2,
        formulaCount: 1, contentItemCount: 2, partCount: 2, semanticGroupCount: 2,
        litCount: 1, dimCount: 0, hasLvMath: true, lvSignature: '0:1',
        spotlightActive: false, beatFocusOpsCount: 1, focusTargets: [],
      },
    }),
    makeGoodSample(1.8, 'n5-b', {
      attention: {
        beatId: 'bn5', beatStart: 0, beatEnd: 3, clauseIdx: 1, clauseCount: 2,
        formulaCount: 1, contentItemCount: 2, partCount: 2, semanticGroupCount: 2,
        litCount: 1, dimCount: 0, hasLvMath: true, lvSignature: '0:1',
        spotlightActive: false, beatFocusOpsCount: 1, focusTargets: [],
      },
    }),
  ];
  assert.ok(checkAttentionChoreography(loopholeSamples, { minClauses: 2 }).count >= 1, 'N5: beatFocusOpsCount >= 1 must not rescue unbacked static \\lv');

  // N5: spotlightActive: true on a static-\lv-only frame without dimCount >= 1 or dynamic lvSigs must STILL fail
  const spotStaticLv = [
    makeGoodSample(0.2, 'n5-c', {
      attention: {
        beatId: 'bn5s', beatStart: 0, beatEnd: 3, clauseIdx: 0, clauseCount: 2,
        formulaCount: 1, contentItemCount: 2, partCount: 2, semanticGroupCount: 2,
        litCount: 1, dimCount: 0, hasLvMath: true, lvSignature: 'x=1',
        spotlightActive: true, beatFocusOpsCount: 1, focusTargets: ['eq:x'],
      },
    }),
    makeGoodSample(1.8, 'n5-d', {
      attention: {
        beatId: 'bn5s', beatStart: 0, beatEnd: 3, clauseIdx: 1, clauseCount: 2,
        formulaCount: 1, contentItemCount: 2, partCount: 2, semanticGroupCount: 2,
        litCount: 1, dimCount: 0, hasLvMath: true, lvSignature: 'x=1',
        spotlightActive: true, beatFocusOpsCount: 1, focusTargets: ['eq:x'],
      },
    }),
  ];
  assert.ok(checkAttentionChoreography(spotStaticLv, { minClauses: 2 }).count >= 1, 'N5: static \\lv with dimCount=0 and invariant lvSignature must fail even when spotlightActive=true');

  // N6 (W1): Rose locks strictly to P1..P4 + mute + paper mixes; arbitrary unapproved hexes fail on Rose while non-Rose custom palettes stay exempt
  assert.equal(checkRosePensOnly({
    palette: rosePal,
    items: [{ kind: 'label', str: 'Locked P2', size: 42, c: 'c2', color: '#FF5FA2', underColor: '#6B0F2E', live: 0, effA: 1 }],
  }, { palette: rosePal }).pass, true, 'N6: locked P2 passes checkRosePensOnly');
  assert.equal(checkRosePensOnly({
    palette: rosePal,
    items: [{ kind: 'label', str: 'Unapproved custom hex', size: 42, c: 'data:#a51747', color: '#a51747', underColor: '#6b0f2e', live: 0, effA: 1 }],
  }, { palette: rosePal }).pass, false, 'N6: W1 strictly rejects unapproved hex on Rose');

  // N8: paper mix of locked pen (#6A4BA8 -> #F4ECDD) and custom light palette white lift pass checkRestingContrast
  const customLightPal = { ...rosePal, id: 'custom-light' };
  const n8Sample = makeGoodSample(0.2, 'n8-white-34px', {
    palette: customLightPal,
    items: [
      { kind: 'label', str: 'White data lifted', size: 34, c: 'data:#ffffff', rawColor: '#ffffff', contrastLifted: true, color: '#807795', live: 0, effA: 1.0, box: { x: 240, y: 240, w: 180, h: 36 } },
    ],
  });
  n8Sample.settled = true;
  assert.equal(checkRestingContrast([n8Sample], { palette: customLightPal }).pass, true, 'N8: lifted white data: 34px passes checkRestingContrast');
  assert.equal(checkRosePensOnly([n8Sample], { palette: customLightPal }).pass, true, 'N8: non-Rose custom light palette passes checkRosePensOnly');
});

test('restingContrast: W1 0.85 under-print & 2.5s ramp window, R3 rejected-item & spotDimmed exemptions, fails unflagged dim/unbacked pastel', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;

  // 1. Rejected item (R3 Margin bracket, effA=0.50, live=0) flagged via it.rejected or probe.rejectedItems MUST PASS
  const rejectedCut = makeGoodSample(0, 'rc-rejected', {
    palette: rosePal,
    items: [
      { id: 'r99', kind: 'label', str: '99', size: 34, c: 'ink', color: rosePal.ink, effA: 0.50, rejected: true, box: { x: 400, y: 300, w: 60, h: 36 } },
      { id: 'k12', kind: 'label', str: '12', size: 34, c: 'ink', color: rosePal.ink, effA: 1.0, box: { x: 400, y: 240, w: 60, h: 36 } },
    ],
    rejectedItems: [{ id: 'r99', p: 1, itemBox: { x: 400, y: 300, w: 60, h: 36 } }],
  });
  assert.equal(checkRestingContrast([rejectedCut]).pass, true, 'R3 rejected dimmed item passes restingContrast');

  // 2. Non-spotlight form cells and overlay trails marked spotDimmed: true MUST PASS
  const formPeers = makeGoodSample(0, 'rc-peers', {
    palette: rosePal,
    items: [
      { kind: 'cell', str: 'APPLE', size: 40, c: 'ink', color: rosePal.ink, effA: 0.45, spotDimmed: true, box: { x: 240, y: 320, w: 140, h: 42 } },
      { kind: 'label', str: '37.5', size: 46, c: 'c4', color: rosePal.c4, effA: 0.45, spotDimmed: true, box: { x: 420, y: 640, w: 90, h: 46 } },
      { kind: 'label', str: '0.25', size: 36, c: 'mute', color: rosePal.mute, effA: 0.65, spotDimmed: true, box: { x: 560, y: 640, w: 90, h: 38 } },
      { kind: 'cell', str: 'CHERRY', size: 40, c: 'ink', color: rosePal.ink, effA: 1.0, box: { x: 240, y: 420, w: 160, h: 42 } },
    ],
  });
  assert.equal(checkRestingContrast([formPeers]).pass, true, 'explicitly spotDimmed form/trail peers pass restingContrast');

  // 3. Live item (live: 1, effA: 0.20) STILL FAILS even if marked rejected
  const liveRejected = makeGoodSample(0, 'rc-live-rejected', {
    palette: rosePal,
    items: [
      { id: 'r-act', kind: 'label', str: 'active', size: 40, c: 'c3', live: 1, rejected: true, color: rosePal.c3, effA: 0.20, box: { x: 400, y: 300, w: 120, h: 42 } },
    ],
  });
  assert.equal(checkRestingContrast([liveRejected]).pass, false, 'live item marked rejected at low effA must still fail restingContrast');

  // 4. Unflagged dimmed resting item (mute @ 0.50, no spotDimmed, not rejected) alongside 1.0 sibling MUST FAIL
  const unflaggedDim = makeGoodSample(0, 'rc-unflagged-dim', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'muddy label', size: 40, c: 'mute', color: rosePal.mute, effA: 0.50, box: { x: 300, y: 300, w: 220, h: 42 } },
      { kind: 'label', str: 'hero header', size: 48, c: 'ink', color: rosePal.ink, effA: 1.0, box: { x: 300, y: 200, w: 240, h: 48 } },
    ],
  });
  assert.equal(checkRestingContrast([unflaggedDim]).pass, false, 'unflagged dimmed mute label alongside 1.0 sibling must fail restingContrast');

  // 5. Full-opacity unbacked pastel Rose c3 (#C9A0FF alone < 3.0:1) FAILS, while 0.85 under-print (#3D1E7A) PASSES (W1 §8)
  const unbackedC3 = makeGoodSample(0, 'rc-unbacked-c3', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'raw c3', size: 40, c: 'c3', color: rosePal.c3, effA: 1.0, box: { x: 300, y: 400, w: 160, h: 42 } },
    ],
  });
  assert.equal(checkRestingContrast([unbackedC3]).pass, false, 'unbacked Rose c3 (#C9A0FF) without underColor fails restingContrast');
  const underprintC3 = makeGoodSample(0, 'rc-underprint-c3', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'under c3', size: 40, c: 'c3', color: rosePal.c3, underColor: '#3D1E7A', effA: 1.0, box: { x: 300, y: 400, w: 160, h: 42 } },
    ],
  });
  assert.equal(checkRestingContrast([underprintC3]).pass, true, 'Rose c3 with default 0.85 under-print (#3D1E7A) passes restingContrast');

  // 6. Unrelated rejectedItems entry does NOT exempt another non-rejected dim label
  const unrelatedRej = makeGoodSample(0, 'rc-unrelated-rej', {
    palette: rosePal,
    items: [
      { id: 'u1', kind: 'label', str: 'unrelated dim', size: 34, c: 'ink', color: rosePal.ink, effA: 0.45, box: { x: 500, y: 500, w: 120, h: 36 } },
    ],
    rejectedItems: [{ id: 'other', p: 1, itemBox: { x: 100, y: 100, w: 80, h: 36 } }],
  });
  assert.equal(checkRestingContrast([unrelatedRej]).pass, false, 'unrelated rejectedItems box must not exempt non-rejected dim label');

  // 7. W1 §8: 2.5 s transient ramp window exempts R3 Slow transitions (1.8 / 2.1 / 2.4 s) while failing settled frame
  const rampStart = makeGoodSample(1.0, 'rc-ramp-0', {
    palette: rosePal,
    items: [{ id: 'a', kind: 'label', str: 'fading', size: 40, c: 'ink', color: rosePal.ink, effA: 1.0, box: { x: 300, y: 300, w: 120, h: 40 } }],
  });
  const rampMid22 = makeGoodSample(3.2, 'rc-ramp-22', {
    palette: rosePal,
    items: [{ id: 'a', kind: 'label', str: 'fading', size: 40, c: 'ink', color: rosePal.ink, effA: 0.25, box: { x: 300, y: 300, w: 120, h: 40 } }],
  });
  assert.equal(checkRestingContrast([rampStart, rampMid22]).pass, true, 'W1 2.5 s transient ramp window exempts 2.2 s smoothstep fade');
  const rampSettled = makeGoodSample(4.5, 'rc-ramp-45', {
    palette: rosePal,
    items: [{ id: 'a', kind: 'label', str: 'stalled', size: 40, c: 'ink', color: rosePal.ink, effA: 0.25, box: { x: 300, y: 300, w: 120, h: 40 } }],
  });
  assert.equal(checkRestingContrast([rampStart, rampMid22, rampSettled]).pass, false, 'stalled dim item past 2.5 s ramp window must still fail');
});

test('rosePensOnly & paletteCollision: canonical W1 Rose passes, custom light palettes skip Rose-only check, retired inks fail', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;
  const swappedDrawPal = { ...rosePal, c1: rosePal.c2, c2: rosePal.c1 };

  // 1. Canonical and swapped W1 Rose probes pass checkRosePensOnly, checkPaletteCollision, and evaluate
  const swappedProbe = {
    palette: rosePal,
    swap: true,
    drawPalette: swappedDrawPal,
    items: [
      { kind: 'tag', str: 'A', size: 44, c: 'c1', color: '#FF5FA2', underColor: '#6B0F2E', live: 0, effA: 1.0, box: { x: 200, y: 200, w: 60, h: 46 } },
      { kind: 'tag', str: 'B', size: 44, c: 'c2', color: '#6A4BA8', underColor: '#2B1A4F', live: 0, effA: 1.0, box: { x: 600, y: 200, w: 60, h: 46 } },
    ],
    paintedItems: [
      { kind: 'pip', c: 'c3', color: '#C9A0FF', underColor: '#3D1E7A', live: 0, effA: 1.0 },
      { kind: 'pip', c: 'c4', color: '#D9C2FF', underColor: '#C2187E', live: 0, effA: 1.0 },
    ],
    inkBox: { x: 180, y: 180, w: 1200, h: 700 },
    minFont: 44,
    words: 2,
    textOverlap: 0,
    outOfSafe: 0,
    hash: 'swap-ok',
  };
  assert.equal(checkRosePensOnly(swappedProbe).pass, true, 'swapped W1 Rose probe passes checkRosePensOnly');
  assert.equal(checkPaletteCollision(swappedProbe.palette).pass, true, 'canonical W1 Rose palette passes checkPaletteCollision');
  const evalSwapped = evaluate([{ t: 0, probe: swappedProbe }], {
    comp: 'static', enforceGraphicFill: false, enforceCanvasUtilization: false, enforceTextScale: false,
  });
  assert.equal(evalSwapped.checks.rosePensOnly, 0);
  assert.equal(evalSwapped.checks.paletteCollision, 0);
  assert.equal(evalSwapped.pass, true, `evaluate on swapped probe must pass: ${JSON.stringify(evalSwapped.fails)}`);

  // 2. Retired Rose hexes (#3A2766, #DF73FF, #4A1670, #D4276F, #EE4C8B) MUST FAIL checkRosePensOnly
  for (const retiredHex of ['#3A2766', '#DF73FF', '#4A1670', '#D4276F', '#EE4C8B']) {
    const badRes = checkRosePensOnly({
      palette: rosePal,
      items: [{ kind: 'tag', str: 'A', size: 44, c: 'c1', color: retiredHex, live: 0, effA: 1.0 }],
    });
    assert.equal(badRes.pass, false, `retired Rose hex ${retiredHex} must fail checkRosePensOnly`);
  }

  // 3. Paper mix of locked pen (#6A4BA8 -> #F4ECDD) passes checkRosePensOnly; mix toward #2B1A4F hitting retired #3A2766 fails
  assert.equal(checkRosePensOnly({
    palette: rosePal,
    items: [{ kind: 'label', str: 'Paper wash mix', size: 44, c: 'c1', color: '#AF9CC2', live: 0, effA: 1.0 }],
  }).pass, true, 'mix of locked pen #6A4BA8 toward paper #F4ECDD passes checkRosePensOnly');

  // 4. Non-Rose custom light palette (id: 'forest-light') passes checkRosePensOnly with its own inks
  const customLightPal = {
    ...rosePal,
    id: 'forest-light',
    cat1: '#15803d',
    cat2: '#0f766e',
    cat3: '#b45309',
    cat4: '#4338ca',
  };
  assert.equal(checkRosePensOnly({
    palette: customLightPal,
    drawPalette: customLightPal,
    paintedItems: [{ kind: 'pip', c: 'cat1', color: '#15803d', live: 0, effA: 1.0 }],
  }).pass, true, 'custom non-Rose palette passes checkRosePensOnly');
});

test('checkRoseNoFlip catches flips on duplicate anonymous labels at distinct positions and same-frame occurrences', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;

  // 1. Two anonymous 'X' labels at different positions: second flips #15803d -> #2B1A4F
  const restBoxes = makeGoodSample(0, 'rnf-dup-rest', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0, box: { x: 200, y: 200, w: 40, h: 44 } },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#15803d', live: 0, effA: 1.0, box: { x: 600, y: 200, w: 40, h: 44 } },
      { kind: 'label', str: 'focus target', size: 44, c: 'c3', color: rosePal.c3, live: 0, effA: 1.0, box: { x: 900, y: 200, w: 120, h: 44 } },
    ],
  });
  const activeBoxesFlip = makeGoodSample(1, 'rnf-dup-flip', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0, box: { x: 200, y: 200, w: 40, h: 44 } },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0, box: { x: 600, y: 200, w: 40, h: 44 } },
      { kind: 'label', str: 'focus target', size: 44, c: 'c3', color: '#FF5FA2', live: 1.0, effA: 1.0, box: { x: 900, y: 200, w: 120, h: 44 } },
    ],
  });
  const boxFlipRes = checkRoseNoFlip([restBoxes, activeBoxesFlip]);
  assert.equal(boxFlipRes.pass, false, 'checkRoseNoFlip must catch flip on second anonymous X label at different position');

  // 2. Two anonymous 'X' labels without boxes: second flips -> FAILS; first becomes live while second stays -> PASSES
  const restNoBox = makeGoodSample(0, 'rnf-nobox-rest', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0 },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#15803d', live: 0, effA: 1.0 },
      { kind: 'label', str: 'other', size: 44, c: 'c3', color: rosePal.c3, live: 0, effA: 1.0 },
    ],
  });
  const flipNoBox = makeGoodSample(1, 'rnf-nobox-flip', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0 },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0 },
      { kind: 'label', str: 'other', size: 44, c: 'c3', color: '#FF5FA2', live: 1.0, effA: 1.0 },
    ],
  });
  const liveFirstNoBox = makeGoodSample(1, 'rnf-nobox-live1', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#FF5FA2', live: 1.0, effA: 1.0 },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#15803d', live: 0, effA: 1.0 },
      { kind: 'label', str: 'other', size: 44, c: 'c3', color: rosePal.c3, live: 0, effA: 1.0 },
    ],
  });
  assert.equal(checkRoseNoFlip([restNoBox, flipNoBox]).pass, false, 'checkRoseNoFlip must catch flip on second boxless duplicate anonymous label');
  assert.equal(checkRoseNoFlip([restNoBox, liveFirstNoBox]).pass, true, 'checkRoseNoFlip must not false-positive when first boxless duplicate becomes live');

  // 3. Fading item 0 to effA <= 0.05 must NOT shift item 1's duplicate occurrence index (Major #3)
  const fadeKeepNoBox = makeGoodSample(1, 'rnf-fade-keep', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 0.03 },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#15803d', live: 0, effA: 1.0 },
      { kind: 'label', str: 'other', size: 44, c: 'c3', color: '#FF5FA2', live: 1.0, effA: 1.0 },
    ],
  });
  const fadeFlipNoBox = makeGoodSample(1, 'rnf-fade-flip', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 0.03 },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 1.0 },
      { kind: 'label', str: 'other', size: 44, c: 'c3', color: '#FF5FA2', live: 1.0, effA: 1.0 },
    ],
  });
  assert.equal(checkRoseNoFlip([restNoBox, fadeKeepNoBox]).pass, true, 'checkRoseNoFlip keeps item 1 slot stable when item 0 fades to effA=0.03');
  assert.equal(checkRoseNoFlip([restNoBox, fadeFlipNoBox]).pass, false, 'checkRoseNoFlip catches flipped item 1 when item 0 fades to effA=0.03');

  const restFadeFirstNoBox = makeGoodSample(0, 'rnf-fade-base', {
    palette: rosePal,
    items: [
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#2B1A4F', live: 0, effA: 0.03 },
      { kind: 'label', str: 'X', size: 44, c: 'ink', color: '#15803d', live: 0, effA: 1.0 },
      { kind: 'label', str: 'other', size: 44, c: 'c3', color: rosePal.c3, live: 0, effA: 1.0 },
    ],
  });
  assert.equal(checkRoseNoFlip([restFadeFirstNoBox, flipNoBox]).pass, false, 'checkRoseNoFlip catches item 1 flip even when item 0 is effA=0.03 in baseline');
  assert.equal(checkRoseNoFlip([restFadeFirstNoBox, liveFirstNoBox]).pass, true, 'checkRoseNoFlip allows item 0 becoming live when item 0 was effA=0.03 in baseline');
});

test('duotoneColors <= 0.05 deadband & timed table/matrix dimmed peers pass Rose & restingContrast checks in Chromium', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-duotone-peers-'));
  try {
    const u = (rel) => pathToFileURL(path.join(ROOT, rel)).toString();
    const htmlPath = path.join(tmpDir, 'duotone-peers.html');
    fs.writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${u('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${u('engine/vendor/katex/katex.min.css')}">
<script src="${u('engine/vendor/katex/katex.min.js')}"></script>
<script src="${u('engine/tokens.js')}"></script>
<script src="${u('engine/riso.js')}"></script>
<script src="${u('engine/ink.js')}"></script>
<script src="${u('engine/looks.js')}"></script>
<script src="${u('engine/micro.js')}"></script>
<script src="${u('engine/fx.js')}"></script>
<script src="${u('engine/cue.js')}"></script>
<script src="${u('engine/story.js')}"></script>
<script src="${u('engine/tour.js')}"></script>
<script src="${u('forms/table.js')}"></script>
<script src="${u('forms/matrix.js')}"></script>
<script src="${u('patterns/build-up.js')}"></script>
</head><body><div id="stage"></div><script>
(function () {
  var ctrl = null;
  function mountScene(scene, palName) {
    if (ctrl && ctrl.destroy) ctrl.destroy();
    var el = document.getElementById('stage');
    el.innerHTML = '';
    ctrl = Ink.mount(el, { scene: scene, look: 'plate', pal: palName || 'rose', ui: false });
    return window.__ink.ready.then(function () { return true; });
  }
  window.mountCase = function (which, palName) {
    if (which === 'duotone') {
      return mountScene({
        id: 'u-duotone-thresh',
        dur: 3.0,
        draw: function (S, t) {
          var liveVal = t < 1.0 ? 0.03 : (t < 2.0 ? 0 : 1.0);
          S.label(480, 320, 'Sub threshold ink', { size: 48, c: 'ink', live: liveVal });
          S.label(480, 440, 'Sub threshold c1', { size: 48, c: 'c1', live: liveVal });
          S.pip(380, 320, 14, { c: 'cat2', live: liveVal });
        }
      });
    }
    if (which === 'reject-brackets') {
      return mountScene({
        id: 'u-reject-brackets',
        dur: 3.0,
        draw: function (S, t) {
          window.__hasSStrike = typeof S.strike;
          S.label(560, 180, 'Anchor header', { size: 48, c: 'ink' });
          if (t < 1.5) {
            S.label(340, 320, 'unrelated dim', { size: 34, c: 'ink', a: 0.45 });
            S.label(560, 440, 'other cell', { size: 40, c: 'c1', rejected: true, rejectNote: 'wrong' });
          } else {
            S.label(340, 320, 'rejected cut', { size: 34, c: 'ink', a: 0.45, rejected: true });
          }
        }
      });
    }
    if (which === 'math-rejects') {
      return mountScene({
        id: 'u-math-rejects',
        dur: 3.0,
        draw: function (S, t) {
          if (t < 1.0) {
            S.math(420, 320, 'x_1', { size: 64, a: 0.03 });
            S.math(760, 320, 'x_2', { size: 64, a: 0.80, rejected: true });
          } else if (t < 2.0) {
            S.math(760, 320, 'x_2', { size: 64, a: 0.80, rejected: true, id: 'm-two' });
          } else {
            S.math(420, 320, 'x_1', { size: 64, a: 0.03, id: 'm-one' });
            S.math(760, 320, 'x_2', { size: 64, a: 0.80, rejected: true, id: 'm-two' });
          }
        }
      });
    }
    if (which === 'math-rejects-scaled') {
      return mountScene({
        id: 'u-math-rejects-scaled',
        dur: 1.0,
        draw: function (S) {
          S.g({ scale: 2 }, function () {
            S.math(500, 400, 'x_1', { size: 64, rejected: true });
          });
        }
      });
    }
    if (which === 'custom-pal-plain' || which === 'custom-pal-swap') {
      var rose = Ink.palette('rose');
      Ink.palette({
        id: 'forest-light',
        kind: rose.kind,
        dark: false,
        paper: rose.paper,
        paper2: rose.paper2,
        ink: rose.ink,
        mathInk: rose.mathInk,
        mute: rose.mute,
        c1: rose.c1,
        c2: rose.c2,
        c3: rose.c3,
        c4: rose.c4,
        cat1: '#15803d',
        cat2: '#0f766e',
        cat3: '#b45309',
        cat4: '#4338ca'
      });
      return mountScene({
        id: 'u-' + which,
        dur: 2.0,
        swap: which === 'custom-pal-swap',
        draw: function (S) {
          S.pip(300, 300, 16, { c: 'cat1' });
          S.label(480, 300, 'Leaf', { size: 48, c: 'c1' });
          S.label(480, 400, 'Stem', { size: 48, c: 'ink' });
        }
      }, 'forest-light');
    }
    var pal = palName || 'rose';
    var spec = which === 'table'
      ? {
        id: 'u-tbl-buildup-' + pal,
        form: 'table', variant: 'lookup', pattern: 'build-up',
        look: 'plate', pal: pal,
        data: {
          cols: [{ name: 'Key', type: 'category' }, { name: 'Tag', type: 'text' }, { name: 'Val', type: 'number' }],
          rows: [['Alpha', 'low', 12.5], ['Beta', 'mid', 48.2], ['Gamma', 'top', 91.0]]
        },
        params: { row: 1, col: 1 }
      }
      : {
        id: 'u-mat-buildup-' + pal,
        form: 'matrix', variant: 'grid', pattern: 'build-up',
        look: 'plate', pal: pal,
        data: { a: [[1, 2], [3, 4]] },
        params: { row: 1, col: 1 }
      };
    Ink.story(spec, { comp: 'timed', target: 'column' });
    return mountScene(Ink.scene(spec.id), pal);
  };
  window.sampleBuildUpSteps = async function (nSteps) {
    var M = Ink.tokens.motion.calm;
    var step = M.move + M.hold;
    var t0 = 0.3;
    var out = [];
    for (var k = 0; k < nSteps; k++) {
      var tk = t0 + k * step + step * 0.52;
      Ink._activeCtrl.seek(tk);
      await window.__ink.frameReady;
      out.push({ k: k, t: Math.round(tk * 100) / 100, probe: Ink.probe() });
    }
    return out;
  };
  window.sampleRange = async function (step) {
    var dur = Ink._activeCtrl.dur;
    var out = [];
    for (var t = 0.5; t <= dur + 1e-6; t += (step || 0.5)) {
      Ink._activeCtrl.seek(Math.min(dur, t));
      await window.__ink.frameReady;
      out.push({ t: Math.round(Math.min(dur, t) * 100) / 100, probe: Ink.probe() });
    }
    Ink._activeCtrl.seek(dur);
    await window.__ink.frameReady;
    var settled = { t: dur, settled: true, probe: Ink.probe() };
    out.push(settled);
    return out;
  };
  window.sampleWindow = async function (tStart, tEnd, dt) {
    var dur = Ink._activeCtrl.dur;
    var out = [];
    for (var t = tStart; t <= tEnd + 1e-6; t = Math.round((t + dt) * 1000) / 1000) {
      var tt = Math.min(dur, t);
      Ink._activeCtrl.seek(tt);
      await window.__ink.frameReady;
      out.push({ t: Math.round(tt * 1000) / 1000, probe: Ink.probe() });
    }
    return out;
  };
  window.mountCase('duotone');
})();
</script></body></html>`, 'utf8');

    await withBrowser(async (browser) => {
      const page = await browser.page(pathToFileURL(htmlPath).toString());
      try {
        // 1. Sub-0.05 live value on Rose keeps exact resting colors (no duotone blend leak)
        await page.eval("window.mountCase('duotone')");
        const duo = await page.eval(`(async function () {
          Ink._activeCtrl.seek(0.5); await window.__ink.frameReady; var p05 = Ink.probe();
          Ink._activeCtrl.seek(1.5); await window.__ink.frameReady; var p15 = Ink.probe();
          Ink._activeCtrl.seek(2.5); await window.__ink.frameReady; var p25 = Ink.probe();
          return { p05: p05, p15: p15, p25: p25 };
        })()`);
        assert.equal(checkRoseHueKept(duo.p05).pass, true, `sub-0.05 live must pass roseHueKept: ${JSON.stringify(checkRoseHueKept(duo.p05).violations)}`);
        assert.equal(checkRoseNoFlip([{ t: 0.5, probe: duo.p05 }, { t: 1.5, probe: duo.p15 }]).pass, true, 'sub-0.05 live to 0 must not flip colors');
        assert.deepEqual(
          duo.p05.items.map((it) => [it.str, it.color]),
          duo.p15.items.map((it) => [it.str, it.color]),
          'live=0.03 items must render identical hex to live=0',
        );
        assert.deepEqual(
          duo.p05.paintedItems.map((it) => [it.kind, it.c, it.color]),
          duo.p15.paintedItems.map((it) => [it.kind, it.c, it.color]),
          'live=0.03 paintedItems (cat2 pip) must render identical hex to live=0',
        );
        assert.equal(checkFocusPaletteOnlyLive(duo.p25).pass, true, 'live=1.0 passes checkRosePensOnly/checkFocusPaletteOnlyLive');
        assert.equal(duo.p25.items[0].color, duo.p15.items[0].color, 'W1: live=1.0 preserves ink hex without flipping color');
        assert.ok(duo.p25.paintedItems[0].underOp >= 0.99 && duo.p15.paintedItems[0].underOp <= 0.86, 'W1: live=1.0 lifts under-print opacity 0.85 -> 1.0');

        // 2 & 3. Timed table/lookup and matrix/grid dimmed peers on Rose AND Night:
        //        rest on=1.0 / peer=0.45; Rose spotlight on=0.30 / peer=0.30 (W1);
        //        Night spotlight on=0.42 / peer=0.42; smooth transition.
        const findCell = (probe, label) => (probe.items || []).find(
          (it) => String(it.str || '').trim().toUpperCase() === String(label).toUpperCase() && Number(it.size) < 120,
        );
        for (const palName of ['rose', 'night']) {
          const wantSpotDim = palName === 'night' ? 0.42 : 0.30;
          for (const formCase of ['table', 'matrix']) {
            await page.eval(`window.mountCase('${formCase}', '${palName}')`);
            const samples = await page.eval('window.sampleRange(0.5)');
            const stepSamples = await page.eval(`window.sampleBuildUpSteps(${formCase === 'table' ? 3 : 4})`);
            const transSamples = formCase === 'matrix' ? await page.eval('window.sampleWindow(1.10, 2.66, 0.02)') : [];
            const allSamples = [...samples, ...stepSamples, ...transSamples];
            const rc = checkRestingContrast(allSamples);
            assert.equal(rc.pass, true, `${formCase} (${palName}) timed build-up failed restingContrast: ${JSON.stringify(rc.violations)}`);
            if (palName === 'rose') {
              const rhk = checkRoseHueKept(allSamples);
              const rnf = checkRoseNoFlip(allSamples);
              const fpo = checkFocusPaletteOnlyLive(allSamples);
              assert.equal(rhk.pass, true, `${formCase} (rose) timed build-up failed roseHueKept: ${JSON.stringify(rhk.violations)}`);
              assert.equal(rnf.pass, true, `${formCase} (rose) timed build-up failed roseNoFlip: ${JSON.stringify(rnf.violations)}`);
              assert.equal(fpo.pass, true, `${formCase} (rose) timed build-up failed focusPaletteOnlyLive: ${JSON.stringify(fpo.violations)}`);
            }
            const settled = samples[samples.length - 1].probe;
            const hasDimmedPeer = allSamples.some((s) => (s.probe.items || []).some((it) => it.spotDimmed && (it.effA || 1) <= 0.5 && (it.live || 0) <= 0.05));
            assert.equal(hasDimmedPeer, true, `${formCase} (${palName}) timed build-up must record spotDimmed resting peer items`);
            for (const st of stepSamples) {
              const maxLive = Math.max(0, ...(st.probe.items || []).map((it) => Number(it.live) || 0));
              assert.ok(maxLive > 0.5, `${formCase} (${palName}) step ${st.k} (t=${st.t}) must have active focus (maxLive=${maxLive})`);
            }
            if (formCase === 'matrix') {
              for (const onLbl of ['2', '3', '4']) {
                const restOn = findCell(settled, onLbl);
                assert.ok(restOn && Math.abs(Number(restOn.effA) - 1.0) <= 0.01, `matrix/grid (${palName}) rest on cell ${onLbl} must be 1.0 (got ${restOn && restOn.effA})`);
              }
              const restOff = findCell(settled, '1');
              assert.ok(restOff && Math.abs(Number(restOff.effA) - 0.45) <= 0.01 && restOff.spotDimmed === true, `matrix/grid (${palName}) rest !on cell 1 must be 0.45 with spotDimmed (got ${JSON.stringify(restOff)})`);

              const offStep0 = findCell(stepSamples[0].probe, '1');
              assert.ok(offStep0 && Number(offStep0.live) > 0.5 && Number(offStep0.effA) >= 0.99, `matrix/grid (${palName}) !on cell a00 on step 0 must be focused=1.0: ${JSON.stringify(offStep0)}`);
              for (const st of stepSamples.slice(1)) {
                const restPeer = findCell(st.probe, '1');
                assert.ok(restPeer && (Number(restPeer.live) || 0) <= 0.05, `matrix/grid (${palName}) step ${st.k} must have resting !on peer cell a00`);
                assert.ok(Math.abs(Number(restPeer.effA) - wantSpotDim) <= 0.02, `matrix/grid (${palName}) step ${st.k} resting !on peer must cap at ${wantSpotDim} (got effA=${restPeer.effA})`);
                assert.equal(restPeer.spotDimmed, true, `matrix/grid (${palName}) step ${st.k} resting peer must set spotDimmed: true`);
                if (st.k >= 2) {
                  const restOn = findCell(st.probe, '2');
                  assert.ok(restOn && (Number(restOn.live) || 0) <= 0.05, `matrix/grid (${palName}) step ${st.k} must have resting on cell a01`);
                  assert.ok(Math.abs(Number(restOn.effA) - wantSpotDim) <= 0.02, `matrix/grid (${palName}) step ${st.k} resting on cell must equal ${wantSpotDim} (got effA=${restOn.effA})`);
                  assert.ok(Number(restOn.effA) >= Number(restPeer.effA) - 0.005, `matrix/grid (${palName}) step ${st.k} hierarchy on >= !on (${restOn.effA} vs ${restPeer.effA})`);
                }
              }
              const a00Series = transSamples.map((ts) => {
                const it = findCell(ts.probe, '1');
                assert.ok(it, `matrix/grid (${palName}) transition frame t=${ts.t} missing a00 cell`);
                return { t: ts.t, effA: Number(it.effA), live: Number(it.live) || 0, spotDimmed: Boolean(it.spotDimmed) };
              });
              let maxDeltaEffA = 0;
              for (let idx = 1; idx < a00Series.length; idx++) {
                const prevPt = a00Series[idx - 1];
                const curPt = a00Series[idx];
                const dEffA = Math.abs(curPt.effA - prevPt.effA);
                if (dEffA > maxDeltaEffA) maxDeltaEffA = dEffA;
                assert.ok(curPt.effA <= prevPt.effA + 0.002, `matrix/grid (${palName}) a00 must not rebound while exiting focus (${prevPt.t}:${prevPt.effA} -> ${curPt.t}:${curPt.effA})`);
              }
              assert.ok(maxDeltaEffA <= 0.12, `matrix/grid (${palName}) a00 0.02s maxFrameDeltaEffA must stay <= 0.12 (got ${maxDeltaEffA.toFixed(4)})`);
              assert.ok(a00Series[0].effA >= 0.99, `matrix/grid (${palName}) a00 starts full at t=${a00Series[0].t} (effA=${a00Series[0].effA})`);
              const midRestPt = a00Series.find((pt) => Math.abs(pt.t - 1.86) < 0.015);
              assert.ok(midRestPt && Math.abs(midRestPt.effA - 0.45) <= 0.02, `matrix/grid (${palName}) a00 passes smoothly through 0.45 rest (${JSON.stringify(midRestPt)})`);
              const settledSpotPt = a00Series[a00Series.length - 1];
              assert.ok(Math.abs(settledSpotPt.effA - wantSpotDim) <= 0.02 && settledSpotPt.spotDimmed === true, `matrix/grid (${palName}) a00 settles to ${wantSpotDim} during next spotlight (${JSON.stringify(settledSpotPt)})`);
            } else {
              for (const onLbl of ['low', 'Beta', 'mid', '48.2', 'top']) {
                const restOn = findCell(settled, onLbl);
                assert.ok(restOn && Math.abs(Number(restOn.effA) - 1.0) <= 0.01, `table/lookup (${palName}) rest on cell ${onLbl} must be 1.0 (got ${restOn && restOn.effA})`);
              }
              for (const peerLbl of ['Alpha', '12.5', 'Gamma', '91.0']) {
                const restPeer = findCell(settled, peerLbl);
                assert.ok(restPeer && Math.abs(Number(restPeer.effA) - 0.45) <= 0.01 && restPeer.spotDimmed === true, `table/lookup (${palName}) rest dim peer ${peerLbl} must be 0.45 with spotDimmed (got ${JSON.stringify(restPeer)})`);
              }
              for (const st of stepSamples.slice(1)) {
                const alphaCell = findCell(st.probe, 'Alpha');
                const lowCell = findCell(st.probe, 'low');
                const numCell = findCell(st.probe, '12.5');
                assert.ok(alphaCell && lowCell && numCell, `table/lookup (${palName}) step ${st.k} must render non-focused row 0 cells`);
                assert.ok(Math.abs(Number(lowCell.effA) - wantSpotDim) <= 0.02, `table/lookup (${palName}) step ${st.k} resting on cell low must equal ${wantSpotDim} (got effA=${lowCell.effA})`);
                for (const dc of [alphaCell, numCell]) {
                  assert.ok(Math.abs(Number(dc.effA) - wantSpotDim) <= 0.02, `table/lookup (${palName}) step ${st.k} non-focused row isDimPeer ${dc.str} must equal ${wantSpotDim} (got effA=${dc.effA})`);
                  assert.equal(dc.spotDimmed, true, `table/lookup (${palName}) step ${st.k} non-focused row isDimPeer ${dc.str} must set spotDimmed: true`);
                  assert.ok(Number(lowCell.effA) >= Number(dc.effA) - 0.005, `table/lookup (${palName}) step ${st.k} hierarchy low >= ${dc.str}`);
                }
              }
            }
          }
        }

        // 4. Chromium R3 reject brackets: S.strike purged, unrelated dim label not exempted, rejected dim label exempted, zero strikes
        await page.eval("window.mountCase('reject-brackets')");
        const hasStrikeType = await page.eval('window.__hasSStrike');
        assert.equal(hasStrikeType, 'undefined', 'Chromium: S.strike must be undefined on draw context');
        const rejProbes = await page.eval(`(async function () {
          Ink._activeCtrl.seek(0.5); await window.__ink.frameReady; var pUnrel = Ink.probe();
          Ink._activeCtrl.seek(2.2); await window.__ink.frameReady; var pVis = Ink.probe();
          return { pUnrel: pUnrel, pVis: pVis };
        })()`);
        assert.equal(rejProbes.pUnrel.strikes.length, 0, 'Chromium: zero strikes emitted');
        assert.equal(rejProbes.pUnrel.hasStrikeOrCross, false, 'Chromium: hasStrikeOrCross false');
        assert.ok(rejProbes.pUnrel.rejectBrackets.length >= 1 && rejProbes.pUnrel.rejectedItems.length >= 1, 'Chromium: emits rejectBrackets & rejectedItems');
        assert.equal(checkNoCrossOrStrike([rejProbes.pUnrel, rejProbes.pVis]).pass, true, 'Chromium: R3 margin bracket passes checkNoCrossOrStrike');
        assert.equal(checkRestingContrast([rejProbes.pUnrel]).pass, false, 'Chromium: unrelated non-rejected dim label fails restingContrast');
        assert.equal(checkRestingContrast([rejProbes.pVis]).pass, true, 'Chromium: R3 rejected dim label passes restingContrast');

        // 4b. Chromium math-rejects R3 bracket & effA tracking
        await page.eval("window.mountCase('math-rejects')");
        const mathRejProbes = await page.eval(`(async function () {
          Ink._activeCtrl.seek(0.5); await window.__ink.frameReady; var p05 = Ink.probe();
          Ink._activeCtrl.seek(2.5); await window.__ink.frameReady; var p25 = Ink.probe();
          return { p05: p05, p25: p25 };
        })()`);
        for (const [label, pr] of [['slot-order', mathRejProbes.p05], ['map-reorder', mathRejProbes.p25]]) {
          assert.equal(pr.strikes.length, 0, `Chromium math-rejects (${label}) emits zero strikes`);
          assert.ok(pr.rejectedItems.length >= 1 && pr.rejectBrackets.length >= 1, `Chromium math-rejects (${label}) emits rejectedItems + rejectBrackets`);
          assert.equal(checkNoCrossOrStrike([pr]).pass, true, `Chromium math-rejects (${label}) passes checkNoCrossOrStrike`);
        }

        // 4c. Chromium scaled math-rejects records scaled bracket cleanly
        await page.eval("window.mountCase('math-rejects-scaled')");
        const scaledMathRej = await page.eval(`(async function () {
          Ink._activeCtrl.seek(0.5); await window.__ink.frameReady; return Ink.probe();
        })()`);
        assert.equal(scaledMathRej.strikes.length, 0);
        assert.ok(Array.isArray(scaledMathRej.rejectBrackets) && scaledMathRej.rejectBrackets.length >= 1, `scaled math reject bracket missing: ${JSON.stringify(scaledMathRej.rejectBrackets)}`);

        // 5. Chromium custom light palette probe() serialization (cat1..cat4 + swap)
        await page.eval("window.mountCase('custom-pal-plain')");
        const palPlain = await page.eval('Ink.probe()');
        assert.equal(palPlain.palette.cat1, '#15803d', 'Chromium probe.palette includes cat1');
        assert.equal(palPlain.palette.cat2, '#0f766e', 'Chromium probe.palette includes cat2');
        assert.equal(palPlain.palette.cat3, '#b45309', 'Chromium probe.palette includes cat3');
        assert.equal(palPlain.palette.cat4, '#4338ca', 'Chromium probe.palette includes cat4');
        assert.equal(palPlain.swap, undefined, 'non-swapped custom palette omits probe.swap');
        assert.equal(checkRoseHueKept(palPlain).pass, true, `custom light palette passes checkRoseHueKept: ${JSON.stringify(checkRoseHueKept(palPlain).violations)}`);

        await page.eval("window.mountCase('custom-pal-swap')");
        const palSwap = await page.eval('Ink.probe()');
        assert.equal(palSwap.swap, true, 'swapped custom palette sets probe.swap === true');
        assert.equal(palSwap.palette.cat1, '#15803d', 'swapped probe.palette keeps cat1');
        assert.equal(palSwap.drawPalette.cat1, '#15803d', 'swapped probe.drawPalette includes cat1');
        assert.equal(palSwap.drawPalette.cat2, '#0f766e', 'swapped probe.drawPalette includes cat2');
        assert.equal(palSwap.drawPalette.c1, palSwap.palette.c2, 'swapped probe.drawPalette swaps c1/c2');
        assert.equal(checkRoseHueKept(palSwap).pass, true, `swapped custom light palette passes checkRoseHueKept: ${JSON.stringify(checkRoseHueKept(palSwap).violations)}`);
      } finally {
        await page.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Sprint 5 W1/W2/W3 comprehensive lint rules: focusBlurOnlyDimmed, lightFilter+Night isolation, noBreathe, focusNoJump/Dip, spotOnePlace, nightNoShimmer/Breathe, noCrossOrStrike, rejectBracketClear/Overuse, multiLitFrame, solo/zoom & ghostChips prop exemptions', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;
  const nightPal = tokens.palettes.night;

  // 1. focusBlurOnlyDimmed + lightFilter + Night filter isolation
  assert.equal(isAllowedLightFilter('url(#crayon-c1-0)'), true);
  assert.equal(isAllowedLightFilter('url(#ink-s2-blur-1)'), true);
  assert.equal(isAllowedLightFilter('url(#ink-glow-b5)'), false);
  assert.equal(isAllowedNightGlowFilter('url(#ink-glow-b5)'), true);
  assert.equal(isAllowedNightGlowFilter('url(#ink-s2-blur-1)'), false, 'Night must NOT inherit Rose S2 blur');

  const validS2Blur = { id: 'ink-s2-blur-1', stdDeviation: 2.5, arithmeticComposite: true, dimmed: true, onFocused: false, onStructure: false, onUnlitInFocusedEq: false, palId: 'rose' };
  const lfPass = checkLightPaletteFilters(['url(#crayon-c1-0)', 'url(#ink-s2-blur-1)'], { dark: false, blurFilters: [validS2Blur] });
  assert.equal(lfPass.pass, true, 'lightFilter whitelists valid S2 blur on dimmed Rose siblings');
  const lfBad = checkLightPaletteFilters(['url(#ink-s2-blur-2)'], { dark: false, blurFilters: [{ ...validS2Blur, id: 'ink-s2-blur-2', onFocused: true }] });
  assert.equal(lfBad.pass, false, 'lightFilter rejects S2 blur on focused item');

  assert.equal(checkFocusRules({ palette: rosePal, blurFilters: [validS2Blur] }).pass, true);
  assert.equal(checkFocusRules({ palette: rosePal, blurFilters: [{ ...validS2Blur, onStructure: true }] }).pass, false, 'structure S2 blur fails');
  assert.equal(checkFocusRules({ palette: rosePal, blurFilters: [{ ...validS2Blur, onUnlitInFocusedEq: true }] }).pass, false, 'unlit eq symbol S2 blur fails');
  assert.equal(checkFocusRules({ palette: rosePal, blurFilters: [{ ...validS2Blur, stdDeviation: 4.0 }] }).pass, false, 'animated/non-2.5 S2 blur fails');
  assert.equal(checkFocusRules({ palette: nightPal, blurFilters: [validS2Blur], focusBlurs: ['url(#ink-s2-blur-1)'] }).pass, false, 'Night S2 blur fails');

  // 2. noBreathe (Rose + Night)
  assert.equal(checkNoBreathe({ palette: rosePal, roseBreatheCount: 0, nightBreatheCount: 0 }).pass, true);
  assert.equal(checkNoBreathe({ palette: rosePal, roseBreatheCount: 1 }).pass, false);
  assert.equal(checkNoBreathe({ palette: nightPal, nightBreatheCount: 1 }).pass, false);
  assert.equal(checkNoBreathe({ palette: rosePal, svgHtml: '<g data-ink-breathe="1"></g>' }).pass, false);

  // 3. focusNoJump (> 0.06 delta at dt <= 0.06 s)
  const smoothFrames = [0, 0.04, 0.08].map((t, i) => ({
    t, probe: makeGoodSample(t, `j-${i}`, { focusWeights: { a: i * 0.04 } }).probe,
  }));
  assert.equal(checkFocusNoJump(smoothFrames).pass, true);
  const jumpFrames = [
    { t: 0.00, probe: makeGoodSample(0.00, 'j0', { focusWeights: { a: 0.10 } }).probe },
    { t: 0.04, probe: makeGoodSample(0.04, 'j1', { focusWeights: { a: 0.25 } }).probe },
  ];
  assert.equal(checkFocusNoJump(jumpFrames).pass, false);

  // 4. focusNoDip (dimOthers rises back up during active spotlight hand-off)
  const noDipFrames = [
    { t: 0.5, probe: makeGoodSample(0.5, 'd0', { attention: { spotlightActive: true, releasing: false, dimOthers: 0.30 } }).probe },
    { t: 1.0, probe: makeGoodSample(1.0, 'd1', { attention: { spotlightActive: true, releasing: false, dimOthers: 0.30 } }).probe },
  ];
  assert.equal(checkFocusNoDip(noDipFrames).pass, true);
  const dipFrames = [
    { t: 0.5, probe: makeGoodSample(0.5, 'd0', { attention: { spotlightActive: true, releasing: false, dimOthers: 0.30 } }).probe },
    { t: 0.8, probe: makeGoodSample(0.8, 'd1', { attention: { spotlightActive: true, releasing: false, dimOthers: 0.52 } }).probe },
    { t: 1.1, probe: makeGoodSample(1.1, 'd2', { attention: { spotlightActive: true, releasing: false, dimOthers: 0.30 } }).probe },
  ];
  assert.equal(checkFocusNoDip(dipFrames).pass, false);

  // 5. spotOnePlace (disjoint clusters > 160 px under one spot key)
  assert.equal(checkSpotOnePlace({
    palette: rosePal,
    spotClusters: [{ key: 'x', live: 1, clusterCount: 1, maxGapPx: 0 }],
  }).pass, true);
  const splitSpot = checkSpotOnePlace({
    palette: rosePal,
    spotClusters: [{ key: 'splitKey', live: 1, clusterCount: 2, maxGapPx: 820 }],
  });
  assert.equal(splitSpot.pass, false);
  assert.equal(splitSpot.violations[0].key, 'splitKey');
  const splitEval = evaluate([{
    t: 0,
    probe: { palette: rosePal, spotClusters: [{ key: 'splitKey', live: 1, clusterCount: 2, maxGapPx: 820 }] },
  }], { enforceGraphicFill: false, enforceCanvasUtilization: false, enforceTextScale: false, enforceRestingContrast: false });
  assert.ok(splitEval.fails.some((f) => f.check === 'spotOnePlace' && /split/i.test(f.fix || '')));

  // 6. nightNoShimmer & nightNoBreathe
  assert.equal(checkNightNoShimmer({ palette: nightPal, nightShimmerCount: 0 }).pass, true);
  assert.equal(checkNightNoShimmer({ palette: nightPal, nightShimmerCount: 1 }).pass, false);
  assert.equal(checkNightNoBreathe([
    { t: 0.2, probe: makeGoodSample(0.2, 'nb0', { palette: nightPal, focusWeights: { eq: 1 }, nightGlowOps: [0.42] }).probe },
    { t: 0.6, probe: makeGoodSample(0.6, 'nb1', { palette: nightPal, focusWeights: { eq: 1 }, nightGlowOps: [0.42] }).probe },
  ]).pass, true);
  assert.equal(checkNightNoBreathe([
    { t: 0.2, probe: makeGoodSample(0.2, 'nb0', { palette: nightPal, focusWeights: { eq: 1 }, nightGlowOps: [0.42] }).probe },
    { t: 0.6, probe: makeGoodSample(0.6, 'nb1', { palette: nightPal, focusWeights: { eq: 1 }, nightGlowOps: [0.68] }).probe },
  ]).pass, false);

  // 7. noCrossOrStrike: rawSrc, probe strikes, hand-drawn X, text-midline strike; plot/axis/underline exempt
  assert.equal(checkNoCrossOrStrike({ palette: rosePal }, { rawSrc: 'S.strike(10,10,50,50);' }).pass, false);
  assert.equal(checkNoCrossOrStrike({ palette: rosePal, strikes: [{ x: 10, y: 10, w: 40, h: 6 }] }).pass, false);
  assert.equal(checkNoCrossOrStrike({
    palette: rosePal,
    items: [{ id: 'bad', kind: 'label', str: '95%', box: { x: 400, y: 300, w: 120, h: 48 } }],
    drawnLines: [
      { kind: 'path', pts: [[390, 290], [530, 360]] },
      { kind: 'path', pts: [[390, 360], [530, 290]] },
    ],
  }).pass, false, 'hand-drawn X over item must fail noCrossOrStrike');
  assert.equal(checkNoCrossOrStrike({
    palette: rosePal,
    items: [{ id: 'mid', kind: 'label', str: '95%', box: { x: 400, y: 300, w: 120, h: 50 } }],
    drawnLines: [
      { kind: 'line', pts: [[390, 325], [530, 325]] },
    ],
  }).pass, false, 'straight strikethrough through 50% midline of text must fail noCrossOrStrike');
  assert.equal(checkNoCrossOrStrike({
    palette: rosePal,
    items: [{ id: 'ul', kind: 'label', str: '95%', box: { x: 400, y: 300, w: 120, h: 50 } }],
    drawnLines: [
      { kind: 'line', pts: [[400, 354], [520, 354]] },
      { kind: 'line', isAxis: true, pts: [[200, 325], [800, 325]] },
    ],
  }).pass, true, 'underline and axis segments must be exempt from noCrossOrStrike');

  // 8. rejectBracketClear & rejectOveruse
  assert.equal(checkRejectBracketClear({
    palette: rosePal,
    rejectedItems: [{ id: 'rj1', itemBox: { x: 400, y: 300, w: 140, h: 50 }, bracketBox: { x: 350, y: 292, w: 16, h: 66 }, noteBox: { x: 210, y: 305, w: 100, h: 40 } }],
    items: [{ id: 'rj1', box: { x: 400, y: 300, w: 140, h: 50 } }, { id: 'other', box: { x: 700, y: 300, w: 140, h: 50 } }],
  }).pass, true);
  assert.equal(checkRejectBracketClear({
    palette: rosePal,
    rejectBrackets: [{ id: 'rjClip', box: { x: 40, y: 300, w: 16, h: 66 } }],
  }).pass, false, 'bracket outside [68,68,1852,1012] must fail rejectBracketClear');
  assert.equal(checkRejectBracketClear({
    palette: rosePal,
    rejectedItems: [{ id: 'rjCrowded', itemBox: { x: 400, y: 300, w: 140, h: 50 }, bracketBox: { x: 350, y: 292, w: 16, h: 66 } }],
    items: [{ id: 'rjCrowded', box: { x: 400, y: 300, w: 140, h: 50 } }, { id: 'nbr', box: { x: 240, y: 300, w: 100, h: 50 } }],
  }).pass, false, 'bracket within 28 px of neighbor must fail rejectBracketClear');
  assert.equal(checkRejectOveruse({ palette: rosePal, rejectedItems: [{ id: 'a' }, { id: 'b' }] }).count, 1);

  // 9. multiLitFrame (warn only; twins & allKnown/prior-solo exempt)
  const mlWarn = checkMultiLitFrame([
    { t: 1.0, probe: makeGoodSample(1.0, 'ml1', { attention: { beatId: 'b1', clauseCount: 1, focusTargets: ['gA', 'gB'] } }).probe },
  ]);
  assert.equal(mlWarn.count, 1, '2 undeclared lit groups emit multiLitFrame warning');
  const mlTwins = checkMultiLitFrame([
    { t: 1.0, probe: makeGoodSample(1.0, 'mlt', { attention: { beatId: 'b1', clauseCount: 1, focusTargets: ['gA', 'gB'], twins: ['gA', 'gB'] } }).probe },
  ]);
  assert.equal(mlTwins.count, 0, 'twins exempts multiLitFrame');
  const mlSoloThenCompare = checkMultiLitFrame([
    { t: 0.5, probe: makeGoodSample(0.5, 's1', { attention: { beatId: 's.b1', clauseCount: 1, focusTargets: ['gA'] } }).probe },
    { t: 1.5, probe: makeGoodSample(1.5, 's2', { attention: { beatId: 's.b2', clauseCount: 1, focusTargets: ['gB'] } }).probe },
    { t: 2.5, probe: makeGoodSample(2.5, 's3', { attention: { beatId: 's.b3', clauseCount: 1, focusTargets: ['gA', 'gB'] } }).probe },
  ]);
  assert.equal(mlSoloThenCompare.count, 0, 'items previously shown solo are allKnown -> exempt');

  // 10. Solo/zoom canvasUtilization + graphicFill exemption + ghostChips prop knockout exemption
  const tinySoloProbe = {
    palette: rosePal,
    attention: { beatId: 'b1', partCount: 1, zoomActive: false, camScale: 1.0 },
    minFont: 48,
    words: 2,
    textOverlap: 0,
    outOfSafe: 0,
    hash: 'solo-zoom-1',
    items: [{ kind: 'label', str: 'Focused solo', size: 48, c: 'ink', color: rosePal.ink, effA: 1.0, box: { x: 860, y: 500, w: 200, h: 48 } }],
    graphicBoxes: [{ x: 820, y: 460, w: 280, h: 120 }],
    plotBoxes: [],
    inkBox: { x: 820, y: 460, w: 280, h: 120 },
  };
  assert.equal(checkCanvasUtilization([{ t: 0.5, settled: true, probe: tinySoloProbe }]).pass, true, 'centered partCount<=1 solo frame exempt from canvasUtilization');
  const zoomedMultiProbe = {
    ...tinySoloProbe,
    hash: 'solo-zoom-2',
    cam: { scale: 1.35 },
    attention: { beatId: 'b2', partCount: 2, zoomActive: true, camScale: 1.35 },
  };
  assert.equal(checkCanvasUtilization([{ t: 1.0, settled: true, probe: zoomedMultiProbe }]).pass, true, 'zoomed frame exempt from canvasUtilization');
  const unzoomedTinyMultiProbe = {
    ...tinySoloProbe,
    hash: 'solo-zoom-3',
    attention: { beatId: 'b3', partCount: 2, zoomActive: false, camScale: 1.0 },
  };
  assert.equal(checkCanvasUtilization([{ t: 1.5, settled: true, probe: unzoomedTinyMultiProbe }]).pass, false, 'unzoomed multi-part under-filled frame fails canvasUtilization');
  const soloEval = evaluate([{ t: 0.5, settled: true, probe: tinySoloProbe }], {
    comp: 'timed',
    enforceAttention: false,
    enforceMotion: false,
  });
  assert.equal(soloEval.fails.some((f) => f.check === 'canvasUtilization' || f.check === 'graphicFill' || f.check === 'quadrantWaste'), false, `solo/zoom exempt from utilization/fill fails: ${JSON.stringify(soloEval.fails)}`);

  // Prop knockout wrapping an interior bounded graphic (e.g. lamp glass enclosing filament) is NOT flagged as ghostChips
  const propKoProbe = makeGoodSample(0.5, 'prop-ko', {
    palette: rosePal,
    knockoutRects: [{ x: 300, y: 200, w: 180, h: 180 }],
    graphicBoxes: [{ x: 330, y: 230, w: 120, h: 120 }],
  }).probe;
  const propKoEval = evaluate([{ t: 0.5, settled: true, probe: propKoProbe }], {
    comp: 'static', enforceGraphicFill: false, enforceCanvasUtilization: false, enforceTextScale: false, enforceRestingContrast: false,
  });
  assert.equal(propKoEval.checks.ghostChips, 0, 'bounded prop knockout enclosing interior prop graphics must not trigger ghostChips');
});

test('Final Batch B Unit Regressions: inFocusedEquation blur fail, per-scene rejectOveruse, and multiLitFrame sceneId + twins/allKnown', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/tokens.json'), 'utf8'));
  const rosePal = tokens.palettes.rose;
  const nightPal = tokens.palettes.night;

  // 1. checkFocusRules & evaluate must fail when inFocusedEquation: true blur is present (even if focusBlurs lacks that flag)
  const validS2 = { id: 'ink-s2-blur-1', value: 'url(#ink-s2-blur-1)', stdDeviation: 2.5, arithmeticComposite: true, dimmed: true, onFocused: false, onStructure: false, onUnlitInFocusedEq: false, inFocusedEquation: false, palId: 'rose' };
  assert.equal(checkFocusRules({ palette: rosePal, blurFilters: [validS2] }).pass, true);

  const inEqBlurProbe = {
    palette: rosePal,
    blurFilters: [{ ...validS2, inFocusedEquation: true }],
    focusBlurs: [{ kind: 'svg-filter', id: 'ink-s2-blur-1', value: 'url(#ink-s2-blur-1)', engineGlow: false, s2Blur: true }],
  };
  const frInEq = checkFocusRules(inEqBlurProbe);
  assert.equal(frInEq.pass, false, 'checkFocusRules fails when inFocusedEquation: true blur is present');
  assert.equal(frInEq.blurs.length, 1, 'single crisp blur failure without duplicate generic entry');
  assert.match(frInEq.blurs[0].reason || '', /focused equation/i);
  assert.equal(checkFocusRules({ palette: nightPal, blurFilters: [{ ...validS2, inFocusedEquation: true }] }).pass, false, 'inFocusedEquation blur fails on Night too');
  assert.equal(checkLightPaletteFilters(['url(#ink-s2-blur-1)'], { dark: false, blurFilters: [{ ...validS2, inFocusedEquation: true }] }).pass, false, 'lightFilter rejects inFocusedEquation S2 blur');
  const inEqEval = evaluate([
    { t: 0.5, probe: makeGoodSample(0.5, 'eq-blur', inEqBlurProbe).probe },
  ], { comp: 'static', enforceGraphicFill: false, enforceCanvasUtilization: false, enforceTextScale: false, enforceRestingContrast: false });
  assert.equal(inEqEval.pass, false);
  assert.ok(inEqEval.checks.focusBlurOnlyDimmed >= 1);
  assert.ok(inEqEval.fails.some((f) => f.check === 'focusBlurOnlyDimmed' && /focused equation/i.test(f.msg)));

  // 2. checkRejectOveruse: per-scene distinct rejections across sequential beats vs separate scenes
  const seqSameScene = [
    { t: 1.0, beatId: 'b1', probe: makeGoodSample(1.0, 'rj-s1', { attention: { sceneId: 'sceneA', beatId: 'b1' }, rejectedItems: [{ id: 'trap-1', itemBox: { x: 200, y: 200, w: 140, h: 50 } }] }).probe },
    { t: 3.0, beatId: 'b2', probe: makeGoodSample(3.0, 'rj-s2', { attention: { sceneId: 'sceneA', beatId: 'b2' }, rejectedItems: [{ id: 'trap-2', itemBox: { x: 200, y: 360, w: 140, h: 50 } }] }).probe },
  ];
  const rouSameScene = checkRejectOveruse(seqSameScene);
  assert.equal(rouSameScene.count, 1, '2 sequential distinct rejections in different beats of same sceneId warn once');
  assert.equal(rouSameScene.warnings[0].scope, 'scene');
  assert.equal(rouSameScene.warnings[0].sceneId, 'sceneA');
  assert.equal(rouSameScene.warnings[0].count, 2);

  const rouEvalSameScene = evaluate(seqSameScene, {
    comp: 'timed', enforceGraphicFill: false, enforceCanvasUtilization: false, enforceTextScale: false, enforceRestingContrast: false, enforceMotion: false, enforceAttention: false, enforceMotionLiveness: false,
  });
  assert.equal(rouEvalSameScene.checks.rejectOveruse, 1);
  assert.ok(rouEvalSameScene.warns.some((w) => w.check === 'rejectOveruse' && /sceneA/.test(w.msg)));

  const seqSameItem = [
    { t: 1.0, beatId: 'b1', probe: makeGoodSample(1.0, 'rj-same1', { attention: { sceneId: 'sceneA', beatId: 'b1' }, rejectedItems: [{ itemBox: { x: 202, y: 201, w: 140, h: 50 } }] }).probe },
    { t: 3.0, beatId: 'b2', probe: makeGoodSample(3.0, 'rj-same2', { attention: { sceneId: 'sceneA', beatId: 'b2' }, rejectedItems: [{ itemBox: { x: 203, y: 202, w: 141, h: 50 } }] }).probe },
  ];
  assert.equal(checkRejectOveruse(seqSameItem).count, 0, 'same anonymous item across sequential beats counts once');

  const seqTwoScenes = [
    { t: 1.0, beatId: 'b1', probe: makeGoodSample(1.0, 'rj-d1', { attention: { sceneId: 'sceneA', beatId: 'b1' }, rejectedItems: [{ id: 'trap-1' }] }).probe },
    { t: 3.0, beatId: 'b2', probe: makeGoodSample(3.0, 'rj-d2', { attention: { sceneId: 'sceneB', beatId: 'b2' }, rejectedItems: [{ id: 'trap-2' }] }).probe },
  ];
  assert.equal(checkRejectOveruse(seqTwoScenes).count, 0, '2 rejections across 2 separate scenes pass');

  // 3. checkMultiLitFrame: sceneId isolates dotless beat IDs across scenes; twins & allKnown pass; undeclared warns
  const mlCrossSceneDotless = checkMultiLitFrame([
    { t: 0.5, probe: makeGoodSample(0.5, 'mlc1', { attention: { sceneId: 'sceneA', beatId: 'b1', clauseCount: 1, focusTargets: ['gA'] } }).probe },
    { t: 1.5, probe: makeGoodSample(1.5, 'mlc2', { attention: { sceneId: 'sceneA', beatId: 'b2', clauseCount: 1, focusTargets: ['gB'] } }).probe },
    { t: 2.5, probe: makeGoodSample(2.5, 'mlc3', { attention: { sceneId: 'sceneB', beatId: 'b1', clauseCount: 1, focusTargets: ['gA', 'gB'] } }).probe },
  ]);
  assert.equal(mlCrossSceneDotless.count, 1, 'prior solo exposure in sceneA does NOT exempt undeclared multi-lit in sceneB even with dotless beatIds');
  assert.equal(mlCrossSceneDotless.warnings[0].sceneId, 'sceneB');

  const mlSameDotlessTwoScenes = checkMultiLitFrame([
    { t: 0.5, probe: makeGoodSample(0.5, 'mld1', { attention: { sceneId: 'sceneA', beatId: 'b1', clauseCount: 1, focusTargets: ['gA', 'gB'] } }).probe },
    { t: 2.5, probe: makeGoodSample(2.5, 'mld2', { attention: { sceneId: 'sceneB', beatId: 'b1', clauseCount: 1, focusTargets: ['gC', 'gD'] } }).probe },
  ]);
  assert.equal(mlSameDotlessTwoScenes.count, 2, 'dotless beatId "b1" in two distinct scenes emits two separate warnings');

  const mlAllKnownFlag = checkMultiLitFrame([
    { t: 1.0, probe: makeGoodSample(1.0, 'mlak', { attention: { sceneId: 'sceneA', beatId: 'b1', clauseCount: 1, focusTargets: ['gA', 'gB'], allKnown: true } }).probe },
  ]);
  assert.equal(mlAllKnownFlag.count, 0, 'allKnown: true comparison exempts multiLitFrame');
});

test('Final Batch B Chromium: runLint 25fps focusNoJump in keyframes & uniform modes (Ink.scene + Ink.video) and end-to-end _videoAttention multiLitFrame', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-batch-b-'));
  try {
    const urls = {
      fontsCss: pathToFileURL(path.join(ROOT, 'engine/vendor/fonts.css')).toString(),
      tokensJs: pathToFileURL(path.join(ROOT, 'engine/tokens.js')).toString(),
      risoJs: pathToFileURL(path.join(ROOT, 'engine/riso.js')).toString(),
      inkJs: pathToFileURL(path.join(ROOT, 'engine/ink.js')).toString(),
      looksJs: pathToFileURL(path.join(ROOT, 'engine/looks.js')).toString(),
      fxJs: pathToFileURL(path.join(ROOT, 'engine/fx.js')).toString(),
      cueJs: pathToFileURL(path.join(ROOT, 'engine/cue.js')).toString(),
      vsJs: pathToFileURL(path.join(ROOT, 'engine/video-stage.js')).toString(),
    };

    const timedSceneHtml = path.join(tmpDir, 'timed-jump.html');
    fs.writeFileSync(timedSceneHtml, `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${urls.fontsCss}">
<script src="${urls.tokensJs}"></script><script src="${urls.risoJs}"></script>
<script src="${urls.inkJs}"></script><script src="${urls.looksJs}"></script>
</head><body><div id="stage"></div><script>
(function () {
  var sc = {
    id: 'batch-b-timed-jump',
    dur: 2.0,
    seed: 13,
    keyframes: [
      { t: 0.0, kind: 'beat-start', beatId: 'b0' },
      { t: 1.0, kind: 'clause-mid', beatId: 'b0' },
      { t: 2.0, kind: 'beat-end', beatId: 'b0' },
    ],
    draw(S, t) {
      var jumpLive = t >= 0.25 ? 1 : 0;
      S.rect(240, 220, 1440, 560, { c: 'c1', fc: 'c1', fill: 'crayon', w: 'mark', live: jumpLive, id: 'jump-box' });
      S.label(960, 160, 'Focus step check', { size: 48, c: 'ink', id: 'hdr-lbl' });
      S.num(960, 880, t, { dec: 2, size: 120, c: 'c3', id: 'clock-num' });
    }
  };
  Ink.scene(sc);
  Ink.mount(document.getElementById('stage'), { scene: sc, look: 'plate', pal: 'rose', ui: false });
})();
</script></body></html>`, 'utf8');

    const videoHtml = path.join(tmpDir, 'video-batch-b.html');
    fs.writeFileSync(videoHtml, `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${urls.fontsCss}">
<script src="${urls.tokensJs}"></script><script src="${urls.risoJs}"></script>
<script src="${urls.inkJs}"></script><script src="${urls.looksJs}"></script>
<script src="${urls.fxJs}"></script><script src="${urls.cueJs}"></script>
<script src="${urls.vsJs}"></script></head><body><div id="stage"></div><script>
(function () {
  var epClean = {
    id: 'batch-b-video-clean',
    autoLean: false,
    scenes: [
      {
        id: 'sceneA',
        initialParts: ['p1', 'p2'],
        beats: [
          {
            id: 'b1',
            durSec: 4.0,
            subCues: [
              { at: 0.0, focus: 'p1', twins: ['p2'] },
              { at: 2.2, focus: ['p1', 'p2'] }
            ]
          }
        ]
      },
      {
        id: 'sceneB',
        initialParts: ['p1', 'p2'],
        beats: [
          {
            id: 'b1',
            durSec: 2.0,
            subCues: [{ at: 0.0, focus: 'p1' }]
          }
        ]
      }
    ]
  };
  var makeAssets = function (manualJump) {
    return {
      order: ['p1', 'p2'],
      anchors: {
        p1: { x: 180, y: 200, w: 680, h: 620 },
        p2: { x: 1060, y: 200, w: 680, h: 620 },
      },
      parts: {
        p1: {
          box: { x: 180, y: 200, w: 680, h: 620 },
          draw: function (S, pState, ctx) {
            var frac = 0.35 + 0.55 * (ctx.prog || 0);
            S.label(520, 230, 'Input A', { size: 48, c: 'ink' });
            S.bar(220, 280, 600, 480, frac, { c: 'c1', a: pState.effA });
            if (manualJump) {
              var mlive = ctx.t >= 0.25 ? 1 : 0;
              S.dot(520, 810, 28, { c: 'c3', live: mlive, id: 'manual-jump', _focusGroup: 'manual-jump' });
            }
          }
        },
        p2: {
          box: { x: 1060, y: 200, w: 680, h: 620 },
          draw: function (S, pState, ctx) {
            var frac = 0.85 - 0.35 * (ctx.prog || 0);
            S.label(1400, 230, 'Input B', { size: 48, c: 'ink' });
            S.bar(1100, 280, 600, 480, frac, { c: 'c2', a: pState.effA });
          }
        }
      }
    };
  };
  var epJumpSubcue = {
    id: 'batch-b-video-jump-subcue',
    autoLean: false,
    scenes: [{
      id: 'sceneJ',
      initialParts: ['p1', 'p2'],
      beats: [{
        id: 'b1',
        durSec: 2.0,
        subCues: [{ at: 0.25, focus: 'p1' }]
      }]
    }]
  };

  var regClean = Ink.video.register(epClean, makeAssets(false), null);
  var regManual = Ink.video.register(epClean, makeAssets(true), null);
  var regSubJump = Ink.video.register(epJumpSubcue, makeAssets(false), null);
  var ctrl = Ink.mount(document.getElementById('stage'), { scene: regClean.scene, look: 'plate', pal: 'rose', ui: false });

  window.__batchB = {
    mountClean: function () { ctrl.set({ scene: regClean.scene }); },
    mountManualJump: function () { ctrl.set({ scene: regManual.scene }); },
    mountSubcueJumpFast: function () {
      window.__origRf = Ink.riso.ROSE_FOCUS;
      Ink.riso.ROSE_FOCUS = Object.assign({}, window.__origRf, { inSec: 0.01 });
      ctrl.set({ scene: regSubJump.scene });
    },
    restoreRf: function () {
      if (window.__origRf) Ink.riso.ROSE_FOCUS = window.__origRf;
    }
  };
})();
</script></body></html>`, 'utf8');

    await withBrowser(async (browser) => {
      // A. Non-video timed Ink.scene fallback: 25fps focusNoJump triggers at t=0.25s in BOTH keyframes and uniform modes
      const scenePage = await browser.page(pathToFileURL(timedSceneHtml).toString());
      try {
        const hasEvalTl = await scenePage.eval('typeof (window.__ink && window.__ink.evalFocusTimeline)');
        assert.equal(hasEvalTl, 'undefined', 'timed Ink.scene does not expose evalFocusTimeline (uses lightweight fallback)');

        const repKf = await runLint(scenePage, { comp: 'timed', sample: 'keyframes', enforceGraphicFill: false, enforceCanvasUtilization: false });
        assert.ok(repKf.checks.focusNoJump >= 1, `keyframes mode catches timed scene focus jump: ${JSON.stringify(repKf.checks)}`);
        assert.ok(repKf.fails.some((f) => f.check === 'focusNoJump' && Math.abs(f.at - 0.28) <= 0.05), `expected jump near t=0.28: ${JSON.stringify(repKf.fails)}`);

        const repUni = await runLint(scenePage, { comp: 'timed', sample: 'uniform', enforceGraphicFill: false, enforceCanvasUtilization: false });
        assert.ok(repUni.checks.focusNoJump >= 1, `uniform mode catches timed scene focus jump: ${JSON.stringify(repUni.checks)}`);
        assert.ok(repUni.fails.some((f) => f.check === 'focusNoJump' && Math.abs(f.at - 0.28) <= 0.05), `expected jump near t=0.28: ${JSON.stringify(repUni.fails)}`);
      } finally {
        await scenePage.close();
      }

      // B. Ink.video end-to-end: _videoAttention (twins, allKnown, cross-scene dotless beats) + evalFocusTimeline & manual jump in BOTH modes
      const videoPage = await browser.page(pathToFileURL(videoHtml).toString());
      try {
        // B0: End-to-end real probes from Ink.video S._videoAttention + checkMultiLitFrame
        const pTwins = await videoPage.probe(0.8);
        const pAllKnown = await videoPage.probe(2.6);
        const pSceneB = await videoPage.probe(5.0);
        assert.equal(pTwins.attention.sceneId, 'sceneA');
        assert.equal(pTwins.attention.hasTwins, true);
        assert.deepEqual(pTwins.attention.twins, ['p2']);
        assert.equal(pAllKnown.attention.sceneId, 'sceneA');
        assert.equal(pAllKnown.attention.allKnown, true);
        assert.equal(pSceneB.attention.sceneId, 'sceneB');
        assert.equal(pSceneB.attention.beatId, 'b1');

        assert.equal(checkMultiLitFrame([
          { t: 0.8, probe: pTwins },
          { t: 2.6, probe: pAllKnown },
          { t: 5.0, probe: pSceneB },
        ]).count, 0, 'real Ink.video twins + allKnown probes pass checkMultiLitFrame');

        // Inject undeclared multi-lit on sceneB using real probe base (dotless beatId "b1" in sceneB after sceneA had p1,p2)
        const undeclaredSceneBProbe = {
          ...pSceneB,
          attention: { ...pSceneB.attention, focusTargets: ['p1', 'p2'], twins: [], hasTwins: false, allKnown: false },
        };
        const mlRealWarn = checkMultiLitFrame([
          { t: 0.8, probe: pTwins },
          { t: 2.6, probe: pAllKnown },
          { t: 5.0, probe: undeclaredSceneBProbe },
        ]);
        assert.equal(mlRealWarn.count, 1, 'undeclared multi-lit in sceneB warns even though p1,p2 were twins/known in sceneA');
        assert.equal(mlRealWarn.warnings[0].sceneId, 'sceneB');

        // Clean Ink.video episode passes focusNoJump & focusNoDip in both modes
        const cleanKf = await runLint(videoPage, { comp: 'motion', sample: 'keyframes', enforceAttention: false, enforceMotionLiveness: false, enforceGraphicFill: false });
        assert.equal(cleanKf.checks.focusNoJump, 0, `clean Ink.video keyframes passes focusNoJump: ${JSON.stringify(cleanKf.fails)}`);
        assert.equal(cleanKf.checks.focusNoDip, 0, `clean Ink.video keyframes passes focusNoDip: ${JSON.stringify(cleanKf.fails)}`);

        const cleanUni = await runLint(videoPage, { comp: 'motion', sample: 'uniform', enforceAttention: false, enforceMotionLiveness: false, enforceGraphicFill: false });
        assert.equal(cleanUni.checks.focusNoJump, 0, `clean Ink.video uniform passes focusNoJump: ${JSON.stringify(cleanUni.fails)}`);
        assert.equal(cleanUni.checks.focusNoDip, 0, `clean Ink.video uniform passes focusNoDip: ${JSON.stringify(cleanUni.fails)}`);

        // B1: Fast evalFocusTimeline path catches subCue jump at t=0.25s in both modes
        await videoPage.eval('window.__batchB.mountSubcueJumpFast()');
        try {
          const subKf = await runLint(videoPage, { comp: 'motion', sample: 'keyframes', enforceAttention: false, enforceMotionLiveness: false, enforceGraphicFill: false });
          assert.ok(subKf.checks.focusNoJump >= 1, `evalFocusTimeline keyframes mode catches jump: ${JSON.stringify(subKf.checks)}`);
          assert.ok(subKf.fails.some((f) => f.check === 'focusNoJump' && Math.abs(f.at - 0.28) <= 0.05));

          const subUni = await runLint(videoPage, { comp: 'motion', sample: 'uniform', enforceAttention: false, enforceMotionLiveness: false, enforceGraphicFill: false });
          assert.ok(subUni.checks.focusNoJump >= 1, `evalFocusTimeline uniform mode catches jump: ${JSON.stringify(subUni.checks)}`);
          assert.ok(subUni.fails.some((f) => f.check === 'focusNoJump' && Math.abs(f.at - 0.28) <= 0.05));
        } finally {
          await videoPage.eval('window.__batchB.restoreRf()');
        }

        // B2: Manual draw() live jump inside Ink.video part catches jump at t=0.25s in both modes
        await videoPage.eval('window.__batchB.mountManualJump()');
        const manKf = await runLint(videoPage, { comp: 'motion', sample: 'keyframes', enforceAttention: false, enforceMotionLiveness: false, enforceGraphicFill: false });
        assert.ok(manKf.checks.focusNoJump >= 1, `manual draw jump on Ink.video keyframes mode catches jump: ${JSON.stringify(manKf.checks)}`);
        assert.ok(manKf.fails.some((f) => f.check === 'focusNoJump' && /manual-jump/.test(f.msg)));

        const manUni = await runLint(videoPage, { comp: 'motion', sample: 'uniform', enforceAttention: false, enforceMotionLiveness: false, enforceGraphicFill: false });
        assert.ok(manUni.checks.focusNoJump >= 1, `manual draw jump on Ink.video uniform mode catches jump: ${JSON.stringify(manUni.checks)}`);
        assert.ok(manUni.fails.some((f) => f.check === 'focusNoJump' && /manual-jump/.test(f.msg)));
      } finally {
        await videoPage.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

let passed = 0;
for (const t of tests) {
  try {
    await t.fn();
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${t.name}: ${err?.stack || err}`);
    process.exitCode = 1;
  }
}

if (passed === tests.length) {
  console.log(`PASS tools (${passed}/${tests.length})`);
} else {
  console.error(`FAIL tools (${passed}/${tests.length})`);
  process.exitCode = 1;
}
