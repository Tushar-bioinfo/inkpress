#!/usr/bin/env node
// Tour tests: validation rules, partBoxes for blocks+flow, camera end-centre <= 4 px, timeline sum, slide/still order, CLI end-to-end.
//   node test/tour.test.mjs
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKit, loadSpecInput } from '../cli/kit.mjs';
import { resolveTour } from '../cli/tour.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-tour-test-'));
const STATE_DIR = path.join(TMP, 'state');
const LIB_DIR = path.join(TMP, 'lib');
const PROF_PATH = path.join(TMP, 'profile.json');

const kit = loadKit({ libraryDir: LIB_DIR });
const Ink = kit.Ink;

function runInk(args, extraEnv = {}) {
  return cp.spawnSync(BIN, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: STATE_DIR,
      INKPRESS_LIBRARY: LIB_DIR,
      INKPRESS_PROFILE: PROF_PATH,
      ...extraEnv,
    },
  });
}

const results = [];
function check(name, fn) {
  try {
    const out = fn();
    results.push([name, out === true || out === undefined ? null : String(out)]);
  } catch (err) {
    results.push([name, `threw: ${err.message}`]);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

// 1. Part boxes exist for every part of blocks & flow examples and recipes + camera lands within 4 px of stage centre.
const TARGET_FIGS = [
  'examples/blocks.json', 'autoencoder', 'instanseg', 'next-word', 'law',
  'examples/flow-row.json', 'examples/flow-snake.json', 'examples/flow-cycle.json',
  'central-dogma', 'cell-cycle', 'pcr-doubling',
];
check('partBoxes cover every part of all blocks and flow figures, and camera centres <= 4 px of (960, 540)', () => {
  const SCX = Ink.tokens.stage.w * 0.5, SCY = Ink.tokens.stage.h * 0.5;
  for (const ref of TARGET_FIGS) {
    const raw = ref.endsWith('.json')
      ? JSON.parse(fs.readFileSync(path.join(ROOT, ref), 'utf8'))
      : { id: ref, recipe: ref };
    const r = Ink.resolve(raw, { comp: 'static', target: 'slide' });
    assert(r.ok, `${ref} resolve failed: ${r.errors[0]}`);
    const layout = r.fig.computed.readout ? 'hero+read' : (r.fig.form.stage === 'wide' ? 'wide' : 'solo');
    const heroBox = Ink.slots(layout, r.fig.ctx).hero;
    const parts = Ink.partBoxes(r.fig, heroBox);
    assert(parts.length === r.fig.computed.items.length, `${ref} expected ${r.fig.computed.items.length} parts, got ${parts.length}`);
    for (const p of parts) {
      assert(p.name && p.name.length > 0, `${ref} part ${p.id} missing name`);
      assert(p.box && p.box.w > 10 && p.box.h > 10, `${ref} part ${p.name} empty box: ${JSON.stringify(p.box)}`);
      const c0 = Ink.tourCamera(p.box, 0);
      assert(c0.scale === 1 && c0.tx === 0 && c0.ty === 0, `${ref} part ${p.name} p=0 not identity: ${JSON.stringify(c0)}`);
      const c1 = Ink.tourCamera(p.box, 1);
      const pcx = p.box.x + p.box.w * 0.5, pcy = p.box.y + p.box.h * 0.5;
      const gx = c1.scale * pcx + c1.tx, gy = c1.scale * pcy + c1.ty;
      const err = Math.hypot(gx - SCX, gy - SCY);
      assert(err <= 4, `${ref} part ${p.name} camera end centre error ${err.toFixed(2)} px > 4 px`);
    }
  }
  return true;
});

// 2. Validation rules: unknown `at`, > 4 stops, stop failure prefixed by stop name, nested tour refused, > 90 s refused, numeric `at`, forced look/pal.
check('tour spec validation enforces all 5 failure rules, numeric at, and overview look/pal forcing', () => {
  // Unknown `at`
  const badAtPath = path.join(TMP, 'bad-at.json');
  fs.writeFileSync(badAtPath, JSON.stringify({
    id: 'bad-at',
    tour: { overview: 'autoencoder', stops: [{ at: 'bogus', fig: 'latent-code' }] },
  }));
  const rAt = runInk(['build', badAtPath, '--format', 'still', '--out', path.join(TMP, 'out-at')]);
  const lineAt = rAt.stdout.trim();
  assert(
    rAt.status === 1 && lineAt === 'FAIL bad-at | tour: no part named "bogus" in autoencoder (parts: image, encoder, latent, decoder, rebuilt) | fix: use one of those',
    `unknown at line: ${lineAt}`,
  );

  // > 4 stops
  const tooMany = resolveTour({
    kind: 'tour',
    id: 'five-stops',
    specDir: TMP,
    spec: {
      id: 'five-stops',
      tour: {
        overview: 'autoencoder',
        stops: [
          { at: 'image', fig: 'latent-code' },
          { at: 'encoder', fig: 'encoder-layer' },
          { at: 'latent', fig: 'latent-code' },
          { at: 'decoder', fig: 'encoder-layer' },
          { at: 'rebuilt', fig: 'latent-code' },
        ],
      },
    },
  }, { kit, format: 'video' });
  assert(!tooMany.ok && tooMany.fix === '4 stops at most; make a second tour for the rest', `>4 stops: ${JSON.stringify(tooMany)}`);

  // Stop fails its own check -> usual FAIL line prefixed with stop's name (Stage 1 schema + Stage 2 lint)
  const badStopFig = path.join(TMP, 'bad-stop-fig.json');
  fs.writeFileSync(badStopFig, JSON.stringify({
    id: 'bad-stop-fig',
    pattern: 'build-up',
    form: 'matrix',
    variant: 'multiply',
    data: { a: [[1, 2], [3, 4]], b: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] },
  }));
  const badStopTour = path.join(TMP, 'bad-stop-tour.json');
  fs.writeFileSync(badStopTour, JSON.stringify({
    id: 'bad-stop-tour',
    tour: { overview: 'autoencoder', stops: [{ at: 'encoder', fig: badStopFig }] },
  }));
  const rStop = runInk(['build', badStopTour, '--format', 'still', '--out', path.join(TMP, 'out-bad-stop')], {
    INKPRESS_STATE_DIR: path.join(TMP, 'st-bad-stop'),
  });
  assert(rStop.status === 1 && rStop.stdout.trim().startsWith('encoder: FAIL bad-stop-fig | '), `bad stop line: ${rStop.stdout}`);

  // Stage 2 Chrome lint failure on a stop also yields `<stopName>: FAIL <stopId> | ...`
  const lintStopFig = path.join(TMP, 'lint-stop-fig.json');
  fs.writeFileSync(lintStopFig, JSON.stringify({
    id: 'lint-stop-fig',
    pattern: 'one-driver',
    form: 'vectors',
    variant: 'plane',
    data: {
      vectors: [
        { x: 1, y: 1, name: 'Alpha vector label' },
        { x: 1, y: 1.01, name: 'Beta vector label' },
      ],
    },
  }));
  const lintStopTour = path.join(TMP, 'lint-stop-tour.json');
  fs.writeFileSync(lintStopTour, JSON.stringify({
    id: 'lint-stop-tour',
    tour: { overview: 'autoencoder', stops: [{ at: 'encoder', fig: lintStopFig }] },
  }));
  const rLintStop = runInk(['build', lintStopTour, '--format', 'still', '--out', path.join(TMP, 'out-lint-stop')], {
    INKPRESS_STATE_DIR: path.join(TMP, 'st-lint-stop'),
  });
  assert(rLintStop.status === 1 && rLintStop.stdout.trim().startsWith('encoder: FAIL lint-stop-fig | '), `lint stop line: ${rLintStop.stdout}`);

  // Nested tour refused
  const nested = resolveTour({
    kind: 'tour',
    id: 'nested',
    specDir: TMP,
    spec: {
      id: 'nested',
      tour: { overview: 'autoencoder', stops: [{ at: 'encoder', fig: 'dogma-tour' }] },
    },
  }, { kit, format: 'html' });
  assert(!nested.ok && /itself a tour/.test(nested.msg), `nested tour: ${JSON.stringify(nested)}`);

  // Video length > 90 s refused (4 stops of 4x4 worked-calc matrix multiply -> ~150 s > 90 s)
  const longStopPath = path.join(TMP, 'long-stop.json');
  fs.writeFileSync(longStopPath, JSON.stringify({
    id: 'long-stop',
    pattern: 'worked-calc',
    form: 'matrix',
    variant: 'multiply',
    data: {
      a: [[1, 0, 2, 1], [0, 1, 1, 2], [2, 1, 0, 1], [1, 2, 1, 0]],
      b: [[1, 2, 0, 1], [0, 1, 2, 1], [1, 0, 1, 2], [2, 1, 1, 0]],
    },
    motion: 'step',
  }));
  const longTour = resolveTour({
    kind: 'tour',
    id: 'too-long',
    specDir: TMP,
    spec: {
      id: 'too-long',
      tour: {
        overview: 'autoencoder',
        intro: 'build',
        stops: [
          { at: 'image', fig: longStopPath },
          { at: 'encoder', fig: longStopPath },
          { at: 'latent', fig: longStopPath },
          { at: 'decoder', fig: longStopPath },
        ],
      },
    },
  }, { kit, format: 'video' });
  assert(!longTour.ok && /90 s/.test(longTour.msg) && /fewer stops/.test(longTour.fix), `>90s tour: ${JSON.stringify(longTour)}`);

  // 1-based numeric `at` + forced look/pal from overview onto stop
  const ovPoster = path.join(TMP, 'ov-poster.json');
  const ae = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'autoencoder.json'), 'utf8'));
  ae.id = 'ov-poster';
  ae.look = 'poster';
  ae.pal = 'night';
  fs.writeFileSync(ovPoster, JSON.stringify(ae));
  const stopRose = path.join(TMP, 'stop-rose.json');
  const lc = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'latent-code.json'), 'utf8'));
  lc.id = 'stop-rose';
  lc.look = 'plate';
  lc.pal = 'rose';
  fs.writeFileSync(stopRose, JSON.stringify(lc));
  const trForced = resolveTour({
    kind: 'tour',
    id: 'num-at',
    specDir: TMP,
    spec: {
      id: 'num-at',
      look: 'plate',
      pal: 'rose',
      tour: { overview: ovPoster, stops: [{ at: 3, fig: stopRose }] },
    },
  }, { kit, format: 'html' });
  assert(trForced.ok, `numeric at + forced failed: ${JSON.stringify(trForced)}`);
  assert(trForced.tour.stops[0].partName === 'latent', `at:3 picked ${trForced.tour.stops[0].partName}`);
  assert(trForced.tour.stops[0].spec.look === 'poster' && trForced.tour.stops[0].spec.pal === 'night', `look/pal not forced: ${trForced.tour.stops[0].spec.look}/${trForced.tour.stops[0].spec.pal}`);
  return true;
});

