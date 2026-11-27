import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSharedHead } from '../cli/bundle.mjs';
import { validatePackedSkillLinks } from '../tools/pack.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const GUARD_BIN = path.join(REPO_ROOT, 'tools/studio-guard.mjs');

function runGuard(args, { root, statePath } = {}) {
  const fullArgs = [
    GUARD_BIN,
    ...args,
    ...(root ? ['--root', root] : []),
    ...(statePath ? ['--state', statePath] : []),
  ];
  const res = spawnSync(process.execPath, fullArgs, {
    cwd: root || REPO_ROOT,
    encoding: 'utf8',
    env: { ...process.env, T3_ACP_MCP_NODE: '' },
  });
  let json = null;
  try {
    json = JSON.parse(res.stdout);
  } catch {
    json = { rawStdout: res.stdout, rawStderr: res.stderr };
  }
  return { status: res.status, json };
}

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-studio-guard-'));
  fs.mkdirSync(path.join(dir, 'docs/branch1/state'), { recursive: true });
  const statePath = path.join(dir, 'docs/branch1/STUDIO-STATE.json');
  const state = {
    version: 2,
    threads: {
      delegator: { threadId: 'thread:del-v2' },
      team1: { threadId: 'thread:t1' },
      team2: { threadId: 'thread:t2' },
      team3: { threadId: 'thread:t3' },
      integration: { threadId: 'thread:integ' },
      workshops: [],
    },
    thresholds: {
      delegator: { maxItems: 50, maxRuns: 8 },
      orchestrator: { maxItems: 80, maxRuns: 10 },
      workshop: { warnItems: 100, maxItems: 140 },
      maxFixRounds: 2,
      maxLedgerLines: 120,
      maxStateLines: 60,
    },
    ownership: {
      team1: ['plugin-video/**', 'cli/video-lint.mjs', 'test/lint-semantic.test.mjs', 'test/story-lint.test.mjs', 'docs/branch1/state/team1.md'],
      team2: ['engine/**', 'forms/**', 'patterns/**', 'tools/lint.mjs', 'DESIGN.md', 'ENGINE.md', 'test/v*-*.test.mjs', 'docs/branch1/state/team2.md'],
      team3: ['cli/audio*.mjs', 'cli/kit.mjs', 'cli/video.mjs', 'test/audio*.test.mjs', 'docs/branch1/state/team3.md'],
      integration: ['dist/inkpress/**', 'tools/pack.mjs', 'tools/studio-guard.mjs', 'test/studio-guard.test.mjs', 'test/profile-rw.test.mjs', 'test/video-cli.test.mjs', 'test/class-shell-l3.test.mjs', 'docs/branch1/STUDIO-LEDGER.md', 'docs/branch1/STUDIO-STATE.json', 'docs/branch1/state/integration.md'],
    },
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  return { dir, statePath };
}

test('stamp-approval and check-approval enforce exact SHA-256 lock', () => {
  const { dir, statePath } = makeFixture();
  const spec = path.join(dir, 'docs/branch1/spec.md');
  fs.writeFileSync(spec, '# Locked Spec\nRule 1\n');

  assert.equal(runGuard(['check-approval', spec], { root: dir, statePath }).status, 1);

  const stamped = runGuard(['stamp-approval', spec], { root: dir, statePath });
  assert.equal(stamped.status, 0);
  assert.equal(stamped.json.code, 'STAMPED');

  const ok = runGuard(['check-approval', spec], { root: dir, statePath });
  assert.equal(ok.status, 0);
  assert.equal(ok.json.code, 'APPROVAL_OK');

  // 1-byte tamper invalidates approval
  const content = fs.readFileSync(spec, 'utf8');
  fs.writeFileSync(spec, content.replace('Rule 1', 'Rule 2'));
  const tampered = runGuard(['check-approval', spec], { root: dir, statePath });
  assert.equal(tampered.status, 1);
  assert.equal(tampered.json.code, 'APPROVAL_HASH_MISMATCH');
});

