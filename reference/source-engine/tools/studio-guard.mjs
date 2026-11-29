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
  '.studio/NORTH-STAR.md',
  '.studio/DECISIONS.md',
  '.studio/manifest.json',
]);

const DELEGATE_ONLY_ORCHESTRATORS = new Set(['team1', 'team2', 'team3', 'integration']);

const DEFAULT_THRESHOLDS = {
  delegator: { maxItems: 50, maxRuns: 8 },
  orchestrator: { maxItems: 80, maxRuns: 10 },
  workshop: { warnItems: 100, maxItems: 140 },
  maxFixRounds: 2,
  maxLedgerLines: 120,
  maxStateLines: 60,
  maxWriteFilesPerBrief: 8,
};

const READ_ONLY_INSPECTION_CMDS = new Set([
  'grep',
  'egrep',
  'fgrep',
  'rg',
  'ls',
  'head',
  'tail',
  'wc',
  'stat',
  'file',
  'pwd',
  'date',
  'free',
  'nproc',
  'echo',
  'true',
  'false',
  'cat',
]);
const READ_ONLY_GIT_SUBCOMMANDS = new Set(['status', 'diff', 'log', 'rev-parse', 'show', 'ls-files']);
const GIT_SAFE_BOOL_FLAGS = new Set([
  '-P',
  '--no-pager',
  '--literal-pathspecs',
  '--glob-pathspecs',
  '--noglob-pathspecs',
  '--icase-pathspecs',
  '--no-optional-locks',
]);
const GIT_SAFE_SUBCOMMAND_FLAGS = new Set([
  '--short', '-s', '--porcelain', '--porcelain=v1', '--porcelain=v2',
  '--stat', '--name-only', '--name-status', '--cached', '--staged',
  '--unified', '-U', '--oneline', '--abbrev-ref', '--verify', '-uall', '-uno',
]);
const RG_SAFE_BOOL_FLAGS = new Set([
  '-n', '-H', '-i', '-S', '-F', '-w', '-l', '-c', '-o', '-q', '-v',
  '--line-number', '--no-heading', '--with-filename', '--files', '--files-with-matches',
  '--hidden', '--no-ignore', '--fixed-strings', '--ignore-case', '--smart-case',
]);
const RG_STRING_FLAGS = new Set(['-g', '--glob', '-t', '--type', '-e', '--regexp']);
const RG_NUMBER_FLAGS = new Set(['-A', '-B', '-C', '--max-count', '-m']);
const ORCHESTRATOR_GUARD_SUBCOMMANDS = new Set([
  'check-north-star', 'check-brief', 'release-lease', 'check-scope', 'snapshot',
  'check-ledger', 'check-loop', 'check-review', 'check-approval', 'check-delegator',
  'check-orchestrator', 'status', 'pre-dispatch', 'rotate-payload',
]);
const SHELL_EXPANSION_CHARS_RE = /[$`~*?\[\]{}]/;
const ENV_ASSIGN_RE = /^[A-Za-z_][A-Za-z0-9_]*=/;
const REDIR_WITH_FD_RE = /^(\d+)(<<<|<<-|<<|<>|<&|<|>>|>\||>&|>)/;
const REDIR_NO_FD_RE = /^(<<<|<<-|<<|<>|<&|<|&>>|&>|>>|>\||>&|>)/;
const CREATED_AT_LINE_RE = /^Created At:\s+\d{4}-\d{2}-\d{2}T\S+$/;
const COMPLETED_AT_LINE_RE = /^Completed At:\s+\d{4}-\d{2}-\d{2}T\S+$/;
const EXITED_LINE_RE = /^Command exited with code -?\d+\.?$/;
const OUTPUT_LABEL_RE = /^(?:Command output:|\[Earlier output truncated\])$/;
const T3_EXECUTION_TERMINATOR_RE = /^(?:Command output:|Tool is running as a background task\b.*|Log:)$/;
const ORCHESTRATOR_ACP_TOOLS = new Set([
  'orchestrator_capabilities', 'delegate_task', 't3_thread_read', 't3_thread_send',
  't3_thread_list', 't3_thread_update', 't3_thread_organize', 't3_queue',
  'task_status', 'task_cancel', 'create_threads',
]);

const TIER_LEVEL = {
  l0: 0,
  l1: 1,
  l2: 2,
  eco: 2,
  l3: 3,
  mid: 3,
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

function hydrateTruncatedCommand(threadId, item) {
  if (!item || item.type !== 'command_execution' || !item.textTruncated || !item.itemId || item.nextTextOffset == null) {
    return item;
  }
  if (typeof item.command === 'string' && item.command.trim()) {
    return item;
  }
  let text = String(item.text || '');
  let nextOffset = item.nextTextOffset;
  for (let chunk = 0; chunk < 5 && nextOffset != null; chunk += 1) {
    const res = callAcpMcp('t3_thread_read', {
      threadId,
      view: 'activity',
      itemId: item.itemId,
      textOffset: nextOffset,
      maxCharsPerItem: 20000,
    });
    const nextItem = res.items?.[0];
    if (!nextItem || typeof nextItem.text !== 'string' || nextItem.text.length === 0) break;
    text += nextItem.text;
    nextOffset = nextItem.nextTextOffset;
    if (!nextItem.textTruncated) {
      return { ...item, text, textTruncated: false, nextTextOffset: nextOffset };
    }
  }
  return { ...item, text, nextTextOffset: nextOffset };
}

function fetchThreadActivity(threadId, sincePos) {
  const items = [];
  let afterPosition = sincePos !== undefined ? Number(sincePos) : -1;
  for (let page = 0; page < 20; page += 1) {
    const res = callAcpMcp('t3_thread_read', {
      threadId,
      view: 'activity',
      afterPosition,
      limit: 100,
      maxCharsPerItem: 2000,
    });
    const batch = res.items || [];
    for (const item of batch) {
      items.push(hydrateTruncatedCommand(threadId, item));
    }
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

const realpathNative = fs.realpathSync.native || fs.realpathSync;

function hasParentTraversalSegment(rawPath) {
  return String(rawPath || '').split(/[\\/]+/).includes('..');
}

function resolveRealPathWithFallback(targetPath, depth = 0) {
  if (depth > 40) return null;
  const raw = String(targetPath || '');
  if (!raw || raw.includes('\0') || hasParentTraversalSegment(raw)) return null;
  let current = path.resolve(raw);
  const tail = [];
  while (true) {
    try {
      const realAncestor = realpathNative(current);
      if (tail.some((seg) => seg === '..')) return null;
      return tail.length === 0 ? realAncestor : path.join(realAncestor, ...tail);
    } catch (err) {
      if (err?.code !== 'ENOENT' && err?.code !== 'ENOTDIR') return null;
      let st = null;
      try {
        st = fs.lstatSync(current);
      } catch (lerr) {
        if (lerr?.code !== 'ENOENT' && lerr?.code !== 'ENOTDIR') return null;
      }
      if (st) {
        if (!st.isSymbolicLink()) return null;
        const linkTarget = fs.readlinkSync(current);
        let cur = path.isAbsolute(linkTarget)
          ? path.parse(linkTarget).root
          : resolveRealPathWithFallback(path.dirname(current), depth + 1);
        if (!cur) return null;
        for (const seg of linkTarget.split(path.sep).filter(Boolean)) {
          if (seg === '.') continue;
          if (seg === '..') {
            cur = resolveRealPathWithFallback(cur, depth + 1);
            if (!cur) return null;
            cur = path.dirname(cur);
          } else {
            cur = path.join(cur, seg);
          }
        }
        const resolvedReal = resolveRealPathWithFallback(cur, depth + 1);
        if (!resolvedReal) return null;
        return tail.length === 0 ? resolvedReal : path.join(resolvedReal, ...tail);
      }
      const parent = path.dirname(current);
      if (parent === current) return null;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

function resolveLeaseDir(root, state) {
  const raw = typeof state?.intentLock?.leaseDir === 'string' && state.intentLock.leaseDir.trim()
    ? state.intentLock.leaseDir
    : '/tmp/inkpress-studio-guard';
  const abs = path.resolve(root, raw);
  return resolveRealPathWithFallback(abs) || abs;
}

function checkLeaseContainment(rawPath, dirAbs, { allowEqual = false } = {}) {
  const target = String(rawPath || '');
  if (!target || target.includes('\0') || !path.isAbsolute(target) || hasParentTraversalSegment(target)) return false;
  const realDir = resolveRealPathWithFallback(path.resolve(dirAbs));
  if (!realDir || realDir === path.parse(realDir).root) return false;
  const realTarget = resolveRealPathWithFallback(target);
  if (!realTarget) return false;
  if (allowEqual && realTarget === realDir) return true;
  const prefix = realDir.endsWith(path.sep) ? realDir : `${realDir}${path.sep}`;
  return realTarget.startsWith(prefix) && realTarget.length > prefix.length;
}

function isPathStrictlyInsideDir(rawPath, dirAbs) {
  return checkLeaseContainment(rawPath, dirAbs, { allowEqual: false });
}

function isPathInsideOrEqualDir(rawPath, dirAbs) {
  return checkLeaseContainment(rawPath, dirAbs, { allowEqual: true });
}

function extractRawFileChangePath(item) {
  const textNorm = normalizeNewlines(String(item.text || ''));
  const firstNonEmpty = textNorm.split('\n').map((l) => l.trim()).find(Boolean);
  return firstNonEmpty || String(item.path || item.title || '').trim();
}

function extractFileChangePath(root, item) {
  const raw = extractRawFileChangePath(item);
  return raw ? normalizeRelPath(root, raw) : '';
}

function isCommentBoundary(str, idx) {
  return idx === 0 || ' \t\n;&|()<>'.includes(str[idx - 1]);
}

function parseHeredocDelimiter(line, startIdx) {
  let j = startIdx;
  while (j < line.length && (line[j] === ' ' || line[j] === '\t')) j += 1;
  let delimiter = '';
  let quoted = false;
  while (j < line.length) {
    const ch = line[j];
    if (ch === ' ' || ch === '\t' || ';|&<>()'.includes(ch)) break;
    if (ch === "'" || ch === '"') {
      quoted = true;
      const q = ch;
      j += 1;
      while (j < line.length && line[j] !== q) {
        if (q === '"' && line[j] === '\\' && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) {
          delimiter += line[j + 1];
          j += 2;
        } else {
          delimiter += line[j];
          j += 1;
        }
      }
      if (j >= line.length) return { delimiter: '', quoted, nextIdx: j, invalid: true };
      j += 1;
    } else if (ch === '\\') {
      quoted = true;
      if (j + 1 >= line.length) return { delimiter: '', quoted, nextIdx: j + 1, invalid: true };
      delimiter += line[j + 1];
      j += 2;
    } else {
      delimiter += ch;
      j += 1;
    }
  }
  return { delimiter, quoted, nextIdx: j, invalid: delimiter.length === 0 };
}

function scanHeredocsInLine(line, state = { inSingle: false, inDouble: false }) {
  let { inSingle, inDouble } = state;
  const heredocs = [];
  let hasTrailingBackslash = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inSingle) { if (ch === "'") inSingle = false; continue; }
    if (inDouble) {
      if (ch === '\\') { if (i + 1 >= line.length) hasTrailingBackslash = true; else i += 1; }
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '\\') { if (i + 1 >= line.length) hasTrailingBackslash = true; else i += 1; continue; }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '#' && isCommentBoundary(line, i)) break;
    if (ch === '<' && line[i + 1] === '<') {
      if (line[i + 2] === '<') { i += 2; continue; }
      const stripTabs = line[i + 2] === '-';
      const opLen = stripTabs ? 3 : 2;
      const parsed = parseHeredocDelimiter(line, i + opLen);
      if (parsed.invalid) return { inSingle, inDouble, heredocs, hasTrailingBackslash, invalidHeredoc: true };
      heredocs.push({ stripTabs, quoted: parsed.quoted, delimiter: parsed.delimiter });
      i = Math.max(i + opLen - 1, parsed.nextIdx - 1);
    }
  }
  return { inSingle, inDouble, heredocs, hasTrailingBackslash, invalidHeredoc: false };
}

function isActivityOutputFooter(lines, idx, hasDollarPrompt) {
  const line = lines[idx];
  const next = lines[idx + 1];
  if (CREATED_AT_LINE_RE.test(line)) {
    if (COMPLETED_AT_LINE_RE.test(next)) {
      const terminator = lines[idx + 2];
      return EXITED_LINE_RE.test(terminator) || T3_EXECUTION_TERMINATOR_RE.test(terminator)
        || (hasDollarPrompt && (terminator === undefined || (terminator === '' && idx + 3 === lines.length)));
    }
    // Older activity records omit Completed At.
    return T3_EXECUTION_TERMINATOR_RE.test(next)
      || (EXITED_LINE_RE.test(next) && isActivityOutputFooter(lines, idx + 1, hasDollarPrompt));
  }
  if (EXITED_LINE_RE.test(line)) {
    let k = idx + 1;
    while (k < lines.length && lines[k].trim() === '') k += 1;
    return k >= lines.length || OUTPUT_LABEL_RE.test(lines[k]);
  }
  return hasDollarPrompt && line === '[Earlier output truncated]';
}

function extractActivityShellUnits(cmdText, { structured = false } = {}) {
  const text = String(cmdText || '');
  const prompt = /^[ \t]*\$ /;
  const hasDollarPrompt = !structured && prompt.test(text);
  const lines = (hasDollarPrompt ? text.replace(prompt, '') : text).split('\n');
  const units = [];
  let buf = '';
  let continued = false;
  let inSingle = false;
  let inDouble = false;
  let pendingHeredocs = [];
  let pendingSegments = [];
  let pendingOperator = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!structured && !buf && !inSingle && !inDouble && !continued && !pendingOperator && isActivityOutputFooter(lines, i, hasDollarPrompt)) {
      break;
    }
    const scan = scanHeredocsInLine(line, { inSingle, inDouble });
    if (scan.invalidHeredoc) return { indeterminate: true, units: [] };
    ({ inSingle, inDouble } = scan);
    pendingHeredocs.push(...scan.heredocs);
    const piece = scan.hasTrailingBackslash ? line.slice(0, -1) : line;
    buf = buf === '' && !continued ? piece : (continued ? buf + piece : `${buf}\n${piece}`);
    continued = scan.hasTrailingBackslash;
    if (!inSingle && !inDouble && !continued) {
      const parsed = parseShellSegments(buf, pendingOperator);
      if (!parsed) return { indeterminate: true, units: [] };
      buf = '';
      for (const segment of parsed.segments) pendingSegments.push(segment);
      pendingOperator = parsed.pendingOperator;
      if (pendingOperator) continue;

      const consumed = [];
      for (const hd of pendingHeredocs) {
        const bodyLines = [];
        let closed = false;
        while (i + 1 < lines.length) {
          i += 1;
          const hLine = lines[i];
          if ((hd.stripTabs ? hLine.replace(/^\t+/, '') : hLine) === hd.delimiter) { closed = true; break; }
          bodyLines.push(hLine);
        }
        if (!closed) return { indeterminate: true, units: [] };
        consumed.push({ ...hd, body: bodyLines.join('\n'), closed: true });
      }
      units.push({ segments: pendingSegments, heredocs: consumed });
      pendingSegments = [];
      pendingHeredocs = [];
    }
  }
  if (buf || continued || pendingOperator || pendingHeredocs.length > 0) return { indeterminate: true, units: [] };
  return { indeterminate: false, units };
}

function scanBalancedParen(text, openIdx) {
  let depth = 1;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  for (let i = openIdx + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (inSingle) { if (ch === "'") inSingle = false; continue; }
    if (inDouble) {
      if (ch === '\\' && i + 1 < text.length) i += 1;
      else if (ch === '"') inDouble = false;
      else if (ch === '$' && text[i + 1] === '(') {
        const nested = scanBalancedParen(text, i + 1);
        if (!nested.closed) return { endIdx: text.length - 1, closed: false };
        i = nested.endIdx;
      }
      continue;
    }
    if (inBacktick) {
      if (ch === '\\' && i + 1 < text.length) i += 1;
      else if (ch === '`') inBacktick = false;
      continue;
    }
    if (ch === '\\' && i + 1 < text.length) { i += 1; continue; }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '`') { inBacktick = true; continue; }
    if (ch === '#' && isCommentBoundary(text, i)) { while (i < text.length && text[i] !== '\n') i += 1; continue; }
    if (ch === '(') depth += 1;
    else if (ch === ')' && --depth === 0) return { endIdx: i, closed: true };
  }
  return { endIdx: text.length - 1, closed: false };
}