// 3. Timeline math equals exact sum of its parts + frame orders for still/slide/page.
check('tourTimeline total equals sum of its parts and tourFrames matches 2K + 2 order', () => {
  const manual = Ink.tourTimeline({ introDur: 5.5, stops: [{ dur: 7.2 }, { dur: 6.8 }] });
  const expectedDur = 5.5 + 1.2 + (0.9 + 7.2 + 1.0 + 0.9) + (0.9 + 6.8 + 1.0 + 0.9) + 1.5;
  assert(Math.abs(manual.dur - expectedDur) < 1e-9, `manual dur ${manual.dur} != ${expectedDur}`);
  const segSum = manual.segments.reduce((s, x) => s + x.dur, 0);
  assert(Math.abs(segSum - manual.dur) < 1e-9, `segment sum ${segSum} != ${manual.dur}`);

  for (const id of ['autoencoder-tour', 'dogma-tour']) {
    const tr = resolveTour(loadSpecInput(id, kit), { kit, format: 'video' });
    assert(tr.ok, `${id}: ${tr.msg}`);
    const tl = tr.tour.timeline;
    const sum = tl.segments.reduce((s, x) => s + x.dur, 0);
    assert(Math.abs(sum - tl.dur) < 1e-9 && tl.dur <= 90, `${id} sum=${sum} dur=${tl.dur}`);
    const frames = tr.tour.frames;
    const K = tr.tour.stops.length;
    assert(frames.length === 2 * K + 2, `${id} expected ${2 * K + 2} frames, got ${frames.length}`);
    assert(frames[0].kind === 'overview' && frames[0].seen.length === 0, `${id} frame 0 bad`);
    for (let k = 0; k < K; k++) {
      assert(frames[2 * k + 1].kind === 'focus' && frames[2 * k + 1].stopIndex === k && frames[2 * k + 1].seen.length === k, `${id} focus ${k} bad`);
      assert(frames[2 * k + 2].kind === 'stop' && frames[2 * k + 2].stopIndex === k, `${id} stop ${k} bad`);
    }
    assert(frames[2 * K + 1].kind === 'final' && frames[2 * K + 1].seen.length === K, `${id} final bad`);
  }
  return true;
});

