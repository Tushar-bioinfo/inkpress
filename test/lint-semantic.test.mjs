import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import os from 'node:os';
import {
  evaluate,
  runLint,
  computeGraphicGrid,
  ciede2000,
  checkPaletteCollision,
  checkLightPaletteFilters,
  resolveKeyframes,
} from '../tools/lint.mjs';
import {
  CALM_PACING_BOUNDS,
  CALM_TUTOR_HOLDS,
  CALM_TUTOR_WPM_BOUNDS,
  GATE6_PILLARS,
  GATE6_STORY_CHECKS,
  estimateBeatMaxSec,
  formatVisualLintLines,
  lintVideoEpisode,
  validateGate6Audit,
} from '../cli/video-lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const TOKENS = JSON.parse(read('engine/tokens.json'));

function readRoseFocusBlurPx() {
  const ctx = { Ink: {}, globalThis: null, window: null };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(read('engine/riso.js'), ctx);
  const blurPx = Number(ctx.Ink?.riso?.ROSE_FOCUS?.blurPx);
  assert.ok(Number.isFinite(blurPx) && blurPx > 0, `expected finite ROSE_FOCUS.blurPx, got ${blurPx}`);
  return blurPx;
}
const ROSE_S2_BLUR_PX = readRoseFocusBlurPx();

function baseProbe(overrides = {}) {
  return {
    t: 0,
    items: [
      { kind: 'label', str: 'Heart rate', size: 42, box: { x: 240, y: 160, w: 220, h: 48 } },
      { kind: 'num', str: '63.3', size: 120, box: { x: 860, y: 780, w: 220, h: 110 } },
    ],
    words: 2,
    minFont: 42,
    textOverlap: 0,
    outOfSafe: 0,
    inkBox: { x: 240, y: 160, w: 1440, h: 740 },
    heroBox: { x: 240, y: 160, w: 1440, h: 740 },
    hash: 'frame-001',
    boxedText: 0,
    mathWords: 0,
    graphicBoxes: [{ x: 200, y: 140, w: 1480, h: 740, kind: 'plotBox' }],
    knockoutRects: [],
    strikes: [],
    coverRects: [],
    boxedCards: [{ x: 200, y: 140, w: 1480, h: 740, kind: 'plotBox' }],
    activePanelCount: 1,
    filters: [{ kind: 'svg-filter', id: 'crayon-c1-0', value: 'url(#crayon-c1-0)', hasBlur: false }],
    palette: TOKENS.palettes.rose,
    ...overrides,
  };
}

// ---------- 1. graphicFill anti-gaming (32x18 grid) ----------
test('1. graphicFill anti-gaming: two 6 px corner dots fail (< 0.01), ~49% warns, >= 55% passes, solo title skips', () => {
  const dots = [
    { x: 90, y: 90, w: 6, h: 6, kind: 'dot' },
    { x: 1824, y: 984, w: 6, h: 6, kind: 'dot' },
  ];
  const dotsGrid = computeGraphicGrid(dots);
  assert.equal(dotsGrid.totalTiles, 576);
  assert.equal(dotsGrid.occupiedTiles, 2);
  assert.ok(dotsGrid.graphicFill < 0.01, `expected < 0.01, got ${dotsGrid.graphicFill}`);

  const dotRes = evaluate([{ t: 0, probe: baseProbe({ graphicBoxes: dots }) }], { comp: 'static' });
  assert.equal(dotRes.pass, false);
  assert.ok(dotRes.fails.some((f) => f.check === 'graphicFill'));
  assert.ok(dotRes.checks.graphicFill < 0.01);

  // Diagonal line should intersect only tiles along its path, not its whole bounding box
  const diagGrid = computeGraphicGrid([{ x: 100, y: 100, w: 1700, h: 860, kind: 'line', pts: [[100, 100], [1800, 960]], sw: 4 }]);
  assert.ok(diagGrid.graphicFill < 0.18, `diagonal thin line must not game grid: ${diagGrid.graphicFill}`);

  // ~49% coverage (between 0.45 fail and 0.55 target): passes with a graphicFill warning
  const midGrid = computeGraphicGrid([{ x: 300, y: 160, w: 1120, h: 680, kind: 'plotBox' }]);
  assert.ok(midGrid.graphicFill >= 0.45 && midGrid.graphicFill < 0.55, `got ${midGrid.graphicFill}`);
  const midRes = evaluate([{ t: 0, probe: baseProbe({ graphicBoxes: [{ x: 300, y: 160, w: 1120, h: 680, kind: 'plotBox' }] }) }], { comp: 'static' });
  assert.equal(midRes.pass, true);
  assert.ok(midRes.warns.some((w) => w.check === 'graphicFill'));

  // >= 55% coverage passes cleanly without graphicFill warnings
  const bigRes = evaluate([{ t: 0, probe: baseProbe() }], { comp: 'static' });
  assert.equal(bigRes.pass, true);
  assert.ok(bigRes.checks.graphicFill >= 0.55);
  assert.equal(bigRes.warns.length, 0);

  // Solo title card is exempt from graphicFill
  const titleRes = evaluate([{
    t: 0,
    probe: baseProbe({
      hasSoloTitle: true,
      titleWords: 3,
      items: [{ kind: 'title', str: 'WHAT IS T', size: 120, box: { x: 560, y: 440, w: 800, h: 160 } }],
      graphicBoxes: [],
      boxedCards: [],
      activePanelCount: 0,
    }),
  }], { comp: 'static' });
  assert.equal(titleRes.pass, true);
  assert.equal(titleRes.checks.graphicFill, null);
});

// ---------- 2. quadrantWaste ----------
test('2. quadrantWaste: figure crammed into top-left quadrant (>70% tiles in Q0, graphicFill < 0.35) fails; balanced passes', () => {
  const cramped = [{ x: 100, y: 100, w: 500, h: 350, kind: 'plotBox' }];
  const g = computeGraphicGrid(cramped);
  assert.ok(g.maxQuadrantShare > 0.70, `expected > 0.70 share in one quadrant, got ${g.maxQuadrantShare}`);
  assert.ok(g.graphicFill < 0.35, `expected < 0.35 fill, got ${g.graphicFill}`);
  assert.equal(g.quadrantWaste, true);

  const badRes = evaluate([{ t: 0, probe: baseProbe({ graphicBoxes: cramped }) }], { comp: 'static' });
  assert.equal(badRes.pass, false);
  assert.ok(badRes.checks.quadrantWaste >= 1);
  assert.ok(badRes.fails.some((f) => f.check === 'quadrantWaste'));

  const okRes = evaluate([{ t: 0, probe: baseProbe() }], { comp: 'static' });
  assert.equal(okRes.pass, true);
  assert.equal(okRes.checks.quadrantWaste, 0);
});

// ---------- 3. ghostChips ----------
test('3. ghostChips: empty knockout pill fails non-opt-in check; populated pill passes', () => {
  const emptyRes = evaluate([{
    t: 1.5,
    probe: baseProbe({
      knockoutRects: [{ x: 400, y: 300, w: 160, h: 48, hasContent: false }],
    }),
  }], { comp: 'static' });
  assert.equal(emptyRes.pass, false);
  assert.equal(emptyRes.checks.ghostChips, 1);
  assert.ok(emptyRes.fails.some((f) => f.check === 'ghostChips'));

  const populatedRes = evaluate([{
    t: 1.5,
    probe: baseProbe({
      knockoutRects: [{ x: 400, y: 300, w: 160, h: 48, hasContent: true }],
    }),
  }], { comp: 'static' });
  assert.equal(populatedRes.pass, true);
  assert.equal(populatedRes.checks.ghostChips, 0);
});