function hasUnquotedSubst(text) {
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\\' && i + 1 < text.length) { i += 1; continue; }
    if ((text[i] === '$' && text[i + 1] === '(') || text[i] === '`') return true;
  }
  return false;
}

function parseShellSegments(text, pendingOperator) {
  const segments = [];
  const newSegment = () => ({ argv: [], rawArgv: [], argExpansions: [], redirects: [], parenInner: null, isPiped: false });
  let seg = newSegment();
  let hasContent = false;
  let i = 0;
  const isEmptySeg = () => seg.argv.length === 0 && seg.redirects.length === 0 && seg.parenInner === null;
  const isPipe = (sep) => sep === '|' || sep === '|&';

  const flush = (sep) => {
    if (isEmptySeg()) return sep === '\n' || !sep;
    if (sep === '&') return false;
    seg.isPiped = isPipe(pendingOperator) || isPipe(sep);
    segments.push(seg);
    seg = newSegment();
    pendingOperator = isPipe(sep) || sep === '&&' || sep === '||' ? sep : null;
    return true;
  };

  const readToken = () => {
    const start = i;
    let value = '';
    let inSingle = false;
    let inDouble = false;
    let expands = false;
    while (i < text.length) {
      const ch = text[i];
      if (inSingle) { if (ch === "'") inSingle = false; else value += ch; i += 1; continue; }
      if ((ch === '$' && text[i + 1] === '(') || ch === '`') return null;
      if (inDouble) {
        if (ch === '\\' && i + 1 < text.length && '"\\$`\n'.includes(text[i + 1])) {
          if (text[i + 1] !== '\n') value += text[i + 1];
          i += 2;
          continue;
        }
        if (ch === '"') inDouble = false;
        else {
          if (ch === '$') expands = true;
          value += ch;
        }
        i += 1;
        continue;
      }
      if (ch === '\\') {
        if (i + 1 >= text.length) return null;
        if (text[i + 1] !== '\n') value += text[i + 1];
        i += 2;
        continue;
      }
      if (ch === "'") { inSingle = true; i += 1; continue; }
      if (ch === '"') { inDouble = true; i += 1; continue; }
      if ((ch === '<' || ch === '>') && text[i + 1] === '(') return null;
      if (' \t\n<>&|;()'.includes(ch)) break;
      if (SHELL_EXPANSION_CHARS_RE.test(ch)) expands = true;
      value += ch;
      i += 1;
    }
    return inSingle || inDouble ? null : { value, raw: text.slice(start, i), expands };
  };

  while (i < text.length) {
    const ch = text[i];
    if (ch === '\n') { if (!flush('\n')) return null; i += 1; continue; }
    if (ch === ' ' || ch === '\t') { i += 1; continue; }
    if (ch === '#') { while (i < text.length && text[i] !== '\n') i += 1; continue; }
    hasContent = true;

    if (ch === '(') {
      if (!isEmptySeg()) return null;
      const close = scanBalancedParen(text, i);
      if (!close.closed) return null;
      seg.parenInner = text.slice(i + 1, close.endIdx);
      i = close.endIdx + 1;
      while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i += 1;
      if (i < text.length && !'\n;&|'.includes(text[i]) && text[i] !== '#') return null;
      continue;
    }
    if (ch === ')' || ((ch === '<' || ch === '>') && text[i + 1] === '(')) return null;

    if (ch === ';' || (ch === '&' && !text.startsWith('&>', i)) || ch === '|') {
      const sep = (ch === ';' && text[i + 1] === ';') || (ch === '&' && text[i + 1] === '&')
        || (ch === '|' && (text[i + 1] === '|' || text[i + 1] === '&')) ? text.slice(i, i + 2) : ch;
      if (!flush(sep)) return null;
      i += sep.length;
      continue;
    }

    const slice = text.slice(i);
    const fm = slice.match(REDIR_WITH_FD_RE);
    const nm = fm ? null : slice.match(REDIR_NO_FD_RE);
    if (fm || nm) {
      const op = fm ? fm[2] : nm[1];
      i += fm ? fm[0].length : nm[0].length;
      while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i += 1;
      const tok = readToken();
      if (!tok || !tok.raw) return null;
      const isHeredoc = op === '<<' || op === '<<-';
      const isFdDup = (op === '>&' || op === '<&') && /^(?:\d+|-)$/.test(tok.value);
      const isInput = op === '<' || op === '<<<' || op === '<&' || op === '<>';
      const isWrite = op === '<>' || op === '>' || op === '>>' || op === '>|' || op === '&>' || op === '&>>' || (op === '>&' && !isFdDup);
      seg.redirects.push({ op, fd: fm?.[1], target: tok.value, isWrite, isHeredoc, isInput });
      continue;
    }

    const tok = readToken();
    if (!tok || !tok.raw) return null;
    seg.argv.push(tok.value);
    seg.rawArgv.push(tok.raw);
    seg.argExpansions.push(tok.expands);
  }
  if (!flush('') || (segments.length === 0 && hasContent)) return null;
  return { segments, pendingOperator };
}

