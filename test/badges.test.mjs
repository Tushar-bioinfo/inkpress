#!/usr/bin/env node
// Badge checks: ordered figures (blocks, flow, vectors/add) build cleanly as stills, report Ink.ordered(fig) === true,
// and emit zero Ink.badge calls; non-ordered figures preserve build-up/follow-one step badges where marks are reported.
//   node test/badges.test.mjs
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadKit, loadSpecInput } from '../cli/kit.mjs';
import { resolveTour } from '../cli/tour.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function instrumentedKit() {
  const ctx = vm.createContext({ Ink: {}, Math, Number, String, Array, Object, Boolean, JSON, Set, Map });
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  run('engine/tokens.js');
  run('engine/story.js');

  let badgeCalls = 0;
  const origBadge = ctx.Ink.badge;
  ctx.Ink.badge = function (...args) {
    badgeCalls++;
    return origBadge.apply(this, args);
  };

  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  for (const f of ['engine/tiles.js', 'engine/tiles-core.js', 'engine/tiles-bio.js', 'engine/detail-net.js', 'engine/detail-tissue.js', 'engine/tour.js']) run(f);

  const scenes = {};
  ctx.Ink.scene = (def) => { scenes[def.id] = def; return def; };
  ctx.Ink.look = () => ({ title: () => {} });

  return {
    Ink: ctx.Ink,
    scenes,
    getBadgeCalls: () => badgeCalls,
    resetBadgeCalls: () => { badgeCalls = 0; },
  };
}

function makeProbeS() {
  return {
    look: { id: 'plate', fonts: { display: 'sans-serif', label: 'sans-serif', num: 'sans-serif', hand: 'sans-serif' } },
    pal: { dark: false },
    g(o, fn) { if (typeof o === 'function') { fn = o; } if (fn) fn(); },
    dim: (f, fn) => fn && fn(),
    hero: (fn) => fn(),
    clip: (b, fn) => fn(),
    withNums: (cc, fn) => fn(),
    issue() {},
    line() {}, arrow() {}, rect() {}, circle() {}, dot() {}, ring() {}, wedge() {}, arc() {}, wave() {},
    brace: (_1, _2, y) => [0, y],
    bar() {}, path() {}, poly() {}, part() {}, sticker() {},
    label: (x, y) => ({ x, y, w: 40, h: 40 }),
    tag: (x, y) => ({ x, y, w: 40, h: 40 }),
    note: (x, y) => ({ x, y, w: 40, h: 40 }),
    math() {},
    num: (x, y) => ({ x, y, w: 40, h: 40 }),
    val: (id, x, y) => ({ x, y, w: 40, h: 40 }),
    axes: (cfg) => ({ px: (v) => cfg.x, py: (v) => cfg.y, curve() {}, area() {}, dot() {} }),
    table() {},
    tw: (t, a, b) => Math.max(0, Math.min(1, (t - a) / ((b - a) || 1e-9))),
    mix: (a, b, p) => a + (b - a) * p,
    clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    enter: (t, a, d) => Math.max(0, Math.min(1, (t - a) / (d || 0.4))),
    pulse: () => 0,
    key: () => 1,
    rnd: () => 0.5,
    data: (h) => 'data:' + h,
  };
}

const TARGET_SPECS = [];
for (const dir of ['examples', 'recipes']) {
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => x.endsWith('.json')).sort()) {
    const rel = `${dir}/${f}`;
    const raw = JSON.parse(read(rel));
    if (['blocks', 'vectors', 'flow'].includes(raw.form)) {
      TARGET_SPECS.push({ label: rel, raw, specArg: dir === 'recipes' ? raw.id : rel });
    }
  }
}

