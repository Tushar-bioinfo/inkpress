import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadKit() {
  const ctx = vm.createContext({ Ink: {} });
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  run('engine/tokens.js');
  run('engine/story.js');
  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  run('engine/tiles.js');
  run('engine/tiles-core.js');
  return ctx.Ink;
}

const VALID_TOKENS = new Set(['ink', 'mute', 'paper', 'paper2', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']);
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;

function makeRecorder(minFont = 34) {
  let primitives = 0;
  const issues = [];
  const valIds = new Set();
  const colors = [];
  const lineCalls = [];
  const lineOpts = [];
  const valPositions = [];
  const circles = [];
  const paths = [];
  const polys = [];
  const ys = [];
  const fills = [];
  let curNums = null;
  const addY = (a, b) => ys.push(Math.min(a, b), Math.max(a, b));

  function checkTok(tok, field) {
    if (tok == null || tok === false) return;
    colors.push(tok);
    assert.equal(typeof tok, 'string', `${field}: expected string colour token, got ${typeof tok}`);
    assert.ok(!HEX_RE.test(tok), `${field}: raw colour not allowed (${tok})`);
    assert.ok(VALID_TOKENS.has(tok), `${field}: unknown palette token (${tok})`);
  }

  function checkStyle(st) {
    if (!st || typeof st !== 'object') return;
    if ('c' in st) checkTok(st.c, 'st.c');
    if ('fc' in st) checkTok(st.fc, 'st.fc');
    if ('textC' in st) checkTok(st.textC, 'st.textC');
    if ('lineC' in st) checkTok(st.lineC, 'st.lineC');
  }

  function checkSize(opts, who) {
    const size = opts && opts.size != null ? Number(opts.size) : 44;
    assert.ok(size >= minFont, `${who}: font size ${size} below minFont ${minFont}`);
  }

  const S = {
    g(o, fn) {
      if (typeof fn === 'function') fn();
    },
    hero(fn) {
      if (typeof fn === 'function') fn();
    },
    clip(b, fn) {
      if (typeof fn === 'function') fn();
    },
    dim(f, fn) {
      if (typeof fn === 'function') fn();
    },
    withNums(computed, fn) {
      const prev = curNums;
      curNums = computed;
      try {
        fn();
      } finally {
        curNums = prev;
      }
    },
    issue(what, fix) {
      issues.push({ what, fix });
    },
    line(x1, y1, x2, y2, st) {
      checkStyle(st);
      primitives++;
      lineCalls.push([x1, y1, x2, y2]);
      lineOpts.push({ x1, y1, x2, y2, st: st || {} });
      addY(y1, y2);
    },
    arrow(x1, y1, x2, y2, st) {
      checkStyle(st);
      primitives++;
    },
    rect(x, y, w, h, st) {
      checkStyle(st);
      if (st && st.fill) fills.push({ shape: 'rect', fill: st.fill, fc: st.fc || st.c, fillAlpha: st.fillAlpha, shadeFlat: st.shadeFlat, a: st.a });
      primitives++;
      addY(y, y + h);
    },
    circle(cx, cy, r, st) {
      checkStyle(st);
      primitives++;
      circles.push({ cx, cy, r, st: st || {} });
      addY(cy - r, cy + r);
    },
    ring(cx, cy, r, st) {
      checkStyle(st);
      primitives++;
      addY(cy - r, cy + r);
    },
    dot(x, y, r, st) {
      checkStyle(st);
      primitives++;
      addY(y - r, y + r);
    },
    path(pts, st) {
      checkStyle(st);
      primitives++;
      paths.push({ pts, st: st || {} });
      if (Array.isArray(pts)) for (const pt of pts) addY(pt[1], pt[1]);
    },
    poly(pts, st) {
      checkStyle(st);
      if (st && st.fill) fills.push({ shape: 'poly', fill: st.fill, fc: st.fc || st.c, fillAlpha: st.fillAlpha, shadeFlat: st.shadeFlat, a: st.a });
      primitives++;
      polys.push({ pts, st: st || {} });
      if (Array.isArray(pts)) for (const pt of pts) addY(pt[1], pt[1]);
    },
    wedge(cx, cy, r, a0, a1, st) {
      checkStyle(st);
      primitives++;
    },
    arc(cx, cy, r, a0, a1, st) {
      checkStyle(st);
      primitives++;
    },
    wave(x1, y1, x2, y2, st) {
      checkStyle(st);
      primitives++;
    },
    brace(x1, x2, y, st) {
      checkStyle(st);
      primitives++;
      return [(x1 + x2) / 2, y];
    },
    label(x, y, str, opts) {
      checkStyle(opts);
      checkSize(opts, `label(${str})`);
      primitives++;
      return { x, y, w: 40, h: 34 };
    },
    num(x, y, value, opts) {
      checkStyle(opts);
      checkSize({ size: (opts && opts.size) || 180 }, 'num');
      primitives++;
      return { x, y, w: 60, h: 60 };
    },
    tag(x, y, str, opts) {
      checkStyle(opts);
      checkSize(opts, `tag(${str})`);
      primitives++;
      return { x, y, w: 60, h: 40 };
    },
    math(x, y, tex, opts) {
      checkStyle(opts);
      checkSize({ size: (opts && opts.size) || 96 }, 'math');
      primitives++;
    },
    val(id, x, y, opts) {
      checkStyle(opts);
      checkSize(opts, `val(${id})`);
      const n = curNums && curNums.nums && curNums.nums[id];
      assert.ok(n && Number.isFinite(Number(n.value)), `S.val: missing or non-finite "${id}"`);
      valIds.add(id);
      valPositions.push({ id, x, y, size: (opts && opts.size) || 44 });
      primitives++;
      return { x, y, w: 40, h: 34 };
    },
  };

  return {
    S,
    get primitives() { return primitives; },
    issues,
    valIds,
    valPositions,
    colors,
    lineCalls,
    lineOpts,
    circles,
    paths,
    polys,
    ys,
    fills,
  };
}

function runTileDraw(Ink, tileName, data, T, q, minFont = 34) {
  const def = Ink.tile(tileName);
  const rec = makeRecorder(minFont);
  const nums = def.nums ? def.nums(data, 'core') : null;
  const ctx = {
    subject: 'core',
    main: 'c1',
    minFont,
    index: 0,
    val: (id, x, y, opts) => rec.S.val(id, x, y, opts),
  };
  if (nums) {
    rec.S.withNums({ nums }, () => def.draw(rec.S, data, T, q, ctx));
  } else {
    def.draw(rec.S, data, T, q, ctx);
  }
  return { def, nums, rec };
}

const Ink = loadKit();

const SAMPLES = {
  table: {
    cols: ['run', 'n', 'ms'],
    rows: [['a', 12, 4.2], ['b', 18, 3.1], ['c', 9, 5.8]],
    lit: 1,
    cut: [2],
  },
  tally: { total: 12, lit: 4, cut: 2, unit: 'person' },
  curve: {
    y: [1.2, 2.8, 4.1, 3.6, 5.4, 6.2, 5.1, 7.0],
    y2: [2.0, 2.4, 2.9, 3.8, 4.0, 4.3, 4.9, 5.2],
    mark: 5,
  },
  vessel: { level: 0.72, count: 7 },
  graph: {
    nodes: [
      { at: [0.12, 0.5] },
      { at: [0.42, 0.16] },
      { at: [0.46, 0.84] },
      { at: [0.76, 0.24] },
      { at: [0.88, 0.68] },
    ],
    edges: [[0, 1], [0, 2], [1, 3], [2, 1], [2, 4], [3, 4]],
    directed: true,
    lit: [1, 3],
  },
  net: { layers: [3, 4, 2], lit: [7, 8] },
  doc: { lines: 6, lit: [1], cut: [3], add: [4] },
  line: { min: 0, max: 100, ticks: 5, marks: [22, 64, 85], span: [45, 78] },
};

const CORE_NAMES = ['table', 'tally', 'curve', 'vessel', 'graph', 'doc', 'line'];
const EXPECTED_FOOTPRINT = {
  table: [1.3, 1],
  tally: [1, 1],
  curve: [1.2, 1],
  vessel: [0.8, 1],
  graph: [1.1, 1],
  doc: [0.85, 1.1],
  line: [1.5, 0.6],
};

test('all seven core tiles and net alias register with pack, use, footprint and schema', () => {
  const registered = Ink.tiles('core');
  for (const name of CORE_NAMES) {
    assert.ok(registered.includes(name), `${name} missing from Ink.tiles('core')`);
    const def = Ink.tile(name);
    assert.equal(def.pack, 'core');
    assert.equal(typeof def.use, 'string');
    assert.ok(def.use.length > 0 && def.use.length <= 90, `${name}.use length ${def.use.length} out of 1..90`);
    assert.equal(def.schema.type, 'object');
    assert.deepEqual([def.w, def.h], EXPECTED_FOOTPRINT[name]);
    assert.equal(typeof def.draw, 'function');
  }
  const net = Ink.tile('net');
  assert.equal(net.pack, 'core');
  assert.equal(net.name, 'net');
  assert.deepEqual([net.w, net.h], [1.1, 1]);
});

test('schemas accept valid tile inputs and reject invalid ones', () => {
  for (const [name, data] of Object.entries(SAMPLES)) {
    const def = Ink.tile(name);
    assert.equal(Ink.validate(def.schema, data), null, `${name} sample failed schema validation`);
  }
  assert.notEqual(Ink.validate(Ink.tile('table').schema, { cols: ['only1'], rows: [[1]] }), null);
  assert.notEqual(Ink.validate(Ink.tile('tally').schema, { total: 41 }), null);
  assert.notEqual(Ink.validate(Ink.tile('tally').schema, { total: 5, unit: 'star' }), null);
  assert.notEqual(Ink.validate(Ink.tile('curve').schema, { y: [1, 2] }), null);
  assert.notEqual(Ink.validate(Ink.tile('vessel').schema, { level: 1.5 }), null);
  assert.notEqual(Ink.validate(Ink.tile('graph').schema, { layers: [3] }), null);
  assert.notEqual(Ink.validate(Ink.tile('doc').schema, { lines: 2 }), null);
  assert.notEqual(Ink.validate(Ink.tile('line').schema, { min: 0 }), null);
});

test('all tiles draw cleanly at T=170 and T=300 without issues, >=6 primitives, valid tokens, all nums printed', () => {
  const cases = [
    ...Object.entries(SAMPLES),
    ['tally', { total: 14, lit: 3, cut: 2, unit: 'dot' }],
    ['tally', { total: 10, lit: 2, cut: 1, unit: 'coin' }],
    ['tally', { total: 8, lit: 3, cut: 1, unit: 'dna' }],
    ['tally', { total: 16, lit: 5, cut: 2, unit: 'cell' }],
    ['graph', { nodes: [{}, {}, {}, {}], edges: [[0, 1], [1, 2], [2, 3], [3, 0]], lit: [0] }],
  ];

  for (const T of [170, 300]) {
    for (const [name, data] of cases) {
      const { nums, rec } = runTileDraw(Ink, name, data, T, 1);
      assert.equal(rec.issues.length, 0, `${name} at T=${T} raised unexpected issues: ${JSON.stringify(rec.issues)}`);
      assert.ok(rec.primitives >= 6, `${name} at T=${T} drew only ${rec.primitives} primitives (< 6)`);
      if (nums) {
        for (const id of Object.keys(nums)) {
          assert.ok(rec.valIds.has(id), `${name} at T=${T} did not print nums.${id} via ctx.val`);
        }
      }
      for (const q of [0.5, 0]) {
        const mid = runTileDraw(Ink, name, data, T, q);
        assert.equal(mid.rec.issues.length, 0, `${name} at T=${T}, q=${q} raised issues`);
      }
    }
  }
});

test('tiles report S.issue instead of shrinking text below minFont when squeezed', () => {
  const tightTable = runTileDraw(Ink, 'table', {
    cols: ['method', 'recall', 'latency', 'params'],
    rows: [
      ['alpha', 0.91, 12.4, 120],
      ['beta', 0.88, 10.2, 240],
      ['gamma', 0.85, 9.8, 360],
      ['delta', 0.82, 8.7, 480],
      ['epsilon', 0.79, 7.1, 600],
    ],
  }, 170, 1);
  assert.ok(tightTable.rec.issues.length > 0, 'expected table overflow at T=170 to call S.issue');

  const tightLine = runTileDraw(Ink, 'line', { min: 1000, max: 99999, marks: [25000] }, 80, 1);
  assert.ok(tightLine.rec.issues.length > 0, 'expected narrow line at T=80 to call S.issue');

  const tightTally = runTileDraw(Ink, 'tally', { total: 10 }, 50, 1);
  assert.ok(tightTally.rec.issues.length > 0, 'expected narrow tally at T=50 to call S.issue');
});

test('doc line lengths are deterministic and tiles-core.js contains no raw hex colours', () => {
  const a = runTileDraw(Ink, 'doc', SAMPLES.doc, 300, 1).rec.lineCalls;
  const b = runTileDraw(Ink, 'doc', SAMPLES.doc, 300, 1).rec.lineCalls;
  assert.deepEqual(a, b);

  const src = read('engine/tiles-core.js');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src), 'engine/tiles-core.js must not contain raw hex colour literals');
});

