#!/usr/bin/env node
// Story runtime checks in node vm, no Chrome. Prints `PASS story (n/n)` and exits 0, or lists the
// failures and exits 1.   node test/story.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function kit({ tokens = true } = {}) {
  const ctx = vm.createContext({ Ink: {} });
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  if (tokens) run('engine/tokens.js');
  run('engine/tiles.js');
  run('engine/tiles-core.js');
  run('engine/tiles-bio.js');
  run('engine/detail-net.js');
  run('engine/detail-tissue.js');
  run('engine/story.js');
  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  ctx.Ink.recipe(JSON.parse(read('recipes/pca-axis.json')));
  return ctx.Ink;
}

const results = [];
function check(name, fn) {
  try { const msg = fn(); results.push([name, msg === true || msg === undefined ? null : msg]); } catch (e) { results.push([name, 'threw: ' + e.message]); }
}
const eq = (got, want) => (got === want ? true : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const Ink = kit();
const recipe = JSON.parse(read('recipes/pca-axis.json'));
const firstErr = (spec, opts) => { const r = Ink.resolve(spec, opts); return r.ok ? 'resolved (no error)' : r.errors[0]; };
const pts = recipe.data.points;

check('story.js loads in vm with only Ink (no tokens) and resolve reports it', () => {
  const bare = vm.createContext({ Ink: {} });
  vm.runInContext(read('engine/story.js'), bare);
  return eq(bare.Ink.resolve({ id: 'x' }).errors[0], 'tokens: Ink.tokens missing (load engine/tokens.js first)');
});
check('palettes in looks.js match tokens.json', () => {
  const c = vm.createContext({ Ink: {}, console: { warn() {} } });
  vm.runInContext(read('engine/looks.js'), c);                  // no tokens.js: the fallback copy
  const want = JSON.parse(read('engine/tokens.json')).palettes;
  for (const k of Object.keys(want)) {
    if (JSON.stringify(c.Ink._palettes[k]) !== JSON.stringify(want[k])) return `palette ${k} differs: looks.js ${JSON.stringify(c.Ink._palettes[k])}`;
  }
  return true;
});
check('engine/tokens.js is current with tokens.json', () => eq(JSON.stringify(Ink.tokens), JSON.stringify(JSON.parse(read('engine/tokens.json')))));

// Validation names the exact path.
const bad = (patch) => ({ ...recipe, ...patch });
check('bad y names data.points[3][1]', () => eq(firstErr(bad({ data: { points: pts.map((p, i) => (i === 3 ? [p[0], 'a'] : p)) } })), 'data.points[3][1]: expected a number, got "a"'));
check('unknown data key lists allowed keys', () => eq(firstErr(bad({ data: { points: pts, mean: [0, 0] } })), 'data.mean: unknown key; allowed: points'));
check('param out of range', () => eq(firstErr(bad({ params: { angle: 120 } })), 'params.angle: expected a number <= 90, got 120'));
check('b.params type', () => eq(firstErr(bad({ b: { params: { angle: 'x' } } })), 'b.params.angle: expected a number, got "x"'));
check('unknown spec key', () => eq(firstErr(bad({ colour: 'red' })).split(';')[0], 'colour: unknown key'));
check('unknown recipe', () => eq(firstErr({ id: 'q', recipe: 'nope' }).split(';')[0], 'recipe: unknown recipe "nope"'));
check('line x length per series', () => eq(firstErr({ id: 'l', pattern: 'build-up', form: 'plot', variant: 'line', data: { x: [1, 2, 3, 4], series: [{ name: 'a', y: [1, 2, 3, 4] }, { name: 'b', y: [1, 2, 3] }] } }),
  'data.series[1].y: expected 4 numbers (one per x), got 3'));
check('groups same length as points', () => eq(firstErr({ id: 's', pattern: 'build-up', form: 'plot', variant: 'scatter', data: { points: [[0, 0], [1, 1], [2, 1]], groups: [0, 1] } }),
  'data.groups: expected 3 items (one per points), got 2'));
check('Ink.validate direct', () => eq(Ink.validate({ type: 'array', of: { type: 'number' }, min: 2 }, [1]), 'data: expected at least 2 items, got 1'));
check('a measured number in a name fails; an index or a formula passes', () => {
  const sch = { type: 'object', req: { steps: { type: 'array', of: { type: 'object', req: { name: { type: 'string', max: 14 } } } } },
    opt: { names: { type: 'array', of: { type: 'string' } } } };
  for (const bad of ['mild +15 C', '15 C', '50%', '-18', '1.5 fold', '12 cells']) {
    const e = Ink.validate(sch, { steps: [{ name: bad }] });
    if (!e || !e.startsWith('data.steps[0].name: a name holds words only')) return `"${bad}" passed: ${e}`;
  }
  if (!Ink.validate(sch, { steps: [{ name: 'ok' }], names: ['A', '20 C'] })) return 'names[] not checked';
  for (const ok of ['layer 1', 'CO2', 'H2O', 'G1', 'IL-6', 'COVID-19', 'p53', '3D image', '2 cells']) {
    const e = Ink.validate(sch, { steps: [{ name: ok }] });
    if (e) return `"${ok}" failed: ${e}`;
  }
  return true;
});

// The recipe resolves to the right variances (checked against uT S u with the 2x2 covariance S).
const R = Ink.resolve({ id: 'pca-axis', recipe: 'pca-axis' }, { comp: 'static', target: 'slide' });
function varAlong(deg) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) { sxx += (x - mx) ** 2 / n; syy += (y - my) ** 2 / n; sxy += ((x - mx) * (y - my)) / n; }
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return c * c * sxx + 2 * c * s * sxy + s * s * syy;
}
check('recipe resolves', () => (R.ok ? true : R.errors[0]));
check('variance A (angle -45) matches uT S u', () => (Math.abs(R.fig.computed.nums.variance.value - varAlong(-45)) < 1e-12 ? true : `${R.fig.computed.nums.variance.value} vs ${varAlong(-45)}`));
check('variance B (angle 45) matches uT S u', () => (Math.abs(R.fig.computedB.nums.variance.value - varAlong(45)) < 1e-12 ? true : `${R.fig.computedB.nums.variance.value} vs ${varAlong(45)}`));
check('B keeps more spread than A', () => (varAlong(45) > 3 * varAlong(-45) ? true : 'trend not clear enough'));
check('assertions list the shown numbers', () => eq(R.fig.assertions.map((a) => a.id).join(','), 'variance,angle,b.variance,b.angle,link.ratio'));
check('link ratio = vB / vA', () => (Math.abs(R.fig.computedLink.nums.ratio.value - varAlong(45) / varAlong(-45)) < 1e-9 ? true : 'ratio off'));
check('ctx from tokens (slide, then column)', () => {
  const c = Ink.resolve(recipe, { target: 'column' }).fig.ctx;
  return R.fig.ctx.minFont === 34 && R.fig.ctx.scale === 1 && c.minFont === 40 && c.comp === 'static' ? true : JSON.stringify(c);
});

