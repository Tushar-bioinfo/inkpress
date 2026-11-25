// V4 Set 5 transferable motion kit.
//
// A motion never draws a body. It only moves a PART: a named <g data-part="..."> that the page drew once with the
// kit (crayon + Soft 4B pencil), or it hands back a progress value that a part redraws itself from. So the same
// motion works on any asset or sub-part:
//   dock   - ligand -> receptor cleft here; the same call moves a tRNA onto a codon, a vesicle onto a membrane.
//   lens   - membrane ring -> receptor window here; any small ring on any asset opening into any detail box.
//   slide  - transcription bubble along DNA here; a ribosome along mRNA, a kernel window along a row.
//   pop    - phosphate lands; any small state marker appearing (a bound dot, an ion, a count).
//   focus  - dims the parts that are not in the current beat to 0.22 (V3 pacing: non-focus 0.22 on rose).
//
//   const M = Set5Motion;
//   const lig = M.part(svg, 'ligand', [1550, 321]);          // home = where the part was drawn
//   lig.pose(M.dock(p, { from: [1712, 300], to: [1550, 321], s0: 0.52, r0: 0.42, lift: 70 }));
//   const tl = M.timeline([{ id: 'open', d: 2 }, { id: 'dock', d: 3.8, live: ['receptor'] }, ...]);
//   tl.at(t) -> { id, i, p, t0, t1 };  tl.alpha(t, 'cell') -> 1 or 0.22, cross-faded over 0.4 s
//
// Hidden parts are emptied (part.vis(false)), not made transparent, so the annotation check only ever sees what
// the frame shows.
(function () {
  'use strict';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const E = {
    lin: (t) => t,
    io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  };
  // progress of t inside [t0, t1], clamped and eased
  function span(t, t0, t1, ease) { return (E[ease || 'io'] || E.io)(clamp((t - t0) / (t1 - t0), 0, 1)); }
  // Catmull-Rom through P, n samples per span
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
  function qbez(a, c, b, t) { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; }
  const r2 = (v) => Math.round(v * 100) / 100;

  // A named part. pose({x, y, s, r, o}) places the part's home point at (x, y), scaled by s and turned by r
  // (radians) about that point; o is its opacity. vis(on) puts its markup in or empties it.
  function part(root, name, home, html) {
    const g = root.querySelector(`g[data-part="${name}"]`);
    if (!g) throw new Error('Set5Motion: no part ' + name);
    let shown = null;
    return {
      name, g, home: home || [0, 0], html: html == null ? null : html,
      pose(o) {
        o = o || {};
        const h = this.home, x = o.x == null ? h[0] : o.x, y = o.y == null ? h[1] : o.y, s = o.s == null ? 1 : o.s, r = o.r || 0;
        const id = Math.abs(x - h[0]) < 1e-3 && Math.abs(y - h[1]) < 1e-3 && Math.abs(s - 1) < 1e-4 && Math.abs(r) < 1e-4;
        if (id) g.removeAttribute('transform');
        else g.setAttribute('transform', `translate(${r2(x)} ${r2(y)}) rotate(${r2(r * 180 / Math.PI)}) scale(${(Math.round(s * 1e4) / 1e4)}) translate(${r2(-h[0])} ${r2(-h[1])})`);
        this.alpha(o.o == null ? 1 : o.o);
        return this;
      },
      alpha(a) { if (a >= 0.999) g.removeAttribute('opacity'); else g.setAttribute('opacity', a.toFixed(3)); return this; },
      vis(on) { if (on === shown) return this; shown = on; g.innerHTML = on ? (this.html || '') : ''; return this; },
      set(html) { g.innerHTML = html; shown = true; return this; },
    };
  }

  // dock: fly from `from` to `to` on an arc lifted by `lift` px, growing s0 -> s1 and turning r0 -> r1, then settle:
  // overshoot `settle` px past the target along the approach and spring back. p in [0, 1]; flight is the first 80 %.
  // Optional: via = waypoints between from and to (a smooth curve runs through them, e.g. hop over an obstacle),
  // grow = [q0, q1] the stretch of the flight in which the part grows s0 -> s1 (stay small while clearing things),
  // turn = q by which the turn r0 -> r1 is done.
  function dock(p, o) {
    const a = o.from, b = o.to, lift = o.lift == null ? 60 : o.lift, st = o.settle == null ? 7 : o.settle, cut = 0.8;
    const c = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - lift];
    const s0 = o.s0 == null ? 1 : o.s0, s1 = o.s1 == null ? 1 : o.s1, r0 = o.r0 || 0, r1 = o.r1 || 0;
    const gr = o.grow || [0, 1], tn = o.turn || 1;
    const path = o.via ? cr([a].concat(o.via, [b]), 16) : null;
    if (p <= cut) {
      const q = E.io(p / cut), pt = path ? along(path, q) : qbez(a, c, b, q);
      return { x: pt[0], y: pt[1], s: lerp(s0, s1, span(q, gr[0], gr[1], 'io')), r: lerp(r0, r1, span(q, 0, tn, 'io')) };
    }
    // approach direction at the end of the flight
    const pe = path ? path[path.length - 4] : c;
    const dx = b[0] - pe[0], dy = b[1] - pe[1], L = Math.hypot(dx, dy) || 1, k = Math.sin(Math.PI * (p - cut) / (1 - cut)) * st;
    return { x: b[0] + dx / L * k, y: b[1] + dy / L * k, s: s1, r: r1 };
  }

  // lens: a ring on one asset travels along a curve (via) and opens into a detail box. Returns the lens circle
  // (centre, radius, opacity) and the pose of the box's content part (home = box centre), which grows out of the
  // ring: scale from ring size to 1, faded in over the first quarter.
  function lens(p, o) {
    const R = o.ring, B = o.box, bc = [B.x + B.w / 2, B.y + B.h / 2], via = o.via || [(R.x + bc[0]) / 2, Math.max(R.y, bc[1]) + 120];
    const q = E.io(p), c = qbez([R.x, R.y], via, bc, q), s0 = (2 * R.r) / Math.max(B.w, B.h);
    const s = lerp(s0, 1, q), rad = Math.max(R.r, 0.5 * Math.hypot(B.w, B.h) * s + 8);
    return {
      c, r: rad, o: p < 0.78 ? 1 : 1 - span(p, 0.78, 1, 'lin'),
      content: { x: c[0], y: c[1], s, o: span(p, 0, 0.25, 'out') },
    };
  }

  // slide: a redraw parameter from a to b (the part redraws itself at that value), and a point at arc-length
  // fraction p along a polyline for parts that simply ride a path.
  function slide(p, a, b) { return lerp(a, b, p); }
  function along(pts, p) {
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const want = clamp(p, 0, 1) * L[L.length - 1];
    let i = 1; while (i < L.length - 1 && L[i] < want) i++;
    const u = (want - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
    return [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)];
  }
  // the first fraction p of a polyline (by arc length): a strand growing out of its source
  function grow(pts, p) {
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const want = clamp(p, 0, 1) * L[L.length - 1], out = [pts[0]];
    for (let i = 1; i < pts.length; i++) { if (L[i] <= want) out.push(pts[i]); else { const u = (want - L[i - 1]) / ((L[i] - L[i - 1]) || 1); out.push([lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]); break; } }
    return out;
  }

  // pop: a small marker lands: scale 0 -> ~1.1 -> 1 with a quick fade in.
  function pop(p) { return { s: p <= 0 ? 0.001 : Math.max(0.001, E.back(clamp(p, 0, 1))), o: span(p, 0, 0.3, 'out') }; }

  // pulse: a ring breathes once (1 -> 1+amp -> 1), to say "this one" before it moves.
  function pulse(p, amp) { return { s: 1 + (amp == null ? 0.16 : amp) * Math.sin(Math.PI * clamp(p, 0, 1)) }; }

  // timeline of beats [{ id, d, live }]; live lists the parts in focus (absent = everything in focus).
  function timeline(beats, o) {
    o = o || {};
    const DIM = o.dim == null ? 0.22 : o.dim, X = o.cross == null ? 0.4 : o.cross;
    let t0 = 0;
    const B = beats.map((b) => { const r = Object.assign({}, b, { t0, t1: t0 + b.d }); t0 += b.d; return r; });
    const dur = t0;
    const idx = (t) => { let i = 0; while (i < B.length - 1 && t >= B[i].t1) i++; return i; };
    const dimOf = (b, name) => (b.live && !b.live.includes(name) ? 1 : 0);
    return {
      beats: B, dur,
      at(t) { const i = idx(t), b = B[i]; return { id: b.id, i, t0: b.t0, t1: b.t1, p: clamp((t - b.t0) / b.d, 0, 1), local: t - b.t0 }; },
      // opacity of a part at t: 1 in focus, DIM out of focus, cross-faded over X s at each beat start
      alpha(t, name) {
        const i = idx(t), b = B[i], prev = i ? B[i - 1] : b;
        const d = lerp(dimOf(prev, name), dimOf(b, name), span(t, b.t0, b.t0 + X, 'io'));
        return 1 - (1 - DIM) * d;
      },
    };
  }

  window.Set5Motion = { E, span, qbez, clamp, lerp, part, dock, lens, slide, along, grow, pop, pulse, timeline };
})();