test('check-ledger passes at <=120 lines and fails at 121 lines', () => {
  const { dir, statePath } = makeFixture();
  const ledger = path.join(dir, 'docs/branch1/STUDIO-LEDGER.md');
  fs.writeFileSync(ledger, Array.from({ length: 120 }, (_, i) => `line ${i + 1}`).join('\n') + '\n');
  assert.equal(runGuard(['check-ledger'], { root: dir, statePath }).status, 0);

  fs.writeFileSync(ledger, Array.from({ length: 121 }, (_, i) => `line ${i + 1}`).join('\n') + '\n');
  const fail = runGuard(['check-ledger'], { root: dir, statePath });
  assert.equal(fail.status, 1);
  assert.equal(fail.json.code, 'LEDGER_TOO_LONG');
});

test('check-loop enforces max 2 fix rounds', () => {
  const { dir, statePath } = makeFixture();
  assert.equal(runGuard(['check-loop', 'team2', '2'], { root: dir, statePath }).status, 0);
  const fail = runGuard(['check-loop', 'team2', '3'], { root: dir, statePath });
  assert.equal(fail.status, 1);
  assert.equal(fail.json.code, 'FIX_LOOP_EXCEEDED');
});

test('check-scope isolates team ownership and rejects cross-team overlaps', () => {
  const { dir, statePath } = makeFixture();

  // test/video-cli.test.mjs rejected for team3, allowed for integration
  assert.equal(
    runGuard(['check-scope', 'team3', '--files', 'cli/audio.mjs,test/video-cli.test.mjs'], { root: dir, statePath }).status,
    1,
  );
  assert.equal(
    runGuard(['check-scope', 'integration', '--files', 'test/video-cli.test.mjs,docs/branch1/STUDIO-LEDGER.md'], { root: dir, statePath }).status,
    0,
  );

  // engine/type.css rejected for integration, allowed for team2
  assert.equal(
    runGuard(['check-scope', 'integration', '--files', 'engine/type.css'], { root: dir, statePath }).status,
    1,
  );
  assert.equal(
    runGuard(['check-scope', 'team2', '--files', 'engine/type.css,test/v6-visuals-locked.test.mjs'], { root: dir, statePath }).status,
    0,
  );
});

test('check-scope --since-snapshot detects newly modified files on dirty git repo', () => {
  const { dir, statePath } = makeFixture();
  const snapDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-studio-snaps-'));
  execFileSync('git', ['init'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
  fs.mkdirSync(path.join(dir, 'cli'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'engine'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'cli/audio.mjs'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(dir, 'engine/ink.js'), 'export const b = 1;\n');
  execFileSync('git', ['add', '.'], { cwd: dir });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir });

  // Pre-existing dirty change outside team3 should be ignored after snapshot
  fs.writeFileSync(path.join(dir, 'engine/ink.js'), 'export const b = 2;\n');
  assert.equal(runGuard(['snapshot', 'team3', '--snapshot-dir', snapDir], { root: dir, statePath }).status, 0);

  // Team 3 edits its own file -> allowed
  fs.writeFileSync(path.join(dir, 'cli/audio.mjs'), 'export const a = 2;\n');
  assert.equal(runGuard(['check-scope', 'team3', '--since-snapshot', '--snapshot-dir', snapDir], { root: dir, statePath }).status, 0);

  // Team 3 edits engine/ink.js -> rejected
  fs.writeFileSync(path.join(dir, 'engine/ink.js'), 'export const b = 3;\n');
  const fail = runGuard(['check-scope', 'team3', '--since-snapshot', '--snapshot-dir', snapDir], { root: dir, statePath });
  assert.equal(fail.status, 1);
  assert.deepEqual(fail.json.violations, ['engine/ink.js']);
});

test('check-delegator allows messaging tools and flags shell, edits, subagents, and file/PNG reads', () => {
  const { dir, statePath } = makeFixture();
  const cleanJson = path.join(dir, 'clean.json');
  fs.writeFileSync(cleanJson, JSON.stringify({
    items: [
      { position: 1, type: 'reasoning', text: 'routing' },
      { position: 2, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'mcp_t3-code_t3_thread_send', input: {} }) },
      { position: 3, type: 'dynamic_tool', text: '{\n  "toolName": "t3-code.t3_thread_send",\n  "input": {\n    "message": "truncated mid-string...' },
      { position: 4, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'Read', input: { Path: path.join(dir, 'docs/branch1/STUDIO-LEDGER.md') } }) },
      { position: 5, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'Read', input: { path: path.join(dir, 'docs/branch1/STUDIO-STATE.json') } }) },
      { position: 6, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'read_file', input: { Path: 'docs/branch1/state/delegator.md' } }) },
      { position: 7, type: 'assistant_message', text: 'Done' },
    ],
  }));
  assert.equal(runGuard(['check-delegator', '--activity-json', cleanJson], { root: dir, statePath }).status, 0);

  const badJson = path.join(dir, 'bad.json');
  fs.writeFileSync(badJson, JSON.stringify({
    items: [
      { position: 1, type: 'command_execution', text: 'node tools/pack.mjs' },
      { position: 2, type: 'file_change', text: 'docs/branch1/STUDIO-LEDGER.md' },
      { position: 3, type: 'subagent', title: 'leaf worker' },
      { position: 4, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'Read', input: { Path: 'engine/ink.js' } }) },
      { position: 5, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'read_file', input: { Path: '/tmp/contact-sheet.png' } }) },
      { position: 6, type: 'dynamic_tool', text: '{\n  "toolName": "t3-code.create_threads",\n  "input": {\n    "threads": [{"prompt": "truncated...' },
    ],
  }));
  const bad = runGuard(['check-delegator', '--activity-json', badJson], { root: dir, statePath });
  assert.equal(bad.status, 1);
  assert.equal(bad.json.violations.length, 6);
  assert.deepEqual(
    bad.json.violations.map((v) => v.code),
    [
      'DELEGATOR_SHELL_FORBIDDEN',
      'DELEGATOR_EDIT_FORBIDDEN',
      'DELEGATOR_DELEGATE_FORBIDDEN',
      'DELEGATOR_TOOL_FORBIDDEN',
      'DELEGATOR_TOOL_FORBIDDEN',
      'DELEGATOR_TOOL_FORBIDDEN',
    ],
  );
  assert.equal(bad.json.violations[5].toolName, 't3-code.create_threads');
});

