// Riso look fixes: L.axes x.at ('end' | 'under') and the axis flag on its texts, L.card line height for a Q's tail,
// L.num in the paper knock-out, and L.lens sealing what it draws.   node test/look.test.mjs
// Needs Chrome (as smoke.sh does); skips with exit 0 when there is none. The throw-away project is made under
// $FABLE_TMP or the system temp folder and removed at the end; nothing is written inside the plugin.
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }

const BASE = process.env.FABLE_TMP || tmpdir();
mkdirSync(BASE, { recursive: true });
const PROJ = mkdtempSync(join(BASE, 'fable-look-'));
mkdirSync(join(PROJ, 'films'), { recursive: true });
/* a one-beat film only to open a page with the kernel, the riso look and KaTeX loaded; the checks draw on bare stages */
writeFileSync(join(PROJ, 'films', 'host.js'), `(function () {
  Fable.film({ id: 'host', name: 'Host', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
    c.part('x', function () { Fable.look.label(S, 'host', 960, 540); });
  }, beats: [{ say: 'One two three four five.', show: 'x', focus: 'x' }] }] });
})();`);

/* page side: a fresh stage per call, so the same calls give the same marks */
const LIB = `(function () {
  var F = window.Fable;
  window.__look = {
    stage: function (th) { var T = F.themes[th || 'riso']; return { S: F.stage({ theme: T, seed: 7 }), L: T.look }; },
    box: function (b) { return { x: b.x, y: b.y, r: b.x + b.w, b: b.y + b.h }; },
    hit: function (a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; },
    rules: function (S, rule) { return S.lint().filter(function (x) { return x.rule === rule; }); }
  };
})()`;

