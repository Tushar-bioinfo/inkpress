import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
  assert.match(ok.json.prompt, /antigravity\/gemini-pro-orchestrator-neon \(high\) as dedicated Debugger/);
  assert.doesNotMatch(ok.json.prompt, /codex\/gpt-6\.2-sol \(high\) as dedicated Debugger/);
  assert.match(ok.json.prompt, /L1 fresh antigravity\/gemini-pro-orchestrator-neon \(high\) code review \(reviewerThreadId != authorThreadId\)/);
  assert.doesNotMatch(ok.json.prompt, /L1 fresh codex\/gpt-6\.2-sol \(high\) code review/);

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
  assert.match(integOk.json.prompt, /antigravity\/gemini-pro-orchestrator-neon \(high\) as dedicated Debugger/);
  assert.doesNotMatch(integOk.json.prompt, /codex\/gpt-6\.2-sol \(high\) as dedicated Debugger/);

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
  assert.equal(allOk.json.sprint, 4);

  // Sprint 5 & activeSprint support
  state.independentReview.activeSprint = 5;
  state.independentReview.sprint5Reviews = {
    team1: null,
    team2: { tier: 'mid', midRounds: 1, verdict: 'APPROVE' },
    team3: { tier: 'eco', midRounds: 0, verdict: 'APPROVE' },
    integration: null,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const s5Incomplete = runGuard(['check-review', 'all'], { root: dir, statePath });
  assert.equal(s5Incomplete.status, 1);
  assert.equal(s5Incomplete.json.code, 'REVIEWS_INCOMPLETE');
  assert.equal(s5Incomplete.json.sprint, 5);
  assert.deepEqual(s5Incomplete.json.missing, ['team1', 'integration']);

  const badSprint = runGuard(['check-review', '--sprint', 'zero'], { root: dir, statePath });
  assert.equal(badSprint.status, 1);
  assert.equal(badSprint.json.code, 'USAGE_ERROR');

  state.independentReview.sprint5Reviews.team1 = { tier: 'mid', midRounds: 1, verdict: 'APPROVE' };
  state.independentReview.sprint5Reviews.integration = { tier: 'eco', midRounds: 0, verdict: 'APPROVE' };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const s5Ok = runGuard(['check-review', '--sprint5'], { root: dir, statePath });
  assert.equal(s5Ok.status, 0);
  assert.equal(s5Ok.json.code, 'ALL_REVIEWS_APPROVED');
  assert.equal(s5Ok.json.sprint, 5);
  const s5Flag = runGuard(['check-review', '--sprint', '5'], { root: dir, statePath });
  assert.equal(s5Flag.status, 0);
  assert.equal(s5Flag.json.reviewKey, 'sprint5Reviews');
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


test('check-north-star verifies NORTH-STAR SHA, append-only DECISIONS prefix, and retired terms', () => {
  const { dir, statePath } = makeFixture();
  fs.mkdirSync(path.join(dir, '.studio'), { recursive: true });
  const nsContent = '# North Star\nWarm hand-drawn teaching.\n';
  const decContent = '# Decisions\n- Decision 1\n';
  fs.writeFileSync(path.join(dir, '.studio/NORTH-STAR.md'), nsContent);
  fs.writeFileSync(path.join(dir, '.studio/DECISIONS.md'), decContent);
  fs.writeFileSync(path.join(dir, 'docs/branch1/STUDIO-LEDGER.md'), '# Ledger\nClean text.\n');

  const nsSha = crypto.createHash('sha256').update(Buffer.from(nsContent)).digest('hex');
  const decBuf = Buffer.from(decContent);
  const decPrefixSha = crypto.createHash('sha256').update(decBuf).digest('hex');
  fs.writeFileSync(path.join(dir, '.studio/manifest.json'), JSON.stringify({
    northStarPath: '.studio/NORTH-STAR.md',
    decisionsPath: '.studio/DECISIONS.md',
    northStarSha256: nsSha,
    decisionsBaselineBytes: decBuf.length,
    decisionsPrefixSha256: decPrefixSha,
    docs: {
      ceilings: [
        { path: '.studio/NORTH-STAR.md', maxLines: 80, maxBytes: 6000, required: true },
        { path: 'docs/branch1/STUDIO-LEDGER.md', maxLines: 120, maxBytes: 20000, required: true },
      ],
      retiredTerms: ['F4-C', 'scale: 1.08'],
    },
  }, null, 2));

  // Appending to DECISIONS.md stays valid
  fs.appendFileSync(path.join(dir, '.studio/DECISIONS.md'), '- Decision 2\n');
  const ok = runGuard(['check-north-star'], { root: dir, statePath });
  assert.equal(ok.status, 0);
  assert.equal(ok.json.code, 'NORTH_STAR_OK');
  assert.equal(ok.json.sha256, nsSha);

  // Tampering with NORTH-STAR fails
  fs.writeFileSync(path.join(dir, '.studio/NORTH-STAR.md'), `${nsContent}Drift\n`);
  const drifted = runGuard(['check-north-star'], { root: dir, statePath });
  assert.equal(drifted.status, 1);
  assert.ok(drifted.json.errors.some((e) => e.code === 'NORTH_STAR_SHA_MISMATCH'));
  fs.writeFileSync(path.join(dir, '.studio/NORTH-STAR.md'), nsContent);

  // Modifying baseline prefix of DECISIONS fails
  fs.writeFileSync(path.join(dir, '.studio/DECISIONS.md'), '# Decisions\n- Rewritten\n- Decision 2\n');
  const tamperedDec = runGuard(['check-north-star'], { root: dir, statePath });
  assert.equal(tamperedDec.status, 1);
  assert.ok(tamperedDec.json.errors.some((e) => e.code === 'DECISIONS_HISTORY_TAMPERED'));
  fs.writeFileSync(path.join(dir, '.studio/DECISIONS.md'), `${decContent}- Decision 2\n`);

  // Retired term in ledger fails
  fs.writeFileSync(path.join(dir, 'docs/branch1/STUDIO-LEDGER.md'), '# Ledger\nUse F4-C zoom.\n');
  const retired = runGuard(['check-north-star'], { root: dir, statePath });
  assert.equal(retired.status, 1);
  assert.ok(retired.json.errors.some((e) => e.code === 'RETIRED_TERM_FOUND' && e.term === 'F4-C'));
});

test('check-brief enforces North Star SHA, <=8 write files, DONE/VERIFY, scope, and non-overlapping file leases', () => {
  const { dir, statePath } = makeFixture();
  const leaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-studio-leases-'));
  fs.mkdirSync(path.join(dir, '.studio'), { recursive: true });
  const nsContent = '# North Star\n';
  const nsSha = crypto.createHash('sha256').update(Buffer.from(nsContent)).digest('hex');
  fs.writeFileSync(path.join(dir, '.studio/NORTH-STAR.md'), nsContent);
  fs.writeFileSync(path.join(dir, '.studio/DECISIONS.md'), '# Decisions\n');
  fs.writeFileSync(path.join(dir, '.studio/manifest.json'), JSON.stringify({
    northStarPath: '.studio/NORTH-STAR.md',
    decisionsPath: '.studio/DECISIONS.md',
    northStarSha256: nsSha,
  }, null, 2));

  const goodBrief = path.join(dir, 'brief-ok.md');
  fs.writeFileSync(goodBrief, [
    `NORTH STAR sha256=${nsSha}`,
    'WRITES: engine/cue.js, engine/video-stage.js',
    'DONE: shot verbs and pointPauseSec implemented',
    'VERIFY: node --test test/video-stage.test.mjs',
  ].join('\n'));

  const ok = runGuard(['check-brief', 'team2', '--brief', goodBrief, '--worker', 'w-p0', '--lease-dir', leaseDir], { root: dir, statePath });
  assert.equal(ok.status, 0);
  assert.equal(ok.json.code, 'BRIEF_OK');
  assert.deepEqual(ok.json.writes, ['engine/cue.js', 'engine/video-stage.js']);

  // Conflicting second worker leasing engine/video-stage.js is blocked
  const conflictBrief = path.join(dir, 'brief-conflict.md');
  fs.writeFileSync(conflictBrief, [
    `NORTH STAR sha256=${nsSha}`,
    'WRITES: engine/video-stage.js, engine/riso.js',
    'DONE: overlap test',
    'VERIFY: node --test test/video-stage.test.mjs',
  ].join('\n'));
  const conflict = runGuard(['check-brief', 'team2', '--brief', conflictBrief, '--worker', 'w-w1', '--lease-dir', leaseDir], { root: dir, statePath });
  assert.equal(conflict.status, 1);
  assert.ok(conflict.json.failures.includes('FILE_LEASE_CONFLICT'));

  // Releasing w-p0 unblocks w-w1
  const rel = runGuard(['release-lease', 'w-p0', '--lease-dir', leaseDir], { root: dir, statePath });
  assert.equal(rel.status, 0);
  assert.equal(rel.json.code, 'LEASE_RELEASED');
  const afterRel = runGuard(['check-brief', 'team2', '--brief', conflictBrief, '--worker', 'w-w1', '--lease-dir', leaseDir], { root: dir, statePath });
  assert.equal(afterRel.status, 0);

  // Mega-worker (>8 files) and missing North Star SHA / VERIFY are rejected
  const badBrief = path.join(dir, 'brief-bad.md');
  fs.writeFileSync(badBrief, [
    'WRITES: engine/a.js, engine/b.js, engine/c.js, engine/d.js, engine/e.js, engine/f.js, engine/g.js, engine/h.js, engine/i.js',
    'DONE: too many files',
  ].join('\n'));
  const bad = runGuard(['check-brief', 'team2', '--brief', badBrief], { root: dir, statePath });
  assert.equal(bad.status, 1);
  assert.ok(bad.json.failures.includes('BRIEF_NORTH_STAR_MISSING'));
  assert.ok(bad.json.failures.includes('BRIEF_MISSING_VERIFY'));
  assert.ok(bad.json.failures.includes('BRIEF_TOO_MANY_FILES'));
});

test('check-review enforces 4-tier ladder (L1/L2/L3), SHA-bound strict mode, perceptualChecked on visuals, and Sprint 5+ aggregate rules', () => {
  const { dir, statePath } = makeFixture();
  const evidenceFile = path.join(dir, 'review-packet.md');
  fs.writeFileSync(evidenceFile, '# Review Findings\n0 critical, 0 major.\n');
  const emptyEvidence = path.join(dir, 'empty.md');
  fs.writeFileSync(emptyEvidence, '   \n');

  // Strict mode blocks bare APPROVE
  const bareStrict = runGuard(['check-review', 'team1', '--tier', 'l1', '--verdict', 'APPROVE', '--strict'], { root: dir, statePath });
  assert.equal(bareStrict.status, 1);
  assert.equal(bareStrict.json.code, 'HEAD_SHA_MISSING');

  // Valid L1 Neon review with matching SHA, fresh reviewer != author, non-empty evidence
  const l1Ok = runGuard([
    'check-review', 'team1', '--tier', 'l1', '--verdict', 'APPROVE', '--strict',
    '--head-sha', 'abc1234', '--expected-sha', 'abc1234567890abcdef1234567890abcdef12345',
    '--reviewer-thread', 'thread:rev-sol-1', '--author-thread', 'thread:author-1',
    '--evidence', evidenceFile,
  ], { root: dir, statePath });
  assert.equal(l1Ok.status, 0);
  assert.equal(l1Ok.json.tierLevel, 1);

  // Reviewer == author fails closed
  const selfRev = runGuard([
    'check-review', 'team1', '--tier', 'l1', '--verdict', 'APPROVE', '--strict',
    '--head-sha', 'abc1234', '--expected-sha', 'abc1234',
    '--reviewer-thread', 'thread:same', '--author-thread', 'thread:same',
    '--evidence', evidenceFile,
  ], { root: dir, statePath });
  assert.equal(selfRev.status, 1);
  assert.equal(selfRev.json.code, 'REVIEWER_IS_AUTHOR');

  // Visual milestone requires L2+ and --perceptual-checked
  const visLow = runGuard([
    'check-review', 'team2', '--tier', 'l1', '--verdict', 'APPROVE', '--strict',
    '--head-sha', 'abc1234', '--expected-sha', 'abc1234',
    '--reviewer-thread', 'thread:rev-1', '--evidence', evidenceFile, '--visual',
  ], { root: dir, statePath });
  assert.equal(visLow.status, 1);
  assert.equal(visLow.json.code, 'REVIEW_TIER_TOO_LOW');

  const visNoPerceptual = runGuard([
    'check-review', 'team2', '--tier', 'l2', '--verdict', 'APPROVE', '--strict',
    '--head-sha', 'abc1234', '--expected-sha', 'abc1234',
    '--reviewer-thread', 'thread:rev-opus', '--evidence', evidenceFile, '--visual',
  ], { root: dir, statePath });
  assert.equal(visNoPerceptual.status, 1);
  assert.equal(visNoPerceptual.json.code, 'PERCEPTUAL_CHECK_REQUIRED');

  const visOk = runGuard([
    'check-review', 'team2', '--tier', 'l2', '--verdict', 'APPROVE', '--strict',
    '--head-sha', 'abc1234', '--expected-sha', 'abc1234',
    '--reviewer-thread', 'thread:rev-opus', '--evidence', evidenceFile, '--visual', '--perceptual-checked',
  ], { root: dir, statePath });
  assert.equal(visOk.status, 0);
  assert.equal(visOk.json.perceptualChecked, true);

  // Empty evidence file fails closed
  const emptyEv = runGuard([
    'check-review', 'team1', '--tier', 'l1', '--verdict', 'APPROVE', '--strict',
    '--head-sha', 'abc1234', '--expected-sha', 'abc1234',
    '--reviewer-thread', 'thread:rev-1', '--evidence', emptyEvidence,
  ], { root: dir, statePath });
  assert.equal(emptyEv.status, 1);
  assert.equal(emptyEv.json.code, 'EVIDENCE_EMPTY');

  // Sprint 5+ aggregate SHA-binding enforces gitHeadSha, reviewerThreadId, evidencePath, and perceptualChecked for visual teams
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.independentReview = {
    mandatoryFor: ['team1', 'team2', 'team3', 'integration'],
    requireShaBinding: true,
    shaBindingFromSprint: 5,
    requirePerceptualFor: ['team2', 'integration'],
    maxMidRounds: 2,
    activeSprint: 5,
    sprint5Reviews: {
      team1: { tier: 'l1', midRounds: 0, verdict: 'APPROVE', gitHeadSha: 'abc1234', reviewerThreadId: 'thread:r1', evidencePath: '/tmp/r1.md' },
      team2: { tier: 'l2', midRounds: 0, verdict: 'APPROVE', gitHeadSha: 'abc1234', reviewerThreadId: 'thread:r2', evidencePath: '/tmp/r2.md', perceptualChecked: false },
      team3: { tier: 'eco', midRounds: 0, verdict: 'APPROVE' },
      integration: { tier: 'l3', midRounds: 1, verdict: 'APPROVE', gitHeadSha: 'abc1234', reviewerThreadId: 'thread:r4', evidencePath: '/tmp/r4.md', perceptualChecked: true },
    },
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const aggFail = runGuard(['check-review', '--sprint5'], { root: dir, statePath });
  assert.equal(aggFail.status, 1);
  assert.ok(aggFail.json.violations.some((v) => v.team === 'team2' && v.code === 'PERCEPTUAL_CHECK_REQUIRED'));
  assert.ok(aggFail.json.violations.some((v) => v.team === 'team3' && v.code === 'HEAD_SHA_MISSING'));

  state.independentReview.sprint5Reviews.team2.perceptualChecked = true;
  state.independentReview.sprint5Reviews.team3 = {
    tier: 'eco', midRounds: 0, verdict: 'APPROVE', gitHeadSha: 'abc1234', reviewerThreadId: 'thread:r3', evidencePath: '/tmp/r3.md',
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const aggOk = runGuard(['check-review', '--sprint5'], { root: dir, statePath });
  assert.equal(aggOk.status, 0);
  assert.equal(aggOk.json.shaBindingEnforced, true);
});

test('check-orchestrator audits integration governance writes and flags direct test/pack loops', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.orchestratorPolicy = {
    selfEditAllowedPattern: 'docs/branch1/state/<team>.md',
    selfEditAllowedByTeam: {
      integration: [
        'docs/branch1/STUDIO-LEDGER.md',
        'docs/branch1/STUDIO-STATE.json',
        'docs/branch1/state/integration.md',
        'docs/branch1/state/delegator.md',
        '.studio/DECISIONS.md',
      ],
    },
    delegateRequiredFor: ['team1', 'team2', 'team3', 'integration'],
    forbidDirectTestLoops: true,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  const cleanJson = path.join(dir, 'integ-clean.json');
  fs.writeFileSync(cleanJson, JSON.stringify({
    items: [
      { position: 1, type: 'file_change', text: 'docs/branch1/STUDIO-LEDGER.md' },
      { position: 2, type: 'file_change', text: '.studio/DECISIONS.md' },
      { position: 3, type: 'command_execution', text: 'node tools/studio-guard.mjs status' },
      { position: 4, type: 'command_execution', text: 'git status --short' },
    ],
  }));
  const ok = runGuard(['check-orchestrator', 'integration', '--activity-json', cleanJson], { root: dir, statePath });
  assert.equal(ok.status, 0);

  const badJson = path.join(dir, 'integ-bad.json');
  fs.writeFileSync(badJson, JSON.stringify({
    items: [
      { position: 1, type: 'file_change', text: 'cli/main.mjs' },
      { position: 2, type: 'command_execution', text: 'node --test test/studio-guard.test.mjs' },
      { position: 3, type: 'command_execution', text: 'node tools/pack.mjs --strict-links' },
    ],
  }));
  const bad = runGuard(['check-orchestrator', 'integration', '--activity-json', badJson], { root: dir, statePath });
  assert.equal(bad.status, 1);
  assert.deepEqual(
    bad.json.violations.map((v) => v.code),
    ['ORCHESTRATOR_SELF_EDIT_FORBIDDEN', 'ORCHESTRATOR_SHELL_FORBIDDEN', 'ORCHESTRATOR_SHELL_FORBIDDEN'],
  );
});

test('check-orchestrator allows leaseDir file_change briefs and blocks repo/external/traversal edits', () => {
  const { dir, statePath } = makeFixture();
  const customLeaseDir = path.join(os.tmpdir(), 'ink-custom-lease-dir-test');
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.intentLock = { leaseDir: '/tmp/inkpress-studio-guard' };
  state.orchestratorPolicy = {
    selfEditAllowedPattern: 'docs/branch1/state/<team>.md',
    delegateRequiredFor: ['team1', 'team2', 'team3', 'integration'],
    forbidDirectTestLoops: true,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  const allowJson = path.join(dir, 'orch-lease-allow.json');
  fs.writeFileSync(allowJson, JSON.stringify({
    items: [
      { position: 1, type: 'file_change', text: '/tmp/inkpress-studio-guard/brief-x.md' },
      { position: 2, type: 'file_change', text: '/tmp/inkpress-studio-guard/brief-y.md\n--- /dev/null\n+++ /tmp/inkpress-studio-guard/brief-y.md\n@@ -0,0 +1 @@\n+VERIFY: node --test\n' },
      { position: 3, type: 'file_change', text: '/tmp/inkpress-studio-guard/sub/brief-z.md' },
    ],
  }));
  const allowRes = runGuard(['check-orchestrator', 'team3', '--activity-json', allowJson], { root: dir, statePath });
  assert.equal(allowRes.status, 0);
  assert.equal(allowRes.json.code, 'ORCHESTRATOR_CLEAN');

  // Custom state.intentLock.leaseDir is respected
  state.intentLock.leaseDir = customLeaseDir;
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  const customAllowJson = path.join(dir, 'orch-custom-lease-allow.json');
  fs.writeFileSync(customAllowJson, JSON.stringify({
    items: [
      { position: 1, type: 'file_change', text: path.join(customLeaseDir, 'brief-custom.md') },
    ],
  }));
  assert.equal(runGuard(['check-orchestrator', 'team3', '--activity-json', customAllowJson], { root: dir, statePath }).status, 0);

  // Restore default leaseDir and assert all forbidden edits still fail
  state.intentLock.leaseDir = '/tmp/inkpress-studio-guard';
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  const forbiddenPaths = [
    'cli/video.mjs',
    path.join(dir, 'cli/video.mjs'),
    '/tmp/other/file.md',
    '/etc/hosts',
    '/tmp/inkpress-studio-guard/../evil.md',
    '/tmp/inkpress-studio-guard/sub/../../evil.md',
    '/tmp/inkpress-studio-guard-evil/brief.md',
    '/tmp/inkpress-studio-guard',
  ];
  for (const [idx, target] of forbiddenPaths.entries()) {
    const badJson = path.join(dir, `orch-lease-bad-${idx}.json`);
    fs.writeFileSync(badJson, JSON.stringify({
      items: [{ position: idx + 1, type: 'file_change', text: target }],
    }));
    const res = runGuard(['check-orchestrator', 'team3', '--activity-json', badJson], { root: dir, statePath });
    assert.equal(res.status, 1, `expected block for file_change: ${target}`);
    assert.equal(res.json.violations[0].code, 'ORCHESTRATOR_SELF_EDIT_FORBIDDEN');
  }
});

test('check-orchestrator allows stdout logs, read-only inspection, chained studio-guard, ACP calls, and pure leaseDir heredocs', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.intentLock = { leaseDir: '/tmp/inkpress-studio-guard' };
  state.orchestratorPolicy = {
    selfEditAllowedPattern: 'docs/branch1/state/<team>.md',
    delegateRequiredFor: ['team1', 'team2', 'team3', 'integration'],
    forbidDirectTestLoops: true,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  const cleanCmds = [
    '$ pwd\nCreated At: 2026-11-27T15:00:00Z\nCompleted At: 2026-11-27T15:00:01Z\n',
    '$ pwd\nCreated At: 2026-11-27T15:00:00Z\nCompleted At: 2026-11-27T15:00:01Z\nLog:\nworking',
    '$ grep -n "shot" cli/video-lint.mjs\nCreated At: 2026-11-27T15:00:00Z\nCompleted At: 2026-11-27T15:00:01Z\nCommand exited with code 0.\n\nCommand output:\n12:shot check\n',
    '$ git status --short\nCreated At: 2026-11-27T15:00:00Z\nCommand exited with code 0.\n\nCommand output:\n M cli/video.mjs\n M tools/pack.mjs\n M node --test\n',
    '$ git status --short\n[Earlier output truncated]\n M cli/video.mjs\n M tools/lint.mjs\n',
    '$ rg -n "ink video" cli/video.mjs cli/video-lint.mjs tools/lint.mjs',
    '$ ls -la cli/video.mjs cli/video-lint.mjs tools/lint.mjs && head -n 5 cli/video.mjs && tail -n 5 cli/video-lint.mjs | wc -l && stat cli/video.mjs && file cli/video.mjs',
    '$ git -C . diff --name-only cli/video.mjs && git --no-pager log -n 3 cli/video-lint.mjs && git rev-parse HEAD && git show HEAD:tools/lint.mjs',
    '$ git branch --show-current && git ls-files tools/studio-guard.mjs',
    '$ git diff -U3 --cached -- cli/video.mjs && git log --oneline -n2 && git status --porcelain=v1',
    '$ rg --glob="*.mjs" -e "some pattern" -m 5 --hidden .',
    'pwd &&\npwd',
    'pwd ||\n# check again\npwd',
    'pwd |\nwc -l',
    '$ pwd && date && free -m && nproc && cat docs/branch1/STUDIO-LEDGER.md',
    '$ node tools/studio-guard.mjs check-north-star && ls -la',
    '$ node tools/studio-guard.mjs status && node tools/studio-guard.mjs check-brief /tmp/inkpress-studio-guard/brief-x.md',
    '$ (node tools/studio-guard.mjs check-orchestrator team3; true)\nCommand exited with code 0.\n\nCommand output:\n{"ok":false,"detail":"cli/video.mjs"}\n',
    '$ node tools/studio-guard.mjs check-north-star && echo "---LEASES---" && ls -la /tmp/inkpress-studio-guard/',
    '/usr/bin/git status --short && /bin/ls',
    `${process.execPath} tools/studio-guard.mjs check-ledger`,
    'node tools/studio-guard.mjs snapshot team1 --snapshot-dir=/tmp/inkpress-studio-guard/snapshots',
    'node tools/studio-guard.mjs snapshot team1 --lease-dir /tmp/inkpress-studio-guard',
    '$ ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call orchestrator_capabilities \'{}\'',
    [
      'ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call delegate_task - <<\'EOF\'',
      '{"task":"Run node --test and avoid sh -c in worker output."}',
      'EOF',
    ].join('\n'),
    [
      '$ mkdir -p /tmp/inkpress-studio-guard',
      "cat <<'EOF' > /tmp/inkpress-studio-guard/brief-x.md",
      'NORTH STAR sha256=deeddcb6c0195bb5aa1dd124f8db6bdf88dc9d55f7c5ff98cab6d2ea842fbbd7',
      'WRITES: cli/video.mjs',
      'DONE: implemented',
      'VERIFY: node --test --test-concurrency=6 test/video-cli.test.mjs',
      'Run ink video lint before handoff.',
      'EOF',
    ].join('\n'),
    [
      "cat > /tmp/inkpress-studio-guard/brief-order.md <<'EOF'",
      'VERIFY: node --test test/studio-guard.test.mjs',
      'EOF',
    ].join('\n'),
  ];

  const cleanJson = path.join(dir, 'orch-cmd-allow.json');
  fs.writeFileSync(cleanJson, JSON.stringify({
    items: cleanCmds.map((text, idx) => ({ position: idx + 1, type: 'command_execution', text })),
  }));
  const res = runGuard(['check-orchestrator', 'team3', '--activity-json', cleanJson], { root: dir, statePath });
  assert.equal(res.status, 0, JSON.stringify(res.json));
  assert.equal(res.json.code, 'ORCHESTRATOR_CLEAN');
  assert.equal(res.json.checkedItems, cleanCmds.length);
});

test('check-orchestrator enforces realpath symlink containment for file_change and cat/tee heredocs, and custom leaseDir tee', () => {
  const { dir, statePath } = makeFixture();
  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-symlink-lease-'));
  const realLeaseDir = path.join(baseTmp, 'real-lease');
  const outsideDir = path.join(baseTmp, 'outside');
  const leaseAlias = path.join(baseTmp, 'lease-alias');
  fs.mkdirSync(realLeaseDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  const outsideFile = path.join(outsideDir, 'secret.txt');
  fs.writeFileSync(outsideFile, 'secret\n');

  const fileLink = path.join(realLeaseDir, 'link-file.md');
  const dirLink = path.join(realLeaseDir, 'link-dir');
  const danglingLink = path.join(realLeaseDir, 'dangling.md');
  fs.symlinkSync(outsideFile, fileLink);
  fs.symlinkSync(outsideDir, dirLink);
  fs.symlinkSync(path.join(outsideDir, 'nonexistent.md'), danglingLink);
  fs.symlinkSync(realLeaseDir, leaseAlias);

  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.intentLock = { leaseDir: leaseAlias };
  state.orchestratorPolicy = {
    selfEditAllowedPattern: 'docs/branch1/state/<team>.md',
    delegateRequiredFor: ['team1', 'team2', 'team3', 'integration'],
    forbidDirectTestLoops: true,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  // Real files inside symlinked leaseAlias + tee heredocs inside custom leaseDir are allowed
  const legitAliasTarget = path.join(leaseAlias, 'brief-legit.md');
  const teeTarget = path.join(leaseAlias, 'brief-tee.md');
  const allowJson = path.join(dir, 'symlink-allow.json');
  fs.writeFileSync(allowJson, JSON.stringify({
    items: [
      { position: 1, type: 'file_change', text: legitAliasTarget },
      { position: 2, type: 'command_execution', text: `cat <<'EOF' > ${legitAliasTarget}\nVERIFY: ok\nEOF` },
      { position: 3, type: 'command_execution', text: `tee ${teeTarget} <<'EOF'\nVERIFY: node --test\nEOF` },
      { position: 4, type: 'command_execution', text: `tee -a ${teeTarget} >/dev/null <<'EOF'\nmore\nEOF` },
      { position: 5, type: 'command_execution', cwd: leaseAlias, text: `${process.execPath} ${dir}/tools/studio-guard.mjs snapshot team1 --snapshot-dir snapshots` },
    ],
  }));
  const allowRes = runGuard(['check-orchestrator', 'team3', '--activity-json', allowJson], { root: dir, statePath });
  assert.equal(allowRes.status, 0, JSON.stringify(allowRes.json));
  assert.equal(allowRes.json.checkedItems, 5);

  const guardEscapeJson = path.join(dir, 'symlink-guard-bad.json');
  fs.writeFileSync(guardEscapeJson, JSON.stringify({
    items: ['snapshot-dir', 'lease-dir'].map((flag, idx) => ({
      position: idx + 1,
      type: 'command_execution',
      text: `node tools/studio-guard.mjs snapshot team1 --${flag}=${leaseAlias}/link-dir`,
    })),
  }));
  const guardEscapeRes = runGuard(['check-orchestrator', 'team3', '--activity-json', guardEscapeJson], { root: dir, statePath });
  assert.equal(guardEscapeRes.status, 1);
  assert.deepEqual(guardEscapeRes.json.violations.map(({ position, code }) => [position, code]), [
    [1, 'ORCHESTRATOR_SHELL_FORBIDDEN'],
    [2, 'ORCHESTRATOR_SHELL_FORBIDDEN'],
  ]);

  // Symlink escapes through leaseDir (existing file, existing dir, dangling symlink) MUST fail for file_change, cat, and tee
  const escapeTargets = [
    fileLink,
    path.join(dirLink, 'escaped.md'),
    danglingLink,
    path.join(leaseAlias, 'link-dir', 'escaped.md'),
  ];
  for (const [idx, target] of escapeTargets.entries()) {
    const fcJson = path.join(dir, `symlink-fc-bad-${idx}.json`);
    fs.writeFileSync(fcJson, JSON.stringify({ items: [{ position: 1, type: 'file_change', text: target }] }));
    const fcRes = runGuard(['check-orchestrator', 'team3', '--activity-json', fcJson], { root: dir, statePath });
    assert.equal(fcRes.status, 1, `expected symlink file_change block: ${target}`);
    assert.equal(fcRes.json.violations[0].code, 'ORCHESTRATOR_SELF_EDIT_FORBIDDEN');

    for (const [k, cmd] of [
      `cat <<'EOF' > ${target}\nhello\nEOF`,
      `tee ${target} <<'EOF'\nhello\nEOF`,
    ].entries()) {
      const cmdJson = path.join(dir, `symlink-cmd-bad-${idx}-${k}.json`);
      fs.writeFileSync(cmdJson, JSON.stringify({ items: [{ position: 1, type: 'command_execution', text: cmd }] }));
      const cmdRes = runGuard(['check-orchestrator', 'team3', '--activity-json', cmdJson], { root: dir, statePath });
      assert.equal(cmdRes.status, 1, `expected symlink heredoc block: ${cmd}`);
      assert.equal(cmdRes.json.violations[0].code, 'ORCHESTRATOR_SHELL_FORBIDDEN');
    }
  }

  // tee outside custom leaseDir (including default /tmp/inkpress-studio-guard and repo files) MUST fail
  for (const [idx, outsideTarget] of ['/tmp/inkpress-studio-guard/outside.md', path.join(dir, 'cli/video.mjs')].entries()) {
    const teeBadJson = path.join(dir, `tee-outside-${idx}.json`);
    fs.writeFileSync(teeBadJson, JSON.stringify({
      items: [{ position: 1, type: 'command_execution', text: `tee ${outsideTarget} <<'EOF'\nhello\nEOF` }],
    }));
    const res = runGuard(['check-orchestrator', 'team3', '--activity-json', teeBadJson], { root: dir, statePath });
    assert.equal(res.status, 1, `expected tee block outside custom leaseDir: ${outsideTarget}`);
    assert.equal(res.json.violations[0].code, 'ORCHESTRATOR_SHELL_FORBIDDEN');
  }
});

test('check-orchestrator still blocks forbidden execution, bypasses, incomplete heredocs, literal Created At, and prefers item.command', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.intentLock = { leaseDir: '/tmp/inkpress-studio-guard' };
  state.orchestratorPolicy = {
    selfEditAllowedPattern: 'docs/branch1/state/<team>.md',
    delegateRequiredFor: ['team1', 'team2', 'team3', 'integration'],
    forbidDirectTestLoops: true,
  };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  const forbiddenCmds = [
    'node --test',
    'node --watch --test test/studio-guard.test.mjs',
    'node tools/pack.mjs',
    './tools/pack.mjs',
    'node tools/lint.mjs',
    'sh -c "git status"',
    'bash -c "node tools/render.mjs"',
    'zsh -c "ls"',
    'eval "ls"',
    'ls | xargs rm',
    'find . -exec ls {} \\;',
    'python3 -c "print(1)"',
    'node cli/video.mjs',
    'npx cli/video-lint.mjs',
    './cli/main.mjs',
    'ink video build',
    'ffmpeg -i in.mp4 out.mp4',
    'npm test',
    'npm run test',
    'pytest',
    'studio guard roll-sprint',
    'studio guard north-star lock',
    'node tools/studio-guard.mjs status --offline-dev',
    'node tools/studio-guard.mjs status --config-dir /tmp/x',
    'node tools/studio-guard.mjs stamp-approval spec.md',
    'node tools/studio-guard.mjs unknown',
    '/tmp/evil/git status',
    './node tools/studio-guard.mjs check-ledger',
    '../bin/rg pattern cli/video.mjs',
    'node tools/studio-guard.mjs snapshot team1 --snapshot-dir /tmp/escape',
    'node tools/studio-guard.mjs snapshot team1 --lease-dir /tmp/escape',
    'node tools/studio-guard.mjs snapshot team1 --lease-dir=/tmp/escape',
    'node tools/studio-guard.mjs snapshot team1 --snapshot-dir="/tmp/inkpress-studio-guard/$DEST"',
    'node tools/studio-guard.mjs snapshot team1 --lease-dir',
    'node tools/studio-guard.mjs status && node --test',
    'grep foo cli/video.mjs && node --test',
    'grep "$(node --test)" cli/video.mjs',
    'grep foo bar > cli/video.mjs',
    'cat docs/branch1/STUDIO-LEDGER.md | head -n 5',
    'mkdir -p /tmp/other-dir',
    'mkdir -p $OUT',
    'mkdir -p ~/x',
    'mkdir -p /tmp/inkpress-studio-guard/*',
    'mkdir -p " /tmp/inkpress-studio-guard/sub"',
    'pwd > "/tmp/inkpress-studio-guard/out.txt "',
    'pwd > /tmp/inkpress-studio-guard/out.txt\r',
    "cat > /tmp/inkpress-studio-guard/{a,b} <<'EOF'\nhello\nEOF",
    "tee /tmp/inkpress-studio-guard/[ab] <<'EOF'\nhello\nEOF",
    // Disallowed git & rg forms (must fail closed, never fall through)
    'git -c core.pager=sh status',
    'git --exec-path=/tmp status',
    'git --git-dir=/tmp/.git status',
    'git commit -m "msg"',
    'git checkout -- cli/video.mjs',
    'git reset --hard',
    'git apply patch.diff',
    'git add tools/studio-guard.mjs',
    'git branch -D foo',
    'git status > /tmp/inkpress-studio-guard/out.txt',
    'git log --unknown-flag',
    'git log -n --unknown-flag',
    'rg --unknown-flag pattern cli/video.mjs',
    'rg --max-count=invalid pattern cli/video.mjs',
    'rg --pre sh pattern cli/video.mjs',
    'rg --pre=sh pattern cli/video.mjs',
    'rg --pre-glob "*.js" pattern cli/video.mjs',
    'acp-mcp-call orchestrator_capabilities \'{}\'',
    'ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call unlisted_tool \'{}\'',
    'ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call delegate_task - <<EOF\n{}\nEOF',
    'ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE" ${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"} acp-mcp-call delegate_task - <<\'EOF\'\n{}',
    [
      "$ node -e '",
      'import { execFileSync } from "node:child_process";',
      'const nodeBin = process.env.T3_ACP_MCP_NODE;',
      'const args = ["acp-mcp-call", "delegate_task", "-"];',
      'const prompt = `Run node --test and avoid sh -c in worker output.`;',
      'execFileSync(nodeBin, args, { input: JSON.stringify({ task: prompt }) });',
      "'",
    ].join('\n'),
    'node -e \'const x="acp-mcp-call"; require("child_process").execSync("node --test")\'',
    'node -e \'const nodeBin=process.env.T3_ACP_MCP_NODE; const args=["acp-mcp-call","t3_thread_read","-"]; execFileSync(nodeBin, args); execFileSync("node", ["--test"])\'',
    'node -e \'const nodeBin=process.env.T3_ACP_MCP_NODE; const args=["acp-mcp-call","t3_thread_read","-"]; fs.writeFileSync("cli/video.mjs","x"); execFileSync(nodeBin, args)\'',
    'node -e \'const nodeBin=process.env.T3_ACP_MCP_NODE; const args=["acp-mcp-call","t3_thread_read","-"]; const p=`${execSync("node --test")}`; execFileSync(nodeBin, args)\'',
    // Incomplete/unterminated heredoc (fail closed)
    "cat <<'EOF' > /tmp/inkpress-studio-guard/brief-truncated.md\nVERIFY: node --test test/video-cli.test.mjs\nink video build",
    // Literal "Created At:" string before forbidden command must NOT truncate early
    'echo "Created At: 2026-11-27T15:00:00Z" && node --test',
    'echo "a\nCreated At: 2026-11-27T15:00:00Z\nCompleted At: 2026-11-27T15:00:01Z\n" && node --test',
    'echo hello\nCreated At: 2026-11-27T15:00:00Z\n&& node --test',
    '$ pwd\nCreated At: 2026-11-27T15:00:00Z\nCompleted At: 2026-11-27T15:00:01Z\n&& node --test',
    'pwd\nCreated At: 2026-11-27T15:00:00Z\nCompleted At: 2026-11-27T15:00:01Z',
    'pwd &&\n',
    // Unsafe heredocs
    "cat <<'EOF' > /tmp/other/brief.md\nVERIFY: node --test\nEOF",
    "cat <<'EOF' > /tmp/other/brief.md\nplain text\nEOF",
    "cat <<'EOF' > /tmp/inkpress-studio-guard/../evil.md\nplain text\nEOF",
    "cat <<'EOF' > /tmp/inkpress-studio-guard/brief-x.md && node --test\nVERIFY: ok\nEOF",
    "cat <<'EOF' > /tmp/inkpress-studio-guard/brief-x.md\nhello\nEOF\nnode --test",
    "cat <<'EOF' > /tmp/inkpress-studio-guard/brief-x.md\nhello\nEOF\n&& node --test",
    "cat <<EOF > /tmp/inkpress-studio-guard/brief-x.md\n$(node --test)\nEOF",
  ];

  for (const [idx, cmd] of forbiddenCmds.entries()) {
    const badJson = path.join(dir, `orch-cmd-bad-${idx}.json`);
    fs.writeFileSync(badJson, JSON.stringify({
      items: [{ position: idx + 1, type: 'command_execution', text: cmd }],
    }));
    const res = runGuard(['check-orchestrator', 'team3', '--activity-json', badJson], { root: dir, statePath });
    assert.equal(res.status, 1, `expected block for command: ${cmd}`);
    assert.equal(res.json.violations[0].code, 'ORCHESTRATOR_SHELL_FORBIDDEN', `unexpected violation for: ${cmd}`);
  }

  // Prefer structured item.command when provided
  const structuredBad = path.join(dir, 'orch-structured-bad.json');
  fs.writeFileSync(structuredBad, JSON.stringify({
    items: [{ position: 1, type: 'command_execution', command: 'node --test', text: '$ git status --short' }],
  }));
  const badRes = runGuard(['check-orchestrator', 'team3', '--activity-json', structuredBad], { root: dir, statePath });
  assert.equal(badRes.status, 1);
  assert.equal(badRes.json.violations[0].code, 'ORCHESTRATOR_SHELL_FORBIDDEN');

  const structuredClean = path.join(dir, 'orch-structured-clean.json');
  fs.writeFileSync(structuredClean, JSON.stringify({
    items: [{ position: 1, type: 'command_execution', command: 'git status --short', text: '$ git status --short\nCreated At: 2026-11-27T15:00:00Z\nnode --test' }],
  }));
  const cleanRes = runGuard(['check-orchestrator', 'team3', '--activity-json', structuredClean], { root: dir, statePath });
  assert.equal(cleanRes.status, 0, JSON.stringify(cleanRes.json));
});

test('check-orchestrator uses the recorded cwd and rejects missing or empty commands', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.orchestratorPolicy = { forbidDirectTestLoops: true };
  fs.writeFileSync(statePath, JSON.stringify(state));

  const command = 'node tools/studio-guard.mjs check-ledger';
  const activityJson = path.join(dir, 'orch-cwd-and-empty.json');
  fs.writeFileSync(activityJson, JSON.stringify({
    items: [
      { position: 1, type: 'command_execution', command, cwd: dir },
      { position: 2, type: 'command_execution', command, cwd: '/tmp' },
      { position: 99, type: 'command_execution', text: '' },
      { position: 100, type: 'command_execution', command: '   ' },
      { position: 101, type: 'command_execution' },
    ],
  }));
  const res = runGuard(['check-orchestrator', 'team3', '--activity-json', activityJson], { root: dir, statePath });
  assert.equal(res.status, 1);
  assert.deepEqual(res.json.violations, [
    { position: 2, code: 'ORCHESTRATOR_SHELL_FORBIDDEN', detail: command },
    ...[99, 100, 101].map((position) => ({
      position, code: 'ORCHESTRATOR_SHELL_FORBIDDEN', detail: 'Missing or empty auditable command',
    })),
  ]);
});

test('check-orchestrator rejects incomplete activity when the complete command is unavailable', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.orchestratorPolicy = { forbidDirectTestLoops: true };
  fs.writeFileSync(statePath, JSON.stringify(state));

  const activityJson = path.join(dir, 'orch-truncated.json');
  fs.writeFileSync(activityJson, JSON.stringify({
    items: [
      { position: 1, type: 'command_execution', text: 'pwd', textTruncated: true },
      { position: 2, type: 'command_execution', text: 'pwd', truncated: true },
      { position: 3, type: 'command_execution', command: 'pwd', textTruncated: true },
    ],
  }));
  const res = runGuard(['check-orchestrator', 'team3', '--activity-json', activityJson], { root: dir, statePath });
  assert.equal(res.status, 1);
  assert.equal(res.json.code, 'ORCHESTRATOR_ROLE_VIOLATION');
  assert.deepEqual(res.json.violations.map(({ position, code }) => [position, code]), [
    [1, 'ORCHESTRATOR_SHELL_FORBIDDEN'],
    [2, 'ORCHESTRATOR_SHELL_FORBIDDEN'],
  ]);
  assert.ok(res.json.violations.every(({ detail }) => /truncated/i.test(detail)));
});

test('check-orchestrator clears activity truncation only after the final chunk', () => {
  const { dir, statePath } = makeFixture();
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.orchestratorPolicy = { forbidDirectTestLoops: true };
  fs.writeFileSync(statePath, JSON.stringify(state));

  const acpStub = path.join(dir, 'activity-stub.cjs');
  fs.writeFileSync(acpStub, `
    const { readFileSync } = require('node:fs');
    const { itemId, textOffset } = JSON.parse(readFileSync(0, 'utf8'));
    const items = ['incomplete', 'complete'].map((id, idx) => ({
      itemId: id, position: idx + 1, type: 'command_execution',
      text: 'pw', textTruncated: true, nextTextOffset: 2,
    }));
    const chunk = { text: 'd', textTruncated: itemId === 'incomplete' };
    console.log(JSON.stringify({ items: textOffset === 2 ? [chunk] : items }));
  `);
  const res = spawnSync(process.execPath, [GUARD_BIN, 'check-orchestrator', 'team3', '--root', dir], {
    encoding: 'utf8',
    env: { ...process.env, T3_ACP_MCP_NODE: process.execPath, T3_ACP_MCP_ENTRYPOINT: acpStub },
  });
  assert.equal(res.status, 1, res.stdout || res.stderr);
  const report = JSON.parse(res.stdout);
  assert.equal(report.code, 'ORCHESTRATOR_ROLE_VIOLATION');
  assert.deepEqual(report.violations.map(({ position }) => position), [1]);
  assert.match(report.violations[0].detail, /truncated/i);
});