// ---------- 4. zOcclusion & W2 noCrossOrStrike / R3 Margin bracket ----------
test('4. zOcclusion & W2 noCrossOrStrike / R3 Margin bracket: cover after strike fails zOcclusion, strikes fail noCrossOrStrike, clean R3 passes', () => {
  const strike = { x: 400, y: 300, w: 200, h: 60, ord: 3, layer: 'svg' };
  const coverAfter = { x: 420, y: 295, w: 160, h: 70, ord: 5, layer: 'svg' }; // 80% overlap, ord 5 > 3
  const failSvg = evaluate([{
    t: 2.0,
    probe: baseProbe({ strikes: [strike], coverRects: [coverAfter] }),
  }], { comp: 'static' });
  assert.equal(failSvg.pass, false);
  assert.equal(failSvg.checks.zOcclusion, 1);
  assert.ok(failSvg.fails.some((f) => f.check === 'zOcclusion'));
  assert.equal(failSvg.checks.noCrossOrStrike, 1);
  assert.ok(failSvg.fails.some((f) => f.check === 'noCrossOrStrike'));

  // HTML math cover over SVG strike also fails
  const htmlCover = { x: 410, y: 290, w: 180, h: 80, ord: 10, layer: 'math' };
  const failHtmlOverSvg = evaluate([{
    t: 2.0,
    probe: baseProbe({ strikes: [strike], coverRects: [htmlCover] }),
  }], { comp: 'static' });
  assert.equal(failHtmlOverSvg.pass, false);
  assert.equal(failHtmlOverSvg.checks.zOcclusion, 1);
  assert.equal(failHtmlOverSvg.checks.noCrossOrStrike, 1);
  assert.ok(failHtmlOverSvg.fails.some((f) => f.check === 'noCrossOrStrike'));

  // Under default W2 limits, any strike still fails noCrossOrStrike even when zOcclusion is 0;
  // disabling noCrossOrStrike isolates legacy zOcclusion pass behavior.
  const coverBefore = { x: 420, y: 295, w: 160, h: 70, ord: 1, layer: 'svg' };
  const strikeOrderBlocked = evaluate([{
    t: 2.0,
    probe: baseProbe({ strikes: [strike], coverRects: [coverBefore] }),
  }], { comp: 'static' });
  assert.equal(strikeOrderBlocked.pass, false);
  assert.equal(strikeOrderBlocked.checks.zOcclusion, 0);
  assert.equal(strikeOrderBlocked.checks.noCrossOrStrike, 1);
  assert.ok(strikeOrderBlocked.fails.some((f) => f.check === 'noCrossOrStrike'));

  const passOrder = evaluate([{
    t: 2.0,
    probe: baseProbe({ strikes: [strike], coverRects: [coverBefore] }),
  }], { comp: 'static', limits: { noCrossOrStrike: false } });
  assert.equal(passOrder.pass, true);
  assert.equal(passOrder.checks.zOcclusion, 0);

  // <= 15% overlap even after strike passes legacy zOcclusion when noCrossOrStrike is isolated
  const tinyCornerCover = { x: 580, y: 300, w: 40, h: 60, ord: 8, layer: 'svg' }; // 20*60 / (200*60) = 10%
  const strikeSmallBlocked = evaluate([{
    t: 2.0,
    probe: baseProbe({ strikes: [strike], coverRects: [tinyCornerCover] }),
  }], { comp: 'static' });
  assert.equal(strikeSmallBlocked.pass, false);
  assert.equal(strikeSmallBlocked.checks.zOcclusion, 0);
  assert.equal(strikeSmallBlocked.checks.noCrossOrStrike, 1);
  assert.ok(strikeSmallBlocked.fails.some((f) => f.check === 'noCrossOrStrike'));

  const passSmall = evaluate([{
    t: 2.0,
    probe: baseProbe({ strikes: [strike], coverRects: [tinyCornerCover] }),
  }], { comp: 'static', limits: { noCrossOrStrike: false } });
  assert.equal(passSmall.pass, true);
  assert.equal(passSmall.checks.zOcclusion, 0);

  // W2 R3 Margin bracket: clean placement passes; graphic overlap fails rejectBracketClear; > 1 warns rejectOveruse
  const r3ItemBox = { x: 1400, y: 500, w: 160, h: 60 };
  const r3BracketBox = { x: 1366, y: 492, w: 16, h: 76 };
  const r3NoteBox = { x: 1180, y: 512, w: 150, h: 36 };
  const r3Clean = evaluate([{
    t: 2.0,
    probe: baseProbe({
      rejectedItems: [{ id: 'rej-clean', itemBox: r3ItemBox, bracketBox: r3BracketBox, note: 'trap', noteBox: r3NoteBox }],
      rejectBrackets: [{ id: 'rej-clean', box: r3BracketBox, note: 'trap', noteBox: r3NoteBox }],
    }),
  }], { comp: 'static' });
  assert.equal(r3Clean.pass, true, `clean R3 bracket should pass: ${JSON.stringify(r3Clean.fails)}`);
  assert.equal(r3Clean.checks.zOcclusion, 0);
  assert.equal(r3Clean.checks.noCrossOrStrike, 0);
  assert.equal(r3Clean.checks.rejectBracketClear, 0);
  assert.equal(r3Clean.checks.rejectOveruse, 0);

  const r3Collide = evaluate([{
    t: 2.0,
    probe: baseProbe({
      graphicBoxes: [
        { x: 200, y: 140, w: 1480, h: 740, kind: 'plotBox' },
        { x: 1340, y: 480, w: 60, h: 120, kind: 'bar' },
      ],
      rejectedItems: [{ id: 'rej-hit', itemBox: r3ItemBox, bracketBox: r3BracketBox, note: 'trap', noteBox: r3NoteBox }],
      rejectBrackets: [{ id: 'rej-hit', box: r3BracketBox, note: 'trap', noteBox: r3NoteBox }],
    }),
  }], { comp: 'static' });
  assert.equal(r3Collide.pass, false);
  assert.ok(r3Collide.checks.rejectBracketClear >= 1);
  assert.ok(r3Collide.fails.some((f) => f.check === 'rejectBracketClear'));

  const r3Overuse = evaluate([{
    t: 2.0,
    probe: baseProbe({
      rejectedItems: [
        { id: 'rej-1', itemBox: r3ItemBox, bracketBox: r3BracketBox, note: 'trap', noteBox: r3NoteBox },
        { id: 'rej-2', itemBox: { x: 1400, y: 260, w: 160, h: 60 }, bracketBox: { x: 1366, y: 252, w: 16, h: 76 }, note: 'trap2', noteBox: { x: 1180, y: 272, w: 150, h: 36 } },
      ],
    }),
  }], { comp: 'static' });
  assert.equal(r3Overuse.checks.rejectOveruse, 1);
  assert.ok(r3Overuse.warns.some((w) => w.check === 'rejectOveruse'));
});

// ---------- 5. Exact CIEDE2000 paletteCollision & W1 Rose 4-pen rosePensOnly ----------
test('5. Exact CIEDE2000 & W1 rosePensOnly: locked Rose 4-pen & Night tokens pass without false-failing c3-c4/mathInk; low-delta & off-pen colors fail', () => {
  const rose = TOKENS.palettes.rose;
  const night = TOKENS.palettes.night;

  assert.equal(rose.ink, '#2B1A4F');
  assert.equal(rose.mathInk, '#2B1A4F');
  assert.equal(rose.mute, '#7B6E88');
  assert.equal(rose.c1, '#6A4BA8');
  assert.equal(rose.c2, '#FF5FA2');
  assert.equal(rose.c3, '#C9A0FF');
  assert.equal(rose.c4, '#D9C2FF');

  assert.ok(Math.abs(ciede2000(rose.ink, rose.paper) - 81.53) < 0.25);
  assert.ok(Math.abs(ciede2000(rose.mathInk, rose.paper) - 81.53) < 0.25);
  assert.ok(Math.abs(ciede2000(rose.c1, rose.c2) - 33.55) < 0.25);
  assert.ok(Math.abs(ciede2000(rose.c2, rose.c3) - 23.67) < 0.25);
  assert.ok(Math.abs(ciede2000(rose.c1, rose.c3) - 31.05) < 0.25);
  assert.ok(Math.abs(ciede2000(rose.c2, rose.c4) - 26.83) < 0.25);
  assert.ok(Math.abs(ciede2000(rose.c3, rose.c4) - 9.42) < 0.25);

  assert.ok(Math.abs(ciede2000(night.ink, night.paper) - 89.7) < 0.25);
  assert.ok(Math.abs(ciede2000(night.c1, night.c2) - 27.1) < 0.25);
  assert.ok(Math.abs(ciede2000(night.c2, night.c3) - 68.1) < 0.25);

  const roseCheck = checkPaletteCollision(rose);
  assert.equal(roseCheck.pass, true, `rose should pass: ${JSON.stringify(roseCheck)}`);
  const nightCheck = checkPaletteCollision(night);
  assert.equal(nightCheck.pass, true, `night should pass: ${JSON.stringify(nightCheck)}`);

  // Official rose & night pass through evaluate()
  assert.equal(evaluate([{ t: 0, probe: baseProbe({ palette: rose }) }], { comp: 'static' }).pass, true);
  assert.equal(evaluate([{ t: 0, probe: baseProbe({ palette: night }) }], { comp: 'static' }).pass, true);

  // W1 locked 4 Rose duotone pens (P1-P4) + mute pass rosePensOnly; off-palette hex fails
  const rosePensOk = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: rose,
      items: [
        { kind: 'label', str: 'P1', size: 42, color: '#6A4BA8', underColor: '#2B1A4F', box: { x: 240, y: 160, w: 100, h: 48 } },
        { kind: 'label', str: 'P2', size: 42, color: '#FF5FA2', underColor: '#6B0F2E', box: { x: 400, y: 160, w: 100, h: 48 } },
        { kind: 'label', str: 'P3', size: 42, color: '#C9A0FF', underColor: '#3D1E7A', box: { x: 560, y: 160, w: 100, h: 48 } },
        { kind: 'label', str: 'P4', size: 42, color: '#D9C2FF', underColor: '#C2187E', box: { x: 720, y: 160, w: 100, h: 48 } },
        { kind: 'label', str: 'Mute', size: 42, color: '#7B6E88', box: { x: 880, y: 160, w: 100, h: 48 } },
      ],
    }),
  }], { comp: 'static' });
  assert.equal(rosePensOk.pass, true, `locked Rose 4-pen probe should pass: ${JSON.stringify(rosePensOk.fails)}`);
  assert.equal(rosePensOk.checks.rosePensOnly, 0);

  const rosePensBad = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: rose,
      items: [
        { kind: 'label', str: 'Off pen', size: 42, color: '#006633', box: { x: 240, y: 160, w: 180, h: 48 } },
      ],
    }),
  }], { comp: 'static' });
  assert.equal(rosePensBad.pass, false);
  assert.equal(rosePensBad.checks.rosePensOnly, 1);
  assert.ok(rosePensBad.fails.some((f) => f.check === 'rosePensOnly'));

  // c2 === c3 fails
  const sameC2C3 = evaluate([{
    t: 0,
    probe: baseProbe({ palette: { ...rose, c3: rose.c2 } }),
  }], { comp: 'static' });
  assert.equal(sameC2C3.pass, false);
  assert.equal(sameC2C3.checks.paletteCollision, 1);
  assert.ok(sameC2C3.fails.some((f) => f.check === 'paletteCollision' && f.msg.includes('c2-c3')));

  // Low-delta custom semanticPair { hit, miss } fails while high-delta passes
  const badSemantic = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: rose,
      semanticPairs: [{ hit: '#D4276F', miss: '#CC2B70' }],
    }),
  }], { comp: 'static' });
  assert.equal(badSemantic.pass, false);
  assert.ok(badSemantic.fails.some((f) => f.check === 'paletteCollision' && f.msg.includes('hit-miss')));

  const goodSemantic = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: rose,
      semanticPairs: [{ hit: rose.c1, miss: rose.c2 }, { trap: 'c2', answer: 'c3' }],
    }),
  }], { comp: 'static' });
  assert.equal(goodSemantic.pass, true);
  assert.equal(goodSemantic.checks.paletteCollision, 0);
});

