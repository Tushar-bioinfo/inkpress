// W2-B Stage 1, round 3: three fresh executions of fx.pulse + fx.bluntArrow (round-2 redraw discarded by the user).
//   1 WAX HALO + RIBBON : pulse = crisp rim + a wide translucent wax band that swells; arrow = wax ribbon under a
//                         crisp core on an elbow, big capsule bar
//   2 TARGET LOCK       : pulse = corner brackets that open out + dashed outline; arrow = Z route, dashed while it
//                         travels, solid on contact; the target is locked by the same brackets in the arrow colour
//   3 RIPPLE + GENE     : pulse = broken ripple rings; arrow = repressor lands on the operator of a gene track
//                         (promoter flag -> lacZ block goes quiet)
// Same rules: public S.* / Ink.riso / Ink.micro only, reg: true, palette tokens, no random, no filters.
(function (global) {
  'use strict';
  const W = global.W2B, U = W.util;
  const { clamp, seg, easeIO, easeOut, easeBack, prefix, trimEnd, quad, rr, circPts } = U;
  const reg = (S, fn, extra) => S.g(Object.assign({ reg: true }, extra || {}), fn);
  const cum = (pts) => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; };
  const tanAt = (pts) => { const a = pts[pts.length - 2], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const outlineAt = (at, pad) => (at.w != null
    ? rr(at.x - pad, at.y - pad, at.w + 2 * pad, at.h + 2 * pad, Math.min(22 + pad * 0.7, (at.h + 2 * pad) / 2), 6)
    : circPts(at.cx, at.cy, at.r + pad));
  // pieces of a closed outline: n windows per loop, each `fill` of its window long, rotated by `phase` (0..1)
  function broken(pts, n, fill, phase) {
    const P = pts.concat([pts[0]]), s = cum(P), per = s[s.length - 1], out = [];
    let cur = null;
    for (let i = 0; i < P.length; i++) {
      const u = ((s[i] / per + phase) * n) % 1;
      if (u < fill) { (cur = cur || []).push(P[i]); } else if (cur) { if (cur.length > 1) out.push(cur); cur = null; }
    }
    if (cur && cur.length > 1) out.push(cur);
    return out;
  }

  // ---------------- pulse ----------------
  function pulse3(S, at, k, o) {
    o = o || {};
    const st = o.style || 1, c = o.c || 'c3';
    let reach = 14;
    reg(S, () => {
      if (st === 1) {
        const band = 22 + 12 * k;
        S.poly(outlineAt(at, 10 + band / 2), { c, fill: null, w: band, a: 0.16 + 0.12 * k, wobble: 0 });
        S.poly(outlineAt(at, 10), { c, fill: null, w: 4.6, wobble: 0 });
        reach = 10 + band;
      } else if (st === 2) {
        const pad = 14 + 16 * k;
        S.poly(outlineAt(at, 10), { c, fill: null, w: 2.6, dash: [10, 8], a: 0.75, wobble: 0 });
        if (at.w != null) {
          const L = Math.min(56, at.w / 4, at.h / 3), x0 = at.x - pad, y0 = at.y - pad, x1 = at.x + at.w + pad, y1 = at.y + at.h + pad;
          [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].forEach(([x, y, sx, sy]) => {
            S.path([[x + sx * L, y], [x, y], [x, y + sy * L]], { c, w: 6, wobble: 0 });
          });
        } else {
          const R = at.r + pad;
          [45, 135, 225, 315].forEach((a0) => {
            const arc = []; for (let i = 0; i <= 8; i++) { const t = (a0 - 24 + 48 * i / 8) * Math.PI / 180; arc.push([at.cx + R * Math.cos(t), at.cy + R * Math.sin(t)]); }
            S.path(arc, { c, w: 6, wobble: 0 });
          });
        }
        reach = pad + 4;
      } else {
        [[12, 4.6, 1, 0], [30, 3.4, 0.6, 0.17], [48, 2.6, 0.32, 0.33]].forEach(([pad, w, al, ph], j) => {
          const pp = j === 0 ? pad : pad * (0.55 + 0.45 * k);
          broken(outlineAt(at, pp), at.w != null ? 6 : 4, j === 0 ? 1.01 : 0.62, ph).forEach((pc) => S.path(pc, { c, w, a: j === 0 ? 1 : al * k, wobble: 0 }));
          reach = pp + 4;
        });
      }
    });
    return { reach };
  }
  W.pulse3 = pulse3;

  // ---------------- blunt arrow ----------------
  // shaft draws on (0..0.5), bar snaps (0.46..0.66, easeBack), shaft end recoils 18 px and settles (0.58..0.95)
  function arrow3(S, route, p, o) {
    o = o || {};
    const st = o.style || 1, c = o.c || 'c2', w = o.w || 6.4, bar = o.bar || 50;
    const tDraw = easeIO(seg(p, 0, 0.5)), tBar = seg(p, 0.46, 0.66), tRec = seg(p, 0.58, 0.95);
    const recoil = Math.sin(Math.PI * tRec) * 18;
    const [ux, uy] = tanAt(route), nx = -uy, ny = ux;
    const shaftSt = (contact) => ({ c, w, wobble: 0, dash: st === 2 && !contact ? [16, 11] : undefined });
    if (tBar <= 0) {
      const sh = prefix(route, tDraw);
      if (sh.length >= 2) reg(S, () => {
        if (st === 1) S.path(sh, { c, w: 24, a: 0.2, wobble: 0 });
        S.path(sh, shaftSt(false));
        const e = sh[sh.length - 1];
        S.dot(e[0], e[1], w * 0.95, { c, fc: c, fill: 'solid', w: 0 });
      });
      return { end: route[route.length - 1], bar: null };
    }
    const pts = recoil > 0.3 ? trimEnd(route, recoil) : route;
    if (st === 1) reg(S, () => S.path(pts, { c, w: 24, a: 0.2, wobble: 0 }));
    Ink.micro.bluntArrow(S, pts, { c, w, bar: bar * easeBack(tBar) });
    const e = pts[pts.length - 1];
    const hb = bar + 8, hu = 10;
    return { end: e, bar: { x: e[0] - Math.abs(nx) * hb - Math.abs(ux) * hu, y: e[1] - Math.abs(ny) * hb - Math.abs(uy) * hu, w: 2 * (Math.abs(nx) * hb + Math.abs(ux) * hu), h: 2 * (Math.abs(ny) * hb + Math.abs(uy) * hu) } };
  }
  W.arrow3 = arrow3;

  // routes
  function elbow(p0, p1, r) {
    const sx = Math.sign(p1[0] - p0[0]) || 1, sy = Math.sign(p1[1] - p0[1]) || 1, out = [p0, [p1[0] - sx * r, p0[1]]];
    for (let i = 1; i <= 10; i++) { const t = i / 10 * Math.PI / 2; out.push([p1[0] - sx * r + sx * r * Math.sin(t), p0[1] + sy * r - sy * r * Math.cos(t)]); }
    out.push(p1);
    return out;
  }
  // Z: horizontal -> down at xm -> horizontal into p1 (two rounded corners)
  function zRoute(p0, p1, xm, r) {
    const out = [p0, [xm - r, p0[1]]];
    for (let i = 1; i <= 8; i++) { const t = i / 8 * Math.PI / 2; out.push([xm - r + r * Math.sin(t), p0[1] + r - r * Math.cos(t)]); }
    out.push([xm, p1[1] - r]);
    for (let i = 1; i <= 8; i++) { const t = i / 8 * Math.PI / 2; out.push([xm + r - r * Math.cos(t), p1[1] - r + r * Math.sin(t)]); }
    out.push(p1);
    return out;
  }
  W.routes = { elbow, zRoute, quad };
  W.lockBrackets = function (S, box, k, c) {
    const pad = 12 + 8 * (1 - k), L = Math.min(48, box.w / 4, box.h / 3), x0 = box.x - pad, y0 = box.y - pad, x1 = box.x + box.w + pad, y1 = box.y + box.h + pad;
    reg(S, () => [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].forEach(([x, y, sx, sy]) => S.path([[x + sx * L, y], [x, y], [x, y + sy * L]], { c, w: 6, wobble: 0, a: k })));
  };
})(typeof window !== 'undefined' ? window : globalThis);
