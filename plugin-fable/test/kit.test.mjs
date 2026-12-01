// Fable.kit.rng, Fable.kit.stat (11 pure functions), and Fable.geo.cam3d sign laws.
// Node only, no Chrome, no DOM:  node plugin-fable/test/kit.test.mjs
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
function ok(cond, name, got) {
  n++;
  if (!cond) {
    bad++;
    console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`);
  }
}
const near = (a, b, tol = 1e-8) => Math.abs(a - b) <= tol;
function throws(fn, rx) {
  try { fn(); } catch (e) { return rx ? rx.test(String(e.message)) : true; }
  return false;
}

const ctx = { window: {} };
for (const f of ['kernel/fable.js', 'kernel/kit.js']) {
  runInNewContext(readFileSync(join(PLUGIN, 'kit', f), 'utf8'), ctx);
}
const F = ctx.window.Fable, K = F.kit, G = F.geo, S = K.stat;

/* ------------------------------------------------------------------ 1. K.rng */
{
  for (const seed of [0, 1, 42, -7, 123456789]) {
    const kr = K.rng(seed), fr = F.rng(seed);
    let exact = true, inRange = true;
    const samples = [];
    for (let i = 0; i < 50; i++) {
      const a = kr(), b = fr();
      if (a !== b) exact = false;
      if (!(a >= 0 && a < 1)) inRange = false;
      if (i < 5) samples.push(a);
    }
    ok(exact && inRange, `K.rng(${seed}) matches Fable.rng(${seed}) in [0, 1)`, samples);
  }

  /* seed 0 is never coerced to a non-zero default such as 42, and differs from string '0' */
  const r0a = K.rng(0)(), r0b = F.rng(0)(), r42 = K.rng(42)(), rs0 = K.rng('0')();
  ok(r0a === r0b && r0a !== r42 && r0a !== rs0, 'K.rng(0) preserved cleanly vs Fable.rng(0), 42, and "0"', [r0a, r0b, r42, rs0]);

  for (const s of ['fable', 'overprint', '', '0']) {
    const k1 = K.rng(s), k2 = K.rng(s), f = F.rng(F.hash(s));
    let exact = true, det = true, inRange = true;
    for (let i = 0; i < 50; i++) {
      const a = k1(), b = k2(), c = f();
      if (a !== c) exact = false;
      if (a !== b) det = false;
      if (!(a >= 0 && a < 1)) inRange = false;
    }
    ok(exact && det && inRange, `K.rng(${JSON.stringify(s)}) deterministic and matches Fable.rng(Fable.hash(...))`);
  }
  ok(K.rng('fable')() !== K.rng('overprint')(), 'K.rng: distinct string seeds produce distinct streams');

  const kn = K.rng(), fn = F.rng();
  let noArgMatch = true;
  for (let i = 0; i < 20; i++) {
    const a = kn(), b = fn();
    if (a !== b || !(a >= 0 && a < 1)) noArgMatch = false;
  }
  ok(noArgMatch, 'K.rng() with no args matches Fable.rng()');

  const s1 = K.rng('indep'), s2 = K.rng('indep');
  s1();
  const s1Second = s1();
  const s2First = s2(), s2Second = s2();
  ok(s1Second === s2Second && s2First !== s1Second, 'K.rng: separate calls create independent streams');
}

/* ------------------------------------------------------------------ 2. K.stat surface & Python-verified constants */
{
  const names = Object.keys(S).sort();
  const expectedNames = ['binomPmf', 'chi2Cdf', 'chi2Inv', 'chi2Pdf', 'erf', 'normCdf', 'normInv', 'normPdf', 'tCdf', 'tInv', 'tPdf'];
  ok(JSON.stringify(names) === JSON.stringify(expectedNames), 'K.stat exposes exact 11 functions', names);

  const erfCases = [
    [-4, -0.9999999845827421],
    [-2, -0.9953222650189527],
    [-1, -0.8427007929497149],
    [-0.5, -0.5204998778130465],
    [-1e-6, -1.1283791670951364e-6],
    [0, 0.0],
    [1e-6, 1.1283791670951364e-6],
    [0.25, 0.2763263901682369],
    [0.5, 0.5204998778130465],
    [1, 0.8427007929497149],
    [2, 0.9953222650189527],
    [4, 0.9999999845827421],
    [6.5, 1.0],
  ];
  for (const [x, want] of erfCases) {
    const got = S.erf(x);
    ok(near(got, want), `erf(${x})`, [got, want]);
  }
  ok(S.erf(Infinity) === 1 && S.erf(-Infinity) === -1, 'erf at +/-Infinity');

  const normPdfCases = [
    [[0], 0.3989422804014327],
    [[1], 0.24197072451914337],
    [[-2], 0.05399096651318806],
    [[3.5, 1.5, 2], 0.12098536225957168],
    [[-5, 0, 0.5], 1.538919725341284e-22],
    [[10, 10, 0.1], 3.989422804014327],
    [[8], 5.052271083536893e-15],
  ];
  for (const [args, want] of normPdfCases) {
    const got = S.normPdf(...args);
    ok(near(got, want), `normPdf(${args.join(', ')})`, [got, want]);
  }
  ok(S.normPdf(Infinity) === 0 && S.normPdf(-Infinity) === 0, 'normPdf at +/-Infinity');

  const normCdfCases = [
    [[0], 0.5],
    [[1], 0.8413447460685429],
    [[-1], 0.15865525393145707],
    [[1.96], 0.9750021048517795],
    [[-1.96], 0.024997895148220435],
    [[3], 0.9986501019683699],
    [[-6], 9.865876450376946e-10],
    [[6], 0.9999999990134123],
    [[5, 2, 1.5], 0.9772498680518208],
    [[-3, 10, 5], 0.004661188023718747],
  ];
  for (const [args, want] of normCdfCases) {
    const got = S.normCdf(...args);
    ok(near(got, want), `normCdf(${args.join(', ')})`, [got, want]);
  }
  ok(S.normCdf(Infinity) === 1 && S.normCdf(-Infinity) === 0, 'normCdf at +/-Infinity');

  const normInvCases = [
    [[1e-9], -5.9978070150076865],
    [[1e-6], -4.753424308822899],
    [[0.001], -3.090232306167813],
    [[0.025], -1.9599639845400545],
    [[0.05], -1.6448536269514729],
    [[0.25], -0.6744897501960817],
    [[0.5], 0.0],
    [[0.75], 0.6744897501960817],
    [[0.95], 1.6448536269514722],
    [[0.975], 1.959963984540054],
    [[0.999], 3.090232306167813],
    [[0.999999], 4.753424308817087],
    [[0.999999999], 5.997807019601637],
    [[0.975, 10, 2.5], 14.899909961350135],
    [[0.025, -4, 0.5], -4.9799819922700275],
  ];
  for (const [args, want] of normInvCases) {
    const got = S.normInv(...args);
    ok(near(got, want), `normInv(${args.join(', ')})`, [got, want]);
  }

  const tPdfCases = [
    [[0, 0.5], 0.2696763005941897],
    [[1.5, 0.5], 0.07508803940917724],
    [[0, 1], 0.31830988618379075],
    [[1, 1], 0.15915494309189535],
    [[-2.5, 2], 0.04220064386804796],
    [[0, 2.5], 0.361808724029565],
    [[1.2, 5], 0.1776586134649355],
    [[-3, 10], 0.01140054946454253],
    [[2, 30], 0.05685227504719785],
    [[0, 100], 0.39794618693590594],
    [[1.96, 1000], 0.05852942836147155],
    [[0, 10000], 0.39893230696993565],
    [[10, 5], 4.098981641534332e-5],
  ];
  for (const [args, want] of tPdfCases) {
    const got = S.tPdf(...args);
    ok(near(got, want), `tPdf(${args.join(', ')})`, [got, want]);
  }
  ok(S.tPdf(Infinity, 5) === 0 && S.tPdf(-Infinity, 5) === 0, 'tPdf at +/-Infinity');

  const tCdfCases = [
    [[0, 1], 0.5],
    [[1, 1], 0.75],
    [[-1, 1], 0.25000000000000006],
    [[1.5, 0.5], 0.7460491046759459],
    [[-2, 0.5], 0.22275744509156564],
    [[1, 2], 0.7886751345948129],
    [[1.5, 2.5], 0.8760817734568519],
    [[-2.5, 5], 0.02724504967118813],
    [[2.2281388519649385, 10], 0.9749999999990957],
    [[1.96, 30], 0.9703288435519748],
    [[-3.5, 30], 0.0007384037188221266],
    [[2, 100], 0.9758939106344332],
    [[-1.96, 1000], 0.025136592477874368],
    [[2, 10000], 0.9772363696692823],
    [[1e-6, 10], 0.500000389108384],
    [[-10, 3], 0.0010641995292070751],
  ];
  for (const [args, want] of tCdfCases) {
    const got = S.tCdf(...args);
    ok(near(got, want), `tCdf(${args.join(', ')})`, [got, want]);
  }
  ok(S.tCdf(Infinity, 5) === 1 && S.tCdf(-Infinity, 5) === 0, 'tCdf at +/-Infinity');

  const tInvCases = [
    [[0.5, 5], 0.0],
    [[0.975, 1], 12.706204736174694],
    [[0.025, 1], -12.706204736174705],
    [[1e-5, 1], -31830.98860790709],
    [[0.9, 0.5], 10.27032441023451],
    [[0.1, 0.5], -10.270324410234506],
    [[0.75, 2], 0.8164965809277261],
    [[0.975, 2], 4.302652729749462],
    [[0.95, 2.5], 2.5582186141359355],
    [[0.975, 5], 2.5705818356363146],
    [[0.001, 10], -4.143700494046589],
    [[0.999, 10], 4.143700494046589],
    [[0.975, 30], 2.0422724563012378],
    [[0.005, 100], -2.6258905214380173],
    [[0.975, 1000], 1.9623390808264083],
    [[0.999999, 100], 5.048830877221446],
    [[0.975, 10000], 1.960201239890626],
  ];
  for (const [args, want] of tInvCases) {
    const got = S.tInv(...args);
    ok(near(got, want), `tInv(${args.join(', ')})`, [got, want]);
  }

  const chi2PdfCases = [
    [[-1, 3], 0.0],
    [[0, 2], 0.5],
    [[0, 3], 0.0],
    [[0.5, 0.5], 0.3037807865950249],
    [[1, 1], 0.24197072451914337],
    [[2, 2], 0.18393972058572114],
    [[3.5, 2.5], 0.1102536788283511],
    [[5, 5], 0.12204152134938738],
    [[10, 10], 0.08773368488392541],
    [[30, 30], 0.05121793333226722],
    [[120, 100], 0.009696332303450699],
    [[1000, 1000], 0.008919133934753128],
    [[10500, 10000], 6.339768571157996e-6],
    [[0.01, 1], 3.9695254747701174],
    [[50, 5], 6.52952772125721e-10],
  ];
  for (const [args, want] of chi2PdfCases) {
    const got = S.chi2Pdf(...args);
    ok(near(got, want), `chi2Pdf(${args.join(', ')})`, [got, want]);
  }
  ok(S.chi2Pdf(0, 1) === Infinity && S.chi2Pdf(0, 0.5) === Infinity && S.chi2Pdf(Infinity, 4) === 0, 'chi2Pdf boundary at 0 (df<2) and Infinity');

  const chi2CdfCases = [
    [[-5, 3], 0.0],
    [[0, 1], 0.0],
    [[0, 5], 0.0],
    [[0.5, 0.5], 0.7436779447314609],
    [[3.841458820694124, 1], 0.9500000000000001],
    [[5.991464547107979, 2], 0.95],
    [[2.5, 2.5], 0.6185287719969266],
    [[11.070497693516351, 5], 0.95],
    [[10, 10], 0.5595067149347879],
    [[43.77297182574219, 30], 0.9500000000000001],
    [[124.34211340400407, 100], 0.9499999999999998],
    [[1000, 1000], 0.5059471461707603],
    [[10233.748897677937, 10000], 0.9500000000000002],
    [[0.001, 1], 0.02522712063003961],
    [[80, 10], 0.999999999999498],
  ];
  for (const [args, want] of chi2CdfCases) {
    const got = S.chi2Cdf(...args);
    ok(near(got, want), `chi2Cdf(${args.join(', ')})`, [got, want]);
  }
  ok(S.chi2Cdf(-1e-12, 2) === 0 && S.chi2Cdf(-Infinity, 2) === 0 && S.chi2Cdf(Infinity, 2) === 1, 'chi2Cdf at x <= 0 and +/-Infinity');

  const chi2InvCases = [
    [[0.5, 0.5], 0.0873476047057468],
    [[1e-5, 0.5], 1.3499395786223446e-20],
    [[0.95, 0.5], 2.4202322748895257],
    [[0.95, 1], 3.841458820694124],
    [[0.01, 1], 0.00015708785790970184],
    [[0.95, 2], 5.991464547107979],
    [[1e-6, 2], 2.0000010000006676e-6],
    [[0.9, 2.5], 5.447880148383694],
    [[0.95, 5], 11.070497693516351],
    [[0.05, 10], 3.9402991361190605],
    [[0.99, 10], 23.209251158954356],
    [[0.95, 30], 43.77297182574219],
    [[0.999, 100], 149.44925277903886],
    [[1e-6, 100], 46.50133071589314],
    [[0.5, 1000], 999.333412403381],
    [[0.95, 1000], 1074.679448803441],
    [[0.95, 10000], 10233.748897677937],
    [[0.05, 10000], 9768.525135667536],
    [[0.99999999, 20], 77.5980150080944],
  ];
  for (const [args, want] of chi2InvCases) {
    const got = S.chi2Inv(...args);
    ok(near(got, want), `chi2Inv(${args.join(', ')})`, [got, want]);
  }
  ok(near(S.chi2Inv(1e-5, 0.5), 1.3499395786223446e-20, 1e-28), 'chi2Inv(1e-5, 0.5) tight tiny quantile');

  /* upper critical values via Inv(1 - alpha) */
  ok(near(S.normInv(1 - 0.025), 1.959963984540054), 'upper critical normInv(1 - 0.025)');
  ok(near(S.tInv(1 - 0.025, 10), 2.2281388519649385), 'upper critical tInv(1 - 0.025, 10)');
  ok(near(S.chi2Inv(1 - 0.05, 5), 11.070497693516351), 'upper critical chi2Inv(1 - 0.05, 5)');

  const binomCases = [
    [[0, 0, 0], 1.0],
    [[0, 0, 1], 1.0],
    [[0, 0, 0.5], 1.0],
    [[0, 5, 0], 1.0],
    [[2, 5, 0], 0.0],
    [[5, 5, 1], 1.0],
    [[3, 5, 1], 0.0],
    [[3, 10, 0.5], 0.1171875],
    [[0, 10, 0.1], 0.34867844009999993],
    [[10, 10, 0.9], 0.3486784401000001],
    [[7, 20, 0.3], 0.1642619852172366],
    [[50, 100, 0.5], 0.07958923738717875],
    [[5, 100, 0.02], 0.035346804727720935],
    [[500, 1000, 0.5], 0.025225018178360804],
    [[5000, 10000, 0.5], 0.007978646139382158],
    [[3, 100000, 1e-5], 0.06131293362163059],
  ];
  for (const [args, want] of binomCases) {
    const got = S.binomPmf(...args);
    ok(near(got, want), `binomPmf(${args.join(', ')})`, [got, want]);
  }
  for (const k of [-1, 11, 2.5, NaN, Infinity, -Infinity]) {
    ok(S.binomPmf(k, 10, 0.5) === 0, `binomPmf(${k}, 10, 0.5) returns 0`);
  }
  let bSum = 0;
  for (let k = 0; k <= 12; k++) bSum += S.binomPmf(k, 12, 0.37);
  ok(near(bSum, 1, 1e-12), 'binomPmf(k, 12, 0.37) sums to 1', bSum);
}

/* ------------------------------------------------------------------ 3. Round-trip Cdf(Inv(p)) === p */
{
  for (const [mu, sd] of [[0, 1], [-3.5, 2.2]]) {
    for (const p of [1e-8, 0.001, 0.025, 0.1, 0.5, 0.9, 0.975, 0.999, 1 - 1e-8]) {
      const got = S.normCdf(S.normInv(p, mu, sd), mu, sd);
      ok(near(got, p, 1e-10), `round-trip norm(${p}, ${mu}, ${sd})`, got);
    }
  }
  for (const df of [0.5, 1, 2, 2.5, 5, 10, 30, 100, 1000]) {
    const ps = df >= 1 ? [1e-6, 0.001, 0.025, 0.1, 0.5, 0.9, 0.975, 0.999, 1 - 1e-6] : [0.001, 0.025, 0.1, 0.5, 0.9, 0.975, 0.999];
    for (const p of ps) {
      const got = S.tCdf(S.tInv(p, df), df);
      ok(near(got, p, 1e-10), `round-trip t(${p}, ${df})`, got);
    }
  }
  for (const df of [0.5, 1, 2, 2.5, 5, 10, 30, 100, 1000, 10000]) {
    for (const p of [1e-6, 0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99, 1 - 1e-6]) {
      const got = S.chi2Cdf(S.chi2Inv(p, df), df);
      ok(near(got, p, 1e-10), `round-trip chi2(${p}, ${df})`, got);
    }
  }
}

/* ------------------------------------------------------------------ 4. Error throws */
{
  for (const badSd of [0, -1, NaN, Infinity, -Infinity]) {
    ok(throws(() => S.normPdf(0, 0, badSd), /sd/), `normPdf throws on sd=${badSd}`);
    ok(throws(() => S.normCdf(0, 0, badSd), /sd/), `normCdf throws on sd=${badSd}`);
    ok(throws(() => S.normInv(0.5, 0, badSd), /sd/), `normInv throws on sd=${badSd}`);
  }
  for (const badP of [0, 1, -0.1, 1.1, NaN, Infinity]) {
    ok(throws(() => S.normInv(badP), /p /), `normInv throws on p=${badP}`);
    ok(throws(() => S.tInv(badP, 5), /p /), `tInv throws on p=${badP}`);
    ok(throws(() => S.chi2Inv(badP, 5), /p /), `chi2Inv throws on p=${badP}`);
  }
  for (const badDf of [0, -3, NaN, Infinity, -Infinity]) {
    ok(throws(() => S.tPdf(0, badDf), /df/), `tPdf throws on df=${badDf}`);
    ok(throws(() => S.tCdf(0, badDf), /df/), `tCdf throws on df=${badDf}`);
    ok(throws(() => S.tInv(0.5, badDf), /df/), `tInv throws on df=${badDf}`);
    ok(throws(() => S.chi2Pdf(1, badDf), /df/), `chi2Pdf throws on df=${badDf}`);
    ok(throws(() => S.chi2Cdf(1, badDf), /df/), `chi2Cdf throws on df=${badDf}`);
    ok(throws(() => S.chi2Inv(0.5, badDf), /df/), `chi2Inv throws on df=${badDf}`);
  }
  for (const badN of [-1, 2.5, NaN, Infinity, -Infinity]) {
    ok(throws(() => S.binomPmf(0, badN, 0.5), /n /), `binomPmf throws on n=${badN}`);
    ok(throws(() => S.binomPmf(100, badN, 0.5), /n /), `binomPmf throws on bad n=${badN} even when k out of range`);
  }
  for (const badP of [-0.01, 1.01, NaN, Infinity]) {
    ok(throws(() => S.binomPmf(0, 5, badP), /p /), `binomPmf throws on p=${badP}`);
    ok(throws(() => S.binomPmf(-1, 5, badP), /p /), `binomPmf throws on bad p=${badP} even when k out of range`);
  }

  /* Extreme-parameter accuracy (L1 review regression cases, verified against SciPy) */
  const zMin = S.normInv(Number.MIN_VALUE);
  ok(Number.isFinite(zMin) && zMin < -38 && near(zMin, -38.4674056171, 1e-6), 'normInv(Number.MIN_VALUE) stays finite and accurate', zMin);
  ok(near(S.chi2Cdf(1e4, 1e4), 0.501880634034, 1e-8), 'chi2Cdf(1e4, 1e4) accurate', S.chi2Cdf(1e4, 1e4));
  ok(near(S.chi2Cdf(1e6, 1e6), 0.500188063197, 1e-8), 'chi2Cdf(1e6, 1e6) accurate', S.chi2Cdf(1e6, 1e6));
  ok(near(S.chi2Cdf(1e8, 1e8), 0.500018806319, 1e-8), 'chi2Cdf(1e8, 1e8) accurate', S.chi2Cdf(1e8, 1e8));
  ok(near(S.chi2Cdf(1e8 + 1e4, 1e8), 0.760257262339, 1e-8), 'chi2Cdf(1e8+1e4, 1e8) accurate', S.chi2Cdf(1e8 + 1e4, 1e8));
  ok(near(S.binomPmf(1, 1e8, 1e-8), 0.367879443011, 1e-8), 'binomPmf(1, 1e8, 1e-8) avoids logGamma cancellation', S.binomPmf(1, 1e8, 1e-8));
  ok(near(S.binomPmf(50, 1e8, 5e-7), 0.056325020406, 1e-8), 'binomPmf(50, 1e8, 5e-7) avoids logGamma cancellation', S.binomPmf(50, 1e8, 5e-7));
  /* Continuity across a = 1e4 (df = 20000) Temme cutoff + upper-tail quantile precision */
  const cBelow = S.chi2Cdf(20200, 19999.999999), cAt = S.chi2Cdf(20200, 20000);
  ok(cAt < cBelow && near(cBelow - cAt, 1.21e-9, 5e-11), 'chi2Cdf monotonic and continuous across df=20000 Temme cutoff', { cBelow, cAt, diff: cAt - cBelow });
  const qHi = S.chi2Inv(1 - Number.EPSILON / 2, 20000);
  ok(near(qHi, 21686.443559786614, 1e-6), 'chi2Inv(1 - EPS/2, 20000) keeps full upper-tail precision', qHi);
}

/* ------------------------------------------------------------------ 5. Fable.geo.cam3d sign unit tests */
{
  const cam0 = G.cam3d({ cx: 300, cy: 400, k: 80 });
  const up = cam0.project([0, 1, 0]);
  ok(near(up[0], 300, 1e-12) && near(up[1], 320, 1e-12) && up[1] < 400 && near(up[2], 0, 1e-12), 'cam3d: project([0,1,0]) sits above cy', up);
  ok(G.cam3d().project([0, 1, 0])[1] < 540, 'cam3d: default project([0,1,0]) sits above default cy=540');

  const pitched = G.cam3d({ pitch: 30, cx: 960, cy: 540, k: 100 });
  const nearPt = pitched.project([0, 0, 1]), farPt = pitched.project([0, 0, -1]);
  ok(nearPt[1] > 540 && near(nearPt[1], 590, 1e-9) && farPt[1] < 540 && near(farPt[1], 490, 1e-9), 'cam3d: +pitch drops near point on screen and lifts far point', { nearPt, farPt });
  ok(near(G.cam3d({ pitch: 0, cx: 960, cy: 540, k: 100 }).project([0, 0, 1])[1], 540, 1e-12), 'cam3d: pitch=0 keeps [0,0,1] at cy');

  const yawed = G.cam3d({ yaw: 30, cx: 960, cy: 540, k: 100 });
  const rightPt = yawed.project([1, 0, 0]), leftPt = yawed.project([-1, 0, 0]);
  ok(rightPt[2] < 0 && near(rightPt[2], -0.5, 1e-9) && leftPt[2] > 0 && near(leftPt[2], 0.5, 1e-9), 'cam3d: +yaw sends right side away (negative depth)', { rightPt, leftPt });
  ok(near(G.cam3d({ yaw: 90 }).project([1, 0, 0])[2], -1, 1e-12), 'cam3d: yaw=90 sends [1,0,0] to depth -1');

  const orthoZ = [2, 0, -2].map((z) => cam0.project([0, 0, z])[2]);
  ok(orthoZ[0] > orthoZ[1] && orthoZ[1] > orthoZ[2], 'cam3d: nearer has larger depth (ortho)', orthoZ);
  const perspCam = G.cam3d({ cx: 960, cy: 540, k: 100, persp: 5 });
  const pNear = perspCam.project([1, 0, 1]), pMid = perspCam.project([1, 0, 0]), pFar = perspCam.project([1, 0, -1]);
  ok(pNear[2] > pMid[2] && pMid[2] > pFar[2] && (pNear[0] - 960) > (pMid[0] - 960) && (pMid[0] - 960) > (pFar[0] - 960), 'cam3d: nearer has larger depth and larger perspective projection', { pNear, pMid, pFar });
}

console.log(`kit: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