// ---------- 6. #crayon-c1-0 light-palette allowlist, W1 focusBlurOnlyDimmed (S2 blur), & Night N1 Quiet Halo ----------
test('6. #crayon-c1-0, W1 focusBlurOnlyDimmed, & Night N1: dimmed Rose S2 blur & Night #ink-glow-b* pass while disallowed blur/drop-shadow fail', () => {
  const allowedFilters = [
    { kind: 'svg-filter', id: 'crayon-c1-0', value: 'url(#crayon-c1-0)', hasBlur: false },
    { kind: 'css-filter', value: 'url(#crayon-c1-0)' },
    { kind: 'css-filter', value: 'URL(#crayon-c1-0)' },
    { kind: 'css-filter', value: 'url("file:///tmp/scene.html#crayon-c1-0")' },
  ];
  assert.equal(checkLightPaletteFilters(allowedFilters, { dark: false }).pass, true);
  assert.equal(evaluate([{ t: 0, probe: baseProbe({ filters: allowedFilters }) }], { comp: 'static' }).pass, true);

  const badCases = [
    { kind: 'svg-filter', id: 'soft-blur', value: 'url(#soft-blur)', hasBlur: true },
    { kind: 'svg-filter', id: 'crayon-c1-0', value: '<feGaussianBlur stdDeviation="2"/>', hasBlur: true },
    { kind: 'css-filter', value: 'drop-shadow(0 0 8px rgba(0,0,0,0.4))' },
    { kind: 'css-filter', value: 'blur(3px)' },
    { kind: 'css-filter', value: 'url(#other-filter)' },
    { kind: 'css-filter', value: 'url(#crayon-c1-0) blur(2px)' },
  ];
  for (const bad of badCases) {
    const res = evaluate([{ t: 0, probe: baseProbe({ filters: [bad] }) }], { comp: 'static' });
    assert.equal(res.pass, false, `expected failure for ${JSON.stringify(bad)}`);
    assert.equal(res.checks.lightFilter, 1);
    assert.ok(res.fails.some((f) => f.check === 'lightFilter'));
  }

  // Dark palette skips lightFilter (checks.lightFilter === 0), while focusBlurOnlyDimmed rejects drop-shadow blur on all palettes (only engine #ink-glow-b* blur is allowed on Night)
  const darkDropRes = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.night,
      filters: [{ kind: 'css-filter', value: 'drop-shadow(0 0 4px rgba(248,52,141,0.78))' }],
    }),
  }], { comp: 'static' });
  assert.equal(darkDropRes.checks.lightFilter, 0);
  assert.equal(darkDropRes.pass, false);
  assert.equal(darkDropRes.checks.focusBlurOnlyDimmed, 1);
  assert.ok(darkDropRes.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));

  // Clean Night palette with #crayon-c1-0 and #crayon-c1-sm passes cleanly
  const darkCleanRes = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.night,
      filters: [
        { kind: 'svg-filter', id: 'crayon-c1-0', value: 'url(#crayon-c1-0)', hasBlur: false },
        { kind: 'svg-filter', id: 'crayon-c1-sm', value: 'url(#crayon-c1-sm)', hasBlur: false },
      ],
    }),
  }], { comp: 'static' });
  assert.equal(darkCleanRes.pass, true);
  assert.equal(darkCleanRes.checks.lightFilter, 0);

  // Night N1 Quiet Halo (#ink-glow-b*) passes on Night, while Rose rejects it with focusBlurOnlyDimmed + lightFilter
  const nightGlowRes = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.night,
      filters: [{ kind: 'svg-filter', id: 'ink-glow-b0', value: 'url(#ink-glow-b0)', hasBlur: true }],
    }),
  }], { comp: 'static' });
  assert.equal(nightGlowRes.pass, true, `Night #ink-glow-b0 should pass: ${JSON.stringify(nightGlowRes.fails)}`);
  assert.equal(nightGlowRes.checks.focusBlurOnlyDimmed, 0);
  assert.equal(nightGlowRes.checks.lightFilter, 0);

  const roseGlowRes = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.rose,
      filters: [{ kind: 'svg-filter', id: 'ink-glow-b0', value: 'url(#ink-glow-b0)', hasBlur: true }],
    }),
  }], { comp: 'static' });
  assert.equal(roseGlowRes.pass, false);
  assert.ok(roseGlowRes.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));
  assert.ok(roseGlowRes.fails.some((f) => f.check === 'lightFilter'));

  // W1 S2 blur: fixed ROSE_S2_BLUR_PX #ink-s2-blur-* arithmetic blur passes ONLY on dimmed Rose siblings
  const s2FilterVal = `<feGaussianBlur stdDeviation="${ROSE_S2_BLUR_PX}"/><feComposite operator="arithmetic"/>`;
  const roseS2Dimmed = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.rose,
      filters: [{
        kind: 'svg-filter',
        id: 'ink-s2-blur-1',
        value: s2FilterVal,
        hasBlur: true,
        s2Blur: true,
        stdDeviation: ROSE_S2_BLUR_PX,
      }],
      blurFilters: [{
        id: 'ink-s2-blur-1',
        stdDeviation: ROSE_S2_BLUR_PX,
        dimmed: true,
        onFocused: false,
        onStructure: false,
        onUnlitInFocusedEq: false,
      }],
    }),
  }], { comp: 'static' });
  assert.equal(roseS2Dimmed.pass, true, `dimmed Rose S2 ${ROSE_S2_BLUR_PX}px blur should pass: ${JSON.stringify(roseS2Dimmed.fails)}`);
  assert.equal(roseS2Dimmed.checks.lightFilter, 0);
  assert.equal(roseS2Dimmed.checks.focusBlurOnlyDimmed, 0);

  const roseS2Focused = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.rose,
      filters: [{
        kind: 'svg-filter',
        id: 'ink-s2-blur-1',
        value: s2FilterVal,
        hasBlur: true,
        s2Blur: true,
        stdDeviation: ROSE_S2_BLUR_PX,
      }],
      blurFilters: [{ id: 'ink-s2-blur-1', stdDeviation: ROSE_S2_BLUR_PX, dimmed: false, onFocused: true }],
    }),
  }], { comp: 'static' });
  assert.equal(roseS2Focused.pass, false);
  assert.ok(roseS2Focused.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));
  assert.ok(roseS2Focused.fails.some((f) => f.check === 'lightFilter'));

  const wrongSigma = Number((ROSE_S2_BLUR_PX + 1.5).toFixed(1));
  const roseS2WrongSigma = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.rose,
      filters: [{
        kind: 'svg-filter',
        id: 'ink-s2-blur-2',
        value: `<feGaussianBlur stdDeviation="${wrongSigma}"/><feComposite operator="arithmetic"/>`,
        hasBlur: true,
        s2Blur: true,
        stdDeviation: wrongSigma,
      }],
      blurFilters: [{ id: 'ink-s2-blur-2', stdDeviation: wrongSigma, dimmed: true, onFocused: false, onStructure: false, onUnlitInFocusedEq: false }],
    }),
  }], { comp: 'static' });
  assert.equal(roseS2WrongSigma.pass, false);
  assert.ok(roseS2WrongSigma.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));
  assert.ok(roseS2WrongSigma.fails.some((f) => f.check === 'lightFilter'));

  const nightS2Blur = evaluate([{
    t: 0,
    probe: baseProbe({
      palette: TOKENS.palettes.night,
      filters: [{
        kind: 'svg-filter',
        id: 'ink-s2-blur-1',
        value: s2FilterVal,
        hasBlur: true,
        s2Blur: true,
        stdDeviation: ROSE_S2_BLUR_PX,
      }],
      blurFilters: [{ id: 'ink-s2-blur-1', stdDeviation: ROSE_S2_BLUR_PX, dimmed: true, onFocused: false }],
    }),
  }], { comp: 'static' });
  assert.equal(nightS2Blur.checks.lightFilter, 0);
  assert.equal(nightS2Blur.pass, false);
  assert.ok(nightS2Blur.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));
});

// ---------- 7. Qualified symbol exemption ----------
test('7. Qualified symbol exemption: <= 7 word qualified names count as 1 unit; 10-word prose cannot abuse qual: true', () => {
  // 9 separate words + 1 qualified 5-word label ("sample SD of individuals (s)" = 4 [A-Za-z]{2,} matches)
  // Without exemption: 9 + 4 = 13 > 12 (FAIL). With exemption: 9 + 1 = 10 <= 12 (PASS).
  const okItems = [
    { kind: 'label', str: 'alpha beta gamma delta epsilon zeta eta theta iota', size: 40, box: { x: 200, y: 120, w: 640, h: 46 } },
    { kind: 'label', str: 'sample SD of individuals (s)', qual: true, size: 40, box: { x: 200, y: 260, w: 500, h: 46 } },
  ];
  const okWithWords = evaluate([{ t: 0, probe: baseProbe({ items: okItems, words: 13 }) }], { comp: 'static' });
  assert.equal(okWithWords.pass, true, `qualified label should pass: ${JSON.stringify(okWithWords.fails)}`);
  assert.equal(okWithWords.checks.maxWords, 10);

  // Auto-matched by pattern even without explicit qual: true
  const autoItems = [
    { kind: 'label', str: 'alpha beta gamma delta epsilon zeta eta theta iota', size: 40, box: { x: 200, y: 120, w: 640, h: 46 } },
    { kind: 'label', str: 'population mean of resting pulse', size: 40, box: { x: 200, y: 260, w: 540, h: 46 } },
  ];
  const autoRes = evaluate([{ t: 0, probe: baseProbe({ items: autoItems, words: 14 }) }], { comp: 'static' });
  assert.equal(autoRes.pass, true);
  assert.equal(autoRes.checks.maxWords, 10);

  // 10-word prose paragraph CANNOT abuse qual: true (actual word count > 7 -> counts every word)
  const abuseItems = [
    { kind: 'label', str: 'alpha beta gamma delta', size: 40, box: { x: 200, y: 120, w: 340, h: 46 } },
    {
      kind: 'label',
      str: 'This is a long ten word prose sentence abusing exemption',
      qual: true,
      size: 40,
      box: { x: 200, y: 260, w: 720, h: 46 },
    },
  ];
  const abuseRes = evaluate([{ t: 0, probe: baseProbe({ items: abuseItems, words: 14 }) }], { comp: 'static' });
  assert.equal(abuseRes.pass, false);
  assert.equal(abuseRes.checks.maxWords, 14);
  assert.ok(abuseRes.fails.some((f) => f.check === 'maxWords'));
});

