#!/usr/bin/env node
// Forms tree, flow, dist in node vm, no Chrome: examples validate, bad input names its path, compute matches an
// independent calculation, and the same input computes identically twice. Prints `PASS forms1 (n/n)` or exits 1.
//   node test/forms1.test.mjs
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
  run('engine/story.js');
  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  for (const tf of ['engine/tiles.js', 'engine/tiles-core.js', 'engine/tiles-bio.js', 'engine/detail-net.js', 'engine/detail-tissue.js']) {
    if (fs.existsSync(path.join(ROOT, tf))) run(tf);
  }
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
const recipe = (id) => JSON.parse(read(`recipes/${id}.json`));
const res = (s, o) => Ink.resolve(s, o || { comp: 'static', target: 'slide' });
const nums = (s) => { const r = res(s); if (!r.ok) throw new Error(r.errors[0]); return r.fig.computed; };
const firstErr = (s) => { const r = res(s); return r.ok ? 'resolved (no error)' : r.errors[0]; };
const with_ = (id, patch) => { const s = spec(id); return { ...s, ...patch }; };

const VARIANTS = { tree: ['topdown', 'dendrogram'], flow: ['row', 'snake', 'cycle'], dist: ['dots', 'hist', 'curve'] };

// 1. Every example validates (the spec file and the form's own fixture), under both comps.
for (const [form, vs] of Object.entries(VARIANTS)) {
  check(`${form} is in the kit`, () => (Ink.forms().includes(form) ? true : 'not registered'));
  for (const v of vs) {
    for (const comp of ['static', 'timed']) {
      check(`example ${form}-${v} resolves (${comp})`, () => {
        const r = res(spec(`${form}-${v}`), { comp, target: comp === 'static' ? 'slide' : 'video' });
        return r.ok ? (r.fig.computed.items.length >= 2 ? true : 'fewer than 2 items') : r.errors[0];
      });
    }
  }
  check(`${form} form.example resolves`, () => {
    const ex = Ink.form(form).example;
    const r = res({ id: 'ex', pattern: 'build-up', form, variant: ex.variant, data: ex.data, params: ex.params });
    return r.ok ? true : r.errors[0];
  });
}

// 2. Bad input names the exact path (one or more per form).
const deep = { name: 'a', children: [{ name: 'b', p: 1, children: [{ name: 'c', p: 1, children: [{ name: 'd', p: 1, children: [{ name: 'e', p: 1 }] }] }] }] };
const wide = { name: 'r', children: [0, 1].map((g) => ({ name: 'g' + g, children: Array.from({ length: 7 }, (_, i) => ({ name: `l${g}${i}` })) })) };
const td = (root, extra) => ({ id: 't', pattern: 'build-up', form: 'tree', variant: 'topdown', data: { root, ...(extra || {}) } });
check('tree: 5 levels rejected with the limit', () => eq(firstErr(td(deep)), 'data.root.children[0].children[0].children[0].children: too deep; at most 4 levels (the root is level 1)'));
check('tree: 14 leaves rejected with the limit', () => eq(firstErr(td(wide)), 'data.root: 14 leaves; at most 12'));
check('tree: bad p names its path', () => {
  const s = spec('tree-topdown'); s.data.root.children[1].children[0].p = 'x';
  return eq(firstErr(s), 'data.root.children[1].children[0].p: expected a number, got "x"');
});
check('tree: p not summing to 1', () => {
  const s = spec('tree-topdown'); s.data.root.children[0].children[1].p = 0.2;
  return eq(firstErr(s), 'data.root.children[0].children: branch p values sum to 1.1; expected 1');
});
check('tree: path through a non-child', () => eq(firstErr(with_('tree-topdown', { data: { ...spec('tree-topdown').data, path: ['people', 'ill', 'clear'] } })), 'data.path[2]: "clear" is not a child of "ill"'));
check('tree: dendrogram merge of an unformed index', () => {
  const s = spec('tree-dendrogram'); s.data.merges[3] = [6, 10, 3];
  return eq(firstErr(s), 'data.merges[3][1]: index 10 is not formed yet (0..8)');
});
check('tree: dendrogram merge below its parts', () => {
  const s = spec('tree-dendrogram'); s.data.merges[3] = [6, 7, 1.0];
  return eq(firstErr(s), 'data.merges[3][2]: height 1 is below the height of its parts (1.2)');
});
check('flow: bad value names its path', () => {
  const s = spec('flow-row'); s.data.steps[2].value = 'x';
  return eq(firstErr(s), 'data.steps[2].value: expected a number, got "x"');
});
check('flow: values for some steps only', () => {
  const s = spec('flow-row'); delete s.data.steps[1].value;
  return eq(firstErr(s), 'data.steps[1].value: required (give a value for every step or for none)');
});
check('flow: 8 steps rejected', () => eq(firstErr(with_('flow-snake', { data: { steps: Array.from({ length: 8 }, (_, i) => ({ name: 's' + i })) } })), 'data.steps: expected at most 7 items, got 8'));
check('flow: unknown part', () => {
  const s = spec('flow-row'); s.data.steps[0].part = 'kettle';
  return /^data\.steps\[0\]\.part: expected one of "lamp"/.test(firstErr(s)) ? true : firstErr(s);
});
check('dist: bad value names its path', () => {
  const s = spec('dist-dots'); s.data.b[3] = 'a';
  return eq(firstErr(s), 'data.b[3]: expected a number, got "a"');
});
check('dist: bins must be whole', () => eq(firstErr(with_('dist-hist', { params: { bins: 4.5 } })), 'params.bins: expected a whole number, got 4.5'));
check('dist: sd floor', () => eq(firstErr(with_('dist-curve', { params: { sd: 0.1 } })), 'params.sd: expected a number >= 0.2, got 0.1'));
check('dist: curve takes no data keys', () => eq(firstErr(with_('dist-curve', { data: { values: [1, 2] } })), 'data.values: unknown key; allowed: '));

