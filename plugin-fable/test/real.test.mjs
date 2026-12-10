// Real things and the medium around them: the pose frame, marks along a path, the flow field and its stream lines,
// the travelling wave, the streaks of L.flow, the action-word list, and (in Chrome) L.figure, L.within, L.shade,
// L.shine, L.texture (all seven kinds), L.along, L.lens, L.flow, L.eddies, the paper knock-out, the scene clock c.now and the two
// rules textOnFigure and saidNotShown.   node test/real.test.mjs
// Part 1 needs Node only. Part 2 needs Chrome (as smoke.sh does). The throw-away project is made under $FABLE_TMP
// or the system temp folder and removed at the end; nothing is written inside the plugin.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..'), FABLE = join(PLUGIN, 'bin', 'fable');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const plain = (v) => JSON.parse(JSON.stringify(v));

/* ------------------------------------------------------------------ part 1: pure maths, Node only */
const ctx = { window: { Fable: { geo: { box: (x, y, w, h) => ({ x, y, w, h }) } } } };
for (const f of ['kit.js', 'film.js']) runInNewContext(readFileSync(join(PLUGIN, 'kit', 'kernel', f), 'utf8'), ctx);
const F = ctx.window.Fable, K = F.kit, G = F.geo;

/* frame: a pose, its inverse, lengths, angles, a pose inside a pose */
const P = G.frame(100, 200, 2, 90);
let p = P.pt(10, 0);
ok(near(p[0], 100) && near(p[1], 180), 'frame: local +x turned 90 degrees points up the screen', p);
p = P.inv(100, 180);
ok(near(p[0], 10) && near(p[1], 0), 'frame.inv undoes frame.pt', p);
ok(P.len(5) === 10 && P.ang(10) === 100 && P.k === 2 && P.turn === 90, 'frame: len, ang, k, turn');
ok(JSON.stringify(plain(G.frame(5, 6, 3, 0)([[1, 1], [0, 2]]))) === '[[8,9],[5,12]]', 'frame maps a point list', G.frame(5, 6, 3, 0)([[1, 1], [0, 2]]));
const q = P.pose({ x: 10, y: 0, k: 0.5, turn: 20 });
ok(near(q.x, 100) && near(q.y, 180) && near(q.k, 1) && q.turn === 110, 'frame.pose: a part carries its own parts', q);
const I = G.frame();
ok(JSON.stringify(plain(I([[3, 4]]))) === '[[3,4]]', 'frame with no arguments changes nothing');

/* spiral */
const sp = G.spiral(0, 0, 100, 2, 0);
ok(near(Math.hypot(sp[0][0], sp[0][1]), 12) && near(Math.hypot(sp[sp.length - 1][0], sp[sp.length - 1][1]), 100), 'spiral runs from near the centre out to r');
ok(G.spiral(0, 0, 50, 1, 0)[5][1] < 0 && G.spiral(0, 0, 50, -1, 0)[5][1] > 0, 'spiral: positive turns go counter-clockwise on screen');

/* marks, rake, evenly */
let m = K.marks([[0, 0], [100, 0]], 20);
ok(m.length === 5 && near(m[0].x, 10) && near(m[4].x, 90) && m[0].tx === 1 && near(m[0].ny, -1) && near(m[0].nx, 0), 'marks: one every pitch, the left side is up for a path that runs right', plain(m[0]));
m = K.marks([[0, 0], [100, 0]], 20, 5);
ok(near(m[0].x, 15) && m.length === 5, 'marks: shift slides them along', m.map((v) => v.x));
m = K.marks([[0, 0], [100, 0]], 20, 20);
ok(near(m[0].x, 10), 'marks: a shift of one pitch is the same picture (a belt that runs)', m[0].x);
ok(K.marks([[0, 0]], 20).length === 0, 'marks: a path of one point has none');
ok(JSON.stringify(plain(K.rake(0, 0, 0, 100, 3))) === '[[0,0],[0,50],[0,100]]', 'rake', K.rake(0, 0, 0, 100, 3));
const ev = K.evenly([[0, 0], [30, 0], [30, 40]], 10);
ok(ev.length === 8 && near(ev[7][1], 40) && ev.every((v, i) => !i || near(Math.hypot(v[0] - ev[i - 1][0], v[1] - ev[i - 1][1]), 10, 1.6)), 'evenly: even steps, both ends kept', ev.length);

