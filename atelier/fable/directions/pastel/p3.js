/* D · Oil Pastel · page 3 — a big painted helix, its working copy, and the beads it spells */
Fable.page({
  id: 'pastel-p3', seed: 36,
  meta: { n: 3, foot: 'central dogma', title: 'Read three letters, add one bead', swipe: 'one bead', swipeColor: '#F7B58C',
    sub: 'DNA is copied into mRNA. The copy is read in threes; each three adds a bead.',
    clouds: [[1440, 34, 380, 190, 4]] },
  draw: function (S) {
    var F = Fable, G = F.geo, K = F.kit, D = F.data, B = F.bio, P = F.pk, dg = D.dogma, col = S.theme.bases;
    var xs = B.slots(400, 1460, 12, 3, 1.0);

    /* lane 1 — DNA */
    B.letters(S, dg.coding, xs, 276, { role: 'label', size: 36, colors: null, color: 'ink' });
    var hx = P.helix(S, xs, dg.coding, 418, 92, { rung: 28 });

    /* lane 2 — mRNA: one strand, teeth hanging down */
    var yT = 590, tl = 74;
    for (var i = 0; i < 12; i++) S.rect(xs[i] - 14, yT + 4, 28, tl, { r: 14, fill: 'part', fillColor: col[dg.mrna[i]], pen: 'guide', color: 'ink', seed: 'mt' + i, lint: false });
    var bp = G.fn(function (x) { return yT + 5 * Math.sin((x - xs[0]) / 260 * Math.PI); }, xs[0] - 60, xs[11] + 60, 50);
    S.stroke(bp, { pen: 'data', color: 'ink', w: 18, lint: false, seed: 'mb' });
    S.stroke(bp.slice(2, -2).map(function (q) { return [q[0], q[1] - 4]; }), { pen: 'hand', color: 'cream', w: 4, alpha: 0.8, lint: false, seed: 'mbs' });
    B.letters(S, dg.mrna, xs, yT + tl + 40, { role: 'label', size: 36, color: 'ink' });

    /* codons -> beads */
    var cyC = 890, r = 76, beads = [];
    for (var c = 0; c < 4; c++) {
      var a = xs[c * 3] - 26, b = xs[c * 3 + 2] + 26, cx = (a + b) / 2, uy = yT + tl + 74;
      S.stroke([[a, uy], [a + 14, uy + 18], [cx, uy + 24], [b - 14, uy + 18], [b, uy]], { pen: 'hand', color: 'a4', w: 7, lint: false, seed: 'cu' + c });
      S.arrow([cx, uy + 34], [cx, cyC - r - 22], { pen: 'hand', color: 'a4', head: 'solid', headSize: 20, lint: false, seed: 'ca' + c });
      beads.push([cx, cyC]);
    }
    for (var k = 0; k < 2; k++) S.line(beads[k][0] + r + 4, cyC, beads[k + 1][0] - r - 4, cyC, { pen: 'data', color: 'ink', w: 14, lint: false, seed: 'bo' + k });
    dg.protein.forEach(function (name, i) {
      var p = beads[i];
      if (name === 'Stop') {
        S.circle(p[0], p[1], r * 0.8, { pen: 'outline', color: 'faint', dash: [18, 14], lint: false, seed: 'stop' });
        S.text('stop', p[0], p[1], { role: 'label', size: 36, anchor: 'middle', baseline: 'middle', color: 'ink' });
        return;
      }
      P.sphere(S, p[0], p[1], r, { seed: 'bd' + i });
      S.text(name, p[0], p[1] + 2, { role: 'label', size: 40, anchor: 'middle', baseline: 'middle', color: 'ink', on: '#F9CFA8' });
    });

    /* lane names on the right */
    function name(y, t, note) {
      S.text(t, 1590, y - 6, { role: 'display', size: 54, color: 'ink', baseline: 'middle' });
      S.text(note, 1592, y + 42, { role: 'hand', size: 30, color: 'ink', baseline: 'middle' });
    }
    name(418, 'DNA', 'the stored copy'); name(yT + 40, 'mRNA', 'the working copy'); name(cyC, 'protein', 'a chain of beads');

    /* steps on the left */
    function step(y0, y1, t1, t2) {
      S.arrow([300, y0], [300, y1], { pen: 'outline', color: 'a4', head: 'solid', headSize: 26 });
      S.text(t1, 280, (y0 + y1) / 2 - 18, { role: 'label', size: 34, anchor: 'end', baseline: 'middle', color: 'ink' });
      S.text(t2, 280, (y0 + y1) / 2 + 22, { role: 'hand', size: 30, anchor: 'end', baseline: 'middle', color: 'ink' });
    }
    step(450, 600, 'copy', 'T → U');
    step(680, 860, 'read', 'in threes');
  }
});
