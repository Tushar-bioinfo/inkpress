import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { ROOT, loadKit, writeFigScript } from '../cli/kit.mjs';
import { withBrowser } from '../tools/chrome.mjs';
import { runLint } from '../tools/lint.mjs';

function makeScaleSpec(base, id, pat, extra) {
  return { ...base, id, pattern: pat, ...extra };
}

function recordFormCalls(kit, spec, comp = 'static') {
  const calls = [];
  const orig = kit.Ink.formIn;
  kit.Ink.formIn = function (S, fig, box, state) {
    const rec = { box, trail: state.trail, stops: state.stops, arrows: 0, arrowLines: [], lines: [], paths: [], labels: [] };
    const proxy = new Proxy(S, {
      get(t, k) {
        if (k === 'arrow') return (x1, y1, x2, y2, st) => { rec.arrows++; rec.arrowLines.push({ x1, y1, x2, y2, st: st || {} }); return t.arrow(x1, y1, x2, y2, st); };
        if (k === 'line') return (x1, y1, x2, y2, st) => { rec.lines.push({ x1, y1, x2, y2, st: st || {} }); return t.line(x1, y1, x2, y2, st); };
        if (k === 'path') return (pts, st) => { rec.paths.push({ pts, st: st || {} }); return t.path(pts, st); };
        if (k === 'label') return (x, y, str, opts) => { rec.labels.push({ x, y, str, opts: opts || {} }); return t.label(x, y, str, opts); };
        return typeof t[k] === 'function' ? t[k].bind(t) : t[k];
      },
    });
    calls.push(rec);
    return orig.call(this, proxy, fig, box, state);
  };
  try {
    const r = kit.Ink.resolve(spec, { comp, target: 'still' });
    assert.ok(r.ok, `${spec.id}: resolve failed: ${(r.errors || []).join('; ')}`);
    const b = kit.Ink.pattern(spec.pattern).build(r.fig);
    const nop = () => {};
    const box = { x: 0, y: 0, w: 40, h: 30 };
    const fakeS = new Proxy({}, {
      get(_, k) {
        if (k === 'g' || k === 'hero' || k === 'clip' || k === 'dim' || k === 'withNums') return (a, fn) => (typeof a === 'function' ? a : fn)?.();
        if (k === 'tw' || k === 'mix' || k === 'clamp' || k === 'enter' || k === 'key') return kit.Ink.lerp ? () => 0.5 : () => 0.5;
        if (k === 'label' || k === 'val' || k === 'tag' || k === 'brace') return () => box;
        return nop;
      },
    });
    b.draw(fakeS, comp === 'static' ? 0 : b.dur);
    return { calls, r };
  } finally {
    kit.Ink.formIn = orig;
  }
}