function trustedExecutableName(executable) {
  if (executable === process.execPath) return 'node';
  if (!executable.includes('/')) return executable;
  return executable.match(/^\/(?:usr\/(?:local\/)?bin|bin)\/([^/]+)$/)?.[1] || '';
}

function isStudioGuardScriptArg(arg, root, cwd) {
  if (!arg || arg.startsWith('-') || hasParentTraversalSegment(arg)) return false;
  if (!path.isAbsolute(arg)) {
    const realRoot = resolveRealPathWithFallback(root);
    if (!realRoot || (cwd !== realRoot && !cwd.startsWith(`${realRoot}${path.sep}`))) return false;
  }
  const realArg = resolveRealPathWithFallback(path.resolve(cwd, arg));
  const realExpected = resolveRealPathWithFallback(path.join(root, 'tools/studio-guard.mjs'));
  return Boolean(realArg && realExpected && realArg === realExpected);
}

function isLiteralShellPath(target) {
  return target === target.trim() && !SHELL_EXPANSION_CHARS_RE.test(target) && !/\p{Cc}/u.test(target);
}

function isSafeGuardInvocation(args, cwd, leaseDir) {
  if (!ORCHESTRATOR_GUARD_SUBCOMMANDS.has(args[0])) return false;
  if (args.some((arg) => /^--(?:offline-dev|config-dir)(?:=|$)/.test(arg))) return false;
  for (let i = 1; i < args.length; i += 1) {
    const flag = args[i].match(/^--(?:lease-dir|snapshot-dir)(?:=(.*))?$/s);
    if (!flag) continue;
    const dir = flag[1] ?? args[++i];
    if (!dir || (flag[1] === undefined && dir.startsWith('--'))
      || !isLiteralShellPath(dir) || hasParentTraversalSegment(dir)) return false;
    if (!isPathInsideOrEqualDir(path.resolve(cwd, dir), leaseDir)) return false;
  }
  return true;
}

