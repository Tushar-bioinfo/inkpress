// L.table (layout, cell boxes, what each kind draws, no lines for the text check), Fable.geo.cam3d (Rodrigues turn,
// projection, front / back split: cut in 3D, then projected) and Fable.kit.tweenBox (the arc between two boxes), and the pale fill (a wash, not
// dots, unless a screen is asked for).   node test/table.test.mjs
// Node only: the kernel, the kit and the look run in a small sandbox with a recording stage (no Chrome, no DOM).
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

const ctx = { window: {} };
for (const f of ['kernel/fable.js', 'kernel/kit.js', 'looks/riso/theme.js']) runInNewContext(readFileSync(join(PLUGIN, 'kit', f), 'utf8'), ctx);
const F = ctx.window.Fable, K = F.kit, G = F.geo, L = F.riso, T = F.themes.riso;

/* ------------------------------------------------------------------ cam3d */
{
  const cam = G.cam3d({});
  let p = cam.rot([1, 0, 0], 'z', 90);
  ok(near(p[0], 0) && near(p[1], 1) && near(p[2], 0), 'rot: x turned 90 about z is y (right-handed)', p);
  p = cam.rot([0, 1, 0], 'x', 90);
  ok(near(p[0], 0) && near(p[1], 0) && near(p[2], 1), 'rot: y turned 90 about x comes towards the viewer', p);
  p = cam.rot([1, 2, 3], [1, 1, 1], 120);
  ok(near(p[0], 3) && near(p[1], 1) && near(p[2], 2), 'rot: 120 about (1, 1, 1) cycles the axes (Rodrigues, any axis)', p);
  p = cam.rot([0.3, -0.7, 2], [0.2, 0.5, -1], 37);
  ok(near(Math.hypot(...p), Math.hypot(0.3, -0.7, 2), 1e-9), 'rot: keeps length');
  const back = cam.rot(cam.rot([0.3, -0.7, 2], [0.2, 0.5, -1], 37), [0.2, 0.5, -1], -37);
  ok(near(back[0], 0.3, 1e-9) && near(back[1], -0.7, 1e-9) && near(back[2], 2, 1e-9), 'rot: -deg undoes +deg', back);
  let threw = false; try { cam.rot([1, 0, 0], [0, 0, 0], 10); } catch (e) { threw = /axis/.test(e.message); }
  ok(threw, 'rot: a zero axis is an error that says what to give');

  const c0 = G.cam3d({ cx: 100, cy: 200, k: 50 });
  p = c0.project([1, 1, 0]);
  ok(near(p[0], 150) && near(p[1], 150) && near(p[2], 0), 'project: x right, y up on screen, k px per unit', p);
  const top = G.cam3d({ pitch: 30, cx: 0, cy: 0, k: 100 });
  p = top.project([0, 0, 1]);
  ok(p[1] > 0 && p[2] > 0, 'pitch +: the near side drops on screen and stays near', p);
  const yw = G.cam3d({ yaw: 90, cx: 0, cy: 0, k: 1 });
  p = yw.turn([1, 0, 0]);
  ok(near(p[0], 0) && near(p[2], -1), 'yaw +: counter-clockwise from above, the right side swings away', p);
  const rl = G.cam3d({ roll: 90, cx: 0, cy: 0, k: 1 });
  p = rl.project([1, 0, 0]);
  ok(near(p[0], 0) && near(p[1], -1), 'roll +: counter-clockwise on screen', p);
  const ps = G.cam3d({ cx: 0, cy: 0, k: 100, persp: 5 });
  ok(ps.project([1, 0, 1])[0] > ps.project([1, 0, 0])[0] && ps.project([1, 0, 0])[0] > ps.project([1, 0, -1])[0], 'persp: nearer is larger');
  ok(near(ps.project([1, 0, 0])[0], 100), 'persp: the plane z = 0 keeps scale k');
  const order = G.cam3d({ yaw: 30, pitch: 20, roll: 10 }), q = [0.4, -0.2, 0.9];
  const manual = order.rot(order.rot(order.rot(q, 'y', 30), 'x', 20), 'z', 10), tq = order.turn(q);
  ok(tq.every((v, i) => near(v, manual[i], 1e-12)), 'turn = yaw, then pitch, then roll', [tq, manual]);
  ok(JSON.stringify(G.cam3d({ yaw: 12, pitch: 5 }).project([1, 2, 3])) === JSON.stringify(G.cam3d({ yaw: 12, pitch: 5 }).project([1, 2, 3])), 'cam3d: pure (same numbers, same point)');

  /* a ring in the ground plane seen from above: half in front, half behind, cut where depth = 0 */
  const ring = []; for (let a = 0; a <= 360; a += 10) ring.push([Math.cos(a * Math.PI / 180), 0, Math.sin(a * Math.PI / 180)]);
  const sp = top.splitDepth(ring);
  ok(sp.front.length === 1 && sp.back.length === 1, 'splitDepth: a closed ring is one front run and one back run', [sp.front.length, sp.back.length]);
  const fy = sp.front[0].map((pt) => pt[1]), by = sp.back[0].map((pt) => pt[1]);
  ok(Math.min(...fy) >= -1e-9 && Math.max(...by) <= 1e-9, 'splitDepth: the front run is the lower half on screen (seen from above)', [Math.min(...fy), Math.max(...by)]);
  const fe = [sp.front[0][0], sp.front[0].at(-1)], be = [sp.back[0][0], sp.back[0].at(-1)];
  ok(fe.every((e) => be.some((g) => near(e[0], g[0], 1e-9) && near(e[1], g[1], 1e-9))), 'splitDepth: front and back meet at the same cut points (no seam)', [fe, be]);
  ok(fe.every((e) => near(Math.abs(e[0]), 100, 1e-6)), 'splitDepth: the cuts are where the ring crosses depth 0', fe);
  const open = top.splitDepth([[-1, 0, -1], [0, 0, 1], [1, 0, -1]]);
  ok(open.front.length === 1 && open.back.length === 2, 'splitDepth: an open line back-front-back is three runs', [open.front.length, open.back.length]);
  const all = top.splitDepth(ring, { at: -5 });
  ok(all.front.length === 1 && all.back.length === 0 && all.front[0].length === ring.length, 'splitDepth: `at` moves the cut; all in front is one whole run', [all.front.length, all.back.length]);

  /* with perspective the cut is found on the 3D segment and then projected. The segment below crosses depth 0 at its
     3D middle [50, 0, 0], which projects to x = 50; mixing its projected ends (x = 0 and x = 200) gave x = 100 */
  const pc = G.cam3d({ cx: 0, cy: 0, k: 1, persp: 100 }), seg = pc.splitDepth([[0, 0, -50], [100, 0, 50]]);
  ok(near(pc.project([0, 0, -50])[0], 0) && near(pc.project([100, 0, 50])[0], 200) && near(pc.project([50, 0, 0])[0], 50), 'cam3d persp 100: the ends project to x = 0 and x = 200, the 3D middle to x = 50');
  ok(seg.back.length === 1 && seg.front.length === 1 && near(seg.back[0].at(-1)[0], 50) && near(seg.front[0][0][0], 50) && near(seg.front[0][0][1], 0), 'splitDepth persp 100: the cut is the projected 3D crossing (x = 50), not the mix of the projected ends (x = 100)', seg);
  ok(near(seg.back[0][0][0], 0) && near(seg.front[0].at(-1)[0], 200) && seg.back[0].length === 2 && seg.front[0].length === 2, 'splitDepth persp 100: both ends stay where they project', seg);
  /* a turned camera, a cut depth that is not 0 (the ends sit at depth -1.55 and 0.27): the cut is project(point on the 3D segment at depth `at`) */
  const tc = G.cam3d({ yaw: 25, pitch: 15, roll: 5, cx: 300, cy: 200, k: 40, persp: 9 }), A3 = [-2, 1, -3], B3 = [3, -1, 2], AT = -0.5;
  const za = tc.project(A3)[2], zb = tc.project(B3)[2], tt = (AT - za) / (zb - za), X3 = tc.project(A3.map((v, j) => v + (B3[j] - v) * tt));
  const sd = tc.splitDepth([A3, B3], { at: AT }), cutB = sd.back[0].at(-1), cutF = sd.front[0][0], pa = tc.project(A3), pb = tc.project(B3);
  ok(near(X3[2], AT, 1e-9) && near(cutB[0], X3[0]) && near(cutB[1], X3[1]) && near(cutF[0], X3[0]) && near(cutF[1], X3[1]), 'splitDepth: turned camera, persp, at = -0.5: the cut is the projection of the 3D point at that depth', [cutB, X3]);
  ok(Math.hypot(cutB[0] - (pa[0] + (pb[0] - pa[0]) * tt), cutB[1] - (pa[1] + (pb[1] - pa[1]) * tt)) > 1, 'splitDepth: with perspective that cut is not the mix of the projected ends', cutB);
  /* a closed ring under perspective: every cut is on the depth plane (its projection scale is that of depth 0) */
  const pr = G.cam3d({ pitch: 30, cx: 0, cy: 0, k: 100, persp: 4 }), spp = pr.splitDepth(ring), cuts = [spp.front[0][0], spp.front[0].at(-1)];
  ok(spp.front.length === 1 && spp.back.length === 1 && cuts.every((e) => near(Math.abs(e[0]), 100, 1e-6) && near(e[1], 0, 1e-6)), 'splitDepth persp: a closed ring is cut at depth 0 on both sides (x = +-100, y = 0)', cuts);
  /* without perspective nothing changes: the cut is the mix of the projected ends */
  const flat = G.cam3d({ cx: 0, cy: 0, k: 1 }).splitDepth([[0, 0, -100], [100, 0, 50]]);
  ok(near(flat.back[0].at(-1)[0], 100 * 2 / 3) && near(flat.front[0].at(-1)[0], 100), 'splitDepth without persp: the cut is unchanged', flat);
}

