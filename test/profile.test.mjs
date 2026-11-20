#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseLearnerYaml, readLearnerProfile, runProfile, summarizeProfile } from '../cli/profile.mjs';
import { runSeries } from '../cli/series.mjs';

const FIXTURE_YAML = `# synthetic fixture copying learner.yaml shape
style: simple English, short sentences
prefers:
- build intuition from counts first,
  then show the rule
- label every arrow with before and after numbers
- keep one table shape from start to end
- extra fourth preference not shown in summary
goal: intuition+hand
length: deep
anchors:
- tide-pool quadrat counts
- garden rain gauge buckets
knows:
  mean: 3
  variance: 2
  entropy: 2
  dot_product: 2
  matrix_multiplication: 2
  vector: 1
  entropy: 0
connections:
  - "rain bucket depth ≈ total count per window"
  - 'matrix rows * vector = weighted scores across rows'
  - "extra connection about 'single' quotes"
confusions:
  - symbols used before they are explained
  - 'entropy, cross-entropy, and KL were unclear without counts'
history:
  - {date: '2026-10-01', topic: quadrat-counts, note: 'worked 4 buckets'}
  - date: '2026-10-02'
    topic: linear-maps
    note: row dot products across
      two toy vectors
home: /tmp/fixture-home.json
voice: short
`;

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

