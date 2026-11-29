/* G · Naturalist Plate · page 3 — the specimen page: helix, its copy and the chain, read top to bottom.
   Every codon sits on the same row as the amino acid it calls. */
Fable.page({
  id: 'naturalist-p3', seed: 37,
  meta: { plate: 'III', head: 'Central dogma', title: 'Three bases name one amino acid',
    sub: 'DNA is copied into mRNA; each three letters of the copy call one amino acid.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, B = F.bio, N = F.nk, dg = D.dogma, col = S.theme.bases;
    var dark = { A: 'a1d', T: 'a3d', U: 'a3d', G: 'a4d', C: 'a2d' };
    var ys = B.slots(318, 830, 12, 3, 1.0);

    /* Fig. 1 — DNA */
    var hcx = 500, hx = N.vhelix(S, hcx, ys, dg.coding, 124, { w: 28, turns: 1.75, phase: 0.35 });
    for (var i = 0; i < 12; i++) {
      S.text(dg.coding[i], hcx - 190, ys[i], { role: 'label', size: 30, anchor: 'middle', baseline: 'middle', color: dark[dg.coding[i]], weight: 700 });
    }
    S.text('coding strand', hcx - 190, 272, { role: 'caption', size: 28, anchor: 'middle', color: 'ink' });

    /* part labels, with fine leaders into the codon gaps */
    var g1 = (ys[2] + ys[3]) / 2, g2 = (ys[5] + ys[6]) / 2, g3 = (ys[8] + ys[9]) / 2;
    N.label(S, ['backbone'], [724, g1], [hx.xb(g1) + 18, g1], { from: [712, g1] });
    var bi = hx.bars[4] ? 4 : 7, bb = hx.bars[bi];
    N.label(S, ['base pair'], [724, g2], [bb[1] - 10, bb[2] + 6], { from: [712, g2] });

    /* transcription arrow */
    S.arrow([690, g3 - 4], [880, g3 - 4], { pen: 'accent', color: 'ink', head: 'open', headSize: 16 });
    S.text('copy: T → U', 785, g3 + 40, { role: 'caption', size: 30, anchor: 'middle', baseline: 'middle', color: 'ink' });

    /* Fig. 2 — mRNA: one strand, teeth reaching left */
    var bx = 1080, tx0 = 990;
    var bp = G.fn(function (y) { return bx + 6 * Math.sin((y - ys[0]) / 300 * Math.PI); }, ys[0] - 46, ys[11] + 46, 40).map(function (p) { return [p[1], p[0]]; });
    for (i = 0; i < 12; i++) {
      var yy = ys[i], bxi = bx + 6 * Math.sin((yy - ys[0]) / 300 * Math.PI);
      S.rect(tx0, yy - 7, bxi - tx0 - 6, 14, { r: 7, fill: 'part', fillColor: col[dg.mrna[i]], pen: 'hair', color: 'ink', seed: 'mt' + i, lint: false });
      S.text(dg.mrna[i], tx0 - 30, yy, { role: 'label', size: 30, anchor: 'middle', baseline: 'middle', color: dark[dg.mrna[i]], weight: 700 });
    }
    N.ribbon(S, bp, 22, 'rna', { front: true, seed: 'mb', hatch: 35 });

    /* codon brackets and calls */
    var cy = [], sx = 1350, r = 68;
    for (var c = 0; c < 4; c++) {
      var a = ys[c * 3] - 12, b = ys[c * 3 + 2] + 12, mid = (a + b) / 2;
      S.stroke([[1116, a], [1130, a], [1130, b], [1116, b]], { pen: 'hair', w: 1.6, lint: false, seed: 'br' + c });
      S.arrow([1144, mid], [sx - r - 16, mid], { pen: 'hand', color: 'ink', head: 'open', headSize: 13, lint: false });
      cy.push(mid);
    }

    /* Fig. 3 — protein: washed spheres joined by peptide bonds */
    for (c = 0; c < 2; c++) {
      S.line(sx - 4, cy[c] + r + 2, sx - 4, cy[c + 1] - r - 2, { pen: 'guide', w: 2, lint: false, seed: 'pb' + c });
      S.line(sx + 4, cy[c] + r + 2, sx + 4, cy[c + 1] - r - 2, { pen: 'guide', w: 2, lint: false, seed: 'pc' + c });
    }
    var full = { Met: 'methionine', Ala: 'alanine', Trp: 'tryptophan' };
    dg.protein.forEach(function (name, k) {
      if (name === 'Stop') {
        S.circle(sx, cy[k], r * 0.75, { pen: 'hair', color: 'soft', dash: [6, 7], lint: false, seed: 'stop' });
        S.text('stop', sx, cy[k], { role: 'caption', size: 30, anchor: 'middle', baseline: 'middle', color: 'ink' });
        N.label(S, ['no amino acid:', 'the chain is let go'], [sx + r + 40, cy[k] - 6], null, { role: 'caption', size: 30 });
        return;
      }
      N.sphere(S, sx, cy[k], r, 'a5', { seed: 'aa' + k, dark: 'a5' });
      S.text(name, sx + 4, cy[k] + 4, { role: 'label', size: 32, anchor: 'middle', baseline: 'middle', color: 'ink', weight: 700, on: '#E3BCA8' });
      N.label(S, [full[name]], [sx + r + 52, cy[k]], [sx + r + 8, cy[k]], { role: 'caption', size: 30 });
    });
    N.label(S, ['peptide bond'], [sx + 70, (cy[0] + cy[1]) / 2 + 2], [sx + 10, (cy[0] + cy[1]) / 2], { role: 'label', size: 28 });

    /* captions */
    N.caption(S, 1, ['DNA, the stored copy.', 'A pairs with T, G with C.'], hcx - 40, 920);
    N.caption(S, 2, ['mRNA, the working copy,', 'read in threes.'], 1010, 920);
    N.caption(S, 3, ['Protein: one amino acid', 'for each three letters.'], 1520, 920);
  }
});
