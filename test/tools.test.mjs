import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { evaluate, runLint } from '../tools/lint.mjs';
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
