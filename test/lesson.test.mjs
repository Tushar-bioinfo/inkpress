#!/usr/bin/env node
// Pure Node tests for `ink lesson init|lint|build` (no network, no Chrome).
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-lesson-test-'));

function runInk(args, cwd = ROOT) {
  return cp.spawnSync(BIN, args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: path.join(TMP, 'state'),
      INKPRESS_PROFILE: path.join(TMP, 'profile.json'),
    },
  });
}

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push([name, null]);
  } catch (err) {
    results.push([name, err.message]);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const baseJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'lessons', 'dense-layer.json'), 'utf8'));

// 1. Pilot passes lint in < 1 s.
check('lint passes pilot lessons/dense-layer.js under 1 s', () => {
  const t0 = Date.now();
  const res = runInk(['lesson', 'lint', 'lessons/dense-layer.js']);
  const elapsed = Date.now() - t0;
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout} ${res.stderr}`);
  assert(/\bOK\b/.test(res.stdout), `expected OK line, got: ${res.stdout}`);
  assert(elapsed < 1000, `lint took ${elapsed} ms (>= 1000 ms)`);
});

// 2. JSON & cosine example lessons pass lint.
check('lint passes examples/lessons/dense-layer.json and examples/lessons/cosine.js', () => {
  for (const rel of ['examples/lessons/dense-layer.json', 'examples/lessons/cosine.js']) {
    const res = runInk(['lesson', 'lint', rel]);
    assert(res.status === 0, `${rel} failed lint: ${res.stdout} ${res.stderr}`);
    assert(/^OK /m.test(res.stdout), `${rel} missing OK: ${res.stdout}`);
  }
});

// 3a. Broken variant 1: shape mismatch.
check('lint fails shape mismatch (W cols != x rows, bias rows != W rows)', () => {
  const bad = structuredClone(baseJson);
  bad.data.W = [[0.8, -1.0], [-0.6, 1.2]];
  bad.data.b = [[-0.1]];
  const p = path.join(TMP, 'bad-shape.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL data.W') && res.stdout.includes(' | fix: '), `wrong message: ${res.stdout}`);
  assert(res.stdout.includes('FAIL data.b'), `missing bias mismatch fail: ${res.stdout}`);
});

// 3b. Broken variant 2: unknown object referenced in beat.
check('lint fails unknown object referenced in a beat', () => {
  const bad = structuredClone(baseJson);
  bad.beats[0].at = { ghostObj: [960, 500] };
  const p = path.join(TMP, 'bad-obj.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[0].at.ghostObj') && res.stdout.includes(' | fix: '), `wrong message: ${res.stdout}`);
});

// 3c. Broken variant 3: long q (> 8 words), plus long say/think checks.
check('lint fails long q (> 8 words), long say (> 14 words), long think (> 12 words)', () => {
  const bad = structuredClone(baseJson);
  bad.beats[0].q = 'What happens when this very long question exceeds eight words?';
  bad.beats[0].say = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.';
  bad.beats[0].think = { q: 'One two three four five six seven eight nine ten eleven twelve thirteen?', reveal: 'wait' };
  const p = path.join(TMP, 'bad-words.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[0].q') && res.stdout.includes(' | fix: '), `missing q fail: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[0].say'), `missing say fail: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[0].think'), `missing think fail: ${res.stdout}`);
});

// 3d. Broken variant 4: typed derived number in q/say/think (but {{placeholder}} passes).
check('lint fails typed derived number and allows {{placeholder}}', () => {
  const bad = structuredClone(baseJson);
  bad.beats[3].q = 'Does neuron 1 give 0.66?';
  const pBad = path.join(TMP, 'bad-derived.json');
  fs.writeFileSync(pBad, JSON.stringify(bad));
  const resBad = runInk(['lesson', 'lint', pBad]);
  assert(resBad.status === 1, `expected exit 1, got ${resBad.status}: ${resBad.stdout}`);
  assert(resBad.stdout.includes('FAIL beats[3].q') && resBad.stdout.includes('0.66') && resBad.stdout.includes(' | fix: '), `wrong derived fail: ${resBad.stdout}`);

  const ok = structuredClone(baseJson);
  ok.beats[3].q = 'Does neuron 1 give {{z1}}?';
  const pOk = path.join(TMP, 'ok-placeholder.json');
  fs.writeFileSync(pOk, JSON.stringify(ok));
  const resOk = runInk(['lesson', 'lint', pOk]);
  assert(resOk.status === 0, `expected placeholder to pass, got: ${resOk.stdout}`);
});