test('check-orchestrator allows state file edits, blocks self-edits, respects --since/auditSincePosition, and gates pre-dispatch', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.threads.team1.auditSincePosition = 10;
  state.orchestratorPolicy = {
    selfEditAllowedPattern: 'docs/branch1/state/<team>.md',
    delegateRequiredFor: ['team1', 'team2', 'team3'],
    directUserDeliveryFor: ['team1', 'team2', 'team3', 'integration'],
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  fs.writeFileSync(path.join(dir, 'docs/branch1/STUDIO-LEDGER.md'), '# Ledger\n');

  const cleanOrchJson = path.join(dir, 'orch-clean.json');
  fs.writeFileSync(cleanOrchJson, JSON.stringify({
    items: [
      // Pre-rule self-edit at position <= auditSincePosition (10) is grandfathered
      { position: 8, type: 'file_change', text: path.join(dir, 'plugin-video/SKILL.md') },
      // Post-rule edits to own state file (both single-line abs path and multi-line diff text) are allowed
      { position: 12, type: 'file_change', text: path.join(dir, 'docs/branch1/state/team1.md') },
      { position: 13, type: 'file_change', text: 'docs/branch1/state/team1.md\n--- a/docs/branch1/state/team1.md\n+++ b/docs/branch1/state/team1.md\n' },
      { position: 14, type: 'dynamic_tool', text: JSON.stringify({ toolName: 'delegate_task', input: {} }) },
    ],
  }));
  const cleanRes = runGuard(['check-orchestrator', 'team1', '--activity-json', cleanOrchJson], { root: dir, statePath });
  assert.equal(cleanRes.status, 0);
  assert.equal(cleanRes.json.code, 'ORCHESTRATOR_CLEAN');
  assert.equal(cleanRes.json.sincePosition, 10);
  assert.equal(cleanRes.json.checkedItems, 3);

  // Overriding --since -1 catches the older position 8 violation
  const strictRes = runGuard(['check-orchestrator', 'team1', '--activity-json', cleanOrchJson, '--since', '-1'], { root: dir, statePath });
  assert.equal(strictRes.status, 1);
  assert.equal(strictRes.json.code, 'ORCHESTRATOR_ROLE_VIOLATION');
  assert.equal(strictRes.json.violations[0].code, 'ORCHESTRATOR_SELF_EDIT_FORBIDDEN');
  assert.equal(strictRes.json.violations[0].path, 'plugin-video/SKILL.md');

  const badOrchJson = path.join(dir, 'orch-bad.json');
  fs.writeFileSync(badOrchJson, JSON.stringify({
    items: [
      { position: 15, type: 'file_change', text: `${path.join(dir, 'plugin-video/SKILL.md')}\n--- old\n+++ new\n` },
    ],
  }));
  const badRes = runGuard(['check-orchestrator', 'team1', '--activity-json', badOrchJson], { root: dir, statePath });
  assert.equal(badRes.status, 1);
  assert.equal(badRes.json.code, 'ORCHESTRATOR_ROLE_VIOLATION');
  assert.equal(badRes.json.violations.length, 1);
  assert.equal(badRes.json.violations[0].code, 'ORCHESTRATOR_SELF_EDIT_FORBIDDEN');
  assert.equal(badRes.json.violations[0].allowedPath, 'docs/branch1/state/team1.md');

  // pre-dispatch enforces check-orchestrator when --orchestrator-activity-json is provided
  const preClean = runGuard(['pre-dispatch', 'team1', '--orchestrator-activity-json', cleanOrchJson], { root: dir, statePath });
  assert.equal(preClean.status, 0);
  assert.equal(preClean.json.code, 'ALLOW');
  assert.equal(preClean.json.checks.orchestrator.code, 'ORCHESTRATOR_CLEAN');

  const preBad = runGuard(['pre-dispatch', 'team1', '--orchestrator-activity-json', badOrchJson], { root: dir, statePath });
  assert.equal(preBad.status, 1);
  assert.equal(preBad.json.code, 'BLOCK');
  assert.ok(preBad.json.failures.includes('ORCHESTRATOR_ROLE_VIOLATION'));
});

