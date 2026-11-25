#!/usr/bin/env node
// Opening frame checks in node vm, no Chrome:
// 1. Every table recipe (and table example) with highlight bands never covers undrawn rows at any 0.25 s step.
// 2. Every bar-chart build-up draws its axis and all bar names from the start (t = 0.1 s), then grows bars in order.
// Prints `PASS openings (n/n)` and exits 0, or lists the failures and exits 1.   node test/openings.test.mjs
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

const Ink = kit();
const results = [];
function check(name, fn) {
  try {
    const msg = fn();
    results.push([name, msg === true || msg === undefined ? null : msg]);
  } catch (e) {
    results.push([name, 'threw: ' + e.message]);
  }
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, p) => a + (b - a) * p;

function captureFrame(built, t) {
  const rects = [];
  const lines = [];
  const labels = [];
  const vals = [];
  const paths = [];
  const polys = [];
  let gAlpha = 1;
  let inHero = false;

  const visAlpha = (st) => gAlpha * (st && st.a != null ? st.a : 1);
  const S = {
    look: { id: 'plate', fonts: { display: 'sans-serif', label: 'sans-serif', num: 'sans-serif', hand: 'sans-serif' } },
    pal: { dark: false },
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const pa = gAlpha;
      gAlpha *= (o && o.a != null ? o.a : 1);
      if (gAlpha > 0.002 && fn) fn();
      gAlpha = pa;
    },
    dim: (_f, fn) => fn && fn(),
    hero(fn) { const prev = inHero; inHero = true; try { fn && fn(); } finally { inHero = prev; } },
    clip: (_b, fn) => fn && fn(),
    withNums: (_c, fn) => fn && fn(),
    issue() {},
    line(x1, y1, x2, y2, st) {
      const a = visAlpha(st), draw = st && st.draw != null ? st.draw : 1;
      if (a > 0.002 && draw > 0.002) lines.push({ x1, y1, x2, y2, a, draw, st: st || {} });
    },
    arrow() {},
    rect(x, y, w, h, st) {
      const a = visAlpha(st);
      if (a > 0.002) rects.push({ x, y, w, h, a, id: st && st.id, st: st || {} });
    },
    circle() {},
    dot() {},
    ring() {},
    wedge() {},
    arc() {},
    wave() {},
    brace: (_1, _2, y) => [0, y],
    bar() {},
    path(pts, st) {
      const a = visAlpha(st), draw = st && st.draw != null ? st.draw : 1;
      if (a > 0.002 && draw > 0.002 && Array.isArray(pts) && pts.length) paths.push({ pts, a, draw, st: st || {} });
    },
    poly(pts, st) {
      const a = visAlpha(st);
      if (a > 0.002 && Array.isArray(pts) && pts.length) polys.push({ pts, a, st: st || {} });
    },
    part() {},
    sticker() {},
    label(x, y, str, o) {
      const a = visAlpha(o);
      if (a > 0.002) labels.push({ x, y, str: String(str), a, o: o || {}, inHero });
      return { x, y, w: 10, h: 10 };
    },
    tag(x, y) { return { x, y, w: 10, h: 10 }; },
    note(x, y) { return { x, y, w: 10, h: 10 }; },
    math() {},
    num(_1, x, y, st) {
      const a = visAlpha(st);
      if (a > 0.002) vals.push({ id: 'num', x, y, a, hero: Boolean(st && st.hero), inHero });
      return { x: 0, y: 0, w: 10, h: 10 };
    },
    val(id, x, y, st) {
      const a = visAlpha(st);
      if (a > 0.002) vals.push({ id, x, y, a, hero: Boolean(st && st.hero), inHero });
      return { x: 0, y: 0, w: 10, h: 10 };
    },
    axes: (c) => ({ px: () => c.x, py: () => c.y, curve() {}, area() {}, dot() {} }),
    table(o) {
      if (!o || (o.a != null && o.a <= 0.002)) return;
      const cw = Array.isArray(o.colW)
        ? o.colW.reduce((s, v) => s + v, 0)
        : (o.colW || 0) * (o.cols || 1);
      const r0 = o.header ? 1 : 0;
      if (o.header) S.line(o.x, o.y + o.rowH - 6, o.x + cw, o.y + o.rowH - 6, { w: 'mark', a: o.a });
      for (let r = r0; r < (o.rows || 0) - 1; r++) {
        S.line(o.x + 12, o.y + (r + 1) * o.rowH, o.x + cw - 12, o.y + (r + 1) * o.rowH, { c: 'mute', w: 'guide', a: o.a });
      }
    },
    tw: (tt, a, b) => clamp((tt - a) / ((b - a) || 1e-9), 0, 1),
    mix,
    clamp,
    enter: (tt, t0, d) => clamp((tt - t0) / (d || 0.4), 0, 1),
    pulse: () => 0,
    key(tt, ks) {
      if (!ks || !ks.length) return 0;
      if (tt <= ks[0][0]) return ks[0][1];
      for (let i = 1; i < ks.length; i++) {
        if (tt < ks[i][0]) {
          const p = clamp((tt - ks[i - 1][0]) / ((ks[i][0] - ks[i - 1][0]) || 1e-9), 0, 1);
          return Array.isArray(ks[i - 1][1])
            ? ks[i - 1][1].map((v, j) => mix(v, ks[i][1][j], p))
            : mix(ks[i - 1][1], ks[i][1], p);
        }
      }
      return ks[ks.length - 1][1];
    },
    rnd: () => 0.5,
    data: (h) => 'data:' + h,
  };
  built.draw(S, t);
  return { rects, lines, labels, vals, paths, polys };
}

