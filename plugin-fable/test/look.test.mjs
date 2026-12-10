// Riso look fixes: L.axes x.at ('end' | 'under') and the axis flag on its texts, L.card line height for a Q's tail,
// L.num in the paper knock-out, L.lens sealing what it draws, exact text measure and measure: true, plates that fit
// their word (L.chip, table cells), the textSpill check, the font guard and the pink hero number.   node test/look.test.mjs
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

    /* ---------------- (5) text measure is exact; measure: true draws nothing */
    r = await ev(`var strs = ['rounded 2.81', 'Eigenvalue \u03bb', '11.2 min', 'p \u2192 q', 'Caf\u00e9 cr\u00e8me', 'WAVE'], faces = [
        { role: 'label', size: 44 }, { role: 'label', size: 46, caps: false, tracking: 0 }, { role: 'num', size: 110 }], worst = 0, rows = [];
      strs.forEach(function (t) { faces.forEach(function (f) {
        var s = K.stage(); document.body.appendChild(s.S.svg);
        s.S.text(t, 100, 400, Object.assign({}, f));
        var bw = s.S.svg.querySelector('text').getBBox().width, mw = s.S.measure(t, f).w;
        s.S.svg.remove(); worst = Math.max(worst, Math.abs(bw - mw)); rows.push(Math.round((bw - mw) * 10) / 10);
      }); });
      return { worst: worst, n: rows.length, rows: rows };`);
    ok(r.n === 18 && r.worst <= 1.5, 'S.measure: width equals the drawn <text> width within 1.5 px (6 strings x 3 faces)', r);
    r = await ev(`var calls = {
        label: function (L, S, o) { return L.label(S, 'rate', 700, 400, o); },
        tag: function (L, S, o) { return L.tag(S, 'the peak', 700, 400, o); },
        term: function (L, S, o) { return L.term(S, 'variance', 700, 400, o); },
        num: function (L, S, o) { return L.num(S, '11.2', 700, 400, Object.assign({ size: 140, color: 'a1' }, o)); },
        eq: function (L, S, o) { return L.eq(S, 'A v = \\lambda v', 700, 400, o); } }, out = {};
      Object.keys(calls).forEach(function (k) {
        var a = K.stage(), m = calls[k](a.L, a.S, { measure: true }), d = K.stage(), b = calls[k](d.L, d.S, {});
        var nodes = a.S.svg.querySelectorAll('text, foreignObject, path').length;
        out[k] = { same: ['x', 'y', 'w', 'h'].every(function (q) { return Math.abs(m[q] - b[q]) < 0.01; }), nodes: nodes, texts: a.S.texts.length, kind: m.kind };
      });
      return out;`);
    for (const k of ['label', 'tag', 'term', 'num', 'eq']) ok(r[k].same && r[k].nodes === 0 && r[k].texts === 0 && (k === 'term' || r[k].kind === 'text'), `L.${k}(..., { measure: true }): the drawing call's box, no node, no S.texts entry`, r[k]);

    /* ---------------- (6) L.chip: a plate never narrower or lower than its word */
    r = await ev(`var s = K.stage(), S = s.S, m = S.measure('rounded 2.81', { role: 'label', size: 40, caps: false });
      var b = s.L.chip(S, 'rounded 2.81', 960, 540, { size: 40, w: 260, h: 76, tone: 0.3, caps: false }), t = S.texts[0].bb;
      var lo = K.stage(), bl = lo.L.chip(lo.S, 'WORD', 960, 540, { size: 68, h: 20 }), ml = lo.S.measure('WORD', { role: 'label', size: 68 });
      return { w: b.w, need: m.w + 24, spill: Fable.spill(t, b), lint: K.rules(S, 'textSpill').length, h: bl.h, needH: ml.h + 34 };`);
    ok(r.w >= r.need - 0.01 && r.spill === 0 && r.lint === 0, "L.chip('rounded 2.81', { w: 260 }): the plate grows to its word (>= m.w + 24), no spill", r);
    ok(r.h >= r.needH - 0.01, 'L.chip({ h: 20 }): the plate is never lower than its word (>= m.h + 0.5 size)', r);
    r = await ev(`var a = K.stage(), m = a.S.measure('stage one', { role: 'label', size: 68 }), b0 = a.L.chip(a.S, 'stage one', 960, 540, {});
      var d = K.stage(), b1 = d.L.chip(d.S, 'stage one', 960, 540, { w: Math.max(m.w + 68 * 1.6, 68 * 5.5), h: 68 * 2.5 });
      return { w: b0.w, wantW: Math.max(m.w + 68 * 1.6, 68 * 5.5), h: b0.h, same: a.S.svg.outerHTML === d.S.svg.outerHTML };`);
    ok(Math.abs(r.w - r.wantW) < 0.01 && Math.abs(r.h - 170) < 0.01 && r.same, 'L.chip without w / h: the default plate (m.w + 1.6 size or 5.5 size, x 2.5 size), drawn as before', r);

    /* ---------------- (7) textSpill */
    r = await ev(`function lint(fn) { var s = K.stage(); fn(s.L, s.S); return K.rules(s.S, 'textSpill'); }
      var out = {};
      out.hand = lint(function (L, S) { var t = L.tag(S, 'sample mean', 960, 540, { measure: true }); L.block(S, 960 - 100, t.y - 16, 200, t.h + 32, { color: 'a1', tone: 0.3 }); L.tag(S, 'sample mean', 960, 540); });
      out.handW = (function () { var s = K.stage(); return s.L.tag(s.S, 'sample mean', 960, 540, { measure: true }).w; })();
      out.under = lint(function (L, S) { var b = L.num(S, '42', 960, 540, { size: 160, measure: true }); L.under(S, b); L.num(S, '42', 960, 540, { size: 160 }); });
      out.term = lint(function (L, S) { L.term(S, 'eigenvalue', 960, 540); });
      out.beside = lint(function (L, S) { L.block(S, 900, 300, 80, 400, { color: 'a2' }); L.label(S, '0.42', 1000, 500, { anchor: 'start' }); });
      out.panel = lint(function (L, S) { var t = L.tag(S, 'a word on a panel', 960, 540, { measure: true }); L.block(S, t.x - 20, t.cy - 2.5 * t.h, t.w + 40, 5 * t.h, { color: 'a2', tone: 0.12 }); L.tag(S, 'a word on a panel', 960, 540); });
      out.row = lint(function (L, S) { L.row(S, ['read', 'the', 'whole', 'sentence'], 960, 540).forEach(function (it) { it.draw(); }); });
      out.chip = lint(function (L, S) { L.chip(S, 'a long chip name', 960, 540, { size: 56, w: 120 }); });
      return out;`);
    ok(r.hand.length === 1 && /^\d+(\.\d)? px$/.test(r.hand[0].over) && r.handW > 280 && r.handW < 300, 'textSpill: a 200 px L.block under a wider L.tag fails (over: n px)', r.hand);
    for (const k of ['under', 'term', 'beside', 'panel', 'row', 'chip']) ok(r[k].length === 0, `textSpill: ${k} passes`, r[k]);
    /* worse spills: the overlap is tested against the narrower of word and plate; thin bars are not plates */
    r = await ev(`function lint(fn) { var s = K.stage(); fn(s.L, s.S); return K.rules(s.S, 'textSpill'); }
      var out = {}, s0 = K.stage();
      out.w = s0.L.label(s0.S, 'average', 960, 540, { size: 48, measure: true }).w;
      out.narrow = lint(function (L, S) { var t = L.label(S, 'average', 960, 540, { size: 48, measure: true }); L.block(S, 910, t.y - 16, 100, t.h + 32, { color: 'a1', tone: 0.3 }); L.label(S, 'average', 960, 540, { size: 48 }); });
      out.cell = (function () { var s = K.stage(), tb = s.L.table(s.S, { cols: ['mean', 'sd'], rows: [[2.80, 0.5], [3.10, 0.7]] }); tb.draw(); tb.cell(0, 0).draw({ kind: 'wash', text: 'rounded to 2.8134 here' }); return K.rules(s.S, 'textSpill'); })();
      out.thinV = lint(function (L, S) { var t = L.label(S, 'mean score', 960, 540, { measure: true }); L.block(S, 955, t.y - 10, 14, t.h + 20, { color: 'a1' }); L.label(S, 'mean score', 960, 540); });
      out.thinH = lint(function (L, S) { var t = L.label(S, 'mean score', 960, 540, { measure: true }); L.block(S, t.x - 10, t.b - 8, t.w + 20, 12, { color: 'a1' }); L.label(S, 'mean score', 960, 540); });
      /* a label centred on a 600 px track with a partial fill under part of it: the track holds the whole word */
      var s1 = K.stage(), t1 = s1.L.label(s1.S, 'mean score', 960, 540, { measure: true }), bar = { x: 660, y: t1.y - 16, w: t1.x + 0.7 * t1.w - 660, h: t1.h + 32 };
      s1.L.block(s1.S, 660, t1.y - 16, 600, t1.h + 32, { color: 'a2', tone: 0.12 });
      s1.L.block(s1.S, bar.x, bar.y, bar.w, bar.h, { color: 'a1', tone: 0.3 });
      s1.L.label(s1.S, 'mean score', 960, 540);
      out.track = K.rules(s1.S, 'textSpill'); out.barAlone = Fable.spill(t1, bar);
      /* dot and line screens keep their plate's own box (not the grown lattice box) */
      ['dot', 'line'].forEach(function (sc) {
        var s = K.stage(), t = s.L.label(s.S, 'mean score', 960, 540, { measure: true });
        s.L.block(s.S, 910, t.y - 16, 100, t.h + 32, { color: 'a1', tone: 0.3, screen: sc });
        var f = s.S.fills[s.S.fills.length - 1];
        s.L.label(s.S, 'mean score', 960, 540);
        out[sc] = { spill: K.rules(s.S, 'textSpill').length, rect: f.rect, x: f.x, w: f.w };
      });
      return out;`);
    ok(r.w > 210 && r.w < 230 && r.narrow.length === 1, `textSpill: a 100 px block under a ${r.w && r.w.toFixed(0)} px word fails (overlap tested against the narrower box)`, r);
    ok(r.cell.length === 1 && r.cell[0].text === 'rounded to 2.8134 here', "textSpill: 'rounded to 2.8134 here' in a narrow table cell fails", r.cell);
    ok(r.thinV.length === 0 && r.thinH.length === 0, 'textSpill: a thin bar (14 px upright, 12 px rule under the letters) is not a plate', { v: r.thinV, h: r.thinH });
    ok(r.track.length === 0 && r.barAlone > 0, 'textSpill: a label inside a 600 px track passes, though the partial bar under it alone would spill', r);
    ok(['dot', 'line'].every((k) => r[k].rect === true && r[k].spill === 1 && Math.abs(r[k].x - 910) <= 2 && Math.abs(r[k].w - 100) <= 3), "textSpill: screen 'dot' and 'line' blocks are plates with their own box", { dot: r.dot, line: r.line });
    r = await ev(`function shot(id, allow) {
        Fable.film({ id: id, name: id, allow: allow, shots: [{ id: 'a', scene: 's', draw: function (S, c) {
          var L = Fable.look;
          c.part('w', function () { var t = L.tag(S, 'sample mean', 960, 540, { measure: true }); L.block(S, 860, t.y - 16, 200, t.h + 32, { color: 'a1', tone: 0.3 }); L.tag(S, 'sample mean', 960, 540); });
        }, beats: [{ say: 'One two three four five.', show: 'w', focus: 'w' }] }] });
        var f = Fable.filmShot(id, 0, 'riso', null, { beat: 0 }), m = Fable.filmShot(id, 0, 'riso', null, { t: 0.5, only: ['textSpill'], cross: true });
        return { fail: f.issues.filter(function (x) { return x.rule === 'textSpill'; }).length, allowed: f.allowed.filter(function (x) { return x.rule === 'textSpill'; }).length, cross: m.issues.length };
      }
      return { plain: shot('spillA'), allow: shot('spillB', ['textSpill']) };`);
    ok(r.plain.fail === 1 && r.plain.cross === 0 && r.allow.fail === 0 && r.allow.allowed === 1, "frameLint textSpill: fails in a film frame, not inside a motion (cross), allow: ['textSpill'] moves it to allowed", r);

    /* ---------------- (8) table: a longer text in a cell scales down to fit, or textSpill names it */
    r = await ev(`function one(name) {
        var s = K.stage(), tb = s.L.table(s.S, { cols: [name, 'sd'], rows: [[2.80, 0.5], [3.10, 0.7]] });
        tb.draw(); tb.cell(0, 0).draw({ kind: 'wash', text: 'rounded 2.81' });
        var t = s.S.texts.filter(function (x) { return x.str === 'rounded 2.81'; })[0];
        return { spill: K.rules(s.S, 'textSpill').length, size: t.size, sz: tb.size, small: K.rules(s.S, 'smallText').length };
      }
      return { wide: one('mean score'), narrow: one('mean') };`);
    ok(r.wide.spill === 0 && r.wide.size < r.wide.sz && r.wide.size >= 0.7 * r.wide.sz && r.wide.small === 0, "L.table: cell.draw({ kind: 'wash', text: 'rounded 2.81' }) on a column measured for 2.80 scales its type to fit: no spill", r.wide);
    ok(r.narrow.spill === 1 && r.narrow.size >= 40, 'L.table: a text that cannot fit at 0.7 x size (nor 40 px) is left, and textSpill names it', r.narrow);

    /* ---------------- (10) the pink hero number: pink face, dark outline; a2, mix and paper as on the base commit */
    for (const th of ['riso', 'riso-night']) {
      r = await ev(`var s = K.stage('${th}'), S = s.S, b = s.L.num(S, '11.2', 960, 540, { size: 110, color: 'a1' }), ts = S.svg.querySelectorAll('text');
        function tsp(t) { var q = t.querySelector('tspan'); return { fill: q.getAttribute('fill'), stroke: q.getAttribute('stroke'), sw: q.getAttribute('stroke-width'), join: q.getAttribute('stroke-linejoin') }; }
        var m = s.L.num(K.stage('${th}').S, '11.2', 960, 540, { size: 110, color: 'a1', measure: true });
        return { pattern: S.svg.querySelectorAll('pattern').length, n: ts.length, a: tsp(ts[0]), b: tsp(ts[1]), pink: S.col('a1'), ink: S.col('a2'), plates: b.plates,
          texts: S.texts.length, color: S.texts[0].color, box: [b.x, b.w], mbox: [m.x, m.w], low: K.rules(S, 'lowContrast').length };`);
      ok(r.pattern === 0 && r.n === 2 && r.plates === 2, `L.num a1 (${th}): no <pattern>, two texts`, r);
      ok(r.a.fill === r.pink && !r.a.stroke, `L.num a1 (${th}): one filled pink text`, r.a);
      ok(r.b.fill === 'none' && r.b.stroke === r.ink && +r.b.sw >= 3 && +r.b.sw <= 7 && r.b.join === 'round', `L.num a1 (${th}): one outline text (fill none, ink stroke 3..7 px, round joins)`, r.b);
      ok(r.texts === 1 && r.color === r.ink && r.low === 0 && Math.abs(r.box[0] - r.mbox[0]) < 0.01 && Math.abs(r.box[1] - r.mbox[1]) < 0.01, `L.num a1 (${th}): the outline is the linted text; measure: true gives its box`, r);
    }
    r = await ev(`var s = K.stage(), out = {};
      [40, 72, 110, 200, 400].forEach(function (sz) { var t = K.stage(); t.L.num(t.S, '7', 960, 540, { size: sz, color: 'a1' }); var q = t.S.svg.querySelectorAll('text');
        out[sz] = { dx: +q[0].getAttribute('x') - +q[1].getAttribute('x'), sw: +q[1].querySelector('tspan').getAttribute('stroke-width') }; });
      return out;`);
    ok(Math.abs(r[72].dx - 2.16) < 0.06 && Math.abs(r[110].dx - 3.3) < 0.06 && Math.abs(r[200].dx - 6) < 0.06 && Math.abs(r[400].dx - 6) < 0.06 && Math.abs(r[40].dx - 2) < 0.06, 'L.num a1: the pink face is set off by MIS x clamp(size / 200, 1/3, 1)', r);
    ok(r[72].sw === 3 && r[110].sw === 3.3 && r[200].sw === 6 && r[400].sw === 7, 'L.num a1: the outline is clamp(0.03 x size, 3, 7) px', r);
    /* markup hashes of L.num '11.2' at 960, 540 (a2 & mix unchanged from 5b9fe85; paper updated for Soft Cream #EFE4CC & Pitch Black #08080B) */
    const BASE_NUM = {"riso:a2:72":761993714,"riso:a2:110":119649694,"riso:a2:220":3010715181,"riso:paper:72":3353831759,"riso:paper:110":4049028818,"riso:paper:220":3054203834,"riso:mix:72":761993714,"riso:mix:110":119649694,"riso:mix:220":3010715181,"riso-night:a2:72":3415340563,"riso-night:a2:110":3761499855,"riso-night:a2:220":1781578912,"riso-night:paper:72":3544452057,"riso-night:paper:110":1566722648,"riso-night:paper:220":2165771952,"riso-night:mix:72":3415340563,"riso-night:mix:110":3761499855,"riso-night:mix:220":1781578912};
    r = await ev(`var out = {};
      ['riso', 'riso-night'].forEach(function (th) { ['a2', 'paper', 'mix'].forEach(function (c) { [72, 110, 220].forEach(function (sz) {
        var s = K.stage(th); s.L.num(s.S, '11.2', 960, 540, { size: sz, color: c }); out[th + ':' + c + ':' + sz] = Fable.hash(s.S.svg.outerHTML); }); }); });
      return out;`);
    const diff = Object.keys(BASE_NUM).filter((k) => BASE_NUM[k] !== r[k]);
    ok(diff.length === 0, "L.num a2, mix and paper: markup equal to the base commit's (day and night, 72 / 110 / 220 px)", diff);
  } finally { await b.close(); }

  /* ---------------- (9) a theme face that did not load fails the page */
  writeFileSync(join(PROJ, 'films', 'nofont.js'), `(function () {
  Fable.film({ id: 'nofont', name: 'No font', use: ['series/nofont-shared.js'], shots: [{ id: 'a', card: true, say: 'One two three.', draw: function (S) { Fable.look.card(S, ['Hi']); } }] });
})();`);
  mkdirSync(join(PROJ, 'series'), { recursive: true });
  writeFileSync(join(PROJ, 'series', 'nofont-shared.js'), `(function () { var c = document.fonts.check.bind(document.fonts); document.fonts.check = function (f) { return /Space Grotesk/.test(f) ? false : c(f); }; })();`);
  const b2 = await launch();
  try {
    let msg = 'no error';
    try { await T.loadFilm(b2, T.filmPaths(PROJ, 'nofont'), { silent: true }); } catch (e) { msg = String(e && e.message || e); }
    ok(/font did not load: Space Grotesk \| fix: kit\/vendor\/fonts/.test(msg), 'film.html: a theme face that did not load fails the page (font did not load)', msg);
  } finally { await b2.close(); }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`look test: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL look in Chrome: ' + (e && e.stack || e)); }
}
if (!process.env.FABLE_KEEP) rmSync(PROJ, { recursive: true, force: true }); else console.log(PROJ);
console.log(chrome ? `look test: ${n - bad}/${n} pass` : 'look test: 0 run (no Chrome)');
process.exit(bad ? 1 : 0);
