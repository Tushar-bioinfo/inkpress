/* dogma — From DNA to protein. A narrated beat film (FILM.md). Look: riso first; renders unchanged in lab.
   Kit only: var L = Fable.look inside each draw; L.* calls, role names, base colours from the theme (via Fable.bio.colors).
   Every letter, codon, name and count is computed from DATA.dogma and the 64-entry genetic code below. */
(function () {
  /* ---------------------------------------------------------------- DATA (inlined from the studio's content/data.js
     by kit/tools/sync-examples.mjs: the code that computes the numbers, so nothing is typed in) */
  var DATA = (function () {
    var D = {};
    /* 3. Central dogma: DNA -> mRNA -> protein, read three letters at a time. */
    (function () {
      var coding = 'ATGGCCTGGTAA';
      var comp = { A: 'T', T: 'A', G: 'C', C: 'G' };
      var table = { AUG: 'Met', GCC: 'Ala', UGG: 'Trp', UAA: 'Stop' };
      var template = coding.split('').map(function (c) { return comp[c]; }).join('');
      var mrna = coding.replace(/T/g, 'U'), codons = mrna.match(/.{3}/g);
      D.dogma = { coding: coding, template: template, mrna: mrna, codons: codons, table: table, protein: codons.map(function (c) { return table[c]; }) };
    })();
    return D;
  })();
  var F = Fable, D = DATA.dogma;

  /* ------------------------------------------------------------------ facts (computed, then checked) */
  function must(ok, msg) { if (!ok) throw new Error('dogma film: ' + msg); }
  var B4 = 'UCAG', AA1 = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
  var NAME3 = { F: 'Phe', L: 'Leu', S: 'Ser', Y: 'Tyr', '*': 'Stop', C: 'Cys', W: 'Trp', P: 'Pro', H: 'His', Q: 'Gln', R: 'Arg',
    I: 'Ile', M: 'Met', T: 'Thr', N: 'Asn', K: 'Lys', V: 'Val', A: 'Ala', D: 'Asp', E: 'Glu', G: 'Gly' };
  var FULL = { Met: 'methionine', Ala: 'alanine', Trp: 'tryptophan' };
  var CODE = {}, ORDER = [];
  for (var i1 = 0; i1 < 4; i1++) for (var i2 = 0; i2 < 4; i2++) for (var i3 = 0; i3 < 4; i3++) {
    var cd = B4[i1] + B4[i2] + B4[i3];
    CODE[cd] = NAME3[AA1[16 * i1 + 4 * i2 + i3]];
    ORDER.push(cd);
  }
  var STOPS = ORDER.filter(function (k) { return CODE[k] === 'Stop'; });
  var KINDS = {};
  ORDER.forEach(function (k) { if (CODE[k] !== 'Stop') KINDS[CODE[k]] = true; });
  must(ORDER.length === 64 && Object.keys(CODE).length === 64, 'the code table needs 64 entries');
  must(STOPS.join(',') === 'UAA,UAG,UGA', 'stops must be UAA UAG UGA, got ' + STOPS.join(','));
  must(CODE.AUG === 'Met' && CODE.UGG === 'Trp' && CODE.GCC === 'Ala', 'AUG Met, UGG Trp, GCC Ala');
  must(Object.keys(KINDS).length === 20, 'twenty amino acids');
  Object.keys(D.table).forEach(function (k) { must(CODE[k] === D.table[k], 'data table disagrees at ' + k); });

  var CODING = D.coding, TEMPLATE = D.template, MRNA = D.mrna, N = MRNA.length;
  var DNA_PAIR = { A: 'T', T: 'A', G: 'C', C: 'G' }, RNA_PAIR = { A: 'U', T: 'A', G: 'C', C: 'G' };
  var COPY = TEMPLATE.split('').map(function (ch) { return RNA_PAIR[ch]; }).join('');
  must(CODING.split('').every(function (ch, k) { return DNA_PAIR[ch] === TEMPLATE[k]; }), 'template pairs with coding');
  must(COPY === MRNA, 'the copy built on the template is the mRNA');
  must(COPY === CODING.replace(/T/g, 'U'), 'the copy reads like the coding strand with U for T');
  var TU = []; CODING.split('').forEach(function (ch, k) { if (ch === 'T') TU.push(k); });
  must(TU.length === 3, 'three T to U places');
  var CODONS = MRNA.match(/.{3}/g), NC = CODONS.length;
  must(N === 12 && NC === 4, 'twelve letters, four codons');
  function firstStop(cods) { for (var k = 0; k < cods.length; k++) if (CODE[cods[k]] === 'Stop') return k; return cods.length; }
  var STOP_AT = firstStop(CODONS), CHAIN = CODONS.slice(0, STOP_AT).map(function (k) { return CODE[k]; });
  must(STOP_AT === 3 && CHAIN.join() === 'Met,Ala,Trp', 'the chain is Met Ala Trp, then stop');
  must(CHAIN.join() === D.protein.slice(0, STOP_AT).join(), 'chain matches the data');
  /* the typo: mRNA letter 9 (1-based), the last letter of the third codon */
  var TYPO_AT = 8, TYPO_FROM = MRNA[TYPO_AT], TYPO_TO = 'A';
  var TYPO = MRNA.slice(0, TYPO_AT) + TYPO_TO + MRNA.slice(TYPO_AT + 1), TYPO_CODONS = TYPO.match(/.{3}/g);
  var TYPO_STOP = firstStop(TYPO_CODONS), TG = Math.floor(TYPO_AT / 3);
  must(TYPO_FROM === 'G' && TYPO_CODONS[TG] === 'UGA' && TYPO_STOP === 2, 'letter 9 G to A makes UGA, a stop at codon 3');
  var START = CODONS[0];
  must(CODE[START] === 'Met', 'the copy starts on Met');

  function spell(s) { return s.split('').join(', '); }
  function range(n) { var a = []; for (var k = 0; k < n; k++) a.push(k); return a; }
  function names(pre, ks) { return ks.map(function (k) { return pre + k; }); }
  function baseCol(S, ch) { return F.bio.colors(S)[ch]; }
  /* a staggered arrival inside one part: 0 until `delay` after the part appeared, then eases to 1 over `dur` */
  function late(c, name, delay, dur) { var s = c.since(name); if (s < 0) return 1; return F.filmEase((s - delay) / dur); }
  /* a staggered arrival of a row of tiles, driven by a scene number `v` (0 -> 1 over ARR_T s), not by c.since: a tile
     hidden for a lean and shown again only fades back in; it does not drop in a second time */
  var ARR_STEP = 0.1, ARR_DUR = 0.4, ARR_T = (N - 1) * ARR_STEP + ARR_DUR;
  function arrive(v, k) { return F.filmEase((v * ARR_T - k * ARR_STEP) / ARR_DUR); }
  function arr(key) { var o = {}; o[key] = { to: 1, over: ARR_T }; return o; }
  /* tiles near / far from column k (radius r) in a row of n; names for a set of rows */
  function near(k, r, n) { return range(n).filter(function (j) { return Math.abs(j - k) <= r; }); }
  function far(k, r, n) { return range(n).filter(function (j) { return Math.abs(j - k) > r; }); }
  function cells(rows, ks) { var a = []; rows.forEach(function (p) { ks.forEach(function (j) { a.push(p + j); }); }); return a; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function circle(x, y, r, n) { var p = []; n = n || 48; for (var k = 0; k < n; k++) { var a = 2 * Math.PI * k / n; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return p; }

  /* ------------------------------------------------------------------ scene helix: one long twisted ladder */
  /* 2.5 turns, so the tallest rung sits on the stage centre; narrow enough that a 1.35 lean on it keeps the whole
     ladder in frame (no faded strand cut by the frame edge) */
  var HX = { x0: 330, x1: 1590, cy: 500, A: 230, turns: 2.5, n: 25, rw: 28 }, RUNG_Z = 1.35;
  function hph(x) { return 2 * Math.PI * HX.turns * (x - HX.x0) / (HX.x1 - HX.x0); }
  var RUNGS = range(HX.n).map(function (k) {
    var x = HX.x0 + (k + 0.5) * (HX.x1 - HX.x0) / HX.n, s = Math.sin(hph(x)), ch = CODING[k % N];
    return { x: x, half: Math.abs(HX.A * s), up: s > 0 ? ch : DNA_PAIR[ch], dn: s > 0 ? DNA_PAIR[ch] : ch };
  }).filter(function (r) { return r.half > 40; });
  var RK = (function () {          /* the rung we lean on: tall, near the middle, an A over a T */
    var best = -1, score = -1e9;
    RUNGS.forEach(function (r, k) { var sc = r.half - Math.abs(r.x - 960) * 0.3 + (r.up === 'A' ? 200 : 0); if (sc > score) { score = sc; best = k; } });
    return best;
  })();
  var RUNG = RUNGS[RK];
  must(Math.abs(RUNG.x - 960) < 40 && RUNG.up === 'A', 'the leaned rung is an A near the centre');
  must((960 - HX.x0 + 20) * RUNG_Z < 960 - 30 && (HX.x1 + 20 - 960) * RUNG_Z < 960 - 30, 'the whole ladder stays in frame at the rung lean');

  function helix(S, c) {
    var L = F.look, open = c.v('open', 0);
    RUNGS.forEach(function (r, k) {
      c.part('helix:r:' + k, function () {
        var e = late(c, 'helix:r:' + k, 0.2 + 1.5 * (r.x - HX.x0) / (HX.x1 - HX.x0), 0.45);
        if (e <= 0.001) return;
        var gap = 8 + (k === RK ? 90 * open : 0), len = (r.half - gap / 2 - 4) * e;
        L.block(S, r.x - HX.rw / 2, HX.cy - gap / 2 - len, HX.rw, len, { color: baseCol(S, r.up), seed: 'ru' + k });
        L.block(S, r.x - HX.rw / 2, HX.cy + gap / 2, HX.rw, len, { color: baseCol(S, r.dn), seed: 'rd' + k });
      }, { dur: 2.2 });
    });
    c.part('helix:s', function () {
      var a = [], b = [];
      for (var x = HX.x0; x <= HX.x1 + 0.1; x += 8) { var s = Math.sin(hph(x)); a.push([x, HX.cy - HX.A * s]); b.push([x, HX.cy + HX.A * s]); }
      /* lint: false: the strands are the figure's outline; at the rung lean the base letters sit inside the lobe and a strand grazes them */
      L.path(S, a, { color: 'ink', w: 14, seed: 'hs1', lint: false });
      L.path(S, b, { color: 'ink', w: 14, seed: 'hs2', lint: false });
    }, { wipe: 'right', dur: 1.8 });
    c.part('base', function () {
      var gap = 8 + 90 * open, x = RUNG.x + HX.rw / 2 + 34;
      L.label(S, RUNG.up, x, HX.cy - gap / 2 - RUNG.half / 2, { size: 72, anchor: 'start' });
      L.label(S, RUNG.dn, x, HX.cy + gap / 2 + RUNG.half / 2, { size: 72, anchor: 'start' });
    });
    c.part('name', function () { L.label(S, 'DNA', 960, 880, { size: 100, role: 'display' }); });
  }

  /* ------------------------------------------------------------------ scene pairs: four bases, two locks */
  var PT = 230, PH = PT * 1.2;
  var PAIRS = [['A', 'T'], ['G', 'C']];
  function pairPos(p, side, v) {           /* p: pair index, side 0 left / 1 right, v: 0 row of four .. 1 locked */
    var start = [960 + ((p * 2 + side) - 1.5) * 400, 540];
    var mid = 960 + (p ? 1 : -1) * (PT + 140);                 /* the two locked pairs sit apart, so a lean on one leaves the other fully out of frame */
    var end = [mid + (side ? 1 : -1) * (PT / 2 + 2), 540];
    return [lerp(start[0], end[0], v), lerp(start[1], end[1], v)];
  }
  function pairs(S, c) {
    var L = F.look, v = [c.v('at', 0), c.v('gc', 0)];
    /* left tiles (with their tab) first, so the right tile prints over the tab where they lock */
    [0, 1].forEach(function (p) {
      var ch = PAIRS[p][0], key = (p ? 'gc:' : 'at:') + ch.toLowerCase();
      c.part(key, function () {
        var e = late(c, key, p * 0.5, 0.5); if (e <= 0.001) return;
        var xy = pairPos(p, 0, v[p]), x = xy[0], y = xy[1] - 50 * (1 - e), r = x + PT / 2 - 2, col = baseCol(S, ch);
        if (p === 0) L.path(S, [[r, y - 58], [r + 50, y], [r, y + 58]], { color: col, fill: col, w: 0, closed: true, seed: 'tabA' });
        else {
          L.path(S, [[r, y - 74], [r + 46, y - 74], [r + 46, y - 26], [r, y - 26]], { color: col, fill: col, w: 0, closed: true, seed: 'tabG1' });
          L.path(S, [[r, y + 26], [r + 46, y + 26], [r + 46, y + 74], [r, y + 74]], { color: col, fill: col, w: 0, closed: true, seed: 'tabG2' });
        }
        L.letter(S, ch, x, y, { size: PT, seed: 'pt' + ch });
      });
    });
    [0, 1].forEach(function (p) {
      var ch = PAIRS[p][1], key = (p ? 'gc:' : 'at:') + ch.toLowerCase();
      c.part(key, function () {
        var e = late(c, key, 0.25 + p * 0.5, 0.5); if (e <= 0.001) return;
        var xy = pairPos(p, 1, v[p]);
        L.letter(S, ch, xy[0], xy[1] - 50 * (1 - e), { size: PT, seed: 'pt' + ch });
      });
    });
  }

  /* ------------------------------------------------------------------ scene gene: two strands, then the copy */
  /* rows: coding (yc), template (yt), copy (yr). `open` pulls the two DNA strands apart; `close` brings the coding strand
     down into the template's old place, right above the copy, so the two can be compared up close */
  var GT = 128, GS = 144, GX0 = 960 - 11 * GS / 2, GR = 2;     /* GR: columns kept each side of a leaned column */
  function gx(k) { return GX0 + k * GS; }
  function gene(S, c) {
    var L = F.look, open = c.v('open', 0), close = c.v('close', 0);
    var yc = lerp(lerp(455, 220, open), 455, close), yt = lerp(625, 455, open), yr = 640;
    function tile(name, ch, k, y, v) {
      c.part(name, function () {
        var e = arrive(v, k); if (e <= 0.001) return;
        L.letter(S, ch, gx(k), y + 44 * (1 - e), { size: GT * (0.6 + 0.4 * e), seed: name.replace(':', '') });
      });
    }
    var vc = c.v('inC', 0), vt = c.v('inT', 0), vr = c.v('inR', 0);
    range(N).forEach(function (k) { tile('coding:' + k, CODING[k], k, yc, vc); });
    range(N).forEach(function (k) { tile('tmpl:' + k, TEMPLATE[k], k, yt, vt); });
    TU.forEach(function (k) {             /* look here: printed under the U it marks */
      c.part('copy:m:' + k, function () { L.mark(S, { x: gx(k) - GT / 2, y: yr - GT * 0.6, w: GT, h: GT * 1.2 }, { seed: 'mk' + k }); });
    });
    range(N).forEach(function (k) { tile('copy:' + k, COPY[k], k, yr, vr); });
    c.part('name', function () { L.label(S, 'mRNA', 960, yr + GT * 0.6 + 80, { size: 100, caps: false, role: 'display' }); });
  }

  /* ------------------------------------------------------------------ scene threes: the copy in groups of three */
  /* the strand as wide as the stage allows (it is 12 letters in a row: a band; width is all it can fill) */
  var TT = 124, TS = 136, TGAP = 52, TY = 580;
  function tx(k, split) { var w = 11 * TS + 3 * TGAP * split; return 960 - w / 2 + k * TS + Math.floor(k / 3) * TGAP * split; }
  function threes(S, c) {
    var L = F.look, split = c.v('split', 0), va = c.v('arr', 0);
    range(N).forEach(function (k) {
      c.part('rna:' + k, function () {
        var e = arrive(va, k); if (e <= 0.001) return;
        L.letter(S, MRNA[k], tx(k, split), TY + 40 * (1 - e), { size: TT * (0.6 + 0.4 * e), seed: 'tr' + k });
      });
    });
    range(NC).forEach(function (g) {
      var vb = c.v('b' + g, 0);          /* the bracket closes as its number goes 0 -> 1 (a re-shown bracket only fades in) */
      c.part('br:' + g, function () {
        var l = tx(3 * g, split) - TT / 2 - 8 - 70 * (1 - vb), r = tx(3 * g + 2, split) + TT / 2 + 8 + 70 * (1 - vb), y0 = TY - TT * 0.6 - 18, y1 = y0 - 44;
        L.path(S, [[l, y0], [l, y1], [r, y1], [r, y0]], { color: 'ink', w: 12, seed: 'br' + g });
      });
    });
    c.part('br:word', function () { L.label(S, 'codon', 960, 340, { size: 64 }); });
    c.part('count', function () { L.eq(S, N + ' \\div 3 = ' + NC, 960, 540, { size: 170 }); });
  }

  /* ------------------------------------------------------------------ scenes few / many: why three letters */
  function few(S, c) {
    var L = F.look, terms = ['4 \\times 4 = ' + (4 * 4), '< ' + Object.keys(KINDS).length], o = { size: 230, gap: 80 };
    var row = L.eqRow(S, terms, 960, 540, o), shift = (row[1].box.w + o.gap) / 2 * (1 - c.v('more', 0));   /* alone: centred; then slides left */
    if (shift > 0.5) row = L.eqRow(S, terms, 960 + shift, 540, o);
    c.part('few:a', function () { row[0].draw(); });
    c.part('few:b', function () { row[1].draw(); });
  }
  function many(S, c) {
    var L = F.look, row = L.eqRow(S, ['4 \\times 4 \\times 4', '= ' + ORDER.length], 960, 540, { size: 230, gap: 50 });
    c.part('many:a', function () { row[0].draw(); });
    c.part('many:b', function () { row[1].draw(); });
  }

  /* ------------------------------------------------------------------ scene book: 64 boxes, one per codon */
  /* the book fills the stage height: 8 x 8 boxes of 112, so a stop label is 46 px even at wide */
  var BX = 112, BG = 12, BX0 = 960 - (8 * BX + 7 * BG) / 2, BY0 = 540 - (8 * BX + 7 * BG) / 2;
  function bbox(k) { var r = Math.floor(k / 8), q = k % 8; return { x: BX0 + q * (BX + BG), y: BY0 + r * (BX + BG), w: BX, h: BX, r: r, q: q }; }
  var HIT = ORDER.indexOf(START), STOP_K = STOPS.map(function (s) { return ORDER.indexOf(s); });
  function book(S, c) {
    var L = F.look, stopsOn = c.since('stops') >= 0;
    c.part('grid', function () {
      for (var k = 0; k < 64; k++) {
        if (stopsOn && STOP_K.indexOf(k) >= 0) continue;          /* no screen under a stop box: it prints clean */
        var b = bbox(k), e = late(c, 'grid', (b.r + b.q) * 0.07, 0.3); if (e <= 0.001) continue;
        var s = BX * e;
        L.block(S, b.x + (BX - s) / 2, b.y + (BX - s) / 2, s, s, { color: 'a2', tone: 0.18, seed: 'bk' + k });
      }
    });
    c.part('stops', function () {
      STOP_K.forEach(function (k) {
        var b = bbox(k);
        L.block(S, b.x, b.y, BX, BX, { color: 'a1', seed: 'sk' + k });
        L.label(S, ORDER[k], b.x + BX / 2, b.y + BX / 2, { size: 46, caps: false });
      });
    });
    c.part('hit', function (q) {        /* the AUG box lifts out of the book and grows into a clean card: an outline on paper */
      var b = bbox(HIT), W = 900, H = 640, w = lerp(BX, W, q), h = lerp(BX, H, q), x = lerp(b.x + BX / 2, 960, q), y = lerp(b.y + BX / 2, 540, q), k = w / W;
      L.path(S, [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], { color: 'ink', w: 'thin', closed: true, seed: 'hitcard' });
      if (q < 0.35) return;
      START.split('').forEach(function (ch, j) { L.letter(S, ch, x + (j - 1) * 240 * k, y - 90 * k, { size: 200 * k, seed: 'hl' + j }); });
      L.label(S, CODE[START], x, y + 200 * k, { size: 120 * k });
    }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ scenes build and typo: the reader on the copy */
  var RT = 120, RS = 136, RGAP = 56, RY = 760, BYB = 470, BR = 86;
  function rx(k) { var w = 11 * RS + 3 * RGAP; return 960 - w / 2 + k * RS + Math.floor(k / 3) * RGAP; }
  function gcx(g) { return rx(3 * g + 1); }
  var STEP = gcx(1) - gcx(0);
  /* the freed chain drifts to the stage centre and comes forward (SC larger); YC puts the box of beads + names on y 540 */
  var SC = 1.35, CX0 = (gcx(0) + gcx(STOP_AT - 1)) / 2, YC = 540 + ((BR + 50 + 28) - BR) / 2 * SC;
  function chainAt(g, free) { var s = lerp(1, SC, free); return [lerp(gcx(g), 960 + (gcx(g) - CX0) * SC, free), lerp(BYB, YC, free), s]; }
  function ribo(S, c) {
    var L = F.look, at = c.v('at', 0), flip = c.v('flip', 0), free = c.v('free', 0), va = c.v('arr', 0);
    var stopAt = flip > 0.5 ? TYPO_STOP : STOP_AT;
    /* look here, for the typo: a violet bar under the letter (it stands apart from a pink A tile, in both looks) */
    c.part('mark', function () { L.line(S, rx(TYPO_AT) - RT / 2, RY + RT * 0.6 + 36, rx(TYPO_AT) + RT / 2, RY + RT * 0.6 + 36, { color: 'a2', w: 'data', seed: 'mktypo' }); });
    range(N).forEach(function (k) {
      c.part('rna:' + k, function () {
        var e = arrive(va, k); if (e <= 0.001) return;
        var sz = RT * (0.6 + 0.4 * e), x = rx(k), y = RY + 40 * (1 - e);
        if (k !== TYPO_AT || flip <= 0.001) { L.letter(S, MRNA[k], x, y, { size: sz, seed: 'rr' + k }); return; }
        /* the typo: the old letter lifts away and fades, the new one rises into its place */
        if (flip < 0.999) c.dim(1 - flip, function () { L.letter(S, MRNA[k], x, y - 150 * flip, { size: sz, seed: 'rr' + k }); });
        c.dim(flip, function () { L.letter(S, TYPO_TO, x, y + 150 * (1 - flip), { size: sz, seed: 'rt' + k }); });
      });
    });
    c.part('rna:reader', function () {
      var x = gcx(0) + STEP * at, hw = (3 * RS - 16) / 2 + 30, hh = RT * 0.6 + 30;
      L.path(S, [[x - hw, RY - hh], [x + hw, RY - hh], [x + hw, RY + hh], [x - hw, RY + hh]], { color: 'ink', w: 12, closed: true, seed: 'reader' });
    });
    range(STOP_AT).forEach(function (g) {
      /* a bead drops and a bond grows as their numbers go 0 -> 1 (set with the show), so a bead hidden for a lean and
         shown again only fades back in */
      var qk = c.v('k' + g, 0), qb = c.v('d' + g, 0);
      if (g > 0) c.part('chain:k' + g, function () {
        var a = chainAt(g - 1, free), b = chainAt(g, free), x0 = a[0] + BR * a[2], x1 = b[0] - BR * b[2];
        if (qk > 0.02) L.line(S, x0 - 4, a[1], lerp(x0, x1 + 4, qk), a[1], { color: 'ink', w: 16 * a[2], seed: 'bond' + g });
      });
      c.part('chain:b' + g, function () {
        var p = chainAt(g, free), x = p[0], y = p[1] - 220 * (1 - qb), r = BR * p[2];
        L.path(S, circle(x, y, r), { color: 'ink', fill: 'a2', w: 'thin', closed: true, seed: 'bead' + g });
        L.label(S, CHAIN[g], x, y - r - 50 * p[2], { size: 56 * p[2] });
      });
    });
    c.part('ghost', function () { var p = chainAt(TYPO_STOP, 1); L.disc(S, p[0], p[1], BR * p[2], { color: 'a2', hollow: true, seed: 'ghost' }); });
    c.part('stop', function () { L.num(S, 'STOP', gcx(stopAt), BYB, { size: 150 }); });
  }

  /* ------------------------------------------------------------------ scene path: DNA, then mRNA, then protein */
  var PX = [400, 960, 1520], PY = 450, PL = 710;
  function path(S, c) {
    var L = F.look;
    c.part('dna', function () {
      var x0 = PX[0] - 200, x1 = PX[0] + 200, A = 120, n = 10;
      function ph(x) { return 3 * Math.PI * (x - x0) / (x1 - x0); }
      for (var k = 0; k < n; k++) {
        var x = x0 + (k + 0.5) * (x1 - x0) / n, h = Math.abs(A * Math.sin(ph(x))), ch = CODING[k];
        if (h < 18) continue;
        L.block(S, x - 9, PY - h + 5, 18, h - 7, { color: baseCol(S, ch), seed: 'pu' + k });
        L.block(S, x - 9, PY + 2, 18, h - 7, { color: baseCol(S, DNA_PAIR[ch]), seed: 'pd' + k });
      }
      var a = [], b = [];
      for (var xx = x0; xx <= x1 + 0.1; xx += 6) { var s = Math.sin(ph(xx)); a.push([xx, PY - A * s]); b.push([xx, PY + A * s]); }
      L.path(S, a, { color: 'ink', w: 10, seed: 'pa' }); L.path(S, b, { color: 'ink', w: 10, seed: 'pb' });
      L.label(S, 'DNA', PX[0], PL, { size: 96, role: 'display' });
    });
    c.part('mrna', function () {
      for (var k = 0; k < N; k++) L.block(S, PX[1] - 195 + k * 33, PY - 70, 25, 140, { color: baseCol(S, MRNA[k]), seed: 'pm' + k });
      L.label(S, 'mRNA', PX[1], PL, { size: 96, caps: false, role: 'display' });
    });
    c.part('prot', function () {
      [-1, 1].forEach(function (j) { var m = PX[2] + j * 75; L.line(S, m - 14, PY, m + 14, PY, { color: 'ink', w: 14, seed: 'pbond' + j }); });
      [-1, 0, 1].forEach(function (j) { L.path(S, circle(PX[2] + j * 150, PY, 58), { color: 'ink', fill: 'a2', w: 'thin', closed: true, seed: 'pbead' + j }); });
      L.label(S, 'protein', PX[2], PL, { size: 96, role: 'display' });
    });
    /* the arrows come in with the pull-back, when all three stand in one row */
    c.part('arrow:1', function () { L.arrow(S, 615, PY, 745, PY, { color: 'ink', seed: 'ar1' }); });
    c.part('arrow:2', function () { L.arrow(S, 1175, PY, 1305, PY, { color: 'ink', seed: 'ar2' }); });
  }

  /* ------------------------------------------------------------------ cards */
  function card1(S) { F.look.card(S, ['DNA to protein']); }
  function card2(S) { F.look.card(S, ['The central', 'dogma']); }

  /* ------------------------------------------------------------------ beats */
  var RKEY = 'helix:r:' + RK;
  function grp(pre, g) { return [pre + (3 * g), pre + (3 * g + 1), pre + (3 * g + 2)]; }
  function col(k) { return ['coding:' + k, 'copy:' + k]; }
  var READ = 'rna:reader';
  var PK = 6, UK = 6, CK = 5;              /* middle columns: a T over an A; a template A (copy U); a template G (copy C) */
  must(CODING[PK] === 'T' && TEMPLATE[UK] === 'A' && COPY[UK] === 'U' && TEMPLATE[CK] === 'G' && COPY[CK] === 'C', 'middle columns');
  function lit(g, more) { return [READ].concat(grp('rna:', g), more || []); }
  function beadKeys(g) { return g > 0 ? ['chain:b' + g, 'chain:k' + g] : ['chain:b0']; }
  function beadSet(g) { var o = {}; o['d' + g] = { to: 1, over: 0.8 }; if (g > 0) o['k' + g] = { to: 1, over: 0.9 }; return o; }
  function merge() { return Object.assign.apply(null, [{}].concat([].slice.call(arguments))); }
  var TCHAIN = [], TSET = {};              /* the typo chain: beads and bonds before the early stop, named one by one */
  for (var tg = 0; tg < TYPO_STOP; tg++) { TCHAIN = TCHAIN.concat(beadKeys(tg)); TSET = merge(TSET, beadSet(tg)); }

  /* Leans keep the frame clean: a faded neighbour is either wholly in frame or hidden for that beat.
     gene: a leaned column keeps GR columns each side. threes: a leaned codon stands alone.
     build / typo: the reader's codon keeps one letter each side (WIN); the reader leans at a fixed zoom, a little
     below centre, so the beads above stay out of frame. */
  var GROWS = ['coding:', 'tmpl:'], CROWS = ['tmpl:', 'copy:'], PROWS = ['coding:', 'copy:'];
  var MARKS = TU.map(function (k) { return 'copy:m:' + k; });
  function colLean(rows, k, more) {
    return { show: cells(rows, near(k, GR, N)).concat(more || []), hide: cells(rows, far(k, GR, N)).concat(MARKS.filter(function (m) { return Math.abs(+m.split(':')[2] - k) > GR; })) };
  }
  function win(g) { return range(N).filter(function (k) { return k >= 3 * g - 1 && k <= 3 * g + 3; }); }
  function winShow(g) { return names('rna:', win(g)); }
  function winHide(g) { return names('rna:', range(N).filter(function (k) { return win(g).indexOf(k) < 0; })); }
  var READ_Z = 2.3, READ_DY = 40;
  function readCam(g) { return { on: [gcx(g), RY + READ_DY], z: READ_Z }; }
  /* at READ_Z the window's outer letters (centre 328 from the codon centre) are whole and the next letters are out */
  must(rx(3) - gcx(0) + RT / 2 + 10 < 960 / READ_Z, 'the reader window fits its zoom');
  must(RY + READ_DY - 540 / READ_Z > BYB + BR + 4, 'beads stay above the frame at a reader lean');
  function threesLean(g) {
    var o = {}; o['b' + g] = { to: 1, over: 0.8 };
    var others = range(NC).filter(function (j) { return j !== g; });
    return { show: grp('rna:', g).concat(['br:' + g]), set: o,
      hide: [].concat.apply([], others.map(function (j) { return grp('rna:', j).concat(['br:' + j]); })),
      focus: grp('rna:', g).concat(['br:' + g]), cam: { on: grp('rna:', g).concat(['br:' + g]), fit: 0.8 } };
  }
  function beat(say, o) { return Object.assign({ say: say }, o); }
  var TL0 = colLean(GROWS, PK), TL1 = colLean(CROWS, CK), TL2 = colLean(CROWS, UK);
  function cmp(k, say) {
    var l = colLean(PROWS, k, ['copy:m:' + k]);
    return { say: say, show: l.show, hide: l.hide, focus: col(k).concat(['copy:m:' + k]), cam: { on: col(k).concat(['copy:m:' + k]), fit: 0.72 } };
  }

  F.film({
    id: 'dogma', name: 'From DNA to protein', theme: 'riso', voice: 'af_heart',
    shots: [
      { id: 'card', card: true, say: 'How does a cell turn DNA into a protein?', draw: card1 },

      /* helix */
      { id: 'ladder', scene: 'helix', draw: helix, beats: [
        { say: 'Inside your cells is a long, twisted ladder.', show: 'helix', focus: 'helix', cam: 'wide' },
        { say: 'This ladder is DNA.', show: 'name', focus: ['helix', 'name'] } ] },
      { id: 'rung', scene: 'helix', draw: helix, beats: [
        { say: 'Take one rung.', hide: 'name', focus: RKEY, cam: { on: RKEY, z: RUNG_Z } },
        { say: 'It opens into two bases, ' + RUNG.up + ' and ' + RUNG.dn + '.', set: { open: 1, over: 1.0 }, show: 'base', focus: [RKEY, 'base'] },
        { say: 'Every rung is a pair of bases.', set: { open: 0, over: 1.0 }, focus: 'helix:r', cam: 'wide' } ] },

      /* pairs */
      { id: 'four', scene: 'pairs', draw: pairs, say: 'Bases come in four kinds: A, T, G and C.', show: ['at', 'gc'], cam: 'wide' },
      { id: 'lock', scene: 'pairs', draw: pairs, beats: [
        { say: 'A always pairs with T.', set: { at: 1, over: 1.1 }, hide: 'gc', focus: 'at', cam: { on: 'at', fit: 0.62 } },
        { say: 'G always pairs with C.', set: { gc: 1, over: 1.1 }, show: 'gc', hide: 'at', focus: 'gc', cam: { on: 'gc', fit: 0.62 } },
        { say: 'Each base fits only its partner.', show: ['at', 'gc'], focus: ['at', 'gc'], cam: 'wide', pause: 0.6 } ] },

      /* gene: the strands, then the working copy */
      { id: 'strand', scene: 'gene', draw: gene, beats: [
        { say: 'Now take twelve bases along one strand.', show: 'coding', set: arr('inC'), focus: 'coding', cam: 'wide' },
        { say: 'The other strand faces it, partner for partner.', show: 'tmpl', set: arr('inT'), focus: 'tmpl' } ] },
      { id: 'partners', scene: 'gene', draw: gene, beats: [
        { say: 'Opposite each ' + CODING[PK] + ' sits an ' + TEMPLATE[PK] + '.', hide: TL0.hide, focus: ['coding:' + PK, 'tmpl:' + PK], cam: { on: ['coding:' + PK, 'tmpl:' + PK], fit: 0.6 } },
        { say: 'So one strand tells you the other.', show: ['coding', 'tmpl'], focus: ['coding', 'tmpl'], cam: 'wide' } ] },
      { id: 'unzip', scene: 'gene', draw: gene, beats: [
        { say: 'To use the message, the cell opens the strands.', set: { open: 1, over: 1.4 }, focus: 'tmpl' },
        { say: 'Then it builds a working copy along this one.', show: names('copy:', range(N)), set: arr('inR'), focus: names('copy:', range(N)) } ] },
      { id: 'rule', scene: 'gene', draw: gene, beats: [
        { say: 'Each new letter pairs with the one above it.', hide: ['coding'].concat(TL1.hide), focus: ['tmpl:' + CK, 'copy:' + CK], cam: { on: ['tmpl:' + CK, 'copy:' + CK], fit: 0.6 } },
        { say: 'But across from ' + TEMPLATE[UK] + ', the copy puts U, not T.', show: TL2.show, hide: TL2.hide, focus: ['tmpl:' + UK, 'copy:' + UK], cam: { on: ['tmpl:' + UK, 'copy:' + UK], fit: 0.6 } } ] },
      { id: 'compare', scene: 'gene', draw: gene, beats: [
        { say: 'Now compare the copy with the first strand.', hide: 'tmpl', show: ['coding'].concat(names('copy:', range(N))), set: { close: 1, over: 1.2 },
          focus: ['coding'].concat(names('copy:', range(N))), cam: 'wide' },
        cmp(TU[0], 'Where the strand has T, the copy has U.'),
        cmp(TU[1], 'Again: T above, U below.'),
        cmp(TU[2], 'And once more, near the end.'),
        { say: 'Every other letter matches exactly.', show: ['coding', 'copy'], focus: ['coding', 'copy'], cam: 'wide' } ] },
      { id: 'mrna', scene: 'gene', draw: gene,
        say: 'This working copy is called messenger RNA, or mRNA.', hide: 'coding', show: 'name', focus: ['copy', 'name'], cam: { on: ['copy', 'name'], z: 1 } },

      /* threes */
      { id: 'threes', scene: 'threes', draw: threes, beats: [
        beat('The copy is read in groups of three letters.', { show: 'rna', set: merge({ split: { to: 1, over: 1.4 } }, arr('arr')), focus: 'rna', cam: 'wide' }),
        beat('First ' + spell(CODONS[0]) + '.', threesLean(0)),
        beat('Then ' + spell(CODONS[1]) + '.', threesLean(1)),
        beat('Then ' + spell(CODONS[2]) + '.', threesLean(2)),
        beat('Then ' + spell(CODONS[3]) + '.', threesLean(3)) ] },
      { id: 'codons', scene: 'threes', draw: threes, beats: [
        { say: 'Each group of three is called a codon.', show: ['rna', 'br'], focus: ['br', 'rna'], cam: 'wide' },
        { say: 'Twelve letters make four codons.', hide: ['rna', 'br'], show: 'count', focus: 'count' },
        { say: 'Each codon stands for one building block, or for stop.', hide: 'count', show: ['rna', 'br'], focus: ['br', 'rna'] } ] },

      /* why three */
      { id: 'few', scene: 'few', draw: few, beats: [
        { say: 'Why three? Two letters give only sixteen choices.', show: 'few:a', focus: 'few:a' },
        { say: 'Cells use twenty building blocks, so that is too few.', show: 'few:b', set: { more: 1, over: 0.8 }, focus: 'few' } ] },
      { id: 'many', scene: 'many', draw: many,
        say: 'Three letters give four times four times four: sixty-four.', show: 'many', focus: 'many' },

      /* the code book */
      { id: 'book', scene: 'book', draw: book, beats: [
        { say: 'The cell\'s code book has one entry per codon.', show: 'grid', focus: 'grid', cam: 'wide' },
        { say: 'Look up ' + spell(START) + ': it means ' + FULL[CODE[START]] + ', Met for short.', hide: 'grid', show: 'hit', focus: 'hit' },
        { say: 'Three codons mean stop.', hide: 'hit', show: 'stops', focus: 'stops', cam: { on: 'stops', fit: 0.7 } },
        { say: 'Every other codon names one building block.', show: 'grid', focus: 'grid', cam: 'wide' } ] },

      /* build */
      { id: 'start', scene: 'build', draw: ribo, beats: [
        { say: 'A reader finds the start of the copy, ' + spell(CODONS[0]) + '.', show: winShow(0).concat([READ]), set: arr('arr'), focus: lit(0), cam: readCam(0) },
        { say: 'In comes ' + CHAIN[0] + ', the first amino acid.', show: beadKeys(0), set: beadSet(0), focus: lit(0, beadKeys(0)), cam: { on: [READ, 'chain:b0'], fit: 0.75 } } ] },
      { id: 'walk', scene: 'build', draw: ribo, beats: [
        { say: 'The reader steps on to ' + spell(CODONS[1]) + '.', set: { at: 1, over: 1.0 }, show: winShow(1), hide: winHide(1), focus: lit(1), cam: readCam(1) },
        { say: 'That means ' + FULL[CHAIN[1]] + '; it drops in and links on.', show: beadKeys(1), set: beadSet(1), focus: lit(1, beadKeys(1)), cam: { on: [READ].concat(beadKeys(1)), fit: 0.75 } },
        { say: 'Next comes ' + spell(CODONS[2]) + '.', set: { at: 2, over: 1.0 }, show: winShow(2), hide: winHide(2), focus: lit(2), cam: readCam(2) },
        { say: 'That means ' + FULL[CHAIN[2]] + ', and it links on too.', show: beadKeys(2), hide: beadKeys(0).concat(['chain:k1']), set: beadSet(2), focus: lit(2, beadKeys(2)), cam: { on: [READ].concat(beadKeys(2)), fit: 0.75 } } ] },
      { id: 'stop', scene: 'build', draw: ribo, beats: [
        { say: 'Last comes ' + spell(CODONS[3]) + '.', set: { at: 3, over: 1.0 }, show: winShow(3), hide: winHide(3), focus: lit(3), cam: readCam(3) },
        { say: 'No amino acid matches it, so it means stop.', show: 'stop', hide: ['chain'], focus: lit(3, ['stop']), cam: { on: [READ, 'stop'], z: 1.6 } },
        { say: 'The reader lets go, and the chain floats free.', show: 'chain', hide: ['rna', 'stop'], set: { free: 1, over: 1.6 }, focus: 'chain', cam: 'wide' } ] },
      { id: 'chain', scene: 'build', draw: ribo, say: 'Real proteins are built just like this, hundreds of links long.', focus: 'chain', pause: 0.8 },

      /* typo */
      { id: 'typo', scene: 'typo', draw: ribo, beats: [
        { say: 'Now suppose the DNA has one typo.', show: names('rna:', range(N)), set: arr('arr'), focus: names('rna:', range(N)), cam: { on: names('rna:', range(N)), z: 1 } },
        { say: 'The copy carries it: this ' + TYPO_FROM + ' becomes ' + TYPO_TO + '.', show: 'mark', hide: winHide(TG), set: { flip: 1, over: 1.0 },
          focus: ['rna:' + TYPO_AT, 'mark'], cam: { on: ['rna:' + TYPO_AT, 'mark'], z: 2.75 } },
        { say: spell(CODONS[TG]) + ' is now ' + spell(TYPO_CODONS[TG]) + ', which means stop.', show: 'stop', focus: grp('rna:', TG).concat(['stop']), cam: { on: grp('rna:', TG).concat(['stop']), fit: 0.75 } } ] },
      { id: 'short', scene: 'typo', draw: ribo, beats: [
        { say: 'The chain still gets ' + CHAIN[0] + ' and ' + FULL[CHAIN[1]] + '.', show: TCHAIN, hide: ['rna', 'mark'], set: TSET, focus: TCHAIN.concat(['stop']), cam: { on: TCHAIN.concat(['stop']), fit: 0.75 } },
        { say: 'Then it hits the stop and lets go.', hide: 'stop', set: { free: 1, over: 1.6 }, focus: TCHAIN, cam: { on: TCHAIN, fit: 0.75 } },
        { say: 'One wrong letter, and the protein is cut short.', show: 'ghost', focus: TCHAIN.concat(['ghost']), cam: 'wide', pause: 0.8 } ] },

      /* the path: one thing at a time, then all three in a row */
      { id: 'path', scene: 'path', draw: path, beats: [
        { say: 'DNA stores the instructions.', show: 'dna', focus: 'dna', cam: { on: 'dna', fit: 0.6 } },
        { say: 'A working copy, the mRNA, carries one gene out.', hide: 'dna', show: 'mrna', focus: 'mrna', cam: { on: 'mrna', fit: 0.6 } },
        { say: 'The reader turns that copy into a protein.', hide: 'mrna', show: 'prot', focus: 'prot', cam: { on: 'prot', fit: 0.6 } },
        { say: 'DNA, then RNA, then protein.', show: ['dna', 'mrna', 'arrow'], focus: null, cam: 'wide', pause: 1.0 } ] },
      { id: 'end', card: true, say: 'Biologists call this the central dogma.', draw: card2 }
    ]
  });
})();