function loadJson(rel) {
  return JSON.parse(read(rel));
}

function tableSpecsWithBands() {
  const specs = [];
  for (const dir of ['recipes', 'examples']) {
    const files = fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.json')).sort();
    for (const f of files) {
      const rel = `${dir}/${f}`;
      const spec = loadJson(rel);
      if (spec.form !== 'table') continue;
      const r = Ink.resolve(spec, { comp: 'timed', target: 'video' });
      if (!r.ok) throw new Error(`${rel} resolve failed: ${r.errors[0]}`);
      const hit = r.fig.computed.geom && r.fig.computed.geom.hit;
      if (hit && (hit[0] != null || hit[1] != null)) {
        specs.push({ rel, spec });
      }
    }
  }
  return specs;
}

const bandTables = tableSpecsWithBands();

check('all shipped table recipes with highlight bands are discovered (rna-codons, codon-lookup, mean-by-hand)', () => {
  const ids = new Set(bandTables.map((e) => e.spec.id));
  for (const req of ['rna-codons', 'codon-lookup', 'mean-by-hand']) {
    if (!ids.has(req)) return `missing ${req} in ${JSON.stringify([...ids])}`;
  }
  return true;
});

for (const { rel, spec } of bandTables) {
  check(`${rel}: highlight bands lie strictly within drawn rows at every 0.25 s step`, () => {
    const resTimed = Ink.resolve(spec, { comp: 'timed', target: 'video' });
    if (!resTimed.ok) return resTimed.errors[0];
    const fig = resTimed.fig;
    const hit = fig.computed.geom.hit || [null, null];
    const nRows = fig.data.rows.length;
    const built = Ink.pattern(fig.spec.pattern).build(fig);
    const wantColBand = fig.variant === 'calc' && hit[1] != null;
    const wantColUnderline = fig.variant === 'lookup' && hit[1] != null;

    // Derive exact row band boundaries [bodyTop + i*rowH, bodyTop + (i+1)*rowH] from the completed table.
    const full = captureFrame(built, built.dur);
    const fullCol = full.rects.find((r) => r.id === 'band-col');
    const fullRow = full.rects.find((r) => r.id === 'band-row');
    const isC4Underline = (l) => l.st && l.st.c === 'c4' && Math.abs(l.y1 - l.y2) < 1;
    if (wantColBand && !fullCol) return 'missing full band-col at end of playback';
    if (hit[0] != null && !fullRow) return 'missing full band-row at end of playback';

    const rowGuides = full.lines
      .filter((l) => l.st && l.st.c === 'mute' && l.st.w === 'guide' && Math.abs(l.y1 - l.y2) < 1)
      .sort((a, b) => a.y1 - b.y1);
    if (nRows >= 2 && rowGuides.length !== nRows - 1) {
      return `expected ${nRows - 1} row guides at end, got ${rowGuides.length}`;
    }
    const headRule = full.lines.find((l) => (!l.st || !l.st.c) && Math.abs(l.y1 - l.y2) < 1 && (!rowGuides.length || l.y1 < rowGuides[0].y1));
    if (!headRule) return 'missing header rule at end of playback';
    const rowH = rowGuides.length >= 2
      ? rowGuides[1].y1 - rowGuides[0].y1
      : (rowGuides.length === 1 ? rowGuides[0].y1 - (headRule.y1 + 6) : fullRow.h / 0.92);
    const bodyTop = headRule.y1 + 6;
    if (wantColUnderline && !full.lines.some((l) => isC4Underline(l) && l.y1 <= bodyTop + 2)) {
      return 'missing lookup c4 header underline at end of playback';
    }
    const rowTop = (i) => bodyTop + i * rowH;
    const rowBottom = (i) => bodyTop + (i + 1) * rowH;
    const rowCenter = (i) => bodyTop + (i + 0.5) * rowH;

    // Collect every 0.25 s step across playback plus exact end dur.
    const times = [];
    for (let k = 0; k * 0.25 <= built.dur + 1e-9; k++) times.push(Number((k * 0.25).toFixed(4)));
    if (times[times.length - 1] < built.dur - 1e-6) times.push(built.dur);

    let sawColBand = false;
    let sawRowBand = false;

    for (const t of times) {
      const fr = captureFrame(built, t);
      const bCol = fr.rects.find((r) => r.id === 'band-col');
      const bRow = fr.rects.find((r) => r.id === 'band-row');

      // Which rows have any drawn cell in this frame?
      const cellYs = [];
      for (const lb of fr.labels) {
        if (lb.o && lb.o._kind === 'cell') cellYs.push(lb.y);
      }
      for (const v of fr.vals) {
        if (!v.hero && !v.inHero && /^n\d+\d+$/.test(String(v.id))) cellYs.push(v.y + rowH * 0.1);
      }
      for (const rc of fr.rects) {
        if (rc.id && /^chip\d+-n\d+\d+$/.test(rc.id)) cellYs.push(rc.y + rc.h * 0.5);
      }
      for (const pt of fr.paths) {
        if (pt.pts.length >= 2) cellYs.push(pt.pts.reduce((s, p) => s + p[1], 0) / pt.pts.length);
      }
      for (const pl of fr.polys) {
        if (pl.pts.length >= 3) cellYs.push(pl.pts.reduce((s, p) => s + p[1], 0) / pl.pts.length);
      }

      const drawnRows = new Set();
      for (let i = 0; i < nRows; i++) {
        if (cellYs.some((cy) => cy >= bodyTop - 2 && Math.abs(cy - rowCenter(i)) <= rowH * 0.45)) {
          drawnRows.add(i);
        }
      }
      const maxDrawn = drawnRows.size ? Math.max(...drawnRows) : -1;

      if (maxDrawn < 0) {
        if (bCol || bRow) {
          return `t=${t.toFixed(2)}: band drawn before any row exists (${JSON.stringify({ bCol, bRow })})`;
        }
        continue;
      }

      if (bCol) {
        sawColBand = true;
        if (bCol.y < fullCol.y - 1) {
          return `t=${t.toFixed(2)}: band-col y=${bCol.y.toFixed(1)} above header top ${fullCol.y.toFixed(1)}`;
        }
        if (bCol.y + bCol.h > rowBottom(maxDrawn) + 1) {
          return `t=${t.toFixed(2)}: band-col bottom ${(bCol.y + bCol.h).toFixed(1)} exceeds drawn row ${maxDrawn} bottom ${rowBottom(maxDrawn).toFixed(1)}`;
        }
      }

      if (bRow) {
        sawRowBand = true;
        if (hit[0] == null || !drawnRows.has(hit[0])) {
          return `t=${t.toFixed(2)}: band-row drawn before hit row ${hit[0]} arrived (drawn rows: ${[...drawnRows].join(',')})`;
        }
        if (bRow.y < rowTop(hit[0]) - 1 || bRow.y + bRow.h > rowBottom(hit[0]) + 1) {
          return `t=${t.toFixed(2)}: band-row [${bRow.y.toFixed(1)}, ${(bRow.y + bRow.h).toFixed(1)}] outside row ${hit[0]} [${rowTop(hit[0]).toFixed(1)}, ${rowBottom(hit[0]).toFixed(1)}]`;
        }
      }
    }

    if (wantColBand && !sawColBand) return 'never drew band-col across timed playback';
    if (hit[0] != null && !sawRowBand) return 'never drew band-row across timed playback';

    // Static composition still draws the column wash / header underline and row band.
    const resStatic = Ink.resolve(spec, { comp: 'static', target: 'still' });
    if (!resStatic.ok) return `static resolve failed: ${resStatic.errors[0]}`;
    const staticBuilt = Ink.pattern(resStatic.fig.spec.pattern).build(resStatic.fig);
    const stFr = captureFrame(staticBuilt, 0);
    if (wantColBand && !stFr.rects.find((r) => r.id === 'band-col')) return 'static missing band-col';
    if (wantColUnderline && !stFr.lines.some((l) => isC4Underline(l) && l.y1 <= bodyTop + 2)) {
      return 'static missing lookup c4 header underline';
    }
    if (hit[0] != null && !stFr.rects.find((r) => r.id === 'band-row')) return 'static missing band-row';

    return true;
  });
}

