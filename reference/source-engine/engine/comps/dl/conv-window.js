(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const MINUS = '−';

  const GRIDS = {
    digit7: [
      [0, 1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 1, 1, 0],
      [0, 0, 0, 1, 1, 0, 0],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0],
      [0, 1, 1, 0, 0, 0, 0],
    ],
    digit5: [
      [0, 1, 1, 1, 1, 1, 0],
      [0, 1, 0, 0, 0, 0, 0],
      [0, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 1, 0],
      [0, 1, 0, 0, 0, 1, 0],
      [0, 0, 1, 1, 1, 0, 0],
    ],
  };

  const KERNELS = {
    sobelX: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
    sobelY: [
      [-1, -2, -1],
      [0, 0, 0],
      [1, 2, 1],
    ],
    laplace: [
      [0, -1, 0],
      [-1, 4, -1],
      [0, -1, 0],
    ],
  };

  function validateGrid(g, name, minSize) {
    if (!Array.isArray(g) || g.length < minSize) {
      throw new Error(`convWindow: ${name} grid must have at least ${minSize} rows`);
    }
    const cols = Array.isArray(g[0]) ? g[0].length : 0;
    if (cols < minSize) {
      throw new Error(`convWindow: ${name} grid must have at least ${minSize} cols`);
    }
    for (let r = 0; r < g.length; r++) {
      if (!Array.isArray(g[r]) || g[r].length !== cols) {
        throw new Error(`convWindow: ragged ${name} grid at row ${r}`);
      }
      for (let c = 0; c < cols; c++) {
        if (!Number.isFinite(Number(g[r][c]))) {
          throw new Error(`convWindow: non-numeric entry in ${name} at (${r},${c})`);
        }
      }
    }
    return g;
  }

  function resolveGrid(img) {
    if (Array.isArray(img)) return validateGrid(img, 'image', 3);
    const g = GRIDS[img];
    if (img != null && typeof img !== 'string') throw new Error('convWindow: invalid image');
    return g || GRIDS.digit7;
  }

  function resolveKernel(kern) {
    if (Array.isArray(kern)) return validateGrid(kern, 'kernel', 3);
    return KERNELS[kern] || KERNELS.sobelX;
  }

  const isIntVal = (v) => Math.abs(v - Math.round(v)) < 1e-6;
  const has = (S, k) => Boolean(S && typeof S[k] === 'function');
  const keep = (S, fn) => S.g({ dim: false }, fn);
  const glow = (S, live, fn) => S.g({ live }, fn);
  const REG = { wobble: 0, off: false, reg: true };
  const SOFT = 0.35;
  const DEFAULT_LABELS = { input: 'INPUT', patch: 'PATCH', kernel: 'KERNEL', products: 'PATCH × KERNEL', map: 'FEATURE MAP', sum: '\\Sigma' };
  const PROTO = { ics: 58, kcs: 76, mcs: 68 };   // locked R2 option B cell sizes (px at a 1600 x 820 box)

  function computeConv(p) {
    const I = resolveGrid(p.image);
    const K = resolveKernel(p.kernel);
    const rows = I.length;
    const cols = I[0].length;
    const kh = K.length;
    const kw = K[0].length;
    const outRows = Math.max(1, rows - kh + 1);
    const outCols = Math.max(1, cols - kw + 1);
    const total = outRows * outCols;
    const rawAt = p.at != null ? Number(p.at) : 2;
    const idx = clamp(Math.round(rawAt), 0, total - 1);
    const wr = Math.floor(idx / outCols);
    const wc = idx % outCols;

    const map = [];
    let maxAbs = 1e-6;
    for (let r = 0; r < outRows; r++) {
      const row = [];
      for (let c = 0; c < outCols; c++) {
        let s = 0;
        for (let a = 0; a < kh; a++) for (let b = 0; b < kw; b++) s += Number(I[r + a][c + b]) * Number(K[a][b]);
        row.push(s);
        if (Math.abs(s) > maxAbs) maxAbs = Math.abs(s);
      }
      map.push(row);
    }
    const patch = [];
    const products = [];
    let sum = 0;
    for (let a = 0; a < kh; a++) {
      const pRow = [];
      const prRow = [];
      for (let b = 0; b < kw; b++) {
        const iv = Number(I[wr + a][wc + b]);
        const prod = iv * Number(K[a][b]);
        pRow.push(iv);
        prRow.push(prod);
        sum += prod;
      }
      patch.push(pRow);
      products.push(prRow);
    }
    let maxIn = 1;
    for (const r of I) for (const v of r) maxIn = Math.max(maxIn, Math.abs(Number(v)));
    const kMax = Math.max(1, ...K.flat().map((v) => Math.abs(Number(v))));
    const pMax = Math.max(0.5, ...products.flat().map(Math.abs));
    const isIntK = K.every((r) => r.every((v) => isIntVal(Number(v))));
    const isIntGrid = I.every((r) => r.every((v) => isIntVal(Number(v)))) && isIntK;
    return {
      I, K, rows, cols, kh, kw, outRows, outCols, total, at: idx, wr, wc,
      patch, products, sum, y: sum, map, maxAbs, maxIn, kMax, pMax,
      filledCount: p.showAllMap ? total : idx + 1, isIntGrid, isIntK,
    };
  }

  function signedStr(v, asInt) {
    if (asInt) {
      const r = Math.round(v);
      return r > 0 ? `+${r}` : r < 0 ? `${MINUS}${Math.abs(r)}` : '0';
    }
    if (Math.abs(v) < 0.05) return '0';
    return (v > 0 ? '+' : MINUS) + Math.abs(v).toFixed(1);
  }
  const texSigned = (v, asInt) => signedStr(v, asInt).replace(MINUS, '-');

  // Text width estimates (layout only; the stage measures the real glyphs).
  const textW = (str, size) => Math.max(size * 0.85, String(str).length * size * 0.6);
  const texW = (tex, size) => Math.max(size * 0.8, String(tex).replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}\\]/g, '').length * size * 0.58 + size * 0.2);
  function digitsFit(strRows, cs, size) {
    if (cs - 10 < size * 0.94 + 4) return false;
    return strRows.every((row) => row.every((s) => textW(s, size) * 0.78 + 8 <= cs - 10));
  }

  function resolveLabels(p) {
    const L = Object.assign({}, DEFAULT_LABELS, p.labels && typeof p.labels === 'object' ? p.labels : {});
    if (!(p.labels && p.labels.input) && p.inputLabel) L.input = p.inputLabel;
    return L;
  }
  function resolveShow(p, lod) {
    const list = Array.isArray(p.parts) ? p.parts : (typeof p.parts === 'string' ? p.parts.split(/[\s,]+/).filter(Boolean) : ['input', 'kernel', 'products', 'map']);
    const sh = {
      input: list.includes('input') || list.includes('patch'),
      kernel: list.includes('kernel'),
      products: list.includes('products') && p.showProducts !== false,
      map: list.includes('map'),
    };
    if (lod === 's') { sh.kernel = false; sh.products = false; }
    if (lod === 'm') sh.products = false;
    if (!sh.input && !sh.kernel && !sh.products && !sh.map) { sh.input = true; sh.map = true; }
    return sh;
  }

  /** Pure layout of every card (shared by draw() and Ink.comp.convWindowLayout for camera targets). */
  // l tries the Σ chip right of the brace and under the middle cards, and keeps the larger cells (the side chip
  // wins ties up to 15 %): a narrow l box then keeps readable kernel digits instead of shrinking every card.
  function layoutConv(box, lod, m, p) {
    const fit = (sideChip) => {
      const g = layoutCore(box, lod, m, p, sideChip, 0, 0);
      if (lod === 's') return g;
      // Card titles wider than their card hang into the gaps; widen a gap that is too narrow for the overhang
      // so no link or neighbour title runs through the letters (display face ~0.72 em per letter, spaced).
      const over = (b, str) => (b && str ? Math.max(0, (String(str).length * g.titleF * 0.72 - b.w) / 2) : 0);
      const mid = g.BK || g.BP;
      const midOver = Math.max(lod === 'l' ? over(g.BK, g.L.kernel) : 0, over(g.BP, g.L.products));
      const needL = g.BI && mid ? over(g.BI, g.L.input) + midOver + 24 - (mid.x - g.BI.x - g.BI.w) : 0;
      const needR = mid && g.BM ? midOver + over(g.BM, g.L.map) + 24 - (g.BM.x - mid.x - mid.w) : 0;
      const out = needL > 0 || needR > 0 ? layoutCore(box, lod, m, p, sideChip, Math.max(0, needL), Math.max(0, needR)) : g;
      const midO = out.BK || out.BP;
      if (midO && out.BM) {
        // The Σ link turns up/down halfway between the middle card's title overhang and the map title's.
        const oM = Math.max(lod === 'l' ? over(out.BK, out.L.kernel) : 0, over(out.BP, out.L.products));
        out.legX = (midO.x + midO.w + oM + out.BM.x - over(out.BM, out.L.map)) / 2;
      }
      return out;
    };
    if (lod !== 'l') return fit(false);
    const side = fit(true), under = fit(false);
    return under.k > side.k * 1.15 ? under : side;
  }
  function layoutCore(box, lod, m, p, sideChip, extraL, extraR) {
    const L = resolveLabels(p || {});
    const sh = resolveShow(p || {}, lod);
    const big = lod === 'l';
    const u = clamp(Math.min(box.w / 1600, box.h / 820), lod === 's' ? 0.1 : 0.3, 1.2);
    const ft = (v) => Math.max(34, Math.round(v * clamp(u, 0.75, 1.15)));
    const g = { lod, sh, L, u };
    g.titleF = ft(38);
    g.tagF = ft(38);
    g.chipF = big ? ft(50) : 34;
    g.pad = lod === 's' ? Math.max(4, Math.round(box.w * 0.025)) : Math.max(14, Math.round(26 * u));
    const text = lod !== 's';
    const titleH = text ? Math.round(g.titleF * 1.4 + 10) : 0;
    const tagH = big && sh.input ? Math.round(g.tagF * 1.5 + 30) : 0;
    const mid = sh.kernel || sh.products;
    g.sumTex = `${L.sum}=${texSigned(m.sum, m.isIntGrid)}`;
    g.chipW = text ? Math.round(texW(g.sumTex, g.chipF) + 52) : 0;
    g.chipH = Math.round(g.chipF * 1.25 + 20);
    const gapL = sh.input && mid ? (lod === 's' ? box.w * 0.06 : Math.max(lod === 'm' ? 50 : 110, Math.round(170 * u))) + (extraL || 0) : 0;
    const chipSide = big && mid && sideChip;   // Σ chip right of the brace (wide l); under the middle cards otherwise
    let gapR = 0;
    if (sh.map && (mid || sh.input)) {
      gapR = lod === 's' ? box.w * 0.08 : chipSide ? Math.max(Math.round(330 * u), g.chipW + Math.round(150 * u) + 30) : Math.max(56, Math.round(130 * u));
      gapR += extraR || 0;
    }
    const nCards = (sh.input ? 1 : 0) + (mid ? 1 : 0) + (sh.map ? 1 : 0);
    const unitW = (sh.input ? m.cols * PROTO.ics : 0) + (mid ? m.kw * PROTO.kcs : 0) + (sh.map ? m.outCols * PROTO.mcs : 0);
    const availW = box.w - gapL - gapR - nCards * 2 * g.pad - (lod === 's' ? 4 : 20);
    const vGap = sh.kernel && sh.products ? Math.round(g.titleF * 1.4 + 40 * u + 16) : 0;
    const nMid = (sh.kernel ? 1 : 0) + (sh.products ? 1 : 0);
    const availH = box.h - titleH - (lod === 's' ? 4 : 16);
    const mChipH = !chipSide && mid && text ? g.chipH + 18 : 0;
    const cands = [1.25, availW / Math.max(1, unitW)];
    if (sh.input) cands.push((availH - tagH - 2 * g.pad) / (m.rows * PROTO.ics));
    if (mid) cands.push((availH - mChipH - vGap - nMid * 2 * g.pad) / (nMid * m.kh * PROTO.kcs));
    if (sh.map) cands.push((availH - 2 * g.pad) / (m.outRows * PROTO.mcs));
    const k = Math.max(0.05, Math.min(...cands));
    g.k = k;
    g.ics = PROTO.ics * k; g.kcs = PROTO.kcs * k; g.mcs = PROTO.mcs * k;
    const IW = m.cols * g.ics, IH = m.rows * g.ics, KW = m.kw * g.kcs, KH = m.kh * g.kcs, MW = m.outCols * g.mcs, MH = m.outRows * g.mcs;
    const total = (sh.input ? IW + 2 * g.pad : 0) + (mid ? KW + 2 * g.pad : 0) + (sh.map ? MW + 2 * g.pad : 0) + gapL + gapR;
    let x = box.x + (box.w - total) / 2;
    const top = box.y + titleH;
    const cy = top + availH / 2;
    if (sh.input) {
      const ch = IH + 2 * g.pad;
      g.BI = { x, y: cy - (ch + tagH) / 2, w: IW + 2 * g.pad, h: ch };
      x += g.BI.w + gapL;
    }
    if (mid) {
      const cw = KW + 2 * g.pad, ch = KH + 2 * g.pad;
      const colH = nMid * ch + vGap + mChipH;
      let y = cy - colH / 2;
      if (sh.kernel) { g.BK = { x, y, w: cw, h: ch }; y += ch + vGap; }
      if (sh.products) g.BP = { x, y, w: cw, h: ch };
      x += cw + gapR;
    } else if (sh.input && sh.map) {
      x += gapR - gapL;
    }
    if (sh.map) g.BM = { x, y: cy - (MH + 2 * g.pad) / 2, w: MW + 2 * g.pad, h: MH + 2 * g.pad };

    // grids sit inside the cards
    if (g.BI) {
      g.gI = { x: g.BI.x + g.pad, y: g.BI.y + g.pad };
      g.win = { x: g.gI.x + m.wc * g.ics, y: g.gI.y + m.wr * g.ics, w: m.kw * g.ics, h: m.kh * g.ics };
      g.tagY = g.BI.y + g.BI.h + tagH / 2 + 4;
    }
    if (g.BK) g.gK = { x: g.BK.x + g.pad, y: g.BK.y + g.pad };
    if (g.BP) g.gP = { x: g.BP.x + g.pad, y: g.BP.y + g.pad };
    if (g.BM) {
      g.gM = { x: g.BM.x + g.pad, y: g.BM.y + g.pad };
      g.cell = { x: g.gM.x + m.wc * g.mcs, y: g.gM.y + m.wr * g.mcs, w: g.mcs, h: g.mcs };
    }
    // Σ: brace on the right edge of the products (or kernel) card, chip right of it (l); chip under kernel (m)
    const src = g.BP || g.BK;
    if (src && text) {
      if (chipSide) {
        g.braceX = src.x + src.w + Math.round(18 * u + 4);
        g.braceDepth = Math.max(14, Math.round(22 * u));
        g.chipCx = g.braceX + g.braceDepth + Math.round(16 * u + 8) + g.chipW / 2;
        g.chipCy = src.y + src.h / 2;
      } else {
        g.chipCx = src.x + src.w / 2;
        g.chipCy = src.y + src.h + 18 + g.chipH / 2;
      }
      g.sumBox = { x: g.chipCx - g.chipW / 2, y: g.chipCy - g.chipH / 2, w: g.chipW, h: g.chipH };
    }
    return g;
  }

  function partsOf(g, lod) {
    const parts = {};
    if (g.BI) {
      parts.input = { x: g.BI.x, y: g.BI.y, w: g.BI.w, h: g.BI.h };
      parts.window = Object.assign({}, g.win);
    }
    if (g.BM) {
      parts.map = { x: g.BM.x, y: g.BM.y, w: g.BM.w, h: g.BM.h };
      parts['map.cell'] = Object.assign({}, g.cell);
    }
    if (lod !== 's') {
      const kb = g.BK || g.BP;
      if (kb) {
        parts.kernel = { x: kb.x, y: kb.y, w: kb.w, h: kb.h };
        parts.products = g.BP ? { x: g.BP.x, y: g.BP.y, w: g.BP.w, h: g.BP.h } : parts.kernel;
      }
      if (g.sumBox) parts.sum = Object.assign({}, g.sumBox);
    }
    return parts;
  }

  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -90); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180);
    return out;
  }

  Ink.comp.define('convWindow', {
    domain: 'dl',
    tags: ['convolution', 'filter', 'kernel', 'edge', 'sobel'],
    summary: 'Sliding convolution window: titled INPUT, KERNEL, PATCH x KERNEL and FEATURE MAP cards, a sum chip and gutter links to the lit map cell.',
    driverParam: 'at',
    params: {
      at: 'int',
      showAllMap: 'bool',
      showProducts: 'bool',
      inputLabel: 'string',
      labels: 'object',
      parts: 'object',
      image: 'any',
      kernel: 'any',
      dim: 'object',
    },
    defaults: {
      image: 'digit7',
      kernel: 'sobelX',
      at: 2,
      showAllMap: false,
      showProducts: true,
      inputLabel: 'INPUT',
      labels: null,
      parts: ['input', 'kernel', 'products', 'map'],
      dim: null,
    },
    states: {
      start: { at: 0, showAllMap: false },
      mid: { at: 2, showAllMap: false },
      sweep: { at: 12, showAllMap: false },
      done: { at: 24, showAllMap: true },
    },
    minBox: { s: { w: 160, h: 90 }, m: { w: 420, h: 240 }, l: { w: 900, h: 500 } },
    parts: ['input', 'window', 'kernel', 'products', 'sum', 'map', 'map.cell'],
    recompute(p) {
      return computeConv(p);
    },
    draw(S, box, p, ctx) {
      const m = computeConv(p);
      const lod = ctx.lod;
      const text = !ctx.mute && lod !== 's';
      const M = Ink.micro;
      const colPos = ctx.palette.subject;
      const colNeg = ctx.palette.opposer;
      const colAns = ctx.palette.answer;
      const colPix = ctx.palette.control;
      const g = layoutConv(box, lod, m, p);
      const L = g.L;
      const parts = partsOf(g, lod);
      const readouts = { sum: m.sum, y: m.sum, at: m.at, wr: m.wr, wc: m.wc, map: m.map, maxAbs: m.maxAbs };

      // Per-group focus alpha, e.g. dim: { input: 0.22, map: 0.22 }.
      const dim = p.dim && typeof p.dim === 'object' ? p.dim : null;
      const ga = (key) => (dim && dim[key] != null && Number.isFinite(Number(dim[key])) ? clamp(Number(dim[key]), 0, 1) : 1);
      const grp = (alpha, fn) => {
        if (alpha <= 0.002) return;
        if (alpha >= 0.999) fn();
        else S.g({ a: alpha }, fn);
      };
      const ground = (b, seed) => {
        if (has(S, 'plotBox')) S.plotBox(b.x, b.y, b.w, b.h, { seed });
        else M.withReg(S, () => S.rect(b.x, b.y, b.w, b.h, Object.assign({ c: 'mute', fill: null, w: M.w(S, 'guide') }, REG)));
      };
      const body = (b, c, fa) => {
        const pts = rr(b.x, b.y, b.w, b.h, Math.min(8, b.w * 0.2));
        if (has(S, 'cell')) S.cell(pts, { c, fillAlpha: fa, lc: c, w: 1.4, live: 0 });
        else M.withReg(S, () => S.poly(pts, Object.assign({ c, fc: c, fill: 'solid', fillAlpha: fa, w: M.w(S, 'hair'), sharp: true }, REG)));
      };
      const hairGrid = (x, y, rows, cols, cs, a) => keep(S, () => M.withReg(S, () => {
        for (let r = 1; r < rows; r++) S.line(x, y + r * cs, x + cols * cs, y + r * cs, Object.assign({ c: 'mute', w: M.w(S, 'hair'), a, noCut: true }, REG));
        for (let c = 1; c < cols; c++) S.line(x + c * cs, y, x + c * cs, y + rows * cs, Object.assign({ c: 'mute', w: M.w(S, 'hair'), a, noCut: true }, REG));
      }));
      const litFrame = (b) => glow(S, 1, () => S.rect(b.x, b.y, b.w, b.h, { pen: '4b', w: M.w(S, lod === 's' ? 'guide' : 'mark'), c: colAns, r: Math.min(10, b.w * 0.15), fill: null, wobble: 0, off: false }));
      const title = (b, str) => {
        if (!text || !b || !str) return;
        keep(S, () => S.label(b.x + b.w / 2, b.y - g.titleF * 0.7 - 6, str, { size: g.titleF, font: 'display', c: 'ink' }));
      };
      // Soft Pastel chip (lighter pill, soft 0.35 glow on V4 stages; plain S.tag on bare recorders).
      const chip = (x, y, str, o) => {
        if (!has(S, 'tagBody')) return S.tag(x, y, str, { math: o.math, c: colAns, size: o.size, live: o.live });
        const b = S.tag(x, y, str, { math: o.math, c: colAns, size: o.size, a: 0 });
        if (b && b.w > 0) {
          S.tagBody({ x: b.x + 24, y: b.y + 10, w: b.w - 48, h: b.h - 20 }, { c: colAns, a: ctx.dark ? 1 : 0.6, live: o.live || 0 });
        }
        keep(S, () => (o.math ? S.math(x, y, str, { size: o.size, c: 'ink' }) : S.label(x, y, str, { size: o.size, font: 'label', c: 'ink' })));
        return b;
      };
      const signedGrid = (g0, vals, cs, maxAbs, asInt, a) => {
        const strs = vals.map((row) => row.map((v) => signedStr(Number(v), asInt)));
        const size = Math.max(34, Math.round(Math.min(40, cs * 0.5)));
        const showVal = text && digitsFit(strs, cs, size);
        keep(S, () => vals.forEach((row, r) => row.forEach((v, c) => {
          M.cell(S, { x: g0.x + c * cs + 5, y: g0.y + r * cs + 5, w: cs - 10, h: cs - 10 }, Number(v), {
            maxAbs, posC: colPos, negC: colNeg, size, text: strs[r][c], showVal, mute: !text, a,
          });
        })));
      };

      // INPUT: wax pixel bodies, numbered stock tiles inside the window, lit window frame, PATCH tag below.
      if (g.BI) {
        grp(ga('input'), () => {
          ground(g.BI, 130);
          const cs = g.ics;
          hairGrid(g.gI.x, g.gI.y, m.rows, m.cols, cs, 0.45);
          const strs = m.patch.map((row) => row.map((v) => (m.isIntGrid ? String(Math.round(v)) : Math.abs(v).toFixed(1))));
          const dSize = Math.max(34, Math.round(Math.min(38, cs * 0.62)));
          const digits = text && lod === 'l' && digitsFit(strs, cs + 2, dSize);
          for (let r = 0; r < m.rows; r++) {
            for (let c = 0; c < m.cols; c++) {
              const inWin = r >= m.wr && r < m.wr + m.kh && c >= m.wc && c < m.wc + m.kw;
              const v = Number(m.I[r][c]);
              const f = Math.abs(v) / m.maxIn;
              const ins = Math.max(1, Math.min(4, cs * 0.07));
              const b = { x: g.gI.x + c * cs + ins, y: g.gI.y + r * cs + ins, w: cs - 2 * ins, h: cs - 2 * ins };
              if (inWin && digits) {
                keep(S, () => M.cell(S, b, v, { signed: false, size: dSize, text: strs[r - m.wr][c - m.wc], textC: 'ink', mute: !text }));
              } else if (f > 0.02) {
                keep(S, () => body({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, colPix, (inWin ? 0.35 : 0.2) + 0.6 * f));
              }
            }
          }
          litFrame(g.win);
          title(g.BI, L.input);
          if (text && lod === 'l' && L.patch) keep(S, () => chip(g.win.x + g.win.w / 2, g.tagY, L.patch, { size: g.tagF }));
        });
      }

      // KERNEL over PATCH × KERNEL: W1 Ink.micro.cell grids on grounded cards.
      if (g.BK) {
        grp(ga('kernel'), () => {
          ground(g.BK, 131);
          signedGrid(g.gK, m.K, g.kcs, m.kMax, m.isIntK, 1);
          if (lod === 'l') title(g.BK, L.kernel);
        });
      }
      if (g.BP) {
        grp(ga('products'), () => {
          ground(g.BP, 132);
          signedGrid(g.gP, m.products, g.kcs, m.pMax, m.isIntGrid, 1);
          title(g.BP, L.products);
        });
      }

      // FEATURE MAP: wax bodies (sign = hue, |v| = strength), lit active cell.
      if (g.BM) {
        grp(ga('map'), () => {
          ground(g.BM, 133);
          const cs = g.mcs;
          hairGrid(g.gM.x, g.gM.y, m.outRows, m.outCols, cs, 0.4);
          for (let r = 0; r < m.outRows; r++) {
            for (let c = 0; c < m.outCols; c++) {
              if (r * m.outCols + c >= m.filledCount) continue;
              const v = m.map[r][c];
              const f = Math.abs(v) / m.maxAbs;
              if (f <= 0.04) continue;
              const ins = Math.max(1, Math.min(6, cs * 0.09));
              keep(S, () => body({ x: g.gM.x + c * cs + ins, y: g.gM.y + r * cs + ins, w: cs - 2 * ins, h: cs - 2 * ins }, v > 0 ? colPos : colNeg, 0.15 + 0.7 * f));
            }
          }
          litFrame({ x: g.cell.x + 2, y: g.cell.y + 2, w: g.cell.w - 4, h: g.cell.h - 4 });
          title(g.BM, L.map);
        });
      }

      // Σ brace + chip, then gutter-routed elbow links (never through a card): window -> kernel, Σ -> lit map cell.
      const src = g.BP || g.BK;
      const aMid = Math.max(g.BP ? ga('products') : 0, g.BK ? ga('kernel') : 0);
      if (src && g.braceX != null) {
        grp(aMid, () => keep(S, () => M.brace(S, g.braceX, src.y + 10, g.braceX, src.y + src.h - 10, { dir: 'right', depth: g.braceDepth, c: colAns, w: 'mark' })));
      }
      if (g.sumBox && text) {
        grp(aMid, () => keep(S, () => chip(g.chipCx, g.chipCy, g.sumTex, { math: true, size: g.chipF, live: SOFT })));
      }
      const link = (pts, a) => {
        if (a <= 0.002) return;
        grp(a, () => keep(S, () => M.bluntArrow(S, pts, { c: colAns, w: lod === 's' ? 'guide' : 'mark' })));
      };
      const firstMid = g.BK || g.BP;
      if (g.BI && firstMid) {
        const x0 = g.BI.x + g.BI.w + 12, x1 = firstMid.x - 12, yw = g.win.y + g.win.h / 2, yk = firstMid.y + firstMid.h / 2;
        const ge = x0 + (x1 - x0) * 0.45;
        link(Math.abs(yw - yk) < 2 ? [[x0, yw], [x1, yw]] : [[x0, yw], [ge, yw], [ge, yk], [x1, yk]], Math.min(ga('input'), ga('kernel')));
      }
      if (g.BM) {
        const yc = g.cell.y + g.cell.h / 2;
        const xEnd = g.BM.x - 12;
        let start = null;
        if (g.sumBox && text) start = g.braceX != null ? [g.sumBox.x + g.sumBox.w + 12, g.chipCy] : [g.sumBox.x + g.sumBox.w + 12, g.chipCy];
        else if (src) start = [src.x + src.w + 12, src.y + src.h / 2];
        else if (g.BI) start = [g.BI.x + g.BI.w + 12, g.win.y + g.win.h / 2];
        if (start && xEnd - start[0] > 16) {
          const gx0 = g.legX != null && g.legX > start[0] + 8 ? g.legX : xEnd - Math.max(18, Math.min(44, (xEnd - start[0]) * 0.5));
          const gx = clamp(gx0, start[0] + 8, xEnd - 18);
          link(Math.abs(start[1] - yc) < 2 ? [start, [xEnd, yc]] : [start, [gx, start[1]], [gx, yc], [xEnd, yc]], Math.min(aMid || ga('input'), ga('map')));
        }
      }
      return { parts, readouts };
    },
  });

  /** Pure part geometry (no drawing) so scenes can aim Ink.cue.camera before rendering. */
  Ink.comp.convWindowLayout = function convWindowLayout(box, state, size) {
    const spec = Ink.comp.has('convWindow') ? Ink.comp.get('convWindow') : null;
    const p = Object.assign({}, spec ? spec.defaults : {}, state || {});
    const m = computeConv(p);
    const lod = Ink.comp.pickLod(box, size, spec ? spec.lod : null);
    const g = layoutConv(box, lod, m, p);
    return { lod, parts: partsOf(g, lod), maxAbs: m.maxAbs, outRows: m.outRows, outCols: m.outCols };
  };
})(typeof window !== 'undefined' ? window : globalThis);
