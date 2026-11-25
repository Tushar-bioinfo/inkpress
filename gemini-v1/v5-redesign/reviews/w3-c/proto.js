// W3-C Stage 1 prototype layer (NOT engine code). Three candidate V5 treatments (A / B / C) for the story
// patterns: compare-two (overhaul), follow-one (transitions), and the build-up / worked-calc / tour /
// one-driver / break-it craft pass. Every scene resolves the exact atlas spec (specs.js) through Ink.resolve and
// draws the real form through Ink.formIn; only the pattern layer (staging, tokens, pills, readouts) is new.
// Palette tokens only, seeded, no filters, no Math.random. Each scene is one frozen frame.
(function (global) {
  'use strict';
  const P = (global.W3C = {});
  const SP = global.W3C_SPECS;
  const W = 1920, H = 1080, SAFE = 110;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const E = () => (Ink.motion && Ink.motion.E) || { io: (t) => t, out: (t) => t, spring: (t) => t, back: (t) => t };
  const keep = (S, fn) => S.g({ dim: false, reg: true }, fn);
  const reg = (S, fn) => S.g({ reg: true }, fn);
  const fmt = (n, dec) => Number(n.value).toFixed(dec != null ? dec : (n.dec != null ? n.dec : 2));
  const center = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const inset = (b, d) => ({ x: b.x + d, y: b.y + d, w: b.w - 2 * d, h: b.h - 2 * d });

  // ---- resolved figs (cached per key) ----
  const FIGS = {};
  function fig(key) {
    if (FIGS[key]) return FIGS[key];
    const r = Ink.resolve({ ...SP[key], id: SP[key].id + '-w3c' }, { comp: 'timed', target: 'html' });
    if (!r.ok) throw new Error(`${key}: ${r.errors[0]}`);
    FIGS[key] = r.fig;
    return r.fig;
  }
  const st = (f, computed, extra) => ({ data: f.data, params: f.params, variant: f.variant, computed, reveal: 1, focus: null, liveP: 0, t: 0, live: false, role: null, mark: null, ...(extra || {}) });
  const beginMicro = (S) => { if (Ink.micro && Ink.micro.beginFrame) Ink.micro.beginFrame(S, { within: { x: SAFE, y: SAFE, w: W - 2 * SAFE, h: H - 2 * SAFE } }); };

  // A crayon check stroke (seen / done): a thick pencil tick, never a flat disc.
  function check(S, x, y, s, c) {
    S.path([[x - s * 0.5, y + s * 0.02], [x - s * 0.12, y + s * 0.42], [x + s * 0.55, y - s * 0.45]], { c: c || 'c4', w: Math.max(7, s * 0.16), wobble: 0.25 });
  }
  // Broken ripple arcs (landing): three short arcs per ring, never a closed circle.
  function ripple(S, x, y, r, a, c) {
    if (a <= 0.01) return;
    for (let k = 0; k < 3; k++) {
      const a0 = (k * 120 + 20) * Math.PI / 180, a1 = a0 + 70 * Math.PI / 180, pts = [];
      for (let j = 0; j <= 10; j++) { const t = mix(a0, a1, j / 10); pts.push([x + r * Math.cos(t), y + r * Math.sin(t)]); }
      S.path(pts, { c: c || 'c3', w: 5, a, wobble: 0 });
    }
  }
  const qbez = (p0, p1, p2, t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  function route(a, b, bow) {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const ctrl = [mx + (-dy / L) * bow, my + (dx / L) * bow];
    return { at: (t) => qbez(a, ctrl, b, t), pts: (t0, t1, n) => { const out = []; for (let i = 0; i <= (n || 24); i++) out.push(qbez(a, ctrl, b, mix(t0, t1, i / (n || 24)))); return out; } };
  }

  // =====================================================================================================
  // GROUP 1 · compare-two overhaul (final settled frame)
  // =====================================================================================================
  P.compareScene = function (key) {
    return {
      id: 'w3c-cmp-' + key, dur: 1, seed: 41, static: true,
      draw(S) {
        beginMicro(S);
        const f = fig('compareTwo'), cA = f.computed, cB = f.computedB, cL = f.computedLink, r = cA.readout;
        const nA = cA.nums[r], nB = cB.nums[r], ratio = cL.nums.ratio;
        const dec = nA.dec != null ? nA.dec : 4;
        const pA = fmt(nA, dec), pB = fmt(nB, dec);
        const sym = cA.readoutLabel || 'P';
        const parm = (p) => `\\sigma = ${p.sd}\\quad c = ${p.cut}`;
        const stateA = st(f, cA, { role: 'a' }), stateB = { ...st(f, cB, { role: 'b' }), data: f.b.data, params: f.b.params };
        const panel = (b, state, seed) => { S.plotBox(b.x, b.y, b.w, b.h, { seed }); Ink.formIn(S, f, inset(b, 22), state); };
        const ratioStr = Number(ratio.value).toFixed(ratio.dec) + (ratio.unit || '');

        if (key === 'A') {
          // BALANCED PANELS: A | ratio card | B, each on its own stock, matched scale, pills on top.
          const bA = { x: 140, y: 230, w: 590, h: 560 }, bB = { x: 1190, y: 230, w: 590, h: 560 }, card = { x: 780, y: 270, w: 360, h: 520 };
          panel(bA, stateA, 11); panel(bB, stateB, 12);
          S.tag(bA.x + bA.w / 2, 170, `\\mathrm{A}\\quad ${parm(f.params)}`, { c: 'c1', math: true, size: 44 });
          S.tag(bB.x + bB.w / 2, 170, `\\mathrm{B}\\quad ${parm(f.b.params)}`, { c: 'c2', math: true, size: 44 });
          S.plotBox(card.x, card.y, card.w, card.h, { seed: 13 });
          S.math(960, 350, `\\dfrac{${sym}_B}{${sym}_A}`, { size: 60, c: 'mute' });
          S.math(960, 520, `\\dfrac{\\cb{${pB}}}{\\ca{${pA}}}`, { size: 64 });
          S.withNums(cL, () => S.val('ratio', 960, 700, { hero: true, size: 140, c: 'c3' }));
          S.withNums(cA, () => S.val(r, bA.x + bA.w / 2, 880, { size: 60, c: 'c1', pre: `${sym}  ` }));
          S.withNums(cB, () => S.val(r, bB.x + bB.w / 2, 880, { size: 60, c: 'c2', pre: `${sym}  ` }));
          return;
        }
        if (key === 'B') {
          // OPEN BRIDGE: both panels up top; their readouts drop into pills that bridge into a lit c3 medallion.
          const bA = { x: 140, y: 150, w: 620, h: 480 }, bB = { x: 1160, y: 150, w: 620, h: 480 };
          const yP = 760, xA = bA.x + bA.w / 2, xB = bB.x + bB.w / 2;
          let tA, tB;
          keep(S, () => {
          panel(bA, stateA, 21); panel(bB, stateB, 22);
          S.line(xA, bA.y + bA.h + 6, xA, yP - 40, { c: 'c1', w: 'mark' });
          S.line(xB, bB.y + bB.h + 6, xB, yP - 40, { c: 'c2', w: 'mark' });
          tA = S.tag(xA, yP, `${sym}_A = ${pA}`, { c: 'c1', math: true, size: 52 });
          tB = S.tag(xB, yP, `${sym}_B = ${pB}`, { c: 'c2', math: true, size: 52 });
          S.math(960, 400, `\\dfrac{${sym}_B}{${sym}_A}`, { size: 76, c: 'mute' });
          const d = Number(nB.value) - Number(nA.value);
          S.math(960, 900, `\\Delta ${sym} = ${d >= 0 ? '+' : '-'}${Math.abs(d).toFixed(2)}`, { size: 52, c: 'mute' });
          });
          const med = S.label(960, yP, ratioStr, { hero: true, font: 'num', size: 120, c: 'c3', live: 1, padX: 40, padY: 18, preserveCase: true });
          keep(S, () => {
            const mL = med ? med.x - 8 : 860, mR = med ? med.x + med.w + 8 : 1060;
            S.line(tA.anchors.right[0] + 10, yP, mL, yP, { c: 'c3', w: 'mark', noCut: true });
            S.line(mR, yP, tB.anchors.left[0] - 10, yP, { c: 'c3', w: 'mark', noCut: true });
          });
          return;
        }
        // C · DRAFTING PLATE: one plate, A and B on a shared baseline guide; a comparison bar strip below.
        const plate = { x: 140, y: 180, w: 1640, h: 470 };
        S.plotBox(plate.x, plate.y, plate.w, plate.h, { seed: 31 });
        const fA = { x: 170, y: 205, w: 770, h: 420 }, fB = { x: 980, y: 205, w: 770, h: 420 };
        Ink.formIn(S, f, fA, stateA); Ink.formIn(S, f, fB, stateB);
        const lineBox = (Ink.partBoxes(f, fA)[0] || {}).box;
        if (lineBox) S.line(plate.x + 24, lineBox.y + lineBox.h / 2, plate.x + plate.w - 24, lineBox.y + lineBox.h / 2, { c: 'mute', w: 'guide', dash: '14 12' });
        S.line(960, plate.y + 30, 960, plate.y + plate.h - 30, { c: 'mute', w: 'guide', dash: '14 12' });
        S.tag(190, 140, 'A', { c: 'c1', size: 44 });
        S.math(250, 140, parm(f.params), { size: 40, c: 'mute', anchor: 'start' });
        S.tag(1000, 140, 'B', { c: 'c2', size: 44 });
        S.math(1060, 140, parm(f.b.params), { size: 40, c: 'mute', anchor: 'start' });
        const bx = 250, bw = 700;
        [['A', 'c1', cA, nA, 735], ['B', 'c2', cB, nB, 845]].forEach(([nm, c, cc, n, y]) => {
          S.tag(190, y, nm, { c, size: 44 });
          S.bar(bx, y - 24, bw, 48, Number(n.value), { c, ticks: false });
          S.withNums(cc, () => S.val(r, bx + bw * Number(n.value) + 24, y, { size: 52, c, anchor: 'start' }));
        });
        S.label(bx, 930, '0', { size: 40, c: 'mute', font: 'num' });
        S.label(bx + bw, 930, '1', { size: 40, c: 'mute', font: 'num' });
        S.math(1260, 790, `\\dfrac{${sym}_B}{${sym}_A} =`, { size: 76 });
        S.withNums(cL, () => S.val('ratio', 1580, 790, { hero: true, size: 150, c: 'c3' }));
      },
    };
  };

  // =====================================================================================================
  // GROUP 2 · follow-one transitions (filmstrip: stop 1 settled | mid 1->2 | stop 2 settled)
  // =====================================================================================================
  // phase = { k, p }: the token has travelled fraction p of the way from stop k-1 to stop k (p = 1: settled at k).
  P.FOLLOW_PHASES = [{ k: 0, p: 1, name: 'stop 1 settled' }, { k: 1, p: 0.5, name: 'mid 1 → 2' }, { k: 1, p: 1, name: 'stop 2 settled' }];
  P.followScene = function (key, ph, opt) {
    const gk = (opt && opt.glow != null) ? opt.glow : 1;   // round 2: glow strength multiplier (B picked at a softer glow)
    return {
      id: `w3c-fol-${key}-${ph.k}-${ph.p}-g${gk}`, dur: 1, seed: 43, static: true,
      draw(S) {
        beginMicro(S);
        const f = fig('followOne'), c = f.computed, items = c.items;
        const sl = Ink.slots('hero+read', f.ctx);
        const parts = Ink.partBoxes(f, sl.hero);
        const steps = c.steps.map((s) => ({ item: items.indexOf(s.focus), focus: s.focus, num: s.num }));
        const spot = (j) => { const pb = parts[steps[j].item]; return pb && pb.mark ? [pb.mark.x, pb.mark.y] : null; };
        const box = (j) => { const pb = parts[steps[j].item]; return pb && (pb.liveBox || pb.box); };
        const nodeName = (j) => { const id = steps[j].focus; const nd = c.geom.nodes.find((e) => e.id === id); return nd ? nd.name : id; };
        const k = ph.k, p = clamp(ph.p, 0, 1), moving = p < 1 && k > 0, e = E();
        const prevK = Math.max(0, k - 1);
        // Form focus: while the token moves the old stop keeps its focus and fades; the edge to the new stop lights on arrival.
        const formFocus = moving ? steps[prevK].focus : steps[k].focus;
        const formLive = (moving ? 1 - e.io(p) : 1) * gk;
        if (key === 'C') keep(S, () => {
          // the spotlight plate hands over UNDER the form: the old stop's plate fades as the new one's rises
          const nb = box(k), ob = box(prevK);
          if (moving && ob) S.tagBody(ob, { c: 'c3', padX: 26, padY: 16, a: 0.9 * (1 - e.io(p)) });
          if (nb) S.tagBody(nb, { c: 'c3', padX: 26, padY: 16, a: moving ? 0.9 * e.io(p) : 0.9 });
        });
        Ink.formIn(S, f, sl.hero, st(f, c, { focus: formFocus, liveP: Math.max(0.02, formLive), live: true }));
        const a = spot(prevK), b = spot(k);
        if (!a || !b) return;
        const rt = route(a, b, key === 'C' ? 0 : 60);
        const q = moving ? (key === 'C' ? e.io(p) : e.io(p)) : 1;
        const pos = k === 0 ? a : rt.at(q);
        // Readout panel (right): the current stop's name on a pill + its number (or a ? cloud before any number).
        const rd = sl.read, rx = rd.x + rd.w / 2;
        const numOf = (j) => steps[j].num && c.nums[steps[j].num] ? c.nums[steps[j].num] : null;

        if (key === 'A') {
          // GLOW BEAD + LIT TRAIL: the incoming stop's glow rises while the old one falls (overlapping cross-fade).
          if (moving) {
            const nb = box(k);
            if (nb) keep(S, () => S.focusGlow({ x: nb.x - 6, y: nb.y - 6, w: nb.w + 12, h: nb.h + 12 }, { tok: 'c3', live: e.io(p) }));
            keep(S, () => {
              // tapered lit trail: three segments, thinner and fainter toward the tail
              [[0.0, 0.18, 3, 0.35], [0.18, 0.36, 5, 0.6], [0.36, 0.5, 8, 1]].forEach(([u0, u1, w, al]) => S.g({ live: al }, () => S.path(rt.pts(q * u0 / 0.5, q * u1 / 0.5, 10), { c: 'c3', w, a: al, wobble: 0 })));
              [0.3, 0.2, 0.11].forEach((d, i) => { const w = rt.at(Math.max(0, q - d)); S.pip(w[0], w[1], 8 + i * 3, { c: 'c3', a: 0.35 + i * 0.2, seed: 60 + i }); });
            });
          }
          keep(S, () => S.g({ live: 1 }, () => S.pip(pos[0], pos[1], 24, { c: 'c3', seed: 51 })));
          keep(S, () => readA(S, rx, rd, k, p, moving));
        } else if (key === 'B') {
          // LIT WIRE + STEP PILL: the wire lights as it fills; a pill rides above the bead carrying the new number.
          keep(S, () => {
            if (moving) S.g({ live: gk }, () => S.path(rt.pts(0, q, 28), { c: 'c3', w: 'hero', wobble: 0 }));
            S.g({ live: (moving ? 1 : 0.6) * gk }, () => S.pip(pos[0], pos[1], 18, { c: 'c3', seed: 52 }));
            const n = numOf(k), txt = n ? `p = ${fmt(n)}` : `${k + 1} / ${steps.length}`;
            const lift = moving ? 70 : 64;
            const px = clamp(pos[0], sl.hero.x + 120, sl.hero.x + sl.hero.w - 120);
            S.line(pos[0], pos[1] - 20, px, pos[1] - lift + 30, { c: 'c3', w: 'guide' });
            S.tag(px, pos[1] - lift, txt, { c: 'c3', math: Boolean(n), size: 40, live: moving ? 0.6 * gk : 0 });
            if (!moving && k > 0) { ripple(S, pos[0] - 4, pos[1], 44, 0.7); ripple(S, pos[0] - 4, pos[1], 68, 0.35); }
          });
          keep(S, () => readB(S, rx, rd, k, p, moving));
        } else {
          // SPOTLIGHT HANDOFF + BREADCRUMBS: visited stops keep a dashed crumb trail and hollow pips; the spotlight
          // plate moves with the token; the readout swaps with a spring.
          keep(S, () => {
            const visited = []; for (let j = 0; j < k; j++) visited.push(spot(j));
            if (visited.length) {
              const trail = visited.concat([pos]);
              S.path(trail, { c: 'c3', w: 'mark', dash: '10 12', wobble: 0 });
              visited.forEach((v, j) => S.pip(v[0], v[1], 13, { c: 'c3', filled: false, seed: 70 + j }));
            }
            S.g({ live: 1 }, () => S.pip(pos[0], pos[1], 22, { c: 'c3', seed: 53 }));
          });
          keep(S, () => readC(S, rx, rd, k, p, moving));
        }

        function nameTag(j, y, a, live) { S.tag(rx, y, nodeName(j), { c: 'c3', size: 52, a, live }); }
        function value(j, y, o) {
          const n = numOf(j);
          if (!n) { if (Ink.fx && Ink.fx.qMark) Ink.fx.qMark(S, rx, y + (o.dy || 0), 80, { style: 'cloud', a: o.a, c: 'c3' }); return; }
          S.withNums(c, () => S.val(steps[j].num, rx + (o.dx || 0), y + (o.dy || 0), o.hero ? { hero: true, size: o.size || 200, c: 'c3', a: o.a } : { size: o.size || 120, c: 'mute', a: o.a }));
        }
        function readA(S2, x, r0, kk, pp, mv) {
          const yN = r0.y + 200, yV = r0.y + 470;
          if (!mv) { nameTag(kk, yN, 1); value(kk, yV, { hero: true, a: 1 }); return; }
          // handoff: the destination's name pill swaps in and lights as the bead leaves; the old number fades out;
          // the new number lands (with its glow) only on arrival, so a frame never holds two numbers.
          const u = e.io(pp);
          nameTag(kk, yN, 1, u);
          value(prevK, yV, { a: 1 - u, size: 150 });
        }
        function readB(S2, x, r0, kk, pp, mv) {
          const yN = r0.y + 200, yV = r0.y + 470;
          nameTag(mv ? prevK : kk, yN, 1);
          value(mv ? prevK : kk, yV, { hero: true, a: mv ? 0.45 : 1 });

        }
        function readC(S2, x, r0, kk, pp, mv) {
          const yN = r0.y + 200, yV = r0.y + 470;
          if (!mv) { nameTag(kk, yN, 1); value(kk, yV, { hero: true, a: 1 }); return; }
          const sp = e.spring(pp);
          nameTag(kk, yN, 1, 0);
          value(prevK, yV, { a: 1 - pp, dx: -170 * pp, size: 140 });
          S.g({ x: rx, y: yV, scale: mix(0.6, 1, sp) }, () => S.g({ x: -rx, y: -yV }, () => value(kk, yV, { hero: true, a: clamp(pp * 1.6, 0, 1) })));
        }
      },
    };
  };

  // =====================================================================================================
  // GROUP 3 · build-up / worked-calc / tour / one-driver / break-it craft
  // =====================================================================================================
  // A NEON MINIMAL · B NEON + LEDGER (step pills: done c4 tick, active c3 lit, todo hollow) · C NEON + PLATES & BARS
  function ledger(S, x, y, names, active, o) {
    o = o || {};
    const gap = o.gap || 92;
    names.forEach((nm, i) => {
      const yy = y + i * gap, done = i < active, on = i === active;
      S.tag(x, yy, nm, { c: done ? 'c4' : on ? 'c3' : 'c1', size: 44, live: on ? 1 : undefined, a: done || on ? 1 : 0.5 });
      if (done) check(S, x + Math.max(80, nm.length * 18 + 70), yy, 38, 'c4');
    });
  }

  P.buildScene = function (key) {
    return {
      id: 'w3c-bu-' + key, dur: 1, seed: 45, static: true,
      draw(S) {
        beginMicro(S);
        const f = fig('buildUp'), c = f.computed, n = c.items.length, k = 1;
        const sl = Ink.slots('hero+read', f.ctx);
        S.focus({ style: 'neon', dim: 0.45 });
        reg(S, () => Ink.formIn(S, f, sl.hero, st(f, c, { reveal: (k + 1) / n, focus: k, liveP: 1, live: true })));
        const rd = sl.read, rx = rd.x + rd.w / 2;
        if (key === 'B') keep(S, () => ledger(S, rx - 40, rd.y + 230, c.items, k));
        if (key === 'C') {
          keep(S, () => {
            S.plotBox(rd.x + 40, rd.y + 120, rd.w - 80, 520, { seed: 46 });
            if (c.readoutLabel) S.math(rx, rd.y + 230, c.readoutLabel, { size: 96 });
            if (Ink.fx && Ink.fx.qMark) Ink.fx.qMark(S, rx, rd.y + 410, 78, { style: 'cloud', c: 'c3' });
            const segs = c.items.map((nm, i) => ({ frac: 1 / n, c: i < k ? 'c4' : i === k ? 'c3' : 'mute', a: i <= k ? 1 : 0.25, live: i === k ? 1 : undefined }));
            S.bar(rd.x + 90, rd.y + 560, rd.w - 180, 36, segs, { ticks: false });
          });
        }
      },
    };
  };

  // worked-calc: step 1's terms and sum are shown; the result is in flight (p) to its output cell.
  P.calcScene = function (key) {
    return {
      id: 'w3c-wc-' + key, dur: 1, seed: 47, static: true,
      draw(S) {
        beginMicro(S);
        const f = fig('workedCalc'), c = f.computed, sl = Ink.slots(c.readout ? 'hero+read' : (f.form.stage === 'wide' ? 'wide' : 'solo'), f.ctx);
        const step = c.steps[0], fp = 0.32, e = E();
        const matBox = { x: sl.hero.x, y: sl.hero.y, w: sl.hero.w, h: sl.hero.h - 220 };
        const cellPos = {};
        let rEdge = null;
        Ink.formIn(S, f, matBox, st(f, c, { focus: step.focus, liveP: 1 - 0.35 * fp, live: true, termK: null, biasActive: false, cellReveal: 0,
          cellPos: (idx, x, y, re) => { cellPos[idx] = { x, y }; if (re != null) rEdge = re; } }));
        const terms = step.terms || [];
        const ff = (v, d) => { const s = Number(v).toFixed(d != null ? d : 0); return s; };
        const yL = sl.hero.y + sl.hero.h - 110, sz = 64, cw = sz * 0.62;
        // Lay out the calc line as pieces: [a · b] (+ [a · b])... = total. Widths estimated per char.
        const pieces = [];
        terms.forEach((t, j) => {
          if (j) pieces.push({ s: '+', k: 'op' });
          pieces.push({ s: ff(t.aVal, t.aDec), k: 'a' }, { s: '·', k: 'op' }, { s: ff(t.bVal, t.bDec), k: 'b' });
        });
        if (step.biasId != null) pieces.push({ s: '+', k: 'op' }, { s: ff(step.biasVal, step.biasDec), k: 'bias' });
        pieces.push({ s: '=', k: 'op' }, { s: ff(step.total, step.dec), k: 'tot' });
        const padChip = key === 'B' ? 52 : 0;
        const wOf = (pc) => (pc.k === 'op' ? cw * 1.3 : pc.s.length * cw + padChip);
        const gap = key === 'B' ? 18 : 10;
        const total = pieces.reduce((s, pc) => s + wOf(pc) + gap, -gap);
        let x = sl.hero.x + sl.hero.w / 2 - total / 2;
        const COL = { a: 'c1', b: 'c4', bias: 'c2', tot: 'c3', op: 'mute' };
        let totPos = null;
        keep(S, () => pieces.forEach((pc) => {
          const w = wOf(pc), cx = x + w / 2;
          if (pc.k === 'tot') { totPos = [cx, yL]; x += w + gap; return; }   // the total is in flight
          if (pc.k === 'op') S.math(cx, yL, pc.s === '·' ? '\\cdot' : pc.s, { size: sz, c: 'mute' });
          else if (key === 'A') S.label(cx, yL, pc.s, { font: 'num', size: sz, c: COL[pc.k], preserveCase: true });
          else if (key === 'B') S.tag(cx, yL, pc.s, { c: COL[pc.k], size: sz - 8 });
          else {
            S.label(cx, yL, pc.s, { font: 'num', size: sz, c: 'ink', preserveCase: true });
            S.bar(cx - w / 2 - 4, yL + sz * 0.55, w + 8, 12, 1, { c: COL[pc.k], ticks: false });
          }
          x += w + gap;
        }));
        // The flight: a cubic from the line's end to the output cell, eased io.
        const tgt = cellPos[0] || { x: sl.hero.x + sl.hero.w * 0.7, y: sl.hero.y + 200 };
        const p0 = totPos || [sl.hero.x + sl.hero.w / 2, yL];
        const arcX = Math.min(sl.hero.x + sl.hero.w - 78, Math.max(p0[0], tgt.x) + 150);
        const P1 = [arcX, p0[1] - 30], P2 = [arcX, mix(p0[1], tgt.y, 0.6)], P3 = [tgt.x, tgt.y];
        const cub = (u) => { const v = 1 - u; return [v * v * v * p0[0] + 3 * v * v * u * P1[0] + 3 * v * u * u * P2[0] + u * u * u * P3[0], v * v * v * p0[1] + 3 * v * v * u * P1[1] + 3 * v * u * u * P2[1] + u * u * u * P3[1]]; };
        const u = e.io(fp), fx = cub(u), totStr = ff(step.total, step.dec);
        keep(S, () => {
          const trail = []; for (let i = 0; i <= 24; i++) trail.push(cub(u * i / 24));
          if (key === 'A') S.path(trail, { c: 'c3', w: 'mark', dash: '10 12', wobble: 0 });
          if (key === 'B') S.g({ live: 1 }, () => S.path(trail, { c: 'c3', w: 'hero', wobble: 0 }));
          if (key === 'C') { [0.12, 0.24, 0.36].forEach((d, i) => { const w = cub(Math.max(0, u - d)); S.pip(w[0], w[1], 10 - i * 2, { c: 'c3', a: 0.7 - i * 0.2, seed: 80 + i }); }); }
          S.tag(fx[0], fx[1], totStr, { c: 'c3', size: 60, live: 1 });
        });
      },
    };
  };

  // tour overview: stop 1 seen, the token is at stop 2 (U-Net).
  P.tourScene = function (key) {
    return {
      id: 'w3c-tour-' + key, dur: 1, seed: 49, static: true,
      draw(S) {
        beginMicro(S);
        const f = fig('tourOverview'), c = f.computed;
        const layout = c.readout ? 'hero+read' : (f.form.stage === 'wide' ? 'wide' : 'solo');
        const sl = Ink.slots(layout, f.ctx);
        const ff = { ...f, spec: { ...f.spec, pattern: 'follow-one' } };
        const stops = SP.tourStops, focusIdx = stops[1].partIndex, seen = new Set([stops[0].partIndex]);
        const marks = [];
        const box = key === 'B' ? { ...sl.hero, h: sl.hero.h - 150 } : sl.hero;
        Ink.formIn(S, ff, box, st(ff, c, { focus: focusIdx, liveP: 1, live: true, mark: (i, x, y) => { marks[i] = { x, y }; } }));
        const parts = Ink.partBoxes(ff, box);
        const where = (i) => marks[i] || (parts[i] && parts[i].mark) || (parts[i] && parts[i].box && { x: parts[i].box.x + parts[i].box.w / 2, y: parts[i].box.y + parts[i].box.h + 40 });
        keep(S, () => {
          if (key === 'C') { const pb = parts[focusIdx] && (parts[focusIdx].liveBox || parts[focusIdx].box); if (pb) S.tagBody(inset(pb, -10), { c: 'c3', padX: 10, padY: 10, a: 0.45 }); }
          stops.forEach((sp, j) => {
            const m = where(sp.partIndex);
            if (!m) return;
            const isSeen = seen.has(sp.partIndex), on = sp.partIndex === focusIdx;
            if (key === 'C' && isSeen) {
              S.tag(m.x, m.y, `${j + 1}\\ \\checkmark`, { c: 'c4', math: true, size: 44 });
              return;
            }
            const t = S.tag(m.x, m.y, String(j + 1), { c: isSeen ? 'c4' : 'c3', size: 44, live: on ? 1 : undefined });
            if (isSeen) check(S, t.x + t.w + 30, m.y, 40, 'c4');
            if (on) S.g({ live: 1 }, () => S.pip(t.x - 34, m.y, 20, { c: 'c3', seed: 90 }));
          });
          if (key === 'B') {
            const y = sl.hero.y + sl.hero.h - 60;
            let x = sl.hero.x + 120;
            stops.forEach((sp, j) => {
              const isSeen = seen.has(sp.partIndex), on = sp.partIndex === focusIdx;
              const t = S.tag(x + 140, y, `${j + 1}  ${sp.partName}`, { c: isSeen ? 'c4' : 'c3', size: 44, live: on ? 1 : undefined, preserveCase: true });
              if (isSeen) check(S, t.x + t.w + 32, y, 38, 'c4');
              x = t.x + t.w + 110;
            });
          }
        });
      },
    };
  };

  function driverSetup(key) {
    const f = fig(key), F = f.form, D = f.driver, pd = F.params[D.param], dec = pd.dec != null ? pd.dec : 2, q = Math.pow(10, dec);
    const at = (v) => { v = Math.round(v * q) / q; const params = { ...f.params, [D.param]: v }; return { v, params, c: F.compute(f.data, params, f.variant) }; };
    const r = f.computed.readout;
    const sl = Ink.slots(r ? 'hero+read' : 'solo', f.ctx), ctrl = sl.ctrl, mIn = SAFE + 18, xR = W - mIn, yB = H - mIn;
    const dc = { x: Math.max(mIn + 115, Math.min(xR - 115, ctrl.x + 115)), y: Math.min(yB - 115, ctrl.y + ctrl.h / 2) };
    const hero = { ...sl.hero, x: dc.x + 115 + 20, w: sl.hero.x + sl.hero.w - (dc.x + 115 + 20) };
    const dialV = (v) => (v - pd.min) / ((pd.max - pd.min) || 1);
    return { f, F, D, pd, dec, at, r, sl, dc, hero, dialV };
  }
  function readout(S, sl, s, rLabel, r, c, live) {
    const box = sl.read, cx = box.x + box.w / 2;
    if (rLabel) S.math(cx, box.y + box.h * 0.27, rLabel, { size: 110 });
    S.g({ x: cx, y: box.y + box.h * 0.53, live: live || undefined }, () => S.withNums(s.c, () => S.val(r, 0, 0, { hero: true, size: 210, c })));
  }
  // The control plate (B, C): the dial stands on Soft Pastel stock; B adds a value pill, C a from -> to slider track.
  function dialPlate(S, key, o) {
    const { dc, D, pd, dialV, v, frac, col } = o;
    const unit = pd.unit || '';
    if (key === 'A') { S.g({ live: 1 }, () => S.part('dial', dc.x, dc.y, 210, { v: dialV(v), c: col })); return; }
    keep(S, () => {
      S.plotBox(dc.x - 130, dc.y - 245, 260, key === 'C' ? 425 : 385, { seed: 92 });

      if (key === 'B') S.tag(dc.x, dc.y + 60, `${D.param === 'angle' ? '\\theta' : D.param} = ${v}${unit === '°' ? '^\\circ' : unit}`, { c: col, math: true, size: 40 });
      else {
        const bx = dc.x - 100, bw = 200, by = dc.y + 30;
        if (o.flip != null) {
          // hatch = blocked: only the part of the track past the flip is hatched (no text sits on the track)
          S.bar(bx, by, bw, 30, [{ frac: o.flip, c: 'c4' }, { frac: 1 - o.flip, c: col, live: 1 }], { ticks: false });
          S.rect(bx + bw * o.flip, by + 3, bw * (1 - o.flip), 24, { c: 'c2', fc: 'c2', fill: 'hatch', w: 0, r: 4, id: 'broken-track' });
        } else S.bar(bx, by, bw, 30, frac, { c: col, ticks: false, live: 1 });
        S.label(bx, by + 92, String(D.from) + unit, { size: 40, c: 'mute', font: 'num', anchor: 'start' });
        S.label(bx + bw, by + 92, String(D.to) + unit, { size: 40, c: 'mute', font: 'num', anchor: 'end' });
      }
    });
    // the dial sits on the plate, outside the registered group (its pencil wobble is allowed)
    S.g({ dim: false, live: 1 }, () => S.part('dial', dc.x, dc.y - 110, 210, { v: dialV(v), c: col }));
  }

  P.driverScene = function (key) {
    return {
      id: 'w3c-od-' + key, dur: 1, seed: 51, static: true,
      draw(S) {
        beginMicro(S);
        const o = driverSetup('oneDriver'), v = Math.round(mix(o.D.from, o.D.to, 0.5)), s = o.at(v);
        keep(S, () => Ink.formIn(S, o.f, o.hero, st(o.f, s.c, { params: s.params })));
        dialPlate(S, key, { ...o, v, frac: (v - o.D.from) / (o.D.to - o.D.from), col: 'c4' });
        keep(S, () => readout(S, o.sl, s, o.f.computed.readoutLabel, o.r, 'c3', 0));
      },
    };
  };

  // break-it: settled past the flip (v = driver.to). The c2 hatch never sits behind text.
  // Where compute().broken first flips on [from, to] (scan, then bisect), as a 0..1 fraction of the track.
  function flipFrac(o) {
    const bad = (v) => Boolean(o.at(v).c.broken);
    let lo = o.D.from, hi = null;
    for (let k = 0; k <= 120; k++) { const v = mix(o.D.from, o.D.to, k / 120); if (bad(v)) { hi = v; break; } lo = v; }
    if (hi == null) return null;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bad(m)) hi = m; else lo = m; }
    return clamp((hi - o.D.from) / ((o.D.to - o.D.from) || 1), 0, 1);
  }

  P.breakScene = function (key) {
    return {
      id: 'w3c-bk-' + key, dur: 1, seed: 53, static: true,
      draw(S) {
        beginMicro(S);
        const o = driverSetup('breakIt'), v = o.D.to, s = o.at(v), broken = Boolean(s.c.broken);
        const hb = o.hero;
        if (key === 'A') {
          // hatched frame: the form is inset; the c2 hatch fills only the 34 px band around it (no text there).
          const band = 30, inner = inset(hb, band + 8);
          if (broken) reg(S, () => {
            const R = (x, y, w, h) => S.rect(x, y, w, h, { c: 'c2', fc: 'c2', fill: 'hatch', w: 0, r: 6, a: 0.7, id: 'broken-band' });
            R(hb.x, hb.y, hb.w, band); R(hb.x, hb.y + hb.h - band, hb.w, band); R(hb.x, hb.y + band, band, hb.h - 2 * band); R(hb.x + hb.w - band, hb.y + band, band, hb.h - 2 * band);
          });
          keep(S, () => Ink.formIn(S, o.f, inner, st(o.f, s.c, { params: s.params, role: broken ? 'b' : null })));
        } else if (key === 'B') {
          // crayon wash: a c2 wax wash (S.crayon, not a tone pattern) under the broken figure + a BROKEN pill.
          if (broken) S.crayon([[hb.x, hb.y], [hb.x + hb.w, hb.y], [hb.x + hb.w, hb.y + hb.h], [hb.x, hb.y + hb.h]], { c: 'c2', fa: 0.22, seed: 54 });
          keep(S, () => Ink.formIn(S, o.f, inset(hb, 10), st(o.f, s.c, { params: s.params, role: broken ? 'b' : null })));
        } else {
          // lit c2 plate: the form stands on stock whose rim lights c2; hatch only in the plate's two corner tabs.
          const pb = inset(hb, 6);
          // lit c2 plate: the form's stock rim lights c2; the hatch lives on the dial plate's track (past the flip)
          S.plotBox(pb.x, pb.y, pb.w, pb.h, { seed: 55, live: broken ? 1 : undefined, focusTok: 'c2' });
          keep(S, () => Ink.formIn(S, o.f, inset(hb, 40), st(o.f, s.c, { params: s.params, role: broken ? 'b' : null })));
        }
        dialPlate(S, key, { ...o, v, frac: 1, col: broken ? 'c2' : 'c4', flip: key === 'C' && broken ? flipFrac(o) : null });
        keep(S, () => readout(S, o.sl, s, o.f.computed.readoutLabel, o.r, broken ? 'c2' : 'c3', 0));
        if (key === 'B' && broken) keep(S, () => S.tag(o.sl.read.x + o.sl.read.w / 2, o.sl.read.y + o.sl.read.h * 0.8, 'broken', { c: 'c2', size: 48 }));
      },
    };
  };

  // =====================================================================================================
  // ROUND 2 (user picks: tour + one-driver redesigned from scratch; break-it C body with the left knob removed)
  // =====================================================================================================
  // TOUR · the overview between two zooms has one job: say where we have been and where the camera goes next.
  //   A METRO RAIL   - the figure carries only the form's own focus; a station rail under it holds the route.
  //   B VIEWFINDER   - c3 crop brackets frame the next zoom target on the figure; the seen stop's name is ticked.
  //   C LIT ROUTE    - follow-one B's language: a lit wire runs along the flow from the seen stop into the current one,
  //                    a bead at its head; the stop counter sits top-right (the gap between blocks is too narrow for a pill).
  P.tourScene2 = function (key) {
    return {
      id: 'w3c-tour2-' + key, dur: 1, seed: 61, static: true,
      draw(S) {
        beginMicro(S);
        const f = fig('tourOverview'), c = f.computed;
        const sl = Ink.slots(c.readout ? 'hero+read' : (f.form.stage === 'wide' ? 'wide' : 'solo'), f.ctx);
        const ff = { ...f, spec: { ...f.spec, pattern: 'follow-one' } };
        const stops = SP.tourStops, cur = stops.length - 1, focusIdx = stops[cur].partIndex;
        const box = key === 'A' ? { ...sl.hero, h: sl.hero.h - 190 } : sl.hero;
        const names = {};
        const Sov = Object.create(S);
        Sov.label = (x, y, str, o) => { const b = S.label(x, y, str, o); if (b) names[String(str).trim().toLowerCase()] = b; return b; };
        S.focus({ style: 'neon', dim: 0.45 });
        Ink.formIn(Sov, ff, box, st(ff, c, { focus: focusIdx, liveP: 0.7, live: true }));
        const parts = Ink.partBoxes(ff, box);
        const pbox = (i) => parts[i] && (parts[i].liveBox || parts[i].box);
        const nameOf = (sp) => names[String(sp.partName).toLowerCase()];
        const tickName = (sp) => { const nb = nameOf(sp); if (nb) check(S, nb.x + nb.w + 30, nb.y + nb.h / 2, 38, 'c4'); };
        if (key === 'A') {
          keep(S, () => {
            const y = sl.hero.y + sl.hero.h - 110, x0 = 960 - 380, x1 = 960 + 380;
            const xs = stops.map((_, j) => (stops.length === 1 ? 960 : mix(x0, x1, j / (stops.length - 1))));
            for (let j = 0; j < stops.length - 1; j++) {
              const done = j + 1 <= cur;
              S.line(xs[j] + 26, y, xs[j + 1] - 30, y, done ? { c: 'c4', w: 'hero' } : { c: 'mute', w: 'mark', dash: '12 14' });
            }
            stops.forEach((sp, j) => {
              const seen = j < cur, on = j === cur;
              if (on) S.g({ live: 0.55 }, () => S.pip(xs[j], y, 24, { c: 'c3', seed: 62 }));
              else S.pip(xs[j], y, 18, { c: seen ? 'c4' : 'mute', filled: seen, seed: 63 + j });
              const t = S.tag(xs[j], y + 66, `${j + 1}  ${sp.partName}`, { c: seen ? 'c4' : on ? 'c3' : 'c1', size: 42, live: on ? 0.45 : undefined, preserveCase: true, a: seen || on ? 1 : 0.55 });
              if (seen && t) check(S, t.x + t.w + 30, y + 66, 36, 'c4');
            });
          });
          return;
        }
        if (key === 'B') {
          keep(S, () => {
            const b = pbox(focusIdx);
            if (b) {
              const g = inset(b, -26), L = Math.min(56, g.w * 0.3, g.h * 0.3);
              S.g({ live: 0.5 }, () => [[g.x, g.y, 1, 1], [g.x + g.w, g.y, -1, 1], [g.x, g.y + g.h, 1, -1], [g.x + g.w, g.y + g.h, -1, -1]].forEach(([x, y, sx, sy]) =>
                S.path([[x + sx * L, y], [x, y], [x, y + sy * L]], { c: 'c3', w: 'hero', wobble: 0 })));
            }
            stops.forEach((sp, j) => { if (j < cur) tickName(sp); });
            S.tag(sl.hero.x + sl.hero.w - 150, sl.hero.y + 40, `stop ${cur + 1} / ${stops.length}`, { c: 'c3', size: 40 });
          });
          return;
        }
        // C · lit route along the flow (seen stop -> current stop), bead + step pill at the head
        keep(S, () => {
          const a = pbox(stops[cur - 1] ? stops[cur - 1].partIndex : focusIdx), b = pbox(focusIdx);
          stops.forEach((sp, j) => { if (j < cur) tickName(sp); });
          if (!a || !b || a === b) return;
          // along the form's own flow arrow: it leaves the seen block's body at its middle (the name sits on top)
          const prev = parts[stops[cur - 1].partIndex], nb = prev && prev.nameBox;
          const yW = nb ? (nb.y + nb.h + a.y + a.h) / 2 + 6 : a.y + a.h / 2;
          const p0 = [a.x + a.w + 6, yW], p1 = [parts[focusIdx].box.x - 16, yW];
          S.g({ live: 0.5 }, () => S.path([p0, p1], { c: 'c3', w: 'hero', wobble: 0 }));
          S.g({ live: 0.5 }, () => S.pip(p1[0], p1[1], 18, { c: 'c3', seed: 64 }));
          S.tag(sl.hero.x + sl.hero.w - 150, sl.hero.y + 40, `stop ${cur + 1} / ${stops.length}`, { c: 'c3', size: 40 });
        });
      },
    };
  };

  // ONE-DRIVER / BREAK-IT · the left knob is gone. The driven number moves along the axis it lives on:
  //   A UNDER-RAIL    - a rail under the figure, the figure's full width: lit fill from `from` to now, bead at now.
  //   B READOUT RAIL  - the figure takes the whole hero box; a short rail sits under the hero number (answer column).
  //   C ANSWER CHART  - the answer column holds a small chart whose x axis is the driver: one-driver traces the readout
  //                     against the driver so far; break-it shows the safe / broken zones with the flip marked.
  function drv2(key) {
    const f = fig(key), F = f.form, D = f.driver, pd = F.params[D.param], dec = pd.dec != null ? pd.dec : 2, q = Math.pow(10, dec);
    const at = (v) => { v = Math.round(v * q) / q; const params = { ...f.params, [D.param]: v }; return { v, params, c: F.compute(f.data, params, f.variant) }; };
    const r = f.computed.readout, sl = Ink.slots(r ? 'hero+read' : 'solo', f.ctx);
    const sym = D.param === 'angle' ? '\\theta' : (f.data && f.data.sym) || D.param;
    const unit = pd.unit || '';
    const fr = (v) => (v - D.from) / ((D.to - D.from) || 1);
    return { f, F, D, pd, at, r, sl, sym, unit, fr };
  }
  // The rail: track from x0 to x1 at y; fill up to fraction u; optional broken zone (fraction flip..1, c2 hatch);
  // bead at u; end labels under the track; the driver symbol pill at the left end.
  function rail(S, o) {
    const { x0, x1, y, u, col, flip, D, unit, sym, symPill } = o, w = x1 - x0, th = o.th || 26;
    keep(S, () => {
      if (flip != null) {
        S.bar(x0, y - th / 2, w, th, [{ frac: flip, c: 'mute', a: 0.4 }, { frac: 1 - flip, c: 'c2', a: 0.9 }], { ticks: false });
        S.rect(x0 + w * flip, y - th / 2 + 3, w * (1 - flip), th - 6, { c: 'c2', fc: 'c2', fill: 'hatch', w: 0, r: 4, id: 'broken-zone' });
        S.line(x0 + w * flip, y - th / 2 - 16, x0 + w * flip, y + th / 2 + 16, { c: 'c2', w: 'mark' });
      } else {
        S.bar(x0, y - th / 2, w, th, [{ frac: u, c: col, live: 0.45 }, { frac: 1 - u, c: 'mute', a: 0.3 }], { ticks: false });
      }
      S.g({ live: 0.55 }, () => S.pip(x0 + w * u, y, 22, { c: col, seed: 71 }));
      S.label(x0, y + 62, String(D.from) + unit, { size: 40, c: 'mute', font: 'num', anchor: 'start' });
      S.label(x1, y + 62, String(D.to) + unit, { size: 40, c: 'mute', font: 'num', anchor: 'end' });
      if (symPill) S.tag(x0 - 56, y, sym, { c: 'c4', math: true, size: 44 });
    });
  }
  function answer(S, o, s, c, ly, vy, size) {
    const box = o.sl.read, cx = box.x + box.w / 2, rL = o.f.computed.readoutLabel;
    keep(S, () => {
      if (rL) S.math(cx, box.y + box.h * ly, rL, { size: size > 180 ? 110 : 92 });
      S.g({ x: cx, y: box.y + box.h * vy }, () => S.withNums(s.c, () => S.val(o.r, 0, 0, { hero: true, size, c })));
    });
  }
  function driverBody(S, which, o, s, box, broken) {
    if (which === 'breakIt') {
      // break-it C body (picked): the form stands on stock whose rim lights c2 once broken.
      S.plotBox(box.x + 6, box.y + 6, box.w - 12, box.h - 12, { seed: 55, live: broken ? 1 : undefined, focusTok: 'c2' });
      keep(S, () => Ink.formIn(S, o.f, inset(box, 40), st(o.f, s.c, { params: s.params, role: broken ? 'b' : null })));
    } else keep(S, () => Ink.formIn(S, o.f, box, st(o.f, s.c, { params: s.params })));
  }
  P.driveScene2 = function (which, key) {
    return {
      id: `w3c-drv2-${which}-${key}`, dur: 1, seed: 73, static: true,
      draw(S) {
        beginMicro(S);
        const o = drv2(which), isBreak = which === 'breakIt';
        const v = isBreak ? o.D.to : Math.round(mix(o.D.from, o.D.to, 0.5)), s = o.at(v), broken = Boolean(s.c.broken);
        const col = isBreak ? (broken ? 'c2' : 'c4') : 'c4', ansC = isBreak && broken ? 'c2' : 'c3';
        const flip = isBreak ? flipFrac({ at: o.at, D: o.D }) : null;
        const H0 = o.sl.hero, R0 = o.sl.read;
        if (key === 'A') {
          const fb = { ...H0, h: H0.h - 170 };
          driverBody(S, which, o, s, fb, broken);
          rail(S, { x0: H0.x + 130, x1: H0.x + H0.w - 50, y: H0.y + H0.h - 105, u: o.fr(v), col, flip, D: o.D, unit: o.unit, sym: o.sym, symPill: true });
          answer(S, o, s, ansC, 0.27, 0.53, 210);
          return;
        }
        if (key === 'B') {
          driverBody(S, which, o, s, H0, broken);
          answer(S, o, s, ansC, 0.2, 0.44, 200);
          rail(S, { x0: R0.x + 130, x1: R0.x + R0.w - 60, y: R0.y + R0.h * 0.8, u: o.fr(v), col, flip, D: o.D, unit: o.unit, sym: o.sym, symPill: true });
          return;
        }
        // C · answer chart
        driverBody(S, which, o, s, H0, broken);
        answer(S, o, s, ansC, 0.14, 0.33, 170);
        const cb = { x: R0.x + 40, y: R0.y + R0.h * 0.53, w: R0.w - 80, h: R0.h * 0.4 };
        keep(S, () => {
          S.plotBox(cb.x, cb.y, cb.w, cb.h, { seed: 74 });
          const px0 = cb.x + 50, px1 = cb.x + cb.w - 50, py0 = cb.y + 40, py1 = cb.y + cb.h - 100;
          const X = (u) => mix(px0, px1, u);
          if (!isBreak) {
            const val = (t) => Number(o.at(t).c.nums[o.r].value);
            const N = 60, all = []; for (let i = 0; i <= N; i++) all.push(val(mix(o.D.from, o.D.to, i / N)));
            const lo = Math.min(...all), hi = Math.max(...all), Y = (y) => mix(py1, py0, (y - lo) / ((hi - lo) || 1));
            const uu = o.fr(v), pts = [];
            for (let i = 0; i <= N; i++) { const u = i / N; if (u > uu + 1e-9) break; pts.push([X(u), Y(all[i])]); }
            S.line(px0, py1 + 14, px1, py1 + 14, { c: 'mute', w: 'guide' });
            S.g({ live: 0.45 }, () => S.path(pts, { c: 'c3', w: 'mark', wobble: 0 }));
            S.g({ live: 0.55 }, () => S.pip(X(uu), Y(val(v)), 20, { c: 'c3', seed: 75 }));
            S.line(X(uu), Y(val(v)) + 22, X(uu), py1 + 14, { c: 'c4', w: 'guide', dash: '8 10' });
          } else {
            const yb = mix(py0, py1, 0.62), th = 30;
            S.bar(px0, yb - th / 2, px1 - px0, th, [{ frac: flip, c: 'mute', a: 0.4 }, { frac: 1 - flip, c: 'c2', a: 0.9 }], { ticks: false });
            S.rect(X(flip), yb - th / 2 + 3, (px1 - px0) * (1 - flip), th - 6, { c: 'c2', fc: 'c2', fill: 'hatch', w: 0, r: 4, id: 'broken-zone' });
            S.line(X(flip), yb - 34, X(flip), yb + 34, { c: 'c2', w: 'mark' });
            S.label(mix(px0, X(flip), 0.5), py0 + 20, 'ok', { c: 'mute', size: 40 });
            S.tag(mix(X(flip), px1, 0.5), py0 + 20, 'broken', { c: 'c2', size: 40 });
            S.g({ live: 0.55 }, () => S.pip(X(o.fr(v)), yb, 22, { c: col, seed: 76 }));
          }
          S.label(px0, py1 + 62, String(o.D.from) + o.unit, { size: 40, c: 'mute', font: 'num', anchor: 'start' });
          S.label(px1, py1 + 62, String(o.D.to) + o.unit, { size: 40, c: 'mute', font: 'num', anchor: 'end' });
          S.math((px0 + px1) / 2, py1 + 62, o.sym, { size: 44, c: 'c4' });
        });
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
