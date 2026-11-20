import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { ROOT, loadKit, loadPairs, writeFigScript } from '../cli/kit.mjs';
import { withBrowser } from '../tools/chrome.mjs';
import { runLint } from '../tools/lint.mjs';

function traceDraws(kit, spec, comp = 'static') {
  const calls = [];
  const orig = kit.Ink.formIn;
  kit.Ink.formIn = function (S, fig, box, state) {
    const rec = { box, trail: state.trail, lines: [], paths: [], polys: [], labels: [], vals: [], issues: [] };
    let curNums = null;
    const proxy = new Proxy(S, {
      get(t, k) {
        if (k === 'withNums') return (c, fn) => { const prev = curNums; curNums = c; try { return t.withNums(c, fn); } finally { curNums = prev; } };
        if (k === 'issue') return (w, fx) => { rec.issues.push({ w, fx }); return t.issue(w, fx); };
        if (k === 'line') return (x1, y1, x2, y2, st) => { rec.lines.push({ x1, y1, x2, y2, st: st || {} }); return t.line(x1, y1, x2, y2, st); };
        if (k === 'path') return (pts, st) => { rec.paths.push({ pts, st: st || {} }); return t.path(pts, st); };
        if (k === 'poly') return (pts, st) => { rec.polys.push({ pts, st: st || {} }); return t.poly(pts, st); };
        if (k === 'label') return (x, y, s, opts) => { rec.labels.push({ x, y, s, opts: opts || {} }); return t.label(x, y, s, opts); };
        if (k === 'val') return (id, x, y, opts) => { const n = curNums && curNums.nums && curNums.nums[id]; rec.vals.push({ id, value: n && n.value, dec: n && n.dec, x, y, opts: opts || {} }); return t.val(id, x, y, opts); };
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
    const box = { x: 0, y: 0, w: 40, h: 30 };
    const fakeS = new Proxy({}, {
      get(_, k) {
        if (k === 'g' || k === 'hero' || k === 'clip' || k === 'dim' || k === 'withNums') return (a, fn) => (typeof a === 'function' ? a : fn)?.();
        if (k === 'tw' || k === 'mix' || k === 'clamp' || k === 'enter' || k === 'key') return () => 0.5;
        if (k === 'label' || k === 'val' || k === 'tag' || k === 'brace') return () => box;
        return () => {};
      },
    });
    b.draw(fakeS, 0);
    return calls;
  } finally {
    kit.Ink.formIn = orig;
  }
}

test('tree/dendrogram and dist/curve overlay in static stills while topdown, dots and hist keep multi-panel', () => {
  const kit = loadKit();
  assert.equal(kit.Ink.form('scale').still, 'overlay');
  assert.equal(kit.Ink.form('tree').variants.dendrogram.still, 'overlay');
  assert.notEqual(kit.Ink.form('tree').variants.topdown.still, 'overlay');
  assert.equal(kit.Ink.form('dist').variants.curve.still, 'overlay');
  assert.notEqual(kit.Ink.form('dist').variants.hist.still, 'overlay');
  assert.notEqual(kit.Ink.form('dist').variants.dots.still, 'overlay');

  const hclust = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'hclust-cut.json'), 'utf8'));
  const tdEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'tree-dendrogram.json'), 'utf8'));
  const dcEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'dist-curve.json'), 'utf8'));
  const dhEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'dist-hist.json'), 'utf8'));
  const ntEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'normal-tail.json'), 'utf8'));

  // Dendrogram one-driver overlays 1 full-width tree, 3 cut lines, all 6 leaves horizontally >= 34 px.
  for (const sp of [hclust, { ...tdEx, id: 'ov-td-od', pattern: 'one-driver', driver: { param: 'cut', from: 4.6, to: 1 } }]) {
    const calls = traceDraws(kit, sp);
    assert.equal(calls.length, 1, `${sp.id}: expected 1 full-width form draw`);
    assert.ok(calls[0].box.w > 1600, `${sp.id}: width ${calls[0].box.w} not full stage`);
    assert.equal(calls[0].issues.length, 0, `${sp.id}: unexpected issues`);
    const dashCuts = calls[0].lines.filter((l) => l.st.dash);
    assert.equal(dashCuts.length, 3, `${sp.id}: expected 3 cut lines, got ${dashCuts.length}`);
    const leafLabels = calls[0].labels.filter((l) => sp.data.leaves.includes(l.s));
    assert.equal(leafLabels.length, 6, `${sp.id}: expected 6 leaf labels, got ${leafLabels.length}`);
    assert.ok(leafLabels.every((l) => (l.opts.size || 44) >= 34));
  }

  // dist-curve one-driver & compare-two overlay: 1 axis, 1 hero fill + outline trails, shared cut drawn once.
  const dcOd = traceDraws(kit, { ...dcEx, id: 'ov-dc-od', pattern: 'one-driver', driver: { param: 'mean', from: -1, to: 1.5 } });
  assert.equal(dcOd.length, 1);
  assert.ok(dcOd[0].box.w > 1600);
  assert.equal(dcOd[0].polys.length, 2, 'only hero curve + tail should be filled polys');
  assert.equal(dcOd[0].paths.length, 3, 'hero stroke + 2 trail outline curves');
  assert.equal(dcOd[0].vals.filter((v) => v.id === 'cut').length, 1, 'shared cut value drawn once');

  const dcCt = traceDraws(kit, { ...dcEx, id: 'ov-dc-ct', pattern: 'compare-two', b: { params: { mean: 1.5 } } });
  assert.equal(dcCt.length, 1);
  assert.equal(dcCt[0].polys.length, 2, 'compare-two overlay fills only hero B + tail');
  assert.equal(dcCt[0].paths.length, 2, 'hero B stroke + trail A outline');
  assert.equal(dcCt[0].vals.filter((v) => v.id === 'cut').length, 1);

  const ntCalls = traceDraws(kit, ntEx);
  assert.equal(ntCalls.length, 1);
  assert.equal(ntCalls[0].polys.length, 2, 'normal-tail fills only hero curve + tail');
  assert.equal(ntCalls[0].paths.length, 1, 'same mean/sd needs no extra trail curve');

  // Incompatible dist-curve compare-two scales fall back to two panels; dist-hist stays 3 panels.
  const dcIncompatible = traceDraws(kit, { ...dcEx, id: 'ov-dc-sep', pattern: 'compare-two', b: { params: { mean: 100, sd: 1 } } });
  assert.equal(dcIncompatible.length, 2);
  const dhCalls = traceDraws(kit, { ...dhEx, id: 'ov-dh-od', pattern: 'one-driver', driver: { param: 'bins', from: 4, to: 10 } });
  assert.equal(dhCalls.length, 3);
});

