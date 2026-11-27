#!/usr/bin/env node
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PROFILE,
  coerceProfilePatch,
  loadProfile,
  saveProfile,
  validateProfilePatch,
} from '../cli/kit.mjs';
import { runProfile as runMetaProfile } from '../cli/meta.mjs';
import {
  ALLOWED_LEARNER_VOICES,
  getLearnerPath,
  parseLearnerYaml,
  partitionPrereqs,
  readLearnerProfile,
  recordLearner,
  runLearnerCmd,
  runProfile as runLessonProfile,
  showLearner,
  validateLearnerYaml,
} from '../cli/profile.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE_MOD = path.join(ROOT, 'cli', 'profile.mjs');
const VIZOS_MEMORY_PY = '/home/tusharsingh/.gemini/config/plugins/viz-os/skills/class/scripts/memory.py';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-profile-rw-test-'));

after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function hasPyYaml() {
  const res = cp.spawnSync('python3', ['-c', 'import yaml'], { encoding: 'utf8' });
  return !res.error && res.status === 0;
}

function captureLog(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  try {
    const code = fn();
    return { code, text: lines.join('\n') };
  } finally {
    console.log = orig;
  }
}

const RICH_FIXTURE = `# top header comment: learner memory
# second header line

style: simple English, short sentences # inline style comment
prefers:
  - don't skip intermediate counts,
    show how each piece connects
  - label every arrow with before and after numbers
goal: intuition+hand
length: deep

anchors:
  - tide-pool quadrat counts
  - garden rain gauge buckets

knows:
  mean: 3 # mastered early
  entropy: 2
  # duplicate entropy below should stay intact above and update last occurrence
  entropy: 0 # update me
  df: 2
  se: 1
  sample_sd: 3

connections:
  - "rain bucket depth ≈ total count per window"
  - 'matrix rows * vector = weighted scores across rows'

confusions:
  - symbols used before they are explained
  - "confuses sample sd s and population sigma σ"

history:
  - {date: '2026-10-01', topic: quadrat-counts, note: 'worked 4 buckets', skill: class}

home: /tmp/old-home.json # existing home comment
voice: short # existing voice comment

# trailing footer comment must survive
`;

test('recordLearner preserves comments, blank lines, untouched keys, and duplicate keys verbatim', () => {
  const dir = path.join(TMP, 'preserve');
  const file = path.join(dir, 'learner.yaml');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, RICH_FIXTURE, 'utf8');

  const res = recordLearner({
    file,
    topic: 't-interval',
    note: "worked n=14 pulses, x̄=63.3, don't assume σ known",
    skill: 'ink-video',
    date: '2026-11-25',
    home: '/tmp/pulses-home.json',
    voice: 'full',
    confirmKnows: ['entropy=2', 'degrees of freedom=1'],
    addConfusion: ['sigma vs s: check denominator'],
  });

  assert.equal(res.ok, true);
  assert.equal(res.changed, true);
  assert.equal(res.addedHistory, true);
  assert.deepEqual(res.updatedFields.sort(), ['confusions', 'history', 'home', 'knows', 'voice']);

  const afterText = fs.readFileSync(file, 'utf8');
  assert.ok(afterText.includes('# top header comment: learner memory'));
  assert.ok(afterText.includes('# second header line'));
  assert.ok(afterText.includes('style: simple English, short sentences # inline style comment'));
  assert.ok(afterText.includes('# duplicate entropy below should stay intact above and update last occurrence'));
  assert.ok(afterText.includes('  entropy: 2\n  # duplicate entropy below'), 'first duplicate key must stay intact');
  assert.ok(afterText.includes('  entropy: 2 # update me'), 'last duplicate key must update in place keeping inline comment');
  assert.ok(afterText.includes("  'degrees of freedom': 1"));
  assert.ok(afterText.includes('home: /tmp/pulses-home.json # existing home comment'));
  assert.ok(afterText.includes('voice: full # existing voice comment'));
  assert.ok(afterText.includes('# trailing footer comment must survive'));
  assert.ok(!afterText.includes('ink_media'));

  // Footer comment should remain after the appended history item.
  assert.ok(afterText.indexOf("topic: t-interval") < afterText.indexOf('# trailing footer comment must survive'));

  const parsed = parseLearnerYaml(afterText);
  assert.equal(parsed.style, 'simple English, short sentences');
  assert.equal(parsed.goal, 'intuition+hand');
  assert.equal(parsed.length, 'deep');
  assert.deepEqual(parsed.anchors, ['tide-pool quadrat counts', 'garden rain gauge buckets']);
  assert.equal(parsed.knows.mean, 3);
  assert.equal(parsed.knows.entropy, 2);
  assert.equal(parsed.knows['degrees of freedom'], 1);
  assert.equal(parsed.voice, 'full');
  assert.equal(parsed.home, '/tmp/pulses-home.json');
  assert.equal(parsed.history.length, 2);
  assert.equal(parsed.history[1].skill, 'ink-video');
  assert.equal(parsed.confusions.length, 3);

  const check = validateLearnerYaml(afterText);
  assert.equal(check.ok, true);
  if (hasPyYaml()) {
    assert.equal(check.pyyamlChecked, true);
    assert.equal(check.data.knows.entropy, 2);
  }
});

