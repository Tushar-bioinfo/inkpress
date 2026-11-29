/* A · PLATE REBORN — the original riso plate, drawn crisp.
   Dark indigo key line, hot pink + violet inks that overprint (multiply), halftone means "amount". */
Fable.theme({
  id: 'plate', name: 'Plate Reborn', kind: 'light',
  paper: {
    color: '#F3EADB', tooth: { freq: 0.75, depth: 0.6 },
    blotch: [{ color: '#F7B9D0', alpha: 0.15, freq: 0.0032, gain: 5, bias: -2.3, seed: 4 }, { color: '#CDB9F2', alpha: 0.13, freq: 0.0028, gain: 5, bias: -2.4, seed: 19 }],
    dots: { color: '#F2A9C4', pitch: 24, r: 2.6, angle: 18, alpha: 0.34 }
  },
  ink: { ink: '#241547', soft: '#5A4A88', faint: '#B7A8CE', paper: '#F3EADB', a1: '#F0468F', a2: '#6A4BA8', a3: '#B58CF0', a4: '#E2D2FB', a1t: '#C2187E', math: '#241547' },
  fonts: {
    display: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.06, size: 64 },
    label: { family: "'Space Mono'", weight: 700, caps: true, tracking: 0.05, size: 34 },
    body: { family: "'Space Grotesk'", weight: 600, size: 32 },
    num: { family: "'Big Shoulders Display'", weight: 900, size: 160 },
    mono: { family: "'JetBrains Mono'", weight: 600, size: 34 },
    hand: { family: "'Shantell Sans'", weight: 600, size: 34 },
    math: { size: 56, bold: true }
  },
  blend: 'multiply',
  pens: {
    outline: { w: 5, amp: 1.2, freq: 1.0, tex: 'ink', ribbon: true, pressure: 0.22, taper: 0.25, over: 14 },
    data: { w: 7, amp: 0.5, freq: 0.8, tex: 'ink', ribbon: true, pressure: 0.15, taper: 0.3 },
    guide: { w: 2.6, amp: 0.6, tex: 'rough' },
    hair: { w: 1.6, amp: 0.4 },
    hand: { w: 3.4, amp: 1.6, freq: 1.4, tex: 'pencil', ribbon: true, pressure: 0.4, taper: 0.7 },
    accent: { w: 9, amp: 1.0, tex: 'crayon', ribbon: true, pressure: 0.3, taper: 0.4 }
  },
  fills: {
    body: function (c) { return { kind: 'flat', color: c || 'a1', off: [6, 6], tex: 'riso' }; },
    tint: function (c) { return { kind: 'halftone', color: c || 'a1', pitch: 11, r: 3.1, angle: 24 }; },
    shade: function (c) { return { kind: 'halftone', color: c || 'a2', pitch: 10, r: 4.6, angle: 24, ramp: { dir: 0, from: 0.25, to: 1 } }; },
    crayon: function (c) { return { kind: 'crayon', color: c || 'a1', tex: 'crayon', gap: 8 }; },
    absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 12, lw: 2, angle: -40 }; }
  },
  shadow: { off: [9, 9], fill: { kind: 'flat', color: 'a4', tex: 'riso' } },
  bases: { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'ink' },
  /* the plate: key-line frame, lilac inner line, corner ticks, registration marks, title block, footer strip */
  furniture: function (S, m) {
    var W = S.W, H = S.H, a = 40, b = 54;
    S.rect(a, a, W - 2 * a, H - 2 * a - 22, { pen: 'outline', w: 5.5, sharp: true, cross: 7, lint: false, seed: 'fr1' });
    S.rect(b, b, W - 2 * b, H - 2 * b - 22, { pen: 'guide', color: 'faint', sharp: true, cross: 0, lint: false, seed: 'fr2' });
    [[b, b, 1, 1], [W - b, b, -1, 1], [b, H - b - 22, 1, -1], [W - b, H - b - 22, -1, -1]].forEach(function (c, i) {
      for (var k = 0; k < 2; k++) S.line(c[0] + c[2] * (12 + k * 12), c[1] + c[3] * 46, c[0] + c[2] * 46, c[1] + c[3] * (12 + k * 12), { pen: 'guide', color: 'ink', w: 3, lint: false, seed: 'ct' + i + k });
    });
    [[20, 22], [20, H - 34]].forEach(function (p, i) {
      S.circle(p[0], p[1], 9, { pen: 'hair', color: 'ink', w: 2, lint: false, seed: 'rg' + i });
      S.line(p[0] - 15, p[1], p[0] + 15, p[1], { pen: 'hair', color: 'ink', w: 2, lint: false }); S.line(p[0], p[1] - 15, p[0], p[1] + 15, { pen: 'hair', color: 'ink', w: 2, lint: false });
    });
    if (m.title) S.text(m.title, 104, 136, { role: 'display', size: m.titleSize || 58, color: 'ink' });
    if (m.sub) S.text(m.sub, 106, 186, { role: 'label', size: 28, color: 'a2' });
    if (m.title) S.line(104, 216, W - 104, 216, { pen: 'guide', color: 'ink', dash: [16, 11], lint: false, seed: 'tr' });
    S.text((m.foot || 'fable') + '  //  plate reborn  //  0' + (m.n || 1), W / 2, H - 22, { role: 'label', size: 22, color: 'a2', anchor: 'middle', tracking: 0.22, lint: false });
  }
});
