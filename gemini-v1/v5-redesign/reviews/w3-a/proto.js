// W3-A Stage 1 prototype layer (NOT engine code). Three candidate V5 treatments (A / B / C) for the
// matrix, plot and table forms. Everything is drawn through the live engine (S.* + Ink.micro.* with the
// Wave 1 / Wave 2 APIs): palette tokens only, seeded (no random calls), no filters, no domain text in the
// drawers (every name / role / value comes from the demo DATA objects below, as an agent would pass them).
// Each scene is a frozen frame so A / B / C compare like for like in rose and night.
(function (global) {
  'use strict';
  const P = (global.W3A = {});
  const M = () => Ink.micro;
  const WITHIN = { x: 74, y: 74, w: 1772, h: 932 };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const fmt = (v, d) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const dark = (S) => Boolean(S.pal && S.pal.dark);

  // rounded-rect outline points (for S.crayon / S.cell / S.focusGlow)
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }
  const frame = (S) => { M().beginFrame(S, { within: WITHIN }); S.focus({ style: 'neon', dim: 0.45 }); };
  const keep = (S, fn) => S.g({ dim: false }, fn);
  // big square brackets (felt hero line, like the form) around a block
  function brackets(S, x, y, w, h, o) {
    o = o || {};
    const lip = o.lip || 22, pad = o.pad || 14;
    for (const [x0, d] of [[x - pad, 1], [x + w + pad, -1]]) {
      S.path([[x0 + d * lip, y - pad], [x0, y - pad], [x0, y + h + pad], [x0 + d * lip, y + h + pad]], { w: o.w || 'hero', c: o.c || 'ink', sharp: true });
    }
  }
  const rotLabel = (S, x, y, str, o) => S.g({ x, y, rot: -90 }, () => S.label(0, 0, str, o));

  // ======================================================================================
  // DEMO DATA (what an agent would pass; nothing below is read by the drawers as a constant)
  // ======================================================================================
  const HEAT = {
    values: [[1.00, 0.42, 0.31, -0.18], [0.42, 1.00, 0.55, 0.12], [0.31, 0.55, 1.00, -0.36], [-0.18, 0.12, -0.36, 1.00]],
    rows: { role: 'feature', names: ['age', 'bmi', 'bp', 'glu'] },
    cols: { role: 'feature', names: ['age', 'bmi', 'bp', 'glu'] },
    focus: [1, 2],          // optional focus cell (row, col); readout absent by default (no \det A)
  };
  const GRID = {
    values: [[2, -1, 0], [1, 3, 2], [0, 1, 4]],
    rows: { role: 'token', names: ['the', 'cat', 'sat'] },
    cols: { role: 'feature', names: ['f1', 'f2', 'f3'] },
    hit: [1, 2],
  };
  const MUL = {
    a: { values: [[1, 2, 0], [3, -1, 2]], name: 'A' },
    b: { values: [[2, 1], [0, 3], [1, -2]], name: 'B' },
    out: { name: 'AB' },
    focus: [0, 1],
  };
  const SCAT = {
    points: [[1.0, 1.8], [1.4, 2.4], [1.9, 2.0], [2.3, 2.9], [2.8, 2.5], [3.1, 3.5], [3.5, 3.0], [3.9, 4.1], [4.4, 3.7], [4.8, 4.7], [5.2, 4.3], [5.7, 5.4], [6.1, 4.9], [6.5, 5.9]],
    groups: [0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    xl: 'hours', yl: 'score',
  };
  const BARS = { bars: [{ name: 'mon', value: 12 }, { name: 'tue', value: 18 }, { name: 'wed', value: 9 }, { name: 'thu', value: 22 }, { name: 'fri', value: 15 }], focus: 3 };
  const PROJ = { points: [[-2.1, -1.6], [-1.4, -1.5], [-1.1, -0.4], [-0.5, -0.8], [-0.2, 0.3], [0.3, 0.1], [0.6, 1.0], [1.1, 0.6], [1.5, 1.6], [2.0, 1.4]], angle: 30 };
  const TABLE = {
    cols: [{ name: 'fruit', type: 'category' }, { name: 'kcal', type: 'number' }, { name: 'ripe', type: 'bool' }, { name: 'price', type: 'series' }],
    rows: [['apple', 52, true, [3, 4, 4, 5]], ['banana', 89, true, [5, 4, 3, 3]], ['cherry', 50, false, [2, 3, 5, 6]], ['apple', 61, true, [4, 4, 4, 4]]],
    lookup: [1, 1],
    calc: { col: 1, op: 'mean' },
  };
  P.DATA = { HEAT, GRID, MUL, SCAT, BARS, PROJ, TABLE };

  // ======================================================================================
  // GROUP 1 · matrix: heat, grid, multiply
  // ======================================================================================
  // Shared geometry for a single labelled matrix (heat / grid).
  function matGeom(D, cw, ch) {
    const m = D.values.length, n = D.values[0].length;
    const w = n * cw, h = m * ch;
    const gx = Math.round(980 - w / 2), gy = Math.round(560 - h / 2 + 30);
    const cx = (j) => gx + (j + 0.5) * cw, cy = (i) => gy + (i + 0.5) * ch;
    return { m, n, w, h, gx, gy, cw, ch, cx, cy };
  }
  const NAME_S = 38, ROLE_S = 36;

  // Axis headers in three styles. sty: 'strip' (A) | 'pill' (B) | 'tick' (C). lit = [row, col] to light.
  function axisHeaders(S, D, G, sty, lit) {
    const [li, lj] = lit || [-1, -1];
    const rn = D.rows && D.rows.names, cn = D.cols && D.cols.names;
    const rRole = D.rows && D.rows.role, cRole = D.cols && D.cols.role;
    const nameW = rn ? Math.max(...rn.map((s) => s.length)) * 0.62 * NAME_S + 24 : 0;
    if (sty === 'strip') {
      // framed column header strip (crayon c4 wash + 4B rule) + left role rail
      if (cn) {
        S.crayon(rr(G.gx - 6, G.gy - 82, G.w + 12, 64, 14), { c: 'c4', fa: 0.12, op: 0.14, seed: 11 });
        S.rect(G.gx - 6, G.gy - 82, G.w + 12, 64, { pen: '4b', w: 'guide', c: 'c4', r: 14 });
        cn.forEach((nm, j) => S.label(G.cx(j), G.gy - 50, nm, { size: NAME_S, c: j === lj ? 'c3' : 'ink', preserveCase: true, font: 'label' }));
      }
      if (cRole) {
        const kb = S.label(G.gx - 6, G.gy - 128, 'COLS', { size: 34, c: 'mute', anchor: 'start', font: 'display' });
        const rb = S.label(kb.x + kb.w + 18, G.gy - 128, cRole, { size: ROLE_S, c: 'c4', anchor: 'start', font: 'display' });
        S.arrow(rb.x + rb.w + 18, G.gy - 128, G.gx + G.w + 6, G.gy - 128, { c: 'c4', w: 'guide' });
      }
      if (rn) {
        const sx = G.gx - nameW - 22;
        S.crayon(rr(sx, G.gy - 6, nameW + 8, G.h + 12, 14), { c: 'c4', fa: 0.12, op: 0.14, seed: 12 });
        S.rect(sx, G.gy - 6, nameW + 8, G.h + 12, { pen: '4b', w: 'guide', c: 'c4', r: 14 });
        rn.forEach((nm, i) => S.label(G.gx - 30, G.cy(i), nm, { size: NAME_S, c: i === li ? 'c3' : 'ink', anchor: 'end', preserveCase: true }));
        if (rRole) {
          const rx = sx - 40;
          rotLabel(S, rx, G.gy + G.h / 2 - 40, rRole, { size: ROLE_S, c: 'c4', font: 'display' });
          rotLabel(S, rx, G.gy + G.h - 6, 'ROWS', { size: 34, c: 'mute', font: 'display', anchor: 'start' });
        }
      }
      return;
    }
    if (sty === 'pick') {
      // round-2 pick: B's plain names beside the brackets + C's role label; no COLS / ROWS keys
      if (cn) cn.forEach((nm, j) => S.label(G.cx(j), G.gy - 54, nm, { size: NAME_S, c: j === lj ? 'c3' : 'mute', preserveCase: true }));
      if (cRole) {
        const lb = S.label(G.gx + G.w / 2, G.gy - 124, cRole, { size: ROLE_S + 4, c: 'ink', font: 'display' });
        keep(S, () => M().marker(S, lb, { kind: 'underline', c: 'c4', within: WITHIN }));
      }
      if (rn) rn.forEach((nm, i) => S.label(G.gx - 34, G.cy(i), nm, { size: NAME_S, c: i === li ? 'c3' : 'mute', anchor: 'end', preserveCase: true }));
      if (rRole) {
        const rx = G.gx - nameW - 80;
        rotLabel(S, rx, G.gy + G.h / 2, rRole, { size: ROLE_S + 4, c: 'ink', font: 'display' });
        S.crayon(rr(rx + 26, G.gy + G.h / 2 - 80, 8, 160, 4), { c: 'c4', fa: 0.9, op: 0.6, mis: 0 });
      }
      return;
    }
    if (sty === 'pill') {
      // S.tag Soft Pastel role pills (rot 0) with a mute COLS / ROWS key; names plain beside the brackets
      if (cn) cn.forEach((nm, j) => S.label(G.cx(j), G.gy - 54, nm, { size: NAME_S, c: j === lj ? 'c3' : 'mute', preserveCase: true }));
      if (cRole) {
        const t = S.tag(G.gx + G.w / 2 + 60, G.gy - 128, cRole, { c: 'c4', size: ROLE_S });
        S.label(t.x - 18, G.gy - 128, 'COLS', { size: 34, c: 'mute', anchor: 'end', font: 'display' });
      }
      if (rn) rn.forEach((nm, i) => S.label(G.gx - 34, G.cy(i), nm, { size: NAME_S, c: i === li ? 'c3' : 'mute', anchor: 'end', preserveCase: true }));
      if (rRole) {
        const px = G.gx - nameW - 130;
        S.label(px, G.gy + G.h / 2 - 50, 'ROWS', { size: 34, c: 'mute', font: 'display' });
        S.tag(px, G.gy + G.h / 2 + 10, rRole, { c: 'c4', size: ROLE_S });
      }
      return;
    }
    // 'tick': crisp outside-bracket labels with 4B leader ticks and a wax role underline
    if (cn) cn.forEach((nm, j) => {
      S.line(G.cx(j), G.gy - 30, G.cx(j), G.gy - 46, { c: j === lj ? 'c3' : 'mute', w: 'mark', wobble: 0 });
      S.label(G.cx(j), G.gy - 76, nm, { size: NAME_S, c: j === lj ? 'c3' : 'ink', preserveCase: true });
    });
    if (cRole) {
      const lb = S.label(G.gx + G.w / 2, G.gy - 140, cRole, { size: ROLE_S + 4, c: 'ink', font: 'display' });
      keep(S, () => M().marker(S, lb, { kind: 'underline', c: 'c4', within: WITHIN }));
    }
    if (rn) rn.forEach((nm, i) => {
      S.line(G.gx - 30, G.cy(i), G.gx - 46, G.cy(i), { c: i === li ? 'c3' : 'mute', w: 'mark', wobble: 0 });
      S.label(G.gx - 58, G.cy(i), nm, { size: NAME_S, c: i === li ? 'c3' : 'ink', anchor: 'end', preserveCase: true });
    });
    if (rRole) {
      const rx = G.gx - nameW - 96;
      rotLabel(S, rx, G.gy + G.h / 2, rRole, { size: ROLE_S + 4, c: 'ink', font: 'display' });
      S.crayon(rr(rx + 26, G.gy + G.h / 2 - 80, 8, 160, 4), { c: 'c4', fa: 0.9, op: 0.6, mis: 0 });
    }
  }

  // ---- matrix / heat ----
  const HEAT_CELL = {
    // A · STOCK TILES: Ink.micro.cell (paper stock + crayon polarity tint + corner pip), crisp digits
    A(S, box, v, amax, on) {
      M().cell(S, box, v, { maxAbs: amax, posC: 'c1', negC: 'c2', size: 44, text: fmt(v, 2), active: on });
    },
    // B · CRAYON WASH: borderless crayon wash (tint + wax by |v|) + crisp polarity pip in the corner
    B(S, box, v, amax, on) {
      const q = clamp(Math.abs(v) / amax, 0, 1), hue = v >= 0 ? 'c1' : 'c2';
      S.crayon(rr(box.x, box.y, box.w, box.h, 12), { c: hue, fa: 0.06 + 0.26 * q, op: 0.10 + 0.40 * q, mis: 2, seed: 100 + Math.round(box.x + box.y) });
      if (Math.abs(v) > 1e-9) S.pip(box.x + 16, box.y + 16, 7, { c: hue, filled: v > 0 });
      S.label(box.x + box.w / 2, box.y + box.h / 2 + 2, fmt(v, 2), { size: 44, font: 'num', preserveCase: true, c: 'ink' });
    },
    // C · RISO PLATE: diverging wax body (S.cell, c1 / c2, strength = |v|), ink rim, digits flip to paper on
    // the deepest night bodies for contrast
    C(S, box, v, amax, on) {
      const q = clamp(Math.abs(v) / amax, 0, 1), hue = v >= 0 ? 'c1' : 'c2';
      S.cell(rr(box.x, box.y, box.w, box.h, 10), { c: hue, fillAlpha: 0.14 + 0.72 * q, lc: hue, w: 2, live: 0 });
      const tc = dark(S) && q > 0.5 ? 'paper' : 'ink';
      S.label(box.x + box.w / 2, box.y + box.h / 2 + 2, fmt(v, 2), { size: 44, font: 'num', preserveCase: true, c: tc });
    },
  };
  function heatLegend(S, key, G, amax) {
    if (key === 'A') {
      // signed legend: five stock tiles from +max to -max
      const x = G.gx + G.w + 70, w = 128, h = 68, gap = 14;
      const vals = [1, 0.5, 0, -0.5, -1].map((f) => f * amax);
      const y0 = G.gy + G.h / 2 - (vals.length * (h + gap) - gap) / 2;
      vals.forEach((v, k) => M().cell(S, { x, y: y0 + k * (h + gap), w, h }, v, { maxAbs: amax, size: 36, text: (v > 0 ? '+' : '') + fmt(v, 1) }));
    } else if (key === 'B') {
      // polarity key: a filled pip (+) and a hollow pip (-) with the washes they sit on
      const x = G.gx + G.w + 80, y = G.gy + G.h / 2;
      [[1, -60], [-1, 60]].forEach(([s, dy]) => {
        const hue = s > 0 ? 'c1' : 'c2';
        S.crayon(rr(x, y + dy - 34, 120, 68, 12), { c: hue, fa: 0.3, op: 0.5, seed: 7 + s });
        S.pip(x + 16, y + dy - 18, 7, { c: hue, filled: s > 0 });
        S.label(x + 60, y + dy, s > 0 ? '+' : '−', { size: 44, font: 'num', c: 'ink' });
      });
    } else {
      // diverging ramp under the plate: 9 wax swatches, -max .. +max end labels
      const n = 9, sw = 46, y = G.gy + G.h + 56, x0 = G.gx + G.w / 2 - (n * sw) / 2;
      for (let k = 0; k < n; k++) {
        const v = (-1 + (2 * k) / (n - 1)) * amax, q = Math.abs(v) / amax;
        S.cell(rr(x0 + k * sw + 3, y - 18, sw - 6, 36, 6), { c: v >= 0 ? 'c1' : 'c2', fillAlpha: 0.14 + 0.72 * q, lc: v >= 0 ? 'c1' : 'c2', w: 1.4, live: 0 });
      }
      S.label(x0 - 18, y, fmt(-amax, 0), { size: 36, font: 'num', anchor: 'end', c: 'mute', preserveCase: true });
      S.label(x0 + n * sw + 18, y, '+' + fmt(amax, 0), { size: 36, font: 'num', anchor: 'start', c: 'mute', preserveCase: true });
    }
  }
  P.heatScene = (key) => ({
    id: 'w3a-heat-' + key, dur: 1, seed: 41, static: true,
    draw(S) {
      frame(S);
      const D = HEAT, G = matGeom(D, 186, 122);
      const amax = Math.max(1e-9, ...D.values.flat().map(Math.abs));
      const sty = { A: 'strip', B: 'pill', C: 'tick' }[key];
      S.plotBox(250, 150, 1440, 800, { seed: 5 });
      // heat is about the whole pattern: the focus cell glows but nothing else dims
      keep(S, () => {
        axisHeaders(S, D, G, sty, D.focus);
        if (key !== 'A') brackets(S, G.gx, G.gy, G.w, G.h, { pad: 16 });
        for (let i = 0; i < G.m; i++) for (let j = 0; j < G.n; j++) {
          const on = D.focus && D.focus[0] === i && D.focus[1] === j;
          const box = { x: G.gx + j * G.cw + 6, y: G.gy + i * G.ch + 6, w: G.cw - 12, h: G.ch - 12 };
          HEAT_CELL[key](S, box, D.values[i][j], amax, on);
          if (on) S.focusGlow({ ...box, r: 12 }, { tok: 'c3', live: 1 });
        }
        heatLegend(S, key, G, amax);
      });
    },
  });

  // ---- matrix / grid (look up one entry) ----
  P.gridScene = (key) => ({
    id: 'w3a-grid-' + key, dur: 1, seed: 42, static: true,
    draw(S) {
      frame(S);
      const D = GRID, G = matGeom(D, 214, 150), [hi, hj] = D.hit;
      const sty = { A: 'strip', B: 'pill', C: 'tick' }[key];
      S.plotBox(250, 150, 1440, 800, { seed: 6 });
      keep(S, () => axisHeaders(S, D, G, sty, D.hit));
      const rowB = { x: G.gx + 4, y: G.gy + hi * G.ch + 8, w: G.w - 8, h: G.ch - 16 };
      const colB = { x: G.gx + hj * G.cw + 8, y: G.gy + 4, w: G.cw - 16, h: G.h - 8 };
      const hitB = { x: G.gx + hj * G.cw + 10, y: G.gy + hi * G.ch + 10, w: G.cw - 20, h: G.ch - 20 };
      // row / column emphasis (never a flat 0.16 band)
      keep(S, () => {
        if (key === 'A') {
          S.crayon(rr(rowB.x, rowB.y, rowB.w, rowB.h, 14), { c: 'c1', fa: 0.14, op: 0.22, seed: 21 });
          S.crayon(rr(colB.x, colB.y, colB.w, colB.h, 14), { c: 'c4', fa: 0.14, op: 0.22, seed: 22 });
          return;   // A: tiles, no brackets
        } else if (key === 'B') {
          M().marker(S, { x: rowB.x + 6, y: rowB.y + rowB.h - 22, w: rowB.w - 12, h: 6 }, { kind: 'underline', c: 'c1', within: WITHIN });
          S.rect(colB.x, colB.y, colB.w, colB.h, { pen: '4b', w: 'mark', c: 'c4', r: 16 });
        } else {
          S.cell(rr(rowB.x, rowB.y, rowB.w, rowB.h, 14), { c: 'c1', fillAlpha: 0.22, lc: 'c1', w: 2, live: 0 });
          S.cell(rr(colB.x, colB.y, colB.w, colB.h, 14), { c: 'c4', fillAlpha: 0.22, lc: 'c4', w: 2, live: 0 });
        }
        brackets(S, G.gx, G.gy, G.w, G.h, { pad: 18 });
      });
      for (let i = 0; i < G.m; i++) for (let j = 0; j < G.n; j++) {
        const v = D.values[i][j], on = i === hi || j === hj, hit = i === hi && j === hj;
        const box = { x: G.gx + j * G.cw + 14, y: G.gy + i * G.ch + 14, w: G.cw - 28, h: G.ch - 28 };
        if (hit) continue;
        const draw = () => {
          if (key === 'A') M().cell(S, box, v, { signed: false, size: 48, text: fmt(v, 0), textC: on ? 'ink' : 'mute' });
          else S.label(G.cx(j), G.cy(i), fmt(v, 0), { size: 52, font: 'num', preserveCase: true, c: on && key === 'B' ? (i === hi ? 'c1' : 'c4') : 'ink' });
        };
        on ? keep(S, draw) : draw();
      }
      // the crossing: lit (C1 ladder) and the readout pill; everything off the row / column dims to 0.45
      const v = D.values[hi][hj];
      S.g({ live: 1 }, () => {
        if (key === 'A') { M().cell(S, hitB, v, { signed: false, size: 56, text: fmt(v, 0), active: true }); S.focusGlow({ ...hitB, r: 14 }, { tok: 'c3' }); }
        else if (key === 'B') S.tag(G.cx(hj), G.cy(hi), fmt(v, 0), { c: 'c3', size: 56 });
        else S.cell(rr(hitB.x, hitB.y, hitB.w, hitB.h, 12), { c: 'c3', fillAlpha: 0.8, lc: 'c3', w: 2.4 });
      });
      if (key === 'C') keep(S, () => S.label(G.cx(hj), G.cy(hi), fmt(v, 0), { size: 56, font: 'num', c: dark(S) ? 'deep' : 'ink', preserveCase: true }));
      keep(S, () => S.tag(G.gx + G.w + 190, G.cy(hi), `a_{${hi + 1}${hj + 1}} = ${v}`, { math: true, c: 'c3', size: 48, live: 1 }));
    },
  });

  // ---- matrix / multiply ----
  P.mulScene = (key) => ({
    id: 'w3a-mul-' + key, dur: 1, seed: 43, static: true,
    draw(S) {
      frame(S);
      const A = MUL.a.values, B = MUL.b.values, [fi, fj] = MUL.focus;
      const m = A.length, n = A[0].length, bn = B[0].length;
      const C = A.map((r) => B[0].map((_, j) => r.reduce((s, a, k) => s + a * B[k][j], 0)));
      const cw = 142, ch = 118, gap = 130, opS = 68;
      const ops = [
        { M: A, rows: m, cols: n, tok: 'c1', name: MUL.a.name },
        { M: B, rows: n, cols: bn, tok: 'c4', name: MUL.b.name },
        { M: C, rows: m, cols: bn, tok: 'c3', name: MUL.out.name },
      ];
      const total = ops.reduce((s, o) => s + o.cols * cw, 0) + 2 * gap;
      let x = 960 - total / 2;
      const cy = 450;
      ops.forEach((o) => { o.x = x; o.y = cy - (o.rows * ch) / 2; o.w = o.cols * cw; o.h = o.rows * ch; x += o.w + gap; });
      S.plotBox(250, 150, 1440, 800, { seed: 7 });
      const [OA, OB, OC] = ops;
      const rowA = { x: OA.x + 4, y: OA.y + fi * ch + 8, w: OA.w - 8, h: ch - 16 };
      const colB = { x: OB.x + fj * cw + 8, y: OB.y + 4, w: cw - 16, h: OB.h - 8 };
      const outB = { x: OC.x + fj * cw + 10, y: OC.y + fi * ch + 10, w: cw - 20, h: ch - 20 };
      keep(S, () => {
        ops.forEach((o, k) => {
          if (key === 'C') S.crayon(rr(o.x - 8, o.y - 8, o.w + 16, o.h + 16, 16), { c: o.tok, fa: 0.08, op: 0.1, seed: 30 + k });
          brackets(S, o.x, o.y, o.w, o.h, { pad: 16, lip: 24 });
          // name + shape chip under each operand
          S.math(o.x + o.w / 2, cy + 230, o.name, { size: 52, c: o.tok });
          S.tag(o.x + o.w / 2, cy + 310, `${o.rows}\\times ${o.cols}`, { math: true, c: o.tok, size: 38 });
        });
        S.math(OA.x + OA.w + gap / 2, cy, '\\times', { size: opS, c: 'mute' });
        S.math(OB.x + OB.w + gap / 2, cy, '=', { size: opS, c: 'mute' });
        // row of A / column of B emphasis
        if (key === 'A') {
          S.crayon(rr(rowA.x, rowA.y, rowA.w, rowA.h, 14), { c: 'c1', fa: 0.16, op: 0.24, seed: 41 });
          S.crayon(rr(colB.x, colB.y, colB.w, colB.h, 14), { c: 'c4', fa: 0.16, op: 0.24, seed: 42 });
        } else if (key === 'B') {
          S.tagBody(rowA, { c: 'c1', padX: 4, padY: 2, r: 18 });
          S.tagBody(colB, { c: 'c4', padX: 2, padY: 4, r: 18 });
        } else {
          S.cell(rr(rowA.x, rowA.y, rowA.w, rowA.h, 14), { c: 'c1', fillAlpha: 0.28, lc: 'c1', w: 2.2, live: 0 });
          S.cell(rr(colB.x, colB.y, colB.w, colB.h, 14), { c: 'c4', fillAlpha: 0.28, lc: 'c4', w: 2.2, live: 0 });
        }
      });
      ops.forEach((o, k) => {
        for (let i = 0; i < o.rows; i++) for (let j = 0; j < o.cols; j++) {
          const v = o.M[i][j], cx = o.x + (j + 0.5) * cw, cyy = o.y + (i + 0.5) * ch;
          const inRow = k === 0 && i === fi, inCol = k === 1 && j === fj, isOut = k === 2 && i === fi && j === fj;
          if (isOut) continue;
          const draw = () => S.label(cx, cyy, fmt(v, 0), { size: 58, font: 'num', preserveCase: true, c: 'ink' });
          inRow || inCol ? keep(S, draw) : draw();
        }
      });
      // the output cell being made: lit
      const v = C[fi][fj];
      S.g({ live: 1 }, () => {
        if (key === 'B') S.tag(OC.x + (fj + 0.5) * cw, OC.y + (fi + 0.5) * ch, fmt(v, 0), { c: 'c3', size: 58 });
        else {
          if (key === 'A') M().cell(S, outB, v, { signed: false, size: 58, text: fmt(v, 0), active: true });
          else S.cell(rr(outB.x, outB.y, outB.w, outB.h, 12), { c: 'c3', fillAlpha: 0.8, lc: 'c3', w: 2.4 });
          S.focusGlow({ ...outB, r: 14 }, { tok: 'c3' });
        }
      });
      if (key === 'C') keep(S, () => S.label(outB.x + outB.w / 2, outB.y + outB.h / 2, fmt(v, 0), { size: 58, font: 'num', c: dark(S) ? 'deep' : 'ink', preserveCase: true }));
      // the dot product spelled out (computed from the operands)
      const terms = A[fi].map((a, k) => `${a < 0 ? '(' + a + ')' : a}\\cdot ${B[k][fj] < 0 ? '(' + B[k][fj] + ')' : B[k][fj]}`).join(' + ');
      keep(S, () => S.math(960, cy + 410, `${terms} = ${v}`, { size: 48, c: 'ink' }));
    },
  });
  // ---- round-2 picks (matrix) ----
  // heat: B crayon wash + brackets + polarity key, with C's role label and no COLS / ROWS keys
  P.heatPick = () => ({
    id: 'w3a-heat-pick', dur: 1, seed: 41, static: true,
    draw(S) {
      frame(S);
      const D = HEAT, G = matGeom(D, 186, 122);
      const amax = Math.max(1e-9, ...D.values.flat().map(Math.abs));
      S.plotBox(250, 150, 1440, 800, { seed: 5 });
      keep(S, () => {
        axisHeaders(S, D, G, 'pick', D.focus);
        brackets(S, G.gx, G.gy, G.w, G.h, { pad: 16 });
        for (let i = 0; i < G.m; i++) for (let j = 0; j < G.n; j++) {
          const on = D.focus && D.focus[0] === i && D.focus[1] === j;
          const box = { x: G.gx + j * G.cw + 6, y: G.gy + i * G.ch + 6, w: G.cw - 12, h: G.ch - 12 };
          HEAT_CELL.B(S, box, D.values[i][j], amax, on);
          if (on) S.focusGlow({ ...box, r: 12 }, { tok: 'c3', live: 1 });
        }
        heatLegend(S, 'B', G, amax);
      });
    },
  });
  // grid: A stock tiles inside B brackets, C role labels, B 4B column frame, B lit pill crossing (no row underline)
  P.gridPick = () => ({
    id: 'w3a-grid-pick', dur: 1, seed: 42, static: true,
    draw(S) {
      frame(S);
      const D = GRID, G = matGeom(D, 214, 150), [hi, hj] = D.hit;
      S.plotBox(250, 150, 1440, 800, { seed: 6 });
      keep(S, () => axisHeaders(S, D, G, 'pick', D.hit));
      const colB = { x: G.gx + hj * G.cw + 8, y: G.gy + 4, w: G.cw - 16, h: G.h - 8 };
      keep(S, () => {
        S.rect(colB.x, colB.y, colB.w, colB.h, { pen: '4b', w: 'mark', c: 'c4', r: 16 });
        brackets(S, G.gx, G.gy, G.w, G.h, { pad: 18 });
      });
      for (let i = 0; i < G.m; i++) for (let j = 0; j < G.n; j++) {
        if (i === hi && j === hj) continue;
        const v = D.values[i][j], on = i === hi || j === hj;
        const box = { x: G.gx + j * G.cw + 14, y: G.gy + i * G.ch + 14, w: G.cw - 28, h: G.ch - 28 };
        const draw = () => M().cell(S, box, v, { signed: false, size: 48, text: fmt(v, 0) });
        on ? keep(S, draw) : draw();
      }
      const v = D.values[hi][hj];
      S.g({ live: 1 }, () => S.tag(G.cx(hj), G.cy(hi), fmt(v, 0), { c: 'c3', size: 56 }));
      keep(S, () => S.tag(G.gx + G.w + 190, G.cy(hi), `a_{${hi + 1}${hj + 1}} = ${v}`, { math: true, c: 'c3', size: 48, live: 1 }));
    },
  });

  // ======================================================================================
  // GROUP 2 · plot: scatter (glow + fade, zero rings), bar, projections
  // ======================================================================================
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  function ticks(lo, hi) {   // same 1-2-5 rule as forms/plot.js
    if (hi - lo < 1e-9) return { vals: [lo], dec: decOf([lo]) };
    for (let e = Math.floor(Math.log10(hi - lo)) - 1; ; e++) {
      for (const m of [1, 2, 5]) {
        const s = m * Math.pow(10, e), a = Math.ceil(lo / s - 1e-9), b = Math.floor(hi / s + 1e-9);
        if (b - a + 1 <= 3) { const vals = []; for (let k = a; k <= b; k++) vals.push(+(k * s).toFixed(10)); return { vals, dec: Math.max(0, -Math.floor(Math.log10(s) + 1e-9)) }; }
      }
    }
  }
  const PLOT_BOX = [250, 150, 1440, 800];
  function axes(S, a, px, py, xr, yr, xl, yl) {
    S.line(a.x, a.y + a.h, a.x + a.w, a.y + a.h, { w: 'mark', axis: true });
    S.line(a.x, a.y + a.h, a.x, a.y, { w: 'mark', axis: true });
    const xt = ticks(...xr), yt = ticks(...yr);
    xt.vals.forEach((v) => { S.line(px(v), a.y + a.h - 10, px(v), a.y + a.h + 10, { w: 'guide' }); S.label(px(v), a.y + a.h + 44, fmt(v, xt.dec), { size: 38, font: 'num', c: 'mute', preserveCase: true }); });
    yt.vals.forEach((v) => { S.line(a.x - 10, py(v), a.x + 10, py(v), { w: 'guide' }); S.label(a.x - 24, py(v), fmt(v, yt.dec), { size: 38, font: 'num', c: 'mute', anchor: 'end', preserveCase: true }); });
    if (xl) S.label(a.x + a.w, a.y + a.h + 96, xl, { size: 40, anchor: 'end', preserveCase: true });
    if (yl) S.label(a.x - 8, a.y - 44, yl, { size: 40, anchor: 'start', preserveCase: true });
  }
  function blob(S, x, y, r, c, seed, o) {
    const pts = Ink.riso && Ink.riso.blobPts ? Ink.riso.blobPts(x, y, r, seed, 9) : rr(x - r, y - r, 2 * r, 2 * r, r);
    S.cell(pts, { c, fillAlpha: 0.85, lc: c, w: 2, ...(o || {}) });
  }

  P.scatterScene = (key) => ({
    id: 'w3a-scatter-' + key, dur: 1, seed: 51, static: true,
    draw(S) {
      frame(S);
      const D = SCAT, pts = D.points, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), mx = mean(xs), my = mean(ys);
      let sxx = 0, syy = 0, sxy = 0;
      pts.forEach((p) => { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); });
      const r = sxy / Math.sqrt(sxx * syy), slope = sxy / sxx, b0 = my - slope * mx, f = (x) => b0 + slope * x;
      const xr = [Math.min(...xs), Math.max(...xs)], yr = [Math.min(...ys), Math.max(...ys)];
      S.plotBox(...PLOT_BOX, { seed: 8 });
      const a = { x: 450, y: 230, w: 960, h: 580 };
      const k = 0.9 * Math.min(a.w / (xr[1] - xr[0]), a.h / (yr[1] - yr[0]));
      const px = (v) => a.x + a.w / 2 + (v - (xr[0] + xr[1]) / 2) * k, py = (v) => a.y + a.h / 2 - (v - (yr[0] + yr[1]) / 2) * k;
      axes(S, a, px, py, xr, yr, D.xl, D.yl);
      const hue = (i) => (D.groups[i] === 0 ? 'c1' : 'c2');
      const line = [[px(xr[0]), py(f(xr[0]))], [px(xr[1]), py(f(xr[1]))]];
      if (key === 'A') {
        // A · LIT TREND: riso pips dim to 0.45, the trend line + r pill glow
        pts.forEach((p, i) => S.pip(px(p[0]), py(p[1]), 17, { c: hue(i), seed: 60 + i }));
        S.g({ live: 1 }, () => S.line(...line[0], ...line[1], { c: 'c3', w: 'hero' }));
        S.tag(1560, 300, `r = ${r.toFixed(2)}`, { math: true, c: 'c3', size: 46, live: 1 });
      } else if (key === 'B') {
        // B · LIT TREND + RESIDUAL BAND: organic blobs, dashed residual drops (dim), crayon +-1 sd band on the trend
        const res = pts.map((p) => p[1] - f(p[0])), sd = Math.sqrt(mean(res.map((v) => v * v)));
        pts.forEach((p, i) => S.line(px(p[0]), py(p[1]), px(p[0]), py(f(p[0])), { c: 'mute', w: 'guide', dash: true }));
        pts.forEach((p, i) => blob(S, px(p[0]), py(p[1]), 17, hue(i), 70 + i));
        keep(S, () => S.crayon([[px(xr[0]), py(f(xr[0]) + sd)], [px(xr[1]), py(f(xr[1]) + sd)], [px(xr[1]), py(f(xr[1]) - sd)], [px(xr[0]), py(f(xr[0]) - sd)]], { c: 'c3', fa: 0.14, op: 0.2, seed: 5 }));
        S.g({ live: 1 }, () => S.line(...line[0], ...line[1], { c: 'c3', w: 'hero' }));
        S.tag(1560, 300, `r = ${r.toFixed(2)}`, { math: true, c: 'c3', size: 46, live: 1 });
      } else {
        // C · LIT GROUP (build-up step on one group): its pips glow, the other group dims, axis rug ticks lit
        const lit = 1;
        pts.forEach((p, i) => {
          if (D.groups[i] === lit) return;
          S.pip(px(p[0]), py(p[1]), 17, { c: hue(i), filled: false, seed: 80 + i });
        });
        S.g({ live: 1 }, () => pts.forEach((p, i) => { if (D.groups[i] === lit) S.pip(px(p[0]), py(p[1]), 18, { c: hue(i), seed: 80 + i }); }));
        keep(S, () => pts.forEach((p, i) => {
          if (D.groups[i] !== lit) return;
          S.line(px(p[0]), a.y + a.h - 4, px(p[0]), a.y + a.h - 26, { c: hue(i), w: 'mark', wobble: 0 });
          S.line(a.x + 4, py(p[1]), a.x + 26, py(p[1]), { c: hue(i), w: 'mark', wobble: 0 });
        }));
      }
    },
  });

  P.barScene = (key) => ({
    id: 'w3a-bar-' + key, dur: 1, seed: 52, static: true,
    draw(S) {
      frame(S);
      const D = BARS, n = D.bars.length, max = Math.max(...D.bars.map((b) => b.value)), dec = decOf(D.bars.map((b) => b.value));
      S.plotBox(...PLOT_BOX, { seed: 9 });
      if (key === 'B') {
        // B · CRAYON COLUMNS: 4B-pencilled crayon columns on a 4B baseline, value above, name below
        const base = 790, top = 300, x0 = 480, slot = 960 / n, bw = slot * 0.56;
        S.line(x0 - 30, base, x0 + n * slot + 10, base, { w: 'mark', axis: true });
        S.line(x0 - 30, base, x0 - 30, top - 40, { w: 'mark', axis: true });
        D.bars.forEach((b, i) => {
          const cx = x0 + (i + 0.5) * slot, h = (base - top) * b.value / max, on = i === D.focus;
          S.g({ live: on ? 1 : undefined }, () => {
            S.rect(cx - bw / 2, base - h, bw, h, { pen: '4b', fill: 'crayon', c: 'ink', fc: on ? 'c3' : 'c1', w: 'mark', r: 6 });
            S.label(cx, base - h - 40, fmt(b.value, dec), { size: 44, font: 'num', preserveCase: true, c: on ? 'c3' : 'ink' });
          });
          S.label(cx, base + 46, b.name, { size: 40, preserveCase: true, c: on ? 'c3' : 'ink', live: on ? 1 : undefined });
        });
        return;
      }
      const top = 230, rowH = 128, nameX = 590, x0 = 620, W = 820;
      S.line(x0, top - 10, x0, top + n * rowH + 6, { w: 'mark', axis: true });
      S.line(x0, top + n * rowH + 6, x0 + W, top + n * rowH + 6, { w: 'mark', axis: true });
      D.bars.forEach((b, i) => {
        const cy = top + (i + 0.5) * rowH, on = i === D.focus, h = 58, fr = b.value / max;
        S.label(nameX, cy, b.name, { size: 42, anchor: 'end', preserveCase: true, c: on ? 'c3' : 'ink', live: on ? 1 : undefined });
        if (key === 'A') {
          // A · WAX ROWS: W1 S.bar wax bodies sized by value, value at the bar end
          S.bar(x0 + 4, cy - h / 2, (W - 120) * fr, h, 1, { c: on ? 'c3' : 'c1', ticks: false, live: on ? 1 : undefined });
          S.label(x0 + 4 + (W - 120) * fr + 22, cy, fmt(b.value, dec), { size: 44, font: 'num', anchor: 'start', preserveCase: true, c: on ? 'c3' : 'ink', live: on ? 1 : undefined });
        } else {
          // C · GAUGE TRACKS: full-width gauge (mute remainder) with a Soft Pastel value chip past the end
          S.bar(x0 + 4, cy - h / 2, W - 150, h, fr, { c: on ? 'c3' : 'c4', ticks: false, live: on ? 1 : undefined });
          S.tag(x0 + W - 52, cy, fmt(b.value, dec), { c: on ? 'c3' : 'c4', size: 40, live: on ? 1 : undefined });
        }
      });
      // scale under the rows (A) / none (C has the gauge)
      if (key === 'A') ticks(0, max).vals.forEach((v) => {
        const x = x0 + 4 + (W - 120) * v / max;
        S.line(x, top + n * rowH + 6, x, top + n * rowH + 20, { w: 'guide' });
        S.label(x, top + n * rowH + 50, fmt(v, 0), { size: 38, font: 'num', c: 'mute', preserveCase: true });
      });
    },
  });

  P.projScene = (key) => ({
    id: 'w3a-proj-' + key, dur: 1, seed: 53, static: true,
    draw(S) {
      frame(S);
      const D = PROJ, pts = D.points, mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
      const th = (D.angle * Math.PI) / 180, u = [Math.cos(th), Math.sin(th)];
      const proj = pts.map((p) => (p[0] - mx) * u[0] + (p[1] - my) * u[1]);
      const variance = mean(proj.map((v) => v * v)), sd = Math.sqrt(variance);
      S.plotBox(...PLOT_BOX, { seed: 10 });
      const cx = 880, cy = key === 'C' ? 450 : 550, k = key === 'C' ? 130 : key === 'A' ? 150 : 185;   // A: the lit band's glow area must stay < 0.12 of the stage
      const P2 = (p) => [cx + (p[0] - mx) * k, cy - (p[1] - my) * k], U = (t) => [cx + u[0] * t, cy - u[1] * t];
      const half = key === 'C' ? 470 : key === 'A' ? 540 : 600, feet = proj.map((v) => U(v * k));
      const nrm = [-u[1], -u[0]];   // screen normal pointing up-left of the axis
      // drops (dashed, quiet) and the cloud
      pts.forEach((p, i) => S.line(...P2(p), ...feet[i], { c: 'mute', w: 'guide', dash: true }));
      const axisLit = key === 'B';
      S.g({ live: axisLit ? 1 : undefined }, () => S.line(...U(-half), ...U(half), { c: 'c4', w: 'hero' }));
      pts.forEach((p, i) => (key === 'B' ? blob(S, ...P2(p), 16, 'c1', 90 + i) : S.pip(...P2(p), 16, { c: 'c1', seed: 90 + i })));
      // clean angle chip at the axis' upper end, pushed off the line along its normal
      const tip = U(half - 40);
      keep(S, () => S.tag(tip[0] + nrm[0] * 70, tip[1] + nrm[1] * 70, `\\theta = ${D.angle}^\\circ`, { math: true, c: 'c4', size: 40 }));
      const band = (t0, t1, w) => { const a0 = U(t0), a1 = U(t1); const o = [-nrm[0] * w, -nrm[1] * w]; return [[a0[0] + o[0], a0[1] + o[1]], [a1[0] + o[0], a1[1] + o[1]], [a1[0] - o[0], a1[1] - o[1]], [a0[0] - o[0], a0[1] - o[1]]]; };
      if (key === 'A') {
        // A · LIT SPREAD: a crayon spread band (+-sd along the axis) glows, feet pips on top
        const bp = band(-sd * k, sd * k, 20);
        S.g({ live: 1 }, () => { S.crayon(bp, { c: 'c3', fa: 0.5, op: 0.6, seed: 12 }); S.focusGlow(bp, { tok: 'c3', fill: true }); });
        keep(S, () => feet.forEach((q, i) => S.pip(q[0], q[1], 10, { c: 'c3', seed: 110 + i })));
        S.tag(1530, 280, `\\sigma^2 = ${variance.toFixed(2)}`, { math: true, c: 'c3', size: 46, live: 1 });
      } else if (key === 'B') {
        // B · LIT AXIS: the axis glows; the spread is a W1 dimension line offset below the axis
        feet.forEach((q, i) => S.pip(q[0], q[1], 10, { c: 'c3', seed: 110 + i }));
        const o = 70, a0 = U(-sd * k), a1 = U(sd * k);
        keep(S, () => M().dimLine(S, a0[0] - nrm[0] * o, a0[1] - nrm[1] * o, a1[0] - nrm[0] * o, a1[1] - nrm[1] * o, { c: 'c3' }));
        S.tag(1530, 280, `\\sigma^2 = ${variance.toFixed(2)}`, { math: true, c: 'c4', size: 46, live: 1 });
      } else {
        // C · RUG RULER: the feet are laid onto a flat ruler under the plot; the ruler (rug + spread band) is lit
        feet.forEach((q, i) => S.pip(q[0], q[1], 9, { c: 'c3', seed: 110 + i }));
        const ry = 860, rx0 = 560, rx1 = 1360, rmid = (rx0 + rx1) / 2, rk = (rx1 - rx0) / 2 / Math.max(...proj.map(Math.abs));
        S.line(rx0 - 20, ry, rx1 + 20, ry, { w: 'mark' });
        S.line(rmid, ry - 14, rmid, ry + 14, { w: 'guide' });
        S.g({ live: 1 }, () => {
          const bp = rr(rmid - sd * rk, ry - 22, 2 * sd * rk, 44, 18);
          S.crayon(bp, { c: 'c3', fa: 0.4, op: 0.55, seed: 13 });
          S.focusGlow({ x: rmid - sd * rk, y: ry - 22, w: 2 * sd * rk, h: 44, r: 18 }, { tok: 'c3' });
        });
        keep(S, () => proj.forEach((v, i) => S.pip(rmid + v * rk, ry, 10, { c: 'c3', seed: 130 + i })));
        S.tag(1530, 280, `\\sigma^2 = ${variance.toFixed(2)}`, { math: true, c: 'c3', size: 46, live: 1 });
      }
    },
  });

  // ======================================================================================
  // GROUP 3 · table: typed, lookup, calc
  // ======================================================================================
  const OP_TEX = { sum: '\\Sigma', mean: '\\bar{x}', max: '\\max', min: '\\min' };
  function tableModel(D) {
    const cols = D.cols.map((c, j) => {
      const g = { type: c.type, name: c.name };
      if (c.type === 'number') { const vs = D.rows.map((r) => r[j]); g.dec = decOf(vs); g.max = Math.max(1e-9, ...vs.map(Math.abs)); }
      if (c.type === 'category') { g.cat = {}; D.rows.forEach((r) => { if (!(r[j] in g.cat)) g.cat[r[j]] = Object.keys(g.cat).length; }); }
      if (c.type === 'series') { const all = D.rows.flatMap((r) => r[j]); g.lo = Math.min(...all); g.hi = Math.max(...all); }
      return g;
    });
    return { cols };
  }
  const TW = { category: 380, number: 390, bool: 220, series: 420 };
  function tableGeom(D, extraBottom) {
    const colW = D.cols.map((c) => TW[c.type]), W = colW.reduce((s, v) => s + v, 0);
    const headH = 100, rowH = 130, n = D.rows.length, H = headH + rowH * n;
    const x0 = Math.round(960 - W / 2), y0 = Math.round(540 - (H + extraBottom) / 2) + 10;
    const xs = []; colW.reduce((acc, w, j) => { xs[j] = acc; return acc + w; }, x0);
    return { colW, W, headH, rowH, n, H, x0, y0, xs, yRow: (i) => y0 + headH + rowH * (i + 0.5) };
  }
  const CAT = ['cat1', 'cat2', 'cat3', 'cat4'];
  // one typed cell. sty: 'A' | 'B' | 'C'. o: { c (number hue), lit, a }
  function tCell(S, sty, g, v, x, y, w, h, o) {
    o = o || {};
    const pad = 26;
    if (g.type === 'category') {
      const tok = CAT[g.cat[v] % 4];
      if (sty === 'B') S.tag(x + pad + v.length * 11 + 22, y, v, { c: tok, size: 38, preserveCase: true });
      else if (sty === 'C') { blob(S, x + pad + 14, y, 15, tok, 200 + g.cat[v]); S.label(x + pad + 42, y, v, { size: 40, anchor: 'start', preserveCase: true }); }
      else { S.pip(x + pad + 14, y, 14, { c: tok, seed: 200 + g.cat[v] }); S.label(x + pad + 42, y, v, { size: 40, anchor: 'start', preserveCase: true }); }
    } else if (g.type === 'number') {
      const fr = Math.abs(v) / g.max, c = o.c || 'c1';
      if (sty === 'B') {
        S.label(x + w - pad, y, fmt(v, g.dec), { size: 46, font: 'num', anchor: 'end', preserveCase: true, c: o.lit ? 'c3' : 'ink' });
        S.bar(x + pad, y - 12, (w - pad * 2) * 0.42, 24, fr, { c, ticks: false });
      } else {
        S.label(x + pad, y - 20, fmt(v, g.dec), { size: 46, font: 'num', anchor: 'start', preserveCase: true, c: o.lit ? 'c3' : 'ink' });
        // A: wax bar sized by value (no track) · C: full-width gauge with the mute remainder
        if (sty === 'C') S.bar(x + pad, y + 22, w - pad * 2, 18, fr, { c, ticks: false });
        else S.bar(x + pad, y + 22, Math.max(8, (w - pad * 2) * fr), 18, 1, { c, ticks: false });
      }
    } else if (g.type === 'bool') {
      const cx = x + w / 2, r = 22;
      if (v) S.path([[cx - r, y], [cx - r * 0.25, y + r * 0.7], [cx + r, y - r * 0.85]], { c: 'c3', w: 'hero' });
      else { S.line(cx - r * 0.7, y - r * 0.7, cx + r * 0.7, y + r * 0.7, { c: 'mute', w: 'mark' }); S.line(cx - r * 0.7, y + r * 0.7, cx + r * 0.7, y - r * 0.7, { c: 'mute', w: 'mark' }); }
    } else {
      const sw = w - pad * 2 - 30, span = Math.max(1e-9, g.hi - g.lo), SPH = h * 0.5;
      const pts = v.map((u, i) => [x + pad + (sw * i) / (v.length - 1), y + SPH / 2 - ((u - g.lo) / span) * SPH]);
      const dl = v[v.length - 1] - v[0], hue = o.lit ? 'c3' : dl > 0 ? 'c4' : dl < 0 ? 'c2' : 'mute';
      if (sty !== 'B' && Math.abs(dl) > 1e-9) S.crayon(pts.concat([[pts[pts.length - 1][0], y + SPH / 2], [pts[0][0], y + SPH / 2]]), { c: hue, fa: 0.2, op: 0.3, seed: 300 + Math.round(y) });
      S.path(pts, { c: hue, w: 'mark' });
      S.pip(pts[0][0], pts[0][1], 7, { c: hue, filled: false });
      S.pip(pts[pts.length - 1][0], pts[pts.length - 1][1], 8, { c: hue });
    }
  }
  function tableBase(S, key, D, T) {
    if (key === 'A') {
      // A · TAB-ROW LEDGER: W1 S.table rules + cat tab accents on its own ground
      S.table({ x: T.x0, y: T.y0, rows: 1 + T.n, cols: D.cols.length, colW: T.colW, rowH: T.rowH, header: true, rowTok: false, seed: 77 });
    } else {
      S.plotBox(T.x0 - 10, T.y0 - 6, T.W + 20, T.H + 16, { seed: 78 });
      if (key === 'B') {
        S.rect(T.x0 + 8, T.y0 + T.headH - 10, T.W - 16, 4, { pen: '4b', w: 'mark', c: 'ink' });
        for (let i = 1; i < T.n; i++) S.line(T.x0 + 16, T.y0 + T.headH + T.rowH * i, T.x0 + T.W - 16, T.y0 + T.headH + T.rowH * i, { c: 'mute', w: 'guide', a: 0.6 });
      } else {
        for (let i = 0; i < T.n; i += 2) S.crayon(rr(T.x0 + 6, T.y0 + T.headH + T.rowH * i + 6, T.W - 12, T.rowH - 12, 14), { c: 'c4', fa: 0.06, op: 0.06, seed: 400 + i });
        S.line(T.x0 + 12, T.y0 + T.headH - 8, T.x0 + T.W - 12, T.y0 + T.headH - 8, { w: 'mark' });
      }
    }
  }
  function header(S, key, D, T, litCol) {
    D.cols.forEach((c, j) => {
      const x = T.xs[j] + 26, y = T.y0 + (key === 'A' ? T.rowH / 2 : T.headH / 2 - 4), on = j === litCol;
      if (on && key === 'B') S.tag(x + c.name.length * 13 + 24, y, c.name, { c: 'c3', size: 44, live: 1 });
      else S.label(x, y, c.name, { size: 44, font: 'display', anchor: 'start', c: on && key === 'A' ? 'c3' : 'ink', live: on ? 1 : undefined });
    });
  }
  P.tableScene = (key, variant, opts) => ({
    id: `w3a-table-${variant}-${key}`, dur: 1, seed: 61, static: true,
    draw(S) {
      frame(S);
      const D = TABLE, G = tableModel(D);
      const calc = variant === 'calc', look = variant === 'lookup', light = Boolean(opts && opts.light);
      const T = tableGeom(D, calc ? 120 : 0);
      if (key === 'A') { T.headH = T.rowH; T.H = T.rowH * (T.n + 1); T.yRow = (i) => T.y0 + T.rowH * (i + 1.5); }
      tableBase(S, key, D, T);
      const [hi, hj] = look ? D.lookup : calc ? [null, D.calc.col] : [null, null];
      // column / row emphasis under the cells
      const colBox = hj != null ? { x: T.xs[hj] + 8, y: T.y0 + 8, w: T.colW[hj] - 16, h: T.H - 16 } : null;
      const rowBox = hi != null ? { x: T.x0 + 8, y: T.yRow(hi) - T.rowH / 2 + 8, w: T.W - 16, h: T.rowH - 16 } : null;
      keep(S, () => {
        if (key === 'A') {
          if (colBox) S.crayon(rr(colBox.x, colBox.y, colBox.w, colBox.h, 16), { c: 'c3', fa: light ? 0.05 : 0.12, op: light ? 0.07 : 0.18, seed: 501 });
          if (rowBox) S.crayon(rr(rowBox.x, rowBox.y, rowBox.w, rowBox.h, 16), { c: 'c3', fa: 0.12, op: 0.18, seed: 502 });
        } else if (key === 'B') {
          if (rowBox) S.rect(rowBox.x, rowBox.y, rowBox.w, rowBox.h, { pen: '4b', w: 'mark', c: 'c3', r: 16 });
          if (colBox && calc) S.rect(colBox.x, colBox.y + T.headH - 8, colBox.w, colBox.h - T.headH + 8, { pen: '4b', w: 'mark', c: 'c3', r: 16 });
        } else {
          if (rowBox) S.cell(rr(rowBox.x, rowBox.y, rowBox.w, rowBox.h, 16), { c: 'c1', fillAlpha: 0.16, lc: 'c1', w: 2, live: 0 });
          if (colBox) S.cell(rr(colBox.x, colBox.y, colBox.w, colBox.h, 16), { c: 'c4', fillAlpha: 0.16, lc: 'c4', w: 2, live: 0 });
        }
      });
      keep(S, () => header(S, key, D, T, hj));
      D.rows.forEach((r, i) => {
        r.forEach((v, j) => {
          const g = G.cols[j], isHit = look && i === hi && j === hj, onLine = (hi === i || hj === j);
          const y = T.yRow(i), x = T.xs[j], w = T.colW[j];
          if (isHit) {
            const box = { x: x + 14, y: y - T.rowH / 2 + 14, w: w - 28, h: T.rowH - 28 };
            S.g({ live: 1 }, () => {
              if (key === 'A') S.tag(x + w / 2, y, fmt(v, g.dec), { c: 'c3', size: 54 });
              else if (key === 'B') { M().cell(S, box, v, { signed: false, size: 54, text: fmt(v, g.dec), active: true }); S.focusGlow({ ...box, r: 14 }, { tok: 'c3' }); }
              else S.cell(rr(box.x, box.y, box.w, box.h, 14), { c: 'c3', fillAlpha: 0.8, lc: 'c3', w: 2.4 });
            });
            if (key === 'C') keep(S, () => S.label(x + w / 2, y, fmt(v, g.dec), { size: 54, font: 'num', c: dark(S) ? 'deep' : 'ink', preserveCase: true }));
            return;
          }
          const draw = () => tCell(S, key, g, v, x, y, w, T.rowH, { c: calc && j === hj ? (light ? 'c1' : 'c3') : 'c1', lit: false });
          (look && onLine) || (calc && j === hj) || (!look && !calc) ? keep(S, draw) : draw();
        });
      });
      if (!calc) return;
      // calc result: computed from the column, shown by each option's emphasis
      const vs = D.rows.map((r) => r[hj]), g = G.cols[hj], op = D.calc.op;
      const val = op === 'sum' ? vs.reduce((s, v) => s + v, 0) : op === 'mean' ? mean(vs) : op === 'max' ? Math.max(...vs) : Math.min(...vs);
      const dec = op === 'mean' ? Math.min(2, g.dec + 1) : g.dec;
      const cx = T.xs[hj] + T.colW[hj] / 2, yb = T.y0 + T.H;
      if (key === 'A') {
        // ledger double rule + lit result pill under the column
        keep(S, () => { S.line(T.xs[hj] + 20, yb + 18, T.xs[hj] + T.colW[hj] - 20, yb + 18, { w: 'mark' }); S.line(T.xs[hj] + 20, yb + 28, T.xs[hj] + T.colW[hj] - 20, yb + 28, { w: 'mark' }); });
        S.tag(cx, yb + 88, `${OP_TEX[op]} = ${val.toFixed(dec)}`, { math: true, c: 'c3', size: 48, live: 1 });
      } else if (key === 'B') {
        keep(S, () => S.brace(T.xs[hj] + 24, T.xs[hj] + T.colW[hj] - 24, yb + 18, { pen: '4b', c: 'c3' }));
        S.tag(cx, yb + 98, `${OP_TEX[op]} = ${val.toFixed(dec)}`, { math: true, c: 'c3', size: 48, live: 1 });
      } else {
        // mean line through the gauges (the gauges are drawn 0..max): a lit c3 marker at val / max
        if (op === 'mean' || op === 'max' || op === 'min') {
          const gx = T.xs[hj] + 26 + (T.colW[hj] - 52) * Math.abs(val) / g.max;
          S.g({ live: 1 }, () => S.line(gx, T.y0 + T.headH + 10, gx, yb + 30, { c: 'c3', w: 'mark', dash: true }));
          S.tag(gx, yb + 88, `${OP_TEX[op]} = ${val.toFixed(dec)}`, { math: true, c: 'c3', size: 48, live: 1 });
        } else S.tag(cx, yb + 88, `${OP_TEX[op]} = ${val.toFixed(dec)}`, { math: true, c: 'c3', size: 48, live: 1 });
      }
    },
  });
  // ---- round-2 lookup redo ----
  // Base = typed A ledger (S.table rules, pip chips, wax bars). One glowing thing only: the crossing tile.
  // No pastel chip pills, no c3 frames, no lit header pill. Off-line cells take the standard 0.45 dim.
  // R1 QUIET PENCIL: mute 4B pencil frame round the row + ink header with a c4 wax underline.
  // R2 SOFT RAILS: faint c4 crayon wash on the row and on the column (same hue, very light), no frames.
  // R3 EDGE NOTCHES: nothing across the table; a c4 wax notch at the row's left edge and under the column header.
  P.lookupR = (key) => ({
    id: 'w3a-lookup-' + key, dur: 1, seed: 62, static: true,
    draw(S) {
      frame(S);
      const D = TABLE, G = tableModel(D), [hi, hj] = D.lookup;
      const T = tableGeom(D, 0);
      T.headH = T.rowH; T.H = T.rowH * (T.n + 1); T.yRow = (i) => T.y0 + T.rowH * (i + 1.5);
      tableBase(S, 'A', D, T);
      const rowBox = { x: T.x0 + 8, y: T.yRow(hi) - T.rowH / 2 + 6, w: T.W - 16, h: T.rowH - 12 };
      const colBox = { x: T.xs[hj] + 8, y: T.y0 + 8, w: T.colW[hj] - 16, h: T.H - 16 };
      keep(S, () => {
        if (key === 'R1') S.rect(rowBox.x, rowBox.y, rowBox.w, rowBox.h, { pen: '4b', w: 'guide', c: 'mute', r: 14 });
        if (key === 'R2') {
          S.crayon(rr(rowBox.x, rowBox.y, rowBox.w, rowBox.h, 14), { c: 'c4', fa: 0.07, op: 0.08, seed: 611 });
          S.crayon(rr(colBox.x, colBox.y, colBox.w, colBox.h, 14), { c: 'c4', fa: 0.07, op: 0.08, seed: 612 });
        }
        if (key === 'R3') {
          S.crayon(rr(T.x0 + 4, rowBox.y + 14, 10, rowBox.h - 28, 4), { c: 'c4', fa: 0.9, op: 0.6, mis: 0 });
        }
        // header: plain ink names; the looked-up column gets a c4 wax underline (R1, R3) or nothing extra (R2)
        D.cols.forEach((c, j) => {
          const lb = S.label(T.xs[j] + 26, T.y0 + T.rowH / 2, c.name, { size: 44, font: 'display', anchor: 'start', c: 'ink' });
          if (j === hj && key !== 'R2') M().marker(S, lb, { kind: 'underline', c: 'c4', within: WITHIN });
        });
      });
      D.rows.forEach((r, i) => r.forEach((v, j) => {
        const g = G.cols[j], y = T.yRow(i), x = T.xs[j], w = T.colW[j];
        if (i === hi && j === hj) {
          const box = { x: x + 18, y: y - T.rowH / 2 + 18, w: w - 36, h: T.rowH - 36 };
          keep(S, () => M().cell(S, box, v, { signed: false, size: 52, text: fmt(v, g.dec), borderC: 'c3' }));
          S.focusGlow({ ...box, r: 14 }, { tok: 'c3', live: 1 });
          return;
        }
        const draw = () => tCell(S, 'A', g, v, x, y, w, T.rowH, { c: 'c1' });
        i === hi || j === hj ? keep(S, draw) : draw();
      }));
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
