import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadKit } from '../cli/kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VALID_TOKENS = new Set(['ink', 'mute', 'paper', 'paper2', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']);
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;

function makeRecorder(opts = {}) {
  const seed = opts.seed != null ? opts.seed : 7;
  const shapes = [];
  const textCalls = [];
  const issues = [];
  const groups = [];
  let regDepth = 0;
  let curNums = opts.nums || null;

  const checkColor = (tok, where) => {
    if (tok == null || tok === false) return;
    assert.equal(typeof tok, 'string', `${where}: colour token must be string, got ${typeof tok}`);
    assert.ok(!HEX_RE.test(tok), `${where}: raw colour forbidden: ${tok}`);
    if (opts.allowTrueStain && /^true:[a-z0-9_.]+$/i.test(tok)) return;
    assert.ok(VALID_TOKENS.has(tok), `${where}: unknown palette token ${tok}`);
  };

  const recordStyle = (kind, geom, st) => {
    const s = st || {};
    checkColor(s.c, `${kind}.c`);
    checkColor(s.fc, `${kind}.fc`);
    if (s.draw != null && s.draw <= 0.002) return;
    if (s.a != null && s.a <= 0.002) return;
    shapes.push({ kind, geom, st: { ...s }, inReg: regDepth > 0 });
  };

  const hash01 = (key) => {
    let h = (2166136261 ^ seed) >>> 0;
    const str = String(key);
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const S = {
    clamp,
    mix: (a, b, p) => a + (b - a) * p,
    seg: (q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1),
    rnd: (k) => hash01(k),
    g(o, fn) {
      if (typeof o === 'function') {
        fn = o;
        o = {};
      }
      const prevReg = regDepth;
      if (o && o.reg) regDepth++;
      groups.push({ ...(o || {}), inReg: regDepth > 0 });
      try {
        if (fn) fn();
      } finally {
        regDepth = prevReg;
      }
    },
    clip(_b, fn) { if (fn) fn(); },
    hero(fn) { if (fn) fn(); },
    dim(_f, fn) { if (fn) { fn(); } },
    withNums(c, fn) {
      const prev = curNums;
      curNums = c;
      try { if (fn) fn(); } finally { curNums = prev; }
    },
    issue(what, fix) { issues.push({ what, fix }); },
    rect(x, y, w, h, st) { recordStyle('rect', { x, y, w, h }, st); },
    line(x1, y1, x2, y2, st) { recordStyle('line', { x1, y1, x2, y2 }, st); },
    arrow(x1, y1, x2, y2, st) { recordStyle('arrow', { x1, y1, x2, y2 }, st); },
    path(pts, st) { recordStyle('path', { pts }, st); },
    poly(pts, st) { recordStyle('poly', { pts }, st); },
    circle(cx, cy, r, st) { recordStyle('circle', { cx, cy, r }, st); },
    dot(cx, cy, r, st) { recordStyle('dot', { cx, cy, r }, st); },
    label(x, y, str, st) {
      const s = st || {};
      checkColor(s.c, 'label.c');
      textCalls.push({ kind: 'label', x, y, str: String(str), st: { ...s } });
      const sz = s.size || 34;
      const w = String(str).length * sz * 0.56;
      return { x: x - w / 2, y: y - sz / 2, w, h: sz };
    },
    tag(x, y, str, st) {
      const s = st || {};
      checkColor(s.c, 'tag.c');
      checkColor(s.textC, 'tag.textC');
      textCalls.push({ kind: 'tag', x, y, str: String(str), st: { ...s } });
      const sz = s.size || 37;
      const w = String(str).length * sz * 0.68 + 60;
      const h = sz * 1.15 + 24;
      return { x: x - w / 2, y: y - h / 2, w, h };
    },
    val(id, x, y, st) {
      const s = st || {};
      checkColor(s.c, 'val.c');
      const n = curNums && curNums.nums && curNums.nums[id];
      const str = n ? Number(n.value).toFixed(s.dec != null ? s.dec : n.dec) : id;
      textCalls.push({ kind: 'val', id, x, y, str, st: { ...s } });
      const sz = s.size || 36;
      const w = str.length * sz * 0.56;
      return { x: x - w / 2, y: y - sz / 2, w, h: sz };
    },
  };

  return { S, shapes, textCalls, issues, groups };
}

const { Ink, vmCtx } = loadKit({ includeLooks: true });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine/ink.js'), 'utf8'), vmCtx, { filename: 'engine/ink.js' });

const DETAIL_KINDS = ['encoder', 'decoder', 'unet', 'layer', 'vector', 'tokens', 'grid'];
const ALL_DRAWERS = [...DETAIL_KINDS, 'net', 'attention'];

function sampleCallArgs(name, scale = 1) {
  const T = 170 * scale;
  switch (name) {
    case 'encoder':
      return [{ x: 0, y: 0, w: 1.25 * T, h: T }, { sizes: [64, 32, 16], main: 'c1' }];
    case 'decoder':
      return [{ x: 0, y: 0, w: 1.25 * T, h: T }, { sizes: [16, 32, 64], main: 'c1' }];
    case 'unet':
      return [{ x: 0, y: 0, w: 1.4 * T, h: T }, { main: 'c2' }];
    case 'layer':
      return [{ x: 0, y: 0, w: 0.3 * T, h: 0.8 * T }, { main: 'c1' }];
    case 'vector':
      return [{ x: 0, y: 0, w: 0.55 * T, h: T }, { values: [0.82, -0.35, 1.14, 0.09], main: 'c3' }];
    case 'tokens':
      return [{ x: 0, y: 0, w: Math.max(0.85 * T, 195), h: Math.max(0.84 * T, 175) }, { names: ['the', 'cat', 'sat'], main: 'c1' }];
    case 'grid':
      return [{ x: 0, y: 0, w: 2.2 * T, h: 1.3 * T }, { values: [[1, 0, 0], [0.45, 0.55, 0], [0.15, 0.55, 0.3]], rows: ['the', 'cat', 'sat'], cols: ['the', 'cat', 'sat'], gs: 37, main: 'c1' }];
    case 'net':
      return [{ x: 0, y: 0, w: 1.5 * T, h: T }, { layers: [3, 4, 2], lit: [4], main: 'c1' }];
    case 'attention':
      return [{ x: 0, y: 0, w: 540, h: 300 }, { words: ['the', 'cat', 'sat', 'on'], query: 1, weights: [0.15, 0.2, 0.55, 0.1], main: 'c1' }];
    default:
      throw new Error(`Unknown drawer ${name}`);
  }
}

test('all 9 Ink.detail drawers and 7 Ink.kindDraw kinds register cleanly', () => {
  assert.ok(Ink.detail && typeof Ink.detail === 'object', 'Ink.detail namespace missing');
  for (const name of ALL_DRAWERS) {
    assert.equal(typeof Ink.detail[name], 'function', `Ink.detail.${name} should be a function`);
  }
  for (const kind of DETAIL_KINDS) {
    const kd = Ink.kindDraw(kind);
    assert.ok(kd && typeof kd.draw === 'function', `Ink.kindDraw(${kind}) missing draw`);
  }
});

test('source files contain no raw hex/rgb/hsl colours and no Math.random', () => {
  const detailSrc = fs.readFileSync(path.join(ROOT, 'engine/detail-net.js'), 'utf8');
  assert.equal(HEX_RE.test(detailSrc), false, 'engine/detail-net.js must use palette tokens only');
  assert.equal(/\bMath\.random\b/.test(detailSrc), false, 'engine/detail-net.js must not call Math.random');
  const tilesCoreSrc = fs.readFileSync(path.join(ROOT, 'engine/tiles-core.js'), 'utf8');
  assert.equal(HEX_RE.test(tilesCoreSrc), false, 'engine/tiles-core.js must use palette tokens only');
  assert.equal(/\bMath\.random\b/.test(tilesCoreSrc), false, 'engine/tiles-core.js must not call Math.random');
});

test('determinism, q=0 empty draw, q=1 full draw (<=800 shapes), and style purity across all drawers', () => {
  for (const name of ALL_DRAWERS) {
    const [box, opts] = sampleCallArgs(name, 1.5);

    // q = 0 must emit 0 shapes and 0 texts while still returning complete parts
    const r0 = makeRecorder();
    const res0 = Ink.detail[name](r0.S, box, { ...opts, q: 0 });
    assert.equal(r0.shapes.length, 0, `${name} at q=0 emitted ${r0.shapes.length} shapes`);
    assert.equal(r0.textCalls.length, 0, `${name} at q=0 emitted texts`);
    assert.ok(res0 && res0.parts && Object.keys(res0.parts).length > 0, `${name} at q=0 missing parts`);

    // Determinism at q = 1
    const rA = makeRecorder({ seed: 13 });
    const rB = makeRecorder({ seed: 13 });
    const resA = Ink.detail[name](rA.S, box, { ...opts, q: 1 });
    const resB = makeRecorder({ seed: 13 }) && Ink.detail[name](rB.S, box, { ...opts, q: 1 });

    assert.equal(rA.issues.length, 0, `${name} reported issues`);
    assert.ok(rA.shapes.length > 0 && rA.shapes.length <= 800, `${name} shape count ${rA.shapes.length} out of (0..800]`);
    assert.deepEqual(rA.shapes, rB.shapes, `${name} shapes must be deterministic`);
    assert.deepEqual(rA.textCalls, rB.textCalls, `${name} textCalls must be deterministic`);
    assert.deepEqual(resA.parts, resB.parts, `${name} parts must be deterministic`);

    // Style purity inside reg:true groups: solid fills only (never shade/dots/hatch/tone), no offset fills
    for (const sh of rA.shapes) {
      if (sh.inReg && sh.st.fill) {
        assert.equal(sh.st.fill, 'solid', `${name}: reg fill must be 'solid', got '${sh.st.fill}'`);
        assert.ok(sh.st.offX == null && sh.st.offY == null, `${name}: no offX/offY inside reg:true`);
        if (name === 'vector') {
          assert.ok(sh.st.fillAlpha < 0.9, `vector cell fillAlpha=${sh.st.fillAlpha} must stay < 0.9`);
        }
      }
    }

    // Verify all parts have unique ids and valid geometry
    const keys = Object.keys(resA.parts);
    const idSet = new Set(keys.map((k) => resA.parts[k].id));
    assert.equal(idSet.size, keys.length, `${name} part IDs must be unique`);
    for (const k of keys) {
      const p = resA.parts[k];
      assert.equal(p.id, k, `${name} part key ${k} matches id`);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.w > 0 && p.h > 0, `${name} invalid part box for ${k}`);
    }
  }
});