// 4. Card and chooser (`ink card tour` <= 25 lines, `ink pick` prints TOUR line on blocks & flow).
check('ink card tour (<= 25 lines) and ink pick TOUR prompt on blocks & flow', () => {
  const card = runInk(['card', 'tour']);
  assert(card.status === 0, `card exit ${card.status}: ${card.stdout}`);
  const cLines = card.stdout.trim().split('\n');
  assert(cLines.length <= 25, `card has ${cLines.length} lines > 25`);
  assert(card.stdout.includes('the topic has parts and one or more of them needs a closer look: an architecture, a pipeline, a cycle'), 'missing use line');
  assert(card.stdout.includes('ink init --tour') && card.stdout.includes('ink build'), 'missing commands');

  for (const args of [
    ['pick', '--op', 'sequence', '--in', 'steps', '--format', 'slide'],
    ['pick', '--op', 'sequence', '--in', 'parts', '--format', 'html'],
    ['pick', '--op', 'sequence', '--in', 'steps', '--q', 'autoencoder', '--format', 'video'],
  ]) {
    const pRes = runInk(args);
    assert(pRes.status === 0, `pick ${args.join(' ')} exit ${pRes.status}`);
    assert(pRes.stdout.includes('TOUR: a part needs a closer look? ink card tour'), `missing TOUR line for ${args.join(' ')}: ${pRes.stdout}`);
  }
  return true;
});

