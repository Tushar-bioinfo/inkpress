// Motion tools: time laws and delay on `set`, the kit maps (onCurve, hop, steps, sim, trail), tween with unequal
// point counts, the mid-beat lint, the text-on-a-line lint, `fable strip` and the run journal.   node test/motion.test.mjs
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

/* a 5-word clause with no voice lasts 5 / 2.4 + 0.5 s; beat 2 starts there */
const B2 = 5 / 2.4 + 0.5;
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
    c.part('pale', function () { L.chip(S, 'PALE', 960, 800, { color: 'a1', tone: 0.2 }); });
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

const { launch } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'chrome.mjs')).href);
const T = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'film.mjs')).href);
let chrome = true;
try {
  const b = await launch();
  try {
    const { pg } = await T.loadFilm(b, T.filmPaths(PROJ, 'mot'), { silent: true });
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
    /* a word on a pale (dotted) chip: the dots fade out behind it through a blur, with no hard paper window */
    const { pg: p2 } = await T.loadFilm(b, T.filmPaths(PROJ, 'online'), { silent: true });
    await p2.eval('__film.frame(0, null, { beat: 4 })');
    const soft = await p2.eval(`(function () { var f = document.querySelectorAll('filter feGaussianBlur[stdDeviation="11"]'); return f.length; })()`);
    ok(soft === 1, 'a pale chip backs its word with one blurred patch', soft);
  } finally { await b.close(); }
} catch (e) {
  if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`motion engine: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); }
  else { bad++; console.log('FAIL engine in Chrome: ' + (e && e.stack || e)); }
}

if (chrome) {
  /* mid-beat lint at 0.25 / 0.5 / 0.75 only when a number moves */
  let r = fable('check', 'off');
  ok(r.code === 1 && /01\.1 a FAIL offStage "NAME".*\(mid-beat\)/.test(r.out), 'offStage found at 0.25 / 0.75 of a moving beat', r.out);
  r = fable('check', 'still0');
  ok(r.code === 0 && !/offStage/.test(r.out), 'a beat with no moving number is sampled at its middle only, as before', r.out);
  r = fable('check', 'mot');
  ok(r.code === 0 && /01\.1 a WARN manyDrivers sets=7 .*\| fix: one cause in a beat/.test(r.out), 'check prints manyDrivers as a hint and passes', r.out);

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
  console.log(`motion engine, strip, journal: ${n - n1} checks`);
}
rmSync(PROJ, { recursive: true, force: true });
console.log(`motion: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
