/* dogma — "How does DNA spell a protein?" A Fable Press lesson in 8 steps.

   One stage for every step. Three lanes, one under the other, share twelve letter columns at FIXED x:
     DNA    a double helix: two ribbons (back ribbon pale, front ribbon on top), one rung per letter; each rung
            is two bases that meet in the middle
     mRNA   one strand: a backbone with one tooth per base
     protein  shaded beads joined by bonds, one bead under each codon (three letters)
   Lanes appear one at a time and never move. New ink is full strength, old ink fades (ctx.part).
   The right column is the tutor's workbench: it holds only the current step's work (a count, a zoom, the code
   book); the lanes keep everything.

   Base code, the same on every step and lane: A pink (a1), T and U violet (a2), G lilac (a3), C plum. The colour
   is backed by a second cue that needs no colour: each base ends in its own shape, and partners interlock
   (A = point, T/U = notch for it; G = bump, C = cup for it).

   Step 7 is live: the knob picks the base at mRNA letter 9 (third letter of codon 3, UGG). The whole standard
   genetic code (64 codons) lives in this file and is checked when the file loads. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo;
  var D = F.data.dogma;

  /* ------------------------------------------------------------------ the standard genetic code */
  var ORDER = 'UCAG';
  var ONE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
  var THREE = { F: 'Phe', L: 'Leu', S: 'Ser', Y: 'Tyr', '*': 'Stop', C: 'Cys', W: 'Trp', P: 'Pro', H: 'His', Q: 'Gln', R: 'Arg',
    I: 'Ile', M: 'Met', T: 'Thr', N: 'Asn', K: 'Lys', V: 'Val', A: 'Ala', D: 'Asp', E: 'Glu', G: 'Gly' };
  var FULL = { Met: 'methionine', Ala: 'alanine', Trp: 'tryptophan', Cys: 'cysteine', Stop: 'no amino acid' };
  var CODE = {};
  for (var i1 = 0; i1 < 4; i1++) for (var i2 = 0; i2 < 4; i2++) for (var i3 = 0; i3 < 4; i3++)
    CODE[ORDER[i1] + ORDER[i2] + ORDER[i3]] = THREE[ONE[i1 * 16 + i2 * 4 + i3]];
  (function check() {
    function need(ok, what) { if (!ok) throw new Error('dogma: genetic code check failed: ' + what); }
    var keys = Object.keys(CODE), stops = keys.filter(function (k) { return CODE[k] === 'Stop'; }).sort();
    need(keys.length === 64, '64 entries (got ' + keys.length + ')');
    need(stops.join(',') === 'UAA,UAG,UGA', 'exactly 3 stops UAA UAG UGA (got ' + stops.join(' ') + ')');
    need(CODE.AUG === 'Met', 'AUG = Met');
    need(CODE.UGG === 'Trp', 'UGG = Trp');
    need(CODE.UGU === 'Cys' && CODE.UGC === 'Cys', 'UGU = UGC = Cys');
    keys.forEach(function (k) { need(!!CODE[k], 'every codon named (' + k + ')'); });
    Object.keys(D.table).forEach(function (k) { need(CODE[k] === D.table[k], 'shared data agrees on ' + k); });
  })();

  /* the live knob: which base sits at mRNA letter 9. 0 = G (the real gene), then the three changes */
  var KNOB = ['G', 'A', 'U', 'C'];
  var COMP = { A: 'T', T: 'A', G: 'C', C: 'G', U: 'A' };
  var BASE = { A: 'a1', T: 'a2', U: 'a2', G: 'a3', C: 'plum' };
  var TIP = { A: 'point', T: 'notch', U: 'notch', G: 'bump', C: 'cup' };

  /* the gene for a knob value (default: the real one) */
  function gene(k) {
    var b = KNOB[k == null ? 0 : Math.max(0, Math.min(3, Math.round(k)))];
    var mrna = D.mrna.slice(0, 8) + b + D.mrna.slice(9);
    var coding = mrna.replace(/U/g, 'T'), template = coding.split('').map(function (c) { return COMP[c]; }).join('');
    var codons = mrna.match(/.{3}/g), aa = [], stopAt = -1;
    codons.forEach(function (c, i) { aa.push(CODE[c]); if (stopAt < 0 && CODE[c] === 'Stop') stopAt = i; });
    return { b: b, mrna: mrna, coding: coding, template: template, codons: codons, aa: aa, stopAt: stopAt };
  }

  /* ------------------------------------------------------------------ the fixed stage */
  var XS = F.bio.slots(470, 1310, 12, 3, 0.9), ST = XS.step;
  var X0 = XS[0] - ST * 0.75, X1 = XS[11] + ST * 0.75;
  var Y = { code: 338, cy: 450, amp: 74, temp: 566, back: 626, tooth: 54, mlet: 714, brace: 740, codon: 796, bead: 900 };
  var R = 50, WX = 1430, WR = 1816, LIVE = 8;
  var cx = [0, 1, 2, 3].map(function (c) { return XS[c * 3 + 1]; });

  /* helix: the strands cross in the gaps after letters 3 and 9, so every rung is long enough to read */
  var cross1 = (XS[2] + XS[3]) / 2, cross2 = (XS[8] + XS[9]) / 2, HALF = cross2 - cross1;
  function ph(x) { return Math.PI * (x - cross1) / HALF; }
  function yA(x) { return Y.cy + Y.amp * Math.sin(ph(x)); }
  function yB(x) { return Y.cy - Y.amp * Math.sin(ph(x)); }

  /* ------------------------------------------------------------------ drawing helpers */
  function blockSpec(S, c, a) { return F.press.blockSpec(S, c, a); }
  /* a flat riso block of any outline, with an optional misregistered under-plate */
  function inkPoly(S, pts, c, o) {
    o = o || {};
    if (o.under) {
      var m = o.mis || F.press.mis(S);
      S.shape(pts.map(function (p) { return [p[0] + m[0], p[1] + m[1]]; }), { fill: blockSpec(S, o.under, o.alpha), stroke: false, smooth: !!o.smooth, seed: o.seed + 'u' });
    }
    S.shape(pts, { fill: blockSpec(S, c, o.alpha), stroke: false, smooth: !!o.smooth, seed: o.seed });
  }
  /* one base: a bar from the backbone (y0) towards its partner (yMid), ending in its own shape.
     point / bump stick out past the middle; notch / cup are cut in by the same amount, so partners interlock */
  function basePts(x, y0, yMid, w, base, gap) {
    var s = yMid > y0 ? 1 : -1, t = w * 0.42, g = gap == null ? 2.5 : gap, kind = TIP[base], hw = w / 2, pts;
    var yEnd = yMid - s * g;
    if (kind === 'point') pts = [[x - hw, y0], [x + hw, y0], [x + hw, yEnd - s * t / 2], [x, yEnd + s * t / 2], [x - hw, yEnd - s * t / 2]];
    else if (kind === 'notch') pts = [[x - hw, y0], [x + hw, y0], [x + hw, yEnd + s * t / 2], [x, yEnd - s * t / 2 - s * g * 0], [x - hw, yEnd + s * t / 2]];
    else {
      var bump = kind === 'bump' ? 1 : -1, sideY = yEnd - s * bump * t / 2, arc = [];
      for (var i = 0; i <= 10; i++) { var a = Math.PI * i / 10; arc.push([x + hw * Math.cos(a), sideY + s * bump * t * Math.sin(a)]); }
      pts = [[x - hw, y0], [x + hw, y0]].concat(arc);
    }
    if (kind === 'notch') pts[3] = [x, yEnd - s * t / 2];
    return pts;
  }
  function base(S, x, y0, yMid, w, b, seed, o) {
    o = o || {};
    inkPoly(S, basePts(x, y0, yMid, w, b, o.gap), BASE[b], { seed: seed, under: o.under, alpha: o.alpha != null ? o.alpha : (S.theme.kind === 'dark' ? 0.92 : null), mis: o.mis });
  }
  /* a ribbon piece: a band around the centre line, drawn as one flat block */
  function band(S, pts, hw, c, o) {
    var top = pts.map(function (p) { return [p[0], p[1] - hw]; }), bot = pts.map(function (p) { return [p[0], p[1] + hw]; }).reverse();
    inkPoly(S, top.concat(bot), c, o);
  }
  function pieces(yf, front, sign) {
    var out = [], cur = null;
    for (var x = X0; x <= X1 + 0.1; x += 4) {
      var f = Math.cos(ph(x)) * sign > 0;
      if (f === front) { if (!cur) { cur = []; out.push(cur); } cur.push([x, yf(x)]); } else cur = null;
    }
    return out.filter(function (p) { return p.length > 2; });
  }
  /* a shaded bead: under-plate, body, halftone shade growing to the lower right, a paper highlight */
  function bead(S, x, y, r, c, seed) {
    var dark = S.theme.kind === 'dark', m = F.press.mis(S), knock = { fill: { kind: 'flat', color: 'paper', blend: 'normal' }, stroke: false };
    /* knock the bond out under the bead, so a light bead does not show the line through it */
    S.circle(x, y, r + 1, Object.assign({ seed: seed + 'k' }, knock));
    S.circle(x + m[0] * 0.7, y + m[1] * 0.7, r, Object.assign({ seed: seed + 'k2' }, knock));
    S.circle(x + m[0] * 0.7, y + m[1] * 0.7, r, { fill: blockSpec(S, dark ? 'a3' : 'a3', 1), stroke: false, seed: seed + 'u' });
    S.circle(x, y, r, { fill: blockSpec(S, c, 1), stroke: false, seed: seed });
    var circ = G.ellipse(x, y, r - 1, r - 1), bb = G.bbox(circ);
    S.fill({ d: G.poly(circ, true), bb: G.box(bb.x, bb.y, bb.w, bb.h) }, { kind: 'halftone', color: dark ? 'a3' : 'plum', pitch: 7.5, r: 3.9, angle: 22, ramp: { dir: 40, from: -1.5, to: 1.15 }, tex: 'dotV', blend: S.theme.blend || null }, { seed: seed + 'h' });
    S.ellipse(x - r * 0.44, y - r * 0.5, r * 0.2, r * 0.12, { fill: { kind: 'flat', color: dark ? 'pencil' : 'paper', alpha: 0.85, blend: 'normal' }, stroke: false, seed: seed + 'hl' });
  }
  /* best text role on a fill */
  function onInk(S, c) {
    var C = F.color, bg = S.col(c), best = 'paper', bc = 0;
    ['paper', 'pencil', 'ink'].forEach(function (k) { var v = C.contrast(S.col(k), bg); if (v > bc) { bc = v; best = k; } });
    return best;
  }
  /* the stop: an open octagon (a stop sign with nothing inside), hatched rim, no bead */
  function octo(x, y, r) { var p = []; for (var i = 0; i < 8; i++) { var a = Math.PI / 8 + i * Math.PI / 4; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return p; }
  function stopSign(S, x, y, r, seed, ghost) {
    var outer = octo(x, y, r), inner = octo(x, y, r - 10);
    var d = G.poly(outer, true) + G.poly(inner.slice().reverse(), true), bb = G.bbox(outer);
    S.fill({ d: d, bb: G.box(bb.x, bb.y, bb.w, bb.h) }, { kind: 'hatch', color: ghost ? 'pencilSoft' : 'soft', gap: 6, lw: 2.2, angle: -40, jit: 0.8, tex: 'pencil', blend: S.theme.blend || null }, { seed: seed });
    S.shape(outer, { pen: 'printThin', color: ghost ? 'pencilSoft' : 'soft', w: 3, smooth: false, lint: false, seed: seed + 'o' });
    S.shape(inner, { pen: 'printThin', color: ghost ? 'pencilSoft' : 'soft', w: 2, smooth: false, lint: false, seed: seed + 'i' });
  }

  var P = function () { return F.press; };

  /* ------------------------------------------------------------------ the lesson */
  F.lesson({
    id: 'dogma', name: 'Central dogma',
    steps: [
      { id: 'problem', title: 'How does DNA spell a protein?', how: 'DNA is a twisted ladder of letters. A protein is a chain of beads.', draw: draw },
      { id: 'pairs', title: 'A pairs T, G pairs C', how: 'Each rung is two letters that fit together. Check any rung.', draw: draw },
      { id: 'copy', title: 'Copy it: T becomes U', how: 'The top row is copied letter for letter into one strand; T becomes U.', draw: draw },
      { id: 'threes', title: 'Read the copy in threes', how: 'Twelve letters, cut into groups of three from the first letter.', draw: draw },
      { id: 'lookup', title: 'Each three names one bead', how: 'Find each three-letter word in the code book.', draw: draw },
      { id: 'chain', title: 'Beads join; a stop lets go', how: 'Each bead links to the one before. The stop word adds no bead.', draw: draw },
      { id: 'change', title: 'Change one letter. What happens?', how: 'Drag the knob: it sets letter 9 of the copy (G, A, U or C).', draw: draw,
        live: { name: 'b', min: 0, max: 3, step: 1, value: 0, label: 'letter 9: 0 G · 1 A · 2 U · 3 C' } },
      { id: 'rule', title: 'Copy, read in threes, link', how: 'The whole path from DNA to protein, in one sentence.', draw: draw }
    ]
  });

  function draw(S, ctx) {
    var K = F.press, step = ctx.step, g = gene(step === 7 ? ctx.v : 0);
    var dark = S.theme.kind === 'dark';
    /* how strongly old ink shows: lanes come back up on the last step, where the whole path is the point */
    var lane = { dim: step === 8 ? 0.7 : dark ? 0.48 : 0.4 }, text = { dim: step === 8 ? 0.7 : dark ? 0.6 : 0.5 };
    function hot(from) { return { keep: step === 7 || step === 8 || step === from + 1, dim: lane.dim }; }
    var live = function (o) { return Object.assign({}, o, step === 7 ? { keep: true } : {}); };
    var last = g.stopAt < 0 ? 3 : g.stopAt;          /* the codon where reading ends */

    /* ============ lane names (print) ============ */
    ctx.part(1, function () { K.title(S, 'DNA', 104, Y.cy + 24, { size: 72 }); }, step === 2 ? { keep: true } : lane);
    ctx.part(3, function () { K.title(S, 'mRNA', 104, Y.back + 64, { size: 72, caps: false }); }, lane);
    ctx.part(6, function () { K.title(S, 'protein', 104, Y.bead + 24, { size: 72, caps: false }); }, lane);

    /* ============ 1 · the double helix (back ribbon, rungs, front ribbon, letters) ============ */
    ctx.part(1, function () {
      pieces(yA, false, 1).concat(pieces(yB, false, -1)).forEach(function (p, i) { band(S, p, 7, 'a3', { seed: 'hb' + i, alpha: dark ? 0.6 : null }); });
    }, Object.assign({ seed: 'hback' }, step === 2 ? { keep: true } : lane));
    ctx.part(1, function () {
      for (var i = 0; i < 12; i++) {
        if (i === LIVE) continue;
        var x = XS[i], a = yA(x), b = yB(x), top = Math.min(a, b) + 6, bot = Math.max(a, b) - 6;
        base(S, x, top, Y.cy, 22, g.coding[i], 'ru' + i);
        base(S, x, bot, Y.cy, 22, g.template[i], 'rl' + i);
      }
    }, Object.assign({ seed: 'hrungs' }, step === 2 ? { keep: true } : lane));
    ctx.part(1, function () {
      var x = XS[LIVE], a = yA(x), b = yB(x);
      base(S, x, Math.min(a, b) + 6, Y.cy, 22, g.coding[LIVE], 'ru' + LIVE);
      base(S, x, Math.max(a, b) - 6, Y.cy, 22, g.template[LIVE], 'rl' + LIVE);
    }, live(Object.assign({ seed: 'hrung9' }, step === 2 ? { keep: true } : lane)));
    ctx.part(1, function () {
      pieces(yA, true, 1).concat(pieces(yB, true, -1)).forEach(function (p, i) { band(S, p, 9, 'a2', { seed: 'hf' + i, under: 'a1', mis: [5, 4], alpha: dark ? 1 : null }); });
    }, Object.assign({ seed: 'hfront' }, step === 2 ? { keep: true } : lane));
    ctx.part(1, function () {
      for (var i = 0; i < 12; i++) if (!(i === LIVE && step === 7)) S.text(g.coding[i], XS[i], Y.code, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: 'ink' });
    }, Object.assign({ seed: 'hletters' }, step === 2 || step === 3 ? { keep: true } : lane));

    /* 1 · the goal, as a ghost: three dashed beads where the protein will go (gone once real beads come) */
    ctx.part(1, function () {
      if (step >= 6 || step === 2) return;
      [0, 1, 2].forEach(function (c) {
        if (c) S.line(cx[c - 1] + R + 4, Y.bead, cx[c] - R - 4, Y.bead, { pen: 'pencil', color: 'pencilSoft', dash: [10, 8], lint: false, seed: 'gb' + c });
        S.circle(cx[c], Y.bead, R, { pen: 'pencil', color: 'pencilSoft', dash: [10, 8], lint: false, seed: 'gc' + c });
      });
    }, { seed: 'ghost', dim: 0.5 });

    /* 1 · workbench: four kinds of letter, and two words */
    ctx.part(1, function () {
      if (step !== 1) return;
      K.num(S, '4', WX + 10, 520, { size: 230, color: 'a2' });
      K.note(S, ['kinds of letter', '(called bases)'], WX + 150, 410, { size: 32 });
      ['A', 'T', 'G', 'C'].forEach(function (b, j) {
        var x = WX + 40 + j * 96;
        base(S, x, 584, 664, 34, b, 'k1' + b, { gap: 0 });
        S.text(b, x, 706, { role: 'mono', size: 40, anchor: 'middle', baseline: 'middle', color: 'ink' });
      });
      K.gloss(S, 'base', 'one letter', WX, 790, { size: 32 });
      K.gloss(S, 'strand', 'one long', WX, 846, { size: 32 });
      K.note(S, 'chain of bases', WX + 150, 886, { size: 32, color: 'pencilSoft' });
      K.arrow(S, [WX - 12, 770], [XS[11] + 18, Y.cy - 30], { bend: -0.12, headSize: 14, seed: 'gl1' });
      K.arrow(S, [WX - 12, 830], [X1 - 12, Math.max(yA(X1 - 12), yB(X1 - 12)) + 16], { bend: 0.15, headSize: 14, seed: 'gl2' });
    });
    /* 1 · the problem, in the empty lower half (only on step 1) */
    ctx.part(1, function () {
      if (step !== 1) return;
      [0, 1, 2].forEach(function (c) { S.text('?', cx[c], Y.bead + 2, { role: 'hand', size: 48, anchor: 'middle', baseline: 'middle', color: 'pencil' }); });
      K.note(S, ['12 letters on top.', 'How do they say', 'which beads to make?'], 760, 650, { size: 46, lh: 1.15 });
      K.arrow(S, [700, 600], [cx[1] + 10, Y.bead - R - 14], { bend: 0.22, headSize: 20, seed: 'q1', w: 3.4 });
      K.note(S, ['a protein:', 'a chain of', 'beads'], 104, 860, { size: 32, color: 'pencilSoft', lh: 1.1 });
      K.arrow(S, [300, 900], [cx[0] - R - 14, Y.bead], { bend: 0, headSize: 14, seed: 'q2', color: 'pencilSoft' });
    });

    /* ============ 2 · the partner letters, and a zoom on two rungs ============ */
    ctx.part(2, function () {
      for (var i = 0; i < 12; i++) if (!(i === LIVE && step === 7)) S.text(g.template[i], XS[i], Y.temp, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: 'ink' });
    }, Object.assign({ seed: 'tletters' }, lane));
    ctx.part(2, function () {
      if (step !== 2) return;
      [0, 2].forEach(function (i, j) {
        K.loop(S, G.box(XS[i] - 20, Y.code - 24, 40, Y.temp - Y.code + 48), { pad: 4, color: 'a1t' });
        K.circled(S, j ? 'b' : 'a', XS[i], Y.code - 50, { r: 15, size: 28, color: 'a1t' });
      });
      var zx = [600, 840], z0 = 640, z1 = 920, zm = (z0 + z1) / 2;
      [['A', 'T'], ['G', 'C']].forEach(function (pr, j) {
        var x = zx[j];
        S.shape([[x - 70, z0 - 14], [x + 70, z0 - 14], [x + 70, z0 - 2], [x - 70, z0 - 2]], { fill: blockSpec(S, 'a2'), stroke: false, smooth: false, seed: 'zt' + j });
        S.shape([[x - 70, z1 + 2], [x + 70, z1 + 2], [x + 70, z1 + 14], [x - 70, z1 + 14]], { fill: blockSpec(S, 'a3'), stroke: false, smooth: false, seed: 'zb' + j });
        base(S, x, z0, zm, 64, pr[0], 'zu' + j, { gap: 3 });
        base(S, x, z1, zm, 64, pr[1], 'zl' + j, { gap: 3 });
        S.text(pr[0], x - 60, z0 + 64, { role: 'mono', size: 48, anchor: 'end', baseline: 'middle', color: 'ink' });
        S.text(pr[1], x - 60, z1 - 64, { role: 'mono', size: 48, anchor: 'end', baseline: 'middle', color: 'ink' });
        K.circled(S, j ? 'b' : 'a', x + 98, z0 + 8, { r: 17, size: 28, color: 'a1t' });
      });
      K.note(S, ['zoom on', 'two rungs'], 104, 690, { size: 32, color: 'pencilSoft' });
      K.note(S, ['a point fits a notch:', 'A with T'], 970, 680, { size: 34 });
      K.note(S, ['a bump fits a cup:', 'G with C'], 970, 800, { size: 34 });
      K.note(S, 'backbone', 980, 920, { size: 30, color: 'pencilSoft' });
      K.arrow(S, [975, 910], [zx[1] + 80, z1 + 10], { bend: 0.1, headSize: 13, seed: 'bb', color: 'pencilSoft' });
    });
    ctx.part(2, function () {
      if (step !== 2) return;
      K.label(S, 'the rule', WX, 360, { color: 'soft' });
      K.num(S, 'A–T', WX, 500, { size: 130, color: 'ink', under: 'a1' });
      K.num(S, 'G–C', WX, 650, { size: 130, color: 'ink', under: 'a3' });
      K.note(S, ['Check any rung: top', 'and bottom letter', 'always obey it.'], WX, 740, { size: 32 });
      K.note(S, ['12 rungs, 12 pairs,', 'never A–G, never T–C'], WX, 870, { size: 30, color: 'pencilSoft' });
    });

    /* ============ 3 · the copy (mRNA) ============ */
    var wav = function (x) { return Y.back + 4 * Math.sin((x - X0) / (X1 - X0) * Math.PI * 3); };
    ctx.part(3, function () {
      for (var i = 0; i < 12; i++) if (i !== LIVE) base(S, XS[i], wav(XS[i]) + 4, wav(XS[i]) + Y.tooth, 22, g.mrna[i], 'mt' + i, { gap: 0 });
    }, Object.assign({ seed: 'mteeth' }, hot(3)));
    ctx.part(3, function () {
      base(S, XS[LIVE], wav(XS[LIVE]) + 4, wav(XS[LIVE]) + Y.tooth, 22, g.mrna[LIVE], 'mt' + LIVE, { gap: 0 });
    }, live(Object.assign({ seed: 'mtooth9' }, hot(3))));
    ctx.part(3, function () {
      band(S, G.fn(wav, X0, X1, 80), 7, 'a2', { seed: 'mb', under: 'a1', mis: [5, 4], alpha: dark ? 1 : null });
    }, Object.assign({ seed: 'mback' }, hot(3)));
    ctx.part(3, function () {
      for (var i = 0; i < 12; i++) if (!(i === LIVE && step === 7)) S.text(g.mrna[i], XS[i], Y.mlet, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: 'ink', alpha: Math.floor(i / 3) > last ? 0.35 : null });
    }, Object.assign({ seed: 'mletters' }, hot(3)));
    ctx.part(3, function () {
      K.circled(S, 1, 128, 574);
      K.note(S, 'copy', 166, 586, { size: 34 });
      K.note(S, '= a working copy', 104, 742, { size: 30 });
    }, Object.assign({ seed: 'm1' }, text));
    /* 3 · one pencil mark per T/U column, counted 1, 2, 3 */
    ctx.part(3, function () {
      var n = 0;
      for (var i = 0; i < 12; i++) {
        if (D.coding[i] !== 'T') continue;
        n++;
        K.loop(S, G.box(XS[i] - 14, Y.code - 20, 28, 40), { pad: 5, color: 'a1t' });
        K.loop(S, G.box(XS[i] - 14, Y.mlet - 20, 28, 40), { pad: 5, color: 'a1t' });
        K.circled(S, n, XS[i] + 33, Y.mlet - 34, { r: 15, size: 28, color: 'a1t' });
      }
    }, Object.assign({ seed: 'tu' }, text));
    ctx.part(3, function () {
      if (step !== 3) return;
      K.num(S, '3', WX + 6, 560, { size: 230, color: 'a1' });
      K.note(S, ['letters change:', 'T → U'], WX + 140, 440, { size: 34 });
      K.note(S, ['The other 9 are', 'copied as they are.'], WX, 640, { size: 32 });
      K.note(S, ['How: the copy is built', 'by pairing on the lower', 'row (A–U, G–C), so it', 'spells the upper row.'], WX, 762, { size: 30, color: 'pencilSoft' });
    });

    /* ============ 4 · read in threes ============ */
    ctx.part(4, function () {
      for (var c = 0; c < 4; c++) {
        var a = XS[c * 3] - ST * 0.36, b = XS[c * 3 + 2] + ST * 0.36;
        F.kit.brace(S, [a, Y.brace], [b, Y.brace], { depth: 20, side: 1, pen: 'pencil', color: 'pencil' });
      }
    }, Object.assign({ seed: 'braces' }, hot(4)));
    ctx.part(4, function () {
      for (var c = 0; c < 4; c++) if (c !== 2) S.text(g.codons[c], cx[c], Y.codon, { role: 'hand', size: 36, anchor: 'middle', baseline: 'middle', color: c > last ? 'pencilSoft' : 'pencil', tex: 'lead', alpha: c > last ? 0.4 : null });
    }, Object.assign({ seed: 'codons' }, hot(4)));
    ctx.part(4, function () {
      S.text(g.codons[2], cx[2], Y.codon, { role: 'hand', size: 36, anchor: 'middle', baseline: 'middle', color: 'pencil', tex: 'lead' });
    }, live(Object.assign({ seed: 'codon3' }, hot(4))));
    ctx.part(4, function () {
      K.circled(S, 2, 128, Y.codon - 6);
      K.gloss(S, 'codon', '3 letters', 166, Y.codon + 6, { size: 30 });
    }, Object.assign({ seed: 'c2' }, text));
    ctx.part(4, function () {
      if (step !== 4) return;
      K.frac(S, '12 letters', '3 per codon', WX, 450, { size: 36 });
      K.note(S, '=', WX + 236, 464, { size: 48 });
      K.num(S, '4', WX + 284, 530, { size: 200, color: 'a2' });
      K.note(S, 'codons', WX + 270, 590, { size: 34 });
      K.note(S, ['Start at the first', 'letter. Never skip,', 'never overlap.'], WX, 720, { size: 32 });
      K.note(S, ['Each codon will name', 'one bead.'], WX, 860, { size: 30, color: 'pencilSoft' });
    });

    /* ============ 6 · the chain (painted before the names, which sit on the beads) ============ */
    ctx.part(6, function () {
      for (var c = 0; c < 3; c++) {
        if (c >= last) continue;
        if (c > 0) S.line(cx[c - 1] + R - 4, Y.bead, cx[c] - R + 4, Y.bead, { pen: 'print', color: 'a2', w: 12, lint: false, seed: 'bond' + c });
        bead(S, cx[c], Y.bead, R, g.aa[c] === 'Cys' ? 'a1' : 'a2', 'bead' + c);
      }
      /* free end: a short stub after the last bead, then nothing */
      var e = cx[last - 1] + R;
      S.line(e - 2, Y.bead, e + 34, Y.bead, { pen: 'print', color: 'a2', w: 12, lint: false, seed: 'stub' });
      stopSign(S, cx[last], Y.bead, R, 'stop');
    }, Object.assign({ seed: 'chain' }, hot(6)));

    /* ============ 5 · look up: a name under each codon, the code book ============ */
    ctx.part(5, function () {
      for (var c = 0; c < 4; c++) {
        var name = g.aa[c], onBead = step >= 6 && c < last, fill = name === 'Cys' ? 'a1' : 'a2';
        var str = c > last ? 'never read' : (name === 'Stop' ? 'stop' : name);
        var col = c > last ? 'pencilSoft' : onBead ? onInk(S, fill) : (c === last ? 'soft' : 'ink');
        S.text(str, cx[c], Y.bead + 2, { role: c > last ? 'hand' : 'body', size: c > last || c === last ? 30 : 36, anchor: 'middle', baseline: 'middle', color: col, on: onBead ? S.col(fill) : null, tex: c > last ? 'lead' : null });
      }
    }, Object.assign({ seed: 'names' }, hot(6), step >= 5 ? { keep: true } : {}));
    ctx.part(5, function () {
      if (step !== 5) return;
      K.circled(S, 3, WX + 22, 336);
      K.note(S, 'look up', WX + 58, 348, { size: 34 });
      /* the whole code book as a grid: 16 rows (first + third letter) x 4 columns (second letter) */
      var gx = WX + 6, gy = 392, cw = 34, ch = 12, used = D.codons;
      for (var a = 0; a < 4; a++) for (var b = 0; b < 4; b++) for (var c = 0; c < 4; c++) {
        var cd = ORDER[a] + ORDER[b] + ORDER[c], x = gx + b * (cw + 4), y = gy + (a * 4 + c) * (ch + 3) + a * 5;
        if (used.indexOf(cd) >= 0) K.block(S, x - 2, y - 2, cw + 4, ch + 4, { color: 'a2', off: true, alpha: 1, seed: 'gk' + cd });
        else S.rect(x, y, cw, ch, { sharp: true, cross: 0, pen: 'construct', w: 1.6, lint: false, seed: 'gk' + cd });
      }
      K.note(S, ['the code book:', '64 words', '(one box each).', 'We need 4.'], gx + 168, 430, { size: 32 });
      var rows = ['UAA', 'UGG', 'AUG', 'GCC'], y0 = 690, lh = 70, hit = 0;
      rows.forEach(function (cd, k) {
        var y = y0 + k * lh, aa = CODE[cd];
        S.text(cd, WX, y, { role: 'mono', size: 34, color: 'ink' });
        S.line(WX + 94, y - 11, WX + 126, y - 11, { pen: 'printThin', color: 'a2', w: 4, lint: false, seed: 'cb' + k });
        K.say(S, aa === 'Stop' ? 'stop' : aa, WX + 140, y, { size: 34, color: aa === 'Stop' ? 'soft' : 'ink' });
        if (aa !== 'Stop') S.text(FULL[aa], WX + 236, y, { role: 'hand', size: 30, color: 'pencilSoft', tex: 'lead' });
        if (cd === 'UGG') hit = y;
      });
      /* the worked finger path: codon 3 -> its row -> its name */
      var cb = S.measure('UGG', { role: 'hand', size: 36 });
      K.loop(S, G.box(cx[2] - cb.w / 2, Y.codon - 20, cb.w, 40), { pad: 6 });
      K.loop(S, G.box(WX, hit - 28, 88, 36), { pad: 6 });
      K.arrow(S, [cx[2] + cb.w / 2 + 16, Y.codon - 8], [WX - 18, hit - 12], { bend: 0.04, seed: 'f1', w: 3 });
      K.arrow(S, [WX - 16, hit + 10], [cx[2] + 48, Y.bead - 14], { bend: -0.1, seed: 'f2', w: 3 });
      K.gloss(S, 'amino acid', 'one bead', 560, 862 - 2, { size: 30 });
    });

    /* ============ 6 · chain and stop: the tutor's words ============ */
    ctx.part(6, function () {
      if (step !== 6) return;
      K.note(S, 'bond', (cx[0] + cx[1]) / 2, Y.bead - 22, { size: 30, anchor: 'middle' });
      K.note(S, 'free end', cx[2] + R + 72, Y.bead - 40, { size: 30, anchor: 'middle' });
      K.num(S, '3', WX + 6, 560, { size: 230, color: 'a2' });
      K.note(S, ['beads, linked:', 'one protein'], WX + 140, 440, { size: 34 });
      K.note(S, ['UAA names no bead.', 'Reading stops here', 'and the chain is', 'let go.'], WX, 650, { size: 32 });
      K.arrow(S, [WX - 12, 760], [cx[3] + R + 14, Y.bead - 16], { bend: 0.2, seed: 's1', w: 3 });
    });

    /* ============ 7 · live: one letter changed ============ */
    ctx.part(7, function () {
      if (step !== 7) return;
      var b = g.b, x = XS[LIVE];
      /* the changed column: its three letters at full strength, ringed */
      S.text(g.coding[LIVE], x, Y.code, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: 'ink' });
      S.text(g.template[LIVE], x, Y.temp, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: 'ink' });
      S.text(g.mrna[LIVE], x, Y.mlet, { role: 'mono', size: 38, anchor: 'middle', baseline: 'middle', color: 'ink' });
      K.loop(S, G.box(x - 20, Y.code - 22, 40, Y.mlet - Y.code + 44), { pad: 8, color: 'a1t' });
      K.note(S, 'letter 9', x, Y.code - 46, { size: 30, color: 'a1t', anchor: 'middle' });
      var big = K.num(S, b, WX + 20, 520, { size: 210, color: 'ink', under: BASE[b] });
      K.note(S, ['letter 9', 'of the copy:', 'try G, A, U, C'], WX + 150, 400, { size: 32 });
      var rows = ['UGU', 'UGC', 'UGA', 'UGG'], y0 = 600, lh = 62;
      rows.forEach(function (cd, k) {
        var y = y0 + k * lh, on = cd === g.codons[2], aa = CODE[cd];
        if (on) K.swoosh(S, G.box(WX, y - 26, 200, 28), { seed: 'live' + k, color: 'cr2', strokes: 2, gapY: 5 });
        S.text(cd, WX, y, { role: 'mono', size: 34, color: on ? 'ink' : 'soft' });
        K.say(S, aa === 'Stop' ? 'stop' : aa, WX + 120, y, { size: 34, color: on ? 'ink' : 'soft' });
      });
      var nb = g.stopAt < 0 ? 3 : g.stopAt;
      var msg = { G: ['The real gene:', 'UGG → Trp, 3 beads.'],
        A: ['One letter changed:', 'UGA is a stop, so the', 'protein ends at ' + nb + ' beads.'],
        U: ['UGU → Cys: one bead', 'swapped, still ' + nb + '.'],
        C: ['UGC → Cys too: two', 'words, the same bead.'] }[b];
      K.note(S, msg, WX, 860, { size: 32, color: b === 'A' ? 'a1t' : 'pencil' });
      return big;
    });

    /* ============ 8 · the rule and a check ============ */
    ctx.part(8, function () {
      if (step !== 8) return;
      K.circled(S, 3, 400, Y.bead);
      var lines = [[1, 'DNA is copied to'], [0, 'mRNA;'], [2, 'mRNA is read three'], [0, 'letters at a time;'], [3, 'each three name one'], [0, 'amino acid.']];
      lines.forEach(function (l, k) {
        var y = 372 + k * 50 + (l[0] > 1 ? (l[0] - 1) * 18 : 0) + (l[0] === 0 && k > 1 ? (k > 3 ? 36 : 18) : 0);
        if (l[0]) K.circled(S, l[0], WX + 18, y - 12, { r: 20, size: 28 });
        K.say(S, l[1], WX + 50, y, { size: 34 });
      });
      K.label(S, 'check', WX, 720, { color: 'soft' });
      K.note(S, ['Which codon would you', 'change to make the', 'protein one bead', 'longer?'], WX, 772, { size: 32 });
    });
  }
})();
