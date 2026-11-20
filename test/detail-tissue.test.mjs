import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeKit() {
  const ctx = vm.createContext({ Ink: {}, Math, Number, String, Array, Object, Boolean, JSON, Set, Map });
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  run('engine/ink.js');
  run('engine/tokens.js');
  run('engine/tiles.js');
  run('engine/tiles-core.js');
  run('engine/tiles-bio.js');
  run('engine/detail-net.js');
  run('engine/detail-tissue.js');
  run('engine/story.js');
  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  return ctx.Ink;
}

function makeRecorder(opts = {}) {
  const ops = [];
  let inClip = false;
  let inReg = false;
  let clipDepth = 0;
  let regDepth = 0;
  const pal = opts.pal || 'rose';
  const InkRef = opts.Ink;

  const S = {
    look: { id: 'plate', fonts: { display: 'sans-serif', label: 'sans-serif', num: 'sans-serif', hand: 'sans-serif' } },
    pal: { dark: pal === 'night' },
    g(o, fn) {
      if (typeof o === 'function') { fn = o; o = {}; }
      const prevReg = regDepth;
      if (o && o.reg != null) regDepth += o.reg ? 1 : 0;
      const wasReg = inReg;
      inReg = Boolean((o && o.reg) || wasReg);
      try {
        fn();
      } finally {
        inReg = wasReg;
        regDepth = prevReg;
      }
    },
    clip(b, fn) {
      clipDepth++;
      const prev = inClip;
      inClip = true;
      ops.push({ type: 'clip', box: b });
      try {
        fn();
      } finally {
        inClip = prev;
        clipDepth--;
      }
    },
    dim: (_f, fn) => fn && fn(),
    hero: (fn) => fn(),
    withNums: (_c, fn) => fn(),
    issue(w, f) { ops.push({ type: 'issue', w, f }); },
    rect(x, y, w, h, st) { ops.push({ type: 'rect', x, y, w, h, st: { ...(st || {}) }, inClip, inReg }); },
    poly(pts, st) { ops.push({ type: 'poly', pts: pts.map((p) => [...p]), st: { ...(st || {}) }, inClip, inReg }); },
    path(pts, st) { ops.push({ type: 'path', pts: Array.isArray(pts) ? pts.map((p) => [...p]) : pts, st: { ...(st || {}) }, inClip, inReg }); },
    line(x1, y1, x2, y2, st) { ops.push({ type: 'line', x1, y1, x2, y2, st: { ...(st || {}) }, inClip, inReg }); },
    arrow(x1, y1, x2, y2, st) { ops.push({ type: 'arrow', x1, y1, x2, y2, st: { ...(st || {}) }, inClip, inReg }); },
    dot(cx, cy, r, st) { ops.push({ type: 'dot', cx, cy, r, st: { ...(st || {}) }, inClip, inReg }); },
    circle(cx, cy, r, st) { ops.push({ type: 'circle', cx, cy, r, st: { ...(st || {}) }, inClip, inReg }); },
    ring(cx, cy, r, st) { ops.push({ type: 'ring', cx, cy, r, st: { ...(st || {}) }, inClip, inReg }); },
    label() { return { x: 0, y: 0, w: 40, h: 40 }; },
    tag() { return { x: 0, y: 0, w: 40, h: 40 }; },
    val() { return { x: 0, y: 0, w: 40, h: 40 }; },
    rnd: (k) => InkRef ? InkRef.hash01(k, 7) : 0.5,
    clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    tw: (t, a, b) => Math.max(0, Math.min(1, (t - a) / ((b - a) || 1e-9))),
    mix: (a, b, p) => a + (b - a) * p,
  };
  return { S, ops };
}

const isShapeOp = (op) => ['rect', 'poly', 'path', 'line', 'arrow', 'dot', 'circle', 'ring'].includes(op.type);

