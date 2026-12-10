import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lecturePaths } from '../kit/tools/source.mjs';
import { planLecture } from '../kit/tools/plan.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(TEST_DIR, '..');
const REPO = resolve(PLUGIN, '..');
const TEMPLATE = readFileSync(join(PLUGIN, 'kit', 'template', 'lecture.html'), 'utf8')
  .replaceAll('__ID__', 'demo')
  .replaceAll('__TITLE__', 'Demo Lecture')
  .replaceAll('__THEME__', 'day');

function makeTempProject(id, html) {
  const dir = mkdtempSync(join(tmpdir(), 'fable_lec_plan-'));
  mkdirSync(join(dir, 'lectures'), { recursive: true });
  writeFileSync(join(dir, 'lectures', `${id}.html`), html, 'utf8');
  return dir;
}

test('plan executes verify(), emits prose.md on golden visium-corr, and supports v2 learner profile', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fable_lec_plan_gold-'));
  try {
    mkdirSync(join(dir, 'lectures'), { recursive: true });
    writeFileSync(join(dir, 'lectures', 'visium-corr.html'), readFileSync(join(PLUGIN, 'examples', 'visium-corr.html'), 'utf8'));
    const profilePath = join(REPO, '.studio', 'out', 'phase3', 'learner-profile.json');
    const fp = lecturePaths(dir, 'visium-corr');
    const res = await planLecture(fp, { profile: profilePath });
    assert.equal(res.ok, true);
    assert.equal(res.fails.length, 0);
    assert.ok(res.dataReport.checks > 100);
    assert.ok(existsSync(fp.prose));
    const prose = readFileSync(fp.prose, 'utf8');
    assert.ok(prose.includes('Right pattern, wrong numbers'));
    assert.ok(prose.includes('Learner Profile'));
    assert.ok(!/@[A-Z][A-Z0-9_]*@/.test(prose), 'prose.md should resolve all @KEY@ placeholders');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('plan catches Math.random, verify() fail, @KEY@, broken \\s{id}, broken data-part, switch-strip, externalUrl, quizInFigure', async () => {
  const cases = [
    ['randomData', TEMPLATE.replace('var mse =', 'var r = Math.random(); var mse =')],
    ['dataVerify', TEMPLATE.replace("throw new Error('mse mismatch')", "throw new Error('forced mismatch')").replace('var mse =', 'var mse = 999 + 0 *')],
    ['unresolvedKey', TEMPLATE.replace('@MSE@', '@NO_SUCH_KEY@')],
    ['brokenSym', TEMPLATE.replace('\\s{mse}', '\\s{no_such_sym}')],
    ['brokenPart', TEMPLATE.replace('data-part="drops"', 'data-part="nonexistent_part"')],
    ['themeLeak', TEMPLATE.replace('<article', '<header class="switch-strip"></header><article')],
    ['externalUrl', TEMPLATE.replace('<article', '<script src="https://evil.example.com/a.js"></script><article')],
    ['quizInFigure', TEMPLATE.replace('<div id="fig-f1"></div>', '<div id="fig-f1"><button type="button">Guess</button></div>')]
  ];

  for (const [rule, html] of cases) {
    const dir = makeTempProject('demo', html);
    try {
      const res = await planLecture(lecturePaths(dir, 'demo'));
      assert.equal(res.ok, false, `expected failure for ${rule}`);
      assert.ok(res.fails.some((f) => f.rule === rule), `expected rule ${rule}, got ${res.fails.map((f) => f.rule).join(',')}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('plan profile v1 + v2 emits WARN-only hints for terse level-0, missing refresher, and unanswered confusions', async () => {
  const terse = TEMPLATE
    .replace('rungs: core_idea(0)', 'rungs: scale_shift(0), rusty_idea(1)')
    .replace(/<div class="bk-step"[\s\S]*?<\/div>\s*<\/div>/, '<div class="bk-step" data-frame="1" data-fig="f1" data-part="pts"><p>Short step.</p></div></div>');
  const dir = makeTempProject('terse', terse);
  try {
    const profV1 = join(dir, 'v1.json');
    writeFileSync(profV1, JSON.stringify({
      knows: { scale_shift: 0, rusty_idea: 1 },
      confusions: ['Why does correlation ignore constant vertical offsets?']
    }));
    const res = await planLecture(lecturePaths(dir, 'terse'), { profile: profV1 });
    assert.equal(res.ok, true, 'profile WARNs must never block plan');
    const warnRules = new Set(res.warns.map((w) => w.rule));
    assert.ok(warnRules.has('profileLevel0Terse'));
    assert.ok(warnRules.has('missingRefresher'));
    assert.ok(warnRules.has('unansweredConfusion'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
