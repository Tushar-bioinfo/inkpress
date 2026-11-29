/* E · Night Inks · page 3 — DNA -> mRNA -> protein in three aligned lanes, drawn twice:
   once dimmed in full, once under a soft pool of light that falls only on the first codon and its amino acid. */
Fable.page({
  id: 'night-p3', seed: 31,
  meta: { n: 3, tag: '03 · central dogma', title: 'One codon, one amino acid',
    sub: 'DNA is copied to mRNA. Each three-letter codon is read as one amino acid.' },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, B = F.bio, D = F.data, NK = F.nightKit, dg = D.dogma, C = F.color, T = S.theme;
    var box = G.box(410, 250, 1050, 740), n = dg.coding.length, ls = 40;
    var xs = B.slots(box.x + 40, box.r - 40, n, 3, 0.95), H = box.h, y = box.y;
    var hA = H * 0.31, hB = H * 0.24, hC = H * 0.22, gp = H * 0.115;
    var hx = G.box(box.x, y + ls * 1.4, box.w, hA - ls * 1.4);
    var yB = y + hA + gp, sb = G.box(box.x, yB, box.w, hB - ls * 1.7);
    var yC = yB + hB + gp, cyC = yC + hC / 2, r = Math.min(hC / 2 - 2, xs.step * 1.25);
    var codons = [], ly;

    function graphics() {
      B.helix(S, hx, { seq: dg.coding, xs: xs });
      var st = B.strand(S, sb, { seq: dg.mrna, xs: xs });
      ly = st.toothEnd + ls * 0.8;
      codons = [];
      for (var c = 0; c < n / 3; c++) {
        var a = xs[c * 3] - xs.step * 0.3, b = xs[c * 3 + 2] + xs.step * 0.3, by = ly + ls * 0.8;
        var tip = K.brace(S, [a, by], [b, by], { depth: 22, side: 1, pen: 'hand', color: 'soft' });
        codons.push({ cx: (a + b) / 2, tip: tip });
      }
      for (var i = 0; i < 2; i++) B.bond(S, [codons[i].cx, cyC], [codons[i + 1].cx, cyC], { r: r, color: 'soft', w: 7 });
      codons.forEach(function (cd, i) {
        S.arrow([cd.tip[0], cd.tip[1] + 8], [cd.cx, cyC - r - 12], { pen: 'guide', color: 'soft', headSize: 16, lint: false, seed: 'ar' + i });
        if (dg.protein[i] === 'Stop') S.shape(G.ellipse(cd.cx, cyC, r * 0.8, r * 0.8, 8), { fill: 'absent', fillColor: 'soft', pen: 'outline', color: 'soft', smooth: false, seed: 'stop', lint: false });
        else S.circle(cd.cx, cyC, r, { fill: 'body', fillColor: 'a2', pen: 'outline', color: 'a2', seed: 'bd' + i, lint: false });
      });
    }
    /* context: everything, dimmed */
    NK.dim(S, graphics);
    /* the light: the same drawing, visible only on codon 1 and its amino acid */
    var x0 = xs[0] - xs.step * 0.95, x1 = xs[2] + xs.step * 0.95;
    NK.lightOpen(S, x0, x1, 34); graphics(); NK.lightClose(S);

    /* letters: lit column full cream, the rest a quieter cream (still easy to read) */
    for (var i = 0; i < n; i++) {
      var on = i < 3, tc = on ? 'ink' : 'dimInk';
      S.text(dg.coding[i], xs[i], y + ls * 0.55, { role: 'mono', size: ls, anchor: 'middle', baseline: 'middle', color: tc, caps: false });
      S.text(dg.mrna[i], xs[i], ly, { role: 'mono', size: ls, anchor: 'middle', baseline: 'middle', color: tc, caps: false });
    }
    var beadHex = C.mix(T.ink.paper, T.ink.a2, 0.7);
    codons.forEach(function (cd, i) {
      if (dg.protein[i] === 'Stop') S.text('stop', cd.cx, cyC + r * 0.8 + 34, { role: 'label', size: 28, anchor: 'middle', baseline: 'middle', color: 'dimInk' });
      else S.text(dg.protein[i], cd.cx, cyC, { role: 'label', size: i === 0 ? 40 : 36, anchor: 'middle', baseline: 'middle', caps: false, color: i === 0 ? 'paper' : 'dimInk', on: i === 0 ? beadHex : null });
    });

    /* lane names, right */
    var lanes = [[y + hA / 2, 'DNA', 'stored copy'], [yB + hB / 2, 'mRNA', 'working copy'], [cyC, 'protein', 'the product']];
    lanes.forEach(function (L) {
      S.text(L[1], 1530, L[0] - 6, { role: 'display', size: 50, color: 'ink', caps: L[1] !== 'mRNA' });
      S.text(L[2], 1532, L[0] + 38, { role: 'label', size: 28, color: 'soft' });
    });

    /* steps, left */
    function step(yy, verb, note) {
      S.arrow([118, yy - 40], [118, yy + 40], { pen: 'outline', color: 'soft', head: 'solid', headSize: 18 });
      S.text(verb, 148, yy - 12, { role: 'label', size: 30, color: 'ink', baseline: 'middle' });
      S.text(note, 148, yy + 28, { role: 'hand', size: 28, color: 'soft', baseline: 'middle' });
    }
    step(y + hA + gp / 2, 'transcribe', 'T becomes U');
    step(yB + hB + gp / 2, 'translate', 'read in threes');

    /* where reading starts */
    S.text('start here', 110, y + ls * 0.55, { role: 'hand', size: 30, color: 'soft', baseline: 'middle' });
    S.arrow([268, y + ls * 0.55], [xs[0] - 34, y + ls * 0.55], { pen: 'hand', color: 'soft', headSize: 14, lint: false });
    /* the lit pair, named */
    var mb = [codons[0].cx - r, cyC];
    K.callout(S, ['AUG = Met,', 'the start'], [110, cyC - 4], [mb[0] - 4, mb[1]], { color: 'a2', size: 30, lh: 1.3, bend: 0.1, from: [292, cyC - 4] });
  }
});
