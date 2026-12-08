// Motion tools: time laws and delay on `set`, the kit maps (onCurve, hop, steps, sim, trail), tween with unequal
// point counts, the mid-beat lint (beat and set-progress samples), the text-on-a-line lint, ghost text (c.dim(0)),
// focus-tied callouts (tie), c.carry, the light-walk framing exemption, `fable strip` (one, many, --moving: set, c.now
// and a default c.carry glide), two same-word labels that cross a line once (no false ride) and the run journal.
// node test/motion.test.mjs
// Part 1 needs Node only. Part 2 needs Chrome (as smoke.sh does). The throw-away project is made under $FABLE_TMP
// or the system temp folder and removed at the end; nothing is written inside the plugin.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..'), FABLE = join(PLUGIN, 'bin', 'fable');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
function throws(fn, rx) { try { fn(); } catch (e) { return rx.test(String(e.message)); } return false; }

/* ------------------------------------------------------------------ part 1: pure maths, Node only */
const ctx = { window: { Fable: { geo: { box: (x, y, w, h) => ({ x, y, w, h }) } } } };
for (const f of ['kit.js', 'film.js']) runInNewContext(readFileSync(join(PLUGIN, 'kit', 'kernel', f), 'utf8'), ctx);
const F = ctx.window.Fable, K = F.kit, G = F.geo, plain = (v) => JSON.parse(JSON.stringify(v));

/* tween: equal counts are the old pointwise mix; unequal counts keep both end shapes exactly */
ok(JSON.stringify(G.tween([[0, 0], [10, 0]], [[0, 10], [10, 30]], 0.5)) === '[[0,5],[10,15]]', 'tween equal counts', G.tween([[0, 0], [10, 0]], [[0, 10], [10, 30]], 0.5));
const TRI = [[0, 0], [10, 0], [10, 10]], PENT = [[0, 0], [4, 0], [8, 0], [8, 4], [8, 8]];
const t0 = plain(G.tween(TRI, PENT, 0)), t1 = plain(G.tween(TRI, PENT, 1)), tb = plain(G.tween(PENT, TRI, 1));
ok(t0.length === 5 && t1.length === 5, 'tween unequal: longer count', [t0.length, t1.length]);
ok(JSON.stringify(t1) === JSON.stringify(PENT), 'tween unequal: q = 1 is B', t1);
ok(TRI.every((p) => t0.some((q) => near(p[0], q[0]) && near(p[1], q[1]))), 'tween unequal: q = 0 keeps every point of A', t0);
ok(t0.every((q) => (near(q[1], 0) && q[0] >= 0 && q[0] <= 10) || (near(q[0], 10) && q[1] >= 0 && q[1] <= 10)), 'tween unequal: extra points sit on A', t0);
ok(JSON.stringify(tb) === JSON.stringify(t0), 'tween unequal: either order', tb);
ok(plain(G.tween([[5, 5]], PENT, 0)).every((q) => q[0] === 5 && q[1] === 5), 'tween: one point against many');

/* steps, sim */
ok(JSON.stringify(plain([K.steps(0, 3), K.steps(1, 3), K.steps(2.5, 3), K.steps(3, 3), K.steps(-1, 3), K.steps(9, 3)])) ===
  '[{"i":0,"u":0,"done":0},{"i":1,"u":0,"done":1},{"i":2,"u":0.5,"done":2},{"i":2,"u":1,"done":3},{"i":0,"u":0,"done":0},{"i":2,"u":1,"done":3}]', 'steps');
ok(JSON.stringify(plain(K.sim(1, (s, k) => s * 2 + k, 4))) === '[1,2,5,12,27]', 'sim', K.sim(1, (s, k) => s * 2 + k, 4));
ok(K.sim({ w: 1 }, (s) => ({ w: s.w / 2 }), 3).length === 4, 'sim: count + 1 states');

/* onCurve: by point list (default) and by length (even) */
const ELL = [[0, 0], [30, 0], [30, 10]];
let o = K.onCurve(ELL, 0.25);
ok(near(o.x, 15) && near(o.y, 0) && near(o.tx, 1) && near(o.ty, 0) && near(o.nx, 0) && near(o.ny, -1) && near(o.ang, 0) && near(o.s, 15) && near(o.len, 40), 'onCurve by points', o);
o = K.onCurve(ELL, 0.5, true);
ok(near(o.x, 20) && near(o.s, 20), 'onCurve even', o);
o = K.onCurve([[0, 0], [0, 100]], 0.5);
ok(near(o.ang, -90) && near(o.y, 50) && near(Math.hypot(o.nx, o.ny), 1), 'onCurve straight down', o);
o = K.onCurve(ELL, 7);
ok(near(o.x, 30) && near(o.y, 10) && near(o.s, 40), 'onCurve clamps u', o);

