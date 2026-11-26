import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { CLASS_FONT_FAMILIES, buildSharedHead } from '../cli/bundle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function escapeScriptBody(js) {
  return String(js || '').replace(/<\/(script)/gi, '<\\/$1');
}

function makeSilentWavDataUri(durSec = 2.0, sampleRate = 8000) {
  const numSamples = Math.max(800, Math.round(durSec * sampleRate));
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  return 'data:audio/wav;base64,' + buf.toString('base64');
}

function buildL3FixtureHtml({ pal = 'rose', knows = 1, includeInk = true } = {}) {
  const head = buildSharedHead({ looks: ['plate'], fontFamilies: CLASS_FONT_FAMILIES, includeTypeCss: false });
  const classCss = fs.readFileSync(path.join(ROOT, 'engine', 'class-shell.css'), 'utf8')
    .replace(/url\((['"]?)vendor\/fonts\/inter-tight\.woff2\1\)/g, () => {
      const b64 = fs.readFileSync(path.join(ROOT, 'engine', 'vendor', 'fonts', 'inter-tight.woff2')).toString('base64');
      return `url("data:font/woff2;base64,${b64}")`;
    });

  const scripts = [
    'engine/vendor/katex/katex.min.js',
    ...(includeInk ? ['engine/tokens.js', 'engine/riso.js', 'engine/ink.js', 'engine/looks.js'] : []),
    'engine/class-shell.js',
  ];

  const wavUri = makeSilentWavDataUri(2.0);
  const fixtureBoot = `
  (function () {
    'use strict';
    var INIT_PAL = ${JSON.stringify(pal)};
    var KNOWS = ${JSON.stringify(knows)};
    var WAV_URI = ${JSON.stringify(wavUri)};
    var state = { n: 14, s: 9.5, activeClause: null, clauseCalls: [] };

    function computeNumbers() {
      var n = state.n;
      var s = state.s;
      var se = s / Math.sqrt(n);
      var tStar = n <= 14 ? 2.160 : (n <= 20 ? 2.093 : 2.045);
      var me = tStar * se;
      return {
        n: n,
        s: s,
        xbar: 63.3,
        df: n - 1,
        se: se,
        tStar: tStar,
        me: me,
      };
    }

    var stageApi;
    if (window.Ink && typeof Ink.scene === 'function') {
      Ink.scene({
        id: 'l3-test-stage',
        dur: 3,
        draw: function (S) {
          var c = computeNumbers();
          S.plotBox(140, 110, 1640, 860, { c: 'ink' });
          S.label(320, 210, 'sample mean x\\u0304 = 63.3 bpm', { font: 'labelVideo', size: 42, c: 'c1', qual: true, live: ST_STATE.step === 1 ? 1 : 0 });
          S.label(1420, 260, 'sample SD s = ' + c.s.toFixed(1) + ' bpm', { font: 'labelVideo', size: 40, c: 'c2', qual: true, live: ST_STATE.step === 2 ? 1 : 0 });
          S.math(960, 560, '\\\\mathrm{ME} = ' + c.tStar.toFixed(3) + ' \\\\times \\\\dfrac{' + c.s.toFixed(1) + '}{\\\\sqrt{' + c.n + '}} = ' + c.me.toFixed(2), { size: 64, c: 'c3', live: ST_STATE.activeClause === 1 ? 1 : 0 });
        }
      });
      var ST_STATE = { step: 1, activeClause: null };
      var ctrl = null;
      stageApi = {
        mount: function (el, ST) {
          ST_STATE = ST;
          ctrl = Ink.mount(el, { scene: 'l3-test-stage', look: 'plate', pal: INIT_PAL, t: 0, ui: false });
          this.ready = ctrl.ready;
        },
        draw: function (ST) {
          ST_STATE = ST;
          if (ctrl) ctrl.seek((ST.step - 1) * 0.5);
        },
        setPalette: function (palId) {
          if (ctrl && typeof ctrl.setPalette === 'function') ctrl.setPalette(palId);
        },
        setActiveClause: function (idx) {
          state.activeClause = idx;
          state.clauseCalls.push(idx);
        },
        getActiveAnchorBox: function () {
          return { x: 1380, y: 200, w: 320, h: 140 };
        }
      };
    } else {
      stageApi = {
        mount: function (el) {
          el.innerHTML = '<svg viewBox="0 0 1920 1080"><rect x="120" y="120" width="1680" height="840" fill="none" stroke="currentColor" stroke-width="4"/></svg>';
        },
        draw: function () {},
        setActiveClause: function (idx) {
          state.activeClause = idx;
          state.clauseCalls.push(idx);
        },
        getActiveAnchorBox: function () {
          return { x: 1400, y: 240, w: 300, h: 160 };
        }
      };
    }

    var shell = InkClassShell.mount({
      root: '#lesson',
      pal: INIT_PAL,
      cover: {
        kick: 'PHC 6756 · Module 3.1',
        title: 'Why the t cutoff sits wider than z',
        lead: 'Replace unknown population spread with sample SD, and the tails widen to pay for the extra guesswork.',
        legend: [
          ['c1', 'x̄', 'sample mean of the 14 resting pulses', 'xbar'],
          ['c2', 's', 'sample SD of individuals (bpm)', 's'],
          ['c3', 'SE', 'standard error of the sample mean', 'se']
        ]
      },
      knobs: [
        { id: 'n', tex: 'n', min: 6, max: 40, step: 1, value: 14, color: 'c1', digits: 0 },
        { id: 's', tex: 's', min: 4, max: 18, step: 0.5, value: 9.5, color: 'c2', digits: 1 }
      ],
      onKnob: function (id, v) { state[id] = v; },
      onReset: function () { state.n = 14; state.s = 9.5; },
      calc: computeNumbers,
      audioClips: {
        'move-1': {
          src: WAV_URI,
          durSec: 24,
          clauses: [
            { index: 0, beatStartSec: 0, beatEndSec: 12, text: 'Fourteen adults give a sample mean x-bar of 63.3 bpm.' },
            { index: 1, beatStartSec: 12, beatEndSec: 24, text: 'Their sample SD of individuals is s = 9.5 bpm.' }
          ]
        }
      },
      l3: {
        knows: KNOWS,
        answer: {
          title: 'Short answer',
          say: function (c, h) {
            return 'Because ' + h.sym('s', 's') + ' varies from sample to sample, the ratio uses Student t with ' + c.df + ' degrees of freedom.';
          }
        },
        refreshers: [
          {
            id: 'ref-se',
            concept: 'standard-error',
            title: 'What is standard error of the mean?',
            body: function (c, h) { return 'Standard error shrinks individual spread by ' + h.K('\\\\sqrt{n}') + ', not ' + h.K('n') + '.'; },
            tex: '\\\\mathrm{SE} = \\\\dfrac{s}{\\\\sqrt{n}}'
          }
        ],
        moves: [
          {
            id: 'move-1',
            fig: 1,
            layout: 'spacious',
            clauses: [
              'Fourteen adults give a sample mean x-bar of 63.3 bpm.',
              'Their sample SD of individuals is s = 9.5 bpm.'
            ],
            callout: {
              title: 'Why not use z right away?',
              tone: 'c4',
              text: 'Replacing population sigma with a noisy sample s stretches the sampling tails.'
            },
            formulaOrigin: {
              title: 'Where the SE denominator comes from',
              body: 'Averaging independent draws cuts variance by n, so SD shrinks by the square root.',
              tex: '\\\\mathrm{Var}(\\\\bar{x}) = \\\\dfrac{\\\\sigma^2}{n}'
            }
          },
          {
            id: 'move-2',
            fig: 2,
            layout: 'compact',
            say: function (c, h) {
              return 'With ' + h.K('n = ' + c.n) + ', the critical value holds steady at ' + h.K('t^* = ' + c.tStar.toFixed(3)) + '.';
            },
            diagram: 's (bpm) ──▶ SE = s / √n ──▶ ME = t* × SE'
          }
        ],
        worked: {
          title: 'Worked calculation ladder',
          fig: 2,
          rows: [
            {
              id: 'se',
              step: 'SE',
              prefix: 'SE =',
              color: 'c3',
              pluggedTex: function (c) { return '\\\\dfrac{' + c.s.toFixed(1) + '}{\\\\sqrt{' + c.n + '}}'; },
              format: function (c) { return c.se.toFixed(3); }
            },
            {
              id: 'me',
              step: 'ME',
              prefix: 'ME =',
              color: 'c1',
              pluggedTex: function (c) { return c.tStar.toFixed(3) + ' \\\\times ' + c.se.toFixed(3); },
              format: function (c) { return c.me.toFixed(2); }
            }
          ]
        },
        breaks: {
          title: 'When z breaks down on small samples',
          say: 'Using 1.96 from z ignores uncertainty in s and under-covers the true mean.',
          moveId: 'move-1',
          moveLabel: 'Jump back to sample move →',
          errata: [
            { courseSays: 'Use t whenever sigma is unknown', convention: 'Exact rule', whatWeUse: 't* = 2.160 for df = 13' }
          ]
        },
        doNotConfuse: {
          leftHeader: 'Standard error (SE)',
          rightHeader: 'Sample SD (s)',
          rows: [
            { this: 'Spread of sample means', that: 'Spread of individual adults' },
            { this: 'Shrinks as n grows', that: 'Stays near population spread' }
          ]
        },
        examAngles: [
          {
            id: 'exam-1',
            kind: 'reversed',
            fig: 2,
            hold: true,
            q: function (c, h) { return 'If we double sample SD without changing n, what happens to margin of error (?) when n = ' + h.maskHtml('exam-1', String(c.n)) + '?'; },
            a: function (c) { return 'Margin of error doubles too, reaching ' + (c.me * 2).toFixed(2) + ' bpm.'; }
          }
        ],
        ruleSentence: {
          text: 'Estimate individual spread with s, divide by root n for SE, and widen the cutoff with t*.'
        },
        symbolLedger: [
          { key: 'xbar', tex: '\\\\bar{x}', name: 'sample mean of the 14 pulses', now: function (c) { return c.xbar.toFixed(1); }, unit: 'bpm', color: 'c1' },
          { key: 's', tex: 's', name: 'sample SD of individuals', now: function (c) { return c.s.toFixed(1); }, unit: 'bpm', color: 'c2' },
          { key: 'se', tex: '\\\\mathrm{SE}', name: 'standard error of the sample mean', now: function (c) { return c.se.toFixed(3); }, unit: 'bpm', color: 'c3' }
        ],
        readNext: '<b>Read next →</b> Confidence interval bounds and paired differences.',
        provenance: {
          claim: 'Small-sample intervals need t(n - 1) critical values.',
          evidence: 'Student (1908) exact pivot distribution for normal samples.',
          uncertainty: 'Skewed small samples still distort symmetry.',
          unknown: 'True population mean mu and spread sigma.'
        },
        sources: [
          { title: 'PHC 6756 Lecture Notes', where: 'Module 3.1, slides 4-11' }
        ]
      },
      stage: stageApi
    });

    window.__l3Test = { shell: shell, state: state, computeNumbers: computeNumbers };
  })();
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>InkClassShell L3+ Test</title>
  <style>${head.fontsCss}</style>
  <style>${head.katexCss}</style>
  <style>${classCss}</style>
</head>
<body>
  <main id="lesson"></main>
  ${scripts.map((rel) => `<script>${escapeScriptBody(read(rel))}</script>`).join('\n  ')}
  <script>${escapeScriptBody(fixtureBoot)}</script>
</body>
</html>`;
}

test('Static invariants: class-shell.css keeps 1B+C1-0, strict 16:9 zero-stretch, nowrap (?) and no OS auto-dark; class-shell.js avoids Math.random', () => {
  const css = read('engine/class-shell.css');
  const js = read('engine/class-shell.js');

  assert.ok(!/prefers-color-scheme\s*:\s*dark/i.test(css), 'never use OS auto-dark media query');
  assert.ok(css.includes('URL(#crayon-c1-0)'), 'uses uppercase URL(#crayon-c1-0) for C1-0 filter');
  assert.ok(!/\burl\(#crayon-c1-0\)/i.test(css.replace(/URL\(#crayon-c1-0\)/g, '')), 'avoid lowercase url(#...) that trips css inliner');
  assert.ok(css.includes(':where(') && css.includes("'Shantell Sans'") && css.includes('.mathnormal'), '1B KaTeX rules included');
  assert.ok(css.includes('aspect-ratio: 16 / 9'), '16:9 aspect-ratio enforced');
  assert.ok(css.includes('.icls .stagebox > svg') && !/^\s*\.icls\s+\.stagebox\s+svg\b/m.test(css), 'only direct child svg/canvas sized inside stagebox');
  assert.ok(!/scaleX\s*\(/i.test(css), 'never apply CSS scaleX distortion');
  assert.ok(css.includes('.icls .icls-mask-nowrap') && css.includes('white-space: nowrap'), 'icls-mask-nowrap rule present');
  assert.ok(!/\bMath\.random\s*\(/.test(js), 'class-shell.js must not call Math.random()');
});

test('Chromium Desktop (1440x900) & Split-Pane: 9 L3+ sections, 1B+C1-0 Rose & Night, live sliders, Listen clause sync, tap chips, ZERO aspect distortion', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'icls-l3-desk-'));
  const htmlPath = path.join(tmpDir, 'l3-knows1.html');
  const htmlClosedPath = path.join(tmpDir, 'l3-knows2.html');
  fs.writeFileSync(htmlPath, buildL3FixtureHtml({ pal: 'rose', knows: 1, includeInk: true }));
  fs.writeFileSync(htmlClosedPath, buildL3FixtureHtml({ pal: 'rose', knows: 2, includeInk: true }));

  try {
    await withBrowser(async (browser) => {
      const page = await browser.page(htmlPath, { width: 1440, height: 900 });
      try {
        const init = await page.eval(`(() => {
          const root = document.querySelector('#lesson');
          const sections = [...root.querySelectorAll('.scene[data-section]')].map(s => s.dataset.section);
          const ref = root.querySelector('details.icls-refresher');
          const more = root.querySelector('details.icls-more');
          const maskEl = root.querySelector('.icls-mask-nowrap');
          const maskStyle = maskEl ? getComputedStyle(maskEl) : null;
          const eqKatexEl = root.querySelector('.icls .icls-worked .katex') || root.querySelector('.icls .mb .katex') || root.querySelector('.icls .eq .katex');
          const katexFilter = eqKatexEl ? getComputedStyle(eqKatexEl).filter : '';
          const labEl = root.querySelector('.icls .ink-lab-item');
          const labFilter = labEl ? getComputedStyle(labEl).filter : '';
          const labKatexEl = labEl ? labEl.querySelector('.katex') : null;
          const labKatexFilter = labKatexEl ? getComputedStyle(labKatexEl).filter : '';
          const mordEl = root.querySelector('.icls .katex .mord');
          const varEl = root.querySelector('.icls .katex .mathnormal');
          const dncTh = root.querySelector('.icls-dnc th');
          const listenBtn = root.querySelector('.icls-listen-btn');
          const workedStep = root.querySelector('.icls-worked-step');
          const workedPrefix = root.querySelector('.icls-worked-prefix');
          const stageRect = root.querySelector('.stagebox').getBoundingClientRect();
          return {
            sections,
            pal: root.getAttribute('data-pal'),
            hasCrayonFilter: Boolean(document.getElementById('crayon-c1-0')),
            katexFilter,
            labFilter,
            labKatexFilter,
            mordFont: mordEl ? getComputedStyle(mordEl).fontFamily : '',
            varFont: varEl ? getComputedStyle(varEl).fontFamily : '',
            varStyle: varEl ? getComputedStyle(varEl).fontStyle : '',
            refOpen: ref ? ref.open : null,
            moreOpen: more ? more.open : null,
            maskText: maskEl ? maskEl.textContent : '',
            maskWhiteSpace: maskStyle ? maskStyle.whiteSpace : '',
            maskRectCount: maskEl ? maskEl.getClientRects().length : 0,
            dncHeaderColor: dncTh ? getComputedStyle(dncTh).color : '',
            listenText: listenBtn ? listenBtn.textContent.trim() : '',
            workedStepText: workedStep ? workedStep.textContent.trim() : '',
            workedPrefixText: workedPrefix ? workedPrefix.textContent.trim() : '',
            stageRatio: stageRect.width / stageRect.height,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        })()`);

        assert.deepEqual(init.sections, [
          'answer', 'refreshers', 'moves', 'worked', 'breaks',
          'do-not-confuse', 'exam-angles', 'symbol-ledger', 'provenance',
        ], 'all 9 L3+ sections rendered');
        assert.equal(init.pal, 'rose');
        assert.equal(init.hasCrayonFilter, true, '#crayon-c1-0 injected into DOM');
        assert.match(init.katexFilter, /crayon-c1-0/, 'Equation KaTeX uses #crayon-c1-0 filter in Rose');
        assert.match(init.labFilter, /crayon-c1-0/, 'S1 .ink-lab-item carries #crayon-c1-0 filter in Rose');
        assert.equal(init.labKatexFilter, 'none', 'S1 .ink-lab-item child .katex uses filter: none without double-filtering');
        assert.match(init.mordFont, /Shantell Sans/, '1B Shantell Sans on digits/operators');
        assert.match(init.varFont, /KaTeX_Math/, '1B KaTeX_Math on variables');
        assert.equal(init.varStyle, 'italic', '1B italic variables');
        assert.equal(init.refOpen, true, 'refresher opens automatically when knows <= 1');
        assert.equal(init.moreOpen, false, 'go-deeper fold starts closed');
        assert.equal(init.maskText, '(?)');
        assert.equal(init.maskWhiteSpace, 'nowrap');
        assert.equal(init.maskRectCount, 1, 'mask stays on a single line');
        assert.equal(init.dncHeaderColor, 'rgb(43, 26, 79)', 'Do Not Confuse header uses dark --ink');
        assert.equal(init.listenText, '▶ 0:24', 'per-move Listen pill formats clip duration');
        assert.equal(init.workedStepText, 'SE');
        assert.equal(init.workedPrefixText, 'SE =');
        assert.ok(Math.abs(init.stageRatio - 16 / 9) < 0.03, `initial desktop ratio ~16/9, got ${init.stageRatio}`);
        assert.ok(init.overflowX <= 0, `no horizontal overflow on desktop, got ${init.overflowX}`);

        // Tap-to-explain symbol chip popover
        await page.eval(`document.querySelector('.icls-sym-chip[data-sym-key="s"]').click()`);
        const chipOpen = await page.eval(`(() => {
          const pop = document.querySelector('.icls-chip-pop');
          const r = pop.getBoundingClientRect();
          return { hidden: pop.hidden, text: pop.textContent, right: r.right, vw: window.innerWidth };
        })()`);
        assert.equal(chipOpen.hidden, false, 'chip popover opens on tap');
        assert.ok(chipOpen.text.includes('sample SD of individuals') && chipOpen.text.includes('9.5'), 'popover shows qualified name + live value');
        assert.ok(chipOpen.right <= chipOpen.vw, 'popover clamped inside viewport');
        await page.eval(`document.querySelector('.cover h1').click()`);
        assert.equal(await page.eval(`document.querySelector('.icls-chip-pop').hidden`), true, 'tap elsewhere closes chip popover');

        // Open a <details class="icls-more"> fold, then move slider s from 9.5 -> 12.0 and verify live update preserves fold
        await page.eval(`document.querySelector('details.icls-more').open = true;`);
        await page.eval(`(() => {
          const inp = document.getElementById('ctl-s');
          inp.value = '12.0';
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        })()`);
        await new Promise((r) => setTimeout(r, 80));
        const afterKnob = await page.eval(`(() => ({
          moreOpen: document.querySelector('details.icls-more').open,
          seRes: document.querySelector('[data-worked-res="0"]').textContent.trim(),
          meRes: document.querySelector('[data-worked-res="1"]').textContent.trim(),
          ledgerS: document.querySelector('[data-ledger-now="1"]').textContent.trim(),
          ledgerSE: document.querySelector('[data-ledger-now="2"]').textContent.trim(),
        }))()`);
        assert.equal(afterKnob.moreOpen, true, 'live slider refresh preserves open <details> folds');
        const expSE = (12.0 / Math.sqrt(14)).toFixed(3);
        const expME = (2.160 * (12.0 / Math.sqrt(14))).toFixed(2);
        assert.equal(afterKnob.seRes, expSE, 'Worked Breakdown SE updated live');
        assert.equal(afterKnob.meRes, expME, 'Worked Breakdown ME updated live');
        assert.equal(afterKnob.ledgerS, '12.0', 'Symbol Ledger s Now updated live');
        assert.equal(afterKnob.ledgerSE, expSE, 'Symbol Ledger SE Now updated live');

        // Per-move Listen clause highlight sync + stage.setActiveClause callback
        await page.eval(`(() => {
          window.__l3Test.shell.playStep('move-1');
          window.__l3Test.shell.syncAudioTime('move-1', 15);
        })()`);
        const audioSync = await page.eval(`(() => {
          const mk = [...document.querySelectorAll('.st[data-id="move-1"] .icls-clause.mk')].map(el => el.dataset.clauseIdx);
          const btnText = document.querySelector('.st[data-id="move-1"] .icls-listen-btn').textContent.trim();
          return {
            mk,
            btnText,
            stageClause: window.__l3Test.state.activeClause,
            calls: window.__l3Test.state.clauseCalls.slice(),
          };
        })()`);
        assert.deepEqual(audioSync.mk, ['1'], 'clause 1 highlighted with .mk at 15s');
        assert.match(audioSync.btnText, /^❚❚ 0:15 \/ 0:24/, 'Listen pill shows elapsed / duration');
        assert.equal(audioSync.stageClause, 1, 'stage.setActiveClause received clause index 1');

        // Switch to Night palette via header toggle button
        await page.eval(`document.querySelector('.icls-pal-btn').click()`);
        const nightCheck = await page.eval(`(() => {
          const root = document.querySelector('#lesson');
          const eqKatexEl = root.querySelector('.icls .icls-worked .katex') || root.querySelector('.icls .mb .katex') || root.querySelector('.icls .eq .katex');
          const labEl = root.querySelector('.icls .ink-lab-item');
          const labKatexEl = labEl ? labEl.querySelector('.katex') : null;
          const dncTh = root.querySelector('.icls-dnc th');
          return {
            pal: root.getAttribute('data-pal'),
            hasDarkClass: root.classList.contains('ink-dark'),
            paperBg: getComputedStyle(root).backgroundColor,
            katexFilter: eqKatexEl ? getComputedStyle(eqKatexEl).filter : '',
            labFilter: labEl ? getComputedStyle(labEl).filter : '',
            labKatexFilter: labKatexEl ? getComputedStyle(labKatexEl).filter : '',
            dncHeaderColor: dncTh ? getComputedStyle(dncTh).color : '',
          };
        })()`);
        assert.equal(nightCheck.pal, 'night');
        assert.equal(nightCheck.hasDarkClass, true);
        assert.equal(nightCheck.paperBg, 'rgb(21, 18, 43)', 'Night paper #15122B applied');
        assert.match(nightCheck.katexFilter, /crayon-c1-0/, 'Equation KaTeX keeps #crayon-c1-0 in Night palette');
        assert.match(nightCheck.labFilter, /crayon-c1-0/, 'S1 .ink-lab-item keeps #crayon-c1-0 in Night palette');
        assert.equal(nightCheck.labKatexFilter, 'none', 'S1 .ink-lab-item child .katex avoids double-filtering in Night palette');
        assert.equal(nightCheck.dncHeaderColor, 'rgb(245, 234, 211)', 'Night headers stay high-contrast cream --ink');

        // Split-pane drag / resize positions: ZERO figure stretching or overflow
        await page.eval(`(() => {
          const sp = document.querySelector('.fsplit');
          const fb = document.querySelector('.fb').getBoundingClientRect();
          sp.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: fb.left + fb.width * 0.7, pointerId: 1, bubbles: true }));
          sp.dispatchEvent(new PointerEvent('pointermove', { clientX: fb.left + fb.width * 0.48, pointerId: 1, bubbles: true }));
          sp.dispatchEvent(new PointerEvent('pointerup', { clientX: fb.left + fb.width * 0.48, pointerId: 1, bubbles: true }));
          return window.__l3Test.shell.split;
        })()`);
        await new Promise((r) => setTimeout(r, 40));
        const dragged = await page.eval(`(() => {
          const r = document.querySelector('.stagebox').getBoundingClientRect();
          return { split: window.__l3Test.shell.split, ratio: r.width / r.height, overflowX: document.documentElement.scrollWidth - window.innerWidth };
        })()`);
        assert.equal(typeof dragged.split, 'number', 'pointer drag on .fsplit sets numeric split ratio');
        assert.ok(Math.abs(dragged.ratio - 16 / 9) < 0.03, `pointer-dragged ratio ~16/9, got ${dragged.ratio}`);
        assert.ok(dragged.overflowX <= 0, `pointer-dragged overflowX <= 0, got ${dragged.overflowX}`);

        for (const sp of [0.42, 0.55, 0.72, 'fig', null]) {
          await page.eval(`window.__l3Test.shell.split = ${JSON.stringify(sp)};`);
          await new Promise((r) => setTimeout(r, 40));
          const m = await page.eval(`(() => {
            const r = document.querySelector('.stagebox').getBoundingClientRect();
            return { w: r.width, h: r.height, ratio: r.width / r.height, overflowX: document.documentElement.scrollWidth - window.innerWidth };
          })()`);
          if (m.w > 0 && m.h > 0) {
            assert.ok(Math.abs(m.ratio - 16 / 9) < 0.03, `split=${sp}: ratio ${m.ratio} distorted (w=${m.w}, h=${m.h})`);
          }
          assert.ok(m.overflowX <= 0, `split=${sp}: overflowX ${m.overflowX}`);
        }

        assert.deepEqual(page.errors, [], `unexpected console/page errors: ${page.errors.join('; ')}`);
      } finally {
        await page.close();
      }

      // knows >= 2 closes refresher folds by default
      const pageKnows2 = await browser.page(htmlClosedPath, { width: 1440, height: 900 });
      try {
        const refOpen = await pageKnows2.eval(`document.querySelector('details.icls-refresher').open`);
        assert.equal(refOpen, false, 'refresher starts closed when knows >= 2');
        assert.deepEqual(pageKnows2.errors, []);
      } finally {
        await pageKnows2.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Chromium Standalone & Mobile (390x844): self-injected #crayon-c1-0 fallback, 0 horizontal overflow, and Expand Figure sheet >= 820px', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'icls-l3-mob-'));
  const htmlPath = path.join(tmpDir, 'l3-mobile-noink.html');
  fs.writeFileSync(htmlPath, buildL3FixtureHtml({ pal: 'rose', knows: 1, includeInk: false }));

  try {
    await withBrowser(async (browser) => {
      const page = await browser.page(htmlPath, { width: 390, height: 844 });
      try {
        const before = await page.eval(`(() => {
          const fb = document.querySelector('.fb');
          const expandBtn = document.querySelector('.icls-expand-btn');
          const r = document.querySelector('.stagebox').getBoundingClientRect();
          const f = document.querySelector('.icls .katex');
          return {
            beside: fb.classList.contains('beside'),
            expandVisible: expandBtn ? getComputedStyle(expandBtn).display !== 'none' : false,
            stageRatio: r.width / r.height,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            hasFxDefs: Boolean(document.querySelector('svg.ink-fx-defs #crayon-c1-0')),
            katexFilter: f ? getComputedStyle(f).filter : '',
          };
        })()`);

        assert.equal(before.beside, false, 'mobile 390px stacks vertically (!beside)');
        assert.equal(before.expandVisible, true, 'Expand figure button visible on mobile');
        assert.ok(Math.abs(before.stageRatio - 16 / 9) < 0.03, `mobile inline stagebox keeps 16/9, got ${before.stageRatio}`);
        assert.ok(before.overflowX <= 0, `mobile initial overflowX <= 0, got ${before.overflowX}`);
        assert.equal(before.hasFxDefs, true, 'InkClassShell self-injects .ink-fx-defs #crayon-c1-0 without ink.js');
        assert.match(before.katexFilter, /crayon-c1-0/, 'standalone .icls .katex picks up #crayon-c1-0');

        // Open full-screen Expand figure sheet
        await page.eval(`document.querySelector('.icls-expand-btn').click()`);
        await new Promise((r) => setTimeout(r, 80));
        const opened = await page.eval(`(() => {
          const sheet = document.querySelector('.icls-expand-sheet');
          const vp = document.querySelector('.icls-expand-viewport');
          const stage = sheet.querySelector('.stagebox');
          const r = stage ? stage.getBoundingClientRect() : { width: 0, height: 0 };
          return {
            isOpen: sheet.classList.contains('open') && !sheet.hidden,
            width: r.width,
            height: r.height,
            ratio: r.height ? r.width / r.height : 0,
            scrollLeft: vp ? vp.scrollLeft : 0,
            docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        })()`);

        assert.equal(opened.isOpen, true, 'expand sheet opened');
        assert.ok(opened.width >= 820, `expanded figure width >= 820 CSS px, got ${opened.width}`);
        assert.ok(Math.abs(opened.ratio - 16 / 9) < 0.03, `expanded figure strictly 16/9, got ${opened.ratio}`);
        assert.ok(opened.scrollLeft > 0, `expanded viewport auto-scrolled toward right-side active anchor box, got scrollLeft=${opened.scrollLeft}`);
        assert.ok(opened.docOverflowX <= 0, `document body keeps 0 horizontal overflow while sheet open, got ${opened.docOverflowX}`);

        // Close via Back to reading button
        await page.eval(`document.querySelector('.icls-expand-close').click()`);
        await new Promise((r) => setTimeout(r, 40));
        const closedBtn = await page.eval(`(() => {
          const sheet = document.querySelector('.icls-expand-sheet');
          const plateStage = document.querySelector('.plate .stagebox');
          const r = plateStage ? plateStage.getBoundingClientRect() : { width: 0, height: 0 };
          return {
            isOpen: sheet.classList.contains('open'),
            hidden: sheet.hidden,
            backInPlate: Boolean(plateStage),
            ratio: r.height ? r.width / r.height : 0,
          };
        })()`);
        assert.equal(closedBtn.isOpen, false);
        assert.equal(closedBtn.hidden, true);
        assert.equal(closedBtn.backInPlate, true);
        assert.ok(Math.abs(closedBtn.ratio - 16 / 9) < 0.03);

        // Re-open and close via Escape key
        await page.eval(`document.querySelector('.icls-expand-btn').click()`);
        assert.equal(await page.eval(`document.querySelector('.icls-expand-sheet').classList.contains('open')`), true);
        await page.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        assert.equal(await page.eval(`document.querySelector('.icls-expand-sheet').classList.contains('open')`), false, 'Escape closes expand sheet');

        assert.deepEqual(page.errors, [], `unexpected mobile console/page errors: ${page.errors.join('; ')}`);
      } finally {
        await page.close();
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
