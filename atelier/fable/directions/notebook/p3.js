/* H · Lab Notebook · page 3 — the central dogma run left to right on the grid. One base = 2 grid squares,
   one codon = 3 bases = 6 squares, so a learner can count the reading frame. Lanes stack down the page:
   DNA (coding, helix, template) → mRNA → protein. Pink = the one letter that changes (T → U).
   Lilac = one codon, one amino acid. Yellow = counting. */
Fable.page({
  id: 'notebook-p3', seed: 63,
  meta: { n: 3, exp: 'EXP. 03 — CENTRAL DOGMA', title: 'Three letters, one amino acid', sub: 'DNA is copied into mRNA (T becomes U). Then mRNA is read three letters at a time.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, NB = F.nb, dg = D.dogma, n = dg.coding.length, nc = n / 3;
    if (nc !== dg.codons.length) throw new Error('codon count drifts from data');
    var COMP = { A: 'T', T: 'A', G: 'C', C: 'G' };
    /* base i sits at the centre of its own 2-square cell; codons are 6 squares with a 1-square gap */
    var X0 = 360, CW = 240, GAP = 40;
    function bx(i) { return X0 + Math.floor(i / 3) * (CW + GAP) + (i % 3) * 80 + 40; }
    function cx(c) { return X0 + c * (CW + GAP) + CW / 2; }
    var XR = X0 + nc * CW + (nc - 1) * GAP;
    var Y = { cod: 380, hx: 460, tpl: 560, rna: 720, bead: 880 }, A = 54;

    /* ---- left column: the lanes and the two steps between them ---- */
    S.text('DNA', 200, Y.hx, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
    S.text('copy', 200, 652, { role: 'hand', size: 30, color: 'soft' });
    NB.arrow(S, [306, 596], [306, 686], { bend: 0, headSize: 14 });
    S.text('mRNA', 200, Y.rna, { role: 'label', size: 34, baseline: 'middle', color: 'ink' });
    S.text('read', 200, 812, { role: 'hand', size: 30, color: 'soft' });
    NB.arrow(S, [306, 760], [306, 838], { bend: 0, headSize: 14 });
    S.text('protein', 200, Y.bead + 2, { role: 'label', size: 32, baseline: 'middle', color: 'ink' });

    /* ---- one codon measured on the grid ---- */
    var dy = 300;
    S.line(X0, dy, X0 + CW, dy, { pen: 'hair', w: 2, color: 'a3t', lint: false, seed: 'dim' });
    [X0, X0 + CW].forEach(function (x, k) { S.line(x, dy - 12, x, dy + 12, { pen: 'hair', w: 2, color: 'a3t', lint: false, seed: 'dt' + k }); });
    NB.hl(S, '1 codon = 3 letters = 6 squares', X0 + CW + 24, dy + 10, 'a3', { role: 'hand', size: 30, color: 'ink', seed: 'dimh' });

    /* ---- DNA: a fineliner double helix lying along the row ---- */
    var x0 = X0, x1 = XR, turns = 2.9, ph0 = 0;
    function ph(x) { return ph0 + 2 * Math.PI * turns * (x - x0) / (x1 - x0); }
    /* turn the helix so every base has an open rung (none sits at a crossing) */
    (function () {
      var best = -1, pick = 0;
      for (var q = 0; q < 256; q++) {
        ph0 = q * Math.PI / 128; var worst = 1;
        for (var j = 0; j < n; j++) worst = Math.min(worst, Math.abs(Math.sin(ph(bx(j)))));
        if (worst > best) { best = worst; pick = ph0; }
      }
      ph0 = pick;
    })();
    function ya(x) { return Y.hx - A * Math.sin(ph(x)); }
    function yb(x) { return Y.hx + A * Math.sin(ph(x)); }
    function pieces(yf, front, sign) {
      var out = [], cur = null;
      for (var x = x0 - 20; x <= x1 + 20.1; x += 4) {
        var f = Math.cos(ph(x)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 2; });
    }
    pieces(ya, false, 1).concat(pieces(yb, false, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', color: 'soft', w: 3, lint: false, seed: 'hb' + i, anchor: false }); });
    for (var i = 0; i < n; i++) {
      var x = bx(i), t = Math.min(ya(x), yb(x)), b = Math.max(ya(x), yb(x));
      if (b - t < 20) continue;
      if (dg.coding[i] === 'T') S.line(x, t + 2, x, Y.hx - 2, { pen: NB.markerPen(12, { amp: 0.4 }), color: 'a1', lint: false, seed: 'rt' + i });
      S.line(x, t + 4, x, Y.hx - 3, { pen: 'outline', w: 2.8, lint: false, seed: 'ru' + i });
      S.line(x, Y.hx + 3, x, b - 4, { pen: 'outline', w: 2.8, color: 'soft', lint: false, seed: 'rd' + i });
    }
    pieces(ya, true, 1).concat(pieces(yb, true, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', w: 4.4, lint: false, seed: 'hf' + i, anchor: false }); });
    dg.coding.split('').forEach(function (c, i) {
      S.text(c, bx(i), Y.cod, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: c === 'T' ? 'a1t' : 'ink' });
      S.text(COMP[c], bx(i), Y.tpl, { role: 'mono', size: 32, anchor: 'middle', baseline: 'middle', color: 'soft' });
    });

    /* ---- mRNA: a lilac swipe under each codon that codes, the U letters in pink ---- */
    var rb = Y.rna + 14;
    for (var c = 0; c < nc; c++) {
      var stop = dg.protein[c] === 'Stop';
      if (!stop) NB.swipe(S, cx(c) - CW / 2 + 14, cx(c) + CW / 2 - 24, rb, 'a2', { h: 28, lift: 9, seed: 'cs' + c });
    }
    dg.mrna.split('').forEach(function (ch, i) {
      S.text(ch, bx(i), rb, { role: 'mono', size: 40, anchor: 'middle', color: ch === 'U' ? 'a1t' : 'ink' });
    });
    S.line(X0 - 10, 752, XR + 10, 752, { pen: 'data', color: 'soft', w: 3, lint: false, seed: 'rbk' });
    for (var j = 0; j < n; j++) S.line(bx(j), 744, bx(j), 752, { pen: 'hair', color: 'soft', lint: false, seed: 'tk' + j });

    /* ---- protein: one lilac bead per codon, joined; the stop codon makes no bead ---- */
    var R = 40;
    for (c = 0; c < nc; c++) {
      var px = cx(c), isStop = dg.protein[c] === 'Stop';
      NB.arrow(S, [px, 764], [px, Y.bead - R - 8], { color: isStop ? 'soft' : 'a2t', bend: 0, headSize: 13, dash: isStop ? [9, 7] : null });
      if (!isStop) {
        S.circle(px, Y.bead, R, { fill: { kind: 'flat', color: 'a2', alpha: 0.62, tex: 'marker' }, stroke: false, seed: 'bf' + c });
        S.stroke(G.arc(px, Y.bead, R - 12, 3.5, 4.6, 10), { pen: NB.markerPen(9, { alpha: 0.5, amp: 0.3 }), color: 'a2', lint: false, seed: 'bh' + c });
        S.circle(px, Y.bead, R, { pen: 'outline', w: 3, lint: false, seed: 'bo' + c });
        if (c + 1 < nc && dg.protein[c + 1] !== 'Stop') S.line(px + R, Y.bead, cx(c + 1) - R, Y.bead, { pen: 'data', w: 6, lint: false, seed: 'bd' + c });
      } else {
        S.circle(px, Y.bead, R, { pen: 'hair', w: 2.4, color: 'soft', dash: [10, 8], lint: false, seed: 'bs' });
      }
      S.text(isStop ? 'stop' : dg.protein[c], px, Y.bead + R + 46, { role: 'label', size: 32, anchor: 'middle', color: isStop ? 'soft' : 'ink' });
    }

    /* ---- right margin: the lookup, the change, the count ---- */
    var mx = 1520;
    S.text('CODON TABLE', mx, 320, { role: 'label', size: 30, color: 'ink' });
    S.line(mx, 340, mx + 320, 340, { pen: 'hair', lint: false, seed: 'tb' });
    dg.codons.forEach(function (cd, k) {
      var y = 392 + k * 40, aa = dg.table[cd] === 'Stop' ? 'stop' : dg.table[cd], st = dg.table[cd] === 'Stop';
      S.text(cd.split('').map(function (ch) { return { t: ch, color: ch === 'U' ? 'a1t' : 'ink' }; }), mx, y, { role: 'mono', size: 30 });
      S.text('→', mx + 100, y, { role: 'mono', size: 30, color: 'soft' });
      S.text(aa, mx + 160, y, { role: 'mono', size: 30, color: st ? 'soft' : 'a2t' });
    });

    var tu = S.text([{ t: 'T', color: 'a1t' }, { t: ' → ', color: 'soft' }, { t: 'U', color: 'a1t' }], mx, 600, { role: 'label', size: 34 });
    S.text('the only change', mx, 642, { role: 'hand', size: 30, color: 'ink' });
    var lastU = dg.mrna.lastIndexOf('U');
    NB.arrow(S, [mx - 14, 628], [bx(lastU) + 22, Y.rna - 8], { color: 'a1t', bend: -0.2, headSize: 14 });

    var letters = dg.mrna.length;
    S.text(letters + ' letters ÷ 3 =', mx, 900, { role: 'hand', size: 30, color: 'ink' });
    var hero = NB.hl(S, String(letters / 3), mx, 1000, 'a3', { role: 'num', size: 116, h: 30, lift: 4, seed: 'hero' });
    S.textBlock(['codons:', '3 amino acids', '+ 1 stop'], hero.r + 30, 936, { role: 'hand', size: 30, color: 'soft', lh: 1.25 });
  }
});
