import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, loadKit, writeFigScript } from '../cli/kit.mjs';
import { withBrowser } from '../tools/chrome.mjs';
import { evaluate, runLint } from '../tools/lint.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function baseProbe(items) {
  return {
    t: 0,
    items,
    words: items.reduce((s, it) => s + String(it.str || '').trim().split(/\s+/).filter(Boolean).length, 0),
    minFont: Math.min(...items.map((it) => it.size || 44)),
    textOverlap: 0,
    outOfSafe: 0,
    inkBox: { x: 300, y: 220, w: 1320, h: 640 },
    hash: 'room-unit',
  };
}

function measureNameGap(probe) {
  const wordLabels = (probe.items || []).filter((it) => {
    const k = it?.kind || 'label';
    const txt = String(it?.str ?? it?.text ?? '');
    return it && it.box && it.box.w > 0 && it.box.h > 0
      && (k === 'label' || k === 'tag' || k === 'cell')
      && !it.heroWord
      && /[A-Za-z]{2,}/.test(txt)
      && !/\d/.test(txt);
  });
  let minGap = Infinity;
  for (let i = 0; i < wordLabels.length; i++) {
    const a = wordLabels[i].box;
    for (let j = i + 1; j < wordLabels.length; j++) {
      const b = wordLabels[j].box;
      const vOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (vOverlap < 0.30 * Math.min(a.h, b.h)) continue;
      const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
      const sz = Math.max(1, Math.min(Number(wordLabels[i].size) || a.h, Number(wordLabels[j].size) || b.h));
      minGap = Math.min(minGap, dx / sz);
    }
  }
  return minGap;
}

test('lint nameGap: pair at 0.9 x size fails, pair at 1.1 x size passes', () => {
  const failProbe = baseProbe([
    { kind: 'label', str: 'ALPHA', size: 40, box: { x: 300, y: 240, w: 120, h: 36 } },
    { kind: 'label', str: 'BETA', size: 40, box: { x: 456, y: 240, w: 100, h: 36 } },
    { kind: 'num', str: '42', size: 120, box: { x: 1300, y: 400, w: 120, h: 110 } },
  ]);
  const bad = evaluate([{ t: 0, probe: failProbe }], { comp: 'static', target: 'still' });
  assert.equal(bad.pass, false);
  assert.equal(bad.checks.nameGap, 1);
  const f = bad.fails.find((x) => x.check === 'nameGap');
  assert.ok(f);
  assert.ok(f.msg.includes('names read as one phrase: "ALPHA" "BETA"'), f.msg);
  assert.equal(f.fix, 'give each name its own column: a wider pitch, fewer items or a second figure');

  const passProbe = baseProbe([
    { kind: 'label', str: 'ALPHA', size: 40, box: { x: 300, y: 240, w: 120, h: 36 } },
    { kind: 'label', str: 'BETA', size: 40, box: { x: 464, y: 240, w: 100, h: 36 } },
    { kind: 'num', str: '42', size: 120, box: { x: 1300, y: 400, w: 120, h: 110 } },
  ]);
  const good = evaluate([{ t: 0, probe: passProbe }], { comp: 'static', target: 'still' });
  assert.equal(good.pass, true);
  assert.equal(good.checks.nameGap, 0);
});

test('lint nameGap: single two-word item and digits at 0.5 x size pass', () => {
  const twoWordsInOne = baseProbe([
    { kind: 'label', str: 'ALPHA BETA', size: 40, box: { x: 300, y: 240, w: 260, h: 36 } },
    { kind: 'label', str: 'X1', size: 40, box: { x: 640, y: 240, w: 50, h: 36 } },
    { kind: 'label', str: 'X2', size: 40, box: { x: 710, y: 240, w: 50, h: 36 } },
    { kind: 'num', str: '42', size: 120, box: { x: 1300, y: 400, w: 120, h: 110 } },
  ]);
  const res = evaluate([{ t: 0, probe: twoWordsInOne }], { comp: 'static', target: 'still' });
  assert.equal(res.pass, true);
  assert.equal(res.checks.nameGap, 0);
});