function captureLog(fn) {
  const out = [];
  const orig = console.log;
  console.log = (...args) => out.push(args.join(' '));
  try {
    const code = fn();
    return { code, text: out.join('\n') };
  } finally {
    console.log = orig;
  }
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-profile-test-'));
const VIZ_DIR = path.join(TMP, 'vizos');
const SERIES_DIR = path.join(TMP, 'series');
const FIXTURE_PATH = path.join(VIZ_DIR, 'learner.yaml');
fs.mkdirSync(VIZ_DIR, { recursive: true });
fs.writeFileSync(FIXTURE_PATH, FIXTURE_YAML, 'utf8');

const prevEnv = {
  VIZOS_HOME: process.env.VIZOS_HOME,
  INKPRESS_SERIES_DIR: process.env.INKPRESS_SERIES_DIR,
  VIZOS_MEMORY_PY: process.env.VIZOS_MEMORY_PY,
};

try {
  test('parseLearnerYaml: scalars, multiline lists, quotes, duplicate keys, history', () => {
    const d = parseLearnerYaml(FIXTURE_YAML);
    assert.equal(d.goal, 'intuition+hand');
    assert.equal(d.length, 'deep');
    assert.equal(d.voice, 'short');
    assert.equal(d.prefers.length, 4);
    assert.equal(d.prefers[0], 'build intuition from counts first, then show the rule');
    assert.equal(d.anchors.length, 2);
    // Duplicate key inside knows: entropy: 2 followed by entropy: 0 -> last wins
    assert.equal(d.knows.entropy, 0);
    assert.equal(d.knows.dot_product, 2);
    assert.equal(d.connections[1], 'matrix rows * vector = weighted scores across rows');
    assert.equal(d.confusions[1], 'entropy, cross-entropy, and KL were unclear without counts');
    assert.equal(d.history.length, 2);
    assert.equal(d.history[1].topic, 'linear-maps');
    assert.equal(d.history[1].note, 'row dot products across two toy vectors');
  });

  test('readLearnerProfile + runProfile: missing file tolerated with compact output', () => {
    const missingDir = path.join(TMP, 'empty-vizos');
    process.env.VIZOS_HOME = missingDir;
    const res = readLearnerProfile(path.join(missingDir, 'learner.yaml'));
    assert.equal(res.exists, false);
    const { code, text } = captureLog(() => runProfile(['--topic', 'neural network']));
    assert.equal(code, 0);
    const lines = text.split('\n');
    assert.ok(lines.length <= 15, `expected <= 15 lines, got ${lines.length}`);
    assert.match(text, /profile: missing/);
    assert.match(text, /probe: ask all/);
  });

  test('runProfile: topic matching for neural network and duplicate-key entropy', () => {
    process.env.VIZOS_HOME = VIZ_DIR;
    const nn = captureLog(() => runProfile(['--topic', 'neural network']));
    assert.equal(nn.code, 0);
    const nnLines = nn.text.split('\n');
    assert.ok(nnLines.length <= 15, `expected <= 15 lines, got ${nnLines.length}`);
    assert.match(nn.text, /goal: intuition\+hand \| length: deep \| voice: short/);
    assert.match(nn.text, /prefers \(3\/3\):/);
    assert.ok(!nn.text.includes('extra fourth preference'), 'should only print first 3 prefers');
    assert.match(nn.text, /anchors: tide-pool quadrat counts; garden rain gauge buckets/);
    assert.match(nn.text, /dot_product=2/);
    assert.match(nn.text, /matrix_multiplication=2/);
    assert.match(nn.text, /vector=1/);
    assert.match(nn.text, /connections: matrix rows \* vector/);
    assert.match(nn.text, /probe: prereqs=partial/);

    const ent = captureLog(() => runProfile(['--topic', 'entropy']));
    assert.equal(ent.code, 0);
    assert.ok(ent.text.split('\n').length <= 15);
    assert.match(ent.text, /entropy=0/);
    assert.match(ent.text, /cross-entropy/);
  });

  test('runProfile: unmatched topic and no-topic summary stay <= 15 lines', () => {
    process.env.VIZOS_HOME = VIZ_DIR;
    const miss = captureLog(() => runProfile(['--topic', 'quantum braiding']));
    assert.equal(miss.code, 0);
    assert.ok(miss.text.split('\n').length <= 15);
    assert.match(miss.text, /knows \(match\): none matched/);

    const bare = captureLog(() => runProfile([]));
    assert.equal(bare.code, 0);
    assert.ok(bare.text.split('\n').length <= 15);
    assert.match(bare.text, /knows \(6\):/);

    // Direct call to summarizeProfile with missing null
    const emptySum = summarizeProfile(null, 'pca');
    assert.ok(emptySum.split('\n').length <= 15);
  });

  test('runSeries: show, add, idempotency, blocks, loop, and never executes memory.py', () => {
    process.env.INKPRESS_SERIES_DIR = SERIES_DIR;
    const sentinel = path.join(TMP, 'memory-ran.txt');
    const fakeMemPy = path.join(TMP, 'fake-memory.py');
    fs.writeFileSync(fakeMemPy, `import pathlib; pathlib.Path(${JSON.stringify(sentinel)}).write_text("ran")\n`, 'utf8');
    process.env.VIZOS_MEMORY_PY = fakeMemPy;

    const showEmpty = captureLog(() => runSeries(['show', 'neural-nets']));
    assert.equal(showEmpty.code, 0);
    assert.match(showEmpty.text, /no series "neural-nets" yet/);

    const add1 = captureLog(() => runSeries([
      'add', 'neural-nets',
      '--part', '1',
      '--question', 'What does one dense layer do?',
      '--path', 'lessons/dense-layer.js',
      '--concepts', 'dot-product,relu',
      '--toy', '3-pixel strip',
      '--block', 'dot-product=neuron 1',
      '--block', 'relu=ReLU',
    ]));
    assert.equal(add1.code, 0);
    assert.match(add1.text, /^series: wrote /m);
    assert.match(add1.text, /learner note \(optional, not run\): python3 .*fake-memory\.py/);
    assert.equal(fs.existsSync(sentinel), false, 'series.mjs must NEVER execute memory.py');

    const seriesFile = path.join(SERIES_DIR, 'neural-nets.json');
    const bytes1 = fs.readFileSync(seriesFile, 'utf8');
    const parsed = JSON.parse(bytes1);
    assert.equal(parsed.episodes.length, 1);
    assert.equal(parsed.episodes[0].part, 1);
    assert.equal(parsed.episodes[0].toy, '3-pixel strip');
    assert.deepEqual(parsed.blocks['dot-product'], { lesson: 'lessons/dense-layer.js', beat: 'neuron 1', part: 1 });

    // Run add twice -> idempotent unchanged
    const add2 = captureLog(() => runSeries([
      'add', 'neural-nets',
      '--part', '1',
      '--question', 'What does one dense layer do?',
      '--path', 'lessons/dense-layer.js',
      '--concepts', 'dot-product,relu',
      '--toy', '3-pixel strip',
      '--block', 'dot-product=neuron 1',
      '--block', 'relu=ReLU',
    ]));
    assert.equal(add2.code, 0);
    assert.match(add2.text, /^series: unchanged /m);
    assert.equal(fs.readFileSync(seriesFile, 'utf8'), bytes1);

    // Loop add, duplicate add, close, duplicate close
    const loop1 = captureLog(() => runSeries(['loop', 'neural-nets', 'How do stacked layers learn?']));
    assert.equal(loop1.code, 0);
    assert.match(loop1.text, /series: wrote /);

    const loopDup = captureLog(() => runSeries(['loop', 'neural-nets', 'How do stacked layers learn?']));
    assert.equal(loopDup.code, 0);
    assert.match(loopDup.text, /series: unchanged /);

    const loopClose = captureLog(() => runSeries(['loop', 'neural-nets', 'How do stacked layers learn?', '--close']));
    assert.equal(loopClose.code, 0);
    assert.match(loopClose.text, /series: wrote /);

    const loopCloseDup = captureLog(() => runSeries(['loop', 'neural-nets', 'How do stacked layers learn?', '--close']));
    assert.equal(loopCloseDup.code, 0);
    assert.match(loopCloseDup.text, /series: unchanged /);

    const showFull = captureLog(() => runSeries(['show', 'neural-nets']));
    assert.equal(showFull.code, 0);
    assert.match(showFull.text, /part 1: What does one dense layer do\?/);
    assert.match(showFull.text, /block dot-product: lessons\/dense-layer\.js @ beat "neuron 1"/);

    // Invalid slug rejected
    const badSlug = captureLog(() => runSeries(['show', '../bad']));
    assert.equal(badSlug.code, 1);
    assert.match(badSlug.text, /FAIL series/);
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
    console.log(`PASS profile (${passed}/${tests.length})`);
  } else {
    console.error(`FAIL profile (${passed}/${tests.length})`);
    process.exitCode = 1;
  }
} finally {
  if (prevEnv.VIZOS_HOME === undefined) delete process.env.VIZOS_HOME; else process.env.VIZOS_HOME = prevEnv.VIZOS_HOME;
  if (prevEnv.INKPRESS_SERIES_DIR === undefined) delete process.env.INKPRESS_SERIES_DIR; else process.env.INKPRESS_SERIES_DIR = prevEnv.INKPRESS_SERIES_DIR;
  if (prevEnv.VIZOS_MEMORY_PY === undefined) delete process.env.VIZOS_MEMORY_PY; else process.env.VIZOS_MEMORY_PY = prevEnv.VIZOS_MEMORY_PY;
  fs.rmSync(TMP, { recursive: true, force: true });
}
