// W2-B Stage 1, round 2 (user picks: group 1 = C, group 2 = A redrawn, group 3 = B + C trail + A det tag).
// Same rules as proto.js: public S.* / Ink.riso / Ink.micro only, reg: true, palette tokens, no random, no filters.
(function (global) {
  'use strict';
  const W = global.W2B, U = W.util;
  const { clamp, seg, easeIO, easeOut, easeBack, prefix, trimEnd, trimStart, quad, rr, circPts, edgeToward } = U;
  const reg = (S, fn, extra) => S.g(Object.assign({ reg: true }, extra || {}), fn);
  const cum = (pts) => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; };
  const tanAt = (pts) => { const a = pts[pts.length - 2], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };

  // ---------- pulse A2: echo rings, cleaner ----------
  // ring 0 = crisp registered c3 outline hugging the item (always there while pulsing);
  // rings 1-2 = 4B pencil echoes of the SAME outline, spread by the breath k and fading outward (even 18 px steps).
  function outlineAt(at, pad) {
    if (at.w != null) { const h = at.h + 2 * pad; return rr(at.x - pad, at.y - pad, at.w + 2 * pad, h, Math.min(22 + pad * 0.7, h / 2), 6); }
    return circPts(at.cx, at.cy, at.r + pad);
  }
  function pulseA2(S, at, k, o) {
    o = o || {};
    const c = o.c || 'c3', base = o.pad != null ? o.pad : 12, step = 18;
    reg(S, () => {
      S.poly(outlineAt(at, base), { c, fill: null, w: 4.6, wobble: 0, sharp: at.w != null ? false : undefined });
      [1, 2].forEach((j) => {
        const kk = clamp(k * 1.15 - (j - 1) * 0.15, 0, 1);
        if (kk <= 0.02) return;
        S.poly(outlineAt(at, base + j * step * (0.35 + 0.65 * kk)), { c, fill: null, w: j === 1 ? 3.4 : 2.6, a: (j === 1 ? 0.62 : 0.32) * kk, pen: '4b', seed: 70 + j });
      });
    });
    return { reach: base + 2 * step * (0.35 + 0.65 * k) };
  }
  W.pulseA2 = pulseA2;

  // ---------- bluntArrow A2: elbow halt, cleaner ----------
  // route: elbow with a generous rounded corner; 6.4 px coloured shaft; capsule T-bar (micro.bluntArrow) snaps in
  // with easeBack; the shaft end recoils 18 px and settles; two halt strokes (brake lines) sit square behind the bar.
  function elbow(p0, p1, r) {
    // horizontal from p0, then vertical into p1 (rounded corner radius r)
    const sx = Math.sign(p1[0] - p0[0]) || 1, sy = Math.sign(p1[1] - p0[1]) || 1, out = [p0, [p1[0] - sx * r, p0[1]]];
    for (let i = 1; i <= 10; i++) { const t = i / 10 * Math.PI / 2; out.push([p1[0] - sx * r + sx * r * Math.sin(t), p0[1] + sy * r - sy * r * Math.cos(t)]); }
    out.push(p1);
    return out;
  }
  function bluntArrowA2(S, route, p, o) {
    o = o || {};
    const c = o.c || 'c2', w = o.w || 6.4, bar = o.bar || 46;
    const tDraw = easeIO(seg(p, 0, 0.5)), tBar = seg(p, 0.46, 0.66), tRec = seg(p, 0.58, 0.95);
    const recoil = Math.sin(Math.PI * tRec) * 18;
    const [ux, uy] = tanAt(route), nx = -uy, ny = ux;
    if (tBar <= 0) {
      const sh = prefix(route, tDraw);
      if (sh.length >= 2) reg(S, () => {
        S.path(sh, { c, w, wobble: 0 });
        const e = sh[sh.length - 1];
        S.dot(e[0], e[1], w * 0.9, { c, fc: c, fill: 'solid', w: 0 });
      });
      return { quiet: 0, end: route[route.length - 1] };
    }
    const pts = recoil > 0.3 ? trimEnd(route, recoil) : route;
    Ink.micro.bluntArrow(S, pts, { c, w, bar: bar * easeBack(tBar) });
    const e = pts[pts.length - 1], hk = easeOut(seg(p, 0.62, 0.9));
    if (hk > 0.01) reg(S, () => {
      [[22, 0.62, 4.4, 0.75], [38, 0.4, 3.4, 0.45]].forEach(([d, l, sw, al]) => {
        const cx = e[0] - ux * d, cy = e[1] - uy * d, h = bar * l * (0.6 + 0.4 * hk);
        S.line(cx - nx * h, cy - ny * h, cx + nx * h, cy + ny * h, { c, w: sw, a: al * hk, wobble: 0, noCut: true });
      });
    });
    return { quiet: easeOut(seg(p, 0.66, 1)), end: e, bar: { x: e[0] - Math.abs(nx) * bar - Math.abs(ux) * 8, y: e[1] - Math.abs(ny) * bar - Math.abs(uy) * 8, w: 2 * (Math.abs(nx) * bar + Math.abs(ux) * 8), h: 2 * (Math.abs(ny) * bar + Math.abs(uy) * 8) } };
  }
  W.elbow = elbow;
  W.bluntArrowA2 = bluntArrowA2;

  // ---------- dualSync B + C trail ----------
  // twin wax gauges (B: destination fills to the source value on arrival) + crayon trail growing behind the bead,
  // ghost dash ahead (C) + readout on a knockout pill riding above the bead (C).
  function dualSyncBC(S, A, B, p, o) {
    o = o || {};
    const c = o.c || 'c3', val = o.value != null ? o.value : 0.74;
    const ca = [A.x + A.w / 2, A.y + A.h / 2], cb = [B.x + B.w / 2, B.y + B.h / 2];
    const p0 = edgeToward(A, ca, cb), p1 = edgeToward(B, cb, ca);
    const p0b = [p0[0] + 14, p0[1]], p1b = [p1[0] - 22, p1[1]];
    const lift = o.lift || 220, cp = [(p0b[0] + p1b[0]) / 2, (p0b[1] + p1b[1]) / 2 + lift];
    const arc = quad(p0b, cp, p1b, 48), tp = easeIO(p), tot = cum(arc).slice(-1)[0];
    const done = prefix(arc, tp), ahead = trimStart(arc, tot * tp), bead = done[done.length - 1];
    reg(S, () => {
      if (done.length >= 2) { S.path(done, { c, w: 16, a: 0.24, wobble: 0 }); S.path(done, { c, w: 4, wobble: 0 }); }
      if (ahead.length >= 2) S.path(ahead, { c: 'mute', w: 3, dash: [8, 10], a: 0.6, wobble: 0 });
      const [ux, uy] = tanAt(arc), e = arc[arc.length - 1], hl = 20;
      S.path([[e[0] - ux * hl - uy * hl * 0.6, e[1] - uy * hl + ux * hl * 0.6], e, [e[0] - ux * hl + uy * hl * 0.6, e[1] - uy * hl - ux * hl * 0.6]], { c: tp >= 0.98 ? c : 'mute', w: 4, wobble: 0, a: tp >= 0.98 ? 1 : 0.6 });
    });
    const bw = A.w - 80;
    S.bar(A.x + 40, A.y + A.h - 64, bw, 28, val, { c, fc: c });
    S.bar(B.x + 40, B.y + B.h - 64, bw, 28, val * easeOut(seg(p, 0.78, 1)), { c, fc: c });
    S.pip(bead[0], bead[1], 17, { c, seed: 502 });
    Ink.micro.label(S, val.toFixed(2), [bead[0], bead[1] - 56], { size: 40, c, font: 'num', anchor: 'middle', knockoutPill: true, fixed: true });
    return { arc, bead };
  }
  W.dualSyncBC = dualSyncBC;
})(typeof window !== 'undefined' ? window : globalThis);
