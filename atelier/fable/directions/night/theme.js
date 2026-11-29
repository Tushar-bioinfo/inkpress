/* E · NIGHT INKS — bright chalky inks on deep indigo. Signature: FOCUS BY LIGHT.
   One thing per page is fully lit (the answer); everything else is the same drawing, dimmed.
   Graphics dim with a group alpha; dimmed TEXT uses a pre-mixed colour so its real contrast is known. */
(function () {
  var PAPER = '#14112B', CREAM = '#F5EAD3';
  var mix = function (a, b, t) { return Fable.color.mix(a, b, t); };

  Fable.theme({
    id: 'night', name: 'Night Inks', kind: 'dark',
    paper: {
      color: PAPER, tooth: { freq: 0.95, depth: 0.45, k: 1.0 },
      blotch: [{ color: '#3A2A7A', alpha: 0.25, freq: 0.0026, gain: 5, bias: -2.2, seed: 7 },
               { color: '#2A2466', alpha: 0.22, freq: 0.0034, gain: 4.5, bias: -2.1, seed: 23 }]
    },
    ink: {
      ink: CREAM, soft: '#A79FC8', faint: '#4A4370', paper: PAPER, math: CREAM,
      a1: '#F8348D', a2: '#4CC9F0', a3: '#6880F1', a4: '#B95AF7',
      /* dimmed text: the colour a 0.6-alpha print would make on the paper (readable, quiet) */
      dimInk: mix(PAPER, CREAM, 0.6), dimSoft: mix(PAPER, '#A79FC8', 0.82), dimPink: mix(PAPER, '#F8348D', 0.78)
    },
    fonts: {
      display: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.05, size: 60 },
      label: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.05, size: 32 },
      body: { family: "'JetBrains Mono'", weight: 600, size: 30 },
      num: { family: "'Big Shoulders Display'", weight: 900, size: 160 },
      mono: { family: "'JetBrains Mono'", weight: 600, size: 34 },
      hand: { family: "'Shantell Sans'", weight: 600, size: 30 },
      math: { size: 52, bold: true }
    },
    blend: 'screen',
    pens: {
      outline: { w: 4.5, amp: 1.1, freq: 1.0, tex: 'chalk', ribbon: true, pressure: 0.2, taper: 0.2, over: 12 },
      data: { w: 7, amp: 0.6, freq: 0.8, tex: 'chalk', ribbon: true, pressure: 0.14, taper: 0.25 },
      guide: { w: 2.6, amp: 0.6, tex: 'rough' },
      hair: { w: 1.6, amp: 0.4 },
      hand: { w: 3.2, amp: 1.4, freq: 1.3, tex: 'chalk', ribbon: true, pressure: 0.35, taper: 0.6 },
      accent: { w: 9, amp: 1.0, tex: 'chalk', ribbon: true, pressure: 0.3, taper: 0.4 }
    },
    tex: { glow: { blur: 7 }, grain: { freq: 1.1, oct: 2, disp: 0.8, gain: 1.6, bias: 1.75 } },
    texDisplay: 'grain',
    fills: {
      part: function (c) { return { kind: 'flat', color: c || 'a1', alpha: 0.9, tex: 'riso' }; },
      body: function (c) { return { kind: 'flat', color: c || 'a2', alpha: 0.7, tex: 'riso' }; },
      tint: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 10, r: 2.9, angle: 24, alpha: 0.72 }; },
      shade: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 9, r: 3.6, angle: 24, alpha: 0.72 }; },
      hatch: function (c) { return { kind: 'hatch', color: c || 'a1', gap: 9, lw: 2.4, angle: -38, alpha: 0.72, tex: 'chalk' }; },
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 11, lw: 2, angle: -40, alpha: 0.72 }; }
    },
    bases: { A: 'a1', T: 'a4', U: 'a4', G: 'a3', C: 'ink' },
    safe: 56, floor: 28,
    /* quiet frame in faint ink, four registration marks, title + reading line, page tag top right */
    furniture: function (S, m) {
      var W = S.W, H = S.H, a = 40;
      S.rect(a, a, W - 2 * a, H - 2 * a, { pen: 'hair', color: 'faint', w: 2, sharp: true, cross: 14, lint: false, seed: 'fr' });
      [[a, a], [W - a, a], [a, H - a], [W - a, H - a]].forEach(function (p, i) {
        S.circle(p[0], p[1], 9, { pen: 'hair', color: 'faint', w: 2, lint: false, seed: 'rg' + i });
        S.line(p[0] - 18, p[1], p[0] + 18, p[1], { pen: 'hair', color: 'faint', w: 2, lint: false });
        S.line(p[0], p[1] - 18, p[0], p[1] + 18, { pen: 'hair', color: 'faint', w: 2, lint: false });
      });
      if (m.title) S.text(m.title, 104, 140, { role: 'display', size: m.titleSize || 60, color: 'ink' });
      if (m.sub) S.text(m.sub, 106, 196, { role: 'body', size: 30, color: 'soft' });
      if (m.tag) S.text(m.tag, W - 104, 140, { role: 'label', size: 28, color: 'soft', anchor: 'end', tracking: 0.16 });
    }
  });

  /* ---------------- helpers for this direction ---------------- */
  var N = (Fable.nightKit = {});
  N.DIM = 0.42;
  /* draw fn() as dimmed context */
  N.dim = function (S, fn, a) { S.push({ alpha: a == null ? N.DIM : a }); fn(); S.pop(); };
  /* a tight, static same-hue glow: a blurred copy of a stroke, drawn UNDER the real one. Use on ONE thing only. */
  N.glowLine = function (S, pts, color, w, a) { S.stroke(pts, { pen: 'data', color: color, w: w, tex: 'glow', alpha: a == null ? 0.35 : a, lint: false, seed: 'gl' }); };
  /* soft-edged light pool: a group whose content is only visible inside [x0,x1] (feathered) */
  N.lightOpen = function (S, x0, x1, feather) {
    var id = 'lt' + Math.round(x0) + '_' + Math.round(x1), f = feather || 30, W = S.W;
    var s0 = Math.max(0, (x0 - f) / W), s1 = x0 / W, s2 = x1 / W, s3 = Math.min(1, (x1 + f) / W);
    S.defs.insertAdjacentHTML('beforeend',
      '<linearGradient id="' + id + 'g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + W + '" y2="0">' +
      '<stop offset="' + s0 + '" stop-color="#fff" stop-opacity="0"/><stop offset="' + s1 + '" stop-color="#fff" stop-opacity="1"/>' +
      '<stop offset="' + s2 + '" stop-color="#fff" stop-opacity="1"/><stop offset="' + s3 + '" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + S.H + '"><rect x="0" y="0" width="' + W + '" height="' + S.H + '" fill="url(#' + id + 'g)"/></mask>');
    var g = S.push({});
    g.setAttribute('mask', 'url(#' + id + ')');
    return g;
  };
  N.lightClose = function (S) { S.pop(); };
})();