test('rotate-payload enforces <=60-line state file limit and injects delegate-first, Rule #3, and computeBudget prompts', () => {
  const { dir, statePath } = makeFixture();
  const stateFile = path.join(dir, 'docs/branch1/state/team1.md');
  fs.writeFileSync(stateFile, Array.from({ length: 40 }, (_, i) => `row ${i + 1}`).join('\n') + '\n');
  const ok = runGuard(['rotate-payload', 'team1'], { root: dir, statePath });
  assert.equal(ok.status, 0);
  assert.match(ok.json.prompt, /STUDIO-LEDGER\.md/);
  assert.match(ok.json.prompt, /Delegate-first/);
  assert.match(ok.json.prompt, /workerRouting/);
  assert.match(ok.json.prompt, /create_threads/);
  assert.match(ok.json.prompt, /INKPRESS_MAX_BROWSERS=3/);
  assert.match(ok.json.prompt, /Standing Plugin Optimal-Writing Standard/);
  assert.match(ok.json.prompt, /zero quality\/signal loss/);
  assert.match(ok.json.prompt, /Independent Review Team/);
  assert.match(ok.json.prompt, /maxMidRounds: 2/);

  const integFile = path.join(dir, 'docs/branch1/state/integration.md');
  fs.writeFileSync(integFile, '# Integration\n');
  const integOk = runGuard(['rotate-payload', 'integration'], { root: dir, statePath });
  assert.equal(integOk.status, 0);
  assert.match(integOk.json.prompt, /Gate A/);
  assert.match(integOk.json.prompt, /gemini-4-hydrogen/);
  assert.match(integOk.json.prompt, /computeBudget/);
  assert.match(integOk.json.prompt, /check-orchestrator/);
  assert.match(integOk.json.prompt, /Standing Plugin Optimal-Writing Standard/);
  assert.match(integOk.json.prompt, /Review Orchestrator/);

  fs.writeFileSync(stateFile, Array.from({ length: 61 }, (_, i) => `row ${i + 1}`).join('\n') + '\n');
  const fail = runGuard(['rotate-payload', 'team1'], { root: dir, statePath });
  assert.equal(fail.status, 1);
  assert.equal(fail.json.code, 'STATE_FILE_TOO_LONG');
});

