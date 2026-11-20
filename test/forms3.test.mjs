#!/usr/bin/env node
// Forms equation, scale, whole in node vm, no Chrome: examples validate, bad input names its path, compute matches an
// independent calculation, the same input computes identically twice, and a recording stand-in for S checks that draw
// keeps text at or above minFont, inside the box, draws every shown number and fills the box. Prints `PASS forms3 (n/n)`.
//   node test/forms3.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function kit() {
  const ctx = vm.createContext({ Ink: {} });
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  run('engine/tokens.js');
  run('engine/tiles.js');
  run('engine/tiles-core.js');
  run('engine/tiles-bio.js');
  run('engine/detail-net.js');
  run('engine/detail-tissue.js');
  run('engine/story.js');
  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  return ctx.Ink;
}
const results = [];
function check(name, fn) {
  try { const msg = fn(); results.push([name, msg === true || msg === undefined ? null : msg]); } catch (e) { results.push([name, 'threw: ' + e.message]); }
}
const eq = (got, want) => (got === want ? true : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const near = (got, want, tol, what) => (Math.abs(got - want) <= tol ? true : `${what}: got ${got}, want ${want} (tol ${tol})`);
const all = (list) => { for (const r of list) if (r !== true) return r; return true; };
const Ink = kit();
const spec = (id) => JSON.parse(read(`examples/${id}.json`));
const res = (s, o) => Ink.resolve(s, o || { comp: 'static', target: 'slide' });
const nums = (s) => { const r = res(s); if (!r.ok) throw new Error(r.errors[0]); return r.fig.computed; };
const firstErr = (s) => { const r = res(s); return r.ok ? 'resolved (no error)' : r.errors[0]; };
const withData = (id, patch) => { const s = spec(id); return { ...s, data: { ...s.data, ...patch } }; };

const VARIANTS = { equation: ['terms'], scale: ['line'], whole: ['bar', 'grid'] };

// 1. Every example validates (the example file and the form's own fixture), under both comps.
for (const [form, vs] of Object.entries(VARIANTS)) {
  check(`${form} is in the kit`, () => (Ink.forms().includes(form) ? true : 'not registered'));
  check(`${form} variants are ${vs.join(', ')}`, () => eq(Object.keys(Ink.form(form).variants).join(','), vs.join(',')));
  for (const v of vs) {
    for (const comp of ['static', 'timed']) {
      check(`example ${form}-${v} resolves (${comp})`, () => {
        const s = spec(`${form}-${v}`), r = res(s, { comp, target: comp === 'static' ? 'slide' : 'video' });
        if (!r.ok) return r.errors[0];
        return all([eq(s.pattern, 'build-up'), eq(s.id, `${form}-${v}`), r.fig.computed.items.length >= 2 ? true : 'fewer than 2 items']);
      });
    }
  }
  check(`${form} form.example resolves`, () => {
    const ex = Ink.form(form).example;
    const r = res({ id: 'ex', pattern: 'build-up', form, variant: ex.variant, data: ex.data, params: ex.params });
    return r.ok ? true : r.errors[0];
  });
}

// 2. Bad input names the exact path.
const eqn = (patch) => withData('equation-terms', patch);
check('equation: ratio of 3 terms', () => eq(firstErr(eqn({ op: 'ratio', terms: [{ sym: 'a', value: 1 }, { sym: 'b', value: 2 }, { sym: 'c', value: 3 }] })), 'data.terms: op "ratio" takes exactly 2 terms, got 3'));
check('equation: divide by 0', () => eq(firstErr(eqn({ op: 'ratio', terms: [{ sym: 'a', value: 1 }, { sym: 'b', value: 0 }] })), 'data.terms[1].value: cannot divide by 0'));
check('equation: 5 terms', () => eq(firstErr(eqn({ op: 'sum', terms: [1, 2, 3, 4, 5].map((v) => ({ sym: 'x', value: v })) })), 'data.terms: expected at most 4 items, got 5'));
check('equation: bad value', () => { const s = spec('equation-terms'); s.data.terms[1].value = 'x'; return eq(firstErr(s), 'data.terms[1].value: expected a number, got "x"'); });
check('equation: unknown op', () => /^data\.op: expected one of "product"/.test(firstErr(eqn({ op: 'mean' }))) || firstErr(eqn({ op: 'mean' })));
check('scale: max below min', () => eq(firstErr(withData('scale-line', { max: 30 })), 'data.max: expected more than data.min (32), got 30'));
check('scale: mark outside', () => { const s = spec('scale-line'); s.data.marks[2].value = 50; return eq(firstErr(s), 'data.marks[2].value: 50 is outside min..max (32..43)'); });
check('scale: thresholds must rise', () => eq(firstErr(withData('scale-line', { thresholds: [{ name: 'a', value: 40 }, { name: 'b', value: 38 }] })), 'data.thresholds[1].value: thresholds must rise left to right'));
check('scale: log needs values above 0', () => eq(firstErr(withData('scale-line', { min: 0, log: true })), 'data.min: a log scale needs values above 0, got 0'));
check('scale: pointer outside', () => eq(firstErr({ ...spec('scale-line'), params: { value: 50 } }), 'params.value: 50 is outside the scale (32..43)'));
check('scale: 7 marks', () => eq(firstErr(withData('scale-line', { marks: Array.from({ length: 7 }, (_, i) => ({ name: 'm' + i, value: 33 + i })) })), 'data.marks: expected at most 6 items, got 7'));
check('whole: name used twice', () => eq(firstErr(withData('whole-bar', { parts: [{ name: 'a', value: 1 }, { name: 'a', value: 2 }] })), 'data.parts[1].name: "a" is used twice'));
check('whole: unknown focus', () => eq(firstErr(withData('whole-bar', { focus: 'bone' })), 'data.focus: "bone" is not a part; known: water, protein, fat, minerals'));
check('whole: negative value', () => { const s = spec('whole-bar'); s.data.parts[1].value = -1; return eq(firstErr(s), 'data.parts[1].value: expected a number >= 0, got -1'); });
check('whole: all zero', () => eq(firstErr(withData('whole-bar', { parts: [{ name: 'a', value: 0 }, { name: 'b', value: 0 }] })), 'data.parts: the values add up to 0; at least one must be above 0'));
check('whole: 7 parts', () => eq(firstErr(withData('whole-bar', { parts: Array.from({ length: 7 }, (_, i) => ({ name: 'p' + i, value: 1 })) })), 'data.parts: expected at most 6 items, got 7'));

// 3. Computed numbers against a second, independent calculation.
check('equation: product, steps, readout', () => {
  const c = nums(spec('equation-terms'));
  return all([near(c.nums.result.value, 0.5 * 220, 1e-12, 'result'), eq(c.nums.result.value.toFixed(c.nums.result.dec), '110'), eq(c.readout, 'result'), eq(c.readoutLabel, 'V'),
    eq(c.steps.map((s) => s.focus + ':' + s.num).join(','), 't0:v0,t1:v1,result:result'), eq(c.items.join(','), 't0,t1,result'), eq(c.nums.v0.value.toFixed(c.nums.v0.dec), '0.5')]);
});
check('equation: sum, ratio, power', () => {
  const T = (vals) => vals.map((v, i) => ({ sym: 'x_' + i, value: v }));
  const r = (op, vals) => nums(eqn({ op, terms: T(vals) })).nums.result;
  const s = r('sum', [0.1, 0.2, 3]), q = r('ratio', [3, 7]), p = r('power', [2, 10]), m = r('product', [1.5, 2, 4, 0.25]);
  return all([near(s.value, 3.3, 1e-12, 'sum'), eq(s.value.toFixed(s.dec), '3.3'), near(q.value, 3 / 7, 1e-12, 'ratio'), eq(q.value.toFixed(q.dec), '0.43'),
    near(p.value, 1024, 0, 'power'), eq(p.dec, 0), near(m.value, 3, 1e-12, 'product of 4')]);
});
check('equation: compound ratio num/den computes, validates, and draws stacked fraction', () => {
  const s = {
    id: 'cos-ratio', pattern: 'worked-calc', form: 'equation', variant: 'terms',
    data: {
      op: 'ratio',
      num: { sym: 'u\\cdot v', value: 13.8, name: 'dot product' },
      den: [{ sym: '|u|', value: 3.74, name: 'len u' }, { sym: '|v|', value: 3.77, name: 'len v' }],
      result: { sym: '\\cos\\theta' },
    },
  };
  const r = res(s);
  if (!r.ok) return r.errors[0];
  const c = r.fig.computed;
  const want = 13.8 / (3.74 * 3.77);
  const badZero = firstErr({ ...s, data: { ...s.data, den: [{ sym: '|u|', value: 0 }, { sym: '|v|', value: 2 }] } });
  const dc = drawCheck(s, 'slide', Ink.slots('hero+read', { look: 'plate' }).hero);
  return all([
    near(c.nums.result.value, want, 1e-12, 'cos ratio'),
    eq(c.geom.isRatio, true),
    eq(c.geom.numCount, 1),
    eq(c.geom.denCount, 2),
    eq(badZero, 'data.den: cannot divide by 0'),
    dc,
  ]);
});
check('scale: zone, broken and items at several pointer values', () => {
  const s = spec('scale-line'), th = s.data.thresholds.map((t) => t.value);
  const order = s.data.marks.map((m, i) => [m.value, i]).sort((a, b) => a[0] - b[0]).map((x) => 'm' + x[1]).join(',');
  return all([33, 37.9, 38, 40, 41, 42.5].map((v) => {
    const c = nums({ ...s, params: { value: v } }), zone = th.filter((t) => t <= v).length;
    return all([near(c.nums.zone.value, zone, 0, 'zone at ' + v), eq(c.broken, v > th[th.length - 1]), near(c.nums.value.value, v, 0, 'value'), eq(c.items.join(','), order), eq(c.readout, 'value')]);
  }));
});
check('scale: log positions and ticks', () => {
  const s = { ...withData('scale-line', { sym: null, min: 1e-14, max: 1, log: true, marks: [{ name: 'w', value: 1e-7 }, { name: 's', value: 1e-2 }], thresholds: [{ name: 'acid', value: 1e-7 }] }), params: { value: -2 } };
  const c = nums(s);
  return all([near(c.geom.mp[0], -7, 1e-12, 'water at -7'), near(c.geom.mp[1], -2, 1e-12, 'stomach at -2'), eq(c.nums.zone.value, 1), eq(c.broken, true),
    eq(c.readoutLabel, '\\log_{10}'), c.geom.tick.length <= 5 ? true : 'more than 5 ticks', eq(firstErr({ ...s, params: { value: 1 } }), 'params.value: 1 is outside the scale (-14..0); on a log scale value is the power of ten')]);
});
// Largest remainder, done another way: sort by remainder once and hand out the missing units.
const hare = (v) => { const t = v.reduce((a, b) => a + b, 0), q = v.map((x) => (100 * x) / t), f = q.map(Math.floor), miss = 100 - f.reduce((a, b) => a + b, 0);
  q.map((x, i) => [x - f[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, miss).forEach(([, i]) => { f[i]++; }); return f; };
check('whole: percents add to 100 and match the largest remainder rule', () => all([
  [62, 16, 16, 6], [97.5, 1.7, 0.8], [1, 1, 1], [2, 1, 1, 1, 1, 1], [659, 242, 99], [0, 5, 3], [44, 42, 10, 4]].map((vals) => {
  const c = nums(withData('whole-bar', { parts: vals.map((v, i) => ({ name: 'p' + i, value: v })) })), got = vals.map((_, i) => c.nums['pct:p' + i].value);
  return all([eq(got.join(','), hare(vals).join(',')), eq(got.reduce((a, b) => a + b, 0), 100), near(c.nums.total.value, vals.reduce((a, b) => a + b, 0), 1e-9, 'total')]);
})));
check('whole: readout is the largest part, or the focus', () => {
  const a = nums(spec('whole-bar')), b = nums(spec('whole-grid'));
  return all([eq(a.readout, 'pct:water'), eq(b.readout, 'pct:ice'), eq(b.nums['pct:ice'].unit, '%'), eq(b.nums['pct:ice'].dec, 0), eq(a.items.join(','), 'p0,p1,p2,p3')]);
});

// 4. Draw with a recording stand-in for S: text >= minFont, text inside the box, every shown number drawn, the box filled.
function drawCheck(s, target, box, tall) {
  const r = res(s, { comp: 'static', target });
  if (!r.ok) return r.errors[0];
  const fig = r.fig, mf = fig.ctx.minFont, shown = new Set(), bad = [];
  let tx = 0, ty = 0, sc = 1, ink = null;
  const add = (x, y) => { const X = tx + x * sc, Y = ty + y * sc; ink = ink ? [Math.min(ink[0], X), Math.min(ink[1], Y), Math.max(ink[2], X), Math.max(ink[3], Y)] : [X, Y, X, Y]; };
  const text = (x, y, str, o, em) => {
    const size = (o && o.size) || 44, w = em * size * String(str).length, an = (o && o.anchor) || 'middle';
    if (size * sc < mf - 1e-9) bad.push(`"${str}" at ${size} px < ${mf}`);
    const x0 = tx + (an === 'start' ? x : an === 'end' ? x - w : x - w / 2) * sc, y0 = ty + y * sc - size / 2;
    if (x0 < box.x - 6 || x0 + w > box.x + box.w + 6 || y0 < box.y - 6 || y0 + size > box.y + box.h + 6) bad.push(`"${str}" outside the box`);
    add(x0 - tx, y0 - ty); add(x0 + w - tx, y0 + size - ty);
    return { x: x0, y: y0, w, h: size };
  };
  const S = {
    g(o, fn) { const p = [tx, ty, sc]; tx += (o.x || 0) * sc; ty += (o.y || 0) * sc; sc *= o.scale != null ? o.scale : 1; try { fn(); } finally { [tx, ty, sc] = p; } },
    hero: (fn) => fn(), clip: (b, fn) => fn(), dim: (f, fn) => fn && fn(), withNums: (c, fn) => fn(), issue: (what) => bad.push('layout issue: ' + what),
    line: (a, b, c, d) => { add(a, b); add(c, d); }, arrow: (a, b, c, d) => { add(a, b); add(c, d); }, rect: (x, y, w, h) => { add(x, y); add(x + w, y + h); },
    circle: (x, y, rr) => { add(x - rr, y - rr); add(x + rr, y + rr); }, dot: (x, y, rr) => { add(x - rr, y - rr); add(x + rr, y + rr); }, path: (p) => p.forEach((q) => add(q[0], q[1])), poly: (p) => p.forEach((q) => add(q[0], q[1])),
    label: (x, y, str, o) => text(x, y, str, o, o && o.font === 'num' ? 0.56 : 0.68),
    tag: (x, y, str, o) => text(x, y, str, o, 0.68),
    math: (x, y, tex, o) => { const z = (o && o.size) || 96; if (z < mf) bad.push(`math "${tex}" below minFont`); add(x, y - z / 2); add(x, y + z / 2); },
    val(id, x, y, o) { const n = fig.computed.nums[id]; if (!n) throw new Error('no num ' + id); shown.add(id); return text(x, y, n.value.toFixed(n.dec) + (n.unit || ''), o, 0.56); },
    rnd: (k) => Ink.hash01(k, fig.ctx.seed),
  };
  fig.form.draw(S, box, fig, { data: fig.data, params: fig.params, variant: fig.variant, computed: fig.computed, reveal: 1, focus: null, liveP: 1, t: 0, live: false, role: null, mark: null });
  const missing = Object.keys(fig.computed.nums).filter((k) => fig.computed.nums[k].shown && !shown.has(k));
  if (missing.length) bad.push('shown but not drawn: ' + missing.join(', '));
  if (ink && (ink[2] - ink[0] < box.w * 0.7 || (!tall && ink[3] - ink[1] < box.h * 0.38))) bad.push(`ink ${Math.round(ink[2] - ink[0])} x ${Math.round(ink[3] - ink[1])} in a ${box.w} x ${box.h} box (fill it)`);
  return bad.length ? bad.slice(0, 3).join('; ') : true;
}
// Boxes: the build-up hero box; compare-two's side box (tall: only the width must fill); a one-driver static third.
const hero = Ink.slots('hero+read', { look: 'plate' }).hero, side = Ink.slots('pair', { look: 'plate' }).a, third = { x: 110, y: 140, w: 540, h: 520 };
for (const [form, vs] of Object.entries(VARIANTS)) for (const v of vs) {
  const boxes = [['slide', hero, 'hero box'], ['column', hero, 'hero box, column'], ['slide', side, 'compare-two side', true]];
  if (Object.keys(Ink.form(form).params).length) boxes.push(['slide', third, 'one-driver third'], ['column', third, 'one-driver third, column']);
  for (const [target, box, name, tall] of boxes) check(`${form}-${v} draws cleanly (${name})`, () => drawCheck(spec(`${form}-${v}`), target, box, tall));
}

// 5. Same input, same output (twice in one kit, once in a fresh kit).
const Ink2 = kit();
for (const [form, vs] of Object.entries(VARIANTS)) for (const v of vs) {
  check(`${form}-${v} computes identically twice`, () => {
    const s = spec(`${form}-${v}`), a = JSON.stringify(res(s).fig.computed), b = JSON.stringify(res(s).fig.computed), c = JSON.stringify(Ink2.resolve(s, { comp: 'static', target: 'slide' }).fig.computed);
    return a === b && b === c ? true : 'differs';
  });
}

// 6. Form blocks: registration, wide stage, new kinds (net, grid rows/cols, framed bars, cell layer), Round 2 spacing & name ownership tests.
const solo = Ink.slots('solo', { look: 'plate' }).hero;
const wide = Ink.slots('wide', { look: 'plate' }).hero;
const blk = (blocks, extra) => ({ id: 'blk', pattern: 'build-up', form: 'blocks', data: { blocks, ...(extra || {}) } });
check('blocks is in the kit, uses wide stage, and example resolves (static/timed/identical)', () => {
  if (!Ink.forms().includes('blocks')) return 'not registered';
  if (Ink.form('blocks').stage !== 'wide') return `stage got ${Ink.form('blocks').stage}`;
  const ex = Ink.form('blocks').example, rEx = res(blk(ex.data.blocks, { scene: ex.data.scene }));
  if (!rEx.ok) return rEx.errors[0];
  const s = spec('blocks'), rS = res(s, { comp: 'static', target: 'slide' }), rT = res(s, { comp: 'timed', target: 'html' });
  if (!rS.ok || !rT.ok) return rS.errors[0] || rT.errors[0];
  const a = JSON.stringify(rS.fig.computed), b = JSON.stringify(Ink2.resolve(s, { comp: 'static', target: 'slide' }).fig.computed);
  return all([eq(rS.fig.computed.readout, null), eq(rS.fig.computed.items.length, 5), eq(a, b)]);
});
check('blocks compute: 14x14 cells peaks, digit soft blur, encoder/vector/bars nums', () => {
  const cCells = nums(spec('blocks')).geom.scene;
  if (cCells.N !== 14) return `cells N=${cCells.N}, want 14`;
  const wantPeaks = { 1: '4,4', 2: '5,9', 3: '10,6' };
  for (const [id, want] of Object.entries(wantPeaks)) {
    if (cCells.peaks[id].join(',') !== want) return `peak ${id}: got ${cCells.peaks[id]}`;
    const [pr, pc] = cCells.peaks[id];
    if (Math.abs(cCells.map[pr][pc] - 1) > 1e-12) return `map at peak ${id} != 1`;
  }
  const ae = JSON.parse(read('recipes/autoencoder.json')), cAe = nums(ae), sc = cAe.geom.scene;
  const nw = JSON.parse(read('recipes/next-word.json')), cNw = nums(nw);
  let maxSoftErr = 0;
  for (let r = 0; r < sc.N; r++) for (let c = 0; c < sc.N; c++) {
    let s8 = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) {
      const rr = r + dr, cc = c + dc;
      s8 += rr >= 0 && rr < sc.N && cc >= 0 && cc < sc.N ? sc.grey[rr][cc] : 0.04;
    }
    maxSoftErr = Math.max(maxSoftErr, Math.abs(sc.soft[r][c] - 0.85 * (0.7 * sc.grey[r][c] + 0.3 * (s8 / 8))));
  }
  return all([
    near(maxSoftErr, 0, 1e-12, 'soft'),
    eq(cAe.nums.b1_s0.value, 784), eq(cAe.nums.b1_s1.value, 256), eq(cAe.nums.b2_v2.value, 0.71),
    eq(cNw.nums.b5_b0.value, 0.71), eq(cNw.nums.b5_b0.shown, true),
    eq(cAe.nums.b1_s0.shown, true), eq(cAe.nums.b2_v2.shown, true),
  ]);
});
check('blocks schema errors, net/grid rows+cols checks, and split message (7 cols, 9 blocks)', () => {
  const ok = [{ kind: 'image', name: 'in' }, { kind: 'mask', name: 'out' }];
  const split = 'split it: one overview figure of at most 6 blocks, then one figure per part';
  const e7 = firstErr(blk(Array.from({ length: 7 }, (_, i) => ({ kind: 'layer', name: 'l' + i }))));
  const e9 = firstErr(blk([
    [{ kind: 'layer', name: 'a1' }, { kind: 'layer', name: 'a2' }, { kind: 'layer', name: 'a3' }],
    [{ kind: 'layer', name: 'b1' }, { kind: 'layer', name: 'b2' }, { kind: 'layer', name: 'b3' }],
    [{ kind: 'layer', name: 'c1' }, { kind: 'layer', name: 'c2' }, { kind: 'layer', name: 'c3' }],
  ]));
  const eKind = firstErr(blk([{ kind: 'bogus', name: 'x' }, ok[1]]));
  const eKey = firstErr(blk([{ kind: 'mask', name: 'm', extra: 1 }, ok[1]]));
  const eLong = firstErr(blk([{ kind: 'mask', name: 'abcdefghijklm' }, ok[1]]));
  const eWords3 = firstErr(blk([{ kind: 'mask', name: 'one two 3' }, ok[1]]));
  const rWords2 = res(blk([{ kind: 'mask', name: 'two words' }, ok[1]]));
  const eFork1 = firstErr(blk([[{ kind: 'layer', name: 'a' }], ok[1]]));
  const eBars = firstErr(blk([{ kind: 'bars', name: 'p', names: ['a', 'b', 'c'], values: [0.5, 0.5] }, ok[1]]));
  const eGrid = firstErr(blk([{ kind: 'grid', name: 'g', values: [[0.1, 0.2, 0.3], [0.4, 0.5]] }, ok[1]]));
  const eGridRows = firstErr(blk([{ kind: 'grid', name: 'g', values: [[0.1, 0.2], [0.3, 0.4]], rows: ['a', 'b', 'c'] }, ok[1]]));
  const eNet = firstErr(blk([{ kind: 'net', name: 'n', layers: [3] }, ok[1]]));
  const eScene = firstErr(blk(ok, { scene: { labels: [[0, 1], [1, 0]] } }));
  return all([
    e7.includes(split) ? true : `7 cols: ${e7}`,
    e9.includes(split) ? true : `9 blocks: ${e9}`,
    /data\.blocks\[0\]\.kind: expected one of/.test(eKind) ? true : eKind,
    /data\.blocks\[0\]\.extra: unknown key/.test(eKey) ? true : eKey,
    /data\.blocks\[0\]\.name: expected at most 12/.test(eLong) ? true : eLong,
    /data\.blocks\[0\]\.name: expected 1 or 2 words/.test(eWords3) ? true : eWords3,
    rWords2.ok ? true : `2 words failed: ${rWords2.errors[0]}`,
    /data\.blocks\[0\]: a fork must have 2 or 3/.test(eFork1) ? true : eFork1,
    /data\.blocks\[0\]\.values: expected 3 items/.test(eBars) ? true : eBars,
    /data\.blocks\[0\]\.values\[0\]: expected 2 numbers/.test(eGrid) ? true : eGrid,
    /data\.blocks\[0\]\.rows: expected 2 strings/.test(eGridRows) ? true : eGridRows,
    /data\.blocks\[0\]\.layers: expected at least 2/.test(eNet) ? true : eNet,
    /data\.scene\.labels: expected at least 4/.test(eScene) ? true : eScene,
  ]);
});
for (const [target, box, name] of [['slide', wide, 'wide slide'], ['html', wide, 'wide html'], ['column', wide, 'wide column'], ['slide', solo, 'solo slide']]) {
  check(`blocks example draws cleanly (${name})`, () => drawCheck(spec('blocks'), target, box));
}
function traceBlocksDraw(s, box, target = 'slide') {
  const r = res(s, { comp: 'static', target }), issues = [], ys = [];
  const ptsAll = [], xsAll = [], labels = [], vals = [], rects = [], marks = [], arrows = [], paths = [];
  let drawn = 0, tx = 0, ty = 0, sc = 1;
  const gx = (x, y) => [tx + x * sc, ty + y * sc];
  const pushPt = (x, y) => { const [X, Y] = gx(x, y); xsAll.push(X); ys.push(Y); ptsAll.push([X, Y]); };
  const S = {
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const p = [tx, ty, sc];
      tx += ((o && o.x) || 0) * sc; ty += ((o && o.y) || 0) * sc;
      sc *= (o && o.scale != null) ? o.scale : 1;
      try { fn(); } finally { [tx, ty, sc] = p; }
    },
    hero: (fn) => fn(), clip: (b, fn) => fn(), dim: (f, fn) => fn && fn(), withNums: (c, fn) => fn(),
    issue: (what, fix) => issues.push({ what, fix }),
    line: (x1, y1, x2, y2) => { drawn++; pushPt(x1, y1); pushPt(x2, y2); },
    arrow: (x1, y1, x2, y2) => { drawn++; const [ax, ay] = gx(x1, y1), [bx, by] = gx(x2, y2); arrows.push([ax, ay, bx, by]); pushPt(x1, y1); pushPt(x2, y2); },
    rect: (x, y, w, h, o) => { drawn++; const [rx, ry] = gx(x, y); rects.push({ x: rx, y: ry, w: w * sc, h: h * sc, o: o || {} }); pushPt(x, y); pushPt(x + w, y + h); },
    circle: (x, y, cr) => { drawn++; pushPt(x - cr, y - cr); pushPt(x + cr, y + cr); },
    dot: (x, y, dr) => { drawn++; pushPt(x - dr, y - dr); pushPt(x + dr, y + dr); },
    path: (p) => { drawn++; if (Array.isArray(p)) { const gp = p.map((q) => gx(q[0], q[1])); paths.push(gp); p.forEach((q) => pushPt(q[0], q[1])); } },
    poly: (p) => { drawn++; if (Array.isArray(p)) p.forEach((q) => pushPt(q[0], q[1])); },
    label: (x, y, str, o) => {
      const sz = ((o && o.size) || 44) * sc, w = (o && o.font === 'num' ? 0.56 : 0.68) * sz * String(str).length;
      const an = (o && o.anchor) || 'middle', [X, Y] = gx(x, y);
      const x0 = an === 'start' ? X : an === 'end' ? X - w : X - w / 2, y0 = Y - sz * 0.46;
      labels.push({ str, x: x0, y: y0, w, h: sz * 0.92, cx: x0 + w / 2, cy: Y, size: sz, kind: (o && o._kind) || 'label' });
      xsAll.push(x0, x0 + w); ys.push(y0, y0 + sz * 0.92); ptsAll.push([x0, y0], [x0 + w, y0 + sz * 0.92]);
    },
    tag: (x, y, str, o) => {
      const sz = ((o && o.size) || 44) * sc, w = 0.68 * sz * String(str).length + 56 * sc, h = sz * 1.15 + 24 * sc;
      const [X, Y] = gx(x, y);
      xsAll.push(X - w / 2, X + w / 2); ys.push(Y - h / 2, Y + h / 2); ptsAll.push([X - w / 2, Y - h / 2], [X + w / 2, Y + h / 2]);
    },
    math: () => {},
    val(id, x, y, o) {
      const n = r.fig.computed.nums[id], str = n ? n.value.toFixed(n.dec) : id;
      const sz = ((o && o.size) || 44) * sc, w = 0.56 * sz * str.length, an = (o && o.anchor) || 'middle';
      const [X, Y] = gx(x, y), x0 = an === 'start' ? X : an === 'end' ? X - w : X - w / 2, y0 = Y - sz * 0.46;
      vals.push({ id, str, value: n ? n.value : null, x: x0, y: y0, w, h: sz * 0.92, cx: x0 + w / 2, cy: Y, size: sz });
      xsAll.push(x0, x0 + w); ys.push(y0, y0 + sz * 0.92); ptsAll.push([x0, y0], [x0 + w, y0 + sz * 0.92]);
    },
    rnd: (k) => Ink.hash01(k, r.fig.ctx.seed),
  };
  r.fig.form.draw(S, box, r.fig, { data: r.fig.data, params: r.fig.params, variant: r.fig.variant, computed: r.fig.computed, reveal: 1, focus: null, liveP: 1, t: 0, live: false, role: null, mark: (i, x, y) => marks.push({ i, x, y }) });
  return { r, issues, ys, xsAll, ptsAll, labels, vals, rects, marks, arrows, paths, drawn };
}
function measureSpecGeom(s, box, target = 'slide') {
  const tr = traceBlocksDraw(s, box, target);
  const { r, labels, marks, arrows, paths } = tr;
  const mf = r.fig.ctx.minFont, BR = Math.max(40, mf) * 0.72 + 2;
  const c = r.fig.computed, { cols, blocks } = c.geom;
  const itemBoxes = [];
  for (let bi = 0; bi < blocks.length; bi++) {
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, lx0 = Infinity, ly0 = Infinity, lx1 = -Infinity, ly1 = -Infinity;
    let tx = 0, ty = 0, sc = 1;
    const addB = (x, y) => { const X = tx + x * sc, Y = ty + y * sc; bx0 = Math.min(bx0, X); by0 = Math.min(by0, Y); bx1 = Math.max(bx1, X); by1 = Math.max(by1, Y); };
    let nameBox = null;
    const itemVals = [], itemRects = [], itemCellLabels = [], itemFills = [], itemFillPolys = [], itemStrokes = [], itemCircles = [];
    const addFill = (fx, fy, fw, fh, o) => {
      if (!(fw > 0 && fh > 0)) return;
      const ox = o && o.off === false ? 0 : (o && o.offX != null ? o.offX : 8);
      const oy = o && o.off === false ? 0 : (o && o.offY != null ? o.offY : 8);
      itemFills.push({ x: fx + Math.min(0, ox), y: fy + Math.min(0, oy), w: fw + Math.abs(ox), h: fh + Math.abs(oy) });
    };
    const strokeHalf = (o) => {
      const w = o && o.w;
      if (w === 0) return 0;
      const px = (w == null || w === 'mark') ? 6 : w === 'guide' ? 3 : w === 'hero' ? 9 : Number(w);
      return (px * sc) * 0.5;
    };
    const pushSeg = (x0, y0, x1, y1, hw) => itemStrokes.push({ x0: tx + x0 * sc, y0: ty + y0 * sc, x1: tx + x1 * sc, y1: ty + y1 * sc, hw });
    const pushPolySegs = (pts, closed, hw) => {
      for (let i = 1; i < pts.length; i++) pushSeg(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], hw);
      if (closed && pts.length >= 2) pushSeg(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1], hw);
    };
    const S1 = {
      g(o, fn) {
        if (typeof o === 'function') { fn = o; o = {}; }
        const p = [tx, ty, sc]; tx += ((o && o.x) || 0) * sc; ty += ((o && o.y) || 0) * sc; sc *= (o && o.scale != null) ? o.scale : 1;
        try { fn(); } finally { [tx, ty, sc] = p; }
      },
      hero: (fn) => fn(), clip: (b, fn) => fn(), dim: (f, fn) => fn && fn(), withNums: (cc, fn) => fn(),
      issue: () => {},
      line: (x1, y1, x2, y2, o) => {
        const hw = strokeHalf(o);
        if (hw > 0) pushSeg(x1, y1, x2, y2, hw);
      },
      arrow: (x1, y1, x2, y2, o) => {
        const hw = strokeHalf(o);
        if (hw > 0) pushSeg(x1, y1, x2, y2, hw);
      },
      rect: (x, y, w, h, o) => {
        addB(x, y); addB(x + w, y + h);
        const rx = tx + x * sc, ry = ty + y * sc, rw = w * sc, rh = h * sc;
        itemRects.push({ x: rx, y: ry, w: rw, h: rh, o: o || {} });
        if (o && o.fill) addFill(rx, ry, rw, rh, o);
        const hw = strokeHalf(o);
        if (hw > 0) pushPolySegs([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, hw);
      },
      circle: (x, y, cr, o) => {
        addB(x - cr, y - cr); addB(x + cr, y + cr);
        const cx = tx + x * sc, cy = ty + y * sc, sr = cr * sc, hw = strokeHalf(o);
        if (hw > 0) itemCircles.push({ cx, cy, r: sr + hw });
        if (o && o.fill) {
          const ox = o.off === false ? 0 : (o.offX != null ? o.offX : 8);
          const oy = o.off === false ? 0 : (o.offY != null ? o.offY : 8);
          itemCircles.push({ cx: cx + ox, cy: cy + oy, r: sr });
        }
      },
      dot: (x, y, dr, o) => {
        addB(x - dr, y - dr); addB(x + dr, y + dr);
        const cx = tx + x * sc, cy = ty + y * sc, sr = dr * sc;
        const ox = o && o.off === false ? 0 : (o && o.offX != null ? o.offX : 8);
        const oy = o && o.off === false ? 0 : (o && o.offY != null ? o.offY : 8);
        if (!(o && o.fill === false)) itemCircles.push({ cx: cx + ox, cy: cy + oy, r: sr });
        const hw = o && o.w ? strokeHalf(o) : 0;
        if (hw > 0) itemCircles.push({ cx, cy, r: sr + hw });
      },
      path: (p, o) => {
        if (!Array.isArray(p) || !p.length) return;
        let px0 = Infinity, py0 = Infinity, px1 = -Infinity, py1 = -Infinity;
        p.forEach((q) => { addB(q[0], q[1]); px0 = Math.min(px0, q[0]); py0 = Math.min(py0, q[1]); px1 = Math.max(px1, q[0]); py1 = Math.max(py1, q[1]); });
        const hw = strokeHalf(o);
        if (hw > 0) pushPolySegs(p, Boolean(o && o.closed), hw);
        if (o && o.fill) addFill(tx + px0 * sc, ty + py0 * sc, (px1 - px0) * sc, (py1 - py0) * sc, o);
      },
      poly: (p, o) => {
        if (!Array.isArray(p) || !p.length) return;
        p.forEach((q) => addB(q[0], q[1]));
        if (o && o.fill) {
          const ox = o.off === false ? 0 : (o.offX != null ? o.offX : 8);
          const oy = o.off === false ? 0 : (o.offY != null ? o.offY : 8);
          itemFillPolys.push(p.map((q) => [tx + q[0] * sc + ox, ty + q[1] * sc + oy]));
        }
        const hw = strokeHalf(o);
        if (hw > 0) pushPolySegs(p, true, hw);
      },
      label: (x, y, str, o) => {
        const sz = ((o && o.size) || 44) * sc, w = (o && o.font === 'num' ? 0.56 : 0.68) * sz * String(str).length, an = (o && o.anchor) || 'middle';
        const X = tx + x * sc, Y = ty + y * sc, x0 = an === 'start' ? X : an === 'end' ? X - w : X - w / 2, y0 = Y - sz * 0.46, h = sz * 0.92;
        if (o && o._kind === 'cell') { itemCellLabels.push({ str, x: x0, y: y0, w, h, cx: x0 + w / 2, cy: Y, size: sz }); return; }
        if (str === blocks[bi].name) nameBox = { str, x: x0, y: y0, w, h, cx: x0 + w / 2, cy: Y, size: sz };
        else { addB(x0 - tx, y0 - ty); addB(x0 + w - tx, y0 + h - ty); }
      },
      tag: (x, y, str, o) => {
        const sz = ((o && o.size) || 44) * sc, w = 0.68 * sz * String(str).length + 60 * sc, h = sz * 1.15 + 24 * sc;
        addB(x - w / 2, y - h / 2); addB(x + w / 2, y + h / 2);
        addFill(tx + (x - w / 2) * sc, ty + (y - h / 2) * sc, w * sc, h * sc);
      },
      math: () => {},
      val: (id, x, y, o) => {
        const n = c.nums[id], str = n ? n.value.toFixed(n.dec) : id, sz = ((o && o.size) || 44) * sc, w = 0.56 * sz * str.length, an = (o && o.anchor) || 'middle';
        const X = tx + x * sc, Y = ty + y * sc, x0 = an === 'start' ? X : an === 'end' ? X - w : X - w / 2, y0 = Y - sz * 0.46, h = sz * 0.92;
        lx0 = Math.min(lx0, x0); lx1 = Math.max(lx1, x0 + w); ly0 = Math.min(ly0, y0); ly1 = Math.max(ly1, y0 + h);
        itemVals.push({ id, str, x: x0, y: y0, w, h, cx: x0 + w / 2, cy: Y, size: sz });
      },
      rnd: (k) => Ink.hash01(k, r.fig.ctx.seed),
    };
    let skipCount = 0;
    const drawAt = (rev, collecting) => {
      let seen = 0;
      const alive = (a) => { const st = a[a.length - 1]; return !(st && typeof st === 'object' && !Array.isArray(st) && ((st.draw != null && st.draw <= 0.002) || (st.a != null && st.a <= 0.002))); };
      const wrap = (fn) => (...a) => { if (!alive(a)) return; seen++; if (collecting && seen > skipCount) fn(...a); };
      const Swrap = {
        g(o, fn) {
          if (typeof o === 'function') { fn = o; o = {}; }
          const p = [tx, ty, sc]; tx += ((o && o.x) || 0) * sc; ty += ((o && o.y) || 0) * sc; sc *= (o && o.scale != null) ? o.scale : 1;
          try { fn(); } finally { [tx, ty, sc] = p; }
        },
        hero: (fn) => fn(), clip: (b, fn) => fn(), dim: (f, fn) => fn && fn(), withNums: (cc, fn) => fn(),
        issue: () => {}, line: wrap(S1.line), arrow: wrap(S1.arrow), rect: wrap(S1.rect), circle: wrap(S1.circle), dot: wrap(S1.dot),
        path: wrap(S1.path), poly: wrap(S1.poly), label: wrap(S1.label), tag: wrap(S1.tag), math: () => {}, val: wrap(S1.val), rnd: S1.rnd,
      };
      r.fig.form.draw(Swrap, box, r.fig, { data: r.fig.data, params: r.fig.params, variant: r.fig.variant, computed: c, reveal: rev, focus: null, liveP: 1, t: 0, live: false, role: null, mark: null });
      return seen;
    };
    const prefixN = drawAt(bi === 0 ? 0 : (bi + 0.02) / blocks.length, false);
    skipCount = prefixN;
    drawAt((bi + 1) / blocks.length, true);
    const body = { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 };
    const topOverY = Number.isFinite(ly0) ? Math.min(by0, ly0) : by0;
    const topFull = Math.min(topOverY, nameBox ? nameBox.y : topOverY);
    const botFull = Math.max(by1, ...itemVals.map((v) => v.y + v.h));
    const full = {
      x: Math.min(body.x, nameBox ? nameBox.x : body.x),
      y: topFull,
      w: Math.max(body.x + body.w, nameBox ? nameBox.x + nameBox.w : body.x + body.w) - Math.min(body.x, nameBox ? nameBox.x : body.x),
      h: botFull - topFull,
    };
    itemBoxes.push({ bi, kind: blocks[bi].kind, body, full, topY: topOverY, nameBox, vals: itemVals, rects: itemRects, cellLabels: itemCellLabels, fills: itemFills, fillPolys: itemFillPolys, strokes: itemStrokes, circles: itemCircles });
  }
  return { ...tr, cols, blocks, itemBoxes, BR };
}
check('blocks Round 2/3 layout geometry: wide spans, gaps, fork slope/clearances, 2 rows, inside box, name ownership', () => {
  const ae = JSON.parse(read('recipes/autoencoder.json'));
  const ins = JSON.parse(read('recipes/instanseg.json'));
  const nw = JSON.parse(read('recipes/next-word.json'));
  const bx = spec('blocks');

  for (const [nm, sp] of [['blocks', bx], ['autoencoder', ae], ['instanseg', ins], ['next-word', nw]]) {
    const g = measureSpecGeom(sp, wide);
    if (g.issues.length) return `${nm} issue: ${JSON.stringify(g.issues)}`;
    for (const [px, py] of g.ptsAll) {
      if (px < wide.x + 11 || px > wide.x + wide.w - 11 || py < wide.y + 11 || py > wide.y + wide.h - 11) {
        return `${nm} point (${Math.round(px)},${Math.round(py)}) violates 12px inner margin of wide`;
      }
    }
    for (const m of g.marks) {
      if (m.x - g.BR < wide.x + 11 || m.x + g.BR > wide.x + wide.w - 11 || m.y - g.BR < wide.y + 11 || m.y + g.BR > wide.y + wide.h - 11) {
        return `${nm} mark ${m.i} (${Math.round(m.x)},${Math.round(m.y)}) BR=${Math.round(g.BR)} violates 12px inner margin`;
      }
      for (const lb of g.labels) {
        if (lb.kind === 'cell') continue;
        const dx = Math.max(0, lb.x - m.x, m.x - (lb.x + lb.w)), dy = Math.max(0, lb.y - m.y, m.y - (lb.y + lb.h));
        const edgeDist = Math.hypot(dx, dy) - g.BR;
        if (edgeDist < 0.3 * lb.size - 1) return `${nm} mark ${m.i} too close to label "${lb.str}" (${edgeDist.toFixed(1)} < ${(0.3 * lb.size).toFixed(1)})`;
      }
      for (const it of g.itemBoxes) {
        if (it.bi === m.i) continue;
        const b = it.body;
        const dx = Math.max(0, b.x - m.x, m.x - (b.x + b.w)), dy = Math.max(0, b.y - m.y, m.y - (b.y + b.h));
        const edgeDist = Math.hypot(dx, dy) - g.BR;
        const L0 = g.labels[0]?.size || 40;
        if (edgeDist < 0.3 * L0 - 1) return `${nm} mark ${m.i} too close to block ${it.bi} (${edgeDist.toFixed(1)} < ${(0.3 * L0).toFixed(1)})`;
      }
    }
    const minX = Math.min(...g.xsAll), maxX = Math.max(...g.xsAll), minY = Math.min(...g.ys), maxY = Math.max(...g.ys);
    if (maxX - minX < 0.80 * wide.w && maxY - minY < 0.80 * wide.h) {
      return `${nm} span ${(maxX - minX).toFixed(0)}x${(maxY - minY).toFixed(0)} < 80% of wide`;
    }
    for (const it of g.itemBoxes) {
      if (!it.nameBox) continue;
      const nb = it.nameBox, b = it.body;
      if (nb.cx < b.x - 1 || nb.cx > b.x + b.w + 1) return `${nm} label "${nb.str}" cx=${nb.cx.toFixed(1)} outside block [${b.x.toFixed(1)},${(b.x + b.w).toFixed(1)}]`;
      const gapY = it.topY - (nb.y + nb.h);
      if (gapY < -2 || gapY > 2.2 * nb.size) return `${nm} label "${nb.str}" vertical gap ${gapY.toFixed(1)} out of range`;
    }
  }

  // The single-row geometry, on the row forced (5 blocks wrap to two rows by themselves now).
  const gAe = measureSpecGeom({ ...ae, data: { ...ae.data, arrange: 'row' } }, wide);
  const T_ae = gAe.itemBoxes[0].body.w;
  if (T_ae < 224.5) return `autoencoder T=${T_ae.toFixed(1)} < 225`;
  for (let i = 1; i < gAe.itemBoxes.length; i++) {
    const gap = gAe.itemBoxes[i].body.x - (gAe.itemBoxes[i - 1].body.x + gAe.itemBoxes[i - 1].body.w);
    if (gap < 0.6 * T_ae - 1) return `autoencoder gap ${i} = ${gap.toFixed(1)} < 0.6*T (${(0.6 * T_ae).toFixed(1)})`;
  }
  for (const [x1, y1, x2, y2] of gAe.arrows) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.4 * T_ae - 1) return `autoencoder arrow len=${len.toFixed(1)} < 0.4*T`;
  }

  const gIn = measureSpecGeom(ins, wide);
  const T_in = gIn.itemBoxes[0].body.w;
  const unetGap = gIn.itemBoxes[2].body.x - (gIn.itemBoxes[1].body.x + gIn.itemBoxes[1].body.w);
  const mlpGap = gIn.itemBoxes[4].body.x - (gIn.itemBoxes[2].body.x + gIn.itemBoxes[2].body.w);
  if (unetGap < 0.85 * T_in - 1 || mlpGap < 0.85 * T_in - 1) return `instanseg fork gaps (${unetGap.toFixed(1)}, ${mlpGap.toFixed(1)}) < 0.85*T (${(0.85 * T_in).toFixed(1)})`;
  for (const [x1, y1, x2, y2] of gIn.arrows) {
    if (Math.abs(y2 - y1) > 2 && Math.abs(y2 - y1) > Math.abs(x2 - x1) + 1) return `instanseg fork arrow steeper than 45 deg: dx=${(x2 - x1).toFixed(1)}, dy=${(y2 - y1).toFixed(1)}`;
  }
  const seeds = gIn.itemBoxes[2], embed = gIn.itemBoxes[3];
  const forkNameGap = embed.nameBox.y - (seeds.body.y + seeds.body.h);
  if (forkNameGap < 0.9 * embed.nameBox.size - 1) return `instanseg fork clearance ${forkNameGap.toFixed(1)} < 0.9*L (${(0.9 * embed.nameBox.size).toFixed(1)})`;

  const gNw = measureSpecGeom(nw, wide);
  const b0 = gNw.itemBoxes[0], b1 = gNw.itemBoxes[1], b2 = gNw.itemBoxes[2], b3 = gNw.itemBoxes[3], b5 = gNw.itemBoxes[5];
  const row1Low = Math.max(b0.full.y + b0.full.h, b1.full.y + b1.full.h, b2.full.y + b2.full.h);
  const row2HighName = Math.min(b3.nameBox.y, gNw.itemBoxes[4].nameBox.y, b5.nameBox.y);
  const rGap = row2HighName - row1Low;
  if (rGap < 1.2 * b5.nameBox.size - 1) return `next-word row gap ${rGap.toFixed(1)} < 1.2*L (${(1.2 * b5.nameBox.size).toFixed(1)})`;
  const turnPath = gNw.paths.find((p) => Array.isArray(p) && p.length >= 6);
  const turnX = turnPath ? Math.max(...turnPath.map((q) => q[0])) : 0;
  if (turnX - Math.max(b2.body.x + b2.body.w, b3.body.x + b3.body.w) < 0.5 * 200 - 2) return `next-word turn arrow clearance ${(turnX - (b2.body.x + b2.body.w)).toFixed(1)} too small`;
  return true;
});
check('blocks wrap: 5 blocks that keep their size take two rows; the right-to-left row reads from its right end', () => {
  const ae = JSON.parse(read('recipes/autoencoder.json'));
  const g = measureSpecGeom(ae, wide), gRow = measureSpecGeom({ ...ae, data: { ...ae.data, arrange: 'row' } }, wide);
  if (g.issues.length) return `issue: ${JSON.stringify(g.issues)}`;
  const ny = g.itemBoxes.map((b) => b.nameBox.cy);
  const top = [0, 1, 2].map((i) => ny[i]), bot = [3, 4].map((i) => ny[i]);
  if (Math.max(...top) - Math.min(...top) > 0.5 || Math.max(...bot) - Math.min(...bot) > 0.5) return `names not level per row: ${ny.map((v) => v.toFixed(1))}`;
  if (bot[0] - top[0] < g.itemBoxes[0].body.h) return `not two rows: name lines ${top[0].toFixed(0)} and ${bot[0].toFixed(0)}`;
  const T2 = g.itemBoxes[0].body.w, T1 = gRow.itemBoxes[0].body.w;
  if (T2 < 0.95 * T1 - 1) return `two rows shrank the blocks: ${T2.toFixed(0)} < 0.95 * ${T1.toFixed(0)}`;
  const cx = (i) => g.itemBoxes[i].body.x + g.itemBoxes[i].body.w / 2;
  if (!(cx(4) < cx(3))) return 'bottom row does not run right to left';
  const val = (bi, s) => g.itemBoxes[bi].vals.find((v) => v.str === s);
  const enc = [val(1, '784'), val(1, '256')], dec = [val(3, '256'), val(3, '784')];
  if (enc.some((v) => !v) || dec.some((v) => !v)) return 'encoder or decoder sizes missing';
  if (!(enc[0].cx < enc[1].cx)) return 'encoder (left to right) must show 784 then 256';
  if (!(dec[0].cx > dec[1].cx)) return 'decoder (right to left) must show 256 at its right end, where the arrow comes in';
  return true;
});
check('blocks sizes below & ordered no-badge: encoder/decoder sizes & layer size below picture, no marks on ordered blocks', () => {
  const rectDist = (a, b) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));
  const segRectDist = (r, x0, y0, x1, y1) => {
    let best = Infinity;
    for (let k = 0; k <= 16; k++) {
      const px = x0 + ((x1 - x0) * k) / 16, py = y0 + ((y1 - y0) * k) / 16;
      const dx = Math.max(0, r.x - px, px - (r.x + r.w)), dy = Math.max(0, r.y - py, py - (r.y + r.h));
      best = Math.min(best, Math.hypot(dx, dy));
    }
    return best;
  };
  const ae = JSON.parse(read('recipes/autoencoder.json'));
  const ins = JSON.parse(read('recipes/instanseg.json'));
  const nw = JSON.parse(read('recipes/next-word.json'));

  const gAe = measureSpecGeom({ ...ae, data: { ...ae.data, arrange: 'row' } }, wide);
  if (gAe.marks.length !== 0) return `ordered autoencoder emitted ${gAe.marks.length} marks`;
  const aeYs = gAe.itemBoxes.map((b) => b.nameBox.cy);
  if (Math.max(...aeYs) - Math.min(...aeYs) > 0.5) return `autoencoder names staggered: ${aeYs.map((v) => v.toFixed(1))}`;
  for (const bi of [1, 3]) {
    const it = gAe.itemBoxes[bi];
    const vy = it.vals.map((v) => v.cy);
    if (Math.max(...vy) - Math.min(...vy) > 0.5) return `autoencoder block ${bi} sizes not level: ${vy}`;
    if (it.vals.length !== 2) return `autoencoder block ${bi} expected 2 sizes, got ${it.vals.length}`;
    const bodyMidX = it.body.x + it.body.w / 2, bodyBot = it.body.y + it.body.h;
    it.vals.forEach((v, j) => {
      if (v.y <= bodyBot) throw new Error(`autoencoder block ${bi} size ${j} top=${v.y.toFixed(1)} not below bottom=${bodyBot.toFixed(1)}`);
      const gapBelow = v.y - bodyBot;
      if (gapBelow < 10) throw new Error(`autoencoder block ${bi} size ${j} too close below trapezoid (${gapBelow.toFixed(1)})`);
      if (j === 0 && !(v.cx >= it.body.x && v.cx <= bodyMidX)) throw new Error(`autoencoder block ${bi} first size cx=${v.cx.toFixed(1)} not in left half`);
      if (j === 1 && !(v.cx >= bodyMidX && v.cx <= it.body.x + it.body.w)) throw new Error(`autoencoder block ${bi} second size cx=${v.cx.toFixed(1)} not in right half`);
      for (const oth of gAe.itemBoxes) {
        if (oth.bi === bi) continue;
        const dOther = rectDist(v, oth.full);
        if (dOther <= gapBelow + 4) throw new Error(`autoencoder block ${bi} size ${j} nearer neighbour ${oth.bi} (${dOther.toFixed(1)} vs ${gapBelow.toFixed(1)})`);
      }
      for (const [x1, y1, x2, y2] of gAe.arrows) {
        const dArr = segRectDist(v, x1, y1, x2, y2);
        if (dArr <= gapBelow + 4) throw new Error(`autoencoder block ${bi} size ${j} hits/near arrow (${dArr.toFixed(1)})`);
      }
    });
  }

  const gIn = measureSpecGeom(ins, wide);
  if (gIn.marks.length !== 0) return `ordered instanseg emitted ${gIn.marks.length} marks`;
  const inYs = [0, 1, 4, 5].map((i) => gIn.itemBoxes[i].nameBox.cy);
  if (Math.max(...inYs) - Math.min(...inYs) > 0.5) return `instanseg row names staggered: ${inYs.map((v) => v.toFixed(1))}`;

  const gNw = measureSpecGeom(nw, wide);
  if (gNw.marks.length !== 0) return `ordered next-word emitted ${gNw.marks.length} marks`;
  for (const bi of [1, 4]) {
    const it = gNw.itemBoxes[bi];
    const sz = it.vals[0];
    if (!sz) return `next-word layer ${bi} missing size value`;
    const bodyBot = it.body.y + it.body.h, bodyCx = it.body.x + it.body.w / 2;
    if (sz.y <= bodyBot) return `next-word layer ${bi} size top=${sz.y.toFixed(1)} not below bottom=${bodyBot.toFixed(1)}`;
    const gapBelow = sz.y - bodyBot;
    if (Math.abs(sz.cx - bodyCx) > 1.5) return `next-word layer ${bi} size cx=${sz.cx.toFixed(1)} not centred on ${bodyCx.toFixed(1)}`;
    for (const oth of gNw.itemBoxes) {
      if (oth.bi === bi) continue;
      const dOther = rectDist(sz, oth.full);
      if (dOther <= gapBelow + 4) return `next-word layer ${bi} size nearer neighbour ${oth.bi} (${dOther.toFixed(1)} vs ${gapBelow.toFixed(1)})`;
    }
    for (const [x1, y1, x2, y2] of gNw.arrows) {
      const dArr = segRectDist(sz, x1, y1, x2, y2);
      if (dArr <= gapBelow + 4) return `next-word layer ${bi} size near arrow (${dArr.toFixed(1)})`;
    }
  }
  const nwR1 = [0, 1, 2].map((i) => gNw.itemBoxes[i].nameBox.cy);
  const nwR2 = [3, 4, 5].map((i) => gNw.itemBoxes[i].nameBox.cy);
  if (Math.max(...nwR1) - Math.min(...nwR1) > 0.5) return `next-word row1 names staggered: ${nwR1}`;
  if (Math.max(...nwR2) - Math.min(...nwR2) > 0.5) return `next-word row2 names staggered: ${nwR2}`;
  const cxOf = (b) => b.body.x + b.body.w / 2;
  const r1cx = [0, 1, 2].map((i) => cxOf(gNw.itemBoxes[i]));
  const r2cx = [5, 4, 3].map((i) => cxOf(gNw.itemBoxes[i]));
  for (let j = 0; j < 3; j++) {
    if (Math.abs(r1cx[j] - r2cx[j]) > 1) return `next-word col ${j} misaligned: row1=${r1cx[j].toFixed(1)} vs row2=${r2cx[j].toFixed(1)}`;
  }
  if (Math.abs((r1cx[1] - r1cx[0]) - (r1cx[2] - r1cx[1])) > 1) return `next-word pitch unequal: ${r1cx.map((v) => v.toFixed(1))}`;

  const barsIt = gNw.itemBoxes[5];
  const barTrack = barsIt.rects.filter((r) => r.w > 40 && r.h < 60 && r.o.w === 0)[0];
  const filledBars = barsIt.rects.filter((r) => r.w > 20 && r.h < 60 && r.o.w !== 0);
  if (!barTrack || barTrack.w < 0.45 * barsIt.body.w - 1) return `bars track too narrow: ${barTrack && barTrack.w.toFixed(1)} vs 0.45*${barsIt.body.w.toFixed(1)}`;
  for (let j = 0; j < filledBars.length; j++) {
    const gapToVal = barsIt.vals[j].x - (barTrack.x + barTrack.w);
    if (gapToVal < 0.4 * barsIt.vals[j].size - 1) return `bars val ${j} gap=${gapToVal.toFixed(1)} < 0.4*bs`;
  }
  if (barsIt.vals.some((v) => v.size < 37)) return 'bars font below 37';

  const T_nw = gNw.itemBoxes[1].body.h / 0.80;
  if (gNw.itemBoxes[1].body.w < 0.28 * T_nw - 1) return `layer too thin: ${gNw.itemBoxes[1].body.w.toFixed(1)} < 0.28*${T_nw.toFixed(1)}`;

  const gridIt = gNw.itemBoxes[2];
  const colHdrs = gridIt.cellLabels.slice(0, 3);
  for (let i = 1; i < colHdrs.length; i++) {
    const gap = colHdrs[i].x - (colHdrs[i - 1].x + colHdrs[i - 1].w);
    if (gap < colHdrs[i].size - 1) return `grid header gap ${gap.toFixed(1)} < font size ${colHdrs[i].size}`;
  }
  return true;
});
check('blocks Part B: registered tiles validate, lay out, draw (law + dna subject), and unknown fields fail clearly', () => {
  if (Ink.form('blocks').tiles !== true) return 'blocks.tiles must be true';
  const law = JSON.parse(read('recipes/law.json'));
  const rLaw = res(law, { comp: 'static', target: 'slide' });
  if (!rLaw.ok) return rLaw.errors[0];
  const numsL = rLaw.fig.computed.nums;
  if (numsL.b1_t_total?.value !== 12 || numsL.b2_t_total?.value !== 10) return 'law tally nums missing: ' + JSON.stringify(numsL);
  const dcS = drawCheck(law, 'slide', wide);
  if (dcS !== true) return 'law slide drawCheck: ' + dcS;
  const dcH = drawCheck(law, 'html', wide);
  if (dcH !== true) return 'law html drawCheck: ' + dcH;

  const bioSpec = blk([
    { kind: 'helix', name: 'DNA' },
    { kind: 'strand', name: 'mRNA' },
    { kind: 'chain', name: 'protein' },
  ], { subject: { dna: 'ATGGCCTGG' } });
  const rBio = res(bioSpec, { comp: 'static', target: 'slide' });
  if (!rBio.ok) return rBio.errors[0];
  if (rBio.fig.computed.geom.subject?.dna !== 'ATGGCCTGG') return 'subject dna not passed';
  const trBio = traceBlocksDraw(bioSpec, wide);
  if (trBio.issues.length || trBio.drawn < 10) return 'bio draw failed: ' + JSON.stringify(trBio.issues);

  const eBogus = firstErr(blk([{ kind: 'tally', name: 'votes', total: 10, bogus: 1 }, { kind: 'doc', name: 'bill', lines: 5 }]));
  if (!/data\.blocks\[0\]\.bogus: unknown key; allowed:/.test(eBogus)) return 'unknown tile field: ' + eBogus;
  const eForkHub = firstErr(blk([{ kind: 'doc', name: 'bill', lines: 5 }, [{ kind: 'tally', name: 'a', total: 4 }, { kind: 'tally', name: 'b', total: 4 }]], { arrange: 'hub' }));
  if (!/a hub cannot contain a fork/.test(eForkHub)) return 'hub fork: ' + eForkHub;
  return true;
});
check('blocks Part C: mirror-column hub solves with equal left/right distance, 0.6 T gap, 0.5..1.6 T arrows', () => {
  const CX = wide.x + wide.w / 2, CY = wide.y + wide.h / 2;
  const rectDist = (a, b) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));
  const mkHub = (n, kind, flow) => blk([
    { kind: 'image', name: 'center' },
    ...Array.from({ length: n - 1 }, (_, i) => (kind === 'line'
      ? { kind: 'line', name: 'part' + (i + 1), min: 0, max: 10, marks: [3, 7] }
      : { kind: 'image', name: 'part' + (i + 1) })),
  ], { scene: 'cells', arrange: 'hub', ...(flow ? { flow } : {}) });

  for (const [n, kind] of [[3, 'image'], [4, 'image'], [5, 'image'], [6, 'line']]) {
    for (const flow of [undefined, 'in']) {
      if (flow && n !== 4) continue;
      const g = measureSpecGeom(mkHub(n, kind, flow), wide);
      if (g.issues.length) return `hub(${n},${kind}) issues: ${JSON.stringify(g.issues)}`;
      const outer = g.itemBoxes[1];
      const T_hub = kind === 'line' ? (g.itemBoxes[0].body.w / 1.3) : outer.body.w;
      if (T_hub < 170) return `hub(${n},${kind}) T=${T_hub.toFixed(1)} < 170`;
      const M = n - 1, nL = Math.ceil(M / 2);
      const cxOf = (b) => b.body.x + b.body.w / 2;
      const cyOf = (b) => b.body.y + b.body.h / 2;
      const leftCxs = Array.from({ length: nL }, (_, j) => cxOf(g.itemBoxes[1 + j]));
      const rightCxs = Array.from({ length: M - nL }, (_, j) => cxOf(g.itemBoxes[1 + nL + j]));
      const dL = CX - leftCxs[0], dR = rightCxs[0] - CX;
      if (Math.abs(dL - dR) > 1) return `hub(${n}) mirror mismatch: dL=${dL.toFixed(1)} vs dR=${dR.toFixed(1)}`;
      for (const x of leftCxs) if (Math.abs((CX - x) - dL) > 1) return `hub(${n}) left column misaligned`;
      for (const x of rightCxs) if (Math.abs((x - CX) - dR) > 1) return `hub(${n}) right column misaligned`;
      if (M - nL === 1 && Math.abs(cyOf(g.itemBoxes[1 + nL]) - CY) > 1) return `hub(${n}) single right block not at CY`;
      for (let i = 0; i < g.itemBoxes.length; i++) {
        for (let j = i + 1; j < g.itemBoxes.length; j++) {
          const d = rectDist(g.itemBoxes[i].full, g.itemBoxes[j].full);
          if (d < 0.6 * T_hub - 2) return `hub(${n}) boxes (${i},${j}) dist=${d.toFixed(1)} < 0.6*T (${(0.6 * T_hub).toFixed(1)})`;
        }
      }
      for (const [x1, y1, x2, y2] of g.arrows) {
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 0.5 * T_hub - 2 || len > 1.6 * T_hub + 2) return `hub(${n}) arrow len=${len.toFixed(1)} not in [0.5,1.6]*${T_hub.toFixed(1)}`;
      }
    }
  }

  // 6 full-height 1.0T blocks (3+2) exceeds 796 px inner height at T >= 170 px and cleanly raises issue.
  const r6Sq = traceBlocksDraw(mkHub(6, 'image'), wide);
  if (!r6Sq.issues.some((q) => /too many blocks/.test(q.what))) return 'expected issue for 6 1.0T blocks in hub';

  const law = JSON.parse(read('recipes/law.json'));
  const gLaw = measureSpecGeom(law, wide);
  if (gLaw.issues.length) return `law issues: ${JSON.stringify(gLaw.issues)}`;
  if (gLaw.itemBoxes[0].body.w < 0.78 * 0.85 * 1.3 * 170) return `law centre doc width=${gLaw.itemBoxes[0].body.w.toFixed(1)} too small`;
  const cxLaw = (i) => gLaw.itemBoxes[i].body.x + gLaw.itemBoxes[i].body.w / 2;
  const dLawL = CX - cxLaw(1), dLawR = cxLaw(3) - CX;
  if (Math.abs(dLawL - dLawR) > 1 || Math.abs(cxLaw(1) - cxLaw(2)) > 1) return `law mirror/col off: cx=${[1, 2, 3].map((i) => cxLaw(i).toFixed(1))}`;
  for (let i = 0; i < gLaw.itemBoxes.length; i++) {
    for (let j = i + 1; j < gLaw.itemBoxes.length; j++) {
      const d = rectDist(gLaw.itemBoxes[i].full, gLaw.itemBoxes[j].full);
      if (d < 0.6 * 170 - 2) return `law boxes (${i},${j}) dist=${d.toFixed(1)} < 0.6*170`;
    }
  }
  for (const [x1, y1, x2, y2] of gLaw.arrows) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.5 * 170 - 2) return `law arrow len=${len.toFixed(1)} < 0.5*170`;
  }
  return true;
});
check('blocks Part 0: every non-framed kind badge sits outside its ink box and intersects no drawn stroke or fill (>= 8 px air)', () => {
  const FRAMED = new Set(['image', 'map', 'field', 'mask', 'grid', 'doc']);
  const rectDist = (a, b) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));
  const ptRectDist = (px, py, b) => Math.hypot(Math.max(0, b.x - px, px - (b.x + b.w)), Math.max(0, b.y - py, py - (b.y + b.h)));
  const ptSegDist = (px, py, x0, y0, x1, y1) => {
    const dx = x1 - x0, dy = y1 - y0, d2 = dx * dx + dy * dy;
    const u = d2 > 1e-9 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / d2)) : 0;
    return Math.hypot(px - (x0 + u * dx), py - (y0 + u * dy));
  };
  const specs = [
    ['blocks', JSON.parse(read('examples/blocks.json'))],
    ['law', JSON.parse(read('recipes/law.json'))],
    ['instanseg', JSON.parse(read('recipes/instanseg.json'))],
    ['next-word', JSON.parse(read('recipes/next-word.json'))],
    ['autoencoder', JSON.parse(read('recipes/autoencoder.json'))],
    ['op+tokens+bars', blk([
      { kind: 'tokens', name: 'tok', names: ['the', 'cat'] },
      { kind: 'op', name: 'sum', text: '+' },
      { kind: 'bars', name: 'prob', names: ['a', 'b'], values: [0.8, 0.2] },
    ])],
    ['table+curve+line', blk([
      { kind: 'table', name: 'tbl', cols: ['a', 'b'], rows: [['x', 1], ['y', 2]], lit: 0 },
      { kind: 'curve', name: 'crv', y: [1, 2, 3, 2, 4], mark: 2 },
      { kind: 'line', name: 'rng', min: 0, max: 10, marks: [3, 7] },
    ])],
    ['vessel+graph+cell', blk([
      { kind: 'vessel', name: 'vsl', level: 0.7, count: 4 },
      { kind: 'graph', name: 'grp', nodes: [{}, {}, {}], edges: [[0, 1], [1, 2]], lit: [1] },
      { kind: 'cell', name: 'phase', phase: 'G1' },
    ])],
    ['bio-tiles', blk([
      { kind: 'helix', name: 'dna' },
      { kind: 'strand', name: 'rna' },
      { kind: 'chain', name: 'prot' },
    ], { subject: { dna: 'ATGGCCTGG' } })],
  ];
  for (const [nm, sp] of specs) {
    const g = measureSpecGeom(sp, wide);
    if (g.issues.length) return `${nm} issues: ${JSON.stringify(g.issues)}`;
    if (!Ink.ordered(g.r.fig)) return `${nm} expected Ink.ordered(fig) === true`;
    if (g.marks.length !== 0) return `${nm} ordered blocks emitted ${g.marks.length} marks`;
    for (const m of g.marks) {
      const it = g.itemBoxes[m.i];
      if (FRAMED.has(it.kind)) continue;
      for (const sh of it.fills) {
        const d = ptRectDist(m.x, m.y, sh) - g.BR;
        if (d < 8 - 0.5) return `${nm} ${it.kind}#${m.i} badge (${Math.round(m.x)},${Math.round(m.y)},R=${g.BR.toFixed(1)}) too close to fill [${Math.round(sh.x)},${Math.round(sh.y)},${Math.round(sh.w)},${Math.round(sh.h)}] d=${d.toFixed(1)}`;
      }
      for (const pts of it.fillPolys) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > m.y) !== (yj > m.y) && m.x < ((xj - xi) * (m.y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        let dEdge = Infinity;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          dEdge = Math.min(dEdge, ptSegDist(m.x, m.y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
        }
        const d = (inside ? -dEdge : dEdge) - g.BR;
        if (d < 8 - 0.5) return `${nm} ${it.kind}#${m.i} badge (${Math.round(m.x)},${Math.round(m.y)},R=${g.BR.toFixed(1)}) too close to poly fill d=${d.toFixed(1)}`;
      }
      for (const st of it.strokes) {
        const d = ptSegDist(m.x, m.y, st.x0, st.y0, st.x1, st.y1) - st.hw - g.BR;
        if (d < 8 - 0.5) return `${nm} ${it.kind}#${m.i} badge (${Math.round(m.x)},${Math.round(m.y)}) too close to stroke [${Math.round(st.x0)},${Math.round(st.y0)}..${Math.round(st.x1)},${Math.round(st.y1)}] d=${d.toFixed(1)}`;
      }
      for (const ci of it.circles) {
        const d = Math.hypot(m.x - ci.cx, m.y - ci.cy) - ci.r - g.BR;
        if (d < 8 - 0.5) return `${nm} ${it.kind}#${m.i} badge (${Math.round(m.x)},${Math.round(m.y)}) too close to circle (${Math.round(ci.cx)},${Math.round(ci.cy)},r=${ci.r.toFixed(1)}) d=${d.toFixed(1)}`;
      }
      const badgeBox = { x: m.x - g.BR, y: m.y - g.BR, w: 2 * g.BR, h: 2 * g.BR };
      if (it.body.w > 0 && it.body.h > 0 && it.kind !== 'tally' && it.kind !== 'decoder') {
        const ovX = Math.min(badgeBox.x + badgeBox.w, it.body.x + it.body.w) - Math.max(badgeBox.x, it.body.x);
        const ovY = Math.min(badgeBox.y + badgeBox.h, it.body.y + it.body.h) - Math.max(badgeBox.y, it.body.y);
        if (ovX > 0 && ovY > 0) {
          const dInk = rectDist(badgeBox, it.body);
          if (dInk < 8 - 0.5) return `${nm} ${it.kind}#${m.i} badge inside ink box (dInk=${dInk.toFixed(1)})`;
        }
      }
    }
  }
  return true;
});
check('blocks raises issue and draws nothing else when T < 170 px', () => {
  const nw = JSON.parse(read('recipes/next-word.json')), r = traceBlocksDraw(nw, { x: 0, y: 0, w: 620, h: 420 });
  return all([
    r.issues.some((q) => q.what === 'blocks: too many blocks to draw each one clearly' && /use at most \d+ blocks/.test(q.fix)) ? true : JSON.stringify(r.issues),
    eq(r.drawn, 0),
  ]);
});

const failed = results.filter((r) => r[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} forms3 (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
