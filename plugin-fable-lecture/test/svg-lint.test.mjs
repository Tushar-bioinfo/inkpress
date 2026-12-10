import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SvgLint = require('../kit/kernel/svg-lint.js');

const VB = { x: 0, y: 0, w: 1000, h: 760 };

test('auditGeometry detects textOverlap, cutText, textSpill, textOnFigure, textNearFigure', () => {
  const r = SvgLint.auditGeometry({
    viewBox: VB,
    paperBg: '#EFE4CC',
    texts: [
      { str: 'Alpha', bb: { x: 100, y: 100, w: 80, h: 24 }, fill: '#3D2DA8', size: 22 },
      { str: 'Beta', bb: { x: 120, y: 105, w: 80, h: 24 }, fill: '#3D2DA8', size: 22 },
      { str: 'Cut', bb: { x: 960, y: 100, w: 70, h: 24 }, fill: '#3D2DA8', size: 22 },
      { str: 'Spill', bb: { x: 400, y: 400, w: 120, h: 24 }, part: ['box1'], fill: '#3D2DA8', size: 22 },
      { str: 'OnBlob', bb: { x: 610, y: 210, w: 40, h: 20 }, part: ['lbl'], fill: '#3D2DA8', size: 20 },
      { str: 'NearBlob', bb: { x: 704, y: 210, w: 40, h: 20 }, part: ['lbl2'], fill: '#3D2DA8', size: 20 }
    ],
    lines: [],
    solids: [
      { P: [[410, 390], [490, 390], [490, 440], [410, 440]], isRect: true, part: ['box1'], fill: '#EFE4CC', alpha: 1 },
      { P: [[600, 200], [700, 200], [700, 250], [600, 250]], isRect: true, part: ['blob'], fill: '#3D2DA8', alpha: 0.4 }
    ]
  });

  const failRules = new Set(r.fails.map((x) => x.rule));
  const warnRules = new Set(r.warns.map((x) => x.rule));
  assert.ok(failRules.has('textOverlap'));
  assert.ok(failRules.has('cutText'));
  assert.ok(failRules.has('textSpill'));
  assert.ok(failRules.has('textOnFigure'));
  assert.ok(warnRules.has('textNearFigure'));
});

test('auditGeometry detects textOnLine, textNearLine, aspectRatio, and exempts aimed ticks', () => {
  const r = SvgLint.auditGeometry({
    viewBox: VB,
    paperBg: '#EFE4CC',
    texts: [
      { str: 'HitStroke', bb: { x: 200, y: 190, w: 80, h: 24 }, fill: '#3D2DA8', size: 22 },
      { str: 'NearStroke', bb: { x: 200, y: 274, w: 80, h: 22 }, fill: '#3D2DA8', size: 22 },
      { str: 'TickLabel', bb: { x: 500, y: 500, w: 30, h: 20 }, fill: '#3D2DA8', size: 20 }
    ],
    lines: [
      { P: [[180, 200], [320, 200]], hw: 2, part: ['strokeA'] },
      { P: [[180, 270], [320, 270]], hw: 1, part: ['strokeB'] },
      { P: [[515, 470], [515, 496]], hw: 1.5, part: ['tick'] },
      // Wide axes w=600, h=200 => ratio 3.0 > 1.85
      { P: [[100, 650], [700, 650]], hw: 2, part: ['axes'] },
      { P: [[100, 450], [100, 650]], hw: 2, part: ['axes'] }
    ],
    solids: []
  });

  assert.ok(r.fails.some((x) => x.rule === 'textOnLine' && x.text === 'HitStroke'));
  assert.ok(r.warns.some((x) => x.rule === 'textNearLine' && x.text === 'NearStroke'));
  assert.ok(!r.issues.some((x) => x.text === 'TickLabel'), 'aimed tick should be exempted');
  assert.ok(r.warns.some((x) => x.rule === 'aspectRatio' && x.ratio === 3));
});

test('auditGeometry enforces lowContrast including #FF4F8B pink text ban and faint reference exemption', () => {
  const r = SvgLint.auditGeometry({
    viewBox: VB,
    paperBg: '#EFE4CC',
    texts: [
      { str: 'PinkWord', bb: { x: 100, y: 100, w: 80, h: 24 }, fill: '#FF4F8B', size: 24 },
      { str: 'FaintGray', bb: { x: 100, y: 180, w: 80, h: 20 }, fill: '#B5AC9B', size: 18 },
      { str: 'GoodInk', bb: { x: 100, y: 260, w: 80, h: 20 }, fill: '#3D2DA8', size: 18 },
      { str: 'OldRefAxis', bb: { x: 100, y: 340, w: 80, h: 20 }, fill: '#3D2DA8', size: 18, opacity: 0.6, ancestorOpacity: 0.6 }
    ],
    lines: [],
    solids: []
  });

  const lc = r.fails.filter((x) => x.rule === 'lowContrast');
  assert.equal(lc.length, 2);
  assert.equal(lc[0].text, 'PinkWord');
  assert.equal(lc[0].reason, 'pinkText');
  assert.equal(lc[1].text, 'FaintGray');
  assert.equal(lc[1].reason, 'wcag');
});