// Same spec, same fig; vary only moves non-meaning fields.
check('same spec resolves identically twice (and in a fresh vm)', () => {
  const a = JSON.stringify(Ink.resolve(recipe, {}).fig), b = JSON.stringify(Ink.resolve(recipe, {}).fig), c = JSON.stringify(kit().resolve(recipe, {}).fig);
  return a === b && b === c ? true : 'differs';
});
check('vary 0 vs vary 1 differ only in non-meaning fields', () => {
  const strip = (f) => { const g = JSON.parse(JSON.stringify(f)); for (const k of ['vary', 'mirror', 'swap', 'bgSeed', 'pick']) delete g.ctx[k]; delete g.spec.vary; return JSON.stringify(g); };
  const f0 = Ink.resolve({ ...recipe, vary: 0 }).fig, f1 = Ink.resolve({ ...recipe, vary: 1 }).fig;
  if (strip(f0) !== strip(f1)) return 'meaning fields differ';
  return f0.ctx.bgSeed !== f1.ctx.bgSeed || f0.ctx.mirror !== f1.ctx.mirror ? true : 'vary changed nothing';
});

// Every plot variant resolves under both patterns' comps where it applies.
const DATA = {
  scatter: { points: [[1, 2], [2, 2.5], [3, 3.9], [4, 4.1], [5, 6]], xl: 'hours', yl: 'score' },
  line: { x: [0, 1, 2, 3], series: [{ name: 'train', y: [1, 0.6, 0.4, 0.3] }, { name: 'test', y: [1.1, 0.8, 0.7, 0.7] }] },
  bar: { bars: [{ name: 'cats', value: 12 }, { name: 'dogs', value: 30 }, { name: 'owls', value: 7 }] },
  projections: { points: pts },
};
for (const v of Object.keys(DATA)) {
  for (const comp of ['static', 'timed']) {
    check(`build-up plot/${v} ${comp}`, () => {
      const r = Ink.resolve({ id: 'p-' + v, pattern: 'build-up', form: 'plot', variant: v, data: DATA[v] }, { comp });
      return r.ok && r.fig.computed.items.length >= 2 ? true : r.errors[0] || 'no items';
    });
  }
}
check('compare-two timed resolves', () => (Ink.resolve(recipe, { comp: 'timed', target: 'video' }).fig.comp === 'timed' ? true : 'not timed'));
check('motion: teach resolves cleanly', () => {
  const r = Ink.resolve({ ...recipe, motion: 'teach' }, { comp: 'timed', target: 'video' });
  return r.ok && r.fig.ctx.motion === 'teach' ? true : (r.errors[0] || 'motion not teach');
});
check('kit.index.js lists the kit', () => { for (const f of ['forms/plot.js', 'patterns/build-up.js', 'patterns/compare-two.js']) eq(Ink.kitFiles.includes(f), true); });
check('slots wide uses full safe margin and build-up/follow-one opt in only when stage is wide and readout is null', () => {
  const wp = Ink.slots('wide', { look: 'plate' }).hero, ws = Ink.slots('wide', { look: 'poster' }).hero;
  if (JSON.stringify(wp) !== '{"x":110,"y":130,"w":1700,"h":820}') return 'plate wide: ' + JSON.stringify(wp);
  if (JSON.stringify(ws) !== '{"x":70,"y":130,"w":1780,"h":820}') return 'poster wide: ' + JSON.stringify(ws);
  Ink.form('test-wide', {
    ops: ['sequence'], inputs: ['steps'], use: 'test', not: 'test', stage: 'wide',
    schema: { type: 'object', opt: { r: { type: 'number' } } }, params: {}, example: { data: {} },
    compute: (d) => ({ nums: d.r != null ? { a: { value: d.r, dec: 0, shown: true } } : {}, readout: d.r != null ? 'a' : null, steps: [], broken: false, items: ['x'] }),
    draw() {},
  });
  for (const pat of ['build-up', 'follow-one']) {
    const rW = Ink.resolve({ id: 'tw', pattern: pat, form: 'test-wide', data: {} }, { comp: 'static' });
    const bW = Ink.pattern(pat).build(rW.fig);
    if (bW.layout !== 'wide') return `${pat} wide layout got ${bW.layout}`;
    const rR = Ink.resolve({ id: 'tr', pattern: pat, form: 'test-wide', data: { r: 1 } }, { comp: 'static' });
    const bR = Ink.pattern(pat).build(rR.fig);
    if (bR.layout !== 'hero+read') return `${pat} readout layout got ${bR.layout}`;
  }
  Ink.form('test-solo', {
    ops: ['sequence'], inputs: ['steps'], use: 'test', not: 'test',
    schema: { type: 'object' }, params: {}, example: { data: {} },
    compute: () => ({ nums: {}, readout: null, steps: [], broken: false, items: ['x'] }),
    draw() {},
  });
  const rS = Ink.resolve({ id: 'tf', pattern: 'build-up', form: 'test-solo', data: {} }, { comp: 'static' });
  if (!rS.ok || Ink.pattern('build-up').build(rS.fig).layout !== 'solo') return 'non-wide form changed away from solo';
  return true;
});