// Lookup with hit row = 0 keeps row band hidden before row 0 arrives and clamps band-row to row 0 once drawn.
check('table/lookup hitting row 0 obeys band opening rules at every 0.25 s step', () => {
  const base = loadJson('recipes/rna-codons.json');
  const spec = { ...base, id: 'rna-codons-row0', params: { row: 0, col: 0 } };
  const r = Ink.resolve(spec, { comp: 'timed', target: 'video' });
  if (!r.ok) return r.errors[0];
  const built = Ink.pattern('build-up').build(r.fig);
  const t0 = captureFrame(built, 0);
  if (t0.rects.some((rc) => rc.id === 'band-col' || rc.id === 'band-row')) {
    return 't=0 drew band before row 0 arrived';
  }
  const full = captureFrame(built, built.dur);
  const bRowFull = full.rects.find((rc) => rc.id === 'band-row');
  if (!bRowFull) return 'missing band-row at end';
  const r0Top = bRowFull.y - bRowFull.h * (0.04 / 0.92);
  const r0Bottom = bRowFull.y + bRowFull.h * (0.96 / 0.92);
  // At t=0.75 s (midway through row 0), band-row sits strictly within row 0 bounds.
  const tEarly = captureFrame(built, 0.75);
  const bRowEarly = tEarly.rects.find((rc) => rc.id === 'band-row');
  if (!bRowEarly) return 'expected band-row once row 0 is drawing at t=0.75 s';
  if (bRowEarly.y < r0Top - 1 || bRowEarly.y + bRowEarly.h > r0Bottom + 1) {
    return `t=0.75 s: band-row [${bRowEarly.y.toFixed(1)}, ${(bRowEarly.y + bRowEarly.h).toFixed(1)}] outside row 0 [${r0Top.toFixed(1)}, ${r0Bottom.toFixed(1)}]`;
  }
  return true;
});