// ---------- 8. window.__ink.holds & --sample keyframes ----------
test('8. window.__ink.holds suppresses static-span motion fails & --sample keyframes resolves declared keyframes', async () => {
  const kfSamples = [
    { t: 0.0, kind: 'beat-start', probe: baseProbe({ t: 0.0, hash: 'h0' }) },
    { t: 1.0, kind: 'clause-mid', probe: baseProbe({ t: 1.0, hash: 'h1' }) },
    { t: 1.2, kind: 'pause-start', probe: baseProbe({ t: 1.2, hash: 'h2' }) },
    { t: 3.6, kind: 'pause-end', settled: true, probe: baseProbe({ t: 3.6, hash: 'h2' }) },
    { t: 4.5, kind: 'beat-start', probe: baseProbe({ t: 4.5, hash: 'h3' }) },
    { t: 7.7, kind: 'beat-end', settled: true, probe: baseProbe({ t: 7.7, hash: 'h3' }) },
  ];
  const holds = [
    { start: 1.2, end: 3.6, kind: 'pause' },
    { start: 4.5, end: 7.7, kind: 'result' },
  ];

  // Without holds: static span >= 2.0 s fails motion
  const withoutHolds = evaluate(kfSamples, { comp: 'timed', dur: 8.5 });
  assert.equal(withoutHolds.pass, false);
  assert.ok(withoutHolds.fails.some((f) => f.check === 'motion'));

  // With declared holds: passes motion cleanly
  const withHolds = evaluate(kfSamples, { comp: 'timed', dur: 8.5, holds });
  assert.equal(withHolds.pass, true, `expected pass with holds: ${JSON.stringify(withHolds.fails)}`);
  assert.equal(withHolds.checks.motion, 1);

  // resolveKeyframes + runLint({ sample: 'keyframes' })
  const kfs = resolveKeyframes([
    { t: 0, kind: 'beat-start', beatId: 'b1' },
    { t: 0.005, kind: 'dup' },
    { t: 2.0, kind: 'clause-mid', beatId: 'b1' },
    { t: 3.8, kind: 'beat-end', beatId: 'b1' },
    { t: 12.0, kind: 'clamped' },
  ], 6.0);
  assert.deepEqual(kfs.map((k) => k.t), [0, 2.0, 3.8, 6.0]);
  assert.equal(kfs[2].settled, true);

  const probedTimes = [];
  const mockPage = {
    errors: [],
    async meta() { return { kind: 'video', comp: 'timed' }; },
    async eval(expr) {
      if (expr.includes('__ink.static')) return false;
      if (expr.includes('__ink.dur')) return 6.0;
      if (expr.includes('__ink.holds')) return [{ start: 2.0, end: 5.5, kind: 'predict' }];
      if (expr.includes('__ink.keyframes')) {
        return [
          { t: 0, kind: 'beat-start', beatId: 's01.a' },
          { t: 1.0, kind: 'clause-mid', beatId: 's01.a' },
          { t: 2.0, kind: 'clause-mid', beatId: 's01.a' },
          { t: 5.5, kind: 'beat-end', beatId: 's01.a' },
        ];
      }
      return [];
    },
    async probe(t) {
      probedTimes.push(t);
      return baseProbe({ t, hash: t < 2.0 ? `kf-${t}` : 'kf-hold' });
    },
  };
  const keyframeReport = await runLint(mockPage, { sample: 'keyframes', domTextCut: [] });
  assert.deepEqual(probedTimes, [0, 1.0, 2.0, 5.5], 'runLint --sample keyframes only probes declared keyframes');
  assert.equal(keyframeReport.pass, true, `keyframeReport failed: ${JSON.stringify(keyframeReport.fails)}`);

  // Fallback when window.__ink.keyframes is absent
  const fallbackTimes = [];
  const mockFallbackPage = {
    errors: [],
    async meta() { return null; },
    async eval(expr) {
      if (expr.includes('__ink.static')) return false;
      if (expr.includes('__ink.dur')) return 1.5;
      if (expr.includes('__ink.holds')) return null;
      if (expr.includes('__ink.keyframes')) return null;
      return [];
    },
    async probe(t) {
      fallbackTimes.push(t);
      return baseProbe({ t, hash: `u-${t}` });
    },
  };
  const fbReport = await runLint(mockFallbackPage, { sample: 'keyframes', domTextCut: [] });
  assert.deepEqual(fallbackTimes, [0, 0.5, 1.0, 1.5], 'falls back to 0.5s grid when keyframes absent');
  assert.equal(fbReport.pass, true);
});

// ---------- 9. antiCollage ----------
test('9. antiCollage: >= 3 simultaneous boxed cards fail; 1 solo hero and 2 split panels pass', () => {
  const collageRes = evaluate([{
    t: 1.0,
    probe: baseProbe({
      boxedCards: [
        { x: 100, y: 140, w: 500, h: 700, kind: 'plotBox' },
        { x: 660, y: 140, w: 500, h: 700, kind: 'plotBox' },
        { x: 1220, y: 140, w: 500, h: 700, kind: 'plotBox' },
      ],
      activePanelCount: 3,
    }),
  }], { comp: 'static' });
  assert.equal(collageRes.pass, false);
  assert.equal(collageRes.checks.antiCollage, 1);
  assert.equal(collageRes.checks.activePanelCount, 3);
  assert.ok(collageRes.fails.some((f) => f.check === 'antiCollage'));

  // 2 split panels pass
  const splitRes = evaluate([{
    t: 1.0,
    probe: baseProbe({
      boxedCards: [
        { x: 100, y: 140, w: 800, h: 740, kind: 'plotBox' },
        { x: 960, y: 140, w: 800, h: 740, kind: 'plotBox' },
      ],
      activePanelCount: 2,
    }),
  }], { comp: 'static' });
  assert.equal(splitRes.pass, true);
  assert.equal(splitRes.checks.antiCollage, 0);

  // 1 solo hero passes
  const soloRes = evaluate([{ t: 1.0, probe: baseProbe({ activePanelCount: 1 }) }], { comp: 'static' });
  assert.equal(soloRes.pass, true);
  assert.equal(soloRes.checks.activePanelCount, 1);
});

// ---------- 10. Real mounted DOM Ink.probe() integration test ----------
function makeRichDomStub() {
  const byId = new Map();

  function parseTagAttrs(attrStr) {
    const attrs = {};
    for (const m of String(attrStr || '').matchAll(/([\w:-]+)="([^"]*)"/g)) {
      attrs[m[1]] = m[2];
    }
    return attrs;
  }

  function makeClassList(el) {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toggle: (c, f) => (f === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (f ? set.add(c) : set.delete(c))),
    };
  }

  function makeSvgNodeList(html) {
    const texts = [];
    for (const m of (html || '').matchAll(/<text\b([^>]*data-ink-text="1"[^>]*)>([\s\S]*?)<\/text>/g)) {
      const attrs = parseTagAttrs(m[1]);
      const rawInner = m[2].replace(/<[^>]+>/g, '');
      const x = Number(attrs.x) || 0;
      const y = Number(attrs.y) || 0;
      const sz = Number(attrs['data-size']) || 44;
      const anchor = attrs['text-anchor'] || 'middle';
      const w = Math.max(sz * 0.85, rawInner.length * sz * 0.6);
      const h = sz * 0.94;
      const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w * 0.5;
      const top = y - h * 0.5;
      const styleStr = attrs.style || '';
      texts.push({
        textContent: rawInner,
        dataset: { kind: attrs['data-kind'] || 'label', size: String(sz) },
        style: {
          fontWeight: (styleStr.match(/font-weight:([^;]+)/) || [])[1] || '700',
          fontFamily: (styleStr.match(/font-family:([^;]+)/) || [])[1] || 'sans-serif',
        },
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        getBoundingClientRect: () => ({ left, top, width: w, height: h }),
        closest: () => null,
      });
    }

    const koNodes = [];
    for (const m of (html || '').matchAll(/<g\b([^>]*data-riso="knockout"[^>]*)>/g)) {
      const attrs = parseTagAttrs(m[1]);
      const boxParts = attrs['data-ink-box'] ? attrs['data-ink-box'].split(',').map(Number) : null;
      if (boxParts && boxParts.length === 4 && boxParts.every(Number.isFinite)) {
        koNodes.push({
          getAttribute: (k) => (k in attrs ? attrs[k] : null),
          getBoundingClientRect: () => ({ left: boxParts[0], top: boxParts[1], width: boxParts[2], height: boxParts[3] }),
          closest: () => null,
        });
      }
    }

    const strikeNodes = [];
    for (const m of (html || '').matchAll(/<g\b([^>]*data-role="strike"[^>]*)>/g)) {
      const attrs = parseTagAttrs(m[1]);
      strikeNodes.push({
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
      });
    }

    const rejectBracketNodes = [];
    for (const m of (html || '').matchAll(/<g\b([^>]*data-role="reject-bracket"[^>]*)>/g)) {
      const attrs = parseTagAttrs(m[1]);
      const boxParts = attrs['data-ink-box'] ? attrs['data-ink-box'].split(',').map(Number) : null;
      const rect = (boxParts && boxParts.length === 4 && boxParts.every(Number.isFinite))
        ? { left: boxParts[0], top: boxParts[1], width: boxParts[2], height: boxParts[3] }
        : { left: 0, top: 0, width: 0, height: 0 };
      rejectBracketNodes.push({
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        getBoundingClientRect: () => rect,
      });
    }

    return { texts, koNodes, strikeNodes, rejectBracketNodes };
  }

  function makeEl(tag) {
    const attrs = {};
    const children = [];
    let _innerHTML = '';
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      style: {
        setProperty(k, v) { this[k] = String(v); },
        getPropertyValue(k) { return this[k] || ''; },
        removeProperty(k) { delete this[k]; },
      },
      dataset: {},
      children,
      parentNode: null,
      clientWidth: 1920,
      clientHeight: 1080,
      offsetWidth: 160,
      offsetHeight: 60,
      classList: null,
      _fgGroup: null,
      _defs: null,
      get innerHTML() { return _innerHTML; },
      set innerHTML(v) {
        _innerHTML = String(v || '');
        if (tag === 'svg') {
          el._fgGroup = makeEl('g');
          el._fgGroup.className = 'ink-fg';
          el._defs = makeEl('defs');
        }
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === 'id') { el.id = String(v); byId.set(el.id, el); }
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) { return k in attrs ? attrs[k] : null; },
      removeAttribute(k) { delete attrs[k]; },
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = el;
        children.push(child);
        if (child.id) byId.set(child.id, child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      insertAdjacentHTML(_where, html) { _innerHTML += String(html || ''); },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() {
        if (el.className.includes('ink-math-item')) {
          if (el.style.transform) {
            const tm = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(el.style.transform);
            if (tm) {
              const sx = Number(tm[1]);
              const sy = Number(tm[2]);
              const sz = Number(el.dataset.size || 48);
              const w = Math.max(sz, String(el.dataset.latex || '').length * sz * 0.45);
              const h = sz * 1.1;
              return { left: sx - w * 0.5, top: sy - h * 0.5, width: w, height: h };
            }
          }
          const css = String(el.style.cssText || '');
          const fsz = Number((css.match(/font-size\s*:\s*([\d.]+)px/i) || [])[1]) || Number(el.dataset.size || 100);
          const plain = _innerHTML.replace(/<[^>]+>/g, '').trim();
          const w = Math.max(fsz, plain.length * fsz * 0.45);
          const h = fsz * 1.1;
          return { left: -99999, top: 0, width: w, height: h };
        }
        return { left: 0, top: 0, width: 1920, height: 1080 };
      },
      getBBox() {
        return _innerHTML ? { x: 160, y: 140, width: 1500, height: 740 } : { x: 0, y: 0, width: 0, height: 0 };
      },
      querySelector(sel) {
        if (sel === '.ink-fg') return el._fgGroup;
        if (sel === 'defs') return el._defs;
        if (sel.includes('ink-math-strike')) {
          return children.find((c) => c.className === 'ink-math-strike' || c.getAttribute('data-role') === 'strike') || null;
        }
        return null;
      },
      querySelectorAll(sel) {
        const parsed = makeSvgNodeList(_innerHTML);
        if (sel === 'text[data-ink-text="1"]') return parsed.texts;
        if (sel === '[data-riso="knockout"]') return parsed.koNodes;
        if (sel === '[data-role="reject-bracket"]') return parsed.rejectBracketNodes;
        if (sel === '[data-role="strike"]' || sel.includes('data-role="strike"')) return parsed.strikeNodes;
        if (sel === 'filter') {
          const list = [];
          for (const m of _innerHTML.matchAll(/<filter\b([^>]*)>([\s\S]*?)<\/filter>/gi)) {
            const a = parseTagAttrs(m[1]);
            list.push({ id: a.id || '', innerHTML: m[2], getAttribute: (k) => (k in a ? a[k] : null) });
          }
          for (const ch of children) {
            list.push(...ch.querySelectorAll('filter'));
          }
          return list;
        }
        return [];
      },
      getContext() {
        return {
          font: '700 44px sans-serif',
          textBaseline: 'alphabetic',
          fillStyle: '',
          save() {},
          restore() {},
          fillRect() {},
          clearRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          quadraticCurveTo() {},
          closePath() {},
          fill() {},
          measureText(str) {
            const sz = parseFloat((this.font.match(/([\d.]+)px/) || [0, 44])[1]) || 44;
            const w = String(str).length * sz * 0.58;
            return {
              width: w,
              actualBoundingBoxLeft: 0,
              actualBoundingBoxRight: w,
              actualBoundingBoxAscent: sz * 0.72,
              actualBoundingBoxDescent: sz * 0.18,
              fontBoundingBoxAscent: sz * 0.8,
              fontBoundingBoxDescent: sz * 0.2,
            };
          },
        };
      },
    };
    el.classList = makeClassList(el);
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const document = {
    head,
    body,
    documentElement: makeEl('html'),
    fonts: { status: 'loaded', ready: Promise.resolve(), load: () => Promise.resolve() },
    getElementById: (id) => byId.get(id) || null,
    querySelector: (sel) => (sel.startsWith('#') ? byId.get(sel.slice(1)) || null : null),
    querySelectorAll: (sel) => (sel === 'filter' ? body.querySelectorAll('filter') : []),
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
  };
  const win = {
    document,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => { cb(0); return 1; },
    cancelAnimationFrame() {},
  };
  return { document, window: win, makeEl };
}