test('scale overlay: 1 axis, equal arrow lengths, joined threshold names, night contrast strength (VM)', () => {
  const kit = loadKit();
  const scaleEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'scale-line.json'), 'utf8'));
  const phEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'ph-scale.json'), 'utf8'));

  assert.equal(kit.Ink.form('scale').still, 'overlay');

  const specs = [
    { label: 'scale-line one-driver', spec: makeScaleSpec(scaleEx, 't-sl-od', 'one-driver', { driver: { param: 'value', from: 34, to: 41 } }), arrows: 3, onArrowTh: ['danger'], downTh: ['fever'] },
    { label: 'scale-line compare-two', spec: makeScaleSpec(scaleEx, 't-sl-ct', 'compare-two', { b: { params: { value: 39.5 } } }), arrows: 2, onArrowTh: [], downTh: ['fever', 'danger'] },
    { label: 'scale-line break-it', spec: makeScaleSpec(scaleEx, 't-sl-bi', 'break-it', { driver: { param: 'value', from: 34, to: 42 } }), arrows: 2, onArrowTh: ['danger'], downTh: ['fever'] },
    { label: 'ph-scale rose', spec: phEx, arrows: 3, onArrowTh: [], downTh: [] },
    { label: 'ph-scale night', spec: { ...phEx, id: 't-ph-n', pal: 'night' }, arrows: 3, onArrowTh: [], downTh: [] },
  ];

  const byLabel = new Map();
  for (const item of specs) {
    const { calls } = recordFormCalls(kit, item.spec, 'static');
    assert.equal(calls.length, 1, `${item.label}: expected 1 form draw call, got ${calls.length}`);
    const rec = calls[0];
    byLabel.set(item.label, rec);
    const heroAxes = rec.lines.filter((l) => l.st.w === 'hero' && Math.abs(l.y1 - l.y2) < 1);
    assert.equal(heroAxes.length, 1, `${item.label}: expected 1 axis line, got ${heroAxes.length}`);
    const axisY = heroAxes[0].y1;
    assert.equal(rec.arrows, item.arrows, `${item.label}: expected ${item.arrows} arrows, got ${rec.arrows}`);

    // Every arrow in an overlay still has the exact same length.
    const lens = rec.arrowLines.map((a) => Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
    lens.forEach((len, i) => assert.ok(Math.abs(len - lens[0]) <= 0.5, `${item.label}: arrow ${i} length ${len.toFixed(1)} != ${lens[0].toFixed(1)}`));

    const elbowPinPaths = rec.paths.filter((p) => !p.st.dash && p.pts.length === 4);
    assert.equal(elbowPinPaths.length, 0, `${item.label}: expected zero elbow stems at full width`);

    // Every non-coincident threshold name stays within 1 L of an end of its own dashed line.
    const dashSegs = [
      ...rec.lines.filter((l) => l.st.dash).map((l) => ({ x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2 })),
      ...rec.paths.filter((p) => p.st.dash && p.pts.length >= 2).map((p) => {
        const pt = p.pts[p.pts.length - 1];
        return { x1: p.pts[0][0], y1: p.pts[0][1], x2: pt[0], y2: pt[1] };
      }),
    ];
    for (const thName of item.downTh) {
      const lb = rec.labels.find((l) => String(l.str).toLowerCase() === thName);
      assert.ok(lb, `${item.label}: missing threshold label ${thName}`);
      const L = lb.opts.size || 44;
      const seg = dashSegs.find((s) => Math.abs(s.x2 - lb.x) <= 2 && Math.max(s.y1, s.y2) > axisY);
      assert.ok(seg, `${item.label}: threshold ${thName} has no downward dashed line`);
      const dist = Math.min(Math.abs(seg.y2 - lb.y), Math.abs(seg.y1 - lb.y));
      assert.ok(dist <= L, `${item.label}: threshold ${thName} is ${dist.toFixed(1)} px from dashed line end (> L=${L})`);
    }
    for (const thName of item.onArrowTh) {
      const lb = rec.labels.find((l) => String(l.str).toLowerCase() === thName);
      assert.ok(lb, `${item.label}: missing threshold label ${thName}`);
      const seg = dashSegs.find((s) => Math.abs(s.x1 - lb.x) <= 2 && Math.max(s.y1, s.y2) <= axisY + 1);
      assert.ok(seg, `${item.label}: arrow-coincident threshold ${thName} should have upward line at x=${lb.x}`);
    }
  }

  // Trail contrast strength on night must be boosted above rose's 0.45 so it avoids faint trails.
  const roseTrailA = byLabel.get('ph-scale rose').arrowLines.filter((a) => a.st.w === 'mark').map((a) => a.st.a);
  const nightTrailA = byLabel.get('ph-scale night').arrowLines.filter((a) => a.st.w === 'mark').map((a) => a.st.a);
  assert.ok(roseTrailA.every((a) => Math.abs(a - 0.45) < 0.02), `rose trail alphas ${roseTrailA}`);
  assert.ok(nightTrailA.every((a) => a >= 0.80 && a <= 0.92), `night trail alphas ${nightTrailA} not contrast-matched`);
});