// 3. Computed numbers against a second, independent calculation.
check('tree topdown: leaf products and the path', () => {
  const s = spec('tree-topdown'), c = nums(s), want = {};
  (function walk(n, p) { const q = p * (n.p == null ? 1 : n.p); if (!n.children) want[n.name] = q; else n.children.forEach((k) => walk(k, q)); })(s.data.root, 1);
  return all([...Object.entries(want).map(([k, v]) => near(c.nums['leaf:' + k].value, v, 1e-12, 'leaf ' + k)),
    near(c.nums.path.value, 0.1 * 0.9, 1e-12, 'path'), eq(c.readout, 'path'), eq(c.readoutLabel, 'P'),
    eq(c.steps.map((x) => x.focus).join(','), 'n0,n1,n3'), eq(c.items.join(','), 'n0,n1,n2,n3,n4,n5,n6')]);
});
check('tree dendrogram: clusters at several cuts (union-find)', () => {
  const s = spec('tree-dendrogram'), n = s.data.leaves.length;
  const k = (cut) => { const par = Array.from({ length: 2 * n - 1 }, (_, i) => i), f = (x) => (par[x] === x ? x : (par[x] = f(par[x])));
    s.data.merges.forEach(([a, b, h], m) => { if (h <= cut) { par[f(a)] = n + m; par[f(b)] = n + m; } });
    return new Set(Array.from({ length: n }, (_, i) => f(i))).size; };
  return all([0, 0.8, 1, 2, 3.5, 4.2, 9].map((cut) => near(nums({ ...s, params: { cut } }).nums.clusters.value, k(cut), 0, 'cut ' + cut)));
});
check('flow: values and yield', () => {
  const s = spec('flow-row'), c = nums(s), v = s.data.steps.map((x) => x.value);
  return all([...v.map((x, i) => near(c.nums['v' + i].value, x, 0, 'v' + i)), near(c.nums.yield.value, v[v.length - 1] / v[0], 1e-12, 'yield'),
    eq(c.nums.yield.dec, 2), eq(c.readout, 'yield'), eq(c.steps.length, v.length)]);
});
check('flow: yield uses dec 0 only when all stage values and ratio are whole integers', () => {
  const pcr = nums(recipe('pcr-doubling'));
  const flowRow = nums(spec('flow-row'));
  const nonIntWhole = nums({
    id: 'niw', pattern: 'worked-calc', form: 'flow', variant: 'row',
    data: { steps: [{ name: 'a', value: 1.5 }, { name: 'b', value: 3 }] },
  });
  const intWhole = nums({
    id: 'iw', pattern: 'worked-calc', form: 'flow', variant: 'row',
    data: { steps: [{ name: 'a', value: 3 }, { name: 'b', value: 9 }] },
  });
  return all([
    near(pcr.nums.yield.value, 16, 0, 'pcr yield'),
    eq(pcr.nums.yield.dec, 0),
    near(flowRow.nums.yield.value, 0.4, 1e-12, 'flow-row yield'),
    eq(flowRow.nums.yield.dec, 2),
    eq(nonIntWhole.nums.yield.dec, 2),
    near(intWhole.nums.yield.value, 3, 0, 'intWhole yield'),
    eq(intWhole.nums.yield.dec, 0),
  ]);
});
check('flow: no values, no readout', () => {
  const c = nums(spec('flow-snake'));
  return all([
    eq(c.readout, null),
    eq(c.steps.length, 5),
    eq(c.steps[0].num, null),
    c.nums.t0_c0_0 && c.nums.t2_total && c.nums.t4_min && c.nums.t4_max ? true : 'missing tile numbers in computed.nums',
  ]);
});

const recS = (opts = {}) => {
  const rec = { issues: [], labels: [], vals: [], shapes: [], parts: [] };
  const push = (kind, args, st) => rec.shapes.push({ kind, args, st: st || {} });
  const S = {
    g(_o, fn) { if (typeof fn === 'function') fn(); },
    hero(fn) { if (typeof fn === 'function') fn(); },
    clip(_b, fn) { if (typeof fn === 'function') fn(); },
    dim(_f, fn) { if (typeof fn === 'function') fn(); },
    withNums(_c, fn) { if (typeof fn === 'function') fn(); },
    line(x1, y1, x2, y2, st) { push('line', [x1, y1, x2, y2], st); },
    arrow(x1, y1, x2, y2, st) { push('arrow', [x1, y1, x2, y2], st); },
    path(pts, st) { push('path', [pts], st); },
    poly(pts, st) { push('poly', [pts], st); },
    circle(cx, cy, r, st) { push('circle', [cx, cy, r], st); },
    dot(cx, cy, r, st) { push('dot', [cx, cy, r], st); },
    rect(x, y, w, h, st) { push('rect', [x, y, w, h], st); },
    part(nm, x, y, sz, st) { rec.parts.push({ nm, x, y, sz }); push('part', [nm, x, y, sz], st); },
    label(x, y, str, o) { rec.labels.push({ x, y, str: String(str), size: (o && o.size) || 44, anchor: (o && o.anchor) || 'middle' }); },
    val(id, x, y, o) { rec.vals.push({ id, x, y, size: (o && o.size) || 44 }); },
  };
  if (!opts.omitIssue) S.issue = (what, fix) => rec.issues.push({ what, fix });
  return { S, rec };
};

