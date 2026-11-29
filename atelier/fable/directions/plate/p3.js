/* A · Plate Reborn · page 3 — DNA to protein in three aligned lanes */
Fable.page({
  id: 'plate-p3', seed: 31,
  meta: { n: 3, foot: 'central dogma', title: 'Three letters, one amino acid', sub: 'DNA is copied into mRNA. mRNA is read three letters at a time to build a protein.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, Figs = F.figs, dg = D.dogma;
    var fig = Figs.dogma(S, G.box(476, 262, 980, 724), {});
    function lane(b, name, note) { S.text(name, 104, b.cy - 8, { role: 'display', size: 54, color: 'ink', baseline: 'middle', caps: name !== 'mRNA' }); S.text(note, 106, b.cy + 44, { role: 'label', size: 28, color: 'soft', baseline: 'middle' }); }
    lane(fig.laneA, 'DNA', 'the stored copy'); lane(fig.laneB, 'mRNA', 'the working copy'); lane(fig.laneC, 'protein', 'the product');
    function step(y, n, verb, note) {
      S.arrow([170, y - 34], [170, y + 34], { pen: 'outline', color: 'a2', head: 'solid' });
      S.text([{ t: n + ' / ', color: 'a2' }, { t: verb, color: 'ink' }], 204, y - 12, { role: 'label', size: 28, baseline: 'middle' });
      S.text(note, 204, y + 24, { role: 'hand', size: 28, color: 'a2', baseline: 'middle' });
    }
    step((fig.laneA.b + fig.laneB.y) / 2, '01', 'transcribe', 'T becomes U');
    step((fig.laneB.b + fig.laneC.y) / 2, '02', 'translate', 'read in threes');
    /* codon lookup */
    var tb = G.box(1520, 330, 296, 470), rows = K.grid(G.box(tb.x, tb.y + 70, tb.w, tb.h - 70), 4, 1);
    S.text('codon table', tb.x, tb.y + 26, { role: 'label', size: 28, color: 'a2' });
    S.line(tb.x, tb.y + 60, tb.r, tb.y + 60, { pen: 'guide', lint: false });
    var bc = ['a1', 'a3', 'a2', 'soft'];
    dg.codons.forEach(function (c, i) {
      var rb = rows[i][0];
      S.text(c, rb.x, rb.cy, { role: 'mono', size: 36, baseline: 'middle', caps: false });
      S.arrow([rb.x + 100, rb.cy], [rb.x + 150, rb.cy], { pen: 'guide', color: 'soft', headSize: 13, lint: false });
      if (dg.protein[i] === 'Stop') S.shape(G.ellipse(rb.x + 190, rb.cy, 22, 22, 8), { fill: 'absent', fillColor: 'soft', pen: 'guide', smooth: false, lint: false });
      else S.circle(rb.x + 190, rb.cy, 22, { fill: 'part', fillColor: bc[i], pen: 'guide', lint: false, seed: 'cb' + i });
      S.text(dg.protein[i], rb.x + 226, rb.cy, { role: 'label', size: 28, baseline: 'middle', caps: false });
      if (i < 3) S.line(tb.x, rb.b, tb.r, rb.b, { pen: 'hair', color: 'faint', lint: false });
    });
    S.text('stop = let go', tb.x, tb.b + 34, { role: 'hand', size: 28, color: 'a2' });
  }
});
