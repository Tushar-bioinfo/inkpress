import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(TEST_DIR, '..');
const FABLE_PLUGIN = resolve(PLUGIN, '..', 'plugin-fable');

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

test('kit/SHARED.json matches plugin-fable-lecture and untouched plugin-fable byte-for-byte', () => {
  const manifestPath = join(PLUGIN, 'kit', 'SHARED.json');
  assert.ok(existsSync(manifestPath), 'SHARED.json exists');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entries = Object.entries(manifest.files || {});
  assert.ok(entries.length >= 28, `expected >= 28 shared entries, got ${entries.length}`);

  for (const [rel, meta] of entries) {
    const localFile = join(PLUGIN, rel);
    const upstreamFile = join(FABLE_PLUGIN, meta.from || rel);
    assert.ok(existsSync(localFile), `missing local vendored file: ${rel}`);
    assert.ok(existsSync(upstreamFile), `missing upstream plugin-fable file: ${meta.from || rel}`);
    const localHash = sha256(localFile);
    const upstreamHash = sha256(upstreamFile);
    assert.equal(localHash, meta.sha256, `manifest hash drift on ${rel}`);
    assert.equal(localHash, upstreamHash, `upstream plugin-fable drift on ${rel}`);
  }
});