const drawFlow = (s, box = { x: 110, y: 130, w: 1700, h: 820 }, opts = {}) => {
  const r = res(s);
  if (!r.ok) return { err: r.errors[0], r, rec: null };
  const { S, rec } = recS(opts);
  Ink.form('flow').draw(S, box, r.fig, {
    data: r.fig.data, params: r.fig.params, variant: r.fig.variant,
    computed: r.fig.computed, reveal: 1, focus: null, liveP: 1, t: 0, live: false, role: null, mark: null,
  });
  return { err: null, r, rec };
};

check('flow: stage with tile validates and draws with subject', () => {
  const cd = recipe('central-dogma');
  const d = drawFlow(cd);
  if (d.err) return d.err;
  const text = d.rec.labels.map((l) => l.str).join(' ');
  return all([
    eq(d.rec.issues.length, 0),
    text.includes('A T G G C C T G G') || d.rec.labels.map((l) => l.str).join('').includes('ATGGCCTGG') ? true : 'helix letters missing',
    d.rec.labels.map((l) => l.str).join('').includes('AUGGCCUGG') ? true : 'strand letters missing',
    d.rec.labels.some((l) => l.str === 'Met') && d.rec.labels.some((l) => l.str === 'Ala') && d.rec.labels.some((l) => l.str === 'Trp') ? true : 'chain amino acids missing',
    eq(drawFlow(cd, undefined, { omitIssue: true }).err, null),
  ]);
});

check('flow: unknown tile kind and bad fields refused with path', () => {
  const base = (tile) => ({ id: 't', pattern: 'build-up', form: 'flow', variant: 'row', data: { steps: [{ name: 'a', tile }, { name: 'b', tile: { kind: 'cell', phase: 'G1' } }] } });
  const eKind = firstErr(base({ kind: 'kettle' }));
  const eField = firstErr(base({ kind: 'helix', bogus: 1 }));
  const eEnum = firstErr(base({ kind: 'cell', phase: 'X' }));
  const eMin = firstErr(base({ kind: 'tally', total: 0 }));
  const eReq = firstErr(base({ kind: 'table', cols: ['a', 'b'] }));
  const eSub = firstErr({ id: 't', pattern: 'build-up', form: 'flow', variant: 'row', data: { subject: 'ATG', steps: [{ name: 'a', tile: { kind: 'helix' } }, { name: 'b', tile: { kind: 'strand' } }] } });
  return all([
    /^data\.steps\[0\]\.tile\.kind: unknown tile "kettle"/.test(eKind) ? true : eKind,
    eq(eField, 'data.steps[0].tile.bogus: unknown key; allowed: seq'),
    /^data\.steps\[0\]\.tile\.phase: expected one of "G1"/.test(eEnum) ? true : eEnum,
    eq(eMin, 'data.steps[0].tile.total: expected a number >= 1, got 0'),
    eq(eReq, 'data.steps[0].tile.rows: required'),
    eq(eSub, 'data.subject: expected an object'),
  ]);
});

check('flow: value-only stages become tally (1..32) or vessel (else) and print value once', () => {
  const heroBox = { x: 110, y: 130, w: 1060, h: 820 };
  const pcr = drawFlow(recipe('pcr-doubling'), heroBox);
  if (pcr.err) return pcr.err;
  const stPcr = pcr.r.fig.computed.geom.stages;
  const flowForm = Ink.form('flow');
  const pcrG = flowForm.layout('snake', stPcr, heroBox, recipe('pcr-doubling').data.steps.map((s) => s.name), true, 34);
  const valY = (id) => pcr.rec.vals.find((v) => v.id === id).y;
  const vessels = {
    id: 'vs', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { steps: [{ name: 's0', value: 120 }, { name: 's1', value: 84 }, { name: 's2', value: 16.5 }, { name: 's3', value: 48 }] },
  };
  const dv = drawFlow(vessels, heroBox);
  if (dv.err) return dv.err;
  const stV = dv.r.fig.computed.geom.stages;
  const mixed = drawFlow({
    id: 'mx', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { steps: [{ name: 'a', value: 120 }, { name: 'b', value: 10 }, { name: 'c', value: 2 }] },
  }, heroBox);
  if (mixed.err) return mixed.err;
  const stM = mixed.r.fig.computed.geom.stages;
  const countVal = (rec, id) => rec.vals.filter((v) => v.id === id).length;
  return all([
    all(stPcr.map((s) => eq(s.tile, 'tally') && eq(s.printsValue, true) && eq(s.fields.of, 16) && eq(s.fields.unit, 'dna'))),
    all([0, 1, 2, 3, 4].map((i) => eq(countVal(pcr.rec, 'v' + i), 1))),
    near(valY('v0') + pcrG.at[0].y, valY('v1') + pcrG.at[1].y, 1e-6, 'row0 v0 vs v1 y'),
    near(valY('v1') + pcrG.at[1].y, valY('v2') + pcrG.at[2].y, 1e-6, 'row0 v1 vs v2 y'),
    near(valY('v3') + pcrG.at[3].y, valY('v4') + pcrG.at[4].y, 1e-6, 'row1 v3 vs v4 y'),
    eq(stV[0].tile, 'vessel'),
    near(stV[0].fields.level, 1, 1e-12, 'v0 level'),
    near(stV[1].fields.level, 84 / 120, 1e-12, 'v1 level'),
    near(stV[2].fields.level, 16.5 / 120, 1e-12, 'v2 level'),
    eq(stV[3].tile, 'vessel'),
    all([0, 1, 2, 3].map((i) => eq(countVal(dv.rec, 'v' + i), 1))),
    eq(stM[0].tile, 'vessel'),
    eq(stM[1].tile, 'tally') && eq(stM[1].fields.of, 10) && eq(stM[1].printsValue, true),
    eq(stM[2].tile, 'tally') && eq(stM[2].fields.of, 10) && eq(stM[2].printsValue, true),
    all([0, 1, 2].map((i) => eq(countVal(mixed.rec, 'v' + i), 1))),
  ]);
});

