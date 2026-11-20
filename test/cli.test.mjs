#!/usr/bin/env node
// CLI end-to-end checks spawning bin/ink as a child process.
// Prints `PASS cli (n/n)` and exits 0, or lists failures and exits 1.
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKit, loadPairs } from '../cli/kit.mjs';
import { withBrowser } from '../tools/chrome.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-cli-test-'));
const STATE_DIR = path.join(TMP, 'state');
const PROFILE_PATH = path.join(TMP, 'profile.json');
const LIB_DIR = path.join(TMP, 'library');

function runInk(args, extraEnv = {}) {
  return cp.spawnSync(BIN, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: STATE_DIR,
      INKPRESS_PROFILE: PROFILE_PATH,
      INKPRESS_LIBRARY: LIB_DIR,
      ...extraEnv,
    },
  });
}

const results = [];
async function check(name, fn) {
  try {
    const out = await fn();
    results.push([name, out === true || out === undefined ? null : String(out)]);
  } catch (err) {
    results.push([name, `threw: ${err.message}`]);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// 1. check OK and FAIL lines
await check('check OK on pca-axis and cli-plot-bars', () => {
  const res = runInk(['check', 'pca-axis', 'spec/examples/cli-plot-bars.json']);
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout} ${res.stderr}`);
  const lines = res.stdout.trim().split('\n');
  assert(lines.length === 2, `expected 2 lines, got ${lines.length}`);
  assert(lines[0] === 'OK pca-axis', `got ${lines[0]}`);
  assert(lines[1] === 'OK cli-plot-bars', `got ${lines[1]}`);
  return true;
});

await check('check FAIL on bad spec prints one FAIL line with fix', () => {
  const badPath = path.join(TMP, 'bad-check.json');
  const pca = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'pca-axis.json'), 'utf8'));
  pca.data.points[3][1] = 'bad';
  fs.writeFileSync(badPath, JSON.stringify(pca));
  const res = runInk(['check', badPath]);
  assert(res.status === 1, `expected exit 1, got ${res.status}`);
  const lines = res.stdout.trim().split('\n');
  assert(lines.length === 1, `expected 1 line, got ${lines.length}`);
  assert(lines[0].startsWith('FAIL pca-axis | ') && lines[0].includes(' | fix: '), `got ${lines[0]}`);
  return true;
});

// 2. pick ranking via kit.pairs.json (5c + rung 1/2/3/eco/closest)
await check('pick ranking matches kit.pairs.json and deduplicates form/variant', () => {
  const cases = [
    { op: 'compare', inType: 'points', q: 'pca axis', rung: 'RUNG: 1', useHas: ['recipe pca-axis'] },
    { op: 'compare', inType: 'points', rung: 'RUNG: 2', useHas: ['form plot/projections'] },   // a recipe never leads without its topic words
    { op: 'relate', inType: 'points', rung: 'RUNG: 2', useHas: ['form plot/scatter'] },
    // a word naming a recipe's topic ("shear") outranks a generic word ("matrix") found in another recipe's text
    { op: 'transform', inType: 'matrix', q: 'matrix [[1, 1], [0, 1]] plane shear animate', rung: 'RUNG: 1', useHas: ['recipe shear-area'] },
    { op: 'transform', inType: 'matrix', rung: 'RUNG: 2', useHas: ['form matrix/multiply', 'form vectors/transform'] },
    { op: 'distribute', inType: 'groups', rung: 'RUNG: 2', useHas: ['form dist/dots'] },
    { op: 'hierarchy', inType: 'tree', rung: 'RUNG: 2', useHas: ['form tree/topdown'] },
    { op: 'calc', inType: 'table', rung: 'RUNG: 2', useHas: ['form table/calc'] },
    { op: 'hierarchy', inType: 'matrix', rung: 'RUNG: 2', useHas: ['(closest)'] },
  ];
  for (const c of cases) {
    const res = runInk(['pick', '--op', c.op, '--in', c.inType, '--format', 'slide', ...(c.q ? ['--q', c.q] : [])]);
    assert(res.status === 0, `${c.op}+${c.inType} exit ${res.status}: ${res.stdout}`);
    const lines = res.stdout.trim().split('\n');
    assert(lines.length <= 20, `${c.op}+${c.inType} >20 lines: ${lines.length}`);
    assert(lines[0] === c.rung, `${c.op}+${c.inType} first=${lines[0]}`);
    const useLine = lines.find((l) => l.startsWith('USE: ')) || '';
    assert(c.useHas.some((u) => useLine.includes(u)), `${c.op}+${c.inType} USE=${useLine}`);
    const fvHits = lines
      .filter((l) => l.startsWith('USE: form ') || l.startsWith('ALSO: form '))
      .map((l) => l.match(/form ([^\s]+)/)?.[1])
      .filter(Boolean);
    assert(new Set(fvHits).size === fvHits.length, `duplicate form/variant in ${c.op}+${c.inType}: ${fvHits.join(', ')}`);
  }

  // rung 2 prints INIT / EDIT / BUILD as separate lines, never one chained command
  const r2 = runInk(['pick', '--op', 'distribute', '--in', 'groups', '--format', 'still']).stdout;
  assert(/^INIT: ink init --form \S+/m.test(r2) && /^EDIT: data/m.test(r2) && /^BUILD: ink build figs\/NAME\.json --format still/m.test(r2) && !r2.includes(' ; '), `rung 2 lines: ${r2}`);

  const rPW = runInk(['pick', '--op', 'part-whole', '--in', 'parts', '--format', 'slide']);
  assert(rPW.status === 0 && rPW.stdout.includes('USE: form plot/bar '), `rPW: ${rPW.stdout}`);
  const rBad = runInk(['pick', '--op', 'bogus', '--in', 'points']);
  assert(rBad.status === 1 && rBad.stdout.trim().split('\n').length === 1, `bad op: ${rBad.stdout}`);

  const rHelp = runInk(['pick', '--help']);
  assert(rHelp.status === 0 && rHelp.stdout.includes('usage: ink pick'), `pick --help: ${rHelp.stdout}`);
  const rQOnly = runInk(['pick', '--q', 'embeddings']);
  assert(rQOnly.status === 0 && rQOnly.stdout.includes('RUNG:'), `pick --q embeddings: ${rQOnly.stdout}`);
  const rCos = runInk(['pick', '--q', 'cosine']);
  assert(rCos.status === 0 && rCos.stdout.includes('dot-cosine'), `pick --q cosine: ${rCos.stdout}`);
  return true;
});

// 3. init then check round trip + variety increment + vectors/transform uses real example
await check('init round trip, vectors/transform uses examples, and variety increments', () => {
  const figsDir = path.join(TMP, 'figs');
  const f1 = path.join(figsDir, 'round-a.json');
  const f2 = path.join(figsDir, 'round-b.json');
  const i1 = runInk(['init', '--form', 'plot', '--variant', 'projections', '--pattern', 'compare-two', '--out', f1]);
  assert(i1.status === 0 && i1.stdout.trim() === f1, `init 1: ${i1.stdout}`);
  assert(runInk(['check', f1]).status === 0, 'check 1 failed');

  const i2 = runInk(['init', '--form', 'plot', '--variant', 'projections', '--pattern', 'compare-two', '--out', f2, '--why']);
  assert(i2.status === 0, `init 2: ${i2.stdout}`);
  const lines2 = i2.stdout.trim().split('\n');
  assert(lines2.length === 2 && lines2[1].startsWith('why: vary=1'), `expected why line, got ${i2.stdout}`);
  const spec1 = JSON.parse(fs.readFileSync(f1, 'utf8'));
  const spec2 = JSON.parse(fs.readFileSync(f2, 'utf8'));
  assert(spec1.vary === 0 && spec2.vary === 1, `vary expected 0 then 1, got ${spec1.vary}, ${spec2.vary}`);

  const again = runInk(['init', '--form', 'plot', '--variant', 'projections', '--out', f1]);
  assert(again.status === 1 && again.stdout.trim() === `out: ${f1} exists | fix: pick another name or pass --force`, `overwrite: ${again.stdout}`);
  assert(runInk(['init', '--form', 'plot', '--variant', 'projections', '--out', f1, '--force']).status === 0, 'init --force failed');
  const asDir = runInk(['init', '--form', 'plot', '--out', figsDir + path.sep]);
  assert(asDir.status === 1 && asDir.stdout.trim() === 'out: give a file name like figs/<id>.json', `folder out: ${asDir.stdout}`);

  const vt = path.join(figsDir, 'vec-xform.json');
  const iv = runInk(['init', '--form', 'vectors', '--variant', 'transform', '--pattern', 'one-driver', '--out', vt]);
  assert(iv.status === 0, `vectors/transform init failed: ${iv.stdout}`);
  const vtBuild = runInk(['build', vt, '--format', 'still', '--out', path.join(TMP, 'vt-out')]);
  assert(vtBuild.status === 0 && vtBuild.stdout.trim().startsWith('OK   vec-xform still '), `vectors/transform build: ${vtBuild.stdout}`);
  return true;
});

// 4. 5(a): every form/variant with examples/<form>-<variant>.json and every pattern in kit.pairs.json -> init + check OK
await check('5(a) init + check OK for every examples/<form>-<variant>.json x kit.pairs.json pattern', () => {
  const kit = loadKit();
  const installedForms = kit.Ink.forms();
  const installedPats = kit.Ink.patterns();
  const pairs = loadPairs(ROOT);
  const outDir = path.join(TMP, 'pairs-init');
  let count = 0;

  for (const entry of pairs) {
    if (!installedForms.includes(entry.form)) continue;
    const form = kit.Ink.form(entry.form);
    const vKeys = form.variants ? Object.keys(form.variants) : [];
    const variant = entry.variant === '*'
      ? (form.example?.variant || vKeys[0] || null)
      : entry.variant;
    const exFile = path.join(ROOT, 'examples', variant ? `${entry.form}-${variant}.json` : `${entry.form}.json`);
    if (!fs.existsSync(exFile)) continue;

    for (const pat of entry.patterns) {
      if (!installedPats.includes(pat)) continue;
      const outPath = path.join(outDir, `${entry.form}-${variant || 'base'}-${pat}.json`);
      const ir = runInk([
        'init', '--form', entry.form,
        ...(variant ? ['--variant', variant] : []),
        '--pattern', pat,
        '--out', outPath,
      ]);
      assert(ir.status === 0, `init failed for ${entry.form}/${variant} + ${pat}: ${ir.stdout}`);
      const cr = runInk(['check', outPath]);
      assert(cr.status === 0 && cr.stdout.trim().startsWith('OK '), `check failed for ${entry.form}/${variant} + ${pat}: ${cr.stdout}`);
      count += 1;
    }
  }
  assert(count > 0, 'no pairs x examples tested');
  return true;
});

// 5. build still of pca-axis prints OK and PNG exists, second identical build prints cached
await check('build still of pca-axis then cached second build', () => {
  const outPng = path.join(TMP, 'pca-still.png');
  const b1 = runInk(['build', 'pca-axis', '--format', 'still', '--out', outPng]);
  assert(b1.status === 0, `build 1 failed (${b1.status}): ${b1.stdout} ${b1.stderr}`);
  const line1 = b1.stdout.trim().split('\n');
  assert(line1.length === 1 && line1[0].startsWith('OK   pca-axis still ') && line1[0].includes('| hero ok | numbers 5/5 |'), `bad OK line: ${b1.stdout}`);
  assert(!line1[0].endsWith('cached'), `first build unexpectedly cached: ${line1[0]}`);
  assert(fs.existsSync(outPng) && fs.statSync(outPng).size > 1000, 'still PNG missing or empty');

  const b2 = runInk(['build', 'pca-axis', '--format', 'still', '--out', outPng]);
  assert(b2.status === 0, `build 2 failed (${b2.status}): ${b2.stdout}`);
  const line2 = b2.stdout.trim().split('\n');
  assert(line2.length === 1 && line2[0].endsWith('| cached'), `expected cached line, got: ${b2.stdout}`);
  return true;
});

// 6. STOP rule: FAIL, then a changed but still failing spec (same file) -> STOP exit 3; a fixed spec builds OK
await check('build FAIL -> one fix that fails again -> STOP exit 3; fixed spec -> OK', () => {
  const badFile = path.join(TMP, 'bad-stop.json');
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'examples', 'cli-plot-bars.json'), 'utf8'));
  base.id = 'bad-stop-fig';
  const broken = structuredClone(base);
  broken.data.bars[0].value = 'oops';
  fs.writeFileSync(badFile, JSON.stringify(broken));
  const out = ['--format', 'still', '--out', path.join(TMP, 'bad-out')];

  const r1 = runInk(['build', badFile, ...out]);
  assert(r1.status === 1 && r1.stdout.startsWith('FAIL bad-stop-fig | '), `run 1: ${r1.stdout}`);
  broken.data.bars[0].value = 'still-bad';   // a different spec content, the same file
  fs.writeFileSync(badFile, JSON.stringify(broken));
  const r2 = runInk(['build', badFile, ...out]);
  assert(r2.status === 3 && r2.stdout.trim().startsWith('STOP bad-stop-fig | failed twice: data.bars[0].value'), `run 2: ${r2.stdout}`);

  broken.data.bars[0].value = 15;
  fs.writeFileSync(badFile, JSON.stringify(broken));
  const r3 = runInk(['build', badFile, ...out]);
  assert(r3.status === 0 && r3.stdout.trim().startsWith('OK   bad-stop-fig still '), `run 3: ${r3.stdout}`);
  broken.data.bars[0].value = 'x';   // an OK resets the rule: the next failure is a plain FAIL
  fs.writeFileSync(badFile, JSON.stringify(broken));
  const r4 = runInk(['build', badFile, ...out]);
  assert(r4.status === 1 && r4.stdout.startsWith('FAIL bad-stop-fig | '), `run 4: ${r4.stdout}`);
  return true;
});

// 6b. --out: several stills to one file name, or a wrong extension, fail with one line and write nothing
await check('build --out: one file for 2 figures or a wrong extension -> FAIL --out, nothing written', () => {
  const twoPng = path.join(TMP, 'two.png');
  const r1 = runInk(['build', 'pca-axis', 'two-groups', '--format', 'still', '--out', twoPng]);
  assert(r1.status === 1 && r1.stdout.startsWith('FAIL --out | ') && r1.stdout.includes('fix: give a folder'), `two stills: ${r1.stdout}`);
  assert(!fs.existsSync(twoPng), 'two.png was written');
  const htmlAsPng = path.join(TMP, 'wrong.png');
  const r2 = runInk(['build', 'pca-axis', '--format', 'html', '--out', htmlAsPng]);
  assert(r2.status === 1 && r2.stdout.startsWith('FAIL --out | ') && r2.stdout.includes('.html'), `wrong ext: ${r2.stdout}`);
  assert(!fs.existsSync(htmlAsPng), 'a folder or file named wrong.png was created');
  return true;
});

// 6c. two specs with the same id in one build: the second fails, the first builds
await check('build with a duplicate id fails the second spec and names the first', () => {
  for (const d of ['dup-a', 'dup-b']) {
    fs.mkdirSync(path.join(TMP, d), { recursive: true });
    const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'examples', 'cli-plot-bars.json'), 'utf8'));
    s.id = 'twin';
    fs.writeFileSync(path.join(TMP, d, 'twin.json'), JSON.stringify(s));
  }
  const a = path.join(TMP, 'dup-a', 'twin.json');
  const res = runInk(['build', a, path.join(TMP, 'dup-b', 'twin.json'), '--format', 'still', '--out', path.join(TMP, 'dup-out')]);
  const lines = res.stdout.trim().split('\n');
  assert(res.status === 1 && lines[0].startsWith('OK   twin still '), `first: ${res.stdout}`);
  assert(lines[1] === `FAIL twin | id: duplicate of ${a} | fix: rename the file or set "id"`, `second: ${lines[1]}`);
  return true;
});

// 7. build slide with two figures writes ONE .pptx with 2 slides + notes fallback when answer is null
await check('build slide with two figures writes one .pptx with 2 slides and question fallback notes', () => {
  const noAnsSpec = path.join(TMP, 'bars-no-answer.json');
  const bars = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'examples', 'cli-plot-bars.json'), 'utf8'));
  bars.id = 'bars-no-ans';
  bars.answer = null;
  fs.writeFileSync(noAnsSpec, JSON.stringify(bars));

  const pptxPath = path.join(TMP, 'two-slides.pptx');
  const res = runInk(['build', 'pca-axis', noAnsSpec, '--format', 'slide', '--out', pptxPath]);
  assert(res.status === 0, `slide build failed (${res.status}): ${res.stdout} ${res.stderr}`);
  const lines = res.stdout.trim().split('\n');
  assert(lines.length === 2 && lines[0].startsWith('OK   pca-axis slide ') && lines[1].startsWith('OK   bars-no-ans slide '), `bad lines: ${res.stdout}`);
  assert(fs.existsSync(pptxPath) && fs.statSync(pptxPath).size > 2000, 'pptx missing or empty');

  const pyCheck = cp.spawnSync('python3', [
    '-c',
    `import sys
try:
  from pptx import Presentation
except ImportError:
  print('NO_PPTX')
  sys.exit(0)
prs = Presentation(sys.argv[1])
print(len(prs.slides))
for s in prs.slides:
  print(s.shapes.title.text if s.shapes.title else '')
  print(s.notes_slide.notes_text_frame.text if s.has_notes_slide else '')
`,
    pptxPath,
  ], { encoding: 'utf8' });
  assert(pyCheck.status === 0, `python3 check failed: ${pyCheck.stderr}`);
  const pyOut = pyCheck.stdout.trim().split('\n');
  if (pyOut[0] !== 'NO_PPTX') {
    assert(pyOut[0] === '2', `expected 2 slides, got ${pyOut[0]}`);
    assert(pyOut[1] === 'Which line keeps more spread?', `slide 1 title: ${pyOut[1]}`);
    assert(pyOut[2].includes('28× the spread') && !pyOut[2].includes('{num:'), `slide 1 notes: ${pyOut[2]}`);
    assert(pyOut[3] === 'Which category has the highest value?', `slide 2 title: ${pyOut[3]}`);
    assert(pyOut[4] === 'Which category has the highest value?', `slide 2 notes fallback: ${pyOut[4]}`);
  }
  return true;
});

// 8. eco mode refuses a slot spec; standard accepts it
await check('eco mode refuses a slot spec, standard mode accepts it', () => {
  const slotJs = path.join(TMP, 'demo.slot.js');
  fs.writeFileSync(slotJs, `Ink.slot('demo', {
    schema: { type: 'object', req: { n: { type: 'number', min: 1, max: 100 } } },
    params: {},
    compute(data) {
      return {
        nums: { n: { value: data.n, dec: 0, unit: '', shown: true } },
        readout: 'n',
        steps: [],
        broken: false,
        items: ['box'],
      };
    },
    draw(S, box) {
      S.rect(box.x + 80, box.y + 80, box.w - 160, box.h - 160, { c: 'ink', fc: 'c1', fill: 'shade', w: 'hero' });
    }
  });
`);
  const slotSpec = path.join(TMP, 'demo-slot.json');
  fs.writeFileSync(slotSpec, JSON.stringify({
    id: 'demo-slot',
    pattern: 'build-up',
    slot: 'demo.slot.js',
    data: { n: 42 },
  }));

  const ecoRes = runInk(['check', slotSpec, '--mode', 'eco']);
  assert(ecoRes.status === 1 && ecoRes.stdout.includes('standard'), `eco check: ${ecoRes.stdout}`);
  const ecoBuild = runInk(['build', slotSpec, '--format', 'still', '--mode', 'eco', '--out', path.join(TMP, 'slot-out')]);
  assert(ecoBuild.status === 1, `eco build expected exit 1, got ${ecoBuild.status}`);
  const stdRes = runInk(['check', slotSpec, '--mode', 'standard']);
  assert(stdRes.status === 0 && stdRes.stdout.trim() === 'OK demo-slot', `std check: ${stdRes.stdout}`);
  const stdBuild = runInk(['build', slotSpec, '--format', 'still', '--mode', 'standard', '--out', path.join(TMP, 'slot-out')]);
  assert(stdBuild.status === 0 && stdBuild.stdout.trim().startsWith('OK   demo-slot still '), `std build: ${stdBuild.stdout}`);
  return true;
});

// 9. 5(b): one ink build call with all examples/*.json as stills prints only OK lines
await check('5(b) one ink build with all examples/*.json as stills prints only OK lines', () => {
  const exFiles = fs.readdirSync(path.join(ROOT, 'examples'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => path.join('examples', f));
  const outDir = path.join(TMP, 'all-examples');
  const res = runInk(['build', ...exFiles, '--format', 'still', '--out', outDir]);
  const lines = res.stdout.trim().split('\n').filter(Boolean);
  const fails = lines.filter((l) => !l.startsWith('OK   '));
  assert(res.status === 0 && fails.length === 0, `examples failed (${fails.length}):\n${fails.join('\n')}`);
  assert(lines.length === exFiles.length, `expected ${exFiles.length} lines, got ${lines.length}`);
  return true;
});

// 10. 5(d) + html, page (resting frame probed in browser.page()), cards, parts, tokens, profile, keep, video
await check('5(d) page rests on final frame in browser.page() plus html/cards/parts/tokens/profile/keep/video', async () => {
  const htmlOut = path.join(TMP, 'pca.html');
  const hRes = runInk(['build', 'pca-axis', '--format', 'html', '--out', htmlOut]);
  assert(hRes.status === 0 && hRes.stdout.trim().startsWith('OK   pca-axis html '), `html build: ${hRes.stdout}`);
  const htmlTxt = fs.readFileSync(htmlOut, 'utf8');
  assert(!/https?:\/\/(?!www\.w3\.org)/i.test(htmlTxt), 'html bundle contains external URL');

  const pageOut = path.join(TMP, 'lesson-page.html');
  const pRes = runInk(['build', 'pca-axis', 'examples/dist-dots.json', '--format', 'page', '--out', pageOut]);
  assert(pRes.status === 0, `page build: ${pRes.stdout}`);
  const pageTxt = fs.readFileSync(pageOut, 'utf8');
  assert(pageTxt.includes('Which line keeps more spread?') && pageTxt.includes('How far apart are the two groups?'), 'page missing questions');
  assert(pageTxt.includes('IntersectionObserver'), 'page missing scroll observer');
  assert(pageTxt.includes('<details class="ink-answer">') && pageTxt.includes('28× the spread'), 'page missing collapsed answer disclosure');
  assert(pageTxt.includes('ink-play') && pageTxt.includes('ink-replay') && pageTxt.includes('ink-scrub'), 'page missing player controls');

  const probeAtRest = await withBrowser(async (browser) => {
    const page = await browser.page(pageOut);
    try {
      return await page.probe();
    } finally {
      await page.close();
    }
  });
  assert(probeAtRest && Array.isArray(probeAtRest.items) && probeAtRest.items.length > 0,
    `expected page probe items > 0 at rest, got ${JSON.stringify(probeAtRest?.items?.length)}`);

  const mp4Out = path.join(TMP, 'bars.mp4');
  const vRes = runInk(['build', 'spec/examples/cli-plot-bars.json', '--format', 'video', '--fps', '4', '--out', mp4Out]);
  assert(vRes.status === 0 && fs.existsSync(mp4Out) && fs.statSync(mp4Out).size > 1000, `video: ${vRes.stdout}`);

  const cardsOut = path.join(TMP, 'cards');
  const cw = runInk(['cards', '--write', '--out', cardsOut]);
  assert(cw.status === 0, `cards --write failed: ${cw.stdout}`);
  for (const f of fs.readdirSync(cardsOut)) {
    const lc = fs.readFileSync(path.join(cardsOut, f), 'utf8').trimEnd().split('\n').length;
    assert(lc <= 40, `card ${f} has ${lc} lines (> 40)`);
  }
  const cardFlowRes = runInk(['card', 'flow']);
  assert(cardFlowRes.status === 0, `ink card flow failed: ${cardFlowRes.stdout}`);
  const flowCard = cardFlowRes.stdout.trimEnd();
  const flowCardLines = flowCard.split('\n');
  assert(flowCardLines.length <= 40, `card flow has ${flowCardLines.length} lines (> 40)`);
  assert(flowCardLines.includes('tiles:'), 'ink card flow missing tiles: section');
  const coreNames = ['table', 'tally', 'curve', 'vessel', 'graph', 'doc', 'line'];
  const bioNames = ['helix', 'strand', 'chain', 'cell'];
  const idxOfTile = (name) => flowCardLines.findIndex((l) => l.startsWith(`- ${name}: `));
  const coreIdxs = coreNames.map(idxOfTile);
  const bioIdxs = bioNames.map(idxOfTile);
  assert(coreIdxs.every((k) => k >= 0) && bioIdxs.every((k) => k >= 0), `flow card missing tiles: ${flowCard}`);
  assert(Math.max(...coreIdxs) < Math.min(...bioIdxs), 'flow card must list core pack tiles before bio pack tiles');

  const partsRes = runInk(['parts']);
  assert(partsRes.status === 0 && partsRes.stdout.includes('part dial') && partsRes.stdout.includes('sticker fox_anchor'), `parts: ${partsRes.stdout}`);
  const tokCss = runInk(['tokens', '--as', 'css']);
  assert(tokCss.status === 0 && tokCss.stdout.includes('--ink-paper:'), 'tokens css missing vars');
  const tokJson = runInk(['tokens', '--as', 'json']);
  assert(tokJson.status === 0 && JSON.parse(tokJson.stdout).palettes.rose.paper === '#F4ECDD', 'tokens json mismatch');

  const profSet = runInk(['profile', '--set', 'look=poster', '--set', 'mode=standard']);
  assert(profSet.status === 0 && JSON.parse(profSet.stdout).look === 'poster', `profile set: ${profSet.stdout}`);
  assert(JSON.parse(runInk(['profile']).stdout).look === 'poster', 'profile get mismatch');
  runInk(['profile', '--set', 'look=plate']);

  const keepRes = runInk(['keep', 'spec/examples/cli-plot-bars.json', '--tags', 'bars,cli']);
  assert(keepRes.status === 0 && keepRes.stdout.trim().startsWith('KEPT cli-plot-bars '), `keep: ${keepRes.stdout}`);
  const keptPath = keepRes.stdout.trim().split(' ').slice(2).join(' ');
  const keptJson = JSON.parse(fs.readFileSync(keptPath, 'utf8'));
  assert(Boolean(keptJson.kept) && keptJson.tags.includes('cli') && keptJson.op && keptJson.in && keptJson.use, 'kept json missing metadata');
  return true;
});

await check('html and page bundles carry every engine script fig.html loads (detail drawings included)', async () => {
  const { buildHtmlBundle, buildPageBundle } = await import('../cli/bundle.mjs');
  const figHtml = fs.readFileSync(path.join(ROOT, 'fig.html'), 'utf8');
  const wanted = [...figHtml.matchAll(/<script src="((?:engine|stickers)\/[^"]+\.js)"><\/script>/g)].map((m) => m[1]);
  assert(wanted.includes('engine/detail-net.js') && wanted.includes('engine/detail-tissue.js'), 'fig.html no longer lists the detail files');
  const bundles = {
    html: buildHtmlBundle({ id: 'x', look: 'plate', pal: 'rose' }),
    page: buildPageBundle({ items: [], look: 'plate', pal: 'rose', tokens: {} }),
  };
  const missing = [];
  for (const [kind, html] of Object.entries(bundles)) {
    for (const rel of wanted) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/<\/(script)/gi, '<\\/$1');
      if (!html.includes(src)) missing.push(`${kind}: ${rel}`);
    }
  }
  assert(missing.length === 0, `missing from bundle: ${missing.join(', ')}`);
  return true;
});

const passed = results.filter(([, err]) => !err).length;
if (passed === results.length) {
  console.log(`PASS cli (${passed}/${results.length})`);
  process.exit(0);
}
for (const [name, err] of results) {
  if (err) console.log(`FAIL ${name}: ${err}`);
}
console.log(`FAIL cli (${passed}/${results.length})`);
process.exit(1);