test('table lit row (V5): no tone/dots/hatch fill anywhere; solid c3 bar for hl plate; every hl mode draws', () => {
  for (const hl of ['plate', 'band', 'ledger']) {
    const { rec } = runTileDraw(Ink, 'table', { ...SAMPLES.table, hl }, 300, 1);
    for (const f of rec.fills) assert.ok(!/^(tone|dots)[1-4]$|^hatch$/.test(String(f.fill)), `table hl ${hl}: pattern fill ${f.fill} would sit behind row text`);
    if (hl === 'plate') assert.ok(rec.fills.some((f) => f.fc === 'c3' && f.fill === 'solid'), 'table hl plate: expected the solid c3 left bar');
  }
});

test('lit bands use pure dot fills (dots1..4) without low-alpha flat c3 solid/shade fills', () => {
  for (const name of ['doc', 'line']) {
    const { rec } = runTileDraw(Ink, name, SAMPLES[name], 300, 1);
    const c3Fills = rec.fills.filter((f) => f.fc === 'c3');
    assert.ok(c3Fills.some((f) => /^dots[1-4]$/.test(f.fill)), `${name}: expected a dots1..4 c3 highlight fill`);
    for (const f of c3Fills) {
      if (f.fill === 'solid' && f.fillAlpha != null) {
        assert.ok(f.fillAlpha >= 0.5, `${name}: disallowed low-alpha flat solid c3 fill (${f.fillAlpha})`);
      }
      if (f.fill === 'shade' && f.shadeFlat != null) {
        assert.ok(f.shadeFlat >= 0.5, `${name}: disallowed low-alpha shadeFlat c3 fill (${f.shadeFlat})`);
      }
    }
  }
});