check('flow: bare stage raises new issue and draws no plain circle', () => {
  const bare = (n, v = 'row') => drawFlow({ id: 'b', pattern: 'build-up', form: 'flow', variant: v, data: { steps: Array.from({ length: n }, (_, i) => ({ name: 's' + i })) } });
  for (const [n, v] of [[2, 'row'], [4, 'row'], [5, 'snake']]) {
    const d = bare(n, v);
    if (d.err) return d.err;
    const hasNew = d.rec.issues.some((q) => q.what === 'flow: stage "s0" has no picture' && q.fix === 'give it a tile (ink card flow lists them) or a value');
    const hasOld = d.rec.issues.some((q) => /empty circles/.test(q.what));
    const hasPlainCircle = d.rec.shapes.some((s) => s.kind === 'circle');
    if (!hasNew || hasOld || hasPlainCircle) return `bare(${n}, ${v}): ${JSON.stringify(d.rec.issues)} circles=${hasPlainCircle}`;
  }
  return true;
});

check('flow: all 6 built-in flow figures have real pictures, 0 issues, >= 0.6*T gaps, wide ring, wrapped flow-row, and >= 0.8*L nums', () => {
  const flowForm = Ink.form('flow');
  const wideBox = { x: 110, y: 130, w: 1700, h: 820 };
  const readBox = { x: 110, y: 130, w: 1060, h: 820 };
  const figures = [
    [recipe('central-dogma'), wideBox],
    [recipe('cell-cycle'), wideBox],
    [recipe('pcr-doubling'), readBox],
    [spec('flow-row'), readBox],
    [spec('flow-cycle'), wideBox],
    [spec('flow-snake'), wideBox],
  ];
  for (const [figSpec, box] of figures) {
    const d = drawFlow(figSpec, box);
    if (d.err) return `${figSpec.id}: ${d.err}`;
    if (d.rec.issues.length) return `${figSpec.id} issues: ${JSON.stringify(d.rec.issues)}`;
    const stg = d.r.fig.computed.geom.stages;
    if (stg.some((s) => s.kind === 'none')) return `${figSpec.id} has bare stage`;
    const G = flowForm.layout(figSpec.variant, stg, box, figSpec.data.steps.map((s) => s.name), figSpec.data.steps.map((s) => s.value != null), 34);
    if (G.tight || G.cramped) return `${figSpec.id} layout flagged tight=${G.tight} cramped=${G.cramped}`;
    if (G.minGap < 0.6 * G.T - 0.5) return `${figSpec.id} minGap ${G.minGap} < 0.6*T (${0.6 * G.T})`;
    if (figSpec.variant === 'cycle') {
      if (G.Rx <= G.Ry || G.Rx / G.Ry > 2.201) return `${figSpec.id} Rx/Ry=${G.Rx / G.Ry}`;
      if (G.span < 0.65 * box.w - 0.5) return `${figSpec.id} span=${G.span} < 65% of ${box.w}`;
    }
    // Stage number sizes >= max(34, round(0.8 * L))
    const wantVL = Math.max(34, Math.round(0.8 * G.L));
    if (figSpec.id === 'pcr-doubling' || figSpec.id === 'flow-row') {
      for (let i = 0; i < figSpec.data.steps.length; i++) {
        const hit = d.rec.vals.find((v) => v.id === 'v' + i);
        if (!hit || hit.size < wantVL) return `${figSpec.id} v${i} size ${hit && hit.size} < ${wantVL}`;
      }
    }
    if (figSpec.id === 'flow-snake') {
      for (const vid of ['t2_total', 't4_min', 't4_max']) {
        const hit = d.rec.vals.find((v) => v.id === vid);
        if (!hit || hit.size < wantVL) return `${figSpec.id} ${vid} size ${hit && hit.size} < ${wantVL}`;
      }
      if (!G.brick) return 'flow-snake expected brick=true for 3+2 rows';
    }
    if (figSpec.id === 'flow-row') {
      if (!G.twoRows || G.T < 170) return `flow-row expected 2-row >= 170 px, got twoRows=${G.twoRows} T=${G.T}`;
      if (Math.abs(G.at[0].x - G.at[3].x) > 1e-6 || Math.abs(G.at[1].x - G.at[2].x) > 1e-6) {
        return 'flow-row stage columns not aligned (first above last)';
      }
    }
    // Check stage labels and under-stage value baselines in the same row
    if (figSpec.variant !== 'cycle') {
      const byRow = new Map();
      G.at.forEach((pt) => {
        if (!byRow.has(pt.row)) byRow.set(pt.row, []);
        byRow.get(pt.row).push(pt);
      });
      for (const pts of byRow.values()) {
        if (new Set(pts.map((p) => p.nameY)).size !== 1) return `${figSpec.id} row names not on one baseline`;
        if (new Set(pts.map((p) => p.valY)).size !== 1) return `${figSpec.id} row values not on one baseline`;
        pts.sort((a, b) => a.nameX - b.nameX);
        for (let i = 1; i < pts.length; i++) {
          const nwPrev = 0.72 * G.L * figSpec.data.steps[pts[i - 1].i].name.length;
          const nwCur = 0.72 * G.L * figSpec.data.steps[pts[i].i].name.length;
          const gap = (pts[i].nameX - nwCur / 2) - (pts[i - 1].nameX + nwPrev / 2);
          if (gap < 1.0 * G.L - 0.5) return `${figSpec.id} name gap ${gap} < 1.0*L (${G.L})`;
        }
      }
    }
  }
  const tightRow = drawFlow({
    id: 'tr', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { steps: Array.from({ length: 7 }, (_, i) => ({ name: `calibration${i}`, tile: { kind: 'vessel', level: 0.5 } })) },
  }, readBox);
  if (!tightRow.rec.issues.some((q) => q.what.includes('stage names do not fit on one line'))) {
    return `expected tight name issue, got ${JSON.stringify(tightRow.rec.issues)}`;
  }
  if (tightRow.rec.labels.some((l) => l.size < 34)) return 'name shrank below minFont 34';
  return true;
});

