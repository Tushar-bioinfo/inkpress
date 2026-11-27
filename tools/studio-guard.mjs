#!/usr/bin/env node
/**
 * Inkpress Studio v2 Mechanical Guardrail CLI (0 LLM tokens).
 * Enforces user-approval locks, file-ownership scopes, loop caps,
 * Delegator purity, ledger size, and freshContext rotation thresholds.
 */

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

const APPROVAL_HEADER_RE = /^<!-- APPROVED_BY_USER: (\S+) sha256=([0-9a-f]{64}) -->$/;

const DELEGATOR_ALLOWED_TOOLS = new Set([
  't3_thread_send',
  't3_thread_read',
  't3_thread_list',
  't3_thread_organize',
  't3_thread_update',
  't3_queue',
  'send_to_user',
]);

const DELEGATOR_READ_TOOLS = new Set(['Read', 'read_file']);

const DELEGATOR_GOVERNANCE_READS = new Set([
  'docs/branch1/STUDIO-LEDGER.md',
  'docs/branch1/STUDIO-STATE.json',
  'docs/branch1/state/delegator.md',
]);

const DELEGATE_ONLY_ORCHESTRATORS = new Set(['team1', 'team2', 'team3']);

const DEFAULT_THRESHOLDS = {
  delegator: { maxItems: 50, maxRuns: 8 },
  orchestrator: { maxItems: 80, maxRuns: 10 },
  workshop: { warnItems: 100, maxItems: 140 },
  maxFixRounds: 2,
  maxLedgerLines: 120,
  maxStateLines: 60,
};

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, '\n');
}

function countLines(text) {
  const norm = normalizeNewlines(text);
  if (norm === '') return 0;
  return norm.replace(/\n$/, '').split('\n').length;
}

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const eqIdx = arg.indexOf('=');
    if (eqIdx !== -1) {
      flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { positionals, flags };
}

function resolveRepoPath(root, filePath) {
  return path.isAbsolute(filePath) ? filePath : path.resolve(root, filePath);
}

function loadState(root, stateFlag) {
  const statePath = stateFlag
    ? resolveRepoPath(root, stateFlag)
    : path.join(root, 'docs/branch1/STUDIO-STATE.json');
  if (!fs.existsSync(statePath)) {
    return { statePath, state: null };
  }
  const raw = fs.readFileSync(statePath, 'utf8');
  return { statePath, state: JSON.parse(raw) };
}