/* ------------------------------------------------------------------ tweenBox */
{
  const a = { x: 0, y: 0, w: 100, h: 40 }, b = { x: 400, y: -20, w: 200, h: 80 };
  let q = K.tweenBox(a, b, 0);
  ok(near(q.x, 0) && near(q.w, 100) && near(q.cx, 50) && near(q.r, 100) && near(q.b, 40), 'tweenBox: u = 0 is box a (cx, r, b filled in)', q);
  q = K.tweenBox(a, b, 1, 60);
  ok(near(q.x, 400) && near(q.y, -20) && near(q.w, 200) && near(q.h, 80), 'tweenBox: u = 1 is box b, whatever the lift', q);
  q = K.tweenBox(a, b, 0.5);
  ok(near(q.cx, 275) && near(q.cy, 20) && near(q.w, 150) && near(q.h, 60), 'tweenBox: halfway, centre and size halfway', q);
  q = K.tweenBox(a, b, 0.5, 60);
  ok(near(q.cx, 275) && near(q.cy, -40) && near(q.air, 1), 'tweenBox: lift bulges left of travel (up, for left to right) by lift at u = 0.5', q);
  q = K.tweenBox({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 300, w: 10, h: 10 }, 0.5, 40);
  ok(near(q.cx, 45) && near(q.cy, 155), 'tweenBox: going down the screen, lift goes to the right', q);
  q = K.tweenBox(a, b, 0.25, [0, -100]);
  ok(near(q.cy - 20, -75) && near(q.air, 0.75), 'tweenBox: a lift vector, scaled by air = 4u(1 - u)', q);
  q = K.tweenBox(a, b, 3);
  ok(near(q.u, 1) && near(q.x, 400), 'tweenBox: u is held to 0..1', q);
}