const { launch } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'chrome.mjs')).href);
const T = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'film.mjs')).href);
let chrome = true;
try {
  const b = await launch();
  try {
    const { pg } = await T.loadFilm(b, T.filmPaths(PROJ, 'host'), { silent: true });
    await pg.eval(LIB);
    const ev = (src) => pg.eval(`(function () { var K = window.__look; ${src} })()`);

    /* ---------------- (1) L.axes x.at */
    const AX = `var bx = { x: 400, y: 200, w: 1000, h: 600 };
      function axes(o) { var s = K.stage(); s.L.axes(s.S, bx, o); return s.S; }`;
    let r = await ev(`${AX}
      var x2 = { dom: [0, 10], ticks: [0, 5, 10], label: 'time' }, y2 = { dom: [0, 1], ticks: [0, 1], label: 'share' };
      var a = axes({ x: x2, y: y2 }), e = axes({ x: Object.assign({ at: 'end' }, x2), y: y2 });
      var n1 = axes({ x: { dom: [0, 10], ticks: [0, 5, 10], label: { tex: 'x' } } }), n1e = axes({ x: { dom: [0, 10], ticks: [0, 5, 10], label: { tex: 'x' }, at: 'end' } });
      var name = a.texts.filter(function (t) { return t.str === 'time'; })[0];
      return { same2: a.svg.outerHTML === e.svg.outerHTML, same1: n1.svg.outerHTML === n1e.svg.outerHTML, len: a.svg.outerHTML.length,
        nameX: name.bb.x, nameCy: name.bb.y + name.bb.h / 2 };`);
    ok(r.same2 && r.same1 && r.len > 1000, "L.axes: no x.at draws the same marks as x.at 'end' (2-D and number line)", r);
    ok(Math.abs(r.nameX - (1400 + 22 + 18)) < 1 && Math.abs(r.nameCy - 800) < 30, 'L.axes: the default x name still sits right of the axis end, on the axis', r);

    /* 'under': 1-D and 2-D, plain and math names, with and without ticks */
    const cases = [
      ['2-D plain', `{ x: { dom: [0, 10], ticks: [0, 5, 10], label: 'time in days', at: 'under' }, y: { dom: [0, 1], ticks: [0, 1], label: 'share' } }`],
      ['2-D math', `{ x: { dom: [0, 10], ticks: [0, 5, 10], label: { tex: '\\\\chi^2' }, at: 'under' }, y: { dom: [0, 1], ticks: [0, 1] } }`],
      ['2-D no ticks', `{ x: { dom: [0, 10], label: 'time', at: 'under' }, y: { dom: [0, 1] } }`],
      ['1-D plain', `{ x: { dom: [0, 10], ticks: [0, 2, 4, 6, 8, 10], label: 'distance', at: 'under' } }`],
      ['1-D math', `{ x: { dom: [0, 10], ticks: [0, 5, 10], label: { tex: '\\\\frac{a}{b}', size: 64 }, at: 'under' } }`],
      ['1-D no ticks', `{ x: { dom: [0, 10], label: { tex: 'x' }, at: 'under' } }`]
    ];
    for (const [nm, o] of cases) {
      r = await ev(`${AX}
        var S = axes(${o}), nums = S.texts.filter(function (t) { return /^[0-9.]+$/.test(t.str) && t.bb.y > bx.y + bx.h; });
        var nm = S.texts.filter(function (t) { return t.bb.y > bx.y + bx.h && !/^[0-9.]+$/.test(t.str); })[0];
        var low = Math.max.apply(null, [bx.y + bx.h + 14].concat(nums.map(function (t) { return t.bb.y + t.bb.h; })));
        return { name: nm.str, math: !!nm.math, x: nm.bb.x, r: nm.bb.x + nm.bb.w, cx: nm.bb.x + nm.bb.w / 2, top: nm.bb.y, low: low, nums: nums.length,
          overlap: K.rules(S, 'textOverlap').length, onLine: K.rules(S, 'textOnLine').length,
          axis: S.texts.every(function (t) { return t.axis === true; }), count: S.texts.length };`);
      ok(r.x >= 400 && r.r <= 1400 && Math.abs(r.cx - 900) < 1, `L.axes x.at 'under' (${nm}): the name is centred under the box and inside it`, r);
      ok(r.top >= r.low + 18 - 0.5 && r.top <= r.low + 18 + 2, `L.axes x.at 'under' (${nm}): the name's top is 18 px below the tick numbers (or marks)`, r);
      ok(r.overlap === 0 && r.onLine === 0, `L.axes x.at 'under' (${nm}): no text on a text or on a line`, r);
      ok(r.axis && r.count >= 1, `L.axes (${nm}): every text it draws carries axis: true`, r);
    }
    r = await ev(`${AX} var S = axes({ x: { dom: [0, 1], ticks: [0, 1], label: 'p' }, y: { dom: [0, 1], ticks: [0, 1], label: { tex: 'y' } } });
      return { n: S.texts.length, axis: S.texts.every(function (t) { return t.axis === true; }) };`);
    ok(r.n === 6 && r.axis, 'L.axes (default 2-D): tick numbers and both names carry axis: true', r);
    for (const v of ["'left'", "''", 'null', '1']) {
      r = await ev(`${AX} try { axes({ x: { dom: [0, 1], label: 't', at: ${v} } }); return 'no throw'; } catch (e) { return e.message; }`);
      ok(r === "L.axes: x.at is 'end' or 'under'", `L.axes: x.at ${v} throws`, r);
    }

    /* ---------------- (2) L.card line height */
    r = await ev(`function card(lines, o) { var s = K.stage(); var b = s.L.card(s.S, lines, o); return { S: s.S, b: b, svg: s.S.svg.outerHTML }; }
      var big = card(['Chi-square', 'test'], { size: 220 }), auto = card(['Chi-square', 'test']), low = card(['Chi-Square', 'TEST'], { size: 220 });
      var plain = card(['Mean', 'value'], { size: 220 }), last = card(['the', 'Chi-square'], { size: 220 });
      function ys(S) { return S.texts.map(function (t) { return Math.round(t.bb.y); }); }
      return { big: K.rules(big.S, 'textOverlap').length, auto: K.rules(auto.S, 'textOverlap').length, low: K.rules(low.S, 'textOverlap').length,
        bigGap: ys(big.S)[1] - ys(big.S)[0], plainGap: ys(plain.S)[1] - ys(plain.S)[0], lastGap: ys(last.S)[1] - ys(last.S)[0] };`);
    ok(r.big === 0 && r.auto === 0 && r.low === 0, "L.card(['Chi-square', 'test']) at size 220 and auto size: no textOverlap", r);
    ok(Math.abs(r.bigGap - 242) <= 1 && Math.abs(r.plainGap - 216) <= 1 && Math.abs(r.lastGap - 216) <= 1, 'L.card: 1.1 line height for a Q over a line; 0.98 without one, or when it is the last line', r);

    /* ---------------- (3) L.num in the paper knock-out */
    for (const th of ['riso', 'riso-night']) {
      r = await ev(`var s = K.stage('${th}'), S = s.S;
        s.L.block(S, 600, 300, 700, 400, { color: 'a2' });
        var b = s.L.num(S, '42', 960, 500, { color: 'paper', on: 'a2' }), t = S.texts[S.texts.length - 1];
        var g = S.svg.querySelectorAll('text'), last = g[g.length - 1];
        var bare = K.stage('${th}'); bare.L.num(bare.S, '42', 960, 500, { color: 'paper' });
        return { plates: b.plates, texts: S.texts.length, nodes: g.length, fill: last.querySelector('tspan').getAttribute('fill'), paper: S.col('paper'),
          blend: last.parentNode.style.mixBlendMode || '', tex: last.parentNode.getAttribute('filter') || '', low: K.rules(S, 'lowContrast').length,
          bareLow: K.rules(bare.S, 'lowContrast').length };`);
      ok(r.plates === 1 && r.texts === 1 && r.nodes === 1, `L.num paper (${th}): one plate, one text`, r);
      ok(r.blend === '' && r.tex === '' && /^#/.test(r.fill) && r.fill !== r.paper, `L.num paper (${th}): the knock-out colour, no blend, no texture`, r);
      ok(r.low === 0, `L.num paper on 'a2' (${th}): 0 lowContrast`, r);
      ok(r.bareLow === 1, `L.num paper without on (${th}): still lowContrast on the paper`, r);
    }
    r = await ev(`var out = {}; ['a2', 'a1', 'mix'].forEach(function (c) { var s = K.stage(); out[c] = s.L.num(s.S, '7', 960, 540, { color: c }).plates + ':' + s.S.svg.querySelectorAll('text').length; });
      var s2 = K.stage(), c2 = s2.L.card(s2.S, ['One', 'card'], { color: 'paper', on: 'a2' });
      return { ink: out, cardLow: K.rules(s2.S, 'lowContrast').length, cardText: s2.S.svg.querySelectorAll('text').length };`);
    ok(r.ink.a2 === '2:2' && r.ink.a1 === '2:2' && r.ink.mix === '2:2', 'L.num: ink numerals keep two plates', r);
    ok(r.cardLow === 0 && r.cardText === 2, "L.card color 'paper' forwards on to L.num: one plate a line, 0 lowContrast", r);

    /* ---------------- (4) L.lens seals what it draws */
    r = await ev(`var s = K.stage(), S = s.S, calls = [], q = S.quiet;
      S.quiet = function (fn, bb, seal) { calls.push({ n: arguments.length, seal: seal, bb: !!bb }); return q.apply(this, arguments); };
      var drew = 0, w = s.L.lens(S, { at: [600, 500], r: 30, to: [1200, 500], R: 150 }, function (Z) { drew = Z.len(2); });
      return { calls: calls, drew: drew, w: Math.round(w.w) };`);
    ok(r.calls.length === 1 && r.calls[0].n === 3 && r.calls[0].seal === true && r.calls[0].bb, 'L.lens: S.quiet(fn, box of the window, true)', r);
    ok(r.drew === 10 && r.w === 308, 'L.lens: Z.len scales by R / r; the window box is unchanged', r);
  } finally { await b.close(); }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`look test: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL look in Chrome: ' + (e && e.stack || e)); }
}
if (!process.env.FABLE_KEEP) rmSync(PROJ, { recursive: true, force: true }); else console.log(PROJ);
console.log(chrome ? `look test: ${n - bad}/${n} pass` : 'look test: 0 run (no Chrome)');
process.exit(bad ? 1 : 0);
