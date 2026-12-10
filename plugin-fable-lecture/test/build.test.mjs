import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lecturePaths } from '../kit/tools/source.mjs';
import { buildLecture } from '../kit/tools/build.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(TEST_DIR, '..');
const STATIC_HTML = readFileSync(join(PLUGIN, 'kit', 'template', 'lecture.html'), 'utf8')
  .replaceAll('__ID__', 'demo')
  .replaceAll('__TITLE__', 'Static Demo')
  .replaceAll('__THEME__', 'day');

function makeProject(id, html) {
  const dir = mkdtempSync(join(tmpdir(), 'fable_lec_build-'));
  mkdirSync(join(dir, 'lectures'), { recursive: true });
  writeFileSync(join(dir, 'lectures', `${id}.html`), html, 'utf8');
  return dir;
}

test('build defaults to Day Soft Cream, emits zero night/switcher CSS, subsets KaTeX fonts, and omits katex.min.js on static TeX', async () => {
  const dir = makeProject('demo', STATIC_HTML);
  try {
    const fp = lecturePaths(dir, 'demo');
    const res = await buildLecture(fp, { skipCheck: true });
    assert.equal(res.ok, true);
    assert.equal(res.theme, 'day');
    assert.equal(res.keepKatex, false);
    assert.ok(res.kb <= 600, `expected static bundle <= 600 KB, got ${res.kb} KB`);
    assert.ok(res.katexFonts > 0 && res.katexFonts < 20, `expected subsetted fonts (0 < n < 20), got ${res.katexFonts}`);

    const html = readFileSync(fp.built, 'utf8');
    assert.ok(html.includes('data-paper="soft-cream" data-theme="day" data-glow="plate"'));
    assert.ok(html.includes('#EFE4CC'));
    assert.ok(/--eq-bump:\s*4px\b/.test(html));
    assert.ok(!html.includes('[data-paper="pitch"]'));
    assert.ok(!/\bswitch-strip\b/.test(html));
    assert.ok(!/\bdata-set-paper\b/.test(html));
    assert.ok(!/\bdata-set-eq\b/.test(html));
    assert.ok(!html.includes('data-inlined="katex.min.js"'));
    assert.ok(html.includes('window.__TEX_CACHE__='));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build --theme night emits Pitch Black with zero day CSS', async () => {
  const dir = makeProject('demo', STATIC_HTML);
  try {
    const fp = lecturePaths(dir, 'demo');
    const res = await buildLecture(fp, { skipCheck: true, theme: 'night' });
    assert.equal(res.ok, true);
    assert.equal(res.theme, 'night');
    const html = readFileSync(fp.built, 'utf8');
    assert.ok(html.includes('data-paper="pitch" data-theme="night" data-glow="plate"'));
    assert.ok(html.includes('#08080B'));
    assert.ok(!html.includes('[data-paper="soft-cream"]'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build retains katex.min.js when dynamic TeX is detected or --keep-katex is passed', async () => {
  const dynHtml = STATIC_HTML.replace(
    'draw: function (S, st, X) {',
    'live: function (S, st, X) { X.L.eq(S, "x=" + st.a, 500, 100); },\n        draw: function (S, st, X) {'
  );
  const dir = makeProject('dyn', dynHtml);
  try {
    const fp = lecturePaths(dir, 'dyn');
    const res = await buildLecture(fp, { skipCheck: true });
    assert.equal(res.keepKatex, true);
    assert.ok(res.kb <= 850, `expected dynamic bundle <= 850 KB, got ${res.kb} KB`);
    const html = readFileSync(fp.built, 'utf8');
    assert.ok(html.includes('data-inlined="katex.min.js"'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build refuses to overwrite or write output HTML when plan fails', async () => {
  const badHtml = STATIC_HTML.replace('\\s{mse}', '\\s{missing_sym}');
  const dir = makeProject('bad', badHtml);
  try {
    const fp = lecturePaths(dir, 'bad');
    mkdirSync(fp.out, { recursive: true });
    writeFileSync(fp.built, 'KEEP_EXISTING', 'utf8');
    await assert.rejects(() => buildLecture(fp, { skipCheck: true }), /plan failed/);
    assert.equal(readFileSync(fp.built, 'utf8'), 'KEEP_EXISTING');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