/* hop: even x, a parabola in y, flight then landing */
let h = K.hop([0, 0], [100, 0], 0.4, 50);
ok(near(h.x, 50) && near(h.y, -50) && near(h.air, 1) && near(h.ang, 0) && near(h.squash, 0.1), 'hop top of the arc', h);
h = K.hop([0, 0], [100, 0], 0);
ok(near(h.x, 0) && near(h.y, 0) && h.air === 0 && h.squash === 0 && h.ang > 0, 'hop start', h);
h = K.hop({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.9, 50);
ok(near(h.x, 100) && near(h.y, 0) && near(h.squash, -0.3) && h.air === 0 && h.ang < 0, 'hop landing is pressed flat', h);
h = K.hop([0, 0], [100, 0], 1, 50);
ok(near(h.x, 100) && h.squash === 0, 'hop end is round', h);

/* trail: fixed sample points plus the end; always 2+ points */
ok(JSON.stringify(plain(K.trail((u) => [u * 10, 0], 0.25, 10))) === '[[0,0],[1,0],[2,0],[2.5,0]]', 'trail', K.trail((u) => [u * 10, 0], 0.25, 10));
ok(K.trail((u) => ({ x: u, y: u }), 0).length === 2, 'trail at zero has 2 points');
ok(K.trail((u) => ({ x: u, y: u }), 2, 4).length === 9, 'trail samples per unit', K.trail((u) => ({ x: u, y: u }), 2, 4).length);

/* time laws */
const W = F.filmLaws;
ok(Object.keys(W).join() === 'ease,linear,in,out,spring,step', 'law names', Object.keys(W));
ok(near(W.ease(0.5), 0.5) && near(W.linear(0.3), 0.3) && near(W.in(0.5), 0.25) && near(W.out(0.5), 0.75), 'laws at mid');
ok(Object.keys(W).every((k) => near(W[k](1), 1) && near(W[k](5), 1)), 'every law ends on the target');
ok(['ease', 'linear', 'in', 'out', 'spring'].every((k) => near(W[k](0), 0) && near(W[k](-1), 0)), 'every moving law starts at the old value');
ok(W.spring(0.3) > 1.1 && W.spring(0.3) < 1.25, 'spring passes the target', W.spring(0.3));
ok(W.step(0) === 1 && W.step(-0.01) === 0, 'step jumps at its start');

/* `set` forms: the three v1 forms are unchanged; `as` and `after` are new */
const draw = () => {};
const setOf = (set) => plain(F.film({ id: 'f' + Object.keys(F.films).length, shots: [{ id: 's', draw, say: 'x', set }] }).shots[0]._beats[0].set);
ok(JSON.stringify(setOf({ m: 0.87 })) === '[{"key":"m","to":0.87,"over":1.4,"as":"ease","after":0}]', 'set { m }', setOf({ m: 0.87 }));
ok(JSON.stringify(setOf({ m: 1, k: 2, over: 2 })) === '[{"key":"m","to":1,"over":2,"as":"ease","after":0},{"key":"k","to":2,"over":2,"as":"ease","after":0}]', 'set { m, over }');
ok(JSON.stringify(setOf({ m: { to: 3, over: 2.5 } })) === '[{"key":"m","to":3,"over":2.5,"as":"ease","after":0}]', 'set { m: { to, over } }');
ok(JSON.stringify(setOf({ m: { to: 1, over: 1.6, as: 'spring', after: 0.3 } })) === '[{"key":"m","to":1,"over":1.6,"as":"spring","after":0.3}]', 'set as + after');
ok(JSON.stringify(setOf({ m: 1, k: { to: 2, as: 'out' }, as: 'linear' })) === '[{"key":"m","to":1,"over":1.4,"as":"linear","after":0},{"key":"k","to":2,"over":1.4,"as":"out","after":0}]', 'set shared as');
ok(JSON.stringify(setOf({ as: 5, after: 7 }).map((x) => [x.key, x.to, x.as])) === '[["as",5,"ease"],["after",7,"ease"]]', 'numbers named as / after stay numbers', setOf({ as: 5, after: 7 }));
ok(throws(() => setOf({ m: { to: 1, as: 'sprang' } }), /unknown as "sprang" \(did you mean "spring"\?\); as is one of: ease, linear, in, out, spring, step/), 'unknown as: helpful error');
ok(throws(() => setOf({ m: 1, as: 'bounce' }), /unknown as "bounce"/), 'unknown shared as');
ok(throws(() => setOf({ m: { to: 1, after: -1 } }), /after must be seconds >= 0/), 'negative after');
ok(throws(() => setOf({ m: { to: 1, ovr: 2 } }), /unknown set field "ovr".*did you mean "over"/), 'unknown set field');

/* pre-voice timing tracks the 0.84 voice with sentence pauses: 2.4 words a second */
ok(F.filmTiming.wps === 2.4, 'TIMING.wps is 2.4', F.filmTiming.wps);
/* a series episode: series, part and use are film keys; bad values are refused */
const ep = F.film({ id: 'ep1', series: 'pois', part: 2, use: 'series/pois-shared.js', shots: [{ id: 's', draw, say: 'x' }] });
ok(ep.series === 'pois' && ep.part === 2 && JSON.stringify(ep.use) === '["series/pois-shared.js"]', 'series, part, use accepted (use as a list)', [ep.series, ep.part, ep.use]);
ok(throws(() => F.film({ id: 'ep2', part: 0, shots: [{ id: 's', draw, say: 'x' }] }), /part must be an episode number/), 'part 0 refused');
ok(throws(() => F.film({ id: 'ep3', series: 'a b', shots: [{ id: 's', draw, say: 'x' }] }), /series must be a slug/), 'series slug checked');

/* c.carry: ease-out glide from the old box to the new one */
const A0 = { x: 100, y: 100, w: 200, h: 100 }, B0 = { x: 900, y: 500, w: 400, h: 200 };
let cy = F.filmCarry(A0, B0, 0);
ok(near(cy.dx, -900) && near(cy.dy, -450) && near(cy.k, 0.5) && near(cy.cx, 200) && near(cy.cy, 150) && near(cy.w, 200) && near(cy.x, 100), 'carry q = 0: the thing sits on the old box', cy);
cy = F.filmCarry(A0, B0, 1);
ok(near(cy.dx, 0) && near(cy.dy, 0) && near(cy.k, 1) && cy.transform === null && near(cy.x, 900), 'carry q = 1: lands on the new box, no transform', cy);
cy = F.filmCarry(A0, B0, 0.5);
ok(near(cy.e, 0.875) && near(cy.dx, -112.5) && near(cy.k, 0.9375) && cy.transform === 'translate(987.50 543.75) scale(0.93750) translate(-1100.00 -600.00)', 'carry q = 0.5: ease-out (87.5 % there)', cy);
cy = F.filmCarry([100, 100, 200, 100], { cx: 1100, cy: 600 }, 0.25);
ok(near(cy.k, 1) && cy.dx < 0 && cy.dx > -900 * 0.6, 'carry takes [x, y, w, h] and { cx, cy }', cy);
ok(throws(() => F.filmCarry(null, B0, 0.5), /c\.carry: needs boxes/), 'carry without a box: helpful error');

/* tie: a callout is lit by its subject's name, a child of it, or a parent of it */
const LI = F.filmLights;
ok(LI(['hero'], 'callout', 'hero') && LI(['hero:arm'], 'callout', 'hero') && LI(['hero'], 'callout', 'hero:arm') && LI(['callout'], 'callout', null), 'tie: lit with its subject (prefix rule both ways)');
ok(!LI(['other'], 'callout', 'hero') && !LI(['heroic'], 'callout', 'hero') && !LI(['hero'], 'callout', null), 'tie: not lit by another name, nor without a tie');
console.log(`motion maths: ${n - bad}/${n} ok`);
const n1 = n;

/* ------------------------------------------------------------------ part 2: the engine in Chrome, the CLI, the journal */
const BASE = process.env.FABLE_TMP || process.env.TMPDIR || tmpdir();
mkdirSync(BASE, { recursive: true });
const PROJ = mkdtempSync(join(BASE, 'fable-motion-'));
const film = (id, src) => { mkdirSync(join(PROJ, 'films'), { recursive: true }); writeFileSync(join(PROJ, 'films', id + '.js'), src); };
const fable = (...args) => { const r = spawnSync(FABLE, [...args, '--dir', PROJ], { encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const journal = (id) => readFileSync(join(PROJ, 'out', id, 'run.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const pngSize = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

/* beat 2 start is read from __film.info() below (mot uses adaptive pace) */
film('mot', `Fable.film({ id: 'mot', name: 'Motion', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    window.__m = { lin: c.v('lin', 0), late: c.v('late', 0), jump: c.v('jump', 0), spr: c.v('spr', 0), old: c.v('old', 0), acc: c.v('acc', 0), brk: c.v('brk', 0), sh: c.v('sh', 0) };
    c.part('p', function () { Fable.look.block(S, 760, 340, 400, 400, { color: 'a2', seed: 'p' }); });
  },
  beats: [
    { say: 'One two three four five.', show: 'p', focus: 'p', set: { lin: { to: 10, over: 2, as: 'linear' }, late: { to: 4, over: 1, as: 'linear', after: 1 },
      jump: { to: 3, as: 'step', after: 0.5 }, spr: { to: 1, over: 1, as: 'spring' }, old: 2, acc: { to: 1, over: 2, as: 'in' }, brk: { to: 1, over: 2, as: 'out' } } },
    { say: 'Six seven eight nine ten.', set: { sh: 6, over: 2, as: 'linear' } }
  ] }] });`);
/* a name that is off the stage only at 0.25 and 0.75 of beat 1: found only when the beat has a moving number */
const offFilm = (id, set) => `Fable.film({ id: '${id}', name: 'Off', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) { c.part('lab', function () { Fable.look.label(S, 'NAME', 960 + (c.beat === 0 ? 1100 * Math.sin(2 * Math.PI * c.bp) : 0), 540, { size: 60 }); }); },
  beats: [{ say: 'One two three four five.', show: 'lab', focus: 'lab'${set} }, { say: 'Six seven eight nine ten.' }] }] });`;
film('off', offFilm('off', ", set: { z: { to: 1, over: 2, as: 'linear' } }"));
film('still0', offFilm('still0', ''));

/* Backlog 14: a row that crosses a name half way through its own motion, in a long beat (16 words, about 6 s before
   voice). The beat's 0.25 / 0.5 / 0.75 moments come after the 1.4 s motion has landed, so only the set-progress samples
   see the crossing, before voice and with any voice length. Beat 2: the same row crosses a line (textOnLine). */
film('cross', `Fable.film({ id: 'cross', name: 'Cross', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noFocus'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    var L = Fable.look, u = c.v('x', 0), w = c.v('y', 0);
    c.part('row', function () { L.label(S, 'MOVING ROW', 300 + 1300 * u, 360 + 0 * w, { size: 60 }); });
    c.part('home', function () { L.label(S, 'HOME', 950, 360, { size: 60 }); });
    c.part('row2', function () { L.label(S, 'SECOND', 300 + 1300 * w, 760, { size: 60 }); });
    c.part('wall', function () { L.line(S, 950, 680, 950, 840, { color: 'a1', w: 'data' }); });
    c.part('rail', function () { L.line(S, 700, 760, 1200, 760, { color: 'a2', w: 'data' }); });
    var m = c.v('m', 0);
    c.part('sum', function () { L.label(S, 'SUM', 950, 560, { size: 60 }); });
    c.part('term', function () { c.dim(1 - m, function () { L.label(S, 'TERM', 300 + 800 * m, 560, { size: 60 }); }); });
  },
  beats: [
    { say: 'One row slides across to the right side while the rest of this long clause keeps going on.', show: ['row', 'home'], set: { x: { to: 1, over: 1.4, as: 'linear' } } },
    { say: 'A second row slides across the wall while the rest of this long clause keeps going on.', show: ['row2', 'wall', 'rail'], set: { y: { to: 1, over: 1.4, as: 'linear' } } },
    { say: 'A term slides into the sum and is gone by the end of this long clause here.', hide: ['row', 'home', 'row2', 'wall', 'rail'], show: ['sum', 'term'], set: { m: { to: 1, over: 1.4, as: 'linear' } } }
  ] }] });`);

/* two rows print the same word (YES). Both cross the wall once, at the same sample (50 % of the motion: x = 950). That
   is two passes, not one text riding the line: no textOnLine. (The count was kept per printed string, so it read 2.) */
film('yes2', `Fable.film({ id: 'yes2', name: 'Yes twice', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noFocus'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    var L = Fable.look, u = c.v('u', 0);
    c.part('rowa', function () { L.label(S, 'YES', 300 + 1300 * u, 400, { size: 60 }); });
    c.part('rowb', function () { L.label(S, 'YES', 300 + 1300 * u, 700, { size: 60 }); });
    c.part('wall', function () { L.line(S, 950, 300, 950, 800, { color: 'a1', w: 'data' }); });
  },
  beats: [{ say: 'Two rows slide across the wall while the rest of this long clause keeps going on.', show: ['rowa', 'rowb', 'wall'], set: { u: { to: 1, over: 1.4, as: 'linear' } } }] }] });`);

/* c.carry with its default q: a dot glides 1340 px in the first 1.2 s of the shot, then nothing moves (no set, no c.now) */
film('carry', `Fable.film({ id: 'carry', name: 'Carry', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [{ id: 'a',
  draw: function (S, c) {
    var g = c.carry({ x: 160, y: 440, w: 200, h: 200 }, { x: 1500, y: 440, w: 200, h: 200 });
    c.part('dot', function () { Fable.look.block(S, g.x, g.y, g.w, g.h, { color: 'a2', seed: 'd' }); });
  },
  beats: [{ say: 'The dot glides over to the right side.', show: 'dot', focus: 'dot' }, { say: 'Then it rests there for a while.' }] }] });`);

/* ghost text: a name inside c.dim(0) on top of another is not a collision; at c.dim(0.5) it is */
const ghostFilm = (id, a) => `Fable.film({ id: '${id}', name: 'Ghost', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [{ id: 'a',
  draw: function (S, c) {
    c.part('p', function () { Fable.look.label(S, 'LIVE', 960, 540, { size: 60 }); c.dim(${a}, function () { Fable.look.label(S, 'GHOST', 960, 540, { size: 60 }); Fable.look.line(S, 700, 540, 1220, 540, { color: 'a1', w: 'data' }); }); });
  },
  beats: [{ say: 'One two three four five.', show: 'p', focus: 'p' }] }] });`;
film('ghost0', ghostFilm('ghost0', 0));
film('ghost5', ghostFilm('ghost5', 0.5));

/* tie: a callout tied to the hero is lit with it and does not count toward the lit limit (2) */
film('tie', `Fable.film({ id: 'tie', name: 'Tie', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    var L = Fable.look;
    c.part('hero', function () { L.block(S, 360, 300, 300, 300, { color: 'a2', seed: 'h' }); });
    c.part('side', function () { L.block(S, 1260, 300, 300, 300, { color: 'a1', seed: 's' }); });
    c.part('note', function () { L.label(S, 'HERO', 510, 760, { size: 56 }); }, { tie: 'hero' });
    c.part('far', function () { L.label(S, 'SIDE', 1410, 760, { size: 56 }); });
  },
  beats: [
    { say: 'The hero and its side are here.', show: ['hero', 'side', 'note', 'far'], focus: ['hero', 'side'] },
    { say: 'Now only the side is lit.', focus: 'side' },
    { say: 'Now the arm of the hero.', focus: 'hero:arm' }
  ] }] });`);

/* light walk: a wide, centred stage at zoom 1 lighting one small piece off centre is not offCentre / tooSmall */
const walkFilm = (id, x2) => `Fable.film({ id: '${id}', name: 'Walk', allow: ['firstCard', 'filmSize'], shots: [{ id: 'a',
  draw: function (S, c) {
    c.part('left', function () { Fable.look.block(S, 160, 440, 200, 200, { color: 'a2', seed: 'l' }); });
    c.part('right', function () { Fable.look.block(S, ${x2}, 440, 200, 200, { color: 'a1', seed: 'r' }); });
  },
  beats: [{ say: 'Only the left piece is lit now.', show: ['left', 'right'], focus: 'left' }] }] });`;
film('walk', walkFilm('walk', 1560));
film('nowalk', walkFilm('nowalk', 420));

/* textOnLine: a formula on a (faded) axis line, a term on a curve, a name on a line and a formula on an arrow shaft
   fail, with the part that owns the line; axis ticks, the bar of L.term, L.under, an L.link arrow between two names
   and a stroke drawn with lint: false do not. A line that is close but not through fails as textNearLine,
   unless it is a pointer that ends at the text and aims at it, or the kit placed the text by that line. */
film('online', `(function () {
  var BOX = { x: 240, y: 140, w: 1440, h: 780 }, AX = { x: { dom: [0, 8], ticks: [0, 4, 8], label: 'w' }, y: { dom: [0, 20], ticks: [0, 10, 20], label: { tex: 'e^{z}' } } };
  function plot(S, c) {
    var L = Fable.look, A = L.axes(S, BOX, { x: AX.x, y: AX.y, measure: true });
    c.part('axes', function () { L.axes(S, BOX, AX); });
    c.part('curve', function () { L.path(S, Fable.geo.fn(function (w) { return (w - 4) * (w - 4); }, 0, 8, 60).map(function (p) { return [A.sx(p[0]), A.sy(p[1])]; }), { color: 'a2', w: 'data' }); });
    c.part('onaxis', function () { L.eq(S, '\\\\text{step} = 0.25', 400, 620, { size: 80 }); });
    c.part('oncurve', function () { L.term(S, 'learning rate', A.sx(1), A.sy(9)); });
    c.part('online', function () { L.line(S, 700, 300, 1220, 300, { color: 'a1', w: 'data' }); L.label(S, 'CROSS', 960, 300, { size: 48 }); });
    c.part('clear', function () {
      var m = S.measure('7', { role: 'num', size: 200 });
      L.eq(S, '\\\\text{step} = 0.25', 960, 300, { size: 80 });
      L.term(S, 'minimum', 960, 470);
      L.under(S, Fable.geo.box(1400 - m.w / 2, 420 - m.h / 2, m.w, m.h)); L.num(S, '7', 1400, 420, { size: 200 });
      L.line(S, 800, 640, 1120, 640, { color: 'a1', w: 10, lint: false }); L.label(S, 'STRUCK', 960, 640, { size: 48 });
      L.link(S, L.label(S, 'FROM', 420, 800, { size: 48 }), L.label(S, 'TO', 1500, 800, { size: 48 }), { color: 'a1' });
    });
    c.part('near', function () { L.label(S, 'NEAR', 560, 300, { size: 48 }); L.line(S, 470, 330, 650, 330, { color: 'a1', w: 4 }); });
    c.part('dim', function () { L.dim(S, 1000, 700, 1400, 700, '400', { off: 14 }); });
    c.part('pale', function () { L.chip(S, 'PALE', 700, 800, { color: 'a1', tone: 0.2 }); });
    c.part('pale:dots', function () { L.chip(S, 'DOTS', 1220, 800, { color: 'a1', tone: 0.2, screen: 'dot' }); });
    c.part('onarrow', function () { L.arrow(S, 500, 540, 1420, 540, { color: 'a1', w: 'thin' }); L.eq(S, '\\\\eta = 1.25', 960, 540, { size: 80 }); });
  }
  Fable.film({ id: 'online', name: 'On a line', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean'], shots: [{ id: 'plot', scene: 's', draw: plot, beats: [
    { say: 'A formula sits on the faded axis.', show: ['axes', 'onaxis'], focus: 'onaxis' },
    { say: 'A term sits on the curve.', hide: ['axes', 'onaxis'], show: ['curve', 'oncurve'], focus: 'oncurve' },
    { say: 'A name sits on a line.', hide: ['curve', 'oncurve'], show: 'online', focus: 'online' },
    { say: 'Nothing here sits on a line.', hide: 'online', show: ['axes', 'curve', 'clear'], focus: 'clear' },
    { say: 'A formula sits on an arrow.', hide: ['axes', 'curve', 'clear'], show: ['onarrow', 'pale'], focus: 'onarrow' },
    { say: 'A name sits too close to a line.', hide: ['onarrow', 'pale'], show: ['near', 'dim'], focus: 'near' }
  ] }] });
})();`);

/* c.carry across shots in the same scene: shared draw keeps the scene-entry carry clock (landed by shot 2);
   a different draw function resets the carry clock for the new shot; explicit q stays untouched */
film('carrySame', `(function () {
  function draw(S, c) {
    var g = c.carry({ x: 160, y: 440, w: 200, h: 200 }, { x: 1500, y: 440, w: 200, h: 200 });
    c.part('dot', function () { Fable.look.block(S, g.x, g.y, g.w, g.h, { color: 'a2', seed: 'd' }); });
  }
  Fable.film({ id: 'carrySame', name: 'Carry same', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [
    { id: 'a', scene: 's', draw: draw, beats: [{ say: 'One two three four five.', show: 'dot', focus: 'dot' }] },
    { id: 'b', scene: 's', draw: draw, beats: [{ say: 'Six seven eight nine ten.', focus: 'dot' }] }
  ] });
})();`);
film('carryCond', `(function () {
  function draw(S, c) {
    var g = { x: 160, y: 440, w: 200, h: 200 };
    if (c.id !== 'a') {
      g = c.carry({ x: 100, y: 440, w: 200, h: 200 }, { x: 500, y: 440, w: 200, h: 200 });
      window.__condX = g.x;
    }
    c.part('dot', function () { Fable.look.block(S, g.x, g.y, g.w, g.h, { color: 'a2', seed: 'd' }); });
  }
  Fable.film({ id: 'carryCond', name: 'Carry cond', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [
    { id: 'a', scene: 's', draw: draw, beats: [{ say: 'One two three four five.', show: 'dot', focus: 'dot' }] },
    { id: 'b', scene: 's', draw: draw, beats: [{ say: 'Six seven eight nine ten.', focus: 'dot' }] },
    { id: 'c', scene: 's', draw: draw, beats: [{ say: 'Eleven twelve thirteen fourteen.', focus: 'dot' }] }
  ] });
})();`);
film('carryEarly', `(function () {
  function draw(S, c) {
    var g = { x: 500, y: 440, w: 200, h: 200 };
    if (c.id !== 'a' || c.t < 1) {
      g = c.carry({ x: 100, y: 440, w: 200, h: 200 }, { x: 500, y: 440, w: 200, h: 200 });
      window.__earlyX = g.x;
    }
    c.part('dot', function () { Fable.look.block(S, g.x, g.y, g.w, g.h, { color: 'a2', seed: 'd' }); });
  }
  Fable.film({ id: 'carryEarly', name: 'Carry early', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [
    { id: 'a', scene: 's', draw: draw, beats: [{ say: 'One two three four five.', show: 'dot', focus: 'dot' }] },
    { id: 'b', scene: 's', draw: draw, beats: [{ say: 'Six seven eight nine ten.', focus: 'dot' }] }
  ] });
})();`);
film('carryDiff', `(function () {
  function drawA(S, c) {
    c.part('dot', function () { Fable.look.block(S, 160, 440, 200, 200, { color: 'a2', seed: 'd' }); });
  }
  function drawB(S, c) {
    var g = c.carry({ x: 160, y: 440, w: 200, h: 200 }, { x: 1500, y: 440, w: 200, h: 200 });
    c.part('dot', function () { Fable.look.block(S, g.x, g.y, g.w, g.h, { color: 'a2', seed: 'd' }); });
  }
  function drawC(S, c) {
    window.__carryExp = c.carry({ x: 100, y: 100, w: 200, h: 100 }, { x: 900, y: 500, w: 400, h: 200 }, 0.5);
    c.part('dot', function () { Fable.look.block(S, 160, 440, 200, 200, { color: 'a2', seed: 'd' }); });
  }
  Fable.film({ id: 'carryDiff', name: 'Carry diff', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [
    { id: 'a', scene: 's', draw: drawA, beats: [{ say: 'One two three four five.', show: 'dot', focus: 'dot' }] },
    { id: 'b', scene: 's', draw: drawB, beats: [{ say: 'Six seven eight nine ten.', focus: 'dot' }] },
    { id: 'c', scene: 's', draw: drawC, beats: [{ say: 'Explicit q stays untouched.', focus: 'dot' }] }
  ] });
})();`);

/* nowShift + movingShots on 1.2 s beats (legacy pace to exercise the short-beat <1.55 s path): c.now motion is detected; reveal-fade-only is NOT listed */
film('shortNow', `Fable.film({ id: 'shortNow', name: 'ShortNow', pace: 'legacy', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    window.__now = c.now;
    c.part('base', function () { Fable.look.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
    c.part('mover', function () { Fable.look.block(S, 760 + (c.now % 10) * 30, 440, 200, 200, { color: 'a1', seed: 'm' }); });
  },
  beats: [
    { say: 'One two three four five.', show: 'base', focus: 'base' },
    { say: 'Go.', pause: 0.16, show: 'mover', focus: 'mover' },
    { say: 'Six seven eight nine ten.', hide: 'mover', focus: 'base' }
  ] }] });`);
film('shortFade', `Fable.film({ id: 'shortFade', name: 'ShortFade', pace: 'legacy', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    c.part('base', function () { Fable.look.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
    c.part('fader', function (q) { Fable.look.block(S, 800 + 200 * q, 440, 200, 200, { color: 'a1', seed: 'f' }); }, { dur: 1.2 });
    c.part('fadeonly', function () { Fable.look.label(S, 'FADE', 960, 250, { size: 48 }); });
  },
  beats: [
    { say: 'One two three four five.', show: 'base', focus: 'base' },
    { say: 'Go.', pause: 0.16, show: ['fader', 'fadeonly'], focus: 'fader' },
    { say: 'Six seven eight nine ten.', hide: ['fader', 'fadeonly'], focus: 'base' }
  ] }] });`);

/* cutText + offStage on axis: true text: dimmed axis text at z > 1.001 skips cutText; lit or wide still fails,
   and axis: true gets the targeted axis hint without affecting non-axis cutText */
film('axisCut', `Fable.film({ id: 'axisCut', name: 'AxisCut', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'edgeSliver'], shots: [{ id: 'a', scene: 's',
  draw: function (S, c) {
    var L = Fable.look;
    c.part('hero', function () { L.block(S, 760, 340, 400, 400, { color: 'a2', seed: 'h' }); });
    c.part('ax', function () { L.label(S, 'AXIS LABEL', 1600, 540, { size: 44 }); S.texts[S.texts.length - 1].axis = true; });
    c.part('axwide', function () { L.label(S, 'WIDE AXIS', 1920, 540, { size: 44 }); S.texts[S.texts.length - 1].axis = true; });
    c.part('plain', function () { L.label(S, 'PLAIN LABEL', 1600, 300, { size: 44 }); });
  },
  beats: [
    { say: 'One two three four five.', show: ['hero', 'ax'], focus: 'hero', cam: { on: [960, 540], z: 1.5 } },
    { say: 'Six seven eight nine ten.', focus: ['hero', 'ax'], allow: ['offStage'] },
    { say: 'One two three four five.', focus: ['hero', 'ax'] },
    { say: 'Six seven eight nine ten.', hide: 'ax', show: 'axwide', focus: 'hero', cam: 'wide' },
    { say: 'One two three four five.', hide: 'axwide', show: 'plain', focus: 'hero', cam: { on: [960, 540], z: 1.5 } }
  ] }] });`);

/* V4 frame hints (heavyReveal, opposingReveal, eqDump) + silent beat c.bp finite */
film('v4frame', `(function () {
  Fable.film({ id: 'v4frame', name: 'V4 Frame Hints', allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean', 'tooManyWords'], shots: [{ id: 'a', scene: 's',
    draw: function (S, c) {
      var L = Fable.look;
      window.__bp = c.bp;
      c.part('heavy', function () {
        for (var k = 0; k < 6; k++) L.num(S, String(k + 1), 300 + k * 240, 300, { size: 70 });
      });
      c.part('tbl', function () {
        var T = L.table(S, { cols: ['A', 'B', 'C'], rows: [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']], cx: 960, cy: 540, size: 48 });
        T.draw();
      });
      c.part('opp', function () {
        L.block(S, 300, 300, 120, 120, { color: 'a1', seed: 'p1' });
        L.block(S, 500, 300, 120, 120, { color: 'a1', seed: 'p2' });
        L.block(S, 900, 300, 120, 120, { color: 'a2', seed: 'v1' });
        L.block(S, 1100, 300, 120, 120, { color: 'a2', seed: 'v2' });
      });
      c.part('oneSide', function () {
        L.block(S, 300, 300, 120, 120, { color: 'a1', seed: 'o1' });
        L.block(S, 500, 300, 120, 120, { color: 'a1', seed: 'o2' });
      });
      c.part('dump', function () {
        L.eq(S, 'A v = 2 c_1 + 0 c_2', 960, 420, { size: 64 });
        L.eq(S, '= [4, 2]', 960, 620, { size: 64 });
      });
      c.part('singleEq', function () {
        L.eq(S, 'A v = \\\\lambda v', 960, 540, { size: 72 });
      });
    },
    beats: [
      { say: 'Six new numbers revealed at once.', show: 'heavy', focus: 'heavy' },
      { say: 'A data table with nine cells is exempt from heavy reveal.', hide: 'heavy', show: 'tbl', focus: 'tbl' },
      { say: 'Both pink and violet groups revealed together.', hide: 'tbl', show: 'opp', focus: 'opp' },
      { say: 'Pink group revealed alone passes opposing reveal.', hide: 'opp', show: 'oneSide', focus: 'oneSide' },
      { say: 'Two new equals steps revealed in one beat.', hide: 'oneSide', show: 'dump', focus: 'dump' },
      { say: 'One equation definition passes eq dump.', hide: 'dump', show: 'singleEq', focus: 'singleEq' },
      { say: '', pause: 0 }
    ] }] });
})();`);

const { launch } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'chrome.mjs')).href);
const T = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'film.mjs')).href);
let chrome = true;
try {
  const b = await launch();
  try {
    const { pg } = await T.loadFilm(b, T.filmPaths(PROJ, 'mot'), { silent: true });
    const B2 = await pg.eval('__film.info().shots[0].beats[1].start');
    const at = async (when) => { await pg.eval(`__film.frame(0, null, ${JSON.stringify(when)})`); return pg.eval('window.__m'); };
    let m = await at({ t: 0.4 });
    ok(near(m.lin, 2) && m.late === 0 && m.jump === 0, 'linear at 0.4 s; delayed numbers have not started', m);
    m = await at({ t: 0.3 });
    ok(m.spr > 1.1 && m.spr < 1.25, 'spring is past its target at 0.3 s', m.spr);
    m = await at({ t: 0.7 });
    ok(near(m.old, 1) && near(m.jump, 3), 'default ease is unchanged (half way at 0.7 s of 1.4); step has jumped after 0.5 s', m);
    m = await at({ t: 1.0 });
    ok(near(m.lin, 5) && near(m.late, 0) && near(m.acc, 0.25) && near(m.brk, 0.75) && near(m.spr, 1), 'linear, in, out, spring at 1.0 s', m);
    m = await at({ t: 1.5 });
    ok(near(m.late, 2) && near(m.lin, 7.5), 'after: the delayed number is half way at 1.5 s', m);
    m = await at({ t: B2 + 1 });
    ok(near(m.sh, 3, 1e-3) && near(m.lin, 10) && near(m.late, 4), 'shared as: linear in beat 2; beat 1 numbers have landed', m);
    m = await at({ beat: 0 });
    ok(m.lin === 10 && m.late === 4 && m.jump === 3 && m.spr === 1 && m.old === 2 && m.sh === 0, 'a settled beat still shows every number landed', m);
    const l = await pg.eval('__film.lintBeat(0, 0)');
    ok(l.moving === true && l.warnings.some((w) => w.rule === 'manyDrivers' && w.sets === 7), 'manyDrivers hint on a beat that sets 7 numbers', l.warnings);
    const l2 = await pg.eval('__film.lintBeat(0, 1)');
    ok(!l2.warnings.some((w) => w.rule === 'manyDrivers') && l2.moving === true, 'no manyDrivers on a beat that sets 1', l2.warnings);
    /* a pale chip is a clean wash by default: one run at the tone, no dot lattice and no paper patch behind the word.
       Asked for dots (screen: 'dot'), the dots fade out behind the word through ONE blurred patch (no hard window) */
    const { pg: p2 } = await T.loadFilm(b, T.filmPaths(PROJ, 'online'), { silent: true });
    await p2.eval('__film.frame(0, null, { beat: 4 })');
    const chip = await p2.eval(`(function () {
      function of(name) {
        var g = document.querySelector('g[data-part="' + name + '"]');
        var lattice = [].filter.call(g.querySelectorAll('path'), function (p) { return /a[0-9.]+ [0-9.]+ 0 1 0/.test(p.getAttribute('d') || ''); }).length;
        var wash = [].filter.call(g.querySelectorAll('g[opacity]'), function (q) { return +q.getAttribute('opacity') > 0.1 && +q.getAttribute('opacity') < 0.35; }).length;
        var blur = [].filter.call(g.querySelectorAll('[filter]'), function (q) { var f = document.querySelector((q.getAttribute('filter').match(/#[^)]+/) || ['#none'])[0]); return !!(f && f.querySelector('feGaussianBlur[stdDeviation="11"]')); }).length;
        return { lattice: lattice, wash: wash, blur: blur };
      }
      return { pale: of('pale'), dots: of('pale:dots'), blurFilters: document.querySelectorAll('filter feGaussianBlur[stdDeviation="11"]').length };
    })()`);
    ok(chip.pale.lattice === 0 && chip.pale.blur === 0 && chip.pale.wash >= 1, 'a pale chip is a wash by default: one run at its tone, no dot lattice, no blurred patch', chip);
    ok(chip.dots.lattice === 1 && chip.dots.blur === 1 && chip.blurFilters === 1, "a pale chip with screen: 'dot' prints its dots and backs its word with one blurred patch", chip);

    /* Backlog 14: the crossing fails with no voice, with a short voice and with a long voice */
    const { pg: p3 } = await T.loadFilm(b, T.filmPaths(PROJ, 'cross'), { silent: true });
    const crossAt = async (durs) => { await p3.eval(`__film.setDurations(${JSON.stringify(durs)})`); return p3.eval('__film.lintBeat(0, 0)'); };
    for (const durs of [{}, { 'a.1': 2.2 }, { 'a.1': 9.5 }]) {
      const l = await crossAt(durs), x = l.issues.find((v) => v.rule === 'textOverlap' && /MOVING ROW|HOME/.test(v.text));
      const long = !durs['a.1'] || durs['a.1'] > 5;   /* in a long beat only the set-progress samples land inside the 1.4 s motion */
      ok(l.moving && x && (long ? /^set x /.test(x.mid) : !!x.mid), `mid-beat row crossing fails (voice ${JSON.stringify(durs)})`, l.issues);
    }
    await crossAt({});
    const l2c = await p3.eval('__film.lintBeat(0, 1)');
    ok(l2c.issues.some((v) => v.rule === 'textOnLine' && v.text === 'SECOND' && v.line === 'rail' && /^set y /.test(v.mid)), 'mid-beat textOnLine: a row that rides along a line (on it at 2+ samples of the motion) fails', l2c.issues);
    ok(!l2c.issues.some((v) => v.line === 'wall'), 'mid-beat textOnLine: a row that only passes through a line (one sample) is motion, not a fail', l2c.issues);
    const l3c = await p3.eval('__film.lintBeat(0, 2)'), probe = await p3.eval(`(function () { var r = Fable.filmShot('cross', 0, __film.info().theme, null, { t: __film.info().shots[0].beats[2].start + 1.05, only: ['textOverlap'], cross: true }); return r.issues.map(function (x) { return x.text + '/' + x.other; }); })()`);
    ok(probe.length === 1 && /TERM|SUM/.test(probe[0]) && !l3c.issues.length, 'a term that merges into the sum (gone when the beat settles) is not a crossing', [probe, l3c.issues]);

    /* (one page is shared: each loadFilm replaces the film before it)
       two texts with the same word that each cross a line once, at the same sample: not a ride */
    const { pg: p5 } = await T.loadFilm(b, T.filmPaths(PROJ, 'yes2'), { silent: true });
    const yesAt = await p5.eval(`(function () { var r = Fable.filmShot('yes2', 0, __film.info().theme, null, { t: 0.7, only: ['textOnLine'], cross: true, camRest: true }); return r.issues.filter(function (x) { return x.rule === 'textOnLine' && x.text === 'YES' && x.line === 'wall'; }).map(function (x) { return x._ka; }); })()`);
    ok(yesAt.length === 2 && yesAt[0] !== yesAt[1], 'yes2: at 50 % of the motion both YES labels are on the wall (two different texts)', yesAt);
    const yesOff = await p5.eval(`(function () { return [1, 2, 4, 5].map(function (k) { return Fable.filmShot('yes2', 0, __film.info().theme, null, { t: k / 6 * 1.4, only: ['textOnLine'], cross: true, camRest: true }).issues.length; }); })()`);
    ok(yesOff.join() === '0,0,0,0', 'yes2: at the other four samples no text is on a line', yesOff);
    const ly = await p5.eval('__film.lintBeat(0, 0)');
    ok(ly.moving === true && !ly.issues.some((v) => v.rule === 'textOnLine' || v.rule === 'textOnFigure'), 'mid-beat textOnLine: two labels with the same word that each cross once at the same sample do not add up to a ride', ly.issues);
    /* c.carry: the kernel says when a glide is under way */
    const { pg: p6 } = await T.loadFilm(b, T.filmPaths(PROJ, 'carry'), { silent: true });
    const glide = await p6.eval('[__film.carry(0, 0.05), __film.carry(0, 0.15), __film.carry(0, 1.3), __film.carry(0, 3)]');
    ok(glide[0] === 1 && glide[1] === 1 && glide[2] === 0 && glide[3] === 0, 'c.carry: a default glide is under way at 0.05 s and 0.15 s and has landed after 1.2 s', glide);

    /* tie and topLit */
    const { pg: p4 } = await T.loadFilm(b, T.filmPaths(PROJ, 'tie'), { silent: true });
    const parts = (m) => p4.eval(`(function () { var r = Fable.filmShot('tie', 0, __film.info().theme, null, { beat: ${m} }); var o = {}; r.parts.forEach(function (p) { o[p.name] = p.alpha; }); return { a: o, topLit: r.topLit, issues: r.issues.map(function (x) { return x.rule; }) }; })()`);
    let tp = await parts(0);
    ok(tp.a.note === 1 && tp.a.hero === 1 && tp.a.far === 0.3 && JSON.stringify(tp.topLit) === '["hero","side"]' && !tp.issues.includes('crowded'), 'tie: the callout is lit with its hero and does not count toward the lit limit', tp);
    tp = await parts(1);
    ok(tp.a.note === 0.3 && tp.a.hero === 0.3 && tp.a.side === 1, 'tie: the callout dims with its hero', tp);
    tp = await parts(2);
    ok(tp.a.note === 1, 'tie: focus on a child of the hero lights the callout', tp);

    /* light walk */
    const warnOf = async (id) => { const { pg } = await T.loadFilm(b, T.filmPaths(PROJ, id), { silent: true }); return (await pg.eval('__film.lintBeat(0, 0)')).warnings.map((w) => w.rule); };
    const ww = await warnOf('walk'), nw = await warnOf('nowalk');
    ok(!ww.includes('offCentre') && !ww.includes('tooSmall'), 'light walk: no offCentre / tooSmall on a wide centred stage at zoom 1', ww);
    ok(nw.includes('offCentre') && nw.includes('tooSmall'), 'no light walk when the whole stage is small and off centre', nw);

    /* (a) c.carry same scene+draw vs conditional carry in shot 2 vs different draw in same scene, plus explicit q untouched */
    const { pg: pCs } = await T.loadFilm(b, T.filmPaths(PROJ, 'carrySame'), { silent: true });
    const cs = await pCs.eval('[__film.carry(0, 0.05), __film.carry(1, 0.05)]');
    ok(cs[0] === 1 && cs[1] === 0, 'c.carry: same scene+draw carries across shots (0 at 0.05 s -> 1, 1 at 0.05 s -> 0)', cs);
    const { pg: pCc } = await T.loadFilm(b, T.filmPaths(PROJ, 'carryCond'), { silent: true });
    const cc = await pCc.eval('[__film.carry(0, 0.05), __film.carry(1, 0.05), window.__condX, __film.carry(2, 0.05)]');
    ok(cc[0] === 0 && cc[1] === 1 && cc[2] < 200 && cc[3] === 0, 'c.carry: conditional carry first invoked in shot 2 glides on shot 2 and stays landed on shot 3', cc);
    const { pg: pCe } = await T.loadFilm(b, T.filmPaths(PROJ, 'carryEarly'), { silent: true });
    const ce = await pCe.eval('[__film.carry(0, 0.05), __film.carry(1, 0.05), window.__earlyX]');
    ok(ce[0] === 1 && ce[1] === 0 && ce[2] === 500, 'c.carry: early-only carry in shot 1 (c.t < 1) does not replay on shot 2', ce);
    const { pg: pCd } = await T.loadFilm(b, T.filmPaths(PROJ, 'carryDiff'), { silent: true });
    const cd = await pCd.eval('[__film.carry(1, 0.05), __film.carry(2, 2.0), window.__carryExp.dx]');
    ok(cd[0] === 1 && cd[1] === 1 && near(cd[2], -112.5), 'c.carry: different draw in same scene starts fresh (1 at 0.05 s -> 1); explicit q stays untouched', cd);

    /* (b) S.quiet(..., true) seals nested S.quiet calls */
    const quietRes = await pCd.eval(`(function () {
      function run(sealOuter, withThrow) {
        var S = Fable.stage({ theme: Fable.themes.riso, seed: 1 }), stop = S.track();
        var outer = { x: 100, y: 100, w: 200, h: 200 }, inner = { x: 0, y: 0, w: 1800, h: 1000 };
        if (withThrow) {
          try { S.quiet(function () { throw new Error('boom'); }, null, true); } catch (e) {}
          S.quiet(function () {}, outer);
          return stop();
        }
        S.quiet(function () {
          S.quiet(function () { S.rect(0, 0, 1800, 1000); }, inner);
        }, outer, sealOuter);
        return stop();
      }
      function runDouble() {
        var S = Fable.stage({ theme: Fable.themes.riso, seed: 1 }), stop = S.track();
        S.quiet(function () {
          S.quiet(function () {
            S.quiet(function () { S.rect(0, 0, 1800, 1000); }, { x: 0, y: 0, w: 1800, h: 1000 });
          }, { x: 50, y: 50, w: 900, h: 900 }, true);
        }, { x: 100, y: 100, w: 200, h: 200 }, true);
        return stop();
      }
      return { sealed: run(true, false), unsealed: run(false, false), dbl: runDouble(), afterThrow: run(true, true) };
    })()`);
    ok(quietRes.sealed && quietRes.sealed.x === 100 && quietRes.sealed.w === 200 && quietRes.sealed.h === 200, 'S.quiet(..., true): seals nested S.quiet so only outer bb is noted', quietRes.sealed);
    ok(quietRes.dbl && quietRes.dbl.x === 100 && quietRes.dbl.w === 200, 'S.quiet(..., true): doubly nested sealed S.quiet stays sealed until outermost exits', quietRes.dbl);
    ok(quietRes.unsealed && quietRes.unsealed.x === 0 && quietRes.unsealed.w === 1800 && quietRes.unsealed.h === 1000, 'S.quiet 2-arg: unsealed behavior unchanged (nested bb still noted)', quietRes.unsealed);
    ok(quietRes.afterThrow && quietRes.afterThrow.x === 100 && quietRes.afterThrow.w === 200, 'S.quiet(..., true): restores sealed counter on throw', quietRes.afterThrow);

    /* (c) nowShift + movingShots on 1.2 s beats */
    const { pg: pSn } = await T.loadFilm(b, T.filmPaths(PROJ, 'shortNow'), { silent: true });
    const sn = await pSn.eval(`(function () {
      var sh = __film.info().shots[0], b0 = sh.beats[0], b1 = sh.beats[1];
      var t0 = b0.start + b0.dur / 2, t1 = b1.start + b1.dur / 2;
      Fable.filmShot('shortNow', 0, __film.info().theme, null, { t: t1 });
      var n0 = window.__now;
      Fable.filmShot('shortNow', 0, __film.info().theme, null, { t: t1, nowShift: 0.37 });
      var n1 = window.__now;
      return { b1Dur: b1.dur, n0: n0, n1: n1, m0a: __film.mark(0, t0), m0b: __film.mark(0, t0, 0.37), m1a: __film.mark(0, t1), m1b: __film.mark(0, t1, 0.37) };
    })()`);
    ok(Math.abs(sn.b1Dur - 1.2) < 0.05 && near(sn.n1 - sn.n0, 0.37), 'nowShift shifts c.now by exact delta on a ~1.2 s beat', sn);
    ok(sn.m1a !== sn.m1b && sn.m0a === sn.m0b, 'mark(i, t, shift) detects c.now motion inside a 1.2 s beat and keeps non-c.now beats equal', sn);
    const { pg: pSf } = await T.loadFilm(b, T.filmPaths(PROJ, 'shortFade'), { silent: true });
    const sf = await pSf.eval(`(function () {
      var b1 = __film.info().shots[0].beats[1], tMid = b1.start + b1.dur / 2, tFade = b1.start + 0.15;
      return { b1Dur: b1.dur, mMidA: __film.mark(0, tMid), mMidB: __film.mark(0, tMid, 0.37), mFadeA: __film.mark(0, tFade), mFadeB: __film.mark(0, tFade, 0.37) };
    })()`);
    ok(Math.abs(sf.b1Dur - 1.2) < 0.05 && sf.mMidA === sf.mMidB && sf.mFadeA === sf.mFadeB, 'nowShift does not move reveal-fade or q-animated beats', sf);

    /* (d) cutText skips dimmed axis: true text at z > 1.001, fails lit or wide, and sets axis: true */
    const { pg: pAx } = await T.loadFilm(b, T.filmPaths(PROJ, 'axisCut'), { silent: true });
    const axL = await pAx.eval('[0, 1, 2, 3, 4].map(function (m) { return __film.lintBeat(0, m); })');
    ok(axL[0].camZ === 1.5 && axL[0].issues.length === 0, 'cutText skips dimmed axis: true text at z = 1.5', axL[0]);
    ok(axL[1].issues.some((x) => x.rule === 'cutText' && x.axis === true) && axL[1].allowed.some((x) => x.rule === 'offStage' && x.axis === true), 'cutText fails lit axis: true text (with axis: true) when offStage is allowed', axL[1]);
    ok(axL[2].issues.some((x) => x.rule === 'offStage' && x.axis === true), 'offStage fails lit axis: true text and sets axis: true', axL[2]);
    ok(axL[3].camZ === 1 && axL[3].issues.some((x) => x.rule === 'cutText' && x.axis === true), 'cutText still fails dimmed axis: true text at wide (z = 1)', axL[3]);
    ok(axL[4].camZ === 1.5 && axL[4].issues.some((x) => x.rule === 'cutText' && !x.axis), 'cutText still fails dimmed non-axis text at z = 1.5 without axis flag', axL[4]);

    /* (e) V4 frame hints: heavyReveal, opposingReveal, eqDump (warn only) + silent beat c.bp finite */
    const { pg: pV4 } = await T.loadFilm(b, T.filmPaths(PROJ, 'v4frame'), { silent: true });
    const v4L = await pV4.eval('[0, 1, 2, 3, 4, 5].map(function (m) { return __film.lintBeat(0, m); })');
    ok(v4L[0].warnings.some((w) => w.rule === 'heavyReveal' && w.count === 6) && !v4L[0].issues.some((w) => w.rule === 'heavyReveal'), 'heavyReveal warns on 6 newly revealed numbers', v4L[0].warnings);
    ok(!v4L[1].warnings.some((w) => w.rule === 'heavyReveal'), 'heavyReveal exempts L.table cells', v4L[1].warnings);
    ok(v4L[2].warnings.some((w) => w.rule === 'opposingReveal' && w.a1 === 2 && w.a2 === 2), 'opposingReveal warns on 2 pink + 2 violet blocks', v4L[2].warnings);
    ok(!v4L[3].warnings.some((w) => w.rule === 'opposingReveal'), 'opposingReveal quiet when pink shown alone', v4L[3].warnings);
    ok(v4L[4].warnings.some((w) => w.rule === 'eqDump' && w.steps === 2) && v4L[4].newEqSteps === 2, 'eqDump warns on 2 new "=" steps in one beat', v4L[4].warnings);
    ok(!v4L[5].warnings.some((w) => w.rule === 'eqDump') && v4L[5].newEqSteps === 1, 'eqDump quiet on 1 "=" definition', v4L[5].warnings);
    const bpVal = await pV4.eval(`(function () { var b6 = __film.info().shots[0].beats[6]; Fable.filmShot('v4frame', 0, __film.info().theme, null, { t: b6.start + 0.1 }); return { dur: b6.dur, bp: window.__bp }; })()`);
    ok(Number.isFinite(bpVal.bp) && bpVal.dur >= 0.25, 'Rule 3: silent beat pause: 0 has dur >= 0.25 and finite c.bp', bpVal);
  } finally { await b.close(); }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`motion engine: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL engine in Chrome: ' + (e && e.stack || e)); }
}

if (chrome) {
  /* mid-beat lint at 0.25 / 0.5 / 0.75 only when a number moves */
  let r = fable('check', 'off');
  ok(r.code === 1 && /01\.1 a FAIL offStage "NAME".*\(mid-beat, /.test(r.out), 'offStage found at 0.25 / 0.75 of a moving beat', r.out);
  r = fable('check', 'still0');
  ok(r.code === 0 && !/offStage/.test(r.out), 'a beat with no moving number is sampled at its middle only, as before', r.out);
  r = fable('check', 'mot');
  ok(r.code === 0 && /01\.1 a WARN manyDrivers sets=7 .*\| fix: one cause in a beat/.test(r.out), 'check prints manyDrivers as a hint and passes', r.out);
  /* Backlog 14 through the CLI, before any voice: fable check fails on the mid-beat crossing */
  r = fable('check', 'cross');
  ok(r.code === 1 && /01\.1 a FAIL textOverlap "(MOVING ROW|HOME)".*\(mid-beat, set x \d+%\)/.test(r.out), 'check before voice fails the row crossing (set-progress sample)', r.out);
  /* ghosts */
  r = fable('check', 'ghost0');
  ok(r.code === 0 && !/GHOST/.test(r.out), 'c.dim(0): ghost text and lines are not linted', r.out);
  r = fable('check', 'ghost5');
  ok(r.code === 1 && /textOverlap "LIVE"|textOverlap "GHOST"/.test(r.out), 'c.dim(0.5): faded text still collides', r.out);

  /* text on a line: math and words, on an axis line, a curve and a plain line */
  r = fable('check', 'online', '--verbose');
  ok(r.code === 1 && /01\.1 plot FAIL textOnLine "[^"]*step[^"]*" line=axes /.test(r.out), 'textOnLine: a formula across a faded axis line', r.out);
  ok(/01\.2 plot FAIL textOnLine "LEARNING RATE" line=curve /.test(r.out), 'textOnLine: a term across a curve', r.out);
  ok(/01\.3 plot FAIL textOnLine "CROSS" line=online /.test(r.out), 'textOnLine: a name across a plain L.line (no lint flag needed)', r.out);
  ok(!/01\.4 plot FAIL/.test(r.out) && !/textOnLine "(0|4|8|10|20|w|MINIMUM|7|STRUCK|FROM|TO)"/.test(r.out), 'textOnLine: ticks, a term bar, L.under, a link arrow and a lint: false stroke are clean', r.out);
  ok(/01\.6 plot FAIL textNearLine "NEAR" line=near gap=under 12 px/.test(r.out), 'textNearLine: a line 8 px under a name fails', r.out);
  ok(!/text(On|Near)Line "(400|FROM|TO)"/.test(r.out), 'textNearLine: the name of an L.dim and the two ends of an L.link are clean', r.out);
  ok(!/text(On|Near)Line "[^"]*e\^/.test(r.out), 'an axis name is not tested against its own axis line', r.out);
  ok(/01\.5 plot FAIL textOnLine "[^"]*eta[^"]*" line=onarrow /.test(r.out), 'textOnLine: a formula across an arrow shaft', r.out);
  ok(/check: \d+ ok, 0 allow, 5 fail, /.test(r.out), 'textOnLine, textNearLine: five beats fail, the clean one does not', r.out);

  /* fable strip */
  r = fable('strip', 'mot', 'a');
  const s1 = join(PROJ, 'out', 'mot', 'strip-a.png');
  ok(r.code === 0 && existsSync(s1) && /strip-a\.png {2}\(5 frames of shot a/.test(r.out), 'strip of a shot: 5 frames by default', r.out);
  ok(existsSync(s1) && pngSize(s1)[0] === 3 * 640 + 4 * 14, 'strip sheet is 3 tiles wide for 5 frames', existsSync(s1) && pngSize(s1));
  r = fable('strip', 'mot', 'a.2', '--n', '3');
  const s2 = join(PROJ, 'out', 'mot', 'strip-a-b2.png');
  ok(r.code === 0 && existsSync(s2) && /3 frames of beat 2 of shot a/.test(r.out) && r.out.trim().split('\n').length === 1, 'strip of one beat, --n 3, one line out', r.out);
  for (const bad of ['1', '10', '2.5', 'x']) { r = fable('strip', 'mot', 'a', '--n', bad); ok(r.code === 2 && /--n .* must be an integer 2\.\.9/.test(r.out), `strip --n ${bad} is refused`, r.out); }
  r = fable('strip', 'mot', 'a.9');
  ok(r.code === 2 && /shot a has beats 1\.\.2/.test(r.out), 'strip of a missing beat exits 2', r.out);
  r = fable('strip', 'mot');
  ok(r.code === 2 && /usage: fable strip/.test(r.out), 'strip without a shot exits 2', r.out);
  r = fable('still', 'mot', 'a.1'); ok(r.code === 0, 'still', r.out);
  r = fable('plan', 'mot'); ok(r.code === 0, 'plan', r.out);

  /* the run journal: one line per command, in order */
  const J = journal('mot'), sha = createHash('sha256').update(readFileSync(join(PROJ, 'films', 'mot.js'))).digest('hex');
  ok(J.map((j) => j.cmd + ':' + j.exitCode).join(' ') === 'check:0 strip:0 strip:0 strip:2 strip:2 still:0 plan:0', 'journal: one line per command (flag errors stop before the film opens)', J.map((j) => j.cmd + ':' + j.exitCode));
  const KEYS = ['ts', 'cmd', 'film', 'wallSec', 'filmSha256', 'exitCode', 'planFail', 'planWarn', 'checkOk', 'checkAllow', 'checkFail', 'checkWarn', 'rulesFired', 'images'];
  ok(J.every((j) => KEYS.every((k) => k in j) && j.film === 'mot' && j.filmSha256 === sha && j.wallSec >= 0 && !isNaN(Date.parse(j.ts))), 'journal: every field, the film hash');
  const jc = J[0], js = J[2];
  ok(jc.planFail === 0 && jc.checkFail === 0 && jc.checkOk + jc.checkAllow + jc.checkWarn === 2 && !('only' in jc), 'journal check totals', jc);
  ok(jc.rulesFired.some((x) => x.rule === 'manyDrivers' && x.sev === 'warn' && x.at === '01.1 a'), 'journal: the rule that fired, and where', jc.rulesFired);
  ok(JSON.stringify(jc.images) === '["out/mot/sheet-1.png"]' && existsSync(join(PROJ, jc.images[0])), 'journal check images', jc.images);
  ok(js.only === 'a.2' && JSON.stringify(js.images) === '["out/mot/strip-a-b2.png"]', 'journal strip: only and image', js);
  ok(J[3].only === 'a.9' && J[3].images.length === 0, 'journal: a failed command is logged too', J[3]);
  ok(J[5].only === 'a.1' && J[5].images[0] === 'out/mot/stills/still-01-b1.png' && J[5].checkOk + J[5].checkAllow + J[5].checkWarn === 1, 'journal still', J[5]);
  const jo = journal('off')[0];
  ok(jo.exitCode === 1 && jo.checkFail === 1 && jo.rulesFired.some((x) => x.rule === 'offStage' && x.sev === 'fail'), 'journal: a failing check', jo);
  r = fable('plan', 'nofilm');
  ok(r.code === 2 && !existsSync(join(PROJ, 'out', 'nofilm')), 'no journal (and no folder) for a film that does not exist', r.out);

  /* many strips on one Chrome, and --moving */
  r = fable('strip', 'mot', 'a,a.2', '--n', '3');
  const sm = join(PROJ, 'out', 'mot', 'strip-multi.png');
  ok(r.code === 0 && existsSync(sm) && /strips: .*strip-multi\.png {2}\(2 strips x 3 frames, one Chrome/.test(r.out) && r.out.trim().split('\n').length === 3, 'strip a,a.2: two strips and one contact sheet', r.out);
  ok(existsSync(sm) && pngSize(sm)[0] === 3 * 384 + 4 * 14, 'contact sheet: one row per strip, n tiles wide', existsSync(sm) && pngSize(sm));
  r = fable('strip', 'mot', 'a,zz');
  ok(r.code === 2 && /no shot "zz"/.test(r.out), 'strip list with a missing shot exits 2', r.out);
  r = fable('strip', 'still0', '--moving');
  const sv = join(PROJ, 'out', 'still0', 'strip-moving.png');
  ok(r.code === 0 && existsSync(sv) && existsSync(join(PROJ, 'out', 'still0', 'strip-a.png')) && /moves by c\.now/.test(r.out) && /moving: .*\(1 shot x 5 frames/.test(r.out), 'strip --moving finds a shot that moves on c.now (no set)', r.out);
  r = fable('strip', 'walk', '--moving');
  ok(r.code === 0 && /no moving shots/.test(r.out), 'strip --moving on a film that does not move', r.out);
  /* a shot that only moves by a default c.carry: the glide has landed before the late samples, so it is asked for at the start */
  r = fable('strip', 'carry', '--moving');
  const scv = join(PROJ, 'out', 'carry', 'strip-moving.png');
  ok(r.code === 0 && !/no moving shots/.test(r.out) && existsSync(scv) && existsSync(join(PROJ, 'out', 'carry', 'strip-a.png')) && /5 frames of the c\.carry glide of shot a, moves by c\.carry/.test(r.out) && /moving: .*\(1 shot x 5 frames/.test(r.out), 'strip --moving finds a shot that moves by a default c.carry (no set, no c.now)', r.out);
  r = fable('check', 'yes2');
  ok(r.code === 0 && !/textOnLine/.test(r.out), 'check passes two rows with the same word crossing a line once (no false textOnLine)', r.out);
  r = fable('strip', 'mot', 'a', '--moving');
  ok(r.code === 2 && /drop the shot spec/.test(r.out), 'strip --moving with a shot spec exits 2', r.out);
  const jm = journal('mot').find((j) => j.only === 'a,a.2') || {};
  ok(jm.exitCode === 0 && (jm.images || []).length === 3 && jm.images.includes('out/mot/strip-multi.png'), 'journal: a multi strip lists every image', jm);

  /* (c) CLI: strip --moving finds 1.2 s c.now beat and does NOT list reveal-fade-only 1.2 s beat */
  r = fable('strip', 'shortNow', '--moving');
  const ssn = join(PROJ, 'out', 'shortNow', 'strip-moving.png');
  ok(r.code === 0 && existsSync(ssn) && /moves by c\.now/.test(r.out), 'strip --moving finds a 1.2 s c.now beat', r.out);
  r = fable('strip', 'shortFade', '--moving');
  ok(r.code === 0 && /no moving shots/.test(r.out), 'strip --moving does NOT list a reveal-fade-only 1.2 s beat', r.out);

  /* (d) CLI: cutText / offStage axis hint vs non-axis hint */
  r = fable('check', 'axisCut', '--verbose');
  ok(r.code === 1 && !/01\.1 a FAIL/.test(r.out), 'axisCut beat 1 (dimmed axis at z=1.5) passes', r.out);
  ok(/01\.2 a FAIL cutText .*\| fix: axis text past the edge: narrow the box, pass x\.at: 'under', or put the axes in their own c\.part and focus elsewhere/.test(r.out), 'axisCut beat 2 prints targeted axis hint on cutText', r.out);
  ok(/01\.3 a FAIL offStage .*\| fix: axis text past the edge: narrow the box, pass x\.at: 'under', or put the axes in their own c\.part and focus elsewhere/.test(r.out), 'axisCut beat 3 prints targeted axis hint on offStage', r.out);
  ok(/01\.4 a FAIL cutText .*\| fix: axis text past the edge: narrow the box, pass x\.at: 'under', or put the axes in their own c\.part and focus elsewhere/.test(r.out), 'axisCut beat 4 prints targeted axis hint at wide', r.out);
  ok(/01\.5 a FAIL cutText .*\| fix: text cut by the frame edge:/.test(r.out) && !/axis=/.test(r.out), 'axisCut beat 5 prints standard cutText hint for non-axis text and omits axis= token', r.out);

  console.log(`motion engine, strip, journal: ${n - n1} checks`);
}
rmSync(PROJ, { recursive: true, force: true });
console.log(`motion: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
