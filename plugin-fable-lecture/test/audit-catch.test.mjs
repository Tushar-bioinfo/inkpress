import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lecturePaths } from '../kit/tools/source.mjs';
import { checkLecture } from '../kit/tools/check.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(TEST_DIR, '..');
const BASE = readFileSync(join(PLUGIN, 'kit', 'template', 'lecture.html'), 'utf8')
  .replaceAll('__ID__', 'neg')
  .replaceAll('__TITLE__', 'Negative Fixture')
  .replaceAll('__THEME__', 'day');

const ADVERSARIAL_CASES = [
  ['externalRequest', BASE.replace('<article', '<script src="https://evil.example.com/leak.js"></script><article')],
  ['katexError', BASE.replace('@MSE@', '@MSE@ $\\invalidcommandxyz$')],
  ['hOverflow', BASE.replace('</article>', '<div style="width:2000px;height:8px">wide</div></article>')],
  ['textOnLine', BASE.replace("L.line(S, px(0), py(0), px(4), py(4), { w: 3, dash: [10, 8], seed: 'dg' });", "L.line(S, px(0), py(0), px(4), py(4), { w: 3, dash: [10, 8], seed: 'dg' });\n            L.line(S, 200, 400, 700, 400, { w: 4, seed: 'badl' });\n            L.label(S, 'AcrossLine', 450, 400, { size: 28 });")],
  ['lowContrast', BASE.replace('</article>', '<p style="color:#FF4F8B">Forbidden pink prose</p></article>')],
  ['brokenLink_sym', BASE.replace('</article>', '<p><span data-sym="no_such_sym">x</span></p></article>')],
  ['brokenLink_part', BASE.replace('data-part="drops"', 'data-part="no_such_part"')],
  ['interactiveError', BASE.replace('</article>', '<div class="bk-panel"><span class="bk-wit-num" id="wbad">1</span><input type="range" id="badsl" min="0" max="1" step="0.5" value="0.5"></div></article>').replace("checkin: { host: '#checkin', topic: 'neg' }", "checkin: { host: '#checkin', topic: 'neg' },\n  onBoot: function () { var sl = document.getElementById('badsl'), w = document.getElementById('wbad'); sl.addEventListener('input', function () { w.textContent = 'NaN'; }); }")],
  ['liveSvgFilter', BASE.replace("S.part('axes', function () {", "S.raw('<defs><filter id=\"fuzz\"><feTurbulence baseFrequency=\"0.05\"/></filter></defs>');\n          S.part('axes', function () {")],
  ['tinyHitTarget', BASE.replace("S.part('pts', function () {", "S.part('tiny', function () { S.raw('<circle cx=\"500\" cy=\"300\" r=\"4\" fill=\"#3D2DA8\"/>'); }, { tip: 'Tiny|4px|unpadded', hitPad: false });\n          S.part('pts', function () {")],
  ['themeLeak', BASE.replace('<article', '<header class="switch-strip">Switch</header><article')],
  ['quizInFigure', BASE.replace("checkin: { host: '#checkin', topic: 'neg' }", "checkin: { host: '#checkin', topic: 'neg' },\n  onBoot: function () { var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Predict'; document.querySelector('.bk-fig').appendChild(b); }")]
];

test('audit catches all 12 adversarial defect classes with exact rule names', async () => {
  const rootTmp = mkdtempSync(join(tmpdir(), 'fable_lec_adv-'));
  try {
    // Run in batches of 2 single-worker Chrome checks to stay within CPU core count (~12-16s total)
    for (let i = 0; i < ADVERSARIAL_CASES.length; i += 2) {
      const batch = ADVERSARIAL_CASES.slice(i, i + 2);
      await Promise.all(batch.map(async ([label, html], idx) => {
        const expectedRule = label.split('_')[0];
        const dir = join(rootTmp, `case-${i + idx}-${label}`);
        mkdirSync(join(dir, 'lectures'), { recursive: true });
        writeFileSync(join(dir, 'lectures', 'neg.html'), html, 'utf8');
        const res = await checkLecture(lecturePaths(dir, 'neg'), {
          only: 'v1440,v390',
          workers: 1,
          skipSheets: true,
          quiet: true
        });
        assert.equal(res.ok, false, `expected ${label} to fail check`);
        assert.ok(
          res.fails.some((f) => f.rule === expectedRule),
          `${label}: expected rule "${expectedRule}", got [${res.fails.map((f) => `${f.rule}:${f.msg}`).join(' | ')}]`
        );
      }));
    }
  } finally {
    rmSync(rootTmp, { recursive: true, force: true });
  }
});