// 5. CLI init --tour + build still/slide/page end-to-end.
check('cli init --tour, build still (<id>-00..03), slide (4 slides pptx), and page (4 sections)', () => {
  const initOut = path.join(TMP, 'cli-dogma-tour.json');
  const ir = runInk(['init', '--tour', '--overview', 'central-dogma', '--stops', 'RNA=codon-lookup', '--intro', 'still', '--out', initOut]);
  assert(ir.status === 0 && ir.stdout.trim() === initOut, `init --tour: ${ir.stdout}`);
  const parsed = JSON.parse(fs.readFileSync(initOut, 'utf8'));
  assert(parsed.id === 'cli-dogma-tour' && parsed.tour.overview === 'central-dogma' && parsed.tour.stops[0].at === 'RNA', `bad init JSON: ${fs.readFileSync(initOut, 'utf8')}`);

  const stillDir = path.join(TMP, 'still-out');
  const sb = runInk(['build', initOut, '--format', 'still', '--out', stillDir], {
    INKPRESS_STATE_DIR: path.join(TMP, 'st-still'),
  });
  assert(sb.status === 0, `build still: ${sb.stdout}`);
  for (let i = 0; i < 4; i++) {
    const fp = path.join(stillDir, `cli-dogma-tour-0${i}.png`);
    assert(fs.existsSync(fp) && fs.statSync(fp).size > 2000, `missing still frame ${fp}`);
  }

  const pptxPath = path.join(TMP, 'cli-dogma-tour.pptx');
  const pl = runInk(['build', initOut, '--format', 'slide', '--out', pptxPath], {
    INKPRESS_STATE_DIR: path.join(TMP, 'st-slide'),
  });
  assert(pl.status === 0 && fs.existsSync(pptxPath), `build slide: ${pl.stdout}`);
  const zipList = cp.spawnSync('python3', ['-c', `import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); print(len([n for n in z.namelist() if n.startswith('ppt/slides/slide') and n.endswith('.xml')]))`, pptxPath], { encoding: 'utf8' });
  assert(zipList.status === 0 && zipList.stdout.trim() === '4', `expected 4 slides in pptx, got ${zipList.stdout}`);

  const pagePath = path.join(TMP, 'cli-dogma-tour-page.html');
  const pg = runInk(['build', initOut, '--format', 'page', '--out', pagePath], {
    INKPRESS_STATE_DIR: path.join(TMP, 'st-page'),
  });
  assert(pg.status === 0 && fs.existsSync(pagePath), `build page: ${pg.stdout}`);
  const pageHtml = fs.readFileSync(pagePath, 'utf8');
  const secCount = (pageHtml.match(/class="ink-figure"/g) || []).length;
  assert(secCount === 4, `expected 4 page sections, got ${secCount}`);
  return true;
});