/* ------------------------------------------------------------------ a recording stage */
function stage() {
  const S = { theme: T, texts: [], strokes: [], solids: [], calls: [], W: 1920, H: 1080, defs: { querySelector: () => true } };
  S.col = (c) => (!c ? T.ink.ink : c.charAt(0) === '#' ? c : T.ink[c] || c);
  S.measure = (str, o) => { const s = (o.caps ? String(str).toUpperCase() : String(str)); return { w: s.length * o.size * 0.56, h: o.size * 0.7 }; };
  S.text = (str, x, y, o) => {
    const m = S.measure(str, Object.assign({ caps: o.caps }, o)), x0 = o.anchor === 'middle' ? x - m.w / 2 : o.anchor === 'end' ? x - m.w : x;
    const bb = G.box(x0, y - m.h / 2 - 2, m.w, m.h * 1.1);
    S.calls.push({ k: 'text', str: String(str), x, y, o, bb });
    if (o.lint !== false) S.texts.push({ str: String(str), bb, size: o.size, on: o.on || null, color: S.col(o.color) });
    return bb;
  };
  S.shape = (pts, o) => { S.calls.push({ k: 'shape', fill: o.fill }); return G.box(0, 0, 0, 0); };
  S.fill = (sh, spec) => { S.calls.push({ k: 'fill', spec }); };
  S.stroke = (pts, o) => { S.calls.push({ k: 'stroke', lint: o.lint, dash: o.dash }); if (o.lint !== false) S.strokes.push({ pts, w: o.w }); return pts; };
  S.circle = () => {}; S.line = (x1, y1, x2, y2, o) => S.stroke([[x1, y1], [x2, y2]], o);
  S.raw = (m, o) => { S.calls.push({ k: 'raw', m, o }); };
  S.push = () => {}; S.pop = () => {}; S.quiet = (fn) => fn();
  return S;
}

