#!/usr/bin/env node
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  PACKED_DOC_BYTE_CEILINGS,
  RUNTIME_SIGNATURES_HEADING,
  RUNTIME_SIGNATURES_NAMES,
  RUNTIME_SIGNATURES_TARGETS,
  validatePackedDocCeilings,
  validatePackedDocsFloor,
  validatePackedSkillLinks,
} from '../tools/pack.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK_BIN = path.join(ROOT, 'tools', 'pack.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-pack-test-'));

after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

function createTempRepoOverlay(name, mutate) {
  const tempRoot = path.join(TMP, `repo-${name}`);
  fs.mkdirSync(tempRoot, { recursive: true });
  const copyDirs = new Set(['plugin', 'plugin-lesson', 'plugin-motion', 'plugin-audio', 'plugin-video']);
  for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'dist' || entry.name === 'out') continue;
    const src = path.join(ROOT, entry.name);
    const dst = path.join(tempRoot, entry.name);
    if (copyDirs.has(entry.name)) {
      fs.cpSync(src, dst, { recursive: true });
    } else {
      fs.symlinkSync(src, dst);
    }
  }
  mutate(tempRoot);
  return tempRoot;
}

function runPackCli(args) {
  return cp.spawnSync(process.execPath, [PACK_BIN, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}

describe('tools/pack.mjs docs floor, per-file byte ceilings, and link checks', () => {
  test('real repo packs cleanly to temp --out and passes docs floor + per-file byte ceilings', () => {
    const outDir = path.join(TMP, 'real-pass-dist');
    const res = runPackCli(['--out', outDir, '--skip-cards']);
    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stdout}\n${res.stderr}`);
    assert.deepEqual(validatePackedDocsFloor(outDir), []);
    assert.deepEqual(validatePackedDocCeilings(outDir), []);
    assert.deepEqual(validatePackedSkillLinks(outDir), []);
  });

  test('docs floor fails non-zero when Runtime Signatures heading is missing, duplicated, or drops a symbol', () => {
    // 1. Missing ## Runtime Signatures heading in plugin-video/TEACH-VIDEO.md
    const missingHeadingRoot = createTempRepoOverlay('missing-heading', (r) => {
      const p = path.join(r, 'plugin-video', 'TEACH-VIDEO.md');
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(RUNTIME_SIGNATURES_HEADING, '## Removed Signatures'), 'utf8');
    });
    const rMissing = runPackCli(['--root', missingHeadingRoot, '--out', path.join(TMP, 'out-missing-heading'), '--skip-cards']);
    assert.notEqual(rMissing.status, 0);
    assert.match(rMissing.stderr, /skills\/ink-video\/TEACH-VIDEO\.md/);
    assert.match(rMissing.stderr, /## Runtime Signatures/);

    // 2. Duplicate ## Runtime Signatures heading in plugin/SKILL.md
    const dupHeadingRoot = createTempRepoOverlay('dup-heading', (r) => {
      const p = path.join(r, 'plugin', 'SKILL.md');
      fs.writeFileSync(p, `${fs.readFileSync(p, 'utf8')}\n## Runtime Signatures\n- duplicate\n`, 'utf8');
    });
    const rDup = runPackCli(['--root', dupHeadingRoot, '--out', path.join(TMP, 'out-dup-heading'), '--skip-cards']);
    assert.notEqual(rDup.status, 0);
    assert.match(rDup.stderr, /skills\/ink\/SKILL\.md/);
    assert.match(rDup.stderr, /duplicate/i);

    // 3. Missing symbol `ctx.beat` inside ## Runtime Signatures (even if present outside the section)
    const missingSymRoot = createTempRepoOverlay('missing-symbol', (r) => {
      const p = path.join(r, 'plugin-lesson', 'SKILL.md');
      const txt = fs.readFileSync(p, 'utf8').replace(/ctx\.beat/g, 'ctx.removed');
      // Add ctx.beat before ## Runtime Signatures to prove enforcement is scoped to the section
      const patched = txt.replace('## Runtime Signatures', 'Note outside section: ctx.beat\n\n## Runtime Signatures');
      fs.writeFileSync(p, patched, 'utf8');
    });
    const rSym = runPackCli(['--root', missingSymRoot, '--out', path.join(TMP, 'out-missing-symbol'), '--skip-cards']);
    assert.notEqual(rSym.status, 0);
    assert.match(rSym.stderr, /skills\/ink-lesson\/SKILL\.md/);
    assert.match(rSym.stderr, /ctx\.beat/);
  });

  test('validatePackedDocsFloor passes when a section mentions all 4 symbols and notes video-only scope', () => {
    const dist = path.join(TMP, 'floor-unit-pass');
    for (const rel of RUNTIME_SIGNATURES_TARGETS) {
      const dst = path.join(dist, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(
        dst,
        [
          '# Doc',
          '',
          RUNTIME_SIGNATURES_HEADING,
          ...RUNTIME_SIGNATURES_NAMES.map((n) => `- \`${n}\`: documented here (video-only note allowed).`),
          '',
          '## Next Section',
        ].join('\n'),
        'utf8',
      );
    }
    assert.deepEqual(validatePackedDocsFloor(dist), []);
  });

  test('per-file byte ceiling fails non-zero when a packed doc exceeds ceiling or lacks a ceiling entry', () => {
    // 1. Over ceiling: pad plugin/HOSTS.md above 3,000 B
    const hostsCeiling = PACKED_DOC_BYTE_CEILINGS['skills/ink/HOSTS.md'];
    const overRoot = createTempRepoOverlay('over-ceiling', (r) => {
      const p = path.join(r, 'plugin', 'HOSTS.md');
      const cur = fs.readFileSync(p, 'utf8');
      const padLen = hostsCeiling + 1 - Buffer.byteLength(cur, 'utf8');
      fs.writeFileSync(p, cur + 'x'.repeat(padLen), 'utf8');
    });
    const rOver = runPackCli(['--root', overRoot, '--out', path.join(TMP, 'out-over-ceiling'), '--skip-cards']);
    assert.notEqual(rOver.status, 0);
    assert.match(rOver.stderr, /skills\/ink\/HOSTS\.md/);
    assert.match(rOver.stderr, new RegExp(`${hostsCeiling + 1} B`));
    assert.match(rOver.stderr, new RegExp(`${hostsCeiling} B`));

    // 2. Unknown packed doc without an entry in PACKED_DOC_BYTE_CEILINGS
    const unknownRoot = createTempRepoOverlay('unknown-doc', (r) => {
      fs.writeFileSync(path.join(r, 'plugin-video', 'EXTRA-UNLISTED.md'), '# Unlisted\n', 'utf8');
    });
    const rUnknown = runPackCli(['--root', unknownRoot, '--out', path.join(TMP, 'out-unknown-doc'), '--skip-cards']);
    assert.notEqual(rUnknown.status, 0);
    assert.match(rUnknown.stderr, /skills\/ink-video\/EXTRA-UNLISTED\.md/);
  });

  test('validatePackedDocCeilings passes at exact ceiling and fails at ceiling + 1', () => {
    const dist = path.join(TMP, 'ceilings-unit');
    for (const [rel, ceil] of Object.entries(PACKED_DOC_BYTE_CEILINGS)) {
      const dst = path.join(dist, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, 'a'.repeat(ceil), 'utf8');
    }
    assert.deepEqual(validatePackedDocCeilings(dist), []);

    const targetRel = 'skills/ink/HOSTS.md';
    const ceil = PACKED_DOC_BYTE_CEILINGS[targetRel];
    fs.writeFileSync(path.join(dist, targetRel), 'a'.repeat(ceil + 1), 'utf8');
    const errs = validatePackedDocCeilings(dist);
    assert.equal(errs.length, 1);
    assert.match(errs[0], /skills\/ink\/HOSTS\.md/);
    assert.match(errs[0], new RegExp(`${ceil + 1} B`));
    assert.match(errs[0], new RegExp(`${ceil} B`));
  });

  test('validatePackedSkillLinks ignores external URLs, checks nested docs & #anchors, and blocks dist escapes', () => {
    const root = path.join(TMP, 'pack-links');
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
});
