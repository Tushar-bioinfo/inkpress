(function (global) { // detail-tissue: detailed specimens (colon tissue, cells, digit/labels) and image, map, field, mask drawers.
  'use strict';
  const Ink = global.Ink;
  if (!Ink) return;

  const OBJ_COLS = ['cat1', 'cat4', 'cat2', 'cat3'];   // category shades: instances part by lightness too
  const DIGIT = [
    [0, 1, 1, 1, 1, 1, 0],
    [0, 1, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 0, 0],
    [0, 0, 0, 0, 0, 1, 0],
    [0, 0, 0, 0, 0, 1, 0],
    [0, 1, 0, 0, 0, 1, 0],
    [0, 0, 1, 1, 1, 0, 0],
  ];

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const pad2 = (n) => (n < 10 ? '0' + n : String(n));

  function mulberry32(seed) {
    let a = (seed | 0) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ellPts(cx, cy, rx, ry, ang, k) {
    const c = Math.cos(ang), s = Math.sin(ang), n = k || 16;
    return Array.from({ length: n }, (_, i) => {
      const t = (2 * Math.PI * i) / n;
      const x = rx * Math.cos(t), y = ry * Math.sin(t);
      return [cx + x * c - y * s, cy + x * s + y * c];
    });
  }

  // Polygon area-weighted centroid (falls back to vertex mean if degenerate).
  function polyCentroid(pts) {
    if (!pts || !pts.length) return [0.5, 0.5];
    let a2 = 0, cx = 0, cy = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n];
      const cr = x0 * y1 - x1 * y0;
      a2 += cr;
      cx += (x0 + x1) * cr;
      cy += (y0 + y1) * cr;
    }
    if (Math.abs(a2) < 1e-10) {
      return [
        pts.reduce((s, p) => s + p[0], 0) / pts.length,
        pts.reduce((s, p) => s + p[1], 0) / pts.length,
      ];
    }
    return [cx / (3 * a2), cy / (3 * a2)];
  }

  function polyBBox(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function pointInPoly(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // Sutherland-Hodgman clip against a linear half-plane: dot([x, y], [nx, ny]) <= d.
  function clipHalfPlane(pts, nx, ny, d) {
    if (!pts || pts.length < 3) return [];
    const out = [];
    for (let i = 0, n = pts.length; i < n; i++) {
      const A = pts[i], B = pts[(i + 1) % n];
      const dA = nx * A[0] + ny * A[1] - d;
      const dB = nx * B[0] + ny * B[1] - d;
      const inA = dA <= 1e-9, inB = dB <= 1e-9;
      if (inA && inB) {
        out.push(B);
      } else if (inA && !inB) {
        const u = dA / (dA - dB);
        out.push([A[0] + u * (B[0] - A[0]), A[1] + u * (B[1] - A[1])]);
      } else if (!inA && inB) {
        const u = dA / (dA - dB);
        out.push([A[0] + u * (B[0] - A[0]), A[1] + u * (B[1] - A[1])]);
        out.push(B);
      }
    }
    return out;
  }

  function clipPolyUnit(pts) {
    let p = pts;
    p = clipHalfPlane(p, -1, 0, 0);    // x >= 0
    p = clipHalfPlane(p, 1, 0, 1);     // x <= 1
    p = clipHalfPlane(p, 0, -1, 0);    // y >= 0
    p = clipHalfPlane(p, 0, 1, 1);     // y <= 1
    return p;
  }

  // Clip an open polyline to [0, 1]^2, returning array of connected sub-polylines.
  function clipSegmentUnit(a, b) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const checks = [[-dx, a[0]], [dx, 1 - a[0]], [-dy, a[1]], [dy, 1 - a[1]]];
    for (let i = 0; i < 4; i++) {
      const p = checks[i][0], q = checks[i][1];
      if (Math.abs(p) < 1e-12) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
        else { if (r < t0) return null; if (r < t1) t1 = r; }
      }
    }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }

  function clipPolylineUnit(pts) {
    if (!pts || pts.length < 2) return [];
    const pieces = [];
    let cur = [];
    for (let i = 1; i < pts.length; i++) {
      const seg = clipSegmentUnit(pts[i - 1], pts[i]);
      if (!seg) {
        if (cur.length >= 2) pieces.push(cur);
        cur = [];
        continue;
      }
      if (!cur.length) cur.push(seg[0], seg[1]);
      else if (Math.hypot(cur[cur.length - 1][0] - seg[0][0], cur[cur.length - 1][1] - seg[0][1]) < 1e-5) {
        cur.push(seg[1]);
      } else {
        if (cur.length >= 2) pieces.push(cur);
        cur = [seg[0], seg[1]];
      }
    }
    if (cur.length >= 2) pieces.push(cur);
    return pieces;
  }

  // Extract visible arcs along a closed loop strictly inside [0, 1]^2 (excluding box boundaries).
  function clipClosedStrokeArcs(pts) {
    if (!pts || pts.length < 3) return [];
    const ring = pts.concat([pts[0]]);
    const arcs = clipPolylineUnit(ring);
    if (arcs.length >= 2) {
      const first = arcs[0][0], last = arcs[arcs.length - 1][arcs[arcs.length - 1].length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-5) {
        arcs[0] = arcs.pop().slice(0, -1).concat(arcs[0]);
      }
    }
    return arcs;
  }

  // ---------- Geometry Builders (Pure, Seeded, 0..1 Coordinates) ----------

  function buildCrypt(cx, cy, R, seed, id, N, minSemi, lumenRatio) {
    const r = mulberry32(seed);
    const p1 = r() * 6.28, p2 = r() * 6.28, rot = r() * 6.28;
    const rL = (t) => R * lumenRatio * (1 + 0.14 * Math.sin(3 * t + p1) + 0.06 * Math.sin(5 * t + p2));
    const rM = (t) => R * (1 + 0.035 * Math.sin(2 * t + p2) + 0.025 * Math.sin(4 * t + p1));
    const P = (t, rr) => [cx + rr * Math.cos(t + rot), cy + rr * Math.sin(t + rot)];

    const K = 64;
    const lumenRaw = Array.from({ length: K }, (_, k) => { const t = (2 * Math.PI * k) / K; return P(t, rL(t)); });
    const membraneRaw = Array.from({ length: K }, (_, k) => { const t = (2 * Math.PI * k) / K; return P(t, rM(t)); });
    const membraneClip = clipPolyUnit(membraneRaw);
    const lumenClip = clipPolyUnit(lumenRaw);
    const membraneArcs = clipClosedStrokeArcs(membraneRaw);
    const lumenArcs = clipClosedStrokeArcs(lumenRaw);
    const visCenter = membraneClip.length >= 3 ? polyCentroid(membraneClip) : [clamp(cx, 0, 1), clamp(cy, 0, 1)];

    const w = (2 * Math.PI) / N;
    const b = Array.from({ length: N }, (_, i) => i * w + (r() - 0.5) * w * 0.24);
    const cells = [];
    for (let i = 0; i < N; i++) {
      const t0 = b[i], t1 = i + 1 < N ? b[i + 1] : b[0] + 2 * Math.PI, tm = (t0 + t1) / 2;
      const band = rM(tm) - rL(tm), goblet = (i + seed) % 3 === 0;
      const f = goblet ? 0.85 : 0.70 + r() * 0.10, rr = rL(tm) + f * band, cw = rr * (t1 - t0);
      const [nx, ny] = P(tm, rr);
      const rxRaw = goblet ? band * 0.075 : band * 0.125;
      const ryRaw = goblet ? Math.min(cw * 0.30, R * 0.055) : Math.min(cw * 0.26, R * 0.055);
      const rx = Math.max(minSemi, rxRaw);
      const ry = Math.max(minSemi, ryRaw);
      const nPts = ellPts(nx, ny, rx, ry, tm + rot, 14);
      const nBox = polyBBox(nPts);
      // Only treat nuclei wholly inside the patch as instances so border cuts never leave < 12 px slivers.
      const inPatch = nBox.x >= 0.004 && nBox.x + nBox.w <= 0.996 && nBox.y >= 0.004 && nBox.y + nBox.h <= 0.996;
      const [ncx, ncy] = polyCentroid(nPts);
      const cid = `${id}/cell-${pad2(i + 1)}`;
      const nucleus = {
        id: `${cid}/nucleus`,
        cx: ncx,
        cy: ncy,
        rx,
        ry,
        pts: nPts,
        box: nBox,
        inPatch,
        goblet,
        dabPos: !goblet && ((i * 7 + seed) % 11 < 4),
      };

      let mucin = null;
      if (goblet) {
        const rg = rL(tm) + 0.31 * band, [gx, gy] = P(tm, rg);
        const mPts = ellPts(gx, gy, Math.max(minSemi, band * 0.17), Math.max(minSemi * 0.9, Math.min(rg * (t1 - t0) * 0.42, band * 0.16)), tm + rot, 14);
        const mBox = polyBBox(mPts);
        if (mBox.x >= 0.003 && mBox.x + mBox.w <= 0.997 && mBox.y >= 0.003 && mBox.y + mBox.h <= 0.997) {
          mucin = mPts;
        }
      }
      const e0 = P(t0, rL(t0)), e2 = P(t0, rM(t0)), e1 = P(t0 + (r() - 0.5) * w * 0.12, (rL(t0) + rM(t0)) / 2);
      const edgePieces = clipPolylineUnit([e0, e1, e2]);
      const [acx, acy] = P(tm, rL(tm) + 0.24 * band);
      cells.push({
        id: cid,
        cx: ncx,
        cy: ncy,
        apical: [acx, acy],
        goblet,
        nucleus,
        mucin,
        edgePieces,
      });
    }
    return {
      id,
      cx,
      cy,
      visCx: visCenter[0],
      visCy: visCenter[1],
      R,
      lumen: lumenClip.length >= 3 ? lumenClip : null,
      lumenArcs,
      membrane: membraneClip.length >= 3 ? membraneClip : null,
      membraneArcs,
      cells,
    };
  }

  function buildTissueSpecimen(opts) {
    const size = Math.max(80, Number(opts && opts.size) || 500);
    const seed = opts && opts.seed != null ? Number(opts.seed) : 7;
    const stain = (opts && opts.stain) || 'he';
    // 6.3 / size guarantees every key feature oval is >= 12.6 px wide and high on the stage.
    const minSemi = 6.3 / size;

    let specs, nFibre, nFibro, nLymph, lumenRatio;
    if (size >= 380) {
      lumenRatio = 0.30;
      specs = [
        [0.50, 0.50, 0.33, seed, 'crypt-1', 20],
        [-0.06, 0.10, 0.27, seed + 11, 'crypt-2', 20],
        [1.05, 0.20, 0.26, seed + 23, 'crypt-3', 20],
        [0.10, 1.07, 0.29, seed + 37, 'crypt-4', 20],
        [0.98, 1.02, 0.25, seed + 41, 'crypt-5', 20],
      ];
      nFibre = 10; nFibro = 16; nLymph = 26;
    } else if (size >= 250) {
      lumenRatio = 0.28;
      specs = [
        [0.50, 0.50, 0.34, seed, 'crypt-1', 14],
        [-0.08, 0.08, 0.28, seed + 11, 'crypt-2', 14],
        [1.07, 0.18, 0.27, seed + 23, 'crypt-3', 14],
        [0.08, 1.08, 0.29, seed + 37, 'crypt-4', 14],
        [1.00, 1.03, 0.27, seed + 41, 'crypt-5', 14],
      ];
      nFibre = 7; nFibro = 10; nLymph = 14;
    } else {
      // Compact tier (small T down to 170 px): fewer crypts and larger cells keep every nucleus >= 12 px and clearly tissue.
      lumenRatio = 0.27;
      specs = [
        [0.50, 0.50, 0.39, seed, 'crypt-1', 12],
        [-0.05, 0.04, 0.30, seed + 11, 'crypt-2', 10],
        [1.05, 0.96, 0.30, seed + 41, 'crypt-3', 10],
      ];
      nFibre = 5; nFibro = 6; nLymph = 8;
    }

    const crypts = specs.map(([cx, cy, R, s, id, N]) => buildCrypt(cx, cy, R, s, id, N, minSemi, lumenRatio));
    const r = mulberry32(seed + 99);
    const free = (px, py, pad) => crypts.every((g) => Math.hypot(px - g.cx, py - g.cy) > g.R * 1.06 + pad);
    const pick = (pad) => {
      for (let k = 0; k < 400; k++) {
        const px = 0.03 + r() * 0.94, py = 0.03 + r() * 0.94;
        if (free(px, py, pad)) return [px, py];
      }
      return null;
    };

    const fibres = [], fibro = [], lymph = [];
    for (let k = 0; k < nFibre; k++) {
      const q = pick(0.024); if (!q) break;
      const ang = r() * Math.PI, len = 0.08 + r() * 0.10, c = Math.cos(ang), sn = Math.sin(ang);
      const raw = [0, 1, 2, 3, 4].map((j) => {
        const u = (j / 4 - 0.5) * len, wv = Math.sin(j * 1.7 + k) * 0.008;
        return [q[0] + u * c - wv * sn, q[1] + u * sn + wv * c];
      });
      const clipped = clipPolylineUnit(raw);
      if (clipped.length) fibres.push(clipped[0]);
    }
    for (let k = 0; k < nFibro; k++) {
      const q = pick(0.028);
      if (q) {
        const fPts = ellPts(q[0], q[1], Math.max(0.020, 10 / size), Math.max(0.0068, 3.2 / size), r() * Math.PI, 10);
        const fBox = polyBBox(fPts);
        if (fBox.x >= 0.005 && fBox.x + fBox.w <= 0.995 && fBox.y >= 0.005 && fBox.y + fBox.h <= 0.995) {
          fibro.push({ pts: fPts, cx: q[0], cy: q[1], dabPos: (k + seed) % 5 === 0 });
        }
      }
    }
    for (let k = 0; k < nLymph; k++) {
      const lr = Math.max(0.010, Math.min(0.022, (5.2 + r() * 1.5) / size));
      const q = pick(lr + 0.014);
      if (q && q[0] - lr >= 0.008 && q[0] + lr <= 0.992 && q[1] - lr >= 0.008 && q[1] + lr <= 0.992) {
        lymph.push([q[0], q[1], lr]);
      }
    }

    let cap = null;
    const capL = size < 250 ? 0.068 : 0.092;
    const capPad = size < 250 ? 0.032 : 0.042;
    for (let k = 0; k < 300 && !cap; k++) {
      const q = pick(capPad); if (!q) break;
      const ang = r() * Math.PI, c = Math.cos(ang), sn = Math.sin(ang);
      const pts = [-1, -0.5, 0, 0.5, 1].map((u) => [q[0] + u * capL * c, q[1] + u * capL * sn]);
      if (pts.every((e) => free(e[0], e[1], capPad) && e[0] > 0.04 && e[0] < 0.96 && e[1] > 0.04 && e[1] < 0.96)) {
        cap = { q, c, sn, L: capL, halfW: Math.max(0.016, 7.5 / size), rbcR: Math.max(0.012, 6.2 / size) };
      }
    }

    const parts = {};
    const instances = [];
    crypts.forEach((g) => {
      parts[g.id] = {
        cx: g.visCx,
        cy: g.visCy,
        r: g.R,
        pts: g.membrane || undefined,
        box: g.membrane ? polyBBox(g.membrane) : undefined,
      };
      g.cells.forEach((cel) => {
        if (!cel.nucleus.inPatch) return;
        parts[cel.id] = { cx: cel.cx, cy: cel.cy, box: cel.nucleus.box };
        const inst = {
          id: cel.nucleus.id,
          cryptId: g.id,
          cellId: cel.id,
          cx: cel.nucleus.cx,
          cy: cel.nucleus.cy,
          r: (cel.nucleus.rx + cel.nucleus.ry) * 0.5,
          pts: cel.nucleus.pts,
          box: cel.nucleus.box,
          apical: cel.apical,
          dabPos: cel.nucleus.dabPos,
          goblet: cel.goblet,
        };
        parts[cel.nucleus.id] = { cx: inst.cx, cy: inst.cy, r: inst.r, pts: inst.pts, box: inst.box };
        instances.push(inst);
      });
    });

    return { kind: 'tissue', stain, seed, size, crypts, fibres, fibro, lymph, cap, instances, parts };
  }

  function buildCellsSpecimen(opts) {
    const size = Math.max(80, Number(opts && opts.size) || 500);
    const seed = opts && opts.seed != null ? Number(opts.seed) : 3;
    const stain = (opts && opts.stain) || 'he';
    const N = 14;
    // Matches the 3 touching CELLS_DATA circles in normalized 0..1 coordinates.
    const defs = [
      { id: 'cell-1', cx: 4.4 / N, cy: 4.6 / N, R: 3.35 / N, ncx: 3.4 / N, ncy: 4.2 / N, ang: -0.45, nrX: 0.080, nrY: 0.062 },
      { id: 'cell-2', cx: 9.9 / N, cy: 5.4 / N, R: 3.70 / N, ncx: 10.9 / N, ncy: 5.1 / N, ang: 0.35, nrX: 0.086, nrY: 0.066 },
      { id: 'cell-3', cx: 6.0 / N, cy: 10.2 / N, R: 2.95 / N, ncx: 5.4 / N, ncy: 10.2 / N, ang: 0.20, nrX: 0.074, nrY: 0.058 },
    ];
    const r = mulberry32(seed + 13);
    const minSemi = 6.3 / size;

    const cells = defs.map((d, di) => {
      const ph = r() * 6.28;
      const K = 48;
      let poly = Array.from({ length: K }, (_, i) => {
        const t = (2 * Math.PI * i) / K;
        const rr = d.R * (1 + 0.032 * Math.sin(3 * t + ph) + 0.02 * Math.cos(5 * t - ph));
        return [d.cx + rr * Math.cos(t), d.cy + rr * Math.sin(t)];
      });
      // Power-diagram separation between overlapping touching cells so membranes meet without overlapping.
      defs.forEach((other, oi) => {
        if (oi === di) return;
        const vx = other.cx - d.cx, vy = other.cy - d.cy;
        const dist = Math.hypot(vx, vy);
        if (dist > d.R + other.R || dist < 1e-6) return;
        const nx = vx / dist, ny = vy / dist;
        const share = (d.R * d.R - other.R * other.R + dist * dist) / (2 * dist) - 0.005;
        const dPlane = d.cx * nx + d.cy * ny + share;
        poly = clipHalfPlane(poly, nx, ny, dPlane);
      });
      poly = clipPolyUnit(poly);
      const [cx, cy] = polyCentroid(poly);
      const nPts = ellPts(d.ncx, d.ncy, Math.max(minSemi, d.nrX), Math.max(minSemi, d.nrY), d.ang, 18);
      const [ncx, ncy] = polyCentroid(nPts);
      const nucleus = {
        id: `${d.id}/nucleus`,
        cx: ncx,
        cy: ncy,
        r: (Math.max(minSemi, d.nrX) + Math.max(minSemi, d.nrY)) * 0.5,
        pts: nPts,
        box: polyBBox(nPts),
        dabPos: di !== 1,
      };
      const granules = [];
      for (let g = 0; g < 6; g++) {
        const ang = (2 * Math.PI * (g + 0.4 * r())) / 6, rad = d.R * (0.48 + 0.25 * r());
        const gx = d.cx + rad * Math.cos(ang), gy = d.cy + rad * Math.sin(ang);
        if (Math.hypot(gx - ncx, gy - ncy) > d.nrX * 1.45 && pointInPoly(gx, gy, poly)) {
          granules.push([gx, gy, Math.max(0.008, 3.6 / size)]);
        }
      }
      return { id: d.id, cx, cy, r: d.R, pts: poly, box: polyBBox(poly), nucleus, granules };
    });

    const parts = {};
    const instances = [];
    cells.forEach((c) => {
      parts[c.id] = { cx: c.cx, cy: c.cy, r: c.r, pts: c.pts, box: c.box };
      parts[c.nucleus.id] = { cx: c.nucleus.cx, cy: c.nucleus.cy, r: c.nucleus.r, pts: c.nucleus.pts, box: c.nucleus.box };
      instances.push(c);
    });

    return { kind: 'cells', stain, seed, size, cells, instances, parts };
  }

  function traceContours(labels, ids) {
    const N = labels.length;
    return ids.map((k, oi) => {
      const out = new Map();
      const addEdge = (x0, y0, x1, y1) => {
        const key = x0 + ',' + y0;
        if (!out.has(key)) out.set(key, []);
        out.get(key).push({ x0, y0, x1, y1, dx: x1 - x0, dy: y1 - y0, used: false });
      };
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (labels[r][c] !== k) continue;
        if (r === 0 || labels[r - 1][c] !== k) addEdge(c, r, c + 1, r);
        if (c === N - 1 || labels[r][c + 1] !== k) addEdge(c + 1, r, c + 1, r + 1);
        if (r === N - 1 || labels[r + 1][c] !== k) addEdge(c + 1, r + 1, c, r + 1);
        if (c === 0 || labels[r][c - 1] !== k) addEdge(c, r + 1, c, r);
      }
      const loops = [];
      for (const list of out.values()) for (const e0 of list) {
        if (e0.used) continue;
        const pts = []; let e = e0;
        while (e && !e.used) {
          e.used = true;
          pts.push([e.x0 / N, e.y0 / N]);
          const cand = (out.get(e.x1 + ',' + e.y1) || []).filter((x) => !x.used);
          if (!cand.length) break;
          if (cand.length === 1) { e = cand[0]; continue; }
          const right = [-e.dy, e.dx];
          e = cand.find((x) => x.dx === right[0] && x.dy === right[1]) || cand.find((x) => x.dx === e.dx && x.dy === e.dy) || cand[0];
        }
        if (pts.length < 3) continue;
        const simp = pts.filter((p, i) => {
          const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
          return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-10;
        });
        if (simp.length >= 3) loops.push(simp);
      }
      return { id: k, partId: `obj-${k}`, col: OBJ_COLS[oi % OBJ_COLS.length], loops };
    });
  }

  function buildPixelsSpecimen(labels, opts) {
    const N = labels.length;
    const ids = [...new Set(labels.flat().filter((v) => v > 0))].sort((a, b) => a - b);
    const dist = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => {
      const k = labels[r][c];
      if (k === 0) return 0;
      let best = Infinity;
      for (let r2 = -1; r2 <= N; r2++) for (let c2 = -1; c2 <= N; c2++) {
        const v = r2 >= 0 && r2 < N && c2 >= 0 && c2 < N ? labels[r2][c2] : 0;
        if (v !== k) best = Math.min(best, Math.hypot(r - r2, c - c2));
      }
      return best;
    }));
    const peaks = {}, peakD = {}, colOf = {}, maxR = {};
    ids.forEach((k, oi) => {
      colOf[k] = OBJ_COLS[oi % OBJ_COLS.length];
      let sr = 0, sc = 0, cnt = 0, md = 0;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (labels[r][c] === k) {
        sr += r; sc += c; cnt++; md = Math.max(md, dist[r][c]);
      }
      const cr = sr / cnt, cc = sc / cnt;
      let best = null, bestScore = Infinity;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (labels[r][c] === k && Math.abs(dist[r][c] - md) < 1e-9) {
        const s = (r - cr) ** 2 + (c - cc) ** 2;
        if (s < bestScore) { bestScore = s; best = [r, c]; }
      }
      peaks[k] = best; peakD[k] = md || 1;
      let mr = 0;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (labels[r][c] === k) mr = Math.max(mr, Math.hypot(r - best[0], c - best[1]));
      maxR[k] = mr || 1;
    });
    const map = labels.map((row, r) => row.map((k, c) => (k > 0 ? dist[r][c] / peakD[k] : 0)));
    const grey = labels.map((row, r) => row.map((k, c) => {
      if (k === 0) return 0.04;
      if (peakD[k] <= 1.1) return 0.92;
      const u = clamp((dist[r][c] - 0.85) / Math.max(0.5, peakD[k] - 0.85), 0, 1);
      return 0.14 + 0.80 * Math.pow(u, 1.55);
    }));
    const soft = grey.map((row, r) => row.map((v, c) => {
      let s = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr, cc = c + dc;
        s += rr >= 0 && rr < N && cc >= 0 && cc < N ? grey[rr][cc] : 0.04;
      }
      return 0.85 * (0.7 * v + 0.3 * (s / 8));
    }));
    const field = labels.map((row, r) => row.map((k, c) => {
      if (k === 0) return null;
      const [pr, pc] = peaks[k], dr = pr - r, dc = pc - c, d = Math.hypot(dc, dr);
      if (d < 1e-6) return { v: [0, 0], col: colOf[k] };
      const len = Math.min(0.8, 0.35 + 0.45 * (d / maxR[k]));
      return { v: [(dc / d) * len, (dr / d) * len], col: colOf[k] };
    }));
    const contours = traceContours(labels, ids);
    const parts = {};
    const instances = [];
    contours.forEach((obj) => {
      const [pr, pc] = peaks[obj.id];
      const cx = (pc + 0.5) / N, cy = (pr + 0.5) / N;
      const pts = obj.loops[0] || [[pc / N, pr / N], [(pc + 1) / N, pr / N], [(pc + 1) / N, (pr + 1) / N], [pc / N, (pr + 1) / N]];
      const item = { id: obj.partId, numId: obj.id, col: obj.col, cx, cy, pts, loops: obj.loops, box: polyBBox(pts) };
      parts[item.id] = { cx: item.cx, cy: item.cy, pts: item.pts, box: item.box };
      instances.push(item);
    });
    return { kind: 'pixels', N, labels, ids, map, grey, soft, peaks, colOf, field, contours, instances, parts, stain: (opts && opts.stain) || 'he' };
  }

  function resolveSubject(nameOrSpec) {
    if (nameOrSpec === 'tissue') return { kind: 'tissue', stain: 'he', seed: 7 };
    if (nameOrSpec === 'digit') return { kind: 'pixels', labels: DIGIT, seed: 3 };
    if (nameOrSpec == null || nameOrSpec === 'cells') return { kind: 'cells', stain: 'he', seed: 3 };
    if (typeof nameOrSpec === 'object' && !Array.isArray(nameOrSpec)) {
      if ('tissue' in nameOrSpec) {
        return { kind: 'tissue', stain: nameOrSpec.stain || 'he', seed: nameOrSpec.seed != null ? nameOrSpec.seed : 7 };
      }
      if ('labels' in nameOrSpec && Array.isArray(nameOrSpec.labels)) {
        return { kind: 'pixels', labels: nameOrSpec.labels, seed: nameOrSpec.seed != null ? nameOrSpec.seed : 3 };
      }
    }
    return { kind: 'cells', stain: 'he', seed: 3 };
  }

  // Pure seeded geometry for any supported specimen, returning 0..1 coordinates and stable part ids.
  Ink.specimen = function (name, opts) {
    const base = resolveSubject(name);
    const merged = Object.assign({}, base, opts || {});
    if (base.kind === 'pixels' && Array.isArray(base.labels)) {
      return buildPixelsSpecimen(base.labels, merged);
    }
    if (base.kind === 'tissue') {
      return buildTissueSpecimen(merged);
    }
    return buildCellsSpecimen(merged);
  };

  // ---------- Colour Palettes by Stain (true: tokens only, zero raw hex) ----------

  function stainPalette(stain) {
    if (stain === 'fluo') {
      return {
        glass: 'true:fluo.dark',
        stroma: 'true:fluo.dark',
        eosin: 'true:fluo.gfp',
        eosinAlpha: 0.14,
        stromaAlpha: 0.25,
        fibre: 'true:fluo.far',
        fibreAlpha: 0.50,
        membrane: 'true:fluo.gfp',
        cellEdge: 'true:fluo.gfp',
        lumenFill: 'true:fluo.dark',
        lumenStroke: 'true:fluo.far',
        mucinFill: 'true:fluo.rfp',
        mucinStroke: 'true:fluo.rfp',
        nucFill: 'true:fluo.dapi',
        nucStroke: 'true:fluo.dapi',
        nucleolus: 'paper',
        fibroFill: 'true:fluo.dapi',
        lymphFill: 'true:fluo.far',
        capWall: 'true:fluo.rfp',
        rbcFill: 'true:fluo.rfp',
      };
    }
    if (stain === 'dab') {
      return {
        glass: 'true:dab.glass',
        stroma: 'true:dab.light',
        eosin: 'true:dab.light',
        eosinAlpha: 0.34,
        stromaAlpha: 0.22,
        fibre: 'true:dab.light',
        fibreAlpha: 0.55,
        membrane: 'true:dab.brown',
        cellEdge: 'true:dab.light',
        lumenFill: 'true:dab.glass',
        lumenStroke: 'true:dab.brown',
        mucinFill: 'true:dab.glass',
        mucinStroke: 'true:dab.hema',
        nucFill: 'true:dab.hema',
        nucPosFill: 'true:dab.brown',
        nucStroke: 'true:dab.hema',
        nucPosStroke: 'true:dab.brown',
        nucleolus: 'true:dab.brown',
        fibroFill: 'true:dab.hema',
        fibroPosFill: 'true:dab.brown',
        lymphFill: 'true:dab.hema',
        capWall: 'true:dab.brown',
        rbcFill: 'true:dab.light',
      };
    }
    return {
      glass: 'true:he.glass',
      stroma: 'true:he.stroma',
      eosin: 'true:he.eosin',
      eosinAlpha: 0.75,
      stromaAlpha: 0.75,
      fibre: 'true:he.fibre',
      fibreAlpha: 0.55,
      membrane: 'true:he.hemaDark',
      cellEdge: 'true:he.fibre',
      lumenFill: 'true:he.glass',
      lumenStroke: 'true:he.fibre',
      mucinFill: 'true:he.mucin',
      mucinStroke: 'true:he.hema',
      nucFill: 'true:he.hema',
      nucStroke: 'true:he.hemaDark',
      nucleolus: 'true:he.hemaDark',
      fibroFill: 'true:he.hema',
      lymphFill: 'true:he.hemaDark',
      capWall: 'true:he.fibre',
      rbcFill: 'true:he.rbc',
    };
  }

  // ---------- Stage Mapping & Registered Drawing Helpers ----------

  function mapPt(box, p) {
    return [box.x + p[0] * box.w, box.y + p[1] * box.h];
  }

  function mapPoly(box, pts) {
    return pts.map((p) => mapPt(box, p));
  }

  function mapPartsToStage(box, spec) {
    const out = {};
    for (const [id, p] of Object.entries(spec.parts)) {
      const [cx, cy] = mapPt(box, [p.cx, p.cy]);
      const item = { cx, cy };
      if (p.r != null) item.r = p.r * Math.min(box.w, box.h);
      if (p.pts) item.pts = mapPoly(box, p.pts);
      if (p.box) {
        item.box = {
          x: box.x + p.box.x * box.w,
          y: box.y + p.box.y * box.h,
          w: p.box.w * box.w,
          h: p.box.h * box.h,
        };
      }
      out[id] = item;
    }
    return out;
  }

  function resolveTiming(opts) {
    const o = opts || {};
    if (o.q != null) {
      const q = clamp(Number(o.q) || 0, 0, 1);
      return {
        qb: q <= 0 ? 0 : clamp(q / 0.35, 0, 1),
        qin: clamp((q - 0.18) / 0.82, 0, 1),
      };
    }
    return {
      qb: o.qb != null ? clamp(Number(o.qb), 0, 1) : 1,
      qin: o.qin != null ? clamp(Number(o.qin), 0, 1) : 1,
    };
  }

  function drawFrameShadeAndBorder(S, box, o, qb, fnInside) {
    const keep = o.keep || ((fn) => fn());
    const main = o.main || 'c1';
    const frameW = o.frameW || 'mark';
    const drawShade = () => {
      if (o.frameShade === false || qb <= 0.002) return;
      S.rect(box.x, box.y, box.w, box.h, { c: 'ink', w: 0, fill: 'shade', fc: main, draw: qb });
    };
    const drawInner = () => {
      if (qb <= 0.002 && !fnInside) return;
      S.clip({ x: box.x, y: box.y, w: box.w, h: box.h }, () => {
        S.g({ reg: true }, fnInside);
      });
    };
    keep(drawShade);
    keep(drawInner);
    S.g({ live: o.live }, () => {
      if (qb > 0.002) S.rect(box.x, box.y, box.w, box.h, { c: 'ink', fill: null, w: frameW, draw: qb });
    });
  }

  function resolveSeed(o) {
    if (o.seed != null) return Number(o.seed);
    if (o.subject && typeof o.subject === 'object' && o.subject.seed != null) return Number(o.subject.seed);
    return undefined;
  }

  function resolveStain(o) {
    if (o.stain) return o.stain;
    if (o.subject && typeof o.subject === 'object' && o.subject.stain) return o.subject.stain;
    return 'he';
  }

  function resolveSpecForBox(box, o) {
    const src = o.subject !== undefined ? o.subject : (o.scene && o.scene.labels ? { labels: o.scene.labels } : o.scene);
    return Ink.specimen(src, { size: Math.min(box.w, box.h), seed: resolveSeed(o), stain: resolveStain(o) });
  }

  // ---------- Specimen Rendering Primitives (Inside S.g({ reg: true })) ----------

  function drawCrypt(S, box, g, pal, a, stain, prog, ghost) {
    if (prog <= 0.01) return;
    const minS = Math.min(box.w, box.h);
    const aa = a * Math.min(1, prog * 1.4);
    const mw = clamp(minS * 0.006, 2.2, 3.0);
    const cw = clamp(minS * 0.0032, 1.0, 1.6);

    if (g.membrane) {
      S.poly(mapPoly(box, g.membrane), {
        c: pal.membrane, w: 0, fill: 'solid', fc: pal.eosin, fillAlpha: pal.eosinAlpha, wobble: 0.35, a: aa,
      });
    }
    const edgeA = aa * 0.55;
    g.cells.forEach((c) => {
      c.edgePieces.forEach((ep) => S.path(mapPoly(box, ep), { c: pal.cellEdge, w: cw, wobble: 0.25, a: edgeA }));
    });
    g.cells.forEach((c) => {
      if (!c.mucin) return;
      S.poly(mapPoly(box, c.mucin), {
        c: pal.mucinStroke, w: cw, fill: 'solid', fc: pal.mucinFill, fillAlpha: stain === 'fluo' ? 0.42 : 0.92, wobble: 0.25, a: aa,
      });
    });
    if (g.lumen && !ghost) {
      S.poly(mapPoly(box, g.lumen), {
        c: pal.lumenStroke, w: 0, fill: 'solid', fc: pal.lumenFill, fillAlpha: 0.96, wobble: 0.3, a: aa,
      });
    }
    g.lumenArcs.forEach((arc) => S.path(mapPoly(box, arc), { c: pal.lumenStroke, w: mw, wobble: 0.3, a: aa * 0.9 }));

    g.cells.forEach((c) => {
      if (!c.nucleus.inPatch) return;
      const n = c.nucleus;
      const fillTok = stain === 'dab' && n.dabPos ? pal.nucPosFill : pal.nucFill;
      const strokeTok = stain === 'dab' && n.dabPos ? pal.nucPosStroke : pal.nucStroke;
      const fillOp = stain === 'fluo' ? 0.88 : 0.92;
      S.poly(mapPoly(box, n.pts), {
        c: strokeTok, w: cw, fill: 'solid', fc: fillTok, fillAlpha: fillOp, wobble: 0.22, a: aa,
      });
      if (!n.goblet && stain !== 'dab') {
        const [ncx, ncy] = mapPt(box, [n.cx, n.cy]);
        S.dot(ncx, ncy, clamp(minS * 0.004, 1.4, 2.2), { c: pal.nucleolus, fc: pal.nucleolus, a: aa * 0.85 });
      }
    });
    g.membraneArcs.forEach((arc) => S.path(mapPoly(box, arc), { c: pal.membrane, w: mw, wobble: 0.35, a: aa * 0.88 }));
  }

  function drawTissueInner(S, box, sp, opts) {
    const o = opts || {};
    const a = o.alpha != null ? o.alpha : 1;
    const bgA = o.bgA != null ? o.bgA : 1;
    const stain = sp.stain || 'he';
    const pal = stainPalette(stain);
    const minS = Math.min(box.w, box.h);
    const qin = o.qin != null ? o.qin : 1;
    const ghost = Boolean(o.ghost);

    if (!ghost && bgA > 0.01) {
      S.rect(box.x, box.y, box.w, box.h, { c: pal.glass, w: 0, fill: 'solid', fc: pal.glass, fillAlpha: bgA, wobble: 0 });
      if (stain !== 'fluo') {
        S.rect(box.x, box.y, box.w, box.h, { c: pal.stroma, w: 0, fill: 'solid', fc: pal.stroma, fillAlpha: pal.stromaAlpha * a * bgA, wobble: 0 });
      }
    }
    if (qin <= 0.01) return;

    const stromaP = clamp(qin / 0.35, 0, 1);
    const sa = a * stromaP;
    if (sa > 0.01) {
      sp.fibres.forEach((f) => S.path(mapPoly(box, f), { c: pal.fibre, w: clamp(minS * 0.004, 1.2, 2.0), wobble: 0.35, a: sa * pal.fibreAlpha }));
      if (sp.cap) {
        const { q, c, sn, L, halfW, rbcR } = sp.cap;
        const nx = -sn * halfW, ny = c * halfW;
        const p1 = mapPt(box, [q[0] - L * c + nx, q[1] - L * sn + ny]);
        const p2 = mapPt(box, [q[0] + L * c + nx, q[1] + L * sn + ny]);
        const p3 = mapPt(box, [q[0] - L * c - nx, q[1] - L * sn - ny]);
        const p4 = mapPt(box, [q[0] + L * c - nx, q[1] + L * sn - ny]);
        S.line(p1[0], p1[1], p2[0], p2[1], { c: pal.capWall, w: clamp(minS * 0.004, 1.2, 2.0), wobble: 0.35, a: sa * 0.78 });
        S.line(p3[0], p3[1], p4[0], p4[1], { c: pal.capWall, w: clamp(minS * 0.004, 1.2, 2.0), wobble: 0.35, a: sa * 0.78 });
        [-0.55, 0, 0.55].forEach((u) => {
          const [rx, ry] = mapPt(box, [q[0] + u * L * c, q[1] + u * L * sn]);
          S.dot(rx, ry, rbcR * minS, { c: pal.rbcFill, fc: pal.rbcFill, a: sa * (stain === 'fluo' ? 0.65 : 0.88) });
        });
      }
      sp.fibro.forEach((f) => S.poly(mapPoly(box, f.pts), {
        c: pal.fibroFill, w: 0, fill: 'solid', fc: stain === 'dab' && f.dabPos ? pal.fibroPosFill : pal.fibroFill, fillAlpha: 0.84, wobble: 0.15, a: sa,
      }));
      sp.lymph.forEach(([lx, ly, lr]) => {
        const [sx, sy] = mapPt(box, [lx, ly]);
        S.dot(sx, sy, lr * minS, { c: pal.lymphFill, fc: pal.lymphFill, a: sa * 0.92 });
      });
    }

    const K = sp.crypts.length;
    sp.crypts.forEach((g, idx) => {
      const gp = ghost ? qin : clamp(qin * K - idx * 0.7, 0, 1);
      drawCrypt(S, box, g, pal, a, stain, gp, ghost);
    });
  }

  function drawCellsInner(S, box, sp, opts) {
    const o = opts || {};
    const a = o.alpha != null ? o.alpha : 1;
    const bgA = o.bgA != null ? o.bgA : 1;
    const stain = sp.stain || 'he';
    const pal = stainPalette(stain);
    const minS = Math.min(box.w, box.h);
    const qin = o.qin != null ? o.qin : 1;
    const ghost = Boolean(o.ghost);

    if (!ghost && bgA > 0.01) {
      S.rect(box.x, box.y, box.w, box.h, { c: pal.glass, w: 0, fill: 'solid', fc: pal.glass, fillAlpha: bgA, wobble: 0 });
      if (stain !== 'fluo') {
        S.rect(box.x, box.y, box.w, box.h, { c: pal.stroma, w: 0, fill: 'solid', fc: pal.stroma, fillAlpha: pal.stromaAlpha * 0.36 * a * bgA, wobble: 0 });
      }
    }
    if (qin <= 0.01) return;

    const mw = clamp(minS * 0.008, 2.2, 3.2);
    const nw = clamp(minS * 0.005, 1.4, 2.2);
    const K = sp.cells.length;
    sp.cells.forEach((cel, ci) => {
      const cp = ghost ? qin : clamp(qin * K - ci * 0.55, 0, 1);
      if (cp <= 0.01) return;
      const aa = a * Math.min(1, cp * 1.4);
      S.poly(mapPoly(box, cel.pts), {
        c: pal.membrane, w: mw, fill: 'solid', fc: pal.eosin, fillAlpha: stain === 'fluo' ? 0.22 : pal.eosinAlpha, wobble: 0.35, a: aa,
      });
      cel.granules.forEach(([gx, gy, gr]) => {
        const [sx, sy] = mapPt(box, [gx, gy]);
        S.dot(sx, sy, gr * minS, { c: pal.cellEdge, fc: pal.cellEdge, a: aa * 0.48 });
      });
      const n = cel.nucleus;
      const nFill = stain === 'dab' && n.dabPos ? pal.nucPosFill : pal.nucFill;
      const nStroke = stain === 'dab' && n.dabPos ? pal.nucPosStroke : pal.nucStroke;
      S.poly(mapPoly(box, n.pts), {
        c: nStroke, w: nw, fill: 'solid', fc: nFill, fillAlpha: 0.90, wobble: 0.24, a: aa,
      });
      if (stain !== 'dab') {
        const [ncx, ncy] = mapPt(box, [n.cx, n.cy]);
        S.dot(ncx, ncy, clamp(minS * 0.011, 2.2, 4.2), { c: pal.nucleolus, fc: pal.nucleolus, a: aa * 0.85 });
      }
    });
  }

  function drawPixelsInner(S, box, sp, vals, colFn, qin, a) {
    const N = sp.N, cw = box.w / N, ch = box.h / N;
    if (qin <= 0.01) return;
    const cols = Math.ceil(qin * N);
    for (let c = 0; c < cols; c++) {
      const cp = clamp(qin * N - c, 0, 1);
      for (let r = 0; r < N; r++) {
        const info = colFn(vals[r][c], r, c);
        if (!info || info.a <= 0.005) continue;
        const px = box.x + c * cw, py = box.y + r * ch;
        S.rect(px, py, cw, ch, {
          c: info.c, fc: info.c, fill: 'solid', w: 0, wobble: 0, fillAlpha: info.a * cp * a,
        });
      }
    }
    const ga = a * clamp(qin * 1.4, 0, 1) * 0.30;
    for (let k = 1; k < N; k++) {
      S.line(box.x + k * cw, box.y, box.x + k * cw, box.y + box.h, { c: 'ink', w: 1, wobble: 0, a: ga });
      S.line(box.x, box.y + k * ch, box.x + box.w, box.y + k * ch, { c: 'ink', w: 1, wobble: 0, a: ga });
    }
  }

  // ---------- Public Detailed Drawers (Ink.detail.*) ----------

  Ink.detail.image = function (S, box, opts) {
    const o = opts || {};
    const { qb, qin } = resolveTiming(o);
    const sp = resolveSpecForBox(box, o);
    const parts = mapPartsToStage(box, sp);
    if (qb <= 0.002 && qin <= 0.002) return { parts, specimen: sp };
    const bgA = clamp((qb - 0.10) / 0.55, 0, 1);

    drawFrameShadeAndBorder(S, box, o, qb, () => {
      if (sp.kind === 'pixels') {
        if (bgA > 0.01) S.rect(box.x, box.y, box.w, box.h, { c: 'paper', w: 0, fill: 'solid', fc: 'paper', fillAlpha: bgA, wobble: 0 });
        const vals = o.soft ? sp.soft : sp.grey;
        drawPixelsInner(S, box, sp, vals, (v) => ({ c: 'ink', a: v }), qin, o.alpha != null ? o.alpha : 1);
      } else if (sp.kind === 'tissue') {
        drawTissueInner(S, box, sp, { alpha: o.alpha, qin, bgA });
      } else {
        drawCellsInner(S, box, sp, { alpha: o.alpha, qin, bgA });
      }
    });
    return { parts, specimen: sp };
  };

  Ink.detail.mask = function (S, box, opts) {
    const o = opts || {};
    const { qb, qin } = resolveTiming(o);
    const sp = resolveSpecForBox(box, o);
    const parts = mapPartsToStage(box, sp);
    if (qb <= 0.002 && qin <= 0.002) return { parts, specimen: sp };
    const ghostA = o.ghostAlpha != null ? clamp(Number(o.ghostAlpha), 0, 0.25) : 0.22;
    const bgA = clamp((qb - 0.10) / 0.55, 0, 1);

    drawFrameShadeAndBorder(S, box, o, qb, () => {
      if (bgA > 0.01) S.rect(box.x, box.y, box.w, box.h, { c: 'paper', w: 0, fill: 'solid', fc: 'paper', fillAlpha: bgA, wobble: 0 });
      if (qin <= 0.01) return;

      if (ghostA > 0.005) {
        if (sp.kind === 'tissue') drawTissueInner(S, box, sp, { alpha: ghostA, qin, ghost: true });
        else if (sp.kind === 'cells') drawCellsInner(S, box, sp, { alpha: ghostA, qin, ghost: true });
      }

      if (sp.kind === 'pixels') {
        const N = sp.N, cw = box.w / N, ch = box.h / N;
        const K = sp.instances.length;
        sp.instances.forEach((inst, oi) => {
          const op = clamp(qin * K - oi, 0, 1);
          if (op <= 0.01) return;
          const fa = 0.88 * Math.min(1, op * 1.4);
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            if (sp.labels[r][c] === inst.numId) {
              S.rect(box.x + c * cw, box.y + r * ch, cw, ch, {
                c: inst.col, fc: inst.col, fill: 'solid', w: 0, wobble: 0, fillAlpha: fa,
              });
            }
          }
          if (op > 0.35) {
            const oa = clamp((op - 0.35) / 0.5, 0, 1);
            inst.loops.forEach((lp) => S.poly(mapPoly(box, lp), { c: 'ink', fill: null, w: 2.4, sharp: true, wobble: 0, a: oa }));
          }
        });
        return;
      }

      const K = sp.instances.length;
      sp.instances.forEach((inst, idx) => {
        const ip = clamp(qin * K - idx * 0.55, 0, 1);
        if (ip <= 0.01) return;
        const col = OBJ_COLS[idx % OBJ_COLS.length];
        S.poly(mapPoly(box, inst.pts), {
          c: 'ink',
          w: 2.4,
          fill: 'solid',
          fc: col,
          fillAlpha: 0.82 * Math.min(1, ip * 1.4),
          wobble: 0.22,
          a: Math.min(1, ip * 1.4),
        });
      });
    });

    return { parts, specimen: sp };
  };

  function scalePtsAbout(pts, cx, cy, s) {
    return pts.map(([x, y]) => [clamp(cx + (x - cx) * s, 0, 1), clamp(cy + (y - cy) * s, 0, 1)]);
  }

  Ink.detail.map = function (S, box, opts) {
    const o = opts || {};
    const { qb, qin } = resolveTiming(o);
    const sp = resolveSpecForBox(box, o);
    const parts = mapPartsToStage(box, sp);
    if (qb <= 0.002 && qin <= 0.002) return { parts, specimen: sp, peaks: [] };
    const ghostA = o.ghostAlpha != null ? clamp(Number(o.ghostAlpha), 0, 0.25) : 0.16;
    const bgA = clamp((qb - 0.10) / 0.55, 0, 1);
    const minS = Math.min(box.w, box.h);
    const drawnPeaks = [];

    drawFrameShadeAndBorder(S, box, o, qb, () => {
      if (bgA > 0.01) S.rect(box.x, box.y, box.w, box.h, { c: 'paper', w: 0, fill: 'solid', fc: 'paper', fillAlpha: bgA, wobble: 0 });
      if (qin <= 0.01) return;

      if (ghostA > 0.005) {
        if (sp.kind === 'tissue') drawTissueInner(S, box, sp, { alpha: ghostA, qin, ghost: true });
        else if (sp.kind === 'cells') drawCellsInner(S, box, sp, { alpha: ghostA, qin, ghost: true });
      }

      if (sp.kind === 'pixels') {
        drawPixelsInner(S, box, sp, sp.map, (v) => (v > 0 ? { c: 'c4', a: 0.14 + 0.72 * v } : null), qin, 1);
      } else if (sp.kind === 'cells') {
        sp.instances.forEach((inst, idx) => {
          const ip = clamp(qin * sp.instances.length - idx * 0.55, 0, 1);
          if (ip <= 0.01) return;
          [[1.00, 0.20], [0.72, 0.30], [0.42, 0.44]].forEach(([sc, fa]) => {
            S.poly(mapPoly(box, scalePtsAbout(inst.pts, inst.cx, inst.cy, sc)), {
              c: 'c4', w: 0, fill: 'solid', fc: 'c4', fillAlpha: fa * ip, wobble: 0.2,
            });
          });
        });
      } else {
        const K = sp.instances.length;
        sp.instances.forEach((inst, idx) => {
          const ip = clamp(qin * K - idx * 0.45, 0, 1);
          if (ip <= 0.01) return;
          [[1.95, 0.18], [1.42, 0.32], [0.98, 0.50]].forEach(([sc, fa]) => {
            S.poly(mapPoly(box, scalePtsAbout(inst.pts, inst.cx, inst.cy, sc)), {
              c: 'c4', w: 0, fill: 'solid', fc: 'c4', fillAlpha: fa * ip, wobble: 0.2,
            });
          });
        });
      }

      if (o.peaks && qin > 0.65) {
        const pp = clamp((qin - 0.65) / 0.35, 0, 1);
        const rBase = sp.kind === 'tissue'
          ? clamp(minS * 0.014, 3.2, 6.2)
          : sp.kind === 'cells'
            ? clamp(minS * 0.036, 5.5, 11)
            : Math.max(4, (minS / sp.N) * 0.34);
        sp.instances.forEach((inst) => {
          const [px, py] = mapPt(box, [inst.cx, inst.cy]);
          S.dot(px, py, rBase * pp, { c: 'ink', fc: 'c3', fill: 'solid', w: 2 });
          drawnPeaks.push({ id: inst.id, x: px, y: py });
        });
      }
    });

    return { parts, specimen: sp, peaks: drawnPeaks };
  };

  function drawShortArrow(S, x0, y0, x1, y1, col, sw) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 1.5) return;
    const ux = dx / len, uy = dy / len;
    const hl = Math.min(len * 0.46, Math.max(5.5, sw * 2.8));
    const hs = hl * 0.62;
    S.line(x0, y0, x1, y1, { c: col, w: sw, wobble: 0 });
    S.path([
      [x1 - ux * hl - uy * hs, y1 - uy * hl + ux * hs],
      [x1, y1],
      [x1 - ux * hl + uy * hs, y1 - uy * hl - ux * hs],
    ], { c: col, w: sw, wobble: 0 });
  }

  Ink.detail.field = function (S, box, opts) {
    const o = opts || {};
    const { qb, qin } = resolveTiming(o);
    const sp = resolveSpecForBox(box, o);
    const parts = mapPartsToStage(box, sp);
    if (qb <= 0.002 && qin <= 0.002) return { parts, specimen: sp };
    const ghostA = o.ghostAlpha != null ? clamp(Number(o.ghostAlpha), 0, 0.25) : 0.16;
    const bgA = clamp((qb - 0.10) / 0.55, 0, 1);
    const minS = Math.min(box.w, box.h);

    drawFrameShadeAndBorder(S, box, o, qb, () => {
      if (bgA > 0.01) S.rect(box.x, box.y, box.w, box.h, { c: 'paper', w: 0, fill: 'solid', fc: 'paper', fillAlpha: bgA, wobble: 0 });
      if (qin <= 0.02) return;

      if (ghostA > 0.005) {
        if (sp.kind === 'tissue') drawTissueInner(S, box, sp, { alpha: ghostA, qin, ghost: true });
        else if (sp.kind === 'cells') drawCellsInner(S, box, sp, { alpha: ghostA, qin, ghost: true });
      }

      if (sp.kind === 'pixels') {
        const N = sp.N, cw = box.w / N, ch = box.h / N, cell = Math.min(cw, ch);
        const sw = clamp(cell * 0.14, 1.8, 3.0);
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const f = sp.field[r][c];
          if (!f) continue;
          const cx = box.x + (c + 0.5) * cw, cy = box.y + (r + 0.5) * ch;
          const [vx, vy] = f.v, mag = Math.hypot(vx, vy);
          if (mag < 1e-4) { S.dot(cx, cy, Math.max(3, cell * 0.16 * qin), { c: f.col, fc: f.col, fill: 'solid' }); continue; }
          const len = mag * cell * qin, ux = vx / mag, uy = vy / mag;
          drawShortArrow(S, cx - ux * len * 0.45, cy - uy * len * 0.45, cx + ux * len * 0.55, cy + uy * len * 0.55, f.col, sw);
        }
        return;
      }

      if (sp.kind === 'cells') {
        const G = minS >= 300 ? 11 : 9;
        const step = 1 / G;
        const sw = clamp(minS * 0.0085, 1.8, 2.8);
        const dotR = clamp(minS * 0.014, 3.2, 5.2);
        sp.instances.forEach((inst, idx) => {
          const col = OBJ_COLS[idx % OBJ_COLS.length];
          const [tcx, tcy] = mapPt(box, [inst.cx, inst.cy]);
          S.dot(tcx, tcy, dotR * qin, { c: col, fc: col, fill: 'solid' });
          for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) {
            const u = (c + 0.5) * step, v = (r + 0.5) * step;
            if (!pointInPoly(u, v, inst.pts)) continue;
            const dx = inst.cx - u, dy = inst.cy - v, d = Math.hypot(dx, dy);
            if (d < step * 0.55) continue;
            const len = Math.min(step * 0.78, d * 0.55) * qin;
            const [sx, sy] = mapPt(box, [u, v]);
            const ux = (dx / d) * (box.w / box.h), uy = dy / d, nm = Math.hypot(ux, uy) || 1;
            const pxLen = len * minS;
            drawShortArrow(S, sx - (ux / nm) * pxLen * 0.35, sy - (uy / nm) * pxLen * 0.35, sx + (ux / nm) * pxLen * 0.65, sy + (uy / nm) * pxLen * 0.65, col, sw);
          }
        });
        return;
      }

      // Tissue: thin arrow per cell from cytoplasm pointing into its basal nucleus centre.
      const sw = clamp(minS * 0.0055, 1.5, 2.4);
      const dotR = clamp(minS * 0.007, 1.8, 3.2);
      sp.instances.forEach((inst, idx) => {
        const ip = clamp(qin * sp.instances.length - idx * 0.4, 0, 1);
        if (ip <= 0.01) return;
        const col = OBJ_COLS[idx % OBJ_COLS.length];
        const [tx, ty] = mapPt(box, [inst.cx, inst.cy]);
        const [ax, ay] = mapPt(box, inst.apical);
        const dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy);
        if (d < 4) return;
        const ux = dx / d, uy = dy / d;
        const xStart = ax + ux * (d * 0.15), yStart = ay + uy * (d * 0.15);
        const xEnd = xStart + ux * (d * 0.72 * ip), yEnd = yStart + uy * (d * 0.72 * ip);
        drawShortArrow(S, xStart, yStart, xEnd, yEnd, col, sw);
        S.dot(tx, ty, dotR * ip, { c: col, fc: col, fill: 'solid' });
      });
    });

    return { parts, specimen: sp };
  };

  Ink.detail.overlay = function (S, box, opts) {
    const o = opts || {};
    const q = o.q != null ? clamp(Number(o.q), 0, 1) : 1;
    if (q <= 0.002) return { parts: o.parts || {} };
    const parts = o.parts || {};
    const kind = o.kind || 'outline';
    const ids = Array.isArray(o.ids) ? o.ids : (o.ids ? [o.ids] : []);
    const colors = o.colors || ['c3', 'cat4', 'c2'];   // cat4 parts from c2 by lightness; cat2 would match c3

    S.clip({ x: box.x, y: box.y, w: box.w, h: box.h }, () => {
      S.g({ reg: true }, () => {
        if (kind === 'spot') {
          const targets = ids.map((id) => parts[id]).filter(Boolean);
          if (!targets.length) return;
          const minS = Math.min(box.w, box.h);
          const grid = minS >= 280 ? 8 : Math.max(4, Math.floor(minS / 34));
          const cw = box.w / grid, ch = box.h / grid;
          const sigma = 0.16 * minS;
          let best = null;
          for (let i = 0; i < grid; i++) for (let j = 0; j < grid; j++) {
            const cx = box.x + (j + 0.5) * cw, cy = box.y + (i + 0.5) * ch;
            let wgt = 0;
            for (let k = 0; k < targets.length; k++) {
              const t = targets[k];
              wgt = Math.max(wgt, Math.exp(-((cx - t.cx) ** 2 + (cy - t.cy) ** 2) / (2 * sigma * sigma)));
            }
            if (!best || wgt > best.wgt) best = { wgt, i, j };
            if (wgt > 0.04) {
              S.rect(box.x + j * cw, box.y + i * ch, cw, ch, {
                c: o.color || 'c3', w: 0, fill: 'solid', fc: o.color || 'c3', fillAlpha: 0.62 * wgt * q, wobble: 0,
              });
            }
          }
          const ga = 0.22 * q;
          for (let k = 1; k < grid; k++) {
            S.line(box.x + k * cw, box.y, box.x + k * cw, box.y + box.h, { c: 'ink', w: 1, wobble: 0, a: ga });
            S.line(box.x, box.y + k * ch, box.x + box.w, box.y + k * ch, { c: 'ink', w: 1, wobble: 0, a: ga });
          }
          if (best && q > 0.2) {
            S.rect(box.x + best.j * cw, box.y + best.i * ch, cw, ch, {
              c: o.color || 'c3', fill: null, w: 4, wobble: 0, a: clamp(q * 1.2, 0, 1),
            });
          }
          return;
        }

        // 'outline': registered tinted fill + outline on each named part using its exact polygon.
        ids.forEach((id, idx) => {
          const p = parts[id];
          if (!p) return;
          const col = o.color || colors[idx % colors.length];
          const ip = clamp(q * Math.max(1, ids.length) - idx * 0.25, 0, 1);
          if (ip <= 0.01) return;
          if (p.pts && p.pts.length >= 3) {
            S.poly(p.pts, { c: col, w: 3.2, fill: 'solid', fc: col, fillAlpha: 0.76 * ip, wobble: 0, a: Math.min(1, ip * 1.3) });
          } else {
            S.dot(p.cx, p.cy, p.r || 8, { c: col, w: 3.2, fill: 'solid', fc: col, fillAlpha: 0.76 * ip, a: Math.min(1, ip * 1.3) });
          }
        });
      });
    });

    return { parts };
  };

  // ---------- Built-in blocks Integration (Ink.kindDraw) ----------

  function drawKindBlock(kind, S, env) {
    const box = { x: env.x, y: env.y, w: env.g.w, h: env.g.h };
    const subj = env.subject !== undefined ? env.subject : (env.scene && env.scene.labels ? { labels: env.scene.labels } : env.scene);
    const seed = env.b && env.b.seed != null ? env.b.seed : undefined;
    Ink.detail[kind](S, box, {
      subject: subj,
      scene: env.scene,
      stain: env.b && env.b.stain,
      soft: env.b && env.b.soft,
      peaks: env.b && env.b.peaks,
      seed,
      main: env.main,
      qb: env.qb,
      qin: env.qin,
      live: env.lp,
      keep: env.keep,
      frameW: 'mark',
    });
  }

  ['image', 'map', 'field', 'mask'].forEach((kind) => {
    Ink.kindDraw(kind, {
      draw(S, env) {
        drawKindBlock(kind, S, env);
      },
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