test('check-review enforces hard maxMidRounds=2 ceiling, strict flags, verdict gates, and Sprint 4 all-teams approval', () => {
  const { dir, statePath } = makeFixture();
  assert.equal(runGuard(['check-review', 'integration', '--tier', 'eco', '--verdict', 'APPROVE'], { root: dir, statePath }).status, 0);
  assert.equal(runGuard(['check-review', 'team2', '--tier', 'mid', '--mid-rounds', '1', '--verdict', 'APPROVE'], { root: dir, statePath }).status, 0);
  assert.equal(runGuard(['check-review', 'team2', '--tier', 'mid', '--mid-rounds', '2', '--verdict', 'APPROVE'], { root: dir, statePath }).status, 0);
  assert.equal(runGuard(['check-review', 'team1', '--tier', 'eco', '--precheck'], { root: dir, statePath }).status, 0);

  // Hard ceiling: callers cannot raise or disable maxMidRounds via CLI or state
  const raiseCap = runGuard(['check-review', 'team2', '--tier', 'mid', '--mid-rounds', '3', '--max-mid-rounds', '5', '--verdict', 'APPROVE'], { root: dir, statePath });
  assert.equal(raiseCap.status, 1);
  assert.equal(raiseCap.json.code, 'INVALID_POLICY');

  const nanCap = runGuard(['check-review', 'team2', '--tier', 'mid', '--mid-rounds', '99', '--max-mid-rounds', 'abc', '--verdict', 'APPROVE'], { root: dir, statePath });
  assert.equal(nanCap.status, 1);
  assert.equal(nanCap.json.code, 'INVALID_POLICY');

  // Missing or bare value flags fail closed
  const missingVerdict = runGuard(['check-review', 'team1', '--tier', 'eco'], { root: dir, statePath });
  assert.equal(missingVerdict.status, 1);
  assert.equal(missingVerdict.json.code, 'VERDICT_MISSING');

  const bareVerdict = runGuard(['check-review', 'team1', '--tier', 'eco', '--verdict'], { root: dir, statePath });
  assert.equal(bareVerdict.status, 1);
  assert.equal(bareVerdict.json.code, 'USAGE_ERROR');

  const fracMid = runGuard(['check-review', 'team2', '--tier', 'mid', '--mid-rounds', '0.5', '--verdict', 'APPROVE'], { root: dir, statePath });
  assert.equal(fracMid.status, 1);
  assert.equal(fracMid.json.code, 'USAGE_ERROR');

  const midExceeded = runGuard(['check-review', 'team2', '--tier', 'mid', '--mid-rounds', '3', '--verdict', 'APPROVE'], { root: dir, statePath });
  assert.equal(midExceeded.status, 1);
  assert.equal(midExceeded.json.code, 'MID_ROUNDS_EXCEEDED');

  const reqChanges = runGuard(['check-review', 'team1', '--tier', 'eco', '--verdict', 'REQUEST_CHANGES'], { root: dir, statePath });
  assert.equal(reqChanges.status, 1);
  assert.equal(reqChanges.json.code, 'REVIEW_REQUEST_CHANGES');

  // Sprint 4 aggregate check rejects malformed midRounds/tier, truncated mandatoryFor, and incomplete teams
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.independentReview = {
    mandatoryFor: ['team1'], // truncated; guard must still enforce all 4 canonical teams
    maxMidRounds: 2,
    sprint4Reviews: {
      team1: { tier: 'mid', midRounds: 'not-a-number', verdict: 'APPROVE' },
      team2: { tier: 'bogus', midRounds: 0, verdict: 'APPROVE' },
      team3: { tier: 'eco', midRounds: 0, verdict: 'APPROVE' },
      integration: null,
    },
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const incomplete = runGuard(['check-review', '--sprint4'], { root: dir, statePath });
  assert.equal(incomplete.status, 1);
  assert.equal(incomplete.json.code, 'REVIEWS_INCOMPLETE');
  assert.deepEqual(incomplete.json.missing, ['integration']);
  assert.ok(incomplete.json.violations.some((v) => v.team === 'team1' && v.code === 'INVALID_MID_ROUNDS'));
  assert.ok(incomplete.json.violations.some((v) => v.team === 'team2' && v.code === 'INVALID_REVIEW_TIER'));

  state.independentReview.sprint4Reviews = {
    team1: { tier: 'mid', midRounds: 1, verdict: 'APPROVE' },
    team2: { tier: 'mid', midRounds: 2, verdict: 'APPROVE' },
    team3: { tier: 'eco', midRounds: 0, verdict: 'APPROVE' },
    integration: { tier: 'eco', midRounds: 0, verdict: 'APPROVE' },
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const allOk = runGuard(['check-review', '--sprint4'], { root: dir, statePath });
  assert.equal(allOk.status, 0);
  assert.equal(allOk.json.code, 'ALL_REVIEWS_APPROVED');
});

test('status and pre-dispatch subtract rotatedAtItemCount/rotatedAtRunCount baselines after freshContext rotation', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.threads.team1.rotatedAtItemCount = 86;
  state.threads.team1.rotatedAtRunCount = 7;
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  fs.writeFileSync(path.join(dir, 'docs/branch1/STUDIO-LEDGER.md'), '# Ledger\n');

  const threadsJson = path.join(dir, 'threads.json');
  fs.writeFileSync(threadsJson, JSON.stringify({
    threads: [
      { threadId: 'thread:del-v2', status: 'completed', itemCount: 10, runCount: 2 },
      { threadId: 'thread:t1', status: 'waiting', itemCount: 95, runCount: 8 },
      { threadId: 'thread:t2', status: 'waiting', itemCount: 20, runCount: 3 },
      { threadId: 'thread:t3', status: 'waiting', itemCount: 20, runCount: 3 },
      { threadId: 'thread:integ', status: 'running', itemCount: 20, runCount: 3 },
    ],
  }));

  const st = runGuard(['status', '--threads-json', threadsJson], { root: dir, statePath });
  assert.equal(st.status, 0);
  const t1 = st.json.threads.find((t) => t.role === 'team1');
  assert.equal(t1.state, 'OK');
  assert.equal(t1.itemCount, 9);
  assert.equal(t1.runCount, 1);

  const pre = runGuard(['pre-dispatch', 'team1', '--threads-json', threadsJson], { root: dir, statePath });
  assert.equal(pre.status, 0);
  assert.equal(pre.json.code, 'ALLOW');
});

test('validatePackedSkillLinks ignores external URLs, checks nested docs & #anchors, and blocks dist escapes', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-pack-links-'));
  const dist = path.join(root, 'dist');
  fs.mkdirSync(path.join(dist, 'skills', 'ink-video'), { recursive: true });
  fs.mkdirSync(path.join(dist, 'skills', 'ink-motion', 'lesson'), { recursive: true });
  fs.mkdirSync(path.join(dist, 'skills', 'ink', '_kit', 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'OUTSIDE.md'), '# outside dist\n');
  fs.writeFileSync(path.join(dist, 'skills', 'ink-motion', 'SKILL.md'), '# Motion\n');
  fs.writeFileSync(path.join(dist, 'skills', 'ink', '_kit', 'docs', 'INTERNAL.md'), 'See plugin-video/SKILL.md\n');
  fs.writeFileSync(path.join(dist, 'skills', 'ink-video', 'SKILL.md'), [
    'Valid external URL: https://example.org/plugin-video/SKILL.md',
    'Valid sibling: [Motion](../ink-motion/SKILL.md#section)',
    'Broken anchor link: [Missing](missing.md#top)',
    'Escaping link: [Escape](../../../OUTSIDE.md)',
  ].join('\n'));
  fs.writeFileSync(path.join(dist, 'skills', 'ink-motion', 'lesson', 'README.md'), 'Nested leak: `plugin-audio/SKILL.md`\n');

  const broken = validatePackedSkillLinks(dist);
  assert.equal(broken.some((m) => m.includes('example.org')), false, 'must not flag external https URLs');
  assert.equal(broken.some((m) => m.includes('INTERNAL.md')), false, 'must skip _kit internals');
  assert.equal(broken.some((m) => m.includes('missing.md#top')), true, 'must flag broken #anchor markdown link');
  assert.equal(broken.some((m) => m.includes('escapes dist root') && m.includes('OUTSIDE.md')), true, 'must flag links escaping dist root');
  assert.equal(broken.some((m) => m.includes('lesson/README.md') && m.includes('plugin-audio/SKILL.md')), true, 'must scan nested skill docs');
  assert.equal(broken.length, 3, JSON.stringify(broken));
});

test('buildSharedHead memoization does not collide null fontFamilies with literal ["*"]', () => {
  const allFonts = buildSharedHead({ looks: ['custom'], includeTypeCss: false });
  const starFont = buildSharedHead({ looks: ['custom'], fontFamilies: ['*'], includeTypeCss: false });
  assert.ok(allFonts.fontsCss.length > 10_000, 'all-fonts CSS should include font faces');
  assert.ok(starFont.fontsCss.length < allFonts.fontsCss.length, 'literal ["*"] must not collide with null sentinel');
});