// 3e. Broken variant 5: 3 knobs used in one beat.
check('lint fails when a beat uses 3 knobs', () => {
  const bad = structuredClone(baseJson);
  bad.beats[8].knobs = ['x1', 'x2', 'b1'];
  const p = path.join(TMP, 'bad-knobs.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[8].knobs') && res.stdout.includes(' | fix: '), `wrong 3-knobs fail: ${res.stdout}`);
});

// 4. Extra lint checks: bad knob bind fails; missing spine warns without failing.
check('lint fails bad knob bind and warns (still OK) on missing spine parts', () => {
  const badBind = structuredClone(baseJson);
  badBind.knobs[0].bind = 'x[9]';
  const pBind = path.join(TMP, 'bad-bind.json');
  fs.writeFileSync(pBind, JSON.stringify(badBind));
  const resBind = runInk(['lesson', 'lint', pBind]);
  assert(resBind.status === 1 && resBind.stdout.includes('FAIL knobs[0].bind'), `bad bind output: ${resBind.stdout}`);

  const minSpec = {
    id: 'minimal-warn',
    data: { x: [[0.5]] },
    objects: { x: { kind: 'tensor', of: 'x', sym: 'x', role: 'val', c: 'c1' } },
    beats: [{ name: 'only', q: 'Ready', layout: 'hero', show: ['x'], do: [['enter', 'x']] }],
  };
  const pMin = path.join(TMP, 'min-warn.json');
  fs.writeFileSync(pMin, JSON.stringify(minSpec));
  const resMin = runInk(['lesson', 'lint', pMin]);
  assert(resMin.status === 0, `expected exit 0 on spine warnings, got ${resMin.status}: ${resMin.stdout}`);
  assert(resMin.stdout.includes('WARN spine') && resMin.stdout.includes('OK minimal-warn'), `missing spine WARN/OK: ${resMin.stdout}`);
});

// 5. build stops on lint FAIL and writes nothing.
check('build stops on lint failure and writes no output file', () => {
  const bad = structuredClone(baseJson);
  bad.beats[0].q = 'This question clearly has far more than eight words inside it';
  const p = path.join(TMP, 'build-fail.json');
  const outHtml = path.join(TMP, 'should-not-exist.html');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'build', p, '--format', 'page', '--out', outHtml]);
  assert(res.status === 1, `expected exit 1, got ${res.status}`);
  assert(res.stdout.includes('FAIL beats[0].q'), `expected lint fail output: ${res.stdout}`);
  assert(!fs.existsSync(outHtml), 'output file was written despite lint fail');
});

// 6. build --format page produces one self-contained HTML with no external src=/href= except data URIs.
check('build page produces self-contained HTML with no external src/href and all lesson.html scripts inlined', () => {
  const outHtml = path.join(TMP, 'dense-page.html');
  const res = runInk(['lesson', 'build', 'lessons/dense-layer.js', '--format', 'page', '--look', 'plate', '--pal', 'rose', '--out', outHtml]);
  assert(res.status === 0, `build page failed: ${res.stdout} ${res.stderr}`);
  assert(fs.existsSync(outHtml), 'page HTML missing');
  const html = fs.readFileSync(outHtml, 'utf8');

  const htmlNoInline = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script></script>')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '<style></style>');
  const extAttrs = [];
  for (const m of htmlNoInline.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const val = m[1].trim();
    if (!/^data:/i.test(val) && !val.startsWith('#')) extAttrs.push(val);
  }
  assert(extAttrs.length === 0, `found non-data src/href attributes: ${extAttrs.join(', ')}`);
  assert(!htmlNoInline.includes('lessons/'), 'dynamic lessons/ loader was not removed');
  assert(!/https?:\/\/(?!www\.w3\.org)/i.test(html), 'found external http/https URL in bundled HTML');

  const lessonHtml = fs.readFileSync(path.join(ROOT, 'lesson.html'), 'utf8');
  for (const m of lessonHtml.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi)) {
    const scriptText = fs.readFileSync(path.join(ROOT, m[1]), 'utf8').replace(/<\/(script)/gi, '<\\/$1');
    assert(html.includes(scriptText), `missing inlined script ${m[1]}`);
  }
  assert(html.includes('"mode":"step"'), 'page bundle should default to step mode');
});