for (const rel of ['recipes/latent-code.json', 'examples/plot-bar.json', 'spec/examples/cli-plot-bars.json']) {
  check(`${rel}: bar build-up draws axis and all names at t = 0.1 s, then grows bars and values in order`, () => {
    const spec = loadJson(rel);
    const resTimed = Ink.resolve(spec, { comp: 'timed', target: 'video' });
    if (!resTimed.ok) return resTimed.errors[0];
    const built = Ink.pattern(resTimed.fig.spec.pattern).build(resTimed.fig);
    const wantNames = spec.data.bars.map((b) => b.name);

    // Check t = 0.1 s (and t = 0.0 s) opening state.
    for (const tOpen of [0, 0.1]) {
      const open = captureFrame(built, tOpen);
      const axis = open.lines.find((l) => Math.abs(l.x1 - l.x2) < 1 && l.y2 > l.y1 && l.a > 0.01 && l.draw > 0.01);
      if (!axis) return `t=${tOpen}: missing visible vertical axis line`;
      const gotNames = open.labels.filter((l) => l.a > 0.01).map((l) => l.str);
      for (const nm of wantNames) {
        if (!gotNames.includes(nm)) return `t=${tOpen}: missing bar name "${nm}" (got ${JSON.stringify(gotNames)})`;
      }
      if (open.rects.length > 0) return `t=${tOpen}: unexpected bar rect(s) already drawn`;
      if (open.vals.length > 0) return `t=${tOpen}: unexpected bar value(s) already drawn`;
    }

    // Track bar growth and value arrival order across 0.25 s steps (supports vertical columns and horizontal fallback).
    const full = captureFrame(built, built.dur);
    const fullAxis = full.lines.find((l) => Math.abs(l.x1 - l.x2) < 1 && l.y2 > l.y1);
    if (!fullAxis || full.rects.length !== wantNames.length || full.vals.length !== wantNames.length) {
      return `end frame incomplete: rects=${full.rects.length}, vals=${full.vals.length}, want=${wantNames.length}`;
    }
    const vertical = full.lines.some((l) => Math.abs(l.y1 - l.y2) < 1 && l.st && l.st.axis);
    const barCoord = wantNames.map((nm) => {
      const lb = full.labels.find((l) => l.str === nm);
      return vertical ? lb.x : lb.y;
    });

    const firstBarT = new Array(wantNames.length).fill(Infinity);
    const firstValT = new Array(wantNames.length).fill(Infinity);
    for (let k = 0; k * 0.25 <= built.dur + 1e-9; k++) {
      const t = Number((k * 0.25).toFixed(4));
      const fr = captureFrame(built, t);
      wantNames.forEach((_, i) => {
        const c = barCoord[i];
        const hitRect = fr.rects.some((r) => (vertical ? Math.abs((r.x + r.w * 0.5) - c) < 8 : Math.abs((r.y + r.h * 0.5) - c) < 8));
        if (firstBarT[i] === Infinity && hitRect) firstBarT[i] = t;
        if (firstValT[i] === Infinity && fr.vals.some((v) => v.id === 'v' + i && v.a > 0.01)) firstValT[i] = t;
      });
    }
    for (let i = 0; i < wantNames.length; i++) {
      if (!Number.isFinite(firstBarT[i])) return `bar ${i} never grew`;
      if (!Number.isFinite(firstValT[i])) return `value ${i} never appeared`;
      if (firstValT[i] < firstBarT[i]) return `value ${i} appeared at ${firstValT[i]} before bar at ${firstBarT[i]}`;
      if (i > 0 && !(firstBarT[i] > firstBarT[i - 1])) {
        return `bars did not start in order: bar ${i - 1} at ${firstBarT[i - 1]}, bar ${i} at ${firstBarT[i]}`;
      }
    }

    // Static still also draws axis, all names, all bars, and all values.
    const resStatic = Ink.resolve(spec, { comp: 'static', target: 'still' });
    if (!resStatic.ok) return resStatic.errors[0];
    const stFr = captureFrame(Ink.pattern(resStatic.fig.spec.pattern).build(resStatic.fig), 0);
    if (stFr.rects.length !== wantNames.length || stFr.vals.length !== wantNames.length) return 'static missing bars or vals';
    for (const nm of wantNames) {
      if (!stFr.labels.some((l) => l.str === nm && l.a > 0.01)) return `static missing bar name "${nm}"`;
    }
    return true;
  });
}

const bad = results.filter(([, m]) => m);
for (const [n, m] of bad) console.log(`FAIL ${n}: ${m}`);
console.log(`${bad.length ? 'FAIL' : 'PASS'} openings (${results.length - bad.length}/${results.length})`);
process.exit(bad.length ? 1 : 0);
