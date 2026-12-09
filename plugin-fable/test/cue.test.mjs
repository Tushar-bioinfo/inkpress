// The film cue: the target picks the mark (words and math = underline, lines = stroke wash, a spot = box wash, a filled
// figure = no mark), travel and
// cross-fades between marks, spots that register themselves (L.table, L.eqRow), cue: false / a beat's name, the
// cueMissing and cueSkipped checks, and the cue kept out of saidNotShown and fable strip --moving.   node test/cue.test.mjs
// Needs Chrome (as smoke.sh does); skips with exit 0 when there is none. The throw-away project is made under
// $FABLE_TMP or the system temp folder and removed at the end; nothing is written inside the plugin.
import { writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }

const BASE = process.env.FABLE_TMP || tmpdir();
mkdirSync(BASE, { recursive: true });
const PROJ = mkdtempSync(join(BASE, 'fable-cue-'));
mkdirSync(join(PROJ, 'films'), { recursive: true });
/* the host film glides an underline from term to term (for __film.mark); the other films are defined on the page */
writeFileSync(join(PROJ, 'films', 'cuehost.js'), `(function () {
  Fable.film({ id: 'cuehost', name: 'Host', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
    var L = Fable.look, row = L.eqRow(S, ['A', 'v', '=', '\\\\lambda', 'v'], 960, 540, { size: 200 });
    ['eq:A', 'eq:v1', 'eq:eq', 'eq:lam', 'eq:v2'].forEach(function (nm, k) { c.part(nm, function () { row[k].draw(); }); });
  }, beats: [{ say: 'This is the matrix A.', show: 'eq', focus: 'eq:A' }, { say: 'It acts on the vector v.', focus: 'eq:v1' }] }] });
})();`);

/* page side: films for the checks and small readers of the cue layer */
const LIB = `(function () {
  var F = window.Fable, L = F.themes.riso.look;
  function tri(S, c) {   /* an equation, an arrow, a chip and a table: one part each */
    c.part('eq', function () { L.eq(S, 'A v = \\\\lambda v', 560, 220, { size: 96 }); });
    c.part('arrow', function () { L.arrow(S, 1100, 380, 1500, 200, { color: 'a2' }); });
    c.part('chip', function () { L.chip(S, 'stage', 560, 520, { size: 56 }); });
    c.part('tb', function () { L.table(S, { cols: ['hours', 'score'], rows: [[2, 52], [4, 61], [9, 90]], cx: 1300, cy: 720, size: 48 }).draw(); });
    c.part('row', function () { L.eqRow(S, ['a', '+', 'b', '=', 'c'], 560, 880, { size: 96 }).draw(); });
  }
  var B = function (say, o) { return Object.assign({ say: say }, o || {}); };
  window.__cue = {
    tri: tri,
    def: function (id, extra, beats, shotExtra) {
      if (F.films[id]) return id;
      F.film(Object.assign({ id: id, name: id, shots: [Object.assign({ id: 'a', scene: 's', draw: tri, beats: beats }, shotExtra || {})] }, extra || {}));
      return id;
    },
    B: B,
    at: function (id, o) { return F.filmShot(id, 0, o.theme || 'riso', null, Object.assign({ lint: false }, o)); },
    layer: function (res) {
      var g = res.S.svg.querySelector('g.shot > g.cue');
      if (!g) return null;
      var runs = Array.prototype.filter.call(g.querySelectorAll('g'), function (x) { return x.querySelector('path'); });
      return { first: g.parentNode.firstChild === g, runs: runs.map(function (r) {
        var p = r.querySelector('path');
        return { op: r.getAttribute('opacity') ? +r.getAttribute('opacity') : 1, fill: p.getAttribute('fill'), stroke: p.getAttribute('stroke'), cap: p.getAttribute('stroke-linecap'),
          paths: r.querySelectorAll('path').length, d: p.getAttribute('d'),
          all: Array.prototype.map.call(r.querySelectorAll('path'), function (q) { return { fill: q.getAttribute('fill'), stroke: q.getAttribute('stroke'), cap: q.getAttribute('stroke-linecap'), d: q.getAttribute('d') }; }) };
      }) };
    },
    cueTimes: function (id) { var tl = F.filmTimeline(id); return tl.runs.reduce(function (a, r) { return a.concat(r.ev.filter(function (e) { return e.kind === 'cue'; }).map(function (e) { return e.t; })); }, []); }
  };
})()`;