function isReadOnlyGitCommand(args) {
  let subcmdIdx = -1;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('-')) { subcmdIdx = i; break; }
    if (GIT_SAFE_BOOL_FLAGS.has(arg)) continue;
    if (arg === '-C') { if (i + 1 >= args.length) return false; i += 1; continue; }
    if (/^-C.+/.test(arg)) continue;
    return false;
  }
  if (subcmdIdx === -1) return false;
  const subcmd = args[subcmdIdx];
  const rest = args.slice(subcmdIdx + 1);
  if (subcmd === 'branch') return rest.length === 1 && rest[0] === '--show-current';
  if (!READ_ONLY_GIT_SUBCOMMANDS.has(subcmd)) return false;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--') break;
    if (!arg.startsWith('-') || GIT_SAFE_SUBCOMMAND_FLAGS.has(arg)) continue;
    if (/^(?:-n|-U|--unified=)\d+$/.test(arg)) continue;
    if (arg === '-n' && /^\d+$/.test(rest[i + 1])) { i += 1; continue; }
    return false;
  }
  return true;
}

function isReadOnlyRgCommand(args) {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--') break;
    if (arg === '-' || !arg.startsWith('-') || RG_SAFE_BOOL_FLAGS.has(arg)) continue;
    if (/^-[ABCm]\d+$/.test(arg)) continue;
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    if (!RG_STRING_FLAGS.has(flag) && !RG_NUMBER_FLAGS.has(flag)) return false;
    const value = eq === -1 ? args[++i] : arg.slice(eq + 1);
    if (value === undefined || (eq === -1 && value.startsWith('-'))) return false;
    if (RG_NUMBER_FLAGS.has(flag) && !/^\d+$/.test(value)) return false;
  }
  return true;
}

function isAllowedAcpInvocation(seg, heredocs) {
  const [env, node, entrypoint, cmd] = seg.rawArgv;
  if (env !== 'ELECTRON_RUN_AS_NODE=1' || node !== '"$T3_ACP_MCP_NODE"'
    || entrypoint !== '${T3_ACP_MCP_ENTRYPOINT:+"$T3_ACP_MCP_ENTRYPOINT"}' || cmd !== 'acp-mcp-call'
    || !ORCHESTRATOR_ACP_TOOLS.has(seg.argv[4]) || seg.argv.length > 6 || seg.isPiped
    || seg.argExpansions.slice(4).some(Boolean)) return false;

  let json = seg.argv[5];
  if (heredocs.length > 0) {
    const [heredoc] = heredocs;
    const [redirect] = seg.redirects;
    if (json !== '-' || heredocs.length !== 1 || !heredoc.quoted || !heredoc.closed
      || seg.redirects.length !== 1 || redirect.op !== '<<' || (redirect.fd && redirect.fd !== '0')) return false;
    json = heredoc.body;
  } else if (seg.redirects.length > 0 || json === '-') {
    return false;
  }

  if (json === undefined) return true;
  try {
    JSON.parse(json);
    return true;
  } catch {
    return false;
  }
}

function isAllowedSegment(seg, heredocs, opts) {
  if (seg.parenInner !== null) {
    return heredocs.length === 0 && seg.parenInner.trim().length > 0 && !isForbiddenShellScript(seg.parenInner, opts);
  }
  const { argv } = seg;
  if (argv.length === 0) return false;
  if (ENV_ASSIGN_RE.test(argv[0])) return isAllowedAcpInvocation(seg, heredocs);

  const cmdName = trustedExecutableName(argv[0]);
  if (!cmdName) return false;
  const expandsArgv = seg.argExpansions.some(Boolean);

  const writeRedirects = seg.redirects.filter((r) => r.isWrite && r.target !== '/dev/null');
  const writesAllInLease = writeRedirects.every((r) => isLiteralShellPath(r.target) && isPathStrictlyInsideDir(r.target, opts.leaseDir));
  const hasNonHeredocInput = seg.redirects.some((r) => !r.isHeredoc && r.isInput);

  if (heredocs.length > 0) {
    if (hasNonHeredocInput || seg.isPiped) return false;
    if (heredocs.some((hd) => !hd.closed || (!hd.quoted && hasUnquotedSubst(hd.body)))) return false;
    if (cmdName === 'cat') return argv.length === 1 && writeRedirects.length >= 1 && writesAllInLease;
    if (cmdName === 'tee') {
      let afterDash = false;
      const teeFiles = [];
      for (let i = 1; i < argv.length; i += 1) {
        const a = argv[i];
        if (!afterDash && a === '--') { afterDash = true; continue; }
        if (!afterDash && (a === '-a' || a === '--append')) continue;
        if (!afterDash && a.startsWith('-')) return false;
        teeFiles.push(a);
      }
      return teeFiles.length >= 1 && writesAllInLease
        && teeFiles.every((file) => isLiteralShellPath(file) && isPathStrictlyInsideDir(file, opts.leaseDir));
    }
    return false;
  }

  if (cmdName === 'node') {
    const cwd = resolveRealPathWithFallback(opts.cwd);
    return Boolean(cwd && writesAllInLease && !expandsArgv && isStudioGuardScriptArg(argv[1], opts.root, cwd)
      && isSafeGuardInvocation(argv.slice(2), cwd, opts.leaseDir));
  }
  if (READ_ONLY_INSPECTION_CMDS.has(cmdName)) {
    if (cmdName === 'cat') return writeRedirects.length === 0 && !seg.isPiped;
    if (cmdName === 'rg') return writesAllInLease && !expandsArgv && isReadOnlyRgCommand(argv.slice(1));
    if (cmdName === 'date') {
      for (const a of argv.slice(1)) {
        if (a === '--') break;
        if (a === '-s' || a === '--set' || a.startsWith('--set=')) return false;
      }
    }
    return writesAllInLease;
  }
  if (cmdName === 'git' && writeRedirects.length === 0) return !expandsArgv && isReadOnlyGitCommand(argv.slice(1));
  if (cmdName === 'mkdir' && writeRedirects.length === 0) {
    let afterDash = false;
    const dirs = [];
    for (let i = 1; i < argv.length; i += 1) {
      const a = argv[i];
      if (!afterDash && a === '--') { afterDash = true; continue; }
      if (!afterDash && (a === '-p' || a === '--parents')) continue;
      if (!afterDash && a.startsWith('-')) return false;
      dirs.push(a);
    }
    return dirs.length >= 1 && dirs.every((dir) => isLiteralShellPath(dir) && isPathInsideOrEqualDir(dir, opts.leaseDir));
  }
  return false;
}

function isForbiddenShellScript(scriptText, opts) {
  const { indeterminate, units } = extractActivityShellUnits(scriptText, { structured: Boolean(opts.structured) });
  if (indeterminate || (String(scriptText || '').trim() && units.length === 0)) return true;
  for (const unit of units) {
    let hdOffset = 0;
    for (const seg of unit.segments) {
      const count = seg.redirects.filter((r) => r.isHeredoc).length;
      if (!isAllowedSegment(seg, unit.heredocs.slice(hdOffset, hdOffset + count), opts)) return true;
      hdOffset += count;
    }
    if (hdOffset !== unit.heredocs.length) return true;
  }
  return false;
}

function isForbiddenOrchestratorCommand(cmdText, opts = {}) {
  const command = String(cmdText || '');
  if (!command.trim()) return true;
  const root = opts.root ? path.resolve(opts.root) : DEFAULT_ROOT;
  const rawLeaseDir = path.resolve(root, opts.leaseDir || '/tmp/inkpress-studio-guard');
  const leaseDir = resolveRealPathWithFallback(rawLeaseDir) || rawLeaseDir;
  const cwd = opts.cwd ?? root;
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return true;
  return isForbiddenShellScript(command, { root, cwd, leaseDir, structured: Boolean(opts.structured) });
}

function resolveAllowedOrchestratorWrites(root, team, state) {
  const byTeam = state?.orchestratorPolicy?.selfEditAllowedByTeam?.[team];
  if (Array.isArray(byTeam) && byTeam.length > 0) {
    return byTeam.map((p) => normalizeRelPath(root, p));
  }
  const pattern = state?.orchestratorPolicy?.selfEditAllowedPattern || 'docs/branch1/state/<team>.md';
  return [normalizeRelPath(root, pattern.replace('<team>', team))];
}