/* ------------------------------------------------------------------ the pale fill */
{
  const S = stage();
  L.block(S, 100, 100, 200, 100, { color: 'a2', tone: 0.3 });
  let sp = S.calls[0].spec;
  ok(S.calls[0].k === 'fill' && sp.kind === 'tint' && sp.tex === 'washV' && sp.tone > 0.3 && sp.tone < 0.4, 'tone < 1 is a wash on the violet plate (no dots)', sp);
  L.block(S, 100, 100, 200, 100, { color: 'a1', tone: 0.3 });
  ok(S.calls[1].spec.tex === 'washP' && S.calls[1].spec.blend === 'darken', 'a pink wash is on the pink plate', S.calls[1].spec);
  L.block(S, 100, 100, 200, 100, { color: 'a2', tone: 0.3, screen: 'dot' });
  sp = S.calls[2].spec;
  ok(sp.kind === 'halftone' && sp.pitch === 12 && near(sp.r, 12 * Math.sqrt(0.3 / Math.PI)), "screen: 'dot' still prints the coarse halftone, when asked", sp);
  L.block(S, 100, 100, 200, 100, { color: 'a2', tone: 0.5, screen: { kind: 'line', pitch: 10 } });
  sp = S.calls[3].spec;
  ok(sp.kind === 'hatch' && sp.gap === 10 && near(sp.lw, 5), "screen: 'line' prints a line screen", sp);
  L.block(S, 100, 100, 200, 100, { color: 'a2' });
  ok(S.calls[4].k === 'shape' && S.calls[4].fill.kind === 'flat', 'no tone: a flat plate, as before', S.calls[4]);
  L.path(S, [[0, 0], [100, 0], [100, 100]], { fill: { color: 'a2', tone: 0.2 }, stroke: false });
  ok(S.calls[5].spec.kind === 'tint', 'L.path fill with a tone is a wash too', S.calls[5].spec);
  ok(T.fills.tint('a2', S).kind === 'tint' && T.fills.shade('a2', S).kind === 'halftone', "kernel fill 'tint' is a wash; 'shade' keeps its ramp of dots");

  const C = stage();
  L.chip(C, 'pale', 960, 540, { color: 'a2', tone: 0.55 });
  const fill = C.calls.find((c) => c.k === 'fill'), word = C.texts[0];
  ok(fill.spec.kind === 'tint' && !C.calls.some((c) => c.k === 'shape' && c.fill && c.fill.tex && c.fill.tex.blur), 'a pale chip is a wash with no blurred paper patch', C.calls.map((c) => c.k));
  ok(word.on && F.color.contrast(word.color, word.on) >= 3, 'a pale chip keeps its violet word legible (the wash eases down, the check sees it)', [word.on, F.color.contrast(word.color, word.on)]);
}

