#!/usr/bin/env node
// Wave 2 forms (table, matrix, vectors) in node vm, no Chrome. Prints `PASS forms2 (n/n)` and exits 0,
// or lists the failures and exits 1.   node test/forms2.test.mjs
// Loads only the engine runtime, build-up and these three forms, so other kit files cannot break it.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function kit() {
  const ctx = vm.createContext({ Ink: {} });
  for (const f of ['engine/tokens.js', 'engine/story.js', 'patterns/build-up.js', 'forms/table.js', 'forms/matrix.js', 'forms/vectors.js']) vm.runInContext(read(f), ctx, { filename: f });
  return ctx.Ink;
}
const results = [];
function check(name, fn) {
  try { const msg = fn(); results.push([name, msg === true || msg === undefined ? null : msg]); } catch (e) { results.push([name, 'threw: ' + e.message]); }
}
const eq = (got, want) => (got === want ? true : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const near = (got, want, tol = 1e-9) => (Math.abs(got - want) < tol ? true : `got ${got}, want ${want}`);
const all = (...rs) => rs.find((r) => r !== true) || true;
const Ink = kit();
const spec = (id) => JSON.parse(read(`spec/examples/${id}.json`));
const res = (s, comp = 'static') => Ink.resolve(s, { comp });
const C = (id) => { const r = res(spec(id)); if (!r.ok) throw new Error(r.errors[0]); return r.fig.computed; };
const firstErr = (s) => { const r = res(s); return r.ok ? 'resolved (no error)' : r.errors[0]; };
const VARIANTS = { table: ['typed', 'lookup', 'calc'], matrix: ['grid', 'multiply', 'heat'], vectors: ['plane', 'add', 'project', 'transform'] };

// 1. Every example (the form's own and one spec per variant) validates and resolves in both comps.
for (const [form, vs] of Object.entries(VARIANTS)) {
  check(`${form}: form example resolves`, () => {
    const ex = Ink.form(form).example, r = res({ id: 'ex', pattern: 'build-up', form, ...ex });
    return r.ok ? true : r.errors[0];
  });
  for (const v of vs) for (const comp of ['static', 'timed']) {
    check(`${form}/${v} example ${comp}`, () => {
      const r = res(spec(`${form}-${v}`), comp);
      if (!r.ok) return r.errors[0];
      return r.fig.variant === v && r.fig.computed.items.length >= 1 ? true : 'no items';
    });
  }
  // 4. Same input, same output (twice here and once in a fresh vm).
  for (const v of vs) check(`${form}/${v} computes identically twice`, () => {
    const s = spec(`${form}-${v}`), a = JSON.stringify(res(s).fig), b = JSON.stringify(res(s).fig), c = JSON.stringify(kit().resolve(s, { comp: 'static' }).fig);
    return a === b && b === c ? true : 'differs';
  });
}

// 2. Bad input names the exact path.
const T = spec('table-typed'), M = spec('matrix-multiply'), V = spec('vectors-add');
const rowsWith = (i, j, val) => T.data.rows.map((r, k) => (k === i ? r.map((x, l) => (l === j ? val : x)) : r));
check('table: wrong cell type names the cell and column', () => eq(firstErr({ ...T, data: { ...T.data, rows: rowsWith(2, 2, 'x') } }), 'data.rows[2][2]: expected a number (column "kcal" is number), got "x"'));
check('table: too many rows gives the limit', () => eq(firstErr({ ...T, data: { ...T.data, rows: [...T.data.rows, ...T.data.rows, T.data.rows[0]] } }), `data.rows: expected at most 6 items, got ${T.data.rows.length * 2 + 1}`));
check('table: 6 columns gives the limit', () => eq(firstErr({ ...T, data: { ...T.data, cols: [...T.data.cols, { name: 'x', type: 'text' }] } }), 'data.cols: expected at most 5 items, got 6'));
check('table: short row', () => eq(firstErr({ ...T, data: { ...T.data, rows: [T.data.rows[0].slice(0, 4), ...T.data.rows.slice(1)] } }), 'data.rows[0]: expected 5 cells (one per column), got 4'));
check('table: calc on a text column', () => eq(firstErr({ ...spec('table-calc'), data: { ...T.data, calc: { col: 0, op: 'sum' } } }), 'data.calc.col: column 0 ("fruit") is text; calc needs a number column'));
check('table: lookup row past the end', () => eq(firstErr({ ...spec('table-lookup'), params: { row: 5, col: 2 } }), `params.row: expected a number <= ${T.data.rows.length - 1} (the last row), got 5`));
check('matrix: ragged row of a', () => eq(firstErr({ ...M, data: { ...M.data, a: [[1, 2, 0], [3, 1]] } }), 'data.a[1]: expected 3 numbers (one per column of a), got 2'));
check('matrix: b rows must match a columns', () => eq(firstErr({ ...M, data: { ...M.data, b: [[1, 2], [3, 4]] } }), 'data.b: expected 3 rows (one per column of a), got 2'));
check('matrix: 5 x 5 rejected', () => eq(firstErr({ ...spec('matrix-heat'), data: { a: Array(5).fill([1, 2, 3, 4]) } }), 'data.a: expected at most 4 items, got 5'));
check('vectors: bad coordinate', () => eq(firstErr({ ...V, data: { vectors: [V.data.vectors[0], { name: 'b', v: ['x', 2] }] } }), 'data.vectors[1].v[0]: expected a number, got "x"'));
check('vectors: project onto zero', () => eq(firstErr({ ...spec('vectors-project'), data: { vectors: [{ name: 'a', v: [1, 2] }, { name: 'b', v: [0, 0] }] } }), 'data.vectors[1].v: must not be zero (nothing to project onto)'));
check('vectors: transform needs m', () => eq(firstErr({ ...spec('vectors-transform'), data: { vectors: V.data.vectors } }), 'data.m: required'));

// 3. Numbers match a second, independent calculation.
check('table/calc mean kcal', () => {
  const c = C('table-calc'), col = T.data.rows.map((r) => r[2]);
  let s = 0; for (const v of col) s += v;
  return all(near(c.nums.result.value, s / col.length), eq(c.readout, 'result'), eq(c.steps.length, col.length),
    eq(c.steps.map((st) => `${st.focus}:${st.num}`).join(' '), col.map((_, i) => `${i}:n${i}2`).join(' ')));
});
check('table/calc sum, max, min', () => {
  const col = T.data.rows.map((r) => r[2]), got = (op) => res({ ...spec('table-calc'), data: { ...T.data, calc: { col: 2, op } } }).fig.computed.nums.result.value;
  const sorted = [...col].sort((a, b) => a - b);
  return all(near(got('sum'), col.reduce((a, b) => a + b, 0)), near(got('max'), sorted[sorted.length - 1]), near(got('min'), sorted[0]));
});
check('table/lookup readout is the crossing cell', () => { const c = C('table-lookup'); return all(eq(c.readout, 'n22'), near(c.nums[c.readout].value, T.data.rows[2][2])); });
check('table: items are rows top to bottom', () => eq(C('table-typed').items.join(','), T.data.rows.map((_, i) => 'r' + i).join(',')));
// Matrix product as column combinations (sum over k of a[:,k] * b[k][j]), not row-by-column loops.
function matmul(A, B) {
  const R = A.map(() => B[0].map(() => 0));
  B.forEach((brow, k) => brow.forEach((bkj, j) => A.forEach((arow, i) => { R[i][j] += arow[k] * bkj; })));
  return R;
}
function detLaplace(A) {
  if (A.length === 1) return A[0][0];
  return A[0].reduce((s, v, j) => s + (j % 2 ? -1 : 1) * v * detLaplace(A.slice(1).map((r) => r.filter((_, l) => l !== j))), 0);
}
check('matrix/multiply cells', () => {
  const c = C('matrix-multiply'), R = matmul(M.data.a, M.data.b), fails = [];
  R.forEach((r, i) => r.forEach((v, j) => { if (Math.abs(c.nums[`c${i}${j}`].value - v) > 1e-12) fails.push(`c${i}${j}`); }));
  return all(fails.length ? 'off: ' + fails.join(',') : true, eq(c.items.join(','), 'c00,c01,c10,c11'), eq(c.readout, null),
    eq(c.steps[2].focus.join(','), '1,0'), eq(c.steps[2].num, 'c10'), eq(c.steps[2].terms.length, 3), near(c.steps[2].total, R[1][0]));
});
check('matrix/multiply by column x', () => {
  const r = res({ ...M, data: { a: M.data.a, x: [1, -1, 2] } }), R = matmul(M.data.a, [[1], [-1], [2]]);
  return r.ok ? all(near(r.fig.computed.nums.c00.value, R[0][0]), near(r.fig.computed.nums.c10.value, R[1][0]), eq(r.fig.computed.items.length, 2)) : r.errors[0];
});
check('matrix/multiply with names, roles, row/col labels, and bias b', () => {
  const r = res({
    id: 'mat-meta', pattern: 'build-up', form: 'matrix', variant: 'multiply', motion: 'teach',
    data: {
      a: { values: [[2, 1, -1], [0, 1, 2]], name: 'W', role: 'weights', rows: { role: 'neuron', names: ['n1', 'n2'] }, cols: { role: 'input', names: ['x1', 'x2', 'x3'] } },
      x: { values: [1, 2, 0], name: 'x', role: 'input', rows: ['x1', 'x2', 'x3'] },
      b: { values: [1, -2], name: 'b', role: 'bias', rows: ['n1', 'n2'] },
      out: { name: 'z', role: 'pre-act', rows: ['n1', 'n2'] },
    },
  }, 'timed');
  if (!r.ok) return r.errors[0];
  const c = r.fig.computed;
  return all(
    eq(c.readout, null),
    near(c.nums.bias0.value, 1),
    near(c.nums.bias1.value, -2),
    near(c.nums.c00.value, 2 * 1 + 1 * 2 + (-1) * 0 + 1),
    near(c.nums.c10.value, 0 * 1 + 1 * 2 + 2 * 0 - 2),
    eq(c.steps[0].biasId, 'bias0'),
    near(c.steps[0].dot, 4),
    near(c.steps[0].total, 5),
    eq(c.geom.metaA.name, 'W'),
    eq(c.geom.metaA.rows.role, 'neuron'),
    eq(c.geom.metaA.cols.names.join(','), 'x1,x2,x3'),
  );
});
check('matrix: metadata validation (bad row name count, 2-word row name, >2-word role, out.values)', () => {
  const eRows = firstErr({ ...M, data: { a: { values: M.data.a, rows: ['only1'] }, b: M.data.b } });
  const eSpace = firstErr({ ...M, data: { a: { values: M.data.a, cols: ['a b', 'c', 'd'] }, b: M.data.b } });
  const eRole = firstErr({ ...M, data: { a: { values: M.data.a, role: 'three word role' }, b: M.data.b } });
  const eOutVals = firstErr({ ...M, data: { a: M.data.a, b: M.data.b, out: { values: [[1, 2], [3, 4]] } } });
  const eBiasLen = firstErr({ ...M, data: { a: M.data.a, x: [1, 2, 3], b: [1] } });
  return all(
    eRows.includes('expected 2 names') ? true : eRows,
    eSpace.includes('at most 1 word') ? true : eSpace,
    eRole.includes('at most 2 words') ? true : eRole,
    eOutVals.includes('unknown key') ? true : eOutVals,
    eBiasLen.includes('expected 2 numbers') ? true : eBiasLen,
  );
});
check('matrix det 3 x 3 (grid) and 2 x 2', () => {
  const g = spec('matrix-grid'), d2 = res({ ...g, data: { a: [[3, 1.5], [-2, 4]] }, params: { row: 0, col: 1 } }).fig.computed.nums.det.value;
  return all(near(C('matrix-grid').nums.det.value, detLaplace(g.data.a)), near(d2, detLaplace([[3, 1.5], [-2, 4]])));
});
check('matrix/grid readout = a[row][col]', () => { const c = C('matrix-grid'); return all(eq(c.readout, 'a12'), near(c.nums.a12.value, spec('matrix-grid').data.a[1][2])); });
check('matrix/heat: no det for 4 x 4, cells in row order', () => { const c = C('matrix-heat'); return all(eq(c.nums.det, undefined), eq(c.readout, null), eq(c.items.length, 16), eq(c.items[5], 'a11')); });
check('vectors/add sum', () => { const c = C('vectors-add'); return all(near(c.nums.sumx.value, 4), near(c.nums.sumy.value, 3), eq(c.items.join(','), 'v0,v1,sum')); });
check('vectors/project cos from angles', () => {
  const c = C('vectors-project'), [a, b] = spec('vectors-project').data.vectors.map((o) => o.v);
  const want = Math.cos(Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  return all(near(c.nums.cos.value, want, 1e-12), near(c.nums.dot.value, Math.hypot(...a) * Math.hypot(...b) * want, 1e-9), eq(c.readout, 'cos'), eq(c.readoutLabel, '\\cos\\theta'));
});
check('vectors/transform det at k = 1, 0.5, 0 (area of the moved unit square)', () => {
  const s = spec('vectors-transform'), m = s.data.m;
  const area = (k) => { // shoelace area of the image of the unit square under I + k (m - I)
    const f = ([x, y]) => [x + k * ((m[0][0] - 1) * x + m[0][1] * y), y + k * (m[1][0] * x + (m[1][1] - 1) * y)];
    const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(f);
    return q.reduce((acc, p, i) => acc + (p[0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * p[1]) / 2, 0);
  };
  const got = (k) => res({ ...s, params: { k } }).fig.computed.nums.det.value;
  return all(near(got(1), area(1)), near(got(0.5), area(0.5)), near(got(0), 1));
});
check('vectors/transform broken when the plane collapses', () => {
  const s = spec('vectors-transform'), r = (k) => res({ ...s, data: { ...s.data, m: [[1, 2], [0.5, 1]] }, params: { k } }).fig.computed.broken;
  return all(eq(r(1), true), eq(r(0), false), eq(C('vectors-transform').broken, false));
});
check('assertions list only drawn numbers (vectors/project: cos, not dot)', () => eq(res(spec('vectors-project')).fig.assertions.map((a) => a.id).join(','), 'cos'));

const failed = results.filter((r) => r[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} forms2 (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
