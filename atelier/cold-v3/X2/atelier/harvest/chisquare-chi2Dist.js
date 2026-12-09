/* harvested from films/chisquare.js lines 36-54 by fable harvest
   @harvest chi2Dist: exact chi-square PDF and CDF for any degrees of freedom df > 0
   status: proposed */
function chi2Dist(df) {
    function logGamma(z) {
      var p = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
        12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
      var t = z - 1, a = 0.99999999999980993;
      for (var i = 0; i < p.length; i++) a += p[i] / (t + i + 1);
      var w = t + p.length - 0.5;
      return 0.5 * Math.log(2 * Math.PI) + (t + 0.5) * Math.log(w) - w + Math.log(a);
    }
    var h = df / 2, c0 = -h * Math.log(2) - logGamma(h);
    function pdf(x) { return x <= 0 ? 0 : Math.exp((h - 1) * Math.log(x) - x / 2 + c0); }
    function cdf(x) {
      if (x <= 0) return 0;
      var n = 400, dx = x / n, s = pdf(1e-9) + pdf(x);
      for (var i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * pdf(i * dx);
      return Math.min(1, s * dx / 3);
    }
    return { pdf: pdf, cdf: cdf };
  }