test('minimum key feature size >= 12 px at smallest T=170 and unet 2-level vs 3-level threshold', () => {
  // Check cell sizes in encoder, decoder, layer, tokens strips, net node diameters at T = 170
  for (const name of ['encoder', 'decoder', 'layer']) {
    const [box, opts] = sampleCallArgs(name, 1.0);
    const rec = makeRecorder();
    Ink.detail[name](rec.S, box, { ...opts, q: 1 });
    const filledCells = rec.shapes.filter((sh) => sh.inReg && sh.kind === 'rect' && sh.st.fill === 'solid' && sh.st.w === 0);
    assert.ok(filledCells.length >= 4, `${name} should draw registered cells`);
    for (const cell of filledCells) {
      assert.ok(cell.geom.w >= 12 && cell.geom.h >= 12,
        `${name} at T=170 has feature < 12px: ${cell.geom.w.toFixed(1)}x${cell.geom.h.toFixed(1)}`);
    }
  }

  // tokens parts check (`token-<i>` and `token-<i>/strip`) and cell width >= 12
  const [tokBox, tokOpts] = sampleCallArgs('tokens', 1.0);
  const tokRec = makeRecorder();
  const tokRes = Ink.detail.tokens(tokRec.S, tokBox, { ...tokOpts, q: 1 });
  for (let i = 0; i < tokOpts.names.length; i++) {
    assert.ok(tokRes.parts[`token-${i}`], `missing token-${i} part`);
    assert.ok(tokRes.parts[`token-${i}/strip`], `missing token-${i}/strip part`);
  }
  const tokCells = tokRec.shapes.filter((sh) => sh.inReg && sh.kind === 'rect' && sh.st.fill === 'solid');
  assert.equal(tokCells.length, tokOpts.names.length * 4);
  tokCells.forEach((c) => assert.ok(c.geom.w >= 12 && c.geom.h >= 12, `token strip cell ${c.geom.w}x${c.geom.h} < 12px`));

  // attention parts check (`token-<i>`, `token-<i>/strip`, arcs)
  const [attBox, attOpts] = sampleCallArgs('attention', 1.0);
  const attRec = makeRecorder();
  const attRes = Ink.detail.attention(attRec.S, attBox, { ...attOpts, q: 1 });
  for (let i = 0; i < attOpts.words.length; i++) {
    assert.ok(attRes.parts[`token-${i}`], `attention missing token-${i}`);
    assert.ok(attRes.parts[`token-${i}/strip`], `attention missing token-${i}/strip`);
    assert.ok(attRes.parts[`arc-${attOpts.query}-${i}`], `attention missing arc-${attOpts.query}-${i}`);
  }

  // unet: 2 levels at small T=170 (3 stacks, 1 skip arrow), 3 levels at T=280 (5 stacks, 2 skip arrows)
  const smallU = makeRecorder();
  const smallRes = Ink.detail.unet(smallU.S, { x: 0, y: 0, w: 1.4 * 170, h: 170 }, { main: 'c2', q: 1 });
  const smallStacks = Object.values(smallRes.parts).filter((p) => p.kind === 'stack');
  const smallSkips = Object.values(smallRes.parts).filter((p) => p.kind === 'skip-arrow');
  assert.equal(smallStacks.length, 3, 'unet at T=170 must use 2 levels (3 stacks)');
  assert.equal(smallSkips.length, 1, 'unet at T=170 must have 1 skip arrow');
  const smallCells = smallU.shapes.filter((sh) => sh.inReg && sh.kind === 'rect' && sh.st.fill === 'solid' && sh.st.w === 0);
  smallCells.forEach((c) => assert.ok(c.geom.w >= 12 && c.geom.h >= 12, `small unet cell < 12px: ${c.geom.w}x${c.geom.h}`));

  const bigU = makeRecorder();
  const bigRes = Ink.detail.unet(bigU.S, { x: 0, y: 0, w: 1.4 * 280, h: 280 }, { main: 'c2', q: 1 });
  const bigStacks = Object.values(bigRes.parts).filter((p) => p.kind === 'stack');
  const bigSkips = Object.values(bigRes.parts).filter((p) => p.kind === 'skip-arrow');
  assert.equal(bigStacks.length, 5, 'unet at T=280 must use 3 levels (5 stacks)');
  assert.equal(bigSkips.length, 2, 'unet at T=280 must have 2 skip arrows');

  // layer separator lines === 1.4 px
  const layRec = makeRecorder();
  Ink.detail.layer(layRec.S, { x: 0, y: 0, w: 54, h: 136 }, { main: 'c1', q: 1 });
  const seps = layRec.shapes.filter((sh) => sh.inReg && sh.kind === 'line');
  assert.ok(seps.length >= 3, 'layer must draw separators');
  seps.forEach((ln) => assert.equal(ln.st.w, 1.4, 'layer separator width must be 1.4 px'));
});