test('table cut rows use W2 R3 margin bracket (rejectMark / c2 4b bracket path) with zero strike:true lines', () => {
  const def = Ink.tile('table');
  const rmRec = makeRecorder(34);
  const rejectMarks = [];
  rmRec.S.rejectMark = (box, opts) => rejectMarks.push({ box, opts });
  const nums = def.nums(SAMPLES.table, 'core');
  const ctx = {
    subject: 'core',
    main: 'c1',
    minFont: 34,
    index: 0,
    val: (id, x, y, opts) => rmRec.S.val(id, x, y, opts),
  };
  rmRec.S.withNums({ nums }, () => def.draw(rmRec.S, SAMPLES.table, 300, 1, ctx));
  assert.equal(rmRec.lineOpts.some((l) => l.st && l.st.strike === true), false, 'expected zero strike:true lines when S.rejectMark is present');
  assert.equal(rejectMarks.length, 1);
  assert.equal(rejectMarks[0].opts.id, 'cut-row-2');
  assert.equal(rejectMarks[0].opts.p, 1);
  assert.ok(rejectMarks[0].opts.offset >= 22 && rejectMarks[0].opts.offset <= 34);
  assert.ok(rejectMarks[0].box.w > 0 && rejectMarks[0].box.h > 0);
  assert.ok(rejectMarks[0].box.x - rejectMarks[0].opts.offset >= -1.3 * 300 / 2);

  const cutBox = rejectMarks[0].box;
  const brOff = rejectMarks[0].opts.offset;
  const cutCell = rmRec.valPositions.find((v) => v.id === 'c2_1');
  assert.ok(cutCell && cutCell.y > cutBox.y && cutCell.y < cutBox.y + cutBox.h, 'expected cutBox to wrap cut row 2 vertically');

  const { rec } = runTileDraw(Ink, 'table', SAMPLES.table, 300, 1);
  assert.equal(rec.lineOpts.some((l) => l.st && l.st.strike === true), false, 'expected zero strike:true lines on table cut rows');
  const brPath = rec.paths.find((p) => p.st.c === 'c2' && p.st.pen === '4b' && p.st.reg === true && Array.isArray(p.pts) && p.pts.length === 4);
  assert.ok(brPath, 'expected fallback c2 4b margin bracket path on table cut rows');
  const pts = brPath.pts;
  assert.equal(pts[1][0], pts[2][0], 'expected vertical bracket spine');
  assert.equal(pts[0][0], pts[3][0], 'expected matching top/bottom bracket hooks');
  assert.ok(pts[1][0] < pts[0][0], 'expected bracket spine strictly left of right-pointing hooks');
  assert.ok(pts[0][0] <= cutBox.x && pts[3][0] <= cutBox.x, `expected bracket hooks (${pts[0][0]}, ${pts[3][0]}) at or left of cut row left edge (${cutBox.x})`);
  assert.ok(pts[1][0] >= -1.3 * 300 / 2, `expected bracket spine ${pts[1][0]} inside internal left gutter`);
  assert.equal(pts[1][0], cutBox.x - brOff, 'expected fallback bracket spine x to match cutBox.x - offset');

  const brPadY = 8;
  assert.equal(pts[0][1], pts[1][1], 'expected horizontal top bracket hook');
  assert.equal(pts[3][1], pts[2][1], 'expected horizontal bottom bracket hook');
  assert.ok(pts[1][1] >= cutBox.y - brPadY - 2 && pts[1][1] <= cutBox.y, `expected bracket top (${pts[1][1]}) aligned with cut row top (${cutBox.y}) within R3 padY=${brPadY}`);
  assert.ok(pts[2][1] >= cutBox.y + cutBox.h && pts[2][1] <= cutBox.y + cutBox.h + brPadY + 2, `expected bracket bottom (${pts[2][1]}) aligned with cut row bottom (${cutBox.y + cutBox.h}) within R3 padY=${brPadY}`);
  assert.ok((pts[2][1] - pts[1][1]) >= cutBox.h, `expected bracket vertical span (${pts[2][1] - pts[1][1]}) to cover cut row height (${cutBox.h})`);
});