function writeAtomic(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = path.join(
    path.dirname(targetPath),
    `.${path.basename(targetPath)}.tmp-${process.pid}-${Date.now()}`,
  );
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function hasT3AcpEnv(flags) {
  return !flags.offline && Boolean(process.env.T3_ACP_MCP_NODE);
}

function callAcpMcp(toolName, payloadObj) {
  const nodeBin = process.env.T3_ACP_MCP_NODE;
  if (!nodeBin) {
    throw new Error('T3_ACP_MCP_NODE is not set');
  }
  const entry = process.env.T3_ACP_MCP_ENTRYPOINT;
  const args = [...(entry ? [entry] : []), 'acp-mcp-call', toolName, '-'];
  const stdout = execFileSync(nodeBin, args, {
    input: JSON.stringify(payloadObj),
    encoding: 'utf8',
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    maxBuffer: 10 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout);
  if (parsed.isError) {
    throw new Error(`T3 tool ${toolName} returned error: ${JSON.stringify(parsed)}`);
  }
  return parsed.structuredContent ?? parsed;
}

function globToRegExp(glob) {
  const norm = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  let re = '^';
  let i = 0;
  while (i < norm.length) {
    if (norm[i] === '*' && norm[i + 1] === '*') {
      if (norm[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 3;
      } else {
        re += '.*';
        i += 2;
      }
    } else if (norm[i] === '*') {
      re += '[^/]*';
      i += 1;
    } else if (norm[i] === '?') {
      re += '[^/]';
      i += 1;
    } else {
      re += norm[i].replace(/[.+^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  re += '$';
  return new RegExp(re);
}

function normalizeRelPath(root, p) {
  const clean = p.trim();
  const rel = path.isAbsolute(clean) ? path.relative(root, clean) : clean;
  return rel.replace(/\\/g, '/').replace(/^\.\//, '');
}

function splitApprovalBody(rawText) {
  const norm = normalizeNewlines(rawText);
  const nlIdx = norm.indexOf('\n');
  if (nlIdx === -1) {
    return { firstLine: norm, rest: '', hasHeader: APPROVAL_HEADER_RE.test(norm) };
  }
  const firstLine = norm.slice(0, nlIdx);
  const rest = norm.slice(nlIdx + 1);
  return { firstLine, rest, hasHeader: APPROVAL_HEADER_RE.test(firstLine) };
}

function cmdStampApproval(root, positionals, flags) {
  const target = positionals[0];
  if (!target) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: stamp-approval <file> [--approver user]' };
  }
  const abs = resolveRepoPath(root, target);
  if (!fs.existsSync(abs)) {
    return { ok: false, code: 'FILE_NOT_FOUND', message: `Missing file: ${abs}` };
  }
  const raw = fs.readFileSync(abs, 'utf8');
  const { hasHeader, rest } = splitApprovalBody(raw);
  const body = hasHeader ? rest : normalizeNewlines(raw);
  const hash = sha256Hex(body);
  const iso = new Date().toISOString();
  const header = `<!-- APPROVED_BY_USER: ${iso} sha256=${hash} -->`;
  writeAtomic(abs, `${header}\n${body}`);
  const approver = typeof flags.approver === 'string' ? flags.approver : 'user';
  return {
    ok: true,
    code: 'STAMPED',
    file: normalizeRelPath(root, abs),
    approver,
    timestamp: iso,
    sha256: hash,
  };
}

function cmdCheckApproval(root, positionals) {
  const target = positionals[0];
  if (!target) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: check-approval <file>' };
  }
  const abs = resolveRepoPath(root, target);
  if (!fs.existsSync(abs)) {
    return { ok: false, code: 'FILE_NOT_FOUND', message: `Missing file: ${abs}` };
  }
  const raw = fs.readFileSync(abs, 'utf8');
  const { firstLine, rest, hasHeader } = splitApprovalBody(raw);
  if (!hasHeader) {
    return {
      ok: false,
      code: 'APPROVAL_MISSING',
      file: normalizeRelPath(root, abs),
      message: `Missing leading <!-- APPROVED_BY_USER: <ISO> sha256=<64-hex> --> header in ${target}`,
    };
  }
  const match = firstLine.match(APPROVAL_HEADER_RE);
  const expectedHash = match[2];
  const actualHash = sha256Hex(rest);
  if (expectedHash !== actualHash) {
    return {
      ok: false,
      code: 'APPROVAL_HASH_MISMATCH',
      file: normalizeRelPath(root, abs),
      expectedHash,
      actualHash,
      message: `Spec changed after user approval in ${target}; re-approval required.`,
    };
  }
  return {
    ok: true,
    code: 'APPROVAL_OK',
    file: normalizeRelPath(root, abs),
    timestamp: match[1],
    sha256: actualHash,
  };
}

function cmdCheckLedger(root, flags, state) {
  const maxLines = Number(flags['max-lines'] ?? state?.thresholds?.maxLedgerLines ?? DEFAULT_THRESHOLDS.maxLedgerLines);
  const fileArg = typeof flags.file === 'string' ? flags.file : 'docs/branch1/STUDIO-LEDGER.md';
  const abs = resolveRepoPath(root, fileArg);
  if (!fs.existsSync(abs)) {
    return { ok: false, code: 'LEDGER_MISSING', file: fileArg, message: `Missing ledger: ${abs}` };
  }
  const lines = countLines(fs.readFileSync(abs, 'utf8'));
  if (lines > maxLines) {
    return {
      ok: false,
      code: 'LEDGER_TOO_LONG',
      file: normalizeRelPath(root, abs),
      lines,
      maxLines,
      message: `Ledger has ${lines} lines (limit ${maxLines}). Compact it now.`,
    };
  }
  return {
    ok: true,
    code: 'LEDGER_OK',
    file: normalizeRelPath(root, abs),
    lines,
    maxLines,
  };
}

function cmdCheckLoop(positionals, flags, state) {
  const team = positionals[0];
  const roundsRaw = positionals[1];
  if (!team || roundsRaw === undefined) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: check-loop <team> <rounds> [--max-rounds 2]' };
  }
  const rounds = Number(roundsRaw);
  const maxRounds = Number(flags['max-rounds'] ?? state?.thresholds?.maxFixRounds ?? DEFAULT_THRESHOLDS.maxFixRounds);
  if (!Number.isFinite(rounds) || rounds < 0) {
    return { ok: false, code: 'USAGE_ERROR', message: `Invalid rounds value: ${roundsRaw}` };
  }
  if (rounds > maxRounds) {
    return {
      ok: false,
      code: 'FIX_LOOP_EXCEEDED',
      team,
      rounds,
      maxRounds,
      message: `Fix rounds ${rounds} > ${maxRounds} for ${team}. Stop looping and escalate to exception-only auditor (claudeAgent/claude-haiku-5-5 xhigh) or Delegator.`,
    };
  }
  return { ok: true, code: 'LOOP_OK', team, rounds, maxRounds };
}

function getPorcelainState(root) {
  const out = execFileSync('git', ['status', '--porcelain=v1', '-uall', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  const tokens = out.split('\0').filter(Boolean);
  const map = {};
  for (let i = 0; i < tokens.length; i += 1) {
    const entry = tokens[i];
    const status = entry.slice(0, 2);
    let filePath = entry.slice(3);
    if (status.startsWith('R') || status.startsWith('C')) {
      const origPath = tokens[i + 1];
      if (origPath) i += 1;
    }
    filePath = filePath.replace(/\\/g, '/');
    const abs = path.join(root, filePath);
    let digest = 'MISSING';
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      digest = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    }
    map[filePath] = { status, digest };
  }
  return map;
}

function getSnapshotPath(team, flags) {
  const dir = typeof flags['snapshot-dir'] === 'string'
    ? flags['snapshot-dir']
    : '/tmp/inkpress-studio-guard';
  return path.join(dir, `snap-${team}.json`);
}

function cmdSnapshot(root, positionals, flags) {
  const team = positionals[0];
  if (!team) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: snapshot <team>' };
  }
  const files = getPorcelainState(root);
  const snapPath = getSnapshotPath(team, flags);
  const payload = { team, createdAt: new Date().toISOString(), repoRoot: root, files };
  writeAtomic(snapPath, JSON.stringify(payload, null, 2) + '\n');
  return {
    ok: true,
    code: 'SNAPSHOT_SAVED',
    team,
    snapshotPath: snapPath,
    trackedDirtyCount: Object.keys(files).length,
  };
}

function cmdCheckScope(root, positionals, flags, state) {
  const team = positionals[0];
  if (!team) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: check-scope <team> [--files a,b,c] [--since-snapshot]' };
  }
  const patterns = state?.ownership?.[team];
  if (!Array.isArray(patterns) || patterns.length === 0) {
    return {
      ok: false,
      code: 'UNKNOWN_TEAM_OWNERSHIP',
      team,
      message: `No ownership globs defined for team "${team}" in STUDIO-STATE.json`,
    };
  }
  let candidateFiles = [];
  if (typeof flags.files === 'string') {
    candidateFiles = flags.files.split(',').map((s) => normalizeRelPath(root, s)).filter(Boolean);
  } else if (flags['since-snapshot']) {
    const snapPath = getSnapshotPath(team, flags);
    if (!fs.existsSync(snapPath)) {
      return { ok: false, code: 'SNAPSHOT_MISSING', team, message: `Missing snapshot: ${snapPath}` };
    }
    const prev = JSON.parse(fs.readFileSync(snapPath, 'utf8')).files || {};
    const curr = getPorcelainState(root);
    const allPaths = new Set([...Object.keys(prev), ...Object.keys(curr)]);
    for (const p of allPaths) {
      const a = prev[p];
      const b = curr[p];
      if (!a || !b || a.status !== b.status || a.digest !== b.digest) {
        candidateFiles.push(p);
      }
    }
  } else {
    const diffOut = execFileSync('git', ['diff', '--name-only'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
    });
    candidateFiles = diffOut.split('\n').map((s) => s.trim()).filter(Boolean);
  }

  const regexes = patterns.map(globToRegExp);
  const violations = candidateFiles.filter((file) => !regexes.some((re) => re.test(file)));
  if (violations.length > 0) {
    return {
      ok: false,
      code: 'SCOPE_VIOLATION',
      team,
      violations,
      allowedPatterns: patterns,
      message: `Out-of-scope files for ${team}: ${violations.join(', ')}`,
    };
  }
  return {
    ok: true,
    code: 'SCOPE_OK',
    team,
    checkedCount: candidateFiles.length,
    files: candidateFiles,
  };
}

function normalizeToolName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  return rawName.replace(/^(?:mcp_)?t3-code[_.]/, '');
}

function isAllowedDelegatorGovernanceRead(root, normTool, item, parsed) {
  if (!DELEGATOR_READ_TOOLS.has(normTool)) return false;
  let rawPath = '';
  const inp = parsed && typeof parsed.input === 'object' && parsed.input ? parsed.input : null;
  if (inp) {
    rawPath = inp.Path || inp.path || inp.file_path || inp.filePath || '';
  }
  if (!rawPath && typeof item.text === 'string') {
    const m = item.text.match(/"(?:Path|path|file_path|filePath)"\s*:\s*"([^"]+)"/);
    if (m) rawPath = m[1];
  }
  if (!rawPath) return false;
  return DELEGATOR_GOVERNANCE_READS.has(normalizeRelPath(root, rawPath));
}

function inspectDelegatorItems(root, items) {
  const violations = [];
  for (const item of items) {
    const pos = item.position ?? null;
    const type = item.type;
    if (type === 'command_execution') {
      violations.push({
        position: pos,
        code: 'DELEGATOR_SHELL_FORBIDDEN',
        detail: String(item.text || '').slice(0, 140),
      });
    } else if (type === 'file_change') {
      violations.push({
        position: pos,
        code: 'DELEGATOR_EDIT_FORBIDDEN',
        detail: String(item.text || '').slice(0, 140),
      });
    } else if (type === 'subagent') {
      violations.push({
        position: pos,
        code: 'DELEGATOR_DELEGATE_FORBIDDEN',
        detail: String(item.title || item.text || '').slice(0, 140),
      });
    } else if (type === 'dynamic_tool') {
      let parsed = null;
      let toolName = '';
      try {
        parsed = JSON.parse(item.text || '{}');
        toolName = parsed.toolName || parsed.name || '';
      } catch {
        parsed = null;
        toolName = '';
      }
      if (!toolName && typeof item.text === 'string') {
        const m = item.text.match(/"(?:toolName|name)"\s*:\s*"([^"]+)"/);
        if (m) toolName = m[1];
      }
      if (!toolName && typeof item.title === 'string') {
        toolName = item.title.split(/\s+/)[0];
      }
      const norm = normalizeToolName(toolName);
      if (!DELEGATOR_ALLOWED_TOOLS.has(norm) && !isAllowedDelegatorGovernanceRead(root, norm, item, parsed)) {
        violations.push({
          position: pos,
          code: 'DELEGATOR_TOOL_FORBIDDEN',
          toolName: toolName || 'unknown',
          detail: String(item.text || item.title || '').slice(0, 140),
        });
      }
    }
  }
  return violations;
}

function fetchThreadActivity(threadId, sincePos) {
  const items = [];
  let afterPosition = sincePos !== undefined ? Number(sincePos) : -1;
  for (let page = 0; page < 10; page += 1) {
    const res = callAcpMcp('t3_thread_read', {
      threadId,
      view: 'activity',
      afterPosition,
      limit: 100,
      maxCharsPerItem: 2000,
    });
    const batch = res.items || [];
    items.push(...batch);
    if (!res.hasMore || batch.length === 0 || res.nextPosition == null) {
      break;
    }
    afterPosition = res.nextPosition;
  }
  return items;
}

function cmdCheckDelegator(root, flags, state) {
  let items = [];
  let source = '';
  if (typeof flags['activity-json'] === 'string') {
    const abs = resolveRepoPath(root, flags['activity-json']);
    const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
    items = Array.isArray(raw) ? raw : (raw.items || []);
    source = normalizeRelPath(root, abs);
  } else {
    const threadId = typeof flags['thread-id'] === 'string'
      ? flags['thread-id']
      : state?.threads?.delegator?.threadId;
    if (!threadId) {
      return {
        ok: false,
        code: 'DELEGATOR_THREAD_UNKNOWN',
        message: 'No delegator threadId configured in STUDIO-STATE.json or --thread-id',
      };
    }
    if (!hasT3AcpEnv(flags)) {
      return {
        ok: false,
        code: 'T3_ENV_UNAVAILABLE',
        message: 'T3_ACP_MCP_NODE unavailable and no --activity-json provided',
      };
    }
    items = fetchThreadActivity(threadId, flags.since);
    source = threadId;
  }
  const violations = inspectDelegatorItems(root, items);
  if (violations.length > 0) {
    return {
      ok: false,
      code: 'DELEGATOR_ROLE_VIOLATION',
      source,
      checkedItems: items.length,
      violations,
      recommendation: 'Wake exception-only auditor (claudeAgent/claude-haiku-5-5 xhigh) and rotate delegator.',
    };
  }
  return {
    ok: true,
    code: 'DELEGATOR_CLEAN',
    source,
    checkedItems: items.length,
    violations: [],
  };
}

function extractFileChangePath(root, item) {
  const textNorm = normalizeNewlines(String(item.text || ''));
  const firstNonEmpty = textNorm.split('\n').map((l) => l.trim()).find(Boolean);
  const raw = firstNonEmpty || String(item.path || item.title || '').trim();
  if (!raw) return '';
  return normalizeRelPath(root, raw);
}

function inspectOrchestratorItems(root, team, items, sincePos, state) {
  const pattern = state?.orchestratorPolicy?.selfEditAllowedPattern || 'docs/branch1/state/<team>.md';
  const allowedRel = normalizeRelPath(root, pattern.replace('<team>', team));
  const filtered = items.filter((item) => item.position == null || Number(item.position) > sincePos);
  const violations = [];
  for (const item of filtered) {
    if (item.type !== 'file_change') continue;
    const relPath = extractFileChangePath(root, item);
    if (relPath !== allowedRel) {
      violations.push({
        position: item.position ?? null,
        code: 'ORCHESTRATOR_SELF_EDIT_FORBIDDEN',
        path: relPath || '(unknown)',
        allowedPath: allowedRel,
        detail: String(item.text || '').slice(0, 140),
      });
    }
  }
  return { checkedItems: filtered.length, violations };
}

function cmdCheckOrchestrator(root, positionals, flags, state) {
  const team = positionals[0];
  const allowedTeams = new Set(state?.orchestratorPolicy?.delegateRequiredFor || [...DELEGATE_ONLY_ORCHESTRATORS]);
  if (!team || !allowedTeams.has(team)) {
    return {
      ok: false,
      code: 'USAGE_ERROR',
      message: `Usage: check-orchestrator <${[...allowedTeams].join('|')}> [--activity-json <file>] [--since <pos>]`,
    };
  }
  const sinceRaw = flags.since !== undefined
    ? flags.since
    : (state?.threads?.[team]?.auditSincePosition ?? -1);
  const sincePos = Number(sinceRaw);
  if (!Number.isFinite(sincePos)) {
    return { ok: false, code: 'USAGE_ERROR', message: `Invalid --since position: ${sinceRaw}` };
  }

  let items = [];
  let source = '';
  if (typeof flags['activity-json'] === 'string') {
    const abs = resolveRepoPath(root, flags['activity-json']);
    const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
    items = Array.isArray(raw) ? raw : (raw.items || []);
    source = normalizeRelPath(root, abs);
  } else {
    const threadId = typeof flags['thread-id'] === 'string'
      ? flags['thread-id']
      : state?.threads?.[team]?.threadId;
    if (!threadId) {
      return {
        ok: false,
        code: 'ORCHESTRATOR_THREAD_UNKNOWN',
        team,
        message: `No threadId configured for "${team}" in STUDIO-STATE.json or --thread-id`,
      };
    }
    if (!hasT3AcpEnv(flags)) {
      return {
        ok: false,
        code: 'T3_ENV_UNAVAILABLE',
        team,
        message: 'T3_ACP_MCP_NODE unavailable and no --activity-json provided',
      };
    }
    items = fetchThreadActivity(threadId, sincePos);
    source = threadId;
  }

  const { checkedItems, violations } = inspectOrchestratorItems(root, team, items, sincePos, state);
  if (violations.length > 0) {
    return {
      ok: false,
      code: 'ORCHESTRATOR_ROLE_VIOLATION',
      team,
      source,
      sincePosition: sincePos,
      checkedItems,
      violations,
      recommendation: `Wake exception-only auditor (claudeAgent/claude-haiku-5-5 xhigh) and rotate ${team}.`,
    };
  }
  return {
    ok: true,
    code: 'ORCHESTRATOR_CLEAN',
    team,
    source,
    sincePosition: sincePos,
    checkedItems,
    violations: [],
  };
}

function parseRunCount(thread) {
  if (typeof thread.runCount === 'number') return thread.runCount;
  const m = typeof thread.latestRunId === 'string' ? thread.latestRunId.match(/:ordinal:(\d+)$/) : null;
  return m ? Number(m[1]) : 0;
}

function evaluateThreadThresholds(roleKey, thread, thresholds, entry = {}) {
  const totalItemCount = Number(thread.itemCount ?? 0);
  const totalRunCount = parseRunCount(thread);
  const baseItems = Number(entry?.rotatedAtItemCount ?? 0);
  const baseRuns = Number(entry?.rotatedAtRunCount ?? 0);
  const itemCount = Math.max(0, totalItemCount - baseItems);
  const runCount = Math.max(0, totalRunCount - baseRuns);
  if (roleKey === 'delegator') {
    const maxItems = thresholds.delegator?.maxItems ?? DEFAULT_THRESHOLDS.delegator.maxItems;
    const maxRuns = thresholds.delegator?.maxRuns ?? DEFAULT_THRESHOLDS.delegator.maxRuns;
    if (itemCount >= maxItems || runCount >= maxRuns) {
      return { state: 'ROTATE_NEEDED', itemCount, runCount, maxItems, maxRuns };
    }
    return { state: 'OK', itemCount, runCount, maxItems, maxRuns };
  }
  if (roleKey.startsWith('workshop')) {
    const warnItems = thresholds.workshop?.warnItems ?? DEFAULT_THRESHOLDS.workshop.warnItems;
    const maxItems = thresholds.workshop?.maxItems ?? DEFAULT_THRESHOLDS.workshop.maxItems;
    if (itemCount >= maxItems) {
      return { state: 'ROTATE_NEEDED', itemCount, runCount, warnItems, maxItems };
    }
    if (itemCount >= warnItems) {
      return { state: 'WARN_ROTATE', itemCount, runCount, warnItems, maxItems };
    }
    return { state: 'OK', itemCount, runCount, warnItems, maxItems };
  }
  const maxItems = thresholds.orchestrator?.maxItems ?? DEFAULT_THRESHOLDS.orchestrator.maxItems;
  const maxRuns = thresholds.orchestrator?.maxRuns ?? DEFAULT_THRESHOLDS.orchestrator.maxRuns;
  if (itemCount >= maxItems || runCount >= maxRuns) {
    return { state: 'ROTATE_NEEDED', itemCount, runCount, maxItems, maxRuns };
  }
  return { state: 'OK', itemCount, runCount, maxItems, maxRuns };
}

function loadTrackedThreads(root, flags, state) {
  if (typeof flags['threads-json'] === 'string') {
    const raw = JSON.parse(fs.readFileSync(resolveRepoPath(root, flags['threads-json']), 'utf8'));
    const byId = {};
    for (const t of (raw.threads || raw)) {
      byId[t.threadId] = t;
    }
    return byId;
  }
  const listRes = callAcpMcp('t3_thread_list', { limit: 50 });
  const byId = {};
  for (const t of (listRes.threads || [])) {
    byId[t.threadId] = t;
  }
  const trackedIds = [];
  for (const key of ['delegator', 'team1', 'team2', 'team3', 'integration']) {
    const id = state?.threads?.[key]?.threadId;
    if (id) trackedIds.push(id);
  }
  for (const w of (state?.threads?.workshops || [])) {
    if (w?.threadId) trackedIds.push(w.threadId);
  }
  for (const id of trackedIds) {
    if (!byId[id] || typeof byId[id].runCount !== 'number') {
      try {
        const rd = callAcpMcp('t3_thread_read', { threadId: id, view: 'messages', limit: 1 });
        if (rd.thread) byId[id] = rd.thread;
      } catch {
        // Leave missing thread reported as NOT_FOUND below
      }
    }
  }
  return byId;
}

function cmdStatus(root, flags, state) {
  if (!state) {
    return { ok: false, code: 'STATE_MISSING', message: 'Missing docs/branch1/STUDIO-STATE.json' };
  }
  const ledger = cmdCheckLedger(root, flags, state);
  const thresholds = state.thresholds || DEFAULT_THRESHOLDS;
  const threadReports = [];
  let actionNeeded = !ledger.ok;

  if (hasT3AcpEnv(flags) || typeof flags['threads-json'] === 'string') {
    const byId = loadTrackedThreads(root, flags, state);
    const roles = ['delegator', 'team1', 'team2', 'team3', 'integration'];
    for (const role of roles) {
      const entry = state.threads?.[role];
      if (!entry?.threadId) {
        threadReports.push({ role, state: 'MISSING_CONFIG' });
        actionNeeded = true;
        continue;
      }
      const meta = byId[entry.threadId];
      if (!meta) {
        threadReports.push({ role, threadId: entry.threadId, state: 'NOT_FOUND' });
        actionNeeded = true;
        continue;
      }
      const evalRes = evaluateThreadThresholds(role, meta, thresholds, entry);
      if (evalRes.state !== 'OK') actionNeeded = true;
      threadReports.push({ role, threadId: entry.threadId, status: meta.status, ...evalRes });
    }
    for (const [idx, w] of (state.threads?.workshops || []).entries()) {
      if (!w?.threadId) continue;
      const meta = byId[w.threadId];
      if (!meta) {
        threadReports.push({ role: `workshop:${idx}`, threadId: w.threadId, state: 'NOT_FOUND' });
        continue;
      }
      const evalRes = evaluateThreadThresholds(`workshop:${idx}`, meta, thresholds, w);
      if (evalRes.state === 'ROTATE_NEEDED') actionNeeded = true;
      threadReports.push({ role: `workshop:${w.team || idx}`, threadId: w.threadId, status: meta.status, ...evalRes });
    }
  }

  return {
    ok: !actionNeeded,
    code: actionNeeded ? 'ACTION_NEEDED' : 'OK',
    ledger,
    threads: threadReports,
  };
}

function cmdPreDispatch(root, positionals, flags, state) {
  const team = positionals[0];
  if (!team) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: pre-dispatch <team> [--spec <file>] [--rounds <n>]' };
  }
  const checks = {};
  const failures = [];

  checks.ledger = cmdCheckLedger(root, flags, state);
  if (!checks.ledger.ok) failures.push(checks.ledger.code);

  if (flags.rounds !== undefined) {
    checks.loop = cmdCheckLoop([team, flags.rounds], flags, state);
    if (!checks.loop.ok) failures.push(checks.loop.code);
  }

  if (typeof flags.spec === 'string') {
    checks.approval = cmdCheckApproval(root, [flags.spec]);
    if (!checks.approval.ok) failures.push(checks.approval.code);
  }

  if ((hasT3AcpEnv(flags) || typeof flags['activity-json'] === 'string') && state?.threads?.delegator?.threadId) {
    checks.delegator = cmdCheckDelegator(root, flags, state);
    if (!checks.delegator.ok) failures.push(checks.delegator.code);
  }

  const delegateTeams = new Set(state?.orchestratorPolicy?.delegateRequiredFor || [...DELEGATE_ONLY_ORCHESTRATORS]);
  if (delegateTeams.has(team) && (
    typeof flags['orchestrator-activity-json'] === 'string'
    || (hasT3AcpEnv(flags) && state?.threads?.[team]?.threadId)
  )) {
    const orchFlags = { ...flags };
    if (typeof flags['orchestrator-activity-json'] === 'string') {
      orchFlags['activity-json'] = flags['orchestrator-activity-json'];
    } else {
      delete orchFlags['activity-json'];
    }
    checks.orchestrator = cmdCheckOrchestrator(root, [team], orchFlags, state);
    if (!checks.orchestrator.ok) failures.push(checks.orchestrator.code);
  }

  if (hasT3AcpEnv(flags) || typeof flags['threads-json'] === 'string') {
    const byId = loadTrackedThreads(root, flags, state);
    const thresholds = state?.thresholds || DEFAULT_THRESHOLDS;
    checks.rotation = {};
    for (const role of [team, 'delegator']) {
      const entry = state?.threads?.[role];
      const id = entry?.threadId;
      if (id && byId[id]) {
        const evalRes = evaluateThreadThresholds(role, byId[id], thresholds, entry);
        checks.rotation[role] = evalRes;
        if (evalRes.state === 'ROTATE_NEEDED') failures.push(`${role.toUpperCase()}_ROTATE_NEEDED`);
      }
    }
  }

  return {
    ok: failures.length === 0,
    code: failures.length === 0 ? 'ALLOW' : 'BLOCK',
    team,
    failures,
    checks,
  };
}