const results = [];
function check(name, fn) {
  try {
    const msg = fn();
    results.push([name, msg === true || msg === undefined ? null : String(msg)]);
  } catch (e) {
    results.push([name, `threw: ${e.message}`]);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-badges-test-'));

try {
  // 1. Ink.ordered & badge counting across all blocks, vectors, and flow specs + tours.
  check('ordered blocks, flow, and vectors/add figs declare Ink.ordered and emit zero Ink.badge calls', () => {
    const vmKit = instrumentedKit();
    const { Ink } = vmKit;
    for (const item of TARGET_SPECS) {
      const r = Ink.resolve(item.raw, { comp: 'static', target: 'still' });
      assert(r.ok, `${item.label}: ${r.errors[0]}`);
      const wantOrdered = r.fig.form.id === 'blocks' || r.fig.form.id === 'flow' || (r.fig.form.id === 'vectors' && r.fig.variant === 'add');
      assert(Ink.ordered(r.fig) === wantOrdered, `${item.label}: Ink.ordered=${Ink.ordered(r.fig)}, expected ${wantOrdered}`);

      const built = Ink.pattern(r.fig.spec.pattern).build(r.fig);
      vmKit.resetBadgeCalls();
      built.draw(makeProbeS(), 0);
      if (wantOrdered) {
        assert(vmKit.getBadgeCalls() === 0, `${item.label} (static ${r.fig.spec.pattern}) called Ink.badge ${vmKit.getBadgeCalls()} times`);
      }
      if (r.fig.form.id === 'vectors' && r.fig.variant === 'add') {
        for (const pat of ['build-up', 'follow-one']) {
          const rPat = Ink.resolve({ ...item.raw, pattern: pat }, { comp: 'static', target: 'still' });
          assert(rPat.ok, `${item.label} ${pat}: ${rPat.errors[0]}`);
          const bPat = Ink.pattern(pat).build(rPat.fig);
          vmKit.resetBadgeCalls();
          bPat.draw(makeProbeS(), 0);
          assert(vmKit.getBadgeCalls() === 0, `${item.label} (${pat}) called Ink.badge ${vmKit.getBadgeCalls()} times`);
        }
      }
    }
    return true;
  });

  // 2. Both tours at their overview & final frames emit zero Ink.badge calls.
  check('autoencoder-tour and dogma-tour overviews emit zero Ink.badge calls', () => {
    const cliKit = loadKit({ libraryDir: path.join(TMP, 'cli-lib') });
    const vmKit = instrumentedKit();
    for (const id of ['autoencoder-tour', 'dogma-tour']) {
      const tr = resolveTour(loadSpecInput(id, cliKit), { kit: cliKit, format: 'still' });
      assert(tr.ok, `${id} resolveTour failed: ${tr.msg}`);
      assert(tr.tour.frames[0].kind === 'overview', `${id} frame 0 not overview`);
      const last = tr.tour.frames[tr.tour.frames.length - 1];
      assert(last.kind === 'final', `${id} last frame not final`);

      for (const fr of [tr.tour.frames[0], tr.tour.frames[1], last]) {
        const sid = `${id}-${fr.index}`;
        vmKit.resetBadgeCalls();
        vmKit.Ink.tourFrameScene(sid, tr.tour.payload, fr, { comp: 'static', target: 'still' });
        vmKit.scenes[sid].draw(makeProbeS(), 0);
        assert(vmKit.getBadgeCalls() === 0, `${id} frame ${fr.index} (${fr.kind}) emitted ${vmKit.getBadgeCalls()} Ink.badge calls`);
      }
    }
    return true;
  });

  // 3. Wave 3 locked plot/line still keeps its static step badges, while plot/scatter and plot/projections
  //    intentionally stay quiet (0 badges) in static frames (and latent-code stays unordered).
  check('plot/line keeps static step badges while scatter/projections stay quiet and latent-code is unordered', () => {
    const vmKit = instrumentedKit();
    const lat = JSON.parse(read('recipes/latent-code.json'));
    const rLat = vmKit.Ink.resolve(lat, { comp: 'static', target: 'still' });
    assert(rLat.ok, `latent-code resolve: ${rLat.errors[0]}`);
    assert(vmKit.Ink.ordered(rLat.fig) === false, 'latent-code (plot build-up) must not be ordered');

    for (const [rel, wantMin, wantMax] of [
      ['examples/plot-projections.json', 0, 0],
      ['examples/plot-scatter.json', 0, 0],
      ['examples/plot-line.json', 2, Infinity],
    ]) {
      const raw = JSON.parse(read(rel));
      const r = vmKit.Ink.resolve(raw, { comp: 'static', target: 'still' });
      assert(r.ok, `${rel}: ${r.errors[0]}`);
      assert(vmKit.Ink.ordered(r.fig) === false, `${rel} should not be ordered`);
      const built = vmKit.Ink.pattern(r.fig.spec.pattern).build(r.fig);
      vmKit.resetBadgeCalls();
      built.draw(makeProbeS(), 0);
      const got = vmKit.getBadgeCalls();
      assert(got >= wantMin && got <= wantMax, `${rel} static step badges: got ${got}, expected [${wantMin}, ${wantMax}]`);
    }
    return true;
  });

  // 4. Real CLI builds as still across every blocks, vectors, flow example & recipe plus both tours' overview frames.
  check('every blocks, vectors, and flow example/recipe plus both tours build cleanly as still', () => {
    const outDir = path.join(TMP, 'stills');
    const libDir = path.join(TMP, 'lib');
    fs.mkdirSync(outDir, { recursive: true });
    let seq = 0;

    for (const item of TARGET_SPECS) {
      const stDir = path.join(TMP, `st-${++seq}`);
      const outPng = path.join(outDir, `${item.raw.id}.png`);
      const r = cp.spawnSync(BIN, ['build', item.specArg, '--format', 'still', '--out', outPng], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, INK_ALL_FAILS: '1', INKPRESS_STATE_DIR: stDir, INKPRESS_LIBRARY: libDir },
      });
      assert(r.status === 0, `${item.label} build failed: ${r.stdout} ${r.stderr}`);
      assert(fs.existsSync(outPng) && fs.statSync(outPng).size > 2000, `${item.label} missing PNG ${outPng}`);
    }

    for (const id of ['autoencoder-tour', 'dogma-tour']) {
      const stDir = path.join(TMP, `st-${++seq}`);
      const tourDir = path.join(outDir, id);
      const r = cp.spawnSync(BIN, ['build', id, '--format', 'still', '--out', tourDir], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, INK_ALL_FAILS: '1', INKPRESS_STATE_DIR: stDir, INKPRESS_LIBRARY: libDir },
      });
      assert(r.status === 0, `${id} tour still failed: ${r.stdout} ${r.stderr}`);
      const ovPng = path.join(tourDir, `${id}-00.png`);
      assert(fs.existsSync(ovPng) && fs.statSync(ovPng).size > 2000, `${id} missing overview PNG ${ovPng}`);
    }
    return true;
  });
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}

const failed = results.filter((x) => x[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} badges (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