function inspectOrchestratorItems(root, team, items, sincePos, state) {
  const allowedList = resolveAllowedOrchestratorWrites(root, team, state);
  const allowedSet = new Set(allowedList);
  const allowedLabel = allowedList.join(', ');
  const leaseDir = resolveLeaseDir(root, state);
  const forbidLoops = Boolean(state?.orchestratorPolicy?.forbidDirectTestLoops);
  const filtered = items.filter((item) => item.position == null || Number(item.position) > sincePos);
  const violations = [];
  for (const item of filtered) {
    if (item.type === 'file_change') {
      const rawPath = extractRawFileChangePath(item);
      if (isPathStrictlyInsideDir(rawPath, leaseDir)) {
        continue;
      }
      const relPath = rawPath ? normalizeRelPath(root, rawPath) : '';
      if (!allowedSet.has(relPath)) {
        violations.push({
          position: item.position ?? null,
          code: 'ORCHESTRATOR_SELF_EDIT_FORBIDDEN',
          path: relPath || '(unknown)',
          allowedPath: allowedLabel,
          detail: String(item.text || '').slice(0, 140),
        });
      }
    } else if (forbidLoops && item.type === 'command_execution') {
      const hasStructuredCmd = typeof item.command === 'string' && item.command.trim().length > 0;
      const incomplete = !hasStructuredCmd && (item.textTruncated === true || item.truncated === true);
      const cmdText = hasStructuredCmd ? item.command :
        [item.text, item.title].find((value) => typeof value === 'string' && value.trim()) || '';
      if (incomplete || isForbiddenOrchestratorCommand(cmdText, { root, cwd: item.cwd, leaseDir, structured: hasStructuredCmd })) {
        let detail = cmdText.slice(0, 140);
        if (!cmdText.trim()) detail = 'Missing or empty auditable command';
        else if (incomplete) detail = 'Truncated activity record without a complete command.';
        violations.push({
          position: item.position ?? null,
          code: 'ORCHESTRATOR_SHELL_FORBIDDEN',
          detail,
        });
      }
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

function loadStudioManifest(root, state) {
  const rel = state?.intentLock?.manifestPath || '.studio/manifest.json';
  const abs = resolveRepoPath(root, rel);
  if (!fs.existsSync(abs)) {
    return { manifestPath: abs, manifest: null };
  }
  return { manifestPath: abs, manifest: JSON.parse(fs.readFileSync(abs, 'utf8')) };
}

function cmdCheckNorthStar(root, flags, state) {
  const { manifestPath, manifest } = loadStudioManifest(root, state);
  if (!manifest) {
    return {
      ok: false,
      code: 'MANIFEST_MISSING',
      message: `Missing Studio manifest: ${manifestPath}`,
    };
  }
  const errors = [];
  const expectedSha = typeof manifest.northStarSha256 === 'string' ? manifest.northStarSha256.trim() : '';
  if (!/^[0-9a-f]{64}$/.test(expectedSha)) {
    errors.push({ code: 'NORTH_STAR_UNLOCKED', message: 'manifest.northStarSha256 missing or invalid; run studio guard north-star lock' });
  }
  const nsRel = manifest.northStarPath || state?.intentLock?.northStarPath || '.studio/NORTH-STAR.md';
  const nsAbs = resolveRepoPath(root, nsRel);
  let actualSha = null;
  if (!fs.existsSync(nsAbs)) {
    errors.push({ code: 'NORTH_STAR_MISSING', file: nsRel, message: `Missing North Star: ${nsRel}` });
  } else {
    const rawBuf = fs.readFileSync(nsAbs);
    actualSha = crypto.createHash('sha256').update(rawBuf).digest('hex');
    if (expectedSha && actualSha !== expectedSha) {
      errors.push({
        code: 'NORTH_STAR_SHA_MISMATCH',
        file: nsRel,
        expectedSha,
        actualSha,
        message: `${nsRel} drifted from locked SHA-256. Record change in DECISIONS.md and re-lock.`,
      });
    }
  }

  const decRel = manifest.decisionsPath || state?.intentLock?.decisionsPath || '.studio/DECISIONS.md';
  const decAbs = resolveRepoPath(root, decRel);
  let decisionsBytes = 0;
  if (!fs.existsSync(decAbs)) {
    errors.push({ code: 'DECISIONS_MISSING', file: decRel, message: `Missing append-only decisions log: ${decRel}` });
  } else {
    const decBuf = fs.readFileSync(decAbs);
    decisionsBytes = decBuf.length;
    const baseBytes = Number(manifest.decisionsBaselineBytes);
    const prefixSha = manifest.decisionsPrefixSha256;
    if (Number.isInteger(baseBytes) && baseBytes > 0 && typeof prefixSha === 'string' && /^[0-9a-f]{64}$/.test(prefixSha)) {
      if (decBuf.length < baseBytes) {
        errors.push({
          code: 'DECISIONS_TRUNCATED',
          file: decRel,
          actualBytes: decBuf.length,
          baselineBytes: baseBytes,
          message: `${decRel} was truncated below baseline (${decBuf.length} < ${baseBytes}).`,
        });
      } else {
        const actualPrefix = crypto.createHash('sha256').update(decBuf.subarray(0, baseBytes)).digest('hex');
        if (actualPrefix !== prefixSha) {
          errors.push({
            code: 'DECISIONS_HISTORY_TAMPERED',
            file: decRel,
            message: `${decRel} history modified inside locked baseline prefix (append-only invariant broken).`,
          });
        }
      }
    }
  }

  const ceilings = Array.isArray(manifest.docs?.ceilings) ? manifest.docs.ceilings : [];
  const retiredTerms = Array.isArray(manifest.docs?.retiredTerms) ? manifest.docs.retiredTerms : [];
  const checkedDocs = [];
  for (const rule of ceilings) {
    if (!rule?.path) continue;
    const abs = resolveRepoPath(root, rule.path);
    if (!fs.existsSync(abs)) {
      if (rule.required) {
        errors.push({ code: 'DOC_MISSING', file: rule.path, message: `Required doc missing: ${rule.path}` });
      }
      continue;
    }
    const buf = fs.readFileSync(abs);
    const text = buf.toString('utf8');
    const lines = countLines(text);
    checkedDocs.push({ file: rule.path, lines, bytes: buf.length });
    if (Number.isInteger(rule.maxBytes) && buf.length > rule.maxBytes) {
      errors.push({ code: 'DOC_TOO_LARGE', file: rule.path, bytes: buf.length, maxBytes: rule.maxBytes });
    }
    if (Number.isInteger(rule.maxLines) && lines > rule.maxLines) {
      errors.push({ code: 'DOC_TOO_LONG', file: rule.path, lines, maxLines: rule.maxLines });
    }
    for (const term of retiredTerms) {
      if (term && text.toLowerCase().includes(String(term).toLowerCase())) {
        errors.push({ code: 'RETIRED_TERM_FOUND', file: rule.path, term });
      }
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      code: 'NORTH_STAR_FAILED',
      sha256: actualSha,
      expectedSha: expectedSha || null,
      decisionsBytes,
      errors,
    };
  }
  return {
    ok: true,
    code: 'NORTH_STAR_OK',
    sha256: actualSha,
    decisionsBytes,
    checkedDocs,
  };
}

function getLeaseFilePath(flags, state) {
  const dir = typeof flags['lease-dir'] === 'string'
    ? flags['lease-dir']
    : (state?.intentLock?.leaseDir || '/tmp/inkpress-studio-guard');
  return path.join(dir, 'leases.json');
}

function readLeases(leasePath) {
  if (!fs.existsSync(leasePath)) return { leases: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(leasePath, 'utf8'));
    return { leases: parsed && typeof parsed.leases === 'object' && parsed.leases ? parsed.leases : {} };
  } catch {
    return { leases: {} };
  }
}

function parseBriefWrites(briefText) {
  const norm = normalizeNewlines(briefText);
  const m = norm.match(/^\s*(?:[-*]\s*)?(?:\*\*)?WRITES(?:\*\*)?\s*:\s*(.+)$/im);
  if (!m) return [];
  const raw = m[1].trim();
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.map((s) => String(s).trim()).filter(Boolean);
    } catch {
      // fall through to CSV parsing
    }
  }
  return raw.split(/[,\s]+/).map((s) => s.replace(/^`|`$/g, '').trim()).filter(Boolean);
}

