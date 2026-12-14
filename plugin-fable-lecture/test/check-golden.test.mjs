import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lecturePaths } from '../kit/tools/source.mjs';
import { buildLecture } from '../kit/tools/build.mjs';
import { launch } from '../kit/tools/chrome.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(TEST_DIR, '..');
const GOLDEN_SRC = readFileSync(join(PLUGIN, 'examples', 'visium-corr.html'), 'utf8');

async function verifyBuiltInChrome(builtHtmlPath, expectTheme) {
  const b = await launch();
  try {
    const pg = await b.page();
    await pg.blockNetwork(['http://*', 'https://*']);
    await pg.size(1440, 900);
    await pg.openUrl(pathToFileURL(builtHtmlPath).href, {
      initScript: `window.__E = []; window.addEventListener('error', e => window.__E.push(String(e.message)));`
    });
    const res = await pg.eval(`(() => {
      var errs = window.__E || [];
      var theme = document.documentElement.dataset.theme;
      var katexCount = document.querySelectorAll('.katex').length;
      var badTex = document.querySelectorAll('.katex-error, .tex-fallback').length;
      // Open a symbol hover card and sweep knobs to verify zero .tex-fallback
      var sym = document.querySelector('.bk-sym[data-sym]');
      if (sym && window.Booster && window.Booster.card) window.Booster.card.show(sym, true);
      var cardFallbacks = document.querySelectorAll('#bk-card .tex-fallback, #bk-card .katex-error').length;
      if (window.Booster && window.Booster.card) window.Booster.card.hide(true);
      var sl = document.getElementById('knob-a');
      if (sl) { sl.value = '0'; sl.dispatchEvent(new Event('input', { bubbles: true })); sl.value = '1'; sl.dispatchEvent(new Event('input', { bubbles: true })); }
      var afterFallback = document.querySelectorAll('.katex-error, .tex-fallback').length;
      return { errs, theme, katexCount, badTex, cardFallbacks, afterFallback };
    })()`);
    assert.deepEqual(res.errs, []);
    assert.equal(res.theme, expectTheme);
    assert.ok(res.katexCount > 10);
    assert.equal(res.badTex, 0);
    assert.equal(res.cardFallbacks, 0);
    assert.equal(res.afterFallback, 0);
  } finally {
    await b.close();
  }
}

test('visium-corr golden example passes plan, check (4 sheets, 0 fails, >=24px hits, <=2px center), and offline build in Day & Night', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fable_lec_golden-'));
  try {
    mkdirSync(join(dir, 'lectures'), { recursive: true });
    writeFileSync(join(dir, 'lectures', 'visium-corr.html'), GOLDEN_SRC, 'utf8');
    const fp = lecturePaths(dir, 'visium-corr');

    for (const theme of ['day', 'night']) {
      const built = await buildLecture(fp, { theme });
      assert.equal(built.ok, true);
      assert.equal(built.theme, theme);
      assert.equal(built.keepKatex, false, `${theme} visium-corr should omit katex.min.js via __TEX_CACHE__`);
      assert.ok(built.kb <= 760, `${theme} offline bundle ${built.kb} KB exceeded 760 KB`);
      assert.ok(existsSync(fp.built));

      const meta = JSON.parse(readFileSync(fp.meta, 'utf8'));
      assert.equal(meta.ok, true);
      assert.equal(meta.fails.length, 0);
      assert.equal(meta.metrics.figuresChecked, 14);
      assert.ok(meta.metrics.centerDelta1440 <= 2, `1440 center delta ${meta.metrics.centerDelta1440}`);
      assert.ok(meta.metrics.centerDelta1920 <= 2, `1920 center delta ${meta.metrics.centerDelta1920}`);
      assert.ok(meta.metrics.minHitPx >= 24, `minHitPx ${meta.metrics.minHitPx} < 24px`);
      assert.ok(meta.metrics.sliderAvgMs < 20, `sliderAvgMs ${meta.metrics.sliderAvgMs} >= 20ms`);

      for (const sheet of ['sheet-desktop.png', 'sheet-frames.png', 'sheet-interactive.png', 'sheet-mobile.png']) {
        const sp = join(fp.out, sheet);
        assert.ok(existsSync(sp), `missing ${sheet}`);
        assert.ok(statSync(sp).size > 10000, `${sheet} too small`);
      }

      await verifyBuiltInChrome(fp.built, theme);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