test('tally total:1 fills ~0.6 T without printing count, total:3 sits on one row with count directly below', () => {
  for (const unit of ['person', 'dot', 'coin', 'dna', 'cell']) {
    const one = runTileDraw(Ink, 'tally', { total: 1, unit }, 247, 1);
    assert.deepEqual(Object.keys(one.nums), [], `tally total:1 (${unit}) must not declare count in nums`);
    assert.equal(one.rec.valIds.size, 0, `tally total:1 (${unit}) must not print count`);
    if (one.rec.ys.length) {
      const span = Math.max(...one.rec.ys) - Math.min(...one.rec.ys);
      assert.ok(span >= 247 * 0.55 && span <= 247 * 0.68, `tally total:1 (${unit}) span ${span.toFixed(1)} out of expected ~0.60*247`);
    }
    const two = runTileDraw(Ink, 'tally', { total: 2, lit: 1, unit }, 170, 1);
    assert.equal(two.rec.issues.length, 0);
    assert.ok(two.rec.valIds.has('total'));
  }
  const three = runTileDraw(Ink, 'tally', { total: 3, lit: 1, unit: 'person' }, 300, 1);
  assert.equal(three.rec.valIds.has('total'), true);
  assert.equal(three.rec.valPositions.length, 1);
  const unitBot = Math.max(...three.rec.ys);
  const yNum = three.rec.valPositions[0].y;
  assert.ok(yNum > unitBot && yNum - unitBot < 45, `tally total:3 count at y=${yNum.toFixed(1)} too far from unit bottom ${unitBot.toFixed(1)}`);
});

