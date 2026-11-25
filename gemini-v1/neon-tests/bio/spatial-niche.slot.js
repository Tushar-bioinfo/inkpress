// Spatial niche (V3): how many T-cells sit inside radius r around a tumor crypt?
// A square tissue patch shows real anatomy: tumor crypts (columnar c1 epithelium around a paper lumen,
// ink nuclei on the basal side), stroma (mute collagen fibres + spindle fibroblast nuclei) and round
// c2 lymphocytes. The c4 niche ring (driver colour, same as the dial) grows; every T-cell inside it gets
// a thin c3 marker, and the count is the c3 hero readout. Palette tokens only, flat tints only
// (zero tone/dots/hatch), no random calls (deterministic hash only). Ink.micro is used when loaded (fig.html) and replaced by
// plain S pens when it is not (page bundle).
(function (global) {
  'use strict';
  const Ink = global.Ink;

  const GOLDEN = 2.399963229728653;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // ---------- local pen kit (Ink.micro first, plain S fallback) ----------
  function kit(S, box) {
    const MI = Ink.micro || null;
    const has = (k) => Boolean(MI && typeof MI[k] === 'function');
    return {
      // engine reset() keeps S._microOcc between frames: give this slot a fresh map per draw.
      scoped(fn) {
        if (!has('beginFrame')) return fn();
        const saved = S._microOcc;
        MI.beginFrame(S, { within: { x: box.x, y: box.y, w: box.w, h: box.h } });
        try { return fn(); } finally { S._microOcc = saved; }
      },
      label(text, x, y, o) {
        if (has('label')) return MI.label(S, text, [x, y], o);
        return S.label(x, y, text, { size: o.size, c: o.c, a: o.a, anchor: o.anchor || 'middle', font: o.font, preserveCase: true });
      },
      marker(cx, cy, r, o) {
        if (has('marker')) return MI.marker(S, { cx, cy, r }, o);
        S.g({ reg: true }, () => S.circle(cx, cy, r + 8, { c: o.c, w: 2.25, a: o.a, fill: null, wobble: 0, overshoot: 0 }));
        return null;
      },
      scaleBar(x, y, len, text, o) {
        if (has('scaleBar')) return MI.scaleBar(S, x, y, len, text, o);
        S.g({ reg: true }, () => {
          S.line(x, y, x + len, y, { c: o.c, w: 3, a: o.a, wobble: 0 });
          S.line(x, y - 8, x, y + 8, { c: o.c, w: 2, a: o.a, wobble: 0 });
          S.line(x + len, y - 8, x + len, y + 8, { c: o.c, w: 2, a: o.a, wobble: 0 });
        });
        S.label(x + len / 2, y - 24, text, { size: o.size, c: o.c, a: o.a, anchor: 'middle', font: 'num', preserveCase: true });
        return null;
      },
      reserve(b) { if (has('reserveBox')) MI.reserveBox(S, b); },
    };
  }

  // Closed ellipse polygon (rotation rot, radii rx, ry).
  function ellipsePts(cx, cy, rx, ry, rot, k) {
    const out = [];
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < k; i++) {
      const th = (Math.PI * 2 * i) / k;
      const lx = rx * Math.cos(th), ly = ry * Math.sin(th);
      out.push([cx + lx * c - ly * s, cy + lx * s + ly * c]);
    }
    return out;
  }

  Ink.slot('spatial-niche', {
    params: {
      r: { min: 25, max: 115, default: 35, dec: 0, unit: 'µm' },
    },
    schema: {
      type: 'object',
      req: {
        cells: { type: 'number', min: 10, max: 28, int: true },
        seed: { type: 'number', min: 1, max: 999, int: true },
        maxUm: { type: 'number', min: 100, max: 160 },
      },
    },
    compute(data, params) {
      const nT = Number(data.cells);
      const seed = Number(data.seed);
      const H = Number(data.maxUm); // half side of the square tissue patch (um)
      const r = Number(params.r);

      // Pure deterministic hash (Ink.hash01 when present; no random calls).
      const h01 = (key) => {
        if (typeof Ink.hash01 === 'function') return Ink.hash01(key, seed);
        let h = (2166136261 ^ seed) >>> 0;
        for (let i = 0; i < key.length; i++) {
          h ^= key.charCodeAt(i);
          h = Math.imul(h, 16777619) >>> 0;
        }
        h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
      };

      // Tumor crypts: the focal crypt at the origin + 3 peripheral crypts.
      const glands = [{ x: 0, y: 0, R: 26, id: 'g0' }];
      for (let k = 0; k < 3; k++) {
        const ang = -0.55 + k * 2.09 + (h01(`ga-${k}`) - 0.5) * 0.3;
        const d = H * 0.7;
        glands.push({ x: Math.cos(ang) * d, y: Math.sin(ang) * d, R: 20, id: `g${k + 1}` });
      }
      // Columnar epithelial cells of each crypt (wedges between lumen and basement membrane).
      for (const g of glands) {
        const n = Math.max(12, Math.round((2 * Math.PI * g.R * 0.72) / 5.4));
        const rot = h01(`${g.id}-rot`) * Math.PI;
        g.lumen = g.R * 0.4;
        g.cells = [];
        for (let j = 0; j < n; j++) {
          const a0 = rot + (j / n) * Math.PI * 2;
          const a1 = rot + ((j + 1) / n) * Math.PI * 2;
          g.cells.push({
            a0, a1,
            out: g.R * (0.95 + h01(`${g.id}-o${j}`) * 0.09),
            nucR: g.R * (0.7 + h01(`${g.id}-n${j}`) * 0.1),
          });
        }
      }
      const clearOfGlands = (x, y, pad) => glands.every((g) => Math.hypot(x - g.x, y - g.y) >= g.R + pad);
      const inField = (x, y, pad) => Math.abs(x) <= H - pad && Math.abs(y) <= H - pad;

      // Lymphocytes: fixed distances (so the count grows monotonically with r), angle searched
      // deterministically for free stroma (clear of crypts, of each other, inside the patch).
      const tcells = [];
      const dLo = 34, dHi = H * 1.22;
      for (let i = 0; i < nT; i++) {
        const d = dLo + ((i + 0.5) / nT) * (dHi - dLo) + (h01(`td-${i}`) - 0.5) * 3;
        const base = i * GOLDEN + (h01(`ta-${i}`) - 0.5) * 0.5;
        let best = null, bestScore = -Infinity;
        for (let k = 0; k < 24; k++) {
          const ang = base + k * 0.262;
          const x = Math.cos(ang) * d, y = Math.sin(ang) * d;
          if (!inField(x, y, 9)) continue;
          let clear = Infinity;
          for (const g of glands) clear = Math.min(clear, Math.hypot(x - g.x, y - g.y) - g.R - 8);
          for (const t of tcells) clear = Math.min(clear, Math.hypot(x - t.x, y - t.y) - 17);
          if (clear >= 0) { best = { x, y }; break; }
          if (clear > bestScore) { bestScore = clear; best = { x, y }; }
        }
        if (!best) continue;
        tcells.push({ id: i, x: best.x, y: best.y, d, inside: d <= r });
      }

      // Stroma: spindle fibroblast nuclei + wavy collagen fibres in the free space.
      const fibro = [];
      for (let i = 0; i < 14 && fibro.length < 9; i++) {
        const x = (h01(`fx-${i}`) * 2 - 1) * (H - 14);
        const y = (h01(`fy-${i}`) * 2 - 1) * (H - 14);
        if (!clearOfGlands(x, y, 9)) continue;
        if (tcells.some((t) => Math.hypot(x - t.x, y - t.y) < 15)) continue;
        fibro.push({ x, y, rot: h01(`fr-${i}`) * Math.PI });
      }
      const fibres = [];
      for (let i = 0; i < 11; i++) {
        const x0 = (h01(`cx-${i}`) * 2 - 1) * (H - 8);
        const y0 = (h01(`cy-${i}`) * 2 - 1) * (H - 8);
        const ang = h01(`ca-${i}`) * Math.PI;
        const len = 46 + h01(`cl-${i}`) * 40;
        const ux = Math.cos(ang), uy = Math.sin(ang);
        let seg = [];
        for (let s = 0; s <= 16; s++) {
          const t = (s / 16 - 0.5) * len;
          const wv = Math.sin(s * 0.9 + i) * 2.4;
          const x = x0 + ux * t - uy * wv, y = y0 + uy * t + ux * wv;
          if (inField(x, y, 4) && clearOfGlands(x, y, 4)) seg.push([x, y]);
          else { if (seg.length > 2) fibres.push(seg); seg = []; }
        }
        if (seg.length > 2) fibres.push(seg);
      }

      const immune = tcells.filter((t) => t.inside).length;
      return {
        nums: {
          immune: { value: immune, dec: 0, unit: '', shown: true },
          r: { value: r, dec: 0, unit: ' µm', shown: true },
        },
        readout: 'immune',
        readoutLabel: 'N_{\\mathrm{T}}',
        steps: [],
        broken: false,
        items: [],
        meta: { H, r, glands, tcells, fibro, fibres, immune },
      };
    },

    draw(S, box, fig, state) {
      const m = state.computed.meta;
      const ctx = (fig && fig.ctx) || {};
      const fs = Math.max(34, ctx.minFont || 34, box.w < 640 ? 34 : 38);
      const rev = state.reveal != null ? state.reveal : 1;
      const K = kit(S, box);

      const pTis = clamp01(rev * 2.2);
      const pT = clamp01((rev - 0.2) * 2.6);
      const pRing = clamp01((rev - 0.4) * 2.6);
      const pMk = clamp01((rev - 0.58) * 2.6);

      // Layout: legend band | square tissue patch | scale + radius band.
      const topBand = fs * 1.6;
      const botBand = fs * 2.05;
      const side = Math.max(160, Math.min(box.w - 24, box.h - topBand - botBand));
      const fx0 = box.x + (box.w - side) / 2;
      const fy0 = box.y + topBand + Math.max(0, (box.h - topBand - botBand - side) / 2);
      const cx = fx0 + side / 2, cy = fy0 + side / 2;
      const k = side / 2 / m.H; // px per um
      const P = (xu, yu) => [cx + xu * k, cy + yu * k];

      K.scoped(() => {
        // 1. Tissue patch: paper2 section with a crisp registered border.
        S.g({ reg: true, a: pTis }, () => {
          S.rect(fx0, fy0, side, side, { c: 'ink', fc: 'paper2', fill: 'solid', fillAlpha: 1, w: 2.5, r: 14, wobble: 0 });

          // Stroma: collagen fibres + spindle fibroblast nuclei.
          for (const f of m.fibres) {
            S.path(f.map(([x, y]) => P(x, y)), { c: 'mute', w: 1.5, a: 0.5, wobble: 0 });
          }
          for (const f of m.fibro) {
            const [x, y] = P(f.x, f.y);
            S.path(ellipsePts(x, y, 6.5 * k, 1.5 * k, f.rot, 12), {
              closed: true, c: 'ink', fc: 'ink', fill: 'solid', fillAlpha: 0.55, w: 1, a: 0.7, wobble: 0,
            });
          }

          // Niche disk: flat c4 tint under the cells (no halftone).
          if (pRing > 0.01) {
            S.circle(cx, cy, m.r * k, { c: 'c4', fc: 'c4', fill: 'solid', fillAlpha: 0.07, w: 0, a: pRing, wobble: 0, overshoot: 0 });
          }

          // Tumor crypts: basement membrane, columnar c1 cells, basal ink nuclei, open paper lumen.
          for (const g of m.glands) {
            const [gx, gy] = P(g.x, g.y);
            S.circle(gx, gy, (g.R + 1.4) * k, { c: 'ink', w: 1.5, a: 0.55, fill: null, wobble: 0, overshoot: 0 });
            for (const c of g.cells) {
              const am = (c.a0 + c.a1) / 2;
              const pts = [
                [gx + Math.cos(c.a0) * g.lumen * k, gy + Math.sin(c.a0) * g.lumen * k],
                [gx + Math.cos(c.a1) * g.lumen * k, gy + Math.sin(c.a1) * g.lumen * k],
                [gx + Math.cos(c.a1) * c.out * k, gy + Math.sin(c.a1) * c.out * k],
                [gx + Math.cos(am) * (c.out + 0.8) * k, gy + Math.sin(am) * (c.out + 0.8) * k],
                [gx + Math.cos(c.a0) * c.out * k, gy + Math.sin(c.a0) * c.out * k],
              ];
              S.path(pts, { closed: true, c: 'c1', fc: 'c1', fill: 'solid', fillAlpha: 0.3, w: 1.25, a: 0.85, wobble: 0 });
              const nx = gx + Math.cos(am) * c.nucR * k, ny = gy + Math.sin(am) * c.nucR * k;
              S.path(ellipsePts(nx, ny, 2.9 * k, 1.25 * k, am, 10), {
                closed: true, c: 'ink', fc: 'ink', fill: 'solid', fillAlpha: 0.85, w: 1, wobble: 0,
              });
            }
            S.circle(gx, gy, g.lumen * 0.92 * k, { c: 'c1', fc: 'paper', fill: 'solid', fillAlpha: 1, w: 1.25, a: 0.9, wobble: 0, overshoot: 0 });
          }
        });

        // 2. Lymphocytes (T-cells): dense round c2 nucleus + thin cytoplasm rim; outside the niche = dim.
        if (pT > 0.01) {
          S.g({ reg: true }, () => {
            for (const t of m.tcells) {
              const [x, y] = P(t.x, t.y);
              const a = pT * (t.inside ? 1 : 0.4);
              S.circle(x, y, 4.6 * k, { c: 'c2', fc: 'c2', fill: 'solid', fillAlpha: 0.22, w: 1.5, a, wobble: 0, overshoot: 0 });
              S.circle(x, y, 3.3 * k, { c: 'c2', fc: 'c2', fill: 'solid', fillAlpha: 0.92, w: 1, a, wobble: 0, overshoot: 0 });
            }
          });
        }

        // 3. Niche ring (c4 = the dial) + radius line from the focal crypt centre.
        if (pRing > 0.01) {
          const rPx = m.r * k;
          const ang = -Math.PI * 0.23;
          const ex = cx + Math.cos(ang) * rPx, ey = cy + Math.sin(ang) * rPx;
          S.g({ reg: true }, () => {
            S.circle(cx, cy, rPx, { c: 'c4', w: 3, dash: '14 9', fill: null, a: pRing, wobble: 0, overshoot: 0 });
            S.line(cx, cy, ex, ey, { c: 'c4', w: 2.5, a: pRing, wobble: 0, draw: pRing });
            const nx = -Math.sin(ang) * 9, ny = Math.cos(ang) * 9;
            S.line(ex - nx, ey - ny, ex + nx, ey + ny, { c: 'c4', w: 2.5, a: pRing, wobble: 0 });
            S.dot(cx, cy, 5.5, { c: 'c4', fc: 'c4', fill: 'solid', a: pRing });
          });
        }

        // 4. Counted T-cells: thin two-pass c3 marker (same colour as the hero count).
        if (pMk > 0.01) {
          for (const t of m.tcells) {
            if (!t.inside) continue;
            const [x, y] = P(t.x, t.y);
            K.marker(x, y, 4.6 * k + 1, { kind: 'circle', c: 'c3', a: pMk });
          }
        }

        // 5. Legend band above the patch: T-CELL glyph + TUMOR glyph (names only, no sentence).
        const ly = box.y + topBand * 0.45;
        const gR = 12;
        const chW = fs * 0.7; // label-font advance estimate (tracked caps)
        const w1 = gR * 2 + 14 + 6 * chW, w2 = gR * 2 + 16 + 5 * chW, gapL = 44;
        const lx1 = cx - (w1 + gapL + w2) / 2, lx2 = lx1 + w1 + gapL;
        S.g({ reg: true, a: pTis }, () => {
          S.circle(lx1 + gR, ly, gR * 1.35, { c: 'c2', fc: 'c2', fill: 'solid', fillAlpha: 0.22, w: 1.5, wobble: 0, overshoot: 0 });
          S.circle(lx1 + gR, ly, gR, { c: 'c2', fc: 'c2', fill: 'solid', fillAlpha: 0.92, w: 1, wobble: 0, overshoot: 0 });
          S.path(ellipsePts(lx2 + gR, ly, gR * 1.3, gR * 1.05, 0.3, 14), {
            closed: true, c: 'c1', fc: 'c1', fill: 'solid', fillAlpha: 0.3, w: 1.5, wobble: 0,
          });
          S.path(ellipsePts(lx2 + gR, ly, gR * 0.62, gR * 0.36, 0.3, 10), {
            closed: true, c: 'ink', fc: 'ink', fill: 'solid', fillAlpha: 0.85, w: 1, wobble: 0,
          });
        });
        K.label('T-CELL', lx1 + gR * 2 + 14, ly, { size: fs, c: 'c2', anchor: 'start', font: 'label', a: pTis, fixed: true });
        K.label('TUMOR', lx2 + gR * 2 + 16, ly, { size: fs, c: 'c1', anchor: 'start', font: 'label', a: pTis, fixed: true });

        // 6. Scale band: 50 um bar (left) + live radius value (right, c4 like the ring and dial).
        const barY = fy0 + side + fs * 1.5;
        const barLen = 50 * k;
        K.scaleBar(fx0 + 6, barY, barLen, '50 µm', { c: 'ink', a: pTis, size: 34, labelDy: -26 });
        S.withNums(state.computed, () => {
          S.val('r', fx0 + side - 4, barY - 12, { size: fs, c: 'c4', anchor: 'end', pre: 'r ', a: Math.max(pTis * 0.6, pRing) });
        });
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
