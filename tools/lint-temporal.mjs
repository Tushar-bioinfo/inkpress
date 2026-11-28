#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TEMPORAL_LINT_RULES,
  lintVideoEpisode,
  resolveEpisodePaths,
} from '../cli/video-lint.mjs';

const USAGE = 'usage: node tools/lint-temporal.mjs [--json] [--draft] <ep-dir-or-file> [more positionals]';
const TEMPORAL_RULE_SET = new Set(TEMPORAL_LINT_RULES);
const LOAD_ERROR_FIELDS = new Set(['episode.json', 'assets.js']);

function parseTemporalArgs(argv) {
  const positionals = [];
  const flags = { json: false, draft: false, help: false };
  let afterDoubleDash = false;
  for (const arg of argv) {
    if (!afterDoubleDash && arg === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (!afterDoubleDash && (arg === '-h' || arg === '--help')) {
      flags.help = true;
      continue;
    }
    if (!afterDoubleDash && arg === '--json') {
      flags.json = true;
      continue;
    }
    if (!afterDoubleDash && arg === '--draft') {
      flags.draft = true;
      continue;
    }
    if (!afterDoubleDash && arg.startsWith('-')) {
      return { error: `unknown option ${arg}` };
    }
    positionals.push(arg);
  }
  return { positionals, flags, error: null };
}

function validateTargetLoad(epInput) {
  let epDir;
  let episodePath;
  try {
    ({ epDir, episodePath } = resolveEpisodePaths(epInput));
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
  const absInput = path.resolve(epInput);
  if (!fs.existsSync(absInput)) {
    return { ok: false, error: `target not found: ${absInput}` };
  }
  if (!fs.existsSync(episodePath)) {
    return { ok: false, error: `episode.json not found at ${episodePath}` };
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
  } catch (err) {
    return { ok: false, error: `invalid JSON in ${episodePath}: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: `episode.json must be a JSON object: ${episodePath}` };
  }
  return { ok: true, epDir, episodePath };
}

export function runTemporalCli(argv = process.argv.slice(2)) {
  const { positionals, flags, error } = parseTemporalArgs(argv);
  if (error) {
    process.stderr.write(`${error}\n${USAGE}\n`);
    return 2;
  }
  if (flags.help) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }

  const envFallback = typeof process.env.STUDIO_MUTATION_FIXTURE === 'string'
    ? process.env.STUDIO_MUTATION_FIXTURE.trim()
    : '';
  const target = positionals.length > 0 ? positionals[positionals.length - 1] : envFallback;
  if (!target) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }

  const check = validateTargetLoad(target);
  if (!check.ok) {
    process.stderr.write(`load error: ${check.error}\n`);
    return 2;
  }

  let res;
  try {
    res = lintVideoEpisode(target, { draft: Boolean(flags.draft) });
  } catch (err) {
    process.stderr.write(`load error: ${err?.message || String(err)}\n`);
    return 2;
  }

  const allFails = Array.isArray(res?.fails) ? res.fails : [];
  const loadErrors = allFails.filter((f) => LOAD_ERROR_FIELDS.has(f?.field));
  if (loadErrors.length > 0) {
    for (const le of loadErrors) {
      process.stderr.write(`load error (${le.field}): ${le.msg}\n`);
    }
    return 2;
  }

  const combined = [...allFails, ...(Array.isArray(res?.warns) ? res.warns : [])];
  const findings = combined.filter((item) => item && TEMPORAL_RULE_SET.has(item.rule));

  if (flags.json) {
    process.stdout.write(`${JSON.stringify({
      ok: findings.length === 0,
      target: res?.epDir || check.epDir,
      id: res?.id || null,
      rules: TEMPORAL_LINT_RULES,
      findings,
    }, null, 2)}\n`);
  } else {
    for (const f of findings) {
      const field = String(f.field || '-').trim() || '-';
      const msg = String(f.msg || '').replace(/\s+/g, ' ').trim();
      process.stdout.write(`${f.rule} ${field} ${msg}\n`);
    }
  }

  return findings.length > 0 ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runTemporalCli(process.argv.slice(2));
}