// 6. Stop opening timing (tLead < firstComputedT), zero premature values/bands, latent plot/bar, rna-codons, and Ink.story refusal.
check('stop tLead precedes first computed value, table bands never cover undrawn rows, Ink.story refuses tours cleanly', () => {
  const driveStop = (tourPayload, stopIdx, tourT) => {
    let captured = null;
    const origScene = Ink.scene;
    Ink.scene = (def) => { captured = def; };
    try { Ink.tour(tourPayload); } finally { Ink.scene = origScene; }
    const layer = captured.layers(tourT);
    const active = layer.over && layer.over.visible && (!layer.under || !layer.under.visible || layer.over.opacity >= 0.5)
      ? layer.over : layer.under;
    const vals = [], bands = [], labels = [];
    let ga = 1;
    const S = {
      look: { id: 'plate', fonts: { display: 'sans-serif', label: 'sans-serif', num: 'sans-serif', hand: 'sans-serif' } },
      pal: { dark: false },
      g(o, fn) { if (typeof o === 'function') { fn = o; o = {}; } const pa = ga; ga *= (o?.a ?? 1); if (ga > 0.01 && fn) fn(); ga = pa; },
      dim: (f, fn) => fn && fn(), hero: (fn) => fn(), clip: (b, fn) => fn(), withNums: (c, fn) => fn(), issue() {},
      line() {}, arrow() {}, circle() {}, dot() {}, ring() {}, wedge() {}, arc() {}, wave() {}, brace: (_1, _2, y) => [0, y],
      bar() {}, path() {}, poly() {}, part() {}, sticker() {},
      rect(x, y, w, h, st) { if (st?.id?.startsWith('band')) bands.push({ id: st.id, x, y, w, h, a: ga * (st?.a ?? 1) }); },
      label(x, y, str) { labels.push(String(str)); return { x, y, w: 10, h: 10 }; },
      tag(x, y) { return { x, y, w: 10, h: 10 }; },
      note(x, y) { return { x, y, w: 10, h: 10 }; },
      math() {},
      num(_1, _2, _3, st) { if (st?.hero) vals.push({ id: 'HERO', hero: true, a: ga * (st?.a ?? 1) }); return { x: 0, y: 0, w: 10, h: 10 }; },
      val(id, _2, _3, st) { vals.push({ id, hero: Boolean(st?.hero), a: ga * (st?.a ?? 1) }); return { x: 0, y: 0, w: 10, h: 10 }; },
      axes: (c) => ({ px: (v) => c.x, py: (v) => c.y, curve() {}, area() {}, dot() {} }),
      table() {},
      tw: (tt, a, b) => Math.max(0, Math.min(1, (tt - a) / ((b - a) || 1e-9))),
      mix: (a, b, p) => a + (b - a) * p,
      clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
      enter: (tt, t0, d) => Math.max(0, Math.min(1, (tt - t0) / (d || 0.4))),
      pulse: () => 0,
      key(tt, ks) {
        if (!ks || !ks.length) return 0;
        if (tt <= ks[0][0]) return ks[0][1];
        for (let j = 1; j < ks.length; j++) {
          if (tt < ks[j][0]) {
            const p = Math.max(0, Math.min(1, (tt - ks[j - 1][0]) / ((ks[j][0] - ks[j - 1][0]) || 1e-9)));
            return Array.isArray(ks[j - 1][1]) ? ks[j - 1][1].map((v, q) => v + (ks[j][1][q] - v) * p) : ks[j - 1][1] + (ks[j][1] - ks[j - 1][1]) * p;
          }
        }
        return ks[ks.length - 1][1];
      },
      rnd: () => 0.5,
      data: (h) => 'data:' + h,
    };
    active.draw(S);
    return { captured, vals, bands, labels };
  };

  for (const id of ['autoencoder-tour', 'dogma-tour']) {
    const tr = resolveTour(loadSpecInput(id, kit), { kit, format: 'video' });
    assert(tr.ok, `${id} resolveTour: ${tr.msg}`);
    const prep = Ink._prepareTourPayload(tr.tour.payload, { comp: 'timed', target: 'video' });
    for (let k = 0; k < prep.stops.length; k++) {
      const st = prep.stops[k];
      assert(st.firstComputedT != null && st.tLead < st.firstComputedT, `${id} stop ${k}: tLead=${st.tLead} not < firstComputedT=${st.firstComputedT}`);
    }
  }

  // encoder-layer: at tLead (stopStart), no result cells (c00, c10) and no readout, inputs at full strength; at end all present.
  const aeTr = resolveTour(loadSpecInput('autoencoder-tour', kit), { kit, format: 'video' });
  const aePrep = Ink._prepareTourPayload(aeTr.tour.payload, { comp: 'timed', target: 'video' });
  const aeMarks = aePrep.tl.marks;
  const encStart = driveStop(aeTr.tour.payload, 0, aeMarks.stops[0].stopStart);
  assert(encStart.vals.every((v) => !v.id.startsWith('c') && !v.hero), `encoder start drew computed value: ${JSON.stringify(encStart.vals)}`);
  assert(encStart.vals.filter((v) => v.a >= 0.99).length === 9, `encoder start missing full-strength inputs: ${JSON.stringify(encStart.vals)}`);
  const encEnd = driveStop(aeTr.tour.payload, 0, aeMarks.stops[0].stopEnd);
  // The matrix form no longer repeats the last cell as a giant readout (owner review): result cells only.
  assert(encEnd.vals.some((v) => v.id === 'c00') && encEnd.vals.some((v) => v.id === 'c10'), `encoder end missing c00/c10: ${JSON.stringify(encEnd.vals)}`);

  // latent-code: plot/bar z1..z4 with 0.11, 0.52, 0.71, 0.32 and no values drawn at stopStart.
  const latRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'latent-code.json'), 'utf8'));
  assert(latRaw.form === 'plot' && latRaw.variant === 'bar' && latRaw.pattern === 'build-up', 'latent-code must be plot/bar build-up');
  assert(latRaw.data.bars.map((b) => b.name).join(',') === 'z1,z2,z3,z4', 'latent-code names must be z1..z4');
  assert(latRaw.data.bars.map((b) => b.value).join(',') === '0.11,0.52,0.71,0.32', 'latent-code values mismatch');
  const latStart = driveStop(aeTr.tour.payload, 1, aeMarks.stops[1].stopStart);
  assert(latStart.vals.length === 0, `latent start drew bar values: ${JSON.stringify(latStart.vals)}`);

  // rna-codons + codon-lookup: across 80 frames of stop-play, highlight bands never cover undrawn rows.
  for (const [figId, rowKeys, hitRow] of [
    ['rna-codons', ['AUG', 'GCC', 'UGG'], 2],
    ['codon-lookup', ['AUG', 'UUU', 'GGC', 'UGG'], 3],
  ]) {
    const tourPayload = {
      id: `check-${figId}`,
      intro: 'still',
      look: 'plate',
      pal: 'rose',
      target: 'video',
      overview: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'central-dogma.json'), 'utf8')),
      stops: [{ at: 'RNA', partIndex: 1, partName: 'RNA', spec: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', `${figId}.json`), 'utf8')) }],
    };
    const prep = Ink._prepareTourPayload(tourPayload, { comp: 'timed', target: 'video' });
    const sp = prep.tl.segments.find((g) => g.kind === 'stop-play' && g.stop === 0);
    const fullEnd = driveStop(tourPayload, 0, prep.tl.marks.stops[0].stopEnd);
    const fullRowBand = fullEnd.bands.find((b) => b.id === 'band-row');
    assert(fullRowBand, `${figId} missing band-row at stopEnd`);
    const rowH = fullRowBand.h / 0.92;
    const rowBottom = (i) => fullRowBand.y + (0.96 + (i - hitRow)) * rowH;

    for (let j = 0; j < 80; j++) {
      const tt = sp.t0 + (sp.dur * j) / 79;
      const fr = driveStop(tourPayload, 0, tt);
      let maxRow = -1;
      rowKeys.forEach((rk, idx) => { if (fr.labels.includes(rk)) maxRow = idx; });
      const bCol = fr.bands.find((b) => b.id === 'band-col');
      const bRow = fr.bands.find((b) => b.id === 'band-row');
      if (maxRow < 0) {
        assert(!bCol && !bRow, `${figId} t=${tt.toFixed(2)}: band drawn before any row (${JSON.stringify(fr.bands)})`);
      } else {
        if (bCol) assert(bCol.y + bCol.h <= rowBottom(maxRow) + 2, `${figId} t=${tt.toFixed(2)}: band-col bottom ${(bCol.y + bCol.h).toFixed(1)} exceeds row ${maxRow} bottom ${rowBottom(maxRow).toFixed(1)}`);
        if (bRow) assert(maxRow >= hitRow, `${figId} t=${tt.toFixed(2)}: band-row drawn before hit row ${hitRow} exists`);
      }
    }
  }

  // Ink.story on a tour spec fails with a plain Error (never TypeError) naming Ink.tour().
  for (const id of ['autoencoder-tour', 'dogma-tour']) {
    let err = null;
    try { Ink.story(loadSpecInput(id, kit).spec); } catch (e) { err = e; }
    assert(err && !(err instanceof TypeError) && /Ink\.tour/.test(err.message) && !/\n/.test(err.message), `Ink.story(${id}) threw wrong error: ${err && err.constructor.name}: ${err && err.message}`);
  }
  return true;
});