const POLICY_MAX_MID_ROUNDS = 2;
const CANONICAL_REVIEW_TEAMS = ['team1', 'team2', 'team3', 'integration'];

function cmdCheckReview(positionals, flags, state) {
  const cfg = state?.independentReview || {};

  // Reject bare boolean flags or empty strings on value parameters
  for (const key of ['max-mid-rounds', 'tier', 'mid-rounds', 'verdict']) {
    if (flags[key] === true || (typeof flags[key] === 'string' && flags[key].trim() === '')) {
      return {
        ok: false,
        code: 'USAGE_ERROR',
        message: `Flag --${key} requires a non-empty value.`,
      };
    }
  }

  let stateCap = POLICY_MAX_MID_ROUNDS;
  if (cfg.maxMidRounds !== undefined) {
    const parsedStateCap = Number(cfg.maxMidRounds);
    if (!Number.isInteger(parsedStateCap) || parsedStateCap < 0 || parsedStateCap > POLICY_MAX_MID_ROUNDS) {
      return {
        ok: false,
        code: 'INVALID_POLICY',
        maxMidRounds: cfg.maxMidRounds,
        policyCeiling: POLICY_MAX_MID_ROUNDS,
        message: `Invalid state maxMidRounds "${cfg.maxMidRounds}": must be an integer between 0 and ${POLICY_MAX_MID_ROUNDS}.`,
      };
    }
    stateCap = parsedStateCap;
  }

  const rawMax = flags['max-mid-rounds'] !== undefined ? flags['max-mid-rounds'] : stateCap;
  const maxMidRounds = Number(rawMax);
  if (!Number.isInteger(maxMidRounds) || maxMidRounds < 0 || maxMidRounds > stateCap) {
    return {
      ok: false,
      code: 'INVALID_POLICY',
      maxMidRounds: rawMax,
      policyCeiling: stateCap,
      message: `Invalid maxMidRounds "${rawMax}": must be an integer between 0 and ${stateCap} (hard policy ceiling).`,
    };
  }

  const configuredTeams = Array.isArray(cfg.mandatoryFor) ? cfg.mandatoryFor.filter((t) => typeof t === 'string' && t.trim()) : [];
  const mandatoryTeams = [...new Set([...CANONICAL_REVIEW_TEAMS, ...configuredTeams])];

  if (flags.sprint4 || positionals[0] === 'all') {
    const reviews = cfg.sprint4Reviews || {};
    const missing = [];
    const violations = [];
    for (const t of mandatoryTeams) {
      const rec = reviews[t];
      if (!rec || typeof rec !== 'object') {
        missing.push(t);
        continue;
      }
      const tier = typeof rec.tier === 'string' ? rec.tier.toLowerCase() : '';
      if (tier !== 'eco' && tier !== 'mid') {
        violations.push({ team: t, code: 'INVALID_REVIEW_TIER', tier: rec.tier ?? null });
      }
      const rawMid = rec.midRounds !== undefined ? rec.midRounds : (tier === 'mid' ? 1 : 0);
      if (typeof rawMid !== 'number' || !Number.isInteger(rawMid) || rawMid < 0) {
        violations.push({ team: t, code: 'INVALID_MID_ROUNDS', midRounds: rawMid ?? null });
      } else if (tier === 'mid' && rawMid < 1) {
        violations.push({ team: t, code: 'INVALID_MID_ROUNDS', midRounds: rawMid, message: 'tier "mid" must record midRounds >= 1' });
      } else if (rawMid > maxMidRounds) {
        violations.push({ team: t, code: 'MID_ROUNDS_EXCEEDED', midRounds: rawMid, maxMidRounds });
      }
      if (rec.verdict !== 'APPROVE') {
        violations.push({ team: t, code: 'REVIEW_NOT_APPROVED', verdict: rec.verdict ?? null });
      }
    }
    if (missing.length > 0 || violations.length > 0) {
      return {
        ok: false,
        code: missing.length > 0 ? 'REVIEWS_INCOMPLETE' : 'REVIEW_GATE_FAILED',
        missing,
        violations,
        maxMidRounds,
      };
    }
    return { ok: true, code: 'ALL_REVIEWS_APPROVED', teams: mandatoryTeams, maxMidRounds };
  }

  const team = positionals[0];
  if (!team) {
    return {
      ok: false,
      code: 'USAGE_ERROR',
      message: 'Usage: check-review <team|all> [--tier eco|mid] [--mid-rounds <n>] [--verdict APPROVE|REQUEST_CHANGES | --precheck] [--sprint4]',
    };
  }
  const tier = flags.tier !== undefined ? String(flags.tier).toLowerCase() : 'eco';
  if (tier !== 'eco' && tier !== 'mid') {
    return { ok: false, code: 'INVALID_REVIEW_TIER', team, tier, message: `Invalid review tier "${tier}" (expected "eco" or "mid").` };
  }
  const rawMid = flags['mid-rounds'] !== undefined ? flags['mid-rounds'] : (tier === 'mid' ? 1 : 0);
  const midRounds = Number(rawMid);
  if (!Number.isInteger(midRounds) || midRounds < 0 || (tier === 'mid' && midRounds < 1)) {
    return { ok: false, code: 'USAGE_ERROR', message: `Invalid --mid-rounds value: ${rawMid} (expected integer >= ${tier === 'mid' ? 1 : 0} for tier "${tier}").` };
  }
  if (midRounds > maxMidRounds) {
    return {
      ok: false,
      code: 'MID_ROUNDS_EXCEEDED',
      team,
      tier,
      midRounds,
      maxMidRounds,
      message: `Team "${team}" used ${midRounds} mid $committee rounds (max ${maxMidRounds}). Escalate to exception auditor or user.`,
    };
  }
  if (flags.verdict === undefined) {
    if (flags.precheck === true) {
      return { ok: true, code: 'REVIEW_POLICY_OK', team, tier, midRounds, maxMidRounds };
    }
    return {
      ok: false,
      code: 'VERDICT_MISSING',
      team,
      tier,
      midRounds,
      maxMidRounds,
      message: `Missing required --verdict APPROVE|REQUEST_CHANGES for "${team}" (pass --precheck only for pre-review policy checks).`,
    };
  }
  const verdict = String(flags.verdict).toUpperCase();
  if (verdict !== 'APPROVE' && verdict !== 'REQUEST_CHANGES') {
    return { ok: false, code: 'INVALID_VERDICT', team, verdict, message: `Invalid verdict "${verdict}" (expected APPROVE or REQUEST_CHANGES).` };
  }
  if (verdict !== 'APPROVE') {
    return {
      ok: false,
      code: 'REVIEW_REQUEST_CHANGES',
      team,
      tier,
      midRounds,
      maxMidRounds,
      verdict,
      message: `Independent review returned REQUEST_CHANGES for "${team}". Fix findings and verify per severity-scaled policy (0-1 major: tests; 2-3: fresh eco; 4+/critical: fresh mid up to maxMidRounds=${maxMidRounds}).`,
    };
  }
  return { ok: true, code: 'REVIEW_APPROVED', team, tier, midRounds, maxMidRounds, verdict };
}

