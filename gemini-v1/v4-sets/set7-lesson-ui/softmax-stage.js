// Softmax stage for the Set 7 lessons: the 1920x1080 inkpress figure (e^z curve box, bar box, hero, KaTeX formula,
// arithmetic row, hand note). Copied from page-01-lesson-softmax.html so page-02 can reuse it; page-01 keeps its own copy.
//   const S = SoftmaxStage(ST);  S.paint(); S.scene();  ST = { step: 1..4, u: 0..1, z: [z1, z2, z3], paused }
(function () {
  'use strict';
  window.SoftmaxStage = function (ST) {
  const PAL = Ink.tokens.palettes.rose, RP = window.RisoPens, f = RP.f;
  const calc = (z) => { const e = z.map(Math.exp), s = e.reduce((a, b) => a + b, 0); return { z, e, s, p: e.map((v) => v / s) }; };
  const d1 = (v) => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1), d2 = (v) => v.toFixed(2);
  let FONTS_IN = false;
  // Kept across redraws, so a slider move does not redo work whose pixels never change:
  // PATS, the plot boxes' paper texture (one fixed seed, a 512 px canvas that RisoPens.plotFill re-encodes for each new kit);
  // HAND, each pencilized hand-note line by its markup (RisoPens.pencilizeHandText turns a line into a PNG <image>)
  let PATS = null; const HAND = new Map();
  // ---------------- stage layout (1920 x 1080 user units) ----------------
  const A = { x: 130, y: 340, w: 760, h: 470 }, B = { x: 1030, y: 340, w: 640, h: 470 };
  const PA = { x0: 220, x1: A.x + A.w - 40, y0: A.y + 50, y1: A.y + A.h - 80 }, ZR = [-2.2, 3.8];
  const PB = { x0: B.x + 100, x1: B.x + B.w - 40, y0: B.y + 70, y1: B.y + B.h - 80 };
  const HERO = { x: 1320, y: 66, w: 480, h: 196 };
  const FIGS = [A, B, { x: 130, y: 70, w: 1670, h: 200 }];
  const Xz = (z) => PA.x0 + (z - ZR[0]) / (ZR[1] - ZR[0]) * (PA.x1 - PA.x0);
  const EQ_TEX = `\\textcolor{${PAL.c3}}{p_i} = \\frac{e^{\\textcolor{${PAL.c1}}{z_i}}}{\\textstyle\\sum_j e^{\\textcolor{${PAL.c1}}{z_j}}}`;
  const EQ_HTML = katex.renderToString(EQ_TEX, { throwOnError: true, displayMode: true, strict: false });
  const ease = (t) => t * t * (3 - 2 * t);

  function scene() {
    const K = Set5Kit(); // fresh kit per draw: same seeds every time, so the wobble never jitters
    if (PATS) { K.defs.push(...PATS.defs); K.defs._rpPlotPats = Object.assign({}, PATS.ids); }
    const { pen, seg, edges, rect, crayon, hatch, plotBox, dotPatch, frame, pip, txt, heroTxt } = K;
    const c = calc(ST.z), st = ST.step, u = ease(ST.u);
    const box = (pts) => RP.resample(pts, 12, true);
    let s = frame();

    // ---- box A: the e^z curve on Soft Pastel stock ----
    s += plotBox(A.x, A.y, A.w, A.h);
    s += txt(A.x, A.y - 26, 'SCORE Z ON THE EXP CURVE', { anchor: 'start', size: 40 });
    const ymax = Math.max(8, Math.max(...c.e) * 1.15);
    const Ye = (v) => PA.y1 - v / ymax * (PA.y1 - PA.y0);
    s += seg([200, PA.y1], [PA.x1 + 20, PA.y1], { w: 3.4, n: 'axis' }) + seg([200, PA.y1], [200, PA.y0 - 10], { w: 3.4, n: 'axis' });
    let cur = [];
    if (st >= 2) {
      cur = []; const zEnd = Math.min(ZR[1], Math.log(ymax));
      for (let z = ZR[0]; z <= zEnd + 1e-9; z += 0.025) cur.push([Xz(z), Ye(Math.exp(z))]);
      cur.push([Xz(zEnd), Ye(Math.exp(zEnd))]);
      const n = Math.max(2, Math.round(cur.length * (st === 2 ? 0.25 + 0.75 * u : 1)));
      s += pen(cur.slice(0, n), { exact: true, overshoot: 0, w: 3.8, n: 'curve' });
    }
    const W40 = (str) => str.length * 21 + 6, placed = [];
    const zl = c.z.map((z, i) => ({ i, x: Xz(z), w: W40(d1(z)) })).sort((a, b) => a.x - b.x);
    for (let k = 1; k < zl.length; k++) { const need = (zl[k - 1].w + zl[k].w) / 2 + 16; if (zl[k].x - zl[k - 1].x < need) zl[k].x = zl[k - 1].x + need; }
    const zx = []; zl.forEach((o) => { zx[o.i] = o.x; });
    const hitR = (r, self) => placed.some((q) => r.x0 < q.x1 && q.x0 < r.x1 && r.y0 < q.y1 && q.y0 < r.y1)
      || cur.some((p) => p[0] > r.x0 - 4 && p[0] < r.x1 + 4 && p[1] > r.y0 - 4 && p[1] < r.y1 + 4)
      || c.z.some((z2, j) => { if (j === self) return false; const px = Xz(z2), py = Ye(c.e[j]); return px + 24 > r.x0 && px - 24 < r.x1 && py + 24 > r.y0 && py - 24 < r.y1; });
    // the dots on the axis, and a label's own dot (its rect already carries an 8 px margin)
    const hitPip = (r, self) => c.z.some((z2, j) => { const px = Xz(z2); return px + 10 > r.x0 && px - 10 < r.x1 && PA.y1 + 10 > r.y0 && PA.y1 - 10 < r.y1; })
      || (() => { const px = Xz(c.z[self]), py = Ye(c.e[self]); return px + 12 > r.x0 && px - 12 < r.x1 && py + 12 > r.y0 && py - 12 < r.y1; })();
    c.z.forEach((z, i) => {
      const x = Xz(z);
      s += txt(zx[i], PA.y1 + 52, d1(z), { font: 'num', size: 40, c: PAL.c1 });
      if (st === 1) { s += pip(x, PA.y1, 14, PAL.c1, true); return; }
      const rise = st === 2 ? u : 1, y = PA.y1 + (Ye(c.e[i]) - PA.y1) * rise;
      s += pip(x, PA.y1, 11, PAL.c1, false) + pip(x, y, 14, PAL.c1, true);
      if (rise > 0.6) {
        const str = d2(c.e[i]), w = W40(str);
        const cands = [[x - 24, y - 20, 'end'], [x + 30, y + 54, 'start'], [x - 24, y - 66, 'end'], [x + 30, y + 98, 'start'], [x - 70, y - 20, 'end'],
          [x + 30, y - 20, 'start'], [x - 24, y + 54, 'end'], [x + 30, y - 66, 'start'], [x - 24, y + 98, 'end'], [x + 70, y - 20, 'start'],
          [x - 24, y - 112, 'end'], [x + 30, y - 112, 'start'], [x + 30, y + 142, 'start'], [x - 24, y + 142, 'end'],
          [x - 120, y - 66, 'end'], [x + 120, y + 54, 'start'], [x - 120, y + 54, 'end'], [x + 120, y - 66, 'start'], [x - 24, y - 158, 'end'], [x + 30, y - 158, 'start']];
        const rOf = (cd) => { const x0 = cd[2] === 'end' ? cd[0] - w : cd[0]; return { x0: x0 - 8, x1: x0 + w + 8, y0: cd[1] - 38, y1: cd[1] + 8 }; };
        const inBox = (r) => r.y1 < PA.y1 - 4 && r.y0 > A.y + 8 && r.x0 > 206 && r.x1 < A.x + A.w - 8;
        let pick = cands.find((cd) => { const r = rOf(cd); return !hitR(r, i) && !hitPip(r, i) && inBox(r); });
        if (!pick) { const crowd = (r) => placed.filter((q) => r.x0 < q.x1 && q.x0 < r.x1 && r.y0 < q.y1 && q.y0 < r.y1).length * 10
            + cur.filter((p) => p[0] > r.x0 - 4 && p[0] < r.x1 + 4 && p[1] > r.y0 - 4 && p[1] < r.y1 + 4).length;
          pick = cands.filter((cd) => inBox(rOf(cd))).sort((a, b) => crowd(rOf(a)) - crowd(rOf(b)))[0] || cands[0]; }
        placed.push(rOf(pick));
        s += txt(pick[0], pick[1], str, { font: 'num', size: 40, anchor: pick[2] });
      }
    });

    // ---- box B: one bar per class (z, then e, then p) ----
    s += plotBox(B.x, B.y, B.w, B.h);
    s += txt(B.x, B.y - 26, ['RAW SCORES Z', 'LIFTED E = EXP(Z)', 'LIFTED E, TOTAL S', 'SHARES P = E OVER S'][st - 1], { anchor: 'start', size: 40 });
    let vals, vmin, vmax, hue, lab;
    if (st === 1) { vals = c.z; vmin = Math.min(0, ...c.z); vmax = Math.max(0.5, ...c.z); hue = PAL.c1; lab = d1; }
    else if (st < 4) { vals = c.e; vmin = 0; vmax = Math.max(...c.e); hue = PAL.c2; lab = d2; }
    else {
      // morph: the e bars shrink onto the 0..1 scale (division keeps the shape, changes the scale)
      vals = c.p.map((p, i) => p * u + (c.e[i] / Math.max(...c.e)) * (1 - u)); vmin = 0; vmax = 1; hue = PAL.c3; lab = d2;
    }
    const Hp = PB.y1 - PB.y0, zeroY = PB.y0 + vmax / (vmax - vmin) * Hp, Yb = (v) => zeroY - v / (vmax - vmin) * Hp;
    s += seg([PB.x0 - 20, zeroY], [PB.x1 + 20, zeroY], { w: 3.4, n: 'axis' }) + seg([PB.x0 - 20, PB.y1], [PB.x0 - 20, PB.y0 - 10], { w: 3.4, n: 'axis' });
    if (st === 4) s += txt(PB.x0 - 30, PB.y0 + 14, '1.0', { font: 'num', size: 40, anchor: 'end' });
    const bw = 110, cw = (PB.x1 - PB.x0) / 3;
    vals.forEach((v, i) => {
      const cx = PB.x0 + (i + 0.5) * cw, top = Math.min(zeroY, Yb(v)), bot = Math.max(zeroY, Yb(v));
      if (bot - top > 2) {
        const pts = box(rect(cx - bw / 2, top, bw, bot - top));
        s += crayon(pts, hue, { a: v < 0 ? 0.12 : 0.26, op: 0.34 });
        if (v < 0) s += hatch(pts);
        s += pen(pts, { w: 3.4, closed: true, n: 'bar' });
      }
      const ly = v >= 0 ? top - 14 : zeroY - 14;
      const show = !(st === 4 && u < 0.6);
      if (show) s += txt(cx, ly, st === 4 ? d2(c.p[i]) : lab(v), { font: 'num', size: 40, c: st === 1 ? PAL.c1 : st === 4 ? PAL.c3 : PAL.ink });
      s += txt(cx, PB.y1 + 52, 'C' + (i + 1), { size: 40 });
    });
    s += edges(A.x, A.y, A.w, A.h) + edges(B.x, B.y, B.w, B.h);

    // ---- hero (dual plate on c1 dot patch) + its label, left of the patch ----
    const neg = c.z.filter((z) => z < 0).length;
    const hero = [d1(Math.min(...c.z)), d2(c.e[2]), ST.paused ? '?' : d2(c.s), d2(c.p[0])][st - 1];
    const hl = [[['NO SCORE', 'ONE SCORE', 'TWO SCORES', 'ALL SCORES'][neg], neg > 1 ? 'ARE NEGATIVE' : 'IS NEGATIVE'], ['E TO THE Z3', 'STILL ABOVE 0'], ['TOTAL S', 'OF ALL THREE'], ['SHARE OF', 'CLASS 1']][st - 1];
    s += dotPatch(HERO.x, HERO.y, HERO.w, HERO.h) + heroTxt(HERO.x + HERO.w / 2, HERO.y + (hero.length > 4 ? 152 : 166), hero, hero.length > 4 ? 140 : 176);
    s += txt(HERO.x - 30, 152, hl[0], { anchor: 'end', size: 40 }) + txt(HERO.x - 30, 204, hl[1], { anchor: 'end', size: 40, c: st === 4 ? PAL.c3 : PAL.ink });

    // ---- the arithmetic of this step, one line ----
    const row = [
      `Z = [${c.z.map(d1).join(', ')}]`,
      `E = EXP(Z) = [${c.e.map(d2).join(', ')}]`,
      `S = ${c.e.map(d2).join(' + ')} = ${ST.paused ? '?' : d2(c.s)}`,
      `P = [${c.p.map(d2).join(', ')}]   SUM = 1.00`,
    ][st - 1];
    s += txt(A.x, 912, row, { anchor: 'start', size: 40, c: st === 4 ? PAL.c3 : PAL.ink });

    // ---- hand note in the bottom-right gutter (2 short lines, Shantell Sans 600, pencilized) ----
    const note = [neg ? [neg > 1 ? 'two scores are negative:' : 'one score is negative:', 'a share can\'t be'] : ['none is negative, but', 'they don\'t add to 1'], ['e^z lifts every score', 'above zero'],
      [ST.paused ? 'add them in your head' : 'one total for all three', ST.paused ? 'then show the answer' : 'we share it out next'],
      ['same shape, new scale', 'and the bars add to 1']][st - 1];
    s += txt(1340, 894, note[0], { font: 'hand', size: 38, anchor: 'start' }) + txt(1340, 954, note[1], { font: 'hand', size: 38, anchor: 'start' });

    // ---- KaTeX equation (80-100 px), hidden until step 4 ("work by hand first") ----
    if (st >= 4) s += `<foreignObject x="130" y="64" width="800" height="230"><div xmlns="http://www.w3.org/1999/xhtml" class="eq" style="font-size:80px">${EQ_HTML}</div></foreignObject>`;
    const fg = document.getElementById('fg');
    if (!PATS && K.defs._rpPlotPats) { const ids = Object.values(K.defs._rpPlotPats); PATS = { ids: Object.assign({}, K.defs._rpPlotPats), defs: K.defs.filter((d) => ids.some((id) => d.includes(`id="${id}"`))) }; }
    fg.innerHTML = `<defs>${K.defs.join('')}</defs>` + s;
    tagEquation(fg);
    if (FONTS_IN) pencil(fg);
  }
  // the pencilizer's own result, reused for a line it has drawn before (same text, place, size and colour)
  function pencil(fg) {
    fg.querySelectorAll('text[data-font="hand"]').forEach((el) => {
      const hit = HAND.get(el.outerHTML); if (!hit) return;
      el.parentNode.insertBefore(hit.cloneNode(true), el); el.setAttribute('fill-opacity', '0'); el.setAttribute('data-pencilized', '1');
    });
    const fresh = [...fg.querySelectorAll('text[data-font="hand"]:not([data-pencilized])')].map((el) => [el, el.outerHTML]);
    RP.pencilizeHandText(fg, PAL);
    fresh.forEach(([el, key]) => { const img = el.previousElementSibling; if (img && img.getAttribute('data-riso') === 'hand') HAND.set(key, img.cloneNode(true)); });
    if (HAND.size > 64) HAND.delete(HAND.keys().next().value);
  }
  // tag the KaTeX box as an area so ann-check flags any label or stroke landing on it
  function tagEquation(fg) {
    const k = fg.querySelector('.eq .katex'); if (!k) return;
    const m = fg.getScreenCTM().inverse(), r = k.getBoundingClientRect();
    const P = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; };
    const a = P(r.left, r.top), b = P(r.right, r.bottom);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('data-k', 'area'); p.setAttribute('data-n', 'equation'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'none');
    p.setAttribute('d', `M${f(a[0])} ${f(a[1])}H${f(b[0])}V${f(b[1])}H${f(a[0])}Z`);
    fg.appendChild(p);
  }
  return { scene, calc, d1, d2, PAL, paint: () => Set5Kit().paintBg(FIGS), fontsIn: () => { FONTS_IN = true; } };
  };
})();