/* ------------------------------------------------------------------ L.table */
{
  const S = stage();
  const t = L.table(S, { cols: ['name', 'city', 'score'], rows: [['Ann', 'Oslo', 12], ['Bo', null, 7.5], ['Cy', 'Rome', NaN]], x: 200, y: 100, size: 48, seed: 'T' });
  ok(S.calls.length === 0 && S.texts.length === 0, 'L.table draws nothing until asked', S.calls.length);
  ok(t.cols === 3 && t.rows === 3 && t.size === 48 && t.colX.length === 3 && t.rowY.length === 3, 'L.table: counts, size, column and row starts', [t.cols, t.rows]);
  ok(near(t.box.x, 200) && near(t.box.y, 100) && near(t.box.h, t.headH + 3 * t.rowH), 'L.table: the box from x, y; header + rows high', t.box);
  ok(near(t.colX[0], 200) && near(t.colX[1], 200 + t.colW[0]) && near(t.box.w, t.colW.reduce((a, b) => a + b, 0)), 'L.table: columns side by side, the box as wide as they are');
  ok(t.colW.every((w, c) => w >= S.measure(['name', 'city', 'score'][c], { size: t.headSize, caps: true }).w + 2 * t.pad), 'L.table: no column narrower than its header plus padding', t.colW);
  ok(t.colW[1] >= S.measure('Rome', { size: 48 }).w + 2 * t.pad && t.colW[2] >= S.measure('NaN', { size: 40 }).w + 2 * t.pad, 'L.table: ... nor than its cells, and room for a NaN');
  const cl = t.cell(1, 2);
  ok(cl.text === '7.5' && cl.r === 1 && cl.c === 2 && near(cl.box.x, t.colX[2]) && near(cl.box.y, t.rowY[1]) && near(cl.box.h, t.rowH), 'cell(r, c): its text and box', cl);
  ok(t.cell(1, 1).missing && t.cell(1, 1).text === '' && t.cell(2, 2).missing && t.cell(2, 2).text === 'NaN' && !t.cell(0, 0).missing, 'cell: missing for null and NaN');
  ok(t.cell(-1, 0).header && t.cell(-1, 0).text === 'name' && near(t.headerBox.h, t.headH), 'cell(-1, c) is the header');
  let threw = ''; try { t.cell(5, 0); } catch (e) { threw = e.message; }
  ok(/no cell \(5, 0\).*rows 0\.\.2/.test(threw), 'cell: out of range says what the table has', threw);

  /* align: numbers right and on the decimal point, words left */
  t.cell(1, 2).draw();
  let tx = S.calls.find((c) => c.k === 'text');
  ok(tx.o.anchor === 'end' && near(tx.x, t.cell(1, 2).box.r - t.pad) && near(tx.y, t.cell(1, 2).box.cy), 'a number sits right, centred on its row', tx);
  S.calls.length = 0; t.cell(0, 2).draw();
  tx = S.calls.find((c) => c.k === 'text');
  ok(tx.o.anchor === 'end' && near(tx.x, t.cell(0, 2).box.r - t.pad - S.measure('.5', { size: tx.o.size }).w), 'numbers line up on the decimal point: 12 ends where the point of 7.5 is', tx);
  const nd = L.table(stage(), { cols: ['n'], rows: [[12], [7.5]], x: 0, y: 0, decimal: false }), sn = stage();
  L.table(sn, { cols: ['n'], rows: [[12], [7.5]], x: 0, y: 0, decimal: false }).cell(0, 0).draw();
  ok(near(sn.calls.find((c) => c.k === 'text').x, nd.cell(0, 0).box.r - nd.pad), 'decimal: false sets every number flush right');
  S.calls.length = 0; t.cell(0, 0).draw();
  tx = S.calls.find((c) => c.k === 'text');
  ok(tx.o.anchor === 'start' && near(tx.x, t.colX[0] + t.pad), 'a word sits left', tx);

  /* every kind; rules and frames never reach the text check */
  const kinds = {};
  for (const kind of ['plain', 'key', 'wash', 'ghost', 'missing']) { S.calls.length = 0; S.texts.length = 0; t.cell(1, 1).draw({ kind, text: kind === 'missing' ? undefined : 'x' }); kinds[kind] = { calls: S.calls.slice(), texts: S.texts.slice() }; }
  const pr = kinds.plain.calls.filter((c) => c.k === 'shape');
  ok(pr.length === 1 && pr[0].fill.kind === 'flat' && pr[0].fill.color === 'faint' && pr[0].fill.tex === null && !kinds.plain.calls.some((c) => c.k === 'fill'), 'plain: one hairline of pale ink under the row, no fill', pr.map((c) => c.fill));
  const kf = kinds.key.calls.filter((c) => c.k === 'fill'), ks = kinds.key.calls.filter((c) => c.k === 'shape');
  ok(kf.length === 1 && kf[0].spec.kind === 'tint' && kf[0].spec.tex === 'washV' && kf[0].spec.tone < 0.3 && ks.length === 2 && ks[0].fill.color === 'a2' && ks[0].fill.tex === 'inkV', 'key: a pale wash tag with a sharp bar of its ink, and the hairline', kinds.key.calls.map((c) => c.k));
  const kt = kinds.key.calls.find((c) => c.k === 'text'), kw = kinds.key.texts[0];
  ok(kt.o.color !== 'paper' && kw.on && F.color.contrast(kw.color, kw.on) >= 4.5, 'key: the word in ink on its wash, legible', [kt.o, kw.on]);
  S.calls.length = 0; t.cell(0, 1).draw({ kind: 'key', color: 'a1' });
  ok(S.calls.find((c) => c.k === 'fill').spec.tex === 'washP' && S.calls.find((c) => c.k === 'shape').fill.color === 'a1' && S.calls.find((c) => c.k === 'text').o.color !== 'a1', 'key a1: pink wash and pink bar, the word stays violet');
  const wf = kinds.wash.calls.find((c) => c.k === 'fill');
  ok(wf && wf.spec.kind === 'tint' && wf.spec.tex === 'washP' && kinds.wash.texts[0].on, 'wash: a pink wash (no dots) and the word knows what it sits on', wf && wf.spec);
  ok(kinds.ghost.texts.length === 1 && kinds.ghost.calls.some((c) => c.k === 'stroke' && c.dash && c.lint === false), 'ghost: a dashed slot, kept out of the text check');
  S.calls.length = 0; S.texts.length = 0; t.cell(1, 1).draw({ kind: 'ghost' });
  ok(S.texts.length === 0, 'ghost: empty unless given a text');
  S.calls.length = 0; t.row(1).draw({ kind: 'ghost', dy: 10 });
  ok(S.calls.length === 1 && S.calls[0].k === 'stroke' && S.calls[0].dash && S.calls[0].lint === false, 'a whole row as a ghost is one dashed slot', S.calls.map((c) => c.k));
  const mh = kinds.missing.calls.filter((c) => c.k === 'raw' && /<path/.test(c.m)), mf = kinds.missing.calls.filter((c) => c.k === 'fill'), mt = kinds.missing.calls.find((c) => c.k === 'text');
  ok(kinds.missing.texts[0].str === 'NaN' && kinds.missing.texts[0].size === 40 && mt.o.alpha < 1 && mh.length === 1 && (mh[0].m.match(/M/g) || []).length === 4 && mh[0].o.tex === 'inkV' && !kinds.missing.calls.some((c) => c.k === 'stroke'), 'missing: a small muted NaN inside four crop marks (one raw path, no frame stroke, no hatch)', [kinds.missing.texts, mh.length && mh[0].o]);
  ok(mf.length === 1 && mf[0].spec.kind === 'tint' && mf[0].spec.tone < 0.12, 'missing: only a whisper of wash behind it', mf.map((c) => c.spec));

  /* the header is open paper: caps in ink between a weighted rule on both plates (pink first, under the violet) and a thin rule; no plate */
  S.calls.length = 0; S.texts.length = 0; t.drawHeader();
  const hs = S.calls.filter((c) => c.k === 'shape'), ht = S.calls.filter((c) => c.k === 'text');
  ok(hs.length === 3 && hs[0].fill.color === 'a1' && hs[1].fill.color === 'a2' && hs[2].fill.color === 'a2' && !S.calls.some((c) => c.k === 'fill'), 'header: three rules, each ONE piece across the row (no seams), the pink plate first; no band, no fill', hs.map((c) => c.fill.color));
  ok(ht.length === 3 && ht.every((c) => c.o.color !== 'paper' && !c.o.on && c.o.caps && c.o.tracking > 0.05), 'header: tracked caps in ink on open paper', ht.map((c) => c.o));
  S.calls.length = 0; t.drawHeader({ kind: 'plain' });
  ok(S.calls.filter((c) => c.k === 'shape').length === 1 && S.calls.filter((c) => c.k === 'text').every((c) => c.o.color !== 'paper' && !c.o.on), "drawHeader({ kind: 'plain' }): ink caps over one cut rule");
  S.calls.length = 0; S.texts.length = 0; t.drawHeader({ kind: 'band' });
  ok(S.calls.filter((c) => c.k === 'shape').length === 2 && S.calls.filter((c) => c.k === 'text').every((c) => c.o.color === 'paper' && c.o.on === 'a2'), "drawHeader({ kind: 'band' }): the printed band is still there when asked for");
  /* the rules of a page: a hairline between rows, a firm rule under the last row; a wash joins along its row */
  S.calls.length = 0; t.draw();
  const rl = S.calls.filter((c) => c.k === 'shape').map((c) => c.fill.color);
  ok(rl.join() === 'a1,faint,faint,a2,a2,a2', 'draw: top rule (two plates), head rule, a hairline under rows 0 and 1, a firm rule under the last row: six pieces in all', rl);
  S.calls.length = 0; t.row(0).draw({ kind: 'wash' });
  ok(S.calls.filter((c) => c.k === 'fill').length === 1, 'a washed row is ONE wash across its cells (no seam at a column join)', S.calls.map((c) => c.k));

  /* numbers print in the numeral face, words in the label face */
  S.calls.length = 0; t.row(0).draw();
  const rt = S.calls.filter((c) => c.k === 'text');
  ok(rt.find((c) => c.str === '12').o.role === 'num' && rt.find((c) => c.str === 'Ann').o.role === 'label', 'numbers in the numeral face, words in the label face', rt.map((c) => [c.str, c.o.role]));
  ok(Object.values(kinds).every((k) => !k.calls.some((c) => c.k === 'stroke' && c.lint !== false)), 'no kind leaves a line for textOnLine / textNearLine');

  /* a row flies: its boxes and words move together; the table can leave it out */
  S.calls.length = 0; S.texts.length = 0;
  const rb = t.row(1).draw({ dx: 30, dy: 200, kind: 'wash' });
  ok(near(rb.x, 230) && near(rb.y, t.rowY[1] + 200) && near(rb.w, t.box.w) && S.texts.length === 2, 'row(r).draw: moved box, every cell (a missing one has no word)', rb);
  ok(S.calls.findIndex((c) => c.k === 'fill') < S.calls.findIndex((c) => c.k === 'text'), 'row: fills first, words last (one plate group each)');
  S.calls.length = 0; S.texts.length = 0;
  const all = t.draw({ skip: [1], each: (r, c) => (r === 2 && c === 2 ? { kind: 'missing' } : null) });
  ok(S.texts.length === 3 + 3 + 3 - 0 && near(all.h, t.box.h), 'draw: header and rows, skip leaves a row out', S.texts.map((x) => x.str));
  ok(S.texts.some((x) => x.str === 'NaN' && x.size === 40), 'draw: each(r, c) styles one cell');
  ok(S.strokes.length === 0, 'draw: the table leaves nothing for the text check to test against');
  const colB = t.col(2).draw({ kind: 'wash' });
  ok(near(colB.x, t.colX[2]) && near(colB.h, t.box.h), 'col(c).draw: the whole column, header included');

  /* fit: a wide table shrinks; centred by default; an index column at c = -1 */
  const wide = L.table(stage(), { cols: Array.from({ length: 6 }, (_, i) => 'col ' + i), rows: [Array.from({ length: 6 }, () => 'a value')], size: 60 });
  ok(t.headSize >= 40 && L.table(stage(), { cols: ['a'], rows: [[1]], size: 30 }).headSize === 40, 'header type never under the 40 px floor', t.headSize);
  ok(wide.box.w <= 1680 + 1 && wide.size < 60 && near(wide.box.cx, 960, 1) && near(wide.box.cy, 540, 1), 'fit: shrinks to maxW and centres on the stage', [wide.box, wide.size]);
  const ix = L.table(stage(), { cols: ['a'], rows: [[1], [2]], index: ['r1', 'r2'], cx: 500, cy: 300, colW: 300 });
  ok(ix.indexBox && ix.cell(1, -1).text === 'r2' && near(ix.colW[0], 300) && near(ix.box.cx, 500, 1e-6) && near(ix.indexBox.r, ix.colX[0]), 'index: its own column left of the data; colW is a floor', ix.indexBox);
  const nh = L.table(stage(), { cols: 2, rows: [[1, 2]], x: 0, y: 0 });
  ok(nh.headH === 0 && !nh.headerBox && near(nh.rowY[0], 0), 'cols as a count: no header');
}

console.log(`table: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
