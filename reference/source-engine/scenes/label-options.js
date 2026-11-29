(function (global) {
  'use strict';
  // Review sheet: four ways to show an object's name and shape (W 2x3 and x 3x1 in one row).
  const Ink = global.Ink;
  const W = [[0.8, -1.0, 0.4], [-0.6, 1.2, -0.5]];
  const X = [[0.9], [0.2], [0.6]];
  const fmt = (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);

  function grid(S, cx, cy, vals, cw, ch, c) {
    const rows = vals.length, cols = vals[0].length;
    const w = cols * cw, h = rows * ch, x0 = cx - w / 2, y0 = cy - h / 2;
    for (let r = 1; r < rows; r++) S.line(x0 + 6, y0 + r * ch, x0 + w - 6, y0 + r * ch, { c: 'mute', w: 2, a: 0.55, off: false });
    for (let k = 1; k < cols; k++) S.line(x0 + k * cw, y0 + 6, x0 + k * cw, y0 + h - 6, { c: 'mute', w: 2, a: 0.55, off: false });
    vals.forEach((row, r) => row.forEach((v, k) => S.label(x0 + (k + 0.5) * cw, y0 + (r + 0.5) * ch + 15, fmt(v), { size: 44, font: 'num', c: 'ink' })));
    const lip = 16, bx0 = x0 - 8, bx1 = x0 + w + 8, by0 = y0 - 6, by1 = y0 + h + 6;
    [[bx0, 1], [bx1, -1]].forEach(([bx, s]) => {
      S.line(bx, by0, bx, by1, { c, w: 'mark', off: false });
      S.line(bx, by0, bx + s * lip, by0, { c, w: 'mark', off: false });
      S.line(bx, by1, bx + s * lip, by1, { c, w: 'mark', off: false });
    });
    return { x0: bx0, x1: bx1, y0: by0, y1: by1, w, h, cx };
  }

  function nameW(str, size) { return str.length * size * 0.66; }

  function objects(S, ox, oy) {
    const cy = oy + 330;
    const gW = grid(S, ox + 330, cy, W, 104, 60, 'c4');
    const gX = grid(S, ox + 720, cy, X, 104, 60, 'c1');
    S.math(gW.x0 - 52, cy, '\\cd{W}', { size: 76 });
    S.math(gX.x0 - 44, cy, '\\ca{x}', { size: 76 });
    return { gW, gX, top: Math.min(gW.y0, gX.y0), cy };
  }

  // A: name, shape stacked under it (plain muted math, no chip).
  function optA(S, o) {
    [[o.gW, 'WEIGHTS', '2\\times 3'], [o.gX, 'INPUT', '3\\times 1']].forEach(([g, nm, sh]) => {
      S.label(g.cx, o.top - 72, nm, { size: 40, c: 'ink' });
      S.math(g.cx, o.top - 30, `\\mu{${sh}}`, { size: 40 });
    });
  }
  // B: one line, name then shape after a clear gap and a middle dot.
  function optB(S, o) {
    [[o.gW, 'WEIGHTS', '2\\times 3', 'c4'], [o.gX, 'INPUT', '3\\times 1', 'c1']].forEach(([g, nm, sh]) => {
      const nw = nameW(nm, 38) * 0.86, sw = 92, gap = 44, tot = nw + gap + sw, x0 = g.cx - tot / 2;
      S.label(x0 + nw / 2, o.top - 30, nm, { size: 38, c: 'ink' });
      S.dot(x0 + nw + gap / 2, o.top - 44, 5, { c: 'mute' });
      S.math(x0 + nw + gap + sw / 2, o.top - 40, `\\mu{${sh}}`, { size: 40 });
    });
  }
  // C: name on top; the shape is measured on the object with dimension lines (cols above, rows at the side).
  function optC(S, o) {
    [[o.gW, 'WEIGHTS', 3, 2], [o.gX, 'INPUT', 1, 3]].forEach(([g, nm, cols, rows]) => {
      S.label(g.cx, o.top - 76, nm, { size: 40, c: 'ink' });
      const yT = g.y0 - 26, xa = g.x0 + 10, xb = g.x1 - 10;
      S.line(xa, yT, g.cx - 22, yT, { c: 'mute', w: 2, off: false });
      S.line(g.cx + 22, yT, xb, yT, { c: 'mute', w: 2, off: false });
      S.line(xa, yT - 9, xa, yT + 9, { c: 'mute', w: 2, off: false });
      S.line(xb, yT - 9, xb, yT + 9, { c: 'mute', w: 2, off: false });
      S.math(g.cx, yT, `\\mu{${cols}}`, { size: 36 });
      const xR = g.x1 + 30, ya = g.y0 + 8, yb = g.y1 - 8, ym = (g.y0 + g.y1) / 2;
      S.line(xR, ya, xR, ym - 22, { c: 'mute', w: 2, off: false });
      S.line(xR, ym + 22, xR, yb, { c: 'mute', w: 2, off: false });
      S.line(xR - 9, ya, xR + 9, ya, { c: 'mute', w: 2, off: false });
      S.line(xR - 9, yb, xR + 9, yb, { c: 'mute', w: 2, off: false });
      S.math(xR, ym, `\\mu{${rows}}`, { size: 36 });
    });
  }
  // D: name with the shape in an outlined stamp (no fill), clear gap between.
  function optD(S, o) {
    [[o.gW, 'WEIGHTS', '2\\times 3', 'c4'], [o.gX, 'INPUT', '3\\times 1', 'c1']].forEach(([g, nm, sh, c]) => {
      const nw = nameW(nm, 38) * 0.86, sw = 104, gap = 22, tot = nw + gap + sw, x0 = g.cx - tot / 2, y = o.top - 44;
      S.label(x0 + nw / 2, y + 1, nm, { size: 38, c: 'ink' });
      S.rect(x0 + nw + gap, y - 28, sw, 56, { c, w: 2.5, r: 8 });
      S.math(x0 + nw + gap + sw / 2, y, sh, { size: 38 });
    });
  }

  Ink.scene({
    id: 'label-options', dur: 1, seed: 3, layout: 'wide', title: null,
    draw(S) {
      S.line(960, 70, 960, 1010, { c: 'mute', w: 2, dash: true, a: 0.5, off: false });
      S.line(70, 540, 1850, 540, { c: 'mute', w: 2, dash: true, a: 0.5, off: false });
      const Q = [[0, 0, 'A  NAME OVER SHAPE', optA], [960, 0, 'B  ONE LINE', optB],
        [0, 540, 'C  DIMENSION LINES', optC], [960, 540, 'D  OUTLINE STAMP', optD]];
      Q.forEach(([ox, oy, title, fn]) => {
        S.label(ox + 110, oy + 104, title, { size: 34, c: 'c3', anchor: 'start' });
        fn(S, objects(S, ox, oy));
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