test('Ink.specimen and Ink.detail.* are deterministic across runs and kits', () => {
  const Ink1 = makeKit();
  const Ink2 = makeKit();
  const box = { x: 120, y: 200, w: 360, h: 360 };
  const subjects = [
    'tissue',
    { tissue: 'colon', stain: 'fluo', seed: 19 },
    { tissue: 'colon', stain: 'dab', seed: 11 },
    'cells',
    'digit',
    { labels: [[0, 1, 1, 0], [1, 1, 0, 2], [0, 2, 2, 2], [0, 0, 2, 0]] },
  ];

  for (const subj of subjects) {
    const sA = Ink1.specimen(subj, { size: box.w });
    const sB = Ink2.specimen(subj, { size: box.w });
    assert.equal(JSON.stringify(sA), JSON.stringify(sB), `specimen differs for ${JSON.stringify(subj)}`);

    for (const kind of ['image', 'mask', 'map', 'field']) {
      const r1 = makeRecorder({ Ink: Ink1 });
      const r2 = makeRecorder({ Ink: Ink2 });
      const res1 = Ink1.detail[kind](r1.S, box, { subject: subj, peaks: true, q: 1 });
      const res2 = Ink2.detail[kind](r2.S, box, { subject: subj, peaks: true, q: 1 });
      assert.equal(JSON.stringify(r1.ops), JSON.stringify(r2.ops), `${kind} ops differ for ${JSON.stringify(subj)}`);
      assert.equal(JSON.stringify(res1.parts), JSON.stringify(res2.parts), `${kind} parts differ`);
    }
  }
});

test('motion q=0 draws nothing, q=1 draws everything, progress is monotonic frame-first', () => {
  const Ink = makeKit();
  const box = { x: 100, y: 180, w: 340, h: 340 };
  for (const kind of ['image', 'mask', 'map', 'field']) {
    for (const subj of ['tissue', 'cells', 'digit']) {
      const rec0 = makeRecorder({ Ink });
      Ink.detail[kind](rec0.S, box, { subject: subj, peaks: true, q: 0 });
      assert.equal(rec0.ops.filter(isShapeOp).length, 0, `${kind}/${subj} q=0 drew shapes`);

      const recLow = makeRecorder({ Ink });
      Ink.detail[kind](recLow.S, box, { subject: subj, peaks: true, q: 0.15 });
      const lowShapes = recLow.ops.filter(isShapeOp);
      assert.ok(lowShapes.length >= 1, `${kind}/${subj} q=0.15 should draw frame`);

      const recMid = makeRecorder({ Ink });
      Ink.detail[kind](recMid.S, box, { subject: subj, peaks: true, q: 0.55 });
      const midCount = recMid.ops.filter(isShapeOp).length;

      const recFull = makeRecorder({ Ink });
      Ink.detail[kind](recFull.S, box, { subject: subj, peaks: true, q: 1 });
      const fullCount = recFull.ops.filter(isShapeOp).length;

      assert.ok(fullCount > lowShapes.length, `${kind}/${subj} full=${fullCount} <= low=${lowShapes.length}`);
      assert.ok(midCount >= lowShapes.length && fullCount >= midCount, `${kind}/${subj} non-monotonic: ${lowShapes.length} -> ${midCount} -> ${fullCount}`);
    }
  }

  const ov0 = makeRecorder({ Ink });
  const parts = Ink.detail.image(makeRecorder({ Ink }).S, box, { subject: 'tissue' }).parts;
  Ink.detail.overlay(ov0.S, box, { parts, ids: ['crypt-1'], kind: 'spot', q: 0 });
  assert.equal(ov0.ops.filter(isShapeOp).length, 0);
});

test('smallest key feature is >= 12 px at smallest 6-block row T and T=170', () => {
  const Ink = makeKit();
  // Solve a real 6-block row on wide stage and extract the solved image tile T.
  const spec6 = {
    id: 'six-row',
    pattern: 'build-up',
    form: 'blocks',
    data: {
      subject: 'tissue',
      arrange: 'row',
      blocks: [
        { kind: 'image', name: 'image' },
        { kind: 'encoder', name: 'enc', sizes: [64, 16] },
        { kind: 'layer', name: 'code', size: 16 },
        { kind: 'decoder', name: 'dec', sizes: [16, 64] },
        { kind: 'map', name: 'seeds', peaks: true },
        { kind: 'mask', name: 'mask' },
      ],
    },
  };
  const r = Ink.resolve(spec6, { comp: 'static', target: 'slide' });
  assert.ok(r.ok, r.errors && r.errors[0]);
  const wide = Ink.slots('wide', r.fig.ctx).hero;
  let solvedT = Infinity;
  const { S, ops } = makeRecorder({ Ink });
  r.fig.form.draw(S, wide, r.fig, {
    data: r.fig.data, params: r.fig.params, variant: r.fig.variant, computed: r.fig.computed,
    reveal: 1, focus: null, liveP: 1, t: 0, live: false, role: null, mark: null,
  });
  assert.equal(ops.filter((o) => o.type === 'issue').length, 0, '6-block tissue row raised an issue');
  for (const op of ops) {
    if (op.type === 'clip' && op.box && op.box.w > 100) solvedT = Math.min(solvedT, op.box.w, op.box.h);
  }
  assert.ok(solvedT >= 170 && solvedT <= 260, `unexpected 6-block T=${solvedT}`);

  for (const T of [solvedT, 170]) {
    const tSpec = Ink.specimen('tissue', { size: T });
    assert.ok(tSpec.instances.length >= 10, `too few visible nuclei at T=${T}: ${tSpec.instances.length}`);
    for (const inst of tSpec.instances) {
      const wPx = inst.box.w * T, hPx = inst.box.h * T;
      assert.ok(wPx >= 12, `tissue nucleus ${inst.id} at T=${T} width ${wPx.toFixed(2)} < 12 px`);
      assert.ok(hPx >= 12, `tissue nucleus ${inst.id} at T=${T} height ${hPx.toFixed(2)} < 12 px`);
    }
    const cSpec = Ink.specimen('cells', { size: T });
    for (const c of cSpec.cells) {
      const nw = c.nucleus.box.w * T, nh = c.nucleus.box.h * T;
      assert.ok(nw >= 12 && nh >= 12, `cell nucleus ${c.nucleus.id} at T=${T}: ${nw.toFixed(1)}x${nh.toFixed(1)} < 12 px`);
    }
    const dSpec = Ink.specimen('digit', { size: T });
    const dPx = T / dSpec.N;
    assert.ok(dPx >= 12, `digit pixel at T=${T}: ${dPx.toFixed(2)} < 12 px`);
  }
});

