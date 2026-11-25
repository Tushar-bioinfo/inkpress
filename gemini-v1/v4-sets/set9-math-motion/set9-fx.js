// V4 Set 9 transferable FX: anchor-bound motion primitives on RisoPens + Set5Kit.
//
// Every FX takes anchors (points or boxes) and a progress p in [0, 1]; none of them knows what it is moving, so the
// same call works on any figure:
//   trace  - a Soft 4B pencil stroke revealed by arc length (vectors, legs of a triangle, underlines, curves).
//   sweep  - a capsule drawn round a box from its leading side, both halves at once (a row, a column, a cell).
//   travel - a part rides a smooth route from one anchor to another and settles (a product into its slot).
//   pulse  - a part breathes n times (1 -> 1 + amp -> 1): "this one".
//   pop    - a small marker lands: scale up with a soft overshoot, quick fade in.
//   focus  - beats with a live list; parts outside it dim to 0.22, cross-faded over 0.4 s.
//   gridWarp - a whole plot grid (plus any stroke, vector or crayon patch drawn in the same world units) carried by
//            a 2x2 matrix M: lerp the identity into A with mat(s, A) and every line, arrow and fill follows.
//            Pencil strands are built ONCE around world-space base lines; each frame only maps the base points
//            through M and re-offsets the strands along the mapped normal, so stroke widths never stretch and the
//            pencil never re-rolls. Grid lines are cut analytically to the plot window and broken round keep-out
//            boxes (labels), so a moving label never sits on a line.
//
// Zero frame jitter: a stroke is built ONCE from a fixed seed (displacement, strands, dash pattern, dash offset all
// fixed), and a partial trace only cuts each strand at the same arc-length fraction. So frame k+1 is frame k plus
// more pencil, never a re-drawn pencil. Static parts are drawn once and only moved (transform) or faded (opacity).
// Hidden parts are emptied (part.vis(false)), never made transparent, so ann-check sees only the visible frame.
// No flat bodies: strokes are pencil strands inside g[data-k=line]; small bodies come from RisoPens.cell.
//
//   const K = Set5Kit(), FX = Set9FX(K);
//   const v = FX.stroke([[x0, y0], [x1, y1]], { w: 5, c: K.PAL.c3, seed: 9141, n: 'vector y' });
//   part.set(FX.trace(v, p));
//   const row = FX.sweep({ x, y, w, h }, { dir: 'x', c: K.PAL.c1, seed: 9151 });  part.set(row.svg(p));
//   tok.pose(FX.travel(p, { from: [850, 683], via: [[800, 545]], to: [800, 335] }));
//   ring.pose(FX.pulse(p, { amp: 0.3, n: 2 }));
//   const TL = FX.focus([{ id: 'open', d: 2 }, { id: 'row1', d: 3, live: ['matrix', 'row1'] }]);  TL.alpha(t, 'row2');
(function () {
  'use strict';
  window.Set9FX = function (K) {
    const RP = (K && K.RP) || window.RisoPens, f = RP.f;
    const PAL = (K && K.PAL) || Ink.tokens.palettes.rose;
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    const lerp = (a, b, t) => a + (b - a) * t;
    const E = {
      lin: (t) => t,
      io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      out: (t) => 1 - Math.pow(1 - t, 3),
      in: (t) => t * t * t,
      back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    };
    function span(t, t0, t1, ease) { return (E[ease || 'io'] || E.io)(clamp((t - t0) / (t1 - t0), 0, 1)); }
    const r2 = (v) => Math.round(v * 100) / 100;

    // ---------- geometry ----------
    function cr(P, n) {
      const out = [];
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
        for (let k = 0; k < n; k++) {
          const t = k / n, t2 = t * t, t3 = t2 * t;
          out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
        }
      }
      out.push(P[P.length - 1]);
      return out;
    }
    // first `want` px of a polyline whose cumulative arc lengths are s
    function prefix(pts, s, want) {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        if (s[i] <= want) { out.push(pts[i]); continue; }
        const u = (want - s[i - 1]) / ((s[i] - s[i - 1]) || 1);
        if (u > 0) out.push([lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]);
        break;
      }
      return out;
    }
    function along(pts, p) {
      const s = RP.arcLen(pts), q = prefix(pts, s, clamp(p, 0, 1) * s[s.length - 1]);
      return q[q.length - 1];
    }
    function arcPts(cx, cy, r, a0, a1, n) {
      const out = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      return out;
    }
    const anchor = (a) => (Array.isArray(a) ? a : a && a.w != null ? [a.x + a.w / 2, a.y + a.h / 2] : [a.x, a.y]);

    // ---------- stroke: Soft 4B pencil built once, revealed by arc length ----------
    // Same recipe as RisoPens.draw('sketch', 'soft', ...) for open strokes, but every random draw is made up front.
    function stroke(pts, o) {
      o = Object.assign({ w: 4, c: PAL.ink, op: 1, seed: 901, n: 'trace', variant: 'soft', exact: true, overshoot: 0 }, o || {});
      const v = RP.VARIANTS.sketch[o.variant] || RP.VARIANTS.sketch.soft;
      const R = RP.rng(o.seed + 7);
      const base = RP.resample(pts, 3, false), baseS = RP.arcLen(base), baseL = baseS[baseS.length - 1];
      const strands = [];
      v.passes.forEach((ps, k) => {
        let p = RP.displace(base, o.exact ? 0.3 : v.body, o.seed + k * 13);
        p = RP.extendEnds(p, o.overshoot);
        const nm = RP.normals(p), sh = ps[0] * (o.exact ? v.shift * 0.45 : v.shift);
        p = p.map((q, i) => [q[0] + nm[i][0] * sh, q[1] + nm[i][1] * sh]);
        const nm2 = RP.normals(p), L = RP.arcLen(p).pop();
        const n = v.n, hw = o.w * v.hw, sw = Math.max(0.8, 2 * hw / n * (v.sw || 0.7) * 1.6);
        for (let j = 0; j < n; j++) {
          const u = n === 1 ? 0 : -1 + 2 * (j + 0.5) / n, off = u * hw + (R() - 0.5) * 0.5, e = Math.abs(u);
          const q = RP.displace(p.map((pt, i) => [pt[0] + nm2[i][0] * off, pt[1] + nm2[i][1] * off]), 0.35, o.seed + 100 + j);
          const g = 1 + ((v.edge || 1) - 1) * e;
          const op = ps[1] * o.op * (1 - 0.45 * e) * (0.85 + 0.15 * R());
          const dash = RP.dashSeq(R, L, v.dash[0] / g, v.dash[1] / g, v.gap[0] * g, v.gap[1] * g);
          strands.push({ q, s: RP.arcLen(q), op: op.toFixed(2), sw: f(sw * (1 - 0.25 * e)), dash, doff: f(R() * 30) });
        }
      });
      const memo = new Map();
      return {
        pts: base, len: baseL, o,
        // the stroke drawn up to arc-length fraction p (quantised to 1/600 so a seek never re-cuts by a hair)
        svg(p) {
          const k = Math.round(clamp(p, 0, 1) * 600);
          if (k <= 0) return '';
          if (memo.has(k)) return memo.get(k);
          const u = k / 600;
          let body = '';
          strands.forEach((st) => {
            const q = prefix(st.q, st.s, u * st.s[st.s.length - 1]);
            if (q.length < 2) return;
            body += `<path d="${RP.pathD(q, false)}" stroke-opacity="${st.op}" stroke-width="${st.sw}" stroke-dasharray="${st.dash}" stroke-dashoffset="${st.doff}"/>`;
          });
          const cl = prefix(base, baseS, u * baseL);
          const html = cl.length < 2 ? '' : `<g data-k="line" data-n="${o.n}" data-pts="${cl.map((p2) => f(p2[0]) + ',' + f(p2[1])).join(' ')}">`
            + `<g fill="none" stroke="${o.c}" stroke-linecap="round" stroke-linejoin="round">${body}</g></g>`;
          memo.set(k, html);
          return html;
        },
      };
    }
    function trace(st, p) { return st.svg(p); }

    // ---------- sweep: capsule round a box, both halves from the leading side ----------
    // dir 'x': starts at the left middle, runs over the top and under the bottom to the right (a row is read).
    // dir 'y': starts at the top middle, runs down both sides to the bottom (a column is read).
    function sweep(box, o) {
      o = Object.assign({ dir: 'x', r: 18, w: 3.4, c: PAL.c1, seed: 951, n: 'sweep' }, o || {});
      const { x, y, w, h } = box, r = Math.min(o.r, w / 2 - 1, h / 2 - 1), H = Math.PI / 2, N = 8;
      let a, b;
      if (o.dir === 'x') {
        a = [[x, y + h / 2], [x, y + r]].concat(arcPts(x + r, y + r, r, Math.PI, 3 * H, N), [[x + w - r, y]], arcPts(x + w - r, y + r, r, 3 * H, 2 * Math.PI, N), [[x + w, y + h / 2]]);
        b = [[x, y + h / 2], [x, y + h - r]].concat(arcPts(x + r, y + h - r, r, Math.PI, H, N), [[x + w - r, y + h]], arcPts(x + w - r, y + h - r, r, H, 0, N), [[x + w, y + h / 2]]);
      } else {
        a = [[x + w / 2, y], [x + r, y]].concat(arcPts(x + r, y + r, r, 3 * H, Math.PI, N), [[x, y + h - r]], arcPts(x + r, y + h - r, r, Math.PI, H, N), [[x + w / 2, y + h]]);
        b = [[x + w / 2, y], [x + w - r, y]].concat(arcPts(x + w - r, y + r, r, 3 * H, 2 * Math.PI, N), [[x + w, y + h - r]], arcPts(x + w - r, y + h - r, r, 0, H, N), [[x + w / 2, y + h]]);
      }
      const A = stroke(a, { w: o.w, c: o.c, seed: o.seed, n: o.n, op: o.op == null ? 1 : o.op });
      const B = stroke(b, { w: o.w, c: o.c, seed: o.seed + 31, n: o.n, op: o.op == null ? 1 : o.op });
      return { box, svg: (p) => A.svg(p) + B.svg(p) };
    }

    // ---------- travel: ride a route between anchors, then settle ----------
    // Returns a pose { x, y, s, o } for part.pose(). Flight is the first 84 %, eased; the part fades in over the first
    // 12 % and swells slightly mid-flight (lift); the last 16 % is a small spring back along the approach.
    function travel(p, o) {
      const a = anchor(o.from), b = anchor(o.to), path = cr([a].concat(o.via || [], [b]), 18);
      const cut = 0.84, lift = o.lift == null ? 0.08 : o.lift, st = o.settle == null ? 5 : o.settle;
      const fade = span(p, 0, 0.12, 'out');
      if (p <= cut) {
        const q = E.io(p / cut), pt = along(path, q);
        return { x: pt[0], y: pt[1], s: 1 + lift * Math.sin(Math.PI * q), o: fade };
      }
      const pe = path[Math.max(0, path.length - 4)], dx = b[0] - pe[0], dy = b[1] - pe[1], L = Math.hypot(dx, dy) || 1;
      const k = Math.sin(Math.PI * (p - cut) / (1 - cut)) * st * (p >= 1 ? 0 : 1);
      return { x: b[0] + dx / L * k, y: b[1] + dy / L * k, s: 1, o: 1 };
    }

    // ---------- pulse / pop ----------
    function pulse(p, o) {
      o = o || {};
      const amp = o.amp == null ? 0.16 : o.amp, n = o.n || 1;
      return { s: 1 + amp * Math.abs(Math.sin(Math.PI * n * clamp(p, 0, 1))) };
    }
    function pop(p, o) {
      o = o || {};
      const s0 = o.s0 == null ? 0.6 : o.s0, peak = o.peak == null ? 1.04 : o.peak, q = clamp(p, 0, 1);
      const s = q < 0.7 ? lerp(s0, peak, E.out(q / 0.7)) : lerp(peak, 1, E.io((q - 0.7) / 0.3));
      return { s, o: span(q, 0, 0.35, 'out') };
    }

    // ---------- focus: beats with live lists ----------
    function focus(beats, o) {
      o = o || {};
      const DIM = o.dim == null ? 0.22 : o.dim, X = o.cross == null ? 0.4 : o.cross;
      let t0 = 0;
      const B = beats.map((b) => { const r = Object.assign({}, b, { t0, t1: t0 + b.d }); t0 += b.d; return r; });
      const dur = t0, idx = (t) => { let i = 0; while (i < B.length - 1 && t >= B[i].t1) i++; return i; };
      const dimOf = (b, name) => (b.live && !b.live.includes(name) ? 1 : 0);
      return {
        beats: B, dur, DIM,
        at(t) { const i = idx(t), b = B[i]; return { id: b.id, i, t0: b.t0, t1: b.t1, p: clamp((t - b.t0) / b.d, 0, 1) }; },
        alpha(t, name) {
          const i = idx(t), b = B[i], prev = i ? B[i - 1] : b;
          return 1 - (1 - DIM) * lerp(dimOf(prev, name), dimOf(b, name), span(t, b.t0, b.t0 + X, 'io'));
        },
      };
    }

    // ---------- part: a named <g data-part> drawn once, then only posed, faded, emptied or restored ----------
    function part(root, name, home, html) {
      const g = root.querySelector(`g[data-part="${name}"]`);
      if (!g) throw new Error('Set9FX: no part ' + name);
      let shown = null, last = null, lastA = null, lastT = null;
      return {
        name, g, home: home || [0, 0], html: html == null ? null : html,
        pose(o) {
          o = o || {};
          const h = this.home, x = o.x == null ? h[0] : o.x, y = o.y == null ? h[1] : o.y, s = o.s == null ? 1 : o.s, r = o.r || 0;
          const id = Math.abs(x - h[0]) < 1e-3 && Math.abs(y - h[1]) < 1e-3 && Math.abs(s - 1) < 1e-4 && Math.abs(r) < 1e-4;
          const tr = id ? null : `translate(${r2(x)} ${r2(y)}) rotate(${r2(r * 180 / Math.PI)}) scale(${Math.round(s * 1e4) / 1e4}) translate(${r2(-h[0])} ${r2(-h[1])})`;
          if (tr !== lastT) { if (tr) g.setAttribute('transform', tr); else g.removeAttribute('transform'); lastT = tr; }
          return this.alpha(o.o == null ? 1 : o.o);
        },
        alpha(a) {
          const v = a >= 0.999 ? null : Math.max(0, a).toFixed(3);
          if (v !== lastA) { if (v == null) g.removeAttribute('opacity'); else g.setAttribute('opacity', v); lastA = v; }
          return this;
        },
        vis(on) { on = !!on && this.html != null; if (on === shown) return this; shown = on; last = null; g.innerHTML = on ? this.html : ''; return this; },
        set(s) { if (s === last) return this; last = s; shown = null; g.innerHTML = s; return this; },
        cache(s) { this.html = s; shown = true; last = null; return this; },
      };
    }

    // ---------- gridWarp: strokes, vectors, grids and crayon patches carried by a 2x2 matrix ----------
    // A warp stroke is a Soft 4B pencil stroke stored as (base point, normal offset) pairs, never as screen pixels.
    //   const ws = warpStroke(worldPts, { unit: 160, w: 4, c, seed });  ws.svg(mapFn, { p, iv, dashFrom })
    // mapFn takes a base point to screen (a matrix view, a pose, anything affine). iv = visible [t0, t1] pieces.
    function warpStroke(pts, o) {
      o = Object.assign({ w: 4, c: PAL.ink, op: 1, seed: 931, n: 'stroke', unit: 1, step: 3, closed: false, dash: null }, o || {});
      const v = RP.VARIANTS.sketch[o.variant || 'soft'] || RP.VARIANTS.sketch.soft;
      const R = RP.rng(o.seed + 7), P = o.closed ? pts.concat([pts[0]]) : pts;
      // resample the base evenly in identity pixels (world * unit)
      const scr = P.map((q) => [q[0] * o.unit, q[1] * o.unit]), S0 = RP.arcLen(scr), L0 = S0[S0.length - 1];
      const N = Math.max(2, Math.ceil(L0 / o.step) + 1), base = [], s0 = [];
      for (let i = 0; i < N; i++) {
        const want = L0 * i / (N - 1); let j = 1; while (j < S0.length - 1 && S0[j] < want) j++;
        const u = (want - S0[j - 1]) / ((S0[j] - S0[j - 1]) || 1);
        base.push([lerp(P[j - 1][0], P[j][0], u), lerp(P[j - 1][1], P[j][1], u)]); s0.push(want);
      }
      const strands = [];
      v.passes.slice(0, o.passes || v.passes.length).forEach((ps, k) => {
        const n = o.strands || v.n, hw = o.w * v.hw, sw = Math.max(0.8, 2 * hw / n * (v.sw || 0.7) * 1.6), sh = ps[0] * v.shift * 0.45;
        for (let j = 0; j < n; j++) {
          const u = n === 1 ? 0 : -1 + 2 * (j + 0.5) / n, e = Math.abs(u), off = sh + u * hw + (R() - 0.5) * 0.5;
          const f1 = 1 / (28 + 30 * R()), f2 = 1 / (9 + 8 * R()), p1 = R() * 6.28, p2 = R() * 6.28, a1 = 0.32 + 0.1 * R(), a2 = 0.12;
          const d = s0.map((sv) => off + a1 * Math.sin(sv * f1 + p1) + a2 * Math.sin(sv * f2 + p2));
          const g = 1 + ((v.edge || 1) - 1) * e;
          const op = ps[1] * o.op * (1 - 0.45 * e) * (0.85 + 0.15 * R());
          const dash = o.dash || RP.dashSeq(R, Math.min(L0 * 2.6 + 40, 640), v.dash[0] / g, v.dash[1] / g, v.gap[0] * g, v.gap[1] * g);
          strands.push({ d, op: op.toFixed(2), sw: f(sw * (1 - 0.25 * e)), dash, doff: R() * 30 });
        }
      });
      const M1 = N - 1;
      return {
        base, n: N, o,
        svg(map, q) {
          q = q || {};
          const p = q.p == null ? 1 : clamp(q.p, 0, 1);
          if (p <= 0) return '';
          const B = base.map(map), S = RP.arcLen(B), nm = RP.normals(B);
          const ivs = (q.iv || [[0, 1]]).map(([a, b]) => [a, Math.min(b, p)]).filter(([a, b]) => b - a > 1e-4);
          let out = '';
          ivs.forEach(([ta, tb]) => {
            const ia = ta * M1, ib = tb * M1, i0 = Math.ceil(ia + 1e-9), i1 = Math.floor(ib - 1e-9);
            const at = (arr, x) => { const i = Math.min(M1 - 1, Math.floor(x)), u = x - i; return [lerp(arr[i][0], arr[i + 1][0], u), lerp(arr[i][1], arr[i + 1][1], u)]; };
            const sAt = (x) => { const i = Math.min(M1 - 1, Math.floor(x)); return lerp(S[i], S[i + 1], x - i); };
            const idx = [ia]; for (let i = i0; i <= i1; i++) idx.push(i); idx.push(ib);
            const cl = idx.map((x) => at(B, x)), off0 = sAt(ia);
            let body = '';
            strands.forEach((st) => {
              const pts2 = idx.map((x, k) => {
                const i = Math.min(M1 - 1, Math.floor(x)), u = x - i, nn = nm[Math.round(x)], dd = lerp(st.d[i], st.d[i + 1], u);
                return [cl[k][0] + nn[0] * dd, cl[k][1] + nn[1] * dd];
              });
              body += `<path d="${RP.pathD(pts2, false)}" stroke-opacity="${st.op}" stroke-width="${st.sw}" stroke-dasharray="${st.dash}" stroke-dashoffset="${f(st.doff + off0)}"/>`;
            });
            const tag = cl.length > 12 ? cl.filter((_, k) => k % 3 === 0 || k === cl.length - 1) : cl;
            out += `<g data-k="line" data-n="${q.n || o.n}" data-pts="${tag.map((p2) => f(p2[0]) + ',' + f(p2[1])).join(' ')}"${o.closed && ta === 0 && tb === 1 ? ' data-closed="1"' : ''}>`
              + `<g fill="none" stroke="${q.c || o.c}" stroke-linecap="round" stroke-linejoin="round">${body}</g></g>`;
          });
          return out;
        },
      };
    }
    // visible pieces of segment a->b inside box, minus keep-out boxes (all screen px); returns [[t0, t1], ...]
    function clipIv(a, b, box, keep, minPx) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const lb = (r) => {
        let t0 = 0, t1 = 1;
        const P = [-dx, dx, -dy, dy], Qv = [a[0] - r.x, r.x + r.w - a[0], a[1] - r.y, r.y + r.h - a[1]];
        for (let i = 0; i < 4; i++) {
          if (Math.abs(P[i]) < 1e-12) { if (Qv[i] < 0) return null; continue; }
          const t = Qv[i] / P[i];
          if (P[i] < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
        }
        return t0 < t1 ? [t0, t1] : null;
      };
      const w = lb(box);
      if (!w) return [];
      let iv = [w];
      (keep || []).forEach((r) => {
        const c = lb(r); if (!c) return;
        const nx = [];
        iv.forEach(([s, e]) => { if (c[1] <= s || c[0] >= e) { nx.push([s, e]); return; } if (c[0] > s) nx.push([s, c[0]]); if (c[1] < e) nx.push([c[1], e]); });
        iv = nx;
      });
      const mn = (minPx == null ? 6 : minPx) / L;
      return iv.filter(([s, e]) => e - s > mn);
    }
    // o: { O: [x, y] origin px, U: px per unit, box: plot window px, u: [k0, k1], v: [k0, k1], ext: [lo, hi] world
    //      extent of each line, grid / axis: stroke styles, seed }
    function gridWarp(o) {
      o = Object.assign({ u: [-3, 5], v: [-1, 4], ext: [-4, 7], seed: 9700, step: 14,
        grid: { w: 1.7, c: PAL.c4, op: 0.42, strands: 2, passes: 1 }, axis: { w: 3, c: PAL.ink, op: 0.85, strands: 3, passes: 1 } }, o || {});
      const U = o.U, O = o.O;
      const toScr = (w) => [O[0] + U * w[0], O[1] - U * w[1]];
      const mat = (s, A) => [[1 + s * (A[0][0] - 1), s * A[0][1]], [s * A[1][0], 1 + s * (A[1][1] - 1)]];
      const app = (M, p) => [M[0][0] * p[0] + M[0][1] * p[1], M[1][0] * p[0] + M[1][1] * p[1]];
      const map = (M) => (p) => toScr(app(M, p));
      const lines = [];
      let sd = o.seed;
      for (let k = o.u[0]; k <= o.u[1]; k++) {
        const sty = k === 0 ? o.axis : o.grid;
        lines.push({ k, dir: 'u', st: warpStroke([[k, o.ext[0]], [k, o.ext[1]]], Object.assign({ unit: U, step: o.step, seed: sd += 17, n: k === 0 ? 'axis' : 'grid' }, sty)) });
      }
      for (let k = o.v[0]; k <= o.v[1]; k++) {
        const sty = k === 0 ? o.axis : o.grid;
        lines.push({ k, dir: 'v', st: warpStroke([[o.ext[0], k], [o.ext[1], k]], Object.assign({ unit: U, step: o.step, seed: sd += 17, n: k === 0 ? 'axis' : 'grid' }, sty)) });
      }
      return {
        U, O, toScr, mat, app, map, lines,
        // the grid under M: q.p reveals each visible piece by its own length, q.keep = label boxes to break round
        svg(M, q) {
          q = q || {};
          const mp = map(M);
          let out = '';
          lines.forEach((ln) => {
            const B = ln.st.base, a = mp(B[0]), b = mp(B[B.length - 1]);
            let iv = clipIv(a, b, o.box, q.keep);
            if (q.p != null && q.p < 1) iv = iv.map(([s, e]) => [s, s + (e - s) * clamp(q.p, 0, 1)]).filter(([s, e]) => e - s > 1e-4);
            if (iv.length) out += ln.st.svg(mp, { iv });
          });
          return out;
        },
      };
    }
    // an arrow in world units carried by the same map: shaft revealed by p, two-stroke head once the shaft lands
    function warpVec(from, to, o) {
      o = Object.assign({ w: 5, c: PAL.ink, seed: 9800, unit: 1, hl: 24, n: 'vector' }, o || {});
      const shaft = warpStroke([from, to], { w: o.w, c: o.c, seed: o.seed, unit: o.unit, n: o.n, op: o.op == null ? 1 : o.op, dash: o.dash });
      const wing = (sg) => warpStroke([[-o.hl * Math.cos(0.45), sg * o.hl * Math.sin(0.45)], [0, 0]], { w: o.w, c: o.c, seed: o.seed + (sg > 0 ? 3 : 5), n: 'arrowhead', op: o.op == null ? 1 : o.op, step: 2 });
      const H1 = wing(1), H2 = wing(-1);
      return {
        svg(mp, q) {
          q = q || {};
          const p = q.p == null ? 1 : q.p;
          let s = shaft.svg(mp, { p, c: q.c });
          if (p >= 0.97) {
            const a = mp(from), b = mp(to), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
            const pose = (pt) => [b[0] + pt[0] * d[0] - pt[1] * d[1], b[1] + pt[0] * d[1] + pt[1] * d[0]];
            s += H1.svg(pose, { c: q.c }) + H2.svg(pose, { c: q.c });
          }
          return s;
        },
      };
    }
    // crayon colouring-in of a world-space polygon (tint + -24 deg wax rows + flecks + 3 px misregister) carried by
    // the map, so the wax shears with the space. Rows are cut to the polygon once (convex); the wax group also carries
    // an inline clipPath of the mapped outline (fixed id per seed, rewritten in place each frame, never added to defs).
    function warpCrayon(poly, hue, o) {
      o = Object.assign({ unit: 1, a: 0.22, op: 0.32, gap: 5.5, ang: -24, mis: 3, seed: 9900, n: 'fill' }, o || {});
      const R = RP.rng(o.seed), u = o.unit, P = poly.map((q) => [q[0] * u, -q[1] * u]);
      const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
      const b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
      const an = o.ang * Math.PI / 180, ca = Math.cos(an), sa = Math.sin(an), X = (uu, vv) => [cx + uu * ca - vv * sa, cy + uu * sa + vv * ca];
      const back = (q) => [q[0] / u, -q[1] / u];
      // cut a segment to the convex polygon P (Cyrus-Beck)
      const cut = (a, c) => {
        let t0 = 0, t1 = 1; const d = [c[0] - a[0], c[1] - a[1]];
        let area2 = 0; for (let i = 0; i < P.length; i++) { const p1 = P[i], p2 = P[(i + 1) % P.length]; area2 += p1[0] * p2[1] - p2[0] * p1[1]; }
        const sgn = area2 > 0 ? 1 : -1;
        for (let i = 0; i < P.length; i++) {
          const p1 = P[i], p2 = P[(i + 1) % P.length], e = [p2[0] - p1[0], p2[1] - p1[1]], nIn = [-e[1] * sgn, e[0] * sgn];
          const num = nIn[0] * (a[0] - p1[0]) + nIn[1] * (a[1] - p1[1]), den = nIn[0] * d[0] + nIn[1] * d[1];
          if (Math.abs(den) < 1e-12) { if (num < 0) return null; continue; }
          const t = -num / den; if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
        }
        return t0 < t1 ? [[a[0] + d[0] * t0, a[1] + d[1] * t0], [a[0] + d[0] * t1, a[1] + d[1] * t1]] : null;
      };
      const groups = []; let cur = [], rows = 0;
      for (let vv = -rad; vv < rad; vv += o.gap * (0.75 + 0.5 * R())) {
        const s = cut(X(-rad - 8 + R() * 10, vv), X(rad + 8 - R() * 10, vv + o.gap * 0.35));
        if (s) cur.push(s.map(back));
        if (++rows % 7 === 0 && cur.length) { groups.push({ segs: cur, w: f(3 + R() * 1.6), op: (o.op * (0.75 + 0.5 * R())).toFixed(2) }); cur = []; }
      }
      if (cur.length) groups.push({ segs: cur, w: '3.5', op: o.op.toFixed(2) });
      const fl = [], nF = Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 110), dark = RP.mixHex(hue, PAL.ink, 0.4);
      for (let i = 0; i < nF; i++) {
        const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 6 + R() * 16;
        const far = ((x - b.x0) / (b.x1 - b.x0 + 1) + (y - b.y0) / (b.y1 - b.y0 + 1)) / 2, isDark = R() < 0.08 + 0.45 * far;
        const s = cut([x, y], [x + ca * L, y + sa * L]);
        if (s) fl.push({ s: s.map(back), c: isDark ? dark : PAL.paper, op: (isDark ? 0.12 + 0.2 * R() : 0.25 + 0.3 * R()).toFixed(2), w: f(1 + R() * 1.3) });
      }
      return {
        svg(mp, q) {
          q = q || {};
          const m = o.mis, M = (p) => { const r = mp(p); return [r[0] + m, r[1] + m]; };
          const d = RP.pathD(poly.map(M), true);
          let zig = '';
          groups.forEach((g) => { zig += `<path d="${g.segs.map((sg) => { const a = M(sg[0]), c = M(sg[1]); return `M${f(a[0])} ${f(a[1])}L${f(c[0])} ${f(c[1])}`; }).join('')}" stroke-width="${g.w}" stroke-opacity="${g.op}"/>`; });
          let fls = '';
          fl.forEach((k) => { const a = M(k.s[0]), c = M(k.s[1]); fls += `<path d="M${f(a[0])} ${f(a[1])}L${f(c[0])} ${f(c[1])}" stroke="${k.c}" stroke-opacity="${k.op}" stroke-width="${k.w}"/>`; });
          return `<path data-k="area" data-n="${q.n || o.n}" d="${d}" fill="none" fill-rule="evenodd" stroke="none"/><path d="${d}" fill="${hue}" fill-opacity="${q.a == null ? o.a : q.a}"/>`
            + `<defs><clipPath id="wc${o.seed}"><path d="${d}"/></clipPath></defs>`
            + `<g clip-path="url(#wc${o.seed})" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${hue}">${zig}</g>${fls}</g>`;
        },
      };
    }

    return { E, span, clamp, lerp, cr, along, prefix, anchor, stroke, trace, sweep, travel, pulse, pop, focus, part,
      warpStroke, clipIv, gridWarp, warpVec, warpCrayon };
  };
})();
