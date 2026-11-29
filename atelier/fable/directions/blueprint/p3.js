/* F · Blueprint · sheet 3 — central dogma as three aligned views; each column is dimensioned 3 bases -> 1 codon -> 1 amino acid */
Fable.page({
  id: 'blueprint-p3', seed: 63,
  meta: { n: 3, title: 'Every three bases, one bead', block: 'CENTRAL DOGMA', scale: 'NTS',
          sub: 'Copy DNA to mRNA (T becomes U). Read it three letters at a time.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, BP = F.bp, B = F.bio, dg = D.dogma;
    var x0 = 372, x1 = 1232, n = dg.coding.length, xs = B.slots(x0, x1, n, 3, 0.95), st = xs.step;
    var codon = [0, 1, 2, 3].map(function (c) { var a = xs[c * 3] - st * 0.38, b = xs[c * 3 + 2] + st * 0.38; return { a: a, b: b, cx: (a + b) / 2 }; });
    var hot = 0, colOf = function (c) { return c === hot ? 'a1' : 'soft'; }, txtOf = function (c) { return c === hot ? 'a1t' : 'ink'; };

    /* ---- lane labels (left) ---- */
    function lane(L, name, y) {
      BP.balloon(S, L, 144, y, { color: 'ink' });
      S.text(name, 182, y, { role: 'label', size: 36, color: 'ink', baseline: 'middle', caps: name !== 'mRNA' });
    }
    function step(y, a, b) {
      S.arrow([150, y - 30], [150, y + 30], { pen: 'guide', color: 'soft', head: 'solid', headSize: 14, lint: false });
      S.text(a, 182, y - 15, { role: 'body', size: 28, color: 'soft', baseline: 'middle' });
      S.text(b, 182, y + 21, { role: 'body', size: 28, color: 'soft', baseline: 'middle' });
    }

    /* ---- VIEW A: DNA, with the codon dimensions over it ---- */
    var yDim = 288;
    codon.forEach(function (c, i) { BP.dim(S, [c.a, yDim], [c.b, yDim], '3 BASES', { off: 0, color: colOf(i), textColor: txtOf(i), role: 'body', size: 28, head: 11 }); });
    B.letters(S, dg.coding, xs, 330, { size: 34, color: 'ink' });
    var hx = B.helix(S, G.box(x0 - st * 0.4, 360, x1 - x0 + st * 0.8, 150), { seq: dg.coding, xs: xs, backW: 3, frontW: 5, backColor: 'soft', rung: 16 });
    lane('A', 'DNA', 435);
    step(548, 'COPY:', 'T BECOMES U');

    /* ---- VIEW B: mRNA, each codon dimensioned as one unit ---- */
    var sb = B.strand(S, G.box(x0 - st * 0.4, 590, x1 - x0 + st * 0.8, 70), { seq: dg.mrna, xs: xs, backW: 4, rung: 16, wave: 4 });
    var ly = sb.toothEnd + 30;
    B.letters(S, dg.mrna, xs, ly, { size: 34, color: 'ink' });
    lane('B', 'mRNA', 640);
    var yC = ly + 36;
    codon.forEach(function (c, i) { BP.dim(S, [c.a, yC], [c.b, yC], '1 CODON', { off: 0, color: colOf(i), textColor: txtOf(i), role: 'body', size: 28, head: 11, side: -1 }); });
    step(770, 'READ IN', 'THREES');

    /* ---- VIEW C: protein — each codon projects straight down onto its bead ---- */
    var cy = 866, r = 50;
    codon.forEach(function (c, i) {
      S.line(c.cx, yC + 58, c.cx, cy - r - 8, { pen: 'hair', color: colOf(i), dash: [10, 7], lint: false });
    });
    for (var i = 0; i < 2; i++) {
      var a = codon[i].cx + r + 2, b = codon[i + 1].cx - r - 2;
      S.line(a, cy - 5, b, cy - 5, { pen: 'guide', color: 'ink', lint: false }); S.line(a, cy + 5, b, cy + 5, { pen: 'guide', color: 'ink', lint: false });
    }
    codon.forEach(function (c, i) {
      var name = dg.protein[i];
      if (name === 'Stop') {
        S.circle(c.cx, cy, r * 0.8, { pen: 'guide', color: 'soft', dash: [9, 8], lint: false, seed: 'stop' });
        return;
      }
      S.circle(c.cx, cy, r, { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, stroke: false });
      S.circle(c.cx, cy, r, { fill: { kind: 'halftone', color: 'ink', pitch: 7, r: 2.7, angle: 45, ramp: { dir: 45, from: 0.0, to: 1 } }, pen: 'outline', color: i === hot ? 'a1' : 'ink', lint: false, seed: 'bead' + i });
      S.stroke(G.arc(c.cx, cy, r * 0.62, Math.PI * 1.05, Math.PI * 1.45, 10), { pen: 'hair', color: 'ink', w: 2.2, lint: false });
    });
    lane('C', 'PROTEIN', cy);
    /* names under the beads, on one baseline */
    codon.forEach(function (c, i) { S.text(dg.protein[i], c.cx, cy + r + 34, { role: 'label', size: 30, color: dg.protein[i] === 'Stop' ? 'soft' : txtOf(i), anchor: 'middle', baseline: 'middle' }); });

    /* ---- SCHEDULE 2: the codon table (right) ---- */
    var tx = 1312, tw = 500, tt = 262, th = 60, tr = 70, C1 = tx + 190;
    S.text('SCHEDULE 2', tx + tw, tt - 16, { role: 'label', size: 28, color: 'soft', anchor: 'end' });
    var tb = tt + th + 4 * tr;
    S.rect(tx, tt, tw, tb - tt, { pen: 'outline', sharp: true, cross: 0, lint: false, seed: 'ct' });
    S.line(tx, tt + th, tx + tw, tt + th, { pen: 'guide', lint: false });
    S.line(C1, tt, C1, tb, { pen: 'hair', color: 'soft', lint: false });
    S.text('CODON', tx + 18, tt + th / 2, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    S.text('AMINO ACID', C1 + 18, tt + th / 2, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    dg.codons.forEach(function (cd, i) {
      var y = tt + th + i * tr + tr / 2;
      if (i) S.line(tx, y - tr / 2, tx + tw, y - tr / 2, { pen: 'hair', color: 'soft', lint: false });
      S.text(cd, tx + 22, y, { role: 'mono', size: 34, color: txtOf(i), baseline: 'middle' });
      var name = dg.protein[i], bx = C1 + 40;
      if (name === 'Stop') S.circle(bx, y, 16, { pen: 'hair', color: 'soft', dash: [6, 5], lint: false });
      else S.circle(bx, y, 16, { fill: { kind: 'halftone', color: 'ink', pitch: 5, r: 1.6, angle: 45, ramp: { dir: 45, from: 0, to: 1 } }, pen: 'guide', color: i === hot ? 'a1' : 'ink', lint: false });
      S.text(name, bx + 36, y, { role: 'label', size: 30, color: name === 'Stop' ? 'soft' : txtOf(i), baseline: 'middle' });
    });
    /* base key: pattern = base */
    var ky = tb + 50, kx = tx;
    S.text('KEY', kx, ky, { role: 'label', size: 28, color: 'soft', baseline: 'middle' });
    [['A', 'bA'], ['T/U', 'bT'], ['G', 'bG'], ['C', 'bC']].forEach(function (k, i) {
      var x = kx + 90 + [0, 86, 214, 300][i];
      S.rect(x, ky - 20, 16, 40, { fill: 'part', fillColor: k[1], pen: 'guide', color: 'ink', r: 8, lint: false });
      S.text(k[0], x + 28, ky, { role: 'mono', size: 30, color: 'ink', baseline: 'middle' });
    });

    /* ---- the rule, as a scale ---- */
    var hb = S.text('3:1', 1300, 790, { role: 'num', size: 112, color: 'a1t' });
    S.textBlock(['BASES PER', 'AMINO ACID'], hb.r + 24, 738, { role: 'body', size: 28, color: 'a1t', lh: 1.4 });
  }
});
