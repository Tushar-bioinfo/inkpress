/* B · OVERPRINT — a two-ink riso poster.
   Only fluorescent pink + violet-blue on newsprint. No key line, no black. Inks multiply, so the third
   colour (plum) appears only where the two plates overlap. The pink plate is misregistered on purpose. */
(function () {
  var PINK = '#FF4F8B', VIO = '#3D2DA8', PAPER = '#F1EBDD';
  var MIS = [8, 6];                         /* pink plate drift against the violet plate, px */

  Fable.theme({
    id: 'overprint', name: 'Overprint', kind: 'light',
    paper: { color: PAPER, tooth: { freq: 0.62, depth: 0.75 } },
    ink: { ink: VIO, soft: VIO, faint: VIO, paper: PAPER, a1: PINK, a2: VIO, a3: VIO, a4: PINK, math: VIO },
    fonts: {
      display: { family: "'Big Shoulders Display'", weight: 900, caps: true, tracking: 0.01, size: 132 },
      num: { family: "'Big Shoulders Display'", weight: 900, size: 300 },
      label: { family: "'Space Grotesk'", weight: 600, size: 32 },
      body: { family: "'Space Grotesk'", weight: 600, size: 32 },
      mono: { family: "'Space Grotesk'", weight: 600, size: 30 },
      hand: { family: "'Space Grotesk'", weight: 600, size: 32 },
      math: { size: 44, bold: false }
    },
    blend: 'multiply',
    tex: {
      grain: { freq: 0.95, oct: 2, gain: 1.5, bias: 1.62, disp: 0.8 },     /* riso ink: speckle holes, soft edge */
      grainBig: { freq: 0.8, oct: 3, gain: 1.15, bias: 1.45, disp: 1.0 },  /* big type: same ink, coarser */
      dotgrain: { freq: 0.8, oct: 2, gain: 1.6, bias: 1.62 },
      /* identical recipes for the pink plate: a separate texture name keeps pink and violet in separate
         groups, so the multiply blend happens BETWEEN plates (plum where they overlap) */
      grainP: { freq: 0.95, oct: 2, gain: 1.5, bias: 1.62, disp: 0.8, seed: 11 },
      grainBigP: { freq: 0.8, oct: 3, gain: 1.15, bias: 1.45, disp: 1.0, seed: 11 }
    },
    texText: null, texDisplay: 'grainBig',
    pens: {
      outline: { w: 9, amp: 0.45, freq: 0.5, tex: 'grain', blend: 'multiply', cap: 'butt' },
      data: { w: 10, amp: 0.5, freq: 0.5, tex: 'grain', blend: 'multiply', cap: 'butt' },
      guide: { w: 5, amp: 0.35, freq: 0.5, tex: 'grain', blend: 'multiply', cap: 'butt' },
      hair: { w: 3.5, amp: 0.3, freq: 0.5, tex: 'grain', blend: 'multiply', cap: 'butt' },
      hand: { w: 5, amp: 0.6, freq: 0.6, tex: 'grain', blend: 'multiply', cap: 'round' },
      accent: { w: 10, amp: 0.5, freq: 0.5, tex: 'grain', blend: 'multiply', cap: 'butt' }
    },
    fills: {
      body: function (c) { return { kind: 'flat', color: c || 'a1', tex: 'grain' }; },
      part: function (c) { return { kind: 'flat', color: c || 'a1', tex: 'grain' }; },
      tint: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 15, r: 4.6, angle: 22, tex: 'dotgrain' }; },
      shade: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 16, r: 7.4, angle: 22, ramp: { dir: 90, from: 0.12, to: 1 }, tex: 'dotgrain' }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'a2', gap: 16, lw: 5, angle: -40, tex: 'grain' }; }
    },
    shadow: null,
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'a1', C: 'a2' },
    safe: 56, floor: 28,
    furniture: function (S, m) {
      var K = Fable.op, W = S.W, H = S.H;
      /* registration marks, printed on both plates (so they show the drift) */
      K.reg(S, 30, 30); K.reg(S, W - 30, H - 30);
      if (m.title) K.big(S, m.title, m.tx || 104, m.ty || 168, { size: m.titleSize || 132, role: 'display' });
      if (m.sub) S.text(m.sub, (m.tx || 104) + 4, (m.ty || 168) + 62, { role: 'label', size: 32, color: 'a2' });
    }
  });

  /* ---- direction helpers -------------------------------------------------------------------------- */
  var K = Fable.op = { PINK: PINK, VIO: VIO, PAPER: PAPER, MIS: MIS };
  function flat(c, extra) { return Object.assign({ kind: 'flat', color: c, tex: c === 'a1' ? 'grainP' : 'grain', blend: 'multiply' }, extra || {}); }
  K.flat = flat;

  /* big type printed on both plates: pink plate drifts by MIS, violet plate on top (multiply -> plum core).
     Only the violet print is linted; the pink print is the same words, a second plate. */
  K.big = function (S, str, x, y, o) {
    o = o || {};
    var role = o.role || 'num', size = o.size || 300, base = { role: role, size: size, anchor: o.anchor, baseline: o.baseline, caps: o.caps, tracking: o.tracking, blend: 'multiply' };
    if (o.pink !== false) S.text(str, x + (o.mis || MIS)[0], y + (o.mis || MIS)[1], Object.assign({}, base, { color: 'a1', lint: false, tex: 'grainBigP' }));
    return S.text(str, x, y, Object.assign({}, base, { color: o.color || 'a2', tex: 'grainBig' }));
  };
  /* a data point printed on both plates -> plum dot with a pink drift edge */
  K.dot = function (S, x, y, r) {
    S.circle(x + MIS[0] * 0.75, y + MIS[1] * 0.75, r, { fill: flat('a1'), stroke: false, seed: 'dp' + x });
    S.circle(x, y, r, { fill: flat('a2'), stroke: false, seed: 'dv' + x });
  };
  /* a solid disc on one plate */
  K.disc = function (S, x, y, r, c) { S.circle(x, y, r, { fill: flat(c), stroke: false }); };
  /* registration target, both plates */
  K.reg = function (S, x, y) {
    [['a2', 0, 0], ['a1', MIS[0] * 0.6, MIS[1] * 0.6]].forEach(function (p) {
      var cx = x + p[1], cy = y + p[2];
      S.circle(cx, cy, 10, { pen: 'hair', color: p[0], w: 2.5, lint: false, smooth: true });
      S.line(cx - 17, cy, cx + 17, cy, { pen: 'hair', color: p[0], w: 2.5, lint: false, wobble: 0 });
      S.line(cx, cy - 17, cx, cy + 17, { pen: 'hair', color: p[0], w: 2.5, lint: false, wobble: 0 });
    });
  };
  /* the huge halftone disc, partly off the page (a background shape; callers keep it clear of text) */
  K.sun = function (S, cx, cy, r, o) {
    o = o || {};
    var d = Fable.geo.smooth(Fable.geo.ellipse(cx, cy, r, r, 72), true);
    S.fill({ d: d, bb: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r } }, { kind: 'halftone', color: o.color || 'a1', pitch: o.pitch || 17, r: o.dot || 7.6, angle: o.angle || 22, ramp: { dir: o.dir == null ? -45 : o.dir, from: o.from == null ? 0.05 : o.from, to: o.to || 1 }, tex: 'dotgrain', blend: 'multiply' });
  };
  /* halftone fill of any closed polygon */
  K.screen = function (S, pts, o) {
    o = o || {};
    S.fill({ d: Fable.geo.poly(pts, true), bb: Fable.geo.bbox(pts) }, { kind: 'halftone', color: o.color || 'a2', pitch: o.pitch || 15, r: o.dot || 6.4, angle: o.angle || 22, ramp: o.ramp || null, tex: 'dotgrain', blend: 'multiply' });
  };
  /* thin flat axes, no tick numbers unless asked */
  K.axes = function (S, pb, o) {
    o = o || {};
    var col = o.color || 'a2', ov = o.over == null ? 18 : o.over;
    S.line(pb.x - 4, pb.b, pb.r + ov, pb.b, { pen: 'guide', color: col, lint: false, seed: 'ax' + pb.x });
    S.line(pb.x, pb.b + 4, pb.x, pb.y - ov, { pen: 'guide', color: col, lint: false, seed: 'ay' + pb.x });
  };
})();
