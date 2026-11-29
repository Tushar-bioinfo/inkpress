#!/usr/bin/env node
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INK_BIN = path.join(ROOT, 'bin', 'ink');
const USAGE = 'usage: node tools/probe-check.mjs <build|strip>';
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Check that a file exists, is larger than 64 bytes, and starts with PNG magic bytes. */
function isValidPng(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const st = fs.statSync(filePath);
  if (!st.isFile() || st.size <= 64) return false;
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, header, 0, 8, 0);
    if (bytesRead < 8) return false;
    return PNG_MAGIC.every((b, idx) => header[idx] === b);
  } finally {
    fs.closeSync(fd);
  }
}

/** Return expected probe artifact path for a given episode directory and mode. */
function artifactPathFor(epDir, mode) {
  return mode === 'build'
    ? path.join(epDir, 'out', 'clip.mp4')
    : path.join(epDir, 'out', 'stills', 'cut-strip.png');
}

/** Verify expected probe output artifact exists, is fresh, and is non-trivial. */
function verifyArtifact(epDir, mode, { minMtimeMs = null } = {}) {
  const artifactPath = artifactPathFor(epDir, mode);
  if (mode === 'build') {
    if (!fs.existsSync(artifactPath)) {
      throw new Error(`expected build artifact missing: ${artifactPath}`);
    }
    const stat = fs.statSync(artifactPath);
    if (!stat.isFile() || stat.size <= 1000) {
      throw new Error(`expected build artifact ${artifactPath} > 1000 bytes, got ${stat.size}`);
    }
    if (minMtimeMs !== null && stat.mtimeMs < minMtimeMs) {
      throw new Error(`stale build artifact on disk (mtime=${Math.round(stat.mtimeMs)} < ${Math.round(minMtimeMs)}): ${artifactPath}`);
    }
    return { artifactPath, bytes: stat.size };
  }
  if (!isValidPng(artifactPath)) {
    throw new Error(`expected valid cut-boundary strip PNG missing or invalid: ${artifactPath}`);
  }
  const stat = fs.statSync(artifactPath);
  if (minMtimeMs !== null && stat.mtimeMs < minMtimeMs) {
    throw new Error(`stale strip artifact on disk (mtime=${Math.round(stat.mtimeMs)} < ${Math.round(minMtimeMs)}): ${artifactPath}`);
  }
  return { artifactPath, bytes: stat.size };
}

/** Invoke bin/ink directly without a shell, mirroring stdio while capturing stdout/stderr. */
function runInk(args, env) {
  const res = cp.spawnSync(process.execPath, [INK_BIN, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env,
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.error) throw res.error;
  return { status: res.status ?? 1, stdout: res.stdout || '', stderr: res.stderr || '' };
}

/** Clear stale artifacts, invoke bin/ink, and require a freshly produced non-skipped artifact. */
function runAndVerify(epDir, mode, env, { isFallback = false } = {}) {
  const targetPath = artifactPathFor(epDir, mode);
  fs.rmSync(targetPath, { force: true });
  const startedAtMs = Date.now();
  const { status, stdout } = runInk(buildInkArgs(epDir, mode, { isFallback }), env);
  if (status !== 0) return { ok: false, status };
  if (mode === 'strip' && /\bvideo cut-strip skipped\b/i.test(stdout)) {
    throw new Error('cut-boundary strip was skipped (0 cuts found); a fresh cut-strip.png is required');
  }
  const info = verifyArtifact(epDir, mode, { minMtimeMs: startedAtMs - 1000 });
  return { ok: true, status: 0, ...info };
}

/** Split the two scaffolded beats into scenes s01 + s02 so both --first 1 and --strip are exercised. */
function splitScaffoldIntoTwoScenes(epDir) {
  const epPath = path.join(epDir, 'episode.json');
  const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
  const beat1 = ep.scenes[0].beats[0];
  const beat2 = { ...ep.scenes[0].beats[1], id: 's02.a' };
  ep.scenes = [
    { ...ep.scenes[0], id: 's01', beats: [beat1] },
    { id: 's02', title: 'Symbolic view', layout: 'solo', beats: [beat2] },
  ];
  ep.meta.angles = {
    logical: ['s01.a'],
    mathematical: ['s02.a'],
    visual: ['s01.a'],
    geometrical: ['s02.a'],
  };
  ep.class.moves[1].beatId = 's02.a';
  ep.class.moves[1].audioBeat = 's02.a';
  fs.writeFileSync(epPath, JSON.stringify(ep, null, 2) + '\n', 'utf8');
}

function buildInkArgs(epDir, mode, { isFallback = false } = {}) {
  if (mode === 'build') {
    const args = ['video', 'build', epDir, '--format', 'clip', '--first', '1'];
    if (isFallback) args.push('--draft', '--fps', '4');
    return args;
  }
  const args = ['video', 'verify', epDir, '--strip'];
  if (isFallback) args.push('--draft');
  return args;
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.length !== 1 || (argv[0] !== 'build' && argv[0] !== 'strip')) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  const mode = argv[0];

  const envRaw = typeof process.env.INKPRESS_PROBE_EPISODE === 'string'
    ? process.env.INKPRESS_PROBE_EPISODE.trim()
    : '';
  if (envRaw) {
    const epDir = path.resolve(envRaw);
    if (!fs.existsSync(epDir) || !fs.statSync(epDir).isDirectory()) {
      process.stderr.write(`[probe-check] error: INKPRESS_PROBE_EPISODE directory does not exist: ${epDir}\n`);
      return 2;
    }
    const res = runAndVerify(epDir, mode, process.env);
    if (!res.ok) return res.status;
    console.log(`[probe-check] verified (${mode}) using INKPRESS_PROBE_EPISODE=${epDir} (${res.artifactPath}, ${res.bytes} bytes)`);
    return 0;
  }

  const defaultEpDir = path.join(ROOT, 'episodes', 'scene1-probe');
  if (fs.existsSync(defaultEpDir) && fs.statSync(defaultEpDir).isDirectory()) {
    const res = runAndVerify(defaultEpDir, mode, process.env);
    if (!res.ok) return res.status;
    console.log(`[probe-check] verified (${mode}) using episodes/scene1-probe (${res.artifactPath}, ${res.bytes} bytes)`);
    return 0;
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'inkpress-probe-check-'));
  const epDir = path.join(tmpRoot, 'episode');
  const fallbackEnv = {
    ...process.env,
    INKPRESS_STATE_DIR: path.join(tmpRoot, 'state'),
    INKPRESS_PROFILE: path.join(tmpRoot, 'profile.json'),
    INKPRESS_SERIES_DIR: path.join(tmpRoot, 'series'),
  };

  try {
    const { status: initStatus } = runInk(['video', 'init', 'probe-check', '--out', epDir], fallbackEnv);
    if (initStatus !== 0) {
      process.stderr.write(`[probe-check] error: failed to initialize fallback episode (exit ${initStatus})\n`);
      return 1;
    }
    splitScaffoldIntoTwoScenes(epDir);
    const res = runAndVerify(epDir, mode, fallbackEnv, { isFallback: true });
    if (!res.ok) return res.status;
    console.log(`[probe-check] verified (${mode}) using generated 2-scene init scaffold (test/fixtures/subset-seam fails full video lint; set INKPRESS_PROBE_EPISODE=<dir> for a sprint episode)`);
    return 0;
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

try {
  process.exitCode = main();
} catch (err) {
  process.stderr.write(`[probe-check] error: ${err?.message || String(err)}\n`);
  process.exitCode = 1;
}
