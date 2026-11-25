(function (global) {
  'use strict';

  // Inkpress V3 detailed library assets (tiles). Same contract as parts-ext.js: each asset
  // is a registered Ink.comp with detail level q = 0 | 1 | 2 (default 2) and named parts,
  // and is also an Ink.tile(name, { draw(S, p, T, progress, ctx) }) for block figures.
  // Number cells use Ink.micro.cell; every fill behind a digit is a flat solid tint.
  const Ink = (global.Ink = global.Ink || {});
  const L = Ink.extLib;
  if (!L || typeof L.defineAsset !== 'function') {
    throw new Error('tiles-ext.js needs parts-ext.js loaded first (Ink.extLib missing)');
  }
  const { clamp, mix, easeIO, hash01, fmt, texNum, rectPts, ptsPart, boxPart, discPart, padBox, inBox, segHitsBox, textBox, bezier } = L;

  const Phi = L.Phi;
  const gauss = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2);

  // Register the asset as a comp (defineAsset) and as a legacy tile.
  function defineTile(id, spec) {
    const reg = L.defineAsset(id, Object.assign({}, spec, { kind: 'tile' }));
    if (typeof Ink.tile !== 'function') return reg;
    const tw = spec.tileW || 1, th = spec.tileH || 1;
    Ink.tile(id, {
      pack: 'ext',
      use: spec.use.length <= 90 ? spec.use : spec.use.slice(0, 89),
      w: tw,
      h: th,
      schema: { type: 'object', opt: spec.schema || {} },
      draw(S, p, T, progress, ctx) {
        const w = tw * T, h = th * T;
        const params = Object.assign({}, spec.defaults || {}, p || {}, { draw: progress != null ? progress : 1 });
        if (ctx && ctx.main && params.c == null) params.c = ctx.main;
        const run = () => reg.drawComp(S, { x: -w / 2, y: -h / 2, w, h }, params, L.liteCtx(S));
        if (S && typeof S.g === 'function') S.g({ reg: true }, run); else run();
      },
    });
    return reg;
  }

  // ======================================================================
  // 1. dist: two class distributions, a cut, and the areas it makes.
  // ======================================================================
  defineTile('dist', {
    domain: 'stats',
    tags: ['distribution', 'threshold', 'tpr', 'fpr'],
    use: 'Two class curves with a draggable cut; TP, FP and FN areas as flat tints',
    ar: 1.4, tileW: 1.4,
    params: { mu1: 'number', mu2: 'number', sd: 'number', cut: 'number' },
    defaults: { mu1: 0.36, mu2: 0.63, sd: 0.12, cut: 0.5 },
    schema: { mu1: { type: 'number', min: 0.1, max: 0.9 }, mu2: { type: 'number', min: 0.1, max: 0.9 }, cut: { type: 'number', min: 0, max: 1 } },
    driverParam: 'cut',
    drive: { param: 'cut', from: 0.3, to: 0.72 },
    parts: ['axis', 'negCurve', 'posCurve', 'cut', 'handle', 'tpArea', 'fpArea', 'fnArea'],
    words: 2,
    draw(E, p) {
      const { box, q } = E;
      const mu1 = clamp(Number(p.mu1), 0.05, 0.95), mu2 = clamp(Number(p.mu2), 0.05, 0.95);
      const sd = clamp(Number(p.sd) || 0.12, 0.04, 0.3);
      const cut = clamp(Number(p.cut), 0.02, 0.98);
      const tpr = 1 - Phi((cut - mu2) / sd), fpr = 1 - Phi((cut - mu1) / sd);
      const mB = q >= 2 ? 56 : 12, mT = 30;
      const pb = { x: box.x + 12, y: box.y + mT, w: box.w - 24, h: box.h - mT - mB };
      const px = (x) => pb.x + x * pb.w;
      const py = (y) => pb.y + pb.h - y * pb.h * 0.92;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const N = 90;
      const curve = (mu) => { const o = []; for (let i = 0; i <= N; i++) { const x = i / N; o.push([px(x), py(gauss(x, mu, sd))]); } return o; };
      const area = (mu, x0, x1) => {
        const o = [[px(x0), py(0)]];
        for (let i = 0; i <= 40; i++) { const x = mix(x0, x1, i / 40); o.push([px(x), py(gauss(x, mu, sd))]); }
        o.push([px(x1), py(0)]);
        return o;
      };
      const tpA = area(mu2, cut, 1), fnA = area(mu2, 0, cut), fpA = area(mu1, cut, 1);
      E.poly(fnA, { c: E.c1, fc: E.c1, fill: 'solid', fillAlpha: E.tint(0.07), w: 0, a: a1 });
      E.poly(fpA, { c: E.c2, fc: E.c2, fill: 'solid', fillAlpha: E.tint(0.22), w: 0, a: a1 });
      E.poly(tpA, { c: E.c1, fc: E.c1, fill: 'solid', fillAlpha: E.tint(0.24), w: 0, a: a1 });
      const neg = curve(mu1), pos = curve(mu2);
      E.path(neg, { c: E.c4, w: E.w('mark'), a: a1 });
      E.path(pos, { c: E.c1, w: E.w('mark'), a: a1 });
      E.line(pb.x, py(0), pb.x + pb.w, py(0), { w: E.w('fine'), a: a0 });
      const cx = px(cut);
      E.line(cx, py(0), cx, pb.y - 4, { c: E.c3, w: E.w('mark'), a: a2 });
      E.disc(cx, pb.y - 6, 12, E.c3, { a: a2 });
      if (q >= 2) E.text(fmt(cut, 2), cx, py(0) + 28, { size: 34, c: E.c3, a: a2 });
      const bb = (pts) => L.bboxOf(pts);
      return {
        parts: {
          axis: ptsPart([[pb.x, py(0)], [pb.x + pb.w, py(0)]]),
          negCurve: ptsPart(neg, { c: E.c4 }),
          posCurve: ptsPart(pos, { c: E.c1 }),
          cut: ptsPart([[cx, py(0)], [cx, pb.y]], { c: E.c3 }),
          handle: discPart(cx, pb.y - 6, 14, { c: E.c3 }),
          tpArea: Object.assign(bb(tpA), { weight: tpr, c: E.c1 }),
          fpArea: Object.assign(bb(fpA), { weight: fpr, c: E.c2 }),
          fnArea: Object.assign(bb(fnA), { weight: 1 - tpr, c: E.c1 }),
        },
        readouts: {
          cut, tpr, fpr, fnr: 1 - tpr,
          tex: [`\\mathrm{TPR}=${texNum(tpr, 2)}`, `\\mathrm{FPR}=${texNum(fpr, 2)}`],
        },
      };
    },
  });

  // ======================================================================
  // 2. attention: token chips, weight cells, causal mask, one lit row.
  // ======================================================================
  function attnWeights(n, causal, temp) {
    const W = [];
    for (let i = 0; i < n; i++) {
      const s = [];
      for (let j = 0; j < n; j++) s.push(causal && j > i ? -Infinity : (hash01(`att${i}:${j}`, 9) * 2.4 + (i === j ? 0.6 : 0)) / temp);
      const m = Math.max(...s.filter(Number.isFinite));
      const e = s.map((v) => (Number.isFinite(v) ? Math.exp(v - m) : 0));
      const z = e.reduce((a, b) => a + b, 0) || 1;
      W.push(e.map((v) => v / z));
    }
    return W;
  }

  defineTile('attention', {
    qMin: { q1: 260 },
    domain: 'dl',
    tags: ['attention', 'softmax', 'transformer', 'causal'],
    use: 'Attention weights: token chips, 5-step tint cells, causal mask, lit row with its weights',
    ar: 1.08, tileW: 1.1,
    params: { n: 'int', causal: 'bool', lit: 'number', temp: 'number', showLit: 'bool' },
    defaults: { n: 4, causal: true, lit: 0.7, temp: 1 },
    schema: { n: { type: 'number', min: 2, max: 6 }, causal: { type: 'boolean' }, lit: { type: 'number', min: 0, max: 1 } },
    driverParam: 'lit',
    drive: { param: 'lit', from: 0, to: 0.999 },
    parts: ['matrix', 'litRow', 'queries', 'keys'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const n = clamp(Math.round(Number(p.n) || 4), 2, 6);
      const W = attnWeights(n, p.causal !== false, clamp(Number(p.temp) || 1, 0.3, 3));
      const li = clamp(Math.floor(clamp(Number(p.lit), 0, 0.9999) * n), 0, n - 1);
      const chip = q >= 1 ? 64 : 4;
      const side = Math.min(box.w - chip - 8, box.h - chip - 8);
      const cs = side / n;
      const mx = box.x + (box.w - chip - side) / 2 + chip, my = box.y + (box.h - chip - side) / 2 + chip;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const levels = [0.05, 0.14, 0.26, 0.4, 0.58];
      const parts = {};
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const x = mx + j * cs, y = my + i * cs;
          if (p.causal !== false && j > i) {
            E.rect(x, y, cs, cs, { c: 'mute', fc: 'mute', fill: 'hatch', fillAlpha: 0.55, w: 0, a: a1 });
            continue;
          }
          const lvl = levels[clamp(Math.floor(W[i][j] * 5 * 0.999 / 0.8), 0, 4)];
          E.fillRect(x, y, cs, cs, E.c1, E.tint(lvl), { a: a1 });
        }
        parts[`row${i}`] = boxPart(mx, my + i * cs, side, cs);
      }
      for (let k = 1; k < n; k++) {
        E.line(mx + k * cs, my, mx + k * cs, my + side, { w: E.w('hair'), a: 0.4 * a1 });
        E.line(mx, my + k * cs, mx + side, my + k * cs, { w: E.w('hair'), a: 0.4 * a1 });
      }
      E.poly(rectPts(mx, my, side, side), { w: E.w('fine'), a: a0 });
      // Lit row: c3 frame, its weights as numbers (only where the text fits the cell).
      const showLit = p.showLit !== false;
      if (showLit) E.poly(rectPts(mx, my + li * cs, side, cs), { c: E.c3, w: E.w('mark'), a: a2 });
      const digitFits = textBox(0, 0, '0.00', 34, 'middle', false).w + 6 <= cs;
      if (q >= 2 && digitFits && showLit) {
        for (let j = 0; j <= (p.causal !== false ? li : n - 1); j++) {
          E.text(fmt(W[li][j], 2), mx + (j + 0.5) * cs, my + (li + 0.5) * cs, { size: 34, a: a2 });
        }
      }
      if (q >= 1) {
        for (let k = 0; k < n; k++) {
          E.tex(`x_{${k + 1}}`, mx + (k + 0.5) * cs, my - chip / 2, { size: 34, a: a1 });
          E.tex(`x_{${k + 1}}`, mx - chip / 2, my + (k + 0.5) * cs, { size: 34, c: k === li && showLit ? E.c3 : 'ink', a: a1 });
        }
      }
      Object.assign(parts, {
        matrix: boxPart(mx, my, side, side, { rows: n, cols: n }),
        litRow: boxPart(mx, my + li * cs, side, cs, { c: E.c3 }),
        queries: boxPart(mx - chip, my, chip, side),
        keys: boxPart(mx, my - chip, side, chip),
      });
      return {
        parts,
        readouts: { n, lit: li, weights: W, row: W[li], tex: [`\\textstyle\\sum_j a_{${li + 1}j}=1`] },
      };
    },
  });

  // ======================================================================
  // 3. conf2x2: confusion matrix with counts, totals and accuracy.
  // ======================================================================
  defineTile('conf2x2', {
    qMin: { q1: 260 },
    domain: 'stats',
    tags: ['confusion', 'classifier', 'accuracy'],
    use: 'Confusion matrix: tinted count cells, header chips, row and column totals, accuracy',
    ar: 1.2, tileW: 1.2,
    params: { pos: 'int', neg: 'int', shift: 'number', lit: 'string' },
    defaults: { pos: 48, neg: 52, shift: 0.5, lit: 'tp' },
    schema: { pos: { type: 'number', min: 1, max: 999 }, neg: { type: 'number', min: 1, max: 999 }, shift: { type: 'number', min: 0, max: 1 } },
    driverParam: 'shift',
    drive: { param: 'shift', from: 0.1, to: 0.9 },
    parts: ['grid', 'tp', 'fp', 'fn', 'tn', 'rowTotals', 'colTotals'],
    words: 1,
    draw(E, p) {
      const { box, q } = E;
      const P = Math.max(1, p.pos | 0), N = Math.max(1, p.neg | 0);
      const sh = clamp(Number(p.shift), 0, 1);
      const tpr = mix(0.96, 0.58, sh), fpr = mix(0.42, 0.05, sh);
      const tp = Math.round(P * tpr), fn = P - tp, fp = Math.round(N * fpr), tn = N - fp;
      const acc = (tp + tn) / (P + N);
      const left = q >= 1 ? 96 : 6, top = q >= 1 ? 62 : 6, right = q >= 2 ? 80 : 6, bot = q >= 2 ? 52 : 6;
      const cs = Math.max(30, Math.min((box.w - left - right) / 2, (box.h - top - bot) / 2));
      const gx = box.x + left + (box.w - left - right - 2 * cs) / 2, gy = box.y + top + (box.h - top - bot - 2 * cs) / 2;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const cells = {
        tp: { r: 0, c: 0, v: tp, col: E.c1 }, fn: { r: 0, c: 1, v: fn, col: E.c2 },
        fp: { r: 1, c: 0, v: fp, col: E.c2 }, tn: { r: 1, c: 1, v: tn, col: E.c4 },
      };
      const maxV = Math.max(tp, fn, fp, tn, 1);
      const parts = {};
      for (const [k, cl] of Object.entries(cells)) {
        const b = { x: gx + cl.c * cs, y: gy + cl.r * cs, w: cs, h: cs };
        E.cell(b, cl.v, { maxAbs: maxV, posC: cl.col, negC: cl.col, dec: 0, size: Math.min(48, Math.max(34, cs * 0.3)), active: p.lit === k, a: a1 });
        parts[k] = boxPart(b.x, b.y, b.w, b.h, { c: cl.col, weight: cl.v / (P + N), n: cl.v });
      }
      E.poly(rectPts(gx, gy, 2 * cs, 2 * cs), { w: E.w('fine'), a: a0 });
      if (q >= 1) {
        E.tex('\\hat y{=}1', gx + cs / 2, gy - 32, { size: 34, a: a1 });
        E.tex('\\hat y{=}0', gx + 1.5 * cs, gy - 32, { size: 34, a: a1 });
        E.tex('y{=}1', gx - 50, gy + cs / 2, { size: 34, a: a1 });
        E.tex('y{=}0', gx - 50, gy + 1.5 * cs, { size: 34, a: a1 });
      }
      if (q >= 2) {
        E.text(String(P), gx + 2 * cs + 40, gy + cs / 2, { size: 34, c: 'mute', a: a2 });
        E.text(String(N), gx + 2 * cs + 40, gy + 1.5 * cs, { size: 34, c: 'mute', a: a2 });
        E.text(String(tp + fp), gx + cs / 2, gy + 2 * cs + 28, { size: 34, c: 'mute', a: a2 });
        E.text(String(fn + tn), gx + 1.5 * cs, gy + 2 * cs + 28, { size: 34, c: 'mute', a: a2 });
      }
      Object.assign(parts, {
        grid: boxPart(gx, gy, 2 * cs, 2 * cs, { rows: 2, cols: 2 }),
        rowTotals: boxPart(gx + 2 * cs + 10, gy, 60, 2 * cs),
        colTotals: boxPart(gx, gy + 2 * cs + 8, 2 * cs, 40),
      });
      return {
        parts,
        readouts: { tp, fp, fn, tn, acc, tpr: tp / P, fpr: fp / N, tex: [`\\mathrm{acc}=${texNum(acc, 2)}`] },
      };
    },
  });

  // ======================================================================
  // 4. gradField: concentration bands, flux arrows, a probe that climbs.
  // ======================================================================
  defineTile('gradField', {
    domain: 'bio',
    tags: ['gradient', 'diffusion', 'chemotaxis', 'field'],
    use: 'Gradient field: 5 flat concentration bands, flux arrows, a source and a probe with its gradient',
    ar: 1.1, tileW: 1.1,
    params: { sx: 'number', sy: 'number', t: 'number', sigma: 'number' },
    defaults: { sx: 0.34, sy: 0.38, t: 0.35, sigma: 0.3 },
    schema: { sx: { type: 'number', min: 0, max: 1 }, sy: { type: 'number', min: 0, max: 1 }, t: { type: 'number', min: 0, max: 1 } },
    driverParam: 't',
    drive: { param: 't', from: 0, to: 0.85 },
    parts: ['field', 'source', 'probe', 'grad', 'contours', 'quiver', 'path'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const fb = { x: box.x + 6, y: box.y + 6, w: box.w - 12, h: box.h - 12 };
      const sxp = fb.x + clamp(Number(p.sx), 0.05, 0.95) * fb.w, syp = fb.y + clamp(Number(p.sy), 0.05, 0.95) * fb.h;
      const sig = clamp(Number(p.sigma) || 0.3, 0.1, 0.8) * Math.min(fb.w, fb.h);
      const conc = (x, y) => Math.exp(-((x - sxp) ** 2 + (y - syp) ** 2) / (2 * sig * sig));
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      // Probe path: from the far corner, curving in toward the source.
      const startP = [fb.x + fb.w * 0.88, fb.y + fb.h * 0.86];
      const route = bezier(startP, [fb.x + fb.w * 0.9, syp + fb.h * 0.08], [sxp + sig * 0.42, syp + sig * 0.2], 40);
      const t = clamp(Number(p.t), 0, 1);
      const pr = L.alongPts(route, easeIO(t));
      const cP = conc(pr[0], pr[1]);
      const gx = -(pr[0] - sxp) / (sig * sig) * cP, gy = -(pr[1] - syp) / (sig * sig) * cP;
      const gm = Math.hypot(gx, gy) * sig;
      // Readout beside the probe, across its gradient (clear of the route and the arrow), kept inside.
      const gl0 = Math.hypot(gx, gy) || 1;
      let ox = -gy / gl0, oy = gx / gl0;
      const fcx = fb.x + fb.w / 2, fcy = fb.y + fb.h / 2;
      if (ox * (fcx - pr[0]) + oy * (fcy - pr[1]) < 0) { ox = -ox; oy = -oy; }
      const rb0 = textBox(0, 0, fmt(cP, 2), 34, 'middle', false);
      // Arrow tip (same length rule as the drawn vector below) for the clearance test.
      const lenPre = clamp(gm * Math.min(fb.w, fb.h) * 0.22, 26, Math.min(fb.w, fb.h) * 0.24);
      const tipPre = [pr[0] + (gx / gl0) * lenPre, pr[1] + (gy / gl0) * lenPre];
      const clearOf = (bx) => {
        const pb = padBox(bx, 10);
        for (let i = 1; i < route.length; i++) if (segHitsBox(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1], pb)) return false;
        if (segHitsBox(pr[0], pr[1], tipPre[0], tipPre[1], pb)) return false;
        return Math.hypot(Math.max(pb.x - sxp, 0, sxp - pb.x - pb.w), Math.max(pb.y - syp, 0, syp - pb.y - pb.h)) > 26;
      };
      // Candidates: across the gradient on the inner side, then the outer side, then diagonals; two rings.
      const dirs = [[ox, oy], [-ox, -oy], [ox - oy, oy + ox], [ox + oy, oy - ox], [-ox - oy, -oy + ox], [-ox + oy, -oy - ox], [-gx / gl0, -gy / gl0]];
      let rx = null, ry = null;
      for (const ring of [1, 1.7]) {
        for (const [dx0, dy0] of dirs) {
          const dn = Math.hypot(dx0, dy0) || 1, dx = dx0 / dn, dy = dy0 / dn;
          const rd = (Math.abs(dx) * rb0.w / 2 + Math.abs(dy) * rb0.h / 2 + 26) * ring;
          const cx0 = pr[0] + dx * rd, cy0 = pr[1] + dy * rd;
          const bx = textBox(cx0, cy0, fmt(cP, 2), 34, 'middle', false);
          if (!inBox(bx.x, bx.y, padBox(fb, -8)) || !inBox(bx.x + bx.w, bx.y + bx.h, padBox(fb, -8))) continue;
          if (clearOf(bx)) { rx = cx0; ry = cy0; break; }
        }
        if (rx != null) break;
      }
      const readBox = q >= 2 && rx != null ? padBox(textBox(rx, ry, fmt(cP, 2), 34, 'middle', false), 10) : null;

      E.poly(rectPts(fb.x, fb.y, fb.w, fb.h), { w: E.w('hair'), a: 0.45 * a0 });
      E.clip(fb, () => {
        for (let k = 1; k <= 5; k++) {
          const lev = 1 - k / 6;
          const r = sig * Math.sqrt(-2 * Math.log(Math.max(1e-6, lev)));
          E.dot(sxp, syp, r, { c: E.c1, fc: E.c1, fill: 'solid', fillAlpha: E.tint(0.07), w: 0, a: a1 });
        }
      });
      const cols = q >= 2 ? 9 : 7, rows = q >= 2 ? 8 : 6;
      const cw = fb.w / cols, ch = fb.h / rows;
      E.quiver(fb, (u, v, qx, qy) => {
        if (Math.hypot(qx - sxp, qy - syp) < Math.max(cw, ch) * 0.8) return null;
        if (readBox && inBox(qx, qy, padBox(readBox, Math.max(cw, ch) * 0.55))) return null;
        if (Math.hypot(qx - pr[0], qy - pr[1]) < Math.max(cw, ch) * 0.7) return null;
        const c = conc(qx, qy);
        return [-(qx - sxp) * c, -(qy - syp) * c];
      }, { cols, rows, c: 'mute', a: (E.dark ? 0.6 : 0.52) * a1, maxFrac: 0.7 });
      if (q >= 1) E.path(L.slicePts(route, easeIO(t)), { c: E.c3, w: E.w('fine'), dash: [7, 6], a: 0.8 * a2 });
      E.disc(sxp, syp, 13, E.c2, { a: a1 });
      E.circle(sxp, syp, 22, { c: E.c2, w: E.w('fine'), a: 0.7 * a1 });
      const len = clamp(gm * Math.min(fb.w, fb.h) * 0.22, 26, Math.min(fb.w, fb.h) * 0.24);
      const gl = Math.hypot(gx, gy) || 1;
      const tip = [pr[0] + (gx / gl) * len, pr[1] + (gy / gl) * len];
      const vec = E.vector(pr[0], pr[1], tip[0], tip[1], { c: E.c3, w: 'mark', a: a2 });
      E.disc(pr[0], pr[1], 11, E.c3, { a: a2 });
      if (readBox) E.text(fmt(cP, 2), rx, ry, { size: 34, c: E.c3, a: a2 });
      return {
        parts: {
          field: boxPart(fb.x, fb.y, fb.w, fb.h),
          contours: boxPart(sxp - sig * 1.9, syp - sig * 1.9, sig * 3.8, sig * 3.8),
          quiver: boxPart(fb.x, fb.y, fb.w, fb.h, { rows, cols }),
          source: discPart(sxp, syp, 22, { c: E.c2 }),
          probe: discPart(pr[0], pr[1], 14, { c: E.c3 }),
          grad: ptsPart([pr, tip], { c: E.c3, vec }),
          path: ptsPart(route),
        },
        readouts: { conc: cP, grad: gm, t, tex: [`c=${texNum(cP, 2)}`, `|\\nabla c|=${texNum(gm, 2)}`] },
      };
    },
  });

  // ======================================================================
  // 5. kernel: a k x k window striding over an intensity grid.
  // ======================================================================
  defineTile('kernel', {
    domain: 'dl',
    tags: ['convolution', 'stride', 'window'],
    use: 'Kernel stride: intensity grid, a k x k window with its values, dashed stride path, step count',
    ar: 1.0, tileW: 1,
    params: { rows: 'int', cols: 'int', k: 'int', pos: 'number', showWin: 'bool' },
    defaults: { rows: 6, cols: 6, k: 3, pos: 0.4 },
    schema: { rows: { type: 'number', min: 3, max: 9 }, cols: { type: 'number', min: 3, max: 9 }, k: { type: 'number', min: 2, max: 4 }, pos: { type: 'number', min: 0, max: 1 } },
    driverParam: 'pos',
    drive: { param: 'pos', from: 0, to: 0.999 },
    parts: ['grid', 'window', 'center', 'path'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const R = clamp(p.rows | 0, 3, 9), C = clamp(p.cols | 0, 3, 9), k = clamp(p.k | 0, 2, Math.min(R, C));
      const mR = R - k + 1, mC = C - k + 1, total = mR * mC;
      const step = clamp(Math.floor(clamp(Number(p.pos), 0, 0.9999) * total), 0, total - 1);
      const wr = Math.floor(step / mC), wc = step % mC;
      const bot = q >= 2 ? 52 : 6;
      const cs = Math.min((box.w - 12) / C, (box.h - 12 - bot) / R);
      const gx = box.x + (box.w - cs * C) / 2, gy = box.y + 6 + (box.h - 12 - bot - cs * R) / 2;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const val = (r, c) => Math.round(9 * clamp(0.5 + 0.45 * Math.sin(r * 0.9 + c * 0.6) * Math.cos(c * 0.5 - r * 0.3) + (hash01(`k${r}:${c}`, 4) - 0.5) * 0.25, 0, 1));
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        E.fillRect(gx + c * cs, gy + r * cs, cs, cs, E.c4, E.tint(0.05 + 0.055 * val(r, c)), { a: a1 });
      }
      for (let i = 1; i < R; i++) E.line(gx, gy + i * cs, gx + C * cs, gy + i * cs, { w: E.w('hair'), a: 0.35 * a1 });
      for (let j = 1; j < C; j++) E.line(gx + j * cs, gy, gx + j * cs, gy + R * cs, { w: E.w('hair'), a: 0.35 * a1 });
      E.poly(rectPts(gx, gy, C * cs, R * cs), { w: E.w('fine'), a: a0 });
      // Stride path along the window's top-left corner, through the steps already taken.
      const corner = (s) => [gx + (s % mC) * cs, gy + Math.floor(s / mC) * cs];
      const path = [];
      for (let s = 0; s <= step; s++) path.push(corner(s));
      if (q >= 1 && path.length >= 2) E.path(path, { c: E.c3, w: E.w('fine'), dash: [7, 6], a: 0.75 * a2 });
      for (let s = 0; s < step && q >= 1; s++) { const [x, y] = corner(s); E.dot(x, y, 4, { c: E.c3, fc: E.c3, fill: 'solid', a: 0.7 * a2 }); }
      const win = { x: gx + wc * cs, y: gy + wr * cs, w: k * cs, h: k * cs };
      let sum = 0;
      const digitFits = textBox(0, 0, '9', 34, 'middle', false).w + 6 <= cs;
      const showWin = p.showWin !== false;
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
        const v = val(wr + i, wc + j);
        sum += v;
        if (!showWin) continue;
        const b = { x: win.x + j * cs, y: win.y + i * cs, w: cs, h: cs };
        E.fillRect(b.x, b.y, b.w, b.h, E.dark ? 'paper2' : 'paper', 0.94, { a: a2 });
        E.fillRect(b.x, b.y, b.w, b.h, E.c3, E.tint(0.05 + 0.05 * v), { a: a2 });
        if (q >= 2 && digitFits) E.text(String(v), b.x + cs / 2, b.y + cs / 2, { size: Math.min(44, Math.max(34, cs * 0.5)), a: a2 });
      }
      if (showWin) E.poly(rectPts(win.x, win.y, win.w, win.h), { c: E.c3, w: E.w('mark'), a: a2 });
      if (q >= 2 && showWin) E.text(`${step + 1}/${total}`, gx + (C * cs) / 2, gy + R * cs + 30, { size: 34, c: 'mute', a: a2 });
      const ci = Math.floor(k / 2);
      return {
        parts: {
          grid: boxPart(gx, gy, C * cs, R * cs, { rows: R, cols: C, window: [k, k] }),
          window: boxPart(win.x, win.y, win.w, win.h, { c: E.c3 }),
          center: boxPart(win.x + ci * cs, win.y + ci * cs, cs, cs),
          path: ptsPart(path.length >= 2 ? path : [corner(0), corner(0)]),
        },
        readouts: { step: step + 1, total, r: wr, c: wc, sum, tex: [`\\textstyle\\sum=${sum}`] },
      };
    },
  });

  // ======================================================================
  // 6. hist: bars with counts, one lit bar, mean marker and spread brace.
  // ======================================================================
  const HIST_COUNTS = [2, 5, 9, 14, 12, 8, 4, 2];

  defineTile('hist', {
    domain: 'stats',
    tags: ['histogram', 'distribution', 'mean'],
    use: 'Histogram: solid bars with counts, one lit bar, mean marker and a spread brace',
    ar: 1.3, tileW: 1.3,
    params: { lit: 'number', fit: 'bool', shift: 'number' },
    defaults: { lit: 0.45, fit: false, shift: 0 },
    schema: { lit: { type: 'number', min: 0, max: 1 }, fit: { type: 'boolean' } },
    driverParam: 'lit',
    drive: { param: 'lit', from: 0, to: 0.999 },
    parts: ['plot', 'axis', 'mean', 'ci', 'fit'],
    words: 0,
    draw(E, p) {
      const { box, q } = E;
      const counts = HIST_COUNTS.slice();
      const nb = counts.length;
      const N = counts.reduce((s, v) => s + v, 0);
      const li = clamp(Math.floor(clamp(Number(p.lit), 0, 0.9999) * nb), 0, nb - 1);
      let mean = 0, varS = 0;
      counts.forEach((c, i) => { mean += c * (i + 0.5); });
      mean /= N;
      counts.forEach((c, i) => { varS += c * (i + 0.5 - mean) ** 2; });
      const sd = Math.sqrt(varS / Math.max(1, N - 1));
      const maxC = Math.max(...counts);
      const bot = q >= 2 ? 92 : q >= 1 ? 50 : 8, topM = q >= 2 ? 44 : 8;
      const pb = { x: box.x + 10, y: box.y + topM, w: box.w - 20, h: box.h - topM - bot };
      const bw = pb.w / nb;
      const ay = pb.y + pb.h;
      const a0 = E.stage(0), a1 = E.stage(1), a2 = E.stage(2);
      const parts = {};
      const digitFits = textBox(0, 0, '14', 34, 'middle', false).w + 8 <= bw;
      counts.forEach((c, i) => {
        const h = (c / maxC) * pb.h;
        const x = pb.x + i * bw + 3, y = ay - h;
        const lit = i === li;
        E.poly(rectPts(x, y, bw - 6, h), { c: lit ? E.c3 : 'ink', fc: lit ? E.c3 : E.c1, fill: 'solid', fillAlpha: E.tint(lit ? 0.5 : 0.3), w: E.w(lit ? 'mark' : 'hair'), a: a1 });
        if (q >= 2 && digitFits && !p.fit) E.text(String(c), x + (bw - 6) / 2, y - 24, { size: 34, c: lit ? E.c3 : 'ink', a: a2 });
        parts[`bar${i}`] = boxPart(x, y, bw - 6, h, { top: [x + (bw - 6) / 2, y], weight: c / N, n: c, c: lit ? E.c3 : E.c1 });
      });
      E.line(pb.x, ay, pb.x + pb.w, ay, { w: E.w('fine'), a: a0 });
      const mxp = pb.x + mean * bw;
      let fitPts = null;
      if (p.fit) {
        fitPts = [];
        for (let i = 0; i <= 60; i++) {
          const x = (nb * i) / 60;
          fitPts.push([pb.x + x * bw, ay - (N / (sd * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * ((x - mean) / sd) ** 2) / maxC * pb.h]);
        }
        E.path(fitPts, { c: E.c4, w: E.w('guide'), a: a2 });
      }
      if (q >= 1) {
        E.head(mxp, ay + 4, -Math.PI / 2, 16, E.c2, { a: a2 });
        const x0 = pb.x + (mean - sd) * bw, x1 = pb.x + (mean + sd) * bw;
        const br = E.brace(x0, ay + 28, x1, ay + 28, { dir: 'down', depth: 14, c: 'ink' });
        if (q >= 2) {
          const apex = (br && br.apex) || [mxp, ay + 42];
          E.tex('\\bar x\\pm s', apex[0], apex[1] + 26, { size: 34, a: a2 });
        }
        parts.ci = boxPart(x0, ay + 20, x1 - x0, 30);
      }
      Object.assign(parts, {
        plot: boxPart(pb.x, pb.y, pb.w, pb.h, { rows: 1, cols: nb }),
        axis: ptsPart([[pb.x, ay], [pb.x + pb.w, ay]]),
        mean: discPart(mxp, ay + 8, 10, { c: E.c2 }),
        fit: fitPts ? ptsPart(fitPts) : ptsPart([[pb.x, ay], [pb.x + pb.w, ay]]),
      });
      return {
        parts,
        readouts: { counts, N, mean, sd, lit: li, litCount: counts[li], tex: [`\\bar x=${texNum(mean, 2)}`, `n=${N}`] },
      };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
