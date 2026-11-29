/* J · Monograph · page 3 — central dogma in three aligned lanes, minimal; a count column tallies 12 -> 4 -> 3 */
Fable.page({
  id: 'monograph-p3', seed: 37,
  meta: { n: 3, head: 'The central dogma', title: 'Three letters name one amino acid',
          sub: 'DNA is copied into mRNA, then read three letters at a time.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, MG = F.mg, B = F.bio, dg = D.dogma;
    var x0 = 372, x1 = 1150, n = dg.coding.length, xs = B.slots(x0, x1, n, 3, 0.95), st = xs.step;
    var hot = 0, colC = function (c) { return c === hot ? 'a1' : 'a2'; };
    var codon = [0, 1, 2, 3].map(function (c) { var a = xs[c * 3] - st * 0.34, b = xs[c * 3 + 2] + st * 0.34; return { a: a, b: b, cx: (a + b) / 2 }; });
    function letters(seq, y) { for (var i = 0; i < seq.length; i++) S.text(seq[i], xs[i], y, { role: 'mono', size: 36, color: Math.floor(i / 3) === hot ? 'a1' : 'ink', anchor: 'middle', baseline: 'middle' }); }
    function lane(name, sub, y) {
      S.text(name, 120, y - 14, { role: 'body', size: 36, color: 'ink', baseline: 'middle' });
      S.text(sub, 120, y + 26, { role: 'note', size: 28, color: 'soft', baseline: 'middle' });
    }

    /* DNA */
    letters(dg.coding, 306);
    B.helix(S, G.box(x0 - st * 0.5, 332, x1 - x0 + st, 150), { seq: dg.coding, xs: xs, backW: 1.8, frontW: 3, backColor: 'faint', color: 'ink', rung: 13 });
    lane('DNA', 'the stored copy', 407);

    /* mRNA */
    var sb = B.strand(S, G.box(x0 - st * 0.5, 566, x1 - x0 + st, 62), { seq: dg.mrna, xs: xs, backW: 3, rung: 13, wave: 3 });
    var ly = sb.toothEnd + 30;
    letters(dg.mrna, ly);
    lane('mRNA', 'the working copy', 612);
    /* codon brackets: a hairline under each group of three */
    var by = ly + 32;
    codon.forEach(function (c, i) {
      S.stroke([[c.a, by - 10], [c.a, by], [c.b, by], [c.b, by - 10]], { pen: 'guide', color: colC(i), lint: false, seed: 'br' + i });
    });

    /* protein */
    var cy = 818, r = 46;
    codon.forEach(function (c, i) { S.line(c.cx, by + 8, c.cx, cy - r - 10, { pen: 'hair', color: colC(i), dash: [3, 6], lint: false }); });
    for (var i = 0; i < 2; i++) S.line(codon[i].cx + r + 3, cy, codon[i + 1].cx - r - 3, cy, { pen: 'outline', color: 'ink', lint: false });
    codon.forEach(function (c, i) {
      var name = dg.protein[i];
      if (name === 'Stop') {
        S.circle(c.cx, cy, r * 0.7, { pen: 'hair', color: 'soft', dash: [4, 6], lint: false, seed: 'stop' });
        S.text('stop', c.cx, cy + r + 30, { role: 'note', size: 30, color: 'soft', anchor: 'middle', baseline: 'middle' });
        return;
      }
      var tint = F.color.mix(S.col(colC(i)), S.col('paper'), 0.84);
      S.circle(c.cx, cy, r, { fill: { kind: 'flat', color: tint, blend: 'normal', tex: 'riso' }, pen: 'outline', color: colC(i), w: 2.2, lint: false, seed: 'bead' + i });
      S.text(name, c.cx, cy + 2, { role: 'body', size: 32, color: 'ink', anchor: 'middle', baseline: 'middle', on: tint });
    });
    lane('protein', 'the product', cy);

    /* the count column: same rows, read down */
    var kx = 1300, nAA = dg.protein.filter(function (p) { return p !== 'Stop'; }).length;
    S.text(String(dg.coding.length), kx, 404, { role: 'mono', size: 50, color: 'ink', anchor: 'middle', baseline: 'middle' });
    S.text('letters', kx, 448, { role: 'note', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
    S.text(String(dg.codons.length), kx, 640, { role: 'mono', size: 50, color: 'a2', anchor: 'middle', baseline: 'middle' });
    S.text('codons', kx, 684, { role: 'note', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
    S.text(String(nAA), kx, 846, { role: 'num', size: 116, color: 'ink', anchor: 'middle' });
    S.text('amino acids', kx, 888, { role: 'note', size: 28, color: 'soft', anchor: 'middle', baseline: 'middle' });
    S.line(kx - 70, 300, kx - 70, 900, { pen: 'hair', color: 'faint', lint: false });

    /* marks + side notes */
    MG.mark(S, 1, x1 + st * 0.5 + 22, 407, 'a2', { anchor: 'start' });
    MG.mark(S, 2, xs[11] + 30, ly, 'a2', { anchor: 'start' });
    MG.mark(S, 3, codon[1].a - 16, by + 4, 'a2', { anchor: 'end' });
    MG.mark(S, 4, codon[0].cx - r - 14, cy - r + 6, 'a1', { anchor: 'end' });
    MG.mark(S, 5, codon[3].cx + r * 0.7 + 14, cy, 'a2', { anchor: 'start' });
    MG.note(S, 1, 390, ['Two strands, letter to letter:', 'A pairs T, G pairs C.']);
    MG.note(S, 2, 590, ['Copy: every T in the DNA', 'becomes U in the mRNA.']);
    MG.note(S, 3, 706, ['Read three letters at a time:', 'one codon.']);
    MG.note(S, 4, 818, [dg.codons[0] + ' names ' + dg.protein[0] + ', the', 'first amino acid.'], 'a1');
    MG.note(S, 5, 920, [dg.codons[3] + ' means stop:', 'the chain is let go.']);
  }
});
