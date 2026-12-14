import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN, SIBLING_FABLE, UsageError, assertSafeWritePath } from '../kit/tools/safe.mjs';
import { profileCmd, readProfile, writeJson } from '../kit/tools/profile.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));

test('safe.mjs refuses writes inside plugin-fable-lecture/, plugin-fable/, viz-os home, and symlinks pointing there', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fable_lec_safe-'));
  const oldVizos = process.env.VIZOS_HOME;
  try {
    const fakeVizos = join(dir, 'vizos-home');
    mkdirSync(fakeVizos, { recursive: true });
    process.env.VIZOS_HOME = fakeVizos;

    assert.throws(() => assertSafeWritePath(join(PLUGIN, 'lectures', 'x.html')), UsageError);
    assert.throws(() => assertSafeWritePath(join(SIBLING_FABLE, 'kit', 'x.js')), UsageError);
    assert.throws(() => assertSafeWritePath(join(fakeVizos, 'learner.yaml')), UsageError);

    // Symlink pointing to existing folder inside plugin-fable-lecture
    const linkDir = join(dir, 'link-to-plugin');
    symlinkSync(join(PLUGIN, 'kit'), linkDir);
    assert.throws(() => assertSafeWritePath(join(linkDir, 'evil.js')), UsageError);

    // Dangling symlink whose target lies inside plugin-fable-lecture
    const dangling = join(dir, 'dangling');
    symlinkSync(join(PLUGIN, 'nonexistent-file.txt'), dangling);
    assert.throws(() => assertSafeWritePath(dangling), UsageError);

    // Safe project path outside protected roots
    const okPath = join(dir, 'my-lecture', 'out', 'demo', 'demo.html');
    assert.ok(assertSafeWritePath(okPath).startsWith(dir));
  } finally {
    if (oldVizos === undefined) delete process.env.VIZOS_HOME;
    else process.env.VIZOS_HOME = oldVizos;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('profile checkin records self-report atomically without auto-promoting exposure levels, and import-vizos stays read-only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fable_lec_prof-'));
  try {
    const pFile = join(dir, 'learner.json');
    const seed = {
      schema_version: 2,
      knows: { l2_norm: 1, pearson_vs_cosine: 1 },
      concepts: {
        l2_norm: { evidence: { level: 1, status: 'confirmed' }, exposure: { count: 0 } },
        pearson_vs_cosine: { evidence: { level: 1, status: 'confirmed' }, exposure: { count: 0 } }
      },
      anchors: [], prefers: [], confusions: [], history: [], checkins: []
    };
    writeJson(pFile, seed);

    const rc = profileCmd('checkin', ['visium-corr'], {
      profile: pFile,
      solid: 'l2_norm',
      shaky: 'pearson_vs_cosine',
      lost: 'scale_shift'
    });
    assert.equal(rc, 0);

    const updated = readProfile(pFile);
    assert.equal(updated.checkins.length, 1);
    assert.deepEqual(updated.checkins[0].solid, ['l2_norm']);
    assert.deepEqual(updated.checkins[0].shaky, ['pearson_vs_cosine']);
    assert.deepEqual(updated.checkins[0].lost, ['scale_shift']);
    assert.equal(updated.checkins[0].auto_promoted, false);
    /* Levels must NOT be auto-promoted */
    assert.equal(updated.knows.l2_norm, 1);
    assert.equal(updated.concepts.l2_norm.evidence.level, 1);

    // import-vizos reads YAML read-only
    const yamlPath = join(dir, 'learner.yaml');
    const yamlText = 'knows:\n  dot_product: 2\nanchors:\n  - thermometers\n';
    writeFileSync(yamlPath, yamlText, 'utf8');
    profileCmd('import-vizos', [], { profile: pFile, from: yamlPath });
    assert.equal(readFileSync(yamlPath, 'utf8'), yamlText);
    const afterImport = readProfile(pFile);
    assert.equal(afterImport.knows.dot_product, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
