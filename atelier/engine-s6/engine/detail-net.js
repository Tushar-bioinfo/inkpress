// detail-net: detailed drawings for network and tensor parts
// (encoder, decoder, unet, layer, vector, tokens, grid, net, attention).
(function (global) {
  'use strict';

  const Ink = (global.Ink = global.Ink || {});
  Ink.detail = Ink.detail || {};

  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const mix = Ink.mix || ((a, b, t) => a + (b - a) * t);
  const seg = Ink.seg || ((q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1));
  const easeOut = (p) => {
    const t = clamp(p, 0, 1);
    return 1 - (1 - t) * (1 - t);
  };

  /** Deterministic 0..1 hash using scene RNG when available, else Ink.hash01 / FNV-1a. */
  function det01(S, key, seed) {
    if (S && typeof S.rnd === 'function') return S.rnd(String(key));
    if (typeof Ink.hash01 === 'function') return Ink.hash01(String(key), seed || 0);
    let h = (2166136261 ^ (Number(seed) || 0)) >>> 0;
    const s = String(key);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }

  /** Run fn inside S.g({ reg: true }) safely on both real S and minimal test mocks. */
  function withReg(S, fn) {
    if (S && typeof S.g === 'function') S.g({ reg: true }, fn);
    else fn();
  }

  /** Register a named sub-part box in the parts map. */
  function addPart(parts, id, kind, x, y, w, h) {
    parts[id] = {
      id,
      kind,
      x,
      y,
      w,
      h,
      cx: x + w / 2,
      cy: y + h / 2,
    };
  }

  /** Draw a sharp un-dashed chevron arrowhead pointing along (fx,fy) -> (tx,ty). */
  function drawChevronHead(S, fx, fy, tx, ty, opts) {
    const o = opts || {};
    const dx = tx - fx;
    const dy = ty - fy;
    const len = Math.hypot(dx, dy);
    if (len < 4) return;
    const ux = dx / len;
    const uy = dy / len;
    const sw = Number(o.w) || 2.2;
    const headLen = clamp(sw * 3.1, 10, Math.min(20, len * 0.45));
    const headSpread = headLen * 0.56;
    const leftWing = [tx - ux * headLen - uy * headSpread, ty - uy * headLen + ux * headSpread];
    const rightWing = [tx - ux * headLen + uy * headSpread, ty - uy * headLen - ux * headSpread];
    S.path([leftWing, [tx, ty], rightWing], {
      c: o.c || 'ink',
      w: sw,
      a: o.a != null ? o.a : 1,
      wobble: 0,
    });
  }

  /** Draw a dashed-shaft arrow whose chevron head stays solid and un-dashed. */
  function drawDashedArrow(S, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 6) return;
    const ux = dx / len;
    const uy = dy / len;
    const sw = Number(o.w) || 2;
    const a = o.a != null ? o.a : 1;
    S.line(x1, y1, x2 - ux * sw * 0.5, y2 - uy * sw * 0.5, {
      c: o.c || 'c3',
      w: sw,
      a,
      dash: o.dash || [9, 6],
      wobble: o.wobble != null ? o.wobble : 0.2,
    });
    drawChevronHead(S, x1, y1, x2, y2, { c: o.c || 'c3', w: sw, a });
  }

  /** Draw a continuous L-shaped orthogonal elbow arrow through (x1,y1) -> (mx,my) -> (x2,y2). */
  function drawElbowArrow(S, x1, y1, mx, my, x2, y2, opts) {
    const o = opts || {};
    const dx = x2 - mx;
    const dy = y2 - my;
    const len = Math.hypot(dx, dy);
    const sw = Number(o.w) || 2.2;
    const a = o.a != null ? o.a : 1;
    const ex = len > sw ? x2 - (dx / len) * sw * 0.45 : x2;
    const ey = len > sw ? y2 - (dy / len) * sw * 0.45 : y2;
    S.path([[x1, y1], [mx, my], [ex, ey]], {
      c: o.c || 'ink',
      w: sw,
      a,
      wobble: 0.2,
    });
    drawChevronHead(S, mx, my, x2, y2, { c: o.c || 'ink', w: sw, a });
  }

  /** Activation intensity [0..1] for front feature-map cell (r, c) given semantic depth pattern. */
  function featureCellValue(pattern, r, c, rows, cols, S, seedKey) {
    const u = cols > 1 ? c / (cols - 1) : 0.5;
    const v = rows > 1 ? r / (rows - 1) : 0.5;
    const du = u - 0.5;
    const dv = v - 0.5;
    const rad = Math.hypot(du, dv) * 2; // 0 at center .. ~1.41 at corners
    if (pattern === 'mask') {
      // Organic asymmetric segmentation silhouette in c3 with soft boundary transition.
      const norm = (du / 0.4) ** 2 + (dv / 0.44) ** 2 + du * 0.24 - dv * 0.22;
      if (norm <= 0.96) return 0.92;
      if (norm <= 1.34) return 0.45;
      return 0.06;
    }
    if (pattern === 'blob' || pattern === 'code') {
      const b1 = Math.exp(-((u - 0.32) ** 2 + (v - 0.34) ** 2) / 0.09);
      const b2 = Math.exp(-((u - 0.72) ** 2 + (v - 0.7) ** 2) / 0.08);
      return clamp(Math.max(b1, 0.85 * b2), 0.08, 0.96);
    }
    if (pattern === 'ring') {
      const ring = Math.exp(-((rad - 0.68) ** 2) / 0.11);
      return clamp(0.12 + 0.82 * ring, 0.08, 0.94);
    }
    // 'edge': crisp oriented edge stripes across columns / diagonal
    const colStripe = c % 2 === 0 ? 0.78 : 0.14;
    const diagBoost = Math.abs(u - v) < 0.28 ? 0.2 : 0;
    const jit = (det01(S, `${seedKey}-${r}-${c}`) - 0.5) * 0.14;
    return clamp(colStripe + diagBoost + jit, 0.08, 0.94);
  }

  /** Pick depth pattern from semantic stage ('edge' -> 'ring' -> 'blob', or 'mask'). */
  function patternForDepth(rank, total, isDecoder, isMaskFinal) {
    if (isDecoder && rank === total - 1 && isMaskFinal) return 'mask';
    const u = total <= 1 ? 0 : (isDecoder ? (total - 1 - rank) : rank) / (total - 1);
    if (u < 0.34) return 'edge';
    if (u < 0.72) return 'ring';
    return 'blob';
  }

  /**
   * Draw one 3D feature-map stack with oblique top/right channel bevels and a registered grid front map.
   * All geometry stays strictly inside [x, x + fw + dx] x [y - dy, y + fh].
   */
  function drawFeatureStack(S, spec) {
    const {
      x, y, fw, fh, dx, dy,
      slabs, color, pattern, outlineW, alpha, seedKey, S: rngS,
    } = spec;

    // Guarantee each cell in front face is at least ~12 px wide and tall.
    const cols = clamp(Math.floor(fw / 13), 2, 5);
    const rows = clamp(Math.floor(fh / 13), 2, 5);
    const cw = fw / cols;
    const ch = fh / rows;

    withReg(S, () => {
      // Oblique top & right 3D bevels (non-overlapping polygons for depth channels).
      if (dx > 2 && dy > 1.5) {
        const topPoly = [
          [x, y],
          [x + dx, y - dy],
          [x + fw + dx, y - dy],
          [x + fw, y],
        ];
        const rightPoly = [
          [x + fw, y],
          [x + fw + dx, y - dy],
          [x + fw + dx, y + fh - dy],
          [x + fw, y + fh],
        ];
        S.poly(topPoly, {
          c: 'ink', fc: color, fill: 'solid', fillAlpha: 0.22 * alpha,
          w: clamp(outlineW * 0.72, 1.5, 2.4), sharp: true, wobble: 0, a: alpha,
        });
        S.poly(rightPoly, {
          c: 'ink', fc: color, fill: 'solid', fillAlpha: 0.36 * alpha,
          w: clamp(outlineW * 0.72, 1.5, 2.4), sharp: true, wobble: 0, a: alpha,
        });
        // Subtle channel slice lines along depth.
        const slices = clamp((slabs || 3) - 1, 1, 3);
        for (let k = 1; k <= slices; k++) {
          const u = k / (slices + 1);
          const ox = dx * u;
          const oy = -dy * u;
          S.line(x + ox, y + oy, x + fw + ox, y + oy, {
            c: 'ink', w: 1.0, a: 0.38 * alpha, wobble: 0,
          });
          S.line(x + fw + ox, y + oy, x + fw + ox, y + fh + oy, {
            c: 'ink', w: 1.0, a: 0.38 * alpha, wobble: 0,
          });
        }
      }

      // Front map cells (registered solid fills).
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const v = featureCellValue(pattern, r, c, rows, cols, rngS || S, seedKey);
          const fa = mix(0.06, pattern === 'mask' ? 0.84 : 0.78, v) * alpha;
          S.rect(x + c * cw, y + r * ch, cw, ch, {
            w: 0, fill: 'solid', fc: color, fillAlpha: fa, wobble: 0, a: alpha,
          });
        }
      }

      // Inner grid lines (1 px to 1.2 px, translucent ink).
      for (let c = 1; c < cols; c++) {
        const lx = x + c * cw;
        S.line(lx, y + 0.5, lx, y + fh - 0.5, {
          c: 'ink', w: 1.1, a: 0.38 * alpha, wobble: 0,
        });
      }
      for (let r = 1; r < rows; r++) {
        const ly = y + r * ch;
        S.line(x + 0.5, ly, x + fw - 0.5, ly, {
          c: 'ink', w: 1.1, a: 0.38 * alpha, wobble: 0,
        });
      }

      // Front outline frame.
      S.rect(x, y, fw, fh, {
        c: 'ink', fill: null, w: outlineW, wobble: 0.25, a: alpha,
      });
    });

    return {
      x,
      y: y - dy,
      w: fw + dx,
      h: fh + dy,
      front: { x, y, w: fw, h: fh },
      rows,
      cols,
      cw,
      ch,
    };
  }

  /** Draw a c3 receptive-field patch on stack A + cone lines to target cell on stack B. */
  function drawReceptiveCone(S, aFront, bFront, isDecoder, alpha, outlineW) {
    if (alpha <= 0.01) return null;
    const aCols = clamp(Math.floor(aFront.w / 13), 2, 5);
    const aRows = clamp(Math.floor(aFront.h / 13), 2, 5);
    const bCols = clamp(Math.floor(bFront.w / 13), 2, 5);
    const bRows = clamp(Math.floor(bFront.h / 13), 2, 5);
    const acw = aFront.w / aCols;
    const ach = aFront.h / aRows;
    const bcw = bFront.w / bCols;
    const bch = bFront.h / bRows;

    // Encoder: 2x2 (or 1x1 >= 12px) patch on A -> 1x1 cell on B.
    // Decoder: 1x1 cell on A -> 2x2 patch on B.
    let ax, ay, aw, ah, bx, by, bw, bh;
    if (!isDecoder) {
      const spanC = aCols >= 3 && acw >= 12 ? 2 : 1;
      const spanR = aRows >= 3 && ach >= 12 ? 2 : 1;
      ax = aFront.x + acw * Math.min(1, aCols - spanC);
      ay = aFront.y + ach * 0;
      aw = acw * spanC;
      ah = ach * spanR;
      bx = bFront.x + bcw * Math.floor(bCols / 2);
      by = bFront.y + bch * Math.floor(bRows / 2);
      bw = bcw;
      bh = bch;
    } else {
      ax = aFront.x + acw * (aCols - 1);
      ay = aFront.y + ach * Math.floor(aRows / 2);
      aw = acw;
      ah = ach;
      const spanC = bCols >= 3 ? 2 : 1;
      const spanR = bRows >= 3 ? 2 : 1;
      bx = bFront.x + bcw * Math.max(0, Math.floor((bCols - spanC) / 2));
      by = bFront.y + bch * Math.max(0, Math.floor((bRows - spanR) / 2));
      bw = bcw * spanC;
      bh = bch * spanR;
    }

    withReg(S, () => {
      S.rect(ax, ay, aw, ah, {
        c: 'c3', fc: 'c3', fill: 'solid', fillAlpha: 0.24 * alpha,
        w: clamp(outlineW * 0.85, 1.8, 2.5), wobble: 0, a: alpha,
      });
      S.rect(bx, by, bw, bh, {
        c: 'c3', fc: 'c3', fill: 'solid', fillAlpha: 0.28 * alpha,
        w: clamp(outlineW * 0.85, 1.8, 2.5), wobble: 0, a: alpha,
      });
      S.line(ax + aw, ay, bx + (isDecoder ? 0 : bw * 0.2), by, {
        c: 'c3', w: 1.4, a: 0.78 * alpha, wobble: 0,
      });
      S.line(ax + aw, ay + ah, bx + (isDecoder ? 0 : bw * 0.2), by + bh, {
        c: 'c3', w: 1.4, a: 0.78 * alpha, wobble: 0,
      });
    });

    return { ax, ay, aw, ah, bx, by, bw, bh };
  }

  /**
   * Draw an encoder or decoder pipeline of feature-map 3D stacks inside `box`.
   * Encoder shrinks spatial face & deepens stacks left->right; decoder mirrors it and
   * draws its final stack in c3 with a segmentation mask pattern.
   */
  function drawCodec(S, box, opts, isDecoder) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const sizes = Array.isArray(o.sizes) && o.sizes.length ? o.sizes : null;
    const N = clamp(sizes ? sizes.length : (o.stages || 3), 2, 5);
    const mainC = o.main || o.c || 'c1';
    const finalC = o.finalC || 'c3';
    const isMaskFinal = o.mask !== false;
    const outlineW = clamp(Math.min(box.w, box.h) * 0.013, 2.2, 3.0);
    const parts = {};
    const prefix = o.namePrefix || (isDecoder ? 'dec' : 'enc');

    // Compute per-stack geometry fitting cleanly inside [box.x, box.x + box.w] x [box.y, box.y + box.h].
    const slotGap = N > 2 ? clamp(box.w * 0.045, 10, 18) : clamp(box.w * 0.09, 14, 26);
    const usableW = Math.max(80, box.w - slotGap * (N - 1));

    // Squarish front faces that shrink with depth while 3D channel extrusion visibly deepens.
    const ranks = [];
    let weightSum = 0;
    for (let j = 0; j < N; j++) {
      const t = N > 1 ? (isDecoder ? (N - 1 - j) / (N - 1) : j / (N - 1)) : 0;
      const face = mix(box.h * 0.78, box.h * 0.42, t);
      const fh = clamp(face, 28, box.h - 14);
      const fw = clamp(face * 0.9, 28, box.w * 0.46);
      const dx = clamp(mix(box.h * 0.06, box.h * 0.22, t), 8, 46);
      const dy = clamp(dx * 0.55, 5, 24);
      const totalSpan = fw + dx;
      ranks.push({ j, t, fw, fh, dx, dy, totalSpan });
      weightSum += totalSpan;
    }

    // Scale uniformly if stacks + gaps exceed box.w, preserving relative dx growth and >= 26 px faces.
    const maxScale = weightSum > usableW ? usableW / weightSum : 1;
    let totalActual = slotGap * (N - 1);
    ranks.forEach((r) => {
      if (maxScale < 1) {
        r.fw = Math.max(26, r.fw * maxScale);
        r.dx = Math.max(6, r.dx * maxScale);
        r.dy = Math.max(4, r.dy * maxScale);
        r.fh = clamp(r.fh, 26, box.h - r.dy - 2);
        r.totalSpan = r.fw + r.dx;
      }
      totalActual += r.totalSpan;
    });

    const startX = box.x + Math.max(0, (box.w - totalActual) / 2);
    const cy = box.y + box.h / 2;
    let curX = startX;
    const fronts = [];

    for (let j = 0; j < N; j++) {
      const r = ranks[j];
      const topY = clamp(cy - (r.fh - r.dy) / 2, box.y + r.dy + 1, box.y + box.h - r.fh - 1);
      const stackC = isDecoder && j === N - 1 ? finalC : mainC;
      const pattern = patternForDepth(j, N, isDecoder, isMaskFinal);
      const sp = seg(q, (j / (N + 0.6)) * 0.72, Math.min(1, ((j + 1.2) / (N + 0.6)) * 0.78 + 0.2));

      addPart(parts, `${prefix}-stack-${j}`, 'stack', curX, topY - r.dy, r.fw + r.dx, r.fh + r.dy);
      parts[`${prefix}-stack-${j}`].front = { x: curX, y: topY, w: r.fw, h: r.fh, cx: curX + r.fw / 2 };

      if (q > 0.002 && sp > 0.01) {
        const res = drawFeatureStack(S, {
          x: curX,
          y: topY,
          fw: r.fw,
          fh: r.fh,
          dx: r.dx,
          dy: r.dy,
          slabs: 2 + Math.round(r.t * 3),
          color: stackC,
          pattern,
          outlineW,
          alpha: easeOut(sp),
          seedKey: `${prefix}-${o.seed || 0}-${j}`,
          S,
        });
        fronts.push(res.front);
      } else {
        fronts.push({ x: curX, y: topY, w: r.fw, h: r.fh });
      }
      curX += r.totalSpan + slotGap;
    }

    // One receptive-field link between first pair of adjacent stacks.
    if (fronts.length >= 2) {
      const pairIdx = isDecoder && fronts.length >= 3 ? fronts.length - 2 : 0;
      const aF = fronts[pairIdx];
      const bF = fronts[pairIdx + 1];
      addPart(parts, `${prefix}-rf`, 'receptive-field', aF.x, Math.min(aF.y, bF.y), bF.x + bF.w - aF.x, Math.max(aF.h, bF.h));
      const coneP = seg(q, 0.56, 0.98);
      if (q > 0.002 && coneP > 0.01) {
        drawReceptiveCone(S, aF, bF, isDecoder, easeOut(coneP), outlineW);
      }
    }

    return { parts };
  }

  /** Detailed encoder pipeline drawer. */
  Ink.detail.encoder = function encoder(S, box, opts) {
    return drawCodec(S, box, { ...(opts || {}), namePrefix: (opts && opts.namePrefix) || 'enc' }, false);
  };

  /** Detailed decoder pipeline drawer (mirror of encoder, c3 mask final stack). */
  Ink.detail.decoder = function decoder(S, box, opts) {
    return drawCodec(S, box, { ...(opts || {}), namePrefix: (opts && opts.namePrefix) || 'dec' }, true);
  };

  /**
   * Detailed U-Net drawer inside `box` (typically 1.4T x T).
   * Uses 2 levels when min(w/1.4, h) < 260 (small T), 3 levels at larger T.
   * Elbow arrows route down left -> across bottleneck -> up right, with dashed c3 skips.
   */
  Ink.detail.unet = function unet(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const mainC = o.main || o.c || 'c1';
    const skipC = o.skipC || 'c3';
    const approxT = Math.min(box.w / 1.4, box.h);
    const levels = o.levels === 2 || o.levels === 3 ? o.levels : (approxT >= 260 ? 3 : 2);
    const outlineW = clamp(approxT * 0.012, 2.0, 2.8);
    const parts = {};

    const marginX = clamp(box.w * 0.03, 6, 12);
    const marginY = clamp(box.h * 0.04, 6, 12);
    const innerW = Math.max(120, box.w - marginX * 2);
    const innerH = Math.max(100, box.h - marginY * 2);

    const nodes = [];
    if (levels === 2) {
      // 2 levels: top-left, bottom-center bottleneck, top-right.
      const fw0 = clamp(innerW * 0.21, 32, 76);
      const fh0 = clamp(innerH * 0.34, 30, 74);
      const dx0 = clamp(fw0 * 0.2, 7, 14);
      const dy0 = clamp(dx0 * 0.62, 4, 9);

      const fwb = clamp(innerW * 0.16, 28, 56);
      const fhb = clamp(innerH * 0.28, 28, 56);
      const dxb = clamp(fwb * 0.34, 10, 18);
      const dyb = clamp(dxb * 0.62, 6, 11);

      const lx = box.x + marginX + 2;
      const rx = box.x + box.w - marginX - 2 - (fw0 + dx0);
      const topY = box.y + marginY + dy0 + 2;
      const bx = box.x + box.w / 2 - (fwb + dxb * 0.5) / 2;
      const botY = box.y + box.h - marginY - fhb - 2;

      nodes.push(
        { id: 'unet-down-0', role: 'down', level: 0, x: lx, y: topY, fw: fw0, fh: fh0, dx: dx0, dy: dy0, slabs: 2, color: mainC, pattern: 'edge' },
        { id: 'unet-bottleneck', role: 'bot', level: 1, x: bx, y: botY, fw: fwb, fh: fhb, dx: dxb, dy: dyb, slabs: 4, color: mainC, pattern: 'blob' },
        { id: 'unet-up-0', role: 'up', level: 0, x: rx, y: topY, fw: fw0, fh: fh0, dx: dx0, dy: dy0, slabs: 2, color: skipC, pattern: 'mask' },
      );
    } else {
      // 3 levels: stepped U of 5 stacks.
      const rowH = innerH / 3;
      const specs = [
        { level: 0, scale: 1.0, inset: 0.0, dScale: 0.14, slabs: 2 },
        { level: 1, scale: 0.78, inset: 0.19, dScale: 0.3, slabs: 3 },
        { level: 2, scale: 0.62, inset: 0.5, dScale: 0.48, slabs: 4 },
      ];
      const baseFw = clamp(innerW * 0.175, 40, 74);
      const baseFh = clamp(rowH * 0.72, 36, 72);

      const mk = (id, role, sp, xPos, yPos, color, pattern) => {
        const fw = Math.max(28, baseFw * sp.scale);
        const fh = Math.max(28, baseFh * sp.scale);
        const dx = clamp(fw * sp.dScale, 7, 18);
        const dy = clamp(dx * 0.62, 5, 11);
        return { id, role, level: sp.level, x: xPos, y: yPos, fw, fh, dx, dy, slabs: sp.slabs, color, pattern };
      };

      const y0 = box.y + marginY + 12;
      const y1 = box.y + marginY + rowH + 10;
      const y2 = box.y + box.h - marginY - baseFh * specs[2].scale - 2;

      const s0 = specs[0], s1 = specs[1], s2 = specs[2];
      const lx0 = box.x + marginX;
      const rx0 = box.x + box.w - marginX - (baseFw * s0.scale + clamp(baseFw * s0.scale * s0.dScale, 7, 18));
      const lx1 = box.x + marginX + innerW * s1.inset;
      const rx1 = box.x + box.w - marginX - innerW * s1.inset - (baseFw * s1.scale + clamp(baseFw * s1.scale * s1.dScale, 7, 18));
      const bSpan = baseFw * s2.scale;
      const bx = box.x + box.w / 2 - bSpan / 2;

      nodes.push(
        mk('unet-down-0', 'down', s0, lx0, y0, mainC, 'edge'),
        mk('unet-down-1', 'down', s1, lx1, y1, mainC, 'ring'),
        mk('unet-bottleneck', 'bot', s2, bx, y2, mainC, 'blob'),
        mk('unet-up-1', 'up', s1, rx1, y1, mainC, 'ring'),
        mk('unet-up-0', 'up', s0, rx0, y0, skipC, 'mask'),
      );
    }

    const total = nodes.length;
    nodes.forEach((nd, i) => {
      addPart(parts, nd.id, 'stack', nd.x, nd.y - nd.dy, nd.fw + nd.dx, nd.fh + nd.dy);
      parts[nd.id].front = { x: nd.x, y: nd.y, w: nd.fw, h: nd.fh };
      if (q <= 0.002) return;
      const sp = seg(q, (i / (total + 1)) * 0.72, Math.min(1, ((i + 1.2) / (total + 1)) * 0.78 + 0.16));
      if (sp <= 0.01) return;
      drawFeatureStack(S, {
        x: nd.x,
        y: nd.y,
        fw: nd.fw,
        fh: nd.fh,
        dx: nd.dx,
        dy: nd.dy,
        slabs: nd.slabs,
        color: nd.color,
        pattern: nd.pattern,
        outlineW,
        alpha: easeOut(sp),
        seedKey: `unet-${o.seed || 0}-${nd.id}`,
        S,
      });
    });

    // Elbow connections along U: down-i bottom -> across -> next-left; bot-right -> across -> up bottom.
    const arrP = q > 0.002 ? seg(q, 0.36, 0.92) : 0;
    const arrW = clamp(outlineW * 0.85, 1.8, 2.5);
    const midIdx = Math.floor(nodes.length / 2);

    for (let i = 0; i < nodes.length - 1; i++) {
      const cur = nodes[i];
      const nxt = nodes[i + 1];
      const arrowId = `unet-flow-${i}`;
      if (i < midIdx) {
        // Straight DOWN from cur front bottom, then ACROSS right into nxt left.
        const sx = cur.x + cur.fw * 0.45;
        const sy = cur.y + cur.fh + 3;
        const ex = nxt.x - 4;
        const ey = nxt.y + nxt.fh * 0.55;
        addPart(parts, arrowId, 'elbow-arrow', sx, sy, Math.max(4, ex - sx), Math.max(4, ey - sy));
        if (arrP > 0.01) {
          drawElbowArrow(S, sx, sy, sx, ey, ex, ey, { c: 'ink', w: arrW, a: easeOut(arrP) });
        }
      } else {
        // Across RIGHT out of cur right bevel, then straight UP into nxt bottom.
        const sx = cur.x + cur.fw + cur.dx + 3;
        const sy = cur.y + cur.fh * 0.55;
        const ex = nxt.x + nxt.fw * 0.55;
        const ey = nxt.y + nxt.fh + 4;
        addPart(parts, arrowId, 'elbow-arrow', sx, ey, Math.max(4, ex - sx), Math.max(4, sy - ey));
        if (arrP > 0.01) {
          drawElbowArrow(S, sx, sy, ex, sy, ex, ey, { c: 'ink', w: arrW, a: easeOut(arrP) });
        }
      }
    }

    // Dashed c3 skip connections across matching encoder/decoder levels.
    const skipP = q > 0.002 ? seg(q, 0.58, 0.99) : 0;
    for (let lv = 0; lv < midIdx; lv++) {
      const leftNd = nodes[lv];
      const rightNd = nodes[nodes.length - 1 - lv];
      const sx = leftNd.x + leftNd.fw + leftNd.dx + 4;
      const ex = rightNd.x - 4;
      const sy = leftNd.y + leftNd.fh * 0.46;
      if (ex - sx >= 16) {
        addPart(parts, `unet-skip-${lv}`, 'skip-arrow', sx, sy - 6, ex - sx, 12);
        if (skipP > 0.01) {
          drawDashedArrow(S, sx, sy, ex, sy, {
            c: skipC,
            w: clamp(outlineW * 0.85, 1.8, 2.5),
            a: easeOut(skipP),
            dash: [9, 6],
          });
        }
      }
    }

    return { parts };
  };

  /**
   * Detailed layer column: registered unit cells tinted by seeded activation, 1.4 px separators.
   */
  Ink.detail.layer = function layer(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const mainC = o.main || o.c || 'c1';
    const n = o.cells != null ? clamp(Math.round(o.cells), 3, 10) : clamp(Math.floor(box.h / 16), 4, 8);
    const colW = clamp(box.w * 0.94, Math.min(box.w, 22), box.w);
    const colX = box.x + (box.w - colW) / 2;
    const cellH = box.h / n;
    const outlineW = clamp(Math.min(box.w * 0.045, box.h * 0.015), 2.2, 3.0);
    const seed = o.seed != null ? o.seed : 1;
    const parts = {};

    for (let i = 0; i < n; i++) {
      addPart(parts, `layer-unit-${i}`, 'unit', colX, box.y + i * cellH, colW, cellH);
    }

    if (q <= 0.002) return { parts };

    const cellP = easeOut(seg(q, 0, 0.82));
    withReg(S, () => {
      for (let i = 0; i < n; i++) {
        const raw = det01(S, `layer-${seed}-${i}`, seed);
        // Push contrast so some units look strongly lit and others quiet.
        const act = raw > 0.56 ? mix(0.62, 0.94, (raw - 0.56) / 0.44) : mix(0.06, 0.36, raw / 0.56);
        const cy0 = box.y + i * cellH;
        const cp = seg(q, (i / n) * 0.42, Math.min(1, (i / n) * 0.42 + 0.45));
        if (cp <= 0.01) continue;
        S.rect(colX, cy0, colW, cellH, {
          w: 0, fill: 'solid', fc: mainC, fillAlpha: mix(0.08, 0.82, act) * easeOut(cp),
          wobble: 0, a: easeOut(cp),
        });
      }
      if (cellP > 0.05) {
        for (let i = 1; i < n; i++) {
          const ly = box.y + i * cellH;
          S.line(colX + 1, ly, colX + colW - 1, ly, {
            c: 'ink', w: 1.4, a: 0.52 * cellP, wobble: 0,
          });
        }
        S.rect(colX, box.y, colW, box.h, {
          c: 'ink', fill: null, w: outlineW, r: 3, wobble: 0.25, a: cellP,
        });
      }
    });

    return { parts };
  };

  /**
   * Detailed bracketed vector column: registered cells tinted by |value|/maxAbs in main colour,
   * with digits centered inside each cell (or drawn via S.val ID prefix when provided).
   */
  Ink.detail.vector = function vector(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const mainC = o.main || o.c || 'c1';
    const values = Array.isArray(o.values) && o.values.length ? o.values : [0.4, 0.8, 0.2];
    const n = values.length;
    const dec = o.dec != null ? o.dec : 2;
    const maxAbs = Math.max(1e-6, ...values.map((v) => Math.abs(Number(v) || 0)));
    const parts = {};

    const outlineW = clamp(box.h * 0.013, 2.2, 3.0);
    const brkWing = clamp(box.w * 0.14, 10, 18);
    const brkGap = 6;
    const colX = box.x + brkGap;
    const colW = Math.max(24, box.w - brkGap * 2);
    const cellH = box.h / n;
    const vs = o.vs || Math.max(34, Math.min(Math.floor(cellH * 0.58), 40));

    for (let j = 0; j < n; j++) {
      addPart(parts, `vector-cell-${j}`, 'cell', colX, box.y + j * cellH, colW, cellH);
    }

    if (q <= 0.002) return { parts };

    const frameP = easeOut(seg(q, 0, 0.45));
    const cellP = easeOut(seg(q, 0.18, 0.88));
    const numP = o.valAlpha != null ? o.valAlpha : easeOut(seg(q, 0.28, 0.92));

    withReg(S, () => {
      // Cell swatches first: keep fillAlpha <= 0.44 (< 0.9) so covers/textOnLine stays completely clear.
      if (cellP > 0.01) {
        for (let j = 0; j < n; j++) {
          const mag = clamp(Math.abs(Number(values[j]) || 0) / maxAbs, 0, 1);
          const cy0 = box.y + j * cellH;
          S.rect(colX, cy0, colW, cellH, {
            w: 0, fill: 'solid', fc: mainC, fillAlpha: mix(0.08, 0.44, mag) * cellP,
            wobble: 0, a: cellP,
          });
        }
        // Subtle 1 px horizontal separators between cells. Use lines (not unfilled rect) to avoid frameRect.
        for (let j = 1; j < n; j++) {
          const ly = box.y + j * cellH;
          S.line(colX + 2, ly, colX + colW - 2, ly, {
            c: 'ink', w: 1.0, a: 0.34 * cellP, wobble: 0,
          });
        }
        // Faint top/bottom borders of column.
        S.line(colX + 2, box.y, colX + colW - 2, box.y, { c: 'ink', w: 1.0, a: 0.28 * cellP, wobble: 0 });
        S.line(colX + 2, box.y + box.h, colX + colW - 2, box.y + box.h, { c: 'ink', w: 1.0, a: 0.28 * cellP, wobble: 0 });
      }
    });

    // Square brackets wrapping the column (straight S.line bars).
    if (frameP > 0.01) {
      const lx = box.x + 2;
      const rx = box.x + box.w - 2;
      const top = box.y + 1;
      const bot = box.y + box.h - 1;
      const bSt = { c: 'ink', w: outlineW, a: frameP, draw: frameP, wobble: 0.25 };
      S.line(lx + brkWing, top, lx, top, bSt);
      S.line(lx, top, lx, bot, bSt);
      S.line(lx, bot, lx + brkWing, bot, bSt);
      S.line(rx - brkWing, top, rx, top, bSt);
      S.line(rx, top, rx, bot, bSt);
      S.line(rx, bot, rx - brkWing, bot, bSt);
    }

    // Center each number in its own cell.
    if (numP > 0.01) {
      const valOpts = {
        size: vs, c: o.valC || 'ink', anchor: 'middle', a: numP,
      };
      if (o.dec != null) valOpts.dec = o.dec;
      for (let j = 0; j < n; j++) {
        const cyJ = box.y + (j + 0.5) * cellH;
        const cxJ = colX + colW / 2;
        if (o.valPrefix && typeof S.val === 'function') {
          S.val(`${o.valPrefix}${j}`, cxJ, cyJ, valOpts);
        } else if (typeof S.label === 'function') {
          const txt = Number(values[j]).toFixed(dec);
          S.label(cxJ, cyJ, txt, {
            font: 'num', preserveCase: true, size: vs, c: o.valC || 'ink', anchor: 'middle', a: numP,
          });
        }
      }
    }

    return { parts };
  };

  /** True when S is the real V4 riso stage (Ink.micro.cell draws stock cells); false on pure-Node mocks. */
  function v4Stage(S) {
    return Boolean(Ink.micro && typeof Ink.micro.isRiso === 'function' && Ink.micro.isRiso(S));
  }
  /** Conservative S.tag pill width for a word (0.68 em per char + pill padding), so pills never touch. */
  const pillW = (str, size) => Math.max(2, String(str).length) * 0.68 * size + 60;
  /** A signed one-decimal value in [-0.9, 0.9], never 0, from a deterministic hash. */
  function signedVal(S, key, seed) {
    let v = Math.round((det01(S, key, seed) * 2 - 1) * 9) / 10;
    if (Math.abs(v) < 0.1) v = det01(S, key + '~', seed) > 0.5 ? 0.2 : -0.2;
    return v;
  }
  /**
   * Place pills of widths ws centred at xs (clamped to [x0, x1]) on 1 or 2 tiers: a pill goes to tier 1 only when
   * it would touch the previous tier-0 pill. Returns { cx: [], tier: [], tiers }.
   */
  function tierPills(xs, ws, x0, x1, gap, maxTiers) {
    const T = Math.max(1, maxTiers || 3);
    const cx = xs.map((x, i) => clamp(x, x0 + ws[i] / 2, Math.max(x0 + ws[i] / 2, x1 - ws[i] / 2)));
    const tier = [];
    const lastR = Array.from({ length: T }, () => -Infinity);
    cx.forEach((x, i) => {
      const l = x - ws[i] / 2;
      let t = lastR.findIndex((r) => l >= r + gap);
      if (t < 0) {
        // no tier is free: take the tier whose last pill ends first and slide right just enough to clear it
        t = lastR.indexOf(Math.min(...lastR));
        cx[i] = Math.min(x1 - ws[i] / 2, lastR[t] + gap + ws[i] / 2);
      }
      tier.push(t);
      lastR[t] = cx[i] + ws[i] / 2;
    });
    return { cx, tier, tiers: Math.max(...tier) + 1 };
  }

  /**
   * Detailed tokens (V5 locked B · token columns): each word is a Soft Pastel S.tag pill (rot 0) and drops a
   * vertical vector of signed values (Ink.micro.cell stock cells: crayon tint + polarity pip, digits when they fit).
   * Narrow boxes fall back to rows (pill left, horizontal strip right). Focus (`live`, optional `focused` index)
   * lights the pill + a C1 glow around its vector; the rest dims with the stage focus.
   * opts: { names|words, dims (4), values ([[...]] per word), focused, live, main|c (c1, positive), altC (c4,
   * negative / every other pill), fontSize, layout ('auto'|'columns'|'rows'), showValues (auto), stripGap, stripW,
   * preserveCase (true), q, seed }. Registers `token-<i>` (the pill) and `token-<i>/strip` (its vector).
   */
  Ink.detail.tokens = function tokens(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const names = Array.isArray(o.names || o.words) && (o.names || o.words).length
      ? (o.names || o.words)
      : ['the', 'cat'];
    const n = names.length;
    const mainC = o.main || o.c || 'c1';
    const altC = o.altC || 'c4';
    const fontSz = o.fontSize || clamp(Math.round(box.h * 0.2), 34, 42);
    const seed = o.seed != null ? o.seed : 3;
    const dims = Math.max(1, Math.round(o.dims || 4));
    const parts = {};
    const valOf = (i, k) => {
      const row = Array.isArray(o.values) ? o.values[i] : null;
      const v = row && Number.isFinite(Number(row[k])) ? Number(row[k]) : signedVal(S, `tok-${names[i]}-${k}`, seed);
      return v;
    };
    const maxAbs = Math.max(1e-6, ...names.flatMap((_, i) => Array.from({ length: dims }, (__, k) => Math.abs(valOf(i, k)))));
    const tagWs = names.map((w) => pillW(w, fontSz));
    const tagH = fontSz * 1.5;

    // ---- layout: columns when every pill fits its column (on 1 or 2 tiers), else rows ----
    const colW = box.w / Math.max(1, n);
    let layout = o.layout === 'columns' || o.layout === 'rows' ? o.layout : (o.stripW ? 'rows' : 'auto');
    const colXs = names.map((_, i) => box.x + colW * (i + 0.5));
    const tp0 = tierPills(colXs, tagWs, box.x, box.x + box.w, 10, 2);
    const tierOK = tp0.tiers === 1 || tagWs.every((w) => w <= colW * 2 - 14);
    const cellGap = 8;
    const headH = tagH * tp0.tiers + 14;
    const colCellH = (box.h - headH - cellGap * (dims - 1)) / dims;
    if (layout === 'auto') layout = tierOK && colCellH >= 14 && colW >= 30 ? 'columns' : 'rows';

    let geo;
    if (layout === 'columns') {
      const cw = clamp(Math.min(colW * 0.78, 140), 14, 140);
      const ch = clamp(colCellH, 12, 100);
      const y0 = box.y + headH;
      geo = names.map((_, i) => {
        const cx = tp0.cx[i];
        const tagCy = box.y + tagH * (tp0.tiers - tp0.tier[i] - 0.5);
        return {
          tag: [cx, tagCy],
          cells: Array.from({ length: dims }, (__, k) => ({ x: colXs[i] - cw / 2, y: y0 + k * (ch + cellGap), w: cw, h: ch })),
          strip: { x: colXs[i] - cw / 2, y: y0, w: cw, h: dims * ch + (dims - 1) * cellGap },
        };
      });
    } else {
      // rows (the pre-V5 geometry, kept so small block tiles and pure-Node tests stay identical)
      const step = box.h / Math.max(1, n);
      const maxLen = Math.max(2, ...names.map((w) => String(w).length));
      const tagW = maxLen * 0.68 * fontSz + 60;
      const stripGap = o.stripGap != null ? o.stripGap : 14;
      const cellW = o.stripW ? o.stripW / dims : clamp(Math.floor((box.w - tagW - stripGap - 4) / dims), 12, 18);
      const stripW = cellW * dims;
      const stripH = clamp(step * 0.44, 14, 24);
      const unitX = box.x + (box.w - (tagW + stripGap + stripW)) / 2;
      const stripX = unitX + tagW + stripGap;
      geo = names.map((_, i) => {
        const cy = box.y + step * (i + 0.5);
        return {
          tag: [unitX + tagW / 2, cy],
          tagBox: { x: unitX, y: cy - step * 0.36, w: tagW, h: step * 0.72 },
          cells: Array.from({ length: dims }, (__, k) => ({ x: stripX + k * cellW, y: cy - stripH / 2, w: cellW, h: stripH })),
          strip: { x: stripX, y: cy - stripH / 2, w: stripW, h: stripH },
        };
      });
    }

    geo.forEach((g, i) => {
      const tb = g.tagBox || { x: g.tag[0] - tagWs[i] / 2, y: g.tag[1] - tagH / 2, w: tagWs[i], h: tagH };
      addPart(parts, `token-${i}`, 'token', tb.x, tb.y, tb.w, tb.h);
      addPart(parts, `token-${i}/strip`, 'strip', g.strip.x, g.strip.y, Math.max(1, g.strip.w), Math.max(1, g.strip.h));
    });

    if (q <= 0.002) return { parts };

    const v4 = v4Stage(S);
    const c0 = geo[0].cells[0];
    const showVals = o.showValues != null ? Boolean(o.showValues) : layout === 'columns' && c0.w >= 88 && c0.h >= 44;
    const valSize = clamp(Math.round(Math.min(c0.w * 0.34, c0.h * 0.6)), 34, 40);

    for (let i = 0; i < n; i++) {
      const word = String(names[i]);
      const tp = seg(q, (i / Math.max(1, n)) * 0.42, Math.min(1, (i / Math.max(1, n)) * 0.42 + 0.45));
      if (tp <= 0.01) continue;
      const alpha = easeOut(tp);
      const liveI = o.live && typeof o.focused === 'number' ? o.focused === i : Boolean(o.live);
      const g = geo[i];
      const draw = () => {
        const pill = () => S.tag(g.tag[0], g.tag[1], word, {
          c: i % 2 === 0 ? mainC : altC, size: fontSz, rot: 0, a: alpha, live: liveI || undefined,
          preserveCase: o.preserveCase !== false,
        });
        if (liveI && v4) S.g({ live: true }, pill); else pill();
        if (v4) {
          const cells = () => g.cells.forEach((cb, k) => Ink.micro.cell(S, cb, valOf(i, k), {
            maxAbs, posC: mainC, negC: altC, a: alpha, active: liveI, showVal: showVals, dec: 1, size: valSize,
            r: Math.min(14, Math.min(cb.w, cb.h) * 0.22),
          }));
          if (liveI) S.g({ dim: false }, cells); else cells();
          if (liveI && typeof S.focusGlow === 'function') {
            const sb = g.strip, pad = 8;
            S.focusGlow({ x: sb.x - pad, y: sb.y - pad, w: sb.w + pad * 2, h: sb.h + pad * 2, r: Math.min(22, (sb.w + pad * 2) / 2) }, { tok: 'c3', live: 1, a: alpha });
          }
        } else {
          withReg(S, () => {
            g.cells.forEach((cb, k) => {
              const v = valOf(i, k);
              S.rect(cb.x, cb.y, cb.w, cb.h, {
                w: 0, fill: 'solid', fc: v >= 0 ? mainC : altC, fillAlpha: mix(0.12, 0.8, Math.abs(v) / maxAbs) * alpha,
                wobble: 0, a: alpha,
              });
            });
            S.rect(g.strip.x, g.strip.y, g.strip.w, g.strip.h, { c: liveI ? 'c3' : 'ink', fill: null, w: liveI ? 2.4 : 1.6, wobble: 0.15, a: alpha });
          });
        }
      };
      draw();
    }

    return { parts };
  };

  /**
   * Detailed attention/value matrix grid: registered cells tinted by value in main colour,
   * 1 px inner lines, keeping exact row/column label alignment and `_kind: 'cell'`.
   */
  Ink.detail.grid = function grid(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const mainC = o.main || o.c || 'c1';
    const values = Array.isArray(o.values) && o.values.length ? o.values : [[1, 0], [0.5, 0.5]];
    const rowsN = values.length;
    const colsN = Math.max(1, ...(values.map((r) => (Array.isArray(r) ? r.length : 0))));
    const cols = Array.isArray(o.cols) ? o.cols : null;
    const rows = Array.isArray(o.rows) ? o.rows : null;
    const gs = o.gs || 37;
    const hasCols = Boolean(cols && cols.length);
    const hasRows = Boolean(rows && rows.length);

    // Match blocks.js geometry so column and row headers preserve spacing verbatim.
    const rowW = hasRows ? Math.max(...rows.map((s) => String(s).length)) * 0.68 * gs + 20 : 0;
    const colH = hasCols ? gs + 16 : 0;
    const padL = o.padL != null ? o.padL : (hasRows ? rowW + 8 : 12);
    const padT = o.padT != null ? o.padT : (hasCols ? colH + 8 : 12);
    const padB = o.padB != null ? o.padB : 12;
    const gw = Math.max(24, box.w - padL - 12);
    const gh = Math.max(24, box.h - padT - padB);
    const gx0 = box.x + padL;
    const gy0 = box.y + padT;
    const cw = gw / colsN;
    const ch = gh / rowsN;
    const parts = {};

    for (let r = 0; r < rowsN; r++) {
      for (let c = 0; c < colsN; c++) {
        addPart(parts, `grid-${r}-${c}`, 'cell', gx0 + c * cw, gy0 + r * ch, cw, ch);
      }
    }

    if (q <= 0.002) return { parts };

    const qb = easeOut(seg(q, 0, 0.5));
    const qin = seg(q, 0.2, 1.0);

    // Outer card frame (matches existing grid container).
    if (o.outerFrame !== false && qb > 0.01) {
      S.rect(box.x, box.y, box.w, box.h, {
        c: 'ink', fc: 'ink', fill: 'solid', fillAlpha: 0.035, off: false, w: o.frameW || 'mark', draw: qb,
      });
    }

    // Column headers above matrix columns.
    if (hasCols && qin > 0.01) {
      cols.slice(0, colsN).forEach((s, ci) => {
        S.label(gx0 + (ci + 0.5) * cw, box.y + gs * 0.72, String(s), {
          size: gs, c: 'ink', _kind: 'cell', a: Math.min(1, qin * 2),
        });
      });
    }
    // Row headers left of matrix rows.
    if (hasRows && qin > 0.01) {
      rows.slice(0, rowsN).forEach((s, ri) => {
        S.label(box.x + 12, gy0 + (ri + 0.5) * ch, String(s), {
          size: gs, c: 'ink', anchor: 'start', _kind: 'cell', a: Math.min(1, qin * 2),
        });
      });
    }

    // Registered matrix cells + 1 px inner lines + crisp matrix border.
    const cellA = easeOut(qin);
    if (cellA > 0.01) {
      withReg(S, () => {
        for (let r = 0; r < rowsN; r++) {
          for (let c = 0; c < colsN; c++) {
            const v = clamp(Number((values[r] && values[r][c]) || 0), 0, 1);
            S.rect(gx0 + c * cw, gy0 + r * ch, cw, ch, {
              w: 0, fill: 'solid', fc: mainC, fillAlpha: mix(0.06, 0.84, v) * cellA,
              wobble: 0, a: cellA,
            });
          }
        }
        for (let c = 1; c < colsN; c++) {
          const lx = gx0 + c * cw;
          S.line(lx, gy0, lx, gy0 + gh, { c: 'ink', w: 1.0, a: 0.4 * cellA, wobble: 0 });
        }
        for (let r = 1; r < rowsN; r++) {
          const ly = gy0 + r * ch;
          S.line(gx0, ly, gx0 + gw, ly, { c: 'ink', w: 1.0, a: 0.4 * cellA, wobble: 0 });
        }
        S.rect(gx0, gy0, gw, gh, {
          c: 'ink', fill: null, w: 1.5, wobble: 0, a: 0.7 * cellA,
        });
      });
    }

    return { parts };
  };

  /**
   * Standalone layered neural-network drawer for slots (`Ink.detail.net`).
   * Draws layers of registered node circles tinted by seeded activation with 2.2 px outlines
   * and 1..2 px edges with width & alpha by seeded weight.
   */
  Ink.detail.net = function net(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const layers = Array.isArray(o.layers) && o.layers.length >= 2 ? o.layers : [3, 4, 2];
    const mainC = o.main || o.c || 'c1';
    const litSet = new Set(Array.isArray(o.lit) ? o.lit : []);
    const directed = Boolean(o.directed);
    const seed = o.seed != null ? o.seed : 5;
    const seedKey = String(o.seed != null ? o.seed : layers.join('-'));
    const parts = {};

    const L = layers.length;
    const maxCol = Math.max(...layers);
    const padX = clamp(box.w * 0.11, 16, 36);
    const padY = clamp(box.h * 0.11, 16, 36);
    const iw = Math.max(40, box.w - 2 * padX);
    const ih = Math.max(40, box.h - 2 * padY);
    const nr = clamp(Math.min(ih / (maxCol * 2.7), iw / (L * 3.4)), 7, 20);
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;

    const coords = [];
    const colOffsets = [];
    layers.forEach((cnt, ci) => {
      const x = cx + mix(-iw / 2, iw / 2, ci / (L - 1));
      const spanY = maxCol > 1 ? ih * ((cnt - 1) / (maxCol - 1)) : 0;
      colOffsets.push(coords.length);
      for (let ri = 0; ri < cnt; ri++) {
        const y = cy + (cnt === 1 ? 0 : mix(-spanY / 2, spanY / 2, ri / (cnt - 1)));
        const idx = coords.length;
        coords.push([x, y]);
        addPart(parts, `net-node-${ci}-${ri}`, 'node', x - nr, y - nr, nr * 2, nr * 2);
        parts[`net-node-${ci}-${ri}`].index = idx;
      }
    });

    const edges = [];
    for (let ci = 0; ci < L - 1; ci++) {
      for (let a = 0; a < layers[ci]; a++) {
        for (let b = 0; b < layers[ci + 1]; b++) {
          edges.push([colOffsets[ci] + a, colOffsets[ci + 1] + b]);
        }
      }
    }

    if (q <= 0.002) return { parts };

    const edgeP = seg(q, 0.34, 0.96);
    if (edgeP > 0.01 && edges.length > 0) {
      edges.forEach((e, idx) => {
        const a = coords[e[0]];
        const b = coords[e[1]];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dist = Math.hypot(dx, dy);
        if (dist <= nr * 2 + 4) return;
        const ux = dx / dist;
        const uy = dy / dist;
        const x0 = a[0] + ux * (nr + 3);
        const y0 = a[1] + uy * (nr + 3);
        const x1 = b[0] - ux * (nr + (directed ? 6 : 3));
        const y1 = b[1] - uy * (nr + (directed ? 6 : 3));
        const u = edges.length > 1 ? idx / (edges.length - 1) : 0;
        const ep = seg(edgeP, u * 0.62, u * 0.62 + 0.38);
        if (ep <= 0.01) return;
        const wt = det01(S, `net-e-${seedKey}-${e[0]}-${e[1]}`, seed);
        const ew = mix(1.0, 2.0, wt);
        const ea = mix(0.24, 0.88, wt) * ep;
        if (directed) S.arrow(x0, y0, x1, y1, { c: 'mute', w: ew, a: ea, draw: ep, wobble: 0.25 });
        else S.line(x0, y0, x1, y1, { c: 'mute', w: ew, a: ea, draw: ep, wobble: 0.25 });
      });
    }

    withReg(S, () => {
      coords.forEach(([nx, ny], i) => {
        const u = coords.length > 1 ? i / (coords.length - 1) : 0;
        const np = seg(q, u * 0.16, u * 0.16 + 0.18);
        if (np <= 0.01) return;
        const r = Math.max(6, nr * easeOut(np));
        const isLit = litSet.has(i);
        const act = det01(S, `net-n-${seedKey}-${i}`, seed);
        S.circle(nx, ny, r, {
          c: 'ink',
          fc: isLit ? 'c3' : mainC,
          fill: 'solid',
          fillAlpha: isLit ? 0.84 : mix(0.08, 0.78, act),
          w: 2.2,
          off: false,
          overshoot: 0,
          wobble: 0.3,
          a: Math.min(1, np * 1.6),
        });
      });
    });

    return { parts };
  };

  /**
   * Attention weights (V5 locked B · softmax split bar). The query word is a pill on top; ONE bar of length 1 is
   * split into a share per key word (share width = its normalised weight); each key pill sits over its own share
   * (2 tiers when shares are narrow) with a guide tick; the weight is printed under each share and a dim line
   * reads "sum = 1.00". The heaviest key (pill + share + number) is lit; the rest stays calm.
   * opts: { words, query (index | word), weights (normalised here), main|c (c1), altC (c4), arcC (c3: query +
   * highlight), colors, prompt (optional mute line above the query), showPrompt, showSum, fontSize, top (index to
   * light; default argmax, false = none), preserveCase (true), q, seed }.
   * Registers `token-<i>` (key pill), `token-<i>/strip` (its share of the bar), `arc-<qIdx>-<i>` (pill-to-share
   * link), plus `query`, `bar`.
   */
  Ink.detail.attention = function attention(S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(o.q, 0, 1) : 1;
    const words = Array.isArray(o.words) && o.words.length >= 2 ? o.words.map(String) : ['the', 'cat', 'sat'];
    const n = words.length;
    let qIdx = 0;
    if (typeof o.query === 'number' && Number.isFinite(o.query)) {
      qIdx = clamp(Math.round(o.query), 0, n - 1);
    } else if (typeof o.query === 'string') {
      const found = words.indexOf(o.query);
      if (found >= 0) qIdx = found;
    }

    const rawW = Array.isArray(o.weights) && o.weights.length === n
      ? o.weights.map((v) => Math.max(0, Number(v) || 0))
      : words.map((_, i) => (i === qIdx ? 0.25 : 0.75 / Math.max(1, n - 1)));
    const wSum = rawW.reduce((s, v) => s + v, 0);
    const weights = wSum > 1e-6 ? rawW.map((v) => v / wSum) : rawW.map(() => 1 / n);

    const mainC = o.main || o.c || 'c1';
    const altC = o.altC || 'c4';
    const arcC = o.arcC || 'c3';
    const cyc = (Array.isArray(o.colors) && o.colors.length ? o.colors : [mainC, altC, 'c2']).filter((c) => c !== arcC);
    const cycle = cyc.length ? cyc : [mainC];
    let ci = 0;
    const segC = words.map((_, i) => (i === qIdx ? arcC : cycle[ci++ % cycle.length]));
    let top = -1;
    if (o.top !== false) {
      top = typeof o.top === 'number' ? clamp(Math.round(o.top), 0, n - 1) : weights.reduce((b, v, i) => (v > weights[b] ? i : b), 0);
    }
    const parts = {};

    const fs = o.fontSize || clamp(Math.round(box.h * 0.13), 34, 42);
    const numSz = Math.max(34, fs - 2);
    const tagH = fs * 1.5 + 8;
    const padX = clamp(box.w * 0.05, 10, 80);
    const bx = box.x + padX, bw = Math.max(40, box.w - padX * 2);
    const segX = [];
    let acc = 0;
    weights.forEach((w) => { segX.push(bx + bw * acc); acc += w; });
    const mids = weights.map((w, i) => segX[i] + (bw * w) / 2);
    const tagWs = words.map((w) => pillW(w, fs));
    const tp = tierPills(mids, tagWs, box.x, box.x + box.w, 10);
    const numW = numSz * 0.6 * 4 + 8;
    const np = tierPills(mids, mids.map(() => numW), box.x, box.x + box.w, 6);

    // ---- vertical budget: query, key tiers, tick, bar, number tiers, [sum], [prompt]; drop prompt, then sum ----
    const tick = 18;
    const barH = clamp(box.h * 0.1, 24, 64);
    const numH = numSz * 1.25;
    const sumH = 58;
    const promptH = 34 * 1.3;
    const core = tagH + 10 + tagH * tp.tiers + tick + barH + 10 + numH * np.tiers;
    let showPrompt = Boolean(o.prompt) && o.showPrompt !== false;
    let showSum = o.showSum !== false;
    if (core + (showSum ? sumH : 0) + (showPrompt ? promptH : 0) > box.h) showPrompt = false;
    if (core + (showSum ? sumH : 0) > box.h) showSum = o.showSum === true;
    const total = core + (showSum ? sumH : 0) + (showPrompt ? promptH : 0);
    // spare height: half opens the gaps (query -> keys, tick, bar -> numbers, numbers -> sum), half centres the stack
    const gap = Math.min(70, Math.max(0, box.h - total) / 8);
    let y = box.y + Math.max(0, (box.h - total - gap * 4) / 2);
    const promptY = y + promptH / 2;
    if (showPrompt) y += promptH;
    const qCy = y + tagH / 2;
    y += tagH + 10 + gap;
    const keyTop = y;
    const keyCy = (i) => keyTop + tagH * (tp.tiers - tp.tier[i] - 0.5);
    y += tagH * tp.tiers + tick + gap;
    const barY = y;
    y += barH + 10 + gap;
    const numTop = y;
    const numCy = (i) => numTop + numH * (np.tier[i] + 0.5);
    y += numH * np.tiers + gap;
    const sumY = y + sumH * 0.45;

    const qW = pillW(words[qIdx], fs + 4);
    addPart(parts, 'query', 'query', box.x + box.w / 2 - qW / 2, qCy - tagH / 2, qW, tagH);
    addPart(parts, 'bar', 'bar', bx, barY, bw, barH);
    words.forEach((_, i) => {
      const kc = keyCy(i);
      addPart(parts, `token-${i}`, 'token', tp.cx[i] - tagWs[i] / 2, kc - tagH / 2, tagWs[i], tagH);
      addPart(parts, `token-${i}/strip`, 'strip', segX[i], barY, Math.max(1, bw * weights[i]), barH);
      addPart(parts, `arc-${qIdx}-${i}`, i === qIdx ? 'self' : 'link', Math.min(tp.cx[i], mids[i]) - 1, kc + tagH / 2,
        Math.max(2, Math.abs(tp.cx[i] - mids[i]) + 2), Math.max(2, barY - (kc + tagH / 2)));
    });

    if (q <= 0.002) return { parts };

    const v4 = v4Stage(S) && typeof S.bar === 'function';
    const baseP = easeOut(seg(q, 0, 0.45));
    const barP = easeOut(seg(q, 0.25, 0.96));
    const pc = o.preserveCase !== false;

    if (baseP > 0.01) {
      if (showPrompt) S.label(box.x + box.w / 2, promptY, String(o.prompt), { size: 34, c: 'mute', a: baseP, preserveCase: true });
      S.tag(box.x + box.w / 2, qCy, words[qIdx], { c: arcC, size: fs + 4, rot: 0, a: baseP, preserveCase: pc });
    }

    if (barP > 0.01) {
      if (v4) {
        S.bar(bx, barY, bw, barH, weights.map((w, i) => ({ frac: w * barP, c: segC[i], live: i === top ? 1 : undefined })), { ticks: false, a: baseP });
      } else {
        withReg(S, () => {
          weights.forEach((w, i) => {
            if (w * barP * bw < 0.5) return;
            S.rect(segX[i] * 1, barY, bw * w * barP, barH, { w: 0, fill: 'solid', fc: segC[i], fillAlpha: 0.8, wobble: 0, a: baseP });
          });
          S.rect(bx, barY, bw, barH, { c: 'ink', fill: null, w: 1.8, wobble: 0.15, a: baseP });
        });
      }
    }

    words.forEach((word, i) => {
      const ap = easeOut(seg(barP, (i / n) * 0.3, Math.min(1, (i / n) * 0.3 + 0.65)));
      if (ap <= 0.01) return;
      const lit = i === top;
      const draw = () => {
        const kc = keyCy(i);
        S.tag(tp.cx[i], kc, word, { c: segC[i], size: fs, rot: 0, a: ap, live: lit || undefined, preserveCase: pc });
        S.line(mids[i], kc + tagH / 2 + 2, mids[i], barY - 4, { c: 'mute', w: 2, a: ap, wobble: 0, noCut: true });
        S.label(np.cx[i], numCy(i), weights[i].toFixed(2), { size: numSz, font: 'num', c: lit ? arcC : 'ink', a: ap, preserveCase: true });
      };
      if (lit && v4) S.g({ live: true }, draw);
      else draw();
    });

    if (showSum && barP > 0.98) {
      const label = `sum = ${weights.reduce((s, v) => s + v, 0).toFixed(2)}`;
      if (v4 && typeof Ink.micro.dimLine === 'function') {
        Ink.micro.dimLine(S, bx, sumY, bx + bw, sumY, { label, witness: true, noCut: true });
      } else {
        S.line(bx, sumY, bx + bw, sumY, { c: 'mute', w: 2, wobble: 0 });
        S.label(bx + bw / 2, sumY + 26, label, { size: 34, c: 'mute', preserveCase: true });
      }
    }

    return { parts };
  };

  // ---------- Built-in blocks Integration (Ink.kindDraw) ----------

  function drawBlocksKind(kind, S, env) {
    const { b, bi, g, x, y, cx, cy, T, main, qb, qin, lp, keep } = env;
    if (qb <= 0.002 && qin <= 0.002) return;
    const p = Math.max(qb || 0, qin || 0);
    const box = { x, y, w: g.w, h: g.h };
    const seed = b && b.seed != null ? b.seed : bi + 1;
    const runKeep = typeof keep === 'function' ? keep : (fn) => fn();

    if (kind === 'encoder' || kind === 'decoder') {
      // In a right-to-left row (env.flip) the input end must face the incoming arrow: an encoder read right to left
      // is the decoder's picture with its sizes reversed, and back. Value ids keep the data's order.
      const flip = Boolean(env.flip), pic = flip ? (kind === 'encoder' ? 'decoder' : 'encoder') : kind;
      const sizes = Array.isArray(b.sizes) ? (flip ? [...b.sizes].reverse() : b.sizes) : null;
      let res = null;
      runKeep(() => {
        res = Ink.detail[pic](S, box, {
          sizes,
          stages: sizes ? sizes.length : 3,
          main,
          q: p,
          seed,
          namePrefix: `b${bi}_${kind === 'decoder' ? 'dec' : 'enc'}`,
        });
      });
      if (sizes && qin > 0.01) {
        const sizeY = cy + T / 2 + g.sizeGap + g.vs * 0.5;
        const margin = clamp(g.vs * 0.45, 14, 28);
        const stacks = res && res.parts ? Object.values(res.parts).filter((pt) => pt.kind === 'stack') : [];
        sizes.forEach((sz, j) => {
          const st = stacks[j];
          let sx = st && st.front ? st.front.cx : mix(x + g.w * 0.22, x + g.w * 0.78, sizes.length > 1 ? j / (sizes.length - 1) : 0.5);
          if (sizes.length === 2) {
            sx = j === 0
              ? clamp(sx, x + margin, cx - margin)
              : clamp(sx, cx + margin, x + g.w - margin);
          } else {
            sx = clamp(sx, x + margin, x + g.w - margin);
          }
          S.val(`b${bi}_s${flip ? sizes.length - 1 - j : j}`, sx, sizeY, {
            dec: 0, size: g.vs, c: 'ink', anchor: 'middle', a: Math.min(1, qin * 2), live: lp,
          });
        });
      }
      return;
    }

    if (kind === 'unet') {
      runKeep(() => Ink.detail.unet(S, box, { main, q: p, seed }));
      return;
    }

    if (kind === 'layer') {
      runKeep(() => Ink.detail.layer(S, box, { main, q: p, seed }));
      if (b.size != null && qin > 0.01) {
        S.val(`b${bi}_s`, cx, cy + g.h / 2 + g.sizeGap + g.vs * 0.5, {
          dec: 0, size: g.vs, c: 'ink', anchor: 'middle', a: Math.min(1, qin * 2), live: lp,
        });
      }
      return;
    }

    if (kind === 'vector') {
      runKeep(() => Ink.detail.vector(S, box, {
        values: b.values,
        dec: b.dec != null ? b.dec : undefined,
        vs: g.vs,
        main,
        valC: 'ink',
        valPrefix: `b${bi}_v`,
        valAlpha: qin > 0.01 ? Math.min(1, qin * 2) : 0,
        q: qb,
        seed,
      }));
      return;
    }

    if (kind === 'tokens') {
      runKeep(() => Ink.detail.tokens(S, box, {
        names: b.names,
        main,
        fontSize: g.ts || clamp(Math.round(T * 0.16), 37, 40),
        stripGap: g.stripGap,
        stripW: g.stripW,
        q: p,
        seed,
        live: lp,
      }));
      return;
    }

    if (kind === 'grid') {
      runKeep(() => Ink.detail.grid(S, box, {
        values: b.values,
        cols: b.cols,
        rows: b.rows,
        gs: g.gs,
        padL: g.rowW ? g.rowW + 8 : 12,
        padT: g.colH ? g.colH + 8 : 12,
        padB: g.padB != null ? g.padB : 12,
        main,
        q: p,
        frameW: 'mark',
      }));
    }
  }

  function tokensGeom(b, T, mf) {
    const names = Array.isArray(b.names) && b.names.length ? b.names : ['a'];
    const ts = Math.max(mf, 37, Math.min(40, Math.round(0.16 * T)));
    const maxTagW = Math.max(...names.map((s) => String(s).length)) * 0.68 * ts + 60;
    const stripGap = 14;
    const stripW = 4 * clamp(Math.round(T * 0.08), 13, 18);
    const w = Math.max(0.85 * T, maxTagW + stripGap + stripW + 8);
    const h = Math.max(0.84 * T, names.length * (ts * 1.48) + 18);
    return { w, h, inX: 0, outX: w, ts, maxTagW, stripGap, stripW, topOver: 0, botOver: 0, tileT: T };
  }

  ['encoder', 'decoder', 'unet', 'layer', 'vector', 'tokens', 'grid'].forEach((kind) => {
    if (typeof Ink.kindDraw === 'function') {
      const def = {
        draw(S, env) {
          drawBlocksKind(kind, S, env);
        },
      };
      if (kind === 'tokens') def.geom = tokensGeom;
      Ink.kindDraw(kind, def);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