// 7. build --format play on .json wraps as Ink.lesson(...) and sets play mode.
check('build play accepts .json wrapped as Ink.lesson(...) with no external refs', () => {
  const outHtml = path.join(TMP, 'dense-play.html');
  const res = runInk(['lesson', 'build', 'examples/lessons/dense-layer.json', '--format', 'play', '--look', 'poster', '--pal', 'night', '--out', outHtml]);
  assert(res.status === 0, `build play failed: ${res.stdout} ${res.stderr}`);
  const html = fs.readFileSync(outHtml, 'utf8');
  assert(html.includes('Ink.lesson({'), 'JSON lesson not wrapped in Ink.lesson(...)');
  assert(html.includes('"mode":"play"') && html.includes('"look":"poster"') && html.includes('"pal":"night"'), 'defaults shim missing play/poster/night');
  const playNoInline = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script></script>')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '<style></style>');
  const extAttrs = [...playNoInline.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)]
    .map((m) => m[1].trim())
    .filter((v) => !/^data:/i.test(v) && !v.startsWith('#'));
  assert(extAttrs.length === 0, `play HTML has external refs: ${extAttrs.join(', ')}`);
});

// 8. init --toy dense|cosine|blank writes starters into cwd that pass lint.
check('init writes dense, cosine, and blank starters into cwd that pass lint', () => {
  const initDir = path.join(TMP, 'init-cwd');
  fs.mkdirSync(initDir, { recursive: true });
  for (const toy of ['dense', 'cosine', 'blank']) {
    const id = `starter-${toy}`;
    const ir = runInk(['lesson', 'init', id, '--toy', toy], initDir);
    assert(ir.status === 0, `init ${toy} failed: ${ir.stdout} ${ir.stderr}`);
    const outFile = path.join(initDir, `${id}.js`);
    assert(fs.existsSync(outFile), `init ${toy} did not create ${outFile}`);
    const lr = runInk(['lesson', 'lint', outFile], initDir);
    assert(lr.status === 0, `starter ${toy} failed lint: ${lr.stdout}`);
  }
});

// 9. ops, calc, focus, stage, and shot validation.
const softmaxOpsSpec = {
  id: 'softmax-ops-test',
  data: { z: [[2.0], [1.0], [-1.0]] },
  ops: [
    { out: 'e', fn: 'map', of: 'z', act: 'exp' },
    { out: 's', fn: 'sum', of: 'e' },
    { out: 'p', fn: 'div', a: 'e', b: 's' },
  ],
  objects: {
    z: { kind: 'tensor', of: 'z', sym: 'z', role: 'scores', c: 'c1' },
    e: { kind: 'tensor', of: 'e', sym: 'e', role: 'weights', c: 'c4', blank: true },
    s: { kind: 'tensor', of: 's', sym: 's', role: 'total', c: 'ink', blank: true },
    p: { kind: 'tensor', of: 'p', sym: 'p', role: 'probs', c: 'c3', blank: true },
    pBars: { kind: 'bars', of: 'p', sym: 'p', role: 'probs', c: 'c3', blank: true },
  },
  beats: [
    { name: 'scores', shot: ['hero', 'z'], say: 'Start with three raw scores.' },
    { name: 'exp', shot: ['stage', ['z', '->', 'e']], do: [['calc', 'e']], say: 'Exponentiate each raw score.' },
    { name: 'sum', shot: ['stage', ['e', '->', 's']], do: [['calc', 's']], say: 'Add the weights together.' },
    { name: 'div', shot: ['stage', ['e', '/', 's', '=', 'p', '|', { id: 'pBars', s: 0.9 }]], do: [['calc', 'p', { style: 'each' }]], say: 'Divide by the total to get probabilities.' },
    { name: 'focus-top', shot: ['focus', 'pBars', { row: 0 }], say: 'Inspect the top bar alone?' },
  ],
};

