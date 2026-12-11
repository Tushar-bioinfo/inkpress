// The attention system (Fitted Plate + strict 1-underline + table/region wash): solid shapes & thick strokes (>= 8 px)
// get a Fitted Plate in the other ink, >= 66 px text-only parts get a Fitted Glyph Plate, one short < 66 px L.eqRow
// variable term gets the single underline, table & c.spot boxes keep the pink wash, cue: false turns all marks off,
// cueMissing / cueSkipped checks, and marks kept out of saidNotShown and fable strip --moving.   node test/cue.test.mjs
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
/* the host film glides a strict 48 px eqRow underline and slides a bar plate (for __film.mark) */
writeFileSync(join(PROJ, 'films', 'cuehost.js'), `(function () {
  Fable.film({ id: 'cuehost', name: 'Host', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
    var L = Fable.look, row = L.eqRow(S, ['A', 'v', '=', '\\\\lambda', 'v'], 960, 420, { size: 48 });
    ['eq:A', 'eq:v1', 'eq:eq', 'eq:lam', 'eq:v2'].forEach(function (nm, k) { c.part(nm, function () { row[k].draw(); }); });
    c.part('bar', function () { L.block(S, 760, 620, 400, 120, { color: 'a2', seed: 'hb' }); });
  }, beats: [
    { say: 'This is the matrix A.', show: ['eq', 'bar'], focus: 'eq:A' },
    { say: 'It acts on the vector v.', focus: 'eq:v1' },
    { say: 'Look at the solid bar.', focus: 'bar' }
  ] }] });
})();`);