/* field: the flow round a body that closes behind it */
const U = 400, closed = K.field({ wind: [U, 0], body: { x: 0, y: 0, r: 100 } });
let v = closed(-101, 0);
ok(Math.hypot(v[0], v[1]) < 0.06 * U, 'field: the medium stands still at the front of the body', v);
v = closed(0, -100.5);
ok(near(v[0], 2 * U, 0.03 * U) && Math.abs(v[1]) < 1, 'field: twice the wind speed at the side', v);
v = closed(5000, 4000);
ok(near(v[0], U, 1) && Math.abs(v[1]) < 1, 'field: the plain wind far away', v);
ok(closed(10, 10)[0] === 0 && closed.inside(10, 10) && !closed.inside(200, 0) && !closed.wake(200, 0), 'field: nothing flows inside a body; no wake when the flow closes');
const skin = K.field({ wind: [U, 0], body: { x: 0, y: 0, r: 100, skin: 20 } });
ok(skin(0, -102)[0] < 0.2 * closed(0, -102)[0] && skin(0, -300)[0] > 0.99 * closed(0, -300)[0], 'field: skin slows the medium at the surface only', [skin(0, -102)[0], skin(0, -300)[0]]);

/* field: a body the flow lets go of */
const even = K.field({ wind: [U, 0], body: { x: 0, y: 0, r: 100, leave: [90, 90] } });
ok(even.wake(300, 0) && even.wake(900, 60) && !even.wake(300, 160) && !even.wake(-300, 0), 'field: a wake as wide as the gap between the two points, behind the body only');
ok(Math.hypot(...even(300, 0)) < 0.25 * U, 'field: the wake is slow', even(300, 0));
ok(near(even.bodies[0].w[1], 0, 1e-9) && near(even.bodies[0].sa[1], 100, 1) && near(even.bodies[0].sb[1], -100, 1), 'field: an even wake runs straight; sa is the lower point, sb the upper', plain(even.bodies[0]));
const late = K.field({ wind: [U, 0], body: { x: 0, y: 0, r: 100, leave: [80, 126] } }), lb = late.bodies[0];
ok(lb.w[1] > 0.1 && lb.sb[0] > 40 && lb.sa[0] < 0, 'field: the side that holds on longer throws the wake to the other side', plain(lb));
ok(lb.trail.length > 20 && lb.trail[20][1] > lb.trail[0][1] + 20 && late.wake(lb.trail[8][0], lb.trail[8][1]), 'field: trail is the middle line of the wake', lb.trail[20]);
const flip = K.field({ wind: [U, 0], body: { x: 0, y: 0, r: 100, leave: [126, 80] } });
ok(flip.bodies[0].w[1] < -0.1, 'field: swap the two sides and the wake goes the other way', flip.bodies[0].w);
/* stream lines never enter the body or the wake, and never cross */
const WIDE = [-700, -700, 2400, 700], lines = K.streams(late, K.rake(-600, -300, -600, 300, 12), { n: 300, box: WIDE });
ok(lines.length === 12 && lines.every((l) => l.length > 50 && l.dt === 1 / 30), 'streams: one line per seed, each with its dt', lines.map((l) => l.length));
ok(lines.every((l) => l.every((pt) => !late.inside(pt[0], pt[1]) && !late.wake(pt[0], pt[1]))), 'streams: no line enters the body or its wake');
const yAt = (l, x) => { for (let i = 1; i < l.length; i++) if (l[i][0] >= x) return l[i][1]; return null; };
ok([-400, 0, 150, 400, 900].every((x) => { const ys = lines.map((l) => yAt(l, x)); return ys.every((y, i) => y != null && (!i || y > ys[i - 1])); }), 'streams: the lines keep their order (they never cross)');
const fast = lines[5], gap = (i) => Math.hypot(fast[i][0] - fast[i - 1][0], fast[i][1] - fast[i - 1][1]);
ok(near(gap(2), U / 30, 1.5), 'stream: the points are one dt of travel apart', gap(2));
/* stop conditions, back */
const front = K.stream(closed, -400, 0, { n: 400, box: WIDE });
ok(front.length > 20 && front.length < 400 && front.every((pt) => pt[0] < -99), 'stream: the line aimed at the front stops there', front.length);
ok(K.stream(closed, 50, 0, { box: WIDE }).length === 1 && K.stream(closed, -5000, 0).length === 1, 'stream: a start inside a body, or off the stage, goes nowhere');
const boxed = K.stream({ wind: [300, 0] }, 0, 0, { n: 400, box: [0, -10, 500, 10] });
ok(boxed[boxed.length - 1][0] <= 500 && boxed.length < 60, 'stream: stops at the box', boxed.length);
const back = K.stream({ wind: [300, 0] }, 0, 0, { n: 10, back: true });
ok(back[back.length - 1][0] === 0 && back[0][0] < -90, 'stream back: where it came from, the start point last', back[0]);
/* swirl, source, a field given as a function */
v = K.field({ swirl: { x: 0, y: 0, v: 100, r: 50 } })(50, 0);
ok(near(v[0], 0) && near(v[1], -100), 'field: a swirl turns counter-clockwise on screen', v);
v = K.field({ source: { x: 0, y: 0, v: 100, r: 50 } })(100, 0);
ok(near(v[0], 50) && near(v[1], 0), 'field: a source pushes outwards, weaker with distance', v);
const fn = K.field((x) => [x, 7]);
ok(fn(3, 0)[0] === 3 && fn(3, 0)[1] === 7 && !fn.inside(0, 0) && fn.bodies.length === 0, 'field: a plain function is taken as it is');