test('tally schema accepts dna and cell units at small and large totals', () => {
  for (const unit of ['dna', 'cell']) {
    for (const total of [1, 2, 4, 8, 16]) {
      assert.equal(Ink.validate(Ink.tile('tally').schema, { total, lit: Math.min(1, total), unit }), null);
      const { rec } = runTileDraw(Ink, 'tally', { total, lit: Math.min(2, total), cut: total > 2 ? 1 : 0, unit }, 170, 1);
      assert.equal(rec.issues.length, 0, `${unit} total=${total} raised unexpected issue`);
      assert.ok(rec.primitives >= (total === 1 ? 2 : 5), `${unit} total=${total} too few primitives`);
    }
  }
});

test('tally with of=4, 8, 16 (T=219) enforces >= 0.5W horizontal and >= 0.2H vertical ink-box clearance and consistent grid/baseline for all 5 kinds', () => {
  const T = 219;
  const units = ['dot', 'coin', 'cell', 'person', 'dna'];

  const inkBoxesOf = (unit, rec) => {
    const padBox = (x0, y0, x1, y1, st) => {
      const sw = st && typeof st.w === 'number' ? st.w : 0;
      const ox = st && typeof st.offX === 'number' ? st.offX : 0;
      const oy = st && typeof st.offY === 'number' ? st.offY : 0;
      return { x0: x0 - sw / 2, y0: y0 - sw / 2, x1: x1 + Math.max(sw / 2, ox), y1: y1 + Math.max(sw / 2, oy) };
    };
    const u = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
    const out = [];
    if (unit === 'dot' || unit === 'cell') {
      const step = unit === 'cell' ? 2 : 1;
      for (let i = 0; i < rec.circles.length; i += step) {
        const c = rec.circles[i];
        out.push(padBox(c.cx - c.r, c.cy - c.r, c.cx + c.r, c.cy + c.r, c.st));
      }
    } else if (unit === 'coin') {
      for (let i = 0; i < rec.circles.length; i += 2) {
        const c = rec.circles[i];
        out.push(padBox(c.cx - c.r, c.cy - c.r, c.cx + c.r, c.cy + c.r, c.st));
      }
    } else if (unit === 'person') {
      for (let i = 0; i < rec.circles.length; i++) {
        const c = rec.circles[i], p = rec.polys[i];
        const cb = padBox(c.cx - c.r, c.cy - c.r, c.cx + c.r, c.cy + c.r, c.st);
        const xs = p.pts.map((pt) => pt[0]), ys = p.pts.map((pt) => pt[1]);
        const pb = padBox(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), p.st);
        out.push(u(cb, pb));
      }
    } else if (unit === 'dna') {
      for (let i = 0; i < rec.paths.length; i += 2) {
        const pts = [...rec.paths[i].pts, ...rec.paths[i + 1].pts];
        const xs = pts.map((pt) => pt[0]), ys = pts.map((pt) => pt[1]);
        out.push(padBox(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), rec.paths[i].st));
      }
    }
    return out;
  };

  for (const unit of units) {
    for (const ofN of [4, 8, 16]) {
      const { rec } = runTileDraw(Ink, 'tally', { total: ofN, of: ofN, unit }, T, 1);
      assert.equal(rec.issues.length, 0, `${unit} of=${ofN} raised issue`);
      const boxes = inkBoxesOf(unit, rec);
      assert.equal(boxes.length, ofN, `${unit} of=${ofN} box count mismatch`);
      const inkW = boxes[0].x1 - boxes[0].x0;
      const inkH = boxes[0].y1 - boxes[0].y0;
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const sameRow = Math.abs((a.y0 + a.y1) - (b.y0 + b.y1)) < 1;
          if (sameRow) {
            const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1);
            assert.ok(dx >= 0.5 * inkW - 0.5, `${unit} of=${ofN}: horizontal gap ${dx.toFixed(2)} < 0.5*inkW (${(0.5 * inkW).toFixed(2)})`);
          } else {
            const dy = Math.max(a.y0 - b.y1, b.y0 - a.y1);
            assert.ok(dy >= 0.2 * inkH - 0.5, `${unit} of=${ofN}: vertical gap ${dy.toFixed(2)} < 0.2*inkH (${(0.2 * inkH).toFixed(2)})`);
          }
        }
      }
    }

    // Consistency across totals 1..16 with of=16.
    const hs = [], yNums = [], colSets = [];
    for (const total of [1, 2, 4, 8, 16]) {
      const { nums, rec } = runTileDraw(Ink, 'tally', { total, of: 16, unit }, T, 1);
      assert.ok('total' in nums && rec.valIds.has('total'));
      yNums.push(rec.valPositions[0].y);
      const boxes = inkBoxesOf(unit, rec);
      hs.push(boxes[0].y1 - boxes[0].y0);
      if (total === 8 || total === 16) {
        const ys = [...new Set(boxes.map((b) => +((b.y0 + b.y1) / 2).toFixed(2)))];
        const firstRowXs = boxes.filter((b) => Math.abs((b.y0 + b.y1) / 2 - ys[0]) < 1).map((b) => +((b.x0 + b.x1) / 2).toFixed(2));
        colSets.push(firstRowXs);
      }
    }
    hs.forEach((h, i) => assert.ok(Math.abs(h - hs[0]) < 1e-3, `${unit}: height varied across totals`));
    yNums.forEach((y) => assert.ok(Math.abs(y - yNums[0]) < 1e-4, `${unit}: yNum varied across totals`));
    assert.deepEqual(colSets[0].slice(0, Math.min(colSets[0].length, colSets[1].length)), colSets[1].slice(0, Math.min(colSets[0].length, colSets[1].length)), `${unit}: column x changed between 8 and 16`);
  }

  // Row 2 fills left to right on dot (total=6) and dna (total=10).
  const sixDot = inkBoxesOf('dot', runTileDraw(Ink, 'tally', { total: 6, of: 16, unit: 'dot' }, T, 1).rec);
  assert.ok(Math.abs(sixDot[4].x0 - sixDot[0].x0) < 1e-3 && Math.abs(sixDot[5].x0 - sixDot[1].x0) < 1e-3);
  const tenDna = inkBoxesOf('dna', runTileDraw(Ink, 'tally', { total: 10, of: 16, unit: 'dna' }, T, 1).rec);
  assert.ok(Math.abs(tenDna[8].x0 - tenDna[0].x0) < 1e-3 && Math.abs(tenDna[9].x0 - tenDna[1].x0) < 1e-3);

  // Without `of`, old radii remain unchanged (total=1 fills ~0.6 T, bigger than total=16).
  const noOf1 = runTileDraw(Ink, 'tally', { total: 1, unit: 'dot' }, T, 1);
  const noOf16 = runTileDraw(Ink, 'tally', { total: 16, unit: 'dot' }, T, 1);
  assert.equal(noOf1.rec.valIds.size, 0);
  assert.ok(Math.abs(noOf1.rec.circles[0].r - 0.30 * T) < 1e-4);
  assert.ok(noOf1.rec.circles[0].r > noOf16.rec.circles[0].r * 2);
});

test('tally rejects of < total with an error naming both values', () => {
  const def = Ink.tile('tally');
  assert.throws(() => def.nums({ total: 8, of: 4 }), (err) => /\b4\b/.test(err.message) && /\b8\b/.test(err.message));
  assert.throws(() => runTileDraw(Ink, 'tally', { total: 8, of: 4 }, 219, 1), (err) => /\b4\b/.test(err.message) && /\b8\b/.test(err.message));
});