function cmdCheckBrief(root, positionals, flags, state) {
  const team = positionals[0];
  const briefFlag = typeof flags.brief === 'string' ? flags.brief : null;
  if (!team || !briefFlag) {
    return {
      ok: false,
      code: 'USAGE_ERROR',
      message: 'Usage: check-brief <team> --brief <file> [--files a,b,c] [--worker <id>] [--lease-dir <dir>] [--max-files 8]',
    };
  }
  const briefAbs = resolveRepoPath(root, briefFlag);
  if (!fs.existsSync(briefAbs)) {
    return { ok: false, code: 'BRIEF_MISSING', message: `Missing brief file: ${briefAbs}` };
  }
  const briefText = normalizeNewlines(fs.readFileSync(briefAbs, 'utf8'));
  const failures = [];
  const details = {};

  const { manifest } = loadStudioManifest(root, state);
  if (manifest) {
    const ns = cmdCheckNorthStar(root, flags, state);
    details.northStar = ns;
    if (!ns.ok) {
      failures.push('NORTH_STAR_FAILED');
    } else {
      const shaMatch = briefText.match(/sha256\s*=\s*([0-9a-f]{64})/i);
      if (!shaMatch) {
        failures.push('BRIEF_NORTH_STAR_MISSING');
      } else if (shaMatch[1].toLowerCase() !== manifest.northStarSha256.toLowerCase()) {
        failures.push('BRIEF_NORTH_STAR_MISMATCH');
        details.briefSha = shaMatch[1].toLowerCase();
        details.expectedSha = manifest.northStarSha256.toLowerCase();
      }
    }
  }

  const hasDone = /^\s*(?:[-*#]\s*)?(?:\*\*)?DONE(?:\*\*)?\s*[:\-]\s*\S+/im.test(briefText);
  const hasVerify = /^\s*(?:[-*#]\s*)?(?:\*\*)?VERIFY(?:_CMD|CMD)?(?:\*\*)?\s*[:\-]\s*\S+/im.test(briefText);
  if (!hasDone) failures.push('BRIEF_MISSING_DONE');
  if (!hasVerify) failures.push('BRIEF_MISSING_VERIFY');

  const maxFiles = Number(
    flags['max-files']
      ?? state?.intentLock?.maxWriteFilesPerBrief
      ?? state?.thresholds?.maxWriteFilesPerBrief
      ?? DEFAULT_THRESHOLDS.maxWriteFilesPerBrief,
  );
  const rawWrites = typeof flags.files === 'string'
    ? flags.files.split(',').map((s) => s.trim()).filter(Boolean)
    : parseBriefWrites(briefText);
  const writes = [...new Set(rawWrites.map((p) => normalizeRelPath(root, p)).filter(Boolean))];
  details.writes = writes;
  details.maxFiles = maxFiles;

  if (writes.length === 0) {
    failures.push('BRIEF_NO_WRITES');
  } else {
    if (writes.length > maxFiles) {
      failures.push('BRIEF_TOO_MANY_FILES');
    }
    const scopeCheck = cmdCheckScope(root, [team], { ...flags, files: writes.join(',') }, state);
    details.scope = scopeCheck;
    if (!scopeCheck.ok) failures.push(scopeCheck.code);
  }

  const workerId = typeof flags.worker === 'string' ? flags.worker.trim() : '';
  if (workerId && writes.length > 0) {
    const leasePath = getLeaseFilePath(flags, state);
    const store = readLeases(leasePath);
    const conflicts = [];
    for (const [holder, rec] of Object.entries(store.leases)) {
      if (holder === workerId) continue;
      const heldFiles = new Set(Array.isArray(rec?.files) ? rec.files : []);
      for (const f of writes) {
        if (heldFiles.has(f)) {
          conflicts.push({ file: f, heldBy: holder, team: rec?.team || null });
        }
      }
    }
    if (conflicts.length > 0) {
      failures.push('FILE_LEASE_CONFLICT');
      details.leaseConflicts = conflicts;
    } else if (failures.length === 0) {
      store.leases[workerId] = {
        workerId,
        team,
        files: writes,
        leasedAt: new Date().toISOString(),
      };
      writeAtomic(leasePath, JSON.stringify(store, null, 2) + '\n');
      details.leaseAcquired = { workerId, leasePath, files: writes };
    }
  }

  if (failures.length > 0) {
    return {
      ok: false,
      code: 'BRIEF_REJECTED',
      team,
      failures,
      details,
    };
  }
  return {
    ok: true,
    code: 'BRIEF_OK',
    team,
    writes,
    maxFiles,
    details,
  };
}

function cmdReleaseLease(positionals, flags, state) {
  const workerId = positionals[0];
  if (!workerId) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: release-lease <workerId> [--lease-dir <dir>]' };
  }
  const leasePath = getLeaseFilePath(flags, state);
  const store = readLeases(leasePath);
  const existed = Object.prototype.hasOwnProperty.call(store.leases, workerId);
  if (existed) {
    delete store.leases[workerId];
    writeAtomic(leasePath, JSON.stringify(store, null, 2) + '\n');
  }
  return {
    ok: true,
    code: existed ? 'LEASE_RELEASED' : 'LEASE_NOT_FOUND',
    workerId,
    leasePath,
  };
}

function cmdPreDispatch(root, positionals, flags, state) {
  const team = positionals[0];
  if (!team) {
    return { ok: false, code: 'USAGE_ERROR', message: 'Usage: pre-dispatch <team> [--spec <file>] [--brief <file>] [--rounds <n>]' };
  }
  const checks = {};
  const failures = [];

  checks.ledger = cmdCheckLedger(root, flags, state);
  if (!checks.ledger.ok) failures.push(checks.ledger.code);

  const { manifest } = loadStudioManifest(root, state);
  if (manifest && flags['skip-north-star'] !== true) {
    checks.northStar = cmdCheckNorthStar(root, flags, state);
    if (!checks.northStar.ok) failures.push(checks.northStar.code);
  }

  if (typeof flags.brief === 'string') {
    checks.brief = cmdCheckBrief(root, [team], flags, state);
    if (!checks.brief.ok) failures.push(...checks.brief.failures);
  }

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
const HEX_SHA_RE = /^[0-9a-f]{7,40}$/i;

function getGitHeadSha(root) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function getDirtyTrackedFiles(root) {
  try {
    const out = execFileSync('git', ['status', '--porcelain=v1', '-uno'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.split('\n').map((l) => l.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function shaMatches(actual, expected) {
  const a = String(actual || '').toLowerCase();
  const e = String(expected || '').toLowerCase();
  if (!a || !e) return false;
  return a === e || e.startsWith(a) || a.startsWith(e);
}

function cmdCheckReview(root, positionals, flags, state) {
  const cfg = state?.independentReview || {};

  // Reject bare boolean flags or empty strings on value parameters
  for (const key of ['max-mid-rounds', 'tier', 'mid-rounds', 'verdict', 'sprint', 'head-sha', 'expected-sha', 'reviewer-thread', 'author-thread', 'evidence']) {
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
  const perceptualTeams = new Set(Array.isArray(cfg.requirePerceptualFor) ? cfg.requirePerceptualFor : ['team2', 'integration']);

  const isAggregate = flags.sprint !== undefined || flags.sprint4 === true || flags.sprint5 === true || positionals[0] === 'all';
  if (isAggregate) {
    let sprintNum;
    if (flags.sprint !== undefined) {
      const m = String(flags.sprint).trim().match(/^(?:sprint)?(\d+)$/i);
      if (!m || Number(m[1]) < 1) {
        return {
          ok: false,
          code: 'USAGE_ERROR',
          message: `Invalid --sprint value "${flags.sprint}" (expected positive integer such as 4 or 5).`,
        };
      }
      sprintNum = Number(m[1]);
    } else if (flags.sprint5 === true) {
      sprintNum = 5;
    } else if (flags.sprint4 === true) {
      sprintNum = 4;
    } else {
      const active = Number(cfg.activeSprint);
      sprintNum = Number.isInteger(active) && active >= 1 ? active : 4;
    }
    const reviewKey = `sprint${sprintNum}Reviews`;
    const reviews = cfg[reviewKey] || {};
    const shaFrom = Number(cfg.shaBindingFromSprint ?? 5);
    const enforceShaBinding = Boolean(cfg.requireShaBinding) && sprintNum >= shaFrom;
    const missing = [];
    const violations = [];
    for (const t of mandatoryTeams) {
      const rec = reviews[t];
      if (!rec || typeof rec !== 'object') {
        missing.push(t);
        continue;
      }
      const tier = typeof rec.tier === 'string' ? rec.tier.toLowerCase() : '';
      const tierLevel = Object.prototype.hasOwnProperty.call(TIER_LEVEL, tier) ? TIER_LEVEL[tier] : -1;
      if (tierLevel < 0) {
        violations.push({ team: t, code: 'INVALID_REVIEW_TIER', tier: rec.tier ?? null });
      }
      const isMidTier = tier === 'mid' || tier === 'l3';
      const rawMid = rec.midRounds !== undefined ? rec.midRounds : (isMidTier ? 1 : 0);
      if (typeof rawMid !== 'number' || !Number.isInteger(rawMid) || rawMid < 0) {
        violations.push({ team: t, code: 'INVALID_MID_ROUNDS', midRounds: rawMid ?? null });
      } else if (isMidTier && rawMid < 1) {
        violations.push({ team: t, code: 'INVALID_MID_ROUNDS', midRounds: rawMid, message: `tier "${tier}" must record midRounds >= 1` });
      } else if (rawMid > maxMidRounds) {
        violations.push({ team: t, code: 'MID_ROUNDS_EXCEEDED', midRounds: rawMid, maxMidRounds });
      }
      if (rec.verdict !== 'APPROVE') {
        violations.push({ team: t, code: 'REVIEW_NOT_APPROVED', verdict: rec.verdict ?? null });
      }
      if (enforceShaBinding) {
        if (!rec.gitHeadSha || !HEX_SHA_RE.test(String(rec.gitHeadSha))) {
          violations.push({ team: t, code: 'HEAD_SHA_MISSING' });
        }
        const revThread = rec.reviewerThreadId || rec.threadId || '';
        if (!revThread || typeof revThread !== 'string' || !revThread.trim()) {
          violations.push({ team: t, code: 'REVIEWER_THREAD_MISSING' });
        } else if (rec.authorThreadId && revThread === rec.authorThreadId) {
          violations.push({ team: t, code: 'REVIEWER_IS_AUTHOR', reviewerThreadId: revThread });
        }
        if (!rec.evidencePath || typeof rec.evidencePath !== 'string' || !rec.evidencePath.trim()) {
          violations.push({ team: t, code: 'EVIDENCE_MISSING' });
        }
        if (perceptualTeams.has(t)) {
          if (tierLevel >= 0 && tierLevel < 2) {
            violations.push({ team: t, code: 'REVIEW_TIER_TOO_LOW', tier, requiredMinTier: 'l2' });
          }
          if (rec.perceptualChecked !== true) {
            violations.push({ team: t, code: 'PERCEPTUAL_CHECK_REQUIRED' });
          }
        }
      }
    }
    if (flags['clean-tree'] === true) {
      const dirty = getDirtyTrackedFiles(root);
      if (dirty.length > 0) {
        violations.push({ team: 'repo', code: 'DIRTY_WORKING_TREE', dirtyCount: dirty.length, files: dirty.slice(0, 10) });
      }
    }
    if (missing.length > 0 || violations.length > 0) {
      return {
        ok: false,
        code: missing.length > 0 ? 'REVIEWS_INCOMPLETE' : 'REVIEW_GATE_FAILED',
        sprint: sprintNum,
        reviewKey,
        shaBindingEnforced: enforceShaBinding,
        missing,
        violations,
        maxMidRounds,
      };
    }
    return {
      ok: true,
      code: 'ALL_REVIEWS_APPROVED',
      sprint: sprintNum,
      reviewKey,
      shaBindingEnforced: enforceShaBinding,
      teams: mandatoryTeams,
      maxMidRounds,
    };
  }

  const team = positionals[0];
  if (!team) {
    return {
      ok: false,
      code: 'USAGE_ERROR',
      message: 'Usage: check-review <team|all> [--tier l0|l1|l2|l3|eco|mid] [--mid-rounds <n>] [--verdict APPROVE|REQUEST_CHANGES | --precheck] [--head-sha <sha>] [--reviewer-thread <id>] [--author-thread <id>] [--evidence <path>] [--visual --perceptual-checked] [--clean-tree] [--strict] [--sprint <n> | --sprint4 | --sprint5]',
    };
  }
  const tier = flags.tier !== undefined ? String(flags.tier).toLowerCase() : 'eco';
  if (!Object.prototype.hasOwnProperty.call(TIER_LEVEL, tier)) {
    return { ok: false, code: 'INVALID_REVIEW_TIER', team, tier, message: `Invalid review tier "${tier}" (expected l0, l1, l2, l3, eco, or mid).` };
  }
  const tierLevel = TIER_LEVEL[tier];
  const isMidTier = tier === 'mid' || tier === 'l3';
  const rawMid = flags['mid-rounds'] !== undefined ? flags['mid-rounds'] : (isMidTier ? 1 : 0);
  const midRounds = Number(rawMid);
  if (!Number.isInteger(midRounds) || midRounds < 0 || (isMidTier && midRounds < 1)) {
    return { ok: false, code: 'USAGE_ERROR', message: `Invalid --mid-rounds value: ${rawMid} (expected integer >= ${isMidTier ? 1 : 0} for tier "${tier}").` };
  }
  if (midRounds > maxMidRounds) {
    return {
      ok: false,
      code: 'MID_ROUNDS_EXCEEDED',
      team,
      tier,
      midRounds,
      maxMidRounds,
      message: `Team "${team}" used ${midRounds} mid/L3 $committee rounds (max ${maxMidRounds}). Escalate to deadlock advisor (claude-fable-5-2), auditor, or user.`,
    };
  }
  if (flags.verdict === undefined) {
    if (flags.precheck === true) {
      return { ok: true, code: 'REVIEW_POLICY_OK', team, tier, tierLevel, midRounds, maxMidRounds };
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
      message: `Independent review returned REQUEST_CHANGES for "${team}". Fix findings and verify per severity-scaled policy (0-1 major: tests; 2-3: fresh L1/L2/eco; 4+/critical: fresh L3/mid up to maxMidRounds=${maxMidRounds}).`,
    };
  }

  const strict = flags.strict === true || (Boolean(cfg.requireShaBinding) && flags.legacy !== true);
  const bindingFailures = [];

  if (strict || flags['head-sha'] !== undefined) {
    const headSha = typeof flags['head-sha'] === 'string' ? flags['head-sha'].trim() : '';
    if (!HEX_SHA_RE.test(headSha)) {
      bindingFailures.push({ code: 'HEAD_SHA_MISSING', message: 'APPROVE requires --head-sha <git-sha> bound to current HEAD.' });
    } else {
      const expected = typeof flags['expected-sha'] === 'string' ? flags['expected-sha'].trim() : getGitHeadSha(root);
      if (expected && !shaMatches(headSha, expected)) {
        bindingFailures.push({ code: 'HEAD_SHA_MISMATCH', headSha, expectedHeadSha: expected });
      }
    }
  }

  if (strict || flags['reviewer-thread'] !== undefined || flags['author-thread'] !== undefined) {
    const revThread = typeof flags['reviewer-thread'] === 'string' ? flags['reviewer-thread'].trim() : '';
    const authThread = typeof flags['author-thread'] === 'string' ? flags['author-thread'].trim() : '';
    if (!revThread) {
      bindingFailures.push({ code: 'REVIEWER_THREAD_MISSING', message: 'APPROVE requires fresh --reviewer-thread <threadId>.' });
    } else if (authThread && revThread === authThread) {
      bindingFailures.push({ code: 'REVIEWER_IS_AUTHOR', reviewerThreadId: revThread });
    }
  }

  if (strict || flags.evidence !== undefined) {
    const evFlag = typeof flags.evidence === 'string' ? flags.evidence.trim() : '';
    if (!evFlag) {
      bindingFailures.push({ code: 'EVIDENCE_MISSING', message: 'APPROVE requires non-empty --evidence <path>.' });
    } else {
      const evAbs = resolveRepoPath(root, evFlag);
      if (!fs.existsSync(evAbs)) {
        bindingFailures.push({ code: 'EVIDENCE_MISSING', evidencePath: evFlag });
      } else if (fs.statSync(evAbs).size === 0 || fs.readFileSync(evAbs, 'utf8').trim().length === 0) {
        bindingFailures.push({ code: 'EVIDENCE_EMPTY', evidencePath: evFlag });
      }
    }
  }

  if (flags.visual === true) {
    if (tierLevel < 2) {
      bindingFailures.push({ code: 'REVIEW_TIER_TOO_LOW', tier, requiredMinTier: 'l2' });
    }
    if (flags['perceptual-checked'] !== true) {
      bindingFailures.push({ code: 'PERCEPTUAL_CHECK_REQUIRED', message: 'Visual milestone requires --perceptual-checked at L2+.' });
    }
  }

  if (flags['clean-tree'] === true) {
    const dirty = getDirtyTrackedFiles(root);
    if (dirty.length > 0) {
      bindingFailures.push({ code: 'DIRTY_WORKING_TREE', dirtyCount: dirty.length, files: dirty.slice(0, 10) });
    }
  }

  if (bindingFailures.length > 0) {
    return {
      ok: false,
      code: bindingFailures[0].code,
      team,
      tier,
      tierLevel,
      midRounds,
      maxMidRounds,
      verdict,
      failures: bindingFailures,
    };
  }

  return {
    ok: true,
    code: 'REVIEW_APPROVED',
    team,
    tier,
    tierLevel,
    midRounds,
    maxMidRounds,
    verdict,
    strict,
    perceptualChecked: flags['perceptual-checked'] === true,
  };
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
  const reviewRule = 'Independent Review Team & 4-Tier SHA-Bound Ladder (Mandatory): L0 automated verifyCmd -> L1 fresh antigravity/gemini-pro-orchestrator-neon (high) code review (reviewerThreadId != authorThreadId) -> L2 claude-opus-5-5 (high) perceptual UX review (perceptualChecked: true + rendered artifact for visual milestones) OR Review Orchestrator (antigravity/gemini-pro-orchestrator-neon high, pre-fetched Review Packet) + $committee eco -> L3 $committee mid (hard cap maxMidRounds: 2; escalate to claude-fable-5-2 deadlock advisor or auditor/user after round 2). Bind every APPROVE to {gitHeadSha, reviewerThreadId, tier, evidencePath} via tools/studio-guard.mjs check-review. Reserve Codex gpt-6.2-sol for high-level reviews (check 5-hour limit).';
  const intentBriefRule = 'Intent Lock & Brief Discipline: keep .studio/NORTH-STAR.md SHA-256 verbatim at the top of every worker brief (check-north-star + check-brief: <=8 write files, explicit DONE/VERIFY, active file leases + release-lease). Use antigravity/gemini-pro-orchestrator-neon (high) as dedicated Debugger for tricky bugs or 2nd failed fix.';
  let roleRules;
  if (role === 'delegator') {
    roleRules = 'Strict rule: router-only. Talk ONLY to Team 1/2/3 & Integration Orchestrators via t3_thread_send (<=120-word receipts). Never run shell, tests, pack, read code/PNGs, edit files, open user workshops, or call delegate_task. Orchestrators deliver user workshops, short probes, and Gate A/B clips directly via create_threads. Verify every active team logged a SHA-bound Independent Review Team APPROVE (4-tier ladder L0->L1 Neon->L2 Opus UX/eco->L3 mid, maxMidRounds: 2, perceptualChecked for visual teams) before major gates.';
  } else if (role === 'integration') {
    roleRules = [
      'Delegate-first (audited Integration, gemini-4-neon high): sole owner of tools/pack.mjs, dist/inkpress/**, sweeps, cross-team tests (profile-rw, video-cli, class-shell-l3, studio-guard), STUDIO-LEDGER.md, STUDIO-STATE.json, .studio/**, and Gate A/B. Edit ONLY allowed governance files directly (STUDIO-LEDGER.md, STUDIO-STATE.json, state/integration.md, state/delegator.md, .studio/DECISIONS.md); delegate all code edits, packs, test sweeps, heavy renders, and Gate B cold runs (antigravity/gemini-4-hydrogen high) via delegate_task.',
      intentBriefRule,
      'Parallel computeBudget: pure-Node --test-concurrency=6; Chromium/visual INKPRESS_MAX_BROWSERS=3 (burst 4 when MemAvailable >= 4.5 GiB) + --test-concurrency=3..4; keep >= 2 GiB RAM free.',
      reviewRule,
      'Rule #3 Direct-to-User Delivery: open a dedicated create_threads review thread for Gate A/B proof clips/demos passing YOUR threadId as return address (NEVER Delegator); send ONLY <=120-word receipt + link + artifact path to Delegator v2.',
      'Audit check-delegator, check-orchestrator (team1/team2/team3/integration), and check-north-star at major phase handoffs; reset auditSincePosition to -1 when rotating any team thread via freshContext: true.',
    ].join('\n');
  } else if (delegateTeams.has(role)) {
    roleRules = [
      `Delegate-first (team "${role}"): NEVER edit source/docs/tests directly or run direct test/pack loops (ONLY ${relState}, studio-guard.mjs checks, and read-only git); spawn delegate_task workers strictly per workerRouting in STUDIO-STATE.json, running pre-dispatch / check-brief / snapshot / check-scope / release-lease around worker runs.`,
      intentBriefRule,
      reviewRule,
      'Rule #3 Direct-to-User Delivery: open dedicated create_threads for user workshops & short probes passing YOUR threadId as return address (NEVER Delegator); send ONLY <=120-word receipt + link + artifact path to Delegator v2.',
      'Parallel computeBudget: pure-Node --test-concurrency=6; Chromium/visual INKPRESS_MAX_BROWSERS=3 (burst 4 when MemAvailable >= 4.5 GiB) + --test-concurrency=3..4; 3-4 parallel sharded renders keeping >= 2 GiB RAM free.',
    ].join('\n');
  } else {
    roleRules = 'Stay strictly within your ownership globs in STUDIO-STATE.json and run node tools/studio-guard.mjs pre-dispatch/check-brief/check-scope around worker runs.';
  }
  const writingStandard = 'Standing Plugin Optimal-Writing Standard (ALL plugin files, old & new): single-source, tight, generalizing prose — update by replacing/tightening in place (NEVER pile new instructions onto stale fluff) with zero quality/signal loss.';
  const prompt = [
    `Fresh-context rotation for role "${role}".`,
    `Read ONLY these compact governance files first:`,
    `1. docs/branch1/STUDIO-LEDGER.md`,
    `2. docs/branch1/STUDIO-STATE.json`,
    `3. ${relState}`,
    `4. .studio/NORTH-STAR.md`,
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
    case 'check-north-star':
      result = cmdCheckNorthStar(root, flags, state);
      break;
    case 'check-brief':
      result = cmdCheckBrief(root, rest, flags, state);
      break;
    case 'release-lease':
      result = cmdReleaseLease(rest, flags, state);
      break;
    case 'check-ledger':
      result = cmdCheckLedger(root, flags, state);
      break;
    case 'check-loop':
      result = cmdCheckLoop(rest, flags, state);
      break;
    case 'check-review':
      result = cmdCheckReview(root, rest, flags, state);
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
        message: 'Subcommands: stamp-approval, check-approval, check-north-star, check-brief, release-lease, check-ledger, check-loop, check-review, snapshot, check-scope, check-delegator, check-orchestrator, status, pre-dispatch, rotate-payload',
      };
  }

  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

main();
