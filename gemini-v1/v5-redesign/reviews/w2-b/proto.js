// W2-B Stage 1 prototype layer (NOT engine code). Candidate V5 treatments for Ink.fx.{qMark, ponder, pulse,
// bluntArrow, dualSync, basisShear, gridWarp}, written ONLY on public S.* / Ink.riso / Ink.micro / Ink.motion so the
// picked option ports 1:1 into engine/fx.js in Stage 2: every shape inside S.g({ reg: true }), palette tokens only,
// no raw colours, no Math.random, no off / offX / offY, no CSS/SVG filters, hand text >= 34 px.
(function (global) {
  'use strict';
  const P = (global.W2B = {});
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1);
  const easeIO = (p) => { const t = clamp(p, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeOut = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
  const easeBack = (p) => { const t = clamp(p, 0, 1), c1 = 1.70158; return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const reg = (S, fn, extra) => S.g(Object.assign({ reg: true }, extra || {}), fn);
  const dark = (S) => Boolean(S && S.pal && S.pal.dark);

  // ---------- geometry ----------
  function circPts(cx, cy, r, n) { const k = n || Math.max(28, Math.round(TAU * r / 8)); const o = []; for (let i = 0; i < k; i++) { const a = i / k * TAU; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }
  const rr = (x, y, w, h, r, step) => Ink.riso.rrectPts(x, y, w, h, r, step || 8);
  function cum(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; }
  function prefix(pts, t) {
    const s = cum(pts), L = s[s.length - 1] * clamp(t, 0, 1), out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (s[i] <= L) { out.push(pts[i]); continue; }
      const k = (L - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1]);
      out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]);
      break;
    }
    return out;
  }
  function trimEnd(pts, d) { const L = cum(pts); return prefix(pts, Math.max(0, (L[L.length - 1] - d) / Math.max(1e-6, L[L.length - 1]))); }
  function trimStart(pts, d) { return trimEnd(pts.slice().reverse(), d).reverse(); }
  function quad(p0, cp, p1, n) { const o = []; for (let i = 0; i <= (n || 24); i++) { const t = i / (n || 24), u = 1 - t; o.push([u * u * p0[0] + 2 * u * t * cp[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * cp[1] + t * t * p1[1]]); } return o; }
  function tanAt(pts) { const a = pts[pts.length - 2], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }
  // a cloud: |sin| scallops (7 bumps) on a circle
  function cloudPts(cx, cy, r, bumps) { const o = [], k = bumps || 7, n = 84; for (let i = 0; i < n; i++) { const a = i / n * TAU; const q = r * (0.84 + 0.2 * Math.abs(Math.sin(k / 2 * a + 0.35))); o.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); } return o; }
  function edgeToward(box, c, tgt) {
    const dx = tgt[0] - c[0], dy = tgt[1] - c[1];
    const tx = Math.abs(dx) > 1e-6 ? box.w / 2 / Math.abs(dx) : Infinity, ty = Math.abs(dy) > 1e-6 ? box.h / 2 / Math.abs(dy) : Infinity;
    const t = Math.min(tx, ty); return [c[0] + dx * t, c[1] + dy * t];
  }
  P.util = { circPts, rr, prefix, trimEnd, trimStart, quad, cloudPts, edgeToward, easeIO, easeOut, easeBack, seg, clamp, lerp };

  // =====================================================================================================
  // 1. Shared V4 "?" mark — Ink.fx.qMark(S, cx, cy, r, { style, a }) — reused by lesson.js qMark / QDRAW
  //   A PASTEL COIN : the 2-A Soft Pastel pill as a disc (plate shadow, pastel c3, 4B edge) + ink "?"
  //   B NEON RING   : paper disc, crisp c3 rim + C1 6-rung glow ladder; "?" lit (night glyph = lit ink)
  //   C CLOUD STAMP : scalloped c3 crayon thought-cloud + 2 trailing pips + a DRAWN wax "?" (stroke + dot)
  // =====================================================================================================
  function qMark(S, cx, cy, r, o) {
    o = o || {};
    const st = o.style || 'A', a = o.a != null ? o.a : 1, size = Math.max(34, Math.round(r * 1.45));
    if (!(a > 0.002)) return null;
    reg(S, () => {
      if (st === 'A') {
        S.tagBody({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, { c: 'c3', padX: 0, padY: 0, r, a, id: `qA${Math.round(cx)}-${Math.round(cy)}` });
        S.label(cx, cy, '?', { font: 'hand', size, c: 'ink', anchor: 'middle', preserveCase: true, a });
      } else if (st === 'B') {
        S.circle(cx, cy, r, { c: 'c3', fc: 'paper', fill: 'solid', fillAlpha: 0.96, w: Math.max(3, r * 0.08), overshoot: 0, wobble: 0, a, live: o.live != null ? o.live : 1 });
        S.focusGlow({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, r }, { tok: 'c3', live: o.live != null ? o.live : 1, a });
        S.label(cx, cy, '?', { font: 'hand', size, c: 'c3', anchor: 'middle', preserveCase: true, a, live: o.live != null ? o.live : 1 });
      } else {
        S.cell(cloudPts(cx, cy, r, 7), { c: 'c3', a, seed: 300 + Math.round(r) });
        S.pip(cx - r * 0.98, cy + r * 0.9, Math.max(3, r * 0.17), { c: 'c3', a, seed: 311 });
        S.pip(cx - r * 1.28, cy + r * 1.2, Math.max(2.4, r * 0.1), { c: 'c3', a, seed: 312 });
        // the drawn "?": hook (arc over the top) -> neck -> stem; the dot is a separate ink dot
        const hc = [cx, cy - r * 0.2], R0 = r * 0.27, hook = [];
        for (let i = 0; i <= 18; i++) { const t = (195 + (415 - 195) * i / 18) * Math.PI / 180; hook.push([hc[0] + R0 * Math.cos(t), hc[1] + R0 * Math.sin(t)]); }
        hook.push([cx + r * 0.02, cy + r * 0.12], [cx, cy + r * 0.24]);
        const g = dark(S) ? 'deep' : 'ink', w = Math.max(4, r * 0.15);
        S.path(hook, { c: g, w, wobble: 0, a });
        S.dot(cx, cy + r * 0.48, Math.max(2.6, w * 0.62), { c: g, fc: g, fill: 'solid', w: 0, a });
      }
    });
    return { cx, cy, r, box: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r } };
  }
  P.qMark = qMark;

  // =====================================================================================================
  // 2. fx.ponder — deeper fade (>= 0.86) + the shared ? mark
  //   A: one flat paper veil 0.90, ? r=44 over a centred hand prompt
  //   B: spotlight: veil 0.86 ('deep' on night, paper on rose) x the C1 focus dim (rest -> 0.45) = ~0.94 fade
  //   C: layered paper: veil 0.86 + a stock card (S.plotBox) holding the prompt, ? stamped on its corner
  // =====================================================================================================
  function ponder(S, box, p, o) {
    o = o || {};
    const st = o.style || 'A', b = box, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const veilA = (o.scrim != null ? o.scrim : (st === 'A' ? 0.9 : 0.86)) * easeOut(seg(p, 0, 0.45));
    const tA = easeOut(seg(p, 0.15, 0.7));
    const prompt = o.prompt || 'What flips when b = −2?';
    reg(S, () => {
      const veilTok = st === 'B' && dark(S) ? 'deep' : 'paper';
      S.rect(b.x, b.y, b.w, b.h, { c: veilTok, fc: veilTok, fill: 'solid', fillAlpha: veilA, w: 0, wobble: 0, dim: false });
    });
    if (tA <= 0.02) return { cx, cy };
    // KaTeX sits in an HTML overlay ABOVE the SVG, so a paper veil never covers math: the pause must also drive
    // the C1 focus dim (every non-live item -> o.dim). A / C: dim without glow (style 'none'); B keeps the neon.
    if (st !== 'B') S.focus({ style: 'none', dim: o.dim != null ? o.dim : 0.3 });
    else S.focus({ dim: o.dim != null ? o.dim : 0.3 });
    const say = (fn) => S.g({ live: false, dim: false }, () => reg(S, fn));
    if (st === 'C') {
      const cw = Math.min(b.w - 160, prompt.length * 56 * 0.56 + 140), ch = 190, x0 = cx - cw / 2, y0 = cy - ch / 2 + 20;
      S.g({ a: tA }, () => S.plotBox(x0, y0, cw, ch, { seed: 911 }));
      S.g({ live: tA }, () => qMark(S, x0 + 6, y0 + 4, 44, { style: 'C', a: tA }));
      say(() => S.label(cx + 20, y0 + ch / 2, prompt, { font: 'hand', size: 56, c: 'ink', anchor: 'middle', preserveCase: true, a: tA }));
    } else {
      S.g({ live: tA }, () => qMark(S, cx, cy - 70, 44, { style: st, a: tA, live: tA }));
      say(() => S.label(cx, cy + 50, prompt, { font: 'hand', size: 56, c: 'ink', anchor: 'middle', preserveCase: true, a: tA }));
    }
    return { cx, cy, box: b };
  }
  P.ponder = ponder;

  // =====================================================================================================
  // 3. fx.pulse — shape-aware breath (box -> its rounded outline, point -> organic ring)
  //   A ECHO RINGS : 3 4B-pencil echoes of the item's own outline, widening + fading (breath = spacing)
  //   B NEON BREATH: crisp c3 rim + C1 glow ladder whose strength k breathes (no ring geometry moves)
  //   C WAVE TICKS : riso "emanation" ticks normal to the outline; tick length breathes; point = sunburst
  // `k` = breath amount 0..1 (pose of Ink.motion.pulse); sheets show k = 1 (the peak).
  // =====================================================================================================
  function outline(at, pad) {
    if (at.w != null) return { pts: rr(at.x - pad, at.y - pad, at.w + 2 * pad, at.h + 2 * pad, Math.min(26 + pad * 0.6, (at.h + 2 * pad) / 2), 6), box: { x: at.x - pad, y: at.y - pad, w: at.w + 2 * pad, h: at.h + 2 * pad }, round: false };
    return { pts: circPts(at.cx, at.cy, at.r + pad), box: { x: at.cx - at.r - pad, y: at.cy - at.r - pad, w: 2 * (at.r + pad), h: 2 * (at.r + pad) }, round: true };
  }
  function normalsOf(pts) {
    const n = pts.length; return pts.map((q, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1; return [ty / L, -tx / L]; });
  }
  function pulse(S, at, k, o) {
    o = o || {};
    const st = o.style || 'A', c = o.c || 'c3';
    reg(S, () => {
      if (st === 'A') {
        [0, 1, 2].forEach((j) => {
          const ol = outline(at, 10 + j * 15 * (0.4 + 0.6 * k));
          const pts = ol.round ? Ink.riso.blobPts(at.cx, at.cy, at.r + 10 + j * 15 * (0.4 + 0.6 * k), 40 + j, 18) : ol.pts;
          S.poly(pts, { c, fill: null, w: [4.4, 3.2, 2.4][j], a: [1, 0.55, 0.28][j] * (j === 0 ? 1 : k), pen: '4b', seed: 70 + j });
        });
      } else if (st === 'B') {
        const ol = outline(at, 10);
        S.poly(ol.pts, { c, fill: null, w: 3.4, wobble: 0, live: k, seed: 80 });
        S.focusGlow(ol.round ? Object.assign({}, ol.box, { r: ol.box.w / 2 }) : Object.assign({}, ol.box, { r: 26 }), { tok: c, live: k });
      } else {
        const ol = outline(at, 12), L = 10 + 18 * k;
        if (ol.round) {
          for (let i = 0; i < 10; i++) {
            const a = i / 10 * TAU - Math.PI / 2, r0 = at.r + 14, r1 = r0 + (i % 2 ? 0.6 : 1) * (L + 6);
            S.line(at.cx + r0 * Math.cos(a), at.cy + r0 * Math.sin(a), at.cx + r1 * Math.cos(a), at.cy + r1 * Math.sin(a), { c: i % 2 ? 'c1' : c, w: 4, wobble: 0 });
          }
        } else {
          const pts = ol.pts, N = normalsOf(pts), cs = cum(pts.concat([pts[0]])), per = cs[cs.length - 1], gap = 34;
          let next = 0, j = 0;
          for (let i = 0; i < pts.length; i++) {
            if (cs[i] < next) continue;
            next += gap; j++;
            const q = pts[i], n = N[i], l = (j % 2 ? 1 : 0.6) * L;
            S.line(q[0] - n[0] * 2, q[1] - n[1] * 2, q[0] - n[0] * (2 + l), q[1] - n[1] * (2 + l), { c: j % 3 === 0 ? 'c1' : c, w: 4, wobble: 0 });
          }
          void per;
        }
      }
    });
  }
  P.pulse = pulse;

  // =====================================================================================================
  // 4. fx.bluntArrow — inhibition as an event: draw-on -> T-bar snaps (easeBack) -> halt accent -> settle
  //   A ELBOW HALT   : orthogonal elbow with a rounded corner; the target goes quiet (its body dims, "off")
  //   B ARC + WAX    : curved route, crayon-wide underlay + crisp core; a ghost bar echo shows the recoil
  //   C STRAIGHT SHOCK: straight shot, tail dashed (speed), 2 shock arcs bend round the bar on the target side
  // route: stage-px polyline already trimmed to the source / target edges. Built on micro.bluntArrow (>= 3.6 px
  // coloured shaft + capsule T-bar via S.cell); while drawing on, only the shaft is shown.
  // =====================================================================================================
  function bluntArrow(S, route, p, o) {
    o = o || {};
    const st = o.style || 'A', c = o.c || 'c2', w = o.w || 5.6, bar = o.bar || 36;
    const tDraw = easeIO(seg(p, 0, 0.55)), tBar = seg(p, 0.5, 0.7), tRec = seg(p, 0.6, 1);
    const recoil = Math.sin(Math.PI * tRec) * 16 * (1 - tRec * 0.3);
    let pts = route;
    if (recoil > 0.2) pts = trimEnd(route, recoil);
    const [ux, uy] = tanAt(route), nx = -uy, ny = ux, end = route[route.length - 1];
    if (tBar <= 0) {
      const sh = prefix(route, tDraw);
      if (sh.length >= 2) reg(S, () => {
        if (st === 'B') S.path(sh, { c, w: w * 3.2, a: 0.22, wobble: 0 });
        S.path(sh, { c, w, wobble: 0 });
      });
      return { done: false };
    }
    const sb = easeBack(tBar);
    reg(S, () => {
      if (st === 'B') S.path(pts, { c, w: w * 3.2, a: 0.22, wobble: 0 });
      if (st === 'C') {
        const L = cum(pts), tot = L[L.length - 1], tail = prefix(pts, 0.38), head = trimStart(pts, tot * 0.38);
        S.path(tail, { c, w, dash: [12, 9], wobble: 0, a: 0.8 });
        Ink.micro.bluntArrow(S, head, { c, w, bar: bar * sb });
      } else {
        Ink.micro.bluntArrow(S, pts, { c, w, bar: bar * sb });
      }
      const e = pts[pts.length - 1];
      if (st === 'B' && tRec > 0 && tRec < 1) {
        // ghost bar echo where the bar hit (recoil shown as a fading double)
        S.line(end[0] - nx * bar, end[1] - ny * bar, end[0] + nx * bar, end[1] + ny * bar, { c, w: 5, a: 0.35 * (1 - tRec), wobble: 0 });
      }
      if (st === 'B' && tRec >= 1) {
        S.line(e[0] - ux * 12 - nx * bar * 0.7, e[1] - uy * 12 - ny * bar * 0.7, e[0] - ux * 12 + nx * bar * 0.7, e[1] - uy * 12 + ny * bar * 0.7, { c, w: 3, a: 0.4, wobble: 0 });
      }
      if (st === 'C') {
        const sk = easeOut(seg(p, 0.6, 0.95));
        [1, 2].forEach((j) => {
          // shock rings bounce back toward the source (the hit is refused), opening round the bar
          const R = bar * (0.55 + 0.5 * j) * (0.6 + 0.4 * sk), arc = [];
          const base = Math.atan2(-uy, -ux);
          for (let i = 0; i <= 16; i++) { const t = base + (-1.05 + 2.1 * i / 16); arc.push([e[0] + ux * 6 + R * Math.cos(t), e[1] + uy * 6 + R * Math.sin(t)]); }
          S.path(arc, { c, w: 4.4 - j * 1.2, a: (1 - 0.3 * j) * sk, wobble: 0 });
        });
      }
      if (st === 'A') {
        // halt plate: two short stop strokes parallel to the bar, behind it
        const hk = easeOut(seg(p, 0.62, 0.9));
        [16, 28].forEach((d, j) => S.line(e[0] - ux * (d + 6) - nx * bar * 0.55, e[1] - uy * (d + 6) - ny * bar * 0.55, e[0] - ux * (d + 6) + nx * bar * 0.55, e[1] - uy * (d + 6) + ny * bar * 0.55, { c, w: 3, a: hk * (j ? 0.35 : 0.6), wobble: 0 }));
      }
    });
    return { done: true, quiet: easeOut(seg(p, 0.65, 1)) };
  }
  P.bluntArrow = bluntArrow;

  // =====================================================================================================
  // 5. fx.dualSync — the value visibly travels and lands
  //   A PILL BEAD  : solid tether + chevron; the bead IS a Soft Pastel tag carrying the live readout
  //   B TWIN GAUGES: dashed tether + crayon pip bead; destination wax bar fills to the source value on arrival
  //   C WAX TRAIL  : crayon ribbon grows behind the bead, ghost dash ahead; readout on a knockout pill
  // =====================================================================================================
  function dualSync(S, A, B, p, o) {
    o = o || {};
    const st = o.style || 'A', c = o.c || 'c3';
    const ca = [A.x + A.w / 2, A.y + A.h / 2], cb = [B.x + B.w / 2, B.y + B.h / 2];
    const p0 = edgeToward(A, ca, cb), p1 = edgeToward(B, cb, ca);
    const p0b = [p0[0] + 14, p0[1]], p1b = [p1[0] - 22, p1[1]];
    const lift = o.lift || 220, cp = [(p0b[0] + p1b[0]) / 2, (p0b[1] + p1b[1]) / 2 + lift];
    const arc = quad(p0b, cp, p1b, 40), tp = easeIO(p), bead = prefix(arc, tp).slice(-1)[0];
    const val = o.value != null ? o.value : 1.48, str = `z = ${(val * clamp(tp * 1.02, 0, 1)).toFixed(2)}`;
    const head = () => { const [ux, uy] = tanAt(arc), e = arc[arc.length - 1], hl = 18; S.path([[e[0] - ux * hl - uy * hl * 0.6, e[1] - uy * hl + ux * hl * 0.6], e, [e[0] - ux * hl + uy * hl * 0.6, e[1] - uy * hl - ux * hl * 0.6]], { c, w: 4, wobble: 0 }); };
    reg(S, () => {
      if (st === 'A') {
        S.path(arc, { c, w: 4, wobble: 0, a: 0.9 }); head();
      } else if (st === 'B') {
        S.path(arc, { c, w: 3.4, dash: [10, 8], wobble: 0, a: 0.85 }); head();
      } else {
        const done = prefix(arc, tp), ahead = trimStart(arc, cum(arc).slice(-1)[0] * tp);
        if (done.length >= 2) { S.path(done, { c, w: 14, a: 0.26, wobble: 0 }); S.path(done, { c, w: 3.6, wobble: 0 }); }
        if (ahead.length >= 2) S.path(ahead, { c: 'mute', w: 3, dash: [8, 10], a: 0.6, wobble: 0 });
        head();
      }
    });
    if (st === 'A') {
      S.tag(bead[0], bead[1], str, { c, size: 38, rot: 0, preserveCase: true });
    } else if (st === 'B') {
      S.pip(bead[0], bead[1], 15, { c, seed: 501 });
      const bw = A.w - 80, by = A.y + A.h - 62;
      S.bar(A.x + 40, by, bw, 26, 0.74, { c, fc: c });
      S.bar(B.x + 40, B.y + B.h - 62, bw, 26, 0.74 * easeOut(seg(p, 0.72, 1)), { c, fc: c });
      reg(S, () => S.label(cp[0], cp[1] - lift * 0.5 + 18, str, { font: 'num', size: 40, c, anchor: 'middle', preserveCase: true }));
    } else {
      S.pip(bead[0], bead[1], 17, { c, seed: 502 });
      Ink.micro.label(S, str, [bead[0], bead[1] - 58], { size: 38, c, font: 'num', anchor: 'middle', knockoutPill: true, prefer: ['above', 'below'], within: { x: A.x + A.w + 20, y: 90, w: B.x - A.x - A.w - 40, h: cp[1] - 60 } });
    }
    return { arc, bead };
  }
  P.dualSync = dualSync;

  // =====================================================================================================
  // 6. fx.basisShear — bigger object (unit = 0.36 x min side), grounded on the stock
  //   A CRAYON CELL : clipped c4 grid, dashed unit square, crayon parallelogram + 4B rim, i / j vectors, det tag
  //   B RIDE-ALONG  : identity grid ghost behind, a big "F" body sheared with the plane (ghost F dashed)
  //   C AREA STORY  : grid + parallelogram, plus two wax bars beside: area 1 -> det (how much area grew)
  // =====================================================================================================
  const shearMat = (t, M) => [[lerp(1, M[0][0], t), lerp(0, M[0][1], t)], [lerp(0, M[1][0], t), lerp(1, M[1][1], t)]];
  function basisShear(S, box, p, o) {
    o = o || {};
    const st = o.style || 'A', b = box, unit = Math.min(b.w, b.h) * (o.k || 0.36);
    const t = easeIO(p), M = shearMat(t, o.mat || [[1.35, 0.55], [-0.25, 1.05]]), det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
    const O = [b.x + (o.ox != null ? o.ox : 0.3) * b.w, b.y + (o.oy != null ? o.oy : 0.66) * b.h];
    const mp = (x, y) => [O[0] + (M[0][0] * x + M[0][1] * y) * unit, O[1] - (M[1][0] * x + M[1][1] * y) * unit];
    const id = (x, y) => [O[0] + x * unit, O[1] - y * unit];
    S.plotBox(b.x, b.y, b.w, b.h, { seed: 600 + st.charCodeAt(0) });
    const inner = { x: b.x + 14, y: b.y + 14, w: b.w - 28, h: b.h - 28 };
    reg(S, () => S.clip(inner, () => {
      const R = 5;
      if (st === 'B') for (let k = -R; k <= R; k++) {
        S.line(...id(k, -R), ...id(k, R), { c: 'mute', w: 1.6, a: 0.35, dash: [6, 8], wobble: 0, noCut: true });
        S.line(...id(-R, k), ...id(R, k), { c: 'mute', w: 1.6, a: 0.35, dash: [6, 8], wobble: 0, noCut: true });
      }
      for (let k = -R; k <= R; k++) {
        const ax = k === 0;
        S.line(...mp(k, -R), ...mp(k, R), { c: ax ? 'ink' : 'c4', w: ax ? 3 : 2, a: ax ? 0.75 : 0.42, wobble: 0, noCut: true });
        S.line(...mp(-R, k), ...mp(R, k), { c: ax ? 'ink' : 'c4', w: ax ? 3 : 2, a: ax ? 0.75 : 0.42, wobble: 0, noCut: true });
      }
    }));
    if (st === 'B') {
      const F = [[0, 0], [0.38, 0], [0.38, 0.62], [0.95, 0.62], [0.95, 0.95], [0.38, 0.95], [0.38, 1.22], [1.15, 1.22], [1.15, 1.58], [0, 1.58]];
      reg(S, () => S.poly(F.map(([x, y]) => id(x, y)), { c: 'mute', fill: null, w: 2.4, dash: [8, 7], sharp: true, a: 0.8 }));
      S.cell(F.map(([x, y]) => mp(x, y)), { c: 'c1', seed: 611 });
    } else {
      reg(S, () => S.poly([id(0, 0), id(1, 0), id(1, 1), id(0, 1)], { c: 'mute', fill: null, w: 2.4, dash: [8, 7], sharp: true, a: 0.8 }));
      const par = [mp(0, 0), mp(1, 0), mp(1, 1), mp(0, 1)];
      S.crayon(par, { c: det >= 0 ? 'c3' : 'c2', seed: 612 });
      reg(S, () => S.poly(par, { c: det >= 0 ? 'c3' : 'c2', fill: null, w: 3.4, sharp: true, pen: '4b' }));
    }
    const [ix, iy] = mp(1, 0), [jx, jy] = mp(0, 1);
    Ink.micro.vector(S, O[0], O[1], ix, iy, { c: 'c1', w: 'hero' });
    Ink.micro.vector(S, O[0], O[1], jx, jy, { c: 'c4', w: 'hero' });
    // basis labels pinned to their tips (fixed: no drifting): i just past its tip, j on the outer (left) side of j
    const tipLbl = (tx, ty, side) => { const dx = tx - O[0], dy = ty - O[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L; return side ? [tx + uy * side * 44 + ux * 8, ty - ux * side * 44 + uy * 8] : [tx + ux * 40, ty + uy * 40 + 8]; };
    Ink.micro.label(S, 'i', tipLbl(ix, iy, 0), { font: 'hand', size: 44, c: 'c1', anchor: 'middle', knockoutPill: true, fixed: true });
    Ink.micro.label(S, 'j', tipLbl(jx, jy, 1), { font: 'hand', size: 44, c: 'c4', anchor: 'middle', knockoutPill: true, fixed: true });
    if (st === 'A' || o.detTag) S.tag(b.x + b.w - 150, b.y + 60, `det ${det.toFixed(2)}`, { c: 'c3', size: 36, rot: 0, preserveCase: true });
    if (st === 'C') {
      const bx = b.x + b.w - 250, bw = 200, maxD = 2;
      Ink.micro.knockout(S, { x: bx - 18, y: b.y + 26, w: bw + 36, h: 172 }, { r: 18, pad: 0 });
      reg(S, () => {
        S.label(bx + bw / 2, b.y + 54, 'area', { font: 'hand', size: 36, c: 'ink', anchor: 'middle', preserveCase: true });
        S.label(bx + bw / 2, b.y + 170, `x ${det.toFixed(2)}`, { font: 'num', size: 36, c: 'c3', anchor: 'middle', preserveCase: true });
      });
      S.bar(bx, b.y + 84, bw, 24, 1 / maxD, { c: 'mute', fc: 'mute' });
      S.bar(bx, b.y + 118, bw, 24, clamp(det / maxD, 0, 1), { c: 'c3', fc: 'c3' });
    }
    return { det, M };
  }
  P.basisShear = basisShear;

  // =====================================================================================================
  // 7. fx.gridWarp — zoomed in (U ~ 0.27 x short side, ~4 cells across), on the stock
  //   A LIT CELL  : warped grid + the unit cell coloured in crayon + basis arrows
  //   B GHOST     : identity grid ghost under the warped grid + a body (house) carried by the matrix
  //   C MINIMAP   : zoomed grid + a corner inset of the whole plane with a c3 lens frame on the zoom window
  // =====================================================================================================
  function gridWarp(S, box, p, o) {
    o = o || {};
    const st = o.style || 'A', b = box, Mo = Ink.motion, U = o.U || Math.min(b.w, b.h) * 0.27;
    const O = [b.x + b.w * 0.36, b.y + b.h * 0.64], target = o.mat || [[1.15, 0.6], [0.1, 1]];
    S.plotBox(b.x, b.y, b.w, b.h, { seed: 700 + st.charCodeAt(0) });
    const inner = { x: b.x + 14, y: b.y + 14, w: b.w - 28, h: b.h - 28 };
    const G = Mo.gridWarp({ box: inner, O, U, u: [-3, 4], v: [-2, 3], ext: [-5, 6], seed: 9700, grid: { c: 'c4', w: 2.2, a: 0.5 }, axis: { c: 'ink', w: 3.2, a: 0.85 } });
    const Mx = G.mat(Mo.E.io(clamp(p, 0, 1)), target), mp = G.map(Mx);
    if (st === 'B') { const G0 = Mo.gridWarp({ box: inner, O, U, u: [-3, 4], v: [-2, 3], ext: [-5, 6], seed: 9800, grid: { c: 'mute', w: 1.6, a: 0.28 }, axis: { c: 'mute', w: 2, a: 0.4 } }); G0.draw(S, G0.mat(0, target)); }
    G.draw(S, Mx);
    if (st === 'B') {
      const H = [[0.3, 0], [1.5, 0], [1.5, 1], [0.9, 1.6], [0.3, 1]];
      S.cell(H.map(mp), { c: 'c1', seed: 711 });
    } else {
      S.crayon([[0, 0], [1, 0], [1, 1], [0, 1]].map(mp), { c: 'c1', seed: 712 });
    }
    const [ix, iy] = mp([1, 0]), [jx, jy] = mp([0, 1]);
    Ink.micro.vector(S, O[0], O[1], ix, iy, { c: 'c1', w: 'hero' });
    Ink.micro.vector(S, O[0], O[1], jx, jy, { c: 'c4', w: 'hero' });
    if (st === 'C') {
      const mw = 230, mh = 160, mx = b.x + b.w - mw - 26, my = b.y + 26, u = 15, oo = [mx + mw * 0.4, my + mh * 0.62];
      S.plotBox(mx, my, mw, mh, { seed: 721 });
      reg(S, () => S.clip({ x: mx + 6, y: my + 6, w: mw - 12, h: mh - 12 }, () => {
        for (let k = -12; k <= 12; k++) {
          const a0 = [oo[0] + (Mx[0][0] * k + Mx[0][1] * -12) * u, oo[1] - (Mx[1][0] * k + Mx[1][1] * -12) * u], a1 = [oo[0] + (Mx[0][0] * k + Mx[0][1] * 12) * u, oo[1] - (Mx[1][0] * k + Mx[1][1] * 12) * u];
          const b0 = [oo[0] + (Mx[0][0] * -12 + Mx[0][1] * k) * u, oo[1] - (Mx[1][0] * -12 + Mx[1][1] * k) * u], b1 = [oo[0] + (Mx[0][0] * 12 + Mx[0][1] * k) * u, oo[1] - (Mx[1][0] * 12 + Mx[1][1] * k) * u];
          S.line(a0[0], a0[1], a1[0], a1[1], { c: k ? 'c4' : 'ink', w: k ? 1.2 : 2, a: k ? 0.45 : 0.8, wobble: 0, noCut: true });
          S.line(b0[0], b0[1], b1[0], b1[1], { c: k ? 'c4' : 'ink', w: k ? 1.2 : 2, a: k ? 0.45 : 0.8, wobble: 0, noCut: true });
        }
      }));
      // lens frame = the main window in minimap units
      const s = u / U, lx = oo[0] + (inner.x - O[0]) * s, ly = oo[1] + (inner.y - O[1]) * s;
      reg(S, () => S.poly(rr(lx, ly, inner.w * s, inner.h * s, 4, 4), { c: 'c3', fill: null, w: 3, wobble: 0 }));
    }
    return { mat: Mx };
  }
  P.gridWarp = gridWarp;
})(typeof window !== 'undefined' ? window : globalThis);
