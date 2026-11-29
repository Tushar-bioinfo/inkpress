/* C · 4B Sketchbook · page 3 — the central dogma drawn down the page: each codon sits on the same row as
   the amino acid it makes. Pink = the letter that changes (T becomes U). Lavender = one codon, one bead. */
Fable.page({
  id: 'sketch-p3', seed: 37,
  meta: { n: 3, title: 'Three letters make one amino acid', titleSize: 68, sub: 'DNA is copied into mRNA, where T becomes U. Then mRNA is read three letters at a time.' },
  draw: function (S) {
    var F = Fable, G = F.geo, B = F.bio, D = F.data, SK = F.sk, dg = D.dogma, n = dg.coding.length;
    var ys = B.slots(382, 962, n, 3, 0.75), st = ys.step, COMP = { A: 'T', T: 'A', G: 'C', C: 'G' };
    var X = { cod: 262, hx: 430, tpl: 598, rna: 800, rl: 884, bead: 1330, name: 1412 };

    /* column heads and the two steps between them, on one shared line */
    S.text('DNA', X.hx, 300, { role: 'label', size: 40, anchor: 'middle' });
    S.text('mRNA', X.rna + 40, 300, { role: 'label', size: 40, anchor: 'middle' });
    S.text('protein', X.bead, 300, { role: 'label', size: 40, anchor: 'middle' });
    SK.step(S, 1, 648, 288, { r: 24, size: 30 });
    S.text('copy', 680, 300, { role: 'hand', size: 32, color: 'ink' });
    SK.step(S, 2, 956, 288, { r: 24, size: 30 });
    S.text('read in threes', 988, 300, { role: 'hand', size: 32, color: 'ink' });
    SK.guide(S, 170, 334, 1850, 334, 0, { seed: 'hd', lint: false });

    /* ---- DNA: a pencil double helix standing up ---- */
    var y0 = ys[0] - st * 0.85, y1 = ys[n - 1] + st * 0.85, A = 94, turns = 1.55, ph0 = 0.9;
    function ph(y) { return ph0 + 2 * Math.PI * turns * (y - y0) / (y1 - y0); }
    /* turn the helix so no T base sits at a crossing (its rung would vanish) */
    (function () {
      var best = -1, pick = ph0;
      for (var q = 0; q < 64; q++) {
        ph0 = q * Math.PI / 32; var worst = 1;
        for (var j = 0; j < n; j++) if (dg.coding[j] === 'T') worst = Math.min(worst, Math.abs(Math.sin(ph(ys[j]))));
        if (worst > best) { best = worst; pick = ph0; }
      }
      ph0 = pick;
    })();
    function xa(y) { return X.hx + A * Math.sin(ph(y)); }
    function xb(y) { return X.hx - A * Math.sin(ph(y)); }
    function pieces(xf, front, sign) {
      var out = [], cur = null;
      for (var y = y0; y <= y1 + 0.1; y += 4) {
        var f = Math.cos(ph(y)) * sign > 0;
        if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([xf(y), y]); } else cur = null;
      }
      return out.filter(function (p) { return p.length > 2; });
    }
    SK.guide(S, X.hx, y0, X.hx, y1, 30, { seed: 'hxg', lint: false });
    pieces(xa, false, 1).concat(pieces(xb, false, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', color: 'soft', w: 4.2, lint: false, seed: 'hb' + i, anchor: false }); });
    for (var i = 0; i < n; i++) {
      var y = ys[i], a = xa(y), b = xb(y), l = Math.min(a, b), r = Math.max(a, b);
      if (r - l < 26) continue;
      if (dg.coding[i] === 'T') S.line(l + 4, y, X.hx - 3, y, { pen: Object.assign({}, S.theme.pens.wax, { w: 7, taper: 0.4 }), color: 'a1', lint: false, seed: 'rlc' + i });
      S.line(l + 4, y, X.hx - 3, y, { pen: 'hand', w: 4.2, lint: false, seed: 'rl' + i });
      S.line(X.hx + 3, y, r - 4, y, { pen: 'hand', w: 4.2, color: 'soft', lint: false, seed: 'rr' + i });
    }
    pieces(xa, true, 1).concat(pieces(xb, true, -1)).forEach(function (p, i) { S.stroke(p, { pen: 'data', w: 6.4, lint: false, seed: 'hf' + i, anchor: false }); });
    dg.coding.split('').forEach(function (c, i) {
      S.text(c, X.cod, ys[i], { role: 'label', size: 34, anchor: 'middle', baseline: 'middle', color: c === 'T' ? 'a1t' : 'ink' });
      S.text(COMP[c], X.tpl, ys[i], { role: 'label', size: 30, anchor: 'middle', baseline: 'middle', color: 'softt' });
    });

    /* ---- 1 · copy: arrow from DNA to mRNA, with the one change ---- */
    var gx = (X.tpl + X.rna) / 2 + 2;
    SK.arrow(S, [gx - 50, ys[4]], [gx + 52, ys[4]], { color: 'ink', bend: -0.12, headSize: 16, w: 3.2 });
    S.text([{ t: 'T', color: 'a1t' }, { t: ' → ', color: 'softt' }, { t: 'U', color: 'a1t' }], gx, ys[6] + 6, { role: 'label', size: 38, anchor: 'middle', baseline: 'middle' });
    S.textBlock(['the only', 'change'], gx, ys[7] + 30, { role: 'hand', size: 28, color: 'softt', anchor: 'middle', lh: 1.2 });

    /* ---- mRNA: one strand, a tooth per letter ---- */
    S.stroke(G.fn(function (y) { return X.rna + 4 * Math.sin((y - y0) / 60); }, y0, y1, 50).map(function (p) { return [p[1], p[0]]; }), { pen: 'data', w: 5.4, lint: false, seed: 'rb', anchor: false });
    dg.mrna.split('').forEach(function (c, i) {
      var tb = G.box(X.rna + 6, ys[i] - 8, 44, 16);
      if (c === 'U') SK.crayonRect(S, tb, 'a1', { seed: 'tu' + i, gap: 4, w: 4, angle: -10, under: 0.25 });
      S.rect(tb.x, tb.y, tb.w, tb.h, { r: 7, pen: 'hand', w: 2.2, lint: false, seed: 'tt' + i });
      S.text(c, X.rl, ys[i], { role: 'label', size: 36, anchor: 'middle', baseline: 'middle', color: c === 'U' ? 'a1t' : 'ink' });
    });

    /* ---- 2 · read in threes: a lavender loop round each codon, an arrow to its bead ---- */
    var R = 50;
    for (var c = 0; c < n / 3; c++) {
      var cy = ys[c * 3 + 1], ry = (ys[c * 3 + 2] - ys[c * 3]) / 2 + 30, pts = [], rnd = SK.rng('lp' + c);
      for (var k = 0; k <= 34; k++) { var t = -1.9 + (2 * Math.PI + 0.5) * k / 34; pts.push([X.rl + 36 * Math.cos(t) * (1 + 0.04 * rnd()), cy + ry * Math.sin(t)]); }
      S.stroke(pts, { pen: Object.assign({}, S.theme.pens.wax, { w: 6, taper: 0.7, taperLen: 40 }), color: 'a2', lint: false, seed: 'loop' + c, anchor: false });
      var stop = dg.protein[c] === 'Stop';
      SK.arrow(S, [X.rl + 52, cy], [X.bead - R - 22, cy], { color: stop ? 'soft' : 'a2t', bend: 0.04, headSize: 16, w: 3, dash: stop ? [12, 9] : null });
      S.text(dg.codons[c], (X.rl + X.bead - R) / 2 + 10, cy - 26, { role: 'hand', size: 30, color: stop ? 'softt' : 'a2t', anchor: 'middle' });
      if (!stop) {
        /* a bead: lavender crayon ball, graphite shade on the lower right, a pencil rim */
        SK.crayonCircle(S, X.bead, cy, R, 'a2', { seed: 'bd' + c, gap: 6, angle: -30 });
        for (var sh = 0; sh < 4; sh++) S.stroke(G.arc(X.bead, cy, R - 5 - sh * 5, -0.1 + sh * 0.22, 1.75 - sh * 0.2, 12), { pen: Object.assign({}, S.theme.pens.lead, { w: 2.4, alpha: 0.75 }), lint: false, seed: 'bs' + c + sh });
        S.circle(X.bead, cy, R, { pen: 'outline', lint: false, seed: 'br' + c });
        S.stroke(G.arc(X.bead, cy, R * 0.66, 3.4, 4.5, 10), { pen: 'accent', color: '#F7F2E6', w: 9, blend: 'normal', lint: false, seed: 'hl' + c });
        S.text(dg.protein[c], X.name, cy, { role: 'label', size: 38, baseline: 'middle', color: 'ink' });
        if (c < 2) S.line(X.bead, cy + R + 2, X.bead, ys[c * 3 + 4] - R - 2, { pen: 'data', w: 9, lint: false, seed: 'bond' + c });
      } else {
        S.circle(X.bead, cy, R * 0.86, { pen: 'hand', color: 'ink', w: 3, dash: [12, 10], lint: false, seed: 'stop' });
        S.text('Stop', X.name, cy, { role: 'label', size: 38, baseline: 'middle', color: 'ink' });
      }
    }

    /* ---- margin: two notes that point at ink, and the counting written out ---- */
    var mx = 1572;
    var met = S.text('the start', mx, ys[1] + 10, { role: 'hand', size: 30, color: 'a2t', baseline: 'middle' });
    SK.arrow(S, [met.x - 10, met.cy], [X.name + 82, ys[1]], { color: 'a2t', bend: 0.0, headSize: 13 });
    SK.star(S, met.r + 28, met.cy - 2, 14, 'a2');
    var ay = ys[5] + 6;
    S.text('12 letters', mx, ay, { role: 'hand', size: 32, color: 'ink' });
    S.text('÷ 3 per codon', mx, ay + 44, { role: 'hand', size: 32, color: 'a2t' });
    S.line(mx - 8, ay + 64, mx + 222, ay + 62, { pen: 'hand', w: 2.6, lint: false, seed: 'dv' });
    S.text('= 4 codons', mx, ay + 108, { role: 'hand', size: 32, color: 'ink' });
    S.text('= 3 beads + stop', mx, ay + 152, { role: 'hand', size: 32, color: 'softt' });
    var cs = ys[10], sn = S.textBlock(['no amino acid:', 'the chain lets go'], mx, cs - 2, { role: 'hand', size: 30, color: 'softt', lh: 1.25 });
    SK.arrow(S, [sn.x - 10, sn.y + 16], [X.name + 92, cs - 4], { color: 'soft', bend: 0.15, headSize: 13 });
    SK.bang(S, sn.r + 24, sn.cy - 2, 44, 'a1');
  }
});