/* wave: travels, stays calm before `from`, is the same for the same t */
const base = [[0, 0], [600, 0]], w0 = K.wave(base, { amp: 10, len: 100, t: 0, speed: 100 }), w1 = K.wave(base, { amp: 10, len: 100, t: 0.5, speed: 100 });
ok(w0.length === w1.length && w0.some((pt, i) => Math.abs(pt[1] - w1[i][1]) > 5), 'wave: moves with t');
ok(K.wave(base, { amp: 10, len: 100, t: 1, speed: 100 }).every((pt, i) => near(pt[1], w0[i][1], 1e-6)), 'wave: one wavelength later is the same picture');
ok(Math.max(...w0.map((pt) => Math.abs(pt[1]))) <= 10.001, 'wave: never larger than amp');
const wf = K.wave(base, { amp: 10, len: 100, t: 0.3, from: 0.5 });
ok(wf.filter((pt) => pt[0] <= 299).every((pt) => Math.abs(pt[1]) < 1e-9) && wf.some((pt) => Math.abs(pt[1]) > 8), 'wave: calm before `from`, full size after');
ok(JSON.stringify(K.wave(base, { rough: 1, seed: 3, t: 0.2 })) === JSON.stringify(K.wave(base, { rough: 1, seed: 3, t: 0.2 })), 'wave: rough is the same every time for one seed');

/* flowAt, cut: streaks ride the line at the medium's speed */
const line = []; for (let i = 0; i <= 90; i++) line.push([i * 10, 0]); line.dt = 1 / 30;
const s0 = K.flowAt(line, 0, { dash: 0.2, every: 1 }), s1 = K.flowAt(line, 0.5, { dash: 0.2, every: 1 });
ok(s0.length === 3 && s1.length === 3 && s0.every((s) => s[1] - s[0] <= 6.001), 'flowAt: one streak every `every` seconds, `dash` seconds long', [s0, s1]);
ok(near(s1[0][1] - s0[0][1], 15) || near(s1[0][1] - s0[1][1], 15) || near(s1[1][1] - s0[0][1], 15), 'flowAt: half a second later the streaks are half a second of travel on', [s0, s1]);
ok(JSON.stringify(K.flowAt(line, 1, { dash: 0.2, every: 1 })) === JSON.stringify(s0), 'flowAt: the same picture one period later (it loops)');
const c = K.cut(line, 2.5, 4.5);
ok(JSON.stringify(plain(c)) === '[[25,0],[30,0],[40,0],[45,0]]', 'cut: the part of a line between two fractional points', c);

/* says: the action words of a clause */
const says = (t) => plain(K.says(t));
ok(JSON.stringify(says('The air clings to the rough side and lets go late.')) === '["clings","lets"]', 'says: clings, lets', says('The air clings to the rough side and lets go late.'));
ok(JSON.stringify(says('It clung, then peeled away and was pushed.')) === '["clung","peeled","pushed"]', 'says: past forms, as spoken', says('It clung, then peeled away and was pushed.'));
ok(says('The mean of the three numbers is four.').length === 0 && says('A slow fall in price is a cross to bear.').length === 0, 'says: no action in a plain statement; slow, fall, cross as nouns do not count');
ok(says('The gap slowly opens and the heat rises.').length === 2 && says('').length === 0 && says(null).length === 0, 'says: verb forms of everyday words count', says('The gap slowly opens and the heat rises.'));
const n1 = n;
console.log(`real maths: ${n1} checks`);