function cmdRotatePayload(root, positionals, flags, state) {
  const role = positionals[0];
  if (!role) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: rotate-payload <role>' };
  }
  const maxLines = Number(flags['max-lines'] ?? state?.thresholds?.maxStateLines ?? DEFAULT_THRESHOLDS.maxStateLines);
  const relState = `docs/branch1/state/${role}.md`;
  const absState = path.join(root, relState);
  if (!fs.existsSync(absState)) {
    return { ok: false, code: 'STATE_FILE_MISSING', role, file: relState, message: `Missing state file: ${absState}` };
  }
  const lines = countLines(fs.readFileSync(absState, 'utf8'));
  if (lines > maxLines) {
    return {
      ok: false,
      code: 'STATE_FILE_TOO_LONG',
      role,
      file: relState,
      lines,
      maxLines,
      message: `${relState} has ${lines} lines (max ${maxLines}). Trim before rotating.`,
    };
  }
  const delegateTeams = new Set(state?.orchestratorPolicy?.delegateRequiredFor || [...DELEGATE_ONLY_ORCHESTRATORS]);
  const reviewRule = 'Independent Review Team (Mandatory): after each worker batch, delegate an independent Review Orchestrator (antigravity/gemini-pro-orchestrator-neon high, explicitly authorized to spawn $committee panelists) to compile a self-contained Review Packet and run $committee eco (routine/fixes) or mid (complex/major). Severity-scaled follow-ups (always fresh panelists + orchestrator judgment): 0-1 major -> tests (eco if subtle); 2-3 -> fresh eco (mid if high-risk); 4+/critical -> fresh mid (hard cap maxMidRounds: 2, escalate after round 2). Verify with tools/studio-guard.mjs check-review.';
  let roleRules;
  if (role === 'delegator') {
    roleRules = 'Strict rule: router-only. Talk ONLY to Team 1/2/3 & Integration Orchestrators via t3_thread_send (<=120-word receipts). Never run shell, tests, pack, read code/PNGs, edit files, open user workshops, or call delegate_task. Orchestrators deliver user workshops, short probes, and Gate A clips directly via create_threads. Verify every team logged an Independent Review Team verdict (severity-scaled follow-ups, maxMidRounds: 2) before major gates.';
  } else if (role === 'integration') {
    roleRules = [
      'Sole owner of tools/pack.mjs, dist/inkpress/**, full test sweeps, cross-team tests (profile-rw, video-cli, class-shell-l3, studio-guard), STUDIO-LEDGER.md, STUDIO-STATE.json, tools/studio-guard.mjs, and Gate A/B.',
      'Parallel computeBudget: pure-Node --test-concurrency=6; Chromium/visual INKPRESS_MAX_BROWSERS=3 (burst 4 when MemAvailable >= 4.5 GiB) + --test-concurrency=3..4; keep >= 2 GiB RAM free.',
      'Delegate heavy renders and Gate B cold runs (antigravity/gemini-4-hydrogen high) via delegate_task.',
      reviewRule,
      'Rule #3 Direct-to-User Delivery: open a dedicated create_threads review thread for Gate A proof clips/demos passing YOUR threadId as return address (NEVER Delegator); send ONLY <=120-word receipt + link + artifact path to Delegator v2.',
      'Audit check-delegator and check-orchestrator (team1/team2/team3) at major phase handoffs; reset auditSincePosition to -1 when rotating any team thread via freshContext: true.',
    ].join('\n');
  } else if (delegateTeams.has(role)) {
    roleRules = [
      `Delegate-first (team "${role}"): NEVER edit source/docs/tests directly (ONLY ${relState} and studio-guard.mjs CLI checks); spawn delegate_task workers strictly per workerRouting in STUDIO-STATE.json, running pre-dispatch / snapshot / check-scope around worker runs.`,
      reviewRule,
      'Rule #3 Direct-to-User Delivery: open dedicated create_threads for user workshops & short probes passing YOUR threadId as return address (NEVER Delegator); send ONLY <=120-word receipt + link + artifact path to Delegator v2.',
      'Parallel computeBudget: pure-Node --test-concurrency=6; Chromium/visual INKPRESS_MAX_BROWSERS=3 (burst 4 when MemAvailable >= 4.5 GiB) + --test-concurrency=3..4; 3-4 parallel sharded renders keeping >= 2 GiB RAM free.',
    ].join('\n');
  } else {
    roleRules = 'Stay strictly within your ownership globs in STUDIO-STATE.json and run node tools/studio-guard.mjs pre-dispatch/check-scope around worker runs.';
  }
  const writingStandard = 'Standing Plugin Optimal-Writing Standard (ALL plugin files, old & new): single-source, tight, generalizing prose — update by replacing/tightening in place (NEVER pile new instructions onto stale fluff) with zero quality/signal loss.';
  const prompt = [
    `Fresh-context rotation for role "${role}".`,
    `Read ONLY these compact governance files first:`,
    `1. docs/branch1/STUDIO-LEDGER.md`,
    `2. docs/branch1/STUDIO-STATE.json`,
    `3. ${relState}`,
    roleRules,
    writingStandard,
  ].join('\n');
  return {
    ok: true,
    code: 'ROTATE_PAYLOAD_READY',
    role,
    stateFile: relState,
    lines,
    maxLines,
    prompt,
  };
}

