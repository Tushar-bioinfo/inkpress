/* Shared teaching content. Every number a page prints is computed here from raw data — nothing is typed in. */
(function () {
  var F = window.Fable, D = (F.data = {});

  /* 1. Least squares: six points, the line through the mean with slope m, and its squared misses. */
  (function () {
    var pts = [[1, 1.6], [2, 2.1], [3, 3.9], [4, 3.6], [5, 5.4], [6, 5.8]], n = pts.length, xb = 0, yb = 0, sxy = 0, sxx = 0;
    pts.forEach(function (p) { xb += p[0] / n; yb += p[1] / n; });
    pts.forEach(function (p) { sxy += (p[0] - xb) * (p[1] - yb); sxx += (p[0] - xb) * (p[0] - xb); });
    var best = sxy / sxx;
    function line(m) { return { m: m, b: yb - m * xb }; }
    function res(m) { var l = line(m); return pts.map(function (p) { return p[1] - (l.m * p[0] + l.b); }); }
    function sse(m) { return res(m).reduce(function (a, r) { return a + r * r; }, 0); }
    D.fit = { pts: pts, xbar: xb, ybar: yb, sxx: sxx, best: best, bad: 0.3, line: line, res: res, sse: sse, dom: [0, 7] };
  })();

  /* 2. Softmax: three scores -> e^score -> share of the total. */
  (function () {
    var rows = [{ word: 'mat', z: 2.0 }, { word: 'sofa', z: 1.0 }, { word: 'moon', z: 0.1 }], sum = 0;
    rows.forEach(function (r) { r.e = Math.exp(r.z); sum += r.e; });
    rows.forEach(function (r) { r.p = r.e / sum; });
    D.softmax = { prompt: 'the cat sat on the', rows: rows, sum: sum, psum: rows.reduce(function (a, r) { return a + r.p; }, 0) };
  })();

  /* 3. Central dogma: DNA -> mRNA -> protein, read three letters at a time. */
  (function () {
    var coding = 'ATGGCCTGGTAA';
    var comp = { A: 'T', T: 'A', G: 'C', C: 'G' };
    var table = { AUG: 'Met', GCC: 'Ala', UGG: 'Trp', UAA: 'Stop' };
    var template = coding.split('').map(function (c) { return comp[c]; }).join('');
    var mrna = coding.replace(/T/g, 'U'), codons = mrna.match(/.{3}/g);
    D.dogma = { coding: coding, template: template, mrna: mrna, codons: codons, table: table, protein: codons.map(function (c) { return table[c]; }) };
  })();

  D.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('-', '−'); };
})();
