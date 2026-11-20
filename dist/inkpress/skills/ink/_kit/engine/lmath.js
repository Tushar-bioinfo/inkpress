(function (global) {
  'use strict';
  // lmath: the tiny maths core for lessons. Pure functions, browser + Node.
  // Tensors are arrays of rows: a column vector is [[a],[b],[c]], a matrix is [[..],[..]].
  // A lesson never types a derived number: every shown number comes from its toy data through these.

  const shape = (A) => [A.length, A[0].length];
  const map = (A, f) => A.map((row, i) => row.map((v, j) => f(v, i, j)));
  const col = (arr) => arr.map((v) => [v]);
  const flat = (A) => A.reduce((o, r) => o.concat(r), []);
  const get = (A, i, j) => A[i][j || 0];

  // dot(a, b) on two flat arrays -> { terms: [a0*b0, ...], sum }
  function dot(a, b) {
    if (a.length !== b.length) throw new Error(`lmath.dot: length ${a.length} vs ${b.length}`);
    const terms = a.map((v, i) => v * b[i]);
    return { terms, sum: terms.reduce((s, v) => s + v, 0) };
  }

  function matmul(A, B) {
    const [n, k] = shape(A), [k2, m] = shape(B);
    if (k !== k2) throw new Error(`lmath.matmul: ${n}x${k} . ${k2}x${m} (inner sizes differ)`);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push([]);
      for (let j = 0; j < m; j++) out[i].push(dot(A[i], B.map((r) => r[j])).sum);
    }
    return out;
  }

  // matvec(W, x) with x a column [[..],..]: returns the column and, per row, its dot terms.
  function matvec(W, x) {
    const xs = flat(x);
    const rows = W.map((r) => dot(r, xs));
    return { y: rows.map((r) => [r.sum]), rows };
  }

  function add(A, B) {
    const [n, m] = shape(A), [n2, m2] = shape(B);
    if (n !== n2 || m !== m2) throw new Error(`lmath.add: ${n}x${m} + ${n2}x${m2}`);
    return map(A, (v, i, j) => v + B[i][j]);
  }

  const reluS = (v) => (v > 0 ? v : 0);
  const sigmoidS = (v) => 1 / (1 + Math.exp(-v));
  const relu = (A) => (Array.isArray(A) ? map(A, reluS) : reluS(A));
  const sigmoid = (A) => (Array.isArray(A) ? map(A, sigmoidS) : sigmoidS(A));

  function softmax(a) {
    const xs = Array.isArray(a[0]) ? flat(a) : a;
    const mx = Math.max(...xs);
    const e = xs.map((v) => Math.exp(v - mx));
    const s = e.reduce((p, v) => p + v, 0);
    const out = e.map((v) => v / s);
    return Array.isArray(a[0]) ? col(out) : out;
  }

  const norm = (a) => Math.sqrt(flat(Array.isArray(a[0]) ? a : [a]).reduce((s, v) => s + v * v, 0));
  function cosine(a, b) {
    const fa = Array.isArray(a[0]) ? flat(a) : a, fb = Array.isArray(b[0]) ? flat(b) : b;
    return dot(fa, fb).sum / (norm(fa) * norm(fb));
  }

  // Named activations, scalar form (plots use these).
  const act = { relu: reluS, sigmoid: sigmoidS, tanh: Math.tanh, identity: (v) => v, exp: Math.exp, square: (v) => v * v, abs: Math.abs };

  // ops: a small dataflow for lessons. Each op makes ONE new key from data keys or earlier ops; the kit
  // computes every value. b may be a key of the same shape, a 1x1 key or a plain number (broadcast).
  //   {out, fn:'matvec', W, x}   {out, fn:'add'|'sub'|'mul'|'div', a, b}   {out, fn:'map', of, act}
  //   {out, fn:'sum', of} -> 1x1   {out, fn:'dot', a, b} -> 1x1   {out, fn:'pick', of, row | col | cell:[i, j]}
  // matvec and dot also store their per-row terms under '_rows:<out>'.
  const BIN = { add: (p, q) => p + q, sub: (p, q) => p - q, mul: (p, q) => p * q, div: (p, q) => p / q };
  const OPS = ['matvec', 'add', 'sub', 'mul', 'div', 'map', 'sum', 'dot', 'pick'];
  const bval = (B, i, j) => (typeof B === 'number' ? B : B[B.length === 1 ? 0 : i][B[0].length === 1 ? 0 : j]);
  function runOps(v, ops) {
    for (const op of ops || []) {
      const g = (k) => {
        if (typeof k === 'number') return k;
        if (!v[k]) throw new Error(`lmath.ops: "${op.out}" needs "${k}", which is not data or an earlier op`);
        return v[k];
      };
      const A = op.fn === 'pick' || op.fn === 'map' || op.fn === 'sum' ? g(op.of) : null;
      switch (op.fn) {
        case 'matvec': { const m = matvec(g(op.W), g(op.x)); v[op.out] = m.y; v['_rows:' + op.out] = m.rows; break; }
        case 'add': case 'sub': case 'mul': case 'div': {
          const P = g(op.a), Q = g(op.b);
          if (typeof Q !== 'number') {
            const [n, m] = shape(P), [n2, m2] = shape(Q);
            if (!((n2 === n || n2 === 1) && (m2 === m || m2 === 1))) throw new Error(`lmath.ops: ${op.out} = ${op.a} ${op.fn} ${op.b}: ${n}x${m} vs ${n2}x${m2}`);
          }
          v[op.out] = map(P, (x, i, j) => BIN[op.fn](x, bval(Q, i, j)));
          break;
        }
        case 'map':
          if (!act[op.act]) throw new Error(`lmath.ops: unknown act "${op.act}" (use ${Object.keys(act).join(', ')})`);
          v[op.out] = map(A, act[op.act]);
          break;
        case 'sum': v[op.out] = [[flat(A).reduce((s, x) => s + x, 0)]]; break;
        case 'dot': { const d = dot(flat(g(op.a)), flat(g(op.b))); v[op.out] = [[d.sum]]; v['_rows:' + op.out] = [d]; break; }
        case 'pick': {
          const [n, m] = shape(A), bad = (k, lim) => !(Number.isInteger(k) && k >= 0 && k < lim);
          if (op.row != null) { if (bad(op.row, n)) throw new Error(`lmath.ops: pick row ${op.row} of ${op.of} (${n}x${m})`); v[op.out] = [A[op.row].slice()]; }
          else if (op.col != null) { if (bad(op.col, m)) throw new Error(`lmath.ops: pick col ${op.col} of ${op.of} (${n}x${m})`); v[op.out] = A.map((r) => [r[op.col]]); }
          else if (op.cell) { if (bad(op.cell[0], n) || bad(op.cell[1], m)) throw new Error(`lmath.ops: pick cell ${op.cell} of ${op.of} (${n}x${m})`); v[op.out] = [[A[op.cell[0]][op.cell[1]]]]; }
          else throw new Error(`lmath.ops: pick "${op.out}" needs row, col or cell`);
          break;
        }
        default: throw new Error(`lmath.ops: unknown fn "${op.fn}" (use ${OPS.join(', ')})`);
      }
    }
    return v;
  }

  // Fixed-decimal text with a true minus sign; -0.00 prints as 0.00.
  function fmt(v, dec) {
    const d = dec == null ? 2 : dec;
    const s = Math.abs(v) < 0.5 * Math.pow(10, -d) ? (0).toFixed(d) : Math.abs(v).toFixed(d);
    return (v < 0 && s !== (0).toFixed(d) ? '−' : '') + s;
  }

  const lmath = { shape, map, col, flat, get, dot, matmul, matvec, add, relu, sigmoid, softmax, norm, cosine, act, fmt, runOps, OPS, bval };
  if (global.Ink) global.Ink.lmath = lmath;
  global.lmath = lmath;
  if (typeof module !== 'undefined' && module.exports) module.exports = lmath;
})(typeof window !== 'undefined' ? window : globalThis);