const { launch } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'chrome.mjs')).href);
const T = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'film.mjs')).href);
let chrome = true;
try {
  const b = await launch();
  try {
    const { pg } = await T.loadFilm(b, T.filmPaths(PROJ, 'cuehost'), { silent: true });
    await pg.eval(LIB);
    const ev = (src) => pg.eval(`(function () { var K = window.__cue, F = window.Fable; ${src} })()`);

    /* ---------------- (1) the class picks the mark */
    let r = await ev(`var id = K.def('cls', {}, [K.B('One two three four five.', { show: ['eq', 'arrow', 'chip', 'tb', 'row'], focus: 'eq' }),
        K.B('Six seven eight nine ten.', { focus: 'arrow' }), K.B('One two three four five.', { focus: 'chip' }), K.B('Six seven eight nine ten.', { focus: 'tb' }),
        K.B('One two three four five.', { cue: 'tb:col:0' })]);
      var out = {};
      [0, 1, 2, 3, 4].forEach(function (m) { var res = K.at(id, { beat: m }), l = K.layer(res); out[m] = { cue: res.cue, layer: l }; });
      return out;`);
    ok(r[0].cue && r[0].cue.cls === 'text', 'class: an L.eq part is text', r[0].cue);
    ok(r[1].cue && r[1].cue.cls === 'stroke', 'class: an L.arrow part is stroke (its head fill does not count)', r[1].cue);
    ok(r[2].cue === null && !r[2].layer, 'class: an L.chip part is a figure (no cue)', r[2].cue);
    ok(r[3].cue === null && !r[3].layer, 'class: a drawn L.table part is a figure (no cue)', r[3].cue);
    ok(r[4].cue && r[4].cue.cls === 'region', 'class: a table spot (tb:col:0) is region', r[4].cue);
    const t0 = r[0].layer, t1 = r[1].layer, t2 = r[4].layer;
    ok(t0 && t0.first && t0.runs.length === 1 && t0.runs[0].fill.toLowerCase() === '#ff4f8b' && t0.runs[0].op === 1 && !t0.runs[0].stroke, 'mark: text = one flat pink path, first child of the shot group', t0);
    ok(t2 && t2.runs.length === 1 && t2.runs[0].op > 0.05 && t2.runs[0].op < 0.3 && !t2.runs[0].stroke, 'mark: region = one low-opacity fill', t2);
    ok(t1 && t1.runs.length === 1 && t1.runs[0].cap === 'round' && t1.runs[0].fill === 'none' && t1.runs[0].op < 0.3, 'mark: a line = one round-capped low-opacity stroke', t1);

    /* ---------------- (2) travel: underline glides to underline; underline to wash cross-fades, never morphs */
    r = await ev(`var id = K.def('trav', {}, [K.B('One two three four five.', { show: ['eq', 'tb', 'row'], focus: 'row:0' }),
        K.B('Six seven eight nine ten.', { focus: 'row:2' }), K.B('One two three four five.', { cue: 'tb:col:0' }), K.B('Six seven eight nine ten.', { focus: 'row:4' })]);
      var ts = K.cueTimes(id), out = { ts: ts, glide: [], mix: [], back: [] };
      function bar(t) { var res = K.at(id, { t: t }), l = K.layer(res); var m = l && l.runs[0].d.match(/^M([\\d.-]+)/); return { mode: res.cue && res.cue.mode, x: m ? +m[1] : null, runs: l ? l.runs.length : 0 }; }
      [0, 0.06, 0.12, 0.2, 0.3, 0.42, 0.6].forEach(function (d) { out.glide.push(bar(ts[1] + d)); });
      [0.12, 0.2, 0.35, 0.6].forEach(function (d) { var res = K.at(id, { t: ts[2] + d }), l = K.layer(res); out.mix.push({ mode: res.cue.mode, cls: res.cue.cls, from: res.cue.from, runs: l ? l.runs.map(function (x) { return x.op; }) : [] }); });
      [0.12, 0.35].forEach(function (d) { var res = K.at(id, { t: ts[3] + d }), l = K.layer(res); out.back.push({ mode: res.cue.mode, runs: l ? l.runs.map(function (x) { return x.op; }) : [] }); });
      return out;`);
    const xs = r.glide.map((g) => g.x);
    ok(r.glide.slice(0, 6).every((g) => g.mode === 'glide' && g.runs === 1) && xs.every((x, k) => k === 0 || x >= xs[k - 1] - 0.01) && xs[5] - xs[0] > 50, 'travel: text to text glides; the bar x moves one way over 0.42 s', r.glide);
    ok(Math.abs(xs[5] - xs[6]) < 0.01, 'travel: the bar rests after 0.42 s', xs);
    ok(r.mix[0].mode === 'fade' && r.mix[0].cls === 'region' && r.mix[0].from === 'text' && r.mix[0].runs.length === 2, 'mixed: underline to wash at 0.12 s = two marks (the old fades, the new enters)', r.mix[0]);
    ok(r.mix[2].runs.length === 1 && r.mix[3].runs.length === 1 && r.mix.every((m) => m.mode !== 'glide'), 'mixed: one mark after 0.30 s; never a glide between a bar and a box', r.mix);
    ok(r.back[0].mode === 'fade' && r.back[0].runs.length === 2 && r.back[1].runs.length === 1, 'mixed: wash to underline = the wash fades, the underline draws in', r.back);

    /* ---------------- (3) spots */
    r = await ev(`var id = K.def('spots', {}, [K.B('One two three four five.', { show: ['eq', 'tb', 'row'], focus: 'tb', cue: 'tb:col:0' }),
        K.B('Six seven eight nine ten.', { cue: 'tb:row:1' }), K.B('One two three four five.', { cue: 'tb:cell:1,0' }), K.B('Six seven eight nine ten.', { focus: 'row', cue: 'row:2' }),
        K.B('One two three four five.', { cue: 'tb:col:9' })]);
      var res = K.at(id, { beat: 0 }), names = Object.keys(res.S.spots), out = { names: names, cues: [] };
      [0, 1, 2, 3].forEach(function (m) { var q = K.at(id, { beat: m }); out.cues.push(q.cue && { name: q.cue.name, cls: q.cue.cls }); });
      out.lint = F.filmBeatLint(id, 0, 4, 'riso').issues;
      out.ok = F.filmBeatLint(id, 0, 1, 'riso').issues;
      return out;`);
    ok(['tb:col:0', 'tb:row:1', 'tb:cell:1,0', 'tb:head', 'row:2'].every((k) => r.names.includes(k)), 'spots: tb:col:0, tb:row:1, tb:cell:1,0, tb:head and eqRow row:2 register themselves', r.names);
    ok(r.cues[0].cls === 'region' && r.cues[1].name === 'tb:row:1' && r.cues[2].cls === 'region' && r.cues[3].cls === 'text', 'spots: a beat cue aims at them (table places wash, eqRow terms underline)', r.cues);
    ok(r.lint.length === 1 && r.lint[0].rule === 'cueMissing' && /names in this shot: .*tb:col:0/.test(r.lint[0].fix) && r.ok.length === 0, "cueMissing: cue 'tb:col:9' fails, with the names in this shot", r.lint);

    /* ---------------- (4) off */
    r = await ev(`var beats = function (o) { return [K.B('One two three four five.', Object.assign({ show: ['eq', 'chip'], focus: 'eq' }, o || {})), K.B('Six seven eight nine ten.', { focus: 'chip' })]; };
      function has(id, m) { return !!K.layer(K.at(id, { beat: m == null ? 0 : m })); }
      var out = {};
      out.film = has(K.def('offF', { cue: false }, beats()));
      out.shot = has(K.def('offS', {}, beats(), { cue: false }));
      out.beat = has(K.def('offB', {}, beats({ cue: false })));
      out.name = has(K.def('offN', { cue: false }, beats({ cue: 'eq' })));
      out.on = has(K.def('onA', { cue: false }, beats(), { cue: true }));
      out.nul = has(K.def('offNull', {}, [K.B('One two three four five.', { show: ['eq', 'chip'], focus: 'eq' }), K.B('Six seven eight nine ten.', { focus: null })]), 1);
      out.three = has(K.def('off3', {}, [K.B('One two three four five.', { show: ['eq', 'chip', 'arrow'], focus: ['eq', 'chip', 'arrow'] })]));
      out.big = has(F.films.offBig ? 'offBig' : (F.film({ id: 'offBig', name: 'b', shots: [{ id: 'a', draw: function (S, c) { c.part('p', function () { c.spot('p', Fable.look.block(S, 200, 150, 1500, 800, { color: 'a2', tone: 0.2 })); }); }, beats: [K.B('One two three four five.', { show: 'p', cue: 'p' })] }] }), 'offBig'));
      out.bigWarn = F.filmBeatLint(F.films.offBigN ? 'offBigN' : (F.film({ id: 'offBigN', name: 'b', shots: [{ id: 'a', draw: function (S, c) { c.part('p', function () { c.spot('p', Fable.look.block(S, 200, 150, 1500, 800, { color: 'a2', tone: 0.2 })); }); }, beats: [K.B('One two three four five.', { show: 'p', focus: 'p', cue: 'p' })] }] }), 'offBigN'), 0, 0, 'riso').warnings.map(function (w) { return w.rule; });
      out.card = has(F.films.offCard ? 'offCard' : (F.film({ id: 'offCard', name: 'c', shots: [{ id: 'a', card: true, say: 'A card here.', focus: 'x', draw: function (S, c) { c.part('x', function () { Fable.look.card(S, ['Card']); }); } }] }), 'offCard'));
      return out;`);
    ok(!r.film && !r.shot && !r.beat, 'off: cue: false on the film, the shot or the beat draws no g.cue', r);
    ok(r.name && r.on, "off: a beat's name under a film set to false still draws; a shot's cue: true turns it back on", r);
    ok(!r.nul && !r.three && !r.big && !r.card, 'no cue: focus null, 3 lit parts, a spot wash over 25 % of the frame, a card shot', r);
    ok(r.bigWarn.includes('cueSkipped'), 'cueSkipped: a named spot over 25 % of the frame warns', r.bigWarn);

    /* ---------------- (4b) the caps: a spot's box wash over 25 % (a whole grid) is skipped; a stroke wash on a long
       diagonal arrow (box 35 % of the frame) still draws, as before */
    r = await ev(`function one(id, fn, spot) { if (!F.films[id]) F.film({ id: id, name: id, shots: [{ id: 'a', draw: function (S, c) { c.part('p', function () { var v = fn(Fable.look, S); if (spot) c.spot('p', v); }); },
        beats: [K.B('One two three four five.', spot ? { show: 'p', cue: 'p' } : { show: 'p', focus: 'p' })] }] }); return K.at(id, { beat: 0 }).cue; }
      return { grid: one('capGrid', function (L, S) { return L.block(S, 400, 200, 1000, 700, { color: 'a2', tone: 0.12 }); }, true),
        small: one('capSmall', function (L, S) { return L.block(S, 400, 200, 900, 500, { color: 'a2', tone: 0.12 }); }, true),
        arrow: one('capArrow', function (L, S) { L.arrow(S, 300, 850, 1500, 250, { color: 'a2' }); }) };`);
    ok(!r.grid && r.small && r.small.cls === 'region' && r.arrow && r.arrow.cls === 'stroke', 'caps: a 1000 x 700 spot (34 %) gets no wash, a 900 x 500 spot (23 %) does; a long arrow keeps its stroke wash', r);

    /* ---------------- (5) still safe: saidNotShown and fable strip --moving do not see the cue */
    r = await ev(`var sb = function () { return [K.B('One two three four five.', { show: ['eq', 'arrow'], focus: 'eq' }), K.B('Now we multiply the matrix.', { focus: 'arrow' })]; };
      var on = K.def('sayOn', {}, sb()), off = K.def('sayOff', { cue: false }, sb());
      function w(id) { return F.filmBeatLint(id, 0, 1, 'riso').warnings.map(function (x) { return x.rule; }).sort().join(','); }
      var ts = K.cueTimes('cuehost');
      return { on: w(on), off: w(off), m1: __film.mark(0, ts[1] + 0.1), m2: __film.mark(0, ts[1] + 0.3), glide: K.at('cuehost', { t: ts[1] + 0.1 }).cue };`);
    ok(r.on === r.off, 'saidNotShown: the same warnings with the cue on and off', r);
    ok(r.glide && r.glide.mode === 'glide' && r.m1 === r.m2, 'mark(): equal at two moments inside a glide (fable strip --moving)', r);

    /* ---------------- (5b) the target moves or grows in a later beat (same focus or cue): the cue follows it, once */
    r = await ev(`if (!F.films.mov) F.film({ id: 'mov', name: 'mov', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
          var L = Fable.look;
          c.part('lab', function () { L.label(S, 'here', c.v('x', 500), 300, { size: 64 }); });
          c.part('bar', function () { c.spot('bar', L.block(S, 300, 700, c.v('w', 300), 80, { color: 'a2', tone: 0.3 })); });
        }, beats: [K.B('One two three four five.', { show: ['lab', 'bar'], focus: 'lab' }), K.B('Six seven eight nine ten.', { set: { x: 1400 } }),
          K.B('One two three four five.'), K.B('Six seven eight nine ten.', { focus: 'bar', cue: 'bar' }), K.B('One two three four five.', { set: { w: 1200 } }),
          K.B('Six seven eight nine ten.')] }] });
      var info = F.filmInfo('mov'), b = info.shots[0].beats, out = { lab: [], bar: [] };
      [0.05, 0.2, 0.6, 1.5].forEach(function (d) { out.lab.push(K.at('mov', { t: b[1].start + d }).cue); });
      out.labRest = K.at('mov', { t: b[2].start + 0.3 }).cue; out.labBefore = K.at('mov', { t: b[1].start - 0.05 }).cue;
      [0.05, 0.4, 0.7, 1.0, 1.6].forEach(function (d) { var res = K.at('mov', { t: b[4].start + d }), f = res.S.fills.filter(function (x) { return Math.abs(x.x - 300) < 3 && Math.abs(x.y - 700) < 3; })[0];
        out.bar.push(Object.assign({ barW: f ? f.w : null }, res.cue)); });
      out.barRest = K.at('mov', { t: b[5].start + 0.3 }).cue; out.b1 = b[1].start; out.b4 = b[4].start;
      out.labX = (function () { var s = K.at('mov', { beat: 2 }), t = null; s.S.texts.forEach(function (x) { if (x.str === 'HERE' || x.str === 'here') t = x.bb; }); return t && t.x; })();
      return out;`);
    const lx = r.lab.map((c) => c && c.box && c.box[0]);
    ok(r.labBefore && r.labBefore.cls === 'text' && r.labBefore.box[0] < 520 && r.lab.every((c) => c && c.mode === 'glide' && c.move && c.cls === 'text') && lx.every((x, k) => k === 0 || x >= lx[k - 1] - 0.01) && Math.abs(lx[3] - r.labX) < 2,
      'moving label (x 500 -> 1400): the underline glides from the old place to the new one', { lx, labX: r.labX, before: r.labBefore, lab: r.lab });
    ok(r.labRest && Math.abs(r.labRest.at - r.lab[3].at) < 1e-6 && Math.abs(r.labRest.box[0] - lx[3]) < 0.01, 'moving label: a later beat with no change keeps the mark at rest (no new move, no landing pulse)', { rest: r.labRest, last: r.lab[3] });
    const bw = r.bar.map((c) => c && c.box && c.box[2]);
    ok(r.bar.every((c) => c && c.cls === 'region' && c.mode === 'glide' && c.move && Math.abs(c.box[2] - c.barW) < 4) && bw[2] > bw[0] + 300 && Math.abs(bw[4] - 1200) < 3,
      'growing bar spot (w 300 -> 1200): the wash grows with the bar over the set (1.4 s), its width = the bar at every moment', r.bar.map((c) => [c.box && c.box[2], c.barW]));
    ok(r.barRest && Math.abs(r.barRest.at - r.bar[4].at) < 1e-6, 'growing bar: the next still beat keeps the wash at rest', r.barRest);

    /* ---------------- (5c) a cue on a part revealed in its own beat enters with the part, never on blank paper */
    r = await ev(`var id = K.def('rev', {}, [K.B('One two three four five.', { show: 'eq', focus: 'eq' }), K.B('Six seven eight nine ten.', { show: 'tb', focus: 'tb', cue: 'tb:col:0' }),
        K.B('One two three four five.', { show: 'row', cue: 'row:2' })]);
      var info = F.filmInfo(id), b = info.shots[0].beats, out = { frames: [] };
      [[1, 'tb', 'tb:col:0'], [2, 'row', 'row:2'], [0, 'eq', 'eq']].forEach(function (q) {
        for (var d = -0.25; d <= 0.6001; d += 0.025) {
          var t = Math.max(0, b[q[0]].start + d), res = K.at(id, { t: t }), p = res.parts.filter(function (x) { return x.name === q[1]; })[0];
          if (res.cue && res.cue.name === q[2]) out.frames.push({ beat: q[0], d: +d.toFixed(3), alpha: p ? p.alpha : 0, mode: res.cue.mode, at: res.cue.at - b[q[0]].start });
        }
      });
      return out;`);
    const bare = r.frames.filter((f) => !(f.alpha >= 0.05));
    ok(r.frames.length > 30 && !bare.length && [0, 1, 2].every((m) => r.frames.some((f) => f.beat === m)), 'reveal + focus: every frame with the new mark has its part already showing (alpha >= 0.05)', { bare, n: r.frames.length });
    ok(r.frames.filter((f) => f.beat > 0).every((f) => f.at >= 0.15 - 2e-3 && f.d >= 0.15 - 2e-3), 'reveal + focus: the new mark starts 0.15 s after the reveal starts, not 0.20 s before the voice', r.frames.slice(0, 4));

    /* ---------------- (5d) the cue in a 2-shot scene never shows the next shot's target on the shot before */
    r = await ev(`if (!F.films.two) F.film({ id: 'two', name: 'two', shots: [{ id: 'a', scene: 's', draw: K.tri, beats: [K.B('One two three four five.', { show: ['eq', 'tb'], focus: 'eq' })] },
        { id: 'b', scene: 's', draw: K.tri, beats: [K.B('Six seven eight nine ten.', { cue: 'tb:col:0' })] }] });
      var tl = F.filmTimeline('two'), s1 = tl.shots[1], ev = tl.runs[s1.run].ev.filter(function (e) { return e.kind === 'cue' && e.i === 1; });
      var a = tl.shots[0], last = F.filmShot('two', 0, 'riso', null, { t: a.dur - 0.02, lint: false }).cue;
      return { off: s1.off, t: ev.map(function (e) { return e.t; }), last: last && last.name };`);
    ok(r.t.length === 1 && r.t[0] >= r.off - 1e-9 && r.last === 'eq', "2-shot scene: shot b's cue starts at its own start; shot a's last frame still shows shot a's mark", r);

    /* ---------------- (5e) kit hints: an underlined label stays text; L.axes is a figure (no mark) */
    r = await ev(`if (!F.films.hint) F.film({ id: 'hint', name: 'hint', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
          var L = Fable.look;
          c.part('ul', function () { S.text('mean', 560, 300, { role: 'label', size: 64, underline: true }); });
          c.part('ax', function () { L.axes(S, { x: 900, y: 420, w: 700, h: 360 }, { x: { dom: [0, 4], ticks: [0, 2, 4] }, y: { dom: [0, 4], ticks: [0, 2, 4] } }); });
        }, beats: [K.B('One two three four five.', { show: ['ul', 'ax'], focus: 'ul' }), K.B('Six seven eight nine ten.', { focus: 'ax' })] }] });
      return { ul: K.at('hint', { beat: 0 }).cue, ax: K.at('hint', { beat: 1 }).cue };`);
    ok(r.ul && r.ul.cls === 'text' && r.ax === null, 'hints: S.text underline: true is still text; an L.axes part gets no cue', r);

    /* ---------------- (5f) c.spot with a wrong place throws (never a silent missing cue) */
    r = await ev(`function err(v, so) { var id = 'spotBad' + Math.random().toString(36).slice(2, 7);
        F.film({ id: id, name: id, shots: [{ id: 'a', draw: function (S, c) { c.part('x', function () { Fable.look.label(S, 'x', 960, 540); c.spot('s', v, so); }); }, beats: [K.B('One two three four five.', { show: 'x', cue: 's' })] }] });
        try { K.at(id, { beat: 0 }); return 'no throw'; } catch (e) { return e.message; } }
      return { nul: err(null), nan: err({ x: 'a', y: 1, w: 2, h: 3 }), pts: err([[1, 2], [NaN, 4]]), as: err([0, 0, 10, 10], { as: 'blob' }), good: err([100, 100, 200, 80]), line: err([[100, 100], [300, 200]]) };`);
    ok(/c\.spot\("s"\): needs a box/.test(r.nul) && /needs a box/.test(r.nan) && /needs a box/.test(r.pts) && /as is 'text'/.test(r.as) && r.good === 'no throw' && r.line === 'no throw', 'c.spot: null, a NaN box, a NaN point or a wrong as throws; a box and a polyline pass', r);

    /* ---------------- (6) wrong forms fail at load */
    r = await ev(`function err(def) { try { F.film(def); return 'no throw'; } catch (e) { return e.message; } }
      var d = function (S, c) { c.part('x', function () { Fable.look.label(S, 'x', 960, 540); }); };
      return { list: err({ id: 'bad1', shots: [{ id: 'a', draw: d, beats: [{ say: 'x', cue: ['a', 'b'] }] }] }),
        num: err({ id: 'bad2', shots: [{ id: 'a', draw: d, beats: [{ say: 'x', cue: 3 }] }] }),
        film: err({ id: 'bad3', cue: 'x', shots: [{ id: 'a', draw: d, say: 'x' }] }),
        shot: err({ id: 'bad4', shots: [{ id: 'a', draw: d, cue: 'x', beats: [{ say: 'x' }] }] }) };`);
    ok(/cue must be false or one name/.test(r.list) && /cue must be false or one name/.test(r.num), "load: cue: ['a', 'b'] and cue: 3 on a beat fail with the allowed forms", r);
    ok(/cue must be true or false here/.test(r.film) && /cue must be true or false here/.test(r.shot), "load: cue: 'x' on a film or a shot with beats fails", r);

    /* ---------------- (8) the polish rule: words and math an underline, lines a wash, a box wash only on a spot,
       a filled figure no mark at all; KaTeX underlines clear of their ink; far-apart words on one line get two bars */
    await ev(`window.__pol = function (id, draw, beats) { if (!F.films[id]) F.film({ id: id, name: id, shots: [{ id: 'a', scene: 's', draw: draw, beats: beats }] }); return id; };
      window.__circ = function (cx, cy, r) { var p = []; for (var k = 0; k < 24; k++) p.push([cx + r * Math.cos(k * Math.PI / 12), cy + r * Math.sin(k * Math.PI / 12)]); return p; };
      window.__figs = function (S, c) { var L = Fable.look;
        c.part('fpath', function () { L.path(S, __circ(300, 260, 110), { fill: 'a1', color: 'a2' }); });
        c.part('cells', function () { L.cells(S, 620, 180, 3, 2, 70); });
        c.part('term', function () { L.term(S, 'eigenvalue', 1400, 260, { size: 56 }); });
        c.part('chip', function () { L.chip(S, 'stage', 360, 620, { size: 56 }); });
        c.part('ax', function () { L.axes(S, { x: 760, y: 460, w: 500, h: 300 }, { x: { dom: [0, 4], ticks: [0, 2, 4] }, y: { dom: [0, 4], ticks: [0, 2, 4] } }); });
        c.part('ring', function () { L.path(S, [[1400, 520], [1700, 520], [1700, 760], [1400, 760]], { closed: true }); });
        c.part('eq', function () { L.eq(S, 'A v = \\\\lambda v', 1300, 950, { size: 72 }); });
        c.part('arrow', function () { L.arrow(S, 200, 950, 640, 860, { color: 'a2' }); });
      };`);
    r = await ev(`var figs = ['fpath', 'cells', 'term', 'chip', 'ax', 'ring'];
      var id = __pol('fig', __figs, [K.B('One two three four five.', { show: figs.concat(['eq', 'arrow']), focus: 'eq' })].concat(figs.map(function (nm) { return K.B('Six seven eight nine ten.', { focus: nm }); })));
      var out = {}; figs.forEach(function (nm, k) { var res = K.at(id, { beat: k + 1 }); out[nm] = { cue: res.cue, layer: !!K.layer(res) }; });
      return out;`);
    ok(['fpath', 'cells', 'term', 'chip', 'ax', 'ring'].every((nm) => r[nm].cue === null && !r[nm].layer), 'figure: a filled path, L.cells, L.term, L.chip, L.axes and a closed outline get no cue from focus', r);

    r = await ev(`var id = __pol('figN', function (S, c) { var L = Fable.look;
          c.part('term', function () { L.term(S, 'singular values', 560, 400, { size: 56 }); });
          c.part('chip', function () { L.chip(S, 'stage', 1360, 400, { size: 56 }); });
        }, [K.B('One two three four five.', { show: ['term', 'chip'], cue: 'term' }), K.B('Six seven eight nine ten.', { cue: 'chip' })]);
      var out = { layers: [0, 1].map(function (m) { return !!K.layer(K.at(id, { beat: m })); }), lint: [] };
      [0, 1].forEach(function (m) { var l = F.filmBeatLint(id, 0, m, 'riso'); out.lint.push({ fails: l.issues.map(function (x) { return x.rule; }), warns: l.warnings.map(function (x) { return x.rule + ':' + (x.note || ''); }) }); });
      return out;`);
    ok(r.layers.every((x) => !x) && r.lint.every((l) => l.fails.length === 0 && l.warns.some((w) => /^cueSkipped:a filled figure/.test(w))), "figure: cue: '<figure part>' draws no g.cue and warns cueSkipped (0 fails)", r);

    r = await ev(`var id = __pol('termOnly', function (S, c) { c.part('term', function () { Fable.look.term(S, 'singular vectors', 960, 540, { size: 64 }); }); },
        [K.B('One two three four five.', { show: 'term', focus: 'term' })]);
      var res = K.at(id, { beat: 0 });
      return { cue: res.cue, layer: !!K.layer(res), fills: res.S.fills.map(function (f) { return f.color; }), pinkCue: res.S.svg.querySelectorAll('g.cue').length };`);
    ok(r.cue === null && !r.layer && r.pinkCue === 0 && r.fills.length === 1, 'term: an L.term part revealed and focused has no g.cue; its own bar is the only pink bar in the frame', r);

    r = await ev(`var id = __pol('lst', __figs, [K.B('One two three four five.', { show: ['fpath', 'arrow', 'cells', 'eq'], focus: ['fpath', 'arrow'] }), K.B('Six seven eight nine ten.', { focus: ['cells', 'eq'] })]);
      return [0, 1].map(function (m) { var res = K.at(id, { beat: m }); return { cue: res.cue, layer: K.layer(res) }; });`);
    {
      const [a, b2] = r;
      const aOk = a.cue && a.cue.cls === 'stroke' && a.layer && a.layer.runs.length === 1 && a.layer.runs[0].all.every((q) => q.fill === 'none' && q.cap === 'round');
      const bOk = b2.cue && b2.cue.cls === 'text' && b2.layer && b2.layer.runs.length === 1 && b2.layer.runs[0].paths === 1 && b2.layer.runs[0].op === 1 && b2.layer.runs[0].fill.toLowerCase() === '#ff4f8b';
      ok(aOk && bOk, 'list: focus [filled circle, arrow] = one stroke wash, no box; focus [figure, eq] = one underline', r);
    }

    r = await ev(`var id = __pol('nameLine', function (S, c) { c.part('la', function () { var L = Fable.look; L.arrow(S, 700, 560, 1300, 560, { color: 'a2' }); L.label(S, 'U', 1000, 470, { size: 56, caps: false }); }); },
        [K.B('One two three four five.', { show: 'la', focus: 'la' })]);
      var res = K.at(id, { beat: 0 }); return { cue: res.cue, layer: K.layer(res) };`);
    {
      const runs = (r.layer && r.layer.runs) || [];
      const washes = runs.filter((x) => x.op < 1), bars = runs.filter((x) => x.op === 1);
      ok(r.cue && r.cue.cls === 'stroke' && runs.length === 2 && washes.length === 1 && washes[0].all.every((q) => q.fill === 'none' && q.cap === 'round')
        && bars.length === 1 && bars[0].paths === 1 && bars[0].fill.toLowerCase() === '#ff4f8b' && !bars[0].stroke,
        'name on a line: arrow + label in one part = one round-capped wash and one flat pink bar (no box fill)', r);
    }

    r = await ev(`var id = __pol('mtx', function (S, c) { c.part('mx', function () { Fable.look.eq(S, '\\\\begin{bmatrix} 1 & 1 \\\\\\\\ 0 & 1 \\\\end{bmatrix}', 960, 540, { size: 100 }); }); },
        [K.B('One two three four five.', { show: 'mx', focus: 'mx' })]);
      var res = K.at(id, { beat: 0 }), tx = res.S.texts.filter(function (x) { return x.math; })[0], l = K.layer(res);
      var d = l && l.runs[0].d, ys = [];
      if (d) { var nums = d.match(/-?[\\d.]+/g).map(Number); for (var k = 1; k < nums.length; k += 2) ys.push(nums[k]); }
      return { cue: res.cue, bb: tx && { y: tx.bb.y, h: tx.bb.h, inkY: tx.bb.inkY, inkB: tx.bb.inkB }, ruleTop: ys.length ? Math.min.apply(null, ys) : null, d: d };`);
    ok(r.cue && r.cue.cls === 'text' && r.bb && r.bb.inkB != null && Math.abs(r.cue.box[3] - 243) <= 1 && r.ruleTop >= r.bb.inkB + 7,
      'matrix: bmatrix at size 100 has cue box h = 243 (240 + 3) and its rule top >= ink bottom + 7', r);

    r = await ev(`var res = K.at('cls', { beat: 0 }), tx = res.S.texts.filter(function (x) { return x.math; })[0]; return { cue: res.cue, bbh: tx.bb.h, size: tx.size };`);
    ok(r.cue && r.cue.cls === 'text' && Math.abs(r.cue.box[3] - (r.bbh - 2 * 0.13 * r.size)) <= 0.5, "one-line math: the cue box of 'A v = \\lambda v' is unchanged (bb.h − 2 x 0.13 x size, within 0.5 px)", r);

    r = await ev(`var id = __pol('farTwo', function (S, c) { c.part('two', function () { var L = Fable.look; L.label(S, 'mean', 400, 300, { size: 64 }); L.label(S, 'spread', 1400, 300, { size: 64 }); }); },
        [K.B('One two three four five.', { show: 'two', focus: 'two' })]);
      var res = K.at(id, { beat: 0 }), l = K.layer(res); return { cue: res.cue, runs: l ? l.runs.map(function (x) { return { op: x.op, paths: x.paths }; }) : null };`);
    ok(r.cue && r.cue.cls === 'text' && r.runs && r.runs.length === 1 && r.runs[0].paths === 2 && r.runs[0].op === 1, 'same line, far apart: two terms with a gap over one line height get two bars, not one', r);

    r = await ev(`var out = { tb: [0, 1, 2].map(function (m) { var q = K.at('spots', { beat: m }).cue; return q && q.cls; }), spot: (K.at('capSmall', { beat: 0 }).cue || {}).cls, grow: [] };
      var b = F.filmInfo('mov').shots[0].beats;
      [0.4, 0.7].forEach(function (d) { var q = K.at('mov', { t: b[4].start + d }).cue; out.grow.push(q && { cls: q.cls, mode: q.mode, move: q.move }); });
      return out;`);
    ok(r.tb.every((c) => c === 'region') && r.spot === 'region' && r.grow.every((g) => g && g.cls === 'region' && g.mode === 'glide' && g.move),
      'spots keep the wash: tb:col, tb:row, tb:cell and a c.spot box are region; a c.spot box that grows glides', r);
  } finally { await b.close(); }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`cue test: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL cue in Chrome: ' + (e && e.stack || e)); }
}

/* ---------------- (7) every example film: 0 fails and the same warnings as before the cue */
if (chrome) {
  const EXPECT = { eigenvectors: { fail: 0, warn: ['offCentre', 'tooSmall', 'offCentre', 'tooSmall', 'offCentre', 'offCentre'] } };
  for (const [id, want] of Object.entries(EXPECT)) {
    copyFileSync(join(PLUGIN, 'examples', id + '.js'), join(PROJ, 'films', id + '.js'));
    const p = spawnSync(process.execPath, [join(PLUGIN, 'bin', 'fable'), 'check', id, '--dir', PROJ, '--verbose'], { encoding: 'utf8', env: { ...process.env, FABLE_VOICE_PROVIDER: 'kokoro' } });
    const outp = (p.stdout || '') + (p.stderr || '');
    const fails = (outp.match(/^\s+\S+ \S+ FAIL /gm) || []).length, warns = [...outp.matchAll(/^\s+\S+ \S+ WARN (\w+)/gm)].map((m) => m[1]);
    ok(p.status === 0 && fails === want.fail && JSON.stringify(warns) === JSON.stringify(want.warn), `examples/${id}: ${want.fail} fails and the same warnings`, { status: p.status, fails, warns, tail: outp.split('\n').slice(-6) });
  }
}
if (!process.env.FABLE_KEEP) rmSync(PROJ, { recursive: true, force: true }); else console.log(PROJ);
console.log(chrome ? `cue test: ${n - bad}/${n} pass` : 'cue test: 0 run (no Chrome)');
process.exit(bad ? 1 : 0);