// 7. Ordered tour overviews omit Ink.badge completely and place hero-colour (c3) seen ticks right beside each visited part's name.
check('ordered tour overviews emit zero badges and draw c3 seen ticks beside visited part names', () => {
  for (const [id, expectedTickParts] of [
    ['autoencoder-tour', ['encoder', 'latent']],
    ['dogma-tour', ['RNA']],
  ]) {
    const tr = resolveTour(loadSpecInput(id, kit), { kit, format: 'video' });
    assert(tr.ok, `${id}: ${tr.msg}`);
    const prep = Ink._prepareTourPayload(tr.tour.payload, { comp: 'timed', target: 'video' });
    assert(Ink.ordered(prep.overviewFig) === true, `${id} overview should be ordered`);

    let captured = null;
    let badgeCount = 0;
    const origScene = Ink.scene;
    const origBadge = Ink.badge;
    Ink.scene = (def) => { captured = def; };
    Ink.badge = (...a) => { badgeCount++; return origBadge(...a); };
    try {
      Ink.tour(tr.tour.payload);
      const drawAt = (tourT) => {
        const layer = captured.layers(tourT);
        const active = layer.over && layer.over.visible ? layer.over : layer.under;
        const labelBoxes = new Map();
        const c3Paths = [];
        let ga = 1;
        const S = {
          look: { id: 'plate', fonts: { display: 'sans-serif', label: 'sans-serif', num: 'sans-serif', hand: 'sans-serif' } },
          pal: { dark: false },
          g(o, fn) { if (typeof o === 'function') { fn = o; o = {}; } const pa = ga; ga *= (o?.a ?? 1); if (ga > 0.01 && fn) fn(); ga = pa; },
          dim: (f, fn) => fn && fn(), hero: (fn) => fn(), clip: (b, fn) => fn(), withNums: (c, fn) => fn(), issue() {},
          line() {}, arrow() {}, rect() {}, circle() {}, dot() {}, ring() {}, wedge() {}, arc() {}, wave() {}, brace: (_1, _2, y) => [0, y],
          bar() {}, poly() {}, part() {}, sticker() {},
          path(pts, st) { if (st && st.c === 'c3' && Array.isArray(pts) && pts.length === 3) c3Paths.push({ pts, st }); },
          label(x, y, str, o) {
            const sz = (o && o.size) || 44, w = 0.68 * sz * String(str).length;
            const an = (o && o.anchor) || 'middle';
            const x0 = an === 'start' ? x : an === 'end' ? x - w : x - w / 2;
            const bx = { x: x0, y: y - sz / 2, w, h: sz, size: sz };
            labelBoxes.set(String(str).trim().toLowerCase(), bx);
            return bx;
          },
          tag: (x, y) => ({ x, y, w: 10, h: 10 }), note: (x, y) => ({ x, y, w: 10, h: 10 }), math() {},
          num: () => ({ x: 0, y: 0, w: 10, h: 10 }), val: () => ({ x: 0, y: 0, w: 10, h: 10 }),
          axes: (c) => ({ px: (v) => c.x, py: (v) => c.y, curve() {}, area() {}, dot() {} }), table() {},
          tw: (tt, a, b) => Math.max(0, Math.min(1, (tt - a) / ((b - a) || 1e-9))), mix: (a, b, p) => a + (b - a) * p,
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), enter: (tt, t0, d) => Math.max(0, Math.min(1, (tt - t0) / (d || 0.4))),
          pulse: () => 0, key: () => 1, rnd: () => 0.5, data: (h) => 'data:' + h,
        };
        active.draw(S);
        return { labelBoxes, c3Paths };
      };
      drawAt(prep.tl.marks.overview);
      drawAt(prep.tl.marks.stops[0].zoomInMid);
      const fin = drawAt(prep.tl.marks.final);
      assert(badgeCount === 0, `${id} called Ink.badge ${badgeCount} times (expected 0)`);
      assert(fin.c3Paths.length === expectedTickParts.length, `${id} final expected ${expectedTickParts.length} c3 seen ticks, got ${fin.c3Paths.length}`);
      for (const nm of expectedTickParts) {
        const nb = fin.labelBoxes.get(nm.toLowerCase());
        assert(nb, `${id} missing label box for "${nm}"`);
        const tickHit = fin.c3Paths.some((p) => {
          const minX = Math.min(...p.pts.map((q) => q[0]));
          const midY = (Math.min(...p.pts.map((q) => q[1])) + Math.max(...p.pts.map((q) => q[1]))) * 0.5;
          return minX >= nb.x + nb.w + 6 && minX <= nb.x + nb.w + nb.size && Math.abs(midY - (nb.y + nb.h * 0.5)) <= nb.h * 0.5;
        });
        assert(tickHit, `${id} missing c3 seen tick right after "${nm}" name`);
      }
    } finally {
      Ink.scene = origScene;
      Ink.badge = origBadge;
    }
  }
  return true;
});

fs.rmSync(TMP, { recursive: true, force: true });
const failed = results.filter((x) => x[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} tour (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