function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const cmd = positionals[0];
  const rest = positionals.slice(1);
  const root = typeof flags.root === 'string' ? path.resolve(flags.root) : DEFAULT_ROOT;
  const { state } = loadState(root, typeof flags.state === 'string' ? flags.state : null);

  let result;
  switch (cmd) {
    case 'stamp-approval':
      result = cmdStampApproval(root, rest, flags);
      break;
    case 'check-approval':
      result = cmdCheckApproval(root, rest);
      break;
    case 'check-ledger':
      result = cmdCheckLedger(root, flags, state);
      break;
    case 'check-loop':
      result = cmdCheckLoop(rest, flags, state);
      break;
    case 'check-review':
      result = cmdCheckReview(rest, flags, state);
      break;
    case 'snapshot':
      result = cmdSnapshot(root, rest, flags);
      break;
    case 'check-scope':
      result = cmdCheckScope(root, rest, flags, state);
      break;
    case 'check-delegator':
      result = cmdCheckDelegator(root, flags, state);
      break;
    case 'check-orchestrator':
      result = cmdCheckOrchestrator(root, rest, flags, state);
      break;
    case 'status':
      result = cmdStatus(root, flags, state);
      break;
    case 'pre-dispatch':
      result = cmdPreDispatch(root, rest, flags, state);
      break;
    case 'rotate-payload':
      result = cmdRotatePayload(root, rest, flags, state);
      break;
    default:
      result = {
        ok: false,
        code: 'USAGE_ERROR',
        message: 'Subcommands: stamp-approval, check-approval, check-ledger, check-loop, check-review, snapshot, check-scope, check-delegator, check-orchestrator, status, pre-dispatch, rotate-payload',
      };
  }

  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

main();
