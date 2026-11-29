/* I · Cut Paper · page 3 — central dogma: three lanes of cut paper, and one codon piled into one bead.
   Colour = codon: 1st pink, 2nd violet, 3rd lilac, stop indigo. Mustard = the reading frame (read in threes). */
Fable.page({
  id: 'cutpaper-p3', seed: 37,
  meta: { n: 3, title: 'Three letters make one amino acid', sub: 'DNA is copied into mRNA (T becomes U). The mRNA is read three letters at a time.' },
  draw: function (S) {
    var F = Fable, G = F.geo, B = F.bio, D = F.data, C = F.cp, dg = D.dogma;
    var cc = ['a1', 'a2', 'a3', 'ind'];
    var x0 = 440, x1 = 1330, n = dg.coding.length, xs = B.slots(x0, x1, n, 3, 0.95), step = xs.step, rw = 22;
    function cod(i) { return Math.floor(i / 3); }

    /* ---- lane A: DNA, two paper strips twisting, base-pair bits between ------------------------------ */
    var hx0 = x0 - step * 0.75, hx1 = x1 + step * 0.75, cy = 438, A = 92, turns = n / 7.2, ph0 = 1.1;
    function ph(x) { return ph0 + 2 * Math.PI * turns * (x - hx0) / (hx1 - hx0); }
    function ya(x) { return cy - A * Math.sin(ph(x)); }
    function yb(x) { return cy + A * Math.sin(ph(x)); }
    function pieces(yf, front, sign) {
      var out = [], cur = null;
      for (var x = hx0; x <= hx1 + 0.1; x += 3) {
        var f = Math.cos(ph(x)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 3; }).map(function (p) { return G.resample(p, 16); });
    }
    pieces(ya, false, 1).concat(pieces(yb, false, -1)).forEach(function (p, i) { C.strip(S, p, 9, 'a3', { seed: 'hb' + i }); });
    for (var i = 0; i < n; i++) {
      var a = ya(xs[i]), b = yb(xs[i]), t = Math.min(a, b), bt = Math.max(a, b), len = bt - t;
      if (len < rw * 2.2) continue;
      var half = (len - 10) / 2;
      C.rect(S, xs[i] - rw / 2, t + 2, rw, half - 2, cc[cod(i)], { seed: 'ru' + i, jit: 1.5 });
      C.rect(S, xs[i] - rw / 2, cy + 5, rw, half - 2, cc[cod(i)], { seed: 'rl' + i, jit: 1.5 });
    }
    pieces(ya, true, 1).concat(pieces(yb, true, -1)).forEach(function (p, i) { C.strip(S, p, 12, 'ind', { seed: 'hf' + i }); });
    B.letters(S, dg.coding, xs, 300, { role: 'label', size: 36, color: 'ind' });

    /* ---- lane B: mRNA, one strip with a tooth per base ------------------------------------------------ */
    var yT = 622, tl = 82;
    for (i = 0; i < n; i++) C.rect(S, xs[i] - rw / 2, yT, rw, tl, cc[cod(i)], { seed: 'st' + i, jit: 1.5 });
    C.strip(S, [[hx0, yT], [hx1, yT]], 12, 'ind', { seed: 'mb', step: 120 });
    var ly = yT + tl + 40;
    B.letters(S, dg.mrna, xs, ly, { role: 'label', size: 36, color: 'ind' });

    /* ---- reading frame: one mustard bracket per codon, then the bead it makes -------------------------- */
    var cyC = 900, r = 48, beads = [];
    for (var c = 0; c < 4; c++) {
      var ca = xs[c * 3] - step * 0.42, cb = xs[c * 3 + 2] + step * 0.42, by = ly + 30;
      C.strip(S, [[ca, by - 4], [ca, by + 12], [cb, by + 12], [cb, by - 4]], 8, 'a4', { seed: 'br' + c });
      beads.push((ca + cb) / 2);
    }
    for (c = 0; c < 2; c++) C.strip(S, [[beads[c] + r - 4, cyC], [beads[c + 1] - r + 4, cyC]], 10, 'ind', { seed: 'bond' + c });
    beads.forEach(function (bx, k) {
      C.arrow(S, [bx, ly + 50], [bx, cyC - r - 12], 'a4', { w: 7, head: 22, seed: 'ar' + k });
      if (dg.protein[k] === 'Stop') {
        var oct = G.ellipse(bx, cyC, r * 0.86, r * 0.86, 8);
        C.piece(S, oct, 'ind', { seed: 'stop', exact: true });
        S.text('stop', bx, cyC + r + 18, { role: 'label', size: 32, anchor: 'middle', baseline: 'top', color: 'ind' });
      } else {
        C.disc(S, bx, cyC, r, cc[k], { n: 14, seed: 'bead' + k });
        S.text(dg.protein[k], bx, cyC + r + 18, { role: 'label', size: 34, anchor: 'middle', baseline: 'top', color: 'ind' });
      }
    });

    /* ---- lane names and steps ------------------------------------------------------------------------ */
    function name(t, y) { S.text(t, 104, y, { role: 'num', size: 58, baseline: 'middle', color: 'ind' }); }
    name('DNA', cy); name('mRNA', yT + tl / 2); name('protein', cyC);
    S.text('copy: T becomes U', 106, (cy + A + yT) / 2 + 2, { role: 'label', size: 30, baseline: 'middle', color: 'a2' });
    S.text('read in threes', 106, (ly + cyC - r) / 2 + 8, { role: 'label', size: 30, baseline: 'middle', color: 'a2' });

    /* ---- the pile: one codon's three letters become one bead ----------------------------------------- */
    var px = 1470, tile = 92, rr = F.rng(F.hash('tiles'));
    var h3 = C.ctext(S, '3', px, 410, { role: 'num', size: 150, color: 'ind' });
    S.text('letters', h3.r + 18, 400, { role: 'label', size: 32, color: 'ind' });
    dg.codons[0].split('').forEach(function (ch, k) {
      var tx = px + k * (tile - 8), ty = 446 + (k % 2) * 10, rot = (rr() - 0.5) * 10;
      C.rect(S, tx, ty, tile, tile, 'a1', { seed: 'tile' + k, rot: rot, jit: 2 });
      S.text(ch, tx + tile / 2, ty + tile / 2, { role: 'num', size: 62, anchor: 'middle', baseline: 'middle', color: 'ind', on: C.PINK });
    });
    C.arrow(S, [px + 126, 584], [px + 126, 690], 'a4', { w: 10, head: 30, seed: 'pa' });
    C.disc(S, px + 126, 790, 76, 'a1', { n: 14, seed: 'bigbead' });
    S.text(dg.protein[0], px + 126, 790, { role: 'num', size: 62, anchor: 'middle', baseline: 'middle', color: 'ind', on: C.PINK });
    var h1 = C.ctext(S, '1', px + 2, 1000, { role: 'num', size: 150, color: 'ind' });
    S.text('amino acid', h1.r + 18, 990, { role: 'label', size: 32, color: 'ind' });
  }
});