test('graph tile layers mode (tiles-core.js) uses reg circles (w=2.2) & weighted edges, leaving free graphs untouched', () => {
  const graphTile = Ink.tile('graph');
  assert.ok(graphTile, 'graph tile missing');
  const layeredProps = { layers: [3, 4, 2], lit: [4], directed: false };

  // q = 0 draws nothing in layers mode
  const r0 = makeRecorder();
  graphTile.draw(r0.S, layeredProps, 170, 0, { main: 'c1', minFont: 34 });
  assert.equal(r0.shapes.length, 0, 'graph layers mode at q=0 must draw 0 primitives');

  // q = 1 at T = 170 draws registered node circles (w=2.2, diameter >= 12px) and weighted edges (1..2 px)
  const r1 = makeRecorder();
  graphTile.draw(r1.S, layeredProps, 170, 1, { main: 'c1', minFont: 34 });
  const nodes = r1.shapes.filter((sh) => sh.kind === 'circle');
  const edges = r1.shapes.filter((sh) => sh.kind === 'line');
  assert.equal(nodes.length, 9, 'expected 9 node circles for [3,4,2]');
  nodes.forEach((c) => {
    assert.equal(c.inReg, true, 'layered net nodes must be inside S.g({ reg: true })');
    assert.equal(c.st.fill, 'solid', 'layered net nodes must use solid fill');
    assert.equal(c.st.w, 2.2, 'layered net node outline must be 2.2 px');
    assert.equal(c.st.off, false, 'layered net node off must be false');
    assert.ok(c.geom.r * 2 >= 12, `net node diameter ${c.geom.r * 2} < 12px at T=170`);
  });
  const widths = new Set(edges.map((e) => e.st.w.toFixed(3)));
  const alphas = new Set(edges.map((e) => e.st.a.toFixed(3)));
  assert.ok(edges.length === 20, `expected 3*4 + 4*2 = 20 edges, got ${edges.length}`);
  edges.forEach((e) => {
    assert.ok(e.st.w >= 1.0 && e.st.w <= 2.0, `net edge width ${e.st.w} outside [1, 2]`);
    assert.ok(e.st.a >= 0.2 && e.st.a <= 0.95, `net edge alpha ${e.st.a} out of range`);
  });
  assert.ok(widths.size > 1 && alphas.size > 1, 'edge widths and alphas must vary by seeded weight');

  // Free graph mode (nodes + edges) remains untouched: uses 'shade' & offset on unlit nodes, 'guide' on edges
  const freeProps = { nodes: [{}, {}, {}], edges: [[0, 1], [1, 2]], lit: [1], directed: true };
  const rf = makeRecorder();
  graphTile.draw(rf.S, freeProps, 220, 1, { main: 'c1', minFont: 34 });
  const fNodes = rf.shapes.filter((sh) => sh.kind === 'circle');
  const fEdges = rf.shapes.filter((sh) => sh.kind === 'arrow');
  assert.equal(fNodes.length, 3);
  assert.equal(fNodes[0].inReg, false, 'free graph stays outside reg:true');
  assert.equal(fNodes[0].st.fill, 'shade', 'free graph unlit node keeps shade fill');
  assert.ok(fEdges.every((e) => e.st.w === 'guide'), 'free graph keeps guide edges');
});