test('recordLearner is idempotent on (date, topic, skill) and exact repeat edits', () => {
  const file = path.join(TMP, 'idemp', 'learner.yaml');
  const first = recordLearner({
    file,
    topic: 'pca-axis',
    note: 'projected 2d cloud',
    skill: 'ink-video',
    date: '2026-11-25',
    home: '/tmp/pca-home.json',
    voice: 'short',
    confirmKnows: ['projection=2'],
    addConfusion: ['axis sign is arbitrary'],
  });
  assert.equal(first.changed, true);
  const bytes1 = fs.readFileSync(file, 'utf8');

  const second = recordLearner({
    file,
    topic: 'pca-axis',
    note: 'projected 2d cloud',
    skill: 'ink-video',
    date: '2026-11-25',
    home: '/tmp/pca-home.json',
    voice: 'short',
    confirmKnows: ['projection=2'],
    addConfusion: ['axis sign is arbitrary'],
  });
  assert.equal(second.changed, false);
  assert.equal(second.addedHistory, false);
  assert.equal(fs.readFileSync(file, 'utf8'), bytes1);

  // Distinct skill on same date+topic IS appended.
  const third = recordLearner({
    file,
    topic: 'pca-axis',
    note: 'class follow-up',
    skill: 'class',
    date: '2026-11-25',
  });
  assert.equal(third.changed, true);
  assert.equal(third.addedHistory, true);
  assert.equal(readLearnerProfile(file).data.history.length, 2);
});