check('flow: two-row clear gap >= max(0.5*T, 2*namePicGap) and T >= 170 floor', () => {
  const flowForm = Ink.form('flow');
  const cases = [
    [spec('flow-row'), { x: 110, y: 130, w: 1060, h: 820 }],
    [spec('flow-row'), { x: 70, y: 130, w: 1100, h: 820 }],
    [recipe('pcr-doubling'), { x: 110, y: 130, w: 1060, h: 820 }],
    [recipe('pcr-doubling'), { x: 70, y: 130, w: 1100, h: 820 }],
    [spec('flow-snake'), { x: 110, y: 130, w: 1700, h: 820 }],
  ];
  for (const [figSpec, box] of cases) {
    const r = res(figSpec);
    if (!r.ok) return `${figSpec.id}: ${r.err}`;
    const stg = r.fig.computed.geom.stages;
    const G = flowForm.layout(figSpec.variant, stg, box, figSpec.data.steps.map((s) => s.name), figSpec.data.steps.map((s) => s.value != null), 34);
    if (!G.twoRows) return `${figSpec.id}: expected twoRows=true`;
    if (G.T < 170) return `${figSpec.id}: T=${G.T} < 170 floor`;
    if (G.rowGapRatio < 0.5 - 1e-3) return `${figSpec.id}: rowGapRatio=${G.rowGapRatio} < 0.5`;
    const r0 = G.at.filter((p) => p.row === 0);
    const r1 = G.at.filter((p) => p.row === 1);
    const r0Lowest = Math.max(...r0.map((p) => Math.max(p.y + p.h / 2 + 6, p.showVal ? p.valY + 0.5 * G.VL : -Infinity)));
    const r1NameTop = Math.min(...r1.map((p) => p.nameY - 0.48 * G.L));
    const clearGap = r1NameTop - r0Lowest;
    const fullH = Math.max(...r1.map((p) => p.h));
    const fullR1 = r1.filter((p) => Math.abs(p.h - fullH) < 1);
    const namePicGap = Math.min(...fullR1.map((p) => (p.y - p.h / 2) - (p.nameY + 0.36 * G.L)));
    if (clearGap < 0.5 * G.T - 0.5) return `${figSpec.id}: clearGap ${clearGap.toFixed(1)} < 0.5*T (${(0.5 * G.T).toFixed(1)})`;
    if (clearGap < 2 * namePicGap - 0.5) return `${figSpec.id}: clearGap ${clearGap.toFixed(1)} < 2*namePicGap (${(2 * namePicGap).toFixed(1)})`;
  }
  const pcrHero = drawFlow(recipe('pcr-doubling'), { x: 110, y: 130, w: 1060, h: 820 });
  if (pcrHero.err) return pcrHero.err;
  const dnaPaths = pcrHero.rec.shapes.filter((sh) => sh.kind === 'path' && sh.args[0].length === 17);
  if (dnaPaths.length < 62) return `pcr-doubling expected >= 62 DNA strand paths, got ${dnaPaths.length}`;
  for (const dp of dnaPaths) {
    const ys = dp.args[0].map((pt) => pt[1]);
    const h = Math.max(...ys) - Math.min(...ys);
    if (h < 70) return `pcr-doubling DNA copy height ${h.toFixed(1)} < 70 px`;
  }
  const shortSnake = drawFlow(spec('flow-snake'), { x: 110, y: 130, w: 1700, h: 480 });
  if (!shortSnake.rec.issues.some((q) => q.what.includes('too many stages'))) {
    return `expected cramped issue below T=170, got ${JSON.stringify(shortSnake.rec.issues)}`;
  }
  return true;
});