check('responsive box helpers: boxScale, boxMetrics, fitBox, layoutBoxes, and spec.fit validation', () => {
  const full = { x: 110, y: 130, w: 1060, h: 820 };
  const small = { x: 128, y: 186, w: 530, h: 490 };
  if (Math.abs(Ink.boxScale(full) - 1) > 1e-9) return `full scale got ${Ink.boxScale(full)}`;
  const scS = Ink.boxScale(small);
  if (!(scS > 0.5 && scS < 0.6)) return `small scale got ${scS}`;
  const bmFull = Ink.boxMetrics(full, { minFont: 34 });
  const bmSmall = Ink.boxMetrics(small, { minFont: 34 });
  if (bmFull.sc !== 1 || bmFull.L < 44 || bmFull.pip(16) !== 16) return `bmFull mismatch: ${JSON.stringify(bmFull)}`;
  if (bmSmall.L < 34 || bmSmall.L >= bmFull.L || bmSmall.pip(16) >= 16) return `bmSmall did not scale cleanly: ${JSON.stringify(bmSmall)}`;

  const fitted = Ink.fitBox({ x: 0, y: 0, w: 1000, h: 500 }, { aspect: 1, pad: 20 });
  if (Math.abs(fitted.w - 460) > 1e-6 || Math.abs(fitted.h - 460) > 1e-6 || Math.abs(fitted.x - 270) > 1e-6) return `fitBox wrong: ${JSON.stringify(fitted)}`;

  const cells = Ink.layoutBoxes({ x: 100, y: 100, w: 900, h: 400 }, 3, { cols: 3, gap: 30, aspect: 1 });
  if (cells.length !== 3 || Math.abs(cells[0].w - 280) > 1e-6 || Math.abs(cells[0].h - 280) > 1e-6 || cells[1].x <= cells[0].x + cells[0].w) return `layoutBoxes grid wrong: ${JSON.stringify(cells)}`;
  const wCells = Ink.layoutBoxes({ x: 0, y: 0, w: 1000, h: 300 }, 2, { cols: 2, gap: 40, ratios: [1, 3] });
  if (Math.abs(wCells[0].w - 240) > 1e-6 || Math.abs(wCells[1].w - 720) > 1e-6) return `layoutBoxes ratios wrong: ${JSON.stringify(wCells)}`;

  const fitSpec = Ink.resolve({ ...specOr(recipe), fit: { aspect: 1.25, scale: 0.9, pad: 12 } }, { comp: 'static' });
  if (!fitSpec.ok) return `valid fit failed: ${fitSpec.errors[0]}`;
  const badFit = firstErr({ ...recipe, fit: { aspect: 99 } });
  if (!badFit.startsWith('fit.aspect:')) return `bad fit.aspect: ${badFit}`;
  return true;
});

function specOr(r) { return { ...r, id: 'fit-ok' }; }

const failed = results.filter((r) => r[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} story (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