test('strict voice (short|full only) and confirm-knows / disallowed-key guards', () => {
  assert.deepEqual(ALLOWED_LEARNER_VOICES, ['short', 'full']);
  const file = path.join(TMP, 'voice-guard', 'learner.yaml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'voice: short\nhistory: []\n', 'utf8');
  const orig = fs.readFileSync(file, 'utf8');

  assert.throws(() => recordLearner({ file, voice: 'L3+' }), /short.*full/i);
  assert.throws(() => recordLearner({ file, voice: 'detailed' }), /short.*full/i);
  assert.throws(() => recordLearner({ file, topic: 'x', ink_media: { wpm: 120 } }), /ink_media/);
  assert.throws(() => recordLearner({ file, confirmKnows: ['df=4'] }), /0\.\.3/);
  assert.throws(() => recordLearner({ file, confirmKnows: ['df=-1'] }), /0\.\.3/);
  assert.throws(() => recordLearner({ file, confirmKnows: ['badformat'] }), /concept=level/);

  const cliRes = captureLog(() => runLearnerCmd([
    'record', '--file', file, '--topic', 't-basics', '--voice', 'L3+',
  ]));
  assert.equal(cliRes.code, 1);
  assert.match(cliRes.text, /FAIL learner/);
  assert.equal(fs.readFileSync(file, 'utf8'), orig);
});

test('strict malformed YAML validation rejects broken brackets, quotes, tabs, and refuses edits', () => {
  const badCases = [
    'voice: [broken\n',
    'knows: {mean: 2\n',
    "style: 'unclosed\n",
    'style: "unclosed\n',
    'voice: ]\n',
    'knows:\n\tmean: 2\n',
    "voice: 'short' trailing\n",
    'history:\n  - {date: 2026-11-25, topic: a\nvoice: short\n',
  ];

  for (const bad of badCases) {
    const jsOnly = validateLearnerYaml(bad, { usePython: false });
    assert.equal(jsOnly.ok, false, `JS validator should reject: ${JSON.stringify(bad)}`);
    if (hasPyYaml()) {
      const pyToo = validateLearnerYaml(bad, { usePython: true });
      assert.equal(pyToo.ok, false, `PyYAML validator should reject: ${JSON.stringify(bad)}`);
    }
  }

  const corruptFile = path.join(TMP, 'corrupt', 'learner.yaml');
  fs.mkdirSync(path.dirname(corruptFile), { recursive: true });
  const brokenText = 'voice: [broken\nhistory: []\n';
  fs.writeFileSync(corruptFile, brokenText, 'utf8');

  assert.throws(
    () => recordLearner({ file: corruptFile, topic: 'x', note: 'y' }),
    /refusing to edit invalid YAML/i,
  );
  assert.equal(fs.readFileSync(corruptFile, 'utf8'), brokenText);
});

test('concurrent lockfile: fresh lock times out, stale lock evicts, parallel writes all persist atomically', async () => {
  const dir = path.join(TMP, 'locking');
  const file = path.join(dir, 'learner.yaml');
  const lockFile = path.join(dir, '.learner.yaml.lock');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, '# lock test\nvoice: short\nhistory: []\n', 'utf8');

  // Fresh active lock -> times out cleanly without touching learner.yaml
  fs.writeFileSync(lockFile, JSON.stringify({ pid: 999999 }), 'utf8');
  assert.throws(
    () => recordLearner({ file, topic: 'blocked', lockTimeoutMs: 120, staleLockMs: 30000 }),
    /lock timeout/i,
  );
  assert.equal(fs.existsSync(lockFile), true);

  // Backdate lock > 30s -> evicted cleanly and write succeeds
  const oldTime = new Date(Date.now() - 45000);
  fs.utimesSync(lockFile, oldTime, oldTime);
  const evicted = recordLearner({ file, topic: 'after-stale', note: 'recovered', date: '2026-11-25' });
  assert.equal(evicted.changed, true);
  assert.equal(fs.existsSync(lockFile), false, 'lockfile must be unlinked after write');

  // 4 concurrent child processes writing distinct entries to the same learner.yaml
  const runChild = (i) => new Promise((resolve, reject) => {
    const child = cp.spawn(process.execPath, [
      PROFILE_MOD, 'record',
      '--file', file,
      '--topic', `parallel-${i}`,
      '--note', `entry ${i}`,
      '--date', '2026-11-25',
      '--confirm-knows', `concept_${i}=${i % 4}`,
    ], { encoding: 'utf8' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', reject);
    child.on('exit', (code) => resolve({ code, stdout, stderr }));
  });

  const results = await Promise.all([0, 1, 2, 3].map(runChild));
  for (const r of results) {
    assert.equal(r.code, 0, `parallel child failed: ${r.stdout} ${r.stderr}`);
  }

  const finalText = fs.readFileSync(file, 'utf8');
  const check = validateLearnerYaml(finalText);
  assert.equal(check.ok, true);
  const parsed = parseLearnerYaml(finalText);
  const topics = new Set((parsed.history || []).map((h) => h.topic));
  for (const i of [0, 1, 2, 3]) {
    assert.ok(topics.has(`parallel-${i}`), `missing parallel-${i} in ${[...topics]}`);
    assert.equal(parsed.knows[`concept_${i}`], i % 4);
  }
  const leftovers = fs.readdirSync(dir).filter((f) => f.includes('.lock') || f.includes('.tmp.'));
  assert.deepEqual(leftovers, [], `leftover temp/lock files: ${leftovers}`);
});

test('viz-os/memory.py reads and updates learner.yaml written by recordLearner without conflict', (t) => {
  if (!fs.existsSync(VIZOS_MEMORY_PY) || !hasPyYaml()) {
    t.skip('viz-os/memory.py or PyYAML not available');
    return;
  }
  const vizHome = path.join(TMP, 'vizos-compat');
  const learnerFile = path.join(vizHome, 'learner.yaml');
  fs.mkdirSync(vizHome, { recursive: true });
  fs.writeFileSync(learnerFile, RICH_FIXTURE, 'utf8');

  const rec = recordLearner({
    env: { ...process.env, VIZOS_HOME: vizHome },
    topic: 't-basics-video',
    note: 'n=14 pulses, xbar=63.3, s=9.5',
    skill: 'ink-video',
    date: '2026-11-25',
    home: path.join(vizHome, 'home', 'pulses.json'),
    voice: 'full',
  });
  assert.equal(rec.changed, true);
  assert.equal(getLearnerPath({ VIZOS_HOME: vizHome }), learnerFile);

  const pyRes = cp.spawnSync('python3', [
    VIZOS_MEMORY_PY,
    'learner',
    '--topic', 't-basics-class',
    '--note', 'follow-up class check',
    '--date', '2026-11-26',
    '--voice', 'short',
  ], {
    encoding: 'utf8',
    env: { ...process.env, VIZOS_HOME: vizHome },
  });

  assert.equal(pyRes.status, 0, `memory.py failed: ${pyRes.stdout} ${pyRes.stderr}`);
  assert.match(pyRes.stdout, /memory: wrote /);

  const afterText = fs.readFileSync(learnerFile, 'utf8');
  assert.ok(afterText.includes('# top header comment: learner memory'));
  assert.ok(afterText.includes('# trailing footer comment must survive'));
  const parsed = readLearnerProfile(learnerFile).data;
  assert.equal(parsed.voice, 'short');
  assert.equal(parsed.history.length, 3);
  assert.ok(parsed.history.some((h) => h.topic === 't-basics-video' && h.skill === 'ink-video'));
  assert.ok(parsed.history.some((h) => h.topic === 't-basics-class' && h.skill === 'class'));
});

test('open-domain --prereqs partitioning maps synonyms cleanly and keeps sigma distinct from sd', () => {
  const vizHome = path.join(TMP, 'prereq-partition');
  const learnerFile = path.join(vizHome, 'learner.yaml');
  fs.mkdirSync(vizHome, { recursive: true });
  fs.writeFileSync(learnerFile, `goal: intuition+hand
length: deep
voice: short
knows:
  df: 2
  se: 1
  sample_sd: 3
  confidence_interval: 2
  t_star: 1
  unknown_sigma: 0
connections:
  - "SE shrinks as 1/sqrt(n) while sample SD measures individual spread"
confusions:
  - "t* vs z* critical value depends on whether σ is known"
  - "confuses sample sd s with population sigma σ"
history:
  - {date: '2026-11-20', topic: 'degrees-of-freedom', note: 'n-1 constraint', skill: class}
`, 'utf8');

  const res = showLearner({
    env: { ...process.env, VIZOS_HOME: vizHome },
    topic: 'PHC 6756 t-interval',
    prereqs: 'degrees of freedom,unknown sigma,standard error,standard deviation,ci,critical value,bayesian posterior',
  });

  const skipMap = Object.fromEntries(res.partition.skip.map((x) => [x.prereq, x]));
  const refreshMap = Object.fromEntries(res.partition.refresh.map((x) => [x.prereq, x]));
  const zeroMap = Object.fromEntries(res.partition.teachFromZero.map((x) => [x.prereq, x]));

  assert.equal(skipMap['degrees of freedom']?.matchedKey, 'df');
  assert.equal(skipMap['standard deviation']?.matchedKey, 'sample_sd');
  assert.equal(skipMap.ci?.matchedKey, 'confidence_interval');

  assert.equal(refreshMap['standard error']?.matchedKey, 'se');
  assert.equal(refreshMap['critical value']?.matchedKey, 't_star');

  assert.equal(zeroMap['unknown sigma']?.matchedKey, 'unknown_sigma');
  assert.equal(zeroMap['bayesian posterior']?.matchedKey, null);

  assert.equal(res.partition.confusionGuards.length, 2);
  assert.equal(res.partition.matchedConnections.length, 1);
  assert.equal(res.partition.matchedHistory.length, 1);

  // Even when unknown_sigma is absent from knows, sample_sd=3 must NEVER satisfy population sigma.
  const withoutSigma = partitionPrereqs(
    { knows: { sample_sd: 3, degrees_of_freedom: 2, standard_error: 1, critical_value: 2 } },
    { prereqs: 'df,population sigma,se,sd,t*' },
  );
  assert.deepEqual(withoutSigma.skip.map((x) => x.prereq), ['df', 'sd', 't*']);
  assert.deepEqual(withoutSigma.refresh.map((x) => x.prereq), ['se']);
  assert.deepEqual(withoutSigma.teachFromZero.map((x) => x.prereq), ['population sigma']);

  // CLI JSON output & backward-compatible runLessonProfile <= 15 lines
  const prev = process.env.VIZOS_HOME;
  process.env.VIZOS_HOME = vizHome;
  try {
    const cliShow = captureLog(() => runLearnerCmd([
      'show', '--topic', 'PHC 6756 t-interval', '--prereqs', 'df,unknown sigma,se,critical value', '--json',
    ]));
    assert.equal(cliShow.code, 0);
    const jsonOut = JSON.parse(cliShow.text);
    assert.equal(jsonOut.ok, true);
    assert.equal(jsonOut.partition.skip[0].prereq, 'df');

    const legacy = captureLog(() => runLessonProfile(['--topic', 't-interval', '--prereqs', 'df,unknown sigma,se']));
    assert.equal(legacy.code, 0);
    assert.ok(legacy.text.split('\n').length <= 15);
  } finally {
    if (prev === undefined) delete process.env.VIZOS_HOME;
    else process.env.VIZOS_HOME = prev;
  }
});

test('~/.inkpress/profile.json media & depth prefs (kit.mjs + meta.mjs)', () => {
  const prevProfile = process.env.INKPRESS_PROFILE;
  const profilePath = path.join(TMP, 'inkpress-meta', 'profile.json');
  process.env.INKPRESS_PROFILE = profilePath;

  try {
    const defaults = loadProfile();
    assert.equal(defaults.voiceDepth, 'L3+');
    assert.equal(defaults.audioPreset, 'calm-tutor');
    assert.equal(defaults.audioRate, 0.87);
    assert.equal(defaults.wpmTarget, 135);
    assert.equal(defaults.inlinePauses, true);
    assert.equal(defaults.mathFont, '1B+C1-0');
    assert.equal(DEFAULT_PROFILE.audioPreset, 'calm-tutor');

    const setRes = captureLog(() => runMetaProfile({
      set: [
        'voiceDepth=full',
        'audioPreset=standard-clip',
        'audioRate=0.95',
        'wpmTarget=132',
        'inlinePauses=false',
        'mathFont=Shantell',
        'look=poster',
      ],
    }));
    assert.equal(setRes.code, 0, setRes.text);
    const saved = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
    assert.equal(saved.voiceDepth, 'full');
    assert.equal(saved.audioPreset, 'standard-clip');
    assert.equal(saved.audioRate, 0.95);
    assert.equal(saved.wpmTarget, 132);
    assert.equal(saved.inlinePauses, false);
    assert.equal(saved.mathFont, 'Shantell');
    assert.equal(saved.look, 'poster');

    const loaded = loadProfile();
    assert.deepEqual(loaded, saved);

    // Invalid patches rejected cleanly
    assert.match(validateProfilePatch({ voiceDepth: 'L4' }) || '', /expected one of/);
    assert.match(validateProfilePatch({ audioPreset: 'fast' }) || '', /expected one of/);
    assert.match(validateProfilePatch({ audioRate: true }) || '', /0\.5 and 2\.0/);
    assert.match(validateProfilePatch({ audioRate: 3.0 }) || '', /0\.5 and 2\.0/);
    assert.match(validateProfilePatch({ wpmTarget: 40 }) || '', /60 and 220/);
    assert.match(validateProfilePatch({ inlinePauses: 'maybe' }) || '', /true or false/);
    assert.match(validateProfilePatch({ mathFont: '   ' }) || '', /non-empty/);
    assert.match(validateProfilePatch({ badKey: 1 }) || '', /unknown key/);

    assert.equal(coerceProfilePatch({ audioRate: '0.88', wpmTarget: '124', inlinePauses: 'true' }).inlinePauses, true);
    assert.throws(() => saveProfile({ ...saved, wpmTarget: 999 }), /60 and 220/);
  } finally {
    if (prevProfile === undefined) delete process.env.INKPRESS_PROFILE;
    else process.env.INKPRESS_PROFILE = prevProfile;
  }
});