check('flow: short last row uses brick offset centered under row 1 gaps; equal rows align columns', () => {
  const flowForm = Ink.form('flow');
  const wideBox = { x: 110, y: 130, w: 1700, h: 820 };
  const readBox = { x: 110, y: 130, w: 1060, h: 820 };
  for (const [figSpec, box] of [[spec('flow-snake'), wideBox], [recipe('pcr-doubling'), readBox]]) {
    const r = res(figSpec);
    if (!r.ok) return `${figSpec.id}: ${r.err}`;
    const G = flowForm.layout(figSpec.variant, r.fig.computed.geom.stages, box, figSpec.data.steps.map((s) => s.name), figSpec.data.steps.map((s) => s.value != null), 34);
    if (!G.brick) return `${figSpec.id}: expected brick=true`;
    const r0 = G.at.filter((p) => p.row === 0).sort((a, b) => a.x - b.x);
    const r1 = G.at.filter((p) => p.row === 1).sort((a, b) => a.x - b.x);
    const gap0Mid = ((r0[0].x + r0[0].w / 2) + (r0[1].x - r0[1].w / 2)) / 2;
    const gap1Mid = ((r0[1].x + r0[1].w / 2) + (r0[2].x - r0[2].w / 2)) / 2;
    if (Math.abs(r1[0].x - gap0Mid) > 1e-6 || Math.abs(r1[1].x - gap1Mid) > 1e-6) {
      return `${figSpec.id}: row 2 not centered under row 1 gaps`;
    }
    const r0Arr0 = (r0[1].x - r0[1].w / 2) - (r0[0].x + r0[0].w / 2);
    const r1Arr0 = (r1[1].x - r1[1].w / 2) - (r1[0].x + r1[0].w / 2);
    if (Math.abs(r1Arr0 - r0Arr0) > 0.25 * r0Arr0) {
      return `${figSpec.id}: arrow length mismatch r0=${r0Arr0.toFixed(1)} r1=${r1Arr0.toFixed(1)}`;
    }
  }
  const sevenSpec = {
    id: 's7', pattern: 'build-up', form: 'flow', variant: 'snake',
    data: { steps: Array.from({ length: 7 }, (_, i) => ({ name: 'step' + i, value: (i + 1) * 2 })) },
  };
  const r7 = res(sevenSpec);
  if (!r7.ok) return r7.err;
  const G7 = flowForm.layout('snake', r7.fig.computed.geom.stages, wideBox, sevenSpec.data.steps.map((s) => s.name), true, 34);
  if (!G7.brick) return '7-stage snake expected brick=true';
  const r70 = G7.at.filter((p) => p.row === 0).sort((a, b) => a.x - b.x);
  const r71 = G7.at.filter((p) => p.row === 1).sort((a, b) => a.x - b.x);
  for (let j = 0; j < 3; j++) {
    const mid = (r70[j].x + r70[j + 1].x) / 2;
    if (Math.abs(r71[j].x - mid) > 1e-6) return `7-stage brick item ${j} not at gap mid`;
  }
  const sixSpec = {
    id: 's6', pattern: 'build-up', form: 'flow', variant: 'snake',
    data: { steps: Array.from({ length: 6 }, (_, i) => ({ name: 'step' + i, value: (i + 1) * 2 })) },
  };
  const r6 = res(sixSpec);
  if (!r6.ok) return r6.err;
  const G6 = flowForm.layout('snake', r6.fig.computed.geom.stages, wideBox, sixSpec.data.steps.map((s) => s.name), true, 34);
  if (G6.brick) return '6-stage 3+3 snake should share columns, not brick';
  if (Math.abs(G6.at[0].x - G6.at[5].x) > 1e-6 || Math.abs(G6.at[1].x - G6.at[4].x) > 1e-6 || Math.abs(G6.at[2].x - G6.at[3].x) > 1e-6) {
    return '6-stage 3+3 snake columns not aligned';
  }
  return true;
});

check('flow: under-picture numbers in a row share one horizontal baseline', () => {
  const flowForm = Ink.form('flow');
  const readBox = { x: 110, y: 130, w: 1060, h: 820 };
  const fr = spec('flow-row');
  const rr = res(fr);
  const Gr = flowForm.layout('row', rr.fig.computed.geom.stages, readBox, fr.data.steps.map((s) => s.name), true, 34);
  for (const rowIdx of [0, 1]) {
    const pts = Gr.at.filter((p) => p.row === rowIdx);
    if (new Set(pts.map((p) => p.valY)).size !== 1) {
      return `flow-row row ${rowIdx} values not on one baseline`;
    }
  }
  const mix = drawFlow({
    id: 'mix', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { steps: [{ name: 'a', value: 120 }, { name: 'b', tile: { kind: 'line', min: 0, max: 1 }, value: 40 }] },
  }, readBox);
  if (mix.err) return mix.err;
  const vy = mix.rec.vals.filter((v) => v.id === 'v0' || v.id === 'v1').map((v) => v.y);
  if (vy.length !== 2 || Math.abs(vy[0] - vy[1]) > 1e-6) return `mixed-height values differ: ${JSON.stringify(vy)}`;
  return true;
});