test('blocks integration: built-in recipes draw cleanly via Ink.kindDraw with <=800 shapes per block', () => {
  const blocks = Ink.form('blocks');
  for (const name of ['autoencoder', 'encoder-layer', 'next-word', 'latent-code', 'instanseg']) {
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, `recipes/${name}.json`), 'utf8'));
    const datasets = spec.pattern === 'compare-two' && spec.a && spec.b
      ? [spec.a.data, spec.b.data]
      : [spec.data];
    for (const data of datasets) {
      if (!data || !data.blocks) continue;
      const comp = blocks.compute(data, spec.params || {});
      const rec = makeRecorder({ nums: comp.nums, allowTrueStain: true });
      blocks.draw(rec.S, { x: 40, y: 120, w: 1840, h: 900 }, {
        id: name, data, ctx: { minFont: 34, w: 1920, h: 1080, seed: 7 },
      }, { computed: comp, params: spec.params || {}, reveal: 1, focus: null });
      assert.equal(rec.issues.length, 0, `${name} drew with issues: ${JSON.stringify(rec.issues)}`);
      assert.ok(rec.shapes.length > 0 && rec.shapes.length <= 800 * data.blocks.flat().length, `${name} total shapes=${rec.shapes.length}`);

      // Focused stop check (like autoencoder-tour) where S.dim returns undefined
      const recF = makeRecorder({ nums: comp.nums, allowTrueStain: true });
      blocks.draw(recF.S, { x: 40, y: 120, w: 1840, h: 900 }, {
        id: name, data, ctx: { minFont: 34, w: 1920, h: 1080, seed: 7 },
      }, { computed: comp, params: spec.params || {}, reveal: 1, focus: 'b1' });
      assert.equal(recF.issues.length, 0, `${name} focused(b1) drew with issues`);
      assert.equal(recF.shapes.length, rec.shapes.length, `${name} focused(b1) preserves shapes`);
    }
  }
});