/* page side: films for the checks and small readers of the cue + plate layers */
const LIB = `(function () {
  var F = window.Fable, L = F.themes.riso.look;
  function tri(S, c) {   /* equation (96), arrow (10), chip, table, big eqRow (96), small eqRow (48) */
    c.part('eq', function () { L.eq(S, 'A v = \\\\lambda v', 560, 220, { size: 96 }); });
    c.part('arrow', function () { L.arrow(S, 1100, 380, 1500, 200, { color: 'a2' }); });
    c.part('chip', function () { L.chip(S, 'stage', 560, 520, { size: 56 }); });
    c.part('tb', function () { L.table(S, { cols: ['hours', 'score'], rows: [[2, 52], [4, 61], [9, 90]], cx: 1300, cy: 720, size: 48 }).draw(); });
    c.part('row', function () { L.eqRow(S, ['a', '+', 'b', '=', 'c'], 560, 820, { size: 96 }).draw(); });
    c.part('subrow', function () { L.eqRow(S, ['a', '+', 'b', '=', 'c'], 560, 960, { size: 48 }).draw(); });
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
      var g = res.S.svg.querySelector('g.shot > g.cue:not(.cue-plate)');
      if (!g) return null;
      var runs = Array.prototype.filter.call(g.querySelectorAll('g'), function (x) { return x.querySelector('path'); });
      return { first: g.parentNode.firstChild === g, runs: runs.map(function (r) {
        var p = r.querySelector('path');
        return { op: r.getAttribute('opacity') ? +r.getAttribute('opacity') : 1, fill: p.getAttribute('fill'), stroke: p.getAttribute('stroke'), cap: p.getAttribute('stroke-linecap'),
          paths: r.querySelectorAll('path').length, d: p.getAttribute('d'),
          all: Array.prototype.map.call(r.querySelectorAll('path'), function (q) { return { fill: q.getAttribute('fill'), stroke: q.getAttribute('stroke'), cap: q.getAttribute('stroke-linecap'), d: q.getAttribute('d') }; }) };
      }) };
    },
    plate: function (res) {
      var svg = res.S.svg, shot = svg.querySelector('g.shot');
      var pgs = shot ? Array.prototype.slice.call(shot.querySelectorAll(':scope > g.cue-plate')) : [];
      var pIn = shot ? shot.querySelector(':scope > g.cue-plate-in') : null;
      var pOut = shot ? shot.querySelector(':scope > g.cue-plate-out') : null;
      var firstPart = shot ? shot.querySelector(':scope > g.part') : null;
      var kids = shot ? Array.prototype.slice.call(shot.childNodes) : [];
      var beforeParts = pgs.length > 0 && (!firstPart || pgs.every(function (g) { return kids.indexOf(g) < kids.indexOf(firstPart); }));
      var masks = Array.prototype.map.call(svg.querySelectorAll('defs mask[id^="fb-plate-mask"]'), function (m) { return m.getAttribute('id'); });
      var kplates = Array.prototype.slice.call(svg.querySelectorAll('foreignObject .fb-kplate'));
      var fills = [], strokes = [];
      pgs.forEach(function (g) {
        Array.prototype.forEach.call(g.querySelectorAll('path,circle,rect,line,polygon,polyline,ellipse'), function (el) {
          var f = el.getAttribute('fill'), s = el.getAttribute('stroke');
          if (f && f !== 'none') fills.push(f.toLowerCase());
          if (s && s !== 'none') strokes.push(s.toLowerCase());
        });
      });
      return {
        has: pgs.length > 0 || kplates.length > 0,
        groups: pgs.length,
        hasIn: !!pIn,
        hasOut: !!pOut,
        beforeParts: beforeParts,
        opacity: pgs[0] ? +pgs[0].getAttribute('opacity') : null,
        blend: pgs[0] ? pgs[0].style.mixBlendMode : null,
        masks: masks,
        kplates: kplates.length,
        kShadows: kplates.map(function (n) { return n.style.textShadow; }),
        fills: fills,
        strokes: strokes,
        info: res.plate || null
      };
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

    /* ---------------- (1) the target picks the mark (Fitted Plate / Glyph Plate / 1 underline / table wash) */
    let r = await ev(`var id = K.def('cls', {}, [
        K.B('One two three four five.', { show: ['eq', 'arrow', 'chip', 'tb', 'row', 'subrow'], focus: 'eq' }),
        K.B('Six seven eight nine ten.', { focus: 'arrow' }),
        K.B('One two three four five.', { focus: 'chip' }),
        K.B('Six seven eight nine ten.', { focus: 'tb' }),
        K.B('One two three four five.', { cue: 'tb:col:0' }),
        K.B('Six seven eight nine ten.', { focus: 'subrow', cue: 'subrow:0' })]);
      var out = {};
      [0, 1, 2, 3, 4, 5].forEach(function (m) { var res = K.at(id, { beat: m }); out[m] = { cue: res.cue, layer: K.layer(res), plate: K.plate(res) }; });
      return out;`);
    ok(r[0].cue === null && !r[0].layer && r[0].plate.info.glyphs === 1 && r[0].plate.kplates === 1, 'class: a 96 px L.eq part gets a Fitted Glyph Plate (no underline)', r[0]);
    ok(r[1].cue === null && !r[1].layer && r[1].plate.info.plated >= 2 && r[1].plate.beforeParts && r[1].plate.masks.includes('fb-plate-mask-in'), 'class: a 10 px L.arrow part gets a masked Fitted Plate (shaft + head) before g.part', r[1]);
    ok(r[2].cue === null && !r[2].layer && r[2].plate.info.plated >= 1 && r[2].plate.fills.includes('#3d2da8'), 'class: a pink L.chip part gets an opposite-ink (violet) Fitted Plate', r[2]);
    ok(r[3].cue === null && !r[3].layer && !r[3].plate.has, 'class: a whole drawn L.table part gets no cue and no plate', r[3]);
    ok(r[4].cue && r[4].cue.cls === 'region' && !r[4].plate.has, 'class: a table spot (tb:col:0) keeps its region wash unchanged', r[4]);
    ok(r[5].cue && r[5].cue.cls === 'text' && !r[5].plate.has, 'class: a 48 px L.eqRow variable spot (subrow:0) gets the strict 1 underline', r[5]);
    const tSub = r[5].layer, tTb = r[4].layer;
    ok(tSub && tSub.first && tSub.runs.length === 1 && tSub.runs[0].paths === 1 && tSub.runs[0].fill.toLowerCase() === '#ff4f8b' && tSub.runs[0].op === 1 && !tSub.runs[0].stroke, 'mark: strict underline = one flat pink path, first child of the shot group', tSub);
    ok(tTb && tTb.runs.length === 1 && tTb.runs[0].op > 0.05 && tTb.runs[0].op < 0.3 && !tTb.runs[0].stroke, 'mark: region = one low-opacity fill', tTb);

    /* ---------------- (2) travel: underline glides to near underline; underline <-> wash cross-fades; far text -> text serializes (<= 1 underline) */
    r = await ev(`var id = K.def('trav', {}, [
        K.B('One two three four five.', { show: ['eq', 'tb', 'subrow'], focus: 'subrow', cue: 'subrow:0' }),
        K.B('Six seven eight nine ten.', { cue: 'subrow:2' }),
        K.B('One two three four five.', { cue: 'tb:col:0' }),
        K.B('Six seven eight nine ten.', { cue: 'subrow:4' })]);
      var ts = K.cueTimes(id), out = { ts: ts, glide: [], mix: [], back: [] };
      function bar(t) { var res = K.at(id, { t: t }), l = K.layer(res); var m = l && l.runs[0].d.match(/^M([\\d.-]+)/); return { mode: res.cue && res.cue.mode, x: m ? +m[1] : null, runs: l ? l.runs.length : 0 }; }
      [0, 0.06, 0.12, 0.2, 0.3, 0.42, 0.6].forEach(function (d) { out.glide.push(bar(ts[1] + d)); });
      [0.12, 0.2, 0.45, 0.6].forEach(function (d) { var res = K.at(id, { t: ts[2] + d }), l = K.layer(res); out.mix.push({ mode: res.cue.mode, cls: res.cue.cls, from: res.cue.from, runs: l ? l.runs.map(function (x) { return x.op; }) : [] }); });
      [0.12, 0.35].forEach(function (d) { var res = K.at(id, { t: ts[3] + d }), l = K.layer(res); out.back.push({ mode: res.cue.mode, runs: l ? l.runs.map(function (x) { return x.op; }) : [] }); });
      /* far-apart text -> text fade (> 900 px apart): serialized so 2 underlines NEVER coexist on any 30fps frame */
      F.film({ id: 'farSer', name: 'farSer', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
        var L = Fable.look;
        var r1 = L.eqRow(S, ['x', '+', 'y'], 320, 540, { size: 48 });
        var r2 = L.eqRow(S, ['a', '+', 'b'], 1600, 540, { size: 48 });
        c.part('r1', function () { r1.draw(); });
        c.part('r2', function () { r2.draw(); });
      }, beats: [K.B('One two three four five.', { show: ['r1', 'r2'], focus: 'r1', cue: 'r1:0' }), K.B('Six seven eight nine ten.', { focus: 'r2', cue: 'r2:0' })] }] });
      var fts = K.cueTimes('farSer'), maxPaths = 0, modes = [];
      for (var d = 0; d <= 0.501; d += 1 / 30) {
        var res = K.at('farSer', { t: fts[1] + d }), l = K.layer(res);
        var pCount = l ? l.runs.reduce(function (a, u) { return a + u.paths; }, 0) : 0;
        if (pCount > maxPaths) maxPaths = pCount;
        if (res.cue) modes.push(res.cue.mode);
      }
      out.farMax = maxPaths; out.farFade = modes.indexOf('fade') >= 0;
      return out;`);
    const xs = r.glide.map((g) => g.x);
    ok(r.glide.slice(0, 6).every((g) => g.mode === 'glide' && g.runs === 1) && xs.every((x, k) => k === 0 || x >= xs[k - 1] - 0.01) && xs[5] - xs[0] > 20, 'travel: strict eqRow underline glides from subrow:0 to subrow:2 over 0.42 s', r.glide);
    ok(Math.abs(xs[5] - xs[6]) < 0.01, 'travel: the underline rests after 0.42 s', xs);
    ok(r.mix[0].mode === 'fade' && r.mix[0].cls === 'region' && r.mix[0].from === 'text' && r.mix[0].runs.length === 2, 'mixed: underline to wash at 0.12 s = two marks (the old fades, the new enters)', r.mix[0]);
    ok(r.mix[2].runs.length === 1 && r.mix[3].runs.length === 1 && r.mix.every((m) => m.mode !== 'glide'), 'mixed: one mark after 0.45 s; never a glide between a bar and a box', r.mix);
    ok(r.back[0].mode === 'fade' && r.back[0].runs.length === 2 && r.back[1].runs.length === 1, 'mixed: wash to underline = the wash fades, the underline draws in', r.back);
    ok(r.farFade && r.farMax <= 1, 'serialized handoff: far-apart text -> text fade emits at most 1 underline path on every 30fps frame', { farFade: r.farFade, farMax: r.farMax });

    /* ---------------- (3) spots */
    r = await ev(`var id = K.def('spots', {}, [
        K.B('One two three four five.', { show: ['eq', 'tb', 'row', 'subrow'], focus: 'tb', cue: 'tb:col:0' }),
        K.B('Six seven eight nine ten.', { cue: 'tb:row:1' }),
        K.B('One two three four five.', { cue: 'tb:cell:1,0' }),
        K.B('Six seven eight nine ten.', { focus: 'row', cue: 'row:2' }),
        K.B('One two three four five.', { focus: 'subrow', cue: 'subrow:2' }),
        K.B('Six seven eight nine ten.', { cue: 'tb:col:9' })]);
      var res = K.at(id, { beat: 0 }), names = Object.keys(res.S.spots), out = { names: names, cues: [], plates: [] };
      [0, 1, 2, 3, 4].forEach(function (m) { var q = K.at(id, { beat: m }); out.cues.push(q.cue && { name: q.cue.name, cls: q.cue.cls }); out.plates.push(q.plate && { glyphs: q.plate.glyphs, plated: q.plate.plated }); });
      out.lint = F.filmBeatLint(id, 0, 5, 'riso').issues;
      out.ok = F.filmBeatLint(id, 0, 1, 'riso').issues;
      return out;`);
    ok(['tb:col:0', 'tb:row:1', 'tb:cell:1,0', 'tb:head', 'row:2', 'subrow:2'].every((k) => r.names.includes(k)), 'spots: tb:col:0, tb:row:1, tb:cell:1,0, tb:head, row:2 and subrow:2 register themselves', r.names);
    ok(r.cues[0].cls === 'region' && r.cues[1].name === 'tb:row:1' && r.cues[2].cls === 'region' && r.cues[3] === null && r.plates[3].glyphs === 1 && r.cues[4].cls === 'text',
      'spots: table spots wash, 96 px row:2 gets glyph plate, 48 px subrow:2 gets underline', { cues: r.cues, plates: r.plates });
    ok(r.lint.length === 1 && r.lint[0].rule === 'cueMissing' && /names in this shot: .*tb:col:0/.test(r.lint[0].fix) && r.ok.length === 0, "cueMissing: cue 'tb:col:9' fails, with the names in this shot", r.lint);

    /* ---------------- (4) off */
    r = await ev(`var beats = function (o) { return [K.B('One two three four five.', Object.assign({ show: ['eq', 'chip'], focus: 'eq' }, o || {})), K.B('Six seven eight nine ten.', { focus: 'chip' })]; };
      function has(id, m) { var res = K.at(id, { beat: m == null ? 0 : m }); return !!K.layer(res) || K.plate(res).has; }
      var out = {};
      out.film = has(K.def('offF', { cue: false }, beats()));
      out.filmChip = has('offF', 1);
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
    ok(!r.film && !r.filmChip && !r.shot && !r.beat, 'off: cue: false on the film, shot or beat disables both g.cue and plates/glyph plates', r);
    ok(r.name && r.on, "off: a beat's name under a film set to false still draws; a shot's cue: true turns it back on", r);
    ok(!r.nul && !r.three && !r.big && !r.card, 'no mark: focus null, 3 lit top-level parts, spot wash > 25 % of frame, card shot', r);
    ok(r.bigWarn.includes('cueSkipped'), 'cueSkipped: a named spot over 25 % of the frame warns', r.bigWarn);

    /* ---------------- (4b) caps: > 25 % box wash skipped, 23 % box wash draws, long 10 px arrow gets Fitted Plate */
    r = await ev(`function one(id, fn, spot) { if (!F.films[id]) F.film({ id: id, name: id, shots: [{ id: 'a', draw: function (S, c) { c.part('p', function () { var v = fn(Fable.look, S); if (spot) c.spot('p', v); }); },
        beats: [K.B('One two three four five.', spot ? { show: 'p', cue: 'p' } : { show: 'p', focus: 'p' })] }] }); var res = K.at(id, { beat: 0 }); return { cue: res.cue, plate: K.plate(res) }; }
      return { grid: one('capGrid', function (L, S) { return L.block(S, 400, 200, 1000, 700, { color: 'a2', tone: 0.12 }); }, true),
        small: one('capSmall', function (L, S) { return L.block(S, 400, 200, 900, 500, { color: 'a2', tone: 0.12 }); }, true),
        arrow: one('capArrow', function (L, S) { L.arrow(S, 300, 850, 1500, 250, { color: 'a2' }); }) };`);
    ok(!r.grid.cue && !r.grid.plate.has && r.small.cue && r.small.cue.cls === 'region' && r.arrow.cue === null && r.arrow.plate.info.plated >= 2,
      'caps: 34 % spot gets no wash, 23 % spot gets wash, long 10 px arrow gets Fitted Plate (shaft + head)', r);

    /* ---------------- (5) still safe: saidNotShown and fable strip --moving ignore both g.cue and Fitted Plates */
    r = await ev(`var sb = function () { return [K.B('One two three four five.', { show: ['eq', 'arrow'], focus: 'eq' }), K.B('Now we multiply the matrix.', { focus: 'arrow' })]; };
      var on = K.def('sayOn', {}, sb()), off = K.def('sayOff', { cue: false }, sb());
      function w(id) { return F.filmBeatLint(id, 0, 1, 'riso').warnings.map(function (x) { return x.rule; }).sort().join(','); }
      var ts = K.cueTimes('cuehost');
      return { on: w(on), off: w(off),
        m1: __film.mark(0, ts[1] + 0.1), m2: __film.mark(0, ts[1] + 0.3), glide: K.at('cuehost', { t: ts[1] + 0.1 }).cue,
        p1: __film.mark(0, ts[2] + 0.08), p2: __film.mark(0, ts[2] + 0.35), plateIn: K.at('cuehost', { t: ts[2] + 0.08 }).plate };`);
    ok(r.on === r.off, 'saidNotShown: the same warnings with marks on and off', r);
    ok(r.glide && r.glide.mode === 'glide' && r.m1 === r.m2, 'mark(): equal at two moments inside an underline glide (fable strip --moving)', r);
    ok(r.plateIn && r.plateIn.plated >= 1 && r.p1 === r.p2, 'mark(): equal at two moments inside a Fitted Plate slide (fable strip --moving)', r);

    /* ---------------- (5b) moving / growing targets: strict eqRow glides, c.spot wash glides, label < 66 unmarked, moving block plate aligned */
    r = await ev(`if (!F.films.mov) F.film({ id: 'mov', name: 'mov', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
          var L = Fable.look;
          c.part('lab', function () { L.label(S, 'here', c.v('x', 500), 220, { size: 56 }); });
          c.part('sub', function () { L.eqRow(S, ['x', '+', 'y'], c.v('ex', 500), 420, { size: 48 }).draw(); });
          c.part('bar', function () { c.spot('bar', L.block(S, 300, 680, c.v('w', 300), 80, { color: 'a2', tone: 0.3 })); });
          c.part('blk', function () { L.block(S, c.v('bx', 300), 840, 180, 90, { color: 'a2', seed: 'mb' }); });
        }, beats: [
          K.B('One two three four five.', { show: ['lab', 'sub', 'bar', 'blk'], focus: 'lab' }),
          K.B('Six seven eight nine ten.', { focus: 'sub', cue: 'sub:0' }),
          K.B('One two three four five.', { set: { ex: 1300 } }),
          K.B('Six seven eight nine ten.'),
          K.B('One two three four five.', { focus: 'bar', cue: 'bar' }),
          K.B('Six seven eight nine ten.', { set: { w: 1200 } }),
          K.B('One two three four five.'),
          K.B('Six seven eight nine ten.', { focus: 'blk' }),
          K.B('One two three four five.', { set: { bx: 1200 } })
        ] }] });
      var info = F.filmInfo('mov'), b = info.shots[0].beats, out = { sub: [], bar: [] };
      var labRes = K.at('mov', { beat: 0 });
      out.labCue = labRes.cue; out.labPlate = K.plate(labRes).has;
      [0.05, 0.2, 0.6, 1.5].forEach(function (d) { out.sub.push(K.at('mov', { t: b[2].start + d }).cue); });
      out.subRest = K.at('mov', { t: b[3].start + 0.3 }).cue;
      [0.05, 0.4, 0.7, 1.0, 1.6].forEach(function (d) { var res = K.at('mov', { t: b[5].start + d }), f = res.S.fills.filter(function (x) { return Math.abs(x.x - 300) < 3 && Math.abs(x.y - 680) < 3; })[0];
        out.bar.push(Object.assign({ barW: f ? f.w : null }, res.cue)); });
      out.barRest = K.at('mov', { t: b[6].start + 0.3 }).cue;
      var blkEnd = K.at('mov', { beat: 8 }), mk = blkEnd.S.svg.querySelector('defs mask#fb-plate-mask-in');
      out.blkPlate = K.plate(blkEnd).info.plated;
      out.blkMaskX = mk ? +mk.getAttribute('x') : null;
      return out;`);
    ok(r.labCue === null && !r.labPlate, 'moving label (< 66 px): takes no underline and no plate', r);
    const sx = r.sub.map((c) => c && c.box && c.box[0]);
    ok(r.sub.every((c) => c && c.mode === 'glide' && c.move && c.cls === 'text') && sx.every((x, k) => k === 0 || x >= sx[k - 1] - 0.01) && sx[3] > sx[0] + 600,
      'moving eqRow term (ex 500 -> 1300): its underline glides with it', sx);
    ok(r.subRest && Math.abs(r.subRest.at - r.sub[3].at) < 1e-6 && Math.abs(r.subRest.box[0] - sx[3]) < 0.01, 'moving eqRow: next still beat holds underline at rest', r.subRest);
    const bw = r.bar.map((c) => c && c.box && c.box[2]);
    ok(r.bar.every((c) => c && c.cls === 'region' && c.mode === 'glide' && c.move && Math.abs(c.box[2] - c.barW) < 4) && bw[2] > bw[0] + 300 && Math.abs(bw[4] - 1200) < 3,
      'growing bar spot (w 300 -> 1200): the wash grows with the bar over the set (1.4 s)', r.bar.map((c) => [c.box && c.box[2], c.barW]));
    ok(r.barRest && Math.abs(r.barRest.at - r.bar[4].at) < 1e-6, 'growing bar: next still beat holds wash at rest', r.barRest);
    ok(r.blkPlate === 1 && r.blkMaskX > 1100, 'moving block (bx 300 -> 1200): Fitted Plate and its mask track the moved block bounds', { blkPlate: r.blkPlate, blkMaskX: r.blkMaskX });

    /* ---------------- (5c) revealLag (0.15 s) holds both g.cue AND Fitted Plate off blank paper */
    r = await ev(`var id = K.def('rev', {}, [
        K.B('One two three four five.', { show: 'chip', focus: 'chip' }),
        K.B('Six seven eight nine ten.', { show: 'tb', focus: 'tb', cue: 'tb:col:0' }),
        K.B('One two three four five.', { show: 'subrow', focus: 'subrow', cue: 'subrow:2' })]);
      var info = F.filmInfo(id), b = info.shots[0].beats, out = { frames: [], earlyPlate: [] };
      [[1, 'tb', 'tb:col:0'], [2, 'subrow', 'subrow:2']].forEach(function (q) {
        for (var d = -0.25; d <= 0.6001; d += 0.025) {
          var t = Math.max(0, b[q[0]].start + d), res = K.at(id, { t: t }), p = res.parts.filter(function (x) { return x.name === q[1]; })[0];
          if (res.cue && res.cue.name === q[2]) out.frames.push({ beat: q[0], d: +d.toFixed(3), alpha: p ? p.alpha : 0, at: res.cue.at - b[q[0]].start });
        }
      });
      [0.0, 0.05, 0.10, 0.14].forEach(function (t) { out.earlyPlate.push({ t: t, plated: K.at(id, { t: t }).plate.plated }); });
      out.laterPlate = K.at(id, { t: 0.30 }).plate.plated;
      return out;`);
    const bare = r.frames.filter((f) => !(f.alpha >= 0.05));
    ok(r.frames.length > 20 && !bare.length && [1, 2].every((m) => r.frames.some((f) => f.beat === m)), 'reveal + cue: every frame with the new mark has its part already showing (alpha >= 0.05)', { bare, n: r.frames.length });
    ok(r.frames.every((f) => f.at >= 0.15 - 2e-3 && f.d >= 0.15 - 2e-3), 'reveal + cue: new mark starts >= 0.15 s after reveal starts', r.frames.slice(0, 4));
    ok(r.earlyPlate.every((x) => x.plated === 0) && r.laterPlate >= 1, 'revealLag + zero-offset skip: Fitted Plate emits 0 clones before 0.15 s and slides out after', { early: r.earlyPlate, later: r.laterPlate });

    /* ---------------- (5d) 2-shot scene: shot a last frame keeps glyph plate; shot b starts at >= s1.off */
    r = await ev(`if (!F.films.two) F.film({ id: 'two', name: 'two', shots: [{ id: 'a', scene: 's', draw: K.tri, beats: [K.B('One two three four five.', { show: ['eq', 'tb'], focus: 'eq' })] },
        { id: 'b', scene: 's', draw: K.tri, beats: [K.B('Six seven eight nine ten.', { cue: 'tb:col:0' })] }] });
      var tl = F.filmTimeline('two'), s1 = tl.shots[1], ev = tl.runs[s1.run].ev.filter(function (e) { return e.kind === 'cue' && e.i === 1; });
      var a = tl.shots[0], last = F.filmShot('two', 0, 'riso', null, { t: a.dur - 0.02, lint: false });
      return { off: s1.off, t: ev.map(function (e) { return e.t; }), lastCue: last.cue, lastGlyphs: last.plate && last.plate.glyphs, lastTarget: last.plate && last.plate.target };`);
    ok(r.t.length === 1 && r.t[0] >= r.off - 1e-9 && r.lastCue === null && r.lastGlyphs === 1 && r.lastTarget === 'eq',
      "2-shot scene: shot b's cue starts at its own start; shot a's last frame keeps its glyph plate on eq", r);

    /* ---------------- (5e) kit hints: S.text < 66 px and L.axes get 0 cues and 0 plates */
    r = await ev(`if (!F.films.hint) F.film({ id: 'hint', name: 'hint', shots: [{ id: 'a', scene: 's', draw: function (S, c) {
          var L = Fable.look;
          c.part('ul', function () { S.text('mean', 560, 300, { role: 'label', size: 64, underline: true }); });
          c.part('ax', function () { L.axes(S, { x: 900, y: 420, w: 700, h: 360 }, { x: { dom: [0, 4], ticks: [0, 2, 4] }, y: { dom: [0, 4], ticks: [0, 2, 4] } }); });
        }, beats: [K.B('One two three four five.', { show: ['ul', 'ax'], focus: 'ul' }), K.B('Six seven eight nine ten.', { focus: 'ax' })] }] });
      var u = K.at('hint', { beat: 0 }), a = K.at('hint', { beat: 1 });
      return { ulCue: u.cue, ulPlate: K.plate(u).has, axCue: a.cue, axPlate: K.plate(a).has };`);
    ok(r.ulCue === null && !r.ulPlate && r.axCue === null && !r.axPlate, 'hints: 64 px S.text and L.axes get 0 cues and 0 plates', r);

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

    /* ---------------- (8) v4.2 Fitted Plate & Strict 1-Underline regression suite */
    await ev(`window.__pol = function (id, draw, beats) { if (!F.films[id]) F.film({ id: id, name: id, shots: [{ id: 'a', scene: 's', draw: draw, beats: beats }] }); return id; };
      window.__circ = function (cx, cy, r) { var p = []; for (var k = 0; k < 24; k++) p.push([cx + r * Math.cos(k * Math.PI / 12), cy + r * Math.sin(k * Math.PI / 12)]); return p; };`);

    /* 8a. Day & Night plates, opposite inks, thin/dashed/pale skip, explicit polyline c.spot compat */
    r = await ev(`var id = __pol('dn', function (S, c) { var L = Fable.look;
        c.part('vbar', function () { L.block(S, 240, 260, 140, 220, { color: 'a2', seed: 'vb' }); });
        c.part('pbar', function () { L.block(S, 460, 260, 140, 220, { color: 'a1', seed: 'pb' }); });
        c.part('thin', function () { L.line(S, 700, 300, 1100, 300, { color: 'a2', w: 'guide', seed: 'g1' }); });
        c.part('dash12', function () { L.line(S, 700, 420, 1100, 420, { color: 'a2', w: 12, dash: [18, 12], seed: 'd12' }); });
        c.part('rawdash', function () { S.raw('<path d="M700 500 L1100 500" fill="none" stroke="' + S.col('a2') + '" stroke-width="12" stroke-dasharray="14 10"/>', { bb: { x: 700, y: 494, w: 400, h: 12 } }); });
        c.part('thinArr', function () { L.arrow(S, 700, 580, 1100, 580, { color: 'a2', w: 'thin', seed: 'ta' }); });
        c.part('pale', function () { L.block(S, 1200, 260, 180, 160, { color: 'a2', tone: 0.3, seed: 'pl' }); });
        c.part('polySpot', function () { c.spot('ps', [[240, 760], [640, 760]]); });
      }, [
        K.B('One two three four five.', { show: ['vbar', 'pbar', 'thin', 'dash12', 'rawdash', 'thinArr', 'pale', 'polySpot'], focus: 'vbar' }),
        K.B('Six seven eight nine ten.', { focus: 'pbar' }),
        K.B('One two three four five.', { focus: 'thin' }),
        K.B('Six seven eight nine ten.', { focus: 'dash12' }),
        K.B('One two three four five.', { focus: 'rawdash' }),
        K.B('Six seven eight nine ten.', { focus: 'thinArr' }),
        K.B('One two three four five.', { focus: 'pale' }),
        K.B('Six seven eight nine ten.', { cue: 'ps' })
      ]);
      function snap(th, m) { var res = K.at(id, { beat: m, theme: th }); return { cue: res.cue, plate: K.plate(res) }; }
      return {
        dayV: snap('riso', 0), dayP: snap('riso', 1),
        nightV: snap('riso-night', 0), nightP: snap('riso-night', 1),
        thin: snap('riso', 2), dash12: snap('riso', 3), rawdash: snap('riso', 4),
        thinArr: snap('riso', 5), pale: snap('riso', 6), polySpot: snap('riso', 7)
      };`);
    ok(r.dayV.plate.has && r.dayV.plate.blend === 'multiply' && r.dayV.plate.opacity === 0.92 && r.dayV.plate.fills.includes('#ff4f8b') && r.dayV.plate.masks.includes('fb-plate-mask-in'),
      '8a Day violet block: pink Fitted Plate, multiply, 0.92 opacity, masked', r.dayV.plate);
    ok(r.dayP.plate.has && r.dayP.plate.fills.includes('#3d2da8'), '8a Day pink block: violet Fitted Plate', r.dayP.plate);
    ok(r.nightV.plate.has && r.nightV.plate.blend === 'screen' && r.nightV.plate.opacity === 0.92 && r.nightV.plate.fills.includes('#ff4f8b'),
      '8a Night cyan block: pink Fitted Plate, screen, 0.92 opacity', r.nightV.plate);
    ok(r.nightP.plate.has && r.nightP.plate.blend === 'screen' && r.nightP.plate.fills.includes('#5ccbf2'),
      '8a Night pink block: cyan Fitted Plate (#5ccbf2)', r.nightP.plate);
    ok(!r.thin.cue && !r.thin.plate.has && !r.dash12.cue && !r.dash12.plate.has && !r.rawdash.cue && !r.rawdash.plate.has,
      '8a thin/dashed lines (4 px guide, 12 px dashed, raw stroke-dasharray): 0 plates and 0 washes', { thin: r.thin, dash12: r.dash12, rawdash: r.rawdash });
    ok(!r.thinArr.cue && !r.thinArr.plate.has, '8a thin L.arrow (w: thin = 5 px): neither shaft nor arrowhead is plated (D2)', r.thinArr);
    ok(!r.pale.cue && !r.pale.plate.has, '8a pale wash (tone 0.3 < 0.67): 0 plates and 0 washes', r.pale);
    ok(r.polySpot.cue && r.polySpot.cue.cls === 'stroke' && !r.polySpot.plate.has, '8a explicit polyline c.spot preserves v4.1 stroke wash for backward compat', r.polySpot);

    /* 8b. L.num hero no-mark (a2, a1, paper, and via c.spot) */
    r = await ev(`var id = __pol('hero', function (S, c) { var L = Fable.look;
        c.part('n2', function () { var b = L.num(S, '+42', 420, 420, { size: 130, color: 'a2' }); c.spot('hn', b); });
        c.part('n1', function () { L.num(S, '11.2', 960, 420, { size: 110, color: 'a1' }); });
        c.part('np', function () { L.num(S, '99', 1480, 420, { size: 110, color: 'paper', on: '#19127a' }); });
      }, [
        K.B('One two three four five.', { show: ['n2', 'n1', 'np'], focus: 'n2' }),
        K.B('Six seven eight nine ten.', { focus: 'n1' }),
        K.B('One two three four five.', { focus: 'np' }),
        K.B('Six seven eight nine ten.', { cue: 'hn' })
      ]);
      return [0, 1, 2, 3].map(function (m) { var res = K.at(id, { beat: m }); return { cue: res.cue, plate: K.plate(res).has }; });`);
    ok(r.every((x) => x.cue === null && !x.plate), '8b L.num hero (a2, a1, paper, and c.spot): 0 cues and 0 plates', r);

    /* 8c. Strict 1-underline rule & rejections (Greek, boldsymbol, frac, =, bmatrix, wide, standalone eq, label, 2 terms, L.term lit) */
    r = await ev(`var id = __pol('strictU', function (S, c) { var L = Fable.look;
        var calc = L.eqRow(S, ['\\\\lambda\\\\mathbf{v}', '=', '\\\\lambda', '\\\\varepsilon', '\\\\frac{1}{2}', '\\\\begin{bmatrix}3\\\\\\\\3\\\\end{bmatrix}', 'x_1+x_2+x_3+x_4+x_5+x_6'], 960, 320, { size: 46, gap: 22 });
        c.part('calc', function () { calc.draw(); });
        var pair = L.eqRow(S, ['a', '+', 'b'], 520, 560, { size: 48 });
        c.part('p:0', function () { pair[0].draw(); });
        c.part('p:2', function () { pair[2].draw(); });
        c.part('solo', function () { L.eq(S, '= [3, 3]', 1020, 560, { size: 54 }); });
        c.part('lbl', function () { L.label(S, 'gain', 1420, 560, { size: 48 }); });
        c.part('tm', function () { L.term(S, 'eigenvalue', 960, 800, { size: 48 }); });
      }, [
        K.B('One two three four five.', { show: ['calc', 'p', 'solo', 'lbl'], focus: 'calc', cue: 'calc:0' }),
        K.B('Six seven eight nine ten.', { cue: 'calc:2' }),
        K.B('One two three four five.', { cue: 'calc:3' }),
        K.B('Six seven eight nine ten.', { cue: 'calc:1' }),
        K.B('One two three four five.', { cue: 'calc:4' }),
        K.B('Six seven eight nine ten.', { cue: 'calc:5' }),
        K.B('One two three four five.', { cue: 'calc:6' }),
        K.B('Six seven eight nine ten.', { focus: 'solo' }),
        K.B('One two three four five.', { focus: 'lbl' }),
        K.B('Six seven eight nine ten.', { focus: ['p:0', 'p:2'] }),
        K.B('One two three four five.', { show: 'tm', focus: ['p:0', 'tm'] }),
        K.B('Six seven eight nine ten.', { focus: 'tm', cue: 'calc:0' })
      ]);
      return Array.from({ length: 12 }, function (_, m) { var res = K.at(id, { beat: m }); return { m: m, cls: res.cue && res.cue.cls, plate: K.plate(res).has }; });`);
    ok(r[0].cls === 'text' && r[1].cls === 'text' && r[2].cls === 'text', '8c strict 1-underline: 46 px L.eqRow \\lambda\\mathbf{v}, \\lambda, and \\varepsilon each get 1 underline', r.slice(0, 3));
    ok([3, 4, 5, 6].every((m) => r[m].cls === null && !r[m].plate), '8c strict 1-underline rejects =, \\frac{1}{2}, bmatrix, and wide expression (> 6*size)', r.slice(3, 7));
    ok([7, 8, 9, 10, 11].every((m) => r[m].cls === null && !r[m].plate), '8c strict 1-underline rejects standalone 54 px L.eq, 48 px L.label, 2 lit eqRow parts, and any beat with L.term lit', r.slice(7, 12));

    /* 8d. L.figure silhouette filtering (L.within + L.shade + L.shine + L.texture + paper KO -> 1 outer plate) */
    r = await ev(`var id = __pol('figSil', function (S, c) { var L = Fable.look;
        c.part('fig', function () {
          var pts = __circ(960, 540, 180);
          L.figure(S, 'ball', function () {
            L.poly(S, pts, { color: 'a2', smooth: true, seed: 'fb' });
            L.within(S, pts, function () { L.block(S, 860, 460, 200, 160, { color: 'a1', seed: 'wi' }); }, { smooth: true });
            L.shade(S, pts, { smooth: true, seed: 'sh' });
            L.shine(S, pts, { smooth: true, seed: 'sn' });
            L.texture(S, pts, { kind: 'stipple', smooth: true, seed: 'tx' });
            L.disc(S, 920, 500, 30, { color: 'paper', seed: 'ko' });
          });
        });
      }, [K.B('One two three four five.', { show: 'fig', focus: 'fig' })]);
      var res = K.at(id, { beat: 0 });
      return { cue: res.cue, plated: res.plate && res.plate.plated, keys: res.plate && res.plate.keys };`);
    ok(r.cue === null && r.plated === 1, '8d L.figure with L.within/shade/shine/texture/KO: only the outer silhouette is plated (plated === 1)', r);

    /* 8e. Structural exemptions & cueSkipped (cue: 'chip' = 0 warns; cue: 'term' = cueSkipped warn, 0 fails; L.under / L.mark D1) */
    r = await ev(`var id = __pol('exm', function (S, c) { var L = Fable.look;
        c.part('term', function () { L.term(S, 'singular values', 560, 400, { size: 56 }); });
        c.part('chip', function () { L.chip(S, 'stage', 1360, 400, { size: 56 }); });
        c.part('leg', function () {
          var b = L.eq(S, '= [3, 3]', 960, 760, { size: 54 });
          L.mark(S, b, { color: 'a1', tone: 0.2 });
          L.under(S, b, { color: 'a1' });
        });
      }, [
        K.B('One two three four five.', { show: ['term', 'chip', 'leg'], cue: 'term' }),
        K.B('Six seven eight nine ten.', { cue: 'chip' }),
        K.B('One two three four five.', { focus: 'leg' })
      ]);
      var l0 = F.filmBeatLint(id, 0, 0, 'riso'), l1 = F.filmBeatLint(id, 0, 1, 'riso');
      var r0 = K.at(id, { beat: 0 }), r1 = K.at(id, { beat: 1 }), r2 = K.at(id, { beat: 2 });
      return {
        termMark: !!K.layer(r0) || K.plate(r0).has,
        termFails: l0.issues.length, termWarns: l0.warnings.map(function (w) { return w.rule; }),
        chipPlated: r1.plate && r1.plate.plated,
        chipFails: l1.issues.length, chipWarns: l1.warnings.map(function (w) { return w.rule; }),
        legMark: !!K.layer(r2) || K.plate(r2).has
      };`);
    ok(!r.termMark && r.termFails === 0 && r.termWarns.includes('cueSkipped'), '8e cue: term draws 0 marks and warns cueSkipped (0 fails)', r);
    ok(r.chipPlated >= 1 && r.chipFails === 0 && !r.chipWarns.includes('cueSkipped'), '8e cue: chip draws Fitted Plate and produces 0 cueSkipped warnings', r);
    ok(!r.legMark, '8e legacy L.under + L.mark execute cleanly and are never plated (D1)', r);

    /* 8f. 30fps motion & anti-flicker: bar:0..6 -> bar:3, KaTeX < 0.5 px frame-0 guard, prefix cap on active AND leaving */
    r = await ev(`var id = __pol('mot', function (S, c) { var L = Fable.look;
        for (var i = 0; i < 7; i++) (function (k) { c.part('bar:' + k, function () { L.block(S, 300 + k * 180, 300, 110, 260, { color: k === 6 ? 'a1' : 'a2', seed: 'mb' + k }); }); })(i);
        c.part('big', function () { L.eq(S, 'A', 960, 780, { size: 132 }); });
      }, [
        K.B('One two three four five.', { show: ['bar', 'big'], focus: 'bar' }),
        K.B('Six seven eight nine ten.', { focus: 'bar:3' }),
        K.B('One two three four five.', { focus: 'big' })
      ]);
      var ts = K.cueTimes(id);
      var b0 = K.at(id, { beat: 0 });
      var mid = K.at(id, { t: ts[1] + 0.15 });
      var k0 = K.at(id, { t: ts[2] });
      var k1 = K.at(id, { beat: 2 });
      /* prefix cap on leaving: 3 top-level prefixes -> 0 plates; next beat focus: a -> 0 leaving plates for b/c */
      var capId = __pol('capLeave', function (S, c) { var L = Fable.look;
        c.part('a', function () { L.block(S, 300, 400, 140, 180, { color: 'a2', seed: 'ca' }); });
        c.part('b', function () { L.block(S, 800, 400, 140, 180, { color: 'a2', seed: 'cb' }); });
        c.part('c', function () { L.block(S, 1300, 400, 140, 180, { color: 'a2', seed: 'cc' }); });
      }, [
        K.B('One two three four five.', { show: ['a', 'b', 'c'], focus: ['a', 'b', 'c'] }),
        K.B('Six seven eight nine ten.', { focus: 'a' })
      ]);
      var cts = K.cueTimes(capId);
      var c0 = K.at(capId, { beat: 0 }), c1 = K.at(capId, { t: cts[1] + 0.15 });
      return {
        b0Plated: b0.plate.plated,
        midIn: K.plate(mid).hasIn, midOut: K.plate(mid).hasOut,
        midMasks: K.plate(mid).masks.sort(),
        midLeaving: mid.plate.leaving.length,
        midKeys: mid.plate.keys,
        k0Shadows: K.plate(k0).kShadows.length,
        k1Shadows: K.plate(k1).kShadows.length,
        c0Plated: c0.plate.plated,
        c1HasOut: K.plate(c1).hasOut,
        c1Leaving: c1.plate.leaving.length,
        c1Plated: c1.plate.plated
      };`);
    ok(r.b0Plated === 7, '8f focus: bar (7 child parts under 1 prefix) plates all 7 bars', r);
    ok(r.midIn && r.midOut && r.midLeaving === 6 && r.midMasks.includes('fb-plate-mask-in') && r.midMasks.includes('fb-plate-mask-out') && r.midKeys.some((k) => /^bar:3 in s1\.00/.test(k)),
      '8f bar:0..6 -> bar:3: continuing bar:3 stays at s1.00 in g.cue-plate-in; leaving 6 sit in g.cue-plate-out with #fb-plate-mask-out', r);
    ok(r.k0Shadows === 0 && r.k1Shadows === 1, '8f KaTeX < 0.5 px frame-0 halo guard: 0 textShadow at beat start, 1 settled glyph plate', { k0: r.k0Shadows, k1: r.k1Shadows });
    ok(r.c0Plated === 0 && !r.c1HasOut && r.c1Leaving === 0 && r.c1Plated === 1,
      '8f prefix cap on leaving: 3-prefix beat emits 0 plates and spawns 0 phantom leaving plates on next beat', r);
  } finally { await b.close(); }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`cue test: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL cue in Chrome: ' + (e && e.stack || e)); }
}

/* ---------------- (7) every example film: 0 fails and the same warnings as before */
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