check('flow: ordered:true, no state.mark, and zero Ink.badge calls in still and video frame across all flow recipes and examples', () => {
  if (Ink.form('flow').ordered !== true) return `expected ordered: true, got ${Ink.form('flow').ordered}`;
  let badgeCalls = 0;
  const ctx = vm.createContext({ Ink: {} });
  const runIn = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  runIn('engine/tokens.js');
  runIn('engine/story.js');
  const origBadge = ctx.Ink.badge;
  ctx.Ink.badge = (...args) => { badgeCalls += 1; return origBadge.apply(ctx.Ink, args); };
  runIn('kit.index.js');
  for (const f of ctx.Ink.kitFiles) runIn(f);
  for (const tf of ['engine/tiles.js', 'engine/tiles-core.js', 'engine/tiles-bio.js', 'engine/detail-net.js', 'engine/detail-tissue.js']) {
    if (fs.existsSync(path.join(ROOT, tf))) runIn(tf);
  }
  const InkSpy = ctx.Ink;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const patS = {
    g(_o, fn) { if (typeof fn === 'function') fn(); },
    hero(fn) { if (typeof fn === 'function') fn(); },
    clip(_b, fn) { if (typeof fn === 'function') fn(); },
    dim(_f, fn) { if (typeof fn === 'function') fn(); },
    withNums(_c, fn) { if (typeof fn === 'function') fn(); },
    line() {}, arrow() {}, path() {}, poly() {}, circle() {}, dot() {}, rect() {}, wedge() {},
    part() {}, label() {}, val() {}, math() {}, issue() {},
    mix: (a, b, p) => a + (b - a) * p,
    tw: (t, t0, t1) => (t1 <= t0 ? (t >= t0 ? 1 : 0) : clamp((t - t0) / (t1 - t0), 0, 1)),
    enter: (t, t0, d) => (d <= 0 ? (t >= t0 ? 1 : 0) : clamp((t - t0) / d, 0, 1)),
    key(t, keys) {
      if (t <= keys[0][0]) return keys[0][1];
      for (let i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          const dt = keys[i][0] - keys[i - 1][0];
          const p = dt > 0 ? clamp((t - keys[i - 1][0]) / dt, 0, 1) : 1;
          return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * p;
        }
      }
      return keys[keys.length - 1][1];
    },
  };
  const flowSpecs = [
    ...fs.readdirSync(path.join(ROOT, 'recipes')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(read('recipes/' + f))),
    ...fs.readdirSync(path.join(ROOT, 'examples')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(read('examples/' + f))),
  ].filter((s) => s.form === 'flow');
  if (flowSpecs.length < 6) return `expected >= 6 flow specs, got ${flowSpecs.length}`;
  const wideBox = { x: 110, y: 130, w: 1700, h: 820 };
  for (const figSpec of flowSpecs) {
    for (const [comp, target] of [['static', 'still'], ['timed', 'video']]) {
      const r = InkSpy.resolve(figSpec, { comp, target });
      if (!r.ok) return `${figSpec.id} (${comp}): ${r.errors[0]}`;
      let markCalls = 0;
      const dotCount = (recObj) => recObj.shapes.filter((sh) => sh.kind === 'dot').length;
      const { S: S0, rec: rec0 } = recS();
      InkSpy.form('flow').draw(S0, wideBox, r.fig, {
        data: r.fig.data, params: r.fig.params, variant: r.fig.variant,
        computed: r.fig.computed, reveal: 1,
        focus: null, liveP: 1, t: 0, live: false, role: null,
        mark: () => { markCalls += 1; },
      });
      const { S: S1, rec: rec1 } = recS();
      InkSpy.form('flow').draw(S1, wideBox, r.fig, {
        data: r.fig.data, params: r.fig.params, variant: r.fig.variant,
        computed: r.fig.computed, reveal: 1,
        focus: 0, liveP: 1, t: 0, live: true, role: null,
        mark: () => { markCalls += 1; },
      });
      if (markCalls !== 0) return `${figSpec.id} (${comp}) called state.mark ${markCalls} times`;
      if (dotCount(rec1) !== dotCount(rec0)) return `${figSpec.id} (${comp}) added focus dot when focus=0`;

      badgeCalls = 0;
      const sc = InkSpy.pattern(r.fig.spec.pattern).build(r.fig);
      const tFrame = comp === 'static' ? 0 : (sc.dur || 10) * 0.45;
      sc.draw(patS, tFrame);
      if (badgeCalls !== 0) return `${figSpec.id} (${comp}) called Ink.badge ${badgeCalls} times`;
    }
  }
  return true;
});