test('scale in Chrome: ticks, >= 0.5h text-line clearance, one number format, lint pass, break-it >= 18px margins', async () => {
  const kit = loadKit();
  const tokens = kit.Ink.tokens;
  const scaleEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'scale-line.json'), 'utf8'));
  const phEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'ph-scale.json'), 'utf8'));

  const entries = [
    { label: 'scale-line build-up', spec: scaleEx, ticks: ['35', '40'], minEdge: 12 },
    { label: 'scale-line one-driver', spec: makeScaleSpec(scaleEx, 'sc-sl-od', 'one-driver', { driver: { param: 'value', from: 34, to: 41 } }), ticks: ['35', '40'], minEdge: 18 },
    { label: 'scale-line compare-two', spec: makeScaleSpec(scaleEx, 'sc-sl-ct', 'compare-two', { b: { params: { value: 39.5 } } }), ticks: ['35', '40'], minEdge: 12 },
    { label: 'scale-line break-it', spec: makeScaleSpec(scaleEx, 'sc-sl-bi', 'break-it', { driver: { param: 'value', from: 34, to: 42 } }), ticks: ['35', '40'], minEdge: 18 },
    { label: 'ph-scale one-driver', spec: phEx, ticks: null, minEdge: 18 },
    { label: 'ph-scale night', spec: { ...phEx, id: 'sc-ph-n', pal: 'night' }, ticks: null, minEdge: 18 },
  ];

  const tempScripts = [];
  try {
    await withBrowser(async (browser) => {
      for (const entry of entries) {
        const res = kit.Ink.resolve(entry.spec, { comp: 'static', target: 'still' });
        assert.ok(res.ok, `${entry.label}: resolve failed`);
        const fig = res.fig;
        const expectedScript = path.join(ROOT, 'scenes', `${fig.id}.js`);
        const existed = fs.existsSync(expectedScript);
        const scriptPath = writeFigScript(fig, { sourceLabel: `test/scale.test.mjs ${entry.label}` });
        if (!existed) tempScripts.push(scriptPath);

        const u = pathToFileURL(path.join(ROOT, 'fig.html'));
        u.searchParams.set('scene', fig.id);
        u.searchParams.set('look', fig.ctx.look);
        u.searchParams.set('pal', fig.ctx.pal);
        u.searchParams.set('ui', '0');
        u.searchParams.set('t', '0');

        const page = await browser.page(u.toString());
        try {
          const lint = await runLint(page, { comp: 'static', target: 'still' });
          assert.equal(lint.pass, true, `${entry.label}: lint failed: ${lint.fails.map((f) => f.msg).join(' | ')}`);
          assert.equal(lint.checks.textOnLine, 0, `${entry.label}: textOnLine > 0`);

          const probe = await page.probe(0);
          const m = fig.ctx.look === 'plate' ? tokens.safe.plate : tokens.safe.margin;
          const ink = probe.inkBox;
          assert.ok(ink.x - m >= entry.minEdge - 0.5, `${entry.label}: marginL ${(ink.x - m).toFixed(1)} < ${entry.minEdge}`);
          assert.ok((tokens.stage.w - m) - (ink.x + ink.w) >= entry.minEdge - 0.5, `${entry.label}: marginR < ${entry.minEdge}`);
          assert.ok(ink.y - m >= entry.minEdge - 0.5, `${entry.label}: marginT < ${entry.minEdge}`);
          assert.ok((tokens.stage.h - m) - (ink.y + ink.h) >= entry.minEdge - 0.5, `${entry.label}: marginB ${(tokens.stage.h - m - (ink.y + ink.h)).toFixed(1)} < ${entry.minEdge}`);

          const normNum = (s) => String(s).replace(/\u2212/g, '-').trim();
          if (entry.ticks) {
            const gotTicks = probe.items.filter((it) => entry.ticks.includes(normNum(it.str))).map((it) => normNum(it.str));
            assert.deepEqual(gotTicks, entry.ticks, `${entry.label}: ticks mismatch`);
          } else {
            const tickExps = probe.items.filter((it) => ['-14', '-11', '-8', '-5', '-2'].includes(normNum(it.str))).map((it) => normNum(it.str));
            assert.ok(tickExps.includes('-14') && tickExps.includes('-11') && tickExps.includes('-8') && tickExps.includes('-5'), `${entry.label}: missing log ticks: ${JSON.stringify(probe.items.map((it) => it.str))}`);
            // Hero -2 arrow omits the overlapping -2 tick label, leaving one -2 above the arrow label (two total with hero readout, never three).
            const countMinus2 = tickExps.filter((x) => x === '-2').length;
            assert.equal(countMinus2, 2, `${entry.label}: expected 2 occurrences of -2 (arrow + readout), got ${countMinus2}`);
          }

          // No value string appears in two formats in one figure (e.g. 41 and 41.0).
          const byNumVal = new Map();
          for (const it of probe.items) {
            const s = normNum(it.str);
            if (!/^-?\d+(?:\.\d+)?$/.test(s)) continue;
            const v = Number(s);
            if (!byNumVal.has(v)) byNumVal.set(v, new Set());
            byNumVal.get(v).add(s);
          }
          for (const [v, fmts] of byNumVal.entries()) {
            assert.equal(fmts.size, 1, `${entry.label}: value ${v} appears in multiple formats: ${[...fmts].join(', ')}`);
          }

          // Check true rendered distance from every item text box to every stroked path/line inside the stage.
          const clearance = await page.eval(`(() => {
            const svg = document.querySelector('svg');
            const m = ${m};
            const invRoot = svg.getScreenCTM().inverse();
            const svgBB = svg.getBoundingClientRect();
            const scX = 1920 / svgBB.width;
            const samples = [];
            for (const el of svg.querySelectorAll('path, line')) {
              if (el.closest('defs') || el.closest('pattern')) continue;
              const st = getComputedStyle(el);
              if (st.stroke === 'none' || parseFloat(st.strokeWidth || '0') <= 0) continue;
              const bb = el.getBoundingClientRect();
              const rx = (bb.x - svgBB.x) * scX;
              const ry = (bb.y - svgBB.y) * scX;
              const rw = bb.width * scX, rh = bb.height * scX;
              // Exclude outer plate frame border strokes around the safe box.
              if (rw > 1720 || rh > 900 || rx < m || ry < m || rx + rw > 1920 - m + 2 || ry + rh > 1080 - m + 2) continue;
              const total = typeof el.getTotalLength === 'function' ? el.getTotalLength() : 0;
              if (total <= 0) continue;
              const ctm = invRoot.multiply(el.getScreenCTM());
              const steps = Math.max(4, Math.ceil(total / 4));
              for (let s = 0; s <= steps; s++) {
                const pt = el.getPointAtLength((total * s) / steps).matrixTransform(ctm);
                samples.push([pt.x, pt.y]);
              }
            }
            return samples;
          })()`);

          let worst = { d: Infinity, item: '', need: 0 };
          for (const it of probe.items) {
            const b = it.box;
            if (!b || !(b.w > 0 && b.h > 0)) continue;
            const need = b.h * 0.5;
            let minD = Infinity;
            for (const [px, py] of clearance) {
              const dx = Math.max(0, b.x - px, px - (b.x + b.w));
              const dy = Math.max(0, b.y - py, py - (b.y + b.h));
              const d = Math.hypot(dx, dy);
              if (d < minD) minD = d;
            }
            if (minD < worst.d) worst = { d: minD, item: it.str, need };
            assert.ok(minD >= need - 1, `${entry.label}: "${it.str}" (h=${b.h.toFixed(1)}) only ${minD.toFixed(1)} px from nearest stroke (need >= ${need.toFixed(1)})`);
          }
        } finally {
          await page.close();
        }
      }
    });
  } finally {
    for (const sp of tempScripts) {
      try { if (fs.existsSync(sp)) fs.unlinkSync(sp); } catch {}
    }
  }
});