test('fixed forms pass lint, nameGap >= 1.0, margins >= 12 px, matrix span, worked-calc still readout', async () => {
  const kit = loadKit();
  const tokens = kit.Ink.tokens;
  const exampleIds = [
    'table-typed',
    'table-calc',
    'table-lookup',
    'tree-topdown',
    'tree-dendrogram',
    'scale-line',
    'matrix-multiply',
    'whole-bar',
    'whole-grid',
    'dist-hist',
    'plot-projections',
  ];

  const specs = exampleIds.map((id) => ({
    label: `examples/${id}.json`,
    spec: JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', `${id}.json`), 'utf8')),
  }));
  const scaleEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'scale-line.json'), 'utf8'));
  const wholeBarEx = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'whole-bar.json'), 'utf8'));
  specs.push(
    { label: 'recipes/mean-by-hand.json', spec: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'mean-by-hand.json'), 'utf8')) },
    { label: 'recipes/hist-bins.json', spec: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'hist-bins.json'), 'utf8')) },
    { label: 'recipes/ph-scale.json', spec: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'ph-scale.json'), 'utf8')) },
    { label: 'recipes/normal-tail.json', spec: JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'normal-tail.json'), 'utf8')) },
    { label: 'scale-line (one-driver)', spec: { ...scaleEx, id: 'room-scale-od', pattern: 'one-driver', driver: { param: 'value', from: 34, to: 41 } } },
    { label: 'scale-line (break-it)', spec: { ...scaleEx, id: 'room-scale-bi', pattern: 'break-it', driver: { param: 'value', from: 34, to: 41 } } },
    { label: 'scale-line (compare-two)', spec: { ...scaleEx, id: 'room-scale-ct', pattern: 'compare-two', b: { params: { value: 39.5 } } } },
    {
      label: 'whole-bar (compare-two)',
      spec: {
        ...wholeBarEx,
        id: 'room-whole-ct',
        pattern: 'compare-two',
        b: { data: { parts: [{ name: 'water', value: 70 }, { name: 'protein', value: 14 }, { name: 'fat', value: 10 }, { name: 'minerals', value: 6 }] } },
      },
    },
  );

  const tempScripts = [];
  try {
    await withBrowser(async (browser) => {
      for (const entry of specs) {
        const res = kit.Ink.resolve(entry.spec, { comp: 'static', target: 'still' });
        assert.ok(res.ok, `${entry.label}: resolve failed (${(res.errors || []).join('; ')})`);
        const fig = res.fig;
        const expectedScript = path.join(ROOT, 'scenes', `${fig.id}.js`);
        const existed = fs.existsSync(expectedScript);
        const scriptPath = writeFigScript(fig, { sourceLabel: `test/room.test.mjs ${entry.label}` });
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
          assert.equal(lint.pass, true, `${entry.label} lint failed: ${lint.fails.map((f) => f.msg).join(' | ')}`);
          assert.equal(lint.checks.nameGap, 0, `${entry.label}: expected nameGap pass`);

          const probe = await page.probe(0);
          const gap = measureNameGap(probe);
          if (Number.isFinite(gap)) {
            assert.ok(gap >= 1.0, `${entry.label}: nameGap ${gap.toFixed(2)} < 1.0`);
            if (fig.id.startsWith('table-')) assert.ok(gap >= 1.2, `${entry.label}: table nameGap ${gap.toFixed(2)} < 1.2`);
          }

          const m = fig.ctx.look === 'plate' ? tokens.safe.plate : tokens.safe.margin;
          const ink = probe.inkBox;
          const mL = Math.round(ink.x - m);
          const mR = Math.round((tokens.stage.w - m) - (ink.x + ink.w));
          const mT = Math.round(ink.y - m);
          const mB = Math.round((tokens.stage.h - m) - (ink.y + ink.h));
          for (const [edge, val] of [['marginL', mL], ['marginR', mR], ['marginT', mT], ['marginB', mB]]) {
            assert.ok(val >= 12, `${entry.label}: ${edge} is ${val} px (< 12 px)`);
          }

          if (fig.id === 'matrix-multiply') {
            const sl = kit.Ink.slots('wide', fig.ctx);
            const boxes = [...(probe.shapes || []), ...(probe.items || []).map((it) => it.box)]
              .filter((b) => b && b.w > 0 && b.h > 0);
            const x0 = Math.min(...boxes.map((b) => b.x));
            const x1 = Math.max(...boxes.map((b) => b.x + b.w));
            const wFrac = (x1 - x0) / sl.hero.w;
            assert.ok(wFrac < 0.85, `matrix-multiply should be compact (< 0.85 of wide box), got ${wFrac.toFixed(3)}`);
            const chips = (probe.items || []).map((it) => String(it.str || '')).filter((s) => /\d+\u00d7\d+/.test(s));
            assert.ok(chips.length === 3, `matrix-multiply expected 3 shape chips, got ${JSON.stringify(chips)}`);
          }

          if (fig.id === 'mean-by-hand') {
            const sl = kit.Ink.slots('hero+read', fig.ctx);
            const rightItems = (probe.items || []).filter((it) => it.box && (it.box.x + it.box.w / 2) >= sl.read.x - 20);
            const strs = rightItems.map((it) => String(it.str || '').trim());
            assert.ok(rightItems.length <= 2, `mean-by-hand static readout should drop unnamed step stack, saw ${JSON.stringify(strs)}`);
          }

          if (fig.id === 'whole-grid') {
            const sl = kit.Ink.slots('hero+read', fig.ctx);
            // V5 draws the 10x10 dots as riso pips (<g data-riso-item="pip">), which probe.shapes does not list:
            // measure them from the DOM in stage px, plus any probe shapes left of the readout.
            const pipYs = JSON.parse(await page.eval(`(() => {
              const fg = document.querySelector('.ink-fg'), root = fg.ownerSVGElement, r0 = root.getBoundingClientRect();
              const k = root.viewBox.baseVal.width / r0.width, out = [];
              fg.querySelectorAll('[data-riso-item="pip"]').forEach((n) => {
                const b = n.getBoundingClientRect();
                if (b.width > 0 && (b.left - r0.left) * k < ${sl.read.x}) out.push([(b.top - r0.top) * k, (b.bottom - r0.top) * k]);
              });
              return JSON.stringify(out);
            })()`));
            const dots = (probe.shapes || []).filter((b) => b && b.w > 0 && b.h > 0 && b.x < sl.read.x)
              .map((b) => [b.y, b.y + b.h]).concat(pipYs);
            const dotH = Math.max(...dots.map((q) => q[1])) - Math.min(...dots.map((q) => q[0]));
            assert.ok(dotH >= 640, `whole-grid 10x10 height ${dotH.toFixed(1)} < 640 px`);
            const lbls = (probe.items || []).filter((it) => it.box && it.box.x < sl.read.x).sort((a, b) => a.box.y - b.box.y);
            assert.equal(lbls.length, 6, `whole-grid expected 6 label items, got ${lbls.length}`);
            for (let i = 0; i < 3; i++) {
              const nm = lbls[2 * i], pct = lbls[2 * i + 1];
              const intra = pct.box.y - (nm.box.y + nm.box.h);
              if (i < 2) {
                const nextNm = lbls[2 * i + 2];
                const inter = nextNm.box.y - (pct.box.y + pct.box.h);
                assert.ok(inter >= nm.size * 1.0, `whole-grid inter-pair gap ${inter.toFixed(1)} < ${nm.size}`);
                assert.ok(inter > intra * 2, `whole-grid inter-pair gap ${inter.toFixed(1)} not distinct from intra ${intra.toFixed(1)}`);
              }
            }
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
