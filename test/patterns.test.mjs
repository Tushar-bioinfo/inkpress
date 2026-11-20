#!/usr/bin/env node
// Pattern checks in node vm, no Chrome: one-driver, follow-one, worked-calc, break-it.
// Prints `PASS patterns (n/n)` and exits 0, or lists the failures and exits 1.   node test/patterns.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ctx = vm.createContext({ Ink: {} });
const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
run('engine/tokens.js'); run('engine/story.js'); run('kit.index.js');
for (const f of ctx.Ink.kitFiles) run(f);
const Ink = ctx.Ink;

const results = [];
function check(name, fn) {
  try { const msg = fn(); results.push([name, msg === true || msg === undefined ? null : msg]); } catch (e) { results.push([name, 'threw: ' + e.message]); }
}
const eq = (got, want) => (got === want ? true : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const MINE = ['one-driver', 'follow-one', 'worked-calc', 'break-it'];
const OPS = 'compare relate distribute sequence hierarchy part-whole transform calc lookup'.split(' ');
const LAYOUTS = ['solo', 'wide', 'hero+read', 'pair', 'split'];

// A stand-in for S: records every call (for "static does not depend on t"), reads numbers like S.val
// does (throws on a missing id), and counts hero numbers per frame.
function fakeS() {
  const log = [];
  let nums = null, heroNums = 0;
  const box = { x: 0, y: 0, w: 10, h: 10 };
  const rec = (name) => (...a) => { log.push(name + JSON.stringify(a.filter((v) => typeof v !== 'function'))); return box; };
  const S = new Proxy({}, { get(_, k) {
    if (k === 'g' || k === 'hero' || k === 'clip' || k === 'dim') return (o, fn) => { log.push(k + (typeof o === 'function' ? '' : JSON.stringify(o))); (typeof o === 'function' ? o : fn)?.(); };
    if (k === 'withNums') return (c, fn) => { const p = nums; nums = c; try { fn(); } finally { nums = p; } };
    if (k === 'val') return (id, x, y, o) => {
      const n = nums && nums.nums && nums.nums[id];
      if (!n || !Number.isFinite(Number(n.value))) throw new Error(`S.val: no number "${id}"`);
      if (o && o.hero) heroNums++;
      log.push('val' + JSON.stringify([id, n.value, x, y, o])); return box;
    };
    if (k === 'tw') return (t, a, b) => Math.max(0, Math.min(1, (t - a) / ((b - a) || 1e-9)));
    if (k === 'mix') return (a, b, p) => a + (b - a) * p;
    if (k === 'clamp') return (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    if (k === 'enter') return (t, t0, d = 0.4) => Math.max(0, Math.min(1, (t - t0) / d));
    if (k === 'key') return (t, keys) => {
      if (t <= keys[0][0]) return keys[0][1];
      for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return v0 + (v1 - v0) * ((t - t0) / ((t1 - t0) || 1e-9)); }
      return keys[keys.length - 1][1];
    };
    if (k === 'rnd') return () => 0.5;
    return rec(k);
  } });
  return { S, log, hero: () => heroNums };
}
const loadSpec = (f) => JSON.parse(read('spec/examples/' + f));
const specs = fs.readdirSync(path.join(ROOT, 'spec/examples')).filter((f) => /^pat-.*\.json$/.test(f)).sort();

// 1. Registration: the contract fields of section 6.
for (const id of MINE) {
  check(`${id} registers with the contract fields`, () => {
    const P = Ink.pattern(id);
    if (!P) return 'not registered';
    if (!Array.isArray(P.ops) || !P.ops.length || P.ops.some((o) => !OPS.includes(o))) return `ops ${JSON.stringify(P.ops)}`;
    if (typeof P.use !== 'string' || !P.use) return 'use missing';
    if (!Array.isArray(P.needs) || P.needs.some((n) => !['b', 'driver', 'steps', 'items'].includes(n))) return `needs ${JSON.stringify(P.needs)}`;
    if (JSON.stringify([...P.comps].sort()) !== '["static","timed"]') return `comps ${JSON.stringify(P.comps)}`;
    if (!(P.dur > 0) || typeof P.build !== 'function') return 'dur or build missing';
    return true;
  });
}
check('every pattern has an example spec', () => {
  const used = new Set(specs.map((f) => loadSpec(f).pattern));
  const miss = MINE.filter((p) => !used.has(p));
  return miss.length ? 'no spec/examples/pat-*.json for ' + miss.join(', ') : true;
});

// 2-3. Each example resolves and builds the contract shape in both compositions (and with motion:'step').
for (const f of specs) {
  for (const comp of ['timed', 'static']) {
    for (const motion of comp === 'timed' ? ['calm', 'step'] : ['calm']) {
      check(`${f} ${comp}${motion === 'step' ? ' step' : ''}: resolve ok, build shape, draw runs`, () => {
        const r = Ink.resolve({ ...loadSpec(f), motion }, { comp });
        if (!r.ok) return 'resolve: ' + r.errors[0];
        const b = Ink.pattern(r.fig.spec.pattern).build(r.fig);
        if (!(b.dur > 0)) return `dur ${b.dur}`;
        if (!LAYOUTS.includes(b.layout)) return `layout ${b.layout}`;
        if (!(b.title === null || typeof b.title === 'object')) return 'title';
        if (!(b.heroT == null || typeof b.heroT === 'number')) return 'heroT';
        if (typeof b.draw !== 'function') return 'draw missing';
        const ts = comp === 'static' ? [0, 0.5, 7] : Array.from({ length: 25 }, (_, i) => (b.dur * i) / 24);
        const logs = ts.map((t) => { const s = fakeS(); b.draw(s.S, t); if (s.hero() > 1) throw new Error(`${s.hero()} hero numbers at t=${t}`); return s.log.join('\n'); });
        if (comp === 'static' && new Set(logs).size !== 1) return 'static frame depends on t';
        if (comp === 'timed' && new Set(logs).size < 6) return `only ${new Set(logs).size} distinct frames in 25`;
        return true;
      });
    }
  }
}

// 4. A spec that lacks what the pattern needs fails resolve with one line naming it.
const oneLine = (r, want) => (r.ok ? 'resolved (no error)' : r.errors.length !== 1 || /\n/.test(r.errors[0]) ? 'not one line' : eq(r.errors[0].split(':')[0], want));
for (const id of ['one-driver', 'break-it']) {
  check(`${id} without a driver fails on driver`, () => {
    const s = loadSpec(`pat-${id}.json`); delete s.driver;
    return oneLine(Ink.resolve(s, { comp: 'timed' }), 'driver');
  });
}
Ink.form('test-empty', {
  ops: ['lookup'], inputs: ['points'], use: 'test', not: 'test', schema: { type: 'object', opt: { k: { type: 'number' } } },
  params: {}, example: { data: {} }, compute: () => ({ nums: {}, readout: null, steps: [], broken: false, items: [] }), draw() {},
});
for (const id of ['follow-one', 'worked-calc']) {
  check(`${id} on a form with no items fails on items`, () => oneLine(Ink.resolve({ id: 'x', pattern: id, form: 'test-empty', data: {} }, { comp: 'timed' }), 'items'));
}

// 5. Behaviour on stand-in forms (plot gives no steps and never breaks).
Ink.form('test-break', {
  ops: ['relate'], inputs: ['points'], use: 'test', not: 'test', schema: { type: 'object', opt: { k: { type: 'number' } } },
  params: { x: { min: 0, max: 10, default: 0, dec: 1 } }, example: { data: {} },
  compute: (d, p) => ({ nums: { y: { value: p.x * 2, dec: 1, shown: true } }, readout: 'y', steps: [], broken: p.x > 6.25, items: ['a'] }),
  draw(S, box, fig, st) { S.line(box.x, box.y, box.x + 10, box.y, { c: st.role === 'b' ? 'c2' : 'c1' }); },
});
const drawLog = (spec, comp, t) => {
  const r = Ink.resolve(spec, { comp });
  if (!r.ok) throw new Error(r.errors[0]);
  const b = Ink.pattern(spec.pattern).build(r.fig), s = fakeS();
  b.draw(s.S, t == null ? b.dur : t);
  return s.log.join('\n');
};
const brk = { id: 'b', pattern: 'break-it', form: 'test-break', data: {}, params: { x: 9 }, driver: { param: 'x', from: 2, to: 9 } };
check('break-it static: last working 6.2 | broken 9, hatch and c2 on the broken side', () => {
  const log = drawLog(brk, 'static');
  if (!log.includes('val["ok",6.2,')) return 'link does not name 6.2';
  if (!log.includes('val["bad",9,')) return 'link does not name 9';
  if (!/rect.*"fill":"hatch"/.test(log) || !log.includes('"c":"c2"')) return 'no c2 hatch';
  return true;
});
check('break-it timed: no hatch at the start, hatch and a c2 readout at the end', () => {
  if (/"fill":"hatch"/.test(drawLog(brk, 'timed', 0.5))) return 'hatched at t=0.5';
  const end = drawLog(brk, 'timed');
  if (!/"fill":"hatch"/.test(end)) return 'no hatch at the end';
  return /val\["y",18,.*"hero":true.*"c":"c2"/.test(end) ? true : 'end readout is not the c2 hero 18';
});
Ink.form('test-steps', {
  ops: ['calc'], inputs: ['steps'], use: 'test', not: 'test', schema: { type: 'object', opt: { k: { type: 'number' } } },
  params: {}, example: { data: {} },
  compute: () => ({ nums: { s0: { value: 3, dec: 0, shown: true }, s1: { value: 4, dec: 0, shown: true }, tot: { value: 7, dec: 0, shown: true } },
    readout: 'tot', steps: [{ focus: 'a', num: 's0' }, { focus: 'b', num: 's1' }, { focus: 'c', num: 'tot' }], broken: false, items: ['a', 'b', 'c'] }),
  draw(S, box, fig, st) { ['a', 'b', 'c'].forEach((id, i) => { S.rect(box.x + i * 200, box.y, 100, 100, {}); if (st.mark) st.mark(i, box.x + i * 200, box.y); }); },
});
check('worked-calc timed: step results appear during flight and vanish when landed, leaving only the hero total', () => {
  const spec = { id: 'w', pattern: 'worked-calc', form: 'test-steps', data: {} };
  const r = Ink.resolve(spec, { comp: 'timed' }), b = Ink.pattern('worked-calc').build(r.fig);
  const flight = [];
  for (let t = 0; t <= b.dur; t += 0.1) { const s = fakeS(); b.draw(s.S, t); flight.push(s.log.join('\n')); }
  const sawStep = ['val["s0",3,', 'val["s1",4,'].filter((k) => !flight.some((f) => f.includes(k)));
  if (sawStep.length) return 'never showed in flight ' + sawStep.join(' ');
  const end = drawLog(spec, 'timed');
  const left = ['val["s0",3,', 'val["s1",4,'].filter((k) => end.includes(k));
  if (left.length) return 'still on final frame ' + left.join(' ');
  return /val\["tot",7,.*"hero":true/.test(end) ? true : 'total is not the hero';
});
check('worked-calc static: only the hero total is in the readout column (no small step stack)', () => {
  const log = drawLog({ id: 'w', pattern: 'worked-calc', form: 'test-steps', data: {} }, 'static');
  const unwanted = ['val["s0",3,', 'val["s1",4,'].filter((s) => log.includes(s));
  if (unwanted.length) return 'unexpected stack ' + unwanted.join(' ');
  return /val\["tot",7,.*"hero":true/.test(log) ? true : 'total is not the hero';
});
check('follow-one timed: the readout shows the focused step\'s number', () => {
  const spec = { id: 'f', pattern: 'follow-one', form: 'test-steps', data: {} };
  const r = Ink.resolve(spec, { comp: 'timed' }), b = Ink.pattern('follow-one').build(r.fig);
  const seen = new Set();
  for (let t = 0; t <= b.dur; t += 0.1) { const s = fakeS(); b.draw(s.S, t); const m = s.log.join('\n').match(/val\["(\w+)",\d+,[^\n]*"hero":true/); if (m) seen.add(m[1]); }
  return eq([...seen].join(','), 's0,s1,tot');
});

Ink.form('test-overlay', {
  ops: ['compare'], inputs: ['points'], still: 'overlay', use: 'test', not: 'test', schema: { type: 'object', opt: { k: { type: 'number' } } },
  params: { v: { min: 0, max: 10, default: 2, dec: 0 } }, example: { data: {} },
  compute: (d, p) => ({ nums: { v: { value: p.v, dec: 0, shown: true } }, readout: 'v', steps: [], broken: p.v > 6, items: ['a'] }),
  draw(S, box, fig, st) { S.line(box.x, box.y + box.h / 2, box.x + box.w, box.y + box.h / 2, { w: 'hero' }); },
});
check('still:overlay patterns call static draw once across full box with state.trail', () => {
  const calls = [];
  const orig = Ink.formIn;
  Ink.formIn = function (S, fig, box, state) {
    if (fig.spec.form === 'test-overlay') calls.push({ box, trail: state.trail, arrowLabel: state.arrowLabel });
    return orig.apply(this, arguments);
  };
  try {
    for (const [pat, extra, wantTrail] of [
      ['one-driver', { driver: { param: 'v', from: 2, to: 8 } }, 2],
      ['compare-two', { b: { params: { v: 8 } } }, 1],
      ['break-it', { driver: { param: 'v', from: 2, to: 8 } }, 1],
    ]) {
      calls.length = 0;
      const r = Ink.resolve({ id: 'ov', pattern: pat, form: 'test-overlay', data: {}, params: { v: 2 }, ...extra }, { comp: 'static' });
      const b = Ink.pattern(pat).build(r.fig);
      const s = fakeS();
      b.draw(s.S, 0);
      if (calls.length !== 1) return `${pat} called draw ${calls.length} times, expected 1`;
      if (!Array.isArray(calls[0].trail) || calls[0].trail.length !== wantTrail) return `${pat} trail length ${calls[0].trail?.length}, want ${wantTrail}`;
      if (calls[0].box.w < 1600) return `${pat} box width ${calls[0].box.w} not full stage width`;
    }
    return true;
  } finally {
    Ink.formIn = orig;
  }
});

check('hclust-cut and tree pairs fit cleanly in both still and html without leaf-fit issues', () => {
  const hclust = JSON.parse(read('recipes/hclust-cut.json'));
  const tdEx = JSON.parse(read('examples/tree-dendrogram.json'));
  const ttEx = JSON.parse(read('examples/tree-topdown.json'));
  const specs = [
    hclust,
    { ...tdEx, id: 'td-od', pattern: 'one-driver', driver: { param: 'cut', from: 4.6, to: 1 } },
    tdEx,
    ttEx,
    { ...ttEx, id: 'tt-fo', pattern: 'follow-one' },
  ];
  for (const sp of specs) {
    for (const target of ['still', 'html']) {
      const comp = target === 'still' ? 'static' : 'timed';
      const r = Ink.resolve(sp, { target, comp });
      if (!r.ok) return `${sp.id} ${target}: resolve failed: ${r.errors[0]}`;
      const b = Ink.pattern(sp.pattern).build(r.fig);
      const s = fakeS();
      const labels = [];
      const origLabel = s.S.label;
      let issues = [];
      const proxyS = new Proxy(s.S, {
        get(t, k) {
          if (k === 'issue') return (w) => issues.push(w);
          if (k === 'label') return (x, y, str, o) => { labels.push({ str, size: o && o.size }); return origLabel(x, y, str, o); };
          return t[k];
        },
      });
      b.draw(proxyS, comp === 'static' ? 0 : b.dur);
      if (issues.length) return `${sp.id} ${target}: raised issue: ${issues[0]}`;
      if (sp.id === 'hclust-cut' && target === 'html') {
        const leaves = labels.filter((l) => ['cat', 'dog', 'cow', 'pig', 'owl', 'hen'].includes(l.str));
        if (leaves.length !== 6) return `hclust-cut html: expected 6 leaf labels, got ${leaves.length}`;
        if (leaves.some((l) => l.size < 34)) return `hclust-cut html: leaf label below 34 px`;
      }
    }
  }
  return true;
});

check('worked-calc matrix/multiply teach pace: term-by-term math, bias, holds, no readout duplication', () => {
  Ink.form('test-mat-terms', {
    ops: ['calc'], inputs: ['matrix'], stage: 'wide', use: 'test', not: 'test',
    schema: { type: 'object' }, params: {}, example: { data: {} },
    compute: () => ({
      nums: {
        a00: { value: 2, dec: 0, shown: true }, a01: { value: 1, dec: 0, shown: true }, a02: { value: -1, dec: 0, shown: true },
        b00: { value: 1, dec: 0, shown: true }, b10: { value: 2, dec: 0, shown: true }, b20: { value: 0, dec: 0, shown: true },
        bias0: { value: 1, dec: 0, shown: true }, c00: { value: 5, dec: 0, shown: true },
        a10: { value: 0, dec: 0, shown: true }, a11: { value: 1, dec: 0, shown: true }, a12: { value: 2, dec: 0, shown: true },
        bias1: { value: -2, dec: 0, shown: true }, c10: { value: 0, dec: 0, shown: true },
      },
      readout: null,
      items: ['c00', 'c10'],
      steps: [
        {
          focus: [0, 0], num: 'c00',
          terms: [{ aId: 'a00', bId: 'b00', aVal: 2, bVal: 1, aDec: 0, bDec: 0, prod: 2, k: 0 },
                  { aId: 'a01', bId: 'b10', aVal: 1, bVal: 2, aDec: 0, bDec: 0, prod: 2, k: 1 },
                  { aId: 'a02', bId: 'b20', aVal: -1, bVal: 0, aDec: 0, bDec: 0, prod: 0, k: 2 }],
          dot: 4, dotDec: 0, biasId: 'bias0', biasVal: 1, biasDec: 0, total: 5, dec: 0,
        },
        {
          focus: [1, 0], num: 'c10',
          terms: [{ aId: 'a10', bId: 'b00', aVal: 0, bVal: 1, aDec: 0, bDec: 0, prod: 0, k: 0 },
                  { aId: 'a11', bId: 'b10', aVal: 1, bVal: 2, aDec: 0, bDec: 0, prod: 2, k: 1 },
                  { aId: 'a12', bId: 'b20', aVal: 2, bVal: 0, aDec: 0, bDec: 0, prod: 0, k: 2 }],
          dot: 2, dotDec: 0, biasId: 'bias1', biasVal: -2, biasDec: 0, total: 0, dec: 0,
        },
      ],
      broken: false,
    }),
    draw(S, box, fig, st) {
      if (st.cellPos) { st.cellPos(0, box.x + 900, box.y + 100, box.x + 960); st.cellPos(1, box.x + 900, box.y + 200, box.x + 960); }
      S.val('a00', box.x + 100, box.y + 100, {});
      if ((st.cellReveal ?? 2) >= 1) S.val('c00', box.x + 900, box.y + 100, {});
      if ((st.cellReveal ?? 2) >= 2) S.val('c10', box.x + 900, box.y + 200, {});
    },
  });
  const r = Ink.resolve({ id: 'mt', pattern: 'worked-calc', form: 'test-mat-terms', data: {}, motion: 'teach' }, { comp: 'timed' });
  if (!r.ok) return r.errors[0];
  const b = Ink.pattern('worked-calc').build(r.fig);
  if (!(b.dur > 12)) return `expected teach dur > 12 s for 2 steps, got ${b.dur}`;
  if (!Array.isArray(b.holds) || b.holds.length < 2) return `expected declared holds, got ${JSON.stringify(b.holds)}`;
  const logs = [];
  for (let t = 0; t <= b.dur; t += 0.2) { const s = fakeS(); b.draw(s.S, t); logs.push(s.log.join('\n')); }
  const sawCalc = logs.some((l) => l.includes('\\cdot') && l.includes('\\ca{2}') && l.includes('\\cd{1}'));
  const sawBias = logs.some((l) => l.includes('\\cb{1}'));
  if (!sawCalc) return 'never drew product terms on calc line';
  if (!sawBias) return 'never drew bias term on calc line';
  return true;
});

const bad = results.filter(([, m]) => m);
for (const [n, m] of bad) console.log(`FAIL ${n}: ${m}`);
console.log(`${bad.length ? 'FAIL' : 'PASS'} patterns (${results.length - bad.length}/${results.length})`);
process.exit(bad.length ? 1 : 0);