test('part ids are unique, complete, and stay within box bounds', () => {
  const Ink = makeKit();
  const box = { x: 200, y: 140, w: 420, h: 420 };
  for (const subj of ['tissue', 'cells', 'digit']) {
    const rec = makeRecorder({ Ink });
    const out = Ink.detail.image(rec.S, box, { subject: subj });
    const ids = Object.keys(out.parts);
    assert.equal(ids.length, new Set(ids).size, `${subj} duplicate part ids`);
    for (const inst of out.specimen.instances) {
      assert.ok(ids.includes(inst.id), `${subj} missing part entry for instance ${inst.id}`);
    }
    if (subj === 'tissue') {
      assert.ok(ids.includes('crypt-1') && ids.includes('crypt-1/cell-01') && ids.includes('crypt-1/cell-01/nucleus'));
    } else if (subj === 'cells') {
      assert.ok(ids.includes('cell-1') && ids.includes('cell-2') && ids.includes('cell-3') && ids.includes('cell-1/nucleus'));
    } else {
      assert.ok(ids.includes('obj-1'));
    }
    for (const [id, p] of Object.entries(out.parts)) {
      assert.ok(Number.isFinite(p.cx) && Number.isFinite(p.cy), `${id} non-finite centre`);
      assert.ok(p.cx >= box.x - 1 && p.cx <= box.x + box.w + 1 && p.cy >= box.y - 1 && p.cy <= box.y + box.h + 1, `${id} out of box`);
    }
    // Verify no drawn coordinate spills outside box even without SVG clip active.
    for (const op of rec.ops) {
      if (!op.inClip) continue;
      if (op.type === 'poly' || op.type === 'path') {
        for (const [px, py] of op.pts) {
          assert.ok(px >= box.x - 0.5 && px <= box.x + box.w + 0.5 && py >= box.y - 0.5 && py <= box.y + box.h + 0.5,
            `${subj} ${op.type} point (${px.toFixed(1)},${py.toFixed(1)}) escaped box`);
        }
      }
    }
  }
});

test('zero raw hex/rgb/hsl in engine/detail-tissue.js and all tokens resolve in rose & night', () => {
  const src = read('engine/detail-tissue.js');
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(src), false, 'raw hex found in engine/detail-tissue.js');
  assert.equal(/\b(?:rgb|rgba|hsl|hsla)\s*\(/i.test(src), false, 'rgb/hsl function found in engine/detail-tissue.js');

  const Ink = makeKit();
  const box = { x: 100, y: 100, w: 320, h: 320 };
  for (const palName of ['rose', 'night']) {
    const pal = Ink.tokens.palettes[palName];
    for (const subj of ['tissue', { tissue: 'colon', stain: 'fluo' }, { tissue: 'colon', stain: 'dab' }, 'cells', 'digit']) {
      for (const kind of ['image', 'mask', 'map', 'field']) {
        const rec = makeRecorder({ Ink, pal: palName });
        Ink.detail[kind](rec.S, box, { subject: subj, peaks: true, q: 1 });
        for (const op of rec.ops) {
          if (!isShapeOp(op)) continue;
          if (op.st.c) Ink.resolveColor(pal, op.st.c);
          if (op.st.fc) Ink.resolveColor(pal, op.st.fc);
        }
      }
    }
  }
});