function loadMountedEnv() {
  const dom = makeRichDomStub();
  const mk = dom.document.createElement;
  dom.document.createElement = (t) => {
    const e = mk(t);
    const g = e.getContext;
    e.getContext = () => new Proxy(g(), {
      get: (o, k) => (k in o ? o[k] : (k === 'canvas' ? e : () => ({ data: new Uint8ClampedArray(64) }))),
    });
    e.toDataURL = () => 'data:image/png;base64,AA';
    return e;
  };
  const ctx = vm.createContext({
    window: dom.window,
    document: dom.document,
    Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp,
    parseFloat, parseInt, isFinite, isNaN,
    console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: dom.window.requestAnimationFrame,
    cancelAnimationFrame: dom.window.cancelAnimationFrame,
  });
  ctx.globalThis = ctx;
  for (const rel of ['engine/tokens.js', 'engine/riso.js', 'engine/looks.js', 'engine/ink.js', 'engine/micro.js', 'engine/cue.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return { Ink: dom.window.Ink, dom };
}

test('10. Real mounted DOM Ink.probe() automatically populates graphicBoxes, knockoutRects, rejectedItems, rejectBrackets, hasStrikeOrCross, coverRects, boxedCards, filters, palette, and qual', () => {
  const { Ink, dom } = loadMountedEnv();
  assert.equal(Ink.cue.drawStrike, undefined, 'W2 Wave A purged Ink.cue.drawStrike');

  // 10a. Empty plotBox excluded; populated plotBox (axes + real data mark) included; ghost chip & R3 rejectMark caught; qual preserved
  Ink.scene({
    id: 'probe-semantic-bad',
    dur: 1,
    static: true,
    draw(S) {
      assert.equal(S.strike, undefined, 'W2 Wave A purged S.strike');

      // Populated plotBox (has 2 axes + bar data mark inside) -> MUST appear in graphicBoxes
      S.plotBox(140, 120, 1100, 780);
      S.line(220, 820, 1180, 820, { c: 'ink', w: 'mark', axis: true });
      S.line(220, 820, 220, 180, { c: 'ink', w: 'mark', axis: true });
      S.bar(260, 680, 880, 56, 0.75, { c: 'c1' });

      // Empty bare plotBox (0 interior marks) -> MUST NOT appear in graphicBoxes
      S.plotBox(1320, 120, 480, 320);

      // Empty border-only rects (v3: S.plotBox is invisible, so 3 disjoint bordered rects trigger antiCollage) -> MUST NOT appear in graphicBoxes
      S.rect(1320, 500, 480, 260, { c: 'ink', fill: null, w: 3 });
      S.rect(1320, 780, 480, 180, { c: 'ink', fill: null, w: 3 });
      S.rect(860, 140, 320, 180, { c: 'ink', fill: null, w: 3 });

      // Empty knockout pill (no text/glyph inside) -> ghostChips === 1
      Ink.micro.knockout(S, { x: 1400, y: 180, w: 120, h: 40 });

      // Populated knockout pill (has label inside) -> hasContent === true
      Ink.micro.knockout(S, { x: 360, y: 240, w: 220, h: 40 });
      S.label(470, 260, 'sample SD of individuals (s)', { size: 38, c: 'ink', font: 'labelVideo', qual: true });

      // W2 R3 margin bracket via S.rejectMark alongside an opaque paper cover + digits
      S.rejectMark({ x: 520, y: 420, w: 220, h: 70 }, { id: 'rej-part', rejectNote: 'trap' });
      S.rect(520, 420, 220, 70, { c: 'paper', fc: 'paper', fill: 'solid', w: 0 });
      S.label(630, 455, '1.771', { size: 48, c: 'ink' });
    },
  });

  const rootBad = dom.makeEl('div');
  const ctrlBad = Ink.mount(rootBad, { scene: 'probe-semantic-bad', look: 'plate', pal: 'rose', t: 0 });
  const pBad = ctrlBad.probe(0);

  assert.ok(pBad.graphicBoxes.some((g) => g.kind === 'plotBox' && g.x >= 140 && g.x <= 170 && g.w >= 1050 && g.w <= 1100),
    'populated S.plotBox must appear in probe().graphicBoxes');
  assert.ok(!pBad.graphicBoxes.some((g) => g.kind === 'plotBox' && Math.abs(g.x - 1320) < 2),
    'empty bare S.plotBox must NOT appear in probe().graphicBoxes');
  assert.ok(!pBad.graphicBoxes.some((g) => g.kind === 'rect' && Math.abs(g.x - 1320) < 2 && Math.abs(g.y - 500) < 2),
    'empty border-only S.rect must NOT appear in probe().graphicBoxes');

  assert.equal(pBad.knockoutRects.length, 3, `expected 3 knockoutRects, got ${JSON.stringify(pBad.knockoutRects)}`);
  assert.equal(pBad.knockoutRects.filter((k) => !k.hasContent).length, 1, 'empty knockout pill detected non-opt-in');
  assert.equal(pBad.knockoutRects.filter((k) => k.hasContent).length, 2, 'populated knockout pills detected');
  assert.equal(pBad.strikes.length, 0, 'W2 Wave A purged S.strike/drawStrike; strikes stays empty');
  assert.equal(pBad.hasStrikeOrCross, false, 'R3 margin bracket must report hasStrikeOrCross === false');
  assert.ok(pBad.coverRects.length >= 1, 'opaque paper cover still recorded in coverRects');
  assert.equal(pBad.rejectedItems.length, 1);
  assert.equal(pBad.rejectedItems[0].id, 'rej-part');
  assert.equal(pBad.rejectedItems[0].note, 'trap');
  assert.ok(Math.abs(pBad.rejectedItems[0].bracketBox.x - (520 - 34)) < 1, 'R3 bracket sits 34px left of itemBox');
  assert.equal(pBad.rejectBrackets.length, 1);
  assert.equal(pBad.rejectBrackets[0].id, 'rej-part');
  assert.equal(pBad.rejectBrackets[0].strokeW, 5.5);
  assert.equal(pBad.rejectBrackets[0].note, 'trap');
  assert.equal(pBad.activePanelCount, 3, '3 disjoint boxed cards detected for antiCollage');
  assert.ok(pBad.filters.some((f) => f.id === 'crayon-c1-0' && !f.hasBlur), '#crayon-c1-0 recorded in filters');
  assert.equal(pBad.palette.id, 'rose');
  assert.ok(pBad.items.some((it) => it.qual === true && it.str.includes('sample SD')), 'qual:true preserved in probe.items');

  const badLint = evaluate([{ t: 0, probe: pBad }], { comp: 'static' });
  assert.equal(badLint.pass, false);
  assert.ok(badLint.fails.some((f) => f.check === 'ghostChips'));
  assert.ok(badLint.fails.some((f) => f.check === 'antiCollage'));
  assert.equal(badLint.checks.lightFilter, 0);
  assert.equal(badLint.checks.paletteCollision, 0);
  ctrlBad.destroy();

  // 10b. Clean scene: 1 solo hero plotBox (with >= 2 marks), populated knockout, R3 margin bracket on rejected math
  Ink.scene({
    id: 'probe-semantic-clean',
    dur: 1,
    static: true,
    draw(S) {
      S.plotBox(140, 120, 1520, 800);
      S.line(220, 820, 1560, 820, { c: 'ink', w: 'mark', axis: true });
      S.line(220, 820, 220, 200, { c: 'ink', w: 'mark', axis: true });
      S.bar(300, 420, 900, 60, 0.72, { c: 'c1' });
      Ink.micro.knockout(S, { x: 400, y: 240, w: 320, h: 48 });
      S.label(560, 264, 'sample mean of pulse (bpm)', { size: 40, c: 'ink', font: 'labelVideo' });
      // Populated cover + label
      S.rect(800, 620, 240, 90, { c: 'paper', fc: 'paper', fill: 'solid', w: 0 });
      S.label(920, 665, '1.771', { size: 52, c: 'ink' });
      // Rejected KaTeX math with R3 margin bracket (live: 1 coerced to 0; note clears left rect)
      S.math(1420, 665, '1.771', { size: 60, live: 1, rejected: true, rejectNote: 'only 90%', id: 'rej-math' });
    },
  });
  const rootClean = dom.makeEl('div');
  const ctrlClean = Ink.mount(rootClean, { scene: 'probe-semantic-clean', look: 'plate', pal: 'rose', t: 0 });
  const pClean = ctrlClean.probe(0);
  assert.equal(pClean.activePanelCount, 0, 'v3 invisible S.plotBox draws zero visible boxed cards');
  assert.equal(pClean.strikes.length, 0, 'rejected math emits no .ink-math-strike');
  assert.equal(pClean.hasStrikeOrCross, false, 'clean R3 scene has hasStrikeOrCross === false');
  assert.equal(pClean.rejectedItems.length, 1);
  assert.equal(pClean.rejectedItems[0].kind, 'math');
  assert.equal(pClean.rejectedItems[0].id, 'rej-math');
  assert.equal(pClean.rejectedItems[0].note, 'only 90%');
  const rej0 = pClean.rejectedItems[0];
  assert.ok(['below', 'above', 'left'].includes(rej0.placement), `expected valid rejectNote placement enum (below|above|left), got ${rej0.placement}`);
  assert.ok(rej0.noteBox && rej0.itemBox && rej0.bracketBox, 'rejected item exposes measured noteBox, itemBox, and bracketBox');
  const boxesOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  assert.equal(boxesOverlap(rej0.noteBox, rej0.itemBox), false, `rejectNote noteBox ${JSON.stringify(rej0.noteBox)} must not overlap itemBox ${JSON.stringify(rej0.itemBox)}`);
  assert.equal(boxesOverlap(rej0.noteBox, rej0.bracketBox), false, `rejectNote noteBox ${JSON.stringify(rej0.noteBox)} must not overlap bracketBox ${JSON.stringify(rej0.bracketBox)}`);
  assert.equal(boxesOverlap(rej0.noteBox, { x: 800, y: 620, w: 240, h: 90 }), false, `rejectNote noteBox ${JSON.stringify(rej0.noteBox)} must clear left rect`);
  assert.ok(Math.abs(rej0.bracketBox.x - (rej0.itemBox.x - 34)) < 1);
  assert.equal(pClean.rejectBrackets.length, 1);
  assert.equal(pClean.rejectBrackets[0].strokeW, 5.5);
  assert.equal(pClean.rejectBrackets[0].note, 'only 90%');
  const rejMathProbeItem = pClean.items.find((it) => it.kind === 'math');
  assert.ok(rejMathProbeItem && rejMathProbeItem.rejected === true && rejMathProbeItem.live === 0, 'R3 rejected math keeps rejected=true and live=0');
  assert.ok(pClean.items.some((it) => it.qual === true && it.str.includes('sample mean of pulse')), 'qualified pattern auto-recognized');

  const cleanLint = evaluate([{ t: 0, probe: pClean }], { comp: 'static' });
  assert.equal(cleanLint.pass, true, `clean mounted scene failed: ${JSON.stringify(cleanLint.fails)}`);
  assert.ok(cleanLint.checks.graphicFill >= 0.55);
  assert.equal(cleanLint.checks.ghostChips, 0);
  assert.equal(cleanLint.checks.zOcclusion, 0);
  assert.equal(cleanLint.checks.paletteCollision, 0);
  assert.equal(cleanLint.checks.lightFilter, 0);
  assert.equal(cleanLint.checks.antiCollage, 0);
  assert.equal(cleanLint.checks.rejectBracketClear, 0);
  assert.equal(cleanLint.checks.noCrossOrStrike, 0);
  assert.equal(cleanLint.checks.rosePensOnly, 0);

  // Injecting a GaussianBlur filter in fgSvg is caught by probe().filters & evaluate()
  const fgSvg = rootClean.children[0].children[2].children[1].children[0];
  fgSvg.insertAdjacentHTML('beforeend', '<defs><filter id="bad-blur"><feGaussianBlur stdDeviation="5"/></filter></defs>');
  const pBlur = ctrlClean.probe(0);
  const blurLint = evaluate([{ t: 0, probe: pBlur }], { comp: 'static' });
  assert.equal(blurLint.pass, false);
  assert.ok(blurLint.fails.some((f) => f.check === 'lightFilter' && f.msg.includes('bad-blur')));
  assert.ok(blurLint.fails.some((f) => f.check === 'focusBlurOnlyDimmed'));
  ctrlClean.destroy();

  // 10c. Bare empty paper S.rect pill (without Ink.micro.knockout) also fails non-opt-in ghostChips
  Ink.scene({
    id: 'probe-bare-paper-pill',
    dur: 1,
    static: true,
    draw(S) {
      S.plotBox(140, 120, 1520, 800);
      S.line(220, 820, 1560, 820, { c: 'ink', w: 'mark', axis: true });
      S.line(220, 820, 220, 200, { c: 'ink', w: 'mark', axis: true });
      S.rect(400, 300, 160, 44, { c: 'paper', fc: 'paper', fill: 'solid', w: 0 });
    },
  });
  const rootBare = dom.makeEl('div');
  const ctrlBare = Ink.mount(rootBare, { scene: 'probe-bare-paper-pill', look: 'plate', pal: 'rose', t: 0 });
  const pBare = ctrlBare.probe(0);
  assert.equal(pBare.knockoutRects.length, 1);
  assert.equal(pBare.knockoutRects[0].hasContent, false);
  const bareLint = evaluate([{ t: 0, probe: pBare }], { comp: 'static' });
  assert.equal(bareLint.pass, false);
  assert.ok(bareLint.fails.some((f) => f.check === 'ghostChips'));
  ctrlBare.destroy();

  // 10d. Anti-gaming plate-size plotBox with 2 tiny corner dots MUST FAIL graphicFill
  Ink.scene({
    id: 'probe-gamed-plotbox',
    dur: 1,
    static: true,
    draw(S) {
      S.plotBox(96, 100, 1728, 868);
      S.pip(150, 160, 6, { c: 'c1' });
      S.pip(1750, 900, 6, { c: 'c2' });
    },
  });
  const rootGamed = dom.makeEl('div');
  const ctrlGamed = Ink.mount(rootGamed, { scene: 'probe-gamed-plotbox', look: 'plate', pal: 'rose', t: 0 });
  const pGamed = ctrlGamed.probe(0);
  const gamedLint = evaluate([{ t: 0, probe: pGamed }], { comp: 'static' });
  assert.equal(gamedLint.pass, false, 'plate-size plotBox with 2 tiny dots must NOT game graphicFill');
  assert.ok(gamedLint.checks.graphicFill < 0.05, `expected tiny graphicFill, got ${gamedLint.checks.graphicFill}`);
  assert.ok(gamedLint.fails.some((f) => f.check === 'graphicFill'));
  ctrlGamed.destroy();

  // 10e. R3 rejected S.label & legacy strike:true detection via probe().hasStrikeOrCross
  Ink.scene({
    id: 'probe-r3-label',
    dur: 1,
    static: true,
    draw(S) {
      S.label(960, 500, 'Wrong guess', { size: 48, c: 'ink', live: 1, rejected: true, rejectNote: 'too narrow', id: 'rej-lbl' });
    },
  });
  const rootLbl = dom.makeEl('div');
  const ctrlLbl = Ink.mount(rootLbl, { scene: 'probe-r3-label', look: 'plate', pal: 'rose', t: 0 });
  const pLbl = ctrlLbl.probe(0);
  assert.equal(pLbl.rejectedItems.length, 1);
  assert.equal(pLbl.rejectedItems[0].id, 'rej-lbl');
  assert.equal(pLbl.rejectedItems[0].note, 'too narrow');
  assert.equal(pLbl.rejectBrackets.length, 1);
  assert.equal(pLbl.hasStrikeOrCross, false);
  const rejLblItem = pLbl.items.find((it) => it.kind === 'label');
  assert.ok(rejLblItem && rejLblItem.rejected === true && rejLblItem.live === 0, 'R3 rejected label coerces live=0');
  ctrlLbl.destroy();

  Ink.scene({
    id: 'probe-legacy-strike-opt',
    dur: 1,
    static: true,
    draw(S) {
      S.line(500, 500, 900, 500, { c: 'c2', w: 6, strike: true });
    },
  });
  const rootStrikeOpt = dom.makeEl('div');
  const ctrlStrikeOpt = Ink.mount(rootStrikeOpt, { scene: 'probe-legacy-strike-opt', look: 'plate', pal: 'rose', t: 0 });
  assert.equal(ctrlStrikeOpt.probe(0).hasStrikeOrCross, true, 'legacy strike: true option flagged via probe().hasStrikeOrCross');
  ctrlStrikeOpt.destroy();
});

// ---------- 11. Taste Lock §4: Honest graphicFill & wireframeTextBox anti-slop guard ----------
test('11. Taste Lock §4: giant plotBox + wireframe text boxes fail graphicFill & trigger wireframeTextBox; tactile cards/plots/tags pass', () => {
  // 11a. Unit test on evaluate() with wireframeTextBoxes
  const unitClean = evaluate([{ t: 0, probe: baseProbe({ wireframeTextBoxes: [] }) }], { comp: 'static' });
  assert.equal(unitClean.pass, true);
  assert.equal(unitClean.checks.wireframeTextBox, 0);

  const unitWf = evaluate([{
    t: 1.5,
    probe: baseProbe({
      wireframeTextBoxes: [{ x: 180, y: 240, w: 460, h: 320, primKind: 'rect', fillKind: null }],
    }),
  }], { comp: 'static' });
  assert.equal(unitWf.pass, false);
  assert.equal(unitWf.checks.wireframeTextBox, 1);
  const wfFinding = unitWf.fails.find((f) => f.check === 'wireframeTextBox');
  assert.ok(wfFinding, 'wireframeTextBox finding must be reported');
  assert.ok(wfFinding.fix.includes('1B+C1-0') && wfFinding.fix.includes('S.tag') && wfFinding.fix.includes('S.plotBox'));

  const { Ink, dom } = loadMountedEnv();

  // 11b. Mounted old s03.c wireframe slide: giant S.plotBox wrapping 3 thin-bordered rounded text boxes
  Ink.scene({
    id: 'probe-wireframe-s03c',
    dur: 1,
    static: true,
    draw(S) {
      S.plotBox(96, 100, 1728, 868);
      // Box 1: stroked rounded S.rect with fill: null
      S.rect(180, 260, 460, 360, { c: 'ink', fill: null, w: 2.5, r: 16 });
      S.label(410, 440, 'Narrow 95%', { size: 44, c: 'ink', font: 'labelVideo' });
      // Box 2: stroked rounded S.rect with low-alpha solid tint
      S.rect(730, 260, 460, 360, { c: 'c2', fc: 'c2', fill: 'solid', fillAlpha: 0.12, w: 2.5, r: 16 });
      S.label(960, 440, 'Same width', { size: 44, c: 'ink', font: 'labelVideo' });
      // Box 3: stroked rounded S.poly with paper solid fill
      S.poly(
        [[1280, 260], [1740, 260], [1740, 620], [1280, 620]],
        { c: 'c3', fc: 'paper', fill: 'solid', w: 2.5 },
      );
      S.math(1510, 440, 't^* = 2.160', { size: 52, c: 'mathInk' });
    },
  });
  const rootS03c = dom.makeEl('div');
  const ctrlS03c = Ink.mount(rootS03c, { scene: 'probe-wireframe-s03c', look: 'plate', pal: 'rose', t: 0 });
  const pS03c = ctrlS03c.probe(0);
  assert.equal(pS03c.wireframeTextBoxes.length, 3, `expected 3 wireframeTextBoxes, got ${JSON.stringify(pS03c.wireframeTextBoxes)}`);
  assert.ok(!pS03c.graphicBoxes.some((g) => g.kind === 'plotBox'), 'giant plotBox wrapping wireframe boxes must NOT qualify');
  const lintS03c = evaluate([{ t: 0, probe: pS03c }], { comp: 'static' });
  assert.equal(lintS03c.pass, false);
  assert.ok(lintS03c.checks.graphicFill < 0.15, `expected graphicFill < 0.15, got ${lintS03c.checks.graphicFill}`);
  assert.ok(lintS03c.fails.some((f) => f.check === 'graphicFill'));
  assert.equal(lintS03c.checks.wireframeTextBox, 3);
  assert.ok(lintS03c.fails.some((f) => f.check === 'wireframeTextBox'));
  ctrlS03c.destroy();

  // 11c. Mounted old s03.d pattern: giant S.plotBox wrapping 2 rounded-rect equation boxes + 1 tiny line
  Ink.scene({
    id: 'probe-wireframe-s03d',
    dur: 1,
    static: true,
    draw(S) {
      S.plotBox(96, 100, 1728, 868);
      S.rect(220, 240, 620, 440, { c: 'c2', fill: null, w: 3, r: 18 });
      S.math(530, 420, 'z^* = 1.96', { size: 64, c: 'c2' });
      S.line(340, 560, 720, 560, { c: 'mute', w: 2 });
      S.rect(1080, 240, 620, 440, { c: 'c3', fc: 'paper2', fill: 'solid', w: 3, r: 18 });
      S.math(1390, 460, 't^* = 2.160', { size: 64, c: 'c3' });
    },
  });
  const rootS03d = dom.makeEl('div');
  const ctrlS03d = Ink.mount(rootS03d, { scene: 'probe-wireframe-s03d', look: 'plate', pal: 'rose', t: 0 });
  const pS03d = ctrlS03d.probe(0);
  assert.equal(pS03d.wireframeTextBoxes.length, 2, `expected 2 wireframeTextBoxes, got ${JSON.stringify(pS03d.wireframeTextBoxes)}`);
  assert.ok(!pS03d.graphicBoxes.some((g) => g.kind === 'plotBox'), 'giant plotBox wrapping equation boxes + divider line must NOT qualify');
  const lintS03d = evaluate([{ t: 0, probe: pS03d }], { comp: 'static' });
  assert.equal(lintS03d.pass, false);
  assert.ok(lintS03d.checks.graphicFill < 0.15, `expected graphicFill < 0.15, got ${lintS03d.checks.graphicFill}`);
  assert.ok(lintS03d.fails.some((f) => f.check === 'graphicFill'));
  assert.equal(lintS03d.checks.wireframeTextBox, 2);
  assert.ok(lintS03d.fails.some((f) => f.check === 'wireframeTextBox'));
  ctrlS03d.destroy();

  // 11d. Genuine tactile Riso craft: small balance card with S.num, populated coordinate plot + crayon tail, S.tag, crayon rect
  Ink.scene({
    id: 'probe-tactile-balance-card',
    dur: 1,
    static: true,
    draw(S) {
      // Tactile 260x380 balance card (<= 340,000 px^2) with S.num hero readout
      S.plotBox(300, 300, 260, 380);
      S.num(430, 490, 63.3, { size: 110, dec: 1, c: 'c3' });
      // Stroked crayon-filled box with text inside -> NOT a wireframe box
      S.rect(720, 340, 360, 140, { c: 'ink', fc: 'c1', fill: 'crayon', w: 3, r: 10 });
      S.label(900, 410, 'Sample mean', { size: 42, c: 'ink', font: 'labelVideo' });
      // S.tag pill -> NOT a wireframe box
      S.tag(900, 600, 'df = 13', { size: 42, c: 'c3' });
    },
  });
  const rootCard = dom.makeEl('div');
  const ctrlCard = Ink.mount(rootCard, { scene: 'probe-tactile-balance-card', look: 'plate', pal: 'rose', t: 0 });
  const pCard = ctrlCard.probe(0);
  assert.equal(pCard.wireframeTextBoxes.length, 0, `tactile card + crayon rect + S.tag must have 0 wireframeTextBoxes: ${JSON.stringify(pCard.wireframeTextBoxes)}`);
  assert.ok(pCard.graphicBoxes.some((g) => g.kind === 'heroNum'), 'S.num recorded as heroNum');
  assert.ok(
    pCard.graphicBoxes.some((g) => g.kind === 'plotBox' && Math.abs(g.x - 300) < 2 && Math.abs(g.w - 260) < 2 && Math.abs(g.h - 380) < 2),
    'small/medium tactile S.plotBox card with S.num qualifies at its own box',
  );
  ctrlCard.destroy();

  Ink.scene({
    id: 'probe-populated-coord-plot',
    dur: 1,
    static: true,
    draw(S) {
      S.plotBox(140, 120, 1560, 820);
      S.line(220, 820, 1580, 820, { c: 'ink', w: 'mark', axis: true });
      S.line(220, 820, 220, 200, { c: 'ink', w: 'mark', axis: true });
      const curvePts = [];
      for (let i = 0; i <= 32; i++) {
        const u = -3 + (6 * i) / 32;
        const x = 900 + u * 210;
        const y = 820 - 520 * Math.exp(-0.5 * u * u);
        curvePts.push([x, y]);
      }
      S.path(curvePts, { c: 'ink', w: 4, reg: true, wobble: 0 });
      const tailPts = [[1260, 820]];
      for (let i = 0; i <= 10; i++) {
        const u = 1.7 + (1.3 * i) / 10;
        tailPts.push([900 + u * 210, 820 - 520 * Math.exp(-0.5 * u * u)]);
      }
      tailPts.push([1530, 820]);
      S.crayon(tailPts, { c: 'c3', reg: true });
      S.tag(1420, 320, 'tail 0.025', { size: 40, c: 'c3' });
      S.label(900, 180, 'Student t distribution (df = 13)', { size: 42, c: 'mathInk', font: 'labelVideo', qual: true });
    },
  });
  const rootPlot = dom.makeEl('div');
  const ctrlPlot = Ink.mount(rootPlot, { scene: 'probe-populated-coord-plot', look: 'plate', pal: 'rose', t: 0 });
  const pPlot = ctrlPlot.probe(0);
  assert.equal(pPlot.wireframeTextBoxes.length, 0, 'populated coordinate plot + S.tag has 0 wireframeTextBoxes');
  assert.ok(pPlot.graphicBoxes.some((g) => g.kind === 'plotBox'), 'populated coordinate plot qualifies plotBox');
  const lintPlot = evaluate([{ t: 0, probe: pPlot }], { comp: 'static' });
  assert.equal(lintPlot.pass, true, `populated coordinate plot failed: ${JSON.stringify(lintPlot.fails)}`);
  assert.equal(lintPlot.checks.wireframeTextBox, 0);
  assert.ok(lintPlot.checks.graphicFill >= 0.55, `expected graphicFill >= 0.55, got ${lintPlot.checks.graphicFill}`);
  ctrlPlot.destroy();
});

// ---------- 12. W5 video-lint calmPacing bounds & Gate 6 Zero-Imagination / 4-Angle pillars ----------
test('12. W5 video-lint: calmPacing [112,155] (warn >158/<112, fail >168/<102, rate 0.87), estimateBeatMaxSec (0.30/1.50/1.70), and Gate 6 story checks', () => {
  assert.deepEqual(GATE6_PILLARS, [
    'sayItShowIt', 'firstPrinciples', 'qualifiedNaming',
    'calmPacing', 'fullPlateCraft', 'l3ClassFidelity',
  ]);
  assert.deepEqual(GATE6_STORY_CHECKS, ['zeroImagination', 'fourAngleIntuition']);
  assert.deepEqual(CALM_TUTOR_WPM_BOUNDS, {
    min: 112,
    max: 155,
    target: 135,
    warnAbove: 158,
    failAbove: 168,
  });
  assert.deepEqual(CALM_TUTOR_HOLDS, {
    leadSec: 0.3,
    holdSec: 1.5,
    resultHoldSec: 1.7,
    predictHoldSec: 4.5,
    computeHoldSec: 6.5,
  });
  assert.equal(CALM_PACING_BOUNDS.passMin, CALM_TUTOR_WPM_BOUNDS.min);
  assert.equal(CALM_PACING_BOUNDS.passMax, CALM_TUTOR_WPM_BOUNDS.max);
  assert.equal(CALM_PACING_BOUNDS.targetWpm, CALM_TUTOR_WPM_BOUNDS.target);
  assert.equal(CALM_PACING_BOUNDS.warnAbove, CALM_TUTOR_WPM_BOUNDS.warnAbove);
  assert.equal(CALM_PACING_BOUNDS.failAbove, CALM_TUTOR_WPM_BOUNDS.failAbove);
  assert.equal(CALM_PACING_BOUNDS.failMin, CALM_TUTOR_WPM_BOUNDS.min - 10);
  assert.equal(CALM_PACING_BOUNDS.failMax, CALM_TUTOR_WPM_BOUNDS.failAbove);
  assert.equal(CALM_PACING_BOUNDS.rate, 0.87);
  assert.equal(CALM_PACING_BOUNDS.leadSec, CALM_TUTOR_HOLDS.leadSec);
  assert.equal(CALM_PACING_BOUNDS.holdSec, CALM_TUTOR_HOLDS.holdSec);
  assert.equal(CALM_PACING_BOUNDS.resultHoldSec, CALM_TUTOR_HOLDS.resultHoldSec);
  assert.equal(CALM_PACING_BOUNDS.predictHoldSec, CALM_TUTOR_HOLDS.predictHoldSec);
  assert.equal(CALM_PACING_BOUNDS.computeHoldSec, CALM_TUTOR_HOLDS.computeHoldSec);

  // estimateBeatMaxSec defaults: lead 0.30, standard hold 1.50, result post 1.70, predict post 4.50, compute post 6.50
  const baseBeat = { narration: Array.from({ length: 28 }, () => 'word').join(' ') };
  const normalMax = estimateBeatMaxSec(baseBeat);
  const leadShiftMax = estimateBeatMaxSec({ ...baseBeat, holds: { leadSec: 0.35 } });
  const standardHoldMax = estimateBeatMaxSec({ ...baseBeat, holds: { postSec: CALM_PACING_BOUNDS.holdSec } });
  const thinkMax = estimateBeatMaxSec({ ...baseBeat, think: { prompt: 'predict?' } });
  const computeMax = estimateBeatMaxSec({ ...baseBeat, stop: 'compute' });
  // words/1.4 = 20, + 0.30 + 1.70 + 4 = 26
  assert.equal(normalMax, 26);
  // words/1.4 = 20, + 0.35 + 1.70 + 4 = 26.05 -> ceil = 27 (guards resultHoldSec 1.70 vs stale 1.60)
  assert.equal(leadShiftMax, 27);
  // words/1.4 = 20, + 0.30 + 1.50 + 4 = 25.8 -> ceil = 26
  assert.equal(standardHoldMax, 26);
  // words/1.4 = 20, + 0.30 + 4.50 + 4 = 28.8 -> ceil = 29
  assert.equal(thinkMax, 29);
  // words/1.4 = 20, + 0.30 + 6.50 + 4 = 30.8 -> ceil = 31
  assert.equal(computeMax, 31);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-semantic-v2-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'narration'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'SPINE.md'), `# Teaching Spine

## Teaching Brief
1. **What is really happening, in my own words?** Fourteen pulses spread around a single steady center.
2. **Wrong guess a beginner makes:** Thinking the center fixes how widely individual beats vary.
3. **What the viewer will see that shows the guess is wrong:** Individual dots stretch wide around the same center line.
4. **One everyday picture, why it behaves like the math, and where it stops working:** Beads sliding along one numbered wooden ruler; stops working when measurements twist in two directions.
5. **Real situation it lives in:** Comparing clinic pulse readings before and after rest.
6. **Arc (question -> surprise -> payoff -> where it breaks):** Question why averages match -> surprise at wide scatter -> payoff reading center plus spread -> breaks with skewed outliers.
`);
    fs.writeFileSync(path.join(tmpDir, 'assets.js'), `globalThis.__INK_VIDEO_ASSETS = {
      parts: {
        heroPlot: {
          kind: 'diagram',
          customPicture: true,
          box: { x: 560, y: 280, w: 800, h: 360 },
          draw(S, pState, ctx) {
            S.poly([[600, 580], [960, 320], [1320, 580]], ctx.spot('band'));
            S.path([[640, 480], [1280, 480]], ctx.spot('band'));
          }
        }
      }
    };`);
    const makeEpisode = (beatOverrides = {}) => ({
      meta: {
        id: 'pacing-check',
        title: 'Calm pacing check',
        angles: { logical: ['s01.a'], mathematical: ['s01.a'], visual: ['s01.a'], geometrical: ['s01.a'] },
      },
      audio: { preset: 'calm-tutor', rate: CALM_PACING_BOUNDS.rate },
      scenes: [{
        id: 's01',
        initialParts: ['heroPlot'],
        beats: [{
          id: 's01.a',
          narration: 'Picture fourteen resting pulse readings laid out cleanly across the plate [pause 0.7] so we can inspect their calm steady center and individual spread together before opening any formula.',
          shows: [{ claim: 'pulse plot', target: 'heroPlot', at: 'clause:0' }],
          subCues: [
            { at: 'clause:0', shot: 'lean', target: 'heroPlot' },
            { at: 'clause:1', shot: 'back' },
          ],
          ...beatOverrides,
        }],
      }],
      class: { cover: {}, knobs: [], moves: [], l3: {} },
    });
    fs.writeFileSync(path.join(tmpDir, 'episode.json'), JSON.stringify(makeEpisode(), null, 2));

    const rateHint = `--rate ${CALM_PACING_BOUNDS.rate}`;
    assert.equal(rateHint, '--rate 0.87');

    // W5 calm-tutor spokenWpm thresholds: clean [112..158], warn [102..111] & [159..168], fail <102 or >168
    const wpmCases = [
      { wpm: CALM_PACING_BOUNDS.passMin, ok: true, warn: false },
      { wpm: CALM_PACING_BOUNDS.targetWpm, ok: true, warn: false },
      { wpm: CALM_PACING_BOUNDS.passMax, ok: true, warn: false },
      { wpm: CALM_PACING_BOUNDS.warnAbove, ok: true, warn: false },
      { wpm: CALM_PACING_BOUNDS.failMin, ok: true, warn: true },
      { wpm: CALM_PACING_BOUNDS.passMin - 1, ok: true, warn: true },
      { wpm: CALM_PACING_BOUNDS.warnAbove + 1, ok: true, warn: true },
      { wpm: CALM_PACING_BOUNDS.failAbove, ok: true, warn: true },
      { wpm: CALM_PACING_BOUNDS.failMin - 1, ok: false, warn: false },
      { wpm: CALM_PACING_BOUNDS.failAbove + 1, ok: false, warn: false },
    ];
    for (const tc of wpmCases) {
      fs.writeFileSync(path.join(tmpDir, 'narration', 'cues.json'), JSON.stringify({
        preset: 'calm-tutor',
        beatList: [{ beatId: 's01.a', words: 32, spokenSec: Number(((32 / tc.wpm) * 60).toFixed(2)), spokenWpm: tc.wpm }],
      }));
      const res = lintVideoEpisode(tmpDir, { draft: false });
      assert.equal(res.ok, tc.ok, `wpm=${tc.wpm}: expected ok=${tc.ok}, fails=${JSON.stringify(res.fails)}`);
      const wpmWarns = res.warns.filter((w) => w.field.includes('spokenWpm'));
      if (tc.ok && !tc.warn) {
        assert.equal(res.warns.length, 0, `wpm=${tc.wpm}: expected 0 warns, got ${JSON.stringify(res.warns)}`);
      } else if (tc.warn) {
        assert.ok(wpmWarns.some((w) => w.fix.includes(rateHint)), `wpm=${tc.wpm}: expected warn with ${rateHint}, got ${JSON.stringify(res.warns)}`);
      } else {
        assert.ok(res.fails.some((f) => f.field.includes('spokenWpm') && f.fix.includes(rateHint)), `wpm=${tc.wpm}: expected fail with ${rateHint}, got ${JSON.stringify(res.fails)}`);
      }
    }

    // Short holds.postSec reports synced W5 calm-tutor target holds (1.50s standard / 1.70s result)
    fs.writeFileSync(path.join(tmpDir, 'episode.json'), JSON.stringify(makeEpisode({ holds: { postSec: 0.5 } }), null, 2));
    fs.writeFileSync(path.join(tmpDir, 'narration', 'cues.json'), JSON.stringify({
      preset: 'calm-tutor',
      beatList: [{ beatId: 's01.a', words: 32, spokenSec: Number(((32 / CALM_PACING_BOUNDS.targetWpm) * 60).toFixed(2)), spokenWpm: CALM_PACING_BOUNDS.targetWpm }],
    }));
    const holdFailRes = lintVideoEpisode(tmpDir, { draft: false });
    assert.equal(holdFailRes.ok, false);
    const holdFail = holdFailRes.fails.find((f) => f.field.endsWith('.holds.postSec'));
    assert.ok(holdFail, `expected holds.postSec fail, got ${JSON.stringify(holdFailRes.fails)}`);
    assert.ok(holdFail.msg.includes('1.50s standard / 1.70s result'), `expected 1.50s/1.70s hold target in msg: ${holdFail.msg}`);
    assert.ok(holdFail.fix.includes('1.50') && holdFail.fix.includes('1.70'), `expected 1.50/1.70 in fix: ${holdFail.fix}`);

    // Gate 6 v2 audit requires zeroImagination & fourAngleIntuition when episode uses meta.angles
    fs.writeFileSync(path.join(tmpDir, 'audit-gate6.json'), JSON.stringify({
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    }));
    const g6MissingStory = validateGate6Audit(tmpDir);
    assert.equal(g6MissingStory.ok, false);
    assert.ok(g6MissingStory.fails.some((f) => f.field === 'audit-gate6.pillars.zeroImagination'));
    assert.ok(g6MissingStory.fails.some((f) => f.field === 'audit-gate6.pillars.fourAngleIntuition'));

    fs.writeFileSync(path.join(tmpDir, 'audit-gate6.json'), JSON.stringify({
      schemaVersion: 2,
      verdict: 'PASS',
      reviewer: { model: 'Opus 5.5', role: 'fresh-eyes-critic' },
      pillars: {
        sayItShowIt: 'PASS', firstPrinciples: 'PASS', qualifiedNaming: 'PASS',
        calmPacing: 'PASS', fullPlateCraft: 'PASS', l3ClassFidelity: 'PASS',
        zeroImagination: 'PASS', fourAngleIntuition: 'PASS',
      },
      unresolvedHigh: 0,
      defects: [],
    }));
    const g6Ok = validateGate6Audit(tmpDir);
    assert.equal(g6Ok.ok, true, JSON.stringify(g6Ok.fails));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------- 13. W4c text-mode formatVisualLintLines against real tools/lint.mjs evaluate() ----------
test('13. W4c text-mode formatVisualLintLines formats real tools/lint.mjs evaluate() output cleanly with zero "undefined"', () => {
  const realFailRes = evaluate([{
    t: 0,
    probe: baseProbe({
      items: [{ kind: 'label', str: 'tiny label', size: 24, box: { x: 240, y: 160, w: 180, h: 30 } }],
      graphicBoxes: [{ x: 300, y: 160, w: 1120, h: 680, kind: 'plotBox' }],
    }),
  }], { comp: 'static' });
  assert.equal(realFailRes.pass, false);
  assert.ok(realFailRes.fails.some((f) => f.check === 'minFont'));
  assert.ok(realFailRes.warns.some((w) => w.check === 'graphicFill'));

  const failLines = formatVisualLintLines(realFailRes, 'out/stage.html');
  const failText = failLines.join('\n');
  assert.ok(!/\bundefined\b/i.test(failText), `real evaluate() formatted text must not contain undefined: ${failText}`);
  assert.match(failLines[0], /^FAIL visual lint out\/stage\.html \(fails=\d+, warns=\d+ graphicFill=/);
  for (const line of failLines.slice(1)) {
    const fixMatches = line.match(/\| fix:/g) || [];
    assert.equal(fixMatches.length, 1, `expected single "| fix:" segment on line: ${line}`);
  }

  const realPassRes = evaluate([{ t: 0, probe: baseProbe() }], { comp: 'static' });
  assert.equal(realPassRes.pass, true);
  const passLines = formatVisualLintLines(realPassRes, 'out/stage.html');
  assert.equal(passLines.length, 1);
  assert.match(passLines[0], /^OK   visual lint out\/stage\.html \(fails=0, warns=0 graphicFill=/);
});