/* ------------------------------------------------------------------ part 2: the look and the rules, in Chrome */
const BASE = process.env.FABLE_TMP || tmpdir();
mkdirSync(BASE, { recursive: true });
const PROJ = mkdtempSync(join(BASE, 'fable-real-'));
const film = (id, src) => { mkdirSync(join(PROJ, 'films'), { recursive: true }); writeFileSync(join(PROJ, 'films', id + '.js'), src); };
const fable = (...args) => { const r = spawnSync(FABLE, [...args, '--dir', PROJ], { encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const HEAD = "allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean']";

/* every look call once; window.__r records what the test reads */
film('kit', `(function () {
  var G = Fable.geo, K = Fable.kit;
  function draw(S, c) {
    var L = Fable.look, x = c.v('x', 500), R = window.__r = { now: c.now, x: x };
    c.part('thing', function () {
      R.box = L.figure(S, 'thing', { x: x, y: 540, k: 2, turn: c.v('turn', 0) }, function (P) {
        var body = P(G.ellipse(0, 0, 100, 100, 48));
        L.path(S, body, { fill: 'a1', stroke: false });
        L.within(S, body, function () {
          L.path(S, P([[-200, 0], [200, 0]]), { color: 'a2', w: 16 });
          L.along(S, P([[-100, 30], [100, 30]]), { mark: 'slant', pitch: 30, len: 16, w: 5 });
          L.texture(S, body, 'scuff', { n: 12 });
          L.texture(S, body, 'stipple', { n: 12, color: 'a2' });
          L.texture(S, body, 'grain', { angle: 20 });
          L.texture(S, body, 'hatch', { angle: 90, color: 'a2', cross: true });
          L.texture(S, body, 'weave', { folds: 2 });
          L.texture(S, body, 'contour', { n: 99, grade: 1 });
          L.texture(S, body, 'rays', { n: 12, color: 'a2' });
        });
        L.shade(S, body, { light: 135 });
        L.shade(S, body, { light: 135, kind: 'lines' });
        L.shine(S, body, { light: 135 });
        L.shine(S, body, { kind: 'rim' });
        L.label(S, 'own', P.x, P.y, { size: 44 });
      });
    });
    c.part('air', function () {
      var f = K.field({ wind: [300, 0], body: { x: 1300, y: 300, r: 60, leave: [85, 120] } });
      R.flow = L.flow(S, K.streams(f, K.rake(1000, 180, 1000, 420, 4), { n: 200, box: [1000, 0, 1800, 600] }), { t: c.now });
      L.flow(S, [[[1000, 700], [1800, 700]]], { t: c.now, speed: 200, dots: true, base: 0 });
      L.eddies(S, f.bodies[0].trail.slice(0, 10), { t: c.now, n: 3 });
    });
    c.part('lens', function () {
      R.lens = L.lens(S, { at: [x + 150, 470], r: 30, to: [1100, 860], R: 150 }, function (Z) {
        L.path(S, Z(G.ellipse(x, 540, 200, 200, 48)), { fill: 'a1', stroke: false });
        L.label(S, 'in', 1100, 860, { size: 44 });
      });
    });
    c.part('rail', function () { R.along = L.along(S, [[200, 1000], [700, 1000]], { pitch: 50, mark: 'tick', len: 30, shift: c.now * 40 }); });
    R.solids = S.solids.length; R.strokes = S.strokes.length;
    R.figs = S.texts.map(function (t) { return t.str + ':' + (t.fig || ''); });
  }
  Fable.film({ id: 'kit', name: 'Kit', ${HEAD}, shots: [{ id: 'a', scene: 's', draw: draw, beats: [
    { say: 'One two three four five.', show: ['thing', 'air', 'lens', 'rail'], focus: ['thing', 'air'] },
    { say: 'Six seven eight nine ten.', set: { x: { to: 700, over: 2, as: 'linear' }, turn: { to: 90, over: 2, as: 'linear' } } } ] }] });
})();`);

/* textOnFigure: a name on a figure fails; the figure's own mark, a name beside it and a name on a plain block do not;
   a figure that moves under a name mid-beat fails there */
film('onfig', `(function () {
  var G = Fable.geo;
  function thing(S, x, own) {
    var L = Fable.look;
    return L.figure(S, 'thing', { x: x, y: 540, k: 2 }, function (P) {
      L.path(S, P(G.ellipse(0, 0, 100, 100, 48)), { fill: 'a1', stroke: false });
      if (own) L.label(S, 'stamp', P.x, P.y, { size: 44 });
    });
  }
  function draw(S, c) {
    var L = Fable.look;
    c.part('thing', function () { thing(S, c.v('x', 600), true); });
    c.part('on', function () { L.label(S, 'on it', 600, 480, { size: 44 }); });
    c.part('beside', function () { L.label(S, 'beside', 1100, 540, { size: 44 }); });
    c.part('block', function () { L.block(S, 1400, 60, 300, 250, { color: 'a1' }); L.label(S, 'chip', 1550, 185, { size: 44 }); });
    c.part('window', function () { L.within(S, G.ellipse(300, 880, 120, 120, 40), function () { L.block(S, 100, 700, 400, 400, { color: 'a1' }); }); });
    c.part('onwin', function () { L.label(S, 'glass', 300, 880, { size: 44 }); });
    c.part('lens', function () { L.lens(S, { at: [600, 660], r: 30, to: [1500, 860], R: 130 }, function () {}); });
    c.part('onlens', function () { L.label(S, 'view', 1500, 860, { size: 44 }); });
  }
  Fable.film({ id: 'onfig', name: 'On a figure', ${HEAD}, shots: [{ id: 'a', scene: 's', draw: draw, beats: [
    { say: 'One two three four five.', show: ['thing', 'beside', 'block'], focus: 'thing' },
    { say: 'Six seven eight nine ten.', show: 'on', focus: 'on' },
    { say: 'One two three four five.', hide: 'on', show: ['window', 'onwin'], focus: 'onwin' },
    { say: 'Six seven eight nine ten.', hide: ['window', 'onwin'], show: ['lens', 'onlens'], focus: 'onlens' },
    { say: 'One two three four five.', hide: ['lens', 'onlens'], set: { x: { to: 1600, over: 1.6, as: 'linear' } } },
    { say: 'Six seven eight nine ten.', show: 'on', allow: ['textOnFigure'], set: { x: { to: 600, as: 'step' } } } ] }] });
})();`);

/* L.table in a real film: every kind, a row that flies (K.tweenBox) leaving a ghost, a wash band that moves; the
   rules and frames of the table never trip the text checks. Pale fills print as washes (no dot screen) unless asked. */
film('table', `(function () {
  var K = Fable.kit;
  function draw(S, c) {
    var L = Fable.look, fly = c.v('fly', 0), band = c.v('band', 0);
    var t = L.table(S, { cols: ['name', 'city', 'score'], rows: [['Ann', 'Oslo', 12], ['Bo', null, 7.5], ['Cy', 'Rome', NaN], ['Di', 'Pune', 3]], x: 300, y: 160, size: 52, index: true });
    window.__t = { box: t.box, rowH: t.rowH, colX: t.colX };
    c.part('table', function () {
      t.draw({ skip: [1], each: function (r, c2) { return c2 === -1 && r === 0 ? { kind: 'key' } : r === 2 && c2 === 2 ? { kind: 'missing' } : r === Math.round(band) && r >= 0 ? { kind: 'wash' } : null; } });
    });
    c.part('ghost', function () { t.row(1).draw({ kind: 'ghost' }); });
    c.part('flyer', function () {
      var a = t.row(1).box, b = { x: 1180, y: 600, w: a.w, h: a.h }, q = K.tweenBox(a, b, fly, 120);
      t.row(1).draw({ dx: q.x - a.x, dy: q.y - a.y, kind: 'wash', color: 'a2', tone: 0.2 });
    });
    c.part('swatch', function () { L.block(S, 1300, 160, 200, 120, { tone: 0.3 }); L.block(S, 1540, 160, 200, 120, { tone: 0.3, screen: 'dot' }); });
  }
  Fable.film({ id: 'table', name: 'Table', ${HEAD}, shots: [{ id: 'a', scene: 's', draw: draw, beats: [
    { say: 'One two three four five.', show: ['table', 'swatch'], focus: 'table' },
    { say: 'Six seven eight nine ten.', show: ['ghost', 'flyer'], set: { fly: { to: 1, over: 2, as: 'linear' }, band: { to: 3, over: 2, as: 'linear' } } } ] }] });
})();`);

/* tooManyWords and L.table: the cells of a table are data, not prose (the 'table' film above lights 12 word cells and
   needs no allow). A wall of word cells (more than 30 lit) still fails, and so does a sentence set in a cell. */
film('wall', `(function () {
  var W = ['ant', 'bee', 'cat', 'dog', 'eel', 'fox', 'gnu', 'hen'];
  function draw(S, c) {
    var L = Fable.look;
    c.part('grid', function () {
      L.table(S, { cols: ['one', 'two', 'three', 'four'], rows: W.map(function (w) { return [w, w + 's', 'big ' + w, 'no']; }), cy: 540, size: 40 }).draw();
    });
    c.part('prose', function () {
      L.table(S, { cols: 2, rows: [['note', 'this cell holds one whole long sentence here']], cy: 540, size: 40 }).draw();
    });
    c.part('few', function () {
      L.table(S, { cols: ['name', 'kind'], rows: [['New York City', 'port'], ['Rome', 'old town']], cy: 540, size: 44 }).draw();
      L.label(S, 'two towns', 960, 880, { size: 44 });
    });
  }
  Fable.film({ id: 'wall', name: 'Wall', ${HEAD}, shots: [{ id: 'a', scene: 's', draw: draw, beats: [
    { say: 'One two three four five.', show: 'grid', focus: 'grid' },
    { say: 'Six seven eight nine ten.', hide: 'grid', show: 'prose', focus: 'prose' },
    { say: 'One two three four five.', hide: 'prose', show: 'few', focus: 'few' } ] }] });
})();`);

/* saidNotShown: an action is named over a frozen picture -> a hint. A reveal, a moving number, a medium on the scene
   clock and a clause with no action are quiet; a card is never tested. */
film('said', `(function () {
  function draw(S, c) {
    var L = Fable.look, K = Fable.kit, x = c.v('x', 400);
    c.part('box', function () { L.block(S, x, 400, 300, 300, { color: 'a2', seed: 'b' }); });
    c.part('more', function () { L.block(S, 1300, 400, 200, 200, { color: 'a1', seed: 'm' }); });
    c.part('air', function () { L.flow(S, [[[200, 900], [1700, 900]]], { t: c.now, speed: 300 }); });
  }
  Fable.film({ id: 'said', name: 'Said', ${HEAD}, shots: [
    { id: 'card', card: true, say: 'The air pushes the ball sideways.', draw: function (S) { Fable.look.card(S, ['Said', 'and', 'shown']); } },
    { id: 'a', scene: 's', draw: draw, beats: [
      { say: 'Here is one plain violet block.', show: 'box', focus: 'box' },
      { say: 'The air pushes the block along.' },
      { say: 'The air pushes it once more.', set: { x: 700 } },
      { say: 'Then a second block is pulled in.', show: 'more' },
      { say: 'The block is four units wide.' },
      { say: 'Now the air streams under it.', show: 'air' },
      { say: 'It streams on and never stops.' },
      { say: 'The stream drags the block again.', hide: 'air', allow: ['saidNotShown'] } ] }] });
})();`);

const { launch } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'chrome.mjs')).href);
const T = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'film.mjs')).href);
let chrome = true;
try {
  const b = await launch();
  try {
    const { pg } = await T.loadFilm(b, T.filmPaths(PROJ, 'kit'), { silent: true });
    const at = async (when) => { await pg.eval(`__film.frame(0, null, ${JSON.stringify(when)})`); return pg.eval('window.__r'); };
    const fills = `(function () { var g = document.querySelector('g[data-part="thing"]'); return [].map.call(g.querySelectorAll('path'), function (p) { return p.getAttribute('d'); }).join('|').length; })()`;
    const B2 = await pg.eval('__film.info().shots[0].beats[1].start');
    let r = await at({ t: 0.5 });
    ok(near(r.now, 0.5) && near(r.x, 500), 'c.now is the scene clock', r.now);
    ok(near(r.box.x, 300, 3) && near(r.box.w, 400, 6) && near(r.box.cy, 540, 3), 'L.figure returns the box of the thing (what is cut to it does not grow the box)', r.box);
    ok(r.solids === 2, 'a figure registers its filled shape once, and a lens its window; shapes cut inside them are not solids', r.solids);
    ok(JSON.stringify(r.figs) === '["OWN:thing","IN:lens1100:860"]', 'text drawn inside a figure or a lens belongs to it', r.figs);
    ok(near(r.lens.cx, 1100, 1) && near(r.lens.w, 308, 2), 'L.lens returns the box of its window', r.lens);
    ok(r.flow.w > 700 && r.along.w > 500, 'L.flow and L.along return their boxes', [r.flow, r.along]);
    /* every look call left its marks; one element per flow, per eddies, per texture */
    const dom = await pg.eval(`(function () {
      var svg = document.querySelector('svg'), clips = svg.querySelectorAll('clipPath').length, grouped = svg.querySelectorAll('g[clip-path] g[style*="mix-blend-mode"]').length;
      var paperRgb = Fable.color.parse(Fable.themes.riso.paper.color);
      var ko = [].filter.call(svg.querySelectorAll('path'), function (p) { var c = (p.getAttribute('fill') !== 'none' ? p.getAttribute('fill') : p.getAttribute('stroke')) || ''; if (!/^#[0-9a-f]{6}$/i.test(c)) return false; var q = Fable.color.parse(c); return q && Math.abs(q[0] - paperRgb[0]) <= 16 && Math.abs(q[1] - paperRgb[1]) <= 16 && Math.abs(q[2] - paperRgb[2]) <= 16; }).length;
      var air = document.querySelector('g[data-part="air"]');
      return { clips: clips, grouped: grouped, ko: ko, airPaths: air.querySelectorAll('path').length, evenodd: svg.querySelectorAll('path[fill-rule="evenodd"]').length };
    })()`);
    ok(dom.clips >= 8, 'L.within, L.shade, L.shine, L.texture and L.lens cut their drawing to the outline', dom.clips);
    ok(dom.grouped === 0, 'a cut never wraps a blended run in a group (the two inks still print over what lies under)', dom.grouped);
    ok(dom.ko >= 4, "colour 'paper' is a knock-out: the paper as printed, laid over the ink", dom.ko);
    ok(dom.airPaths === 4, 'one element each for the faint lines, the streaks, the dots and the eddies, however many there are', dom.airPaths);
    ok(dom.evenodd >= 1, 'the flat L.shade is cut as a ring (the dark side only)', dom.evenodd);
    /* the medium moves with the scene clock, with no `set` */
    const airAt = async (t) => { await at({ t }); return pg.eval(`document.querySelector('g[data-part="air"]').innerHTML.length + ':' + document.querySelector('g[data-part="air"]').innerHTML.slice(-400)`); };
    const a1 = await airAt(0.5), a2 = await airAt(0.9), a3 = await airAt(0.5);
    ok(a1 !== a2 && a1 === a3, 'L.flow and L.eddies move with c.now, and a frame is the same whenever it is drawn');
    /* a figure keeps its grain and its marks while it moves and turns: same number of marks, same seeds */
    await at({ t: 0.5 });
    const f1 = await pg.eval(fills), seeds1 = await pg.eval(`[].map.call(document.querySelectorAll('g[data-part="thing"] [data-seed]'), function (e) { return e.getAttribute('data-seed'); }).join(',')`);
    r = await at({ t: B2 + 1 });
    const f2 = await pg.eval(fills), seeds2 = await pg.eval(`[].map.call(document.querySelectorAll('g[data-part="thing"] [data-seed]'), function (e) { return e.getAttribute('data-seed'); }).join(',')`);
    ok(near(r.x, 600) && near(r.box.cx, 600, 3), 'the figure follows its pose', r.box);
    ok(Math.abs(f1 - f2) < f1 * 0.12 && seeds1 === seeds2, 'a moving, turning figure keeps its marks and its seeds (no shimmer)', [f1, f2]);
    const l = await pg.eval('__film.lintBeat(0, 0)');
    ok(!l.issues.some((x) => x.rule === 'textOnFigure') && !l.issues.some((x) => x.rule === 'textOnLine'), 'own text on its figure, and text in a lens, are clean', l.issues);
    /* the surfaces print through plate grain: no texture or shine mark is a bare vector (each sits in a filtered run) */
    const marks = await pg.eval(`(function () {
      var g = document.querySelector('g[data-part="thing"]'), raw = [].filter.call(g.querySelectorAll('path'), function (p) { return /Z/.test(p.getAttribute('d') || '') && p.getAttribute('fill') && p.getAttribute('fill') !== 'none'; });
      return { circles: [].filter.call(g.querySelectorAll('path'), function (p) { return /a[0-9.]+ [0-9.]+ 0 1 0/.test(p.getAttribute('d') || ''); }).length,
        bare: raw.filter(function (p) { var e = p; while (e && e !== g) { if (e.getAttribute && e.getAttribute('filter')) return false; e = e.parentNode; } return true; }).length };
    })()`);
    ok(marks.circles === 0, 'L.texture and L.shine stamp no vector circles (grit and flecks are irregular)', marks);
    ok(marks.bare === 0, 'every texture, shine and fill mark prints through a grain filter', marks);
  } finally { await b.close(); }
  try {
    const b2 = await launch();
    try {
      const { pg } = await T.loadFilm(b2, T.filmPaths(PROJ, 'table'), { silent: true });
      await pg.eval('__film.frame(0, null, { t: 0.5 })');
      const d = await pg.eval(`(function () {
        var svg = document.querySelector('svg'), sw = document.querySelector('g[data-part="swatch"]'), tb = document.querySelector('g[data-part="table"]');
        var dots = function (g) { return [].filter.call(g.querySelectorAll('path'), function (p) { return /a[0-9.]+ [0-9.]+ 0 1 0/.test(p.getAttribute('d') || ''); }).length; };
        var tint = [].filter.call(sw.querySelectorAll('g[opacity]'), function (g) { return +g.getAttribute('opacity') > 0.3 && +g.getAttribute('opacity') < 0.4; }).length;
        return { tableDots: dots(tb), swatchDots: dots(sw), tint: tint };
      })()`);
      ok(d.tableDots === 0 && d.tint >= 1, 'a pale fill and a table wash print as a wash (one run at the tone), no dots', d);
      ok(d.swatchDots === 1, "screen: 'dot' still prints its dots when asked", d);
      const tb = await pg.eval('window.__t');
      ok(tb.box.w > 600 && tb.colX.length === 3, 'L.table lays out in Chrome (real type measures)', tb);
    } finally { await b2.close(); }
  } catch (e) { if (!(e && e.constructor && e.constructor.name === 'EnvError')) { bad++; console.log('FAIL table in Chrome: ' + (e && e.stack || e)); } }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`real look: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL look in Chrome: ' + (e && e.stack || e)); }
}

if (chrome) {
  let r = fable('check', 'onfig', '--verbose');
  ok(r.code === 1 && /01\.2 a FAIL textOnFigure "ON IT" figure=thing .*\| fix: a name or a formula sits on a drawn thing/.test(r.out), 'textOnFigure: a name on a figure fails, with its fix', r.out);
  ok(!/01\.[1-4] a FAIL textOnFigure "(STAMP|BESIDE|CHIP)"/.test(r.out) && !/01\.[1-4] a [A-Z]+ \w+ [^\n]*"STAMP"/.test(r.out), "textOnFigure: the figure's own mark, a name beside it and a name on a plain block are clean", r.out);
  ok(/01\.5 a FAIL textOverlap "STAMP" "BESIDE" \(mid-beat, [^)]+\)/.test(r.out), "mid-beat crossing: the moving figure's mark runs over the name beside it, and fails with no voice", r.out);
  ok(/01\.3 a FAIL textOnFigure "GLASS"/.test(r.out) && /01\.4 a FAIL textOnFigure "VIEW" figure=lens/.test(r.out), 'textOnFigure: a name on an L.within outline and on the window of an L.lens', r.out);
  ok(/01\.5 a FAIL textOnFigure "BESIDE".*\(mid-beat\b/.test(r.out), 'textOnFigure: a figure that passes under a name in the middle of a beat', r.out);
  ok(!/01\.6 a FAIL/.test(r.out) && /01\.6 a ALLOW textOnFigure "ON IT"/.test(r.out), 'textOnFigure: allow on the beat', r.out);
  ok(/check: \d+ ok, 1 allow, 4 fail, /.test(r.out), 'textOnFigure: four beats fail, one is allowed, the clean one passes', r.out);

  r = fable('check', 'table', '--verbose');
  ok(r.code === 0 && !/textOnLine|textNearLine|textOverlap|lowContrast/.test(r.out), 'L.table: plain, key, wash, ghost, missing and a flying row pass the text checks (mid-beat too)', r.out);

  ok(!/tooManyWords/.test(r.out), 'tooManyWords: the cells of an L.table are data; a 4 x 3 table with an index needs no allow', r.out);
  r = fable('check', 'wall', '--verbose');
  ok(/01\.1 a FAIL tooManyWords cells=36 limit=30/.test(r.out), 'tooManyWords: a wall of word cells (36 lit, limit 30) still fails', r.out);
  ok(/01\.2 a FAIL tooManyWords words=8 limit=6/.test(r.out), 'tooManyWords: a sentence set in a cell counts as prose', r.out);
  ok(!/01\.3 a (FAIL|ALLOW) tooManyWords/.test(r.out), 'tooManyWords: short names in cells (up to 3 words each) plus a 2-word label are clean', r.out);

  r = fable('check', 'said', '--verbose');
  ok(r.code === 0 && /02\.2 a WARN saidNotShown says=pushes \| fix: the voice names an action and the picture does not change/.test(r.out), 'saidNotShown: an action over a frozen picture is a hint, never a fail', r.out);
  ok(!/0(1\.1|2\.1|2\.3|2\.4|2\.5|2\.6|2\.7) \S+ WARN saidNotShown/.test(r.out), 'saidNotShown: quiet for a card, a reveal, a moving number, a clause with no action and a medium on c.now', r.out);
  ok(!/02\.8 a WARN saidNotShown/.test(r.out), 'saidNotShown: allow on the beat', r.out);
  r = fable('plan', 'said');
  ok(r.code === 0 && /shown: 4 of 6 beats that name an action change the picture in that beat \(show, hide or set\); decide what moves in: 02\.2 02\.7/.test(r.out), 'plan: said and shown counts, and the beats still to decide', r.out);
  r = fable('strip', 'kit', 'a', '--n', '3');
  ok(r.code === 0 && /3 frames of shot a/.test(r.out), 'fable strip draws a film that uses every new call', r.out);
  r = fable('check', 'kit');
  ok(r.code === 0 && /check: \d+ ok, \d+ allow, 0 fail/.test(r.out), 'fable check passes a film that uses every new call', r.out);
  console.log(`real look, textOnFigure, saidNotShown: ${n - n1} checks`);
}
if (!process.env.FABLE_KEEP) rmSync(PROJ, { recursive: true, force: true }); else console.log(PROJ);
console.log(`real: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
