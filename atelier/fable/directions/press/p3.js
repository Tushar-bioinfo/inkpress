/* Fable Press · page 3 — central dogma.
   Print: the double helix, the mRNA copy, the protein beads, the code book. Every base keeps one ink in every
   lane (A pink, T/U violet, G lilac, C plum = both plates). Pencil: copy (T becomes U, looped), read in threes
   (braces, the arithmetic 12 ÷ 3), look up (arrows from each codon to its bead), and why the chain stops.
   Layout: three lanes share one set of x slots, so each codon sits over its amino acid; the code book and the
   arithmetic stand in their own column on the right. */
Fable.press.page({
  n: 3, seed: 53,
  meta: { lesson: 'Central dogma', title: 'Three letters, one amino acid', how: 'DNA is copied into mRNA, then read three letters at a time; each three names one bead.' },
  draw: function (S) {
    var F = Fable, G = F.geo, D = F.data, P = F.press, dg = D.dogma, B = F.bio;
    var COMP = { A: 'T', T: 'A', G: 'C', C: 'G' }, col = S.theme.bases;
    var xs = B.slots(330, 1360, 12, 3, 0.95), st = xs.step;

    /* ---------- lane labels (print) ---------- */
    var lane = { dna: 432, rna: 704, pro: 900 };
    P.title(S, 'DNA', 104, lane.dna + 24, { size: 68 });
    P.title(S, 'mRNA', 104, lane.rna + 24, { size: 68, caps: false });
    P.title(S, 'protein', 104, lane.pro + 24, { size: 68, caps: false });

    /* ---------- lane 1: the double helix ---------- */
    var cy = lane.dna, A = 78, xa = xs[0] - st * 0.75, xb = xs[11] + st * 0.75, turns = 1.5;
    function ph(x) { return 0.9 + 2 * Math.PI * turns * (x - xa) / (xb - xa); }
    function yA(x) { return cy - A * Math.sin(ph(x)); }
    function yB(x) { return cy + A * Math.sin(ph(x)); }
    function pieces(yf, sign, front) {
      var out = [], cur = null;
      for (var x = xa; x <= xb + 0.1; x += 4) {
        var f = Math.cos(ph(x)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 2; });
    }
    pieces(yA, 1, false).concat(pieces(yB, -1, false)).forEach(function (p, i) { P.plateLine(S, p, { color: 'a3', w: 8, seed: 'hb' + i }); });
    for (var i = 0; i < 12; i++) {
      var x = xs[i], a = yA(x), b = yB(x), top = Math.min(a, b), bot = Math.max(a, b);
      if (bot - top < 40) continue;
      var up = a < b ? dg.coding[i] : COMP[dg.coding[i]], dn = a < b ? COMP[dg.coding[i]] : dg.coding[i];
      P.block(S, x - 9, top + 5, 18, cy - top - 8, { color: col[up], seed: 'ru' + i });
      P.block(S, x - 9, cy + 3, 18, bot - cy - 8, { color: col[dn], seed: 'rl' + i });
    }
    pieces(yA, 1, true).concat(pieces(yB, -1, true)).forEach(function (p, i) { P.plateLine(S, p, { color: 'a2', w: 11, seed: 'hf' + i }); });
    for (i = 0; i < 12; i++) {
      S.text(dg.coding[i], xs[i], cy - A - 36, { role: 'mono', size: 34, anchor: 'middle', baseline: 'middle', color: 'ink' });
      S.text(COMP[dg.coding[i]], xs[i], cy + A + 36, { role: 'mono', size: 30, anchor: 'middle', baseline: 'middle', color: 'soft' });
    }

    /* ---------- lane 2: the mRNA copy (one strand, one tooth per base) ---------- */
    var ry = lane.rna - 44, tooth = 60;
    for (i = 0; i < 12; i++) P.block(S, xs[i] - 10, ry + 4, 20, tooth, { color: col[dg.mrna[i]], seed: 'mt' + i });
    var back = G.fn(function (x) { return ry + 4 * Math.sin((x - xa) / (xb - xa) * Math.PI * 3); }, xa, xb, 60);
    P.plateLine(S, back, { color: 'a2', w: 10, seed: 'mb' });
    var ly = ry + tooth + 40, us = [];
    for (i = 0; i < 12; i++) {
      var lb = S.text(dg.mrna[i], xs[i], ly, { role: 'mono', size: 34, anchor: 'middle', baseline: 'middle', color: 'ink' });
      if (dg.mrna[i] !== dg.coding[i]) us.push(lb);
    }
    us.forEach(function (b) { P.loop(S, b, { pad: 9, color: 'a1t' }); });
    /* pencil: copy, and the one change */
    P.circled(S, 1, 130, 604);
    P.note(S, 'copy', 166, 616, { size: 32 });
    var t0 = us[0], tn = P.note(S, 'T becomes U, the only change', xs[1] + 34, cy + A + 96, { size: 30, color: 'a1t' });
    P.arrow(S, [tn.x - 8, tn.cy - 4], [t0.x - 12, t0.cy - 2], { bend: 0.35, headSize: 13, color: 'a1t', seed: 'tu' });

    /* codons: braces under each three, numbered */
    var cods = [];
    for (var c = 0; c < 4; c++) {
      var x0 = xs[c * 3] - st * 0.32, x1 = xs[c * 3 + 2] + st * 0.32, by = ly + 32;
      var tip = F.kit.brace(S, [x0, by], [x1, by], { depth: 22, side: 1, pen: 'pencil', color: 'pencil' });
      cods.push({ cx: (x0 + x1) / 2, tip: tip, codon: dg.codons[c], aa: dg.protein[c] });
    }

    /* ---------- lane 3: the protein ---------- */
    var R = 44, py = lane.pro + 8, beads = cods.map(function (cd) { return [cd.cx, py]; });
    for (c = 0; c < 2; c++) P.plateLine(S, [[beads[c][0] + R + 2, py], [beads[c + 1][0] - R - 2, py]], { w: 12, seed: 'bond' + c });
    cods.forEach(function (cd, k) {
      P.arrow(S, [cd.tip[0], cd.tip[1] + 8], [cd.cx, py - R - 14], { bend: 0, headSize: 13, color: 'pencilSoft', seed: 'cd' + k });
      if (cd.aa === 'Stop') {
        S.circle(cd.cx, py, R * 0.86, { fill: 'hatch', fillColor: 'pencilSoft', pen: 'pencil', color: 'pencil', dash: [10, 8], seed: 'stop', lint: false });
        P.label(S, 'stop', cd.cx + R + 16, py, { baseline: 'middle', color: 'soft' });
      } else {
        P.dot(S, cd.cx, py, R, { color: 'a2', under: 'a3', seed: 'bead' + k });
        P.say(S, cd.aa, cd.cx, py + R + 30, { anchor: 'middle', baseline: 'top', size: 34 });
      }
    });
    var sb = beads[3];
    P.note(S, ['no amino acid:', 'the chain lets go'], sb[0], py + R + 22, { size: 30, anchor: 'middle', lh: 1.12 });

    /* ---------- right column: the arithmetic, the base key, the code book ---------- */
    var rx = 1528;
    P.circled(S, 2, rx + 4, 330);
    P.note(S, 'read in threes', rx + 40, 342, { size: 32 });
    var lines = [['12', ' letters'], ['÷ 3', ' per codon']], ay = 400;
    lines.forEach(function (l, k) { S.text([{ t: l[0], color: 'pencil' }, { t: l[1], color: 'pencilSoft' }], rx + 96, ay + k * 42, { role: 'hand', size: 32, anchor: 'start', tex: 'lead' }); });
    S.line(rx + 40, ay + 58, rx + 300, ay + 55, { pen: 'pencil', w: 2.6, lint: false, seed: 'ar' });
    var nC = dg.coding.length / 3;
    S.text([{ t: '= ' + nC, color: 'pencil' }, { t: ' codons', color: 'pencilSoft' }], rx + 62, ay + 104, { role: 'hand', size: 32, tex: 'lead' });

    /* base key: one ink per base, in every lane */
    var ky = 584, kx = rx - 14;
    [['A', 'A'], ['T', 'T · U'], ['G', 'G'], ['C', 'C']].forEach(function (k, j) {
      var x = kx + [0, 70, 216, 288][j];
      P.block(S, x, ky - 26, 20, 30, { color: col[k[0]], seed: 'key' + j });
      P.label(S, k[1], x + 28, ky, { size: 28, caps: false });
    });

    /* code book: the four codons of this gene, as a lookup to follow with a finger */
    var cb = 664, lh = 64;
    P.circled(S, 3, rx + 4, cb - 10);
    P.note(S, 'look each up', rx + 40, cb + 2, { size: 32 });
    cods.forEach(function (cd, k) {
      var y = cb + 66 + k * lh, stop = cd.aa === 'Stop';
      S.text(cd.codon, rx + 20, y, { role: 'mono', size: 34, color: 'ink' });
      S.line(rx + 112, y - 11, rx + 176, y - 11, { pen: 'printThin', color: 'a2', lint: false, seed: 'cb' + k });
      S.text('▸', rx + 178, y - 1, { role: 'body', size: 30, color: 'a2', lint: false });
      P.say(S, stop ? 'stop' : cd.aa, rx + 214, y, { size: 34, color: stop ? 'soft' : 'ink' });
    });
  }
});
