(function (global) {
  'use strict';
  // Review sheet: four ways to mark the object in focus (W 2x3), with x faded beside it as the out-of-focus object.
  const Ink = global.Ink;
  const W = [[0.8, -1.0, 0.4], [-0.6, 1.2, -0.5]];
  const X = [[0.9], [0.2], [0.6]];
  const fmt = (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);

  function grid(S, cx, cy, vals, cw, ch, c, a) {
    const rows = vals.length, cols = vals[0].length;
    const w = cols * cw, h = rows * ch, x0 = cx - w / 2, y0 = cy - h / 2;
    S.g({ a }, () => {
      for (let r = 1; r < rows; r++) S.line(x0 + 6, y0 + r * ch, x0 + w - 6, y0 + r * ch, { c: 'mute', w: 2, a: 0.55, off: false });
      for (let k = 1; k < cols; k++) S.line(x0 + k * cw, y0 + 6, x0 + k * cw, y0 + h - 6, { c: 'mute', w: 2, a: 0.55, off: false });
      vals.forEach((row, r) => row.forEach((v, k) => S.label(x0 + (k + 0.5) * cw, y0 + (r + 0.5) * ch + 15, fmt(v), { size: 44, font: 'num', c: 'ink' })));
      const lip = 16, bx0 = x0 - 10, bx1 = x0 + w + 10, by0 = y0 - 6, by1 = y0 + h + 6;
      [[bx0, 1], [bx1, -1]].forEach(([bx, s]) => {
        S.line(bx, by0, bx, by1, { c, w: 'mark', off: false });
        S.line(bx, by0, bx + s * lip, by0, { c, w: 'mark', off: false });
        S.line(bx, by1, bx + s * lip, by1, { c, w: 'mark', off: false });
      });
    });
    return { x0: x0 - 10, x1: x0 + w + 10, y0: y0 - 6, y1: y0 + h + 6, cx, cy, w, h };
  }
  const ellipse = (cx, cy, rx, ry, n = 56) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

  // Focus marks (drawn BEHIND or AROUND the object).
  const MARKS = {
    ticks(S, b) { // current v6: plate-style double corner ticks
      const L = 40, g = 14, r2 = Math.SQRT1_2;
      const X0 = b.x0 - 60, X1 = b.x1 + 40, Y0 = b.y0 - 120, Y1 = b.y1 + 40;
      [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]].forEach(([x, y, sx, sy]) => {
        [0, 1].forEach((k) => {
          const cx = x + k * g * sx * r2, cy = y + k * g * sy * r2, px = sx * r2 * L / 2, py = -sy * r2 * L / 2;
          S.line(cx - px, cy - py, cx + px, cy + py, { c: 'mute', w: 3, off: false });
        });
      });
    },
    dimHalo(S, b) { // the removed ellipse halo, much dimmer: faint tint, sparse dots, tight to the object
      const pts = ellipse(b.cx - 28, b.cy - 40, b.w * 0.5 + 140, b.h * 0.5 + 112);
      S.path(pts, { closed: true, c: 'c4', fc: 'c4', fill: 'shade', shadeFlat: 0.07, w: 0, off: false, a: 0.3 });
    },
    paperLift(S, b) { // a sheet lighter than the paper, hairline edge
      S.rect(b.x0 - 118, b.y0 - 115, b.x1 - b.x0 + 178, b.y1 - b.y0 + 160, { r: 14, c: 'mute', fc: S.data('#FCF8EF'), fill: 'solid', w: 1.5, off: false, a: 0.95 });
    },
    sheetShadow(S, b) { // the lighter sheet with an offset halftone edge (riso offset print)
      const x = b.x0 - 118, y = b.y0 - 115, w = b.x1 - b.x0 + 178, h = b.y1 - b.y0 + 160;
      S.rect(x + 16, y + 16, w, h, { r: 14, c: 'c4', fc: 'c4', fill: 'dots2', w: 0, off: false, a: 0.55 });
      S.rect(x, y, w, h, { r: 14, c: 'mute', fc: S.data('#FCF8EF'), fill: 'solid', w: 1.5, off: false, a: 1 });
    },
  };

  function panel(S, ox, oy, title, mark) {
    S.label(ox + 110, oy + 104, title, { size: 34, c: 'c3', anchor: 'start' });
    const cy = oy + 320;
    const bW = { x0: ox + 340 - 166, x1: ox + 340 + 166, y0: cy - 66, y1: cy + 66, cx: ox + 340, cy, w: 332, h: 132 };
    MARKS[mark](S, bW);
    grid(S, ox + 340, cy, W, 104, 60, 'c4', 1);
    S.math(bW.x0 - 50, cy, '\\cd{W}', { size: 76 });
    S.label(bW.cx, bW.y0 - 68, 'WEIGHTS', { size: 40, c: 'ink' });
    S.math(bW.cx, bW.y0 - 28, '\\mu{2\\times 3}', { size: 40 });
    // out of focus neighbour, faded
    S.g({ a: 0.3 }, () => {
      const gX = grid(S, ox + 760, cy, X, 104, 60, 'c1', 1);
      S.math(gX.x0 - 44, cy, '\\ca{x}', { size: 76 });
      S.label(gX.cx, gX.y0 - 68, 'INPUT', { size: 40, c: 'ink' });
      S.math(gX.cx, gX.y0 - 28, '\\mu{3\\times 1}', { size: 40 });
    });
  }

  Ink.scene({
    id: 'focus-options', dur: 1, seed: 3, layout: 'wide', title: null,
    draw(S) {
      S.line(960, 70, 960, 1010, { c: 'mute', w: 2, dash: true, a: 0.5, off: false });
      S.line(70, 540, 1850, 540, { c: 'mute', w: 2, dash: true, a: 0.5, off: false });
      panel(S, 0, 0, '1  CORNER TICKS (NOW)', 'ticks');
      panel(S, 960, 0, '2  OLD HALO, MUCH DIMMER', 'dimHalo');
      panel(S, 0, 540, '3  LIGHT SHEET', 'paperLift');
      panel(S, 960, 540, '4  LIGHT SHEET + DOT EDGE', 'sheetShadow');
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
