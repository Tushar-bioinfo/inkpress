/* B · Overprint · page 3 — central dogma: three aligned lanes and one giant 3.
   Colour = codon: 1st pink, 2nd violet, 3rd plum (both plates), stop = violet screen. */
Fable.page({
  id: 'overprint-p3', seed: 33,
  meta: { n: 3, foot: 'central dogma', title: 'Read it in threes', sub: 'DNA is copied into mRNA, T becomes U. Every 3 letters pick 1 amino acid.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, B = F.bio, D = F.data, O = F.op, dg = D.dogma, flat = O.flat, MIS = O.MIS;
    var COMP = { A: 'T', T: 'A', G: 'C', C: 'G' };

    O.sun(S, 1905, 0, 400, { from: 0.12, to: 1 });

    /* paint a closed shape in the ink of codon c */
    function paint(pts, c, sd, smooth) {
      var o = { stroke: false, smooth: !!smooth, seed: sd };
      if (c === 0) S.shape(pts, Object.assign({ fill: flat('a1') }, o));
      else if (c === 1) S.shape(pts, Object.assign({ fill: flat('a2') }, o));
      else if (c === 2) {
        S.shape(pts.map(function (p) { return [p[0] + MIS[0] * 0.5, p[1] + MIS[1] * 0.5]; }), Object.assign({ fill: flat('a1') }, o));
        S.shape(pts, Object.assign({ fill: flat('a2') }, o));
      } else S.shape(pts, Object.assign({ fill: { kind: 'halftone', color: 'a2', pitch: 9, r: 3.3, angle: 22, tex: 'dotgrain', blend: 'multiply' } }, o));
    }
    function pill(x, y, w, h, c, sd) { paint(G.rect(x, y, w, h, Math.min(w, h) / 2), c, sd, false); }

    var x0 = 420, x1 = 1330, n = dg.coding.length, xs = B.slots(x0, x1, n, 3, 0.95), step = xs.step, rw = 20;
    function cod(i) { return Math.floor(i / 3); }

    /* ---- lane A: DNA double helix ---------------------------------------------------------------- */
    var hA = G.box(x0 - step * 0.7, 330, (x1 - x0) + step * 1.4, 200), cy = hA.cy, A = hA.h / 2 - 6;
    var hx0 = hA.x, hx1 = hA.r, turns = n / 7.2, ph0 = 1.1;
    function ph(x) { return ph0 + 2 * Math.PI * turns * (x - hx0) / (hx1 - hx0); }
    function ya(x) { return cy - A * Math.sin(ph(x)); }
    function yb(x) { return cy + A * Math.sin(ph(x)); }
    function pieces(yf, front, sign) {
      var out = [], cur = null;
      for (var x = hx0; x <= hx1 + 0.1; x += 4) {
        var f = Math.cos(ph(x)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 2; });
    }
    pieces(ya, false, 1).concat(pieces(yb, false, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'guide', color: 'a2', w: 6, lint: false, seed: 'hb' + i, anchor: false }); });
    for (var i = 0; i < n; i++) {
      var a = ya(xs[i]), b = yb(xs[i]), t = Math.min(a, b), bt = Math.max(a, b), len = bt - t;
      if (len < rw * 2.4) continue;
      var half = (len - 8) / 2;
      pill(xs[i] - rw / 2, t, rw, half, cod(i), 'ru' + i);
      pill(xs[i] - rw / 2, cy + 4, rw, half, cod(i), 'rl' + i);
    }
    pieces(ya, true, 1).concat(pieces(yb, true, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', color: 'a2', w: 10, lint: false, seed: 'hf' + i, anchor: false }); });
    B.letters(S, dg.coding, xs, 296, { role: 'label', size: 36, color: 'a2' });

    /* ---- lane B: mRNA strand ---------------------------------------------------------------------- */
    var yT = 618, tl = 92;
    function wy(x) { return yT + 5 * Math.sin((x - hx0) / (hx1 - hx0) * Math.PI * 3); }
    for (i = 0; i < n; i++) pill(xs[i] - rw / 2, wy(xs[i]) + 2, rw, tl, cod(i), 'st' + i);
    S.stroke(G.fn(wy, hx0, hx1, 60), { pen: 'data', color: 'a2', w: 10, lint: false, seed: 'sb', anchor: false });
    var ly = yT + tl + 38;
    B.letters(S, dg.mrna, xs, ly, { role: 'label', size: 36, color: 'a2' });

    /* ---- lane C: protein beads, under their codons -------------------------------------------------- */
    var cyC = 892, r = 50, beads = [];
    for (var c = 0; c < 4; c++) {
      var ca = xs[c * 3] - step * 0.32, cb = xs[c * 3 + 2] + step * 0.32, by = ly + 30;
      var tip = K.brace(S, [ca, by], [cb, by], { depth: 22, side: 1, pen: 'hand', color: 'a2' });
      beads.push([(ca + cb) / 2, cyC, tip]);
    }
    for (c = 0; c < 2; c++) S.line(beads[c][0] + r + 4, cyC, beads[c + 1][0] - r - 4, cyC, { pen: 'data', color: 'a2', w: 10, lint: false, seed: 'bond' + c });
    beads.forEach(function (bd, k) {
      S.arrow([bd[2][0], bd[2][1] + 8], [bd[0], cyC - r - 12], { pen: 'guide', color: 'a2', head: 'solid', headSize: 18, lint: false, seed: 'ar' + k });
      if (dg.protein[k] === 'Stop') {
        paint(G.ellipse(bd[0], cyC, r * 0.86, r * 0.86, 8), 3, 'stop', false);
        S.text('stop', bd[0], cyC + r + 22, { role: 'label', size: 32, anchor: 'middle', baseline: 'top', color: 'a2' });
      } else {
        paint(G.ellipse(bd[0], cyC, r, r, 40), k, 'bead' + k, true);
        S.text(dg.protein[k], bd[0], cyC + r + 22, { role: 'label', size: 34, anchor: 'middle', baseline: 'top', color: 'a2' });
      }
    });

    /* ---- lane names + the two steps ---------------------------------------------------------------- */
    function name(t, y) { S.text(t, 104, y, { role: 'num', size: 76, baseline: 'middle', color: 'a2' }); }
    name('DNA', cy); name('mRNA', yT + tl / 2 + 14); name('protein', cyC);
    function stepNote(y, t) {
      S.arrow([118, y - 24], [118, y + 26], { pen: 'guide', color: 'a2', head: 'solid', headSize: 18, lint: false });
      S.text(t, 150, y, { role: 'label', size: 30, baseline: 'middle', color: 'a2' });
    }
    stepNote(cy + A + 58, 'copy: T → U');
    stepNote(ly + 16, 'read in 3s');

    /* ---- the giant 3 ------------------------------------------------------------------------------ */
    var g = O.big(S, '3', 1500, 850, { size: 540 });
    S.textBlock(['letters make', '1 amino acid'], 1504, 930, { role: 'label', size: 36, color: 'a2', lh: 1.25 });
  }
});