check('flow: figure-level unit passes to auto-tally, defaults to dot, and rejects unknown unit via tally schema', () => {
  const coin = res({
    id: 'uc', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { unit: 'coin', steps: [{ name: 'start', value: 2 }, { name: 'end', value: 4 }] },
  });
  if (!coin.ok) return coin.err;
  const stCoin = coin.fig.computed.geom.stages;
  if (!stCoin.every((s) => s.tile === 'tally' && s.fields.unit === 'coin')) return 'unit coin not passed to all auto-tally stages';
  const def = res({
    id: 'ud', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { steps: [{ name: 'start', value: 2 }, { name: 'end', value: 4 }] },
  });
  if (!def.ok) return def.err;
  if (!def.fig.computed.geom.stages.every((s) => s.tile === 'tally' && s.fields.unit === undefined)) return 'default unit should omit unit (dot)';
  const ves = res({
    id: 'uv', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { unit: 'person', steps: [{ name: 'start', value: 100 }, { name: 'end', value: 50 }] },
  });
  if (!ves.ok) return ves.err;
  const badTally = firstErr({
    id: 'ub1', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { unit: 'bogus', steps: [{ name: 'start', value: 2 }, { name: 'end', value: 4 }] },
  });
  if (!/^data\.unit: expected one of /.test(badTally) || !badTally.includes('"bogus"')) return `bad unit on tally: ${badTally}`;
  const badVes = firstErr({
    id: 'ub2', pattern: 'build-up', form: 'flow', variant: 'row',
    data: { unit: 'bogus', steps: [{ name: 'start', value: 100 }, { name: 'end', value: 50 }] },
  });
  if (!/^data\.unit: expected one of /.test(badVes) || !badVes.includes('"bogus"')) return `bad unit on vessel: ${badVes}`;
  return true;
});
const meanSd = (a) => { const n = a.length, s1 = a.reduce((s, x) => s + x, 0), s2 = a.reduce((s, x) => s + x * x, 0); return [s1 / n, Math.sqrt((s2 - (s1 * s1) / n) / (n - 1))]; };
check('dist dots: mean, sd, n, meanB, sdB, diff', () => {
  const s = spec('dist-dots'), c = nums(s), [m, sd] = meanSd(s.data.values), [mb, sdb] = meanSd(s.data.b);
  return all([near(c.nums.mean.value, m, 1e-12, 'mean'), near(c.nums.sd.value, sd, 1e-9, 'sd'), near(c.nums.n.value, s.data.values.length, 0, 'n'),
    near(c.nums.meanB.value, mb, 1e-12, 'meanB'), near(c.nums.sdB.value, sdb, 1e-9, 'sdB'), near(c.nums.diff.value, mb - m, 1e-12, 'diff'),
    eq(c.readout, 'diff'), eq(c.items.length, s.data.values.length + s.data.b.length)]);
});
check('dist hist: counts per bin and the mean', () => {
  const s = spec('dist-hist'), c = nums(s), v = s.data.values, lo = Math.min(...v), hi = Math.max(...v), B = s.params.bins;
  const want = new Array(B).fill(0); v.forEach((x) => { want[x === hi ? B - 1 : Math.floor(((x - lo) * B) / (hi - lo))]++; });
  const got = new Array(B).fill(0); c.geom.bars.forEach((b) => { got[b.k] = b.count; });
  return all([eq(got.join(','), want.join(',')), near(c.nums.mean.value, meanSd(v)[0], 1e-12, 'mean'), eq(c.readout, 'mean')]);
});
// Tail by Simpson's rule on the density from cut to mean + 12 sd (independent of the erf approximation).
const tailSimpson = (mu, sd, cut) => { const N = 20000, b = mu + 12 * sd, h = (b - cut) / N, f = (x) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
  let s = f(cut) + f(b); for (let i = 1; i < N; i++) s += f(cut + i * h) * (i % 2 ? 4 : 2); return (s * h) / 3; };
check('dist curve: tail at cut = mean + sd is 0.1587 (to 1e-6)', () => {
  const c = nums(spec('dist-curve'));
  return all([near(c.nums.tail.value, 0.158655254, 1e-6, 'tail'), eq(c.nums.tail.value.toFixed(c.nums.tail.dec), '0.1587'), eq(c.readout, 'tail'), eq(c.readoutLabel, 'P')]);
});
check('dist curve: tail matches Simpson at other params', () => all([[0, 1, -0.5], [5, 2, 7], [10, 0.5, 9.2], [0, 3, 6.6], [-2, 1.5, -2]].map(([mean, sd, cut]) =>
  near(nums({ ...spec('dist-curve'), params: { mean, sd, cut } }).nums.tail.value, tailSimpson(mean, sd, cut), 1e-6, `tail(${mean},${sd},${cut})`))));

// 4. Same input, same output (twice in one kit, once in a fresh kit).
const Ink2 = kit();
for (const [form, vs] of Object.entries(VARIANTS)) {
  for (const v of vs) {
    check(`${form}-${v} computes identically twice`, () => {
      const s = spec(`${form}-${v}`), a = JSON.stringify(res(s).fig.computed), b = JSON.stringify(res(s).fig.computed), c = JSON.stringify(Ink2.resolve(s, { comp: 'static', target: 'slide' }).fig.computed);
      return a === b && b === c ? true : 'differs';
    });
  }
}

const failed = results.filter((r) => r[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} forms1 (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