// (a) valid softmax ops/calc/stage/focus spec passes lint.
check('ops/calc/focus/stage softmax spec passes lint', () => {
  const p = path.join(TMP, 'softmax-ops-ok.json');
  fs.writeFileSync(p, JSON.stringify(softmaxOpsSpec));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout} ${res.stderr}`);
  assert(/\bOK softmax-ops-test\b/.test(res.stdout), `missing OK line: ${res.stdout}`);
});

// (b) op shape mismatch fails with field ops.
check('lint fails op shape mismatch with field ops', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.data.bad = [[1.0], [2.0]];
  bad.ops.push({ out: 'm', fn: 'add', a: 'z', b: 'bad' });
  const p = path.join(TMP, 'ops-shape-bad.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL ops |') && res.stdout.includes(' | fix: '), `wrong ops fail: ${res.stdout}`);
});

// (c) unknown op fn fails.
check('lint fails unknown op fn', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.ops.push({ out: 'badFn', fn: 'bogus', of: 'z' });
  const p = path.join(TMP, 'ops-fn-bad.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL ops[3].fn') && res.stdout.includes(' | fix: '), `wrong op fn fail: ${res.stdout}`);
});

// (d) calc on an object not made by an op fails.
check('lint fails calc on object not made by an op', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[0].do = [['calc', 'z']];
  const p = path.join(TMP, 'calc-non-op.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[0].do[0][1]') && res.stdout.includes('calc target z is not made by an op'), `wrong calc fail: ${res.stdout}`);
});

// (e) unknown shot kind fails.
check('lint fails unknown shot kind', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[0].shot = ['orbit', 'z'];
  const p = path.join(TMP, 'bad-shot.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[0].shot') && res.stdout.includes('wide') && res.stdout.includes('stage'), `wrong shot fail: ${res.stdout}`);
});

// (f) focus row out of range fails.
check('lint fails focus row out of range', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[4].shot = ['focus', 'p', { row: 5 }];
  const p = path.join(TMP, 'bad-focus.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[4].shot[2]') && res.stdout.includes('focus part out of range (3 x 1)'), `wrong focus fail: ${res.stdout}`);
});

// (g) stage with unknown id fails.
check('lint fails stage with unknown id', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[1].shot = ['stage', ['z', '->', 'ghost']];
  const p = path.join(TMP, 'bad-stage.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[1].shot[1][2]') && res.stdout.includes('unknown object or operator ghost'), `wrong stage fail: ${res.stdout}`);
});

// (h) typed derived number from an op in say fails.
check('lint fails typed derived number from an op in say', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[3].say = 'The top probability reaches 0.71 after dividing.';
  const p = path.join(TMP, 'bad-op-derived.json');
  fs.writeFileSync(p, JSON.stringify(bad));
  const res = runInk(['lesson', 'lint', p]);
  assert(res.status === 1, `expected exit 1, got ${res.status}: ${res.stdout}`);
  assert(res.stdout.includes('FAIL beats[3].say') && res.stdout.includes('0.71') && res.stdout.includes('p[0]'), `wrong derived op fail: ${res.stdout}`);
});

// (i) cellTex allowed on tensor/bars when string, fails if non-string.
check('lint allows string cellTex on tensor/bars and fails non-string cellTex', () => {
  const ok = structuredClone(softmaxOpsSpec);
  ok.objects.z.cellTex = 'z_#';
  ok.objects.pBars.cellTex = 'p_#';
  const pOk = path.join(TMP, 'ok-celltex.json');
  fs.writeFileSync(pOk, JSON.stringify(ok));
  const resOk = runInk(['lesson', 'lint', pOk]);
  assert(resOk.status === 0 && /\bOK softmax-ops-test\b/.test(resOk.stdout), `expected cellTex string to pass: ${resOk.stdout}`);

  const badTensor = structuredClone(softmaxOpsSpec);
  badTensor.objects.z.cellTex = 42;
  const pBadTensor = path.join(TMP, 'bad-celltex-tensor.json');
  fs.writeFileSync(pBadTensor, JSON.stringify(badTensor));
  const resBadTensor = runInk(['lesson', 'lint', pBadTensor]);
  assert(resBadTensor.status === 1, `expected exit 1, got ${resBadTensor.status}: ${resBadTensor.stdout}`);
  assert(resBadTensor.stdout.includes('FAIL objects.z.cellTex') && resBadTensor.stdout.includes(' | fix: '), `wrong cellTex fail: ${resBadTensor.stdout}`);

  const badBars = structuredClone(softmaxOpsSpec);
  badBars.objects.pBars.cellTex = true;
  const pBadBars = path.join(TMP, 'bad-celltex-bars.json');
  fs.writeFileSync(pBadBars, JSON.stringify(badBars));
  const resBadBars = runInk(['lesson', 'lint', pBadBars]);
  assert(resBadBars.status === 1, `expected exit 1, got ${resBadBars.status}: ${resBadBars.stdout}`);
  assert(resBadBars.stdout.includes('FAIL objects.pBars.cellTex') && resBadBars.stdout.includes(' | fix: '), `wrong bars cellTex fail: ${resBadBars.stdout}`);
});

// (j) stage item {id, s} under 0.54 fails; 0.54 passes.
check('lint fails stage item scale under 0.54 and allows 0.54', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[3].shot = ['stage', ['e', '/', 's', '=', 'p', '|', { id: 'pBars', s: 0.45 }]];
  const pBad = path.join(TMP, 'bad-stage-scale.json');
  fs.writeFileSync(pBad, JSON.stringify(bad));
  const resBad = runInk(['lesson', 'lint', pBad]);
  assert(resBad.status === 1, `expected exit 1, got ${resBad.status}: ${resBad.stdout}`);
  assert(resBad.stdout.includes('FAIL beats[3].shot[1][6].s') && resBad.stdout.includes('stage item pBars s 0.45 is under the text floor 0.54') && resBad.stdout.includes(' | fix: '), `wrong stage scale fail: ${resBad.stdout}`);

  const ok = structuredClone(softmaxOpsSpec);
  ok.beats[3].shot = ['stage', ['e', '/', 's', '=', 'p', '|', { id: 'pBars', s: 0.54 }]];
  const pOk = path.join(TMP, 'ok-stage-scale.json');
  fs.writeFileSync(pOk, JSON.stringify(ok));
  const resOk = runInk(['lesson', 'lint', pOk]);
  assert(resOk.status === 0, `expected 0.54 to pass, got: ${resOk.stdout}`);
});

// (k) pick output must not set blank: true.
check('lint fails blank: true on a pick output object', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.ops.push({ out: 'z1', fn: 'pick', of: 'z', cell: [0, 0] });
  bad.objects.z1 = { kind: 'tensor', of: 'z1', sym: 'z_1', role: 'top', c: 'c1', blank: true };
  const pBad = path.join(TMP, 'bad-pick-blank.json');
  fs.writeFileSync(pBad, JSON.stringify(bad));
  const resBad = runInk(['lesson', 'lint', pBad]);
  assert(resBad.status === 1, `expected exit 1, got ${resBad.status}: ${resBad.stdout}`);
  assert(resBad.stdout.includes('FAIL objects.z1.blank') && resBad.stdout.includes('pick output z1 must not be blank') && resBad.stdout.includes(' | fix: '), `wrong pick blank fail: ${resBad.stdout}`);

  const ok = structuredClone(bad);
  delete ok.objects.z1.blank;
  const pOk = path.join(TMP, 'ok-pick.json');
  fs.writeFileSync(pOk, JSON.stringify(ok));
  const resOk = runInk(['lesson', 'lint', pOk]);
  assert(resOk.status === 0, `expected pick output without blank to pass, got: ${resOk.stdout}`);
});

// (l) top-level qStyle must be 'bubble' or 'pause'.
check("lint fails bad top-level qStyle and allows 'bubble' / 'pause'", () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.qStyle = 'banner';
  const pBad = path.join(TMP, 'bad-top-qstyle.json');
  fs.writeFileSync(pBad, JSON.stringify(bad));
  const resBad = runInk(['lesson', 'lint', pBad]);
  assert(resBad.status === 1, `expected exit 1, got ${resBad.status}: ${resBad.stdout}`);
  assert(resBad.stdout.includes('FAIL qStyle') && resBad.stdout.includes("qStyle banner must be 'bubble' or 'pause'") && resBad.stdout.includes(' | fix: '), `wrong top qStyle fail: ${resBad.stdout}`);

  for (const val of ['bubble', 'pause']) {
    const ok = structuredClone(softmaxOpsSpec);
    ok.qStyle = val;
    const pOk = path.join(TMP, `ok-top-qstyle-${val}.json`);
    fs.writeFileSync(pOk, JSON.stringify(ok));
    const resOk = runInk(['lesson', 'lint', pOk]);
    assert(resOk.status === 0, `expected top qStyle ${val} to pass, got: ${resOk.stdout}`);
  }
});

// (m) beat qStyle must be 'bubble' or 'pause'.
check("lint fails bad beat qStyle and allows 'pause'", () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[0].qStyle = 'modal';
  const pBad = path.join(TMP, 'bad-beat-qstyle.json');
  fs.writeFileSync(pBad, JSON.stringify(bad));
  const resBad = runInk(['lesson', 'lint', pBad]);
  assert(resBad.status === 1, `expected exit 1, got ${resBad.status}: ${resBad.stdout}`);
  assert(resBad.stdout.includes('FAIL beats[0].qStyle') && resBad.stdout.includes("qStyle modal must be 'bubble' or 'pause'") && resBad.stdout.includes(' | fix: '), `wrong beat qStyle fail: ${resBad.stdout}`);

  const ok = structuredClone(softmaxOpsSpec);
  ok.beats[0].qStyle = 'pause';
  const pOk = path.join(TMP, 'ok-beat-qstyle.json');
  fs.writeFileSync(pOk, JSON.stringify(ok));
  const resOk = runInk(['lesson', 'lint', pOk]);
  assert(resOk.status === 0, `expected beat qStyle pause to pass, got: ${resOk.stdout}`);
});

// (n) think.at must be a key of objects.
check('lint fails think.at when not an object and passes valid object id', () => {
  const bad = structuredClone(softmaxOpsSpec);
  bad.beats[1].think = { q: 'What happens next?', reveal: 'calc', at: 'ghost' };
  const pBad = path.join(TMP, 'bad-think-at.json');
  fs.writeFileSync(pBad, JSON.stringify(bad));
  const resBad = runInk(['lesson', 'lint', pBad]);
  assert(resBad.status === 1, `expected exit 1, got ${resBad.status}: ${resBad.stdout}`);
  assert(resBad.stdout.includes('FAIL beats[1].think.at') && resBad.stdout.includes('think.at ghost is not an object') && resBad.stdout.includes(' | fix: '), `wrong think.at fail: ${resBad.stdout}`);

  const ok = structuredClone(softmaxOpsSpec);
  ok.beats[1].think = { q: 'What happens next?', reveal: 'calc', at: 'z' };
  const pOk = path.join(TMP, 'ok-think-at.json');
  fs.writeFileSync(pOk, JSON.stringify(ok));
  const resOk = runInk(['lesson', 'lint', pOk]);
  assert(resOk.status === 0, `expected valid think.at to pass, got: ${resOk.stdout}`);
});

fs.rmSync(TMP, { recursive: true, force: true });

const passed = results.filter(([, err]) => !err).length;
if (passed === results.length) {
  console.log(`PASS lesson (${passed}/${results.length})`);
  process.exit(0);
}
for (const [name, err] of results) {
  if (err) console.log(`FAIL ${name}: ${err}`);
}
console.log(`FAIL lesson (${passed}/${results.length})`);
process.exit(1);