test('no offset fills and no pattern fills (shade/dots/hatch/tone) inside detailed frames', () => {
  const Ink = makeKit();
  const box = { x: 80, y: 120, w: 360, h: 360 };
  for (const subj of ['tissue', 'cells', 'digit']) {
    for (const kind of ['image', 'mask', 'map', 'field']) {
      const rec = makeRecorder({ Ink });
      Ink.detail[kind](rec.S, box, { subject: subj, peaks: true, q: 1 });
      const innerOps = rec.ops.filter((op) => isShapeOp(op) && op.inClip);
      assert.ok(innerOps.length > 0, `${kind}/${subj} emitted no inner shapes`);
      for (const op of innerOps) {
        assert.ok(op.inReg === true, `${kind}/${subj} ${op.type} drawn inside clip outside S.g({ reg: true })`);
        assert.ok(op.st.off !== true, `${kind}/${subj} ${op.type} enabled offset inside detailed frame`);
        if (op.st.fill) {
          assert.equal(op.st.fill, 'solid', `${kind}/${subj} non-solid fill inside frame: ${op.st.fill}`);
        }
      }
    }
  }
});

test('overlay exactness: mask polygons match translated image polygons (<=0.01 px) & map peaks match centres (<=1 px)', () => {
  const Ink = makeKit();
  const imgBox = { x: 110, y: 160, w: 400, h: 400 };
  const maskBox = { x: 950, y: 280, w: 400, h: 400 };
  const mapBox = { x: 520, y: 220, w: 400, h: 400 };
  const dx = maskBox.x - imgBox.x, dy = maskBox.y - imgBox.y;

  for (const subj of ['tissue', 'cells']) {
    const imgRec = makeRecorder({ Ink });
    const imgOut = Ink.detail.image(imgRec.S, imgBox, { subject: subj, q: 1 });
    const maskRec = makeRecorder({ Ink });
    const maskOut = Ink.detail.mask(maskRec.S, maskBox, { subject: subj, q: 1 });

    // Drawn mask polygons (ink outlines) must equal drawn image polygons for the same id shifted by (dx, dy).
    const imgPolys = imgRec.ops.filter((op) => op.type === 'poly' && op.inClip && op.st.fill === 'solid');
    const maskPolys = maskRec.ops.filter((op) => op.type === 'poly' && op.inClip && OBJ_COLS_HAS(op.st.fc));

    const instIds = imgOut.specimen.instances.map((x) => x.id);
    assert.ok(instIds.length >= 3);
    for (const id of instIds) {
      const pImg = imgOut.parts[id].pts;
      const pMask = maskOut.parts[id].pts;
      assert.equal(pImg.length, pMask.length, `${subj} ${id} vertex count mismatch`);
      for (let i = 0; i < pImg.length; i++) {
        assert.ok(Math.abs(pMask[i][0] - (pImg[i][0] + dx)) <= 0.01, `${subj} ${id} part X diff`);
        assert.ok(Math.abs(pMask[i][1] - (pImg[i][1] + dy)) <= 0.01, `${subj} ${id} part Y diff`);
      }

      // Also verify the actual polygons passed to S.poly in both calls match to 0.01 px!
      const matchImg = imgPolys.find((op) => polyCloseTo(op.pts, pImg, 0.01));
      const matchMask = maskPolys.find((op) => polyCloseTo(op.pts, pMask, 0.01));
      assert.ok(matchImg, `${subj} ${id}: image did not draw S.poly matching part polygon`);
      assert.ok(matchMask, `${subj} ${id}: mask did not draw S.poly matching part polygon`);
      for (let i = 0; i < matchImg.pts.length; i++) {
        assert.ok(Math.abs(matchMask.pts[i][0] - (matchImg.pts[i][0] + dx)) <= 0.01, `${subj} ${id} S.poly X diff`);
        assert.ok(Math.abs(matchMask.pts[i][1] - (matchImg.pts[i][1] + dy)) <= 0.01, `${subj} ${id} S.poly Y diff`);
      }
    }

    // Map peaks lie within 1 px of each instance part centre.
    const mapRec = makeRecorder({ Ink });
    const mapOut = Ink.detail.map(mapRec.S, mapBox, { subject: subj, peaks: true, q: 1 });
    const peakDots = mapRec.ops.filter((op) => op.type === 'dot' && op.st.fc === 'c3');
    assert.equal(peakDots.length, instIds.length, `${subj} peak dots count mismatch`);
    for (let i = 0; i < instIds.length; i++) {
      const part = mapOut.parts[instIds[i]];
      const dot = peakDots[i];
      const err = Math.hypot(dot.cx - part.cx, dot.cy - part.cy);
      assert.ok(err <= 1.0, `${subj} ${instIds[i]} peak error ${err.toFixed(3)} px > 1 px`);
    }
  }

  // Tissue overlay: nuclei outlines of crypt-1 and attention spot on crypt-2.
  const imgOut = Ink.detail.image(makeRecorder({ Ink }).S, imgBox, { subject: 'tissue', alpha: 0.38 });
  const c1NucIds = Object.keys(imgOut.parts).filter((id) => id.startsWith('crypt-1/') && id.endsWith('/nucleus'));
  assert.ok(c1NucIds.length >= 12);
  const ovNuc = makeRecorder({ Ink });
  Ink.detail.overlay(ovNuc.S, imgBox, { parts: imgOut.parts, ids: c1NucIds, kind: 'outline' });
  const ovPolys = ovNuc.ops.filter((op) => op.type === 'poly' && op.inClip);
  assert.equal(ovPolys.length, c1NucIds.length);
  c1NucIds.forEach((id, k) => {
    assert.ok(polyCloseTo(ovPolys[k].pts, imgOut.parts[id].pts, 0.01), `overlay outline ${id} mismatch`);
  });

  const ovSpot = makeRecorder({ Ink });
  Ink.detail.overlay(ovSpot.S, imgBox, { parts: imgOut.parts, ids: ['crypt-2'], kind: 'spot' });
  const spotBorder = ovSpot.ops.find((op) => op.type === 'rect' && op.st.c === 'c3' && op.st.w === 4);
  assert.ok(spotBorder, 'spot overlay missing c3 highlight rect');
  const c2 = imgOut.parts['crypt-2'];
  assert.ok(
    Math.abs(spotBorder.x + spotBorder.w / 2 - c2.cx) <= spotBorder.w * 1.1
      && Math.abs(spotBorder.y + spotBorder.h / 2 - c2.cy) <= spotBorder.h * 1.1,
    'spot highlight rect not over crypt-2 visible centre',
  );
});