test('every pair still of owned forms passes one number format per value, and overlays pass Chrome lint', async () => {
  const MINE = new Set(['scale', 'tree', 'dist', 'table', 'whole', 'matrix', 'plot']);
  const kit = loadKit();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-ov-'));
  const env = { ...process.env, INKPRESS_STATE_DIR: path.join(tmpDir, 's'), INKPRESS_PROFILE: path.join(tmpDir, 'p.json'), INKPRESS_LIBRARY: path.join(tmpDir, 'l') };

  const specs = [];
  let n = 0;
  for (const e of loadPairs(ROOT)) {
    if (!MINE.has(e.form)) continue;
    for (const pat of e.patterns || []) {
      n++;
      const vtag = !e.variant || e.variant === '*' ? 'default' : e.variant;
      const outPath = path.join(tmpDir, `${String(n).padStart(2, '0')}-${e.form}-${vtag}-${pat}.json`);
      const args = [path.join(ROOT, 'bin', 'ink'), 'init', '--form', e.form, '--pattern', pat, '--out', outPath, '--vary', '0'];
      if (e.variant && e.variant !== '*') args.push('--variant', e.variant);
      const r = cp.spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', env });
      assert.equal(r.status, 0, `init failed for ${e.key} ${pat}: ${r.stderr}`);
      specs.push({ sp: JSON.parse(fs.readFileSync(outPath, 'utf8')), lintOverlay: e.key === 'tree/dendrogram' || e.key === 'dist/curve' });
    }
  }
  for (const rName of ['hclust-cut', 'normal-tail', 'hist-bins', 'ph-scale']) {
    specs.push({ sp: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', `${rName}.json`), 'utf8')), lintOverlay: rName === 'hclust-cut' || rName === 'normal-tail' });
  }
  const dcEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'dist-curve.json'), 'utf8'));
  specs.push({ sp: { ...dcEx, id: 'ov-dist-curve-compare-two', pattern: 'compare-two', b: { params: { mean: 1.5 } } }, lintOverlay: true });

  const tempScripts = [];
  try {
    await withBrowser(async (browser) => {
      for (const item of specs) {
        const res = kit.Ink.resolve(item.sp, { comp: 'static', target: 'still' });
        assert.ok(res.ok, `${item.sp.id}: resolve failed`);
        const fig = res.fig;
        const fp = writeFigScript(fig, { sourceLabel: `test/overlay.test.mjs ${item.sp.id}` });
        tempScripts.push(fp);

        const u = pathToFileURL(path.join(ROOT, 'fig.html'));
        u.searchParams.set('scene', fig.id);
        u.searchParams.set('look', fig.ctx.look);
        u.searchParams.set('pal', fig.ctx.pal);
        u.searchParams.set('ui', '0');
        u.searchParams.set('t', '0');

        const page = await browser.page(u.toString());
        try {
          if (item.lintOverlay) {
            const lint = await runLint(page, { comp: 'static', target: 'still' });
            assert.equal(lint.pass, true, `${item.sp.id}: lint failed: ${lint.fails.map((f) => f.msg).join(' | ')}`);
          }
          const probe = await page.probe(0);
          const byVal = new Map();
          for (const it of probe.items || []) {
            const s = String(it.str || '').replace(/\u2212/g, '-').trim();
            if (!/^-?\d+(?:\.\d+)?$/.test(s)) continue;
            const v = Number(s);
            if (!byVal.has(v)) byVal.set(v, new Set());
            byVal.get(v).add(s);
          }
          for (const [v, fmts] of byVal.entries()) {
            assert.equal(fmts.size, 1, `${item.sp.id}: value ${v} formatted multiple ways: ${[...fmts].join(', ')}`);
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
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