function OBJ_COLS_HAS(tok) {
  return ['cat1', 'cat2', 'cat3', 'cat4'].includes(tok);
}

function polyCloseTo(a, b, tol) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i][0] - b[i][0]) > tol || Math.abs(a[i][1] - b[i][1]) > tol) return false;
  }
  return true;
}

test('shape budget <= 800 shapes per detailed part and blocks tissue subjects validate cleanly', () => {
  const Ink = makeKit();
  const counts = {};
  for (const T of [170, 300, 500]) {
    const box = { x: 100, y: 100, w: T, h: T };
    for (const kind of ['image', 'mask', 'map', 'field']) {
      for (const subj of ['tissue', 'cells', 'digit']) {
        if (T !== 300 && subj !== 'tissue') continue;
        const rec = makeRecorder({ Ink });
        Ink.detail[kind](rec.S, box, { subject: subj, peaks: true, q: 1 });
        const n = rec.ops.filter(isShapeOp).length;
        counts[`${kind}/${subj}@${T}`] = n;
        assert.ok(n <= 800, `${kind}/${subj}@${T} exceeded 800 shapes: ${n}`);
      }
    }
  }
  console.log('shape counts:', JSON.stringify(counts));

  // Blocks subject schema checks
  for (const okSubj of ['tissue', { tissue: 'colon' }, { tissue: 'colon', stain: 'fluo', seed: 11 }]) {
    const r = Ink.resolve({
      id: 'ok',
      pattern: 'build-up',
      form: 'blocks',
      data: {
        subject: okSubj,
        blocks: [{ kind: 'image', name: 'tissue' }, { kind: 'mask', name: 'nuclei' }],
      },
    }, { comp: 'static', target: 'slide' });
    assert.ok(r.ok, `subject ${JSON.stringify(okSubj)} failed: ${r.errors && r.errors[0]}`);
  }
  for (const badSubj of ['liver', { tissue: 'liver' }, { tissue: 'colon', stain: 'bad' }, { tissue: 'colon', seed: 1.5 }]) {
    const r = Ink.resolve({
      id: 'bad',
      pattern: 'build-up',
      form: 'blocks',
      data: {
        subject: badSubj,
        blocks: [{ kind: 'image', name: 'tissue' }, { kind: 'mask', name: 'nuclei' }],
      },
    }, { comp: 'static', target: 'slide' });
    assert.equal(r.ok, false, `bad subject ${JSON.stringify(badSubj)} should fail`);
  }
});
